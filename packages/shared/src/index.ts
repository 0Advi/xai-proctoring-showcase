export type Role = "student" | "proctor" | "admin";

export interface ExamSession {
  id: string;
  examTitle: string;
  studentName: string;
  status: "live" | "completed";
  startedAt: string;
  riskScore: number;
}

export interface FlaggedEvent {
  id: string;
  sessionId: string;
  type: "gaze_away" | "multiple_faces" | "phone_detected" | "foreign_object_detected" | "head_turn";
  riskLevel: "low" | "medium" | "high";
  confidence: number;
  timestamp: string;
  explanation: string;
  clipDataUrl?: string;
}

export interface Appeal {
  id: string;
  eventId: string;
  studentName: string;
  status: "pending" | "accepted" | "rejected";
  submittedAt: string;
  explanation: string;
}

export interface DashboardSummary {
  activeSessions: number;
  totalFlagsToday: number;
  pendingAppeals: number;
  avgXaiLatencyMs: number;
}

export interface ApiErrorResponse {
  error: string;
  requestId?: string;
}

export interface StartSessionRequest {
  examTitle: string;
  studentName: string;
}

export interface ProctoringEventRequest {
  type: FlaggedEvent["type"];
  riskLevel: FlaggedEvent["riskLevel"];
  confidence: number;
  explanation: string;
  clipDataUrl?: string;
}
