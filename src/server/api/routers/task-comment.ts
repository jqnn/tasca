import { TRPCError } from "@trpc/server";
import { InstanceStatus, TeamRole } from "@prisma/client";
import {
  assertTeamRole,
  createTRPCRouter,
  hasTeamRole,
  protectedProcedure,
  publicUserSelect,
  resolveTeamId,
} from "~/server/api/trpc";
import { idInput } from "~/lib/validators";
import {
  createTaskCommentInput,
  updateTaskCommentInput,
} from "~/lib/validators/project";
import { notifyTaskComment } from "~/server/notifications";

const commentSelect = {
  id: true,
  taskId: true,
  userId: true,
  user: { select: publicUserSelect },
  body: true,
  createdAt: true,
  updatedAt: true,
} as const;

const projectClosed = () =>
  new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "The project is completed.",
  });

/**
 * Comments on project tasks. Every team member can read and write them while
 * the project is open; a comment can be edited by its author and deleted by
 * its author or a team administrator.
 */
export const taskCommentRouter = createTRPCRouter({
  findAll: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const role = await assertTeamRole(
      ctx,
      await resolveTeamId(ctx.db, "projectTask", input.id),
    );
    const task = await ctx.db.projectTask.findUnique({
      where: { id: input.id },
      select: { project: { select: { status: true } } },
    });
    if (!task) throw new TRPCError({ code: "NOT_FOUND" });
    const comments = await ctx.db.taskComment.findMany({
      where: { taskId: input.id },
      select: commentSelect,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const open = task.project.status === InstanceStatus.OPEN;
    const admin = hasTeamRole(role, TeamRole.ADMINISTRATOR);
    return comments.map((comment) => {
      const own = comment.userId === ctx.user.id;
      return {
        ...comment,
        canEdit: open && own,
        canDelete: open && (own || admin),
      };
    });
  }),

  create: protectedProcedure
    .input(createTaskCommentInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(
        ctx,
        await resolveTeamId(ctx.db, "projectTask", input.taskId),
      );
      const task = await ctx.db.projectTask.findUnique({
        where: { id: input.taskId },
        select: { project: { select: { status: true } } },
      });
      if (!task) throw new TRPCError({ code: "NOT_FOUND" });
      if (task.project.status !== InstanceStatus.OPEN) throw projectClosed();

      const comment = await ctx.db.taskComment.create({
        data: { taskId: input.taskId, userId: ctx.user.id, body: input.body },
        select: commentSelect,
      });
      void notifyTaskComment(ctx.db, {
        commentId: comment.id,
        actorId: ctx.user.id,
      });
      return comment;
    }),

  update: protectedProcedure
    .input(updateTaskCommentInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(
        ctx,
        await resolveTeamId(ctx.db, "taskComment", input.id),
      );
      const comment = await ctx.db.taskComment.findUnique({
        where: { id: input.id },
        select: {
          userId: true,
          task: { select: { project: { select: { status: true } } } },
        },
      });
      if (!comment) throw new TRPCError({ code: "NOT_FOUND" });
      if (comment.userId !== ctx.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the author can edit a comment.",
        });
      }
      if (comment.task.project.status !== InstanceStatus.OPEN) {
        throw projectClosed();
      }
      return ctx.db.taskComment.update({
        where: { id: input.id },
        data: { body: input.body },
        select: commentSelect,
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const role = await assertTeamRole(
      ctx,
      await resolveTeamId(ctx.db, "taskComment", input.id),
    );
    const comment = await ctx.db.taskComment.findUnique({
      where: { id: input.id },
      select: {
        userId: true,
        task: { select: { project: { select: { status: true } } } },
      },
    });
    if (!comment) throw new TRPCError({ code: "NOT_FOUND" });
    if (
      comment.userId !== ctx.user.id &&
      !hasTeamRole(role, TeamRole.ADMINISTRATOR)
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "Only the author or a team administrator can delete a comment.",
      });
    }
    if (comment.task.project.status !== InstanceStatus.OPEN) {
      throw projectClosed();
    }
    await ctx.db.taskComment.delete({ where: { id: input.id } });
  }),
});
