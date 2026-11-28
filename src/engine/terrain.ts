import type { TimelineFlags } from '../types/game';
import {
  QAZVIN_ROADS,
  QAZVIN_ROUNDABOUTS,
  QAZVIN_PARKS,
  QAZVIN_WATERWAYS,
  QAZVIN_PROJECTION,
  QazvinRoad,
} from './qazvinGeoData';

export const WORLD_RADIUS = 1650;
export const PLAYABLE_RADIUS = 1180;
export const STREAM_X = -245;

export const CITY_BOUNDS = {
  minX: QAZVIN_PROJECTION.minX,
  maxX: QAZVIN_PROJECTION.maxX,
  minZ: QAZVIN_PROJECTION.minZ,
  maxZ: QAZVIN_PROJECTION.maxZ,
  centerX: QAZVIN_PROJECTION.centerX,
  centerZ: QAZVIN_PROJECTION.centerZ,
};

export interface LandmarkPos {
  x: number;
  z: number;
}

// Authentic projected Qazvin City coordinates (Origin 0,0 = Sabzeh Meydan / Azadi Sq, 1:4.5m)
export const LANDMARKS: Record<string, LandmarkPos> = {
  PLAYER_SPAWN: { x: 0, z: 8 },
  VILLAGE_SQUARE: { x: 0, z: 22 },           // باغ چهل ستون و سبزه میدان
  SAD_AL_SALTANEH: { x: -73, z: -44 },       // کاروانسرای سعدالسلطنه و کافه سنتی
  BOATHOUSE: { x: -58, z: -94 },             // موزه حمام قجر
  HARBORMASTER_HOUSE: { x: 36, z: -15 },     // خانه میراثی قزوین (ورودی)
  WORKSHOP: { x: -54, z: 95 },               // کارگاه مسگری دباغان
  ALI_QAPU_GATE: { x: -23, z: 77 },          // سردر عالی قاپو (خیابان سپه)
  HARBOR_PIER: { x: -38, z: 257 },           // مسجد جامع عتیق قزوین
  LIGHTHOUSE: { x: 13, z: 312 },             // آب‌انبار سردار و بادگیرهای دوقلو
  SEA_CAVE_CACHE: { x: 42, z: 328 },         // راهروی زیرزمینی آب‌انبار سردار
  BRIDGE: { x: -245, z: -54 },               // پل نواب صفوی روی رودخانه ارنزک
  SLUICE_MILL: { x: -275, z: 45 },           // آسیاب آبی رودخانه ارنزک
  SUNKEN_STRONGBOX: { x: -288, z: 72 },      // بستر رودخانه ارنزک
  FISHERMAN_HUT: { x: -292, z: 96 },         // کپر کنار رودخانه ارنزک
  DARB_KOUSHK_GATE: { x: -64, z: -260 },     // دروازه تاریخی درب کوشک
  TEHRAN_QADIM_GATE: { x: 209, z: 253 },     // دروازه تاریخی تهران قدیم
  CHAPEL_RUIN: { x: 78, z: -46 },            // برج ساعت بلدیه / خیابان خیام
  RESEARCH_STATION: { x: 164, z: -702 },     // مرکز پژوهش‌های دانشگاه (شهرک دانشگاه)
  CHRONO_BEACON_ORIG: { x: 115, z: -108 },   // چهارراه فردوسی - طالقانی
  CHRONO_BEACON_MOVED: { x: 152, z: -104 },  // بلوار پادگان / پارک ملت
  TEMPORAL_FACILITY: { x: 240, z: -1010 },   // رصدخانه دامنه‌های باراجین
  BANK_MAIN: { x: 72, z: -14 },              // بانک مرکزی سه‌راه خیام
  OFFICE_MAIN: { x: 68, z: -68 },            // ساختمان اداری خیام شمالی
  CLUB_MAIN: { x: 82, z: -148 },             // کلاب شبانه خیام شمالی
};

export function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 === 0) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

// Spatial grid over real Qazvin OSM roads, waterways, and parks for O(1) queries
const SPATIAL_CELL = 24;
interface SegEntry {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  hw: number;
  kind: QazvinRoad['kind'];
  name: string;
  bridge: boolean;
}
interface WaterSeg {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  hw: number;
  isRiver: boolean;
}

const roadBuckets = new Map<string, SegEntry[]>();
const waterBuckets = new Map<string, WaterSeg[]>();
const parkBuckets = new Map<string, typeof QAZVIN_PARKS>();

function bucketKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

function indexRoadSegment(seg: SegEntry) {
  const pad = seg.hw + 6;
  const minGx = Math.floor((Math.min(seg.x1, seg.x2) - pad) / SPATIAL_CELL);
  const maxGx = Math.floor((Math.max(seg.x1, seg.x2) + pad) / SPATIAL_CELL);
  const minGz = Math.floor((Math.min(seg.z1, seg.z2) - pad) / SPATIAL_CELL);
  const maxGz = Math.floor((Math.max(seg.z1, seg.z2) + pad) / SPATIAL_CELL);
  for (let gx = minGx; gx <= maxGx; gx++) {
    for (let gz = minGz; gz <= maxGz; gz++) {
      const k = bucketKey(gx, gz);
      let list = roadBuckets.get(k);
      if (!list) {
        list = [];
        roadBuckets.set(k, list);
      }
      list.push(seg);
    }
  }
}

