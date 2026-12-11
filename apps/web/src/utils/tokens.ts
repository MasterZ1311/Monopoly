import type { ColorGroup, GameMode, MegaColorGroup, TokenId, UltimateColorGroup } from '@monopoly/shared';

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
  ANCHOR: { id: 'ANCHOR', label: 'Anchor', emoji: '⚓', defaultColor: '#0EA5E9' },
  PLANE: { id: 'PLANE', label: 'Jet Plane', emoji: '✈️', defaultColor: '#A855F7' },
  TROPHY: { id: 'TROPHY', label: 'Trophy', emoji: '🏆', defaultColor: '#F59E0B' },
  KEY: { id: 'KEY', label: 'Golden Key', emoji: '🗝️', defaultColor: '#22C55E' },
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
  OUTER_LATAM: { hex: '#92400E', textHex: '#FFFFFF', short: 'GOA', label: 'Konkan & Goa', ring: 'OUTER' },
  OUTER_AFRICA: { hex: '#0EA5E9', textHex: '#0F172A', short: 'KER', label: 'Kerala Coast', ring: 'OUTER' },
  OUTER_SOUTH_ASIA: { hex: '#EC4899', textHex: '#FFFFFF', short: 'SOU', label: 'Southern Arc', ring: 'OUTER' },
  OUTER_EURASIA: { hex: '#F97316', textHex: '#FFFFFF', short: 'CEN', label: 'Central India', ring: 'OUTER' },
  OUTER_EAST_ASIA: { hex: '#EF4444', textHex: '#FFFFFF', short: 'RAJ', label: 'Royal Rajasthan', ring: 'OUTER' },
  OUTER_EUROPE: { hex: '#FACC15', textHex: '#0F172A', short: 'NOR', label: 'Gujarat & North', ring: 'OUTER' },
  OUTER_AMERICAS: { hex: '#16A34A', textHex: '#FFFFFF', short: 'TEC', label: 'Tech Capitals', ring: 'OUTER' },
  OUTER_PACIFIC: { hex: '#2563EB', textHex: '#FFFFFF', short: 'MET', label: 'Mega Metros', ring: 'OUTER' },
  INNER_GULF: { hex: '#D97706', textHex: '#FFFFFF', short: 'HER', label: 'VIP Heritage', ring: 'INNER' },
  INNER_ALPINE: { hex: '#06B6D4', textHex: '#0F172A', short: 'HIL', label: 'VIP Hill Stations', ring: 'INNER' },
  INNER_TIGER: { hex: '#E11D48', textHex: '#FFFFFF', short: 'FIN', label: 'VIP Financial', ring: 'INNER' },
  INNER_SILICON: { hex: '#7C3AED', textHex: '#FFFFFF', short: 'ENCL', label: 'VIP Enclaves', ring: 'INNER' },
  INNER_SOVEREIGN: { hex: '#F59E0B', textHex: '#0F172A', short: 'CRN', label: 'VIP Crown', ring: 'INNER' },
};

export const ULTIMATE_COLOR_GROUP_STYLE: Record<
  UltimateColorGroup,
  { hex: string; textHex: string; short: string; label: string; track: 'OUTER' | 'MIDDLE' | 'INNER' }
> = {
  OUTER_PINK: { hex: '#F472B6', textHex: '#0F172A', short: 'DEL', label: 'Old Delhi', track: 'OUTER' },
  OUTER_LIGHT_GREEN: { hex: '#86EFAC', textHex: '#0F172A', short: 'KOC', label: 'Kochi & Goa', track: 'OUTER' },
  OUTER_LIGHT_YELLOW: { hex: '#FEF08A', textHex: '#0F172A', short: 'PUN', label: 'Pune Deccan', track: 'OUTER' },
  OUTER_DARK_GREEN: { hex: '#15803D', textHex: '#FFFFFF', short: 'CHN', label: 'Chennai Coast', track: 'OUTER' },
  OUTER_PLUM: { hex: '#6B21A8', textHex: '#FFFFFF', short: 'HYD', label: 'Hyderabad', track: 'OUTER' },
  OUTER_MUSTARD: { hex: '#CA8A04', textHex: '#FFFFFF', short: 'JAI', label: 'Pink City Jaipur', track: 'OUTER' },
  OUTER_PEACH: { hex: '#FB923C', textHex: '#0F172A', short: 'KOL', label: 'Kolkata East', track: 'OUTER' },
  OUTER_CRIMSON: { hex: '#B91C1C', textHex: '#FFFFFF', short: 'NCR', label: 'NCR & Bandra', track: 'OUTER' },
  BROWN: { hex: '#8B4513', textHex: '#FFFFFF', short: 'BRN', label: 'Old Bazaar', track: 'MIDDLE' },
  LIGHT_BLUE: { hex: '#38BDF8', textHex: '#0F172A', short: 'LBL', label: 'Ahmedabad', track: 'MIDDLE' },
  PINK: { hex: '#EC4899', textHex: '#FFFFFF', short: 'PNK', label: 'Lucknow & Agra', track: 'MIDDLE' },
  ORANGE: { hex: '#F97316', textHex: '#FFFFFF', short: 'ORG', label: 'Chandigarh', track: 'MIDDLE' },
  RED: { hex: '#DC2626', textHex: '#FFFFFF', short: 'RED', label: 'Bengaluru', track: 'MIDDLE' },
  YELLOW: { hex: '#FACC15', textHex: '#0F172A', short: 'YLW', label: 'New Delhi', track: 'MIDDLE' },
  GREEN: { hex: '#16A34A', textHex: '#FFFFFF', short: 'GRN', label: 'Mumbai Coastal', track: 'MIDDLE' },
  DARK_BLUE: { hex: '#1D4ED8', textHex: '#FFFFFF', short: 'DBL', label: 'South Mumbai', track: 'MIDDLE' },
  INNER_SIENNA: { hex: '#D97706', textHex: '#FFFFFF', short: 'NIL', label: 'Inner Nilgiris', track: 'INNER' },
  INNER_WHITE: { hex: '#E2E8F0', textHex: '#0F172A', short: 'KSH', label: 'Inner Heritage', track: 'INNER' },
  INNER_BLACK: { hex: '#1E293B', textHex: '#FFFFFF', short: 'PAL', label: 'Inner Palaces', track: 'INNER' },
  INNER_GRAY: { hex: '#64748B', textHex: '#FFFFFF', short: 'LUT', label: 'Inner Capital', track: 'INNER' },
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

export function currencyForMode(mode?: GameMode): '$' | '₹' {
  return mode === 'MEGA' ? '₹' : '$';
}

export function formatMoney(amount: number, currencySymbol = '$'): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}${currencySymbol}${Math.abs(amount).toLocaleString()}`;
}
