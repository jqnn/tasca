import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { db as appDb } from "~/server/db";
import {
  deliverWebhook,
  emitWebhookEvent,
  signWebhookBody,
  type WebhookPayload,
} from "~/server/webhooks";

const payload: WebhookPayload = {
  id: "d1",
  event: "process.completed",
  createdAt: "2026-12-16T08:00:00.000Z",
  team: { id: 7, name: "IT" },
  actor: { id: 3, userName: "lena" },
  data: { process: { id: 99 } },
};

function createDb({
  webhooksEnabled = true,
  webhooks = [] as {
    id: number;
    url: string;
    secret: string;
    events: unknown;
  }[],
} = {}) {
  const db = {
    setting: {
      findMany: vi.fn(async () =>
        webhooksEnabled ? [] : [{ key: "webhooksEnabled", value: false }],
      ),
    },
    webhook: {
      findMany: vi.fn(async () => webhooks),
      update: vi.fn(async () => ({})),
    },
    team: { findUnique: vi.fn(async () => ({ id: 7, name: "IT" })) },
    user: { findUnique: vi.fn(async () => ({ id: 3, userName: "lena" })) },
  };
  return { db, client: db as unknown as typeof appDb };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("signWebhookBody", () => {
  it("is the HMAC-SHA256 of the body with the secret", () => {
    const expected = createHmac("sha256", "s3cret")
      .update('{"a":1}')
      .digest("hex");
    expect(signWebhookBody("s3cret", '{"a":1}')).toBe(`sha256=${expected}`);
  });
});

describe("deliverWebhook", () => {
  it("posts the signed payload and records the status", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { db, client } = createDb();

    const result = await deliverWebhook(
      client,
      { id: 4, url: "https://hooks.test/x", secret: "s3cret" },
      payload,
    );

    expect(result).toEqual({ status: 204, error: null });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit & { headers: Record<string, string> },
    ];
    expect(url).toBe("https://hooks.test/x");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify(payload));
    expect(init.headers["X-Tasca-Event"]).toBe("process.completed");
    expect(init.headers["X-Tasca-Signature"]).toBe(
      signWebhookBody("s3cret", JSON.stringify(payload)),
    );
    expect(db.webhook.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: {
        lastSentAt: expect.any(Date) as Date,
        lastStatus: 204,
        lastError: null,
      },
    });
  });

  it("records an error status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );
    const { client } = createDb();

    await expect(
      deliverWebhook(
        client,
        { id: 4, url: "https://hooks.test/x", secret: "s" },
        payload,
      ),
    ).resolves.toEqual({ status: 500, error: "HTTP 500" });
  });

  it("records a network error without throwing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", {
          cause: new Error("getaddrinfo ENOTFOUND hooks.test"),
        });
      }),
    );
    const { db, client } = createDb();

    await expect(
      deliverWebhook(
        client,
        { id: 4, url: "https://hooks.test/x", secret: "s" },
        payload,
      ),
    ).resolves.toEqual({
      status: null,
      error: "getaddrinfo ENOTFOUND hooks.test",
    });
    expect(db.webhook.update).toHaveBeenCalledTimes(1);
  });
});

describe("emitWebhookEvent", () => {
  it("only sends to active webhooks that subscribed to the event", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { db, client } = createDb({
      webhooks: [
        {
          id: 1,
          url: "https://a.test",
          secret: "a",
          events: ["process.completed"],
        },
        {
          id: 2,
          url: "https://b.test",
          secret: "b",
          events: ["project.created"],
        },
      ],
    });

    emitWebhookEvent(client, "process.completed", {
      teamId: 7,
      actorId: 3,
      data: { process: { id: 99 } },
    });
    await vi.waitFor(() => expect(db.webhook.update).toHaveBeenCalled());

    expect(db.webhook.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teamId: 7, active: true } }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://a.test",
      expect.anything(),
    );
  });

  it("sends nothing when an administrator turned webhooks off", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { db, client } = createDb({ webhooksEnabled: false });

    emitWebhookEvent(client, "process.completed", {
      teamId: 7,
      actorId: 3,
      data: {},
    });
    await vi.waitFor(() => expect(db.setting.findMany).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(db.webhook.findMany).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
