/**
 * Durations of time entries (see the `TimeEntry` model): parsing what people
 * type and formatting stored minutes. Client-safe, no server imports.
 */
import { TIME_ENTRY_MINUTES_MAX } from "~/lib/validators/limits";

const HOURS = String.raw`(?:h|hr|hrs|hour|hours|std|std\.|stunde|stunden)`;
const MINUTES = String.raw`(?:m|min|min\.|mins|minute|minutes|minuten)`;
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;

const CLOCK = /^(\d+):([0-5]\d)$/;
const BARE_HOURS = new RegExp(`^${NUMBER}$`);
const WITH_HOURS = new RegExp(
  `^${NUMBER}\\s*${HOURS}(?:\\s*(\\d+)\\s*${MINUTES}?)?$`,
);
const ONLY_MINUTES = new RegExp(`^(\\d+)\\s*${MINUTES}$`);

/**
 * Parses a duration into whole minutes. Accepts `1:30`, `1,5` / `1.5`
 * (hours), `1h 30m`, `1 Std. 30 Min.`, `90 min` and the like. A bare number
 * means hours, as in most time trackers. Returns `null` for anything else and
 * for durations outside 1 minute to {@link TIME_ENTRY_MINUTES_MAX}.
 */
export function parseDuration(input: string): number | null {
  const text = input.trim().toLowerCase().replace(",", ".");
  let minutes: number | null = null;

  let match = CLOCK.exec(text);
  if (match) {
    minutes = Number(match[1]) * 60 + Number(match[2]);
  } else if ((match = BARE_HOURS.exec(text))) {
    minutes = Number(match[1]) * 60;
  } else if ((match = WITH_HOURS.exec(text))) {
    minutes = Number(match[1]) * 60 + Number(match[2] ?? 0);
  } else if ((match = ONLY_MINUTES.exec(text))) {
    minutes = Number(match[1]);
  }

  if (minutes === null || !Number.isFinite(minutes)) return null;
  minutes = Math.round(minutes);
  return minutes >= 1 && minutes <= TIME_ENTRY_MINUTES_MAX ? minutes : null;
}

/** `90` → `1 h 30 min`, `120` → `2 h`, `45` → `45 min`, `0` → `0 h`. */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours} h ${rest} min`;
  if (rest > 0) return `${rest} min`;
  return `${hours} h`;
}

/** Value for the duration input when editing: `90` → `1:30`. */
export function formatDurationInput(minutes: number): string {
  const rest = String(minutes % 60).padStart(2, "0");
  return `${Math.floor(minutes / 60)}:${rest}`;
}

/** Sum of the entries' minutes. */
export function totalMinutes(entries: readonly { minutes: number }[]) {
  return entries.reduce((sum, entry) => sum + entry.minutes, 0);
}
