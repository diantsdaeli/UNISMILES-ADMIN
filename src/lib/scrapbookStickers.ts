/**
 * Stiker bawaan bergaya photobooth: Skena, Cute, dan Korea.
 *
 * Semua digambar sebagai SVG (tanpa font dan tanpa efek filter) supaya hasilnya sama
 * di Chrome, Safari, dan saat diubah menjadi PNG untuk kiosk.
 */
export const STICKER_CATEGORIES = ['Skena', 'Cute', 'Korea'] as const;
export type StickerCategory = (typeof STICKER_CATEGORIES)[number];

export interface StickerDefinition {
  id: string;
  name: string;
  category: StickerCategory;
  svg: string;
}

const INK = '#2B2233';
const ACID = '#C8FF3E';

// ─── Alat gambar ─────────────────────────────────────────────────────────────

const shape = (d: string, fill: string, width = 2.2) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d: string, fill: string, opacity = 1) =>
  `<path d="${d}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
const line = (d: string, color = INK, width = 2.2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, outlined = true) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${outlined ? ` stroke="${INK}" stroke-width="2.2"` : ''}/>`;
const rotate = (angle: number, inner: string, cx = 50, cy = 50) =>
  `<g transform="rotate(${angle} ${cx} ${cy})">${inner}</g>`;
const gradient = (id: string, stops: Array<[number, string]>, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0.25 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map(([offset, color]) => `<stop offset="${offset}%" stop-color="${color}"/>`)
    .join('')}</linearGradient>`;

const heartPath = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + 0.85 * s}C${cx - 1.5 * s} ${cy - 0.1 * s} ${cx - 1.05 * s} ${cy - 1.05 * s} ${cx - 0.45 * s} ${cy - 0.9 * s}` +
  `C${cx - 0.2 * s} ${cy - 0.85 * s} ${cx} ${cy - 0.6 * s} ${cx} ${cy - 0.4 * s}` +
  `C${cx} ${cy - 0.6 * s} ${cx + 0.2 * s} ${cy - 0.85 * s} ${cx + 0.45 * s} ${cy - 0.9 * s}` +
  `C${cx + 1.05 * s} ${cy - 1.05 * s} ${cx + 1.5 * s} ${cy - 0.1 * s} ${cx} ${cy + 0.85 * s}Z`;
const sparklePath = (cx: number, cy: number, r: number) => {
  const k = r * 0.12;
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
};
const starPath = (cx: number, cy: number, outer: number, inner: number, points: number) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    return `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join('') + 'Z';

/** Wajah kawaii: mata berkilau, pipi merah, mulut kecil. */
const face = (cx: number, cy: number, gap = 11, blush = '#FF9DB5') =>
  oval(cx - gap, cy, 2.6, 3.2, INK, false) +
  oval(cx + gap, cy, 2.6, 3.2, INK, false) +
  oval(cx - gap + 0.9, cy - 1.2, 1, 1, '#FFFFFF', false) +
  oval(cx + gap + 0.9, cy - 1.2, 1, 1, '#FFFFFF', false) +
  oval(cx - gap - 5, cy + 5, 3.6, 2.2, blush, false) +
  oval(cx + gap + 5, cy + 5, 3.6, 2.2, blush, false) +
  line(`M${cx - 4} ${cy + 3}Q${cx - 2} ${cy + 6} ${cx} ${cy + 3}Q${cx + 2} ${cy + 6} ${cx + 4} ${cy + 3}`, INK, 1.8);

// Huruf dari goresan garis, supaya tidak bergantung pada font di komputer
const LATIN: Record<string, string> = {
  A: 'M0 10L3 0L6 10M1.2 6.6H4.8',
  D: 'M0 0V10H2.2Q6 10 6 5Q6 0 2.2 0Z',
  E: 'M6 0H0V10H6M0 5H4.8',
  K: 'M0 0V10M6 0L0 5.8M2 4L6 10',
  N: 'M0 10V0L6 10V0',
  O: 'M3 0Q0 0 0 5Q0 10 3 10Q6 10 6 5Q6 0 3 0Z',
  S: 'M6 1.8Q5 0 3 0Q0 0 0 2.6Q0 4.6 3 5Q6 5.4 6 7.5Q6 10 3 10Q1 10 0 8.2',
  T: 'M0 0H6M3 0V10',
};
const ring = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const HANGUL: Record<string, string> = {
  사: 'M3 1Q3 5.5 .2 8.6M3 4Q4 7.2 6 8.6M8 0V10M8 4.8H10.2',
  랑: `M.4 .4H5.4V2.6H.6V4.9H6M8 0V5.6M8 2.7H10.2${ring(5, 8.1, 1.9)}`,
  해: `M1.6 .2H3.8M.2 2.3H5.2${ring(2.7, 6.3, 2.1)}M6.9 .6V9.6M9.8 0V10M6.9 4.8H9.8`,
  안: `${ring(2.8, 2.8, 2.3)}M8 0V6.2M8 3H10.2M1.6 7V9.8H9.4`,
  녕: `M.8 .4V4.8H5M8.8 0V5.8M5.8 1.4H8.8M5.8 3.6H8.8${ring(5.4, 8.1, 1.9)}`,
  최: 'M2.2 .1H4.4M.6 2H6M3.3 2Q3.2 4.6 .5 6M3.3 3.2Q4.2 5.2 6.2 6M3.3 6.8V9M0 9.2H7M9.4 0V10',
  고: 'M1.2 1H8.6Q8.6 3.8 7.8 5.6M4.8 4.8V8.8M0 9H10',
};
const lettering = (
  text: string,
  glyphs: Record<string, string>,
  { cx, cy, size, advance, color, width }: { cx: number; cy: number; size: number; advance: number; color: string; width: number }
) => {
  const scale = size / 10;
  const glyphWidth = glyphs === LATIN ? 6 : 10;
  const total = (text.length - 1) * advance + glyphWidth;
  return [...text]
    .map((char, i) => {
      const x = cx + (i * advance - total / 2) * scale;
      return `<g transform="translate(${x.toFixed(2)} ${cy - size / 2}) scale(${scale})">${line(glyphs[char], color, width / scale)}</g>`;
    })
    .join('');
};

/**
 * Efek stiker potong: salinan gambar berwarna putih dengan garis lebih tebal di
 * belakang, ditambah bayangan tipis.
 */
const dieCut = (art: string, defs = '') => {
  const silhouette = (color: string, grow: number) =>
    `<g stroke="${color}" stroke-width="${grow}" stroke-linejoin="round" stroke-linecap="round">${art
      .replace(/ opacity="[^"]*"/g, '')
      .replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="${color}"`)
      .replace(/stroke-width="([^"]*)"/g, (_, w) => `stroke-width="${Number(w) + grow}"`)}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs && `<defs>${defs}</defs>`}` +
    `<g opacity="0.22" transform="translate(0 1.4)">${silhouette('#1A1020', 6.4)}</g>` +
    `${silhouette('#FFFFFF', 6)}${art}</svg>`
  );
};

