import * as THREE from 'three';
import type { Era, TimelineFlags, WeatherState } from '../types/game';
import type { SpatialCollisionWorld } from './physics';
import { getNearestRoadInfo } from './terrain';
import { findQazvinRoute } from './navigation';
import type { VehicleArchetype } from './vehicleBuilder';

export interface DiurnalTrafficProfile {
  /** Normalized vehicle spawn density [0..1] for the current hour & era */
  density: number;
  /** Arterial flow speed multiplier [0.42..1.45] factoring congestion & weather */
  flowSpeedFactor: number;
}

export interface TrafficSpawnSpec {
  id: string;
  era: Era;
  archetype: VehicleArchetype;
  color: string;
  spawnThreshold: number;
  driverPace: number;
  route: Array<[number, number]>;
  startRouteIdx: number;
  startX: number;
  startZ: number;
  startYaw: number;
}

export interface ManagedTrafficVehicle {
  id: string;
  era: Era;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  wheelSpin: number;
  wheelRadius: number;
  isPolice?: boolean;
  isAmbient?: boolean;
  route?: Array<[number, number]>;
  routeIdx?: number;
  activeInTraffic?: boolean;
  spawnThreshold?: number;
  driverPace?: number;
  cachedRoadBaseSpeed?: number;
  roadSpeedTimer?: number;
}

// Qazvin 24-hour diurnal traffic curve: [hour, density01, flowSpeedFactor]
const QAZVIN_DIURNAL_CURVE: ReadonlyArray<[number, number, number]> = [
  [0.0, 0.18, 1.32],
  [3.5, 0.10, 1.42],
  [5.5, 0.24, 1.26],
  [7.0, 0.62, 0.92],
  [8.5, 0.92, 0.56],  // Morning school/work rush
  [10.5, 0.68, 0.86],
  [13.0, 0.84, 0.66], // Midday bazaar/school dismissal surge
  [15.0, 0.64, 0.90],
  [17.5, 0.96, 0.52], // Early evening commute build-up
  [19.2, 1.00, 0.46], // Peak Qazvin evening rush
  [21.0, 0.74, 0.78],
  [22.8, 0.40, 1.12],
  [24.0, 0.18, 1.32],
];

/**
 * Computes smooth time-of-day traffic density and arterial flow speed factor for Qazvin.
 */
export function computeDiurnalTrafficProfile(
  timeOfDay: number,
  era: Era,
  weather: WeatherState,
): DiurnalTrafficProfile {
  const hr = ((timeOfDay % 24) + 24) % 24;
  let density = 0.5;
  let flow = 1.0;

  for (let i = 0; i < QAZVIN_DIURNAL_CURVE.length - 1; i++) {
    const [h0, d0, f0] = QAZVIN_DIURNAL_CURVE[i];
    const [h1, d1, f1] = QAZVIN_DIURNAL_CURVE[i + 1];
    if (hr >= h0 && hr <= h1) {
      const t = (hr - h0) / Math.max(0.001, h1 - h0);
      // Cosine smoothstep interpolation for organic hourly transitions
      const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
      density = d0 + (d1 - d0) * s;
      flow = f0 + (f1 - f0) * s;
      break;
    }
  }

  const eraDensityScale = era === 'past' ? 0.76 : 1.0;
  const eraFlowScale = era === 'past' ? 1.04 : 1.0;
  const weatherFlowScale =
    weather === 'snow'
      ? 0.68
      : weather === 'storm'
        ? 0.72
        : weather === 'rain'
          ? 0.82
          : weather === 'mist'
            ? 0.88
            : 1.0;
  const weatherDensityScale = weather === 'storm' ? 0.86 : weather === 'snow' ? 0.88 : 1.0;

  return {
    density: THREE.MathUtils.clamp(density * eraDensityScale * weatherDensityScale, 0.08, 1.0),
    flowSpeedFactor: THREE.MathUtils.clamp(flow * eraFlowScale * weatherFlowScale, 0.36, 1.45),
  };
}

/**
 * Builds a closed real-road loop polyline over Qazvin's OSM graph via A* routing,
 * offset slightly onto the right-hand driving lane.
 */
