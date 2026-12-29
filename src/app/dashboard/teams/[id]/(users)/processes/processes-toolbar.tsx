"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { IconX } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { useSession } from "~/context/SessionProvider";
import { ListSearch } from "~/components/list-toolbar";
import { OptionsError } from "~/components/forms/options-error";
import { personName } from "~/components/instance/process-people";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  hasProcessFilters,
  PROCESS_PERIODS,
  type ProcessListFilters,
} from "~/lib/process-list";
import { cn } from "~/lib/utils";

/** A select's value for "do not filter by this". */
const ALL = "all";

/** A labelled filter; the label also names the control for screen readers. */
function Filter({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={id} className="text-muted-foreground text-xs">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** Search, status and further filters above the process list. */
export function ProcessesToolbar({
  teamId,
  filters,
  search,
  onSearchChange,
  onChange,
  onReset,
}: {
  teamId: number;
  filters: ProcessListFilters;
  /** What is typed; becomes a filter after a moment. */
  search: string;
  onSearchChange: (value: string) => void;
  onChange: (change: Partial<ProcessListFilters>) => void;
  /** Clears everything but the status and the search. */
  onReset: () => void;
}) {
  const t = useTranslations();
  const { data: session } = useSession();
  const options = api.instance.filters.useQuery({ teamId });
  const ownId = Number(session?.user.id);
  // the signed-in user comes first: "what do I have to do?"
  const people = [...(options.data?.people ?? [])].sort(
    (a, b) =>
      Number(b.id === ownId) - Number(a.id === ownId) ||
      personName(a).localeCompare(personName(b)),
  );
  const ids = {
    template: React.useId(),
    person: React.useId(),
    period: React.useId(),
    from: React.useId(),
    to: React.useId(),
  };
  // the address may name what is not loaded yet, or does not exist
  const known = (value: number | "none" | null, among: { id: number }[]) =>
    value === null
      ? ALL
      : value === "none" || among.some((option) => option.id === value)
        ? String(value)
        : "";
  const placeholder = options.isPending
    ? t("common.loading")
    : t("common.unknown");

  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <ListSearch
          value={search}
          onChange={onSearchChange}
          placeholder={t("team.filter.process")}
        />
        <SegmentedControl
          label={t("components.list.scope")}
          value={filters.status}
          onValueChange={(status) => onChange({ status })}
          options={[
            { value: "OPEN", label: t("components.list.open") },
            { value: "COMPLETED", label: t("common.statuses.completed") },
            { value: "CANCELLED", label: t("common.statuses.cancelled") },
            { value: "ALL", label: t("components.list.all") },
          ]}
          className="max-w-full self-start overflow-x-auto sm:ml-auto sm:self-auto [&>button]:px-2.5"
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Filter
          id={ids.template}
          label={t("team.processes.filters.template")}
          className="w-full sm:w-56"
        >
          <Select
            value={known(filters.templateId, options.data?.templates ?? [])}
            onValueChange={(value) =>
              value !== "" &&
              onChange({ templateId: value === ALL ? null : Number(value) })
            }
          >
            <SelectTrigger id={ids.template} className="w-full">
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>
                {t("team.processes.filters.allTemplates")}
              </SelectItem>
              {options.data?.templates.map((template) => (
                <SelectItem key={template.id} value={String(template.id)}>
                  {template.active
                    ? template.name
                    : t("team.processes.filters.inactive", {
                        name: template.name,
                      })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Filter>

        <Filter
          id={ids.person}
          label={t("team.process.assignee")}
          className="min-w-36 flex-1 sm:w-48 sm:flex-none"
        >
          <Select
            value={known(filters.assignee, people)}
            onValueChange={(value) =>
              value !== "" &&
              onChange({
                assignee:
                  value === ALL
                    ? null
                    : value === "none"
                      ? "none"
                      : Number(value),
              })
            }
          >
            <SelectTrigger id={ids.person} className="w-full">
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>
                {t("team.processes.filters.everyone")}
              </SelectItem>
              <SelectItem value="none">
                {t("team.process.unassigned")}
              </SelectItem>
              {people.length > 0 && <SelectSeparator />}
              {people.map((person) => (
                <SelectItem key={person.id} value={String(person.id)}>
                  {person.id === ownId
                    ? t("team.processes.filters.me", {
                        name: personName(person),
                      })
                    : personName(person)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Filter>

        <Filter
          id={ids.period}
          label={t("team.processes.filters.started")}
          className="min-w-36 flex-1 sm:w-44 sm:flex-none"
        >
          <Select
            value={filters.period ?? ALL}
            onValueChange={(value) =>
              onChange({
                period:
                  value === ALL
                    ? null
                    : (value as ProcessListFilters["period"]),
                from: "",
                to: "",
              })
            }
          >
            <SelectTrigger id={ids.period} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>
                {t("team.processes.filters.anytime")}
              </SelectItem>
              {PROCESS_PERIODS.map((period) => (
                <SelectItem key={period} value={period}>
                  {t(`team.time.periods.${period}`)}
                </SelectItem>
              ))}
              <SelectItem value="custom">
                {t("team.processes.filters.custom")}
              </SelectItem>
            </SelectContent>
          </Select>
        </Filter>

        {filters.period === "custom" && (
          // stay together when there is no room for them in the first row
          <div className="flex flex-wrap items-end gap-3">
            <Filter id={ids.from} label={t("team.time.from")}>
              <Input
                id={ids.from}
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => onChange({ from: event.target.value })}
                className="w-40"
              />
            </Filter>
            <Filter id={ids.to} label={t("team.time.to")}>
              <Input
                id={ids.to}
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => onChange({ to: event.target.value })}
                className="w-40"
              />
            </Filter>
          </div>
        )}

        {hasProcessFilters(filters) && (
          <Button type="button" variant="ghost" onClick={onReset}>
            <IconX aria-hidden="true" />
            {t("components.list.noMatches.reset")}
          </Button>
        )}
      </div>
      <OptionsError query={options} />
    </div>
  );
}
