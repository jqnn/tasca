"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CopyButton } from "~/components/copy-button";
import { parseStepText, type StepTextInline } from "~/lib/step-text";

/**
 * A command, wrapped between its words only. Browsers would also break it after
 * a hyphen, and "-" at the end of a line does not look like part of "-Restart".
 */
function Command({ text }: { text: string }) {
  return text.split(/(\s+)/).map((part, index) =>
    part.trim() === "" ? (
      part
    ) : (
      // only what is longer than a whole line breaks within
      <span key={index} className="inline-block max-w-full">
        {part}
      </span>
    ),
  );
}

function Inline({ item }: { item: StepTextInline }) {
  switch (item.type) {
    case "text":
      return item.text;
    case "code":
      return (
        <code className="bg-muted text-foreground rounded-sm px-1 py-0.5 font-mono text-[0.9em]">
          <Command text={item.text} />
        </code>
      );
    case "link":
      return (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          // a named link does not show where it leads
          title={item.text === item.url ? undefined : item.url}
          className="text-primary focus-visible:ring-ring/50 rounded-sm underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-[3px]"
        >
          {item.text}
        </a>
      );
  }
}

/** The instructions of a step, with their links and commands to copy. */
export function StepText({ id, text }: { id?: string; text: string }) {
  const t = useTranslations("components.stepText");
  const blocks = React.useMemo(() => parseStepText(text), [text]);

  return (
    <div
      id={id}
      className="text-muted-foreground flex flex-col gap-2 text-sm wrap-anywhere"
    >
      {blocks.map((block, index) =>
        block.type === "text" ? (
          <p key={index} className="text-pretty whitespace-pre-wrap">
            {block.content.map((item, position) => (
              <Inline key={position} item={item} />
            ))}
          </p>
        ) : (
          <div
            key={index}
            className="bg-muted/60 flex max-w-2xl items-start gap-1 rounded-md border p-1 pl-3"
          >
            <pre className="text-foreground min-w-0 flex-1 py-1.5 font-mono text-[0.8125rem] leading-5 whitespace-pre-wrap">
              <code>
                <Command text={block.text} />
              </code>
            </pre>
            <CopyButton
              value={block.text}
              label={t("copy")}
              variant="ghost"
              iconOnly
              className="size-8"
            />
          </div>
        ),
      )}
    </div>
  );
}
