import { type NextRequest } from "next/server";
import { db } from "~/server/db";
import { handleApiRequest } from "~/server/rest/handler";

/** REST API, authenticated with API keys. See `src/server/rest`. */
export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ path: string[] }> };

async function handler(request: NextRequest, { params }: RouteParams) {
  const { path } = await params;
  return handleApiRequest(request, path, { db });
}

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
};
