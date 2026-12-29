/**
 * The instructions of a step: plain text with line breaks, links and
 * commands to copy. Parsed into a small tree instead of HTML, so whatever
 * somebody writes can only ever become text, a web link or code. Client-safe.
 *
 * - `https://…` and `[text](https://…)` are links
 * - `` `code` `` is code, and a command to copy when alone on its line
 * - lines between ` ``` ` are a block of commands
 */
export type StepTextInline =
  | { type: "text"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "code"; text: string };

export type StepTextBlock =
  | { type: "text"; content: StepTextInline[] }
  /** Commands to copy. */
  | { type: "code"; text: string };

// these look at lines without the spaces around them
const FENCE = /^```[^\S\n]*[\w#+.-]*$/;
const FENCED_LINE = /^```(.+?)```$/;
const CODE_LINE = /^`([^`]+)`$/;

/** Code, a named link or a bare address; tried from left to right. */
const INLINE =
  /`([^`\n]+)`|\[([^[\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)|https?:\/\/[^\s<>"`]+/gi;

function isWebAddress(address: string) {
  try {
    const { protocol } = new URL(address);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Without punctuation that belongs to the sentence, not to the address. */
function trimAddress(address: string) {
  let opened = 0;
  let closed = 0;
  for (const char of address) {
    if (char === "(") opened++;
    else if (char === ")") closed++;
  }
  let end = address.length;
  while (end > 0) {
    const char = address[end - 1]!;
    if (char === ")" && closed > opened) closed--;
    else if (!".,;:!?'“”„‚‘’»«".includes(char)) break;
    end--;
  }
  return address.slice(0, end);
}

function parseInline(text: string): StepTextInline[] {
  const content: StepTextInline[] = [];
  let last = 0;
  const add = (from: number, to: number, item: StepTextInline) => {
    if (from > last) {
      content.push({ type: "text", text: text.slice(last, from) });
    }
    content.push(item);
    last = to;
  };

  for (const match of text.matchAll(INLINE)) {
    const [whole, code, label, target] = match;
    const from = match.index;
    if (code !== undefined) {
      add(from, from + whole.length, { type: "code", text: code });
      continue;
    }
    const address = target ?? trimAddress(whole);
    if (!isWebAddress(address)) continue;
    add(from, from + (target ? whole.length : address.length), {
      type: "link",
      text: label ?? address,
      url: address,
    });
  }
  if (last < text.length)
    content.push({ type: "text", text: text.slice(last) });
  return content;
}

/** Splits instructions into paragraphs of text and commands to copy. */
export function parseStepText(text: string): StepTextBlock[] {
  const blocks: StepTextBlock[] = [];
  let lines: string[] = [];
  /** Lines of the open block of commands. */
  let commands: string[] | null = null;

  const endText = () => {
    // blank lines around blocks are spacing already
    const paragraph = lines
      .join("\n")
      .replace(/^(?:[^\S\n]*\n)+/, "")
      .trimEnd();
    if (paragraph !== "") {
      blocks.push({ type: "text", content: parseInline(paragraph) });
    }
    lines = [];
  };
  const addCode = (code: string) => {
    endText();
    if (code.trim() !== "") blocks.push({ type: "code", text: code });
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (commands) {
      if (FENCE.test(trimmed)) {
        addCode(commands.join("\n"));
        commands = null;
      } else {
        commands.push(line);
      }
      continue;
    }
    if (FENCE.test(trimmed)) {
      commands = [];
      continue;
    }
    const code = FENCED_LINE.exec(trimmed)?.[1] ?? CODE_LINE.exec(trimmed)?.[1];
    if (code !== undefined) addCode(code.trim());
    else lines.push(line);
  }
  // somebody forgot the end of the block
  if (commands) addCode(commands.join("\n"));
  endText();
  return blocks;
}

/** Whether a text has links or commands, so it looks different than typed. */
export function hasStepTextMarks(text: string) {
  return parseStepText(text).some(
    (block) =>
      block.type === "code" ||
      block.content.some((item) => item.type !== "text"),
  );
}

function flatten(blocks: StepTextBlock[], withAddresses: boolean) {
  return blocks.map((block) =>
    block.type === "code"
      ? block.text
      : block.content
          .map((item) =>
            item.type === "link" && withAddresses && item.text !== item.url
              ? `${item.text} (${item.url})`
              : item.text,
          )
          .join(""),
  );
}

/** Without any marks, e.g. on paper: links show their address. */
export function plainStepText(text: string) {
  return flatten(parseStepText(text), true).join("\n");
}

/** Everything on one line, e.g. in a table. */
export function stepTextSummary(text: string) {
  return flatten(parseStepText(text), false)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
