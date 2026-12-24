import * as React from "react";
import { createDelayedFlag } from "~/lib/delayed-flag";

/** `active`, but late to turn on and slow to turn off; for spinners. */
export function useDelayedFlag(active: boolean) {
  const [visible, setVisible] = React.useState(false);
  const flagRef = React.useRef<ReturnType<typeof createDelayedFlag> | null>(
    null,
  );

  React.useEffect(() => {
    const flag = createDelayedFlag(setVisible);
    flagRef.current = flag;
    return () => flag.dispose();
  }, []);

  React.useEffect(() => flagRef.current?.set(active), [active]);

  return visible;
}
