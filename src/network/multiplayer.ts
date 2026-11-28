import type {
  DecisionRecord,
  Era,
  MultiplayerMode,
  RemotePlayerState,
  TimelineFlags,
} from '../types/game';
import { LANDMARKS, getTerrainHeight } from '../engine/terrain';

export interface WorldMutationPayload {
  flags?: Partial<TimelineFlags>;
  addClues?: string[];
  addItems?: string[];
  missionStage?: number;
  decision?: DecisionRecord;
}

export interface NetworkCallbacks {
  onStatusChange: (status: 'disconnected' | 'connecting' | 'connected' | 'simulated', detail: string) => void;
  onRemotePlayersUpdate: (players: RemotePlayerState[]) => void;
  onAuthoritativeWorldSync: (payload: {
    flags: Partial<TimelineFlags>;
    clues: string[];
    inventory: string[];
    decisions: DecisionRecord[];
    missionStage: number;
    actorId?: string;
  }) => void;
  onPingReceived: (ping: { name: string; era: Era; message: string }) => void;
}

export interface NetworkTransport {
  readonly mode: MultiplayerMode;
  connect: (roomCode: string, playerName: string, initialEra: Era) => void;
  disconnect: () => void;
  sendMove: (x: number, y: number, z: number, yaw: number, anim: RemotePlayerState['anim'], era: Era) => void;
  sendEraSwitch: (era: Era) => void;
  sendWorldMutation: (mutation: WorldMutationPayload) => void;
  sendPing: (message: string, x: number, z: number, era: Era) => void;
  tickSimulation?: (dt: number, localEra: Era, flags: TimelineFlags) => void;
}

export class SoloTransport implements NetworkTransport {
  public readonly mode: MultiplayerMode = 'solo';
  private cb: NetworkCallbacks;

  constructor(cb: NetworkCallbacks) {
    this.cb = cb;
  }

  connect() {
    this.cb.onRemotePlayersUpdate([]);
    this.cb.onStatusChange('disconnected', 'Solo Offline Mode');
  }
  disconnect() {}
  sendMove() {}
  sendEraSwitch() {}
  sendWorldMutation() {}
  sendPing() {}
}

// Clearly separated Local Simulation Test Mode (NOT fake online multiplayer)
export class LocalSimulationTransport implements NetworkTransport {
  public readonly mode: MultiplayerMode = 'local_sim';
  private cb: NetworkCallbacks;
  private partner: RemotePlayerState;
  private waypoints: Array<{ x: number; z: number; label: string }> = [
    { x: LANDMARKS.VILLAGE_SQUARE.x - 3, z: LANDMARKS.VILLAGE_SQUARE.z + 2, label: 'Scanning Sundial' },
    { x: LANDMARKS.SLUICE_MILL.x - 1, z: LANDMARKS.SLUICE_MILL.z + 3, label: 'Inspecting Mill Sluice' },
    { x: LANDMARKS.WORKSHOP.x + 2, z: LANDMARKS.WORKSHOP.z + 4, label: 'Checking Workshop' },
    { x: LANDMARKS.RESEARCH_STATION.x - 3, z: LANDMARKS.RESEARCH_STATION.z + 4, label: 'Logging Chronos Mast' },
  ];
  private wpIndex = 0;
  private pauseTimer = 1.5;

  constructor(cb: NetworkCallbacks) {
    this.cb = cb;
    this.partner = {
      id: 'sim_echo_2',
      name: 'Echo-2 (Simulated)',
      color: '#f59e0b',
      era: 'past',
      x: LANDMARKS.VILLAGE_SQUARE.x - 3,
      y: 3.6,
      z: LANDMARKS.VILLAGE_SQUARE.z + 2,
      yaw: 0,
      anim: 'idle',
      isSimulated: true,
      statusText: 'Simulated Local Co-op Partner',
    };
  }

  connect(_roomCode: string, _playerName: string, initialEra: Era) {
    this.partner.era = initialEra === 'present' ? 'past' : 'present';
    this.cb.onStatusChange('simulated', 'Local Simulation Mode (Test Partner in Opposite Era)');
    this.cb.onRemotePlayersUpdate([{ ...this.partner }]);
  }

  disconnect() {
    this.cb.onRemotePlayersUpdate([]);
    this.cb.onStatusChange('disconnected', 'Simulation Stopped');
  }

  sendMove() {}

  sendEraSwitch(localEra: Era) {
    // Keep simulated partner in the opposite era to demonstrate cross-era presence
    this.partner.era = localEra === 'present' ? 'past' : 'present';
    this.cb.onRemotePlayersUpdate([{ ...this.partner }]);
  }

  sendWorldMutation() {}

  sendPing(message: string) {
    setTimeout(() => {
      this.cb.onPingReceived({
        name: 'Echo-2 [SIMULATED]',
        era: this.partner.era,
        message: `Copy "${message}" — monitoring ${this.partner.era === 'past' ? '1996' : '2026'} at ${this.waypoints[this.wpIndex].label}.`,
      });
    }, 350);
  }

