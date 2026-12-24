import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import { formatCount } from "~/lib/format-count";

describe("formatCount", () => {
  const en = createFormatter({ locale: "en-US" });
  const de = createFormatter({ locale: "de-DE" });

  it("keeps small numbers exact", () => {
    expect(formatCount(en, 0)).toBe("0");
    expect(formatCount(en, 999)).toBe("999");
  });

  it("rounds large numbers", () => {
    expect(formatCount(en, 12_345)).toBe("12.3K");
    expect(formatCount(en, 4_712_000)).toBe("4.7M");
    expect(formatCount(de, 4_712_000)).toBe("4,7\u00a0Mio.");
  });
});
