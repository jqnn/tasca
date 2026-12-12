import type { RouterOutputs } from "~/trpc/react";

/** A process (instance) as returned by `instance.findAll`. */
export type ProcessListItem =
  RouterOutputs["instance"]["findAll"]["instances"][number];

/** A single process (instance) as returned by `instance.find`. */
export type ProcessDetail = NonNullable<RouterOutputs["instance"]["find"]>;
export type ProcessFieldItem = ProcessDetail["InstanceField"][number];
export type ProcessTaskItem = ProcessDetail["InstanceTask"][number];

/** A team as returned (nested) by `team.findAll`. */
export type TeamListItem = RouterOutputs["team"]["findAll"][number]["team"];
