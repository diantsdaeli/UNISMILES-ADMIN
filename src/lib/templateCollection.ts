import { LAYOUT_PRESETS, type EventCategory } from './layoutPresets';
import type { CreateTemplatePayload, PhotoSlot } from './templates';
import { variantSlots } from './templateVariants';

export interface CollectionTemplate {
  key: string;
  name: string;
  layoutId: string;
  category: EventCategory;
  /** Warna dasar, terlihat sebelum gambar selesai dimuat. */
  color: string;
  slots: PhotoSlot[];
}

/**
 * Desain asli. Gambarnya (public/templates, 591x1772) berlubang tepat di area
 * foto, dan setiap slot adalah kotak terkecil yang menutup satu lubang.
 */
const DESIGNS: CollectionTemplate[] = [
  {
    key: 'natal-tartan', name: 'Merry Christmas Tartan', layoutId: '4x1', category: 'Holiday', color: '#5A0F12',
    slots: [
      { index: 0, x: 73, y: 280, width: 476, height: 298 },
      { index: 1, x: 104, y: 598, width: 405, height: 362 },
      { index: 2, x: 69, y: 960, width: 468, height: 359 },
      { index: 3, x: 60, y: 1329, width: 478, height: 366 },
    ],
  },
  {
    key: 'natal-vibes', name: 'Christmas Vibes', layoutId: '4x1', category: 'Holiday', color: '#F0E6DA',
    slots: [
      { index: 0, x: 42, y: 263, width: 507, height: 294 },
      { index: 1, x: 48, y: 592, width: 521, height: 298 },
      { index: 2, x: 35, y: 934, width: 527, height: 294 },
      { index: 3, x: 24, y: 1264, width: 542, height: 326 },
    ],
  },
  {
    key: 'natal-hijau', name: 'Happy Christmas Hijau', layoutId: '4x1', category: 'Holiday', color: '#16322A',
    slots: [
      { index: 0, x: 78, y: 248, width: 445, height: 359 },
      { index: 1, x: 43, y: 611, width: 479, height: 361 },
      { index: 2, x: 56, y: 1002, width: 498, height: 289 },
      { index: 3, x: 55, y: 1330, width: 484, height: 366 },
    ],
  },
  {
    key: 'nye-kertas', name: 'Happy New Year 2027', layoutId: '3x1', category: 'Holiday', color: '#E6E3E4',
    slots: [
      { index: 0, x: 39, y: 156, width: 525, height: 395 },
      { index: 1, x: 44, y: 613, width: 522, height: 366 },
      { index: 2, x: 54, y: 1037, width: 515, height: 339 },
    ],
  },
  {
    key: 'nye-kota', name: 'New Year 2027 City', layoutId: '2x1', category: 'Holiday', color: '#12141F',
    slots: [
      { index: 0, x: 40, y: 300, width: 501, height: 496 },
      { index: 1, x: 32, y: 820, width: 503, height: 505 },
    ],
  },
  {
    key: 'nye-cheers', name: 'Cheers to 2027', layoutId: '3x1', category: 'Holiday', color: '#F1EFEF',
    slots: [
      { index: 0, x: 53, y: 76, width: 468, height: 452 },
      { index: 1, x: 41, y: 562, width: 504, height: 407 },
      { index: 2, x: 42, y: 969, width: 506, height: 410 },
    ],
  },
  {
    key: 'nye-hello', name: 'Hello 2027', layoutId: '3x1', category: 'Holiday', color: '#23242C',
    slots: [
      { index: 0, x: 32, y: 114, width: 533, height: 394 },
      { index: 1, x: 25, y: 534, width: 524, height: 383 },
      { index: 2, x: 27, y: 945, width: 535, height: 408 },
    ],
  },
  {
    key: 'kupu-film', name: 'Mahasiswa Kupu-Kupu', layoutId: '4x1', category: 'Graduation', color: '#4D2A3A',
    slots: [
      { index: 0, x: 53, y: 193, width: 492, height: 278 },
      { index: 1, x: 55, y: 503, width: 496, height: 280 },
      { index: 2, x: 57, y: 814, width: 493, height: 283 },
      { index: 3, x: 56, y: 1136, width: 494, height: 276 },
    ],
  },
  {
    key: 'kupu-life', name: 'Life of Mahasiswa Kupu-Kupu', layoutId: '3x1', category: 'Graduation', color: '#F3C9D3',
    slots: [
      { index: 0, x: 33, y: 242, width: 500, height: 324 },
      { index: 1, x: 4, y: 606, width: 523, height: 350 },
      { index: 2, x: 2, y: 998, width: 555, height: 369 },
    ],
  },
  {
    key: 'keren-film', name: 'Mahasiswa Keren', layoutId: '3x1', category: 'Graduation', color: '#EFE4D6',
    slots: [
      { index: 0, x: 48, y: 83, width: 482, height: 309 },
      { index: 1, x: 48, y: 423, width: 483, height: 296 },
      { index: 2, x: 48, y: 757, width: 482, height: 301 },
    ],
  },
  {
    key: 'keren-star', name: 'Campus Star', layoutId: '3x1', category: 'Graduation', color: '#1F3864',
    slots: [
      { index: 0, x: 29, y: 187, width: 508, height: 363 },
      { index: 1, x: 0, y: 550, width: 551, height: 380 },
      { index: 2, x: 0, y: 936, width: 541, height: 425 },
    ],
  },
  {
    key: 'akhir-film', name: 'Mahasiswa Semester Akhir', layoutId: '4x1', category: 'Graduation', color: '#3F261F',
    slots: [
      { index: 0, x: 73, y: 215, width: 466, height: 264 },
      { index: 1, x: 76, y: 502, width: 471, height: 273 },
      { index: 2, x: 80, y: 805, width: 471, height: 276 },
      { index: 3, x: 82, y: 1108, width: 475, height: 292 },
    ],
  },
  {
    key: 'akhir-final', name: 'Final Chapter', layoutId: '3x1', category: 'Graduation', color: '#EBDCCB',
    slots: [
      { index: 0, x: 57, y: 213, width: 517, height: 353 },
      { index: 1, x: 44, y: 624, width: 537, height: 369 },
      { index: 2, x: 49, y: 1046, width: 526, height: 338 },
    ],
  },
];

