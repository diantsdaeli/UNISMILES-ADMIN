import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CreditCard, Layers, Loader2, Plus, QrCode, ShieldCheck, Sliders, Trash2, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import api from '../lib/api';
import { useKiosk } from '../KioskContext';
import { useTemplate } from '../TemplateContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PrinterConfiguration } from '../components/PrinterConfiguration';
import { ReusableAsset, deleteReusableAsset, fetchReusableAssets, uploadReusableAsset } from '../lib/assets';
import { assertTemplateMutationAllowed, isTemplateLiveMode } from '../lib/templates';
import { resolvePublicUrl } from '../lib/urls';
import {
  DEFAULT_PAYMENT_PROFILE,
  PaymentProfile,
  fetchPaymentProfileService,
  savePaymentProfileService,
  uploadPaymentQrisService,
} from '../lib/paymentService';

type TabId = 'calibration' | 'payment' | 'assets' | 'account';

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: 'calibration', label: 'Kalibrasi cetak', icon: Sliders },
  { id: 'payment', label: 'Photobooth', icon: CreditCard },
  { id: 'assets', label: 'Aset frame', icon: Layers },
  { id: 'account', label: 'Akun', icon: ShieldCheck },
];

const cardClass = 'rounded-3xl border border-line bg-card p-6';
const fieldClass = 'mt-1.5 w-full bg-well border border-line rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted';
const primaryButton = 'px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

const errorMessage = (err: any, fallback: string) => err?.response?.data?.message || err?.message || fallback;

