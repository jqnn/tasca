import { describe, expect, it } from "vitest";

import { createTestCaller, makeSession } from "~/test/trpc";

describe("template router", () => {
  it("findAll queries templates of the given team", async () => {
    const { caller, db } = createTestCaller({ session: makeSession() });
    const templates = [{ id: 1, teamId: 7, name: "Onboarding" }];
    db.template.findMany.mockResolvedValue(
      templates as Awaited<ReturnType<typeof db.template.findMany>>,
    );

    const result = await caller.template.findAll({ teamId: 7 });

    expect(result).toEqual(templates);
    // Assert via `.mock.calls` (not `toHaveBeenCalledWith(db.x.y)`) to keep
    // @typescript-eslint/unbound-method happy.
    expect(db.template.findMany.mock.calls).toHaveLength(1);
    expect(db.template.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { teamId: 7 },
    });
  });

  it("rejects invalid input before touching the database", async () => {
    const { caller, db } = createTestCaller({ session: makeSession() });

    await expect(
      // @ts-expect-error -- teamId must be a number
      caller.template.findAll({ teamId: "7" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.template.findMany.mock.calls).toHaveLength(0);
  });
});
