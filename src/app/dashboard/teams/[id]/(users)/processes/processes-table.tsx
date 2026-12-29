"use client";

import * as React from "react";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { keepPreviousData } from "@tanstack/react-query";
import { IconChecklist, IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import CreateTaskByTemplateDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/create-task";
import { ProcessExportButton } from "~/app/dashboard/teams/[id]/(users)/processes/export-button";
import { ProcessesToolbar } from "~/app/dashboard/teams/[id]/(users)/processes/processes-toolbar";
import Spinner from "~/components/ui/spinner";
import { ProcessRow, ProcessRowSkeleton } from "~/components/cards/process-row";
import { useTeam } from "~/context/TeamProvider";
import { PageHeader } from "~/components/ui/site-header";
import { ErrorState } from "~/components/ui/error-state";
import { NoMatches } from "~/components/ui/empty-state";
import { QueryView } from "~/components/query-view";
import { WorkListEmpty } from "~/components/work-list-empty";
import { ListSkeleton } from "~/components/list-toolbar";
import { rememberProcessFilters } from "~/hooks/use-process-list-href";
import { emptyReason } from "~/lib/empty-list";
import {
  hasProcessFilters,
  NO_PROCESS_FILTERS,
  parseProcessFilters,
  processFilterInput,
  processFilterParams,
  type ProcessListFilters,
  processListInput,
} from "~/lib/process-list";

/**
 * The filters, kept in the address. `search` is what is typed right now; it
 * becomes a filter once the typing pauses.
 */
function useProcessFilters(teamId: number) {
  const searchParams = useSearchParams();
  const filters = React.useMemo(
    () => parseProcessFilters(searchParams),
    [searchParams],
  );

  const change = React.useCallback(
    (patch: Partial<ProcessListFilters>) => {
      const query = processFilterParams({ ...filters, ...patch });
      // unlike the router this does not load the page again
      window.history.replaceState(
        null,
        "",
        query === "" ? window.location.pathname : `?${query}`,
      );
    },
    [filters],
  );

  const [search, setSearch] = React.useState(filters.query);
  /** The search in the address, as far as it comes from here. */
  const written = React.useRef(filters.query);
  React.useEffect(() => {
    // a link or the back button has changed the address
    if (filters.query === written.current) return;
    written.current = filters.query;
    setSearch(filters.query);
  }, [filters.query]);
  React.useEffect(() => {
    const query = search.trim();
    if (query === written.current) return;
    const timeout = setTimeout(() => {
      written.current = query;
      change({ query });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, change]);

  React.useEffect(
    () => rememberProcessFilters(teamId, processFilterParams(filters)),
    [teamId, filters],
  );

  return { filters, change, search, setSearch };
}

export function TeamProcessesTable() {
  const t = useTranslations();
  const { team } = useTeam();
  const [showModal, setShowModal] = React.useState(false);
  const { filters, change, search, setSearch } = useProcessFilters(team.id);
  const filtered = hasProcessFilters(filters);

  const router = useRouter();

  const query = api.instance.findAll.useInfiniteQuery(
    processListInput(team.id, filters),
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
  const nothing =
    !isPlaceholderData && query.data?.pages[0]?.instances.length === 0;

  // nothing open: is everything done, or was there never a process?
  const noneOpen =
    filters.status === "OPEN" && !filtered && filters.query === "" && nothing;
  const completed = api.instance.findAll.useQuery(
    { limit: 1, teamId: team.id, status: "COMPLETED" },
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

  const clearSearch = () => {
    setSearch("");
    change({ query: "" });
  };
  const resetFilters = () =>
    change({
      templateId: null,
      assignee: null,
      period: null,
      from: "",
      to: "",
    });

  const empty = () => {
    // closed processes of one kind are a filter like any other
    const byStatus =
      filters.status === "COMPLETED" || filters.status === "CANCELLED";
    if (filtered || (byStatus && filters.query === "")) {
      return (
        <NoMatches
          onClear={() => {
            setSearch("");
            change(
              byStatus
                ? { ...NO_PROCESS_FILTERS, status: "ALL" }
                : {
                    ...NO_PROCESS_FILTERS,
                    status: filters.status,
                  },
            );
          }}
        />
      );
    }
    const reason = emptyReason({
      query: filters.query,
      scope: filters.status === "OPEN" ? "open" : "all",
      completed: {
        status: completed.status,
        any: (completed.data?.instances.length ?? 0) > 0,
      },
    });
    if (reason === "checking") {
      return <ListSkeleton row={<ProcessRowSkeleton />} />;
    }
    return (
      <WorkListEmpty
        kind="processes"
        reason={reason}
        icon={<IconChecklist />}
        query={filters.query}
        onClearQuery={clearSearch}
        onShowCompleted={() => change({ status: "COMPLETED" })}
        createButton={createButton}
      />
    );
  };

  return (
    <div className="w-full">
      <PageHeader
        title={t("team.navigation.processes")}
        description={t("team.processes.description")}
        actions={
          <>
            <ProcessExportButton
              input={processFilterInput(team.id, filters)}
              disabled={
                !query.data ||
                nothing ||
                isPlaceholderData ||
                // still typing: the list is about to change
                search.trim() !== filters.query
              }
            />
            {createButton}
          </>
        }
      />

      <ProcessesToolbar
        teamId={team.id}
        filters={filters}
        search={search}
        onSearchChange={setSearch}
        onChange={change}
        onReset={resetFilters}
      />

      <QueryView
        // a failed further page is reported below the list instead
        query={{ ...query, isError: query.isError && !isFetchNextPageError }}
        errorTitle={t("team.loadError.processes")}
        loading={<ListSkeleton row={<ProcessRowSkeleton />} />}
      >
        {(data) => {
          const processes = data.pages.flatMap((page) => page.instances);
          if (processes.length > 0) {
            return (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {processes.map((process) => (
                  <ProcessRow key={process.id} process={process} />
                ))}
              </ul>
            );
          }
          return isPlaceholderData ? (
            <ListSkeleton row={<ProcessRowSkeleton />} />
          ) : (
            empty()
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
            router.push(`/dashboard/teams/${team.id}/processes/${instance.id}`);
          }}
        />
      )}
    </div>
  );
}
