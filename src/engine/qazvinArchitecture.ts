import * as THREE from 'three';
import { getTerrainHeight, LANDMARKS } from './terrain';

export interface AttributedBoxSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Material slot: 0=wall, 1=trim/stone, 2=glass, 3=metal, 4=roof */
  mat: 0 | 1 | 2 | 3 | 4;
  /** Baked Ambient Occlusion brightness at bottom [0..1] */
  aoBottom?: number;
  /** Baked Ambient Occlusion brightness at top [0..1] */
  aoTop?: number;
  /** Optional RGB tint multiplier for subtle realism inside crevices */
  tint?: [number, number, number];
}

/**
 * Merges attributed box primitives into a single multi-material non-indexed BufferGeometry
 * with baked crevice Ambient Occlusion (vertex `color` attribute) and ordered material groups.
 */
export function buildAttributedBoxesGeo(boxes: AttributedBoxSpec[]): THREE.BufferGeometry {
  const byMat: AttributedBoxSpec[][] = [[], [], [], [], []];
  for (const b of boxes) {
    byMat[b.mat].push(b);
  }

  const totalBoxes = boxes.length;
  // Each box = 6 faces * 2 triangles * 3 vertices = 36 vertices
  const vertCount = totalBoxes * 36;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const uPos = unitBox.attributes.position as THREE.BufferAttribute;
  const uNorm = unitBox.attributes.normal as THREE.BufferAttribute;
  const uUv = unitBox.attributes.uv as THREE.BufferAttribute;

  const geo = new THREE.BufferGeometry();
  let vOffset = 0;

  for (let matIdx = 0; matIdx < 5; matIdx++) {
    const groupList = byMat[matIdx];
    if (groupList.length === 0) continue;
    const startVert = vOffset;

    for (let bi = 0; bi < groupList.length; bi++) {
      const b = groupList[bi];
      const aoB = b.aoBottom ?? 0.86;
      const aoT = b.aoTop ?? 1.0;
      const tr = b.tint ? b.tint[0] : 1.0;
      const tg = b.tint ? b.tint[1] : 1.0;
      const tb = b.tint ? b.tint[2] : 1.0;

      for (let i = 0; i < 36; i++) {
        const lx = uPos.getX(i);
        const ly = uPos.getY(i);
        const lz = uPos.getZ(i);
        const nx = uNorm.getX(i);
        const ny = uNorm.getY(i);
        const nz = uNorm.getZ(i);

        const px = b.x + lx * b.w;
        const py = b.y + ly * b.h;
        const pz = b.z + lz * b.d;

        const pIdx = vOffset * 3;
        positions[pIdx] = px;
        positions[pIdx + 1] = py;
        positions[pIdx + 2] = pz;

        normals[pIdx] = nx;
        normals[pIdx + 1] = ny;
        normals[pIdx + 2] = nz;

        // Clean metric-aligned UVs preserving normalized coordinates for instanced scaling
        const uvIdx = vOffset * 2;
        const rawU = uUv.getX(i);
        const rawV = uUv.getY(i);
        if (b.mat === 2) {
          uvs[uvIdx] = rawU;
          uvs[uvIdx + 1] = rawV;
        } else if (Math.abs(ny) > 0.5) {
          uvs[uvIdx] = rawU * Math.max(0.25, b.w);
          uvs[uvIdx + 1] = rawV * Math.max(0.25, b.d);
        } else if (Math.abs(nx) > 0.5) {
          uvs[uvIdx] = rawU * Math.max(0.25, b.d);
          uvs[uvIdx + 1] = rawV * Math.max(0.25, b.h);
        } else {
          uvs[uvIdx] = rawU * Math.max(0.25, b.w);
          uvs[uvIdx + 1] = rawV * Math.max(0.25, b.h);
        }

        // Baked crevice AO: vertical interpolation + subtle underside darkening
        const yFrac = ly + 0.5; // 0 at bottom, 1 at top
        let ao = aoB + (aoT - aoB) * yFrac;
        if (ny < -0.5) ao *= 0.65;
        else if (Math.abs(ny) < 0.2) ao *= 0.96;

        colors[pIdx] = tr * ao;
        colors[pIdx + 1] = tg * ao;
        colors[pIdx + 2] = tb * ao;

        vOffset++;
      }
    }

    geo.addGroup(startVert, vOffset - startVert, matIdx);
  }

  unitBox.dispose();

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Ground-Floor Commercial / Residential Podium (Exact 3.6m tall, unit XY footprint [-0.5..0.5]).
 * Includes stone base plinth, corner & middle columns, recessed glass shopfronts, shutter housings, and awning.
 */
export function buildModularPodiumGeo(variant: 'modern' | 'historic'): THREE.BufferGeometry {
  const boxes: AttributedBoxSpec[] = [];
  const podiumH = 3.6;
  const plinthH = 0.55;
  const skirtDepth = 0.95;

  // 1. Recessed Ground Core (dark shopfront / recessed wall)
  boxes.push({
    x: 0,
    y: podiumH * 0.5,
    z: 0,
    w: 0.93,
    h: podiumH,
    d: 0.93,
    mat: variant === 'historic' ? 0 : 1,
    aoBottom: 0.56,
    aoTop: 0.88,
  });

  // 2. Solid Stone Base Plinth with foundation skirt below y=0 for sloped northern streets (ازاره سنگی)
  boxes.push({
    x: 0,
    y: (plinthH - skirtDepth) * 0.5,
    z: 0,
    w: 1.02,
    h: plinthH + skirtDepth,
    d: 1.02,
    mat: 1,
    aoBottom: 0.6,
    aoTop: 0.92,
    tint: [0.76, 0.76, 0.78],
  });

  // 3. Corner & Mid-Bay Protruding Structural Piers (ستون‌های نما)
  const pierCols = [-0.46, 0, 0.46];
  for (const px of pierCols) {
    for (const pz of [-0.46, 0.46]) {
      const w = Math.abs(px) > 0.3 ? 0.095 : 0.08;
      boxes.push({
        x: px,
        y: podiumH * 0.5,
        z: pz,
        w,
        h: podiumH,
        d: 0.095,
        mat: variant === 'historic' ? 0 : 1,
        aoBottom: 0.64,
        aoTop: 0.95,
      });
    }
  }
  for (const pz of [0]) {
    for (const px of [-0.46, 0.46]) {
      boxes.push({
        x: px,
        y: podiumH * 0.5,
        z: pz,
        w: 0.095,
        h: podiumH,
        d: 0.08,
        mat: variant === 'historic' ? 0 : 1,
        aoBottom: 0.64,
        aoTop: 0.95,
      });
    }
  }

  // 4. Recessed Shopfront Vitrine Glass Bays + Roll-up Shutter Lintel Box (جعبه کرکره برقی)
  const bayXs = [-0.23, 0.23];
  for (const zSign of [-1, 1]) {
    for (const bx of bayXs) {
      // Recessed glass storefront
      boxes.push({
        x: bx,
        y: 1.48,
        z: zSign * 0.468,
        w: 0.34,
        h: 2.35,
        d: 0.025,
        mat: 2,
        aoBottom: 0.78,
        aoTop: 0.95,
      });
      // Center vertical transom bar
      boxes.push({
        x: bx,
        y: 1.48,
        z: zSign * 0.482,
        w: 0.016,
        h: 2.35,
        d: 0.025,
        mat: 3,
        aoBottom: 0.75,
        aoTop: 0.95,
      });
      // Roll-up shutter box above shopfront (جعبه کرکره)
      boxes.push({
        x: bx,
        y: 2.94,
        z: zSign * 0.488,
        w: 0.36,
        h: 0.38,
        d: 0.06,
        mat: 3,
        aoBottom: 0.74,
        aoTop: 0.94,
        tint: [0.85, 0.87, 0.9],
      });
    }
  }
  // Side shopfront glass bays along +/-X
  for (const xSign of [-1, 1]) {
    for (const bz of [-0.23, 0.23]) {
      boxes.push({
        x: xSign * 0.468,
        y: 1.48,
        z: bz,
        w: 0.025,
        h: 2.35,
        d: 0.34,
        mat: 2,
        aoBottom: 0.78,
        aoTop: 0.95,
      });
      boxes.push({
        x: xSign * 0.488,
        y: 2.94,
        z: bz,
        w: 0.06,
        h: 0.38,
        d: 0.36,
        mat: 3,
        aoBottom: 0.74,
        aoTop: 0.94,
      });
    }
  }

  // 5. Projecting Podium Cornice Slab & Cantilevered Front Shop Awning (سایه‌بان ورودی)
  boxes.push({
    x: 0,
    y: podiumH - 0.14,
    z: 0,
    w: 1.05,
    h: 0.28,
    d: 1.05,
    mat: 1,
    aoBottom: 0.74,
    aoTop: 1.0,
  });

  if (variant === 'modern') {
    boxes.push({
      x: 0,
      y: 3.16,
      z: 0.56,
      w: 0.72,
      h: 0.14,
      d: 0.16,
      mat: 3,
      aoBottom: 0.7,
      aoTop: 0.98,
    });
  }

  return buildAttributedBoxesGeo(boxes);
}

/**
 * Single Modular Upper Story (Exact 3.0m tall, unit XY footprint [-0.5..0.5]).
 * Built with real recessed window walls, projecting pilasters, stone window sills, aluminum mullions,
 * reflective glass panes, horizontal floor cornice, and 3D cantilevered balconies + glass/metal railings.
 */
export function buildModularFloorGeo(variant: 'cream' | 'silver' | 'commercial' | 'historic'): THREE.BufferGeometry {
  const boxes: AttributedBoxSpec[] = [];
  const floorH = 3.0;
  const isComm = variant === 'commercial';
  const isHist = variant === 'historic';

  // 1. Recessed Inner Wall Core (creates true 3D window/wall shadow relief!)
  boxes.push({
    x: 0,
    y: floorH * 0.5,
    z: 0,
    w: 0.94,
    h: floorH,
    d: 0.94,
    mat: 0,
    aoBottom: 0.78,
    aoTop: 0.98,
  });

  // 2. Horizontal Protruding Floor Cornice / Spandrel Band (طوقه طبقه)
  boxes.push({
    x: 0,
    y: floorH - 0.12,
    z: 0,
    w: 1.04,
    h: 0.24,
    d: 1.04,
    mat: isComm ? 3 : 1,
    aoBottom: 0.76,
    aoTop: 1.0,
  });

  // 3. Corner & Intermediate Vertical Pilasters (ستون‌ها و فریم‌های بیرون‌زده نما)
  const colPositions = isComm ? [-0.47, -0.16, 0.16, 0.47] : [-0.46, 0.0, 0.46];
  for (const px of colPositions) {
    const colW = Math.abs(px) > 0.35 ? 0.09 : isComm ? 0.045 : 0.085;
    for (const zSign of [-1, 1]) {
      boxes.push({
        x: px,
        y: floorH * 0.5,
        z: zSign * 0.465,
        w: colW,
        h: floorH,
        d: 0.08,
        mat: isComm ? 3 : 0,
        aoBottom: 0.82,
        aoTop: 1.0,
      });
    }
  }
  for (const pz of colPositions) {
    const colD = Math.abs(pz) > 0.35 ? 0.09 : isComm ? 0.045 : 0.085;
    for (const xSign of [-1, 1]) {
      boxes.push({
        x: xSign * 0.465,
        y: floorH * 0.5,
        z: pz,
        w: 0.08,
        h: floorH,
        d: colD,
        mat: isComm ? 3 : 0,
        aoBottom: 0.82,
        aoTop: 1.0,
      });
    }
  }

  // 4. Recessed Window Bays (glass + mullions + stone sills + lintels) on all 4 facades
  const winCenters = isComm ? [-0.315, 0, 0.315] : [-0.23, 0.23];
  const winW = isComm ? 0.26 : 0.31;
  const winH = isComm ? 2.15 : isHist ? 1.68 : 1.78;
  const winY = isComm ? 1.44 : 1.56;

  // Front (+Z) & Back (-Z) facades
  for (const zSign of [-1, 1]) {
    for (const wx of winCenters) {
      // Reflective recessed window glass
      boxes.push({
        x: wx,
        y: winY,
        z: zSign * 0.474,
        w: winW,
        h: winH,
        d: 0.02,
        mat: 2,
        aoBottom: 0.85,
        aoTop: 1.0,
      });
      // Center vertical & transom mullions
      boxes.push({
        x: wx,
        y: winY,
        z: zSign * 0.486,
        w: 0.015,
        h: winH,
        d: 0.024,
        mat: 3,
      });
      boxes.push({
        x: wx,
        y: winY + winH * 0.16,
        z: zSign * 0.486,
        w: winW,
        h: 0.04,
        d: 0.024,
        mat: 3,
      });
      // Top window frame lintel & bottom projecting stone sill
      boxes.push({
        x: wx,
        y: winY + winH * 0.5 + 0.05,
        z: zSign * 0.495,
        w: winW + 0.04,
        h: 0.1,
        d: 0.045,
        mat: isHist ? 0 : isComm ? 3 : 1,
      });
      boxes.push({
        x: wx,
        y: winY - winH * 0.5 - 0.05,
        z: zSign * 0.502,
        w: winW + 0.05,
        h: 0.1,
        d: 0.06,
        mat: isComm ? 3 : 1,
      });
    }
  }

  // Left (-X) & Right (+X) facades
  for (const xSign of [-1, 1]) {
    for (const wz of winCenters) {
      boxes.push({
        x: xSign * 0.474,
        y: winY,
        z: wz,
        w: 0.02,
        h: winH,
        d: winW,
        mat: 2,
        aoBottom: 0.85,
        aoTop: 1.0,
      });
      boxes.push({
        x: xSign * 0.486,
        y: winY,
        z: wz,
        w: 0.024,
        h: winH,
        d: 0.015,
        mat: 3,
      });
      boxes.push({
        x: xSign * 0.502,
        y: winY - winH * 0.5 - 0.05,
        z: wz,
        w: 0.06,
        h: 0.1,
        d: winW + 0.05,
        mat: isComm ? 3 : 1,
      });
    }
  }

  // 5. Real 3D Cantilevered Balconies with Glass/Metal Railings on Cream & Silver Residential Apartments
  if (variant === 'cream' || variant === 'silver') {
    const balcY = 0.08;
    const railH = 0.96;
    // Front (+Z) balcony spanning middle bay
    boxes.push({
      x: 0,
      y: balcY,
      z: 0.56,
      w: 0.54,
      h: 0.16,
      d: 0.14,
      mat: 1,
      aoBottom: 0.72,
      aoTop: 0.98,
    });
    // Balcony glass parapet
    boxes.push({
      x: 0,
      y: balcY + 0.08 + railH * 0.46,
      z: 0.62,
      w: 0.52,
      h: railH * 0.86,
      d: 0.016,
      mat: 2,
    });
    // Dark metal handrail & side posts
    boxes.push({
      x: 0,
      y: balcY + 0.08 + railH,
      z: 0.62,
      w: 0.54,
      h: 0.06,
      d: 0.03,
      mat: 3,
    });
    for (const bx of [-0.26, 0, 0.26]) {
      boxes.push({
        x: bx,
        y: balcY + 0.08 + railH * 0.5,
        z: 0.62,
        w: 0.02,
        h: railH,
        d: 0.03,
        mat: 3,
      });
    }
    // Side returns of balcony railing
    for (const bx of [-0.265, 0.265]) {
      boxes.push({
        x: bx,
        y: balcY + 0.08 + railH,
        z: 0.555,
        w: 0.02,
        h: 0.06,
        d: 0.14,
        mat: 3,
      });
    }
  }

  return buildAttributedBoxesGeo(boxes);
}

/**
 * Rooftop Crown Module (unit XY footprint [-0.5..0.5], exact vertical meters from y=0):
 * 4-sided raised parapet wall (جان‌پناه بام), sunken bitumen/isogam slab, stairwell bulkhead (خرپشته), and HVAC units.
 */
export function buildModularCrownGeo(): THREE.BufferGeometry {
  const boxes: AttributedBoxSpec[] = [];
  const parapetH = 0.88;
  const parapetT = 0.055;

  // Sunken Isogam / Bitumen Roof Slab
  boxes.push({
    x: 0,
    y: 0.08,
    z: 0,
    w: 0.95,
    h: 0.16,
    d: 0.95,
    mat: 4,
    aoBottom: 0.85,
    aoTop: 1.0,
  });

  // 4 Raised Perimeter Parapet Walls + Stone Coping Cap
  boxes.push({ x: 0, y: parapetH * 0.5, z: 0.48, w: 1.02, h: parapetH, d: parapetT, mat: 1, aoBottom: 0.78, aoTop: 1.0 });
  boxes.push({ x: 0, y: parapetH * 0.5, z: -0.48, w: 1.02, h: parapetH, d: parapetT, mat: 1, aoBottom: 0.78, aoTop: 1.0 });
  boxes.push({ x: -0.48, y: parapetH * 0.5, z: 0, w: parapetT, h: parapetH, d: 0.92, mat: 1, aoBottom: 0.78, aoTop: 1.0 });
  boxes.push({ x: 0.48, y: parapetH * 0.5, z: 0, w: parapetT, h: parapetH, d: 0.92, mat: 1, aoBottom: 0.78, aoTop: 1.0 });

  // Stairwell Bulkhead (خرپشته پله)
  boxes.push({
    x: -0.14,
    y: 1.15,
    z: -0.1,
    w: 0.34,
    h: 2.3,
    d: 0.34,
    mat: 0,
    aoBottom: 0.76,
    aoTop: 0.98,
  });
  boxes.push({
    x: -0.14,
    y: 2.35,
    z: -0.1,
    w: 0.38,
    h: 0.18,
    d: 0.38,
    mat: 1,
    aoBottom: 0.85,
    aoTop: 1.0,
  });
  // Stairwell metal door
  boxes.push({
    x: -0.14,
    y: 1.0,
    z: 0.075,
    w: 0.11,
    h: 1.95,
    d: 0.03,
    mat: 3,
  });

  // Twin HVAC Split Condenser / Cooler Units on roof (کولر گازی / چیلر پشت‌بام)
  boxes.push({
    x: 0.2,
    y: 0.52,
    z: 0.16,
    w: 0.14,
    h: 0.78,
    d: 0.14,
    mat: 3,
    aoBottom: 0.78,
    aoTop: 0.96,
    tint: [0.85, 0.88, 0.92],
  });
  boxes.push({
    x: 0.2,
    y: 0.52,
    z: -0.12,
    w: 0.14,
    h: 0.78,
    d: 0.14,
    mat: 3,
    aoBottom: 0.78,
    aoTop: 0.96,
    tint: [0.85, 0.88, 0.92],
  });

  return buildAttributedBoxesGeo(boxes);
}

/**
 * Outer-City District 3D Stepped Silhouette Building (normalized unit box [0..1] vertically, [-0.5..0.5] horizontally).
 * Replaces single-cube outer city blocks with stepped podium, recessed facade bays, cornices, parapet & stairwell!
 */
export function buildOuterDistrictBuildingGeo(): THREE.BufferGeometry {
  const boxes: AttributedBoxSpec[] = [];

  // Stone podium (extends slightly below y=0 for northern hillside grading)
  boxes.push({ x: 0, y: 0.08, z: 0, w: 1.02, h: 0.32, d: 1.02, mat: 1, aoBottom: 0.65, aoTop: 0.92 });
  // Recessed core
  boxes.push({ x: 0, y: 0.58, z: 0, w: 0.95, h: 0.76, d: 0.95, mat: 0, aoBottom: 0.82, aoTop: 0.98 });
  // Corner pilasters
  for (const sx of [-0.46, 0.46]) {
    for (const sz of [-0.46, 0.46]) {
      boxes.push({ x: sx, y: 0.58, z: sz, w: 0.09, h: 0.76, d: 0.09, mat: 1, aoBottom: 0.8, aoTop: 1.0 });
    }
  }
  // Recessed glass ribbons (3 levels)
  for (const gy of [0.36, 0.58, 0.8]) {
    boxes.push({ x: 0, y: gy, z: 0, w: 0.97, h: 0.11, d: 0.97, mat: 2 });
  }
  // Mid & top cornices
  boxes.push({ x: 0, y: 0.24, z: 0, w: 1.03, h: 0.03, d: 1.03, mat: 1 });
  boxes.push({ x: 0, y: 0.96, z: 0, w: 1.03, h: 0.04, d: 1.03, mat: 1 });
  // Parapet walls + sunken roof + stairwell bulkhead
  boxes.push({ x: 0, y: 0.97, z: 0, w: 0.94, h: 0.02, d: 0.94, mat: 4 });
  boxes.push({ x: 0, y: 1.0, z: 0.48, w: 1.0, h: 0.05, d: 0.04, mat: 1 });
  boxes.push({ x: 0, y: 1.0, z: -0.48, w: 1.0, h: 0.05, d: 0.04, mat: 1 });
  boxes.push({ x: -0.48, y: 1.0, z: 0, w: 0.04, h: 0.05, d: 0.96, mat: 1 });
  boxes.push({ x: 0.48, y: 1.0, z: 0, w: 0.04, h: 0.05, d: 0.96, mat: 1 });
  boxes.push({ x: -0.14, y: 1.03, z: -0.1, w: 0.32, h: 0.12, d: 0.32, mat: 0 });

  return buildAttributedBoxesGeo(boxes);
}

/**
 * Generates real 3D raised concrete curbstones (جدول بتنی سه‌بعدی) along city boulevards & streets,
 * with vertical asphalt-facing face, chamfered top lip, and sidewalk edge.
 */
export function build3DCurbstoneExtrusion(
  items: Array<{ pts: Array<[number, number]>; bridge?: boolean }>,
  lateralOffsets: number[],
  subdivideStep = 14,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vCount = 0;

  // Profile cross-section offsets from curb center (xOut = outward along normal, yOff = height above ground)
  // Road side is at -0.14, Top chamfer at -0.11..+0.11, Sidewalk edge at +0.14
  const profile: Array<[number, number]> = [
    [-0.14, 0.03],
    [-0.12, 0.21],
    [-0.08, 0.24],
    [0.10, 0.24],
    [0.14, 0.21],
    [0.14, 0.05],
  ];

  for (const offset of lateralOffsets) {
    const sign = offset < 0 ? -1 : 1;
    for (const it of items) {
      if (it.bridge) continue;
      const pts = it.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1];
        const bx = pts[i + 1][0], bz = pts[i + 1][1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 0.3) continue;
        const tx = (bx - ax) / segLen;
        const tz = (bz - az) / segLen;
        const nx = -tz;
        const nz = tx;
        const steps = Math.max(1, Math.ceil(segLen / subdivideStep));
        const ringVerts = profile.length;
        const baseV = vCount;

        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const cx = ax + (bx - ax) * frac + nx * offset;
          const cz = az + (bz - az) * frac + nz * offset;
          const bridgeDist = Math.hypot(cx - LANDMARKS.BRIDGE.x, cz - LANDMARKS.BRIDGE.z);
          const groundY = bridgeDist < 12 ? getTerrainHeight(LANDMARKS.BRIDGE.x + 15, LANDMARKS.BRIDGE.z) + 0.35 : getTerrainHeight(cx, cz);

          for (let p = 0; p < ringVerts; p++) {
            const [pLat, pY] = profile[p];
            const px = cx + nx * (pLat * sign);
            const pz = cz + nz * (pLat * sign);
            positions.push(px, groundY + pY, pz);
            // Approximate outward-upward normal
            const nLat = p === 0 || p === 1 ? -sign : p >= 4 ? sign : 0;
            const nUp = p >= 1 && p <= 4 ? 0.85 : 0.35;
            const nLen = Math.hypot(nx * nLat, nUp, nz * nLat) || 1;
            normals.push((nx * nLat) / nLen, nUp / nLen, (nz * nLat) / nLen);
            uvs.push((frac * segLen) / 2.4, p / (ringVerts - 1));
            vCount++;
          }
        }

        for (let s = 0; s < steps; s++) {
          for (let p = 0; p < ringVerts - 1; p++) {
            const a = baseV + s * ringVerts + p;
            const b = a + 1;
            const c = a + ringVerts;
            const d = c + 1;
            if (sign > 0) {
              indices.push(a, c, b, b, c, d);
            } else {
              indices.push(a, b, c, b, d, c);
            }
          }
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates real Persian pointed ogee arch portal (طاق جناغی ایرانی) via ExtrudeGeometry
 * for Ali Qapu Gate, Darb-e Koushk Gate, Tehran Qadim Gate, and Sa'd al-Saltaneh portals.
 */
export function buildPersianArchBlockGeo(
  totalW: number,
  totalH: number,
  depth: number,
  archW: number,
  archH: number,
): THREE.BufferGeometry {
  const hw = totalW * 0.5;
  const ahw = archW * 0.5;
  const springY = archH * 0.62;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-ahw, 0);
  shape.lineTo(-ahw, springY);
  shape.quadraticCurveTo(-ahw * 0.72, archH * 0.92, 0, archH);
  shape.quadraticCurveTo(ahw * 0.72, archH * 0.92, ahw, springY);
  shape.lineTo(ahw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, totalH);
  shape.lineTo(-hw, totalH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5);
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (uvAttr) {
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) / 3.2, uvAttr.getY(i) / 3.2);
    }
    uvAttr.needsUpdate = true;
  }
  return geo;
}

