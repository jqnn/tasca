"use client";

import * as React from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { keepPreviousData } from "@tanstack/react-query";
import { IconChecklist, IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import CreateTaskByTemplateDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/create-task";
import Spinner from "~/components/ui/spinner";
import {
  ProcessRow,
  ProcessRowSkeleton,
  processCreator,
  processTitle,
} from "~/components/cards/process-row";
import { useTeam } from "~/context/TeamProvider";
import { PageHeader } from "~/components/ui/site-header";
import { ErrorState } from "~/components/ui/error-state";
import { QueryView } from "~/components/query-view";
import { WorkListEmpty } from "~/components/work-list-empty";
import { emptyReason } from "~/lib/empty-list";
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

  const query = api.instance.findAll.useInfiniteQuery(
    {
      limit: 50,
      teamId: team.team.id,
      completed: scope === "all",
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      placeholderData: keepPreviousData,
    },
  );
  const {
    status,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isPlaceholderData,
  } = query;

  // nothing open: is everything done, or was there never a process?
  const noneOpen =
    scope === "open" &&
    !isPlaceholderData &&
    query.data?.pages[0]?.instances.length === 0;
  const any = api.instance.findAll.useQuery(
    { limit: 1, teamId: team.team.id, completed: true },
    { enabled: noneOpen },
  );

  // Load the next page once a sentinel below the list approaches the viewport.
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;
    // after a failure the user decides when to try again
    if (isFetchNextPageError || isPlaceholderData) return;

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
  }, [
    status,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isPlaceholderData,
    fetchNextPage,
  ]);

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

      <QueryView
        // a failed further page is reported below the list instead
        query={{ ...query, isError: query.isError && !isFetchNextPageError }}
        errorTitle={t("team.loadError.processes")}
        loading={<ListSkeleton row={<ProcessRowSkeleton />} />}
      >
        {(data) => {
          const processes = data.pages
            .flatMap((page) => page.instances)
            .filter((process) =>
              matchesQuery(
                filter,
                processTitle(process)?.value,
                process.template.name,
                processCreator(process),
                process.assignee?.displayName,
                process.assignee?.userName,
              ),
            );
          if (processes.length > 0) {
            return (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {processes.map((process) => (
                  <ProcessRow key={process.id} process={process} />
                ))}
              </ul>
            );
          }

          // more pages may still contain a match
          if (hasNextPage && isFetchNextPageError) return null;
          const reason = emptyReason({
            query: filter,
            scope,
            completed: {
              status: any.status,
              any: (any.data?.instances.length ?? 0) > 0,
            },
          });
          if (isPlaceholderData || hasNextPage || reason === "checking") {
            return <ListSkeleton row={<ProcessRowSkeleton />} />;
          }
          return (
            <WorkListEmpty
              kind="processes"
              reason={reason}
              icon={<IconChecklist />}
              query={filter}
              onClearQuery={() => setFilter("")}
              onShowCompleted={() => setScope("all")}
              createButton={createButton}
            />
          );
        }}
      </QueryView>

      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      <Spinner active={isFetchingNextPage} />
      {isFetchNextPageError && !isFetchingNextPage && (
        <ErrorState
          size="compact"
          title={t("team.loadError.moreProcesses")}
          error={query.error}
          onRetry={() => void fetchNextPage()}
          className="mt-4"
        />
      )}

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
