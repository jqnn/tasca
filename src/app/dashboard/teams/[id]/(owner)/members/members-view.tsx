"use client";

import React from "react";
import TeamMembersTable from "~/app/dashboard/teams/[id]/(owner)/members/members-table";
import TeamInvitesTable from "~/app/dashboard/teams/[id]/(owner)/members/invites-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { PageHeader } from "~/components/ui/site-header";
import { Button } from "~/components/ui/button";
import { TransferTeamDialog } from "~/components/navigation/team-navigation";
import { useTeam } from "~/context/TeamProvider";
import { useTranslations } from "next-intl";
import { IconArrowsExchange } from "@tabler/icons-react";

export default function TeamMembersView() {
  const t = useTranslations();
  const { team } = useTeam();
  const [tab, setTab] = React.useState<string>("members");
  const [transferOpen, setTransferOpen] = React.useState(false);

  const members = t("team.navigation.members");
  const invites = t("common.sidebar.invites");

  return (
    <>
      <PageHeader
        title={members}
        description={t("team.members.description")}
        actions={
          !team.personal && (
            <Button variant="outline" onClick={() => setTransferOpen(true)}>
              <IconArrowsExchange aria-hidden="true" />
              {t("team.owner.transfer.menu")}
            </Button>
          )
        }
      />
      {transferOpen && <TransferTeamDialog setOpen={setTransferOpen} />}

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="mb-2">
          <TabsTrigger value="members">{members}</TabsTrigger>
          <TabsTrigger value="invites">{invites}</TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <TeamMembersTable />
        </TabsContent>
        <TabsContent value="invites">
          <TeamInvitesTable />
        </TabsContent>
      </Tabs>
    </>
  );
}
