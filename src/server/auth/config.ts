import { type NextAuthConfig } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { env } from "~/env";
import { db } from "~/server/db";
import { authorizeDirectory } from "~/server/auth/directory";
import {
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "~/server/auth/password";
import {
  getClientIp,
  isLoginRateLimited,
  loginRateLimitKey,
  recordFailedLogin,
  resetFailedLogins,
} from "~/server/auth/rate-limit";
import { audit } from "~/server/audit";

const credentialsSchema = z.object({
  username: z.string().min(1).max(255),
  password: z.string().min(1).max(1024),
});

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const cause =
      error.cause instanceof Error
        ? ` (cause: ${error.cause.name}: ${error.cause.message})`
        : "";
    return `${error.name}: ${error.message}${cause}`;
  }
  return String(error);
}

type AuthenticatedUser = {
  id: number;
  userName: string;
  displayName: string | null;
};

/** Returns the user if the credentials are valid, otherwise null. */
async function verifyCredentials(
  userName: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const user = await db.user.findFirst({
    where: { userName },
    omit: { password: false },
  });

  if (!user) {
    await verifyDummyPassword(password);
    return null;
  }

  const authMethod = await db.authMethod.findFirst({
    where: { id: user.authMethodId },
    omit: { password: false },
  });
  if (!authMethod) return null;

  let valid = false;
  switch (authMethod.type) {
    case "LDAP":
    case "AD":
      valid = await authorizeDirectory(authMethod, userName, password);
      break;
    case "LOCAL": {
      if (!user.password) {
        await verifyDummyPassword(password);
        return null;
      }
      const result = await verifyPassword(user.password, password);
      valid = result.valid;
      if (result.valid && result.needsRehash) {
        try {
          await db.user.update({
            where: { id: user.id },
            data: { password: await hashPassword(password) },
          });
        } catch (error) {
          console.error(
            `[auth] Could not upgrade legacy password hash for user ${user.id}: ${describeError(error)}`,
          );
        }
      }
      break;
    }
  }

  return valid
    ? { id: user.id, userName: user.userName, displayName: user.displayName }
    : null;
}

export const authConfig = {
  logger: {
    error(error) {
      // Failed logins are expected and already rate limited; keep them quiet.
      if (error.name === "CredentialsSignin") return;
      console.error(`[auth][error] ${describeError(error)}`);
    },
    warn(code) {
      console.warn(`[auth][warn] ${code}`);
    },
    debug() {
      // Debug output may contain tokens; never log it.
    },
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",

      credentials: {
        username: { label: "Benutzername", type: "text" },
        password: { label: "Passwort", type: "password" },
      },

      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { username: userName, password } = parsed.data;
        const rateLimitKey = loginRateLimitKey(userName, getClientIp(request));
        if (isLoginRateLimited(rateLimitKey)) {
          console.warn("[auth] Login rate limit exceeded.");
          return null;
        }

        const user = await verifyCredentials(userName, password);
        if (!user) {
          recordFailedLogin(rateLimitKey);
          // Only the attempted user name is kept, never the password.
          await audit(db, {
            action: "LOGIN_FAILED",
            actor: { id: null, name: userName },
          });
          return null;
        }
        resetFailedLogins(rateLimitKey);
        await audit(db, {
          action: "LOGIN_SUCCEEDED",
          actor: { id: user.id, name: user.userName },
        });

        return {
          id: user.id.toString(),
          userName: user.userName,
          displayName: user.displayName,
        };
      },
    }),
  ],
  trustHost: env.AUTH_TRUST_HOST,
  debug: false,
  pages: {
    signIn: "/",
    error: "/",
    newUser: "/dashboard/teams",
    signOut: "/logout",
  },
  secret: env.AUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12,
  },
  jwt: {
    maxAge: 60 * 60 * 12,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.userName = user.userName;
        token.displayName = user.displayName;
      }
      return token;
    },

    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.userName = token.userName as string;
        session.user.displayName = token.displayName as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
