import { describe, expect, it } from "vitest";
import { emptyReason } from "~/lib/empty-list";

const success = (any: boolean) => ({ status: "success" as const, any });

describe("emptyReason", () => {
  it("blames the search first", () => {
    expect(
      emptyReason({ query: " gym ", scope: "open", completed: success(true) }),
    ).toBe("noMatches");
  });

  it("tells finished work from a fresh start", () => {
    expect(
      emptyReason({ query: "", scope: "open", completed: success(true) }),
    ).toBe("allDone");
    expect(
      emptyReason({ query: "", scope: "open", completed: success(false) }),
    ).toBe("none");
    expect(
      emptyReason({ query: "", scope: "all", completed: success(false) }),
    ).toBe("none");
  });

  it("claims nothing it does not know", () => {
    expect(
      emptyReason({
        query: "",
        scope: "open",
        completed: { status: "pending", any: false },
      }),
    ).toBe("checking");
    expect(
      emptyReason({
        query: "",
        scope: "open",
        completed: { status: "error", any: false },
      }),
    ).toBe("noneOpen");
  });
});
