import { z } from "zod";
import { TeamRole } from "@prisma/client";
import { id } from "./common";

export const teamMemberKeyInput = z.object({
  userId: id,
  teamId: id,
});

export const updateTeamMemberRoleInput = z.object({
  userId: id,
  teamId: id,
  role: z.nativeEnum(TeamRole),
});
