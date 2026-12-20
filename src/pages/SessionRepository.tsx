import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  Mail,
  Monitor,
  Printer,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import api from '../lib/api';
import { useSession } from '../SessionContext';
import { useKiosk } from '../KioskContext';
import { useAuth } from '../components/AuthProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  PrintJobStatus,
  SessionItem,
  SessionPhoto,
  categorizeSessionPhotos,
  fetchPrintJob,
  filterSessions,
  generateExportCSV,
  isSafePhotoUrl,
  reprintSession,
  sendSessionEmail,
} from '../lib/sessionService';
import {
  PaymentVerificationAttempt,
  fetchPaymentVerificationAttempts,
  overridePaymentAttempt,
} from '../lib/paymentService';
import { assertTemplateMutationAllowed, isTemplateLiveMode } from '../lib/templates';
import { publicAssetOrigin } from '../lib/urls';

const fieldClass =
  'bg-well border border-line rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted';

const rupiah = (value: number) => `Rp ${Math.round(value || 0).toLocaleString('id-ID')}`;

const formatDateTime = (value?: string | null) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime())
    ? '–'
    : date.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const SESSION_STATUS: Record<string, { label: string; tone: string }> = {
  Success: { label: 'Selesai', tone: 'bg-emerald-500/15 text-emerald-700' },
  'Failed (Paper Jam)': { label: 'Gagal cetak', tone: 'bg-red-500/15 text-red-700' },
  Pending: { label: 'Menunggu', tone: 'bg-amber-500/15 text-amber-800' },
  active: { label: 'Berlangsung', tone: 'bg-sky-500/15 text-primary' },
  abandoned: { label: 'Ditinggalkan', tone: 'bg-baby/60 text-foreground' },
};

const PAYMENT_STATUS: Record<string, { label: string; tone: string }> = {
  paid: { label: 'Lunas', tone: 'bg-emerald-500/15 text-emerald-700' },
  pending: { label: 'Belum bayar', tone: 'bg-amber-500/15 text-amber-800' },
  failed: { label: 'Ditolak', tone: 'bg-red-500/15 text-red-700' },
  expired: { label: 'Kedaluwarsa', tone: 'bg-baby/60 text-foreground' },
};

const PACKAGE_LABEL: Record<string, string> = { digital: 'Digital', digital_print: 'Digital + cetak' };

const Badge: React.FC<{ map: typeof SESSION_STATUS; value?: string; fallback: string }> = ({ map, value, fallback }) => {
  const item = (value && map[value]) || { label: fallback, tone: 'bg-baby/60 text-foreground' };
  return <span className={cn('inline-block px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap', item.tone)}>{item.label}</span>;
};

const StatusPill: React.FC<{ value: string }> = ({ value }) => {
  const item = SESSION_STATUS[value] || { label: value, tone: 'bg-baby/60 text-foreground' };
  const Icon = value === 'Success' ? CheckCircle2 : value.startsWith('Failed') ? AlertCircle : Clock;
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border border-current/20', item.tone)}>
      <Icon className="w-3.5 h-3.5" /> {item.label}
    </span>
  );
};

/** Menyimpan satu foto; true bila berhasil. */
const savePhoto = async (photo: SessionPhoto, filename: string): Promise<boolean> => {
  if (!isSafePhotoUrl(photo.resolvedUrl)) return false;
  try {
    const response = await fetch(photo.resolvedUrl);
    if (!response.ok) return false;
    const blobUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(blobUrl);
    return true;
  } catch {
    return false;
  }
};

const saveSessionPhotos = async (session: SessionItem) => {
  let saved = 0;
  for (const [index, photo] of session.detailedPhotos.entries()) {
    const extension = photo.filename.match(/\.\w+$/)?.[0] || '.jpg';
    if (await savePhoto(photo, `sesi-${session.rawId}-${index + 1}${extension}`)) saved += 1;
  }
  const total = session.detailedPhotos.length;
  if (saved === total) toast.success(`${saved} foto diunduh.`);
  else toast.error(`${total - saved} dari ${total} foto gagal diunduh.`);
};

const Photo: React.FC<{ src: string; alt: string; className?: string }> = ({ src, alt, className }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed || !src) {
    return <div className={cn('grid place-items-center bg-well text-muted', className)} title="Foto tidak bisa dimuat"><ImageIcon className="w-5 h-5" /></div>;
  }
  return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={className} />;
};

