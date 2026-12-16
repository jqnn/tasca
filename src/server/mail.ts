import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { env } from "~/env";

/** Whether an SMTP server is configured (`SMTP_HOST` and `SMTP_FROM`). */
export function isMailConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_FROM);
}

const globalForMail = globalThis as unknown as {
  tascaMailTransport: Transporter | undefined;
};

function transport() {
  globalForMail.tascaMailTransport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? (env.SMTP_SECURE ? 465 : 587),
    secure: env.SMTP_SECURE ?? false,
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" }
      : undefined,
  });
  return globalForMail.tascaMailTransport;
}

export type Mail = {
  to: string;
  subject: string;
  /** Plain text body. */
  text: string;
};

/**
 * Sends a plain text e-mail. Returns `false` without sending when no SMTP
 * server is configured; throws when the server rejects it.
 */
export async function sendMail(mail: Mail) {
  if (!isMailConfigured()) return false;
  await transport().sendMail({ from: env.SMTP_FROM, ...mail });
  return true;
}
