import type { ActiveNavigationRoute, NavigationTurnDirection } from '../types/game';
import {
  QAZVIN_DISTRICTS,
  QAZVIN_POIS,
  QAZVIN_ROADS,
  QAZVIN_ROUNDABOUTS,
  type QazvinRoad,
} from './qazvinGeoData';
import { BARAJIN_PARK_ROADS, getNearestRoadInfo, LANDMARKS } from './terrain';

interface GraphEdge {
  to: number;
  dist: number;
  cost: number;
  name: string;
}

interface GraphNode {
  x: number;
  z: number;
  edges: GraphEdge[];
}

const SNAP_CELL = 1.8;
const MERGE_DIST_SQ = 2.4 * 2.4;
const LINK_CELL = 12;

let cachedNodes: GraphNode[] | null = null;
let cachedCellIndex: Map<string, number[]> | null = null;

function roadWeightMultiplier(kind: QazvinRoad['kind']): number {
  if (kind === 'highway') return 0.88;
  if (kind === 'boulevard') return 0.92;
  if (kind === 'street') return 0.98;
  if (kind === 'tertiary') return 1.07;
  return 1.24;
}

function addEdge(nodes: GraphNode[], a: number, b: number, weightMul: number, name: string) {
  if (a === b) return;
  const na = nodes[a];
  const nb = nodes[b];
  const dist = Math.hypot(nb.x - na.x, nb.z - na.z);
  if (dist < 0.05) return;
  const cost = dist * weightMul;

  const existingAB = na.edges.find((e) => e.to === b);
  if (!existingAB) {
    na.edges.push({ to: b, dist, cost, name });
    nb.edges.push({ to: a, dist, cost, name });
  } else if (cost < existingAB.cost) {
    existingAB.cost = cost;
    if (name && !existingAB.name) existingAB.name = name;
    const rev = nb.edges.find((e) => e.to === a);
    if (rev) {
      rev.cost = cost;
      if (name && !rev.name) rev.name = name;
    }
  }
}

function ensureGraph(): { nodes: GraphNode[]; cellIndex: Map<string, number[]> } {
  if (cachedNodes && cachedCellIndex) {
    return { nodes: cachedNodes, cellIndex: cachedCellIndex };
  }

  const nodes: GraphNode[] = [];
  const snapMap = new Map<string, number[]>();

  const getOrCreateNode = (x: number, z: number): number => {
    const gx = Math.round(x / SNAP_CELL);
    const gz = Math.round(z / SNAP_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = snapMap.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const idx = list[i];
          const n = nodes[idx];
          const d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
          if (d2 <= MERGE_DIST_SQ) return idx;
        }
      }
    }
    const idx = nodes.length;
    nodes.push({ x, z, edges: [] });
    const k = `${gx},${gz}`;
    const bucket = snapMap.get(k);
    if (bucket) bucket.push(idx);
    else snapMap.set(k, [idx]);
    return idx;
  };

  const allNavRoads = [...QAZVIN_ROADS, ...BARAJIN_PARK_ROADS];
  for (const rd of allNavRoads) {
    if (rd.pts.length < 2) continue;
    const mul = roadWeightMultiplier(rd.kind);
    let prevIdx = getOrCreateNode(rd.pts[0][0], rd.pts[0][1]);
    for (let i = 1; i < rd.pts.length; i++) {
      const curIdx = getOrCreateNode(rd.pts[i][0], rd.pts[i][1]);
      addEdge(nodes, prevIdx, curIdx, mul, rd.name);
      prevIdx = curIdx;
    }
  }

  // Build coarse spatial hash over all graph nodes for T-junction bridging & start/dest lookup
  const cellIndex = new Map<string, number[]>();
  for (let i = 0; i < nodes.length; i++) {
    const cx = Math.floor(nodes[i].x / LINK_CELL);
    const cz = Math.floor(nodes[i].z / LINK_CELL);
    const key = `${cx},${cz}`;
    const arr = cellIndex.get(key);
    if (arr) arr.push(i);
    else cellIndex.set(key, [i]);
  }

  // Stitch close street junctions/endpoints (< 7.5m) that OSM slightly separated (roundabout exits, divided lanes, T-junctions)
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const cx = Math.floor(n.x / LINK_CELL);
    const cz = Math.floor(n.z / LINK_CELL);
    const maxLinkD2 = n.edges.length <= 1 ? 8.5 * 8.5 : 5.0 * 5.0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cand = cellIndex.get(`${cx + dx},${cz + dz}`);
        if (!cand) continue;
        for (let k = 0; k < cand.length; k++) {
          const j = cand[k];
          if (j <= i) continue;
          const m = nodes[j];
          const d2 = (n.x - m.x) * (n.x - m.x) + (n.z - m.z) * (n.z - m.z);
          if (d2 <= maxLinkD2) {
            addEdge(nodes, i, j, 1.05, '');
          }
        }
      }
    }
  }

  // Connect roundabout hubs cleanly so any road touching a roundabout flows seamlessly through it
  for (const rb of QAZVIN_ROUNDABOUTS) {
    const cx = Math.floor(rb.x / LINK_CELL);
    const cz = Math.floor(rb.z / LINK_CELL);
    const rimRadius = rb.r + 12;
    const nearby: number[] = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const cand = cellIndex.get(`${cx + dx},${cz + dz}`);
        if (!cand) continue;
        for (let k = 0; k < cand.length; k++) {
          const j = cand[k];
          const m = nodes[j];
          if (Math.hypot(m.x - rb.x, m.z - rb.z) <= rimRadius) {
            nearby.push(j);
          }
        }
      }
    }
    if (nearby.length >= 2) {
      nearby.sort((a, b) => {
        const angA = Math.atan2(nodes[a].z - rb.z, nodes[a].x - rb.x);
        const angB = Math.atan2(nodes[b].z - rb.z, nodes[b].x - rb.x);
        return angA - angB;
      });
      for (let k = 0; k < nearby.length; k++) {
        const a = nearby[k];
        const b = nearby[(k + 1) % nearby.length];
        if (Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z) < 28) {
          addEdge(nodes, a, b, 0.96, rb.name);
        }
      }
    }
  }

  cachedNodes = nodes;
  cachedCellIndex = cellIndex;
  return { nodes, cellIndex };
}

