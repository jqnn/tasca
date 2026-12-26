import { TRPCError } from "@trpc/server";
import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  copyTemplateInput,
  createTemplateInput,
  findTemplatesInput,
  idInput,
  importTemplateInput,
  setTemplateActiveInput,
  updateTemplateInput,
} from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";
import {
  createTemplateFromDefinition,
  templateDefinitionOf,
  templateExportOf,
  templateTransferInclude,
} from "~/server/template-transfer";

export const templateRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findTemplatesInput)
    .query(async ({ ctx, input }) => {
      // members need the template list to start processes
      await assertTeamRole(ctx, input.teamId);
      return ctx.db.template.findMany({
        where: {
          teamId: input.teamId,
          ...(!input.includeInactive && { active: true }),
        },
        include: {
          createdBy: {
            select: publicUserSelect,
          },
        },
      });
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
    return ctx.db.template.findUnique({
      where: { id: input.id },
      include: {
        createdBy: { select: publicUserSelect },
        TemplateTask: { include: { assignee: { select: publicUserSelect } } },
        TemplateField: true,
      },
    });
  }),

  create: protectedProcedure
    .input(createTemplateInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "ADMINISTRATOR");
      const template = await ctx.db.template.create({
        data: {
          teamId: input.teamId,
          name: input.name,
          description: input.description ?? null,
          createdById: ctx.user.id,
          needsSignature: input.signature,
        },
      });
      await audit(ctx.db, {
        action: "TEMPLATE_CREATED",
        actor: actorOf(ctx),
        target: { id: template.id, name: template.name },
        team: { id: template.teamId },
      });
      return template;
    }),

  /** Renames a template or changes whether its processes need a signature. */
  update: protectedProcedure
    .input(updateTemplateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
      const current = await ctx.db.template.findUnique({
        where: { id: input.id },
        select: { needsSignature: true },
      });
      if (!current) throw new TRPCError({ code: "NOT_FOUND" });
      const template = await ctx.db.template.update({
        where: { id: input.id },
        data: {
          name: input.name,
          description: input.description ?? null,
          needsSignature: input.signature,
          // processes only copy fields, steps and the signature requirement
          ...(current.needsSignature !== input.signature && {
            version: { increment: 1 },
          }),
        },
      });
      await audit(ctx.db, {
        action: "TEMPLATE_UPDATED",
        actor: actorOf(ctx),
        target: { id: template.id, name: template.name },
        team: { id: template.teamId },
      });
      return template;
    }),

  /** The template as the content of a JSON file (see `templateExport`). */
  export: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
    const template = await ctx.db.template.findUnique({
      where: { id: input.id },
      include: templateTransferInclude,
    });
    if (!template) throw new TRPCError({ code: "NOT_FOUND" });
    return templateExportOf(template);
  }),

  /**
   * Copies a template with its fields and steps, within its team or into
   * another team the caller administers. Processes and schedules stay.
   */
  copy: protectedProcedure
    .input(copyTemplateInput)
    .mutation(async ({ ctx, input }) => {
      const sourceTeamId = await assertResourceRole(
        ctx,
        "template",
        input.id,
        "ADMINISTRATOR",
      );
      if (input.teamId !== sourceTeamId) {
        await assertTeamRole(ctx, input.teamId, "ADMINISTRATOR");
      }
      const template = await ctx.db.$transaction(async (tx) => {
        const source = await tx.template.findUnique({
          where: { id: input.id },
          include: templateTransferInclude,
        });
        if (!source) throw new TRPCError({ code: "NOT_FOUND" });
        return createTemplateFromDefinition(tx, {
          teamId: input.teamId,
          createdById: ctx.user.id,
          definition: { ...templateDefinitionOf(source), name: input.name },
        });
      });
      await audit(ctx.db, {
        action: "TEMPLATE_COPIED",
        actor: actorOf(ctx),
        target: { id: template.id, name: template.name },
        team: { id: template.teamId },
        details: { sourceTemplateId: input.id, sourceTeamId },
      });
      return template;
    }),

  /** Creates a template from an exported file. */
  import: protectedProcedure
    .input(importTemplateInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "ADMINISTRATOR");
      const template = await ctx.db.$transaction((tx) =>
        createTemplateFromDefinition(tx, {
          teamId: input.teamId,
          createdById: ctx.user.id,
          definition: input.data.template,
        }),
      );
      await audit(ctx.db, {
        action: "TEMPLATE_IMPORTED",
        actor: actorOf(ctx),
        target: { id: template.id, name: template.name },
        team: { id: template.teamId },
      });
      return template;
    }),

  /**
   * Deactivates a template or activates it again. Templates are not deleted,
   * so the processes started from them stay; a deactivated template starts
   * no new processes, schedules or projects.
   */
  setActive: protectedProcedure
    .input(setTemplateActiveInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
      const template = await ctx.db.template.update({
        where: { id: input.id },
        data: { active: input.active },
      });
      await audit(ctx.db, {
        action: input.active ? "TEMPLATE_ACTIVATED" : "TEMPLATE_DEACTIVATED",
        actor: actorOf(ctx),
        target: { id: template.id, name: template.name },
        team: { id: template.teamId },
      });
      return template;
    }),
});
