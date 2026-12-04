import type { ColorGroup, MegaColorGroup, TokenId } from '@monopoly/shared';

export interface TokenMeta {
  id: TokenId;
  label: string;
  emoji: string;
  defaultColor: string;
}

export const TOKEN_META: Record<TokenId, TokenMeta> = {
  TOP_HAT: { id: 'TOP_HAT', label: 'Top Hat', emoji: '🎩', defaultColor: '#3B82F6' },
  RACECAR: { id: 'RACECAR', label: 'Racecar', emoji: '🏎️', defaultColor: '#EF4444' },
  BATTLESHIP: { id: 'BATTLESHIP', label: 'Battleship', emoji: '🚢', defaultColor: '#06B6D4' },
  SCOTTIE_DOG: { id: 'SCOTTIE_DOG', label: 'Scottie Dog', emoji: '🐕', defaultColor: '#F59E0B' },
  THIMBLE: { id: 'THIMBLE', label: 'Thimble', emoji: '🪡', defaultColor: '#8B5CF6' },
  BOOT: { id: 'BOOT', label: 'Boot', emoji: '🥾', defaultColor: '#10B981' },
  WHEELBARROW: { id: 'WHEELBARROW', label: 'Wheelbarrow', emoji: '🛒', defaultColor: '#EC4899' },
  CAT: { id: 'CAT', label: 'Cat', emoji: '🐈', defaultColor: '#F97316' },
  ROCKET: { id: 'ROCKET', label: 'Rocket', emoji: '🚀', defaultColor: '#6366F1' },
  DIAMOND: { id: 'DIAMOND', label: 'Diamond', emoji: '💎', defaultColor: '#14B8A6' },
  CROWN: { id: 'CROWN', label: 'Crown', emoji: '👑', defaultColor: '#EAB308' },
  TRAIN_ENGINE: { id: 'TRAIN_ENGINE', label: 'Locomotive', emoji: '🚂', defaultColor: '#F43F5E' },
};

export const COLOR_GROUP_STYLE: Record<ColorGroup, { hex: string; textHex: string; short: string; label: string }> = {
  BROWN: { hex: '#8B4513', textHex: '#FFFFFF', short: 'BRN', label: 'Brown' },
  LIGHT_BLUE: { hex: '#38BDF8', textHex: '#0F172A', short: 'LBL', label: 'Light Blue' },
  PINK: { hex: '#EC4899', textHex: '#FFFFFF', short: 'PNK', label: 'Pink' },
  ORANGE: { hex: '#F97316', textHex: '#FFFFFF', short: 'ORG', label: 'Orange' },
  RED: { hex: '#DC2626', textHex: '#FFFFFF', short: 'RED', label: 'Red' },
  YELLOW: { hex: '#FACC15', textHex: '#0F172A', short: 'YLW', label: 'Yellow' },
  GREEN: { hex: '#16A34A', textHex: '#FFFFFF', short: 'GRN', label: 'Green' },
  DARK_BLUE: { hex: '#1D4ED8', textHex: '#FFFFFF', short: 'DBL', label: 'Dark Blue' },
};

export const MEGA_COLOR_GROUP_STYLE: Record<
  MegaColorGroup,
  { hex: string; textHex: string; short: string; label: string; ring: 'OUTER' | 'INNER' }
> = {
  OUTER_LATAM: { hex: '#92400E', textHex: '#FFFFFF', short: 'LAT', label: 'LatAm', ring: 'OUTER' },
  OUTER_AFRICA: { hex: '#0EA5E9', textHex: '#0F172A', short: 'AFR', label: 'Africa', ring: 'OUTER' },
  OUTER_SOUTH_ASIA: { hex: '#EC4899', textHex: '#FFFFFF', short: 'SAS', label: 'South Asia', ring: 'OUTER' },
  OUTER_EURASIA: { hex: '#F97316', textHex: '#FFFFFF', short: 'EUR', label: 'Eurasia', ring: 'OUTER' },
  OUTER_EAST_ASIA: { hex: '#EF4444', textHex: '#FFFFFF', short: 'EAS', label: 'East Asia', ring: 'OUTER' },
  OUTER_EUROPE: { hex: '#FACC15', textHex: '#0F172A', short: 'EUP', label: 'Europe', ring: 'OUTER' },
  OUTER_AMERICAS: { hex: '#16A34A', textHex: '#FFFFFF', short: 'AME', label: 'Americas', ring: 'OUTER' },
  OUTER_PACIFIC: { hex: '#2563EB', textHex: '#FFFFFF', short: 'PAC', label: 'Pacific', ring: 'OUTER' },
  INNER_GULF: { hex: '#D97706', textHex: '#FFFFFF', short: 'GLF', label: 'VIP Gulf', ring: 'INNER' },
  INNER_ALPINE: { hex: '#06B6D4', textHex: '#0F172A', short: 'ALP', label: 'VIP Alpine', ring: 'INNER' },
  INNER_TIGER: { hex: '#E11D48', textHex: '#FFFFFF', short: 'TGR', label: 'VIP Tiger', ring: 'INNER' },
  INNER_SILICON: { hex: '#7C3AED', textHex: '#FFFFFF', short: 'SIL', label: 'VIP Silicon', ring: 'INNER' },
  INNER_SOVEREIGN: { hex: '#F59E0B', textHex: '#0F172A', short: 'SOV', label: 'VIP Sovereign', ring: 'INNER' },
};

/**
 * Extracts a 6-character room code from either a raw code ("k7m9p2")
 * or a shareable URL ("https://example.com/room/K7M9P2").
 */
export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = /\/room\/([A-Za-z0-9]{6})(?:[/?#]|$)/i.exec(trimmed);
  if (urlMatch?.[1]) {
    return urlMatch[1].toUpperCase();
  }
  return trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString()}`;
}
