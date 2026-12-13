import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { createTeamInput, idInput } from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";
import { getSettings } from "~/server/settings";
import { hasGlobalRole } from "~/lib/settings";
import { processListInclude } from "~/server/api/routers/instances";
import {
  OVERVIEW_ACTIVITY_WEEKS,
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_LIST_LIMIT,
  OVERVIEW_STALE_DAYS,
} from "~/lib/team-overview";

const DAY = 24 * 60 * 60 * 1000;

export const teamRouter = createTRPCRouter({
  /** Whether the caller may create teams (see the `teamCreationRole` setting). */
  canCreate: protectedProcedure.query(async ({ ctx }) => {
    const settings = await getSettings(ctx.db);
    return hasGlobalRole(ctx.user.role, settings.teamCreationRole);
  }),

  findAll: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.teamMember.findMany({
      where: { userId: ctx.user.id },
      include: {
        team: {
          include: {
            createdBy: { select: publicUserSelect },
            TeamMember: true,
          },
        },
      },
    });
  }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id);
    return ctx.db.team.findUnique({
      where: { id: input.id },
      include: {
        createdBy: { select: publicUserSelect },
        TeamMember: true,
      },
    });
  }),

  /** Figures and short lists for the team's overview dashboard. */
  overview: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const teamId = input.id;
    await assertTeamRole(ctx, teamId);

    const now = Date.now();
    const staleBefore = new Date(now - OVERVIEW_STALE_DAYS * DAY);
    const completedSince = new Date(now - OVERVIEW_COMPLETED_DAYS * DAY);
    // one extra week so the client can align the buckets to local weeks
    const activitySince = new Date(
      now - (OVERVIEW_ACTIVITY_WEEKS + 1) * 7 * DAY,
    );

    const openProcess = { teamId, status: "OPEN" as const };
    const openProjectTask = {
      status: "OPEN" as const,
      project: { teamId, status: "OPEN" as const },
    };
    const myOpenTask = { ...openProjectTask, editorId: ctx.user.id };

    const [
      openProcesses,
      staleProcesses,
      completedProcesses,
      openProjects,
      openTasks,
      unassignedTasks,
      myTaskCount,
      myTasks,
      recentProcesses,
      projects,
      activity,
    ] = await Promise.all([
      ctx.db.instanceTemplate.count({ where: openProcess }),
      ctx.db.instanceTemplate.count({
        where: { ...openProcess, createdAt: { lt: staleBefore } },
      }),
      ctx.db.instanceTemplate.count({
        where: {
          teamId,
          status: "COMPLETED",
          closedAt: { gte: completedSince },
        },
      }),
      ctx.db.project.count({ where: { teamId, status: "OPEN" } }),
      ctx.db.projectTask.count({ where: openProjectTask }),
      ctx.db.projectTask.count({
        where: { ...openProjectTask, editorId: null },
      }),
      ctx.db.projectTask.count({ where: myOpenTask }),
      ctx.db.projectTask.findMany({
        where: myOpenTask,
        // most urgent first, tasks without a due date last
        orderBy: [
          { dueDate: { sort: "asc", nulls: "last" } },
          { updatedAt: "desc" },
        ],
        take: OVERVIEW_LIST_LIMIT,
        select: {
          id: true,
          task: true,
          updatedAt: true,
          dueDate: true,
          project: { select: { id: true, name: true, teamId: true } },
        },
      }),
      ctx.db.instanceTemplate.findMany({
        where: openProcess,
        orderBy: { createdAt: "desc" },
        take: OVERVIEW_LIST_LIMIT,
        include: processListInclude,
      }),
      ctx.db.project.findMany({
        where: { teamId, status: "OPEN" },
        orderBy: { id: "desc" },
        take: OVERVIEW_LIST_LIMIT,
        include: { ProjectTask: { select: { status: true } } },
      }),
      ctx.db.instanceTemplate.findMany({
        where: {
          teamId,
          OR: [
            { createdAt: { gte: activitySince } },
            { closedAt: { gte: activitySince } },
          ],
        },
        select: { createdAt: true, closedAt: true },
      }),
    ]);

    return {
      counts: {
        openProcesses,
        staleProcesses,
        completedProcesses,
        openProjects,
        openTasks,
        unassignedTasks,
        myTasks: myTaskCount,
      },
      myTasks,
      recentProcesses,
      projects,
      activity,
    };
  }),

  create: protectedProcedure
    .input(createTeamInput)
    .mutation(async ({ ctx, input }) => {
      const settings = await getSettings(ctx.db);
      if (!hasGlobalRole(ctx.user.role, settings.teamCreationRole)) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }

      const createdById = ctx.user.id;
      const created = await ctx.db.$transaction(async (tx) => {
        const team = await tx.team.create({
          data: {
            name: input.name,
            description: input.description,
            createdById,
          },
        });

        await tx.teamMember.create({
          data: {
            userId: createdById,
            teamId: team.id,
            role: "OWNER",
          },
        });

        return team;
      });
      await audit(ctx.db, {
        action: "TEAM_CREATED",
        actor: actorOf(ctx),
        target: { id: created.id, name: created.name },
        team: { id: created.id, name: created.name },
      });
      return created;
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id, "OWNER");
    const team = await ctx.db.team.delete({ where: { id: input.id } });
    await audit(ctx.db, {
      action: "TEAM_DELETED",
      actor: actorOf(ctx),
      target: { id: team.id, name: team.name },
      team: { id: team.id, name: team.name },
    });
    return team;
  }),
});
