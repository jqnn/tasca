"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { IconPencil } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import type { ProcessDetail } from "~/types/api";
import { useSession } from "~/context/SessionProvider";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useRefreshProcess } from "~/components/instance/use-refresh-process";
import { personName } from "~/components/instance/process-people";
import { showErrorToast, showToast } from "~/lib/utils";

// react-signature-canvas is heavy and browser-only: load it on demand.
const SignaturePad = dynamic(
  () => import("~/components/instance/signature-pad"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-96 w-full rounded-lg" />,
  },
);

/**
 * The signature of a process that needs one: a field to sign in or, once it
 * is given, the signature with who signed and when.
 */
export default function ProcessSignature({
  process,
  signature,
}: {
  process: ProcessDetail;
  signature: NonNullable<ProcessDetail["Signature"]>;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: session } = useSession();
  const refresh = useRefreshProcess();
  const [signingAgain, setSigningAgain] = React.useState(false);
  const open = process.status === "OPEN";

  const mutation = api.instance.updateSignature.useMutation({
    onSuccess: async () => {
      showToast(t("signature.updated.title"), t("signature.updated.message"));
      // pending until the process shows the signature
      await refresh(process.id);
      setSigningAgain(false);
    },
    onError: (error) => showErrorToast(t, error),
  });

  if (open && (signature.signature === null || signingAgain)) {
    return (
      <SignaturePad
        ownName={session?.user.displayName ?? session?.user.userName ?? ""}
        saving={mutation.isPending}
        onSave={({ value, signerName }) =>
          mutation.mutate({ id: signature.id, value, signerName })
        }
        onCancel={
          signature.signature === null
            ? undefined
            : () => setSigningAgain(false)
        }
      />
    );
  }

  if (signature.signature === null) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-8 text-center text-sm">
        {t("signature.none")}
      </p>
    );
  }

  const dateTime = (date: Date) =>
    format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
  const { signerName, signedAt, signedBy } = signature;
  const account = signedBy ? personName(signedBy) : null;

  return (
    <div className="flex flex-col items-start gap-3">
      <figure className="bg-card w-full rounded-lg border">
        <div className="p-4">
          <Image
            src={signature.signature}
            alt={
              signerName
                ? t("signature.of", { name: signerName })
                : t("signature.text")
            }
            width={360}
            height={120}
            // a data URL: nothing for the image optimizer to fetch
            unoptimized
            // older signatures are white when they were given in dark mode
            className="h-auto max-h-40 w-auto max-w-full brightness-0 dark:invert"
          />
        </div>
        {/* signatures from before tasca stored it have no time */}
        {signedAt && (
          <figcaption className="text-muted-foreground border-t px-4 py-3 text-sm">
            {signerName
              ? t("signature.signedBy", {
                  name: signerName,
                  date: dateTime(signedAt),
                })
              : t("signature.signedAt", { date: dateTime(signedAt) })}
            {account && account !== signerName && (
              <> {t("signature.savedBy", { name: account })}</>
            )}
          </figcaption>
        )}
      </figure>
      {process.changedAfterSigning && (
        <p className="border-signal/40 bg-signal-soft/60 w-full rounded-lg border px-4 py-3 text-sm">
          {t("signature.changedSince", {
            date: dateTime(process.changedAfterSigning),
          })}{" "}
          {open && t("signature.signAgainHint")}
        </p>
      )}
      {open && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setSigningAgain(true)}
        >
          <IconPencil aria-hidden="true" />
          {t("signature.signAgain")}
        </Button>
      )}
    </div>
  );
}
