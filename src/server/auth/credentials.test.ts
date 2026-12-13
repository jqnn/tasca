import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const db = vi.hoisted(() => ({
  user: { findFirst: vi.fn(), update: vi.fn() },
  authMethod: { findFirst: vi.fn(), findMany: vi.fn() },
  auditLog: { create: vi.fn() },
  setting: { findMany: vi.fn() },
}));
const password = vi.hoisted(() => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  verifyDummyPassword: vi.fn(),
}));

vi.mock("~/server/db", () => ({ db }));
vi.mock("~/server/auth/password", () => password);
vi.mock("~/server/auth/directory", () => ({
  authenticateDirectory: vi.fn(),
}));

import { signInWithCredentials } from "./credentials";

function storedUser(active: boolean) {
  return {
    id: 4,
    userName: "jdoe",
    displayName: null,
    authMethodId: 1,
    password: "hash",
    email: null,
    active,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.authMethod.findFirst.mockResolvedValue({ id: 1, type: "LOCAL" });
  password.verifyPassword.mockResolvedValue({
    valid: true,
    needsRehash: false,
  });
});

describe("signInWithCredentials", () => {
  it("signs in an active user with a valid password", async () => {
    db.user.findFirst.mockResolvedValue(storedUser(true));

    await expect(
      signInWithCredentials(
        { username: "jdoe", password: "secret" },
        undefined,
      ),
    ).resolves.toEqual({ id: 4, userName: "jdoe", displayName: null });
  });

  it("rejects a deactivated user even with a valid password", async () => {
    db.user.findFirst.mockResolvedValue(storedUser(false));

    await expect(
      signInWithCredentials(
        { username: "jdoe", password: "secret" },
        undefined,
      ),
    ).resolves.toBeNull();
    // same work as a wrong password, so timing does not reveal the state
    expect(password.verifyDummyPassword).toHaveBeenCalledWith("secret");
    expect(password.verifyPassword).not.toHaveBeenCalled();
    expect(db.auditLog.create.mock.calls[0]?.[0]).toMatchObject({
      data: { action: "LOGIN_FAILED" },
    });
  });
});
