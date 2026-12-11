import { useMemo, useState } from 'react';
import {
  MEGA_BOARD_SPACES,
  TRANSIT_BRIDGE_PAIRS,
  ULTIMATE_BOARD_SPACES,
  getCanonicalDeedIndex,
  type MegaPlayerState,
  type SpaceIndex,
  type UltimatePlayerState,
} from '@monopoly/shared';
import { Box, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import {
  MEGA_COLOR_GROUP_STYLE,
  TOKEN_META,
  ULTIMATE_COLOR_GROUP_STYLE,
  formatMoney,
} from '../../../utils/tokens';
import { useThemeStore, TABLETOP_THEMES } from '../../../utils/theme';
import type { PublicMegaGameView, PublicUltimateGameView } from '../../../utils/megaTypes';
import { getMegaSpaceTransform, MEGA_OUTER_RADIUS, MEGA_INNER_RADIUS } from './megaBoardGeometry';
import {
  getUltimateSpaceTransform,
  ULTIMATE_INNER_RADIUS,
  ULTIMATE_MIDDLE_RADIUS,
  ULTIMATE_OUTER_RADIUS,
  ULTIMATE_TRANSIT_SEGMENTS,
} from './ultimateBoardGeometry';
import { SpaceHoverCard } from '../SpaceHoverCard';

interface Mega2DBoardProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  displayPositions: Record<string, number>;
  selectedSpaceIndex: SpaceIndex | null;
  pulseSpaceIndex: SpaceIndex | null;
  isTriplesTeleport: boolean;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onTeleportToSpace?: (spaceIndex: SpaceIndex) => void;
  onSwitchTo3D: () => void;
}

interface BoardTile2DData {
  index: SpaceIndex;
  name: string;
  shortLines: string[];
  x: number;
  z: number;
  width: number;
  depth: number;
  deg: number;
  isCorner: boolean;
  isVIP: boolean;
  bandHex?: string;
  priceText?: string;
  priceColor?: string;
}

