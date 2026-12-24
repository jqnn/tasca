"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  IconAlertCircle,
  IconClock,
  IconFileSpreadsheet,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { PageHeader } from "~/components/ui/site-header";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Skeleton } from "~/components/ui/skeleton";
import { OptionsError } from "~/components/forms/options-error";
import { ErrorState } from "~/components/ui/error-state";
import { QueryView } from "~/components/query-view";
import { EmptyState, NoMatches } from "~/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  CellText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/table/table";
import { formatDuration } from "~/lib/time-entry";
import {
  periodRange,
  TIME_REPORT_PERIODS,
  timeReportCsv,
  type ReportTotal,
  type TimeReportPeriod,
} from "~/lib/time-report";
import { isoDate } from "~/lib/validators/project";
import {
  TIME_REPORT_ENTRIES_MAX,
  TIME_REPORT_MAX_DAYS,
} from "~/lib/validators/limits";
import { downloadFile, safeFileName } from "~/lib/download";
import { useTeam } from "~/context/TeamProvider";

const ALL = "all";

function TotalsList({
  title,
  totals,
  total,
}: {
  title: string;
  totals: ReportTotal[];
  total: number;
}) {
  const t = useTranslations();
  const headingId = React.useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-card flex flex-col gap-3 rounded-xl border p-4"
    >
      <h2 id={headingId} className="font-display text-sm font-semibold">
        {title}
      </h2>
      <ul className="flex flex-col gap-2">
        {totals.map((item) => (
          <li key={item.key ?? "none"} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="line-clamp-2 min-w-0 wrap-anywhere">
                {item.name ?? t("common.unknown")}
              </span>
              <span className="font-display shrink-0 font-semibold tabular-nums">
                {formatDuration(item.minutes)}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="bg-muted h-1.5 overflow-hidden rounded-full"
            >
              <div
                className="bg-primary h-full rounded-full"
                style={{
                  width: `${total ? (item.minutes / total) * 100 : 0}%`,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TimeReportHead() {
  const t = useTranslations();
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>{t("team.time.csv.date")}</TableHead>
        <TableHead>{t("team.time.csv.person")}</TableHead>
        <TableHead>{t("team.time.csv.project")}</TableHead>
        <TableHead>{t("team.time.csv.task")}</TableHead>
        <TableHead>{t("team.time.csv.note")}</TableHead>
        <TableHead className="text-right">{t("team.time.duration")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function EntriesSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TimeReportHead />
        <TableBody>
          {[0, 1, 2, 3].map((row) => (
            <TableRow key={row} className="hover:bg-transparent">
              {[0, 1, 2, 3, 4, 5].map((column) => (
                <TableCell key={column}>
                  <Skeleton className="h-4 w-20" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The report without its values; the column headers are known. */
export function TimeReportSkeleton() {
  const t = useTranslations("team.time");
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {([t("byPerson"), t("byProject")] as const).map((title) => (
          <section
            key={title}
            className="bg-card flex flex-col gap-3 rounded-xl border p-4"
          >
            <h2 className="font-display text-sm font-semibold">{title}</h2>
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </section>
        ))}
      </div>
      <EntriesSkeleton />
    </div>
  );
}

/** Time booked on the team's project tasks, with filters and a CSV export. */
export default function TimeReport({ teamId }: { teamId: number }) {
  const t = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const { team } = useTeam();
  const initial = React.useMemo(() => periodRange("thisMonth"), []);
  const [period, setPeriod] = React.useState<TimeReportPeriod | "custom">(
    "thisMonth",
  );
  const [from, setFrom] = React.useState(initial.from);
  const [to, setTo] = React.useState(initial.to);
  const [projectId, setProjectId] = React.useState(ALL);
  const [userId, setUserId] = React.useState(ALL);

  const filtersQuery = api.timeReport.filters.useQuery({ teamId });
  const filters = filtersQuery.data;

  const rangeError =
    !isoDate.safeParse(from).success || !isoDate.safeParse(to).success
      ? t("team.time.invalidRange")
      : from > to
        ? t("team.time.fromAfterTo")
        : (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 >=
            TIME_REPORT_MAX_DAYS
          ? t("team.time.tooLong", { days: TIME_REPORT_MAX_DAYS })
          : null;

  const input = {
    teamId,
    from,
    to,
    projectId: projectId === ALL ? null : Number(projectId),
    userId: userId === ALL ? null : Number(userId),
  };
  const options = {
    enabled: rangeError === null,
    placeholderData: keepPreviousData,
  };
  const report = api.timeReport.summary.useQuery(input, options);
  const pages = api.timeReport.page.useInfiniteQuery(input, {
    ...options,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const { data, isPlaceholderData } = report;
  const filtered = projectId !== ALL || userId !== ALL;
  const unknown = t("common.unknown");

  const utils = api.useUtils();
  const [exporting, setExporting] = React.useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { entries } = await utils.timeReport.entries.fetch(input);
      const csv = timeReportCsv(entries, {
        locale,
        unknownUser: unknown,
        headers: {
          date: t("team.time.csv.date"),
          person: t("team.time.csv.person"),
          project: t("team.time.csv.project"),
          task: t("team.time.csv.task"),
          minutes: t("team.time.csv.minutes"),
          hours: t("team.time.csv.hours"),
          note: t("team.time.csv.note"),
        },
      });
      downloadFile(
        `${safeFileName(team.name, "team")}_${from}_${to}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
    } catch {
      toast.error(t("team.time.exportError"));
    } finally {
      setExporting(false);
    }
  };

  const day = (date: Date) =>
    // entries are calendar days, stored as midnight UTC
    format.dateTime(date, { dateStyle: "medium", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title={t("team.time.title")}
        description={t("team.time.description")}
        actions={
          <Button
            variant="outline"
            // never export the previous period under the new dates
            disabled={
              !data?.entries || isPlaceholderData || rangeError !== null
            }
            loading={exporting}
            onClick={() => void exportCsv()}
          >
            <IconFileSpreadsheet aria-hidden="true" />
            {t("team.time.export")}
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="time-period">{t("team.time.period")}</Label>
          <Select
            value={period}
            onValueChange={(value) => {
              const next = value as TimeReportPeriod | "custom";
              setPeriod(next);
              if (next !== "custom") {
                const range = periodRange(next);
                setFrom(range.from);
                setTo(range.to);
              }
            }}
          >
            <SelectTrigger id="time-period" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIME_REPORT_PERIODS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`team.time.periods.${value}`)}
                </SelectItem>
              ))}
              <SelectItem value="custom">
                {t("team.time.periods.custom")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="time-from">{t("team.time.from")}</Label>
          <Input
            id="time-from"
            type="date"
            className="w-40"
            value={from}
            aria-invalid={rangeError !== null}
            onChange={(event) => {
              setPeriod("custom");
              setFrom(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="time-to">{t("team.time.to")}</Label>
          <Input
            id="time-to"
            type="date"
            className="w-40"
            value={to}
            aria-invalid={rangeError !== null}
            onChange={(event) => {
              setPeriod("custom");
              setTo(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="time-project">{t("team.time.project")}</Label>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger id="time-project" className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("team.time.allProjects")}</SelectItem>
              {filters?.projects.map((project) => (
                <SelectItem key={project.id} value={String(project.id)}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="time-person">{t("team.time.person")}</Label>
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger id="time-person" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("team.time.everyone")}</SelectItem>
              {filters?.members.map((member) => (
                <SelectItem key={member.id} value={String(member.id)}>
                  {member.displayName ?? member.userName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <OptionsError
        query={filtersQuery}
        message={t("team.time.filtersError")}
        className="-mt-4 mb-4"
      />

      {rangeError ? (
        <p role="alert" className="text-destructive flex gap-1.5 text-sm">
          <IconAlertCircle
            aria-hidden="true"
            className="mt-px size-4 shrink-0"
          />
          {rangeError}
        </p>
      ) : (
        <QueryView
          query={report}
          errorTitle={t("team.loadError.time")}
          loading={<TimeReportSkeleton />}
        >
          {(loaded) =>
            loaded.entries === 0 ? (
              isPlaceholderData ? (
                // the entries for the new filters are still on their way
                <TimeReportSkeleton />
              ) : filtered ? (
                <NoMatches
                  onClear={() => {
                    setProjectId(ALL);
                    setUserId(ALL);
                  }}
                />
              ) : (
                <EmptyState
                  icon={<IconClock />}
                  title={t("team.time.emptyTitle")}
                  description={t("team.time.empty")}
                  action={
                    <Button variant="outline" asChild>
                      <Link href={`/dashboard/teams/${teamId}/projects`}>
                        {t("team.time.openProjects")}
                      </Link>
                    </Button>
                  }
                />
              )
            ) : (
              <div className="flex flex-col gap-6">
                <p className="font-display text-2xl font-semibold tabular-nums">
                  {formatDuration(loaded.minutes)}
                  <span className="text-muted-foreground ml-2 text-sm font-normal">
                    {t("team.time.entryCount", { count: loaded.entries })}
                  </span>
                </p>

                {loaded.entries > TIME_REPORT_ENTRIES_MAX && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
                  >
                    {t("team.time.truncated", { max: TIME_REPORT_ENTRIES_MAX })}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <TotalsList
                    title={t("team.time.byPerson")}
                    totals={loaded.byPerson}
                    total={loaded.minutes}
                  />
                  <TotalsList
                    title={t("team.time.byProject")}
                    totals={loaded.byProject}
                    total={loaded.minutes}
                  />
                </div>

                <QueryView
                  // a failed further page is reported below the entries instead
                  query={{
                    ...pages,
                    isError: pages.isError && !pages.isFetchNextPageError,
                  }}
                  errorTitle={t("team.loadError.time")}
                  loading={<EntriesSkeleton />}
                >
                  {({ pages: loadedPages }) => (
                    <div className="overflow-hidden rounded-lg border">
                      <Table>
                        <TimeReportHead />
                        <TableBody>
                          {loadedPages
                            .flatMap((page) => page.entries)
                            .map((entry) => (
                              <TableRow key={entry.id}>
                                <TableCell className="whitespace-nowrap">
                                  {day(entry.date)}
                                </TableCell>
                                <TableCell>
                                  <CellText>
                                    {entry.user
                                      ? (entry.user.displayName ??
                                        entry.user.userName)
                                      : unknown}
                                  </CellText>
                                </TableCell>
                                <TableCell>
                                  <Link
                                    href={`/dashboard/teams/${teamId}/projects/${entry.task.project.id}`}
                                    className="hover:underline"
                                  >
                                    <CellText>
                                      {entry.task.project.name}
                                    </CellText>
                                  </Link>
                                </TableCell>
                                <TableCell>
                                  <CellText>{entry.task.task}</CellText>
                                </TableCell>
                                <TableCell className="text-muted-foreground">
                                  <CellText>{entry.note}</CellText>
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap tabular-nums">
                                  {formatDuration(entry.minutes)}
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </QueryView>

                {pages.isFetchNextPageError && !pages.isFetchingNextPage ? (
                  <ErrorState
                    size="compact"
                    title={t("team.loadError.time")}
                    error={pages.error}
                    onRetry={() => void pages.fetchNextPage()}
                  />
                ) : (
                  pages.hasNextPage &&
                  !pages.isPlaceholderData && (
                    <div className="flex justify-center">
                      <Button
                        variant="outline"
                        loading={pages.isFetchingNextPage}
                        onClick={() => void pages.fetchNextPage()}
                      >
                        {t("team.time.loadMore")}
                      </Button>
                    </div>
                  )
                )}
              </div>
            )
          }
        </QueryView>
      )}
    </>
  );
}
