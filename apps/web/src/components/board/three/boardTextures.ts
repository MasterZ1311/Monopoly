import * as THREE from 'three';
import type { BoardSpace } from '@monopoly/shared';
import { COLOR_GROUP_STYLE } from '../../../utils/tokens';

const tileTextureCache = new Map<string, THREE.CanvasTexture>();
const centerTextureCache = new Map<string, THREE.CanvasTexture>();
const dieTextureCache = new Map<number, THREE.CanvasTexture>();

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function getSpaceTexture(space: BoardSpace, tileHex = '#DCEAD7'): THREE.CanvasTexture {
  const cacheKey = `${space.index}:${tileHex}`;
  const cached = tileTextureCache.get(cacheKey);
  if (cached) return cached;

  const isCorner =
    space.type === 'CORNER_GO' ||
    space.type === 'CORNER_JAIL' ||
    space.type === 'CORNER_FREE_PARKING' ||
    space.type === 'CORNER_GO_TO_JAIL';

  const w = isCorner ? 512 : 340;
  const h = isCorner ? 512 : 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base parchment background
  ctx.fillStyle = tileHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper grain border
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (space.type === 'CORNER_GO') {
    ctx.fillStyle = '#B91C1C';
    ctx.font = '900 108px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GO', w / 2, h * 0.42);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.fillText('COLLECT $200', w / 2, h * 0.64);

    // Arrow
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(w * 0.72, h * 0.8);
    ctx.lineTo(w * 0.28, h * 0.8);
    ctx.lineTo(w * 0.36, h * 0.74);
    ctx.lineTo(w * 0.36, h * 0.86);
    ctx.lineTo(w * 0.28, h * 0.8);
    ctx.fill();
    ctx.fillRect(w * 0.35, h * 0.78, w * 0.37, h * 0.04);
  } else if (space.type === 'CORNER_JAIL') {
    // Inner orange In Jail cell (top-right)
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(w * 0.34, 8, w * 0.66 - 8, h * 0.66 - 8);
    ctx.strokeStyle = '#9A3412';
    ctx.lineWidth = 6;
    ctx.strokeRect(w * 0.34, 8, w * 0.66 - 8, h * 0.66 - 8);

    // Jail bars
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 6;
    for (let b = 0; b < 4; b++) {
      const bx = w * 0.44 + b * 48;
      ctx.beginPath();
      ctx.moveTo(bx, 34);
      ctx.lineTo(bx, h * 0.5);
      ctx.stroke();
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IN JAIL', w * 0.67, h * 0.58);

    ctx.font = '800 32px system-ui, sans-serif';
    ctx.fillText('JUST', w * 0.17, h * 0.5);
    ctx.fillText('VISITING', w * 0.5, h * 0.84);
  } else if (space.type === 'CORNER_FREE_PARKING') {
    ctx.fillStyle = '#DC2626';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FREE', w / 2, h * 0.28);
    ctx.font = '900 96px system-ui, sans-serif';
    ctx.fillText('P', w / 2, h * 0.52);
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.fillText('PARKING', w / 2, h * 0.76);
  } else if (space.type === 'CORNER_GO_TO_JAIL') {
    ctx.fillStyle = '#1E293B';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO TO', w / 2, h * 0.32);
    ctx.fillStyle = '#B91C1C';
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText('JAIL', w / 2, h * 0.54);
    ctx.fillStyle = '#334155';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('DO NOT PASS GO', w / 2, h * 0.74);
  } else {
    // Edge tiles: top of canvas faces center of board
    if (space.type === 'PROPERTY') {
      const style = COLOR_GROUP_STYLE[space.colorGroup];
      ctx.fillStyle = style.hex;
      ctx.fillRect(8, 8, w - 16, 98);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(8, 106);
      ctx.lineTo(w - 8, 106);
      ctx.stroke();
    } else if (space.type === 'RAILROAD') {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(w * 0.2, 40, w * 0.6, 56);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RAIL', w / 2, 78);
    } else if (space.type === 'UTILITY') {
      ctx.fillStyle = '#EAB308';
      ctx.beginPath();
      ctx.arc(w / 2, 74, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (space.type === 'CHANCE') {
      ctx.fillStyle = '#EA580C';
      ctx.font = '900 132px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', w / 2, 275);
    } else if (space.type === 'COMMUNITY_CHEST') {
      ctx.fillStyle = '#0284C7';
      ctx.fillRect(w * 0.24, 200, w * 0.52, 110);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.strokeRect(w * 0.24, 200, w * 0.52, 110);
    } else if (space.type === 'TAX') {
      ctx.fillStyle = '#334155';
      ctx.font = '900 72px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('$', w / 2, 260);
    }

    // Space Name (high-contrast bold typography for 3D readability)
    ctx.fillStyle = '#020617';
    ctx.font = '900 38px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const lines = wrapText(ctx, space.name.toUpperCase(), w - 24);
    const startY = space.type === 'PROPERTY' ? 168 : 148;
    lines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, startY + idx * 42);
    });

    // Price or Tax Amount
    const priceLabel =
      space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY'
        ? `$${space.price}`
        : space.type === 'TAX'
          ? `PAY $${space.amount}`
          : null;

    if (priceLabel) {
      ctx.fillStyle = '#020617';
      ctx.font = '900 42px system-ui, sans-serif';
      ctx.fillText(priceLabel, w / 2, h - 38);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  tileTextureCache.set(cacheKey, texture);
  return texture;
}

