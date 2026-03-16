export function KpiCard({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <article className="card">
      <h3>{label}</h3>
      <div className="kpi">{value}</div>
      <div className="muted">{hint}</div>
    </article>
  );
}
