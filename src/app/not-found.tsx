import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "~/components/ui/button";
import { BrandMark } from "~/components/brand/brand-mark";

export default async function NotFoundPage() {
  const t = await getTranslations("errors.404");

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <BrandMark className="text-muted-foreground/40 size-12" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-muted-foreground max-w-sm text-balance">
          {t("message")}
        </p>
      </div>
      <Button asChild>
        <Link href="/">{t("home")}</Link>
      </Button>
    </div>
  );
}
