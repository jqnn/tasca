import { Skeleton } from "~/components/ui/skeleton";

export default function TeamLoading() {
  return (
    <div className="flex w-full flex-col gap-6" aria-busy="true">
      <div className="flex w-full items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="divide-y rounded-lg border">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-center gap-6 px-4 py-4">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
            <Skeleton className="hidden h-1.5 w-48 sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
