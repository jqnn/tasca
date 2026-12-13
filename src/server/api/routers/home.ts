import {
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { processListInclude } from "~/server/api/routers/instances";
import {
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_STALE_DAYS,
} from "~/lib/team-overview";
import { countBy, HOME_LIST_LIMIT, summarizeTeams } from "~/lib/home-overview";

const DAY = 24 * 60 * 60 * 1000;

export const homeRouter = createTRPCRouter({
  /**
   * The caller's general overview across all of their teams. Everything is
   * scoped to the caller's own memberships, invites and assignments.
   */
  overview: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.user.id;

    const memberships = await ctx.db.teamMember.findMany({
      where: { userId },
      select: {
        role: true,
        team: {
          select: {
            id: true,
            name: true,
            personal: true,
            createdBy: { select: publicUserSelect },
          },
        },
      },
    });
    const inMyTeams = {
      teamId: { in: memberships.map((membership) => membership.team.id) },
    };

    const now = Date.now();
    const staleBefore = new Date(now - OVERVIEW_STALE_DAYS * DAY);
    const completedSince = new Date(now - OVERVIEW_COMPLETED_DAYS * DAY);

    const openProcess = { ...inMyTeams, status: "OPEN" as const };
    const openProject = { ...inMyTeams, status: "OPEN" as const };
    const openProjectTask = { status: "OPEN" as const, project: openProject };
    const myOpenTask = { ...openProjectTask, editorId: userId };
    const myOpenProcess = { ...openProcess, createdById: userId };

    const [
      openProcessesByTeam,
      openProjectsByTeam,
      myTaskTeams,
      staleProcesses,
      completedProcesses,
      unassignedTasks,
      myTasks,
      myProcessCount,
      myProcesses,
      inviteCount,
      invites,
    ] = await Promise.all([
      ctx.db.instanceTemplate.groupBy({
        by: ["teamId"],
        where: openProcess,
        _count: { _all: true },
      }),
      ctx.db.project.groupBy({
        by: ["teamId"],
        where: openProject,
        _count: { _all: true },
      }),
      ctx.db.projectTask.findMany({
        where: myOpenTask,
        select: { project: { select: { teamId: true } } },
      }),
      ctx.db.instanceTemplate.count({
        where: { ...openProcess, createdAt: { lt: staleBefore } },
      }),
      ctx.db.instanceTemplate.count({
        where: {
          ...inMyTeams,
          status: "COMPLETED",
          closedAt: { gte: completedSince },
        },
      }),
      ctx.db.projectTask.count({
        where: { ...openProjectTask, editorId: null },
      }),
      ctx.db.projectTask.findMany({
        where: myOpenTask,
        orderBy: { updatedAt: "desc" },
        take: HOME_LIST_LIMIT,
        select: {
          id: true,
          task: true,
          project: {
            select: {
              id: true,
              name: true,
              teamId: true,
              team: { select: { name: true, personal: true } },
            },
          },
        },
      }),
      ctx.db.instanceTemplate.count({ where: myOpenProcess }),
      ctx.db.instanceTemplate.findMany({
        where: myOpenProcess,
        orderBy: { createdAt: "desc" },
        take: HOME_LIST_LIMIT,
        include: processListInclude,
      }),
      ctx.db.teamInvite.count({ where: { userId } }),
      ctx.db.teamInvite.findMany({
        where: { userId },
        orderBy: { sentAt: "desc" },
        take: HOME_LIST_LIMIT,
        select: {
          id: true,
          sentAt: true,
          team: { select: { id: true, name: true } },
        },
      }),
    ]);

    const toMap = (rows: { teamId: number; _count: { _all: number } }[]) =>
      new Map(rows.map((row) => [row.teamId, row._count._all]));

    const teams = summarizeTeams(memberships, {
      openProcesses: toMap(openProcessesByTeam),
      openProjects: toMap(openProjectsByTeam),
      myTasks: countBy(myTaskTeams, (task) => task.project.teamId),
    });

    const sum = (key: "openProcesses" | "openProjects") =>
      teams.reduce((total, team) => total + team[key], 0);

    return {
      role: ctx.user.role,
      counts: {
        myTasks: myTaskTeams.length,
        openProcesses: sum("openProcesses"),
        staleProcesses,
        completedProcesses,
        openProjects: sum("openProjects"),
        unassignedTasks,
        myProcesses: myProcessCount,
        invites: inviteCount,
      },
      teams,
      myTasks,
      myProcesses,
      invites,
    };
  }),
});
