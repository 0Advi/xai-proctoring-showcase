import { KpiCard } from "@/components/KpiCard";
import { Nav } from "@/components/Nav";
import { api } from "@/lib/api";

export default async function AdminPage() {
  const summary = await api.summary();

  return (
    <main>
      <header className="topbar">
        <div>
          <div className="brand">Admin Overview</div>
          <div className="muted">Platform health and governance signals</div>
        </div>
        <Nav />
      </header>

      <section className="grid cols-4">
        <KpiCard label="Total Active Sessions" value={summary.activeSessions} hint="Current concurrency" />
        <KpiCard label="Total Flags Today" value={summary.totalFlagsToday} hint="Detection output volume" />
        <KpiCard label="Open Appeals" value={summary.pendingAppeals} hint="Needs reviewer assignment" />
        <KpiCard label="Avg XAI Latency" value={`${summary.avgXaiLatencyMs} ms`} hint="Model + explanation SLA" />
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Deployment Snapshot</h3>
        <p className="muted">{"API Gateway -> Web App -> Streaming -> Kafka -> ML Detection -> XAI Processor -> PostgreSQL/S3"}</p>
      </section>
    </main>
  );
}