export function getCenterBoardTexture(feltHex = '#CFE2CA', tileHex = '#E3EFE0'): THREE.CanvasTexture {
  const cacheKey = `${feltHex}:${tileHex}`;
  const cached = centerTextureCache.get(cacheKey);
  if (cached) return cached;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Classic tabletop center
  const grad = ctx.createRadialGradient(size / 2, size / 2, 80, size / 2, size / 2, size * 0.7);
  grad.addColorStop(0, tileHex);
  grad.addColorStop(1, feltHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle inner border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Diagonal MONOPOLY banner
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(-340, -68, 680, 136);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.strokeRect(-332, -60, 664, 120);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 84px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MONOPOLY', 0, 4);
  ctx.restore();

  // Community Chest card slot (top-left)
  ctx.save();
  ctx.translate(230, 230);
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 5;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(-110, -70, 220, 140);
  ctx.fillStyle = '#0369A1';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMMUNITY', 0, -8);
  ctx.fillText('CHEST', 0, 20);
  ctx.restore();

  // Chance card slot (bottom-right)
  ctx.save();
  ctx.translate(size - 230, size - 230);
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 5;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(-110, -70, 220, 140);
  ctx.fillStyle = '#C2410C';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHANCE', 0, 8);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  centerTextureCache.set(cacheKey, texture);
  return texture;
}

export function getDieFaceTexture(value: number): THREE.CanvasTexture {
  const cached = dieTextureCache.get(value);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const pips: Record<number, Array<[number, number]>> = {
    1: [[0.5, 0.5]],
    2: [
      [0.27, 0.27],
      [0.73, 0.73],
    ],
    3: [
      [0.27, 0.27],
      [0.5, 0.5],
      [0.73, 0.73],
    ],
    4: [
      [0.27, 0.27],
      [0.73, 0.27],
      [0.27, 0.73],
      [0.73, 0.73],
    ],
    5: [
      [0.27, 0.27],
      [0.73, 0.27],
      [0.5, 0.5],
      [0.27, 0.73],
      [0.73, 0.73],
    ],
    6: [
      [0.27, 0.24],
      [0.73, 0.24],
      [0.27, 0.5],
      [0.73, 0.5],
      [0.27, 0.76],
      [0.73, 0.76],
    ],
  };

  ctx.fillStyle = value === 1 ? '#DC2626' : '#0F172A';
  const pipCoords = pips[value] ?? [[0.5, 0.5]];
  for (const [px, py] of pipCoords) {
    ctx.beginPath();
    ctx.arc(px * size, py * size, value === 1 ? 30 : 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  dieTextureCache.set(value, texture);
  return texture;
}
