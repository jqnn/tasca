"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";
import { IconAlertTriangle } from "@tabler/icons-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors.unexpected");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  const retry = () => {
    // Re-run the server components of this segment, then re-render the
    // client boundary once the fresh payload has arrived.
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <div
      role="alert"
      className="flex w-full flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center"
    >
      <div
        aria-hidden="true"
        className="bg-destructive/10 text-destructive grid size-11 place-items-center rounded-full"
      >
        <IconAlertTriangle className="size-5" />
      </div>
      <h2 className="font-display text-xl font-semibold">{t("title")}</h2>
      <p className="text-muted-foreground max-w-md text-sm text-balance">
        {t("message")}
      </p>
      {error.digest && (
        <p className="text-muted-foreground font-mono text-xs">
          {error.digest}
        </p>
      )}
      <Button variant="outline" onClick={retry} disabled={isPending}>
        {t("retry")}
      </Button>
    </div>
  );
}
