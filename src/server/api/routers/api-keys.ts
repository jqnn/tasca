import { TRPCError } from "@trpc/server";
import { createTRPCRouter, sessionProcedure } from "~/server/api/trpc";
import {
  API_KEYS_PER_USER_MAX,
  createApiKeyInput,
  deleteApiKeyInput,
} from "~/lib/validators";
import { apiKeyExpiry, generateApiKey } from "~/server/api-keys";
import { actorOf, audit } from "~/server/audit";

/** Columns of a key that are safe to show again (no hash). */
const apiKeySelect = {
  id: true,
  name: true,
  prefix: true,
  createdAt: true,
  lastUsedAt: true,
  expiresAt: true,
} as const;

/**
 * The caller's own API keys. Session only: a request made with an API key
 * cannot list, create or delete keys.
 */
export const apiKeysRouter = createTRPCRouter({
  findAll: sessionProcedure.query(({ ctx }) =>
    ctx.db.apiKey.findMany({
      where: { userId: ctx.user.id },
      select: apiKeySelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  ),

  /** Returns the key in clear text. It cannot be retrieved again later. */
  create: sessionProcedure
    .input(createApiKeyInput)
    .mutation(async ({ ctx, input }) => {
      const count = await ctx.db.apiKey.count({
        where: { userId: ctx.user.id },
      });
      if (count >= API_KEYS_PER_USER_MAX) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `You can have at most ${API_KEYS_PER_USER_MAX} API keys.`,
        });
      }

      const { key, prefix, keyHash } = generateApiKey();
      const created = await ctx.db.apiKey.create({
        data: {
          name: input.name,
          prefix,
          keyHash,
          userId: ctx.user.id,
          expiresAt: apiKeyExpiry(input.expiresInDays),
        },
        select: apiKeySelect,
      });
      await audit(ctx.db, {
        action: "API_KEY_CREATED",
        actor: actorOf(ctx),
        target: { id: created.id, name: created.name },
        details: {
          prefix,
          expiresAt: created.expiresAt?.toISOString() ?? null,
        },
      });
      return { ...created, key };
    }),

  delete: sessionProcedure
    .input(deleteApiKeyInput)
    .mutation(async ({ ctx, input }) => {
      // scoped to the caller: someone else's key id behaves like a missing one
      const apiKey = await ctx.db.apiKey.findFirst({
        where: { id: input.id, userId: ctx.user.id },
        select: { id: true, name: true, prefix: true },
      });
      if (!apiKey) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      await ctx.db.apiKey.delete({ where: { id: apiKey.id } });
      await audit(ctx.db, {
        action: "API_KEY_DELETED",
        actor: actorOf(ctx),
        target: { id: apiKey.id, name: apiKey.name },
        details: { prefix: apiKey.prefix },
      });
      return { id: apiKey.id };
    }),
});
