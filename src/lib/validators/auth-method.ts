import { z } from "zod";
import { AuthMethodType, SecurityType } from "@prisma/client";
import { controllers, ldapString, name, port, uidAttribute } from "./common";
import { PASSWORD_MAX } from "./limits";

export const authMethodExistsInput = z.object({ description: name });

/**
 * Field shapes without the type-dependent rules. LOCAL methods are created
 * with empty LDAP fields and port 0 by the current dialog, so the strict
 * `controllers`/`port`/`uidAttribute` rules only apply to AD/LDAP (see
 * {@link createAuthMethodInput}).
 */
export const authMethodBaseInput = z.object({
  description: name,
  type: z.nativeEnum(AuthMethodType),
  controllers: ldapString,
  baseDN: ldapString,
  usersDN: ldapString,
  uidAttribute: ldapString,
  accountSuffix: ldapString,
  securityType: z.nativeEnum(SecurityType),
  port: z.number().int().min(0).max(65535),
  userName: ldapString,
  password: z.string().max(PASSWORD_MAX),
});

export const createAuthMethodInput = authMethodBaseInput.superRefine(
  (value, ctx) => {
    if (value.type === AuthMethodType.LOCAL) return;

    const check = (path: string, schema: z.ZodTypeAny, input: unknown) => {
      const result = schema.safeParse(input);
      if (result.success) return;
      for (const issue of result.error.issues) {
        ctx.addIssue({ ...issue, path: [path, ...issue.path] });
      }
    };

    check("controllers", controllers, value.controllers);
    check("port", port, value.port);
    if (value.type === AuthMethodType.LDAP || value.uidAttribute !== "") {
      check("uidAttribute", uidAttribute, value.uidAttribute);
    }
  },
);
export type CreateAuthMethodInput = z.infer<typeof createAuthMethodInput>;
