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

/** Same state, but data that is still on its way waits for `ready`. */
function deferPending(
  state: DehydratedState,
  ready: Promise<void>,
): DehydratedState {
  return {
    ...state,
    queries: state.queries.map((query) =>
      query.promise
        ? { ...query, promise: ready.then(() => query.promise) }
        : query,
    ),
  };
}

/**
 * Data is not held back longer than this, in case React throws the first
 * render away and its effects never run.
 */
const MAX_WAIT_MS = 1000;

/** A promise that is resolved by calling `open`, or after a while. */
function createGate() {
  let open: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    open = resolve;
    setTimeout(resolve, MAX_WAIT_MS);
  });
  return { ready, open };
}

/**
 * Hands prefetched queries to the browser. Queries that were pending on the
 * server were rendered as skeletons there; their data may have arrived by the
 * time the browser hydrates. It would then render the data where the HTML has
 * a skeleton, which React rejects by rendering the page again from scratch. So
 * such queries stay pending for the first render, which React may spread over
 * several steps, and get their data right after it. When navigating in the browser, arrived data is used at once.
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
  const [gate] = React.useState(() => (isHydrating ? createGate() : null));
  const hydrated = React.useMemo(
    () => (gate ? deferPending(state, gate.ready) : state),
    [gate, state],
  );
  React.useEffect(() => gate?.open(), [gate]);
  return <HydrationBoundary state={hydrated}>{children}</HydrationBoundary>;
}
