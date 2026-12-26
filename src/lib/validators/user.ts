import { z } from "zod";
import { Role } from "@prisma/client";
import {
  avatarDataUrl,
  displayName,
  email,
  id,
  password,
  userName,
  userNameLookup,
} from "./common";
import { PASSWORD_MAX, SEARCH_QUERY_MAX, SEARCH_TAKE_MAX } from "./limits";

export const userExistsInput = z.object({ userName: userNameLookup });

export const createUserInput = z.object({
  userName,
  displayName,
  role: z.nativeEnum(Role),
  authMethod: id,
  password: password.nullable(),
  /** Only kept for local users; directory users get theirs from LDAP/AD. */
  email: email.nullable().default(null),
});
export type CreateUserInput = z.infer<typeof createUserInput>;

export const updateUserRoleInput = z.object({
  id,
  role: z.nativeEnum(Role),
});

export const setUserActiveInput = z.object({
  id,
  active: z.boolean(),
});

/** Email address of a local user; null removes it. */
export const updateUserEmailInput = z.object({
  id,
  email: email.nullable(),
});

/** The caller's own password; the current one proves it is really them. */
export const changePasswordInput = z.object({
  // not the rules for new passwords: older ones may not follow them
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: password,
});

/** New password an administrator gives a local user. */
export const resetPasswordInput = z.object({ id, password });

/** The caller's own profile picture; null removes it. */
export const updateProfileImageInput = z.object({
  image: avatarDataUrl.nullable(),
});

export const searchUsersInput = z.object({
  query: z.string().trim().min(1).max(SEARCH_QUERY_MAX),
  take: z.number().int().min(1).max(SEARCH_TAKE_MAX).default(10),
});
export type SearchUsersInput = z.input<typeof searchUsersInput>;

/** First administrator, created on the setup page. Always a local account. */
export const setupAdminInput = z.object({
  userName,
  displayName,
  password,
  email,
});
export type SetupAdminInput = z.infer<typeof setupAdminInput>;
