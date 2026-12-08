import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          this.result = buf;
          this.onload?.({ target: this });
          this.onloadend?.();
        },
        (err) => {
          this.error = err;
          this.onerror?.(err);
          this.onloadend?.();
        },
      );
    }
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MODELS_OUT_DIR = path.resolve(__dirname, '../../public/assets/models');

/**
 * Shared PBR material library for Monopoly tokens & architectural landmarks.
 * Named slots like "AccentEnamel" allow runtime per-player tinting in Three.js.
 */
export function createPbrPalette(accentHex = 0x3b82f6) {
  return {
    silver: new THREE.MeshStandardMaterial({
      name: 'MetalSilver',
      color: 0xdbe4ee,
      metalness: 0.9,
      roughness: 0.22,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      name: 'MetalBrushedSteel',
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.34,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      name: 'MetalDarkSteel',
      color: 0x334155,
      metalness: 0.82,
      roughness: 0.38,
    }),
    gold: new THREE.MeshStandardMaterial({
      name: 'MetalGold',
      color: 0xf5b942,
      metalness: 0.92,
      roughness: 0.18,
    }),
    copper: new THREE.MeshStandardMaterial({
      name: 'MetalCopper',
      color: 0xd97746,
      metalness: 0.88,
      roughness: 0.26,
    }),
    enamelAccent: new THREE.MeshStandardMaterial({
      name: 'AccentEnamel',
      color: accentHex,
      metalness: 0.38,
      roughness: 0.22,
    }),
    crimsonEnamel: new THREE.MeshStandardMaterial({
      name: 'CrimsonEnamel',
      color: 0xdc2626,
      metalness: 0.25,
      roughness: 0.26,
    }),
    emeraldEnamel: new THREE.MeshStandardMaterial({
      name: 'EmeraldEnamel',
      color: 0x16a34a,
      metalness: 0.18,
      roughness: 0.32,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      name: 'DarkWood',
      color: 0x5c3a21,
      metalness: 0.05,
      roughness: 0.68,
    }),
    stonePlinth: new THREE.MeshStandardMaterial({
      name: 'StonePlinth',
      color: 0xcbd5e1,
      metalness: 0.05,
      roughness: 0.72,
    }),
    glassCyan: new THREE.MeshStandardMaterial({
      name: 'ArchitecturalGlass',
      color: 0x38bdf8,
      metalness: 0.55,
      roughness: 0.12,
      emissive: 0x0369a1,
      emissiveIntensity: 0.28,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      name: 'WarmWindowGlow',
      color: 0xfef08a,
      metalness: 0.1,
      roughness: 0.25,
      emissive: 0xfacc15,
      emissiveIntensity: 0.75,
    }),
    gemBlue: new THREE.MeshStandardMaterial({
      name: 'GemCrystal',
      color: 0x38bdf8,
      metalness: 0.2,
      roughness: 0.06,
      emissive: 0x0284c7,
      emissiveIntensity: 0.18,
    }),
    rubber: new THREE.MeshStandardMaterial({
      name: 'MatteRubber',
      color: 0x1e293b,
      metalness: 0.05,
      roughness: 0.85,
    }),
  };
}

/**
 * Adds a part to a parent group cleanly, enabling shadow flags on meshes.
 */
export function addMesh(parent, geometry, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Creates a rounded / beveled extruded 3D prism centered horizontally on X/Z.
 */
export function makeExtrudedShape(shape, { depth = 0.2, bevelThickness = 0.02, bevelSize = 0.02, bevelSegments = 3, curveSegments = 20 } = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a spoked wheel centered at local origin along Z axis.
 */
export function makeSpokedWheelGroup({
  radius = 0.22,
  tireTube = 0.055,
  spokes = 6,
  tireMat,
  rimMat,
  hubMat,
}) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.TorusGeometry(radius - tireTube * 0.5, tireTube, 14, 28), tireMat);
  addMesh(grp, new THREE.TorusGeometry(radius - tireTube * 1.1, tireTube * 0.42, 10, 24), rimMat);
  addMesh(
    grp,
    new THREE.CylinderGeometry(tireTube * 1.1, tireTube * 1.1, tireTube * 2.1, 16),
    hubMat ?? rimMat,
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
  );
  const spokeLen = Math.max(0.05, (radius - tireTube * 1.1) * 1.85);
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI;
    addMesh(
      grp,
      new THREE.CylinderGeometry(tireTube * 0.24, tireTube * 0.24, spokeLen, 8),
      rimMat,
      [0, 0, 0],
      [0, 0, angle],
    );
  }
  return grp;
}

