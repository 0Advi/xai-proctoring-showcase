import cors from "cors";
import express from "express";
import type {
  Appeal,
  DashboardSummary,
  ExamSession,
  FlaggedEvent,
  ProctoringEventRequest,
  StartSessionRequest
} from "@xai/shared";
import { parseCorsOrigin, parsePort } from "./env.js";

const app = express();
const port = parsePort(process.env.PORT);
const corsOrigin = parseCorsOrigin(process.env.CORS_ORIGIN);
const now = () => new Date().toISOString();
let requestCounter = 0;
let sessionCounter = 100;
let eventCounter = 100;
let appealCounter = 10;

app.use(cors({ origin: corsOrigin }));
app.use((req, res, next) => {
  requestCounter += 1;
  const requestId = `req-${String(requestCounter).padStart(6, "0")}`;
  res.setHeader("x-request-id", requestId);
  res.locals.requestId = requestId;
  next();
});
app.use(express.json({ limit: "8mb" }));

app.use((req, _res, next) => {
  console.log(`[${now()}] ${req.method} ${req.path}`);
  next();
});

const summary: DashboardSummary = {
  activeSessions: 28,
  totalFlagsToday: 164,
  pendingAppeals: 12,
  avgXaiLatencyMs: 243
};

const sessions: ExamSession[] = [
  {
    id: "sess-001",
    examTitle: "Data Structures Midterm",
    studentName: "Ava Thompson",
    status: "completed",
    startedAt: "2026-02-21T14:00:00Z",
    riskScore: 0.32
  },
  {
    id: "sess-002",
    examTitle: "Operating Systems Final",
    studentName: "Noah Patel",
    status: "completed",
    startedAt: "2026-02-21T14:05:00Z",
    riskScore: 0.74
  },
  {
    id: "sess-003",
    examTitle: "Linear Algebra Quiz",
    studentName: "Maya Chen",
    status: "completed",
    startedAt: "2026-02-21T12:30:00Z",
    riskScore: 0.21
  }
];
const initialSessions: ExamSession[] = structuredClone(sessions);

const events: FlaggedEvent[] = [
  {
    id: "evt-001",
    sessionId: "sess-002",
    type: "multiple_faces",
    riskLevel: "high",
    confidence: 0.91,
    timestamp: "2026-02-21T14:17:31Z",
    explanation: "Two distinct face embeddings were detected for 11 seconds in the exam frame."
  },
  {
    id: "evt-002",
    sessionId: "sess-001",
    type: "gaze_away",
    riskLevel: "medium",
    confidence: 0.84,
    timestamp: "2026-02-21T14:12:05Z",
    explanation: "Sustained gaze deviation exceeded configured threshold for 9.4 seconds."
  },
  {
    id: "evt-003",
    sessionId: "sess-001",
    type: "phone_detected",
    riskLevel: "high",
    confidence: 0.96,
    timestamp: "2026-02-21T14:20:09Z",
    explanation: "Object detector recognized a handheld phone in ROI with high confidence."
  }
];
const initialEvents: FlaggedEvent[] = structuredClone(events);

const appeals: Appeal[] = [
  {
    id: "apl-001",
    eventId: "evt-002",
    studentName: "Ava Thompson",
    status: "pending",
    submittedAt: "2026-02-21T15:03:00Z",
    explanation: "I looked away because the instructor asked us to check a formula sheet on screen."
  }
];
const initialAppeals: Appeal[] = structuredClone(appeals);

function nextSessionId() {
  sessionCounter += 1;
  return `sess-${String(sessionCounter).padStart(3, "0")}`;
}

function nextEventId() {
  eventCounter += 1;
  return `evt-${String(eventCounter).padStart(3, "0")}`;
}

function nextAppealId() {
  appealCounter += 1;
  return `apl-${String(appealCounter).padStart(3, "0")}`;
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function recalcSummary(): DashboardSummary {
  return {
    activeSessions: sessions.filter((s) => s.status === "live").length,
    totalFlagsToday: events.length,
    pendingAppeals: appeals.filter((a) => a.status === "pending").length,
    avgXaiLatencyMs: summary.avgXaiLatencyMs
  };
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "mock-api", time: now() });
});

app.get("/ready", (_req, res) => {
  res.json({ ok: true, ready: true });
});

app.get("/api/summary", (_req, res) => {
  res.json(recalcSummary());
});

app.get("/api/sessions", (_req, res) => {
  res.json(sessions);
});

app.get("/api/events", (_req, res) => {
  res.json(events);
});

app.get("/api/appeals", (_req, res) => {
  res.json(appeals);
});

