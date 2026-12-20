import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Loader2, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAgent } from '../AgentContext';
import { Recommendation, WeeklyReport, agentErrorMessage, askAgent, fetchWeeklyReport } from '../lib/agentService';
import { cn } from '../lib/utils';

type TabId = 'actions' | 'report' | 'ask';
const TABS: [TabId, string][] = [['actions', 'Tindakan'], ['report', 'Laporan mingguan'], ['ask', 'Tanya & ide konten']];

const cardClass = 'rounded-3xl border border-line bg-card';
const primaryButton = 'px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const quietButton = 'px-4 py-2.5 rounded-xl border border-line text-sm font-semibold text-muted hover:text-foreground hover:bg-baby/50 flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

const APPROVE_LABEL: Record<Recommendation['action'], string> = {
  MANUAL: 'Saya tangani',
  MAINTENANCE_ON: 'Nyalakan mode perawatan',
  CAMERA_SELF_TEST: 'Jalankan uji kamera',
};
const OUTCOME: Record<string, [string, string]> = {
  done: ['Selesai', 'bg-emerald-500/15 text-emerald-700'],
  resolved: ['Pulih sendiri', 'bg-emerald-500/15 text-emerald-700'],
  failed: ['Gagal', 'bg-red-500/15 text-red-700'],
  dismissed: ['Diabaikan', 'bg-baby/60 text-foreground'],
};

const rupiah = (value: number) => `Rp ${Math.round(value).toLocaleString('id-ID')}`;
const dateTime = (value: string) => new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const longDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

export const AIAgent: React.FC = () => {
  const { isLive } = useAgent();
  const [tab, setTab] = useState<TabId>('actions');

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-16">
      <header>
        <h1 className="text-4xl leading-tight text-primary">AI Agent</h1>
        <p className="text-muted mt-1 font-medium">Memantau kiosk, mengusulkan tindakan, dan menunggu persetujuanmu.</p>
      </header>

      {!isLive ? (
        <p className="rounded-2xl border border-dashed border-line py-16 px-6 text-center text-muted">AI Agent hanya berjalan saat admin terhubung ke backend.</p>
      ) : (
        <>
          <div role="tablist" className="inline-flex flex-wrap rounded-xl bg-well p-1">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('px-5 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors', tab === id ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground')}>{label}</button>
            ))}
          </div>
          {tab === 'actions' && <ActionsTab />}
          {tab === 'report' && <ReportTab />}
          {tab === 'ask' && <AskTab />}
        </>
      )}
    </div>
  );
};

