"use client";

import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { type ComponentProps, type FormEvent, useId, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { IconAlertCircle, IconEye, IconEyeOff } from "@tabler/icons-react";

export function LoginForm({ className, ...props }: ComponentProps<"div">) {
  const t = useTranslations("login");
  const router = useRouter();
  const errorId = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      const res = await signIn("credentials", {
        redirect: false,
        username,
        password,
      });

      if (res?.error) {
        setError(t("error"));
        return;
      }

      router.push("/dashboard/teams");
    } catch {
      setError(t("error"));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-8", className)} {...props}>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-muted-foreground text-sm">{t("subtitle")}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-busy={pending}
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
          disabled={pending}
        >
          {pending && (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          )}
          {t("submit")}
        </Button>
      </form>
    </div>
  );
}