const CHROME = gradient('chrome', [[0, '#FFFFFF'], [28, '#B9C2D6'], [46, '#F7F9FF'], [58, '#7D879F'], [74, '#DCE3F2'], [100, '#8E98B2']]);

// ─── Skena ───────────────────────────────────────────────────────────────────

const chromeStar =
  shape(sparklePath(47, 53, 38), 'url(#chrome)') +
  flat(sparklePath(47, 53, 15), '#FFFFFF', 0.75) +
  shape(sparklePath(79, 21, 12), 'url(#chrome)', 1.8);

const barb = (x: number, y: number) => line(`M${x - 3.5} ${y - 4.5}L${x + 3.5} ${y + 4.5}M${x + 3.5} ${y - 4.5}L${x - 3.5} ${y + 4.5}`, INK, 1.9);
const barbedHeart =
  shape(heartPath(50, 51, 36), 'url(#red)') +
  flat('M24 34Q27 24 37 25Q31 30 28 40Q24 40 24 34Z', '#FFFFFF', 0.65) +
  rotate(-14, line('M8 52Q22 46 36 52T64 52T92 52', INK, 3.6) + line('M8 52Q22 46 36 52T64 52T92 52', '#C9D1E3', 1.4) + barb(22, 49.5) + barb(50, 52) + barb(78, 49.5));

const shades =
  line('M14 42L8 36M86 42L92 36', INK, 4) +
  line('M42 45Q50 39 58 45', INK, 4.2) +
  shape('M11 42Q27 33 44 42Q47 60 30 64Q12 64 11 42Z', INK) +
  shape('M89 42Q73 33 56 42Q53 60 70 64Q88 64 89 42Z', INK) +
  flat('M17 45Q22 41 29 41L20 56Q16 51 17 45Z', '#8D7BFF', 0.9) +
  flat('M62 45Q67 41 74 41L65 56Q61 51 62 45Z', '#8D7BFF', 0.9) +
  flat('M32 41L37 42L27 60L23 59Z', '#FFFFFF', 0.55) +
  flat('M77 41L82 42L72 60L68 59Z', '#FFFFFF', 0.55);

