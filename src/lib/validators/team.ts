import { z } from "zod";
import { description, id, idString, name } from "./common";

export const teamIdInput = z.object({ id });

/** `team.findAll` – the member's user id as string (legacy shape). */
export const findTeamsForUserInput = z.object({ id: idString });

export const createTeamInput = z.object({
  name,
  description: description.nullable(),
});
export type CreateTeamInput = z.infer<typeof createTeamInput>;
