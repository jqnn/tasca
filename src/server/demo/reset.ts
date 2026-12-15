import { Prisma, type PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { ARGON2_OPTIONS } from "../auth/argon2-options";
import {
  DEMO_ADMIN_USER_NAME,
  DEMO_USER_NAME,
  type DemoLocale,
} from "./config";
import {
  DEMO_PERSONAL_PROCESSES,
  DEMO_PERSONAL_TEMPLATES,
  DEMO_TEAMS,
  DEMO_USERS,
  type DemoProcess,
  type DemoProject,
  type DemoTemplate,
  type DemoText,
  type DemoUserKey,
  type DemoValue,
} from "./data";
import { createDemoSignature } from "./signature";
import { defaultProjectStatuses } from "~/lib/project-status";

export type DemoResetOptions = {
  locale: DemoLocale;
  /** Password of the `admin` account; without one it cannot sign in. */
  adminPassword?: string;
  /** Password of the `demo` account; without one it cannot sign in. */
  demoPassword?: string;
  now?: Date;
  log?: (message: string) => void;
};

type Tx = Prisma.TransactionClient;
type UserIds = Record<DemoUserKey, number>;

const DAY = 24 * 60 * 60 * 1000;

/**
 * Replaces ALL users, teams and auth methods with the demo data set, in one
 * transaction: visitors never see a half-reset instance.
 *
 * Users and teams get fixed ids, so sessions of the seeded accounts and links
 * to the sample teams keep working across resets.
 */
export async function resetDemoDatabase(
  prisma: PrismaClient,
  options: DemoResetOptions,
) {
  const log = options.log ?? ((message) => console.log(message));
  const now = options.now?.getTime() ?? Date.now();
  const lang = options.locale === "de-DE" ? 1 : 0;
  const text = (value: DemoText | string) =>
    typeof value === "string" ? value : value[lang];
  /** A point in time `days` before now, at a slightly different hour each. */
  const ago = (days: number, hours = 0) =>
    new Date(now - days * DAY - hours * 60 * 60 * 1000);
  /** Calendar day `days` from now (negative: in the past), as stored by `@db.Date`. */
  const dueDate = (days: number) =>
    new Date(
      `${new Date(now + days * DAY).toISOString().slice(0, 10)}T00:00:00Z`,
    );

  if (!options.adminPassword) {
    log(
      `[DEMO] ADMIN_PASSWORD is not set, the "${DEMO_ADMIN_USER_NAME}" account cannot sign in.`,
    );
  }
  if (!options.demoPassword) {
    log(
      `[DEMO] DEMO_PASSWORD is not set, the "${DEMO_USER_NAME}" account cannot sign in.`,
    );
  }

  // argon2 is deliberately slow: hash before the transaction starts
  const passwords: Partial<Record<DemoUserKey, string>> = {
    admin: options.adminPassword
      ? await hash(options.adminPassword, ARGON2_OPTIONS)
      : undefined,
    demo: options.demoPassword
      ? await hash(options.demoPassword, ARGON2_OPTIONS)
      : undefined,
  };
  const signature = createDemoSignature();

  const value = (input: DemoValue) =>
    typeof input === "object" && "inDays" in input
      ? dueDate(input.inDays).toISOString().slice(0, 10)
      : text(input);

  const createTemplates = async (
    tx: Tx,
    teamId: number,
    createdById: number,
    templates: readonly DemoTemplate[],
  ) => {
    const select = {
      id: true,
      needsSignature: true,
      TemplateField: { orderBy: { order: "asc" } },
      TemplateTask: { orderBy: { order: "asc" } },
    } satisfies Prisma.TemplateSelect;
    const created = new Map<
      string,
      Prisma.TemplateGetPayload<{ select: typeof select }>
    >();
    for (const [index, template] of templates.entries()) {
      const row = await tx.template.create({
        data: {
          teamId,
          createdById,
          name: text(template.name),
          description: text(template.description),
          needsSignature: template.needsSignature ?? false,
          createdAt: ago(60 - index * 3, index),
          TemplateField: {
            create: template.fields.map((field, order) => ({
              label: text(field.label),
              placeHolder: field.placeHolder ? text(field.placeHolder) : null,
              fieldType: field.type ?? "TEXT",
              options: field.options ? field.options.map(text) : Prisma.DbNull,
              order: order + 1,
            })),
          },
        },
        select: {
          id: true,
          TemplateField: { select: { id: true }, orderBy: { order: "asc" } },
        },
      });
      // steps second: their conditions need the ids of the fields
      const fieldIds = row.TemplateField.map((field) => field.id);
      const full = await tx.template.update({
        where: { id: row.id },
        data: {
          TemplateTask: {
            create: template.tasks.map((task, order) => ({
              task: text(task.task),
              description: text(task.description),
              order: order + 1,
              conditionFieldId: task.condition
                ? fieldIds[task.condition.field]
                : null,
              conditionValues: task.condition
                ? task.condition.values.map(text)
                : Prisma.DbNull,
            })),
          },
        },
        select,
      });
      created.set(template.key, full);
    }
    return created;
  };

  const createProcesses = async (
    tx: Tx,
    teamId: number,
    userIds: UserIds,
    templates: Awaited<ReturnType<typeof createTemplates>>,
    processes: readonly DemoProcess[],
  ) => {
    for (const [index, process] of processes.entries()) {
      const template = templates.get(process.template);
      if (!template) {
        throw new Error(`Unknown demo template "${process.template}".`);
      }
      const completed = process.closedDaysAgo !== undefined;

      const createdBy = userIds[process.createdBy];
      const startedAt = ago(process.startedDaysAgo, 1 + (index % 5));
      const instance = await tx.instanceTemplate.create({
        data: {
          teamId,
          templateId: template.id,
          createdById: createdBy,
          createdAt: startedAt,
          status: completed ? "COMPLETED" : "OPEN",
          closedAt: completed ? ago(process.closedDaysAgo ?? 0) : null,
          assigneeId: process.assignee ? userIds[process.assignee] : null,
          dueDate:
            process.dueInDays === undefined ? null : dueDate(process.dueInDays),
          ...(template.needsSignature && {
            Signature: {
              create: { signature: completed ? signature : null },
            },
          }),
        },
        select: { id: true },
      });
      // copies of the template's fields and steps, as `createProcessFromTemplate`
      const fieldIds = new Map<number, number>();
      for (const [order, field] of template.TemplateField.entries()) {
        const row = await tx.instanceField.create({
          data: {
            instanceId: instance.id,
            fieldId: field.id,
            label: field.label,
            placeHolder: field.placeHolder,
            fieldType: field.fieldType,
            options: field.options ?? Prisma.DbNull,
            order: field.order,
            value: value(process.values[order] ?? ""),
          },
          select: { id: true },
        });
        fieldIds.set(field.id, row.id);
      }
      await tx.instanceTask.createMany({
        data: template.TemplateTask.map((task, order) => {
          const done = order < process.done;
          const conditionFieldId =
            task.conditionFieldId === null
              ? null
              : (fieldIds.get(task.conditionFieldId) ?? null);
          return {
            instanceId: instance.id,
            taskId: task.id,
            title: task.task,
            description: task.description,
            order: task.order,
            conditionFieldId,
            conditionValues:
              conditionFieldId === null
                ? Prisma.DbNull
                : (task.conditionValues ?? Prisma.DbNull),
            status: done ? ("COMPLETED" as const) : ("OPEN" as const),
            completedAt: done ? startedAt : null,
            completedById: done ? createdBy : null,
          };
        }),
      });
    }
  };

  const createProjects = async (
    tx: Tx,
    teamId: number,
    userIds: UserIds,
    projects: readonly DemoProject[],
  ) => {
    for (const project of projects) {
      const created = await tx.project.create({
        data: {
          teamId,
          createdById: userIds[project.createdBy],
          name: text(project.name),
          description: text(project.description),
          status: project.completed ? "COMPLETED" : "OPEN",
          ProjectStatus: { create: defaultProjectStatuses(options.locale) },
        },
        select: {
          id: true,
          ProjectStatus: { select: { id: true }, orderBy: { order: "asc" } },
        },
      });
      // the default statuses: open, in progress, done
      const [open, inProgress, done] = created.ProjectStatus;
      await tx.projectTask.createMany({
        data: project.tasks.map((task, index) => ({
          projectId: created.id,
          task: text(task.task),
          description: task.description ? text(task.description) : null,
          editorId: task.editor ? userIds[task.editor] : null,
          status: task.done ? "COMPLETED" : "OPEN",
          statusId: (task.done ? done : task.inProgress ? inProgress : open)
            ?.id,
          dueDate:
            task.dueInDays === undefined ? null : dueDate(task.dueInDays),
          createdAt: ago(20 - index, index),
        })),
      });
    }
  };

  await prisma.$transaction(
    async (tx) => {
      // Sessions cascade with their users. The demo users come back with the
      // same ids, so their sessions are restored below: visitors stay signed in.
      const sessions = await tx.session.findMany({
        where: { expiresAt: { gt: new Date(now) } },
        include: { user: { select: { userName: true } } },
      });

      // teams first: their content cascades and no longer blocks the users
      await tx.auditLog.deleteMany();
      await tx.setting.deleteMany();
      await tx.team.deleteMany();
      await tx.user.deleteMany();
      await tx.authMethod.deleteMany();

      const local = await tx.authMethod.create({
        data: { id: 1, description: "local", type: "LOCAL" },
      });

      const userIds = {} as UserIds;
      for (const [index, user] of DEMO_USERS.entries()) {
        const row = await tx.user.create({
          data: {
            id: index + 1,
            userName: user.userName,
            displayName: text(user.displayName),
            password: passwords[user.key] ?? null,
            authMethodId: local.id,
            role: user.key === "admin" ? "ADMINISTRATOR" : "USER",
            createdAt: ago(90 - index * 7),
          },
          select: { id: true },
        });
        userIds[user.key] = row.id;
      }

      // only sessions of the same account (id and user name), never of a
      // user that merely had the id of a demo user before
      const demoUsers = new Map(
        DEMO_USERS.map((user) => [userIds[user.key], user.userName]),
      );
      const keptSessions = sessions
        .filter(
          (session) => demoUsers.get(session.userId) === session.user.userName,
        )
        .map(({ user: _user, ...session }) => session);
      if (keptSessions.length > 0) {
        await tx.session.createMany({ data: keptSessions });
      }

      let teamId = 0;

      // personal spaces, as created by `user.create`
      for (const user of DEMO_USERS) {
        teamId++;
        const createdById = userIds[user.key];
        await tx.team.create({
          data: {
            id: teamId,
            name: user.userName,
            personal: true,
            createdById,
            createdAt: ago(90),
            TeamMember: {
              create: { userId: createdById, role: "OWNER", joinedAt: ago(90) },
            },
          },
        });

        if (user.key === "demo") {
          const templates = await createTemplates(
            tx,
            teamId,
            createdById,
            DEMO_PERSONAL_TEMPLATES,
          );
          await createProcesses(
            tx,
            teamId,
            userIds,
            templates,
            DEMO_PERSONAL_PROCESSES,
          );
        }
      }

      for (const [index, team] of DEMO_TEAMS.entries()) {
        teamId++;
        const ownerId = userIds[team.owner];
        await tx.team.create({
          data: {
            id: teamId,
            name: text(team.name),
            description: text(team.description),
            createdById: ownerId,
            createdAt: ago(80 - index * 10),
            TeamMember: {
              create: [
                { userId: ownerId, role: "OWNER", joinedAt: ago(80) },
                ...team.members.map((member, order) => ({
                  userId: userIds[member.user],
                  role: member.role,
                  joinedAt: ago(70 - order * 5),
                })),
              ],
            },
            TeamInvites: {
              create: (team.invites ?? []).map((user, order) => ({
                userId: userIds[user],
                sentAt: ago(order + 1, 3),
              })),
            },
          },
        });

        const templates = await createTemplates(
          tx,
          teamId,
          ownerId,
          team.templates ?? [],
        );
        await createProcesses(
          tx,
          teamId,
          userIds,
          templates,
          team.processes ?? [],
        );
        await createProjects(tx, teamId, userIds, team.projects ?? []);
      }
    },
    { maxWait: 10_000, timeout: 60_000 },
  );

  log("[DEMO] Demo data has been reset.");
}
