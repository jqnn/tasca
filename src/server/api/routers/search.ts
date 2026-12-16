import type { Prisma } from "@prisma/client";
import {
  createTRPCRouter,
  hasTeamRole,
  protectedProcedure,
} from "~/server/api/trpc";
import { searchInput } from "~/lib/validators";
import {
  processSearchSummary,
  SEARCH_RESULTS_PER_KIND,
  searchWords,
} from "~/lib/search";

const teamSelect = { select: { name: true, personal: true } } as const;

/** Every word has to occur in at least one of the given text columns. */
function everyWord<T>(words: string[], match: (word: string) => T[]) {
  return words.map((word) => ({ OR: match(word) }));
}

export const searchRouter = createTRPCRouter({
  /**
   * Finds processes (by template name and field values), projects, project
   * tasks and teams of the caller's teams, and templates of the teams the
   * caller administers. Open work first, then the newest.
   */
  query: protectedProcedure.input(searchInput).query(async ({ ctx, input }) => {
    const words = searchWords(input.query);
    const memberships = await ctx.db.teamMember.findMany({
      where: { userId: ctx.user.id },
      select: {
        role: true,
        team: { select: { id: true, ...teamSelect.select } },
      },
    });
    const teamIds = memberships.map((membership) => membership.team.id);
    const adminTeamIds = memberships
      .filter((membership) => hasTeamRole(membership.role, "ADMINISTRATOR"))
      .map((membership) => membership.team.id);

    const lowerWords = words.map((word) => word.toLowerCase());
    const teams = memberships
      .map((membership) => membership.team)
      .filter((team) =>
        lowerWords.every((word) => team.name.toLowerCase().includes(word)),
      )
      .slice(0, SEARCH_RESULTS_PER_KIND);

    if (teamIds.length === 0) {
      return { processes: [], projects: [], tasks: [], templates: [], teams };
    }
    const inMyTeams = { teamId: { in: teamIds } };
    const take = SEARCH_RESULTS_PER_KIND;
    // open first ("OPEN" is the enum's first value), then the newest
    const orderBy = [{ status: "asc" }, { id: "desc" }] as const;

    const [processes, projects, tasks, templates] = await Promise.all([
      ctx.db.instanceTemplate.findMany({
        where: {
          ...inMyTeams,
          AND: everyWord<Prisma.InstanceTemplateWhereInput>(words, (word) => [
            { template: { name: { contains: word } } },
            { InstanceField: { some: { value: { contains: word } } } },
          ]),
        },
        orderBy: [...orderBy],
        take,
        select: {
          id: true,
          teamId: true,
          status: true,
          dueDate: true,
          team: teamSelect,
          template: { select: { name: true } },
          InstanceField: {
            select: { id: true, label: true, value: true, order: true },
          },
        },
      }),
      ctx.db.project.findMany({
        where: {
          ...inMyTeams,
          AND: everyWord<Prisma.ProjectWhereInput>(words, (word) => [
            { name: { contains: word } },
            { description: { contains: word } },
          ]),
        },
        orderBy: [...orderBy],
        take,
        select: {
          id: true,
          teamId: true,
          name: true,
          status: true,
          team: teamSelect,
        },
      }),
      ctx.db.projectTask.findMany({
        where: {
          project: inMyTeams,
          AND: everyWord<Prisma.ProjectTaskWhereInput>(words, (word) => [
            { task: { contains: word } },
            { description: { contains: word } },
          ]),
        },
        orderBy: [...orderBy],
        take,
        select: {
          id: true,
          task: true,
          status: true,
          dueDate: true,
          project: {
            select: { id: true, name: true, teamId: true, team: teamSelect },
          },
        },
      }),
      adminTeamIds.length > 0
        ? ctx.db.template.findMany({
            where: {
              teamId: { in: adminTeamIds },
              AND: everyWord<Prisma.TemplateWhereInput>(words, (word) => [
                { name: { contains: word } },
                { description: { contains: word } },
              ]),
            },
            orderBy: { id: "desc" },
            take,
            select: { id: true, teamId: true, name: true, team: teamSelect },
          })
        : [],
    ]);

    return {
      processes: processes.map(({ InstanceField, ...process }) => ({
        ...process,
        templateName: process.template.name,
        ...processSearchSummary(
          { template: process.template, InstanceField },
          words,
        ),
      })),
      projects,
      tasks,
      templates,
      teams,
    };
  }),
});
