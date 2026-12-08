import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  MEGA_BOARD_SPACES,
  TRANSIT_BRIDGE_PAIRS,
  type MegaBoardSpace,
  type MegaDieFace,
  type MegaPlayerState,
  type SpaceIndex,
} from '@monopoly/shared';
import {
  MEGA_INNER_RADIUS,
  MEGA_INNER_Y,
  MEGA_OUTER_RADIUS,
  MEGA_OUTER_Y,
  MEGA_SPACE_TRANSFORMS,
  getMegaSpaceTransform,
  getMegaTokenWorldPosition,
} from './megaBoardGeometry';
import { MEGA_COLOR_GROUP_STYLE, formatMoney } from '../../../utils/tokens';
import type { PublicMegaGameView } from '../../../utils/megaTypes';
import { TABLETOP_THEMES, useThemeStore } from '../../../utils/theme';
import { useRoomStore } from '../../../store/roomStore';
import { sfx } from '../../../utils/sfx';
import { Token3D } from '../three/Token3D';
import { Dice3D } from '../three/Dice3D';
import { SpaceHoverCard } from '../SpaceHoverCard';

export type MegaCameraPreset = 'ISOMETRIC' | 'TOP_DOWN' | 'PENTAGON' | 'FOLLOW';

interface MegaBoard3DSceneProps {
  game: PublicMegaGameView;
  players: MegaPlayerState[];
  selectedSpaceIndex: SpaceIndex | null;
  cameraPreset: MegaCameraPreset;
  onChangeCameraPreset?: (preset: MegaCameraPreset) => void;
  isTriplesTeleport: boolean;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onTeleportToSpace?: (spaceIndex: SpaceIndex) => void;
}

