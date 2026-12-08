import * as THREE from 'three';
import {
  addMesh,
  createPbrPalette,
  exportAndVerifyGlb,
  makeExtrudedShape,
  makeSpokedWheelGroup,
} from './glbToolkit.mjs';

/**
 * Helper: builds a smoothly tapered, watertight tube along a 3D curve.
 */
function makeTaperedTube(
  curve,
  {
    tubularSegments = 32,
    radialSegments = 12,
    radiusAt = (t) => 0.04 * (1 - 0.5 * t),
    capStart = true,
    capEnd = true,
  } = {},
) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const indices = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.002, radiusAt(t));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capStart) {
    const p0 = curve.getPointAt(0);
    const centerIdx = positions.length / 3;
    positions.push(p0.x, p0.y, p0.z);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, j + 1, j);
    }
  }

  if (capEnd) {
    const p1 = curve.getPointAt(1);
    const centerIdx = positions.length / 3;
    positions.push(p1.x, p1.y, p1.z);
    const base = tubularSegments * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, base + j, base + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: builds a watertight, tapered, beveled wheelbarrow bucket hopper.
 */
function makeWheelbarrowHopperGeometry(segments = 36) {
  const rimCurvePoints = [];
  const zOffset = 0.04;

  function samplePerimeter(theta, scaleX, scaleZ, yBase, frontTilt = 1.0) {
    // Superellipse-like rounded trapezoid: wider at rear (-Z), tapered nose at front (+Z)
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    // Smooth taper factor: narrower toward +Z (c > 0), wider toward -Z (c < 0)
    const taper = 1.0 - 0.28 * c;
    const rawX = Math.sign(s) * Math.pow(Math.abs(s), 0.78) * 0.245 * taper * scaleX;
    const rawZ = Math.sign(c) * Math.pow(Math.abs(c), 0.82) * 0.34 * scaleZ + zOffset;
    // Slight front nose lift for classic wheelbarrow silhouette
    const y = yBase + frontTilt * Math.max(0, c) * 0.032;
    return [rawX, y, rawZ];
  }

  // 7 cross-section rings forming a thick-walled open basin:
  // 0: outer top rim -> 1: outer lip flare -> 2: outer belly -> 3: outer bottom ->
  // 4: inner bottom -> 5: inner belly -> 6: inner top rim -> back to 0
  const ringSpecs = [
    { sx: 1.0, sz: 1.0, y: 0.43, tilt: 1.0 },
    { sx: 1.025, sz: 1.02, y: 0.405, tilt: 0.9 },
    { sx: 0.83, sz: 0.85, y: 0.285, tilt: 0.45 },
    { sx: 0.62, sz: 0.66, y: 0.19, tilt: 0.0 },
    { sx: 0.58, sz: 0.61, y: 0.215, tilt: 0.0 },
    { sx: 0.77, sz: 0.79, y: 0.30, tilt: 0.45 },
    { sx: 0.94, sz: 0.94, y: 0.422, tilt: 0.95 },
  ];

  const positions = [];
  const indices = [];

  for (const spec of ringSpecs) {
    for (let j = 0; j <= segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const [x, y, z] = samplePerimeter(theta, spec.sx, spec.sz, spec.y, spec.tilt);
      positions.push(x, y, z);
      if (spec === ringSpecs[0] && j < segments) {
        rimCurvePoints.push(new THREE.Vector3(x * 1.015, y + 0.004, z * 1.01));
      }
    }
  }

  const stride = segments + 1;
  const ringCount = ringSpecs.length;
  for (let r = 0; r < ringCount; r++) {
    const rNext = (r + 1) % ringCount;
    for (let j = 0; j < segments; j++) {
      const a = r * stride + j;
      const b = rNext * stride + j;
      const c = rNext * stride + (j + 1);
      const d = r * stride + (j + 1);
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  // Outer bottom floor cap (ring 3, facing -Y)
  const outerBotCenterIdx = positions.length / 3;
  positions.push(0, ringSpecs[3].y, zOffset);
  for (let j = 0; j < segments; j++) {
    const a = 3 * stride + j;
    const b = 3 * stride + (j + 1);
    indices.push(outerBotCenterIdx, b, a);
  }

  // Inner bottom floor cap (ring 4, facing +Y)
  const innerBotCenterIdx = positions.length / 3;
  positions.push(0, ringSpecs[4].y, zOffset);
  for (let j = 0; j < segments; j++) {
    const a = 4 * stride + j;
    const b = 4 * stride + (j + 1);
    indices.push(innerBotCenterIdx, a, b);
  }

  const hopperGeo = new THREE.BufferGeometry();
  hopperGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hopperGeo.setIndex(indices);
  hopperGeo.computeVertexNormals();

  const rimCurve = new THREE.CatmullRomCurve3(rimCurvePoints, true, 'catmullrom', 0.35);
  return { hopperGeo, rimCurve };
}

/**
 * 1. token-wheelbarrow.glb
 */
function buildWheelbarrow(palette) {
  const root = new THREE.Group();
  root.name = 'TokenWheelbarrow';

  // Tapered beveled bucket hopper + silver rolled rim trim
  const { hopperGeo, rimCurve } = makeWheelbarrowHopperGeometry(36);
  addMesh(root, hopperGeo, palette.enamelAccent);
  addMesh(root, new THREE.TubeGeometry(rimCurve, 72, 0.015, 12, true), palette.silver);

  // Under-hopper structural mounting straps
  for (const zPos of [-0.08, 0.14]) {
    const strapShape = new THREE.Shape();
    strapShape.moveTo(-0.15, 0);
    strapShape.lineTo(0.15, 0);
    strapShape.lineTo(0.14, 0.025);
    strapShape.lineTo(-0.14, 0.025);
    strapShape.closePath();
    addMesh(
      root,
      makeExtrudedShape(strapShape, { depth: 0.032, bevelThickness: 0.005, bevelSize: 0.005 }),
      palette.darkSteel,
      [0, 0.182, zPos],
    );
  }

  // Front spoked wheel (+Z forward), resting squarely at y=0
  const wheelRadius = 0.145;
  const tireTube = 0.028;
  const wheelOuterRadius = wheelRadius + tireTube * 0.5;
  const wheelCenterZ = 0.36;
  const wheelGrp = makeSpokedWheelGroup({
    radius: wheelRadius,
    tireTube,
    spokes: 8,
    tireMat: palette.rubber,
    rimMat: palette.silver,
    hubMat: palette.gold,
  });
  wheelGrp.position.set(0, wheelOuterRadius, wheelCenterZ);
  wheelGrp.rotation.y = Math.PI / 2;
  root.add(wheelGrp);

  // Axle shaft + gold hub nuts
  addMesh(
    root,
    new THREE.CylinderGeometry(0.016, 0.016, 0.14, 14),
    palette.silver,
    [0, wheelOuterRadius, wheelCenterZ],
    [0, 0, Math.PI / 2],
  );
  for (const side of [-1, 1]) {
    addMesh(
      root,
      new THREE.CylinderGeometry(0.022, 0.022, 0.018, 6),
      palette.gold,
      [side * 0.072, wheelOuterRadius, wheelCenterZ],
      [0, 0, Math.PI / 2],
    );
  }

  // Dual curved tubular handles + front fork + ergonomic grips
  for (const side of [-1, 1]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.058, wheelOuterRadius, wheelCenterZ),
      new THREE.Vector3(side * 0.095, 0.175, 0.24),
      new THREE.Vector3(side * 0.125, 0.185, 0.0),
      new THREE.Vector3(side * 0.145, 0.26, -0.22),
      new THREE.Vector3(side * 0.175, 0.37, -0.45),
    ]);
    addMesh(root, new THREE.TubeGeometry(railCurve, 36, 0.017, 12, false), palette.silver);

    // Front nose support strut from fork up to front bucket lip
    const noseStrutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.078, 0.165, 0.30),
      new THREE.Vector3(side * 0.09, 0.28, 0.33),
      new THREE.Vector3(side * 0.095, 0.38, 0.28),
    ]);
    addMesh(root, new THREE.TubeGeometry(noseStrutCurve, 16, 0.012, 10, false), palette.darkSteel);

    // Contoured lathe rubber grip at rear handle end
    const gripProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.024, 0.0),
      new THREE.Vector2(0.026, 0.015),
      new THREE.Vector2(0.021, 0.025),
      new THREE.Vector2(0.024, 0.055),
      new THREE.Vector2(0.023, 0.09),
      new THREE.Vector2(0.026, 0.115),
      new THREE.Vector2(0.019, 0.125),
      new THREE.Vector2(0.0, 0.125),
    ];
    const gripGeo = new THREE.LatheGeometry(gripProfile, 18);
    // Align grip along rear segment direction
    const pEnd = railCurve.getPointAt(1.0);
    const pBefore = railCurve.getPointAt(0.84);
    const dir = new THREE.Vector3().subVectors(pEnd, pBefore).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const gripMesh = addMesh(
      root,
      gripGeo,
      palette.rubber,
      [pBefore.x, pBefore.y, pBefore.z],
    );
    gripMesh.quaternion.copy(quat);

    // Gold ferrule collar at base of grip
    const collarMesh = addMesh(
      root,
      new THREE.CylinderGeometry(0.022, 0.022, 0.016, 16),
      palette.gold,
      [pBefore.x, pBefore.y, pBefore.z],
    );
    collarMesh.quaternion.copy(quat);

    // Dual A-frame rear support legs resting cleanly at y=0
    const rearLegCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.135, 0.23, -0.14),
      new THREE.Vector3(side * 0.15, 0.11, -0.165),
      new THREE.Vector3(side * 0.155, 0.014, -0.155),
      new THREE.Vector3(side * 0.145, 0.014, -0.07),
      new THREE.Vector3(side * 0.13, 0.10, -0.02),
      new THREE.Vector3(side * 0.12, 0.19, 0.04),
    ]);
    addMesh(root, new THREE.TubeGeometry(rearLegCurve, 28, 0.014, 10, false), palette.darkSteel);

    // Flat leg foot pad grounded at y=0
    addMesh(
      root,
      new THREE.CylinderGeometry(0.022, 0.026, 0.016, 14),
      palette.rubber,
      [side * 0.152, 0.008, -0.125],
    );
  }

  // Rear leg cross-brace rod
  addMesh(
    root,
    new THREE.CylinderGeometry(0.011, 0.011, 0.295, 12),
    palette.silver,
    [0, 0.115, -0.16],
    [0, 0, Math.PI / 2],
  );

  // Front wheel guard bumper loop
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.06, wheelOuterRadius, wheelCenterZ),
    new THREE.Vector3(-0.06, 0.185, wheelCenterZ + 0.13),
    new THREE.Vector3(0.0, 0.195, wheelCenterZ + 0.16),
    new THREE.Vector3(0.06, 0.185, wheelCenterZ + 0.13),
    new THREE.Vector3(0.06, wheelOuterRadius, wheelCenterZ),
  ]);
  addMesh(root, new THREE.TubeGeometry(guardCurve, 24, 0.012, 10, false), palette.silver);

  return root;
}

