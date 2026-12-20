import React, { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAgent } from '../AgentContext';
import { cn } from '../lib/utils';

/** Hanya memberi tahu. Keputusannya diambil di halaman AI Agent. */
export const NotificationBell: React.FC = () => {
  const { overview } = useAgent();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const waiting = overview?.active.filter(item => item.status === 'open') ?? [];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const goToAgent = () => {
    setOpen(false);
    navigate('/ai-gen');
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-label={waiting.length ? `Notifikasi, ${waiting.length} masalah kiosk` : 'Notifikasi'}
        className="relative p-2.5 rounded-xl bg-well border border-primary/20 hover:bg-baby/50 transition-all text-muted hover:text-primary cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {waiting.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold grid place-items-center tabular-nums">{waiting.length}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-3 w-80 rounded-2xl border border-line bg-card shadow-soft overflow-hidden">
          <p className="px-4 py-3 font-bold text-foreground border-b border-line">Masalah kiosk</p>
          {waiting.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted text-center">Tidak ada masalah baru.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-line">
              {waiting.map(item => (
                <li key={item.id}>
                  <button onClick={goToAgent} className="w-full text-left px-4 py-3 flex gap-3 hover:bg-baby/50 cursor-pointer">
                    <span className={cn('w-2 h-2 rounded-full mt-1.5 shrink-0', item.severity === 'high' ? 'bg-red-400' : 'bg-amber-500')} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{item.kiosk_name}</span>
                      <span className="block text-sm text-muted">{item.title}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button onClick={goToAgent} className="w-full px-4 py-3 text-sm font-semibold text-primary border-t border-line hover:bg-baby/50 cursor-pointer">Buka AI Agent</button>
        </div>
      )}
    </div>
  );
};
