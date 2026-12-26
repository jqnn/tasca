import "server-only";

import { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import {
  checkFieldValue,
  initialFieldValue,
  stringList,
} from "~/lib/process-fields";
import { localToday } from "~/lib/process-schedule";
import type { FieldValues } from "~/lib/validators";
import type { db as appDb } from "~/server/db";
import { recordProcessEvent } from "~/server/process-history";

type Tx = Prisma.TransactionClient;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a process copies from its template. */
const templateContent = {
  TemplateField: { orderBy: [{ order: "asc" }, { id: "asc" }] },
  TemplateTask: { orderBy: [{ order: "asc" }, { id: "asc" }] },
} satisfies Prisma.TemplateInclude;

type TemplateWithContent = Prisma.TemplateGetPayload<{
  include: typeof templateContent;
}>;
type TemplateFieldRow = TemplateWithContent["TemplateField"][number];
type TemplateTaskRow = TemplateWithContent["TemplateTask"][number];

/** JSON column value of a string list; `DbNull` for none. */
function jsonList(value: unknown) {
  const list = stringList(value);
  return list.length > 0 ? list : Prisma.DbNull;
}

/** The snapshot of a template field stored on the process. */
function fieldSnapshot(field: TemplateFieldRow) {
  return {
    label: field.label,
    placeHolder: field.placeHolder,
    fieldType: field.fieldType,
    options:
      field.fieldType === "SELECT" ? jsonList(field.options) : Prisma.DbNull,
    required: field.required,
    order: field.order,
  };
}

/**
 * The snapshot of a template step. Its condition points to the process'
 * copy of the condition field (`fieldIds`: template field id → process field id).
 */
function stepSnapshot(task: TemplateTaskRow, fieldIds: Map<number, number>) {
  const conditionFieldId =
    task.conditionFieldId !== null
      ? (fieldIds.get(task.conditionFieldId) ?? null)
      : null;
  return {
    title: task.task,
    description: task.description,
    order: task.order,
    conditionFieldId,
    conditionValues:
      conditionFieldId !== null
        ? jsonList(task.conditionValues)
        : Prisma.DbNull,
  };
}

/**
 * Creates the process' copies of the given template fields. `values` (by
 * template field) win over the field's default.
 */
async function copyFields(
  tx: Tx,
  instanceId: number,
  fields: TemplateFieldRow[],
  fieldIds: Map<number, number>,
  values: ReadonlyMap<number, string> = new Map(),
) {
  for (const field of fields) {
    const created = await tx.instanceField.create({
      data: {
        instanceId,
        fieldId: field.id,
        value:
          values.get(field.id) ?? initialFieldValue(field, field.defaultValue),
        ...fieldSnapshot(field),
      },
      select: { id: true },
    });
    fieldIds.set(field.id, created.id);
  }
}

/**
 * Creates the process' open copies of the given template steps, with their
 * assignees (unless they have left the team) and their due dates, counted
 * from `startedOn`, the day the process was started.
 */
async function copySteps(
  tx: Tx,
  instance: { id: number; teamId: number },
  tasks: TemplateTaskRow[],
  fieldIds: Map<number, number>,
  startedOn: Date,
) {
  if (tasks.length === 0) return;
  const assigneeIds = [
    ...new Set(tasks.flatMap((task) => task.assigneeId ?? [])),
  ];
  const members =
    assigneeIds.length > 0
      ? await tx.teamMember.findMany({
          where: { teamId: instance.teamId, userId: { in: assigneeIds } },
          select: { userId: true },
        })
      : [];
  const memberIds = new Set(members.map((member) => member.userId));

  await tx.instanceTask.createMany({
    data: tasks.map((task) => ({
      instanceId: instance.id,
      taskId: task.id,
      ...stepSnapshot(task, fieldIds),
      assigneeId:
        task.assigneeId !== null && memberIds.has(task.assigneeId)
          ? task.assigneeId
          : null,
      dueDate:
        task.dueAfterDays !== null
          ? new Date(startedOn.getTime() + task.dueAfterDays * DAY_MS)
          : null,
    })),
  });
}

/**
 * Throws BAD_REQUEST unless every value belongs to a field of the template
 * and suits it.
 */
export async function assertTemplateFieldValues(
  db: Pick<typeof appDb, "templateField">,
  templateId: number,
  values: FieldValues | undefined,
) {
  if (!values?.length) return;
  const fields = new Map(
    (
      await db.templateField.findMany({
        where: { templateId },
        select: { id: true, label: true, fieldType: true, options: true },
      })
    ).map((field) => [field.id, field]),
  );
  for (const { fieldId, value } of values) {
    const field = fields.get(fieldId);
    const problem = field
      ? checkFieldValue(field, value)
      : "The field is not part of the template";
    if (problem) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `${field?.label ?? `Field ${fieldId}`}: ${problem}.`,
      });
    }
  }
}

