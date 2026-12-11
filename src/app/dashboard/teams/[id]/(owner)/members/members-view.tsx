"use client";

import React from "react";
import TeamMembersTable from "~/app/dashboard/teams/[id]/(owner)/members/members-table";
import TeamInvitesTable from "~/app/dashboard/teams/[id]/(owner)/members/invites-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { ChildrenHeader, SiteTitle } from "~/components/ui/site-header";
import { useTranslations } from "next-intl";

export default function TeamMembersView() {
  const t = useTranslations();
  const [tab, setTab] = React.useState<string>("members");

  const members = t("team.navigation.members");
  const invites = t("common.sidebar.invites");

  return (
    <>
      <ChildrenHeader>
        <SiteTitle title={tab == "members" ? members : invites} />
      </ChildrenHeader>

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="w-full">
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
