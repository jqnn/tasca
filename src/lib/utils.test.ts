import { describe, expect, it } from "vitest";
import { initialsOf, pastOrNow } from "~/lib/utils";

describe("initialsOf", () => {
  it("takes the first and last word", () => {
    expect(initialsOf("Lena Krause")).toBe("LK");
    expect(initialsOf("Anna Maria Weber")).toBe("AW");
  });

  it("treats hyphens as word breaks", () => {
    expect(initialsOf("Demo-Benutzer")).toBe("DB");
    expect(initialsOf("Hans-Peter Müller")).toBe("HM");
  });

  it("falls back to the first two letters of a single word", () => {
    expect(initialsOf("admin")).toBe("AD");
    expect(initialsOf("  x ")).toBe("X");
  });
});

describe("pastOrNow", () => {
  const now = new Date("2026-07-25T12:00:00Z");

  it("keeps times in the past", () => {
    const past = new Date("2026-07-25T11:59:00Z");
    expect(pastOrNow(past, now)).toEqual(past);
    expect(pastOrNow("2026-07-25T11:59:00Z", now)).toEqual(past);
  });

  it("reads a time that is slightly ahead as now", () => {
    expect(pastOrNow(new Date("2026-07-25T12:00:17Z"), now)).toEqual(now);
  });
});