/**
 * 2. token-cat.glb
 */
function buildCat(palette) {
  const root = new THREE.Group();
  root.name = 'TokenCat';

  // Seated feline body via smooth LatheGeometry
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.185, 0.0),
    new THREE.Vector2(0.215, 0.045),
    new THREE.Vector2(0.225, 0.12),
    new THREE.Vector2(0.205, 0.22),
    new THREE.Vector2(0.165, 0.34),
    new THREE.Vector2(0.135, 0.45),
    new THREE.Vector2(0.112, 0.53),
    new THREE.Vector2(0.105, 0.58),
    new THREE.Vector2(0.0, 0.59),
  ];
  addMesh(root, new THREE.LatheGeometry(torsoProfile, 32), palette.silver, [0, 0, -0.02], [0, 0, 0], [0.92, 1.0, 1.1]);

  // Rounded chest puff
  addMesh(root, new THREE.SphereGeometry(0.125, 24, 18), palette.silver, [0, 0.37, 0.08], [0.22, 0, 0], [0.95, 1.18, 0.85]);

  // Sculpted seated haunches & tucked rear paws grounded at y=0
  for (const side of [-1, 1]) {
    addMesh(
      root,
      new THREE.SphereGeometry(0.125, 22, 16),
      palette.silver,
      [side * 0.135, 0.145, -0.04],
      [0.2, side * 0.18, 0],
      [0.72, 1.05, 1.15],
    );
    // Rear paw grounded at y=0
    addMesh(
      root,
      new THREE.SphereGeometry(0.058, 16, 12),
      palette.silver,
      [side * 0.145, 0.042, 0.09],
      [0, side * 0.12, 0],
      [0.85, 0.72, 1.35],
    );

    // Front leg + sculpted front paw grounded at y=0
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.085, 0.34, 0.11),
      new THREE.Vector3(side * 0.075, 0.18, 0.155),
      new THREE.Vector3(side * 0.072, 0.048, 0.168),
    ]);
    addMesh(
      root,
      makeTaperedTube(legCurve, 18, {
        radialSegments: 14,
        radiusAt: (t) => 0.056 - 0.012 * t,
      }),
      palette.silver,
    );
    addMesh(
      root,
      new THREE.SphereGeometry(0.054, 16, 12),
      palette.silver,
      [side * 0.072, 0.04, 0.195],
      [0, 0, 0],
      [0.9, 0.74, 1.25],
    );
  }

  // Enameled collar (palette.enamelAccent) + gold jingle bell
  const collarGrp = new THREE.Group();
  collarGrp.position.set(0, 0.515, 0.025);
  collarGrp.rotation.x = 0.24;
  root.add(collarGrp);

  addMesh(collarGrp, new THREE.TorusGeometry(0.118, 0.024, 14, 32), palette.enamelAccent, [0, 0, 0], [Math.PI / 2, 0, 0]);
  // Gold clasp ring + jingle bell at front of collar
  addMesh(collarGrp, new THREE.TorusGeometry(0.02, 0.006, 10, 18), palette.gold, [0, -0.02, 0.132]);
  addMesh(collarGrp, new THREE.SphereGeometry(0.038, 18, 14), palette.gold, [0, -0.06, 0.145]);
  addMesh(collarGrp, new THREE.TorusGeometry(0.036, 0.006, 8, 20), palette.darkSteel, [0, -0.06, 0.145], [Math.PI / 2, 0, 0]);

  // Sculpted head group
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.695, 0.045);
  headGrp.rotation.x = 0.06;
  root.add(headGrp);

  // Cranium
  addMesh(headGrp, new THREE.SphereGeometry(0.155, 28, 22), palette.silver, [0, 0, 0], [0, 0, 0], [1.06, 0.94, 0.98]);

  // Cheek tufts & whisker muzzle pads
  for (const side of [-1, 1]) {
    addMesh(headGrp, new THREE.SphereGeometry(0.068, 16, 12), palette.silver, [side * 0.092, -0.035, 0.06], [0, 0, 0], [1.1, 0.85, 0.9]);
    addMesh(headGrp, new THREE.SphereGeometry(0.052, 16, 12), palette.silver, [side * 0.044, -0.035, 0.135], [0, 0, 0], [1.05, 0.86, 1.0]);
    // Almond eyes
    addMesh(
      headGrp,
      new THREE.SphereGeometry(0.025, 14, 12),
      palette.gemBlue,
      [side * 0.062, 0.025, 0.128],
      [0.15, side * 0.25, side * -0.25],
      [1.15, 0.72, 0.55],
    );
    addMesh(
      headGrp,
      new THREE.SphereGeometry(0.013, 10, 10),
      palette.darkSteel,
      [side * 0.064, 0.026, 0.142],
      [0, 0, 0],
      [0.55, 1.15, 0.45],
    );
  }

  // Chin + sculpted muzzle nose
  addMesh(headGrp, new THREE.SphereGeometry(0.044, 14, 12), palette.silver, [0, -0.068, 0.125], [0, 0, 0], [1.0, 0.78, 0.95]);
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.028, 0.014);
  noseShape.quadraticCurveTo(0, 0.024, 0.028, 0.014);
  noseShape.quadraticCurveTo(0.02, -0.012, 0, -0.022);
  noseShape.quadraticCurveTo(-0.02, -0.012, -0.028, 0.014);
  addMesh(
    headGrp,
    makeExtrudedShape(noseShape, { depth: 0.022, bevelThickness: 0.008, bevelSize: 0.008 }),
    palette.gold,
    [0, -0.014, 0.168],
  );

  // Pointed triangular ears with inner recess
  const outerEarShape = new THREE.Shape();
  outerEarShape.moveTo(-0.056, -0.04);
  outerEarShape.quadraticCurveTo(-0.045, 0.04, -0.008, 0.095);
  outerEarShape.quadraticCurveTo(0, 0.105, 0.008, 0.095);
  outerEarShape.quadraticCurveTo(0.045, 0.04, 0.056, -0.04);
  outerEarShape.closePath();

  const innerEarShape = new THREE.Shape();
  innerEarShape.moveTo(-0.032, -0.025);
  innerEarShape.quadraticCurveTo(-0.022, 0.025, 0, 0.068);
  innerEarShape.quadraticCurveTo(0.022, 0.025, 0.032, -0.025);
  innerEarShape.closePath();

  const outerEarGeo = makeExtrudedShape(outerEarShape, { depth: 0.034, bevelThickness: 0.012, bevelSize: 0.01 });
  const innerEarGeo = makeExtrudedShape(innerEarShape, { depth: 0.014, bevelThickness: 0.004, bevelSize: 0.004 });

  for (const side of [-1, 1]) {
    const earGrp = new THREE.Group();
    earGrp.position.set(side * 0.096, 0.14, -0.005);
    earGrp.rotation.set(0.14, side * 0.2, side * -0.32);
    headGrp.add(earGrp);

    addMesh(earGrp, outerEarGeo, palette.silver);
    addMesh(earGrp, innerEarGeo, palette.darkSteel, [0, -0.006, 0.018]);
  }

  // Sweeping upright curved tail (TubeGeometry) wrapping from rear base upward
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.075, -0.18),
    new THREE.Vector3(0.13, 0.042, -0.26),
    new THREE.Vector3(0.24, 0.12, -0.24),
    new THREE.Vector3(0.26, 0.28, -0.17),
    new THREE.Vector3(0.22, 0.44, -0.11),
    new THREE.Vector3(0.175, 0.56, -0.08),
    new THREE.Vector3(0.205, 0.635, -0.055),
  ]);
  addMesh(
    root,
    makeTaperedTube(tailCurve, 40, {
      radialSegments: 14,
      radiusAt: (t) => 0.046 * (1 - 0.35 * t) + 0.006 * Math.sin(t * Math.PI),
    }),
    palette.silver,
  );
  addMesh(root, new THREE.SphereGeometry(0.03, 12, 12), palette.silver, [0.205, 0.635, -0.055]);

  return root;
}

