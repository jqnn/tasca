import { describe, expect, it } from "vitest";
import { parseProjectView } from "~/lib/project-view";

describe("parseProjectView", () => {
  it("defaults to the list", () => {
    expect(parseProjectView(undefined)).toBe("list");
    expect(parseProjectView("")).toBe("list");
    expect(parseProjectView("kanban")).toBe("list");
  });

  it("keeps the board once chosen", () => {
    expect(parseProjectView("board")).toBe("board");
  });
});