const ActionsTab: React.FC = () => {
  const { overview, error, check, decide } = useAgent();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);

  const runDecision = async (id: number, decision: 'approve' | 'dismiss') => {
    setBusyId(id);
    try {
      toast.success(await decide(id, decision));
    } catch (err) {
      toast.error(agentErrorMessage(err, 'Keputusan gagal disimpan.'));
    } finally {
      setBusyId(null);
    }
  };
  const runCheck = async () => {
    setChecking(true);
    await check();
    setChecking(false);
  };

  if (!overview) {
    return error
      ? <p role="alert" className="text-sm text-red-700">{error} <button onClick={runCheck} className="underline cursor-pointer">Coba lagi</button></p>
      : <Loader2 className="w-8 h-8 my-16 mx-auto text-primary animate-spin" />;
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">Perlu tindakan <span className="text-muted font-normal">({overview.active.length})</span></h2>
            <p className={cn('text-sm', error ? 'text-red-700' : 'text-muted')}>{error ? `Gagal diperbarui. ${error}` : `Terakhir diperiksa ${dateTime(overview.checked_at)}, otomatis tiap menit`}</p>
          </div>
          <button onClick={runCheck} disabled={checking} className={quietButton}><RefreshCw className={cn('w-4 h-4', checking && 'animate-spin')} /> Periksa sekarang</button>
        </div>

        {overview.active.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line py-12 text-center">
            <ShieldCheck className="w-9 h-9 mx-auto text-emerald-700" />
            <p className="mt-3 font-semibold text-foreground">Semua kiosk aman</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {overview.active.map(item => (
              <li key={item.id} className={cn(cardClass, 'p-5 flex flex-wrap items-center gap-x-6 gap-y-4')}>
                <div className="flex-1 min-w-72">
                  <p className="text-sm text-muted flex items-center gap-2">
                    {item.kiosk_name}
                    <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium', item.severity === 'high' ? 'bg-red-500/15 text-red-700' : 'bg-amber-500/15 text-amber-800')}>{item.severity === 'high' ? 'Segera' : 'Perlu disiapkan'}</span>
                  </p>
                  <h3 className="mt-1 font-bold text-foreground">{item.title}</h3>
                  <p className="mt-0.5 text-sm text-muted">{item.reason}</p>
                </div>
                {item.status === 'in_progress' ? (
                  <p className="text-sm text-primary flex items-center gap-2">
                    {item.action === 'MANUAL' ? `Ditangani ${item.decided_by_name ?? 'admin'}` : <><Loader2 className="w-4 h-4 animate-spin" /> Menunggu jawaban kiosk</>}
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => runDecision(item.id, 'dismiss')} disabled={busyId !== null} className={quietButton}>Abaikan</button>
                    <button onClick={() => runDecision(item.id, 'approve')} disabled={busyId !== null} className={primaryButton}><Check className="w-4 h-4" /> {APPROVE_LABEL[item.action]}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cn(cardClass, 'p-6')}>
        <h2 className="font-bold text-foreground">Riwayat</h2>
        {overview.history.length === 0 ? <p className="mt-3 text-sm text-muted">Belum ada keputusan yang tercatat.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-muted border-b border-line">
                <tr>{['Waktu', 'Kiosk', 'Saran', 'Diputuskan oleh', 'Hasil'].map(h => <th key={h} className="py-3 pr-5 font-medium whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {overview.history.map(item => {
                  const [label, tone] = OUTCOME[item.status] ?? [item.status, 'bg-baby/60 text-foreground'];
                  return (
                    <tr key={item.id}>
                      <td className="py-3 pr-5 text-muted whitespace-nowrap">{dateTime(item.closed_at ?? item.created_at)}</td>
                      <td className="py-3 pr-5 text-foreground whitespace-nowrap">{item.kiosk_name}</td>
                      <td className="py-3 pr-5 text-foreground" title={item.reason}>{item.title}</td>
                      <td className="py-3 pr-5 text-muted">{item.decided_by_name ?? '–'}</td>
                      <td className="py-3"><span className={cn('px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap', tone)} title={item.result ?? undefined}>{label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

const ChangeNote: React.FC<{ value: number | null }> = ({ value }) => (
  <span className="text-sm text-muted">{value === null ? 'Belum ada pembanding' : value === 0 ? 'Sama dengan minggu sebelumnya' : `${value > 0 ? 'Naik' : 'Turun'} ${Math.abs(value)}% dari minggu sebelumnya`}</span>
);

const ReportTab: React.FC = () => {
  const [weeksAgo, setWeeksAgo] = useState(1);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setError('');
    fetchWeeklyReport(weeksAgo).then(
      result => { if (current) setReport(result); },
      err => { if (current) { setReport(null); setError(agentErrorMessage(err, 'Laporan gagal dimuat.')); } }
    );
    return () => { current = false; };
  }, [weeksAgo, attempt]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report!.text);
      toast.success('Laporan disalin. Tinggal tempel di WhatsApp atau email.');
    } catch {
      toast.error('Laporan tidak bisa disalin di peramban ini.');
    }
  };

  if (error) return <p role="alert" className="text-sm text-red-700">{error} <button onClick={() => setAttempt(n => n + 1)} className="underline cursor-pointer">Coba lagi</button></p>;
  if (!report) return <Loader2 className="w-8 h-8 my-16 mx-auto text-primary animate-spin" />;

  return (
    <article className={cn(cardClass, 'p-6 space-y-6')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setWeeksAgo(n => n + 1)} disabled={weeksAgo >= 52} aria-label="Minggu sebelumnya" className="p-2 rounded-lg text-muted hover:bg-baby/50 hover:text-foreground cursor-pointer disabled:opacity-30"><ChevronLeft className="w-5 h-5" /></button>
          <h2 className="font-bold text-foreground">{longDate(report.from)} – {longDate(report.to)}</h2>
          <button onClick={() => setWeeksAgo(n => n - 1)} disabled={weeksAgo <= 1} aria-label="Minggu berikutnya" className="p-2 rounded-lg text-muted hover:bg-baby/50 hover:text-foreground cursor-pointer disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
        </div>
        <button onClick={copy} className={quietButton}><Copy className="w-4 h-4" /> Salin laporan</button>
      </div>

      <dl className="grid sm:grid-cols-3 gap-6 border-y border-line py-5">
        <div><dt className="text-sm text-muted">Pendapatan lunas</dt><dd className="text-2xl font-semibold text-foreground mt-1">{rupiah(report.current.revenue)}</dd><dd><ChangeNote value={report.change.revenue} /></dd></div>
        <div><dt className="text-sm text-muted">Sesi foto</dt><dd className="text-2xl font-semibold text-foreground mt-1">{report.current.sessions}</dd><dd><ChangeNote value={report.change.sessions} /></dd></div>
        <div><dt className="text-sm text-muted">Sesi sampai selesai</dt><dd className="text-2xl font-semibold text-foreground mt-1">{report.current.sessions ? `${report.completed_percent}%` : '–'}</dd></div>
      </dl>

      <div className="grid lg:grid-cols-2 gap-8">
        <section>
          <h3 className="font-bold text-foreground mb-3">Yang perlu diketahui</h3>
          <ul className="space-y-2.5 list-disc pl-5 text-sm text-foreground/90 marker:text-primary">{report.highlights.map(line => <li key={line}>{line}</li>)}</ul>
        </section>
        {report.current.kiosks.length > 0 && (
          <section>
            <h3 className="font-bold text-foreground mb-3">Per kiosk</h3>
            <ul className="divide-y divide-line text-sm">
              {report.current.kiosks.map(kiosk => (
                <li key={kiosk.name} className="flex justify-between gap-4 py-2.5 first:pt-0"><span className="text-foreground">{kiosk.name}</span><span className="text-muted tabular-nums">{kiosk.sessions} sesi, <b className="text-foreground">{rupiah(kiosk.revenue)}</b></span></li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
};

const EXAMPLES: [string, string[]][] = [
  ['Tanya data', ['Kiosk mana yang paling ramai minggu ini?', 'Berapa pendapatan bulan ini?', 'Kertas kapan habis?', 'Ada masalah kiosk apa sekarang?']],
  ['Minta ide', ['Buat caption promo', 'Ide pose berdua', 'Saran usaha dari data bulan ini']],
];

const AskTab: React.FC = () => {
  const [chat, setChat] = useState<{ id: number; question: string; answer?: string; failed?: boolean }[]>([]);
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const waiting = chat.some(item => item.answer === undefined);

  useEffect(() => { if (chat.length) endRef.current?.scrollIntoView({ block: 'nearest' }); }, [chat]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || waiting) return;
    const id = Date.now();
    setInput('');
    setChat(list => [...list, { id, question }]);
    const finish = (answer: string, failed = false) => setChat(list => list.map(item => (item.id === id ? { ...item, answer, failed } : item)));
    try {
      finish((await askAgent(question)).answer);
    } catch (err) {
      finish(agentErrorMessage(err, 'Pertanyaan gagal dijawab.'), true);
    }
  };

  return (
    <section className={cn(cardClass, 'flex flex-col h-[calc(100vh-20rem)] min-h-96')}>
      <div className="flex-1 overflow-y-auto p-6 space-y-5" aria-live="polite">
        {chat.length === 0 && (
          <div className="h-full grid place-content-center text-center">
            {EXAMPLES.map(([title, questions]) => (
              <div key={title} className="mb-6 last:mb-0">
                <p className="font-bold text-foreground">{title}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 max-w-2xl">
                  {questions.map(question => <button key={question} onClick={() => send(question)} className={quietButton}>{question}</button>)}
                </div>
              </div>
            ))}
          </div>
        )}
        {chat.map(item => (
          <div key={item.id} className="space-y-3">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium">{item.question}</p>
            <p className={cn('w-fit max-w-[80%] rounded-2xl bg-well px-4 py-2.5 text-sm whitespace-pre-line', item.failed ? 'text-red-700' : 'text-foreground')}>
              {item.answer ?? <Loader2 className="w-4 h-4 animate-spin text-primary" aria-label="Mencari jawaban" />}
            </p>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={e => { e.preventDefault(); send(input); }} className="p-4 border-t border-line flex gap-3">
        <input value={input} onChange={e => setInput(e.target.value)} maxLength={500} aria-label="Pertanyaan" placeholder="Contoh: pendapatan Kiosk Grand Mall minggu lalu" className="flex-1 min-w-0 bg-well border border-line rounded-xl px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary/60 placeholder:text-muted" />
        <button type="submit" disabled={!input.trim() || waiting} className={primaryButton}><Send className="w-4 h-4" /> Kirim</button>
      </form>
    </section>
  );
};
