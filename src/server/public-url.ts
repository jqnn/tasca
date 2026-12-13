import "server-only";

import { headers } from "next/headers";
import { env } from "~/env";

/**
 * Public origin of this tasca instance, e.g. `https://tasca.example.com`:
 * `AUTH_URL` when configured, otherwise derived from the request (honouring
 * the `X-Forwarded-*` headers of a reverse proxy).
 */
export async function getPublicOrigin(): Promise<string> {
  const configured = env.AUTH_URL ?? env.NEXTAUTH_URL;
  if (configured) return new URL(configured).origin;

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (host.startsWith("localhost") || host.startsWith("127.")
      ? "http"
      : "https");
  return `${protocol}://${host}`;
}
