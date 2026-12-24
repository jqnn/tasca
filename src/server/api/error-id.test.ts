import { TRPCError } from "@trpc/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorIdOf, logServerError } from "~/server/api/error-id";

afterEach(() => vi.restoreAllMocks());

describe("errorIdOf", () => {
  it("gives the same error the same id, and other errors another one", () => {
    const error = new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const id = errorIdOf(error);
    expect(id).toMatch(/^[0-9A-F]{8}$/);
    expect(errorIdOf(error)).toBe(id);
    expect(
      errorIdOf(new TRPCError({ code: "INTERNAL_SERVER_ERROR" })),
    ).not.toBe(id);
  });

  it("gives expected errors no id", () => {
    expect(errorIdOf(new TRPCError({ code: "FORBIDDEN" }))).toBeNull();
  });
});

describe("logServerError", () => {
  it("logs unexpected errors with their id and skips expected ones", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

    logServerError(error, "team.findAll");
    logServerError(new TRPCError({ code: "NOT_FOUND" }), "team.find");

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]![0]).toContain(errorIdOf(error));
    expect(log.mock.calls[0]![0]).toContain("team.findAll");
  });
});
