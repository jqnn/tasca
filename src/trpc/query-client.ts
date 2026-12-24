import {
  defaultShouldDehydrateQuery,
  QueryClient,
} from "@tanstack/react-query";
import SuperJSON from "superjson";
import { isRetryableError } from "~/lib/errors";

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // With SSR, we want a staleTime above 0 so data prefetched on the
        // server and hydrated via <HydrateClient> is not refetched right away
        // on mount. Mutations invalidate the queries they affect, so cached
        // data can stay fresh a little longer.
        staleTime: 30 * 1000,
        refetchOnWindowFocus: false,
        // by default, requests wait silently while the browser is offline and
        // the screen would load forever; let them fail and say so instead
        networkMode: "always",
        refetchOnReconnect: true,
        // two retries in the browser (about 3 seconds), none on the server;
        // after that the screen says what failed and offers to try again
        retry: (failureCount, error) =>
          typeof window !== "undefined" &&
          failureCount < 2 &&
          isRetryableError(error),
      },
      mutations: { networkMode: "always" },
      dehydrate: {
        serializeData: SuperJSON.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
        // Next.js hides the details of server errors itself, and logs the real
        // error under the digest the user sees; React Query would replace the
        // error before that
        shouldRedactErrors: () => false,
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });
