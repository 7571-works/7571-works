import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty">
      <h1>Market view not found.</h1>
      <Link className="button" href="/markets">
        Explore available markets
      </Link>
    </div>
  );
}
