"use client";

import { useEffect, useMemo, useState } from "react";
import type { ExamSession, FlaggedEvent } from "@xai/shared";
import { api } from "@/lib/api";

export function LiveProctorMonitor({
  initialSessions,
  initialEvents
}: {
  initialSessions: ExamSession[];
  initialEvents: FlaggedEvent[];
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [events, setEvents] = useState(initialEvents);
  const [lastSync, setLastSync] = useState(new Date());
  const [previewClip, setPreviewClip] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const [nextSessions, nextEvents] = await Promise.all([api.sessions(), api.events()]);
        setSessions(nextSessions);
        setEvents(nextEvents);
        setLastSync(new Date());
      } catch {
        // Ignore transient polling errors to keep the monitor usable.
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, []);

  const liveSessions = useMemo(() => sessions.filter((item) => item.status === "live"), [sessions]);
  const liveSessionIds = useMemo(() => new Set(liveSessions.map((item) => item.id)), [liveSessions]);
  const liveEvents = useMemo(
    () => events.filter((item) => liveSessionIds.has(item.sessionId) && Boolean(item.clipDataUrl)).slice(0, 12),
    [events, liveSessionIds]
  );

  return (
    <section className="grid cols-2">
      <article className="card">
        <h3>Live Sessions</h3>
        <p className="muted">Active monitoring updates every 3s (last sync: {lastSync.toLocaleTimeString()})</p>
        <table className="table">
          <thead>
            <tr>
              <th>Session</th>
              <th>Exam</th>
              <th>Student</th>
              <th>Risk</th>
            </tr>
          </thead>
          <tbody>
            {liveSessions.map((session) => (
              <tr key={session.id}>
                <td>{session.id}</td>
                <td>{session.examTitle}</td>
                <td>{session.studentName}</td>
                <td>{Math.round(session.riskScore * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>

      <article className="card">
        <h3>Live Tagged Events</h3>
        {liveEvents.length === 0 ? (
          <p className="muted">No active-event tags with clips yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Session</th>
                <th>Type</th>
                <th>Risk</th>
                <th>Clip</th>
              </tr>
            </thead>
            <tbody>
              {liveEvents.map((event) => (
                <tr key={event.id}>
                  <td>{new Date(event.timestamp).toLocaleTimeString()}</td>
                  <td>{event.sessionId}</td>
                  <td>{event.type}</td>
                  <td>
                    <span className={`badge ${event.riskLevel}`}>{event.riskLevel}</span>
                  </td>
                  <td>
                    {event.clipDataUrl ? (
                      <button onClick={() => setPreviewClip(event.clipDataUrl!)}>View</button>
                    ) : (
                      <span className="muted">Pending</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {previewClip ? (
          <div style={{ marginTop: 12 }}>
            <h3>Tagged Clip Preview</h3>
            <video controls src={previewClip} style={{ width: "100%", borderRadius: 12 }} />
          </div>
        ) : null}
      </article>
    </section>
  );
}
