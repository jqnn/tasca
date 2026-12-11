import { TRPCError } from "@trpc/server";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { InstanceStatus } from "@prisma/client";
import {
  createProjectInput,
  createProjectTaskInput,
  findProjectsInput,
  idInput,
  idString,
  isProjectComplete,
  updateProjectStateInput,
  updateProjectTaskEditorInput,
  updateProjectTaskStateInput,
} from "~/lib/validators";

export const teamProjectsRouter = createTRPCRouter({
  findAll: publicProcedure
    .input(findProjectsInput)
    .query(async ({ ctx, input }) => {
      const { teamId } = input;

      const where = input.completed
        ? { teamId }
        : { AND: [{ teamId }, { status: "OPEN" as const }] };

      return ctx.db.project.findMany({
        where,
      });
    }),

  find: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.project.findUnique({
      where: { id: input.id },
      include: {
        ProjectTask: true,
      },
    });
  }),

  create: publicProcedure
    .input(createProjectInput.extend({ userId: idString }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.project.create({
        data: {
          name: input.name,
          description: input.description,
          createdById: Number(input.userId),
          teamId: input.teamId,
        },
      });
    }),

  createTask: publicProcedure
    .input(createProjectTaskInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.projectTask.create({
        data: {
          task: input.task,
          description: input.description,
          projectId: input.projectId,
        },
      });
    }),

  updateProjectState: publicProcedure
    .input(updateProjectStateInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.$transaction(async (tx) => {
        const project = await tx.project.findUnique({
          where: { id: input.id },
          select: { ProjectTask: { select: { status: true } } },
        });

        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }

        if (
          input.value === InstanceStatus.COMPLETED &&
          !isProjectComplete(project)
        ) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "All tasks must be completed before the project can be completed.",
          });
        }

        return tx.project.update({
          where: { id: input.id },
          data: { status: input.value },
        });
      });
    }),

  updateState: publicProcedure
    .input(updateProjectTaskStateInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: { status: input.value ? "COMPLETED" : "OPEN" },
      });
    }),

  updateTaskEditor: publicProcedure
    .input(updateProjectTaskEditorInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: {
          editorId: input.editorId,
        },
      });
    }),
});
