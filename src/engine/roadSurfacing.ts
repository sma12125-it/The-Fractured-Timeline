import * as THREE from 'three';
import { QAZVIN_ROADS, QAZVIN_ROUNDABOUTS, type QazvinRoad } from './qazvinGeoData';
import { BARAJIN_PARK_ROADS, getTerrainHeight, LANDMARKS } from './terrain';

export type ArrowKind =
  | 'straight'
  | 'left'
  | 'right'
  | 'straight_left'
  | 'straight_right'
  | 'left_right'
  | 'straight_all';

interface MeshAccumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

interface GraphEdge {
  roadIdx: number;
  kind: QazvinRoad['kind'];
  hw: number;
  name: string;
  bridge: boolean;
  otherNode: number;
  /** Unit vector pointing OUT from this node along the edge */
  dirX: number;
  dirZ: number;
  segLen: number;
}

interface GraphNode {
  x: number;
  z: number;
  edges: GraphEdge[];
  clusterId: number;
}

interface SegmentSpatialEntry {
  roadIdx: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  tx: number;
  tz: number;
  name: string;
  kind: QazvinRoad['kind'];
  hw: number;
}

function createAcc(): MeshAccumulator {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function effectiveClearHalfWidth(kind: QazvinRoad['kind'], hw: number, isBridge: boolean): number {
  if (!isBridge && (kind === 'boulevard' || kind === 'street')) {
    return Math.min(hw, 2.84);
  }
  return hw;
}

function roadSurfaceY(x: number, z: number, isBridge: boolean): number {
  let y = getTerrainHeight(x, z) + 0.088;
  if (isBridge) y += 0.22;
  const bridgeDist = Math.hypot(x - LANDMARKS.BRIDGE.x, z - LANDMARKS.BRIDGE.z);
  if (bridgeDist < 12) {
    const deckY = getTerrainHeight(LANDMARKS.BRIDGE.x + 15, LANDMARKS.BRIDGE.z) + 0.35 + 0.088;
    if (deckY > y) y = deckY;
  }
  return y;
}

/**
 * Push a world-space quad aligned to local basis (right = rx, rz; forward = fx, fz)
 * centered at (cx, cz) with width `w` (across right) and length `len` (along forward).
 */
function pushAlignedQuad(
  acc: MeshAccumulator,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  fx: number,
  fz: number,
  w: number,
  len: number,
  isBridge: boolean,
) {
  const hw = w * 0.5;
  const hl = len * 0.5;

  const x0 = cx - rx * hw - fx * hl;
  const z0 = cz - rz * hw - fz * hl;
  const x1 = cx + rx * hw - fx * hl;
  const z1 = cz + rz * hw - fz * hl;
  const x2 = cx - rx * hw + fx * hl;
  const z2 = cz - rz * hw + fz * hl;
  const x3 = cx + rx * hw + fx * hl;
  const z3 = cz + rz * hw + fz * hl;

  const y0 = roadSurfaceY(x0, z0, isBridge);
  const y1 = roadSurfaceY(x1, z1, isBridge);
  const y2 = roadSurfaceY(x2, z2, isBridge);
  const y3 = roadSurfaceY(x3, z3, isBridge);

  const base = acc.positions.length / 3;
  acc.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
  acc.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
  acc.uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
  acc.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
}

/**
 * Push a continuous terrain-conforming ribbon strip between (ax, az) and (bx, bz)
 * offset laterally along the right-hand normal by `latOffset`.
 */
function pushStripSegment(
  acc: MeshAccumulator,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  latOffset: number,
  stripeWidth: number,
  isBridge: boolean,
) {
  const segLen = Math.hypot(bx - ax, bz - az);
  if (segLen < 0.25) return;
  const tx = (bx - ax) / segLen;
  const tz = (bz - az) / segLen;
  const nx = -tz;
  const nz = tx;

  const hw = stripeWidth * 0.5;
  const steps = Math.max(1, Math.ceil(segLen / 12));
  const base = acc.positions.length / 3;

  for (let s = 0; s <= steps; s++) {
    const frac = s / steps;
    const cx = ax + (bx - ax) * frac + nx * latOffset;
    const cz = az + (bz - az) * frac + nz * latOffset;

    const lx = cx - nx * hw;
    const lz = cz - nz * hw;
    const rx = cx + nx * hw;
    const rz = cz + nz * hw;

    const ly = roadSurfaceY(lx, lz, isBridge);
    const ry = roadSurfaceY(rx, rz, isBridge);

    acc.positions.push(lx, ly, lz, rx, ry, rz);
    acc.normals.push(0, 1, 0, 0, 1, 0);
    acc.uvs.push(0, frac * segLen, 1, frac * segLen);
  }

  for (let s = 0; s < steps; s++) {
    const a = base + s * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    acc.indices.push(a, b, c, b, d, c);
  }
}

/**
 * Push a dashed line along segment (ax, az) -> (bx, bz)
 */
function pushDashedLine(
  acc: MeshAccumulator,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  latOffset: number,
  stripeWidth: number,
  dashLen: number,
  gapLen: number,
  isBridge: boolean,
) {
  const segLen = Math.hypot(bx - ax, bz - az);
  if (segLen < dashLen * 0.8) return;
  const tx = (bx - ax) / segLen;
  const tz = (bz - az) / segLen;
  const nx = -tz;
  const nz = tx;

  const period = dashLen + gapLen;
  const margin = Math.min(1.0, segLen * 0.08);
  for (let d = margin; d + dashLen * 0.55 <= segLen - margin; d += period) {
    const dEnd = Math.min(segLen - margin, d + dashLen);
    const len = dEnd - d;
    if (len < 0.6) continue;
    const mid = d + len * 0.5;
    const cx = ax + tx * mid + nx * latOffset;
    const cz = az + tz * mid + nz * latOffset;
    pushAlignedQuad(acc, cx, cz, nx, nz, tx, tz, stripeWidth, len, isBridge);
  }
}

/**
 * Push a polygon defined in local (right, forward) 2D coordinates and triangulate via Earcut.
 */
function pushLocalPolygon(
  acc: MeshAccumulator,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  fx: number,
  fz: number,
  pts: Array<[number, number]>,
  isBridge: boolean,
) {
  if (pts.length < 3) return;
  const contour: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    contour.push(new THREE.Vector2(pts[i][0], pts[i][1]));
  }
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  if (faces.length === 0) return;

  const base = acc.positions.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const lx = pts[i][0];
    const lz = pts[i][1];
    const wx = cx + rx * lx + fx * lz;
    const wz = cz + rz * lx + fz * lz;
    const wy = roadSurfaceY(wx, wz, isBridge);
    acc.positions.push(wx, wy, wz);
    acc.normals.push(0, 1, 0);
    acc.uvs.push(lx * 0.5 + 0.5, lz * 0.25 + 0.5);
  }

  for (let i = 0; i < faces.length; i++) {
    const [a, b, c] = faces[i];
    const ia = (base + a) * 3;
    const ib = (base + b) * 3;
    const ic = (base + c) * 3;
    const abx = acc.positions[ib] - acc.positions[ia];
    const abz = acc.positions[ib + 2] - acc.positions[ia + 2];
    const acx = acc.positions[ic] - acc.positions[ia];
    const acz = acc.positions[ic + 2] - acc.positions[ia + 2];
    // (AB x AC).y = abz * acx - abx * acz; ensure > 0 for +Y front-face winding
    if (abz * acx - abx * acz >= 0) {
      acc.indices.push(base + a, base + b, base + c);
    } else {
      acc.indices.push(base + a, base + c, base + b);
    }
  }
}