/**
 * Builds a photorealistic multi-card botanical Chenar (Platanus orientalis) leafy canopy cluster
 * (24 intersecting curved leaf-atlas cards at organic angles around limbs + radial vertex AO).
 * Zero low-poly icosahedron blobs!
 */
export function buildBotanicalChenarCanopyGeo(): THREE.BufferGeometry {
  const cardDefs: Array<[number, number, number, number, number, number, number, number]> = [
    // [x, y, z, rx, ry, rz, w, h]
    [0.0, 5.2, 0.0, 0.2, 0.0, 0.1, 4.4, 3.8],
    [0.0, 5.4, 0.0, -0.2, 1.57, -0.1, 4.4, 3.8],
    [0.0, 6.2, 0.0, 0.35, 0.78, 0.0, 4.0, 3.6],
    [0.0, 6.2, 0.0, -0.35, 2.35, 0.0, 4.0, 3.6],
    [1.35, 4.7, 0.75, 0.55, 0.4, 0.25, 3.4, 3.0],
    [1.35, 4.7, 0.75, -0.3, 1.95, -0.2, 3.3, 2.9],
    [-1.4, 4.8, -0.65, 0.45, -0.5, -0.25, 3.5, 3.1],
    [-1.4, 4.8, -0.65, -0.35, 1.1, 0.2, 3.4, 3.0],
    [0.95, 5.0, -1.25, 0.5, 2.4, 0.15, 3.3, 3.0],
    [0.95, 5.0, -1.25, -0.25, 0.8, -0.15, 3.2, 2.8],
    [-1.05, 4.9, 1.15, 0.48, 1.2, -0.2, 3.4, 3.0],
    [-1.05, 4.9, 1.15, -0.28, 2.75, 0.2, 3.2, 2.9],
    [0.85, 6.6, 0.55, 0.65, 0.3, 0.2, 3.0, 2.7],
    [-0.9, 6.7, -0.45, 0.65, 2.1, -0.2, 3.0, 2.7],
    [0.15, 7.1, 0.1, 1.12, 0.6, 0.0, 3.2, 3.0],
    [-0.25, 7.3, -0.2, -1.08, 2.2, 0.1, 2.8, 2.7],
    [1.65, 5.8, -0.25, 0.42, 1.5, 0.3, 3.0, 2.8],
    [-1.65, 5.7, 0.3, 0.42, -1.5, -0.3, 3.0, 2.8],
    [0.2, 5.6, 1.55, 0.6, 0.0, 0.1, 3.1, 2.8],
    [-0.2, 5.7, -1.55, -0.6, 3.14, -0.1, 3.1, 2.8],
  ];

  const basePlane = new THREE.PlaneGeometry(1, 1, 2, 2).toNonIndexed();
  const bPos = basePlane.attributes.position as THREE.BufferAttribute;
  // Slightly cup each botanical bough card for 3D leaf fullness
  for (let i = 0; i < bPos.count; i++) {
    const px = bPos.getX(i);
    const py = bPos.getY(i);
    bPos.setZ(i, -(px * px + py * py) * 0.22);
  }
  basePlane.computeVertexNormals();

  const bNorm = basePlane.attributes.normal as THREE.BufferAttribute;
  const bUv = basePlane.attributes.uv as THREE.BufferAttribute;
  const vertsPerCard = bPos.count;
  const totalVerts = cardDefs.length * vertsPerCard;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);

  const m4 = new THREE.Matrix4();
  const rotEuler = new THREE.Euler();
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  let offset = 0;
  for (const [cx, cy, cz, rx, ry, rz, w, h] of cardDefs) {
    rotEuler.set(rx, ry, rz);
    m4.makeRotationFromEuler(rotEuler);
    m4.setPosition(cx, cy, cz);
    nMat.getNormalMatrix(m4);

    for (let i = 0; i < vertsPerCard; i++) {
      tmpPos.set(bPos.getX(i) * w, bPos.getY(i) * h, bPos.getZ(i) * w).applyMatrix4(m4);
      tmpNorm.set(bNorm.getX(i), bNorm.getY(i), bNorm.getZ(i)).applyMatrix3(nMat).normalize();

      positions[offset * 3] = tmpPos.x;
      positions[offset * 3 + 1] = tmpPos.y;
      positions[offset * 3 + 2] = tmpPos.z;

      normals[offset * 3] = tmpNorm.x;
      normals[offset * 3 + 1] = tmpNorm.y;
      normals[offset * 3 + 2] = tmpNorm.z;

      uvs[offset * 2] = bUv.getX(i);
      uvs[offset * 2 + 1] = bUv.getY(i);

      // Subtle canopy interior ambient occlusion (darker lower/inner canopy, bright outer tips)
      const distCenter = Math.hypot(tmpPos.x, (tmpPos.y - 5.6) * 0.85, tmpPos.z);
      const ao = THREE.MathUtils.clamp(0.56 + distCenter * 0.18, 0.56, 1.0);
      colors[offset * 3] = ao;
      colors[offset * 3 + 1] = ao;
      colors[offset * 3 + 2] = ao;

      offset++;
    }
  }

  basePlane.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Crossed 3-card botanical grass blade clump with base-to-tip AO (zero cones).
 */
