import { TRPCError } from "@trpc/server";
import type { Role, TeamRole } from "@prisma/client";
import type { Session } from "~/server/auth/session";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

import { createCaller } from "~/server/api/root";
import { publicUserSelect } from "~/server/api/trpc";

/**
 * Authorization matrix for the tRPC API. The database is an in-memory mock that only knows
 * users (id → global role), team memberships and which team each resource belongs to.
 */

type MockState = {
  users: Record<number, Role>;
  inactive: Set<number>;
  members: Record<string, TeamRole>; // `${userId}:${teamId}`
  resourceTeams: Record<string, Record<number, number>>; // model → id → teamId
  invites: Record<number, { userId: number; teamId: number }>;
  settings: { key: string; value: unknown }[];
};

const TEAM_A = 1;
const TEAM_B = 2;

// users
const ADMIN = 1;
const OPERATOR = 2;
const OWNER_A = 3; // OWNER of team A
const MEMBER_A = 4; // MEMBER of team A
const OUTSIDER = 5; // plain USER, member of team B only
const TEAM_ADMIN_A = 6; // ADMINISTRATOR of team A

function createState(): MockState {
  return {
    users: {
      [ADMIN]: "ADMINISTRATOR",
      [OPERATOR]: "OPERATOR",
      [OWNER_A]: "OPERATOR",
      [MEMBER_A]: "USER",
      [OUTSIDER]: "USER",
      [TEAM_ADMIN_A]: "USER",
    },
    inactive: new Set(),
    members: {
      [`${OWNER_A}:${TEAM_A}`]: "OWNER",
      [`${MEMBER_A}:${TEAM_A}`]: "MEMBER",
      [`${TEAM_ADMIN_A}:${TEAM_A}`]: "ADMINISTRATOR",
      [`${OUTSIDER}:${TEAM_B}`]: "OWNER",
    },
    resourceTeams: {
      instanceTemplate: { 10: TEAM_A, 20: TEAM_B },
      template: { 11: TEAM_A, 21: TEAM_B },
      project: { 12: TEAM_A, 22: TEAM_B },
    },
    invites: {
      30: { userId: MEMBER_A, teamId: TEAM_B },
      31: { userId: OUTSIDER, teamId: TEAM_A },
    },
    settings: [],
  };
}

type FindArgs = { where: Record<string, unknown>; select?: unknown };

