"use client";

import { PageError } from "~/components/page-error";

/** Outside the dashboard, or when the dashboard's own layout fails. */
export default function RootError(
  props: React.ComponentProps<typeof PageError>,
) {
  return (
    <main className="flex min-h-svh items-center justify-center">
      <PageError {...props} />
    </main>
  );
}
