import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, ChevronDown, Download, ImageIcon, Images, Loader2, Pencil, Plus, Printer, Search, Upload } from 'lucide-react';
import { cn } from '../lib/utils';
import { useTemplate, Template } from '../TemplateContext';
import { toast } from 'sonner';
import { LAYOUT_PRESETS, LayoutPreset, EVENT_CATEGORIES } from '../lib/layoutPresets';
import { CanvasFrameEditorModal, LayoutTabIcon, FrameCard } from '../components/CanvasFrameEditor';
import {
  fetchCombinedAssets,
  uploadReusableAsset,
  deleteReusableAsset,
  ReusableAsset,
  checkAssetUsageInTemplates
} from '../lib/assets';
import {
  buildDuplicateTemplatePayload,
  createTemplateAndResolveId,
  deleteTemplateById,
  isTemplateLiveMode,
  updateLayoutPrices,
  updateTemplate,
} from '../lib/templates';
import { STICKER_CATEGORIES, getStickerGroup } from '../lib/scrapbookStickers';
import { StickerThumbnail } from '../components/StickerThumbnail';
import { RemoveBgModal } from '../components/RemoveBgModal';
import { TemplateCollection } from '../components/TemplateCollection';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PhotoFilters } from './PhotoFilters';
import { getDataSourceMode, DataSourceMode } from '../lib/dataSourceConfig';

const formatRupiah = (value: number | string) => `Rp${Number(value).toLocaleString('id-ID')}`;
const isValidPrice = (value: string) => {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 9999999999;
};
const READ_ONLY_MESSAGE = 'Mode simulasi: perubahan tidak disimpan ke server.';

const tabClass = (active: boolean) =>
  cn(
    'pb-3 text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer',
    active ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-foreground'
  );
const fieldClass =
  'h-10 bg-well border border-line rounded-xl text-sm text-foreground placeholder:text-muted outline-none focus:border-primary/50';
