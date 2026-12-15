import { type Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { BrandLogo } from "~/components/brand/brand-mark";
import { getSetupStep } from "~/server/setup";
import { isDemoMode } from "~/server/demo/config";
import { SetupWizard } from "~/app/setup/setup-wizard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("setup");
  return { title: t("metaTitle") };
}

/**
 * First start: creates the first administrator. The server applies the
 * migrations on start; this page only shows when that did not work.
 * Closed for good once a user exists.
 */
export default async function SetupPage() {
  const step = await getSetupStep();
  if (step.step === "done") redirect("/");

  const t = await getTranslations("setup");
  const demo = isDemoMode();

  return (
    <main className="flex min-h-svh flex-col items-center px-4 py-10 sm:px-6 sm:py-16">
      <div className="flex w-full max-w-xl flex-col gap-10">
        <BrandLogo markClassName="size-8" />

        <header className="flex flex-col gap-2">
          <p className="text-primary text-xs font-semibold tracking-widest uppercase">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {t("title")}
          </h1>
          <p className="text-muted-foreground text-pretty">
            {demo ? t("descriptionDemo") : t("description")}
          </p>
        </header>

        <SetupWizard step={step} />
      </div>
    </main>
  );
}
