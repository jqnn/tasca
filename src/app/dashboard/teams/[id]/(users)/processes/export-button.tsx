"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { IconFileSpreadsheet } from "@tabler/icons-react";
import { api, type RouterInputs } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { useTeam } from "~/context/TeamProvider";
import { downloadFile, safeFileName } from "~/lib/download";
import { PROCESS_EXPORT_COLUMNS, processesCsv } from "~/lib/process-export";
import { localIsoDate } from "~/lib/project-status";
import { beautifyProcessStatus } from "~/lib/utils";
import { PROCESS_EXPORT_MAX } from "~/lib/validators/limits";

/** Saves all processes that match the filters as a CSV file. */
export function ProcessExportButton({
  input,
  disabled,
}: {
  input: RouterInputs["instance"]["export"];
  disabled: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { team } = useTeam();
  const utils = api.useUtils();
  const [exporting, setExporting] = React.useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { processes, truncated } = await utils.instance.export.fetch(
        input,
        // always the current state, also when exporting twice
        { staleTime: 0 },
      );
      const headers = Object.fromEntries(
        PROCESS_EXPORT_COLUMNS.map((column) => [
          column,
          t(`team.processes.csv.${column}`),
        ]),
      ) as Record<(typeof PROCESS_EXPORT_COLUMNS)[number], string>;
      downloadFile(
        `${safeFileName(`${team.name} ${t("team.navigation.processes")}`)}_${localIsoDate()}.csv`,
        processesCsv(processes, {
          locale,
          headers,
          status: (status) => beautifyProcessStatus(t, status),
        }),
        "text/csv;charset=utf-8",
      );
      if (truncated) {
        toast.warning(
          t("team.processes.exportTruncated", { max: PROCESS_EXPORT_MAX }),
          { duration: 10_000 },
        );
      }
    } catch {
      toast.error(t("team.time.exportError"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      loading={exporting}
      onClick={() => void exportCsv()}
      title={t("team.processes.exportHint")}
    >
      <IconFileSpreadsheet aria-hidden="true" />
      {t("team.time.export")}
    </Button>
  );
}
