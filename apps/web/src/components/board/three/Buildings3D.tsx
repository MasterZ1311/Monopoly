import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PropertyState, SpaceIndex } from '@monopoly/shared';
import { BOARD_TOP_Y, getBuildingWorldPositions } from './boardGeometry';
import { GlbModel } from './GlbModel';

interface Buildings3DProps {
  properties: Record<SpaceIndex, PropertyState>;
}

interface AnimatedBuildingProps {
  x: number;
  z: number;
  rotY: number;
  isHotel: boolean;
  mode: 'enter' | 'exit';
  onExitComplete?: () => void;
}

function ProceduralHouseOrHotelMesh({ isHotel }: { isHotel: boolean }) {
  const bodyColor = isHotel ? '#E11D48' : '#16A34A';
  const roofColor = isHotel ? '#9F1239' : '#14532D';
  const w = isHotel ? 0.42 : 0.16;
  const h = isHotel ? 0.22 : 0.14;
  const d = isHotel ? 0.22 : 0.16;

  return (
    <group>
      {/* Main building block */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={bodyColor} roughness={0.38} metalness={0.12} />
      </mesh>
      {/* Pitched roof */}
      <mesh position={[0, h + 0.055, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[isHotel ? 0.24 : 0.125, 0.12, 4]} />
        <meshStandardMaterial color={roofColor} roughness={0.45} metalness={0.1} />
      </mesh>
      {isHotel && (
        <mesh position={[0, h + 0.01, 0]}>
          <boxGeometry args={[w + 0.03, 0.025, d + 0.03]} />
          <meshStandardMaterial color="#FACC15" roughness={0.25} metalness={0.7} />
        </mesh>
      )}
    </group>
  );
}

function HouseOrHotelMesh({ isHotel }: { isHotel: boolean }) {
  return (
    <GlbModel
      url={isHotel ? '/assets/models/hotel.glb' : '/assets/models/house.glb'}
      scale={isHotel ? 0.38 : 0.22}
      fallback={<ProceduralHouseOrHotelMesh isHotel={isHotel} />}
    />
  );
}

function AnimatedBuilding({
  x,
  z,
  rotY,
  isHotel,
  mode,
  onExitComplete,
}: AnimatedBuildingProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const elapsedRef = useRef(0);
  const doneRef = useRef(false);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp || doneRef.current) return;

    elapsedRef.current += Math.min(delta, 0.05);
    const dur = mode === 'enter' ? 0.45 : 0.36;
    const t = Math.min(elapsedRef.current / dur, 1);

    if (mode === 'enter') {
      // Drop from sky with overshoot bounce
      const dropY = (1 - Math.pow(t, 0.45)) * 1.1;
      const bounce = t > 0.65 ? Math.sin(((t - 0.65) / 0.35) * Math.PI) * 0.12 : 0;
      const scale = Math.min(1, t * 1.4);
      grp.position.set(x, BOARD_TOP_Y + dropY + bounce, z);
      grp.scale.setScalar(scale);

      if (ringRef.current) {
        const ringScale = 0.4 + t * 1.8;
        ringRef.current.scale.setScalar(ringScale);
        const mat = ringRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.7;
      }
    } else {
      // Crumble / shrink upward on destroy
      const liftY = t * 0.6;
      const scale = Math.max(0.01, 1 - t);
      grp.position.set(x, BOARD_TOP_Y + liftY, z);
      grp.scale.setScalar(scale);
      grp.rotation.y = rotY + t * 1.8;
    }

    if (t >= 1) {
      doneRef.current = true;
      if (mode === 'exit' && onExitComplete) {
        onExitComplete();
      }
    }
  });

  return (
    <group>
      <group
        ref={groupRef}
        position={[x, BOARD_TOP_Y + (mode === 'enter' ? 1.1 : 0), z]}
        rotation={[0, rotY, 0]}
      >
        <HouseOrHotelMesh isHotel={isHotel} />
      </group>
      {mode === 'enter' && (
        <mesh
          ref={ringRef}
          position={[x, BOARD_TOP_Y + 0.015, z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.14, 0.2, 20]} />
          <meshBasicMaterial
            color={isHotel ? '#FB7185' : '#4ADE80'}
            transparent
            opacity={0.7}
          />
        </mesh>
      )}
    </group>
  );
}

interface ExitingBuilding {
  key: string;
  x: number;
  z: number;
  rotY: number;
  isHotel: boolean;
}

export function Buildings3D({ properties }: Buildings3DProps) {
  const prevCountsRef = useRef<Record<number, number>>({});
  const [exiting, setExiting] = useState<ExitingBuilding[]>([]);

  useEffect(() => {
    const newlyRemoved: ExitingBuilding[] = [];
    for (const prop of Object.values(properties)) {
      const prev = prevCountsRef.current[prop.spaceIndex] ?? prop.houses;
      if (prop.houses < prev) {
        const oldPositions = getBuildingWorldPositions(prop.spaceIndex, prev);
        for (let i = prop.houses; i < oldPositions.length; i++) {
          const p = oldPositions[i];
          if (p) {
            newlyRemoved.push({
              key: `${prop.spaceIndex}-${i}-${Date.now()}-${Math.random()}`,
              ...p,
            });
          }
        }
      }
      prevCountsRef.current[prop.spaceIndex] = prop.houses;
    }

    if (newlyRemoved.length > 0) {
      setExiting((curr) => [...curr, ...newlyRemoved]);
    }
  }, [properties]);

  return (
    <group>
      {Object.values(properties).map((prop) => {
        if (prop.houses <= 0) return null;
        const positions = getBuildingWorldPositions(prop.spaceIndex, prop.houses);
        return positions.map((pos, idx) => (
          <AnimatedBuilding
            key={`${prop.spaceIndex}-${prop.houses === 5 ? 'hotel' : idx}`}
            x={pos.x}
            z={pos.z}
            rotY={pos.rotY}
            isHotel={pos.isHotel}
            mode="enter"
          />
        ));
      })}

      {exiting.map((item) => (
        <AnimatedBuilding
          key={item.key}
          x={item.x}
          z={item.z}
          rotY={item.rotY}
          isHotel={item.isHotel}
          mode="exit"
          onExitComplete={() =>
            setExiting((curr) => curr.filter((e) => e.key !== item.key))
          }
        />
      ))}
    </group>
  );
}
