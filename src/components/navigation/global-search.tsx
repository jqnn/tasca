"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { keepPreviousData } from "@tanstack/react-query";
import {
  IconChecklist,
  IconFolder,
  IconListCheck,
  IconLoader2,
  IconSearch,
  IconTemplate,
  IconUsersGroup,
} from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/components/ui/dialog";
import { Button } from "~/components/ui/button";
import { ErrorState } from "~/components/ui/error-state";
import { Skeleton } from "~/components/ui/skeleton";
import { SidebarMenuButton } from "~/components/ui/sidebar";
import { StatusBadge } from "~/components/ui/status-badge";
import { DueBadge } from "~/components/instance/process-people";
import {
  processPath,
  projectPath,
  projectTaskPath,
  templatePath,
} from "~/lib/links";
import { SEARCH_QUERY_MAX, SEARCH_QUERY_MIN } from "~/lib/validators";
import { useDelayedFlag } from "~/hooks/use-delayed-flag";
import type { MessageKey } from "~/lib/i18n";
import { cn } from "~/lib/utils";

type SearchResults = RouterOutputs["search"]["query"];

type ResultItem = {
  key: string;
  href: string;
  title: string;
  context: string;
  status?: SearchResults["processes"][number]["status"];
  dueDate?: Date | null;
};

type ResultGroup = {
  key: string;
  label: MessageKey;
  icon: React.ReactNode;
  items: ResultItem[];
};

/** Flattens the results into labelled groups in display order. */
function useResultGroups(results: SearchResults | undefined) {
  const t = useTranslations();
  return React.useMemo((): ResultGroup[] => {
    if (!results) return [];
    const teamName = (team: { name: string; personal: boolean }) =>
      team.personal ? t("team.list.personal") : team.name;

    const groups: ResultGroup[] = [
      {
        key: "processes",
        label: "components.globalSearch.processes",
        icon: <IconChecklist />,
        items: results.processes.map((process) => ({
          key: `process-${process.id}`,
          href: processPath(process.teamId, process.id),
          title: process.title,
          context: [
            process.match
              ? `${process.match.label}: ${process.match.value}`
              : null,
            process.templateName,
            teamName(process.team),
          ]
            .filter((part) => part !== null)
            .join(" · "),
          status: process.status,
          dueDate: process.dueDate,
        })),
      },
      {
        key: "tasks",
        label: "components.globalSearch.tasks",
        icon: <IconListCheck />,
        items: results.tasks.map((task) => ({
          key: `task-${task.id}`,
          href: projectTaskPath(task.project.teamId, task.project.id, task.id),
          title: task.task,
          context: `${task.project.name} · ${teamName(task.project.team)}`,
          status: task.status,
          dueDate: task.dueDate,
        })),
      },
      {
        key: "projects",
        label: "components.globalSearch.projects",
        icon: <IconFolder />,
        items: results.projects.map((project) => ({
          key: `project-${project.id}`,
          href: projectPath(project.teamId, project.id),
          title: project.name,
          context: teamName(project.team),
          status: project.status,
        })),
      },
      {
        key: "templates",
        label: "components.globalSearch.templates",
        icon: <IconTemplate />,
        items: results.templates.map((template) => ({
          key: `template-${template.id}`,
          href: templatePath(template.teamId, template.id),
          title: template.name,
          context: teamName(template.team),
        })),
      },
      {
        key: "teams",
        label: "components.globalSearch.teams",
        icon: <IconUsersGroup />,
        items: results.teams.map((team) => ({
          key: `team-${team.id}`,
          href: `/dashboard/teams/${team.id}/overview`,
          title: teamName(team),
          context: t("components.globalSearch.team"),
        })),
      },
    ];
    return groups.filter((group) => group.items.length > 0);
  }, [results, t]);
}

/**
 * Sidebar entry and Ctrl+K / ⌘K dialog that searches processes, project
 * tasks, projects, templates and teams across all of the caller's teams.
 */
const subscribeNever = () => () => undefined;

/** Whether the shortcut is ⌘K (Apple devices) rather than Ctrl+K. */
function useAppleShortcut() {
  return React.useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );
}

