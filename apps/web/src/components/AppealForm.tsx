"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { submitAppeal } from "@/lib/api";

export function AppealForm({
  eventId,
  embedded = false
}: {
  eventId: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [explanation, setExplanation] = useState("");
  const [state, setState] = useState<"idle" | "submitting" | "done" | "error">("idle");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!explanation.trim()) return;
    setState("submitting");
    try {
      await submitAppeal({
        eventId,
        studentName: "Demo Student",
        explanation: explanation.trim()
      });
      setExplanation("");
      setState("done");
      router.refresh();
    } catch {
      setState("error");
    }
  }

  return (
    <form onSubmit={onSubmit} className={embedded ? undefined : "card"} style={{ marginTop: embedded ? 8 : 16 }}>
      <h3>Submit Appeal (Demo)</h3>
      <p className="muted">Create a new appeal for event <code>{eventId}</code>.</p>
      <textarea
        value={explanation}
        onChange={(e) => setExplanation(e.target.value)}
        maxLength={500}
        rows={4}
        style={{ width: "100%", border: "1px solid var(--line)", borderRadius: 10, padding: 10 }}
        placeholder="Explain why this flag should be reviewed..."
      />
      <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
        <button type="submit" disabled={state === "submitting"}>
          {state === "submitting" ? "Submitting..." : "Submit Appeal"}
        </button>
        {state === "done" && <span className="muted" style={{ color: "var(--success)" }}>Appeal submitted.</span>}
        {state === "error" && <span className="muted" style={{ color: "#b91c1c" }}>Submission failed.</span>}
      </div>
    </form>
  );
}