function createMockDb(state: MockState) {
  const byId =
    (model: string) =>
    async ({ where }: FindArgs) => {
      const teamId = state.resourceTeams[model]?.[where.id as number];
      // templates are active, so processes can be started from them
      return teamId === undefined
        ? null
        : { id: where.id, teamId, active: true };
    };

  // child resources resolve their team through the parent relation
  const nested =
    (
      relation: string,
      parentModel: string,
      parentIds: Record<number, number>,
    ) =>
    async ({ where }: FindArgs) => {
      const parentId = parentIds[where.id as number];
      if (parentId === undefined) return null;
      const teamId = state.resourceTeams[parentModel]?.[parentId];
      return teamId === undefined
        ? null
        : { [relation]: { teamId, status: "OPEN" } };
    };

  const client = {
    user: {
      findUnique: vi.fn(async ({ where }: FindArgs) => {
        const id = where.id as number;
        if (where.active === true && state.inactive.has(id)) return null;
        const role = state.users[id];
        return role ? { id, role } : null;
      }),
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 99 })),
      update: vi.fn(async () => ({ id: 1 })),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    authMethod: {
      findMany: vi.fn(async () => []),
    },
    setting: {
      findMany: vi.fn(async () => state.settings),
    },
    teamMember: {
      count: vi.fn(async () => 2),
      groupBy: vi.fn(async () => []),
      findUnique: vi.fn(async ({ where }: FindArgs) => {
        const key = where.userId_teamId as { userId: number; teamId: number };
        const role = state.members[`${key.userId}:${key.teamId}`];
        return role ? { role } : null;
      }),
      findMany: vi.fn(async () => []),
      create: vi.fn(async () => ({})),
      upsert: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    team: {
      findUnique: vi.fn(async ({ where }: FindArgs) => ({
        id: where.id,
        TeamMember: [],
      })),
      create: vi.fn(async ({ data }: { data: { createdById: number } }) => ({
        id: 50,
        ...data,
      })),
      delete: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    teamInvite: {
      findUnique: vi.fn(async ({ where }: FindArgs) => {
        const invite = state.invites[where.id as number];
        return invite ? { id: where.id, ...invite } : null;
      }),
      findMany: vi.fn(async () => []),
      create: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    instanceTemplate: {
      findUnique: vi.fn(async (args: FindArgs) => {
        const process = await byId("instanceTemplate")(args);
        return process ? { ...process, status: "OPEN" } : null;
      }),
      findMany: vi.fn(async () => []),
      groupBy: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
    processEvent: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
      create: vi.fn(async () => ({})),
    },
    instanceField: {
      // field 100 → instance 10 (team A), field 200 → instance 20 (team B)
      findUnique: vi.fn(
        nested("instance", "instanceTemplate", { 100: 10, 200: 20 }),
      ),
      update: vi.fn(async () => ({})),
    },
    instanceTask: {
      findUnique: vi.fn(
        nested("instance", "instanceTemplate", { 101: 10, 201: 20 }),
      ),
      update: vi.fn(async () => ({})),
    },
    signature: {
      findUnique: vi.fn(
        nested("instance", "instanceTemplate", { 102: 10, 202: 20 }),
      ),
      update: vi.fn(async () => ({})),
    },
    template: {
      findUnique: vi.fn(byId("template")),
      findMany: vi.fn(async () => []),
      create: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
    templateField: {
      findUnique: vi.fn(nested("template", "template", { 110: 11, 210: 21 })),
      count: vi.fn(async () => 0),
      update: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
    templateTask: {
      findUnique: vi.fn(nested("template", "template", { 111: 11, 211: 21 })),
      delete: vi.fn(async () => ({})),
    },
    project: {
      // an open project with one open and one done status
      findUnique: vi.fn(async (args: FindArgs) => {
        const project = await byId("project")(args);
        return project
          ? {
              ...project,
              status: "OPEN",
              ProjectStatus: [
                { id: 1, name: "Open", color: "gray", order: 0, done: false },
                { id: 2, name: "Done", color: "green", order: 1, done: true },
              ],
            }
          : null;
      }),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
    projectTask: {
      // task 120 → project 12 (team A), task 220 → project 22 (team B)
      findUnique: vi.fn(async (args: FindArgs) => {
        const projectIds: Record<number, number> = { 120: 12, 220: 22 };
        const task = await nested("project", "project", projectIds)(args);
        return task
          ? {
              ...task,
              id: args.where.id,
              projectId: projectIds[args.where.id as number],
            }
          : null;
      }),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
    processSchedule: {
      // schedule 140 → template 11 (team A), schedule 240 → template 21 (team B)
      findUnique: vi.fn(nested("template", "template", { 140: 11, 240: 21 })),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      create: vi.fn(async () => ({ id: 141, template: { name: "t" } })),
      delete: vi.fn(async () => ({ id: 140, template: { name: "t" } })),
    },
    webhook: {
      // webhook 150 belongs to team A, webhook 250 to team B
      findUnique: vi.fn(async ({ where }: FindArgs) => {
        const teamId = ({ 150: TEAM_A, 250: TEAM_B } as Record<number, number>)[
          where.id as number
        ];
        return teamId === undefined ? null : { id: where.id, teamId };
      }),
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
      create: vi.fn(async () => ({ id: 151 })),
      update: vi.fn(async () => ({ id: 150 })),
      delete: vi.fn(async () => ({ id: 150 })),
    },
    projectStatus: {
      // status 130 → project 12 (team A), status 230 → project 22 (team B)
      findUnique: vi.fn(nested("project", "project", { 130: 12, 230: 22 })),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
      delete: vi.fn(async () => ({})),
    },
  };

  // interactive transactions run against the same mock client
  return Object.assign(client, {
    $transaction: vi.fn(async (arg: unknown) =>
      typeof arg === "function"
        ? (arg as (tx: typeof client) => Promise<unknown>)(client)
        : Promise.all(arg as Promise<unknown>[]),
    ),
  });
}

const PNG = "data:image/png;base64,iVBORw0KGgo=";

let state: MockState;
let db: ReturnType<typeof createMockDb>;

beforeEach(() => {
  state = createState();
  db = createMockDb(state);
});

function sessionFor(userId: number): Session {
  return {
    user: {
      id: String(userId),
      userName: `user${userId}`,
      displayName: null,
      email: null,
      image: null,
    },
    expires: new Date(Date.now() + 60_000).toISOString(),
  };
}

function callerFor(userId: number | null) {
  return createCaller({
    db: db as never,
    session: userId === null ? null : sessionFor(userId),
    headers: new Headers(),
  });
}

async function expectCode(promise: Promise<unknown>, code: TRPCError["code"]) {
  const error: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe(code);
}

describe("authentication", () => {
  it("rejects anonymous callers with UNAUTHORIZED", async () => {
    const anon = callerFor(null);
    await expectCode(anon.user.findAll(), "UNAUTHORIZED");
    await expectCode(anon.user.getRole(), "UNAUTHORIZED");
    await expectCode(
      anon.user.create({
        userName: "evil",
        displayName: "evil",
        role: "ADMINISTRATOR",
        authMethod: 1,
        password: "x",
      }),
      "UNAUTHORIZED",
    );
    await expectCode(
      anon.user.updateRole({ id: 1, role: "ADMINISTRATOR" }),
      "UNAUTHORIZED",
    );
    await expectCode(anon.team.delete({ id: TEAM_A }), "UNAUTHORIZED");
    await expectCode(anon.instance.find({ id: 10 }), "UNAUTHORIZED");
    await expectCode(anon.authMethod.findAll(), "UNAUTHORIZED");
    await expectCode(anon.teamInvites.findUsers(), "UNAUTHORIZED");
    expect(db.user.create).not.toHaveBeenCalled();
    expect(db.team.delete).not.toHaveBeenCalled();
  });

  it("rejects a valid JWT whose user no longer exists", async () => {
    await expectCode(callerFor(999).user.getRole(), "UNAUTHORIZED");
  });

  it("rejects the session of a deactivated user", async () => {
    state.inactive.add(ADMIN);
    await expectCode(callerFor(ADMIN).user.getRole(), "UNAUTHORIZED");
    await expectCode(callerFor(ADMIN).user.findAll(), "UNAUTHORIZED");
  });

  it("returns the role from the database, not from the token", async () => {
    await expect(callerFor(ADMIN).user.getRole()).resolves.toBe(
      "ADMINISTRATOR",
    );
    state.users[ADMIN] = "USER"; // demoted while the JWT is still valid
    await expect(callerFor(ADMIN).user.getRole()).resolves.toBe("USER");
    await expectCode(callerFor(ADMIN).authMethod.findAll(), "FORBIDDEN");
  });
});

describe("global admin procedures", () => {
  it("forbids plain users", async () => {
    const user = callerFor(MEMBER_A);
    await expectCode(
      user.user.updateRole({ id: MEMBER_A, role: "ADMINISTRATOR" }),
      "FORBIDDEN",
    );
    await expectCode(
      user.user.setActive({ id: ADMIN, active: false }),
      "FORBIDDEN",
    );
    await expectCode(user.user.exists({ userName: "admin" }), "FORBIDDEN");
    await expectCode(
      user.user.resetPassword({ id: ADMIN, password: "correct horse" }),
      "FORBIDDEN",
    );
    await expectCode(user.authMethod.findAll(), "FORBIDDEN");
    await expectCode(user.authMethod.delete({ id: 1 }), "FORBIDDEN");
    // the full user directory is admin-only; owners use user.search
    await expectCode(user.user.findAll(), "FORBIDDEN");
    await expectCode(user.settings.get(), "FORBIDDEN");
    await expectCode(user.settings.status(), "FORBIDDEN");
    await expectCode(user.settings.syncDirectories(), "FORBIDDEN");
    await expectCode(user.settings.pruneAuditLog(), "FORBIDDEN");
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("forbids operators", async () => {
    await expectCode(
      callerFor(OPERATOR).user.updateRole({ id: 1, role: "USER" }),
      "FORBIDDEN",
    );
    await expectCode(callerFor(OPERATOR).settings.get(), "FORBIDDEN");
  });

  it("allows administrators", async () => {
    await callerFor(ADMIN).user.updateRole({ id: MEMBER_A, role: "OPERATOR" });
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: MEMBER_A },
      data: { role: "OPERATOR" },
    });
    await expect(callerFor(ADMIN).authMethod.findAll()).resolves.toEqual([]);
  });
});

describe("secrets", () => {
  it("user.findAll only selects non-secret fields", async () => {
    await callerFor(ADMIN).user.findAll();
    const [args] = db.user.findMany.mock.calls[0] as unknown as [
      { select: Record<string, boolean> },
    ];
    expect(args.select).toBeDefined();
    expect(args.select).not.toHaveProperty("password");
  });

  it("user.find only selects public fields", async () => {
    await callerFor(MEMBER_A).user.find({ id: OWNER_A });
    expect(db.user.findUnique).toHaveBeenLastCalledWith({
      where: { id: OWNER_A },
      select: publicUserSelect,
    });
    expect(publicUserSelect).not.toHaveProperty("password");
  });

  it("team.find and team.findAll do not include the full owner row", async () => {
    const include = {
      TeamMember: {
        where: { role: "OWNER" },
        select: { user: { select: { ...publicUserSelect, active: true } } },
      },
    };
    await callerFor(MEMBER_A).team.find({ id: TEAM_A });
    expect(db.team.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining(include) as unknown,
      }),
    );

    await callerFor(MEMBER_A).team.findAll();
    expect(db.teamMember.findMany).toHaveBeenCalledWith({
      where: { userId: MEMBER_A },
      include: { team: { include } },
    });
  });

  it("instance.findAll does not include the full creator row", async () => {
    await callerFor(MEMBER_A).instance.findAll({ teamId: TEAM_A });
    expect(db.instanceTemplate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          createdBy: { select: publicUserSelect },
        }) as unknown,
      }),
    );
  });
});

