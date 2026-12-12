import type { Row } from "@tanstack/react-table";
import { IconEdit, IconTrash } from "@tabler/icons-react";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";

interface RowData {
  id: number;
}

export interface TableActionLabels {
  /** Accessible name of the edit button. Defaults to the translated "Edit". */
  editLabel?: string;
  /** Accessible name of the delete button. Defaults to the translated "Delete". */
  deleteLabel?: string;
}

function TableActionButtons({
  id,
  isDisabled,
  onEditClick,
  onDeleteClick,
  editLabel,
  deleteLabel,
}: {
  id: number;
  isDisabled: boolean;
  onEditClick?: ((value: number) => void) | null;
  onDeleteClick?: ((value: number) => void) | null;
} & TableActionLabels) {
  const t = useTranslations("components.tableActions");
  const edit = editLabel ?? t("edit");
  const remove = deleteLabel ?? t("delete");

  return (
    <div className={"flex flex-row justify-center gap-2"}>
      {onEditClick && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={edit}
          title={edit}
          disabled={isDisabled}
          onClick={() => onEditClick(id)}
        >
          <IconEdit aria-hidden="true" />
        </Button>
      )}
      {onDeleteClick && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={remove}
          title={remove}
          disabled={isDisabled}
          onClick={() => onDeleteClick(id)}
        >
          <IconTrash aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

/**
 * Builds an "actions" column with icon-only, keyboard-accessible edit/delete
 * buttons. `labels` optionally overrides their (translated) accessible names.
 */
export default function TableActions<TData extends RowData>(
  title: string,
  onEditClick?: ((value: number) => void) | null,
  onDeleteClick?: ((value: number) => void) | null,
  disabled?: ((value: TData) => boolean) | null,
  labels: TableActionLabels = {},
) {
  return {
    accessorKey: "actions",
    header: () => <div className={"text-center"}>{title}</div>,
    cell: ({ row }: { row: Row<TData> }) => {
      const value = row.original;
      if (value === undefined || value === null) {
        return null;
      }

      return (
        <TableActionButtons
          id={value.id ?? 0}
          isDisabled={disabled ? disabled(value) : false}
          onEditClick={onEditClick}
          onDeleteClick={onDeleteClick}
          {...labels}
        />
      );
    },
  };
}
