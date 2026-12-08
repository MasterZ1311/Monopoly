import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  addMesh,
  createPbrPalette,
  exportAndVerifyGlb,
  makeExtrudedShape,
  makeSpokedWheelGroup,
} from './glbToolkit.mjs';

/**
 * Creates a beveled box geometry with safe radius clamping so no plain un-beveled cubes exist.
 */
function bBox(w, h, d, radius = 0.012, segments = 1) {
  const safeRadius = Math.min(radius, Math.min(w, h, d) * 0.42);
  const geo = new RoundedBoxGeometry(w, h, d, segments, Math.max(0.001, safeRadius));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an octagonal beveled prism lying flat on the XZ plane.
 */
function makeOctagonPrism(radius, height, bevel = 0.012) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const safeBevel = Math.min(bevel, height * 0.35, radius * 0.15);
  const geo = makeExtrudedShape(shape, {
    depth: Math.max(0.01, height - safeBevel * 2),
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Creates a beveled triangular gable prism spanning along the Z axis.
 */
function makeGablePrism(width, height, depth, bevel = 0.008) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const safeBevel = Math.min(bevel, depth * 0.25, height * 0.15);
  return makeExtrudedShape(shape, {
    depth: Math.max(0.01, depth - safeBevel * 2),
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
  });
}

/**
 * Creates a tapered 4-sided mansard / hipped frustum prism via ExtrudeGeometry or CylinderGeometry(4).
 */
function makeMansardRoof(bottomW, bottomD, topW, topD, height) {
  const rBottom = Math.SQRT1_2;
  const geo = new THREE.CylinderGeometry(rBottom, rBottom, height, 4, 1);
  geo.rotateY(Math.PI / 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y > 0 ? 1 : 0;
    const sx = t ? topW : bottomW;
    const sz = t ? topD : bottomD;
    pos.setX(i, pos.getX(i) * sx);
    pos.setZ(i, pos.getZ(i) * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

const windowGeoCache = new Map();

function getCachedBox(w, h, d, r) {
  const key = `${w.toFixed(4)}_${h.toFixed(4)}_${d.toFixed(4)}_${r.toFixed(4)}`;
  let geo = windowGeoCache.get(key);
  if (!geo) {
    geo = bBox(w, h, d, r, 1);
    windowGeoCache.set(key, geo);
  }
  return geo;
}

/**
 * Adds a recessed window bay with frame, sill, glowing pane, and cross mullions.
 */
function addFramedWindow(parent, { pos, rotY = 0, w = 0.11, h = 0.13, frameMat, paneMat, sillMat, cross = true }) {
  const grp = new THREE.Group();
  grp.position.set(pos[0], pos[1], pos[2]);
  grp.rotation.y = rotY;

  const frameThick = 0.014;
  const frameDepth = 0.026;

  // Outer perimeter rails
  addMesh(grp, getCachedBox(w, frameThick, frameDepth, 0.003), frameMat, [0, h / 2 - frameThick / 2, 0]);
  addMesh(grp, getCachedBox(w, frameThick, frameDepth, 0.003), frameMat, [0, -h / 2 + frameThick / 2, 0]);
  addMesh(grp, getCachedBox(frameThick, h, frameDepth, 0.003), frameMat, [-w / 2 + frameThick / 2, 0, 0]);
  addMesh(grp, getCachedBox(frameThick, h, frameDepth, 0.003), frameMat, [w / 2 - frameThick / 2, 0, 0]);

  // Projecting sill
  addMesh(grp, getCachedBox(w + 0.024, 0.016, frameDepth + 0.018, 0.004), sillMat ?? frameMat, [0, -h / 2 - 0.004, 0.006]);

  // Recessed glowing pane
  addMesh(grp, getCachedBox(w - frameThick * 1.4, h - frameThick * 1.4, 0.012, 0.003), paneMat, [0, 0, -0.005]);

  // Mullions
  if (cross) {
    addMesh(grp, getCachedBox(0.009, h - frameThick, 0.018, 0.002), frameMat, [0, 0, 0.002]);
    addMesh(grp, getCachedBox(w - frameThick, 0.009, 0.018, 0.002), frameMat, [0, 0.008, 0.002]);
  } else {
    addMesh(grp, getCachedBox(0.009, h - frameThick, 0.018, 0.002), frameMat, [0, 0, 0.002]);
  }

  parent.add(grp);
  return grp;
}

/**
 * 1. Classic Monopoly suburban home (house.glb)
 */
function buildHouse(mat) {
  const root = new THREE.Group();
  root.name = 'House';

  // Stone foundation plinth
  addMesh(root, bBox(0.84, 0.055, 0.74, 0.012), mat.stonePlinth, [0, 0.0275, -0.02]);
  addMesh(root, bBox(0.78, 0.04, 0.66, 0.01), mat.stonePlinth, [0, 0.07, -0.02]);

  // Front porch pad & steps
  addMesh(root, bBox(0.36, 0.055, 0.20, 0.01), mat.stonePlinth, [0, 0.062, 0.37]);
  addMesh(root, bBox(0.28, 0.032, 0.09, 0.007), mat.stonePlinth, [0, 0.016, 0.49]);
  addMesh(root, bBox(0.28, 0.032, 0.07, 0.007), mat.stonePlinth, [0, 0.048, 0.45]);

  // Emerald enamel beveled main walls
  addMesh(root, bBox(0.70, 0.36, 0.56, 0.018), mat.emeraldEnamel, [0, 0.27, -0.02]);

  // Corner stone quoins / trim pilasters
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(root, bBox(0.055, 0.36, 0.055, 0.01), mat.stonePlinth, [sx * 0.33, 0.27, -0.02 + sz * 0.26]);
    }
  }

  // Gable attic wall prism
  const gableH = 0.25;
  {
    const gShape = new THREE.Shape();
    gShape.moveTo(-0.34, 0);
    gShape.lineTo(0.34, 0);
    gShape.lineTo(0, gableH);
    gShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gShape, {
      depth: 0.53,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    gGeo.translate(0, 0, -0.53 / 2);
    gGeo.computeVertexNormals();
    addMesh(root, gGeo, mat.emeraldEnamel, [0, 0.445, -0.02]);
  }

  // Overhanging dark gable/pitched roof + ridge beam
  const roofRise = 0.26;
  const roofRun = 0.35;
  const roofAngle = Math.atan2(roofRise, roofRun);
  const slopeLen = Math.hypot(roofRise, roofRun) + 0.095; // generous eave overhang
  const roofPeakY = 0.445 + gableH + 0.025;

  for (const side of [-1, 1]) {
    const cx = side * (slopeLen * 0.5 - 0.02) * Math.cos(roofAngle);
    const cy = roofPeakY - (slopeLen * 0.5 - 0.02) * Math.sin(roofAngle);
    addMesh(
      root,
      bBox(slopeLen, 0.042, 0.69, 0.01),
      mat.darkSteel,
      [cx, cy, -0.02],
      [0, 0, -side * roofAngle],
    );
    // Fascia trim strip along lower eave
    const ex = side * (slopeLen - 0.025) * Math.cos(roofAngle);
    const ey = roofPeakY - (slopeLen - 0.025) * Math.sin(roofAngle);
    addMesh(
      root,
      bBox(0.025, 0.046, 0.70, 0.006),
      mat.stonePlinth,
      [ex, ey - 0.005, -0.02],
      [0, 0, -side * roofAngle],
    );
  }

  // Ridge beam + end caps
  addMesh(root, bBox(0.068, 0.052, 0.72, 0.012), mat.darkWood, [0, roofPeakY + 0.012, -0.02]);

  // Stone chimney stack + corbel cap + copper flues
  addMesh(root, bBox(0.125, 0.42, 0.125, 0.012), mat.stonePlinth, [0.21, 0.62, -0.14]);
  addMesh(root, bBox(0.155, 0.042, 0.155, 0.009), mat.stonePlinth, [0.21, 0.83, -0.14]);
  addMesh(root, new THREE.CylinderGeometry(0.022, 0.025, 0.05, 12), mat.copper, [0.21, 0.87, -0.165]);
  addMesh(root, new THREE.CylinderGeometry(0.022, 0.025, 0.05, 12), mat.copper, [0.21, 0.87, -0.115]);

  // Front porch roof canopy & columns
  addMesh(root, bBox(0.34, 0.032, 0.22, 0.008), mat.darkSteel, [0, 0.355, 0.36], [0.18, 0, 0]);
  for (const sx of [-1, 1]) {
    addMesh(root, new THREE.CylinderGeometry(0.018, 0.022, 0.25, 12), mat.stonePlinth, [sx * 0.135, 0.215, 0.44]);
    addMesh(root, bBox(0.052, 0.022, 0.052, 0.005), mat.stonePlinth, [sx * 0.135, 0.098, 0.44]);
    addMesh(root, bBox(0.052, 0.02, 0.052, 0.005), mat.stonePlinth, [sx * 0.135, 0.335, 0.44]);
  }

  // Paneled front door + frame + gold handle
  addMesh(root, bBox(0.165, 0.255, 0.036, 0.008), mat.stonePlinth, [0, 0.217, 0.265]);
  addMesh(root, bBox(0.125, 0.232, 0.028, 0.006), mat.darkWood, [0, 0.208, 0.273]);
  // Raised wood panels on door
  for (const px of [-0.028, 0.028]) {
    addMesh(root, bBox(0.042, 0.075, 0.012, 0.003), mat.darkWood, [px, 0.26, 0.285]);
    addMesh(root, bBox(0.042, 0.075, 0.012, 0.003), mat.darkWood, [px, 0.16, 0.285]);
  }
  addMesh(root, bBox(0.12, 0.025, 0.01, 0.002), mat.gold, [0, 0.105, 0.286]);
  addMesh(root, new THREE.SphereGeometry(0.011, 10, 10), mat.gold, [0.042, 0.205, 0.294]);

  // WarmGlow framed windows (front flanking, sides, rear, and gable attic windows)
  for (const sx of [-1, 1]) {
    addFramedWindow(root, {
      pos: [sx * 0.21, 0.27, 0.265],
      w: 0.115,
      h: 0.135,
      frameMat: mat.stonePlinth,
      paneMat: mat.warmGlow,
    });
    addFramedWindow(root, {
      pos: [sx * 0.18, 0.27, -0.305],
      rotY: Math.PI,
      w: 0.12,
      h: 0.135,
      frameMat: mat.stonePlinth,
      paneMat: mat.warmGlow,
    });
  }
  for (const side of [-1, 1]) {
    for (const wz of [-0.15, 0.11]) {
      addFramedWindow(root, {
        pos: [side * 0.355, 0.27, wz],
        rotY: side * (Math.PI / 2),
        w: 0.115,
        h: 0.135,
        frameMat: mat.stonePlinth,
        paneMat: mat.warmGlow,
      });
    }
  }
  // Gable attic circular/framed windows front & back
  for (const sz of [1, -1]) {
    addMesh(
      root,
      new THREE.TorusGeometry(0.046, 0.01, 10, 20),
      mat.stonePlinth,
      [0, 0.56, -0.02 + sz * 0.275],
    );
    addMesh(
      root,
      new THREE.CylinderGeometry(0.04, 0.04, 0.015, 18),
      mat.warmGlow,
      [0, 0.56, -0.02 + sz * 0.272],
      [Math.PI / 2, 0, 0],
    );
  }

  return root;
}

/**
 * 2. Grand Monopoly luxury hotel (hotel.glb)
 */
function buildHotel(mat) {
  const root = new THREE.Group();
  root.name = 'Hotel';

  // Stepped stone podium & grand entrance stairs
  addMesh(root, bBox(0.92, 0.055, 0.86, 0.014), mat.stonePlinth, [0, 0.0275, 0]);
  addMesh(root, bBox(0.84, 0.17, 0.78, 0.018), mat.stonePlinth, [0, 0.14, 0]);
  // Gold podium cornice band
  addMesh(root, bBox(0.87, 0.026, 0.81, 0.006), mat.gold, [0, 0.235, 0]);

  // Grand front stairs
  addMesh(root, bBox(0.40, 0.026, 0.10, 0.006), mat.stonePlinth, [0, 0.013, 0.45]);
  addMesh(root, bBox(0.36, 0.026, 0.075, 0.006), mat.stonePlinth, [0, 0.039, 0.42]);

  // Recessed lobby doors + warmGlow vestibule + crimson entrance awning
  addMesh(root, bBox(0.28, 0.145, 0.04, 0.008), mat.darkSteel, [0, 0.13, 0.378]);
  addMesh(root, bBox(0.22, 0.125, 0.02, 0.004), mat.warmGlow, [0, 0.125, 0.372]);
  addMesh(root, bBox(0.11, 0.12, 0.022, 0.004), mat.glassCyan, [-0.055, 0.125, 0.386]);
  addMesh(root, bBox(0.11, 0.12, 0.022, 0.004), mat.glassCyan, [0.055, 0.125, 0.386]);
  addMesh(root, bBox(0.015, 0.125, 0.028, 0.003), mat.gold, [0, 0.125, 0.39]);

  // Crimson entrance awning + gold trim + support columns
  addMesh(root, bBox(0.36, 0.038, 0.21, 0.012), mat.crimsonEnamel, [0, 0.205, 0.465], [0.12, 0, 0]);
  addMesh(root, bBox(0.37, 0.018, 0.025, 0.005), mat.gold, [0, 0.188, 0.562]);
  for (const sx of [-1, 1]) {
    addMesh(root, new THREE.CylinderGeometry(0.013, 0.016, 0.15, 12), mat.gold, [sx * 0.145, 0.125, 0.535]);
    addMesh(root, bBox(0.04, 0.02, 0.04, 0.005), mat.stonePlinth, [sx * 0.145, 0.055, 0.535]);
  }

  // Ground podium side & rear windows
  for (const sx of [-0.26, 0.26]) {
    addFramedWindow(root, { pos: [sx, 0.145, 0.392], w: 0.12, h: 0.10, frameMat: mat.gold, paneMat: mat.warmGlow, cross: false });
    addFramedWindow(root, { pos: [sx, 0.145, -0.392], rotY: Math.PI, w: 0.12, h: 0.10, frameMat: mat.gold, paneMat: mat.warmGlow, cross: false });
  }
  addFramedWindow(root, { pos: [0, 0.145, -0.392], rotY: Math.PI, w: 0.14, h: 0.10, frameMat: mat.gold, paneMat: mat.warmGlow, cross: true });
  for (const side of [-1, 1]) {
    for (const wz of [-0.22, 0, 0.22]) {
      addFramedWindow(root, { pos: [side * 0.422, 0.145, wz], rotY: side * (Math.PI / 2), w: 0.12, h: 0.10, frameMat: mat.gold, paneMat: mat.warmGlow, cross: false });
    }
  }

  // Multi-story crimsonEnamel tower body (3 upper stories)
  addMesh(root, bBox(0.76, 0.52, 0.70, 0.02), mat.crimsonEnamel, [0, 0.508, 0]);

  // Corner stone pilasters
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(root, bBox(0.065, 0.52, 0.065, 0.01), mat.stonePlinth, [sx * 0.355, 0.508, sz * 0.325]);
    }
  }

  // Gold belt-course cornice bands & top crown cornice
  addMesh(root, bBox(0.79, 0.022, 0.73, 0.006), mat.gold, [0, 0.415, 0]);
  addMesh(root, bBox(0.79, 0.022, 0.73, 0.006), mat.gold, [0, 0.59, 0]);
  addMesh(root, bBox(0.83, 0.036, 0.77, 0.01), mat.stonePlinth, [0, 0.775, 0]);
  addMesh(root, bBox(0.855, 0.022, 0.795, 0.006), mat.gold, [0, 0.80, 0]);

  // Recessed warmGlow window bays on all 4 facades (3 floors x 3 bays)
  const floorYs = [0.33, 0.505, 0.68];
  const frontCols = [-0.21, 0, 0.21];
  const sideCols = [-0.19, 0, 0.19];

  for (const fy of floorYs) {
    for (const cx of frontCols) {
      addFramedWindow(root, {
        pos: [cx, fy, 0.352],
        w: 0.115,
        h: 0.115,
        frameMat: mat.stonePlinth,
        paneMat: mat.warmGlow,
        sillMat: mat.gold,
      });
      addFramedWindow(root, {
        pos: [cx, fy, -0.352],
        rotY: Math.PI,
        w: 0.115,
        h: 0.115,
        frameMat: mat.stonePlinth,
        paneMat: mat.warmGlow,
        sillMat: mat.gold,
      });
    }
    for (const cz of sideCols) {
      for (const side of [-1, 1]) {
        addFramedWindow(root, {
          pos: [side * 0.382, fy, cz],
          rotY: side * (Math.PI / 2),
          w: 0.11,
          h: 0.115,
          frameMat: mat.stonePlinth,
          paneMat: mat.warmGlow,
          sillMat: mat.gold,
        });
      }
    }
  }

  // Mansard / hipped penthouse roof
  addMesh(root, makeMansardRoof(0.78, 0.72, 0.50, 0.44, 0.155), mat.darkSteel, [0, 0.888, 0]);
  // Gold penthouse roof crest trim
  addMesh(root, bBox(0.52, 0.025, 0.46, 0.008), mat.gold, [0, 0.972, 0]);
  // Penthouse upper hip cap
  addMesh(root, makeMansardRoof(0.46, 0.40, 0.18, 0.16, 0.075), mat.crimsonEnamel, [0, 1.02, 0]);

  // Dormer windows on all 4 mansard slopes
  for (const sz of [-1, 1]) {
    addMesh(root, bBox(0.14, 0.085, 0.07, 0.008), mat.crimsonEnamel, [0, 0.885, sz * 0.325]);
    addFramedWindow(root, {
      pos: [0, 0.885, sz * 0.355],
      rotY: sz < 0 ? Math.PI : 0,
      w: 0.095,
      h: 0.075,
      frameMat: mat.gold,
      paneMat: mat.warmGlow,
      cross: false,
    });
  }
  for (const sx of [-1, 1]) {
    addMesh(root, bBox(0.07, 0.085, 0.14, 0.008), mat.crimsonEnamel, [sx * 0.355, 0.885, 0]);
    addFramedWindow(root, {
      pos: [sx * 0.385, 0.885, 0],
      rotY: sx * (Math.PI / 2),
      w: 0.095,
      h: 0.075,
      frameMat: mat.gold,
      paneMat: mat.warmGlow,
      cross: false,
    });
  }

  // Gold crown finial (tiered octagonal pedestal + lathed spire + orb)
  addMesh(root, makeOctagonPrism(0.09, 0.032, 0.006), mat.gold, [0, 1.072, 0]);
  const finialPts = [
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.048, 0.02),
    new THREE.Vector2(0.024, 0.045),
    new THREE.Vector2(0.032, 0.07),
    new THREE.Vector2(0.012, 0.115),
    new THREE.Vector2(0.001, 0.155),
  ];
  addMesh(root, new THREE.LatheGeometry(finialPts, 16), mat.gold, [0, 1.088, 0]);
  addMesh(root, new THREE.SphereGeometry(0.022, 14, 14), mat.warmGlow, [0, 1.185, 0]);

  return root;
}

/**
 * Helper for skyscraper curtain-wall tier with silver vertical mullions & horizontal spandrel bands.
 */
function addCurtainWallTier(parent, { yBottom, height, width, depth, spandrelCount, mullionCount, mat }) {
  const grp = new THREE.Group();
  const yCenter = yBottom + height / 2;

  // Core cyan glass curtain volume
  addMesh(grp, bBox(width - 0.02, height, depth - 0.02, 0.014), mat.glassCyan, [0, yCenter, 0]);

  // Subtle internal warmGlow core light plates
  addMesh(grp, bBox(width - 0.08, height - 0.04, depth - 0.08, 0.01), mat.warmGlow, [0, yCenter, 0]);

  // Corner Art-Deco stone/darkSteel piers
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(grp, bBox(0.046, height + 0.01, 0.046, 0.008), mat.darkSteel, [
        sx * (width / 2 - 0.018),
        yCenter,
        sz * (depth / 2 - 0.018),
      ]);
    }
  }

  // Silver horizontal spandrel bands
  for (let i = 1; i <= spandrelCount; i++) {
    const sy = yBottom + (i / (spandrelCount + 1)) * height;
    addMesh(grp, bBox(width + 0.008, 0.02, depth + 0.008, 0.005), mat.silver, [0, sy, 0]);
  }

  // Silver vertical mullions on all 4 facades
  for (let m = 0; m < mullionCount; m++) {
    const t = (m + 1) / (mullionCount + 1) - 0.5;
    const ox = t * (width - 0.09);
    const oz = t * (depth - 0.09);
    for (const s of [-1, 1]) {
      addMesh(grp, bBox(0.014, height, 0.016, 0.003), mat.silver, [ox, yCenter, s * (depth / 2 - 0.005)]);
      addMesh(grp, bBox(0.016, height, 0.014, 0.003), mat.silver, [s * (width / 2 - 0.005), yCenter, oz]);
    }
  }

  // Setback parapet cap
  addMesh(grp, bBox(width + 0.024, 0.026, depth + 0.024, 0.006), mat.stonePlinth, [0, yBottom + height + 0.008, 0]);

  parent.add(grp);
}

