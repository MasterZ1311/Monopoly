import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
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
import { Token3D } from '../three/Token3D';
import { Dice3D } from '../three/Dice3D';

export type MegaCameraPreset = 'ISOMETRIC' | 'TOP_DOWN' | 'PENTAGON' | 'FOLLOW';

interface MegaBoard3DSceneProps {
  game: PublicMegaGameView;
  players: MegaPlayerState[];
  selectedSpaceIndex: SpaceIndex | null;
  cameraPreset: MegaCameraPreset;
  isTriplesTeleport: boolean;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onTeleportToSpace?: (spaceIndex: SpaceIndex) => void;
}

function makeMegaTileTexture(
  space: MegaBoardSpace,
  ownerColor?: string,
  mortgaged?: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const isInner = space.ring === 'INNER_PENTAGON';
  ctx.fillStyle = mortgaged ? '#CBD5E1' : isInner ? '#1E293B' : '#F4F1EA';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = isInner ? '#F59E0B' : '#334155';
  ctx.lineWidth = isInner ? 8 : 5;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  if (space.type === 'CITY') {
    const style = MEGA_COLOR_GROUP_STYLE[space.colorGroup];
    ctx.fillStyle = style.hex;
    ctx.fillRect(4, 4, canvas.width - 8, 56);
    ctx.fillStyle = style.textHex;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(style.short, canvas.width / 2, 40);
  } else if (space.type === 'TRANSIT_HUB' || space.type === 'INNER_HUB') {
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(4, 4, canvas.width - 8, 44);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(space.type === 'INNER_HUB' ? 'VIP HUB' : 'TRANSIT', canvas.width / 2, 33);
  }

  ctx.fillStyle = isInner ? '#F8FAFC' : '#0F172A';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  const words = space.name.split(' ');
  let line = '';
  let y = 120;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 220) {
      ctx.fillText(line, canvas.width / 2, y);
      line = w;
      y += 28;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, canvas.width / 2, y);

  if ('price' in space) {
    ctx.fillStyle = isInner ? '#FCD34D' : '#047857';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`$${space.price}`, canvas.width / 2, 268);
  } else if ('amount' in space) {
    ctx.fillStyle = '#E11D48';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`-$${space.amount}`, canvas.width / 2, 268);
  }

  if (ownerColor) {
    ctx.fillStyle = ownerColor;
    ctx.fillRect(10, 286, canvas.width - 20, 20);
  }

  if (mortgaged) {
    ctx.fillStyle = 'rgba(225, 29, 72, 0.88)';
    ctx.fillRect(68, 130, 120, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('MORT', canvas.width / 2, 161);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function MegaTileMesh({
  space,
  ownerColor,
  houses,
  mortgaged,
  hasDepot,
  isSelected,
  isTeleportTarget,
  onClick,
}: {
  space: MegaBoardSpace;
  ownerColor?: string;
  houses: number;
  mortgaged: boolean;
  hasDepot: boolean;
  isSelected: boolean;
  isTeleportTarget: boolean;
  onClick: () => void;
}) {
  const t = MEGA_SPACE_TRANSFORMS[space.index]!;
  const texture = useMemo(
    () => makeMegaTileTexture(space, ownerColor, mortgaged),
    [space, ownerColor, mortgaged],
  );

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <group
      position={[t.x, t.y, t.z]}
      rotation={[0, t.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh receiveShadow castShadow>
        <boxGeometry args={[t.width, 0.08, t.depth]} />
        <meshStandardMaterial
          map={texture}
          emissive={isTeleportTarget ? '#10B981' : isSelected ? '#F59E0B' : '#000000'}
          emissiveIntensity={isTeleportTarget ? 0.35 : isSelected ? 0.25 : 0}
        />
      </mesh>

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
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(0, 17, 17));
  const lookAt = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    if (preset === 'ISOMETRIC') {
      targetPos.current.set(0, 17.5, 17.5);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'TOP_DOWN') {
      targetPos.current.set(0, 26, 0.01);
      lookAt.current.set(0, 0, 0);
    } else if (preset === 'PENTAGON') {
      targetPos.current.set(0, 9.5, 9.5);
      lookAt.current.set(0, 0.3, 0);
    } else {
      targetPos.current.set(followTarget[0] * 0.65, 9.5, followTarget[2] * 0.65 + 7.5);
      lookAt.current.set(followTarget[0] * 0.4, 0.2, followTarget[2] * 0.4);
    }
  }, [preset, followTarget]);

  useFrame((_, delta) => {
    camera.position.lerp(targetPos.current, Math.min(1, delta * 4));
    camera.lookAt(lookAt.current);
  });

  return null;
}

export function MegaBoard3DScene({
  game,
  players,
  selectedSpaceIndex,
  cameraPreset,
  isTriplesTeleport,
  onSelectSpace,
  onTeleportToSpace,
}: MegaBoard3DSceneProps) {
  const [now] = useState(() => Date.now());
  const currentPlayer = players.find((p) => p.id === game.currentPlayerId);
  const followTarget = currentPlayer
    ? getMegaTokenWorldPosition(currentPlayer.position, 0, 1)
    : ([0, 0, 0] as [number, number, number]);

  const highlightBridges =
    game.phase === 'AWAITING_RING_BRIDGE_CHOICE' ||
    game.lastRoll?.megaDie === 'RING_SWITCH' ||
    (currentPlayer?.busTickets ?? 0) > 0;

  const rollKey = game.lastRoll
    ? `${game.turnNumber}-${game.lastRoll.d1}-${game.lastRoll.d2}-${game.lastRoll.megaDie}`
    : `init-${now}`;

  return (
    <div className="relative h-full w-full min-h-[380px] rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
      <Canvas shadows camera={{ position: [0, 17.5, 17.5], fov: 44 }}>
        <color attach="background" args={['#0B1120']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[12, 22, 10]} intensity={1.3} castShadow />
        <pointLight position={[0, 6, 0]} intensity={0.9} color="#FDE68A" />

        <CameraRig preset={cameraPreset} followTarget={followTarget} />
        <OrbitControls enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2.15} minDistance={7} maxDistance={34} />

        {/* Outer Heptagon Base Plate */}
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <cylinderGeometry args={[MEGA_OUTER_RADIUS + 1.15, MEGA_OUTER_RADIUS + 1.35, 0.14, 7]} />
          <meshStandardMaterial color="#1E293B" roughness={0.85} />
        </mesh>

        {/* Elevated Inner Pentagon Base Plate */}
        <mesh position={[0, 0.18, 0]} receiveShadow>
          <cylinderGeometry args={[MEGA_INNER_RADIUS + 0.9, MEGA_INNER_RADIUS + 1.0, 0.16, 5]} />
          <meshStandardMaterial color="#0F172A" metalness={0.45} roughness={0.4} />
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
              ownerColor={owner?.colorHex}
              houses={prop?.houses ?? 0}
              mortgaged={prop?.mortgaged ?? false}
              hasDepot={prop?.hasDepot ?? false}
              isSelected={selectedSpaceIndex === space.index}
              isTeleportTarget={isTriplesTeleport}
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
            const atSame = players.filter((o) => !o.bankrupt && o.position === player.position);
            const slotIdx = atSame.findIndex((o) => o.id === player.id);
            const [tx, , tz] = getMegaTokenWorldPosition(
              player.position,
              Math.max(0, slotIdx),
              atSame.length,
            );
            return (
              <Token3D
                key={player.id}
                player={player}
                targetX={tx}
                targetZ={tz}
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
    </div>
  );
}