function splitNameLines(name: string, maxChars = 11): string[] {
  const words = name.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

export function Mega2DBoard({
  game,
  players,
  displayPositions,
  selectedSpaceIndex,
  pulseSpaceIndex,
  isTriplesTeleport,
  onSelectSpace,
  onTeleportToSpace,
  onSwitchTo3D,
}: Mega2DBoardProps) {
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const [hoveredIdx, setHoveredIdx] = useState<SpaceIndex | null>(null);
  const [zoom, setZoom] = useState(1);

  const themeId = useThemeStore((s) => s.themeId);
  const theme = TABLETOP_THEMES[themeId];

  const scale = isUltimate ? 40 : 42;
  const viewHalf = 700;
  const viewSize = viewHalf * 2;

  const tiles = useMemo<BoardTile2DData[]>(() => {
    const count = isUltimate ? ULTIMATE_BOARD_SPACES.length : MEGA_BOARD_SPACES.length;
    return Array.from({ length: count }, (_, idx) => {
      if (isUltimate) {
        const s = ULTIMATE_BOARD_SPACES[idx]!;
        const tr = getUltimateSpaceTransform(idx);
        const isVIP = s.track === 'INNER';
        let bandHex: string | undefined;
        if (s.type === 'STREET') bandHex = ULTIMATE_COLOR_GROUP_STYLE[s.colorGroup].hex;
        else if (s.type === 'RAILROAD') bandHex = '#0F172A';
        else if (s.type === 'CAB_COMPANY') bandHex = '#F59E0B';
        else if (s.type === 'UTILITY') bandHex = '#0284C7';
        else if (s.type === 'CHANCE') bandHex = '#F97316';
        else if (s.type === 'COMMUNITY_CHEST') bandHex = '#38BDF8';
        else if (s.type === 'TAX' || s.type === 'TAX_REFUND') bandHex = '#E11D48';

        return {
          index: idx,
          name: s.name,
          shortLines: splitNameLines(s.name, tr.isCorner ? 10 : 9),
          x: tr.x * scale,
          z: tr.z * scale,
          width: tr.width * scale,
          depth: tr.depth * scale,
          deg: (-tr.rotY * 180) / Math.PI,
          isCorner: tr.isCorner,
          isVIP,
          bandHex,
          priceText:
            'price' in s && typeof s.price === 'number'
              ? `₹${s.price}`
              : 'amount' in s && typeof s.amount === 'number'
                ? `-₹${s.amount}`
                : undefined,
          priceColor: isVIP ? '#FCD34D' : '#065F46',
        };
      }

      const s = MEGA_BOARD_SPACES[idx]!;
      const tr = getMegaSpaceTransform(idx);
      const isVIP = s.ring === 'INNER_PENTAGON';
      let bandHex: string | undefined;
      if (s.type === 'CITY') bandHex = MEGA_COLOR_GROUP_STYLE[s.colorGroup].hex;
      else if (s.type === 'TRANSIT_HUB' || s.type === 'INNER_HUB') bandHex = '#0EA5E9';
      else if (s.type === 'CHANCE' || s.type === 'CORNER_CHANCE') bandHex = '#F97316';
      else if (s.type === 'COMMUNITY_CHEST' || s.type === 'ACTION_CARD') bandHex = '#8B5CF6';
      else if (s.type === 'TAX') bandHex = '#E11D48';

      return {
        index: idx,
        name: s.name,
        shortLines: splitNameLines(s.name, 9),
        x: tr.x * scale,
        z: tr.z * scale,
        width: tr.width * scale,
        depth: tr.depth * scale,
        deg: (-tr.rotY * 180) / Math.PI,
        isCorner: tr.isCorner,
        isVIP,
        bandHex,
        priceText:
          'price' in s && typeof s.price === 'number'
            ? `₹${s.price}`
            : 'amount' in s && typeof s.amount === 'number'
              ? `-₹${s.amount}`
              : undefined,
        priceColor: isVIP ? '#FCD34D' : '#065F46',
      };
    });
  }, [isUltimate, scale]);

  const playersBySpace = useMemo(() => {
    const map = new Map<number, Array<MegaPlayerState | UltimatePlayerState>>();
    for (const p of players) {
      if (p.bankrupt) continue;
      const pos = displayPositions[p.id] ?? p.position;
      const list = map.get(pos) ?? [];
      list.push(p);
      map.set(pos, list);
    }
    return map;
  }, [players, displayPositions]);

  const hoveredCanonicalIdx =
    hoveredIdx !== null && isUltimate ? getCanonicalDeedIndex(hoveredIdx) : hoveredIdx;
  const potValue = isUltimate
    ? (game as PublicUltimateGameView).freeParkingPot
    : (game as PublicMegaGameView).megaVaultPot;
  const currentPlayer = players.find((p) => p.id === game.currentPlayerId);

  return (
    <div
      className="relative h-full w-full min-h-[340px] rounded-2xl border border-slate-800 overflow-hidden shadow-2xl select-none"
      style={{ backgroundColor: theme.sceneBg }}
    >
      {/* Top-Right 2D Controls + 3D Switch */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
          title="Zoom Out 2D Board"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="px-1.5 font-mono text-[11px] font-bold text-slate-300">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
          title="Zoom In 2D Board"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        {zoom !== 1 && (
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset 2D Zoom"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          data-testid="switch-to-3d-btn"
          onClick={onSwitchTo3D}
          className="btn-tactile ml-1 inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
        >
          <Box className="h-3.5 w-3.5" />
          <span>3D View</span>
        </button>
      </div>

      {/* Top-Left Live Hover Card */}
      {hoveredIdx !== null && hoveredCanonicalIdx !== null ? (
        <div className="pointer-events-none absolute left-3 top-3 z-30">
          <SpaceHoverCard
            mode="MEGA"
            megaVariant={isUltimate ? 'ULTIMATE_120' : 'POLYGON_81'}
            spaceIndex={hoveredIdx}
            propState={game.properties[hoveredCanonicalIdx]}
            owner={
              game.properties[hoveredCanonicalIdx]?.ownerId
                ? players.find((p) => p.id === game.properties[hoveredCanonicalIdx]?.ownerId)
                : undefined
            }
            freeParkingPot={potValue}
            megaVaultPot={potValue}
          />
        </div>
      ) : (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-300 shadow-lg backdrop-blur">
          <div className="font-bold text-amber-300">
            {isUltimate ? 'Ultimate India 120 · 2D Map' : 'Mega India 81 · 2D Map'}
          </div>
          <div className="text-[10px] text-slate-400">
            Click any box to inspect · {players.length} Players
          </div>
        </div>
      )}

      {/* Scrollable/Zoomable High-DPI SVG Board */}
      <div className="h-full w-full overflow-auto flex items-center justify-center p-2 sm:p-4">
        <div
          className="relative transition-transform duration-150 origin-center"
          style={{
            width: `${zoom * 100}%`,
            height: `${zoom * 100}%`,
            maxWidth: zoom === 1 ? 'min(100%, 100%)' : undefined,
            aspectRatio: '1 / 1',
          }}
        >
          <svg
            viewBox={`${-viewHalf} ${-viewHalf} ${viewSize} ${viewSize}`}
            className="h-full w-full drop-shadow-2xl"
          >
            {/* Background Tabletop Surface */}
            {isUltimate ? (
              <>
                <rect
                  x={-(ULTIMATE_OUTER_RADIUS * scale + 55)}
                  y={-(ULTIMATE_OUTER_RADIUS * scale + 55)}
                  width={(ULTIMATE_OUTER_RADIUS * scale + 55) * 2}
                  height={(ULTIMATE_OUTER_RADIUS * scale + 55) * 2}
                  rx={24}
                  fill={theme.boardFrame}
                  stroke="#334155"
                  strokeWidth={4}
                />
                <rect
                  x={-(ULTIMATE_MIDDLE_RADIUS * scale + 42)}
                  y={-(ULTIMATE_MIDDLE_RADIUS * scale + 42)}
                  width={(ULTIMATE_MIDDLE_RADIUS * scale + 42) * 2}
                  height={(ULTIMATE_MIDDLE_RADIUS * scale + 42) * 2}
                  rx={16}
                  fill="#0F172A"
                  fillOpacity={0.35}
                />
                <rect
                  x={-(ULTIMATE_INNER_RADIUS * scale + 34)}
                  y={-(ULTIMATE_INNER_RADIUS * scale + 34)}
                  width={(ULTIMATE_INNER_RADIUS * scale + 34) * 2}
                  height={(ULTIMATE_INNER_RADIUS * scale + 34) * 2}
                  rx={12}
                  fill="#020617"
                  fillOpacity={0.55}
                />
                <rect
                  x={-(ULTIMATE_INNER_RADIUS * scale - 38)}
                  y={-(ULTIMATE_INNER_RADIUS * scale - 38)}
                  width={(ULTIMATE_INNER_RADIUS * scale - 38) * 2}
                  height={(ULTIMATE_INNER_RADIUS * scale - 38) * 2}
                  rx={10}
                  fill={theme.boardFelt}
                />
                {/* Transit Connections */}
                {ULTIMATE_TRANSIT_SEGMENTS.map((seg, i) => (
                  <line
                    key={i}
                    x1={seg.from[0] * scale}
                    y1={seg.from[2] * scale}
                    x2={seg.to[0] * scale}
                    y2={seg.to[2] * scale}
                    stroke="#38BDF8"
                    strokeWidth={6}
                    strokeDasharray="8 6"
                    strokeOpacity={0.65}
                  />
                ))}
              </>
            ) : (
              <>
                <circle
                  cx={0}
                  cy={0}
                  r={MEGA_OUTER_RADIUS * scale + 56}
                  fill={theme.boardFrame}
                  stroke="#334155"
                  strokeWidth={4}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={MEGA_INNER_RADIUS * scale + 40}
                  fill="#0F172A"
                  fillOpacity={0.45}
                />
                <circle cx={0} cy={0} r={178} fill={theme.boardFelt} stroke="#F59E0B" strokeWidth={4} />
                {TRANSIT_BRIDGE_PAIRS.map((pair, i) => {
                  const a = getMegaSpaceTransform(pair.outer);
                  const b = getMegaSpaceTransform(pair.inner);
                  return (
                    <line
                      key={i}
                      x1={a.x * scale}
                      y1={a.z * scale}
                      x2={b.x * scale}
                      y2={b.z * scale}
                      stroke="#38BDF8"
                      strokeWidth={6}
                      strokeDasharray="8 6"
                      strokeOpacity={0.7}
                    />
                  );
                })}
              </>
            )}

            {/* Center Pot & Active Turn Readout */}
            <g>
              <rect
                x={-110}
                y={-52}
                width={220}
                height={104}
                rx={18}
                fill="rgba(2, 6, 23, 0.9)"
                stroke="#F59E0B"
                strokeWidth={3}
              />
              <text
                x={0}
                y={-22}
                textAnchor="middle"
                fill="#FCD34D"
                fontSize={13}
                fontWeight={800}
                letterSpacing={1.5}
              >
                {isUltimate ? 'FREE PARKING POT' : 'CENTRAL MEGA VAULT'}
              </text>
              <text x={0} y={10} textAnchor="middle" fill="#FFFFFF" fontSize={26} fontWeight={900}>
                {formatMoney(potValue, '₹')}
              </text>
              {currentPlayer && (
                <text x={0} y={35} textAnchor="middle" fill="#94A3B8" fontSize={12} fontWeight={700}>
                  Turn: {currentPlayer.name}
                </text>
              )}
            </g>

            {/* All Interactive Board Boxes */}
            {tiles.map((t) => {
              const deedIdx = isUltimate ? getCanonicalDeedIndex(t.index) : t.index;
              const prop = game.properties[deedIdx];
              const owner = prop?.ownerId ? players.find((p) => p.id === prop.ownerId) : undefined;
              const isSelected = selectedSpaceIndex === t.index;
              const isPulsing = pulseSpaceIndex === t.index;
              const isHovered = hoveredIdx === t.index;
              const isMort = prop?.mortgaged ?? false;
              const houses = prop?.houses ?? 0;

              // Normalize text orientation so labels never appear upside-down
              const normDeg = (((t.deg % 360) + 360) % 360);
              const flipText = normDeg > 95 && normDeg < 265 ? 180 : 0;

              return (
                <g
                  key={t.index}
                  transform={`translate(${t.x}, ${t.z}) rotate(${t.deg})`}
                  onClick={() => {
                    if (isTriplesTeleport && onTeleportToSpace) {
                      onTeleportToSpace(t.index);
                    } else {
                      onSelectSpace(t.index);
                    }
                  }}
                  onMouseEnter={() => setHoveredIdx(t.index)}
                  onMouseLeave={() => setHoveredIdx((cur) => (cur === t.index ? null : cur))}
                  className="cursor-pointer"
                >
                  <rect
                    x={-t.width / 2}
                    y={-t.depth / 2}
                    width={t.width}
                    height={t.depth}
                    rx={4}
                    fill={isMort ? '#CBD5E1' : t.isVIP ? '#1E293B' : theme.boardTile}
                    stroke={
                      isTriplesTeleport
                        ? '#10B981'
                        : isSelected || isPulsing
                          ? '#F59E0B'
                          : isHovered
                            ? '#38BDF8'
                            : owner
                              ? owner.colorHex
                              : '#0F172A'
                    }
                    strokeWidth={owner || isSelected || isHovered ? 3.5 : 1.8}
                  />

                  {t.bandHex && (
                    <rect
                      x={-t.width / 2 + 2}
                      y={-t.depth / 2 + 2}
                      width={t.width - 4}
                      height={t.depth * 0.22}
                      rx={2}
                      fill={t.bandHex}
                    />
                  )}

                  {owner && (
                    <rect
                      x={-t.width / 2 + 2}
                      y={t.depth / 2 - 8}
                      width={t.width - 4}
                      height={6}
                      rx={2}
                      fill={owner.colorHex}
                    />
                  )}

                  <g transform={`rotate(${flipText})`}>
                    {t.shortLines.map((ln, lineIdx) => (
                      <text
                        key={lineIdx}
                        x={0}
                        y={
                          (t.shortLines.length === 1
                            ? 0
                            : (lineIdx - (t.shortLines.length - 1) / 2) * 10) +
                          (t.bandHex ? 3 : -2)
                        }
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={t.isVIP ? '#F8FAFC' : '#020617'}
                        fontSize={8.5}
                        fontWeight={800}
                      >
                        {ln}
                      </text>
                    ))}
                    {t.priceText && (
                      <text
                        x={0}
                        y={t.depth * 0.31}
                        textAnchor="middle"
                        fill={t.priceColor ?? '#065F46'}
                        fontSize={9}
                        fontWeight={900}
                      >
                        {t.priceText}
                      </text>
                    )}
                  </g>

                  {houses > 0 && (
                    <g transform={`translate(0, ${-t.depth * 0.38})`}>
                      <rect
                        x={-11}
                        y={-6}
                        width={22}
                        height={12}
                        rx={3}
                        fill={houses >= 6 ? '#0284C7' : houses === 5 ? '#DC2626' : '#16A34A'}
                        stroke="#FFFFFF"
                        strokeWidth={1}
                      />
                      <text
                        x={0}
                        y={3}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={8}
                        fontWeight={900}
                      >
                        {houses >= 6 ? 'SKY' : houses === 5 ? 'HT' : `${houses}H`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Player Coins Drawn Over Tiles (supports up to 16 players cleanly) */}
            {Array.from(playersBySpace.entries()).map(([spaceIdx, here]) => {
              const tile = tiles[spaceIdx];
              if (!tile) return null;
              const cols = here.length <= 2 ? here.length : here.length <= 4 ? 2 : here.length <= 9 ? 3 : 4;
              const rows = Math.ceil(here.length / cols);
              return here.map((p, slotIdx) => {
                const col = slotIdx % cols;
                const row = Math.floor(slotIdx / cols);
                const px = tile.x + (col - (cols - 1) / 2) * 15;
                const pz = tile.z + (row - (rows - 1) / 2) * 15;
                const isTurn = p.id === game.currentPlayerId;
                return (
                  <g key={p.id} transform={`translate(${px}, ${pz})`}>
                    <title>{`${p.name} (${TOKEN_META[p.token].label})`}</title>
                    {isTurn && (
                      <circle cx={0} cy={0} r={10.5} fill="none" stroke="#FACC15" strokeWidth={2.5} />
                    )}
                    <circle
                      cx={0}
                      cy={0}
                      r={8}
                      fill={p.colorHex}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={8}
                      fontWeight={900}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </text>
                  </g>
                );
              });
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
