"use client";

import * as React from "react";
import { forwardRef, type ReactNode, useEffect, useState } from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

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

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { IconPlus } from "@tabler/icons-react";
import { useTranslations } from "next-intl";

interface HasId {
  id?: string | number;
}

type SortableTableRowProps = {
  id: string;
  children: React.ReactNode;
};

const SortableTableRow = forwardRef<HTMLTableRowElement, SortableTableRowProps>(
  ({ id, children }, ref) => {
    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({ id });

    const style: React.CSSProperties = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.5 : 1,
    };

    return (
      <TableRow
        ref={(node) => {
          setNodeRef(node);
          if (typeof ref === "function") {
            ref(node);
          } else if (ref && typeof ref === "object") {
            if (node) {
              (ref as React.RefObject<HTMLTableRowElement>).current = node;
            }
          }
        }}
        style={style}
        {...attributes}
      >
        <TableCell className="w-8 px-2">
          <span
            {...listeners}
            className="text-muted-foreground hover:text-foreground flex cursor-grab touch-none items-center active:cursor-grabbing"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </span>
        </TableCell>
        {children}
      </TableRow>
    );
  },
);
SortableTableRow.displayName = "SortableTableRow";

interface DataTableProps<TData extends HasId> {
  data: TData[];
  columns: ColumnDef<TData>[];
  onButtonClick?: (() => void) | null;
  buttonText?: string | null;
  children?: ReactNode | null;
  /** Saves the new order; the button waits for it and stays if it fails. */
  onSaveButtonClick?: (newData: TData[]) => Promise<unknown>;
  /** What belongs in here; shown with the add button when there are no rows. */
  empty: { icon: ReactNode; title: string; description: string };
  getRowId?: (row: TData, index: number) => string;
}

export function SortableDataTable<TData extends HasId>({
  data,
  columns,
  onButtonClick,
  buttonText,
  children,
  onSaveButtonClick,
  empty,
  getRowId,
}: DataTableProps<TData>): React.JSX.Element {
  const t = useTranslations();
  const [items, setItems] = useState<TData[]>(data);
  const [updated, setUpdate] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setItems(data);
    setUpdate(false);
  }, [data]);

  const getId = React.useCallback(
    (row: TData, index: number): string =>
      getRowId
        ? getRowId(row, index)
        : row.id !== undefined
          ? String(row.id)
          : index.toString(),
    [getRowId],
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    // rows can also be moved with space + arrow keys
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: DragEndEvent): void {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = items.findIndex((row, i) => getId(row, i) === active.id);
      const newIndex = items.findIndex((row, i) => getId(row, i) === over.id);
      if (oldIndex === -1 || newIndex === -1) return;

      const newItems = arrayMove(items, oldIndex, newIndex);
      setItems(newItems);
      setUpdate(true);
    }
  }

  async function save() {
    if (!onSaveButtonClick) return;
    setSaving(true);
    try {
      await onSaveButtonClick(items);
      setUpdate(false);
    } catch {
      // the caller has reported it; the button stays to try again
    } finally {
      setSaving(false);
    }
  }

  const addButton = onButtonClick ? (
    <Button onClick={onButtonClick}>
      <IconPlus aria-hidden="true" />
      {buttonText ?? t("common.add")}
    </Button>
  ) : null;

  if (items.length === 0) {
    return (
      <div className="w-full">
        <EmptyState {...empty} action={addButton} />
        {children}
      </div>
    );
  }

  return (
    <div className="w-full">
      {addButton && <div className="flex justify-end pb-4">{addButton}</div>}

      <div className="overflow-hidden rounded-lg border">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={items.map((row, i) => getId(row, i))}
            strategy={verticalListSortingStrategy}
          >
            <Table className={"overflow-hidden"}>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    <TableHead className="w-8 px-2" />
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
                {items.map((row, rowIndex) => {
                  const rowId = getId(row, rowIndex);
                  const tableRow = table.getRowModel().rows[rowIndex];
                  if (!tableRow) return null;

                  return (
                    <SortableTableRow key={rowId} id={rowId}>
                      {tableRow.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </SortableTableRow>
                  );
                })}
              </TableBody>
            </Table>
          </SortableContext>
        </DndContext>
      </div>

      {updated && onSaveButtonClick && (
        <div className="flex justify-end pt-4">
          <Button
            variant="default"
            loading={saving}
            onClick={() => void save()}
          >
            {t("common.table.save-order.text")}
          </Button>
        </div>
      )}

      {children}
    </div>
  );
}
