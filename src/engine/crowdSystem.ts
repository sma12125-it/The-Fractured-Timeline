import * as THREE from 'three';
import type { Era, TimelineFlags } from '../types/game';
import { createProceduralCharacter, type ProceduralCharacterRig } from './character';
import type { SpatialCollisionWorld } from './physics';

export type PedestrianRole = 'citizen' | 'brawler' | 'syndicate';
export type PedestrianAiState = 'walk' | 'flee' | 'fight' | 'hit' | 'knockdown';

export interface CrowdPedestrian {
  id: string;
  era: Era;
  role: PedestrianRole;
  name: string;
  nameFa: string;
  rig: ProceduralCharacterRig;
  pos: THREE.Vector3;
  yaw: number;
  velX: number;
  velZ: number;
  hp: number;
  state: PedestrianAiState;
  stateTimer: number;
  attackCooldown: number;
  waypoints: Array<[number, number]>;
  waypointIdx: number;
}

interface PedSpawnDef {
  id: string;
  era: Era;
  role: PedestrianRole;
  name: string;
  nameFa: string;
  coat: string;
  pants: string;
  hair: string;
  accent: string;
  skin: string;
  waypoints: Array<[number, number]>;
}

const PEDESTRIAN_DEFS: PedSpawnDef[] = [
  // 2026 PRESENT QAZVIN CITY CROWD (Sabzeh Meydan, Taleghani, Imam Khomeini, Khayyam, Ferdowsi, Sepah, Mir Emad, Daneshgah)
  {
    id: 'ped_p_1',
    era: 'present',
    role: 'citizen',
    name: 'Niloofar Rahimi',
    nameFa: 'نیلوفر رحیمی',
    coat: '#be185d',
    pants: '#1e293b',
    hair: '#291c15',
    accent: '#f472b6',
    skin: '#d9a78b',
    waypoints: [[-12, 4], [12, 4], [12, 20], [-12, 20]],
  },
  {
    id: 'ped_p_2',
    era: 'present',
    role: 'citizen',
    name: 'Reza Qazvini',
    nameFa: 'رضا قزوینی',
    coat: '#0f766e',
    pants: '#1e293b',
    hair: '#171717',
    accent: '#2dd4bf',
    skin: '#cfa187',
    waypoints: [[20, -6], [66, 2], [66, 10], [20, 4]],
  },
  {
    id: 'ped_p_3',
    era: 'present',
    role: 'brawler',
    name: 'Bahram Tehrani',
    nameFa: 'بهرام تهرانی',
    coat: '#7f1d1d',
    pants: '#18181b',
    hair: '#1c1917',
    accent: '#f97316',
    skin: '#c48f71',
    waypoints: [[-65, -24], [-22, -16], [-22, -26], [-65, -34]],
  },
  {
    id: 'ped_p_4',
    era: 'present',
    role: 'citizen',
    name: 'Maryam Bahrami',
    nameFa: 'مریم بهرامی',
    coat: '#e2e8f0',
    pants: '#334155',
    hair: '#5c3c24',
    accent: '#38bdf8',
    skin: '#efc7b1',
    waypoints: [[82, -52], [90, -118], [96, -118], [88, -52]],
  },
  {
    id: 'ped_p_5',
    era: 'present',
    role: 'syndicate',
    name: 'Syndicate Enforcer',
    nameFa: 'مامور سندیکای کرونوس',
    coat: '#111827',
    pants: '#090d16',
    hair: '#0f172a',
    accent: '#ef4444',
    skin: '#cfa187',
    waypoints: [[64, -56], [84, -56], [84, -76], [64, -76]],
  },
  {
    id: 'ped_p_6',
    era: 'present',
    role: 'syndicate',
    name: 'Syndicate Guard',
    nameFa: 'نگهبان سندیکای کرونوس',
    coat: '#1e293b',
    pants: '#0f172a',
    hair: '#27272a',
    accent: '#ef4444',
    skin: '#d8ad93',
    waypoints: [[74, -138], [92, -138], [92, -158], [74, -158]],
  },
  {
    id: 'ped_p_7',
    era: 'present',
    role: 'citizen',
    name: 'Sohrab Farhadi',
    nameFa: 'سهراب فرهادی',
    coat: '#b45309',
    pants: '#27272a',
    hair: '#1c1917',
    accent: '#fbbf24',
    skin: '#cfa187',
    waypoints: [[-24, 65], [-28, 120], [-20, 120], [-18, 65]],
  },
  {
    id: 'ped_p_8',
    era: 'present',
    role: 'citizen',
    name: 'Narges Kazemi',
    nameFa: 'نرگس کاظمی',
    coat: '#4338ca',
    pants: '#1e1b4b',
    hair: '#171717',
    accent: '#a855f7',
    skin: '#e5be9e',
    waypoints: [[22, -20], [34, -85], [40, -85], [28, -20]],
  },
  {
    id: 'ped_p_9',
    era: 'present',
    role: 'brawler',
    name: 'Keyvan Zandi',
    nameFa: 'کیوان زندی',
    coat: '#3f3f46',
    pants: '#18181b',
    hair: '#451a03',
    accent: '#f59e0b',
    skin: '#d9a78b',
    waypoints: [[-105, -24], [-72, -18], [-72, -28], [-105, -34]],
  },
  {
    id: 'ped_p_10',
    era: 'present',
    role: 'citizen',
    name: 'Shirin Parsa',
    nameFa: 'شیرین پارسا',
    coat: '#047857',
    pants: '#1f2937',
    hair: '#18181b',
    accent: '#34d399',
    skin: '#d29e80',
    waypoints: [[175, -80], [205, -80], [205, -105], [175, -105]],
  },
  {
    id: 'ped_p_11',
    era: 'present',
    role: 'citizen',
    name: 'Amirhossein Nikoo',
    nameFa: 'امیرحسین نیکو',
    coat: '#334155',
    pants: '#0f172a',
    hair: '#291c15',
    accent: '#38bdf8',
    skin: '#e7b9a0',
    waypoints: [[4, -260], [26, -260], [26, -282], [4, -282]],
  },
  {
    id: 'ped_p_12',
    era: 'present',
    role: 'syndicate',
    name: 'Barajin Security',
    nameFa: 'نگهبان رصدخانه باراجین',
    coat: '#0f172a',
    pants: '#020617',
    hair: '#1e293b',
    accent: '#f43f5e',
    skin: '#cfa187',
    waypoints: [[230, -995], [250, -995], [250, -1018], [230, -1018]],
  },
  {
    id: 'ped_p_13',
    era: 'present',
    role: 'citizen',
    name: 'Parisa Ahmadi',
    nameFa: 'پریسا احمدی',
    coat: '#a21caf',
    pants: '#1f2937',
    hair: '#451a03',
    accent: '#e879f9',
    skin: '#e7b9a0',
    waypoints: [[154, -692], [178, -692], [178, -714], [154, -714]],
  },
  {
    id: 'ped_p_14',
    era: 'present',
    role: 'brawler',
    name: 'Darius Shafiei',
    nameFa: 'داریوش شفیعی',
    coat: '#7c2d12',
    pants: '#1c1917',
    hair: '#09090b',
    accent: '#fb923c',
    skin: '#c48f71',
    waypoints: [[196, 240], [224, 240], [224, 266], [196, 266]],
  },
  {
    id: 'ped_p_15',
    era: 'present',
    role: 'citizen',
    name: 'Kaveh Rostami',
    nameFa: 'کاوه رستمی',
    coat: '#0369a1',
    pants: '#1e293b',
    hair: '#171717',
    accent: '#7dd3fc',
    skin: '#dfb197',
    waypoints: [[-20, 295], [25, 295], [25, 322], [-20, 322]],
  },
  {
    id: 'ped_p_16',
    era: 'present',
    role: 'citizen',
    name: 'Mitra Golshan',
    nameFa: 'میترا گلشن',
    coat: '#be123c',
    pants: '#27272a',
    hair: '#451a03',
    accent: '#fda4af',
    skin: '#efc7b1',
    waypoints: [[845, 160], [885, 160], [885, 195], [845, 195]],
  },

  // 1996 PAST QAZVIN CITY CROWD (Sabzeh Meydan, Sa'd al-Saltaneh, Sepah, Bazaar, Sardar, Mir Emad)
  {
    id: 'ped_a_1',
    era: 'past',
    role: 'citizen',
    name: 'Khatoon Khanom',
    nameFa: 'خاتون‌خانم',
    coat: '#9f1239',
    pants: '#3f3f46',
    hair: '#78350f',
    accent: '#fda4af',
    skin: '#ecc2a9',
    waypoints: [[-10, 4], [10, 4], [10, 18], [-10, 18]],
  },
  {
    id: 'ped_a_2',
    era: 'past',
    role: 'citizen',
    name: 'Ostad Hossein Mesgar',
    nameFa: 'استاد حسین مسگر',
    coat: '#1e3a8a',
    pants: '#1e293b',
    hair: '#cbd5e1',
    accent: '#f59e0b',
    skin: '#dfb197',
    waypoints: [[-64, 88], [-44, 88], [-44, 108], [-64, 108]],
  },
  {
    id: 'ped_a_3',
    era: 'past',
    role: 'brawler',
    name: 'Kamran Soltani',
    nameFa: 'کامران سلطانی',
    coat: '#78350f',
    pants: '#27272a',
    hair: '#292524',
    accent: '#fbbf24',
    skin: '#d9a78b',
    waypoints: [[-82, -32], [-58, -32], [-58, -50], [-82, -50]],
  },
  {
    id: 'ped_a_4',
    era: 'past',
    role: 'citizen',
    name: 'Mahboubeh Ghasemi',
    nameFa: 'محبوبه قاسمی',
    coat: '#065f46',
    pants: '#334155',
    hair: '#451a03',
    accent: '#6ee7b7',
    skin: '#e8bea6',
    waypoints: [[22, -10], [60, -2], [60, 8], [22, 0]],
  },
  {
    id: 'ped_a_5',
    era: 'past',
    role: 'citizen',
    name: 'Agha Mahmood',
    nameFa: 'آقا محمود بازارچی',
    coat: '#57534e',
    pants: '#292524',
    hair: '#44403c',
    accent: '#fbbf24',
    skin: '#cfa187',
    waypoints: [[-30, 68], [-22, 118], [-16, 118], [-24, 68]],
  },
  {
    id: 'ped_a_6',
    era: 'past',
    role: 'syndicate',
    name: '1996 Daneshgah Guard',
    nameFa: 'نگهبان ایستگاه دانشگاه ۱۹۹۶',
    coat: '#1e293b',
    pants: '#0f172a',
    hair: '#1c1917',
    accent: '#38bdf8',
    skin: '#d9a78b',
    waypoints: [[154, -692], [174, -692], [174, -712], [154, -712]],
  },
  {
    id: 'ped_a_7',
    era: 'past',
    role: 'citizen',
    name: 'Fereshteh Rad',
    nameFa: 'فرشته راد',
    coat: '#b45309',
    pants: '#27272a',
    hair: '#171717',
    accent: '#fde047',
    skin: '#c48f71',
    waypoints: [[2, 300], [26, 300], [26, 322], [2, 322]],
  },
  {
    id: 'ped_a_8',
    era: 'past',
    role: 'brawler',
    name: 'Naser Moradi',
    nameFa: 'ناصر مرادی',
    coat: '#450a0a',
    pants: '#18181b',
    hair: '#09090b',
    accent: '#ef4444',
    skin: '#d8ad93',
    waypoints: [[-238, -46], [-216, -46], [-216, -62], [-238, -62]],
  },
  {
    id: 'ped_a_9',
    era: 'past',
    role: 'citizen',
    name: 'Mirza Ahmad',
    nameFa: 'میرزا احمد',
    coat: '#365314',
    pants: '#3f3f46',
    hair: '#94a3b8',
    accent: '#eab308',
    skin: '#e5bc9e',
    waypoints: [[-66, -86], [-48, -86], [-48, -102], [-66, -102]],
  },
  {
    id: 'ped_a_10',
    era: 'past',
    role: 'citizen',
    name: 'Soraya Karimi',
    nameFa: 'ثریا کریمی',
    coat: '#6b21a8',
    pants: '#1e293b',
    hair: '#713f12',
    accent: '#c084fc',
    skin: '#efc7b1',
    waypoints: [[4, -262], [26, -262], [26, -280], [4, -280]],
  },
];

