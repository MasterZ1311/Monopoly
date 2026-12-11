import { useEffect, useMemo, useRef, useState } from 'react';
import { Grid2x2, RotateCcw } from 'lucide-react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  MEGA_BOARD_SPACES,
  TRANSIT_BRIDGE_PAIRS,
  ULTIMATE_BOARD_SPACES,
  getCanonicalDeedIndex,
  getUltimateTrackForIndex,
  type MegaDieFace,
  type MegaPlayerState,
  type SpaceIndex,
  type UltimatePlayerState,
} from '@monopoly/shared';
import {
  MEGA_INNER_RADIUS,
  MEGA_INNER_Y,
  MEGA_OUTER_RADIUS,
  MEGA_OUTER_Y,
  getMegaSpaceTransform,
  getMegaTokenWorldPosition,
} from './megaBoardGeometry';
import {
  ULTIMATE_INNER_RADIUS,
  ULTIMATE_INNER_Y,
  ULTIMATE_MIDDLE_RADIUS,
  ULTIMATE_MIDDLE_Y,
  ULTIMATE_OUTER_RADIUS,
  ULTIMATE_OUTER_Y,
  ULTIMATE_TRANSIT_SEGMENTS,
  getUltimateBoardTrackLabel,
  getUltimateSpaceTransform,
  getUltimateTokenWorldPosition,
} from './ultimateBoardGeometry';
import {
  MEGA_COLOR_GROUP_STYLE,
  ULTIMATE_COLOR_GROUP_STYLE,
  formatMoney,
} from '../../../utils/tokens';
import type { PublicMegaGameView, PublicUltimateGameView } from '../../../utils/megaTypes';
import { TABLETOP_THEMES, useEcoGraphics, useThemeStore } from '../../../utils/theme';
import { useRoomStore } from '../../../store/roomStore';
import { sfx } from '../../../utils/sfx';
import { Token3D } from '../three/Token3D';
import { Dice3D } from '../three/Dice3D';
import { GlbModel } from '../three/GlbModel';
import { CinematicLightingRig } from '../three/StudioEnvironment';
import { useTabletopPbrTextures } from '../three/pbrTextures';
import { BOARD_TOP_Y } from '../three/boardGeometry';
import {
  MEGA_FOLLOW_BOUNDS,
  ULTIMATE_FOLLOW_BOUNDS,
  clampFollowDistance,
  createFollowRigState,
  getMegaMovementAngle,
  getUltimateMovementAngle,
  stepFollowCamera,
  syncFollowStateFromCamera,
} from '../three/followCamera';
import { computeHopDurationSec, computeHopStepMs } from '../three/hopTiming';
import { FollowDistanceControl } from '../FollowDistanceControl';
import { SpaceHoverCard } from '../SpaceHoverCard';
import { Mega2DBoard } from './Mega2DBoard';

export type MegaCameraPreset = 'ISOMETRIC' | 'TOP_DOWN' | 'PENTAGON' | 'FOLLOW';

interface MegaBoard3DSceneProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  selectedSpaceIndex: SpaceIndex | null;
  cameraPreset: MegaCameraPreset;
  onChangeCameraPreset?: (preset: MegaCameraPreset) => void;
  isTriplesTeleport: boolean;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onTeleportToSpace?: (spaceIndex: SpaceIndex) => void;
}

interface UnifiedTileVisual {
  index: SpaceIndex;
  name: string;
  isVIP: boolean;
  bandHex?: string;
  bandTextHex?: string;
  bandLabel?: string;
  price?: number;
  amount?: number;
}

function toTileVisual(spaceIndex: SpaceIndex, isUltimate: boolean): UnifiedTileVisual {
  if (!isUltimate) {
    const s = MEGA_BOARD_SPACES[spaceIndex]!;
    const isVIP = s.ring === 'INNER_PENTAGON';
    if (s.type === 'CITY') {
      const st = MEGA_COLOR_GROUP_STYLE[s.colorGroup];
      return {
        index: s.index,
        name: s.name,
        isVIP,
        bandHex: st.hex,
        bandTextHex: st.textHex,
        bandLabel: st.short,
        price: s.price,
      };
    }
    if (s.type === 'TRANSIT_HUB' || s.type === 'INNER_HUB') {
      return {
        index: s.index,
        name: s.name,
        isVIP,
        bandHex: '#0EA5E9',
        bandTextHex: '#0F172A',
        bandLabel: s.type === 'INNER_HUB' ? 'VIP HUB' : 'TRANSIT',
        price: 'price' in s ? s.price : undefined,
      };
    }
    return {
      index: s.index,
      name: s.name,
      isVIP,
      price: 'price' in s ? s.price : undefined,
      amount: 'amount' in s ? s.amount : undefined,
    };
  }

  const s = ULTIMATE_BOARD_SPACES[spaceIndex]!;
  const isVIP = s.track === 'INNER';
  if (s.type === 'STREET') {
    const st = ULTIMATE_COLOR_GROUP_STYLE[s.colorGroup];
    return {
      index: s.index,
      name: s.name,
      isVIP,
      bandHex: st.hex,
      bandTextHex: st.textHex,
      bandLabel: st.short,
      price: s.price,
    };
  }
  if (s.type === 'RAILROAD') {
    return {
      index: s.index,
      name: s.name,
      isVIP,
      bandHex: '#0EA5E9',
      bandTextHex: '#0F172A',
      bandLabel: 'STATION',
      price: s.price,
    };
  }
  if (s.type === 'CAB_COMPANY') {
    return {
      index: s.index,
      name: s.name,
      isVIP,
      bandHex: '#FACC15',
      bandTextHex: '#0F172A',
      bandLabel: 'CAB CO',
      price: s.price,
    };
  }
  if (s.type === 'UTILITY') {
    return {
      index: s.index,
      name: s.name,
      isVIP,
      bandHex: '#38BDF8',
      bandTextHex: '#0F172A',
      bandLabel: 'UTILITY',
      price: s.price,
    };
  }
  if (
    s.type === 'HOLLAND_TUNNEL' ||
    s.type === 'CORNER_SUBWAY' ||
    s.type === 'REVERSE_DIRECTION' ||
    s.type === 'CORNER_PAY_DAY' ||
    s.type === 'CORNER_BONUS' ||
    s.type === 'CORNER_SQUEEZE_PLAY' ||
    s.type === 'CORNER_ROLL_THREE'
  ) {
    return {
      index: s.index,
      name: s.name,
      isVIP,
      bandHex: s.type === 'CORNER_PAY_DAY' || s.type === 'CORNER_BONUS' ? '#10B981' : '#8B5CF6',
      bandTextHex: '#FFFFFF',
      bandLabel:
        s.type === 'HOLLAND_TUNNEL'
          ? 'TUNNEL'
          : s.type === 'CORNER_SUBWAY'
            ? 'SUBWAY'
            : s.type === 'REVERSE_DIRECTION'
              ? 'REVERSE'
              : s.type === 'CORNER_PAY_DAY'
                ? 'PAY DAY'
                : s.type === 'CORNER_BONUS'
                  ? 'BONUS'
                  : s.type === 'CORNER_ROLL_THREE'
                    ? 'ROLL 3'
                    : 'SQUEEZE',
    };
  }
  return {
    index: s.index,
    name: s.name,
    isVIP,
    price: 'price' in s && typeof s.price === 'number' ? s.price : undefined,
    amount: 'amount' in s && typeof s.amount === 'number' ? s.amount : undefined,
  };
}

