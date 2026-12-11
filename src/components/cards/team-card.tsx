"use client";

import React from "react";
import Link from "next/link";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { TeamListItem } from "~/types/api";

interface PageProps {
  team: TeamListItem;
}

export function TeamCardComponent({ team }: PageProps) {
  const title = team.personal
    ? team.createdBy
      ? (team.createdBy.displayName ?? team.createdBy.userName)
      : "Unbekannt"
    : team.name;

  const description = team.personal ? (
    <>
      <p>persönliches Projekt</p>
      <p>Aufgaben - 0</p>
    </>
  ) : (
    <>
      {team.description ? (
        <p>Beschreibung - {team.description}</p>
      ) : (
        <p>Mitglieder - {team.TeamMember.length}</p>
      )}
      <p>
        Besitzer -&nbsp;
        {team.createdBy &&
          (team.createdBy.displayName ?? team.createdBy.userName)}
      </p>
    </>
  );

  return (
    <Link key={team.id} href={`/dashboard/teams/${team.id}/processes`}>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
      </Card>
    </Link>
  );
}
