export type Era = 'past' | 'present';

export type Language = 'en' | 'fa';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type MultiplayerMode = 'solo' | 'local_sim' | 'online_ws';

export type WeatherState = 'clear' | 'mist' | 'rain' | 'storm' | 'snow';

export type VehicleCameraMode = 'chase' | 'far' | 'cockpit';

export type ScreenMode = 'title' | 'playing';

export type BuildingInteriorId = 'house' | 'cafe' | 'bank' | 'office' | 'club';

export type TimelineFlagKey =
  | 'BRIDGE_REPAIRED'
  | 'WATER_CHANNEL_DIVERTED'
  | 'HOUSE_STORM_SHUTTERED'
  | 'LIGHTHOUSE_POWER_RESTORED'
  | 'LIGHTHOUSE_RESONANCE_MODE'
  | 'CHRONO_BEACON_MOVED'
  | 'REGULATOR_ALIGNED'
  | 'PRISM_INSTALLED'
  | 'STRONGBOX_OPENED'
  | 'FACILITY_UNLOCKED';

export type TimelineFlags = Record<TimelineFlagKey, boolean>;

export interface InventoryItem {
  id: string;
  name: string;
  nameFa: string;
  category: 'device' | 'component' | 'document' | 'tool' | 'relic';
  eraOrigin: Era | 'timeless';
  description: string;
  descriptionFa: string;
  inspectVisual?: 'photo_1994' | 'blueprint_fresnel' | 'ledger_cipher' | 'facility_seal' | 'device_schematic';
  inspectCaption?: string;
  inspectCaptionFa?: string;
}

export interface ClueEntry {
  id: string;
  title: string;
  titleFa: string;
  eraFound: Era;
  location: string;
  locationFa: string;
  summary: string;
  summaryFa: string;
  puzzleHint?: string;
  puzzleHintFa?: string;
}

export interface DecisionRecord {
  id: string;
  timestamp: number;
  era: Era;
  actor: string;
  title: string;
  titleFa?: string;
  summary: string;
  summaryFa?: string;
  consequences: string[];
  consequencesFa?: string[];
}

export interface QuestStage {
  id: string;
  title: string;
  titleFa: string;
  description: string;
  descriptionFa: string;
  completed: boolean;
}

export interface MissionDef {
  id: string;
  title: string;
  titleFa: string;
  isMain: boolean;
  status: 'active' | 'completed' | 'upcoming';
  summary: string;
  summaryFa: string;
  stages: QuestStage[];
}

export interface InteractableDef {
  id: string;
  name: string;
  nameFa: string;
  hint: string;
  hintFa: string;
  x: number;
  z: number;
  radius: number;
  era: Era | 'both';
  type:
    | 'anchor'
    | 'pickup'
    | 'mechanism'
    | 'clue'
    | 'puzzle'
    | 'npc'
    | 'door'
    | 'interior_door'
    | 'interior_station';
  requiresFlag?: TimelineFlagKey;
  hiddenIfFlag?: TimelineFlagKey;
}

export interface NpcDialogueChoice {
  label: string;
  nextNodeId?: string;
  action?: 'give_item' | 'give_clue' | 'close';
  payload?: string;
}

export interface NpcDialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  choices: NpcDialogueChoice[];
}

export interface NpcDef {
  id: string;
  name: string;
  nameFa: string;
  role: string;
  roleFa: string;
  era: Era;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  color: string;
  hairColor: string;
  accentColor: string;
  linkedNpcId?: string;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  color: string;
  era: Era;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: 'idle' | 'walk' | 'run' | 'jump' | 'interact';
  isSimulated?: boolean;
  statusText?: string;
}

export interface AudioSettings {
  master: number;
  ambience: number;
  sfx: number;
  muted: boolean;
}

export interface GameSettings {
  language: Language;
  quality: GraphicsQuality;
  resolutionScale: number;
  mouseSensitivity: number;
  invertY: boolean;
  showTouchControls: 'auto' | 'always' | 'never';
  reducedShake: boolean;
  highContrastHud: boolean;
  dayCycleSpeed: number;
  audio: AudioSettings;
}

export interface WorldSnapshot {
  era: Era;
  timeOfDay: number; // 0..24 hours
  weather: WeatherState;
  temporalEnergy: number; // 0..100
  playerPos: { x: number; y: number; z: number; yaw: number };
  flags: TimelineFlags;
  inventory: string[];
  clues: string[];
  decisions: DecisionRecord[];
  unlockedLocations: string[];
  missionStage: number;
  npcMemories: Record<string, string[]>;
}

export interface ObjectiveGuide {
  stepNumber: number;
  totalSteps: number;
  textEn: string;
  textFa: string;
  subHintEn: string;
  subHintFa: string;
  targetX: number;
  targetZ: number;
  targetEra: Era | 'both';
}

export type NavigationTurnDirection = 'straight' | 'left' | 'right' | 'uturn' | 'arrive';

export interface ActiveNavigationRoute {
  destX: number;
  destZ: number;
  destName: string;
  destNameFa: string;
  points: Array<[number, number]>;
  remainingDistanceMeters: number;
  nextTurn: {
    direction: NavigationTurnDirection;
    distToTurn: number;
    streetName: string;
  };
}

export interface HudState {
  era: Era;
  timeOfDay: number;
  weather: WeatherState;
  temporalEnergy: number;
  playerHp: number;
  wantedLevel: number;
  nearAnchor: { id: string; name: string; nameFa: string; distance: number } | null;
  nearInteractable: { id: string; name: string; nameFa: string; hint: string; hintFa: string; type: string } | null;
  nearVehicle: { id: string; label: string; labelFa: string } | null;
  nearPedestrian: { id: string; name: string; nameFa: string; hp: number; hostile: boolean } | null;
  inVehicle: boolean;
  vehicleSpeedKmh: number;
  vehicleCameraMode: VehicleCameraMode;
  headlightsOn: boolean;
  currentInterior: { id: BuildingInteriorId; name: string; nameFa: string } | null;
  playerPos: { x: number; y: number; z: number; yaw: number };
  fps: number;
  objectiveGuide: ObjectiveGuide;
  navigationRoute: ActiveNavigationRoute | null;
  pointerLocked: boolean;
  scannerReadings: Array<{
    id: string;
    label: string;
    labelFa: string;
    distance: number;
    bearingDeg: number;
    era: Era | 'both';
    resolved: boolean;
  }>;
  mapVehicles: Array<{
    id: string;
    x: number;
    z: number;
    yaw: number;
    isPolice?: boolean;
  }>;
  toastQueue: Array<{ id: string; title: string; detail: string; tone: 'cyan' | 'amber' | 'emerald' }>;
}
