import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMockDb,
  createTestCaller,
  TEST_TEAM_ID,
} from "~/test/router-helpers";
import { TIME_REPORT_PAGE_SIZE } from "~/lib/validators/limits";

const input = { teamId: TEST_TEAM_ID, from: "2026-12-01", to: "2026-12-31" };
const day = (value: string) => new Date(`${value}T00:00:00Z`);

let mock: ReturnType<typeof createMockDb>;
beforeEach(() => {
  mock = createMockDb({
    timeEntry: ["findMany"],
    teamMember: ["findUnique"],
  });
});

describe("timeReport.page", () => {
  it("reads one page and points to the next", async () => {
    const rows = Array.from({ length: TIME_REPORT_PAGE_SIZE + 1 }, (_, i) => ({
      id: i + 1,
      date: day("2026-12-03"),
    }));
    mock.db.timeEntry!.findMany!.mockResolvedValue(rows);

    const page = await createTestCaller(mock).timeReport.page(input);
    expect(page.entries).toHaveLength(TIME_REPORT_PAGE_SIZE);
    expect(page.nextCursor).toEqual({
      date: "2026-12-03",
      id: TIME_REPORT_PAGE_SIZE,
    });
  });

  it("continues after the cursor, also within the same day", async () => {
    mock.db.timeEntry!.findMany!.mockResolvedValue([]);
    const page = await createTestCaller(mock).timeReport.page({
      ...input,
      cursor: { date: "2026-12-03", id: 40 },
    });
    expect(page).toEqual({ entries: [], nextCursor: null });
    expect(mock.db.timeEntry!.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          date: { gte: day("2026-12-01"), lte: day("2026-12-31") },
          task: { project: { teamId: TEST_TEAM_ID } },
          AND: [
            { date: { gte: day("2026-12-03") } },
            { OR: [{ date: { gt: day("2026-12-03") } }, { id: { gt: 40 } }] },
          ],
        },
      }),
    );
  });

  it("rejects periods that end before they start", async () => {
    await expect(
      createTestCaller(mock).timeReport.page({ ...input, to: "2026-11-30" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("timeReport access", () => {
  it.each(["summary", "page", "entries"] as const)(
    "forbids %s to non-members",
    async (procedure) => {
      mock.db.teamMember!.findUnique = vi.fn().mockResolvedValue(null);
      await expect(
        createTestCaller(mock).timeReport[procedure](input),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(mock.db.timeEntry!.findMany).not.toHaveBeenCalled();
    },
  );
});
