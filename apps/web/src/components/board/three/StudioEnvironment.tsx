import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { useEcoGraphics } from '../../../utils/theme';

interface StudioEnvironmentProps {
  url?: string;
  intensity?: number;
  enabled?: boolean;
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
 * while hardware GPUs get sharp studio HDR specular highlights.
 */
export function StudioEnvironment({
  url = '/assets/env/studio-tabletop.hdr',
  intensity = 0.9,
  enabled = true,
}: StudioEnvironmentProps) {
  const { gl, scene } = useThree();
  const isEco = useEcoGraphics();

  useEffect(() => {
    if (!enabled || isEco || isSoftwareWebGL(gl)) {
      scene.environment = null;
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
  }, [gl, scene, url, intensity, enabled, isEco]);

  return null;
}

/**
 * Calibrated directional key light with 2048x2048 shadow map on high quality,
 * 512x512 in Eco Mode or software WebGL (SwiftShader) to reduce GPU/VRAM load.
 */
export function StudioKeyLight({
  position,
  intensity,
  frustumHalfSize,
  far,
  color = '#FFF0D6',
}: {
  position: [number, number, number];
  intensity: number;
  frustumHalfSize: number;
  far: number;
  color?: string;
}) {
  const { gl } = useThree();
  const isEco = useEcoGraphics();
  const shadowSize = useMemo(
    () => (isEco || isSoftwareWebGL(gl) ? 512 : 2048),
    [gl, isEco],
  );

  return (
    <directionalLight
      position={position}
      intensity={intensity}
      color={color}
      castShadow={!isEco}
      shadow-mapSize={[shadowSize, shadowSize]}
      shadow-bias={-0.0003}
      shadow-normalBias={0.02}
      shadow-camera-near={1}
      shadow-camera-far={far}
      shadow-camera-left={-frustumHalfSize}
      shadow-camera-right={frustumHalfSize}
      shadow-camera-top={frustumHalfSize}
      shadow-camera-bottom={-frustumHalfSize}
    />
  );
}

/**
 * Shared high-contrast 3-point + dramatic overhead stage spotlight lighting rig
 * tuned for sunlit oak/ivory/marble boards with crisp warm/cool metallic separation.
 */
export function CinematicLightingRig({ variant }: { variant: 'classic' | 'mega' }) {
  const isMega = variant === 'mega';

  return (
    <>
      <StudioEnvironment url="/assets/env/studio-tabletop.hdr" intensity={isMega ? 0.92 : 0.88} />

      {/* Low negative fill + warm/cool hemisphere separation */}
      <ambientLight intensity={0.08} />
      <hemisphereLight args={['#B8D4F5', '#2E2218', 0.28]} />

      {/* Warm golden-hour diagonal key casting crisp grounded shadows */}
      <StudioKeyLight
        position={isMega ? [15, 22, 11] : [9, 13, 7]}
        intensity={isMega ? 2.35 : 2.15}
        color="#FFF0D6"
        frustumHalfSize={isMega ? 18.5 : 8}
        far={isMega ? 58 : 35}
      />

      {/* Overhead theatrical tabletop lamp spotlight pool */}
      <spotLight
        position={isMega ? [0, 17, 1.5] : [0, 13, 1]}
        angle={isMega ? 0.62 : 0.56}
        penumbra={0.82}
        intensity={isMega ? 240 : 175}
        decay={1.75}
        distance={isMega ? 42 : 30}
        color="#FFF7E6"
      />

      {/* Cool cyan-blue rim light sculpting edges on shadowed side */}
      <directionalLight
        position={isMega ? [-12, 6, -11] : [-9, 5, -8]}
        intensity={1.05}
        color="#60A5FA"
      />

      {/* Warm amber accent kick catching gold rims, dice, and vault spokes */}
      <pointLight
        position={isMega ? [8.5, 3.2, -9.5] : [6.5, 2.8, -7.5]}
        intensity={isMega ? 22 : 14}
        distance={isMega ? 30 : 22}
        decay={1.8}
        color="#FBBF24"
      />
    </>
  );
}