/**
 * 3. Mega VIP Art-Deco/modern tower (skyscraper.glb)
 */
function buildSkyscraper(mat) {
  const root = new THREE.Group();
  root.name = 'Skyscraper';

  // Stepped stone plaza & recessed darkSteel lobby podium
  addMesh(root, bBox(0.84, 0.055, 0.84, 0.015), mat.stonePlinth, [0, 0.0275, 0]);
  addMesh(root, bBox(0.76, 0.035, 0.76, 0.012), mat.stonePlinth, [0, 0.072, 0]);

  // Recessed lobby core (darkSteel + glassCyan + warmGlow lobby glazing)
  addMesh(root, bBox(0.64, 0.21, 0.64, 0.014), mat.darkSteel, [0, 0.19, 0]);
  addMesh(root, bBox(0.655, 0.15, 0.655, 0.01), mat.glassCyan, [0, 0.18, 0]);
  addMesh(root, bBox(0.24, 0.14, 0.665, 0.008), mat.warmGlow, [0, 0.175, 0]);
  addMesh(root, bBox(0.665, 0.14, 0.24, 0.008), mat.warmGlow, [0, 0.175, 0]);

  // Perimeter stone Art-Deco colonnade piers around lobby podium
  const pierOffsets = [-0.31, -0.155, 0.155, 0.31];
  for (const p of pierOffsets) {
    for (const s of [-1, 1]) {
      addMesh(root, bBox(0.052, 0.22, 0.052, 0.009), mat.stonePlinth, [p, 0.195, s * 0.345]);
      addMesh(root, bBox(0.052, 0.22, 0.052, 0.009), mat.stonePlinth, [s * 0.345, 0.195, p]);
    }
  }
  // Podium entrance marquee at front (+Z)
  addMesh(root, bBox(0.26, 0.032, 0.11, 0.008), mat.gold, [0, 0.245, 0.40]);
  addMesh(root, bBox(0.23, 0.012, 0.08, 0.004), mat.warmGlow, [0, 0.228, 0.40]);

  // Podium stone + gold setback cornice
  addMesh(root, bBox(0.76, 0.036, 0.76, 0.01), mat.stonePlinth, [0, 0.315, 0]);
  addMesh(root, bBox(0.72, 0.018, 0.72, 0.005), mat.gold, [0, 0.34, 0]);

  // 3 stepped glassCyan curtain-wall tiers
  addCurtainWallTier(root, {
    yBottom: 0.35,
    height: 0.44,
    width: 0.62,
    depth: 0.62,
    spandrelCount: 4,
    mullionCount: 5,
    mat,
  });

  addCurtainWallTier(root, {
    yBottom: 0.80,
    height: 0.38,
    width: 0.48,
    depth: 0.48,
    spandrelCount: 3,
    mullionCount: 4,
    mat,
  });

  addCurtainWallTier(root, {
    yBottom: 1.19,
    height: 0.30,
    width: 0.34,
    depth: 0.34,
    spandrelCount: 2,
    mullionCount: 3,
    mat,
  });

  // Gold penthouse crown ring & Art-Deco crown parapet
  addMesh(root, makeOctagonPrism(0.20, 0.075, 0.01), mat.darkSteel, [0, 1.535, 0]);
  addMesh(root, new THREE.TorusGeometry(0.185, 0.02, 12, 24), mat.gold, [0, 1.545, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, makeOctagonPrism(0.165, 0.035, 0.006), mat.warmGlow, [0, 1.585, 0]);

  // 8 vertical gold Art-Deco crown fins around penthouse
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addMesh(
      root,
      bBox(0.022, 0.11, 0.045, 0.005),
      mat.gold,
      [Math.cos(a) * 0.175, 1.555, Math.sin(a) * 0.175],
      [0, -a + Math.PI / 2, 0],
    );
  }

  // Penthouse upper cap + gold spire collar
  addMesh(root, makeOctagonPrism(0.13, 0.05, 0.008), mat.darkSteel, [0, 1.625, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.055, 0.085, 0.055, 16), mat.gold, [0, 1.675, 0]);

  // Tall silver spire antenna
  addMesh(root, new THREE.CylinderGeometry(0.032, 0.048, 0.13, 14), mat.silver, [0, 1.765, 0]);
  addMesh(root, new THREE.TorusGeometry(0.055, 0.008, 10, 20), mat.gold, [0, 1.80, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.018, 0.03, 0.14, 12), mat.silver, [0, 1.90, 0]);
  addMesh(root, new THREE.TorusGeometry(0.036, 0.006, 8, 18), mat.silver, [0, 1.94, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.007, 0.015, 0.14, 10), mat.silver, [0, 2.04, 0]);
  addMesh(root, new THREE.SphereGeometry(0.018, 12, 12), mat.warmGlow, [0, 2.115, 0]);

  return root;
}

