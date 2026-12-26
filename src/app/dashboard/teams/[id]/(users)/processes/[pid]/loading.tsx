"use client";

import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { DetailLoading } from "~/components/page-loading";
import { DetailSection } from "~/components/instance/detail";
import { Skeleton } from "~/components/ui/skeleton";
import { useProcessListHref } from "~/hooks/use-process-list-href";

export default function ProcessLoading() {
  const t = useTranslations();
  const { id } = useParams<{ id: string }>();
  const listHref = useProcessListHref(id);
  return (
    <DetailLoading
      back={{
        href: listHref,
        label: t("team.navigation.processes"),
      }}
    >
      <DetailSection title={t("team.process.tasks")}>
        <ul className="divide-y rounded-lg border">
          {[0, 1, 2, 3].map((row) => (
            <li key={row} className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton className="size-5 shrink-0" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </li>
          ))}
        </ul>
      </DetailSection>
    </DetailLoading>
  );
}
