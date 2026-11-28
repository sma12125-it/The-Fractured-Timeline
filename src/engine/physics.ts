import * as THREE from 'three';
import type { Era, TimelineFlags } from '../types/game';
import { getTerrainHeight, EXPLORE_BOUNDS, LANDMARKS } from './terrain';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  era: Era | 'both';
  active?: boolean;
}

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
}

export interface RampCollider {
  id: string;
  era: Era | 'both';
  x: number;
  z: number;
  yaw: number;
  halfWidth: number;
  length: number;
  height: number;
  baseY: number;
}

export interface DynamicVehicleCollider {
  id: string;
  era: Era;
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  active?: boolean;
}

export interface InteriorBounds {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
  furnitureColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
}

const GRID_CELL = 24;

export class SpatialCollisionWorld {
  private boxes: BoxCollider[] = [];
  private cylinders: CylinderCollider[] = [];
  private ramps: RampCollider[] = [];
  private dynamicVehicles: DynamicVehicleCollider[] = [];
  private activeInterior: InteriorBounds | null = null;
  private boxGrid = new Map<string, BoxCollider[]>();
  private cylGrid = new Map<string, CylinderCollider[]>();
  private visitedBoxes = new Set<BoxCollider>();
  private visitedCyls = new Set<CylinderCollider>();

  private gridKey(gx: number, gz: number): string {
    return `${gx},${gz}`;
  }

  public clear() {
    this.boxes = [];
    this.cylinders = [];
    this.ramps = [];
    this.dynamicVehicles = [];
    this.activeInterior = null;
    this.boxGrid.clear();
    this.cylGrid.clear();
  }

