/** Message of the tRPC `CONFLICT` error for an email address in use. */
export const EMAIL_TAKEN_MESSAGE =
  "Another user already has this email address.";

export function isEmailTakenError(error: unknown): boolean {
  return error instanceof Error && error.message === EMAIL_TAKEN_MESSAGE;
}

/** Message of the tRPC `BAD_REQUEST` error for a wrong current password. */
export const WRONG_PASSWORD_MESSAGE = "The current password is wrong.";

export function isWrongPasswordError(error: unknown): boolean {
  return error instanceof Error && error.message === WRONG_PASSWORD_MESSAGE;
}

/** Message of the tRPC error after too many wrong current passwords. */
export const PASSWORD_LOCKED_MESSAGE =
  "Too many failed attempts. Try again later.";

export function isPasswordLockedError(error: unknown): boolean {
  return error instanceof Error && error.message === PASSWORD_LOCKED_MESSAGE;
}
