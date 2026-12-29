import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import {
  assertTemplateActive,
  assertTemplateFieldValues,
} from "~/server/processes";
import {
  assertResourceRole,
  assertTeamMemberUser,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import {
  createProcessScheduleInput,
  type FieldValues,
  findProcessSchedulesInput,
  idInput,
  isoDateToDate,
  SCHEDULES_PER_TEMPLATE_MAX,
  setProcessScheduleActiveInput,
  updateProcessScheduleInput,
} from "~/lib/validators";
import { normalizeRule } from "~/lib/process-schedule";
import { actorOf, audit } from "~/server/audit";
import { firstRunOn } from "~/server/process-schedules";

const scheduleInclude = {
  createdBy: { select: publicUserSelect },
  assignee: { select: publicUserSelect },
  // what the started processes have filled in, in the template's order
  FieldValue: {
    select: {
      fieldId: true,
      value: true,
      field: { select: { label: true } },
    },
    orderBy: [{ field: { order: "asc" } }, { fieldId: "asc" }],
  },
  // the process the schedule started last
  InstanceTemplate: {
    select: { id: true, status: true, createdAt: true },
    orderBy: { id: "desc" },
    take: 1,
  },
} satisfies Prisma.ProcessScheduleInclude;

/** The fixed values to store: an empty one means the template's default. */
function fixedValues(values: FieldValues | undefined) {
  return (values ?? []).filter(({ value }) => value.trim() !== "");
}

/** What a schedule stores for a validated rule. */
function ruleData(input: {
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  weekday?: number | null;
  dayOfMonth?: number | null;
  month?: number | null;
  startDate: string;
}) {
  const rule = normalizeRule(input);
  const startDate = isoDateToDate(input.startDate);
  return {
    ...rule,
    startDate,
    nextRunOn: firstRunOn(rule, startDate),
  };
}

/**
 * Recurring processes: schedules that start a process from a template, e.g.
 * every month on the 1st. Managed by team administrators on the template;
 * the processes themselves are started by `runProcessSchedules`.
 */
export const processScheduleRouter = createTRPCRouter({
  findByTemplate: protectedProcedure
    .input(findProcessSchedulesInput)
    .query(async ({ ctx, input }) => {
      await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      return ctx.db.processSchedule.findMany({
        where: { templateId: input.templateId },
        orderBy: { id: "asc" },
        include: scheduleInclude,
      });
    }),

  find: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "processSchedule", input.id, "ADMINISTRATOR");
    const schedule = await ctx.db.processSchedule.findUnique({
      where: { id: input.id },
      include: scheduleInclude,
    });
    if (!schedule) throw new TRPCError({ code: "NOT_FOUND" });
    return schedule;
  }),

  create: protectedProcedure
    .input(createProcessScheduleInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(
        ctx,
        "template",
        input.templateId,
        "ADMINISTRATOR",
      );
      await assertTemplateActive(ctx.db, input.templateId);
      const count = await ctx.db.processSchedule.count({
        where: { templateId: input.templateId },
      });
      await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      await assertTemplateFieldValues(ctx.db, input.templateId, input.values);
      if (count >= SCHEDULES_PER_TEMPLATE_MAX) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `A template can have at most ${SCHEDULES_PER_TEMPLATE_MAX} schedules.`,
        });
      }

      const schedule = await ctx.db.processSchedule.create({
        data: {
          templateId: input.templateId,
          createdById: ctx.user.id,
          assigneeId: input.assigneeId ?? null,
          dueAfterDays: input.dueAfterDays ?? null,
          FieldValue: { create: fixedValues(input.values) },
          ...ruleData(input),
        },
        include: { ...scheduleInclude, template: { select: { name: true } } },
      });
      await audit(ctx.db, {
        action: "SCHEDULE_CREATED",
        actor: actorOf(ctx),
        target: { id: schedule.id, name: schedule.template.name },
        team: { id: teamId },
        details: { frequency: schedule.frequency },
      });
      return schedule;
    }),

  update: protectedProcedure
    .input(updateProcessScheduleInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(
        ctx,
        "processSchedule",
        input.id,
        "ADMINISTRATOR",
      );
      await assertTeamMemberUser(ctx.db, input.assigneeId, teamId);
      const current = await ctx.db.processSchedule.findUnique({
        where: { id: input.id },
      });
      if (!current) throw new TRPCError({ code: "NOT_FOUND" });
      await assertTemplateFieldValues(ctx.db, current.templateId, input.values);
      const rule = ruleData(input);
      const ruleChanged =
        (
          ["frequency", "interval", "weekday", "dayOfMonth", "month"] as const
        ).some((key) => rule[key] !== current[key]) ||
        rule.startDate.getTime() !== current.startDate.getTime();
      const schedule = await ctx.db.processSchedule.update({
        where: { id: input.id },
        data: {
          // a changed rule runs next on its next day counted from today; an
          // unchanged one keeps its next run (it may already have run today)
          ...(ruleChanged ? rule : {}),
          ...(input.assigneeId !== undefined && {
            assigneeId: input.assigneeId,
          }),
          ...(input.dueAfterDays !== undefined && {
            dueAfterDays: input.dueAfterDays,
          }),
          ...(input.values && {
            FieldValue: {
              deleteMany: {},
              create: fixedValues(input.values),
            },
          }),
        },
        include: { ...scheduleInclude, template: { select: { name: true } } },
      });
      await audit(ctx.db, {
        action: "SCHEDULE_UPDATED",
        actor: actorOf(ctx),
        target: { id: schedule.id, name: schedule.template.name },
        team: { id: teamId },
        details: { frequency: schedule.frequency },
      });
      return schedule;
    }),

  setActive: protectedProcedure
    .input(setProcessScheduleActiveInput)
    .mutation(async ({ ctx, input }) => {
      const teamId = await assertResourceRole(
        ctx,
        "processSchedule",
        input.id,
        "ADMINISTRATOR",
      );
      const current = await ctx.db.processSchedule.findUnique({
        where: { id: input.id },
      });
      if (!current) throw new TRPCError({ code: "NOT_FOUND" });

      // resuming does not catch up on the days it was paused, and never
      // moves the next run back: today's process may already have started
      const resumeOn = () => {
        const fromToday = firstRunOn(current, current.startDate);
        return fromToday > current.nextRunOn ? fromToday : current.nextRunOn;
      };
      const schedule = await ctx.db.processSchedule.update({
        where: { id: input.id },
        data: {
          active: input.active,
          ...(input.active && !current.active && { nextRunOn: resumeOn() }),
        },
        include: { ...scheduleInclude, template: { select: { name: true } } },
      });
      if (current.active !== schedule.active) {
        await audit(ctx.db, {
          action: "SCHEDULE_UPDATED",
          actor: actorOf(ctx),
          target: { id: schedule.id, name: schedule.template.name },
          team: { id: teamId },
          details: { active: schedule.active },
        });
      }
      return schedule;
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const teamId = await assertResourceRole(
      ctx,
      "processSchedule",
      input.id,
      "ADMINISTRATOR",
    );
    // processes it started stay; their `scheduleId` is cleared
    const schedule = await ctx.db.processSchedule.delete({
      where: { id: input.id },
      include: { template: { select: { name: true } } },
    });
    await audit(ctx.db, {
      action: "SCHEDULE_DELETED",
      actor: actorOf(ctx),
      target: { id: schedule.id, name: schedule.template.name },
      team: { id: teamId },
    });
    return schedule;
  }),
});
