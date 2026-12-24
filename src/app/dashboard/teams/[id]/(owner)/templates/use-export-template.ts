"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { api } from "~/trpc/react";
import { downloadFile, safeFileName } from "~/lib/download";
import { showErrorToast } from "~/lib/utils";

/** Downloads a template as a JSON file that can be imported again. */
export function useExportTemplate() {
  const t = useTranslations();
  const utils = api.useUtils();

  return React.useCallback(
    (template: { id: number; name: string }) => {
      void utils.template.export
        .fetch({ id: template.id }, { staleTime: 0 })
        .then((data) =>
          downloadFile(
            `${safeFileName(template.name, "template")}.template.json`,
            `${JSON.stringify(data, null, 2)}\n`,
            "application/json",
          ),
        )
        .catch((error: unknown) => showErrorToast(t, error));
    },
    [t, utils],
  );
}
