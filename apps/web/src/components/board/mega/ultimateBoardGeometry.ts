import {
  TRANSIT_STATION_NODES,
  ULTIMATE_BOARD_SPACES,
  type SpaceIndex,
  type TransitStationId,
  type UltimateTrackId,
} from '@monopoly/shared';

export interface UltimateSpaceTransform {
  index: SpaceIndex;
  track: UltimateTrackId;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  rotY: number;
  isCorner: boolean;
}

export const ULTIMATE_OUTER_RADIUS = 14.8;
export const ULTIMATE_MIDDLE_RADIUS = 10.1;
export const ULTIMATE_INNER_RADIUS = 5.65;

export const ULTIMATE_OUTER_Y = 0.14;
export const ULTIMATE_MIDDLE_Y = 0.18;
export const ULTIMATE_INNER_Y = 0.22;

interface LoopSideSpec {
  startIndex: number;
  endIndex: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  rotY: number;
}

function buildSquareLoopTransforms(
  track: UltimateTrackId,
  radius: number,
  y: number,
  cornerSize: number,
  edgeDepth: number,
  corners: [number, number, number, number],
  totalCount: number,
  indexOffset: number,
): UltimateSpaceTransform[] {
  const [c0, c1, c2, c3] = corners;
  const edgeSpanHalf = radius - cornerSize * 0.5;
  const cornerCoords: Record<number, { x: number; z: number; rotY: number }> = {
    [c0]: { x: radius, z: radius, rotY: 0 },
    [c1]: { x: -radius, z: radius, rotY: -Math.PI / 2 },
    [c2]: { x: -radius, z: -radius, rotY: Math.PI },
    [c3]: { x: radius, z: -radius, rotY: Math.PI / 2 },
  };

  const sides: LoopSideSpec[] = [
    { startIndex: c0, endIndex: c1, x0: edgeSpanHalf, z0: radius, x1: -edgeSpanHalf, z1: radius, rotY: 0 },
    { startIndex: c1, endIndex: c2, x0: -radius, z0: edgeSpanHalf, x1: -radius, z1: -edgeSpanHalf, rotY: -Math.PI / 2 },
    { startIndex: c2, endIndex: c3, x0: -edgeSpanHalf, z0: -radius, x1: edgeSpanHalf, z1: -radius, rotY: Math.PI },
    {
      startIndex: c3,
      endIndex: indexOffset + totalCount,
      x0: radius,
      z0: -edgeSpanHalf,
      x1: radius,
      z1: edgeSpanHalf,
      rotY: Math.PI / 2,
    },
  ];

  const out: UltimateSpaceTransform[] = [];
  for (let i = 0; i < totalCount; i++) {
    const idx = indexOffset + i;
    const corner = cornerCoords[idx];
    if (corner) {
      out.push({
        index: idx,
        track,
        x: corner.x,
        y,
        z: corner.z,
        width: cornerSize,
        depth: cornerSize,
        rotY: corner.rotY,
        isCorner: true,
      });
      continue;
    }

    const side = sides.find((s) => idx > s.startIndex && idx < s.endIndex)!;
    const edgeCount = side.endIndex - side.startIndex - 1;
    const stepOnEdge = idx - side.startIndex; // 1..edgeCount
    const t = (stepOnEdge - 0.5) / edgeCount;
    const totalEdgeSpan = edgeSpanHalf * 2;
    const tileWidth = Math.min(cornerSize * 0.94, (totalEdgeSpan / edgeCount) * 0.95);

    out.push({
      index: idx,
      track,
      x: side.x0 + (side.x1 - side.x0) * t,
      y,
      z: side.z0 + (side.z1 - side.z0) * t,
      width: tileWidth,
      depth: edgeDepth,
      rotY: side.rotY,
      isCorner: false,
    });
  }
  return out;
}

const OUTER_TRANSFORMS = buildSquareLoopTransforms(
  'OUTER',
  ULTIMATE_OUTER_RADIUS,
  ULTIMATE_OUTER_Y,
  2.15,
  2.05,
  [0, 14, 29, 43],
  58,
  0,
);

const MIDDLE_TRANSFORMS = buildSquareLoopTransforms(
  'MIDDLE',
  ULTIMATE_MIDDLE_RADIUS,
  ULTIMATE_MIDDLE_Y,
  1.85,
  1.82,
  [58, 68, 78, 88],
  40,
  58,
);

const INNER_TRANSFORMS = buildSquareLoopTransforms(
  'INNER',
  ULTIMATE_INNER_RADIUS,
  ULTIMATE_INNER_Y,
  1.62,
  1.62,
  [98, 104, 109, 115],
  22,
  98,
);

export const ULTIMATE_SPACE_TRANSFORMS: readonly UltimateSpaceTransform[] = [
  ...OUTER_TRANSFORMS,
  ...MIDDLE_TRANSFORMS,
  ...INNER_TRANSFORMS,
];

export function getUltimateSpaceTransform(index: SpaceIndex): UltimateSpaceTransform {
  const found = ULTIMATE_SPACE_TRANSFORMS[index];
  if (!found) {
    throw new Error(`Invalid Ultimate space index: ${index}`);
  }
  return found;
}

export interface UltimateTransitBridgeSegment {
  stationId: TransitStationId;
  fromIndex: SpaceIndex;
  toIndex: SpaceIndex;
  from: [number, number, number];
  to: [number, number, number];
}

export const ULTIMATE_TRANSIT_SEGMENTS: readonly UltimateTransitBridgeSegment[] = (
  Object.entries(TRANSIT_STATION_NODES) as Array<
    [TransitStationId, (typeof TRANSIT_STATION_NODES)[TransitStationId]]
  >
).flatMap(([stationId, node]) => {
  const outer = getUltimateSpaceTransform(node.outer);
  const middle = getUltimateSpaceTransform(node.middle);
  const inner = getUltimateSpaceTransform(node.inner);
  return [
    {
      stationId,
      fromIndex: node.outer,
      toIndex: node.middle,
      from: [outer.x, outer.y + 0.04, outer.z] as [number, number, number],
      to: [middle.x, middle.y + 0.04, middle.z] as [number, number, number],
    },
    {
      stationId,
      fromIndex: node.middle,
      toIndex: node.inner,
      from: [middle.x, middle.y + 0.04, middle.z] as [number, number, number],
      to: [inner.x, inner.y + 0.04, inner.z] as [number, number, number],
    },
  ];
});

export function getUltimateBoardTrackLabel(index: SpaceIndex): string {
  const sp = ULTIMATE_BOARD_SPACES[index];
  if (!sp) return '';
  return sp.track === 'OUTER' ? 'Outer Track' : sp.track === 'MIDDLE' ? 'Middle Track' : 'Inner Track';
}

export function getUltimateTokenWorldPosition(
  spaceIndex: SpaceIndex,
  slotIndex: number,
  totalAtSpace: number,
): [number, number, number] {
  const t = getUltimateSpaceTransform(spaceIndex);
  const y = t.y + 0.04;
  if (totalAtSpace <= 1) {
    return [t.x, y, t.z];
  }
  const cols = totalAtSpace <= 4 ? 2 : totalAtSpace <= 9 ? 3 : 4;
  const rows = Math.ceil(totalAtSpace / cols);
  const col = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  const spread = totalAtSpace > 9 ? 0.24 : 0.3;
  const ox = (col - (cols - 1) / 2) * spread;
  const oz = (row - (rows - 1) / 2) * spread;
  return [t.x + ox, y, t.z + oz];
}
