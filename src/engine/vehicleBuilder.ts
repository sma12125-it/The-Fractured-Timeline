import * as THREE from 'three';
import type { GameMaterialLibrary } from './materials';

export type VehicleArchetype =
  | 'sedan_90s'
  | 'wagon_90s'
  | 'pickup_90s'
  | 'modern_sedan'
  | 'modern_suv'
  | 'ev_coupe';

export type BoatArchetype = 'trawler_past' | 'wreck_present' | 'yacht_present';

interface VehicleSpec {
  length: number;
  width: number;
  cabinWidth: number;
  clearance: number;
  wheelRadius: number;
  wheelWidth: number;
  frontAxleZ: number;
  rearAxleZ: number;
  hoodZ: number;
  beltY: number;
  roofY: number;
  frontNoseY: number;
  rearDeckY: number;
  wsBaseZ: number;
  wsTopZ: number;
  rearTopZ: number;
  rearBaseZ: number;
  isModern: boolean;
  hasRoofRails: boolean;
  hasBed: boolean;
  hasArchCladding: boolean;
  hasSpoiler: boolean;
  twinExhaust: boolean;
  spokeCount: number;
}

const VEHICLE_SPECS: Record<VehicleArchetype, VehicleSpec> = {
  sedan_90s: {
    length: 4.46,
    width: 1.74,
    cabinWidth: 1.44,
    clearance: 0.19,
    wheelRadius: 0.31,
    wheelWidth: 0.21,
    frontAxleZ: 1.38,
    rearAxleZ: -1.32,
    hoodZ: 0.92,
    beltY: 0.88,
    roofY: 1.42,
    frontNoseY: 0.66,
    rearDeckY: 0.91,
    wsBaseZ: 0.88,
    wsTopZ: 0.34,
    rearTopZ: -0.78,
    rearBaseZ: -1.46,
    isModern: false,
    hasRoofRails: false,
    hasBed: false,
    hasArchCladding: false,
    hasSpoiler: false,
    twinExhaust: false,
    spokeCount: 6,
  },
  wagon_90s: {
    length: 4.56,
    width: 1.76,
    cabinWidth: 1.46,
    clearance: 0.20,
    wheelRadius: 0.32,
    wheelWidth: 0.22,
    frontAxleZ: 1.42,
    rearAxleZ: -1.36,
    hoodZ: 0.96,
    beltY: 0.90,
    roofY: 1.48,
    frontNoseY: 0.68,
    rearDeckY: 0.94,
    wsBaseZ: 0.90,
    wsTopZ: 0.36,
    rearTopZ: -1.62,
    rearBaseZ: -2.14,
    isModern: false,
    hasRoofRails: true,
    hasBed: false,
    hasArchCladding: false,
    hasSpoiler: false,
    twinExhaust: false,
    spokeCount: 5,
  },
  pickup_90s: {
    length: 4.82,
    width: 1.88,
    cabinWidth: 1.56,
    clearance: 0.28,
    wheelRadius: 0.38,
    wheelWidth: 0.26,
    frontAxleZ: 1.54,
    rearAxleZ: -1.44,
    hoodZ: 1.04,
    beltY: 1.06,
    roofY: 1.72,
    frontNoseY: 0.94,
    rearDeckY: 1.06,
    wsBaseZ: 0.98,
    wsTopZ: 0.56,
    rearTopZ: -0.24,
    rearBaseZ: -0.34,
    isModern: false,
    hasRoofRails: false,
    hasBed: true,
    hasArchCladding: true,
    hasSpoiler: false,
    twinExhaust: false,
    spokeCount: 5,
  },
  modern_sedan: {
    length: 4.74,
    width: 1.86,
    cabinWidth: 1.50,
    clearance: 0.15,
    wheelRadius: 0.34,
    wheelWidth: 0.24,
    frontAxleZ: 1.48,
    rearAxleZ: -1.42,
    hoodZ: 0.88,
    beltY: 0.89,
    roofY: 1.38,
    frontNoseY: 0.62,
    rearDeckY: 0.96,
    wsBaseZ: 0.86,
    wsTopZ: 0.22,
    rearTopZ: -0.84,
    rearBaseZ: -1.86,
    isModern: true,
    hasRoofRails: false,
    hasBed: false,
    hasArchCladding: false,
    hasSpoiler: true,
    twinExhaust: true,
    spokeCount: 5,
  },
  modern_suv: {
    length: 4.68,
    width: 1.94,
    cabinWidth: 1.58,
    clearance: 0.22,
    wheelRadius: 0.38,
    wheelWidth: 0.26,
    frontAxleZ: 1.46,
    rearAxleZ: -1.42,
    hoodZ: 0.96,
    beltY: 1.04,
    roofY: 1.66,
    frontNoseY: 0.84,
    rearDeckY: 1.08,
    wsBaseZ: 0.92,
    wsTopZ: 0.30,
    rearTopZ: -1.52,
    rearBaseZ: -2.18,
    isModern: true,
    hasRoofRails: true,
    hasBed: false,
    hasArchCladding: true,
    hasSpoiler: true,
    twinExhaust: true,
    spokeCount: 5,
  },
  ev_coupe: {
    length: 4.62,
    width: 1.88,
    cabinWidth: 1.48,
    clearance: 0.14,
    wheelRadius: 0.35,
    wheelWidth: 0.25,
    frontAxleZ: 1.44,
    rearAxleZ: -1.40,
    hoodZ: 0.82,
    beltY: 0.87,
    roofY: 1.35,
    frontNoseY: 0.56,
    rearDeckY: 0.94,
    wsBaseZ: 0.80,
    wsTopZ: 0.12,
    rearTopZ: -0.82,
    rearBaseZ: -1.96,
    isModern: true,
    hasRoofRails: false,
    hasBed: false,
    hasArchCladding: false,
    hasSpoiler: true,
    twinExhaust: false,
    spokeCount: 7,
  },
};

export interface VehicleFactory {
  buildVehicle: (archetype: VehicleArchetype, paintHex: string, castShadows?: boolean, isPolice?: boolean) => THREE.Group;
  buildBoat: (archetype: BoatArchetype, castShadows?: boolean) => THREE.Group;
  dispose: () => void;
}

