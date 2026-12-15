import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { LoginForm } from "~/components/login-form";
import { LoginIllustration } from "~/components/login-illustration";
import { BrandLogo } from "~/components/brand/brand-mark";
import { auth } from "~/server/auth";
import { getDemoConfig } from "~/server/demo/config";
import { isSetupComplete } from "~/server/setup";

// depends on the database, never prerender it at build time
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // first start: no schema or no user yet
  if (!(await isSetupComplete())) redirect("/setup");

  const session = await auth();
  if (session?.user?.id) {
    redirect("/dashboard/home");
  }

  const t = await getTranslations("login");
  const demo = getDemoConfig();

  return (
    <div className="grid min-h-svh w-full lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="bg-sidebar relative hidden flex-col justify-between overflow-hidden border-r p-10 lg:flex xl:p-14">
        <BrandLogo markClassName="size-8" />

        <div className="flex flex-col gap-10">
          <p className="font-display max-w-md text-4xl leading-[1.1] font-semibold tracking-tight text-balance xl:text-5xl">
            {t("tagline")}
          </p>
          <LoginIllustration />
        </div>

        <p className="text-muted-foreground max-w-sm text-sm">
          {t("footnote")}
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <BrandLogo className="mb-10 lg:hidden" markClassName="size-8" />
          <LoginForm demoAccounts={demo.enabled ? demo.accounts : []} />
        </div>
      </main>
    </div>
  );
}
