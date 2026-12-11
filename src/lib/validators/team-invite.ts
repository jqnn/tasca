import { z } from "zod";
import { id, idString } from "./common";

/** `teamInvites.findUsers` – the invited user's id as string (legacy shape). */
export const findInvitesForUserInput = z.object({ id: idString });

export const createTeamInviteInput = z.object({
  userId: id,
  teamId: id,
});
export type CreateTeamInviteInput = z.infer<typeof createTeamInviteInput>;
