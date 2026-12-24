"use client";

import type { ReactNode } from "react";
import * as React from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { IconPlus } from "@tabler/icons-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/table/table";
import { Button } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state";
import { ErrorState } from "~/components/ui/error-state";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { type QueryLike, StaleNotice } from "~/components/query-view";
import { cn } from "~/lib/utils";
import { useTranslations } from "next-intl";

interface DataTableProps<TData> {
  /** `undefined` while the rows are not known, which is not "no rows". */
  data: TData[] | undefined;
  /** The query behind `data`; tells whether it is loading or has failed. */
  query: QueryLike<unknown>;
  /** What failed, e.g. "The members could not be loaded". */
  errorTitle: string;
  columns: ColumnDef<TData>[];
  onButtonClick?: () => void | null;
  buttonText?: string | null;
  /** Renders a page header with this title; the add button sits next to it. */
  title?: string;
  description?: string;
  /** What belongs in here; shown with the add button when there are no rows. */
  empty: {
    icon: ReactNode;
    title: string;
    description: string;
    /** Replaces the add button. */
    action?: ReactNode;
  };
  /** More header buttons, shown before the add button. */
  headerActions?: ReactNode;
  children?: ReactNode | null;
  className?: string | undefined;
}

const NO_ROWS: never[] = [];
const SKELETON_ROWS = 4;

export function DataTable<TData>({
  data,
  query,
  errorTitle,
  columns,
  onButtonClick,
  buttonText,
  title,
  description,
  empty,
  headerActions,
  children,
  className,
}: DataTableProps<TData>) {
  const t = useTranslations();
  const table = useReactTable({
    data: data ?? NO_ROWS,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const failed = data === undefined && query.isError;
  const isEmpty = data?.length === 0;

  const addButton = onButtonClick ? (
    <Button onClick={onButtonClick}>
      <IconPlus aria-hidden="true" />
      {buttonText ?? t("common.add")}
    </Button>
  ) : null;
  const actions =
    addButton || headerActions ? (
      <div className="flex flex-wrap items-center gap-2">
        {headerActions}
        {addButton}
      </div>
    ) : null;

  return (
    <div className={cn("w-full", className)}>
      {title ? (
        <PageHeader title={title} description={description} actions={actions} />
      ) : (
        // the empty state brings its own add button
        actions &&
        !isEmpty && <div className="flex justify-end pb-4">{actions}</div>
      )}

      {failed ? (
        <ErrorState
          title={errorTitle}
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <>
          {query.isError && <StaleNotice query={query} />}
          {isEmpty ? (
            <EmptyState action={addButton} {...empty} />
          ) : (
            <div
              className="overflow-hidden rounded-lg border"
              aria-busy={data === undefined || undefined}
            >
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow
                      key={headerGroup.id}
                      className="hover:bg-transparent"
                    >
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {data === undefined ? (
                    <SkeletonRows columns={columns.length} />
                  ) : (
                    table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}

      {children}
    </div>
  );
}

/** Rows as high as the real ones, below the real column headers. */
function SkeletonRows({ columns }: { columns: number }) {
  return Array.from({ length: SKELETON_ROWS }, (_, row) => (
    <TableRow key={row} className="hover:bg-transparent">
      {Array.from({ length: columns }, (_, column) => (
        <TableCell key={column}>
          <Skeleton
            className={cn("h-4", SKELETON_WIDTHS[(row + column) % 3])}
          />
        </TableCell>
      ))}
    </TableRow>
  ));
}

const SKELETON_WIDTHS = ["w-24", "w-32", "w-20"];
