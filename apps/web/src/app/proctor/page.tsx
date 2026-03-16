import { Nav } from "@/components/Nav";
import { AppealReviewPanel } from "@/components/AppealReviewPanel";
import { LiveProctorMonitor } from "@/components/live/LiveProctorMonitor";
import { api } from "@/lib/api";

export default async function ProctorPage() {
  const [sessions, events, appeals] = await Promise.all([api.sessions(), api.events(), api.appeals()]);

  return (
    <main>
      <header className="topbar">
        <div>
          <div className="brand">Proctor Operations</div>
          <div className="muted">Live sessions and appeal queue</div>
        </div>
        <Nav />
      </header>

      <LiveProctorMonitor initialSessions={sessions} initialEvents={events} />

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Pending Appeals</h3>
        <AppealReviewPanel initialAppeals={appeals} />
      </section>
    </main>
  );
}