/**
 * 3. token-rocket.glb
 */
function buildRocket(palette) {
  const root = new THREE.Group();
  root.name = 'TokenRocket';

  // Retro-futuristic ogive nose/fuselage via LatheGeometry (centered vertically above nozzle)
  const hullProfile = [
    new THREE.Vector2(0.0, 0.96),
    new THREE.Vector2(0.016, 0.945),
    new THREE.Vector2(0.052, 0.87),
    new THREE.Vector2(0.105, 0.77),
    new THREE.Vector2(0.155, 0.65),
    new THREE.Vector2(0.185, 0.52),
    new THREE.Vector2(0.192, 0.40),
    new THREE.Vector2(0.182, 0.28),
    new THREE.Vector2(0.152, 0.185),
    new THREE.Vector2(0.115, 0.13),
    new THREE.Vector2(0.0, 0.13),
  ];
  addMesh(root, new THREE.LatheGeometry(hullProfile, 40), palette.silver);

  // Nose spire cone & gold tip cap
  addMesh(root, new THREE.ConeGeometry(0.022, 0.09, 20), palette.gold, [0, 0.985, 0]);
  addMesh(root, new THREE.SphereGeometry(0.018, 14, 12), palette.gold, [0, 1.03, 0]);

  // Metallic collar rings around nose seam, mid hull, and aft section
  const rings = [
    { y: 0.77, r: 0.107, tube: 0.012, mat: palette.gold },
    { y: 0.56, r: 0.18, tube: 0.011, mat: palette.darkSteel },
    { y: 0.25, r: 0.175, tube: 0.013, mat: palette.gold },
    { y: 0.145, r: 0.128, tube: 0.012, mat: palette.silver },
  ];
  for (const ring of rings) {
    addMesh(root, new THREE.TorusGeometry(ring.r, ring.tube, 12, 36), ring.mat, [0, ring.y, 0], [Math.PI / 2, 0, 0]);
  }

  // Recessed porthole frame + glassCyan lens on front (+Z)
  const portholeGrp = new THREE.Group();
  portholeGrp.position.set(0, 0.46, 0.172);
  portholeGrp.rotation.x = -0.06;
  root.add(portholeGrp);

  // Outer brass bezel frame
  addMesh(portholeGrp, new THREE.TorusGeometry(0.072, 0.016, 14, 28), palette.gold);
  // Dark steel recessed barrel
  addMesh(portholeGrp, new THREE.CylinderGeometry(0.066, 0.066, 0.04, 24), palette.darkSteel, [0, 0, -0.005], [Math.PI / 2, 0, 0]);
  // Convex glowing blue glass lens
  addMesh(portholeGrp, new THREE.SphereGeometry(0.06, 22, 16), palette.glassCyan, [0, 0, 0.005], [0, 0, 0], [1, 1, 0.45]);
  // Perimeter rivets around porthole bezel
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addMesh(
      portholeGrp,
      new THREE.SphereGeometry(0.007, 8, 8),
      palette.silver,
      [Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.015],
    );
  }

  // 3 radial swept delta fins (ExtrudeGeometry) using palette.enamelAccent, grounded at y=0
  const finShape = new THREE.Shape();
  finShape.moveTo(0.11, 0.36);
  finShape.quadraticCurveTo(0.24, 0.28, 0.31, 0.14);
  finShape.lineTo(0.32, 0.025);
  finShape.lineTo(0.245, 0.025);
  finShape.quadraticCurveTo(0.20, 0.11, 0.105, 0.155);
  finShape.closePath();

  const finGeo = makeExtrudedShape(finShape, {
    depth: 0.026,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
  });
  // Compute bounding box so fin bottom rests flush at y = 0
  finGeo.computeBoundingBox();
  const finMinY = finGeo.boundingBox.min.y;
  const finCenterX = (finGeo.boundingBox.min.x + finGeo.boundingBox.max.x) * 0.5;

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const finAssembly = new THREE.Group();
    finAssembly.rotation.y = angle;
    root.add(finAssembly);

    // Fin body shifted so its inner root embeds into fuselage and bottom rests at y = 0.02
    addMesh(finAssembly, finGeo, palette.enamelAccent, [0.215, -finMinY + 0.022, 0]);
    // Structural dark steel root gusset
    addMesh(finAssembly, new THREE.BoxGeometry(0.055, 0.21, 0.044), palette.darkSteel, [0.155, 0.24, 0], [0, 0, -0.22]);
    // Fin-tip stabilizer pod grounded at y=0
    addMesh(finAssembly, new THREE.CylinderGeometry(0.016, 0.022, 0.14, 14), palette.silver, [0.32, 0.08, 0]);
    addMesh(finAssembly, new THREE.SphereGeometry(0.018, 12, 10), palette.gold, [0.32, 0.152, 0]);
    addMesh(finAssembly, new THREE.CylinderGeometry(0.025, 0.028, 0.016, 14), palette.rubber, [0.32, 0.008, 0]);
    void finCenterX;
  }

  // Flared thruster nozzle bell + warmGlow core
  const nozzleProfile = [
    new THREE.Vector2(0.082, 0.14),
    new THREE.Vector2(0.072, 0.11),
    new THREE.Vector2(0.095, 0.07),
    new THREE.Vector2(0.118, 0.038),
    new THREE.Vector2(0.104, 0.038),
    new THREE.Vector2(0.076, 0.08),
    new THREE.Vector2(0.0, 0.095),
  ];
  addMesh(root, new THREE.LatheGeometry(nozzleProfile, 32), palette.darkSteel);
  addMesh(root, new THREE.TorusGeometry(0.111, 0.009, 10, 32), palette.gold, [0, 0.042, 0], [Math.PI / 2, 0, 0]);

  // Glowing thruster core recessed inside bell
  addMesh(root, new THREE.CylinderGeometry(0.068, 0.042, 0.035, 24), palette.warmGlow, [0, 0.082, 0]);
  addMesh(root, new THREE.SphereGeometry(0.052, 18, 14), palette.warmGlow, [0, 0.068, 0], [0, 0, 0], [1, 0.5, 1]);

  return root;
}