describe("team-scoped resources", () => {
  it("forbids non-members from reading another team's instance", async () => {
    await expectCode(
      callerFor(OUTSIDER).instance.find({ id: 10 }),
      "FORBIDDEN",
    );
    for (const read of [
      callerFor(OUTSIDER).instance.history({ id: 10 }),
      callerFor(OUTSIDER).instance.findAll({ teamId: TEAM_A }),
      callerFor(OUTSIDER).instance.filters({ teamId: TEAM_A }),
      callerFor(OUTSIDER).instance.export({ teamId: TEAM_A }),
    ]) {
      await expectCode(read, "FORBIDDEN");
    }
    expect(db.processEvent.findMany).not.toHaveBeenCalled();
    expect(db.instanceTemplate.findMany).not.toHaveBeenCalled();
    await expectCode(
      callerFor(OUTSIDER).team.find({ id: TEAM_A }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(OUTSIDER).team.overview({ id: TEAM_A }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(OUTSIDER).teamProjects.find({ id: 12 }),
      "FORBIDDEN",
    );
  });

  it("returns NOT_FOUND for unknown resources", async () => {
    await expectCode(
      callerFor(MEMBER_A).instance.find({ id: 404 }),
      "NOT_FOUND",
    );
  });

  it("allows members on their own team", async () => {
    await expect(
      callerFor(MEMBER_A).instance.find({ id: 10 }),
    ).resolves.toBeTruthy();
    await callerFor(MEMBER_A).instance.updateValue({ id: 100, value: "x" });
    expect(db.instanceField.update).toHaveBeenCalledTimes(1);
    await callerFor(MEMBER_A).instance.updateState({ id: 101, value: true });
    expect(db.instanceTask.update).toHaveBeenCalledTimes(1);
  });

  it("forbids mutating another team's instance items", async () => {
    const member = callerFor(MEMBER_A);
    await expectCode(
      member.instance.updateValue({ id: 200, value: "x" }),
      "FORBIDDEN",
    );
    await expectCode(
      member.instance.updateState({ id: 201, value: true }),
      "FORBIDDEN",
    );
    await expectCode(
      member.instance.updateStepDetails({ id: 201, assigneeId: MEMBER_A }),
      "FORBIDDEN",
    );
    await expectCode(
      member.instance.updateSignature({
        id: 202,
        value: PNG,
        signerName: "Mallory",
      }),
      "FORBIDDEN",
    );
    await expectCode(
      member.instance.updateInstanceState({ id: 20, value: "COMPLETED" }),
      "FORBIDDEN",
    );
    await expectCode(
      member.instance.updateInstanceState({
        id: 20,
        value: "CANCELLED",
        reason: "x",
      }),
      "FORBIDDEN",
    );
    await expectCode(
      member.teamProjects.updateState({ id: 220, value: true }),
      "FORBIDDEN",
    );
    expect(db.instanceField.update).not.toHaveBeenCalled();
    expect(db.instanceTask.update).not.toHaveBeenCalled();
    expect(db.signature.update).not.toHaveBeenCalled();
    expect(db.instanceTemplate.update).not.toHaveBeenCalled();
    expect(db.projectTask.update).not.toHaveBeenCalled();
  });

  it("forbids starting a process from another team's template", async () => {
    await expectCode(
      callerFor(MEMBER_A).instance.create({ teamId: TEAM_A, templateId: 21 }),
      "FORBIDDEN",
    );
  });

  it("only lets team members become task editors", async () => {
    await expectCode(
      callerFor(MEMBER_A).teamProjects.updateTask({
        id: 120,
        editorId: OUTSIDER,
      }),
      "BAD_REQUEST",
    );
    await expectCode(
      callerFor(MEMBER_A).teamProjects.createTask({
        projectId: 12,
        task: "t",
        editorId: OUTSIDER,
      }),
      "BAD_REQUEST",
    );
    await callerFor(MEMBER_A).teamProjects.updateTask({
      id: 120,
      editorId: OWNER_A,
    });
    expect(db.projectTask.update).toHaveBeenCalledTimes(1);
  });

  it("forbids changing another team's project tasks and statuses", async () => {
    const member = callerFor(MEMBER_A);
    await expectCode(
      member.teamProjects.createTask({ projectId: 22, task: "t" }),
      "FORBIDDEN",
    );
    await expectCode(
      member.teamProjects.updateTask({ id: 220, task: "t" }),
      "FORBIDDEN",
    );
    await expectCode(member.teamProjects.deleteTask({ id: 220 }), "FORBIDDEN");
    await expectCode(
      member.teamProjects.createStatus({
        projectId: 22,
        name: "x",
        color: "red",
        done: false,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      member.teamProjects.updateStatus({ id: 230, name: "x" }),
      "FORBIDDEN",
    );
    await expectCode(
      member.teamProjects.deleteStatus({ id: 230 }),
      "FORBIDDEN",
    );
    await expectCode(
      member.teamProjects.reorderStatuses({
        projectId: 22,
        items: [{ id: 230, order: 0 }],
      }),
      "FORBIDDEN",
    );
    expect(db.projectTask.create).not.toHaveBeenCalled();
    expect(db.projectTask.update).not.toHaveBeenCalled();
    expect(db.projectTask.delete).not.toHaveBeenCalled();
    expect(db.projectStatus.create).not.toHaveBeenCalled();
    expect(db.projectStatus.update).not.toHaveBeenCalled();
    expect(db.projectStatus.delete).not.toHaveBeenCalled();
  });

  it("only accepts statuses of the task's own project", async () => {
    await expectCode(
      callerFor(MEMBER_A).teamProjects.updateTask({ id: 120, statusId: 999 }),
      "BAD_REQUEST",
    );
    expect(db.projectTask.update).not.toHaveBeenCalled();
  });
});

describe("templates (team ADMINISTRATOR+)", () => {
  it("forbids plain members", async () => {
    await expectCode(
      callerFor(MEMBER_A).template.create({
        teamId: TEAM_A,
        name: "t",
        description: null,
        signature: false,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).templateField.delete({ id: 110 }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).templateTask.delete({ id: 111 }),
      "FORBIDDEN",
    );
  });

  it("allows team administrators and uses the caller as creator", async () => {
    await callerFor(TEAM_ADMIN_A).template.create({
      teamId: TEAM_A,
      name: "t",
      description: null,
      signature: false,
    });
    expect(db.template.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        teamId: TEAM_A,
        createdById: TEAM_ADMIN_A,
      }) as unknown,
    });
  });

  it("only exports, copies and imports with administrator rights", async () => {
    await expectCode(
      callerFor(MEMBER_A).template.export({ id: 11 }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).template.import({
        teamId: TEAM_A,
        data: {
          format: "tasca.template",
          version: 1,
          template: { name: "t" },
        },
      }),
      "FORBIDDEN",
    );
    // the template's team administrator, but no member of the target team
    await expectCode(
      callerFor(OWNER_A).template.copy({ id: 11, teamId: TEAM_B, name: "t" }),
      "FORBIDDEN",
    );
    // the target team's owner, but no member of the template's team
    await expectCode(
      callerFor(OUTSIDER).template.copy({ id: 11, teamId: TEAM_B, name: "t" }),
      "FORBIDDEN",
    );
    expect(db.template.create).not.toHaveBeenCalled();
  });

  it("rejects reordering fields of another template", async () => {
    db.templateField.count.mockResolvedValueOnce(1);
    await expectCode(
      callerFor(OWNER_A).templateField.updateOrder({
        templateId: 11,
        fields: [
          { id: 110, order: 1 },
          { id: 210, order: 2 },
        ],
      }),
      "BAD_REQUEST",
    );
    expect(db.templateField.update).not.toHaveBeenCalled();
  });
});

describe("webhooks (team ADMINISTRATOR+)", () => {
  const input = {
    url: "https://hooks.test/x",
    events: ["process.completed" as const],
  };

  it("forbids plain members and outsiders", async () => {
    await expectCode(
      callerFor(MEMBER_A).webhook.findAll({ id: TEAM_A }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).webhook.create({ teamId: TEAM_A, ...input }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(OUTSIDER).webhook.update({ id: 150, active: true, ...input }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(OUTSIDER).webhook.delete({ id: 150 }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).webhook.test({ id: 150 }),
      "FORBIDDEN",
    );
    expect(db.webhook.create).not.toHaveBeenCalled();
    expect(db.webhook.update).not.toHaveBeenCalled();
    expect(db.webhook.delete).not.toHaveBeenCalled();
  });

  it("allows team administrators", async () => {
    await callerFor(TEAM_ADMIN_A).webhook.create({ teamId: TEAM_A, ...input });
    expect(db.webhook.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          teamId: TEAM_A,
          createdById: TEAM_ADMIN_A,
        }) as unknown,
      }),
    );
  });

  it("only accepts http(s) URLs", async () => {
    await expectCode(
      callerFor(TEAM_ADMIN_A).webhook.create({
        teamId: TEAM_A,
        url: "file:///etc/passwd",
        events: ["process.created"],
      }),
      "BAD_REQUEST",
    );
  });
});

