"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { api, type RouterOutputs } from "~/trpc/react";
import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Button } from "~/components/ui/button";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import TemplateTaskTable from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/tasks-table";
import TemplateFieldsTable from "~/app/dashboard/teams/[id]/(owner)/templates/[tid]/fields-table";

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
  const [deleteId, setDeleteId] = React.useState<number | null>(null);
  const [tab, setTab] = React.useState<string>("fields");

  const router = useRouter();

  const deleteMutation = api.template.delete.useMutation();

  return (
    <>
      <h1 className={"mr-auto mb-4 font-bold"}>{template.name}</h1>
      <div className="flex w-full pb-4">
        <Button variant="destructive" onClick={() => setDeleteId(template.id)}>
          {t("common.delete")}
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="w-full">
          <TabsTrigger value="fields">
            {t("components.templates.fields")}
          </TabsTrigger>
          <TabsTrigger value="tasks">
            {t("components.templates.tasks")}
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
            tasks={template.TemplateTask ?? []}
          />
        </TabsContent>
      </Tabs>

      {deleteId !== null && (
        <ConfirmDeleteDialog
          open={true}
          setOpen={(value) => {
            if (value) return;
            setDeleteId(null);
          }}
          data={{ id: deleteId ?? 0 }}
          onDelete={() =>
            router.push(`/dashboard/teams/${template.teamId}/templates`)
          }
          mutation={deleteMutation}
        />
      )}
    </>
  );
}