const vinyl =
  oval(50, 50, 40, 40, '#17131F') +
  [33, 27, 21].map(r => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="#4A4459" stroke-width="1"/>`).join('') +
  flat('M50 50L22 25Q30 15 42 12Z', '#FFFFFF', 0.28) +
  flat('M50 50L78 75Q70 85 58 88Z', '#FFFFFF', 0.28) +
  oval(50, 50, 14.5, 14.5, ACID) +
  flat(starPath(50, 50, 9.5, 4, 5), INK) +
  oval(50, 50, 1.8, 1.8, '#FFFFFF', false);

const cassette = rotate(
  -8,
  shape('M12 24H88Q92 24 92 28V72Q92 76 88 76H12Q8 76 8 72V28Q8 24 12 24Z', '#FF5A3C') +
    shape('M16 31H84V60H16Z', '#FFF6E3', 1.8) +
    flat('M16 38H84V42H16Z', INK) +
    shape('M27 46H73Q77 46 77 51Q77 56 73 56H27Q23 56 23 51Q23 46 27 46Z', INK, 1) +
    oval(32, 51, 4.2, 4.2, '#FFFFFF', false) +
    oval(68, 51, 4.2, 4.2, '#FFFFFF', false) +
    oval(32, 51, 1.6, 1.6, INK, false) +
    oval(68, 51, 1.6, 1.6, INK, false) +
    shape('M28 76L32 65H68L72 76Z', '#C73A22', 1.8) +
    oval(41, 71, 1.5, 1.5, INK, false) +
    oval(59, 71, 1.5, 1.5, INK, false)
);

const headphones =
  line('M18 58Q14 14 50 14Q86 14 82 58', INK, 10) +
  line('M18 58Q14 14 50 14Q86 14 82 58', 'url(#chrome)', 5.6) +
  shape('M12 54Q12 48 18 48H26Q31 48 31 54V78Q31 84 26 84H18Q12 84 12 78Z', '#2A2536') +
  shape('M88 54Q88 48 82 48H74Q69 48 69 54V78Q69 84 74 84H82Q88 84 88 78Z', '#2A2536') +
  shape('M26 50Q36 50 36 58V74Q36 82 26 82Z', ACID, 1.8) +
  shape('M74 50Q64 50 64 58V74Q64 82 74 82Z', ACID, 1.8) +
  flat(starPath(19, 66, 5, 2.1, 5), '#FFFFFF') +
  flat(starPath(81, 66, 5, 2.1, 5), '#FFFFFF');

const acidSmiley =
  shape(
    'M50 10Q88 12 88 48V74Q88 80 83 80Q78 80 78 73Q77 69 74 72V84Q74 90 69 90Q64 90 64 84V79Q62 75 59 79V82Q59 86 55 86Q51 86 51 82Q44 84 36 82V78Q34 75 32 79V86Q31 90 27 88Q24 87 24 82V72Q12 64 12 47Q13 12 50 10Z',
    ACID
  ) +
  flat('M22 38Q26 21 42 18Q30 26 27 41Q22 43 22 38Z', '#FFFFFF', 0.75) +
  line('M30 34L41 46M41 34L30 46M59 34L70 46M70 34L59 46', INK, 4.4) +
  line('M30 57Q35 63 40 58T50 58T60 58T70 57', INK, 3.6);

const flame =
  shape('M51 8Q56 24 69 34Q68 27 67 22Q88 40 86 62Q84 91 50 92Q16 91 14 62Q13 46 26 33Q27 42 32 46Q34 22 51 8Z', '#FF4B2B') +
  flat('M50 34Q53 46 63 52Q74 59 72 70Q69 86 50 87Q30 86 28 70Q28 61 34 55Q37 61 41 61Q42 45 50 34Z', '#FFA51F') +
  flat('M50 56Q53 64 59 68Q62 82 50 84Q38 82 41 70Q46 66 50 56Z', '#FFF07A') +
  line('M39 68L43 70M61 68L57 70', INK, 2.4) +
  line('M44 77Q50 81 56 77', INK, 2.2);

const skenaLabel = rotate(
  -7,
  shape('M8 33L13 30L18 33L24 30L30 33L36 30L42 33L48 30L54 33L60 30L66 33L72 30L78 33L84 30L92 33V68L87 71L81 68L75 71L69 68L63 71L57 68L51 71L45 68L39 71L33 68L27 71L21 68L15 71L8 68Z', '#17131F') +
    lettering('SKENA', LATIN, { cx: 50, cy: 49, size: 19, advance: 8.2, color: ACID, width: 3.8 }) +
    line('M16 65H84', '#FFFFFF', 1.2)
);

const ootdBurst =
  shape(starPath(50, 50, 43, 33, 14), '#FF3B6B') +
  `<circle cx="50" cy="50" r="28.5" fill="none" stroke="#FFFFFF" stroke-width="1.4"/>` +
  rotate(-10, lettering('OOTD', LATIN, { cx: 50, cy: 50, size: 17, advance: 8.1, color: '#FFFFFF', width: 4 })) +
  flat(sparklePath(50, 30, 5), '#FFFFFF') +
  flat(sparklePath(50, 70, 5), '#FFFFFF');

const sneaker =
  shape('M24 16H48L52 38Q58 52 78 56Q90 59 90 70V74H16V46Z', '#2A2536') +
  shape('M72 55Q90 58 90 71H66Q65 60 72 55Z', '#FFFDF6', 1.8) +
  shape('M14 71H91Q93 84 84 84H20Q13 84 14 71Z', '#FFFDF6') +
  line('M15 77H91', '#FF3B6B', 2) +
  line('M44 24L54 21M46 32L56 29M49 40L59 37M54 48L63 44', '#FFFFFF', 3) +
  oval(30, 38, 8.4, 8.4, '#FFFDF6', false) +
  flat(sparklePath(30, 38, 7), '#FF3B6B') +
  line('M24 16L48 16', ACID, 3);

const digicam = rotate(
  6,
  shape('M28 26L32 19H46L49 26Z', '#8E98B2') +
    shape('M14 26H86Q92 26 92 32V72Q92 78 86 78H14Q8 78 8 72V32Q8 26 14 26Z', 'url(#chrome)') +
    shape('M8 60H92V72Q92 78 86 78H14Q8 78 8 72Z', '#FF7BB0', 1.8) +
    oval(54, 52, 19, 19, '#2A2536') +
    oval(54, 52, 13, 13, '#4B3FA8') +
    oval(54, 52, 6.5, 6.5, '#17131F', false) +
    oval(48, 46, 3.6, 3.6, '#FFFFFF', false) +
    shape('M15 33H29V42H15Z', '#FFF7C2', 1.8) +
    oval(82, 35, 3, 3, '#FF3B3B', false)
) + flat(sparklePath(22, 24, 13), '#FFF27A') + flat(sparklePath(22, 24, 6), '#FFFFFF');

// ─── Cute ────────────────────────────────────────────────────────────────────

const bow = (cx: number, cy: number, s: number, fill: string, dark: string) =>
  `<g transform="translate(${cx} ${cy}) scale(${s})">` +
  shape('M-3 4L-14 24L-7 22L-3 27L2 7Z', fill, 2.2 / s) +
  shape('M3 4L14 24L7 22L3 27L-2 7Z', fill, 2.2 / s) +
  shape('M-3 0Q-18 -17 -28 -11Q-33 0 -28 11Q-18 15 -3 2Z', fill, 2.2 / s) +
  shape('M3 0Q18 -17 28 -11Q33 0 28 11Q18 15 3 2Z', fill, 2.2 / s) +
  line('M-8 -1Q-16 -6 -22 -4M-8 3Q-15 5 -20 6M8 -1Q16 -6 22 -4M8 3Q15 5 20 6', dark, 1.6 / s) +
  shape('M-5 -5Q0 -7 5 -5Q7 1 5 6Q0 8 -5 6Q-7 1 -5 -5Z', dark, 2.2 / s) +
  '</g>';

const cat =
  shape('M17 46Q13 22 20 15Q30 17 37 28Q50 24 63 28Q70 17 80 15Q87 22 83 46Q92 84 50 86Q8 84 17 46Z', '#FFF4E6') +
  flat('M22 33Q20 24 23 20Q29 23 32 29Z', '#FFB3C6') +
  flat('M78 33Q80 24 77 20Q71 23 68 29Z', '#FFB3C6') +
  flat('M41 27Q50 24 59 27Q58 39 50 41Q42 39 41 27Z', '#F6B26B') +
  face(50, 57, 15) +
  line('M10 56L20 58M10 65L20 64M90 56L80 58M90 65L80 64', INK, 1.6);

const bunny =
  shape('M32 44Q18 12 30 9Q42 9 44 38Z', '#FFFFFF') +
  shape('M68 44Q82 12 70 9Q58 9 56 38Z', '#FFFFFF') +
  flat('M34 37Q27 17 31 15Q37 17 39 36Z', '#FFB3C6') +
  flat('M66 37Q73 17 69 15Q63 17 61 36Z', '#FFB3C6') +
  shape('M50 35Q86 36 86 64Q84 89 50 89Q16 89 14 64Q14 36 50 35Z', '#FFFFFF') +
  face(50, 63, 14) +
  bow(72, 39, 0.5, '#FF8FB1', '#E85A88');

const bear =
  oval(24, 28, 13, 13, '#C98F5E') +
  oval(76, 28, 13, 13, '#C98F5E') +
  oval(24, 28, 6.5, 6.5, '#F5CFA6', false) +
  oval(76, 28, 6.5, 6.5, '#F5CFA6', false) +
  shape('M50 19Q88 21 87 55Q85 80 50 80Q15 80 13 55Q12 21 50 19Z', '#D9A06C') +
  oval(50, 58, 14, 11, '#FBE3C6', false) +
  oval(50, 53, 4, 2.9, INK, false) +
  line('M50 55V59M45 61Q48 64 50 60Q52 64 55 61', INK, 1.8) +
  oval(33, 48, 2.8, 3.4, INK, false) +
  oval(67, 48, 2.8, 3.4, INK, false) +
  oval(26, 57, 4.2, 2.6, '#FF9D8A', false) +
  oval(74, 57, 4.2, 2.6, '#FF9D8A', false) +
  shape(heartPath(50, 83, 11), '#FF5C8A', 2) +
  shape('M30 76Q38 73 41 80Q40 86 32 85Z', '#D9A06C', 2) +
  shape('M70 76Q62 73 59 80Q60 86 68 85Z', '#D9A06C', 2);

const cloud =
  shape('M26 74Q9 73 9 58Q10 45 23 44Q25 25 44 25Q57 25 62 36Q79 32 83 47Q93 51 91 62Q89 74 75 74Z', 'url(#cloud)') +
  face(50, 55, 12) +
  shape(starPath(74, 24, 10, 4.8, 5), '#FFE066', 1.8) +
  flat('M22 83Q27 77 27 83Q27 88 24.500 88Q22 88 22 83Z', '#8FD3FF') +
  flat('M48 85Q53 79 53 85Q53 90 50.500 90Q48 90 48 85Z', '#8FD3FF') +
  flat('M73 83Q78 77 78 83Q78 88 75.500 88Q73 88 73 83Z', '#8FD3FF');

const glossyHeart =
  shape(heartPath(50, 53, 39), 'url(#pink)') +
  flat('M20 40Q20 24 35 23Q42 24 39 28Q29 30 27 43Q22 48 20 40Z', '#FFFFFF', 0.85) +
  oval(27, 52, 2.8, 2.8, '#FFFFFF', false) +
  flat(sparklePath(73, 36, 9), '#FFFFFF');

const strawberry =
  shape('M50 92Q18 74 15 46Q15 29 32 29Q43 29 50 34Q57 29 68 29Q85 29 85 46Q82 74 50 92Z', '#FF4D6D') +
  flat('M23 43Q24 35 31 35Q27 41 27 49Q23 50 23 43Z', '#FFFFFF', 0.6) +
  [[35, 48], [50, 45], [66, 48], [40, 77], [60, 77], [50, 84]].map(([x, y]) => oval(x, y, 1.4, 2.2, '#FFE28A', false)).join('') +
  face(50, 61, 12, '#FF9DB5') +
  shape('M50 34Q40 41 28 36Q32 28 41 27Q36 20 39 15Q47 18 49 25Q52 12 60 10Q62 18 57 26Q68 24 73 34Q60 41 50 34Z', '#5DBB63');

const cherries =
  line('M31 60Q36 34 62 15M69 64Q70 38 62 15', INK, 5.2) +
  line('M31 60Q36 34 62 15M69 64Q70 38 62 15', '#5DBB63', 2.4) +
  shape('M62 15Q76 6 90 15Q82 30 62 15Z', '#7BD17F') +
  oval(30, 68, 19, 19, '#FF3F62') +
  oval(70, 72, 18, 18, '#FF3F62') +
  oval(23, 59, 4, 5, '#FFFFFF', false) +
  oval(63, 63, 4, 5, '#FFFFFF', false) +
  face(31, 69, 6.5, '#FF9DB5') +
  face(71, 73, 6.5, '#FF9DB5');

const daisy =
  Array.from({ length: 10 }, (_, i) => rotate(i * 36, oval(50, 23, 9.5, 16, i % 2 ? '#FFFFFF' : '#FFE3EE'))).join('') +
  oval(50, 50, 19, 19, '#FFD23F') +
  face(50, 49, 8, '#FF9D5C');

const cupcake =
  shape('M23 55H77L70 88Q69 91 66 91H34Q31 91 30 88Z', '#FFB3C6') +
  line('M36 57L39 89M50 57V89M64 57L61 89', '#E87A9B', 2) +
  shape('M20 56Q12 44 25 40Q24 27 38 28Q42 15 52 16Q64 17 64 28Q78 28 76 40Q88 45 80 56Q50 63 20 56Z', '#FFF6E9') +
  line('M27 43Q44 49 72 41M38 31Q50 36 62 30', '#F3D3BF', 2) +
  oval(50, 13, 6.5, 6.5, '#FF3F62') +
  [[33, 37, '#FF8FB1'], [57, 41, '#8FD3FF'], [68, 48, '#FFD23F'], [42, 51, '#8EDB9A'], [48, 25, '#FFD23F']]
    .map(([x, y, c]) => rotate(35, oval(x as number, y as number, 2.8, 1.3, c as string, false), x as number, y as number))
    .join('');

const smilingStar =
  shape('M50 10Q55 10 59 21Q62 31 66 33Q71 35 81 35Q93 37 89 44Q86 50 78 56Q73 60 75 66Q78 75 78 82Q77 91 68 87Q60 83 54 79Q50 77 46 79Q40 83 32 87Q23 91 22 82Q22 75 25 66Q27 60 22 56Q14 50 11 44Q7 37 19 35Q29 35 34 33Q38 31 41 21Q45 10 50 10Z', 'url(#gold)') +
  flat('M41 31Q44 20 48 18Q49 27 45 34Z', '#FFFFFF', 0.7) +
  face(50, 52, 12);

const iceCream =
  shape('M30 54H70L51 92Q50 94 49 92Z', '#F2B56B') +
  line('M37 56L55 82M48 56L60 73M63 56L45 82M52 56L40 73', '#C98239', 1.6) +
  shape('M22 50Q18 20 50 18Q82 20 78 50Q80 60 72 58Q68 66 62 59Q56 68 50 59Q44 68 38 59Q32 66 28 58Q20 60 22 50Z', '#FFB3D1') +
  face(50, 42, 11, '#FF7FA6') +
  shape('M30 27Q36 11 52 12Q68 12 71 28Q64 33 60 27Q55 35 49 28Q43 35 39 28Q34 33 30 27Z', '#7A4A35', 2) +
  shape('M61 15L72 3L76 6L67 19Z', '#F2B56B', 1.8);

// ─── Korea ───────────────────────────────────────────────────────────────────

const fingerHeart =
  shape('M30 94V72Q18 62 20 49Q22 43 29 45L33 47Q33 38 40 38Q45 38 46 43L60 25Q65 20 70 25Q73 29 69 34L59 48Q73 48 74 58Q75 70 66 76V94Z', '#FFD9BF') +
  shape('M31 47L47 60Q52 64 56 60Q59 56 55 52L43 33Q39 27 34 30Q29 34 33 40L39 52', '#FFD9BF') +
  line('M59 48L52 56M74 59Q66 59 60 63M72 67Q65 66 60 69', INK, 2) +
  flat('M65 25Q69 25 69 29L66 33Q62 31 65 25Z', '#FF9DB5') +
  flat('M35 33Q39 30 41 35L42 38Q37 39 35 33Z', '#FF9DB5') +
  shape('M28 84H68V95H28Z', '#FF8FB1') +
  shape(heartPath(52, 15, 10), '#FF3F62', 2) +
  line('M27 18L22 13M77 14L83 10M24 27H17', '#FF3F62', 2.6);

const bubble = (fill: string) =>
  shape('M18 18H82Q93 18 93 29V61Q93 72 82 72H45L31 88L32 72H18Q7 72 7 61V29Q7 18 18 18Z', fill);
const saranghae =
  bubble('#FF8FB1') +
  lettering('사랑해', HANGUL, { cx: 50, cy: 44, size: 21, advance: 12.2, color: '#FFFFFF', width: 4 }) +
  shape(heartPath(86, 18, 8.5), '#FF3F62', 2);
const annyeong =
  bubble('#FFE37A') +
  lettering('안녕', HANGUL, { cx: 50, cy: 45, size: 27, advance: 13, color: INK, width: 4.4 }) +
  line('M84 81Q90 80 92 74M78 88Q90 88 95 80', INK, 2.4);
const choego =
  shape(starPath(50, 50, 44, 35, 18), '#4D7CFF') +
  `<circle cx="50" cy="50" r="30.5" fill="none" stroke="#FFE37A" stroke-width="1.8"/>` +
  rotate(-8, lettering('최고', HANGUL, { cx: 50, cy: 50, size: 25, advance: 12.8, color: '#FFFFFF', width: 4.4 })) +
  shape(starPath(81, 18, 10, 4.8, 5), '#FFE066', 1.8);

const lightstick = rotate(
  14,
  shape('M43 55H57L55 91Q55 94 50 94Q45 94 45 91Z', '#FFFFFF') +
    line('M46 68H54M46 74H54', '#B79CFF', 2.4) +
    shape('M38 52H62V59Q50 64 38 59Z', '#B79CFF') +
    oval(50, 31, 24, 24, 'url(#glow)') +
    shape(heartPath(50, 32, 12), '#FF5C8A', 1.8) +
    flat('M32 28Q34 16 45 13Q37 20 37 31Q33 33 32 28Z', '#FFFFFF', 0.9)
) + flat(sparklePath(20, 19, 8), '#FFE066') + flat(sparklePath(89, 58, 7), '#FFE066') + flat(sparklePath(22, 52, 5), '#FF9DC4');

const person = (x: number, y: number, hair: string, shirt: string, extra = '') =>
  flat(`M${x - 9} ${y + 15}Q${x - 8} ${y + 7} ${x} ${y + 7}Q${x + 8} ${y + 7} ${x + 9} ${y + 15}Z`, shirt) +
  oval(x, y, 7, 7.4, '#FFD9BF', false) +
  flat(`M${x - 8} ${y + 2}Q${x - 9} ${y - 9} ${x} ${y - 9}Q${x + 9} ${y - 9} ${x + 8} ${y + 2}Q${x + 5} ${y - 4} ${x - 1} ${y - 4}Q${x - 6} ${y - 4} ${x - 8} ${y + 2}Z`, hair) +
  oval(x - 2.700, y + 1, 0.9, 1.1, INK, false) +
  oval(x + 2.700, y + 1, 0.9, 1.1, INK, false) +
  line(`M${x - 1.6} ${y + 3.6}Q${x} ${y + 5} ${x + 1.6} ${y + 3.6}`, INK, 1) +
  extra;
const photoStrip = rotate(
  9,
  shape('M29 6H71V94H29Z', '#17131F') +
    flat('M33 10H67V34H33Z', '#FFC2D6') +
    flat('M33 37H67V61H33Z', '#BFE3FF') +
    flat('M33 64H67V85H33Z', '#FFF0A8') +
    person(50, 19, '#3A2A2A', '#FFFFFF', flat(heartPath(62, 15, 3), '#FF3F62')) +
    person(42, 46, '#3A2A2A', '#FF8FB1') +
    person(58, 46, '#7A4A35', '#FFFFFF') +
    person(50, 70, '#3A2A2A', '#8D7BFF', flat(sparklePath(62, 70, 3.4), '#FF8FB1') + flat(sparklePath(38, 70, 3.4), '#FF8FB1')) +
    flat(heartPath(50, 89.500, 2.4), '#FFFFFF')
);

const bananaMilk =
  line('M56 20L62 4L72 4', INK, 5.4) +
  line('M56 20L62 4L72 4', '#FF8FB1', 2.6) +
  shape('M33 20H67V29H33Z', '#5DBB63') +
  shape('M35 29H65Q80 37 78 53Q72 57 78 61Q80 88 68 92H32Q20 88 22 61Q28 57 22 53Q20 37 35 29Z', '#FFF0A0') +
  flat('M29 44Q30 37 37 35Q33 42 33 51Q29 52 29 44Z', '#FFFFFF', 0.9) +
  shape('M24 60Q50 66 76 60Q78 74 74 82Q50 88 26 82Q22 74 24 60Z', '#FFD23F', 1.8) +
  face(50, 47, 11, '#FFB070') +
  shape('M39 68Q46 80 62 73Q65 70 61 68Q50 73 43 66Z', '#FFF6C9', 1.6);

const fishBread =
  shape('M66 50Q76 34 92 29Q88 40 89 50Q88 60 92 71Q76 66 66 50Z', '#E9A24C') +
  shape('M8 52Q16 25 43 25Q66 27 74 50Q66 75 43 77Q16 76 8 52Z', '#F4B860') +
  line('M81 40L75 46M83 50H75M81 61L75 55', '#B86F22', 2) +
  line('M39 32Q47 51 39 70', '#B86F22', 2.4) +
  line('M47 39Q53 43 47 47M47 52Q53 56 47 60M57 39Q63 43 57 47M57 52Q63 56 57 60', '#B86F22', 2.2) +
  oval(25, 45, 3.4, 4, INK, false) +
  oval(26, 43.500, 1.3, 1.3, '#FFFFFF', false) +
  oval(26, 55, 4, 2.4, '#FF9D8A', false) +
  line('M11 54Q15 59 19 55', INK, 2) +
  line('M40 17Q36 13 40 9M50 17Q46 13 50 9', '#FFFFFF', 2.6);

const gimbap =
  oval(50, 52, 40, 37, '#23402F') +
  oval(50, 52, 33.500, 30.500, '#FFFDF6') +
  shape('M30 37H42V48H30Z', '#FFD23F', 1.8) +
  shape('M44 32H56V45H44Z', '#FF8A3D', 1.8) +
  shape('M58 37H70V48H58Z', '#5DBB63', 1.8) +
  face(50, 60, 13) +
  oval(40, 25.500, 1, 1.8, '#E8D9B5', false) +
  oval(62, 26.500, 1, 1.8, '#E8D9B5', false);

const blossom = (cx: number, cy: number, r: number) =>
  Array.from({ length: 5 }, (_, i) =>
    rotate(i * 72, shape(`M${cx} ${cy}Q${cx - r * 0.85} ${cy - r * 0.55} ${cx - r * 0.32} ${cy - r}L${cx} ${cy - r * 0.8}L${cx + r * 0.32} ${cy - r}Q${cx + r * 0.85} ${cy - r * 0.55} ${cx} ${cy}Z`, '#FFC7DA', 1.6), cx, cy)
  ).join('') +
  oval(cx, cy, r * 0.2, r * 0.2, '#FF6F9C', false) +
  Array.from({ length: 5 }, (_, i) => rotate(i * 72 + 36, line(`M${cx} ${cy}V${cy - r * 0.42}`, '#FF6F9C', 1.2), cx, cy)).join('');
const sakura =
  line('M10 88Q36 74 50 54Q62 34 90 24M50 54Q42 42 26 38', INK, 6.4) +
  line('M10 88Q36 74 50 54Q62 34 90 24M50 54Q42 42 26 38', '#8A5A44', 3.6) +
  blossom(30, 35, 20) +
  blossom(62, 58, 23) +
  blossom(76, 25, 16) +
  oval(26, 76, 4, 5, '#FF8FB1') +
  flat('M82 80Q90 74 92 82Q88 88 82 80Z', '#FFC7DA');

const tulip = (x: number, y: number, fill: string) =>
  line(`M${x} ${y + 10}L50 78`, INK, 5) +
  line(`M${x} ${y + 10}L50 78`, '#5DBB63', 2.6) +
  shape(`M${x - 11} ${y - 8}Q${x - 5} ${y - 7} ${x - 4} ${y - 2}Q${x} ${y - 13} ${x + 4} ${y - 2}Q${x + 5} ${y - 7} ${x + 11} ${y - 8}Q${x + 13} ${y + 13} ${x} ${y + 13}Q${x - 13} ${y + 13} ${x - 11} ${y - 8}Z`, fill);
const bouquet =
  tulip(23, 33, '#FFD23F') +
  tulip(77, 33, '#B79CFF') +
  tulip(50, 22, '#FF8FB1') +
  tulip(37, 39, '#FFFFFF') +
  tulip(63, 39, '#FF5C6F') +
  shape('M20 49L50 60L80 49L61 93H39Z', '#FFE3EE') +
  line('M33 56L45 91M67 56L55 91', '#F2A9C2', 1.8) +
  bow(50, 75, 0.55, '#FF5C8A', '#D93A6C');

const doodleHearts =
  line(heartPath(42, 54, 31), '#FF3F62', 6) +
  line('M24 38Q27 31 34 31', '#FF9DB5', 4) +
  line(heartPath(79, 25, 12), '#FF8FB1', 4.6) +
  line(heartPath(82, 72, 9), '#FF3F62', 4) +
  line('M54 12L57 20M67 9L65 13', '#FF8FB1', 3.6);

// ─── Daftar stiker ───────────────────────────────────────────────────────────

export const STICKER_DEFINITIONS: StickerDefinition[] = [
  { id: 'sticker-chrome-star', name: 'Chrome Star', category: 'Skena', svg: dieCut(chromeStar, CHROME) },
  { id: 'sticker-barbed-heart', name: 'Barbed Heart', category: 'Skena', svg: dieCut(barbedHeart, gradient('red', [[0, '#FF5D73'], [60, '#E0183C'], [100, '#8F0A2A']])) },
  { id: 'sticker-y2k-shades', name: 'Y2K Shades', category: 'Skena', svg: dieCut(shades) },
  { id: 'sticker-vinyl', name: 'Piringan Hitam', category: 'Skena', svg: dieCut(vinyl) },
  { id: 'sticker-cassette', name: 'Kaset Mixtape', category: 'Skena', svg: dieCut(cassette) },
  { id: 'sticker-headphones', name: 'Headphone', category: 'Skena', svg: dieCut(headphones, CHROME) },
  { id: 'sticker-acid-smiley', name: 'Acid Smiley', category: 'Skena', svg: dieCut(acidSmiley) },
  { id: 'sticker-flame', name: 'Api Membara', category: 'Skena', svg: dieCut(flame) },
  { id: 'sticker-skena-label', name: 'Label Skena', category: 'Skena', svg: dieCut(skenaLabel) },
  { id: 'sticker-ootd', name: 'OOTD', category: 'Skena', svg: dieCut(ootdBurst) },
  { id: 'sticker-sneaker', name: 'Sneaker High-Top', category: 'Skena', svg: dieCut(sneaker) },
  { id: 'sticker-digicam', name: 'Digicam Flash', category: 'Skena', svg: dieCut(digicam, CHROME) },

  { id: 'sticker-cat', name: 'Kucing Krem', category: 'Cute', svg: dieCut(cat) },
  { id: 'sticker-bunny', name: 'Kelinci Pita', category: 'Cute', svg: dieCut(bunny) },
  { id: 'sticker-bear', name: 'Beruang Peluk', category: 'Cute', svg: dieCut(bear) },
  { id: 'sticker-cloud', name: 'Awan Senyum', category: 'Cute', svg: dieCut(cloud, gradient('cloud', [[0, '#FFFFFF'], [100, '#CFE9FF']])) },
  { id: 'sticker-glossy-heart', name: 'Hati Glossy', category: 'Cute', svg: dieCut(glossyHeart, gradient('pink', [[0, '#FFA3C4'], [100, '#FF3F7F']])) },
  { id: 'sticker-coquette-bow', name: 'Pita Coquette', category: 'Cute', svg: dieCut(bow(50, 40, 1.36, '#FFB3CB', '#F0739B')) },
  { id: 'sticker-strawberry', name: 'Stroberi', category: 'Cute', svg: dieCut(strawberry) },
  { id: 'sticker-cherries', name: 'Ceri Kembar', category: 'Cute', svg: dieCut(cherries) },
  { id: 'sticker-daisy', name: 'Bunga Daisy', category: 'Cute', svg: dieCut(daisy) },
  { id: 'sticker-cupcake', name: 'Cupcake', category: 'Cute', svg: dieCut(cupcake) },
  { id: 'sticker-smiling-star', name: 'Bintang Senyum', category: 'Cute', svg: dieCut(smilingStar, gradient('gold', [[0, '#FFF09A'], [100, '#FFC22E']])) },
  { id: 'sticker-ice-cream', name: 'Es Krim', category: 'Cute', svg: dieCut(iceCream) },

  { id: 'sticker-finger-heart', name: 'Finger Heart', category: 'Korea', svg: dieCut(fingerHeart) },
  { id: 'sticker-saranghae', name: 'Saranghae', category: 'Korea', svg: dieCut(saranghae) },
  { id: 'sticker-annyeong', name: 'Annyeong', category: 'Korea', svg: dieCut(annyeong) },
  { id: 'sticker-choego', name: 'Choego', category: 'Korea', svg: dieCut(choego) },
  { id: 'sticker-lightstick', name: 'Lightstick', category: 'Korea', svg: dieCut(lightstick, gradient('glow', [[0, '#FFF3FA'], [100, '#E3D4FF']])) },
  { id: 'sticker-photo-strip', name: 'Photo Strip', category: 'Korea', svg: dieCut(photoStrip) },
  { id: 'sticker-banana-milk', name: 'Banana Milk', category: 'Korea', svg: dieCut(bananaMilk) },
  { id: 'sticker-bungeoppang', name: 'Bungeoppang', category: 'Korea', svg: dieCut(fishBread) },
  { id: 'sticker-gimbap', name: 'Gimbap', category: 'Korea', svg: dieCut(gimbap) },
  { id: 'sticker-sakura', name: 'Sakura', category: 'Korea', svg: dieCut(sakura) },
  { id: 'sticker-tulip-bouquet', name: 'Buket Tulip', category: 'Korea', svg: dieCut(bouquet) },
  { id: 'sticker-doodle-hearts', name: 'Doodle Hati', category: 'Korea', svg: dieCut(doodleHearts) },
];

export function getDefaultScrapbookAssets(): Array<{
  id: string;
  name: string;
  category: StickerCategory;
  type: 'sticker';
  url: string;
  resolvedUrl: string;
  is_active: boolean;
  isLocal: boolean;
}> {
  return STICKER_DEFINITIONS.map(item => {
    const encodedSvg = `data:image/svg+xml;utf8,${encodeURIComponent(item.svg)}`;
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      type: 'sticker' as const,
      url: encodedSvg,
      resolvedUrl: encodedSvg,
      is_active: true,
      isLocal: true,
    };
  });
}

const categoryByName = new Map(STICKER_DEFINITIONS.map(item => [item.name, item.category]));

/** Gaya stiker. Stiker bawaan yang sudah diunggah ke server dikenali dari namanya. */
export const getStickerGroup = (name: string): StickerCategory | 'Unggahan' => categoryByName.get(name) ?? 'Unggahan';
