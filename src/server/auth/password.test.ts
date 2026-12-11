import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  hashPassword,
  isLegacySha256Hash,
  verifyPassword,
} from "~/server/auth/password";

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

describe("password hashing", () => {
  it("hashes with salted argon2id", async () => {
    const first = await hashPassword("correct horse");
    const second = await hashPassword("correct horse");
    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
    await expect(verifyPassword(first, "correct horse")).resolves.toEqual({
      valid: true,
      needsRehash: false,
    });
    await expect(verifyPassword(first, "wrong")).resolves.toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it("detects legacy SHA-256 hashes", () => {
    expect(isLegacySha256Hash(sha256("x"))).toBe(true);
    expect(isLegacySha256Hash(sha256("x").toUpperCase())).toBe(true);
    expect(isLegacySha256Hash("$argon2id$v=19$m=19456,t=2,p=1$abc$def")).toBe(
      false,
    );
    expect(isLegacySha256Hash("abc")).toBe(false);
  });

  it("verifies legacy hashes and requests a rehash", async () => {
    await expect(verifyPassword(sha256("secret"), "secret")).resolves.toEqual({
      valid: true,
      needsRehash: true,
    });
    await expect(verifyPassword(sha256("secret"), "nope")).resolves.toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it("rejects malformed hashes", async () => {
    await expect(verifyPassword("not-a-hash", "x")).resolves.toEqual({
      valid: false,
      needsRehash: false,
    });
  });
});
