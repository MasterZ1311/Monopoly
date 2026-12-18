import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Player, TokenId } from '@monopoly/shared';
import { BOARD_TOP_Y } from './boardGeometry';
import { GlbModel } from './GlbModel';

export const TOKEN_GLB_URLS: Record<TokenId, string> = {
  TOP_HAT: '/assets/models/token-top-hat.glb',
  RACECAR: '/assets/models/token-racecar.glb',
  BATTLESHIP: '/assets/models/token-battleship.glb',
  SCOTTIE_DOG: '/assets/models/token-scottie-dog.glb',
  THIMBLE: '/assets/models/token-thimble.glb',
  BOOT: '/assets/models/token-boot.glb',
  WHEELBARROW: '/assets/models/token-wheelbarrow.glb',
  CAT: '/assets/models/token-cat.glb',
  ROCKET: '/assets/models/token-rocket.glb',
  DIAMOND: '/assets/models/token-diamond.glb',
  CROWN: '/assets/models/token-crown.glb',
  TRAIN_ENGINE: '/assets/models/token-locomotive.glb',
  ANCHOR: '/assets/models/token-anchor.glb',
  PLANE: '/assets/models/token-plane.glb',
  TROPHY: '/assets/models/token-trophy.glb',
  KEY: '/assets/models/token-key.glb',
};

interface Token3DProps {
  player: Player;
  targetX: number;
  targetZ: number;
  baseY?: number;
  scaleFactor?: number;
  hopDurationSec?: number;
  currencySymbol?: string;
  isCurrentTurn: boolean;
}

