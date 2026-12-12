import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "~/components/ui/button";

export default async function NotFoundPage() {
  const t = await getTranslations("errors.404");

  return (
    <div className="flex h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="mb-4 text-7xl font-bold">404</h1>
      <p className="mb-6 text-xl font-medium opacity-75">{t("message")}</p>
      <Button asChild variant="outline">
        <Link href="/">{t("home")}</Link>
      </Button>
    </div>
  );
}
