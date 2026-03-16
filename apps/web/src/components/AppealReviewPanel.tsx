"use client";

import type { Appeal } from "@xai/shared";
import { useState } from "react";
import { reviewAppeal } from "@/lib/api";

export function AppealReviewPanel({ initialAppeals }: { initialAppeals: Appeal[] }) {
  const [appeals, setAppeals] = useState(initialAppeals);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function updateStatus(id: string, status: "accepted" | "rejected") {
    setBusyId(id);
    try {
      const updated = await reviewAppeal(id, status);
      setAppeals((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } finally {
      setBusyId(null);
    }
  }

  if (appeals.length === 0) return <p className="muted">No appeals available.</p>;

  return (
    <div>
      {appeals.map((appeal) => (
        <div key={appeal.id} style={{ marginBottom: 14, borderBottom: "1px solid var(--line)", paddingBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong>{appeal.studentName}</strong>
            <span className={`badge ${appeal.status === "pending" ? "medium" : appeal.status === "accepted" ? "low" : "high"}`}>
              {appeal.status}
            </span>
          </div>
          <div className="muted">Event: {appeal.eventId}</div>
          <div className="muted" style={{ margin: "6px 0" }}>{appeal.explanation}</div>
          {appeal.status === "pending" && (
            <div style={{ display: "flex", gap: 8 }}>
              <button disabled={busyId === appeal.id} onClick={() => updateStatus(appeal.id, "accepted")}>Accept</button>
              <button disabled={busyId === appeal.id} onClick={() => updateStatus(appeal.id, "rejected")}>Reject</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
