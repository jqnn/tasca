import { TRPCError } from "@trpc/server";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { getLocale, getTranslations } from "next-intl/server";
import { type NextRequest } from "next/server";
import { createCaller } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import {
  buildProcessReport,
  processPdfFileName,
} from "~/server/pdf/process-report";
import { renderProcessPdf } from "~/server/pdf/process-pdf";
import { id as idSchema } from "~/lib/validators";

/** PDF of a process for signed-in team members (the process page's button). */
export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const parsed = idSchema.safeParse(Number((await params).id));
  if (!parsed.success) return new Response("Not found", { status: 404 });

  try {
    const ctx = await createTRPCContext({ headers: request.headers });
    const process = await createCaller(ctx).instance.find({ id: parsed.data });
    if (!process) return new Response("Not found", { status: 404 });

    const report = buildProcessReport(
      process,
      await getTranslations(),
      await getLocale(),
    );
    const pdf = await renderProcessPdf(report);
    const fileName = processPdfFileName(process);

    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof TRPCError) {
      return new Response(error.code, {
        status: getHTTPStatusCodeFromError(error),
      });
    }
    throw error;
  }
}
