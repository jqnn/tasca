import { Skeleton } from "~/components/ui/skeleton";

export default function TeamLoading() {
  return (
    <div className="flex w-full flex-col gap-4" aria-busy="true">
      <div className="flex w-full items-center justify-between gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-9 w-24" />
      </div>
      <Skeleton className="h-10 w-full" />
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  );
}
