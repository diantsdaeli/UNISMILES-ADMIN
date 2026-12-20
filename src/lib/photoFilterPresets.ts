export const FILTER_STYLES = ['Korea', 'Cute', 'Skena'] as const;
export type FilterStyle = (typeof FILTER_STYLES)[number];

export interface PhotoFilter {
  id: string;
  name: string;
  description: string;
  cssFilter: string;
  enabled: boolean;
  isDefault?: boolean;
}

interface FilterPreset {
  name: string;
  style?: FilterStyle;
  description: string;
  cssFilter: string;
}

/**
 * Koleksi filter bergaya photobooth. Hanya memakai fungsi filter CSS standar,
 * karena nilai inilah yang diterima backend dan dibaca kiosk.
 *
 * Pola hue-rotate(x) sepia(y) hue-rotate(-x) memberi rona pink/ungu/biru tipis tanpa
 * menggeser warna kulit: warna asli kembali ke semula, hanya rona sepia yang terputar.
 */
export const FILTER_PRESETS: FilterPreset[] = [
  { name: 'Original', description: 'Foto asli tanpa filter.', cssFilter: 'none' },

  { name: 'Seoul Glow', style: 'Korea', description: 'Cerah dan lembut, kulit tampak glowing.', cssFilter: 'brightness(1.24) contrast(0.94) saturate(1.12)' },
  { name: 'Milky Skin', style: 'Korea', description: 'Putih susu dengan bayangan sangat halus.', cssFilter: 'brightness(1.36) contrast(0.84) saturate(0.9)' },
  { name: 'Four Cut', style: 'Korea', description: 'Warna bersih khas foto strip Korea.', cssFilter: 'brightness(1.18) contrast(1.08) saturate(0.82)' },
  { name: 'Mono Studio', style: 'Korea', description: 'Hitam putih terang ala studio foto.', cssFilter: 'grayscale(1) brightness(1.28) contrast(1.06)' },

  { name: 'Peach Cream', style: 'Cute', description: 'Rona persik yang hangat dan manis.', cssFilter: 'sepia(0.2) saturate(1.35) brightness(1.1) contrast(0.94) hue-rotate(-12deg)' },
  { name: 'Strawberry Milk', style: 'Cute', description: 'Sentuhan pink lembut di seluruh foto.', cssFilter: 'hue-rotate(55deg) sepia(0.28) hue-rotate(-55deg) brightness(1.2) contrast(0.92) saturate(1.1)' },
  { name: 'Candy Pop', style: 'Cute', description: 'Warna ceria dan menonjol.', cssFilter: 'saturate(1.5) brightness(1.1) contrast(1.02)' },
  { name: 'Lavender Dream', style: 'Cute', description: 'Nuansa ungu pastel seperti mimpi.', cssFilter: 'hue-rotate(110deg) sepia(0.3) hue-rotate(-110deg) brightness(1.2) contrast(0.92) saturate(1.1)' },

  { name: 'Analog 90s', style: 'Skena', description: 'Hangat dan pudar seperti kamera film.', cssFilter: 'sepia(0.35) contrast(1.06) saturate(1.2) brightness(1.02)' },
  { name: 'Digicam Flash', style: 'Skena', description: 'Kontras tajam dengan efek flash Y2K.', cssFilter: 'contrast(1.28) brightness(1.14) saturate(1.2)' },
  { name: 'Kopi Senja', style: 'Skena', description: 'Cokelat keemasan ala kedai kopi.', cssFilter: 'sepia(0.55) saturate(1.25) contrast(1.02) brightness(0.96)' },
  { name: 'Midnight Film', style: 'Skena', description: 'Dingin dan gelap seperti adegan film.', cssFilter: 'hue-rotate(180deg) sepia(0.32) hue-rotate(-180deg) contrast(1.16) brightness(1.02) saturate(0.9)' },
  { name: 'Grunge Mono', style: 'Skena', description: 'Hitam putih pekat dan tegas.', cssFilter: 'grayscale(1) contrast(1.45) brightness(0.94)' },
];

const presetByName = new Map(FILTER_PRESETS.map(preset => [preset.name, preset]));

export const isOriginalFilter = (name: string) => name === FILTER_PRESETS[0].name;
export const getFilterStyle = (name: string) => presetByName.get(name)?.style;
export const getFilterDescription = (name: string) => presetByName.get(name)?.description ?? 'Filter buatan sendiri.';

export const DEFAULT_FILTERS: PhotoFilter[] = FILTER_PRESETS.map(({ name, description, cssFilter }, i) => ({
  id: String(i + 1),
  name,
  description,
  cssFilter,
  enabled: true,
  isDefault: isOriginalFilter(name),
}));
