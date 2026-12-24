import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDelayedFlag } from "~/lib/delayed-flag";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const onChange = vi.fn();
  return {
    onChange,
    flag: createDelayedFlag(onChange, { delay: 500, minVisible: 200 }),
  };
}

describe("createDelayedFlag", () => {
  it("stays off when the wait is short", () => {
    const { flag, onChange } = setup();
    flag.set(true);
    vi.advanceTimersByTime(499);
    flag.set(false);
    vi.advanceTimersByTime(5000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("turns on after the delay and stays on for the minimum time", () => {
    const { flag, onChange } = setup();
    flag.set(true);
    vi.advanceTimersByTime(500);
    expect(onChange).toHaveBeenLastCalledWith(true);

    vi.advanceTimersByTime(50);
    flag.set(false);
    vi.advanceTimersByTime(149);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("turns off at once after the minimum time", () => {
    const { flag, onChange } = setup();
    flag.set(true);
    vi.advanceTimersByTime(1000);
    flag.set(false);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("does not blink when the next wait starts while still visible", () => {
    const { flag, onChange } = setup();
    flag.set(true);
    vi.advanceTimersByTime(550);
    flag.set(false);
    flag.set(true);
    vi.advanceTimersByTime(5000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("does nothing after it was disposed", () => {
    const { flag, onChange } = setup();
    flag.set(true);
    flag.dispose();
    vi.advanceTimersByTime(5000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