for (const rd of QAZVIN_ROADS) {
  for (let i = 0; i < rd.pts.length - 1; i++) {
    indexRoadSegment({
      x1: rd.pts[i][0],
      z1: rd.pts[i][1],
      x2: rd.pts[i + 1][0],
      z2: rd.pts[i + 1][1],
      hw: rd.hw,
      kind: rd.kind,
      name: rd.name,
      bridge: rd.bridge,
    });
  }
}

for (const ww of QAZVIN_WATERWAYS) {
  const isRiver = ww.kind === 'river';
  for (let i = 0; i < ww.pts.length - 1; i++) {
    const x1 = ww.pts[i][0], z1 = ww.pts[i][1];
    const x2 = ww.pts[i + 1][0], z2 = ww.pts[i + 1][1];
    const pad = ww.hw + 6;
    const minGx = Math.floor((Math.min(x1, x2) - pad) / SPATIAL_CELL);
    const maxGx = Math.floor((Math.max(x1, x2) + pad) / SPATIAL_CELL);
    const minGz = Math.floor((Math.min(z1, z2) - pad) / SPATIAL_CELL);
    const maxGz = Math.floor((Math.max(z1, z2) + pad) / SPATIAL_CELL);
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const k = bucketKey(gx, gz);
        let list = waterBuckets.get(k);
        if (!list) {
          list = [];
          waterBuckets.set(k, list);
        }
        list.push({ x1, z1, x2, z2, hw: ww.hw, isRiver });
      }
    }
  }
}

for (const pk of QAZVIN_PARKS) {
  const minGx = Math.floor((pk.cx - pk.r - 4) / SPATIAL_CELL);
  const maxGx = Math.floor((pk.cx + pk.r + 4) / SPATIAL_CELL);
  const minGz = Math.floor((pk.cz - pk.r - 4) / SPATIAL_CELL);
  const maxGz = Math.floor((pk.cz + pk.r + 4) / SPATIAL_CELL);
  for (let gx = minGx; gx <= maxGx; gx++) {
    for (let gz = minGz; gz <= maxGz; gz++) {
      const k = bucketKey(gx, gz);
      let list = parkBuckets.get(k);
      if (!list) {
        list = [];
        parkBuckets.set(k, list);
      }
      list.push(pk);
    }
  }
}

export function isOnCityRoad(x: number, z: number, extraMargin = 0): boolean {
  const gx = Math.floor(x / SPATIAL_CELL);
  const gz = Math.floor(z / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const segs = roadBuckets.get(bucketKey(gx + dx, gz + dz));
      if (!segs) continue;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const r = s.hw + extraMargin;
        const d2 = distToSegmentSq(x, z, s.x1, s.z1, s.x2, s.z2);
        if (d2 <= r * r) return true;
      }
    }
  }
  for (let i = 0; i < QAZVIN_ROUNDABOUTS.length; i++) {
    const rb = QAZVIN_ROUNDABOUTS[i];
    const d = Math.hypot(x - rb.x, z - rb.z);
    if (d <= rb.r + 4.2 && d >= Math.max(2.2, rb.r - 2.6)) return true;
  }
  return false;
}

export function getNearestRoadInfo(
  x: number,
  z: number
): { dist: number; name: string; kind: QazvinRoad['kind'] } | null {
  const gx = Math.floor(x / SPATIAL_CELL);
  const gz = Math.floor(z / SPATIAL_CELL);
  let bestDist2 = Infinity;
  let bestName = '';
  let bestKind: QazvinRoad['kind'] = 'alley';
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const segs = roadBuckets.get(bucketKey(gx + dx, gz + dz));
      if (!segs) continue;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const d2 = distToSegmentSq(x, z, s.x1, s.z1, s.x2, s.z2);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestName = s.name;
          bestKind = s.kind;
        }
      }
    }
  }
  if (!Number.isFinite(bestDist2)) return null;
  return { dist: Math.sqrt(bestDist2), name: bestName, kind: bestKind };
}

export function isOnWalkingPath(x: number, z: number): boolean {
  if (Math.hypot(x, z - 8) < 20) return true; // Sabzeh Meydan plaza walks
  const gx = Math.floor(x / SPATIAL_CELL);
  const gz = Math.floor(z / SPATIAL_CELL);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const segs = roadBuckets.get(bucketKey(gx + dx, gz + dz));
      if (!segs) continue;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const r = s.hw + 1.8;
        if (distToSegmentSq(x, z, s.x1, s.z1, s.x2, s.z2) <= r * r) return true;
      }
    }
  }
  return false;
}

