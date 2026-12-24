import { TRPCClientError } from "@trpc/client";
import { describe, expect, it } from "vitest";
import { DEMO_RESTRICTED_MESSAGE } from "~/server/demo/config";
import { describeError, isRetryableError } from "~/lib/errors";

function serverError(data: Record<string, unknown>, message = "failed") {
  return new TRPCClientError(message, {
    result: { error: { message, code: -32603, data } } as never,
  });
}

describe("describeError", () => {
  it("tells an unexpected server error and its id", () => {
    expect(
      describeError(
        serverError({ code: "INTERNAL_SERVER_ERROR", errorId: "3F9A1C2B" }),
      ),
    ).toEqual({ cause: "server", id: "3F9A1C2B" });
  });

  it.each([
    ["UNAUTHORIZED", "session"],
    ["FORBIDDEN", "forbidden"],
    ["NOT_FOUND", "notFound"],
    ["BAD_REQUEST", "invalid"],
    ["TOO_MANY_REQUESTS", "rateLimited"],
  ])("maps %s to %s", (code, cause) => {
    expect(describeError(serverError({ code, errorId: null }))).toEqual({
      cause,
      id: null,
    });
  });

  it("recognises actions that are disabled in the demo", () => {
    expect(
      describeError(serverError({ code: "FORBIDDEN" }, DEMO_RESTRICTED_MESSAGE))
        .cause,
    ).toBe("demo");
  });

  it("tells a missing connection from an unreachable server", () => {
    const error = TRPCClientError.from(new TypeError("Failed to fetch"));
    expect(describeError(error, true).cause).toBe("network");
    expect(describeError(error, false).cause).toBe("offline");
  });

  it("shows the number under which Next.js logged an error", () => {
    const error = Object.assign(new Error("hidden"), { digest: "302499241" });
    expect(describeError(error, true)).toEqual({
      cause: "server",
      id: "302499241",
    });
    expect(
      describeError(Object.assign(new Error(), { digest: "NEXT_REDIRECT" })).id,
    ).toBeNull();
  });

  it("falls back to a server error", () => {
    expect(describeError(new Error("boom"), true).cause).toBe("server");
    expect(describeError(undefined, true).cause).toBe("server");
  });
});

describe("isRetryableError", () => {
  it("retries outages, but not a clear no", () => {
    expect(isRetryableError(serverError({ httpStatus: 500 }))).toBe(true);
    expect(isRetryableError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isRetryableError(serverError({ httpStatus: 403 }))).toBe(false);
    expect(isRetryableError(serverError({ httpStatus: 404 }))).toBe(false);
    expect(
      isRetryableError(
        serverError({ code: "TOO_MANY_REQUESTS", httpStatus: 429 }),
      ),
    ).toBe(false);
  });
});
