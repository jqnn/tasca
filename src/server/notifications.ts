import "server-only";

import { createTranslator } from "next-intl";
import type { db as appDb } from "~/server/db";
import enMessages from "~/messages/en-US";
import deMessages from "~/messages/de-DE";
import { defaultLocale, locales, type Locale } from "../../i18n/locale";
import { env } from "~/env";
import { getSettings } from "~/server/settings";
import { isMailConfigured, sendMail } from "~/server/mail";
import { processPath, projectTaskPath, stepPath } from "~/lib/links";
import { isStepVisible } from "~/lib/process-fields";

type Db = typeof appDb;

const MESSAGES = { "en-US": enMessages, "de-DE": deMessages } as const;

function localeOf(value: string | null | undefined): Locale {
  return locales.find((locale) => locale === value) ?? defaultLocale;
}

function mailTranslator(locale: Locale) {
  return createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: "mail",
  });
}
type MailTranslator = ReturnType<typeof mailTranslator>;

/** Public origin for links in e-mails; links are left out without `AUTH_URL`. */
function publicOrigin() {
  const configured = env.AUTH_URL ?? env.NEXTAUTH_URL;
  if (!configured) return null;
  try {
    return new URL(configured).origin;
  } catch {
    return null;
  }
}

function link(path: string) {
  const origin = publicOrigin();
  return origin ? `${origin}${path}` : null;
}

