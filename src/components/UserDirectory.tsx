import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { ConfirmDialog } from './ConfirmDialog';
import { useKiosks } from '../KioskContext';
import { cn } from '../lib/utils';
import { generateSecurePassword } from '../lib/userService';
import {
  Account, AccountForm, AccountRole, accountErrorMessage, createPartner, deleteAccount, fetchAccounts,
  MIN_PASSWORD, passwordError, resetAccountPassword, setAccountActive, updateAccount,
} from '../lib/userDirectory';

const fieldClass = 'mt-1.5 w-full bg-well border border-line rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted disabled:opacity-50';
const primaryButton = 'px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const quietButton = 'px-4 py-2.5 rounded-xl text-sm text-foreground hover:bg-baby/50 cursor-pointer disabled:opacity-40';
const iconButton = 'p-2 rounded-lg text-muted hover:text-foreground hover:bg-baby/50 cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed';

const ROLE_TONE: Record<AccountRole, string> = {
  'Super Admin': 'bg-sky/15 text-primary',
  'Admin Mitra': 'bg-sky-500/15 text-primary',
  Klien: 'bg-baby/60 text-foreground',
};

/** Sesuai pemeriksaan hak akses di backend, bukan sekadar menu yang tampil. */
const ACCESS: [string, string, string][] = [
  ['Dashboard, Sessions, AI Agent', 'Semua kiosk', 'Kiosk miliknya'],
  ['Kiosks', 'Semua kiosk', 'Kiosk miliknya'],
  ['Frame template', 'Semua frame', 'Frame miliknya'],
  ['Filter foto', 'Kelola', 'Lihat saja'],
  ['Analytics', 'Semua kiosk', 'Tidak ada'],
  ['Users', 'Kelola', 'Tidak ada'],
  ['Settings', 'Semua kiosk', 'Kiosk dan pembayaran miliknya'],
];

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 !m-0 z-50 bg-navy/65 flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-card p-6 shadow-soft">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        {children}
      </div>
    </div>
  );
};

const PasswordField: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => (
  <div>
    <div className="flex items-end justify-between">
      <label htmlFor="sandi-akun" className="text-sm text-muted">Kata sandi</label>
      <button type="button" onClick={() => onChange(generateSecurePassword(14))} className="text-sm font-semibold text-primary hover:underline cursor-pointer">Buat otomatis</button>
    </div>
    {/* Terlihat agar bisa dicatat dan diberikan ke pemilik akun; tidak bisa dilihat lagi setelah disimpan. */}
    <input id="sandi-akun" type="text" autoComplete="off" spellCheck={false} required value={value} onChange={e => onChange(e.target.value)} placeholder={`Minimal ${MIN_PASSWORD} karakter`} className={cn(fieldClass, 'font-mono')} />
    <p className="mt-1.5 text-xs text-muted">Catat sekarang. Setelah disimpan, kata sandi tidak bisa dilihat lagi.</p>
  </div>
);