const STATUS_OPTIONS = [
  ['All Status', 'Semua status'],
  ['Success', 'Selesai'],
  ['active', 'Berlangsung'],
  ['Failed (Paper Jam)', 'Gagal cetak'],
  ['abandoned', 'Ditinggalkan'],
];

const headerButton =
  'px-5 py-3 glass-panel hover:bg-foreground/5 transition-all flex items-center gap-2 text-sm font-semibold border-primary/20 active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const filterClass =
  'h-10 px-4 glass-panel bg-foreground/5 border-primary/20 rounded-xl text-sm font-bold text-foreground outline-none focus:border-primary/50 cursor-pointer max-w-44';
const iconButton = 'p-2 hover:bg-sky/10 rounded-lg transition-all text-muted hover:text-primary cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed';

export const SessionRepository: React.FC = () => {
  const { sessions, loading, error, isSimulated, dataSourceMode, setDataSourceMode, refreshSessions } = useSession();
  const { kiosks } = useKiosk();
  const { isSuperAdmin } = useAuth();
  const isLive = isTemplateLiveMode();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All Status');
  const [kiosk, setKiosk] = useState('All Kiosks');
  const [template, setTemplate] = useState('All Templates');
  const [dates, setDates] = useState({ start: '', end: '' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [retentionOpen, setRetentionOpen] = useState(false);

  // Diambil ulang dari daftar supaya detail ikut berubah setelah keputusan pembayaran.
  const selectedSession = sessions.find(s => s.id === selectedId) ?? null;

  const templates = useMemo(() => [...new Set(sessions.map(s => s.template))].filter(Boolean).sort(), [sessions]);
  const kioskOptions = useMemo(() => {
    const names = new Map(kiosks.map(k => [k.id, k.name]));
    sessions.forEach(s => s.kiosk_id && !names.has(s.kiosk_id) && names.set(s.kiosk_id, s.kiosk_name));
    return [...names];
  }, [kiosks, sessions]);

  const filtered = useMemo(() => {
    const matches = filterSessions(sessions, { search, template, kiosk, startDate: dates.start, endDate: dates.end });
    return status === 'All Status' ? matches : matches.filter(s => s.status === status);
  }, [sessions, search, template, kiosk, dates, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => setPage(1), [search, status, template, kiosk, dates, pageSize]);

  const hasFilter = Boolean(search || dates.start || dates.end) || status !== 'All Status' || template !== 'All Templates' || kiosk !== 'All Kiosks';
  const resetFilters = () => {
    setSearch('');
    setStatus('All Status');
    setTemplate('All Templates');
    setKiosk('All Kiosks');
    setDates({ start: '', end: '' });
  };

  const exportCsv = () => {
    const blob = new Blob([generateExportCSV(filtered)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `unismiles-sesi-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`${filtered.length} sesi diekspor.`);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h1 className="text-4xl leading-tight text-primary">Session Repository</h1>
          <p className="text-muted mt-1 font-medium">Semua sesi foto dari seluruh kiosk, lengkap dengan foto dan pembayarannya.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {isLive && isSuperAdmin && (
            <button onClick={() => setRetentionOpen(true)} className={headerButton}>
              <Settings className="w-5 h-5 text-primary" /> Hapus otomatis
            </button>
          )}
          <button onClick={exportCsv} disabled={filtered.length === 0} className={headerButton}>
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" /> Ekspor CSV
          </button>
        </div>
      </header>

      {!isLive && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800">
          <span>{isSimulated ? 'Menampilkan data contoh, bukan sesi asli.' : 'Data asli dari backend, hanya baca.'}</span>
          <select value={dataSourceMode} onChange={e => setDataSourceMode(e.target.value as any)} aria-label="Sumber data" className={cn(fieldClass, 'py-1.5')}>
            <option value="SAFE_SIMULATION">Data contoh</option>
            <option value="AUTHORIZED_READ_ONLY">Backend (hanya baca)</option>
          </select>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
          <span>Sesi gagal dimuat: {error}</span>
          <button onClick={refreshSessions} className="font-semibold hover:underline shrink-0 cursor-pointer">Coba lagi</button>
        </div>
      )}

      <div className="flex flex-col min-[1700px]:flex-row gap-4 justify-between min-[1700px]:items-center">
        <div className="relative w-full min-[1700px]:w-80 shrink-0">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Cari kode sesi, kiosk, atau frame"
            aria-label="Cari sesi"
            className="w-full bg-card border border-line rounded-full pl-12 pr-4 py-3 outline-none focus:border-primary/50 transition-all text-foreground font-medium placeholder:text-muted"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />
            <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Status" className={cn(filterClass, 'pl-10')}>
              {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value} className="bg-background">{label}</option>)}
            </select>
          </div>
          <select value={kiosk} onChange={e => setKiosk(e.target.value)} aria-label="Kiosk" className={filterClass}>
            <option value="All Kiosks" className="bg-background">Semua kiosk</option>
            {kioskOptions.map(([id, name]) => <option key={id} value={id} className="bg-background">{name}</option>)}
          </select>
          <select value={template} onChange={e => setTemplate(e.target.value)} aria-label="Frame" className={filterClass}>
            <option value="All Templates" className="bg-background">Semua frame</option>
            {templates.map(name => <option key={name} value={name} className="bg-background">{name}</option>)}
          </select>
          <div className="h-10 flex items-center gap-1 glass-panel px-2 border-primary/20 rounded-xl">
            <input type="date" value={dates.start} max={dates.end || undefined} onChange={e => setDates(d => ({ ...d, start: e.target.value }))} aria-label="Dari tanggal" className="bg-transparent text-xs font-bold px-1 outline-none text-foreground scheme-dark" />
            <span className="text-muted text-xs font-bold">s/d</span>
            <input type="date" value={dates.end} min={dates.start || undefined} onChange={e => setDates(d => ({ ...d, end: e.target.value }))} aria-label="Sampai tanggal" className="bg-transparent text-xs font-bold px-1 outline-none text-foreground scheme-dark" />
          </div>
          {hasFilter && <button onClick={resetFilters} className="text-sm font-bold text-primary hover:underline cursor-pointer">Reset</button>}
        </div>
      </div>

      <div className="glass-panel overflow-hidden neon-border border-primary/20">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-primary/10 bg-foreground/5 text-xs font-bold text-muted">
                {['Kode sesi', 'Kiosk', 'Waktu', 'Frame', 'Foto', 'Nominal', 'Status'].map(label => <th key={label} className="px-3.5 py-4 whitespace-nowrap">{label}</th>)}
                <th className="px-3.5 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-primary/5">
              {visible.map(session => {
                const { framePhoto, singlePhotos } = categorizeSessionPhotos(session.photos);
                const thumbs = [...(framePhoto ? [framePhoto] : []), ...singlePhotos];
                return (
                  <tr key={session.id} onClick={() => setSelectedId(session.id)} className="hover:bg-foreground/[0.03] transition-colors cursor-pointer">
                    <td className="px-3.5 py-4 font-mono font-bold text-primary whitespace-nowrap">{session.id}</td>
                    <td className="px-3.5 py-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-well border border-line text-foreground whitespace-nowrap">
                        <Monitor className="w-3.5 h-3.5 text-primary" /> {session.kiosk_name}
                      </span>
                    </td>
                    <td className="px-3.5 py-4 text-sm font-medium text-foreground/80 whitespace-nowrap">{formatDateTime(session.timestamp)}</td>
                    <td className="px-3.5 py-4 text-sm font-bold text-foreground">{session.template}</td>
                    <td className="px-3.5 py-4">
                      {thumbs.length > 0 ? (
                        <div className="flex -space-x-2">
                          {thumbs.slice(0, 3).map(photo => <Photo key={photo.url} src={photo.resolvedUrl} alt="" className="h-9 w-9 rounded-lg ring-2 ring-background object-cover shadow-soft bg-card" />)}
                          {thumbs.length > 3 && <span className="h-9 w-9 grid place-items-center rounded-lg bg-card text-xs font-bold text-foreground ring-2 ring-background">+{thumbs.length - 3}</span>}
                        </div>
                      ) : <span className="text-xs font-medium text-muted whitespace-nowrap">Belum ada foto</span>}
                    </td>
                    <td className="px-3.5 py-4 whitespace-nowrap">
                      <span className="text-sm font-bold text-foreground tabular-nums">{rupiah(session.amount)}</span>
                      <p className="text-xs text-muted">{PAYMENT_STATUS[String(session.payment_status)]?.label ?? 'Belum diketahui'}</p>
                    </td>
                    <td className="px-3.5 py-4"><StatusPill value={session.status} /></td>
                    <td className="px-3.5 py-4" onClick={e => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setSelectedId(session.id)} title="Lihat detail" aria-label={`Lihat detail ${session.id}`} className={iconButton}><ExternalLink className="w-4 h-4" /></button>
                        <button onClick={() => saveSessionPhotos(session)} disabled={session.photos.length === 0} title="Unduh foto" aria-label={`Unduh foto ${session.id}`} className={iconButton}><Download className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center text-sm font-medium text-muted">
                    {loading ? 'Memuat sesi…' : sessions.length === 0 ? 'Belum ada sesi. Sesi muncul di sini setelah kiosk dipakai berfoto.' : 'Tidak ada sesi yang cocok dengan filter ini.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-primary/10 text-sm text-muted">
            <label className="flex items-center gap-2">
              Tampilkan
              <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))} className="bg-foreground/5 border border-line rounded-lg px-2 py-1 text-foreground outline-none cursor-pointer">
                {[10, 25, 50].map(n => <option key={n} value={n} className="bg-background">{n}</option>)}
              </select>
              dari {filtered.length} sesi
            </label>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Halaman sebelumnya" className={iconButton}><ChevronLeft className="w-4 h-4" /></button>
              <span className="tabular-nums">{currentPage} / {totalPages}</span>
              <button onClick={() => setPage(currentPage + 1)} disabled={currentPage === totalPages} aria-label="Halaman berikutnya" className={iconButton}><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}
      </div>

      {selectedSession && (
        <SessionDetail key={selectedSession.id} selectedSession={selectedSession} isLive={isLive} onClose={() => setSelectedId(null)} onChanged={refreshSessions} />
      )}
      {retentionOpen && <RetentionDialog sessions={sessions} onClose={() => setRetentionOpen(false)} />}
    </div>
  );
};

interface SessionDetailProps {
  selectedSession: SessionItem;
  isLive: boolean;
  onClose: () => void;
  onChanged: () => void;
}

const SessionDetail: React.FC<SessionDetailProps> = ({ selectedSession, isLive, onClose, onChanged }) => {
  const photos = useMemo(() => {
    const { framePhoto, singlePhotos } = categorizeSessionPhotos(selectedSession.photos);
    return framePhoto ? [framePhoto, ...singlePhotos] : singlePhotos;
  }, [selectedSession.photos]);
  const sessionCode = selectedSession.session_code || selectedSession.rawId;
  const [attempts, setAttempts] = useState<PaymentVerificationAttempt[]>([]);
  const [attemptsState, setAttemptsState] = useState<'loading' | 'ready' | 'error'>('loading');

  const loadAttempts = useCallback(async () => {
    setAttemptsState('loading');
    try {
      setAttempts(await fetchPaymentVerificationAttempts(sessionCode));
      setAttemptsState('ready');
    } catch {
      setAttemptsState('error');
    }
  }, [sessionCode]);
  useEffect(() => { loadAttempts(); }, [loadAttempts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const reference = selectedSession.transaction_code || selectedSession.transaction_id;
  const downloadPage = `${publicAssetOrigin()}/download/${encodeURIComponent(sessionCode)}`;
  const knownPayment = selectedSession.payment_status && selectedSession.payment_status !== 'unknown';

  const rows: [string, React.ReactNode][] = [
    ['Kiosk Asal', selectedSession.kiosk_name],
    ['Frame', selectedSession.template],
    ['Paket', selectedSession.package_type ? PACKAGE_LABEL[selectedSession.package_type] || selectedSession.package_type : '–'],
    ['Nominal Transaksi', rupiah(selectedSession.amount)],
    ['Status Pembayaran', knownPayment
      ? <Badge map={PAYMENT_STATUS} value={selectedSession.payment_status} fallback={String(selectedSession.payment_status)} />
      : 'Belum Terverifikasi / Status Pembayaran Tidak Tersedia'],
    ['Metode Bayar', selectedSession.payment_method === 'manual_override' ? 'Disetujui manual' : selectedSession.payment_method || (isLive ? '–' : 'QRIS')],
    ['Referensi Transaksi', reference || (isLive ? '–' : `US-TRX-${selectedSession.rawId} (Referensi Simulasi)`)],
    ['Selesai', formatDateTime(selectedSession.ended_at)],
  ];

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-4 bg-navy/65 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail sesi ${selectedSession.id}`}
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-line bg-card p-6 md:p-8 shadow-soft space-y-7 animate-in zoom-in-95 duration-200"
      >
        <button onClick={onClose} autoFocus aria-label="Tutup" className="absolute top-6 right-6 p-2 bg-well hover:bg-baby/50 rounded-full transition-colors text-muted hover:text-foreground cursor-pointer"><X className="w-6 h-6" /></button>

        <div className="pr-14">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-primary border border-primary/20 bg-sky/5 px-3 py-1 rounded-full">Detail sesi</span>
            <StatusPill value={selectedSession.status} />
          </div>
          <h2 className="text-3xl font-semibold mt-3 text-foreground break-all">{selectedSession.id}</h2>
          <p className="text-sm text-muted font-medium">{formatDateTime(selectedSession.timestamp)}</p>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-5 bg-well p-6 rounded-2xl border border-line">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted mb-1">{label}</dt>
              <dd className="text-sm font-bold text-foreground break-words">{value}</dd>
            </div>
          ))}
        </dl>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="font-bold text-foreground">Hasil foto</h3>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-4 text-sm font-bold text-primary">
                {isLive && (
                  <>
                    <button
                      onClick={() => navigator.clipboard.writeText(downloadPage).then(
                        () => toast.success('Tautan disalin. Kirimkan ke pelanggan.'),
                        () => toast.error('Tautan gagal disalin.')
                      )}
                      className="flex items-center gap-1.5 hover:underline cursor-pointer"
                    >
                      <Copy className="w-4 h-4" /> Salin tautan
                    </button>
                    <a href={downloadPage} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:underline"><ExternalLink className="w-4 h-4" /> Halaman pelanggan</a>
                  </>
                )}
                <button onClick={() => saveSessionPhotos(selectedSession)} className="flex items-center gap-1.5 hover:underline cursor-pointer"><Download className="w-4 h-4" /> Unduh semua</button>
              </div>
            )}
          </div>
          {photos.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {photos.map((photo, index) => (
                <figure key={photo.url} className={cn('relative group overflow-hidden rounded-2xl border bg-well', photo.isFrame ? 'row-span-2 border-primary/40' : 'border-line')}>
                  <a href={photo.resolvedUrl} target="_blank" rel="noreferrer" title="Buka ukuran penuh" className="block h-full">
                    <Photo src={photo.resolvedUrl} alt={photo.isFrame ? 'Hasil frame' : `Jepretan ${index}`} className={cn('w-full h-full transition-transform group-hover:scale-105 duration-300', photo.isFrame ? 'object-contain min-h-56 max-h-96' : 'object-cover aspect-[4/3]')} />
                  </a>
                  <figcaption className="absolute left-2.5 top-2.5 px-2 py-0.5 rounded-full bg-navy/65 text-xs text-white pointer-events-none">{photo.isFrame ? 'Hasil frame' : `Foto ${index}`}</figcaption>
                  <button
                    onClick={async () => {
                      const extension = photo.filename.match(/\.\w+$/)?.[0] || '.jpg';
                      if (!(await savePhoto(photo, `sesi-${selectedSession.rawId}-${index + 1}${extension}`))) toast.error('Foto gagal diunduh.');
                    }}
                    title="Unduh foto ini"
                    aria-label={`Unduh ${photo.isFrame ? 'hasil frame' : `foto ${index}`}`}
                    className="absolute bottom-2.5 right-2.5 p-2 bg-navy/65 rounded-xl text-primary border border-primary/20 hover:scale-110 transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </figure>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-well px-4 py-10 text-center text-sm font-medium text-muted">Belum ada foto untuk sesi ini.</div>
          )}
        </section>

        <section>
          <h3 className="font-bold text-foreground mb-3">{isLive ? 'Bukti pembayaran' : 'Verifikasi Pembayaran (Read-Only)'}</h3>
          {attemptsState === 'loading' && <p className="text-sm text-muted">Memuat bukti…</p>}
          {attemptsState === 'error' && (
            <p className="text-sm text-red-700">Bukti gagal dimuat. <button onClick={loadAttempts} className="underline cursor-pointer">Coba lagi</button></p>
          )}
          {attemptsState === 'ready' && attempts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-well px-4 py-6 text-center text-sm font-medium text-muted">Tidak ada bukti bayar yang perlu diperiksa.</div>
          )}
          <div className="space-y-4">
            {attemptsState === 'ready' && attempts.map(attempt => (
              <AttemptCard key={attempt.id} attempt={attempt} isLive={isLive} settled={selectedSession.payment_status === 'paid'} onDecided={() => { loadAttempts(); onChanged(); }} />
            ))}
          </div>
        </section>

        {isLive && photos.length > 0 && <SessionActions session={selectedSession} sessionCode={sessionCode} />}
      </div>
    </div>
  );
};

