"use client";

import * as React from "react";
import { IconSearch } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { SEARCH_QUERY_MAX } from "~/lib/validators/limits";

export type ListScope = "open" | "all";

/** The search field above a list. */
export function ListSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Also the accessible name. */
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <IconSearch
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
      />
      <Input
        type="search"
        value={value}
        maxLength={SEARCH_QUERY_MAX}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pl-9"
      />
    </div>
  );
}

/** Search plus an "Open | All" switch above a project list. */
export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  scope,
  onScopeChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  scope: ListScope;
  onScopeChange: (scope: ListScope) => void;
}) {
  const t = useTranslations("components.list");

  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <ListSearch
        value={search}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
      />
      <SegmentedControl
        label={t("scope")}
        value={scope}
        onValueChange={onScopeChange}
        options={[
          { value: "open", label: t("open") },
          { value: "all", label: t("all") },
        ]}
        className="self-start sm:ml-auto sm:self-auto"
      />
    </div>
  );
}

/** Placeholder rows while a list loads; `row` is the skeleton of one row. */
export function ListSkeleton({
  row,
  rows = 4,
}: {
  row: React.ReactElement;
  rows?: number;
}) {
  return (
    <ul className="divide-y rounded-lg border" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <React.Fragment key={index}>{row}</React.Fragment>
      ))}
    </ul>
  );
}

/** Case-insensitive match of a query against several strings. */
export function matchesQuery(
  query: string,
  ...values: (string | null | undefined)[]
) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return values.some((value) => value?.toLowerCase().includes(needle));
}
