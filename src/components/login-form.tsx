"use client";

import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { type ComponentProps, type FormEvent, useId, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import {
  IconAlertCircle,
  IconArrowRight,
  IconEye,
  IconEyeOff,
  IconShieldCheck,
  IconUser,
} from "@tabler/icons-react";
import type { DemoAccount } from "~/server/demo/config";

export function LoginForm({
  className,
  demoAccounts = [],
  ...props
}: ComponentProps<"div"> & {
  /** Sample accounts offered for one-click sign-in (demo mode only). */
  demoAccounts?: DemoAccount[];
}) {
  const t = useTranslations("login");
  const tCause = useTranslations("errors.cause");
  const router = useRouter();
  const errorId = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // user name of the demo account being signed in, or "" for the form
  const [pending, setPending] = useState<string | null>(null);

  const signInWith = async (
    credentials: { username: string; password: string },
    source: string,
  ) => {
    if (pending !== null) return;

    setPending(source);
    setError(null);

    try {
      const result = await authClient.signIn.credentials(credentials);

      if (result.error) {
        const { status } = result.error;
        // only blame the credentials when the server really rejected them
        setError(
          status === 429
            ? t("rateLimited")
            : status >= 400 && status < 500
              ? t("error")
              : tCause(navigator.onLine ? "server" : "offline"),
        );
        return;
      }

      router.push("/dashboard/home");
    } catch {
      setError(tCause(navigator.onLine ? "network" : "offline"));
    } finally {
      setPending(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void signInWith({ username, password }, "");
  };

  return (
    <div className={cn("flex flex-col gap-8", className)} {...props}>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-muted-foreground text-sm">{t("subtitle")}</p>
      </div>

      {demoAccounts.length > 0 && (
        <DemoAccounts
          accounts={demoAccounts}
          pending={pending}
          onSignIn={(account) =>
            void signInWith(
              { username: account.userName, password: account.password },
              account.userName,
            )
          }
        />
      )}

      <form
        onSubmit={handleSubmit}
        aria-busy={pending !== null}
        className="flex flex-col gap-5"
      >
        <div
          id={errorId}
          role="alert"
          aria-live="assertive"
          className="empty:hidden"
        >
          {error && (
            <p className="border-destructive/30 bg-destructive/5 text-destructive flex gap-2 rounded-lg border px-3 py-2.5 text-sm">
              <IconAlertCircle
                className="mt-px size-4 shrink-0"
                aria-hidden="true"
              />
              {error}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="username">{t("userName")}</Label>
          <Input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            className="h-10"
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">{t("password")}</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="h-10 pr-10"
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              aria-pressed={showPassword}
              aria-controls="password"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md outline-none hover:cursor-pointer focus-visible:ring-[3px]"
            >
              {showPassword ? (
                <IconEyeOff className="size-4" aria-hidden="true" />
              ) : (
                <IconEye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        <Button
          type="submit"
          size="lg"
          className="mt-1 h-10 w-full"
          disabled={pending !== null}
          loading={pending === ""}
        >
          {t("submit")}
        </Button>
      </form>
    </div>
  );
}

function DemoAccounts({
  accounts,
  pending,
  onSignIn,
}: {
  accounts: DemoAccount[];
  pending: string | null;
  onSignIn: (account: DemoAccount) => void;
}) {
  const t = useTranslations("demo");
  const tLogin = useTranslations("login");

  return (
    <section
      aria-labelledby="demo-accounts-title"
      className="flex flex-col gap-4"
    >
      <div className="bg-accent/40 border-accent flex flex-col gap-3 rounded-xl border p-3">
        <div className="flex flex-col gap-0.5 px-1 pt-1">
          <h2
            id="demo-accounts-title"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            {t("login.title")}
            <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-[0.6875rem] leading-none font-semibold tracking-wide uppercase">
              {t("badge")}
            </span>
          </h2>
          <p className="text-muted-foreground text-xs">
            {t("login.description")}
          </p>
        </div>

        <ul className="flex flex-col gap-2">
          {accounts.map((account) => {
            const isAdmin = account.userName === "admin";
            const Icon = isAdmin ? IconShieldCheck : IconUser;
            const busy = pending === account.userName;
            return (
              <li key={account.userName}>
                <button
                  type="button"
                  onClick={() => onSignIn(account)}
                  disabled={pending !== null}
                  aria-label={t("login.signInAs", {
                    userName: account.userName,
                  })}
                  aria-busy={busy}
                  className="group bg-card hover:border-primary/40 focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-lg border p-3 text-left shadow-xs transition-colors outline-none hover:cursor-pointer focus-visible:ring-[3px] disabled:cursor-default disabled:opacity-70"
                >
                  <span
                    aria-hidden="true"
                    className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-md"
                  >
                    <Icon className="size-[1.125rem]" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-medium">
                      {account.userName}
                      <span className="text-muted-foreground font-normal">
                        {" · "}
                        <span className="sr-only">{tLogin("password")}: </span>
                        <code className="font-mono text-xs">
                          {account.password}
                        </code>
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs text-pretty">
                      {isAdmin
                        ? t("login.accounts.admin")
                        : t("login.accounts.demo")}
                    </span>
                  </span>
                  {busy ? (
                    <Loader2Icon
                      className="text-muted-foreground size-4 shrink-0 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <IconArrowRight
                      className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div
        aria-hidden="true"
        className="text-muted-foreground flex items-center gap-3 text-xs"
      >
        <span className="bg-border h-px flex-1" />
        {t("login.manual")}
        <span className="bg-border h-px flex-1" />
      </div>
    </section>
  );
}
