import * as THREE from 'three';
import { createProceduralCharacter, type ProceduralCharacterRig } from './character';
import type { GameMaterialLibrary } from './materials';
import type { InteriorBounds } from './physics';
import { getTerrainHeight } from './terrain';
import type { BuildingInteriorId, InteractableDef, Language, NpcDialogueNode } from '../types/game';

export interface InteriorNpcInstance {
  id: string;
  interiorId: BuildingInteriorId;
  name: string;
  nameFa: string;
  role: string;
  roleFa: string;
  behavior: 'work' | 'relax' | 'patrol' | 'dj' | 'dance_social';
  homePos: THREE.Vector3;
  currentPos: THREE.Vector3;
  yaw: number;
  rig: ProceduralCharacterRig;
  phase: number;
  patrolRadius: number;
  socialAngleOffset?: number;
}

export interface BuildingInteriorDef {
  id: BuildingInteriorId;
  name: string;
  nameFa: string;
  exteriorDoor: { x: number; z: number; rotY: number };
  spawnInside: { x: number; y: number; z: number; yaw: number };
  exitDoor: { x: number; z: number };
  bounds: InteriorBounds;
  floorMaterialSurface: 'wood' | 'stone';
}

export interface InteriorsRuntime {
  group: THREE.Group;
  definitions: Record<BuildingInteriorId, BuildingInteriorDef>;
  interactables: InteractableDef[];
  npcs: InteriorNpcInstance[];
  updateDynamic: (dt: number, elapsed: number, activeInteriorId: BuildingInteriorId | null, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

const FLOOR_Y = 120;
const POCKET_Z = -310;

export const BUILDING_INTERIOR_DEFS: Record<BuildingInteriorId, BuildingInteriorDef> = {
  house: {
    id: 'house',
    name: 'Qajar Courtyard Residence',
    nameFa: 'خانه تاریخی قاجار (طالقانی)',
    exteriorDoor: { x: 36.0, z: -10.5, rotY: 0 },
    spawnInside: { x: -140, y: FLOOR_Y, z: POCKET_Z + 3.4, yaw: Math.PI },
    exitDoor: { x: -140, z: POCKET_Z + 4.4 },
    bounds: {
      id: 'house',
      minX: -146,
      maxX: -134,
      minZ: POCKET_Z - 5,
      maxZ: POCKET_Z + 5,
      floorY: FLOOR_Y,
      ceilingY: FLOOR_Y + 4.2,
      furnitureColliders: [
        { minX: -144.8, maxX: -141.2, minZ: POCKET_Z - 2.6, maxZ: POCKET_Z - 0.8 }, // Sofa
        { minX: -138.8, maxX: -135.2, minZ: POCKET_Z - 4.6, maxZ: POCKET_Z - 2.8 }, // Kitchen counter
        { minX: -139.0, maxX: -136.2, minZ: POCKET_Z + 0.5, maxZ: POCKET_Z + 2.5 }, // Dining table
        { minX: -145.4, maxX: -143.2, minZ: POCKET_Z + 1.8, maxZ: POCKET_Z + 4.4 }, // Bookshelf
      ],
    },
    floorMaterialSurface: 'wood',
  },
  cafe: {
    id: 'cafe',
    name: "Sa'd al-Saltaneh Bakery & Café",
    nameFa: 'کافه و شیرینی‌سرای سعدالسلطنه',
    exteriorDoor: { x: -73.0, z: -38.5, rotY: 0 },
    spawnInside: { x: -70, y: FLOOR_Y, z: POCKET_Z + 4.4, yaw: Math.PI },
    exitDoor: { x: -70, z: POCKET_Z + 5.4 },
    bounds: {
      id: 'cafe',
      minX: -77,
      maxX: -63,
      minZ: POCKET_Z - 6,
      maxZ: POCKET_Z + 6,
      floorY: FLOOR_Y,
      ceilingY: FLOOR_Y + 4.4,
      furnitureColliders: [
        { minX: -75.2, maxX: -66.5, minZ: POCKET_Z - 5.2, maxZ: POCKET_Z - 2.6 }, // Espresso bar
        { minX: -74.6, maxX: -72.8, minZ: POCKET_Z - 0.2, maxZ: POCKET_Z + 1.6 }, // Table 1
        { minX: -67.8, maxX: -66.0, minZ: POCKET_Z - 0.2, maxZ: POCKET_Z + 1.6 }, // Table 2
        { minX: -67.8, maxX: -66.0, minZ: POCKET_Z + 2.8, maxZ: POCKET_Z + 4.6 }, // Table 3
      ],
    },
    floorMaterialSurface: 'stone',
  },
  bank: {
    id: 'bank',
    name: 'Taleghani National Bank',
    nameFa: 'بانک ملی شعبه طالقانی',
    exteriorDoor: { x: 72.0, z: -9.5, rotY: 0 },
    spawnInside: { x: 0, y: FLOOR_Y, z: POCKET_Z + 5.2, yaw: Math.PI },
    exitDoor: { x: 0, z: POCKET_Z + 6.4 },
    bounds: {
      id: 'bank',
      minX: -8,
      maxX: 8,
      minZ: POCKET_Z - 7,
      maxZ: POCKET_Z + 7,
      floorY: FLOOR_Y,
      ceilingY: FLOOR_Y + 5.2,
      furnitureColliders: [
        { minX: -6.5, maxX: 6.5, minZ: POCKET_Z - 4.6, maxZ: POCKET_Z - 2.2 }, // Teller counter
        { minX: -6.8, maxX: -4.8, minZ: POCKET_Z + 1.0, maxZ: POCKET_Z + 4.2 }, // Waiting bench L
        { minX: 4.8, maxX: 6.8, minZ: POCKET_Z + 1.0, maxZ: POCKET_Z + 4.2 }, // Waiting bench R
      ],
    },
    floorMaterialSurface: 'stone',
  },
  office: {
    id: 'office',
    name: 'Khayyam Engineering Offices',
    nameFa: 'ساختمان اداری و مهندسی خیام',
    exteriorDoor: { x: 68.0, z: -62.5, rotY: 0 },
    spawnInside: { x: 70, y: FLOOR_Y, z: POCKET_Z + 5.2, yaw: Math.PI },
    exitDoor: { x: 70, z: POCKET_Z + 6.4 },
    bounds: {
      id: 'office',
      minX: 62,
      maxX: 78,
      minZ: POCKET_Z - 7,
      maxZ: POCKET_Z + 7,
      floorY: FLOOR_Y,
      ceilingY: FLOOR_Y + 4.6,
      furnitureColliders: [
        { minX: 64.2, maxX: 68.4, minZ: POCKET_Z - 3.6, maxZ: POCKET_Z - 1.4 }, // Desk row L
        { minX: 71.6, maxX: 75.8, minZ: POCKET_Z - 3.6, maxZ: POCKET_Z - 1.4 }, // Desk row R
        { minX: 67.5, maxX: 72.5, minZ: POCKET_Z + 0.8, maxZ: POCKET_Z + 3.2 }, // Conference table
      ],
    },
    floorMaterialSurface: 'stone',
  },
  club: {
    id: 'club',
    name: 'Nowruzian Horizon Lounge',
    nameFa: 'تالار و کافه شبانه نوروزیان',
    exteriorDoor: { x: 82.0, z: -142.5, rotY: 0 },
    spawnInside: { x: 140, y: FLOOR_Y, z: POCKET_Z + 6.2, yaw: Math.PI },
    exitDoor: { x: 140, z: POCKET_Z + 7.4 },
    bounds: {
      id: 'club',
      minX: 131,
      maxX: 149,
      minZ: POCKET_Z - 8,
      maxZ: POCKET_Z + 8,
      floorY: FLOOR_Y,
      ceilingY: FLOOR_Y + 5.6,
      furnitureColliders: [
        { minX: 137.0, maxX: 143.0, minZ: POCKET_Z - 7.4, maxZ: POCKET_Z - 4.8 }, // DJ Stage
        { minX: 131.6, maxX: 134.2, minZ: POCKET_Z - 4.2, maxZ: POCKET_Z + 3.2 }, // Cocktail Bar
        { minX: 145.6, maxX: 148.4, minZ: POCKET_Z - 3.8, maxZ: POCKET_Z + 2.8 }, // VIP Lounge Booths
      ],
    },
    floorMaterialSurface: 'stone',
  },
};

export function buildBuildingInteriors(
  scene: THREE.Scene,
  materials: GameMaterialLibrary,
  fabricNormal?: THREE.Texture,
): InteriorsRuntime {
  const group = new THREE.Group();
  scene.add(group);

  const geosToDispose: THREE.BufferGeometry[] = [];
  const matsToDispose: THREE.Material[] = [];
  const texToDispose: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geosToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    matsToDispose.push(m);
    return m;
  };

  // Signboard CanvasTexture generator (bilingual doorway signs + interior signage)
  const makeSignTexture = (title: string, subtitle: string, bgHex: string, borderHex: string, textHex: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(title, 256, 82);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = borderHex;
    ctx.fillText(subtitle, 256, 140);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texToDispose.push(tex);
    return tex;
  };

  // Shared interior materials
  const plasterCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6dccb', roughness: 0.85 }));
  const cafeWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a2e20', roughness: 0.78 }));
  const bankMarbleMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#e8eaed', roughness: 0.16, metalness: 0.08, clearcoat: 0.6 }));
  const officeWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.68 }));
  const officeCarpetMat = trackMat(new THREE.MeshStandardMaterial({ color: '#273444', roughness: 0.94 }));
  const clubWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#11101d', roughness: 0.62, metalness: 0.15 }));
  const clubFloorMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#0b0e17', roughness: 0.18, metalness: 0.25, clearcoat: 0.7 }));
  const ceilingDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.85 }));
  const ceilingLightMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#fff4dc', emissiveIntensity: 1.5 }));
  const velvetRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7f1d3a', roughness: 0.88 }));
  const sofaNavyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.85 }));
  const leatherDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#231f20', roughness: 0.52 }));
  const screenGlowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.3 }));
  const hearthGlowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 2.2 }));

  const doorPortalGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const clubDoorGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#c026d3',
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.55,
    }),
  );

  const buildShell = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    floorMat: THREE.Material,
    wallMat: THREE.Material,
    ceilMat: THREE.Material,
    doorSignTex: THREE.Texture,
    isClub = false,
  ) => {
    const room = new THREE.Group();
    room.position.set(cx, FLOOR_Y, cz);

    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;

    const ceil = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = h;

    const wallBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.3)), wallMat);
    wallBack.position.set(0, h * 0.5, -d * 0.5);
    const wallFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.3)), wallMat);
    wallFront.position.set(0, h * 0.5, d * 0.5);
    const wallLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, h, d)), wallMat);
    wallLeft.position.set(-w * 0.5, h * 0.5, 0);
    const wallRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, h, d)), wallMat);
    wallRight.position.set(w * 0.5, h * 0.5, 0);

    // Exit Door frame on Front (+Z) wall
    const exitFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.75, 0.38)), materials.brass);
    exitFrame.position.set(0, 1.38, d * 0.5 - 0.02);
    const exitPanel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.75, 2.45)),
      isClub ? clubDoorGlowMat : doorPortalGlowMat,
    );
    exitPanel.rotation.y = Math.PI;
    exitPanel.position.set(0, 1.32, d * 0.5 - 0.22);

    const exitSignMat = trackMat(new THREE.MeshBasicMaterial({ map: doorSignTex }));
    const exitSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.2, 0.72)), exitSignMat);
    exitSign.rotation.y = Math.PI;
    exitSign.position.set(0, 3.05, d * 0.5 - 0.20);

    room.add(floor, ceil, wallBack, wallFront, wallLeft, wallRight, exitFrame, exitPanel, exitSign);
    group.add(room);
    return room;
  };

  // --- 1. HOUSE INTERIOR (-140, 120, -310) ---
  const exitHouseTex = makeSignTexture('EXIT TO STREET [E]', 'خروج به خیابان [E]', '#1c1917', '#fbbf24', '#fef3c7');
  const houseRoom = buildShell(-140, POCKET_Z, 12, 4.2, 10, materials.woodDeck, plasterCreamMat, plasterCreamMat, exitHouseTex);
  const houseLight = new THREE.PointLight('#ffdfaa', 2.4, 18, 1.4);
  houseLight.position.set(0, 3.6, 0);
  houseRoom.add(houseLight);

  // Rug + Living Room Sofa + Coffee Table + Fireplace
  const rug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.03, 3.2)), velvetRedMat);
  rug.position.set(-2.5, 0.02, -0.5);
  const sofaBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.55, 1.1)), sofaNavyMat);
  sofaBase.position.set(-3.0, 0.28, -1.7);
  const sofaBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.65, 0.28)), sofaNavyMat);
  sofaBack.position.set(-3.0, 0.78, -2.12);
  const coffeeTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.42, 0.9)), materials.woodPast);
  coffeeTable.position.set(-3.0, 0.21, -0.35);
  const hearth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.6, 0.65)), materials.brickPast);
  hearth.position.set(-3.0, 1.3, -4.6);
  const fireGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.65, 0.2)), hearthGlowMat);
  fireGlow.position.set(-3.0, 0.55, -4.25);

  // Kitchen Counter + Dining Table + Bookshelf + Hi-Fi Radio
  const kitchen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.95, 1.1)), materials.concreteModern);
  kitchen.position.set(3.1, 0.48, -3.7);
  const dining = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.78, 1.4)), materials.woodPast);
  dining.position.set(2.4, 0.39, 1.5);
  const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 2.4, 2.2)), materials.woodPast);
  shelf.position.set(-4.8, 1.2, 3.0);
  const radioProp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.32, 0.3)), materials.brass);
  radioProp.position.set(-3.0, 0.58, -0.35);
  houseRoom.add(rug, sofaBase, sofaBack, coffeeTable, hearth, fireGlow, kitchen, dining, shelf, radioProp);

  // --- 2. CAFE INTERIOR (-70, 120, -310) ---
  const exitCafeTex = makeSignTexture('EXIT SARAY CAFÉ [E]', 'خروج از کافه سعدالسلطنه [E]', '#29170f', '#fbbf24', '#fef3c7');
  const cafeRoom = buildShell(-70, POCKET_Z, 14, 4.4, 12, materials.woodDeck, cafeWallMat, ceilingDarkMat, exitCafeTex);
  const cafeLight1 = new THREE.PointLight('#ffd28e', 2.8, 18, 1.4);
  cafeLight1.position.set(-2.5, 3.8, -2.5);
  const cafeLight2 = new THREE.PointLight('#ffd28e', 2.4, 18, 1.4);
  cafeLight2.position.set(2.5, 3.8, 2.0);
  cafeRoom.add(cafeLight1, cafeLight2);

  // Espresso Bar Counter + Chrome Machine + Pastry Display + Menu Board
  const cafeBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.2, 1.1, 1.2)), materials.woodPast);
  cafeBar.position.set(-1.2, 0.55, -3.4);
  const barTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 0.1, 1.4)), bankMarbleMat);
  barTop.position.set(-1.2, 1.12, -3.4);
  const espressoMach = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.68, 0.65)), materials.chrome);
  espressoMach.position.set(-2.6, 1.5, -3.5);
  const pastryCase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.65, 0.65)), materials.autoGlass);
  pastryCase.position.set(0.4, 1.48, -3.4);
  const menuTex = makeSignTexture("SA'D AL-SALTANEH CAFÉ", 'قهوه قجری · باقلوای قزوین', '#111827', '#f59e0b', '#fef3c7');
  const menuBoard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.8, 1.35)), trackMat(new THREE.MeshBasicMaterial({ map: menuTex })));
  menuBoard.position.set(-1.2, 2.75, -5.82);
  cafeRoom.add(cafeBar, barTop, espressoMach, pastryCase, menuBoard);

  // 3 Café Tables + Chairs + Coffee Mugs
  for (const [tx, tz] of [
    [-3.7, 0.7],
    [3.1, 0.7],
    [3.1, 3.7],
  ]) {
    const tblTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16)), materials.woodDeck);
    tblTop.position.set(tx, 0.78, tz);
    const tblLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.25, 0.75, 10)), materials.iron);
    tblLeg.position.set(tx, 0.38, tz);
    const mug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.06, 0.12, 8)), bankMarbleMat);
    mug.position.set(tx + 0.18, 0.88, tz - 0.12);
    cafeRoom.add(tblTop, tblLeg, mug);
    for (const cx of [-0.95, 0.95]) {
      const ch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.48, 0.45)), materials.woodPast);
      ch.position.set(tx + cx, 0.24, tz);
      cafeRoom.add(ch);
    }
  }

  // --- 3. BANK INTERIOR (0, 120, -310) ---
  const exitBankTex = makeSignTexture('EXIT MELLI BANK [E]', 'خروج از بانک ملی [E]', '#0f172a', '#38bdf8', '#f8fafc');
  const bankRoom = buildShell(0, POCKET_Z, 16, 5.2, 14, bankMarbleMat, plasterCreamMat, bankMarbleMat, exitBankTex);
  const bankLight1 = new THREE.PointLight('#f8fafc', 3.0, 22, 1.2);
  bankLight1.position.set(0, 4.6, -1);
  const bankLight2 = new THREE.PointLight('#e0f2fe', 2.2, 18, 1.3);
  bankLight2.position.set(0, 4.4, 3.5);
  bankRoom.add(bankLight1, bankLight2);

  // Teller Counter + Brass Bars + Security Glass + Massive Circular Steel Vault Door
  const tellerCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.6, 1.15, 1.2)), materials.woodPast);
  tellerCounter.position.set(0, 0.58, -3.2);
  const tellerGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.8, 1.35, 0.1)), materials.autoGlass);
  tellerGlass.position.set(0, 1.82, -3.1);
  for (let bx = -5.2; bx <= 5.2; bx += 2.6) {
    const brassPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 8)), materials.brass);
    brassPost.position.set(bx, 1.85, -3.1);
    bankRoom.add(brassPost);
  }
  const vaultPlate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 0.45, 24)), materials.steelModern);
  vaultPlate.rotation.x = Math.PI / 2;
  vaultPlate.position.set(0, 2.2, -6.75);
  const vaultWheel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.65, 0.08, 8, 18)), materials.brass);
  vaultWheel.position.set(0, 2.2, -6.48);

  const bankSignTex = makeSignTexture('MELLI BANK · QAZVIN', 'بانک ملی طالقانی · گاوصندوق', '#0f172a', '#cca04c', '#f8fafc');
  const bankSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.6, 1.2)), trackMat(new THREE.MeshBasicMaterial({ map: bankSignTex })));
  bankSign.position.set(0, 3.9, -6.82);

  for (const bx of [-5.8, 5.8]) {
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.52, 3.0)), leatherDarkMat);
    bench.position.set(bx, 0.26, 2.6);
    bankRoom.add(bench);
  }
  bankRoom.add(tellerCounter, tellerGlass, vaultPlate, vaultWheel, bankSign);

  // --- 4. OFFICE INTERIOR (70, 120, -310) ---
  const exitOfficeTex = makeSignTexture('EXIT KHAYYAM OFFICES [E]', 'خروج از اداره [E]', '#0f172a', '#22d3ee', '#f8fafc');
  const officeRoom = buildShell(70, POCKET_Z, 16, 4.6, 14, officeCarpetMat, officeWallMat, ceilingDarkMat, exitOfficeTex);
  const officeLight1 = new THREE.PointLight('#e0f2fe', 2.8, 22, 1.3);
  officeLight1.position.set(0, 4.1, -1.5);
  const officeLight2 = new THREE.PointLight('#f8fafc', 2.4, 20, 1.3);
  officeLight2.position.set(0, 4.1, 3.0);
  officeRoom.add(officeLight1, officeLight2);

  // Ceiling LED panels + 4 Workstations with Glowing Monitors + Conference Table + Water Cooler
  for (const lz of [-3.2, 2.2]) {
    const ledPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.08, 1.1)), ceilingLightMat);
    ledPanel.position.set(0, 4.54, lz);
    officeRoom.add(ledPanel);
  }
  for (const dx of [-3.7, 3.7]) {
    const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.78, 1.4)), materials.concreteModern);
    desk.position.set(dx, 0.39, -2.5);
    officeRoom.add(desk);
    for (const mx of [-1.0, 1.0]) {
      const monitor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.56, 0.06)), screenGlowMat);
      monitor.position.set(dx + mx, 1.12, -2.85);
      const chair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.95, 0.55)), leatherDarkMat);
      chair.position.set(dx + mx, 0.48, -1.55);
      officeRoom.add(monitor, chair);
    }
  }
  const confTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 0.78, 1.9)), materials.woodPast);
  confTable.position.set(0, 0.39, 2.0);
  const coolerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 1.1, 0.55)), bankMarbleMat);
  coolerBase.position.set(-7.1, 0.55, -5.8);
  const coolerJug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 12)), screenGlowMat);
  coolerJug.position.set(-7.1, 1.35, -5.8);
  officeRoom.add(confTable, coolerBase, coolerJug);

  // --- 5. NIGHTCLUB / PARTY LOUNGE INTERIOR (140, 120, -310) ---
  // Strictly PG-13: Neon Dance Floor, DJ Booth, Cocktail Bar, VIP Sofas, Party Lighting, Stylish Party Guests!
  const exitClubTex = makeSignTexture('EXIT HORIZON LOUNGE [E]', 'خروج از تالار [E]', '#1e0b2e', '#e879f9', '#fdf4ff');
  const clubRoom = buildShell(140, POCKET_Z, 18, 5.6, 16, clubFloorMat, clubWallMat, ceilingDarkMat, exitClubTex, true);

  const clubSpotA = new THREE.PointLight('#e879f9', 3.4, 22, 1.3);
  clubSpotA.position.set(-3.2, 4.8, -1.0);
  const clubSpotB = new THREE.PointLight('#22d3ee', 3.4, 22, 1.3);
  clubSpotB.position.set(3.2, 4.8, 1.5);
  const clubWarmBar = new THREE.PointLight('#fbbf24', 2.4, 14, 1.5);
  clubWarmBar.position.set(-6.5, 3.2, -0.5);
  clubRoom.add(clubSpotA, clubSpotB, clubWarmBar);

  // Illuminated Dance Floor Grid (5x5 animated neon tiles)
  const danceTiles: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number }> = [];
  const tilePalette = ['#e879f9', '#22d3ee', '#a855f7', '#fbbf24', '#ec4899'];
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      const col = tilePalette[Math.abs(gx * 3 + gz) % tilePalette.length];
      const tMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.15,
          roughness: 0.2,
          metalness: 0.3,
        }),
      );
      const tile = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.05, 1.42)), tMat);
      tile.position.set(gx * 1.5, 0.03, gz * 1.5 + 0.5);
      clubRoom.add(tile);
      danceTiles.push({ mesh: tile, mat: tMat, phase: (gx + 2) * 0.7 + (gz + 2) * 0.5 });
    }
  }

  // Overhead Mirror Disco Ball & Neon Club Sign
  const discoBallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#a855f7', emissiveIntensity: 0.9, metalness: 0.95, roughness: 0.08 }));
  const discoBall = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.68, 1)), discoBallMat);
  discoBall.position.set(0, 4.5, 0.5);
  const clubNeonTex = makeSignTexture('NOWRUZIAN HORIZON', 'DJ LIVE · QAZVIN LOUNGE', '#090514', '#e879f9', '#38bdf8');
  const clubNeonSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.2, 1.45)), trackMat(new THREE.MeshBasicMaterial({ map: clubNeonTex })));
  clubNeonSign.position.set(0, 3.85, -7.75);
  clubRoom.add(discoBall, clubNeonSign);

  // DJ Stage & Turntable Console
  const djStage = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.55, 2.2)), materials.iron);
  djStage.position.set(0, 0.28, -6.2);
  const djDesk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 1.15, 0.9)), clubFloorMat);
  djDesk.position.set(0, 0.88, -5.65);
  for (const dx of [-0.7, 0.7]) {
    const deck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16)), materials.chrome);
    deck.position.set(dx, 1.48, -5.65);
    clubRoom.add(deck);
  }
  // Speaker stacks
  for (const sx of [-3.4, 3.4]) {
    const spk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 2.4, 0.9)), leatherDarkMat);
    spk.position.set(sx, 1.2, -6.5);
    clubRoom.add(spk);
  }
  clubRoom.add(djStage, djDesk);

  // Cocktail Bar Counter (Left wall) + Stools
  const barCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 1.15, 6.8)), leatherDarkMat);
  barCounter.position.set(-7.1, 0.58, -0.5);
  const barNeonStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 6.6)), screenGlowMat);
  barNeonStrip.position.set(-6.45, 1.1, -0.5);
  for (let sz = -3.0; sz <= 2.0; sz += 1.25) {
    const stool = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.78, 10)), materials.chrome);
    stool.position.set(-5.7, 0.39, sz);
    clubRoom.add(stool);
  }
  clubRoom.add(barCounter, barNeonStrip);

  // VIP Velvet Lounge Sofas (Right wall)
  const vipSofa = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.75, 5.8)), velvetRedMat);
  vipSofa.position.set(7.4, 0.38, -0.5);
  const vipTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.45, 3.4)), materials.autoGlass);
  vipTable.position.set(5.7, 0.23, -0.5);
  clubRoom.add(vipSofa, vipTable);

  // --- EXTERIOR ENTRANCE PORTALS IN QAZVIN CITY ---
  const doorBadges: Array<{ id: BuildingInteriorId; title: string; titleFa: string; accent: string }> = [
    { id: 'house', title: 'QAJAR HOUSE', titleFa: 'خانه تاریخی [E]', accent: '#fbbf24' },
    { id: 'cafe', title: 'SARAY CAFÉ', titleFa: 'کافه سعدالسلطنه [E]', accent: '#f59e0b' },
    { id: 'bank', title: 'MELLI BANK', titleFa: 'بانک ملی طالقانی [E]', accent: '#38bdf8' },
    { id: 'office', title: 'KHAYYAM OFFICE', titleFa: 'ساختمان مهندسی [E]', accent: '#22d3ee' },
    { id: 'club', title: 'HORIZON LOUNGE', titleFa: 'تالار شبانه [E]', accent: '#e879f9' },
  ];

  const exteriorDoorGlows: THREE.Mesh[] = [];
  for (const b of doorBadges) {
    const def = BUILDING_INTERIOR_DEFS[b.id];
    const dy = getTerrainHeight(def.exteriorDoor.x, def.exteriorDoor.z);
    const portal = new THREE.Group();
    portal.position.set(def.exteriorDoor.x, dy, def.exteriorDoor.z);
    portal.rotation.y = def.exteriorDoor.rotY;

    const pMat = b.id === 'club' ? clubDoorGlowMat : doorPortalGlowMat;
    const archGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 2.55, 0.25)), pMat);
    archGlow.position.set(0, 1.28, 0);
    exteriorDoorGlows.push(archGlow);

    const signTex = makeSignTexture(b.title, b.titleFa, '#090d14', b.accent, '#f8fafc');
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.6, 0.88)),
      trackMat(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })),
    );
    signBoard.position.set(0, 3.25, 0.15);

    portal.add(archGlow, signBoard);
    group.add(portal);
  }

  // --- INDOOR INTERACTABLES ---
  const interactables: InteractableDef[] = [
    // Exterior Enter Doors
    ...doorBadges.map((b) => {
      const def = BUILDING_INTERIOR_DEFS[b.id];
      return {
        id: `int_enter_${b.id}`,
        name: def.name,
        nameFa: def.nameFa,
        hint: `Enter ${def.name} [E]`,
        hintFa: `ورود به ${def.nameFa} [E]`,
        x: def.exteriorDoor.x,
        z: def.exteriorDoor.z,
        radius: 3.4,
        era: 'both' as const,
        type: 'interior_door' as const,
      };
    }),
    // Interior Exit Doors
    ...Object.values(BUILDING_INTERIOR_DEFS).map((def) => ({
      id: `int_exit_${def.id}`,
      name: `Exit ${def.name}`,
      nameFa: `خروج از ${def.nameFa}`,
      hint: 'Return Outside to Qazvin City [E]',
      hintFa: 'خروج به خیابان قزوین [E]',
      x: def.exitDoor.x,
      z: def.exitDoor.z,
      radius: 2.8,
      era: 'both' as const,
      type: 'interior_door' as const,
    })),
    // Interior Functional Stations
    {
      id: 'int_st_house_radio',
      name: 'Living Room Hi-Fi & Photo Frame',
      nameFa: 'رادیوی قدیمی و قاب عکس خانه',
      hint: 'Play Jazz Tape / Rest [E]',
      hintFa: 'پخش موسیقی و استراحت [E]',
      x: -143.0,
      z: POCKET_Z - 0.35,
      radius: 2.5,
      era: 'both',
      type: 'interior_station',
    },
    {
      id: 'int_st_cafe_espresso',
      name: 'Espresso Machine & Pastry Bar',
      nameFa: 'دستگاه اسپرسوساز کافه',
      hint: 'Order Fresh Espresso (+25% Energy) [E]',
      hintFa: 'سفارش قهوه تازه (+۲۵٪ انرژی) [E]',
      x: -71.2,
      z: POCKET_Z - 2.3,
      radius: 2.7,
      era: 'both',
      type: 'interior_station',
    },
    {
      id: 'int_st_bank_teller',
      name: 'Taleghani Melli Safe-Deposit Desk',
      nameFa: 'باجه صندوق امانات بانک ملی',
      hint: 'Check Vault Ledger & Temporal Bond [E]',
      hintFa: 'بررسی اسناد صندوق امانات بانک [E]',
      x: 0,
      z: POCKET_Z - 1.9,
      radius: 2.9,
      era: 'both',
      type: 'interior_station',
    },
    {
      id: 'int_st_office_pc',
      name: 'Chronos Engineering Terminal',
      nameFa: 'سیستم مهندسی کرونوس',
      hint: 'Inspect City Grid Telemetry [E]',
      hintFa: 'بررسی داده‌های شبکه برق شهر [E]',
      x: 66.3,
      z: POCKET_Z - 1.3,
      radius: 2.7,
      era: 'both',
      type: 'interior_station',
    },
    {
      id: 'int_st_club_dj',
      name: 'Club DJ Deck & Cocktail Bar',
      nameFa: 'میز دی‌جی و نوشیدنی کلاب',
      hint: 'Boost Party Lights & Grab Mocktail [E]',
      hintFa: 'تغییر نورپردازی مهمانی و نوشیدنی [E]',
      x: 134.5,
      z: POCKET_Z - 0.5,
      radius: 3.1,
      era: 'both',
      type: 'interior_station',
    },
  ];

  // --- INDOOR WORKING, LIVING & DANCING NPCS ---
  const npcSpecs: Array<{
    id: string;
    interiorId: BuildingInteriorId;
    name: string;
    nameFa: string;
    role: string;
    roleFa: string;
    behavior: InteriorNpcInstance['behavior'];
    dx: number;
    dz: number;
    yaw: number;
    patrolRadius: number;
    coat: string;
    pants: string;
    hair: string;
    accent: string;
    socialAngleOffset?: number;
  }> = [
    // House resident
    {
      id: 'npc_in_house_sarah',
      interiorId: 'house',
      name: 'Sara',
      nameFa: 'سارا',
      role: 'Homeowner',
      roleFa: 'صاحب‌خانه',
      behavior: 'relax',
      dx: -1.4,
      dz: -0.2,
      yaw: 0.4,
      patrolRadius: 1.5,
      coat: '#c2410c',
      pants: '#334155',
      hair: '#3b2314',
      accent: '#fbbf24',
    },
    // Cafe barista & guest
    {
      id: 'npc_in_cafe_barista',
      interiorId: 'cafe',
      name: 'Aria',
      nameFa: 'آریا',
      role: 'Head Barista',
      roleFa: 'باریستای کافه',
      behavior: 'work',
      dx: -1.6,
      dz: -4.4,
      yaw: 0,
      patrolRadius: 0.8,
      coat: '#78350f',
      pants: '#1e293b',
      hair: '#1f1612',
      accent: '#f59e0b',
    },
    {
      id: 'npc_in_cafe_guest',
      interiorId: 'cafe',
      name: 'Darius',
      nameFa: 'داریوش',
      role: 'Café Regular',
      roleFa: 'مشتری کافه',
      behavior: 'relax',
      dx: 3.1,
      dz: 1.9,
      yaw: -Math.PI * 0.75,
      patrolRadius: 0.6,
      coat: '#334155',
      pants: '#1e293b',
      hair: '#452b1c',
      accent: '#38bdf8',
    },
    // Bank teller, guard & client
    {
      id: 'npc_in_bank_teller',
      interiorId: 'bank',
      name: 'Mr. Vance',
      nameFa: 'آقای ونس',
      role: 'Senior Bank Teller',
      roleFa: 'تحویل‌دار ارشد بانک',
      behavior: 'work',
      dx: -1.5,
      dz: -4.2,
      yaw: 0,
      patrolRadius: 0.7,
      coat: '#1e293b',
      pants: '#0f172a',
      hair: '#64748b',
      accent: '#38bdf8',
    },
    {
      id: 'npc_in_bank_client',
      interiorId: 'bank',
      name: 'Nadia',
      nameFa: 'نادیا',
      role: 'Bank Client',
      roleFa: 'مشتری بانک',
      behavior: 'patrol',
      dx: 2.2,
      dz: 0.5,
      yaw: Math.PI,
      patrolRadius: 1.8,
      coat: '#0f766e',
      pants: '#1e293b',
      hair: '#291711',
      accent: '#22d3ee',
    },
    // Office staff
    {
      id: 'npc_in_office_lead',
      interiorId: 'office',
      name: 'Kian',
      nameFa: 'کیان',
      role: 'Grid Engineer',
      roleFa: 'مهندس شبکه شهری',
      behavior: 'patrol',
      dx: -0.5,
      dz: 0.2,
      yaw: 0.3,
      patrolRadius: 2.1,
      coat: '#1d4ed8',
      pants: '#1e293b',
      hair: '#171717',
      accent: '#38bdf8',
    },
    {
      id: 'npc_in_office_analyst',
      interiorId: 'office',
      name: 'Mina',
      nameFa: 'مینا',
      role: 'Data Analyst',
      roleFa: 'تحلیلگر داده',
      behavior: 'work',
      dx: 3.7,
      dz: -1.2,
      yaw: Math.PI,
      patrolRadius: 0.5,
      coat: '#4f46e5',
      pants: '#1e293b',
      hair: '#311e14',
      accent: '#22d3ee',
    },
    // Nightclub DJ, Bartender & 5 Party Guests (3 friendly women dancers gather smoothly near player on dance floor)
    {
      id: 'npc_in_club_dj',
      interiorId: 'club',
      name: 'DJ Rox',
      nameFa: 'دی‌جی راکس',
      role: 'Resident DJ',
      roleFa: 'دی‌جی کلاب',
      behavior: 'dj',
      dx: 0,
      dz: -6.4,
      yaw: 0,
      patrolRadius: 0.4,
      coat: '#7e22ce',
      pants: '#0f172a',
      hair: '#f43f5e',
      accent: '#e879f9',
    },
    {
      id: 'npc_in_club_bar',
      interiorId: 'club',
      name: 'Sina',
      nameFa: 'سینا',
      role: 'Club Bartender',
      roleFa: 'بارتندر کلاب',
      behavior: 'work',
      dx: -7.9,
      dz: -0.5,
      yaw: Math.PI / 2,
      patrolRadius: 1.0,
      coat: '#111827',
      pants: '#0f172a',
      hair: '#292524',
      accent: '#38bdf8',
    },
    {
      id: 'npc_in_club_g1',
      interiorId: 'club',
      name: 'Elena',
      nameFa: 'النا',
      role: 'Party Guest',
      roleFa: 'مهمان مهمانی',
      behavior: 'dance_social',
      dx: -2.2,
      dz: 0.2,
      yaw: 0.5,
      patrolRadius: 1.4,
      coat: '#db2777',
      pants: '#1e1b4b',
      hair: '#451a03',
      accent: '#f472b6',
      socialAngleOffset: 0,
    },
    {
      id: 'npc_in_club_g2',
      interiorId: 'club',
      name: 'Tara',
      nameFa: 'تارا',
      role: 'Party Guest',
      roleFa: 'مهمان مهمانی',
      behavior: 'dance_social',
      dx: 2.4,
      dz: -0.6,
      yaw: -0.6,
      patrolRadius: 1.4,
      coat: '#9333ea',
      pants: '#0f172a',
      hair: '#fde047',
      accent: '#e879f9',
      socialAngleOffset: 2.1,
    },
    {
      id: 'npc_in_club_g3',
      interiorId: 'club',
      name: 'Lila',
      nameFa: 'لیلا',
      role: 'Party Guest',
      roleFa: 'مهمان مهمانی',
      behavior: 'dance_social',
      dx: 0.4,
      dz: 2.3,
      yaw: Math.PI,
      patrolRadius: 1.4,
      coat: '#e11d48',
      pants: '#18181b',
      hair: '#1c1917',
      accent: '#fb7185',
      socialAngleOffset: -2.1,
    },
    {
      id: 'npc_in_club_g4',
      interiorId: 'club',
      name: 'Arash',
      nameFa: 'آرش',
      role: 'Party Guest',
      roleFa: 'مهمان مهمانی',
      behavior: 'dance_social',
      dx: -3.2,
      dz: 2.8,
      yaw: 0.9,
      patrolRadius: 1.6,
      coat: '#0284c7',
      pants: '#0f172a',
      hair: '#1e293b',
      accent: '#22d3ee',
    },
    {
      id: 'npc_in_club_g5',
      interiorId: 'club',
      name: 'Nima',
      nameFa: 'نیما',
      role: 'Party Guest',
      roleFa: 'مهمان مهمانی',
      behavior: 'dance_social',
      dx: 3.1,
      dz: 2.6,
      yaw: -0.9,
      patrolRadius: 1.6,
      coat: '#ca8a04',
      pants: '#18181b',
      hair: '#292524',
      accent: '#fbbf24',
    },
  ];

  const npcs: InteriorNpcInstance[] = npcSpecs.map((spec, idx) => {
    const def = BUILDING_INTERIOR_DEFS[spec.interiorId];
    const centerX = (def.bounds.minX + def.bounds.maxX) * 0.5;
    const basePos = new THREE.Vector3(centerX + spec.dx, FLOOR_Y, POCKET_Z + spec.dz);
    const rig = createProceduralCharacter(
      {
        coatColor: spec.coat,
        pantsColor: spec.pants,
        hairColor: spec.hair,
        accentColor: spec.accent,
      },
      fabricNormal,
    );
    rig.root.position.copy(basePos);
    rig.root.rotation.y = spec.yaw;
    group.add(rig.root);
    return {
      id: spec.id,
      interiorId: spec.interiorId,
      name: spec.name,
      nameFa: spec.nameFa,
      role: spec.role,
      roleFa: spec.roleFa,
      behavior: spec.behavior,
      homePos: basePos.clone(),
      currentPos: basePos.clone(),
      yaw: spec.yaw,
      rig,
      phase: idx * 1.15,
      patrolRadius: spec.patrolRadius,
      socialAngleOffset: spec.socialAngleOffset,
    };
  });

  const updateDynamic = (
    dt: number,
    elapsed: number,
    activeInteriorId: BuildingInteriorId | null,
    playerPos: THREE.Vector3,
  ) => {
    // Subtle pulse on exterior entrance doorframes
    const portalPulse = 1.2 + Math.sin(elapsed * 2.6) * 0.35;
    doorPortalGlowMat.emissiveIntensity = portalPulse;
    clubDoorGlowMat.emissiveIntensity = 1.5 + Math.sin(elapsed * 5.2) * 0.5;

    // Animate Velvet Horizon Club disco lights & floor grid when inside club
    if (activeInteriorId === 'club') {
      discoBall.rotation.y += dt * 1.1;
      clubSpotA.color.setHSL((elapsed * 0.18) % 1, 0.85, 0.58);
      clubSpotB.color.setHSL((elapsed * 0.18 + 0.5) % 1, 0.85, 0.58);
      clubSpotA.position.x = Math.sin(elapsed * 1.5) * 4.5;
      clubSpotB.position.x = -Math.sin(elapsed * 1.5) * 4.5;
      for (let i = 0; i < danceTiles.length; i++) {
        const t = danceTiles[i];
        t.mat.emissiveIntensity = 0.45 + Math.max(0, Math.sin(elapsed * 6.5 + t.phase)) * 1.55;
      }
    }

    // Animate NPCs inside the currently occupied building (saves CPU when outdoors!)
    if (!activeInteriorId) return;

    const onDanceFloor =
      activeInteriorId === 'club' &&
      Math.hypot(playerPos.x - 140, playerPos.z - (POCKET_Z + 0.5)) < 6.8;

    for (const npc of npcs) {
      if (npc.interiorId !== activeInteriorId) continue;

      let anim: 'idle' | 'walk' | 'interact' = 'idle';
      let speedNorm = 0;

      if (npc.behavior === 'patrol' || npc.behavior === 'relax') {
        const a = elapsed * (npc.behavior === 'patrol' ? 0.42 : 0.22) + npc.phase;
        const tx = npc.homePos.x + Math.cos(a) * npc.patrolRadius;
        const tz = npc.homePos.z + Math.sin(a * 0.8) * npc.patrolRadius;
        const dx = tx - npc.currentPos.x;
        const dz = tz - npc.currentPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.15) {
          const step = Math.min(dist, dt * 1.45);
          npc.currentPos.x += (dx / dist) * step;
          npc.currentPos.z += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - npc.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.yaw += diff * (1 - Math.exp(-7 * dt));
          anim = 'walk';
          speedNorm = 0.72;
        }
      } else if (npc.behavior === 'dance_social') {
        // Social club dancers: friendly women guests gather smoothly around player in a welcoming dance circle!
        let tx = npc.homePos.x + Math.sin(elapsed * 1.1 + npc.phase) * 0.55;
        let tz = npc.homePos.z + Math.cos(elapsed * 0.9 + npc.phase) * 0.55;

        if (onDanceFloor && typeof npc.socialAngleOffset === 'number') {
          const ringA = npc.socialAngleOffset + Math.sin(elapsed * 0.7 + npc.phase) * 0.35;
          tx = THREE.MathUtils.clamp(playerPos.x + Math.cos(ringA) * 1.9, 134.8, 145.2);
          tz = THREE.MathUtils.clamp(playerPos.z + Math.sin(ringA) * 1.9, POCKET_Z - 3.6, POCKET_Z + 4.4);
        }

        const dx = tx - npc.currentPos.x;
        const dz = tz - npc.currentPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.22) {
          const step = Math.min(dist, dt * 2.1);
          npc.currentPos.x += (dx / dist) * step;
          npc.currentPos.z += (dz / dist) * step;
          anim = 'walk';
          speedNorm = 0.85;
        }

        // Face toward the player when socializing on the dance floor
        const lookX = onDanceFloor ? playerPos.x - npc.currentPos.x : Math.sin(elapsed + npc.phase);
        const lookZ = onDanceFloor ? playerPos.z - npc.currentPos.z : Math.cos(elapsed + npc.phase);
        const targetYaw = Math.atan2(lookX, lookZ);
        let diff = targetYaw - npc.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.yaw += diff * (1 - Math.exp(-8 * dt));
      } else if (npc.behavior === 'work' || npc.behavior === 'dj') {
        const lookPlayer = Math.hypot(playerPos.x - npc.currentPos.x, playerPos.z - npc.currentPos.z) < 3.6;
        if (lookPlayer && npc.behavior !== 'dj') {
          const targetYaw = Math.atan2(playerPos.x - npc.currentPos.x, playerPos.z - npc.currentPos.z);
          let diff = targetYaw - npc.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.yaw += diff * (1 - Math.exp(-6 * dt));
        }
        anim = Math.sin(elapsed * 2.2 + npc.phase) > 0.35 ? 'interact' : 'idle';
      }

      npc.rig.root.position.copy(npc.currentPos);
      npc.rig.root.rotation.y = npc.yaw;
      npc.rig.updateAnimation(dt, anim, speedNorm, elapsed + npc.phase, true);

      // Extra rhythmic party dance groove for club DJ & dancers
      if (npc.behavior === 'dance_social' || npc.behavior === 'dj') {
        const beat = Math.sin(elapsed * 6.5 + npc.phase);
        npc.rig.bodyGroup.position.y = Math.abs(beat) * 0.065;
        npc.rig.leftArmPivot.rotation.x = -0.85 + beat * 0.55;
        npc.rig.rightArmPivot.rotation.x = -0.85 - beat * 0.55;
        npc.rig.leftArmPivot.rotation.z = 0.25 + beat * 0.14;
        npc.rig.rightArmPivot.rotation.z = -0.25 - beat * 0.14;
      }
    }
  };

  return {
    group,
    definitions: BUILDING_INTERIOR_DEFS,
    interactables,
    npcs,
    updateDynamic,
    dispose: () => {
      npcs.forEach((n) => n.rig.dispose());
      texToDispose.forEach((t) => t.dispose());
      matsToDispose.forEach((m) => m.dispose());
      geosToDispose.forEach((g) => g.dispose());
      scene.remove(group);
    },
  };
}

