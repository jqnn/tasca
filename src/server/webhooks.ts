import "server-only";

import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { db as appDb } from "~/server/db";
import { env } from "~/env";
import { getSettings } from "~/server/settings";
import { stringList } from "~/lib/process-fields";
import type { WebhookEvent } from "~/lib/webhooks";

type Db = typeof appDb;

/** How long a receiver may take to answer. */
const TIMEOUT_MS = 10_000;
/** `Webhook.lastError` is a VARCHAR(191). */
const ERROR_MAX = 191;

/** A new random signing secret. */
export function newWebhookSecret() {
  return randomBytes(24).toString("hex");
}

/** `sha256=<hex>`: HMAC-SHA256 of the raw request body with the secret. */
export function signWebhookBody(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

function publicOrigin() {
  const configured = env.AUTH_URL ?? env.NEXTAUTH_URL;
  if (!configured) return null;
  try {
    return new URL(configured).origin;
  } catch {
    return null;
  }
}

/** Absolute link to a page of tasca, or null without `AUTH_URL`. */
export function webhookLink(path: string) {
  const origin = publicOrigin();
  return origin ? `${origin}${path}` : null;
}

export type WebhookPayload = {
  id: string;
  event: WebhookEvent;
  createdAt: string;
  team: { id: number; name: string };
  actor: { id: number; userName: string } | null;
  data: Record<string, unknown>;
};

type Target = { id: number; url: string; secret: string };

export type DeliveryResult = {
  status: number | null;
  error: string | null;
};

/** POSTs one payload to one webhook and records the outcome. */
export async function deliverWebhook(
  db: Db,
  webhook: Target,
  payload: WebhookPayload,
): Promise<DeliveryResult> {
  const body = JSON.stringify(payload);
  let result: DeliveryResult;
  try {
    const response = await fetch(webhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "tasca-webhooks/1",
        "X-Tasca-Event": payload.event,
        "X-Tasca-Delivery": payload.id,
        "X-Tasca-Signature": signWebhookBody(webhook.secret, body),
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // the body is not needed; release the connection
    await response.body?.cancel().catch(() => undefined);
    result = {
      status: response.status,
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.name === "TimeoutError"
          ? "Timeout"
          : ((error.cause instanceof Error ? error.cause.message : null) ??
            error.message)
        : String(error);
    result = { status: null, error: message.slice(0, ERROR_MAX) };
  }

  await db.webhook
    .update({
      where: { id: webhook.id },
      data: {
        lastSentAt: new Date(),
        lastStatus: result.status,
        lastError: result.error,
      },
    })
    .catch(() => undefined);
  return result;
}

/**
 * Sends an event of a team to every active webhook of the team that
 * subscribed to it. Runs in the background and never throws.
 */
export function emitWebhookEvent(
  db: Db,
  event: Exclude<WebhookEvent, "ping">,
  input: {
    teamId: number;
    actorId: number | null;
    data: Record<string, unknown>;
  },
) {
  void (async () => {
    try {
      if (!(await getSettings(db)).webhooksEnabled) return;
      const webhooks = await db.webhook.findMany({
        where: { teamId: input.teamId, active: true },
        select: { id: true, url: true, secret: true, events: true },
      });
      const targets = webhooks.filter((webhook) =>
        stringList(webhook.events).includes(event),
      );
      if (targets.length === 0) return;

      const [team, actor] = await Promise.all([
        db.team.findUnique({
          where: { id: input.teamId },
          select: { id: true, name: true },
        }),
        input.actorId === null
          ? null
          : db.user.findUnique({
              where: { id: input.actorId },
              select: { id: true, userName: true },
            }),
      ]);
      if (!team) return;

      await Promise.all(
        targets.map((webhook) =>
          deliverWebhook(db, webhook, {
            id: randomUUID(),
            event,
            createdAt: new Date().toISOString(),
            team,
            actor: actor ?? null,
            data: input.data,
          }),
        ),
      );
    } catch (error) {
      if (process.env.VITEST) return;
      console.error(
        `[webhooks] Could not send ${event}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  })();
}

/** Data of a process event. */
export function processEventData(process: {
  id: number;
  teamId: number;
  status: string;
  templateId: number;
  template: { name: string };
  assigneeId?: number | null;
  dueDate?: Date | null;
  cancelReason?: string | null;
}) {
  return {
    process: {
      id: process.id,
      status: process.status,
      template: { id: process.templateId, name: process.template.name },
      assigneeId: process.assigneeId ?? null,
      dueDate: process.dueDate
        ? process.dueDate.toISOString().slice(0, 10)
        : null,
      cancelReason: process.cancelReason ?? null,
      url: webhookLink(
        `/dashboard/teams/${process.teamId}/processes/${process.id}`,
      ),
    },
  };
}

/** Data of a project event. */
export function projectEventData(project: {
  id: number;
  teamId: number;
  name: string;
  status: string;
}) {
  return {
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
      url: webhookLink(
        `/dashboard/teams/${project.teamId}/projects/${project.id}`,
      ),
    },
  };
}
