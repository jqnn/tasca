import "server-only";

import {
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from "pdf-lib";

/**
 * Everything the PDF of a process shows, already translated and formatted.
 * Kept free of tasca's data model so the layout can be tested on its own.
 */
export type ProcessReport = {
  title: string;
  subtitle: string;
  /** Label/value rows below the title (status, dates, people). */
  meta: { label: string; value: string }[];
  fieldsTitle: string;
  fields: { label: string; value: string }[];
  stepsTitle: string;
  steps: {
    title: string;
    description: string;
    state: "done" | "open" | "skipped";
    /** e.g. who completed the step and when. */
    meta: string | null;
    note: string | null;
  }[];
  /** e.g. "2 steps did not apply". */
  stepsHint: string | null;
  signature: {
    title: string;
    /** PNG; `null` when not signed yet. */
    image: Buffer | null;
    emptyText: string;
    /** Below the signature: who signed and when, and what to know about it. */
    notes: string[];
  } | null;
  /** Footer of each page, e.g. "Created with tasca … · Page 1 of 2". */
  footer: (page: number, pages: number) => string;
};

const PAGE = { width: 595.28, height: 841.89 }; // A4
const MARGIN = { x: 56, top: 56, bottom: 64 };
const CONTENT_WIDTH = PAGE.width - 2 * MARGIN.x;

const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.42, 0.42, 0.46);
const RULE = rgb(0.85, 0.85, 0.88);
const ACCENT = rgb(0.13, 0.45, 0.33);
const NOTE_BG = rgb(0.96, 0.96, 0.97);

/** Characters the standard PDF fonts (WinAnsi) can encode besides Latin-1. */
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".split(""));

/**
 * Makes text printable with the standard fonts: accents are dropped where
 * the character is not available ("ő" → "o"), anything else becomes "?".
 */
export function toWinAnsi(text: string) {
  let result = "";
  for (const char of text.normalize("NFC")) {
    const code = char.codePointAt(0)!;
    if (char === "\t") {
      result += " ";
    } else if (
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      WIN_ANSI_EXTRA.has(char)
    ) {
      result += char;
    } else if (char === "\n") {
      result += "\n";
    } else {
      const base = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      result += /^[\x20-\x7e]+$/.test(base) ? base : "?";
    }
  }
  return result;
}

/** Splits text into lines of at most `width` points (keeps line breaks). */
export function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  width: number,
) {
  const lines: string[] = [];
  for (const paragraph of toWinAnsi(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(/ +/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // a single word wider than the line is broken by characters
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (
          cut > 1 &&
          font.widthOfTextAtSize(rest.slice(0, cut), size) > width
        ) {
          cut--;
        }
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

class Layout {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];

  constructor(
    private doc: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
  ) {
    this.addPage();
  }

  addPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.y = PAGE.height - MARGIN.top;
  }

  /** Starts a new page unless `height` more points fit on this one. */
  ensure(height: number) {
    if (this.y - height < MARGIN.bottom) this.addPage();
  }

  gap(points: number) {
    this.y -= points;
  }

  text(
    text: string,
    options: {
      size?: number;
      font?: PDFFont;
      color?: ReturnType<typeof rgb>;
      x?: number;
      width?: number;
      lineGap?: number;
    } = {},
  ) {
    const size = options.size ?? 10;
    const font = options.font ?? this.regular;
    const x = options.x ?? MARGIN.x;
    const width = options.width ?? CONTENT_WIDTH - (x - MARGIN.x);
    const lineHeight = size * 1.35 + (options.lineGap ?? 0);
    for (const line of wrapText(text, font, size, width)) {
      this.ensure(lineHeight);
      this.y -= lineHeight;
      this.page.drawText(line, {
        x,
        y: this.y + (lineHeight - size) / 2 + 1,
        size,
        font,
        color: options.color ?? INK,
      });
    }
  }

  rule() {
    this.ensure(8);
    this.y -= 4;
    this.page.drawLine({
      start: { x: MARGIN.x, y: this.y },
      end: { x: PAGE.width - MARGIN.x, y: this.y },
      thickness: 0.75,
      color: RULE,
    });
    this.y -= 4;
  }

  /**
   * A section heading. It never ends a page: `next` is the height of what
   * has to follow it there, by default the first lines of the section.
   */
  heading(text: string, next = 40) {
    this.ensure(40 + next);
    this.gap(14);
    this.text(text, { size: 13, font: this.bold });
    this.rule();
  }
}

/** A small box: ticked for done steps, crossed out for skipped ones. */
function drawCheckbox(
  page: PDFPage,
  x: number,
  y: number,
  state: "done" | "open" | "skipped",
) {
  const size = 10;
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    borderColor: state === "done" ? ACCENT : MUTED,
    borderWidth: 1,
    color: state === "done" ? ACCENT : undefined,
  });
  if (state === "done") {
    page.drawLine({
      start: { x: x + 2.2, y: y + 5.2 },
      end: { x: x + 4.3, y: y + 2.8 },
      thickness: 1.4,
      color: rgb(1, 1, 1),
    });
    page.drawLine({
      start: { x: x + 4.3, y: y + 2.8 },
      end: { x: x + 8, y: y + 7.6 },
      thickness: 1.4,
      color: rgb(1, 1, 1),
    });
  } else if (state === "skipped") {
    page.drawLine({
      start: { x: x + 2.5, y: y + size / 2 },
      end: { x: x + size - 2.5, y: y + size / 2 },
      thickness: 1.2,
      color: MUTED,
    });
  }
}

