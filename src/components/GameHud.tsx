import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Building2,
  Camera,
  Car,
  Clock,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Gauge,
  Heart,
  Lightbulb,
  Maximize2,
  Navigation,
  Pause,
  Radio,
  RotateCcw,
  Snowflake,
  Star,
  Sun,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { HudState, Language, MultiplayerMode, RemotePlayerState, WeatherState } from '../types/game';
import { TIME_ANCHORS } from '../engine/butterflyEngine';
import { QAZVIN_ROADS, QAZVIN_ROUNDABOUTS, QAZVIN_WATERWAYS } from '../engine/qazvinGeoData';
import { getNearestRoadInfo } from '../engine/terrain';
import { getUiText } from '../i18n/translations';

interface GameHudProps {
  language: Language;
  hud: HudState;
  remotePlayers: RemotePlayerState[];
  multiplayerMode: MultiplayerMode;
  muted: boolean;
  highContrast: boolean;
  showTouchControls: boolean;
  onOpenDevice: () => void;
  onOpenJournal: () => void;
  onOpenMap: () => void;
  onOpenPause: () => void;
  onToggleMute: () => void;
  onScannerPulse: () => void;
  onSendCoopPing: () => void;
  onTouchMove: (x: number, y: number, running: boolean) => void;
  onTouchJump: () => void;
  onTouchInteract: () => void;
  onTouchDrive: (throttle: number, steer: number) => void;
  onToggleVehicle: () => void;
  onPunch: () => void;
  onHorn: () => void;
  onToggleLights: () => void;
  onCycleVehicleCam: () => void;
  onCycleWeather: () => void;
  onClearNavigation: () => void;
}

