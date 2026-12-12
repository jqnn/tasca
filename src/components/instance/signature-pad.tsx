"use client";

import React, { useEffect, useId, useRef } from "react";
import SignatureCanvas from "react-signature-canvas";
import { Button } from "~/components/ui/button";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";

type PageProps = {
  defaultValue?: string | null;
  action?: (value: string | undefined) => void;
  disabled: boolean;
};

export default function SignaturePad({
  defaultValue,
  action,
  disabled,
}: PageProps) {
  const t = useTranslations();
  const { resolvedTheme } = useTheme();
  const descriptionId = useId();
  const sigCanvasRef = useRef<SignatureCanvas>(null);
  const penColor = resolvedTheme === "dark" ? "white" : "black";

  useEffect(() => {
    if (defaultValue && sigCanvasRef.current) {
      sigCanvasRef.current.clear();
      sigCanvasRef.current.fromDataURL(defaultValue);
    }
  }, [defaultValue]);

  useEffect(() => {
    if (!disabled) return;
    if (!sigCanvasRef.current) return;
    const canvas = sigCanvasRef.current.getCanvas();
    canvas.style.pointerEvents = "none";
  }, [disabled]);

  const clear = () => {
    sigCanvasRef.current?.clear();
  };

  const save = () => {
    if (!action) return;

    const dataUrl = sigCanvasRef.current?.getCanvas().toDataURL("image/png");
    action(dataUrl);
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <p id={descriptionId} className="text-muted-foreground text-sm">
        {disabled ? t("signature.signed") : t("components.signature.canvas")}
      </p>
      <div className="bg-card relative overflow-hidden rounded-lg border">
        {/* signing line, drawn behind the transparent canvas */}
        <div
          aria-hidden="true"
          className="border-foreground/25 pointer-events-none absolute inset-x-8 bottom-14 border-b border-dashed"
        />
        <SignatureCanvas
          ref={sigCanvasRef}
          penColor={penColor}
          canvasProps={{
            height: 400,
            className: "relative block w-full touch-none",
            role: "img",
            "aria-label": t("signature.text"),
            "aria-describedby": descriptionId,
            "aria-disabled": disabled || undefined,
          }}
        />
      </div>
      {!disabled && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={clear} variant={"outline"}>
            {t("signature.clear")}
          </Button>
          <Button onClick={save} variant={"secondary"}>
            {t("signature.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