function findNearestNodes(
  x: number,
  z: number,
  nodes: GraphNode[],
  cellIndex: Map<string, number[]>,
  limit = 4,
): number[] {
  const cx = Math.floor(x / LINK_CELL);
  const cz = Math.floor(z / LINK_CELL);
  const best: Array<{ id: number; d2: number }> = [];

  for (let radius = 2; radius <= 8; radius += 3) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const list = cellIndex.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const id = list[i];
          const n = nodes[id];
          const d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
          best.push({ id, d2 });
        }
      }
    }
    if (best.length >= limit) break;
  }

  if (best.length === 0) {
    let minId = 0;
    let minD2 = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
      if (d2 < minD2) {
        minD2 = d2;
        minId = i;
      }
    }
    return [minId];
  }

  best.sort((a, b) => a.d2 - b.d2);
  const res: number[] = [];
  for (let i = 0; i < best.length && res.length < limit; i++) {
    res.push(best[i].id);
  }
  return res;
}

class MinHeap {
  private ids: number[] = [];
  private scores: number[] = [];

  get size() {
    return this.ids.length;
  }

  push(id: number, score: number) {
    this.ids.push(id);
    this.scores.push(score);
    let idx = this.ids.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.scores[parent] <= this.scores[idx]) break;
      [this.ids[parent], this.ids[idx]] = [this.ids[idx], this.ids[parent]];
      [this.scores[parent], this.scores[idx]] = [this.scores[idx], this.scores[parent]];
      idx = parent;
    }
  }

  pop(): number {
    const top = this.ids[0];
    const lastId = this.ids.pop()!;
    const lastScore = this.scores.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = lastId;
      this.scores[0] = lastScore;
      let idx = 0;
      const len = this.ids.length;
      while (true) {
        const l = idx * 2 + 1;
        const r = l + 1;
        let smallest = idx;
        if (l < len && this.scores[l] < this.scores[smallest]) smallest = l;
        if (r < len && this.scores[r] < this.scores[smallest]) smallest = r;
        if (smallest === idx) break;
        [this.ids[idx], this.ids[smallest]] = [this.ids[smallest], this.ids[idx]];
        [this.scores[idx], this.scores[smallest]] = [this.scores[smallest], this.scores[idx]];
        idx = smallest;
      }
    }
    return top;
  }
}

