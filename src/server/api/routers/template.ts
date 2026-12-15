import { TRPCError } from "@trpc/server";
import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  createTemplateInput,
  findTemplatesInput,
  idInput,
  updateTemplateInput,
} from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";

export const templateRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findTemplatesInput)
    .query(async ({ ctx, input }) => {
      // members need the template list to start processes
      await assertTeamRole(ctx, input.teamId);
      return ctx.db.template.findMany({
        where: { teamId: input.teamId },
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
        TemplateTask: true,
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

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "template", input.id, "ADMINISTRATOR");
    const template = await ctx.db.template.delete({ where: { id: input.id } });
    await audit(ctx.db, {
      action: "TEMPLATE_DELETED",
      actor: actorOf(ctx),
      target: { id: template.id, name: template.name },
      team: { id: template.teamId },
    });
    return template;
  }),
});
