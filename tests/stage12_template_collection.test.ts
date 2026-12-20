import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { buildCollectionPayload, collectionImageUrl, TEMPLATE_COLLECTION } from '../src/lib/templateCollection';
import { buildFrameConfig, LAYOUT_PRESETS } from '../src/lib/layoutPresets';

assert.equal(TEMPLATE_COLLECTION.length, 13 * LAYOUT_PRESETS.length);
assert.equal(new Set(TEMPLATE_COLLECTION.map(i => i.key)).size, TEMPLATE_COLLECTION.length, 'kunci unik');
for (const item of TEMPLATE_COLLECTION) {
  assert.ok(existsSync(`public${collectionImageUrl(item.key)}`), `${item.key}: gambar ada`);
  const preset = LAYOUT_PRESETS.find(p => p.id === item.layoutId)!;
  assert.equal(item.slots.length, preset.slots, `${item.key}: jumlah foto`);
  const size = buildCollectionPayload(item, '/a.webp', { digital: 1, print: 1 }).layout_config as any;
  assert.deepEqual([size.width, size.height], [preset.width, preset.height], `${item.key}: ukuran kertas`);
  item.slots.forEach((slot, i) => {
    assert.ok(slot.x >= 0 && slot.y >= 0 && slot.x + slot.width <= preset.width && slot.y + slot.height <= preset.height, `${item.key}: slot di dalam kertas`);
    for (const other of item.slots.slice(0, i)) {
      const apart = slot.x >= other.x + other.width || other.x >= slot.x + slot.width || slot.y >= other.y + other.height || other.y >= slot.y + slot.height;
      assert.ok(apart, `${item.key}: slot tidak bertumpuk`);
    }
  });
}

const item = TEMPLATE_COLLECTION.find(i => i.key === 'natal-tartan')!;
const payload = buildCollectionPayload(item, '/uploads/assets/a.webp', { digital: 20000, print: 30000 });
const preset = LAYOUT_PRESETS.find(p => p.id === item.layoutId)!;
const rebuild = (url: string) =>
  buildFrameConfig(preset, item.category, 'png', item.color, '#FFFFFF', [], 45, 'linear', [], url, null, [], item.slots, payload.layout_config as any);
assert.equal(rebuild('/uploads/assets/a.webp').frameOnTop, true, 'mengedit frame mempertahankan bentuk foto');
assert.equal(rebuild('/uploads/assets/lain.webp').frameOnTop, undefined, 'mengganti gambar mengembalikan lapisan biasa');
console.log('stage12 lolos');
