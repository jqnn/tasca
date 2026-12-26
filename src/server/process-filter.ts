import "server-only";

import type { Prisma } from "@prisma/client";
import { everyWord, searchWords } from "~/lib/search";
import type { ProcessFilter } from "~/lib/validators";

/**
 * Midnight, in the server's time zone (`TZ`), of the calendar day
 * `YYYY-MM-DD`, or of a day `offset` days later.
 */
function startOfLocalDay(day: string, offset = 0) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date! + offset);
}

/** The condition processes have to meet to match `filter`. */
export function processWhere(
  filter: ProcessFilter,
): Prisma.InstanceTemplateWhereInput {
  const { startedFrom, startedTo } = filter;
  const words = searchWords(filter.query ?? "");
  const person = (word: string) => ({
    OR: [{ displayName: { contains: word } }, { userName: { contains: word } }],
  });

  return {
    teamId: filter.teamId,
    ...(filter.status && { status: filter.status }),
    ...(filter.templateId !== undefined && { templateId: filter.templateId }),
    ...(filter.assigneeId !== undefined && { assigneeId: filter.assigneeId }),
    ...((startedFrom ?? startedTo) && {
      createdAt: {
        ...(startedFrom && { gte: startOfLocalDay(startedFrom) }),
        // up to the end of the last day
        ...(startedTo && { lt: startOfLocalDay(startedTo, 1) }),
      },
    }),
    ...(words.length > 0 && {
      AND: everyWord<Prisma.InstanceTemplateWhereInput>(words, (word) => [
        { template: { name: { contains: word } } },
        { InstanceField: { some: { value: { contains: word } } } },
        { assignee: person(word) },
        { createdBy: person(word) },
      ]),
    }),
  };
}
