/** Message of the tRPC `CONFLICT` error for an email address in use. */
export const EMAIL_TAKEN_MESSAGE =
  "Another user already has this email address.";

export function isEmailTakenError(error: unknown): boolean {
  return error instanceof Error && error.message === EMAIL_TAKEN_MESSAGE;
}
