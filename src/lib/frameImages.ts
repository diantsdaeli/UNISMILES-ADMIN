import {
  dataUrlToFile,
  fetchReusableAssets,
  uploadReusableAsset,
  type AssetType,
  type ReusableAsset,
} from './assets';
import type { AssetElement, CreateTemplatePayload, UpdateTemplatePayload } from './templates';

const STICKER_SIZE = 512;

const isManagedPath = (url?: string | null) => Boolean(url && url.startsWith('/uploads/') && !url.includes('/sim-'));

/** Backend hanya menerima PNG/JPG/WebP, jadi stiker SVG bawaan diubah ke PNG. */
async function svgToPngFile(dataUrl: string, filename: string): Promise<File> {
  let svg = await (await fetch(dataUrl)).text();
  if (!/<svg[^>]*\swidth=/.test(svg)) {
    svg = svg.replace('<svg', `<svg width="${STICKER_SIZE}" height="${STICKER_SIZE}"`);
  }
  const objectUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = STICKER_SIZE;
    canvas.height = STICKER_SIZE;
    canvas.getContext('2d')!.drawImage(image, 0, 0, STICKER_SIZE, STICKER_SIZE);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Gagal mengubah stiker menjadi PNG.');
    return new File([blob], filename, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadImage(url: string, name: string, type: AssetType): Promise<ReusableAsset> {
  if (!url.startsWith('data:')) {
    throw new Error(`Gambar "${name}" tidak tersimpan di server. Unggah ulang gambarnya.`);
  }
  const base = name.replace(/[^a-zA-Z0-9-]+/g, '_').slice(0, 60) || 'gambar';
  const file = url.startsWith('data:image/svg+xml')
    ? await svgToPngFile(url, `${base}.png`)
    : await dataUrlToFile(url, `${base}.${/^data:image\/(\w+)/.exec(url)?.[1] ?? 'png'}`);
  return uploadReusableAsset(file, name, type, { simulate: false });
}

/**
 * Mengunggah semua gambar frame yang masih lokal, lalu mengganti alamatnya
 * dengan alamat server supaya frame bisa dibaca kiosk.
 */
export async function uploadFrameImages<T extends CreateTemplatePayload | UpdateTemplatePayload>(
  payload: T
): Promise<T> {
  const config = payload.layout_config;
  if (!config) return payload;

  const uploaded = new Map<string, ReusableAsset>();
  let library: ReusableAsset[] | null = null;

  const toServerElement = async (element: AssetElement): Promise<AssetElement> => {
    if (isManagedPath(element.url)) return { ...element, content: element.url };
    let asset = uploaded.get(element.url);
    if (!asset && String(element.assetId).startsWith('sticker-')) {
      // Stiker bawaan cukup diunggah sekali, lalu dipakai ulang
      library ??= await fetchReusableAssets('sticker');
      asset = library.find(a => a.name === element.name);
    }
    asset ??= await uploadImage(element.url, element.name || 'Stiker', 'sticker');
    uploaded.set(element.url, asset);
    return { ...element, assetId: asset.id, url: asset.url, content: asset.url };
  };

  const assetElements: AssetElement[] = [];
  for (const element of config.assetElements ?? []) {
    assetElements.push(await toServerElement(element));
  }

  let overlayUrl = payload.frame_type === 'png' ? config.overlayUrl || '' : '';
  if (payload.frame_type === 'png') {
    if (!overlayUrl) throw new Error('Pilih gambar background terlebih dahulu.');
    if (!isManagedPath(overlayUrl)) {
      overlayUrl = (await uploadImage(overlayUrl, `${payload.name || 'Frame'} - background`.slice(0, 160), 'overlay')).url;
    }
  }

  const backgroundConfig = config.backgroundConfig && { ...config.backgroundConfig };
  if (backgroundConfig) {
    if (overlayUrl) backgroundConfig.imageUrl = overlayUrl;
    else delete backgroundConfig.imageUrl;
  }

  return {
    ...payload,
    // Gambar disimpan di layout_config.overlayUrl saja: backend tidak memperbarui kolom
    // image_url saat edit, sehingga kiosk akan terus menampilkan gambar lama bila diisi.
    image_url: '',
    layout_config: { ...config, assetElements, overlayUrl, backgroundConfig },
  };
}
