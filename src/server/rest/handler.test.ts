import { beforeEach, describe, expect, it, type Mock } from "vitest";
import { generateApiKey } from "~/server/api-keys";
import { createMockDb, type MockDb } from "~/test/trpc";
import { handleApiRequest, matchRoutes } from "./handler";
import { routes } from "./routes";
import { API_LOCALES, localizedApi } from "./localize";
import { API_ENDPOINTS, buildOpenApiDocument } from "./openapi";
import { resetRateLimits } from "~/server/rate-limit";

const BASE = "http://tasca.test/api/v1";
const { key } = generateApiKey();
const user = {
  id: 4,
  role: "USER" as const,
  userName: "j.doe",
  displayName: null,
};
/** `user` as the API key lookup returns it. */
const storedUser = { ...user, active: true };

const OPEN = { id: 31, name: "Open", color: "gray", order: 0, done: false };
const DONE = { id: 33, name: "Done", color: "green", order: 2, done: true };

let db: MockDb;

function request(
  method: string,
  path: string,
  {
    body,
    headers = {},
    auth = true,
  }: {
    body?: unknown;
    headers?: Record<string, string>;
    auth?: boolean;
  } = {},
) {
  const init: RequestInit = {
    method,
    headers: {
      ...(auth && { authorization: `Bearer ${key}` }),
      ...(body !== undefined && { "content-type": "application/json" }),
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : typeof body === "string"
          ? body
          : JSON.stringify(body),
  };
  const segments = path.split("?")[0]!.split("/").filter(Boolean);
  return handleApiRequest(new Request(`${BASE}${path}`, init), segments, {
    db,
  });
}

async function json(response: Response) {
  return (await response.json()) as {
    data?: unknown;
    error?: { code: string; message: string; issues?: unknown[] };
  };
}

function withProject(status: "OPEN" | "COMPLETED" = "OPEN") {
  db.project.findUnique.mockResolvedValue({
    id: 12,
    teamId: 3,
    name: "Office move",
    description: null,
    status,
    createdById: 4,
    ProjectStatus: [OPEN, DONE],
    ProjectTask: [],
  } as never);
}

const taskRow = {
  id: 140,
  projectId: 12,
  task: "Order moving boxes",
  description: null,
  status: "OPEN",
  statusId: 31,
  editorId: 4,
  editor: { id: 4, userName: "j.doe", displayName: null },
  projectStatus: OPEN,
  dueDate: new Date("2027-02-15T00:00:00Z"),
  createdAt: new Date("2026-12-13T09:30:00Z"),
  updatedAt: new Date("2026-12-13T09:30:00Z"),
  project: { teamId: 3 },
};

beforeEach(() => {
  resetRateLimits();
  db = createMockDb();
  db.setting.findMany.mockResolvedValue([]);
  db.apiKey.findUnique.mockResolvedValue({
    id: 1,
    expiresAt: null,
    lastUsedAt: new Date(),
    user: storedUser,
  } as never);
  db.user.findUnique.mockResolvedValue({ id: 4, role: "USER" } as never);
  db.teamMember.findUnique.mockResolvedValue({ role: "MEMBER" } as never);
  // no tracked time; `groupBy`'s overloads are too deep for the mock's types
  (db.timeEntry.groupBy as unknown as Mock).mockResolvedValue([]);
});

describe("REST API", () => {
  describe("rate limit", () => {
    function limitTo(perMinute: number) {
      db.setting.findMany.mockResolvedValue([
        { key: "apiRateLimitPerMinute", value: perMinute },
      ] as never);
    }

    it("limits the requests of an API key", async () => {
      limitTo(2);
      const first = await request("GET", "/me");
      expect(first.status).toBe(200);
      expect(first.headers.get("ratelimit-limit")).toBe("2");
      expect(first.headers.get("ratelimit-remaining")).toBe("1");
      expect((await request("GET", "/me")).status).toBe(200);

      const rejected = await request("GET", "/me");
      expect(rejected.status).toBe(429);
      expect(rejected.headers.get("retry-after")).toBe("30");
      expect((await json(rejected)).error?.code).toBe("TOO_MANY_REQUESTS");

      // another key has its own limit
      db.apiKey.findUnique.mockResolvedValue({
        id: 2,
        expiresAt: null,
        lastUsedAt: new Date(),
        user: storedUser,
      } as never);
      expect((await request("GET", "/me")).status).toBe(200);
    });

    it("limits invalid keys per IP before looking them up", async () => {
      limitTo(2);
      db.apiKey.findUnique.mockResolvedValue(null);
      const headers = { "x-forwarded-for": "203.0.113.7" };
      expect((await request("GET", "/me", { headers })).status).toBe(401);
      expect((await request("GET", "/me", { headers })).status).toBe(401);
      expect((await request("GET", "/me", { headers })).status).toBe(429);
      expect(db.apiKey.findUnique.mock.calls).toHaveLength(2);
      const other = { "x-forwarded-for": "203.0.113.8" };
      expect((await request("GET", "/me", { headers: other })).status).toBe(
        401,
      );
    });

    it("sends no headers when turned off", async () => {
      limitTo(0);
      for (let i = 0; i < 5; i++) {
        const response = await request("GET", "/me");
        expect(response.status).toBe(200);
        expect(response.headers.has("ratelimit-limit")).toBe(false);
      }
    });
  });

  describe("authentication", () => {
    it("requires an API key", async () => {
      const response = await request("GET", "/me", { auth: false });
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toContain("Bearer");
      expect((await json(response)).error?.code).toBe("UNAUTHORIZED");
    });

    it("rejects unknown and expired keys and keys of deactivated users", async () => {
      db.apiKey.findUnique.mockResolvedValue(null);
      expect((await request("GET", "/me")).status).toBe(401);

      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: new Date(Date.now() - 1000),
        lastUsedAt: null,
        user: storedUser,
      } as never);
      expect((await request("GET", "/me")).status).toBe(401);

      // keys of deactivated users stop working
      db.apiKey.findUnique.mockResolvedValue({
        id: 1,
        expiresAt: null,
        lastUsedAt: null,
        user: { ...storedUser, active: false },
      } as never);
      expect((await request("GET", "/me")).status).toBe(401);
    });

    it("accepts the X-API-Key header", async () => {
      const response = await request("GET", "/me", {
        auth: false,
        headers: { "x-api-key": key },
      });
      expect(response.status).toBe(200);
      expect((await json(response)).data).toEqual({
        id: 4,
        userName: "j.doe",
        displayName: null,
        role: "USER",
      });
    });

    it("serves the OpenAPI document without a key", async () => {
      const response = await request("GET", "/openapi.json", { auth: false });
      expect(response.status).toBe(200);
      const document = (await response.json()) as {
        openapi: string;
        servers: { url: string }[];
      };
      expect(document.openapi).toBe("3.1.0");
      expect(document.servers[0]!.url).toBe(BASE);
    });

    it("serves the OpenAPI document in German with ?lang=de", async () => {
      const english = (await (
        await request("GET", "/openapi.json", { auth: false })
      ).json()) as { info: { title: string } };
      const german = (await (
        await request("GET", "/openapi.json?lang=de", { auth: false })
      ).json()) as { info: { title: string }; tags: { name: string }[] };
      expect(english.info.title).toBe("tasca REST API");
      expect(german.info.title).toBe("tasca REST-API");
      expect(german.tags.map((tag) => tag.name)).toContain("Projektaufgaben");
    });
  });

  describe("routing", () => {
    it("answers unknown endpoints with 404 and wrong methods with 405", async () => {
      expect((await request("GET", "/nope")).status).toBe(404);
      expect((await request("GET", "/tasks/abc")).status).toBe(404);
      expect((await request("GET", "/tasks/0")).status).toBe(404);

      const response = await request("PUT", "/tasks/140");
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("GET, PATCH, DELETE");
    });

    it("matches literal segments and ids", () => {
      const [match] = matchRoutes(["tasks", "140", "complete"]);
      expect(match?.route.path).toBe("/tasks/{taskId}/complete");
      expect(match?.params).toEqual({ taskId: 140 });
      expect(matchRoutes(["tasks", "99999999999"])).toEqual([]);
    });
  });

  describe("time entries", () => {
    const entryRow = {
      id: 610,
      taskId: 140,
      userId: 4,
      user: { id: 4, userName: "j.doe", displayName: null },
      date: new Date("2026-12-14T00:00:00Z"),
      minutes: 90,
      note: null,
      createdAt: new Date("2026-12-14T15:10:00Z"),
      updatedAt: new Date("2026-12-14T15:10:00Z"),
    };

    it("books time as the key's user", async () => {
      withProject();
      db.projectTask.findUnique.mockResolvedValue(taskRow as never);
      db.timeEntry.create.mockResolvedValue(entryRow);

      const response = await request("POST", "/tasks/140/time-entries", {
        body: { minutes: 90, date: "2026-12-14" },
      });

      expect(response.status).toBe(201);
      expect(db.timeEntry.create.mock.calls[0]?.[0]).toMatchObject({
        data: {
          taskId: 140,
          userId: 4,
          minutes: 90,
          date: new Date("2026-12-14T00:00:00Z"),
          note: null,
        },
      });
      expect((await json(response)).data).toEqual({
        id: 610,
        taskId: 140,
        user: { id: 4, userName: "j.doe", displayName: null },
        date: "2026-12-14",
        minutes: 90,
        note: null,
        createdAt: "2026-12-14T15:10:00.000Z",
        updatedAt: "2026-12-14T15:10:00.000Z",
      });
    });

    it("validates the duration", async () => {
      const response = await request("POST", "/tasks/140/time-entries", {
        body: { minutes: 0, date: "2026-12-14" },
      });
      expect(response.status).toBe(400);
      expect((await json(response)).error?.issues).toEqual([
        expect.objectContaining({ path: "body.minutes" }),
      ]);
    });

    it("forbids changing someone else's entry", async () => {
      db.timeEntry.findUnique.mockResolvedValue({
        ...entryRow,
        userId: 5,
        task: { projectId: 12, project: { teamId: 3 } },
      } as never);

      const response = await request("DELETE", "/time-entries/610");

      expect(response.status).toBe(403);
      expect(db.timeEntry.delete.mock.calls).toHaveLength(0);
    });
  });

  describe("project tasks", () => {
    it("creates a task as the key's user", async () => {
      withProject();
      db.projectTask.create.mockResolvedValue({ id: 140 } as never);
      db.projectTask.findUnique.mockResolvedValue(taskRow as never);

      const response = await request("POST", "/projects/12/tasks", {
        body: {
          title: "Order moving boxes",
          assigneeId: 4,
          dueDate: "2027-02-15",
        },
      });

      expect(response.status).toBe(201);
      expect(db.projectTask.create.mock.calls[0]?.[0]).toEqual({
        data: {
          task: "Order moving boxes",
          description: null,
          projectId: 12,
          statusId: 31,
          status: "OPEN",
          editorId: 4,
          dueDate: new Date("2027-02-15T00:00:00Z"),
        },
      });
      expect((await json(response)).data).toEqual({
        id: 140,
        projectId: 12,
        title: "Order moving boxes",
        description: null,
        completed: false,
        status: OPEN,
        assignee: { id: 4, userName: "j.doe", displayName: null },
        dueDate: "2027-02-15",
        trackedMinutes: 0,
        createdAt: "2026-12-13T09:30:00.000Z",
        updatedAt: "2026-12-13T09:30:00.000Z",
      });
      // membership was checked for the key's user
      expect(db.teamMember.findUnique.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({
          where: { userId_teamId: { userId: 4, teamId: 3 } },
        }),
      );
    });

    it("rejects unknown fields and invalid values with the field path", async () => {
      withProject();
      const response = await request("POST", "/projects/12/tasks", {
        body: { title: "", priority: 1 },
      });
      expect(response.status).toBe(400);
      const { error } = await json(response);
      expect(error?.code).toBe("VALIDATION_ERROR");
      expect(error?.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: "body.title" }),
          expect.objectContaining({ path: "body" }),
        ]),
      );
      expect(db.projectTask.create.mock.calls).toHaveLength(0);
    });

    it("needs a JSON body", async () => {
      const invalid = await request("POST", "/projects/12/tasks", {
        body: "{nope",
      });
      expect(invalid.status).toBe(400);
      expect((await json(invalid)).error?.code).toBe("INVALID_JSON");

      const wrongType = await request("POST", "/projects/12/tasks", {
        body: "title=x",
        headers: { "content-type": "application/x-www-form-urlencoded" },
      });
      expect(wrongType.status).toBe(415);
    });

    it("names invalid references in the API's terms", async () => {
      withProject();
      db.teamMember.findUnique
        .mockResolvedValueOnce({ role: "MEMBER" } as never)
        .mockResolvedValueOnce(null);
      const response = await request("POST", "/projects/12/tasks", {
        body: { title: "Task", assigneeId: 999 },
      });
      expect(response.status).toBe(400);
      expect((await json(response)).error).toEqual({
        code: "BAD_REQUEST",
        message:
          "Invalid assigneeId: the user is not a member of the project's team.",
      });
    });

    it("forbids projects of other teams", async () => {
      withProject();
      db.teamMember.findUnique.mockResolvedValue(null);
      const response = await request("POST", "/projects/12/tasks", {
        body: { title: "Sneaky" },
      });
      expect(response.status).toBe(403);
      expect(db.projectTask.create.mock.calls).toHaveLength(0);
    });

    it("answers changes to completed projects with 409", async () => {
      withProject("COMPLETED");
      const response = await request("POST", "/projects/12/tasks", {
        body: { title: "Too late" },
      });
      expect(response.status).toBe(409);
      expect((await json(response)).error).toEqual({
        code: "CONFLICT",
        message: "The project is completed.",
      });
    });

    it("filters the task list", async () => {
      db.project.findUnique.mockResolvedValue({
        id: 12,
        teamId: 3,
        status: "OPEN",
        ProjectStatus: [OPEN, DONE],
        ProjectTask: [
          { ...taskRow, id: 2 },
          { ...taskRow, id: 1, status: "COMPLETED", statusId: 33 },
          { ...taskRow, id: 3, editorId: null, editor: null },
        ],
      } as never);

      const all = await json(await request("GET", "/projects/12/tasks"));
      expect((all.data as { id: number }[]).map((task) => task.id)).toEqual([
        1, 2, 3,
      ]);

      const open = await json(
        await request("GET", "/projects/12/tasks?completed=false"),
      );
      expect((open.data as { id: number }[]).map((task) => task.id)).toEqual([
        2, 3,
      ]);

      const unassigned = await json(
        await request("GET", "/projects/12/tasks?assigneeId=none"),
      );
      expect(
        (unassigned.data as { id: number }[]).map((task) => task.id),
      ).toEqual([3]);

      const invalid = await request("GET", "/projects/12/tasks?completed=yes");
      expect(invalid.status).toBe(400);
    });

    it("deletes a task with 204", async () => {
      withProject();
      db.projectTask.findUnique.mockResolvedValue(taskRow as never);
      db.projectTask.delete.mockResolvedValue(taskRow as never);
      const response = await request("DELETE", "/tasks/140");
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(db.projectTask.delete.mock.calls[0]?.[0]).toEqual({
        where: { id: 140 },
      });
    });
  });

  describe("processes", () => {
    const publicUser = { id: 4, userName: "j.doe", displayName: null };
    const stepRow = {
      id: 801,
      title: "Install operating system",
      description: "Use `image.iso`",
      order: 0,
      status: "OPEN",
      conditionFieldId: null,
      conditionValues: null,
      note: null,
      assignee: publicUser,
      dueDate: new Date("2026-12-14T00:00:00Z"),
      completedAt: null,
      completedBy: null,
      updatedAt: new Date("2026-12-12T08:00:00Z"),
      // the lookups before a change
      instanceId: 57,
      instance: { status: "OPEN", teamId: 3 },
    };
    const processRow = {
      id: 57,
      teamId: 3,
      status: "OPEN",
      createdAt: new Date("2026-12-12T08:00:00Z"),
      closedAt: null,
      cancelReason: null,
      template: {
        id: 9,
        name: "Laptop setup",
        description: null,
        version: 1,
      },
      templateVersion: 1,
      createdBy: publicUser,
      assignee: null,
      dueDate: null,
      scheduleId: null,
      closedBy: null,
      Signature: null,
      InstanceField: [],
      InstanceTask: [stepRow],
    };

    beforeEach(() => {
      db.$transaction.mockImplementation(
        (run: (tx: MockDb) => Promise<unknown>) => run(db),
      );
      db.instanceTemplate.findUnique.mockResolvedValue(processRow as never);
      db.instanceTask.findUnique.mockResolvedValue(stepRow as never);
    });

    it("only updates tasks of the given process", async () => {
      const response = await request("PATCH", "/processes/57/tasks/999", {
        body: { completed: true },
      });
      expect(response.status).toBe(404);
      expect(db.instanceTask.update.mock.calls).toHaveLength(0);
    });

    describe("listing", () => {
      const whereOf = async (query: string) => {
        db.instanceTemplate.findMany.mockResolvedValue([processRow] as never);
        const response = await request("GET", `/teams/3/processes${query}`);
        expect(response.status).toBe(200);
        return db.instanceTemplate.findMany.mock.lastCall?.[0]?.where;
      };

      it("returns open processes unless asked for others", async () => {
        expect(await whereOf("")).toEqual({ teamId: 3, status: "OPEN" });
        expect(await whereOf("?includeCompleted=true")).toEqual({ teamId: 3 });
        expect(
          await whereOf("?includeCompleted=true&status=CANCELLED"),
        ).toEqual({ teamId: 3, status: "CANCELLED" });
      });

      it("combines the filters", async () => {
        expect(
          await whereOf(
            "?status=COMPLETED&templateId=9&assigneeId=none&startedFrom=2026-01-01&startedTo=2026-12-31",
          ),
        ).toEqual({
          teamId: 3,
          status: "COMPLETED",
          templateId: 9,
          assigneeId: null,
          createdAt: {
            gte: new Date(2026, 0, 1),
            lt: new Date(2027, 0, 1),
          },
        });
        expect(await whereOf("?assigneeId=4")).toMatchObject({ assigneeId: 4 });
      });

      it("rejects unknown filters and values", async () => {
        for (const query of [
          "status=DONE",
          "assigneeId=me",
          "startedFrom=2026-02-30",
          "limit=0",
          "team=3",
        ]) {
          const response = await request("GET", `/teams/3/processes?${query}`);
          expect(response.status, query).toBe(400);
        }
        expect(db.instanceTemplate.findMany.mock.calls).toHaveLength(0);
      });
    });

    it("starts a process with values", async () => {
      db.template.findUnique.mockResolvedValue({
        id: 9,
        teamId: 3,
        name: "Laptop setup",
        active: true,
        version: 1,
        needsSignature: false,
        TemplateField: [
          {
            id: 21,
            label: "Serial number",
            placeHolder: null,
            fieldType: "TEXT",
            options: null,
            required: true,
            defaultValue: null,
            order: 0,
          },
        ],
        TemplateTask: [],
      } as never);
      db.templateField.findMany.mockResolvedValue([
        { id: 21, label: "Serial number", fieldType: "TEXT", options: null },
      ] as never);
      db.instanceTemplate.create.mockResolvedValue(processRow as never);
      db.instanceField.create.mockResolvedValue({ id: 402 } as never);

      const response = await request("POST", "/teams/3/processes", {
        body: {
          templateId: 9,
          values: [{ fieldId: 21, value: "5CG1234XYZ" }],
        },
      });

      expect(response.status).toBe(201);
      expect(db.instanceField.create.mock.calls[0]?.[0]).toMatchObject({
        data: { instanceId: 57, fieldId: 21, value: "5CG1234XYZ" },
      });

      const unknown = await request("POST", "/teams/3/processes", {
        body: { templateId: 9, values: [{ fieldId: 99, value: "x" }] },
      });
      expect(unknown.status).toBe(400);
      expect((await json(unknown)).error?.message).toBe(
        "Field 99: The field is not part of the template.",
      );
    });

    it("cancels a process with a reason", async () => {
      db.instanceTemplate.update.mockResolvedValue({
        ...processRow,
        status: "CANCELLED",
        cancelReason: "Started twice",
      } as never);

      const response = await request("PATCH", "/processes/57", {
        body: { status: "CANCELLED", cancelReason: "Started twice" },
      });

      expect(response.status).toBe(200);
      expect(db.instanceTemplate.update.mock.calls[0]?.[0]).toMatchObject({
        where: { id: 57 },
        data: {
          status: "CANCELLED",
          closedById: 4,
          cancelReason: "Started twice",
        },
      });
    });

    it("needs the reason exactly when cancelling", async () => {
      for (const body of [
        { status: "CANCELLED" },
        { status: "CANCELLED", cancelReason: "  " },
        { status: "COMPLETED", cancelReason: "Done" },
        { cancelReason: "Started twice" },
      ]) {
        const response = await request("PATCH", "/processes/57", { body });
        expect(response.status).toBe(400);
        expect((await json(response)).error?.issues).toContainEqual(
          expect.objectContaining({ path: "body.cancelReason" }),
        );
      }
      expect(db.instanceTemplate.update.mock.calls).toHaveLength(0);
    });

    describe("changing the status together with the assignee", () => {
      /**
       * Lets `$transaction` act like the database: the process updates made
       * in a transaction that throws are rolled back, the others are kept.
       */
      function committedUpdates() {
        const committed: unknown[] = [];
        db.$transaction.mockImplementation(
          async (run: (tx: MockDb) => Promise<unknown>) => {
            const before = db.instanceTemplate.update.mock.calls.length;
            const result = await run(db);
            committed.push(
              ...db.instanceTemplate.update.mock.calls
                .slice(before)
                .map(([args]) => args),
            );
            return result;
          },
        );
        return committed;
      }

      /** Makes user 6 no member of the team; everyone else is one. */
      function withNonMember() {
        db.teamMember.findUnique.mockImplementation((({
          where,
        }: {
          where: { userId_teamId: { userId: number } };
        }) =>
          Promise.resolve(
            where.userId_teamId.userId === 6 ? null : { role: "MEMBER" },
          )) as never);
      }

      const completedRow = {
        ...processRow,
        status: "COMPLETED",
        closedAt: new Date("2026-12-13T08:00:00Z"),
        closedBy: publicUser,
      };
      const doneRow = {
        ...processRow,
        InstanceTask: [{ ...stepRow, status: "COMPLETED" }],
      };

      it("keeps the assignee when the process cannot be completed", async () => {
        const committed = committedUpdates();
        db.instanceTemplate.update.mockResolvedValue({
          ...processRow,
          assigneeId: 5,
        } as never);

        const response = await request("PATCH", "/processes/57", {
          body: { status: "COMPLETED", assigneeId: 5 },
        });

        expect(response.status).toBe(409);
        expect(committed).toEqual([]);
        expect(db.auditLog.create.mock.calls).toHaveLength(0);
      });

      it("keeps a closed process closed when the assignee is invalid", async () => {
        const committed = committedUpdates();
        withNonMember();
        db.instanceTemplate.findUnique.mockResolvedValue(completedRow as never);
        db.instanceTemplate.update.mockResolvedValue(processRow as never);

        const response = await request("PATCH", "/processes/57", {
          body: { status: "OPEN", assigneeId: 6 },
        });

        expect(response.status).toBe(400);
        expect((await json(response)).error?.message).toBe("Invalid assignee.");
        expect(committed).toEqual([]);
        expect(db.auditLog.create.mock.calls).toHaveLength(0);
      });

      it("assigns and completes in one transaction", async () => {
        const committed = committedUpdates();
        db.instanceTemplate.findUnique.mockResolvedValue(doneRow as never);
        db.instanceTemplate.update
          .mockResolvedValueOnce({ ...doneRow, assigneeId: 5 } as never)
          .mockResolvedValueOnce({ ...doneRow, status: "COMPLETED" } as never);

        const response = await request("PATCH", "/processes/57", {
          body: { status: "COMPLETED", assigneeId: 5 },
        });

        expect(response.status).toBe(200);
        expect(db.$transaction.mock.calls).toHaveLength(1);
        expect(committed).toMatchObject([
          { where: { id: 57 }, data: { assigneeId: 5 } },
          { where: { id: 57 }, data: { status: "COMPLETED", closedById: 4 } },
        ]);
        expect(db.auditLog.create.mock.calls[0]?.[0]).toMatchObject({
          data: { action: "PROCESS_COMPLETED", targetId: 57 },
        });
      });

      it("reopens and assigns in one transaction", async () => {
        const committed = committedUpdates();
        // closed until it is reopened
        db.instanceTemplate.findUnique
          .mockResolvedValueOnce(completedRow as never)
          .mockResolvedValueOnce(completedRow as never);
        db.instanceTemplate.update
          .mockResolvedValueOnce(processRow as never)
          .mockResolvedValueOnce({ ...processRow, assigneeId: 5 } as never);

        const response = await request("PATCH", "/processes/57", {
          body: { status: "OPEN", assigneeId: 5 },
        });

        expect(response.status).toBe(200);
        expect(db.$transaction.mock.calls).toHaveLength(1);
        expect(committed).toMatchObject([
          { where: { id: 57 }, data: { status: "OPEN", closedById: null } },
          { where: { id: 57 }, data: { assigneeId: 5 } },
        ]);
        expect(db.auditLog.create.mock.calls[0]?.[0]).toMatchObject({
          data: { action: "PROCESS_REOPENED", targetId: 57 },
        });
      });
    });

    it("reads and changes who takes care of a task", async () => {
      db.instanceTask.update.mockResolvedValue({
        ...stepRow,
        assigneeId: null,
        assignee: null,
      } as never);

      const response = await request("PATCH", "/processes/57/tasks/801", {
        body: { assigneeId: null, dueDate: "2026-12-20" },
      });

      expect(response.status).toBe(200);
      expect(db.instanceTask.update.mock.calls[0]?.[0]).toMatchObject({
        where: { id: 801 },
        data: { assigneeId: null, dueDate: new Date("2026-12-20T00:00:00Z") },
      });
      expect((await json(response)).data).toMatchObject({
        id: 801,
        assignee: publicUser,
        dueDate: "2026-12-14",
      });
    });

    it("tells who signed, and what changed since", async () => {
      db.instanceTemplate.findUnique.mockResolvedValue({
        ...processRow,
        Signature: {
          id: 5,
          signature: "data:image/png;base64,AAAA",
          signerName: "Erika Muster",
          signedAt: new Date("2026-12-12T09:00:00Z"),
          signedBy: publicUser,
        },
      } as never);
      db.processEvent.findFirst.mockResolvedValue({
        createdAt: new Date("2026-12-12T09:30:00Z"),
      } as never);

      const { data } = await json(await request("GET", "/processes/57"));

      expect((data as { signature: unknown }).signature).toEqual({
        required: true,
        signed: true,
        signerName: "Erika Muster",
        signedAt: "2026-12-12T09:00:00.000Z",
        signedBy: publicUser,
        changedAfterSigning: "2026-12-12T09:30:00.000Z",
      });
      expect(JSON.stringify(data)).not.toContain("base64");
    });

    it("lists the history a page at a time", async () => {
      const event = {
        id: 1204,
        type: "FIELD_CHANGED",
        createdAt: new Date("2026-12-12T08:05:00Z"),
        user: publicUser,
        targetId: 402,
        targetName: "Serial number",
        oldValue: null,
        newValue: "5CG1234XYZ",
      };
      db.processEvent.findMany.mockResolvedValue([
        event,
        { ...event, id: 1203 },
      ] as never);

      const response = await request("GET", "/processes/57/history?limit=1");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: [{ ...event, createdAt: "2026-12-12T08:05:00.000Z" }],
        nextCursor: 1204,
      });
      await request("GET", "/processes/57/history?cursor=1204");
      expect(db.processEvent.findMany.mock.lastCall?.[0]).toMatchObject({
        where: { instanceId: 57, id: { lt: 1204 } },
        take: 51,
      });
    });
  });

  describe("templates", () => {
    it("shows administrators the fields and tasks with their ids", async () => {
      db.teamMember.findUnique.mockResolvedValue({
        role: "ADMINISTRATOR",
      } as never);
      db.template.findUnique.mockResolvedValue({
        id: 9,
        teamId: 3,
        name: "Laptop setup",
        description: null,
        needsSignature: false,
        active: true,
        createdAt: new Date("2026-02-01T10:00:00Z"),
        createdBy: null,
        TemplateField: [
          {
            id: 22,
            label: "Site",
            placeHolder: "",
            fieldType: "SELECT",
            options: ["Berlin", "Hamburg"],
            required: false,
            defaultValue: "Berlin",
            order: 0,
          },
        ],
        TemplateTask: [
          {
            id: 42,
            task: "Second",
            description: "",
            order: 1,
            conditionFieldId: 22,
            conditionValues: ["Berlin"],
            assignee: null,
            dueAfterDays: 2,
          },
          {
            id: 41,
            task: "First",
            description: "",
            order: 0,
            conditionFieldId: null,
            conditionValues: null,
            assignee: null,
            dueAfterDays: null,
          },
        ],
      } as never);

      const response = await request("GET", "/templates/9");

      expect(response.status).toBe(200);
      expect((await json(response)).data).toMatchObject({
        id: 9,
        tasks: [
          { id: 41, title: "First", condition: null, dueAfterDays: null },
          {
            id: 42,
            title: "Second",
            condition: { fieldId: 22, values: ["Berlin"] },
            dueAfterDays: 2,
          },
        ],
        fields: [
          {
            id: 22,
            label: "Site",
            options: ["Berlin", "Hamburg"],
            required: false,
            defaultValue: "Berlin",
          },
        ],
      });
    });

    it("keeps the content of a template from members", async () => {
      db.template.findUnique.mockResolvedValue({ teamId: 3 } as never);
      expect((await request("GET", "/templates/9")).status).toBe(403);
    });
  });

  describe("recurring processes", () => {
    const scheduleRow = {
      id: 15,
      templateId: 9,
      frequency: "MONTHLY",
      interval: 1,
      weekday: null,
      dayOfMonth: 1,
      month: null,
      startDate: new Date("2026-12-13T00:00:00Z"),
      nextRunOn: new Date("2027-01-01T00:00:00Z"),
      lastRunAt: null,
      active: true,
      createdById: 4,
      createdBy: { id: 4, userName: "j.doe", displayName: null },
      assigneeId: null,
      assignee: null,
      dueAfterDays: null,
      createdAt: new Date("2026-12-13T10:00:00Z"),
      updatedAt: new Date("2026-12-13T10:00:00Z"),
      FieldValue: [
        { fieldId: 21, value: "srv-01", field: { label: "Server" } },
      ],
      InstanceTemplate: [],
      template: { name: "Backup check", teamId: 3 },
    };

    beforeEach(() => {
      db.teamMember.findUnique.mockResolvedValue({
        role: "ADMINISTRATOR",
      } as never);
      db.template.findUnique.mockResolvedValue({
        teamId: 3,
        active: true,
      } as never);
      db.processSchedule.findUnique.mockResolvedValue(scheduleRow as never);
      db.processSchedule.count.mockResolvedValue(0);
      db.processSchedule.create.mockResolvedValue(scheduleRow as never);
      db.processSchedule.update.mockResolvedValue(scheduleRow as never);
    });

    it("creates a monthly schedule with defaults", async () => {
      const response = await request("POST", "/templates/9/schedules", {
        body: { frequency: "MONTHLY", dayOfMonth: 1 },
      });

      expect(response.status).toBe(201);
      expect(db.processSchedule.create.mock.calls[0]?.[0]).toMatchObject({
        data: {
          templateId: 9,
          createdById: 4,
          frequency: "MONTHLY",
          interval: 1,
          dayOfMonth: 1,
          weekday: null,
          month: null,
        },
      });
      expect((await json(response)).data).toEqual({
        id: 15,
        templateId: 9,
        frequency: "MONTHLY",
        interval: 1,
        weekday: null,
        dayOfMonth: 1,
        month: null,
        startDate: "2026-12-13",
        active: true,
        nextRunOn: "2027-01-01",
        lastRunAt: null,
        lastProcess: null,
        createdBy: { id: 4, userName: "j.doe", displayName: null },
        assignee: null,
        dueAfterDays: null,
        values: [{ fieldId: 21, label: "Server", value: "srv-01" }],
        createdAt: "2026-12-13T10:00:00.000Z",
        updatedAt: "2026-12-13T10:00:00.000Z",
      });
    });

    it("replaces the values of the started processes", async () => {
      db.templateField.findMany.mockResolvedValue([
        { id: 21, label: "Server", fieldType: "TEXT", options: null },
      ] as never);

      const response = await request("PATCH", "/schedules/15", {
        body: { values: [{ fieldId: 21, value: "srv-02" }] },
      });

      expect(response.status).toBe(200);
      const data = db.processSchedule.update.mock.calls[0]?.[0].data;
      expect(data).toEqual({
        FieldValue: {
          deleteMany: {},
          create: [{ fieldId: 21, value: "srv-02" }],
        },
      });
    });

    it("rejects a rule without the fields its frequency needs", async () => {
      const response = await request("POST", "/templates/9/schedules", {
        body: { frequency: "WEEKLY" },
      });

      expect(response.status).toBe(400);
      expect((await json(response)).error?.issues).toEqual([
        expect.objectContaining({ path: "body.weekday" }),
      ]);
      expect(db.processSchedule.create.mock.calls).toHaveLength(0);
    });

    it("is only for team administrators", async () => {
      db.teamMember.findUnique.mockResolvedValue({ role: "MEMBER" } as never);

      const response = await request("GET", "/schedules/15");

      expect(response.status).toBe(403);
    });

    it("merges a partial change into the current rule", async () => {
      const response = await request("PATCH", "/schedules/15", {
        body: { interval: 3 },
      });

      expect(response.status).toBe(200);
      expect(db.processSchedule.update.mock.calls[0]?.[0]).toMatchObject({
        where: { id: 15 },
        data: {
          frequency: "MONTHLY",
          interval: 3,
          dayOfMonth: 1,
          startDate: new Date("2026-12-13T00:00:00Z"),
        },
      });
    });

    it("needs a weekday when switching to WEEKLY", async () => {
      const response = await request("PATCH", "/schedules/15", {
        body: { frequency: "WEEKLY" },
      });

      expect(response.status).toBe(400);
      expect((await json(response)).error?.issues).toEqual([
        expect.objectContaining({ path: "body.weekday" }),
      ]);
      expect(db.processSchedule.update.mock.calls).toHaveLength(0);
    });

    it("pauses a schedule without changing its rule", async () => {
      const response = await request("PATCH", "/schedules/15", {
        body: { active: false },
      });

      expect(response.status).toBe(200);
      expect(db.processSchedule.update.mock.calls).toHaveLength(1);
      expect(db.processSchedule.update.mock.calls[0]?.[0]).toMatchObject({
        data: { active: false },
      });
    });
  });
});

