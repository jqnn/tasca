import { TRPCError } from "@trpc/server";
import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  getMemberRole,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { InstanceStatus } from "@prisma/client";
import {
  createProjectInput,
  createProjectTaskInput,
  findProjectsInput,
  idInput,
  isProjectComplete,
  updateProjectStateInput,
  updateProjectTaskEditorInput,
  updateProjectTaskStateInput,
} from "~/lib/validators";

export const teamProjectsRouter = createTRPCRouter({
  findAll: protectedProcedure
    .input(findProjectsInput)
    .query(async ({ ctx, input }) => {
      const { teamId } = input;
      await assertTeamRole(ctx, teamId);

      const where = input.completed
        ? { teamId }
        : { AND: [{ teamId }, { status: "OPEN" as const }] };

      return ctx.db.project.findMany({
        where,
        include: {
          // only the statuses, for the progress shown in the list
          ProjectTask: { select: { status: true } },
        },
      });
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "project", input.id);
    return ctx.db.project.findUnique({
      where: { id: input.id },
      include: {
        ProjectTask: {
          include: {
            editor: { select: publicUserSelect },
          },
        },
      },
    });
  }),

  create: protectedProcedure
    .input(createProjectInput)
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
    .input(createProjectTaskInput)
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
    .input(updateProjectStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "project", input.id);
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

  updateState: protectedProcedure
    .input(updateProjectTaskStateInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "projectTask", input.id);
      return ctx.db.projectTask.update({
        where: { id: input.id },
        data: { status: input.value ? "COMPLETED" : "OPEN" },
      });
    }),

  updateTaskEditor: protectedProcedure
    .input(updateProjectTaskEditorInput)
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
