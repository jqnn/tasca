import { describe, expect, it } from "vitest";
import { connectionErrorCode, databaseConfig } from "./database-adapter";

describe("databaseConfig", () => {
  it("reads the parts of the URL", () => {
    expect(
      databaseConfig("mysql://tas%40ca:p%2Fw%3A1@db.example:3307/my%20db"),
    ).toMatchObject({
      host: "db.example",
      port: 3307,
      user: "tas@ca",
      password: "p/w:1",
      database: "my db",
    });
  });

  it("uses the defaults of Prisma, without TLS", () => {
    const config = databaseConfig("mysql://u:p@[::1]/tasca");
    expect(config).toMatchObject({
      host: "::1",
      port: 3306,
      connectTimeout: 5000,
      acquireTimeout: 10000,
    });
    expect(config).not.toHaveProperty("ssl");
    expect(config).not.toHaveProperty("connectionLimit");
  });

  it("translates the parameters of Prisma", () => {
    expect(
      databaseConfig(
        "mysql://u:p@db/tasca?connection_limit=3&connect_timeout=7&pool_timeout=20&socket=/run/mysqld.sock",
      ),
    ).toMatchObject({
      connectionLimit: 3,
      connectTimeout: 7000,
      acquireTimeout: 20000,
      socketPath: "/run/mysqld.sock",
    });
  });

  it("lets the caller set the number of connections", () => {
    expect(
      databaseConfig("mysql://u:p@db/tasca?connection_limit=3", {
        connectionLimit: 1,
      }).connectionLimit,
    ).toBe(1);
  });

  it("checks the certificate only with sslaccept=strict", () => {
    const ssl = (query: string) =>
      databaseConfig(`mysql://u:p@db/tasca?${query}`).ssl;
    expect(ssl("sslaccept=strict")).toEqual({ rejectUnauthorized: true });
    expect(ssl("sslaccept=accept_invalid_certs")).toEqual({
      rejectUnauthorized: false,
    });
  });
});

describe("connectionErrorCode", () => {
  it.each([
    [1045, "P1000"],
    [1049, "P1003"],
    [1044, "P1010"],
    [45012, "P1001"],
  ])("maps %i to %s", (errno, code) => {
    expect(connectionErrorCode(Object.assign(new Error(), { errno }))).toBe(
      code,
    );
  });

  it("reports everything else as unreachable", () => {
    expect(connectionErrorCode(new Error("ECONNREFUSED"))).toBe("P1001");
  });
});
