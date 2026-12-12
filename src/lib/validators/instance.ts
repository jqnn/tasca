import { z } from "zod";
import { InstanceStatus } from "@prisma/client";
import { fieldValue, id, signatureDataUrl } from "./common";

export const findInstancesInput = z.object({
  teamId: id,
  completed: z.boolean(),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: id.nullish(),
});

export const createInstanceInput = z.object({
  teamId: id,
  templateId: id,
});
export type CreateInstanceInput = z.infer<typeof createInstanceInput>;

export const updateInstanceStateInput = z.object({
  id,
  value: z.nativeEnum(InstanceStatus),
});

export const updateInstanceValueInput = z.object({
  id,
  value: fieldValue,
});

export const updateInstanceTaskStateInput = z.object({
  id,
  value: z.boolean(),
});

export const updateSignatureInput = z.object({
  id,
  value: signatureDataUrl,
});
