import { useCallback, useEffect, useRef, useState } from 'react';
import { FracturedTimelineEngine } from './engine/gameEngine';
import { computeObjectiveGuide } from './engine/butterflyEngine';
import {
  createInitialSnapshot,
  hasSavedGame,
  loadGameSnapshot,
  loadSettings,
  resetSavedGame,
  saveGameSnapshot,
  saveSettings,
} from './engine/saveSystem';
import {
  LocalSimulationTransport,
  OnlineWebSocketTransport,
  SoloTransport,
  type NetworkCallbacks,
  type NetworkTransport,
} from './network/multiplayer';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { CityMapModal } from './components/CityMapModal';
import { ChronoDeviceModal } from './components/ChronoDeviceModal';
import { JournalModal } from './components/JournalModal';
import {
  DialogueModal,
  LighthouseChoiceModal,
  RegulatorPuzzleModal,
} from './components/PuzzleAndDialogueModals';
import {
  BriefingModal,
  CreditsModal,
  MultiplayerModal,
  PauseModal,
  SettingsModal,
} from './components/SystemModals';
import type {
  GameSettings,
  HudState,
  Language,
  MultiplayerMode,
  RemotePlayerState,
  ScreenMode,
  WorldSnapshot,
} from './types/game';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FracturedTimelineEngine | null>(null);
  const transportRef = useRef<NetworkTransport | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [snapshot, setSnapshot] = useState<WorldSnapshot>(() => loadGameSnapshot() || createInitialSnapshot());
  const [saveAvailable, setSaveAvailable] = useState<boolean>(() => hasSavedGame());
  const [screenMode, setScreenMode] = useState<ScreenMode>('title');
  const [paused, setPaused] = useState(false);

  // Modals
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [dialogueNpcId, setDialogueNpcId] = useState<string | null>(null);
  const [regulatorOpen, setRegulatorOpen] = useState(false);
  const [lighthouseChoiceOpen, setLighthouseChoiceOpen] = useState(false);
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);

  // Multiplayer state
  const [multiplayerMode, setMultiplayerMode] = useState<MultiplayerMode>('solo');
  const [networkStatusDetail, setNetworkStatusDetail] = useState('Solo Offline Mode');
  const [roomCode, setRoomCode] = useState('QAZVIN-1');
  const [playerName, setPlayerName] = useState('Traveler');
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);

  const [hud, setHud] = useState<HudState>(() => ({
    era: snapshot.era,
    timeOfDay: snapshot.timeOfDay,
    weather: snapshot.weather,
    temporalEnergy: snapshot.temporalEnergy,
    playerHp: 100,
    wantedLevel: 0,
    nearAnchor: null,
    nearInteractable: null,
    nearVehicle: null,
    nearPedestrian: null,
    inVehicle: false,
    vehicleSpeedKmh: 0,
    vehicleCameraMode: 'chase',
    headlightsOn: true,
    currentInterior: null,
    playerPos: snapshot.playerPos,
    fps: 60,
    objectiveGuide: computeObjectiveGuide(
      snapshot.flags,
      snapshot.clues,
      snapshot.inventory,
      snapshot.era,
    ),
    navigationRoute: null,
    pointerLocked: false,
    scannerReadings: [],
    mapVehicles: [],
    toastQueue: [],
  }));

  const otherModalsOpen =
    briefingOpen ||
    deviceOpen ||
    journalOpen ||
    Boolean(dialogueNpcId) ||
    regulatorOpen ||
    lighthouseChoiceOpen ||
    multiplayerOpen ||
    settingsOpen ||
    creditsOpen ||
    paused;

  const isAnyModalOpen = otherModalsOpen || mapOpen;

  const otherModalsOpenRef = useRef(false);
  otherModalsOpenRef.current = otherModalsOpen;

  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  // Keep engine modal/pause state synced
  useEffect(() => {
    engineRef.current?.setScreenMode(screenMode);
    engineRef.current?.setPaused(paused);
    engineRef.current?.setModalOpen(isAnyModalOpen);
  }, [screenMode, paused, isAnyModalOpen]);

  // Network transport factory
  const buildTransport = useCallback((mode: MultiplayerMode): NetworkTransport => {
    const callbacks: NetworkCallbacks = {
      onStatusChange: (_status, detail) => {
        setNetworkStatusDetail(detail);
      },
      onRemotePlayersUpdate: (players) => {
        setRemotePlayers(players);
        engineRef.current?.syncRemotePlayers(players);
      },
      onAuthoritativeWorldSync: (payload) => {
        engineRef.current?.applyAuthoritativeSync(payload);
      },
      onPingReceived: (ping) => {
        engineRef.current?.pushToast(
          `Co-op · ${ping.name} (${ping.era === 'past' ? '1996' : '2026'})`,
          ping.message,
          'cyan',
        );
      },
    };
    if (mode === 'online_ws') return new OnlineWebSocketTransport(callbacks);
    if (mode === 'local_sim') return new LocalSimulationTransport(callbacks);
    return new SoloTransport(callbacks);
  }, []);

  // Mount isolated Three.js engine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initialSnap = loadGameSnapshot() || createInitialSnapshot();
    const initialSettings = loadSettings();

    const solo = buildTransport('solo');
    transportRef.current = solo;
    solo.connect('QAZVIN-1', 'Traveler', initialSnap.era);

    const engine = new FracturedTimelineEngine(container, initialSnap, initialSettings, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onStateChange: (nextSnap) => {
        setSnapshot(nextSnap);
        saveGameSnapshot(nextSnap);
        setSaveAvailable(true);
      },
      onOpenDialogue: (npcId) => setDialogueNpcId(npcId),
      onOpenRegulatorPuzzle: () => setRegulatorOpen(true),
      onOpenLighthouseChoice: () => setLighthouseChoiceOpen(true),
      onOpenDevice: () => setDeviceOpen((v) => !v),
      onToggleJournal: () => setJournalOpen((v) => !v),
      onToggleMap: () => {
        if (!otherModalsOpenRef.current) {
          setMapOpen((v) => !v);
        }
      },
      onTogglePause: () => setPaused((v) => !v),
      onWorldMutationEmit: (mutation) => {
        transportRef.current?.sendWorldMutation(mutation);
      },
      onEraSwitchEmit: (era) => {
        transportRef.current?.sendEraSwitch(era);
      },
      onMoveEmit: (x, y, z, yaw, anim, era) => {
        transportRef.current?.sendMove(x, y, z, yaw, anim, era);
      },
      onTickNetwork: (dt, era, flags) => {
        transportRef.current?.tickSimulation?.(dt, era, flags);
      },
    });

    engineRef.current = engine;

    const saveTimer = window.setInterval(() => {
      if (engineRef.current) {
        const snap = engineRef.current.getSnapshot();
        saveGameSnapshot(snap);
      }
    }, 15000);

    return () => {
      clearInterval(saveTimer);
      transportRef.current?.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, [buildTransport]);

  // Title Screen keyboard Enter/Space start shortcut
  useEffect(() => {
    if (screenMode !== 'title' || isAnyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (saveAvailable) handleContinue();
        else handleNewGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleChangeLanguage = (lang: Language) => {
    handleUpdateSettings({ ...settings, language: lang });
  };

  const handleNewGame = () => {
    engineRef.current?.audio.initOnUserGesture();
    resetSavedGame();
    const fresh = createInitialSnapshot();
    setSnapshot(fresh);
    engineRef.current?.loadSnapshot(fresh);
    saveGameSnapshot(fresh);
    setSaveAvailable(true);
    setPaused(false);
    setScreenMode('playing');
    setBriefingOpen(true);
  };

  const handleContinue = () => {
    engineRef.current?.audio.initOnUserGesture();
    const saved = loadGameSnapshot() || createInitialSnapshot();
    setSnapshot(saved);
    engineRef.current?.loadSnapshot(saved);
    setPaused(false);
    setScreenMode('playing');
  };

  const handleConnectMultiplayer = (mode: MultiplayerMode, code: string, name: string) => {
    transportRef.current?.disconnect();
    setMultiplayerMode(mode);
    setRoomCode(code);
    setPlayerName(name);
    const nextTransport = buildTransport(mode);
    transportRef.current = nextTransport;
    nextTransport.connect(code, name, hud.era);
  };

  const handleResetPrototype = () => {
    resetSavedGame();
    const fresh = createInitialSnapshot();
    setSnapshot(fresh);
    setSaveAvailable(false);
    engineRef.current?.loadSnapshot(fresh);
    setPaused(false);
    setScreenMode('title');
  };

  const isTouchDevice =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' &&
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0));

  const hasFreqClue =
    snapshot.clues.includes('clue_calibration_freqs') ||
    snapshot.inventory.includes('calibration_chart') ||
    snapshot.inventory.includes('keepers_cipher');

  const isFa = settings.language === 'fa';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#080c11]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen */}
      {screenMode === 'title' && (
        <TitleScreen
          language={settings.language}
          hasSave={saveAvailable}
          multiplayerMode={multiplayerMode}
          networkStatusDetail={networkStatusDetail}
          onChangeLanguage={handleChangeLanguage}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onOpenMultiplayer={() => setMultiplayerOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCredits={() => setCreditsOpen(true)}
        />
      )}

      {/* Low-Occlusion In-Game HUD */}
      {screenMode === 'playing' && (
        <GameHud
          language={settings.language}
          hud={hud}
          remotePlayers={remotePlayers}
          multiplayerMode={multiplayerMode}
          muted={settings.audio.muted}
          highContrast={settings.highContrastHud}
          showTouchControls={isTouchDevice}
          onOpenDevice={() => setDeviceOpen(true)}
          onOpenJournal={() => setJournalOpen(true)}
          onOpenMap={() => setMapOpen(true)}
          onOpenPause={() => setPaused(true)}
          onToggleMute={() =>
            handleUpdateSettings({
              ...settings,
              audio: { ...settings.audio, muted: !settings.audio.muted },
            })
          }
          onScannerPulse={() => engineRef.current?.triggerScannerPulse()}
          onSendCoopPing={() => {
            transportRef.current?.sendPing(
              isFa ? 'ناهنجاری کنار مختصات من را بررسی کن!' : 'Check the anomaly near my coordinates!',
              hud.playerPos.x,
              hud.playerPos.z,
              hud.era,
            );
            engineRef.current?.pushToast(
              isFa ? 'علامت ارسال شد' : 'Co-op Ping Sent',
              isFa ? 'مختصات شما برای هم‌تیمی ارسال شد.' : 'Broadcast coordinates to partner.',
              'cyan',
            );
          }}
          onTouchMove={(x, y, running) => engineRef.current?.setTouchInput(x, y, running)}
          onTouchJump={() => engineRef.current?.triggerJump()}
          onTouchInteract={() => engineRef.current?.triggerInteract()}
          onTouchDrive={(t, s) => engineRef.current?.setDrivingTouchInput(t, s)}
          onToggleVehicle={() => engineRef.current?.triggerVehicleToggle()}
          onPunch={() => engineRef.current?.triggerPunch()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onToggleLights={() => engineRef.current?.triggerHeadlights()}
          onCycleVehicleCam={() => engineRef.current?.cycleVehicleCameraMode()}
          onCycleWeather={() => engineRef.current?.cycleWeather()}
          onClearNavigation={() => engineRef.current?.clearNavigationTarget()}
        />
      )}

      {/* Opening Mission Briefing */}
      {briefingOpen && (
        <BriefingModal
          language={settings.language}
          onStart={() => {
            setBriefingOpen(false);
            engineRef.current?.requestPointerLock();
          }}
        />
      )}

      {/* Chrono-Astrolabe Device Modal */}
      {deviceOpen && (
        <ChronoDeviceModal
          language={settings.language}
          hud={hud}
          flags={snapshot.flags}
          decisions={snapshot.decisions}
          onClose={() => setDeviceOpen(false)}
          onShiftEra={(target) => engineRef.current?.initiateEraShift(target)}
          onScannerPulse={() => engineRef.current?.triggerScannerPulse()}
        />
      )}

      {/* Expandable Interactive Qazvin City Map */}
      {mapOpen && (
        <CityMapModal
          language={settings.language}
          hud={hud}
          flags={snapshot.flags}
          remotePlayers={remotePlayers}
          onStartNavigation={(x, z, name, nameFa) => engineRef.current?.setNavigationTarget(x, z, name, nameFa)}
          onClearNavigation={() => engineRef.current?.clearNavigationTarget()}
          onClose={() => setMapOpen(false)}
        />
      )}

      {/* Field Journal & Inventory Modal */}
      {journalOpen && (
        <JournalModal
          language={settings.language}
          inventory={snapshot.inventory}
          clues={snapshot.clues}
          flags={snapshot.flags}
          onClose={() => setJournalOpen(false)}
        />
      )}

      {/* NPC Dialogue Modal */}
      {dialogueNpcId && (
        <DialogueModal
          language={settings.language}
          npcId={dialogueNpcId}
          flags={snapshot.flags}
          inventory={snapshot.inventory}
          clues={snapshot.clues}
          memories={snapshot.npcMemories[dialogueNpcId] || []}
          onReward={(action, payload) => engineRef.current?.applyNpcReward(action, payload)}
          onClose={() => setDialogueNpcId(null)}
        />
      )}

      {/* Fresnel Frequency Regulator 3-Dial Puzzle */}
      {regulatorOpen && (
        <RegulatorPuzzleModal
          language={settings.language}
          hasFreqClue={hasFreqClue}
          onSolved={() => engineRef.current?.applyRegulatorSolution()}
          onClose={() => setRegulatorOpen(false)}
        />
      )}

      {/* Final 1996 Lighthouse Console Choice */}
      {lighthouseChoiceOpen && (
        <LighthouseChoiceModal
          language={settings.language}
          onSelect={(mode) => engineRef.current?.applyLighthouseChoice(mode)}
          onClose={() => setLighthouseChoiceOpen(false)}
        />
      )}

      {/* Pause Menu */}
      {paused && screenMode === 'playing' && !isAnyModalOpen && (
        <PauseModal
          language={settings.language}
          onResume={() => setPaused(false)}
          onSave={() => {
            if (engineRef.current) {
              const snap = engineRef.current.getSnapshot();
              saveGameSnapshot(snap);
              setSnapshot(snap);
              setSaveAvailable(true);
              engineRef.current.pushToast(
                isFa ? 'پیشرفت ذخیره شد' : 'Timeline Saved',
                isFa ? 'فایل ذخیره در حافظه مرورگر ثبت شد.' : 'Progress written to local archive.',
                'emerald',
              );
            }
          }}
          onOpenMultiplayer={() => setMultiplayerOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnTitle={() => {
            if (engineRef.current) {
              saveGameSnapshot(engineRef.current.getSnapshot());
              setSaveAvailable(true);
            }
            setPaused(false);
            setScreenMode('title');
          }}
        />
      )}

      {/* Multiplayer, Settings & Credits */}
      {multiplayerOpen && (
        <MultiplayerModal
          language={settings.language}
          currentMode={multiplayerMode}
          statusDetail={networkStatusDetail}
          roomCode={roomCode}
          playerName={playerName}
          onConnectMode={handleConnectMultiplayer}
          onClose={() => setMultiplayerOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={handleUpdateSettings}
          onResetPrototype={handleResetPrototype}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {creditsOpen && <CreditsModal language={settings.language} onClose={() => setCreditsOpen(false)} />}
    </div>
  );
}