export function createVehicleFactory(
  materials: GameMaterialLibrary,
  isSoftwareGl: boolean,
): VehicleFactory {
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

  const paintMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
  const getPaintMat = (hex: string, isModern: boolean) => {
    const key = `${hex}_${isModern ? 'm' : 'p'}`;
    const existing = paintMatCache.get(key);
    if (existing) return existing;
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        metalness: isModern ? 0.74 : 0.42,
        roughness: isModern ? 0.16 : 0.28,
        clearcoat: isSoftwareGl ? 0 : isModern ? 1.0 : 0.75,
        clearcoatRoughness: isModern ? 0.05 : 0.14,
        envMapIntensity: isModern ? 1.65 : 1.15,
      }),
    );
    paintMatCache.set(key, mat);
    return mat;
  };

  const trimBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#181b20'),
      roughness: 0.76,
      metalness: 0.12,
    }),
  );

  const interiorLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#23262d'),
      roughness: 0.68,
      metalness: 0.05,
    }),
  );

  const interiorDashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14171c'),
      roughness: 0.58,
      metalness: 0.14,
    }),
  );

  const gaugeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#38bdf8'),
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );

  const fogLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff7d6'),
      emissive: new THREE.Color('#ffe8a3'),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const amberSignalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f59e0b'),
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.7,
      roughness: 0.3,
    }),
  );

  const wheelWellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0b0d10'),
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const hullWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef2f6'),
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: isSoftwareGl ? 0 : 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    }),
  );

  const hullNavyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#142a44'),
      roughness: 0.22,
      metalness: 0.3,
      clearcoat: isSoftwareGl ? 0 : 0.85,
    }),
  );

  const lifeRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e14b32'),
      roughness: 0.52,
      metalness: 0.05,
    }),
  );

  // Build lower body with real wheel-arch cutouts via ExtrudeGeometry
  const buildLowerBodyGeo = (spec: VehicleSpec) => {
    const halfL = spec.length * 0.5;
    const archR = spec.wheelRadius + (spec.hasArchCladding ? 0.09 : 0.075);
    const wheelY = spec.wheelRadius;

    const s = new THREE.Shape();
    s.moveTo(-halfL + 0.08, spec.clearance + 0.04);
    // Rear sill to rear wheel arch
    s.lineTo(spec.rearAxleZ - archR, spec.clearance);
    s.absarc(spec.rearAxleZ, wheelY, archR, Math.PI, 0, true);
    // Rocker sill to front wheel arch
    s.lineTo(spec.frontAxleZ - archR, spec.clearance);
    s.absarc(spec.frontAxleZ, wheelY, archR, Math.PI, 0, true);
    // Front chin
    s.lineTo(halfL - 0.10, spec.clearance + 0.02);
    s.lineTo(halfL, spec.clearance + 0.18);
    s.lineTo(halfL - 0.04, spec.frontNoseY);
    // Hood slope up to cowl
    s.quadraticCurveTo(spec.hoodZ + (halfL - spec.hoodZ) * 0.45, spec.beltY - 0.04, spec.hoodZ, spec.beltY);
    if (spec.hasBed) {
      // Pickup: drop down into cargo bed behind cab
      s.lineTo(spec.rearBaseZ + 0.06, spec.beltY);
      s.lineTo(spec.rearBaseZ, spec.rearDeckY - 0.02);
      s.lineTo(-halfL + 0.08, spec.rearDeckY);
    } else {
      // Beltline & trunk deck
      s.lineTo(spec.rearBaseZ, spec.beltY + 0.02);
      s.lineTo(-halfL + 0.06, spec.rearDeckY);
    }
    s.lineTo(-halfL, spec.rearDeckY - 0.18);
    s.lineTo(-halfL + 0.02, spec.clearance + 0.18);
    s.closePath();

    const extrudeWidth = spec.width - 0.12;
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: extrudeWidth,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 14,
    });
    geo.translate(0, 0, -extrudeWidth * 0.5);
    geo.rotateY(-Math.PI / 2); // +X_shape -> +Z_world (front)
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Build tapered upper cabin greenhouse silhouette
  const buildCabinGeo = (spec: VehicleSpec, inset = 0, heightTrim = 0) => {
    const s = new THREE.Shape();
    s.moveTo(spec.wsBaseZ - inset, spec.beltY - 0.03);
    s.lineTo(spec.wsTopZ - inset * 0.5, spec.roofY - heightTrim);
    s.quadraticCurveTo(
      (spec.wsTopZ + spec.rearTopZ) * 0.5,
      spec.roofY + (spec.isModern ? 0.045 : 0.02) - heightTrim,
      spec.rearTopZ + inset * 0.5,
      spec.roofY - (spec.isModern ? 0.03 : 0.01) - heightTrim,
    );
    s.lineTo(spec.rearBaseZ + inset, spec.beltY - 0.02);
    s.closePath();

    const w = spec.cabinWidth - inset * 1.8;
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: w,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.translate(0, 0, -w * 0.5);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Curved arched roof cap geometry for realistic automotive crown camber
  const buildCurvedRoofGeo = (spec: VehicleSpec) => {
    const roofLen = Math.max(0.75, spec.wsTopZ - spec.rearTopZ);
    const hw = (spec.cabinWidth - 0.04) * 0.5;
    const camber = spec.isModern ? 0.052 : 0.036;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.quadraticCurveTo(0, camber * 2, hw, 0);
    shape.lineTo(hw - 0.05, -0.045);
    shape.quadraticCurveTo(0, camber * 0.4, -hw + 0.05, -0.045);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: roofLen + 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.translate(0, 0, -(roofLen + 0.08) * 0.5);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Curved wraparound bumper profile
  const buildWraparoundBumperGeo = (width: number, height: number, depth: number, wrapSign: 1 | -1) => {
    const hw = width * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-hw, -wrapSign * 0.14);
    s.quadraticCurveTo(-hw * 0.94, wrapSign * 0.06, -hw * 0.58, wrapSign * depth);
    s.quadraticCurveTo(0, wrapSign * (depth + 0.075), hw * 0.58, wrapSign * depth);
    s.quadraticCurveTo(hw * 0.94, wrapSign * 0.06, hw, -wrapSign * 0.14);
    s.lineTo(hw - 0.08, -wrapSign * 0.12);
    s.quadraticCurveTo(0, wrapSign * (depth - 0.04), -hw + 0.08, -wrapSign * 0.12);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, height * 0.5, 0);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Cache per-archetype geometries
  const archCache = new Map<
    VehicleArchetype,
    {
      bodyGeo: THREE.BufferGeometry;
      roofGeo: THREE.BufferGeometry;
      curvedRoofGeo: THREE.BufferGeometry;
      glassGeo: THREE.BufferGeometry;
      frontBumperGeo: THREE.BufferGeometry;
      rearBumperGeo: THREE.BufferGeometry;
      tireGeo: THREE.BufferGeometry;
      rimBarrelGeo: THREE.BufferGeometry;
      rimSpokeGeo: THREE.BufferGeometry;
      rimHubGeo: THREE.BufferGeometry;
      discGeo: THREE.BufferGeometry;
      caliperGeo: THREE.BufferGeometry;
      archLinerGeo: THREE.BufferGeometry;
    }
  >();

  const getArchGeos = (archetype: VehicleArchetype) => {
    const cached = archCache.get(archetype);
    if (cached) return cached;
    const spec = VEHICLE_SPECS[archetype];

    const bodyGeo = buildLowerBodyGeo(spec);
    const roofGeo = buildCabinGeo(spec, 0, 0);
    const curvedRoofGeo = buildCurvedRoofGeo(spec);
    const glassGeo = buildCabinGeo(spec, 0.035, 0.045);
    const frontBumperGeo = buildWraparoundBumperGeo(spec.width - 0.01, 0.19, 0.12, 1);
    const rearBumperGeo = buildWraparoundBumperGeo(spec.width - 0.01, 0.20, 0.11, -1);

    // Sculpted tire profile via LatheGeometry (beveled shoulder + tread cylinder)
    const rOuter = spec.wheelRadius;
    const rRim = spec.wheelRadius * 0.65;
    const hw = spec.wheelWidth * 0.5;
    const tirePts = [
      new THREE.Vector2(rRim, -hw * 0.88),
      new THREE.Vector2(rOuter * 0.94, -hw),
      new THREE.Vector2(rOuter, -hw * 0.80),
      new THREE.Vector2(rOuter, hw * 0.80),
      new THREE.Vector2(rOuter * 0.94, hw),
      new THREE.Vector2(rRim, hw * 0.88),
    ];
    const tireGeo = trackGeo(new THREE.LatheGeometry(tirePts, 24));
    tireGeo.rotateZ(Math.PI / 2); // Lathe axis Y -> X axle

    const rimBarrelGeo = trackGeo(new THREE.CylinderGeometry(rRim, rRim, spec.wheelWidth * 0.82, 20, 1, true));
    rimBarrelGeo.rotateZ(Math.PI / 2);

    const rimSpokeGeo = trackGeo(new THREE.BoxGeometry(spec.wheelWidth * 0.14, rRim * 1.88, spec.wheelRadius * 0.13));
    const rimHubGeo = trackGeo(new THREE.CylinderGeometry(rRim * 0.28, rRim * 0.28, spec.wheelWidth * 0.88, 14));
    rimHubGeo.rotateZ(Math.PI / 2);

    const discGeo = trackGeo(new THREE.CylinderGeometry(rRim * 0.78, rRim * 0.78, 0.035, 18));
    discGeo.rotateZ(Math.PI / 2);

    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.06, rRim * 0.42, rRim * 0.26));

    const archLinerGeo = trackGeo(
      new THREE.CylinderGeometry(
        spec.wheelRadius + 0.065,
        spec.wheelRadius + 0.065,
        spec.wheelWidth + 0.09,
        16,
        1,
        true,
        0,
        Math.PI,
      ),
    );
    archLinerGeo.rotateZ(Math.PI / 2);
    archLinerGeo.rotateX(-Math.PI / 2);

    const entry = {
      bodyGeo,
      roofGeo,
      curvedRoofGeo,
      glassGeo,
      frontBumperGeo,
      rearBumperGeo,
      tireGeo,
      rimBarrelGeo,
      rimSpokeGeo,
      rimHubGeo,
      discGeo,
      caliperGeo,
      archLinerGeo,
    };
    archCache.set(archetype, entry);
    return entry;
  };

  // Shared micro-detail geometries
  const shadowQuadGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  shadowQuadGeo.rotateX(-Math.PI / 2);
  const mirrorHousingGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.10, 0.13));
  const mirrorArmGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.04, 0.06));
  const handleGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.04, 0.18));
  const plateGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.13, 0.025));
  const wiperGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.02, 0.03));
  const sharkFinGeo = trackGeo(new THREE.ConeGeometry(0.05, 0.14, 4));
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10));
  exhaustGeo.rotateX(Math.PI / 2);

  const buildVehicle = (archetype: VehicleArchetype, paintHex: string, castShadows = true, isPolice = false) => {
    const spec = VEHICLE_SPECS[archetype];
    const geos = getArchGeos(archetype);
    const paintMat = getPaintMat(isPolice ? '#0f172a' : paintHex, spec.isModern);
    const roofPaintMat = isPolice ? hullWhiteMat : spec.isModern && archetype === 'ev_coupe' ? trimBlackMat : paintMat;
    const car = new THREE.Group();

    const halfL = spec.length * 0.5;
    const halfW = spec.width * 0.5;
    const halfCabW = spec.cabinWidth * 0.5;

    // 1. Grounded Soft Contact Shadow
    const cShadow = new THREE.Mesh(shadowQuadGeo, materials.contactShadowMat);
    cShadow.scale.set(spec.width + 0.55, 1, spec.length + 0.65);
    cShadow.position.y = 0.025;
    car.add(cShadow);

    // 2. Sculpted Lower Body Shell
    const body = new THREE.Mesh(geos.bodyGeo, paintMat);
    body.castShadow = castShadows;
    body.receiveShadow = true;
    car.add(body);

    // Police white doors / side stripe decal
    if (isPolice) {
      const sideDoorPanel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.width - 0.08, 0.42, 1.38)),
        hullWhiteMat,
      );
      sideDoorPanel.position.set(0, spec.clearance + 0.44, -0.05);
      car.add(sideDoorPanel);
    }

    // Sculpted hood power dome & dual character creases
    const hoodLen = Math.max(0.78, halfL - spec.hoodZ - 0.16);
    const hoodAngle = Math.atan2(spec.beltY - spec.frontNoseY, hoodLen) * 0.88;
    const hoodDome = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(spec.width * 0.29, spec.width * 0.36, hoodLen, 8, 1, false, -Math.PI * 0.28, Math.PI * 0.56)),
      paintMat,
    );
    hoodDome.rotation.z = Math.PI / 2;
    hoodDome.scale.set(0.22, 1, 1);
    hoodDome.rotation.x = Math.PI / 2 + hoodAngle;
    hoodDome.position.set(0, (spec.frontNoseY + spec.beltY) * 0.5 - 0.01, spec.hoodZ + hoodLen * 0.52);
    car.add(hoodDome);

    for (const side of [-1, 1]) {
      const crease = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.035, 0.025, hoodLen * 0.86)),
        paintMat,
      );
      crease.position.set(side * (spec.width * 0.22), (spec.frontNoseY + spec.beltY) * 0.5 + 0.028, spec.hoodZ + hoodLen * 0.52);
      crease.rotation.x = hoodAngle;
      car.add(crease);
    }

    // 3. Detailed Interior Cabin (Visible through Transparent Glass!)
    const floorY = spec.clearance + 0.16;
    const cabinLen = Math.max(1.2, spec.wsBaseZ - spec.rearBaseZ - 0.15);
    const cabinMidZ = (spec.wsBaseZ + spec.rearBaseZ) * 0.5;

    const cabinFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.cabinWidth - 0.1, 0.06, cabinLen)),
      interiorDashMat,
    );
    cabinFloor.position.set(0, floorY, cabinMidZ);
    car.add(cabinFloor);

    // Center console + gear shifter
    const consoleMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.28, cabinLen * 0.68)),
      interiorDashMat,
    );
    consoleMesh.position.set(0, floorY + 0.15, cabinMidZ + 0.1);
    car.add(consoleMesh);

    const shifter = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.18, 8)),
      materials.chrome,
    );
    shifter.position.set(0, floorY + 0.36, cabinMidZ + 0.22);
    shifter.rotation.x = 0.18;
    car.add(shifter);

    // Dashboard & instrument cluster + infotainment screen
    const dashZ = spec.wsBaseZ - 0.28;
    const dashY = spec.beltY - 0.04;
    const dashMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.cabinWidth - 0.14, 0.26, 0.36)),
      interiorDashMat,
    );
    dashMesh.position.set(0, dashY, dashZ);
    car.add(dashMesh);

    const driverX = spec.cabinWidth * 0.23; // Left-hand drive (+X is left when facing +Z)
    const cluster = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.05)),
      gaugeGlowMat,
    );
    cluster.position.set(driverX, dashY + 0.09, dashZ - 0.16);
    car.add(cluster);

    const centerScreen = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.13, 0.04)),
      gaugeGlowMat,
    );
    centerScreen.position.set(0, dashY + 0.11, dashZ - 0.15);
    car.add(centerScreen);

    // Rotating Steering Wheel (linked to car.steerAngle!)
    const steeringWheelPivot = new THREE.Group();
    steeringWheelPivot.position.set(driverX, dashY + 0.06, dashZ - 0.26);
    steeringWheelPivot.rotation.x = 0.42;
    const swRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.15, 0.022, 8, 18)),
      trimBlackMat,
    );
    const swHub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.035, 10)),
      interiorDashMat,
    );
    swHub.rotation.x = Math.PI / 2;
    const swSpoke = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.26, 0.026, 0.02)),
      materials.steelModern,
    );
    steeringWheelPivot.add(swRim, swHub, swSpoke);
    car.add(steeringWheelPivot);

    // Front Bucket Seats + Headrests
    const seatZ = cabinMidZ - 0.05;
    for (const sx of [driverX, -driverX]) {
      const cushion = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.46)),
        interiorLeatherMat,
      );
      cushion.position.set(sx, floorY + 0.14, seatZ + 0.08);
      const backrest = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.40, 0.54, 0.11)),
        interiorLeatherMat,
      );
      backrest.position.set(sx, floorY + 0.42, seatZ - 0.14);
      backrest.rotation.x = -0.18;
      const headrest = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.09)),
        interiorLeatherMat,
      );
      headrest.position.set(sx, floorY + 0.74, seatZ - 0.21);
      car.add(cushion, backrest, headrest);
    }

    // Rear Bench Seat (for sedans/SUVs/wagons)
    if (!spec.hasBed) {
      const rearZ = spec.rearBaseZ + 0.36;
      const rCushion = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.cabinWidth - 0.24, 0.14, 0.42)),
        interiorLeatherMat,
      );
      rCushion.position.set(0, floorY + 0.15, rearZ + 0.06);
      const rBack = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.cabinWidth - 0.24, 0.48, 0.12)),
        interiorLeatherMat,
      );
      rBack.position.set(0, floorY + 0.42, rearZ - 0.14);
      rBack.rotation.x = -0.16;
      car.add(rCushion, rBack);
    }

    // Driver Seat Anchor for visible seated character inside cabin
    const driverSeatAnchor = new THREE.Group();
    driverSeatAnchor.position.set(driverX, floorY + 0.04, seatZ + 0.02);
    car.add(driverSeatAnchor);

    // 4. Sculpted Curved-Crown Roof + A/B/C Pillars + Transparent Tinted Greenhouse Glass
    const roofCenterZ = (spec.wsTopZ + spec.rearTopZ) * 0.5;
    const roofPanel = new THREE.Mesh(geos.curvedRoofGeo, roofPaintMat);
    roofPanel.position.set(0, spec.roofY - 0.005, roofCenterZ);
    roofPanel.castShadow = castShadows;
    roofPanel.receiveShadow = true;
    car.add(roofPanel);

    // Subtle Rear Third Stoplight (CHMSL) strip at rear header
    const chmsl = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.028, 0.04)),
      materials.carTaillightMat,
    );
    chmsl.position.set(0, spec.roofY - 0.04, spec.rearTopZ + 0.03);
    car.add(chmsl);

    // A-pillars & C-pillars connecting beltline to roof corners
    const addPillar = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius = 0.036) => {
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      const pil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(radius * 2, len, radius * 2)), trimBlackMat);
      pil.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
      pil.lookAt(bx, by, bz);
      pil.rotateX(Math.PI / 2);
      car.add(pil);
    };

    for (const side of [-1, 1]) {
      const px = side * (halfCabW - 0.04);
      // Front A-pillar
      addPillar(px, spec.beltY - 0.02, spec.wsBaseZ, px, spec.roofY + 0.01, spec.wsTopZ, 0.038);
      // Center B-pillar
      const midTopZ = (spec.wsTopZ + spec.rearTopZ) * 0.52;
      addPillar(px, spec.beltY - 0.02, midTopZ, px, spec.roofY + 0.01, midTopZ, 0.044);
      // Rear C-pillar
      addPillar(px, spec.beltY - 0.02, spec.rearBaseZ, px, spec.roofY + 0.01, spec.rearTopZ, 0.052);
    }

    // Transparent Tinted Greenhouse Glass Shell
    const cabinGlass = new THREE.Mesh(geos.glassGeo, materials.autoGlass);
    cabinGlass.scale.set(1.01, 0.98, 1.0);
    cabinGlass.renderOrder = 2;
    car.add(cabinGlass);

    // Roof Police Lightbar (Red & Blue Emissive Beacons)
    let policeLightRed: THREE.Mesh | null = null;
    let policeLightBlue: THREE.Mesh | null = null;
    if (isPolice) {
      const barBase = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.cabinWidth * 0.72, 0.07, 0.22)),
        trimBlackMat,
      );
      barBase.position.set(0, spec.roofY + 0.09, roofCenterZ + 0.05);
      const redMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 3.0 }),
      );
      const blueMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.4 }),
      );
      policeLightRed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spec.cabinWidth * 0.30, 0.09, 0.18)), redMat);
      policeLightRed.position.set(spec.cabinWidth * 0.19, spec.roofY + 0.12, roofCenterZ + 0.05);
      policeLightBlue = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spec.cabinWidth * 0.30, 0.09, 0.18)), blueMat);
      policeLightBlue.position.set(-spec.cabinWidth * 0.19, spec.roofY + 0.12, roofCenterZ + 0.05);
      car.add(barBase, policeLightRed, policeLightBlue);
    }

    // Roof rails or panoramic sunroof glass
    if (spec.hasRoofRails) {
      for (const rx of [-spec.cabinWidth * 0.42, spec.cabinWidth * 0.42]) {
        const railLen = Math.abs(spec.wsTopZ - spec.rearTopZ) * 0.86;
        const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.05, railLen)), materials.steelModern);
        rail.position.set(rx, spec.roofY + 0.07, (spec.wsTopZ + spec.rearTopZ) * 0.5);
        car.add(rail);
      }
    } else if (spec.isModern && !isPolice) {
      const sunLen = Math.abs(spec.wsTopZ - spec.rearTopZ) * 0.64;
      const pano = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spec.cabinWidth * 0.68, 0.02, sunLen)), materials.autoGlass);
      pano.position.set(0, spec.roofY + 0.06, (spec.wsTopZ + spec.rearTopZ) * 0.5);
      car.add(pano);
    }

    // Pickup open cargo bed interior floor, tubular roll-bar & side rails (Zamyad/Paykan Pickup style)
    if (spec.hasBed) {
      const bedLen = Math.abs(-halfL + 0.1 - spec.rearBaseZ);
      const bedMidZ = (spec.rearBaseZ - halfL) * 0.5;
      const bedLiner = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.width - 0.24, 0.06, bedLen)),
        trimBlackMat,
      );
      bedLiner.position.set(0, spec.rearDeckY - 0.24, bedMidZ);
      car.add(bedLiner);

      const rollBar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(spec.cabinWidth * 0.44, 0.038, 8, 16, Math.PI)),
        materials.steelModern,
      );
      rollBar.position.set(0, spec.rearDeckY + 0.05, spec.rearBaseZ - 0.08);
      car.add(rollBar);

      for (const side of [-1, 1]) {
        const bedRail = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.024, 0.024, bedLen - 0.18, 8)),
          materials.chrome,
        );
        bedRail.rotation.x = Math.PI / 2;
        bedRail.position.set(side * (halfW - 0.12), spec.rearDeckY + 0.06, bedMidZ);
        car.add(bedRail);
      }
    }

    // 4. Sculpted Wraparound Front Bumper, Chrome-Slatted Grille, Projector Headlights, Fog Lamps & Plate
    const bumperMat = spec.isModern
      ? paintMat
      : archetype === 'pickup_90s'
        ? materials.chrome
        : trimBlackMat;
    const frontBumper = new THREE.Mesh(geos.frontBumperGeo, bumperMat);
    frontBumper.position.set(0, spec.clearance + 0.12, halfL - 0.06);
    frontBumper.castShadow = castShadows;
    car.add(frontBumper);

    const frontChin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width - 0.18, 0.05, 0.16)),
      trimBlackMat,
    );
    frontChin.position.set(0, spec.clearance + 0.02, halfL - 0.04);
    car.add(frontChin);

    const grilleW = spec.isModern ? spec.width * 0.48 : spec.width * 0.40;
    const grilleH = archetype === 'pickup_90s' ? 0.24 : 0.20;
    const grilleY = spec.frontNoseY - 0.14;
    const grille = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(grilleW, grilleH, 0.06)),
      materials.grilleMesh,
    );
    grille.position.set(0, grilleY, halfL - 0.01);
    car.add(grille);

    // Chrome Grille Surround + Horizontal Chrome Slats + Central Brand Medallion
    const grilleFrameTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(grilleW + 0.06, 0.03, 0.07)),
      materials.chrome,
    );
    grilleFrameTop.position.set(0, grilleY + grilleH * 0.5, halfL - 0.005);
    const grilleFrameBot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(grilleW + 0.02, 0.024, 0.07)),
      materials.chrome,
    );
    grilleFrameBot.position.set(0, grilleY - grilleH * 0.5, halfL - 0.005);
    car.add(grilleFrameTop, grilleFrameBot);

    const slatCount = spec.isModern ? 3 : 2;
    for (let sl = 0; sl < slatCount; sl++) {
      const sy = grilleY - grilleH * 0.28 + (sl / Math.max(1, slatCount - 1)) * grilleH * 0.56;
      const slat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(grilleW - 0.04, 0.016, 0.075)),
        materials.chrome,
      );
      slat.position.set(0, sy, halfL - 0.002);
      car.add(slat);
    }

    const emblem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 14)),
      materials.chrome,
    );
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, grilleY + 0.01, halfL + 0.028);
    car.add(emblem);

    // Lower bumper intake mesh + Recessed Fog-Light Pods
    const lowerIntake = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.52, 0.11, 0.06)),
      materials.grilleMesh,
    );
    lowerIntake.position.set(0, spec.clearance + 0.11, halfL + 0.045);
    car.add(lowerIntake);

    for (const side of [-1, 1]) {
      const fogPod = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.085, 0.05)),
        trimBlackMat,
      );
      fogPod.position.set(side * (spec.width * 0.36), spec.clearance + 0.12, halfL + 0.01);
      fogPod.rotation.y = side * 0.22;
      const fogBulb = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 10)),
        fogLampMat,
      );
      fogBulb.rotation.x = Math.PI / 2;
      fogBulb.position.set(side * (spec.width * 0.36), spec.clearance + 0.12, halfL + 0.032);
      car.add(fogPod, fogBulb);
    }

    // Multi-element Projector Headlight Pods + DRL Blades
    const hlW = spec.isModern ? 0.38 : 0.33;
    const hlH = spec.isModern ? 0.11 : 0.15;
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hlW, hlH, 0.08)), materials.carHeadlightMat);
      hl.position.set(side * (spec.width * 0.34), spec.frontNoseY - 0.11, halfL - 0.02);
      hl.rotation.y = side * (spec.isModern ? 0.18 : 0.06);
      const hlTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(hlW + 0.03, 0.018, 0.085)),
        materials.chrome,
      );
      hlTrim.position.set(side * (spec.width * 0.34), spec.frontNoseY - 0.11 - hlH * 0.5, halfL - 0.015);
      hlTrim.rotation.y = hl.rotation.y;
      car.add(hl, hlTrim);
    }

    // Front License Plate (Iranian Qazvin Plate 79)
    const fPlate = new THREE.Mesh(plateGeo, materials.licensePlateMat);
    fPlate.position.set(0, spec.clearance + 0.18, halfL + 0.078);
    car.add(fPlate);

    // 5. Wraparound Rear Bumper, Black Diffuser, Wraparound LED Taillights, Spoiler, Exhausts & Plate
    const rearBumper = new THREE.Mesh(geos.rearBumperGeo, bumperMat);
    rearBumper.position.set(0, spec.clearance + 0.12, -halfL + 0.06);
    rearBumper.castShadow = castShadows;
    car.add(rearBumper);

    const diffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.62, 0.09, 0.08)),
      trimBlackMat,
    );
    diffuser.position.set(0, spec.clearance + 0.06, -halfL - 0.02);
    car.add(diffuser);

    const tlW = spec.isModern ? 0.46 : 0.36;
    const tlH = spec.isModern ? 0.105 : 0.16;
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tlW, tlH, 0.08)), materials.carTaillightMat);
      tl.position.set(side * (spec.width * 0.33), spec.rearDeckY - 0.15, -halfL + 0.01);
      tl.rotation.y = -side * 0.12;
      car.add(tl);
    }
    if (archetype === 'ev_coupe' || archetype === 'modern_sedan') {
      const lightbar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.width * 0.72, 0.032, 0.05)),
        materials.carTaillightMat,
      );
      lightbar.position.set(0, spec.rearDeckY - 0.15, -halfL - 0.025);
      car.add(lightbar);
    }

    const rPlate = new THREE.Mesh(plateGeo, materials.licensePlateMat);
    rPlate.position.set(0, spec.rearDeckY - 0.34, -halfL - 0.035);
    car.add(rPlate);

    if (spec.hasSpoiler) {
      const spoiler = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.width * 0.76, 0.04, 0.16)),
        trimBlackMat,
      );
      const spZ = archetype === 'modern_suv' ? spec.rearTopZ - 0.05 : -halfL + 0.15;
      const spY = archetype === 'modern_suv' ? spec.roofY + 0.02 : spec.rearDeckY + 0.05;
      spoiler.position.set(0, spY, spZ);
      car.add(spoiler);
    }

    // Exhaust tip(s)
    const exPositions = spec.twinExhaust ? [-spec.width * 0.28, spec.width * 0.28] : [-spec.width * 0.26];
    for (const ex of exPositions) {
      const tip = new THREE.Mesh(exhaustGeo, materials.chrome);
      tip.position.set(ex, spec.clearance + 0.05, -halfL - 0.04);
      car.add(tip);
    }

    // 6. Side-View Mirrors with Turn Repeaters, Door Handles, Chrome Beltline Molding & Wipers
    for (const side of [-1, 1]) {
      const mArm = new THREE.Mesh(mirrorArmGeo, trimBlackMat);
      mArm.position.set(side * (spec.cabinWidth * 0.5 + 0.04), spec.beltY + 0.06, spec.wsBaseZ - 0.16);
      const mHead = new THREE.Mesh(mirrorHousingGeo, paintMat);
      mHead.position.set(side * (spec.cabinWidth * 0.5 + 0.11), spec.beltY + 0.08, spec.wsBaseZ - 0.19);
      mHead.rotation.y = side * -0.14;
      const mRepeater = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.10, 0.022, 0.02)),
        amberSignalMat,
      );
      mRepeater.position.set(side * (spec.cabinWidth * 0.5 + 0.11), spec.beltY + 0.08, spec.wsBaseZ - 0.125);
      car.add(mArm, mHead, mRepeater);

      // Front & rear door handles
      for (const hz of [0.12, -0.58]) {
        const handle = new THREE.Mesh(handleGeo, spec.isModern ? paintMat : materials.chrome);
        handle.position.set(side * (halfW - 0.01), spec.beltY - 0.12, hz);
        car.add(handle);
      }

      // Chrome beltline window weatherstrip & body-side character trim
      const beltLen = Math.max(1.2, spec.wsBaseZ - spec.rearBaseZ + 0.12);
      const beltMold = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.03, 0.032, beltLen)),
        spec.isModern ? materials.chrome : trimBlackMat,
      );
      beltMold.position.set(side * (halfW - 0.045), spec.beltY - 0.01, (spec.wsBaseZ + spec.rearBaseZ) * 0.5);
      car.add(beltMold);

      // Fender amber side turn marker
      const fenderSig = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.025, 0.035, 0.08)),
        amberSignalMat,
      );
      fenderSig.position.set(side * (halfW - 0.02), spec.beltY - 0.14, spec.frontAxleZ - 0.38);
      car.add(fenderSig);

      // Side rub strip / rocker trim
      const rocker = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.05, 0.075, Math.abs(spec.frontAxleZ - spec.rearAxleZ) - spec.wheelRadius * 2.15)),
        trimBlackMat,
      );
      rocker.position.set(side * (halfW - 0.02), spec.clearance + 0.05, (spec.frontAxleZ + spec.rearAxleZ) * 0.5);
      car.add(rocker);
    }

    // Windshield wipers
    for (const wx of [-0.26, 0.24]) {
      const wiper = new THREE.Mesh(wiperGeo, trimBlackMat);
      wiper.position.set(wx, spec.beltY + 0.03, spec.wsBaseZ - 0.04);
      wiper.rotation.y = 0.22;
      car.add(wiper);
    }

    // Roof antenna (shark fin on 2026, whip mast on 1996)
    if (spec.isModern) {
      const fin = new THREE.Mesh(sharkFinGeo, trimBlackMat);
      fin.position.set(0, spec.roofY + 0.07, spec.rearTopZ + 0.22);
      fin.rotation.x = -0.35;
      car.add(fin);
    } else {
      const whip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.01, 0.55, 6)), materials.steelModern);
      whip.position.set(-spec.width * 0.34, spec.beltY + 0.27, -halfL + 0.38);
      whip.rotation.x = -0.22;
      car.add(whip);
    }

    // 7. 4 High-Detail Multi-Part Wheels + Inner Wheel-Well Liners (with Steering Pivots & Spin Refs)
    const wheelPositions: Array<[number, number, number, boolean]> = [
      [-halfW + spec.wheelWidth * 0.36, spec.wheelRadius, spec.frontAxleZ, true],
      [halfW - spec.wheelWidth * 0.36, spec.wheelRadius, spec.frontAxleZ, true],
      [-halfW + spec.wheelWidth * 0.36, spec.wheelRadius, spec.rearAxleZ, false],
      [halfW - spec.wheelWidth * 0.36, spec.wheelRadius, spec.rearAxleZ, false],
    ];

    const frontSteerPivots: THREE.Group[] = [];
    const wheelSpinGroups: THREE.Group[] = [];

    for (const [wx, wy, wz, isFront] of wheelPositions) {
      const side = Math.sign(wx);

      // Dark wheel well housing so chassis never looks hollow behind tire
      const liner = new THREE.Mesh(geos.archLinerGeo, wheelWellMat);
      liner.position.set(wx - side * 0.05, wy, wz);
      car.add(liner);

      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, wy, wz);

      const wheelGrp = new THREE.Group();

      const tire = new THREE.Mesh(geos.tireGeo, materials.tireRubber);
      tire.castShadow = castShadows;
      const barrel = new THREE.Mesh(geos.rimBarrelGeo, materials.alloyRim);
      const hub = new THREE.Mesh(geos.rimHubGeo, materials.alloyRim);
      const disc = new THREE.Mesh(geos.discGeo, materials.brakeDisc);
      disc.position.x = -side * 0.02;
      const caliper = new THREE.Mesh(geos.caliperGeo, materials.brakeCaliper);
      caliper.position.set(-side * 0.03, 0, spec.wheelRadius * 0.34);

      wheelGrp.add(tire, barrel, hub, disc, caliper);

      // Multi-spoke alloy star spokes
      for (let s = 0; s < spec.spokeCount; s++) {
        const spoke = new THREE.Mesh(geos.rimSpokeGeo, materials.alloyRim);
        spoke.position.x = side * 0.06;
        spoke.rotation.x = (s / spec.spokeCount) * Math.PI;
        wheelGrp.add(spoke);
      }

      if (spec.hasArchCladding) {
        const flare = new THREE.Mesh(
          trackGeo(
            new THREE.TorusGeometry(spec.wheelRadius + 0.08, 0.04, 8, 16, Math.PI),
          ),
          trimBlackMat,
        );
        flare.rotation.y = Math.PI / 2;
        flare.position.set(side * (halfW - 0.03), wy, wz);
        car.add(flare);
      }

      steerPivot.add(wheelGrp);
      car.add(steerPivot);

      wheelSpinGroups.push(wheelGrp);
      if (isFront) frontSteerPivots.push(steerPivot);
    }

    car.userData.wheelSpinGroups = wheelSpinGroups;
    car.userData.frontSteerPivots = frontSteerPivots;
    car.userData.steeringWheelPivot = steeringWheelPivot;
    car.userData.driverSeatAnchor = driverSeatAnchor;
    car.userData.cockpitCamLocal = new THREE.Vector3(driverX, spec.roofY - 0.17, seatZ + 0.08);
    car.userData.policeLightRed = policeLightRed;
    car.userData.policeLightBlue = policeLightBlue;
    car.userData.wheelRadius = spec.wheelRadius;
    car.userData.halfWidth = halfW;
    car.userData.halfLength = halfL;
    car.userData.frontAxleZ = spec.frontAxleZ;
    car.userData.rearAxleZ = spec.rearAxleZ;

    return car;
  };

  // Sculpted Lofted Curved V-Hull Boat Geometry
  const buildLoftedHullGeo = (length: number, beam: number, depth: number) => {
    const stations = 12;
    const profilePts = 9; // port gunwale -> port chine -> keel -> stbd chine -> stbd gunwale
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= stations; i++) {
      const t = i / stations; // 0 = stern (-L/2), 1 = bow (+L/2)
      const z = (t - 0.5) * length;

      // Beam taper: wide stern & midships, sharp parabolic bow flare
      const wScale = t < 0.45 ? 0.88 + 0.12 * Math.sin((t / 0.45) * (Math.PI / 2)) : Math.cos(((t - 0.45) / 0.55) * (Math.PI / 2));
      const flare = 1 + Math.max(0, t - 0.55) * 0.35;
      const halfB = Math.max(0.02, beam * 0.5 * wScale);
      const sheerY = depth * (0.48 + Math.pow(t, 2.2) * 0.28);
      const keelY = -depth * (0.46 - t * 0.08);
      const chineY = -depth * (0.12 - t * 0.10);
      const chineX = halfB * 0.72;

      const ring: Array<[number, number]> = [
        [-halfB * flare, sheerY],
        [-halfB * (0.94 + 0.04 * flare), sheerY * 0.45],
        [-chineX, chineY],
        [-chineX * 0.42, (chineY + keelY) * 0.55],
        [0, keelY],
        [chineX * 0.42, (chineY + keelY) * 0.55],
        [chineX, chineY],
        [halfB * (0.94 + 0.04 * flare), sheerY * 0.45],
        [halfB * flare, sheerY],
      ];

      for (let j = 0; j < profilePts; j++) {
        positions.push(ring[j][0], ring[j][1], z);
        uvs.push(j / (profilePts - 1), t * 2);
      }
    }

    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < profilePts - 1; j++) {
        const a = i * profilePts + j;
        const b = a + 1;
        const c = (i + 1) * profilePts + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Cap stern transom (station 0)
    const sternCenterIdx = positions.length / 3;
    positions.push(0, 0, -length * 0.5);
    uvs.push(0.5, 0);
    for (let j = 0; j < profilePts - 1; j++) {
      indices.push(sternCenterIdx, j, j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  const buildBoat = (archetype: BoatArchetype, castShadows = true) => {
    const boat = new THREE.Group();
    const isYacht = archetype === 'yacht_present';
    const isWreck = archetype === 'wreck_present';

    const len = isYacht ? 8.8 : 5.6;
    const beam = isYacht ? 2.85 : 2.1;
    const depth = isYacht ? 1.45 : 1.05;

    const hullMat = isYacht ? hullWhiteMat : isWreck ? materials.woodPresent : materials.woodPast;
    const hullGeo = buildLoftedHullGeo(len, beam, depth);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.castShadow = castShadows;
    hull.receiveShadow = true;
    boat.add(hull);

    // Teak deck inset
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-beam * 0.41, -len * 0.46);
    deckShape.lineTo(beam * 0.41, -len * 0.46);
    deckShape.quadraticCurveTo(beam * 0.43, len * 0.12, 0, len * 0.46);
    deckShape.quadraticCurveTo(-beam * 0.43, len * 0.12, -beam * 0.41, -len * 0.46);
    const deckGeo = trackGeo(
      new THREE.ExtrudeGeometry(deckShape, { depth: 0.08, bevelEnabled: false }),
    );
    deckGeo.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(deckGeo, isWreck ? materials.woodPresent : materials.woodDeck);
    deck.position.y = depth * 0.46;
    deck.receiveShadow = true;
    boat.add(deck);

    // Navy hull accent stripe on yacht
    if (isYacht) {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(beam * 0.92, 0.14, len * 0.72)),
        hullNavyMat,
      );
      stripe.position.set(0, depth * 0.25, -len * 0.04);
      boat.add(stripe);

      // Sculpted cabin superstructure + raked tinted windshield
      const cabin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(beam * 0.72, 0.85, len * 0.44)),
        hullWhiteMat,
      );
      cabin.position.set(0, depth * 0.46 + 0.42, 0.25);
      cabin.castShadow = castShadows;
      boat.add(cabin);

      const windshield = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(beam * 0.68, 0.54, len * 0.32)),
        materials.autoGlass,
      );
      windshield.position.set(0, depth * 0.46 + 0.56, 0.55);
      windshield.rotation.x = -0.35;
      boat.add(windshield);

      // Swept radar arch + dome + navigation mast
      const arch = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(beam * 0.36, 0.075, 8, 16, Math.PI)),
        hullWhiteMat,
      );
      arch.position.set(0, depth * 0.46 + 0.9, -0.75);
      arch.rotation.x = -0.25;
      boat.add(arch);

      const radarDome = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.22, 14)),
        hullWhiteMat,
      );
      radarDome.position.set(0, depth * 0.46 + 1.38, -0.82);
      boat.add(radarDome);

      // Stainless bow pulpit rails
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.025, 0.025, len * 0.48, 6)),
          materials.chrome,
        );
        rail.rotation.x = Math.PI / 2;
        rail.position.set(side * beam * 0.34, depth * 0.46 + 0.42, len * 0.16);
        boat.add(rail);
      }
    } else {
      // Classic wooden trawler wheelhouse + mast + life ring
      const cabin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(beam * 0.62, 1.05, 1.65)),
        isWreck ? materials.woodPresent : materials.woodPast,
      );
      cabin.position.set(0, depth * 0.46 + 0.52, 0.4);
      cabin.castShadow = castShadows;
      boat.add(cabin);

      const wheelGlass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(beam * 0.56, 0.42, 1.52)),
        materials.autoGlass,
      );
      wheelGlass.position.set(0, depth * 0.46 + 0.72, 0.44);
      boat.add(wheelGlass);

      const mast = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 2.9, 8)),
        materials.woodPast,
      );
      mast.position.set(0, depth * 0.46 + 1.65, -0.55);
      if (isWreck) mast.rotation.z = 0.28;
      boat.add(mast);

      if (!isWreck) {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.06, 8, 16)), lifeRingMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(beam * 0.33, depth * 0.46 + 0.45, 0.4);
        boat.add(ring);
      }
    }

    return boat;
  };

  return {
    buildVehicle,
    buildBoat,
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
    },
  };
}
