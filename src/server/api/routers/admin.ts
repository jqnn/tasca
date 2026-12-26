import type { Prisma } from "@prisma/client";
import {
  adminProcedure,
  createTRPCRouter,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  ACTIVITY_DAYS,
  adminTeamsInput,
  auditLogInput,
  idInput,
  STALE_PROCESS_DAYS,
  teamMemberKeyInput,
} from "~/lib/validators";
import { AUDIT_CATEGORIES } from "~/lib/audit";
import {
  teamOwnerInclude,
  transferTeamOwnership,
  withOwner,
} from "~/server/team-ownership";

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC calendar day of a timestamp, e.g. "2026-12-12". */
function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Sums `groupBy` counts per key. */
function tally<T extends { _count: { _all: number } }>(
  rows: T[],
  key: (row: T) => string,
): Record<string, number | undefined> {
  const result: Record<string, number | undefined> = {};
  for (const row of rows) {
    result[key(row)] = (result[key(row)] ?? 0) + row._count._all;
  }
  return result;
}

export const adminRouter = createTRPCRouter({
  /** Instance-wide figures for the dashboard's KPI tiles and charts. */
  stats: adminProcedure.query(async ({ ctx }) => {
    const now = Date.now();
    const since24h = new Date(now - DAY_MS);
    const sinceWeek = new Date(now - 7 * DAY_MS);
    // the chart starts at midnight (UTC) ACTIVITY_DAYS - 1 days ago
    const today = new Date(dayKey(new Date(now)));
    const chartStart = new Date(today.getTime() - (ACTIVITY_DAYS - 1) * DAY_MS);
    const staleBefore = new Date(now - STALE_PROCESS_DAYS * DAY_MS);

    const [
      usersByRole,
      newUsers,
      authMethods,
      teamsByKind,
      templates,
      processesByStatus,
      projectsByStatus,
      pendingInvites,
      logins24h,
      failedLogins24h,
      activeUsers,
      createdProcesses,
      completedProcesses,
      staleProcesses,
      teamsWithoutOwner,
    ] = await Promise.all([
      ctx.db.user.groupBy({ by: ["role"], _count: { _all: true } }),
      ctx.db.user.count({ where: { createdAt: { gte: chartStart } } }),
      ctx.db.authMethod.findMany({
        select: {
          id: true,
          description: true,
          type: true,
          securityType: true,
          _count: { select: { User: true } },
        },
        orderBy: { id: "asc" },
      }),
      ctx.db.team.groupBy({ by: ["personal"], _count: { _all: true } }),
      ctx.db.template.count(),
      ctx.db.instanceTemplate.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      ctx.db.project.groupBy({ by: ["status"], _count: { _all: true } }),
      ctx.db.teamInvite.count(),
      ctx.db.auditLog.count({
        where: { action: "LOGIN_SUCCEEDED", createdAt: { gte: since24h } },
      }),
      ctx.db.auditLog.count({
        where: { action: "LOGIN_FAILED", createdAt: { gte: since24h } },
      }),
      ctx.db.auditLog.groupBy({
        by: ["actorId"],
        where: {
          action: "LOGIN_SUCCEEDED",
          createdAt: { gte: sinceWeek },
          actorId: { not: null },
        },
      }),
      ctx.db.instanceTemplate.findMany({
        where: { createdAt: { gte: chartStart } },
        select: { createdAt: true },
      }),
      ctx.db.instanceTemplate.findMany({
        where: { status: "COMPLETED", closedAt: { gte: chartStart } },
        select: { createdAt: true, closedAt: true },
      }),
      ctx.db.instanceTemplate.count({
        where: { status: "OPEN", createdAt: { lt: staleBefore } },
      }),
      ctx.db.team.count({
        where: {
          personal: false,
          TeamMember: { none: { role: "OWNER", user: { active: true } } },
        },
      }),
    ]);

    const activity = Array.from({ length: ACTIVITY_DAYS }, (_, index) => ({
      day: dayKey(new Date(chartStart.getTime() + index * DAY_MS)),
      created: 0,
      completed: 0,
    }));
    const byDay = new Map(activity.map((entry) => [entry.day, entry]));
    for (const row of createdProcesses) {
      const entry = byDay.get(dayKey(row.createdAt));
      if (entry) entry.created++;
    }
    let durationTotal = 0;
    for (const row of completedProcesses) {
      if (!row.closedAt) continue;
      const entry = byDay.get(dayKey(row.closedAt));
      if (entry) entry.completed++;
      durationTotal += row.closedAt.getTime() - row.createdAt.getTime();
    }

    const roles = tally(usersByRole, (row) => row.role);
    const teams = tally(teamsByKind, (row) =>
      row.personal ? "personal" : "shared",
    );
    const processes = tally(processesByStatus, (row) => row.status);
    const projects = tally(projectsByStatus, (row) => row.status);

    return {
      users: {
        total: usersByRole.reduce((sum, row) => sum + row._count._all, 0),
        new: newUsers,
        active: activeUsers.length,
        byRole: {
          ADMINISTRATOR: roles.ADMINISTRATOR ?? 0,
          OPERATOR: roles.OPERATOR ?? 0,
          USER: roles.USER ?? 0,
        },
      },
      authMethods: authMethods.map((method) => ({
        id: method.id,
        description: method.description,
        type: method.type,
        securityType: method.securityType,
        users: method._count.User,
      })),
      teams: {
        shared: teams.shared ?? 0,
        personal: teams.personal ?? 0,
        /** Shared teams whose owner is deactivated (or missing). */
        withoutOwner: teamsWithoutOwner,
      },
      templates,
      processes: {
        open: processes.OPEN ?? 0,
        completed: processes.COMPLETED ?? 0,
        stale: staleProcesses,
        /** Mean time from creation to completion, in ms; null without data. */
        averageDuration:
          completedProcesses.length > 0
            ? durationTotal / completedProcesses.length
            : null,
      },
      projects: {
        open: projects.OPEN ?? 0,
        completed: projects.COMPLETED ?? 0,
      },
      pendingInvites,
      logins: { succeeded: logins24h, failed: failedLogins24h },
      activity,
    };
  }),

  /** Every team with its size, content and last activity. */
  teams: adminProcedure.input(adminTeamsInput).query(async ({ ctx, input }) => {
    const teams = await ctx.db.team.findMany({
      where: input.includePersonal ? undefined : { personal: false },
      select: {
        id: true,
        name: true,
        description: true,
        personal: true,
        createdAt: true,
        ...teamOwnerInclude,
        _count: {
          select: { TeamMember: true, Template: true, TeamInvites: true },
        },
      },
      orderBy: [{ personal: "asc" }, { name: "asc" }],
    });

    const teamIds = teams.map((team) => team.id);
    const inTeams = { teamId: { in: teamIds } };
    const [processes, projects, lastProcess, lastAudit] = await Promise.all([
      ctx.db.instanceTemplate.groupBy({
        by: ["teamId", "status"],
        where: inTeams,
        _count: { _all: true },
      }),
      ctx.db.project.groupBy({
        by: ["teamId", "status"],
        where: inTeams,
        _count: { _all: true },
      }),
      ctx.db.instanceTemplate.groupBy({
        by: ["teamId"],
        where: inTeams,
        _max: { createdAt: true },
      }),
      ctx.db.auditLog.groupBy({
        by: ["teamId"],
        where: inTeams,
        _max: { createdAt: true },
      }),
    ]);

    const byTeamAndStatus = (
      rows: { teamId: number; status: string; _count: { _all: number } }[],
    ) => {
      const counts = tally(rows, (row) => `${row.teamId}:${row.status}`);
      return (teamId: number, status: string) =>
        counts[`${teamId}:${status}`] ?? 0;
    };
    const processCount = byTeamAndStatus(processes);
    const projectCount = byTeamAndStatus(projects);
    const lastProcessOf = new Map(
      lastProcess.map((row) => [row.teamId, row._max.createdAt]),
    );
    const lastAuditOf = new Map(
      lastAudit.map((row) => [row.teamId, row._max.createdAt]),
    );

    return teams.map((team) => {
      const activity = [
        lastProcessOf.get(team.id),
        lastAuditOf.get(team.id),
      ].filter((date): date is Date => date != null);

      return {
        id: team.id,
        name: team.name,
        description: team.description,
        personal: team.personal,
        createdAt: team.createdAt,
        owner: withOwner(team).owner,
        members: team._count.TeamMember,
        templates: team._count.Template,
        pendingInvites: team._count.TeamInvites,
        processes: {
          open: processCount(team.id, "OPEN"),
          completed: processCount(team.id, "COMPLETED"),
        },
        projects: {
          open: projectCount(team.id, "OPEN"),
          completed: projectCount(team.id, "COMPLETED"),
        },
        lastActivity:
          activity.length > 0
            ? new Date(Math.max(...activity.map((date) => date.getTime())))
            : null,
      };
    });
  }),

  /** Members of a team, to pick its new owner (see `setTeamOwner`). */
  teamMembers: adminProcedure.input(idInput).query(async ({ ctx, input }) => {
    const members = await ctx.db.teamMember.findMany({
      where: { teamId: input.id },
      select: {
        role: true,
        user: { select: { ...publicUserSelect, active: true } },
      },
      orderBy: { user: { userName: "asc" } },
    });
    return members.map((member) => ({ ...member.user, role: member.role }));
  }),

  /**
   * Gives a team another owner, e.g. when its owner has left and cannot hand
   * it over any more. Only members can become the owner: administrators do
   * not get access to the content of teams this way.
   */
  setTeamOwner: adminProcedure
    .input(teamMemberKeyInput)
    .mutation(async ({ ctx, input }) => {
      await transferTeamOwnership(ctx, input);
      return { ownerId: input.userId };
    }),

  /** Audit log, newest first, paged by id. */
  auditLog: adminProcedure
    .input(auditLogInput)
    .query(async ({ ctx, input }) => {
      const where: Prisma.AuditLogWhereInput = {};
      if (input.category) {
        where.action = { in: [...AUDIT_CATEGORIES[input.category]] };
      }
      if (input.search) {
        where.OR = [
          { actorName: { contains: input.search } },
          { targetName: { contains: input.search } },
          { teamName: { contains: input.search } },
        ];
      }

      const entries = await ctx.db.auditLog.findMany({
        where,
        take: input.limit + 1,
        // `nextCursor` is the id of the first row of the next page, so the
        // cursor row itself is included (no `skip`)
        cursor: input.cursor ? { id: input.cursor } : undefined,
        orderBy: { id: "desc" },
        select: {
          id: true,
          createdAt: true,
          action: true,
          actorId: true,
          actorName: true,
          targetId: true,
          targetName: true,
          teamId: true,
          teamName: true,
          details: true,
        },
      });

      let nextCursor: number | null = null;
      if (entries.length > input.limit) {
        nextCursor = entries.pop()?.id ?? null;
      }
      return { entries, nextCursor };
    }),
});
