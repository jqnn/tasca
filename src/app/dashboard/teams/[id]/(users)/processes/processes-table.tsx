"use client";

import * as React from "react";
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { Label } from "~/components/ui/label";
import CreateTaskByTemplateDialog from "~/app/dashboard/teams/[id]/(users)/processes/(dialogs)/create-task";
import Spinner from "~/components/ui/spinner";
import { TaskCardComponent } from "~/components/cards/task-card";
import { useTeam } from "~/context/TeamProvider";
import { useTranslations } from "next-intl";
import { Input } from "~/components/ui/input";

export function TeamProcessesTable() {
  const t = useTranslations();
  const team = useTeam();
  const [showModal, setShowModal] = React.useState(false);
  const [showComplete, setShowComplete] = React.useState(false);
  const [filter, setFilter] = React.useState("");

  const router = useRouter();

  const { data, status, fetchNextPage, hasNextPage, isFetchingNextPage } =
    api.instance.findAll.useInfiniteQuery(
      {
        limit: 50,
        teamId: team.team.id,
        completed: showComplete,
      },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      },
    );

  // Load the next page once a sentinel below the list approaches the viewport.
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fetchNextPage().catch(console.error);
        }
      },
      { rootMargin: "0px 0px 300px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [status, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const { data: session } = useSession();
  if (!session) {
    router.push("/");
    return;
  }

  if (status !== "success") {
    return <Spinner />;
  }

  const tasks = data?.pages.flatMap((page) => page.instances) ?? [];

  return (
    <div className={"w-full"}>
      <div className="flex items-center pb-4">
        <Button
          variant="outline"
          className="mr-auto"
          onClick={() => setShowModal(true)}
        >
          {t("common.create")}
        </Button>

        <div className="flex items-center p-4">
          <Input
            className="max-w-md"
            placeholder={t("team.filter.process")}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <div className="flex items-center space-x-2">
          <Switch
            checked={showComplete}
            onCheckedChange={setShowComplete}
            id="completed"
          />
          <Label htmlFor="completed">{t("common.show-finished")}</Label>
        </div>
      </div>

      {tasks && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <TaskCardComponent key={task.id} task={task} filter={filter} />
          ))}
        </div>
      )}

      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      {isFetchingNextPage && <Spinner />}

      {showModal && (
        <CreateTaskByTemplateDialog
          open={showModal}
          setOpen={setShowModal}
          onCreate={(instance) => {
            router.push(
              `/dashboard/teams/${team.team.id}/processes/${instance.id}`,
            );
          }}
        />
      )}
    </div>
  );
}
