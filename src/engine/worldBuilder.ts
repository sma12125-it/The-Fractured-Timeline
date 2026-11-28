import * as THREE from 'three';
import {
  CITY_BOUNDS,
  distToSegmentSq,
  getStreamDepth,
  getTerrainHeight,
  isInPark,
  isOnCityRoad,
  isOnWalkingPath,
  LANDMARKS,
  PLAYABLE_RADIUS,
  WORLD_RADIUS,
} from './terrain';
import {
  QAZVIN_CITY_BLOCKS,
  QAZVIN_PARKS,
  QAZVIN_ROADS,
  QAZVIN_ROUNDABOUTS,
  QAZVIN_WATERWAYS,
} from './qazvinGeoData';
import { mulberry32 } from './noise';
import type { GameMaterialLibrary } from './materials';
import type { SpatialCollisionWorld } from './physics';
import { createVehicleFactory, type VehicleArchetype } from './vehicleBuilder';
import { buildBuildingInteriors, type InteriorsRuntime } from './interiorBuilder';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  build3DCurbstoneExtrusion,
  buildBotanicalChenarCanopyGeo,
  buildBotanicalGrassClumpGeo,
  buildModularCrownGeo,
  buildModularFloorGeo,
  buildModularPodiumGeo,
  buildOuterDistrictBuildingGeo,
  buildPersianArchBlockGeo,
} from './qazvinArchitecture';
import { buildQazvinRoadSurfacing } from './roadSurfacing';
import { buildTrafficFleetSpecs, computeDiurnalTrafficProfile } from './trafficSimulation';
import type { ActiveNavigationRoute, BuildingInteriorId, Era, GraphicsQuality, InteractableDef, ObjectiveGuide, TimelineFlags, WeatherState } from '../types/game';
import { TIME_ANCHORS } from './butterflyEngine';

export interface VehicleRuntime {
  id: string;
  era: Era;
  archetype: VehicleArchetype;
  label: string;
  labelFa: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  velY: number;
  steerAngle: number;
  wheelSpin: number;
  wheelRadius: number;
  halfW: number;
  halfL: number;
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

export interface WorldRuntime {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  oceanMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  lighthousePointLight: THREE.PointLight;
  lighthouseBeamPivot: THREE.Group;
  rainPoints: THREE.Points;
  snowPoints: THREE.Points;
  warpBurstPoints: THREE.Points;
  interactables: InteractableDef[];
  vehicles: VehicleRuntime[];
  interiors: InteriorsRuntime;
  applyWorldState: (era: Era, flags: TimelineFlags, inventory: string[], clues: string[]) => void;
  updateDynamic: (
    dt: number,
    elapsed: number,
    era: Era,
    timeOfDay: number,
    weather: WeatherState,
    flags: TimelineFlags,
    playerPos: THREE.Vector3,
    warpProgress: number,
    guide: ObjectiveGuide,
    activeInteriorId: BuildingInteriorId | null,
    lightningFlash?: number,
    policeActive?: boolean,
    navigationRoute?: ActiveNavigationRoute | null,
  ) => void;
  dispose: () => void;
}

export function buildVesperCoveWorld(
  scene: THREE.Scene,
  materials: GameMaterialLibrary,
  physics: SpatialCollisionWorld,
  quality: GraphicsQuality,
  smokeTex: THREE.Texture,
  fabricNormal?: THREE.Texture,
): WorldRuntime {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const geosToDispose: THREE.BufferGeometry[] = [];
  const matsToDispose: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geosToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    matsToDispose.push(m);
    return m;
  };
  const isSoftGl = materials.carPaintModern.clearcoat === 0;
  const vehicleFactory = createVehicleFactory(materials, isSoftGl);

