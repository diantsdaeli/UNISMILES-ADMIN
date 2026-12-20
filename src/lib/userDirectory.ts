/** Akun asli dari backend. Semua alamat di sini khusus Super Admin. */
import api from './api';
import { assertTemplateMutationAllowed } from './templates';

export type AccountRole = 'Super Admin' | 'Admin Mitra' | 'Klien';

export interface Account {
  id: number;
  name: string;
  email: string;
  role: AccountRole;
  partner: string;
  active: boolean;
  /** ID kiosk yang dimiliki akun ini. */
  kioskIds: string[];
  createdAt: string;
}

export interface AccountForm {
  name: string;
  email: string;
  role: AccountRole;
  partner: string;
  kioskIds: string[];
}

export const MIN_PASSWORD = 10;

export function passwordError(password: string): string {
  if (password.length < MIN_PASSWORD) return `Kata sandi minimal ${MIN_PASSWORD} karakter.`;
  // bcrypt di backend hanya membaca 72 byte pertama.
  return new TextEncoder().encode(password).length > 72 ? 'Kata sandi terlalu panjang.' : '';
}

const toAccount = (raw: any): Account => ({
  id: Number(raw.id),
  name: raw.full_name ?? raw.name ?? '',
  email: raw.email ?? '',
  role: raw.role,
  partner: raw.partner_name ?? '',
  active: String(raw.status).toLowerCase() === 'active',
  kioskIds: raw.assignedKiosks ?? [],
  createdAt: raw.created_at ?? '',
});

const send = async (method: 'post' | 'put' | 'delete', path: string, data?: unknown) => {
  assertTemplateMutationAllowed(api.defaults.baseURL || '');
  return (await api.request({ method, url: path, data })).data;
};

export async function fetchAccounts(): Promise<Account[]> {
  const accounts: Account[] = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const { data } = await api.get('/users', { params: { page, limit: 100 } });
    accounts.push(...data.data.map(toAccount));
    pages = data.pagination?.totalPages ?? 1;
  }
  return accounts;
}

export const updateAccount = async (id: number, form: AccountForm): Promise<void> => {
  await send('put', `/users/${id}`, {
    full_name: form.name.trim(),
    email: form.email.trim(),
    role: form.role,
    partner_name: form.partner.trim(),
    // Super Admin melihat semua kiosk, jadi kepemilikannya tidak diubah dari sini.
    ...(form.role === 'Super Admin' ? {} : { kiosk_ids: form.kioskIds }),
  });
};

/** Backend hanya bisa membuat Admin Mitra; peran lain diatur lewat ubah akun. */
export async function createPartner(form: AccountForm, password: string): Promise<void> {
  const { data } = await send('post', '/admin/admin-mitra', {
    full_name: form.name.trim(), email: form.email.trim(), partner_name: form.partner.trim(), password,
  });
  if (!form.kioskIds.length) return;
  try {
    await send('put', `/users/${data.id}`, { kiosk_ids: form.kioskIds });
  } catch {
    throw new Error('Akun sudah dibuat, tetapi kiosk-nya gagal dipindahkan. Buka akun itu dan pilih kiosk lagi.');
  }
}

export const setAccountActive = (id: number, active: boolean) => send('put', `/users/${id}`, { status: active ? 'Active' : 'Inactive' });
export const resetAccountPassword = (id: number, password: string) => send('put', `/users/${id}/password`, { new_password: password });
export const deleteAccount = (id: number) => send('delete', `/users/${id}`);

const MESSAGES: Record<string, string> = {
  'Email is already in use by another user.': 'Email sudah dipakai akun lain.',
  'You cannot demote or deactivate your own account.': 'Peran dan status akun Anda sendiri tidak bisa diubah.',
  'User still owns kiosks. Reassign the kiosks or deactivate the user instead.': 'Akun ini masih memiliki kiosk. Lepaskan kiosknya dulu, atau nonaktifkan akunnya.',
};
export function accountErrorMessage(error: any): string {
  const message = error?.response?.data?.message || error?.message || '';
  return MESSAGES[message] ?? (message || 'Backend tidak dapat dihubungi.');
}
