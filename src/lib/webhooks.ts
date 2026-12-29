/**
 * Webhook events and input validation. Client-safe (zod only).
 */
import { z } from "zod";
import { id } from "~/lib/validators/common";

/** Events a webhook can subscribe to. */
export const WEBHOOK_EVENTS = [
  "process.created",
  "process.completed",
  "process.cancelled",
  "process.reopened",
  "project.created",
  "project.completed",
  "project.reopened",
] as const;

/** Every event name, including the `ping` sent by "Send test". */
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number] | "ping";

/** Webhooks a team may have. */
export const WEBHOOKS_PER_TEAM_MAX = 10;
export const WEBHOOK_URL_MAX = 2000;

export const webhookUrl = z
  .string()
  .trim()
  .max(WEBHOOK_URL_MAX)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Must be an http(s) URL");

export const webhookEvents = z
  .array(z.enum(WEBHOOK_EVENTS))
  .min(1)
  .transform((events) => [...new Set(events)]);

export const createWebhookInput = z.object({
  teamId: id,
  url: webhookUrl,
  events: webhookEvents,
});

export const updateWebhookInput = z.object({
  id,
  url: webhookUrl,
  events: webhookEvents,
  active: z.boolean(),
});