  // Scale BoxGeometry UVs proportionally to world dimensions so bricks, glass & roads tile realistically
  const makeTiledBoxGeo = (w: number, h: number, d: number, tileMeters = 4.0) => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      let uScale = w / tileMeters;
      let vScale = h / tileMeters;
      if (nx > 0.5) {
        uScale = d / tileMeters;
        vScale = h / tileMeters;
      } else if (ny > 0.5) {
        uScale = w / tileMeters;
        vScale = d / tileMeters;
      }
      uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
    }
    uv.needsUpdate = true;
    return geo;
  };

  const withWhiteColors = (geo: THREE.BufferGeometry) => {
    const count = geo.attributes.position.count;
    const cols = new Float32Array(count * 3);
    cols.fill(1.0);
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return geo;
  };

  // Pitched gable roof using ExtrudeGeometry
  const makeGableRoofGeo = (width: number, height: number, length: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    shape.lineTo(width * 0.5, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -length * 0.5);
    return trackGeo(geo);
  };

  // --- 1. PHYSICAL ATMOSPHERIC SKY (Sky.js) + WEATHER/NIGHT SKY DOME & LIGHTING RIG ---
  const skyGeo = trackGeo(new THREE.SphereGeometry(1950, 32, 20));
  const skyMesh = new THREE.Mesh(skyGeo, materials.skyDome);
  skyMesh.position.set(CITY_BOUNDS.centerX, 0, CITY_BOUNDS.centerZ);
  worldGroup.add(skyMesh);

  const physicalSky = new Sky();
  physicalSky.scale.setScalar(4200);
  physicalSky.position.set(CITY_BOUNDS.centerX, 0, CITY_BOUNDS.centerZ);
  physicalSky.material.uniforms.turbidity.value = 4.2;
  physicalSky.material.uniforms.rayleigh.value = 1.65;
  physicalSky.material.uniforms.mieCoefficient.value = 0.0045;
  physicalSky.material.uniforms.mieDirectionalG.value = 0.82;
  physicalSky.material.uniforms.cloudScale.value = 0.00024;
  physicalSky.material.uniforms.cloudCoverage.value = 0.42;
  physicalSky.material.uniforms.cloudDensity.value = 0.45;
  worldGroup.add(physicalSky);

  const hemiLight = new THREE.HemisphereLight('#9ec5e6', '#33402e', 0.82);
  worldGroup.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff0d4', 2.05);
  sunLight.position.set(60, 82, 42);
  sunLight.castShadow = quality !== 'low';
  const shadowRes = quality === 'ultra' ? 4096 : quality === 'high' ? 2048 : 1024;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  const shadowBound = 80;
  sunLight.shadow.camera.left = -shadowBound;
  sunLight.shadow.camera.right = shadowBound;
  sunLight.shadow.camera.top = shadowBound;
  sunLight.shadow.camera.bottom = -shadowBound;
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 360;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.02;
  sunLight.shadow.radius = 2.0;
  worldGroup.add(sunLight);
  worldGroup.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight('#7bb3d8', 0.48);
  rimLight.position.set(-55, 34, -60);
  worldGroup.add(rimLight);

  // --- 2. FULL QAZVIN PLATEAU & ALBORZ FOOTHILLS TERRAIN MESH ---
  const segs = quality === 'low' ? 160 : 256;
  const terrainSize = 2700;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(CITY_BOUNDS.centerX, 0, CITY_BOUNDS.centerZ);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colorArray = new Float32Array(posAttr.count * 3);
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

  const rebuildTerrainHeights = (era: Era, flags: TimelineFlags) => {
    const col = terrainGeo.attributes.color as THREE.BufferAttribute;
    const cUrbanLot = new THREE.Color(era === 'past' ? '#b8a484' : '#757672');
    const cOuterSteppe = new THREE.Color(era === 'past' ? '#baa377' : '#a39376');
    const cOrchard = new THREE.Color(era === 'past' ? '#667a47' : '#52683d');
    const cGrassPast = new THREE.Color('#4f7d42');
    const cGrassPresent = new THREE.Color('#41693b');
    const cRoadUnder = new THREE.Color(era === 'past' ? '#7a6c56' : '#2e333b');
    const cSidewalkUnder = new THREE.Color(era === 'past' ? '#a08c6b' : '#80848a');
    const cRock = new THREE.Color('#887c70');
    const cSnowCap = new THREE.Color('#dde3ea');
    const cGravel = new THREE.Color('#4d5354');

    const grassBase = era === 'past' ? cGrassPast : cGrassPresent;
    const tmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = getTerrainHeight(x, z, flags);
      posAttr.setY(i, y);

      const streamCut = getStreamDepth(x, z, flags);
      const onRoad = isOnCityRoad(x, z);
      const onPath = !onRoad && isOnWalkingPath(x, z);
      const inPark = isInPark(x, z);
      const inUrbanCore = x > -600 && x < 900 && z > -950 && z < 500;
      const inBaghestan = x < -120 && z > 120;

      if (streamCut > 0.45) {
        tmp.copy(cGravel);
      } else if (onRoad) {
        tmp.copy(cRoadUnder);
      } else if (inPark) {
        tmp.copy(grassBase);
        const tint = (Math.sin(x * 0.16) + Math.cos(z * 0.18)) * 0.04;
        tmp.offsetHSL(0, 0, tint);
      } else if (y > 5.0) {
        tmp.copy(cRock);
        tmp.offsetHSL(0, 0, Math.sin(x * 0.04 + z * 0.04) * 0.04);
        if (y > 26.0) {
          const snowBlend = Math.min(1, (y - 26.0) / 14.0);
          tmp.lerp(cSnowCap, snowBlend * 0.85);
        }
      } else if (onPath) {
        tmp.copy(cSidewalkUnder);
      } else if (inBaghestan) {
        tmp.copy(cOrchard);
        const tint = (Math.sin(x * 0.12) + Math.cos(z * 0.12)) * 0.035;
        tmp.offsetHSL(0, 0, tint);
      } else if (inUrbanCore) {
        tmp.copy(cUrbanLot);
        const tint = (Math.sin(x * 0.11) + Math.cos(z * 0.11)) * 0.025;
        tmp.offsetHSL(0, 0, tint);
      } else {
        tmp.copy(cOuterSteppe);
        const tint = (Math.sin(x * 0.08) + Math.cos(z * 0.09)) * 0.035;
        tmp.offsetHSL(0, 0, tint);
      }

      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }

    posAttr.needsUpdate = true;
    col.needsUpdate = true;
    terrainGeo.computeVertexNormals();
  };

  rebuildTerrainHeights('present', {
    BRIDGE_REPAIRED: false,
    WATER_CHANNEL_DIVERTED: false,
    HOUSE_STORM_SHUTTERED: false,
    LIGHTHOUSE_POWER_RESTORED: false,
    LIGHTHOUSE_RESONANCE_MODE: false,
    CHRONO_BEACON_MOVED: false,
    REGULATOR_ALIGNED: false,
    PRISM_INSTALLED: false,
    STRONGBOX_OPENED: false,
    FACILITY_UNLOCKED: false,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, materials.terrain);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // --- 3. HIDDEN OCEAN STUB & REAL QAZVIN WATERWAYS (ARNAZAK & BARAJIN RIVERS) ---
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(8, 8, 1, 1));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, materials.ocean);
  oceanMesh.position.set(0, -30, 0);
  oceanMesh.visible = false;
  worldGroup.add(oceanMesh);

  // Batch helper for clean terrain-conforming polyline ribbons
  const buildPolylineRibbonBatch = (
    items: Array<{ pts: Array<[number, number]>; halfWidth: number; bridge?: boolean }>,
    yLift: number,
    uvScaleU: number,
    uvScaleV: number,
    lateralOffset = 0,
    subdivideStep = 18,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vCount = 0;

    for (let itemIdx = 0; itemIdx < items.length; itemIdx++) {
      const it = items[itemIdx];
      const hw = it.halfWidth;
      const pts = it.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1];
        const bx = pts[i + 1][0], bz = pts[i + 1][1];
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 0.2) continue;
        const tx = (bx - ax) / segLen;
        const tz = (bz - az) / segLen;
        const nx = -tz;
        const nz = tx;
        const steps = Math.max(1, Math.ceil(segLen / subdivideStep));
        const baseVertex = vCount;

        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const cx = ax + (bx - ax) * frac + nx * lateralOffset;
          const cz = az + (bz - az) * frac + nz * lateralOffset;
          const lx = cx - nx * hw;
          const lz = cz - nz * hw;
          const rx = cx + nx * hw;
          const rz = cz + nz * hw;

          let ly = getTerrainHeight(lx, lz) + yLift;
          let ry = getTerrainHeight(rx, rz) + yLift;
          if (it.bridge) {
            ly += 0.22;
            ry += 0.22;
          }
          const bridgeDist = Math.hypot(cx - LANDMARKS.BRIDGE.x, cz - LANDMARKS.BRIDGE.z);
          if (bridgeDist < 12) {
            const deckY = getTerrainHeight(LANDMARKS.BRIDGE.x + 15, LANDMARKS.BRIDGE.z) + 0.35 + yLift;
            ly = Math.max(ly, deckY);
            ry = Math.max(ry, deckY);
          }

          positions.push(lx, ly, lz, rx, ry, rz);
          normals.push(0, 1, 0, 0, 1, 0);
          const vDist = (frac * segLen) / uvScaleV;
          uvs.push(0, vDist, (hw * 2) / uvScaleU, vDist);
          vCount += 2;
        }

        for (let s = 0; s < steps; s++) {
          const a = baseVertex + s * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return trackGeo(geo);
  };

  // Real Qazvin waterways ribbon batch
  const riverItems = QAZVIN_WATERWAYS.map((w) => ({
    pts: w.pts,
    halfWidth: w.hw * 0.85,
  }));
  const waterwaysGeo = buildPolylineRibbonBatch(riverItems, 0.25, 4, 8, 0, 20);
  const waterwaysMesh = new THREE.Mesh(waterwaysGeo, materials.streamWater);
  worldGroup.add(waterwaysMesh);

  // Interactive Arnazak Creek Mill diversion branch at LANDMARKS.SLUICE_MILL -> SUNKEN_STRONGBOX
  const makeStreamSegment = (ax: number, az: number, bx: number, bz: number, y: number, width: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const geo = trackGeo(new THREE.PlaneGeometry(width, len, 2, 8));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, materials.streamWater);
    mesh.position.set((ax + bx) * 0.5, y, (az + bz) * 0.5);
    mesh.rotation.y = Math.atan2(bx - ax, bz - az);
    worldGroup.add(mesh);
    return mesh;
  };
  const millY0 = getTerrainHeight(LANDMARKS.SLUICE_MILL.x, LANDMARKS.SLUICE_MILL.z);
  const streamLowerSouth = makeStreamSegment(
    LANDMARKS.SLUICE_MILL.x,
    LANDMARKS.SLUICE_MILL.z,
    LANDMARKS.SUNKEN_STRONGBOX.x,
    LANDMARKS.SUNKEN_STRONGBOX.z + 18,
    millY0 + 0.12,
    4.6,
  );
  const streamLowerWest = makeStreamSegment(
    LANDMARKS.SLUICE_MILL.x,
    LANDMARKS.SLUICE_MILL.z,
    LANDMARKS.SLUICE_MILL.x - 28,
    LANDMARKS.SLUICE_MILL.z + 14,
    millY0 + 0.12,
    4.0,
  );
  streamLowerWest.visible = false;

  // --- 4. CORE WORLD GROUPS & HELPERS ---
  physics.clear();

  const pastPropsGroup = new THREE.Group();
  const presentPropsGroup = new THREE.Group();
  worldGroup.add(pastPropsGroup);
  worldGroup.add(presentPropsGroup);

  const eraMaterialSwapTargets: Array<{ mesh: THREE.Mesh; pastMat: THREE.Material; presentMat: THREE.Material }> = [];
  const windowMeshes: THREE.Mesh[] = [];
  const cottageWindowMeshes: THREE.Mesh[] = [];
  const blinkingBeacons: THREE.Mesh[] = [];

  const addWindow = (parent: THREE.Group, x: number, y: number, z: number, rotY = 0, isCottage = false) => {
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 1.15, 0.14)), materials.iron);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 0.94)), materials.windowDarkPresent);
    pane.position.set(0, 0, 0.08);
    frame.add(pane);
    parent.add(frame);
    if (isCottage) cottageWindowMeshes.push(pane);
    else windowMeshes.push(pane);
  };

  const placeBuilding = (group: THREE.Group, x: number, z: number, rotY = 0, yOffset = 0, targetParent = worldGroup) => {
    const y = getTerrainHeight(x, z) + yOffset;
    group.position.set(x, y, z);
    group.rotation.y = rotY;
    targetParent.add(group);
    return y;
  };

  // --- 5. REAL QAZVIN STREETS, BOULEVARDS, ALLEYS, ROUNDABOUTS & PARKS (3,207 OSM ROADS) ---
  const mainRoads = QAZVIN_ROADS.filter((r) => r.kind === 'highway' || r.kind === 'boulevard' || r.kind === 'street');
  const minorRoads = QAZVIN_ROADS.filter((r) => r.kind === 'tertiary' || r.kind === 'alley');

  // 1996 Main Streets: Historic cobblestone / vintage macadam
  const pastMainGeo = buildPolylineRibbonBatch(
    mainRoads.map((r) => ({ pts: r.pts, halfWidth: r.hw, bridge: r.bridge })),
    0.045,
    4.2,
    4.2,
  );
  const pastMainMesh = new THREE.Mesh(pastMainGeo, materials.cobble);
  pastMainMesh.receiveShadow = true;
  pastPropsGroup.add(pastMainMesh);

  // 2026 Main Arterials: Dark asphalt highways/boulevards + raised curbed sidewalks
  const presentMainGeo = buildPolylineRibbonBatch(
    mainRoads.map((r) => ({ pts: r.pts, halfWidth: r.hw, bridge: r.bridge })),
    0.06,
    4.0,
    4.0,
  );
  const presentMainMesh = new THREE.Mesh(presentMainGeo, materials.asphaltRoad);
  presentMainMesh.receiveShadow = true;
  presentPropsGroup.add(presentMainMesh);

  const boulevardSidewalkItems = mainRoads.filter((r) => !r.bridge && r.kind !== 'highway');
  const swLGeo = buildPolylineRibbonBatch(
    boulevardSidewalkItems.map((r) => ({ pts: r.pts, halfWidth: 1.45 })),
    0.095,
    3.0,
    3.0,
    -4.45,
  );
  const swRGeo = buildPolylineRibbonBatch(
    boulevardSidewalkItems.map((r) => ({ pts: r.pts, halfWidth: 1.45 })),
    0.095,
    3.0,
    3.0,
    4.45,
  );
  const swCombined = trackGeo(mergeGeometries([swLGeo, swRGeo], false));
  swLGeo.dispose();
  swRGeo.dispose();
  const presentSidewalkMesh = new THREE.Mesh(swCombined, materials.sidewalk);
  presentSidewalkMesh.receiveShadow = true;
  presentPropsGroup.add(presentSidewalkMesh);

  // True 3D Extruded Qazvin Concrete Curbstones (جدول بتنی سه‌بعدی) with chamfered top & vertical street face
  const curbGeo3D = trackGeo(build3DCurbstoneExtrusion(boulevardSidewalkItems, [-3.02, 3.02], 14));
  const curbMesh = new THREE.Mesh(curbGeo3D, materials.curbstone);
  curbMesh.castShadow = quality === 'high' || quality === 'ultra';
  curbMesh.receiveShadow = true;
  worldGroup.add(curbMesh);

  const juyBoulevards = boulevardSidewalkItems.filter((r) => r.kind === 'boulevard' || r.kind === 'street').slice(0, 140);
  if (juyBoulevards.length > 0) {
    const juyLGeo = buildPolylineRibbonBatch(
      juyBoulevards.map((r) => ({ pts: r.pts, halfWidth: 0.26 })),
      0.085,
      1.5,
      4.0,
      -3.32,
    );
    const juyRGeo = buildPolylineRibbonBatch(
      juyBoulevards.map((r) => ({ pts: r.pts, halfWidth: 0.26 })),
      0.085,
      1.5,
      4.0,
      3.32,
    );
    const juyCombined = trackGeo(mergeGeometries([juyLGeo, juyRGeo], false));
    juyLGeo.dispose();
    juyRGeo.dispose();
    const juyMesh = new THREE.Mesh(juyCombined, materials.streamWater);
    worldGroup.add(juyMesh);
  }

  // All Real Qazvin Tertiary Streets & Historic Alleys (کوچه‌ها)
  const alleysGeo = buildPolylineRibbonBatch(
    minorRoads.map((r) => ({ pts: r.pts, halfWidth: r.hw, bridge: r.bridge })),
    0.04,
    3.6,
    3.6,
  );
  const alleysMesh = new THREE.Mesh(alleysGeo, materials.cobble);
  alleysMesh.receiveShadow = true;
  worldGroup.add(alleysMesh);

  // 30 Real Qazvin Roundabouts (میدان‌های واقعی شهر قزوین) with asphalt ring, landscaped island & centerpiece
  const rbPaveGeos: THREE.BufferGeometry[] = [];
  const rbIslandGeos: THREE.BufferGeometry[] = [];
  for (const rb of QAZVIN_ROUNDABOUTS) {
    const ry = getTerrainHeight(rb.x, rb.z);
    const paveRing = new THREE.RingGeometry(Math.max(1.8, rb.r - 2.6), rb.r + 4.4, 28);
    paveRing.rotateX(-Math.PI / 2);
    paveRing.translate(rb.x, ry + 0.065, rb.z);
    const ringPos = paveRing.attributes.position as THREE.BufferAttribute;
    const ringUv = paveRing.attributes.uv as THREE.BufferAttribute;
    for (let vi = 0; vi < ringPos.count; vi++) {
      ringUv.setXY(vi, ringPos.getX(vi) / 4.0, ringPos.getZ(vi) / 4.0);
    }
    ringUv.needsUpdate = true;
    rbPaveGeos.push(paveRing);

    const island = new THREE.CylinderGeometry(Math.max(2.0, rb.r - 1.2), Math.max(2.2, rb.r - 0.9), 0.36, 20);
    island.translate(rb.x, ry + 0.18, rb.z);
    rbIslandGeos.push(island);

    if (rb.name && rb.r >= 6.5) {
      const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.4, 1.8, 12)), materials.stone);
      ped.position.set(rb.x, ry + 1.0, rb.z);
      ped.castShadow = true;
      const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 3.6, 8)), materials.persianTile);
      spire.position.set(rb.x, ry + 3.6, rb.z);
      spire.castShadow = true;
      worldGroup.add(ped, spire);
    }
  }
  if (rbPaveGeos.length > 0) {
    const mergedPave = trackGeo(mergeGeometries(rbPaveGeos, false));
    rbPaveGeos.forEach((g) => g.dispose());
    const rbPaveMesh = new THREE.Mesh(mergedPave, materials.asphaltRoad);
    rbPaveMesh.receiveShadow = true;
    worldGroup.add(rbPaveMesh);
  }
  if (rbIslandGeos.length > 0) {
    const mergedIsl = trackGeo(mergeGeometries(rbIslandGeos, false));
    rbIslandGeos.forEach((g) => g.dispose());
    const rbIslMesh = new THREE.Mesh(mergedIsl, materials.grassPast);
    rbIslMesh.receiveShadow = true;
    worldGroup.add(rbIslMesh);
  }

  // Real Qazvin Park Lawns (82 OSM Parks: پارک ملت، پارک دهخدا، پارک هشت بهشت، لاله...)
  const parkLawnGeos: THREE.BufferGeometry[] = [];
  for (const pk of QAZVIN_PARKS) {
    if (pk.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(pk.pts[0][0] - pk.cx, -(pk.pts[0][1] - pk.cz));
    for (let i = 1; i < pk.pts.length; i++) {
      shape.lineTo(pk.pts[i][0] - pk.cx, -(pk.pts[i][1] - pk.cz));
    }
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const py = getTerrainHeight(pk.cx, pk.cz);
    g.translate(pk.cx, py + 0.03, pk.cz);
    parkLawnGeos.push(g);
  }
  if (parkLawnGeos.length > 0) {
    const mergedParks = trackGeo(mergeGeometries(parkLawnGeos, false));
    parkLawnGeos.forEach((g) => g.dispose());
    const parkMesh = new THREE.Mesh(mergedParks, materials.grassPast);
    parkMesh.receiveShadow = true;
    worldGroup.add(parkMesh);
  }

  // Traditional Qazvin Brick Vaulted Sabat Archways (ساباط) spanning historic Peyghambariyeh & Bazaar alleys
  const sabatPoints: Array<[number, number, number]> = [
    [-29, 44, 0.12],
    [-58, 36, 0.38],
    [22, 48, Math.PI / 2],
  ];
  for (const [sx, sz, sRot] of sabatPoints) {
    const sy = getTerrainHeight(sx, sz);
    const sabat = new THREE.Group();
    sabat.position.set(sx, sy, sz);
    sabat.rotation.y = sRot;
    for (const px of [-2.45, 2.45]) {
      const pier = new THREE.Mesh(makeTiledBoxGeo(0.75, 4.2, 3.6, 2.5), materials.brickPast);
      pier.position.set(px, 2.1, 0);
      pier.castShadow = true;
      sabat.add(pier);
    }
    const vault = new THREE.Mesh(makeTiledBoxGeo(5.65, 1.35, 3.6, 2.5), materials.brickPast);
    vault.position.set(0, 4.5, 0);
    vault.castShadow = true;
    const tileTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.35, 3.7)), materials.persianTile);
    tileTrim.position.set(0, 3.85, 0);
    sabat.add(vault, tileTrim);
    worldGroup.add(sabat);
  }

  // Real-world geometry-driven Road Surfacing: lane markings, zebra crossings, stop lines, roundabout rings & directional arrows
  const roadSurfacing = buildQazvinRoadSurfacing(trackGeo, trackMat);
  presentPropsGroup.add(roadSurfacing.whiteMesh, roadSurfacing.yellowMesh);

  // --- 6. QAZVIN HISTORIC & CULTURAL LANDMARKS ---

  // [1] SARDAR AB-ANBAR, TWIN WINDCATCHERS & QAZVIN BEACON TOWER (-48, -44)
  const lhGroup = new THREE.Group();
  const lhBaseY = getTerrainHeight(LANDMARKS.LIGHTHOUSE.x, LANDMARKS.LIGHTHOUSE.z);
  lhGroup.position.set(LANDMARKS.LIGHTHOUSE.x, lhBaseY, LANDMARKS.LIGHTHOUSE.z);
  worldGroup.add(lhGroup);

  const lhPlinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.2, 5.8, 1.4, 14)), materials.stone);
  lhPlinth.position.y = 0.7;
  lhPlinth.castShadow = true;
  lhPlinth.receiveShadow = true;
  lhGroup.add(lhPlinth);

  const lhTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.3, 3.6, 17, 18)), materials.lighthousePresent);
  lhTower.position.y = 9.5;
  lhTower.castShadow = true;
  lhTower.receiveShadow = true;
  lhGroup.add(lhTower);
  eraMaterialSwapTargets.push({ mesh: lhTower, pastMat: materials.lighthousePast, presentMat: materials.lighthousePresent });

  const lhDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 2.3, 0.3)), materials.woodPast);
  lhDoor.position.set(0, 2.4, 3.35);
  lhGroup.add(lhDoor);

  const lhGallery = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.25, 2.75, 0.7, 18)), materials.iron);
  lhGallery.position.y = 18.2;
  lhGallery.castShadow = true;
  lhGroup.add(lhGallery);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6)), materials.iron);
    post.position.set(Math.cos(a) * 3.0, 18.9, Math.sin(a) * 3.0);
    lhGroup.add(post);
  }
  const lhRail = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.0, 0.06, 6, 24)), materials.iron);
  lhRail.rotation.x = Math.PI / 2;
  lhRail.position.y = 19.35;
  lhGroup.add(lhRail);

  const lhGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#cce7f5',
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
    }),
  );
  const lhLanternGlass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.05, 2.05, 2.5, 16)), lhGlassMat);
  lhLanternGlass.position.y = 19.8;
  lhGroup.add(lhLanternGlass);

  const lhDome = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.55, 2.3, 16)), materials.persianTile);
  lhDome.position.y = 22.15;
  lhDome.castShadow = true;
  lhGroup.add(lhDome);

  const lhLensCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.88, 1)), materials.lanternGlow);
  lhLensCore.position.y = 19.8;
  lhGroup.add(lhLensCore);

  // Sardar Ab-Anbar Domed Cistern Annex & Twin Brick Windcatchers (آب‌انبار سردار و بادگیرها)
  const lhAnnex = new THREE.Mesh(makeTiledBoxGeo(6.4, 3.8, 5.4, 3.0), materials.brickPast);
  lhAnnex.position.set(5.4, 1.9, 1.4);
  lhAnnex.castShadow = true;
  lhAnnex.receiveShadow = true;
  lhGroup.add(lhAnnex);

  const abAnbarDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.35, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)), materials.brickPast);
  abAnbarDome.position.set(5.4, 3.7, 1.4);
  abAnbarDome.castShadow = true;
  lhGroup.add(abAnbarDome);

  const abAnbarFinial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.25, 0.9, 8)), materials.brass);
  abAnbarFinial.position.set(5.4, 7.2, 1.4);
  lhGroup.add(abAnbarFinial);

  const portalFrieze = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.8, 0.32)), materials.qajarGateTile);
  portalFrieze.position.set(5.4, 2.1, 4.15);
  lhGroup.add(portalFrieze);

  for (const bx of [3.3, 7.5]) {
    const badgir = new THREE.Mesh(makeTiledBoxGeo(1.15, 7.8, 1.15, 2.5), materials.brickPast);
    badgir.position.set(bx, 3.9, -0.8);
    badgir.castShadow = true;
    const badgirCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.32, 0.42, 1.32)), materials.qajarGateTile);
    badgirCap.position.set(bx, 7.9, -0.8);
    lhGroup.add(badgir, badgirCap);
  }

  const lighthouseBeamPivot = new THREE.Group();
  lighthouseBeamPivot.position.set(LANDMARKS.LIGHTHOUSE.x, lhBaseY + 19.8, LANDMARKS.LIGHTHOUSE.z);
  worldGroup.add(lighthouseBeamPivot);

  const beamConeGeo = trackGeo(new THREE.ConeGeometry(8.5, 84, 20, 1, true));
  beamConeGeo.translate(0, -42, 0);
  beamConeGeo.rotateX(Math.PI / 2);
  const beamCone1 = new THREE.Mesh(beamConeGeo, materials.beaconBeam);
  const beamCone2 = new THREE.Mesh(beamConeGeo, materials.beaconBeam);
  beamCone2.rotation.y = Math.PI;
  lighthouseBeamPivot.add(beamCone1, beamCone2);

  const lighthousePointLight = new THREE.PointLight('#ffdf94', 0, 64, 1.35);
  lighthouseBeamPivot.add(lighthousePointLight);

  physics.addBox({
    id: 'col_lighthouse',
    minX: LANDMARKS.LIGHTHOUSE.x - 3.6,
    maxX: LANDMARKS.LIGHTHOUSE.x + 3.6,
    minZ: LANDMARKS.LIGHTHOUSE.z - 3.6,
    maxZ: LANDMARKS.LIGHTHOUSE.z + 3.6,
    maxY: lhBaseY + 22,
    era: 'both',
  });
  physics.addBox({
    id: 'col_lh_annex',
    minX: LANDMARKS.LIGHTHOUSE.x + 2.3,
    maxX: LANDMARKS.LIGHTHOUSE.x + 7.7,
    minZ: LANDMARKS.LIGHTHOUSE.z - 0.8,
    maxZ: LANDMARKS.LIGHTHOUSE.z + 4.0,
    maxY: lhBaseY + 8,
    era: 'both',
  });

  // [2] ALI QAPU SAFAVID GATE (سردر عالی‌قاپو) spanning Sepah St with true Persian Pointed Ogee Arch
  const aliQapu = new THREE.Group();
  const aqY = placeBuilding(aliQapu, LANDMARKS.ALI_QAPU_GATE.x, LANDMARKS.ALI_QAPU_GATE.z, 0);
  const aqArchPortalGeo = trackGeo(buildPersianArchBlockGeo(12.8, 9.2, 3.6, 6.8, 6.2));
  const aqMainArch = new THREE.Mesh(aqArchPortalGeo, materials.brickPast);
  aqMainArch.castShadow = true;
  aqMainArch.receiveShadow = true;
  const aqFrieze = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.6, 1.45, 3.82)), materials.qajarGateTile);
  aqFrieze.position.set(0, 7.6, 0);
  const aqParapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.2, 0.55, 4.0)), materials.stone);
  aqParapet.position.set(0, 9.35, 0);
  aliQapu.add(aqMainArch, aqFrieze, aqParapet);
  for (const px of [-5.0, 5.0]) {
    const tilePanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 3.2, 3.74)), materials.qajarGateTile);
    tilePanel.position.set(px, 7.2, 0);
    aliQapu.add(tilePanel);
  }
  addWindow(aliQapu, 0, 7.1, 1.98, 0);
  addWindow(aliQapu, -2.5, 7.1, 1.98, 0);
  addWindow(aliQapu, 2.5, 7.1, 1.98, 0);
  physics.addBox({
    id: 'col_ali_qapu_L',
    minX: LANDMARKS.ALI_QAPU_GATE.x - 6.4,
    maxX: LANDMARKS.ALI_QAPU_GATE.x - 4.0,
    minZ: LANDMARKS.ALI_QAPU_GATE.z - 1.9,
    maxZ: LANDMARKS.ALI_QAPU_GATE.z + 1.9,
    maxY: aqY + 10,
    era: 'both',
  });
  physics.addBox({
    id: 'col_ali_qapu_R',
    minX: LANDMARKS.ALI_QAPU_GATE.x + 4.0,
    maxX: LANDMARKS.ALI_QAPU_GATE.x + 6.4,
    minZ: LANDMARKS.ALI_QAPU_GATE.z - 1.9,
    maxZ: LANDMARKS.ALI_QAPU_GATE.z + 1.9,
    maxY: aqY + 10,
    era: 'both',
  });

  // [2B] SA'D AL-SALTANEH CARAVANSERAI & CAFE (کاروانسرای سعدالسلطنه)
  // Interactive Cafe entrance pavilion at (-73, -44) -> door clear at (-73, -38.5)
  const saray = new THREE.Group();
  const sarayY = placeBuilding(saray, LANDMARKS.SAD_AL_SALTANEH.x, LANDMARKS.SAD_AL_SALTANEH.z + 1.4, 0);
  const sarayWall = new THREE.Mesh(makeTiledBoxGeo(9.8, 5.4, 5.6, 3.2), materials.brickPast);
  sarayWall.position.y = 2.7;
  sarayWall.castShadow = true;
  sarayWall.receiveShadow = true;
  const sarayFrieze = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.9, 0.9, 5.7)), materials.qajarGateTile);
  sarayFrieze.position.y = 5.0;
  const sarayPortal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 4.4, 0.6)), materials.qajarGateTile);
  sarayPortal.position.set(0, 2.2, -2.75);
  saray.add(sarayWall, sarayFrieze, sarayPortal);
  for (const dx of [-3.1, 0, 3.1]) {
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.35, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), materials.brickPast);
    dome.position.set(dx, 5.4, 0);
    dome.castShadow = true;
    saray.add(dome);
  }
  physics.addBox({
    id: 'col_sad_saray',
    minX: LANDMARKS.SAD_AL_SALTANEH.x - 4.9,
    maxX: LANDMARKS.SAD_AL_SALTANEH.x + 4.9,
    minZ: LANDMARKS.SAD_AL_SALTANEH.z - 1.5,
    maxZ: LANDMARKS.SAD_AL_SALTANEH.z + 4.3,
    maxY: sarayY + 7,
    era: 'both',
  });

  // Grand Historical Sa'd al-Saltaneh Qajar Courtyard & Chahar-Souk at real OSM footprint (-70.9, -3.7)
  const grandSaray = new THREE.Group();
  const gsX = -70.9;
  const gsZ = -3.7;
  const gsY = placeBuilding(grandSaray, gsX, gsZ, 0.05);
  const gsFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30.0, 0.14, 23.0)), materials.cobble);
  gsFloor.position.y = 0.07;
  gsFloor.receiveShadow = true;
  grandSaray.add(gsFloor);

  // Octagonal Stone & Turquoise Pool (حوض وسط سرای سعدالسلطنه)
  const gsPoolRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.5, 0.65, 8)), materials.qajarGateTile);
  gsPoolRim.position.set(0, 0.32, 0);
  const gsPoolWater = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.75, 2.75, 0.55, 8)), materials.streamWater);
  gsPoolWater.position.set(0, 0.38, 0);
  const gsFountain = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.45, 1.35, 10)), materials.stone);
  gsFountain.position.set(0, 0.72, 0);
  grandSaray.add(gsPoolRim, gsPoolWater, gsFountain);

  // 4 Brick Caravanserai Courtyard Arcade Wings with Bazaar Domes (North & South Wings leave a center archway opening)
  const wingSpecs: Array<[string, number, number, number, number]> = [
    ['W', -13.5, 0, 4.2, 23.0],
    ['E', 13.5, 0, 4.2, 23.0],
    ['NL', -7.8, -10.8, 8.6, 3.6],
    ['NR', 7.8, -10.8, 8.6, 3.6],
    ['S', 0, 10.8, 28.0, 3.8],
  ];
  for (const [wid, wx, wz, ww, wd] of wingSpecs) {
    const wing = new THREE.Mesh(makeTiledBoxGeo(ww, 5.2, wd, 3.2), materials.brickPast);
    wing.position.set(wx, 2.6, wz);
    wing.castShadow = true;
    wing.receiveShadow = true;
    const tileTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww + 0.12, 0.55, wd + 0.12)), materials.qajarGateTile);
    tileTrim.position.set(wx, 5.1, wz);
    grandSaray.add(wing, tileTrim);

    // Repeating mudbrick/kiln-brick roof vaults along the wing
    if (ww > wd) {
      for (let bx = -ww * 0.38; bx <= ww * 0.38; bx += 4.4) {
        const bDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), materials.brickPast);
        bDome.position.set(wx + bx, 5.25, wz);
        bDome.castShadow = true;
        grandSaray.add(bDome);
      }
    } else {
      for (let bz = -wd * 0.36; bz <= wd * 0.36; bz += 4.6) {
        const bDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), materials.brickPast);
        bDome.position.set(wx, 5.25, wz + bz);
        bDome.castShadow = true;
        grandSaray.add(bDome);
      }
    }

    physics.addBox({
      id: `col_gs_${wid}`,
      minX: gsX + wx - ww * 0.5,
      maxX: gsX + wx + ww * 0.5,
      minZ: gsZ + wz - wd * 0.5,
      maxZ: gsZ + wz + wd * 0.5,
      maxY: gsY + 7,
      era: 'both',
    });
  }
  // North Entrance Portal Arch + Chahar-Souk Central Vault Dome on South Gallery
  const gsNorthArch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 2.2, 3.8)), materials.qajarGateTile);
  gsNorthArch.position.set(0, 5.2, -10.8);
  const gsChaharDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), materials.brickPast);
  gsChaharDome.position.set(0, 5.5, 10.8);
  gsChaharDome.castShadow = true;
  const gsChaharCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.05, 1.3, 12)), materials.qajarGateTile);
  gsChaharCrown.position.set(0, 8.7, 10.8);
  grandSaray.add(gsNorthArch, gsChaharDome, gsChaharCrown);

  // [2F] KANTUR RUSSIAN ORTHODOX CHURCH (کلیسای کانتور قزوین - ۱۹۰۵ میلادی) at (120, -15)
  const kanturX = 120;
  const kanturZ = -15;
  const kanturGroup = new THREE.Group();
  const kanturY = placeBuilding(kanturGroup, kanturX, kanturZ, 0);
  const kPlinth = new THREE.Mesh(makeTiledBoxGeo(9.4, 0.7, 11.4, 3.0), materials.stone);
  kPlinth.position.y = 0.35;
  kPlinth.receiveShadow = true;
  // Cruciform red kiln-brick main nave + transept
  const kNave = new THREE.Mesh(makeTiledBoxGeo(5.2, 5.4, 9.2, 3.0), materials.kanturBrick);
  kNave.position.set(0, 3.4, 0);
  kNave.castShadow = true;
  kNave.receiveShadow = true;
  const kTransept = new THREE.Mesh(makeTiledBoxGeo(8.2, 5.0, 4.4, 3.0), materials.kanturBrick);
  kTransept.position.set(0, 3.2, 0.6);
  kTransept.castShadow = true;
  // Semi-circular East Apse
  const kApse = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 4.5, 14)), materials.kanturBrick);
  kApse.position.set(0, 2.95, 4.9);
  kApse.castShadow = true;
  const kApseRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.3, 1.6, 14)), materials.roofSlate);
  kApseRoof.position.set(0, 5.95, 4.9);
  // Central onion/conical cupola drum
  const kDrum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.55, 2.4, 12)), materials.kanturBrick);
  kDrum.position.set(0, 7.0, 0.5);
  kDrum.castShadow = true;
  const kOnion = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.55, 14, 10)), materials.roofSlate);
  kOnion.position.set(0, 8.6, 0.5);
  const kOnionSpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.05, 1.8, 12)), materials.roofSlate);
  kOnionSpire.position.set(0, 10.1, 0.5);
  // 3-story West Bell Tower (~11m tall)
  const kBellTower = new THREE.Mesh(makeTiledBoxGeo(2.8, 9.6, 2.8, 3.0), materials.kanturBrick);
  kBellTower.position.set(0, 5.5, -4.4);
  kBellTower.castShadow = true;
  const kBellRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.1, 3.4, 8)), materials.roofSlate);
  kBellRoof.position.set(0, 11.9, -4.4);
  kBellRoof.castShadow = true;
  const kCross1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.4, 0.14)), materials.brass);
  kCross1.position.set(0, 14.1, -4.4);
  const kCrossBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.14, 0.14)), materials.brass);
  kCrossBar.position.set(0, 14.4, -4.4);
  kanturGroup.add(kPlinth, kNave, kTransept, kApse, kApseRoof, kDrum, kOnion, kOnionSpire, kBellTower, kBellRoof, kCross1, kCrossBar);
  physics.addBox({
    id: 'col_kantur_church',
    minX: kanturX - 4.7,
    maxX: kanturX + 4.7,
    minZ: kanturZ - 5.9,
    maxZ: kanturZ + 6.4,
    maxY: kanturY + 14,
    era: 'both',
  });

  // [2C] MASJED-E JAMEH ATIGH (مسجد جامع عتیق قزوین) at (4, 49.5)
  const masjed = new THREE.Group();
  const mjY = placeBuilding(masjed, LANDMARKS.HARBOR_PIER.x, LANDMARKS.HARBOR_PIER.z + 3.5, 0);
  const mjBase = new THREE.Mesh(makeTiledBoxGeo(16.0, 5.8, 9.2, 3.5), materials.brickPast);
  mjBase.position.y = 2.9;
  mjBase.castShadow = true;
  mjBase.receiveShadow = true;
  const mjIwan = new THREE.Mesh(makeTiledBoxGeo(6.4, 8.2, 2.2, 3.0), materials.persianTile);
  mjIwan.position.set(0, 4.1, -4.3);
  mjIwan.castShadow = true;
  const mjDomeDrum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.5, 3.7, 2.4, 18)), materials.persianTile);
  mjDomeDrum.position.set(0, 7.0, 0.8);
  const mjDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.65, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), materials.persianTile);
  mjDome.position.set(0, 8.2, 0.8);
  mjDome.castShadow = true;
  const mjFinial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 1.8, 8)), materials.brass);
  mjFinial.position.set(0, 12.6, 0.8);
  masjed.add(mjBase, mjIwan, mjDomeDrum, mjDome, mjFinial);
  for (const mx of [-4.2, 4.2]) {
    const minaret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.82, 13.5, 14)), materials.persianTile);
    minaret.position.set(mx, 6.75, -4.1);
    minaret.castShadow = true;
    const minCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.85, 1.4, 12)), materials.brass);
    minCap.position.set(mx, 14.1, -4.1);
    masjed.add(minaret, minCap);
  }
  physics.addBox({
    id: 'col_masjed_jameh',
    minX: LANDMARKS.HARBOR_PIER.x - 8.1,
    maxX: LANDMARKS.HARBOR_PIER.x + 8.1,
    minZ: LANDMARKS.HARBOR_PIER.z - 1.2,
    maxZ: LANDMARKS.HARBOR_PIER.z + 8.2,
    maxY: mjY + 15,
    era: 'both',
  });

  // [2D] DARB-E KOUSHK GATE (-64, -260) & TEHRAN QADIM GATE (209, 253) with Real Persian Ogee Arches & Haft-Rangi Tilework
  const buildCityGate = (id: string, x: number, z: number, rotY: number, tripleArch = false) => {
    const g = new THREE.Group();
    const gy = placeBuilding(g, x, z, rotY);
    const outerSpan = tripleArch ? 5.4 : 3.8;
    const archSpanGeo = trackGeo(buildPersianArchBlockGeo(outerSpan * 2 + 2.2, 6.8, 2.3, outerSpan * 1.35, 5.1));
    const archBody = new THREE.Mesh(archSpanGeo, materials.brickPast);
    archBody.castShadow = true;
    archBody.receiveShadow = true;
    const spanFrieze = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(outerSpan * 2 + 2.25, 1.35, 2.42)), materials.qajarGateTile);
    spanFrieze.position.set(0, 5.95, 0);
    const crownBrick = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(outerSpan * 2 + 2.4, 0.55, 2.55)), materials.brickPast);
    crownBrick.position.set(0, 7.05, 0);
    g.add(archBody, spanFrieze, crownBrick);
    for (const px of [-outerSpan, outerSpan]) {
      const tileBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.05, 1.6, 8)), materials.qajarGateTile);
      tileBand.position.set(px, 6.2, 0);
      const pin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.46, 3.2, 10)), materials.qajarGateTile);
      pin.position.set(px, 8.4, 0);
      const pinCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.45, 0.9, 10)), materials.brass);
      pinCap.position.set(px, 10.4, 0);
      g.add(tileBand, pin, pinCap);
    }
    if (tripleArch) {
      for (const ix of [-2.4, 2.4]) {
        const innerPier = new THREE.Mesh(makeTiledBoxGeo(1.3, 5.2, 2.1, 2.5), materials.brickPast);
        innerPier.position.set(ix, 2.6, 0);
        innerPier.castShadow = true;
        g.add(innerPier);
      }
    }
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    for (const side of [-1, 1]) {
      const px = x + side * outerSpan * cosR;
      const pz = z - side * outerSpan * sinR;
      physics.addBox({
        id: `${id}_${side > 0 ? 'R' : 'L'}`,
        minX: px - 1.2,
        maxX: px + 1.2,
        minZ: pz - 1.2,
        maxZ: pz + 1.2,
        maxY: gy + 10,
        era: 'both',
      });
    }
  };
  buildCityGate('col_darb_koushk', LANDMARKS.DARB_KOUSHK_GATE.x, LANDMARKS.DARB_KOUSHK_GATE.z, Math.PI / 2, false);
  buildCityGate('col_tehran_qadim', LANDMARKS.TEHRAN_QADIM_GATE.x, LANDMARKS.TEHRAN_QADIM_GATE.z, 0, true);

  // [2E] HAMAM QAJAR HISTORIC BATHHOUSE (حمام قجر) at (-10, -6.8)
  const boathouse = new THREE.Group();
  const bhY = placeBuilding(boathouse, LANDMARKS.BOATHOUSE.x, LANDMARKS.BOATHOUSE.z - 0.8, 0);
  const bhWalls = new THREE.Mesh(makeTiledBoxGeo(7.0, 3.4, 4.6, 3.2), materials.brickPast);
  bhWalls.position.y = 1.7;
  bhWalls.castShadow = true;
  bhWalls.receiveShadow = true;
  eraMaterialSwapTargets.push({ mesh: bhWalls, pastMat: materials.brickPast, presentMat: materials.brickPresent });
  const bhPortal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 3.2, 0.45)), materials.persianTile);
  bhPortal.position.set(0, 1.6, 2.35);
  boathouse.add(bhWalls, bhPortal);
  for (const [dx, dz, dr] of [[-1.9, -0.6, 1.05], [0, 0.2, 1.35], [1.9, -0.6, 1.05]]) {
    const hDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(dr, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), materials.brickPast);
    hDome.position.set(dx, 3.4, dz);
    hDome.castShadow = true;
    boathouse.add(hDome);
  }
  physics.addBox({
    id: 'col_boathouse',
    minX: LANDMARKS.BOATHOUSE.x - 3.6,
    maxX: LANDMARKS.BOATHOUSE.x + 3.6,
    minZ: LANDMARKS.BOATHOUSE.z - 3.2,
    maxZ: LANDMARKS.BOATHOUSE.z + 1.6,
    maxY: bhY + 5.5,
    era: 'both',
  });

  // [3] HARBORMASTER'S HERITAGE MANOR (20, 6) - Butterfly Effect Two-State Roof + Windows
  const cottageGroup = new THREE.Group();
  const cotY = placeBuilding(cottageGroup, LANDMARKS.HARBORMASTER_HOUSE.x, LANDMARKS.HARBORMASTER_HOUSE.z, -0.35);
  const cotFoundation = new THREE.Mesh(makeTiledBoxGeo(7.4, 0.8, 6.4, 3.0), materials.stone);
  cotFoundation.position.y = 0.4;
  cotFoundation.receiveShadow = true;
  const cotWalls = new THREE.Mesh(makeTiledBoxGeo(6.8, 3.6, 5.8, 3.2), materials.brickPresent);
  cotWalls.position.y = 2.5;
  cotWalls.castShadow = true;
  cotWalls.receiveShadow = true;
  eraMaterialSwapTargets.push({ mesh: cotWalls, pastMat: materials.brickPast, presentMat: materials.brickPresent });
  const cotChimney = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 6.0, 0.95)), materials.stone);
  cotChimney.position.set(-2.2, 3.4, -1.6);
  cotChimney.castShadow = true;
  const cotPorch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.3, 2.0)), materials.woodPast);
  cotPorch.position.set(0, 0.55, 3.7);
  const cotDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 2.2, 0.18)), materials.woodPast);
  cotDoor.position.set(0, 1.8, 2.92);
  cottageGroup.add(cotFoundation, cotWalls, cotChimney, cotPorch, cotDoor);

  addWindow(cottageGroup, -1.8, 2.4, 2.92, 0, true);
  addWindow(cottageGroup, 1.8, 2.4, 2.92, 0, true);
  addWindow(cottageGroup, 3.42, 2.4, 0, Math.PI / 2, true);

  const cotIntactRoof = new THREE.Group();
  const cotRoofMesh = new THREE.Mesh(makeGableRoofGeo(7.5, 2.5, 6.5), materials.roofTerracotta);
  cotRoofMesh.position.y = 4.3;
  cotRoofMesh.castShadow = true;
  const cotShutters1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 1.25, 0.16)), materials.iron);
  cotShutters1.position.set(1.8, 2.4, 2.98);
  const cotShutters2 = cotShutters1.clone();
  cotShutters2.position.set(-1.8, 2.4, 2.98);
  cotIntactRoof.add(cotRoofMesh, cotShutters1, cotShutters2);
  cottageGroup.add(cotIntactRoof);

  const cotRuinedRoof = new THREE.Group();
  const brokenBeam1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.25, 0.32)), materials.woodPresent);
  brokenBeam1.position.set(0, 4.35, 0.5);
  brokenBeam1.rotation.z = 0.24;
  const brokenBeam2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.25, 0.32)), materials.woodPresent);
  brokenBeam2.position.set(0.4, 4.25, -1.2);
  brokenBeam2.rotation.z = -0.2;
  cotRuinedRoof.add(brokenBeam1, brokenBeam2);
  cottageGroup.add(cotRuinedRoof);

  physics.addBox({
    id: 'col_cottage',
    minX: LANDMARKS.HARBORMASTER_HOUSE.x - 3.6,
    maxX: LANDMARKS.HARBORMASTER_HOUSE.x + 3.6,
    minZ: LANDMARKS.HARBORMASTER_HOUSE.z - 3.1,
    maxZ: LANDMARKS.HARBORMASTER_HOUSE.z + 3.1,
    maxY: cotY + 7,
    era: 'both',
  });

  // [4] CHRONOS RESEARCH STATION (34, -32) — Expands with a Modern Glass Wing in 2026!
  const labGroup = new THREE.Group();
  const labY = placeBuilding(labGroup, LANDMARKS.RESEARCH_STATION.x, LANDMARKS.RESEARCH_STATION.z, -0.5);
  const labDeck = new THREE.Mesh(makeTiledBoxGeo(8.2, 0.7, 6.4, 3.0), materials.stone);
  labDeck.position.y = 0.35;
  const labBody = new THREE.Mesh(makeTiledBoxGeo(7.4, 3.3, 5.4, 3.5), materials.corrugatedMetal);
  labBody.position.y = 2.3;
  labBody.castShadow = true;
  labBody.receiveShadow = true;
  const labRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.0, 0.25, 6.1)), materials.iron);
  labRoof.position.y = 4.05;
  labRoof.rotation.z = 0.05;
  labRoof.castShadow = true;
  const labMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 6.8, 8)), materials.iron);
  labMast.position.set(-2.4, 5.8, -1.5);
  const labDish = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.15, 0.6, 12)), materials.brass);
  labDish.position.set(-2.4, 8.9, -1.2);
  labDish.rotation.x = Math.PI / 3;
  const labGenerator = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.3, 1.2)), materials.iron);
  labGenerator.position.set(4.5, 0.9, 0);
  labGroup.add(labDeck, labBody, labRoof, labMast, labDish, labGenerator);
  addWindow(labGroup, 0, 2.3, 2.72, 0);
  addWindow(labGroup, -2.0, 2.3, 2.72, 0);

  // 2026 Modern Glass Laboratory Upper Expansion
  const labModernWing = new THREE.Mesh(makeTiledBoxGeo(5.2, 4.2, 4.4, 4.0), materials.glassModern);
  labModernWing.position.set(-0.6, 6.1, 0);
  labModernWing.castShadow = true;
  labModernWing.rotation.y = -0.5;
  const labModernRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.35, 4.8)), materials.concreteModern);
  labModernRoof.position.set(-0.6, 8.35, 0);
  labModernRoof.rotation.y = -0.5;
  const labWingAnchor = new THREE.Group();
  labWingAnchor.position.set(LANDMARKS.RESEARCH_STATION.x, labY, LANDMARKS.RESEARCH_STATION.z);
  labWingAnchor.add(labModernWing, labModernRoof);
  presentPropsGroup.add(labWingAnchor);

  physics.addBox({
    id: 'col_lab',
    minX: LANDMARKS.RESEARCH_STATION.x - 4.0,
    maxX: LANDMARKS.RESEARCH_STATION.x + 4.0,
    minZ: LANDMARKS.RESEARCH_STATION.z - 3.2,
    maxZ: LANDMARKS.RESEARCH_STATION.z + 3.2,
    maxY: labY + 9,
    era: 'both',
  });

  // [5] BLACKSMITH & MARINE WORKSHOP (-12, 8)
  const wsGroup = new THREE.Group();
  const wsY = placeBuilding(wsGroup, LANDMARKS.WORKSHOP.x, LANDMARKS.WORKSHOP.z, 0.25);
  const wsBase = new THREE.Mesh(makeTiledBoxGeo(7.0, 0.5, 5.6, 3.0), materials.stone);
  wsBase.position.y = 0.25;
  const wsWalls = new THREE.Mesh(makeTiledBoxGeo(6.4, 3.2, 5.0, 3.2), materials.brickPresent);
  wsWalls.position.y = 2.0;
  wsWalls.castShadow = true;
  eraMaterialSwapTargets.push({ mesh: wsWalls, pastMat: materials.brickPast, presentMat: materials.brickPresent });
  const wsRoof = new THREE.Mesh(makeGableRoofGeo(7.0, 2.1, 5.6), materials.roofSlate);
  wsRoof.position.y = 3.6;
  wsRoof.castShadow = true;
  const wsForge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 5.1, 1.4)), materials.stone);
  wsForge.position.set(-3.1, 2.55, -1.6);
  const wsAnvil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.7, 0.5)), materials.iron);
  wsAnvil.position.set(1.8, 0.8, 3.2);
  wsGroup.add(wsBase, wsWalls, wsRoof, wsForge, wsAnvil);
  addWindow(wsGroup, 1.5, 2.1, 2.52, 0);
  physics.addBox({
    id: 'col_workshop',
    minX: LANDMARKS.WORKSHOP.x - 3.5,
    maxX: LANDMARKS.WORKSHOP.x + 3.5,
    minZ: LANDMARKS.WORKSHOP.z - 2.9,
    maxZ: LANDMARKS.WORKSHOP.z + 2.9,
    maxY: wsY + 6,
    era: 'both',
  });

  // [6] SABZEH MEYDAN PLAZA & CHEHEL SOTOUN PAVILION (سبزه‌میدان و عمارت چهل‌ستون کلاه‌فرنگی)
  const sqGroup = new THREE.Group();
  placeBuilding(sqGroup, LANDMARKS.VILLAGE_SQUARE.x, LANDMARKS.VILLAGE_SQUARE.z, 0);
  const sqPlaza = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.6, 9.9, 0.18, 28)), materials.cobble);
  sqPlaza.position.y = 0.09;
  sqPlaza.receiveShadow = true;
  eraMaterialSwapTargets.push({ mesh: sqPlaza, pastMat: materials.cobble, presentMat: materials.sidewalk });

  // Turquoise-tiled octagonal Howz reflection pool at east flank (+6.8, -1.5)
  const poolRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.35, 2.5, 0.55, 8)), materials.qajarGateTile);
  poolRim.position.set(6.8, 0.28, -1.5);
  const poolWater = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.95, 1.95, 0.45, 8)), materials.streamWater);
  poolWater.position.set(6.8, 0.34, -1.5);
  const sqWellRoof = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 10, 8)), materials.brass);
  sqWellRoof.position.set(6.8, 0.85, -1.5);
  const sqNoticeBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 1.4, 0.18)), materials.woodPast);
  sqNoticeBoard.position.set(-5.6, 1.4, 3.8);
  sqNoticeBoard.rotation.y = 0.6;
  sqGroup.add(sqPlaza, poolRim, poolWater, sqWellRoof, sqNoticeBoard);

  // Authentic Two-Story Safavid Chehel Sotoun Pavilion at real OSM garden site (-1.9, 2.9)
  const chehelGroup = new THREE.Group();
  const csX = -1.9;
  const csZ = 2.9;
  const csY = placeBuilding(chehelGroup, csX, csZ, 0);
  const csBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.65, 8)), materials.stone);
  csBase.position.y = 0.32;
  csBase.receiveShadow = true;
  const csLowerCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.4, 2.4, 3.4, 8)), materials.brickPast);
  csLowerCore.position.y = 2.3;
  csLowerCore.castShadow = true;
  const csUpperGallery = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.2, 2.7, 8)), materials.brickPast);
  csUpperGallery.position.y = 5.3;
  csUpperGallery.castShadow = true;
  const csTileFrieze = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.3, 3.3, 0.72, 8)), materials.qajarGateTile);
  csTileFrieze.position.y = 6.65;
  const csRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.9, 2.25, 8)), materials.roofTerracotta);
  csRoof.position.y = 8.1;
  csRoof.castShadow = true;
  const csFinial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.18, 1.2, 8)), materials.brass);
  csFinial.position.y = 9.6;
  chehelGroup.add(csBase, csLowerCore, csUpperGallery, csTileFrieze, csRoof, csFinial);
  for (let pi = 0; pi < 8; pi++) {
    const a = (pi / 8) * Math.PI * 2 + Math.PI / 8;
    const wCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 3.45, 8)), materials.woodPast);
    wCol.position.set(Math.cos(a) * 3.7, 2.3, Math.sin(a) * 3.7);
    chehelGroup.add(wCol);
  }
  physics.addBox({
    id: 'col_chehel_sotoun',
    minX: csX - 4.1,
    maxX: csX + 4.1,
    minZ: csZ - 4.1,
    maxZ: csZ + 4.1,
    maxY: csY + 10,
    era: 'both',
  });

  // [7] POL-E NAVVAB ARNAZAK BRIDGE (-245, -54)
  const bridgeGroup = new THREE.Group();
  const bridgeBaseY = getTerrainHeight(LANDMARKS.BRIDGE.x + 15, LANDMARKS.BRIDGE.z);
  bridgeGroup.position.set(LANDMARKS.BRIDGE.x, bridgeBaseY + 0.35, LANDMARKS.BRIDGE.z);
  worldGroup.add(bridgeGroup);

  const abutmentW = new THREE.Mesh(makeTiledBoxGeo(3.2, 4.4, 6.2, 3.0), materials.stone);
  abutmentW.position.set(-7.6, -1.6, 0);
  abutmentW.castShadow = true;
  abutmentW.receiveShadow = true;
  const abutmentE = abutmentW.clone();
  abutmentE.position.set(7.6, -1.6, 0);
  bridgeGroup.add(abutmentW, abutmentE);

  const bridgeIntactGroup = new THREE.Group();
  const bridgeDeck = new THREE.Mesh(makeTiledBoxGeo(13.8, 0.42, 5.4, 3.0), materials.woodPast);
  bridgeDeck.position.y = 0.1;
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridgeIntactGroup.add(bridgeDeck);
  for (const rz of [-2.4, 2.4]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.8, 0.14, 0.14)), materials.woodPast);
    rail.position.set(0, 1.05, rz);
    bridgeIntactGroup.add(rail);
    for (let rx = -6; rx <= 6; rx += 2.4) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.0, 0.18)), materials.iron);
      post.position.set(rx, 0.6, rz);
      bridgeIntactGroup.add(post);
    }
  }
  bridgeGroup.add(bridgeIntactGroup);

  const bridgeBrokenGroup = new THREE.Group();
  const stub1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.1, 0.3, 4.2)), materials.woodPresent);
  stub1.position.set(-4.8, -0.05, 0);
  stub1.rotation.z = -0.25;
  const stub2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.3, 4.2)), materials.woodPresent);
  stub2.position.set(4.9, -0.1, 0);
  stub2.rotation.z = 0.28;
  bridgeBrokenGroup.add(stub1, stub2);
  bridgeGroup.add(bridgeBrokenGroup);

  physics.addBox({
    id: 'col_bridge_gap',
    minX: LANDMARKS.BRIDGE.x - 4.2,
    maxX: LANDMARKS.BRIDGE.x + 4.2,
    minZ: LANDMARKS.BRIDGE.z - 3.2,
    maxZ: LANDMARKS.BRIDGE.z + 3.2,
    maxY: bridgeBaseY + 10,
    era: 'both',
    active: true,
  });

  // [8] QANAT SLUICE MILL HOUSE (-20, 14) — Body positioned on west bank clear of Molavi intersection
  const millGroup = new THREE.Group();
  const millY = placeBuilding(millGroup, LANDMARKS.SLUICE_MILL.x, LANDMARKS.SLUICE_MILL.z, 0);
  const millBody = new THREE.Mesh(makeTiledBoxGeo(4.2, 3.6, 4.2, 3.0), materials.brickPast);
  millBody.position.set(-4.2, 1.8, 0);
  millBody.castShadow = true;
  const millRoof = new THREE.Mesh(makeGableRoofGeo(4.7, 1.7, 4.7), materials.roofTerracotta);
  millRoof.position.set(-4.2, 3.6, 0);
  const sluiceWheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 1.6, 0.7, 12)), materials.woodPast);
  sluiceWheel.rotation.z = Math.PI / 2;
  sluiceWheel.position.set(-1.3, 1.4, 0);
  const sluiceGatePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 1.6, 0.25)), materials.iron);
  sluiceGatePlate.position.set(-2.2, 0.7, 0);
  millGroup.add(millBody, millRoof, sluiceWheel, sluiceGatePlate);
  physics.addBox({
    id: 'col_mill',
    minX: LANDMARKS.SLUICE_MILL.x - 6.4,
    maxX: LANDMARKS.SLUICE_MILL.x - 2.0,
    minZ: LANDMARKS.SLUICE_MILL.z - 2.2,
    maxZ: LANDMARKS.SLUICE_MILL.z + 2.2,
    maxY: millY + 6,
    era: 'both',
  });

  // [9] ABANDONED FISHERMAN'S HUT (38, 24)
  const hutGroup = new THREE.Group();
  const hutY = placeBuilding(hutGroup, LANDMARKS.FISHERMAN_HUT.x, LANDMARKS.FISHERMAN_HUT.z, -0.4);
  const hutBody = new THREE.Mesh(makeTiledBoxGeo(4.2, 2.7, 3.6, 3.0), materials.woodPresent);
  hutBody.position.y = 1.35;
  hutBody.castShadow = true;
  eraMaterialSwapTargets.push({ mesh: hutBody, pastMat: materials.woodPast, presentMat: materials.woodPresent });
  const hutRoof = new THREE.Mesh(makeGableRoofGeo(4.7, 1.5, 4.1), materials.roofSlate);
  hutRoof.position.y = 2.7;
  hutGroup.add(hutBody, hutRoof);
  addWindow(hutGroup, 0, 1.5, 1.82, 0);
  physics.addBox({
    id: 'col_hut',
    minX: LANDMARKS.FISHERMAN_HUT.x - 2.2,
    maxX: LANDMARKS.FISHERMAN_HUT.x + 2.2,
    minZ: LANDMARKS.FISHERMAN_HUT.z - 2.0,
    maxZ: LANDMARKS.FISHERMAN_HUT.z + 2.0,
    maxY: hutY + 5,
    era: 'both',
  });

  // [10] EMARAT-E BALADIYEH (عمارت بلدیه / شهرداری تاریخی قزوین) at (78, -46)
  // 1996: Grand intact 1920s Qazvin Baladiyeh Municipal Mansion with 6-column southern portico & clocktower
  // 2026: Partially ruined historic monument under restoration with hazard barriers
  const clockTowerPos = LANDMARKS.CHAPEL_RUIN;
  const clockY = getTerrainHeight(clockTowerPos.x, clockTowerPos.z);

  const civicPast = new THREE.Group();
  civicPast.position.set(clockTowerPos.x, clockY, clockTowerPos.z);
  const civicHallBody = new THREE.Mesh(makeTiledBoxGeo(9.4, 7.2, 7.2, 3.5), materials.brickPast);
  civicHallBody.position.set(0, 3.6, 0.6);
  civicHallBody.castShadow = true;
  civicHallBody.receiveShadow = true;
  const civicRoof = new THREE.Mesh(makeGableRoofGeo(10.0, 2.6, 7.8), materials.roofTerracotta);
  civicRoof.position.set(0, 7.2, 0.6);
  civicRoof.castShadow = true;
  // 6 Authentic Cylindrical Portico Columns on Southern Veranda (+Z)
  const balPorticoFloor = new THREE.Mesh(makeTiledBoxGeo(9.4, 0.45, 2.2, 3.0), materials.stone);
  balPorticoFloor.position.set(0, 0.22, 4.9);
  const balPorticoRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.45, 2.3)), materials.stone);
  balPorticoRoof.position.set(0, 4.2, 4.9);
  civicPast.add(balPorticoFloor, balPorticoRoof);
  for (let ci = 0; ci < 6; ci++) {
    const cx = -3.8 + ci * 1.52;
    const colBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.4, 0.46)), materials.stone);
    colBase.position.set(cx, 0.65, 5.65);
    const colShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 3.1, 10)), materials.stone);
    colShaft.position.set(cx, 2.4, 5.65);
    colShaft.castShadow = true;
    const colCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.24, 0.44)), materials.stone);
    colCap.position.set(cx, 4.02, 5.65);
    civicPast.add(colBase, colShaft, colCap);
  }
  const ctTower = new THREE.Mesh(makeTiledBoxGeo(3.6, 13.5, 3.6, 3.2), materials.brickPast);
  ctTower.position.set(0, 6.75, -3.2);
  ctTower.castShadow = true;
  const ctSpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.6, 4.2, 4)), materials.roofSlate);
  ctSpire.position.set(0, 15.6, -3.2);
  ctSpire.rotation.y = Math.PI / 4;
  ctSpire.castShadow = true;
  const ctClockDial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 0.25, 18)), materials.lanternGlow);
  ctClockDial.rotation.x = Math.PI / 2;
  ctClockDial.position.set(0, 11.4, -1.35);
  const ctClockRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.08, 0.1, 8, 20)), materials.brass);
  ctClockRim.position.set(0, 11.4, -1.25);
  const ctDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 3.1, 0.25)), materials.woodPast);
  ctDoor.position.set(0, 1.55, 4.22);
  const ctBell = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.62, 0.9, 10)), materials.brass);
  ctBell.position.set(0, 13.8, -3.2);
  civicPast.add(civicHallBody, civicRoof, ctTower, ctSpire, ctClockDial, ctClockRim, ctDoor, ctBell);
  for (const wx of [-2.8, 2.8]) {
    addWindow(civicPast, wx, 2.4, 4.24, 0);
    addWindow(civicPast, wx, 5.4, 4.24, 0);
  }
  pastPropsGroup.add(civicPast);

  const civicPresentRuin = new THREE.Group();
  civicPresentRuin.position.set(clockTowerPos.x, clockY, clockTowerPos.z);
  const crWallL = new THREE.Mesh(makeTiledBoxGeo(1.3, 4.4, 7.2, 3.0), materials.brickPresent);
  crWallL.position.set(-3.9, 2.2, 0.8);
  crWallL.castShadow = true;
  const crWallR = new THREE.Mesh(makeTiledBoxGeo(1.3, 3.2, 7.0, 3.0), materials.brickPresent);
  crWallR.position.set(3.9, 1.6, 0.8);
  crWallR.castShadow = true;
  const crTowerStump = new THREE.Mesh(makeTiledBoxGeo(3.6, 7.2, 3.6, 3.2), materials.brickPresent);
  crTowerStump.position.set(0, 3.6, -3.2);
  crTowerStump.castShadow = true;
  const crFallenBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.35, 0.45)), materials.woodPresent);
  crFallenBeam.position.set(-0.6, 1.2, 1.2);
  crFallenBeam.rotation.set(0.2, 0.45, -0.35);
  const crRubble1 = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.05, 0)), materials.brickPresent);
  crRubble1.position.set(1.2, 0.6, 0.4);
  crRubble1.scale.set(1.5, 0.65, 1.1);
  const crRubble2 = crRubble1.clone();
  crRubble2.position.set(-1.6, 0.55, 2.2);
  const crBellFallen = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.62, 0.9, 10)), materials.iron);
  crBellFallen.position.set(0.5, 0.5, 3.2);
  crBellFallen.rotation.set(1.2, 0.4, 0.5);
  const crBarrier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.95, 0.25)), materials.hazardStripe);
  crBarrier.position.set(0, 0.48, 5.4);
  civicPresentRuin.add(crWallL, crWallR, crTowerStump, crFallenBeam, crRubble1, crRubble2, crBellFallen, crBarrier);
  presentPropsGroup.add(civicPresentRuin);

  physics.addBox({
    id: 'col_chapel',
    minX: clockTowerPos.x - 4.7,
    maxX: clockTowerPos.x + 4.7,
    minZ: clockTowerPos.z - 5.1,
    maxZ: clockTowerPos.z + 4.8,
    maxY: clockY + 14,
    era: 'both',
  });

  // [11] UNDERGROUND TEMPORAL FACILITY ENTRANCE (-6, -56)
  const facGroup = new THREE.Group();
  const facY = placeBuilding(facGroup, LANDMARKS.TEMPORAL_FACILITY.x, LANDMARKS.TEMPORAL_FACILITY.z, 0);
  const facArch = new THREE.Mesh(makeTiledBoxGeo(6.8, 4.6, 4.4, 3.0), materials.stone);
  facArch.position.y = 2.3;
  facArch.castShadow = true;
  const facRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.75, 0.25, 10, 24)), materials.brass);
  facRing.position.set(0, 2.1, 2.25);
  const facBulkheadDoor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 1.6, 0.35, 18)), materials.iron);
  facBulkheadDoor.rotation.x = Math.PI / 2;
  facBulkheadDoor.position.set(0, 2.1, 2.2);
  const facInnerGlow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.5, 18)), materials.anchorCrystal);
  facInnerGlow.position.set(0, 2.1, 2.15);
  facGroup.add(facArch, facRing, facBulkheadDoor, facInnerGlow);
  physics.addBox({
    id: 'col_facility',
    minX: LANDMARKS.TEMPORAL_FACILITY.x - 3.5,
    maxX: LANDMARKS.TEMPORAL_FACILITY.x + 3.5,
    minZ: LANDMARKS.TEMPORAL_FACILITY.z - 2.2,
    maxZ: LANDMARKS.TEMPORAL_FACILITY.z + 2.2,
    maxY: facY + 5,
    era: 'both',
  });

  // --- 7. SPRAWLING VESPER CITY ARCHITECTURE (1996 Historic City vs 2026 Modern Metropolis + Ruins) ---

  // Helper A: 1996 Historic Brick/Stone Townhouse with Stone Quoins, Storefronts, Sills, Balconies & Downspouts
  const bldgShadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  bldgShadowGeo.rotateX(-Math.PI / 2);

  const addHistoricTownhouse = (
    targetGroup: THREE.Group,
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
    eraCollider: 'past' | 'present' | 'both',
    opts: { aged?: boolean; terracotta?: boolean; awning?: boolean } = {},
  ) => {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const wallMat = opts.aged ? materials.brickPresent : materials.brickPast;
    const roofMat = opts.terracotta ? materials.roofTerracotta : materials.roofSlate;

    const aoSkirt = new THREE.Mesh(bldgShadowGeo, materials.contactShadowMat);
    aoSkirt.scale.set(w + 1.8, 1, d + 1.8);
    aoSkirt.position.y = 0.03;
    g.add(aoSkirt);

    const plinth = new THREE.Mesh(makeTiledBoxGeo(w + 0.44, 0.68, d + 0.44, 3.0), materials.stone);
    plinth.position.y = 0.34;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(makeTiledBoxGeo(w, h, d, 3.2), wallMat);
    body.position.y = 0.68 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    // Corner stone pilasters / quoins
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pilaster = new THREE.Mesh(makeTiledBoxGeo(0.38, h + 0.1, 0.38, 2.5), materials.stone);
        pilaster.position.set(sx * (w * 0.49), 0.68 + h * 0.5, sz * (d * 0.49));
        g.add(pilaster);
      }
    }

    // Copper rain downspout along front right corner
    const downspout = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, h + 0.3, 8)), materials.iron);
    downspout.position.set(w * 0.46, 0.68 + h * 0.5, d * 0.5 + 0.09);
    g.add(downspout);

    const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.52, 0.36, d + 0.52)), materials.stone);
    cornice.position.y = 0.68 + h + 0.16;

    const roof = new THREE.Mesh(makeGableRoofGeo(w + 0.56, Math.min(2.9, w * 0.34), d + 0.56), roofMat);
    roof.position.y = 1.0 + h;
    roof.castShadow = true;

    const chimney = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 2.3, 0.92)), materials.stone);
    chimney.position.set(-w * 0.28, 1.0 + h + 1.15, -d * 0.22);
    chimney.castShadow = true;
    const chimCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.16, 1.1)), materials.stone);
    chimCap.position.set(-w * 0.28, 1.0 + h + 2.32, -d * 0.22);

    g.add(plinth, body, cornice, roof, chimney, chimCap);

    // Entrance door + stone stoop step + ground-floor storefront bay
    const stoop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.28, 0.95)), materials.stone);
    stoop.position.set(0, 0.14, d * 0.5 + 0.55);
    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.35, 2.38, 0.20)), opts.aged ? materials.woodPresent : materials.woodPast);
    door.position.set(0, 1.85, d * 0.5 + 0.04);
    const doorTransom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.24, 0.26)), materials.stone);
    doorTransom.position.set(0, 3.1, d * 0.5 + 0.06);
    g.add(stoop, door, doorTransom);

    if (opts.awning && !opts.aged) {
      // Ground-floor commercial storefront display glass flanking door
      for (const side of [-1, 1]) {
        const shopBayW = Math.max(1.5, w * 0.29);
        const shopBay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(shopBayW, 2.45, 0.14)), materials.storefrontMat);
        shopBay.position.set(side * (w * 0.28), 1.9, d * 0.5 + 0.04);
        g.add(shopBay);
      }
      const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.78, 0.14, 1.75)), materials.fabricAwning);
      awning.position.set(0, 3.35, d * 0.5 + 0.84);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      const signBracket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.95)), materials.iron);
      signBracket.position.set(-w * 0.38, 3.85, d * 0.5 + 0.48);
      const hangSign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.55, 0.78)), materials.brass);
      hangSign.position.set(-w * 0.38, 3.48, d * 0.5 + 0.56);
      g.add(awning, signBracket, hangSign);
    }

    // Multi-story recessed windows with protruding stone lintels, sills & iron balconies
    const floors = Math.max(1, Math.floor(h / 3.2));
    const cols = Math.max(2, Math.floor(w / 2.8));
    const winMat = opts.aged ? materials.windowDarkPresent : materials.windowGlowPast;
    for (let fl = 0; fl < floors; fl++) {
      const wy = 2.45 + fl * 3.1;
      for (let c = 0; c < cols; c++) {
        const wx = ((c + 0.5) / cols - 0.5) * (w - 1.6);
        if (fl === 0 && (Math.abs(wx) < 1.15 || (opts.awning && !opts.aged))) continue;
        const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 1.42, 0.16)), materials.iron);
        frame.position.set(wx, wy, d * 0.5 + 0.04);
        const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 1.2)), winMat);
        pane.position.set(0, 0, 0.09);
        const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.18, 0.24)), materials.stone);
        lintel.position.set(0, 0.78, 0.05);
        const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.12, 0.24)), materials.stone);
        sill.position.set(0, -0.76, 0.06);
        frame.add(pane, lintel, sill);

        if (fl === 1 && !opts.aged && c % 2 === 0) {
          const balcRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.36, 0.08)), materials.iron);
          balcRail.position.set(0, -0.52, 0.26);
          frame.add(balcRail);
        }
        g.add(frame);
      }
    }

    targetGroup.add(g);

    const radX = (Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d) * 0.5;
    const radZ = (Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d) * 0.5;
    physics.addBox({
      id,
      minX: x - radX,
      maxX: x + radX,
      minZ: z - radZ,
      maxZ: z + radZ,
      maxY: y + h + 4,
      era: eraCollider,
    });
  };

  // Helper B: 2026 Demolished / Collapsed Historic Building Lot (Was intact in 1996 -> Rubble & Half-Walls in 2026!)
  const addDemolishedRuinLot = (id: string, x: number, z: number, w: number, d: number, rotY: number) => {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const slab = new THREE.Mesh(makeTiledBoxGeo(w, 0.4, d, 3.0), materials.concreteModern);
    slab.position.y = 0.2;
    slab.receiveShadow = true;

    const jaggedWall1 = new THREE.Mesh(makeTiledBoxGeo(w * 0.72, 2.8, 0.65, 3.0), materials.brickPresent);
    jaggedWall1.position.set(-w * 0.1, 1.6, -d * 0.36);
    jaggedWall1.castShadow = true;

    const jaggedWall2 = new THREE.Mesh(makeTiledBoxGeo(0.65, 3.9, d * 0.6, 3.0), materials.brickPresent);
    jaggedWall2.position.set(w * 0.38, 2.1, -d * 0.12);
    jaggedWall2.castShadow = true;

    const fallenGirder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.7, 0.28, 0.3)), materials.iron);
    fallenGirder.position.set(0.2, 1.35, 0.5);
    fallenGirder.rotation.set(0.15, 0.4, -0.32);

    const rubbleA = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.1, 0)), materials.brickPresent);
    rubbleA.position.set(-1.1, 0.7, 0.6);
    rubbleA.scale.set(1.5, 0.6, 1.2);

    const rubbleB = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.95, 0)), materials.stone);
    rubbleB.position.set(1.4, 0.65, -0.4);
    rubbleB.scale.set(1.3, 0.55, 1.1);

    const fenceFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.92, 1.0, 0.18)), materials.hazardStripe);
    fenceFront.position.set(0, 0.5, d * 0.48);

    g.add(slab, jaggedWall1, jaggedWall2, fallenGirder, rubbleA, rubbleB, fenceFront);
    presentPropsGroup.add(g);

    const radX = (Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d) * 0.5;
    const radZ = (Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d) * 0.5;
    physics.addBox({
      id,
      minX: x - radX,
      maxX: x + radX,
      minZ: z - radZ,
      maxZ: z + radZ,
      maxY: y + 4.5,
      era: 'present',
    });
  };

  // Helper C: 2026 Realistic 5-8 Story Iranian Travertine & Commercial Glass Building (Qazvin Urban Scale)
  const addQazvinModernBuilding = (
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    hasRoofMast = false,
  ) => {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const aoSkirt = new THREE.Mesh(bldgShadowGeo, materials.contactShadowMat);
    aoSkirt.scale.set(w + 2.0, 1, d + 2.0);
    aoSkirt.position.y = 0.03;
    g.add(aoSkirt);

    // 1. Honed Granite / Travertine Ground-Floor Commercial Shopfront Podium
    const podiumH = 3.8;
    const podium = new THREE.Mesh(makeTiledBoxGeo(w + 0.5, podiumH, d + 0.5, 3.6), materials.stone);
    podium.position.y = podiumH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;

    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.64, 0.2, 1.9)), materials.steelModern);
    canopy.position.set(0, 3.25, d * 0.5 + 0.9);
    const canopyGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.56, 0.05, 0.14)), materials.ledGlow);
    canopyGlow.position.set(0, 3.12, d * 0.5 + 1.55);
    const lobbyGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.76, 2.9, 0.16)), materials.storefrontMat);
    lobbyGlass.position.set(0, 1.55, d * 0.5 + 0.28);

    // 2. Main Mid-Rise Body (Travertine Cladding + Corner Pilasters + Recessed Reflective Glass + Cornices + Balconies)
    const upperH = Math.max(8.0, h - podiumH);
    const body = new THREE.Mesh(withWhiteColors(makeTiledBoxGeo(w * 0.94, upperH, d * 0.94, 3.6)), materials.archWallTravCream);
    body.position.y = podiumH + upperH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cornerPier = new THREE.Mesh(
          withWhiteColors(makeTiledBoxGeo(0.55, upperH, 0.55, 3.2)),
          materials.archWallTravCream,
        );
        cornerPier.position.set(sx * (w * 0.46), podiumH + upperH * 0.5, sz * (d * 0.46));
        cornerPier.castShadow = true;
        g.add(cornerPier);
      }
    }

    const floors = Math.max(2, Math.round(upperH / 3.0));
    for (let fl = 0; fl < floors; fl++) {
      const fy = podiumH + fl * 3.0 + 1.5;
      if (fy > h - 0.5) break;
      const winBand = new THREE.Mesh(withWhiteColors(makeTiledBoxGeo(w * 0.84, 1.72, d * 0.96, 3.4)), materials.archGlass);
      winBand.position.set(0, fy, 0);
      const slabEdge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.34, 0.24, d + 0.34)), materials.stone);
      slabEdge.position.set(0, fy - 0.96, 0);
      slabEdge.castShadow = true;
      g.add(winBand, slabEdge);

      if (fl % 2 === 1) {
        const balcSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.48, 0.16, 1.1)), materials.stone);
        balcSlab.position.set(0, fy - 0.85, d * 0.5 + 0.48);
        const balcGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.46, 0.88, 0.06)), materials.autoGlass);
        balcGlass.position.set(0, fy - 0.35, d * 0.5 + 0.98);
        const balcRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.48, 0.06, 0.08)), materials.iron);
        balcRail.position.set(0, fy + 0.12, d * 0.5 + 0.98);
        g.add(balcSlab, balcGlass, balcRail);
      }
    }

    // 3. Raised 4-sided Rooftop Parapet (جان‌پناه بام) + Bitumen Roof + Stairwell Penthouse (`خرپشته`) & HVAC
    const paraH = 0.85;
    const paraN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.16, paraH, 0.32)), materials.stone);
    paraN.position.set(0, h + paraH * 0.5, -d * 0.48);
    const paraS = paraN.clone();
    paraS.position.set(0, h + paraH * 0.5, d * 0.48);
    const paraW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, paraH, d + 0.16)), materials.stone);
    paraW.position.set(-w * 0.48, h + paraH * 0.5, 0);
    const paraE = paraW.clone();
    paraE.position.set(w * 0.48, h + paraH * 0.5, 0);
    const roofCap = new THREE.Mesh(withWhiteColors(makeTiledBoxGeo(w * 0.92, 0.14, d * 0.92, 4.0)), materials.archRoofBitumen);
    roofCap.position.set(0, h + 0.06, 0);

    const pentH = 2.2;
    const penthouse = new THREE.Mesh(makeTiledBoxGeo(w * 0.42, pentH, d * 0.42, 3.2), materials.concreteModern);
    penthouse.position.set(-w * 0.14, h + pentH * 0.5, -d * 0.12);
    penthouse.castShadow = true;
    const hvac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.24, 1.0, d * 0.22)), materials.steelModern);
    hvac.position.set(w * 0.18, h + 0.5, d * 0.14);

    g.add(podium, canopy, canopyGlow, lobbyGlass, body, paraN, paraS, paraW, paraE, roofCap, penthouse, hvac);

    if (hasRoofMast) {
      const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 4.2, 8)), materials.steelModern);
      mast.position.set(-w * 0.14, h + pentH + 2.1, -d * 0.12);
      const beaconMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2 }),
      );
      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), beaconMat);
      beacon.position.set(-w * 0.14, h + pentH + 4.25, -d * 0.12);
      blinkingBeacons.push(beacon);
      g.add(mast, beacon);
    }

    presentPropsGroup.add(g);

    const radX = (Math.abs(Math.cos(rotY)) * (w + 0.5) + Math.abs(Math.sin(rotY)) * (d + 0.5)) * 0.5;
    const radZ = (Math.abs(Math.sin(rotY)) * (w + 0.5) + Math.abs(Math.cos(rotY)) * (d + 0.5)) * 0.5;
    physics.addBox({
      id,
      minX: x - radX,
      maxX: x + radX,
      minZ: z - radZ,
      maxZ: z + radZ,
      maxY: y + h + 4,
      era: 'present',
    });
  };

  // --- POPULATE REAL QAZVIN CITY BUILDINGS (4 Enterable + 6,226 OSM & Frontage Blocks) ---

  // A) THE 4 ENTERABLE BUILDINGS (Exact Door Alignment with BUILDING_INTERIOR_DEFS; Cafe is in Sad al-Saltaneh)
  // 1. Qajar Courtyard Residence (door at 36.0, -10.5, facing South +Z)
  addHistoricTownhouse(pastPropsGroup, 'col_enter_house_p', 36.0, -14.2, 6.8, 6.4, 6.8, 0, 'past', { terracotta: true, awning: true });
  addHistoricTownhouse(presentPropsGroup, 'col_enter_house_n', 36.0, -14.2, 6.8, 6.4, 6.8, 0, 'present', { terracotta: true });

  // 2. Taleghani National Bank (door at 72.0, -9.5, facing South +Z)
  addHistoricTownhouse(pastPropsGroup, 'col_enter_bank_p', 72.0, -14.0, 8.6, 6.8, 8.0, 0, 'past', { awning: true });
  addQazvinModernBuilding('col_enter_bank_n', 72.0, -14.0, 8.8, 18.5, 8.0, 0, false);

  // 3. Khayyam Engineering Offices (door at 68.0, -62.5, facing South +Z)
  addHistoricTownhouse(pastPropsGroup, 'col_enter_office_p', 68.0, -67.0, 8.4, 6.8, 8.0, 0, 'past', { terracotta: true });
  addQazvinModernBuilding('col_enter_office_n', 68.0, -67.0, 8.6, 21.0, 8.0, 0, true);

  // 4. Nowruzian Horizon Lounge (door at 82.0, -142.5, facing South +Z)
  addHistoricTownhouse(pastPropsGroup, 'col_enter_club_p', 82.0, -147.2, 8.4, 6.8, 8.2, 0, 'past', { awning: true });
  addQazvinModernBuilding('col_enter_club_n', 82.0, -147.2, 8.6, 17.5, 8.2, 0, false);

  // B) HERO QAZVIN COMMERCIAL COMPLEXES ALONG KHAYYAM & FERDOWSI (Realistic 5-7 Story Scale)
  addQazvinModernBuilding('col_hero_khayyam_1', 64.0, -98.0, 10.5, 21.5, 8.5, 0.08, true);
  addQazvinModernBuilding('col_hero_ferdowsi_1', 42.0, -124.0, 9.5, 19.0, 8.2, -0.06, false);
  addQazvinModernBuilding('col_hero_mirem_1', 30.0, -248.0, 10.8, 22.5, 8.8, 0.14, true);

  // C) TRUE 3D MULTI-TIER ARCHITECTURAL MODELING OF ALL 6,226 REAL QAZVIN BUILDINGS
  // Core/Mid City (< 420m): Full 3-tier modular 3D geometry (Podium with shopfront/shutters + Story-by-story Floors with recessed physical glass, mullions, cornices & 3D balconies + Rooftop Parapet/Stairwell/HVAC)
  // Outer Districts (>= 420m): Multi-part stepped 3D architectural silhouettes with podium, recessed glass ribbons & rooftop parapets
  const filteredBlocks = QAZVIN_CITY_BLOCKS.filter((b) => {
    if (Math.hypot(b.x - 36, b.z + 14.2) < 9.5) return false;
    if (Math.hypot(b.x - 72, b.z + 14.0) < 10.5) return false;
    if (Math.hypot(b.x - 68, b.z + 67.0) < 10.5) return false;
    if (Math.hypot(b.x - 82, b.z + 147.2) < 10.5) return false;
    if (Math.hypot(b.x - 64, b.z + 98.0) < 10.5) return false;
    if (Math.hypot(b.x - 42, b.z + 124.0) < 10.5) return false;
    if (Math.hypot(b.x - 30, b.z + 248.0) < 11.0) return false;
    if (Math.hypot(b.x - 120, b.z + 15) < 10.0) return false;     // Kantur Church
    if (Math.hypot(b.x + 1.9, b.z - 2.9) < 9.5) return false;     // Chehel Sotoun
    if (Math.hypot(b.x + 70.9, b.z + 3.7) < 19.0) return false;   // Sa'd al-Saltaneh Caravanserai
    return true;
  });

  const CORE_RADIUS = 420;
  const pastCoreBlocks: typeof filteredBlocks = [];
  const pastOuterBlocks: typeof filteredBlocks = [];
  const presentCoreHist: typeof filteredBlocks = [];
  const presentOuterHist: typeof filteredBlocks = [];
  const presentCoreCream: typeof filteredBlocks = [];
  const presentOuterCream: typeof filteredBlocks = [];
  const presentCoreSilver: typeof filteredBlocks = [];
  const presentOuterSilver: typeof filteredBlocks = [];
  const presentCoreComm: typeof filteredBlocks = [];
  const presentOuterComm: typeof filteredBlocks = [];

  for (const b of filteredBlocks) {
    const distCore = Math.hypot(b.x, b.z);
    const isCore = distCore < CORE_RADIUS;
    if (distCore < 640 || b.style <= 1 || b.tint > 0.35) {
      if (isCore) pastCoreBlocks.push(b);
      else pastOuterBlocks.push(b);
    }
    if (b.style === 0) {
      if (isCore) presentCoreHist.push(b);
      else presentOuterHist.push(b);
    } else if (b.style === 1) {
      if (isCore) presentCoreCream.push(b);
      else presentOuterCream.push(b);
    } else if (b.style === 2) {
      if (isCore) presentCoreSilver.push(b);
      else presentOuterSilver.push(b);
    } else {
      if (isCore) presentCoreComm.push(b);
      else presentOuterComm.push(b);
    }
  }

  // Modular 3D Multi-Material Architectural Geometries
  const podiumModernGeo = trackGeo(buildModularPodiumGeo('modern'));
  const podiumHistGeo = trackGeo(buildModularPodiumGeo('historic'));
  const floorCreamGeo = trackGeo(buildModularFloorGeo('cream'));
  const floorSilverGeo = trackGeo(buildModularFloorGeo('silver'));
  const floorCommGeo = trackGeo(buildModularFloorGeo('commercial'));
  const floorHistGeo = trackGeo(buildModularFloorGeo('historic'));
  const crownGeo = trackGeo(buildModularCrownGeo());
  const outerBuildingGeo = trackGeo(buildOuterDistrictBuildingGeo());
  const gableRoofGeo = trackGeo(makeGableRoofGeo(1.06, 0.32, 1.06));

  const makeArchMatGroup = (wallMat: THREE.Material) => [
    wallMat,
    materials.archTrimStone,
    materials.archGlass,
    materials.archMetalFrame,
    materials.archRoofBitumen,
  ];

  const blockDummy = new THREE.Object3D();
  const blockColor = new THREE.Color();

  // Register Spatial Colliders for every Qazvin City Block (O(1) spatial hash lookup in physics.ts)
  for (let i = 0; i < filteredBlocks.length; i++) {
    const b = filteredBlocks[i];
    const y = getTerrainHeight(b.x, b.z);
    const cosR = Math.abs(Math.cos(b.rotY));
    const sinR = Math.abs(Math.sin(b.rotY));
    const radX = (cosR * b.w + sinR * b.d) * 0.5;
    const radZ = (sinR * b.w + cosR * b.d) * 0.5;
    physics.addBox({
      id: `qblk_${i}`,
      minX: b.x - radX,
      maxX: b.x + radX,
      minZ: b.z - radZ,
      maxZ: b.z + radZ,
      maxY: y + b.h + 2,
      era: 'both',
    });
  }

  // Helper to emit Core 3-Tier Modular 3D Instanced Architecture (Podium + Stacked 3m Stories + Rooftop Crown)
  const buildCoreModularDistrict = (
    targetGroup: THREE.Group,
    blocks: typeof filteredBlocks,
    wallMat: THREE.Material,
    podiumGeo: THREE.BufferGeometry,
    floorGeo: THREE.BufferGeometry,
    withGableRoof = false,
    hScale = 1.0,
    baseHue = 0.09,
    baseSat = 0.08,
  ) => {
    if (blocks.length === 0) return;
    const matArr = makeArchMatGroup(wallMat);

    // Precompute exact story transforms so each 3.0m floor preserves true metric proportions
    const floorMatrices: THREE.Matrix4[] = [];
    const floorColors: THREE.Color[] = [];
    const podiumMatrices: THREE.Matrix4[] = [];
    const podiumColors: THREE.Color[] = [];
    const crownMatrices: THREE.Matrix4[] = [];
    const crownColors: THREE.Color[] = [];

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const by = getTerrainHeight(b.x, b.z) - 0.12;
      const targetH = withGableRoof
        ? Math.max(3.8, Math.min(9.5, b.h * 0.65))
        : Math.max(4.4, b.h * hScale);

      // Ground Podium (0 .. 3.6m)
      blockDummy.position.set(b.x, by, b.z);
      blockDummy.rotation.set(0, b.rotY, 0);
      blockDummy.scale.set(b.w, 1, b.d);
      blockDummy.updateMatrix();
      podiumMatrices.push(blockDummy.matrix.clone());

      const tintCol = new THREE.Color().setHSL(baseHue + (b.tint - 0.5) * 0.03, baseSat, 0.90 + b.tint * 0.1);
      podiumColors.push(tintCol);

      // Stacked 3.0m Upper Stories
      const upperSpan = Math.max(0, targetH - 3.6);
      const stories = Math.max(withGableRoof ? 0 : 1, Math.round(upperSpan / 3.0));
      for (let s = 0; s < stories; s++) {
        blockDummy.position.set(b.x, by + 3.6 + s * 3.0, b.z);
        blockDummy.rotation.set(0, b.rotY, 0);
        blockDummy.scale.set(b.w, 1, b.d);
        blockDummy.updateMatrix();
        floorMatrices.push(blockDummy.matrix.clone());
        floorColors.push(tintCol);
      }

      // Rooftop Crown (4-sided parapet + stairwell + HVAC) OR Terracotta Gable Roof
      const topY = by + 3.6 + stories * 3.0;
      blockDummy.position.set(b.x, topY, b.z);
      blockDummy.rotation.set(0, b.rotY, 0);
      blockDummy.scale.set(b.w, withGableRoof ? Math.min(3.4, b.d * 0.44) : 1, b.d);
      blockDummy.updateMatrix();
      crownMatrices.push(blockDummy.matrix.clone());
      crownColors.push(tintCol);
    }

    const podInst = new THREE.InstancedMesh(podiumGeo, matArr, podiumMatrices.length);
    podInst.castShadow = quality !== 'low';
    podInst.receiveShadow = true;
    for (let i = 0; i < podiumMatrices.length; i++) {
      podInst.setMatrixAt(i, podiumMatrices[i]);
      podInst.setColorAt(i, podiumColors[i]);
    }
    podInst.instanceMatrix.needsUpdate = true;
    if (podInst.instanceColor) podInst.instanceColor.needsUpdate = true;
    podInst.computeBoundingSphere();
    targetGroup.add(podInst);

    if (floorMatrices.length > 0) {
      const flInst = new THREE.InstancedMesh(floorGeo, matArr, floorMatrices.length);
      flInst.castShadow = quality !== 'low';
      flInst.receiveShadow = true;
      for (let i = 0; i < floorMatrices.length; i++) {
        flInst.setMatrixAt(i, floorMatrices[i]);
        flInst.setColorAt(i, floorColors[i]);
      }
      flInst.instanceMatrix.needsUpdate = true;
      if (flInst.instanceColor) flInst.instanceColor.needsUpdate = true;
      flInst.computeBoundingSphere();
      targetGroup.add(flInst);
    }

    const crownInst = withGableRoof
      ? new THREE.InstancedMesh(gableRoofGeo, materials.roofTerracotta, crownMatrices.length)
      : new THREE.InstancedMesh(crownGeo, matArr, crownMatrices.length);
    crownInst.castShadow = quality === 'high' || quality === 'ultra';
    crownInst.receiveShadow = true;
    for (let i = 0; i < crownMatrices.length; i++) {
      crownInst.setMatrixAt(i, crownMatrices[i]);
      if (!withGableRoof) crownInst.setColorAt(i, crownColors[i]);
    }
    crownInst.instanceMatrix.needsUpdate = true;
    if (!withGableRoof && crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    crownInst.computeBoundingSphere();
    targetGroup.add(crownInst);
  };

  // Helper to emit Outer District 3D Stepped Silhouette Buildings (dist >= 420m)
  const buildOuterModularDistrict = (
    targetGroup: THREE.Group,
    blocks: typeof filteredBlocks,
    wallMat: THREE.Material,
    hScale = 1.0,
    withGableRoof = false,
    baseHue = 0.09,
    baseSat = 0.08,
  ) => {
    if (blocks.length === 0) return;
    const matArr = makeArchMatGroup(wallMat);
    const inst = new THREE.InstancedMesh(outerBuildingGeo, matArr, blocks.length);
    inst.castShadow = quality === 'high' || quality === 'ultra';
    inst.receiveShadow = true;

    const roofInst = withGableRoof
      ? new THREE.InstancedMesh(gableRoofGeo, materials.roofTerracotta, blocks.length)
      : null;

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const by = getTerrainHeight(b.x, b.z) - 0.12;
      const bh = withGableRoof
        ? Math.max(3.8, Math.min(9.5, b.h * 0.65))
        : Math.max(4.4, b.h * hScale);

      blockDummy.position.set(b.x, by, b.z);
      blockDummy.rotation.set(0, b.rotY, 0);
      blockDummy.scale.set(b.w, bh, b.d);
      blockDummy.updateMatrix();
      inst.setMatrixAt(i, blockDummy.matrix);
      blockColor.setHSL(baseHue + (b.tint - 0.5) * 0.03, baseSat, 0.90 + b.tint * 0.1);
      inst.setColorAt(i, blockColor);

      if (roofInst) {
        blockDummy.position.set(b.x, by + bh, b.z);
        blockDummy.scale.set(b.w, Math.min(3.4, b.d * 0.44), b.d);
        blockDummy.updateMatrix();
        roofInst.setMatrixAt(i, blockDummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    targetGroup.add(inst);
    if (roofInst) {
      roofInst.instanceMatrix.needsUpdate = true;
      roofInst.computeBoundingSphere();
      targetGroup.add(roofInst);
    }
  };

  // 1996 Past: Traditional Qazvin Kiln-Brick 3D Townhouses & Pitched Terracotta Roofs
  buildCoreModularDistrict(pastPropsGroup, pastCoreBlocks, materials.archWallBrickPast, podiumHistGeo, floorHistGeo, true, 0.65, 0.08, 0.12);
  buildOuterModularDistrict(pastPropsGroup, pastOuterBlocks, materials.archWallBrickPast, 0.65, true, 0.08, 0.12);

  // 2026 Present: Aged Historic Brick Quarters (style 0)
  buildCoreModularDistrict(presentPropsGroup, presentCoreHist, materials.archWallBrickPresent, podiumHistGeo, floorHistGeo, false, 0.84, 0.08, 0.08);
  buildOuterModularDistrict(presentPropsGroup, presentOuterHist, materials.archWallBrickPresent, 0.84, false, 0.08, 0.08);

  // 2026 Present: Cream Iranian Travertine Apartments with 3D Cantilevered Balconies & Rooftop Parapets (style 1)
  buildCoreModularDistrict(presentPropsGroup, presentCoreCream, materials.archWallTravCream, podiumModernGeo, floorCreamGeo, false, 1.0, 0.09, 0.06);
  buildOuterModularDistrict(presentPropsGroup, presentOuterCream, materials.archWallTravCream, 1.0, false, 0.09, 0.06);

  // 2026 Present: Silver/Grey Travertine Modern Towers & Apartments with 3D Balconies (style 2)
  buildCoreModularDistrict(presentPropsGroup, presentCoreSilver, materials.archWallTravSilver, podiumModernGeo, floorSilverGeo, false, 1.0, 0.58, 0.05);
  buildOuterModularDistrict(presentPropsGroup, presentOuterSilver, materials.archWallTravSilver, 1.0, false, 0.58, 0.05);

  // 2026 Present: Commercial Malls, Bank Branches & Curtain-Wall Offices (style 3)
  buildCoreModularDistrict(presentPropsGroup, presentCoreComm, materials.archWallCommStone, podiumModernGeo, floorCommGeo, false, 1.0, 0.56, 0.08);
  buildOuterModularDistrict(presentPropsGroup, presentOuterComm, materials.archWallCommStone, 1.0, false, 0.56, 0.08);

  // D) DENSE INSTANCED 3D QAZVIN STREETSCAPE FURNITURE (Bollards & Sidewalk Trash/Utility Bins)
  const bollardSpots: Array<[number, number, number]> = [];
  for (let ri = 0; ri < boulevardSidewalkItems.length && bollardSpots.length < 420; ri++) {
    const road = boulevardSidewalkItems[ri];
    if (road.pts.length < 2) continue;
    const [ax, az] = road.pts[0];
    const [bx, bz] = road.pts[1];
    if (Math.hypot(ax, az) > 380) continue;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 12) continue;
    const tx = (bx - ax) / len;
    const tz = (bz - az) / len;
    const nx = -tz;
    const nz = tx;
    const step = 18;
    for (let d = 6; d < len - 6 && bollardSpots.length < 420; d += step) {
      for (const side of [-3.35, 3.35]) {
        const sx = ax + tx * d + nx * side;
        const sz = az + tz * d + nz * side;
        if (!isOnCityRoad(sx, sz, 0.5)) {
          bollardSpots.push([sx, sz, Math.atan2(tx, tz)]);
        }
      }
    }
  }
  if (bollardSpots.length > 0) {
    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.095, 0.85, 8));
    bollardGeo.translate(0, 0.425, 0);
    const bollardInst = new THREE.InstancedMesh(bollardGeo, materials.iron, bollardSpots.length);
    bollardInst.castShadow = quality === 'high' || quality === 'ultra';
    for (let i = 0; i < bollardSpots.length; i++) {
      const [bx, bz, rot] = bollardSpots[i];
      blockDummy.position.set(bx, getTerrainHeight(bx, bz) + 0.08, bz);
      blockDummy.rotation.set(0, rot, 0);
      blockDummy.scale.set(1, 1, 1);
      blockDummy.updateMatrix();
      bollardInst.setMatrixAt(i, blockDummy.matrix);
    }
    bollardInst.instanceMatrix.needsUpdate = true;
    bollardInst.computeBoundingSphere();
    presentPropsGroup.add(bollardInst);
  }


  // --- 8. REALISTIC PROCEDURAL VEHICLES, STREETLIGHTS, SIGNS & INFRASTRUCTURE ---

  // Drivable Vehicle Runtime Registry
  const vehicleNames: Record<VehicleArchetype, { en: string; fa: string }> = {
    sedan_90s: { en: '1996 Classic Sedan', fa: 'سدان کلاسیک ۱۹۹۶' },
    wagon_90s: { en: '1996 Estate Wagon', fa: 'استیشن کلاسیک ۱۹۹۶' },
    pickup_90s: { en: '1996 Utility Pickup', fa: 'وانت کلاسیک ۱۹۹۶' },
    modern_sedan: { en: '2026 Sport Fastback', fa: 'سدان اسپرت ۲۰۲۶' },
    modern_suv: { en: '2026 Crossover SUV', fa: 'شاسی‌بلند مدرن ۲۰۲۶' },
    ev_coupe: { en: '2026 Aero EV Coupe', fa: 'کوپه برقی ۲۰۲۶' },
  };
  const vehicles: VehicleRuntime[] = [];

  const registerVehicle = (
    id: string,
    era: Era,
    arch: VehicleArchetype,
    cx: number,
    cz: number,
    rot: number,
    color: string,
    opts: {
      isPolice?: boolean;
      isAmbient?: boolean;
      route?: Array<[number, number]>;
      startRouteIdx?: number;
      activeInTraffic?: boolean;
      spawnThreshold?: number;
      driverPace?: number;
    } = {},
  ) => {
    const car = vehicleFactory.buildVehicle(arch, color, quality !== 'low', opts.isPolice);
    const cy = getTerrainHeight(cx, cz) + 0.04;
    car.position.set(cx, cy, cz);
    car.rotation.order = 'YXZ';
    car.rotation.y = rot;
    car.visible = opts.activeInTraffic !== false;
    (era === 'past' ? pastPropsGroup : presentPropsGroup).add(car);
    const label = opts.isPolice
      ? era === 'past'
        ? '1996 Qazvin Police Cruiser'
        : '2026 Qazvin Police Interceptor'
      : vehicleNames[arch].en;
    const labelFa = opts.isPolice
      ? era === 'past'
        ? 'خودرو پلیس قزوین ۱۹۹۶'
        : 'خودرو گشت پلیس قزوین ۲۰۲۶'
      : vehicleNames[arch].fa;
    vehicles.push({
      id,
      era,
      archetype: arch,
      label,
      labelFa,
      mesh: car,
      pos: car.position,
      yaw: rot,
      pitch: 0,
      roll: 0,
      speed: 0,
      velY: 0,
      steerAngle: 0,
      wheelSpin: 0,
      wheelRadius: (car.userData.wheelRadius as number) || 0.34,
      halfW: (car.userData.halfWidth as number) || 0.92,
      halfL: (car.userData.halfLength as number) || 2.32,
      isPolice: opts.isPolice,
      isAmbient: opts.isAmbient,
      route: opts.route,
      routeIdx: opts.startRouteIdx ?? 0,
      activeInTraffic: opts.activeInTraffic,
      spawnThreshold: opts.spawnThreshold,
      driverPace: opts.driverPace,
    });
  };

  // Classic 1996 Vehicles on Real Qazvin Streets (Sabzeh Meydan, Taleghani, Naderi, Ferdowsi, Khayyam, Mir Emad, Tehran Qadim)
  const pastCars: Array<[number, number, number, string, VehicleArchetype]> = [
    [25.0, -6.5, 1.35, '#7c231c', 'sedan_90s'],          // Taleghani St near House
    [54.0, -0.5, 1.35, '#1f4a3c', 'wagon_90s'],          // Taleghani St mid-block
    [82.0, 6.2, 1.35, '#9e6b24', 'pickup_90s'],          // Taleghani near Khayyam
    [-46.0, -21.0, -1.75, '#2d445f', 'sedan_90s'],       // Imam Khomeini West near Azadi Sq
    [-16.0, -66.0, 0.05, '#692a2e', 'wagon_90s'],        // Naderi South
    [28.0, -48.0, 0.19, '#4c5746', 'pickup_90s'],        // Ferdowsi Ave
    [78.0, -32.0, 3.01, '#36495c', 'sedan_90s'],         // Khayyam South
    [122.0, -111.0, -1.34, '#875427', 'wagon_90s'],      // Bu Ali Sina St
    [-12.0, 112.0, -0.14, '#7f1d1d', 'sedan_90s'],       // Sepah - Shohada South
    [206.0, 212.0, 0.14, '#3f6212', 'pickup_90s'],       // Khorramshahr near Tehran Qadim
    [16.0, -290.0, -0.08, '#1e3a8a', 'sedan_90s'],       // Mir Emad Blvd
    [-264.0, -62.0, -1.72, '#92400e', 'pickup_90s'],     // Imam Khomeini West Bridge
  ];
  pastCars.forEach(([cx, cz, rot, col, arch], idx) => {
    registerVehicle(`veh_past_${idx}`, 'past', arch, cx, cz, rot, col);
  });

  registerVehicle('veh_police_past', 'past', 'sedan_90s', 32.0, -4.0, Math.PI, '#111827', {
    isPolice: true,
  });

  // Sleek 2026 Modern Cars across Real Qazvin Avenues & Neighborhoods
  const presentCars: Array<[number, number, number, string, VehicleArchetype]> = [
    [24.0, -6.5, 1.35, '#1a365d', 'modern_sedan'],       // Taleghani near House
    [48.0, -1.8, -1.79, '#cbd5e1', 'modern_suv'],        // Taleghani Blvd
    [82.0, 6.2, 1.35, '#0f172a', 'ev_coupe'],            // Taleghani near Khayyam Bank
    [-38.0, -19.5, -1.75, '#991b1b', 'modern_sedan'],    // Imam Khomeini West
    [-16.0, -68.0, 0.05, '#334155', 'modern_suv'],       // Naderi South
    [32.0, -72.0, 0.19, '#e2e8f0', 'ev_coupe'],          // Ferdowsi Ave
    [77.0, -92.0, -0.14, '#1e293b', 'modern_suv'],       // Khayyam North near Office
    [108.0, -114.0, -1.34, '#1d4ed8', 'modern_sedan'],   // Bu Ali Sina St
    [136.0, -198.0, 0.55, '#475569', 'modern_suv'],      // Adl Blvd
    [16.0, -290.0, -0.08, '#0f766e', 'ev_coupe'],        // Mir Emad Blvd
    [186.0, -430.0, -1.1, '#f1f5f9', 'modern_sedan'],    // Beheshti / Sardaran
    [156.0, -660.0, 0.42, '#374151', 'modern_suv'],      // Daneshgah / Ghiyasabad
    [-11.0, 128.0, -0.14, '#0284c7', 'ev_coupe'],        // Sepah - Shohada
    [214.0, 210.0, 0.14, '#b91c1c', 'modern_sedan'],     // Tehran Qadim / Khorramshahr
    [810.0, 162.0, 1.34, '#e2e8f0', 'modern_suv'],       // Minoodar / Khamenei Blvd
  ];
  presentCars.forEach(([cx, cz, rot, col, arch], idx) => {
    registerVehicle(`veh_pres_${idx}`, 'present', arch, cx, cz, rot, col);
  });

  registerVehicle('veh_police_present', 'present', 'modern_sedan', 28.0, -5.0, Math.PI, '#0f172a', {
    isPolice: true,
  });

  // Pooled Time-of-Day Ambient Traffic Fleet across Qazvin Main Arteries (1996 + 2026)
  const initialPresentDensity = computeDiurnalTrafficProfile(14.5, 'present', 'clear').density;
  const initialPastDensity = computeDiurnalTrafficProfile(14.5, 'past', 'clear').density;
  const trafficSpecs = buildTrafficFleetSpecs();
  for (const spec of trafficSpecs) {
    const initDensity = spec.era === 'past' ? initialPastDensity : initialPresentDensity;
    registerVehicle(spec.id, spec.era, spec.archetype, spec.startX, spec.startZ, spec.startYaw, spec.color, {
      isAmbient: true,
      route: spec.route,
      startRouteIdx: spec.startRouteIdx,
      activeInTraffic: spec.spawnThreshold <= initDensity,
      spawnThreshold: spec.spawnThreshold,
      driverPace: spec.driverPace,
    });
  }

  // Street Stunt & Slope Ramps (Placed cleanly on real Qazvin boulevards!)
  const addStuntRamp = (id: string, x: number, z: number, yaw: number, halfWidth: number, length: number, height: number, era: Era | 'both') => {
    const baseY = getTerrainHeight(x, z);
    physics.addRamp({ id, era, x, z, yaw, halfWidth, length, height, baseY });

    const rShape = new THREE.Shape();
    rShape.moveTo(-length * 0.5, 0);
    rShape.lineTo(length * 0.5, 0);
    rShape.lineTo(length * 0.5, height);
    rShape.closePath();
    const rGeo = trackGeo(new THREE.ExtrudeGeometry(rShape, { depth: halfWidth * 2, bevelEnabled: false }));
    rGeo.rotateY(-Math.PI / 2);
    rGeo.translate(halfWidth, 0, 0);
    const rMesh = new THREE.Mesh(rGeo, materials.woodDeck);
    rMesh.position.set(x, baseY, z);
    rMesh.rotation.y = yaw;
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;

    const lip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(halfWidth * 2, 0.14, 0.45)), materials.hazardStripe);
    lip.position.set(0, height - 0.04, length * 0.5 - 0.22);
    rMesh.add(lip);

    if (era === 'past') pastPropsGroup.add(rMesh);
    else if (era === 'present') presentPropsGroup.add(rMesh);
    else worldGroup.add(rMesh);
  };

  addStuntRamp('ramp_taleghani', 64, 2.2, 1.35, 1.95, 7.2, 1.65, 'both');
  addStuntRamp('ramp_ferdowsi', 44, -135, 0.19, 1.95, 7.2, 1.65, 'both');
  addStuntRamp('ramp_khamenei', 290, 52, 1.35, 2.1, 6.8, 1.6, 'present');

  // Authentic Iranian Blue-and-White Street & Alley Name Plaques (تابلوهای خیابان‌های واقعی قزوین)
  const makeStreetSign = (x: number, z: number, rotY: number, faTitle: string, enSub: string) => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 96;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#0f3c78';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 246, 86);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px Tahoma, Arial, sans-serif';
    ctx.fillText(faTitle, 128, 44);
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText(enSub, 128, 73);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));

    const sy = getTerrainHeight(x, z);
    const sg = new THREE.Group();
    sg.position.set(x, sy, z);
    sg.rotation.y = rotY;
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 8)), materials.iron);
    pole.position.y = 1.4;
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.58, 0.08)), mat);
    board.position.y = 2.75;
    sg.add(pole, board);
    worldGroup.add(sg);
  };

  makeStreetSign(-4.5, 4.0, -0.25, 'سبزه‌میدان', 'SABZEH MEYDAN');
  makeStreetSign(-14.0, 22.0, Math.PI / 2, 'خیابان سپه', 'SEPAH ST');
  makeStreetSign(-15.0, -14.0, 0, 'میدان آزادی', 'AZADI SQ');
  makeStreetSign(40.0, -7.0, 0, 'خیابان طالقانی', 'TALEGHANI BLVD');
  makeStreetSign(27.0, -45.0, Math.PI / 2, 'خیابان فردوسی', 'FERDOWSI AVE');
  makeStreetSign(72.0, -34.0, Math.PI / 2, 'خیابان خیام', 'KHAYYAM ST');
  makeStreetSign(-19.0, -58.0, Math.PI / 2, 'خیابان نادری', 'NADERI ST');
  makeStreetSign(-66.0, -34.0, 0, 'سرای سعدالسلطنه', 'SAD AL-SALTANEH');
  makeStreetSign(16.0, -264.0, 0, 'میدان میرعماد', 'MIR EMAD SQ');
  makeStreetSign(206.0, 240.0, 0, 'میدان تهران قدیم', 'TEHRAN QADIM SQ');
  makeStreetSign(126.0, -560.0, 0, 'بلوار دانشگاه', 'DANESHGAH BLVD');
  makeStreetSign(845.0, 174.0, 0, 'میدان مینودر', 'MINOODAR SQ');

  // Shared Cobra-head Gooseneck Mast Geometry for 2026 LED Streetlights
  const cobraCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(0, 4.9, 0),
    new THREE.Vector3(0, 6.0, 0.45),
    new THREE.Vector3(0, 6.2, 1.55),
  ]);
  const cobraMastGeo = trackGeo(new THREE.TubeGeometry(cobraCurve, 18, 0.085, 8, false));

  // 1996 Fluted Heritage Cast-Iron Street Lanterns vs 2026 Cobra-Head LED Streetlights across Qazvin Avenues
  const avenueLampPoints: Array<[number, number, number]> = [
    [-8, 6, 0],
    [12, 6, 0],
    [28, -10.5, 0],
    [48, -6.0, 0],
    [68, -1.5, 0],
    [90, 3.5, 0],
    [-36, -24, 0],
    [-64, -29, 0],
    [-19, -50, Math.PI / 2],
    [-18, -82, Math.PI / 2],
    [26, -34, Math.PI / 2],
    [35, -76, Math.PI / 2],
    [76, -38, Math.PI / 2],
    [70, -78, Math.PI / 2],
    [16, -258, 0],
    [64, -214, 0],
    [206, 236, 0],
    [-10, 48, Math.PI / 2],
    [-22, 108, Math.PI / 2],
  ];
  for (const [lx, lz, rot] of avenueLampPoints) {
    const ly = getTerrainHeight(lx, lz);
    const pastLamp = new THREE.Group();
    pastLamp.position.set(lx, ly, lz);
    const pBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.26, 0.72, 10)), materials.iron);
    pBase.position.y = 0.36;
    const pPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.11, 3.1, 8)), materials.iron);
    pPole.position.y = 2.25;
    const pCross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.08, 0.08)), materials.iron);
    pCross.position.y = 3.5;
    const pGlobe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.42, 6)), materials.lanternGlow);
    pGlobe.position.y = 3.92;
    const pCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.24, 6)), materials.iron);
    pCap.position.y = 4.24;
    pastLamp.add(pBase, pPole, pCross, pGlobe, pCap);
    pastPropsGroup.add(pastLamp);

    const ledLamp = new THREE.Group();
    ledLamp.position.set(lx, ly, lz);
    ledLamp.rotation.y = rot;
    const mAnchor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 10)), materials.concreteModern);
    mAnchor.position.y = 0.175;
    const mMast = new THREE.Mesh(cobraMastGeo, materials.steelModern);
    mMast.castShadow = quality === 'ultra';
    const mHousing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.88)), materials.steelModern);
    mHousing.position.set(0, 6.22, 1.85);
    const mHead = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.68)), materials.ledGlow);
    mHead.rotation.x = Math.PI / 2;
    mHead.position.set(0, 6.14, 1.88);
    ledLamp.add(mAnchor, mMast, mHousing, mHead);
    presentPropsGroup.add(ledLamp);
  }

  // 1996 Timber Utility Poles with Overhead Power Lines along Taleghani
  const poleCoords: Array<[number, number]> = [
    [22, -11.5],
    [45, -6.2],
    [70, -0.5],
    [95, 5.2],
    [122, 11.4],
  ];
  for (let i = 0; i < poleCoords.length; i++) {
    const [px, pz] = poleCoords[i];
    const py = getTerrainHeight(px, pz);
    const uPole = new THREE.Group();
    uPole.position.set(px, py, pz);
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.17, 7.6, 8)), materials.bark);
    shaft.position.y = 3.8;
    const crossArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 2.2)), materials.woodPast);
    crossArm.position.y = 7.25;
    const transformer = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.65, 10)), materials.iron);
    transformer.position.set(0.28, 6.2, 0);
    uPole.add(shaft, crossArm, transformer);
    pastPropsGroup.add(uPole);

    if (i < poleCoords.length - 1) {
      const [nx, nz] = poleCoords[i + 1];
      const ny = getTerrainHeight(nx, nz);
      for (const zOff of [-0.85, 0.85]) {
        const sagCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(px, py + 7.25, pz + zOff),
          new THREE.Vector3((px + nx) * 0.5, (py + ny) * 0.5 + 6.45, (pz + nz) * 0.5 + zOff),
          new THREE.Vector3(nx, ny + 7.25, nz + zOff),
        );
        const wireMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(sagCurve, 12, 0.018, 4, false)), materials.iron);
        pastPropsGroup.add(wireMesh);
      }
    }
  }

  // 2026 Cantilevered Traffic Signals at Major Qazvin Intersections
  const signalPoints: Array<[number, number]> = [
    [-14, -18],    // Azadi Sq / Sepah / Naderi
    [24, -11],     // Ferdowsi / Taleghani
    [82, -48],     // Khayyam / Shahrdari
    [60, -214],    // Meydan-e Adl
    [168, 28],     // Modarres / Taleghani / Khamenei
  ];
  const greenSigMat = trackMat(new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 2.4 }));
  const amberSigMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b2f10', roughness: 0.4 }));
  const redSigMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2 }));
  const redDimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b1111', roughness: 0.4 }));
  const greenDimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0d2e22', roughness: 0.4 }));

  for (let i = 0; i < signalPoints.length; i++) {
    const [sx, sz] = signalPoints[i];
    const sy = getTerrainHeight(sx, sz);
    const sig = new THREE.Group();
    sig.position.set(sx, sy, sz);
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.4, 10)), materials.iron);
    base.position.y = 0.2;
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 5.4, 8)), materials.iron);
    post.position.y = 2.7;
    const arm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.10, 3.8, 8)), materials.iron);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-1.9, 5.2, 0);

    for (const hx of [-1.5, -2.9]) {
      const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 1.18, 0.36)), materials.iron);
      housing.position.set(hx, 4.7, 0);
      const isGreen = i % 2 === 0;
      const lensOffsets: Array<[number, THREE.Material]> = [
        [0.36, isGreen ? redDimMat : redSigMat],
        [0.0, amberSigMat],
        [-0.36, isGreen ? greenSigMat : greenDimMat],
      ];
      for (const [ly, lMat] of lensOffsets) {
        const lens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)), lMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, ly, 0.18);
        const visor = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 10, 1, true, -Math.PI * 0.5, Math.PI)),
          materials.iron,
        );
        visor.rotation.x = Math.PI / 2;
        visor.rotation.z = Math.PI / 2;
        visor.position.set(0, ly + 0.02, 0.24);
        housing.add(lens, visor);
      }
      sig.add(housing);
    }

    const pedBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.28)), materials.iron);
    pedBox.position.set(-0.22, 2.25, 0);
    sig.add(base, post, arm, pedBox);
    presentPropsGroup.add(sig);
  }

  // 2026 Bus Shelters & Transit Lightboxes on Qazvin Sidewalks
  for (const [bx, bz] of [
    [10, 2],
    [56, -4],
    [14, -254],
    [224, 240],
  ]) {
    const by = getTerrainHeight(bx, bz);
    const shelter = new THREE.Group();
    shelter.position.set(bx, by, bz);
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.08, 2.1)), materials.sidewalk);
    pad.position.set(0, 0.04, 0);
    const backGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 2.3, 0.08)), materials.autoGlass);
    backGlass.position.set(0, 1.25, -0.78);
    const sideGlassL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 2.3, 1.5)), materials.autoGlass);
    sideGlassL.position.set(-1.9, 1.25, -0.05);
    const adBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 2.3, 1.5)), materials.steelModern);
    adBox.position.set(1.92, 1.25, -0.05);
    const adPanel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.15, 1.75)), materials.ledGlow);
    adPanel.rotation.y = -Math.PI / 2;
    adPanel.position.set(1.79, 1.28, -0.05);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.3, 0.14, 1.9)), materials.steelModern);
    roof.position.set(0, 2.48, 0.05);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.08, 0.52)), materials.woodDeck);
    bench.position.set(-0.2, 0.48, -0.38);
    for (const legX of [-1.2, 0.8]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.46)), materials.iron);
      leg.position.set(legX, 0.25, -0.38);
      shelter.add(leg);
    }
    shelter.add(pad, backGlass, sideGlassL, adBox, adPanel, roof, bench);
    presentPropsGroup.add(shelter);
  }

  // City Street Furniture: Fire Hydrants & Sabzeh Meydan Benches
  const hydrantMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45, metalness: 0.35 }));
  for (const [hx, hz] of [
    [6, 12],
    [42, -8],
    [76, -10],
    [-32, -22],
    [22, -260],
  ]) {
    const hy = getTerrainHeight(hx, hz);
    const hyd = new THREE.Group();
    hyd.position.set(hx, hy, hz);
    const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.62, 10)), hydrantMat);
    body.position.y = 0.31;
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 10, 8)), hydrantMat);
    dome.position.y = 0.62;
    const nozzles = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.38, 8)), materials.chrome);
    nozzles.rotation.z = Math.PI / 2;
    nozzles.position.y = 0.48;
    hyd.add(body, dome, nozzles);
    worldGroup.add(hyd);
  }

  for (const [bx, bz, rot] of [
    [-6, 16, 0],
    [6, 16, 0],
    [-6, 28, Math.PI],
    [6, 28, Math.PI],
  ]) {
    const by = getTerrainHeight(bx, bz);
    const bench = new THREE.Group();
    bench.position.set(bx, by, bz);
    bench.rotation.y = rot;
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.07, 0.48)), materials.woodDeck);
    seat.position.set(0, 0.46, 0);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.42, 0.06)), materials.woodDeck);
    back.position.set(0, 0.72, -0.22);
    back.rotation.x = -0.18;
    for (const sx of [-0.72, 0.72]) {
      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.48, 0.48)), materials.iron);
      arm.position.set(sx, 0.24, 0);
      bench.add(arm);
    }
    bench.add(seat, back);
    worldGroup.add(bench);
  }

  // 1996 Market Canopy Stall in Grand Plaza + Barrels + Crates + Fences + Chimney Smoke
  const stallGroup = new THREE.Group();
  const stallY = getTerrainHeight(9.5, 4.5);
  stallGroup.position.set(9.5, stallY, 4.5);
  stallGroup.rotation.y = -0.5;
  const stallCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 1.0, 1.3)), materials.woodPast);
  stallCounter.position.y = 0.5;
  const stallAwning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.12, 2.0)), materials.fabricAwning);
  stallAwning.position.set(0, 2.45, 0.2);
  stallAwning.rotation.x = 0.22;
  for (const sx of [-1.4, 1.4]) {
    const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6)), materials.woodPast);
    p.position.set(sx, 1.2, -0.5);
    stallGroup.add(p);
  }
  const barrel1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 10)), materials.woodPast);
  barrel1.position.set(2.2, 0.48, 0.2);
  const crate1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.85, 0.85)), materials.woodPast);
  crate1.position.set(-2.1, 0.42, 0.3);
  stallGroup.add(stallCounter, stallAwning, barrel1, crate1);
  pastPropsGroup.add(stallGroup);

  // Intact Fences in Past vs Broken Fences in Present
  const fenceCoords: Array<[number, number, number]> = [
    [10, 18, 0.1],
    [-12, 26, -0.1],
    [-8, -4, 0.3],
    [14, 30, -0.1],
  ];
  for (const [fx, fz, rot] of fenceCoords) {
    const fy = getTerrainHeight(fx, fz);
    const pf = new THREE.Group();
    pf.position.set(fx, fy, fz);
    pf.rotation.y = rot;
    for (const ox of [-1.2, 0, 1.2]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 1.1, 0.16)), materials.woodPast);
      post.position.set(ox, 0.55, 0);
      pf.add(post);
    }
    const railTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.12, 0.1)), materials.woodPast);
    railTop.position.set(0, 0.85, 0);
    const railMid = railTop.clone();
    railMid.position.set(0, 0.45, 0);
    pf.add(railTop, railMid);
    pastPropsGroup.add(pf);

    const br = new THREE.Group();
    br.position.set(fx, fy, fz);
    br.rotation.y = rot;
    const post1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.95, 0.16)), materials.woodPresent);
    post1.position.set(-1.2, 0.45, 0);
    post1.rotation.z = 0.32;
    const fallen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.14, 0.12)), materials.woodPresent);
    fallen.position.set(0.1, 0.15, 0.2);
    fallen.rotation.set(0.2, 0.3, -0.12);
    br.add(post1, fallen);
    presentPropsGroup.add(br);
  }

  // Rising Chimney Smoke in 1996 Past
  const smokeCount = 36;
  const smokePos = new Float32Array(smokeCount * 3);
  const cotChimX = LANDMARKS.HARBORMASTER_HOUSE.x - 2.2;
  const cotChimZ = LANDMARKS.HARBORMASTER_HOUSE.z - 1.6;
  const cotChimY = cotY + 6.4;
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = cotChimX + (Math.random() - 0.5) * 0.6;
    smokePos[i * 3 + 1] = cotChimY + (i / smokeCount) * 8.5;
    smokePos[i * 3 + 2] = cotChimZ + (Math.random() - 0.5) * 0.6;
  }
  const smokeGeo = trackGeo(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = trackMat(
    new THREE.PointsMaterial({
      map: smokeTex,
      size: 1.9,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  pastPropsGroup.add(smokePoints);

  // --- 9. REALISTIC QAZVIN PLANE TREES (درختان چنار), PARK GROVES, ROCKS & GRASS ---
  const rand = mulberry32(4242);
  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number; isUrban: boolean }> = [];
  const rockTransforms: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  const grassTransforms: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];

  const landmarkCenters = Object.values(LANDMARKS);
  const isClearForNature = (x: number, z: number, minPad: number) => {
    if (isOnCityRoad(x, z, 2.2) || isOnWalkingPath(x, z)) return false;
    if (getStreamDepth(x, z) > 0.25) return false;
    for (const lm of landmarkCenters) {
      if (Math.hypot(x - lm.x, z - lm.z) < minPad) return false;
    }
    return true;
  };

  // Qazvin Plane Trees (درختان چنار خیابان‌های سپه، طالقانی، خیام، فردوسی، نادری و امام)
  const boulevardTrees: Array<[number, number]> = [
    [-8, 12],
    [8, 12],
    [-8, 30],
    [8, 30],
    [26, -3],
    [46, 2],
    [62, 6],
    [88, 12],
    [104, 16],
    [-28, -28],
    [-58, -32],
    [-12, 54],
    [-16, 98],
    [32, -52],
    [42, -104],
    [14, -248],
    [54, -42],
    [54, -84],
    [94, -124],
    [42, -162],
    [18, -196],
    [-36, 48],
    [-6, 134],
  ];
  const treeGrateGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.08, 1.5));
  for (const [bx, bz] of boulevardTrees) {
    if (isOnCityRoad(bx, bz, 0.8)) continue;
    const by = getTerrainHeight(bx, bz);
    treeTransforms.push({ x: bx, y: by, z: bz, s: 0.86, rot: rand() * Math.PI * 2, tint: 0.65, isUrban: true });
    physics.addCylinder(bx, bz, 0.34);
    const grate = new THREE.Mesh(treeGrateGeo, materials.iron);
    grate.position.set(bx, by + 0.04, bz);
    presentPropsGroup.add(grate);
  }

  // Park Groves inside Real Qazvin Parks (پارک ملت، پارک دهخدا، پارک هشت بهشت، بوستان الغدیر...)
  const targetParkTrees = quality === 'low' ? 140 : quality === 'medium' ? 240 : 340;
  for (let pi = 0; pi < QAZVIN_PARKS.length && treeTransforms.length < targetParkTrees; pi++) {
    const pk = QAZVIN_PARKS[pi];
    const perPark = Math.max(2, Math.min(10, Math.round(pk.r / 7)));
    for (let k = 0; k < perPark; k++) {
      const ang = rand() * Math.PI * 2;
      const rad = rand() * Math.max(3, pk.r * 0.72);
      const tx = pk.cx + Math.cos(ang) * rad;
      const tz = pk.cz + Math.sin(ang) * rad;
      if (!isClearForNature(tx, tz, 6.0)) continue;
      const ty = getTerrainHeight(tx, tz);
      const s = 0.72 + rand() * 0.42;
      treeTransforms.push({ x: tx, y: ty, z: tz, s, rot: rand() * Math.PI * 2, tint: rand(), isUrban: true });
      physics.addCylinder(tx, tz, 0.36 * s);
    }
  }

  // Foothill Orchards, Baghestan (باغستان سنتی قزوین) & Alborz Slopes across City Bounds
  const targetTrees = quality === 'low' ? 380 : quality === 'medium' ? 560 : 780;
  for (let attempt = 0; attempt < 4800 && treeTransforms.length < targetTrees; attempt++) {
    const x = CITY_BOUNDS.minX + 30 + rand() * (CITY_BOUNDS.maxX - CITY_BOUNDS.minX - 60);
    const z = CITY_BOUNDS.minZ + 30 + rand() * (CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ - 60);
    const y = getTerrainHeight(x, z);
    if (y < 0.8 || y > 38.0) continue;
    // Favor Baghestan orchards south/west, parks, & northern Barajin slopes over dense inner lots
    if (Math.hypot(x, z) < 340 && !isInPark(x, z) && rand() > 0.22) continue;
    if (!isClearForNature(x, z, 8.5)) continue;

    const s = 0.82 + rand() * 0.55;
    treeTransforms.push({ x, y, z, s, rot: rand() * Math.PI * 2, tint: rand(), isUrban: false });
    physics.addCylinder(x, z, 0.42 * s);
  }

  // Multi-branch curved trunk geometry (trunk + 3 primary limbs + root flare)
  const makeBranchingTrunkGeo = () => {
    const parts: THREE.BufferGeometry[] = [];
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, 1.8, -0.04),
      new THREE.Vector3(-0.08, 3.6, 0.08),
      new THREE.Vector3(0.04, 5.4, -0.03),
    ]);
    parts.push(new THREE.TubeGeometry(mainCurve, 10, 0.24, 8, false).toNonIndexed());

    const flare = new THREE.CylinderGeometry(0.24, 0.46, 1.15, 9).toNonIndexed();
    flare.translate(0, 0.56, 0);
    parts.push(flare);

    const branchDefs: Array<[number, number, number, number]> = [
      [1.05, 4.4, 0.48, 0.1],
      [-0.95, 4.8, -0.58, 0.1],
      [0.25, 5.4, -0.98, 0.09],
      [-0.65, 5.1, 0.88, 0.09],
    ];
    for (let bi = 0; bi < branchDefs.length; bi++) {
      const [bx, by, bz, br] = branchDefs[bi];
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 3.2 + bi * 0.35, 0),
        new THREE.Vector3(bx * 0.55, by - 0.35, bz * 0.55),
        new THREE.Vector3(bx, by, bz),
      ]);
      parts.push(new THREE.TubeGeometry(bCurve, 6, br, 6, false).toNonIndexed());
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return trackGeo(merged);
  };

  const trunkGeo = makeBranchingTrunkGeo();
  const canopyCardsGeo = trackGeo(buildBotanicalChenarCanopyGeo());

  const treeCount = treeTransforms.length;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, materials.bark, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyCardsGeo, materials.foliagePresent, treeCount);

  trunkInst.castShadow = quality !== 'low';
  canopyInst.castShadow = quality !== 'low';
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const t = treeTransforms[i];
    dummy.position.set(t.x, t.y - 0.15, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.s, t.s * (t.isUrban ? 0.92 : 1.04), t.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);

    tmpColor.setHSL(0.28 + (t.tint - 0.5) * 0.05, 0.18, 0.86 + t.tint * 0.16);
    canopyInst.setColorAt(i, tmpColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  worldGroup.add(trunkInst, canopyInst);

  // Wild botanical grass tufts across Qazvin Parks, Baghestan Orchards & Foothills
  const targetGrass = quality === 'low' ? 300 : quality === 'medium' ? 580 : 920;
  for (let attempt = 0; attempt < 3600 && grassTransforms.length < targetGrass; attempt++) {
    const x = CITY_BOUNDS.minX + 20 + rand() * (CITY_BOUNDS.maxX - CITY_BOUNDS.minX - 40);
    const z = CITY_BOUNDS.minZ + 20 + rand() * (CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ - 40);
    const y = getTerrainHeight(x, z);
    if (y < 0.6 || y > 24.0) continue;
    if (isOnCityRoad(x, z, 1.5) || isOnWalkingPath(x, z)) continue;
    grassTransforms.push({ x, y, z, s: 0.7 + rand() * 0.75, rot: rand() * Math.PI * 2 });
  }
  const grassGeo = trackGeo(buildBotanicalGrassClumpGeo());
  const grassInst = new THREE.InstancedMesh(grassGeo, materials.grassPresent, grassTransforms.length);
  for (let i = 0; i < grassTransforms.length; i++) {
    const g = grassTransforms[i];
    dummy.position.set(g.x, g.y - 0.05, g.z);
    dummy.rotation.set(0, g.rot, 0);
    dummy.scale.set(g.s, g.s, g.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  grassInst.computeBoundingSphere();
  worldGroup.add(grassInst);

  // Alborz Foothill & Arnazak Riverbed Boulders outside Qazvin streets
  const targetRocks = quality === 'low' ? 90 : 180;
  for (let attempt = 0; attempt < 1600 && rockTransforms.length < targetRocks; attempt++) {
    const x = CITY_BOUNDS.minX + 40 + rand() * (CITY_BOUNDS.maxX - CITY_BOUNDS.minX - 80);
    const z = CITY_BOUNDS.minZ + 40 + rand() * (CITY_BOUNDS.maxZ - CITY_BOUNDS.minZ - 80);
    const y = getTerrainHeight(x, z);
    if (y < -0.5) continue;
    if (Math.hypot(x, z) < 280 && rand() > 0.15) continue;
    if (!isClearForNature(x, z, 6.5)) continue;
    const s = 0.65 + rand() * 1.45;
    rockTransforms.push({ x, y, z, s, rot: rand() * Math.PI * 2 });
    if (s > 1.0) {
      physics.addCylinder(x, z, 0.85 * s);
    }
  }
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 1));
  const rockInst = new THREE.InstancedMesh(rockGeo, materials.rock, rockTransforms.length);
  rockInst.castShadow = quality !== 'low';
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockTransforms.length; i++) {
    const r = rockTransforms[i];
    dummy.position.set(r.x, r.y + r.s * 0.28, r.z);
    dummy.rotation.set(r.rot * 0.4, r.rot, r.rot * 0.2);
    dummy.scale.set(r.s * 1.2, r.s * 0.72, r.s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setScalar(0.75 + (i % 7) * 0.05);
    rockInst.setColorAt(i, tmpColor);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // --- 10. TIME ANCHOR MONUMENTS ---
  const anchorMeshes: Array<{ crystal: THREE.Mesh; ring: THREE.Mesh }> = [];
  for (const anc of TIME_ANCHORS) {
    const g = new THREE.Group();
    const ay = getTerrainHeight(anc.x, anc.z);
    g.position.set(anc.x, ay, anc.z);

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.85, 0.8, 8)), materials.stone);
    plinth.position.y = 0.4;
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.75, 0.06, 8, 24)), materials.brass);
    ring.position.y = 1.65;
    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.42, 0)), materials.anchorCrystal);
    crystal.position.y = 1.65;

    g.add(plinth, ring, crystal);
    worldGroup.add(g);
    anchorMeshes.push({ crystal, ring });
  }

  // --- 11. OBJECTIVE WAYPOINT LIGHT PILLAR ---
  const waypointGroup = new THREE.Group();
  const wpPillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.55, 26, 12, 1, true)), materials.waypointBeam);
  wpPillar.position.y = 13;
  const wpRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.1, 0.05, 8, 28)), materials.waypointBeam);
  wpRing.rotation.x = Math.PI / 2;
  wpRing.position.y = 0.35;
  waypointGroup.add(wpPillar, wpRing);
  worldGroup.add(waypointGroup);

  // --- 11B. 3D IN-WORLD GPS NAVIGATION ROUTE RIBBON, ANIMATED CHEVRONS & DESTINATION BEACON ---
  const navRouteGroup = new THREE.Group();
  navRouteGroup.visible = false;
  const MAX_NAV_QUADS = 520;
  const navRibbonPositions = new Float32Array(MAX_NAV_QUADS * 6 * 3);
  const navRibbonGeo = trackGeo(new THREE.BufferGeometry());
  navRibbonGeo.setAttribute('position', new THREE.BufferAttribute(navRibbonPositions, 3));
  navRibbonGeo.setDrawRange(0, 0);
  const navRibbonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const navRibbonMesh = new THREE.Mesh(navRibbonGeo, navRibbonMat);
  navRibbonMesh.frustumCulled = false;
  navRibbonMesh.renderOrder = 4;

  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.72);
  chevronShape.lineTo(0.62, -0.35);
  chevronShape.lineTo(0.32, -0.52);
  chevronShape.lineTo(0, 0.08);
  chevronShape.lineTo(-0.32, -0.52);
  chevronShape.lineTo(-0.62, -0.35);
  chevronShape.closePath();
  const chevronGeo = trackGeo(new THREE.ShapeGeometry(chevronShape));
  chevronGeo.rotateX(-Math.PI / 2);
  const navChevronMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#a7f3d0',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const MAX_NAV_CHEVRONS = 72;
  const navChevronInst = new THREE.InstancedMesh(chevronGeo, navChevronMat, MAX_NAV_CHEVRONS);
  navChevronInst.frustumCulled = false;
  navChevronInst.count = 0;
  navChevronInst.renderOrder = 5;

  const navDestGroup = new THREE.Group();
  const navDestMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const navDestPillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.65, 36, 14, 1, true)), navDestMat);
  navDestPillar.position.y = 18;
  const navDestRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.5, 0.09, 8, 28)), navDestMat);
  navDestRing.rotation.x = Math.PI / 2;
  navDestRing.position.y = 0.35;
  const navDestDiamond = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.65, 0)), navChevronMat);
  navDestDiamond.position.y = 3.1;
  navDestGroup.add(navDestPillar, navDestRing, navDestDiamond);

  navRouteGroup.add(navRibbonMesh, navChevronInst, navDestGroup);
  worldGroup.add(navRouteGroup);

  let lastNavRouteSig = '';
  const navSamples: Array<{ x: number; y: number; z: number; yaw: number; dist: number }> = [];
  const navDummy = new THREE.Object3D();

  // --- 12. INTERACTABLE STORY OBJECTS & PROPS ---
  const makeBeaconProp = (x: number, z: number, color: string, scale = 1.0) => {
    const g = new THREE.Group();
    const y = getTerrainHeight(x, z);
    g.position.set(x, y, z);
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75 * scale, 0.5 * scale, 0.55 * scale)), materials.brass);
    base.position.y = 0.25 * scale;
    const orbMat = trackMat(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.9 }));
    const orb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18 * scale, 10, 10)), orbMat);
    orb.position.y = 0.68 * scale;
    g.add(base, orb);
    worldGroup.add(g);
    return g;
  };

  const propTimberKit = makeBeaconProp(LANDMARKS.WORKSHOP.x + 3.5, LANDMARKS.WORKSHOP.z + 2.2, '#f59e0b', 1.15);
  const propShutterPins = makeBeaconProp(LANDMARKS.WORKSHOP.x - 2.5, LANDMARKS.WORKSHOP.z + 3.6, '#fbbf24', 0.95);
  const propPrismBox = makeBeaconProp(LANDMARKS.WORKSHOP.x + 0.5, LANDMARKS.WORKSHOP.z + 3.8, '#22d3ee', 1.2);
  const propRegulator = makeBeaconProp(LANDMARKS.LIGHTHOUSE.x + 1.8, LANDMARKS.LIGHTHOUSE.z + 4.8, '#38bdf8', 1.2);
  const propLhConsole = makeBeaconProp(LANDMARKS.LIGHTHOUSE.x - 1.8, LANDMARKS.LIGHTHOUSE.z + 4.8, '#fbbf24', 1.2);
  const propCottageChart = makeBeaconProp(LANDMARKS.HARBORMASTER_HOUSE.x + 0.6, LANDMARKS.HARBORMASTER_HOUSE.z + 3.8, '#34d399', 0.95);
  const propStrongbox = makeBeaconProp(LANDMARKS.SUNKEN_STRONGBOX.x, LANDMARKS.SUNKEN_STRONGBOX.z, '#f59e0b', 1.15);
  const propChronoBeacon = makeBeaconProp(LANDMARKS.CHRONO_BEACON_ORIG.x, LANDMARKS.CHRONO_BEACON_ORIG.z, '#22d3ee', 1.1);
  const propResonantShard = makeBeaconProp(LANDMARKS.CHRONO_BEACON_MOVED.x, LANDMARKS.CHRONO_BEACON_MOVED.z, '#a855f7', 1.0);
  const propSeaCaveCache = makeBeaconProp(LANDMARKS.SEA_CAVE_CACHE.x, LANDMARKS.SEA_CAVE_CACHE.z, '#38bdf8', 1.15);
  const propLabReport = makeBeaconProp(LANDMARKS.RESEARCH_STATION.x + 2.2, LANDMARKS.RESEARCH_STATION.z + 4.0, '#22d3ee', 0.95);

  // --- 13. RAIN, SNOW & TEMPORAL WARP PARTICLES ---
  const rainCount = quality === 'low' ? 360 : 900;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 68;
    rainPos[i * 3 + 1] = Math.random() * 24;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  const rainStreakCanvas = document.createElement('canvas');
  rainStreakCanvas.width = 16;
  rainStreakCanvas.height = 64;
  const rCtx = rainStreakCanvas.getContext('2d')!;
  const rGrad = rCtx.createLinearGradient(8, 0, 8, 64);
  rGrad.addColorStop(0, 'rgba(200, 224, 244, 0)');
  rGrad.addColorStop(0.35, 'rgba(205, 228, 248, 0.65)');
  rGrad.addColorStop(0.75, 'rgba(220, 236, 250, 0.82)');
  rGrad.addColorStop(1, 'rgba(200, 224, 244, 0)');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(6, 0, 4, 64);
  const rainStreakTex = new THREE.CanvasTexture(rainStreakCanvas);
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    map: rainStreakTex,
    color: '#cce2f6',
    size: 0.62,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  worldGroup.add(rainPoints);

  const snowCount = quality === 'low' ? 300 : 720;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 68;
    snowPos[i * 3 + 1] = Math.random() * 24;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    map: smokeTex,
    color: '#f1f5f9',
    size: 0.42,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = false;
  worldGroup.add(snowPoints);

  const warpCount = 240;
  const warpPos = new Float32Array(warpCount * 3);
  for (let i = 0; i < warpCount; i++) {
    const a = (i / warpCount) * Math.PI * 2 * 5;
    const r = 1.2 + Math.random() * 4.2;
    warpPos[i * 3] = Math.cos(a) * r;
    warpPos[i * 3 + 1] = Math.random() * 5.0;
    warpPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const warpGeo = trackGeo(new THREE.BufferGeometry());
  warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
  const warpMat = new THREE.PointsMaterial({
    color: '#38bdf8',
    size: 0.24,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const warpBurstPoints = new THREE.Points(warpGeo, warpMat);
  warpBurstPoints.visible = false;
  worldGroup.add(warpBurstPoints);

  // --- 14. BILINGUAL INTERACTABLES REGISTRY ---
  const interactables: InteractableDef[] = [
    ...TIME_ANCHORS.map((a) => ({
      id: a.id,
      name: a.name,
      nameFa: a.nameFa,
      hint: 'Activate Chrono-Astrolabe [Q / E]',
      hintFa: 'باز کردن دستگاه سفر در زمان [Q / E]',
      x: a.x,
      z: a.z,
      radius: 3.8,
      era: 'both' as const,
      type: 'anchor' as const,
    })),
    {
      id: 'int_present_lh_inspect',
      name: 'Darkened Sardar Beacon Lantern Door',
      nameFa: 'درِ برج چراغ و آب‌انبار سردار',
      hint: 'Inspect Beacon Maintenance Log [E]',
      hintFa: 'بررسی گزارش خرابی برج چراغ [E]',
      x: LANDMARKS.LIGHTHOUSE.x,
      z: LANDMARKS.LIGHTHOUSE.z + 5.2,
      radius: 3.9,
      era: 'present',
      type: 'clue',
    },
    {
      id: 'int_workshop_timber',
      name: 'Oak Timber & Iron Bolts',
      nameFa: 'تیرهای بلوط و پیچ‌های آهنی',
      hint: 'Collect Bridge Repair Kit [E]',
      hintFa: 'برداشتن وسایل ساخت پل ارنزک [E]',
      x: LANDMARKS.WORKSHOP.x + 3.5,
      z: LANDMARKS.WORKSHOP.z + 2.2,
      radius: 3.3,
      era: 'past',
      type: 'pickup',
    },
    {
      id: 'int_workshop_shutters',
      name: 'Forged Storm Shutter Braces',
      nameFa: 'بست‌های آهنی پنجره طوفان‌گیر',
      hint: 'Take Storm Shutter Braces [E]',
      hintFa: 'برداشتن بست‌های ایمن‌سازی عمارت [E]',
      x: LANDMARKS.WORKSHOP.x - 2.5,
      z: LANDMARKS.WORKSHOP.z + 3.6,
      radius: 3.1,
      era: 'past',
      type: 'pickup',
    },
    {
      id: 'int_workshop_prism',
      name: 'Dabbaghan Brass Lockbox',
      nameFa: 'صندوقچه برنجی کارگاه دباغان',
      hint: 'Recover Mercury-Brass Fresnel Prism [E]',
      hintFa: 'برداشتن منشور نوری گمشده [E]',
      x: LANDMARKS.WORKSHOP.x + 0.5,
      z: LANDMARKS.WORKSHOP.z + 3.8,
      radius: 3.3,
      era: 'past',
      type: 'pickup',
    },
    {
      id: 'int_bridge_repair',
      name: 'Arnazak Bridge Abutment',
      nameFa: 'پایه پل خراب ارنزک',
      hint: 'Rebuild Arnazak Bridge (Requires Timber Kit) [E]',
      hintFa: 'بازسازی پل ارنزک (نیاز به تیرهای چوبی) [E]',
      x: LANDMARKS.BRIDGE.x + 6.5,
      z: LANDMARKS.BRIDGE.z,
      radius: 4.3,
      era: 'past',
      type: 'mechanism',
      hiddenIfFlag: 'BRIDGE_REPAIRED',
    },
    {
      id: 'int_bridge_wreck_clue',
      name: 'Collapsed Arnazak Timbers',
      nameFa: 'بقایای پل فروریخته ارنزک',
      hint: 'Examine Collapsed Bridge [E]',
      hintFa: 'بررسی بقایای پل [E]',
      x: LANDMARKS.BRIDGE.x + 6.5,
      z: LANDMARKS.BRIDGE.z,
      radius: 4.0,
      era: 'present',
      type: 'clue',
      hiddenIfFlag: 'BRIDGE_REPAIRED',
    },
    {
      id: 'int_sluice_wheel',
      name: 'Qanat Water Sluice Wheel',
      nameFa: 'چرخ دریچه آب قنات',
      hint: 'Turn Sluice Wheel to Divert Stream [E]',
      hintFa: 'چرخاندن دریچه و انحراف مسیر رودخانه [E]',
      x: LANDMARKS.SLUICE_MILL.x - 0.5,
      z: LANDMARKS.SLUICE_MILL.z + 2.6,
      radius: 3.5,
      era: 'past',
      type: 'mechanism',
    },
    {
      id: 'int_sunken_strongbox',
      name: 'Canal Brass Strongbox',
      nameFa: 'صندوقچه برنجی بستر قنات',
      hint: 'Inspect Canal Strongbox [E]',
      hintFa: 'باز کردن صندوقچه کانال [E]',
      x: LANDMARKS.SUNKEN_STRONGBOX.x,
      z: LANDMARKS.SUNKEN_STRONGBOX.z,
      radius: 3.5,
      era: 'present',
      type: 'pickup',
    },
    {
      id: 'int_cottage_shutter',
      name: 'Qajar Heritage Manor Shutters',
      nameFa: 'پنجره‌های عمارت قاجاری',
      hint: 'Reinforce Manor Shutters [E]',
      hintFa: 'محکم کردن عمارت در برابر طوفان آینده [E]',
      x: LANDMARKS.HARBORMASTER_HOUSE.x + 0.6,
      z: LANDMARKS.HARBORMASTER_HOUSE.z + 3.8,
      radius: 3.5,
      era: 'past',
      type: 'mechanism',
      hiddenIfFlag: 'HOUSE_STORM_SHUTTERED',
    },
    {
      id: 'int_cottage_chart',
      name: '1996 Calibration Chart Desk',
      nameFa: 'میز برگه کالیبراسیون ۱۹۹۶',
      hint: 'Read Preserved Calibration Chart [E]',
      hintFa: 'برداشتن برگه کد کالیبراسیون ۴-۷-۲ [E]',
      x: LANDMARKS.HARBORMASTER_HOUSE.x + 0.6,
      z: LANDMARKS.HARBORMASTER_HOUSE.z + 3.8,
      radius: 3.5,
      era: 'present',
      type: 'pickup',
      requiresFlag: 'HOUSE_STORM_SHUTTERED',
    },
    {
      id: 'int_lab_report',
      name: 'Daneshgah Research Ledger',
      nameFa: 'دفتر گزارش مرکز پژوهش دانشگاه',
      hint: 'Read Incident Report [E]',
      hintFa: 'خواندن گزارش محرمانه آزمایشگاه [E]',
      x: LANDMARKS.RESEARCH_STATION.x + 2.2,
      z: LANDMARKS.RESEARCH_STATION.z + 4.0,
      radius: 3.3,
      era: 'past',
      type: 'clue',
    },
    {
      id: 'int_chrono_beacon',
      name: '1996 Geomagnetic Survey Beacon',
      nameFa: 'بیکن نقشه‌برداری ۱۹۹۶',
      hint: 'Relocate Survey Beacon East [E]',
      hintFa: 'جابه‌جایی بیکن به شرق (خیابان خیام) [E]',
      x: LANDMARKS.CHRONO_BEACON_ORIG.x,
      z: LANDMARKS.CHRONO_BEACON_ORIG.z,
      radius: 3.2,
      era: 'past',
      type: 'mechanism',
      hiddenIfFlag: 'CHRONO_BEACON_MOVED',
    },
    {
      id: 'int_resonant_shard',
      name: 'Exposed Resonant Quartz Shard',
      nameFa: 'کریستال تشدیدگر زمانی',
      hint: 'Collect Temporal Quartz Shard [E]',
      hintFa: 'برداشتن کریستال کوارتز [E]',
      x: LANDMARKS.CHRONO_BEACON_MOVED.x,
      z: LANDMARKS.CHRONO_BEACON_MOVED.z,
      radius: 3.4,
      era: 'present',
      type: 'pickup',
      requiresFlag: 'CHRONO_BEACON_MOVED',
    },
    {
      id: 'int_lh_regulator',
      name: 'Fresnel Frequency Regulator',
      nameFa: 'رگولاتور تنظیم فرکانس برج سردار',
      hint: 'Calibrate Regulator Dials (Puzzle) [E]',
      hintFa: 'حل معمای تنظیم فرکانس ۴-۷-۲ [E]',
      x: LANDMARKS.LIGHTHOUSE.x + 1.8,
      z: LANDMARKS.LIGHTHOUSE.z + 4.8,
      radius: 3.6,
      era: 'past',
      type: 'puzzle',
    },
    {
      id: 'int_lh_console',
      name: 'Sardar Beacon Power Console',
      nameFa: 'کنسول اصلی برق برج سردار',
      hint: 'Install Prism & Engage Breaker [E]',
      hintFa: 'نصب منشور و روشن کردن برج چراغ [E]',
      x: LANDMARKS.LIGHTHOUSE.x - 1.8,
      z: LANDMARKS.LIGHTHOUSE.z + 4.8,
      radius: 3.6,
      era: 'past',
      type: 'mechanism',
    },
    {
      id: 'int_facility_bulkhead',
      name: 'Barajin Underground Bulkhead',
      nameFa: 'درِ فولادی رصدخانه زیرزمینی باراجین',
      hint: 'Inspect Subsurface Bulkhead [E]',
      hintFa: 'بررسی درِ پناهگاه زیرزمینی [E]',
      x: LANDMARKS.TEMPORAL_FACILITY.x,
      z: LANDMARKS.TEMPORAL_FACILITY.z + 3.2,
      radius: 3.8,
      era: 'both',
      type: 'door',
    },
    {
      id: 'int_sea_cave_cache',
      name: 'Illuminated Cistern Logbook',
      nameFa: 'دفترچه آب‌انبار روشن‌شده',
      hint: 'Inspect Hidden Cistern Route Cache [E]',
      hintFa: 'بررسی مسیر مخفی آب‌انبار سردار [E]',
      x: LANDMARKS.SEA_CAVE_CACHE.x,
      z: LANDMARKS.SEA_CAVE_CACHE.z,
      radius: 3.6,
      era: 'present',
      type: 'clue',
      requiresFlag: 'LIGHTHOUSE_POWER_RESTORED',
    },
  ];

  // Build Enterable Building Interiors (House, Café, Bank, Office, Velvet Club)
  const interiors = buildBuildingInteriors(scene, materials, fabricNormal);
  interactables.push(...interiors.interactables);

  // --- 15. WORLD STATE APPLICATION ---
  let lastDiverted = false;
  let lastEra: Era = 'present';

  const applyWorldState = (era: Era, flags: TimelineFlags, inventory: string[], clues: string[]) => {
    const diverted = flags.WATER_CHANNEL_DIVERTED;
    if (diverted !== lastDiverted || era !== lastEra) {
      rebuildTerrainHeights(era, flags);
      lastDiverted = diverted;
      lastEra = era;
    }

    for (const item of eraMaterialSwapTargets) {
      item.mesh.material = era === 'past' ? item.pastMat : item.presentMat;
    }

    for (const wm of windowMeshes) {
      wm.material = era === 'past' ? materials.windowGlowPast : materials.windowDarkPresent;
    }
    const cotLit = era === 'past' || flags.HOUSE_STORM_SHUTTERED;
    for (const cw of cottageWindowMeshes) {
      cw.material = cotLit ? materials.windowGlowPast : materials.windowDarkPresent;
    }

    const foliageMat = era === 'past' ? materials.foliagePast : materials.foliagePresent;
    canopyInst.material = foliageMat;

    grassInst.material = era === 'past' ? materials.grassPast : materials.grassPresent;
    grassInst.visible = era === 'present';

    pastPropsGroup.visible = era === 'past';
    presentPropsGroup.visible = era === 'present';

    streamLowerSouth.visible = !flags.WATER_CHANNEL_DIVERTED;
    streamLowerWest.visible = flags.WATER_CHANNEL_DIVERTED;
    sluiceGatePlate.position.y = flags.WATER_CHANNEL_DIVERTED ? 1.55 : 0.7;

    const bridgeIntact = flags.BRIDGE_REPAIRED;
    bridgeIntactGroup.visible = bridgeIntact;
    bridgeBrokenGroup.visible = !bridgeIntact;
    physics.setBoxActive('col_bridge_gap', !bridgeIntact);

    const cottageIntact = era === 'past' || flags.HOUSE_STORM_SHUTTERED;
    cotIntactRoof.visible = cottageIntact;
    cotRuinedRoof.visible = !cottageIntact;

    const lhPowered = flags.LIGHTHOUSE_POWER_RESTORED;
    lighthouseBeamPivot.visible = lhPowered;
    lighthousePointLight.intensity = lhPowered ? 5.2 : 0;
    if (flags.LIGHTHOUSE_RESONANCE_MODE) {
      materials.beaconBeam.color.set('#38bdf8');
      lighthousePointLight.color.set('#38bdf8');
      materials.lanternGlow.emissive.set('#22d3ee');
    } else {
      materials.beaconBeam.color.set('#ffe8a8');
      lighthousePointLight.color.set('#ffdf94');
      materials.lanternGlow.emissive.set('#ffb84d');
    }
    lhLensCore.visible = era === 'past' || lhPowered;

    const facOpen = era === 'present' && (flags.FACILITY_UNLOCKED || flags.LIGHTHOUSE_POWER_RESTORED);
    facBulkheadDoor.position.x = facOpen ? 2.1 : 0;
    facInnerGlow.visible = facOpen;

    propTimberKit.visible = era === 'past' && !inventory.includes('bridge_timber_kit') && !flags.BRIDGE_REPAIRED;
    propShutterPins.visible = era === 'past' && !inventory.includes('storm_bracing_pins') && !flags.HOUSE_STORM_SHUTTERED;
    propPrismBox.visible = era === 'past' && !inventory.includes('fresnel_prism') && !flags.PRISM_INSTALLED;
    propRegulator.visible = era === 'past';
    propLhConsole.visible = era === 'past';
    propLabReport.visible = era === 'past' && !clues.includes('clue_chronos_sabotage');

    propCottageChart.visible = era === 'present' && flags.HOUSE_STORM_SHUTTERED && !inventory.includes('calibration_chart');
    propStrongbox.visible = era === 'present' && !flags.STRONGBOX_OPENED;
    propStrongbox.position.y = getTerrainHeight(LANDMARKS.SUNKEN_STRONGBOX.x, LANDMARKS.SUNKEN_STRONGBOX.z, flags);

    propChronoBeacon.visible = era === 'past' && !flags.CHRONO_BEACON_MOVED;
    propResonantShard.visible = era === 'present' && flags.CHRONO_BEACON_MOVED && !inventory.includes('temporal_shard');
    propSeaCaveCache.visible = era === 'present' && flags.LIGHTHOUSE_POWER_RESTORED;

    materials.anchorCrystal.uniforms.uEraMix.value = era === 'past' ? 1.0 : 0.0;
  };

  // --- 16. DYNAMIC ENVIRONMENT & WAYPOINT UPDATE ---
  const cTopDayPast = new THREE.Color('#2d68a1');
  const cTopDayPresent = new THREE.Color('#3b73a8');
  const cTopNight = new THREE.Color('#091322');
  const cHorizPast = new THREE.Color('#e2c9a6');
  const cHorizPresent = new THREE.Color('#b8c9d4');
  const cHorizNight = new THREE.Color('#132133');
  const cFog = new THREE.Color();

  const updateDynamic = (
    dt: number,
    elapsed: number,
    era: Era,
    timeOfDay: number,
    weather: WeatherState,
    flags: TimelineFlags,
    playerPos: THREE.Vector3,
    warpProgress: number,
    guide: ObjectiveGuide,
    activeInteriorId: BuildingInteriorId | null,
    lightningFlash = 0,
    policeActive = false,
    navigationRoute: ActiveNavigationRoute | null = null,
  ) => {
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const sunDir = new THREE.Vector3(sunX * 0.75, Math.max(-0.25, sunY), -0.45).normalize();

    const snapX = Math.round(playerPos.x * 0.5) * 2;
    const snapZ = Math.round(playerPos.z * 0.5) * 2;
    sunLight.position.copy(sunDir).multiplyScalar(140).add(new THREE.Vector3(snapX, 0, snapZ));
    sunLight.target.position.set(snapX, 2, snapZ);

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.16) / 0.55, 0, 1);
    const nightFactor = 1 - dayFactor;
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.04) * 3.8, 0, 1) * (weather === 'storm' ? 0.2 : 1.0);
    const stormFactor = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.35 : 0.0;
    const snowFactor = weather === 'snow' ? 1.0 : 0.0;

    const weatherSunDamp = weather === 'storm' ? 0.38 : weather === 'rain' ? 0.62 : weather === 'snow' ? 0.72 : weather === 'mist' ? 0.8 : 1.0;
    sunLight.intensity = (0.28 + dayFactor * (era === 'past' ? 2.35 : 2.15)) * weatherSunDamp + lightningFlash * 3.8;
    if (lightningFlash > 0.05) {
      sunLight.color.set('#dceeff');
    } else if (sunsetFactor > 0.25) {
      sunLight.color.set('#ffab73');
    } else if (era === 'past') {
      sunLight.color.set('#ffe2b0');
    } else {
      sunLight.color.set('#fff5e6');
    }

    hemiLight.color.set(
      weather === 'storm' ? '#586778' : weather === 'snow' ? '#dce5ef' : era === 'past' ? '#c2dcf2' : '#aed0ed',
    );
    hemiLight.groundColor.set(weather === 'snow' ? '#7b8591' : era === 'past' ? '#766b56' : '#585852');
    hemiLight.intensity = (0.38 + dayFactor * (era === 'past' ? 0.72 : 0.68)) + lightningFlash * 1.4;

    materials.skyDome.uniforms.uSunDir.value.copy(sunDir);
    materials.skyDome.uniforms.uNightFactor.value = nightFactor;
    materials.skyDome.uniforms.uSunsetFactor.value = sunsetFactor;
    materials.skyDome.uniforms.uStormFactor.value = stormFactor;
    materials.skyDome.uniforms.uSnowFactor.value = snowFactor;

    const topDay = era === 'past' ? cTopDayPast : cTopDayPresent;
    const horizDay = era === 'past' ? cHorizPast : cHorizPresent;
    cFog.copy(horizDay).lerp(cHorizNight, nightFactor);
    if (sunsetFactor > 0.1) cFog.lerp(new THREE.Color('#e29276'), sunsetFactor * 0.42);
    if (weather === 'storm') cFog.lerp(new THREE.Color('#25313e'), 0.55);
    else if (weather === 'snow') cFog.lerp(new THREE.Color('#b6c2cf'), 0.6);

    materials.skyDome.uniforms.uTopColor.value.copy(topDay).lerp(cTopNight, nightFactor);
    materials.skyDome.uniforms.uHorizonColor.value.copy(cFog);

    // Physical Preetham atmospheric sky (daytime/golden hour) vs storm/night skydome
    const usePhysicalSky = dayFactor > 0.14 && weather !== 'storm' && weather !== 'snow' && lightningFlash < 0.05;
    physicalSky.visible = usePhysicalSky;
    skyMesh.visible = !usePhysicalSky;
    if (usePhysicalSky) {
      physicalSky.material.uniforms.sunPosition.value.copy(sunDir);
      physicalSky.material.uniforms.turbidity.value = weather === 'mist' ? 8.5 : weather === 'rain' ? 6.5 : sunsetFactor > 0.25 ? 6.0 : 3.4;
      physicalSky.material.uniforms.rayleigh.value = sunsetFactor > 0.25 ? 2.4 : 1.55;
      physicalSky.material.uniforms.cloudCoverage.value = weather === 'rain' ? 0.72 : weather === 'mist' ? 0.56 : 0.34;
      physicalSky.material.uniforms.cloudDensity.value = weather === 'rain' ? 0.7 : 0.42;
      physicalSky.material.uniforms.time.value = elapsed;
    }

    // Wet road glossy reflections during rain/storm
    const isWet = weather === 'rain' || weather === 'storm';
    materials.asphaltRoad.roughness = isWet ? 0.24 : 0.86;
    materials.asphaltRoad.metalness = isWet ? 0.25 : 0.04;
    materials.cobble.roughness = isWet ? 0.34 : 0.90;

    // Night illumination on streetlights, skyscraper glass & warm lanterns
    materials.ledGlow.emissiveIntensity = 0.9 + nightFactor * 2.1;
    materials.lanternGlow.emissiveIntensity = 1.0 + nightFactor * 1.8;
    materials.windowGlowPast.emissiveIntensity = 0.4 + nightFactor * 1.1;

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(cFog);
      scene.fog.density = activeInteriorId
        ? 0.0002
        : weather === 'mist'
          ? 0.0052
          : weather === 'storm'
            ? 0.0044
            : weather === 'snow'
              ? 0.0038
              : era === 'past'
                ? 0.00105
                : 0.00118;
    }

    // Pulse skyscraper aviation beacons & Police lightbars
    if (era === 'present') {
      const pulse = Math.sin(elapsed * 3.4) > 0.2 ? 3.2 : 0.25;
      for (let i = 0; i < blinkingBeacons.length; i++) {
        (blinkingBeacons[i].material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
      }
    }
    const redFlash = Math.sin(elapsed * 14) > 0;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v.isPolice) continue;
      const rMesh = v.mesh.userData.policeLightRed as THREE.Mesh | undefined;
      const bMesh = v.mesh.userData.policeLightBlue as THREE.Mesh | undefined;
      if (rMesh && bMesh) {
        const rm = rMesh.material as THREE.MeshStandardMaterial;
        const bm = bMesh.material as THREE.MeshStandardMaterial;
        if (policeActive) {
          rm.emissiveIntensity = redFlash ? 4.5 : 0.2;
          bm.emissiveIntensity = redFlash ? 0.2 : 4.5;
        } else {
          rm.emissiveIntensity = 0.6;
          bm.emissiveIntensity = 0.6;
        }
      }
    }

    // Objective Waypoint Pillar
    const wpY = getTerrainHeight(guide.targetX, guide.targetZ, flags);
    waypointGroup.position.set(guide.targetX, wpY, guide.targetZ);
    wpRing.rotation.z = elapsed * 1.4;
    materials.waypointBeam.color.set(guide.targetEra === 'past' ? '#f59e0b' : '#22d3ee');
    materials.waypointBeam.opacity = 0.18 + Math.sin(elapsed * 2.5) * 0.06;

    // 3D In-World GPS Navigation Route Ribbon + Streaming Chevrons + Destination Pin
    if (navigationRoute && !activeInteriorId && navigationRoute.points.length >= 2) {
      navRouteGroup.visible = true;
      const pts = navigationRoute.points;
      const sig = `${pts.length}_${pts[0][0].toFixed(1)}_${pts[0][1].toFixed(1)}_${navigationRoute.destX.toFixed(1)}_${navigationRoute.destZ.toFixed(1)}_${flags.WATER_CHANNEL_DIVERTED ? 1 : 0}`;
      if (sig !== lastNavRouteSig) {
        lastNavRouteSig = sig;
        navSamples.length = 0;

        let quadCount = 0;
        let accumDist = 0;
        const posArr = navRibbonPositions;
        const hw = 0.65;

        for (let i = 0; i < pts.length - 1 && quadCount < MAX_NAV_QUADS; i++) {
          const ax = pts[i][0];
          const az = pts[i][1];
          const bx = pts[i + 1][0];
          const bz = pts[i + 1][1];
          const segLen = Math.hypot(bx - ax, bz - az);
          if (segLen < 0.25) continue;

          const yaw = Math.atan2(bx - ax, bz - az);
          const nx = -(bz - az) / segLen;
          const nz = (bx - ax) / segLen;
          const subSteps = Math.max(1, Math.min(20, Math.ceil(segLen / 12)));

          for (let s = 0; s < subSteps && quadCount < MAX_NAV_QUADS; s++) {
            const t0 = s / subSteps;
            const t1 = (s + 1) / subSteps;
            const p0x = ax + (bx - ax) * t0;
            const p0z = az + (bz - az) * t0;
            const p1x = ax + (bx - ax) * t1;
            const p1z = az + (bz - az) * t1;
            const y0 = getTerrainHeight(p0x, p0z, flags) + 0.24;
            const y1 = getTerrainHeight(p1x, p1z, flags) + 0.24;

            const v0x = p0x + nx * hw;
            const v0z = p0z + nz * hw;
            const v1x = p0x - nx * hw;
            const v1z = p0z - nz * hw;
            const v2x = p1x + nx * hw;
            const v2z = p1z + nz * hw;
            const v3x = p1x - nx * hw;
            const v3z = p1z - nz * hw;

            const base = quadCount * 18;
            posArr[base] = v0x; posArr[base + 1] = y0; posArr[base + 2] = v0z;
            posArr[base + 3] = v1x; posArr[base + 4] = y0; posArr[base + 5] = v1z;
            posArr[base + 6] = v2x; posArr[base + 7] = y1; posArr[base + 8] = v2z;

            posArr[base + 9] = v2x; posArr[base + 10] = y1; posArr[base + 11] = v2z;
            posArr[base + 12] = v1x; posArr[base + 13] = y0; posArr[base + 14] = v1z;
            posArr[base + 15] = v3x; posArr[base + 16] = y1; posArr[base + 17] = v3z;
            quadCount++;

            navSamples.push({ x: p0x, y: y0 + 0.06, z: p0z, yaw, dist: accumDist });
            accumDist += segLen / subSteps;
          }
        }
        const lastPt = pts[pts.length - 1];
        const lastY = getTerrainHeight(lastPt[0], lastPt[1], flags) + 0.30;
        const lastYaw = navSamples.length > 0 ? navSamples[navSamples.length - 1].yaw : 0;
        navSamples.push({ x: lastPt[0], y: lastY, z: lastPt[1], yaw: lastYaw, dist: accumDist });

        (navRibbonGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        navRibbonGeo.setDrawRange(0, quadCount * 6);
        navRibbonGeo.computeBoundingSphere();

        const destY = getTerrainHeight(navigationRoute.destX, navigationRoute.destZ, flags);
        navDestGroup.position.set(navigationRoute.destX, destY, navigationRoute.destZ);
      }

      // Stream glowing 3D chevron arrows along the route toward destination
      if (navSamples.length >= 2) {
        const totalNavDist = navSamples[navSamples.length - 1].dist;
        const spacing = 11;
        const phase = (elapsed * 6.5) % spacing;
        let chevCount = 0;
        let sampleIdx = 0;
        for (let d = phase + 2.5; d < Math.min(totalNavDist - 2, MAX_NAV_CHEVRONS * spacing) && chevCount < MAX_NAV_CHEVRONS; d += spacing) {
          while (sampleIdx < navSamples.length - 2 && navSamples[sampleIdx + 1].dist < d) {
            sampleIdx++;
          }
          const a = navSamples[sampleIdx];
          const b = navSamples[sampleIdx + 1];
          const span = Math.max(0.001, b.dist - a.dist);
          const alpha = THREE.MathUtils.clamp((d - a.dist) / span, 0, 1);
          navDummy.position.set(
            a.x + (b.x - a.x) * alpha,
            a.y + (b.y - a.y) * alpha + 0.04,
            a.z + (b.z - a.z) * alpha,
          );
          navDummy.rotation.set(0, a.yaw, 0);
          navDummy.scale.setScalar(1.0);
          navDummy.updateMatrix();
          navChevronInst.setMatrixAt(chevCount, navDummy.matrix);
          chevCount++;
        }
        navChevronInst.count = chevCount;
        navChevronInst.instanceMatrix.needsUpdate = true;
      } else {
        navChevronInst.count = 0;
      }

      navDestRing.rotation.z = -elapsed * 1.8;
      navDestDiamond.rotation.y = elapsed * 2.2;
      navDestDiamond.position.y = 3.0 + Math.sin(elapsed * 2.8) * 0.35;
      navDestMat.opacity = 0.28 + Math.sin(elapsed * 3.2) * 0.08;
    } else {
      navRouteGroup.visible = false;
    }

    // Chimney smoke rise in 1996 Past
    if (era === 'past') {
      const sArr = smokeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sArr.count; i++) {
        let sy = sArr.getY(i) + dt * 1.35;
        let sx = sArr.getX(i) + dt * 0.25;
        if (sy > cotChimY + 8.5) {
          sy = cotChimY;
          sx = cotChimX + (Math.random() - 0.5) * 0.35;
        }
        sArr.setY(i, sy);
        sArr.setX(i, sx);
      }
      sArr.needsUpdate = true;
    }

    if (flags.LIGHTHOUSE_POWER_RESTORED) {
      lighthouseBeamPivot.rotation.y += dt * 0.55;
    }

    sluiceWheel.rotation.x += dt * (flags.WATER_CHANNEL_DIVERTED ? 1.9 : 0.9);

    for (let i = 0; i < anchorMeshes.length; i++) {
      const a = anchorMeshes[i];
      a.crystal.rotation.y = elapsed * 0.9 + i;
      a.ring.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.5;
      a.ring.rotation.y = elapsed * 0.6;
    }

    interiors.updateDynamic(dt, elapsed, activeInteriorId, playerPos);

    // Rain / Storm Precipitation
    const showRain = !activeInteriorId && (weather === 'rain' || weather === 'storm');
    rainPoints.visible = showRain;
    if (showRain) {
      rainPoints.position.set(playerPos.x, 0, playerPos.z);
      const fallSpeed = weather === 'storm' ? 28 : 19;
      const windPush = weather === 'storm' ? 7.5 : 1.5;
      const arr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i++) {
        let px = arr.getX(i) + dt * windPush;
        let py = arr.getY(i) - dt * fallSpeed;
        if (py < 0) py = 24;
        if (px > 34) px = -34;
        arr.setX(i, px);
        arr.setY(i, py);
      }
      arr.needsUpdate = true;
    }

    // Winter Snow Precipitation
    const showSnow = !activeInteriorId && weather === 'snow';
    snowPoints.visible = showSnow;
    if (showSnow) {
      snowPoints.position.set(playerPos.x, 0, playerPos.z);
      const sArr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sArr.count; i++) {
        let px = sArr.getX(i) + Math.sin(elapsed * 1.4 + i) * dt * 1.6;
        let py = sArr.getY(i) - dt * 3.6;
        if (py < 0) py = 24;
        if (px > 34) px = -34;
        if (px < -34) px = 34;
        sArr.setX(i, px);
        sArr.setY(i, py);
      }
      sArr.needsUpdate = true;
    }

    if (warpProgress > 0.01) {
      warpBurstPoints.visible = true;
      warpBurstPoints.position.set(playerPos.x, playerPos.y, playerPos.z);
      warpBurstPoints.rotation.y += dt * 5.5;
      warpMat.opacity = Math.sin(warpProgress * Math.PI) * 0.9;
    } else {
      warpBurstPoints.visible = false;
    }
  };

  return {
    group: worldGroup,
    skyMesh,
    oceanMesh,
    sunLight,
    hemiLight,
    rimLight,
    lighthousePointLight,
    lighthouseBeamPivot,
    rainPoints,
    snowPoints,
    warpBurstPoints,
    interactables,
    vehicles,
    interiors,
    applyWorldState,
    updateDynamic,
    dispose: () => {
      rainStreakTex.dispose();
      rainMat.dispose();
      snowMat.dispose();
      warpMat.dispose();
      physicalSky.geometry.dispose();
      (physicalSky.material as THREE.Material).dispose();
      interiors.dispose();
      vehicleFactory.dispose();
      matsToDispose.forEach((m) => m.dispose());
      geosToDispose.forEach((g) => g.dispose());
      scene.remove(worldGroup);
    },
  };
}
