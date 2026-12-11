import type { RingId, SpaceIndex } from '@monopoly/shared';

export interface MegaSpaceTransform {
  index: SpaceIndex;
  ring: RingId;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  rotY: number;
  isCorner: boolean;
}

export const MEGA_OUTER_RADIUS = 13.6;
export const MEGA_INNER_RADIUS = 7.0;
export const MEGA_OUTER_Y = 0.14;
export const MEGA_INNER_Y = 0.30; // BOARD_TOP_Y + 0.16

function getPolygonVertex(sides: number, radius: number, k: number): [number, number] {
  const angle = -Math.PI / 2 + (2 * Math.PI * k) / sides;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

export function getMegaSpaceTransform(index: SpaceIndex): MegaSpaceTransform {
  if (index <= 55) {
    // Outer Heptagon: 7 sides, 8 spaces per side (corner + 7 edges)
    const sideIdx = Math.floor(index / 8);
    const step = index % 8;
    const [x0, z0] = getPolygonVertex(7, MEGA_OUTER_RADIUS, sideIdx);
    const [x1, z1] = getPolygonVertex(7, MEGA_OUTER_RADIUS, (sideIdx + 1) % 7);

    const dx = x1 - x0;
    const dz = z1 - z0;
    // Edge direction angle in XZ plane; tile faces inward toward (0,0)
    const edgeAngle = Math.atan2(dz, dx);
    const rotY = -edgeAngle;

    if (step === 0) {
      return {
        index,
        ring: 'OUTER_HEPTAGON',
        x: x0,
        y: MEGA_OUTER_Y,
        z: z0,
        width: 1.62,
        depth: 1.78,
        rotY,
        isCorner: true,
      };
    }

    const t = step / 8;
    return {
      index,
      ring: 'OUTER_HEPTAGON',
      x: x0 + dx * t,
      y: MEGA_OUTER_Y,
      z: z0 + dz * t,
      width: 1.24,
      depth: 1.78,
      rotY,
      isCorner: false,
    };
  }

  // Inner Pentagon: indices 56..80 (5 sides, 5 spaces per side: corner + 4 edges)
  const local = index - 56;
  const sideIdx = Math.floor(local / 5);
  const step = local % 5;
  const [x0, z0] = getPolygonVertex(5, MEGA_INNER_RADIUS, sideIdx);
  const [x1, z1] = getPolygonVertex(5, MEGA_INNER_RADIUS, (sideIdx + 1) % 5);

  const dx = x1 - x0;
  const dz = z1 - z0;
  const edgeAngle = Math.atan2(dz, dx);
  const rotY = -edgeAngle;

  if (step === 0) {
    return {
      index,
      ring: 'INNER_PENTAGON',
      x: x0,
      y: MEGA_INNER_Y,
      z: z0,
      width: 1.56,
      depth: 1.58,
      rotY,
      isCorner: true,
    };
  }

  const t = step / 5;
  return {
    index,
    ring: 'INNER_PENTAGON',
    x: x0 + dx * t,
    y: MEGA_INNER_Y,
    z: z0 + dz * t,
    width: 1.34,
    depth: 1.58,
    rotY,
    isCorner: false,
  };
}

export const MEGA_SPACE_TRANSFORMS: readonly MegaSpaceTransform[] = Array.from(
  { length: 81 },
  (_, i) => getMegaSpaceTransform(i),
);

export function getMegaTokenWorldPosition(
  spaceIndex: SpaceIndex,
  slotIndex: number,
  totalAtSpace: number,
): [number, number, number] {
  const t = getMegaSpaceTransform(spaceIndex);
  const y = t.y + 0.04;
  if (totalAtSpace <= 1) {
    return [t.x, y, t.z];
  }
  const cols = totalAtSpace <= 4 ? 2 : totalAtSpace <= 9 ? 3 : 4;
  const rows = Math.ceil(totalAtSpace / cols);
  const col = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  const spread = totalAtSpace > 9 ? 0.25 : 0.31;
  const ox = (col - (cols - 1) / 2) * spread;
  const oz = (row - (rows - 1) / 2) * spread;
  return [t.x + ox, y, t.z + oz];
}
