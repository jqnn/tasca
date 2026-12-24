"use client";

import * as React from "react";
import { type DehydratedState, HydrationBoundary } from "@tanstack/react-query";

const subscribe = () => () => undefined;

/** Whether this renders on the server or takes over server-rendered HTML. */
function useIsHydrating() {
  return React.useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
}

/** Same state, but data that is still on its way never arrives synchronously. */
function deferPending(state: DehydratedState): DehydratedState {
  return {
    ...state,
    queries: state.queries.map((query) =>
      query.promise
        ? // an async step, as React Query reads settled promises right away
          { ...query, promise: Promise.resolve().then(() => query.promise) }
        : query,
    ),
  };
}

/**
 * Hands prefetched queries to the browser. Queries that were pending on the
 * server were rendered as skeletons there; their data may have arrived by the
 * time the browser hydrates. It would then render the data where the HTML has
 * a skeleton, which React rejects by rendering the page again from scratch. So
 * such queries stay pending for the first render and get their data right
 * after it. When navigating in the browser, arrived data is used at once.
 */
export function HydrateQueries({
  state,
  children,
}: {
  state: DehydratedState;
  children: React.ReactNode;
}) {
  const isHydrating = useIsHydrating();
  // keeps its first value: the state must not be hydrated twice
  const [defer] = React.useState(isHydrating);
  const hydrated = React.useMemo(
    () => (defer ? deferPending(state) : state),
    [defer, state],
  );
  return <HydrationBoundary state={hydrated}>{children}</HydrationBoundary>;
}