/**
 * High-precision road directional arrow glyph polygons in local (right, forward) meters.
 */
function pushDirectionalArrow(
  acc: MeshAccumulator,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  fx: number,
  fz: number,
  kind: ArrowKind,
  scale: number,
  isBridge: boolean,
) {
  const s = scale;
  if (kind === 'straight') {
    pushLocalPolygon(
      acc,
      cx,
      cz,
      rx,
      rz,
      fx,
      fz,
      [
        [-0.14 * s, -1.55 * s],
        [0.14 * s, -1.55 * s],
        [0.14 * s, 0.55 * s],
        [0.48 * s, 0.42 * s],
        [0, 1.55 * s],
        [-0.48 * s, 0.42 * s],
        [-0.14 * s, 0.55 * s],
      ],
      isBridge,
    );
    return;
  }

  if (kind === 'left' || kind === 'right') {
    const sign = kind === 'right' ? 1 : -1;
    pushLocalPolygon(
      acc,
      cx,
      cz,
      rx,
      rz,
      fx,
      fz,
      [
        [-0.14 * s * sign, -1.45 * s],
        [0.14 * s * sign, -1.45 * s],
        [0.14 * s * sign, 0.12 * s],
        [0.34 * s * sign, 0.34 * s],
        [0.44 * s * sign, 0.34 * s],
        [0.34 * s * sign, 0.05 * s],
        [0.85 * s * sign, 0.55 * s],
        [0.34 * s * sign, 1.05 * s],
        [0.44 * s * sign, 0.72 * s],
        [0.15 * s * sign, 0.65 * s],
        [-0.14 * s * sign, 0.35 * s],
      ],
      isBridge,
    );
    return;
  }

  if (kind === 'left_right') {
    // T-junction split arrow (left + right wings from shared stem)
    pushLocalPolygon(
      acc,
      cx,
      cz,
      rx,
      rz,
      fx,
      fz,
      [
        [-0.14 * s, -1.4 * s],
        [0.14 * s, -1.4 * s],
        [0.14 * s, 0.15 * s],
        [0.46 * s, 0.35 * s],
        [0.38 * s, 0.05 * s],
        [0.86 * s, 0.55 * s],
        [0.38 * s, 1.05 * s],
        [0.46 * s, 0.75 * s],
        [0.0 * s, 0.52 * s],
        [-0.46 * s, 0.75 * s],
        [-0.38 * s, 1.05 * s],
        [-0.86 * s, 0.55 * s],
        [-0.38 * s, 0.05 * s],
        [-0.46 * s, 0.35 * s],
        [-0.14 * s, 0.15 * s],
      ],
      isBridge,
    );
    return;
  }

  // Combined straight + side turn(s): render clean straight stem + branch head(s)
  pushLocalPolygon(
    acc,
    cx,
    cz,
    rx,
    rz,
    fx,
    fz,
    [
      [-0.13 * s, -1.55 * s],
      [0.13 * s, -1.55 * s],
      [0.13 * s, 0.58 * s],
      [0.42 * s, 0.48 * s],
      [0, 1.55 * s],
      [-0.42 * s, 0.48 * s],
      [-0.13 * s, 0.58 * s],
    ],
    isBridge,
  );

  if (kind === 'straight_left' || kind === 'straight_all') {
    pushLocalPolygon(
      acc,
      cx,
      cz,
      rx,
      rz,
      fx,
      fz,
      [
        [-0.12 * s, -0.35 * s],
        [-0.12 * s, 0.08 * s],
        [-0.42 * s, 0.25 * s],
        [-0.35 * s, 0.55 * s],
        [-0.82 * s, 0.18 * s],
        [-0.35 * s, -0.24 * s],
        [-0.42 * s, 0.02 * s],
      ],
      isBridge,
    );
  }
  if (kind === 'straight_right' || kind === 'straight_all') {
    pushLocalPolygon(
      acc,
      cx,
      cz,
      rx,
      rz,
      fx,
      fz,
      [
        [0.12 * s, -0.35 * s],
        [0.12 * s, 0.08 * s],
        [0.42 * s, 0.25 * s],
        [0.35 * s, 0.55 * s],
        [0.82 * s, 0.18 * s],
        [0.35 * s, -0.24 * s],
        [0.42 * s, 0.02 * s],
      ],
      isBridge,
    );
  }
}

