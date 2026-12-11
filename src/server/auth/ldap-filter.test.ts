import { describe, expect, it } from "vitest";

import { escapeLDAPSearchFilter } from "~/server/auth/directory";

describe("escapeLDAPSearchFilter", () => {
  it("leaves safe values untouched", () => {
    expect(escapeLDAPSearchFilter("john.doe")).toBe("john.doe");
  });

  it("escapes LDAP filter metacharacters (RFC 4515)", () => {
    expect(escapeLDAPSearchFilter("*")).toBe("\\2a");
    expect(escapeLDAPSearchFilter("(")).toBe("\\28");
    expect(escapeLDAPSearchFilter(")")).toBe("\\29");
    expect(escapeLDAPSearchFilter("\\")).toBe("\\5c");
    expect(escapeLDAPSearchFilter("\0")).toBe("\\00");
  });

  it("escapes backslashes first so escapes are not double-encoded", () => {
    expect(escapeLDAPSearchFilter("a\\*")).toBe("a\\5c\\2a");
  });

  it("neutralises filter injection attempts", () => {
    expect(escapeLDAPSearchFilter("*)(uid=*))(|(uid=*")).toBe(
      "\\2a\\29\\28uid=\\2a\\29\\29\\28|\\28uid=\\2a",
    );
  });
});
