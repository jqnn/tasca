import { createTRPCRouter, adminProcedure } from "~/server/api/trpc";
import {
  authMethodExistsInput,
  createAuthMethodInput,
  idInput,
} from "~/lib/validators";
import { withConflict } from "~/server/api/prisma-errors";
import { assertAuthMethodAllowedInDemo } from "~/server/demo/guard";

export const authMethodRouter = createTRPCRouter({
  findAll: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.authMethod.findMany({
      omit: { password: true },
      include: { _count: { select: { User: true } } },
    });
  }),

  countUsers: adminProcedure.input(idInput).query(async ({ ctx, input }) => {
    return ctx.db.user.count({
      where: { authMethodId: input.id },
    });
  }),

  exists: adminProcedure
    .input(authMethodExistsInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.authMethod
        .findFirst({ where: { description: input.description } })
        .then((authMethod) => {
          return authMethod != null;
        });
    }),

  create: adminProcedure
    .input(createAuthMethodInput)
    .mutation(async ({ ctx, input }) => {
      assertAuthMethodAllowedInDemo(input.type);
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

  delete: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return ctx.db.authMethod.deleteMany({ where: { id: input.id } });
  }),
});