/** Renders the report as an A4 PDF. */
export async function renderProcessPdf(report: ProcessReport) {
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(report.title));
  doc.setSubject(toWinAnsi(report.subtitle));
  doc.setCreator("tasca");
  doc.setProducer("tasca");

  const layout = new Layout(
    doc,
    await doc.embedFont(StandardFonts.Helvetica),
    await doc.embedFont(StandardFonts.HelveticaBold),
  );

  // title
  layout.text(report.title, { size: 20, font: layout.bold });
  layout.text(report.subtitle, { size: 11, color: MUTED });
  layout.gap(10);

  const labelWidth = 130;
  const row = (label: string, value: string) => {
    const start = layout.y;
    const page = layout.page;
    layout.text(label, { color: MUTED, width: labelWidth - 10 });
    const labelEnd = layout.y;
    // values start next to their label, on the label's page
    if (layout.page === page) layout.y = start;
    layout.text(value || "–", { x: MARGIN.x + labelWidth });
    if (layout.page === page) layout.y = Math.min(layout.y, labelEnd);
    layout.gap(3);
  };

  for (const item of report.meta) row(item.label, item.value);

  if (report.fields.length > 0) {
    layout.heading(report.fieldsTitle);
    for (const field of report.fields) row(field.label, field.value);
  }

  layout.heading(report.stepsTitle);
  const indent = MARGIN.x + 34;
  report.steps.forEach((step, index) => {
    layout.ensure(30);
    layout.gap(4);
    const top = layout.y;
    layout.page.drawText(`${index + 1}.`, {
      x: MARGIN.x,
      y: top - 11,
      size: 10,
      font: layout.regular,
      color: MUTED,
    });
    drawCheckbox(layout.page, MARGIN.x + 16, top - 12, step.state);
    layout.text(step.title, {
      x: indent,
      font: layout.bold,
      color: step.state === "skipped" ? MUTED : INK,
    });
    if (step.description.trim()) {
      layout.text(step.description, { x: indent, size: 9, color: MUTED });
    }
    if (step.meta) {
      layout.text(step.meta, { x: indent, size: 8.5, color: MUTED });
    }
    if (step.note) {
      const lines = wrapText(step.note, layout.regular, 9, CONTENT_WIDTH - 50);
      const height = lines.length * 9 * 1.35 + 8;
      layout.ensure(Math.min(height, 200));
      layout.gap(3);
      if (height <= layout.y - MARGIN.bottom) {
        layout.page.drawRectangle({
          x: indent - 6,
          y: layout.y - height,
          width: CONTENT_WIDTH - (indent - MARGIN.x) + 6,
          height,
          color: NOTE_BG,
        });
      }
      layout.gap(4);
      layout.text(step.note, { x: indent, size: 9, width: CONTENT_WIDTH - 50 });
      layout.gap(4);
    }
    layout.gap(4);
  });
  if (report.stepsHint) {
    layout.gap(4);
    layout.text(report.stepsHint, { size: 9, color: MUTED });
  }

  if (report.signature) {
    if (report.signature.image) {
      const image = await doc.embedPng(report.signature.image);
      const scale = Math.min(260 / image.width, 110 / image.height, 1);
      const width = image.width * scale;
      const height = image.height * scale;
      // stays together with what is said about it, up to two lines per note
      layout.heading(
        report.signature.title,
        height + 14 + report.signature.notes.length * 2 * 9 * 1.35,
      );
      layout.gap(height + 6);
      layout.page.drawImage(image, {
        x: MARGIN.x,
        y: layout.y,
        width,
        height,
      });
      layout.page.drawLine({
        start: { x: MARGIN.x, y: layout.y - 2 },
        end: { x: MARGIN.x + 260, y: layout.y - 2 },
        thickness: 0.75,
        color: MUTED,
      });
      layout.gap(8);
    } else {
      layout.heading(report.signature.title);
      layout.text(report.signature.emptyText, { color: MUTED });
    }
    for (const note of report.signature.notes) {
      layout.text(note, { size: 9, color: MUTED });
    }
  }

  // footers, now that the page count is known
  const pages = layout.pages.length;
  layout.pages.forEach((page, index) => {
    const text = toWinAnsi(report.footer(index + 1, pages));
    page.drawText(text, {
      x: MARGIN.x,
      y: MARGIN.bottom / 2,
      size: 8,
      font: layout.regular,
      color: MUTED,
    });
  });

  return doc.save();
}
