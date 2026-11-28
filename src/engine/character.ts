import * as THREE from 'three';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'interact' | 'punch' | 'hit' | 'knockdown' | 'drive';

export interface ProceduralCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  astrolabeGlow: THREE.Mesh;
  updateAnimation: (
    dt: number,
    state: CharacterAnimState,
    speedNorm: number,
    elapsed: number,
    grounded?: boolean,
  ) => void;
  setGhostMode: (enabled: boolean, tintHex?: string) => void;
  setHeadVisible: (visible: boolean) => void;
  dispose: () => void;
}

export interface CharacterPalette {
  coatColor: string;
  pantsColor: string;
  hairColor: string;
  accentColor: string;
  skinColor?: string;
  isPlayer?: boolean;
}

export function createProceduralCharacter(
  palette: CharacterPalette,
  fabricNormal?: THREE.Texture,
): ProceduralCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: palette.skinColor || '#ddb194', roughness: 0.56, metalness: 0.02 });
  const coatMat = new THREE.MeshStandardMaterial({
    color: palette.coatColor,
    normalMap: fabricNormal || null,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.82,
    metalness: 0.03,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    normalMap: fabricNormal || null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.78,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pantsColor,
    normalMap: fabricNormal || null,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.86,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.42, metalness: 0.14 });
  const hairMat = new THREE.MeshStandardMaterial({ color: palette.hairColor, roughness: 0.78, metalness: 0.04 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#f4f4f5', roughness: 0.2, metalness: 0.0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.18, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b89448', roughness: 0.28, metalness: 0.88 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: palette.accentColor,
    emissive: palette.accentColor,
    emissiveIntensity: palette.isPlayer ? 0.95 : 0.0,
    roughness: 0.2,
    metalness: 0.1,
  });

  const materialsToDispose: THREE.Material[] = [
    skinMat,
    coatMat,
    shirtMat,
    pantsMat,
    bootMat,
    hairMat,
    eyeWhiteMat,
    irisMat,
    brassMat,
    glowMat,
  ];
  const geosToDispose: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geosToDispose.push(g);
    return g;
  };

  // Realistic Sculpted Torso (Pelvis + Ribcage + Shirt V-neck + Jacket Lapels + Belt)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.88;
  bodyGroup.add(torsoGroup);

  const pelvis = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.165, 0.16, 0.18, 16)), pantsMat);
  pelvis.position.y = 0.02;
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.205, 0.162, 0.45, 16)), coatMat);
  chest.position.y = 0.34;
  chest.scale.set(1.14, 1, 0.7);
  chest.castShadow = true;
  torsoGroup.add(chest);

  const coatTail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.172, 0.19, 0.2, 16)), coatMat);
  coatTail.position.y = 0.06;
  coatTail.scale.set(1.16, 1, 0.74);
  coatTail.castShadow = true;
  torsoGroup.add(coatTail);

  // Inner shirt front & tailored jacket collar/lapels
  const shirtPanel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.045, 0.24, 10)), shirtMat);
  shirtPanel.position.set(0, 0.44, 0.115);
  shirtPanel.scale.set(1.1, 1, 0.4);
  torsoGroup.add(shirtPanel);

  const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.036, 10, 18)), coatMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.56, -0.01);
  torsoGroup.add(collar);

  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.174, 0.174, 0.045, 16)), bootMat);
  belt.position.y = 0.13;
  belt.scale.set(1.15, 1, 0.74);
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.042, 0.024)), brassMat);
  buckle.position.set(0, 0.13, 0.132);
  torsoGroup.add(buckle);

  // Subtle chrono wristwatch glow target (visible only on protagonist)
  const astrolabeGlow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12)), glowMat);
  astrolabeGlow.visible = Boolean(palette.isPlayer);

  // Realistic Sculpted Human Head (Cranium + Jaw + Natural Eyes/Brows + Nose Bridge + Layered Hair)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.61, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.066, 0.11, 14)), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.124, 20, 16)), skinMat);
  cranium.position.y = 0.168;
  cranium.scale.set(0.88, 1.06, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.092, 14, 10)), skinMat);
  jaw.position.set(0, 0.105, 0.02);
  jaw.scale.set(0.84, 0.85, 0.9);
  headGroup.add(jaw);

  // Natural nose bridge (subtle anatomical bridge, not a spiky cone)
  const nose = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.014, 0.032, 4, 8)), skinMat);
  nose.rotation.x = -0.22;
  nose.position.set(0, 0.155, 0.118);
  headGroup.add(nose);

  // Realistic Eyes + Irises + Eyebrows
  for (const ex of [-0.038, 0.038]) {
    const sclera = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 10, 8)), eyeWhiteMat);
    sclera.position.set(ex, 0.185, 0.105);
    sclera.scale.set(1.05, 0.72, 0.65);
    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 8, 8)), irisMat);
    iris.position.set(ex, 0.185, 0.113);
    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.009, 0.014)), hairMat);
    brow.position.set(ex, 0.21, 0.11);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    headGroup.add(sclera, iris, brow);
  }

  // Ears
  for (const ex of [-0.108, 0.108]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.022, 8, 8)), skinMat);
    ear.position.set(ex, 0.165, -0.005);
    ear.scale.set(0.45, 1.0, 0.75);
    headGroup.add(ear);
  }

  // Natural Layered Hair Volume (crown + back + side temples)
  const hairCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)), hairMat);
  hairCap.position.set(0, 0.182, -0.012);
  hairCap.scale.set(0.92, 1.04, 1.0);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  const hairBack = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.122, 14, 10)), hairMat);
  hairBack.position.set(0, 0.155, -0.035);
  hairBack.scale.set(0.88, 0.95, 0.85);
  headGroup.add(hairCap, hairBack);

  // 2-Bone Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Sculpted Hand)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.5, 0);
    torsoGroup.add(shoulder);

    const shoulderCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 12, 10)), coatMat);
    shoulder.add(shoulderCap);

    const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.052, 0.18, 8, 14)), coatMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.044, 0.17, 8, 14)), coatMat);
    fore.position.y = -0.12;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 10, 10)), skinMat);
    hand.position.y = -0.245;
    hand.scale.set(0.85, 1.15, 0.72);
    elbow.add(hand);

    if (side === 1) {
      const watchBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.028, 14)), bootMat);
      watchBand.position.y = -0.2;
      astrolabeGlow.position.set(0.042, -0.2, 0);
      astrolabeGlow.rotation.z = Math.PI / 2;
      elbow.add(watchBand, astrolabeGlow);
    }

    return { shoulder, elbow };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // 2-Bone Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Leather Shoe)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.86, 0);
    bodyGroup.add(hip);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 8, 14)), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const shin = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.056, 0.24, 8, 14)), pantsMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const bootAnkle = new THREE.Group();
    bootAnkle.position.y = -0.37;
    knee.add(bootAnkle);

    const shoe = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.048, 0.12, 6, 10)), bootMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.052, 0.045);
    shoe.scale.set(1.0, 1.0, 0.75);
    shoe.castShadow = true;
    bootAnkle.add(shoe);

    return { hip, knee, bootAnkle };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Soft radial contact shadow under feet
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  sGrad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(sCanvas);

  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.46, 16));
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  materialsToDispose.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  let phase = 0;
  let blendSpeed = 0;

  const updateAnimation = (
    dt: number,
    state: CharacterAnimState,
    speedNorm: number,
    elapsed: number,
    grounded = true,
  ) => {
    const dampK = 1 - Math.exp(-14 * dt);
    const targetSpeed = state === 'run' ? 1.4 : state === 'walk' ? Math.max(0.5, speedNorm) : 0;
    blendSpeed = THREE.MathUtils.lerp(blendSpeed, targetSpeed, 1 - Math.exp(-10 * dt));

    if (state === 'knockdown') {
      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, -0.72, dampK);
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, -Math.PI * 0.48, dampK);
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -0.4, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, 0.55, dampK);
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -0.25, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, -0.55, dampK);
      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, 0.1, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, -0.1, dampK);
      contactShadow.visible = false;
      return;
    }

    bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0, dampK);
    contactShadow.visible = state !== 'drive';

    if (state === 'drive') {
      // Seated steering posture inside car cabin
      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, -0.38, dampK);
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, -0.12, dampK);
      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, 0, dampK);
      torsoGroup.rotation.z = THREE.MathUtils.lerp(torsoGroup.rotation.z, 0, dampK);
      headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, speedNorm * -0.25, dampK);

      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, -1.35, dampK);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, 1.32, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, -1.35, dampK);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, 1.32, dampK);

      const steerShift = speedNorm * 0.22;
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -1.08 + steerShift, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, -0.18, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -0.45, dampK);

      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -1.08 - steerShift, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, 0.18, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.45, dampK);
    } else if (state === 'punch') {
      const punchPhase = Math.sin(elapsed * 22);
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -1.48 - punchPhase * 0.22, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, 0.14, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.18, dampK);

      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -0.95, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, 0.25, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -1.35, dampK);

      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, 0.45, dampK);
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.18, dampK);
      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, -0.24, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, 0.24, dampK);
    } else if (state === 'hit') {
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, -0.32, dampK);
      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, -0.25, dampK);
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -0.6, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, 0.45, dampK);
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -0.5, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, -0.45, dampK);
    } else if (!grounded || state === 'jump') {
      // Natural airborne pose with knee tuck & balanced arms
      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, -0.45, dampK);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, 0.72, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, 0.22, dampK);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, 0.38, dampK);

      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -0.55, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -0.65, dampK);
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -0.45, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.65, dampK);

      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.1, dampK);
      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, 0, dampK);
    } else if (state === 'interact') {
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -1.05, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.55, dampK);
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -0.25, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -0.4, dampK);

      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, 0, dampK);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, 0.08, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, 0, dampK);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, 0.08, dampK);
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.16, dampK);
    } else if (blendSpeed > 0.06) {
      // Realistic human locomotion gait with knee flexion, elbow bend, hip bob & torso twist
      const isRun = state === 'run' || blendSpeed > 1.05;
      const strideFreq = isRun ? 10.8 : 6.8;
      phase += dt * strideFreq * Math.max(0.55, blendSpeed);

      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const hipAmp = isRun ? 0.78 : 0.46;

      // Left leg: bends knee sharply when swinging forward (s < 0)
      const lHip = s * hipAmp;
      const lKnee = Math.max(0.05, -c * (isRun ? 1.15 : 0.65) + (s < 0 ? 0.35 : 0.05));
      const rHip = -s * hipAmp;
      const rKnee = Math.max(0.05, c * (isRun ? 1.15 : 0.65) + (s > 0 ? 0.35 : 0.05));

      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, lHip, dampK);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, lKnee, dampK);
      leftLeg.bootAnkle.rotation.x = THREE.MathUtils.lerp(leftLeg.bootAnkle.rotation.x, -lKnee * 0.35, dampK);

      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, rHip, dampK);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, rKnee, dampK);
      rightLeg.bootAnkle.rotation.x = THREE.MathUtils.lerp(rightLeg.bootAnkle.rotation.x, -rKnee * 0.35, dampK);

      // Opposite arm swing with natural bent elbow
      const armAmp = isRun ? 0.72 : 0.42;
      const elbowBase = isRun ? -1.15 : -0.35;
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, -s * armAmp, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, 0.07, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, elbowBase - Math.max(0, -s) * 0.35, dampK);

      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, s * armAmp, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, -0.07, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, elbowBase - Math.max(0, s) * 0.35, dampK);

      // Vertical stride bounce (2x frequency) + torso counter-rotation + forward lean
      const bounce = -Math.abs(c) * (isRun ? 0.065 : 0.032) + (isRun ? 0.03 : 0.015);
      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, bounce, dampK);
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, isRun ? 0.2 : 0.07, dampK);
      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, s * (isRun ? 0.14 : 0.08), dampK);
      torsoGroup.rotation.z = THREE.MathUtils.lerp(torsoGroup.rotation.z, -s * 0.03, dampK);
      headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, -s * 0.05, dampK);
    } else {
      // Natural idle breathing, subtle weight shift & head look
      const breath = Math.sin(elapsed * 2.0);
      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, -0.03, dampK);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, 0.06, dampK);
      leftLeg.bootAnkle.rotation.x = THREE.MathUtils.lerp(leftLeg.bootAnkle.rotation.x, 0, dampK);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, 0.04, dampK);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, 0.04, dampK);
      rightLeg.bootAnkle.rotation.x = THREE.MathUtils.lerp(rightLeg.bootAnkle.rotation.x, 0, dampK);

      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, breath * 0.035, dampK);
      leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(leftArm.shoulder.rotation.z, 0.07, dampK);
      leftArm.elbow.rotation.x = THREE.MathUtils.lerp(leftArm.elbow.rotation.x, -0.18, dampK);

      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, -breath * 0.035, dampK);
      rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(rightArm.shoulder.rotation.z, -0.07, dampK);
      rightArm.elbow.rotation.x = THREE.MathUtils.lerp(rightArm.elbow.rotation.x, -0.18, dampK);

      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, breath * 0.012, dampK);
      torsoGroup.rotation.x = THREE.MathUtils.lerp(torsoGroup.rotation.x, 0.02, dampK);
      torsoGroup.rotation.y = THREE.MathUtils.lerp(torsoGroup.rotation.y, Math.sin(elapsed * 0.6) * 0.04, dampK);
      torsoGroup.rotation.z = THREE.MathUtils.lerp(torsoGroup.rotation.z, 0, dampK);
      headGroup.rotation.y = Math.sin(elapsed * 0.75) * 0.14;
    }

    glowMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 3.5) * 0.45;
  };

  const setGhostMode = (enabled: boolean, tintHex?: string) => {
    for (const m of materialsToDispose) {
      if (m === shadowMat) continue;
      if (m instanceof THREE.MeshStandardMaterial) {
        m.transparent = enabled;
        m.opacity = enabled ? 0.42 : 1.0;
        if (enabled && tintHex) {
          m.emissive.set(tintHex);
          m.emissiveIntensity = 0.55;
        } else if (m !== glowMat) {
          m.emissive.set(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    }
  };

  const setHeadVisible = (visible: boolean) => {
    headGroup.visible = visible;
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot: leftArm.shoulder,
    rightArmPivot: rightArm.shoulder,
    leftLegPivot: leftLeg.hip,
    rightLegPivot: rightLeg.hip,
    astrolabeGlow,
    updateAnimation,
    setGhostMode,
    setHeadVisible,
    dispose: () => {
      shadowTex.dispose();
      geosToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
