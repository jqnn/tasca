import {
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { TIME_REPORT_ENTRIES_MAX } from "~/lib/validators/limits";
import { findTemplatesInput } from "~/lib/validators/template";
import { isoDateToDate, timeReportInput } from "~/lib/validators/project";

/** Time booked in a team, for reports and CSV exports. */
export const timeReportRouter = createTRPCRouter({
  /**
   * Time entries of the team's projects between `from` and `to` (both
   * included), oldest first. `truncated` tells that there were more than
   * {@link TIME_REPORT_ENTRIES_MAX}.
   */
  entries: protectedProcedure
    .input(timeReportInput)
    .query(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId);
      const entries = await ctx.db.timeEntry.findMany({
        where: {
          date: {
            gte: isoDateToDate(input.from),
            lte: isoDateToDate(input.to),
          },
          task: {
            project: {
              teamId: input.teamId,
              ...(input.projectId ? { id: input.projectId } : {}),
            },
          },
          ...(input.userId ? { userId: input.userId } : {}),
        },
        select: {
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
        },
        orderBy: [{ date: "asc" }, { id: "asc" }],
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
