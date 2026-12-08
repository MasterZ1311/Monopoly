import * as THREE from 'three';
import {
  addMesh,
  createPbrPalette,
  exportAndVerifyGlb,
  makeExtrudedShape,
  makeSpokedWheelGroup,
} from './glbToolkit.mjs';

/**
 * Ensures all vertex normals on a mesh hierarchy are unit-length
 * so GLTFExporter emits zero non-normalized normal warnings.
 */
function ensureUnitNormals(root) {
  root.traverse((node) => {
    if (node.isMesh && node.geometry?.attributes?.normal) {
      const nAttr = node.geometry.attributes.normal;
      for (let i = 0; i < nAttr.count; i++) {
        const nx = nAttr.getX(i);
        const ny = nAttr.getY(i);
        const nz = nAttr.getZ(i);
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6) {
          nAttr.setXYZ(i, nx / len, ny / len, nz / len);
        } else {
          nAttr.setXYZ(i, 0, 1, 0);
        }
      }
      nAttr.needsUpdate = true;
    }
  });
}

/**
 * Helper to create a smooth lathe geometry with vertex normals computed.
 */
function makeLathe(points, segments = 48, phiStart = 0, phiLength = Math.PI * 2) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments, phiStart, phiLength);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a curved TubeGeometry along 3D control points.
 */
