import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  BOARD_SPACES,
  type BoardSpace,
  type Player,
  type PublicRoomView,
  type SpaceIndex,
} from '@monopoly/shared';
import {
  BOARD_SIZE,
  BOARD_TOP_Y,
  getSpaceTransform,
  getTokenWorldPosition,
} from './boardGeometry';
import { getCenterBoardTexture, getSpaceTexture } from './boardTextures';
import { Dice3D } from './Dice3D';
import { Token3D } from './Token3D';
import { Buildings3D } from './Buildings3D';
import { TABLETOP_THEMES, useThemeStore } from '../../../utils/theme';

export type CameraPreset = 'ISOMETRIC' | 'TOP_DOWN';

interface Board3DSceneProps {
  room: PublicRoomView;
  displayPositions: Record<string, number>;
  hopDurations: Record<string, number>;
  lastRollId: string | null;
  selectedSpaceIndex: SpaceIndex | null;
  pulseSpaceIndex: SpaceIndex | null;
  cameraPreset: CameraPreset;
  followActive: boolean;
  cameraVersion: number;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
}

interface SpaceMeshProps {
  space: BoardSpace;
  tileHex: string;
  ownerColor?: string;
  isMortgaged: boolean;
  isSelected: boolean;
  isPulsing: boolean;
  onSelect: (index: SpaceIndex) => void;
}

