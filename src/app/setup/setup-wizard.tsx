"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2Icon } from "lucide-react";
import { IconAlertTriangle, IconRefresh } from "@tabler/icons-react";
import { authClient } from "~/lib/auth-client";
import { Button } from "~/components/ui/button";
import { Form } from "~/components/ui/form";
import { TextField } from "~/components/forms/text-field";
import { PasswordField } from "~/components/forms/password-field";
import { createZodErrorMap } from "~/components/forms/error-map";
import {
  passwordSchema,
  requiredEmailSchema,
  userNameSchema,
} from "~/components/forms/schemas";
import { DISPLAY_NAME_MAX, EMAIL_MAX } from "~/lib/validators/limits";
import type { SetupStep } from "~/server/setup";
import {
  type SetupActionResult,
  type SetupError,
  retrySetupAction,
  setupAdminAction,
} from "~/app/setup/actions";

type Failure = { error: SetupError; output?: string };

/**
 * The setup page's card: the administrator form, or what keeps the server
 * from getting there (database not reachable, migrations not applied).
 */
export function SetupWizard({ step }: { step: SetupStep }) {
  return (
    <section className="bg-card rounded-xl border p-5 shadow-xs sm:p-6">
      {step.step === "unreachable" && <UnreachableStep code={step.code} />}
      {step.step === "foreign" && <ForeignStep />}
      {step.step === "incomplete" && <IncompleteStep missing={step.missing} />}
      {step.step === "database" && <DatabaseStep failed={step.failed} />}
      {step.step === "demo" && <DemoStep />}
      {step.step === "admin" && <AdminStep />}
    </section>
  );
}

function StepHeading({
  title,
  description,
}: {
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="font-display text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {description && (
        <p className="text-muted-foreground text-sm text-pretty">
          {description}
        </p>
      )}
    </div>
  );
}

function Problem({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="border-destructive/30 bg-destructive/5 flex gap-3 rounded-lg border px-3 py-3 text-sm"
    >
      <IconAlertTriangle
        className="text-destructive mt-px size-4 shrink-0"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-destructive font-medium">{title}</p>
        {children && (
          <div className="text-muted-foreground text-pretty">{children}</div>
        )}
      </div>
    </div>
  );
}

/** The migration error, collapsed. */
function Output({ output }: { output?: string }) {
  const t = useTranslations("setup");
  if (!output) return null;
  return (
    <details className="text-sm">
      <summary className="text-muted-foreground hover:text-foreground cursor-pointer select-none">
        {t("output")}
      </summary>
      <pre className="bg-muted mt-2 max-h-72 overflow-auto rounded-lg p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {output}
      </pre>
    </details>
  );
}

function FailureMessage({ failure }: { failure: Failure | null }) {
  const t = useTranslations("setup");
  if (!failure) return null;
  return (
    <div className="flex flex-col gap-3">
      <Problem title={t(`errors.${failure.error}`)} />
      <Output output={failure.output} />
    </div>
  );
}

/**
 * Retries what the server start could not finish (migrations, demo data)
 * and moves on to the next step.
 */
function RetryButton({
  label,
  variant = "outline",
}: {
  label?: string;
  variant?: "outline" | "default";
}) {
  const t = useTranslations("setup");
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [failure, setFailure] = React.useState<Failure | null>(null);

  const run = async () => {
    setPending(true);
    setFailure(null);
    let result: SetupActionResult;
    try {
      result = await retrySetupAction();
    } catch {
      result = { ok: false, error: "unknown" };
    }
    if (!result.ok) {
      setFailure(result);
      setPending(false);
      return;
    }
    if (result.step.step === "done") {
      router.replace("/");
    } else {
      router.refresh();
    }
    setPending(false);
  };

  return (
    <>
      <FailureMessage failure={failure} />
      <Button
        type="button"
        variant={variant}
        className="self-start"
        disabled={pending}
        onClick={() => void run()}
      >
        {pending ? (
          <Loader2Icon className="animate-spin" aria-hidden="true" />
        ) : (
          <IconRefresh aria-hidden="true" />
        )}
        {label ?? t("retry")}
      </Button>
    </>
  );
}

const KNOWN_CONNECTION_ERRORS = ["P1000", "P1001", "P1003"] as const;

function UnreachableStep({ code }: { code: string | null }) {
  const t = useTranslations("setup");
  const known = KNOWN_CONNECTION_ERRORS.find((value) => value === code);

  return (
    <div className="flex flex-col gap-5">
      <StepHeading title={t("unreachable.title")} />
      <Problem
        title={
          known ? t(`unreachable.codes.${known}`) : t("unreachable.generic")
        }
      >
        <p>{t("unreachable.hint")}</p>
        {code && (
          <p className="mt-1 font-mono text-xs">
            {t("unreachable.code", { code })}
          </p>
        )}
      </Problem>
      <RetryButton />
    </div>
  );
}

