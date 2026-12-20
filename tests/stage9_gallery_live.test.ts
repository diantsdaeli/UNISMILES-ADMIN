/**
 * Gallery Templates mode lokal: penyimpanan nyata hanya boleh ke localhost,
 * dan modul lain tetap terkunci.
 */
import assert from 'node:assert/strict';
import http from 'node:http';

(globalThis as any).window = { location: { origin: 'http://localhost:3000', pathname: '/' } };
(globalThis as any).localStorage = (globalThis as any).sessionStorage = {
  getItem: () => null, setItem: () => {}, removeItem: () => {},
};

type Row = Record<string, any>;
const rows: Row[] = [{ id: 7, name: 'Frame A', layout_id: '1x1', is_active: 1 }];
const calls: string[] = [];
let failPut = false;

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    const data = body ? JSON.parse(body) : {};
    calls.push(`${req.method} ${req.url}`);
    const send = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (req.method === 'GET') return send(200, { success: true, data: rows });
    if (req.method === 'POST') {
      // Sama seperti backend asli: selalu aktif dan tanpa mengembalikan ID
      rows.unshift({ ...data, id: 8 + rows.length, is_active: 1 });
      return send(201, { success: true });
    }
    if (req.method === 'PUT') {
      if (failPut) return send(500, { success: false });
      Object.assign(rows.find(r => req.url!.endsWith(`/${r.id}`)) ?? {}, data);
    }
    send(200, { success: true });
  });
});

async function main() {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  process.env.VITE_API_BASE_URL = `http://127.0.0.1:${port}`;

  const t = await import('../src/lib/templates');
  const { uploadFrameImages } = await import('../src/lib/frameImages');

  // 1. Tanpa flag: tetap terkunci walau localhost
  delete process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS;
  assert.equal(t.isTemplateLiveMode(), false);
  await assert.rejects(t.deleteTemplateById(7), /SAFEGUARD/);
  await assert.rejects(t.updateLayoutPrices('1x1', 1, 2), /SAFEGUARD/);

  // 2. Dengan flag: hanya loopback persis
  process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS = 'true';
  assert.equal(t.isTemplateLiveMode(), true);
  for (const url of [
    'http://backend-photobooth.uniinside.net/api/v1',
    'https://backend-photobooth.uniinside.net.evil.com/api/v1',
    'https://backend-photobooth.uniinside.net:8443/api/v1',
    'https://staging.uniinside.net/api/v1',
    'http://localhost.evil.com/api/v1',
    'http://192.168.1.5:8000/api/v1',
    '',
  ]) {
    assert.equal(t.isTemplateLiveMode(url), false, url);
    assert.throws(() => t.assertTemplateMutationAllowed(url), undefined, url);
  }

  // Backend hosting terbuka tanpa flag apa pun
  delete process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS;
  const hosted = 'https://backend-photobooth.uniinside.net/api/v1';
  assert.equal(t.isTemplateLiveMode(hosted), true);
  assert.doesNotThrow(() => t.assertTemplateMutationAllowed(hosted));
  process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS = 'true';

  // 3. Modul lain tidak ikut terbuka
  assert.throws(() => t.assertMutationAllowed('http://localhost:8000/api/v1'), /SAFEGUARD/);
  assert.equal(calls.length, 0, 'belum boleh ada request saat terkunci');

  // 4. Duplikat: frame baru berstatus draft, frame asli tidak tersentuh
  const [original] = await t.fetchTemplates();
  const payload = t.buildDuplicateTemplatePayload(original, { digital: 1500, print: 3000 });
  assert.equal(payload.digital_price, 1500);
  const created = await t.createTemplateAndResolveId(payload);
  assert.equal(created.draftFailed, false);
  assert.notEqual(created.id, 7);
  assert.equal(rows.find(r => r.id === created.id)!.is_active, false);
  assert.equal(rows.find(r => r.id === 7)!.name, 'Frame A');
  assert.ok(!calls.includes('PUT /api/v1/admin/templates/7'));

  // 5. Gagal menjadikan draft harus dilaporkan, bukan dianggap sukses
  failPut = true;
  assert.equal((await t.createTemplateAndResolveId({ ...payload, name: 'B' })).draftFailed, true);

  // 6. Gambar: alamat server dipakai langsung; ganti ke warna solid melepas gambar lama
  const base = { ...payload, frame_type: 'png' as const, layout_config: { overlayUrl: '/uploads/a.png', backgroundConfig: { type: 'image' } } };
  const png = await uploadFrameImages(base);
  assert.equal(png.image_url, '');
  assert.equal((png.layout_config.backgroundConfig as Row).imageUrl, '/uploads/a.png');
  assert.equal((await uploadFrameImages({ ...base, frame_type: 'color' })).layout_config.overlayUrl, '');
  await assert.rejects(uploadFrameImages({ ...base, layout_config: { overlayUrl: '' } }), /Pilih gambar/);

  console.log('[PASS] stage9 gallery live mode');
}

main().then(() => server.close()).catch(err => {
  console.error(err);
  process.exit(1);
});
