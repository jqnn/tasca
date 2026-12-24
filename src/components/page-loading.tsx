import type { ReactNode } from "react";
import {
  PageBody,
  PageHeader,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import { Skeleton } from "~/components/ui/skeleton";

/** Stands in for a title that is part of the data, e.g. a project's name. */
export function TitleSkeleton() {
  return (
    <span className="flex h-8 items-center">
      <Skeleton className="h-6 w-56 max-w-full" />
    </span>
  );
}

/**
 * A page of the dashboard while it opens. What is known already (the title in
 * the top bar) is shown right away, only `children` consists of placeholders.
 */
export function PageLoading({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <>
      <SiteHeader>
        <SiteTitle title={title} as="p" />
      </SiteHeader>
      <PageBody className={className}>{children}</PageBody>
    </>
  );
}

/** Rows of a table whose columns are not known yet. */
export function TableSkeleton({
  columns,
  rows = 4,
}: {
  columns: number;
  rows?: number;
}) {
  return (
    <div className="divide-y rounded-lg border" aria-busy="true">
      {Array.from({ length: rows + 1 }, (_, row) => (
        <div
          key={row}
          className={
            row === 0
              ? "flex h-10 items-center gap-6 px-3"
              : "flex h-13 items-center gap-6 px-3"
          }
        >
          {Array.from({ length: columns }, (_, column) => (
            <div key={column} className="flex-1">
              <Skeleton
                className={row === 0 ? "h-3 w-16" : "h-4 w-full max-w-28"}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A template, process or project: back link, name and its sections. */
export function DetailLoading({
  back,
  children,
}: {
  back: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="w-full" aria-busy="true">
      <PageHeader
        back={back}
        title={<TitleSkeleton />}
        description={
          <span className="flex h-5 items-center">
            <Skeleton className="h-3.5 w-72 max-w-full" />
          </span>
        }
      />
      <div className="flex flex-col gap-10">{children}</div>
    </div>
  );
}
