import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ldap = vi.hoisted(() => {
  const instances: Array<{
    options: { url: string; timeout?: number; connectTimeout?: number };
    startTLS: ReturnType<typeof vi.fn>;
    bind: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
    unbind: ReturnType<typeof vi.fn>;
  }> = [];
  const behaviour = {
    bind: async (_dn: string, _password: string): Promise<void> => undefined,
    search: async (): Promise<{ searchEntries: { dn: string }[] }> => ({
      searchEntries: [{ dn: "uid=alice,ou=people,dc=example,dc=org" }],
    }),
  };
  return { instances, behaviour };
});

vi.mock("ldapts", () => ({
  Client: vi.fn().mockImplementation(function (
    this: unknown,
    options: { url: string },
  ) {
    const instance = {
      options,
      startTLS: vi.fn(async () => undefined),
      bind: vi.fn((dn: string, password: string) =>
        ldap.behaviour.bind(dn, password),
      ),
      search: vi.fn(() => ldap.behaviour.search()),
      unbind: vi.fn(async () => undefined),
    };
    ldap.instances.push(instance);
    return instance;
  }),
}));

import {
  authorizeDirectory,
  buildDirectoryEndpoints,
  buildUserFilter,
  emailOf,
  escapeLDAPSearchFilter,
  getUidAttribute,
  type DirectoryAuthMethod,
} from "~/server/auth/directory";

const baseMethod: DirectoryAuthMethod = {
  type: "LDAP",
  controllers: "ldap.example.org",
  baseDN: "dc=example,dc=org",
  securityType: "NONE",
  port: 389,
  userName: "cn=service",
  password: "service-secret",
  uidAttribute: "uid",
  accountSuffix: null,
};