const PRINT_POLL_MS = 2000;
// Server menandai cetakan gagal setelah 60 detik tanpa kabar dari kiosk.
const PRINT_POLL_LIMIT = 35;

const SessionActions: React.FC<{ session: SessionItem; sessionCode: string }> = ({ session, sessionCode }) => {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [printing, setPrinting] = useState(false);

  const printBlocked = session.package_type === 'digital'
    ? 'Paket digital tidak termasuk cetak.'
    : session.payment_status !== 'paid' ? 'Sesi belum lunas, jadi belum bisa dicetak.' : '';

  const sendEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      await sendSessionEmail(sessionCode, email.trim());
      toast.success(`Foto dikirim ke ${email.trim()}.`);
      setEmail('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Email gagal dikirim.');
    } finally {
      setSending(false);
    }
  };

  const reprint = async () => {
    setPrinting(true);
    const toastId = toast.loading('Mengirim perintah ke printer kiosk…');
    try {
      const job = await reprintSession(sessionCode);
      let result: PrintJobStatus = job;
      for (let i = 0; i < PRINT_POLL_LIMIT && !['success', 'failed'].includes(result.status); i += 1) {
        await new Promise(resolve => setTimeout(resolve, PRINT_POLL_MS));
        result = await fetchPrintJob(sessionCode, job.job_id);
      }
      if (result.status === 'success') toast.success(`Foto ${session.id} selesai dicetak di ${session.kiosk_name}.`, { id: toastId });
      else toast.error(result.status === 'failed' ? `Cetak gagal: ${result.error_message || 'printer tidak merespons.'}` : 'Kiosk belum melaporkan hasil cetak.', { id: toastId });
    } catch (err: any) {
      const offline = err?.response?.data?.error_code === 'KIOSK_OFFLINE';
      toast.error(offline ? `${session.kiosk_name} sedang offline, jadi foto belum bisa dicetak.` : err?.response?.data?.message || err?.message || 'Perintah cetak gagal dikirim.', { id: toastId });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <section className="pt-6 border-t border-line grid sm:grid-cols-2 gap-6">
      <form onSubmit={sendEmail} className="space-y-3">
        <label htmlFor="email-sesi" className="text-sm font-bold text-foreground flex items-center gap-2"><Mail className="w-4 h-4 text-primary" /> Kirim ulang lewat email</label>
        <div className="flex gap-2">
          <input id="email-sesi" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@email.com" className={cn(fieldClass, 'flex-1 min-w-0')} />
          <button type="submit" disabled={sending} className="px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:brightness-110 cursor-pointer disabled:opacity-50">{sending ? 'Mengirim…' : 'Kirim'}</button>
        </div>
      </form>
      <div className="space-y-3">
        <p className="text-sm font-bold text-foreground flex items-center gap-2"><Printer className="w-4 h-4 text-primary" /> Cetak ulang di kiosk</p>
        <button onClick={reprint} disabled={printing || Boolean(printBlocked)} className="w-full py-2.5 bg-well hover:bg-baby/50 border border-line hover:border-primary/30 rounded-xl text-sm font-bold text-foreground transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
          {printing ? 'Mencetak…' : 'Cetak 1 lembar'}
        </button>
        {printBlocked && <p className="text-xs text-muted">{printBlocked}</p>}
      </div>
    </section>
  );
};

