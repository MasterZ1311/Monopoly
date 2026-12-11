import { z } from 'zod';
import { MEGA_VARIANTS, TOKEN_IDS } from '../types/common.js';

export const TokenIdSchema = z.enum(TOKEN_IDS);
export const MegaVariantSchema = z.enum(MEGA_VARIANTS);
export const HexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color');

export const SpaceIndexSchema = z.number().int().min(0).max(39);
export const AnyBoardSpaceIndexSchema = z.number().int().min(0).max(119);

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/, 'Invalid room code');

const RoomSettingsBaseSchema = z.object({
  mode: z.enum(['CLASSIC', 'MEGA']),
  megaVariant: MegaVariantSchema,
  maxPlayers: z.number().int().min(2).max(16),
  isPrivate: z.boolean(),
  startingCash: z.number().int().min(500).max(50000),
  auctionsEnabled: z.boolean(),
  freeParkingPot: z.boolean(),
  doubleGoOnExactLanding: z.boolean(),
  collectRentInJail: z.boolean(),
  evenBuildRule: z.boolean(),
  unlimitedBuildings: z.boolean(),
  incomeTaxMode: z.enum(['flat_200', 'choice_10_percent']),
  luxuryTaxAmount: z.union([z.literal(75), z.literal(100)]),
  turnTimerSeconds: z.number().int().min(0).max(300),
  timeBankSeconds: z.number().int().min(0).max(600),
  auctionTimerSeconds: z.number().int().min(5).max(30),
  botTakeoverOnDisconnect: z.boolean(),
  doubleRentOnFullSet: z.boolean(),
  randomizeTurnOrder: z.boolean(),
  spectatorsAllowed: z.boolean(),
  chatEnabled: z.boolean(),
});

export const RoomSettingsSchema = RoomSettingsBaseSchema.extend({
  mode: z.enum(['CLASSIC', 'MEGA']).default('CLASSIC'),
  megaVariant: MegaVariantSchema.default('POLYGON_81'),
});

export const PartialRoomSettingsSchema = RoomSettingsBaseSchema.partial();

export const CreateRoomBodySchema = z.object({
  hostName: z.string().trim().min(1).max(24),
  token: TokenIdSchema,
  colorHex: HexColorSchema.optional(),
  password: z.string().min(1).max(64).optional(),
  settings: PartialRoomSettingsSchema.optional(),
});

export const RoomJoinPayloadSchema = z.object({
  code: RoomCodeSchema,
  name: z.string().trim().min(1).max(24),
  token: TokenIdSchema,
  colorHex: HexColorSchema.optional(),
  password: z.string().min(1).max(64).optional(),
});

export const RoomRejoinPayloadSchema = z.object({
  code: RoomCodeSchema,
  playerId: z.string().min(1),
  playerToken: z.string().min(1),
});

export const RoomSpectatePayloadSchema = z.object({
  code: RoomCodeSchema,
});

export const LobbyUpdateSettingsPayloadSchema = z.object({
  settings: PartialRoomSettingsSchema,
});

export const LobbySelectTokenPayloadSchema = z.object({
  token: TokenIdSchema,
  colorHex: HexColorSchema.optional(),
});

export const LobbySelectColorPayloadSchema = z.object({
  colorHex: HexColorSchema,
});

export const LobbyToggleReadyPayloadSchema = z.object({
  ready: z.boolean(),
});

export const LobbyAddBotPayloadSchema = z.object({
  difficulty: z.enum(['EASY', 'BALANCED']),
  name: z.string().trim().min(1).max(24).optional(),
});

export const LobbyRemovePlayerPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
});

export const LobbyToggleLockPayloadSchema = z.object({
  locked: z.boolean(),
});

export const LobbyTransferHostPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
});

export const GameKickPlayerPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
  mode: z.enum(['BANKRUPT', 'CONVERT_TO_BOT']),
});

export const REACTION_EMOJIS = ['😂', '😭', '😡', '🔥', '💸', '🤝', '🎲', '👑'] as const;
export const RoomReactionPayloadSchema = z.object({
  emoji: z.enum(REACTION_EMOJIS),
});

export const EmptyPayloadSchema = z.object({});

export const ChooseIncomeTaxPayloadSchema = z.object({
  choice: z.enum(['FLAT_200', 'TEN_PERCENT']),
});

export const AuctionBidPayloadSchema = z.object({
  amount: z.number().int().positive(),
});

export const SpaceIndexPayloadSchema = z.object({
  spaceIndex: SpaceIndexSchema,
});

export const JailUseCardPayloadSchema = z.object({
  deck: z.enum(['CHANCE', 'COMMUNITY_CHEST']),
});

export const TradeBundleSchema = z.object({
  cash: z.number().int().min(0),
  propertyIndices: z.array(SpaceIndexSchema),
  getOutOfJailChance: z.boolean(),
  getOutOfJailChest: z.boolean(),
});

export const TradeProposePayloadSchema = z.object({
  toPlayerId: z.string().min(1),
  offer: TradeBundleSchema,
  request: TradeBundleSchema,
});

export const TradeRespondPayloadSchema = z.object({
  tradeId: z.string().min(1),
  decision: z.enum(['ACCEPT', 'REJECT', 'CANCEL', 'COUNTER']),
  counterOffer: z
    .object({
      offer: TradeBundleSchema,
      request: TradeBundleSchema,
    })
    .optional(),
});

export const TimerGiftTimePayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
});

export const ChatSendPayloadSchema = z.object({
  text: z.string().trim().min(1).max(240),
});

export function createActionEnvelopeSchema<T extends z.ZodTypeAny>(payloadSchema: T) {
  return z.object({
    actionId: z.string().min(1),
    expectedVersion: z.number().int().nonnegative().optional(),
    payload: payloadSchema,
  });
}