function makeUnifiedTileTexture(
  tile: UnifiedTileVisual,
  tileHex: string,
  ownerColor?: string,
  mortgaged?: boolean,
  isEco = false,
): THREE.CanvasTexture {
  // High-visibility typography at 1.0 scale on High and 0.6875 on Eco (keeps VRAM low while crisp).
  const texScale = isEco ? 0.6875 : 1.0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(384 * texScale);
  canvas.height = Math.round(480 * texScale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(texScale, texScale);

  ctx.fillStyle = mortgaged ? '#CBD5E1' : tile.isVIP ? '#0F172A' : tileHex;
  ctx.fillRect(0, 0, 384, 480);

  ctx.strokeStyle = tile.isVIP ? '#F59E0B' : '#0F172A';
  ctx.lineWidth = tile.isVIP ? 12 : 9;
  ctx.strokeRect(4, 4, 376, 472);

  if (tile.bandHex) {
    ctx.fillStyle = tile.bandHex;
    ctx.fillRect(9, 9, 366, 94);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(9, 99, 366, 4);
    if (tile.bandLabel) {
      ctx.fillStyle = tile.bandTextHex ?? '#FFFFFF';
      ctx.font = '900 32px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tile.bandLabel, 192, 68, 344);
    }
  }

  // Dynamic font auto-sizing so long Indian city/place names stay huge and never clip
  const words = tile.name.split(' ');
  const bodyTop = tile.bandHex ? 120 : 48;
  const bodyBottom = tile.price !== undefined || tile.amount !== undefined ? 356 : 422;
  const maxWidth = 344;

  let chosenSize = 48;
  let chosenLines: string[] = [];
  for (const fontSize of [48, 43, 39, 35, 31]) {
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const lines: string[] = [];
    let current = '';
    let oversizedWord = false;
    for (const w of words) {
      if (ctx.measureText(w).width > maxWidth) {
        oversizedWord = true;
      }
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    const lineHeight = fontSize * 1.14;
    if ((!oversizedWord && lines.length * lineHeight <= bodyBottom - bodyTop) || fontSize === 31) {
      chosenSize = fontSize;
      chosenLines = lines.slice(0, 4);
      break;
    }
  }

  ctx.fillStyle = tile.isVIP ? '#F8FAFC' : '#020617';
  ctx.font = `900 ${chosenSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = chosenSize * 1.14;
  const totalTextH = chosenLines.length * lineH;
  const startY = (bodyTop + bodyBottom) / 2 - totalTextH / 2 + lineH / 2;
  chosenLines.forEach((ln, idx) => {
    ctx.fillText(ln, 192, startY + idx * lineH, maxWidth);
  });

  if (tile.price !== undefined) {
    ctx.fillStyle = tile.isVIP ? 'rgba(245, 158, 11, 0.2)' : 'rgba(4, 120, 87, 0.12)';
    ctx.fillRect(24, 360, 336, 60);
    ctx.fillStyle = tile.isVIP ? '#FCD34D' : '#065F46';
    ctx.font = '900 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(`₹${tile.price.toLocaleString('en-IN')}`, 192, 392, 320);
  } else if (tile.amount !== undefined) {
    ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
    ctx.fillRect(24, 360, 336, 60);
    ctx.fillStyle = '#BE123C';
    ctx.font = '900 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(`-₹${tile.amount.toLocaleString('en-IN')}`, 192, 392, 320);
  }

  ctx.textBaseline = 'alphabetic';

  if (ownerColor) {
    ctx.fillStyle = ownerColor;
    ctx.fillRect(14, 430, 356, 34);
  }

  if (mortgaged) {
    ctx.fillStyle = 'rgba(225, 29, 72, 0.92)';
    ctx.fillRect(86, 195, 212, 74);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.fillText('MORT', 192, 246);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isEco ? 1 : 4;
  if (isEco) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

function MegaTileMesh({
  tile,
  transform,
  tileHex,
  ownerColor,
  houses,
  mortgaged,
  hasDepot,
  isSelected,
  isPulsing,
  isTargetHighlight,
  onClick,
  onHoverChange,
}: {
  tile: UnifiedTileVisual;
  transform: { x: number; y: number; z: number; width: number; depth: number; rotY: number };
  tileHex: string;
  ownerColor?: string;
  houses: number;
  mortgaged: boolean;
  hasDepot: boolean;
  isSelected: boolean;
  isPulsing: boolean;
  isTargetHighlight: boolean;
  onClick: () => void;
  onHoverChange?: (spaceIndex: SpaceIndex | null) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const isEco = useEcoGraphics();
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleProgressRef = useRef(1);
  const texture = useMemo(
    () => makeUnifiedTileTexture(tile, tileHex, ownerColor, mortgaged, isEco),
    [tile, tileHex, ownerColor, mortgaged, isEco],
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
      position={[transform.x, transform.y, transform.z]}
      rotation={[0, transform.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHoverChange?.(tile.index);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        onHoverChange?.(null);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh receiveShadow castShadow>
        <boxGeometry args={[transform.width, 0.08, transform.depth]} />
        <meshStandardMaterial
          map={texture}
          emissive={
            isTargetHighlight ? '#10B981' : isSelected ? '#F59E0B' : hovered ? '#38BDF8' : '#000000'
          }
          emissiveIntensity={isTargetHighlight ? 0.35 : isSelected ? 0.25 : hovered ? 0.22 : 0}
        />
      </mesh>
      <mesh
        ref={rippleRef}
        position={[0, 0.055, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.36, 0.48, 24]} />
        <meshBasicMaterial color="#10B981" transparent opacity={0.9} />
      </mesh>

      {hovered && (
        <Html position={[0, 0.65, 0]} center distanceFactor={14} zIndexRange={[30, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xl">
            <span>{tile.name}</span>
            {tile.price !== undefined && (
              <span className="ml-1.5 text-emerald-400">₹{tile.price}</span>
            )}
          </div>
        </Html>
      )}

      {/* Buildings: 1-4 Houses, 5 = Hotel, 6 = Skyscraper */}
      {houses > 0 && houses <= 4 && (
        <group position={[0, 0.04, -transform.depth * 0.32]}>
          {Array.from({ length: houses }).map((_, idx) => (
            <GlbModel
              key={idx}
              url="/assets/models/house.glb"
              position={[(idx - (houses - 1) / 2) * 0.17, 0, 0]}
              scale={0.16}
              fallback={
                <mesh position={[(idx - (houses - 1) / 2) * 0.16, 0.06, 0]} castShadow>
                  <boxGeometry args={[0.11, 0.11, 0.11]} />
                  <meshStandardMaterial color="#16A34A" roughness={0.4} />
                </mesh>
              }
            />
          ))}
        </group>
      )}

      {houses === 5 && (
        <GlbModel
          url="/assets/models/hotel.glb"
          position={[0, 0.04, -transform.depth * 0.32]}
          scale={0.32}
          fallback={
            <mesh position={[0, 0.14, -transform.depth * 0.32]} castShadow>
              <boxGeometry args={[0.24, 0.2, 0.16]} />
              <meshStandardMaterial color="#DC2626" roughness={0.35} />
            </mesh>
          }
        />
      )}

      {houses === 6 && (
        <GlbModel
          url="/assets/models/skyscraper.glb"
          position={[0, 0.04, -transform.depth * 0.32]}
          scale={0.78}
          fallback={
            <group position={[0, 0.04, -transform.depth * 0.32]}>
              <mesh position={[0, 0.26, 0]} castShadow>
                <boxGeometry args={[0.22, 0.52, 0.22]} />
                <meshStandardMaterial
                  color="#38BDF8"
                  metalness={0.75}
                  roughness={0.18}
                  emissive="#0284C7"
                  emissiveIntensity={0.25}
                />
              </mesh>
              <mesh position={[0, 0.58, 0]}>
                <coneGeometry args={[0.075, 0.13, 4]} />
                <meshStandardMaterial color="#FACC15" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          }
        />
      )}

      {hasDepot && (
        <GlbModel
          url="/assets/models/transit-depot.glb"
          position={[0, 0.04, -transform.depth * 0.25]}
          scale={0.42}
          fallback={
            <mesh position={[0, 0.13, -transform.depth * 0.25]} castShadow>
              <cylinderGeometry args={[0.15, 0.17, 0.18, 6]} />
              <meshStandardMaterial color="#F59E0B" metalness={0.6} roughness={0.3} />
            </mesh>
          }
        />
      )}
    </group>
  );
}

// BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
const MEGA_DIE_FACES: readonly MegaDieFace[] = [
  'RING_SWITCH', // +X
  'BUS_TICKET', // -X
  '+1', // +Y
  'MR_MONOPOLY', // -Y
  '+2', // +Z
  '+3', // -Z
];

const megaDieTexCache = new Map<MegaDieFace, THREE.CanvasTexture>();

function getMegaDieFaceTexture(face: MegaDieFace, isUltimate: boolean): THREE.CanvasTexture {
  const key = `${face}_${isUltimate ? 'U' : 'P'}` as unknown as MegaDieFace;
  const cached = megaDieTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 232, 232);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (face === 'MR_MONOPOLY') {
    ctx.fillStyle = '#FDE68A';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('🎩', 128, 104);
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('MR. M', 128, 184);
  } else if (face === 'BUS_TICKET') {
    ctx.fillStyle = '#38BDF8';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('🚌', 128, 104);
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText('BUS', 128, 184);
  } else if (face === 'RING_SWITCH') {
    ctx.fillStyle = '#34D399';
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillText(isUltimate ? '🚂' : '🌉', 128, 104);
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(isUltimate ? 'TRACK' : 'RING', 128, 184);
  } else {
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 108px system-ui, sans-serif';
    ctx.fillText(face, 128, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  megaDieTexCache.set(key, tex);
  return tex;
}

function getMegaDieTargetEuler(face: MegaDieFace): THREE.Euler {
  switch (face) {
    case '+1':
      return new THREE.Euler(0, 0, 0);
    case 'MR_MONOPOLY':
      return new THREE.Euler(Math.PI, 0, 0);
    case '+2':
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case '+3':
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 'RING_SWITCH':
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 'BUS_TICKET':
      return new THREE.Euler(0, 0, -Math.PI / 2);
  }
}

const MEGA_DIE_SIZE = 0.58;
const MEGA_DIE_REST_Y = BOARD_TOP_Y + MEGA_DIE_SIZE / 2;
const MEGA_DIE_REST_POS: [number, number, number] = [1.45, MEGA_DIE_REST_Y, 0.1];
const MEGA_DIE_THROW_FROM: [number, number, number] = [2.6, MEGA_DIE_REST_Y + 1.5, 2.5];

function MegaActionDie3D({
  face,
  rollId,
  isUltimate,
}: {
  face: MegaDieFace;
  rollId: string | null;
  isUltimate: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const lastRollIdRef = useRef<string | null>(null);
  const animRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    targetQuat: THREE.Quaternion;
    spinAxis: THREE.Vector3;
  }>({
    active: false,
    elapsed: 0,
    duration: 1.0,
    targetQuat: new THREE.Quaternion().setFromEuler(getMegaDieTargetEuler(face)),
    spinAxis: new THREE.Vector3(0.8, 1.1, -0.5).normalize(),
  });

  const materials = useMemo(
    () =>
      MEGA_DIE_FACES.map(
        (f) =>
          new THREE.MeshStandardMaterial({
            map: getMegaDieFaceTexture(f, isUltimate),
            roughness: 0.28,
            metalness: 0.35,
          }),
      ),
    [isUltimate],
  );

  useEffect(() => {
    const targetQuat = new THREE.Quaternion().setFromEuler(getMegaDieTargetEuler(face));
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.25);
    targetQuat.premultiply(yawQuat);

    if (rollId && rollId !== lastRollIdRef.current) {
      lastRollIdRef.current = rollId;
      animRef.current = {
        active: true,
        elapsed: 0,
        duration: 1.02,
        targetQuat,
        spinAxis: new THREE.Vector3(0.9, 1.15, -0.45).normalize(),
      };
    } else if (animRef.current.active) {
      animRef.current.targetQuat.copy(targetQuat);
    } else if (meshRef.current) {
      meshRef.current.position.set(...MEGA_DIE_REST_POS);
      meshRef.current.quaternion.copy(targetQuat);
    }
  }, [face, rollId]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const anim = animRef.current;
    if (!mesh || !anim.active) return;

    anim.elapsed += Math.min(delta, 0.05);
    const t = Math.min(anim.elapsed / anim.duration, 1);

    const easeOut = 1 - Math.pow(1 - t, 3);
    const x = THREE.MathUtils.lerp(MEGA_DIE_THROW_FROM[0], MEGA_DIE_REST_POS[0], easeOut);
    const z = THREE.MathUtils.lerp(MEGA_DIE_THROW_FROM[2], MEGA_DIE_REST_POS[2], easeOut);

    let bounceY = 0;
    if (t < 0.52) {
      bounceY = Math.sin((t / 0.52) * Math.PI) * 2.15;
    } else if (t < 0.8) {
      bounceY = Math.sin(((t - 0.52) / 0.28) * Math.PI) * 0.65;
    } else {
      bounceY = Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.18;
    }

    mesh.position.set(x, MEGA_DIE_REST_Y + bounceY, z);

    if (t < 0.78) {
      const spinAngle = (1 - t) * Math.PI * 6;
      const spinQuat = new THREE.Quaternion().setFromAxisAngle(anim.spinAxis, spinAngle);
      mesh.quaternion.copy(anim.targetQuat).multiply(spinQuat);
    } else {
      const settleT = (t - 0.78) / 0.22;
      mesh.quaternion.slerp(anim.targetQuat, Math.min(settleT * 0.45 + 0.2, 1));
    }

    if (t >= 1) {
      anim.active = false;
      mesh.position.set(...MEGA_DIE_REST_POS);
      mesh.quaternion.copy(anim.targetQuat);
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={MEGA_DIE_REST_POS}
      material={materials}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[MEGA_DIE_SIZE, MEGA_DIE_SIZE, MEGA_DIE_SIZE]} />
    </mesh>
  );
}

function TransitBridges3D({
  highlighted,
  isUltimate,
}: {
  highlighted: boolean;
  isUltimate: boolean;
}) {
  if (isUltimate) {
    return (
      <group>
        {ULTIMATE_TRANSIT_SEGMENTS.map((seg) => {
          const [ax, ay, az] = seg.from;
          const [bx, by, bz] = seg.to;
          const mx = (ax + bx) / 2;
          const my = (ay + by) / 2;
          const mz = (az + bz) / 2;
          const len = Math.hypot(bx - ax, bz - az);
          const angle = Math.atan2(bz - az, bx - ax);
          return (
            <mesh
              key={`${seg.fromIndex}-${seg.toIndex}`}
              position={[mx, my, mz]}
              rotation={[0, -angle, 0]}
              receiveShadow
            >
              <boxGeometry args={[len, 0.05, 0.34]} />
              <meshStandardMaterial
                color={highlighted ? '#38BDF8' : '#64748B'}
                emissive={highlighted ? '#0EA5E9' : '#1E293B'}
                emissiveIntensity={highlighted ? 0.7 : 0.12}
                metalness={0.5}
                roughness={0.3}
              />
            </mesh>
          );
        })}
      </group>
    );
  }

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
  cameraVersion,
  isUltimate,
  followTarget,
  followSpaceIndex,
  followDirection,
  followDistance,
  onFollowDistanceChange,
}: {
  preset: MegaCameraPreset;
  cameraVersion: number;
  isUltimate: boolean;
  followTarget: [number, number, number];
  followSpaceIndex: SpaceIndex;
  followDirection: 1 | -1;
  followDistance: number;
  onFollowDistanceChange?: (distance: number) => void;
}) {
  const { camera, gl } = useThree();
  const isEco = useEcoGraphics();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const userInteractingRef = useRef(false);
  const animatingPresetRef = useRef(true);
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const followBounds = isUltimate ? ULTIMATE_FOLLOW_BOUNDS : MEGA_FOLLOW_BOUNDS;
  const followStateRef = useRef(createFollowRigState(followDistance));
  const targetPos = useRef(new THREE.Vector3(0, 12.8, 13.8));
  const lookAt = useRef(new THREE.Vector3(0, 0, 0));
  const pointerTarget = useRef({ x: 0, y: 0 });
  const pointerSmooth = useRef({ x: 0, y: 0 });
  const prevParallax = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const clamped = clampFollowDistance(followDistance, followBounds);
    followStateRef.current.targetDistance = clamped;
    followStateRef.current.lastEmittedDistance = clamped;
  }, [followDistance, followBounds]);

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
    const onWheel = () => {
      if (presetRef.current === 'FOLLOW') {
        followStateRef.current.wheelPending = true;
      }
    };
    dom.addEventListener('pointermove', onMove, { passive: true });
    dom.addEventListener('pointerleave', onLeave);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('scroll', updateRect, { passive: true });
    return () => {
      ro.disconnect();
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', updateRect);
    };
  }, [gl]);

  useEffect(() => {
    prevParallax.current = { x: 0, y: 0 };
    if (preset === 'FOLLOW') {
      animatingPresetRef.current = false;
      followStateRef.current.smoothAngle = null;
      followStateRef.current.wheelPending = false;
      return;
    }
    animatingPresetRef.current = true;
    if (preset === 'ISOMETRIC') {
      targetPos.current.set(0, isUltimate ? 16.0 : 14.4, isUltimate ? 17.0 : 15.2);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'TOP_DOWN') {
      targetPos.current.set(0, isUltimate ? 28.0 : 25.5, 0.01);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'PENTAGON') {
      targetPos.current.set(0, 9.6, 9.6);
      lookAt.current.set(0, 0.3, 0);
    }
  }, [preset, cameraVersion, isUltimate]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || userInteractingRef.current) return;

    const dt = Math.min(delta, 1 / 30);
    const lerpFactor = 1 - Math.exp(-4.6 * dt);
    if (preset === 'FOLLOW') {
      const targetAngle = isUltimate
        ? getUltimateMovementAngle(followSpaceIndex, followDirection)
        : getMegaMovementAngle(followSpaceIndex);
      stepFollowCamera(followStateRef.current, {
        camera,
        controls,
        playerWorldPos: followTarget,
        targetAngle,
        dt,
        bounds: followBounds,
        onDistanceChange: onFollowDistanceChange,
      });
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
      isEco ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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
      minDistance={preset === 'FOLLOW' ? followBounds.min : 5.5}
      maxDistance={42}
      onStart={() => {
        userInteractingRef.current = true;
        animatingPresetRef.current = false;
      }}
      onEnd={() => {
        userInteractingRef.current = false;
        const controls = controlsRef.current;
        if (controls && presetRef.current === 'FOLLOW') {
          syncFollowStateFromCamera(
            followStateRef.current,
            camera.position,
            controls.target,
            followBounds,
            onFollowDistanceChange,
          );
        }
      }}
    />
  );
}

function MegaTabletopSurfaces({
  theme,
  isUltimate,
}: {
  theme: (typeof TABLETOP_THEMES)[keyof typeof TABLETOP_THEMES];
  isUltimate: boolean;
}) {
  const pbr = useTabletopPbrTextures();

  if (isUltimate) {
    const outerTraySize = ULTIMATE_OUTER_RADIUS * 2 + 2.6;
    const midDeckSize = ULTIMATE_MIDDLE_RADIUS * 2 + 1.9;
    const innerDeckSize = ULTIMATE_INNER_RADIUS * 2 + 1.5;
    const centerFeltSize = ULTIMATE_INNER_RADIUS * 2 - 1.3;

    return (
      <>
        {/* Outer Square Hardwood Rim — Classic Scandinavian Oak PBR */}
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[outerTraySize, 0.14, outerTraySize]} />
          <meshStandardMaterial
            map={pbr.woodAlbedo}
            normalMap={pbr.woodNormal ?? undefined}
            normalScale={new THREE.Vector2(0.5, 0.5)}
            roughnessMap={pbr.woodRoughness ?? undefined}
            color={theme.boardFrame}
            roughness={0.85}
            metalness={0.04}
          />
        </mesh>

        {/* Outer Track Base Deck */}
        <mesh position={[0, ULTIMATE_OUTER_Y - 0.06, 0]} receiveShadow>
          <boxGeometry args={[ULTIMATE_OUTER_RADIUS * 2 + 1.85, 0.06, ULTIMATE_OUTER_RADIUS * 2 + 1.85]} />
          <meshStandardMaterial
            map={pbr.marbleAlbedo}
            roughnessMap={pbr.marbleRoughness ?? undefined}
            color="#F8FAFC"
            metalness={0.06}
            roughness={0.86}
          />
        </mesh>

        {/* Middle Classic Track Terrace */}
        <mesh position={[0, ULTIMATE_MIDDLE_Y - 0.06, 0]} receiveShadow>
          <boxGeometry args={[midDeckSize, 0.07, midDeckSize]} />
          <meshStandardMaterial
            map={pbr.marbleAlbedo}
            roughnessMap={pbr.marbleRoughness ?? undefined}
            color="#F1F5F9"
            metalness={0.06}
            roughness={0.84}
          />
        </mesh>

        {/* Inner High-Stakes Terrace */}
        <mesh position={[0, ULTIMATE_INNER_Y - 0.06, 0]} receiveShadow>
          <boxGeometry args={[innerDeckSize, 0.08, innerDeckSize]} />
          <meshStandardMaterial
            map={pbr.marbleAlbedo}
            roughnessMap={pbr.marbleRoughness ?? undefined}
            color="#0F172A"
            metalness={0.18}
            roughness={0.62}
          />
        </mesh>

        {/* Central Classic Mint-Felt Dice & Card Arena */}
        <mesh position={[0, ULTIMATE_INNER_Y - 0.015, 0]} receiveShadow>
          <boxGeometry args={[centerFeltSize, 0.04, centerFeltSize]} />
          <meshStandardMaterial
            map={pbr.feltAlbedo}
            normalMap={pbr.feltNormal ?? undefined}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            color={theme.boardFelt}
            roughness={0.9}
            metalness={0.02}
          />
        </mesh>
      </>
    );
  }

  return (
    <>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[MEGA_OUTER_RADIUS + 1.15, MEGA_OUTER_RADIUS + 1.35, 0.14, 7]} />
        <meshStandardMaterial
          map={pbr.woodAlbedo}
          normalMap={pbr.woodNormal ?? undefined}
          normalScale={new THREE.Vector2(0.5, 0.5)}
          roughnessMap={pbr.woodRoughness ?? undefined}
          color={theme.boardFrame}
          roughness={0.85}
          metalness={0.04}
        />
      </mesh>

      <mesh position={[0, 0.18, 0]} receiveShadow>
        <cylinderGeometry args={[MEGA_INNER_RADIUS + 0.9, MEGA_INNER_RADIUS + 1.0, 0.16, 5]} />
        <meshStandardMaterial
          map={pbr.marbleAlbedo}
          roughnessMap={pbr.marbleRoughness ?? undefined}
          color="#FFFFFF"
          metalness={0.08}
          roughness={0.85}
        />
      </mesh>

      <mesh position={[0, 0.28, 0]} receiveShadow>
        <cylinderGeometry args={[4.3, 4.4, 0.06, 32]} />
        <meshStandardMaterial
          map={pbr.feltAlbedo}
          normalMap={pbr.feltNormal ?? undefined}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          color={theme.boardFelt}
          roughness={0.9}
          metalness={0.02}
        />
      </mesh>
    </>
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
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [hoveredSpaceIndex, setHoveredSpaceIndex] = useState<SpaceIndex | null>(null);
  const [cameraVersion, setCameraVersion] = useState(0);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [hopDurations, setHopDurations] = useState<Record<string, number>>({});
  const [pulseSpaceIndex, setPulseSpaceIndex] = useState<SpaceIndex | null>(null);
  const [followDistance, setFollowDistance] = useState<number>(
    isUltimate ? ULTIMATE_FOLLOW_BOUNDS.default : MEGA_FOLLOW_BOUNDS.default,
  );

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

  // Sequenced slow -> fast -> slow coin jump after dice settle (works for both 81-space & 120-space)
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

    const pathSteps: number[] = [];

    if (isUltimate) {
      const fromTrack = getUltimateTrackForIndex(fromPos);
      const toTrack = getUltimateTrackForIndex(toPos);
      if (fromTrack === toTrack) {
        const dir: 1 | -1 =
          'moveDirection' in player && player.moveDirection === -1 ? -1 : 1;
        const start = fromTrack === 'OUTER' ? 0 : fromTrack === 'MIDDLE' ? 58 : 98;
        const length = fromTrack === 'OUTER' ? 58 : fromTrack === 'MIDDLE' ? 40 : 22;
        const relFrom = fromPos - start;
        const relTo = toPos - start;
        const count =
          dir === 1
            ? (relTo - relFrom + length) % length
            : (relFrom - relTo + length) % length;
        if (count > 0 && count <= 18) {
          for (let i = 1; i <= count; i++) {
            pathSteps.push(start + (((relFrom + i * dir) % length) + length) % length);
          }
        } else {
          pathSteps.push(toPos);
        }
      } else {
        pathSteps.push(toPos);
      }
    } else {
      const isOuterPath = fromPos <= 55 && toPos <= 55;
      const isInnerPath = fromPos >= 56 && toPos >= 56;
      if (isOuterPath) {
        const count = (toPos - fromPos + 56) % 56;
        for (let i = 1; i <= count; i++) pathSteps.push((fromPos + i) % 56);
      } else if (isInnerPath) {
        const count = ((toPos - 56) - (fromPos - 56) + 25) % 25;
        for (let i = 1; i <= count; i++) pathSteps.push(56 + (((fromPos - 56) + i) % 25));
      } else {
        pathSteps.push(toPos);
      }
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

    let idx = 0;
    const stepNext = () => {
      const nextPos = pathSteps[idx]!;
      const stepMs = computeHopStepMs(idx + 1, total, prefersReduced);
      idx += 1;
      setHopDurations((prev) => ({ ...prev, [playerId]: computeHopDurationSec(stepMs) }));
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
  }, [lastDiceEvent, isUltimate]);

  useEffect(() => {
    if (isAnimatingMoveRef.current || animTimerRef.current || diceDelayTimerRef.current) return;
    const next: Record<string, number> = {};
    for (const p of players) next[p.id] = p.position;
    setDisplayPositions(next);
  }, [players]);

  const currentPlayer = players.find((p) => p.id === game.currentPlayerId);
  const currentDisplayPos = (currentPlayer
    ? (displayPositions[currentPlayer.id] ?? currentPlayer.position)
    : isUltimate
      ? 58
      : 0) as SpaceIndex;

  const followDirection: 1 | -1 =
    currentPlayer && 'moveDirection' in currentPlayer && currentPlayer.moveDirection === -1
      ? -1
      : 1;

  const followTarget = useMemo<[number, number, number]>(() => {
    if (!currentPlayer) return [0, 0, 0];
    const atSame = players.filter(
      (o) => !o.bankrupt && (displayPositions[o.id] ?? o.position) === currentDisplayPos,
    );
    const slotIdx = atSame.findIndex((o) => o.id === currentPlayer.id);
    return isUltimate
      ? getUltimateTokenWorldPosition(currentDisplayPos, Math.max(0, slotIdx), atSame.length)
      : getMegaTokenWorldPosition(currentDisplayPos, Math.max(0, slotIdx), atSame.length);
  }, [currentPlayer, players, displayPositions, currentDisplayPos, isUltimate]);

  const highlightBridges = isUltimate
    ? game.phase === 'AWAITING_TRACK_SWITCH' || (currentPlayer?.busTickets ?? 0) > 0
    : game.phase === 'AWAITING_RING_BRIDGE_CHOICE' ||
      game.lastRoll?.megaDie === 'RING_SWITCH' ||
      (currentPlayer?.busTickets ?? 0) > 0;

  const tiles = useMemo(() => {
    const count = isUltimate ? ULTIMATE_BOARD_SPACES.length : MEGA_BOARD_SPACES.length;
    return Array.from({ length: count }, (_, idx) => ({
      visual: toTileVisual(idx, isUltimate),
      transform: isUltimate ? getUltimateSpaceTransform(idx) : getMegaSpaceTransform(idx),
    }));
  }, [isUltimate]);

  const hoveredCanonicalIdx =
    hoveredSpaceIndex !== null && isUltimate
      ? getCanonicalDeedIndex(hoveredSpaceIndex)
      : hoveredSpaceIndex;

  const potValue = isUltimate
    ? (game as PublicUltimateGameView).freeParkingPot
    : (game as PublicMegaGameView).megaVaultPot;

  const presetOptions: Array<{ preset: MegaCameraPreset; label: string; keyHint: string }> = [
    { preset: 'ISOMETRIC', label: 'Iso', keyHint: '1' },
    { preset: 'TOP_DOWN', label: 'Top', keyHint: '2' },
    { preset: 'PENTAGON', label: isUltimate ? 'Inner' : 'VIP', keyHint: '3' },
    { preset: 'FOLLOW', label: 'Follow', keyHint: '4' },
  ];

  const followBounds = isUltimate ? ULTIMATE_FOLLOW_BOUNDS : MEGA_FOLLOW_BOUNDS;
  const rollId = lastDiceEvent?.id ?? null;
  const isEco = useEcoGraphics();

  if (viewMode === '2D') {
    return (
      <Mega2DBoard
        game={game}
        players={players}
        displayPositions={displayPositions}
        selectedSpaceIndex={selectedSpaceIndex}
        pulseSpaceIndex={pulseSpaceIndex}
        isTriplesTeleport={isTriplesTeleport}
        onSelectSpace={onSelectSpace}
        onTeleportToSpace={onTeleportToSpace}
        onSwitchTo3D={() => setViewMode('3D')}
      />
    );
  }

  return (
    <div
      className="relative h-full w-full min-h-[340px] rounded-2xl border border-slate-800 overflow-hidden shadow-2xl"
      style={{ backgroundColor: theme.sceneBg }}
    >
      <Canvas
        shadows={!isEco}
        dpr={[1, isEco ? 1 : 1.5]}
        gl={{
          antialias: !isEco,
          powerPreference: isEco ? 'low-power' : 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        camera={{ position: [0, isUltimate ? 16.0 : 14.4, isUltimate ? 17.0 : 15.2], fov: 46 }}
      >
        <color attach="background" args={[theme.sceneBg]} />
        <fog attach="fog" args={[theme.sceneBg, 32, 60]} />

        <CinematicLightingRig variant="mega" />

        <CameraRig
          preset={cameraPreset}
          cameraVersion={cameraVersion}
          isUltimate={isUltimate}
          followTarget={followTarget}
          followSpaceIndex={currentDisplayPos}
          followDirection={followDirection}
          followDistance={followDistance}
          onFollowDistanceChange={setFollowDistance}
        />

        <MegaTabletopSurfaces theme={theme} isUltimate={isUltimate} />

        {!isUltimate && (
          <GlbModel
            url="/assets/models/mega-vault.glb"
            position={[0, 0.31, -0.85]}
            scale={2.15}
            fallback={
              <group position={[0, 0.31, -0.85]}>
                <mesh castShadow={!isEco} receiveShadow>
                  <cylinderGeometry args={[0.75, 0.85, 0.72, 16]} />
                  <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.35} />
                </mesh>
                <mesh position={[0, 0.38, 0]} castShadow={!isEco}>
                  <torusGeometry args={[0.52, 0.08, 12, 24]} />
                  <meshStandardMaterial color="#F59E0B" metalness={0.8} roughness={0.25} />
                </mesh>
              </group>
            }
          />
        )}

        <Html
          position={[0, isUltimate ? 0.55 : 1.72, isUltimate ? -1.45 : -0.85]}
          center
          distanceFactor={16}
        >
          <div className="rounded-xl border border-amber-400/50 bg-slate-950/90 px-3 py-1 text-center shadow-lg pointer-events-none">
            <div className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
              {isUltimate ? 'Free Parking Pot' : 'Central Mega Vault'}
            </div>
            <div className="text-sm font-black text-white">{formatMoney(potValue, '₹')}</div>
          </div>
        </Html>

        <TransitBridges3D highlighted={highlightBridges} isUltimate={isUltimate} />

        {tiles.map(({ visual, transform }) => {
          const deedIdx = isUltimate ? getCanonicalDeedIndex(visual.index) : visual.index;
          const prop = game.properties[deedIdx];
          const owner = prop?.ownerId ? players.find((p) => p.id === prop.ownerId) : undefined;
          return (
            <MegaTileMesh
              key={visual.index}
              tile={visual}
              transform={transform}
              tileHex={theme.boardTile}
              ownerColor={owner?.colorHex}
              houses={prop?.houses ?? 0}
              mortgaged={prop?.mortgaged ?? false}
              hasDepot={prop?.hasDepot ?? false}
              isSelected={selectedSpaceIndex === visual.index}
              isPulsing={pulseSpaceIndex === visual.index}
              isTargetHighlight={isTriplesTeleport}
              onHoverChange={setHoveredSpaceIndex}
              onClick={() => {
                if (isTriplesTeleport && onTeleportToSpace) {
                  onTeleportToSpace(visual.index);
                } else {
                  onSelectSpace(visual.index);
                }
              }}
            />
          );
        })}

        {/* Metallic Player Coins with Classic Proportions & Smooth Hopping */}
        {players
          .filter((p) => !p.bankrupt)
          .map((player) => {
            const activePos = displayPositions[player.id] ?? player.position;
            const atSame = players.filter(
              (o) => !o.bankrupt && (displayPositions[o.id] ?? o.position) === activePos,
            );
            const slotIdx = atSame.findIndex((o) => o.id === player.id);
            const [tx, ty, tz] = isUltimate
              ? getUltimateTokenWorldPosition(activePos, Math.max(0, slotIdx), atSame.length)
              : getMegaTokenWorldPosition(activePos, Math.max(0, slotIdx), atSame.length);
            return (
              <Token3D
                key={player.id}
                player={player}
                targetX={tx}
                targetZ={tz}
                baseY={ty + 0.02}
                scaleFactor={isUltimate ? 0.96 : 1.18}
                hopDurationSec={hopDurations[player.id]}
                currencySymbol="₹"
                isCurrentTurn={player.id === game.currentPlayerId}
              />
            );
          })}

        {/* 3 Animated Dice with Classic Throw Physics & 6-Face Textures */}
        {game.lastRoll && (
          <group position={[-0.25, isUltimate ? 0.14 : 0.22, 0.4]}>
            <Dice3D
              d1={game.lastRoll.d1}
              d2={game.lastRoll.d2}
              rollId={rollId}
            />
            <MegaActionDie3D
              face={game.lastRoll.megaDie}
              rollId={rollId}
              isUltimate={isUltimate}
            />
          </group>
        )}
      </Canvas>

      {/* Subtle cinematic vignette framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(2,6,23,0.44)_100%)]"
      />

      {(onChangeCameraPreset || cameraPreset === 'FOLLOW') && (
        <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
          {onChangeCameraPreset && (
            <div
              className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1 backdrop-blur shadow-lg"
              role="group"
              aria-label="Board camera views"
            >
              {presetOptions.map(({ preset, label, keyHint }) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChangeCameraPreset(preset);
                    setCameraVersion((v) => v + 1);
                  }}
                  title={`${label} view (shortcut ${keyHint})`}
                  className={`btn-tactile rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors duration-150 ${
                    cameraPreset === preset
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {label}
                  <span className="ml-1 hidden sm:inline text-[9px] opacity-60">{keyHint}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onChangeCameraPreset('ISOMETRIC');
                  setFollowDistance(followBounds.default);
                  setCameraVersion((v) => v + 1);
                }}
                title="Reset Camera"
                aria-label="Reset Camera"
                className="btn-tactile rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                data-testid="switch-to-2d-btn"
                onClick={() => setViewMode('2D')}
                title="Switch to Enhanced 2D Map View"
                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">2D</span>
              </button>
            </div>
          )}

          {cameraPreset === 'FOLLOW' && (
            <FollowDistanceControl
              distance={followDistance}
              bounds={followBounds}
              onChange={setFollowDistance}
            />
          )}
        </div>
      )}

      {hoveredSpaceIndex !== null && hoveredCanonicalIdx !== null ? (
        <div className="pointer-events-none absolute left-3 top-3 z-30">
          <SpaceHoverCard
            mode="MEGA"
            megaVariant={isUltimate ? 'ULTIMATE_120' : 'POLYGON_81'}
            spaceIndex={hoveredSpaceIndex}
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
        <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-[260px] rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 backdrop-blur shadow-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            <span>#{currentDisplayPos}</span>
            <span>·</span>
            <span>
              {isUltimate
                ? getUltimateBoardTrackLabel(currentDisplayPos)
                : currentDisplayPos >= 56
                  ? 'Inner Pentagon'
                  : 'Outer Heptagon'}
            </span>
          </div>
          <div className="truncate text-xs font-extrabold text-white">
            {isUltimate
              ? ULTIMATE_BOARD_SPACES[currentDisplayPos]?.name
              : MEGA_BOARD_SPACES[currentDisplayPos]?.name}
          </div>
          <div className="text-[10px] text-slate-400">
            Hover any tile for details · Click to inspect
          </div>
        </div>
      )}
    </div>
  );
}