describe("recurring processes (team ADMINISTRATOR+)", () => {
  const monthly = {
    frequency: "MONTHLY" as const,
    interval: 1,
    dayOfMonth: 1,
    startDate: "2027-01-01",
  };

  it("forbids plain members", async () => {
    await expectCode(
      callerFor(MEMBER_A).processSchedule.findByTemplate({ templateId: 11 }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).processSchedule.create({
        ...monthly,
        templateId: 11,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).processSchedule.delete({ id: 140 }),
      "FORBIDDEN",
    );
    expect(db.processSchedule.create).not.toHaveBeenCalled();
    expect(db.processSchedule.delete).not.toHaveBeenCalled();
  });

  it("forbids administrators of other teams", async () => {
    await expectCode(
      callerFor(OUTSIDER).processSchedule.create({
        ...monthly,
        templateId: 11,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(OUTSIDER).processSchedule.delete({ id: 140 }),
      "FORBIDDEN",
    );
  });

  it("allows team administrators and uses the caller as creator", async () => {
    await callerFor(TEAM_ADMIN_A).processSchedule.create({
      ...monthly,
      templateId: 11,
    });
    expect(db.processSchedule.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          templateId: 11,
          createdById: TEAM_ADMIN_A,
        }) as unknown,
      }),
    );

    await callerFor(TEAM_ADMIN_A).processSchedule.delete({ id: 140 });
    expect(db.processSchedule.delete).toHaveBeenCalled();
  });
});