export function findQazvinRoute(
  startX: number,
  startZ: number,
  destX: number,
  destZ: number,
  destName: string,
  destNameFa: string,
): ActiveNavigationRoute {
  const directDist = Math.hypot(destX - startX, destZ - startZ);
  if (directDist < 12) {
    return buildNavigationRoute([
      [startX, startZ],
      [destX, destZ],
    ], destX, destZ, destName, destNameFa, []);
  }

  const { nodes, cellIndex } = ensureGraph();
  const startCandidates = findNearestNodes(startX, startZ, nodes, cellIndex, 4);
  const goalCandidates = new Set(findNearestNodes(destX, destZ, nodes, cellIndex, 4));

  const nCount = nodes.length;
  const gScore = new Float64Array(nCount);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(nCount);
  cameFrom.fill(-1);
  const cameEdgeName: string[] = new Array(nCount).fill('');
  const closed = new Uint8Array(nCount);

  const open = new MinHeap();
  for (const sId of startCandidates) {
    const enterCost = Math.hypot(nodes[sId].x - startX, nodes[sId].z - startZ) * 1.15;
    gScore[sId] = enterCost;
    const h = Math.hypot(destX - nodes[sId].x, destZ - nodes[sId].z) * 0.88;
    open.push(sId, enterCost + h);
  }

  let reachedGoal = -1;
  let bestPartialNode = startCandidates[0];
  let bestPartialDist = Infinity;

  let iterations = 0;
  const maxIterations = 24000;

  while (open.size > 0 && iterations < maxIterations) {
    iterations++;
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;

    const curNode = nodes[cur];
    const distToGoal = Math.hypot(destX - curNode.x, destZ - curNode.z);
    if (distToGoal < bestPartialDist) {
      bestPartialDist = distToGoal;
      bestPartialNode = cur;
    }

    if (goalCandidates.has(cur)) {
      reachedGoal = cur;
      break;
    }

    const curG = gScore[cur];
    for (let i = 0; i < curNode.edges.length; i++) {
      const edge = curNode.edges[i];
      if (closed[edge.to]) continue;
      const tentativeG = curG + edge.cost;
      if (tentativeG < gScore[edge.to]) {
        gScore[edge.to] = tentativeG;
        cameFrom[edge.to] = cur;
        cameEdgeName[edge.to] = edge.name;
        const nb = nodes[edge.to];
        const h = Math.hypot(destX - nb.x, destZ - nb.z) * 0.88;
        open.push(edge.to, tentativeG + h);
      }
    }
  }

  const endNode = reachedGoal >= 0 ? reachedGoal : bestPartialNode;
  const pathIndices: number[] = [];
  let trace = endNode;
  while (trace >= 0) {
    pathIndices.push(trace);
    trace = cameFrom[trace];
  }
  pathIndices.reverse();

  // If disconnected completely and direct is cleaner, use direct fallback
  const endDistToDest = endNode >= 0 ? Math.hypot(destX - nodes[endNode].x, destZ - nodes[endNode].z) : Infinity;
  if (pathIndices.length < 2 || endDistToDest > directDist * 0.85 + 35) {
    return buildNavigationRoute([
      [startX, startZ],
      [destX, destZ],
    ], destX, destZ, destName, destNameFa, []);
  }

  const rawPoints: Array<[number, number]> = [[startX, startZ]];
  const segNames: string[] = [''];
  for (let i = 0; i < pathIndices.length; i++) {
    const idx = pathIndices[i];
    const n = nodes[idx];
    const last = rawPoints[rawPoints.length - 1];
    if (Math.hypot(n.x - last[0], n.z - last[1]) >= 1.2) {
      rawPoints.push([n.x, n.z]);
      segNames.push(cameEdgeName[idx] || '');
    }
  }
  const tail = rawPoints[rawPoints.length - 1];
  if (Math.hypot(destX - tail[0], destZ - tail[1]) >= 1.2) {
    rawPoints.push([destX, destZ]);
    segNames.push('');
  }

  return buildNavigationRoute(rawPoints, destX, destZ, destName, destNameFa, segNames);
}

function buildNavigationRoute(
  points: Array<[number, number]>,
  destX: number,
  destZ: number,
  destName: string,
  destNameFa: string,
  segNames: string[],
): ActiveNavigationRoute {
  let totalDist = 0;
  for (let i = 0; i < points.length - 1; i++) {
    totalDist += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
  }

  const nextTurn = computeNextTurn(points, segNames, destNameFa || destName);

  return {
    destX,
    destZ,
    destName,
    destNameFa,
    points,
    remainingDistanceMeters: Math.round(totalDist),
    nextTurn,
  };
}

