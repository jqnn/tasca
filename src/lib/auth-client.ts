import type { BetterAuthClientPlugin } from "better-auth";
import { createAuthClient } from "better-auth/client";

import type { credentialsPlugin } from "~/server/auth/credentials-plugin";

const credentialsClientPlugin = () =>
  ({
    id: "tasca-credentials",
    $InferServerPlugin: {} as ReturnType<typeof credentialsPlugin>,
  }) satisfies BetterAuthClientPlugin;

/** Browser client for `/api/auth` (same origin). */
export const authClient = createAuthClient({
  plugins: [credentialsClientPlugin()],
});
