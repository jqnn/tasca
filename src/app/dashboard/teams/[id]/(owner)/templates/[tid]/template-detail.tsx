"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { api, type RouterOutputs } from "~/trpc/react";
import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Button } from "~/components/ui/button";
import { PageHeader } from "~/components/ui/site-header";
import {
  IconCopy,
  IconDownload,
  IconEdit,
  IconPlayerPause,
  IconPlayerPlay,
} from "@tabler/icons-react";
import CreateTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/create-template";
import CopyTemplateDialog from "~/app/dashboard/teams/[id]/(owner)/templates/(dialogs)/copy-template";
import { useExportTemplate } from "~/app/dashboard/teams/[id]/(owner)/templates/use-export-template";
import {
  DeactivateTemplateDialog,
  TemplateStatusBadge,
  useActivateTemplate,
} from "~/app/dashboard/teams/[id]/(owner)/templates/template-active";
import TemplateTaskTable from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/tasks-table";
import TemplateFieldsTable from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/fields-table";
import TemplateSchedules from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/schedules";

type Template = NonNullable<RouterOutputs["template"]["find"]>;

export default function TemplateDetail({
  template: initialTemplate,
}: {
  template: Template;
}) {
  // server-rendered data seeds the query cache so invalidations refresh it
  const { data } = api.template.find.useQuery(
    { id: initialTemplate.id },
    { initialData: initialTemplate },
  );
  const template = data ?? initialTemplate;
  const t = useTranslations();
  const [deactivateOpen, setDeactivateOpen] = React.useState(false);
  const activate = useActivateTemplate();
  const [tab, setTab] = React.useState<string>("fields");
  const [editOpen, setEditOpen] = React.useState(false);
  const [copyOpen, setCopyOpen] = React.useState(false);
  const exportTemplate = useExportTemplate();
  const utils = api.useUtils();

  const router = useRouter();

  return (
    <>
      <PageHeader
        back={{
          href: `/dashboard/teams/${template.teamId}/templates`,
          label: t("team.navigation.templates"),
        }}
        title={template.name}
        description={
          <>
            {template.description && <p>{template.description}</p>}
            {template.needsSignature && (
              <p>{t("team.templates.needsSignature")}</p>
            )}
            {!template.active && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <TemplateStatusBadge active={false} />
                {t("team.templates.inactiveNotice")}
              </p>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <IconEdit aria-hidden="true" />
              {t("team.templates.edit")}
            </Button>
            <Button variant="outline" onClick={() => setCopyOpen(true)}>
              <IconCopy aria-hidden="true" />
              {t("team.templates.copy")}
            </Button>
            <Button variant="outline" onClick={() => exportTemplate(template)}>
              <IconDownload aria-hidden="true" />
              {t("team.templates.export")}
            </Button>
            {template.active ? (
              <Button variant="outline" onClick={() => setDeactivateOpen(true)}>
                <IconPlayerPause aria-hidden="true" />
                {t("team.templates.deactivate.action")}
              </Button>
            ) : (
              <Button variant="outline" onClick={() => activate(template.id)}>
                <IconPlayerPlay aria-hidden="true" />
                {t("team.templates.activate.action")}
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList>
          <TabsTrigger value="fields">
            {t("components.templates.fields")}
          </TabsTrigger>
          <TabsTrigger value="tasks">
            {t("components.templates.tasks")}
          </TabsTrigger>
          <TabsTrigger value="schedules">
            {t("components.templates.schedules")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="fields">
          <TemplateFieldsTable
            templateId={template.id}
            fields={template.TemplateField ?? []}
          />
        </TabsContent>
        <TabsContent value="tasks">
          <TemplateTaskTable
            templateId={template.id}
            teamId={template.teamId}
            tasks={template.TemplateTask ?? []}
            fields={template.TemplateField ?? []}
          />
        </TabsContent>
        <TabsContent value="schedules">
          <TemplateSchedules
            templateId={template.id}
            teamId={template.teamId}
            fields={template.TemplateField ?? []}
            active={template.active}
          />
        </TabsContent>
      </Tabs>

      {editOpen && (
        <CreateTemplateDialog
          template={template}
          open={editOpen}
          setOpen={setEditOpen}
          onCreate={() => {
            void utils.template.find.invalidate({ id: template.id });
          }}
        />
      )}

      {copyOpen && (
        <CopyTemplateDialog
          template={template}
          open={copyOpen}
          setOpen={setCopyOpen}
          onCopied={(copy) => {
            void utils.template.findAll.invalidate({ teamId: copy.teamId });
            if (copy.teamId === template.teamId) {
              router.push(
                `/dashboard/teams/${copy.teamId}/templates/${copy.id}`,
              );
            }
          }}
        />
      )}

      {deactivateOpen && (
        <DeactivateTemplateDialog
          templateId={template.id}
          onClose={() => setDeactivateOpen(false)}
        />
      )}
    </>
  );
}
