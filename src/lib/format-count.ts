import type { useFormatter } from "next-intl";

/**
 * A key figure that never outgrows its tile: exact below 1,000, then rounded
 * to "12.3K". Show the exact number as a tooltip next to it.
 */
export function formatCount(
  format: Pick<ReturnType<typeof useFormatter>, "number">,
  value: number,
) {
  return Math.abs(value) < 1000
    ? format.number(value)
    : format.number(value, { notation: "compact", maximumFractionDigits: 1 });
}
