import { describe, expect, it } from "vitest";
import {
  controllers,
  createAuthMethodInput,
  createTemplateInput,
  createUserInput,
  createTemplateFieldInput,
  description,
  fieldValue,
  fieldValues,
  id,
  isProjectComplete,
  name,
  parseRouteId,
  password,
  port,
  reorderItems,
  signatureDataUrl,
  uidAttribute,
  updateInstanceInput,
  updateInstanceStateInput,
  userName,
  CANCEL_REASON_MAX,
  DESCRIPTION_MAX,
  FIELD_VALUE_MAX,
  SIGNATURE_MAX,
  TEXT_MAX,
} from "~/lib/validators";

const ok = (
  schema: { safeParse: (v: unknown) => { success: boolean } },
  v: unknown,
) => schema.safeParse(v).success;

describe("id", () => {
  it("accepts positive integers", () => {
    expect(ok(id, 1)).toBe(true);
    expect(ok(id, 2_147_483_647)).toBe(true);
  });
  it("rejects floats, zero, negatives and overflow", () => {
    for (const value of [0, -1, 1.5, NaN, Infinity, 2_147_483_648, "1"]) {
      expect(ok(id, value)).toBe(false);
    }
  });
});

describe("parseRouteId", () => {
  it("parses canonical positive integers", () => {
    expect(parseRouteId("1")).toBe(1);
    expect(parseRouteId("42")).toBe(42);
    expect(parseRouteId("2147483647")).toBe(2147483647);
  });
  it("returns null for anything else", () => {
    for (const value of [
      "",
      "0",
      "-1",
      "01",
      "1.5",
      "1e3",
      " 1",
      "abc",
      "NaN",
      "2147483648",
      "99999999999",
    ]) {
      expect(parseRouteId(value)).toBeNull();
    }
  });
});

describe("text fields", () => {
  it("trims and bounds names", () => {
    expect(name.parse("  Team  ")).toBe("Team");
    expect(ok(name, "   ")).toBe(false);
    expect(ok(name, "a".repeat(100))).toBe(true);
    expect(ok(name, "a".repeat(101))).toBe(false);
  });
  it("bounds descriptions", () => {
    expect(ok(description, "")).toBe(true);
    expect(ok(description, "a".repeat(DESCRIPTION_MAX))).toBe(true);
    expect(ok(description, "a".repeat(DESCRIPTION_MAX + 1))).toBe(false);
  });
  it("bounds field values", () => {
    expect(ok(fieldValue, "")).toBe(true);
    expect(ok(fieldValue, "a".repeat(FIELD_VALUE_MAX))).toBe(true);
    expect(ok(fieldValue, "a".repeat(FIELD_VALUE_MAX + 1))).toBe(false);
  });
  it("keeps TEXT column limits below the column size", () => {
    expect(DESCRIPTION_MAX).toBeLessThanOrEqual(TEXT_MAX);
    expect(FIELD_VALUE_MAX).toBeLessThanOrEqual(TEXT_MAX);
  });
  it("validates user names", () => {
    expect(ok(userName, "john.doe@corp")).toBe(true);
    expect(ok(userName, "ab")).toBe(false);
    expect(ok(userName, "john doe")).toBe(false);
    expect(ok(userName, "a".repeat(65))).toBe(false);
  });
  it("validates passwords", () => {
    expect(ok(password, "12345678")).toBe(true);
    expect(ok(password, "1234567")).toBe(false);
    expect(ok(password, "a".repeat(257))).toBe(false);
  });
});

describe("signatureDataUrl", () => {
  it("accepts PNG data URLs", () => {
    expect(ok(signatureDataUrl, "data:image/png;base64,iVBORw0KGgo=")).toBe(
      true,
    );
  });
  it("rejects other content and oversized payloads", () => {
    expect(ok(signatureDataUrl, "hello")).toBe(false);
    expect(ok(signatureDataUrl, "data:image/jpeg;base64,AAAA")).toBe(false);
    expect(ok(signatureDataUrl, "data:image/png;base64,<script>")).toBe(false);
    expect(
      ok(
        signatureDataUrl,
        "data:image/png;base64," + "A".repeat(SIGNATURE_MAX),
      ),
    ).toBe(false);
  });
});

