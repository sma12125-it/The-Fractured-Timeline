import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameMaterialLibrary } from './materials';
import type { SpatialCollisionWorld } from './physics';
import { QAZVIN_ROADS, QAZVIN_ROUNDABOUTS, type QazvinRoad } from './qazvinGeoData';
import { BARAJIN_PARK_ROADS, getTerrainHeight, isOnCityRoad, LANDMARKS } from './terrain';
import { mulberry32 } from './noise';

export interface QazvinMonumentsResult {
  ferrisWheelPivot: THREE.Group;
  gondolaPivots: THREE.Group[];
  f5BeaconLight: THREE.Mesh;
}

/**
 * Builds:
 * 1. Authentic Qazvin urban monuments & roundabout sculptures (Shahid Babaei F-5 Jet,
 *    Minoodar Gate of Paradise & Silk Road Camel Caravan, Sardaran Arches, Sabzeh Meydan
 *    Akas-Bashi Photographer, Mir Emad, Aref Qazvini, Madar, Janbazan, Qods, Mirdamad, etc.).
 * 2. Boostan-e Fadak / Barajin Forest Park (mountain roads, Martyrs Bam-e Qazvin monument,
 *    animated Dalfak Ferris wheel, canyon Suspension Bridge, Nature Village gazebos & pines).
 * 3. Iranian blue-and-white street & alley name signs (packed 2048x2048 CanvasTexture atlases),
 *    green overhead directional gantries, divided-boulevard medians, manholes & traffic signals.
 */
