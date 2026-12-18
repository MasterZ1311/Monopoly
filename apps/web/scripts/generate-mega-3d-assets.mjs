/**
 * Generates game-ready PBR .glb 3D assets using Three.js geometry builders & GLTFExporter
 * (grounded at y=0, normalized ~1m bounds, shared material names incl. AccentEnamel).
 *
 * Run: node apps/web/scripts/generate-mega-3d-assets.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'assets', 'models');
mkdirSync(OUT_DIR, { recursive: true });

// Node.js polyfill for FileReader used internally by Three.js GLTFExporter binary mode
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    onloadend = null;
    onerror = null;
    result = null;
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
  };
}

function createMaterials() {
  return {
    silver: new THREE.MeshStandardMaterial({
      name: 'MetalSilver',
      color: 0xe2e8f0,
      metalness: 0.86,
      roughness: 0.22,
    }),
    gold: new THREE.MeshStandardMaterial({
      name: 'MetalGold',
      color: 0xf59e0b,
      metalness: 0.88,
      roughness: 0.24,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      name: 'MetalDarkSteel',
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.36,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      name: 'MetalBrushedSteel',
      color: 0x64748b,
      metalness: 0.78,
      roughness: 0.32,
    }),
    stonePlinth: new THREE.MeshStandardMaterial({
      name: 'StonePlinth',
      color: 0xe7dcc8,
      metalness: 0.06,
      roughness: 0.82,
    }),
    sandstone: new THREE.MeshStandardMaterial({
      name: 'SandstoneWarm',
      color: 0xd9a066,
      metalness: 0.05,
      roughness: 0.78,
    }),
    glass: new THREE.MeshStandardMaterial({
      name: 'ArchitecturalGlass',
      color: 0x38bdf8,
      metalness: 0.25,
      roughness: 0.14,
      transparent: true,
      opacity: 0.82,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      name: 'WarmWindowGlow',
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
    cyanGlow: new THREE.MeshStandardMaterial({
      name: 'CyanSignalGlow',
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
    cardstock: new THREE.MeshStandardMaterial({
      name: 'CardstockIvory',
      color: 0xf8fafc,
      metalness: 0.04,
      roughness: 0.62,
    }),
    enamel: new THREE.MeshStandardMaterial({
      name: 'AccentEnamel',
      color: 0x10b981,
      metalness: 0.48,
      roughness: 0.28,
    }),
  };
}

/**
 * Grounds object bottom cleanly at y = 0 and scales max horizontal span or height <= 1.0m.
 */
function normalizeAsset(group, targetMaxExtent = 1.0) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const s = targetMaxExtent / maxDim;

  const wrapper = new THREE.Group();
  wrapper.name = group.name || 'RootAsset';
  group.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  group.scale.setScalar(s);
  wrapper.add(group);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

async function exportGlb(filename, object3d) {
  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      object3d,
      (res) => resolve(res),
      (err) => reject(err),
      { binary: true },
    );
  });
  const outPath = join(OUT_DIR, filename);
  writeFileSync(outPath, Buffer.from(glbBuffer));
  const box = new THREE.Box3().setFromObject(object3d);
  const size = new THREE.Vector3();
  box.getSize(size);
  console.log(
    `Exported ${filename.padEnd(22)} (${String(Buffer.byteLength(glbBuffer)).padStart(6)} B) dims=[${size.x.toFixed(2)}, ${size.y.toFixed(2)}, ${size.z.toFixed(2)}] minY=${box.min.y.toFixed(3)}`,
  );
}

