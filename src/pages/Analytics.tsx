import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { useSession } from '../SessionContext';
import { useKiosk } from '../KioskContext';
import { 
  TransactionItem, 
  FinancialSummary, 
  fetchTransactionsService, 
  calculateFinancialSummary, 
  filterTransactionsByRole, 
  generateTransactionCSV 
} from '../lib/paymentService';
import { DeviceInsights } from '../components/DeviceInsights';
import { isWithinPeriod, periodStart, previousRange, summarizeOperations } from '../lib/analyticsService';
import type { SessionItem } from '../lib/sessionService';
import { isTemplateLiveMode } from '../lib/templates';
import { DataSourceMode, getOperationalDataSourceMode, setDataSourceMode as setConfigMode } from '../lib/dataSourceConfig';

const rupiah = (value: number) => `Rp ${Math.round(value || 0).toLocaleString('id-ID')}`;
const shortRupiah = (value: number) => (value >= 1_000_000 ? `${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : `${Math.round(value / 1000)} rb`);
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const dayLabel = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

const PERIODS = [['today', 'Hari ini'], ['week', '7 hari'], ['month', 'Bulan ini'], ['all', 'Semua']] as const;
const COMPARED_TO = { today: 'kemarin', week: '7 hari sebelumnya', month: 'bulan lalu', all: '' };

const cardClass = 'rounded-3xl border border-line bg-card';
const fieldClass = 'bg-well border border-line rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted';
const axisProps = { stroke: 'var(--color-muted)', fontSize: 12, tickLine: false, axisLine: false } as const;

// Selesai berfoto belum tentu lunas: hanya status bayar eksplisit yang dihitung pendapatan.
const isPaidSession = (s: SessionItem) => {
  const rawPS = (s as any).payment_status ? String((s as any).payment_status).toLowerCase() : undefined;
  return rawPS === 'paid' || rawPS === 'success';
};

const saveCsv = (content: string, name: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

const Panel: React.FC<{ title: string; note?: string; className?: string; children: React.ReactNode }> = ({ title, note, className, children }) => (
  <section className={cn(cardClass, 'p-6', className)}>
    <h3 className="font-bold text-foreground">{title}</h3>
    {note && <p className="text-sm text-muted mt-0.5">{note}</p>}
    <div className="mt-5">{children}</div>
  </section>
);

const ChartTip: React.FC<any> = ({ active, payload, label, format }) => active && payload?.length ? (
  <div className="rounded-xl border border-line bg-well px-3 py-2 text-sm shadow-soft">
    <p className="text-muted">{label}</p>
    <p className="font-bold text-foreground">{format(payload[0].payload)}</p>
  </div>
) : null;

const Delta: React.FC<{ now: number; before: number | null; unit?: '%' | 'poin'; label: string }> = ({ now, before, unit = '%', label }) => {
  if (before === null || (unit === '%' && before === 0)) return <span className="text-muted">{before === null ? 'Sepanjang waktu' : `Belum ada data ${label}`}</span>;
  const change = unit === 'poin' ? now - before : Math.round(((now - before) / before) * 100);
  if (change === 0) return <span className="text-muted">Sama dengan {label}</span>;
  const Icon = change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="text-muted">
      <span className={cn('inline-flex items-center font-semibold', change > 0 ? 'text-emerald-700' : 'text-red-700')}><Icon className="w-4 h-4" />{Math.abs(change)}{unit === '%' ? '%' : ' poin'}</span> dari {label}
    </span>
  );
};

export const Analytics: React.FC = () => {
  const { user, isSuperAdmin } = useAuth();
  const { sessions, loading: sessionLoading, refreshSessions } = useSession();
  const { kiosks } = useKiosk();

  // Active Tab
  const [activeTab, setActiveTab] = useState<'overview' | 'financial'>('overview');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week' | 'month'>('month');

  // Transactions State for Financial Intelligence
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [loadingTx, setLoadingTx] = useState<boolean>(true);
  const [txError, setTxError] = useState<string | null>(null);
  const [isSimulated, setIsSimulated] = useState<boolean>(true);
  const [dataSourceMode, setDataSourceModeState] = useState<DataSourceMode>(getOperationalDataSourceMode());

  // Financial Filters & Pagination
  const [txSearch, setTxSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [kioskFilter, setKioskFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const activeRequestIdRef = useRef<number>(0);

  // Load Transactions with explicit mode
  const loadTransactions = async (modeOverride?: DataSourceMode) => {
    const activeMode = modeOverride || getOperationalDataSourceMode();
    const requestId = ++activeRequestIdRef.current;

    setLoadingTx(true);
    setTxError(null);
    if (modeOverride) {
      setTransactions([]); // Segera bersihkan data lama untuk mencegah kebocoran cache antar mode
    }

    try {
      const data = await fetchTransactionsService({ mode: activeMode });
      if (requestId !== activeRequestIdRef.current) {
        return; // Discard respons jika ada request baru yang lebih mutakhir
      }
      setTransactions(data);
      setIsSimulated(activeMode === 'SAFE_SIMULATION');
    } catch (err: any) {
      if (requestId !== activeRequestIdRef.current) {
        return;
      }
      console.error('[Analytics] Error fetching transactions:', err);
      const status = err?.response?.status || err?.status;
      if (status === 401 || status === 403) {
        setTxError(`Akses ditolak atau sesi login kedaluwarsa (HTTP ${status}). Silakan login kembali.`);
      } else {
        setTxError(err?.message || 'Gagal memuat catatan transaksi dari backend.');
      }
      setTransactions([]);
      setIsSimulated(false);
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setLoadingTx(false);
      }
    }
  };

  const handleModeChange = (newMode: DataSourceMode) => {
    setConfigMode(newMode);
    setDataSourceModeState(newMode);
    loadTransactions(newMode);
  };

  useEffect(() => {
    const onModeChange = (e: any) => {
      const newMode = e.detail as DataSourceMode;
      if (newMode && newMode !== dataSourceMode) {
        setDataSourceModeState(newMode);
        loadTransactions(newMode);
      }
    };
    window.addEventListener('unismiles:datasource-change', onModeChange);
    return () => window.removeEventListener('unismiles:datasource-change', onModeChange);
  }, [dataSourceMode]);

  useEffect(() => {
    loadTransactions();
  }, []);

  const kioskSessions = useMemo(
    () => (kioskFilter === 'all' ? sessions : sessions.filter(s => s.kiosk_id === kioskFilter)),
    [sessions, kioskFilter]
  );
  const summary = useMemo(() => {
    const current = kioskSessions.filter(s => isWithinPeriod(s.timestamp, periodFilter));
    const start = periodStart(periodFilter);
    return summarizeOperations(current, isPaidSession, start ? { start, end: new Date() } : undefined);
  }, [kioskSessions, periodFilter]);
  const previous = useMemo(() => {
    const range = previousRange(periodFilter);
    if (!range) return null;
    const [start, end] = range;
    return summarizeOperations(kioskSessions.filter(s => {
      const date = new Date(s.timestamp);
      return date >= start && date <= end;
    }), isPaidSession);
  }, [kioskSessions, periodFilter]);

  const average = (s: typeof summary) => (s.paid ? Math.round(s.revenue / s.paid) : 0);
  const comparedTo = COMPARED_TO[periodFilter];
  // Satu hari tidak membentuk tren, jadi "Hari ini" digambar per jam.
  const revenueTrend = periodFilter === 'today' ? summary.byHour : summary.byDay.map(day => ({ ...day, name: dayLabel(day.name) }));
  const busiest = summary.byHour.reduce((best, row) => (row.sessions > best.sessions ? row : best), summary.byHour[0]);
  const funnel = [
    { label: 'Sesi dimulai', value: summary.total },
    { label: 'Pembayaran lunas', value: summary.paid },
    { label: 'Sudah berfoto', value: summary.photographed },
    { label: 'Selesai', value: summary.completed },
  ];

  // Financial RBAC & Filtered Transactions
  const rbacTransactions = useMemo(() => {
    return filterTransactionsByRole(transactions, user, kiosks);
  }, [transactions, user, kiosks]);

  const filteredTransactions = useMemo(() => {
    return rbacTransactions.filter(t => {
      if (!isWithinPeriod(t.created_at, periodFilter)) return false;
      const q = txSearch.toLowerCase().trim();
      const matchSearch = !q || 
        t.transaction_code.toLowerCase().includes(q) ||
        t.session_code.toLowerCase().includes(q) ||
        t.kiosk_name.toLowerCase().includes(q) ||
        (t.partner_name && t.partner_name.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchMethod = methodFilter === 'all' || t.payment_method.toLowerCase() === methodFilter.toLowerCase();
      const matchKiosk = kioskFilter === 'all' || t.kiosk_id === kioskFilter;

      return matchSearch && matchStatus && matchMethod && matchKiosk;
    });
  }, [rbacTransactions, periodFilter, txSearch, statusFilter, methodFilter, kioskFilter]);

  // Financial Summary
  const financialSummary: FinancialSummary = useMemo(() => {
    return calculateFinancialSummary(filteredTransactions);
  }, [filteredTransactions]);

  // Transaction Pagination
  const totalPages = Math.ceil(filteredTransactions.length / pageSize) || 1;
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [periodFilter, txSearch, statusFilter, methodFilter, kioskFilter, pageSize]);

  const methods = useMemo(() => [...new Set(rbacTransactions.map(t => t.payment_method))].filter(Boolean).sort(), [rbacTransactions]);

  const refreshAll = () => {
    refreshSessions();
    loadTransactions();
  };

  const exportOverview = () => {
    const rows = summary.byDay.map(day => [day.name, day.sessions, day.revenue].join(','));
    saveCsv(['Tanggal,Sesi,Pendapatan lunas (IDR)', ...rows].join('\r\n'), 'unismiles-ringkasan-harian');
    toast.success(`${rows.length} hari diekspor.`);
  };

  // CSV Export
  const handleExportCSV = () => {
    if (filteredTransactions.length === 0) {
      toast.error('Tidak ada data transaksi untuk diekspor.');
      return;
    }
    saveCsv(generateTransactionCSV(filteredTransactions), 'unismiles-transaksi');
    toast.success(`${filteredTransactions.length} transaksi diekspor.`);
  };

  const renderStatusBadge = (status: string) => {
    const [label, tone, Icon] = ({
      paid: ['Lunas', 'bg-emerald-500/15 text-emerald-700', CheckCircle2],
      success: ['Lunas', 'bg-emerald-500/15 text-emerald-700', CheckCircle2],
      pending: ['Menunggu', 'bg-amber-500/15 text-amber-800', Clock],
      failed: ['Ditolak', 'bg-red-500/15 text-red-700', XCircle],
      expired: ['Kedaluwarsa', 'bg-baby/60 text-foreground', AlertCircle],
    } as Record<string, [string, string, React.ElementType]>)[status] ?? ['Belum diketahui', 'bg-baby/60 text-foreground', AlertCircle];
    return <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap', tone)}><Icon className="w-3.5 h-3.5" /> {label}</span>;
  };

  if (sessionLoading && sessions.length === 0) {
    return (
      <div className="h-full flex items-center justify-center py-24">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl leading-tight text-primary">Analytics</h1>
          <p className="text-muted mt-1 font-medium">Pemakaian kiosk, pendapatan, gestur, dan hasil cetak.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={refreshAll} disabled={loadingTx || sessionLoading} title="Muat ulang" aria-label="Muat ulang" className="p-2.5 rounded-xl border border-line text-muted hover:text-foreground hover:bg-baby/50 cursor-pointer disabled:opacity-50">
            <RefreshCw className={cn('w-5 h-5', (loadingTx || sessionLoading) && 'animate-spin')} />
          </button>
          <button
            onClick={activeTab === 'overview' ? exportOverview : handleExportCSV}
            disabled={activeTab === 'overview' ? summary.total === 0 : filteredTransactions.length === 0}
            className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-2 hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" /> Ekspor CSV
          </button>
        </div>
      </header>

      {!isTemplateLiveMode() && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800">
          <span>{isSimulated ? 'SAFE SIMULATION: menampilkan data contoh, bukan transaksi asli.' : 'Data asli dari backend, hanya baca.'}</span>
          <select value={dataSourceMode} onChange={e => handleModeChange(e.target.value as DataSourceMode)} aria-label="Sumber data" className={cn(fieldClass, 'py-1.5')}>
            <option value="SAFE_SIMULATION">Data contoh</option>
            <option value="AUTHORIZED_READ_ONLY">Backend (hanya baca)</option>
          </select>
        </div>
      )}

      {txError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
          <span>{txError}</span>
          <button onClick={() => loadTransactions()} className="font-semibold hover:underline shrink-0 cursor-pointer">Coba lagi</button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-well p-1" role="tablist">
          {([['overview', 'Operasional'], ['financial', 'Keuangan']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)} className={cn('px-5 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors', activeTab === id ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground')}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={kioskFilter} onChange={e => setKioskFilter(e.target.value)} aria-label="Kiosk" className={cn(fieldClass, 'cursor-pointer')}>
            <option value="all" className="bg-background">Semua kiosk</option>
            {kiosks.map(k => <option key={k.id} value={k.id} className="bg-background">{k.name}</option>)}
          </select>
          <div className="flex rounded-xl bg-well p-1" role="group" aria-label="Periode">
            {PERIODS.map(([id, label]) => (
              <button key={id} aria-pressed={periodFilter === id} onClick={() => setPeriodFilter(id)} className={cn('px-3.5 py-2 rounded-lg text-sm cursor-pointer transition-colors whitespace-nowrap', periodFilter === id ? 'bg-baby/60 text-foreground font-semibold' : 'text-muted hover:text-foreground')}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              { label: 'Sesi foto', value: summary.total.toLocaleString('id-ID'), delta: <Delta now={summary.total} before={previous && previous.total} label={comparedTo} /> },
              { label: 'Pendapatan lunas', value: rupiah(summary.revenue), delta: <Delta now={summary.revenue} before={previous && previous.revenue} label={comparedTo} /> },
              { label: 'Sesi sampai selesai', value: summary.total ? `${percent(summary.completed, summary.total)}%` : '–', delta: <Delta now={percent(summary.completed, summary.total)} before={previous?.total ? percent(previous.completed, previous.total) : previous && 0} unit={previous?.total ? 'poin' : '%'} label={comparedTo} /> },
              { label: 'Rata-rata per sesi lunas', value: rupiah(average(summary)), delta: <Delta now={average(summary)} before={previous && average(previous)} label={comparedTo} /> },
            ].map(item => (
              <div key={item.label} className={cn(cardClass, 'p-5')}>
                <dt className="text-sm text-muted">{item.label}</dt>
                <dd className="text-2xl font-semibold text-foreground mt-1.5">{item.value}</dd>
                <dd className="text-sm mt-1.5">{item.delta}</dd>
              </div>
            ))}
          </dl>

          {summary.total === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-16 px-6 text-center">
              <p className="font-semibold text-foreground">Belum ada sesi pada periode ini</p>
              <p className="text-sm text-muted mt-1">Pilih periode atau kiosk lain.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                <Panel title="Tren pendapatan" note={periodFilter === 'today' ? 'Pembayaran lunas per jam' : 'Pembayaran lunas per hari'} className="xl:col-span-3">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <defs><linearGradient id="isi-pendapatan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--chart-1)" stopOpacity={0.28} /><stop offset="1" stopColor="var(--chart-1)" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="name" {...axisProps} minTickGap={28} />
                        <YAxis {...axisProps} width={52} tickFormatter={shortRupiah} />
                        <Tooltip cursor={{ stroke: 'var(--color-sky)' }} content={<ChartTip format={(row: any) => `${rupiah(row.revenue)}, ${row.sessions} sesi`} />} />
                        <Area type="linear" dataKey="revenue" stroke="var(--chart-1)" strokeWidth={2} fill="url(#isi-pendapatan)" activeDot={{ r: 5, stroke: 'var(--color-card)', strokeWidth: 2 }} isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel title="Perjalanan sesi" note="Di tahap mana pelanggan berhenti" className="xl:col-span-2">
                  <ol className="space-y-5">
                    {funnel.map(step => (
                      <li key={step.label}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="text-foreground">{step.label}</span>
                          <span className="text-muted tabular-nums"><b className="text-foreground">{step.value}</b> ({percent(step.value, summary.total)}%)</span>
                        </div>
                        <div className="h-2.5 mt-2 rounded-full bg-baby/60 overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${percent(step.value, summary.total)}%` }} /></div>
                      </li>
                    ))}
                  </ol>
                </Panel>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <Panel title="Jam ramai" note={`Paling ramai pukul ${busiest.name} dengan ${busiest.sessions} sesi`}>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.byHour} barCategoryGap={2} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="name" {...axisProps} interval={2} />
                        <YAxis {...axisProps} width={28} allowDecimals={false} />
                        <Tooltip cursor={{ fill: 'var(--color-well)' }} content={<ChartTip format={(row: any) => `${row.sessions} sesi`} />} />
                        <Bar dataKey="sessions" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel title="Frame paling disukai">
                  <ul className="space-y-4">
                    {summary.byTemplate.slice(0, 5).map(item => (
                      <li key={item.name}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="text-foreground truncate">{item.name}</span>
                          <span className="text-muted whitespace-nowrap tabular-nums"><b className="text-foreground">{item.sessions}</b> sesi, {rupiah(item.revenue)}</span>
                        </div>
                        <div className="h-2 mt-1.5 rounded-full bg-baby/60 overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${percent(item.sessions, summary.byTemplate[0].sessions)}%` }} /></div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            </>
          )}

          <DeviceInsights period={periodFilter} kioskId={kioskFilter === 'all' ? '' : kioskFilter} />

          {summary.byKiosk.length > 0 && (
            <Panel title="Perbandingan kiosk">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-muted border-b border-line">
                    <tr>{['Kiosk', 'Sesi', 'Selesai', 'Pendapatan lunas'].map((h, i) => <th key={h} className={cn('pb-3 font-medium', i > 0 && 'text-right')}>{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {summary.byKiosk.map(row => (
                      <tr key={row.id} className="tabular-nums">
                        <td className="py-3 font-semibold text-foreground">{row.name}</td>
                        <td className="py-3 text-right text-foreground">{row.sessions}</td>
                        <td className="py-3 text-right text-foreground">{percent(row.completed, row.sessions)}%</td>
                        <td className="py-3 text-right font-semibold text-foreground">{rupiah(row.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* Financial Intelligence */}
      {activeTab === 'financial' && (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              { name: 'Paid Revenue', label: 'Pendapatan lunas', value: financialSummary.paidRevenue, note: `${financialSummary.successfulPayments} transaksi`, tone: 'text-emerald-700' },
              { name: 'Pending Volume', label: 'Menunggu pembayaran', value: financialSummary.pendingVolume, note: `${financialSummary.pendingPayments} transaksi`, tone: 'text-amber-800' },
              { name: 'Failed / Expired', label: 'Ditolak atau kedaluwarsa', value: financialSummary.failedVolume, note: `${financialSummary.failedPayments + financialSummary.expiredPayments} transaksi`, tone: 'text-red-700' },
              { name: 'Gross Sales', label: 'Nilai semua transaksi', value: financialSummary.grossTransactionAmount, note: `${financialSummary.totalTransactions} transaksi${financialSummary.unverifiedPayments ? `, ${financialSummary.unverifiedPayments} belum diketahui` : ''}`, tone: 'text-foreground' },
            ].map(item => (
              <div key={item.name} title={item.name} className={cn(cardClass, 'p-5')}>
                <dt className="text-sm text-muted">{item.label}</dt>
                <dd className={cn('text-2xl font-semibold mt-1.5', item.tone)}>{rupiah(item.value)}</dd>
                <dd className="text-sm text-muted mt-1.5">{item.note}</dd>
              </div>
            ))}
          </dl>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Panel title="Pendapatan Per Kiosk">
              <ul className="space-y-4">
                {Object.values(financialSummary.revenuePerKiosk).sort((a, b) => b.paid_revenue - a.paid_revenue).map((k, _, all) => (
                  <li key={k.kiosk_id}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="text-foreground truncate">{k.kiosk_name}</span>
                      <span className="text-muted whitespace-nowrap"><b className="text-foreground">{rupiah(k.paid_revenue)}</b>, {k.success_rate}% lunas</span>
                    </div>
                    <div className="h-2 mt-1.5 rounded-full bg-baby/60 overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${percent(k.paid_revenue, all[0].paid_revenue)}%` }} /></div>
                  </li>
                ))}
              </ul>
              {financialSummary.totalTransactions === 0 && <p className="text-sm text-muted">Belum ada transaksi.</p>}
            </Panel>
            <Panel title="Pendapatan Per Mitra">
              {isSuperAdmin ? (
                <ul className="divide-y divide-line">
                  {Object.values(financialSummary.revenuePerPartner).sort((a, b) => b.paid_revenue - a.paid_revenue).map(p => (
                    <li key={p.partner_id} className="flex justify-between gap-3 py-3 first:pt-0 text-sm">
                      <span className="text-foreground">{p.partner_name} <span className="text-muted">({p.total_transactions} transaksi)</span></span>
                      <b className="text-foreground whitespace-nowrap">{rupiah(p.paid_revenue)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Ringkasan semua mitra hanya bisa dilihat Super Admin.</p>}
            </Panel>
          </div>

          {/* Riwayat Transaksi Finansial */}
          <section className={cn(cardClass, 'p-6 space-y-4')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-foreground">Riwayat transaksi <span className="text-muted font-normal">({filteredTransactions.length})</span></h3>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input value={txSearch} onChange={e => setTxSearch(e.target.value)} placeholder="Cari transaksi, sesi, kiosk" aria-label="Cari transaksi" className={cn(fieldClass, 'pl-10 w-64')} />
                </div>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} aria-label="Status pembayaran" className={fieldClass}>
                  {[['all', 'Semua status'], ['paid', 'Lunas'], ['pending', 'Menunggu'], ['failed', 'Ditolak'], ['expired', 'Kedaluwarsa'], ['unknown', 'Belum diketahui']].map(([value, label]) => <option key={value} value={value} className="bg-background">{label}</option>)}
                </select>
                {methods.length > 1 && (
                  <select value={methodFilter} onChange={e => setMethodFilter(e.target.value)} aria-label="Metode bayar" className={fieldClass}>
                    <option value="all" className="bg-background">Semua metode</option>
                    {methods.map(method => <option key={method} value={method} className="bg-background">{method.toUpperCase()}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-muted border-b border-line">
                  <tr>{['Transaksi', 'Waktu', 'Kiosk', 'Metode', 'Nominal', 'Status'].map(h => <th key={h} className="py-3 pr-4 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {paginatedTransactions.map(tx => (
                    <tr key={tx.id} onClick={() => setSelectedTx(tx)} className="hover:bg-baby/50 cursor-pointer">
                      <td className="py-3 pr-4">
                        <button onClick={e => { e.stopPropagation(); setSelectedTx(tx); }} className="font-mono font-semibold text-foreground hover:text-primary cursor-pointer">{tx.transaction_code}</button>
                        {tx.is_simulated_reference && <span className="text-xs text-amber-800 block">Referensi Simulasi</span>}
                      </td>
                      <td className="py-3 pr-4 text-muted whitespace-nowrap">{new Date(tx.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td className="py-3 pr-4 text-foreground">{tx.kiosk_name}</td>
                      <td className="py-3 pr-4 text-muted">{tx.payment_method}</td>
                      <td className="py-3 pr-4 font-semibold text-foreground whitespace-nowrap tabular-nums">{rupiah(tx.amount)}</td>
                      <td className="py-3 pr-4">{renderStatusBadge(tx.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paginatedTransactions.length === 0 && <p className="py-10 text-center text-sm text-muted">{loadingTx ? 'Memuat transaksi…' : 'Tidak ada transaksi yang cocok.'}</p>}
            </div>
            {filteredTransactions.length > 10 && (
              <div className="flex items-center justify-between text-sm text-muted">
                <label className="flex items-center gap-2">Tampilkan
                  <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))} className={cn(fieldClass, 'py-1.5')}>{[10, 25, 50].map(n => <option key={n} value={n} className="bg-background">{n}</option>)}</select>
                </label>
                <div className="flex items-center gap-2">
                  <button onClick={() => setCurrentPage(p => p - 1)} disabled={currentPage === 1} aria-label="Halaman sebelumnya" className="p-2 rounded-lg hover:bg-baby/50 disabled:opacity-30 cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
                  <span className="tabular-nums">{currentPage} / {totalPages}</span>
                  <button onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage === totalPages} aria-label="Halaman berikutnya" className="p-2 rounded-lg hover:bg-baby/50 disabled:opacity-30 cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
                </div>
              </div>
            )}
          </section>

          {/* Gateway Settlement Status & Refund & Chargeback Volume: UNSUPPORTED, N/A (Belum Didukung) */}
          <p className="text-sm text-muted">Pencairan dana ke bank dan pengembalian uang belum tercatat di sistem, jadi tidak ikut dihitung di sini.</p>
        </div>
      )}

      {selectedTx && (
        <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-4 bg-navy/65 backdrop-blur-sm" onClick={() => setSelectedTx(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Detail transaksi ${selectedTx.transaction_code}`} onClick={e => e.stopPropagation()} className="relative w-full max-w-lg rounded-2xl border border-line bg-card p-6 shadow-soft">
            <button onClick={() => setSelectedTx(null)} autoFocus aria-label="Tutup" className="absolute top-5 right-5 p-2 rounded-lg text-muted hover:bg-baby/50 hover:text-foreground cursor-pointer"><X className="w-5 h-5" /></button>
            <h2 className="pr-12 font-mono text-xl font-bold text-foreground break-all">{selectedTx.transaction_code}</h2>
            {selectedTx.is_simulated_reference && <p className="text-sm text-amber-800">Referensi Simulasi</p>}
            <dl className="mt-4 divide-y divide-line text-sm">
              {([
                ['Status', renderStatusBadge(selectedTx.status)],
                ['Nominal', rupiah(selectedTx.amount)],
                ['Metode', selectedTx.payment_method.toUpperCase()],
                ['Aplikasi bayar', selectedTx.provider_detected || '–'],
                ['Waktu', new Date(selectedTx.created_at).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })],
                ['Sesi', selectedTx.session_code],
                ['Kiosk', selectedTx.kiosk_name],
                ...(selectedTx.failure_reason_code ? [['Alasan gagal', selectedTx.failure_reason_code]] : []),
              ] as [string, React.ReactNode][]).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2.5"><dt className="text-muted">{label}</dt><dd className="font-medium text-foreground text-right break-all">{value}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