/** A calendar day (`@db.Date`, stored as UTC midnight) in the user's language. */
function formatDay(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

type Recipient = {
  id: number;
  userName: string;
  displayName: string | null;
  email: string | null;
  emailNotifications: boolean;
  active: boolean;
  locale: string | null;
};

const recipientSelect = {
  id: true,
  userName: true,
  displayName: true,
  email: true,
  emailNotifications: true,
  active: true,
  locale: true,
} as const;

function canReceive(user: Recipient | null): user is Recipient & {
  email: string;
} {
  return Boolean(user?.active && user.emailNotifications && user.email);
}

/** Whether e-mail notifications are configured and switched on. */
async function mailEnabled(db: Db) {
  if (!isMailConfigured()) return false;
  return (await getSettings(db)).emailNotifications;
}

/** Puts greeting, body lines and footer together. */
function compose(t: MailTranslator, user: Recipient, lines: string[]) {
  return [
    t("greeting", { name: user.displayName ?? user.userName }),
    "",
    ...lines,
    "",
    "-- ",
    t("footer"),
    "",
  ].join("\n");
}

async function deliver(
  user: Recipient & { email: string },
  subject: string,
  text: string,
) {
  await sendMail({ to: user.email, subject: `[tasca] ${subject}`, text });
}

function logFailure(what: string, error: unknown) {
  if (process.env.VITEST) return;
  console.error(
    `[notifications] Could not send ${what}: ${error instanceof Error ? error.message : String(error)}`,
  );
}

/** Display name of a process: template name and its first filled field. */
export function processTitle(process: {
  template: { name: string };
  InstanceField: { value: string; order: number; id: number }[];
}) {
  const first = [...process.InstanceField]
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .find((field) => field.value.trim() !== "");
  return first
    ? `${process.template.name} – ${first.value.trim()}`
    : process.template.name;
}

/**
 * E-mails the assignee of a process that someone else (or a schedule,
 * `actorId` null) assigned to them. Never throws.
 */
export async function notifyProcessAssigned(
  db: Db,
  input: { instanceId: number; actorId: number | null },
) {
  try {
    if (!(await mailEnabled(db))) return;
    const process = await db.instanceTemplate.findUnique({
      where: { id: input.instanceId },
      select: {
        id: true,
        teamId: true,
        dueDate: true,
        scheduleId: true,
        team: { select: { name: true } },
        template: { select: { name: true } },
        assignee: { select: recipientSelect },
        InstanceField: { select: { id: true, value: true, order: true } },
      },
    });
    const user = process?.assignee ?? null;
    if (!process || !canReceive(user) || user.id === input.actorId) return;

    const actor =
      input.actorId === null
        ? null
        : await db.user.findUnique({
            where: { id: input.actorId },
            select: { userName: true, displayName: true },
          });
    const locale = localeOf(user.locale);
    const t = mailTranslator(locale);
    const title = processTitle(process);
    const url = link(processPath(process.teamId, process.id));

    await deliver(
      user,
      t("processAssigned.subject", { process: title }),
      compose(t, user, [
        actor
          ? t("processAssigned.text", {
              actor: actor.displayName ?? actor.userName,
              process: title,
              team: process.team.name,
            })
          : t("processAssigned.textScheduled", {
              process: title,
              team: process.team.name,
            }),
        ...(process.dueDate
          ? [t("due", { date: formatDay(process.dueDate, locale) })]
          : []),
        ...(url ? ["", t("open", { url })] : []),
      ]),
    );
  } catch (error) {
    logFailure("the process assignment e-mail", error);
  }
}

/**
 * E-mails people about the open steps of a process assigned to them, one
 * e-mail per person. Steps that do not apply are left out. Never throws.
 */
export async function notifyStepsAssigned(
  db: Db,
  input: {
    instanceId: number;
    /** Gets no e-mail about what they did themselves; null for a schedule. */
    actorId: number | null;
    /**
     * Only these steps. Without them all steps of a process that was just
     * started, except for the assignee of the whole process, who already
     * knows (see {@link notifyProcessAssigned}).
     */
    stepIds?: number[];
    /** The actor picked the assignee, so the e-mail says who it was. */
    assignedByActor?: boolean;
  },
) {
  try {
    if (!(await mailEnabled(db))) return;
    const process = await db.instanceTemplate.findUnique({
      where: { id: input.instanceId },
      select: {
        id: true,
        teamId: true,
        assigneeId: true,
        team: { select: { name: true } },
        template: { select: { name: true } },
        InstanceField: { select: { id: true, value: true, order: true } },
        InstanceTask: {
          where: {
            status: "OPEN",
            assigneeId: { not: null },
            ...(input.stepIds && { id: { in: input.stepIds } }),
          },
          orderBy: [{ order: "asc" }, { id: "asc" }],
          select: {
            id: true,
            title: true,
            dueDate: true,
            conditionFieldId: true,
            conditionValues: true,
            assignee: { select: recipientSelect },
          },
        },
      },
    });
    if (!process) return;

    type Step = { id: number; title: string; dueDate: Date | null };
    const byUser = new Map<
      number,
      { user: Recipient & { email: string }; steps: Step[] }
    >();
    for (const step of process.InstanceTask) {
      const user = step.assignee;
      if (!canReceive(user) || user.id === input.actorId) continue;
      if (!input.stepIds && user.id === process.assigneeId) continue;
      if (!isStepVisible(step, process.InstanceField)) continue;
      const entry = byUser.get(user.id);
      if (entry) entry.steps.push(step);
      else byUser.set(user.id, { user, steps: [step] });
    }
    if (byUser.size === 0) return;

    const actor =
      input.assignedByActor && input.actorId !== null
        ? await db.user.findUnique({
            where: { id: input.actorId },
            select: { userName: true, displayName: true },
          })
        : null;
    const title = processTitle(process);

    for (const { user, steps } of byUser.values()) {
      const locale = localeOf(user.locale);
      const t = mailTranslator(locale);
      const url = link(stepPath(process.teamId, process.id, steps[0]!.id));
      const values = {
        count: steps.length,
        process: title,
        team: process.team.name,
      };
      await deliver(
        user,
        t("stepsAssigned.subject", { ...values, step: steps[0]!.title }),
        compose(t, user, [
          actor
            ? t("stepsAssigned.textBy", {
                ...values,
                actor: actor.displayName ?? actor.userName,
              })
            : t("stepsAssigned.text", values),
          "",
          ...steps.map((step) =>
            step.dueDate
              ? `- ${t("stepsAssigned.stepDue", {
                  step: step.title,
                  date: formatDay(step.dueDate, locale),
                })}`
              : `- ${step.title}`,
          ),
          ...(url ? ["", t("open", { url })] : []),
        ]),
      ).catch((error) => logFailure("a step assignment e-mail", error));
    }
  } catch (error) {
    logFailure("the step assignment e-mails", error);
  }
}

/** E-mails the editor of a project task that someone else assigned to them. Never throws. */
export async function notifyTaskAssigned(
  db: Db,
  input: { taskId: number; actorId: number },
) {
  try {
    if (!(await mailEnabled(db))) return;
    const task = await db.projectTask.findUnique({
      where: { id: input.taskId },
      select: {
        id: true,
        task: true,
        dueDate: true,
        editor: { select: recipientSelect },
        project: {
          select: {
            id: true,
            name: true,
            teamId: true,
            team: { select: { name: true } },
          },
        },
      },
    });
    const user = task?.editor ?? null;
    if (!task || !canReceive(user) || user.id === input.actorId) return;

    const actor = await db.user.findUnique({
      where: { id: input.actorId },
      select: { userName: true, displayName: true },
    });
    const locale = localeOf(user.locale);
    const t = mailTranslator(locale);
    const url = link(
      projectTaskPath(task.project.teamId, task.project.id, task.id),
    );

    await deliver(
      user,
      t("taskAssigned.subject", { task: task.task }),
      compose(t, user, [
        t("taskAssigned.text", {
          actor: actor ? (actor.displayName ?? actor.userName) : t("someone"),
          task: task.task,
          project: task.project.name,
          team: task.project.team.name,
        }),
        ...(task.dueDate
          ? [t("due", { date: formatDay(task.dueDate, locale) })]
          : []),
        ...(url ? ["", t("open", { url })] : []),
      ]),
    );
  } catch (error) {
    logFailure("the task assignment e-mail", error);
  }
}

/**
 * E-mails the editor of a task about a new comment by someone else. Never
 * throws.
 */
export async function notifyTaskComment(
  db: Db,
  input: { commentId: number; actorId: number },
) {
  try {
    if (!(await mailEnabled(db))) return;
    const comment = await db.taskComment.findUnique({
      where: { id: input.commentId },
      select: {
        body: true,
        user: { select: { userName: true, displayName: true } },
        task: {
          select: {
            id: true,
            task: true,
            editor: { select: recipientSelect },
            project: { select: { id: true, name: true, teamId: true } },
          },
        },
      },
    });
    const user = comment?.task.editor ?? null;
    if (!comment || !canReceive(user) || user.id === input.actorId) return;

    const locale = localeOf(user.locale);
    const t = mailTranslator(locale);
    const author = comment.user
      ? (comment.user.displayName ?? comment.user.userName)
      : t("someone");
    const url = link(
      projectTaskPath(
        comment.task.project.teamId,
        comment.task.project.id,
        comment.task.id,
      ),
    );

    await deliver(
      user,
      t("taskComment.subject", { task: comment.task.task }),
      compose(t, user, [
        t("taskComment.text", {
          author,
          task: comment.task.task,
          project: comment.task.project.name,
        }),
        "",
        ...comment.body.split("\n").map((line) => `> ${line}`),
        ...(url ? ["", t("open", { url })] : []),
      ]),
    );
  } catch (error) {
    logFailure("the comment e-mail", error);
  }
}

/** Sends a test e-mail to `to`; throws when it cannot be sent. */
export async function sendTestMail(to: string, localeName?: string | null) {
  const t = mailTranslator(localeOf(localeName));
  return sendMail({
    to,
    subject: `[tasca] ${t("test.subject")}`,
    text: `${t("test.text")}\n`,
  });
}

/** Entries a section of the digest lists; the rest is only counted. */
const DIGEST_SECTION_MAX = 50;

type DigestItem = {
  dueDate: Date;
  line: (t: MailTranslator, date: string) => string;
  url: string | null;
  /** Nobody is responsible; the recipient manages the team. */
  unassigned: boolean;
};

/**
 * E-mails every user a list of the open processes, steps and project tasks
 * assigned to them that are due today (`today`, UTC midnight of the local
 * day) or overdue. A step without an assignee counts for the assignee of its
 * process. Due processes and steps nobody (active, in the team) is
 * responsible for go to the team's owner and administrators. Returns the
 * number of e-mails sent.
 */
export async function sendDueDigests(db: Db, today: Date) {
  if (!(await mailEnabled(db))) return 0;

  const processSelect = {
    id: true,
    teamId: true,
    assigneeId: true,
    team: { select: { name: true } },
    template: { select: { name: true } },
    InstanceField: { select: { id: true, value: true, order: true } },
  } as const;
  const [processes, steps, tasks] = await Promise.all([
    db.instanceTemplate.findMany({
      where: { status: "OPEN", dueDate: { lte: today } },
      select: { ...processSelect, dueDate: true },
    }),
    db.instanceTask.findMany({
      where: {
        status: "OPEN",
        dueDate: { lte: today },
        instance: { status: "OPEN" },
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        assigneeId: true,
        conditionFieldId: true,
        conditionValues: true,
        instance: { select: processSelect },
      },
    }),
    db.projectTask.findMany({
      where: {
        status: "OPEN",
        dueDate: { lte: today },
        project: { status: "OPEN" },
        editor: {
          active: true,
          emailNotifications: true,
          email: { not: null },
        },
      },
      select: {
        id: true,
        task: true,
        dueDate: true,
        editorId: true,
        project: {
          select: {
            id: true,
            name: true,
            teamId: true,
            team: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const byUser = new Map<number, DigestItem[]>();
  const add = (userId: number, item: DigestItem) => {
    const items = byUser.get(userId);
    if (items) items.push(item);
    else byUser.set(userId, [item]);
  };

  // who can be responsible: active users who (still) belong to the team
  const teamIds = new Set([
    ...processes.map((process) => process.teamId),
    ...steps.map((step) => step.instance.teamId),
  ]);
  const members =
    teamIds.size > 0
      ? await db.teamMember.findMany({
          where: { teamId: { in: [...teamIds] }, user: { active: true } },
          select: { teamId: true, userId: true, role: true },
        })
      : [];
  const isMember = new Set(
    members.map((member) => `${member.teamId}:${member.userId}`),
  );
  /** To the first of `assignees` who can take care of it, else the managers. */
  const addProcessItem = (
    teamId: number,
    assignees: (number | null)[],
    item: Omit<DigestItem, "unassigned">,
  ) => {
    const assignee = assignees.find(
      (userId) => userId !== null && isMember.has(`${teamId}:${userId}`),
    );
    if (assignee != null) {
      add(assignee, { ...item, unassigned: false });
      return;
    }
    for (const member of members) {
      if (member.teamId === teamId && member.role !== "MEMBER") {
        add(member.userId, { ...item, unassigned: true });
      }
    }
  };

  for (const process of processes) {
    const title = processTitle(process);
    addProcessItem(process.teamId, [process.assigneeId], {
      dueDate: process.dueDate!,
      line: (t, date) =>
        t("digest.process", { process: title, team: process.team.name, date }),
      url: link(processPath(process.teamId, process.id)),
    });
  }
  for (const step of steps) {
    const process = step.instance;
    if (!isStepVisible(step, process.InstanceField)) continue;
    const title = processTitle(process);
    addProcessItem(process.teamId, [step.assigneeId, process.assigneeId], {
      dueDate: step.dueDate!,
      line: (t, date) =>
        t("digest.step", {
          step: step.title,
          process: title,
          team: process.team.name,
          date,
        }),
      url: link(stepPath(process.teamId, process.id, step.id)),
    });
  }
  for (const task of tasks) {
    if (task.editorId === null) continue;
    add(task.editorId, {
      dueDate: task.dueDate!,
      line: (t, date) =>
        t("digest.task", {
          task: task.task,
          project: task.project.name,
          team: task.project.team.name,
          date,
        }),
      url: link(projectTaskPath(task.project.teamId, task.project.id, task.id)),
      unassigned: false,
    });
  }
  if (byUser.size === 0) return 0;

  const users = await db.user.findMany({
    where: { id: { in: [...byUser.keys()] } },
    select: recipientSelect,
  });

  let sent = 0;
  for (const user of users) {
    const items = byUser.get(user.id);
    if (!items?.length || !canReceive(user)) continue;
    const locale = localeOf(user.locale);
    const t = mailTranslator(locale);
    const section = (heading: string, list: DigestItem[]) =>
      list.length === 0
        ? []
        : [
            heading,
            ...list
              .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
              .slice(0, DIGEST_SECTION_MAX)
              .flatMap((item) => [
                `- ${item.line(t, formatDay(item.dueDate, locale))}`,
                ...(item.url ? [`  ${item.url}`] : []),
              ]),
            ...(list.length > DIGEST_SECTION_MAX
              ? [t("digest.more", { count: list.length - DIGEST_SECTION_MAX })]
              : []),
            "",
          ];
    const own = items.filter((item) => !item.unassigned);
    const unassigned = items.filter((item) => item.unassigned);

    try {
      await deliver(
        user,
        t("digest.subject", { count: items.length }),
        compose(t, user, [
          ...(own.length > 0
            ? [
                t("digest.intro"),
                "",
                ...section(
                  t("digest.overdue"),
                  own.filter((item) => item.dueDate < today),
                ),
                ...section(
                  t("digest.today"),
                  own.filter((item) => item.dueDate >= today),
                ),
              ]
            : []),
          ...(unassigned.length > 0
            ? [
                t("digest.unassignedIntro"),
                "",
                ...section(t("digest.unassigned"), unassigned),
              ]
            : []),
        ]).replace(/\n\n\n/g, "\n\n"),
      );
      sent += 1;
    } catch (error) {
      logFailure(`the due digest to user ${user.id}`, error);
    }
  }
  return sent;
}
