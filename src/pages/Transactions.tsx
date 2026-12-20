import React, { useState, useEffect, useMemo } from 'react';
import { 
  Receipt, 
  Search, 
  Filter, 
  Download, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  DollarSign, 
  TrendingUp, 
  Store, 
  Users, 
  Eye, 
  X, 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  ShieldAlert, 
  Lock, 
  Info,
  RefreshCw,
  FileSpreadsheet
} from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { useKiosk } from '../KioskContext';
import { 
  TransactionItem, 
  PaymentVerificationAttempt, 
  FinancialSummary, 
  fetchTransactionsService, 
  fetchPaymentVerificationAttempts, 
  calculateFinancialSummary, 
  filterTransactionsByRole, 
  generateTransactionCSV 
} from '../lib/paymentService';

export const Transactions: React.FC = () => {
  const { user, isSuperAdmin } = useAuth();
  const { kiosks } = useKiosk();

  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isSimulated, setIsSimulated] = useState<boolean>(true);

  // Filters & Search
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [kioskFilter, setKioskFilter] = useState<string>('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Selected Transaction for Modal
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [verificationAttempts, setVerificationAttempts] = useState<PaymentVerificationAttempt[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState<boolean>(false);

  // Load Transactions
  const loadTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTransactionsService();
      setTransactions(data);
      const simulated = data.some(t => t.isSimulated);
      setIsSimulated(simulated || data.length === 0);
    } catch (err: any) {
      console.error('[Transactions] Error fetching transactions:', err);
      const status = err?.response?.status || err?.status;
      if (status === 401 || status === 403) {
        setError(`Akses ditolak (HTTP ${status}). Sesi login Anda telah berakhir.`);
        setTransactions([]);
        setIsSimulated(false);
      } else {
        setError(err?.message || 'Gagal memuat transaksi finansial');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  // When a transaction is selected, load its verification attempts
  useEffect(() => {
    if (selectedTx) {
      setLoadingAttempts(true);
      fetchPaymentVerificationAttempts(selectedTx.session_code || selectedTx.session_id)
        .then(attempts => setVerificationAttempts(attempts))
        .catch(err => {
          console.error('[Transactions] Error loading verification attempts:', err);
          setVerificationAttempts([]);
        })
        .finally(() => setLoadingAttempts(false));
    } else {
      setVerificationAttempts([]);
    }
  }, [selectedTx]);

  // Apply RBAC filtering
  const rbacTransactions = useMemo(() => {
    return filterTransactionsByRole(transactions, user);
  }, [transactions, user]);

  // Apply Search & User Filters
  const filteredTransactions = useMemo(() => {
    return rbacTransactions.filter(t => {
      // Search
      const q = search.toLowerCase().trim();
      const matchSearch = !q || 
        t.transaction_code.toLowerCase().includes(q) ||
        t.session_code.toLowerCase().includes(q) ||
        t.kiosk_name.toLowerCase().includes(q) ||
        (t.partner_name && t.partner_name.toLowerCase().includes(q));

      // Status
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;

      // Method
      const matchMethod = methodFilter === 'all' || t.payment_method.toLowerCase() === methodFilter.toLowerCase();

      // Kiosk
      const matchKiosk = kioskFilter === 'all' || t.kiosk_id === kioskFilter;

      return matchSearch && matchStatus && matchMethod && matchKiosk;
    });
  }, [rbacTransactions, search, statusFilter, methodFilter, kioskFilter]);

  // Calculate Financial Summary based on filtered results
  const summary: FinancialSummary = useMemo(() => {
    return calculateFinancialSummary(filteredTransactions);
  }, [filteredTransactions]);

  // Pagination Slice
  const totalPages = Math.ceil(filteredTransactions.length / pageSize) || 1;
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage, pageSize]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, methodFilter, kioskFilter, pageSize]);

  // Export CSV handler
  const handleExportCSV = () => {
    if (filteredTransactions.length === 0) {
      toast.error('Tidak ada data transaksi untuk diekspor.');
      return;
    }

    try {
      const csv = generateTransactionCSV(filteredTransactions);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `unismiles_transactions_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Berhasil mengekspor ${filteredTransactions.length} transaksi ke CSV.`);
    } catch (err: any) {
      console.error('Export CSV error:', err);
      toast.error('Gagal mengekspor transaksi ke CSV.');
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
      case 'success':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" /> Paid
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20">
            <XCircle className="w-3 h-3" /> Failed
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-500/10 text-slate-400 border border-slate-500/20">
            <AlertCircle className="w-3 h-3" /> Expired
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/5 text-muted border border-white/10">
            {status}
          </span>
        );
    }
  };

  if (loading && transactions.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center space-y-4 py-24">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-black uppercase tracking-widest text-primary/70">Memuat Transaksi Finansial...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* Simulation Banner */}
      {isSimulated && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-black text-amber-300 uppercase tracking-wider">
                Simulasi Kontrak Finansial Aktif (Modul 6 Safe Engine)
              </p>
              <p className="text-[11px] text-amber-200/80 font-medium">
                Sistem beroperasi dalam mode aman: transaksi mutasi (capture/refund) diblokir fail-closed. Nilai nominal hanya mencatat transaksi terverifikasi.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 tracking-widest border border-amber-500/30 whitespace-nowrap">
            CONTRACT MOCK
          </span>
        </div>
      )}

      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/5 pb-6">
        <div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase leading-[0.8] mb-2 text-foreground">
            Financial Transactions
          </h1>
          <p className="text-muted text-[10px] font-black uppercase tracking-[0.3em] opacity-60">
            Payment Verification & Revenue Reconciliation Intelligence
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadTransactions}
            className="px-4 py-2.5 glass-panel rounded-xl hover:bg-white/5 transition-all text-xs font-bold text-foreground flex items-center gap-2 cursor-pointer"
            title="Muat Ulang Transaksi"
          >
            <RefreshCw className="w-4 h-4 text-primary" /> Refresh
          </button>
          <button
            onClick={handleExportCSV}
            className="px-5 py-2.5 bg-primary text-[#10172A] rounded-xl hover:opacity-90 transition-all text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-[0_0_15px_rgba(255,184,0,0.3)] cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </header>

      {/* Error Message */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Financial Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Paid Revenue */}
        <div className="bg-[#1E293B] border border-white/5 p-6 rounded-3xl relative overflow-hidden shadow-xl group hover:border-emerald-500/30 transition-all">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-emerald-500/10 rounded-2xl text-emerald-400">
              <DollarSign className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Verified Paid
            </span>
          </div>
          <div className="mt-4">
            <h3 className="text-muted text-[10px] font-black uppercase tracking-widest">Paid Revenue</h3>
            <p className="text-2xl md:text-3xl font-black mt-1 text-emerald-400">
              Rp {summary.paidRevenue.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] text-muted font-bold mt-1">
              {summary.successfulPayments} transaksi sukses
            </p>
          </div>
        </div>

        {/* Gross Transaction Amount */}
        <div className="bg-[#1E293B] border border-white/5 p-6 rounded-3xl relative overflow-hidden shadow-xl group hover:border-primary/30 transition-all">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-white/5 rounded-2xl text-primary">
              <TrendingUp className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white/5 text-muted border border-white/10">
              Gross Volume
            </span>
          </div>
          <div className="mt-4">
            <h3 className="text-muted text-[10px] font-black uppercase tracking-widest">Gross Sales</h3>
            <p className="text-2xl md:text-3xl font-black mt-1 text-foreground">
              Rp {summary.grossTransactionAmount.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] text-muted font-bold mt-1">
              Total {summary.totalTransactions} rekaman transaksi
            </p>
          </div>
        </div>

        {/* Pending Volume */}
        <div className="bg-[#1E293B] border border-white/5 p-6 rounded-3xl relative overflow-hidden shadow-xl group hover:border-amber-500/30 transition-all">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-amber-500/10 rounded-2xl text-amber-400">
              <Clock className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              Pending
            </span>
          </div>
          <div className="mt-4">
            <h3 className="text-muted text-[10px] font-black uppercase tracking-widest">Pending Volume</h3>
            <p className="text-2xl md:text-3xl font-black mt-1 text-amber-400">
              Rp {summary.pendingVolume.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] text-muted font-bold mt-1">
              {summary.pendingPayments} menunggu bukti pembayaran
            </p>
          </div>
        </div>

        {/* Failed & Expired */}
        <div className="bg-[#1E293B] border border-white/5 p-6 rounded-3xl relative overflow-hidden shadow-xl group hover:border-red-500/30 transition-all">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-red-500/10 rounded-2xl text-red-400">
              <XCircle className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">
              Unsettled
            </span>
          </div>
          <div className="mt-4">
            <h3 className="text-muted text-[10px] font-black uppercase tracking-widest">Failed / Expired</h3>
            <p className="text-2xl md:text-3xl font-black mt-1 text-red-400">
              Rp {summary.failedVolume.toLocaleString('id-ID')}
            </p>
            <p className="text-[10px] text-muted font-bold mt-1">
              {summary.failedPayments + summary.expiredPayments} transaksi tidak terselesaikan
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#1E293B] border border-white/5 p-5 rounded-3xl space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari TRX / Sesi / Kiosk..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-black/20 border border-white/5 rounded-xl pl-10 pr-4 py-2.5 text-xs text-foreground placeholder-muted font-bold outline-none focus:border-primary/50 transition-colors"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-black/20 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-foreground font-bold outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="paid">Paid (Sukses)</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
          </div>

          {/* Method Filter */}
          <div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="w-full bg-black/20 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-foreground font-bold outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
            >
              <option value="all">Semua Metode</option>
              <option value="qris">QRIS (Visual/Static)</option>
              <option value="duitku">Duitku PG</option>
              <option value="gopay">GoPay Merchant</option>
              <option value="cash">Tunai / Cash</option>
            </select>
          </div>

          {/* Kiosk Filter */}
          <div>
            <select
              value={kioskFilter}
              onChange={(e) => setKioskFilter(e.target.value)}
              className="w-full bg-black/20 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-foreground font-bold outline-none focus:border-primary/50 transition-colors appearance-none cursor-pointer"
            >
              <option value="all">Semua Kiosk</option>
              {kiosks.map(k => (
                <option key={k.id} value={k.id}>{k.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content: Transaction Table & Kiosk Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Transaction Table (2 Columns on Large Screens) */}
        <div className="lg:col-span-2 bg-[#1E293B] border border-white/5 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/5">
            <h3 className="text-base font-black uppercase tracking-tight text-foreground flex items-center gap-2">
              <Receipt className="w-4 h-4 text-primary" /> Daftar Riwayat Transaksi
            </h3>
            <span className="text-xs text-muted font-bold">
              Menampilkan {filteredTransactions.length} transaksi
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/5 text-[10px] font-black uppercase tracking-wider text-muted">
                  <th className="py-3 px-3">Kode Transaksi</th>
                  <th className="py-3 px-3">Sesi</th>
                  <th className="py-3 px-3">Kiosk</th>
                  <th className="py-3 px-3">Nominal</th>
                  <th className="py-3 px-3">Metode</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {paginatedTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/5 transition-colors group">
                    <td className="py-3 px-3 font-mono font-bold text-foreground">
                      {tx.transaction_code}
                    </td>
                    <td className="py-3 px-3 font-mono text-muted">
                      {tx.session_code}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-foreground truncate max-w-[150px]">{tx.kiosk_name}</div>
                      <div className="text-[10px] font-mono text-muted">{tx.kiosk_id}</div>
                    </td>
                    <td className="py-3 px-3 font-bold text-foreground whitespace-nowrap">
                      Rp {tx.amount.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 uppercase text-[10px] font-extrabold text-muted">
                      {tx.payment_method}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {renderStatusBadge(tx.status)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => setSelectedTx(tx)}
                        className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-primary hover:text-[#10172A] transition-all text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ml-auto cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Detail
                      </button>
                    </td>
                  </tr>
                ))}
                {paginatedTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted text-xs font-bold">
                      Tidak ada transaksi yang cocok dengan kriteria filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-white/5">
              <span className="text-xs text-muted font-bold">
                Halaman {currentPage} dari {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-foreground"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-foreground"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Kiosk & Partner Revenue Monitoring (Right Column) */}
        <div className="space-y-6">
          {/* Kiosk Revenue Breakdown */}
          <div className="bg-[#1E293B] border border-white/5 rounded-3xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-black uppercase tracking-tight text-foreground flex items-center gap-2 border-b border-white/5 pb-3">
              <Store className="w-4 h-4 text-primary" /> Pendapatan Per Kiosk
            </h3>
            <div className="space-y-3">
              {Object.values(summary.revenuePerKiosk).map((k) => (
                <div key={k.kiosk_id} className="p-3.5 bg-black/20 rounded-2xl border border-white/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-foreground truncate max-w-[180px]">{k.kiosk_name}</span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {k.success_rate}% Success
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted text-[10px] font-bold">Paid Revenue:</span>
                    <span className="font-extrabold text-foreground">Rp {k.paid_revenue.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-primary h-full rounded-full transition-all duration-500" 
                      style={{ width: `${Math.min(100, k.success_rate)}%` }}
                    />
                  </div>
                </div>
              ))}
              {Object.keys(summary.revenuePerKiosk).length === 0 && (
                <p className="text-xs text-muted text-center py-4">Belum ada data kiosk.</p>
              )}
            </div>
          </div>

          {/* Partner Revenue Breakdown (Super Admin view) */}
          {isSuperAdmin && (
            <div className="bg-[#1E293B] border border-white/5 rounded-3xl p-6 shadow-xl space-y-4">
              <h3 className="text-base font-black uppercase tracking-tight text-foreground flex items-center gap-2 border-b border-white/5 pb-3">
                <Users className="w-4 h-4 text-primary" /> Pendapatan Per Mitra
              </h3>
              <div className="space-y-3">
                {Object.values(summary.revenuePerPartner).map((p) => (
                  <div key={p.partner_id} className="p-3.5 bg-black/20 rounded-2xl border border-white/5 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-xs text-foreground">{p.partner_name}</div>
                      <div className="text-[10px] text-muted font-bold">{p.total_transactions} Total Transaksi</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-xs text-emerald-400">Rp {p.paid_revenue.toLocaleString('id-ID')}</div>
                      <div className="text-[9px] text-muted font-mono uppercase">Gross: Rp {p.gross_sales.toLocaleString('id-ID')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transaction Detail & Payment Verification Modal */}
      <AnimatePresence>
        {selectedTx && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-[#1E293B] border border-white/10 p-6 md:p-8 rounded-[2rem] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl relative animate-in zoom-in-95 duration-200 space-y-6">
              <button 
                onClick={() => setSelectedTx(null)}
                className="absolute top-6 right-6 p-2 bg-white/5 hover:bg-white/10 rounded-full transition-colors text-muted hover:text-white cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>

              {/* Title */}
              <div>
                <span className="text-[10px] font-black text-primary border border-primary/20 bg-primary/5 px-3 py-1 rounded-full uppercase tracking-widest">
                  Detail Transaksi Finansial
                </span>
                <h3 className="text-2xl md:text-3xl font-black tracking-tighter uppercase mt-3 text-foreground font-mono">
                  {selectedTx.transaction_code}
                </h3>
                <p className="text-xs text-muted font-bold mt-1">
                  Waktu Pembuatan: {new Date(selectedTx.created_at).toLocaleString('id-ID')}
                </p>
              </div>

              {/* Data Grid */}
              <div className="grid grid-cols-2 gap-4 bg-black/20 p-5 rounded-2xl border border-white/5 text-xs">
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Sesi Terkait</span>
                  <span className="font-mono font-bold text-foreground">{selectedTx.session_code}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Nominal Transaksi</span>
                  <span className="font-bold text-foreground">Rp {selectedTx.amount.toLocaleString('id-ID')}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Metode Pembayaran</span>
                  <span className="font-extrabold uppercase text-foreground">{selectedTx.payment_method}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Status Pembayaran</span>
                  <div>{renderStatusBadge(selectedTx.status)}</div>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Kiosk Asal</span>
                  <span className="font-bold text-foreground block">{selectedTx.kiosk_name}</span>
                  <span className="text-[9px] text-muted font-mono">{selectedTx.kiosk_id}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Provider Terdeteksi</span>
                  <span className="font-bold text-foreground">{selectedTx.provider_detected || '-'}</span>
                </div>
                {selectedTx.paid_at && (
                  <div>
                    <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Waktu Lunas</span>
                    <span className="font-bold text-emerald-400">{new Date(selectedTx.paid_at).toLocaleString('id-ID')}</span>
                  </div>
                )}
                {selectedTx.failure_reason_code && (
                  <div>
                    <span className="text-[9px] font-black text-muted uppercase tracking-widest block mb-0.5">Alasan Kegagalan</span>
                    <span className="font-bold text-red-400 font-mono">{selectedTx.failure_reason_code}</span>
                  </div>
                )}
              </div>

              {/* Payment Verification Attempts Section (Read-Only) */}
              <div className="space-y-3 pt-3 border-t border-white/5">
                <h4 className="text-xs font-black uppercase tracking-wider text-muted flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-primary" /> Log Verifikasi Pembayaran (Read-Only)
                </h4>

                {loadingAttempts && (
                  <p className="text-xs text-muted font-bold py-3">Memeriksa catatan verifikasi...</p>
                )}

                {!loadingAttempts && verificationAttempts.length > 0 && (
                  <div className="space-y-3">
                    {verificationAttempts.map((att) => (
                      <div key={att.id} className="p-4 bg-black/30 rounded-2xl border border-white/5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-foreground">Percobaan #{att.attempt_number}</span>
                          <span className={cn(
                            "text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider",
                            att.decision === 'verified' ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"
                          )}>
                            {att.decision}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>Nominal Diharapkan: <span className="font-bold">Rp {att.expected_amount.toLocaleString('id-ID')}</span></div>
                          <div>Nominal Terbaca: <span className="font-bold">{att.extracted_amount ? `Rp ${att.extracted_amount.toLocaleString('id-ID')}` : '-'}</span></div>
                          <div>Provider: <span className="font-bold">{att.provider_detected || '-'}</span></div>
                          <div>Skor OCR: <span className="font-bold">{att.ocr_confidence ? `${Math.round(att.ocr_confidence * 100)}%` : '-'}</span></div>
                        </div>
                        {att.reason_codes && att.reason_codes.length > 0 && (
                          <div className="text-[10px] text-muted">
                            Alasan: <span className="font-mono text-primary">{att.reason_codes.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!loadingAttempts && verificationAttempts.length === 0 && (
                  <div className="p-4 rounded-xl bg-black/10 border border-dashed border-white/10 text-center text-xs text-muted">
                    Tidak ada log verifikasi visual khusus untuk sesi ini (transaksi diproses via gateway otomatis atau simulasi).
                  </div>
                )}
              </div>

              {/* Safeguard Notice */}
              <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs flex items-center gap-3">
                <Lock className="w-4 h-4 text-primary flex-shrink-0" />
                <p className="text-[11px] text-muted">
                  <strong className="text-foreground">Proteksi Mutasi Aktif:</strong> Aksi mutasi status (refund, override, capture) dikunci untuk menjamin integritas transaksi pelanggan.
                </p>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