function buildSnappedArteryLoop(anchors: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < anchors.length; i++) {
    const [ax, az] = anchors[i];
    const [bx, bz] = anchors[(i + 1) % anchors.length];
    const route = findQazvinRoute(ax, az, bx, bz, '', '');
    const pts = route.points;
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      const last = raw[raw.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 4.0) {
        raw.push([p[0], p[1]]);
      }
    }
  }
  if (raw.length < 3) return raw;

  // Offset slightly to the right-hand lane (+1.3m along right normal (-tz, tx))
  const lanePts: Array<[number, number]> = [];
  const laneOffset = 1.3;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const cur = raw[i];
    const next = raw[(i + 1) % raw.length];
    const tx = next[0] - prev[0];
    const tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;
    lanePts.push([cur[0] + nx * laneOffset, cur[1] + nz * laneOffset]);
  }
  return lanePts;
}

const MODERN_ARTERY_ANCHORS: ReadonlyArray<Array<[number, number]>> = [
  // 0: Downtown Core: Sabzeh Meydan -> Taleghani -> Khayyam -> Shahrdari -> Ferdowsi
  [[20, -8], [97, 9.7], [169, 25.7], [162, -59], [83, -51], [30, -58]],
  // 1: Mir Emad -> Naderi -> Sabzeh Meydan -> Adl Square
  [[-16, -27], [-13.5, -98], [-6.9, -188], [15, -270], [61, -218], [22, -15]],
  // 2: Imam Khomeini -> Azadi Sq -> Mirza Kuchek Khan -> Asad Abadi -> Montazeri -> Sepah
  [[-21, -15.6], [-144, -37.4], [-283, -58.3], [-313, 90], [-156, 216], [-16, 88]],
  // 3: Khamenei Blvd -> Khorramshahr -> Tehran Qadim -> Sepah -> Taleghani
  [[97, 9.7], [272, 49.6], [246, 130], [209, 253], [1.5, 230.8], [-16, 88], [20, -8]],
  // 4: Shahid Beheshti -> Sardaran -> Dehkhoda -> Adl -> Khayyam North
  [[83, -51], [102, -195], [134, -427], [61, -488], [-22, -535], [-168, -400], [-6.9, -188]],
  // 5: Modarres -> Qods Square -> Hakim Abad -> Bu Ali Sina
  [[169, 25.7], [240, -2], [391, -139], [239, -403], [190, -294], [152, -104]],
  // 6: Daneshgah / Ghiyasabad -> Mirdamad -> Navvab North -> Mother Square -> Beheshti
  [[-146, -662], [61, -488], [151, -453], [199, -557], [106, -660], [-58, -760]],
  // 7: Khamenei Expressway -> Minoodar Square -> Jomhouri Eslami
  [[272, 49.6], [580, 118], [865, 177], [664, 443], [209, 253]],
  // 8: Western Ring: Bahonar -> Hassanpour Sq -> Palestine -> Asad Abadi
  [[-282, -61], [-246, -233], [-171, -399], [-231, -356], [-240, -425], [-291, -687], [-146, -662], [-162, -325], [-210, -160]],
  // 9: Northern Foothill Highway & Janbazan Corridor
  [[458, -943], [131, -816], [199, -557], [384, -848], [620, -900], [825, -613], [789, -747]],
];

const CLASSIC_ARTERY_ANCHORS: ReadonlyArray<Array<[number, number]>> = [
  // 0: 1996 Taleghani -> Khayyam -> Ferdowsi
  [[20, -8], [97, 9.7], [83, -51], [30, -58]],
  // 1: 1996 Naderi -> Mir Emad -> Adl -> Ferdowsi
  [[-16, -27], [-13.5, -98], [15, -270], [61, -218], [22, -15]],
  // 2: 1996 Imam Khomeini -> Pol-e Navvab -> Asad Abadi -> Sepah
  [[-21, -15.6], [-283, -58.3], [-313, 90], [-156, 216], [-16, 88]],
  // 3: 1996 Khorramshahr -> Tehran Qadim -> Taleghani
  [[20, -8], [169, 25.7], [272, 49.6], [209, 253], [1.5, 230.8], [-16, 88]],
  // 4: 1996 Sardaran -> Beheshti -> Bu Ali Sina
  [[83, -51], [152, -104], [190, -294], [134, -427], [61, -488], [-6.9, -188]],
];

