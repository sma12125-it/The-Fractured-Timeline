import * as THREE from 'three';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface GameMaterialLibrary {
  terrain: THREE.MeshStandardMaterial;
  ocean: THREE.MeshPhysicalMaterial;
  streamWater: THREE.MeshPhysicalMaterial;
  woodPast: THREE.MeshStandardMaterial;
  woodPresent: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  brickPast: THREE.MeshStandardMaterial;
  brickPresent: THREE.MeshStandardMaterial;
  persianTile: THREE.MeshStandardMaterial;
  qajarGateTile: THREE.MeshStandardMaterial;
  kanturBrick: THREE.MeshStandardMaterial;
  curbstone: THREE.MeshStandardMaterial;
  instBrickPast: THREE.MeshStandardMaterial;
  instBrickPresent: THREE.MeshStandardMaterial;
  instTravertineCream: THREE.MeshStandardMaterial;
  instTravertineSilver: THREE.MeshStandardMaterial;
  instCommercialQazvin: THREE.MeshPhysicalMaterial;
  archWallTravCream: THREE.MeshStandardMaterial;
  archWallTravSilver: THREE.MeshStandardMaterial;
  archWallBrickPast: THREE.MeshStandardMaterial;
  archWallBrickPresent: THREE.MeshStandardMaterial;
  archWallCommStone: THREE.MeshStandardMaterial;
  archTrimStone: THREE.MeshStandardMaterial;
  archGlass: THREE.MeshPhysicalMaterial;
  archMetalFrame: THREE.MeshStandardMaterial;
  archRoofBitumen: THREE.MeshStandardMaterial;
  concreteModern: THREE.MeshStandardMaterial;
  asphaltRoad: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  glassModern: THREE.MeshPhysicalMaterial;
  lighthousePast: THREE.MeshStandardMaterial;
  lighthousePresent: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  corrugatedMetal: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  iron: THREE.MeshStandardMaterial;
  steelModern: THREE.MeshStandardMaterial;
  carPaintPast: THREE.MeshPhysicalMaterial;
  carPaintModern: THREE.MeshPhysicalMaterial;
  foliagePast: THREE.MeshStandardMaterial;
  foliagePresent: THREE.MeshStandardMaterial;
  grassPast: THREE.MeshStandardMaterial;
  grassPresent: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  ledGlow: THREE.MeshStandardMaterial;
  windowGlowPast: THREE.MeshStandardMaterial;
  windowDarkPresent: THREE.MeshStandardMaterial;
  fabricAwning: THREE.MeshStandardMaterial;
  storefrontMat: THREE.MeshPhysicalMaterial;
  woodDeck: THREE.MeshStandardMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  alloyRim: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  brakeDisc: THREE.MeshStandardMaterial;
  brakeCaliper: THREE.MeshStandardMaterial;
  autoGlass: THREE.MeshPhysicalMaterial;
  grilleMesh: THREE.MeshStandardMaterial;
  carHeadlightMat: THREE.MeshStandardMaterial;
  carTaillightMat: THREE.MeshStandardMaterial;
  licensePlateMat: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  beaconBeam: THREE.MeshBasicMaterial;
  waypointBeam: THREE.MeshBasicMaterial;
  anchorCrystal: THREE.ShaderMaterial;
  skyDome: THREE.ShaderMaterial;
  updateTime: (time: number, windStrength: number) => void;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): GameMaterialLibrary {
  const shaderRefs: Array<{ uniforms: Record<string, THREE.IUniform> }> = [];

  const terrain = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainGrass,
    normalMap: textures.terrainNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.9,
    metalness: 0.02,
  });

  const ocean = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#134b5f'),
    roughness: 0.09,
    metalness: 0.12,
    clearcoat: isSoftwareGl ? 0 : 0.95,
    clearcoatRoughness: 0.07,
    transparent: true,
    opacity: 0.92,
  });

  ocean.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWind = { value: 1.0 };
    shaderRefs.push(shader);

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uWind;
      varying float vWaveCrest;
      varying vec3 vWorldPos;
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
      float w1 = sin(wp0.x * 0.18 + uTime * 1.35) * cos(wp0.z * 0.14 + uTime * 0.95);
      float w2 = sin(wp0.x * 0.42 - wp0.z * 0.31 + uTime * 2.1) * 0.35;
      float amp = 0.25 * uWind;
      float disp = (w1 + w2) * amp;
      transformed.y += disp;
      vWaveCrest = disp;
      vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      varying float vWaveCrest;
      varying vec3 vWorldPos;
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float shoreBand = smoothstep(14.0, 36.0, vWorldPos.z);
      vec3 deepCol = vec3(0.03, 0.17, 0.25);
      vec3 shallowCol = vec3(0.11, 0.43, 0.48);
      diffuseColor.rgb = mix(shallowCol, deepCol, shoreBand);
      float crestFoam = smoothstep(0.14, 0.28, vWaveCrest);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.91, 0.95), crestFoam * 0.45);
      `,
    );
  };

  const streamWater = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c7684'),
    roughness: 0.1,
    metalness: 0.06,
    transparent: true,
    opacity: 0.8,
  });

  const woodPast = new THREE.MeshStandardMaterial({
    map: textures.woodPast,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.68,
    metalness: 0.04,
  });

  const woodPresent = new THREE.MeshStandardMaterial({
    map: textures.woodPresent,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.92,
    metalness: 0.02,
  });

  const stone = new THREE.MeshStandardMaterial({
    map: textures.stone,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.88,
    metalness: 0.04,
  });

  const brickPast = new THREE.MeshStandardMaterial({
    map: textures.brickPast,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.78,
    metalness: 0.03,
  });

  const brickPresent = new THREE.MeshStandardMaterial({
    map: textures.brickPresent,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.95,
    metalness: 0.02,
  });

  const persianTile = new THREE.MeshStandardMaterial({
    map: textures.persianTile,
    roughness: 0.24,
    metalness: 0.08,
  });

  const qajarGateTile = new THREE.MeshStandardMaterial({
    map: textures.qajarGateTile,
    roughness: 0.22,
    metalness: 0.1,
  });

  const kanturBrick = new THREE.MeshStandardMaterial({
    map: textures.kanturRedBrick,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.78,
    metalness: 0.03,
  });

  const curbstone = new THREE.MeshStandardMaterial({
    map: textures.curbstonePainted,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.82,
    metalness: 0.05,
  });

  const applyInstancedBoxWorldUV = (
    mat: THREE.MeshStandardMaterial,
    tileMetersW: number,
    tileMetersH: number,
    roofHex: string,
    groundBandHex: string,
    hasShopfrontBand: boolean,
  ) => {
    const roofCol = new THREE.Color(roofHex);
    const groundCol = new THREE.Color(groundBandHex);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTileW = { value: tileMetersW };
      shader.uniforms.uTileH = { value: tileMetersH };
      shader.uniforms.uRoofCol = { value: roofCol };
      shader.uniforms.uGroundCol = { value: groundCol };
      shader.uniforms.uShopBand = { value: hasShopfrontBand ? 1.0 : 0.0 };

      shader.vertexShader =
        `
        uniform float uTileW;
        uniform float uTileH;
        varying float vFacadeY;
        varying float vRoofMask;
        varying float vFacadeU;
      ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        vFacadeY = 3.0;
        vRoofMask = 0.0;
        vFacadeU = 0.0;
        #ifdef USE_INSTANCING
          vec3 _instScale = vec3(
            length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])),
            length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2])),
            length(vec3(instanceMatrix[2][0], instanceMatrix[2][1], instanceMatrix[2][2]))
          );
          vec3 _boxM = position * _instScale;
          float _yGround = _boxM.y + _instScale.y * 0.5;
          vec3 _absN = abs(normal);
          vec2 _mUv;
          if (_absN.y > 0.5) {
            _mUv = vec2(_boxM.x * 0.16, _boxM.z * 0.16);
          } else if (_absN.x > 0.5) {
            _mUv = vec2((_boxM.z + _instScale.z * 0.5) / uTileW, _yGround / uTileH);
          } else {
            _mUv = vec2((_boxM.x + _instScale.x * 0.5) / uTileW, _yGround / uTileH);
          }
          #ifdef USE_MAP
            vMapUv = _mUv;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv = _mUv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = _mUv;
          #endif
          vFacadeY = _yGround;
          vRoofMask = step(0.5, _absN.y);
          vFacadeU = _mUv.x;
        #endif
        `,
      );

      shader.fragmentShader =
        `
        uniform vec3 uRoofCol;
        uniform vec3 uGroundCol;
        uniform float uShopBand;
        varying float vFacadeY;
        varying float vRoofMask;
        varying float vFacadeU;
      ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        // Clean bitumen / mosaic roof slab instead of stretched wall windows on roofs
        if (vRoofMask > 0.5) {
          float roofGrain = 0.92 + 0.08 * sin(vMapUv.x * 18.0) * cos(vMapUv.y * 18.0);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.35, uRoofCol * roofGrain, 0.88);
        } else {
          // Ground-floor Iranian stone plinth & commercial shopfront / shutter band (0..2.75m)
          if (uShopBand > 0.5 && vFacadeY < 2.75) {
            float pierMask = step(0.84, fract(vFacadeU * 2.0));
            float shutterStripe = 0.92 + 0.08 * sin(vFacadeY * 26.0);
            vec3 bayCol = mix(uGroundCol * shutterStripe, uGroundCol * 1.38, pierMask);
            float lintel = smoothstep(2.45, 2.75, vFacadeY);
            diffuseColor.rgb = mix(bayCol, diffuseColor.rgb * 0.85, lintel);
          } else if (vFacadeY < 0.72) {
            // Solid stone base plinth (ازاره سنگی)
            diffuseColor.rgb = mix(uGroundCol, diffuseColor.rgb, smoothstep(0.45, 0.72, vFacadeY));
          }
          // Subtle sidewalk ambient occlusion grounding
          float groundAo = mix(0.66, 1.0, smoothstep(0.0, 1.45, vFacadeY));
          diffuseColor.rgb *= groundAo;
        }
        `,
      );
    };
  };

  const instBrickPast = new THREE.MeshStandardMaterial({
    map: textures.qazvinBrickFacade,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.84,
    metalness: 0.03,
  });
  applyInstancedBoxWorldUV(instBrickPast, 6.4, 11.2, '#695c4e', '#4c433a', true);

  const instBrickPresent = new THREE.MeshStandardMaterial({
    map: textures.qazvinBrickFacade,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.9,
    metalness: 0.03,
  });
  applyInstancedBoxWorldUV(instBrickPresent, 6.4, 11.2, '#545659', '#3f3d3b', true);

  const instTravertineCream = new THREE.MeshStandardMaterial({
    map: textures.travertineCream,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.56,
    metalness: 0.06,
  });
  applyInstancedBoxWorldUV(instTravertineCream, 6.8, 11.2, '#53575d', '#3a3f46', true);

  const instTravertineSilver = new THREE.MeshStandardMaterial({
    map: textures.travertineSilver,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.48,
    metalness: 0.1,
  });
  applyInstancedBoxWorldUV(instTravertineSilver, 6.8, 11.2, '#494e54', '#2c323a', true);

  const instCommercialQazvin = new THREE.MeshPhysicalMaterial({
    map: textures.qazvinCommercialFacade,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: isSoftwareGl ? 0 : 0.65,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });
  applyInstancedBoxWorldUV(instCommercialQazvin, 7.6, 11.2, '#3d434c', '#1e252e', true);

  // Clean world-meter UV shader for multi-part 3D architectural InstancedMeshes (scales horizontally by instanceMatrix, preserves exact vertical meters)
  const applyModularWorldUV = (mat: THREE.MeshStandardMaterial, tileMeters = 3.2) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uModTile = { value: tileMeters };
      shader.vertexShader =
        `
        uniform float uModTile;
      ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        #ifdef USE_INSTANCING
          float _sx = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          float _sy = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
          float _sz = length(vec3(instanceMatrix[2][0], instanceMatrix[2][1], instanceMatrix[2][2]));
          vec3 _an = abs(normal);
          vec2 _mUv;
          if (_an.y > 0.5) {
            _mUv = vec2(position.x * _sx, position.z * _sz) / uModTile;
          } else if (_an.x > 0.5) {
            _mUv = vec2(position.z * _sz, position.y * _sy) / uModTile;
          } else {
            _mUv = vec2(position.x * _sx, position.y * _sy) / uModTile;
          }
          #ifdef USE_MAP
            vMapUv = _mUv;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv = _mUv;
          #endif
        #endif
        `,
      );
    };
  };

  const archWallTravCream = new THREE.MeshStandardMaterial({
    map: textures.travertineCreamPure,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.54,
    metalness: 0.05,
    vertexColors: true,
  });
  applyModularWorldUV(archWallTravCream, 3.6);

  const archWallTravSilver = new THREE.MeshStandardMaterial({
    map: textures.travertineSilverPure,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughness: 0.48,
    metalness: 0.08,
    vertexColors: true,
  });
  applyModularWorldUV(archWallTravSilver, 3.6);

  const archWallBrickPast = new THREE.MeshStandardMaterial({
    map: textures.kilnBrickPure,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82,
    metalness: 0.03,
    vertexColors: true,
  });
  applyModularWorldUV(archWallBrickPast, 3.0);

  const archWallBrickPresent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfc6b8'),
    map: textures.kilnBrickPure,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.90,
    metalness: 0.03,
    vertexColors: true,
  });
  applyModularWorldUV(archWallBrickPresent, 3.0);

  const archWallCommStone = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#47515c'),
    map: textures.travertineSilverPure,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.42,
    metalness: 0.18,
    vertexColors: true,
  });
  applyModularWorldUV(archWallCommStone, 3.6);

  const archTrimStone = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ded8cc'),
    map: textures.travertineCreamPure,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.52,
    metalness: 0.06,
    vertexColors: true,
  });
  applyModularWorldUV(archTrimStone, 3.4);

  const archGlass = new THREE.MeshPhysicalMaterial({
    map: textures.archGlassDepth,
    roughness: 0.05,
    metalness: 0.86,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.95,
    vertexColors: true,
  });

  const archMetalFrame = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#283038'),
    roughness: 0.36,
    metalness: 0.82,
    vertexColors: true,
  });

  const archRoofBitumen = new THREE.MeshStandardMaterial({
    map: textures.bitumenRoof,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.04,
    vertexColors: true,
  });
  applyModularWorldUV(archRoofBitumen, 4.0);

  const concreteModern = new THREE.MeshStandardMaterial({
    map: textures.concreteModern,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.86,
    metalness: 0.06,
  });

  const asphaltRoad = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.85,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidewalk = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
    metalness: 0.04,
  });

  const glassModern = new THREE.MeshPhysicalMaterial({
    map: textures.glassFacadeModern,
    roughness: 0.08,
    metalness: 0.84,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.75,
  });

  const lighthousePast = new THREE.MeshStandardMaterial({
    map: textures.lighthousePast,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.58,
    metalness: 0.04,
  });

  const lighthousePresent = new THREE.MeshStandardMaterial({
    map: textures.lighthousePresent,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.92,
    metalness: 0.03,
  });

  const roofSlate = new THREE.MeshStandardMaterial({
    map: textures.roofSlate,
    roughness: 0.72,
    metalness: 0.08,
  });

  const roofTerracotta = new THREE.MeshStandardMaterial({
    map: textures.roofSlate,
    color: new THREE.Color('#a44e39'),
    roughness: 0.76,
    metalness: 0.04,
  });

  const corrugatedMetal = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    roughness: 0.45,
    metalness: 0.68,
  });

  const cobble = new THREE.MeshStandardMaterial({
    map: textures.cobble,
    normalMap: textures.cobbleNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const brass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d4a550'),
    metalness: 0.92,
    roughness: 0.2,
    anisotropy: isSoftwareGl ? 0 : 0.75,
    clearcoat: isSoftwareGl ? 0 : 0.45,
  });

  const iron = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#39404a'),
    metalness: 0.82,
    roughness: 0.44,
  });

  const steelModern = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7f8c99'),
    metalness: 0.86,
    roughness: 0.28,
  });

  const carPaintPast = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8c3329'),
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: isSoftwareGl ? 0 : 0.85,
  });

  const carPaintModern = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#274763'),
    metalness: 0.72,
    roughness: 0.16,
    clearcoat: isSoftwareGl ? 0 : 1.0,
  });

  const addWindSway = (mat: THREE.MeshStandardMaterial, amplitude: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.uniforms.uWind = { value: 1.0 };
      shaderRefs.push(shader);

      shader.vertexShader =
        `
        uniform float uTime;
        uniform float uWind;
      ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float hMask = max(0.0, position.y);
        float sway = sin(uTime * 1.9 + position.x * 1.4 + position.z * 1.1) * ${amplitude.toFixed(3)} * uWind * hMask;
        transformed.x += sway;
        transformed.z += sway * 0.5;
        `,
      );
    };
  };

  const foliagePast = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a6c98e'),
    map: textures.chenarLeafAtlas,
    normalMap: textures.chenarLeafNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.02,
    vertexColors: true,
  });
  addWindSway(foliagePast, 0.045);

  const foliagePresent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#95ba7e'),
    map: textures.chenarLeafAtlas,
    normalMap: textures.chenarLeafNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.02,
    vertexColors: true,
  });
  addWindSway(foliagePresent, 0.06);

  const grassPast = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b6d496'),
    map: textures.grassBladeAtlas,
    alphaTest: 0.42,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  addWindSway(grassPast, 0.14);

  const grassPresent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a8bf84'),
    map: textures.grassBladeAtlas,
    alphaTest: 0.42,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  addWindSway(grassPresent, 0.18);

  const bark = new THREE.MeshStandardMaterial({
    map: textures.chenarBark,
    normalMap: textures.chenarBarkNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.92,
    metalness: 0.01,
  });

  const rock = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5d6268'),
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
    metalness: 0.04,
  });

  const lanternGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe4a6'),
    emissive: new THREE.Color('#ffb94d'),
    emissiveIntensity: 2.3,
    roughness: 0.22,
    metalness: 0.1,
  });

  const ledGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2f6ff'),
    emissive: new THREE.Color('#7dd3fc'),
    emissiveIntensity: 2.2,
    roughness: 0.18,
    metalness: 0.1,
  });

  const windowGlowPast = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe1a0'),
    emissive: new THREE.Color('#ffaa3b'),
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.1,
  });

  const windowDarkPresent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a2026'),
    roughness: 0.28,
    metalness: 0.35,
  });

  const fabricAwning = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9c3b2f'),
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const storefrontMat = new THREE.MeshPhysicalMaterial({
    map: textures.storefront,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: isSoftwareGl ? 0 : 0.9,
    clearcoatRoughness: 0.06,
    emissive: new THREE.Color('#f7c873'),
    emissiveMap: textures.storefront,
    emissiveIntensity: 0.28,
    envMapIntensity: 1.4,
  });

  const woodDeck = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b6895b'),
    map: textures.woodPast,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.62,
    metalness: 0.03,
  });

  const tireRubber = new THREE.MeshStandardMaterial({
    map: textures.tireTread,
    normalMap: textures.tireNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.86,
    metalness: 0.04,
  });

  const alloyRim = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d2d8e0'),
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: isSoftwareGl ? 0 : 0.65,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.55,
  });

  const chrome = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef2f6'),
    metalness: 0.98,
    roughness: 0.06,
    clearcoat: isSoftwareGl ? 0 : 0.4,
    envMapIntensity: 1.85,
  });

  const brakeDisc = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9ca3af'),
    metalness: 0.86,
    roughness: 0.34,
  });

  const brakeCaliper = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b91c1c'),
    metalness: 0.45,
    roughness: 0.32,
  });

  const autoGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0f2030'),
    metalness: 0.18,
    roughness: 0.05,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.1,
  });

  const grilleMesh = new THREE.MeshStandardMaterial({
    map: textures.carGrille,
    normalMap: textures.carGrilleNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.55,
    metalness: 0.72,
  });

  const carHeadlightMat = new THREE.MeshStandardMaterial({
    map: textures.headlightLens,
    emissive: new THREE.Color('#e0f4ff'),
    emissiveMap: textures.headlightLens,
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.25,
  });

  const carTaillightMat = new THREE.MeshStandardMaterial({
    map: textures.taillightLens,
    emissive: new THREE.Color('#ff2b2b'),
    emissiveMap: textures.taillightLens,
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.2,
  });

  const licensePlateMat = new THREE.MeshStandardMaterial({
    map: textures.licensePlate,
    roughness: 0.45,
    metalness: 0.15,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const hazardStripe = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d97706'),
    roughness: 0.65,
    metalness: 0.2,
  });

  const beaconBeam = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe8a8'),
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const waypointBeam = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#22d3ee'),
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const anchorCrystal = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#f59e0b') },
      uEraMix: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 2.4 + position.x * 4.0) * 0.04;
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uEraMix;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 2.2);
        float band = 0.5 + 0.5 * sin(vWorldPos.y * 8.0 - uTime * 3.5);
        vec3 base = mix(uColorA, uColorB, uEraMix);
        vec3 col = mix(base * 0.45, vec3(0.9, 0.98, 1.0), fresnel * 0.75 + band * 0.2);
        gl_FragColor = vec4(col, 0.88);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const skyDome = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color('#244a72') },
      uHorizonColor: { value: new THREE.Color('#8eaec2') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.6).normalize() },
      uSunColor: { value: new THREE.Color('#fff2cc') },
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uSunsetFactor: { value: 0 },
      uStormFactor: { value: 0 },
      uSnowFactor: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uNightFactor;
      uniform float uSunsetFactor;
      uniform float uStormFactor;
      uniform float uSnowFactor;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));

        // Qazvin Alborz plateau warm amber-rose dusk & sunrise horizon band
        float horizonBand = pow(1.0 - h, 3.4) * uSunsetFactor * (1.0 - uStormFactor * 0.7);
        vec3 plateauRose = vec3(0.92, 0.56, 0.44);
        vec3 plateauAmber = vec3(1.0, 0.78, 0.42);
        float sunDot = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        sky += mix(plateauRose, plateauAmber, pow(sunDot, 2.0)) * horizonBand * 0.58;

        float sunVis = (1.0 - uStormFactor * 0.85) * (1.0 - uSnowFactor * 0.75);
        sky += uSunColor * pow(sunDot, 14.0) * 0.45 * sunVis;
        sky += uSunColor * smoothstep(0.996, 0.9992, sunDot) * 1.55 * sunVis;

        if (vDir.y > 0.02) {
          float speed = 0.012 + uStormFactor * 0.032;
          vec2 uv = vDir.xz / (vDir.y + 0.18) * 1.45 + vec2(uTime * speed, uTime * speed * 0.42);
          float c = noise(uv) * 0.6 + noise(uv * 2.3) * 0.3 + noise(uv * 5.1) * 0.1;
          float thresh = mix(0.52, 0.24, max(uStormFactor, uSnowFactor * 0.85));
          float cloudMask = smoothstep(thresh, thresh + 0.26, c) * smoothstep(0.02, 0.22, vDir.y);
          vec3 cloudDay = mix(vec3(0.92, 0.94, 0.97), vec3(1.0, 0.66, 0.54), uSunsetFactor * 0.65);
          vec3 cloudStorm = vec3(0.16, 0.19, 0.25);
          vec3 cloudSnow = vec3(0.78, 0.83, 0.89);
          vec3 cloudCol = mix(cloudDay, vec3(0.16, 0.20, 0.29), uNightFactor);
          cloudCol = mix(cloudCol, cloudStorm, uStormFactor * 0.88);
          cloudCol = mix(cloudCol, cloudSnow, uSnowFactor * 0.75 * (1.0 - uNightFactor * 0.65));
          sky = mix(sky, cloudCol, cloudMask * mix(0.55, 0.92, max(uStormFactor, uSnowFactor)));
        }

        if (uNightFactor > 0.15 && vDir.y > 0.1 && uStormFactor < 0.4 && uSnowFactor < 0.4) {
          vec2 starUv = floor(vDir.xz / (vDir.y + 0.1) * 145.0);
          float s = hash(starUv);
          if (s > 0.9935) {
            sky += vec3(0.85, 0.92, 1.0) * uNightFactor * 0.95;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const allMaterials: THREE.Material[] = [
    terrain,
    ocean,
    streamWater,
    woodPast,
    woodPresent,
    stone,
    brickPast,
    brickPresent,
    persianTile,
    qajarGateTile,
    kanturBrick,
    curbstone,
    instBrickPast,
    instBrickPresent,
    instTravertineCream,
    instTravertineSilver,
    instCommercialQazvin,
    archWallTravCream,
    archWallTravSilver,
    archWallBrickPast,
    archWallBrickPresent,
    archWallCommStone,
    archTrimStone,
    archGlass,
    archMetalFrame,
    archRoofBitumen,
    concreteModern,
    asphaltRoad,
    sidewalk,
    glassModern,
    lighthousePast,
    lighthousePresent,
    roofSlate,
    roofTerracotta,
    corrugatedMetal,
    cobble,
    brass,
    iron,
    steelModern,
    carPaintPast,
    carPaintModern,
    foliagePast,
    foliagePresent,
    grassPast,
    grassPresent,
    bark,
    rock,
    lanternGlow,
    ledGlow,
    windowGlowPast,
    windowDarkPresent,
    fabricAwning,
    storefrontMat,
    woodDeck,
    tireRubber,
    alloyRim,
    chrome,
    brakeDisc,
    brakeCaliper,
    autoGlass,
    grilleMesh,
    carHeadlightMat,
    carTaillightMat,
    licensePlateMat,
    contactShadowMat,
    hazardStripe,
    beaconBeam,
    waypointBeam,
    anchorCrystal,
    skyDome,
  ];

  return {
    terrain,
    ocean,
    streamWater,
    woodPast,
    woodPresent,
    stone,
    brickPast,
    brickPresent,
    persianTile,
    qajarGateTile,
    kanturBrick,
    curbstone,
    instBrickPast,
    instBrickPresent,
    instTravertineCream,
    instTravertineSilver,
    instCommercialQazvin,
    archWallTravCream,
    archWallTravSilver,
    archWallBrickPast,
    archWallBrickPresent,
    archWallCommStone,
    archTrimStone,
    archGlass,
    archMetalFrame,
    archRoofBitumen,
    concreteModern,
    asphaltRoad,
    sidewalk,
    glassModern,
    lighthousePast,
    lighthousePresent,
    roofSlate,
    roofTerracotta,
    corrugatedMetal,
    cobble,
    brass,
    iron,
    steelModern,
    carPaintPast,
    carPaintModern,
    foliagePast,
    foliagePresent,
    grassPast,
    grassPresent,
    bark,
    rock,
    lanternGlow,
    ledGlow,
    windowGlowPast,
    windowDarkPresent,
    fabricAwning,
    storefrontMat,
    woodDeck,
    tireRubber,
    alloyRim,
    chrome,
    brakeDisc,
    brakeCaliper,
    autoGlass,
    grilleMesh,
    carHeadlightMat,
    carTaillightMat,
    licensePlateMat,
    contactShadowMat,
    hazardStripe,
    beaconBeam,
    waypointBeam,
    anchorCrystal,
    skyDome,
    updateTime: (time: number, windStrength: number) => {
      anchorCrystal.uniforms.uTime.value = time;
      skyDome.uniforms.uTime.value = time;
      for (const s of shaderRefs) {
        if (s.uniforms.uTime) s.uniforms.uTime.value = time;
        if (s.uniforms.uWind) s.uniforms.uWind.value = windStrength;
      }
    },
    dispose: () => {
      for (const m of allMaterials) m.dispose();
    },
  };
}
