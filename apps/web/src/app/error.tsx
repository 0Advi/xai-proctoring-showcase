"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <section className="card" style={{ marginTop: 24 }}>
        <h3>Something went wrong</h3>
        <p className="muted">The showcase hit an unexpected error. Retry the view.</p>
        <button onClick={reset}>Retry</button>
      </section>
    </main>
  );
}