const MODERN_POOL_COLORS = [
  '#f8fafc', // White sedan (very common in Qazvin)
  '#cbd5e1', // Silver
  '#1e293b', // Charcoal
  '#0f172a', // Obsidian black
  '#1d4ed8', // Deep blue
  '#eab308', // Yellow Qazvin urban taxi
  '#15803d', // Green Qazvin taxi
  '#991b1b', // Burgundy
  '#0284c7', // Aero EV blue
  '#475569', // Slate grey
];

const CLASSIC_POOL_COLORS = [
  '#f5f5f4', // Classic cream-white Paykan/sedan
  '#94a3b8', // Silver-grey
  '#b45309', // Taxi orange/ochre
  '#7c2d12', // Brick brown
  '#1e3a8a', // Navy
  '#3f6212', // Olive green
  '#7f1d1d', // Maroon
];

/**
 * Generates pooled ambient vehicle spawn definitions across all main Qazvin arteries.
 */
export function buildTrafficFleetSpecs(): TrafficSpawnSpec[] {
  const specs: TrafficSpawnSpec[] = [];

  const modernLoops = MODERN_ARTERY_ANCHORS.map((a) => buildSnappedArteryLoop(a)).filter((r) => r.length >= 4);
  const classicLoops = CLASSIC_ARTERY_ANCHORS.map((a) => buildSnappedArteryLoop(a)).filter((r) => r.length >= 4);

  const modernArches: VehicleArchetype[] = ['modern_sedan', 'modern_suv', 'ev_coupe', 'modern_sedan'];
  const classicArches: VehicleArchetype[] = ['sedan_90s', 'wagon_90s', 'pickup_90s', 'sedan_90s'];

  // 30 pooled modern 2026 vehicles across Qazvin's 10 main arterial loops
  const modernCount = 30;
  for (let i = 0; i < modernCount; i++) {
    const loop = modernLoops[i % modernLoops.length];
    const lapSlot = Math.floor(i / modernLoops.length);
    const totalPerLoop = Math.ceil(modernCount / modernLoops.length);
    const frac = (lapSlot + 0.15 + ((i * 0.37) % 0.6)) / Math.max(1, totalPerLoop);
    const startIdx = Math.floor(frac * loop.length) % loop.length;
    const nextIdx = (startIdx + 1) % loop.length;
    const [sx, sz] = loop[startIdx];
    const [nx, nz] = loop[nextIdx];
    const yaw = Math.atan2(nx - sx, nz - sz);

    // Threshold staggered smoothly across [0.06 .. 0.96] so night traffic keeps main arteries active
    // while rush hours progressively saturate all corridors
    const spawnThreshold = 0.06 + (i / Math.max(1, modernCount - 1)) * 0.90;

    specs.push({
      id: `veh_pres_amb_${i}`,
      era: 'present',
      archetype: modernArches[i % modernArches.length],
      color: MODERN_POOL_COLORS[i % MODERN_POOL_COLORS.length],
      spawnThreshold,
      driverPace: 0.88 + ((i * 19) % 11) * 0.025,
      route: loop,
      startRouteIdx: nextIdx,
      startX: sx,
      startZ: sz,
      startYaw: yaw,
    });
  }

  // 14 pooled 1996 classic vehicles across historic Qazvin arteries
  const classicCount = 14;
  for (let i = 0; i < classicCount; i++) {
    const loop = classicLoops[i % classicLoops.length];
    const lapSlot = Math.floor(i / classicLoops.length);
    const totalPerLoop = Math.ceil(classicCount / classicLoops.length);
    const frac = (lapSlot + 0.2) / Math.max(1, totalPerLoop);
    const startIdx = Math.floor(frac * loop.length) % loop.length;
    const nextIdx = (startIdx + 1) % loop.length;
    const [sx, sz] = loop[startIdx];
    const [nx, nz] = loop[nextIdx];
    const yaw = Math.atan2(nx - sx, nz - sz);

    const spawnThreshold = 0.08 + (i / Math.max(1, classicCount - 1)) * 0.86;

    specs.push({
      id: `veh_past_amb_${i}`,
      era: 'past',
      archetype: classicArches[i % classicArches.length],
      color: CLASSIC_POOL_COLORS[i % CLASSIC_POOL_COLORS.length],
      spawnThreshold,
      driverPace: 0.86 + ((i * 17) % 10) * 0.025,
      route: loop,
      startRouteIdx: nextIdx,
      startX: sx,
      startZ: sz,
      startYaw: yaw,
    });
  }

  return specs;
}

