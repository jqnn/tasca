import * as React from "react";
import type { ReactNode } from "react";
import { CopyButton } from "~/components/copy-button";
import { cn } from "~/lib/utils";
import type { HttpMethod } from "~/server/rest/routes";
import { refName, typeLabel } from "~/server/rest/docs";

const METHOD_CLASSES: Record<HttpMethod, string> = {
  GET: "bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  POST: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  PATCH: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  DELETE: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export function MethodBadge({
  method,
  className,
}: {
  method: HttpMethod;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded px-1.5 font-mono text-[0.6875rem] font-semibold tracking-wide",
        METHOD_CLASSES[method],
        className,
      )}
    >
      {method}
    </span>
  );
}

/** Renders `backticks` as inline code. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("`") && part.endsWith("`") ? (
          <Code key={index}>{part.slice(1, -1)}</Code>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="bg-muted rounded px-1 py-0.5 font-mono text-[0.8125em] break-words">
      {children}
    </code>
  );
}

export function CodeBlock({
  code,
  label,
  className,
}: {
  code: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      {label && (
        <p className="text-muted-foreground mb-1.5 text-xs font-medium">
          {label}
        </p>
      )}
      <div className="bg-muted/60 flex items-start rounded-md border">
        <pre className="max-h-96 min-w-0 flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed">
          {code}
        </pre>
        <CopyButton
          value={code}
          variant="ghost"
          iconOnly
          className="text-muted-foreground m-1.5 size-8"
        />
      </div>
    </div>
  );
}

/** Type cell; references to other objects link to their section. */
export function TypeLabel({ schema }: { schema: Record<string, unknown> }) {
  const branches = (schema.anyOf as Record<string, unknown>[] | undefined) ?? [
    schema,
  ];
  return (
    <span className="font-mono text-xs">
      {branches.map((branch, index) => {
        const ref =
          refName(branch) ??
          (branch.type === "array"
            ? refName(branch.items as Record<string, unknown>)
            : null);
        return (
          <React.Fragment key={index}>
            {index > 0 && " | "}
            {ref ? (
              <a
                href={`#object-${ref}`}
                className="text-primary underline-offset-2 hover:underline"
              >
                {typeLabel(branch)}
              </a>
            ) : (
              typeLabel(branch)
            )}
          </React.Fragment>
        );
      })}
    </span>
  );
}

export function DocTable({
  head,
  children,
}: {
  head: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full min-w-[32rem] text-left text-sm">
        <thead className="bg-muted/50 text-muted-foreground text-xs">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-3 py-2 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y align-top">{children}</tbody>
      </table>
    </div>
  );
}

export function DocSection({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-20", className)}
    >
      <h2
        id={`${id}-title`}
        className="font-display mb-3 text-xl font-semibold tracking-tight"
      >
        {title}
      </h2>
      <div className="text-foreground/90 space-y-4 text-sm leading-relaxed">
        {children}
      </div>
    </section>
  );
}
