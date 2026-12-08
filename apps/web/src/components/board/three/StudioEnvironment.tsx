import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

interface StudioEnvironmentProps {
  url?: string;
  intensity?: number;
}

export function isSoftwareWebGL(gl: THREE.WebGLRenderer): boolean {
  try {
    const ctx = gl.getContext();
    const debugInfo = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? String(ctx.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(ctx.getParameter(ctx.RENDERER) ?? '');
    return /swiftshader|llvmpipe|software|basic render driver/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Loads an equirectangular Radiance HDRI asynchronously via PMREMGenerator
 * and attaches it as scene.environment without triggering Suspense waterfalls.
 * Skips costly PMREM cubemap convolution on software WebGL (e.g. SwiftShader)
 * while hardware GPUs get full studio HDR reflections.
 */
export function StudioEnvironment({
  url = '/assets/env/studio-tabletop.hdr',
  intensity = 0.72,
}: StudioEnvironmentProps) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (isSoftwareWebGL(gl)) {
      return;
    }

    let cancelled = false;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let hdrTex: THREE.DataTexture | null = null;

    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const loader = new RGBELoader();
    loader.load(
      url,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          pmrem.dispose();
          return;
        }
        hdrTex = tex;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        envRT = pmrem.fromEquirectangular(tex);
        scene.environment = envRT.texture;
        scene.environmentIntensity = intensity;
        pmrem.dispose();
      },
      undefined,
      () => {
        pmrem.dispose();
      },
    );

    return () => {
      cancelled = true;
      if (envRT && scene.environment === envRT.texture) {
        scene.environment = null;
      }
      envRT?.dispose();
      hdrTex?.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, url, intensity]);

  return null;
}

/**
 * Calibrated directional key light with 2048x2048 shadow map on hardware GPUs
 * and 512x512 fallback on software WebGL (SwiftShader) to avoid ReadPixels stalls.
 */
export function StudioKeyLight({
  position,
  intensity,
  frustumHalfSize,
  far,
}: {
  position: [number, number, number];
  intensity: number;
  frustumHalfSize: number;
  far: number;
}) {
  const { gl } = useThree();
  const shadowSize = useMemo(() => (isSoftwareWebGL(gl) ? 512 : 2048), [gl]);

  return (
    <directionalLight
      position={position}
      intensity={intensity}
      castShadow
      shadow-mapSize={[shadowSize, shadowSize]}
      shadow-camera-near={1}
      shadow-camera-far={far}
      shadow-camera-left={-frustumHalfSize}
      shadow-camera-right={frustumHalfSize}
      shadow-camera-top={frustumHalfSize}
      shadow-camera-bottom={-frustumHalfSize}
    />
  );
}
