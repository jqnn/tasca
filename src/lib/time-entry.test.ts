import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatDurationInput,
  parseDuration,
  totalMinutes,
} from "~/lib/time-entry";

describe("parseDuration", () => {
  it.each([
    ["1:30", 90],
    ["0:05", 5],
    ["2", 120],
    ["1,5", 90],
    ["1.25", 75],
    ["0,1", 6],
    ["1h", 60],
    ["1h 30m", 90],
    ["1h30", 90],
    ["1 h 30 min", 90],
    ["1,5 h", 90],
    ["2 Std.", 120],
    ["1 Std. 15 Min.", 75],
    ["2 Stunden", 120],
    ["45 min", 45],
    ["45m", 45],
    ["90 Minuten", 90],
    ["  3 hours ", 180],
    ["24", 1440],
  ])("reads %s as %i minutes", (input, minutes) => {
    expect(parseDuration(input)).toBe(minutes);
  });

  it.each([
    "",
    "abc",
    "1:75",
    "-1",
    "0",
    "0 min",
    "25",
    "1441 min",
    "1h 30x",
    "1:30:00",
  ])("rejects %j", (input) => {
    expect(parseDuration(input)).toBeNull();
  });
});

describe("formatDuration", () => {
  it("shows hours and minutes", () => {
    expect(formatDuration(90)).toBe("1 h 30 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(0)).toBe("0 h");
    expect(formatDuration(6000)).toBe("100 h");
  });

  it("formats the edit value as h:mm, which parses back", () => {
    for (const minutes of [5, 60, 90, 1440]) {
      expect(parseDuration(formatDurationInput(minutes))).toBe(minutes);
    }
    expect(formatDurationInput(65)).toBe("1:05");
  });

  it("adds up entries", () => {
    expect(totalMinutes([])).toBe(0);
    expect(totalMinutes([{ minutes: 30 }, { minutes: 45 }])).toBe(75);
  });
});
