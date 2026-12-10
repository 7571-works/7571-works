/** Presentation only. Protocol kinds, mints and transaction payloads retain PT/YT. */
export function tokenLabel(value: string | null | undefined): string {
  return (value ?? "").replace(/\bPT\b/g, "Principal").replace(/\bYT\b/g, "Yield Rights");
}
