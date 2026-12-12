import type { Messages } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { type Locale, resolveLocale } from "./locale";

export { defaultLocale, locales, type Locale } from "./locale";

const messageLoaders = {
  "en-US": () => import("~/messages/en-US"),
  "de-DE": () => import("~/messages/de-DE"),
} satisfies Record<Locale, () => Promise<{ default: Messages }>>; // a locale missing keys fails to compile

export default getRequestConfig(async () => {
  const locale = resolveLocale((await headers()).get("accept-language"));
  const { default: messages } = await messageLoaders[locale]();

  return { locale, messages };
});
