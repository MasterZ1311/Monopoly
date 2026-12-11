import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { isSoftwareWebGL } from './StudioEnvironment';
import { useEcoGraphics } from '../../../utils/theme';

export interface ClassicPbrTextures {
  woodAlbedo: THREE.Texture;
  woodNormal: THREE.Texture | null;
  woodRoughness: THREE.Texture | null;
  feltAlbedo: THREE.Texture;
  feltNormal: THREE.Texture | null;
}

export interface TabletopPbrTextures extends ClassicPbrTextures {
  marbleAlbedo: THREE.Texture;
  marbleRoughness: THREE.Texture | null;
}

function loadTileTexture(
  loader: THREE.TextureLoader,
  url: string,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  useFullMaps: boolean,
): THREE.Texture {
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = useFullMaps ? 4 : 1;
  if (!useFullMaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  return tex;
}

/**
 * Loads tileable 1024x1024 light-themed Wood & Felt PBR textures inside <Canvas>.
 * On software WebGL (SwiftShader), keeps albedo maps active while skipping heavy
 * per-pixel normal/roughness tangent-space shader maps and CPU mipmaps.
 */
export function useClassicPbrTextures(): ClassicPbrTextures {
  const { gl } = useThree();
  const isEco = useEcoGraphics();
  const useFullMaps = useMemo(() => !isEco && !isSoftwareWebGL(gl), [gl, isEco]);

  const textures = useMemo<ClassicPbrTextures>(() => {
    const loader = new THREE.TextureLoader();
    return {
      woodAlbedo: loadTileTexture(loader, '/assets/textures/wood-albedo.webp', 3, 3, true, useFullMaps),
      woodNormal: useFullMaps ? loadTileTexture(loader, '/assets/textures/wood-normal.webp', 3, 3, false, useFullMaps) : null,
      woodRoughness: useFullMaps ? loadTileTexture(loader, '/assets/textures/wood-roughness.webp', 3, 3, false, useFullMaps) : null,
      feltAlbedo: loadTileTexture(loader, '/assets/textures/felt-albedo.webp', 3, 3, true, useFullMaps),
      feltNormal: useFullMaps ? loadTileTexture(loader, '/assets/textures/felt-normal.webp', 3, 3, false, useFullMaps) : null,
    };
  }, [useFullMaps]);

  useEffect(() => {
    return () => {
      textures.woodAlbedo.dispose();
      textures.woodNormal?.dispose();
      textures.woodRoughness?.dispose();
      textures.feltAlbedo.dispose();
      textures.feltNormal?.dispose();
    };
  }, [textures]);

  return textures;
}

/**
 * Loads tileable 1024x1024 light-themed Wood, Felt, and Marble PBR textures inside <Canvas>.
 */
export function useTabletopPbrTextures(): TabletopPbrTextures {
  const { gl } = useThree();
  const isEco = useEcoGraphics();
  const useFullMaps = useMemo(() => !isEco && !isSoftwareWebGL(gl), [gl, isEco]);

  const textures = useMemo<TabletopPbrTextures>(() => {
    const loader = new THREE.TextureLoader();
    return {
      woodAlbedo: loadTileTexture(loader, '/assets/textures/wood-albedo.webp', 3, 3, true, useFullMaps),
      woodNormal: useFullMaps ? loadTileTexture(loader, '/assets/textures/wood-normal.webp', 3, 3, false, useFullMaps) : null,
      woodRoughness: useFullMaps ? loadTileTexture(loader, '/assets/textures/wood-roughness.webp', 3, 3, false, useFullMaps) : null,
      feltAlbedo: loadTileTexture(loader, '/assets/textures/felt-albedo.webp', 3, 3, true, useFullMaps),
      feltNormal: useFullMaps ? loadTileTexture(loader, '/assets/textures/felt-normal.webp', 3, 3, false, useFullMaps) : null,
      marbleAlbedo: loadTileTexture(loader, '/assets/textures/marble-albedo.webp', 2, 2, true, useFullMaps),
      marbleRoughness: useFullMaps ? loadTileTexture(loader, '/assets/textures/marble-roughness.webp', 2, 2, false, useFullMaps) : null,
    };
  }, [useFullMaps]);

  useEffect(() => {
    return () => {
      textures.woodAlbedo.dispose();
      textures.woodNormal?.dispose();
      textures.woodRoughness?.dispose();
      textures.feltAlbedo.dispose();
      textures.feltNormal?.dispose();
      textures.marbleAlbedo.dispose();
      textures.marbleRoughness?.dispose();
    };
  }, [textures]);

  return textures;
}
