import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  renderProcessPdf,
  toWinAnsi,
  wrapText,
  type ProcessReport,
} from "~/server/pdf/process-pdf";
import { blackenSignature } from "~/server/pdf/signature-ink";
import { createDemoSignature } from "~/server/demo/signature";

const demoPng = () =>
  Buffer.from(createDemoSignature().split(",")[1]!, "base64");

/** The unfiltered RGBA pixels of a PNG written by `blackenSignature`. */
function pixelsOf(png: Buffer) {
  const width = png.readUInt32BE(16);
  const idatLength = png.readUInt32BE(33);
  const raw = inflateSync(png.subarray(41, 41 + idatLength));
  return { width, raw };
}

describe("toWinAnsi", () => {
  it("keeps German text and replaces what the fonts cannot print", () => {
    expect(toWinAnsi("Prüfung für Größe – 5 €")).toBe(
      "Prüfung für Größe – 5 €",
    );
    // ó is Latin-1; ź and ő drop their accents; Ł has no base letter
    expect(toWinAnsi("Łódź ő")).toBe("?ódz o");
    expect(toWinAnsi("ok ✅ 漢")).toBe("ok ? ?");
  });
});

describe("wrapText", () => {
  it("wraps long text and keeps line breaks", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const lines = wrapText(`${"word ".repeat(40)}\nnext`, font, 10, 200);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.at(-1)).toBe("next");
    for (const line of lines) {
      expect(font.widthOfTextAtSize(line, 10)).toBeLessThanOrEqual(200);
    }
  });

  it("breaks words that are wider than the line", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const lines = wrapText("x".repeat(200), font, 10, 100);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join("")).toBe("x".repeat(200));
  });
});

describe("blackenSignature", () => {
  it("turns the ink black and keeps the transparency", () => {
    const png = blackenSignature(demoPng());
    const { width, raw } = pixelsOf(png);
    // counted instead of asserted per byte: one `expect` per pixel is slow
    let inked = 0;
    let coloured = 0;
    for (let i = 0; i < raw.length; i++) {
      if (i % (width * 4 + 1) === 0) continue; // filter byte
      const channel = (i - Math.floor(i / (width * 4 + 1)) - 1) % 4;
      if (channel === 3) {
        if (raw[i]! > 0) inked++;
      } else if (raw[i] !== 0) {
        coloured++;
      }
    }
    expect(coloured).toBe(0);
    expect(inked).toBeGreaterThan(100);
  });

  it("returns anything that is not an RGBA PNG unchanged", () => {
    const junk = Buffer.from("not a png");
    expect(blackenSignature(junk)).toBe(junk);
  });
});

describe("renderProcessPdf", () => {
  const report: ProcessReport = {
    title: "PC-0142",
    subtitle: "Arbeitsplatz-PC einrichten",
    meta: [{ label: "Status", value: "Abgeschlossen" }],
    fieldsTitle: "Angaben",
    fields: [{ label: "Gerätetyp", value: "Laptop" }],
    stepsTitle: "Schritte",
    steps: Array.from({ length: 40 }, (_, index) => ({
      title: `Schritt ${index + 1} – prüfen 🚀`,
      description: "Gehäuse, Display und Kabel prüfen.",
      state: index % 3 === 0 ? "done" : index % 3 === 1 ? "skipped" : "open",
      meta: "Erledigt von Lena am 12.12.2026",
      note: index === 2 ? "Seriennummer: 5CG1234XYZ\nzweite Zeile" : null,
    })),
    stepsHint: "1 Schritt entfiel.",
    signature: {
      title: "Unterschrift",
      image: blackenSignature(demoPng()),
      emptyText: "Noch nicht unterschrieben.",
    },
    footer: (page, pages) => `Seite ${page} von ${pages}`,
  };

  it("renders a multi-page PDF with the signature", async () => {
    const bytes = await renderProcessPdf(report);
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toBe("PC-0142");
  });

  it("renders processes without fields, steps or signature", async () => {
    const bytes = await renderProcessPdf({
      ...report,
      fields: [],
      steps: [],
      stepsHint: null,
      signature: null,
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