function computeNextTurn(
  points: Array<[number, number]>,
  segNames: string[],
  fallbackStreet: string,
): ActiveNavigationRoute['nextTurn'] {
  if (points.length <= 2) {
    const d = points.length === 2 ? Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) : 0;
    const road = points.length >= 2 ? getNearestRoadInfo(points[1][0], points[1][1]) : null;
    return {
      direction: d < 35 ? 'arrive' : 'straight',
      distToTurn: Math.round(d),
      streetName: road?.name || fallbackStreet,
    };
  }

  let accumDist = 0;
  for (let i = 0; i < points.length - 2; i++) {
    const ax = points[i + 1][0] - points[i][0];
    const az = points[i + 1][1] - points[i][1];
    const lenA = Math.hypot(ax, az);
    accumDist += lenA;
    if (lenA < 1.0) continue;

    // Look ahead across tiny segments to capture genuine intersection turns
    let j = i + 1;
    let bx = points[j + 1][0] - points[j][0];
    let bz = points[j + 1][1] - points[j][1];
    while (j < points.length - 2 && Math.hypot(bx, bz) < 4.5) {
      j++;
      bx = points[j + 1][0] - points[i + 1][0];
      bz = points[j + 1][1] - points[i + 1][1];
    }
    const lenB = Math.hypot(bx, bz);
    if (lenB < 1.0) continue;

    const dax = ax / lenA;
    const daz = az / lenA;
    const dbx = bx / lenB;
    const dbz = bz / lenB;
    const dot = THREE_CLAMP(dax * dbx + daz * dbz, -1, 1);
    const angle = Math.acos(dot);

    if (angle > 0.54) {
      const cross = dax * dbz - daz * dbx;
      let direction: NavigationTurnDirection;
      if (dot < -0.55) direction = 'uturn';
      else direction = cross > 0 ? 'right' : 'left';

      const roadAtTurn =
        segNames[j + 1] ||
        getNearestRoadInfo(points[j + 1][0], points[j + 1][1])?.name ||
        fallbackStreet;

      return {
        direction,
        distToTurn: Math.max(1, Math.round(accumDist)),
        streetName: roadAtTurn,
      };
    }
  }

  const totalD = Math.round(
    points.slice(0, -1).reduce((s, p, idx) => s + Math.hypot(points[idx + 1][0] - p[0], points[idx + 1][1] - p[1]), 0),
  );
  const roadInfo = getNearestRoadInfo(points[Math.min(1, points.length - 1)][0], points[Math.min(1, points.length - 1)][1]);
  return {
    direction: totalD < 32 ? 'arrive' : 'straight',
    distToTurn: totalD,
    streetName: roadInfo?.name || fallbackStreet,
  };
}

function THREE_CLAMP(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Slices the active route dynamically to start at the player's current projection along the route,
 * and signals `offRoute: true` if the player strayed more than 24m from the polyline.
 */
export function updateLiveNavigationProgress(
  route: ActiveNavigationRoute,
  playerX: number,
  playerZ: number,
): { updated: ActiveNavigationRoute; offRoute: boolean } {
  const pts = route.points;
  if (pts.length < 2) {
    return { updated: route, offRoute: false };
  }

  let bestSeg = 0;
  let bestDistSq = Infinity;
  let bestPx = pts[0][0];
  let bestPz = pts[0][1];

  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0.001 ? THREE_CLAMP(((playerX - ax) * dx + (playerZ - az) * dz) / l2, 0, 1) : 0;
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d2 = (playerX - px) * (playerX - px) + (playerZ - pz) * (playerZ - pz);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestSeg = i;
      bestPx = px;
      bestPz = pz;
    }
  }

  if (bestDistSq > 26 * 26) {
    return { updated: route, offRoute: true };
  }

  const sliced: Array<[number, number]> = [[bestPx, bestPz]];
  for (let i = bestSeg + 1; i < pts.length; i++) {
    const last = sliced[sliced.length - 1];
    if (Math.hypot(pts[i][0] - last[0], pts[i][1] - last[1]) >= 1.0) {
      sliced.push(pts[i]);
    }
  }
  if (sliced.length === 1) {
    sliced.push([route.destX, route.destZ]);
  }

  let remDist = 0;
  for (let i = 0; i < sliced.length - 1; i++) {
    remDist += Math.hypot(sliced[i + 1][0] - sliced[i][0], sliced[i + 1][1] - sliced[i][1]);
  }

  const nextTurn = computeNextTurn(sliced, [], route.destNameFa || route.destName);

  return {
    offRoute: false,
    updated: {
      ...route,
      points: sliced,
      remainingDistanceMeters: Math.round(remDist),
      nextTurn,
    },
  };
}

