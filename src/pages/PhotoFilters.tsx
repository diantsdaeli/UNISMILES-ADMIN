import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../components/AuthProvider';
import { DataSourceMode, getDataSourceMode } from '../lib/dataSourceConfig';
import { createFilter, deleteFilter, fetchFilters, installFilterCollection, updateFilter } from '../lib/filterService';
import {
  DEFAULT_FILTERS,
  FILTER_STYLES,
  getFilterDescription,
  getFilterStyle,
  type PhotoFilter,
} from '../lib/photoFilterPresets';
import { isTemplateLiveMode } from '../lib/templates';
import { cn } from '../lib/utils';

export { DEFAULT_FILTERS };
export type { PhotoFilter };

/**
 * PERHATIAN ARSITEKTUR PENYIMPANAN:
 * localStorage Admin ('unismiles_photo_filters_v2') dan localStorage Kiosk ('pb_filters')
 * adalah DUA PENYIMPANAN TERPISAH (SEPARATE STORAGE DOMAINS).
 * Di mode simulasi, perubahan hanya ada di browser Admin. Di mode lokal, filter dibaca
 * dan disimpan lewat /api/v1/filters pada backend di komputer ini.
 */
const FILTERS_STORAGE_KEY = 'unismiles_photo_filters_v2';
const PREVIEW_PHOTO = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=500&fit=crop';

const SLIDERS = [
  { fn: 'brightness', label: 'Terang', min: 0.5, max: 1.5, step: 0.01, neutral: 1, unit: '' },
  { fn: 'contrast', label: 'Kontras', min: 0.5, max: 1.6, step: 0.01, neutral: 1, unit: '' },
  { fn: 'saturate', label: 'Warna', min: 0, max: 2, step: 0.01, neutral: 1, unit: '' },
  { fn: 'sepia', label: 'Hangat', min: 0, max: 1, step: 0.01, neutral: 0, unit: '' },
  { fn: 'grayscale', label: 'Hitam putih', min: 0, max: 1, step: 0.01, neutral: 0, unit: '' },
  { fn: 'hue-rotate', label: 'Rona', min: -180, max: 180, step: 1, neutral: 0, unit: 'deg' },
] as const;

const readSlider = (css: string, fn: string, neutral: number) => {
  const match = new RegExp(`${fn}\\(\\s*(-?[\\d.]+)(%?)`).exec(css);
  if (!match) return neutral;
  return match[2] ? Number(match[1]) / 100 : Number(match[1]);
};

/** Mengubah satu fungsi filter tanpa menggeser urutan fungsi lain (urutan memengaruhi hasil). */
const writeSlider = (css: string, fn: string, value: number, neutral: number, unit: string) => {
  const base = css.trim() === 'none' ? '' : css.trim();
  const next = value === neutral ? '' : `${fn}(${value}${unit})`;
  const pattern = new RegExp(`${fn}\\([^)]*\\)`);
  const result = pattern.test(base) ? base.replace(pattern, next) : `${base} ${next}`;
  return result.replace(/\s+/g, ' ').trim() || 'none';
};

const primaryButton =
  'h-10 flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:brightness-110 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const quietButton =
  'h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-sm text-foreground hover:bg-baby/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

interface PhotoFiltersProps {
  embedded?: boolean;
  mode?: DataSourceMode;
}

type Draft = { id: string | null; name: string; cssFilter: string; enabled: boolean };