const AccountDialog: React.FC<{ account: Account | null; accounts: Account[]; isSelf: boolean; onClose: () => void; onSaved: () => void }> = ({ account, accounts, isSelf, onClose, onSaved }) => {
  const { kiosks } = useKiosks();
  const [form, setForm] = useState<AccountForm>({
    name: account?.name ?? '', email: account?.email ?? '', role: account?.role ?? 'Admin Mitra',
    partner: account?.partner ?? '', kioskIds: account?.kioskIds ?? [],
  });
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (part: Partial<AccountForm>) => setForm(current => ({ ...current, ...part }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = account ? '' : passwordError(password);
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      if (account) await updateAccount(account.id, form);
      else await createPartner(form, password);
      toast.success(account ? 'Perubahan disimpan.' : `Akun ${form.name.trim()} dibuat.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(accountErrorMessage(err));
      onSaved();
      setSaving(false);
    }
  };

  return (
    <Modal title={account ? 'Ubah akun' : 'Tambah Admin Mitra'} onClose={onClose}>
      <form onSubmit={save} className="mt-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm text-muted">Nama<input autoFocus required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} className={fieldClass} /></label>
          <label className="text-sm text-muted">Email<input type="email" required maxLength={150} value={form.email} onChange={e => set({ email: e.target.value })} className={fieldClass} /></label>
          <label className="text-sm text-muted">Nama usaha<input required={form.role !== 'Super Admin'} maxLength={100} value={form.partner} onChange={e => set({ partner: e.target.value })} placeholder="Contoh: Kafe Senja" className={fieldClass} /></label>
          {account && (
            <label className="text-sm text-muted">Peran
              <select value={form.role} disabled={isSelf} onChange={e => set({ role: e.target.value as AccountRole })} className={cn(fieldClass, 'cursor-pointer')}>
                <option>Admin Mitra</option>
                <option>Super Admin</option>
                {account.role === 'Klien' && <option>Klien</option>}
              </select>
            </label>
          )}
        </div>
        {!account && <PasswordField value={password} onChange={setPassword} />}
        {form.role !== 'Super Admin' && (
          <fieldset>
            <legend className="text-sm text-muted">Kiosk miliknya</legend>
            {kiosks.length === 0 ? <p className="mt-2 text-sm text-foreground">Belum ada kiosk terdaftar.</p> : (
              <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-line divide-y divide-line">
                {kiosks.map(kiosk => {
                  const owner = accounts.find(item => item.id !== account?.id && item.kioskIds.includes(kiosk.id));
                  return (
                    <label key={kiosk.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm text-foreground hover:bg-baby/50 cursor-pointer">
                      <input type="checkbox" checked={form.kioskIds.includes(kiosk.id)} onChange={e => set({ kioskIds: e.target.checked ? [...form.kioskIds, kiosk.id] : form.kioskIds.filter(id => id !== kiosk.id) })} className="accent-primary w-4 h-4" />
                      <span className="flex-1">{kiosk.name}</span>
                      {owner && <span className="text-xs text-muted">Milik {owner.name}</span>}
                    </label>
                  );
                })}
              </div>
            )}
            <p className="mt-1.5 text-xs text-muted">Kiosk memakai QRIS dan frame pemiliknya. Kiosk yang dilepas menjadi milik Anda.</p>
          </fieldset>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={saving} className={quietButton}>Batal</button>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  );
};

const PasswordDialog: React.FC<{ account: Account; onClose: () => void }> = ({ account, onClose }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordError(password);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await resetAccountPassword(account.id, password);
      toast.success(`Kata sandi ${account.name} diganti.`);
      onClose();
    } catch (err) {
      setError(accountErrorMessage(err));
      setSaving(false);
    }
  };
  return (
    <Modal title={`Kata sandi baru untuk ${account.name}`} onClose={onClose}>
      <form onSubmit={save} className="mt-5 space-y-4">
        <PasswordField value={password} onChange={setPassword} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={saving} className={quietButton}>Batal</button>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Menyimpan…' : 'Ganti kata sandi'}</button>
        </div>
      </form>
    </Modal>
  );
};

export const UserDirectory: React.FC = () => {
  const { user } = useAuth();
  const { kiosks } = useKiosks();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [resetting, setResetting] = useState<Account | null>(null);
  const [confirming, setConfirming] = useState<{ account: Account; action: 'delete' | 'disable' } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setAccounts(await fetchAccounts());
      setError('');
    } catch (err) {
      setError(accountErrorMessage(err));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (err) {
      toast.error(accountErrorMessage(err));
    }
    await load();
    setBusy(false);
  };

  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (accounts ?? []).filter(item =>
      (!text || `${item.name} ${item.email} ${item.partner}`.toLowerCase().includes(text))
      && (!role || item.role === role) && (!status || item.active === (status === 'active')));
  }, [accounts, search, role, status]);
  const kioskNames = (item: Account) => item.kioskIds.map(id => kiosks.find(kiosk => kiosk.id === id)?.name ?? id).join(', ');
  const closeDialog = useCallback(() => setEditing(null), []);
  const closeReset = useCallback(() => setResetting(null), []);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight text-foreground">Users</h1>
          <p className="text-muted mt-1 font-medium">Akun pengelola dan kiosk yang mereka pegang.</p>
        </div>
        <button onClick={() => setEditing('new')} disabled={!accounts} className={primaryButton}><Plus className="w-4 h-4" /> Tambah Admin Mitra</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">Data akun gagal dimuat. {error} <button onClick={load} className="underline cursor-pointer">Coba lagi</button></p>}
      {!accounts ? !error && <Loader2 className="w-8 h-8 my-16 mx-auto text-primary animate-spin" /> : (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-64">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input value={search} onChange={e => setSearch(e.target.value)} aria-label="Cari akun" placeholder="Cari nama, email, atau usaha" className={cn(fieldClass, 'mt-0 pl-10')} />
            </div>
            <select value={role} onChange={e => setRole(e.target.value)} aria-label="Saring peran" className={cn(fieldClass, 'mt-0 w-auto cursor-pointer')}>
              <option value="">Semua peran</option><option>Super Admin</option><option>Admin Mitra</option><option>Klien</option>
            </select>
            <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Saring status" className={cn(fieldClass, 'mt-0 w-auto cursor-pointer')}>
              <option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option>
            </select>
          </div>

          <div className="rounded-3xl border border-line bg-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted border-b border-line">
                <tr>{['Akun', 'Peran', 'Usaha dan kiosk', 'Status', ''].map(h => <th key={h} className="px-5 py-3.5 font-medium whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.length === 0 && <tr><td colSpan={5} className="px-5 py-12 text-center text-muted">Tidak ada akun yang cocok.</td></tr>}
                {visible.map(item => {
                  const isSelf = item.id === Number(user?.id);
                  return (
                    <tr key={item.id}>
                      <td className="px-5 py-3.5"><p className="font-semibold text-foreground">{item.name}{isSelf && <span className="text-muted font-normal"> (Anda)</span>}</p><p className="text-muted">{item.email}</p></td>
                      <td className="px-5 py-3.5"><span className={cn('px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap', ROLE_TONE[item.role])}>{item.role}</span></td>
                      <td className="px-5 py-3.5"><p className="text-foreground">{item.partner || '–'}</p><p className="text-muted">{item.role === 'Super Admin' ? 'Semua kiosk' : kioskNames(item) || 'Belum ada kiosk'}</p></td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button" role="switch" aria-checked={item.active} aria-label={`Akun ${item.name} aktif`} title={isSelf ? 'Akun sendiri tidak bisa dinonaktifkan' : item.active ? 'Aktif' : 'Nonaktif'}
                          disabled={busy || isSelf}
                          onClick={() => (item.active ? setConfirming({ account: item, action: 'disable' }) : run(() => setAccountActive(item.id, true), `Akun ${item.name} diaktifkan.`))}
                          className={cn('w-9 h-5 rounded-full p-0.5 flex transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', item.active ? 'bg-primary justify-end' : 'bg-baby/60 justify-start')}
                        ><span className={cn('w-4 h-4 rounded-full', item.active ? 'bg-ink' : 'bg-white')} /></button>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => setEditing(item)} aria-label={`Ubah ${item.name}`} title="Ubah" className={iconButton}><Pencil className="w-4 h-4" /></button>
                          <button onClick={() => setResetting(item)} disabled={isSelf} aria-label={`Ganti kata sandi ${item.name}`} title={isSelf ? 'Ganti kata sandi sendiri di Settings' : 'Ganti kata sandi'} className={iconButton}><KeyRound className="w-4 h-4" /></button>
                          <button onClick={() => setConfirming({ account: item, action: 'delete' })} disabled={busy || isSelf || item.kioskIds.length > 0} aria-label={`Hapus ${item.name}`} title={isSelf ? 'Akun sendiri tidak bisa dihapus' : item.kioskIds.length ? 'Lepaskan kiosknya dulu' : 'Hapus'} className={iconButton}><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <details className="rounded-3xl border border-line bg-card px-5">
            <summary className="py-4 text-sm font-bold text-foreground cursor-pointer">Hak akses tiap peran</summary>
            <table className="w-full text-sm text-left mb-4">
              <thead className="text-muted border-b border-line"><tr>{['Bagian', 'Super Admin', 'Admin Mitra'].map(h => <th key={h} className="py-2.5 pr-4 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {ACCESS.map(([area, owner, partner]) => <tr key={area}><td className="py-2.5 pr-4 text-foreground">{area}</td><td className="py-2.5 pr-4 text-muted">{owner}</td><td className="py-2.5 text-muted">{partner}</td></tr>)}
              </tbody>
            </table>
          </details>
        </>
      )}

      {editing && <AccountDialog account={editing === 'new' ? null : editing} accounts={accounts ?? []} isSelf={editing !== 'new' && editing.id === Number(user?.id)} onClose={closeDialog} onSaved={load} />}
      {resetting && <PasswordDialog account={resetting} onClose={closeReset} />}
      {confirming && (
        <ConfirmDialog
          title={confirming.action === 'delete' ? `Hapus ${confirming.account.name}?` : `Nonaktifkan ${confirming.account.name}?`}
          message={confirming.action === 'delete' ? 'Akun, aset, dan pengaturan pembayarannya ikut terhapus dan tidak bisa dikembalikan.' : 'Pemilik akun langsung tidak bisa masuk. Kiosk-nya tetap berjalan.'}
          confirmLabel={confirming.action === 'delete' ? 'Hapus' : 'Nonaktifkan'}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const { account, action } = confirming;
            setConfirming(null);
            if (action === 'delete') run(() => deleteAccount(account.id), `Akun ${account.name} dihapus.`);
            else run(() => setAccountActive(account.id, false), `Akun ${account.name} dinonaktifkan.`);
          }}
        />
      )}
    </div>
  );
};
