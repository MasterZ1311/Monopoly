import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BOARD_TOP_Y } from './boardGeometry';
import { getDieFaceTexture } from './boardTextures';

interface Dice3DProps {
  d1: number;
  d2: number;
  rollId: string | null;
}

const DIE_SIZE = 0.56;
const DIE_REST_Y = BOARD_TOP_Y + DIE_SIZE / 2;

// BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
// Opposite faces sum to 7: (+X=3, -X=4), (+Y=1, -Y=6), (+Z=2, -Z=5)
const FACE_VALUES = [3, 4, 1, 6, 2, 5] as const;

function getTargetEulerForValue(value: number): THREE.Euler {
  switch (value) {
    case 1:
      return new THREE.Euler(0, 0, 0); // +Y is already up
    case 6:
      return new THREE.Euler(Math.PI, 0, 0); // -Y rotated to +Y
    case 2:
      return new THREE.Euler(-Math.PI / 2, 0, 0); // +Z rotated to +Y
    case 5:
      return new THREE.Euler(Math.PI / 2, 0, 0); // -Z rotated to +Y
    case 3:
      return new THREE.Euler(0, 0, Math.PI / 2); // +X rotated to +Y
    case 4:
      return new THREE.Euler(0, 0, -Math.PI / 2); // -X rotated to +Y
    default:
      return new THREE.Euler(0, 0, 0);
  }
}

const D1_REST_POS: [number, number, number] = [-0.48, DIE_REST_Y, 0.25];
const D1_THROW_FROM: [number, number, number] = [-2.2, DIE_REST_Y + 1.4, 2.4];
const D2_REST_POS: [number, number, number] = [0.48, DIE_REST_Y, -0.15];
const D2_THROW_FROM: [number, number, number] = [2.0, DIE_REST_Y + 1.6, 2.2];

interface SingleDieProps {
  value: number;
  rollId: string | null;
  restPos: [number, number, number];
  throwFrom: [number, number, number];
  seedOffset: number;
}

function SingleDie({ value, rollId, restPos, throwFrom, seedOffset }: SingleDieProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const animRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    targetQuat: THREE.Quaternion;
    spinAxis: THREE.Vector3;
  }>({
    active: false,
    elapsed: 0,
    duration: 0.95,
    targetQuat: new THREE.Quaternion().setFromEuler(getTargetEulerForValue(value)),
    spinAxis: new THREE.Vector3(1, 0.7, 0.4).normalize(),
  });

  const lastRollIdRef = useRef<string | null>(null);

  const materials = useMemo(() => {
    return FACE_VALUES.map(
      (faceVal) =>
        new THREE.MeshStandardMaterial({
          map: getDieFaceTexture(faceVal),
          roughness: 0.25,
          metalness: 0.05,
        }),
    );
  }, []);

  useEffect(() => {
    const targetQuat = new THREE.Quaternion().setFromEuler(
      getTargetEulerForValue(value),
    );
    // Add slight natural yaw on Y so dice don't look robotically axis-aligned
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      (seedOffset - 0.5) * 0.45,
    );
    targetQuat.premultiply(yawQuat);

    if (rollId && rollId !== lastRollIdRef.current) {
      lastRollIdRef.current = rollId;
      animRef.current = {
        active: true,
        elapsed: 0,
        duration: 0.9 + seedOffset * 0.12,
        targetQuat,
        spinAxis: new THREE.Vector3(
          1 + seedOffset * 0.5,
          0.8 - seedOffset * 0.3,
          0.6 + seedOffset * 0.4,
        ).normalize(),
      };
    } else if (animRef.current.active) {
      // If game.lastRoll arrives after game:dice_rolled, keep target face synced
      animRef.current.targetQuat.copy(targetQuat);
    } else if (meshRef.current) {
      meshRef.current.position.set(...restPos);
      meshRef.current.quaternion.copy(targetQuat);
    }
  }, [value, rollId, restPos, seedOffset]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const anim = animRef.current;
    if (!mesh) return;

    if (!anim.active) {
      return;
    }

    anim.elapsed += Math.min(delta, 0.05);
    const t = Math.min(anim.elapsed / anim.duration, 1);

    // Smooth ease-out for XZ travel
    const easeOut = 1 - Math.pow(1 - t, 3);
    const x = THREE.MathUtils.lerp(throwFrom[0], restPos[0], easeOut);
    const z = THREE.MathUtils.lerp(throwFrom[2], restPos[2], easeOut);

    // Multi-bounce Y trajectory
    let bounceY = 0;
    if (t < 0.52) {
      const bt = t / 0.52;
      bounceY = Math.sin(bt * Math.PI) * 2.2;
    } else if (t < 0.8) {
      const bt = (t - 0.52) / 0.28;
      bounceY = Math.sin(bt * Math.PI) * 0.68;
    } else {
      const bt = (t - 0.8) / 0.2;
      bounceY = Math.sin(bt * Math.PI) * 0.2;
    }

    mesh.position.set(x, DIE_REST_Y + bounceY, z);

    // Spin rapidly during flight, then slerp cleanly onto target face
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
      mesh.position.set(...restPos);
      mesh.quaternion.copy(anim.targetQuat);
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={restPos}
      material={materials}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[DIE_SIZE, DIE_SIZE, DIE_SIZE]} />
    </mesh>
  );
}

export function Dice3D({ d1, d2, rollId }: Dice3DProps) {
  return (
    <group>
      <SingleDie
        value={d1}
        rollId={rollId}
        restPos={D1_REST_POS}
        throwFrom={D1_THROW_FROM}
        seedOffset={0}
      />
      <SingleDie
        value={d2}
        rollId={rollId}
        restPos={D2_REST_POS}
        throwFrom={D2_THROW_FROM}
        seedOffset={1}
      />
    </group>
  );
}