export function TokenSculpture({ token, colorHex }: { token: TokenId; colorHex: string }) {
  const metalColor = '#E2E8F0';
  const accentMat = (
    <meshStandardMaterial color={colorHex} roughness={0.3} metalness={0.45} />
  );
  const silverMat = (
    <meshStandardMaterial color={metalColor} roughness={0.22} metalness={0.82} />
  );

  switch (token) {
    case 'TOP_HAT':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.19, 0.19, 0.04, 20]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.11, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.13, 0.05, 20]} />
            {accentMat}
          </mesh>
          <mesh position={[0, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.12, 0.17, 20]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'RACECAR':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.07, 0]} castShadow>
            <boxGeometry args={[0.28, 0.08, 0.16]} />
            {accentMat}
          </mesh>
          <mesh position={[-0.02, 0.13, 0]} castShadow>
            <boxGeometry args={[0.14, 0.06, 0.12]} />
            {silverMat}
          </mesh>
          <mesh position={[0.13, 0.12, 0]} castShadow>
            <boxGeometry args={[0.04, 0.05, 0.18]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'BATTLESHIP':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[0.32, 0.08, 0.13]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.14, 0]} castShadow>
            <boxGeometry args={[0.16, 0.08, 0.1]} />
            {accentMat}
          </mesh>
          <mesh position={[0.03, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.08, 10]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'SCOTTIE_DOG':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <boxGeometry args={[0.22, 0.12, 0.11]} />
            {silverMat}
          </mesh>
          <mesh position={[0.1, 0.18, 0]} castShadow>
            <boxGeometry args={[0.1, 0.1, 0.1]} />
            {silverMat}
          </mesh>
          <mesh position={[0.12, 0.24, 0.03]} castShadow>
            <coneGeometry args={[0.025, 0.06, 8]} />
            {accentMat}
          </mesh>
          <mesh position={[0.12, 0.24, -0.03]} castShadow>
            <coneGeometry args={[0.025, 0.06, 8]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'THIMBLE':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.15, 0.22, 20]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.23, 0]} castShadow>
            <sphereGeometry args={[0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'BOOT':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0.03, 0.06, 0]} castShadow>
            <boxGeometry args={[0.24, 0.09, 0.13]} />
            {accentMat}
          </mesh>
          <mesh position={[-0.04, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.08, 0.18, 16]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'WHEELBARROW':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.15, 0.09, 0.11, 16]} />
            {accentMat}
          </mesh>
          <mesh position={[0.14, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.04, 14]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'ROCKET':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.1, 0.22, 16]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.29, 0]} castShadow>
            <coneGeometry args={[0.07, 0.1, 16]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'DIAMOND':
      return (
        <group position={[0, 0.18, 0]}>
          <mesh castShadow>
            <octahedronGeometry args={[0.14, 0]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'CROWN':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.11, 0.12, 8]} />
            {accentMat}
          </mesh>
          <mesh position={[0, 0.18, 0]} castShadow>
            <sphereGeometry args={[0.05, 12, 12]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'TRAIN_ENGINE':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <boxGeometry args={[0.26, 0.12, 0.14]} />
            {accentMat}
          </mesh>
          <mesh position={[0.08, 0.19, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.09, 12]} />
            {silverMat}
          </mesh>
        </group>
      );
    case 'ANCHOR':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.24, 12]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.045, 0.015, 10, 16]} />
            {accentMat}
          </mesh>
          <mesh position={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[0.18, 0.03, 0.03]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.09, 0]} rotation={[0, 0, Math.PI]} castShadow>
            <torusGeometry args={[0.11, 0.025, 10, 16, Math.PI]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'PLANE':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.14, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.045, 0.035, 0.28, 12]} />
            {silverMat}
          </mesh>
          <mesh position={[0.02, 0.14, 0]} castShadow>
            <boxGeometry args={[0.09, 0.02, 0.3]} />
            {accentMat}
          </mesh>
          <mesh position={[-0.11, 0.19, 0]} castShadow>
            <boxGeometry args={[0.06, 0.08, 0.02]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'TROPHY':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.04, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.13, 0.06, 16]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.11, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.045, 0.09, 12]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.07, 0.14, 16]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'KEY':
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[-0.08, 0.14, 0]} castShadow>
            <torusGeometry args={[0.07, 0.022, 10, 18]} />
            {accentMat}
          </mesh>
          <mesh position={[0.06, 0.14, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.18, 10]} />
            {silverMat}
          </mesh>
          <mesh position={[0.11, 0.09, 0]} castShadow>
            <boxGeometry args={[0.06, 0.06, 0.025]} />
            {accentMat}
          </mesh>
        </group>
      );
    case 'CAT':
    default:
      return (
        <group position={[0, 0.08, 0]}>
          <mesh position={[0, 0.1, 0]} castShadow>
            <coneGeometry args={[0.13, 0.2, 16]} />
            {silverMat}
          </mesh>
          <mesh position={[0, 0.22, 0]} castShadow>
            <sphereGeometry args={[0.09, 16, 16]} />
            {accentMat}
          </mesh>
        </group>
      );
  }
}