/**
 * Helper: builds an exact 57-facet Round Brilliant Cut gemstone BufferGeometry.
 */
function makeBrilliantCutDiamondGeometry(R = 0.42) {
  const tableR = R * 0.56;
  const tableY = R * 0.36;
  const starR = R * 0.78;
  const starY = R * 0.22;
  const girdleTopY = R * 0.028;
  const girdleBotY = -R * 0.028;
  const pavMidR = R * 0.44;
  const pavMidY = -R * 0.43;
  const culetY = -R * 0.78;

  const tableCenter = [0, tableY, 0];
  const culet = [0, culetY, 0];

  const table = [];
  const star = [];
  const pavMid = [];
  const girdleTop = [];
  const girdleBot = [];

  for (let k = 0; k < 8; k++) {
    const aMain = (k / 8) * Math.PI * 2;
    const aHalf = ((k + 0.5) / 8) * Math.PI * 2;
    table.push([tableR * Math.sin(aMain), tableY, tableR * Math.cos(aMain)]);
    star.push([starR * Math.sin(aHalf), starY, starR * Math.cos(aHalf)]);
    pavMid.push([pavMidR * Math.sin(aHalf), pavMidY, pavMidR * Math.cos(aHalf)]);
  }

  for (let m = 0; m < 16; m++) {
    const a = (m / 16) * Math.PI * 2;
    girdleTop.push([R * Math.sin(a), girdleTopY, R * Math.cos(a)]);
    girdleBot.push([R * Math.sin(a), girdleBotY, R * Math.cos(a)]);
  }

  const coords = [];
  function pushTri(a, b, c) {
    coords.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }

  for (let k = 0; k < 8; k++) {
    const kNext = (k + 1) % 8;
    const kPrev = (k + 7) % 8;
    const g0 = (2 * k) % 16;
    const g1 = (2 * k + 1) % 16;
    const g2 = (2 * k + 2) % 16;

    // 8 Table facets (facing +Y)
    pushTri(tableCenter, table[k], table[kNext]);

    // 8 Star facets
    pushTri(table[k], star[k], table[kNext]);

    // 8 Kite/Bezel facets (split along main line table[k] -> girdleTop[g0])
    pushTri(table[k], star[kPrev], girdleTop[g0]);
    pushTri(table[k], girdleTop[g0], star[k]);

    // 16 Upper Girdle facets
    pushTri(star[k], girdleTop[g0], girdleTop[g1]);
    pushTri(star[k], girdleTop[g1], girdleTop[g2]);

    // 16 Lower Girdle facets
    pushTri(pavMid[k], girdleBot[g1], girdleBot[g0]);
    pushTri(pavMid[k], girdleBot[g2], girdleBot[g1]);

    // 8 Pavilion Main facets (split down to culet)
    pushTri(girdleBot[g0], pavMid[kPrev], culet);
    pushTri(girdleBot[g0], culet, pavMid[k]);
  }

  // 16 Girdle band quads
  for (let m = 0; m < 16; m++) {
    const mNext = (m + 1) % 16;
    pushTri(girdleTop[m], girdleBot[m], girdleBot[mNext]);
    pushTri(girdleTop[m], girdleBot[mNext], girdleTop[mNext]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 4. token-diamond.glb
 */
function buildDiamond(palette) {
  const root = new THREE.Group();
  root.name = 'TokenDiamond';

  // Beveled AccentEnamel pedestal band + stepped jeweler's base grounded at y=0
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.32, 0.035),
    new THREE.Vector2(0.285, 0.065),
    new THREE.Vector2(0.265, 0.095),
    new THREE.Vector2(0.21, 0.145),
    new THREE.Vector2(0.185, 0.21),
    new THREE.Vector2(0.0, 0.21),
  ];
  addMesh(root, new THREE.LatheGeometry(baseProfile, 36), palette.silver);

  // Beveled AccentEnamel pedestal band wrapping the pedestal waist
  const enamelBandProfile = [
    new THREE.Vector2(0.262, 0.062),
    new THREE.Vector2(0.294, 0.072),
    new THREE.Vector2(0.294, 0.118),
    new THREE.Vector2(0.258, 0.128),
  ];
  addMesh(root, new THREE.LatheGeometry(enamelBandProfile, 36), palette.enamelAccent);

  // Gold bezel trim rings above and below the enamel pedestal band
  addMesh(root, new THREE.TorusGeometry(0.285, 0.011, 10, 36), palette.gold, [0, 0.062, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.TorusGeometry(0.254, 0.011, 10, 36), palette.gold, [0, 0.128, 0], [Math.PI / 2, 0, 0]);

  // Jeweler's gallery setting ring assembly cradling the diamond
  const gemCenterY = 0.56;
  const gemRadius = 0.34;
  addMesh(root, makeBrilliantCutDiamondGeometry(gemRadius), palette.gemBlue, [0, gemCenterY, 0]);

  // Upper & lower gallery rings
  addMesh(root, new THREE.TorusGeometry(0.285, 0.022, 14, 36), palette.silver, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.TorusGeometry(0.195, 0.018, 12, 36), palette.gold, [0, 0.23, 0], [Math.PI / 2, 0, 0]);

  // 6 sculpted jeweler's prongs + arched gallery struts
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    const prongCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cos * 0.18, 0.21, sin * 0.18),
      new THREE.Vector3(cos * 0.26, 0.34, sin * 0.26),
      new THREE.Vector3(cos * 0.352, 0.50, sin * 0.352),
      new THREE.Vector3(cos * 0.358, 0.575, sin * 0.358),
      new THREE.Vector3(cos * 0.305, 0.638, sin * 0.305),
    ]);
    addMesh(
      root,
      makeTaperedTube(prongCurve, 22, {
        radialSegments: 10,
        radiusAt: (t) => 0.024 - 0.008 * t,
      }),
      palette.gold,
    );
    // Rounded claw tip bead gripping the crown
    addMesh(
      root,
      new THREE.SphereGeometry(0.021, 12, 10),
      palette.gold,
      [cos * 0.305, 0.638, sin * 0.305],
    );

    // Arched gallery filigree strut between prongs
    const aMid = ((i + 0.5) / 6) * Math.PI * 2;
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cos * 0.25, 0.32, sin * 0.25),
      new THREE.Vector3(Math.cos(aMid) * 0.28, 0.405, Math.sin(aMid) * 0.28),
      new THREE.Vector3(Math.cos(a + Math.PI / 3) * 0.25, 0.32, Math.sin(a + Math.PI / 3) * 0.25),
    ]);
    addMesh(root, new THREE.TubeGeometry(archCurve, 14, 0.011, 8, false), palette.silver);
  }

  return root;
}

