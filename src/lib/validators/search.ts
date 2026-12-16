import { z } from "zod";
import { SEARCH_QUERY_MAX, SEARCH_QUERY_MIN } from "./limits";

/** Global search across the caller's teams. */
export const searchInput = z.object({
  query: z.string().trim().min(SEARCH_QUERY_MIN).max(SEARCH_QUERY_MAX),
});
