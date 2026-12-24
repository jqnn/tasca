"use client";

import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { DetailLoading, TableSkeleton } from "~/components/page-loading";

import { Skeleton } from "~/components/ui/skeleton";

export default function TemplateLoading() {
  const t = useTranslations();
  const { id } = useParams<{ id: string }>();
  return (
    <DetailLoading
      back={{
        href: `/dashboard/teams/${id}/templates`,
        label: t("team.navigation.templates"),
      }}
    >
      <div>
        <Skeleton className="mb-4 h-9 w-64" />
        <TableSkeleton columns={4} />
      </div>
    </DetailLoading>
  );
}
