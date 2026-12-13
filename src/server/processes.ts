import "server-only";

import type { Prisma } from "@prisma/client";

/**
 * Starts a process from a template: one empty value per template field, one
 * open task per template task and, if needed, an empty signature. Run it in
 * a transaction. Returns `null` if the template does not exist (any more) or
 * does not belong to `teamId`.
 */
export async function createProcessFromTemplate(
  tx: Prisma.TransactionClient,
  input: {
    templateId: number;
    teamId: number;
    createdById: number | null;
    scheduleId?: number | null;
  },
) {
  const template = await tx.template.findUnique({
    where: { id: input.templateId },
    include: {
      TemplateField: { select: { id: true } },
      TemplateTask: { select: { id: true } },
    },
  });
  if (template?.teamId !== input.teamId) return null;

  const instance = await tx.instanceTemplate.create({
    data: {
      teamId: input.teamId,
      templateId: input.templateId,
      createdById: input.createdById,
      scheduleId: input.scheduleId ?? null,
    },
  });

  if (template.TemplateField.length > 0) {
    await tx.instanceField.createMany({
      data: template.TemplateField.map((field) => ({
        fieldId: field.id,
        instanceId: instance.id,
        value: "",
      })),
    });
  }

  if (template.TemplateTask.length > 0) {
    await tx.instanceTask.createMany({
      data: template.TemplateTask.map((task) => ({
        taskId: task.id,
        instanceId: instance.id,
      })),
    });
  }

  if (template.needsSignature) {
    await tx.signature.create({ data: { instanceId: instance.id } });
  }

  return { instance, templateName: template.name };
}