const Section: React.FC<{ title: string; note?: string; children: React.ReactNode }> = ({ title, note, children }) => (
  <section className={cardClass}>
    <h2 className="font-bold text-foreground">{title}</h2>
    {note && <p className="text-sm text-muted mt-0.5">{note}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const ToggleRow: React.FC<{ label: string; note?: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }> = ({ label, note, checked, disabled, onChange }) => (
  <div className="flex items-center justify-between gap-6 py-3.5 first:pt-0 last:pb-0">
    <div>
      <p className="text-sm font-semibold text-foreground">{label}</p>
      {note && <p className="text-sm text-muted mt-0.5">{note}</p>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed', checked ? 'bg-primary' : 'bg-baby/60')}
    >
      <span className={cn('absolute top-1 left-1 w-5 h-5 rounded-full bg-white border border-ink/60 transition-transform', checked && 'translate-x-5')} />
    </button>
  </div>
);

export const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('calibration');

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      <header>
        <h1 className="text-4xl leading-tight text-primary">Pengaturan</h1>
        <p className="text-muted mt-1 font-medium">Cetak, paket dan pembayaran, aset frame, serta akunmu di satu tempat.</p>
      </header>

      <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-2xl bg-well p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={cn('flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-colors', activeTab === id ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground')}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {activeTab === 'calibration' && <CalibrationTab />}
      {activeTab === 'payment' && <PhotoboothTab />}
      {activeTab === 'assets' && <AssetsTab />}
      {activeTab === 'account' && <AccountTab />}
    </div>
  );
};

const CalibrationTab: React.FC = () => {
  const navigate = useNavigate();
  const { kiosks, loading } = useKiosk();
  const [selectedId, setSelectedId] = useState('');
  const kiosk = kiosks.find(k => k.id === selectedId) ?? kiosks[0];

  if (!kiosk) {
    if (loading) return <p className="py-16 text-center text-sm text-muted">Memuat daftar kiosk…</p>;
    return (
      <div className="rounded-2xl border border-dashed border-line py-14 px-6 text-center">
        <p className="font-semibold text-foreground">Belum ada kiosk terdaftar</p>
        <p className="text-sm text-muted mt-1">Kalibrasi cetak diatur per kiosk. Daftarkan kiosk pertamamu dulu.</p>
        <button onClick={() => navigate('/kiosks')} className={cn(primaryButton, 'mx-auto mt-5')}>Buka halaman Kiosks</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="kiosk-kalibrasi" className="text-sm text-muted">Kiosk yang diatur</label>
        <select id="kiosk-kalibrasi" value={kiosk.id} onChange={e => setSelectedId(e.target.value)} className={cn(fieldClass, 'mt-0 w-auto min-w-64 font-semibold cursor-pointer')}>
          {kiosks.map(k => <option key={k.id} value={k.id} className="bg-background">{k.name} ({k.status === 'online' ? 'online' : 'offline'})</option>)}
        </select>
      </div>
      <PrinterConfiguration key={kiosk.id} kiosk={kiosk} />
    </div>
  );
};

const PhotoboothTab: React.FC = () => {
  const [saved, setSaved] = useState<PaymentProfile | null>(null);
  const [profile, setProfile] = useState<PaymentProfile>(DEFAULT_PAYMENT_PROFILE);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await fetchPaymentProfileService();
      setSaved(data);
      setProfile(data);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const update = (patch: Partial<PaymentProfile>) => setProfile(current => ({ ...current, ...patch }));
  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(profile);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await savePaymentProfileService(profile);
      setSaved(result);
      setProfile(result);
      toast.success(result.isSimulated ? 'Tersimpan sementara di mode contoh.' : 'Pengaturan photobooth disimpan.');
    } catch (err) {
      toast.error(errorMessage(err, 'Pengaturan gagal disimpan.'));
    } finally {
      setSaving(false);
    }
  };

  const uploadQris = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Gambar QRIS harus PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Gambar QRIS maksimal 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadPaymentQrisService(file);
      // Gambar langsung tersimpan di server, jadi bukan perubahan yang menunggu tombol Simpan.
      setSaved(current => current && { ...current, qris_image_url: url });
      update({ qris_image_url: url });
      toast.success('Gambar QRIS diganti.');
    } catch (err) {
      toast.error(errorMessage(err, 'Gambar QRIS gagal diunggah.'));
    } finally {
      setUploading(false);
    }
  };

  if (failed) {
    return <p role="alert" className="text-sm text-red-700">Pengaturan gagal dimuat. <button onClick={load} className="underline cursor-pointer">Coba lagi</button></p>;
  }
  if (!saved) return <Loader2 className="w-8 h-8 my-16 mx-auto text-primary animate-spin" />;

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="grid xl:grid-cols-2 gap-6 items-start">
        <div className="space-y-6">
          <Section title="Paket yang Ditampilkan di Bilik" note="Minimal satu paket harus aktif.">
            <div className="divide-y divide-line">
              <ToggleRow label="Digital saja" note="Pelanggan mengunduh foto." checked={profile.show_digital_package !== false} disabled={profile.show_digital_package !== false && profile.show_print_package === false} onChange={value => update({ show_digital_package: value })} />
              <ToggleRow label="Cetak dan digital" note="Foto dicetak, lalu bisa diunduh." checked={profile.show_print_package !== false} disabled={profile.show_print_package !== false && profile.show_digital_package === false} onChange={value => update({ show_print_package: value })} />
            </div>
          </Section>
          <Section title="Tombol operator di layar" note="Sembunyikan supaya pelanggan tidak menekannya.">
            <div className="divide-y divide-line">
              <ToggleRow label="Kunci kursor" checked={profile.show_cursor_lock_icon !== false} onChange={value => update({ show_cursor_lock_icon: value })} />
              <ToggleRow label="Kalibrasi gestur" checked={profile.show_calibration_icon !== false} onChange={value => update({ show_calibration_icon: value })} />
            </div>
          </Section>
        </div>

        <Section title="Pembayaran">
          <ToggleRow label="Wajibkan Pembayaran" note="Sesi baru dimulai setelah pelanggan membayar." checked={profile.payment_required} onChange={value => update({ payment_required: value })} />
          {!profile.payment_required && (
            <p className="mt-3 flex gap-2 rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> Semua sesi menjadi gratis dan langsung dianggap lunas.</p>
          )}
          <div className={cn('mt-5 pt-5 border-t border-line space-y-5', !profile.payment_required && 'opacity-60')}>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm text-muted">Nama merchant
                <input value={profile.merchant_name} onChange={e => update({ merchant_name: e.target.value })} required maxLength={100} className={fieldClass} />
              </label>
              <label className="block text-sm text-muted">Nama di layar kiosk
                <input value={profile.display_name} onChange={e => update({ display_name: e.target.value })} required maxLength={100} className={fieldClass} />
              </label>
            </div>
            <label className="block text-sm text-muted">Masa Berlaku Sesi Bayar (Menit)
              <input type="number" min={1} max={60} required value={profile.session_ttl_minutes || ''} onChange={e => update({ session_ttl_minutes: Number(e.target.value) })} className={cn(fieldClass, 'block max-w-32')} />
            </label>
            <ToggleRow label="Kode Nominal Unik" note="Menambah beberapa rupiah supaya tiap pembayaran mudah dicocokkan." checked={profile.unique_amount_enabled} onChange={value => update({ unique_amount_enabled: value })} />
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 shrink-0 rounded-xl bg-white grid place-items-center overflow-hidden">
                {profile.qris_image_url
                  ? <img src={resolvePublicUrl(profile.qris_image_url)} alt="QRIS Preview" className="w-full h-full object-contain" />
                  : <QrCode className="w-10 h-10 text-muted" />}
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground">Gambar QRIS statis</p>
                <p className="text-sm text-muted">Dipakai kalau QRIS otomatis tidak aktif.</p>
                <label className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline cursor-pointer focus-within:underline">
                  <Upload className="w-4 h-4" /> {uploading ? 'Mengunggah…' : profile.qris_image_url ? 'Ganti gambar' : 'Pilih gambar'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadQris} disabled={uploading} className="sr-only" />
                </label>
              </div>
            </div>
          </div>
        </Section>
      </div>

      <div className={cn('flex items-center justify-end gap-4', dirty && 'sticky bottom-4 z-10 rounded-2xl border border-line bg-card px-5 py-3 shadow-soft')}>
        {dirty && <p className="mr-auto text-sm text-foreground">Ada perubahan yang belum disimpan.</p>}
        {dirty && <button type="button" onClick={() => setProfile(saved)} className="text-sm font-semibold text-muted hover:text-foreground cursor-pointer">Batalkan</button>}
        <button type="submit" disabled={!dirty || saving} className={primaryButton}>{saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan</button>
      </div>
    </form>
  );
};

