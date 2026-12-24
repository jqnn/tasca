/** Waits shorter than this show no spinner at all. */
export const SPINNER_DELAY_MS = 500;
/** A spinner that did appear stays at least this long, so it never blinks. */
export const SPINNER_MIN_VISIBLE_MS = 200;

/**
 * Follows an on/off signal, but turns on only after `delay` and then stays on
 * for at least `minVisible`. Used for spinners: most requests are answered
 * before one would be worth showing.
 */
export function createDelayedFlag(
  onChange: (visible: boolean) => void,
  { delay = SPINNER_DELAY_MS, minVisible = SPINNER_MIN_VISIBLE_MS } = {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shownAt: number | null = null;

  const hide = () => {
    shownAt = null;
    onChange(false);
  };

  return {
    set(active: boolean) {
      clearTimeout(timer);
      if (active) {
        if (shownAt !== null) return;
        timer = setTimeout(() => {
          shownAt = Date.now();
          onChange(true);
        }, delay);
      } else if (shownAt !== null) {
        const remaining = shownAt + minVisible - Date.now();
        if (remaining > 0) timer = setTimeout(hide, remaining);
        else hide();
      }
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}
