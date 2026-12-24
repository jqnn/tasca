"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";
import {
  IconCopy,
  IconDots,
  IconDownload,
  IconFileImport,
  IconPlayerPause,
  IconPlayerPlay,
  IconTemplate,
} from "@tabler/icons-react";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import CreateTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/create-template";
import CopyTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/copy-template";
import ImportTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/import-template";
import {
  DeactivateTemplateDialog,
  TemplateStatusBadge,
  useActivateTemplate,
} from "~/app/dashboard/teams/[id]/(owner)/templates/template-active";
import { textColumn, dataColumn } from "~/components/table/table";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { useTeam } from "~/context/TeamProvider";
import { notFound, useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useExportTemplate } from "~/app/dashboard/teams/[id]/(owner)/templates/use-export-template";

type TemplateRow = RouterOutputs["template"]["findAll"][number];

function TemplateActions({
  template,
  onCopy,
  onDeactivate,
}: {
  template: TemplateRow;
  onCopy: () => void;
  onDeactivate: () => void;
}) {
  const t = useTranslations();
  const exportTemplate = useExportTemplate();
  const activate = useActivateTemplate();

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("team.templates.actions", { name: template.name })}
          >
            <IconDots aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onCopy}>
            <IconCopy aria-hidden="true" />
            {t("team.templates.copy")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => exportTemplate(template)}>
            <IconDownload aria-hidden="true" />
            {t("team.templates.export")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {template.active ? (
            <DropdownMenuItem onSelect={onDeactivate}>
              <IconPlayerPause aria-hidden="true" />
              {t("team.templates.deactivate.action")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => activate(template.id)}>
              <IconPlayerPlay aria-hidden="true" />
              {t("team.templates.activate.action")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default function TeamTemplatesTable() {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const templates = api.template.findAll.useQuery({
    teamId: teamId,
    includeInactive: true,
  });
  const { data } = templates;
  // deactivated templates after the active ones
  const rows = React.useMemo(
    () => data && [...data].sort((a, b) => Number(b.active) - Number(a.active)),
    [data],
  );
  const [showModal, setShowModal] = React.useState<boolean>(false);
  const [showImport, setShowImport] = React.useState(false);
  const [copying, setCopying] = React.useState<TemplateRow | null>(null);
  const [deactivateId, setDeactivateId] = React.useState<number | null>(null);

  const columns = React.useMemo<ColumnDef<TemplateRow>[]>(
    () => [
      textColumn(
        "name",
        t("common.name"),
        null,
        `/dashboard/teams/${teamId}/templates/:id`,
      ),
      textColumn("description", t("common.description")),
      dataColumn(t("common.state"), (template) => (
        <TemplateStatusBadge active={template.active} />
      )),
      dataColumn(t("common.creator"), (template) =>
        template.createdBy
          ? (template.createdBy.displayName ?? template.createdBy.userName)
          : t("common.unknown"),
      ),
      textColumn("createdAt", t("common.createdAt"), (value) =>
        format.dateTime(value, { dateStyle: "medium", timeStyle: "short" }),
      ),
      {
        id: "actions",
        header: () => (
          <span className="sr-only">{t("common.table.actions")}</span>
        ),
        cell: ({ row }) => (
          <TemplateActions
            template={row.original}
            onCopy={() => setCopying(row.original)}
            onDeactivate={() => setDeactivateId(row.original.id)}
          />
        ),
      },
    ],
    [t, format, teamId],
  );

  if (!team) {
    return notFound();
  }

  return (
    <DataTable
      data={rows}
      query={templates}
      errorTitle={t("team.loadError.templates")}
      columns={columns}
      title={t("team.navigation.templates")}
      description={t("team.templates.description")}
      buttonText={t("team.templates.new")}
      empty={{
        icon: <IconTemplate />,
        title: t("team.templates.empty.title"),
        description: t("team.templates.empty.description"),
      }}
      onButtonClick={() => setShowModal(true)}
      headerActions={
        <Button variant="outline" onClick={() => setShowImport(true)}>
          <IconFileImport aria-hidden="true" />
          {t("team.templates.import")}
        </Button>
      }
    >
      {showModal && (
        <CreateTemplateDialog
          open={showModal}
          setOpen={setShowModal}
          onCreate={() => {
            void utils.template.findAll.invalidate({ teamId: teamId });
          }}
        />
      )}

      {showImport && (
        <ImportTemplateDialog
          open={showImport}
          setOpen={setShowImport}
          onImported={(template) => {
            void utils.template.findAll.invalidate({ teamId });
            router.push(`/dashboard/teams/${teamId}/templates/${template.id}`);
          }}
        />
      )}

      {copying && (
        <CopyTemplateDialog
          template={copying}
          open={true}
          setOpen={(value) => {
            if (!value) setCopying(null);
          }}
          onCopied={(copy) => {
            void utils.template.findAll.invalidate({ teamId: copy.teamId });
          }}
        />
      )}

      {deactivateId !== null && (
        <DeactivateTemplateDialog
          templateId={deactivateId}
          onClose={() => setDeactivateId(null)}
        />
      )}
    </DataTable>
  );
}
