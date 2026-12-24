"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { IconChevronRight, IconUser, IconUsers } from "@tabler/icons-react";
import { Skeleton } from "~/components/ui/skeleton";
import type { TeamListItem } from "~/types/api";

/** Same height and line positions as `TeamCardComponent`. */
export function TeamCardSkeleton() {
  return (
    <div className="bg-card flex h-full flex-col rounded-xl border p-5">
      <div className="flex h-6 items-center">
        <Skeleton className="h-5 w-40 max-w-full" />
      </div>
      <div className="mt-1 flex h-5 items-center">
        <Skeleton className="h-3.5 w-52 max-w-full" />
      </div>
      <div className="mt-auto pt-5">
        <Skeleton className="h-4 w-36" />
      </div>
    </div>
  );
}

export function TeamCardComponent({ team }: { team: TeamListItem }) {
  const t = useTranslations();
  const ownerName = team.createdBy
    ? (team.createdBy.displayName ?? team.createdBy.userName)
    : null;

  const title = team.personal ? (ownerName ?? t("common.unknown")) : team.name;
  const description = team.personal
    ? t("team.list.personal")
    : team.description;

  return (
    <Link
      href={`/dashboard/teams/${team.id}/overview`}
      className="group bg-card hover:border-foreground/20 focus-visible:ring-ring/50 flex h-full flex-col rounded-xl border p-5 transition-colors outline-none focus-visible:ring-[3px]"
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          className="font-display line-clamp-2 min-w-0 text-lg leading-snug font-semibold text-balance wrap-anywhere"
          title={title}
        >
          {title}
        </h2>
        <IconChevronRight
          aria-hidden="true"
          className="text-muted-foreground/60 group-hover:text-foreground mt-1 size-4 shrink-0 transition-colors"
        />
      </div>
      {description && (
        <p className="text-muted-foreground mt-1 line-clamp-2 text-sm wrap-anywhere">
          {description}
        </p>
      )}

      <div className="text-muted-foreground mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-5 text-xs">
        {team.personal ? (
          <span className="inline-flex items-center gap-1.5">
            <IconUser className="size-3.5" aria-hidden="true" />
            {t("team.list.onlyYou")}
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <IconUsers className="size-3.5" aria-hidden="true" />
              {t("components.teamCard.members", {
                count: team.TeamMember.length,
              })}
            </span>
            {ownerName && (
              <span className="min-w-0 truncate">
                {t("components.teamCard.owner", { owner: ownerName })}
              </span>
            )}
          </>
        )}
      </div>
    </Link>
  );
}