  tickSimulation(dt: number, _localEra: Era, flags: TimelineFlags) {
    const wp = this.waypoints[this.wpIndex];
    const dx = wp.x - this.partner.x;
    const dz = wp.z - this.partner.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.4) {
      this.partner.anim = 'idle';
      this.pauseTimer -= dt;
      if (this.pauseTimer <= 0) {
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        this.pauseTimer = 3.2;
      }
    } else {
      const speed = 2.6 * dt;
      const f = Math.min(1, speed / dist);
      this.partner.x += dx * f;
      this.partner.z += dz * f;
      this.partner.y = getTerrainHeight(this.partner.x, this.partner.z, flags);
      this.partner.yaw = Math.atan2(dx, dz);
      this.partner.anim = 'walk';
    }
    this.partner.statusText = wp.label;
    this.cb.onRemotePlayersUpdate([{ ...this.partner }]);
  }
}

// Real Online WebSocket Transport connecting to /ws on server.ts
export class OnlineWebSocketTransport implements NetworkTransport {
  public readonly mode: MultiplayerMode = 'online_ws';
  private cb: NetworkCallbacks;
  private ws: WebSocket | null = null;
  private playerId = `exp_${Math.random().toString(36).slice(2, 9)}`;
  private roomCode = 'QAZVIN-1';
  private playerName = 'Traveler';
  private currentEra: Era = 'present';
  private remotePlayers = new Map<string, RemotePlayerState>();
  private lastMoveSentAt = 0;
  private manualClose = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 3;

  constructor(cb: NetworkCallbacks) {
    this.cb = cb;
  }

  connect(roomCode: string, playerName: string, initialEra: Era) {
    this.manualClose = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.roomCode = roomCode.trim().toUpperCase() || 'QAZVIN-1';
    this.playerName = playerName.trim() || 'Traveler';
    this.currentEra = initialEra;
    this.openSocket();
  }

  private openSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.ws.close();
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    this.cb.onStatusChange('connecting', `Connecting to room ${this.roomCode}...`);

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      ws.send(
        JSON.stringify({
          type: 'join',
          roomCode: this.roomCode,
          playerId: this.playerId,
          name: this.playerName,
          color: '#38bdf8',
          era: this.currentEra,
        }),
      );
      this.cb.onStatusChange('connected', `Online Room: ${this.roomCode}`);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'room:state' && msg.room) {
          this.remotePlayers.clear();
          for (const p of msg.room.players as RemotePlayerState[]) {
            if (p.id !== this.playerId) {
              this.remotePlayers.set(p.id, p);
            }
          }
          this.cb.onRemotePlayersUpdate(Array.from(this.remotePlayers.values()));
          this.cb.onAuthoritativeWorldSync({
            flags: msg.room.timelineFlags || {},
            clues: msg.room.discoveredClues || [],
            inventory: msg.room.sharedInventory || [],
            decisions: msg.room.decisionHistory || [],
            missionStage: msg.room.missionStage || 0,
          });
        } else if (msg.type === 'player:joined' && msg.player && msg.player.id !== this.playerId) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.cb.onRemotePlayersUpdate(Array.from(this.remotePlayers.values()));
        } else if (msg.type === 'player:moved' && msg.player && msg.player.id !== this.playerId) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.cb.onRemotePlayersUpdate(Array.from(this.remotePlayers.values()));
        } else if (msg.type === 'player:era' && msg.playerId !== this.playerId) {
          const existing = this.remotePlayers.get(msg.playerId);
          if (existing) {
            existing.era = msg.era;
            this.cb.onRemotePlayersUpdate(Array.from(this.remotePlayers.values()));
          }
        } else if (msg.type === 'player:left') {
          this.remotePlayers.delete(msg.playerId);
          this.cb.onRemotePlayersUpdate(Array.from(this.remotePlayers.values()));
        } else if (msg.type === 'world:mutated') {
          this.cb.onAuthoritativeWorldSync({
            flags: msg.timelineFlags || {},
            clues: msg.discoveredClues || [],
            inventory: msg.sharedInventory || [],
            decisions: msg.decisionHistory || [],
            missionStage: msg.missionStage || 0,
            actorId: msg.actorId,
          });
        } else if (msg.type === 'chat:pinged') {
          this.cb.onPingReceived({
            name: msg.name,
            era: msg.era,
            message: msg.message,
          });
        }
      } catch {
        // Ignore malformed server packet
      }
    };

    ws.onclose = () => {
      if (this.manualClose) {
        this.cb.onStatusChange('disconnected', 'Disconnected');
        return;
      }
      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.reconnectAttempts += 1;
        this.cb.onStatusChange(
          'connecting',
          `Reconnecting to WebSocket (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`,
        );
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2500);
      } else {
        this.cb.onStatusChange(
          'disconnected',
          'WebSocket server unavailable on static host (use Solo or Local Simulation mode)',
        );
      }
    };

    ws.onerror = () => {
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        this.cb.onStatusChange(
          'disconnected',
          'WebSocket server unavailable on static host (use Solo or Local Simulation mode)',
        );
      }
    };
  }

  disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.remotePlayers.clear();
    this.cb.onRemotePlayersUpdate([]);
  }

  sendMove(x: number, y: number, z: number, yaw: number, anim: RemotePlayerState['anim'], era: Era) {
    const now = performance.now();
    if (now - this.lastMoveSentAt < 65) return; // ~15Hz network tick
    this.lastMoveSentAt = now;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'player:move', x, y, z, yaw, anim, era }));
    }
  }

  sendEraSwitch(era: Era) {
    this.currentEra = era;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'era:switch', era }));
    }
  }

  sendWorldMutation(mutation: WorldMutationPayload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'world:mutate', ...mutation }));
    }
  }

  sendPing(message: string, x: number, z: number, era: Era) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat:ping', message, x, z, era }));
    }
  }
}
