import { describe, expect, it } from "vitest";
import {
  hasStepTextMarks,
  parseStepText,
  plainStepText,
  stepTextSummary,
} from "~/lib/step-text";

/** The only block of a text without commands on their own line. */
function inline(text: string) {
  const blocks = parseStepText(text);
  expect(blocks).toHaveLength(1);
  const block = blocks[0]!;
  if (block.type !== "text") throw new Error("expected a text block");
  return block.content;
}

describe("parseStepText", () => {
  it("keeps plain text and its line breaks as they are", () => {
    expect(inline("Gehäuse prüfen.\nDann: *Kabel* & <b>Display</b>")).toEqual([
      {
        type: "text",
        text: "Gehäuse prüfen.\nDann: *Kabel* & <b>Display</b>",
      },
    ]);
    expect(parseStepText("")).toEqual([]);
    expect(parseStepText(" \n\n ")).toEqual([]);
  });

  it("finds addresses and leaves the punctuation around them alone", () => {
    expect(
      inline("Siehe https://wiki.example.com/pc?id=1&x=2, danach weiter."),
    ).toEqual([
      { type: "text", text: "Siehe " },
      {
        type: "link",
        text: "https://wiki.example.com/pc?id=1&x=2",
        url: "https://wiki.example.com/pc?id=1&x=2",
      },
      { type: "text", text: ", danach weiter." },
    ]);
    expect(inline("(http://intranet/a_(b)).")).toEqual([
      { type: "text", text: "(" },
      {
        type: "link",
        text: "http://intranet/a_(b)",
        url: "http://intranet/a_(b)",
      },
      { type: "text", text: ")." },
    ]);
  });

  it("links a text to an address", () => {
    expect(
      inline(
        "Nach der [Anleitung im Wiki](https://wiki.example.com/a_(b)) vorgehen",
      ),
    ).toEqual([
      { type: "text", text: "Nach der " },
      {
        type: "link",
        text: "Anleitung im Wiki",
        url: "https://wiki.example.com/a_(b)",
      },
      { type: "text", text: " vorgehen" },
    ]);
  });

  it("never links anything but web addresses", () => {
    for (const text of [
      "[Klick](javascript:alert(1))",
      "javascript:alert(1)",
      "[Klick](data:text/html,x)",
      "[Datei](file:///etc/passwd)",
      "[Klick](//example.com)",
      "https://",
      "http:// example.com",
    ]) {
      expect(inline(text)).toEqual([{ type: "text", text }]);
    }
  });

  it("marks code and looks for nothing inside of it", () => {
    expect(inline("Mit `ping https://example.com` testen")).toEqual([
      { type: "text", text: "Mit " },
      { type: "code", text: "ping https://example.com" },
      { type: "text", text: " testen" },
    ]);
    // a single backtick is just a character
    expect(inline("5` lang")).toEqual([{ type: "text", text: "5` lang" }]);
  });

  it("makes a command on its own line a block", () => {
    expect(
      parseStepText(
        "Cache leeren:\n\n  `ipconfig /flushdns`  \n\nNeu starten.",
      ),
    ).toEqual([
      { type: "text", content: [{ type: "text", text: "Cache leeren:" }] },
      { type: "code", text: "ipconfig /flushdns" },
      { type: "text", content: [{ type: "text", text: "Neu starten." }] },
    ]);
    // two commands in one line stay in their line
    expect(inline("`a` `b`")).toHaveLength(3);
  });

  it("reads blocks of several lines, with any line breaks", () => {
    expect(
      parseStepText(
        "Ausführen:\r\n```powershell\r\nGet-Service\r\n\r\n  | Sort\r\n```\r\nFertig",
      ),
    ).toEqual([
      { type: "text", content: [{ type: "text", text: "Ausführen:" }] },
      { type: "code", text: "Get-Service\n\n  | Sort" },
      { type: "text", content: [{ type: "text", text: "Fertig" }] },
    ]);
    // written in one line, or never closed
    expect(parseStepText("```apt update```")).toEqual([
      { type: "code", text: "apt update" },
    ]);
    expect(parseStepText("```\na\nb")).toEqual([
      { type: "code", text: "a\nb" },
    ]);
    // nothing to copy
    expect(parseStepText("```\n\n```")).toEqual([]);
  });

  it("stays fast for hostile text", () => {
    const started = performance.now();
    for (const text of [
      "[".repeat(10_000),
      "[a](https://".repeat(800),
      `https://a${")".repeat(9_900)}`,
      `https://a${"(".repeat(9_900)}`,
      "`".repeat(10_000),
      "`a".repeat(5_000),
      `[x](https://a${"(b".repeat(4_900)}`,
      `a${" ".repeat(9_900)}b`,
      `\`\`\`${" ".repeat(9_900)}a b`,
      `${" \n".repeat(4_900)}x`,
    ]) {
      parseStepText(text);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("hasStepTextMarks", () => {
  it("tells whether a text looks different than typed", () => {
    expect(hasStepTextMarks("Gehäuse prüfen.\nDann den Deckel.")).toBe(false);
    expect(hasStepTextMarks("")).toBe(false);
    expect(hasStepTextMarks("Siehe https://wiki.example.com")).toBe(true);
    expect(hasStepTextMarks("mit `-t` prüfen")).toBe(true);
    expect(hasStepTextMarks("Dann:\n`ping srv01`")).toBe(true);
  });
});

describe("plainStepText", () => {
  it("writes links out and drops the marks", () => {
    expect(
      plainStepText(
        "Nach der [Anleitung](https://wiki.example.com/a) oder https://b.example.com\n`ping srv01`\nmit `-t` prüfen",
      ),
    ).toBe(
      "Nach der Anleitung (https://wiki.example.com/a) oder https://b.example.com\nping srv01\nmit -t prüfen",
    );
    expect(plainStepText("ohne\nalles")).toBe("ohne\nalles");
  });
});

describe("stepTextSummary", () => {
  it("puts everything on one line", () => {
    expect(
      stepTextSummary(
        "Nach der [Anleitung](https://wiki.example.com/a)\n\n```\nping srv01\nexit\n```\nFertig",
      ),
    ).toBe("Nach der Anleitung ping srv01 exit Fertig");
  });
});