describe("teams", () => {
  it("forbids plain users from creating teams", async () => {
    await expectCode(
      callerFor(MEMBER_A).team.create({ name: "t", description: null }),
      "FORBIDDEN",
    );
  });

  it("follows the teamCreationRole setting", async () => {
    state.settings = [{ key: "teamCreationRole", value: "USER" }];
    await callerFor(MEMBER_A).team.create({ name: "t", description: null });
    await expect(callerFor(MEMBER_A).team.canCreate()).resolves.toBe(true);

    state.settings = [{ key: "teamCreationRole", value: "ADMINISTRATOR" }];
    await expectCode(
      callerFor(OPERATOR).team.create({ name: "t", description: null }),
      "FORBIDDEN",
    );
    await expect(callerFor(OPERATOR).team.canCreate()).resolves.toBe(false);
  });

  it("uses the caller as team creator", async () => {
    await callerFor(OPERATOR).team.create({ name: "t", description: null });
    expect(db.team.create).toHaveBeenCalledWith({
      data: { name: "t", description: null, createdById: OPERATOR },
    });
    expect(db.teamMember.create).toHaveBeenCalledWith({
      data: { userId: OPERATOR, teamId: 50, role: "OWNER" },
    });
  });

  it("only lets the owner delete a team", async () => {
    await expectCode(
      callerFor(TEAM_ADMIN_A).team.delete({ id: TEAM_A }),
      "FORBIDDEN",
    );
    await callerFor(OWNER_A).team.delete({ id: TEAM_A });
    expect(db.team.delete).toHaveBeenCalledTimes(1);
  });
});

