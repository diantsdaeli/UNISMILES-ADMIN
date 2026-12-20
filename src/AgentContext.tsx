import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './components/AuthProvider';
import { AgentOverview, agentErrorMessage, decideRecommendation, fetchAgentOverview, runAgentCheck } from './lib/agentService';
import { isTemplateLiveMode } from './lib/templates';

const POLL_INTERVAL_MS = 15_000;

interface AgentContextType {
  overview: AgentOverview | null;
  error: string | null;
  isLive: boolean;
  check: () => Promise<void>;
  decide: (id: number, decision: 'approve' | 'dismiss') => Promise<string>;
}

const AgentContext = createContext<AgentContextType | undefined>(undefined);

/** Satu sumber untuk lonceng, halaman AI Agent, dan perkiraan stok di Kiosks. */
export const AgentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const isLive = isTemplateLiveMode();
  const [overview, setOverview] = useState<AgentOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (request: () => Promise<AgentOverview | null>) => {
    const id = ++requestId.current;
    try {
      const result = await request();
      if (id !== requestId.current) return;
      setOverview(result);
      setError(null);
    } catch (err) {
      if (id === requestId.current) setError(agentErrorMessage(err, 'Data agen gagal dimuat.'));
    }
  }, []);

  useEffect(() => {
    if (!isLive || !isAuthenticated) {
      requestId.current += 1;
      setOverview(null);
      return;
    }
    load(fetchAgentOverview);
    const timer = setInterval(() => { if (!document.hidden) load(fetchAgentOverview); }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isLive, isAuthenticated, load]);

  // Kiosk biasanya menjawab perintah dalam hitungan detik, jadi selama menunggu dicek lebih sering.
  const waitingForKiosk = overview?.active.some(item => item.status === 'in_progress' && item.action !== 'MANUAL') ?? false;
  useEffect(() => {
    if (!waitingForKiosk) return;
    const timer = setInterval(() => load(fetchAgentOverview), 2_000);
    return () => clearInterval(timer);
  }, [waitingForKiosk, load]);

  const check = () => load(runAgentCheck);
  const decide = async (id: number, decision: 'approve' | 'dismiss') => {
    try {
      return await decideRecommendation(id, decision);
    } finally {
      await load(fetchAgentOverview);
    }
  };

  return <AgentContext.Provider value={{ overview, error, isLive, check, decide }}>{children}</AgentContext.Provider>;
};

export const useAgent = () => {
  const context = useContext(AgentContext);
  if (!context) throw new Error('useAgent must be used within an AgentProvider');
  return context;
};
