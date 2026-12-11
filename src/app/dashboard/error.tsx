"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";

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
      className="flex w-full flex-col items-center justify-center gap-4 py-16 text-center"
    >
      <h2 className="text-xl font-semibold">{t("title")}</h2>
      <p className="text-muted-foreground max-w-md">{t("message")}</p>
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
