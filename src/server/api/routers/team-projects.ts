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
import { actorOf, audit } from "~/server/audit";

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
      const project = await ctx.db.project.create({
        data: {
          name: input.name,
          description: input.description,
          createdById: ctx.user.id,
          teamId: input.teamId,
        },
      });
      await audit(ctx.db, {
        action: "PROJECT_CREATED",
        actor: actorOf(ctx),
        target: { id: project.id, name: project.name },
        team: { id: project.teamId },
      });
      return project;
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
      // filled inside the transaction, read for the audit entry afterwards
      const previous: { status: InstanceStatus | null } = { status: null };
      const updated = await ctx.db.$transaction(async (tx) => {
        const project = await tx.project.findUnique({
          where: { id: input.id },
          select: {
            status: true,
            ProjectTask: { select: { status: true } },
          },
        });

        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
        previous.status = project.status;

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
      if (previous.status !== null && previous.status !== updated.status) {
        await audit(ctx.db, {
          action:
            updated.status === InstanceStatus.COMPLETED
              ? "PROJECT_COMPLETED"
              : "PROJECT_REOPENED",
          actor: actorOf(ctx),
          target: { id: updated.id, name: updated.name },
          team: { id: updated.teamId },
        });
      }
      return updated;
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
