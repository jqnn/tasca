import { PageBody, SiteHeader } from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";

/** Until it is known which page opens; its own `loading.tsx` takes over. */
export default function DashboardLoading() {
  return (
    <>
      <SiteHeader>
        <Skeleton className="h-4 w-32" />
      </SiteHeader>
      <PageBody>
        <div aria-busy="true" className="flex flex-col gap-3 pt-1">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </PageBody>
    </>
  );
}
