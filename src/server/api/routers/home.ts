import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { processListInclude } from "~/server/api/routers/instances";
import {
  OVERVIEW_COMPLETED_DAYS,
  OVERVIEW_STALE_DAYS,
} from "~/lib/team-overview";
import {
  countBy,
  groupMySteps,
  HOME_LIST_LIMIT,
  mergeMyWork,
  MY_WORK_LIMIT,
  summarizeTeams,
} from "~/lib/home-overview";
import { isStepVisible } from "~/lib/process-fields";
import { teamOwnerInclude, withOwner } from "~/server/team-ownership";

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
            ...teamOwnerInclude,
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
    const assignedProcess = { ...openProcess, assigneeId: userId };
    // the soonest due date first, undated work last, then the oldest
    const byDue = [
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
    ] as const;

    const [
      openProcessesByTeam,
      openProjectsByTeam,
      myTaskTeams,
      assignedProcessTeams,
      staleProcesses,
      completedProcesses,
      unassignedTasks,
      myTasks,
      assignedProcesses,
      assignedSteps,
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
      ctx.db.instanceTemplate.findMany({
        where: assignedProcess,
        select: { teamId: true },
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
        orderBy: [...byDue],
        take: MY_WORK_LIMIT,
        select: {
          id: true,
          task: true,
          dueDate: true,
          createdAt: true,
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
      ctx.db.instanceTemplate.findMany({
        where: assignedProcess,
        orderBy: [...byDue],
        take: MY_WORK_LIMIT,
        include: {
          ...processListInclude,
          team: { select: { name: true, personal: true } },
        },
      }),
      ctx.db.instanceTask.findMany({
        where: { status: "OPEN", assigneeId: userId, instance: openProcess },
        orderBy: [
          { dueDate: { sort: "asc", nulls: "last" } },
          { order: "asc" },
          { id: "asc" },
        ],
        select: {
          id: true,
          title: true,
          dueDate: true,
          conditionFieldId: true,
          conditionValues: true,
          instance: {
            select: {
              id: true,
              teamId: true,
              assigneeId: true,
              dueDate: true,
              createdAt: true,
              team: { select: { name: true, personal: true } },
              template: { select: { name: true } },
              InstanceField: {
                select: { id: true, value: true, label: true, order: true },
              },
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

    const mySteps = groupMySteps(
      assignedSteps.filter((step) =>
        isStepVisible(step, step.instance.InstanceField),
      ),
      userId,
    );
    const myWorkTeams = [
      ...myTaskTeams.map((task) => task.project.teamId),
      ...assignedProcessTeams.map((process) => process.teamId),
      ...mySteps.map(({ step }) => step.instance.teamId),
    ];

    const teams = summarizeTeams(
      memberships.map(({ role, team }) => ({ role, team: withOwner(team) })),
      {
        openProcesses: toMap(openProcessesByTeam),
        openProjects: toMap(openProjectsByTeam),
        myWork: countBy(myWorkTeams, (teamId) => teamId),
      },
    );

    const sum = (key: "openProcesses" | "openProjects") =>
      teams.reduce((total, team) => total + team[key], 0);

    return {
      role: ctx.user.role,
      counts: {
        myWork: myWorkTeams.length,
        openProcesses: sum("openProcesses"),
        staleProcesses,
        completedProcesses,
        openProjects: sum("openProjects"),
        unassignedTasks,
        myProcesses: myProcessCount,
        invites: inviteCount,
      },
      teams,
      myWork: mergeMyWork({
        processes: assignedProcesses,
        steps: mySteps,
        tasks: myTasks,
      }),
      myProcesses,
      invites,
    };
  }),
});
