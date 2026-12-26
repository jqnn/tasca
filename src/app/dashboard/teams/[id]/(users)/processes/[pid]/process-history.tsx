"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  IconBan,
  IconCalendarDue,
  IconCheck,
  IconCircleCheck,
  IconNote,
  IconPencil,
  IconPlayerPlay,
  IconRefresh,
  IconRepeat,
  IconRotate,
  IconTrash,
  IconSignature,
  IconUser,
} from "@tabler/icons-react";
import { api, type RouterOutputs } from "~/trpc/react";
import type { ProcessDetail } from "~/types/api";
import { QueryView } from "~/components/query-view";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { personName } from "~/components/instance/process-people";
import { isIsoDate } from "~/lib/process-fields";
import {
  isProcessEventType,
  type ProcessEventType,
} from "~/lib/process-history";

type HistoryEvent = RouterOutputs["instance"]["history"]["events"][number];

const ICONS: Record<ProcessEventType, typeof IconPencil> = {
  STARTED: IconPlayerPlay,
  SCHEDULED: IconRepeat,
  FIELD_CHANGED: IconPencil,
  FIELD_REMOVED: IconTrash,
  STEP_COMPLETED: IconCheck,
  STEP_SKIPPED: IconBan,
  STEP_REOPENED: IconRotate,
  STEP_NOTE_CHANGED: IconNote,
  STEP_ASSIGNEE_CHANGED: IconUser,
  STEP_DUE_DATE_CHANGED: IconCalendarDue,
  ASSIGNEE_CHANGED: IconUser,
  DUE_DATE_CHANGED: IconCalendarDue,
  SIGNED: IconSignature,
  COMPLETED: IconCircleCheck,
  CANCELLED: IconBan,
  REOPENED: IconRotate,
  TEMPLATE_UPDATED: IconRefresh,
};

/** What an entry's old and new value are; the other types have none to show. */
const VALUES: Partial<
  Record<ProcessEventType, "field" | "text" | "person" | "date">
> = {
  FIELD_CHANGED: "field",
  FIELD_REMOVED: "field",
  STEP_NOTE_CHANGED: "text",
  STEP_ASSIGNEE_CHANGED: "person",
  STEP_DUE_DATE_CHANGED: "date",
  ASSIGNEE_CHANGED: "person",
  DUE_DATE_CHANGED: "date",
  CANCELLED: "text",
};

function EventRow({
  event,
  type,
  dateFields,
}: {
  event: HistoryEvent;
  type: ProcessEventType;
  /** Fields whose values are dates. */
  dateFields: ReadonlySet<number>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const Icon = ICONS[type];
  const kind = VALUES[type];

  const day = (value: string) =>
    isIsoDate(value)
      ? format.dateTime(new Date(`${value}T00:00:00Z`), {
          dateStyle: "medium",
          timeZone: "UTC",
        })
      : value;
  const show = (value: string | null) => {
    if (value === null) {
      return kind === "person"
        ? t("team.process.unassigned")
        : kind === "date"
          ? t("team.process.noDueDate")
          : t("team.process.history.empty");
    }
    const isDate =
      kind === "date" ||
      (kind === "field" &&
        event.targetId !== null &&
        dateFields.has(event.targetId));
    return isDate ? day(value) : value;
  };

  const account = event.user ? personName(event.user) : null;
  // e.g. a colleague signed on the device of the signed-in user
  const forSomeoneElse =
    type === "SIGNED" && event.newValue !== null && event.newValue !== account;
  const text = t.rich(
    forSomeoneElse
      ? "team.process.history.events.SIGNED_FOR"
      : `team.process.history.events.${type}`,
    {
      name: account ?? t("common.unknown"),
      target: event.targetName ?? "",
      signer: event.newValue ?? "",
      b: (chunks) => <span className="font-medium">{chunks}</span>,
    },
  );
  const sameYear = event.createdAt.getFullYear() === new Date().getFullYear();

  return (
    <li className="flex flex-wrap gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm sm:flex-nowrap">
      <Icon
        aria-hidden="true"
        className="text-muted-foreground mt-0.5 size-4 shrink-0"
      />
      <div className="min-w-0 flex-1 basis-48">
        <p className="wrap-anywhere">{text}</p>
        {kind && (
          <p className="text-muted-foreground line-clamp-4 wrap-anywhere whitespace-pre-line">
            {event.oldValue !== null && (
              <>
                {show(event.oldValue)}
                {type !== "FIELD_REMOVED" && (
                  <>
                    <span aria-hidden="true"> → </span>
                    <span className="sr-only">
                      {t("team.process.history.changedTo")}
                    </span>
                  </>
                )}
              </>
            )}
            {type !== "FIELD_REMOVED" && (
              <span className="text-foreground">{show(event.newValue)}</span>
            )}
          </p>
        )}
      </div>
      <time
        dateTime={event.createdAt.toISOString()}
        title={format.dateTime(event.createdAt, {
          dateStyle: "full",
          timeStyle: "medium",
        })}
        className="text-muted-foreground ml-7 shrink-0 text-xs leading-5 whitespace-nowrap tabular-nums sm:ml-0"
      >
        {format.dateTime(event.createdAt, {
          day: "2-digit",
          month: "2-digit",
          year: sameYear ? undefined : "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </time>
    </li>
  );
}

function HistorySkeleton() {
  return (
    <ul className="divide-y rounded-lg border" aria-busy="true">
      {[0, 1, 2].map((index) => (
        <li key={index} className="flex h-10 items-center gap-3 px-4">
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </li>
      ))}
    </ul>
  );
}

/** Who changed what about a process, and when; newest first. */
export default function ProcessHistory({
  process,
}: {
  process: ProcessDetail;
}) {
  const t = useTranslations();
  const query = api.instance.history.useInfiniteQuery(
    { id: process.id },
    { getNextPageParam: (page) => page.nextCursor },
  );
  const dateFields = React.useMemo(
    () =>
      new Set(
        process.InstanceField.filter((field) => field.fieldType === "DATE").map(
          (field) => field.id,
        ),
      ),
    [process.InstanceField],
  );

  return (
    <QueryView
      query={{
        ...query,
        // a failed further page is not the end of the ones shown
        isError: query.isError && !query.isFetchNextPageError,
      }}
      errorTitle={t("team.loadError.history")}
      size="compact"
      loading={<HistorySkeleton />}
    >
      {(data) => (
        <div className="flex flex-col items-start gap-3">
          <ol className="w-full divide-y rounded-lg border">
            {data.pages
              .flatMap((page) => page.events)
              .map((event) =>
                // written by a newer version of tasca
                isProcessEventType(event.type) ? (
                  <EventRow
                    key={event.id}
                    event={event}
                    type={event.type}
                    dateFields={dateFields}
                  />
                ) : null,
              )}
          </ol>
          {query.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchNextPageError
                ? t("errors.retry")
                : t("team.process.history.more")}
            </Button>
          )}
        </div>
      )}
    </QueryView>
  );
}