function makeMegaTileTexture(
  space: MegaBoardSpace,
  tileHex: string,
  ownerColor?: string,
  mortgaged?: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 480;
  const ctx = canvas.getContext('2d')!;

  const isInner = space.ring === 'INNER_PENTAGON';
  ctx.fillStyle = mortgaged ? '#CBD5E1' : isInner ? '#1E293B' : tileHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = isInner ? '#F59E0B' : '#1E293B';
  ctx.lineWidth = isInner ? 10 : 7;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  if (space.type === 'CITY') {
    const style = MEGA_COLOR_GROUP_STYLE[space.colorGroup];
    ctx.fillStyle = style.hex;
    ctx.fillRect(8, 8, canvas.width - 16, 84);
    ctx.fillStyle = style.textHex;
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(style.short, canvas.width / 2, 60);
  } else if (space.type === 'TRANSIT_HUB' || space.type === 'INNER_HUB') {
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(8, 8, canvas.width - 16, 66);
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(space.type === 'INNER_HUB' ? 'VIP HUB' : 'TRANSIT', canvas.width / 2, 50);
  }

  ctx.fillStyle = isInner ? '#F8FAFC' : '#020617';
  ctx.font = '900 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const words = space.name.split(' ');
  let line = '';
  let y = 178;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 330) {
      ctx.fillText(line, canvas.width / 2, y);
      line = w;
      y += 40;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, canvas.width / 2, y);

  if ('price' in space) {
    ctx.fillStyle = isInner ? '#FCD34D' : '#047857';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(`$${space.price}`, canvas.width / 2, 404);
  } else if ('amount' in space) {
    ctx.fillStyle = '#E11D48';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText(`-$${space.amount}`, canvas.width / 2, 404);
  }

  if (ownerColor) {
    ctx.fillStyle = ownerColor;
    ctx.fillRect(14, 430, canvas.width - 28, 30);
  }

  if (mortgaged) {
    ctx.fillStyle = 'rgba(225, 29, 72, 0.9)';
    ctx.fillRect(102, 195, 180, 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText('MORT', canvas.width / 2, 240);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function MegaTileMesh({
  space,
  tileHex,
  ownerColor,
  houses,
  mortgaged,
  hasDepot,
  isSelected,
  isPulsing,
  isTeleportTarget,
  onClick,
  onHoverChange,
}: {
  space: MegaBoardSpace;
  tileHex: string;
  ownerColor?: string;
  houses: number;
  mortgaged: boolean;
  hasDepot: boolean;
  isSelected: boolean;
  isPulsing: boolean;
  isTeleportTarget: boolean;
  onClick: () => void;
  onHoverChange?: (spaceIndex: SpaceIndex | null) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const t = MEGA_SPACE_TRANSFORMS[space.index]!;
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleProgressRef = useRef(1);
  const texture = useMemo(
    () => makeMegaTileTexture(space, tileHex, ownerColor, mortgaged),
    [space, tileHex, ownerColor, mortgaged],
  );

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  useEffect(() => {
    if (isPulsing) rippleProgressRef.current = 0;
  }, [isPulsing]);

  useFrame((_, delta) => {
    const ripple = rippleRef.current;
    if (!ripple) return;
    if (rippleProgressRef.current < 1) {
      rippleProgressRef.current = Math.min(1, rippleProgressRef.current + Math.min(delta, 0.05) * 2.4);
      const p = rippleProgressRef.current;
      const easeOut = 1 - Math.pow(1 - p, 3);
      ripple.scale.setScalar(0.55 + easeOut * 0.9);
      (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
      ripple.visible = true;
    } else {
      ripple.visible = false;
    }
  });

  return (
    <group
      position={[t.x, t.y, t.z]}
      rotation={[0, t.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHoverChange?.(space.index);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        onHoverChange?.(null);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh receiveShadow castShadow>
        <boxGeometry args={[t.width, 0.08, t.depth]} />
        <meshStandardMaterial
          map={texture}
          emissive={isTeleportTarget ? '#10B981' : isSelected ? '#F59E0B' : hovered ? '#38BDF8' : '#000000'}
          emissiveIntensity={isTeleportTarget ? 0.35 : isSelected ? 0.25 : hovered ? 0.22 : 0}
        />
      </mesh>
      {/* Animated Coin Landing Ripple */}
      <mesh
        ref={rippleRef}
        position={[0, 0.055, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.38, 0.5, 24]} />
        <meshBasicMaterial color="#10B981" transparent opacity={0.9} />
      </mesh>

      {hovered && (
        <Html position={[0, 0.65, 0]} center distanceFactor={14} zIndexRange={[30, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xl">
            <span>{space.name}</span>
            {'price' in space && (
              <span className="ml-1.5 text-emerald-400">${space.price}</span>
            )}
          </div>
        </Html>
      )}

      {/* Buildings: 1-4 Houses, 5 = Hotel, 6 = Skyscraper */}
      {houses > 0 && houses <= 4 && (
        <group position={[0, 0.08, -t.depth * 0.32]}>
          {Array.from({ length: houses }).map((_, idx) => (
            <mesh
              key={idx}
              position={[(idx - (houses - 1) / 2) * 0.17, 0.06, 0]}
              castShadow
            >
              <boxGeometry args={[0.12, 0.12, 0.12]} />
              <meshStandardMaterial color="#16A34A" roughness={0.4} />
            </mesh>
          ))}
        </group>
      )}

      {houses === 5 && (
        <mesh position={[0, 0.14, -t.depth * 0.32]} castShadow>
          <boxGeometry args={[0.26, 0.22, 0.18]} />
          <meshStandardMaterial color="#DC2626" roughness={0.35} />
        </mesh>
      )}

      {houses === 6 && (
        <group position={[0, 0.04, -t.depth * 0.32]}>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.24, 0.56, 0.24]} />
            <meshStandardMaterial
              color="#38BDF8"
              metalness={0.75}
              roughness={0.18}
              emissive="#0284C7"
              emissiveIntensity={0.25}
            />
          </mesh>
          <mesh position={[0, 0.62, 0]}>
            <coneGeometry args={[0.08, 0.14, 4]} />
            <meshStandardMaterial color="#FACC15" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      )}

      {/* Transit Depot */}
      {hasDepot && (
        <mesh position={[0, 0.14, -t.depth * 0.25]} castShadow>
          <cylinderGeometry args={[0.16, 0.18, 0.2, 6]} />
          <meshStandardMaterial color="#F59E0B" metalness={0.6} roughness={0.3} />
        </mesh>
      )}
    </group>
  );
}

function MegaActionDie3D({ face, rollingKey }: { face: MegaDieFace; rollingKey: string }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const spinRef = useRef(0);

  useEffect(() => {
    spinRef.current = 0.7;
  }, [rollingKey]);

  useFrame((_, delta) => {
    if (!meshRef.current || spinRef.current <= 0) return;
    spinRef.current = Math.max(0, spinRef.current - delta);
    meshRef.current.rotation.x += delta * 14;
    meshRef.current.rotation.y += delta * 11;
    if (spinRef.current === 0) {
      meshRef.current.rotation.set(0, 0, 0);
    }
  });

  const label =
    face === 'MR_MONOPOLY'
      ? '🎩 MR.M'
      : face === 'BUS_TICKET'
        ? '🚌 BUS'
        : face === 'RING_SWITCH'
          ? '🌉 RING'
          : face;

  return (
    <group position={[1.35, 0.55, 0]}>
      <mesh ref={meshRef} castShadow>
        <boxGeometry args={[0.62, 0.62, 0.62]} />
        <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.25} />
      </mesh>
      <Html position={[0, 0.52, 0]} center distanceFactor={14}>
        <div className="rounded-lg border border-amber-400/70 bg-slate-950/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 whitespace-nowrap shadow">
          {label}
        </div>
      </Html>
    </group>
  );
}

function TransitBridges3D({ highlighted }: { highlighted: boolean }) {
  return (
    <group>
      {TRANSIT_BRIDGE_PAIRS.map(({ outer, inner }) => {
        const a = getMegaSpaceTransform(outer);
        const b = getMegaSpaceTransform(inner);
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const angle = Math.atan2(b.z - a.z, b.x - a.x);

        return (
          <mesh
            key={`${outer}-${inner}`}
            position={[mx, (MEGA_OUTER_Y + MEGA_INNER_Y) / 2, mz]}
            rotation={[0, -angle, 0]}
            receiveShadow
          >
            <boxGeometry args={[len, 0.08, 0.42]} />
            <meshStandardMaterial
              color={highlighted ? '#38BDF8' : '#475569'}
              emissive={highlighted ? '#0EA5E9' : '#1E293B'}
              emissiveIntensity={highlighted ? 0.75 : 0.15}
              metalness={0.5}
              roughness={0.3}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function CameraRig({
  preset,
  followTarget,
}: {
  preset: MegaCameraPreset;
  followTarget: [number, number, number];
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const userInteractingRef = useRef(false);
  const animatingPresetRef = useRef(true);
  const targetPos = useRef(new THREE.Vector3(0, 12.2, 13.0));
  const lookAt = useRef(new THREE.Vector3(0, 0, 0));
  const pointerTarget = useRef({ x: 0, y: 0 });
  const pointerSmooth = useRef({ x: 0, y: 0 });
  const prevParallax = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const dom = gl.domElement;
    let rect = dom.getBoundingClientRect();
    const updateRect = () => {
      rect = dom.getBoundingClientRect();
    };
    const ro = new ResizeObserver(updateRect);
    ro.observe(dom);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !rect.width || !rect.height) return;
      pointerTarget.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerTarget.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };
    const onLeave = () => {
      pointerTarget.current.x = 0;
      pointerTarget.current.y = 0;
    };
    dom.addEventListener('pointermove', onMove, { passive: true });
    dom.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', updateRect, { passive: true });
    return () => {
      ro.disconnect();
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', updateRect);
    };
  }, [gl]);

  useEffect(() => {
    animatingPresetRef.current = true;
    prevParallax.current = { x: 0, y: 0 };
    if (preset === 'ISOMETRIC') {
      targetPos.current.set(0, 12.2, 13.0);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'TOP_DOWN') {
      targetPos.current.set(0, 21.5, 0.01);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'PENTAGON') {
      targetPos.current.set(0, 8.2, 8.2);
      lookAt.current.set(0, 0.3, 0);
    } else {
      targetPos.current.set(followTarget[0] * 0.65, 8.8, followTarget[2] * 0.65 + 7.2);
      lookAt.current.set(followTarget[0] * 0.45, 0.2, followTarget[2] * 0.45);
    }
  }, [preset, followTarget]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || userInteractingRef.current) return;

    const dt = Math.min(delta, 1 / 30);
    const lerpFactor = Math.min(1, dt * 4.5);
    if (preset === 'FOLLOW') {
      camera.position.lerp(targetPos.current, lerpFactor);
      controls.target.lerp(lookAt.current, lerpFactor);
      controls.update();
      return;
    }

    if (animatingPresetRef.current) {
      camera.position.lerp(targetPos.current, lerpFactor);
      controls.target.lerp(lookAt.current, lerpFactor);
      controls.update();
      if (
        camera.position.distanceTo(targetPos.current) < 0.08 &&
        controls.target.distanceTo(lookAt.current) < 0.08
      ) {
        animatingPresetRef.current = false;
      }
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const alpha = 1 - Math.pow(1 - 0.055, dt * 60);
    pointerSmooth.current.x += (pointerTarget.current.x - pointerSmooth.current.x) * alpha;
    pointerSmooth.current.y += (pointerTarget.current.y - pointerSmooth.current.y) * alpha;

    const nextX = Math.round(pointerSmooth.current.x * 1000) / 1000 * 0.42;
    const nextY = Math.round(pointerSmooth.current.y * 1000) / 1000 * -0.24;
    const dx = nextX - prevParallax.current.x;
    const dy = nextY - prevParallax.current.y;

    if (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4) {
      camera.position.x += dx;
      camera.position.y += dy;
      controls.target.x += dx * 0.35;
      controls.target.y += dy * 0.35;
      controls.update();
      prevParallax.current.x = nextX;
      prevParallax.current.y = nextY;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2.15}
      minDistance={5.5}
      maxDistance={28}
      onStart={() => {
        userInteractingRef.current = true;
        animatingPresetRef.current = false;
      }}
      onEnd={() => {
        userInteractingRef.current = false;
      }}
    />
  );
}

export function MegaBoard3DScene({
  game,
  players,
  selectedSpaceIndex,
  cameraPreset,
  onChangeCameraPreset,
  isTriplesTeleport,
  onSelectSpace,
  onTeleportToSpace,
}: MegaBoard3DSceneProps) {
  const [now] = useState(() => Date.now());
  const [hoveredSpaceIndex, setHoveredSpaceIndex] = useState<SpaceIndex | null>(null);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [hopDurations, setHopDurations] = useState<Record<string, number>>({});
  const [pulseSpaceIndex, setPulseSpaceIndex] = useState<SpaceIndex | null>(null);

  const lastDiceEvent = useRoomStore((s) => s.lastDiceEvent);
  const themeId = useThemeStore((s) => s.themeId);
  const theme = TABLETOP_THEMES[themeId];

  const animTimerRef = useRef<number | null>(null);
  const diceDelayTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const isAnimatingMoveRef = useRef(false);
  const lastProcessedDiceId = useRef<string | null>(null);
  const playersRef = useRef(players);
  playersRef.current = players;

  // Sequenced slow -> fast -> slow coin jump along the Heptagon / Pentagon after dice settle
  useEffect(() => {
    if (!lastDiceEvent || lastDiceEvent.id === lastProcessedDiceId.current) return;
    lastProcessedDiceId.current = lastDiceEvent.id;

    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    if (diceDelayTimerRef.current) window.clearTimeout(diceDelayTimerRef.current);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);

    const { playerId, fromPos, toPos } = lastDiceEvent;
    const player = playersRef.current.find((p) => p.id === playerId);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!player || fromPos === toPos) {
      isAnimatingMoveRef.current = false;
      setDisplayPositions((prev) => ({ ...prev, [playerId]: toPos }));
      return;
    }

    // Determine clockwise path along current ring (0..55 Outer or 56..80 Inner)
    const isOuterPath = fromPos <= 55 && toPos <= 55;
    const isInnerPath = fromPos >= 56 && toPos >= 56;
    const pathSteps: number[] = [];

    if (isOuterPath) {
      const count = (toPos - fromPos + 56) % 56;
      for (let i = 1; i <= count; i++) pathSteps.push((fromPos + i) % 56);
    } else if (isInnerPath) {
      const count = ((toPos - 56) - (fromPos - 56) + 25) % 25;
      for (let i = 1; i <= count; i++) pathSteps.push(56 + (((fromPos - 56) + i) % 25));
    } else {
      pathSteps.push(toPos);
    }

    if (pathSteps.length === 0) {
      isAnimatingMoveRef.current = false;
      setDisplayPositions((prev) => ({ ...prev, [playerId]: toPos }));
      return;
    }

    isAnimatingMoveRef.current = true;
    setDisplayPositions((prev) => ({ ...prev, [playerId]: fromPos }));

    const diceWaitMs = prefersReduced ? 0 : 760;
    const total = pathSteps.length;
    const getStepMs = (k: number) => {
      if (prefersReduced) return 40;
      if (total === 1) return 240;
      const u = (k - 0.5) / total;
      const midSpeed = Math.sin(u * Math.PI);
      return Math.round(260 - 155 * midSpeed);
    };

    let idx = 0;
    const stepNext = () => {
      const nextPos = pathSteps[idx]!;
      const stepMs = getStepMs(idx + 1);
      idx += 1;
      setHopDurations((prev) => ({ ...prev, [playerId]: Math.max(0.08, (stepMs * 0.85) / 1000) }));
      sfx.playHop();
      setDisplayPositions((prev) => ({ ...prev, [playerId]: nextPos }));
      setPulseSpaceIndex(nextPos);

      if (idx >= total) {
        animTimerRef.current = null;
        isAnimatingMoveRef.current = false;
        pulseTimerRef.current = window.setTimeout(() => setPulseSpaceIndex(null), 500);
        return;
      }
      animTimerRef.current = window.setTimeout(stepNext, stepMs);
    };

    diceDelayTimerRef.current = window.setTimeout(() => {
      diceDelayTimerRef.current = null;
      stepNext();
    }, diceWaitMs);

    return () => {
      if (diceDelayTimerRef.current) window.clearTimeout(diceDelayTimerRef.current);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      isAnimatingMoveRef.current = false;
    };
  }, [lastDiceEvent]);

  useEffect(() => {
    if (isAnimatingMoveRef.current || animTimerRef.current || diceDelayTimerRef.current) return;
    const next: Record<string, number> = {};
    for (const p of players) next[p.id] = p.position;
    setDisplayPositions(next);
  }, [players]);

  const currentPlayer = players.find((p) => p.id === game.currentPlayerId);
  const currentDisplayPos = currentPlayer
    ? (displayPositions[currentPlayer.id] ?? currentPlayer.position)
    : 0;
  const followTarget = currentPlayer
    ? getMegaTokenWorldPosition(currentDisplayPos, 0, 1)
    : ([0, 0, 0] as [number, number, number]);

  const highlightBridges =
    game.phase === 'AWAITING_RING_BRIDGE_CHOICE' ||
    game.lastRoll?.megaDie === 'RING_SWITCH' ||
    (currentPlayer?.busTickets ?? 0) > 0;

  const rollKey = game.lastRoll
    ? `${game.turnNumber}-${game.lastRoll.d1}-${game.lastRoll.d2}-${game.lastRoll.megaDie}`
    : `init-${now}`;

  const currentSpace = MEGA_BOARD_SPACES[currentDisplayPos];
  const presetOptions: Array<{ preset: MegaCameraPreset; label: string; keyHint: string }> = [
    { preset: 'ISOMETRIC', label: 'Iso', keyHint: '1' },
    { preset: 'TOP_DOWN', label: 'Top', keyHint: '2' },
    { preset: 'PENTAGON', label: 'VIP', keyHint: '3' },
    { preset: 'FOLLOW', label: 'Follow', keyHint: '4' },
  ];

  return (
    <div
      className="relative h-full w-full min-h-[380px] rounded-2xl border border-slate-800 overflow-hidden shadow-2xl"
      style={{ backgroundColor: theme.sceneBg }}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        camera={{ position: [0, 12.2, 13.0], fov: 48 }}
      >
        <color attach="background" args={[theme.sceneBg]} />
        <fog attach="fog" args={[theme.sceneBg, 28, 52]} />

        {/* 3-Point Studio PBR Lighting */}
        <ambientLight intensity={0.45} />
        <hemisphereLight args={['#F8FAFC', '#1E293B', 0.6]} />
        <directionalLight
          position={[12, 22, 10]}
          intensity={1.45}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={2}
          shadow-camera-far={48}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />
        <directionalLight position={[-10, 8, -10]} intensity={0.45} color="#93C5FD" />
        <pointLight position={[0, 5.5, 0]} intensity={0.85} color="#FDE68A" />

        <CameraRig preset={cameraPreset} followTarget={followTarget} />

        {/* Outer Heptagon Base Plate */}
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <cylinderGeometry args={[MEGA_OUTER_RADIUS + 1.15, MEGA_OUTER_RADIUS + 1.35, 0.14, 7]} />
          <meshStandardMaterial color={theme.boardFrame} roughness={0.75} metalness={0.15} />
        </mesh>

        {/* Elevated Inner Pentagon Base Plate */}
        <mesh position={[0, 0.18, 0]} receiveShadow>
          <cylinderGeometry args={[MEGA_INNER_RADIUS + 0.9, MEGA_INNER_RADIUS + 1.0, 0.16, 5]} />
          <meshStandardMaterial color={theme.uiBg} metalness={0.45} roughness={0.4} />
        </mesh>

        {/* Central Mega Vault Arena */}
        <mesh position={[0, 0.28, 0]} receiveShadow>
          <cylinderGeometry args={[3.4, 3.5, 0.06, 32]} />
          <meshStandardMaterial color="#134E4A" roughness={0.7} />
        </mesh>

        <Html position={[0, 0.38, -1.65]} center distanceFactor={16}>
          <div className="rounded-xl border border-amber-400/50 bg-slate-950/90 px-3 py-1 text-center shadow-lg pointer-events-none">
            <div className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
              Central Mega Vault
            </div>
            <div className="text-sm font-black text-white">{formatMoney(game.megaVaultPot)}</div>
          </div>
        </Html>

        {/* 5 Radial Transit Bridges */}
        <TransitBridges3D highlighted={highlightBridges} />

        {/* 81 Board Spaces */}
        {MEGA_BOARD_SPACES.map((space) => {
          const prop = game.properties[space.index];
          const owner = prop?.ownerId ? players.find((p) => p.id === prop.ownerId) : undefined;
          return (
            <MegaTileMesh
              key={space.index}
              space={space}
              tileHex={theme.boardTile}
              ownerColor={owner?.colorHex}
              houses={prop?.houses ?? 0}
              mortgaged={prop?.mortgaged ?? false}
              hasDepot={prop?.hasDepot ?? false}
              isSelected={selectedSpaceIndex === space.index}
              isPulsing={pulseSpaceIndex === space.index}
              isTeleportTarget={isTriplesTeleport}
              onHoverChange={setHoveredSpaceIndex}
              onClick={() => {
                if (isTriplesTeleport && onTeleportToSpace) {
                  onTeleportToSpace(space.index);
                } else {
                  onSelectSpace(space.index);
                }
              }}
            />
          );
        })}

        {/* 12 Player Tokens */}
        {players
          .filter((p) => !p.bankrupt)
          .map((player) => {
            const activePos = displayPositions[player.id] ?? player.position;
            const atSame = players.filter(
              (o) => !o.bankrupt && (displayPositions[o.id] ?? o.position) === activePos,
            );
            const slotIdx = atSame.findIndex((o) => o.id === player.id);
            const [tx, ty, tz] = getMegaTokenWorldPosition(
              activePos,
              Math.max(0, slotIdx),
              atSame.length,
            );
            return (
              <Token3D
                key={player.id}
                player={player}
                targetX={tx}
                targetZ={tz}
                baseY={ty + 0.02}
                scaleFactor={1.85}
                hopDurationSec={hopDurations[player.id]}
                isCurrentTurn={player.id === game.currentPlayerId}
              />
            );
          })}

        {/* 3 Dice in Central Arena */}
        {game.lastRoll && (
          <group position={[0, 0.2, 0.55]}>
            <Dice3D
              d1={game.lastRoll.d1}
              d2={game.lastRoll.d2}
              rollId={rollKey}
            />
            <MegaActionDie3D face={game.lastRoll.megaDie} rollingKey={rollKey} />
          </group>
        )}
      </Canvas>

      {/* Top-Right On-Canvas Camera Preset Controls */}
      {onChangeCameraPreset && (
        <div
          className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1 backdrop-blur shadow-lg"
          role="group"
          aria-label="Board camera views"
        >
          {presetOptions.map(({ preset, label, keyHint }) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeCameraPreset(preset)}
              title={`${label} view (shortcut ${keyHint})`}
              className={`btn-tactile rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors duration-150 ${
                cameraPreset === preset
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {label}
              <span className="ml-1 hidden sm:inline text-[9px] opacity-60">{keyHint}</span>
            </button>
          ))}
        </div>
      )}

      {/* Hovered Place Details Card or Current Landed Space Pill */}
      {hoveredSpaceIndex !== null ? (
        <div className="pointer-events-none absolute left-3 top-3 z-30">
          <SpaceHoverCard
            mode="MEGA"
            spaceIndex={hoveredSpaceIndex}
            propState={game.properties[hoveredSpaceIndex]}
            owner={
              game.properties[hoveredSpaceIndex]?.ownerId
                ? players.find((p) => p.id === game.properties[hoveredSpaceIndex]?.ownerId)
                : undefined
            }
            megaVaultPot={game.megaVaultPot}
          />
        </div>
      ) : currentSpace ? (
        <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-[260px] rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 backdrop-blur shadow-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            <span>#{currentSpace.index}</span>
            <span>·</span>
            <span>{currentSpace.ring === 'INNER_PENTAGON' ? 'Inner Pentagon' : 'Outer Heptagon'}</span>
          </div>
          <div className="truncate text-xs font-extrabold text-white">{currentSpace.name}</div>
          <div className="text-[10px] text-slate-400">Hover any tile for details · Click to inspect</div>
        </div>
      ) : null}
    </div>
  );
}