export function buildQazvinMonumentsAndSignage(opts: {
  worldGroup: THREE.Group;
  presentPropsGroup: THREE.Group;
  pastPropsGroup: THREE.Group;
  materials: GameMaterialLibrary;
  physics: SpatialCollisionWorld;
  quality: 'low' | 'medium' | 'high' | 'ultra';
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}): QazvinMonumentsResult {
  const { worldGroup, presentPropsGroup, pastPropsGroup, materials, physics, quality, trackGeo, trackMat } = opts;
  const rand = mulberry32(99077);

  // Shared Architectural Monument Materials
  const travertineWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ece7dc',
      map: materials.archWallTravCream.map,
      roughness: 0.54,
      metalness: 0.04,
    }),
  );
  const archWhiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f3f1eb',
      roughness: 0.42,
      metalness: 0.05,
    }),
  );
  const darkBronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4c392b',
      roughness: 0.38,
      metalness: 0.72,
    }),
  );
  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.85,
    }),
  );
  const jetTacticalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c8b48c',
      roughness: 0.42,
      metalness: 0.38,
    }),
  );
  const jetCamoGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5f684d',
      roughness: 0.55,
      metalness: 0.25,
    }),
  );
  const redBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ff2222',
      emissiveIntensity: 2.4,
      roughness: 0.2,
    }),
  );
  const canopyTintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#1e3a5f',
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.84,
    }),
  );
  const fountainWaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#0e7490',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e242c',
      roughness: 0.65,
      metalness: 0.55,
    }),
  );
  const yellowPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.5,
      metalness: 0.15,
    }),
  );

  const shadowCast = quality !== 'low';

  // Helper: create a symmetric parabolic 3D arch leg ribbon along two points with apex
  const addSymmetricParabolicArch = (
    parent: THREE.Group,
    span: number,
    height: number,
    legWidth: number,
    legDepth: number,
    mat: THREE.Material,
  ) => {
    const pts: THREE.Vector3[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 2 - 1; // -1..1
      const x = t * (span * 0.5);
      const y = height * (1 - t * t);
      pts.push(new THREE.Vector3(x, y, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 24, Math.max(legWidth, legDepth) * 0.5, 8, false)),
      mat,
    );
    tube.scale.set(1, 1, legDepth / Math.max(legWidth, legDepth));
    tube.castShadow = shadowCast;
    tube.receiveShadow = true;
    parent.add(tube);
  };

  // Helper: sculpt a stylized multi-part Camel statue for Minoodar Silk Road Caravan
  const buildCamelSculpture = (scale: number, yaw: number, mat: THREE.Material) => {
    const g = new THREE.Group();
    g.rotation.y = yaw;
    g.scale.setScalar(scale);

    // Barrel torso + hump
    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.48, 10, 8)), mat);
    torso.scale.set(0.85, 0.92, 1.48);
    torso.position.set(0, 1.18, 0);
    torso.castShadow = shadowCast;

    const hump = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.58, 8)), mat);
    hump.position.set(0, 1.72, -0.05);
    hump.castShadow = shadowCast;

    // Saddle pack (Silk Road bales)
    const pack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.34, 0.56)), darkBronzeMat);
    pack.position.set(0, 1.46, 0.02);

    // Curved S-neck
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.15, 0.55),
      new THREE.Vector3(0, 1.05, 0.95),
      new THREE.Vector3(0, 1.55, 1.16),
      new THREE.Vector3(0, 1.92, 1.24),
    ]);
    const neck = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(neckCurve, 10, 0.13, 8, false)), mat);
    neck.castShadow = shadowCast;

    // Head & muzzle
    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.48)), mat);
    head.position.set(0, 1.98, 1.44);
    head.rotation.x = 0.18;

    // 4 slender legs (slightly striding)
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.055, 1.05, 7));
    const legCoords: Array<[number, number, number]> = [
      [-0.22, 0.45, 0.18],
      [0.22, 0.42, -0.14],
      [-0.22, -0.45, -0.12],
      [0.22, -0.42, 0.16],
    ];
    for (const [lx, lz, tilt] of legCoords) {
      const leg = new THREE.Mesh(legGeo, mat);
      leg.position.set(lx, 0.52, lz);
      leg.rotation.x = tilt;
      leg.castShadow = shadowCast;
      g.add(leg);
    }

    g.add(torso, hump, pack, neck, head);
    return g;
  };

  // Helper: build pedestal fountain ring
  const buildFountainBasin = (parent: THREE.Group, radius: number, rimHeight = 0.45) => {
    const rim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius + 0.18, rimHeight, 24, 1, true)),
      travertineWhiteMat,
    );
    rim.position.y = rimHeight * 0.5;
    rim.castShadow = shadowCast;
    rim.receiveShadow = true;

    const coping = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius, 0.14, 8, 28)),
      travertineWhiteMat,
    );
    coping.rotation.x = Math.PI / 2;
    coping.position.y = rimHeight;

    const water = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(Math.max(0.5, radius - 0.12), 24)),
      fountainWaterMat,
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = rimHeight * 0.8;

    parent.add(rim, coping, water);
  };

  // Helper: standing bronze figure (for Cameleer, Akas-Bashi, Madar, Aref)
  const buildBronzeStatueFigure = (scale: number, poseArmPitch = -0.35, hasCoat = false) => {
    const g = new THREE.Group();
    g.scale.setScalar(scale);

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.52, 0.25, 12)), travertineWhiteMat);
    plinth.position.y = 0.125;

    const legGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.07, 0.85, 8));
    const lLeg = new THREE.Mesh(legGeo, darkBronzeMat);
    lLeg.position.set(-0.13, 0.65, 0.05);
    lLeg.rotation.x = -0.1;
    const rLeg = new THREE.Mesh(legGeo, darkBronzeMat);
    rLeg.position.set(0.13, 0.65, -0.05);
    rLeg.rotation.x = 0.1;

    const torso = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, hasCoat ? 0.34 : 0.18, 0.72, 10)),
      darkBronzeMat,
    );
    torso.position.y = 1.38;
    torso.castShadow = shadowCast;

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 12, 10)), darkBronzeMat);
    head.position.y = 1.88;

    const armGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.58, 7));
    const armL = new THREE.Mesh(armGeo, darkBronzeMat);
    armL.position.set(-0.27, 1.48, 0.14);
    armL.rotation.x = poseArmPitch;
    const armR = new THREE.Mesh(armGeo, darkBronzeMat);
    armR.position.set(0.27, 1.42, 0.12);
    armR.rotation.x = poseArmPitch * 0.7;

    g.add(plinth, lLeg, rLeg, torso, head, armL, armR);
    return g;
  };

  // =========================================================================
  // 1. SHAHID BABAEI F-5E/F TIGER II FIGHTER JET MONUMENT (ابتدای خیابان شهید بابایی)
  // =========================================================================
  const f5Group = new THREE.Group();
  const jetPos = LANDMARKS.SHAHID_BABAEI_JET;
  const jetY = getTerrainHeight(jetPos.x, jetPos.z);
  f5Group.position.set(jetPos.x, jetY, jetPos.z);
  f5Group.rotation.y = 0.52; // Aimed climbing out along Shahid Babaei Blvd

  // Stepped triangular-octagonal travertine island base
  const jBase1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.45, 8)), travertineWhiteMat);
  jBase1.position.y = 0.22;
  const jBase2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.3, 2.6, 0.55, 8)), travertineWhiteMat);
  jBase2.position.y = 0.72;
  const jCurb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.7, 0.45, 8)), darkBronzeMat);
  jCurb.position.y = 1.22;
  f5Group.add(jBase1, jBase2, jCurb);

  // Swept architectural concrete pylon holding the jet
  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(-0.55, 0);
  pylonShape.lineTo(0.85, 0);
  pylonShape.lineTo(1.65, 5.2);
  pylonShape.lineTo(0.75, 5.3);
  pylonShape.closePath();
  const pylonGeo = trackGeo(new THREE.ExtrudeGeometry(pylonShape, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05 }));
  pylonGeo.translate(0, 0, -0.3);
  pylonGeo.rotateY(-Math.PI / 2);
  const pylon = new THREE.Mesh(pylonGeo, archWhiteConcreteMat);
  pylon.position.y = 1.2;
  pylon.castShadow = shadowCast;
  f5Group.add(pylon);

  // Sculpted F-5 Tiger II Fighter Jet in dramatic climbing pitch
  const f5Plane = new THREE.Group();
  f5Plane.position.set(0, 6.45, 0.65);
  f5Plane.rotation.set(-0.34, 0, 0.14); // Nose angled upward + slight banking

  // Fuselage area-ruled cigar body
  const fuseGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.44, 6.2, 16));
  fuseGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuseGeo, jetTacticalMat);
  fuselage.castShadow = shadowCast;
  f5Plane.add(fuselage);

  // Needle nosecone
  const noseGeo = trackGeo(new THREE.ConeGeometry(0.42, 2.35, 16));
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, archWhiteConcreteMat);
  nose.position.z = 4.25;
  nose.castShadow = shadowCast;
  f5Plane.add(nose);

  // Pitot tube
  const pitotGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.028, 0.85, 6));
  pitotGeo.rotateX(Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, materials.chrome);
  pitot.position.z = 5.65;
  f5Plane.add(pitot);

  // Tinted teardrop bubble canopy
  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.38, 16, 12));
  canopyGeo.scale(0.85, 0.72, 2.35);
  const canopy = new THREE.Mesh(canopyGeo, canopyTintMat);
  canopy.position.set(0, 0.36, 2.25);
  f5Plane.add(canopy);

  // Twin side cheek air intakes + splitter fairings
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.42, 2.6)), jetCamoGreenMat);
    intake.position.set(side * 0.44, -0.02, 0.25);
    f5Plane.add(intake);

    const nozzle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.55, 12)), darkIronMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.19, -0.02, -3.28);
    f5Plane.add(nozzle);
  }

  // Swept low delta wings + wingtip Aim-9 Sidewinder rails
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.4, 1.35);
  wingShape.lineTo(3.45, -1.25);
  wingShape.lineTo(3.45, -1.85);
  wingShape.lineTo(0.4, -1.55);
  wingShape.closePath();
  const rightWingGeo = trackGeo(new THREE.ExtrudeGeometry(wingShape, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 }));
  rightWingGeo.rotateX(-Math.PI / 2);
  const rightWing = new THREE.Mesh(rightWingGeo, jetCamoGreenMat);
  rightWing.position.y = -0.05;
  rightWing.castShadow = shadowCast;

  const leftWing = new THREE.Mesh(rightWingGeo, jetCamoGreenMat);
  leftWing.scale.x = -1;
  leftWing.position.y = -0.05;
  leftWing.castShadow = shadowCast;
  f5Plane.add(rightWing, leftWing);

  for (const side of [-1, 1]) {
    const tipRail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 1.5, 8)), archWhiteConcreteMat);
    tipRail.rotation.x = Math.PI / 2;
    tipRail.position.set(side * 3.45, -0.04, -1.4);
    f5Plane.add(tipRail);
  }

  // Swept Horizontal Stabilators
  const stabShape = new THREE.Shape();
  stabShape.moveTo(0.25, -2.0);
  stabShape.lineTo(1.65, -2.95);
  stabShape.lineTo(1.65, -3.35);
  stabShape.lineTo(0.25, -2.95);
  stabShape.closePath();
  const rStabGeo = trackGeo(new THREE.ExtrudeGeometry(stabShape, { depth: 0.07, bevelEnabled: false }));
  rStabGeo.rotateX(-Math.PI / 2);
  const rStab = new THREE.Mesh(rStabGeo, jetTacticalMat);
  const lStab = new THREE.Mesh(rStabGeo, jetTacticalMat);
  lStab.scale.x = -1;
  f5Plane.add(rStab, lStab);

  // Swept Vertical Tail Fin + Aviation Red Beacon
  const finShape = new THREE.Shape();
  finShape.moveTo(-1.35, 0.35);
  finShape.lineTo(-2.85, 2.05);
  finShape.lineTo(-3.45, 2.05);
  finShape.lineTo(-3.15, 0.35);
  finShape.closePath();
  const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015 }));
  finGeo.translate(0, 0, -0.04);
  finGeo.rotateY(-Math.PI / 2);
  const vFin = new THREE.Mesh(finGeo, jetCamoGreenMat);
  vFin.castShadow = shadowCast;
  f5Plane.add(vFin);

  const f5BeaconLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), redBeaconMat);
  f5BeaconLight.position.set(0, 2.12, -3.15);
  f5Plane.add(f5BeaconLight);

  f5Group.add(f5Plane);
  worldGroup.add(f5Group);
  physics.addCylinder(jetPos.x, jetPos.z, 2.2);

  // =========================================================================
  // 2. SABZEH MEYDAN AKAS-BASHI (عکاس‌باشی تاریخی) & AZADI COLUMN
  // =========================================================================
  const akasGroup = new THREE.Group();
  const akX = -6.2;
  const akZ = 15.5;
  akasGroup.position.set(akX, getTerrainHeight(akX, akZ), akZ);
  akasGroup.rotation.y = 0.6;

  const akPlinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.1, 0.45, 12)), travertineWhiteMat);
  akPlinth.position.y = 0.22;
  const photographer = buildBronzeStatueFigure(0.92, -0.55, true);
  photographer.position.set(-0.22, 0.44, -0.25);

  // Antique accordion bellows camera on wooden/brass tripod
  const camY = 1.65;
  for (let l = 0; l < 3; l++) {
    const ang = (l / 3) * Math.PI * 2;
    const tLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.02, 1.25, 6)), darkBronzeMat);
    tLeg.position.set(0.18 + Math.cos(ang) * 0.24, 0.44 + 0.56, 0.42 + Math.sin(ang) * 0.24);
    tLeg.rotation.z = Math.cos(ang) * 0.25;
    tLeg.rotation.x = -Math.sin(ang) * 0.25;
    akasGroup.add(tLeg);
  }
  const bellows = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.34, 0.42)), darkBronzeMat);
  bellows.position.set(0.18, camY, 0.42);
  const camLens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 10)), goldAccentMat);
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0.18, camY, 0.66);
  akasGroup.add(akPlinth, photographer, bellows, camLens);
  worldGroup.add(akasGroup);
  physics.addCylinder(akX, akZ, 0.9);

  // =========================================================================
  // 3. ALL QAZVIN NAMED ROUNDABOUTS & HISTORIC MEMORIAL SCULPTURES
  // =========================================================================
  for (const rb of QAZVIN_ROUNDABOUTS) {
    // Tehran Qadim Gate already has the landmark gate building at (209, 253)
    if (rb.name.includes('تهران قدیم')) continue;

    const g = new THREE.Group();
    const ry = getTerrainHeight(rb.x, rb.z);
    g.position.set(rb.x, ry + 0.34, rb.z);

    if (rb.name.includes('مینودر')) {
      // MEYDAN-E MINOODAR: Iconic "Gate of Paradise" Parabolic Twin Arches + Silk Road Camel Caravan!
      const plinthRing = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(18.5, 19.8, 0.55, 32)),
        travertineWhiteMat,
      );
      plinthRing.position.y = 0.27;
      g.add(plinthRing);
      buildFountainBasin(g, 16.5, 0.52);

      // Soaring split white parabolic arches (iconic Minoodar silhouette)
      addSymmetricParabolicArch(g, 24.5, 19.5, 1.35, 2.2, archWhiteConcreteMat);
      const innerArch = new THREE.Group();
      innerArch.rotation.y = Math.PI * 0.5;
      addSymmetricParabolicArch(innerArch, 21.5, 14.2, 1.05, 1.8, archWhiteConcreteMat);
      g.add(innerArch);

      // Central geometric Persian octagonal dome lantern under the intersecting arches
      const pavilion = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(3.4, 3.8, 4.2, 8)),
        materials.persianTile,
      );
      pavilion.position.y = 2.6;
      const crownRib = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(3.2, 2.8, 8)),
        goldAccentMat,
      );
      crownRib.position.y = 6.1;
      g.add(pavilion, crownRib);

      // Silk Road Camel Caravan (کاروان شتر جاده ابریشم) marching clockwise around outer apron!
      const cameleer = buildBronzeStatueFigure(1.15, -0.45, true);
      cameleer.position.set(13.2, 0.3, 0);
      cameleer.rotation.y = Math.PI * 0.5;
      g.add(cameleer);

      for (let c = 0; c < 6; c++) {
        const ang = 0.25 + c * 0.36;
        const radius = 13.6;
        const camel = buildCamelSculpture(0.95, ang + Math.PI * 0.5, darkBronzeMat);
        camel.position.set(Math.cos(ang) * radius, 0.3, -Math.sin(ang) * radius);
        g.add(camel);
      }
      physics.addCylinder(rb.x, rb.z, 19.2);
    } else if (rb.name.includes('سرداران')) {
      // MEYDAN-E SARDARAN: 4-Rib Memorial Martyrdom Archway + Golden Tulip Flame
      buildFountainBasin(g, Math.min(8.2, rb.r * 0.8), 0.55);
      const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 3.2, 1.2, 12)), travertineWhiteMat);
      ped.position.y = 0.6;
      g.add(ped);
      for (let a = 0; a < 2; a++) {
        const archG = new THREE.Group();
        archG.rotation.y = (a * Math.PI) / 2;
        addSymmetricParabolicArch(archG, 10.5, 11.4, 0.8, 1.1, archWhiteConcreteMat);
        g.add(archG);
      }
      const tulip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 2.8, 8)), goldAccentMat);
      tulip.position.y = 5.4;
      const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.55, 4.2, 8)), materials.persianTile);
      stem.position.y = 2.6;
      g.add(stem, tulip);
      physics.addCylinder(rb.x, rb.z, 5.2);
    } else if (rb.name.includes('جانبازان')) {
      // MEYDAN-E JANBAZAN: Monumental Twin Crescent Memorial Arches & Fountain
      buildFountainBasin(g, 14.0, 0.52);
      for (const side of [-1, 1]) {
        const cres = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(6.8, 0.65, 10, 24, Math.PI * 0.82)),
          archWhiteConcreteMat,
        );
        cres.position.set(side * 4.2, 2.4, 0);
        cres.rotation.z = side > 0 ? 0.32 : Math.PI - 0.32;
        cres.castShadow = shadowCast;
        g.add(cres);
      }
      const centerCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.45, 7.6, 8)), materials.persianTile);
      centerCol.position.y = 4.2;
      const doveCrown = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.15, 0)), goldAccentMat);
      doveCrown.position.y = 8.9;
      g.add(centerCol, doveCrown);
      physics.addCylinder(rb.x, rb.z, 13.5);
    } else if (rb.name.includes('مادر')) {
      // MEYDAN-E MADAR: Graceful Sculpted Mother & Child Monument
      buildFountainBasin(g, 7.0, 0.45);
      const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.8, 2.4, 1.4, 12)), travertineWhiteMat);
      ped.position.y = 0.7;
      const embraceCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.7, 1.3, 0),
        new THREE.Vector3(-1.2, 4.2, 0.3),
        new THREE.Vector3(0, 6.4, 0),
        new THREE.Vector3(1.1, 4.4, -0.2),
        new THREE.Vector3(0.6, 1.3, 0),
      ]);
      const embrace = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(embraceCurve, 22, 0.42, 10, false)), archWhiteConcreteMat);
      embrace.castShadow = shadowCast;
      const halo = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.65, 14, 12)), goldAccentMat);
      halo.position.y = 4.2;
      g.add(ped, embrace, halo);
      physics.addCylinder(rb.x, rb.z, 4.8);
    } else if (rb.name.includes('میرعماد')) {
      // MEYDAN-E MIR EMAD: Giant Reed Calligraphy Pen (قلم نی) & Nastaliq Parchment Arch
      buildFountainBasin(g, 5.4, 0.42);
      const scroll = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(2.6, 0.35, 8, 20, Math.PI * 1.15)),
        travertineWhiteMat,
      );
      scroll.position.y = 2.6;
      const qalam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 6.8, 8)), darkBronzeMat);
      qalam.position.set(0.3, 3.6, 0);
      qalam.rotation.z = -0.32;
      const nib = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.85, 4)), goldAccentMat);
      nib.position.set(1.38, 0.8, 0);
      nib.rotation.z = Math.PI - 0.32;
      g.add(scroll, qalam, nib);
      physics.addCylinder(rb.x, rb.z, 3.8);
    } else if (rb.name.includes('عارف')) {
      // MEYDAN-E AREF QAZVINI: Setar / Music Strings Memorial Column + Poet Bust
      buildFountainBasin(g, 5.2, 0.4);
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 12)), travertineWhiteMat);
      col.position.y = 1.1;
      const lyre = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.4, 0.16, 8, 22)), goldAccentMat);
      lyre.position.y = 3.8;
      const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.15, 4.2, 8)), darkBronzeMat);
      stem.position.y = 4.1;
      g.add(col, lyre, stem);
      physics.addCylinder(rb.x, rb.z, 3.6);
    } else if (rb.name.includes('قدس')) {
      // MEYDAN-E QODS: Golden Octagonal Dome Pavilion (Qubbat al-Sakhrah homage)
      buildFountainBasin(g, 6.2, 0.42);
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 2.4, 2.6, 8)), materials.persianTile);
      drum.position.y = 1.4;
      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.0, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)), goldAccentMat);
      dome.position.y = 2.65;
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 1.2, 8)), goldAccentMat);
      spire.position.y = 5.1;
      g.add(drum, dome, spire);
      physics.addCylinder(rb.x, rb.z, 4.2);
    } else if (rb.name.includes('استاندارد')) {
      // MEYDAN-E ESTANDARD: Interlocking Precision Calipers & Gear Ring
      buildFountainBasin(g, 5.8, 0.42);
      const ringA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.2, 0.24, 10, 24)), materials.steelModern);
      ringA.position.y = 3.2;
      const ringB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.4, 0.18, 10, 20)), goldAccentMat);
      ringB.position.y = 3.2;
      ringB.rotation.y = Math.PI * 0.45;
      const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.4, 1.1, 10)), travertineWhiteMat);
      plinth.position.y = 0.55;
      g.add(plinth, ringA, ringB);
      physics.addCylinder(rb.x, rb.z, 3.8);
    } else if (rb.name.includes('میرداماد')) {
      // MEYDAN-E MIRDAMAD: Brass Celestial Astrolabe Sphere
      buildFountainBasin(g, 5.4, 0.4);
      const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.0, 1.35, 1.6, 12)), travertineWhiteMat);
      ped.position.y = 0.8;
      for (let i = 0; i < 3; i++) {
        const orbit = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.65 - i * 0.25, 0.08, 8, 24)), goldAccentMat);
        orbit.position.y = 3.4;
        orbit.rotation.set(i * 0.7, i * 1.1, 0.3);
        g.add(orbit);
      }
      g.add(ped);
      physics.addCylinder(rb.x, rb.z, 3.6);
    } else if (rb.name.includes('عدل')) {
      // MEYDAN-E ADL: Scales of Justice Monument
      buildFountainBasin(g, 4.6, 0.4);
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.75, 4.6, 10)), travertineWhiteMat);
      col.position.y = 2.3;
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.18, 0.18)), goldAccentMat);
      beam.position.y = 4.55;
      for (const sx of [-1.45, 1.45]) {
        const pan = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 0.4, 12)), goldAccentMat);
        pan.rotation.x = Math.PI;
        pan.position.set(sx, 3.4, 0);
        g.add(pan);
      }
      g.add(col, beam);
      physics.addCylinder(rb.x, rb.z, 3.2);
    } else if (rb.name) {
      // Named civic roundabouts (Hassanpour, Hambastegi, Enghelab, Golestan, Halalab)
      const rBasin = Math.max(2.6, Math.min(5.6, rb.r * 0.76));
      buildFountainBasin(g, rBasin, 0.42);
      const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.35, 1.4, 10)), travertineWhiteMat);
      ped.position.y = 0.7;
      const rib = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.75, 3.4, 8)), materials.persianTile);
      rib.position.y = 3.0;
      const crown = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.62, 0)), goldAccentMat);
      crown.position.y = 5.15;
      g.add(ped, rib, crown);
      physics.addCylinder(rb.x, rb.z, Math.min(4.2, rBasin));
    } else if (rb.r >= 4.0) {
      // Secondary unnamed roundabouts: clean travertine planter ring
      buildFountainBasin(g, Math.max(2.2, rb.r * 0.72), 0.36);
      physics.addCylinder(rb.x, rb.z, Math.max(2.0, rb.r * 0.65));
    }

    worldGroup.add(g);
  }

  // Historic Statues & Tombs from Qazvin POIs (Nicolai Alexanderovic monument & Shahid Sales Mausoleum)
  const nicGroup = new THREE.Group();
  const nicY = getTerrainHeight(121.2, -14.8);
  nicGroup.position.set(121.2, nicY, -14.8);
  const nicBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.35, 1.4, 12)), travertineWhiteMat);
  nicBase.position.y = 0.7;
  const nicFig = buildBronzeStatueFigure(0.9, -0.25, true);
  nicFig.position.y = 1.4;
  nicGroup.add(nicBase, nicFig);
  worldGroup.add(nicGroup);
  physics.addCylinder(121.2, -14.8, 1.3);

  const salesGroup = new THREE.Group();
  const salesY = getTerrainHeight(-49.4, 248.3);
  salesGroup.position.set(-49.4, salesY, 248.3);
  const salesBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.8, 4.1, 1.8, 8)), travertineWhiteMat);
  salesBase.position.y = 0.9;
  const salesDome = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(3.4, 3.6, 8)),
    materials.persianTile,
  );
  salesDome.position.y = 3.6;
  const salesFinial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 8)), goldAccentMat);
  salesFinial.position.y = 5.55;
  salesGroup.add(salesBase, salesDome, salesFinial);
  worldGroup.add(salesGroup);
  physics.addCylinder(-49.4, 248.3, 4.0);

  // =========================================================================
  // 4. BOOSTAN-E FADAK / BARAJIN FOREST PARK (بوستان باراجین و بام قزوین)
  // =========================================================================
  // A) Barajin paved mountain parkway asphalt & curbstones
  const barajinPos: number[] = [];
  const barajinNrm: number[] = [];
  const barajinUv: number[] = [];
  const barajinIdx: number[] = [];
  let bVCount = 0;

  for (const rd of BARAJIN_PARK_ROADS) {
    for (let i = 0; i < rd.pts.length - 1; i++) {
      const ax = rd.pts[i][0];
      const az = rd.pts[i][1];
      const bx = rd.pts[i + 1][0];
      const bz = rd.pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const tx = (bx - ax) / len;
      const tz = (bz - az) / len;
      const nx = -tz;
      const nz = tx;
      const steps = Math.max(2, Math.ceil(len / 8));
      const base = bVCount;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = ax + (bx - ax) * t;
        const cz = az + (bz - az) * t;
        const lx = cx - nx * rd.hw;
        const lz = cz - nz * rd.hw;
        const rx = cx + nx * rd.hw;
        const rz = cz + nz * rd.hw;
        barajinPos.push(lx, getTerrainHeight(lx, lz) + 0.06, lz);
        barajinPos.push(rx, getTerrainHeight(rx, rz) + 0.06, rz);
        barajinNrm.push(0, 1, 0, 0, 1, 0);
        barajinUv.push(0, (t * len) / 5.5, 1, (t * len) / 5.5);
        bVCount += 2;
      }
      for (let s = 0; s < steps; s++) {
        const a = base + s * 2;
        barajinIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const barajinRoadGeo = new THREE.BufferGeometry();
  barajinRoadGeo.setAttribute('position', new THREE.Float32BufferAttribute(barajinPos, 3));
  barajinRoadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barajinNrm, 3));
  barajinRoadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(barajinUv, 2));
  barajinRoadGeo.setIndex(barajinIdx);
  barajinRoadGeo.computeBoundingSphere();
  const barajinRoadMesh = new THREE.Mesh(trackGeo(barajinRoadGeo), materials.asphaltRoad);
  barajinRoadMesh.receiveShadow = true;
  worldGroup.add(barajinRoadMesh);

  // B) Barajin Martyrs Memorial Monument & Bam-e Qazvin Scenic Overlook (412, -1246)
  const bamGroup = new THREE.Group();
  const bamPos = LANDMARKS.BARAJIN_TOWER;
  const bamY = getTerrainHeight(bamPos.x, bamPos.z);
  bamGroup.position.set(bamPos.x, bamY, bamPos.z);

  const plazaSlab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(16, 17.5, 0.85, 16)), travertineWhiteMat);
  plazaSlab.position.y = 0.25;
  plazaSlab.receiveShadow = true;
  bamGroup.add(plazaSlab);

  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Group();
    leg.rotation.y = (i * Math.PI) / 4;
    addSymmetricParabolicArch(leg, 13.5, 15.5, 0.72, 0.95, archWhiteConcreteMat);
    bamGroup.add(leg);
  }
  const tombStone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 3.0, 0.65, 8)), darkBronzeMat);
  tombStone.position.y = 0.82;
  const minaretFinial = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.1, 0)), goldAccentMat);
  minaretFinial.position.y = 16.5;
  bamGroup.add(tombStone, minaretFinial);
  worldGroup.add(bamGroup);
  physics.addCylinder(bamPos.x, bamPos.z, 3.6);

  // C) Animated Dalfak Ferris Wheel in Barajin Amusement Park (576, -1196)
  const wheelPos = LANDMARKS.BARAJIN_WHEEL;
  const wheelY = getTerrainHeight(wheelPos.x, wheelPos.z);
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(wheelPos.x, wheelY, wheelPos.z);
  wheelGroup.rotation.y = -0.35;

  const wheelPad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(12, 13, 0.6, 16)), travertineWhiteMat);
  wheelPad.position.y = 0.2;
  wheelGroup.add(wheelPad);

  const hubHeight = 19.5;
  const wheelRadius = 15.5;
  for (const sz of [-2.4, 2.4]) {
    for (const sgn of [-1, 1]) {
      const legLen = Math.hypot(8.5, hubHeight);
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.45, legLen, 8)), materials.steelModern);
      leg.position.set(sgn * 4.25, hubHeight * 0.5, sz);
      leg.rotation.z = sgn * Math.atan2(8.5, hubHeight);
      leg.castShadow = shadowCast;
      wheelGroup.add(leg);
    }
  }

  const ferrisWheelPivot = new THREE.Group();
  ferrisWheelPivot.position.set(0, hubHeight, 0);

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.7,
    }),
  );
  for (const rz of [-1.15, 1.15]) {
    const outerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(wheelRadius, 0.22, 8, 36)), rimMat);
    outerRim.position.z = rz;
    const innerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(wheelRadius * 0.62, 0.14, 8, 24)), rimMat);
    innerRim.position.z = rz;
    ferrisWheelPivot.add(outerRim, innerRim);
  }

  const gondolaPivots: THREE.Group[] = [];
  const cabinColors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6'];
  const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, wheelRadius * 2, 6));
  const cabinGeo = trackGeo(new THREE.BoxGeometry(1.7, 1.9, 1.5));
  const cabinMats = cabinColors.map((col) =>
    trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.4 })),
  );

  const numCabins = 14;
  for (let i = 0; i < numCabins; i++) {
    const ang = (i / numCabins) * Math.PI * 2;
    if (i < numCabins / 2) {
      for (const rz of [-1.15, 1.15]) {
        const spoke = new THREE.Mesh(spokeGeo, materials.steelModern);
        spoke.position.z = rz;
        spoke.rotation.z = ang;
        ferrisWheelPivot.add(spoke);
      }
    }
    const gPivot = new THREE.Group();
    gPivot.position.set(Math.cos(ang) * wheelRadius, Math.sin(ang) * wheelRadius, 0);
    const hanger = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6)), darkIronMat);
    hanger.position.y = -0.55;
    const cabin = new THREE.Mesh(cabinGeo, cabinMats[i % cabinMats.length]);
    cabin.position.y = -1.65;
    cabin.castShadow = shadowCast;
    gPivot.add(hanger, cabin);
    ferrisWheelPivot.add(gPivot);
    gondolaPivots.push(gPivot);
  }
  wheelGroup.add(ferrisWheelPivot);
  worldGroup.add(wheelGroup);
  physics.addCylinder(wheelPos.x, wheelPos.z, 3.2);

  // D) Barajin Canyon Suspension Bridge (پل معلق بوستان باراجین) at (294, -1172)
  const brPos = LANDMARKS.BARAJIN_BRIDGE;
  const deckY = 27.35; // Matches anchor ledges in terrain.ts (x=250 & x=338, h=27.0)
  const spanLen = 88;
  const brGroup = new THREE.Group();
  brGroup.position.set(brPos.x, deckY, brPos.z);

  const brDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanLen, 0.45, 4.0)),
    materials.woodPresent,
  );
  brDeck.castShadow = shadowCast;
  brDeck.receiveShadow = true;
  brGroup.add(brDeck);

  // Twin H-Pylon Towers
  for (const px of [-26, 26]) {
    for (const pz of [-2.15, 2.15]) {
      const towerLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 18.5, 1.1)), archWhiteConcreteMat);
      towerLeg.position.set(px, 3.5, pz);
      towerLeg.castShadow = shadowCast;
      brGroup.add(towerLeg);
    }
    const crossBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 0.9, 5.2)), archWhiteConcreteMat);
    crossBar.position.set(px, 11.2, 0);
    brGroup.add(crossBar);
  }

  // Main catenary suspension cables & vertical suspenders
  const cableMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.78 }));
  for (const pz of [-2.05, 2.05]) {
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-44, 0.8, pz),
      new THREE.Vector3(-26, 12.2, pz),
      new THREE.Vector3(0, 3.2, pz),
      new THREE.Vector3(26, 12.2, pz),
      new THREE.Vector3(44, 0.8, pz),
    ]);
    const mainCable = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cableCurve, 32, 0.14, 6, false)), cableMat);
    brGroup.add(mainCable);

    for (let sx = -40; sx <= 40; sx += 5) {
      if (Math.abs(Math.abs(sx) - 26) < 2) continue;
      let cableH = 3.2;
      if (Math.abs(sx) < 26) {
        const u = sx / 26;
        cableH = 3.2 + 9.0 * u * u;
      } else {
        const u = (Math.abs(sx) - 26) / 18;
        cableH = 12.2 * (1 - u);
      }
      const rodH = Math.max(0.4, cableH - 0.2);
      const rod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, rodH, 5)), cableMat);
      rod.position.set(sx, 0.2 + rodH * 0.5, pz);
      brGroup.add(rod);
    }
  }
  worldGroup.add(brGroup);
  // Add walkable bridge ramp colliders across span so player can walk onto & across Barajin suspension bridge!
  physics.addBox({
    id: 'barajin_bridge_rail_n',
    minX: brPos.x - spanLen * 0.5,
    maxX: brPos.x + spanLen * 0.5,
    minZ: brPos.z - 2.4,
    maxZ: brPos.z - 1.9,
    maxY: deckY + 2.0,
    era: 'both',
  });
  physics.addBox({
    id: 'barajin_bridge_rail_s',
    minX: brPos.x - spanLen * 0.5,
    maxX: brPos.x + spanLen * 0.5,
    minZ: brPos.z + 1.9,
    maxZ: brPos.z + 2.4,
    maxY: deckY + 2.0,
    era: 'both',
  });

  // E) Barajin Gazebos (آلاچیق‌ها) & Mountain Cypress / Pine Forest Groves
  const gazeboSpots: Array<[number, number]> = [
    [495, -1085],
    [462, -1125],
    [515, -1148],
    [486, -1198],
    [425, -1202],
    [362, -1188],
    [556, -1142],
  ];
  const gazPostGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.08, 2.5, 6));
  const gazRoofGeo = trackGeo(new THREE.ConeGeometry(2.6, 1.35, 6));
  const gazFloorGeo = trackGeo(new THREE.CylinderGeometry(2.3, 2.45, 0.28, 6));
  const gazRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.7 }));

  for (const [gx, gz] of gazeboSpots) {
    const gy = getTerrainHeight(gx, gz);
    const gzGrp = new THREE.Group();
    gzGrp.position.set(gx, gy, gz);
    const fl = new THREE.Mesh(gazFloorGeo, travertineWhiteMat);
    fl.position.y = 0.14;
    const rf = new THREE.Mesh(gazRoofGeo, gazRoofMat);
    rf.position.y = 3.2;
    rf.castShadow = shadowCast;
    gzGrp.add(fl, rf);
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const post = new THREE.Mesh(gazPostGeo, darkBronzeMat);
      post.position.set(Math.cos(a) * 1.95, 1.4, Math.sin(a) * 1.95);
      gzGrp.add(post);
    }
    worldGroup.add(gzGrp);
    physics.addCylinder(gx, gz, 2.2);
  }

  // Barajin Pine & Cypress Forest (instanced multi-tier conifers)
  const pineCount = quality === 'low' ? 180 : quality === 'medium' ? 360 : 560;
  const pinePosList: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (let attempt = 0; attempt < 2600 && pinePosList.length < pineCount; attempt++) {
    const px = 220 + rand() * 440;
    const pz = -1320 + rand() * 310;
    if (isOnCityRoad(px, pz, 2.4)) continue;
    if (Math.hypot(px - bamPos.x, pz - bamPos.z) < 20) continue;
    if (Math.hypot(px - wheelPos.x, pz - wheelPos.z) < 18) continue;
    if (Math.hypot(px - brPos.x, pz - brPos.z) < 16) continue;
    const py = getTerrainHeight(px, pz);
    if (py < 12) continue;
    pinePosList.push({ x: px, y: py, z: pz, s: 0.78 + rand() * 0.72 });
  }
  if (pinePosList.length > 0) {
    const tPart = new THREE.CylinderGeometry(0.16, 0.28, 3.2, 7);
    tPart.translate(0, 1.6, 0);
    const pineTrunkInst = new THREE.InstancedMesh(trackGeo(tPart), materials.bark, pinePosList.length);

    const cone1 = new THREE.ConeGeometry(1.75, 3.6, 7).toNonIndexed();
    cone1.translate(0, 3.4, 0);
    const cone2 = new THREE.ConeGeometry(1.35, 3.2, 7).toNonIndexed();
    cone2.translate(0, 5.1, 0);
    const cone3 = new THREE.ConeGeometry(0.85, 2.5, 7).toNonIndexed();
    cone3.translate(0, 6.6, 0);
    const pineCrownGeo = trackGeo(mergeGeometries([cone1, cone2, cone3], false));
    cone1.dispose();
    cone2.dispose();
    cone3.dispose();

    const pineCrownMat = trackMat(new THREE.MeshStandardMaterial({ color: '#274f32', roughness: 0.85 }));
    const pineCrownInst = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pinePosList.length);
    pineCrownInst.castShadow = shadowCast;

    const dummy = new THREE.Object3D();
    const pineCol = new THREE.Color();
    for (let i = 0; i < pinePosList.length; i++) {
      const p = pinePosList[i];
      dummy.position.set(p.x, p.y - 0.15, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      pineTrunkInst.setMatrixAt(i, dummy.matrix);
      pineCrownInst.setMatrixAt(i, dummy.matrix);
      pineCol.setHSL(0.35 + (rand() - 0.5) * 0.05, 0.42, 0.24 + rand() * 0.14);
      pineCrownInst.setColorAt(i, pineCol);
    }
    pineTrunkInst.instanceMatrix.needsUpdate = true;
    pineCrownInst.instanceMatrix.needsUpdate = true;
    if (pineCrownInst.instanceColor) pineCrownInst.instanceColor.needsUpdate = true;
    pineTrunkInst.computeBoundingSphere();
    pineCrownInst.computeBoundingSphere();
    worldGroup.add(pineTrunkInst, pineCrownInst);
  }

  // =========================================================================
  // 5. PACKED-ATLAS STREET & ALLEY NAME PLAQUES (تابلوهای واقعی خیابان‌ها و کوچه‌ها)
  // =========================================================================
  interface SignPlacement {
    x: number;
    y: number;
    z: number;
    yaw: number;
    label: string;
    isAlley: boolean;
    isHighway: boolean;
  }

  const allRoadsForSigns: QazvinRoad[] = [...QAZVIN_ROADS, ...BARAJIN_PARK_ROADS];
  const signPlacements: SignPlacement[] = [];
  const signBuckets = new Map<string, Array<{ x: number; z: number }>>();
  const seenNameGrid = new Map<string, number>();

  const canPlaceSign = (x: number, z: number, name: string, isAlley: boolean) => {
    const cx = Math.floor(x / 18);
    const cz = Math.floor(z / 18);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = signBuckets.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          if (Math.hypot(list[i].x - x, list[i].z - z) < 18) return false;
        }
      }
    }
    // Limit signs sharing the exact same road name within nearby blocks so variety maximizes across all 384 slots
    const gridNameKey = `${name}_${Math.floor(x / 150)}_${Math.floor(z / 150)}`;
    const countHere = seenNameGrid.get(gridNameKey) || 0;
    if (countHere >= (isAlley ? 1 : 2)) return false;
    seenNameGrid.set(gridNameKey, countHere + 1);

    const k = `${cx},${cz}`;
    const arr = signBuckets.get(k);
    if (arr) arr.push({ x, z });
    else signBuckets.set(k, [{ x, z }]);
    return true;
  };

  // Prioritize roundabouts, major boulevards/streets, then tertiaries, then authentic named Qazvin alleys (کوچه‌ها)
  const MAX_SIGNS = 384; // 3 atlases * 128 slots = 384 crisp street & alley signs in 4 draw calls!

  // 1) Named Qazvin Roundabouts get square signs right at edge
  for (const rb of QAZVIN_ROUNDABOUTS) {
    if (!rb.name || signPlacements.length >= MAX_SIGNS) continue;
    const sx = rb.x;
    const sz = rb.z + rb.r + 0.6;
    if (canPlaceSign(sx, sz, rb.name, false)) {
      signPlacements.push({
        x: sx,
        y: getTerrainHeight(sx, sz),
        z: sz,
        yaw: 0,
        label: rb.name,
        isAlley: false,
        isHighway: false,
      });
    }
  }

  // 2) Major highways, boulevards, streets & Barajin park roads
  const majorNamed = allRoadsForSigns.filter(
    (r) => r.name && (r.kind === 'highway' || r.kind === 'boulevard' || r.kind === 'street' || r.kind === 'tertiary'),
  );
  const alleyNamed = allRoadsForSigns.filter((r) => r.name && r.kind === 'alley');

  const tryAddRoadSign = (rd: QazvinRoad, isAlley: boolean) => {
    if (signPlacements.length >= MAX_SIGNS || rd.pts.length < 2) return;
    const pA = rd.pts[0];
    const pB = rd.pts[Math.min(1, rd.pts.length - 1)];
    const len = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    if (len < 1.5) return;
    const tx = (pB[0] - pA[0]) / len;
    const tz = (pB[1] - pA[1]) / len;
    const nx = -tz;
    const nz = tx;

    const alongOffset = Math.min(len * 0.45, isAlley ? 3.2 : 6.0);
    const latOffset = rd.hw + (isAlley ? 1.15 : 1.75);
    const sx = pA[0] + tx * alongOffset + nx * latOffset;
    const sz = pA[1] + tz * alongOffset + nz * latOffset;
    if (isOnCityRoad(sx, sz, 0.35)) return;
    if (!canPlaceSign(sx, sz, rd.name, isAlley)) return;

    signPlacements.push({
      x: sx,
      y: getTerrainHeight(sx, sz),
      z: sz,
      yaw: Math.atan2(tx, tz),
      label: rd.name,
      isAlley,
      isHighway: rd.kind === 'highway',
    });
  };

  for (const rd of majorNamed) {
    if (signPlacements.length >= 210) break;
    tryAddRoadSign(rd, false);
  }
  for (const rd of alleyNamed) {
    if (signPlacements.length >= MAX_SIGNS) break;
    tryAddRoadSign(rd, true);
  }

  // Build 3 packed 2048x2048 CanvasTexture atlases (4 cols x 32 rows = 128 slots of 512x64 each)
  if (signPlacements.length > 0) {
    const SLOTS_PER_ATLAS = 128;
    const COLS = 4;
    const ROWS = 32;
    const SLOT_W = 512;
    const SLOT_H = 64;
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.052, 2.75, 6));
    poleGeo.translate(0, 1.375, 0);
    const poleInst = new THREE.InstancedMesh(poleGeo, darkIronMat, signPlacements.length);
    const pDummy = new THREE.Object3D();

    for (let i = 0; i < signPlacements.length; i++) {
      const sp = signPlacements[i];
      pDummy.position.set(sp.x, sp.y, sp.z);
      pDummy.rotation.set(0, sp.yaw, 0);
      pDummy.scale.set(1, sp.isAlley ? 0.92 : 1.0, 1);
      pDummy.updateMatrix();
      poleInst.setMatrixAt(i, pDummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    worldGroup.add(poleInst);

    const numAtlases = Math.ceil(signPlacements.length / SLOTS_PER_ATLAS);
    for (let aIdx = 0; aIdx < numAtlases; aIdx++) {
      const start = aIdx * SLOTS_PER_ATLAS;
      const end = Math.min(signPlacements.length, start + SLOTS_PER_ATLAS);

      const canvas = document.createElement('canvas');
      canvas.width = COLS * SLOT_W;
      canvas.height = ROWS * SLOT_H;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#0f3c78';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const posArr: number[] = [];
      const normArr: number[] = [];
      const uvArr: number[] = [];
      const idxArr: number[] = [];

      for (let idx = start; idx < end; idx++) {
        const sp = signPlacements[idx];
        const slot = idx - start;
        const col = slot % COLS;
        const row = Math.floor(slot / COLS);
        const cx = col * SLOT_W;
        const cy = row * SLOT_H;

        // Paint authentic Iranian municipal blue plaque
        ctx.fillStyle = sp.isHighway ? '#0b5d36' : sp.isAlley ? '#134e8c' : '#0b356e';
        ctx.fillRect(cx + 2, cy + 2, SLOT_W - 4, SLOT_H - 4);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx + 6, cy + 6, SLOT_W - 12, SLOT_H - 12);

        // Municipality accent bar on left side
        ctx.fillStyle = sp.isAlley ? '#38bdf8' : '#facc15';
        ctx.fillRect(cx + 12, cy + 12, 10, SLOT_H - 24);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = 'rtl';
        const txt = sp.label.length > 28 ? `${sp.label.slice(0, 26)}…` : sp.label;
        ctx.font = `bold ${txt.length > 20 ? 22 : 26}px Tahoma, Arial, sans-serif`;
        ctx.fillText(txt, cx + SLOT_W * 0.52, cy + SLOT_H * 0.52);

        // Atlas UV rectangle (Canvas Y top -> Three UV Y bottom)
        const u0 = (cx + 2) / canvas.width;
        const u1 = (cx + SLOT_W - 2) / canvas.width;
        const vTop = 1 - (cy + 2) / canvas.height;
        const vBot = 1 - (cy + SLOT_H - 2) / canvas.height;

        // Add double-sided plaque board centered atop pole
        const bw = sp.isAlley ? 1.32 : 1.62;
        const bh = sp.isAlley ? 0.36 : 0.44;
        const boardY = sp.y + (sp.isAlley ? 2.52 : 2.74);
        const cosY = Math.cos(sp.yaw);
        const sinY = Math.sin(sp.yaw);

        const pushFace = (zOff: number, flipU: boolean) => {
          const base = posArr.length / 3;
          const xL = -bw * 0.5;
          const xR = bw * 0.5;
          const p0x = sp.x + xL * cosY + zOff * sinY;
          const p0z = sp.z - xL * sinY + zOff * cosY;
          const p1x = sp.x + xR * cosY + zOff * sinY;
          const p1z = sp.z - xR * sinY + zOff * cosY;

          posArr.push(
            p0x, boardY - bh * 0.5, p0z,
            p1x, boardY - bh * 0.5, p1z,
            p0x, boardY + bh * 0.5, p0z,
            p1x, boardY + bh * 0.5, p1z,
          );
          const nx = flipU ? -sinY : sinY;
          const nz = flipU ? -cosY : cosY;
          normArr.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
          const ua = flipU ? u1 : u0;
          const ub = flipU ? u0 : u1;
          uvArr.push(ua, vBot, ub, vBot, ua, vTop, ub, vTop);
          if (!flipU) idxArr.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
          else idxArr.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        };
        pushFace(0.032, false);
        pushFace(-0.032, true);
      }

      const atlasTex = new THREE.CanvasTexture(canvas);
      atlasTex.colorSpace = THREE.SRGBColorSpace;
      atlasTex.anisotropy = 8;
      atlasTex.needsUpdate = true;
      const atlasMat = trackMat(new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.42, metalness: 0.08 }));

      const batchGeo = new THREE.BufferGeometry();
      batchGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      batchGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      batchGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      batchGeo.setIndex(idxArr);
      batchGeo.computeBoundingSphere();

      const batchMesh = new THREE.Mesh(trackGeo(batchGeo), atlasMat);
      worldGroup.add(batchMesh);
    }
  }

  // =========================================================================
  // 6. OVERHEAD HIGHWAY DIRECTIONAL GANTRIES, CANTILEVER TRAFFIC SIGNALS & STREET HARDWARE
  // =========================================================================
  const gantries: Array<{ x: number; z: number; yaw: number; faMain: string; faSub: string }> = [
    { x: 542, z: -1024, yaw: 0.28, faMain: 'بوستان باراجین  ↑   بام قزوین', faSub: '← میدان جانبازان    |    شهید بابایی →' },
    { x: 185, z: -428, yaw: 0.55, faMain: 'بلوار شهید بابایی  ↑   مینودر', faSub: '← خیابان بهشتی    |    میدان سرداران →' },
    { x: 830, z: 162, yaw: -0.35, faMain: 'میدان مینودر  ↑   بزرگراه قزوین-تهران', faSub: 'دروازه بهشت · کاروان جاده ابریشم' },
    { x: 24, z: -20, yaw: 0, faMain: 'میدان آزادی  ↑   خیابان خیام و فردوسی', faSub: '← سبزه‌میدان و سپه    |    طالقانی →' },
  ];

  for (const gt of gantries) {
    const gy = getTerrainHeight(gt.x, gt.z);
    const gg = new THREE.Group();
    gg.position.set(gt.x, gy, gt.z);
    gg.rotation.y = gt.yaw;

    for (const px of [-5.8, 5.8]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8)), materials.steelModern);
      leg.position.set(px, 3.1, 0);
      gg.add(leg);
    }
    const truss = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.2, 0.42, 0.38)), materials.steelModern);
    truss.position.set(0, 5.85, 0);
    gg.add(truss);

    const gcv = document.createElement('canvas');
    gcv.width = 512;
    gcv.height = 128;
    const gctx = gcv.getContext('2d')!;
    gctx.fillStyle = '#0b5d36';
    gctx.fillRect(0, 0, 512, 128);
    gctx.strokeStyle = '#ffffff';
    gctx.lineWidth = 6;
    gctx.strokeRect(6, 6, 500, 116);
    gctx.fillStyle = '#ffffff';
    gctx.textAlign = 'center';
    gctx.direction = 'rtl';
    gctx.font = 'bold 30px Tahoma, Arial, sans-serif';
    gctx.fillText(gt.faMain, 256, 48);
    gctx.fillStyle = '#fef08a';
    gctx.font = 'bold 21px Tahoma, Arial, sans-serif';
    gctx.fillText(gt.faSub, 256, 94);

    const gTex = new THREE.CanvasTexture(gcv);
    gTex.colorSpace = THREE.SRGBColorSpace;
    const gMat = trackMat(new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.42 }));
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 1.85, 0.16)), gMat);
    board.position.set(0, 5.85, 0.12);
    gg.add(board);
    presentPropsGroup.add(gg);
  }

  // Cantilever Yellow/Black Traffic Signals at Major Qazvin Intersections
  const signalCoords: Array<[number, number, number]> = [
    [14, -8, 0],
    [102, 12, 0.2],
    [42, -96, Math.PI * 0.5],
    [76, -155, Math.PI * 0.5],
    [-20, -45, Math.PI * 0.5],
    [152, -462, 0.5],
    [225, 232, -0.3],
    [440, -920, 0.4],
  ];
  const sigPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 5.6, 8));
  const sigArmGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.16, 0.16));
  const sigBoxGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.92, 0.28));
  const sigLampGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10));
  sigLampGeo.rotateX(Math.PI / 2);
  const sigGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 2.2 }));
  const sigAmberMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.4 }));
  const sigRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.4 }));

  for (let i = 0; i < signalCoords.length; i++) {
    const [sx, sz, yaw] = signalCoords[i];
    if (isOnCityRoad(sx, sz, 0.2)) continue;
    const sy = getTerrainHeight(sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = yaw;
    const post = new THREE.Mesh(sigPoleGeo, yellowPaintMat);
    post.position.y = 2.8;
    const arm = new THREE.Mesh(sigArmGeo, yellowPaintMat);
    arm.position.set(2.0, 5.45, 0);
    const head = new THREE.Mesh(sigBoxGeo, darkIronMat);
    head.position.set(3.4, 5.15, 0);

    const isRed = i % 2 === 1;
    const lRed = new THREE.Mesh(sigLampGeo, isRed ? sigGreenMat : sigRedMat);
    lRed.position.set(3.4, 5.42, 0.14);
    const lAmb = new THREE.Mesh(sigLampGeo, sigAmberMat);
    lAmb.position.set(3.4, 5.15, 0.14);
    const lGrn = new THREE.Mesh(sigLampGeo, isRed ? sigRedMat : sigGreenMat);
    lGrn.position.set(3.4, 4.88, 0.14);
    sg.add(post, arm, head, lRed, lAmb, lGrn);
    presentPropsGroup.add(sg);
  }

  // Instanced Divided-Boulevard Raised Center Medians (رفیوژ وسط بلوارها) & Cast-Iron Manhole Covers
  const medianSpecs: Array<{ x: number; y: number; z: number; yaw: number; len: number }> = [];
  const manholeSpecs: Array<{ x: number; y: number; z: number }> = [];

  for (const rd of QAZVIN_ROADS) {
    if (rd.pts.length < 2) continue;
    if (rd.kind === 'boulevard' || rd.kind === 'street') {
      const midPt = rd.pts[Math.floor(rd.pts.length / 2)];
      if (manholeSpecs.length < 280) {
        manholeSpecs.push({ x: midPt[0] + 0.6, y: getTerrainHeight(midPt[0] + 0.6, midPt[1]) + 0.088, z: midPt[1] });
      }
    }
    if (rd.kind === 'boulevard' && rd.hw >= 3.2 && rd.pts.length >= 2) {
      for (let s = 0; s < rd.pts.length - 1 && medianSpecs.length < 160; s++) {
        const ax = rd.pts[s][0];
        const az = rd.pts[s][1];
        const bx = rd.pts[s + 1][0];
        const bz = rd.pts[s + 1][1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 24) continue;
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const my = getTerrainHeight(mx, mz);
        medianSpecs.push({
          x: mx,
          y: my,
          z: mz,
          yaw: Math.atan2(bx - ax, bz - az),
          len: Math.min(len - 10, 16),
        });
      }
    }
  }

  if (manholeSpecs.length > 0) {
    const mhGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14));
    const mhInst = new THREE.InstancedMesh(mhGeo, darkIronMat, manholeSpecs.length);
    const mhDummy = new THREE.Object3D();
    for (let i = 0; i < manholeSpecs.length; i++) {
      const m = manholeSpecs[i];
      mhDummy.position.set(m.x, m.y, m.z);
      mhDummy.rotation.set(0, 0, 0);
      mhDummy.scale.setScalar(1);
      mhDummy.updateMatrix();
      mhInst.setMatrixAt(i, mhDummy.matrix);
    }
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    worldGroup.add(mhInst);
  }

  if (medianSpecs.length > 0) {
    const medUnitGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.24, 1.0));
    medUnitGeo.translate(0, 0.12, 0);
    const medInst = new THREE.InstancedMesh(medUnitGeo, materials.curbstone, medianSpecs.length);
    const bushGeo = trackGeo(new THREE.SphereGeometry(0.32, 7, 6));
    const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: '#33693b', roughness: 0.85 }));
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, medianSpecs.length * 3);
    const mDummy = new THREE.Object3D();
    let bIdx = 0;
    for (let i = 0; i < medianSpecs.length; i++) {
      const m = medianSpecs[i];
      mDummy.position.set(m.x, m.y + 0.04, m.z);
      mDummy.rotation.set(0, m.yaw, 0);
      mDummy.scale.set(1, 1, m.len);
      mDummy.updateMatrix();
      medInst.setMatrixAt(i, mDummy.matrix);

      const sinY = Math.sin(m.yaw);
      const cosY = Math.cos(m.yaw);
      for (const offset of [-m.len * 0.28, 0, m.len * 0.28]) {
        mDummy.position.set(m.x + sinY * offset, m.y + 0.34, m.z + cosY * offset);
        mDummy.scale.set(1, 0.8, 1);
        mDummy.updateMatrix();
        bushInst.setMatrixAt(bIdx++, mDummy.matrix);
      }
    }
    medInst.instanceMatrix.needsUpdate = true;
    bushInst.instanceMatrix.needsUpdate = true;
    medInst.computeBoundingSphere();
    bushInst.computeBoundingSphere();
    worldGroup.add(medInst, bushInst);
  }

  // Keep pastPropsGroup balanced with heritage markers
  void pastPropsGroup;

  return {
    ferrisWheelPivot,
    gondolaPivots,
    f5BeaconLight,
  };
}
