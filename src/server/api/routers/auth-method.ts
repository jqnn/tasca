import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
  authMethodExistsInput,
  createAuthMethodInput,
  idInput,
} from "~/lib/validators";
import { withConflict } from "~/server/api/prisma-errors";

export const authMethodRouter = createTRPCRouter({
  findAll: publicProcedure.query(async ({ ctx }) => {
    return ctx.db.authMethod.findMany();
  }),

  countUsers: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.user.count({
      where: { authMethodId: input.id },
    });
  }),

  exists: publicProcedure
    .input(authMethodExistsInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.authMethod
        .findFirst({ where: { description: input.description } })
        .then((authMethod) => {
          return authMethod != null;
        });
    }),

  create: publicProcedure
    .input(createAuthMethodInput)
    .mutation(async ({ ctx, input }) => {
      return withConflict(
        () =>
          ctx.db.authMethod.create({
            data: {
              description: input.description,
              type: input.type,
              controllers: input.controllers,
              baseDN: input.baseDN,
              usersDN: input.usersDN,
              uidAttribute: input.uidAttribute,
              accountSuffix: input.accountSuffix,
              securityType: input.securityType,
              port: input.port,
              userName: input.userName,
              password: input.password,
            },
          }),
        "An authentication method with this description already exists.",
      );
    }),

  delete: publicProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.authMethod.deleteMany({ where: { id: input.id } });
  }),
});
