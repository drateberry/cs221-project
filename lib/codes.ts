import { randomInt } from "./random";

// No 0/O, 1/I/L, so codes survive being read aloud or copied by hand.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Personal resume code, e.g. "K7P-4QX-9MZ" (~44 bits of randomness). */
export function newParticipantCode(): string {
  const chars = Array.from({ length: 9 }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return `${chars.slice(0, 3).join("")}-${chars.slice(3, 6).join("")}-${chars.slice(6).join("")}`;
}

/** Normalise a user-typed code (case, spaces, dashes). Returns null if it can't be a valid code. */
export function normalizeCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== 9 || [...s].some((ch) => !ALPHABET.includes(ch))) return null;
  return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
}
