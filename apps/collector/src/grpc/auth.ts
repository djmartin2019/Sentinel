import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Returns a constant-time check for an `authorization: Bearer <token>` header. */
export function createTokenCheck(token: string): (header: unknown) => boolean {
  const expected = digest(`Bearer ${token}`);
  // Hashing makes both sides the same length, which timingSafeEqual requires.
  return (header) => typeof header === "string" && timingSafeEqual(digest(header), expected);
}
