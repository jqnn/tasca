import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";
import { userRouter } from "~/server/api/routers/user";
import { authMethodRouter } from "~/server/api/routers/auth-method";
import { templateRouter } from "~/server/api/routers/template";
import { templateTaskRouter } from "~/server/api/routers/template-task";
import { templateFieldRouter } from "~/server/api/routers/template-field";
import { instanceRouter } from "~/server/api/routers/instances";
import { processScheduleRouter } from "~/server/api/routers/process-schedule";
import { teamRouter } from "~/server/api/routers/team";
import { teamInvitesRouter } from "~/server/api/routers/team-invites";
import { teamMemberRouter } from "~/server/api/routers/team-members";
import { teamProjectsRouter } from "~/server/api/routers/team-projects";
import { adminRouter } from "~/server/api/routers/admin";
import { settingsRouter } from "~/server/api/routers/settings";
import { homeRouter } from "~/server/api/routers/home";
import { apiKeysRouter } from "~/server/api/routers/api-keys";
import { webhookRouter } from "~/server/api/routers/webhook";
import { taskCommentRouter } from "~/server/api/routers/task-comment";
import { timeReportRouter } from "~/server/api/routers/time-report";
import { searchRouter } from "~/server/api/routers/search";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  user: userRouter,
  authMethod: authMethodRouter,
  template: templateRouter,
  templateTask: templateTaskRouter,
  templateField: templateFieldRouter,
  instance: instanceRouter,
  processSchedule: processScheduleRouter,
  team: teamRouter,
  teamMember: teamMemberRouter,
  teamInvites: teamInvitesRouter,
  teamProjects: teamProjectsRouter,
  admin: adminRouter,
  settings: settingsRouter,
  home: homeRouter,
  apiKeys: apiKeysRouter,
  webhook: webhookRouter,
  taskComment: taskCommentRouter,
  timeReport: timeReportRouter,
  search: searchRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