export class CrowdSystem {
  public readonly pedestrians: CrowdPedestrian[] = [];

  constructor(scene: THREE.Scene, physics: SpatialCollisionWorld, flags: TimelineFlags) {
    for (const def of PEDESTRIAN_DEFS) {
      const rig = createProceduralCharacter({
        coatColor: def.coat,
        pantsColor: def.pants,
        hairColor: def.hair,
        accentColor: def.accent,
        skinColor: def.skin,
      });
      const [sx, sz] = def.waypoints[0];
      const sy = physics.getWalkableHeight(sx, sz, def.era, flags);
      rig.root.position.set(sx, sy, sz);
      scene.add(rig.root);

      this.pedestrians.push({
        id: def.id,
        era: def.era,
        role: def.role,
        name: def.name,
        nameFa: def.nameFa,
        rig,
        pos: new THREE.Vector3(sx, sy, sz),
        yaw: 0,
        velX: 0,
        velZ: 0,
        hp: 100,
        state: 'walk',
        stateTimer: 0,
        attackCooldown: 0,
        waypoints: def.waypoints,
        waypointIdx: 1 % def.waypoints.length,
      });
    }
  }

  public scatterOnHorn(x: number, z: number, era: Era) {
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.era !== era || p.state === 'knockdown') continue;
      const dx = p.pos.x - x;
      const dz = p.pos.z - z;
      const d = Math.hypot(dx, dz);
      if (d < 16 && d > 0.05) {
        p.state = 'flee';
        p.stateTimer = 4.2;
        p.velX = (dx / d) * 3.8;
        p.velZ = (dz / d) * 3.8;
      }
    }
  }

  public findNearestTarget(x: number, z: number, era: Era, maxDist = 2.6): CrowdPedestrian | null {
    let best: CrowdPedestrian | null = null;
    let bestD = maxDist;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.era !== era || p.state === 'knockdown') continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  public damagePedestrian(
    ped: CrowdPedestrian,
    damage: number,
    pushDirX: number,
    pushDirZ: number,
    pushForce: number,
  ): { knockedDown: boolean; startedFight: boolean } {
    ped.hp = Math.max(0, ped.hp - damage);
    ped.velX = pushDirX * pushForce;
    ped.velZ = pushDirZ * pushForce;

    if (ped.hp <= 0) {
      ped.state = 'knockdown';
      ped.stateTimer = 11.0; // Recovers after 11 seconds
      return { knockedDown: true, startedFight: false };
    }

    if (ped.role === 'brawler' || ped.role === 'syndicate') {
      ped.state = 'hit';
      ped.stateTimer = 0.42;
      return { knockedDown: false, startedFight: true };
    }

    ped.state = 'flee';
    ped.stateTimer = 7.0;
    return { knockedDown: false, startedFight: false };
  }

  public update(
    dt: number,
    elapsed: number,
    era: Era,
    playerPos: THREE.Vector3,
    inVehicle: boolean,
    isIndoors: boolean,
    physics: SpatialCollisionWorld,
    flags: TimelineFlags,
    onPedestrianAttackPlayer: (ped: CrowdPedestrian, damage: number) => void,
  ) {
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const visible = !isIndoors && p.era === era;
      p.rig.root.visible = visible;
      if (!visible) continue;

      if (p.attackCooldown > 0) p.attackCooldown -= dt;

      // Apply knockback / impulse velocity decay
      if (Math.abs(p.velX) > 0.05 || Math.abs(p.velZ) > 0.05) {
        p.pos.x += p.velX * dt;
        p.pos.z += p.velZ * dt;
        const damp = Math.exp(-6.5 * dt);
        p.velX *= damp;
        p.velZ *= damp;
      }

      const distToPlayer = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);

      if (p.state === 'knockdown') {
        p.stateTimer -= dt;
        p.rig.updateAnimation(dt, 'knockdown', 0, elapsed, true);
        if (p.stateTimer <= 0) {
          p.hp = 100;
          p.state = 'walk';
        }
        p.pos.y = physics.getWalkableHeight(p.pos.x, p.pos.z, era, flags);
        p.rig.root.position.copy(p.pos);
        continue;
      }

      if (p.state === 'hit') {
        p.stateTimer -= dt;
        p.rig.updateAnimation(dt, 'hit', 0, elapsed, true);
        if (p.stateTimer <= 0) {
          p.state = p.role === 'citizen' ? 'flee' : 'fight';
          p.stateTimer = 14.0;
        }
      } else if (p.state === 'fight') {
        p.stateTimer -= dt;
        if (p.stateTimer <= 0 || distToPlayer > 26 || inVehicle) {
          p.state = 'walk';
        } else {
          const dx = playerPos.x - p.pos.x;
          const dz = playerPos.z - p.pos.z;
          const targetYaw = Math.atan2(dx, dz);
          p.yaw = targetYaw;
          if (distToPlayer > 1.35) {
            const chaseSpeed = 4.35;
            p.pos.x += (dx / distToPlayer) * chaseSpeed * dt;
            p.pos.z += (dz / distToPlayer) * chaseSpeed * dt;
            p.rig.updateAnimation(dt, 'run', 1.15, elapsed + i, true);
          } else if (p.attackCooldown <= 0) {
            p.attackCooldown = 1.05;
            p.rig.updateAnimation(dt, 'punch', 0, elapsed, true);
            onPedestrianAttackPlayer(p, p.role === 'syndicate' ? 12 : 8);
          } else {
            p.rig.updateAnimation(dt, p.attackCooldown > 0.72 ? 'punch' : 'idle', 0, elapsed + i, true);
          }
        }
      } else if (p.state === 'flee') {
        p.stateTimer -= dt;
        const dx = p.pos.x - playerPos.x;
        const dz = p.pos.z - playerPos.z;
        const len = Math.hypot(dx, dz) || 1;
        p.pos.x += (dx / len) * 4.6 * dt;
        p.pos.z += (dz / len) * 4.6 * dt;
        p.yaw = Math.atan2(dx, dz);
        p.rig.updateAnimation(dt, 'run', 1.25, elapsed + i, true);
        if (p.stateTimer <= 0 || len > 26) {
          p.state = 'walk';
        }
      } else {
        // Normal city sidewalk patrol
        const [wx, wz] = p.waypoints[p.waypointIdx];
        const dx = wx - p.pos.x;
        const dz = wz - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.85) {
          p.waypointIdx = (p.waypointIdx + 1) % p.waypoints.length;
        } else {
          const walkSpeed = 1.65;
          p.pos.x += (dx / d) * walkSpeed * dt;
          p.pos.z += (dz / d) * walkSpeed * dt;
          p.yaw = Math.atan2(dx, dz);
        }
        p.rig.updateAnimation(dt, 'walk', 0.62, elapsed + i * 0.7, true);
      }

      physics.resolveHorizontal(p.pos, 0.38, era);
      p.pos.y = physics.getWalkableHeight(p.pos.x, p.pos.z, era, flags);
      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.y = p.yaw;
    }
  }

  public dispose(scene: THREE.Scene) {
    for (const p of this.pedestrians) {
      scene.remove(p.rig.root);
      p.rig.dispose();
    }
  }
}
