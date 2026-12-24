import { Prisma } from "@prisma/client";
import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  TIME_REPORT_ENTRIES_MAX,
  TIME_REPORT_PAGE_SIZE,
} from "~/lib/validators/limits";
import { findTemplatesInput } from "~/lib/validators/template";
import {
  dateToIsoDate,
  isoDateToDate,
  timeReportInput,
  type TimeReportInput,
  timeReportPageInput,
} from "~/lib/validators/project";
import { sumTimeReport } from "~/lib/time-report";

const entrySelect = {
  id: true,
  date: true,
  minutes: true,
  note: true,
  user: { select: publicUserSelect },
  task: {
    select: {
      id: true,
      task: true,
      project: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.TimeEntrySelect;

/** Oldest first; the id keeps entries of one day in a fixed order. */
const entryOrder = [
  { date: "asc" },
  { id: "asc" },
] satisfies Prisma.TimeEntryOrderByWithRelationInput[];

function entryWhere(input: TimeReportInput) {
  return {
    date: { gte: isoDateToDate(input.from), lte: isoDateToDate(input.to) },
    task: {
      project: {
        teamId: input.teamId,
        ...(input.projectId ? { id: input.projectId } : {}),
      },
    },
    ...(input.userId ? { userId: input.userId } : {}),
  } satisfies Prisma.TimeEntryWhereInput;
}

/** Time booked in a team, for reports and CSV exports. */
export const timeReportRouter = createTRPCRouter({
  /**
   * Time booked on the team's projects between `from` and `to` (both
   * included), in total, per person and per project. Added up by the
   * database, so it covers every entry however many there are.
   */
  summary: protectedProcedure
    .input(timeReportInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      // raw, as `groupBy` cannot group by the task's project
      const rows = await ctx.db.$queryRaw<
        {
          projectId: number;
          userId: number | null;
          entries: bigint;
          minutes: Prisma.Decimal;
        }[]
      >`
        SELECT t.projectId, e.userId,
               COUNT(*) AS entries, SUM(e.minutes) AS minutes
        FROM Project p
        JOIN ProjectTask t ON t.projectId = p.id
        JOIN TimeEntry e ON e.taskId = t.id
        WHERE p.teamId = ${input.teamId}
          AND e.date BETWEEN ${input.from} AND ${input.to}
          ${input.projectId ? Prisma.sql`AND p.id = ${input.projectId}` : Prisma.empty}
          ${input.userId ? Prisma.sql`AND e.userId = ${input.userId}` : Prisma.empty}
        GROUP BY t.projectId, e.userId`;

      const [projects, users] = await Promise.all([
        ctx.db.project.findMany({
          where: { id: { in: [...new Set(rows.map((row) => row.projectId))] } },
          select: { id: true, name: true },
        }),
        ctx.db.user.findMany({
          where: {
            id: { in: [...new Set(rows.flatMap((row) => row.userId ?? []))] },
          },
          select: publicUserSelect,
        }),
      ]);
      return sumTimeReport(
        rows.map((row) => ({
          projectId: row.projectId,
          userId: row.userId,
          entries: Number(row.entries),
          minutes: Number(row.minutes),
        })),
        { projects, users },
      );
    }),

  /** The report's entries, oldest first, {@link TIME_REPORT_PAGE_SIZE} at a time. */
  page: protectedProcedure
    .input(timeReportPageInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      const { cursor } = input;
      const after = cursor && isoDateToDate(cursor.date);
      const entries = await ctx.db.timeEntry.findMany({
        where: {
          ...entryWhere(input),
          ...(cursor &&
            after && {
              AND: [
                { date: { gte: after } },
                { OR: [{ date: { gt: after } }, { id: { gt: cursor.id } }] },
              ],
            }),
        },
        select: entrySelect,
        orderBy: entryOrder,
        take: TIME_REPORT_PAGE_SIZE + 1,
      });
      const more = entries.length > TIME_REPORT_PAGE_SIZE;
      if (more) entries.pop();
      const last = entries.at(-1);
      return {
        entries,
        nextCursor:
          more && last ? { date: dateToIsoDate(last.date), id: last.id } : null,
      };
    }),

  /**
   * All entries of the report for the CSV export, oldest first. `truncated`
   * tells that there were more than {@link TIME_REPORT_ENTRIES_MAX}.
   */
  entries: protectedProcedure
    .input(timeReportInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      const entries = await ctx.db.timeEntry.findMany({
        where: entryWhere(input),
        select: entrySelect,
        orderBy: entryOrder,
        take: TIME_REPORT_ENTRIES_MAX + 1,
      });
      return {
        entries: entries.slice(0, TIME_REPORT_ENTRIES_MAX),
        truncated: entries.length > TIME_REPORT_ENTRIES_MAX,
      };
    }),

  /** Projects and people to filter a team's time report by. */
  filters: protectedProcedure
    .input(findTemplatesInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      const [projects, members] = await Promise.all([
        ctx.db.project.findMany({
          where: { teamId: input.teamId },
          select: { id: true, name: true, status: true },
          orderBy: { name: "asc" },
        }),
        ctx.db.teamMember.findMany({
          where: { teamId: input.teamId },
          select: { user: { select: publicUserSelect } },
        }),
      ]);
      return { projects, members: members.map((member) => member.user) };
    }),
});