export function getInteriorNpcDialogue(npcId: string, lang: Language): Record<string, NpcDialogueNode> | null {
  const fa = lang === 'fa';
  switch (npcId) {
    case 'npc_in_house_sarah':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'سارا' : 'Sara',
          role: fa ? 'صاحب‌خانه خیابان طالقانی' : 'Taleghani Heritage Resident',
          text: fa
            ? 'خوش آمدید! این خانه یکی از قدیمی‌ترین خانه‌های قاجاری قزوین است. از سال ۱۹۹۶ تا امروز کنار کرسی و شومینه به رادیو گوش می‌دهم.'
            : 'Welcome in! This courtyard house is one of the oldest Qajar brick homes in Qazvin. I still listen to the old radio by the hearth every evening.',
          choices: [
            {
              label: fa ? 'این خانه در دو دوره زمانی چطور دوام آورده؟' : 'How did this house survive from 1996 to 2026?',
              nextNodeId: 'story',
            },
            { label: fa ? 'ممنون، خداحافظ' : 'Thanks, see you around.', action: 'close' },
          ],
        },
        story: {
          id: 'story',
          speaker: fa ? 'سارا' : 'Sara',
          role: fa ? 'صاحب‌خانه خیابان طالقانی' : 'Taleghani Heritage Resident',
          text: fa
            ? 'برخلاف ساختمان‌های مدرن خیابان خیام که تخریب شدند و جایش برج شیشه‌ای ساختند، ما این بنای اصیل قزوینی را حفظ کردیم.'
            : 'While eastern blocks along Khayyam were rebuilt into modern towers, we preserved these classic Qazvin brick walls. Relax by the Hi-Fi table anytime.',
          choices: [{ label: fa ? 'خیلی هم عالی' : 'Take care!', action: 'close' }],
        },
      };
    case 'npc_in_cafe_barista':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'آریا (باریستا)' : 'Aria (Barista)',
          role: fa ? 'کافه و شیرینی‌سرای سعدالسلطنه' : "Sa'd al-Saltaneh Café",
          text: fa
            ? 'سلام! به کافه سعدالسلطنه خوش آمدید. عطر باقلوای قزوین و اسپرسوی تازه فضای کاروانسرا را پر کرده. دوست دارید یک نوشیدنی سفارش دهید؟'
            : "Welcome to Sa'd al-Saltaneh Café! Fresh Qazvin baklava and espresso are ready—use the counter [E] whenever you need an energy boost.",
          choices: [{ label: fa ? 'حتماً، ممنون!' : 'Sounds great, thanks!', action: 'close' }],
        },
      };
    case 'npc_in_cafe_guest':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'داریوش' : 'Darius',
          role: fa ? 'مشتری کافه' : 'Café Regular',
          text: fa
            ? 'اگر حوصله‌تان سر رفت، شب‌ها تالار شبانه نوروزیان در تقاطع طالقانی حسابی شلوغ است، یا می‌توانید ماشین‌های پارک‌شده در خیابان امام و سپه را برانید!'
            : 'If you want some evening music, check out Horizon Lounge off Taleghani—or hop into any parked car on Imam Khomeini St with [F]!',
          choices: [{ label: fa ? 'امتحانش می‌کنم' : 'Will do!', action: 'close' }],
        },
      };
    case 'npc_in_bank_teller':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'آقای ونس' : 'Mr. Vance',
          role: fa ? 'تحویل‌دار بانک ملی طالقانی' : 'Senior Bank Teller',
          text: fa
            ? 'به بانک ملی شعبه طالقانی خوش آمدید. تمام اسناد تاریخی ساخت برج‌ها و دفترچه آب‌انبار سردار سال ۱۹۹۶ در گاوصندوق پشت من نگهداری می‌شود.'
            : 'Welcome to Taleghani National Bank. Archival property deeds and the 1996 Sardar Beacon ledger are secured right behind me in the steel vault.',
          choices: [{ label: fa ? 'خداحافظ' : 'Good day.', action: 'close' }],
        },
      };
    case 'npc_in_bank_client':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'نادیا' : 'Nadia',
          role: fa ? 'مشتری بانک' : 'Bank Client',
          text: fa
            ? 'صف بانک امروز خلوت است! جالب است که این ساختمان در سال ۱۹۹۶ یک شعبه آجری کوچک بود و حالا به لابی برج مالی خیابان خیام تبدیل شده.'
            : 'Quiet day at the bank! Amazing how this corner grew from a small brick branch in 1996 into a modern Khayyam Avenue financial tower.',
          choices: [{ label: fa ? 'بله، تغییر بزرگی است' : 'Quite a change.', action: 'close' }],
        },
      };
    case 'npc_in_office_lead':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'کیان' : 'Kian',
          role: fa ? 'مهندس شبکه شهری قزوین' : 'Qazvin Grid Operations Lead',
          text: fa
            ? 'درود! ما در این طبقه کل شبکه برق و سیگنال‌های مخابراتی شهر قزوین را مانیتور می‌کنیم. هنوز هم نوسانات عجیبی از سمت باراجین و آب‌انبار سردار می‌گیریم.'
            : 'Hey! Our engineering floor monitors Qazvin’s urban power grid. We still pick up strange temporal harmonics toward Barajin and Sardar Ab-Anbar.',
          choices: [{ label: fa ? 'موفق باشید' : 'Keep up the good work.', action: 'close' }],
        },
      };
    case 'npc_in_office_analyst':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'مینا' : 'Mina',
          role: fa ? 'تحلیلگر داده' : 'Systems Analyst',
          text: fa
            ? 'هر وقت خواستید گزارش برق شهر قزوین را ببینید، با مانیتور کناری [E] تعامل کنید.'
            : 'Feel free to check the live Qazvin grid telemetry on the workstation monitor right next to me!',
          choices: [{ label: fa ? 'ممنون' : 'Thanks!', action: 'close' }],
        },
      };
    case 'npc_in_club_dj':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'دی‌جی راکس' : 'DJ Rox',
          role: fa ? 'دی‌جی تالار نوروزیان' : 'Horizon Lounge DJ',
          text: fa
            ? 'به تالار نوروزیان خوش اومدی رفیق! امشب ریتم موزیک بالاست—برو وسط پیست رقص و با بچه‌ها خوش بگذرون!'
            : 'Welcome to Horizon Lounge! The beat is pumping tonight—step onto the neon dance floor and enjoy the vibe!',
          choices: [{ label: fa ? 'دمت گرم!' : 'Awesome set!', action: 'close' }],
        },
      };
    case 'npc_in_club_bar':
      return {
        root: {
          id: 'root',
          speaker: fa ? 'سینا' : 'Sina',
          role: fa ? 'بارتندر تالار' : 'Lounge Bartender',
          text: fa
            ? 'به مهمانی خوش آمدی! نوشیدنی‌های خنک و موکتل‌های ویژه کنار بار آماده است.'
            : 'Welcome to the party! Fresh mocktails and sparkling drinks are ready right here at the bar.',
          choices: [{ label: fa ? 'ممنون' : 'Cheers!', action: 'close' }],
        },
      };
    case 'npc_in_club_g1':
    case 'npc_in_club_g2':
    case 'npc_in_club_g3':
      return {
        root: {
          id: 'root',
          speaker: npcId === 'npc_in_club_g1' ? (fa ? 'النا' : 'Elena') : npcId === 'npc_in_club_g2' ? (fa ? 'تارا' : 'Tara') : fa ? 'لیلا' : 'Lila',
          role: fa ? 'مهمان مهمانی تالار' : 'Party Guest',
          text: fa
            ? 'هی! خوش اومدی به جمع ما! نورپردازی و موزیک امشب فوق‌العاده‌ست. بیا وسط پیست رقص و باهامون هم‌قدم شو!'
            : 'Hey there, glad you joined the party! The music and lights are amazing tonight—stay and dance with us on the floor!',
          choices: [
            { label: fa ? 'حتماً، خیلی خوش می‌گذره!' : 'Definitely, great energy tonight!', action: 'close' },
          ],
        },
      };
    case 'npc_in_club_g4':
    case 'npc_in_club_g5':
      return {
        root: {
          id: 'root',
          speaker: npcId === 'npc_in_club_g4' ? (fa ? 'آرش' : 'Arash') : fa ? 'نیما' : 'Nima',
          role: fa ? 'مهمان مهمانی' : 'Party Guest',
          text: fa
            ? 'این تالار بهترین پاتوق شبانه شهر قزوین است! هم موزیکش عالیه هم فضاش پرانرژیه.'
            : 'Horizon Lounge has the best nightlife in Qazvin—great beats and awesome crowd!',
          choices: [{ label: fa ? 'کاملاً موافقم' : 'Totally agree!', action: 'close' }],
        },
      };
    default:
      return null;
  }
}
