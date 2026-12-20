import api from './api';
import { assertTemplateMutationAllowed, isTemplateLiveMode } from './templates';

export type AgentStatus = 'open' | 'in_progress' | 'done' | 'failed' | 'dismissed' | 'resolved';

export interface Recommendation {
  id: number;
  kiosk_id: string;
  kiosk_name: string;
  severity: 'high' | 'medium';
  title: string;
  reason: string;
  action: 'MANUAL' | 'MAINTENANCE_ON' | 'CAMERA_SELF_TEST';
  status: AgentStatus;
  result: string | null;
  decided_by_name: string | null;
  created_at: string;
  decided_at: string | null;
  closed_at: string | null;
}

export interface KioskDevice {
  kiosk_id: string;
  paper_days_left: number | null;
  /** Laporan terakhir photobooth tentang printer label; null bila belum pernah melapor. */
  printer: { name: string | null; status: string; error: string | null } | null;
}

export interface AgentOverview {
  checked_at: string;
  active: Recommendation[];
  history: Recommendation[];
  devices: KioskDevice[];
}

export interface WeeklyReport {
  from: string;
  to: string;
  current: {
    sessions: number;
    revenue: number;
    kiosks: { name: string; sessions: number; revenue: number }[];
    frames: { name: string; sessions: number }[];
  };
  change: { sessions: number | null; revenue: number | null };
  completed_percent: number;
  actions: { total: number; handled: number };
  highlights: string[];
  text: string;
}

/** Agen hanya ada di backend. Di mode contoh hasilnya null, bukan data karangan. */
export async function fetchAgentOverview(): Promise<AgentOverview | null> {
  if (!isTemplateLiveMode()) return null;
  return (await api.get('/admin/agent')).data.data;
}

const post = async (path: string, body?: unknown) => {
  assertTemplateMutationAllowed(api.defaults.baseURL || '');
  return (await api.post(path, body)).data;
};

export const runAgentCheck = async (): Promise<AgentOverview> => (await post('/admin/agent/run')).data;

export const decideRecommendation = async (id: number, decision: 'approve' | 'dismiss'): Promise<string> =>
  (await post(`/admin/agent/recommendations/${id}/decision`, { decision })).message;

export const askAgent = async (question: string): Promise<{ answer: string; source: 'gemini' | 'rules' }> =>
  (await post('/admin/agent/ask', { question })).data;

export const fetchWeeklyReport = async (weeksAgo: number): Promise<WeeklyReport> =>
  (await api.get('/admin/agent/weekly-report', { params: { weeks_ago: weeksAgo } })).data.data;

export const agentErrorMessage = (err: any, fallback: string): string => err?.response?.data?.message || err?.message || fallback;

/** Kalimat perkiraan kertas untuk kartu kiosk; null bila datanya belum cukup. */
export function describePaperForecast(days: number | null | undefined): string | null {
  if (days === null || days === undefined) return null;
  if (days > 30) return 'Kertas cukup lebih dari 30 hari';
  return days < 1 ? 'Kertas diperkirakan habis hari ini' : `Kertas diperkirakan habis ±${days} hari lagi`;
}
