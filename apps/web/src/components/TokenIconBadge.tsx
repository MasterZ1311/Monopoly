import type { TokenId } from '@monopoly/shared';
import { TOKEN_META } from '../utils/tokens';

interface TokenGlyphProps {
  token: TokenId;
  className?: string;
}

/**
 * Crisp inline vector silhouette for every board token (replaces Unicode emojis).
 */
export function TokenGlyph({ token, className = 'h-4 w-4' }: TokenGlyphProps) {
  switch (token) {
    case 'TOP_HAT':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7 5h10l-1 10H8L7 5zm-3 11h16v2.5H4V16z" />
        </svg>
      );
    case 'RACECAR':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 13l3-4h7l3 2.5h4.5c.8 0 1.5.7 1.5 1.5v2H2v-2h1zm3.5 3.5a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zm11 0a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4z" />
        </svg>
      );
    case 'BATTLESHIP':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M9 5h3v3h3l1.5 3.5H22l-2.5 5.5H4.5L2 11.5h4.5L8 8h1V5z" />
        </svg>
      );
    case 'SCOTTIE_DOG':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M16 4l2 2.5h3v3.5l-2 .5v2.5h-2.5v6h-2.5v-4H9v4H6.5v-6L4 12v-2l3 1h7l.5-4.5L16 4z" />
        </svg>
      );
    case 'THIMBLE':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 7a4 4 0 018 0l2 12H6L8 7zm-2 13h12v1.5H6V20z" />
        </svg>
      );
    case 'BOOT':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7 4h6v9l5 1.5c1.2.4 2 1.5 2 2.8V19H5v-2.5l2-1.5V4z" />
        </svg>
      );
    case 'WHEELBARROW':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 8h2l2.5 5h10l3-5H7.5l-.8-2H3v2zm15 8a2.5 2.5 0 110 5 2.5 2.5 0 010-5zm-11 0h2l1 4H8l-1-4z" />
        </svg>
      );
    case 'CAT':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 4l3 3h6l3-3v6a6 6 0 01-2 4.5V20H8v-5.5A6 6 0 016 10V4z" />
        </svg>
      );
    case 'ROCKET':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2c3.2 2.8 4.5 6.8 4 11l2.5 2.5-3 1.5h-7l-3-1.5L8 13c-.5-4.2.8-8.2 4-11zm-1.5 16h3v3.5h-3V18z" />
        </svg>
      );
    case 'DIAMOND':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 4h12l4 5-10 12L2 9l4-5z" />
        </svg>
      );
    case 'CROWN':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 7l4.5 4.5L12 5l4.5 6.5L21 7l-2 11H5L3 7zm2 12.5h14V21H5v-1.5z" />
        </svg>
      );
    case 'TRAIN_ENGINE':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M15 4h3v3h2v6.5L18.5 16H4.5L3 13V9h7V6.5h5V4zM6.5 17a2 2 0 110 4 2 2 0 010-4zm5.5 0a2 2 0 110 4 2 2 0 010-4zm5.5 0a2 2 0 110 4 2 2 0 010-4z" />
        </svg>
      );
    case 'ANCHOR':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2a2.5 2.5 0 012.5 2.5c0 1-.6 1.9-1.5 2.3V9h3v2h-3v7.2a5.5 5.5 0 004.3-4.2H16l2.5-3 2.5 3h-1.3A7.5 7.5 0 0112 21.5 7.5 7.5 0 014.3 14H3l2.5-3 2.5 3H6.7A5.5 5.5 0 0011 18.2V11H8V9h3V6.8a2.5 2.5 0 01-1.5-2.3A2.5 2.5 0 0112 2z" />
        </svg>
      );
    case 'PLANE':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21 15v-2l-8-5V3.5a1.5 1.5 0 00-3 0V8l-8 5v2l8-2.5V18l-2.5 1.5V21l4-1 4 1v-1.5L13 18v-5.5l8 2.5z" />
        </svg>
      );
    case 'TROPHY':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 3h12v2h3v3.5A3.5 3.5 0 0117.5 12h-.7A5 5 0 0113 15.8V18h3v2.5H8V18h3v-2.2A5 5 0 017.2 12h-.7A3.5 3.5 0 013 8.5V5h3V3z" />
        </svg>
      );
    case 'KEY':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7.5 6a5.5 5.5 0 104.9 8H17v3h2.5v-3H22v-3h-9.6A5.5 5.5 0 007.5 6zm0 3a2.5 2.5 0 110 5 2.5 2.5 0 010-5z" />
        </svg>
      );
  }
}

interface TokenIconBadgeProps {
  token: TokenId;
  colorHex: string;
  size?: 'xs' | 'sm' | 'md';
  title?: string;
}

export function TokenIconBadge({ token, colorHex, size = 'md', title }: TokenIconBadgeProps) {
  const meta = TOKEN_META[token];
  const dimClass =
    size === 'xs'
      ? 'h-4 w-4 rounded-full border'
      : size === 'sm'
        ? 'h-6 w-6 rounded-full border-2'
        : 'h-9 w-9 rounded-xl border';
  const iconClass = size === 'xs' ? 'h-2.5 w-2.5' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';

  return (
    <span
      title={title ?? meta.label}
      className={`inline-flex shrink-0 items-center justify-center border-white/85 text-white shadow-sm ${dimClass}`}
      style={{ backgroundColor: colorHex }}
    >
      <TokenGlyph token={token} className={iconClass} />
    </span>
  );
}
