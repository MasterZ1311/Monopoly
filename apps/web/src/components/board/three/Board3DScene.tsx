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
import { isSoftwareWebGL, StudioEnvironment, StudioKeyLight } from './StudioEnvironment';
import { useClassicPbrTextures } from './pbrTextures';
import { TABLETOP_THEMES, useThemeStore } from '../../../utils/theme';
import {
  CLASSIC_FOLLOW_BOUNDS,
  clampFollowDistance,
  createFollowRigState,
  getClassicMovementAngle,
  stepFollowCamera,
  syncFollowStateFromCamera,
} from './followCamera';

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
  followDistance?: number;
  onFollowDistanceChange?: (distance: number) => void;
  cameraVersion: number;
  onSelectSpace: (spaceIndex: SpaceIndex) => void;
  onHoverSpace?: (spaceIndex: SpaceIndex | null) => void;
}

interface SpaceMeshProps {
  space: BoardSpace;
  tileHex: string;
  ownerColor?: string;
  isMortgaged: boolean;
  isSelected: boolean;
  isPulsing: boolean;
  onSelect: (index: SpaceIndex) => void;
  onHoverChange?: (index: SpaceIndex | null) => void;
}

function SpaceMesh({
  space,
  tileHex,
  ownerColor,
  isMortgaged,
  isSelected,
  isPulsing,
  onSelect,
  onHoverChange,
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
          onHoverChange?.(space.index);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          onHoverChange?.(null);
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
  followDistance: number;
  onFollowDistanceChange?: (distance: number) => void;
  cameraVersion: number;
  activePlayer: { x: number; z: number; spaceIndex: SpaceIndex } | null;
}

function CameraRig({
  preset,
  followActive,
  followDistance,
  onFollowDistanceChange,
  cameraVersion,
  activePlayer,
}: CameraRigProps) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const userInteractingRef = useRef(false);
  const animatingPresetRef = useRef(false);
  const followActiveRef = useRef(followActive);
  followActiveRef.current = followActive;
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const followStateRef = useRef(createFollowRigState(followDistance));
  const targetCamPos = useRef(new THREE.Vector3(0, 11.2, 11.4));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));
  const pointerTarget = useRef({ x: 0, y: 0 });
  const pointerSmooth = useRef({ x: 0, y: 0 });
  const prevParallax = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const clamped = clampFollowDistance(followDistance, CLASSIC_FOLLOW_BOUNDS);
    followStateRef.current.targetDistance = clamped;
    followStateRef.current.lastEmittedDistance = clamped;
  }, [followDistance]);

  useEffect(() => {
    animatingPresetRef.current = false;
    if (followActive) {
      followStateRef.current.smoothAngle = null;
      followStateRef.current.wheelPending = false;
    }
  }, [followActive]);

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
      if (followActiveRef.current && presetRef.current === 'ISOMETRIC') {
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
    if (preset === 'TOP_DOWN') {
      targetCamPos.current.set(0, 15.8, 0.01);
      targetLookAt.current.set(0, 0, 0);
    } else {
      targetCamPos.current.set(0, 11.2, 11.4);
      targetLookAt.current.set(0, 0, 0);
    }
    if (!followActiveRef.current) {
      animatingPresetRef.current = true;
    }
  }, [preset, cameraVersion]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || userInteractingRef.current) return;

    const dt = Math.min(delta, 1 / 30);
    const lerpFactor = 1 - Math.exp(-5.0 * dt);

    if (followActive && activePlayer && preset === 'ISOMETRIC') {
      const targetAngle = getClassicMovementAngle(activePlayer.spaceIndex);
      stepFollowCamera(followStateRef.current, {
        camera,
        controls,
        playerWorldPos: [activePlayer.x, BOARD_TOP_Y, activePlayer.z],
        targetAngle,
        dt,
        bounds: CLASSIC_FOLLOW_BOUNDS,
        onDistanceChange: onFollowDistanceChange,
      });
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
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const alpha = 1 - Math.pow(1 - 0.055, dt * 60);
    pointerSmooth.current.x += (pointerTarget.current.x - pointerSmooth.current.x) * alpha;
    pointerSmooth.current.y += (pointerTarget.current.y - pointerSmooth.current.y) * alpha;

    const nextX = Math.round(pointerSmooth.current.x * 1000) / 1000 * 0.34;
    const nextY = Math.round(pointerSmooth.current.y * 1000) / 1000 * -0.2;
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
      minDistance={followActive ? CLASSIC_FOLLOW_BOUNDS.min : 6.0}
      maxDistance={23}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI / 2.25}
      onStart={() => {
        userInteractingRef.current = true;
        animatingPresetRef.current = false;
      }}
      onEnd={() => {
        userInteractingRef.current = false;
        const controls = controlsRef.current;
        if (controls && followActiveRef.current && presetRef.current === 'ISOMETRIC') {
          syncFollowStateFromCamera(
            followStateRef.current,
            camera.position,
            controls.target,
            CLASSIC_FOLLOW_BOUNDS,
            onFollowDistanceChange,
          );
        }
      }}
    />
  );
}

