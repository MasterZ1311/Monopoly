import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SpaceIndex } from '@monopoly/shared';
import { getSpaceTransform } from './boardGeometry';
import { getMegaSpaceTransform } from '../mega/megaBoardGeometry';
import { getUltimateSpaceTransform } from '../mega/ultimateBoardGeometry';

export interface FollowDistanceBounds {
  min: number;
  max: number;
  default: number;
  step: number;
}

export const CLASSIC_FOLLOW_BOUNDS: FollowDistanceBounds = {
  min: 4.5,
  max: 20,
  default: 8.5,
  step: 0.5,
};

export const MEGA_FOLLOW_BOUNDS: FollowDistanceBounds = {
  min: 5.0,
  max: 26,
  default: 11.5,
  step: 0.5,
};

export const ULTIMATE_FOLLOW_BOUNDS: FollowDistanceBounds = {
  min: 5.0,
  max: 28,
  default: 12.0,
  step: 0.5,
};

const BACK_WEIGHT = 0.85;
const OUTWARD_WEIGHT = 0.45;
const UP_WEIGHT = 0.68;
const VIEW_AZIMUTH_OFFSET = Math.atan2(-OUTWARD_WEIGHT, -BACK_WEIGHT);

export function clampFollowDistance(distance: number, bounds: FollowDistanceBounds): number {
  if (!Number.isFinite(distance)) return bounds.default;
  return Math.min(bounds.max, Math.max(bounds.min, distance));
}

export function roundFollowDistance(distance: number): number {
  return Math.round(distance * 10) / 10;
}

/**
 * Shortest-arc angular interpolation between two radian angles.
 */
export function lerpAngle(current: number, target: number, t: number): number {
  const diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return current + diff * t;
}

/**
 * Returns the clockwise movement heading angle (radians in XZ plane) at a Classic board space.
 * Corners naturally bisect the incoming and outgoing edge directions.
 */
export function getClassicMovementAngle(spaceIndex: SpaceIndex): number {
  const prevIdx = ((spaceIndex - 1 + 40) % 40) as SpaceIndex;
  const nextIdx = ((spaceIndex + 1) % 40) as SpaceIndex;
  const prev = getSpaceTransform(prevIdx);
  const next = getSpaceTransform(nextIdx);
  return Math.atan2(next.z - prev.z, next.x - prev.x);
}

/**
 * Returns the clockwise movement heading angle (radians in XZ plane) at a Mega board space
 * along either the Outer Heptagon (0..55) or Inner Pentagon (56..80).
 */
export function getMegaMovementAngle(spaceIndex: SpaceIndex): number {
  if (spaceIndex <= 55) {
    const prevIdx = ((spaceIndex - 1 + 56) % 56) as SpaceIndex;
    const nextIdx = ((spaceIndex + 1) % 56) as SpaceIndex;
    const prev = getMegaSpaceTransform(prevIdx);
    const next = getMegaSpaceTransform(nextIdx);
    return Math.atan2(next.z - prev.z, next.x - prev.x);
  }
  const local = spaceIndex - 56;
  const prevIdx = (56 + ((local - 1 + 25) % 25)) as SpaceIndex;
  const nextIdx = (56 + ((local + 1) % 25)) as SpaceIndex;
  const prev = getMegaSpaceTransform(prevIdx);
  const next = getMegaSpaceTransform(nextIdx);
  return Math.atan2(next.z - prev.z, next.x - prev.x);
}

/**
 * Returns the movement heading angle (radians in XZ plane) along the Outer (0..57),
 * Middle (58..97), or Inner (98..119) square tracks of Ultimate Monopoly.
 */
export function getUltimateMovementAngle(
  spaceIndex: SpaceIndex,
  moveDirection: 1 | -1 = 1,
): number {
  let start = 0;
  let length = 58;
  if (spaceIndex >= 98) {
    start = 98;
    length = 22;
  } else if (spaceIndex >= 58) {
    start = 58;
    length = 40;
  }
  const rel = spaceIndex - start;
  const prevIdx = (start + ((rel - moveDirection + length) % length)) as SpaceIndex;
  const nextIdx = (start + ((rel + moveDirection + length) % length)) as SpaceIndex;
  const prev = getUltimateSpaceTransform(prevIdx);
  const next = getUltimateSpaceTransform(nextIdx);
  return Math.atan2(next.z - prev.z, next.x - prev.x);
}

/**
 * Recovers the equivalent movement heading angle from a camera-to-target XZ offset
 * so entering or exiting orbit drags transitions seamlessly without snapping.
 */
export function angleFromCameraOffset(dx: number, dz: number): number {
  if (Math.hypot(dx, dz) < 1e-4) return Math.PI;
  return Math.atan2(dz, dx) - VIEW_AZIMUTH_OFFSET;
}

/**
 * Computes the look-at point and unit view direction trailing behind and slightly outward
 * from the active player's movement angle on the board.
 */