/**
 * Throws PRECONDITION_FAILED if the template is deactivated: it starts no new
 * processes, schedules or projects any more (its existing processes stay).
 * A missing template passes; callers check existence and team separately.
 */
export async function assertTemplateActive(
  db: {
    template: {
      findUnique: (args: {
        where: { id: number };
        select: { active: true };
      }) => Promise<{ active: boolean } | null>;
    };
  },
  templateId: number,
) {
  const template = await db.template.findUnique({
    where: { id: templateId },
    select: { active: true },
  });
  if (template && !template.active) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "The template is deactivated.",
    });
  }
}

/**
 * Starts a process from a template: a copy of every template field and step
 * (open), and, if needed, an empty signature. Later template changes do not
 * affect the process (see `updateProcessToTemplate`). A field starts with its
 * value in `values`, else the one the schedule fixes, else its default.
 * Run it in a transaction. Returns `null` if the template does not exist (any
 * more), does not belong to `teamId` or is deactivated.
 */
export async function createProcessFromTemplate(
  tx: Tx,
  input: {
    templateId: number;
    teamId: number;
    createdById: number | null;
    scheduleId?: number | null;
    assigneeId?: number | null;
    dueDate?: Date | null;
    /** Checked by the caller (see {@link assertTemplateFieldValues}). */
    values?: FieldValues;
  },
  now = new Date(),
) {
  const template = await tx.template.findUnique({
    where: { id: input.templateId },
    include: templateContent,
  });
  if (template?.teamId !== input.teamId || !template.active) return null;

  const scheduleId = input.scheduleId ?? null;
  const instance = await tx.instanceTemplate.create({
    data: {
      teamId: input.teamId,
      templateId: input.templateId,
      templateVersion: template.version,
      createdById: input.createdById,
      scheduleId,
      assigneeId: input.assigneeId ?? null,
      dueDate: input.dueDate ?? null,
    },
  });
  await recordProcessEvent(
    tx,
    scheduleId === null
      ? { instanceId: instance.id, userId: input.createdById, type: "STARTED" }
      : { instanceId: instance.id, userId: null, type: "SCHEDULED" },
    now,
  );

  const values = new Map<number, string>();
  if (scheduleId !== null) {
    const fields = new Map(
      template.TemplateField.map((field) => [field.id, field]),
    );
    const fixed = await tx.processScheduleValue.findMany({
      where: { scheduleId },
    });
    for (const { fieldId, value } of fixed) {
      // the field may have changed since the schedule was set up
      const field = fields.get(fieldId);
      if (field && initialFieldValue(field, value) !== "") {
        values.set(fieldId, value);
      }
    }
  }
  for (const { fieldId, value } of input.values ?? []) {
    values.set(fieldId, value);
  }

  // before the steps: they need the ids of the copied condition fields
  const fieldIds = new Map<number, number>();
  await copyFields(tx, instance.id, template.TemplateField, fieldIds, values);
  await copySteps(
    tx,
    instance,
    template.TemplateTask,
    fieldIds,
    localToday(now),
  );

  if (template.needsSignature) {
    await tx.signature.create({ data: { instanceId: instance.id } });
  }

  return { instance, templateName: template.name };
}

/**
 * Brings an open process up to the current state of its template:
 *
 * - fields and steps still in the template get its current label, text,
 *   order, choices and condition; their values, states, notes, assignees and
 *   due dates stay,
 * - fields and steps added to the template since are added, like in a new
 *   process,
 * - fields and steps removed from the template are removed; the history keeps
 *   the values they had,
 * - a signature is added or removed as the template now requires.
 *
 * Run it in a transaction. `userId` is who asked for the update. Returns
 * `null` if the template is gone.
 */
