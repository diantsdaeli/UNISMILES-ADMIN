import React from 'react';
import { Copy, Download, Pencil, Printer, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Template } from '../../TemplateContext';
import { LayoutPreset } from '../../lib/layoutPresets';
import { CanvasPreview } from './CanvasPreview';

export interface FrameCardProps {
  template: Template;
  preset: LayoutPreset;
  busy?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onToggle: () => void;
  onEditPrice?: () => void;
}

// Frame tanpa harga sendiri memakai harga dasar kiosk
const priceLabel = (price: number) => (price > 0 ? `Rp${price.toLocaleString('id-ID')}` : 'Harga kiosk');

export const FrameCard: React.FC<FrameCardProps> = ({
  template,
  preset,
  busy = false,
  onEdit,
  onDelete,
  onDuplicate,
  onToggle,
  onEditPrice,
}) => {
  const actions = [
    { label: 'Edit', icon: Pencil, run: onEdit, style: 'bg-primary text-primary-foreground hover:bg-primary-hover' },
    { label: 'Duplikat', icon: Copy, run: onDuplicate, style: 'bg-baby text-ink hover:bg-sky/60' },
    { label: 'Hapus', icon: Trash2, run: onDelete, style: 'bg-red-100 text-red-800 hover:bg-red-200' },
  ];

  return (
    <article
      className={cn(
        'group relative flex flex-col rounded-3xl overflow-hidden border border-line bg-card transition-all duration-300',
        'hover:-translate-y-1 hover:border-primary/60 ',
        busy && 'opacity-60 pointer-events-none'
      )}
    >
      <div className="relative h-72 flex items-center justify-center overflow-hidden bg-baby/50">
        <CanvasPreview
          preset={preset}
          bgColor={template.bgColor}
          accentColor={template.accentColor}
          frameType={template.frameType || 'color'}
          gradientStops={template.gradientStops || []}
          gradientAngle={template.gradientAngle ?? 45}
          gradientStyle={template.gradientStyle || 'linear'}
          textElements={template.textElements || []}
          assetElements={template.layoutConfig?.assetElements || []}
          slots={template.layoutConfig?.slots}
          frameOnTop={template.layoutConfig?.frameOnTop}
          imageUrl={template.imageUrl}
          displayWidth={190}
          maxHeight={236}
          samplePhotos
          className={cn(
            'relative rounded-md ring-1 ring-line transition-transform duration-300 group-hover:scale-105',
            !template.isActive && 'opacity-40 grayscale'
          )}
        />

        {/* Aksi: muncul saat hover atau fokus keyboard; di layar sentuh selalu terlihat */}
        <div
          onClick={onEdit}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 p-4 bg-card/85 cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 pointer-coarse:opacity-100 pointer-coarse:justify-end pointer-coarse:bg-transparent"
        >
          <p className="max-w-full text-sm font-bold text-foreground text-center line-clamp-2 pointer-coarse:hidden">{template.name}</p>
          <div className="flex gap-2">
            {actions.map(({ label, icon: Icon, run, style }) => (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={`${label} ${template.name}`}
                onClick={e => {
                  e.stopPropagation();
                  run();
                }}
                className={cn('w-11 h-11 flex items-center justify-center rounded-full transition-colors cursor-pointer', style)}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={template.isActive}
          aria-label={`Tampilkan ${template.name} di kiosk`}
          title={template.isActive ? 'Tampil di kiosk. Klik untuk menyembunyikan' : 'Tidak tampil di kiosk. Klik untuk menampilkan'}
          onClick={onToggle}
          className={cn(
            'absolute top-3 right-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer',
            template.isActive
              ? 'bg-card border-emerald-600/40 text-emerald-700 hover:bg-emerald-100'
              : 'bg-card border-line text-muted hover:text-foreground'
          )}
        >
          <span className={cn('w-1.5 h-1.5 rounded-full', template.isActive ? 'bg-emerald-600' : 'bg-muted')} />
          {template.isActive ? 'Aktif' : 'Draft'}
        </button>
      </div>

      <div className="p-4 space-y-3 border-t border-line">
        <div>
          <h3 className="text-sm font-bold text-foreground truncate" title={template.name}>
            {template.name}
          </h3>
          <p className="text-xs text-muted mt-0.5 truncate">
            {preset.slots} foto · {template.category}
          </p>
        </div>
        <button
          type="button"
          onClick={onEditPrice}
          title={`Ubah harga semua frame ${preset.label}`}
          className="w-full grid grid-cols-2 divide-x divide-line rounded-2xl bg-well hover:bg-sky/10 text-left transition-colors cursor-pointer"
        >
          <span className="px-3 py-2 min-w-0">
            <span className="flex items-center gap-1 text-xs text-muted">
              <Download className="w-3 h-3" /> Digital
            </span>
            <span className="block text-sm font-bold text-primary truncate">{priceLabel(template.digitalPrice)}</span>
          </span>
          <span className="px-3 py-2 min-w-0">
            <span className="flex items-center gap-1 text-xs text-muted">
              <Printer className="w-3 h-3" /> + Cetak
            </span>
            <span className="block text-sm font-bold text-primary truncate">{priceLabel(template.digitalPrintPrice)}</span>
          </span>
        </button>
      </div>
    </article>
  );
};