export function isInPark(x: number, z: number): boolean {
  if (Math.abs(x) < 20 && z >= -4 && z <= 38) return true; // Bagh-e Chehel Sotoun
  const list = parkBuckets.get(bucketKey(Math.floor(x / SPATIAL_CELL), Math.floor(z / SPATIAL_CELL)));
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const pk = list[i];
    if (Math.hypot(x - pk.cx, z - pk.cz) <= pk.r * 0.85) return true;
  }
  return false;
}

function getNearestWaterDist(x: number, z: number): { dist: number; hw: number; isRiver: boolean } | null {
  const gx = Math.floor(x / SPATIAL_CELL);
  const gz = Math.floor(z / SPATIAL_CELL);
  let bestD2 = Infinity;
  let bestHw = 0;
  let bestRiver = false;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const list = waterBuckets.get(bucketKey(gx + dx, gz + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        const d2 = distToSegmentSq(x, z, w.x1, w.z1, w.x2, w.z2);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestHw = w.hw;
          bestRiver = w.isRiver;
        }
      }
    }
  }
  if (!Number.isFinite(bestD2)) return null;
  return { dist: Math.sqrt(bestD2), hw: bestHw, isRiver: bestRiver };
}

export function getStreamDepth(x: number, z: number, flags?: TimelineFlags): number {
  const water = getNearestWaterDist(x, z);
  if (!water || !water.isRiver) return 0;
  if (water.dist > water.hw + 1.2) return 0;
  // Keep Navvab bridge area passable when bridge is intact, and drain lower river when diverted
  const onNavvabBridge = Math.abs(z - LANDMARKS.BRIDGE.z) < 8 && Math.abs(x - LANDMARKS.BRIDGE.x) < 16;
  if (onNavvabBridge && flags?.BRIDGE_REPAIRED) return 0;
  if (flags?.WATER_CHANNEL_DIVERTED && z > LANDMARKS.SLUICE_MILL.z + 8) return 0;
  const t = 1 - smoothstep(water.hw * 0.4, water.hw + 1.2, water.dist);
  return 1.35 * t;
}

export function getAlborzRidgeHeight(x: number, z: number): number {
  // Alborz & Barajin mountain backdrop north of Qazvin (z < -930) + distant eastern/western foothills
  let h = 0;
  if (z < -930) {
    const northDist = -930 - z;
    const ridge1 = Math.sin(x * 0.0085) * 14 + Math.cos(x * 0.021) * 7 + Math.sin(x * 0.045 + z * 0.018) * 3.5;
    h += smoothstep(0, 480, northDist) * (46 + ridge1);
  }
  // Gentle northern Qazvin plateau incline toward Barajin/Daneshgah
  if (z < -420) {
    h += smoothstep(-420, -1050, z) * 3.8;
  }
  // Eastern Barajin foothills (beyond Minoodar x > 940)
  if (x > 940) {
    const eastDist = x - 940;
    h += smoothstep(0, 420, eastDist) * (24 + Math.sin(z * 0.015) * 8);
  }
  // Outer horizon bowl far outside playable Qazvin
  const dx = x - CITY_BOUNDS.centerX;
  const dz = z - CITY_BOUNDS.centerZ;
  const r = Math.hypot(dx, dz);
  if (r > 1200) {
    const wave = Math.sin(x * 0.011 + z * 0.009) * 12 + Math.cos(x * 0.023 - z * 0.014) * 6;
    h += smoothstep(1200, 1600, r) * (32 + wave);
  }
  return h;
}

export function getTerrainHeight(x: number, z: number, flags?: TimelineFlags): number {
  const ridge = getAlborzRidgeHeight(x, z);
  const stream = getStreamDepth(x, z, flags);
  // Subtle micro-undulation only outside roads/landmark pads
  const micro =
    (Math.sin(x * 0.025) * Math.cos(z * 0.025) * 0.14 +
      Math.sin(x * 0.07 + 1.2) * 0.04) *
    smoothstep(18, 45, Math.hypot(x, z));

  let flattenWeight = 0;
  for (const key in LANDMARKS) {
    const lm = LANDMARKS[key];
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < 22) {
      flattenWeight = Math.max(flattenWeight, 1 - smoothstep(10, 22, d));
    }
  }
  if (isOnCityRoad(x, z)) flattenWeight = 1;

  const plateauH = ridge + micro * (1 - flattenWeight);
  return Math.max(-1.6, plateauH - stream);
}

export function getGroundSlopeNormal(
  x: number,
  z: number,
  flags?: TimelineFlags
): { nx: number; ny: number; nz: number } {
  const eps = 1.2;
  const hL = getTerrainHeight(x - eps, z, flags);
  const hR = getTerrainHeight(x + eps, z, flags);
  const hD = getTerrainHeight(x, z - eps, flags);
  const hU = getTerrainHeight(x, z + eps, flags);
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  const len = Math.hypot(-dx, 1, -dz);
  return { nx: -dx / len, ny: 1 / len, nz: -dz / len };
}
