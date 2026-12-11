import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  getMemberRole,
  protectedProcedure,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { InstanceStatus } from "@prisma/client";

export const teamProjectsRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(z.object({ teamId: z.number(), completed: z.boolean() }))
    .query(async ({ ctx, input }) => {
      const { teamId } = input;
      await assertTeamRole(ctx, teamId);

      const where = input.completed
        ? { teamId }
        : { AND: [{ teamId }, { status: "OPEN" as const }] };

      return ctx.db.project.findMany({
        where,
      });
    }),

  find: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.id);
      return ctx.db.project.findUnique({
        where: { id: Number(input.id) },
        include: {
          ProjectTask: true,
        },
      });
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        description: z.string().optional(),
        teamId: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      return ctx.db.project.create({
        data: {
          name: input.name,
          description: input.description,
          createdById: ctx.user.id,
          teamId: input.teamId,
        },
      });
    }),

  createTask: protectedProcedure
    .input(
      z.object({
        task: z.string(),
        description: z.string(),
        projectId: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.projectId);
      return ctx.db.projectTask.create({
        data: {
          task: input.task,
          description: input.description,
          projectId: input.projectId,
        },
      });
    }),

  updateProjectState: protectedProcedure
    .input(z.object({ id: z.number(), value: z.nativeEnum(InstanceStatus) }))
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.id);
      return ctx.db.project.update({
        where: { id: input.id },
        data: { status: input.value },
      });
    }),

  updateState: protectedProcedure
    .input(z.object({ id: z.number(), value: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectTask", input.id);
      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: { status: input.value ? "COMPLETED" : "OPEN" },
      });
    }),

  updateTaskEditor: protectedProcedure
    .input(z.object({ id: z.number(), editorId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(ctx, "projectTask", input.id);
      // the new editor has to be a member of the same team
      if (!(await getMemberRole(ctx.db, input.editorId, teamId))) {
        throw new TRPCError({ code: "BAD_REQUEST" });
      }

      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: {
          editorId: input.editorId,
        },
      });
    }),
});
