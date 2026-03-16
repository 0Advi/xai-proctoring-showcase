import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main>
      <section className="card" style={{ marginTop: 24 }}>
        <h3>Page not found</h3>
        <p className="muted">The requested route does not exist in this showcase.</p>
        <Link href="/">Go to dashboard</Link>
      </section>
    </main>
  );
}
