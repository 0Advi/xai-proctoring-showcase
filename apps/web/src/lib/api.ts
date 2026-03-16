import type {
  Appeal,
  DashboardSummary,
  ExamSession,
  FlaggedEvent,
  ProctoringEventRequest,
  StartSessionRequest
} from "@xai/shared";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.API_BASE_URL ?? "http://localhost:4000";
const REQUEST_TIMEOUT_MS = 5000;

async function withTimeout(url: string, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function readApiError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await withTimeout(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<T>;
}

const fallbackSummary: DashboardSummary = {
  activeSessions: 28,
  totalFlagsToday: 164,
  pendingAppeals: 12,
  avgXaiLatencyMs: 243
};

const fallbackSessions: ExamSession[] = [
  {
    id: "sess-001",
    examTitle: "Data Structures Midterm",
    studentName: "Ava Thompson",
    status: "live",
    startedAt: "2026-02-21T14:00:00Z",
    riskScore: 0.32
  }
];

const fallbackEvents: FlaggedEvent[] = [
  {
    id: "evt-001",
    sessionId: "sess-001",
    type: "multiple_faces",
    riskLevel: "high",
    confidence: 0.91,
    timestamp: "2026-02-21T14:17:31Z",
    explanation: "Two distinct face embeddings were detected for 11 seconds in the exam frame."
  }
];

const fallbackAppeals: Appeal[] = [
  {
    id: "apl-001",
    eventId: "evt-001",
    studentName: "Ava Thompson",
    status: "pending",
    submittedAt: "2026-02-21T15:03:00Z",
    explanation: "I looked away because the instructor asked us to check a formula sheet on screen."
  }
];

async function safeGet<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

export const api = {
  summary: () => safeGet(() => getJson<DashboardSummary>("/api/summary"), fallbackSummary),
  sessions: () => safeGet(() => getJson<ExamSession[]>("/api/sessions"), fallbackSessions),
  events: () => safeGet(() => getJson<FlaggedEvent[]>("/api/events"), fallbackEvents),
  appeals: () => safeGet(() => getJson<Appeal[]>("/api/appeals"), fallbackAppeals)
};

export async function submitAppeal(payload: { eventId: string; studentName: string; explanation: string }) {
  const res = await withTimeout(`${API_BASE}/api/appeals`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<Appeal>;
}

export async function reviewAppeal(id: string, status: "accepted" | "rejected") {
  const res = await withTimeout(`${API_BASE}/api/appeals/${id}/review`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<Appeal>;
}

export async function startProctoringSession(payload: StartSessionRequest) {
  const res = await withTimeout(`${API_BASE}/api/proctoring/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<ExamSession>;
}

export async function stopProctoringSession(sessionId: string) {
  const res = await withTimeout(`${API_BASE}/api/proctoring/${sessionId}/stop`, {
    method: "POST"
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<ExamSession>;
}

export async function publishProctoringEvent(sessionId: string, payload: ProctoringEventRequest) {
  const res = await withTimeout(`${API_BASE}/api/proctoring/${sessionId}/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<FlaggedEvent>;
}

export async function sessionEvents(sessionId: string) {
  const res = await withTimeout(`${API_BASE}/api/proctoring/${sessionId}/events`, {
    cache: "no-store"
  });
  if (!res.ok) throw new Error(await readApiError(res));
  return res.json() as Promise<FlaggedEvent[]>;
}