function getRoadClassBaseSpeed(x: number, z: number): number {
  const road = getNearestRoadInfo(x, z);
  if (!road) return 9.2;
  switch (road.kind) {
    case 'highway':
      return 19.5;
    case 'boulevard':
      return 12.6;
    case 'street':
      return 9.8;
    case 'tertiary':
      return 7.8;
    default:
      return 6.4;
  }
}

export class TrafficDensitySimulator {
  private spawnCheckTimer = 0;

  /**
   * Adjusts active vehicle spawn counts and arterial flow speeds in real time
   * based on `timeOfDay`, `era`, `weather`, car-following headway, and player proximity.
   */
  public update(
    dt: number,
    vehicles: ManagedTrafficVehicle[],
    activeVehicle: ManagedTrafficVehicle | null,
    playerPos: THREE.Vector3,
    era: Era,
    timeOfDay: number,
    weather: WeatherState,
    flags: TimelineFlags,
    physics: SpatialCollisionWorld,
    policeActive: boolean,
  ) {
    const profile = computeDiurnalTrafficProfile(timeOfDay, era, weather);

    // 1. Throttled Spawn / Despawn Hysteresis (~3Hz) so traffic builds & ebbs organically
    this.spawnCheckTimer += dt;
    const evaluateSpawns = this.spawnCheckTimer >= 0.32;
    if (evaluateSpawns) this.spawnCheckTimer = 0;

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];

      // Non-ambient or player-claimed vehicles stay visible whenever in matching era
      if (!v.isAmbient) {
        if (v !== activeVehicle) {
          v.mesh.visible = v.era === era;
        }
        continue;
      }

      if (v.era !== era) {
        v.mesh.visible = false;
        continue;
      }

      const threshold = v.spawnThreshold ?? 0.25;
      const shouldBeActive = threshold <= profile.density;
      const isCurrentlyActive = v.activeInTraffic !== false;

      if (evaluateSpawns) {
        const distToPlayer = Math.hypot(v.pos.x - playerPos.x, v.pos.z - playerPos.z);

        if (shouldBeActive && !isCurrentlyActive) {
          // Spawn onto route only when clear of player & other active vehicles
          let clear = distToPlayer >= 19;
          if (clear) {
            for (let j = 0; j < vehicles.length; j++) {
              if (i === j) continue;
              const other = vehicles[j];
              if (other.era !== era || other.activeInTraffic === false) continue;
              const d2 = (other.pos.x - v.pos.x) * (other.pos.x - v.pos.x) + (other.pos.z - v.pos.z) * (other.pos.z - v.pos.z);
              if (d2 < 11 * 11) {
                clear = false;
                break;
              }
            }
          }
          if (clear) {
            v.activeInTraffic = true;
            v.pos.y = physics.getWalkableHeight(v.pos.x, v.pos.z, era, flags) + 0.04;
            v.speed = 4.5;
          }
        } else if (!shouldBeActive && isCurrentlyActive) {
          // Despawn gracefully once outside the player's immediate street view
          if (distToPlayer >= 44) {
            v.activeInTraffic = false;
            v.speed = 0;
          }
        }
      }

      const activeNow = v.activeInTraffic !== false;
      v.mesh.visible = activeNow;
      if (!activeNow || v === activeVehicle) continue;

