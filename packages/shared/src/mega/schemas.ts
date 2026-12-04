import { z } from 'zod';
import type { MegaColorGroup } from './types.js';

export const MEGA_COLOR_GROUPS: readonly MegaColorGroup[] = [
  'OUTER_LATAM',
  'OUTER_AFRICA',
  'OUTER_SOUTH_ASIA',
  'OUTER_EURASIA',
  'OUTER_EAST_ASIA',
  'OUTER_EUROPE',
  'OUTER_AMERICAS',
  'OUTER_PACIFIC',
  'INNER_GULF',
  'INNER_ALPINE',
  'INNER_TIGER',
  'INNER_SILICON',
  'INNER_SOVEREIGN',
] as const;

export const MegaColorGroupSchema = z.enum(MEGA_COLOR_GROUPS as [MegaColorGroup, ...MegaColorGroup[]]);
export const MegaSpaceIndexSchema = z.number().int().min(0).max(80);

export const MegaChooseRingBridgeSchema = z.object({
  cross: z.boolean(),
});

export const MegaUseBusTicketSchema = z
  .object({
    targetSteps: z.number().int().min(1).max(6).optional(),
    targetHubIndex: MegaSpaceIndexSchema.optional(),
  })
  .refine((d) => d.targetSteps !== undefined || d.targetHubIndex !== undefined, {
    message: 'Must specify targetSteps or targetHubIndex',
  });

export const MegaTeleportTriplesSchema = z.object({
  targetSpaceIndex: MegaSpaceIndexSchema,
});

export const MegaBuildSkyscraperSchema = z.object({
  spaceIndex: MegaSpaceIndexSchema,
});

export const MegaBuildDepotSchema = z.object({
  spaceIndex: MegaSpaceIndexSchema,
});

export const MegaBuyStockSchema = z.object({
  colorGroup: MegaColorGroupSchema,
});

export const MegaPlayActionCardSchema = z.object({
  instanceId: z.string().min(1),
  targetPlayerId: z.string().min(1).optional(),
  targetSpaceIndex: MegaSpaceIndexSchema.optional(),
});

export const LobbyAssignTeamSchema = z.object({
  playerId: z.string().min(1),
  teamId: z.string().min(1).max(24).nullable(),
});
