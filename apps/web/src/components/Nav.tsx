import Link from "next/link";

export function Nav() {
  return (
    <div className="nav">
      <Link href="/">Student</Link>
      <Link href="/exam/live">Live Exam</Link>
      <Link href="/proctor">Proctor</Link>
      <Link href="/admin">Admin</Link>
      <Link href="/architecture">Architecture</Link>
    </div>
  );
}