function ForeignStep() {
  const t = useTranslations("setup");
  return (
    <div className="flex flex-col gap-5">
      <StepHeading title={t("foreign.title")} />
      <Problem title={t("foreign.problem")}>
        <p>{t("foreign.hint")}</p>
      </Problem>
      <RetryButton />
    </div>
  );
}

function IncompleteStep({ missing }: { missing: string[] }) {
  const t = useTranslations("setup");
  return (
    <div className="flex flex-col gap-5">
      <StepHeading title={t("incomplete.title")} />
      <Problem title={t("incomplete.problem")}>
        <p>{t("incomplete.hint")}</p>
        <ul className="mt-1 font-mono text-xs">
          {missing.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </Problem>
      <RetryButton />
    </div>
  );
}

function DatabaseStep({ failed }: { failed: string[] }) {
  const t = useTranslations("setup");
  return (
    <div className="flex flex-col gap-5">
      <StepHeading title={t("database.title")} />
      {failed.length > 0 ? (
        <Problem title={t("database.failedProblem")}>
          <p>{t("database.failedHint")}</p>
          <ul className="mt-1 font-mono text-xs">
            {failed.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </Problem>
      ) : (
        <Problem title={t("database.problem")}>
          <p>{t("database.hint")}</p>
        </Problem>
      )}
      <RetryButton />
    </div>
  );
}

function DemoStep() {
  const t = useTranslations("setup");
  return (
    <div className="flex flex-col gap-5">
      <StepHeading
        title={t("demo.title")}
        description={t("demo.description")}
      />
      <RetryButton label={t("demo.submit")} variant="default" />
    </div>
  );
}

function AdminStep() {
  const t = useTranslations();
  const router = useRouter();
  const errorMap = React.useMemo(() => createZodErrorMap(t), [t]);
  const [failure, setFailure] = React.useState<Failure | null>(null);
  // true from a successful submit until the next page has loaded
  const [leaving, setLeaving] = React.useState(false);

  const schema = React.useMemo(
    () =>
      z
        .object({
          userName: userNameSchema,
          displayName: z.string().trim().max(DISPLAY_NAME_MAX),
          email: requiredEmailSchema,
          password: passwordSchema,
          passwordConfirm: z.string(),
        })
        .refine((value) => value.password === value.passwordConfirm, {
          path: ["passwordConfirm"],
          message: t("setup.admin.passwordMismatch"),
        }),
    [t],
  );

  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema, { error: errorMap }),
    defaultValues: {
      userName: "admin",
      displayName: "Administrator",
      email: "",
      password: "",
      passwordConfirm: "",
    },
  });
  const { control } = form;
  const { isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    let result: SetupActionResult;
    try {
      result = await setupAdminAction({
        userName: values.userName,
        displayName: values.displayName,
        email: values.email,
        password: values.password,
      });
    } catch {
      result = { ok: false, error: "unknown" };
    }
    if (!result.ok) {
      setFailure(result);
      return;
    }

    // sign the new administrator in right away
    setLeaving(true);
    const signIn = await authClient.signIn
      .credentials({ username: values.userName, password: values.password })
      .catch(() => null);
    router.replace(signIn && !signIn.error ? "/dashboard/home" : "/");
  });
  const busy = isSubmitting || leaving;

  return (
    <Form {...form}>
      <form
        noValidate
        aria-busy={busy}
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-5"
      >
        <StepHeading
          title={t("setup.admin.title")}
          description={t("setup.admin.description")}
        />

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            control={control}
            name="userName"
            label={t("forms.user.userName")}
            description={t("forms.user.userNameHint")}
            autoComplete="username"
            required
          />
          <TextField
            control={control}
            name="displayName"
            label={t("forms.user.displayName")}
            autoComplete="name"
            maxLength={DISPLAY_NAME_MAX}
          />
        </div>
        <TextField
          control={control}
          name="email"
          type="email"
          label={t("forms.user.email")}
          description={t("setup.admin.emailHint")}
          autoComplete="email"
          maxLength={EMAIL_MAX}
          required
        />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <PasswordField
            control={control}
            name="password"
            label={t("forms.user.password")}
            description={t("forms.user.passwordHint")}
            required
          />
          <PasswordField
            control={control}
            name="passwordConfirm"
            label={t("setup.admin.passwordConfirm")}
            required
          />
        </div>

        <FailureMessage failure={failure} />

        <Button type="submit" size="lg" className="self-start" disabled={busy}>
          {busy && <Loader2Icon className="animate-spin" aria-hidden="true" />}
          {t("setup.admin.submit")}
        </Button>
      </form>
    </Form>
  );
}
