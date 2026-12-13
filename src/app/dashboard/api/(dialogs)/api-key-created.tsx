"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { CopyButton } from "~/components/copy-button";

/** Shows a newly created key once, with a ready-to-run example request. */
export default function ApiKeyCreatedDialog({
  apiKey,
  baseUrl,
  onClose,
}: {
  apiKey: string;
  baseUrl: string;
  onClose: () => void;
}) {
  const t = useTranslations("api.created");
  const inputId = React.useId();
  const example = `curl -H "Authorization: Bearer ${apiKey}" \\\n  ${baseUrl}/me`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <div className="grid min-w-0 gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor={inputId}>{t("key")}</Label>
            <div className="flex gap-2">
              <Input
                id={inputId}
                readOnly
                value={apiKey}
                className="font-mono text-xs md:text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <CopyButton value={apiKey} className="h-9" />
            </div>
          </div>

          <div className="grid min-w-0 gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{t("example")}</p>
              <CopyButton value={example} variant="ghost" iconOnly />
            </div>
            <pre className="bg-muted overflow-x-auto rounded-md p-3 font-mono text-xs leading-relaxed">
              {example}
            </pre>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t("done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
