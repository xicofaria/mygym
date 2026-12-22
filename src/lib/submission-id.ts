/**
 * Names one intention to save, so that repeating a request whose answer was
 * lost finds the row it already wrote instead of adding another.
 */
export function newSubmissionId(): string {
  // Not `randomUUID`: it only exists on HTTPS, and saving must work wherever
  // the page itself opens, such as a phone reaching a dev server by IP.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function isSubmissionId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
}
