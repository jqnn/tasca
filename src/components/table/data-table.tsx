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
import { PageHeader } from "~/components/ui/site-header";
import { cn } from "~/lib/utils";
import { useTranslations } from "next-intl";

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData>[];
  onButtonClick?: () => void | null;
  buttonText?: string | null;
  /** Renders a page header with this title; the add button sits next to it. */
  title?: string;
  description?: string;
  /** Text shown when there are no rows. */
  emptyText?: string;
  /** More header buttons, shown before the add button. */
  headerActions?: ReactNode;
  children?: ReactNode | null;
  className?: string | undefined;
}

export function DataTable<TData>({
  data,
  columns,
  onButtonClick,
  buttonText,
  title,
  description,
  emptyText,
  headerActions,
  children,
  className,
}: DataTableProps<TData>) {
  const t = useTranslations();
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const addButton =
    onButtonClick || headerActions ? (
      <div className="flex flex-wrap items-center gap-2">
        {headerActions}
        {onButtonClick && (
          <Button onClick={onButtonClick}>
            <IconPlus aria-hidden="true" />
            {buttonText ?? t("common.add")}
          </Button>
        )}
      </div>
    ) : null;

  return (
    <div className={cn("w-full", className)}>
      {title ? (
        <PageHeader
          title={title}
          description={description}
          actions={addButton}
        />
      ) : (
        addButton && <div className="flex justify-end pb-4">{addButton}</div>
      )}

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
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
            {table.getRowModel().rows?.length ? (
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
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  className="text-muted-foreground h-24 text-center"
                  colSpan={columns.length}
                >
                  {emptyText ?? t("common.table.no-results")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {children}
    </div>
  );
}
