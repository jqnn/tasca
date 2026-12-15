import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDb, createTestCaller } from "~/test/router-helpers";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

let mock: ReturnType<typeof createMockDb>;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  mock = createMockDb({
    template: ["findUnique", "update"],
    templateField: ["count", "update"],
    templateTask: ["count", "update"],
  });
});

describe("templateField.updateOrder", () => {
  it("rejects ids that do not belong to the template", async () => {
    mock.db.templateField!.count!.mockResolvedValue(1);

    await expect(
      createTestCaller(mock).templateField.updateOrder({
        templateId: 5,
        fields: [
          { id: 1, order: 1 },
          { id: 999, order: 2 },
        ],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(mock.db.templateField!.count).toHaveBeenCalledWith({
      where: { id: { in: [1, 999] }, templateId: 5 },
    });
    expect(mock.db.templateField!.update).not.toHaveBeenCalled();
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("updates all orders in one transaction, scoped to the template", async () => {
    mock.db.templateField!.count!.mockResolvedValue(2);
    mock.db.templateField!.update!.mockResolvedValue({});

    await createTestCaller(mock).templateField.updateOrder({
      templateId: 5,
      fields: [
        { id: 2, order: 1 },
        { id: 1, order: 2 },
      ],
    });

    expect(mock.$transaction).toHaveBeenCalledTimes(1);
    expect(mock.db.templateField!.update).toHaveBeenNthCalledWith(1, {
      where: { id: 2, templateId: 5 },
      data: { order: 1 },
    });
    expect(mock.db.templateField!.update).toHaveBeenNthCalledWith(2, {
      where: { id: 1, templateId: 5 },
      data: { order: 2 },
    });
    // open processes see that the template changed
    expect(mock.db.template!.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { version: { increment: 1 } },
    });
  });
});

describe("templateTask.updateOrder", () => {
  it("rejects ids that do not belong to the template", async () => {
    mock.db.templateTask!.count!.mockResolvedValue(0);

    await expect(
      createTestCaller(mock).templateTask.updateOrder({
        templateId: 5,
        tasks: [{ id: 42, order: 1 }],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects duplicate ids", async () => {
    await expect(
      createTestCaller(mock).templateTask.updateOrder({
        templateId: 5,
        tasks: [
          { id: 1, order: 1 },
          { id: 1, order: 2 },
        ],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mock.db.templateTask!.count).not.toHaveBeenCalled();
  });
});