/**
 * Normalizes a Three.js Group so it sits squarely at origin y=0,
 * centered in X/Z, scaled uniformly to targetMaxDim (default 1.0m).
 */
export function normalizeAndGround(root, targetMaxDim = 1.0) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const scale = targetMaxDim / maxDim;

  const wrapper = new THREE.Group();
  wrapper.name = root.name || 'ModelRoot';
  root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  root.scale.setScalar(scale);
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

function countTriangles(object) {
  let tris = 0;
  let meshes = 0;
  const materials = new Set();
  object.traverse((node) => {
    if (node.isMesh && node.geometry) {
      meshes += 1;
      const g = node.geometry;
      if (g.index) {
        tris += g.index.count / 3;
      } else if (g.attributes.position) {
        tris += g.attributes.position.count / 3;
      }
      if (Array.isArray(node.material)) {
        node.material.forEach((m) => materials.add(m.name || 'Unnamed'));
      } else if (node.material) {
        materials.add(node.material.name || 'Unnamed');
      }
    }
  });
  return { meshes, tris: Math.round(tris), materials: [...materials] };
}

/**
 * Merges child meshes sharing the same PBR material into single indexed draw calls.
 * Cuts WebGL draw calls by 10-70x per model without altering silhouette or materials.
 */
function optimizeByMaterialMerge(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();

  root.traverse((node) => {
    if (!node.isMesh || !node.geometry || !node.material) return;
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!mat) return;

    let g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    g.applyMatrix4(node.matrixWorld);

    // Strip non-uniform attributes like UV/tangent (our PBR solids use per-material parameters)
    for (const attrName of Object.keys(g.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal') {
        g.deleteAttribute(attrName);
      }
    }
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }

    const key = mat.uuid;
    const entry = buckets.get(key);
    if (entry) {
      entry.geoms.push(g);
    } else {
      buckets.set(key, { material: mat, geoms: [g] });
    }
  });

  const optimized = new THREE.Group();
  optimized.name = root.name || 'ModelRoot';
  for (const { material, geoms } of buckets.values()) {
    const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false);
    if (!merged) continue;
    const indexed = mergeVertices(merged, 1e-5);
    const mesh = new THREE.Mesh(indexed, material);
    mesh.name = material.name || 'Part';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    optimized.add(mesh);
  }
  return optimized;
}

/**
 * Exports a normalized Group to binary .glb and runs an automated GLTFLoader QA check.
 */
export async function exportAndVerifyGlb(rawRoot, fileName, targetMaxDim = 1.0) {
  await fs.mkdir(MODELS_OUT_DIR, { recursive: true });
  const normalized = normalizeAndGround(rawRoot, targetMaxDim);
  normalized.name = fileName.replace(/\.glb$/i, '');
  const optimized = optimizeByMaterialMerge(normalized);

  const exporter = new GLTFExporter();
  const glbBuffer = await exporter.parseAsync(optimized, { binary: true });
  const outPath = path.join(MODELS_OUT_DIR, fileName);
  const bytes = Buffer.from(glbBuffer);
  await fs.writeFile(outPath, bytes);

  // Roundtrip QA verification using GLTFLoader
  const loader = new GLTFLoader();
  const parsed = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const box = new THREE.Box3().setFromObject(parsed.scene);
  const size = box.getSize(new THREE.Vector3());
  const stats = countTriangles(parsed.scene);

  const valid =
    bytes.byteLength > 1000 &&
    stats.meshes >= 1 &&
    stats.tris >= 12 &&
    Math.abs(box.min.y) < 0.02 &&
    Math.max(size.x, size.y, size.z) >= targetMaxDim * 0.9 &&
    Math.max(size.x, size.y, size.z) <= targetMaxDim * 1.05;

  const summary = {
    file: fileName,
    bytes: bytes.byteLength,
    meshes: stats.meshes,
    tris: stats.tris,
    materials: stats.materials,
    minY: Number(box.min.y.toFixed(4)),
    size: size.toArray().map((n) => Number(n.toFixed(3))),
    pass: valid,
  };

  if (!valid) {
    throw new Error(`GLB QA failed for ${fileName}: ${JSON.stringify(summary)}`);
  }
  return summary;
}