function finalizeAccToGeo(
  acc: MeshAccumulator,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.setIndex(acc.indices);
  geo.computeBoundingSphere();
  return trackGeo(geo);
}

function isPointInsideRoundabout(x: number, z: number): { inRing: boolean; nearCenter: boolean; rbIndex: number } {
  for (let i = 0; i < QAZVIN_ROUNDABOUTS.length; i++) {
    const rb = QAZVIN_ROUNDABOUTS[i];
    const d = Math.hypot(x - rb.x, z - rb.z);
    if (d <= rb.r + 4.9) {
      return { inRing: true, nearCenter: d <= rb.r + 1.5, rbIndex: i };
    }
  }
  return { inRing: false, nearCenter: false, rbIndex: -1 };
}

export interface RoadSurfacingResult {
  whiteMesh: THREE.Mesh;
  yellowMesh: THREE.Mesh;
  crosswalkCount: number;
  arrowCount: number;
}

/**
 * Generates geometry-accurate lane markings, zebra crossings, stop lines, roundabout rings,
 * and directional arrows directly from Qazvin's real OSM street & roundabout geometry.
 */
export function buildQazvinRoadSurfacing(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): RoadSurfacingResult {
  const whiteAcc = createAcc();
  const yellowAcc = createAcc();

  // 1. Build snapped node graph over driveable Qazvin roads (exclude alleys from paint)
  const nodes: GraphNode[] = [];
  const snapCell = 2.4;
  const snapBuckets = new Map<string, number[]>();

  const getOrCreateNode = (x: number, z: number): number => {
    const gx = Math.round(x / snapCell);
    const gz = Math.round(z / snapCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = snapBuckets.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const idx = list[k];
          const n = nodes[idx];
          if ((n.x - x) * (n.x - x) + (n.z - z) * (n.z - z) <= snapCell * snapCell) {
            return idx;
          }
        }
      }
    }
    const idx = nodes.length;
    nodes.push({ x, z, edges: [], clusterId: -1 });
    const key = `${gx},${gz}`;
    const b = snapBuckets.get(key);
    if (b) b.push(idx);
    else snapBuckets.set(key, [idx]);
    return idx;
  };

  // Spatial grid of boulevard/highway segments for dual-carriageway (one-way pair) detection
  const segGrid = new Map<string, SegmentSpatialEntry[]>();
  const segCell = 26;
  const activeRoadNodeIds: number[][] = [];

  const ALL_SURFACED_ROADS = [...QAZVIN_ROADS, ...BARAJIN_PARK_ROADS];
  for (let rIdx = 0; rIdx < ALL_SURFACED_ROADS.length; rIdx++) {
    const rd = ALL_SURFACED_ROADS[rIdx];
    if (rd.kind === 'alley' || rd.pts.length < 2) {
      activeRoadNodeIds.push([]);
      continue;
    }

    const ptNodes: number[] = [];
    for (let i = 0; i < rd.pts.length; i++) {
      ptNodes.push(getOrCreateNode(rd.pts[i][0], rd.pts[i][1]));
    }
    activeRoadNodeIds.push(ptNodes);

    for (let i = 0; i < rd.pts.length - 1; i++) {
      const nA = ptNodes[i];
      const nB = ptNodes[i + 1];
      if (nA === nB) continue;

      const ax = rd.pts[i][0];
      const az = rd.pts[i][1];
      const bx = rd.pts[i + 1][0];
      const bz = rd.pts[i + 1][1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 0.6) continue;
      const tx = (bx - ax) / segLen;
      const tz = (bz - az) / segLen;

      nodes[nA].edges.push({
        roadIdx: rIdx,
        kind: rd.kind,
        hw: rd.hw,
        name: rd.name,
        bridge: rd.bridge,
        otherNode: nB,
        dirX: tx,
        dirZ: tz,
        segLen,
      });
      nodes[nB].edges.push({
        roadIdx: rIdx,
        kind: rd.kind,
        hw: rd.hw,
        name: rd.name,
        bridge: rd.bridge,
        otherNode: nA,
        dirX: -tx,
        dirZ: -tz,
        segLen,
      });

      if (rd.kind === 'highway' || rd.kind === 'boulevard') {
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const k = `${Math.floor(mx / segCell)},${Math.floor(mz / segCell)}`;
        const entry: SegmentSpatialEntry = {
          roadIdx: rIdx,
          ax,
          az,
          bx,
          bz,
          tx,
          tz,
          name: rd.name,
          kind: rd.kind,
          hw: rd.hw,
        };
        const arr = segGrid.get(k);
        if (arr) arr.push(entry);
        else segGrid.set(k, [entry]);
      }
    }
  }

  // Helper: check if a boulevard/highway segment has a parallel companion carriageway within 5m..22m
  const isDividedCarriageway = (
    rIdx: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    tx: number,
    tz: number,
    name: string,
    kind: QazvinRoad['kind'],
  ): boolean => {
    if (kind === 'highway') return true;
    if (kind !== 'boulevard') return false;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const cx = Math.floor(mx / segCell);
    const cz = Math.floor(mz / segCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = segGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const other = list[k];
          if (other.roadIdx === rIdx) continue;
          if (name && other.name && name !== other.name) continue;
          const dot = tx * other.tx + tz * other.tz;
          if (Math.abs(dot) < 0.84) continue;
          const omx = (other.ax + other.bx) * 0.5;
          const omz = (other.az + other.bz) * 0.5;
          const vx = omx - mx;
          const vz = omz - mz;
          const along = Math.abs(vx * tx + vz * tz);
          const lateral = Math.abs(vx * -tz + vz * tx);
          if (lateral >= 4.8 && lateral <= 22.0 && along <= 36.0) {
            return true;
          }
        }
      }
    }
    return false;
  };

  // 2. Identify junction nodes & cluster close dual-carriageway crossing nodes (< 10.5m)
  const junctionNodes: number[] = [];
  const isNodeJunction = new Uint8Array(nodes.length);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.edges.length < 2) continue;
    const rbCheck = isPointInsideRoundabout(n.x, n.z);
    if (rbCheck.inRing) continue;

    let hasMain = false;
    for (let e = 0; e < n.edges.length; e++) {
      const k = n.edges[e].kind;
      if (k === 'highway' || k === 'boulevard' || k === 'street') {
        hasMain = true;
        break;
      }
    }

    if (n.edges.length >= 3 && hasMain) {
      isNodeJunction[i] = 1;
      junctionNodes.push(i);
    } else if (n.edges.length === 2 && hasMain) {
      const e0 = n.edges[0];
      const e1 = n.edges[1];
      const dot = e0.dirX * e1.dirX + e0.dirZ * e1.dirZ;
      if (dot > -0.78 && e0.name !== e1.name) {
        isNodeJunction[i] = 1;
        junctionNodes.push(i);
      }
    }
  }

  // Group close junction nodes into clusters so divided-boulevard crossroads only mark external approaches
  let clusterCounter = 0;
  const clusterRadius = 11.0;
  const clusterCenters: Array<{ x: number; z: number; maxHw: number; hasMajor: boolean }> = [];

  for (let i = 0; i < junctionNodes.length; i++) {
    const startIdx = junctionNodes[i];
    if (nodes[startIdx].clusterId >= 0) continue;

    const cid = clusterCounter++;
    const queue = [startIdx];
    nodes[startIdx].clusterId = cid;
    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    let maxHw = 2.3;
    let hasMajor = false;

    while (queue.length > 0) {
      const cur = queue.pop()!;
      const cn = nodes[cur];
      sumX += cn.x;
      sumZ += cn.z;
      count++;
      for (let e = 0; e < cn.edges.length; e++) {
        if (cn.edges[e].hw > maxHw) maxHw = cn.edges[e].hw;
        if (cn.edges[e].kind === 'boulevard' || cn.edges[e].kind === 'street') hasMajor = true;
      }
      for (let j = 0; j < junctionNodes.length; j++) {
        const candIdx = junctionNodes[j];
        if (nodes[candIdx].clusterId >= 0) continue;
        const cand = nodes[candIdx];
        if (Math.hypot(cand.x - cn.x, cand.z - cn.z) <= clusterRadius) {
          nodes[candIdx].clusterId = cid;
          queue.push(candIdx);
        }
      }
    }

    clusterCenters.push({
      x: sumX / count,
      z: sumZ / count,
      maxHw,
      hasMajor,
    });
  }

  let crosswalkCount = 0;
  let arrowCount = 0;

  // Track placed crosswalks/arrows to avoid duplicates on closely overlapping OSM segments
  const placedMarkGrid = new Map<string, Array<{ x: number; z: number }>>();
  const markCell = 10;
  const canPlaceMarkingAt = (x: number, z: number, minDist = 6.2): boolean => {
    const cx = Math.floor(x / markCell);
    const cz = Math.floor(z / markCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = placedMarkGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          if (Math.hypot(list[k].x - x, list[k].z - z) < minDist) return false;
        }
      }
    }
    const key = `${cx},${cz}`;
    const arr = placedMarkGrid.get(key);
    if (arr) arr.push({ x, z });
    else placedMarkGrid.set(key, [{ x, z }]);
    return true;
  };

  // Helper to place zebra crossing, stop line, and directional arrow on an incoming road arm
  const placeIntersectionApproachSurfacing = (
    ax: number,
    az: number,
    tx: number,
    tz: number,
    armLen: number,
    hw: number,
    kind: QazvinRoad['kind'],
    isBridge: boolean,
    setbackDist: number,
    arrowKind: ArrowKind,
    isOneWay: boolean,
  ) => {
    if (kind === 'highway' || kind === 'alley' || armLen < setbackDist + 4.5) return;
    const nx = -tz;
    const nz = tx;

    const crossX = ax + tx * setbackDist;
    const crossZ = az + tz * setbackDist;
    if (isPointInsideRoundabout(crossX, crossZ).inRing) return;
    if (!canPlaceMarkingAt(crossX, crossZ, 5.8)) return;

    const visHw = effectiveClearHalfWidth(kind, hw, isBridge);

    // A) Zebra Crossing Bars (خط عابر پیاده) perpendicular to exact road angle
    if (kind === 'boulevard' || kind === 'street' || visHw >= 2.6) {
      const span = Math.max(2.6, (visHw - 0.34) * 2);
      const step = 0.88;
      const barW = 0.42;
      const barLen = 2.4;
      for (let lat = -span * 0.5 + barW * 0.5; lat <= span * 0.5 - barW * 0.5 + 0.01; lat += step) {
        pushAlignedQuad(
          whiteAcc,
          crossX + nx * lat,
          crossZ + nz * lat,
          nx,
          nz,
          tx,
          tz,
          barW,
          barLen,
          isBridge,
        );
      }
      crosswalkCount++;

      // B) Solid White Stop Line behind crosswalk (in approaching right-hand lane)
      if (armLen >= setbackDist + 2.8) {
        const stopDist = setbackDist + 2.05;
        const stopLat = isOneWay ? 0 : visHw * 0.48;
        const stopW = isOneWay ? Math.max(2.2, (visHw - 0.34) * 2) : Math.max(1.5, visHw - 0.44);
        pushAlignedQuad(
          whiteAcc,
          ax + tx * stopDist + nx * stopLat,
          az + tz * stopDist + nz * stopLat,
          nx,
          nz,
          tx,
          tz,
          stopW,
          0.42,
          isBridge,
        );
      }
    }

    // C) Directional Lane Arrow (pointing INTO the junction: forward = -tx, -tz; right = -nx, -nz)
    if ((kind === 'boulevard' || kind === 'street') && armLen >= setbackDist + 8.5) {
      const arrowDist = setbackDist + 6.4;
      const fwdX = -tx;
      const fwdZ = -tz;
      const rightX = -nx;
      const rightZ = -nz;
      if (isOneWay && visHw >= 2.7) {
        // Divided dual-lane boulevard: left lane straight/left, right lane straight/right
        const leftLaneArrow: ArrowKind =
          arrowKind === 'straight_all' || arrowKind === 'straight_left'
            ? 'straight_left'
            : arrowKind === 'left'
              ? 'left'
              : 'straight';
        const rightLaneArrow: ArrowKind =
          arrowKind === 'straight_all' || arrowKind === 'straight_right'
            ? 'straight_right'
            : arrowKind === 'right'
              ? 'right'
              : 'straight';
        pushDirectionalArrow(
          whiteAcc,
          ax + tx * arrowDist - rightX * (visHw * 0.46),
          az + tz * arrowDist - rightZ * (visHw * 0.46),
          rightX,
          rightZ,
          fwdX,
          fwdZ,
          leftLaneArrow,
          0.86,
          isBridge,
        );
        pushDirectionalArrow(
          whiteAcc,
          ax + tx * arrowDist + rightX * (visHw * 0.46),
          az + tz * arrowDist + rightZ * (visHw * 0.46),
          rightX,
          rightZ,
          fwdX,
          fwdZ,
          rightLaneArrow,
          0.86,
          isBridge,
        );
        arrowCount += 2;
      } else {
        // Two-way street/boulevard: place arrow in the approaching right-hand lane
        const laneOffset = isOneWay ? 0 : visHw * 0.48;
        pushDirectionalArrow(
          whiteAcc,
          ax + tx * arrowDist + rightX * laneOffset,
          az + tz * arrowDist + rightZ * laneOffset,
          rightX,
          rightZ,
          fwdX,
          fwdZ,
          arrowKind,
          kind === 'boulevard' ? 0.9 : 0.8,
          isBridge,
        );
        arrowCount++;
      }
    }
  };

  // 3. Emit Longitudinal Lane Markings for All Driveable Qazvin & Barajin Roads
  for (let rIdx = 0; rIdx < ALL_SURFACED_ROADS.length; rIdx++) {
    const rd = ALL_SURFACED_ROADS[rIdx];
    if (rd.kind === 'alley' || rd.pts.length < 2) continue;
    const ptNodes = activeRoadNodeIds[rIdx];

    for (let i = 0; i < rd.pts.length - 1; i++) {
      const ax0 = rd.pts[i][0];
      const az0 = rd.pts[i][1];
      const bx0 = rd.pts[i + 1][0];
      const bz0 = rd.pts[i + 1][1];
      const segLen = Math.hypot(bx0 - ax0, bz0 - az0);
      if (segLen < 1.2) continue;

      const tx = (bx0 - ax0) / segLen;
      const tz = (bz0 - az0) / segLen;
      const nx = -tz;
      const nz = tx;

      // Trim segment ends cleanly if starting/ending inside a junction or roundabout
      const nA = nodes[ptNodes[i]];
      const nB = nodes[ptNodes[i + 1]];
      let trimStart = 0;
      let trimEnd = 0;

      if (nA && nA.clusterId >= 0) {
        trimStart = Math.max(trimStart, clusterCenters[nA.clusterId].maxHw + 0.8);
      }
      if (nB && nB.clusterId >= 0) {
        trimEnd = Math.max(trimEnd, clusterCenters[nB.clusterId].maxHw + 0.8);
      }

      for (let rbi = 0; rbi < QAZVIN_ROUNDABOUTS.length; rbi++) {
        const rb = QAZVIN_ROUNDABOUTS[rbi];
        if (Math.hypot(ax0 - rb.x, az0 - rb.z) < rb.r + 5.0) {
          trimStart = Math.max(trimStart, rb.r + 4.4 - Math.hypot(ax0 - rb.x, az0 - rb.z));
        }
        if (Math.hypot(bx0 - rb.x, bz0 - rb.z) < rb.r + 5.0) {
          trimEnd = Math.max(trimEnd, rb.r + 4.4 - Math.hypot(bx0 - rb.x, bz0 - rb.z));
        }
      }

      if (trimStart + trimEnd >= segLen - 1.0) continue;

      const ax = ax0 + tx * trimStart;
      const az = az0 + tz * trimStart;
      const bx = bx0 - tx * trimEnd;
      const bz = bz0 - tz * trimEnd;
      const effLen = segLen - trimStart - trimEnd;
      const midX = (ax + bx) * 0.5;
      const midZ = (az + bz) * 0.5;
      if (isPointInsideRoundabout(midX, midZ).inRing) continue;

      const isDivided = isDividedCarriageway(rIdx, ax0, az0, bx0, bz0, tx, tz, rd.name, rd.kind);
      const visHw = effectiveClearHalfWidth(rd.kind, rd.hw, rd.bridge);

      if (rd.kind === 'highway') {
        // Highway: solid yellow median edge, solid white shoulder edge, dual dashed white lane lines
        pushStripSegment(yellowAcc, ax, az, bx, bz, -visHw + 0.36, 0.16, rd.bridge);
        pushStripSegment(whiteAcc, ax, az, bx, bz, visHw - 0.36, 0.18, rd.bridge);
        pushDashedLine(whiteAcc, ax, az, bx, bz, -visHw * 0.32, 0.14, 3.2, 5.2, rd.bridge);
        pushDashedLine(whiteAcc, ax, az, bx, bz, visHw * 0.32, 0.14, 3.2, 5.2, rd.bridge);

        // Periodic straight-ahead highway flow arrows on long segments
        if (effLen >= 48) {
          for (let d = 22; d <= effLen - 22; d += 76) {
            const px = ax + tx * d;
            const pz = az + tz * d;
            pushDirectionalArrow(whiteAcc, px - nx * (visHw * 0.58), pz - nz * (visHw * 0.58), nx, nz, tx, tz, 'straight', 1.15, rd.bridge);
            pushDirectionalArrow(whiteAcc, px, pz, nx, nz, tx, tz, 'straight', 1.15, rd.bridge);
            pushDirectionalArrow(whiteAcc, px + nx * (visHw * 0.58), pz + nz * (visHw * 0.58), nx, nz, tx, tz, 'straight', 1.15, rd.bridge);
            arrowCount += 3;
          }
        }
      } else if (rd.kind === 'boulevard') {
        if (isDivided) {
          // Divided one-way boulevard: yellow median edge + white curb edge + dashed white lane divider
          pushStripSegment(yellowAcc, ax, az, bx, bz, -visHw + 0.24, 0.13, rd.bridge);
          pushStripSegment(whiteAcc, ax, az, bx, bz, visHw - 0.24, 0.13, rd.bridge);
          pushDashedLine(whiteAcc, ax, az, bx, bz, 0, 0.12, 2.8, 4.2, rd.bridge);
        } else {
          // Undivided two-way boulevard: double solid yellow centerline + white outer edge lines
          pushStripSegment(yellowAcc, ax, az, bx, bz, -0.11, 0.1, rd.bridge);
          pushStripSegment(yellowAcc, ax, az, bx, bz, 0.11, 0.1, rd.bridge);
          pushStripSegment(whiteAcc, ax, az, bx, bz, -visHw + 0.24, 0.12, rd.bridge);
          pushStripSegment(whiteAcc, ax, az, bx, bz, visHw - 0.24, 0.12, rd.bridge);
        }

        // Mid-block forward lane arrows on very long boulevards
        if (effLen >= 68) {
          const midD = effLen * 0.5;
          const mx = ax + tx * midD;
          const mz = az + tz * midD;
          if (isDivided) {
            pushDirectionalArrow(whiteAcc, mx - nx * (visHw * 0.46), mz - nz * (visHw * 0.46), nx, nz, tx, tz, 'straight', 0.86, rd.bridge);
            pushDirectionalArrow(whiteAcc, mx + nx * (visHw * 0.46), mz + nz * (visHw * 0.46), nx, nz, tx, tz, 'straight', 0.86, rd.bridge);
            arrowCount += 2;
          } else {
            pushDirectionalArrow(whiteAcc, mx + nx * (visHw * 0.48), mz + nz * (visHw * 0.48), nx, nz, tx, tz, 'straight', 0.86, rd.bridge);
            pushDirectionalArrow(whiteAcc, mx - nx * (visHw * 0.48), mz - nz * (visHw * 0.48), -nx, -nz, -tx, -tz, 'straight', 0.86, rd.bridge);
            arrowCount += 2;
          }
        }
      } else if (rd.kind === 'street') {
        // City street: solid white near intersections, dashed white mid-block + curb edge lines
        pushStripSegment(whiteAcc, ax, az, bx, bz, -visHw + 0.22, 0.1, rd.bridge);
        pushStripSegment(whiteAcc, ax, az, bx, bz, visHw - 0.22, 0.1, rd.bridge);

        const solidTip = Math.min(8.5, effLen * 0.24);
        if (effLen > 24 && (nA?.clusterId >= 0 || nB?.clusterId >= 0)) {
          if (nA?.clusterId >= 0) {
            pushStripSegment(whiteAcc, ax, az, ax + tx * solidTip, az + tz * solidTip, 0, 0.12, rd.bridge);
          }
          if (nB?.clusterId >= 0) {
            pushStripSegment(whiteAcc, bx - tx * solidTip, bz - tz * solidTip, bx, bz, 0, 0.12, rd.bridge);
          }
          const midStartX = ax + tx * (nA?.clusterId >= 0 ? solidTip : 0);
          const midStartZ = az + tz * (nA?.clusterId >= 0 ? solidTip : 0);
          const midEndX = bx - tx * (nB?.clusterId >= 0 ? solidTip : 0);
          const midEndZ = bz - tz * (nB?.clusterId >= 0 ? solidTip : 0);
          pushDashedLine(whiteAcc, midStartX, midStartZ, midEndX, midEndZ, 0, 0.12, 2.2, 3.6, rd.bridge);
        } else {
          pushDashedLine(whiteAcc, ax, az, bx, bz, 0, 0.12, 2.2, 3.6, rd.bridge);
        }
        // Yield/Speed-hump chevron stripe on long street blocks
        if (effLen >= 52 && rIdx % 3 === 0) {
          const humpD = effLen * 0.5;
          const hx = ax + tx * humpD;
          const hz = az + tz * humpD;
          const span = Math.max(2.2, (visHw - 0.35) * 2);
          for (let lat = -span * 0.42; lat <= span * 0.42; lat += 0.72) {
            pushAlignedQuad(yellowAcc, hx + nx * lat, hz + nz * lat, nx, nz, tx, tz, 0.32, 0.85, rd.bridge);
          }
        }
      } else if (rd.kind === 'tertiary' && effLen >= 13) {
        // Collector road: clean dashed centerline
        pushDashedLine(whiteAcc, ax, az, bx, bz, 0, 0.1, 1.8, 3.8, rd.bridge);
      }
    }
  }

  // 4. Generate Zebra Crossings, Stop Lines & Topology-Matched Directional Arrows at Intersections
  for (let i = 0; i < junctionNodes.length; i++) {
    const nIdx = junctionNodes[i];
    const n = nodes[nIdx];
    const cluster = clusterCenters[n.clusterId];
    if (!cluster || !cluster.hasMajor) continue;

    for (let e = 0; e < n.edges.length; e++) {
      const edge = n.edges[e];
      if (edge.kind === 'alley' || edge.kind === 'highway') continue;
      if (edge.segLen < 12) continue;

      const other = nodes[edge.otherNode];
      // Skip internal edges connecting two nodes inside the same intersection cluster
      if (other && other.clusterId === n.clusterId) continue;

      // Determine available turning directions out of this intersection when arriving from `edge`
      // Incoming travel direction into the node is (-edge.dirX, -edge.dirZ)
      const inX = -edge.dirX;
      const inZ = -edge.dirZ;
      let hasLeft = false;
      let hasStraight = false;
      let hasRight = false;

      for (let oe = 0; oe < n.edges.length; oe++) {
        if (oe === e) continue;
        const outEdge = n.edges[oe];
        const dot = inX * outEdge.dirX + inZ * outEdge.dirZ;
        // crossY = inX * outDirZ - inZ * outDirX -> >0 is right turn in XZ (+right = (-inZ, inX)), <0 is left turn
        const rightComp = -inZ * outEdge.dirX + inX * outEdge.dirZ;
        if (dot > 0.78) {
          hasStraight = true;
        } else if (dot > -0.65) {
          if (rightComp > 0.35) hasRight = true;
          else if (rightComp < -0.35) hasLeft = true;
        }
      }

      let arrowKind: ArrowKind = 'straight';
      if (hasStraight && hasLeft && hasRight) arrowKind = 'straight_all';
      else if (hasStraight && hasLeft) arrowKind = 'straight_left';
      else if (hasStraight && hasRight) arrowKind = 'straight_right';
      else if (hasLeft && hasRight) arrowKind = 'left_right';
      else if (hasLeft) arrowKind = 'left';
      else if (hasRight) arrowKind = 'right';

      const rd = ALL_SURFACED_ROADS[edge.roadIdx];
      const oneWay = isDividedCarriageway(
        edge.roadIdx,
        n.x,
        n.z,
        n.x + edge.dirX * edge.segLen,
        n.z + edge.dirZ * edge.segLen,
        edge.dirX,
        edge.dirZ,
        rd.name,
        rd.kind,
      );

      const setback = Math.max(4.6, cluster.maxHw + 1.85);
      placeIntersectionApproachSurfacing(
        n.x,
        n.z,
        edge.dirX,
        edge.dirZ,
        edge.segLen,
        edge.hw,
        edge.kind,
        edge.bridge,
        setback,
        arrowKind,
        oneWay,
      );
    }
  }

  // 5. Generate Roundabout Rings, Approach Crosswalks, Yield Bars & Counter-Clockwise Arrows
  for (let rbi = 0; rbi < QAZVIN_ROUNDABOUTS.length; rbi++) {
    const rb = QAZVIN_ROUNDABOUTS[rbi];
    const outerR = rb.r + 4.1;
    const innerR = Math.max(1.85, rb.r - 1.3);
    const midLaneR = (innerR + outerR) * 0.5;
    const segs = rb.r >= 10 ? 44 : 28;

    // Inner island ring + outer curb edge ring (dashed) + circulatory lane divider
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;

      // Solid inner yellow apron border around island
      pushStripSegment(
        yellowAcc,
        rb.x + Math.cos(a0) * (innerR + 0.16),
        rb.z + Math.sin(a0) * (innerR + 0.16),
        rb.x + Math.cos(a1) * (innerR + 0.16),
        rb.z + Math.sin(a1) * (innerR + 0.16),
        0,
        0.13,
        false,
      );

      // Dashed circulatory lane divider on wide roundabouts
      if (rb.r >= 5.5 && s % 2 === 0) {
        const arcLen = ((a1 - a0) * midLaneR) * 0.72;
        const tx = -Math.sin(am);
        const tz = Math.cos(am);
        pushAlignedQuad(
          whiteAcc,
          rb.x + Math.cos(am) * midLaneR,
          rb.z + Math.sin(am) * midLaneR,
          -tz,
          tx,
          tx,
          tz,
          0.14,
          arcLen,
          false,
        );
      }
    }

    // 4 counter-clockwise circulatory arrows on medium/large Qazvin roundabouts
    if (rb.r >= 6.2) {
      for (let q = 0; q < 4; q++) {
        const ang = q * (Math.PI * 0.5) + 0.35;
        const px = rb.x + Math.cos(ang) * midLaneR;
        const pz = rb.z + Math.sin(ang) * midLaneR;
        // Counter-clockwise in screen/XZ (from +X toward -Z -> tangent is (sin(ang), -cos(ang)))
        const ccwTx = Math.sin(ang);
        const ccwTz = -Math.cos(ang);
        const ccwRx = -ccwTz;
        const ccwRz = ccwTx;
        pushDirectionalArrow(whiteAcc, px, pz, ccwRx, ccwRz, ccwTx, ccwTz, 'straight', 0.86, false);
        arrowCount++;
      }
    }

    // Roundabout approach crosswalks + yield markings for every road arm connected to this roundabout
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dToCenter = Math.hypot(n.x - rb.x, n.z - rb.z);
      if (dToCenter > rb.r + 7.2) continue;
      for (let e = 0; e < n.edges.length; e++) {
        const edge = n.edges[e];
        if (edge.kind === 'alley' || edge.segLen < 12) continue;
        const other = nodes[edge.otherNode];
        if (!other) continue;
        const dOther = Math.hypot(other.x - rb.x, other.z - rb.z);
        // Only roads heading OUTWARD away from roundabout ring
        if (dOther <= rb.r + 8.5 || dOther <= dToCenter + 4.0) continue;

        const setback = Math.max(4.4, rb.r + 5.2 - dToCenter);
        placeIntersectionApproachSurfacing(
          n.x,
          n.z,
          edge.dirX,
          edge.dirZ,
          edge.segLen,
          edge.hw,
          edge.kind,
          edge.bridge,
          setback,
          'straight_right',
          false,
        );

        // Painted Yield-to-Roundabout Shark Teeth (مثلث‌های حق تقدم میدان)
        if (edge.segLen >= setback + 2.5) {
          const yNx = -edge.dirZ;
          const yNz = edge.dirX;
          const visHw = effectiveClearHalfWidth(edge.kind, edge.hw, edge.bridge);
          const yieldDist = setback - 1.35;
          if (yieldDist > 1.0) {
            const yCx = n.x + edge.dirX * yieldDist;
            const yCz = n.z + edge.dirZ * yieldDist;
            for (let lat = 0.35; lat <= visHw - 0.38; lat += 0.65) {
              pushLocalPolygon(
                whiteAcc,
                yCx + yNx * lat,
                yCz + yNz * lat,
                yNx,
                yNz,
                -edge.dirX,
                -edge.dirZ,
                [
                  [-0.2, -0.35],
                  [0.2, -0.35],
                  [0, 0.35],
                ],
                edge.bridge,
              );
            }
          }
        }
      }
    }
  }

  const whiteGeo = finalizeAccToGeo(whiteAcc, trackGeo);
  const yellowGeo = finalizeAccToGeo(yellowAcc, trackGeo);

  const whiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#edf2f7',
      roughness: 0.56,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const yellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.58,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const whiteMesh = new THREE.Mesh(whiteGeo, whiteMat);
  whiteMesh.receiveShadow = true;

  const yellowMesh = new THREE.Mesh(yellowGeo, yellowMat);
  yellowMesh.receiveShadow = true;

  return {
    whiteMesh,
    yellowMesh,
    crosswalkCount,
    arrowCount,
  };
}