export function GlobalSearch() {
  const t = useTranslations();
  const apple = useAppleShortcut();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <SidebarMenuButton
        tooltip={t("components.globalSearch.open")}
        onClick={() => setOpen(true)}
        className="text-muted-foreground"
      >
        <IconSearch />
        <span className="flex-1">{t("components.globalSearch.open")}</span>
        <kbd className="bg-muted pointer-events-none rounded border px-1.5 font-mono text-[10px] font-medium">
          {apple ? "⌘K" : "Ctrl K"}
        </kbd>
      </SidebarMenuButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          {/* remounted on every open, so it starts with an empty query */}
          {open && <SearchPanel onNavigate={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Same rows as the results. */
function SearchSkeleton() {
  return (
    <div aria-busy="true" className="pt-7">
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex items-center gap-3 px-2 py-2">
          <Skeleton className="size-4 shrink-0" />
          <div className="flex-1">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-48 max-w-full" />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-32 max-w-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchPanel({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const listId = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => clearTimeout(timeout);
  }, [query]);

  const enabled = debouncedQuery.length >= SEARCH_QUERY_MIN;
  const search = api.search.query.useQuery(
    { query: debouncedQuery },
    { enabled, placeholderData: keepPreviousData, staleTime: 10_000 },
  );
  const { data, isFetching } = search;
  // typing continues, or the shown results belong to the previous query
  const outdated =
    query.trim() !== debouncedQuery || search.isPlaceholderData || !data;
  const failed = search.isError && !isFetching;
  const busy = useDelayedFlag(enabled && isFetching);
  const groups = useResultGroups(enabled ? data : undefined);
  const items = groups.flatMap((group) => group.items);
  const activeIndex = Math.min(active, Math.max(items.length - 1, 0));
  const activeItem = items[activeIndex];
  const optionId = (index: number) => `${listId}-option-${index}`;

  const go = (item: ResultItem) => {
    onNavigate();
    router.push(item.href);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (items.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = (activeIndex + step + items.length) % items.length;
      setActive(next);
      document
        .getElementById(optionId(next))
        ?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && activeItem) {
      event.preventDefault();
      go(activeItem);
    }
  };

  let index = -1;

  return (
    <>
      <DialogTitle className="sr-only">
        {t("components.globalSearch.title")}
      </DialogTitle>
      <DialogDescription className="sr-only">
        {t("components.globalSearch.description")}
      </DialogDescription>
      <div className="flex items-center gap-2 border-b px-4 pr-12">
        <IconSearch
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
        <input
          ref={inputRef}
          autoFocus
          role="combobox"
          aria-expanded={items.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeItem ? optionId(activeIndex) : undefined}
          aria-label={t("components.globalSearch.title")}
          placeholder={t("components.globalSearch.placeholder")}
          maxLength={SEARCH_QUERY_MAX}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="placeholder:text-muted-foreground h-12 min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        {busy && (
          <IconLoader2
            role="status"
            aria-label={t("common.loading")}
            className="text-muted-foreground size-4 shrink-0 animate-spin"
          />
        )}
      </div>

      <div className="max-h-[min(60vh,28rem)] overflow-y-auto p-2">
        {!enabled ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            {t("components.globalSearch.hint", { min: SEARCH_QUERY_MIN })}
          </p>
        ) : failed && (outdated || items.length === 0) ? (
          <ErrorState
            size="compact"
            title={t("components.globalSearch.failed")}
            error={search.error}
            onRetry={() => {
              // the button goes away with the error
              inputRef.current?.focus();
              void search.refetch();
            }}
            className="border-0"
          />
        ) : items.length === 0 && outdated ? (
          <SearchSkeleton />
        ) : items.length === 0 ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm"
          >
            <p className="text-muted-foreground max-w-full wrap-anywhere">
              {t("components.globalSearch.empty", { query: debouncedQuery })}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              {t("components.globalSearch.clear")}
            </Button>
          </div>
        ) : (
          <div
            id={listId}
            role="listbox"
            aria-label={t("components.globalSearch.results")}
            aria-busy={outdated || undefined}
            className={cn(
              "transition-opacity",
              outdated && "opacity-60 delay-150",
            )}
          >
            {groups.map((group) => (
              <div key={group.key} role="group" aria-label={t(group.label)}>
                <p
                  aria-hidden="true"
                  className="text-muted-foreground px-2 pt-2 pb-1 text-xs font-medium"
                >
                  {t(group.label)}
                </p>
                {group.items.map((item) => {
                  index += 1;
                  const itemIndex = index;
                  const selected = itemIndex === activeIndex;
                  return (
                    <div
                      key={item.key}
                      id={optionId(itemIndex)}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => setActive(itemIndex)}
                      onClick={() => go(item)}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-md px-2 py-2",
                        selected && "bg-accent text-accent-foreground",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="text-muted-foreground shrink-0 [&_svg]:size-4"
                      >
                        {group.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-medium wrap-anywhere">
                          {item.title}
                        </span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {item.context}
                        </span>
                      </span>
                      {item.status && item.status !== "OPEN" ? (
                        <StatusBadge status={item.status} />
                      ) : (
                        <DueBadge dueDate={item.dueDate ?? null} open />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
