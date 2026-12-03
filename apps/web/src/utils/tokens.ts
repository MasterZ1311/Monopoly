import type { ColorGroup, TokenId } from '@monopoly/shared';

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