export function computeFollowCameraPose(
  playerWorldPos: [number, number, number],
  movementAngle: number,
  distance: number,
): { lookAt: THREE.Vector3; viewDir: THREE.Vector3; camPos: THREE.Vector3 } {
  const fx = Math.cos(movementAngle);
  const fz = Math.sin(movementAngle);
  // Both Classic and Mega loops run clockwise when viewed from +Y,
  // so up x forward = (fz, 0, -fx) always points radially outward from board center.
  const ox = fz;
  const oz = -fx;

  const lookAhead = Math.min(1.6, distance * 0.12);
  const lookAt = new THREE.Vector3(
    playerWorldPos[0] + fx * lookAhead,
    playerWorldPos[1] + 0.16,
    playerWorldPos[2] + fz * lookAhead,
  );

  const viewDir = new THREE.Vector3(
    -BACK_WEIGHT * fx + OUTWARD_WEIGHT * ox,
    UP_WEIGHT,
    -BACK_WEIGHT * fz + OUTWARD_WEIGHT * oz,
  ).normalize();

  const camPos = lookAt.clone().addScaledVector(viewDir, distance);
  return { lookAt, viewDir, camPos };
}

export interface FollowRigState {
  targetDistance: number;
  smoothDistance: number;
  smoothAngle: number | null;
  smoothLook: THREE.Vector3;
  smoothPlayerPos: THREE.Vector3 | null;
  wheelPending: boolean;
  lastEmittedDistance: number;
}

export function createFollowRigState(initialDistance: number): FollowRigState {
  return {
    targetDistance: initialDistance,
    smoothDistance: initialDistance,
    smoothAngle: null,
    smoothLook: new THREE.Vector3(),
    smoothPlayerPos: null,
    wheelPending: false,
    lastEmittedDistance: roundFollowDistance(initialDistance),
  };
}

function emitDistanceIfChanged(
  state: FollowRigState,
  dist: number,
  onDistanceChange?: (distance: number) => void,
): void {
  const rounded = roundFollowDistance(dist);
  if (Math.abs(rounded - state.lastEmittedDistance) >= 0.05) {
    state.lastEmittedDistance = rounded;
    onDistanceChange?.(rounded);
  }
}

export function syncFollowStateFromCamera(
  state: FollowRigState,
  cameraPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  bounds: FollowDistanceBounds,
  onDistanceChange?: (distance: number) => void,
): void {
  const dist = clampFollowDistance(cameraPos.distanceTo(targetPos), bounds);
  state.targetDistance = dist;
  state.smoothDistance = dist;
  state.smoothLook.copy(targetPos);
  state.smoothAngle = angleFromCameraOffset(
    cameraPos.x - targetPos.x,
    cameraPos.z - targetPos.z,
  );
  emitDistanceIfChanged(state, dist, onDistanceChange);
}

const dampFactor = (lambda: number, dt: number): number => 1 - Math.exp(-lambda * dt);

export function stepFollowCamera(
  state: FollowRigState,
  params: {
    camera: THREE.Camera;
    controls: OrbitControlsImpl;
    playerWorldPos: [number, number, number];
    targetAngle: number;
    dt: number;
    bounds: FollowDistanceBounds;
    onDistanceChange?: (distance: number) => void;
  },
): void {
  const { camera, controls, playerWorldPos, targetAngle, dt, bounds, onDistanceChange } = params;

  if (state.wheelPending) {
    controls.update();
    state.wheelPending = false;
    const zoomedDist = clampFollowDistance(camera.position.distanceTo(controls.target), bounds);
    state.targetDistance = zoomedDist;
    state.smoothDistance = zoomedDist;
    emitDistanceIfChanged(state, zoomedDist, onDistanceChange);
  }

  if (state.smoothAngle === null) {
    state.smoothAngle = angleFromCameraOffset(
      camera.position.x - controls.target.x,
      camera.position.z - controls.target.z,
    );
    state.smoothLook.copy(controls.target);
    state.smoothDistance = Math.min(
      36,
      Math.max(1, camera.position.distanceTo(controls.target)),
    );
  }

  if (state.smoothPlayerPos === null) {
    state.smoothPlayerPos = new THREE.Vector3(...playerWorldPos);
  } else {
    state.smoothPlayerPos.lerp(
      new THREE.Vector3(...playerWorldPos),
      dampFactor(5.5, dt),
    );
  }

  const angleAlpha = dampFactor(3.4, dt);
  const distAlpha = dampFactor(6.5, dt);
  const lookAlpha = dampFactor(5.0, dt);
  const camAlpha = dampFactor(5.2, dt);

  state.smoothAngle = lerpAngle(state.smoothAngle, targetAngle, angleAlpha);
  state.smoothDistance = THREE.MathUtils.lerp(state.smoothDistance, state.targetDistance, distAlpha);

  const pose = computeFollowCameraPose(
    [state.smoothPlayerPos.x, state.smoothPlayerPos.y, state.smoothPlayerPos.z],
    state.smoothAngle,
    state.smoothDistance,
  );
  state.smoothLook.lerp(pose.lookAt, lookAlpha);

  const desiredCam = state.smoothLook.clone().addScaledVector(pose.viewDir, state.smoothDistance);
  camera.position.lerp(desiredCam, camAlpha);
  controls.target.copy(state.smoothLook);
  controls.update();
}