function buildIndiaMonument(m) {
  const root = new THREE.Group();
  root.name = 'IndiaMonument';

  // Two-tier octagonal granite & sandstone stepped plinth
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.1, 8), m.darkSteel);
  base1.position.y = 0.05;
  root.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 8), m.stonePlinth);
  base2.position.y = 0.14;
  root.add(base2);

  const trimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.02, 8), m.gold);
  trimRing.position.y = 0.105;
  root.add(trimRing);

  // Twin Triumph Arch Pillars (Sandstone + Gold Capitals)
  for (const dir of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.24), m.sandstone);
    pillar.position.set(dir * 0.22, 0.44, 0);
    root.add(pillar);

    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.27), m.stonePlinth);
    pilaster.position.set(dir * 0.22, 0.215, 0);
    root.add(pilaster);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.06, 0.27), m.gold);
    cap.position.set(dir * 0.22, 0.68, 0);
    root.add(cap);
  }

  // Barrel Arch Span connecting pillars
  const archGeo = new THREE.TorusGeometry(0.16, 0.065, 10, 20, Math.PI);
  const arch = new THREE.Mesh(archGeo, m.sandstone);
  arch.position.set(0, 0.54, 0);
  root.add(arch);

  // Crown Entablature & Stepped Cornice
  const entablature = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.3), m.sandstone);
  entablature.position.y = 0.76;
  root.add(entablature);

  const goldFrieze = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.035, 0.32), m.gold);
  goldFrieze.position.y = 0.83;
  root.add(goldFrieze);

  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.24), m.stonePlinth);
  crown.position.y = 0.89;
  root.add(crown);

  // Lotus Chhatri Finial Cupola & Amar Jawan Eternal Flame
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    m.gold,
  );
  dome.position.y = 0.935;
  root.add(dome);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 10), m.gold);
  spire.position.y = 1.07;
  root.add(spire);

  // Flame Memorial Altar beneath the Arch
  const altar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.11), m.darkSteel);
  altar.position.set(0, 0.22, 0);
  root.add(altar);

  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), m.warmGlow);
  flame.scale.set(0.8, 1.4, 0.8);
  flame.position.set(0, 0.31, 0);
  root.add(flame);

  return normalizeAsset(root, 1.05);
}

function buildTransitViaduct(m) {
  const root = new THREE.Group();
  root.name = 'TransitViaduct';

  // Bridge Span runs along X axis from -0.5 to +0.5
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.28), m.darkSteel);
  deck.position.y = 0.15;
  root.add(deck);

  // Twin Glowing Signal Side Rails
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.03), m.gold);
    beam.position.set(0, 0.185, side * 0.13);
    root.add(beam);

    const railStrip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.018, 0.018), m.cyanGlow);
    railStrip.position.set(0, 0.195, side * 0.085);
    root.add(railStrip);

    // Parabolic Steel Truss Arch over deck
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.44, 0.18, side * 0.125),
      new THREE.Vector3(-0.22, 0.34, side * 0.125),
      new THREE.Vector3(0, 0.4, side * 0.125),
      new THREE.Vector3(0.22, 0.34, side * 0.125),
      new THREE.Vector3(0.44, 0.18, side * 0.125),
    ]);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.02, 8, false), m.silver);
    root.add(archMesh);
  }

  // Overhead Cross Braces & Vertical Hangers
  for (const xPos of [-0.22, 0, 0.22]) {
    const yArch = xPos === 0 ? 0.39 : 0.33;
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8), m.gold);
    crossBar.rotation.x = Math.PI / 2;
    crossBar.position.set(xPos, yArch, 0);
    root.add(crossBar);

    for (const side of [-1, 1]) {
      const hangerH = yArch - 0.18;
      const hanger = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, hangerH, 6),
        m.brushedSteel,
      );
      hanger.position.set(xPos, 0.18 + hangerH / 2, side * 0.125);
      root.add(hanger);
    }
  }

  // End Stone Pier Abutments grounded to y=0
  for (const endX of [-0.46, 0.46]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.32), m.stonePlinth);
    pier.position.set(endX, 0.09, 0);
    root.add(pier);
  }

  return normalizeAsset(root, 1.0);
}