/** Setiap desain tersedia di semua layout, dari Polaroid sampai Grid 3x3. */
export const TEMPLATE_COLLECTION: CollectionTemplate[] = LAYOUT_PRESETS.flatMap(preset =>
  DESIGNS.map(design => {
    if (design.layoutId === preset.id) return design;
    const key = `${design.key}-${preset.id}`;
    return { ...design, key, layoutId: preset.id, slots: variantSlots(key) };
  })
);

export const collectionImageUrl = (key: string) => `/templates/${key}.webp`;

export function buildCollectionPayload(
  item: CollectionTemplate,
  overlayUrl: string,
  prices: { digital: number; print: number }
): CreateTemplatePayload {
  const { width, height } = LAYOUT_PRESETS.find(preset => preset.id === item.layoutId)!;
  return {
    name: item.name,
    layout_id: item.layoutId,
    slot_count: item.slots.length,
    price: prices.digital,
    digital_price: prices.digital,
    digital_print_price: prices.print,
    frame_type: 'png',
    bg_color: item.color,
    accent_color: '#FFFFFF',
    gradient_stops: [],
    gradient_angle: 45,
    gradient_style: 'linear',
    text_elements: [],
    image_url: '',
    asset_id: null,
    is_active: true,
    layout_config: {
      width,
      height,
      category: item.category,
      frameOnTop: true,
      overlayUrl,
      backgroundConfig: { type: 'image', color: item.color, imageUrl: overlayUrl },
      slotBorder: { color: '#FFFFFF', width: 2 },
      slots: item.slots,
      elements: [],
      assetElements: [],
    },
  };
}
