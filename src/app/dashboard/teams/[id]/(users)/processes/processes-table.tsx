"use client";

import * as React from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconChecklist, IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import CreateTaskByTemplateDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/create-task";
import Spinner from "~/components/ui/spinner";
import {
  ProcessRow,
  processCreator,
  processTitle,
} from "~/components/cards/process-row";
import { useTeam } from "~/context/TeamProvider";
import { PageHeader } from "~/components/ui/site-header";
import { EmptyState } from "~/components/ui/empty-state";
import {
  ListSkeleton,
  ListToolbar,
  type ListScope,
  matchesQuery,
} from "~/components/list-toolbar";

export function TeamProcessesTable() {
  const t = useTranslations();
  const team = useTeam();
  const [showModal, setShowModal] = React.useState(false);
  const [scope, setScope] = React.useState<ListScope>("open");
  const [filter, setFilter] = React.useState("");

  const router = useRouter();

  const { data, status, fetchNextPage, hasNextPage, isFetchingNextPage } =
    api.instance.findAll.useInfiniteQuery(
      {
        limit: 50,
        teamId: team.team.id,
        completed: scope === "all",
      },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      },
    );

  // Load the next page once a sentinel below the list approaches the viewport.
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fetchNextPage().catch(console.error);
        }
      },
      { rootMargin: "0px 0px 300px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [status, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const processes = (
    data?.pages.flatMap((page) => page.instances) ?? []
  ).filter((process) =>
    matchesQuery(
      filter,
      processTitle(process)?.value,
      process.template.name,
      processCreator(process),
      process.assignee?.displayName,
      process.assignee?.userName,
    ),
  );

  const createButton = (
    <Button onClick={() => setShowModal(true)}>
      <IconPlus aria-hidden="true" />
      {t("team.processes.new")}
    </Button>
  );

  return (
    <div className="w-full">
      <PageHeader
        title={t("team.navigation.processes")}
        description={t("team.processes.description")}
        actions={createButton}
      />

      <ListToolbar
        search={filter}
        onSearchChange={setFilter}
        searchPlaceholder={t("team.filter.process")}
        scope={scope}
        onScopeChange={setScope}
      />

      {status !== "success" ? (
        <ListSkeleton />
      ) : processes.length > 0 ? (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {processes.map((process) => (
            <ProcessRow key={process.id} process={process} />
          ))}
        </ul>
      ) : filter.trim() ? (
        <EmptyState
          title={t("components.list.noMatches.title")}
          description={t("components.list.noMatches.description", {
            query: filter.trim(),
          })}
        />
      ) : (
        <EmptyState
          icon={<IconChecklist />}
          title={t("team.processes.empty.title")}
          description={t("team.processes.empty.description")}
          action={createButton}
        />
      )}

      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      {isFetchingNextPage && <Spinner />}

      {showModal && (
        <CreateTaskByTemplateDialog
          open={showModal}
          setOpen={setShowModal}
          onCreate={(instance) => {
            router.push(
              `/dashboard/teams/${team.team.id}/processes/${instance.id}`,
            );
          }}
        />
      )}
    </div>
  );
}