function buildTunnelArch(m) {
  const root = new THREE.Group();
  root.name = 'TunnelArch';

  // Stone mountain portal wing walls & arched bore
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.56), m.darkSteel);
  basePlate.position.y = 0.025;
  root.add(basePlate);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.48, 0.44), m.stonePlinth);
    wall.position.set(side * 0.31, 0.27, 0);
    root.add(wall);

    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.5), m.sandstone);
    buttress.position.set(side * 0.38, 0.23, 0);
    root.add(buttress);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), m.warmGlow);
    lantern.position.set(side * 0.23, 0.34, 0.24);
    root.add(lantern);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.46), m.stonePlinth);
  lintel.position.y = 0.55;
  root.add(lintel);

  const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.48), m.gold);
  goldBand.position.y = 0.64;
  root.add(goldBand);

  const vaultRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 0.46, 18, 1, false, 0, Math.PI),
    m.sandstone,
  );
  vaultRing.rotation.z = Math.PI / 2;
  vaultRing.rotation.y = Math.PI / 2;
  vaultRing.position.set(0, 0.34, 0);
  root.add(vaultRing);

  const bore = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.38), m.darkSteel);
  bore.position.y = 0.22;
  root.add(bore);

  return normalizeAsset(root, 0.95);
}

function buildMetroCanopy(m) {
  const root = new THREE.Group();
  root.name = 'MetroCanopy';

  const platform = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.64), m.stonePlinth);
  platform.position.y = 0.035;
  root.add(platform);

  const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.66), m.gold);
  edgeStrip.position.y = 0.075;
  root.add(edgeStrip);

  for (const xPos of [-0.34, 0, 0.34]) {
    for (const zPos of [-0.22, 0.22]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.38, 10), m.darkSteel);
      col.position.set(xPos, 0.27, zPos);
      root.add(col);
    }
    const archRib = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.02, 8, 18, Math.PI),
      m.gold,
    );
    archRib.rotation.y = Math.PI / 2;
    archRib.position.set(xPos, 0.43, 0);
    root.add(archRib);
  }

  // Curved cantilevered cyan glass barrel roof
  const glassCanopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.88, 18, 1, false, 0, Math.PI),
    m.glass,
  );
  glassCanopy.rotation.z = Math.PI / 2;
  glassCanopy.position.set(0, 0.45, 0);
  root.add(glassCanopy);

  const signalBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.06), m.cyanGlow);
  signalBar.position.set(0, 0.74, 0);
  root.add(signalBar);

  return normalizeAsset(root, 0.92);
}

function buildCardStackDeck(m) {
  const root = new THREE.Group();
  root.name = 'CardStackDeck';

  // Brass cradle tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 1.02), m.darkSteel);
  tray.position.y = 0.02;
  root.add(tray);

  const trayRim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.025, 1.06), m.gold);
  trayRim.position.y = 0.045;
  root.add(trayRim);

  // Stacked beveled card deck layers with slight fanned jitter for realism
  for (let i = 0; i < 5; i++) {
    const layer = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.92), m.cardstock);
    layer.position.y = 0.072 + i * 0.036;
    layer.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.025;
    root.add(layer);
  }

  // Top coloured face frame + central emblem
  const topCard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.015, 0.86), m.enamel);
  topCard.position.y = 0.245;
  topCard.rotation.y = 0.02;
  root.add(topCard);

  const diamondEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m.gold);
  diamondEmblem.scale.set(1, 0.25, 1.3);
  diamondEmblem.position.set(0, 0.26, 0);
  root.add(diamondEmblem);

  return normalizeAsset(root, 0.92);
}

function buildTokenAnchor(m) {
  const root = new THREE.Group();
  root.name = 'TokenAnchor';

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 20), m.darkSteel);
  foot.position.y = 0.03;
  root.add(foot);

  const flukeArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.055, 12, 24, Math.PI),
    m.enamel,
  );
  flukeArc.rotation.z = Math.PI;
  flukeArc.position.y = 0.34;
  root.add(flukeArc);

  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.66, 16), m.silver);
  shank.position.y = 0.42;
  root.add(shank);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.075), m.silver);
  stock.position.y = 0.62;
  root.add(stock);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.028, 10, 20), m.gold);
  ring.position.y = 0.82;
  root.add(ring);

  return normalizeAsset(root, 0.9);
}

