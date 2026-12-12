import { z } from "zod";
import { Role } from "@prisma/client";
import { displayName, id, password, userName, userNameLookup } from "./common";
import { SEARCH_QUERY_MAX, SEARCH_TAKE_MAX } from "./limits";

export const userExistsInput = z.object({ userName: userNameLookup });

export const createUserInput = z.object({
  userName,
  displayName,
  role: z.nativeEnum(Role),
  authMethod: id,
  password: password.nullable(),
});
export type CreateUserInput = z.infer<typeof createUserInput>;

export const updateUserRoleInput = z.object({
  id,
  role: z.nativeEnum(Role),
});

export const searchUsersInput = z.object({
  query: z.string().trim().min(1).max(SEARCH_QUERY_MAX),
  take: z.number().int().min(1).max(SEARCH_TAKE_MAX).default(10),
});
export type SearchUsersInput = z.input<typeof searchUsersInput>;