function makeTube(pts, radius = 0.02, tubularSegments = 24, radialSegments = 10, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. Classic Top Hat
 * Lathe-turned curved saddle/flared crown top hat, enameled ribbon band,
 * gold/silver buckle plate, and rolled underside brim.
 */
function buildTopHat(palette) {
  const root = new THREE.Group();
  root.name = 'token-top-hat';

  // Main crown + rolled underside brim via smooth spline LatheGeometry
  const crownProfile = [
    [0.0, 0.02],     // recessed underside center
    [0.24, 0.02],    // inner underside shelf
    [0.275, 0.008],  // inner brim grounding ring
    [0.37, 0.0],     // bottom contact curve
    [0.455, 0.012],  // rolled outer underside brim
    [0.485, 0.038],  // rolled outer brim lip
    [0.468, 0.068],  // upper brim roll
    [0.39, 0.064],   // brim top curve
    [0.305, 0.072],  // brim-to-crown fillet
    [0.282, 0.11],   // lower crown base
    [0.272, 0.19],   // narrow waist above ribbon
    [0.284, 0.34],   // mid-crown flare
    [0.312, 0.52],   // upper crown flare
    [0.338, 0.65],   // top rim flare
    [0.336, 0.678],  // top shoulder outer
    [0.306, 0.695],  // rounded top bevel
    [0.24, 0.688],   // top dish outer
    [0.12, 0.674],   // subtle silk crown crease
    [0.0, 0.67],     // crown center
  ];

  const hatGeo = makeLathe(crownProfile, 64);

  // Apply gentle Victorian saddle curve to the outer brim (lifts left/right X wings upward
  // while keeping front & back Z firmly grounded at y=0)
  const pos = hatGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.295 && y < 0.1) {
      const brimT = Math.min(1, (r - 0.295) / 0.19);
      const xFactor = (x * x) / (r * r);
      const saddleLift = 0.052 * Math.pow(brimT, 1.45) * xFactor;
      pos.setY(i, y + saddleLift);
    }
  }
  hatGeo.computeVertexNormals();
  addMesh(root, hatGeo, palette.silver);

  // Inner dark felt liner disc inside crown recess & underside base ring
  addMesh(
    root,
    new THREE.CylinderGeometry(0.24, 0.24, 0.015, 36),
    palette.rubber,
    [0, 0.022, 0],
  );
  addMesh(
    root,
    new THREE.CylinderGeometry(0.255, 0.255, 0.01, 36),
    palette.darkSteel,
    [0, 0.672, 0],
  );

  // Fine gold piping along the rolled brim edge (follows saddle curve)
  const brimPts = [];
  const brimSegs = 48;
  for (let i = 0; i <= brimSegs; i++) {
    const a = (i / brimSegs) * Math.PI * 2;
    const bx = Math.cos(a) * 0.478;
    const bz = Math.sin(a) * 0.478;
    const xFactor = (bx * bx) / (0.478 * 0.478);
    const by = 0.048 + 0.052 * xFactor;
    brimPts.push([bx, by, bz]);
  }
  addMesh(root, makeTube(brimPts, 0.009, 64, 8, true), palette.gold);

  // Enameled ribbon band hugging the lower crown waist
  const bandProfile = [
    [0.296, 0.078],
    [0.301, 0.088],
    [0.29, 0.14],
    [0.286, 0.188],
    [0.278, 0.194],
  ];
  addMesh(root, makeLathe(bandProfile, 56), palette.enamelAccent);

  // Upper and lower gold trim beads around the enameled ribbon
  addMesh(
    root,
    new THREE.TorusGeometry(0.299, 0.008, 10, 56),
    palette.gold,
    [0, 0.083, 0],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.285, 0.008, 10, 56),
    palette.gold,
    [0, 0.19, 0],
    [Math.PI / 2, 0, 0],
  );

  // Front-mounted beveled buckle frame (ExtrudeGeometry with rectangular cutout)
  const buckleOuter = new THREE.Shape();
  buckleOuter.moveTo(-0.075, -0.062);
  buckleOuter.lineTo(0.075, -0.062);
  buckleOuter.quadraticCurveTo(0.088, -0.062, 0.088, -0.048);
  buckleOuter.lineTo(0.088, 0.048);
  buckleOuter.quadraticCurveTo(0.088, 0.062, 0.075, 0.062);
  buckleOuter.lineTo(-0.075, 0.062);
  buckleOuter.quadraticCurveTo(-0.088, 0.062, -0.088, 0.048);
  buckleOuter.lineTo(-0.088, -0.048);
  buckleOuter.quadraticCurveTo(-0.088, -0.062, -0.075, -0.062);

  const buckleHole = new THREE.Path();
  buckleHole.moveTo(-0.048, -0.036);
  buckleHole.lineTo(0.048, -0.036);
  buckleHole.lineTo(0.048, 0.036);
  buckleHole.lineTo(-0.048, 0.036);
  buckleHole.closePath();
  buckleOuter.holes.push(buckleHole);

  const buckleGeo = makeExtrudedShape(buckleOuter, {
    depth: 0.018,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  addMesh(root, buckleGeo, palette.gold, [0, 0.136, 0.298], [-0.08, 0, 0]);

  // Silver buckle crossbar, tongue pin & dark steel ribbon tuck
  addMesh(
    root,
    new THREE.CylinderGeometry(0.007, 0.007, 0.11, 10),
    palette.silver,
    [-0.012, 0.136, 0.296],
    [-0.08, 0, 0],
  );
  addMesh(
    root,
    new THREE.CylinderGeometry(0.006, 0.004, 0.06, 10),
    palette.silver,
    [0.014, 0.136, 0.304],
    [-0.08, 0, Math.PI / 2],
  );
  addMesh(
    root,
    new THREE.BoxGeometry(0.06, 0.09, 0.012),
    palette.darkSteel,
    [0, 0.136, 0.291],
    [-0.08, 0, 0],
  );

  return root;
}

/**
 * 2. Classic Grand Prix Racecar
 * Beveled aerodynamic GP chassis, open cockpit headrest + tiny windscreen,
 * tapered nose cone, sculpted rear spoiler with endplates, exhaust pipes, 4 spoked wheels.
 */
function buildRacecar(palette) {
  const root = new THREE.Group();
  root.name = 'token-racecar';

  // Side silhouette of sleek GP fuselage (X_2d -> +Z front, Y_2d -> +Y up)
  const bodySide = new THREE.Shape();
  bodySide.moveTo(-0.66, 0.14);   // rear tail lower
  bodySide.lineTo(0.46, 0.10);    // underbody belly
  bodySide.quadraticCurveTo(0.72, 0.10, 0.76, 0.17); // lower nose lip
  bodySide.quadraticCurveTo(0.76, 0.25, 0.62, 0.28); // nose upper curve
  bodySide.lineTo(0.24, 0.35);    // engine hood slope
  bodySide.quadraticCurveTo(0.14, 0.36, 0.08, 0.31); // cowl lip before cockpit
  bodySide.lineTo(-0.18, 0.30);   // cockpit cutout trough
  bodySide.quadraticCurveTo(-0.24, 0.39, -0.34, 0.42); // headrest peak
  bodySide.quadraticCurveTo(-0.54, 0.40, -0.68, 0.26); // tapered tail spine
  bodySide.quadraticCurveTo(-0.72, 0.20, -0.66, 0.14);

  const bodyGeo = makeExtrudedShape(bodySide, {
    depth: 0.28,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 24,
  });
  // Rotate so 2D +X points along +Z (front of car)
  addMesh(root, bodyGeo, palette.enamelAccent, [0, 0.255, 0.04], [0, -Math.PI / 2, 0]);

  // Lower aerodynamic floor/skid plate & side pontoon skirts
  const floorPlan = new THREE.Shape();
  floorPlan.moveTo(0.0, 0.74);
  floorPlan.quadraticCurveTo(0.16, 0.70, 0.22, 0.34);
  floorPlan.lineTo(0.26, -0.26);
  floorPlan.quadraticCurveTo(0.22, -0.60, 0.12, -0.66);
  floorPlan.lineTo(-0.12, -0.66);
  floorPlan.quadraticCurveTo(-0.22, -0.60, -0.26, -0.26);
  floorPlan.lineTo(-0.22, 0.34);
  floorPlan.quadraticCurveTo(-0.16, 0.70, 0.0, 0.74);

  const floorGeo = makeExtrudedShape(floorPlan, {
    depth: 0.036,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  addMesh(root, floorGeo, palette.darkSteel, [0, 0.105, 0.04], [Math.PI / 2, 0, 0]);

  // Sculpted silver center racing spine & side body trim strips
  const spineGeo = new THREE.CylinderGeometry(0.055, 0.095, 0.56, 20);
  addMesh(root, spineGeo, palette.silver, [0, 0.28, 0.42], [Math.PI / 2 - 0.14, 0, 0], [1.1, 1, 0.55]);

  // Tapered Lathe nose cone & silver radiator grille ring + dark slats
  const noseProfile = [
    [0.0, 0.11],
    [0.048, 0.105],
    [0.09, 0.06],
    [0.118, 0.0],
  ];
  addMesh(
    root,
    makeLathe(noseProfile, 28),
    palette.enamelAccent,
    [0, 0.19, 0.75],
    [Math.PI / 2, 0, 0],
    [1.15, 1, 0.85],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.088, 0.016, 12, 28),
    palette.silver,
    [0, 0.185, 0.82],
    [0, 0, 0],
    [1.1, 0.85, 1],
  );
  for (let gx = -0.055; gx <= 0.055; gx += 0.022) {
    addMesh(
      root,
      new THREE.CylinderGeometry(0.004, 0.004, 0.11, 8),
      palette.darkSteel,
      [gx, 0.185, 0.822],
    );
  }

  // Open cockpit tub, leather bolster, headrest fairing, steering wheel & windscreen
  addMesh(
    root,
    new THREE.CylinderGeometry(0.11, 0.095, 0.11, 20),
    palette.rubber,
    [0, 0.30, -0.06],
    [0, 0, 0],
    [1.0, 1, 1.35],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.118, 0.02, 10, 24),
    palette.darkSteel,
    [0, 0.355, -0.06],
    [Math.PI / 2, 0, 0],
    [1.0, 1.35, 1],
  );
  // Sculpted headrest fairing
  addMesh(
    root,
    new THREE.SphereGeometry(0.095, 20, 16),
    palette.silver,
    [0, 0.385, -0.25],
    [-0.2, 0, 0],
    [0.95, 0.85, 1.45],
  );
  // Tiny steering wheel & column
  addMesh(
    root,
    new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8),
    palette.darkSteel,
    [0, 0.34, 0.03],
    [0.95, 0, 0],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.052, 0.008, 8, 20),
    palette.silver,
    [0, 0.375, -0.01],
    [-0.45, 0, 0],
  );
  // Curved tiny glass windscreen + silver frame
  addMesh(
    root,
    new THREE.CylinderGeometry(0.11, 0.118, 0.075, 20, 1, false, -0.85, 1.7),
    palette.glassCyan,
    [0, 0.378, 0.05],
    [-0.42, 0, 0],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.112, 0.007, 8, 20, 1.7),
    palette.silver,
    [0, 0.405, 0.032],
    [Math.PI / 2 - 0.42, 0, -Math.PI / 2 + 0.85],
  );

  // Side engine hood louver details
  for (let side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      addMesh(
        root,
        new THREE.BoxGeometry(0.012, 0.055, 0.016),
        palette.silver,
        [side * 0.185, 0.255, 0.22 + i * 0.07],
        [0, 0, side * 0.18],
      );
    }
  }

  // Sculpted rear spoiler with beveled endplates & dual pylons
  for (let side of [-1, 1]) {
    addMesh(
      root,
      new THREE.BoxGeometry(0.022, 0.19, 0.085),
      palette.darkSteel,
      [side * 0.10, 0.40, -0.60],
      [-0.25, 0, 0],
    );
  }
  const airfoil = new THREE.Shape();
  airfoil.moveTo(0.10, 0.01);
  airfoil.quadraticCurveTo(0.02, 0.032, -0.10, 0.035);
  airfoil.lineTo(-0.10, 0.018);
  airfoil.quadraticCurveTo(0.02, 0.005, 0.10, -0.005);
  airfoil.closePath();
  const wingGeo = makeExtrudedShape(airfoil, {
    depth: 0.56,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  addMesh(root, wingGeo, palette.enamelAccent, [0, 0.495, -0.64], [0, -Math.PI / 2, 0]);

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.14, -0.055);
  endplateShape.lineTo(0.13, -0.035);
  endplateShape.lineTo(0.11, 0.068);
  endplateShape.lineTo(-0.15, 0.085);
  endplateShape.closePath();
  const endplateGeo = makeExtrudedShape(endplateShape, {
    depth: 0.016,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  for (let side of [-1, 1]) {
    addMesh(root, endplateGeo, palette.silver, [side * 0.295, 0.49, -0.64], [0, -Math.PI / 2, 0]);
  }

  // Swept twin exhaust pipes
  for (let side of [-1, 1]) {
    const pipePts = [
      [side * 0.12, 0.21, 0.05],
      [side * 0.19, 0.18, -0.22],
      [side * 0.17, 0.16, -0.52],
      [side * 0.14, 0.155, -0.73],
    ];
    addMesh(root, makeTube(pipePts, 0.022, 24, 10), palette.copper);
    addMesh(
      root,
      new THREE.CylinderGeometry(0.026, 0.022, 0.04, 14),
      palette.silver,
      [side * 0.14, 0.155, -0.74],
      [Math.PI / 2, 0, 0],
    );
    addMesh(
      root,
      new THREE.CylinderGeometry(0.017, 0.017, 0.015, 12),
      palette.darkSteel,
      [side * 0.14, 0.155, -0.758],
      [Math.PI / 2, 0, 0],
    );
  }

  // Front & rear suspension axles + 4 spoked wheels (outer torus radius = r + tube * 0.5)
  const frontWheelCenterY = 0.17 + 0.046 * 0.5;
  const rearWheelCenterY = 0.205 + 0.056 * 0.5;

  // Front axle (z = +0.46)
  addMesh(
    root,
    new THREE.CylinderGeometry(0.02, 0.02, 0.72, 12),
    palette.darkSteel,
    [0, frontWheelCenterY, 0.46],
    [0, 0, Math.PI / 2],
  );
  // Rear axle (z = -0.42)
  addMesh(
    root,
    new THREE.CylinderGeometry(0.024, 0.024, 0.78, 12),
    palette.darkSteel,
    [0, rearWheelCenterY, -0.42],
    [0, 0, Math.PI / 2],
  );
  // Wishbone suspension arms
  for (let side of [-1, 1]) {
    addMesh(
      root,
      new THREE.CylinderGeometry(0.01, 0.01, 0.25, 8),
      palette.brushedSteel,
      [side * 0.24, frontWheelCenterY + 0.015, 0.39],
      [0.2, 0, Math.PI / 2 - side * 0.1],
    );
    addMesh(
      root,
      new THREE.CylinderGeometry(0.012, 0.012, 0.27, 8),
      palette.brushedSteel,
      [side * 0.26, rearWheelCenterY + 0.015, -0.34],
      [-0.2, 0, Math.PI / 2 - side * 0.1],
    );
  }

  const wheelSpecs = [
    { x: -0.37, y: frontWheelCenterY, z: 0.46, r: 0.17, tube: 0.046 },
    { x: 0.37, y: frontWheelCenterY, z: 0.46, r: 0.17, tube: 0.046 },
    { x: -0.40, y: rearWheelCenterY, z: -0.42, r: 0.205, tube: 0.056 },
    { x: 0.40, y: rearWheelCenterY, z: -0.42, r: 0.205, tube: 0.056 },
  ];
  for (const w of wheelSpecs) {
    const wheelGrp = makeSpokedWheelGroup({
      radius: w.r,
      tireTube: w.tube,
      spokes: 6,
      tireMat: palette.rubber,
      rimMat: palette.silver,
      hubMat: palette.gold,
    });
    wheelGrp.position.set(w.x, w.y, w.z);
    wheelGrp.rotation.y = Math.PI / 2;
    root.add(wheelGrp);

    // Gold spinner cap on outer side of hub
    const dir = Math.sign(w.x);
    addMesh(
      root,
      new THREE.ConeGeometry(0.025, 0.045, 12),
      palette.gold,
      [w.x + dir * (w.tube * 1.15), w.y, w.z],
      [0, 0, -dir * (Math.PI / 2)],
    );
  }

  return root;
}

/**
 * Helper to create an extruded warship planform shape (bow at +Z, stern at -Z).
 */
function makeHullPlanShape(halfBeam, halfLen, sternWidthFactor = 0.62) {
  const s = new THREE.Shape();
  s.moveTo(0, halfLen); // sharp bow tip
  s.quadraticCurveTo(halfBeam * 0.52, halfLen * 0.48, halfBeam, halfLen * 0.05);
  s.lineTo(halfBeam * 0.96, -halfLen * 0.55);
  s.quadraticCurveTo(halfBeam * 0.78, -halfLen * 0.94, halfBeam * sternWidthFactor, -halfLen);
  s.quadraticCurveTo(0, -halfLen * 1.04, -halfBeam * sternWidthFactor, -halfLen);
  s.quadraticCurveTo(-halfBeam * 0.78, -halfLen * 0.94, -halfBeam * 0.96, -halfLen * 0.55);
  s.lineTo(-halfBeam, halfLen * 0.05);
  s.quadraticCurveTo(-halfBeam * 0.52, halfLen * 0.48, 0, halfLen);
  return s;
}

/**
 * Helper to create a main battleship gun turret with dual elevated cannon barrels.
 */
function makeMainTurret(palette, yaw = 0, scale = 1.0) {
  const grp = new THREE.Group();
  grp.rotation.y = yaw;
  grp.scale.setScalar(scale);

  // Barbette armored ring
  addMesh(grp, new THREE.CylinderGeometry(0.078, 0.084, 0.045, 20), palette.darkSteel, [0, 0.022, 0]);

  // Sloped turret armor housing
  const turretPlan = new THREE.Shape();
  turretPlan.moveTo(-0.052, 0.072);
  turretPlan.lineTo(0.052, 0.072);
  turretPlan.lineTo(0.072, -0.02);
  turretPlan.quadraticCurveTo(0.068, -0.078, 0, -0.084);
  turretPlan.quadraticCurveTo(-0.068, -0.078, -0.072, -0.02);
  turretPlan.closePath();

  const turretGeo = makeExtrudedShape(turretPlan, {
    depth: 0.055,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  addMesh(grp, turretGeo, palette.silver, [0, 0.075, 0], [Math.PI / 2, 0, 0]);

  // Enameled turret roof recognition panel
  addMesh(
    grp,
    new THREE.CylinderGeometry(0.044, 0.05, 0.012, 16),
    palette.enamelAccent,
    [0, 0.114, -0.01],
    [0, 0, 0],
    [1.0, 1, 1.2],
  );

  // Dual cannon barrels + blast bags + muzzle swells
  for (let bx of [-0.025, 0.025]) {
    addMesh(grp, new THREE.SphereGeometry(0.017, 10, 10), palette.rubber, [bx, 0.078, 0.072]);
    addMesh(
      grp,
      new THREE.CylinderGeometry(0.008, 0.012, 0.21, 12),
      palette.brushedSteel,
      [bx, 0.094, 0.17],
      [Math.PI / 2 - 0.14, 0, 0],
    );
    addMesh(
      grp,
      new THREE.CylinderGeometry(0.011, 0.01, 0.024, 12),
      palette.silver,
      [bx, 0.108, 0.268],
      [Math.PI / 2 - 0.14, 0, 0],
    );
  }
  return grp;
}

/**
 * 3. Classic Battleship
 * Beveled flared warship hull, tiered bridge superstructure, smokestack funnels
 * with dark rims, radar mast + antenna crossbars, twin front/rear dual-gun turrets,
 * and enameled hull stripe.
 */
function buildBattleship(palette) {
  const root = new THREE.Group();
  root.name = 'token-battleship';

  // 1) Lower waterline hull (narrower, grounded cleanly at y=0)
  const lowerHullGeo = makeExtrudedShape(makeHullPlanShape(0.17, 0.92, 0.56), {
    depth: 0.07,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  addMesh(root, lowerHullGeo, palette.darkSteel, [0, 0.05, 0], [Math.PI / 2, 0, 0]);

  // 2) Enameled waterline/sheer hull stripe (palette.enamelAccent)
  const stripeGeo = makeExtrudedShape(makeHullPlanShape(0.195, 0.96, 0.6), {
    depth: 0.048,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  addMesh(root, stripeGeo, palette.enamelAccent, [0, 0.115, 0], [Math.PI / 2, 0, 0]);

  // 3) Flared main upper hull (widest tier)
  const upperHullGeo = makeExtrudedShape(makeHullPlanShape(0.225, 1.0, 0.64), {
    depth: 0.082,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  addMesh(root, upperHullGeo, palette.silver, [0, 0.175, 0], [Math.PI / 2, 0, 0]);

  // Raised armored forecastle deck (forward half)
  const forecastleShape = new THREE.Shape();
  forecastleShape.moveTo(0, 0.97);
  forecastleShape.quadraticCurveTo(0.12, 0.52, 0.21, 0.02);
  forecastleShape.lineTo(0.21, -0.15);
  forecastleShape.lineTo(-0.21, -0.15);
  forecastleShape.lineTo(-0.21, 0.02);
  forecastleShape.quadraticCurveTo(-0.12, 0.52, 0, 0.97);
  const forecastleGeo = makeExtrudedShape(forecastleShape, {
    depth: 0.04,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  addMesh(root, forecastleGeo, palette.brushedSteel, [0, 0.23, 0.41], [Math.PI / 2, 0, 0]);

  // Bow V-shaped breakwater & gold bow crest
  addMesh(root, new THREE.BoxGeometry(0.14, 0.026, 0.018), palette.silver, [-0.05, 0.265, 0.68], [0, 0.55, 0]);
  addMesh(root, new THREE.BoxGeometry(0.14, 0.026, 0.018), palette.silver, [0.05, 0.265, 0.68], [0, -0.55, 0]);
  addMesh(root, new THREE.ConeGeometry(0.018, 0.06, 8), palette.gold, [0, 0.255, 0.98], [Math.PI / 2.6, 0, 0]);

  // Tiered bridge superstructure (3 beveled octagonal tiers + bridge wings + pilothouse)
  const bridgeTier1 = new THREE.Shape();
  bridgeTier1.moveTo(-0.11, 0.16);
  bridgeTier1.lineTo(0.11, 0.16);
  bridgeTier1.lineTo(0.13, -0.22);
  bridgeTier1.lineTo(-0.13, -0.22);
  bridgeTier1.closePath();
  addMesh(
    root,
    makeExtrudedShape(bridgeTier1, { depth: 0.085, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }),
    palette.silver,
    [0, 0.295, 0.02],
    [Math.PI / 2, 0, 0],
  );

  // Tier 2 pagoda deckhouse + bridge wings
  const bridgeTier2 = new THREE.Shape();
  bridgeTier2.moveTo(-0.085, 0.11);
  bridgeTier2.lineTo(0.085, 0.11);
  bridgeTier2.lineTo(0.095, -0.10);
  bridgeTier2.lineTo(-0.095, -0.10);
  bridgeTier2.closePath();
  addMesh(
    root,
    makeExtrudedShape(bridgeTier2, { depth: 0.08, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }),
    palette.brushedSteel,
    [0, 0.38, 0.08],
    [Math.PI / 2, 0, 0],
  );
  // Cantilevered bridge wings
  addMesh(root, new THREE.BoxGeometry(0.32, 0.022, 0.065), palette.silver, [0, 0.405, 0.11]);
  // Armored pilothouse + glass bridge slit windows
  addMesh(root, new THREE.CylinderGeometry(0.065, 0.075, 0.07, 8), palette.silver, [0, 0.455, 0.10]);
  addMesh(root, new THREE.CylinderGeometry(0.068, 0.068, 0.02, 8), palette.glassCyan, [0, 0.465, 0.108]);
  // Rangefinder hood + bar
  addMesh(root, new THREE.CylinderGeometry(0.04, 0.048, 0.04, 12), palette.darkSteel, [0, 0.505, 0.10]);
  addMesh(root, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10), palette.gold, [0, 0.51, 0.10], [0, 0, Math.PI / 2]);

  // Two raked smokestack funnels with dark rims and enameled accent stripes
  for (const fz of [-0.07, -0.24]) {
    const funnelGrp = new THREE.Group();
    funnelGrp.position.set(0, 0.30, fz);
    funnelGrp.rotation.x = -0.12; // raked aft
    funnelGrp.scale.set(0.85, 1, 1.3);
    addMesh(funnelGrp, new THREE.CylinderGeometry(0.048, 0.056, 0.19, 20), palette.silver, [0, 0.08, 0]);
    addMesh(funnelGrp, new THREE.CylinderGeometry(0.051, 0.052, 0.038, 20), palette.enamelAccent, [0, 0.12, 0]);
    addMesh(funnelGrp, new THREE.TorusGeometry(0.048, 0.011, 10, 20), palette.darkSteel, [0, 0.175, 0], [Math.PI / 2, 0, 0]);
    addMesh(funnelGrp, new THREE.CylinderGeometry(0.036, 0.036, 0.015, 16), palette.rubber, [0, 0.172, 0]);
    root.add(funnelGrp);
  }

  // Main radar mast + tripod struts + antenna crossbars + radar dish
  addMesh(root, new THREE.CylinderGeometry(0.012, 0.024, 0.34, 10), palette.silver, [0, 0.56, 0.03]);
  addMesh(root, new THREE.CylinderGeometry(0.008, 0.014, 0.25, 8), palette.brushedSteel, [-0.045, 0.51, 0.0], [0, 0, -0.22]);
  addMesh(root, new THREE.CylinderGeometry(0.008, 0.014, 0.25, 8), palette.brushedSteel, [0.045, 0.51, 0.0], [0, 0, 0.22]);
  // Crossbars
  addMesh(root, new THREE.CylinderGeometry(0.006, 0.006, 0.22, 8), palette.silver, [0, 0.63, 0.03], [0, 0, Math.PI / 2]);
  addMesh(root, new THREE.CylinderGeometry(0.005, 0.005, 0.15, 8), palette.silver, [0, 0.69, 0.03], [0, 0, Math.PI / 2]);
  // Rotating radar array & gold masthead beacon
  addMesh(root, new THREE.BoxGeometry(0.11, 0.032, 0.014), palette.gold, [0, 0.72, 0.03], [0.2, 0.35, 0]);
  addMesh(root, new THREE.SphereGeometry(0.014, 10, 10), palette.gold, [0, 0.75, 0.03]);

  // Aft mast + yardarm
  addMesh(root, new THREE.CylinderGeometry(0.009, 0.016, 0.24, 10), palette.silver, [0, 0.41, -0.34]);
  addMesh(root, new THREE.CylinderGeometry(0.005, 0.005, 0.13, 8), palette.silver, [0, 0.48, -0.34], [0, 0, Math.PI / 2]);

  // Twin front/rear main turrets with dual cannon barrels (A, B forward + X, Y aft)
  const turretA = makeMainTurret(palette, 0, 1.0);
  turretA.position.set(0, 0.255, 0.52);
  root.add(turretA);

  const turretB = makeMainTurret(palette, 0, 0.96);
  turretB.position.set(0, 0.305, 0.32);
  root.add(turretB);

  const turretX = makeMainTurret(palette, Math.PI, 0.96);
  turretX.position.set(0, 0.255, -0.50);
  root.add(turretX);

  const turretY = makeMainTurret(palette, Math.PI, 0.92);
  turretY.position.set(0, 0.215, -0.71);
  root.add(turretY);

  // Side lifeboats & deck detail pods
  for (let side of [-1, 1]) {
    addMesh(
      root,
      new THREE.SphereGeometry(0.03, 12, 10),
      palette.gold,
      [side * 0.17, 0.255, -0.14],
      [0, 0, 0],
      [0.65, 0.65, 1.9],
    );
  }

  return root;
}

/**
 * 4. Classic Scottish Terrier ("Scottie Dog")
 * Beveled body & chest fur tuft, 4 sturdy paws/legs, angled tail, sculpted head
 * with beard muzzle, pointed ears, enameled collar band + gold bone/medallion tag.
 */
function buildScottieDog(palette) {
  const root = new THREE.Group();
  root.name = 'token-scottie-dog';

  // Sculpted torso side silhouette (extruded horizontally, nose facing +Z)
  const torsoSide = new THREE.Shape();
  torsoSide.moveTo(-0.34, -0.04);  // rear lower rump
  torsoSide.quadraticCurveTo(-0.38, 0.14, -0.25, 0.22); // rounded haunch
  torsoSide.lineTo(0.18, 0.24);    // sturdy straight terrier back
  torsoSide.quadraticCurveTo(0.32, 0.24, 0.38, 0.08);   // broad chest curve
  torsoSide.quadraticCurveTo(0.34, -0.12, 0.16, -0.13); // deep barrel ribcage
  torsoSide.quadraticCurveTo(-0.10, -0.11, -0.34, -0.04);

  const torsoGeo = makeExtrudedShape(torsoSide, {
    depth: 0.24,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 20,
  });
  addMesh(root, torsoGeo, palette.silver, [0, 0.38, -0.02], [0, -Math.PI / 2, 0]);

  // Shaggy chest & belly skirt fur tufts (layered beveled shapes)
  const skirtShape = new THREE.Shape();
  skirtShape.moveTo(-0.24, 0.02);
  skirtShape.lineTo(0.24, 0.02);
  skirtShape.lineTo(0.29, -0.06);
  skirtShape.lineTo(0.18, -0.09);
  skirtShape.lineTo(0.08, -0.06);
  skirtShape.lineTo(0.0, -0.095);
  skirtShape.lineTo(-0.09, -0.06);
  skirtShape.lineTo(-0.18, -0.085);
  skirtShape.closePath();

  const skirtGeo = makeExtrudedShape(skirtShape, {
    depth: 0.27,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  addMesh(root, skirtGeo, palette.brushedSteel, [0, 0.24, 0.04], [0, -Math.PI / 2, 0]);

  // Chest fur tuft (protruding forward crest)
  const chestTuft = new THREE.Shape();
  chestTuft.moveTo(-0.08, 0.11);
  chestTuft.lineTo(0.08, 0.11);
  chestTuft.lineTo(0.10, -0.03);
  chestTuft.lineTo(0.04, -0.09);
  chestTuft.lineTo(0.0, -0.12);
  chestTuft.lineTo(-0.04, -0.09);
  chestTuft.lineTo(-0.10, -0.03);
  chestTuft.closePath();
  addMesh(
    root,
    makeExtrudedShape(chestTuft, { depth: 0.09, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2 }),
    palette.silver,
    [0, 0.34, 0.33],
    [0.18, 0, 0],
  );

  // 4 sturdy paws/legs grounded at y=0
  const legs = [
    { x: -0.115, z: 0.21, rTop: 0.066, rBot: 0.072 },
    { x: 0.115, z: 0.21, rTop: 0.066, rBot: 0.072 },
    { x: -0.12, z: -0.23, rTop: 0.072, rBot: 0.07 },
    { x: 0.12, z: -0.23, rTop: 0.072, rBot: 0.07 },
  ];
  for (const leg of legs) {
    // Upper feathered leg column
    addMesh(
      root,
      new THREE.CylinderGeometry(leg.rTop, leg.rBot, 0.24, 16),
      palette.silver,
      [leg.x, 0.145, leg.z],
    );
    // Paw pad grounded cleanly at y=0
    addMesh(
      root,
      new THREE.SphereGeometry(leg.rBot * 1.05, 14, 12),
      palette.brushedSteel,
      [leg.x, 0.038, leg.z + 0.025],
      [0, 0, 0],
      [0.95, 0.55, 1.32],
    );
    // Flat grounded paw sole cushion
    addMesh(
      root,
      new THREE.CylinderGeometry(leg.rBot * 0.92, leg.rBot * 0.96, 0.02, 14),
      palette.darkSteel,
      [leg.x, 0.01, leg.z + 0.022],
      [0, 0, 0],
      [0.95, 1, 1.28],
    );
  }

  // Upright angled carrot tail (LatheGeometry)
  const tailProfile = [
    [0.0, 0.0],
    [0.056, 0.02],
    [0.048, 0.13],
    [0.032, 0.24],
    [0.012, 0.30],
    [0.0, 0.31],
  ];
  addMesh(root, makeLathe(tailProfile, 20), palette.silver, [0, 0.50, -0.34], [0.22, 0, 0]);

  // Sturdy neck column
  addMesh(root, new THREE.CylinderGeometry(0.115, 0.145, 0.22, 20), palette.silver, [0, 0.57, 0.22], [0.24, 0, 0]);

  // Enameled collar band + gold buckle & dangling bone/medallion tag
  const collarGrp = new THREE.Group();
  collarGrp.position.set(0, 0.54, 0.22);
  collarGrp.rotation.x = 0.36;
  addMesh(
    collarGrp,
    new THREE.TorusGeometry(0.138, 0.024, 12, 32),
    palette.enamelAccent,
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
    [0.95, 1.06, 1],
  );
  // Gold collar buckle clasp
  addMesh(collarGrp, new THREE.BoxGeometry(0.052, 0.046, 0.022), palette.gold, [0, 0.0, 0.148]);
  root.add(collarGrp);

  // Gold hanging ring + sculpted bone/medallion tag on chest
  addMesh(root, new THREE.TorusGeometry(0.022, 0.005, 8, 16), palette.gold, [0, 0.455, 0.365], [0, Math.PI / 2, 0]);
  const boneShape = new THREE.Shape();
  boneShape.moveTo(-0.045, -0.015);
  boneShape.lineTo(0.045, -0.015);
  boneShape.absarc(0.052, -0.018, 0.018, -Math.PI * 0.7, Math.PI * 0.4, false);
  boneShape.absarc(0.052, 0.018, 0.018, -Math.PI * 0.4, Math.PI * 0.7, false);
  boneShape.lineTo(-0.045, 0.015);
  boneShape.absarc(-0.052, 0.018, 0.018, Math.PI * 0.3, Math.PI * 1.4, false);
  boneShape.absarc(-0.052, -0.018, 0.018, Math.PI * 0.6, Math.PI * 1.7, false);
  boneShape.closePath();
  addMesh(
    root,
    makeExtrudedShape(boneShape, { depth: 0.014, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }),
    palette.gold,
    [0, 0.415, 0.382],
    [0.14, 0, 0],
  );

  // Sculpted head cranium
  addMesh(
    root,
    new THREE.SphereGeometry(0.145, 24, 18),
    palette.silver,
    [0, 0.69, 0.24],
    [0, 0, 0],
    [0.92, 0.96, 1.15],
  );

  // Iconic boxy-sculpted Scottie muzzle & shaggy beard tuft
  const muzzleSide = new THREE.Shape();
  muzzleSide.moveTo(-0.05, 0.07);
  muzzleSide.lineTo(0.19, 0.055);
  muzzleSide.quadraticCurveTo(0.23, 0.05, 0.22, -0.01);
  muzzleSide.lineTo(0.17, -0.10);  // bearded chin forward point
  muzzleSide.lineTo(0.09, -0.13);  // beard tip
  muzzleSide.lineTo(0.02, -0.085);
  muzzleSide.lineTo(-0.04, -0.07);
  muzzleSide.closePath();

  const muzzleGeo = makeExtrudedShape(muzzleSide, {
    depth: 0.14,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 3,
  });
  addMesh(root, muzzleGeo, palette.silver, [0, 0.64, 0.36], [0, -Math.PI / 2, 0]);

  // Extra whisker/beard fur layer under chin
  addMesh(
    root,
    new THREE.ConeGeometry(0.068, 0.12, 8),
    palette.brushedSteel,
    [0, 0.54, 0.42],
    [Math.PI - 0.15, 0, 0],
    [1.1, 1, 1.3],
  );

  // Sculpted nose button & expressive eyes with bushy eyebrows
  addMesh(
    root,
    new THREE.SphereGeometry(0.036, 14, 12),
    palette.rubber,
    [0, 0.69, 0.535],
    [0, 0, 0],
    [1.1, 0.82, 0.9],
  );
  for (let side of [-1, 1]) {
    // Eye
    addMesh(root, new THREE.SphereGeometry(0.022, 12, 10), palette.darkSteel, [side * 0.076, 0.725, 0.355]);
    // Bushy eyebrow ridge
    addMesh(
      root,
      new THREE.BoxGeometry(0.058, 0.026, 0.052),
      palette.brushedSteel,
      [side * 0.076, 0.755, 0.365],
      [0.12, side * 0.2, -side * 0.18],
    );
  }

  // Sharp erect triangular pointed ears (ExtrudeGeometry with dark inner recess)
  const earShape = new THREE.Shape();
  earShape.moveTo(-0.05, 0);
  earShape.lineTo(0.05, 0);
  earShape.lineTo(0.008, 0.165);
  earShape.quadraticCurveTo(0, 0.185, -0.008, 0.165);
  earShape.closePath();
  const earGeo = makeExtrudedShape(earShape, {
    depth: 0.024,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  for (let side of [-1, 1]) {
    addMesh(
      root,
      earGeo,
      palette.silver,
      [side * 0.088, 0.84, 0.19],
      [-0.08, side * 0.18, -side * 0.12],
    );
    addMesh(
      root,
      new THREE.ConeGeometry(0.022, 0.10, 4),
      palette.darkSteel,
      [side * 0.086, 0.83, 0.205],
      [-0.08, side * 0.18 + Math.PI / 4, -side * 0.12],
      [1, 1, 0.4],
    );
  }

  return root;
}

/**
 * 5. Classic Thimble
 * Precision LatheGeometry thimble bell profile, rolled bottom lip,
 * enameled accent ring, and patterned dimple rings across the upper dome.
 */
function buildThimble(palette) {
  const root = new THREE.Group();
  root.name = 'token-thimble';

  // High-resolution lathe profile for the main metallic bell & dome
  const profile = [];
  // Inner recessed bottom cavity -> rolled bottom lip
  profile.push([0.0, 0.035]);
  profile.push([0.33, 0.035]);
  profile.push([0.355, 0.015]);
  profile.push([0.40, 0.0]);     // grounded bottom rim contact
  profile.push([0.445, 0.014]);
  profile.push([0.468, 0.046]);  // rolled outer lip peak
  profile.push([0.452, 0.082]);
  profile.push([0.41, 0.098]);   // fillet into smooth skirt
  profile.push([0.398, 0.125]);

  // Smooth tapered upper wall (y = 0.29 to 0.78)
  const wallSteps = 22;
  for (let i = 0; i <= wallSteps; i++) {
    const t = i / wallSteps;
    const y = 0.125 + t * (0.78 - 0.125);
    const r = 0.398 - t * (0.398 - 0.312);
    profile.push([r, y]);
  }

  // Smooth parabolic/hemispherical top dome (y = 0.78 to 1.0)
  const domeSteps = 18;
  for (let i = 1; i <= domeSteps; i++) {
    const t = i / domeSteps;
    const angle = t * (Math.PI / 2);
    const r = 0.312 * Math.cos(angle);
    const y = 0.78 + 0.22 * Math.sin(angle);
    profile.push([Math.max(0, r), y]);
  }

  const bellGeo = makeLathe(profile, 112);

  // Sculpt real staggered concave dimple rings across the upper body & dome!
  const dimpleCenters = [];
  // 5 staggered rings on upper wall (y from 0.38 to 0.76)
  const wallRingYs = [0.38, 0.47, 0.56, 0.65, 0.74];
  wallRingYs.forEach((cy, rowIdx) => {
    const count = 18 - rowIdx; // gently adjusts to taper
    const phase = (rowIdx % 2) * (Math.PI / count);
    const t = (cy - 0.125) / (0.78 - 0.125);
    const cr = 0.398 - t * (0.398 - 0.312);
    for (let k = 0; k < count; k++) {
      const theta = (k / count) * Math.PI * 2 + phase;
      dimpleCenters.push({
        x: Math.cos(theta) * cr,
        y: cy,
        z: Math.sin(theta) * cr,
        radius: 0.044,
        depth: 0.018,
      });
    }
  });
  // 2 concentric rings on the upper dome + center crown dimple
  const domeRings = [
    { angle: 0.46, count: 11, radius: 0.042, depth: 0.017 },
    { angle: 0.96, count: 6, radius: 0.04, depth: 0.016 },
  ];
  domeRings.forEach((ring, idx) => {
    const cy = 0.78 + 0.22 * Math.sin(ring.angle);
    const cr = 0.312 * Math.cos(ring.angle);
    const phase = (idx % 2) * (Math.PI / ring.count);
    for (let k = 0; k < ring.count; k++) {
      const theta = (k / ring.count) * Math.PI * 2 + phase;
      dimpleCenters.push({
        x: Math.cos(theta) * cr,
        y: cy,
        z: Math.sin(theta) * cr,
        radius: ring.radius,
        depth: ring.depth,
      });
    }
  });
  dimpleCenters.push({ x: 0, y: 1.0, z: 0, radius: 0.042, depth: 0.016 });

  // Displace vertices inward along outward radial/dome normal
  const pos = bellGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    if (vy < 0.32) continue;

    let maxIndent = 0;
    for (let d = 0; d < dimpleCenters.length; d++) {
      const c = dimpleCenters[d];
      const dx = vx - c.x;
      const dy = vy - c.y;
      const dz = vz - c.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < c.radius * c.radius) {
        const dist = Math.sqrt(distSq);
        const w = 0.5 * (1 + Math.cos((Math.PI * dist) / c.radius));
        const indent = c.depth * w;
        if (indent > maxIndent) maxIndent = indent;
      }
    }

    if (maxIndent > 0) {
      // Outward normal approximation for wall & dome
      let nx = vx;
      let ny = vy > 0.78 ? (vy - 0.78) * 1.4 : 0.12;
      let nz = vz;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      pos.setXYZ(i, vx - nx * maxIndent, vy - ny * maxIndent, vz - nz * maxIndent);
    }
  }
  bellGeo.computeVertexNormals();
  addMesh(root, bellGeo, palette.silver);

  // Recessed rubber felt cushion pad inside bottom rim
  addMesh(root, new THREE.CylinderGeometry(0.325, 0.325, 0.015, 40), palette.rubber, [0, 0.025, 0]);
  // Dark steel inner rim accent channel under rolled lip
  addMesh(
    root,
    new THREE.TorusGeometry(0.415, 0.012, 10, 56),
    palette.darkSteel,
    [0, 0.095, 0],
    [Math.PI / 2, 0, 0],
  );

  // Enameled accent ring hugging the lower-mid collar (y = 0.135..0.285)
  const enamelBandProfile = [
    [0.394, 0.135],
    [0.412, 0.145],
    [0.404, 0.21],
    [0.394, 0.28],
    [0.376, 0.29],
  ];
  addMesh(root, makeLathe(enamelBandProfile, 64), palette.enamelAccent);

  // Crisp gold hairline beading rings framing the enameled band & dimpled upper zone
  addMesh(
    root,
    new THREE.TorusGeometry(0.408, 0.011, 10, 64),
    palette.gold,
    [0, 0.138, 0],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    root,
    new THREE.TorusGeometry(0.39, 0.011, 10, 64),
    palette.gold,
    [0, 0.288, 0],
    [Math.PI / 2, 0, 0],
  );
  // Subtle decorative pearl beading ring around the middle of the dimple transition
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    addMesh(
      root,
      new THREE.SphereGeometry(0.012, 8, 8),
      palette.gold,
      [Math.cos(a) * 0.382, 0.312, Math.sin(a) * 0.382],
    );
  }

  return root;
}

/**
 * 6. Classic Work Boot
 * ExtrudeGeometry sole + stacked heel, curved toe box, vertical ankle shaft,
 * pull tab loop at back, horizontal enameled cuff/lace accent bars + silver lace eyelets.
 */
function buildBoot(palette) {
  const root = new THREE.Group();
  root.name = 'token-boot';

  // Boot footprint shape (toe at +Z, heel at -Z)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(0.0, 0.50);    // toe front tip
  soleShape.quadraticCurveTo(0.20, 0.48, 0.21, 0.24);  // outer forefoot
  soleShape.quadraticCurveTo(0.18, 0.04, 0.145, -0.08); // contoured arch waist
  soleShape.quadraticCurveTo(0.18, -0.24, 0.165, -0.40); // heel side
  soleShape.quadraticCurveTo(0.0, -0.47, -0.165, -0.40); // rounded heel back
  soleShape.quadraticCurveTo(-0.18, -0.24, -0.145, -0.08);
  soleShape.quadraticCurveTo(-0.18, 0.04, -0.21, 0.24);
  soleShape.quadraticCurveTo(-0.20, 0.48, 0.0, 0.50);

  // Rubber outsole (y = 0..0.06)
  const soleGeo = makeExtrudedShape(soleShape, {
    depth: 0.045,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 24,
  });
  addMesh(root, soleGeo, palette.rubber, [0, 0.032, 0], [Math.PI / 2, 0, 0]);

  // Stacked heel block at rear (-Z)
  const heelShape = new THREE.Shape();
  heelShape.moveTo(-0.15, -0.14);
  heelShape.lineTo(0.15, -0.14);
  heelShape.quadraticCurveTo(0.17, -0.28, 0.155, -0.40);
  heelShape.quadraticCurveTo(0.0, -0.46, -0.155, -0.40);
  heelShape.quadraticCurveTo(-0.17, -0.28, -0.15, -0.14);
  const heelGeo = makeExtrudedShape(heelShape, {
    depth: 0.085,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  addMesh(root, heelGeo, palette.darkSteel, [0, 0.052, -0.295], [Math.PI / 2, 0, 0]);

  // Midsole welt platform + gold welt stitching trim
  const weltGeo = makeExtrudedShape(soleShape, {
    depth: 0.025,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 24,
  });
  addMesh(root, weltGeo, palette.darkSteel, [0, 0.095, 0], [Math.PI / 2, 0, 0], [0.97, 0.97, 1]);
  addMesh(root, weltGeo, palette.gold, [0, 0.115, 0], [Math.PI / 2, 0, 0], [0.94, 0.94, 0.65]);

  // Curved bulbous toe box & sloping vamp (Lathe + sculpted sphere)
  addMesh(
    root,
    new THREE.SphereGeometry(0.185, 24, 18),
    palette.silver,
    [0, 0.195, 0.255],
    [0.08, 0, 0],
    [1.0, 0.72, 1.24],
  );
  // Reinforced brushed-steel toe cap overlay
  addMesh(
    root,
    new THREE.SphereGeometry(0.188, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    palette.brushedSteel,
    [0, 0.185, 0.29],
    [Math.PI / 2 + 0.18, 0, 0],
    [0.98, 1.04, 0.72],
  );
  // Instep bridge connecting toe box to ankle shaft
  addMesh(
    root,
    new THREE.CylinderGeometry(0.14, 0.165, 0.30, 20),
    palette.silver,
    [0, 0.255, 0.06],
    [Math.PI / 2.6, 0, 0],
    [1.0, 1, 0.85],
  );

  // Vertical contoured ankle shaft (LatheGeometry with waist & flared top)
  const shaftProfile = [
    [0.168, 0.0],
    [0.16, 0.12],
    [0.148, 0.28],
    [0.155, 0.44],
    [0.168, 0.58],
    [0.162, 0.61],
    [0.135, 0.61],
    [0.135, 0.50],
  ];
  addMesh(
    root,
    makeLathe(shaftProfile, 36),
    palette.silver,
    [0, 0.125, -0.17],
    [-0.04, 0, 0],
    [0.95, 1, 1.15],
  );

  // Reinforced heel counter patch at back
  addMesh(
    root,
    new THREE.CylinderGeometry(0.16, 0.175, 0.23, 20, 1, false, Math.PI * 0.65, Math.PI * 0.7),
    palette.brushedSteel,
    [0, 0.22, -0.205],
    [0, 0, 0],
    [0.98, 1, 1.08],
  );

  // Sculpted front boot tongue recessed inside lace throat
  addMesh(
    root,
    new THREE.CylinderGeometry(0.088, 0.105, 0.46, 16, 1, false, -0.55, 1.1),
    palette.darkSteel,
    [0, 0.44, -0.055],
    [-0.22, 0, 0],
  );

  // Horizontal enameled cuff collar band wrapping upper ankle
  addMesh(
    root,
    new THREE.TorusGeometry(0.162, 0.025, 12, 32),
    palette.enamelAccent,
    [0, 0.71, -0.19],
    [Math.PI / 2 - 0.04, 0, 0],
    [0.96, 1.15, 1],
  );

  // Pull tab loop at back top edge of ankle shaft (TubeGeometry)
  const pullTabPts = [
    [0, 0.68, -0.365],
    [0, 0.77, -0.415],
    [0, 0.81, -0.39],
    [0, 0.76, -0.345],
    [0, 0.69, -0.345],
  ];
  addMesh(root, makeTube(pullTabPts, 0.017, 20, 10), palette.enamelAccent);
  addMesh(root, new THREE.SphereGeometry(0.016, 10, 10), palette.gold, [0, 0.695, -0.375]);

  // Horizontal enameled lace accent bars + silver toroidal lace eyelets along front throat
  const laceRows = 5;
  for (let i = 0; i < laceRows; i++) {
    const t = i / (laceRows - 1);
    const ly = 0.30 + t * 0.34;
    const lz = 0.055 - t * 0.082;
    const halfSpan = 0.072 - t * 0.004;

    // Horizontal enameled lace bar bridging left & right lace flaps
    addMesh(
      root,
      new THREE.CylinderGeometry(0.012, 0.012, halfSpan * 2.0, 10),
      palette.enamelAccent,
      [0, ly, lz + 0.014],
      [0, 0, Math.PI / 2],
    );

    // Pair of silver lace eyelets (gold speed-hook rings on top 2 rows)
    const eyeletMat = i >= 3 ? palette.gold : palette.silver;
    for (let side of [-1, 1]) {
      addMesh(
        root,
        new THREE.TorusGeometry(0.018, 0.006, 8, 16),
        eyeletMat,
        [side * halfSpan, ly, lz + 0.006],
        [0, side * 0.35, 0],
      );
    }
  }

  return root;
}

async function main() {
  const palette = createPbrPalette(0x3b82f6);
  const builders = [
    ['token-top-hat.glb', buildTopHat],
    ['token-racecar.glb', buildRacecar],
    ['token-battleship.glb', buildBattleship],
    ['token-scottie-dog.glb', buildScottieDog],
    ['token-thimble.glb', buildThimble],
    ['token-boot.glb', buildBoot],
  ];

  const results = [];
  for (const [fileName, buildFn] of builders) {
    const group = buildFn(palette);
    ensureUnitNormals(group);
    const summary = await exportAndVerifyGlb(group, fileName, 1.0);
    results.push(summary);
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
