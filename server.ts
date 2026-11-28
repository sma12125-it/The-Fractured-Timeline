import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type Era = 'past' | 'present';

interface PlayerRecord {
  id: string;
  name: string;
  color: string;
  era: Era;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: 'idle' | 'walk' | 'run' | 'jump' | 'interact';
  lastSeen: number;
}

interface RoomState {
  code: string;
  players: Map<string, PlayerRecord>;
  sockets: Map<string, WebSocket>;
  timelineFlags: Record<string, boolean | string>;
  discoveredClues: string[];
  sharedInventory: string[];
  decisionHistory: Array<{
    id: string;
    timestamp: number;
    actor: string;
    era: Era;
    summary: string;
  }>;
  missionStage: number;
}

const rooms = new Map<string, RoomState>();

const DEFAULT_FLAGS: Record<string, boolean | string> = {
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
};

function getOrCreateRoom(code: string): RoomState {
  const normalized = code.trim().toUpperCase().slice(0, 16) || 'VESPER-1';
  let room = rooms.get(normalized);
  if (!room) {
    room = {
      code: normalized,
      players: new Map(),
      sockets: new Map(),
      timelineFlags: { ...DEFAULT_FLAGS },
      discoveredClues: [],
      sharedInventory: ['chrono_astrolabe'],
      decisionHistory: [],
      missionStage: 0,
    };
    rooms.set(normalized, room);
  }
  return room;
}

function broadcast(room: RoomState, payload: unknown, excludeId?: string) {
  const msg = JSON.stringify(payload);
  for (const [id, ws] of room.sockets.entries()) {
    if (id !== excludeId && ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function serializeRoom(room: RoomState) {
  return {
    code: room.code,
    players: Array.from(room.players.values()),
    timelineFlags: room.timelineFlags,
    discoveredClues: room.discoveredClues,
    sharedInventory: room.sharedInventory,
    decisionHistory: room.decisionHistory,
    missionStage: room.missionStage,
  };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      totalPlayers: Array.from(rooms.values()).reduce((sum, r) => sum + r.players.size, 0),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      playerCount: r.players.size,
      missionStage: r.missionStage,
    }));
    res.json({ rooms: list });
  });

  wss.on('connection', (ws) => {
    let joinedRoom: RoomState | null = null;
    let clientId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        if (!data || typeof data.type !== 'string') return;

        if (data.type === 'join') {
          const roomCode = String(data.roomCode || 'VESPER-1');
          const room = getOrCreateRoom(roomCode);
          if (room.players.size >= 4 && !room.players.has(data.playerId)) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room is full (max 4 explorers).' }));
            return;
          }

          clientId = String(data.playerId || `p_${Math.random().toString(36).slice(2, 9)}`);
          joinedRoom = room;

          const player: PlayerRecord = {
            id: clientId,
            name: String(data.name || 'Traveler').slice(0, 24),
            color: String(data.color || '#38bdf8'),
            era: data.era === 'past' ? 'past' : 'present',
            x: Number(data.x) || 0,
            y: Number(data.y) || 2,
            z: Number(data.z) || 0,
            yaw: Number(data.yaw) || 0,
            anim: 'idle',
            lastSeen: Date.now(),
          };

          room.players.set(clientId, player);
          room.sockets.set(clientId, ws);

          ws.send(
            JSON.stringify({
              type: 'room:state',
              selfId: clientId,
              room: serializeRoom(room),
            }),
          );

          broadcast(
            room,
            {
              type: 'player:joined',
              player,
            },
            clientId,
          );
          return;
        }

        if (!joinedRoom || !clientId) return;

        if (data.type === 'player:move') {
          const player = joinedRoom.players.get(clientId);
          if (!player) return;
          player.x = Number(data.x) || 0;
          player.y = Number(data.y) || 0;
          player.z = Number(data.z) || 0;
          player.yaw = Number(data.yaw) || 0;
          player.anim = data.anim || 'idle';
          if (data.era === 'past' || data.era === 'present') {
            player.era = data.era;
          }
          player.lastSeen = Date.now();

          broadcast(
            joinedRoom,
            {
              type: 'player:moved',
              player,
            },
            clientId,
          );
        } else if (data.type === 'era:switch') {
          const player = joinedRoom.players.get(clientId);
          if (!player) return;
          player.era = data.era === 'past' ? 'past' : 'present';
          broadcast(joinedRoom, {
            type: 'player:era',
            playerId: clientId,
            era: player.era,
          });
        } else if (data.type === 'world:mutate') {
          // Server-authoritative state mutation (idempotent)
          if (data.flags && typeof data.flags === 'object') {
            for (const [k, v] of Object.entries(data.flags)) {
              if (k in joinedRoom.timelineFlags) {
                joinedRoom.timelineFlags[k] = v as boolean | string;
              }
            }
          }
          if (Array.isArray(data.addClues)) {
            for (const clueId of data.addClues) {
              if (typeof clueId === 'string' && !joinedRoom.discoveredClues.includes(clueId)) {
                joinedRoom.discoveredClues.push(clueId);
              }
            }
          }
          if (Array.isArray(data.addItems)) {
            for (const itemId of data.addItems) {
              if (typeof itemId === 'string' && !joinedRoom.sharedInventory.includes(itemId)) {
                joinedRoom.sharedInventory.push(itemId);
              }
            }
          }
          if (typeof data.missionStage === 'number') {
            joinedRoom.missionStage = Math.max(joinedRoom.missionStage, data.missionStage);
          }
          if (data.decision && typeof data.decision.id === 'string') {
            const exists = joinedRoom.decisionHistory.some((d) => d.id === data.decision.id);
            if (!exists) {
              joinedRoom.decisionHistory.push({
                id: data.decision.id,
                timestamp: Date.now(),
                actor: data.decision.actor || 'Traveler',
                era: data.decision.era === 'past' ? 'past' : 'present',
                summary: String(data.decision.summary || ''),
              });
            }
          }

          broadcast(joinedRoom, {
            type: 'world:mutated',
            timelineFlags: joinedRoom.timelineFlags,
            discoveredClues: joinedRoom.discoveredClues,
            sharedInventory: joinedRoom.sharedInventory,
            decisionHistory: joinedRoom.decisionHistory,
            missionStage: joinedRoom.missionStage,
            actorId: clientId,
          });
        } else if (data.type === 'chat:ping') {
          broadcast(joinedRoom, {
            type: 'chat:pinged',
            playerId: clientId,
            name: joinedRoom.players.get(clientId)?.name || 'Traveler',
            era: joinedRoom.players.get(clientId)?.era || 'present',
            message: String(data.message || '').slice(0, 140),
            x: Number(data.x) || 0,
            z: Number(data.z) || 0,
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      if (joinedRoom && clientId) {
        joinedRoom.players.delete(clientId);
        joinedRoom.sockets.delete(clientId);
        broadcast(joinedRoom, { type: 'player:left', playerId: clientId });
        if (joinedRoom.players.size === 0) {
          // Keep empty room state briefly or clean up if default untouched
        }
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (isProd) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`[The Fractured Timeline] Server listening on http://0.0.0.0:${port} (WS /ws)`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