const primaryButtonClass =
  'h-10 flex items-center justify-center gap-2 px-5 rounded-full btn-pop bg-primary text-primary-foreground text-sm font-bold whitespace-nowrap hover:bg-primary-hover transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const TemplateManagement: React.FC = () => {
  const { templates, loading, error, refreshTemplates, editTemplate, deleteTemplate } = useTemplate();
  const [dataSourceMode, setDataSourceModeState] = useState<DataSourceMode>(getDataSourceMode());

  useEffect(() => {
    const handleModeChange = (e: CustomEvent<DataSourceMode>) => {
      setDataSourceModeState(e.detail);
    };
    window.addEventListener('unismiles:datasource-change' as any, handleModeChange);
    return () => {
      window.removeEventListener('unismiles:datasource-change' as any, handleModeChange);
    };
  }, []);

  // Tab Level 1: Frame Templates vs Sticker Library vs Photo Filters
  const [activeMainTab, setActiveMainTab] = useState<'frames' | 'stickers' | 'filters'>('frames');

  // Active Layout Preset (7 Horizontal Presets: 1x1, 2x1, 3x1, 4x1, 2x2, 2x3, 3x3)
  const [activeLayoutId, setActiveLayoutId] = useState<string>('1x1');
  const activePreset: LayoutPreset = useMemo(
    () => LAYOUT_PRESETS.find(p => p.id === activeLayoutId) || LAYOUT_PRESETS[0],
    [activeLayoutId]
  );

  // Layout Prices (Digital & Digital & Print)
  const [layoutPrice, setLayoutPrice] = useState<string>('1500');
  const [layoutPrintPrice, setLayoutPrintPrice] = useState<string>('3000');
  const [isSavingLayoutPrice, setIsSavingLayoutPrice] = useState<boolean>(false);

  // Secondary Filter Dian: Kategori Event & Search
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Editor Modal Fullscreen State
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editorTemplate, setEditorTemplate] = useState<Template | null>(null);

  // Sticker Library Assets State
  const [stickersList, setStickersList] = useState<ReusableAsset[]>([]);
  const [stickersLoading, setStickersLoading] = useState<boolean>(false);
  const [isAssetSubmitting, setIsAssetSubmitting] = useState<boolean>(false);
  const [stickerFilterType, setStickerFilterType] = useState<string>('Semua');
  const [stickerSearch, setStickerSearch] = useState<string>('');
  const stickerFileInputRef = useRef<HTMLInputElement | null>(null);

  // Background Removal Modal State (PNG Only)
  const [removeBgFile, setRemoveBgFile] = useState<File | null>(null);
  const [isRemoveBgOpen, setIsRemoveBgOpen] = useState<boolean>(false);

  const liveMode = isTemplateLiveMode();
  const [isCollectionOpen, setIsCollectionOpen] = useState<boolean>(false);
  const pricePanelRef = useRef<HTMLDivElement | null>(null);
  const [isPriceOpen, setIsPriceOpen] = useState<boolean>(false);
  const [busyTemplateId, setBusyTemplateId] = useState<string | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<Template | null>(null);
  const [assetToDelete, setAssetToDelete] = useState<ReusableAsset | null>(null);

  // Provider dimuat sebelum login, jadi ambil ulang daftar saat halaman dibuka
  useEffect(() => {
    refreshTemplates();
  }, [refreshTemplates]);

  // Templates for Active Layout
  const templatesForLayout = useMemo(
    () => templates.filter(t => t.layoutId === activeLayoutId),
    [templates, activeLayoutId]
  );

  const enabledFrameCount = useMemo(
    () => templatesForLayout.filter(t => t.isActive).length,
    [templatesForLayout]
  );

  // Auto-sync prices from templates on layout switch
  useEffect(() => {
    const digitalPrices = templatesForLayout
      .map(t => t.digitalPrice ?? t.price)
      .filter((p): p is number => p !== null && p !== undefined && p > 0);
    const printPrices = templatesForLayout
      .map(t => t.digitalPrintPrice ?? t.price)
      .filter((p): p is number => p !== null && p !== undefined && p > 0);

    if (digitalPrices.length > 0) {
      setLayoutPrice(String(digitalPrices[0]));
    } else {
      setLayoutPrice('1500');
    }

    if (printPrices.length > 0) {
      setLayoutPrintPrice(String(printPrices[0]));
    } else {
      setLayoutPrintPrice('3000');
    }
  }, [activeLayoutId, templatesForLayout]);

  // Load Sticker Library Assets (backend + local storage + default cute scrapbook stickers)
  useEffect(() => {
    if (activeMainTab !== 'stickers') return;
    setStickersLoading(true);
    fetchCombinedAssets('all', { includeDefaults: true })
      .then(assets => {
        setStickersList(assets);
      })
      .catch(err => {
        console.warn('Failed loading assets for sticker library:', err);
      })
      .finally(() => {
        setStickersLoading(false);
      });
  }, [activeMainTab]);

  // Handler Upload Aset Stiker Baru (PNG Only + Auto Remove BG)
  const handleStickerFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isAssetSubmitting) return;

    // Validasi ekstensi PNG wajib
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'png') {
      toast.error('Upload stiker hanya menerima format berkas PNG.');
      e.target.value = '';
      return;
    }

    setRemoveBgFile(file);
    setIsRemoveBgOpen(true);
    e.target.value = '';
  };

  // Callback konfirmasi dari RemoveBgModal setelah background berhasil dihapus
  const handleConfirmRemoveBgSave = async (
    processedDataUrl: string,
    assetName: string,
    originalFile: File
  ) => {
    setIsAssetSubmitting(true);
    try {
      const newAsset = await uploadReusableAsset(originalFile, assetName, 'sticker', {
        dataUrl: processedDataUrl,
      });
      setStickersList(prev => [newAsset, ...prev.filter(a => String(a.id) !== String(newAsset.id))]);
      setIsRemoveBgOpen(false);
      setRemoveBgFile(null);
      if (newAsset.simulated) {
        toast.success(`Stiker transparan "${newAsset.name}" tersimpan ke katalog lokal.`);
      } else {
        toast.success(`Stiker "${newAsset.name}" berhasil diunggah.`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Gagal menyimpan stiker.');
    } finally {
      setIsAssetSubmitting(false);
    }
  };

  // Handler Hapus Aset dengan Pemblokiran Mutlak Fail-Closed (Safeguard Tahap 3G Final Safety Patch)
  const requestDeleteAsset = (asset: ReusableAsset) => {
    if (isAssetSubmitting) return;

    // 1. Audit dependensi aset dengan prinsip FAIL-CLOSED
    const isCompleteAndVerified = !loading && !error;
    const usage = checkAssetUsageInTemplates(asset.id, {
      assetUrl: asset.url,
      resolvedUrl: asset.resolvedUrl,
      isCompleteAndVerified,
      isLoading: loading,
      hasError: Boolean(error),
      isPaginatedIncomplete: false,
    }, templates);

    // 2. Jika data penggunaan aset belum lengkap / loading / error / belum terverifikasi: BLOKIR MUTLAK
    if (usage.isIncompleteData) {
      toast.error(
        'Penghapusan aset ditolak karena data penggunaan aset belum dapat diverifikasi secara lengkap. Muat ulang daftar template dan coba kembali.'
      );
      return;
    }

    // 3. Jika aset terdeteksi sedang digunakan oleh template (aktif maupun draft): BLOKIR MUTLAK
    if (usage.inUse) {
      const templateListStr = usage.usedBy.join(', ');
      toast.error(
        `Penghapusan ditolak: Aset "${asset.name}" sedang digunakan oleh template [${templateListStr}]. Hapus referensi aset dari frame tersebut terlebih dahulu untuk mencegah kerusakan tampilan frame di Kiosk.`
      );
      return;
    }

    // 4. Jika data terverifikasi lengkap dan aset tidak digunakan sama sekali, minta konfirmasi pengguna
    setAssetToDelete(asset);
  };

  const confirmDeleteAsset = async () => {
    const asset = assetToDelete;
    if (!asset) return;
    setAssetToDelete(null);
    setIsAssetSubmitting(true);
    try {
      const res = await deleteReusableAsset(asset.id, {
        templates,
        assetUrl: asset.url,
        resolvedUrl: asset.resolvedUrl,
        isCompleteAndVerified: !loading && !error,
        isLoading: loading,
        hasError: Boolean(error),
      });
      setStickersList(prev => prev.filter(a => String(a.id) !== String(asset.id)));
      if (res.simulated) {
        toast.info(res.message || `Aset "${asset.name}" dihapus dari penyimpanan lokal saja.`);
      } else {
        toast.success(res.message || `Aset "${asset.name}" berhasil dihapus.`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Gagal menghapus aset.');
    } finally {
      setIsAssetSubmitting(false);
    }
  };

  // Filtered Templates based on layout + secondary category + search
  const filteredTemplates = useMemo(() => {
    return templatesForLayout.filter(t => {
      const matchCategory =
        selectedCategory === 'All' || t.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchSearch =
        !searchQuery.trim() || t.name.toLowerCase().includes(searchQuery.toLowerCase().trim());
      return matchCategory && matchSearch;
    });
  }, [templatesForLayout, selectedCategory, searchQuery]);

  // Handlers
  const handleCreateClick = () => {
    setEditorTemplate(null);
    setIsEditorOpen(true);
  };

  const handleEditClick = (template: Template) => {
    setEditorTemplate(template);
    setIsEditorOpen(true);
  };

  const errorMessage = (err: any, fallback: string) => err?.response?.data?.message || err?.message || fallback;

  const handleDuplicateClick = async (template: Template) => {
    if (!liveMode) return void toast.info(READ_ONLY_MESSAGE);
    setBusyTemplateId(template.id);
    try {
      const payload = buildDuplicateTemplatePayload(template, {
        digital: Number(layoutPrice),
        print: Number(layoutPrintPrice),
      });
      const { draftFailed } = await createTemplateAndResolveId(payload);
      await refreshTemplates();
      if (draftFailed) toast.warning(`"${payload.name}" dibuat, tetapi masih aktif. Nonaktifkan secara manual.`);
      else toast.success(`"${payload.name}" dibuat sebagai draft.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menduplikat frame.'));
    } finally {
      setBusyTemplateId(null);
    }
  };

  const handleDeleteClick = (template: Template) => {
    if (!liveMode) return void toast.info(READ_ONLY_MESSAGE);
    setTemplateToDelete(template);
  };

  const confirmDeleteTemplate = async () => {
    const template = templateToDelete;
    if (!template) return;
    setTemplateToDelete(null);
    setBusyTemplateId(template.id);
    try {
      await deleteTemplateById(template.backendId);
      await deleteTemplate(template.id);
      toast.success(`"${template.name}" dihapus.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menghapus frame.'));
    } finally {
      setBusyTemplateId(null);
    }
  };

  const handleToggleActive = async (template: Template) => {
    if (!liveMode) return void toast.info(READ_ONLY_MESSAGE);
    const isActive = !template.isActive;
    setBusyTemplateId(template.id);
    try {
      await updateTemplate(template.backendId, { is_active: isActive }, { simulate: false });
      await editTemplate(template.id, { isActive, status: isActive ? 'active' : 'inactive' });
      toast.success(isActive ? `"${template.name}" tampil di kiosk.` : `"${template.name}" disembunyikan dari kiosk.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal mengubah status frame.'));
    } finally {
      setBusyTemplateId(null);
    }
  };

  const handleSaveAllPrices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPrice(layoutPrice) || !isValidPrice(layoutPrintPrice)) {
      toast.error('Isi kedua harga dengan angka bulat lebih dari 0.');
      return;
    }
    // Harga melekat pada frame, jadi tanpa frame belum ada yang bisa disimpan di server
    if (templatesForLayout.length === 0) {
      setIsPriceOpen(false);
      toast.info('Harga ini akan dipakai saat frame pertama dibuat.');
      return;
    }
    if (!liveMode) return void toast.info(READ_ONLY_MESSAGE);
    setIsSavingLayoutPrice(true);
    try {
      await updateLayoutPrices(activeLayoutId, Number(layoutPrice), Number(layoutPrintPrice));
      await refreshTemplates();
      setIsPriceOpen(false);
      toast.success(`Harga ${activePreset.label} disimpan untuk ${templatesForLayout.length} frame.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menyimpan harga.'));
    } finally {
      setIsSavingLayoutPrice(false);
    }
  };

  const visibleStickers = stickersList.filter(
    a =>
      a.type !== 'overlay' && // gambar frame bukan stiker
      (stickerFilterType === 'Semua' || getStickerGroup(a.name) === stickerFilterType) &&
      a.name.toLowerCase().includes(stickerSearch.toLowerCase().trim())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Fullscreen Canvas Frame Editor */}
      <CanvasFrameEditorModal
        isOpen={isEditorOpen}
        editingTemplate={editorTemplate}
        activePreset={activePreset}
        digitalPrice={layoutPrice}
        digitalPrintPrice={layoutPrintPrice}
        onClose={() => {
          setIsEditorOpen(false);
          setEditorTemplate(null);
        }}
        onSaved={() => {
          setIsEditorOpen(false);
          setEditorTemplate(null);
          refreshTemplates();
        }}
      />

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl leading-tight text-primary">Gallery Templates</h1>
          <p className="text-sm text-muted mt-1">Atur frame, stiker, dan filter yang tampil di kiosk.</p>
        </div>
        {activeMainTab === 'frames' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsCollectionOpen(true)}
              className="h-10 flex items-center gap-2 px-4 rounded-full border border-sky text-primary text-sm font-semibold whitespace-nowrap hover:bg-baby/40 transition-colors cursor-pointer"
            >
              <Images className="w-4 h-4" />
              Koleksi
            </button>
            <button type="button" onClick={handleCreateClick} className={primaryButtonClass}>
              <Plus className="w-4 h-4" />
              Buat Frame
            </button>
          </div>
        )}
        {activeMainTab === 'stickers' && (
          <button
            type="button"
            disabled={isAssetSubmitting}
            onClick={() => stickerFileInputRef.current?.click()}
            className={primaryButtonClass}
          >
            {isAssetSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload Stiker
          </button>
        )}
      </div>

      <div className="flex gap-6 border-b border-line">
        <button type="button" onClick={() => setActiveMainTab('frames')} className={tabClass(activeMainTab === 'frames')}>
          Frame
        </button>
        <button type="button" onClick={() => setActiveMainTab('stickers')} className={tabClass(activeMainTab === 'stickers')}>
          Stiker
        </button>
        <button type="button" onClick={() => setActiveMainTab('filters')} className={tabClass(activeMainTab === 'filters')}>
          Filter Foto
        </button>
      </div>

      {/* TAB 1: FRAME — daftar layout di kiri, frame di kanan */}
      {activeMainTab === 'frames' && (
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <select
            aria-label="Pilih layout"
            value={activeLayoutId}
            onChange={e => setActiveLayoutId(e.target.value)}
            className={cn(fieldClass, 'lg:hidden px-3')}
          >
            {LAYOUT_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <nav aria-label="Layout" className="hidden lg:block w-52 flex-shrink-0 self-start p-2 space-y-1 rounded-3xl border border-line bg-card">
            {LAYOUT_PRESETS.map(preset => {
              const active = preset.id === activeLayoutId;
              const count = templates.filter(t => t.layoutId === preset.id).length;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-current={active}
                  title={`${preset.width}×${preset.height} px`}
                  onClick={() => setActiveLayoutId(preset.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-colors cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground font-bold '
                      : 'text-muted hover:text-foreground hover:bg-baby/50'
                  )}
                >
                  <span className="w-6 flex justify-center">
                    <LayoutTabIcon preset={preset} active={active} />
                  </span>
                  <span className="flex-1">{preset.label}</span>
                  {count > 0 && (
                    <span className={cn('min-w-5 px-1.5 rounded-full text-xs text-center', active ? 'bg-card text-primary' : 'bg-baby/60')}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <section className="flex-1 min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 pl-6 rounded-3xl border border-line bg-card">
              <div>
                <h2 className="text-xl font-bold text-foreground">{activePreset.label}</h2>
                <p className="text-xs text-muted mt-0.5">
                  {activePreset.slots} foto · {enabledFrameCount} dari {templatesForLayout.length} frame aktif
                </p>
              </div>

              <div ref={pricePanelRef} className="relative">
                <button
                  type="button"
                  aria-expanded={isPriceOpen}
                  onClick={() => setIsPriceOpen(open => !open)}
                  className="flex items-center gap-5 pl-4 pr-2 py-2 rounded-xl bg-well hover:bg-card text-left transition-colors cursor-pointer"
                >
                  <span>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Download className="w-3 h-3" /> Digital
                    </span>
                    <strong className="block text-sm text-foreground">{formatRupiah(layoutPrice)}</strong>
                  </span>
                  <span>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Printer className="w-3 h-3" /> Digital + Cetak
                    </span>
                    <strong className="block text-sm text-foreground">{formatRupiah(layoutPrintPrice)}</strong>
                  </span>
                  <span className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky/15 text-primary text-sm font-semibold">
                    <Pencil className="w-3.5 h-3.5" />
                    Ubah harga
                  </span>
                </button>

                {isPriceOpen && (
                  <form
                    onSubmit={handleSaveAllPrices}
                    className="absolute right-0 top-full mt-2 z-40 w-72 p-4 space-y-4 rounded-2xl border border-line bg-card shadow-soft"
                  >
                    <label className="block text-xs text-muted">
                      Harga digital (Rp)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={layoutPrice}
                        onChange={e => setLayoutPrice(e.target.value)}
                        className={cn(fieldClass, 'w-full px-3 mt-1.5')}
                      />
                    </label>
                    <label className="block text-xs text-muted">
                      Harga digital + cetak (Rp)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={layoutPrintPrice}
                        onChange={e => setLayoutPrintPrice(e.target.value)}
                        className={cn(fieldClass, 'w-full px-3 mt-1.5')}
                      />
                    </label>
                    <p className="text-xs text-muted">Berlaku untuk semua frame {activePreset.label}.</p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPriceOpen(false)}
                        className="h-10 px-4 rounded-xl text-sm text-foreground hover:bg-baby/50 cursor-pointer"
                      >
                        Tutup
                      </button>
                      <button type="submit" disabled={isSavingLayoutPrice} className={primaryButtonClass}>
                        {isSavingLayoutPrice && <Loader2 className="w-4 h-4 animate-spin" />}
                        Simpan
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {templatesForLayout.length > 0 && (
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Cari frame..."
                    className={cn(fieldClass, 'w-full pl-10 pr-3')}
                  />
                </div>
                <div className="relative">
                <select
                  aria-label="Kategori"
                  value={selectedCategory}
                  onChange={e => setSelectedCategory(e.target.value)}
                  className={cn(fieldClass, 'appearance-none pl-4 pr-10 cursor-pointer')}
                >
                  <option value="All">Semua kategori</option>
                  {EVENT_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                </div>
              </div>
            )}

            {error ? (
              <div className="flex flex-col items-center py-16 gap-3 text-center">
                <AlertTriangle className="w-8 h-8 text-red-700" />
                <p className="text-sm font-semibold text-foreground">Frame gagal dimuat</p>
                <p className="text-xs text-muted max-w-md">{error}</p>
                <button type="button" onClick={refreshTemplates} className={primaryButtonClass}>
                  Coba lagi
                </button>
              </div>
            ) : loading && templates.length === 0 ? (
              <div className="flex justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="flex flex-col items-center py-16 gap-3 text-center rounded-2xl border border-dashed border-line">
                <ImageIcon className="w-8 h-8 text-muted" />
                <p className="text-sm font-semibold text-foreground">
                  {templatesForLayout.length === 0 ? `Belum ada frame ${activePreset.label}` : 'Tidak ada frame yang cocok'}
                </p>
                <p className="text-xs text-muted">
                  {templatesForLayout.length === 0
                    ? 'Klik "Buat Frame" untuk membuat yang pertama.'
                    : 'Coba kata kunci atau kategori lain.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
                {filteredTemplates.map(template => (
                  <FrameCard
                    key={template.id}
                    template={template}
                    preset={activePreset}
                    busy={busyTemplateId === template.id}
                    onEdit={() => handleEditClick(template)}
                    onDuplicate={() => handleDuplicateClick(template)}
                    onDelete={() => handleDeleteClick(template)}
                    onToggle={() => handleToggleActive(template)}
                    onEditPrice={() => {
                      setIsPriceOpen(true);
                      pricePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                  />
                ))}
                <button
                  type="button"
                  onClick={handleCreateClick}
                  className="group min-h-72 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line text-muted hover:border-primary/50 hover:bg-sky/5 hover:text-primary transition-colors cursor-pointer"
                >
                  <span className="w-12 h-12 flex items-center justify-center rounded-2xl bg-well group-hover:bg-sky/15 transition-colors">
                    <Plus className="w-6 h-6" />
                  </span>
                  <span className="text-sm font-semibold">Frame baru</span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: STIKER */}
      {activeMainTab === 'stickers' && (
        <div className="space-y-5">
          <input
            type="file"
            ref={stickerFileInputRef}
            onChange={handleStickerFileSelected}
            accept="image/png,.png"
            className="hidden"
            data-testid="sticker-file-input"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {['Semua', ...STICKER_CATEGORIES, 'Unggahan'].map(group => (
                <button
                  key={group}
                  type="button"
                  aria-pressed={stickerFilterType === group}
                  onClick={() => setStickerFilterType(group)}
                  className={cn(
                    'h-9 px-4 rounded-full text-sm transition-colors cursor-pointer',
                    stickerFilterType === group
                      ? 'bg-sky/15 text-primary font-semibold'
                      : 'text-muted hover:text-foreground hover:bg-baby/50'
                  )}
                >
                  {group}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="text"
                value={stickerSearch}
                onChange={e => setStickerSearch(e.target.value)}
                placeholder="Cari stiker..."
                className={cn(fieldClass, 'w-full pl-10 pr-3')}
              />
            </div>
          </div>

          {stickersLoading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : visibleStickers.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">Tidak ada stiker di sini.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
              {visibleStickers.map(asset => (
                <StickerThumbnail
                  key={asset.id}
                  asset={asset}
                  mode="gallery"
                  isDeleting={isAssetSubmitting}
                  onBroken={() => setStickersList(prev => prev.filter(a => a.id !== asset.id))}
                  onDelete={e => {
                    e.stopPropagation();
                    requestDeleteAsset(asset);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FILTER FOTO */}
      {activeMainTab === 'filters' && <PhotoFilters embedded mode={dataSourceMode} />}

      {isCollectionOpen && (
        <TemplateCollection
          templates={templates}
          initialLayoutId={activeLayoutId}
          readOnly={!liveMode}
          pricesFor={layoutId => {
            // Layout yang masih kosong mengikuti harga tertinggi yang sudah dipakai
            const priced = templates
              .filter(t => t.digitalPrice > 0 && t.digitalPrintPrice > 0)
              .sort((a, b) => b.digitalPrice - a.digitalPrice);
            const source = priced.find(t => t.layoutId === layoutId) ?? priced[0];
            return source
              ? { digital: source.digitalPrice, print: source.digitalPrintPrice }
              : { digital: Number(layoutPrice) || 1500, print: Number(layoutPrintPrice) || 3000 };
          }}
          onAdded={layoutId => {
            setActiveLayoutId(layoutId);
            refreshTemplates();
          }}
          onClose={() => setIsCollectionOpen(false)}
        />
      )}
      {templateToDelete && (
        <ConfirmDialog
          title={`Hapus "${templateToDelete.name}"?`}
          message="Frame ini tidak akan tampil lagi di admin maupun kiosk."
          confirmLabel="Hapus"
          onConfirm={confirmDeleteTemplate}
          onCancel={() => setTemplateToDelete(null)}
        />
      )}
      {assetToDelete && (
        <ConfirmDialog
          title={`Hapus "${assetToDelete.name}"?`}
          message="Aset ini tidak bisa dipakai lagi untuk frame baru."
          confirmLabel="Hapus"
          onConfirm={confirmDeleteAsset}
          onCancel={() => setAssetToDelete(null)}
        />
      )}

      {/* Modal Auto Background Removal untuk Upload PNG Stiker */}
      <RemoveBgModal
        isOpen={isRemoveBgOpen}
        file={removeBgFile}
        onClose={() => {
          setIsRemoveBgOpen(false);
          setRemoveBgFile(null);
        }}
        onConfirm={handleConfirmRemoveBgSave}
        isSubmitting={isAssetSubmitting}
      />
    </div>
  );
};
