"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section role="alert" className="panel">
      <h1>This page could not load</h1>
      <p>
        Reload the view to try again. A page error does not establish whether a
        transaction landed. If you submitted one, check its receipt before
        repeating it.
      </p>
      <button onClick={reset}>Try again</button>
      <a href="/markets">Return to markets</a>
    </section>
  );
}
