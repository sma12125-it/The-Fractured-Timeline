import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createProceduralTextureSet } from './proceduralTextures';
import { createMaterialLibrary } from './materials';
import { SpatialCollisionWorld, type DynamicVehicleCollider } from './physics';
import { buildVesperCoveWorld, type VehicleRuntime } from './worldBuilder';
import { BUILDING_INTERIOR_DEFS } from './interiorBuilder';
import { createProceduralCharacter, type CharacterAnimState, type ProceduralCharacterRig } from './character';
import { spawnNpcInstances, updateNpcInstances } from './npcSystem';
import { CrowdSystem } from './crowdSystem';
import { ProceduralAudioSynth } from './audioSynth';
import { TrafficDensitySimulator } from './trafficSimulation';
import {
  CLUES_CATALOG,
  ITEMS_CATALOG,
  TIME_ANCHORS,
  computeObjectiveGuide,
} from './butterflyEngine';
import { LANDMARKS, getTerrainHeight, isOnWalkingPath } from './terrain';
import { findQazvinRoute, updateLiveNavigationProgress } from './navigation';
import type {
  ActiveNavigationRoute,
  BuildingInteriorId,
  DecisionRecord,
  Era,
  GameSettings,
  HudState,
  RemotePlayerState,
  ScreenMode,
  TimelineFlags,
  VehicleCameraMode,
  WeatherState,
  WorldSnapshot,
} from '../types/game';
import type { WorldMutationPayload } from '../network/multiplayer';

const WEATHER_CYCLE: WeatherState[] = ['clear', 'mist', 'rain', 'storm', 'snow'];

export interface GameEngineCallbacks {
  onHudUpdate: (hud: HudState) => void;
  onStateChange: (snapshot: WorldSnapshot) => void;
  onOpenDialogue: (npcId: string) => void;
  onOpenRegulatorPuzzle: () => void;
  onOpenLighthouseChoice: () => void;
  onOpenDevice: () => void;
  onToggleJournal: () => void;
  onToggleMap?: () => void;
  onTogglePause: () => void;
  onWorldMutationEmit: (mutation: WorldMutationPayload) => void;
  onEraSwitchEmit: (era: Era) => void;
  onMoveEmit: (x: number, y: number, z: number, yaw: number, anim: RemotePlayerState['anim'], era: Era) => void;
  onTickNetwork?: (dt: number, era: Era, flags: TimelineFlags) => void;
}

function detectSoftwareWebGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class FracturedTimelineEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envMapPast: THREE.Texture;
  private envMapPresent: THREE.Texture;

  private textures: ReturnType<typeof createProceduralTextureSet>;
  private materials: ReturnType<typeof createMaterialLibrary>;
  private physics = new SpatialCollisionWorld();
  private world: ReturnType<typeof buildVesperCoveWorld>;
  private playerRig: ProceduralCharacterRig;
  private npcs: ReturnType<typeof spawnNpcInstances>;
  private crowd: CrowdSystem;
  public readonly audio = new ProceduralAudioSynth();

  private remoteRigs = new Map<string, ProceduralCharacterRig>();
  private remoteStates: RemotePlayerState[] = [];

  private snapshot: WorldSnapshot;
  private settings: GameSettings;
  private screenMode: ScreenMode = 'title';
  private paused = false;
  private modalOpen = false;

  // Player kinematics & GTA combat/wanted state
  private playerPos = new THREE.Vector3();
  private playerVelX = 0;
  private playerVelY = 0;
  private playerVelZ = 0;
  private playerYaw = Math.PI;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private stepAccum = 0;
  private interactAnimTimer = 0;
  private punchAnimTimer = 0;
  private hitAnimTimer = 0;
  private punchCooldown = 0;
  private playerHp = 100;
  private wantedLevel = 0;
  private wantedDecayTimer = 0;

  // Camera orbit & vehicle view modes
  private camYaw = 0.25;
  private camPitch = 0.30;
  private camDist = 7.4;
  private camManualOverrideTimer = 0;
  private vehicleCameraMode: VehicleCameraMode = 'chase';
  private camCurrentPos = new THREE.Vector3(0, 12, 24);
  private camCurrentLook = new THREE.Vector3(0, 4, 0);
  private pointerLocked = false;
  private lastMouseClient: { x: number; y: number } | null = null;
  private shakeStrength = 0;

  // Vehicle Headlights
  private headlightsOn = true;
  private headlightL: THREE.SpotLight;
  private headlightR: THREE.SpotLight;

  // Dynamic Weather & Storm Lightning
  private weatherTimer = 48;
  private weatherIndex = 0;
  private lightningFlash = 0;
  private lightningCooldown = 9;

  // Input state
  private keys: Record<string, boolean> = {};
  private touchMove = { x: 0, y: 0 };
  private touchRun = false;
  private touchDrive = { throttle: 0, steer: 0 };
  private cameraTouchId: number | null = null;
  private cameraTouchLast: { x: number; y: number } | null = null;
  private pinchStartDist: number | null = null;

  // Interiors & Drivable Vehicle runtime state
  private currentInteriorId: BuildingInteriorId | null = null;
  private outdoorReturnPos = { x: 4, y: 2, z: 24, yaw: Math.PI };
  private activeVehicle: VehicleRuntime | null = null;
  private prevGroundY = 0;

  // Time warp transition state
  private warpState: { active: boolean; progress: number; targetEra: Era } = {
    active: false,
    progress: 0,
    targetEra: 'present',
  };

  // GPS Navigation state
  private activeNavRoute: ActiveNavigationRoute | null = null;
  private navUpdateTimer = 0;

  // Toasts
  private toasts: HudState['toastQueue'] = [];

  // Loop management
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudTimer = 0;
  private fpsSamples: number[] = [];
  private disposed = false;

  // Reusable math temporaries (zero GC in tick)
  private readonly _vecA = new THREE.Vector3();
  private readonly _vecB = new THREE.Vector3();
  private readonly _vecC = new THREE.Vector3();
  private readonly _quatA = new THREE.Quaternion();
  private readonly _eulerA = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _spatialPlayerPos = new THREE.Vector3();
  private readonly spatialVehiclesBuf: Array<{ x: number; y: number; z: number; speed: number; era: Era; isAmbient?: boolean }> = [];
  private readonly spatialCrowdBuf: Array<{ x: number; y: number; z: number }> = [];
  private readonly trafficSim = new TrafficDensitySimulator();
  private readonly dynamicVehicleColliderBuf: DynamicVehicleCollider[] = [];

  constructor(
    container: HTMLElement,
    initialSnapshot: WorldSnapshot,
    initialSettings: GameSettings,
    callbacks: GameEngineCallbacks,
  ) {
    this.container = container;
    this.snapshot = initialSnapshot;
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialSettings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#b8c9d4', 0.0012);

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, initW / initH, 0.15, 2400);

    // Procedural Outdoor Qazvin Plateau Sky IBL (authentic sunlit sky, cumulus haze, Alborz mountain band & warm ground bounce)
    const buildOutdoorSkyEnv = (pmrem: THREE.PMREMGenerator, isPast: boolean) => {
      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(20, 32, 20);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uZenith: { value: new THREE.Color(isPast ? '#1f538c' : '#2a629c') },
          uMidSky: { value: new THREE.Color(isPast ? '#6c9dc7' : '#73a2c9') },
          uHorizon: { value: new THREE.Color(isPast ? '#ecd3b0' : '#c6d6e2') },
          uMountain: { value: new THREE.Color(isPast ? '#665b52' : '#58626b') },
          uGround: { value: new THREE.Color(isPast ? '#625846' : '#4a4c49') },
          uSunDir: { value: new THREE.Vector3(0.5, 0.45, -0.5).normalize() },
          uSunCol: { value: new THREE.Color(isPast ? '#fff0c4' : '#fff7e8') },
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
          uniform vec3 uZenith;
          uniform vec3 uMidSky;
          uniform vec3 uHorizon;
          uniform vec3 uMountain;
          uniform vec3 uGround;
          uniform vec3 uSunDir;
          uniform vec3 uSunCol;
          void main() {
            float y = vDir.y;
            vec3 col;
            if (y >= 0.0) {
              vec3 low = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, y));
              col = mix(low, uZenith, pow(smoothstep(0.18, 1.0, y), 0.72));
              float ridge = 0.055 + 0.035 * sin(vDir.x * 6.0 + vDir.z * 4.0);
              float mMask = 1.0 - smoothstep(ridge - 0.015, ridge + 0.015, y);
              col = mix(col, uMountain, mMask * 0.55);
            } else {
              col = mix(uHorizon * 0.65, uGround, pow(clamp(-y, 0.0, 1.0), 0.45));
            }
            float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
            col += uSunCol * pow(sunDot, 22.0) * 0.75;
            col += uSunCol * smoothstep(0.992, 0.9985, sunDot) * 2.8;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const dome = new THREE.Mesh(skyGeo, skyMat);
      envScene.add(dome);
      const rt = pmrem.fromScene(envScene, 0.018);
      skyGeo.dispose();
      skyMat.dispose();
      return rt.texture;
    };

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapPast = buildOutdoorSkyEnv(pmrem, true);
    this.envMapPresent = buildOutdoorSkyEnv(pmrem, false);
    this.scene.environment = initialSnapshot.era === 'past' ? this.envMapPast : this.envMapPresent;
    pmrem.dispose();

    // Build procedural textures, materials, terrain, buildings, forest, NPCs, player
    this.textures = createProceduralTextureSet(this.renderer);
    this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl);
    this.world = buildVesperCoveWorld(
      this.scene,
      this.materials,
      this.physics,
      initialSettings.quality,
      this.textures.smokeParticle,
      this.textures.fabricNormal,
    );

    this.playerRig = createProceduralCharacter(
      {
        coatColor: '#1f4e5f',
        pantsColor: '#262b33',
        hairColor: '#36261d',
        accentColor: '#22d3ee',
        isPlayer: true,
      },
      this.textures.fabricNormal,
    );
    this.scene.add(this.playerRig.root);

    this.headlightL = new THREE.SpotLight('#fff6dc', 0, 42, 0.52, 0.45, 1.4);
    this.headlightR = new THREE.SpotLight('#fff6dc', 0, 42, 0.52, 0.45, 1.4);
    this.scene.add(this.headlightL, this.headlightL.target, this.headlightR, this.headlightR.target);

    this.npcs = spawnNpcInstances(this.scene, this.snapshot.flags);
    this.crowd = new CrowdSystem(this.scene, this.physics, this.snapshot.flags);

    this.loadSnapshot(initialSnapshot);
    this.audio.applySettings(initialSettings.audio);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.28, 0.40, 0.90);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private applyPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      const qCap = this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.5 : 2.0;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, qCap) * this.settings.resolutionScale);
    }
  }

  private get isFa(): boolean {
    return this.settings.language === 'fa';
  }

  private tMsg(en: string, fa: string): string {
    return this.isFa ? fa : en;
  }

  public setScreenMode(mode: ScreenMode) {
    this.screenMode = mode;
    this.lastMouseClient = null;
    if (mode === 'title') {
      this.exitPointerLock();
    }
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    this.lastMouseClient = null;
    if (paused) this.exitPointerLock();
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    this.lastMouseClient = null;
    if (open) this.exitPointerLock();
  }

  public updateSettings(next: GameSettings) {
    this.settings = next;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && next.quality !== 'low';
    this.world.sunLight.castShadow = !this.isSoftwareGl && next.quality !== 'low';
    this.audio.applySettings(next.audio);
  }

  public loadSnapshot(snap: WorldSnapshot) {
    this.currentInteriorId = null;
    this.physics.setActiveInterior(null);
    this.activeVehicle = null;
    this.playerRig.root.visible = true;
    this.playerRig.setHeadVisible(true);
    this.playerRig.root.rotation.set(0, snap.playerPos.yaw, 0);
    this.playerHp = 100;
    this.wantedLevel = 0;
    this.audio.updateVehicleAudio(false, 0);
    this.audio.updateSiren(false, 0);

    this.snapshot = {
      ...snap,
      flags: { ...snap.flags },
      inventory: [...snap.inventory],
      clues: [...snap.clues],
      decisions: [...snap.decisions],
      unlockedLocations: [...snap.unlockedLocations],
      npcMemories: { ...snap.npcMemories },
    };

    const groundY = this.physics.getWalkableHeight(
      this.snapshot.playerPos.x,
      this.snapshot.playerPos.z,
      this.snapshot.era,
      this.snapshot.flags,
    );
    this.playerPos.set(
      this.snapshot.playerPos.x,
      Math.max(groundY, this.snapshot.playerPos.y),
      this.snapshot.playerPos.z,
    );
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerYaw = this.snapshot.playerPos.yaw;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;

    const loadedWeather: WeatherState = WEATHER_CYCLE.includes(this.snapshot.weather)
      ? this.snapshot.weather
      : this.snapshot.era === 'past'
        ? 'clear'
        : this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED
          ? 'mist'
          : 'rain';
    this.snapshot.weather = loadedWeather;
    this.weatherIndex = Math.max(0, WEATHER_CYCLE.indexOf(loadedWeather));

    this.scene.environment = this.snapshot.era === 'past' ? this.envMapPast : this.envMapPresent;
    this.world.applyWorldState(
      this.snapshot.era,
      this.snapshot.flags,
      this.snapshot.inventory,
      this.snapshot.clues,
    );
    this.world.rainPoints.visible = loadedWeather === 'rain' || loadedWeather === 'storm';
    this.world.snowPoints.visible = loadedWeather === 'snow';
  }

  public getSnapshot(): WorldSnapshot {
    const pos = this.currentInteriorId ? this.outdoorReturnPos : {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      yaw: this.playerYaw,
    };
    return {
      ...this.snapshot,
      playerPos: {
        x: Number(pos.x.toFixed(2)),
        y: Number(pos.y.toFixed(2)),
        z: Number(pos.z.toFixed(2)),
        yaw: Number(pos.yaw.toFixed(3)),
      },
    };
  }

  public pushToast(title: string, detail: string, tone: 'cyan' | 'amber' | 'emerald' = 'cyan') {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.toasts = [...this.toasts.slice(-3), { id, title, detail, tone }];
    setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
    }, 5200);
  }

  public setTouchInput(moveX: number, moveY: number, running: boolean) {
    this.touchMove.x = moveX;
    this.touchMove.y = moveY;
    this.touchRun = running;
  }

  public setDrivingTouchInput(throttle: number, steer: number) {
    this.touchDrive.throttle = throttle;
    this.touchDrive.steer = steer;
  }

  public triggerJump() {
    this.jumpBufferTimer = 0.14;
  }

  public triggerInteract() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen || this.warpState.active) return;
    this.handleInteractAction();
  }

  public triggerHorn() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    this.audio.initOnUserGesture();
    if (!this.activeVehicle) return;
    this.audio.playCarHorn(this.snapshot.era === 'present');
    this.crowd.scatterOnHorn(this.activeVehicle.pos.x, this.activeVehicle.pos.z, this.snapshot.era);
  }

  public triggerHeadlights() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    this.audio.initOnUserGesture();
    if (!this.activeVehicle) return;
    this.headlightsOn = !this.headlightsOn;
    this.audio.playMechanicalClick(1.25);
    this.pushToast(
      this.headlightsOn ? this.tMsg('Headlights ON', 'چراغ‌های خودرو روشن') : this.tMsg('Headlights OFF', 'چراغ‌های خودرو خاموش'),
      this.tMsg('Press [L] anytime to toggle beams.', 'با کلید [L] چراغ‌ها را خاموش یا روشن کنید.'),
      'cyan',
    );
  }

  public cycleVehicleCameraMode() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    this.audio.initOnUserGesture();
    if (!this.activeVehicle) return;
    const order: VehicleCameraMode[] = ['chase', 'far', 'cockpit'];
    const idx = order.indexOf(this.vehicleCameraMode);
    this.vehicleCameraMode = order[(idx + 1) % order.length];
    this.camManualOverrideTimer = 0;
    this.audio.playMechanicalClick(1.05);
    const labels: Record<VehicleCameraMode, [string, string]> = {
      chase: ['Close Chase Camera', 'دوربین تعقیب نزدیک'],
      far: ['Wide Cinematic Camera', 'دوربین سینمایی باز'],
      cockpit: ['Interior Driver Cockpit', 'نمای داخل کابین راننده'],
    };
    this.pushToast(
      this.tMsg(labels[this.vehicleCameraMode][0], labels[this.vehicleCameraMode][1]),
      this.tMsg('Press [V] to switch camera views.', 'برای تغییر زاویه دوربین کلید [V] را بزنید.'),
      'cyan',
    );
  }

  public triggerPunch() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen || this.warpState.active) return;
    if (this.activeVehicle) {
      this.triggerHorn();
      return;
    }
    this.audio.initOnUserGesture();
    if (this.punchCooldown > 0) return;

    this.punchCooldown = 0.42;
    this.punchAnimTimer = 0.36;
    const target = this.crowd.findNearestTarget(this.playerPos.x, this.playerPos.z, this.snapshot.era, 2.35);
    if (!target) {
      this.audio.playMechanicalClick(0.65);
      return;
    }

    const dx = target.pos.x - this.playerPos.x;
    const dz = target.pos.z - this.playerPos.z;
    const dist = Math.hypot(dx, dz) || 1;
    this.playerYaw = Math.atan2(dx, dz);

    const res = this.crowd.damagePedestrian(target, 34, dx / dist, dz / dist, 5.2);
    this.audio.playPunchHit(res.knockedDown);
    this.shakeStrength = this.settings.reducedShake ? 0 : 0.14;

    if (res.knockedDown) {
      this.wantedLevel = Math.min(4, Math.max(1, this.wantedLevel + 1));
      this.wantedDecayTimer = 24;
      this.pushToast(
        this.tMsg('Knockout!', 'حریف ناک‌اوت شد!'),
        this.tMsg(`${target.name} went down — Police Alert Level ★${this.wantedLevel}`, `${target.nameFa} زمین خورد — سطح تعقیب پلیس ★${this.wantedLevel}`),
        'amber',
      );
    } else if (res.startedFight) {
      this.pushToast(
        this.tMsg('Street Brawl!', 'درگیری خیابانی!'),
        this.tMsg(`${target.name} is fighting back!`, `${target.nameFa} در حال دفاع و حمله متقابل است!`),
        'amber',
      );
    } else if (this.wantedLevel === 0) {
      this.wantedLevel = 1;
      this.wantedDecayTimer = 18;
    }
  }

  public cycleWeather() {
    this.weatherIndex = (this.weatherIndex + 1) % WEATHER_CYCLE.length;
    this.snapshot.weather = WEATHER_CYCLE[this.weatherIndex];
    this.weatherTimer = 55;
    this.pushToast(
      this.tMsg('Weather Shift', 'تغییر آب و هوا'),
      this.tMsg(`Forecast: ${this.snapshot.weather.toUpperCase()}`, `وضعیت جوی: ${this.snapshot.weather}`),
      'cyan',
    );
  }

  public setNavigationTarget(destX: number, destZ: number, destName: string, destNameFa: string) {
    const startPos = this.currentInteriorId ? this.outdoorReturnPos : this.playerPos;
    this.activeNavRoute = findQazvinRoute(
      startPos.x,
      startPos.z,
      destX,
      destZ,
      destName,
      destNameFa,
    );
    this.navUpdateTimer = 0;
    this.hudTimer = 1; // push immediate HUD update
    this.audio.playMechanicalClick(1.0);
    this.pushToast(
      this.tMsg('Navigation Active', 'مسیریابی فعال شد'),
      this.tMsg(
        `Route to ${destName} (${this.activeNavRoute.remainingDistanceMeters}m)`,
        `مسیر به ${destNameFa} (${this.activeNavRoute.remainingDistanceMeters} متر)`,
      ),
      'emerald',
    );
  }

  public clearNavigationTarget() {
    if (!this.activeNavRoute) return;
    this.activeNavRoute = null;
    this.hudTimer = 1;
    this.audio.playMechanicalClick(0.75);
  }

  public triggerVehicleToggle() {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen || this.warpState.active) return;
    this.audio.initOnUserGesture();

    if (this.currentInteriorId) {
      this.pushToast(
        this.tMsg('Indoors', 'در داخل ساختمان هستید'),
        this.tMsg('Exit the building first before driving.', 'ابتدا از ساختمان خارج شوید تا بتوانید سوار خودرو شوید.'),
        'amber',
      );
      return;
    }

    if (this.activeVehicle) {
      const car = this.activeVehicle;
      car.speed = 0;
      car.velY = 0;
      const exitX = car.pos.x - Math.cos(car.yaw) * 1.85;
      const exitZ = car.pos.z + Math.sin(car.yaw) * 1.85;
      const exitY = this.physics.getWalkableHeight(exitX, exitZ, this.snapshot.era, this.snapshot.flags);
      this.playerPos.set(exitX, exitY, exitZ);
      this.physics.resolveHorizontal(this.playerPos, 0.42, this.snapshot.era);
      this.playerVelX = 0;
      this.playerVelY = 0;
      this.playerVelZ = 0;
      this.activeVehicle = null;
      this.playerRig.root.visible = true;
      this.playerRig.setHeadVisible(true);
      this.playerRig.root.quaternion.identity();
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);
      this.camDist = 7.2;
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
      this.audio.updateVehicleAudio(false, 0);
      this.audio.playDoorTransition(true);
      this.pushToast(
        this.tMsg('Exited Vehicle', 'از خودرو پیاده شدید'),
        this.isFa ? car.labelFa : car.label,
        'cyan',
      );
      return;
    }

    const nearCar = this.findNearestVehicle();
    if (!nearCar) {
      this.pushToast(
        this.tMsg('No Vehicle Nearby', 'خودرویی در نزدیکی نیست'),
        this.tMsg('Walk up to any parked or passing car and press [F].', 'به هر خودروی پارک‌شده یا در حال حرکت نزدیک شوید و [F] را بزنید.'),
        'amber',
      );
      return;
    }

    nearCar.isAmbient = false;
    nearCar.activeInTraffic = true;
    this.activeVehicle = nearCar;
    this.playerRig.root.visible = true;
    this.playerRig.setHeadVisible(this.vehicleCameraMode !== 'cockpit');
    this.playerVelX = 0;
    this.playerVelY = 0;
    this.playerVelZ = 0;
    this.prevGroundY = nearCar.pos.y;
    this.camDist = this.vehicleCameraMode === 'far' ? 10.2 : 6.8;
    this.camYaw = nearCar.yaw + Math.PI;
    this.camPitch = 0.26;
    this.camManualOverrideTimer = 0;
    this.audio.playDoorTransition(true);
    this.pushToast(
      this.tMsg('Driving Vehicle', 'رانندگی در شهر'),
      this.tMsg(
        `${nearCar.label} — [V] Camera · [H] Horn · [L] Lights · [F] Exit`,
        `${nearCar.labelFa} — [V] دوربین داخل/عقب · [H] بوق · [L] چراغ · [F] پیاده`,
      ),
      'emerald',
    );
  }

  public requestPointerLock() {
    if (this.screenMode === 'playing' && !this.paused && !this.modalOpen) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Fallback mouse delta rotation handles iframe environments seamlessly
      }
    }
  }

  public exitPointerLock() {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  // Triggered by Q or Chrono-Astrolabe UI
  public initiateEraShift(targetEra: Era): boolean {
    if (this.currentInteriorId || this.activeVehicle) {
      this.pushToast(
        this.tMsg('Step Outside First', 'ابتدا پیاده یا خارج شوید'),
        this.tMsg(
          'Exit vehicles and buildings before activating a Time Anchor.',
          'برای استفاده از دستگاه سفر در زمان، از خودرو یا ساختمان خارج شوید.',
        ),
        'amber',
      );
      return false;
    }
    const nearAnchor = this.findNearestAnchor();
    if (!nearAnchor) {
      this.pushToast(
        this.tMsg('No Time Anchor in Range', 'لنگر زمانی در دسترس نیست'),
        this.tMsg(
          'Move within 3.8m of a glowing Time Anchor to breach eras.',
          'برای سفر در زمان باید تا ۳.۸ متری یک ستون کریستالی درخشان بروید.',
        ),
        'amber',
      );
      this.audio.playMechanicalClick(0.6);
      return false;
    }
    if (targetEra === this.snapshot.era) return false;
    if (this.snapshot.temporalEnergy < 20) {
      this.pushToast(
        this.tMsg('Insufficient Temporal Energy', 'انرژی زمانی کافی نیست'),
        this.tMsg('Allow the Chrono-Astrolabe capacitor to recharge.', 'چند ثانیه صبر کنید تا انرژی شارژ شود.'),
        'amber',
      );
      return false;
    }
    if (this.warpState.active) return false;

    this.snapshot.temporalEnergy = Math.max(0, this.snapshot.temporalEnergy - 22);
    this.warpState = { active: true, progress: 0, targetEra };
    this.shakeStrength = this.settings.reducedShake ? 0 : 0.35;
    this.audio.playTimeWarp(targetEra === 'past');
    this.pushToast(
      targetEra === 'past'
        ? this.tMsg('Breaching 1996 Timeline...', 'در حال سفر به اکتبر ۱۹۹۶...')
        : this.tMsg('Returning to 2026 Present...', 'در حال بازگشت به سال ۲۰۲۶...'),
      this.tMsg(`Stabilizing via ${nearAnchor.name}`, `همگام‌سازی از طریق ${nearAnchor.nameFa}`),
      'cyan',
    );
    return true;
  }

  public triggerScannerPulse() {
    this.audio.initOnUserGesture();
    this.audio.playScannerPing(this.snapshot.era === 'past' ? 1.15 : 0.92);
    const readings = this.computeScannerReadings();
    const nearest = readings.find((r) => !r.resolved);
    if (nearest) {
      this.pushToast(
        this.tMsg('Chrono-Scanner Ping', 'پالس اسکنر زمانی'),
        this.tMsg(
          `Nearest anomaly: ${nearest.label} (${nearest.distance.toFixed(0)}m)`,
          `نزدیک‌ترین ناهنجاری: ${nearest.labelFa} (${nearest.distance.toFixed(0)} متر)`,
        ),
        'cyan',
      );
    } else {
      this.pushToast(
        this.tMsg('Chrono-Scanner Clear', 'اسکنر پاک است'),
        this.tMsg('All local temporal anomalies stabilized!', 'تمام ناهنجاری‌های زمانی پایدار شده‌اند!'),
        'emerald',
      );
    }
  }

  public applyRegulatorSolution() {
    this.applyMutation({
      flags: { REGULATOR_ALIGNED: true },
      decision: {
        id: 'dec_regulator_472',
        timestamp: Date.now(),
        era: 'past',
        actor: 'Traveler',
        title: 'Calibrated Fresnel Frequency Regulator',
        titleFa: 'کالیبراسیون رگولاتور فرکانس فانوس',
        summary: 'Locked harmonic dials to 4 Hz · 7 Hz · 2 Hz inside the 1996 Lighthouse.',
        summaryFa: 'تنظیم ولوم‌های هارمونیک روی ۴ · ۷ · ۲ هرتز در فانوس ۱۹۹۶.',
        consequences: ['Lighthouse regulator is now primed for the Mercury-Brass Prism.'],
        consequencesFa: ['رگولاتور فانوس آماده نصب منشور برنجی شد.'],
      },
    });
    this.audio.playConsequenceChime();
    this.pushToast(
      this.tMsg('Regulator Calibrated (4-7-2)', 'رگولاتور تنظیم شد (۴-۷-۲)'),
      this.tMsg(
        'Interact with the Master Power Console beside the lighthouse to install the prism.',
        'اکنون با کنسول اصلی برق کنار فانوس تعامل کنید [E] تا منشور نصب شود.',
      ),
      'emerald',
    );
  }

  public applyLighthouseChoice(mode: 'grid' | 'resonance') {
    const isRes = mode === 'resonance';
    this.applyMutation({
      flags: {
        PRISM_INSTALLED: true,
        LIGHTHOUSE_POWER_RESTORED: true,
        LIGHTHOUSE_RESONANCE_MODE: isRes,
        FACILITY_UNLOCKED: true,
      },
      missionStage: 5,
      decision: {
        id: 'dec_lighthouse_final',
        timestamp: Date.now(),
        era: 'past',
        actor: 'Traveler',
        title: isRes
          ? 'Overloaded Sardar Beacon into Temporal Resonance'
          : 'Restored Sardar Ab-Anbar Beacon Grid Power',
        titleFa: isRes
          ? 'تبدیل برج سردار به موج حامل تشدید زمانی'
          : 'بازگردانی برق استاندارد برج آب‌انبار سردار',
        summary: isRes
          ? 'Channelled the 1996 Fresnel lens into a cyan temporal resonance carrier wave.'
          : 'Restored standard navigation beam across Qazvin rooftops.',
        summaryFa: isRes
          ? 'تبدیل لنز فرنل ۱۹۹۶ به موج آبی-بنفش تشدید زمانی.'
          : 'بازگردانی پرتو طلایی برج راهنما بر فراز شهر قزوین.',
        consequences: [
          'Sardar Ab-Anbar Beacon remains operational 30 years later in 2026 Present.',
          'Barajin Underground Observatory bulkhead unseals in 2026.',
          'Western Ravine Vault route north-west of Sardar becomes illuminated.',
          'Mira Vance & Haj Taghi witness the restored beam over Qazvin.',
        ],
        consequencesFa: [
          'برج راهنمای آب‌انبار سردار در ۲۰۲۶ همچنان روشن و فعال می‌ماند.',
          'درِ رصدخانه زیرزمینی باراجین در ۲۰۲۶ باز می‌شود.',
          'مسیر مخفی غار غربی پشت آب‌انبار سردار روشن می‌شود.',
          'میرا و حاج تقی در ۲۰۲۶ نور برج را بر فراز قزوین جشن می‌گیرند.',
        ],
      },
    });
    this.audio.playConsequenceChime();
    this.pushToast(
      this.tMsg('Timeline Rewritten!', 'خط زمانی بازنویسی شد!'),
      this.tMsg(
        'Sardar Ab-Anbar Beacon is blazing! Return to 2026 Present via the Anchor to see Qazvin transformed.',
        'برج آب‌انبار سردار روشن شد! با لنگر زمانی [Q] به ۲۰۲۶ برگردید تا نتیجه تغییرات را در قزوین ببینید.',
      ),
      'emerald',
    );
  }

  public applyNpcReward(action: 'give_item' | 'give_clue', payload: string) {
    if (action === 'give_clue' && !this.snapshot.clues.includes(payload)) {
      this.applyMutation({ addClues: [payload] });
      const clue = CLUES_CATALOG[payload];
      if (clue) {
        this.pushToast(
          this.tMsg('Clue Logged', 'سرنخ ثبت شد'),
          this.isFa ? clue.titleFa : clue.title,
          'cyan',
        );
      }
    } else if (action === 'give_item' && !this.snapshot.inventory.includes(payload)) {
      this.applyMutation({ addItems: [payload] });
    }
  }

  public recordNpcMemory(npcId: string, memoryKey: string) {
    const existing = this.snapshot.npcMemories[npcId] || [];
    if (!existing.includes(memoryKey)) {
      this.snapshot.npcMemories[npcId] = [...existing, memoryKey];
      this.callbacks.onStateChange(this.getSnapshot());
    }
  }

  public syncRemotePlayers(players: RemotePlayerState[]) {
    this.remoteStates = players;
  }

  public applyAuthoritativeSync(payload: {
    flags: Partial<TimelineFlags>;
    clues: string[];
    inventory: string[];
    decisions: DecisionRecord[];
    missionStage: number;
  }) {
    this.snapshot.flags = { ...this.snapshot.flags, ...payload.flags };
    for (const c of payload.clues) {
      if (!this.snapshot.clues.includes(c)) this.snapshot.clues.push(c);
    }
    for (const item of payload.inventory) {
      if (!this.snapshot.inventory.includes(item)) this.snapshot.inventory.push(item);
    }
    for (const dec of payload.decisions) {
      if (!this.snapshot.decisions.some((d) => d.id === dec.id)) {
        this.snapshot.decisions.push(dec);
      }
    }
    this.snapshot.missionStage = Math.max(this.snapshot.missionStage, payload.missionStage);
    this.world.applyWorldState(
      this.snapshot.era,
      this.snapshot.flags,
      this.snapshot.inventory,
      this.snapshot.clues,
    );
    this.callbacks.onStateChange(this.getSnapshot());
  }

  private applyMutation(mutation: WorldMutationPayload) {
    if (mutation.flags) {
      this.snapshot.flags = { ...this.snapshot.flags, ...mutation.flags };
    }
    if (mutation.addClues) {
      for (const c of mutation.addClues) {
        if (!this.snapshot.clues.includes(c)) this.snapshot.clues.push(c);
      }
    }
    if (mutation.addItems) {
      for (const item of mutation.addItems) {
        if (!this.snapshot.inventory.includes(item)) this.snapshot.inventory.push(item);
      }
    }
    if (typeof mutation.missionStage === 'number') {
      this.snapshot.missionStage = Math.max(this.snapshot.missionStage, mutation.missionStage);
    }
    if (mutation.decision && !this.snapshot.decisions.some((d) => d.id === mutation.decision!.id)) {
      this.snapshot.decisions.push(mutation.decision);
    }

    this.world.applyWorldState(
      this.snapshot.era,
      this.snapshot.flags,
      this.snapshot.inventory,
      this.snapshot.clues,
    );

    this.callbacks.onStateChange(this.getSnapshot());
    this.callbacks.onWorldMutationEmit(mutation);
  }

  private findNearestVehicle(): VehicleRuntime | null {
    if (this.currentInteriorId || this.activeVehicle) return null;
    let best: VehicleRuntime | null = null;
    let bestD = 3.9;
    for (const v of this.world.vehicles) {
      if (v.era !== this.snapshot.era || v.activeInTraffic === false) continue;
      const d = Math.hypot(this.playerPos.x - v.pos.x, this.playerPos.z - v.pos.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private enterBuilding(id: BuildingInteriorId) {
    if (this.activeVehicle) {
      this.pushToast(
        this.tMsg('Exit Vehicle First', 'ابتدا از خودرو پیاده شوید'),
        this.tMsg('Press [F] to step out before entering.', 'برای ورود به ساختمان با [F] پیاده شوید.'),
        'amber',
      );
      return;
    }
    const def = BUILDING_INTERIOR_DEFS[id];
    const sideOffset = def.exteriorDoor.rotY === 0 ? 1.85 : -1.85;
    const outX = def.exteriorDoor.x;
    const outZ = def.exteriorDoor.z + sideOffset;
    this.outdoorReturnPos = {
      x: outX,
      y: getTerrainHeight(outX, outZ, this.snapshot.flags),
      z: outZ,
      yaw: def.exteriorDoor.rotY,
    };
    this.currentInteriorId = id;
    this.physics.setActiveInterior(def.bounds);
    this.playerPos.set(def.spawnInside.x, def.spawnInside.y, def.spawnInside.z);
    this.playerYaw = def.spawnInside.yaw;
    this.playerVelX = 0;
    this.playerVelY = 0;
    this.playerVelZ = 0;
    this.camDist = 4.3;
    this.camPitch = 0.25;
    this.camYaw = 0;
    this.world.rainPoints.visible = false;
    this.audio.playDoorTransition(false);
    this.pushToast(
      this.tMsg(`Entered ${def.name}`, `وارد ${def.nameFa} شدید`),
      this.tMsg('Talk to people inside or use [E] at the exit door to step outside.', 'با افراد داخل گفتگو کنید [E] یا از درِ خروجی به خیابان برگردید.'),
      id === 'club' ? 'cyan' : 'emerald',
    );
  }

  private exitBuilding() {
    if (!this.currentInteriorId) return;
    this.currentInteriorId = null;
    this.physics.setActiveInterior(null);
    this.playerPos.set(this.outdoorReturnPos.x, this.outdoorReturnPos.y, this.outdoorReturnPos.z);
    this.playerYaw = this.outdoorReturnPos.yaw;
    this.playerVelX = 0;
    this.playerVelY = 0;
    this.playerVelZ = 0;
    this.camDist = 7.2;
    this.world.rainPoints.visible = this.snapshot.weather === 'rain' || this.snapshot.weather === 'storm';
    this.world.snowPoints.visible = this.snapshot.weather === 'snow';
    this.audio.playDoorTransition(false);
  }

  private findNearestAnchor() {
    if (this.currentInteriorId) return null;
    let best: { id: string; name: string; nameFa: string; distance: number } | null = null;
    for (const a of TIME_ANCHORS) {
      const d = Math.hypot(this.playerPos.x - a.x, this.playerPos.z - a.z);
      if (d <= 3.8 && (!best || d < best.distance)) {
        best = { id: a.id, name: a.name, nameFa: a.nameFa, distance: d };
      }
    }
    return best;
  }

  private findNearestInteractable() {
    if (this.activeVehicle) return null;

    // Check indoor NPCs when inside a building
    if (this.currentInteriorId) {
      for (const npc of this.world.interiors.npcs) {
        if (npc.interiorId !== this.currentInteriorId) continue;
        const d = Math.hypot(this.playerPos.x - npc.currentPos.x, this.playerPos.z - npc.currentPos.z);
        if (d < 2.8) {
          return {
            id: npc.id,
            name: npc.name,
            nameFa: npc.nameFa,
            hint: `Talk to ${npc.name} [E]`,
            hintFa: `گفتگو با ${npc.nameFa} [E]`,
            type: 'npc',
          };
        }
      }
    }

    // Check outdoor NPCs
    for (const npc of this.npcs) {
      if (npc.def.era !== this.snapshot.era) continue;
      const d = Math.hypot(this.playerPos.x - npc.currentPos.x, this.playerPos.z - npc.currentPos.z);
      if (d < 3.1) {
        return {
          id: npc.def.id,
          name: npc.def.name,
          nameFa: npc.def.nameFa,
          hint: `Speak with ${npc.def.name} [E]`,
          hintFa: `گفتگو با ${npc.def.nameFa} [E]`,
          type: 'npc',
        };
      }
    }

    let best: {
      id: string;
      name: string;
      nameFa: string;
      hint: string;
      hintFa: string;
      type: string;
      dist: number;
    } | null = null;
    for (const item of this.world.interactables) {
      if (item.era !== 'both' && item.era !== this.snapshot.era) continue;
      if (item.requiresFlag && !this.snapshot.flags[item.requiresFlag]) continue;
      if (item.hiddenIfFlag && this.snapshot.flags[item.hiddenIfFlag]) continue;

      // Hide already-collected pickups
      if (item.id === 'int_workshop_timber' && (this.snapshot.inventory.includes('bridge_timber_kit') || this.snapshot.flags.BRIDGE_REPAIRED)) continue;
      if (item.id === 'int_workshop_shutters' && (this.snapshot.inventory.includes('storm_bracing_pins') || this.snapshot.flags.HOUSE_STORM_SHUTTERED)) continue;
      if (item.id === 'int_workshop_prism' && (this.snapshot.inventory.includes('fresnel_prism') || this.snapshot.flags.PRISM_INSTALLED)) continue;
      if (item.id === 'int_cottage_chart' && this.snapshot.inventory.includes('calibration_chart')) continue;
      if (item.id === 'int_sunken_strongbox' && this.snapshot.flags.STRONGBOX_OPENED) continue;
      if (item.id === 'int_resonant_shard' && this.snapshot.inventory.includes('temporal_shard')) continue;

      const d = Math.hypot(this.playerPos.x - item.x, this.playerPos.z - item.z);
      if (d <= item.radius && (!best || d < best.dist)) {
        best = {
          id: item.id,
          name: item.name,
          nameFa: item.nameFa,
          hint: item.hint,
          hintFa: item.hintFa,
          type: item.type,
          dist: d,
        };
      }
    }
    return best
      ? {
          id: best.id,
          name: best.name,
          nameFa: best.nameFa,
          hint: best.hint,
          hintFa: best.hintFa,
          type: best.type,
        }
      : null;
  }

  private handleInteractAction() {
    this.audio.initOnUserGesture();
    const target = this.findNearestInteractable();
    if (!target) return;

    this.interactAnimTimer = 0.45;
    this.audio.playMechanicalClick(1.0);

    if (target.type === 'npc') {
      this.recordNpcMemory(target.id, 'greeted');
      this.callbacks.onOpenDialogue(target.id);
      return;
    }

    if (target.type === 'anchor') {
      this.callbacks.onOpenDevice();
      return;
    }

    if (target.type === 'interior_door') {
      if (target.id.startsWith('int_enter_')) {
        const bId = target.id.replace('int_enter_', '') as BuildingInteriorId;
        this.enterBuilding(bId);
      } else if (target.id.startsWith('int_exit_')) {
        this.exitBuilding();
      }
      return;
    }

    if (target.type === 'interior_station') {
      switch (target.id) {
        case 'int_st_house_radio':
          this.audio.playConsequenceChime();
          this.snapshot.temporalEnergy = Math.min(100, this.snapshot.temporalEnergy + 15);
          this.playerHp = Math.min(100, this.playerHp + 25);
          this.pushToast(
            this.tMsg('Qajar Residence Radio', 'رادیوی قدیمی خانه قاجاری'),
            this.tMsg('Resting in the courtyard manor (+25 HP, +15% Energy).', 'استراحت در خانه تاریخی (+۲۵ سلامتی و +۱۵٪ انرژی).'),
            'emerald',
          );
          break;
        case 'int_st_cafe_espresso':
          this.audio.playConsequenceChime();
          this.snapshot.temporalEnergy = Math.min(100, this.snapshot.temporalEnergy + 25);
          this.playerHp = Math.min(100, this.playerHp + 40);
          this.pushToast(
            this.tMsg("Sa'd al-Saltaneh Espresso", 'اسپرسوی کافه سعدالسلطنه'),
            this.tMsg('Restored +40 HP & +25% Temporal Energy!', '۴۰ واحد سلامتی و ۲۵٪ انرژی زمانی بازیابی شد!'),
            'emerald',
          );
          break;
        case 'int_st_bank_teller':
          this.audio.playScannerPing(0.95);
          this.pushToast(
            this.tMsg('Taleghani Bank Vault Ledger', 'دفتر کل بانک ملی طالقانی'),
            this.tMsg('Vault records show Chronos Syndicate funded the 1996 Sardar Beacon sabotage.', 'اسناد نشان می‌دهند سندیکای کرونوس خرابکاری ۱۹۹۶ را تأمین مالی کرده است.'),
            'cyan',
          );
          break;
        case 'int_st_office_pc':
          this.audio.playScannerPing(1.15);
          this.pushToast(
            this.tMsg('Khayyam Grid Telemetry', 'سیستم مانیتورینگ برق قزوین'),
            this.tMsg(
              this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED
                ? 'Sardar Beacon grid status: ONLINE & STABLE.'
                : 'Sardar Beacon grid status: OFFLINE since October 1996.',
              this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED
                ? 'وضعیت برق برج سردار: متصل و پایدار.'
                : 'وضعیت برق برج سردار: قطع‌شده از اکتبر ۱۹۹۶.',
            ),
            'cyan',
          );
          break;
        case 'int_st_club_dj':
          this.audio.playConsequenceChime();
          this.snapshot.temporalEnergy = Math.min(100, this.snapshot.temporalEnergy + 20);
          this.playerHp = Math.min(100, this.playerHp + 20);
          this.wantedLevel = 0;
          this.pushToast(
            this.tMsg('Nowruzian Horizon VIP Bar & DJ', 'دی‌جی و بار تالار نوروزیان'),
            this.tMsg('Laid low inside the lounge: Wanted level cleared (+20 HP)!', 'استراحت در تالار نوروزیان: سطح تعقیب پلیس صفر شد (+۲۰ سلامتی)!'),
            'cyan',
          );
          break;
      }
      return;
    }

    switch (target.id) {
      case 'int_present_lh_inspect': {
        this.applyMutation({ addClues: ['clue_broken_lens'], missionStage: 1 });
        this.audio.playScannerPing(1.1);
        this.pushToast(
          this.tMsg('Clue Discovered: Darkened Sardar Beacon', 'سرنخ کشف شد: برج خاموش سردار'),
          this.tMsg(
            'Logs show the optical prism vanished in 1996. Follow the Amber Beacon to a Time Anchor [Q].',
            'منشور برج سردار در ۱۹۹۶ ناپدید شده است. ستون نور نارنجی را به سمت لنگر زمانی [Q] دنبال کنید.',
          ),
          'cyan',
        );
        break;
      }
      case 'int_workshop_timber': {
        this.applyMutation({ addItems: ['bridge_timber_kit'] });
        this.pushToast(
          this.tMsg('Collected Timber & Iron Bolts', 'تیرهای چوبی و پیچ آهنی برداشته شد'),
          this.tMsg('Bring these to the Arnazak Bridge abutment (-24, -16) in 1996.', 'آن‌ها را به پل خراب ارنزک (-24, -16) در ۱۹۹۶ ببرید.'),
          'emerald',
        );
        break;
      }
      case 'int_workshop_shutters': {
        this.applyMutation({ addItems: ['storm_bracing_pins'] });
        this.pushToast(
          this.tMsg('Collected Storm Shutter Braces', 'بست‌های طوفان‌گیر پنجره برداشته شد'),
          this.tMsg('Use these to reinforce the 1996 Qajar Heritage House (14, -9).', 'برای ایمن‌سازی خانه قاجاری سبزه‌میدان (14, -9) در ۱۹۹۶ استفاده کنید.'),
          'emerald',
        );
        break;
      }
      case 'int_workshop_prism': {
        this.applyMutation({ addItems: ['fresnel_prism'] });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Recovered Mercury-Brass Fresnel Prism!', 'منشور برنجی فرنل پیدا شد!'),
          this.isFa ? ITEMS_CATALOG.fresnel_prism.descriptionFa : ITEMS_CATALOG.fresnel_prism.description,
          'emerald',
        );
        break;
      }
      case 'int_bridge_repair': {
        if (!this.snapshot.inventory.includes('bridge_timber_kit')) {
          this.pushToast(
            this.tMsg('Missing Materials', 'مصالح ندارید'),
            this.tMsg('Collect Reinforced Timber & Iron Bolts from the 1996 Dabbaghan Workshop (-10, 7).', 'تیرهای چوبی را از کارگاه دباغان ۱۹۹۶ (-10, 7) بردارید.'),
            'amber',
          );
          return;
        }
        this.applyMutation({
          flags: { BRIDGE_REPAIRED: true },
          missionStage: 2,
          decision: {
            id: 'dec_bridge_repaired',
            timestamp: Date.now(),
            era: 'past',
            actor: 'Traveler',
            title: 'Rebuilt Arnazak Bridge (1996)',
            titleFa: 'بازسازی پل ارنزک طالقانی (۱۹۹۶)',
            summary: 'Replaced rotted ravine spans with bolted walnut & oak beams in 1996.',
            summaryFa: 'بازسازی پل رودخانه ارنزک با تیرهای چوبی و پیچ آهنی در ۱۹۹۶.',
            consequences: ['Arnazak Bridge remains drivable in 2026 Present.'],
            consequencesFa: ['پل خیابان طالقانی در سال ۲۰۲۶ نیز سالم و قابل عبور می‌ماند.'],
          },
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Butterfly Effect: Arnazak Bridge Rebuilt!', 'اثر پروانه‌ای: پل ارنزک بازسازی شد!'),
          this.tMsg('The crossing to Sardar Ab-Anbar is now open in both 1996 and 2026!', 'مسیر آب‌انبار سردار و دروازه کوشک اکنون هم در ۱۹۹۶ و هم در ۲۰۲۶ باز است!'),
          'emerald',
        );
        break;
      }
      case 'int_bridge_wreck_clue': {
        this.applyMutation({ addClues: ['clue_bridge_collapse'] });
        this.pushToast(
          this.tMsg('Clue Logged: Collapsed Gorge Bridge', 'سرنخ: پل فروریخته دره'),
          this.tMsg('Repairing the bridge in 1996 will preserve it into 2026.', 'تعمیر این پل در ۱۹۹۶ آن را تا ۲۰۲۶ سالم نگه می‌دارد.'),
          'cyan',
        );
        break;
      }
      case 'int_sluice_wheel': {
        const nextVal = !this.snapshot.flags.WATER_CHANNEL_DIVERTED;
        this.applyMutation({
          flags: { WATER_CHANNEL_DIVERTED: nextVal },
          decision: {
            id: 'dec_sluice_diverted',
            timestamp: Date.now(),
            era: 'past',
            actor: 'Traveler',
            title: 'Diverted Mill Sluice Gate (1996)',
            titleFa: 'انحراف دریچه آب آسیاب (۱۹۹۶)',
            summary: 'Shifted the coastal creek channel westward away from the south cove.',
            summaryFa: 'تغییر مسیر آب رودخانه به سمت غرب در سال ۱۹۹۶.',
            consequences: ['Lower creek bed drains in 2026 Present, exposing the Sunken Strongbox.'],
            consequencesFa: ['بستر رودخانه پایین‌دست در ۲۰۲۶ خشک می‌شود و صندوقچه برنجی نمایان می‌گردد.'],
          },
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          nextVal
            ? this.tMsg('Butterfly Effect: Creek Diverted West!', 'اثر پروانه‌ای: مسیر آب منحرف شد!')
            : this.tMsg('Sluice Gate Returned', 'دریچه آب به حالت اول برگشت'),
          nextVal
            ? this.tMsg(
                'In 2026 Present, the lower creek basin is now dry—check for the Strongbox!',
                'در سال ۲۰۲۶ بستر رودخانه پایین‌دست خشک شده و صندوقچه رمز پیداست!',
              )
            : this.tMsg('Water flows south toward the cove once more.', 'آب دوباره به سمت خلیج جنوبی جریان یافت.'),
          'emerald',
        );
        break;
      }
      case 'int_sunken_strongbox': {
        if (!this.snapshot.flags.WATER_CHANNEL_DIVERTED) {
          this.applyMutation({ addClues: ['clue_sluice_strongbox'] });
          this.pushToast(
            this.tMsg('Strongbox Submerged!', 'صندوقچه زیر آب است!'),
            this.tMsg(
              'The creek is too deep to pry it open. Divert the Mill Sluice Wheel in 1996 to drain this channel.',
              'عمق آب زیاد است. در سال ۱۹۹۶ دریچه آب آسیاب (-20, 14) را بچرخانید تا این بخش خشک شود.',
            ),
            'amber',
          );
          return;
        }
        this.applyMutation({
          flags: { STRONGBOX_OPENED: true },
          addItems: ['keepers_cipher'],
          addClues: ['clue_calibration_freqs'],
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg("Opened Keeper's Brass Strongbox!", 'صندوقچه برنجی نگهبان باز شد!'),
          this.tMsg(
            'Found 1994 Photo & Calibration Code (4 - 7 - 2). Inspect it in your Journal [Tab].',
            'عکس ۱۹۹۴ و کد کالیبراسیون (۴ - ۷ - ۲) پیدا شد! در دفترچه [Tab] قابل مشاهده است.',
          ),
          'emerald',
        );
        break;
      }
      case 'int_cottage_shutter': {
        if (!this.snapshot.inventory.includes('storm_bracing_pins')) {
          this.pushToast(
            this.tMsg('Need Storm Shutter Braces', 'بست‌های آهنی نیاز است'),
            this.tMsg(
              'Pick up the Forged Storm Shutter Braces outside the 1996 Dabbaghan Workshop (-54, 95).',
              'بست‌های طوفان‌گیر را از کنار کارگاه دباغان ۱۹۹۶ (-54, 95) بردارید.',
            ),
            'amber',
          );
          return;
        }
        this.applyMutation({
          flags: { HOUSE_STORM_SHUTTERED: true },
          decision: {
            id: 'dec_house_shuttered',
            timestamp: Date.now(),
            era: 'past',
            actor: 'Traveler',
            title: 'Reinforced Qajar Heritage House (1996)',
            titleFa: 'ایمن‌سازی خانه قاجاری سبزه‌میدان (۱۹۹۶)',
            summary: 'Installed forged iron storm shutters prior to the 1998 gale.',
            summaryFa: 'نصب بست‌های آهنی روی خانه قاجاری پیش از طوفان ۱۹۹۸.',
            consequences: ['House survives intact in 2026 Present with the Calibration Chart preserved.'],
            consequencesFa: ['خانه قاجاری در ۲۰۲۶ سالم می‌ماند و برگه کد روی میز باقی می‌ماند.'],
          },
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Butterfly Effect: Qajar House Protected!', 'اثر پروانه‌ای: خانه قاجاری نجات یافت!'),
          this.tMsg(
            'In 2026 Present, the Qajar Heritage House now survives intact!',
            'در سال ۲۰۲۶ خانه قاجاری کاملاً سالم و روشن باقی می‌ماند!',
          ),
          'emerald',
        );
        break;
      }
      case 'int_cottage_chart': {
        this.applyMutation({
          addItems: ['calibration_chart'],
          addClues: ['clue_calibration_freqs'],
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Found 1996 Calibration Chart!', 'برگه کالیبراسیون ۱۹۹۶ پیدا شد!'),
          this.tMsg('Regulator sequence recorded: 4 - 7 - 2. Inspect in Journal [Tab].', 'کد تنظیم رگولاتور ثبت شد: ۴ - ۷ - ۲.'),
          'emerald',
        );
        break;
      }
      case 'int_lab_report': {
        this.applyMutation({ addClues: ['clue_chronos_sabotage'] });
        this.pushToast(
          this.tMsg('Clue Logged: Barajin Incident Report', 'سرنخ: گزارش حادثه باراجین'),
          this.tMsg('Dr. Thorne hid the Sardar Beacon Prism inside the 1996 Dabbaghan Workshop lockbox.', 'دکتر تورن منشور را در صندوقچه کارگاه دباغان ۱۹۹۶ پنهان کرده بود.'),
          'cyan',
        );
        break;
      }
      case 'int_chrono_beacon': {
        this.applyMutation({
          flags: { CHRONO_BEACON_MOVED: true },
          decision: {
            id: 'dec_beacon_moved',
            timestamp: Date.now(),
            era: 'past',
            actor: 'Traveler',
            title: 'Relocated 1996 Daneshgah Survey Beacon',
            titleFa: 'جابه‌جایی بیکن بلوار دانشگاه ۱۹۹۶',
            summary: 'Shifted the electromagnetic survey tripod east toward Naderi in 1996.',
            summaryFa: 'انتقال سه‌پایه بیکن به سمت شرق در ۱۹۹۶.',
            consequences: ['Excavates a Resonant Quartz Shard in 2026 Present at the new coordinates.'],
            consequencesFa: ['یک کریستال کوارتز زمانی در سال ۲۰۲۶ نمایان می‌شود.'],
          },
        });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Survey Beacon Relocated!', 'بیکن تحقیقاتی جابه‌جا شد!'),
          this.tMsg('Check Boulevard Padegan / Mellat Park (152, -104) in 2026 Present.', 'در سال ۲۰۲۶ بلوار پادگان / پارک ملت (152, -104) را بررسی کنید.'),
          'emerald',
        );
        break;
      }
      case 'int_resonant_shard': {
        this.applyMutation({ addItems: ['temporal_shard'] });
        this.audio.playConsequenceChime();
        this.pushToast(
          this.tMsg('Collected Resonant Quartz Shard!', 'کریستال تشدیدگر زمانی برداشته شد!'),
          this.tMsg('Humming at 4.72 Hz — resonates with the Barajin Underground Observatory.', 'با فرکانس ۴.۷۲ هرتز می‌لرزد.'),
          'emerald',
        );
        break;
      }
      case 'int_lh_regulator': {
        if (this.snapshot.flags.REGULATOR_ALIGNED) {
          this.pushToast(
            this.tMsg('Regulator Already Calibrated', 'رگولاتور قبلاً تنظیم شده'),
            this.tMsg('Frequencies locked to 4 - 7 - 2. Proceed to the Master Power Console.', 'کد ۴-۷-۲ ثبت شده. سراغ کنسول اصلی برق بروید.'),
            'emerald',
          );
          return;
        }
        this.callbacks.onOpenRegulatorPuzzle();
        break;
      }
      case 'int_lh_console': {
        if (!this.snapshot.flags.REGULATOR_ALIGNED) {
          this.pushToast(
            this.tMsg('Regulator Uncalibrated', 'رگولاتور تنظیم نشده است'),
            this.tMsg('Calibrate the Fresnel Frequency Regulator first (right beside the console).', 'ابتدا رگولاتور فرکانس کنار کنسول را تنظیم کنید.'),
            'amber',
          );
          return;
        }
        if (!this.snapshot.inventory.includes('fresnel_prism') && !this.snapshot.flags.PRISM_INSTALLED) {
          this.pushToast(
            this.tMsg('Missing Fresnel Prism', 'منشور فرنل را ندارید'),
            this.tMsg('Recover the Mercury-Brass Prism from the 1996 Dabbaghan Workshop.', 'ابتدا منشور را از صندوقچه کارگاه دباغان ۱۹۹۶ بردارید.'),
            'amber',
          );
          return;
        }
        this.callbacks.onOpenLighthouseChoice();
        break;
      }
      case 'int_facility_bulkhead': {
        if (this.snapshot.era === 'present' && this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED) {
          this.applyMutation({ flags: { FACILITY_UNLOCKED: true } });
          this.audio.playConsequenceChime();
          this.pushToast(
            this.tMsg('Barajin Observatory Hatch Unsealed!', 'درِ رصدخانه زیرزمینی باراجین باز شد!'),
            this.tMsg(
              'The restored Sardar Beacon harmonic unlocked the Barajin Bunker. Chapter I Complete!',
              'انرژی برج سردار قفل رصدخانه باراجین را باز کرد. فصل اول تکمیل شد!',
            ),
            'emerald',
          );
        } else {
          this.applyMutation({ addClues: ['clue_facility_glyphs'] });
          this.pushToast(
            this.tMsg('Bulkhead Magnetically Sealed', 'درِ رصدخانه قفل مغناطیسی دارد'),
            this.tMsg(
              'Power from Sardar Ab-Anbar Beacon is required to unseal this Barajin hatch in 2026.',
              'برای باز کردن این در در ۲۰۲۶، باید برج سردار را در ۱۹۹۶ روشن کنید.',
            ),
            'amber',
          );
        }
        break;
      }
      case 'int_sea_cave_cache': {
        this.pushToast(
          this.tMsg('Hidden Cistern Passage Discovered', 'مسیر مخفی آب‌انبار و غار غربی کشف شد'),
          this.tMsg(
            'The restored Sardar Beacon illuminates a safe passage & Dr. Thorne’s final log coordinates!',
            'نور برج سردار مسیر مخفی و مختصات نهایی دکتر تورن را روشن کرده است!',
          ),
          'emerald',
        );
        break;
      }
    }
  }

  private computeScannerReadings(): HudState['scannerReadings'] {
    const targets: Array<{
      id: string;
      label: string;
      labelFa: string;
      x: number;
      z: number;
      era: Era | 'both';
      resolved: boolean;
    }> = [
      {
        id: 'scan_lh',
        label: 'Sardar Ab-Anbar Beacon',
        labelFa: 'برج آب‌انبار سردار',
        x: LANDMARKS.LIGHTHOUSE.x,
        z: LANDMARKS.LIGHTHOUSE.z,
        era: 'both',
        resolved: this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED,
      },
      {
        id: 'scan_bridge',
        label: 'Arnazak Bridge Fracture',
        labelFa: 'شکاف پل ارنزک',
        x: LANDMARKS.BRIDGE.x,
        z: LANDMARKS.BRIDGE.z,
        era: 'both',
        resolved: this.snapshot.flags.BRIDGE_REPAIRED,
      },
      {
        id: 'scan_sluice',
        label: 'Arnazak Creek Strongbox',
        labelFa: 'صندوقچه بستر ارنزک',
        x: LANDMARKS.SUNKEN_STRONGBOX.x,
        z: LANDMARKS.SUNKEN_STRONGBOX.z,
        era: 'present',
        resolved: this.snapshot.flags.STRONGBOX_OPENED,
      },
      {
        id: 'scan_cottage',
        label: 'Qajar Heritage House Echo',
        labelFa: 'پژواک خانه قاجاری',
        x: LANDMARKS.HARBORMASTER_HOUSE.x,
        z: LANDMARKS.HARBORMASTER_HOUSE.z,
        era: 'both',
        resolved: this.snapshot.flags.HOUSE_STORM_SHUTTERED,
      },
      {
        id: 'scan_facility',
        label: 'Barajin Underground Observatory',
        labelFa: 'رصدخانه زیرزمینی باراجین',
        x: LANDMARKS.TEMPORAL_FACILITY.x,
        z: LANDMARKS.TEMPORAL_FACILITY.z,
        era: 'both',
        resolved: this.snapshot.flags.FACILITY_UNLOCKED,
      },
    ];

    return targets.map((t) => {
      const dx = t.x - this.playerPos.x;
      const dz = t.z - this.playerPos.z;
      const distance = Math.hypot(dx, dz);
      const bearingDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      return {
        id: t.id,
        label: t.label,
        labelFa: t.labelFa,
        distance,
        bearingDeg,
        era: t.era,
        resolved: t.resolved,
      };
    });
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('mouseleave', this.onMouseLeave);
    window.addEventListener('mousemove', this.onMouseMove);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('touchstart', this.onTouchStart, { passive: false });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: false });
    dom.addEventListener('touchend', this.onTouchEnd);
    dom.addEventListener('touchcancel', this.onTouchEnd);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onTouchStart = (e: TouchEvent) => {
    this.audio.initOnUserGesture();
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;

    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
      this.cameraTouchId = null;
      this.cameraTouchLast = null;
      return;
    }

    if (this.cameraTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.cameraTouchId = t.identifier;
      this.cameraTouchLast = { x: t.clientX, y: t.clientY };
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    if (e.cancelable) e.preventDefault();

    if (e.touches.length === 2 && this.pinchStartDist !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const delta = this.pinchStartDist - dist;
      this.pinchStartDist = dist;
      this.camDist = THREE.MathUtils.clamp(this.camDist + delta * 0.02, 3.6, 15.0);
      return;
    }

    if (this.cameraTouchId === null || !this.cameraTouchLast) return;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t.identifier === this.cameraTouchId) {
        const dx = THREE.MathUtils.clamp(t.clientX - this.cameraTouchLast.x, -60, 60);
        const dy = THREE.MathUtils.clamp(t.clientY - this.cameraTouchLast.y, -60, 60);
        this.cameraTouchLast = { x: t.clientX, y: t.clientY };

        const sens = 0.0052 * this.settings.mouseSensitivity;
        this.camYaw -= dx * sens;
        const ySign = this.settings.invertY ? -1 : 1;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * ySign, 0.08, 1.15);
        this.camManualOverrideTimer = 1.4;
        break;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      this.pinchStartDist = null;
    }
    if (this.cameraTouchId !== null) {
      let stillActive = false;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === this.cameraTouchId) {
          stillActive = true;
          break;
        }
      }
      if (!stillActive) {
        this.cameraTouchId = null;
        this.cameraTouchLast = null;
      }
    }
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyPixelRatio();
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  };

  private onWindowBlur = () => {
    this.keys = {};
    this.lastMouseClient = null;
    this.cameraTouchId = null;
    this.cameraTouchLast = null;
  };

  private onMouseLeave = () => {
    this.lastMouseClient = null;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.lastMouseClient = null;
  };

  private onMouseDown = (e: MouseEvent) => {
    this.audio.initOnUserGesture();
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    if (this.pointerLocked && e.button === 0) {
      this.triggerPunch();
      return;
    }
    this.requestPointerLock();
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) {
      this.lastMouseClient = null;
      return;
    }

    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else {
      if (this.lastMouseClient) {
        dx = e.clientX - this.lastMouseClient.x;
        dy = e.clientY - this.lastMouseClient.y;
      }
      this.lastMouseClient = { x: e.clientX, y: e.clientY };
    }

    // Clamp sudden pointer jump on window re-entry
    dx = THREE.MathUtils.clamp(dx, -75, 75);
    dy = THREE.MathUtils.clamp(dy, -75, 75);

    // When driving, ignore tiny accidental mouse drift so chase camera stays locked behind the car
    if (this.activeVehicle && Math.abs(dx) < 2 && Math.abs(dy) < 2) {
      return;
    }

    const sens = 0.0028 * this.settings.mouseSensitivity;
    this.camYaw -= dx * sens;
    const ySign = this.settings.invertY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * ySign, 0.08, 1.15);
    if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
      this.camManualOverrideTimer = 1.2;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.screenMode !== 'playing' || this.paused || this.modalOpen) return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.006, 3.8, 14.5);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.audio.initOnUserGesture();
    this.keys[e.code] = true;

    if (this.screenMode !== 'playing') return;

    if (e.code === 'Escape') {
      if (this.modalOpen) return;
      this.callbacks.onTogglePause();
      return;
    }
    if (this.paused) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onToggleJournal();
      return;
    }
    if (e.code === 'KeyQ') {
      e.preventDefault();
      this.callbacks.onOpenDevice();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      this.callbacks.onToggleMap?.();
      return;
    }
    if (this.modalOpen) return;

    if (e.code === 'Space') {
      this.jumpBufferTimer = 0.14;
    }
    if (e.code === 'KeyE') {
      this.handleInteractAction();
    }
    if (e.code === 'KeyF') {
      this.triggerVehicleToggle();
    }
    if (e.code === 'KeyC') {
      this.triggerScannerPulse();
    }
    if (e.code === 'KeyV') {
      this.cycleVehicleCameraMode();
    }
    if (e.code === 'KeyH') {
      this.triggerHorn();
    }
    if (e.code === 'KeyL') {
      this.triggerHeadlights();
    }
    if (e.code === 'KeyG') {
      this.triggerPunch();
    }
    if (e.code === 'KeyT') {
      this.cycleWeather();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.stepSimulation(dt, rawDt);
      if (!this.isSoftwareGl && this.composer && this.settings.quality !== 'low') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.renderer.render(this.scene, this.camera);
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stepSimulation(dt: number, rawDt: number) {
    this.elapsed += dt;
    if (this.punchCooldown > 0) this.punchCooldown -= dt;
    if (this.camManualOverrideTimer > 0) this.camManualOverrideTimer -= dt;

    // Sync solid OBB colliders for all active vehicles in the world (zero per-frame allocations)
    const totalVeh = this.world.vehicles.length;
    if (this.dynamicVehicleColliderBuf.length !== totalVeh) {
      this.dynamicVehicleColliderBuf.length = 0;
      for (let i = 0; i < totalVeh; i++) {
        const v = this.world.vehicles[i];
        this.dynamicVehicleColliderBuf.push({
          id: v.id,
          era: v.era,
          x: v.pos.x,
          z: v.pos.z,
          yaw: v.yaw,
          halfW: v.halfW,
          halfL: v.halfL,
          active: v.activeInTraffic !== false,
        });
      }
    } else {
      for (let i = 0; i < totalVeh; i++) {
        const v = this.world.vehicles[i];
        const dst = this.dynamicVehicleColliderBuf[i];
        dst.x = v.pos.x;
        dst.z = v.pos.z;
        dst.yaw = v.yaw;
        dst.active = v.activeInTraffic !== false;
      }
    }
    this.physics.setDynamicVehicles(this.dynamicVehicleColliderBuf);

    // Update shaders
    const windStrength =
      this.snapshot.weather === 'storm'
        ? 2.2
        : this.snapshot.weather === 'rain'
          ? 1.55
          : this.snapshot.era === 'present'
            ? 1.15
            : 0.85;
    this.materials.updateTime(this.elapsed, windStrength);

    // Dynamic Day/Night Clock, Automatic Weather Progression, Storm Lightning & Wanted Decay
    if (this.screenMode === 'playing' && !this.paused) {
      this.snapshot.timeOfDay = (this.snapshot.timeOfDay + dt * 0.18 * this.settings.dayCycleSpeed) % 24;
      this.snapshot.temporalEnergy = Math.min(100, this.snapshot.temporalEnergy + dt * 3.8);

      // Slowly cycle weather dynamically across clear -> mist -> rain -> storm -> snow
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 55;
        this.weatherIndex = (this.weatherIndex + 1) % WEATHER_CYCLE.length;
        this.snapshot.weather = WEATHER_CYCLE[this.weatherIndex];
      }

      if (this.snapshot.weather === 'storm') {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          this.lightningFlash = 1.0;
          this.lightningCooldown = 7 + Math.random() * 11;
          this.audio.playThunder();
        }
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.6);
      }

      if (this.wantedLevel > 0) {
        this.wantedDecayTimer -= dt;
        if (this.wantedDecayTimer <= 0) {
          this.wantedLevel = Math.max(0, this.wantedLevel - 1);
          this.wantedDecayTimer = 18;
        }
      }

      // Slow passive HP recovery when out of combat
      if (this.hitAnimTimer <= 0 && this.playerHp < 100) {
        this.playerHp = Math.min(100, this.playerHp + dt * 1.4);
      }
    }

    // Handle active Time Warp Transition
    let warpProgress = 0;
    if (this.warpState.active) {
      this.warpState.progress += dt / 1.15;
      warpProgress = this.warpState.progress;

      if (this.warpState.progress >= 0.5 && this.snapshot.era !== this.warpState.targetEra) {
        this.snapshot.era = this.warpState.targetEra;
        this.snapshot.weather =
          this.snapshot.era === 'past'
            ? 'clear'
            : this.snapshot.flags.LIGHTHOUSE_POWER_RESTORED
              ? 'mist'
              : 'rain';
        this.weatherIndex = Math.max(0, WEATHER_CYCLE.indexOf(this.snapshot.weather));
        this.scene.environment = this.snapshot.era === 'past' ? this.envMapPast : this.envMapPresent;
        this.world.applyWorldState(
          this.snapshot.era,
          this.snapshot.flags,
          this.snapshot.inventory,
          this.snapshot.clues,
        );
        const safeY = this.physics.getWalkableHeight(
          this.playerPos.x,
          this.playerPos.z,
          this.snapshot.era,
          this.snapshot.flags,
        );
        this.playerPos.y = Math.max(this.playerPos.y, safeY);
        this.callbacks.onEraSwitchEmit(this.snapshot.era);
        this.callbacks.onStateChange(this.getSnapshot());
      }

      this.camera.fov = 60 + Math.sin(Math.min(1, warpProgress) * Math.PI) * 16;
      this.camera.updateProjectionMatrix();

      if (this.warpState.progress >= 1.0) {
        this.warpState.active = false;
        this.camera.fov = 60;
        this.camera.updateProjectionMatrix();
        this.pushToast(
          this.snapshot.era === 'past'
            ? this.tMsg('Arrived in October 1996', 'ورود به اکتبر ۱۹۹۶')
            : this.tMsg('Arrived in 2026 Present', 'ورود به سال ۲۰۲۶'),
          this.snapshot.era === 'past'
            ? this.tMsg(
                'Notice the historic 1996 city: cobblestone avenues, intact clocktower, classic cars & warm street lanterns!',
                'شهر تاریخی ۱۹۹۶ را ببینید: خیابان‌های سنگفرش، برج ساعت سالم، خودروهای کلاسیک و چراغ‌های گرم!',
              )
            : this.tMsg('Timeline synchronized with 1996 history.', 'خط زمانی با تغییرات سال ۱۹۹۶ همگام‌سازی شد.'),
          'cyan',
        );
      }
    }

    // Update Real-Time Diurnal Traffic Density & Flow Speeds + Police Pursuit Cruisers
    const policeActive = this.wantedLevel > 0 && !this.currentInteriorId && this.screenMode === 'playing' && !this.paused;
    this.audio.updateSiren(policeActive, dt);

    this.trafficSim.update(
      dt,
      this.world.vehicles,
      this.activeVehicle,
      this.playerPos,
      this.snapshot.era,
      this.snapshot.timeOfDay,
      this.snapshot.weather,
      this.snapshot.flags,
      this.physics,
      policeActive,
    );

    for (let i = 0; i < this.world.vehicles.length; i++) {
      const v = this.world.vehicles[i];
      if (v === this.activeVehicle || v.era !== this.snapshot.era || v.activeInTraffic === false) continue;
      if (v.isAmbient && !(v.isPolice && policeActive)) continue;

      if (v.isPolice && policeActive) {
        // Police Cruiser actively pursues the player!
        const dx = this.playerPos.x - v.pos.x;
        const dz = this.playerPos.z - v.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 6.5) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - v.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.yaw += THREE.MathUtils.clamp(diff, -2.1 * dt, 2.1 * dt);
          v.speed = THREE.MathUtils.lerp(v.speed, dist > 18 ? 13.5 : 9.0, dt * 3);
        } else {
          v.speed *= Math.exp(-5 * dt);
        }
      } else if (Math.abs(v.speed) > 0.05) {
        // Coasting after a crash impulse
        v.speed *= Math.exp(-3.2 * dt);
      } else {
        v.speed = 0;
      }

      if (Math.abs(v.speed) > 0.05) {
        v.pos.x += Math.sin(v.yaw) * v.speed * dt;
        v.pos.z += Math.cos(v.yaw) * v.speed * dt;
        const col = this.physics.resolveHorizontal(v.pos, 1.35, this.snapshot.era, v.id);
        if (col.hit) v.speed *= 0.2;
        v.pos.y = this.physics.getWalkableHeight(v.pos.x, v.pos.z, this.snapshot.era, this.snapshot.flags) + 0.04;
        v.mesh.rotation.y = v.yaw;
        v.wheelSpin += (v.speed * dt) / Math.max(0.25, v.wheelRadius);
        const wGroups = v.mesh.userData.wheelSpinGroups as THREE.Group[] | undefined;
        if (wGroups) {
          for (let wi = 0; wi < wGroups.length; wi++) wGroups[wi].rotation.x = v.wheelSpin;
        }
      }
    }

    // Player or Vehicle Movement (only when playing & unpaused & no modal open)
    let animState: CharacterAnimState = 'idle';
    let speedNorm = 0;

    if (this.screenMode === 'playing' && !this.paused && !this.modalOpen && !this.warpState.active) {
      if (this.activeVehicle) {
        const car = this.activeVehicle;
        const throttleInput =
          (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
          (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) +
          this.touchDrive.throttle -
          this.touchMove.y;
        const steerInput =
          (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) -
          (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) +
          this.touchDrive.steer -
          this.touchMove.x;

        const throttle = THREE.MathUtils.clamp(throttleInput, -1, 1);
        const steerTarget = THREE.MathUtils.clamp(steerInput, -1, 1) * 0.56;
        car.steerAngle += (steerTarget - car.steerAngle) * (1 - Math.exp(-9 * dt));

        if (throttle > 0.05) {
          car.speed += throttle * 21.0 * dt;
        } else if (throttle < -0.05) {
          car.speed += throttle * (car.speed > 0.5 ? 32.0 : 12.5) * dt;
        } else {
          car.speed *= Math.exp(-2.6 * dt);
        }
        car.speed = THREE.MathUtils.clamp(car.speed, -10.5, 34.0);
        if (Math.abs(car.speed) < 0.04 && Math.abs(throttle) < 0.05) car.speed = 0;

        if (Math.abs(car.speed) > 0.2) {
          const turnFactor = Math.min(1, Math.abs(car.speed) / 4.2);
          car.yaw += car.steerAngle * (car.speed >= 0 ? 1 : -1) * 2.25 * turnFactor * dt;
        }

        const prevX = car.pos.x;
        const prevZ = car.pos.z;
        car.pos.x += Math.sin(car.yaw) * car.speed * dt;
        car.pos.z += Math.cos(car.yaw) * car.speed * dt;
        const col = this.physics.resolveHorizontal(car.pos, 1.38, this.snapshot.era, car.id);

        if (col.hit && Math.abs(car.speed) > 2.8) {
          const impactNorm = Math.min(1, Math.abs(car.speed) / 18);
          this.audio.playCrashImpact(impactNorm);
          if (!this.settings.reducedShake) {
            this.shakeStrength = Math.max(this.shakeStrength, impactNorm * 0.42);
          }
          if (col.hitVehicleId) {
            const other = this.world.vehicles.find((v) => v.id === col.hitVehicleId);
            if (other) {
              other.speed = car.speed * 0.62;
              other.yaw = car.yaw;
              if (other.isPolice) {
                this.wantedLevel = Math.min(4, Math.max(1, this.wantedLevel + 1));
                this.wantedDecayTimer = 25;
              }
            }
          }
          car.speed *= -0.25;
        } else {
          const actualMove = Math.hypot(car.pos.x - prevX, car.pos.z - prevZ);
          const expectedMove = Math.abs(car.speed) * dt;
          if (expectedMove > 0.02 && actualMove < expectedMove * 0.45) {
            car.speed *= 0.45;
          }
        }

        // 4-Wheel Terrain & Ramp Sampling for Realistic Slope Pitch, Roll, Jumping & Falling Physics!
        const sinY = Math.sin(car.yaw);
        const cosY = Math.cos(car.yaw);
        const fZ = (car.mesh.userData.frontAxleZ as number) || 1.35;
        const rZ = (car.mesh.userData.rearAxleZ as number) || -1.35;
        const tW = car.halfW * 0.82;

        const hFL = this.physics.getWalkableHeight(car.pos.x + tW * cosY + fZ * sinY, car.pos.z - tW * sinY + fZ * cosY, this.snapshot.era, this.snapshot.flags);
        const hFR = this.physics.getWalkableHeight(car.pos.x - tW * cosY + fZ * sinY, car.pos.z + tW * sinY + fZ * cosY, this.snapshot.era, this.snapshot.flags);
        const hRL = this.physics.getWalkableHeight(car.pos.x + tW * cosY + rZ * sinY, car.pos.z - tW * sinY + rZ * cosY, this.snapshot.era, this.snapshot.flags);
        const hRR = this.physics.getWalkableHeight(car.pos.x - tW * cosY + rZ * sinY, car.pos.z + tW * sinY + rZ * cosY, this.snapshot.era, this.snapshot.flags);

        const targetGroundY = (hFL + hFR + hRL + hRR) * 0.25 + 0.04;
        const groundClimbRate = (targetGroundY - this.prevGroundY) / Math.max(0.005, dt);
        this.prevGroundY = targetGroundY;

        car.velY -= 22.0 * dt;
        car.pos.y += car.velY * dt;

        if (car.pos.y <= targetGroundY + 0.03) {
          if (car.velY < -4.2) {
            this.audio.playCrashImpact(Math.min(1, Math.abs(car.velY) / 14));
            if (!this.settings.reducedShake) {
              this.shakeStrength = Math.max(this.shakeStrength, 0.28);
            }
          }
          car.pos.y = targetGroundY;
          car.velY = Math.max(0, Math.min(10, groundClimbRate * 0.72));

          const frontAvg = (hFL + hFR) * 0.5;
          const rearAvg = (hRL + hRR) * 0.5;
          const leftAvg = (hFL + hRL) * 0.5;
          const rightAvg = (hFR + hRR) * 0.5;
          // Three.js rotation.x negative tilts nose UP (+Z lifts up)
          const targetPitch = THREE.MathUtils.clamp(-Math.atan2(frontAvg - rearAvg, fZ - rZ), -0.55, 0.55);
          const targetRoll = THREE.MathUtils.clamp(-Math.atan2(leftAvg - rightAvg, tW * 2), -0.35, 0.35);
          car.pitch += (targetPitch - car.pitch) * (1 - Math.exp(-12 * dt));
          car.roll += (targetRoll - car.roll) * (1 - Math.exp(-12 * dt));
        } else {
          // Airborne: pitch gradually tilts slightly nose-down in freefall
          car.pitch += (0.12 - car.pitch) * dt * 1.4;
          car.roll *= Math.exp(-3 * dt);
        }

        car.mesh.rotation.order = 'YXZ';
        car.mesh.rotation.set(car.pitch, car.yaw, car.roll);

        // Car-to-pedestrian impact physics
        if (Math.abs(car.speed) > 3.2) {
          const hitPed = this.crowd.findNearestTarget(car.pos.x, car.pos.z, this.snapshot.era, 1.75);
          if (hitPed) {
            const pdx = hitPed.pos.x - car.pos.x;
            const pdz = hitPed.pos.z - car.pos.z;
            const pd = Math.hypot(pdx, pdz) || 1;
            this.crowd.damagePedestrian(hitPed, 100, pdx / pd, pdz / pd, Math.min(10, Math.abs(car.speed) * 0.75));
            this.audio.playCrashImpact(0.5);
            this.wantedLevel = Math.min(4, Math.max(1, this.wantedLevel + 1));
            this.wantedDecayTimer = 25;
          }
        }

        // Animate spinning tires, front steering knuckles & interior steering wheel
        car.wheelSpin += (car.speed * dt) / Math.max(0.25, car.wheelRadius);
        const wheelSpinGroups = car.mesh.userData.wheelSpinGroups as THREE.Group[] | undefined;
        const frontSteerPivots = car.mesh.userData.frontSteerPivots as THREE.Group[] | undefined;
        const wheelPivot = car.mesh.userData.steeringWheelPivot as THREE.Group | undefined;
        if (wheelSpinGroups) {
          for (let i = 0; i < wheelSpinGroups.length; i++) {
            wheelSpinGroups[i].rotation.x = car.wheelSpin;
          }
        }
        if (frontSteerPivots) {
          for (let i = 0; i < frontSteerPivots.length; i++) {
            frontSteerPivots[i].rotation.y = car.steerAngle * 0.65;
          }
        }
        if (wheelPivot) {
          wheelPivot.rotation.z = -car.steerAngle * 2.1;
        }

        // Position visible player driver rig inside car's driver seat!
        car.mesh.updateMatrixWorld(true);
        const seatAnchor = car.mesh.userData.driverSeatAnchor as THREE.Object3D | undefined;
        if (seatAnchor) {
          seatAnchor.getWorldPosition(this._vecA);
          this.playerRig.root.position.copy(this._vecA);
          this.playerRig.root.quaternion.copy(car.mesh.quaternion);
          this.playerRig.setHeadVisible(this.vehicleCameraMode !== 'cockpit');
          this.playerRig.updateAnimation(dt, 'drive', car.steerAngle, this.elapsed, true);
        }

        // Update Headlight SpotLights
        const hlPower = this.headlightsOn ? 3.8 : 0;
        this.headlightL.intensity = hlPower;
        this.headlightR.intensity = hlPower;
        if (hlPower > 0) {
          const noseZ = car.halfL - 0.12;
          this.headlightL.position.set(car.pos.x + 0.58 * cosY + noseZ * sinY, car.pos.y + 0.68, car.pos.z - 0.58 * sinY + noseZ * cosY);
          this.headlightR.position.set(car.pos.x - 0.58 * cosY + noseZ * sinY, car.pos.y + 0.68, car.pos.z + 0.58 * sinY + noseZ * cosY);
          this.headlightL.target.position.set(this.headlightL.position.x + sinY * 18, car.pos.y - 0.35 - Math.sin(car.pitch) * 12, this.headlightL.position.z + cosY * 18);
          this.headlightR.target.position.set(this.headlightR.position.x + sinY * 18, car.pos.y - 0.35 - Math.sin(car.pitch) * 12, this.headlightR.position.z + cosY * 18);
          this.headlightL.target.updateMatrixWorld();
          this.headlightR.target.updateMatrixWorld();
        }

        this.playerPos.copy(car.pos);
        this.playerYaw = car.yaw;
        this.audio.updateVehicleAudio(true, car.speed);

        this.callbacks.onMoveEmit(
          this.playerPos.x,
          this.playerPos.y,
          this.playerPos.z,
          this.playerYaw,
          'idle',
          this.snapshot.era,
        );
      } else {
        this.headlightL.intensity = 0;
        this.headlightR.intensity = 0;
        this.audio.updateVehicleAudio(false, 0);

        let inX = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
        let inZ = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);

        inX += this.touchMove.x;
        inZ += -this.touchMove.y;

        const mag = Math.hypot(inX, inZ);
        if (mag > 1) {
          inX /= mag;
          inZ /= mag;
        }

        const isRunning = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchRun);
        const maxSpeed = isRunning ? 9.2 : 4.8;

        let targetVx = 0;
        let targetVz = 0;

        if (mag > 0.08) {
          const forwardX = -Math.sin(this.camYaw);
          const forwardZ = -Math.cos(this.camYaw);
          const rightX = Math.cos(this.camYaw);
          const rightZ = -Math.sin(this.camYaw);

          const dirX = forwardX * inZ + rightX * inX;
          const dirZ = forwardZ * inZ + rightZ * inX;
          const len = Math.hypot(dirX, dirZ) || 1;
          const nx = dirX / len;
          const nz = dirZ / len;

          targetVx = nx * maxSpeed * Math.min(1, mag);
          targetVz = nz * maxSpeed * Math.min(1, mag);

          const targetYaw = Math.atan2(nx, nz);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * (1 - Math.exp(-11 * dt));
        }

        // Smooth human acceleration / deceleration inertia
        const accel = mag > 0.08 ? 11.5 : 14.0;
        const damp = 1 - Math.exp(-accel * dt);
        this.playerVelX += (targetVx - this.playerVelX) * damp;
        this.playerVelZ += (targetVz - this.playerVelZ) * damp;

        this.playerPos.x += this.playerVelX * dt;
        this.playerPos.z += this.playerVelZ * dt;

        const currentHorizSpeed = Math.hypot(this.playerVelX, this.playerVelZ);
        if (currentHorizSpeed > 0.35) {
          animState = currentHorizSpeed > 6.3 ? 'run' : 'walk';
          speedNorm = Math.min(1.45, currentHorizSpeed / 5.2);

          if (this.grounded) {
            this.stepAccum += dt * (currentHorizSpeed > 6.3 ? 3.1 : 1.95);
            if (this.stepAccum >= 1.0) {
              this.stepAccum = 0;
              const surface = this.currentInteriorId
                ? BUILDING_INTERIOR_DEFS[this.currentInteriorId].floorMaterialSurface
                : isOnWalkingPath(this.playerPos.x, this.playerPos.z)
                  ? 'stone'
                  : this.playerPos.y < 1.3
                    ? 'sand'
                    : 'grass';
              this.audio.playFootstep(surface);
            }
          }
        }

        // Jump with coyote time & input buffer
        this.coyoteTimer = this.grounded ? 0.12 : Math.max(0, this.coyoteTimer - dt);
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
          this.playerVelY = 7.4;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.audio.playMechanicalClick(0.75);
        }

        // Gravity
        this.playerVelY -= 19.5 * dt;
        this.playerPos.y += this.playerVelY * dt;

        // Collisions (buildings, trees & solid OBB cars!) & Ground snapping
        this.physics.resolveHorizontal(this.playerPos, 0.42, this.snapshot.era);
        const walkableY = this.physics.getWalkableHeight(
          this.playerPos.x,
          this.playerPos.z,
          this.snapshot.era,
          this.snapshot.flags,
        );

        if (this.playerPos.y <= walkableY) {
          this.playerPos.y = walkableY;
          this.playerVelY = 0;
          this.grounded = true;
        } else {
          this.grounded = false;
          animState = 'jump';
        }

        if (this.interactAnimTimer > 0) {
          this.interactAnimTimer -= dt;
          animState = 'interact';
        }
        if (this.hitAnimTimer > 0) {
          this.hitAnimTimer -= dt;
          animState = 'hit';
        }
        if (this.punchAnimTimer > 0) {
          this.punchAnimTimer -= dt;
          animState = 'punch';
        }

        this.callbacks.onMoveEmit(
          this.playerPos.x,
          this.playerPos.y,
          this.playerPos.z,
          this.playerYaw,
          animState === 'punch' || animState === 'hit' ? 'interact' : animState,
          this.snapshot.era,
        );
      }
    } else {
      this.audio.updateVehicleAudio(false, 0);
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
    }

    const objectiveGuide = computeObjectiveGuide(
      this.snapshot.flags,
      this.snapshot.clues,
      this.snapshot.inventory,
      this.snapshot.era,
    );

    if (!this.activeVehicle) {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);
      this.playerRig.setHeadVisible(true);
      this.playerRig.updateAnimation(dt, animState, speedNorm, this.elapsed, this.grounded);
    }

    // Update Living City Crowd + Story NPCs + World Dynamic Props
    this.crowd.update(
      dt,
      this.elapsed,
      this.snapshot.era,
      this.playerPos,
      Boolean(this.activeVehicle),
      Boolean(this.currentInteriorId),
      this.physics,
      this.snapshot.flags,
      (_ped, dmg) => {
        this.playerHp = Math.max(0, this.playerHp - dmg);
        this.hitAnimTimer = 0.28;
        this.audio.playPunchHit(false);
        if (!this.settings.reducedShake) this.shakeStrength = Math.max(this.shakeStrength, 0.22);
        if (this.playerHp <= 0) {
          this.playerHp = 100;
          this.wantedLevel = 0;
          this.playerPos.set(LANDMARKS.PLAYER_SPAWN.x, getTerrainHeight(LANDMARKS.PLAYER_SPAWN.x, LANDMARKS.PLAYER_SPAWN.z, this.snapshot.flags), LANDMARKS.PLAYER_SPAWN.z);
          this.pushToast(
            this.tMsg('Knocked Out — Revived at Plaza', 'بیهوش شدید — بازگشت به میدان مرکزی'),
            this.tMsg('Your HP has been restored and Wanted stars cleared.', 'سلامتی شما بازیابی و تعقیب پلیس لغو شد.'),
            'amber',
          );
        }
      },
    );

    // Live GPS Route Progress, Rerouting & Arrival Check
    if (this.activeNavRoute) {
      const navPos = this.currentInteriorId ? this.outdoorReturnPos : this.playerPos;
      const distToDest = Math.hypot(
        this.activeNavRoute.destX - navPos.x,
        this.activeNavRoute.destZ - navPos.z,
      );
      if (!this.currentInteriorId && distToDest < 10.5) {
        const arrivedName = this.settings.language === 'fa'
          ? this.activeNavRoute.destNameFa
          : this.activeNavRoute.destName;
        this.activeNavRoute = null;
        this.audio.playMechanicalClick(1.15);
        this.pushToast(
          this.tMsg('Arrived at Destination', 'به مقصد رسیدید!'),
          arrivedName,
          'emerald',
        );
      } else {
        this.navUpdateTimer += dt;
        if (this.navUpdateTimer >= 0.16) {
          this.navUpdateTimer = 0;
          const res = updateLiveNavigationProgress(this.activeNavRoute, navPos.x, navPos.z);
          if (res.offRoute) {
            this.activeNavRoute = findQazvinRoute(
              navPos.x,
              navPos.z,
              this.activeNavRoute.destX,
              this.activeNavRoute.destZ,
              this.activeNavRoute.destName,
              this.activeNavRoute.destNameFa,
            );
          } else {
            this.activeNavRoute = res.updated;
          }
        }
      }
    }

    updateNpcInstances(this.npcs, dt, this.elapsed, this.snapshot.era, this.playerPos, this.snapshot.flags);
    this.world.updateDynamic(
      dt,
      this.elapsed,
      this.snapshot.era,
      this.snapshot.timeOfDay,
      this.snapshot.weather,
      this.snapshot.flags,
      this.playerPos,
      warpProgress,
      objectiveGuide,
      this.currentInteriorId,
      this.lightningFlash,
      policeActive,
      this.activeNavRoute,
    );

    // Tick multiplayer simulation if active
    this.callbacks.onTickNetwork?.(dt, this.snapshot.era, this.snapshot.flags);
    this.updateRemotePlayerRigs(dt);

    // Update ambient weather audio & procedural club music
    this.audio.updateEnvironment(this.snapshot.weather, windStrength, 95, Boolean(this.currentInteriorId));
    this.audio.updateClubMusic(this.currentInteriorId === 'club' && !this.paused, dt);

    // Camera positioning (Title Screen skyline pan vs Driving Cockpit / Auto-Follow Chase vs 3rd-person orbit)
    if (this.screenMode === 'title') {
      const orbitA = this.elapsed * 0.065;
      const cx = 18 + Math.cos(orbitA) * 96;
      const cz = -18 + Math.sin(orbitA) * 86;
      this.camera.position.set(cx, 42 + Math.sin(this.elapsed * 0.16) * 5, cz);
      this.camera.lookAt(12, 8, -12);
    } else if (this.activeVehicle && this.vehicleCameraMode === 'cockpit') {
      const car = this.activeVehicle;
      car.mesh.updateMatrixWorld(true);
      const camLocal = (car.mesh.userData.cockpitCamLocal as THREE.Vector3) || new THREE.Vector3(0.36, 1.24, 0.08);
      this._vecA.copy(camLocal).applyMatrix4(car.mesh.matrixWorld);
      this._vecB.set(camLocal.x, camLocal.y - 0.06, 12.0).applyMatrix4(car.mesh.matrixWorld);
      this.camera.position.copy(this._vecA);
      if (this.shakeStrength > 0.001) {
        this.shakeStrength *= Math.exp(-5 * dt);
        this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength * 0.35;
        this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength * 0.35;
      }
      this.camera.lookAt(this._vecB);
    } else {
      if (this.activeVehicle) {
        // Auto-follow behind the car unless user temporarily peeks with mouse/touch
        if (this.camManualOverrideTimer <= 0 || Math.abs(this.activeVehicle.speed) > 1.2) {
          const targetCamYaw = this.activeVehicle.yaw + Math.PI;
          let diff = targetCamYaw - this.camYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const followRate = this.camManualOverrideTimer <= 0 ? 5.2 : 1.8;
          this.camYaw += diff * (1 - Math.exp(-followRate * dt));
          this.camPitch += (0.26 - this.camPitch) * (1 - Math.exp(-3.5 * dt));
        }
        const desiredCarDist = this.vehicleCameraMode === 'far' ? 10.2 : 6.8;
        this.camDist += (desiredCarDist - this.camDist) * (1 - Math.exp(-6 * dt));
      }

      const lookHeight = this.activeVehicle ? 1.45 : 1.55;
      const targetLook = this._vecA.set(this.playerPos.x, this.playerPos.y + lookHeight, this.playerPos.z);
      const effectiveDist = this.currentInteriorId ? Math.min(this.camDist, 4.8) : this.camDist;
      const horizD = Math.cos(this.camPitch) * effectiveDist;
      const vertD = Math.sin(this.camPitch) * effectiveDist;
      const desiredCam = this._vecB.set(
        targetLook.x + Math.sin(this.camYaw) * horizD,
        targetLook.y + vertD,
        targetLook.z + Math.cos(this.camYaw) * horizD,
      );

      const safeCam = this.physics.clampCameraPosition(
        targetLook,
        desiredCam,
        this.snapshot.era,
        this.snapshot.flags,
      );

      const camDamp = 1 - Math.exp(-14 * dt);
      this.camCurrentPos.lerp(safeCam, camDamp);
      this.camCurrentLook.lerp(targetLook, camDamp);

      if (this.shakeStrength > 0.001) {
        this.shakeStrength *= Math.exp(-5 * dt);
        this._vecC.set(
          (Math.random() - 0.5) * this.shakeStrength,
          (Math.random() - 0.5) * this.shakeStrength,
          (Math.random() - 0.5) * this.shakeStrength,
        );
        this.camera.position.copy(this.camCurrentPos).add(this._vecC);
      } else {
        this.camera.position.copy(this.camCurrentPos);
      }
      this.camera.lookAt(this.camCurrentLook);
    }

    // Update coordinate-driven 3D spatial audio after camera listener transform is finalized
    const vehLen = this.world.vehicles.length;
    if (this.spatialVehiclesBuf.length !== vehLen) {
      this.spatialVehiclesBuf.length = 0;
      for (let i = 0; i < vehLen; i++) {
        const v = this.world.vehicles[i];
        this.spatialVehiclesBuf.push({
          x: v.pos.x,
          y: v.pos.y,
          z: v.pos.z,
          speed: v.activeInTraffic === false ? 0 : v.speed,
          era: v.era,
          isAmbient: v.isAmbient,
        });
      }
    } else {
      for (let i = 0; i < vehLen; i++) {
        const v = this.world.vehicles[i];
        const dst = this.spatialVehiclesBuf[i];
        dst.x = v.pos.x;
        dst.y = v.pos.y;
        dst.z = v.pos.z;
        dst.speed = v.activeInTraffic === false ? 0 : v.speed;
        dst.era = v.era;
        dst.isAmbient = v.isAmbient;
      }
    }

    let crowdIdx = 0;
    const peds = this.crowd.pedestrians;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.era !== this.snapshot.era || p.state === 'knockdown') continue;
      if (crowdIdx < this.spatialCrowdBuf.length) {
        const dst = this.spatialCrowdBuf[crowdIdx];
        dst.x = p.pos.x;
        dst.y = p.pos.y;
        dst.z = p.pos.z;
      } else {
        this.spatialCrowdBuf.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z });
      }
      crowdIdx++;
    }
    this.spatialCrowdBuf.length = crowdIdx;

    if (this.currentInteriorId) {
      this._spatialPlayerPos.set(this.outdoorReturnPos.x, this.outdoorReturnPos.y, this.outdoorReturnPos.z);
    } else {
      this._spatialPlayerPos.copy(this.playerPos);
    }

    this.camera.updateMatrixWorld();
    this.audio.updateSpatial(dt, {
      playerPos: this._spatialPlayerPos,
      camera: this.camera,
      era: this.snapshot.era,
      timeOfDay: this.snapshot.timeOfDay,
      weather: this.snapshot.weather,
      windStrength,
      flags: this.snapshot.flags,
      isIndoors: Boolean(this.currentInteriorId),
      inVehicle: Boolean(this.activeVehicle),
      vehicles: this.spatialVehiclesBuf,
      crowdPositions: this.spatialCrowdBuf,
    });

    // Throttled HUD updates (~12Hz so React never stalls 60fps Three.js loop)
    if (rawDt > 0) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length > 20) this.fpsSamples.shift();
    }
    this.hudTimer += dt;
    if (this.hudTimer >= 0.085) {
      this.hudTimer = 0;
      const avgFps =
        this.fpsSamples.length > 0
          ? Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length)
          : 60;

      const nearCar = this.findNearestVehicle();
      const nearPed = !this.activeVehicle && !this.currentInteriorId
        ? this.crowd.findNearestTarget(this.playerPos.x, this.playerPos.z, this.snapshot.era, 2.5)
        : null;
      const interiorDef = this.currentInteriorId ? BUILDING_INTERIOR_DEFS[this.currentInteriorId] : null;
      const hudPos = this.currentInteriorId ? this.outdoorReturnPos : this.playerPos;

      this.callbacks.onHudUpdate({
        era: this.snapshot.era,
        timeOfDay: this.snapshot.timeOfDay,
        weather: this.snapshot.weather,
        temporalEnergy: Math.round(this.snapshot.temporalEnergy),
        playerHp: Math.round(this.playerHp),
        wantedLevel: this.wantedLevel,
        nearAnchor: this.findNearestAnchor(),
        nearInteractable: this.findNearestInteractable(),
        nearVehicle: nearCar ? { id: nearCar.id, label: nearCar.label, labelFa: nearCar.labelFa } : null,
        nearPedestrian: nearPed
          ? {
              id: nearPed.id,
              name: nearPed.name,
              nameFa: nearPed.nameFa,
              hp: nearPed.hp,
              hostile: nearPed.state === 'fight',
            }
          : null,
        inVehicle: Boolean(this.activeVehicle),
        vehicleSpeedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0,
        vehicleCameraMode: this.vehicleCameraMode,
        headlightsOn: this.headlightsOn,
        currentInterior: interiorDef ? { id: interiorDef.id, name: interiorDef.name, nameFa: interiorDef.nameFa } : null,
        playerPos: {
          x: hudPos.x,
          y: hudPos.y,
          z: hudPos.z,
          yaw: this.currentInteriorId ? this.outdoorReturnPos.yaw : this.playerYaw,
        },
        fps: avgFps,
        objectiveGuide,
        navigationRoute: this.activeNavRoute,
        pointerLocked: this.pointerLocked,
        scannerReadings: this.computeScannerReadings(),
        mapVehicles: this.world.vehicles
          .filter((v) => v.era === this.snapshot.era && v.activeInTraffic !== false)
          .map((v) => ({
            id: v.id,
            x: v.pos.x,
            z: v.pos.z,
            yaw: v.yaw,
            isPolice: v.isPolice,
          })),
        toastQueue: this.toasts,
      });
    }
  }

  private updateRemotePlayerRigs(dt: number) {
    const activeIds = new Set(this.remoteStates.map((p) => p.id));

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.remoteRigs.delete(id);
      }
    }

    for (const rp of this.remoteStates) {
      let rig = this.remoteRigs.get(rp.id);
      if (!rig) {
        rig = createProceduralCharacter(
          {
            coatColor: rp.color || '#d97706',
            pantsColor: '#1f2937',
            hairColor: '#1e1b18',
            accentColor: '#38bdf8',
          },
          this.textures.fabricNormal,
        );
        this.scene.add(rig.root);
        this.remoteRigs.set(rp.id, rig);
      }

      const sameEra = rp.era === this.snapshot.era;
      rig.setGhostMode(!sameEra, rp.era === 'past' ? '#f59e0b' : '#22d3ee');

      const k = 1 - Math.exp(-12 * dt);
      rig.root.position.x = THREE.MathUtils.lerp(rig.root.position.x, rp.x, k);
      rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, rp.y, k);
      rig.root.position.z = THREE.MathUtils.lerp(rig.root.position.z, rp.z, k);
      rig.root.rotation.y = THREE.MathUtils.lerp(rig.root.rotation.y, rp.yaw, k);
      rig.updateAnimation(dt, rp.anim, 0.85, this.elapsed, true);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('mouseleave', this.onMouseLeave);
    window.removeEventListener('mousemove', this.onMouseMove);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('touchcancel', this.onTouchEnd);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.playerRig.dispose();
    this.npcs.forEach((n) => n.rig.dispose());
    this.crowd.dispose(this.scene);
    for (const rig of this.remoteRigs.values()) rig.dispose();
    this.world.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envMapPast.dispose();
    this.envMapPresent.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}
