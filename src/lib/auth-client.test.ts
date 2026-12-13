import { describe, expect, it, vi } from "vitest";
import { createTascaAuthClient } from "~/lib/auth-client";

/** A client that records each request instead of sending it. */
function recordingClient() {
  const requests: { method: string; path: string }[] = [];
  const client = createTascaAuthClient({
    baseURL: "http://tasca.test",
    fetchOptions: {
      customFetchImpl: vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(input instanceof Request ? input.url : input);
          requests.push({
            method: init?.method ?? "GET",
            path: url.pathname,
          });
          return Response.json({ ok: true });
        },
      ),
    },
  });
  return { client, requests };
}

describe("authClient", () => {
  // the server answers other methods with 405 (see createAuthRouteHandler)
  it("signs out with POST", async () => {
    const { client, requests } = recordingClient();

    await client.endSession();

    expect(requests).toEqual([
      { method: "POST", path: "/api/auth/end-session" },
    ]);
  });

  it("signs in with POST", async () => {
    const { client, requests } = recordingClient();

    await client.signIn.credentials({ username: "a", password: "b" });

    expect(requests).toEqual([
      { method: "POST", path: "/api/auth/sign-in/credentials" },
    ]);
  });

  it("reads the session with GET", async () => {
    const { client, requests } = recordingClient();

    await client.getSession();

    expect(requests).toEqual([
      { method: "GET", path: "/api/auth/get-session" },
    ]);
  });
});