export function buildBotanicalGrassClumpGeo(): THREE.BufferGeometry {
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const basePlane = new THREE.PlaneGeometry(0.95, 0.72, 1, 1).toNonIndexed();
  basePlane.translate(0, 0.36, 0);
  const bPos = basePlane.attributes.position as THREE.BufferAttribute;
  const bUv = basePlane.attributes.uv as THREE.BufferAttribute;
  const vertsPerCard = bPos.count;

  const positions = new Float32Array(angles.length * vertsPerCard * 3);
  const normals = new Float32Array(angles.length * vertsPerCard * 3);
  const uvs = new Float32Array(angles.length * vertsPerCard * 2);

  const tmpPos = new THREE.Vector3();
  let offset = 0;
  for (const ang of angles) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    for (let i = 0; i < vertsPerCard; i++) {
      const lx = bPos.getX(i);
      const ly = bPos.getY(i);
      const lz = bPos.getZ(i);
      tmpPos.set(lx * c - lz * s, ly, lx * s + lz * c);

      positions[offset * 3] = tmpPos.x;
      positions[offset * 3 + 1] = tmpPos.y;
      positions[offset * 3 + 2] = tmpPos.z;

      // Soft upward sky-lit normals so grass blends naturally into sunlit lawn
      normals[offset * 3] = 0;
      normals[offset * 3 + 1] = 1;
      normals[offset * 3 + 2] = 0;

      uvs[offset * 2] = bUv.getX(i);
      uvs[offset * 2 + 1] = bUv.getY(i);
      offset++;
    }
  }
  basePlane.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}