describe("auth method fields", () => {
  it("validates controller lists", () => {
    expect(ok(controllers, "dc1.example.com")).toBe(true);
    expect(ok(controllers, "dc1.example.com:636, 10.0.0.2:389")).toBe(true);
    expect(ok(controllers, "[::1]:389")).toBe(true);
    expect(ok(controllers, "")).toBe(false);
    expect(ok(controllers, "dc1:70000")).toBe(false);
    expect(ok(controllers, "ldap://dc1")).toBe(false);
    expect(ok(controllers, "dc1)(uid=*")).toBe(false);
  });
  it("validates ports", () => {
    expect(ok(port, 389)).toBe(true);
    expect(ok(port, 0)).toBe(false);
    expect(ok(port, 65536)).toBe(false);
    expect(ok(port, 389.5)).toBe(false);
  });
  it("validates uid attributes", () => {
    expect(ok(uidAttribute, "sAMAccountName")).toBe(true);
    expect(ok(uidAttribute, "uid")).toBe(true);
    expect(ok(uidAttribute, "1uid")).toBe(false);
    expect(ok(uidAttribute, "uid)(|(x=*")).toBe(false);
  });

  const base = {
    description: "Corp LDAP",
    controllers: "",
    baseDN: "",
    usersDN: "",
    uidAttribute: "",
    accountSuffix: "",
    securityType: "TLS" as const,
    port: 0,
    userName: "",
    password: "",
  };

  it("allows empty LDAP fields for LOCAL methods", () => {
    expect(ok(createAuthMethodInput, { ...base, type: "LOCAL" })).toBe(true);
  });
  it("requires valid connection settings for LDAP/AD", () => {
    expect(ok(createAuthMethodInput, { ...base, type: "LDAP" })).toBe(false);
    expect(
      ok(createAuthMethodInput, {
        ...base,
        type: "LDAP",
        controllers: "ldap.example.com",
        port: 389,
        uidAttribute: "uid",
      }),
    ).toBe(true);
    expect(
      ok(createAuthMethodInput, {
        ...base,
        type: "AD",
        controllers: "dc1.example.com",
        port: 389,
      }),
    ).toBe(true);
  });
});

describe("entity inputs", () => {
  it("keeps the template create shape", () => {
    expect(
      createTemplateInput.parse({
        teamId: 1,
        name: " Onboarding ",
        description: null,
        signature: true,
      }),
    ).toEqual({
      teamId: 1,
      name: "Onboarding",
      description: null,
      signature: true,
    });
  });
  it("allows a null password for external users", () => {
    expect(
      ok(createUserInput, {
        userName: "jdoe",
        displayName: "",
        role: "USER",
        authMethod: 1,
        password: null,
      }),
    ).toBe(true);
  });
});

describe("reorderItems", () => {
  it("accepts unique ids", () => {
    expect(
      ok(reorderItems, [
        { id: 1, order: 1 },
        { id: 2, order: 2 },
      ]),
    ).toBe(true);
  });
  it("rejects duplicates and oversized lists", () => {
    expect(
      ok(reorderItems, [
        { id: 1, order: 1 },
        { id: 1, order: 2 },
      ]),
    ).toBe(false);
    const many = Array.from({ length: 501 }, (_, i) => ({
      id: i + 1,
      order: i,
    }));
    expect(ok(reorderItems, many)).toBe(false);
  });
});

describe("fields of a template", () => {
  const input = {
    templateId: 1,
    label: "Server",
    placeHolder: null,
    order: 0,
    fieldType: "SELECT" as const,
    options: ["srv-01", "srv-02"],
  };

  it("are required and start empty unless said otherwise", () => {
    expect(createTemplateFieldInput.parse(input)).toMatchObject({
      required: true,
      defaultValue: null,
    });
  });

  it("only accept a default value that suits the field", () => {
    const withDefault = (defaultValue: string, overrides: object = {}) =>
      createTemplateFieldInput.safeParse({
        ...input,
        ...overrides,
        defaultValue,
      });
    expect(withDefault("srv-02").success).toBe(true);
    expect(withDefault("srv-03").error?.issues[0]?.path).toEqual([
      "defaultValue",
    ]);
    const date = { fieldType: "DATE", options: null };
    expect(withDefault("2027-01-31", date).success).toBe(true);
    expect(withDefault("31.01.2027", date).success).toBe(false);
  });
});

describe("starting and closing a process", () => {
  it("takes one value per field", () => {
    const value = { fieldId: 1, value: "srv-01" };
    expect(ok(fieldValues, [value, { ...value, fieldId: 2 }])).toBe(true);
    expect(ok(fieldValues, [value, value])).toBe(false);
  });

  it("needs a reason to cancel, but not to complete or reopen", () => {
    for (const value of ["OPEN", "COMPLETED"]) {
      expect(ok(updateInstanceStateInput, { id: 1, value })).toBe(true);
    }
    const cancel = (reason?: string) =>
      ok(updateInstanceStateInput, { id: 1, value: "CANCELLED", reason });
    expect(cancel("Started twice")).toBe(true);
    expect(cancel()).toBe(false);
    expect(cancel("   ")).toBe(false);
    expect(cancel("x".repeat(CANCEL_REASON_MAX + 1))).toBe(false);
  });

  it("changes status and assignee together, with a reason to cancel", () => {
    const change = (input: object) =>
      ok(updateInstanceInput, { id: 1, ...input });
    expect(change({ status: "COMPLETED", assigneeId: 5 })).toBe(true);
    expect(change({ status: "OPEN", dueDate: null })).toBe(true);
    expect(change({ assigneeId: null })).toBe(true);
    expect(change({ status: "CANCELLED", reason: "Started twice" })).toBe(true);
    expect(change({ status: "CANCELLED", assigneeId: 5 })).toBe(false);
    expect(change({})).toBe(false);
  });
});

describe("completion rules", () => {
  it("requires all project tasks completed", () => {
    expect(isProjectComplete({ ProjectTask: [] })).toBe(true);
    expect(isProjectComplete({ ProjectTask: [{ status: "OPEN" }] })).toBe(
      false,
    );
  });
});