const AttemptCard: React.FC<{ attempt: PaymentVerificationAttempt; isLive: boolean; settled: boolean; onDecided: () => void }> = ({ attempt, isLive, settled, onDecided }) => {
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState<'approve' | 'reject' | null>(null);
  const [saving, setSaving] = useState(false);
  const verified = attempt.decision === 'verified';
  const reasonId = `alasan-${attempt.id}`;

  const decide = async () => {
    if (!pending) return;
    const action = pending;
    setPending(null);
    setSaving(true);
    try {
      await overridePaymentAttempt(attempt.id, action, reason);
      toast.success(action === 'approve' ? 'Pembayaran disetujui.' : 'Pembayaran ditolak.');
      onDecided();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Keputusan gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rounded-xl bg-well border border-line p-4 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground">Percobaan {attempt.attempt_number}</span>
        <span className={cn('px-2.5 py-1 rounded-full text-xs font-medium', verified ? 'bg-emerald-500/15 text-emerald-700' : attempt.decision === 'rejected' ? 'bg-red-500/15 text-red-700' : 'bg-amber-500/15 text-amber-800')}>
          {verified ? 'Terverifikasi' : attempt.decision === 'rejected' ? 'Ditolak' : 'Perlu diperiksa'}
        </span>
      </div>
      <ProtectedEvidenceImage attemptId={attempt.id} />
      <dl className="grid grid-cols-2 gap-2 text-muted">
        <div>Tagihan <b className="block text-foreground">{rupiah(attempt.expected_amount)}</b></div>
        <div>Terbaca <b className={cn('block', attempt.extracted_amount && attempt.extracted_amount !== attempt.expected_amount ? 'text-red-700' : 'text-foreground')}>{attempt.extracted_amount ? rupiah(attempt.extracted_amount) : '–'}</b></div>
        <div>Aplikasi bayar <b className="block text-foreground">{attempt.provider_detected || '–'}</b></div>
        <div>Keyakinan baca <b className="block text-foreground">{attempt.ocr_confidence ? `${Math.round(attempt.ocr_confidence * 100)}%` : '–'}</b></div>
      </dl>
      {attempt.reason_codes?.length > 0 && <p className="text-xs text-red-700 bg-red-500/10 rounded-lg px-3 py-2 break-words">Catatan sistem: {attempt.reason_codes.join(', ')}</p>}

      {!verified && !settled && (isLive ? (
        <div className="space-y-2 pt-3 border-t border-line">
          <label htmlFor={reasonId} className="text-foreground">Alasan keputusan</label>
          <input id={reasonId} value={reason} onChange={e => setReason(e.target.value)} maxLength={50} placeholder="Contoh: dana sudah masuk di mutasi" className={cn(fieldClass, 'w-full')} />
          <div className="flex gap-2">
            <button onClick={() => setPending('reject')} disabled={!reason.trim() || saving} className="flex-1 py-2.5 rounded-xl bg-red-500/15 text-red-700 font-semibold hover:bg-red-500/25 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Tolak</button>
            <button onClick={() => setPending('approve')} disabled={!reason.trim() || saving} className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-primary-foreground font-bold hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Setujui</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 pt-3 border-t border-line">
          <div className="flex gap-2">
            <button disabled className="flex-1 py-2 rounded-xl bg-red-500/15 text-red-700 cursor-not-allowed opacity-50">Reject Payment</button>
            <button disabled className="flex-1 py-2 rounded-xl bg-sky/40 text-primary-foreground cursor-not-allowed opacity-50">Approve Payment</button>
          </div>
          <p className="text-xs text-muted">Keputusan pembayaran dikunci di mode contoh (ENABLE_BACKEND_MUTATIONS = false).</p>
        </div>
      ))}

      {pending && (
        <ConfirmDialog
          title={pending === 'approve' ? 'Setujui pembayaran ini?' : 'Tolak pembayaran ini?'}
          message={pending === 'approve'
            ? `Sesi akan tercatat lunas sebesar ${rupiah(attempt.expected_amount)}. Pastikan dananya benar-benar masuk.`
            : 'Sesi akan tercatat ditolak dan pelanggan tidak bisa melanjutkan.'}
          confirmLabel={pending === 'approve' ? 'Setujui' : 'Tolak'}
          onConfirm={decide}
          onCancel={() => setPending(null)}
        />
      )}
    </article>
  );
};

/** Gambar bukti butuh token login, jadi diambil lewat API lalu ditampilkan sebagai blob. */
const ProtectedEvidenceImage: React.FC<{ attemptId: string }> = ({ attemptId }) => {
  const [src, setSrc] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    api.get(`/admin/payment-verifications/attempts/${attemptId}/evidence`, { responseType: 'blob' })
      .then(res => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attemptId]);

  if (!src) {
    return <div className="rounded-lg bg-well px-3 py-5 text-center text-muted">{loading ? 'Memuat gambar…' : 'Gambar bukti tidak tersedia atau sudah dihapus.'}</div>;
  }
  return <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="Bukti pembayaran" className="w-full max-h-64 object-contain rounded-lg bg-well" /></a>;
};

