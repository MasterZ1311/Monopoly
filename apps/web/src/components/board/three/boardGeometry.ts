import type { SpaceIndex } from '@monopoly/shared';

export type BoardSide = 'BOTTOM' | 'LEFT' | 'TOP' | 'RIGHT' | 'CORNER';

export interface SpaceTransform {
  index: SpaceIndex;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotY: number;
  side: BoardSide;
}

export const BOARD_SIZE = 12;
export const BOARD_HALF = BOARD_SIZE / 2;
export const CORNER_SIZE = 1.5;
export const EDGE_WIDTH = 1.0;
export const EDGE_DEPTH = 1.5;
export const BOARD_TOP_Y = 0.12;

export function getSpaceTransform(index: SpaceIndex): SpaceTransform {
  if (index === 0) {
    return { index, x: 5.25, z: 5.25, width: CORNER_SIZE, depth: CORNER_SIZE, rotY: 0, side: 'CORNER' };
  }
  if (index === 10) {
    return { index, x: -5.25, z: 5.25, width: CORNER_SIZE, depth: CORNER_SIZE, rotY: 0, side: 'CORNER' };
  }
  if (index === 20) {
    return { index, x: -5.25, z: -5.25, width: CORNER_SIZE, depth: CORNER_SIZE, rotY: 0, side: 'CORNER' };
  }
  if (index === 30) {
    return { index, x: 5.25, z: -5.25, width: CORNER_SIZE, depth: CORNER_SIZE, rotY: 0, side: 'CORNER' };
  }

  if (index >= 1 && index <= 9) {
    return {
      index,
      x: 5.0 - index,
      z: 5.25,
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      rotY: 0,
      side: 'BOTTOM',
    };
  }
  if (index >= 11 && index <= 19) {
    return {
      index,
      x: -5.25,
      z: 5.0 - (index - 10),
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      rotY: -Math.PI / 2,
      side: 'LEFT',
    };
  }
  if (index >= 21 && index <= 29) {
    return {
      index,
      x: -5.0 + (index - 20),
      z: -5.25,
      width: EDGE_WIDTH,
      depth: EDGE_DEPTH,
      rotY: Math.PI,
      side: 'TOP',
    };
  }
  return {
    index,
    x: 5.25,
    z: -5.0 + (index - 30),
    width: EDGE_WIDTH,
    depth: EDGE_DEPTH,
    rotY: Math.PI / 2,
    side: 'RIGHT',
  };
}

/**
 * Returns local (dx, dz) world offset for a token on a space so multiple tokens
 * do not overlap, and separates "In Jail" vs "Just Visiting" on space 10.
 */
export function getTokenWorldPosition(
  spaceIndex: SpaceIndex,
  slotIndex: number,
  totalAtSpace: number,
  inJail: boolean,
): [number, number] {
  const t = getSpaceTransform(spaceIndex);

  if (spaceIndex === 10) {
    if (inJail) {
      // Inner orange Jail box (top-right quadrant of space 10)
      const cols = Math.min(totalAtSpace, 2);
      const col = slotIndex % cols;
      const row = Math.floor(slotIndex / cols);
      const ox = 0.18 + (col - (cols - 1) / 2) * 0.34;
      const oz = -0.18 + (row - 0.5) * 0.34;
      return [t.x + ox, t.z + oz];
    }
    // Just Visiting outer L-rim (bottom-left)
    const angle = (slotIndex / Math.max(totalAtSpace, 1)) * Math.PI * 0.5;
    const ox = -0.45 + Math.cos(angle) * 0.22;
    const oz = 0.45 - Math.sin(angle) * 0.22;
    return [t.x + ox, t.z + oz];
  }

  if (totalAtSpace <= 1) {
    return [t.x, t.z];
  }

  const cols = totalAtSpace <= 4 ? 2 : totalAtSpace <= 9 ? 3 : 4;
  const rows = Math.ceil(totalAtSpace / cols);
  const col = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  const scaleGap = totalAtSpace > 6 ? 0.78 : 1;
  const spreadX = (t.side === 'LEFT' || t.side === 'RIGHT' ? 0.36 : 0.3) * scaleGap;
  const spreadZ = (t.side === 'LEFT' || t.side === 'RIGHT' ? 0.3 : 0.36) * scaleGap;

  const ox = (col - (cols - 1) / 2) * spreadX;
  const oz = (row - (rows - 1) / 2) * spreadZ;
  return [t.x + ox, t.z + oz];
}

/**
 * Computes world positions for 1-4 houses or 1 hotel along the inner color band of a property.
 */
export function getBuildingWorldPositions(
  spaceIndex: SpaceIndex,
  houses: number,
): Array<{ x: number; z: number; rotY: number; isHotel: boolean }> {
  if (houses <= 0) return [];
  const t = getSpaceTransform(spaceIndex);
  const bandOffset = -0.58; // local Z toward board center (before rotY)

  const toWorld = (localX: number, localZ: number) => {
    const cos = Math.cos(t.rotY);
    const sin = Math.sin(t.rotY);
    return {
      x: t.x + localX * cos + localZ * sin,
      z: t.z - localX * sin + localZ * cos,
      rotY: t.rotY,
    };
  };

  if (houses === 5) {
    return [{ ...toWorld(0, bandOffset), isHotel: true }];
  }

  const spacing = 0.22;
  const startX = -((houses - 1) * spacing) / 2;
  return Array.from({ length: houses }).map((_, i) => ({
    ...toWorld(startX + i * spacing, bandOffset),
    isHotel: false,
  }));
}
