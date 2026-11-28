import * as THREE from 'three';
import type { Era, TimelineFlags, WeatherState } from '../types/game';
import { QAZVIN_PARKS, QAZVIN_WATERWAYS } from './qazvinGeoData';
import { getAlborzRidgeHeight, getNearestRoadInfo, getStreamDepth, isInPark, LANDMARKS } from './terrain';

export interface SpatialAudioContextInfo {
  playerPos: THREE.Vector3;
  camera: THREE.Camera;
  era: Era;
  timeOfDay: number;
  weather: WeatherState;
  windStrength: number;
  flags: TimelineFlags;
  isIndoors: boolean;
  inVehicle: boolean;
  vehicles: Array<{ x: number; y: number; z: number; speed: number; era: Era; isAmbient?: boolean }>;
  crowdPositions: Array<{ x: number; y: number; z: number }>;
}

interface MarketHub {
  id: string;
  x: number;
  z: number;
  radius: number;
  pastWeight: number;
  presentWeight: number;
}

const QAZVIN_MARKET_HUBS: MarketHub[] = [
  { id: 'sad_saltaneh', x: LANDMARKS.SAD_AL_SALTANEH.x, z: LANDMARKS.SAD_AL_SALTANEH.z, radius: 75, pastWeight: 1.0, presentWeight: 0.92 },
  { id: 'sabzeh_meydan', x: 0, z: 10, radius: 68, pastWeight: 0.85, presentWeight: 0.95 },
  { id: 'sepah_bazaar', x: -20, z: 75, radius: 64, pastWeight: 0.92, presentWeight: 0.82 },
  { id: 'khayyam_taleghani', x: 68, z: -26, radius: 74, pastWeight: 0.55, presentWeight: 1.0 },
  { id: 'ferdowsi_adl', x: 52, z: -135, radius: 66, pastWeight: 0.45, presentWeight: 0.85 },
  { id: 'jameh_courtyard', x: LANDMARKS.HARBOR_PIER.x, z: LANDMARKS.HARBOR_PIER.z, radius: 55, pastWeight: 0.7, presentWeight: 0.55 },
  { id: 'tehran_qadim', x: LANDMARKS.TEHRAN_QADIM_GATE.x, z: LANDMARKS.TEHRAN_QADIM_GATE.z, radius: 62, pastWeight: 0.65, presentWeight: 0.78 },
];

interface SpatialVoice {
  panner: PannerNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  secondaryFilter?: BiquadFilterNode;
  src: AudioBufferSourceNode;
  lfo?: OscillatorNode;
}

function createPanner(ctx: AudioContext, refDist: number, maxDist: number, rolloff = 1.2): PannerNode {
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = refDist;
  p.maxDistance = maxDist;
  p.rolloffFactor = rolloff;
  p.coneInnerAngle = 360;
  p.coneOuterAngle = 360;
  p.coneOuterGain = 1;
  return p;
}