const RETENTION_OPTIONS = [0, 1, 2, 3, 6, 12];

const RetentionDialog: React.FC<{ sessions: SessionItem[]; onClose: () => void }> = ({ sessions, onClose }) => {
  const [saved, setSaved] = useState<number | null>(null);
  const [months, setMonths] = useState(0);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/admin/settings')
      .then(res => {
        const value = Number(res.data?.data?.session_retention_months);
        if (!active) return;
        if (!Number.isInteger(value)) { setFailed(true); return; }
        setSaved(value);
        setMonths(value);
      })
      .catch(() => active && setFailed(true));
    return () => { active = false; };
  }, []);

  const affected = useMemo(() => {
    if (!months) return 0;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    return sessions.filter(s => new Date(s.timestamp) < cutoff).length;
  }, [months, sessions]);

  const save = async () => {
    setConfirming(false);
    setSaving(true);
    try {
      assertTemplateMutationAllowed(api.defaults.baseURL || '');
      await api.put('/admin/settings', { session_retention_months: months });
      toast.success(months ? `Sesi lebih dari ${months} bulan akan dihapus otomatis.` : 'Hapus otomatis dimatikan.');
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Pengaturan gagal disimpan.');
      setSaving(false);
    }
  };

  // Memperpendek masa simpan bisa menghapus foto, jadi minta konfirmasi.
  const isRiskier = saved !== null && months > 0 && (saved === 0 || months < saved);

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-navy/65 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Hapus otomatis" onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-soft space-y-4">
        <div>
          <h2 className="text-lg font-bold text-foreground">Hapus sesi lama otomatis</h2>
          <p className="text-sm text-muted mt-1">Sesi beserta fotonya dihapus permanen setelah melewati masa simpan.</p>
        </div>
        {failed ? (
          <p className="text-sm text-red-700">Pengaturan masa simpan gagal dimuat.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Masa simpan">
            {RETENTION_OPTIONS.map(option => (
              <button
                key={option}
                role="radio"
                aria-checked={months === option}
                disabled={saved === null}
                onClick={() => setMonths(option)}
                className={cn('py-3 rounded-xl text-sm cursor-pointer disabled:opacity-40', months === option ? 'bg-primary text-primary-foreground font-bold' : 'bg-well text-foreground hover:bg-baby/50')}
              >
                {option === 0 ? 'Simpan terus' : `${option} bulan`}
              </button>
            ))}
          </div>
        )}
        {affected > 0 && <p className="text-sm text-red-700 bg-red-500/10 rounded-lg px-3 py-2">{affected} sesi saat ini sudah melewati batas {months} bulan dan akan ikut terhapus.</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2.5 rounded-xl text-sm text-foreground hover:bg-baby/50 cursor-pointer">Batal</button>
          <button
            onClick={() => (isRiskier ? setConfirming(true) : save())}
            disabled={saved === null || months === saved || saving}
            className="px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      </div>
      {confirming && (
        <div onClick={e => e.stopPropagation()}><ConfirmDialog
          title={`Hapus sesi lebih dari ${months} bulan?`}
          message="Foto dan data sesi yang terhapus tidak bisa dikembalikan. Ini berlaku untuk semua kiosk."
          confirmLabel="Ya, aktifkan"
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        /></div>
      )}
    </div>
  );
};
