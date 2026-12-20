import api from './api';
import { assertTemplateMutationAllowed } from './templates';
import { DEFAULT_FILTERS, getFilterDescription, isOriginalFilter, type PhotoFilter } from './photoFilterPresets';

export type FilterInput = Pick<PhotoFilter, 'name' | 'cssFilter' | 'enabled'>;

interface BackendFilter {
  id: number;
  name: string;
  css_filter: string | null;
  is_active: number | boolean;
}

const fromBackend = (raw: BackendFilter): PhotoFilter => ({
  id: String(raw.id),
  name: raw.name,
  description: getFilterDescription(raw.name),
  cssFilter: raw.css_filter || 'none',
  enabled: Boolean(raw.is_active),
  isDefault: isOriginalFilter(raw.name),
});

const toBackend = ({ name, cssFilter, enabled }: FilterInput) => ({
  name: name.trim(),
  css_filter: cssFilter.trim(),
  type: 'color',
  is_active: enabled ? 1 : 0,
});

const guard = () => assertTemplateMutationAllowed(api.defaults.baseURL || '');

export async function fetchFilters(): Promise<PhotoFilter[]> {
  const response = await api.get('/filters');
  return (response.data?.data ?? []).map(fromBackend);
}

export async function createFilter(input: FilterInput): Promise<PhotoFilter> {
  guard();
  const response = await api.post('/filters', toBackend(input));
  return fromBackend(response.data.data);
}

export async function updateFilter(id: string, input: FilterInput): Promise<PhotoFilter> {
  guard();
  const response = await api.put(`/filters/${id}`, toBackend(input));
  return fromBackend(response.data.data);
}

export async function deleteFilter(id: string): Promise<void> {
  guard();
  await api.delete(`/filters/${id}`);
}

/**
 * Mengganti semua filter di server dengan koleksi photobooth. Yang baru dibuat lebih
 * dulu, sehingga kiosk tidak pernah kehabisan filter bila prosesnya gagal di tengah.
 */
export async function installFilterCollection(current: PhotoFilter[]): Promise<PhotoFilter[]> {
  const created: PhotoFilter[] = [];
  try {
    for (const preset of DEFAULT_FILTERS) created.push(await createFilter(preset));
  } catch (error) {
    await Promise.allSettled(created.map(filter => deleteFilter(filter.id)));
    throw error;
  }
  for (const old of current) await deleteFilter(old.id);
  return created;
}