app.post("/api/proctoring/start", (req, res) => {
  const { examTitle, studentName } = req.body as Partial<StartSessionRequest>;
  if (!examTitle || !studentName) {
    return res.status(400).json({
      error: "examTitle and studentName are required",
      requestId: res.locals.requestId
    });
  }

  const session: ExamSession = {
    id: nextSessionId(),
    examTitle: examTitle.trim(),
    studentName: studentName.trim(),
    status: "live",
    startedAt: now(),
    riskScore: 0
  };
  sessions.unshift(session);
  return res.status(201).json(session);
});

app.post("/api/proctoring/:sessionId/event", (req, res) => {
  const { sessionId } = req.params;
  const payload = req.body as Partial<ProctoringEventRequest>;
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return res.status(404).json({ error: "Session not found", requestId: res.locals.requestId });
  }
  if (session.status !== "live") {
    return res.status(400).json({ error: "Session is not live", requestId: res.locals.requestId });
  }
  if (!payload.type || !payload.riskLevel || payload.confidence == null || !payload.explanation) {
    return res.status(400).json({
      error: "type, riskLevel, confidence and explanation are required",
      requestId: res.locals.requestId
    });
  }

  const clipDataUrl = typeof payload.clipDataUrl === "string" ? payload.clipDataUrl : undefined;
  if (clipDataUrl && clipDataUrl.length > 4_000_000) {
    return res.status(413).json({
      error: "clipDataUrl payload too large",
      requestId: res.locals.requestId
    });
  }

  const event: FlaggedEvent = {
    id: nextEventId(),
    sessionId,
    type: payload.type,
    riskLevel: payload.riskLevel,
    confidence: clamp01(payload.confidence),
    timestamp: now(),
    explanation: payload.explanation,
    clipDataUrl
  };
  events.unshift(event);

  const riskWeight = payload.riskLevel === "high" ? 0.35 : payload.riskLevel === "medium" ? 0.2 : 0.1;
  session.riskScore = clamp01(session.riskScore * 0.75 + clamp01(payload.confidence) * riskWeight);

  return res.status(201).json(event);
});

app.post("/api/proctoring/:sessionId/stop", (req, res) => {
  const { sessionId } = req.params;
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return res.status(404).json({ error: "Session not found", requestId: res.locals.requestId });
  }
  session.status = "completed";
  return res.json(session);
});

app.get("/api/proctoring/:sessionId/events", (req, res) => {
  const { sessionId } = req.params;
  const sessionExists = sessions.some((item) => item.id === sessionId);
  if (!sessionExists) {
    return res.status(404).json({ error: "Session not found", requestId: res.locals.requestId });
  }
  return res.json(events.filter((item) => item.sessionId === sessionId));
});

app.post("/api/appeals", (req, res) => {
  const { eventId, studentName, explanation } = req.body as {
    eventId?: string;
    studentName?: string;
    explanation?: string;
  };

  if (!eventId || !studentName || !explanation) {
    return res
      .status(400)
      .json({ error: "eventId, studentName, and explanation are required", requestId: res.locals.requestId });
  }

  const newAppeal: Appeal = {
    id: nextAppealId(),
    eventId,
    studentName,
    status: "pending",
    submittedAt: new Date().toISOString(),
    explanation
  };
  appeals.unshift(newAppeal);
  return res.status(201).json(newAppeal);
});

app.patch("/api/appeals/:id/review", (req, res) => {
  const { id } = req.params;
  const { status } = req.body as { status?: "accepted" | "rejected" };

  if (status !== "accepted" && status !== "rejected") {
    return res
      .status(400)
      .json({ error: "status must be accepted or rejected", requestId: res.locals.requestId });
  }

  const appeal = appeals.find((a) => a.id === id);
  if (!appeal) {
    return res.status(404).json({ error: "Appeal not found", requestId: res.locals.requestId });
  }

  appeal.status = status;
  return res.json(appeal);
});

app.post("/api/admin/reset", (_req, res) => {
  sessions.splice(0, sessions.length, ...structuredClone(initialSessions));
  events.splice(0, events.length, ...structuredClone(initialEvents));
  appeals.splice(0, appeals.length, ...structuredClone(initialAppeals));
  return res.json({
    ok: true,
    message: "Demo data reset",
    sessions: sessions.length,
    events: events.length,
    appeals: appeals.length
  });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found", requestId: res.locals.requestId });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.too.large"
  ) {
    return res.status(413).json({
      error: "Payload too large. Tagged clip exceeds API limit.",
      requestId: res.locals.requestId
    });
  }

  if (err instanceof SyntaxError) {
    return res.status(400).json({
      error: "Invalid JSON body",
      requestId: res.locals.requestId
    });
  }

  const message = err instanceof Error ? err.message : "Unexpected error";
  console.error(`[${now()}] ERROR`, message);
  res.status(500).json({ error: "Internal server error", requestId: res.locals.requestId });
});

const server = app.listen(port, () => {
  console.log(`mock-api listening on http://localhost:${port}`);
});

function shutdown() {
  console.log("Shutting down mock-api...");
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
