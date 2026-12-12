"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { ProcessTaskItem } from "~/types/api";
import { ChecklistItem } from "~/components/instance/checklist-item";
import { useInstanceTaskCheck } from "~/components/instance/task-check";

function ProcessTask({
  item,
  number,
  disabled,
}: {
  item: ProcessTaskItem;
  number: number;
  disabled: boolean;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [checked, setChecked] = useInstanceTaskCheck(item);

  return (
    <ChecklistItem
      number={number}
      title={item.task.task}
      description={item.task.description}
      checked={checked}
      onCheckedChange={setChecked}
      disabled={disabled}
      meta={
        checked && item.status === "COMPLETED" ? (
          <time
            dateTime={item.updatedAt.toISOString()}
            title={format.dateTime(item.updatedAt, {
              dateStyle: "full",
              timeStyle: "short",
            })}
          >
            {t("team.process.doneAt", {
              date: format.dateTime(item.updatedAt, {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
          </time>
        ) : null
      }
    />
  );
}

/** The process' tasks as a numbered checklist, in template order. */
export default function ProcessTasksTable({
  instances,
  disabled,
}: {
  instances: ProcessTaskItem[];
  disabled: boolean;
}) {
  const tasks = React.useMemo(
    () => [...instances].sort((a, b) => a.task.order - b.task.order),
    [instances],
  );

  return (
    <ol className="divide-y overflow-hidden rounded-lg border">
      {tasks.map((item, index) => (
        <ProcessTask
          key={item.id}
          item={item}
          number={index + 1}
          disabled={disabled}
        />
      ))}
    </ol>
  );
}