/**
 * 5. token-crown.glb
 */
function buildCrown(palette) {
  const root = new THREE.Group();
  root.name = 'TokenCrown';

  // Flared sovereign crown band via LatheGeometry grounded at y=0
  const bandProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.325, 0.0),
    new THREE.Vector2(0.335, 0.022),
    new THREE.Vector2(0.312, 0.045),
    new THREE.Vector2(0.328, 0.072),
    new THREE.Vector2(0.355, 0.165),
    new THREE.Vector2(0.382, 0.245),
    new THREE.Vector2(0.395, 0.275),
    new THREE.Vector2(0.372, 0.29),
    new THREE.Vector2(0.338, 0.265),
    new THREE.Vector2(0.305, 0.15),
    new THREE.Vector2(0.285, 0.04),
    new THREE.Vector2(0.0, 0.04),
  ];
  addMesh(root, new THREE.LatheGeometry(bandProfile, 48), palette.gold);

  // Lower rim beading (32 pearl/silver beads around bottom channel)
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    addMesh(
      root,
      new THREE.SphereGeometry(0.018, 12, 10),
      palette.silver,
      [Math.cos(a) * 0.328, 0.046, Math.sin(a) * 0.328],
    );
  }
  // Upper circlet rim accent ring
  addMesh(root, new THREE.TorusGeometry(0.382, 0.014, 12, 48), palette.silver, [0, 0.274, 0], [Math.PI / 2, 0, 0]);

  // Enameled velvet cap dome inside (palette.enamelAccent)
  const velvetProfile = [
    new THREE.Vector2(0.0, 0.44),
    new THREE.Vector2(0.08, 0.432),
    new THREE.Vector2(0.18, 0.402),
    new THREE.Vector2(0.275, 0.345),
    new THREE.Vector2(0.335, 0.265),
    new THREE.Vector2(0.345, 0.18),
    new THREE.Vector2(0.0, 0.18),
  ];
  addMesh(root, new THREE.LatheGeometry(velvetProfile, 40), palette.enamelAccent);

  // Subtle gold tuft / finial at top of velvet dome
  addMesh(root, new THREE.CylinderGeometry(0.036, 0.055, 0.025, 20), palette.gold, [0, 0.445, 0]);
  addMesh(root, new THREE.SphereGeometry(0.032, 16, 14), palette.gold, [0, 0.472, 0]);

  // 8 tapered spires tipped with gold orbs + front/circumferential bezel gems
  const spireShape = new THREE.Shape();
  spireShape.moveTo(-0.072, 0);
  spireShape.quadraticCurveTo(-0.045, 0.11, -0.022, 0.24);
  spireShape.quadraticCurveTo(-0.048, 0.27, -0.014, 0.30);
  spireShape.lineTo(0, 0.345);
  spireShape.lineTo(0.014, 0.30);
  spireShape.quadraticCurveTo(0.048, 0.27, 0.022, 0.24);
  spireShape.quadraticCurveTo(0.045, 0.11, 0.072, 0);
  spireShape.closePath();

  const spireGeo = makeExtrudedShape(spireShape, {
    depth: 0.026,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  spireGeo.computeBoundingBox();
  const spireMinY = spireGeo.boundingBox.min.y;
  const spireMaxY = spireGeo.boundingBox.max.y;
  const spireTilt = 0.14;
  const spireAnchor = new THREE.Vector3(0, -spireMinY + 0.265, 0.382);
  const tipOffset = new THREE.Vector3(0, spireMaxY, 0).applyEuler(new THREE.Euler(spireTilt, 0, 0));
  const collarOffset = new THREE.Vector3(0, spireMaxY - 0.028, 0).applyEuler(new THREE.Euler(spireTilt, 0, 0));

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const isFront = i === 0;
    const spireGrp = new THREE.Group();
    spireGrp.rotation.y = a;
    root.add(spireGrp);

    // Tapered spire tilted slightly outward for dramatic crown flare
    addMesh(
      spireGrp,
      spireGeo,
      palette.gold,
      [spireAnchor.x, spireAnchor.y, spireAnchor.z],
      [spireTilt, 0, 0],
    );

    // Gold orb tipping each spire (aligned accurately to rotated tip)
    const tipPos = spireAnchor.clone().add(tipOffset);
    const collarPos = spireAnchor.clone().add(collarOffset);
    addMesh(
      spireGrp,
      new THREE.SphereGeometry(isFront ? 0.042 : 0.034, 16, 14),
      palette.gold,
      [tipPos.x, tipPos.y + 0.012, tipPos.z],
    );
    addMesh(
      spireGrp,
      new THREE.TorusGeometry(0.022, 0.006, 8, 18),
      palette.silver,
      [collarPos.x, collarPos.y, collarPos.z],
      [Math.PI / 2 + spireTilt, 0, 0],
    );

    // Intermediate smaller silver pearl point between spires
    const midGrp = new THREE.Group();
    midGrp.rotation.y = a + Math.PI / 8;
    root.add(midGrp);
    addMesh(midGrp, new THREE.ConeGeometry(0.024, 0.115, 12), palette.silver, [0, 0.33, 0.382], [0.1, 0, 0]);
    addMesh(midGrp, new THREE.SphereGeometry(0.022, 12, 10), palette.silver, [0, 0.395, 0.389]);

    // Front (+Z) prominent bezel gem + circumferential bezel gems around band
    const gemScale = isFront ? 1.32 : 0.92;
    const bezelGrp = new THREE.Group();
    bezelGrp.position.set(0, 0.165, 0.352);
    bezelGrp.rotation.x = -0.24;
    bezelGrp.scale.setScalar(gemScale);
    spireGrp.add(bezelGrp);

    addMesh(bezelGrp, new THREE.TorusGeometry(0.045, 0.011, 12, 24), palette.silver);
    addMesh(
      bezelGrp,
      new THREE.CylinderGeometry(0.042, 0.048, 0.018, 8),
      palette.gold,
      [0, 0, -0.004],
      [Math.PI / 2, 0, 0],
    );
    addMesh(
      bezelGrp,
      new THREE.OctahedronGeometry(0.038, 0),
      palette.gemBlue,
      [0, 0, 0.01],
      [0, 0, Math.PI / 4],
      [1.0, 1.15, 0.55],
    );
  }

  return root;
}

