import { Nav } from "@/components/Nav";
import { LiveExamProctoring } from "@/components/live/LiveExamProctoring";

export default function LiveExamPage() {
  return (
    <main>
      <header className="topbar">
        <div>
          <div className="brand">Live Exam Proctoring</div>
          <div className="muted">Camera activation, capture, tagging, and session lifecycle</div>
        </div>
        <Nav />
      </header>

      <LiveExamProctoring />
    </main>
  );
}
