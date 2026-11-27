import "server-only";
import { cookies } from "next/headers";
import { PARTICIPANT_COOKIE } from "@/lib/config";
import { normalizeCode } from "@/lib/codes";
import { getParticipantByCode, type Participant } from "./participant";

export async function setParticipantCookie(code: string) {
  (await cookies()).set(PARTICIPANT_COOKIE, code, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearParticipantCookie() {
  (await cookies()).delete(PARTICIPANT_COOKIE);
}

/** The participant identified by this browser's cookie, if any. */
export async function currentParticipant(): Promise<Participant | null> {
  const raw = (await cookies()).get(PARTICIPANT_COOKIE)?.value;
  const code = raw ? normalizeCode(raw) : null;
  return code ? getParticipantByCode(code) : null;
}