function ClassicTabletopSurfaces({
  theme,
  centerTex,
}: {
  theme: (typeof TABLETOP_THEMES)[keyof typeof TABLETOP_THEMES];
  centerTex: THREE.Texture;
}) {
  const { gl } = useThree();
  const isSw = useMemo(() => isSoftwareWebGL(gl), [gl]);
  const pbr = useClassicPbrTextures();

  return (
    <>
      {/* Ground Studio Tabletop Felt Underlay */}
      <mesh position={[0, -0.265, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={!isSw}>
        <circleGeometry args={[18, 48]} />
        <meshStandardMaterial
          map={pbr.feltAlbedo}
          normalMap={pbr.feltNormal ?? undefined}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          color={theme.boardFelt}
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* Outer Oak / Wood Table Frame */}
      <mesh position={[0, -0.08, 0]} receiveShadow={!isSw} castShadow={!isSw}>
        <boxGeometry args={[BOARD_SIZE + 0.7, 0.36, BOARD_SIZE + 0.7]} />
        <meshStandardMaterial
          map={pbr.woodAlbedo}
          normalMap={pbr.woodNormal ?? undefined}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          roughnessMap={pbr.woodRoughness ?? undefined}
          color={theme.boardFrame}
          roughness={0.85}
          metalness={0.04}
        />
      </mesh>

      {/* Main Board Slab */}
      <mesh position={[0, 0, 0]} receiveShadow={!isSw} castShadow={!isSw}>
        <boxGeometry args={[BOARD_SIZE, BOARD_TOP_Y * 2, BOARD_SIZE]} />
        <meshStandardMaterial
          map={pbr.woodAlbedo}
          roughnessMap={pbr.woodRoughness ?? undefined}
          color={theme.boardFrame}
          roughness={0.75}
          metalness={0.05}
        />
      </mesh>

      {/* Center Felt / Parchment Surface */}
      <mesh
        position={[0, BOARD_TOP_Y + 0.001, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial
          map={centerTex}
          normalMap={pbr.feltNormal ?? undefined}
          normalScale={new THREE.Vector2(0.3, 0.3)}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>
    </>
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
  followDistance = CLASSIC_FOLLOW_BOUNDS.default,
  onFollowDistanceChange,
  cameraVersion,
  onSelectSpace,
  onHoverSpace,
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

    const result: Array<{ player: Player; x: number; z: number; spaceIndex: SpaceIndex }> = [];
    for (const [key, list] of groups.entries()) {
      const spaceIdx = Number(key.split('-')[0]) as SpaceIndex;
      list.forEach((p, idx) => {
        const [x, z] = getTokenWorldPosition(spaceIdx, idx, list.length, p.inJail);
        result.push({ player: p, x, z, spaceIndex: spaceIdx });
      });
    }
    return result;
  }, [activePlayers, displayPositions]);

  const activePlayerPlacement = useMemo(() => {
    if (!game) return null;
    const found = tokenPlacements.find((tp) => tp.player.id === game.currentPlayerId);
    return found ? { x: found.x, z: found.z, spaceIndex: found.spaceIndex } : null;
  }, [game, tokenPlacements]);

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
      camera={{ position: [0, 11.2, 11.4], fov: 42, near: 0.1, far: 100 }}
      className="h-full w-full"
    >
      <color attach="background" args={[theme.sceneBg]} />
      <fog attach="fog" args={[theme.sceneBg, 24, 46]} />

      {/* Studio HDRI Reflections (metals, gold, glass, dice) */}
      <StudioEnvironment url="/assets/env/studio-tabletop.hdr" intensity={0.72} />

      {/* Calibrated Studio Key & Fill Rig */}
      <ambientLight intensity={0.28} />
      <hemisphereLight args={['#FFFFFF', '#D6CFC2', 0.35]} />
      <StudioKeyLight position={[7, 15, 8]} intensity={1.15} frustumHalfSize={8} far={35} />
      <directionalLight position={[-8, 6, -6]} intensity={0.3} color="#DBEAFE" />

      <ClassicTabletopSurfaces theme={theme} centerTex={centerTex} />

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
            onHoverChange={onHoverSpace}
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
        followDistance={followDistance}
        onFollowDistanceChange={onFollowDistanceChange}
        cameraVersion={cameraVersion}
        activePlayer={activePlayerPlacement}
      />
    </Canvas>
  );
}
