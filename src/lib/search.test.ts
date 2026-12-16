import { describe, expect, it } from "vitest";
import {
  processSearchSummary,
  SEARCH_WORDS_MAX,
  searchWords,
} from "~/lib/search";

describe("searchWords", () => {
  it("splits on whitespace and drops duplicates", () => {
    expect(searchWords("  srv-01   Berlin srv-01 berlin ")).toEqual([
      "srv-01",
      "Berlin",
    ]);
  });

  it("keeps at most SEARCH_WORDS_MAX words", () => {
    expect(searchWords("a b c d e f g")).toHaveLength(SEARCH_WORDS_MAX);
  });
});

describe("processSearchSummary", () => {
  const process = {
    template: { name: "Server setup" },
    InstanceField: [
      { id: 2, label: "Location", value: "Berlin", order: 2 },
      { id: 1, label: "Hostname", value: " srv-01 ", order: 1 },
      { id: 3, label: "Notes", value: "", order: 3 },
    ],
  };

  it("uses the first filled-in field as title", () => {
    expect(processSearchSummary(process, ["srv"])).toEqual({
      title: "srv-01",
      match: null,
    });
  });

  it("names another field that matched", () => {
    expect(processSearchSummary(process, ["BERL"]).match).toEqual({
      label: "Location",
      value: "Berlin",
    });
  });

  it("falls back to the template name", () => {
    expect(
      processSearchSummary({ ...process, InstanceField: [] }, ["server"]),
    ).toEqual({ title: "Server setup", match: null });
  });
});
