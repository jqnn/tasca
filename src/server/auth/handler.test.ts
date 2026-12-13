import { describe, expect, it, vi } from "vitest";

import {
  createAuthRouteHandler,
  isHttpsRequest,
  withSecureCookies,
} from "~/server/auth/handler";

const COOKIE = "tasca.session_token=abc; Max-Age=43200; Path=/; HttpOnly";

function upstream() {
  return vi.fn(async () => {
    const headers = new Headers();
    headers.append("set-cookie", COOKIE);
    headers.append("set-cookie", "other=1; Path=/; Secure");
    return new Response("{}", { status: 200, headers });
  });
}

function route(options: { configuredURL?: string; trust?: boolean } = {}) {
  const handler = upstream();
  const handle = createAuthRouteHandler(handler, {
    endpoints: { "/get-session": "GET", "/sign-out": "POST" },
    configuredURL: options.configuredURL,
    trustProxyHeaders: options.trust ?? true,
  });
  return { handler, handle };
}

describe("auth route handler", () => {
  it("passes listed endpoints on", async () => {
    const { handler, handle } = route();
    const response = await handle(
      new Request("http://localhost/api/auth/get-session"),
    );
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("hides every other Better Auth endpoint", async () => {
    const { handler, handle } = route();
    for (const path of ["/update-user", "/sign-in/email", "/sign-up/email"]) {
      const response = await handle(
        new Request(`http://localhost/api/auth${path}`, { method: "POST" }),
      );
      expect(response.status).toBe(404);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects the wrong method", async () => {
    const { handler, handle } = route();
    const response = await handle(
      new Request("http://localhost/api/auth/sign-out"),
    );
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST");
    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps cookies as they are over plain HTTP", async () => {
    const { handle } = route();
    const response = await handle(
      new Request("http://intranet/api/auth/get-session"),
    );
    expect(response.headers.getSetCookie()[0]).toBe(COOKIE);
  });

  it("marks cookies Secure over HTTPS", async () => {
    const { handle } = route();
    const response = await handle(
      new Request("http://app/api/auth/get-session", {
        headers: { "x-forwarded-proto": "https" },
      }),
    );
    expect(response.headers.getSetCookie()).toEqual([
      `${COOKIE}; Secure`,
      "other=1; Path=/; Secure",
    ]);
  });

  it("leaves Secure to Better Auth when AUTH_URL is set", async () => {
    const { handle } = route({ configuredURL: "http://tasca.local" });
    const response = await handle(
      new Request("https://tasca.local/api/auth/get-session"),
    );
    expect(response.headers.getSetCookie()[0]).toBe(COOKIE);
  });
});

describe("auth route handler hook", () => {
  it("sends the response of beforeHandle instead", async () => {
    const handler = upstream();
    const beforeHandle = vi.fn(async (_request: Request, path: string) =>
      path === "/sign-out" ? new Response(null, { status: 429 }) : null,
    );
    const handle = createAuthRouteHandler(handler, {
      endpoints: { "/get-session": "GET", "/sign-out": "POST" },
      configuredURL: undefined,
      trustProxyHeaders: true,
      beforeHandle,
    });

    const rejected = await handle(
      new Request("http://localhost/api/auth/sign-out", { method: "POST" }),
    );
    expect(rejected.status).toBe(429);
    expect(handler).not.toHaveBeenCalled();

    const passed = await handle(
      new Request("http://localhost/api/auth/get-session"),
    );
    expect(passed.status).toBe(200);
    expect(beforeHandle).toHaveBeenCalledTimes(2);
  });
});

describe("isHttpsRequest", () => {
  const behindProxy = new Request("http://app/", {
    headers: { "x-forwarded-proto": "https, http" },
  });

  it("uses X-Forwarded-Proto only when trusted", () => {
    expect(isHttpsRequest(behindProxy, true)).toBe(true);
    expect(isHttpsRequest(behindProxy, false)).toBe(false);
  });

  it("falls back to the request URL", () => {
    expect(isHttpsRequest(new Request("https://app/"), true)).toBe(true);
    expect(isHttpsRequest(new Request("http://app/"), true)).toBe(false);
  });
});

describe("withSecureCookies", () => {
  it("keeps status and body", async () => {
    const response = withSecureCookies(
      new Response("body", {
        status: 201,
        headers: { "set-cookie": COOKIE, "x-extra": "1" },
      }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("x-extra")).toBe("1");
    expect(await response.text()).toBe("body");
  });
});
