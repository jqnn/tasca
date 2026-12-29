"use client";

import * as React from "react";
import SignatureCanvas from "react-signature-canvas";
import { useTranslations } from "next-intl";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { signatureImage } from "~/lib/signature-image";
import { NAME_MAX } from "~/lib/validators/limits";

/**
 * Keeps the resolution of the canvas in step with its size, e.g. when a
 * phone is turned. The library would do so whenever the window resizes, and
 * clear the signature: also when the on-screen keyboard opens.
 */
function useCanvasSize(padRef: React.RefObject<SignatureCanvas | null>) {
  React.useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;
    const canvas = pad.getCanvas();
    let { offsetWidth, offsetHeight } = canvas;
    const observer = new ResizeObserver(() => {
      if (
        canvas.offsetWidth === 0 ||
        (canvas.offsetWidth === offsetWidth &&
          canvas.offsetHeight === offsetHeight)
      ) {
        return;
      }
      ({ offsetWidth, offsetHeight } = canvas);
      const strokes = pad.toData();
      const ratio = Math.max(window.devicePixelRatio, 1);
      canvas.width = offsetWidth * ratio;
      canvas.height = offsetHeight * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.clear();
      if (strokes.length > 0) pad.fromData(strokes);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [padRef]);
}

/**
 * A field to sign in, with the name of the person who signs: often somebody
 * else than the signed-in user, e.g. a colleague who receives a device.
 */
export default function SignaturePad({
  ownName,
  saving,
  onSave,
  onCancel,
}: {
  /** The signed-in user's name, filled in on request. */
  ownName: string;
  saving: boolean;
  onSave: (signature: { value: string; signerName: string }) => void;
  /** Keeps the signature there already is. */
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const nameId = React.useId();
  const nameErrorId = React.useId();
  const hintId = React.useId();
  const padErrorId = React.useId();
  const nameRef = React.useRef<HTMLInputElement>(null);
  const padRef = React.useRef<SignatureCanvas>(null);
  const [name, setName] = React.useState("");
  const [missing, setMissing] = React.useState({ name: false, pad: false });
  useCanvasSize(padRef);

  const save = () => {
    const pad = padRef.current;
    if (!pad) return;
    const next = { name: name.trim() === "", pad: pad.isEmpty() };
    setMissing(next);
    if (next.name) nameRef.current?.focus();
    if (next.name || next.pad) return;
    onSave({
      value: signatureImage(pad.getCanvas()),
      signerName: name.trim(),
    });
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex max-w-md flex-col gap-2">
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3">
          <Label htmlFor={nameId}>{t("signature.name")}</Label>
          {name !== ownName && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-5 px-0"
              onClick={() => {
                setName(ownName);
                setMissing((current) => ({ ...current, name: false }));
              }}
            >
              {t("signature.ownName")}
            </Button>
          )}
        </div>
        <Input
          ref={nameRef}
          id={nameId}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setMissing((current) => ({ ...current, name: false }));
          }}
          aria-invalid={missing.name || undefined}
          aria-describedby={missing.name ? nameErrorId : undefined}
          className="h-10"
        />
        {missing.name && (
          <p id={nameErrorId} role="alert" className="text-destructive text-sm">
            {t("signature.nameMissing")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p id={hintId} className="text-muted-foreground text-sm">
          {t("components.signature.canvas")}
        </p>
        <div
          className={
            missing.pad
              ? "border-destructive bg-card relative overflow-hidden rounded-lg border"
              : "bg-card relative overflow-hidden rounded-lg border"
          }
        >
          {/* signing line, drawn behind the transparent canvas */}
          <div
            aria-hidden="true"
            className="border-foreground/25 pointer-events-none absolute inset-x-8 bottom-12 border-b border-dashed"
          />
          <SignatureCanvas
            ref={padRef}
            // always saved in black; only looks white in dark mode
            penColor="black"
            clearOnResize={false}
            onBegin={() =>
              setMissing((current) => ({ ...current, pad: false }))
            }
            canvasProps={{
              className: "relative block h-60 w-full touch-none dark:invert",
              role: "img",
              "aria-label": t("signature.text"),
              "aria-describedby": missing.pad
                ? `${hintId} ${padErrorId}`
                : hintId,
            }}
          />
        </div>
        {missing.pad && (
          <p id={padErrorId} role="alert" className="text-destructive text-sm">
            {t("signature.missing")}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => padRef.current?.clear()}
        >
          {t("signature.clear")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={saving}
          onClick={save}
        >
          {t("signature.save")}
        </Button>
      </div>
    </div>
  );
}