function buildTokenPlane(m) {
  const root = new THREE.Group();
  root.name = 'TokenPlane';

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.06, 20), m.darkSteel);
  pedestal.position.y = 0.03;
  root.add(pedestal);

  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.24, 12), m.gold);
  strut.position.y = 0.17;
  root.add(strut);

  // Fuselage aligned along X with slight upward climb pitch
  const plane = new THREE.Group();
  plane.position.y = 0.34;
  plane.rotation.z = 0.14;

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.78, 16), m.silver);
  fuselage.rotation.z = Math.PI / 2;
  plane.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.18, 16), m.enamel);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 0.46;
  plane.add(nose);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.82), m.enamel);
  wings.position.x = 0.06;
  plane.add(wings);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.03), m.enamel);
  tailFin.position.set(-0.3, 0.12, 0);
  plane.add(tailFin);

  const stabilizer = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.34), m.silver);
  stabilizer.position.set(-0.32, 0.02, 0);
  plane.add(stabilizer);

  root.add(plane);
  return normalizeAsset(root, 0.92);
}

function buildTokenTrophy(m) {
  const root = new THREE.Group();
  root.name = 'TokenTrophy';

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 16), m.darkSteel);
  plinth.position.y = 0.06;
  root.add(plinth);

  const pts = [
    new THREE.Vector2(0.0, 0.12),
    new THREE.Vector2(0.16, 0.13),
    new THREE.Vector2(0.06, 0.24),
    new THREE.Vector2(0.07, 0.38),
    new THREE.Vector2(0.28, 0.62),
    new THREE.Vector2(0.32, 0.84),
    new THREE.Vector2(0.27, 0.84),
    new THREE.Vector2(0.21, 0.56),
    new THREE.Vector2(0.0, 0.52),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), m.enamel);
  root.add(cup);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.025, 10, 24), m.gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.84;
  root.add(rim);

  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.025, 10, 18, Math.PI * 1.15),
      m.silver,
    );
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    handle.position.set(side * 0.26, 0.66, 0);
    root.add(handle);
  }

  return normalizeAsset(root, 0.9);
}

function buildTokenKey(m) {
  const root = new THREE.Group();
  root.name = 'TokenKey';

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 18), m.darkSteel);
  plinth.position.y = 0.03;
  root.add(plinth);

  const key = new THREE.Group();
  key.position.y = 0.42;
  key.rotation.z = 0.32;

  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.042, 12, 24), m.enamel);
  bow.position.x = -0.26;
  key.add(bow);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 14), m.gold);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = -0.06;
  key.add(collar);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.54, 14), m.silver);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.22;
  key.add(shaft);

  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.045), m.enamel);
  tip.position.set(0.38, -0.09, 0);
  key.add(tip);

  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.045), m.gold);
  notch.position.set(0.24, -0.07, 0);
  key.add(notch);

  root.add(key);
  return normalizeAsset(root, 0.9);
}

async function main() {
  const m = createMaterials();
  await exportGlb('india-monument.glb', buildIndiaMonument(m));
  await exportGlb('transit-viaduct.glb', buildTransitViaduct(m));
  await exportGlb('tunnel-arch.glb', buildTunnelArch(m));
  await exportGlb('metro-canopy.glb', buildMetroCanopy(m));
  await exportGlb('card-stack-deck.glb', buildCardStackDeck(m));
  await exportGlb('token-anchor.glb', buildTokenAnchor(m));
  await exportGlb('token-plane.glb', buildTokenPlane(m));
  await exportGlb('token-trophy.glb', buildTokenTrophy(m));
  await exportGlb('token-key.glb', buildTokenKey(m));
  console.log('Done! Generated 9 PBR .glb assets.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