beforeEach(() => {
  ldap.instances.length = 0;
  ldap.behaviour.bind = async () => undefined;
  ldap.behaviour.search = async () => ({
    searchEntries: [{ dn: "uid=alice,ou=people,dc=example,dc=org" }],
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("buildDirectoryEndpoints", () => {
  it("uses ldap:// and the configured port", () => {
    expect(buildDirectoryEndpoints({ ...baseMethod, port: 10389 })).toEqual([
      {
        url: "ldap://ldap.example.org:10389",
        host: "ldap.example.org",
        startTLS: false,
      },
    ]);
  });

  it("uses ldaps:// and 636 for SSL when port is the schema default", () => {
    expect(
      buildDirectoryEndpoints({
        ...baseMethod,
        securityType: "SSL",
        port: 389,
      }),
    ).toEqual([
      {
        url: "ldaps://ldap.example.org:636",
        host: "ldap.example.org",
        startTLS: false,
      },
    ]);
    expect(
      buildDirectoryEndpoints({
        ...baseMethod,
        securityType: "SSL",
        port: 3269,
      })[0]?.url,
    ).toBe("ldaps://ldap.example.org:3269");
  });

  it("uses ldap:// with StartTLS for TLS", () => {
    expect(
      buildDirectoryEndpoints({ ...baseMethod, securityType: "TLS" }),
    ).toEqual([
      {
        url: "ldap://ldap.example.org:389",
        host: "ldap.example.org",
        startTLS: true,
      },
    ]);
  });

  it("prefers a port given in controllers and splits multiple controllers", () => {
    expect(
      buildDirectoryEndpoints({
        ...baseMethod,
        controllers:
          "dc1.example.org:3268, ldap://dc2.example.org ;[2001:db8::1]:1389",
      }).map((endpoint) => endpoint.url),
    ).toEqual([
      "ldap://dc1.example.org:3268",
      "ldap://dc2.example.org:389",
      "ldap://[2001:db8::1]:1389",
    ]);
  });

  it("falls back to protocol default ports when port is null", () => {
    expect(buildDirectoryEndpoints({ ...baseMethod, port: null })[0]?.url).toBe(
      "ldap://ldap.example.org:389",
    );
  });

  it("returns nothing without controllers", () => {
    expect(
      buildDirectoryEndpoints({ ...baseMethod, controllers: null }),
    ).toEqual([]);
  });
});

describe("filter construction", () => {
  it("escapes special characters in the user name", () => {
    expect(escapeLDAPSearchFilter("a*b(c)\\d\0")).toBe(
      "a\\2ab\\28c\\29\\5cd\\00",
    );
    expect(buildUserFilter("uid", "*)(uid=*")).toBe(
      "(uid=\\2a\\29\\28uid=\\2a)",
    );
  });

  it("validates the uid attribute", () => {
    expect(getUidAttribute({ type: "LDAP", uidAttribute: "mail" })).toBe(
      "mail",
    );
    expect(getUidAttribute({ type: "LDAP", uidAttribute: null })).toBe("uid");
    expect(
      getUidAttribute({ type: "LDAP", uidAttribute: "uid)(x=*" }),
    ).toBeNull();
    expect(getUidAttribute({ type: "LDAP", uidAttribute: "1uid" })).toBeNull();
    expect(getUidAttribute({ type: "AD", uidAttribute: "uid)(x=*" })).toBe(
      "sAMAccountName",
    );
    expect(() => buildUserFilter("uid)(x=*", "alice")).toThrow();
  });
});

describe("authorizeDirectory", () => {
  it("binds the service account, searches and binds as the user", async () => {
    await expect(
      authorizeDirectory(
        { ...baseMethod, accountSuffix: ",dc=example,dc=org" },
        "alice",
        "pw",
      ),
    ).resolves.toBe(true);

    const client = ldap.instances[0]!;
    expect(client.options.url).toBe("ldap://ldap.example.org:389");
    expect(client.options.timeout).toBeGreaterThan(0);
    expect(client.options.connectTimeout).toBeGreaterThan(0);
    expect(client.startTLS).not.toHaveBeenCalled();
    expect(client.bind).toHaveBeenNthCalledWith(
      1,
      "cn=service,dc=example,dc=org",
      "service-secret",
    );
    expect(client.search).toHaveBeenCalledWith(
      "dc=example,dc=org",
      expect.objectContaining({ filter: "(uid=alice)", scope: "sub" }),
    );
    expect(client.bind).toHaveBeenNthCalledWith(
      2,
      "uid=alice,ou=people,dc=example,dc=org",
      "pw",
    );
    expect(client.unbind).toHaveBeenCalled();
  });

  it("uses StartTLS before binding when securityType is TLS", async () => {
    await authorizeDirectory(
      { ...baseMethod, securityType: "TLS" },
      "alice",
      "pw",
    );
    const client = ldap.instances[0]!;
    expect(client.startTLS).toHaveBeenCalledWith(
      expect.objectContaining({ servername: "ldap.example.org" }),
    );
    expect(client.startTLS.mock.invocationCallOrder[0]).toBeLessThan(
      client.bind.mock.invocationCallOrder[0]!,
    );
  });

  it("uses sAMAccountName for AD", async () => {
    await authorizeDirectory({ ...baseMethod, type: "AD" }, "alice", "pw");
    expect(ldap.instances[0]!.search).toHaveBeenCalledWith(
      "dc=example,dc=org",
      expect.objectContaining({ filter: "(sAMAccountName=alice)" }),
    );
  });

  it("rejects empty passwords without contacting the server", async () => {
    await expect(authorizeDirectory(baseMethod, "alice", "")).resolves.toBe(
      false,
    );
    expect(ldap.instances).toHaveLength(0);
  });

  it("rejects an invalid uid attribute without contacting the server", async () => {
    await expect(
      authorizeDirectory(
        { ...baseMethod, uidAttribute: "uid)(|(x=*" },
        "alice",
        "pw",
      ),
    ).resolves.toBe(false);
    expect(ldap.instances).toHaveLength(0);
  });

  it("fails when the user bind fails", async () => {
    ldap.behaviour.bind = async (dn) => {
      if (dn.startsWith("uid=")) throw new Error("invalid credentials");
    };
    await expect(
      authorizeDirectory(baseMethod, "alice", "wrong"),
    ).resolves.toBe(false);
  });

  it("fails when the search is ambiguous", async () => {
    ldap.behaviour.search = async () => ({
      searchEntries: [{ dn: "uid=a,dc=x" }, { dn: "uid=b,dc=x" }],
    });
    await expect(authorizeDirectory(baseMethod, "alice", "pw")).resolves.toBe(
      false,
    );
  });

  it("tries the next controller when the first is unreachable", async () => {
    let calls = 0;
    ldap.behaviour.bind = async () => {
      calls += 1;
      if (calls === 1) throw new Error("ECONNREFUSED");
    };
    await expect(
      authorizeDirectory(
        { ...baseMethod, controllers: "dc1.example.org,dc2.example.org" },
        "alice",
        "pw",
      ),
    ).resolves.toBe(true);
    expect(ldap.instances.map((client) => client.options.url)).toEqual([
      "ldap://dc1.example.org:389",
      "ldap://dc2.example.org:389",
    ]);
  });
});

describe("emailOf", () => {
  it("reads the mail attribute in lower case", () => {
    expect(emailOf({ mail: " Alice.Liddell@Corp.Example " })).toBe(
      "alice.liddell@corp.example",
    );
    expect(
      emailOf({ mail: ["first@corp.example", "second@corp.example"] }),
    ).toBe("first@corp.example");
    expect(emailOf({ mail: Buffer.from("buf@corp.example") })).toBe(
      "buf@corp.example",
    );
  });

  it("returns null for a missing or invalid address", () => {
    expect(emailOf({})).toBeNull();
    expect(emailOf({ mail: "" })).toBeNull();
    expect(emailOf({ mail: "not an address" })).toBeNull();
  });
});
