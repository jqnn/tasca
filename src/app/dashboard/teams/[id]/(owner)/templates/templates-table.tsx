"use client";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";

import { api, type RouterOutputs } from "~/trpc/react";
import { DataTable } from "~/components/table/data-table";
import CreateTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/create-template";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { textColumn, dataColumn } from "~/components/table/table";
import TableActions from "~/components/table/table-actions";
import Spinner from "~/components/ui/spinner";
import { useTeam } from "~/context/TeamProvider";
import { notFound } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";

type TemplateRow = RouterOutputs["template"]["findAll"][number];

export default function TeamTemplatesTable() {
  const t = useTranslations();
  const format = useFormatter();
  const team = useTeam();
  const teamId = team.team.id;
  const utils = api.useUtils();
  const { data, status } = api.template.findAll.useQuery({
    teamId: teamId,
  });
  const [showModal, setShowModal] = React.useState<boolean>(false);
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const deleteMutation = api.template.delete.useMutation();

  const columns = React.useMemo<ColumnDef<TemplateRow>[]>(
    () => [
      textColumn(
        "name",
        t("common.name"),
        null,
        `/dashboard/teams/${teamId}/templates/:id`,
      ),
      textColumn("description", t("common.description")),
      dataColumn(t("common.creator"), (template) =>
        template.createdBy
          ? (template.createdBy.displayName ?? template.createdBy.userName)
          : t("common.unknown"),
      ),
      textColumn("createdAt", t("common.createdAt"), (value) =>
        format.dateTime(value, { dateStyle: "medium", timeStyle: "short" }),
      ),
      TableActions(t("common.table.actions"), null, (id) => setDeleteId(id)),
    ],
    [t, format, teamId],
  );

  if (!team) {
    return notFound();
  }

  if (status !== "success") {
    return <Spinner />;
  }

  return (
    <DataTable
      data={data}
      columns={columns}
      title={t("team.navigation.templates")}
      description={t("team.templates.description")}
      buttonText={t("team.templates.new")}
      emptyText={t("team.templates.empty")}
      onButtonClick={() => setShowModal(true)}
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

      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          data={{ id: deleteId }}
          onDelete={() => {
            utils.template.findAll.setData({ teamId: teamId }, (old) =>
              old?.filter((item) => item.id !== deleteId),
            );
          }}
          mutation={deleteMutation}
        />
      )}
    </DataTable>
  );
}
