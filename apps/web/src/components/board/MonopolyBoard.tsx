import { Component, type ReactNode, useEffect, useRef, useState } from 'react';
import { BOARD_SPACES, type PublicRoomView, type SpaceIndex } from '@monopoly/shared';
import { Box, Eye, Focus, Grid2x2, RotateCcw } from 'lucide-react';
import { BoardSpaceTile } from './BoardSpaceTile';
import { CenterHub } from './CenterHub';
import { SpaceHoverCard } from './SpaceHoverCard';
import { Board3DScene, type CameraPreset } from './three/Board3DScene';
import { CLASSIC_FOLLOW_BOUNDS } from './three/followCamera';
import { computeHopDurationSec, computeHopStepMs } from './three/hopTiming';
import { FollowDistanceControl } from './FollowDistanceControl';
import type { DiceRollEvent } from '../../store/roomStore';
import { useThemeStore } from '../../utils/theme';
import { sfx } from '../../utils/sfx';

interface MonopolyBoardProps {
  room: PublicRoomView;
  youPlayerId: string | null;
  lastDiceEvent: DiceRollEvent | null;
  selectedSpaceIndex: SpaceIndex | null;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function MonopolyBoard({
  room,
  youPlayerId,
  lastDiceEvent,
  selectedSpaceIndex,
  onSelectSpace,
  onIntent,
}: MonopolyBoardProps) {
  const game = room.game;
  const colorMode = useThemeStore((s) => s.colorMode);
  const isLight = colorMode === 'light';
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [hopDurations, setHopDurations] = useState<Record<string, number>>({});
  const [pulseSpaceIndex, setPulseSpaceIndex] = useState<SpaceIndex | null>(null);
  const [hoveredSpaceIndex, setHoveredSpaceIndex] = useState<SpaceIndex | null>(null);
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('ISOMETRIC');
  const [followActive, setFollowActive] = useState(false);
  const [followDistance, setFollowDistance] = useState<number>(CLASSIC_FOLLOW_BOUNDS.default);
  const [cameraVersion, setCameraVersion] = useState(0);

  const animTimerRef = useRef<number | null>(null);
  const diceDelayTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const isAnimatingMoveRef = useRef(false);
  const lastProcessedDiceId = useRef<string | null>(null);
  const playersRef = useRef(room.players);
  playersRef.current = room.players;

  // Sync baseline positions when game state updates
  useEffect(() => {
    if (!game) return;
    setDisplayPositions((prev) => {
      const next: Record<string, number> = {};
      for (const p of room.players) {
        next[p.id] = prev[p.id] ?? p.position;
      }
      return next;
    });
  }, [room.players, game]);

  // Sequenced animation: wait for 3D dice to land (~760ms), then slow -> fast -> slow hop
  useEffect(() => {
    if (!lastDiceEvent || lastDiceEvent.id === lastProcessedDiceId.current) return;
    lastProcessedDiceId.current = lastDiceEvent.id;

    if (animTimerRef.current) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    if (diceDelayTimerRef.current) {
      window.clearTimeout(diceDelayTimerRef.current);
      diceDelayTimerRef.current = null;
    }
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }

    const { playerId, fromPos, toPos } = lastDiceEvent;
    const player = playersRef.current.find((p) => p.id === playerId);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (player?.inJail && toPos === 10) {
      isAnimatingMoveRef.current = false;
      sfx.playJail();
      setDisplayPositions((prev) => ({ ...prev, [playerId]: 10 }));
      setPulseSpaceIndex(10);
      pulseTimerRef.current = window.setTimeout(() => setPulseSpaceIndex(null), 500);
      return;
    }

    const steps = (toPos - fromPos + 40) % 40;
    if (steps === 0) {
      isAnimatingMoveRef.current = false;
      setDisplayPositions((prev) => ({ ...prev, [playerId]: toPos }));
      return;
    }

    isAnimatingMoveRef.current = true;
    // Hold coin at starting space while 3D dice tumble & land
    setDisplayPositions((prev) => ({ ...prev, [playerId]: fromPos }));

    const diceWaitMs = viewMode === '3D' && !prefersReduced ? 760 : 0;

    // Bell-curve step durations: ease-in -> fast cruise -> ease-out (each space gets a distinct jump)
    let currentStep = 0;
    const scheduleNextHop = () => {
      currentStep += 1;
      const stepMs = computeHopStepMs(currentStep, steps, prefersReduced);
      const nextPos = (fromPos + currentStep) % 40;

      setHopDurations((prev) => ({ ...prev, [playerId]: computeHopDurationSec(stepMs) }));
      sfx.playHop();
      setDisplayPositions((prev) => ({ ...prev, [playerId]: nextPos }));
      setPulseSpaceIndex(nextPos);

      if (currentStep >= steps) {
        animTimerRef.current = null;
        isAnimatingMoveRef.current = false;
        pulseTimerRef.current = window.setTimeout(() => setPulseSpaceIndex(null), 500);
        return;
      }

      animTimerRef.current = window.setTimeout(scheduleNextHop, stepMs);
    };

    diceDelayTimerRef.current = window.setTimeout(() => {
      diceDelayTimerRef.current = null;
      scheduleNextHop();
    }, diceWaitMs);

    return () => {
      if (diceDelayTimerRef.current) {
        window.clearTimeout(diceDelayTimerRef.current);
        diceDelayTimerRef.current = null;
      }
      if (animTimerRef.current) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      isAnimatingMoveRef.current = false;
    };
  }, [lastDiceEvent, viewMode]);

