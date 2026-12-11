import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useEcoGraphics } from '../../../utils/theme';

class GlbErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface GlbModelInnerProps {
  url: string;
  accentColor?: string;
  scale?: number | [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
}

function GlbModelInner({
  url,
  accentColor,
  scale = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: GlbModelInnerProps) {
  const gltf = useGLTF(url);

  const { clonedScene, clonedMaterials } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const matsToDispose: THREE.Material[] = [];

    clone.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (accentColor && mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              if (m.name === 'AccentEnamel') {
                const c = m.clone() as THREE.MeshStandardMaterial;
                c.color.set(accentColor);
                matsToDispose.push(c);
                return c;
              }
              return m;
            });
          } else if (mesh.material.name === 'AccentEnamel') {
            const c = mesh.material.clone() as THREE.MeshStandardMaterial;
            c.color.set(accentColor);
            matsToDispose.push(c);
            mesh.material = c;
          }
        }
      }
    });

    return { clonedScene: clone, clonedMaterials: matsToDispose };
  }, [gltf.scene, accentColor]);

  useEffect(() => {
    return () => {
      clonedMaterials.forEach((m) => m.dispose());
    };
  }, [clonedMaterials]);

  return <primitive object={clonedScene} position={position} rotation={rotation} scale={scale} />;
}

export interface GlbModelProps extends GlbModelInnerProps {
  fallback?: ReactNode;
}

/**
 * Renders a pre-normalized GLB model (grounded at y=0, ~1m bounds) with
 * automatic per-instance AccentEnamel tinting and Suspense + ErrorBoundary fallbacks.
 */
export function GlbModel({ fallback = null, ...props }: GlbModelProps) {
  const isEco = useEcoGraphics();

  // In Eco Mode on lightweight laptops, render the procedural fallback directly
  // instead of downloading, parsing, and cloning multi-part GLB meshes.
  if (isEco && fallback !== null) {
    return <>{fallback}</>;
  }

  return (
    <GlbErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <GlbModelInner {...props} />
      </Suspense>
    </GlbErrorBoundary>
  );
}

export function preloadGlbModels(urls: string[]) {
  if (typeof window === 'undefined') return;
  for (const url of urls) {
    try {
      useGLTF.preload(url);
    } catch {
      // ignore preload failures in headless/test environments
    }
  }
}
