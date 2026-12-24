"use client";

import * as React from "react";
import { useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Role } from "@prisma/client";
import { api } from "~/trpc/react";
import { Form } from "~/components/ui/form";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAppForm } from "~/components/forms/use-app-form";
import { QueryView } from "~/components/query-view";
import {
  AUDIT_RETENTION_MAX_DAYS,
  DIRECTORY_SYNC_INTERVAL_MAX_HOURS,
  DIRECTORY_SYNC_INTERVAL_MIN_HOURS,
  RATE_LIMIT_MAX_PER_MINUTE,
  settingsSchema,
  WEB_RATE_LIMIT_MIN_PER_MINUTE,
  type Settings,
} from "~/lib/settings";
import { beautifyRole, showErrorToast, showToast } from "~/lib/utils";
import { Panel, Section } from "~/app/dashboard/(admin)/overview/section";
import {
  NumberSetting,
  SelectSetting,
  SwitchSetting,
} from "~/app/dashboard/(admin)/settings/setting-fields";
import { DirectorySyncStatus } from "~/app/dashboard/(admin)/settings/directory-sync-status";
import { AuditRetentionStatus } from "~/app/dashboard/(admin)/settings/audit-retention-status";
import { MailStatus } from "~/app/dashboard/(admin)/settings/mail-status";

export function SettingsForm({
  demo = false,
}: {
  /** Rate limits cannot be changed on demo instances. */
  demo?: boolean;
}) {
  const t = useTranslations("admin.settings");
  const settings = api.settings.get.useQuery();

  return (
    <QueryView
      query={settings}
      errorTitle={t("loadError")}
      loading={<SettingsSkeleton />}
    >
      {(data) => <LoadedSettingsForm settings={data} demo={demo} />}
    </QueryView>
  );
}

/** The section titles are known, only the values are missing. */
export function SettingsSkeleton() {
  const t = useTranslations("admin.settings");
  const sections = [
    { key: "users", rows: 2 },
    { key: "teams", rows: 1 },
    { key: "directory", rows: 4 },
    { key: "audit", rows: 1 },
    { key: "notifications", rows: 2 },
    { key: "rateLimit", rows: 2 },
  ] as const;

  return (
    <div className="flex flex-col gap-10 pb-4" aria-busy="true">
      {sections.map(({ key, rows }) => (
        <Section
          key={key}
          title={t(`${key}.title`)}
          description={t(`${key}.description`)}
        >
          <Panel className="divide-y">
            {Array.from({ length: rows }, (_, index) => (
              <div
                key={index}
                className="flex items-start justify-between gap-8 py-4 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-4 w-full max-w-md" />
                </div>
                <Skeleton className="h-6 w-12 shrink-0" />
              </div>
            ))}
          </Panel>
        </Section>
      ))}
    </div>
  );
}