function setPannerPos(panner: PannerNode, x: number, y: number, z: number, now: number) {
  if ('positionX' in panner) {
    panner.positionX.setTargetAtTime(x, now, 0.08);
    panner.positionY.setTargetAtTime(y, now, 0.08);
    panner.positionZ.setTargetAtTime(z, now, 0.08);
  } else {
    (panner as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(x, y, z);
  }
}

export class SpatialAudioManager {
  private ctx: AudioContext | null = null;
  private outputBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private active = false;

  // Ambient coordinate-driven non-directional city traffic bed
  private cityTrafficBedGain: GainNode | null = null;
  private cityTrafficBedFilter: BiquadFilterNode | null = null;

  // 2 3D-panned moving vehicle traffic pass-by voices
  private carPassVoices: SpatialVoice[] = [];

  // 2 3D-panned market / bazaar chatter formant voices
  private marketVoices: SpatialVoice[] = [];
  private marketFormantOscs: OscillatorNode[] = [];

  // 3D-panned chenar tree foliage rustle & Alborz mountain ridge wind
  private treeWindVoice: SpatialVoice | null = null;
  private ridgeWindGain: GainNode | null = null;
  private ridgeWindFilter: BiquadFilterNode | null = null;

  // 3D-panned Arnazak river / qanat stream water voice
  private riverVoice: SpatialVoice | null = null;

  // Reusable math & spatial query throttling (zero GC in per-frame tick)
  private readonly _camPos = new THREE.Vector3();
  private readonly _camFwd = new THREE.Vector3();
  private readonly _camUp = new THREE.Vector3();
  private queryTimer = 0;
  private birdTimer = 3.5;

  private cachedRoadTrafficWeight = 0.3;
  private cachedTreeTarget = { x: 0, z: 12, strength: 0.25 };
  private cachedRiverTarget = { x: -245, z: -40, strength: 0 };
  private cachedRidgeWeight = 0;
  private cachedMarketTargets: Array<{ x: number; z: number; weight: number }> = [
    { x: 0, z: 10, weight: 0.2 },
    { x: -73, z: -44, weight: 0.15 },
  ];
  private cachedCarTargets: Array<{ x: number; y: number; z: number; speed: number; active: boolean }> = [
    { x: 0, y: 0, z: 0, speed: 0, active: false },
    { x: 0, y: 0, z: 0, speed: 0, active: false },
  ];

  public init(ctx: AudioContext, ambienceBus: GainNode, noiseBuffer: AudioBuffer) {
    if (this.active) return;
    this.ctx = ctx;
    this.outputBus = ambienceBus;
    this.noiseBuffer = noiseBuffer;

    // 1. City Boulevard Traffic Bed (distant tire rumble + urban hum)
    const bedSrc = ctx.createBufferSource();
    bedSrc.buffer = noiseBuffer;
    bedSrc.loop = true;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 260;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0;
    bedSrc.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(ambienceBus);
    bedSrc.start();
    this.cityTrafficBedFilter = bedFilter;
    this.cityTrafficBedGain = bedGain;

    // 2. Two 3D Spatial Passing Traffic Voices (HRTF PannerNodes locking onto closest moving cars)
    for (let i = 0; i < 2; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.playbackRate.value = i === 0 ? 1.0 : 0.92;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 180;
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = createPanner(ctx, 8, 85, 1.35);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(ambienceBus);
      src.start(0, i * 1.1);

      this.carPassVoices.push({ panner, gain, filter, src });
    }

    // 3. Two 3D Spatial Bazaar / Market Chatter Voices (vocal-bandpass pink noise + syllable cadence modulation)
    for (let i = 0; i < 2; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.playbackRate.value = i === 0 ? 1.06 : 0.94;

      const bpLow = ctx.createBiquadFilter();
      bpLow.type = 'bandpass';
      bpLow.frequency.value = i === 0 ? 640 : 880;
      bpLow.Q.value = 2.1;

      const bpHigh = ctx.createBiquadFilter();
      bpHigh.type = 'peaking';
      bpHigh.frequency.value = 1650;
      bpHigh.Q.value = 1.8;
      bpHigh.gain.value = 5.5;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      // Subtle speech-cadence amplitude modulation (3.2 - 4.4 Hz syllable murmur)
      const cadenceOsc = ctx.createOscillator();
      cadenceOsc.type = 'sine';
      cadenceOsc.frequency.value = i === 0 ? 3.4 : 4.3;
      const cadenceDepth = ctx.createGain();
      cadenceDepth.gain.value = 0.025;
      cadenceOsc.connect(cadenceDepth);
      cadenceDepth.connect(gain.gain);
      cadenceOsc.start();
      this.marketFormantOscs.push(cadenceOsc);

      const panner = createPanner(ctx, 12, 110, 1.15);
      src.connect(bpLow);
      bpLow.connect(bpHigh);
      bpHigh.connect(gain);
      gain.connect(panner);
      panner.connect(ambienceBus);
      src.start(0, i * 0.75);

      this.marketVoices.push({ panner, gain, filter: bpLow, secondaryFilter: bpHigh, src, lfo: cadenceOsc });
    }

    // 4. 3D Spatial Wind in Chenar Trees (crisp leafy rustle anchored to nearest park/grove)
    {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 1.15;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1550;
      filter.Q.value = 1.1;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.24;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 420;
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = createPanner(ctx, 10, 95, 1.1);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(ambienceBus);
      src.start(0, 0.4);

      this.treeWindVoice = { panner, gain, filter, src, lfo };
    }

    // 5. Alborz / Barajin Mountain Ridge Canyon Wind
    {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 0.78;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 2.6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ambienceBus);
      src.start(0, 1.3);
      this.ridgeWindFilter = filter;
      this.ridgeWindGain = gain;
    }

    // 6. 3D Spatial Arnazak River / Qanat Stream Water
    {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 1.25;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 780;
      filter.Q.value = 0.9;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 3.8;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 180;
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = createPanner(ctx, 6, 70, 1.45);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(ambienceBus);
      src.start(0, 2.0);

      this.riverVoice = { panner, gain, filter, src, lfo };
    }

    this.active = true;
  }

  public update(dt: number, muted: boolean, info: SpatialAudioContextInfo) {
    if (!this.active || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Sync Web Audio Listener 3D Position & Orientation with Active Camera
    info.camera.getWorldPosition(this._camPos);
    info.camera.getWorldDirection(this._camFwd);
    this._camUp.copy(info.camera.up).normalize();

    const listener = ctx.listener;
    if ('positionX' in listener) {
      listener.positionX.setTargetAtTime(this._camPos.x, now, 0.04);
      listener.positionY.setTargetAtTime(this._camPos.y, now, 0.04);
      listener.positionZ.setTargetAtTime(this._camPos.z, now, 0.04);
      listener.forwardX.setTargetAtTime(this._camFwd.x, now, 0.04);
      listener.forwardY.setTargetAtTime(this._camFwd.y, now, 0.04);
      listener.forwardZ.setTargetAtTime(this._camFwd.z, now, 0.04);
      listener.upX.setTargetAtTime(this._camUp.x, now, 0.04);
      listener.upY.setTargetAtTime(this._camUp.y, now, 0.04);
      listener.upZ.setTargetAtTime(this._camUp.z, now, 0.04);
    } else {
      const legacyListener = listener as unknown as {
        setPosition: (x: number, y: number, z: number) => void;
        setOrientation: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
      };
      legacyListener.setPosition(this._camPos.x, this._camPos.y, this._camPos.z);
      legacyListener.setOrientation(
        this._camFwd.x,
        this._camFwd.y,
        this._camFwd.z,
        this._camUp.x,
        this._camUp.y,
        this._camUp.z,
      );
    }

    if (muted) {
      this.silenceAll(now);
      return;
    }

    // 2. Throttle spatial scene lookups (~7Hz) while smoothly damping audio nodes
    this.queryTimer += dt;
    if (this.queryTimer >= 0.14) {
      this.queryTimer = 0;
      this.recomputeSpatialZones(info);
    }

    // Time-of-day activity curve (Qazvin streets & markets lively 08:00-22:30, quieter late night)
    const hr = info.timeOfDay;
    const daytimeFactor = hr >= 7 && hr <= 22 ? 1.0 : hr >= 5 && hr < 7 ? 0.55 : hr > 22 ? 0.45 : 0.25;
    const eraBusyFactor = info.era === 'present' ? 1.0 : 0.65;
    const indoorMuffle = info.isIndoors ? 0.14 : info.inVehicle ? 0.42 : 1.0;

    // A) Urban Boulevard Traffic Bed
    if (this.cityTrafficBedGain && this.cityTrafficBedFilter) {
      const targetBed = this.cachedRoadTrafficWeight * daytimeFactor * eraBusyFactor * indoorMuffle * 0.11;
      this.cityTrafficBedGain.gain.setTargetAtTime(targetBed, now, 0.35);
      this.cityTrafficBedFilter.frequency.setTargetAtTime(info.isIndoors ? 140 : 210 + this.cachedRoadTrafficWeight * 170, now, 0.35);
    }

    // B) 3D Passing Traffic Panners
    for (let i = 0; i < this.carPassVoices.length; i++) {
      const v = this.carPassVoices[i];
      const tgt = this.cachedCarTargets[i];
      if (!tgt.active || info.isIndoors) {
        v.gain.gain.setTargetAtTime(0, now, 0.18);
      } else {
        setPannerPos(v.panner, tgt.x, tgt.y + 0.6, tgt.z, now);
        const speedNorm = Math.min(1, Math.abs(tgt.speed) / 16);
        v.filter.frequency.setTargetAtTime(140 + speedNorm * 290, now, 0.1);
        v.gain.gain.setTargetAtTime((0.025 + speedNorm * 0.12) * (info.inVehicle ? 0.5 : 1.0), now, 0.12);
      }
    }

    // C) 3D Distant Market & Bazaar Chatter
    const weatherCrowdDamp = info.weather === 'storm' ? 0.35 : info.weather === 'rain' ? 0.6 : info.weather === 'snow' ? 0.65 : 1.0;
    for (let i = 0; i < this.marketVoices.length; i++) {
      const mv = this.marketVoices[i];
      const tgt = this.cachedMarketTargets[i];
      if (!tgt || tgt.weight <= 0.02) {
        mv.gain.gain.setTargetAtTime(0, now, 0.35);
      } else {
        setPannerPos(mv.panner, tgt.x, info.playerPos.y + 1.8, tgt.z, now);
        const level = tgt.weight * daytimeFactor * weatherCrowdDamp * indoorMuffle * 0.12;
        mv.gain.gain.setTargetAtTime(Math.max(0, level), now, 0.35);
      }
    }

    // D) 3D Wind in the Trees (Parks, Sabzeh Meydan, Baghestan Orchards)
    if (this.treeWindVoice) {
      const tw = this.treeWindVoice;
      setPannerPos(tw.panner, this.cachedTreeTarget.x, info.playerPos.y + 4.5, this.cachedTreeTarget.z, now);
      const windMul = info.weather === 'storm' ? 1.5 : info.weather === 'rain' ? 1.15 : 0.75 + info.windStrength * 0.55;
      const targetGain = this.cachedTreeTarget.strength * windMul * (info.isIndoors ? 0.12 : 1.0) * 0.16;
      tw.gain.gain.setTargetAtTime(targetGain, now, 0.4);
      tw.filter.frequency.setTargetAtTime(1150 + info.windStrength * 900, now, 0.4);
    }

    // E) Alborz / Barajin Mountain Ridge Canyon Wind
    if (this.ridgeWindGain && this.ridgeWindFilter) {
      const rGain = this.cachedRidgeWeight * (0.7 + info.windStrength * 0.7) * (info.isIndoors ? 0.12 : 1.0) * 0.14;
      this.ridgeWindGain.gain.setTargetAtTime(rGain, now, 0.45);
      this.ridgeWindFilter.frequency.setTargetAtTime(280 + info.windStrength * 220, now, 0.45);
    }

    // F) 3D Flowing Water (Arnazak River & Boulevard Juy Streams)
    if (this.riverVoice) {
      if (this.cachedRiverTarget.strength <= 0.02 || info.isIndoors) {
        this.riverVoice.gain.gain.setTargetAtTime(0, now, 0.3);
      } else {
        setPannerPos(this.riverVoice.panner, this.cachedRiverTarget.x, info.playerPos.y, this.cachedRiverTarget.z, now);
        const wetBoost = info.weather === 'rain' || info.weather === 'storm' ? 1.35 : 1.0;
        this.riverVoice.gain.gain.setTargetAtTime(this.cachedRiverTarget.strength * wetBoost * 0.18, now, 0.3);
      }
    }

    // G) Subtle Daytime Park Birdsong (only in parks/orchards during clear/mist weather)
    if (
      !info.isIndoors &&
      !info.inVehicle &&
      daytimeFactor > 0.75 &&
      (info.weather === 'clear' || info.weather === 'mist') &&
      this.cachedTreeTarget.strength > 0.42
    ) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 2.6 + Math.random() * 4.5;
        this.playSpatialBirdChirp(this.cachedTreeTarget.x, info.playerPos.y + 6, this.cachedTreeTarget.z);
      }
    }
  }

  private recomputeSpatialZones(info: SpatialAudioContextInfo) {
    const px = info.playerPos.x;
    const pz = info.playerPos.z;

    // 1. Road proximity -> Urban traffic bed strength
    const road = getNearestRoadInfo(px, pz);
    if (!road) {
      this.cachedRoadTrafficWeight = 0.08;
    } else {
      const kindBase =
        road.kind === 'highway'
          ? 1.0
          : road.kind === 'boulevard'
            ? 0.85
            : road.kind === 'street'
              ? 0.65
              : road.kind === 'tertiary'
                ? 0.4
                : 0.22;
      const distAtten = THREE.MathUtils.clamp(1 - road.dist / 95, 0.15, 1.0);
      this.cachedRoadTrafficWeight = kindBase * distAtten;
    }

    // 2. Closest 2 moving cars for 3D passing traffic audio
    let c0Idx = -1;
    let c0D2 = 85 * 85;
    let c1Idx = -1;
    let c1D2 = 85 * 85;
    for (let i = 0; i < info.vehicles.length; i++) {
      const v = info.vehicles[i];
      if (v.era !== info.era || Math.abs(v.speed) < 0.8) continue;
      const d2 = (v.x - px) * (v.x - px) + (v.z - pz) * (v.z - pz);
      if (d2 < 2.5 * 2.5) continue; // skip player's own car
      if (d2 < c0D2) {
        c1Idx = c0Idx;
        c1D2 = c0D2;
        c0Idx = i;
        c0D2 = d2;
      } else if (d2 < c1D2) {
        c1Idx = i;
        c1D2 = d2;
      }
    }
    if (c0Idx >= 0) {
      const v = info.vehicles[c0Idx];
      this.cachedCarTargets[0] = { x: v.x, y: v.y, z: v.z, speed: v.speed, active: true };
    } else {
      this.cachedCarTargets[0].active = false;
    }
    if (c1Idx >= 0) {
      const v = info.vehicles[c1Idx];
      this.cachedCarTargets[1] = { x: v.x, y: v.y, z: v.z, speed: v.speed, active: true };
    } else {
      this.cachedCarTargets[1].active = false;
    }

    // 3. Nearest 2 market/bazaar chatter sources (combining fixed bazaar hubs + live pedestrian clusters)
    const rankedMarkets: Array<{ x: number; z: number; weight: number }> = [];
    for (let i = 0; i < QAZVIN_MARKET_HUBS.length; i++) {
      const hub = QAZVIN_MARKET_HUBS[i];
      const d = Math.hypot(hub.x - px, hub.z - pz);
      if (d < hub.radius * 1.8) {
        const eraW = info.era === 'past' ? hub.pastWeight : hub.presentWeight;
        const w = THREE.MathUtils.clamp(1 - d / (hub.radius * 1.8), 0, 1) * eraW;
        if (w > 0.03) rankedMarkets.push({ x: hub.x, z: hub.z, weight: w });
      }
    }
    // Also detect nearby street crowd cluster
    let crowdCount = 0;
    let crowdSumX = 0;
    let crowdSumZ = 0;
    for (let i = 0; i < info.crowdPositions.length; i++) {
      const c = info.crowdPositions[i];
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < 42) {
        crowdCount++;
        crowdSumX += c.x;
        crowdSumZ += c.z;
      }
    }
    if (crowdCount >= 2) {
      rankedMarkets.push({
        x: crowdSumX / crowdCount,
        z: crowdSumZ / crowdCount,
        weight: Math.min(0.85, crowdCount * 0.22),
      });
    }
    rankedMarkets.sort((a, b) => b.weight - a.weight);
    this.cachedMarketTargets[0] = rankedMarkets[0] || { x: px, z: pz, weight: 0 };
    this.cachedMarketTargets[1] = rankedMarkets[1] || { x: px, z: pz, weight: 0 };

    // 4. Wind in the trees: nearest OSM park, Sabzeh Meydan garden, or Baghestan orchard belt
    let bestParkX = 0;
    let bestParkZ = 14;
    let bestParkDist = Infinity;
    let bestParkRadius = 28;
    for (let i = 0; i < QAZVIN_PARKS.length; i++) {
      const pk = QAZVIN_PARKS[i];
      const d = Math.hypot(pk.cx - px, pk.cz - pz);
      if (d < bestParkDist) {
        bestParkDist = d;
        bestParkX = pk.cx;
        bestParkZ = pk.cz;
        bestParkRadius = Math.max(22, pk.r);
      }
    }
    const inPark = isInPark(px, pz);
    const inBaghestan = px < -110 && pz > 100;
    const parkStrength = inPark
      ? 0.92
      : inBaghestan
        ? 0.84
        : THREE.MathUtils.clamp(1 - Math.max(0, bestParkDist - bestParkRadius) / 90, 0.16, 0.85);
    this.cachedTreeTarget = {
      x: inBaghestan ? px - 12 : bestParkX,
      z: inBaghestan ? pz + 12 : bestParkZ,
      strength: parkStrength,
    };

    // 5. Mountain Ridge Wind (Alborz foothills north & Barajin)
    const ridgeH = getAlborzRidgeHeight(px, pz);
    this.cachedRidgeWeight = THREE.MathUtils.clamp(ridgeH / 24 + (pz < -680 ? 0.35 : 0), 0, 1);

    // 6. Arnazak River / Qanat Stream Water Proximity
    let bestWaterX = LANDMARKS.BRIDGE.x;
    let bestWaterZ = LANDMARKS.BRIDGE.z;
    let bestWaterDist = Infinity;
    let bestWaterKind: 'river' | 'canal' = 'canal';
    for (let i = 0; i < QAZVIN_WATERWAYS.length; i++) {
      const ww = QAZVIN_WATERWAYS[i];
      for (let j = 0; j < ww.pts.length; j += 2) {
        const wx = ww.pts[j][0];
        const wz = ww.pts[j][1];
        const d = Math.hypot(wx - px, wz - pz);
        if (d < bestWaterDist) {
          bestWaterDist = d;
          bestWaterX = wx;
          bestWaterZ = wz;
          bestWaterKind = ww.kind;
        }
      }
    }
    const localDepth = getStreamDepth(bestWaterX, bestWaterZ, info.flags);
    if (bestWaterDist < 72 && (bestWaterKind === 'canal' || localDepth > 0.05 || !info.flags.WATER_CHANNEL_DIVERTED || bestWaterZ <= LANDMARKS.SLUICE_MILL.z + 8)) {
      const waterStrength = THREE.MathUtils.clamp(1 - bestWaterDist / 72, 0, 1) * (bestWaterKind === 'river' ? 1.0 : 0.45);
      this.cachedRiverTarget = { x: bestWaterX, z: bestWaterZ, strength: waterStrength };
    } else {
      this.cachedRiverTarget.strength = 0;
    }
  }

  private playSpatialBirdChirp(x: number, y: number, z: number) {
    if (!this.ctx || !this.outputBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const panner = createPanner(ctx, 8, 70, 1.2);
    setPannerPos(panner, x + (Math.random() - 0.5) * 14, y, z + (Math.random() - 0.5) * 14, now);
    panner.connect(this.outputBus);

    const chirps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < chirps; i++) {
      const t0 = now + i * (0.11 + Math.random() * 0.05);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const fBase = 2300 + Math.random() * 1400;
      osc.frequency.setValueAtTime(fBase, t0);
      osc.frequency.exponentialRampToValueAtTime(fBase * (1.2 + Math.random() * 0.35), t0 + 0.045);
      osc.frequency.exponentialRampToValueAtTime(fBase * 0.9, t0 + 0.085);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.032, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);

      osc.connect(gain);
      gain.connect(panner);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    }
    window.setTimeout(() => {
      try {
        panner.disconnect();
      } catch {
        // ignore
      }
    }, 650);
  }

  private silenceAll(now: number) {
    this.cityTrafficBedGain?.gain.setTargetAtTime(0, now, 0.08);
    this.carPassVoices.forEach((v) => v.gain.gain.setTargetAtTime(0, now, 0.08));
    this.marketVoices.forEach((v) => v.gain.gain.setTargetAtTime(0, now, 0.08));
    this.treeWindVoice?.gain.gain.setTargetAtTime(0, now, 0.08);
    this.ridgeWindGain?.gain.setTargetAtTime(0, now, 0.08);
    this.riverVoice?.gain.gain.setTargetAtTime(0, now, 0.08);
  }

  public dispose() {
    if (!this.active) return;
    const stopVoice = (v: SpatialVoice | null) => {
      if (!v) return;
      try {
        v.src.stop();
        v.lfo?.stop();
        v.panner.disconnect();
      } catch {
        // ignore
      }
    };
    this.carPassVoices.forEach(stopVoice);
    this.marketVoices.forEach(stopVoice);
    stopVoice(this.treeWindVoice);
    stopVoice(this.riverVoice);
    this.carPassVoices = [];
    this.marketVoices = [];
    this.marketFormantOscs = [];
    this.treeWindVoice = null;
    this.riverVoice = null;
    this.active = false;
  }
}
