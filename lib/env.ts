import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Cloudflare bindings (D1, secrets). Server-only: never import from a client component. */
export async function env(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function db(): Promise<D1Database> {
  return (await env()).DB;
}
