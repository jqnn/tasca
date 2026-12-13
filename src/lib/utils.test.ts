import { describe, expect, it } from "vitest";
import { initialsOf } from "~/lib/utils";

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
