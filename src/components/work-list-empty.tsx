"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";
import { AllDone, EmptyState, NoMatches } from "~/components/ui/empty-state";
import type { EmptyReason } from "~/lib/empty-list";

/** Tells why a process or project list is empty and what to do about it. */
export function WorkListEmpty({
  kind,
  reason,
  icon,
  query,
  onClearQuery,
  onShowCompleted,
  createButton,
}: {
  kind: "processes" | "projects";
  reason: Exclude<EmptyReason, "checking">;
  icon: ReactNode;
  query: string;
  onClearQuery: () => void;
  onShowCompleted: () => void;
  createButton: ReactNode;
}) {
  const t = useTranslations();

  switch (reason) {
    case "noMatches":
      return <NoMatches query={query} onClear={onClearQuery} />;
    case "allDone":
      return (
        <AllDone
          title={t(`team.${kind}.allDone.title`)}
          description={t(`team.${kind}.allDone.description`)}
          action={
            <Button type="button" variant="outline" onClick={onShowCompleted}>
              {t("components.list.showCompleted")}
            </Button>
          }
        />
      );
    case "noneOpen":
      return (
        <EmptyState
          icon={icon}
          title={t(`team.${kind}.noneOpen`)}
          action={createButton}
        />
      );
    case "none":
      return (
        <EmptyState
          icon={icon}
          title={t(`team.${kind}.empty.title`)}
          description={t(`team.${kind}.empty.description`)}
          action={createButton}
        />
      );
  }
}