/**
 * Creates a thick extruded arch rib for the transit depot barrel vault.
 */
function makeArchRibGeometry(innerR, outerR, depth) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI, false);
  shape.lineTo(-innerR, 0);
  shape.absarc(0, 0, innerR, Math.PI, 0, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the front copper/gold gabled clock portal facade with arched train cutout.
 */
function makeClockGableGeometry(width, sideH, peakH, archR, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-archR, 0);
  shape.lineTo(-archR, 0.04);
  shape.absarc(0, 0.04, archR, Math.PI, 0, true);
  shape.lineTo(archR, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, sideH);
  shape.lineTo(0, peakH);
  shape.lineTo(-width / 2, sideH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 4. Mega Transit Hub terminal (transit-depot.glb)
 */
function buildTransitDepot(mat) {
  const root = new THREE.Group();
  root.name = 'TransitDepot';

  // Beveled concrete/stone platform base
  addMesh(root, bBox(0.88, 0.07, 1.12, 0.016), mat.stonePlinth, [0, 0.035, 0]);
  // Recessed central rail ballast trough
  addMesh(root, bBox(0.38, 0.02, 1.13, 0.005), mat.darkSteel, [0, 0.072, 0]);

  // Left & right raised passenger boarding platforms + gold edge safety strips
  for (const sx of [-1, 1]) {
    addMesh(root, bBox(0.22, 0.055, 1.06, 0.012), mat.stonePlinth, [sx * 0.315, 0.095, 0]);
    addMesh(root, bBox(0.022, 0.012, 1.05, 0.004), mat.gold, [sx * 0.214, 0.12, 0]);
    // Platform benches
    for (const bz of [-0.22, 0.12]) {
      addMesh(root, bBox(0.055, 0.022, 0.12, 0.005), mat.darkWood, [sx * 0.33, 0.145, bz]);
      addMesh(root, bBox(0.045, 0.025, 0.11, 0.004), mat.darkSteel, [sx * 0.33, 0.13, bz]);
    }
  }

  // Twin steel rail tracks + sleepers running along Z
  const trackCenters = [-0.095, 0.095];
  for (const tx of trackCenters) {
    // Sleepers
    for (let z = -0.50; z <= 0.501; z += 0.083) {
      addMesh(root, bBox(0.145, 0.016, 0.032, 0.004), mat.darkWood, [tx, 0.086, z]);
    }
    // Steel rails
    for (const rx of [-0.045, 0.045]) {
      addMesh(root, bBox(0.014, 0.022, 1.11, 0.003), mat.silver, [tx + rx, 0.102, 0]);
    }
  }

  // Barrel-vault glassCyan train shed canopy (thick extruded arch shell)
  const vaultCenterY = 0.21;
  const vaultZ = -0.04;
  addMesh(root, makeArchRibGeometry(0.345, 0.365, 0.80), mat.glassCyan, [0, vaultCenterY, vaultZ]);

  // Arched darkSteel structural trusses + support columns along the barrel vault
  const trussZs = [-0.42, -0.23, -0.04, 0.15, 0.34];
  for (const tz of trussZs) {
    addMesh(root, makeArchRibGeometry(0.335, 0.388, 0.034), mat.darkSteel, [0, vaultCenterY, tz]);
    // Vertical steel columns down to boarding platforms
    for (const sx of [-1, 1]) {
      addMesh(root, bBox(0.042, 0.13, 0.042, 0.007), mat.darkSteel, [sx * 0.362, 0.155, tz]);
      addMesh(root, bBox(0.058, 0.025, 0.058, 0.005), mat.stonePlinth, [sx * 0.362, 0.128, tz]);
    }
  }

  // Longitudinal steel purlin bars along the curved canopy
  for (const aDeg of [35, 65, 90, 115, 145]) {
    const a = (aDeg * Math.PI) / 180;
    const px = Math.cos(a) * 0.378;
    const py = vaultCenterY + Math.sin(a) * 0.378;
    addMesh(
      root,
      new THREE.CylinderGeometry(0.01, 0.01, 0.84, 8),
      mat.darkSteel,
      [px, py, vaultZ],
      [Math.PI / 2, 0, 0],
    );
  }

  // Rooftop skylight monitor ridge
  addMesh(root, bBox(0.11, 0.038, 0.72, 0.008), mat.darkSteel, [0, vaultCenterY + 0.39, vaultZ]);
  addMesh(root, bBox(0.08, 0.024, 0.68, 0.006), mat.warmGlow, [0, vaultCenterY + 0.405, vaultZ]);

  // Copper/gold front clock gable portal (+Z) & matching rear portal (-Z)
  const frontZ = 0.40;
  addMesh(root, makeClockGableGeometry(0.84, 0.36, 0.61, 0.25, 0.075), mat.copper, [0, 0.09, frontZ]);

  // Stone portal flanking piers
  for (const sx of [-1, 1]) {
    addMesh(root, bBox(0.095, 0.37, 0.11, 0.012), mat.stonePlinth, [sx * 0.375, 0.265, frontZ]);
    addMesh(root, bBox(0.115, 0.035, 0.13, 0.008), mat.gold, [sx * 0.375, 0.455, frontZ]);
  }

  // Gold gable cornice slopes & arch trim
  const gableSlopeAngle = Math.atan2(0.61 - 0.36, 0.42);
  const gableSlopeLen = Math.hypot(0.61 - 0.36, 0.42) + 0.05;
  for (const sx of [-1, 1]) {
    addMesh(
      root,
      bBox(gableSlopeLen, 0.032, 0.105, 0.008),
      mat.gold,
      [sx * 0.215, 0.578, frontZ],
      [0, 0, -sx * gableSlopeAngle],
    );
  }
  // Gold crown crest at gable peak
  addMesh(root, makeOctagonPrism(0.048, 0.03, 0.006), mat.gold, [0, 0.72, frontZ]);

  // Gold archivolt ring around front train tunnel
  addMesh(root, makeArchRibGeometry(0.245, 0.285, 0.095), mat.gold, [0, 0.13, frontZ]);

  // WarmGlow clock dial + gold bezel + darkSteel clock hands on front gable
  const clockY = 0.495;
  const clockZ = frontZ + 0.045;
  addMesh(root, new THREE.TorusGeometry(0.088, 0.015, 12, 28), mat.gold, [0, clockY, clockZ]);
  addMesh(
    root,
    new THREE.CylinderGeometry(0.082, 0.082, 0.02, 24),
    mat.warmGlow,
    [0, clockY, clockZ - 0.006],
    [Math.PI / 2, 0, 0],
  );
  // Clock hands & center pin
  addMesh(root, bBox(0.012, 0.056, 0.012, 0.002), mat.darkSteel, [0, clockY + 0.02, clockZ + 0.008]);
  addMesh(root, bBox(0.042, 0.01, 0.012, 0.002), mat.darkSteel, [0.018, clockY, clockZ + 0.01]);
  addMesh(root, new THREE.SphereGeometry(0.012, 10, 10), mat.gold, [0, clockY, clockZ + 0.012]);

  // Matching rear copper/gold portal arch at -Z
  const rearZ = -0.46;
  addMesh(root, makeClockGableGeometry(0.82, 0.34, 0.52, 0.25, 0.065), mat.copper, [0, 0.09, rearZ]);
  addMesh(root, makeArchRibGeometry(0.245, 0.28, 0.085), mat.gold, [0, 0.13, rearZ]);

  return root;
}

/**
 * Helper: Creates a beveled trapezoidal gold bullion ingot.
 */
function makeBullionIngotGeometry(w = 0.068, h = 0.028, d = 0.036) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w * 0.36, h);
  shape.lineTo(-w * 0.36, h);
  shape.closePath();
  return makeExtrudedShape(shape, {
    depth: d,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
}

/**
 * Helper: Creates a faceted Vault Crest emblem.
 */
function makeVaultCrest(mat, scale = 1.0) {
  const grp = new THREE.Group();
  const shield = new THREE.Shape();
  shield.moveTo(0, 0.075);
  shield.lineTo(0.06, 0.045);
  shield.lineTo(0.048, -0.04);
  shield.lineTo(0, -0.08);
  shield.lineTo(-0.048, -0.04);
  shield.lineTo(-0.06, 0.045);
  shield.closePath();

  addMesh(
    grp,
    makeExtrudedShape(shield, { depth: 0.018, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }),
    mat.gold,
  );
  // Central V-diamond jewel
  addMesh(grp, new THREE.OctahedronGeometry(0.026, 0), mat.gemBlue, [0, 0.005, 0.014], [0, 0, 0], [0.9, 1.2, 0.5]);
  grp.scale.setScalar(scale);
  return grp;
}

/**
 * 5. Monumental Central Mega Vault arena landmark (mega-vault.glb)
 */
function buildMegaVault(mat) {
  const root = new THREE.Group();
  root.name = 'MegaVault';

  // Heavy octagonal darkSteel plinth
  addMesh(root, makeOctagonPrism(0.56, 0.06, 0.014), mat.darkSteel, [0, 0.03, 0]);
  addMesh(root, makeOctagonPrism(0.50, 0.04, 0.01), mat.stonePlinth, [0, 0.075, 0]);
  addMesh(root, makeOctagonPrism(0.47, 0.022, 0.006), mat.darkSteel, [0, 0.098, 0]);

  // 8 gold corner bollards on octagonal plinth vertices
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bx = Math.cos(a) * 0.495;
    const bz = Math.sin(a) * 0.495;
    addMesh(root, new THREE.CylinderGeometry(0.026, 0.03, 0.02, 12), mat.darkSteel, [bx, 0.072, bz]);
    addMesh(root, new THREE.CylinderGeometry(0.019, 0.022, 0.085, 14), mat.gold, [bx, 0.122, bz]);
    addMesh(root, new THREE.SphereGeometry(0.02, 12, 10), mat.gold, [bx, 0.165, bz]);
  }

  // Chamfered brushedSteel vault chamber (armored bunker with open front portal cavity)
  const chFloorY = 0.11;
  const chHeight = 0.44;
  const chMidY = chFloorY + chHeight / 2;

  // Interior floor plate & warmGlow interior accent rim
  addMesh(root, makeOctagonPrism(0.36, 0.024, 0.006), mat.darkSteel, [0, chFloorY + 0.012, 0]);

  // Back wall & angled rear chamfered walls + side walls (thick beveled brushedSteel armor slabs)
  addMesh(root, bBox(0.36, chHeight, 0.09, 0.014), mat.brushedSteel, [0, chMidY, -0.30]);
  for (const sx of [-1, 1]) {
    // Side walls
    addMesh(root, bBox(0.09, chHeight, 0.34, 0.014), mat.brushedSteel, [sx * 0.30, chMidY, 0]);
    // Rear 45-deg chamfer walls
    addMesh(root, bBox(0.24, chHeight, 0.085, 0.014), mat.brushedSteel, [sx * 0.22, chMidY, -0.22], [0, sx * (Math.PI / 4), 0]);
    // Front 45-deg chamfer walls flanking the front vault portal
    addMesh(root, bBox(0.21, chHeight, 0.085, 0.014), mat.brushedSteel, [sx * 0.23, chMidY, 0.22], [0, -sx * (Math.PI / 4), 0]);
  }

  // Exterior darkSteel vertical armor ribs around the chamfered chamber
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    // Skip front center rib where vault portal sits
    if (Math.sin(a) > 0.7 && Math.abs(Math.cos(a)) < 0.5) continue;
    addMesh(
      root,
      bBox(0.048, chHeight + 0.015, 0.055, 0.008),
      mat.darkSteel,
      [Math.cos(a) * 0.345, chMidY, Math.sin(a) * 0.345],
      [0, -a + Math.PI / 2, 0],
    );
  }

  // Front circular vault portal bulkhead (ExtrudeGeometry with wide circular tunnel cutout)
  const portalR = 0.17;
  const portalCenterY = 0.315;
  {
    const fShape = new THREE.Shape();
    fShape.moveTo(-0.22, -0.205);
    fShape.lineTo(0.22, -0.205);
    fShape.lineTo(0.22, 0.235);
    fShape.lineTo(-0.22, 0.235);
    fShape.closePath();

    const hole = new THREE.Path();
    hole.absarc(0, 0, portalR, 0, Math.PI * 2, true);
    fShape.holes.push(hole);

    const pGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 32,
    });
    pGeo.translate(0, 0, -0.0425);
    pGeo.computeVertexNormals();
    addMesh(root, pGeo, mat.brushedSteel, [0, portalCenterY, 0.285]);
  }

  // Recessed darkSteel circular portal frame ring
  addMesh(root, new THREE.TorusGeometry(portalR + 0.012, 0.022, 14, 36), mat.darkSteel, [0, portalCenterY, 0.325]);
  addMesh(root, new THREE.TorusGeometry(portalR - 0.004, 0.009, 10, 32), mat.silver, [0, portalCenterY, 0.332]);

  // Stepped chamfered vault roof + armored ribs + central glowing cupola skylight
  addMesh(root, makeOctagonPrism(0.38, 0.05, 0.012), mat.darkSteel, [0, 0.565, 0]);
  addMesh(root, makeOctagonPrism(0.33, 0.048, 0.01), mat.brushedSteel, [0, 0.608, 0]);
  addMesh(root, makeOctagonPrism(0.22, 0.04, 0.008), mat.gold, [0, 0.646, 0]);
  addMesh(root, makeOctagonPrism(0.17, 0.036, 0.008), mat.glassCyan, [0, 0.674, 0]);
  // Interior ceiling warmGlow downlight inside the vault chamber
  addMesh(root, new THREE.CylinderGeometry(0.14, 0.16, 0.018, 16), mat.warmGlow, [0, 0.538, -0.02]);

  // Visible Gold Bullion Stack inside the chamber
  const bullionGrp = new THREE.Group();
  bullionGrp.position.set(0, chFloorY + 0.024, -0.02);
  addMesh(bullionGrp, bBox(0.26, 0.032, 0.18, 0.008), mat.darkSteel, [0, 0.016, 0]);
  const ingotGeo = makeBullionIngotGeometry(0.052, 0.024, 0.095);
  const rows = [
    { count: 4, y: 0.044, z: 0.01 },
    { count: 3, y: 0.068, z: 0.005 },
    { count: 2, y: 0.092, z: 0 },
    { count: 1, y: 0.116, z: -0.005 },
  ];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const ix = (i - (row.count - 1) / 2) * 0.056;
      addMesh(bullionGrp, ingotGeo, mat.gold, [ix, row.y, row.z]);
    }
  }
  root.add(bullionGrp);

  // Vault Crest inside back wall + proud Vault Crest above front portal
  const innerCrest = makeVaultCrest(mat, 0.95);
  innerCrest.position.set(0, 0.36, -0.225);
  root.add(innerCrest);

  const frontCrest = makeVaultCrest(mat, 0.85);
  frontCrest.position.set(0, 0.545, 0.345);
  root.add(frontCrest);

  // Heavy circular vault door swung open at ~60 deg on left crane hinges
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-portalR - 0.015, portalCenterY, 0.345);
  hingePivot.rotation.y = -1.04; // swung open ~60 deg so both wheel & bullion inside are clearly visible!

  // Heavy crane hinge arms & pins
  for (const hy of [-0.075, 0.075]) {
    addMesh(hingePivot, bBox(0.065, 0.028, 0.035, 0.006), mat.darkSteel, [0.02, hy, 0]);
    addMesh(hingePivot, new THREE.CylinderGeometry(0.013, 0.013, 0.05, 10), mat.gold, [-0.005, hy, 0]);
  }

  const doorCenterX = portalR + 0.015;
  const doorGrp = new THREE.Group();
  doorGrp.position.set(doorCenterX, 0, 0.01);

  // Thick cylindrical vault door drum
  addMesh(
    doorGrp,
    new THREE.CylinderGeometry(portalR - 0.008, portalR - 0.008, 0.062, 32),
    mat.brushedSteel,
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
  );
  // Outer beveled armor flange
  addMesh(doorGrp, new THREE.TorusGeometry(portalR - 0.014, 0.018, 12, 32), mat.darkSteel, [0, 0, 0.02]);
  addMesh(doorGrp, new THREE.TorusGeometry(portalR - 0.042, 0.008, 10, 28), mat.silver, [0, 0, 0.032]);

  // 8 perimeter steel locking bolts protruding radially around door rim
  for (let b = 0; b < 8; b++) {
    const ba = (b / 8) * Math.PI * 2;
    const bx = Math.cos(ba) * (portalR - 0.002);
    const by = Math.sin(ba) * (portalR - 0.002);
    addMesh(
      doorGrp,
      new THREE.CylinderGeometry(0.011, 0.011, 0.042, 10),
      mat.silver,
      [bx, by, 0],
      [0, 0, ba - Math.PI / 2],
    );
  }

  // 6-spoke gold locking wheel via makeSpokedWheelGroup (3 diametric bars = 6 radial spokes) + 6 rim grips
  const wheel = makeSpokedWheelGroup({
    radius: 0.105,
    tireTube: 0.015,
    spokes: 3,
    tireMat: mat.gold,
    rimMat: mat.gold,
    hubMat: mat.silver,
  });
  wheel.position.set(0, 0, 0.046);
  for (let g = 0; g < 6; g++) {
    const ga = (g / 6) * Math.PI * 2;
    addMesh(
      wheel,
      new THREE.CylinderGeometry(0.007, 0.009, 0.028, 8),
      mat.gold,
      [Math.cos(ga) * 0.108, Math.sin(ga) * 0.108, 0.005],
      [0, 0, ga - Math.PI / 2],
    );
  }
  doorGrp.add(wheel);

  hingePivot.add(doorGrp);
  root.add(hingePivot);

  return root;
}

async function main() {
  const mat = createPbrPalette();

  const specs = [
    { fileName: 'house.glb', builder: buildHouse },
    { fileName: 'hotel.glb', builder: buildHotel },
    { fileName: 'skyscraper.glb', builder: buildSkyscraper },
    { fileName: 'transit-depot.glb', builder: buildTransitDepot },
    { fileName: 'mega-vault.glb', builder: buildMegaVault },
  ];

  const results = [];
  for (const spec of specs) {
    const group = spec.builder(mat);
    const summary = await exportAndVerifyGlb(group, spec.fileName, 1.0);
    results.push(summary);
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