  // Keep positions synced for non-dice moves (cards, jail, etc.) when no hop animation is running
  useEffect(() => {
    if (isAnimatingMoveRef.current || animTimerRef.current || diceDelayTimerRef.current) return;
    const next: Record<string, number> = {};
    for (const p of room.players) {
      next[p.id] = p.position;
    }
    setDisplayPositions(next);
  }, [room.players]);

  const classic2DBoard = (
    <div
      className={`relative aspect-square w-full max-w-[min(100%,calc(100dvh-76px))] mx-auto rounded-2xl border-4 overflow-hidden select-none shadow-[0_24px_60px_rgba(2,6,23,0.75)] ${
        isLight
          ? 'border-slate-300 bg-slate-200 ring-1 ring-slate-900/10'
          : 'border-[#2B3150] bg-[#141729] ring-1 ring-indigo-300/10'
      }`}
    >
      <div
        className="grid h-full w-full"
        style={{
          gridTemplateColumns: '1.5fr repeat(9, 1fr) 1.5fr',
          gridTemplateRows: '1.5fr repeat(9, 1fr) 1.5fr',
        }}
      >
        {BOARD_SPACES.map((space) => {
          const propState = game?.properties[space.index];
          const owner = propState?.ownerId
            ? room.players.find((p) => p.id === propState.ownerId)
            : undefined;
          const playersHere = room.players.filter(
            (p) => !p.bankrupt && (displayPositions[p.id] ?? p.position) === space.index,
          );

          return (
            <BoardSpaceTile
              key={space.index}
              space={space}
              propState={propState}
              owner={owner}
              playersHere={playersHere}
              currentPlayerId={game?.currentPlayerId ?? null}
              freeParkingPot={game?.freeParkingPot ?? 0}
              isSelected={selectedSpaceIndex === space.index}
              isLight={isLight}
              onSelect={onSelectSpace}
              onHover={setHoveredSpaceIndex}
            />
          );
        })}

        {/* Richup.io Signature Center Court */}
        <div
          className="relative flex flex-col items-center justify-center p-2 sm:p-4 overflow-hidden"
          style={{
            gridColumn: '2 / 11',
            gridRow: '2 / 11',
            background: isLight
              ? 'radial-gradient(circle at center, #F8FAFC 0%, #E2E8F0 100%)'
              : 'radial-gradient(circle at center, #222742 0%, #15182B 100%)',
          }}
        >
          {/* Subtle Architectural Gridlines & Monogram Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]"
          >
            <span className="-rotate-12 text-3xl sm:text-5xl font-black tracking-[0.22em] text-white">
              MONOPOLY
            </span>
          </div>

          {/* Diagonal Richup Chance Card Stack (Top-Left) */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:flex absolute left-4 top-4 h-16 w-12 -rotate-45 flex-col items-center justify-center rounded-lg border-2 border-dashed border-amber-400/50 bg-amber-500/10 shadow-md"
          >
            <span className="text-base font-black text-amber-400 leading-none">?</span>
            <span className="text-[7px] font-bold uppercase tracking-wider text-amber-300">
              Chance
            </span>
          </div>

          {/* Diagonal Richup Community Chest Stack (Bottom-Right) */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:flex absolute right-4 bottom-4 h-16 w-12 -rotate-45 flex-col items-center justify-center rounded-lg border-2 border-dashed border-sky-400/50 bg-sky-500/10 shadow-md"
          >
            <span className="text-xs font-black text-sky-400 leading-none">CC</span>
            <span className="text-[7px] font-bold uppercase tracking-wider text-sky-300">
              Chest
            </span>
          </div>

          {/* Top-Right 3D Mode Switch tucked cleanly inside center court */}
          {viewMode === '2D' && (
            <button
              type="button"
              onClick={() => setViewMode('3D')}
              className="btn-tactile absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-lg border border-indigo-400/30 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-slate-100 shadow hover:bg-slate-800"
            >
              <Box className="h-3.5 w-3.5 text-emerald-400" />
              3D View
            </button>
          )}

          {/* Hovered Space Quick Preview inside Center Court */}
          {viewMode === '2D' && hoveredSpaceIndex !== null && (
            <div className="pointer-events-none absolute left-2.5 bottom-2.5 z-30 hidden md:block">
              <SpaceHoverCard
                mode="CLASSIC"
                spaceIndex={hoveredSpaceIndex}
                propState={game?.properties[hoveredSpaceIndex]}
                owner={
                  game?.properties[hoveredSpaceIndex]?.ownerId
                    ? room.players.find((p) => p.id === game.properties[hoveredSpaceIndex]?.ownerId)
                    : undefined
                }
                freeParkingPot={game?.freeParkingPot ?? 0}
              />
            </div>
          )}

          <CenterHub
            room={room}
            youPlayerId={youPlayerId}
            onIntent={onIntent}
            variant="center-2d"
            isLight={isLight}
          />
        </div>
      </div>
    </div>
  );

  if (viewMode === '2D') {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center rounded-2xl border border-slate-800/80 bg-[#0F1221] p-1.5 sm:p-2 shadow-2xl">
        {classic2DBoard}
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1120] shadow-2xl select-none">
      {/* 3D WebGL Scene with graceful 2D fallback */}
      <WebGLErrorBoundary fallback={classic2DBoard}>
        <Board3DScene
          room={room}
          displayPositions={displayPositions}
          hopDurations={hopDurations}
          lastRollId={lastDiceEvent?.id ?? null}
          selectedSpaceIndex={selectedSpaceIndex}
          pulseSpaceIndex={pulseSpaceIndex}
          cameraPreset={cameraPreset}
          followActive={followActive}
          followDistance={followDistance}
          onFollowDistanceChange={setFollowDistance}
          cameraVersion={cameraVersion}
          onSelectSpace={onSelectSpace}
          onHoverSpace={setHoveredSpaceIndex}
        />
      </WebGLErrorBoundary>

      {/* Subtle cinematic vignette framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(2,6,23,0.44)_100%)]"
      />

      {/* Top-Left Camera & View Controls + Follow Distance + Hover Card */}
      <div className="pointer-events-none absolute left-2.5 top-2.5 z-20 flex flex-col items-start gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1 shadow-lg backdrop-blur-xs">
          <button
            type="button"
            onClick={() => {
              setCameraPreset('ISOMETRIC');
              setFollowActive(false);
              setCameraVersion((v) => v + 1);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              cameraPreset === 'ISOMETRIC' && !followActive
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="Isometric 3D View"
          >
            <Box className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Isometric</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraPreset('TOP_DOWN');
              setFollowActive(false);
              setCameraVersion((v) => v + 1);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              cameraPreset === 'TOP_DOWN'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="Top-Down View"
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Top-Down</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraPreset('ISOMETRIC');
              setFollowActive((f) => !f);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              followActive
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="Auto-follow active player from movement angle"
          >
            <Focus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Follow</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraPreset('ISOMETRIC');
              setFollowActive(false);
              setFollowDistance(CLASSIC_FOLLOW_BOUNDS.default);
              setCameraVersion((v) => v + 1);
            }}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-800"
            title="Reset Camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setViewMode('2D')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
            title="Switch to Classic 2D Board"
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">2D</span>
          </button>
        </div>

        {followActive && (
          <FollowDistanceControl
            distance={followDistance}
            bounds={CLASSIC_FOLLOW_BOUNDS}
            onChange={setFollowDistance}
          />
        )}

        {/* Hovered Place Details Card */}
        {hoveredSpaceIndex !== null && (
          <div className="pointer-events-none z-30">
            <SpaceHoverCard
              mode="CLASSIC"
              spaceIndex={hoveredSpaceIndex}
              propState={game?.properties[hoveredSpaceIndex]}
              owner={
                game?.properties[hoveredSpaceIndex]?.ownerId
                  ? room.players.find((p) => p.id === game.properties[hoveredSpaceIndex]?.ownerId)
                  : undefined
              }
              freeParkingPot={game?.freeParkingPot ?? 0}
            />
          </div>
        )}
      </div>

      {/* Compact Corner / Quick-Inspect Bar (preserves accessible board-space-* test hooks) */}
      <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1 shadow-lg backdrop-blur-xs">
        {[
          { idx: 0, label: 'GO' },
          { idx: 10, label: 'JAIL' },
          { idx: 20, label: 'FREE' },
          { idx: 30, label: 'GTJ' },
        ].map((c) => (
          <button
            key={c.idx}
            type="button"
            data-testid={`board-space-${c.idx}`}
            onClick={() => onSelectSpace(c.idx)}
            className={`rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
              selectedSpaceIndex === c.idx
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Floating Bottom-Center Action HUD (keeps 3D dice tray visible in center) */}
      <div className="pointer-events-none absolute inset-x-2 bottom-2.5 z-20 flex justify-center">
        <div className="pointer-events-auto w-full max-w-sm">
          <CenterHub room={room} youPlayerId={youPlayerId} onIntent={onIntent} />
        </div>
      </div>
    </div>
  );
}