const AssetsTab: React.FC = () => {
  const { templates, loading: templatesLoading, error: templatesError } = useTemplate();
  const [assets, setAssets] = useState<ReusableAsset[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [name, setName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ReusableAsset | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setAssets(await fetchReusableAssets('logo'));
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'image/png') {
      toast.error('Logo harus berupa PNG, sebaiknya dengan latar transparan.');
      return;
    }
    setUploading(true);
    try {
      const asset = await uploadReusableAsset(file, name.trim() || file.name.replace(/\.png$/i, ''), 'logo');
      setAssets(current => [asset, ...current]);
      setName('');
      toast.success('Aset disimpan dan siap dipakai di editor frame.');
    } catch (err) {
      toast.error(errorMessage(err, 'Aset gagal disimpan.'));
    } finally {
      setUploading(false);
    }
  };

  const remove = async () => {
    const asset = pendingDelete;
    setPendingDelete(null);
    if (!asset) return;
    try {
      await deleteReusableAsset(asset.id, {
        templates,
        assetUrl: asset.url,
        resolvedUrl: asset.resolvedUrl,
        isLoading: templatesLoading,
        hasError: Boolean(templatesError),
        isCompleteAndVerified: !templatesLoading && !templatesError,
      });
      setAssets(current => current.filter(item => item.id !== asset.id));
      toast.success('Aset dihapus.');
    } catch (err) {
      toast.error(errorMessage(err, 'Aset gagal dihapus.'));
    }
  };

  return (
    <Section title="Logo dan overlay" note="Simpan PNG sekali, lalu pakai berulang di editor frame.">
      <div className="flex flex-wrap gap-3">
        <input value={name} onChange={e => setName(e.target.value)} maxLength={160} placeholder="Nama aset, contoh: Logo UniSmiles" aria-label="Nama aset" className={cn(fieldClass, 'mt-0 flex-1 min-w-56')} />
        <input ref={inputRef} type="file" accept="image/png" onChange={upload} className="hidden" />
        <button onClick={() => inputRef.current?.click()} disabled={uploading} className={primaryButton}>
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {uploading ? 'Mengunggah…' : 'Tambah PNG'}
        </button>
      </div>

      {state === 'error' && <p role="alert" className="mt-6 text-sm text-red-700">Aset gagal dimuat. <button onClick={load} className="underline cursor-pointer">Coba lagi</button></p>}
      {state === 'loading' && <p className="mt-6 text-sm text-muted">Memuat aset…</p>}
      {state === 'ready' && assets.length === 0 && <p className="mt-6 rounded-xl border border-dashed border-line py-12 text-center text-sm text-muted">Belum ada aset. Tambahkan logo pertamamu.</p>}
      {assets.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
          {assets.map(asset => (
            <li key={asset.id} className="group relative rounded-xl border border-line bg-well p-3 hover:border-primary/40 transition-colors">
              <div className="h-28 rounded-lg bg-well grid place-items-center p-2"><img src={asset.resolvedUrl} alt="" className="max-w-full max-h-24 object-contain" /></div>
              <p className="mt-2 text-sm font-semibold text-foreground truncate" title={asset.name}>{asset.name}</p>
              <button onClick={() => setPendingDelete(asset)} aria-label={`Hapus ${asset.name}`} title="Hapus" className="absolute top-4 right-4 p-2 rounded-lg bg-navy/65 text-foreground hover:text-red-700 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 transition-opacity cursor-pointer"><Trash2 className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {pendingDelete && <ConfirmDialog title={`Hapus ${pendingDelete.name}?`} message="Aset tidak bisa dipakai lagi di editor frame." confirmLabel="Hapus" onConfirm={remove} onCancel={() => setPendingDelete(null)} />}
    </Section>
  );
};

const MIN_PASSWORD = 10;

const AccountTab: React.FC = () => {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const isLive = isTemplateLiveMode();

  const problem = useMemo(() => {
    if (form.next && form.next.length < MIN_PASSWORD) return `Kata sandi baru minimal ${MIN_PASSWORD} karakter.`;
    if (form.confirm && form.next !== form.confirm) return 'Konfirmasi belum sama dengan kata sandi baru.';
    return '';
  }, [form]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      assertTemplateMutationAllowed(api.defaults.baseURL || '');
      await api.put('/auth/password', { current_password: form.current, new_password: form.next });
      toast.success('Kata sandi berhasil diganti.');
      setForm({ current: '', next: '', confirm: '' });
    } catch (err) {
      toast.error(errorMessage(err, 'Kata sandi gagal diganti.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl">
      <Section title="Ganti kata sandi" note={isLive ? undefined : 'Hanya bisa dipakai saat terhubung ke backend.'}>
        <form onSubmit={submit} className="space-y-4">
          {([['current', 'Kata sandi saat ini', 'current-password'], ['next', 'Kata sandi baru', 'new-password'], ['confirm', 'Ulangi kata sandi baru', 'new-password']] as const).map(([key, label, autoComplete]) => (
            <label key={key} className="block text-sm text-muted">{label}
              <input type="password" autoComplete={autoComplete} required maxLength={72} value={form[key]} onChange={e => setForm(current => ({ ...current, [key]: e.target.value }))} className={fieldClass} />
            </label>
          ))}
          {problem && <p className="text-sm text-amber-800">{problem}</p>}
          <button type="submit" disabled={!isLive || saving || Boolean(problem) || !form.current || !form.next || !form.confirm} className={primaryButton}>{saving && <Loader2 className="w-4 h-4 animate-spin" />} Ganti kata sandi</button>
        </form>
      </Section>
    </div>
  );
};
