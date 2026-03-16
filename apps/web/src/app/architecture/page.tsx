import { Nav } from "@/components/Nav";

export default function ArchitecturePage() {
  return (
    <main>
      <header className="topbar">
        <div>
          <div className="brand">Architecture Docs</div>
          <div className="muted">Detailed blueprint and Mermaid diagrams</div>
        </div>
        <Nav />
      </header>

      <section className="grid cols-2">
        <article className="card">
          <h3>Complete Architecture</h3>
          <p className="muted">End-to-end stack, components, data flow, DB schema, APIs, ML/XAI pipeline, and deployment.</p>
          <p className="muted">
            <code>xai-proctoring-architecture.md</code>
          </p>
        </article>

        <article className="card">
          <h3>Visual Diagrams</h3>
          <p className="muted">Mermaid diagrams for runtime sequence, ERD, Kafka topics, and AWS deployment layout.</p>
          <p className="muted">
            <code>xai-proctoring-diagrams.md</code>
          </p>
        </article>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Showcase Scope</h3>
        <p className="muted">This demo focuses on user journeys and explainability outcomes, backed by a mock API for consistent presentations.</p>
      </section>
    </main>
  );
}