/**
 * Resolves a human-readable Qazvin address/place name for any clicked map point (x, z).
 */
export function describeQazvinLocation(x: number, z: number): { name: string; nameFa: string } {
  // 1. Check nearby Roundabout (< 28m)
  let bestRb: { name: string; nameEn: string; d: number } | null = null;
  for (const rb of QAZVIN_ROUNDABOUTS) {
    const d = Math.hypot(rb.x - x, rb.z - z);
    if (d < Math.max(26, rb.r + 14) && (!bestRb || d < bestRb.d)) {
      bestRb = { name: rb.name, nameEn: rb.nameEn, d };
    }
  }
  if (bestRb) {
    return { name: bestRb.nameEn, nameFa: bestRb.name };
  }

  // 2. Check nearby POI (< 26m) & major Barajin/urban monuments
  const extraNamedSpots: Array<{ x: number; z: number; name: string; nameEn: string }> = [
    { x: LANDMARKS.SHAHID_BABAEI_JET.x, z: LANDMARKS.SHAHID_BABAEI_JET.z, name: 'المان هواپیمای جنگنده شهید بابایی', nameEn: 'Shahid Babaei F-5 Jet Monument' },
    { x: LANDMARKS.BARAJIN_TOWER.x, z: LANDMARKS.BARAJIN_TOWER.z, name: 'یادمان شهدای گمنام و بام قزوین (باراجین)', nameEn: 'Bam-e Qazvin & Barajin Martyrs Memorial' },
    { x: LANDMARKS.BARAJIN_WHEEL.x, z: LANDMARKS.BARAJIN_WHEEL.z, name: 'چرخ‌وفلک شهربازی دالفک باراجین', nameEn: 'Dalfak Amusement Park & Ferris Wheel' },
    { x: LANDMARKS.BARAJIN_BRIDGE.x, z: LANDMARKS.BARAJIN_BRIDGE.z, name: 'پل معلق بوستان باراجین', nameEn: 'Barajin Suspension Bridge' },
    { x: LANDMARKS.BARAJIN_PARK.x, z: LANDMARKS.BARAJIN_PARK.z, name: 'بوستان فدک باراجین', nameEn: 'Boostan-e Fadak (Barajin Park)' },
  ];
  for (const spot of extraNamedSpots) {
    if (Math.hypot(spot.x - x, spot.z - z) < 34) {
      return { name: spot.nameEn, nameFa: spot.name };
    }
  }

  let bestPoi: { name: string; nameEn: string; d: number } | null = null;
  for (const poi of QAZVIN_POIS) {
    const d = Math.hypot(poi.x - x, poi.z - z);
    if (d < 24 && (!bestPoi || d < bestPoi.d)) {
      bestPoi = { name: poi.name, nameEn: poi.nameEn, d };
    }
  }
  if (bestPoi) {
    return { name: bestPoi.nameEn, nameFa: bestPoi.name };
  }

  // 3. Nearest road + district
  const road = getNearestRoadInfo(x, z);
  let bestDist: { name: string; nameEn: string; d: number } | null = null;
  for (const dist of QAZVIN_DISTRICTS) {
    const d = Math.hypot(dist.x - x, dist.z - z);
    if (!bestDist || d < bestDist.d) {
      bestDist = { name: dist.name, nameEn: dist.nameEn, d };
    }
  }

  if (road?.name && bestDist) {
    return {
      name: `${road.name} (${bestDist.nameEn})`,
      nameFa: `${road.name} (${bestDist.name})`,
    };
  }
  if (road?.name) {
    return { name: road.name, nameFa: road.name };
  }
  if (bestDist) {
    return { name: bestDist.nameEn, nameFa: `محله ${bestDist.name}` };
  }
  return {
    name: `Qazvin (${Math.round(x)}, ${Math.round(z)})`,
    nameFa: `مختصات (${Math.round(x)}, ${Math.round(z)})`,
  };
}