describe("team members", () => {
  it("rejects promoting someone to OWNER", async () => {
    await expectCode(
      callerFor(OWNER_A).teamMember.updateRole({
        userId: MEMBER_A,
        teamId: TEAM_A,
        role: "OWNER",
      }),
      "FORBIDDEN",
    );
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
  });

  it("rejects changing the owner's role", async () => {
    await expectCode(
      callerFor(OWNER_A).teamMember.updateRole({
        userId: OWNER_A,
        teamId: TEAM_A,
        role: "MEMBER",
      }),
      "FORBIDDEN",
    );
  });

  it("rejects role updates by non-owners", async () => {
    await expectCode(
      callerFor(TEAM_ADMIN_A).teamMember.updateRole({
        userId: MEMBER_A,
        teamId: TEAM_A,
        role: "ADMINISTRATOR",
      }),
      "FORBIDDEN",
    );
  });

  it("lets the owner change a member's role", async () => {
    await callerFor(OWNER_A).teamMember.updateRole({
      userId: MEMBER_A,
      teamId: TEAM_A,
      role: "ADMINISTRATOR",
    });
    expect(db.teamMember.updateMany).toHaveBeenCalledTimes(1);
  });

  it("only lets the owner hand the team over", async () => {
    for (const user of [MEMBER_A, TEAM_ADMIN_A, OUTSIDER, ADMIN]) {
      await expectCode(
        callerFor(user).teamMember.transferOwnership({
          teamId: TEAM_A,
          userId: MEMBER_A,
        }),
        "FORBIDDEN",
      );
    }
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
  });

  it("only lets global administrators set another owner", async () => {
    for (const user of [OWNER_A, TEAM_ADMIN_A, OPERATOR]) {
      const { admin } = callerFor(user);
      await expectCode(
        admin.setTeamOwner({ teamId: TEAM_A, userId: MEMBER_A }),
        "FORBIDDEN",
      );
      await expectCode(admin.teamMembers({ id: TEAM_A }), "FORBIDDEN");
    }
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
  });

  it("lets members leave but not remove others", async () => {
    await expectCode(
      callerFor(MEMBER_A).teamMember.remove({
        userId: TEAM_ADMIN_A,
        teamId: TEAM_A,
      }),
      "FORBIDDEN",
    );
    await callerFor(MEMBER_A).teamMember.remove({
      userId: MEMBER_A,
      teamId: TEAM_A,
    });
    expect(db.teamMember.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("never removes the owner", async () => {
    await expectCode(
      callerFor(OWNER_A).teamMember.remove({ userId: OWNER_A, teamId: TEAM_A }),
      "FORBIDDEN",
    );
  });

  it("getRole only reports the caller's own role", async () => {
    await expect(
      callerFor(MEMBER_A).teamMember.getRole({ teamId: TEAM_A }),
    ).resolves.toBe("MEMBER");
    await expect(
      callerFor(OUTSIDER).teamMember.getRole({ teamId: TEAM_A }),
    ).resolves.toBeNull();
  });
});

describe("team invites", () => {
  it("rejects accepting someone else's invite", async () => {
    await expectCode(
      callerFor(OUTSIDER).teamInvites.accept({ id: 30 }),
      "FORBIDDEN",
    );
    expect(db.teamMember.upsert).not.toHaveBeenCalled();
  });

  it("accepts the caller's own invite", async () => {
    await callerFor(MEMBER_A).teamInvites.accept({ id: 30 });
    expect(db.teamMember.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: MEMBER_A, teamId: TEAM_B },
      }),
    );
  });

  it("lets only the invitee or the team owner delete an invite", async () => {
    await expectCode(
      callerFor(TEAM_ADMIN_A).teamInvites.delete({ id: 30 }),
      "FORBIDDEN",
    );
    await callerFor(MEMBER_A).teamInvites.delete({ id: 30 }); // invitee
    await callerFor(OWNER_A).teamInvites.delete({ id: 31 }); // owner of team A
    expect(db.teamInvite.deleteMany).toHaveBeenCalledTimes(2);
  });

  it("only owners can invite or list a team's invites", async () => {
    await expectCode(
      callerFor(MEMBER_A).teamInvites.create({
        userId: OUTSIDER,
        teamId: TEAM_A,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      callerFor(MEMBER_A).teamInvites.findTeams({ id: TEAM_A }),
      "FORBIDDEN",
    );
    await callerFor(OWNER_A).teamInvites.create({
      userId: OUTSIDER,
      teamId: TEAM_A,
    });
    expect(db.teamInvite.create).toHaveBeenCalledTimes(1);
  });

  it("findUsers lists only the caller's invites", async () => {
    await callerFor(MEMBER_A).teamInvites.findUsers();
    expect(db.teamInvite.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: MEMBER_A } }),
    );
  });
});
