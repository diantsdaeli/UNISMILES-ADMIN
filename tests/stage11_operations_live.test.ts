/**
 * Data asli untuk Sessions, Kiosks, Analytics, dan Dashboard: angka tidak boleh
 * dikarang, dan di luar mode lokal semua perubahan tetap terkunci.
 */
import assert from 'node:assert/strict';

(globalThis as any).window = { location: { origin: 'http://localhost:3000', pathname: '/', hostname: 'localhost' } };
(globalThis as any).localStorage = (globalThis as any).sessionStorage = {
  getItem: () => null, setItem: () => {}, removeItem: () => {},
};

const { isWithinPeriod, summarizeSessions, summarizeOperations, previousRange } = await import('../src/lib/analyticsService');
const { enrichDashboardWithLiveData, normalizeBackendDashboardResponse } = await import('../src/lib/dashboardService');
const { getOperationalDataSourceMode } = await import('../src/lib/dataSourceConfig');
const { deserializeKioskResponse, createKioskLive, deleteKioskLive } = await import('../src/lib/kioskService');
const { normalizePaymentStatus, overridePaymentAttempt } = await import('../src/lib/paymentService');

const { askAgent, decideRecommendation, describePaperForecast, fetchAgentOverview } = await import('../src/lib/agentService');

const now = new Date(2026, 6, 20, 15, 0);
const session = (day: number, extra: Record<string, unknown>) => ({
  id: `#${day}`, rawId: String(day), timestamp: new Date(2026, 6, day, 9).toISOString(), template: 'Skena',
  kiosk_id: 'K1', kiosk_name: 'K1', photos: ['a', 'b'], detailedPhotos: [], amount: 35000, status: 'Success', ...extra,
}) as any;
const sessions = [
  session(20, { payment_status: 'paid' }),
  session(19, { payment_status: 'pending', template: 'Korea' }),
  session(18, { payment_status: 'paid', status: 'Pending' }),
  session(1, { payment_status: 'paid' }),
];

// Periode memakai jam setempat
assert.equal(isWithinPeriod(sessions[0].timestamp, 'today', now), true);
assert.equal(isWithinPeriod(sessions[1].timestamp, 'today', now), false);
assert.equal(isWithinPeriod(sessions[3].timestamp, 'month', now), true);
assert.equal(isWithinPeriod('bukan tanggal', 'month', now), false);

// Hanya pembayaran lunas yang dihitung, hari kosong tetap 0, urut menaik
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}`;
assert.deepEqual(previousRange('month', new Date(2026, 2, 31, 9))!.map(key), ['2026-2-1 0', '2026-2-28 9']);
assert.deepEqual(previousRange('month', new Date(2026, 0, 15, 9))!.map(key), ['2025-12-1 0', '2025-12-15 9']);
assert.deepEqual(previousRange('week', new Date(2026, 2, 3, 9))!.map(key), ['2026-2-18 0', '2026-2-24 9']);
assert.equal(previousRange('all'), null);
const ops = summarizeOperations(sessions, s => s.payment_status === 'paid');
assert.equal(ops.total, sessions.length);
assert.equal(ops.revenue, sessions.filter(s => s.payment_status === 'paid').reduce((sum, s) => sum + Math.round(s.amount), 0));
assert.equal(ops.byDay.reduce((sum, d) => sum + d.sessions, 0), ops.total);
assert.equal(summarizeOperations([], () => true, { start: new Date(2026, 0, 30), end: new Date(2026, 1, 2, 5) }).byDay.length, 4);

const week = summarizeSessions(sessions, 7, now);
assert.equal(week.total, 3);
assert.equal(week.paidRevenue, 70000);
assert.equal(week.completed, 2);
assert.equal(week.photos, 6);
assert.equal(week.revenueByDay.length, 7);
assert.deepEqual(week.revenueByDay.slice(-3).map(d => d.value), [35000, 0, 35000]);
assert.deepEqual(week.templateShare[0], { name: 'Skena', usage: 2, percent: 67 });
assert.deepEqual(summarizeSessions([], 7, now).templateShare, []);

// Dashboard asli: jumlah foto dan kiosk dari sumbernya, bukan perkiraan
const base = normalizeBackendDashboardResponse({ total_sessions: 99, total_revenue: 1 } as any);
const dashboard = enrichDashboardWithLiveData(base, [], [
  { id: 'K1', name: 'A', status: 'online' }, { id: 'K2', name: 'B', status: 'unknown' },
] as any, '7');
assert.deepEqual(dashboard.stats.activeKiosks, { online: 1, idle: 0, offline: 1, total: 2 });
assert.equal(dashboard.stats.photosPrinted.value, 0);
assert.equal(dashboard.topTemplate, null);

// Kiosk yang belum pernah melapor tidak boleh tampak sehat atau online
const silent = deserializeKioskResponse({
  id: 'K1', name: 'A', is_active: true, updated_at: new Date().toISOString(), reportedHealth: null,
  health: { printerInk: 100, storage: 0, camera: 'GOOD' },
} as any);
assert.notEqual(silent.status, 'online');
assert.ok(silent.health?.printerInk == null);

assert.equal(normalizePaymentStatus('verified'), 'paid');
assert.equal(normalizePaymentStatus('rejected'), 'failed');

// Tanpa izin mode lokal: data contoh, dan semua perubahan ditolak
assert.equal(getOperationalDataSourceMode(), 'SAFE_SIMULATION');
assert.equal(await fetchAgentOverview(), null);
await assert.rejects(decideRecommendation(1, 'approve'));
await assert.rejects(askAgent('tes'));
assert.equal(describePaperForecast(null), null);
assert.equal(describePaperForecast(0), 'Kertas diperkirakan habis hari ini');
assert.equal(describePaperForecast(45), 'Kertas cukup lebih dari 30 hari');
await assert.rejects(createKioskLive({ name: 'X', location: 'Y' } as any));
await assert.rejects(deleteKioskLive('K1'));
const { createPartner, deleteAccount, passwordError, resetAccountPassword } = await import('../src/lib/userDirectory');
await assert.rejects(createPartner({ name: 'A', email: 'a@example.test', role: 'Admin Mitra', partner: 'B', kioskIds: [] }, 'sandi-uji-panjang'));
await assert.rejects(resetAccountPassword(1, 'sandi-uji-panjang'));
await assert.rejects(deleteAccount(1));
assert.match(passwordError('123456789'), /minimal/);
assert.match(passwordError('é'.repeat(37)), /terlalu panjang/);
assert.equal(passwordError('sandi-uji-panjang'), '');
await assert.rejects(overridePaymentAttempt('1', 'approve', 'ok'));
await assert.rejects(overridePaymentAttempt('1', 'approve', '  '), /alasan/i);

console.log('[PASS] Data asli operasional dan pengunciannya terverifikasi');
