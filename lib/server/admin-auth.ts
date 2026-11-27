import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, env } from "@/lib/env";

const COOKIE = "adm";
const SESSION_HOURS = 12;
const MAX_FAILURES = 20; // per 15 minutes, across everyone
const enc = new TextEncoder();

async function hmac(keyMaterial: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(keyMaterial), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function adminPassword(): Promise<string> {
  const pw = (await env()).ADMIN_PASSWORD;
  if (!pw || pw.length < 8) throw new Error("ADMIN_PASSWORD is not set (or shorter than 8 characters)");
  return pw;
}

/** Signing key is derived from the password, so changing the password logs everyone out. */
async function sign(payload: string) {
  return b64(await hmac(`admin-session:${await adminPassword()}`, payload));
}

export async function isAdmin(): Promise<boolean> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [expires, sig] = raw.split(".");
  if (!expires || !sig || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  try {
    return equalBytes(enc.encode(sig), enc.encode(await sign(expires)));
  } catch {
    return false;
  }
}

/** Call at the top of every admin page, action and export. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function login(password: string): Promise<{ error?: string }> {
  const d = await db();
  const { n } = (await d
    .prepare("SELECT COUNT(*) AS n FROM admin_login_failures WHERE created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes')")
    .first<{ n: number }>()) ?? { n: 0 };
  if (n >= MAX_FAILURES) return { error: "Too many failed attempts. Try again in 15 minutes." };

  const real = await adminPassword();
  // Compare fixed-length digests so timing doesn't leak the password length or prefix.
  const ok = equalBytes(await hmac("cmp", password), await hmac("cmp", real));
  if (!ok) {
    await d.batch([
      d.prepare("INSERT INTO admin_login_failures DEFAULT VALUES"),
      d.prepare("DELETE FROM admin_login_failures WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')"),
    ]);
    return { error: "Wrong password." };
  }
  const expires = String(Date.now() + SESSION_HOURS * 3600_000);
  (await cookies()).set(COOKIE, `${expires}.${await sign(expires)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return {};
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
