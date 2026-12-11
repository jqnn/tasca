import { z } from "zod";
import { InstanceStatus } from "@prisma/client";
import { description, id, name, task } from "./common";

export const findProjectsInput = z.object({
  teamId: id,
  completed: z.boolean(),
});

export const createProjectInput = z.object({
  name,
  description: description.optional(),
  teamId: id,
});
export type CreateProjectInput = z.infer<typeof createProjectInput>;

export const createProjectTaskInput = z.object({
  task,
  description,
  projectId: id,
});
export type CreateProjectTaskInput = z.infer<typeof createProjectTaskInput>;

export const updateProjectStateInput = z.object({
  id,
  value: z.nativeEnum(InstanceStatus),
});

export const updateProjectTaskStateInput = z.object({
  id,
  value: z.boolean(),
});

export const updateProjectTaskEditorInput = z.object({
  id,
  editorId: id,
});