function formatClock(hourFloat: number): string {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function WeatherIcon({ weather }: { weather: WeatherState }) {
  if (weather === 'clear') return <Sun className="w-3.5 h-3.5 text-amber-300" />;
  if (weather === 'rain') return <CloudRain className="w-3.5 h-3.5 text-cyan-300" />;
  if (weather === 'storm') return <CloudLightning className="w-3.5 h-3.5 text-yellow-300" />;
  if (weather === 'snow') return <Snowflake className="w-3.5 h-3.5 text-sky-200" />;
  return <CloudFog className="w-3.5 h-3.5 text-slate-300" />;
}

export const GameHud: React.FC<GameHudProps> = ({
  language,
  hud,
  remotePlayers,
  multiplayerMode,
  muted,
  highContrast,
  showTouchControls,
  onOpenDevice,
  onOpenJournal,
  onOpenMap,
  onOpenPause,
  onToggleMute,
  onScannerPulse,
  onSendCoopPing,
  onTouchMove,
  onTouchJump,
  onTouchInteract,
  onTouchDrive,
  onToggleVehicle,
  onPunch,
  onHorn,
  onToggleLights,
  onCycleVehicleCam,
  onCycleWeather,
  onClearNavigation,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const [touchSprint, setTouchSprint] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [wheelActive, setWheelActive] = useState(false);
  const wheelDragRef = useRef<{ pointerId: number | null; prevAngle: number; deg: number }>({
    pointerId: null,
    prevAngle: 0,
    deg: 0,
  });
  const driveStateRef = useRef({ gas: false, brake: false, steer: 0 });

  const onTouchDriveRef = useRef(onTouchDrive);
  onTouchDriveRef.current = onTouchDrive;

  const isFa = language === 'fa';
  const t = getUiText(language);
  const isPast = hud.era === 'past';
  const cardBg = highContrast ? 'bg-[#05080d] border-slate-500' : 'bg-[#0a1018]/90 border-slate-700/80';
  const guide = hud.objectiveGuide;

  const wpDx = guide.targetX - hud.playerPos.x;
  const wpDz = guide.targetZ - hud.playerPos.z;
  const wpDist = Math.round(Math.hypot(wpDx, wpDz));
  const wpBearingDeg = (Math.atan2(wpDx, -wpDz) * 180) / Math.PI;
  const wpColor = guide.targetEra === 'past' ? '#f59e0b' : '#22d3ee';

  const wpRx = wpDx * 0.72;
  const wpRz = wpDz * 0.72;
  const wpCl = Math.hypot(wpRx, wpRz);
  const wpScale = wpCl > 53 ? 53 / wpCl : 1;

  const hpPct = Math.max(0, Math.min(100, Math.round(hud.playerHp)));
  const hpColor = hpPct > 60 ? 'bg-emerald-400' : hpPct > 30 ? 'bg-amber-400' : 'bg-rose-500';

  const radarPaths = useMemo(() => {
    let majorD = '';
    let minorD = '';
    for (const rd of QAZVIN_ROADS) {
      if (rd.pts.length < 2) continue;
      let seg = `M${rd.pts[0][0].toFixed(0)} ${rd.pts[0][1].toFixed(0)}`;
      for (let i = 1; i < rd.pts.length; i++) {
        seg += `L${rd.pts[i][0].toFixed(0)} ${rd.pts[i][1].toFixed(0)}`;
      }
      if (rd.kind === 'highway' || rd.kind === 'boulevard' || rd.kind === 'street') {
        majorD += seg;
      } else {
        minorD += seg;
      }
    }
    let riverD = '';
    for (const ww of QAZVIN_WATERWAYS) {
      if (ww.kind !== 'river' || ww.pts.length < 2) continue;
      riverD += `M${ww.pts[0][0].toFixed(0)} ${ww.pts[0][1].toFixed(0)}`;
      for (let i = 1; i < ww.pts.length; i++) {
        riverD += `L${ww.pts[i][0].toFixed(0)} ${ww.pts[i][1].toFixed(0)}`;
      }
    }
    return { majorD, minorD, riverD };
  }, []);

  const currentRoad = useMemo(
    () => getNearestRoadInfo(hud.playerPos.x, hud.playerPos.z),
    [Math.round(hud.playerPos.x / 4), Math.round(hud.playerPos.z / 4)],
  );

  const radarRouteD = useMemo(() => {
    const pts = hud.navigationRoute?.points;
    if (!pts || pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
    }
    return d;
  }, [hud.navigationRoute]);

  const navDestRadar = useMemo(() => {
    if (!hud.navigationRoute) return null;
    const rx = (hud.navigationRoute.destX - hud.playerPos.x) * 0.55;
    const rz = (hud.navigationRoute.destZ - hud.playerPos.z) * 0.55;
    const cl = Math.hypot(rx, rz);
    const scale = cl > 54 ? 54 / cl : 1;
    return { x: rx * scale, y: rz * scale };
  }, [hud.navigationRoute, hud.playerPos.x, hud.playerPos.z]);

  const updateStickFromTouch = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 12;
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    setStickOffset({ x: dx * 28, y: dy * 28 });
    onTouchMove(dx, dy, touchSprint);
  };

  const resetStick = () => {
    setStickOffset({ x: 0, y: 0 });
    onTouchMove(0, 0, false);
  };

  const syncTouchDrive = (patch: Partial<typeof driveStateRef.current>) => {
    driveStateRef.current = { ...driveStateRef.current, ...patch };
    const { gas, brake, steer } = driveStateRef.current;
    const throttle = (gas ? 1 : 0) - (brake ? 1 : 0);
    onTouchDriveRef.current(throttle, steer);
  };

  useEffect(() => {
    if (!hud.inVehicle) {
      wheelDragRef.current = { pointerId: null, prevAngle: 0, deg: 0 };
      setWheelActive(false);
      setWheelDeg(0);
      driveStateRef.current = { gas: false, brake: false, steer: 0 };
      onTouchDriveRef.current(0, 0);
    }
  }, [hud.inVehicle]);

  const applyWheelDeg = (nextDeg: number) => {
    const clamped = Math.max(-115, Math.min(115, nextDeg));
    wheelDragRef.current.deg = clamped;
    setWheelDeg(clamped);
    // Clockwise (+deg) steers Right (-1); Counter-clockwise (-deg) steers Left (+1)
    syncTouchDrive({ steer: Math.max(-1, Math.min(1, -clamped / 95)) });
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width * 0.5);
    const dy = e.clientY - (rect.top + rect.height * 0.5);
    const angle = Math.atan2(dy, dx);
    // Tapping directly on left/right side of rim initiates a gentle turn immediately; grabbing top starts centered
    const initialTapDeg = Math.abs(dx) > 18 && dy > -rect.height * 0.28 ? (dx / (rect.width * 0.5)) * 48 : 0;
    wheelDragRef.current = { pointerId: e.pointerId, prevAngle: angle, deg: initialTapDeg };
    setWheelActive(true);
    applyWheelDeg(initialTapDeg);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelDragRef.current.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width * 0.5);
    const dy = e.clientY - (rect.top + rect.height * 0.5);
    if (Math.hypot(dx, dy) < 6) return;
    const angle = Math.atan2(dy, dx);
    let delta = angle - wheelDragRef.current.prevAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    wheelDragRef.current.prevAngle = angle;
    applyWheelDeg(wheelDragRef.current.deg + (delta * 180) / Math.PI * 1.35);
  };

  const handleWheelPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelDragRef.current.pointerId !== e.pointerId) return;
    e.stopPropagation();
    wheelDragRef.current = { pointerId: null, prevAngle: 0, deg: 0 };
    setWheelActive(false);
    setWheelDeg(0);
    syncTouchDrive({ steer: 0 });
    try {
      wheelRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4 md:p-5 select-none"
    >
      {/* TOP PERIMETER CLUSTER */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Era Indicator, Weather, Interior Badge, Clock & Guided Objective */}
        <div className="flex flex-col gap-1.5 sm:gap-2 max-w-[230px] sm:max-w-sm">
          <div className={`flex flex-wrap items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded border ${cardBg}`}>
            <div
              className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold tracking-wider uppercase ${
                isPast
                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                  : 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/40'
              }`}
            >
              {isPast ? t.eraPast : t.eraPresent}
            </div>
            <div className="flex items-center gap-1 text-[11px] sm:text-xs text-slate-300 font-mono tabular-nums">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
              <span>{formatClock(hud.timeOfDay)}</span>
            </div>
            <button
              onClick={onCycleWeather}
              title={t.weatherBtn}
              className="pointer-events-auto flex items-center gap-1 text-[11px] text-slate-200 hover:text-cyan-300 border-s border-slate-700 ps-2 cursor-pointer"
            >
              <WeatherIcon weather={hud.weather} />
              <span className="hidden sm:inline">{t.weatherLabels[hud.weather]}</span>
            </button>
          </div>

          {hud.currentInterior && (
            <div className="flex items-center gap-2 px-2.5 sm:px-3.5 py-1.5 rounded border border-fuchsia-400/50 bg-[#140e24]/90 text-xs text-fuchsia-200">
              <Building2 className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
              <span className="font-semibold truncate">
                {t.insideBadge}: {isFa ? hud.currentInterior.nameFa : hud.currentInterior.name}
              </span>
            </div>
          )}

          <div className={`px-2.5 sm:px-3.5 py-2 rounded border ${cardBg}`}>
            <div className="flex items-center justify-between gap-2 mb-0.5 sm:mb-1">
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-amber-300/95 font-semibold">
                {t.activeObjective} ({guide.stepNumber}/{guide.totalSteps})
              </span>
              <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-mono tabular-nums text-cyan-300">
                <Navigation
                  className="w-3 h-3"
                  style={{ transform: `rotate(${wpBearingDeg}deg)`, color: wpColor }}
                />
                {wpDist} {t.distanceAway}
              </span>
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-100 leading-snug">
              {isFa ? guide.textFa : guide.textEn}
            </div>
            <div className="hidden sm:block text-[11px] text-slate-400 mt-1 leading-snug">
              {isFa ? guide.subHintFa : guide.subHintEn}
            </div>
          </div>

          {remotePlayers.length > 0 && (
            <div className={`px-3 py-1.5 rounded border ${cardBg} flex items-center justify-between gap-3 pointer-events-auto`}>
              <div className="flex items-center gap-2 text-xs text-slate-200">
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  {remotePlayers[0].name} ·{' '}
                  <span className={remotePlayers[0].era === 'past' ? 'text-amber-300' : 'text-cyan-300'}>
                    {remotePlayers[0].era === 'past' ? '1996' : '2026'}
                  </span>
                </span>
              </div>
              <button
                onClick={onSendCoopPing}
                className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-600 cursor-pointer"
              >
                {t.ping}
              </button>
            </div>
          )}
        </div>

        {/* HP, Wanted Stars, Temporal Energy, Radar & Quick Actions */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2">
          <div className={`flex flex-wrap items-center justify-end gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded border ${cardBg}`}>
            {/* Player HP Bar */}
            <div className="flex items-center gap-1.5" dir="ltr" title={t.healthLabel}>
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              <div className="w-14 sm:w-20 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full ${hpColor} transition-all duration-150`} style={{ width: `${hpPct}%` }} />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-200">{hpPct}%</span>
            </div>

            {/* Temporal Energy Bar */}
            <div className="hidden sm:flex items-center gap-1.5 border-s border-slate-700 ps-2.5" dir="ltr">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <div className="w-16 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${hud.temporalEnergy}%` }}
                />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-cyan-300">{hud.temporalEnergy}%</span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 sm:border-s border-slate-700 sm:ps-2.5 pointer-events-auto">
              <button
                onClick={onScannerPulse}
                title={t.emitPulse}
                className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 text-cyan-300 border border-slate-700 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onOpenDevice}
                title={t.deviceTitle}
                className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 text-amber-300 border border-slate-700 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onOpenJournal}
                title={t.journalTitle}
                className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onToggleMute}
                className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={onOpenPause}
                className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* GTA Wanted Stars Banner */}
          {hud.wantedLevel > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-rose-500/60 bg-[#1c0a12]/95 shadow">
              <span className="text-[10px] font-bold tracking-wider text-rose-300 uppercase">{t.wantedLabel}</span>
              <div className="flex items-center gap-0.5" dir="ltr">
                {[1, 2, 3, 4].map((lvl) => (
                  <Star
                    key={lvl}
                    className={`w-3.5 h-3.5 ${
                      lvl <= hud.wantedLevel
                        ? 'text-amber-300 fill-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Interactive Circular Qazvin Radar (Click / Tap or press [M] to expand full city map) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMap();
            }}
            onTouchStart={(e) => e.stopPropagation()}
            title={t.mapOpenHint}
            aria-label={t.mapTitle}
            className={`pointer-events-auto cursor-pointer w-16 h-16 sm:w-24 sm:h-24 rounded-full border ${cardBg} hover:border-cyan-400/80 active:scale-95 transition-all relative overflow-hidden group`}
            dir="ltr"
          >
            <svg viewBox="-65 -65 130 130" className="w-full h-full">
              <g transform={`scale(0.55) translate(${-hud.playerPos.x}, ${-hud.playerPos.z})`}>
                <path d={radarPaths.riverD} fill="none" stroke="#0284c7" strokeWidth="6" opacity="0.55" />
                <path d={radarPaths.minorD} fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="2.4" />
                <path d={radarPaths.majorD} fill="none" stroke="rgba(226,232,240,0.62)" strokeWidth="4.4" strokeLinecap="round" />
                {QAZVIN_ROUNDABOUTS.map((rb) => (
                  <circle key={rb.id} cx={rb.x} cy={rb.z} r={Math.max(4, rb.r)} fill="none" stroke="rgba(251,191,36,0.7)" strokeWidth="2.4" />
                ))}
                {radarRouteD && (
                  <path
                    d={radarRouteD}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="6.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
              <circle cx="0" cy="0" r="60" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="1" />
              <circle cx="0" cy="0" r="30" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
              <text x="-3" y="-51" fill="#94a3b8" fontSize="8" fontWeight="bold">N</text>

              {TIME_ANCHORS.map((a) => {
                const rx = (a.x - hud.playerPos.x) * 0.55;
                const rz = (a.z - hud.playerPos.z) * 0.55;
                const cl = Math.hypot(rx, rz);
                const scale = cl > 54 ? 54 / cl : 1;
                return <circle key={a.id} cx={rx * scale} cy={rz * scale} r="2.3" fill="#22d3ee" opacity="0.85" />;
              })}

              {navDestRadar && (
                <g transform={`translate(${navDestRadar.x.toFixed(1)}, ${navDestRadar.y.toFixed(1)})`}>
                  <circle cx="0" cy="0" r="5" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1.4" />
                  <circle cx="0" cy="0" r="2.3" fill="#ffffff" />
                </g>
              )}

              <g transform={`translate(${(wpRx * wpScale).toFixed(1)}, ${(wpRz * wpScale).toFixed(1)})`}>
                <circle cx="0" cy="0" r="5.5" fill="none" stroke={wpColor} strokeWidth="1.4" />
                <polygon points="0,-4 4,0 0,4 -4,0" fill={wpColor} />
              </g>

              {remotePlayers.map((rp) => {
                const rx = (rp.x - hud.playerPos.x) * 0.55;
                const rz = (rp.z - hud.playerPos.z) * 0.55;
                const cl = Math.hypot(rx, rz);
                const scale = cl > 54 ? 54 / cl : 1;
                return <circle key={rp.id} cx={rx * scale} cy={rz * scale} r="3" fill="#f59e0b" />;
              })}

              <polygon
                points="0,-5 4,4 -4,4"
                fill="#f8fafc"
                transform={`rotate(${180 - (hud.playerPos.yaw * 180) / Math.PI})`}
              />
            </svg>
            <div className="absolute top-1 right-2 sm:top-1.5 sm:right-2.5 flex items-center gap-0.5 px-1 py-0.2 rounded bg-slate-950/85 border border-cyan-500/40 text-[8px] sm:text-[9px] font-mono font-bold text-cyan-300 group-hover:bg-cyan-500 group-hover:text-slate-950 transition-colors">
              <Maximize2 className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
              <span>M</span>
            </div>
            <div className="hidden sm:block absolute bottom-1 inset-x-0 text-center text-[9px] font-mono tabular-nums text-slate-300 bg-slate-950/75">
              {Math.round(hud.playerPos.x)}, {Math.round(hud.playerPos.z)}
            </div>
          </button>

          {currentRoad?.name && (
            <div className={`px-2 py-0.5 rounded border text-[10px] font-medium text-amber-200 max-w-[160px] truncate ${cardBg}`}>
              {currentRoad.name}
            </div>
          )}

          {multiplayerMode === 'local_sim' && (
            <div className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/90 border border-amber-500/40 text-amber-200">
              {t.localSimBadge}
            </div>
          )}
        </div>
      </div>

      {/* ACTIVE GPS TURN-BY-TURN BANNER (Top-Center, non-occluding) */}
      {hud.navigationRoute && (
        <div className="fixed top-2.5 sm:top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[min(90vw,390px)]">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-emerald-400/70 bg-[#061512]/95 shadow-xl text-slate-100">
            <div className="w-8 h-8 rounded-md bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0 text-emerald-300">
              {hud.navigationRoute.nextTurn.direction === 'left' ? (
                <CornerUpLeft className="w-5 h-5" />
              ) : hud.navigationRoute.nextTurn.direction === 'right' ? (
                <CornerUpRight className="w-5 h-5" />
              ) : hud.navigationRoute.nextTurn.direction === 'uturn' ? (
                <RotateCcw className="w-5 h-5" />
              ) : hud.navigationRoute.nextTurn.direction === 'arrive' ? (
                <Flag className="w-5 h-5" />
              ) : (
                <ArrowUp className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                <span>
                  {hud.navigationRoute.nextTurn.direction === 'left'
                    ? t.navTurnLeft
                    : hud.navigationRoute.nextTurn.direction === 'right'
                      ? t.navTurnRight
                      : hud.navigationRoute.nextTurn.direction === 'uturn'
                        ? t.navTurnUturn
                        : hud.navigationRoute.nextTurn.direction === 'arrive'
                          ? t.navArrive
                          : t.navTurnStraight}
                </span>
                <span className="font-mono text-[11px] text-white bg-emerald-600/40 px-1.5 py-0.2 rounded" dir="ltr">
                  {hud.navigationRoute.nextTurn.distToTurn}m
                </span>
              </div>
              <div className="text-[11px] text-slate-300 truncate mt-0.5">
                {hud.navigationRoute.nextTurn.streetName} ·{' '}
                <span className="text-emerald-300 font-mono">
                  {t.navRemaining}: {hud.navigationRoute.remainingDistanceMeters}m
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearNavigation}
              title={t.mapCancelNavBtn}
              className="p-1.5 rounded hover:bg-emerald-900/60 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TOASTS (Top-Center, non-occluding) */}
      {hud.toastQueue.length > 0 && (
        <div className={`fixed ${hud.navigationRoute ? 'top-24' : 'top-20'} left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[min(90vw,440px)] pointer-events-none`}>
          {hud.toastQueue.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-2.5 rounded border shadow-lg bg-[#0a111a]/95 ${
                toast.tone === 'emerald'
                  ? 'border-emerald-400/50 text-emerald-100'
                  : toast.tone === 'amber'
                    ? 'border-amber-400/50 text-amber-100'
                    : 'border-cyan-400/50 text-cyan-100'
              }`}
            >
              <div className="text-xs font-semibold tracking-wide">{toast.title}</div>
              <div className="text-[11px] text-slate-300 mt-0.5">{toast.detail}</div>
            </div>
          ))}
        </div>
      )}

      {/* BOTTOM PERIMETER: Prompts, Speedometer & Desktop/Touch Controls */}
      <div className="flex flex-col gap-2">
        {/* Center Contextual Prompts (works above touch cluster on mobile) */}
        <div className="mx-auto flex flex-col items-center gap-1.5">
          {hud.inVehicle && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded border border-emerald-400/60 bg-[#081512]/95 shadow-lg">
              <div className="flex items-center gap-1.5 pe-1">
                <Gauge className="w-4 h-4 text-emerald-300" />
                <span className="text-sm font-mono font-bold text-emerald-200 tabular-nums" dir="ltr">
                  {hud.vehicleSpeedKmh} KM/H
                </span>
              </div>
              <button
                onClick={onCycleVehicleCam}
                className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-cyan-200 cursor-pointer"
              >
                <Camera className="w-3 h-3 text-cyan-300" />
                <span>{t.camBtn}: {t.camModeLabels[hud.vehicleCameraMode]}</span>
              </button>
              <button
                onClick={onToggleLights}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                  hud.headlightsOn
                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                <Lightbulb className="w-3 h-3" />
                <span>{t.lightsBtn}</span>
              </button>
              <button
                onClick={onHorn}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-slate-200 cursor-pointer"
              >
                {t.hornBtn}
              </button>
              <button
                onClick={onToggleVehicle}
                className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-[10px] font-bold text-rose-200 cursor-pointer"
              >
                {t.exitCarBtn}
              </button>
            </div>
          )}

          {!hud.inVehicle && hud.nearPedestrian && (
            <button
              onClick={onPunch}
              className={`pointer-events-auto flex items-center gap-2 px-3 py-1 rounded border text-xs shadow cursor-pointer ${
                hud.nearPedestrian.hostile
                  ? 'border-rose-400/70 bg-[#240b12]/95 text-rose-100'
                  : 'border-slate-600 bg-[#0d141d]/90 text-slate-200'
              }`}
            >
              <Swords className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-semibold">
                {isFa ? hud.nearPedestrian.nameFa : hud.nearPedestrian.name}
              </span>
              {hud.nearPedestrian.hostile && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/30 text-rose-200 font-bold">
                  {t.hostileBadge}
                </span>
              )}
              <span className="text-[10px] font-mono text-slate-300" dir="ltr">
                {Math.max(0, Math.round(hud.nearPedestrian.hp))}%
              </span>
            </button>
          )}

          {!hud.inVehicle && hud.nearVehicle && (
            <button
              onClick={onToggleVehicle}
              className="pointer-events-auto flex items-center gap-2 px-3.5 py-1.5 rounded border border-emerald-400/60 bg-[#091815]/95 text-xs text-emerald-200 hover:bg-emerald-950 transition-colors cursor-pointer shadow-lg"
            >
              <Car className="w-4 h-4 text-emerald-300" />
              <span className="font-semibold">
                {t.enterCarPrompt}: {isFa ? hud.nearVehicle.labelFa : hud.nearVehicle.label}
              </span>
              <span className="font-mono font-bold text-emerald-300">{t.pressF}</span>
            </button>
          )}

          {hud.nearAnchor && (
            <button
              onClick={onOpenDevice}
              className="pointer-events-auto px-3.5 py-1.5 rounded border border-cyan-400/50 bg-[#0b1522]/95 text-xs text-cyan-200 hover:bg-cyan-950 transition-colors cursor-pointer"
            >
              {t.timeAnchorReady}:{' '}
              <span className="font-semibold">{isFa ? hud.nearAnchor.nameFa : hud.nearAnchor.name}</span> —{' '}
              <span className="font-mono font-bold text-cyan-300">{t.pressQ}</span>
            </button>
          )}

          {hud.nearInteractable && (
            <button
              onClick={onTouchInteract}
              className="pointer-events-auto px-3.5 py-2 rounded border border-amber-400/60 bg-[#0d141d]/95 text-xs sm:text-sm text-slate-100 shadow-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="font-semibold text-amber-300">
                {isFa ? hud.nearInteractable.nameFa : hud.nearInteractable.name}
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="text-[11px] sm:text-xs text-slate-200">
                {isFa ? hud.nearInteractable.hintFa : hud.nearInteractable.hint}
              </span>
            </button>
          )}
        </div>

        {/* Bottom Controls Bar */}
        <div className="flex items-end justify-between gap-2 sm:gap-4" dir="ltr">
          {showTouchControls ? (
            hud.inVehicle ? (
              /* TOUCH DRIVING CONTROLS: Interactive Rotary Steering Wheel */
              <div
                ref={wheelRef}
                onPointerDown={handleWheelPointerDown}
                onPointerMove={handleWheelPointerMove}
                onPointerUp={handleWheelPointerEnd}
                onPointerCancel={handleWheelPointerEnd}
                role="slider"
                aria-label={isFa ? 'فرمان خودرو' : 'Steering Wheel'}
                aria-valuemin={-115}
                aria-valuemax={115}
                aria-valuenow={Math.round(wheelDeg)}
                className="w-32 h-32 rounded-full pointer-events-auto touch-none select-none cursor-grab active:cursor-grabbing relative flex items-center justify-center"
              >
                {/* Fixed subtle outer angle ring */}
                <div className="absolute inset-0 rounded-full border border-slate-600/60 bg-[#080e16]/75 shadow-xl pointer-events-none" />
                {/* Rotating Sport Steering Wheel SVG */}
                <svg
                  viewBox="-60 -60 120 120"
                  className={`w-full h-full drop-shadow-lg pointer-events-none ${
                    wheelActive ? '' : 'transition-transform duration-150 ease-out'
                  }`}
                  style={{ transform: `rotate(${wheelDeg}deg)` }}
                >
                  {/* Grip Rim Outer & Inner Ring */}
                  <circle cx="0" cy="0" r="46" fill="none" stroke="#1e293b" strokeWidth="14" />
                  <circle cx="0" cy="0" r="46" fill="none" stroke="#334155" strokeWidth="10" />
                  <circle cx="0" cy="0" r="46" fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="3 5" opacity="0.65" />
                  {/* Top 12-o'clock Racing Center Stripe */}
                  <rect x="-3.5" y="-53" width="7" height="14" rx="2" fill="#f59e0b" />
                  {/* Brushed Metallic Left / Right / Bottom Spokes */}
                  <path d="M -41 -2 L -14 -4 L -14 7 L -41 6 Z" fill="#64748b" stroke="#0f172a" strokeWidth="1" />
                  <path d="M 41 -2 L 14 -4 L 14 7 L 41 6 Z" fill="#64748b" stroke="#0f172a" strokeWidth="1" />
                  <path d="M -6 14 L 6 14 L 5 41 L -5 41 Z" fill="#64748b" stroke="#0f172a" strokeWidth="1" />
                  {/* Center Airbag / Horn Hub */}
                  <circle cx="0" cy="0" r="15" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.2" />
                  <circle cx="0" cy="0" r="6" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
                  <circle cx="0" cy="0" r="2" fill="#22d3ee" />
                </svg>
              </div>
            ) : (
              /* TOUCH ON-FOOT: Virtual Analog Stick */
              <div
                ref={stickRef}
                className="w-28 h-28 rounded-full border-2 border-slate-500/80 bg-[#0b121c]/80 relative pointer-events-auto touch-none flex items-center justify-center"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  if (e.targetTouches[0]) updateStickFromTouch(e.targetTouches[0].clientX, e.targetTouches[0].clientY);
                }}
                onTouchMove={(e) => {
                  e.stopPropagation();
                  if (e.targetTouches[0]) updateStickFromTouch(e.targetTouches[0].clientX, e.targetTouches[0].clientY);
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  resetStick();
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  resetStick();
                }}
              >
                <div
                  className="w-11 h-11 rounded-full bg-cyan-400/85 border border-white/60 shadow"
                  style={{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }}
                />
              </div>
            )
          ) : (
            <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded border border-slate-800/80 bg-[#0a1017]/80 text-[11px] text-slate-400">
              <span>{t.hudTip}</span>
            </div>
          )}

          {showTouchControls ? (
            hud.inVehicle ? (
              /* TOUCH DRIVING CONTROLS: Cam, Lights, Horn + Brake, Gas & Exit */
              <div className="flex flex-col items-end gap-2 pointer-events-auto touch-none">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={onCycleVehicleCam}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0b121c]/90 border border-slate-600 text-[10px] font-bold text-cyan-300"
                  >
                    {t.camModeLabels[hud.vehicleCameraMode]}
                  </button>
                  <button
                    onClick={onToggleLights}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold ${
                      hud.headlightsOn
                        ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                        : 'bg-[#0b121c]/90 border-slate-600 text-slate-300'
                    }`}
                  >
                    {t.lightsBtn}
                  </button>
                  <button
                    onClick={onHorn}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0b121c]/90 border border-slate-600 text-[10px] font-bold text-slate-200"
                  >
                    {t.hornBtn}
                  </button>
                </div>
                <div className="flex items-end gap-2">
                  <button
                    onClick={onToggleVehicle}
                    className="w-14 h-12 rounded-xl bg-rose-600/90 border border-rose-300 text-[10px] font-bold text-white shadow"
                  >
                    {t.exitCarBtn}
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      syncTouchDrive({ brake: true });
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      syncTouchDrive({ brake: false });
                    }}
                    onPointerCancel={() => syncTouchDrive({ brake: false })}
                    className="w-16 h-16 rounded-xl bg-amber-600/85 active:bg-amber-500 border-2 border-amber-300 text-[11px] font-bold text-slate-950 shadow touch-none"
                  >
                    {t.touchBrake}
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      syncTouchDrive({ gas: true });
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      syncTouchDrive({ gas: false });
                    }}
                    onPointerCancel={() => syncTouchDrive({ gas: false })}
                    className="w-16 h-20 rounded-xl bg-emerald-500/90 active:bg-emerald-400 border-2 border-emerald-200 text-xs font-bold text-slate-950 shadow-lg touch-none"
                  >
                    {t.touchGas}
                  </button>
                </div>
              </div>
            ) : (
              /* TOUCH ON-FOOT: 2-Row Action Cluster including PUNCH */
              <div className="flex flex-col items-end gap-2 pointer-events-auto touch-none">
                <div className="flex items-center gap-2">
                  <button
                    onClick={onScannerPulse}
                    className="px-2.5 py-1.5 rounded-full bg-[#0b121c]/90 border border-slate-600 text-[10px] font-bold text-cyan-300"
                  >
                    {t.touchScan}
                  </button>
                  <button
                    onClick={onOpenDevice}
                    className={`px-2.5 py-1.5 rounded-full border text-[10px] font-bold ${
                      hud.nearAnchor
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                        : 'bg-[#0b121c]/90 text-amber-300 border-slate-600'
                    }`}
                  >
                    {t.touchTime}
                  </button>
                  <button
                    onClick={onToggleVehicle}
                    className={`px-2.5 py-1.5 rounded-full border text-[10px] font-bold flex items-center gap-1 ${
                      hud.nearVehicle
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-[#0b121c]/90 text-slate-300 border-slate-600'
                    }`}
                  >
                    <Car className="w-3 h-3" />
                    {t.touchDrive}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={onPunch}
                    className="w-12 h-12 rounded-full bg-rose-600/85 active:bg-rose-500 border border-rose-300 text-[10px] font-bold text-white shadow"
                  >
                    {t.touchPunch}
                  </button>
                  <button
                    onClick={() => {
                      const next = !touchSprint;
                      setTouchSprint(next);
                      onTouchMove(stickOffset.x / 28, stickOffset.y / 28, next);
                    }}
                    className={`w-12 h-12 rounded-full border text-[10px] font-bold ${
                      touchSprint ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-[#0b121c]/85 text-slate-200 border-slate-600'
                    }`}
                  >
                    {t.touchRun}
                  </button>
                  <button
                    onClick={onTouchJump}
                    className="w-12 h-12 rounded-full bg-[#0b121c]/85 border border-slate-600 text-[10px] font-bold text-slate-100"
                  >
                    {t.touchJump}
                  </button>
                  <button
                    onClick={onTouchInteract}
                    className={`w-14 h-14 rounded-full border text-[11px] font-bold shadow-lg ${
                      hud.nearInteractable
                        ? 'bg-amber-400 border-amber-200 text-slate-950'
                        : 'bg-cyan-500 border-cyan-300 text-slate-950'
                    }`}
                  >
                    {t.touchUse}
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="hidden md:block text-[11px] font-mono tabular-nums text-slate-500 px-2 py-1 rounded bg-[#0a1017]/80 border border-slate-800/70">
              {hud.fps} FPS
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
