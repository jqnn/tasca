"use client";

import * as React from "react";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";
import { showToast } from "~/lib/utils";
import { cn } from "~/lib/utils";

/** Copies `value` to the clipboard and confirms it for a moment. */
export function CopyButton({
  value,
  label,
  className,
  variant = "outline",
  iconOnly = false,
}: {
  value: string;
  /** Accessible name; defaults to "Copy". */
  label?: string;
  className?: string;
  variant?: "outline" | "ghost" | "default" | "secondary";
  iconOnly?: boolean;
}) {
  const t = useTranslations("api.created");
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      showToast(t("copyFailed"));
    }
  };

  const text = copied ? t("copied") : (label ?? t("copy"));
  const Icon = copied ? IconCheck : IconCopy;

  return (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? "icon" : "sm"}
      className={cn("shrink-0", className)}
      onClick={() => void copy()}
      aria-label={iconOnly ? text : undefined}
      title={iconOnly ? text : undefined}
    >
      <Icon aria-hidden="true" />
      {!iconOnly && <span aria-live="polite">{text}</span>}
    </Button>
  );
}