describe("API description", () => {
  const key = (method: string, path: string) => `${method} ${path}`;

  it("documents every route and nothing else", () => {
    expect(new Set(API_ENDPOINTS.map((e) => key(e.method, e.path)))).toEqual(
      new Set(routes.map((r) => key(r.method, r.path))),
    );
  });

  it("documents every path parameter", () => {
    for (const endpoint of API_ENDPOINTS) {
      const names = [...endpoint.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      const documented = (endpoint.parameters ?? [])
        .filter((parameter) => parameter.in === "path")
        .map((parameter) => parameter.name);
      expect(documented, endpoint.operationId).toEqual(names);
    }
  });

  it("uses unique operation ids and resolvable schema references", () => {
    const ids = API_ENDPOINTS.map((endpoint) => endpoint.operationId);
    expect(new Set(ids).size).toBe(ids.length);

    for (const locale of API_LOCALES) {
      const document = buildOpenApiDocument(BASE, localizedApi(locale));
      const refs = JSON.stringify(document).matchAll(
        /"#\/components\/schemas\/(\w+)"/g,
      );
      for (const [, name] of refs) {
        expect(document.components.schemas, name).toHaveProperty(name!);
      }
      const tags = new Set(document.tags.map((tag) => tag.name));
      for (const operations of Object.values(document.paths)) {
        for (const operation of Object.values(operations)) {
          const [tag] = (operation as { tags: string[] }).tags;
          expect(tags, locale).toContain(tag);
        }
      }
    }
  });
});