export async function updateProcessToTemplate(
  tx: Tx,
  instanceId: number,
  userId: number,
) {
  const instance = await tx.instanceTemplate.findUnique({
    where: { id: instanceId },
    include: {
      template: { include: templateContent },
      InstanceField: {
        select: { id: true, fieldId: true, label: true, value: true },
      },
      InstanceTask: { select: { id: true, taskId: true } },
      Signature: { select: { id: true } },
    },
  });
  if (!instance) return null;
  const { template } = instance;
  await recordProcessEvent(tx, {
    instanceId,
    userId,
    type: "TEMPLATE_UPDATED",
  });

  // fields
  const templateFieldIds = new Set(template.TemplateField.map((f) => f.id));
  const removedFields = instance.InstanceField.filter(
    (field) => field.fieldId === null || !templateFieldIds.has(field.fieldId),
  );
  if (removedFields.length > 0) {
    for (const field of removedFields) {
      if (field.value.trim() === "") continue;
      await recordProcessEvent(tx, {
        instanceId,
        userId,
        type: "FIELD_REMOVED",
        target: { id: field.id, name: field.label },
        oldValue: field.value,
      });
    }
    await tx.instanceField.deleteMany({
      where: { id: { in: removedFields.map((field) => field.id) } },
    });
  }
  const fieldIds = new Map<number, number>();
  const existingFields = new Map(
    instance.InstanceField.filter((field) => field.fieldId !== null).map(
      (field) => [field.fieldId!, field.id],
    ),
  );
  const addedFields: TemplateFieldRow[] = [];
  for (const field of template.TemplateField) {
    const existing = existingFields.get(field.id);
    if (existing === undefined) {
      addedFields.push(field);
      continue;
    }
    fieldIds.set(field.id, existing);
    await tx.instanceField.update({
      where: { id: existing },
      data: fieldSnapshot(field),
    });
  }
  await copyFields(tx, instance.id, addedFields, fieldIds);

  // steps
  const templateTaskIds = new Set(template.TemplateTask.map((t) => t.id));
  const removedSteps = instance.InstanceTask.filter(
    (step) => step.taskId === null || !templateTaskIds.has(step.taskId),
  );
  if (removedSteps.length > 0) {
    await tx.instanceTask.deleteMany({
      where: { id: { in: removedSteps.map((step) => step.id) } },
    });
  }
  const existingSteps = new Map(
    instance.InstanceTask.filter((step) => step.taskId !== null).map((step) => [
      step.taskId!,
      step.id,
    ]),
  );
  const addedSteps: TemplateTaskRow[] = [];
  for (const task of template.TemplateTask) {
    const existing = existingSteps.get(task.id);
    if (existing === undefined) {
      addedSteps.push(task);
      continue;
    }
    await tx.instanceTask.update({
      where: { id: existing },
      data: stepSnapshot(task, fieldIds),
    });
  }
  await copySteps(
    tx,
    instance,
    addedSteps,
    fieldIds,
    localToday(instance.createdAt),
  );
  const assigned = addedSteps.filter((task) => task.assigneeId !== null);
  const addedStepIds =
    assigned.length > 0
      ? (
          await tx.instanceTask.findMany({
            where: {
              instanceId: instance.id,
              taskId: { in: assigned.map((task) => task.id) },
            },
            select: { id: true },
          })
        ).map((step) => step.id)
      : [];

  // signature: an existing one is kept while the template still needs it
  if (template.needsSignature && !instance.Signature) {
    await tx.signature.create({ data: { instanceId: instance.id } });
  } else if (!template.needsSignature && instance.Signature) {
    await tx.signature.delete({ where: { id: instance.Signature.id } });
  }

  await tx.instanceTemplate.update({
    where: { id: instance.id },
    data: { templateVersion: template.version },
  });

  return {
    templateName: template.name,
    added: addedFields.length + addedSteps.length,
    removed: removedFields.length + removedSteps.length,
    /** New steps that came with an assignee. */
    addedStepIds,
  };
}

/**
 * Raises the template's version after a change of its fields, steps or
 * signature, so its processes can tell they were started from an older state.
 */
export async function bumpTemplateVersion(
  db: Pick<Tx, "template">,
  templateId: number,
) {
  await db.template.update({
    where: { id: templateId },
    data: { version: { increment: 1 } },
  });
}
