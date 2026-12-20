import api from './api';
import { isTemplateLiveMode } from './templates';
import type { SessionItem } from './sessionService';

export type Period = 'all' | 'today' | 'week' | 'month';

interface GestureStat {
  total: number;
  low: number;
  avg_confidence: number;
}

export interface DeviceAnalytics {
  gestures: {
    total: number;
    /** Gestur dengan keyakinan di bawah 60%. */
    low: number;
    avg_confidence: number | null;
    by_type: ({ gesture_type: string } & GestureStat)[];
    by_kiosk: ({ kiosk_id: string; kiosk_name: string } & GestureStat)[];
    by_hour: ({ hour: number } & GestureStat)[];
  } | null;
  prints: {
    total: number;
    success: number;
    failed: number;
    sheets: number;
    by_kiosk: { kiosk_id: string; kiosk_name: string; total: number; success: number; failed: number; sheets: number }[];
  } | null;
}

/** Awal periode menurut jam setempat; null berarti tanpa batas. */
export function periodStart(period: Period, now = new Date()): Date | null {
  if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  return null;
}

export function isWithinPeriod(timestamp: string | null | undefined, period: Period, now = new Date()): boolean {
  const start = periodStart(period, now);
  if (!start) return true;
  const date = new Date(timestamp || '');
  return !Number.isNaN(date.getTime()) && date >= start;
}

/** Gestur dan cetak hanya ada di backend, jadi di luar mode data asli hasilnya null. */
export async function fetchDeviceAnalytics(period: Period, kioskId = ''): Promise<DeviceAnalytics | null> {
  if (!isTemplateLiveMode()) return null;
  const since = periodStart(period);
  const res = await api.get('/admin/analytics/devices', {
    params: { ...(since && { since: since.toISOString() }), ...(kioskId && { kiosk_id: kioskId }) },
  });
  return res.data?.data ?? null;
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export interface SessionTrends {
  revenueByDay: { name: string; value: number }[];
  templateShare: { name: string; usage: number; percent: number }[];
  paidRevenue: number;
  completed: number;
  total: number;
  photos: number;
}

/**
 * Ringkasan sesi untuk `days` hari terakhir. Pendapatan hanya dari sesi yang
 * pembayarannya sudah terverifikasi; hari tanpa pemasukan tetap muncul sebagai 0.
 */
export function summarizeSessions(sessions: SessionItem[], days: number, now = new Date()): SessionTrends {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  const revenue = new Map<string, number>();
  for (let i = 0; i < days; i += 1) {
    revenue.set(dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)), 0);
  }

  const usage = new Map<string, number>();
  const result = { paidRevenue: 0, completed: 0, total: 0, photos: 0 };
  for (const session of sessions) {
    const date = new Date(session.timestamp);
    if (Number.isNaN(date.getTime()) || date < start) continue;
    result.total += 1;
    result.photos += session.photos.length;
    if (session.status === 'Success') result.completed += 1;
    usage.set(session.template, (usage.get(session.template) || 0) + 1);
    if (session.payment_status === 'paid') {
      const amount = Math.round(session.amount || 0);
      result.paidRevenue += amount;
      const key = dayKey(date);
      revenue.set(key, (revenue.get(key) || 0) + amount);
    }
  }

  return {
    ...result,
    revenueByDay: [...revenue].map(([name, value]) => ({ name, value })),
    templateShare: [...usage]
      .map(([name, count]) => ({ name, usage: count, percent: Math.round((count / result.total) * 100) }))
      .sort((a, b) => b.usage - a.usage),
  };
}

/** Rentang pembanding: sama panjang dan berhenti di jam yang sama, jadi hari yang belum selesai tetap adil. */
export function previousRange(period: Period, now = new Date()): [Date, Date] | null {
  const start = periodStart(period, now);
  if (!start) return null;
  const shift = (date: Date) => {
    const moved = new Date(date);
    if (period !== 'month') {
      moved.setDate(moved.getDate() - (period === 'week' ? 7 : 1));
      return moved;
    }
    const lastDay = new Date(date.getFullYear(), date.getMonth(), 0).getDate();
    moved.setDate(1);
    moved.setMonth(moved.getMonth() - 1);
    moved.setDate(Math.min(date.getDate(), lastDay));
    return moved;
  };
  return [shift(start), shift(now)];
}

export interface OperationsSummary {
  total: number;
  paid: number;
  photographed: number;
  completed: number;
  revenue: number;
  byHour: { name: string; sessions: number; revenue: number }[];
  byDay: { name: string; sessions: number; revenue: number }[];
  byKiosk: { id: string; name: string; sessions: number; completed: number; revenue: number }[];
  byTemplate: { name: string; sessions: number; revenue: number }[];
}

/** Pendapatan hanya dihitung dari sesi yang lolos `isPaid`. Hari tanpa sesi tetap muncul sebagai 0. */
export function summarizeOperations(
  sessions: SessionItem[],
  isPaid: (session: SessionItem) => boolean,
  range?: { start: Date; end: Date }
): OperationsSummary {
  const result: OperationsSummary = {
    total: 0, paid: 0, photographed: 0, completed: 0, revenue: 0,
    byHour: Array.from({ length: 24 }, (_, hour) => ({ name: `${String(hour).padStart(2, '0')}.00`, sessions: 0, revenue: 0 })),
    byDay: [], byKiosk: [], byTemplate: [],
  };
  const days = new Map<string, OperationsSummary['byDay'][number]>();
  if (range) {
    for (let day = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate()); day <= range.end; day.setDate(day.getDate() + 1)) {
      days.set(dayKey(day), { name: dayKey(day), sessions: 0, revenue: 0 });
    }
  }
  const kiosks = new Map<string, OperationsSummary['byKiosk'][number]>();
  const templates = new Map<string, OperationsSummary['byTemplate'][number]>();

  for (const session of sessions) {
    const date = new Date(session.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const revenue = isPaid(session) ? Math.round(session.amount || 0) : 0;
    const completed = session.status === 'Success' ? 1 : 0;
    const key = dayKey(date);
    if (!days.has(key)) days.set(key, { name: key, sessions: 0, revenue: 0 });
    if (!kiosks.has(session.kiosk_id)) kiosks.set(session.kiosk_id, { id: session.kiosk_id, name: session.kiosk_name, sessions: 0, completed: 0, revenue: 0 });
    if (!templates.has(session.template)) templates.set(session.template, { name: session.template, sessions: 0, revenue: 0 });
    for (const row of [result.byHour[date.getHours()], days.get(key)!, kiosks.get(session.kiosk_id)!, templates.get(session.template)!]) {
      row.sessions += 1;
      row.revenue += revenue;
    }
    kiosks.get(session.kiosk_id)!.completed += completed;
    result.total += 1;
    result.completed += completed;
    result.revenue += revenue;
    if (isPaid(session)) result.paid += 1;
    if (session.photos.length > 0) result.photographed += 1;
  }
  result.byDay = [...days.values()].sort((a, b) => a.name.localeCompare(b.name));
  result.byKiosk = [...kiosks.values()].sort((a, b) => b.revenue - a.revenue);
  result.byTemplate = [...templates.values()].sort((a, b) => b.sessions - a.sessions);
  return result;
}