export const PhotoFilters: React.FC<PhotoFiltersProps> = ({ embedded = false, mode }) => {
  const isLive = isTemplateLiveMode();
  const { isSuperAdmin } = useAuth();
  // Filter dipakai semua kiosk, jadi backend hanya mengizinkan Super Admin mengubahnya.
  const isPartner = isLive && !isSuperAdmin;
  const isSimReadOnly = !isLive && (mode || getDataSourceMode()) === 'AUTHORIZED_READ_ONLY';
  const isReadOnly = isSimReadOnly || isPartner;

  const [filters, setFilters] = useState<PhotoFilter[]>(() => {
    if (isLive) return [];
    try {
      const saved = localStorage.getItem(FILTERS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_FILTERS;
    } catch {
      return DEFAULT_FILTERS;
    }
  });
  const [loading, setLoading] = useState(isLive);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedStyle, setStyle] = useState<string>('Semua');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<PhotoFilter | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFilters(await fetchFilters());
    } catch (err: any) {
      setError(
        err?.response?.status === 404
          ? 'Backend yang sedang berjalan belum memuat fitur filter. Hentikan lalu jalankan ulang backend, kemudian coba lagi.'
          : err?.response?.data?.message || err?.message || 'Backend tidak dapat dihubungi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLive) load();
  }, [isLive, load]);

  useEffect(() => {
    if (isLive || isReadOnly) return;
    try {
      localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // Penyimpanan browser penuh atau diblokir: perubahan tetap berlaku sampai halaman ditutup
    }
  }, [filters, isLive, isReadOnly]);

  const run = async (action: () => Promise<void>, success: string) => {
    if (isReadOnly || busy) return;
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Perubahan gagal disimpan.');
    } finally {
      setBusy(false);
    }
  };

  const toggleFilter = (filter: PhotoFilter) =>
    run(async () => {
      const next = { ...filter, enabled: !filter.enabled };
      const saved = isLive ? await updateFilter(filter.id, next) : next;
      setFilters(list => list.map(f => (f.id === filter.id ? saved : f)));
    }, `"${filter.name}" ${filter.enabled ? 'dinonaktifkan' : 'diaktifkan'}.`);

  const saveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return void toast.error('Isi nama filter terlebih dahulu.');
    if (filters.some(f => f.id !== draft.id && f.name.toLowerCase() === name.toLowerCase())) {
      return void toast.error(`Nama "${name}" sudah dipakai.`);
    }
    return run(async () => {
      const input = { name, cssFilter: draft.cssFilter, enabled: draft.enabled };
      if (draft.id) {
        const id = draft.id;
        const local = { ...filters.find(f => f.id === id)!, ...input, description: getFilterDescription(name) };
        const saved = isLive ? await updateFilter(id, input) : local;
        setFilters(list => list.map(f => (f.id === id ? saved : f)));
      } else {
        const saved = isLive
          ? await createFilter(input)
          : { ...input, id: String(Date.now()), description: getFilterDescription(name) };
        setFilters(list => [...list, saved]);
        setStyle('Semua');
      }
      setDraft(null);
    }, `"${name}" disimpan.`);
  };

  const confirmDelete = () => {
    const filter = toDelete!;
    setToDelete(null);
    return run(async () => {
      if (isLive) await deleteFilter(filter.id);
      setFilters(list => list.filter(f => f.id !== filter.id));
    }, `"${filter.name}" dihapus.`);
  };

  const replaceAll = () => {
    setConfirmReplace(false);
    setStyle('Semua');
    return run(async () => {
      try {
        setFilters(isLive ? await installFilterCollection(filters) : DEFAULT_FILTERS);
      } catch (err) {
        if (isLive) await load();
        throw err;
      }
    }, 'Koleksi filter photobooth terpasang.');
  };

  const styles = ['Semua', ...FILTER_STYLES, ...(filters.some(f => !f.isDefault && !getFilterStyle(f.name)) ? ['Lainnya'] : [])];
  const style = styles.includes(selectedStyle) ? selectedStyle : 'Semua';
  const visible = filters.filter(
    f => style === 'Semua' || (getFilterStyle(f.name) ?? (f.isDefault ? 'Semua' : 'Lainnya')) === style
  );

  return (
    <div className="space-y-5">
      {!embedded && <h1 className="text-4xl leading-tight text-primary">Filter Foto</h1>}

      {isPartner ? (
        <p className="text-sm text-muted">Filter berlaku untuk semua kiosk dan diatur oleh Super Admin.</p>
      ) : isReadOnly ? (
        <p className="p-4 rounded-2xl bg-amber-500/10 text-sm text-amber-800">
          <strong>Backend Filter Endpoint Unsupported (Fail-Closed).</strong> Mode hanya-baca: filterRoutes.js belum
          terpasang di backend produksi, jadi filter di sini tidak bisa diubah.
        </p>
      ) : (
        !isLive && (
          <p className="p-4 rounded-2xl bg-well text-sm text-muted">
            <strong className="text-foreground">Simulasi Lokal Admin.</strong> Filter belum tersinkronisasi ke perangkat photobooth (kiosk);
            perubahan di sini tidak mengubah filter pada kiosk nyata.
          </p>
        )
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {styles.map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={style === item}
              onClick={() => setStyle(item)}
              className={cn(
                'h-9 px-4 rounded-full text-sm transition-colors cursor-pointer',
                style === item ? 'bg-sky/15 text-primary font-semibold' : 'text-muted hover:text-foreground hover:bg-baby/50'
              )}
            >
              {item}
            </button>
          ))}
        </div>
        {!isReadOnly && !error && !loading && filters.length > 0 && (
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => setConfirmReplace(true)} className={quietButton}>
              <RotateCcw className="w-4 h-4" />
              Pasang ulang koleksi
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setDraft({ id: null, name: '', cssFilter: 'none', enabled: true })}
              className={primaryButton}
            >
              <Plus className="w-4 h-4" />
              Buat Filter
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center py-16 gap-3 text-center">
          <AlertTriangle className="w-8 h-8 text-red-700" />
          <p className="text-sm font-semibold text-foreground">Filter gagal dimuat</p>
          <p className="text-sm text-muted max-w-md">{error}</p>
          <button type="button" onClick={load} className={primaryButton}>
            Coba lagi
          </button>
        </div>
      ) : filters.length === 0 ? (
        <div className="flex flex-col items-center py-16 gap-3 text-center rounded-2xl border border-dashed border-line">
          <p className="text-sm font-semibold text-foreground">Belum ada filter di kiosk</p>
          <p className="text-sm text-muted">Pasang {DEFAULT_FILTERS.length} filter bergaya Korea, Cute, dan Skena sekaligus.</p>
          {!isPartner && (
            <button type="button" disabled={busy} onClick={replaceAll} className={primaryButton}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Pasang koleksi
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
          {visible.map(filter => (
            <div
              key={filter.id}
              className="rounded-3xl overflow-hidden border border-line bg-card hover:border-primary/40 transition-colors"
            >
              <button
                type="button"
                disabled={isReadOnly || filter.isDefault}
                aria-label={filter.isDefault ? filter.name : `Edit ${filter.name}`}
                onClick={() =>
                  setDraft({ id: filter.id, name: filter.name, cssFilter: filter.cssFilter, enabled: filter.enabled })
                }
                className="block w-full aspect-[4/5] bg-well overflow-hidden cursor-pointer disabled:cursor-default"
              >
                <img
                  src={PREVIEW_PHOTO}
                  alt=""
                  className={cn('w-full h-full object-cover', !filter.enabled && 'opacity-30')}
                  style={{ filter: filter.cssFilter }}
                />
              </button>
              <div className="flex items-start gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground truncate">{filter.name}</p>
                  <p className="text-xs text-muted mt-0.5 line-clamp-2 min-h-8">{filter.description}</p>
                </div>
                {!filter.isDefault && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={filter.enabled}
                    aria-label={`Aktifkan ${filter.name}`}
                    disabled={isReadOnly || busy}
                    onClick={() => toggleFilter(filter)}
                    className={cn(
                      'w-9 h-5 rounded-full p-0.5 flex flex-shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed',
                      filter.enabled ? 'bg-primary justify-end' : 'bg-baby/60 justify-start'
                    )}
                  >
                    <span className={cn('w-4 h-4 rounded-full', filter.enabled ? 'bg-ink' : 'bg-white')} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {draft && (
        <div className="fixed inset-0 !m-0 z-[90] bg-navy/65 flex items-center justify-center p-4">
          <form
            onSubmit={saveDraft}
            role="dialog"
            aria-modal="true"
            aria-label={draft.id ? 'Edit filter' : 'Buat filter'}
            className="w-full max-w-2xl max-h-full overflow-y-auto rounded-2xl border border-line bg-card p-6 shadow-soft"
          >
            <h2 className="text-lg font-bold text-foreground">{draft.id ? 'Edit filter' : 'Buat filter'}</h2>
            <div className="grid sm:grid-cols-[220px_1fr] gap-6 mt-5">
              <img
                src={PREVIEW_PHOTO}
                alt="Pratinjau filter"
                className="w-full aspect-[4/5] object-cover rounded-xl bg-well"
                style={{ filter: draft.cssFilter }}
              />
              <div className="space-y-4">
                <label className="block text-xs text-muted">
                  Nama filter
                  <input
                    autoFocus
                    maxLength={100}
                    value={draft.name}
                    onChange={e => setDraft({ ...draft, name: e.target.value })}
                    className="w-full h-10 mt-1.5 px-3 bg-well border border-line rounded-xl text-sm text-foreground outline-none focus:border-primary/50"
                  />
                </label>
                {/* Rona yang dipakai berpasangan menjaga warna kulit, jadi tidak diubah satu sisi */}
                {SLIDERS.filter(({ fn }) => draft.cssFilter.split(`${fn}(`).length <= 2).map(({ fn, label, min, max, step, neutral, unit }) => {
                  const value = readSlider(draft.cssFilter, fn, neutral);
                  return (
                    <label key={fn} className="grid grid-cols-[84px_1fr_44px] items-center gap-3 text-xs text-muted">
                      {label}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={value}
                        onChange={e =>
                          setDraft({ ...draft, cssFilter: writeSlider(draft.cssFilter, fn, Number(e.target.value), neutral, unit) })
                        }
                        className="w-full accent-primary"
                      />
                      <span className="text-right tabular-nums text-foreground">
                        {unit ? `${value}°` : `${Math.round(value * 100)}%`}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-2 mt-6">
              {draft.id && (
                <button
                  type="button"
                  onClick={() => {
                    setToDelete(filters.find(f => f.id === draft.id) ?? null);
                    setDraft(null);
                  }}
                  className="h-10 flex items-center gap-2 px-3 rounded-xl text-sm text-red-700 hover:bg-red-500/15 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Hapus
                </button>
              )}
              <button type="button" onClick={() => setDraft(null)} className={cn(quietButton, 'ml-auto')}>
                Batal
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {toDelete && (
        <ConfirmDialog
          title={`Hapus "${toDelete.name}"?`}
          message="Filter ini dihapus dari daftar filter."
          confirmLabel="Hapus"
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
      {confirmReplace && (
        <ConfirmDialog
          title="Ganti semua filter?"
          message={`${filters.length} filter sekarang, termasuk buatan sendiri, dihapus dan diganti ${DEFAULT_FILTERS.length} filter bawaan.`}
          confirmLabel="Ganti semua"
          onConfirm={replaceAll}
          onCancel={() => setConfirmReplace(false)}
        />
      )}
    </div>
  );
};
