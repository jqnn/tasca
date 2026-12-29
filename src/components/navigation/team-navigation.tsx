"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "~/context/SessionProvider";
import { useTranslations } from "next-intl";
import {
  IconArrowsExchange,
  IconDots,
  IconLogout,
  IconSettings,
  IconTrash,
} from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { ConfirmDeleteDialog } from "~/components/dialogs/delete-dialog";
import { TeamOwnerDialog } from "~/components/dialogs/team-owner-dialog";
import { useTeam } from "~/context/TeamProvider";
import { cn } from "~/lib/utils";

/** Section tabs of a team, shown as the second row of the team header. */
export function TeamTabs({ teamId }: { teamId: number }) {
  const t = useTranslations();
  const pathname = usePathname();
  // provided by the team layout (loaded on the server)
  const { userRole: role } = useTeam();
  const base = `/dashboard/teams/${teamId}`;

  const tabs = [
    { href: `${base}/overview`, label: t("team.navigation.overview") },
    { href: `${base}/processes`, label: t("team.navigation.processes") },
    { href: `${base}/projects`, label: t("team.navigation.projects") },
    { href: `${base}/time`, label: t("team.navigation.time") },
    ...(role === "OWNER" || role === "ADMINISTRATOR"
      ? [
          { href: `${base}/templates`, label: t("team.navigation.templates") },
          { href: `${base}/webhooks`, label: t("team.navigation.webhooks") },
        ]
      : []),
    ...(role === "OWNER"
      ? [{ href: `${base}/members`, label: t("team.navigation.members") }]
      : []),
  ];

  return (
    <nav
      aria-label={t("components.navigation.team")}
      className="-mb-px flex [scrollbar-width:none] gap-1 overflow-x-auto px-2 lg:px-4"
    >
      {tabs.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "focus-visible:ring-ring/50 relative flex h-10 shrink-0 items-center rounded-t-md px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px]",
              "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors",
              active
                ? "text-foreground after:bg-primary"
                : "text-muted-foreground hover:text-foreground after:bg-transparent",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Lets the owner hand the team over to another member. */
export function TransferTeamDialog({
  setOpen,
}: {
  setOpen: (open: boolean) => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { team } = useTeam();
  const utils = api.useUtils();
  const members = api.teamMember.findAll.useQuery({ id: team.id });
  const mutation = api.teamMember.transferOwnership.useMutation();

  return (
    <TeamOwnerDialog
      title={t("team.owner.transfer.title")}
      description={t("team.owner.transfer.description")}
      submitLabel={t("team.owner.transfer.action")}
      team={team.name}
      candidates={(members.data ?? [])
        .filter((member) => member.role !== "OWNER" && member.user.active)
        .map((member) => member.user)}
      query={members}
      setOpen={setOpen}
      onSubmit={async (userId) => {
        await mutation.mutateAsync({ teamId: team.id, userId });
        void utils.teamMember.invalidate();
        void utils.team.invalidate();
        // the members page is for the owner only; the new role comes with
        // the team's layout
        router.push(`/dashboard/teams/${team.id}/overview`);
        router.refresh();
      }}
    />
  );
}

/** Team-level actions (leave or delete), tucked away behind a menu. */
export function TeamActionsMenu({ teamId }: { teamId: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [transferOpen, setTransferOpen] = React.useState(false);
  const { team, userRole: role } = useTeam();
  const { data: session } = useSession();

  const deleteMutation = api.team.delete.useMutation();
  const removeMutation = api.teamMember.remove.useMutation();

  if (!session) return null;

  const isOwner = role === "OWNER";
  const actionLabel = isOwner
    ? t("components.navigation.deleteTeam")
    : t("components.navigation.leaveTeam");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            aria-label={t("components.navigation.teamActions")}
            title={t("components.navigation.teamActions")}
          >
            <IconDots aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {isOwner && (
            <DropdownMenuItem asChild>
              <Link href={`/dashboard/teams/${teamId}/members`}>
                <IconSettings aria-hidden="true" />
                {t("components.navigation.manageMembers")}
              </Link>
            </DropdownMenuItem>
          )}
          {isOwner && !team.personal && (
            <DropdownMenuItem onSelect={() => setTransferOpen(true)}>
              <IconArrowsExchange aria-hidden="true" />
              {t("team.owner.transfer.menu")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setConfirmOpen(true)}
          >
            {isOwner ? (
              <IconTrash aria-hidden="true" />
            ) : (
              <IconLogout aria-hidden="true" />
            )}
            {actionLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {transferOpen && <TransferTeamDialog setOpen={setTransferOpen} />}

      {confirmOpen &&
        (isOwner ? (
          <ConfirmDeleteDialog
            data={{ id: teamId }}
            mutation={deleteMutation}
            open={confirmOpen}
            setOpen={setConfirmOpen}
            confirmLabel={actionLabel}
            mutationMessages={{
              loading: "team.navigation.delete",
              success: "team.navigation.deleted",
            }}
            onDelete={() => {
              router.push("/dashboard/teams");
            }}
          />
        ) : (
          <ConfirmDeleteDialog
            data={{ teamId: teamId, userId: Number(session.user.id) }}
            mutation={removeMutation}
            open={confirmOpen}
            setOpen={setConfirmOpen}
            confirmLabel={actionLabel}
            mutationMessages={{
              loading: "team.navigation.leave",
              success: "team.navigation.leaved",
            }}
            onDelete={() => {
              router.push("/dashboard/teams");
            }}
          />
        ))}
    </>
  );
}
