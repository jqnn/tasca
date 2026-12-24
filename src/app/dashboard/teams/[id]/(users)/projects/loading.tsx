import { useTranslations } from "next-intl";
import { PageHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";
import { ListSkeleton } from "~/components/list-toolbar";
import { ProjectRowSkeleton } from "~/components/cards/project-row";

export default function ProjectsLoading() {
  const t = useTranslations();
  return (
    <>
      <PageHeader
        title={t("team.navigation.projects")}
        description={t("team.projects.description")}
        actions={<Skeleton className="h-9 w-36" />}
      />
      <Skeleton className="mb-4 h-9 w-full sm:max-w-xs" />
      <ListSkeleton row={<ProjectRowSkeleton />} />
    </>
  );
}