/**
 * 6. token-locomotive.glb
 */
function buildLocomotive(palette) {
  const root = new THREE.Group();
  root.name = 'TokenLocomotive';

  // Beveled steel chassis frame & running boards
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-0.145, -0.45);
  frameShape.lineTo(0.145, -0.45);
  frameShape.lineTo(0.145, 0.38);
  frameShape.lineTo(0.11, 0.44);
  frameShape.lineTo(-0.11, 0.44);
  frameShape.lineTo(-0.145, 0.38);
  frameShape.closePath();

  const frameGeo = makeExtrudedShape(frameShape, {
    depth: 0.055,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  addMesh(root, frameGeo, palette.darkSteel, [0, 0.155, -0.01], [Math.PI / 2, 0, 0]);

  // AccentEnamel side running-board valence trim
  for (const side of [-1, 1]) {
    addMesh(
      root,
      new THREE.BoxGeometry(0.022, 0.038, 0.72),
      palette.enamelAccent,
      [side * 0.152, 0.175, -0.04],
    );
    // Gold boiler handrails along both sides
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.145, 0.34, -0.16),
      new THREE.Vector3(side * 0.145, 0.34, 0.28),
    ]);
    addMesh(root, new THREE.TubeGeometry(railCurve, 12, 0.008, 8, false), palette.gold);
  }

  // Front buffer beam (+Z)
  addMesh(root, new THREE.BoxGeometry(0.31, 0.065, 0.045), palette.darkSteel, [0, 0.145, 0.425]);

  // Cylindrical boiler (enamelAccent jacket) + smokebox front (darkSteel)
  addMesh(
    root,
    new THREE.CylinderGeometry(0.128, 0.128, 0.40, 28),
    palette.enamelAccent,
    [0, 0.31, 0.03],
    [Math.PI / 2, 0, 0],
  );
  // Smokebox cylinder ahead of boiler
  addMesh(
    root,
    new THREE.CylinderGeometry(0.132, 0.132, 0.16, 28),
    palette.darkSteel,
    [0, 0.31, 0.31],
    [Math.PI / 2, 0, 0],
  );
  // Domed smokebox door + silver center latch wheel
  addMesh(
    root,
    new THREE.SphereGeometry(0.125, 24, 16),
    palette.darkSteel,
    [0, 0.31, 0.388],
    [0, 0, 0],
    [1, 1, 0.28],
  );
  addMesh(root, new THREE.TorusGeometry(0.032, 0.007, 8, 18), palette.gold, [0, 0.31, 0.425]);

  // Brass boiler bands
  for (const zBand of [-0.12, 0.0, 0.12, 0.228]) {
    addMesh(
      root,
      new THREE.TorusGeometry(0.132, 0.009, 10, 32),
      palette.gold,
      [0, 0.31, zBand],
    );
  }

  // Steam dome + Sand dome atop the boiler
  const steamDomeProfile = [
    new THREE.Vector2(0.0, 0.115),
    new THREE.Vector2(0.052, 0.105),
    new THREE.Vector2(0.062, 0.055),
    new THREE.Vector2(0.064, 0.015),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  addMesh(root, new THREE.LatheGeometry(steamDomeProfile, 24), palette.gold, [0, 0.425, 0.08]);

  const sandDomeProfile = [
    new THREE.Vector2(0.0, 0.085),
    new THREE.Vector2(0.044, 0.078),
    new THREE.Vector2(0.054, 0.035),
    new THREE.Vector2(0.07, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  addMesh(root, new THREE.LatheGeometry(sandDomeProfile, 24), palette.enamelAccent, [0, 0.425, -0.06]);
  addMesh(root, new THREE.TorusGeometry(0.056, 0.007, 8, 24), palette.gold, [0, 0.455, -0.06], [Math.PI / 2, 0, 0]);

  // Tall flared smokestack at front smokebox
  const stackProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.075, 0.0),
    new THREE.Vector2(0.048, 0.045),
    new THREE.Vector2(0.042, 0.145),
    new THREE.Vector2(0.072, 0.22),
    new THREE.Vector2(0.082, 0.245),
    new THREE.Vector2(0.058, 0.245),
    new THREE.Vector2(0.034, 0.18),
    new THREE.Vector2(0.0, 0.18),
  ];
  addMesh(root, new THREE.LatheGeometry(stackProfile, 28), palette.darkSteel, [0, 0.42, 0.305]);
  addMesh(root, new THREE.TorusGeometry(0.077, 0.008, 10, 28), palette.gold, [0, 0.665, 0.305], [Math.PI / 2, 0, 0]);

  // Front Headlamp with warmGlow lens
  const lampGrp = new THREE.Group();
  lampGrp.position.set(0, 0.46, 0.405);
  root.add(lampGrp);
  addMesh(lampGrp, new THREE.BoxGeometry(0.064, 0.072, 0.065), palette.gold);
  addMesh(lampGrp, new THREE.CylinderGeometry(0.032, 0.038, 0.026, 20), palette.silver, [0, 0, 0.038], [Math.PI / 2, 0, 0]);
  addMesh(lampGrp, new THREE.SphereGeometry(0.028, 16, 12), palette.warmGlow, [0, 0, 0.045], [0, 0, 0], [1, 1, 0.45]);

  // Angled front cowcatcher bars
  const cowBaseShape = new THREE.Shape();
  cowBaseShape.moveTo(-0.13, 0);
  cowBaseShape.lineTo(0.13, 0);
  cowBaseShape.lineTo(0, 0.135);
  cowBaseShape.closePath();
  addMesh(
    root,
    makeExtrudedShape(cowBaseShape, { depth: 0.022, bevelThickness: 0.004, bevelSize: 0.004 }),
    palette.darkSteel,
    [0, 0.032, 0.485],
    [Math.PI / 2, 0, 0],
  );

  for (let i = -3; i <= 3; i++) {
    const frac = i / 3;
    const xTop = frac * 0.095;
    const xBot = frac * 0.125;
    const zBot = 0.545 - Math.abs(frac) * 0.11;
    const barCurve = new THREE.LineCurve3(
      new THREE.Vector3(xTop, 0.135, 0.425),
      new THREE.Vector3(xBot, 0.032, zBot),
    );
    addMesh(root, new THREE.TubeGeometry(barCurve, 2, 0.0075, 8, false), palette.silver);
  }

  // Cab with beveled enamelAccent side panels, recessed windows, and arched roof
  const cabGrp = new THREE.Group();
  cabGrp.position.set(0, 0.18, -0.305);
  root.add(cabGrp);

  // Side cab walls with arched window openings
  const sideWallShape = new THREE.Shape();
  sideWallShape.moveTo(-0.135, 0);
  sideWallShape.lineTo(0.135, 0);
  sideWallShape.lineTo(0.135, 0.30);
  sideWallShape.lineTo(-0.135, 0.30);
  sideWallShape.closePath();

  const winHole = new THREE.Path();
  winHole.moveTo(-0.07, 0.15);
  winHole.lineTo(0.07, 0.15);
  winHole.lineTo(0.07, 0.24);
  winHole.quadraticCurveTo(0, 0.275, -0.07, 0.24);
  winHole.closePath();
  sideWallShape.holes.push(winHole);

  const sideWallGeo = makeExtrudedShape(sideWallShape, {
    depth: 0.022,
    bevelThickness: 0.005,
    bevelSize: 0.005,
  });
  for (const side of [-1, 1]) {
    addMesh(cabGrp, sideWallGeo, palette.enamelAccent, [side * 0.132, 0.15, 0], [0, Math.PI / 2, 0]);
    // Window glass pane
    addMesh(cabGrp, new THREE.BoxGeometry(0.008, 0.095, 0.135), palette.glassCyan, [side * 0.13, 0.205, 0]);
  }
  // Cab front bulkhead + rear trim
  addMesh(cabGrp, new THREE.BoxGeometry(0.26, 0.30, 0.028), palette.enamelAccent, [0, 0.15, 0.125]);
  addMesh(cabGrp, new THREE.BoxGeometry(0.26, 0.11, 0.024), palette.darkSteel, [0, 0.055, -0.125]);

  // Arched cab roof with overhanging eaves
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.18, 0);
  roofShape.quadraticCurveTo(0, 0.078, 0.18, 0);
  roofShape.lineTo(0.172, -0.018);
  roofShape.quadraticCurveTo(0, 0.056, -0.172, -0.018);
  roofShape.closePath();
  addMesh(
    cabGrp,
    makeExtrudedShape(roofShape, { depth: 0.31, bevelThickness: 0.008, bevelSize: 0.008 }),
    palette.darkSteel,
    [0, 0.315, -0.01],
  );
  addMesh(cabGrp, new THREE.BoxGeometry(0.355, 0.012, 0.32), palette.gold, [0, 0.298, -0.01]);

  // 6 spoked wheels (3 per side) + side connecting rods + front steam cylinders
  const locoTireTube = 0.022;
  const wheelSpecs = [
    { z: -0.20, r: 0.128, mat: palette.enamelAccent },
    { z: 0.07, r: 0.128, mat: palette.enamelAccent },
    { z: 0.31, r: 0.098, mat: palette.silver },
  ];

  for (const side of [-1, 1]) {
    for (const w of wheelSpecs) {
      const wg = makeSpokedWheelGroup({
        radius: w.r,
        tireTube: locoTireTube,
        spokes: 8,
        tireMat: palette.darkSteel,
        rimMat: w.mat,
        hubMat: palette.gold,
      });
      wg.position.set(side * 0.155, w.r + locoTireTube * 0.5, w.z);
      wg.rotation.y = Math.PI / 2;
      root.add(wg);
    }

    // Side connecting rod joining main driving wheels + crank pins
    addMesh(
      root,
      new THREE.BoxGeometry(0.016, 0.026, 0.31),
      palette.silver,
      [side * 0.182, 0.092, -0.065],
    );
    for (const zPin of [-0.20, 0.07]) {
      addMesh(
        root,
        new THREE.CylinderGeometry(0.016, 0.016, 0.024, 12),
        palette.gold,
        [side * 0.182, 0.092, zPin],
        [0, 0, Math.PI / 2],
      );
    }

    // Steam cylinder + piston rod driving the middle driver
    addMesh(
      root,
      new THREE.CylinderGeometry(0.042, 0.042, 0.13, 16),
      palette.darkSteel,
      [side * 0.168, 0.095, 0.31],
      [Math.PI / 2, 0, 0],
    );
    addMesh(
      root,
      new THREE.TorusGeometry(0.042, 0.007, 8, 16),
      palette.gold,
      [side * 0.168, 0.095, 0.372],
    );
    addMesh(
      root,
      new THREE.CylinderGeometry(0.009, 0.009, 0.19, 10),
      palette.silver,
      [side * 0.175, 0.094, 0.17],
      [Math.PI / 2, 0, 0],
    );
  }

  return root;
}

async function main() {
  const palette = createPbrPalette();

  const specs = [
    { fileName: 'token-wheelbarrow.glb', builder: buildWheelbarrow },
    { fileName: 'token-cat.glb', builder: buildCat },
    { fileName: 'token-rocket.glb', builder: buildRocket },
    { fileName: 'token-diamond.glb', builder: buildDiamond },
    { fileName: 'token-crown.glb', builder: buildCrown },
    { fileName: 'token-locomotive.glb', builder: buildLocomotive },
  ];

  const results = [];
  for (const { fileName, builder } of specs) {
    const model = builder(palette);
    const qa = await exportAndVerifyGlb(model, fileName, 1.0);
    results.push(qa);
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