function LoadedSettingsForm({
  settings,
  demo,
}: {
  settings: Settings;
  demo: boolean;
}) {
  const t = useTranslations();
  const utils = api.useUtils();

  const form = useAppForm({
    schema: settingsSchema,
    defaultValues: settings,
  });
  const { control } = form;
  const { isDirty, isSubmitting } = form.formState;
  const values = useWatch({ control });

  const update = api.settings.update.useMutation({
    onSuccess: async (saved) => {
      form.reset(saved);
      utils.settings.get.setData(undefined, saved);
      await Promise.all([
        utils.settings.status.invalidate(),
        utils.team.canCreate.invalidate(),
      ]);
      showToast(t("admin.settings.saved"));
    },
    onError: (error) => showErrorToast(t, error),
  });

  const onSubmit = form.handleSubmit(async (next) => {
    await update.mutateAsync(next).catch(() => undefined);
  });

  const roleOptions = Object.values(Role).map((role) => ({
    value: role,
    label: beautifyRole(t, role),
  }));
  const syncEnabled = values.directorySyncEnabled === true;

  return (
    <Form {...form}>
      <form
        noValidate
        aria-busy={isSubmitting}
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-10 pb-4"
      >
        <Section
          title={t("admin.settings.users.title")}
          description={t("admin.settings.users.description")}
        >
          <Panel className="divide-y">
            <SwitchSetting
              control={control}
              name="personalTeamOnCreate"
              label={t("admin.settings.users.personalTeam")}
              description={t("admin.settings.users.personalTeamHint")}
            />
            <SelectSetting
              control={control}
              name="defaultRole"
              label={t("admin.settings.users.defaultRole")}
              description={t("admin.settings.users.defaultRoleHint")}
              options={roleOptions}
            />
          </Panel>
        </Section>

        <Section
          title={t("admin.settings.teams.title")}
          description={t("admin.settings.teams.description")}
        >
          <Panel>
            <SelectSetting
              control={control}
              name="teamCreationRole"
              label={t("admin.settings.teams.creationRole")}
              description={t("admin.settings.teams.creationRoleHint")}
              options={[
                {
                  value: Role.USER,
                  label: t("admin.settings.teams.creationRoles.USER"),
                },
                {
                  value: Role.OPERATOR,
                  label: t("admin.settings.teams.creationRoles.OPERATOR"),
                },
                {
                  value: Role.ADMINISTRATOR,
                  label: t("admin.settings.teams.creationRoles.ADMINISTRATOR"),
                },
              ]}
            />
          </Panel>
        </Section>

        <Section
          title={t("admin.settings.directory.title")}
          description={t("admin.settings.directory.description")}
        >
          <Panel className="divide-y">
            <SwitchSetting
              control={control}
              name="directoryAutoProvision"
              label={t("admin.settings.directory.autoProvision")}
              description={t("admin.settings.directory.autoProvisionHint")}
            />
            <SwitchSetting
              control={control}
              name="directorySyncEnabled"
              label={t("admin.settings.directory.syncEnabled")}
              description={t("admin.settings.directory.syncEnabledHint")}
            />
            <NumberSetting
              control={control}
              name="directorySyncIntervalHours"
              label={t("admin.settings.directory.interval")}
              description={t("admin.settings.directory.intervalHint", {
                min: DIRECTORY_SYNC_INTERVAL_MIN_HOURS,
                max: DIRECTORY_SYNC_INTERVAL_MAX_HOURS,
              })}
              unit={t("admin.settings.directory.hours")}
              min={DIRECTORY_SYNC_INTERVAL_MIN_HOURS}
              max={DIRECTORY_SYNC_INTERVAL_MAX_HOURS}
              dimmed={!syncEnabled}
            />
            <SwitchSetting
              control={control}
              name="directorySyncImportUsers"
              label={t("admin.settings.directory.importUsers")}
              description={t("admin.settings.directory.importUsersHint")}
            />
          </Panel>
          <DirectorySyncStatus dirty={isDirty} />
        </Section>

        <Section
          title={t("admin.settings.audit.title")}
          description={t("admin.settings.audit.description")}
        >
          <Panel>
            <NumberSetting
              control={control}
              name="auditRetentionDays"
              label={t("admin.settings.audit.retention")}
              description={t("admin.settings.audit.retentionHint")}
              unit={t("admin.settings.audit.days")}
              min={0}
              max={AUDIT_RETENTION_MAX_DAYS}
            />
          </Panel>
          <AuditRetentionStatus
            retentionDays={settings.auditRetentionDays}
            dirty={isDirty}
          />
        </Section>

        <Section
          title={t("admin.settings.notifications.title")}
          description={t("admin.settings.notifications.description")}
        >
          <Panel className="divide-y">
            <SwitchSetting
              control={control}
              name="emailNotifications"
              label={t("admin.settings.notifications.email")}
              description={t("admin.settings.notifications.emailHint")}
            />
            <SwitchSetting
              control={control}
              name="webhooksEnabled"
              label={t("admin.settings.notifications.webhooks")}
              description={t("admin.settings.notifications.webhooksHint")}
            />
          </Panel>
          <MailStatus />
        </Section>

        <Section
          title={t("admin.settings.rateLimit.title")}
          description={t("admin.settings.rateLimit.description")}
        >
          <Panel className="divide-y">
            <NumberSetting
              control={control}
              name="webRateLimitPerMinute"
              label={t("admin.settings.rateLimit.web")}
              description={t("admin.settings.rateLimit.webHint", {
                min: WEB_RATE_LIMIT_MIN_PER_MINUTE,
              })}
              unit={t("admin.settings.rateLimit.perMinute")}
              min={0}
              max={RATE_LIMIT_MAX_PER_MINUTE}
              disabled={demo}
            />
            <NumberSetting
              control={control}
              name="apiRateLimitPerMinute"
              label={t("admin.settings.rateLimit.api")}
              description={t("admin.settings.rateLimit.apiHint")}
              unit={t("admin.settings.rateLimit.perMinute")}
              min={0}
              max={RATE_LIMIT_MAX_PER_MINUTE}
              disabled={demo}
            />
          </Panel>
          <p className="text-muted-foreground px-1 text-sm">
            {demo
              ? t("demo.rateLimits")
              : t("admin.settings.rateLimit.perInstance")}
          </p>
        </Section>

        <div
          className={
            "bg-background/90 supports-[backdrop-filter]:bg-background/75 sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8"
          }
        >
          <p
            role="status"
            className="text-muted-foreground mr-auto text-sm empty:hidden"
          >
            {isDirty ? t("admin.settings.unsaved") : ""}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={!isDirty || isSubmitting}
            onClick={() => form.reset(settings)}
          >
            {t("admin.settings.discard")}
          </Button>
          <Button type="submit" disabled={!isDirty} loading={isSubmitting}>
            {t("admin.settings.save")}
          </Button>
        </div>
      </form>
    </Form>
  );
}
