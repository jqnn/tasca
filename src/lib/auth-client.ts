import type { BetterAuthClientPlugin } from "better-auth";
import { createAuthClient } from "better-auth/client";

import { SIGN_IN_PATH, SIGN_OUT_PATH } from "~/lib/auth-paths";
import type { credentialsPlugin } from "~/server/auth/credentials-plugin";

const credentialsClientPlugin = () =>
  ({
    id: "tasca-credentials",
    $InferServerPlugin: {} as ReturnType<typeof credentialsPlugin>,
    // The client sends calls without a body as GET unless told otherwise;
    // both endpoints only accept POST.
    pathMethods: { [SIGN_IN_PATH]: "POST", [SIGN_OUT_PATH]: "POST" },
  }) satisfies BetterAuthClientPlugin;

/** Creates the client for `/api/auth`; `options` are for tests. */
export function createTascaAuthClient(
  options: Omit<
    Parameters<typeof createAuthClient>[0] & object,
    "plugins"
  > = {},
) {
  return createAuthClient({ ...options, plugins: [credentialsClientPlugin()] });
}

/** Browser client for `/api/auth` (same origin). */
export const authClient = createTascaAuthClient();
