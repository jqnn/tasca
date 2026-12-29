import { describe, expect, it } from "vitest";
import { csvFile, csvNumber } from "~/lib/csv";

describe("csvFile", () => {
  it("uses the separator of the language and quotes where needed", () => {
    expect(csvFile([["a", "b;c", 'd "e"', "f\ng"]], "de-DE")).toBe(
      '\uFEFFa;"b;c";"d ""e""";"f\ng"\r\n',
    );
    expect(csvFile([["a", "b;c"], ["d,e"]], "en-US")).toBe(
      '\uFEFFa,b;c\r\n"d,e"\r\n',
    );
  });

  it("keeps spreadsheets from running typed text as a formula", () => {
    const cells = (values: string[]) =>
      csvFile([values], "de-DE").slice(1, -2).split(";");
    expect(
      cells(["=1+1", "@SUM(A1)", "+cmd|' /C calc'!A0", "-2+3", "\t=1"]),
    ).toEqual(["'=1+1", "'@SUM(A1)", "'+cmd|' /C calc'!A0", "'-2+3", "'\t=1"]);
    // ordinary values stay as they are
    expect(
      cells(["-5", "-5,25", "+49 30 1234567", "a=b", "2026-12-01", ""]),
    ).toEqual(["-5", "-5,25", "+49 30 1234567", "a=b", "2026-12-01", ""]);
  });
});

describe("csvNumber", () => {
  it("follows the language", () => {
    expect(csvNumber("1.5", "de-DE")).toBe("1,5");
    expect(csvNumber("1.5", "en-US")).toBe("1.5");
  });
});