export function Token3D({
  player,
  targetX,
  targetZ,
  baseY = BOARD_TOP_Y,
  scaleFactor = 1,
  hopDurationSec = 0.14,
  currencySymbol = '$',
  isCurrentTurn,
}: Token3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const posRef = useRef({ x: targetX, z: targetZ, initialized: false });
  const hopRef = useRef({
    active: false,
    fromX: targetX,
    fromZ: targetZ,
    toX: targetX,
    toZ: targetZ,
    elapsed: 0,
    duration: hopDurationSec,
  });

  const prevCashRef = useRef(player.cash);
  const [cashPopup, setCashPopup] = useState<{ id: number; delta: number } | null>(null);

  useEffect(() => {
    const delta = player.cash - prevCashRef.current;
    prevCashRef.current = player.cash;
    if (delta !== 0) {
      const id = Date.now() + Math.random();
      setCashPopup({ id, delta });
      const timer = window.setTimeout(() => {
        setCashPopup((curr) => (curr?.id === id ? null : curr));
      }, 1450);
      return () => window.clearTimeout(timer);
    }
  }, [player.cash]);

  useEffect(() => {
    if (!posRef.current.initialized) {
      posRef.current = { x: targetX, z: targetZ, initialized: true };
      if (groupRef.current) {
        groupRef.current.position.set(targetX, baseY, targetZ);
      }
      return;
    }

    const dx = targetX - posRef.current.x;
    const dz = targetZ - posRef.current.z;
    if (Math.hypot(dx, dz) > 0.02) {
      hopRef.current = {
        active: true,
        fromX: posRef.current.x,
        fromZ: posRef.current.z,
        toX: targetX,
        toZ: targetZ,
        elapsed: 0,
        duration: hopDurationSec,
      };
    }
  }, [targetX, targetZ, baseY, hopDurationSec]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const hop = hopRef.current;
    if (hop.active) {
      hop.elapsed += Math.min(delta, 0.05);
      const rawT = Math.min(hop.elapsed / hop.duration, 1);
      // Smootherstep (ease-in-out: slow start -> brisk mid -> soft land)
      const t = rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);
      const x = THREE.MathUtils.lerp(hop.fromX, hop.toX, t);
      const z = THREE.MathUtils.lerp(hop.fromZ, hop.toZ, t);
      const arcY = Math.sin(rawT * Math.PI) * 0.72 * scaleFactor;
      const scaleY = (rawT > 0.85 ? 0.86 + (rawT - 0.85) * 0.93 : 1 + Math.sin(rawT * Math.PI) * 0.14) * scaleFactor;
      const scaleXZ = (rawT > 0.85 ? 1.08 - (rawT - 0.85) * 0.53 : 1) * scaleFactor;

      grp.position.set(x, baseY + arcY, z);
      grp.scale.set(scaleXZ, scaleY, scaleXZ);

      posRef.current.x = x;
      posRef.current.z = z;

      if (rawT >= 1) {
        hop.active = false;
        grp.position.set(hop.toX, baseY, hop.toZ);
        grp.scale.setScalar(scaleFactor);
        posRef.current.x = hop.toX;
        posRef.current.z = hop.toZ;
      }
    } else {
      grp.scale.setScalar(scaleFactor);
      if (isCurrentTurn) {
        const pulse = Math.sin(state.clock.elapsedTime * 3.5) * 0.03 * scaleFactor;
        grp.position.set(posRef.current.x, baseY + Math.max(0, pulse), posRef.current.z);
      } else {
        grp.position.set(posRef.current.x, baseY, posRef.current.z);
      }
    }
  });

  return (
    <group ref={groupRef} position={[targetX, baseY, targetZ]} scale={scaleFactor}>
      {/* Coin-shaped metallic base */}
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.21, 0.23, 0.08, 24]} />
        <meshStandardMaterial color={player.colorHex} roughness={0.28} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.2, 24]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.3} metalness={0.7} />
      </mesh>

      {/* Active turn golden halo */}
      {isCurrentTurn && (
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.31, 28]} />
          <meshBasicMaterial color="#FACC15" transparent opacity={0.85} />
        </mesh>
      )}

      {/* HQ Sculpted GLB Token Piece (with procedural fallback) */}
      {TOKEN_GLB_URLS[player.token] ? (
        <GlbModel
          url={TOKEN_GLB_URLS[player.token]!}
          accentColor={player.colorHex}
          position={[0, 0.082, 0]}
          scale={0.35}
          fallback={<TokenSculpture token={player.token} colorHex={player.colorHex} />}
        />
      ) : (
        <group position={[0, 0.082, 0]}>
          <TokenSculpture token={player.token} colorHex={player.colorHex} />
        </group>
      )}

      {/* Floating 3D Cash Delta Popup */}
      {cashPopup && (
        <Html position={[0, 0.65, 0]} center distanceFactor={11} zIndexRange={[20, 0]}>
          <div
            className={`animate-float-pop pointer-events-none whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-black shadow-lg ${
              cashPopup.delta > 0
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-rose-600 text-white'
            }`}
          >
            {cashPopup.delta > 0
              ? `+${currencySymbol}${cashPopup.delta.toLocaleString()}`
              : `-${currencySymbol}${Math.abs(cashPopup.delta).toLocaleString()}`}
          </div>
        </Html>
      )}
    </group>
  );
}
