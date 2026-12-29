import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { createTeamInput, idInput } from "~/lib/validators";
import { actorOf, audit } from "~/server/audit";
import type { db as Db } from "~/server/db";
import { getSettings } from "~/server/settings";
import { teamOwnerInclude, withOwner } from "~/server/team-ownership";
import { hasGlobalRole } from "~/lib/settings";
import { processListInclude } from "~/server/api/routers/instances";
import {
  taskCountsOf,
  withTaskCounts,
} from "~/server/api/routers/team-projects";
import {
  OVERVIEW_ACTIVITY_WEEKS,
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_LIST_LIMIT,
  OVERVIEW_STALE_DAYS,
  type TimeCounts,
  WEEK_COUNTING,
} from "~/lib/team-overview";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Counts processes by the moment in `column`, summed up as described at
 * {@link WEEK_COUNTING}. In SQL, so a busy team's thousands of processes are
 * not loaded for a small chart.
 */
async function countActivity(
  database: typeof Db,
  column: Prisma.Sql,
  where: Prisma.Sql,
): Promise<TimeCounts> {
  const { firstMonday, week, sameFrom, sameTo, step } = WEEK_COUNTING;
  const rows = await database.$queryRaw<{ time: bigint; count: bigint }[]>`
    SELECT IF(
        sinceMonday >= ${sameFrom} AND sinceMonday < ${sameTo},
        seconds - sinceMonday + ${sameFrom},
        seconds - MOD(sinceMonday, ${step})
      ) AS time, COUNT(*) AS count
    FROM (
      SELECT seconds, MOD(seconds, ${week}) AS sinceMonday
      FROM (
        SELECT TIMESTAMPDIFF(SECOND, '1970-01-05', ${column}) AS seconds
        FROM InstanceTemplate WHERE ${where}
      ) AS moments
    ) AS weeks
    GROUP BY time`;
  return rows.map((row) => [
    (Number(row.time) + firstMonday) * 1000,
    Number(row.count),
  ]);
}

export const teamRouter = createTRPCRouter({
  /** Whether the caller may create teams (see the `teamCreationRole` setting). */
  canCreate: protectedProcedure.query(async ({ ctx }) => {
    const settings = await getSettings(ctx.db);
    return hasGlobalRole(ctx.user.role, settings.teamCreationRole);
  }),

  findAll: protectedProcedure.query(async ({ ctx }) => {
    const memberships = await ctx.db.teamMember.findMany({
      where: { userId: ctx.user.id },
      include: { team: { include: teamOwnerInclude } },
    });
    // not `_count`: Prisma would count the members of every team there is
    const sizes = await ctx.db.teamMember.groupBy({
      by: ["teamId"],
      where: { teamId: { in: memberships.map((member) => member.teamId) } },
      _count: { _all: true },
    });
    const memberCounts = new Map(
      sizes.map((size) => [size.teamId, size._count._all]),
    );
    return memberships.map((membership) => ({
      ...membership,
      team: {
        ...withOwner(membership.team),
        memberCount: memberCounts.get(membership.teamId) ?? 0,
      },
    }));
  }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id);
    const [team, memberCount] = await Promise.all([
      ctx.db.team.findUnique({
        where: { id: input.id },
        include: teamOwnerInclude,
      }),
      ctx.db.teamMember.count({ where: { teamId: input.id } }),
    ]);
    return team && { ...withOwner(team), memberCount };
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
      started,
      completed,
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
      }),
      countActivity(
        ctx.db,
        Prisma.sql`createdAt`,
        Prisma.sql`teamId = ${teamId} AND createdAt >= ${activitySince}`,
      ),
      countActivity(
        ctx.db,
        Prisma.sql`closedAt`,
        // only completed processes have a `closedAt`
        Prisma.sql`teamId = ${teamId} AND status = 'COMPLETED' AND closedAt >= ${activitySince}`,
      ),
    ]);
    const taskCounts = await taskCountsOf(ctx.db, {
      id: { in: projects.map((project) => project.id) },
    });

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
      projects: withTaskCounts(projects, taskCounts),
      activity: { started, completed },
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