      if (v.isPolice && policeActive) {
        // Police Cruiser pursuit stays handled in main loop or here—skip ambient override
        continue;
      }

      if (!v.route || v.route.length === 0) continue;

      // 2. Refresh road-class free-flow speed cache (~2Hz per car)
      v.roadSpeedTimer = (v.roadSpeedTimer ?? 0) - dt;
      if ((v.roadSpeedTimer ?? 0) <= 0 || !v.cachedRoadBaseSpeed) {
        v.roadSpeedTimer = 0.45 + (i % 5) * 0.08;
        v.cachedRoadBaseSpeed = getRoadClassBaseSpeed(v.pos.x, v.pos.z);
      }

      const idx = v.routeIdx ?? 0;
      const [wx, wz] = v.route[idx];
      const dx = wx - v.pos.x;
      const dz = wz - v.pos.z;
      const d = Math.hypot(dx, dz);

      if (d < 3.4) {
        v.routeIdx = (idx + 1) % v.route.length;
      }

      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.yaw += THREE.MathUtils.clamp(diff, -2.15 * dt, 2.15 * dt);

      // Slow smoothly for sharp intersection turns
      const turnPenalty = Math.abs(diff) > 0.48 ? 0.58 : Math.abs(diff) > 0.24 ? 0.80 : 1.0;
      const baseSpeed = v.cachedRoadBaseSpeed * profile.flowSpeedFactor * (v.driverPace ?? 1.0) * turnPenalty;

      // 3. Real-time Car-Following Headway Check (prevents overlapping & creates rush-hour queues)
      let desiredSpeed = baseSpeed;
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      let minHeadway = 15.0;

      for (let j = 0; j < vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicles[j];
        if (other.era !== era || other.activeInTraffic === false) continue;

        const ox = other.pos.x - v.pos.x;
        const oz = other.pos.z - v.pos.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 16 * 16) continue;

        const along = ox * fwdX + oz * fwdZ;
        if (along <= 1.2 || along >= minHeadway) continue;
        const lateral = Math.abs(-ox * fwdZ + oz * fwdX);
        if (lateral < 2.65) {
          minHeadway = along;
          if (along < 6.2) {
            desiredSpeed = 0;
          } else {
            const gapFrac = (along - 6.2) / (15.0 - 6.2);
            const leadSpeed = Math.max(0, other.speed);
            desiredSpeed = Math.min(desiredSpeed, leadSpeed + gapFrac * baseSpeed * 0.65);
          }
        }
      }

      // Also yield smoothly if player is on foot directly in front of the bumper
      if (!activeVehicle) {
        const px = playerPos.x - v.pos.x;
        const pz = playerPos.z - v.pos.z;
        const alongP = px * fwdX + pz * fwdZ;
        if (alongP > 1.0 && alongP < 9.5) {
          const latP = Math.abs(-px * fwdZ + pz * fwdX);
          if (latP < 2.2) {
            desiredSpeed = alongP < 4.5 ? 0 : Math.min(desiredSpeed, 2.5);
          }
        }
      }

      const accelRate = desiredSpeed < v.speed ? 4.8 : 2.1;
      v.speed = THREE.MathUtils.lerp(v.speed, desiredSpeed, Math.min(1, dt * accelRate));

      if (Math.abs(v.speed) > 0.05) {
        v.pos.x += Math.sin(v.yaw) * v.speed * dt;
        v.pos.z += Math.cos(v.yaw) * v.speed * dt;
        const col = physics.resolveHorizontal(v.pos, 1.32, era, v.id);
        if (col.hit) v.speed *= 0.25;
        v.pos.y = physics.getWalkableHeight(v.pos.x, v.pos.z, era, flags) + 0.04;
        v.mesh.rotation.y = v.yaw;
        v.wheelSpin += (v.speed * dt) / Math.max(0.25, v.wheelRadius);
        const wGroups = v.mesh.userData.wheelSpinGroups as THREE.Group[] | undefined;
        if (wGroups) {
          for (let wi = 0; wi < wGroups.length; wi++) wGroups[wi].rotation.x = v.wheelSpin;
        }
      }
    }
  }
}