  public addBox(box: BoxCollider) {
    this.boxes.push(box);
    const minGx = Math.floor((box.minX - 2) / GRID_CELL);
    const maxGx = Math.floor((box.maxX + 2) / GRID_CELL);
    const minGz = Math.floor((box.minZ - 2) / GRID_CELL);
    const maxGz = Math.floor((box.maxZ + 2) / GRID_CELL);
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const k = this.gridKey(gx, gz);
        let list = this.boxGrid.get(k);
        if (!list) {
          list = [];
          this.boxGrid.set(k, list);
        }
        list.push(box);
      }
    }
  }

  public addCylinder(x: number, z: number, radius: number) {
    const cyl = { x, z, radius };
    this.cylinders.push(cyl);
    const pad = radius + 2;
    const minGx = Math.floor((x - pad) / GRID_CELL);
    const maxGx = Math.floor((x + pad) / GRID_CELL);
    const minGz = Math.floor((z - pad) / GRID_CELL);
    const maxGz = Math.floor((z + pad) / GRID_CELL);
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const k = this.gridKey(gx, gz);
        let list = this.cylGrid.get(k);
        if (!list) {
          list = [];
          this.cylGrid.set(k, list);
        }
        list.push(cyl);
      }
    }
  }

  public addRamp(ramp: RampCollider) {
    this.ramps.push(ramp);
  }

  public setDynamicVehicles(vehicles: DynamicVehicleCollider[]) {
    this.dynamicVehicles = vehicles;
  }

  public setActiveInterior(bounds: InteriorBounds | null) {
    this.activeInterior = bounds;
  }

  public setBoxActive(id: string, active: boolean) {
    const found = this.boxes.find((b) => b.id === id);
    if (found) found.active = active;
  }

  public getWalkableHeight(x: number, z: number, era: Era, flags: TimelineFlags): number {
    if (this.activeInterior) {
      return this.activeInterior.floorY;
    }

    let ground = getTerrainHeight(x, z, flags);

    // Pol-e Navvab Arnazak Bridge deck
    if (flags.BRIDGE_REPAIRED) {
      const bx = LANDMARKS.BRIDGE.x;
      const bz = LANDMARKS.BRIDGE.z;
      if (x >= bx - 15 && x <= bx + 15 && z >= bz - 4.6 && z <= bz + 4.6) {
        const baseH = getTerrainHeight(bx + 15, bz, flags);
        const dist = Math.abs(x - bx);
        const arch = Math.max(0, Math.cos((dist / 15) * (Math.PI / 2))) * 1.15;
        ground = Math.max(ground, baseH + 0.35 + arch);
      }
    }

    // Barajin Canyon Suspension Bridge walkable plank deck (x=250..338, z=-1172)
    {
      const bbx = LANDMARKS.BARAJIN_BRIDGE.x;
      const bbz = LANDMARKS.BARAJIN_BRIDGE.z;
      if (x >= bbx - 44 && x <= bbx + 44 && z >= bbz - 2.3 && z <= bbz + 2.3) {
        ground = Math.max(ground, 27.58);
      }
    }

    // Stunt & slope ramps across Qazvin boulevards
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (r.era !== 'both' && r.era !== era) continue;
      const dx = x - r.x;
      const dz = z - r.z;
      const cosY = Math.cos(r.yaw);
      const sinY = Math.sin(r.yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;
      if (Math.abs(localX) <= r.halfWidth && Math.abs(localZ) <= r.length * 0.5) {
        const t = THREE.MathUtils.clamp((localZ + r.length * 0.5) / r.length, 0, 1);
        const rampY = r.baseY + t * r.height;
        if (rampY > ground) ground = rampY;
      }
    }

    return ground;
  }

  public resolveHorizontal(
    pos: THREE.Vector3,
    radius: number,
    era: Era,
    ignoreVehicleId?: string,
  ): { hit: boolean; hitBuilding: boolean; hitVehicleId?: string; hitSideSpeedScale: number } {
    let hitBuilding = false;
    let hitVehicleId: string | undefined;

    if (this.activeInterior) {
      const b = this.activeInterior;
      if (pos.x < b.minX + radius) { pos.x = b.minX + radius; hitBuilding = true; }
      if (pos.x > b.maxX - radius) { pos.x = b.maxX - radius; hitBuilding = true; }
      if (pos.z < b.minZ + radius) { pos.z = b.minZ + radius; hitBuilding = true; }
      if (pos.z > b.maxZ - radius) { pos.z = b.maxZ - radius; hitBuilding = true; }

      for (let i = 0; i < b.furnitureColliders.length; i++) {
        const f = b.furnitureColliders[i];
        const closestX = Math.max(f.minX, Math.min(pos.x, f.maxX));
        const closestZ = Math.max(f.minZ, Math.min(pos.z, f.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          hitBuilding = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            pos.z = f.maxZ + radius;
          }
        }
      }
      return { hit: hitBuilding, hitBuilding, hitSideSpeedScale: hitBuilding ? 0.45 : 1 };
    }

    // 1. O(1) Spatial Hash Static Buildings / Landmarks / Cliff Walls
    const minGx = Math.floor((pos.x - radius - 2) / GRID_CELL);
    const maxGx = Math.floor((pos.x + radius + 2) / GRID_CELL);
    const minGz = Math.floor((pos.z - radius - 2) / GRID_CELL);
    const maxGz = Math.floor((pos.z + radius + 2) / GRID_CELL);
    this.visitedBoxes.clear();
    this.visitedCyls.clear();

    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const bList = this.boxGrid.get(this.gridKey(gx, gz));
        if (bList) {
          for (let i = 0; i < bList.length; i++) {
            const b = bList[i];
            if (this.visitedBoxes.has(b)) continue;
            this.visitedBoxes.add(b);
            if (b.active === false) continue;
            if (b.era !== 'both' && b.era !== era) continue;
            if (pos.y > b.maxY - 0.15) continue;

            const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
            const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
            const dx = pos.x - closestX;
            const dz = pos.z - closestZ;
            const distSq = dx * dx + dz * dz;

            if (distSq < radius * radius) {
              hitBuilding = true;
              const dist = Math.sqrt(distSq);
              if (dist > 0.0001) {
                const push = radius - dist;
                pos.x += (dx / dist) * push;
                pos.z += (dz / dist) * push;
              } else {
                const dL = Math.abs(pos.x - b.minX);
                const dR = Math.abs(b.maxX - pos.x);
                const dT = Math.abs(pos.z - b.minZ);
                const dB = Math.abs(b.maxZ - pos.z);
                const minD = Math.min(dL, dR, dT, dB);
                if (minD === dL) pos.x = b.minX - radius;
                else if (minD === dR) pos.x = b.maxX + radius;
                else if (minD === dT) pos.z = b.minZ - radius;
                else pos.z = b.maxZ + radius;
              }
            }
          }
        }

        const cList = this.cylGrid.get(this.gridKey(gx, gz));
        if (cList) {
          for (let i = 0; i < cList.length; i++) {
            const c = cList[i];
            if (this.visitedCyls.has(c)) continue;
            this.visitedCyls.add(c);
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            const minD = c.radius + radius;
            const distSq = dx * dx + dz * dz;
            if (distSq < minD * minD) {
              hitBuilding = true;
              const dist = Math.sqrt(distSq) || 0.001;
              const push = minD - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            }
          }
        }
      }
    }

    // 2. Dynamic Solid Oriented Bounding Box (OBB) Vehicles (No ghosting!)
    for (let i = 0; i < this.dynamicVehicles.length; i++) {
      const v = this.dynamicVehicles[i];
      if (v.active === false || v.era !== era || v.id === ignoreVehicleId) continue;
      const dx = pos.x - v.x;
      const dz = pos.z - v.z;
      if (dx * dx + dz * dz > 25) continue;

      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;

      const closestX = THREE.MathUtils.clamp(localX, -v.halfW, v.halfW);
      const closestZ = THREE.MathUtils.clamp(localZ, -v.halfL, v.halfL);
      const sepX = localX - closestX;
      const sepZ = localZ - closestZ;
      const distSq = sepX * sepX + sepZ * sepZ;

      if (distSq < radius * radius) {
        hitVehicleId = v.id;
        let pushLocalX = 0;
        let pushLocalZ = 0;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pushLocalX = (sepX / dist) * push;
          pushLocalZ = (sepZ / dist) * push;
        } else {
          const dW = v.halfW - Math.abs(localX);
          const dL = v.halfL - Math.abs(localZ);
          if (dW < dL) pushLocalX = Math.sign(localX || 1) * (dW + radius);
          else pushLocalZ = Math.sign(localZ || 1) * (dL + radius);
        }
        pos.x += pushLocalX * cosY + pushLocalZ * sinY;
        pos.z += -pushLocalX * sinY + pushLocalZ * cosY;
      }
    }

    // 3. Outer Qazvin City & Barajin Park Boundary Clamp
    const padEdge = 16;
    if (pos.x < EXPLORE_BOUNDS.minX + padEdge) { pos.x = EXPLORE_BOUNDS.minX + padEdge; hitBuilding = true; }
    if (pos.x > EXPLORE_BOUNDS.maxX - padEdge) { pos.x = EXPLORE_BOUNDS.maxX - padEdge; hitBuilding = true; }
    if (pos.z < EXPLORE_BOUNDS.minZ + padEdge) { pos.z = EXPLORE_BOUNDS.minZ + padEdge; hitBuilding = true; }
    if (pos.z > EXPLORE_BOUNDS.maxZ - padEdge) { pos.z = EXPLORE_BOUNDS.maxZ - padEdge; hitBuilding = true; }

    return {
      hit: hitBuilding || Boolean(hitVehicleId),
      hitBuilding,
      hitVehicleId,
      hitSideSpeedScale: hitBuilding || hitVehicleId ? 0.45 : 1,
    };
  }

  public clampCameraPosition(
    lookTarget: THREE.Vector3,
    desiredCam: THREE.Vector3,
    era: Era,
    flags: TimelineFlags,
  ): THREE.Vector3 {
    const safe = desiredCam.clone();

    if (this.activeInterior) {
      const b = this.activeInterior;
      safe.x = THREE.MathUtils.clamp(safe.x, b.minX + 0.35, b.maxX - 0.35);
      safe.z = THREE.MathUtils.clamp(safe.z, b.minZ + 0.35, b.maxZ - 0.35);
      safe.y = THREE.MathUtils.clamp(safe.y, b.floorY + 0.55, b.ceilingY - 0.35);
      return safe;
    }

    const groundAtCam = getTerrainHeight(safe.x, safe.z, flags);
    if (safe.y < groundAtCam + 0.65) {
      safe.y = groundAtCam + 0.65;
    }

    const dir = safe.clone().sub(lookTarget);
    const totalDist = dir.length();
    if (totalDist < 0.5) return safe;
    dir.normalize();

    const minGx = Math.floor(Math.min(lookTarget.x, safe.x) / GRID_CELL) - 1;
    const maxGx = Math.floor(Math.max(lookTarget.x, safe.x) / GRID_CELL) + 1;
    const minGz = Math.floor(Math.min(lookTarget.z, safe.z) / GRID_CELL) - 1;
    const maxGz = Math.floor(Math.max(lookTarget.z, safe.z) / GRID_CELL) + 1;
    this.visitedBoxes.clear();

    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const bList = this.boxGrid.get(this.gridKey(gx, gz));
        if (!bList) continue;
        for (let i = 0; i < bList.length; i++) {
          const b = bList[i];
          if (this.visitedBoxes.has(b)) continue;
          this.visitedBoxes.add(b);
          if (b.active === false) continue;
          if (b.era !== 'both' && b.era !== era) continue;
          if (safe.y > b.maxY + 0.2) continue;

          if (
            safe.x > b.minX - 0.35 &&
            safe.x < b.maxX + 0.35 &&
            safe.z > b.minZ - 0.35 &&
            safe.z < b.maxZ + 0.35
          ) {
            for (let t = totalDist - 0.4; t >= 1.4; t -= 0.45) {
              const testX = lookTarget.x + dir.x * t;
              const testZ = lookTarget.z + dir.z * t;
              const inside =
                testX > b.minX - 0.35 &&
                testX < b.maxX + 0.35 &&
                testZ > b.minZ - 0.35 &&
                testZ < b.maxZ + 0.35;
              if (!inside) {
                safe.x = testX;
                safe.z = testZ;
                safe.y = Math.max(lookTarget.y + dir.y * t, groundAtCam + 0.7);
                break;
              }
            }
          }
        }
      }
    }

    return safe;
  }
}
