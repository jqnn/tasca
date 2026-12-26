"use client";

import * as React from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import {
  IconChecklist,
  IconHistory,
  IconLogin,
  IconSearch,
  IconSettings,
  IconShieldX,
  IconUser,
  IconUsersGroup,
} from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { ListSkeleton } from "~/components/list-toolbar";
import { EmptyState, NoMatches } from "~/components/ui/empty-state";
import { ErrorState } from "~/components/ui/error-state";
import { Skeleton } from "~/components/ui/skeleton";
import { QueryView } from "~/components/query-view";
import {
  AUDIT_CATEGORY_NAMES,
  auditCategoryOf,
  type AuditCategory,
} from "~/lib/audit";
import { messageKey, type Translator } from "~/lib/i18n";
import { cn, pastOrNow } from "~/lib/utils";
import { AUDIT_PAGE_SIZE } from "~/lib/validators";
import { Section } from "~/app/dashboard/(admin)/overview/section";

type Entry = RouterOutputs["admin"]["auditLog"]["entries"][number];
type CategoryFilter = AuditCategory | "all";

const CATEGORY_ICONS: Record<AuditCategory, typeof IconLogin> = {
  auth: IconLogin,
  users: IconUser,
  teams: IconUsersGroup,
  content: IconChecklist,
  system: IconSettings,
};

/** Debounces a fast-changing value, e.g. a search input. */
function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timeout);
  }, [value, delay]);
  return debounced;
}

export function AuditLog() {
  const t = useTranslations();
  const [category, setCategory] = React.useState<CategoryFilter>("all");
  const [search, setSearch] = React.useState("");
  const query = useDebounced(search.trim());

  // Only set keys are sent so the first request matches the server prefetch.
  const input = {
    limit: AUDIT_PAGE_SIZE,
    ...(category !== "all" && { category }),
    ...(query && { search: query }),
  };
  const log = api.admin.auditLog.useInfiniteQuery(input, {
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    placeholderData: (previous) => previous,
  });
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = log;
  const filtered = category !== "all" || query !== "";

  return (
    <Section
      title={t("admin.audit.title")}
      description={t("admin.audit.description")}
      actions={
        <div className="relative w-full sm:w-64">
          <IconSearch
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("admin.audit.search")}
            aria-label={t("admin.audit.search")}
            className="pl-9"
          />
        </div>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <SegmentedControl
          label={t("admin.audit.category")}
          value={category}
          onValueChange={setCategory}
          options={[
            { value: "all", label: t("admin.audit.categories.all") },
            ...AUDIT_CATEGORY_NAMES.map((name) => ({
              value: name,
              label: t(`admin.audit.categories.${name}`),
            })),
          ]}
        />
      </div>

      <QueryView
        // a failed further page is reported below the list instead
        query={{ ...log, isError: log.isError && !log.isFetchNextPageError }}
        errorTitle={t("admin.audit.loadError")}
        loading={<ListSkeleton rows={6} row={<AuditRowSkeleton />} />}
      >
        {(data) => {
          const entries = data.pages.flatMap((page) => page.entries);
          if (entries.length > 0) {
            return (
              <ol className="bg-card divide-y rounded-lg border">
                {entries.map((entry) => (
                  <AuditRow key={entry.id} entry={entry} />
                ))}
              </ol>
            );
          }
          // the entries for the new filter are still on their way
          if (log.isPlaceholderData) {
            return <ListSkeleton rows={6} row={<AuditRowSkeleton />} />;
          }
          return filtered ? (
            <NoMatches
              query={query}
              onClear={() => {
                setSearch("");
                setCategory("all");
              }}
            />
          ) : (
            <EmptyState
              icon={<IconHistory />}
              title={t("admin.audit.empty.title")}
              description={t("admin.audit.empty.description")}
            />
          );
        }}
      </QueryView>
      {log.isFetchNextPageError && !isFetchingNextPage ? (
        <ErrorState
          size="compact"
          title={t("admin.audit.loadMoreError")}
          error={log.error}
          onRetry={() => void fetchNextPage()}
        />
      ) : (
        hasNextPage &&
        !log.isPlaceholderData && (
          <div className="flex justify-center">
            <Button
              variant="outline"
              loading={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              {t("admin.audit.loadMore")}
            </Button>
          </div>
        )
      )}
    </Section>
  );
}

/** "from → to" of a role or an owner; null for other details. */
function describeChange(t: Translator, { action, details }: Entry) {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return null;
  }
  const { from, to } = details as { from?: unknown; to?: unknown };
  if (typeof from !== "string" || typeof to !== "string") return null;

  const label = (value: string) => {
    // the owner is a user name, which may read like a role
    if (action === "TEAM_OWNER_CHANGED") return value;
    const key = messageKey(`common.roles.${value.toLowerCase()}`);
    return t.has(key) ? t(key) : value;
  };
  return t("admin.audit.change", { from: label(from), to: label(to) });
}

function AuditRowSkeleton() {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Skeleton className="mt-0.5 size-8 shrink-0 rounded-full" />
      <div className="flex h-8 min-w-0 flex-1 items-center">
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <Skeleton className="mt-1 h-3 w-16 shrink-0" />
    </li>
  );
}

function AuditRow({ entry }: { entry: Entry }) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  const category = auditCategoryOf(entry.action);
  const failed = entry.action === "LOGIN_FAILED";
  const Icon = failed
    ? IconShieldX
    : category
      ? CATEGORY_ICONS[category]
      : IconHistory;

  const key = messageKey(`admin.audit.actions.${entry.action}`);
  const values = {
    actor: entry.actorName ?? t("admin.audit.someone"),
    target: entry.targetName ?? t("admin.audit.unknown"),
  };
  const text = t.has(key)
    ? // The key is only known at runtime; every action message takes the
      // same `actor`/`target` placeholders and a `<b>` tag.
      (t.rich as (key: string, values: object) => React.ReactNode)(key, {
        ...values,
        b: (chunks: React.ReactNode) => (
          <strong className="text-foreground font-medium">{chunks}</strong>
        ),
      })
    : entry.action;
  const change = describeChange(t, entry);

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4",
          failed
            ? "bg-destructive/10 text-destructive"
            : "bg-muted text-muted-foreground",
        )}
      >
        <Icon />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-sm wrap-anywhere">{text}</p>
        {(change ?? entry.teamName) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {change && (
              <span className="bg-accent text-accent-foreground rounded px-1.5 py-0.5 font-medium">
                {change}
              </span>
            )}
            {entry.teamName && (
              <span className="bg-muted text-muted-foreground inline-flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 wrap-anywhere">
                <IconUsersGroup className="size-3" aria-hidden="true" />
                {entry.teamName}
              </span>
            )}
          </div>
        )}
      </div>
      <time
        dateTime={entry.createdAt.toISOString()}
        title={format.dateTime(entry.createdAt, {
          dateStyle: "medium",
          timeStyle: "medium",
        })}
        className="text-muted-foreground shrink-0 pt-0.5 text-xs whitespace-nowrap tabular-nums"
        // "2 minutes ago" can be a minute older by the time the browser renders
        suppressHydrationWarning
      >
        {format.relativeTime(pastOrNow(entry.createdAt, now), now)}
      </time>
    </li>
  );
}