function SpaceMesh({
  space,
  tileHex,
  ownerColor,
  isMortgaged,
  isSelected,
  isPulsing,
  onSelect,
}: SpaceMeshProps) {
  const [hovered, setHovered] = useState(false);
  const t = useMemo(() => getSpaceTransform(space.index), [space.index]);
  const texture = useMemo(() => getSpaceTexture(space, tileHex), [space, tileHex]);
  const rippleRef = useRef<THREE.Mesh>(null);
  const rippleProgressRef = useRef(1);

  useEffect(() => {
    if (isPulsing) {
      rippleProgressRef.current = 0;
    }
  }, [isPulsing]);

  useFrame((_, delta) => {
    const ripple = rippleRef.current;
    if (!ripple) return;
    if (rippleProgressRef.current < 1) {
      rippleProgressRef.current = Math.min(1, rippleProgressRef.current + Math.min(delta, 0.05) * 2.4);
      const p = rippleProgressRef.current;
      const easeOut = 1 - Math.pow(1 - p, 3);
      ripple.scale.setScalar(0.55 + easeOut * 0.85);
      const mat = ripple.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.9;
      ripple.visible = true;
    } else {
      ripple.visible = false;
    }
  });

  return (
    <group position={[t.x, BOARD_TOP_Y + 0.002, t.z]} rotation={[0, t.rotY, 0]}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect(space.index);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        <planeGeometry args={[t.width - 0.02, t.depth - 0.02]} />
        <meshStandardMaterial
          map={texture}
          roughness={0.62}
          metalness={0.04}
          color={isMortgaged ? '#94A3B8' : hovered ? '#F8FAFC' : '#FFFFFF'}
        />
      </mesh>

      {/* Owner colored 3D rim bar on outer edge */}
      {ownerColor && (
        <mesh position={[0, 0.012, t.depth / 2 - 0.05]} castShadow>
          <boxGeometry args={[t.width - 0.1, 0.024, 0.08]} />
          <meshStandardMaterial color={ownerColor} roughness={0.35} metalness={0.25} />
        </mesh>
      )}

      {/* Selection / Hover outline */}
      {(isSelected || hovered) && (
        <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[
              Math.min(t.width, t.depth) * 0.42,
              Math.min(t.width, t.depth) * 0.49,
              4,
            ]}
          />
          <meshBasicMaterial
            color={isSelected ? '#F59E0B' : '#38BDF8'}
            transparent
            opacity={0.85}
          />
        </mesh>
      )}

      {/* Animated Coin Landing Ripple */}
      <mesh
        ref={rippleRef}
        position={[0, 0.014, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry
          args={[
            Math.min(t.width, t.depth) * 0.34,
            Math.min(t.width, t.depth) * 0.44,
            24,
          ]}
        />
        <meshBasicMaterial color="#10B981" transparent opacity={0.9} />
      </mesh>

      {/* Camera-facing readable Place Name badge on hover, select, or landing */}
      {(hovered || isSelected || isPulsing) && (
        <Html position={[0, 0.55, 0]} center distanceFactor={11} zIndexRange={[30, 0]}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xl backdrop-blur-xs">
            <span>{space.name}</span>
            {(space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY') && (
              <span className="ml-1.5 text-emerald-400">${space.price}</span>
            )}
            {space.type === 'TAX' && (
              <span className="ml-1.5 text-rose-400">-${space.amount}</span>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

interface CameraRigProps {
  preset: CameraPreset;
  followActive: boolean;
  cameraVersion: number;
  activePlayerPos: [number, number] | null;
}

function CameraRig({
  preset,
  followActive,
  cameraVersion,
  activePlayerPos,
}: CameraRigProps) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const userInteractingRef = useRef(false);
  const animatingPresetRef = useRef(false);
  const targetCamPos = useRef(new THREE.Vector3(0, 11.2, 11.4));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    animatingPresetRef.current = true;
    if (preset === 'TOP_DOWN') {
      targetCamPos.current.set(0, 15.8, 0.01);
      targetLookAt.current.set(0, 0, 0);
    } else {
      targetCamPos.current.set(0, 11.2, 11.4);
      targetLookAt.current.set(0, 0, 0);
    }
  }, [preset, cameraVersion]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || userInteractingRef.current) return;

    const lerpFactor = Math.min(1, delta * 5.2);

    if (followActive && activePlayerPos && preset === 'ISOMETRIC') {
      const [px, pz] = activePlayerPos;
      // Gently pan toward active player while keeping board framed
      const desiredLook = new THREE.Vector3(px * 0.35, 0, pz * 0.35);
      const desiredCam = new THREE.Vector3(px * 0.45, 9.6, 9.8 + pz * 0.45);
      controls.target.lerp(desiredLook, lerpFactor);
      camera.position.lerp(desiredCam, lerpFactor);
      controls.update();
      return;
    }

    if (animatingPresetRef.current) {
      camera.position.lerp(targetCamPos.current, lerpFactor);
      controls.target.lerp(targetLookAt.current, lerpFactor);
      controls.update();
      if (
        camera.position.distanceTo(targetCamPos.current) < 0.05 &&
        controls.target.distanceTo(targetLookAt.current) < 0.05
      ) {
        animatingPresetRef.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={6.5}
      maxDistance={23}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI / 2.25}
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

export function Board3DScene({
  room,
  displayPositions,
  hopDurations,
  lastRollId,
  selectedSpaceIndex,
  pulseSpaceIndex,
  cameraPreset,
  followActive,
  cameraVersion,
  onSelectSpace,
}: Board3DSceneProps) {
  const game = room.game;
  const themeId = useThemeStore((s) => s.themeId);
  const theme = TABLETOP_THEMES[themeId];
  const centerTex = useMemo(
    () => getCenterBoardTexture(theme.boardFelt, theme.boardTile),
    [theme.boardFelt, theme.boardTile],
  );

  const activePlayers = useMemo(
    () => room.players.filter((p) => !p.bankrupt),
    [room.players],
  );

  const tokenPlacements = useMemo(() => {
    const groups = new Map<string, Player[]>();
    for (const p of activePlayers) {
      const spaceIdx = displayPositions[p.id] ?? p.position;
      const key = spaceIdx === 10 ? `${spaceIdx}-${p.inJail ? 'jail' : 'visit'}` : `${spaceIdx}`;
      const arr = groups.get(key) ?? [];
      arr.push(p);
      groups.set(key, arr);
    }

    const result: Array<{ player: Player; x: number; z: number }> = [];
    for (const [key, list] of groups.entries()) {
      const spaceIdx = Number(key.split('-')[0]) as SpaceIndex;
      list.forEach((p, idx) => {
        const [x, z] = getTokenWorldPosition(spaceIdx, idx, list.length, p.inJail);
        result.push({ player: p, x, z });
      });
    }
    return result;
  }, [activePlayers, displayPositions]);

  const activePlayerPlacement = useMemo(() => {
    if (!game) return null;
    const found = tokenPlacements.find((tp) => tp.player.id === game.currentPlayerId);
    return found ? ([found.x, found.z] as [number, number]) : null;
  }, [game, tokenPlacements]);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 11.2, 11.4], fov: 42, near: 0.1, far: 100 }}
      className="h-full w-full"
    >
      <color attach="background" args={[theme.sceneBg]} />
      <fog attach="fog" args={[theme.sceneBg, 22, 42]} />

      {/* Studio Lighting */}
      <ambientLight intensity={0.62} />
      <hemisphereLight args={['#F8FAFC', '#1E293B', 0.45]} />
      <directionalLight
        position={[7, 15, 8]}
        intensity={1.15}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />
      <directionalLight position={[-8, 6, -6]} intensity={0.35} color="#93C5FD" />

      {/* Outer Table Frame */}
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 0.7, 0.36, BOARD_SIZE + 0.7]} />
        <meshStandardMaterial color={theme.boardFrame} roughness={0.65} metalness={0.18} />
      </mesh>

      {/* Main Board Slab */}
      <mesh position={[0, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SIZE, BOARD_TOP_Y * 2, BOARD_SIZE]} />
        <meshStandardMaterial color={theme.uiBg} roughness={0.5} />
      </mesh>

      {/* Center Felt / Parchment Surface */}
      <mesh
        position={[0, BOARD_TOP_Y + 0.001, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial map={centerTex} roughness={0.75} metalness={0.02} />
      </mesh>

      {/* All 40 Interactive Board Spaces */}
      {BOARD_SPACES.map((space) => {
        const propState = game?.properties[space.index];
        const owner = propState?.ownerId
          ? room.players.find((p) => p.id === propState.ownerId)
          : undefined;
        return (
          <SpaceMesh
            key={space.index}
            space={space}
            tileHex={theme.boardTile}
            ownerColor={owner?.colorHex}
            isMortgaged={propState?.mortgaged ?? false}
            isSelected={selectedSpaceIndex === space.index}
            isPulsing={pulseSpaceIndex === space.index}
            onSelect={onSelectSpace}
          />
        );
      })}

      {/* Animated 3D Houses & Hotels */}
      {game && <Buildings3D properties={game.properties} />}

      {/* 3D Tumbling Dice */}
      <Dice3D
        d1={game?.lastRoll?.d1 ?? 1}
        d2={game?.lastRoll?.d2 ?? 6}
        rollId={lastRollId}
      />

      {/* Sculpted 3D Player Tokens */}
      {tokenPlacements.map(({ player, x, z }) => (
        <Token3D
          key={player.id}
          player={player}
          targetX={x}
          targetZ={z}
          hopDurationSec={hopDurations[player.id]}
          isCurrentTurn={game?.currentPlayerId === player.id}
        />
      ))}

      <CameraRig
        preset={cameraPreset}
        followActive={followActive}
        cameraVersion={cameraVersion}
        activePlayerPos={activePlayerPlacement}
      />
    </Canvas>
  );
}
