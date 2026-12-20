import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Clock,
  HardDrive,
  Key,
  MapPin,
  Monitor,
  Plus,
  Printer,
  StickyNote,
  RefreshCcw,
  Search,
  Settings,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { useKiosks, Kiosk } from '../KioskContext';
import { KioskConfigPage } from './KioskConfigPage';
import { useAuth } from '../components/AuthProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DeviceCredentialModal } from '../components/DeviceCredentialModal';
import { DeleteKioskConfirmModal } from '../components/DeleteKioskConfirmModal';
import {
  filterKiosksByRole,
  formatLastHeartbeat,
  getKioskAlerts,
  normalizeKioskTelemetry,
  validateKioskRegistration,
} from '../lib/kioskService';
import { describePaperForecast } from '../lib/agentService';
import { useAgent } from '../AgentContext';

const STATUS: Record<Kiosk['status'], { label: string; dot: string; badge: string }> = {
  online: { label: 'Online', dot: 'bg-emerald-600', badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25' },
  idle: { label: 'Idle', dot: 'bg-amber-500', badge: 'bg-amber-500/10 text-amber-800 border-amber-500/25' },
  offline: { label: 'Offline', dot: 'bg-red-400', badge: 'bg-red-500/10 text-red-700 border-red-500/25' },
  restarting: { label: 'Restart', dot: 'bg-sky-400', badge: 'bg-sky-500/10 text-primary border-sky-500/25' },
  unknown: { label: 'Belum terhubung', dot: 'bg-slate-400', badge: 'bg-well text-foreground border-line' },
};

type StatusFilter = 'all' | 'online' | 'trouble' | 'maintenance';

const fieldClass =
  'w-full bg-well border border-line rounded-xl px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted';

const EMPTY_FORM = { id: '', name: '', location: '', base_price: '' };

const Meter: React.FC<{ icon: React.ElementType; label: string; value: number | null; warn: boolean }> = ({
  icon: Icon, label, value, warn,
}) => (
  <div>
    <div className="flex items-center justify-between text-xs">
      <span className="flex items-center gap-1.5 text-muted"><Icon className="w-3.5 h-3.5" />{label}</span>
      <span className={cn('font-semibold tabular-nums', value === null ? 'text-muted' : warn ? 'text-red-700' : 'text-foreground')}>
        {value === null ? '–' : `${value}%`}
      </span>
    </div>
    <div className="h-1.5 mt-1.5 rounded-full bg-baby/60 overflow-hidden">
      <div className={cn('h-full rounded-full', warn ? 'bg-red-400' : 'bg-primary')} style={{ width: `${value ?? 0}%` }} />
    </div>
  </div>
);

/** Status yang dikirim photobooth lewat /kiosk/printer-status. */
const PRINTER_STATUS: Record<string, { label: string; tone: string }> = {
  READY: { label: 'siap', tone: 'text-emerald-700' },
  ERROR: { label: 'bermasalah', tone: 'text-red-700' },
  OFFLINE: { label: 'terputus', tone: 'text-red-700' },
};

export const KioskManager: React.FC = () => {
  const { overview: agentOverview } = useAgent();
  const { user, role, isSuperAdmin } = useAuth();
  const {
    kiosks, addKiosk, updateKiosk, restartKiosk, deleteKiosk, regenerateKey, getCredentials,
    refreshKiosks, loading, isLive, error,
  } = useKiosks();

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [configId, setConfigId] = useState<string | null>(null);
  const [restartTarget, setRestartTarget] = useState<Kiosk | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Kiosk | null>(null);
  const [credential, setCredential] = useState<{ kiosk: Kiosk; credentials: ReturnType<typeof getCredentials> } | null>(null);

  // Super Admin melihat semua kiosk, Admin Mitra hanya miliknya.
  const ownKiosks = useMemo(() => filterKiosksByRole(kiosks, user), [kiosks, user]);
  const canRestart = isSuperAdmin || role === 'admin' || role === 'Super Admin';

  const brokenPrinters = useMemo(
    () => new Set(agentOverview?.devices.filter(d => ['ERROR', 'OFFLINE'].includes(d.printer?.status ?? '')).map(d => d.kiosk_id)),
    [agentOverview]
  );
  const groups = useMemo(() => ({
    all: ownKiosks,
    online: ownKiosks.filter(k => k.status === 'online'),
    trouble: ownKiosks.filter(k => k.status === 'offline' || getKioskAlerts(k).length > 0 || brokenPrinters.has(k.id)),
    maintenance: ownKiosks.filter(k => k.config?.maintenanceMode),
  }), [ownKiosks, brokenPrinters]);

  const query = search.trim().toLowerCase();
  const visible = groups[statusFilter].filter(
    k => !query || [k.name, k.id, k.location].some(v => (v || '').toLowerCase().includes(query))
  );

  const setField = (field: keyof typeof EMPTY_FORM, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
    setFormErrors(prev => ({ ...prev, [field]: '' }));
  };

  const closeForm = () => {
    setFormOpen(false);
    setForm(EMPTY_FORM);
    setFormErrors({});
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateKioskRegistration(form);
    if (!validation.isValid) {
      setFormErrors(validation.errors);
      return;
    }
    setSaving(true);
    try {
      const result = await addKiosk(form, user?.id);
      closeForm();
      toast.success(`Kiosk "${result.kiosk.name}" terdaftar.`);
      setCredential({ kiosk: result.kiosk, credentials: result.credentials });
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mendaftarkan kiosk.');
    } finally {
      setSaving(false);
    }
  };

  const runOnKiosk = async (kiosk: Kiosk, action: () => Promise<void>, success: string) => {
    setBusyId(kiosk.id);
    try {
      await action();
      toast.success(success);
    } catch (err: any) {
      toast.error(err?.message || 'Perintah gagal dijalankan.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleMaintenance = (kiosk: Kiosk) => {
    const next = !kiosk.config?.maintenanceMode;
    return runOnKiosk(
      kiosk,
      () => updateKiosk(kiosk.id, { config: { ...(kiosk.config || {}), maintenanceMode: next } }),
      next ? `${kiosk.name} masuk mode perawatan.` : `${kiosk.name} kembali melayani.`
    );
  };

  const configKiosk = configId ? ownKiosks.find(k => k.id === configId) : null;
  if (configKiosk) {
    return (
      <KioskConfigPage
        key={configKiosk.id}
        kiosk={configKiosk}
        onBack={() => { setConfigId(null); refreshKiosks(); }}
        onUpdate={updateKiosk}
      />
    );
  }

  const FILTERS: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Semua' },
    { id: 'online', label: 'Online' },
    { id: 'trouble', label: 'Perlu dicek' },
    { id: 'maintenance', label: 'Perawatan' },
  ];

  return (
    <div className="space-y-6 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl leading-tight text-primary">Kiosks</h1>
          <p className="text-sm text-muted mt-1">
            {ownKiosks.length} kiosk, {groups.online.length} online
            {groups.trouble.length > 0 && <span className="text-red-700">, {groups.trouble.length} perlu dicek</span>}
            {!isLive && <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 text-xs">Data contoh</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={refreshKiosks}
            disabled={loading}
            className="p-2.5 rounded-xl border border-line text-muted hover:text-foreground hover:bg-baby/50 cursor-pointer disabled:opacity-50"
            title="Muat ulang status"
            aria-label="Muat ulang status"
          >
            <RefreshCcw className={cn('w-5 h-5', loading && 'animate-spin')} />
          </button>
          <button
            onClick={() => setFormOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-2 hover:brightness-110 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah kiosk
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
          <span>Status kiosk gagal diperbarui: {error}</span>
          <button onClick={refreshKiosks} className="font-semibold hover:underline shrink-0 cursor-pointer">Coba lagi</button>
        </div>
      )}

      {ownKiosks.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari nama, ID, atau lokasi"
              aria-label="Cari kiosk"
              className={cn(fieldClass, 'pl-10')}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(f => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                aria-pressed={statusFilter === f.id}
                className={cn(
                  'px-3.5 py-2 rounded-full text-sm cursor-pointer transition-colors',
                  statusFilter === f.id ? 'bg-primary text-primary-foreground font-semibold' : 'bg-well text-muted hover:text-foreground'
                )}
              >
                {f.label} <span className="opacity-70 tabular-nums">{groups[f.id].length}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && ownKiosks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {[0, 1].map(i => <div key={i} className="h-72 rounded-3xl bg-card border border-line animate-pulse" />)}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line py-16 px-6 text-center">
          <Monitor className="w-10 h-10 text-muted mx-auto" />
          <p className="mt-4 font-semibold text-foreground">
            {ownKiosks.length === 0 ? 'Belum ada kiosk' : 'Tidak ada kiosk yang cocok'}
          </p>
          <p className="text-sm text-muted mt-1">
            {ownKiosks.length === 0 ? 'Tambahkan kiosk pertama untuk mulai memantau.' : 'Coba ubah pencarian atau filternya.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {visible.map(kiosk => {
            const status = STATUS[kiosk.status] ?? STATUS.unknown;
            const telemetry = normalizeKioskTelemetry(kiosk.health);
            const alerts = getKioskAlerts(kiosk);
            const maintenance = Boolean(kiosk.config?.maintenanceMode);
            const device = agentOverview?.devices.find(row => row.kiosk_id === kiosk.id);
            const forecast = describePaperForecast(device?.paper_days_left);
            const printer = PRINTER_STATUS[device?.printer?.status ?? ''];
            const busy = busyId === kiosk.id;
            const cameraOk = telemetry.camera === 'GOOD' || telemetry.camera === 'OK';
            const hasReport = telemetry.storage !== null || telemetry.camera !== null || telemetry.printsRemaining !== null;

            return (
              <article
                key={kiosk.id}
                className={cn(
                  'rounded-3xl border bg-card flex flex-col overflow-hidden transition-colors',
                  maintenance ? 'border-amber-500/40' : 'border-line hover:border-primary/40'
                )}
              >
                <div className="p-5 flex items-start gap-4">
                  <div className="w-11 h-16 rounded-lg border-2 border-line bg-baby/60 grid place-items-center shrink-0 relative">
                    <Monitor className="w-5 h-5 text-foreground/70" />
                    <span className={cn('absolute -top-1 -right-1 w-3 h-3 rounded-full ring-2 ring-card', status.dot, kiosk.status === 'online' && 'animate-pulse')} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-lg leading-tight text-foreground truncate" title={kiosk.name}>{kiosk.name}</h2>
                      <span className={cn('px-2.5 py-1 rounded-full border text-xs font-medium whitespace-nowrap', status.badge)}>{status.label}</span>
                    </div>
                    <p className="text-sm text-muted mt-1 flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" /> {kiosk.location || 'Lokasi belum diisi'}
                    </p>
                    <p className="text-xs text-muted mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" /> {formatLastHeartbeat(kiosk.lastHeartbeat)}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 flex-1 space-y-4">
                  {hasReport ? (
                    <>
                      <Meter icon={HardDrive} label="Penyimpanan" value={telemetry.storage} warn={telemetry.storage !== null && telemetry.storage >= 85} />
                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                        <span className="flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5" /> Kamera{' '}
                          <b className={cn('font-semibold', telemetry.camera === null ? 'text-muted' : cameraOk ? 'text-emerald-700' : 'text-red-700')}>
                            {telemetry.camera === null ? 'belum ada laporan' : cameraOk ? 'baik' : telemetry.camera.toLowerCase()}
                          </b>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <StickyNote className="w-3.5 h-3.5" /> Sisa cetak{' '}
                          <b className="font-semibold text-foreground">{telemetry.printsRemaining ?? '–'}</b>
                        </span>
                      </div>
                      {forecast && <p className="text-xs text-muted">{forecast}</p>}
                    </>
                  ) : (
                    <p className="text-sm text-muted rounded-xl bg-well px-4 py-3">
                      {kiosk.status === 'online'
                        ? 'Photobooth terhubung. Kondisi kamera, penyimpanan, dan sisa kertas muncul bila kiosk-agent dijalankan.'
                        : 'Belum ada laporan kondisi perangkat. Pasang kunci kiosk di perangkatnya untuk mulai memantau.'}
                    </p>
                  )}
                  {printer && (
                    <p className="text-xs text-muted flex items-center gap-1.5" title={device?.printer?.error ?? undefined}>
                      <Printer className="w-3.5 h-3.5 shrink-0" /> Printer label {device?.printer?.name}{' '}
                      <b className={cn('font-semibold', printer.tone)}>{printer.label}</b>
                    </p>
                  )}

                  {(maintenance || alerts.length > 0) && (
                    <div className="flex flex-wrap gap-2">
                      {maintenance && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 text-xs">
                          <Wrench className="w-3.5 h-3.5" /> Mode perawatan
                        </span>
                      )}
                      {alerts.map(alert => (
                        <span key={alert} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/15 text-red-700 text-xs">
                          <AlertTriangle className="w-3.5 h-3.5" /> {alert}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm pt-3 border-t border-line">
                    <span className="font-mono text-xs text-muted">{kiosk.id}</span>
                    <span className="text-muted">
                      Harga dasar{' '}
                      <b className="text-primary font-bold">
                        {kiosk.base_price ? `Rp ${Number(kiosk.base_price).toLocaleString('id-ID')}` : 'ikut frame'}
                      </b>
                    </span>
                  </div>
                </div>

                <div className="flex gap-1.5 p-3 bg-well border-t border-line">
                  <button
                    onClick={() => setConfigId(kiosk.id)}
                    className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" /> Atur
                  </button>
                  {[
                    { label: maintenance ? 'Akhiri perawatan' : 'Mode perawatan', icon: Wrench, run: () => toggleMaintenance(kiosk), active: maintenance, show: true },
                    { label: 'Restart kiosk', icon: RefreshCcw, run: () => setRestartTarget(kiosk), show: canRestart },
                    { label: 'Kunci perangkat', icon: Key, run: () => setCredential({ kiosk, credentials: getCredentials(kiosk) }), show: true },
                    { label: 'Hapus kiosk', icon: Trash2, run: () => setDeleteTarget(kiosk), danger: true, show: true },
                  ].filter(a => a.show).map(({ label, icon: Icon, run, active, danger }) => (
                    <button
                      key={label}
                      onClick={run}
                      disabled={busy}
                      title={label}
                      aria-label={`${label}: ${kiosk.name}`}
                      className={cn(
                        'w-11 rounded-xl grid place-items-center transition-colors cursor-pointer disabled:opacity-40',
                        active ? 'bg-amber-500/20 text-amber-800' : 'bg-well text-muted',
                        danger ? 'hover:bg-red-500/20 hover:text-red-700' : 'hover:bg-baby/50 hover:text-foreground'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 !m-0 z-50 bg-navy/65 flex items-center justify-center p-4" onClick={() => !saving && closeForm()}>
          <form
            onSubmit={handleRegister}
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Tambah kiosk"
            className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-soft space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-foreground">Tambah kiosk</h2>
                <p className="text-sm text-muted mt-0.5">Kunci perangkat dibuat otomatis setelah disimpan.</p>
              </div>
              <button type="button" onClick={closeForm} disabled={saving} aria-label="Tutup" className="p-1.5 rounded-lg text-muted hover:bg-baby/50 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {([
              { field: 'name', label: 'Nama kiosk', placeholder: 'Kiosk Lobi Utara', type: 'text' },
              { field: 'location', label: 'Lokasi', placeholder: 'TULT Lantai 1', type: 'text' },
              { field: 'base_price', label: 'Harga dasar per sesi (Rp)', placeholder: 'Kosongkan untuk ikut harga frame', type: 'number' },
              { field: 'id', label: 'ID perangkat (opsional)', placeholder: 'Otomatis, contoh KSK-0004', type: 'text' },
            ] as const).map(({ field, label, placeholder, type }) => (
              <label key={field} className="block">
                <span className="text-sm text-foreground/90">{label}</span>
                <input
                  type={type}
                  min={type === 'number' ? 0 : undefined}
                  autoFocus={field === 'name'}
                  value={form[field]}
                  placeholder={placeholder}
                  onChange={e => setField(field, e.target.value)}
                  className={cn(fieldClass, 'mt-1.5', formErrors[field] && 'border-red-500/70')}
                />
                {formErrors[field] && <span className="text-xs text-red-700 mt-1 block">{formErrors[field]}</span>}
              </label>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={closeForm} disabled={saving} className="px-4 py-2.5 rounded-xl text-sm text-foreground hover:bg-baby/50 cursor-pointer">Batal</button>
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground cursor-pointer disabled:opacity-50">
                {saving ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {restartTarget && (
        <ConfirmDialog
          title={`Restart ${restartTarget.name}?`}
          message="Sesi foto yang sedang berjalan di kiosk ini akan terputus."
          confirmLabel="Restart"
          onCancel={() => setRestartTarget(null)}
          onConfirm={() => {
            const kiosk = restartTarget;
            setRestartTarget(null);
            runOnKiosk(kiosk, () => restartKiosk(kiosk.id), isLive ? `Perintah restart terkirim ke ${kiosk.name}.` : `${kiosk.name} di-restart (simulasi).`);
          }}
        />
      )}

      <DeviceCredentialModal
        isOpen={Boolean(credential)}
        onClose={() => setCredential(null)}
        kioskName={credential?.kiosk.name || ''}
        credentials={credential?.credentials ?? null}
        isLive={isLive}
        canRegenerate
        onRegenerateKey={async () => {
          if (!credential) return;
          const credentials = await regenerateKey(credential.kiosk.id);
          setCredential({ ...credential, credentials });
        }}
      />

      <DeleteKioskConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        kiosk={deleteTarget}
        isLive={isLive}
        onConfirmDelete={async id => {
          try {
            await deleteKiosk(id, deleteTarget?.name);
          } catch (err: any) {
            toast.error(err?.message || 'Gagal menghapus kiosk.');
            throw err;
          }
        }}
      />
    </div>
  );
};
