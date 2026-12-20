import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Printer } from 'lucide-react';
import { cn } from '../lib/utils';
import { DeviceAnalytics, Period, fetchDeviceAnalytics } from '../lib/analyticsService';

/** Sama dengan GestureType di photobooth (useAirGesture.ts), jadi keempatnya selalu ditampilkan. */
const GESTURES: Record<string, string> = {
  pinch: '🤏 Cubit: klik dan geser layar',
  open_hand: '✋ Telapak terbuka: mulai foto',
  peace: '✌️ Peace: mulai foto',
  thumb_up: '👍 Jempol: mulai foto',
};
const gestureLabel = (type: string) => GESTURES[type] ?? type.replace(/[_-]+/g, ' ');
const percent = (value: number) => `${Math.round(value * 100)}%`;

const Card: React.FC<{ icon: React.ElementType; title: string; children: React.ReactNode }> = ({ icon: Icon, title, children }) => (
  <section className="rounded-3xl border border-line bg-card p-6">
    <h3 className="font-bold text-foreground flex items-center gap-2 mb-5"><Icon className="w-5 h-5 text-primary" /> {title}</h3>
    {children}
  </section>
);

const Row: React.FC<{ name: string; detail: string; ratio: number; warn?: boolean }> = ({ name, detail, ratio, warn }) => (
  <li>
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-foreground truncate">{name}</span>
      <span className="text-muted whitespace-nowrap">{detail}</span>
    </div>
    <div className="h-2 mt-1.5 rounded-full bg-baby/60 overflow-hidden">
      <div className={cn('h-full rounded-full', warn ? 'bg-red-400' : 'bg-primary')} style={{ width: percent(ratio) }} />
    </div>
  </li>
);

/** Pemakaian air gesture dan keberhasilan cetak: data yang tidak ada di Dashboard. */
export const DeviceInsights: React.FC<{ period: Period; kioskId?: string }> = ({ period, kioskId = '' }) => {
  const [data, setData] = useState<DeviceAnalytics | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [view, setView] = useState<'type' | 'kiosk' | 'hour'>('type');
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setState('loading');
    try {
      const result = await fetchDeviceAnalytics(period, kioskId);
      if (id !== requestId.current) return;
      setData(result);
      setState('ready');
    } catch {
      if (id === requestId.current) setState('error');
    }
  }, [period, kioskId]);
  useEffect(() => { load(); }, [load]);

  const message = state === 'loading' ? 'Memuat…' : state === 'error' ? 'Data gagal dimuat.' : null;
  const note = (text: string) => (
    <p className="text-sm text-muted">
      {message ?? text}
      {state === 'error' && <button onClick={load} className="ml-2 text-primary hover:underline cursor-pointer">Coba lagi</button>}
    </p>
  );

  const gestures = state === 'ready' ? data?.gestures : null;
  const gestureRows = !gestures ? [] : {
    type: [...new Set([...Object.keys(GESTURES), ...gestures.by_type.map(g => g.gesture_type)])].map(type => ({
      total: 0, low: 0, ...gestures.by_type.find(g => g.gesture_type === type), key: type, name: gestureLabel(type),
    })),
    kiosk: gestures.by_kiosk.map(g => ({ ...g, key: g.kiosk_id, name: g.kiosk_name })),
    hour: gestures.by_hour.map(g => ({ ...g, key: String(g.hour), name: `Pukul ${String(g.hour).padStart(2, '0')}.00` })),
  }[view];
  const prints = state === 'ready' ? data?.prints : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card icon={Hand} title="Pemakaian air gesture">
        {gestures && gestures.total > 0 ? (
          <>
            <p className="text-sm text-muted mb-4">
              <b className="text-2xl text-foreground mr-1.5">{gestures.total.toLocaleString('id-ID')}</b>
              gestur dikenali, rata-rata keyakinan {percent(gestures.avg_confidence ?? 0)}
            </p>
            <div role="group" aria-label="Rincian gestur" className="inline-flex rounded-lg bg-well p-1 mb-4">
              {([['type', 'Per gestur'], ['kiosk', 'Per kiosk'], ['hour', 'Per jam']] as const).map(([id, label]) => (
                <button key={id} aria-pressed={view === id} onClick={() => setView(id)} className={cn('px-3 py-1.5 rounded-md text-sm cursor-pointer', view === id ? 'bg-baby/60 text-foreground font-semibold' : 'text-muted hover:text-foreground')}>{label}</button>
              ))}
            </div>
            <ul className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {gestureRows.map(g => (
                <Row
                  key={g.key}
                  name={g.name}
                  detail={!g.total ? 'belum dipakai' : `${g.total} kali${g.low ? `, ${g.low} kurang terbaca` : ''}`}
                  ratio={g.total / Math.max(1, ...gestureRows.map(row => row.total))}
                  warn={g.low / g.total >= 0.3}
                />
              ))}
            </ul>
            <p className="text-sm text-muted mt-4">Kurang terbaca berarti keyakinan kamera di bawah 60%. Merah bila terjadi pada 30% atau lebih.</p>
          </>
        ) : note('Belum ada gestur yang dikirim kiosk pada periode ini.')}
      </Card>
      <Card icon={Printer} title="Keberhasilan cetak">
        {prints && prints.total > 0 ? (
          <>
            <p className="text-sm text-muted mb-4">
              <b className="text-2xl text-foreground mr-1.5">
                {prints.success + prints.failed ? percent(prints.success / (prints.success + prints.failed)) : '–'}
              </b>
              berhasil, {prints.sheets} lembar tercetak, {prints.failed} gagal
            </p>
            <ul className="space-y-3">
              {prints.by_kiosk.map(k => (
                <Row key={k.kiosk_id} name={k.kiosk_name} detail={`${k.success} dari ${k.total}`} ratio={k.success / k.total} warn={k.failed / k.total > 0.2} />
              ))}
            </ul>
          </>
        ) : note('Belum ada cetakan pada periode ini.')}
      </Card>
    </div>
  );
};
