import { z } from 'zod';
import type { UltimateColorGroup } from './types.js';

export const ULTIMATE_COLOR_GROUP_LIST: readonly UltimateColorGroup[] = [
  'OUTER_PINK',
  'OUTER_LIGHT_GREEN',
  'OUTER_LIGHT_YELLOW',
  'OUTER_DARK_GREEN',
  'OUTER_PLUM',
  'OUTER_MUSTARD',
  'OUTER_PEACH',
  'OUTER_CRIMSON',
  'BROWN',
  'LIGHT_BLUE',
  'PINK',
  'ORANGE',
  'RED',
  'YELLOW',
  'GREEN',
  'DARK_BLUE',
  'INNER_SIENNA',
  'INNER_WHITE',
  'INNER_BLACK',
  'INNER_GRAY',
] as const;

export const UltimateColorGroupSchema = z.enum(
  ULTIMATE_COLOR_GROUP_LIST as [UltimateColorGroup, ...UltimateColorGroup[]],
);
export const UltimateSpaceIndexSchema = z.number().int().min(0).max(119);
export const UltimateTrackIdSchema = z.enum(['OUTER', 'MIDDLE', 'INNER']);

export const UltimateChooseTrackSwitchSchema = z.object({
  targetTrack: UltimateTrackIdSchema.nullable(),
});

export const UltimateUseSubwaySchema = z.object({
  targetSpaceIndex: UltimateSpaceIndexSchema,
});

export const UltimatePickAuctionSpaceSchema = z.object({
  spaceIndex: UltimateSpaceIndexSchema,
});

export const UltimateChooseBirthdayGiftSchema = z.object({
  choice: z.enum(['CASH', 'BUS_TICKET']),
});

export const UltimateBuyStockSchema = z.object({
  colorGroup: UltimateColorGroupSchema,
});
