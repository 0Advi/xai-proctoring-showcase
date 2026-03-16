"use client";

import { useEffect, useMemo, useState } from "react";
import type { FlaggedEvent } from "@xai/shared";
import { api } from "@/lib/api";
import { AppealForm } from "@/components/AppealForm";

export function StudentEventCenter({ initialEvents }: { initialEvents: FlaggedEvent[] }) {
  const [events, setEvents] = useState<FlaggedEvent[]>(initialEvents);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date>(new Date());
  const [previewClip, setPreviewClip] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const latest = await api.events();
        setEvents(latest);
        setLastSync(new Date());
      } catch {
        // Ignore transient polling errors to keep dashboard stable.
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, []);

  const clipEvents = useMemo(() => events.filter((item) => Boolean(item.clipDataUrl)), [events]);
  const displayedEvents = clipEvents;

  useEffect(() => {
    if (!displayedEvents.length) {
      setSelectedEventId(null);
      setPreviewClip(null);
      return;
    }

    const stillExists = displayedEvents.some((item) => item.id === selectedEventId);
    if (!stillExists) setSelectedEventId(displayedEvents[0].id);
  }, [displayedEvents, selectedEventId]);

  const selectedEvent = useMemo(
    () => displayedEvents.find((item) => item.id === selectedEventId),
    [displayedEvents, selectedEventId]
  );

  useEffect(() => {
    if (selectedEvent?.clipDataUrl) setPreviewClip(selectedEvent.clipDataUrl);
  }, [selectedEvent]);

  return (
    <>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Recent Flagged Events (Live)</h3>
        <p className="muted">Auto-refresh every 3s. Last sync: {lastSync.toLocaleTimeString()}</p>
        <p className="muted">Only tagged events with evidence clips are shown.</p>
        {!clipEvents.length ? <p className="muted">No tagged clips yet. Start a live session at <code>/exam/live</code>.</p> : null}
        <table className="table">
          <thead>
            <tr>
              <th>Event</th>
              <th>Risk</th>
              <th>Confidence</th>
              <th>Timestamp</th>
              <th>Clip</th>
              <th>XAI Explanation</th>
            </tr>
          </thead>
          <tbody>
            {displayedEvents.map((event) => (
              <tr key={event.id}>
                <td>{event.type}</td>
                <td>
                  <span className={`badge ${event.riskLevel}`}>{event.riskLevel}</span>
                </td>
                <td>{Math.round(event.confidence * 100)}%</td>
                <td>{new Date(event.timestamp).toLocaleString()}</td>
                <td>
                  {event.clipDataUrl ? (
                    <button onClick={() => setPreviewClip(event.clipDataUrl!)}>View</button>
                  ) : (
                    <span className="muted">Unavailable</span>
                  )}
                </td>
                <td>{event.explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {previewClip ? (
          <div style={{ marginTop: 12 }}>
            <h3>Tagged Clip</h3>
            <video controls src={previewClip} style={{ width: "100%", borderRadius: 12 }} />
          </div>
        ) : null}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Challenge / Appeal an Event</h3>
        {!displayedEvents.length ? (
          <p className="muted">No events available yet.</p>
        ) : (
          <label className="muted" style={{ display: "block" }}>
            Select Event
            <select
              value={selectedEventId ?? ""}
              onChange={(e) => setSelectedEventId(e.target.value)}
              style={{ display: "block", marginTop: 6, width: "100%" }}
            >
              {displayedEvents.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.id} | {event.type} | {new Date(event.timestamp).toLocaleTimeString()}
                </option>
              ))}
            </select>
          </label>
        )}

        {selectedEvent ? (
          <div style={{ marginTop: 8 }}>
            <p className="muted">
              Selected: <code>{selectedEvent.id}</code> ({selectedEvent.type})
            </p>
            {selectedEvent.clipDataUrl ? (
              <video controls src={selectedEvent.clipDataUrl} style={{ width: "100%", borderRadius: 12, marginTop: 8 }} />
            ) : (
              <p className="muted">No clip available for this event.</p>
            )}
            <AppealForm eventId={selectedEvent.id} embedded />
          </div>
        ) : null}
      </section>
    </>
  );
}
