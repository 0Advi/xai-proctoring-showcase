import { KpiCard } from "@/components/KpiCard";
import { Nav } from "@/components/Nav";
import { StudentEventCenter } from "@/components/StudentEventCenter";
import { api } from "@/lib/api";

export default async function StudentPage() {
  const [summary, events] = await Promise.all([api.summary(), api.events()]);

  return (
    <main>
      <header className="topbar">
        <div>
          <div className="brand">XAI Proctoring Showcase</div>
          <div className="muted">Student Dashboard (Demo)</div>
        </div>
        <Nav />
      </header>

      <section className="grid cols-4">
        <KpiCard label="Active Sessions" value={summary.activeSessions} hint="Real-time monitored" />
        <KpiCard label="Flags Today" value={summary.totalFlagsToday} hint="Across all exams" />
        <KpiCard label="Pending Appeals" value={summary.pendingAppeals} hint="Awaiting review" />
        <KpiCard label="Avg XAI Latency" value={`${summary.avgXaiLatencyMs} ms`} hint="Inference + explanation" />
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Start a Live Exam</h3>
        <p className="muted">
          Use <code>/exam/live</code> to activate camera proctoring. Tagged events from active sessions will appear below and
          can be challenged from this dashboard.
        </p>
      </section>

      <StudentEventCenter initialEvents={events} />
    </main>
  );
}
