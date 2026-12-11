"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import type { Role, TeamRole } from "@prisma/client";

interface PageProps {
  team: {
    TeamMember: {
      joinedAt: Date;
      role: TeamRole;
      teamId: number;
      userId: number;
    }[];
    createdBy: {
      authMethodId: number;
      createdAt: Date;
      displayName: string | null;
      id: number;
      password: string | null;
      role: Role;
      userName: string;
    } | null;
  } & {
    createdAt: Date;
    createdById: number | null;
    description: string | null;
    id: number;
    name: string;
    personal: boolean;
  };
}

export function TeamCardComponent({ team }: PageProps) {
  const t = useTranslations();
  const ownerName = team.createdBy
    ? (team.createdBy.displayName ?? team.createdBy.userName)
    : null;

  const title = team.personal ? (ownerName ?? t("common.unknown")) : team.name;

  const description = team.personal ? (
    <>
      <p>{t("team.personal")}</p>
      <p>{t("components.teamCard.tasks", { count: 0 })}</p>
    </>
  ) : (
    <>
      {team.description ? (
        <p>
          {t("components.teamCard.description", {
            description: team.description,
          })}
        </p>
      ) : (
        <p>
          {t("components.teamCard.members", {
            count: team.TeamMember.length,
          })}
        </p>
      )}
      <p>
        {t("components.teamCard.owner", {
          owner: ownerName ?? t("common.unknown"),
        })}
      </p>
    </>
  );

  return (
    <Link key={team.id} href={`/dashboard/teams/${team.id}/processes`}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{title}</h2>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
      </Card>
    </Link>
  );
}
