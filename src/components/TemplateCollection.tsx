import React, { useState } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { uploadReusableAsset } from '../lib/assets';
import { LAYOUT_PRESETS } from '../lib/layoutPresets';
import { buildCollectionPayload, collectionImageUrl, TEMPLATE_COLLECTION, type CollectionTemplate } from '../lib/templateCollection';
import { createTemplate, type Template } from '../lib/templates';
import { cn } from '../lib/utils';

const GROUPS = [
  { title: 'Natal', prefix: 'natal' },
  { title: 'Tahun Baru 2027', prefix: 'nye' },
  { title: 'Mahasiswa', prefix: '' },
];
const groupOf = (item: CollectionTemplate) =>
  GROUPS.find(group => group.prefix && item.key.startsWith(group.prefix)) ?? GROUPS[2];

interface TemplateCollectionProps {
  templates: Template[];
  initialLayoutId: string;
  readOnly: boolean;
  pricesFor: (layoutId: string) => { digital: number; print: number };
  onAdded: (layoutId: string) => void;
  onClose: () => void;
}

/** Pilih frame siap pakai, lalu tambahkan ke galeri dengan satu klik. */
export const TemplateCollection: React.FC<TemplateCollectionProps> = ({ templates, initialLayoutId, readOnly, pricesFor, onAdded, onClose }) => {
  const [layoutId, setLayoutId] = useState(initialLayoutId);
  const [adding, setAdding] = useState<string | null>(null);
  // Daftar galeri baru dimuat ulang setelah selesai; ini mencegah frame ditambah dua kali
  const [added, setAdded] = useState<string[]>([]);

  const preset = LAYOUT_PRESETS.find(p => p.id === layoutId)!;
  const items = TEMPLATE_COLLECTION.filter(item => item.layoutId === layoutId);
  const isOwned = (item: CollectionTemplate) =>
    added.includes(item.key) || templates.some(t => t.name === item.name && t.layoutId === item.layoutId);
  const missing = items.filter(item => !isOwned(item));

  const add = async (wanted: CollectionTemplate[]) => {
    if (readOnly) return void toast.info('Mode simulasi: perubahan tidak disimpan ke server.');
    let done = 0;
    try {
      for (const item of wanted) {
        setAdding(item.key);
        const response = await fetch(collectionImageUrl(item.key));
        if (!response.ok) throw new Error('Gambar frame tidak ditemukan.');
        const file = new File([await response.blob()], `${item.key}.webp`, { type: 'image/webp' });
        const asset = await uploadReusableAsset(file, item.name, 'overlay', { simulate: false });
        await createTemplate(buildCollectionPayload(item, asset.url, pricesFor(item.layoutId)), { simulate: false });
        setAdded(keys => [...keys, item.key]);
        done += 1;
      }
      toast.success(done === 1 ? `"${wanted[0].name}" masuk ke galeri.` : `${done} frame masuk ke galeri.`);
    } catch (err: any) {
      const reason = err?.response?.data?.message || err?.message || 'Gagal menambahkan frame.';
      toast.error(done ? `${done} frame masuk, sisanya gagal: ${reason}` : reason);
    } finally {
      setAdding(null);
      if (done) onAdded(layoutId);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-4 bg-navy/65" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-koleksi"
        onClick={event => event.stopPropagation()}
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-3xl bg-card shadow-soft"
      >
        <header className="flex items-start justify-between gap-4 px-7 pt-6 pb-4">
          <div>
            <h2 id="judul-koleksi" className="text-2xl text-primary">Koleksi frame</h2>
            <p className="text-sm text-muted mt-1">Klik Tambah, frame langsung masuk ke galeri dan siap dipakai.</p>
          </div>
          <button type="button" aria-label="Tutup" onClick={onClose} className="p-2 rounded-full text-muted hover:bg-well cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 px-7 pb-4">
          <div role="group" aria-label="Jenis strip" className="flex flex-wrap gap-1.5">
            {LAYOUT_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === layoutId}
                disabled={adding !== null}
                onClick={() => setLayoutId(p.id)}
                className={cn(
                  'h-9 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed',
                  p.id === layoutId ? 'bg-primary text-primary-foreground' : 'text-muted hover:bg-baby/50 hover:text-foreground'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          {missing.length > 1 && (
            <button
              type="button"
              disabled={adding !== null}
              onClick={() => add(missing)}
              className="h-9 px-4 rounded-full border border-sky text-primary text-sm font-semibold hover:bg-baby/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              {adding ? 'Menambahkan...' : `Tambah semua (${missing.length})`}
            </button>
          )}
        </div>

        <div className="px-7 pb-7 space-y-7 overflow-y-auto">
          {GROUPS.map(group => (
            <section key={group.title}>
              <h3 className="mb-3 text-sm">{group.title}</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4">
                {items.filter(item => groupOf(item) === group).map(item => {
                  const owned = isOwned(item);
                  const busy = adding === item.key;
                  return (
                    <article key={item.key} className="flex flex-col gap-3 p-3 rounded-2xl bg-well">
                      {/* Biru muda di balik lubang menunjukkan bentuk area fotonya */}
                      <div className={cn('flex justify-center', preset.cols === 1 && preset.rows > 1 ? 'h-72' : 'h-52')}>
                        <img
                          src={collectionImageUrl(item.key)}
                          alt={`Frame ${item.name}`}
                          loading="lazy"
                          className="max-h-full max-w-full m-auto rounded-sm"
                          style={{ aspectRatio: `${preset.width} / ${preset.height}`, background: 'linear-gradient(#DCEAF4, #9CC7E6)' }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold leading-snug">{item.name}</p>
                      </div>
                      <button
                        type="button"
                        disabled={owned || adding !== null}
                        onClick={() => add([item])}
                        className={cn(
                          'h-9 flex items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors',
                          owned ? 'text-emerald-700' : 'bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer disabled:opacity-50'
                        )}
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : owned ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                        {owned ? 'Sudah ada' : 'Tambah'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
