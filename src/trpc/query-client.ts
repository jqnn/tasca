import {
  defaultShouldDehydrateQuery,
  QueryClient,
} from "@tanstack/react-query";
import SuperJSON from "superjson";
import { isRateLimitedError } from "~/lib/rate-limit";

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
        // as by default (3 retries in the browser, none on the server), but
        // retrying right away does not help against the rate limit
        retry: (failureCount, error) =>
          typeof window !== "undefined" &&
          failureCount < 3 &&
          !isRateLimitedError(error),
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });
