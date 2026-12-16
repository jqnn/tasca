import { TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import {
  assertResourceRole,
  assertTeamRole,
  createTRPCRouter,
  protectedProcedure,
  publicUserSelect,
} from "~/server/api/trpc";
import { idInput } from "~/lib/validators";
import {
  createWebhookInput,
  updateWebhookInput,
  WEBHOOKS_PER_TEAM_MAX,
} from "~/lib/webhooks";
import { getSettings } from "~/server/settings";
import { deliverWebhook, newWebhookSecret } from "~/server/webhooks";
import { assertOutboundAllowedInDemo } from "~/server/demo/guard";

const webhookSelect = {
  id: true,
  teamId: true,
  url: true,
  secret: true,
  events: true,
  active: true,
  createdAt: true,
  lastSentAt: true,
  lastStatus: true,
  lastError: true,
  createdBy: { select: publicUserSelect },
} as const;

/** Team webhooks; only team administrators can see and change them. */
export const webhookRouter = createTRPCRouter({
  findAll: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await assertTeamRole(ctx, input.id, "ADMINISTRATOR");
    const [webhooks, settings] = await Promise.all([
      ctx.db.webhook.findMany({
        where: { teamId: input.id },
        orderBy: { id: "asc" },
        select: webhookSelect,
      }),
      getSettings(ctx.db),
    ]);
    return { enabled: settings.webhooksEnabled, webhooks };
  }),

  create: protectedProcedure
    .input(createWebhookInput)
    .mutation(async ({ ctx, input }) => {
      await assertTeamRole(ctx, input.teamId, "ADMINISTRATOR");
      assertOutboundAllowedInDemo();
      const count = await ctx.db.webhook.count({
        where: { teamId: input.teamId },
      });
      if (count >= WEBHOOKS_PER_TEAM_MAX) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `A team can have at most ${WEBHOOKS_PER_TEAM_MAX} webhooks.`,
        });
      }
      return ctx.db.webhook.create({
        data: {
          teamId: input.teamId,
          url: input.url,
          events: input.events,
          secret: newWebhookSecret(),
          createdById: ctx.user.id,
        },
        select: webhookSelect,
      });
    }),

  update: protectedProcedure
    .input(updateWebhookInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "webhook", input.id, "ADMINISTRATOR");
      assertOutboundAllowedInDemo();
      return ctx.db.webhook.update({
        where: { id: input.id },
        data: { url: input.url, events: input.events, active: input.active },
        select: webhookSelect,
      });
    }),

  /** Replaces the signing secret, e.g. after it leaked. */
  rotateSecret: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => {
      await assertResourceRole(ctx, "webhook", input.id, "ADMINISTRATOR");
      return ctx.db.webhook.update({
        where: { id: input.id },
        data: { secret: newWebhookSecret() },
        select: webhookSelect,
      });
    }),

  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await assertResourceRole(ctx, "webhook", input.id, "ADMINISTRATOR");
    return ctx.db.webhook.delete({
      where: { id: input.id },
      select: { id: true },
    });
  }),

  /** Sends a `ping` event right away and reports the outcome. */
  test: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const teamId = await assertResourceRole(
      ctx,
      "webhook",
      input.id,
      "ADMINISTRATOR",
    );
    assertOutboundAllowedInDemo();
    if (!(await getSettings(ctx.db)).webhooksEnabled) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Webhooks are turned off for this instance.",
      });
    }
    const [webhook, team] = await Promise.all([
      ctx.db.webhook.findUnique({
        where: { id: input.id },
        select: { id: true, url: true, secret: true },
      }),
      ctx.db.team.findUnique({
        where: { id: teamId },
        select: { id: true, name: true },
      }),
    ]);
    if (!webhook || !team) throw new TRPCError({ code: "NOT_FOUND" });
    return deliverWebhook(ctx.db, webhook, {
      id: randomUUID(),
      event: "ping",
      createdAt: new Date().toISOString(),
      team,
      actor: { id: ctx.user.id, userName: ctx.session.user.userName ?? "" },
      data: {},
    });
  }),
});
