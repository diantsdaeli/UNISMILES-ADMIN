/** Koleksi filter photobooth: nilai harus diterima backend, dan penggantian koleksi harus aman. */
import assert from 'node:assert/strict';
import http from 'node:http';

(globalThis as any).window = { location: { origin: 'http://localhost:3000', pathname: '/' } };
(globalThis as any).localStorage = (globalThis as any).sessionStorage = {
  getItem: () => null, setItem: () => {}, removeItem: () => {},
};

// Sama dengan aturan di backend (controllers/filterController.js)
const BACKEND_CSS = /^(none|((blur|brightness|contrast|grayscale|hue-rotate|invert|opacity|saturate|sepia)\(\s*-?[\d.]+(%|deg|rad|turn|px|rem|em)?\s*\)\s*)+)$/i;

let rows: any[] = [{ id: 1, name: 'Sepia', css_filter: 'sepia(80%)', is_active: 1 }];
let nextId = 2;
let failAt = Infinity;

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    const send = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (req.method === 'POST') {
      if (nextId >= failAt) return send(500, { success: false, message: 'gagal' });
      const row = { ...JSON.parse(body), id: nextId++ };
      rows.push(row);
      return send(201, { success: true, data: row });
    }
    if (req.method === 'DELETE') rows = rows.filter(r => !req.url!.endsWith(`/${r.id}`));
    send(200, { success: true, data: rows });
  });
});

async function main() {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  process.env.VITE_API_BASE_URL = `http://127.0.0.1:${(server.address() as any).port}`;
  const { DEFAULT_FILTERS, FILTER_STYLES, getFilterStyle } = await import('../src/lib/photoFilterPresets');
  const service = await import('../src/lib/filterService');

  for (const f of DEFAULT_FILTERS) {
    assert.match(f.cssFilter, BACKEND_CSS, f.name);
    assert.ok(f.cssFilter.length <= 255 && f.name.length <= 100, f.name);
  }
  assert.equal(new Set(DEFAULT_FILTERS.map(f => f.name)).size, DEFAULT_FILTERS.length);
  assert.equal(DEFAULT_FILTERS.filter(f => f.isDefault).length, 1);
  for (const style of FILTER_STYLES) assert.ok(DEFAULT_FILTERS.filter(f => getFilterStyle(f.name) === style).length >= 4, style);

  // Terkunci tanpa flag lokal
  delete process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS;
  await assert.rejects(service.deleteFilter('1'), /SAFEGUARD/);
  process.env.VITE_ENABLE_LOCAL_TEMPLATE_MUTATIONS = 'true';

  // Gagal di tengah: filter lama utuh, tidak ada sisa filter setengah jadi
  failAt = 5;
  await assert.rejects(service.installFilterCollection(await service.fetchFilters()));
  assert.deepEqual(rows.map(r => r.name), ['Sepia']);

  // Berhasil: semua filter lama terganti, urutan terjaga
  failAt = Infinity;
  await service.installFilterCollection(await service.fetchFilters());
  assert.deepEqual(rows.map(r => r.name), DEFAULT_FILTERS.map(f => f.name));

  console.log('[PASS] stage10 photobooth collection');
}

main().then(() => server.close()).catch(err => {
  console.error(err);
  process.exit(1);
});
