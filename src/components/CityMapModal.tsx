import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Car,
  Compass,
  Crosshair,
  Layers,
  Map as MapIcon,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { HudState, Language, RemotePlayerState, TimelineFlags } from '../types/game';
import { TIME_ANCHORS } from '../engine/butterflyEngine';
import {
  QAZVIN_CITY_BLOCKS,
  QAZVIN_DISTRICTS,
  QAZVIN_PARKS,
  QAZVIN_POIS,
  QAZVIN_PROJECTION,
  QAZVIN_ROADS,
  QAZVIN_ROUNDABOUTS,
  QAZVIN_WATERWAYS,
} from '../engine/qazvinGeoData';
import { BARAJIN_PARK_ROADS, EXPLORE_BOUNDS, getNearestRoadInfo, LANDMARKS } from '../engine/terrain';
import { describeQazvinLocation, findQazvinRoute } from '../engine/navigation';
import { getUiText } from '../i18n/translations';

interface CityMapModalProps {
  language: Language;
  hud: HudState;
  flags: TimelineFlags;
  remotePlayers: RemotePlayerState[];
  onStartNavigation: (x: number, z: number, name: string, nameFa: string) => void;
  onClearNavigation: () => void;
  onClose: () => void;
}

interface MapLandmarkMeta {
  id: string;
  x: number;
  z: number;
  name: string;
  nameFa: string;
  category: 'heritage' | 'building' | 'mission' | 'gate';
  descEn: string;
  descFa: string;
}

const MAP_LANDMARKS: MapLandmarkMeta[] = [
  {
    id: 'sabzeh',
    x: LANDMARKS.VILLAGE_SQUARE.x,
    z: LANDMARKS.VILLAGE_SQUARE.z,
    name: 'Sabzeh Meydan & Chehel Sotoun',
    nameFa: 'سبزه‌میدان و کاخ چهلستون',
    category: 'heritage',
    descEn: 'Historic heart of Qazvin with central Time Anchor & Chehel Sotoun Pavilion.',
    descFa: 'قلب تاریخی قزوین با لنگر زمانی مرکزی و عمارت چهلستون.',
  },
  {
    id: 'ali_qapu',
    x: LANDMARKS.ALI_QAPU_GATE.x,
    z: LANDMARKS.ALI_QAPU_GATE.z,
    name: 'Ali Qapu Safavid Gate',
    nameFa: 'سردر عالی‌قاپو (خیابان سپه)',
    category: 'heritage',
    descEn: 'Safavid ceremonial gateway straddling Sepah Street.',
    descFa: 'سردر تاریخی دوره صفویه بر فراز خیابان سپه.',
  },
  {
    id: 'sad_saltaneh',
    x: LANDMARKS.SAD_AL_SALTANEH.x,
    z: LANDMARKS.SAD_AL_SALTANEH.z,
    name: "Sa'd al-Saltaneh Caravanserai & Café",
    nameFa: 'سرای سعدالسلطنه و کافه سنتی',
    category: 'building',
    descEn: 'Enterable Café inside the vaulted Qajar caravanserai (+40 HP & +25% Energy).',
    descFa: 'کافه و شیرینی‌سرای قابل ورود در سرای سعدالسلطنه (+۴۰ سلامتی و +۲۵٪ انرژی).',
  },
  {
    id: 'jameh',
    x: LANDMARKS.HARBOR_PIER.x,
    z: LANDMARKS.HARBOR_PIER.z,
    name: 'Masjed-e Jameh Atigh',
    nameFa: 'مسجد جامع عتیق قزوین',
    category: 'heritage',
    descEn: 'Ancient brick mosque & four-iwan courtyard at the south end of Sepah St.',
    descFa: 'مسجد جامع تاریخی با شبستان آجری و گنبد فیروزه‌ای در جنوب سپه.',
  },
  {
    id: 'sardar',
    x: LANDMARKS.LIGHTHOUSE.x,
    z: LANDMARKS.LIGHTHOUSE.z,
    name: 'Sardar Ab-Anbar & Beacon Tower',
    nameFa: 'آب‌انبار سردار و برج راهنما',
    category: 'mission',
    descEn: 'Twin windcatchers & optical beacon tower in southern Qazvin.',
    descFa: 'آب‌انبار بزرگ سردار با دو بادگیر و برج راهنمای اصلی شهر.',
  },
  {
    id: 'arnazak_bridge',
    x: LANDMARKS.BRIDGE.x,
    z: LANDMARKS.BRIDGE.z,
    name: 'Arnazak Bridge (Navab-Imam Khomeini)',
    nameFa: 'پل نواب صفوی بر رودخانه ارنزک',
    category: 'mission',
    descEn: 'Crosses the western Arnazak seasonal river valley.',
    descFa: 'پل ارتباطی بلوار امام خمینی بر روی مسیل ارنزک.',
  },
  {
    id: 'hamam_qajar',
    x: LANDMARKS.BOATHOUSE.x,
    z: LANDMARKS.BOATHOUSE.z,
    name: 'Hamam Qajar Museum',
    nameFa: 'موزه حمام قجر (خیابان عبید زاکانی)',
    category: 'heritage',
    descEn: 'Tile-domed Qajar bathhouse museum northwest of Sabzeh Meydan.',
    descFa: 'حمام تاریخی قجر در بافت قدیم شهر.',
  },
  {
    id: 'workshop',
    x: LANDMARKS.WORKSHOP.x,
    z: LANDMARKS.WORKSHOP.z,
    name: 'Dabbaghan Coppersmith Workshop',
    nameFa: 'کارگاه مسگری و آهنگری دباغان',
    category: 'mission',
    descEn: '1996 craftsman forge holding bridge timbers, shutter pins & the Fresnel Prism.',
    descFa: 'محل نگهداری الوار پل، بست‌های طوفان‌گیر و منشور نوری در ۱۹۹۶.',
  },
  {
    id: 'sluice_mill',
    x: LANDMARKS.SLUICE_MILL.x,
    z: LANDMARKS.SLUICE_MILL.z,
    name: 'Arnazak Qanat Sluice Mill',
    nameFa: 'آسیاب و دریچه قنات ارنزک',
    category: 'mission',
    descEn: 'Turn the 1996 sluice wheel to drain the lower creek bed in 2026.',
    descFa: 'با چرخاندن دریچه قنات در ۱۹۹۶، بستر رودخانه در ۲۰۲۶ خشک می‌شود.',
  },
  {
    id: 'house',
    x: 36,
    z: -14.2,
    name: 'Qajar Courtyard Residence',
    nameFa: 'خانه تاریخی قاجار (طالقانی)',
    category: 'building',
    descEn: 'Enterable traditional residence near Taleghani St (Rest & Hi-Fi Radio).',
    descFa: 'ساختمان مسکونی قابل ورود کنار طالقانی (استراحت و رادیو).',
  },
  {
    id: 'bank',
    x: 72,
    z: -14,
    name: 'Taleghani National Bank',
    nameFa: 'بانک ملی شعبه طالقانی - خیام',
    category: 'building',
    descEn: 'Enterable bank with marble lobby, tellers & central steel vault.',
    descFa: 'بانک قابل ورود با باجه‌های فعال و گاوصندوق مرکزی.',
  },
  {
    id: 'office',
    x: 68,
    z: -67,
    name: 'Khayyam Engineering Offices',
    nameFa: 'ساختمان مهندسی خیام',
    category: 'building',
    descEn: 'Enterable office complex tracking Qazvin’s temporal power grid.',
    descFa: 'ساختمان اداری قابل ورود با ترمینال کنترل شبکه برق شهر.',
  },
  {
    id: 'club',
    x: 82,
    z: -147.2,
    name: 'Nowruzian Horizon Lounge',
    nameFa: 'تالار و کافه شبانه خیام - نوروزیان',
    category: 'building',
    descEn: 'Enterable party lounge with DJ booth & VIP bar (clears Wanted Level).',
    descFa: 'تالار موسیقی و کافه شبانه قابل ورود (پاک کردن سطح تعقیب پلیس).',
  },
  {
    id: 'clocktower',
    x: LANDMARKS.CHAPEL_RUIN.x,
    z: LANDMARKS.CHAPEL_RUIN.z,
    name: 'Baladiyeh Historic Clocktower',
    nameFa: 'برج ساعت بلدیه قزوین',
    category: 'heritage',
    descEn: 'Intact Qajar brick clocktower in 1996; collapsed ruins in 2026.',
    descFa: 'برج ساعت سالم در سال ۱۹۹۶ که در ۲۰۲۶ ویران شده است.',
  },
  {
    id: 'research',
    x: LANDMARKS.RESEARCH_STATION.x,
    z: LANDMARKS.RESEARCH_STATION.z,
    name: 'Daneshgah Research Station',
    nameFa: 'ایستگاه تحقیقاتی شهرک دانشگاه',
    category: 'mission',
    descEn: 'Dr. Clara Thorne’s 1996 temporal survey mast & incident logs.',
    descFa: 'مرکز تحقیقاتی دکتر کلارا تورن و اسناد حادثه ۱۹۹۶.',
  },
  {
    id: 'barajin',
    x: LANDMARKS.TEMPORAL_FACILITY.x,
    z: LANDMARKS.TEMPORAL_FACILITY.z,
    name: 'Barajin Mountain Observatory',
    nameFa: 'رصدخانه زیرزمینی کوهستان باراجین',
    category: 'mission',
    descEn: 'Subsurface Chronos bulkhead in northern Barajin foothills.',
    descFa: 'پناهگاه و رصدخانه زیرزمینی در دامنه‌های شمالی باراجین.',
  },
  {
    id: 'darb_koushk',
    x: LANDMARKS.DARB_KOUSHK_GATE.x,
    z: LANDMARKS.DARB_KOUSHK_GATE.z,
    name: 'Darb-e Koushk Historic Gate',
    nameFa: 'دروازه تاریخی درب کوشک',
    category: 'gate',
    descEn: 'Tile-arched northern gateway of old Qazvin.',
    descFa: 'دروازه تاریخی با کاشی‌کاری لاجوردی در شمال بافت قدیم شهر.',
  },
  {
    id: 'tehran_qadim',
    x: LANDMARKS.TEHRAN_QADIM_GATE.x,
    z: LANDMARKS.TEHRAN_QADIM_GATE.z,
    name: 'Tehran Qadim Gate',
    nameFa: 'دروازه تهران قدیم',
    category: 'gate',
    descEn: 'Iconic southeastern Qajar gateway on Tehran Qadim Square.',
    descFa: 'دروازه تاریخی و معروف تهران قدیم در میدان تهران قدیم.',
  },
  {
    id: 'shahid_babaei_jet',
    x: LANDMARKS.SHAHID_BABAEI_JET.x,
    z: LANDMARKS.SHAHID_BABAEI_JET.z,
    name: 'Shahid Babaei F-5 Jet Monument',
    nameFa: 'المان هواپیمای جنگنده شهید بابایی',
    category: 'heritage',
    descEn: 'Elevated F-5 Tiger II memorial jet at the entrance of Shahid Babaei Blvd.',
    descFa: 'جنگنده یادمان شهید عباس بابایی بر فراز پایه سنگی در ابتدای خیابان شهید بابایی.',
  },
  {
    id: 'minoodar',
    x: 865.5,
    z: 177.3,
    name: 'Minoodar Sq (Gate of Paradise & Silk Road)',
    nameFa: 'میدان مینودر (دروازه بهشت و کاروان ابریشم)',
    category: 'heritage',
    descEn: 'Monumental Minoodar parabolic gateway arches and Silk Road camel caravan sculpture.',
    descFa: 'طاق‌های عظیم دروازه بهشت قزوین و مجسمه کاروان شتر جاده ابریشم در میدان مینودر.',
  },
  {
    id: 'barajin_bam',
    x: LANDMARKS.BARAJIN_TOWER.x,
    z: LANDMARKS.BARAJIN_TOWER.z,
    name: 'Boostan-e Fadak & Bam-e Qazvin (Barajin)',
    nameFa: 'بوستان باراجین و یادمان بام قزوین',
    category: 'heritage',
    descEn: 'Northern Alborz hillside forest park with Unknown Martyrs memorial arch overlooking Qazvin.',
    descFa: 'پارک جنگلی فدک باراجین و یادمان شهدای گمنام بر فراز ارتفاعات شمال قزوین.',
  },
  {
    id: 'barajin_wheel',
    x: LANDMARKS.BARAJIN_WHEEL.x,
    z: LANDMARKS.BARAJIN_WHEEL.z,
    name: 'Dalfak Amusement Park & Ferris Wheel',
    nameFa: 'چرخ‌وفلک شهربازی دالفک باراجین',
    category: 'mission',
    descEn: 'Giant illuminated Ferris wheel inside Boostan-e Fadak, Barajin.',
    descFa: 'چرخ‌وفلک بزرگ مجموعه تفریحی دالفک و دهکده طبیعت در بوستان باراجین.',
  },
  {
    id: 'barajin_bridge',
    x: LANDMARKS.BARAJIN_BRIDGE.x,
    z: LANDMARKS.BARAJIN_BRIDGE.z,
    name: 'Barajin Suspension Bridge',
    nameFa: 'پل معلق باراجین',
    category: 'mission',
    descEn: 'Cable-stayed canyon footbridge spanning the Barajin valley gorge.',
    descFa: 'پل معلق عابر پیاده بر فراز دره غربی بوستان باراجین.',
  },
];

const MAP_MIN_X = EXPLORE_BOUNDS.minX;
const MAP_MAX_X = EXPLORE_BOUNDS.maxX;
const MAP_MIN_Z = EXPLORE_BOUNDS.minZ;
const MAP_MAX_Z = EXPLORE_BOUNDS.maxZ;
const MAP_W = MAP_MAX_X - MAP_MIN_X; // 1800
const MAP_H = MAP_MAX_Z - MAP_MIN_Z; // 1990

export const CityMapModal: React.FC<CityMapModalProps> = ({
  language,
  hud,
  flags,
  remotePlayers,
  onStartNavigation,
  onClearNavigation,
  onClose,
}) => {
  const isFa = language === 'fa';
  const isPast = hud.era === 'past';
  const t = getUiText(language);

  const [zoom, setZoom] = useState(1.9);
  const [center, setCenter] = useState({ x: hud.playerPos.x * 0.65 + 40, z: hud.playerPos.z * 0.65 - 60 });
  const [showRoads, setShowRoads] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showAnchors, setShowAnchors] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('sabzeh');
  const [customPin, setCustomPin] = useState<{ x: number; z: number; name: string; nameFa: string } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    movedDist: number;
  }>({
    active: false,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
    movedDist: 0,
  });

  // Pre-build batched SVG path strings once across all 3,207 OSM Qazvin roads, 98 waterways, 82 parks & 1,876 city blocks
  const geoPaths = useMemo(() => {
    const buildPolyPath = (ptsList: Array<Array<[number, number]>>) => {
      let d = '';
      for (let i = 0; i < ptsList.length; i++) {
        const pts = ptsList[i];
        if (pts.length < 2) continue;
        d += `M${pts[0][0]} ${pts[0][1]}`;
        for (let j = 1; j < pts.length; j++) {
          d += ` L${pts[j][0]} ${pts[j][1]}`;
        }
      }
      return d;
    };

    const riverPts: Array<Array<[number, number]>> = [];
    const canalPts: Array<Array<[number, number]>> = [];
    for (const ww of QAZVIN_WATERWAYS) {
      if (ww.kind === 'river') riverPts.push(ww.pts);
      else canalPts.push(ww.pts);
    }

    let parksD = '';
    for (const pk of QAZVIN_PARKS) {
      if (pk.pts.length < 3) continue;
      parksD += `M${pk.pts[0][0]} ${pk.pts[0][1]}`;
      for (let i = 1; i < pk.pts.length; i++) {
        parksD += ` L${pk.pts[i][0]} ${pk.pts[i][1]}`;
      }
      parksD += ' Z';
    }

    const hwPts: Array<Array<[number, number]>> = [];
    const blvdPts: Array<Array<[number, number]>> = [];
    const streetPts: Array<Array<[number, number]>> = [];
    const tertPts: Array<Array<[number, number]>> = [];
    const alleyPts: Array<Array<[number, number]>> = [];
    const majorLabels: Array<{ x: number; z: number; name: string; kind: string }> = [];
    const seenNames = new Set<string>();

    for (const rd of [...QAZVIN_ROADS, ...BARAJIN_PARK_ROADS]) {
      if (rd.kind === 'highway') hwPts.push(rd.pts);
      else if (rd.kind === 'boulevard') blvdPts.push(rd.pts);
      else if (rd.kind === 'street') streetPts.push(rd.pts);
      else if (rd.kind === 'tertiary') tertPts.push(rd.pts);
      else alleyPts.push(rd.pts);

      if (rd.name && (rd.kind === 'highway' || rd.kind === 'boulevard' || rd.kind === 'street')) {
        const bucketKey = `${rd.name}_${Math.round(rd.pts[0][0] / 120)}_${Math.round(rd.pts[0][1] / 120)}`;
        if (!seenNames.has(bucketKey) && rd.pts.length >= 2) {
          seenNames.add(bucketKey);
          const mid = rd.pts[Math.floor(rd.pts.length / 2)];
          majorLabels.push({ x: mid[0], z: mid[1], name: rd.name, kind: rd.kind });
        }
      }
    }

    // Batch all 1,876 city block building footprints into a single fast SVG path
    let blocksD = '';
    for (const b of QAZVIN_CITY_BLOCKS) {
      const hw = b.w * 0.5;
      const hd = b.d * 0.5;
      const c = Math.cos(b.rotY);
      const s = Math.sin(b.rotY);
      const x1 = (b.x - hw * c + hd * s).toFixed(1);
      const z1 = (b.z - hw * s - hd * c).toFixed(1);
      const x2 = (b.x + hw * c + hd * s).toFixed(1);
      const z2 = (b.z + hw * s - hd * c).toFixed(1);
      const x3 = (b.x + hw * c - hd * s).toFixed(1);
      const z3 = (b.z + hw * s + hd * c).toFixed(1);
      const x4 = (b.x - hw * c - hd * s).toFixed(1);
      const z4 = (b.z - hw * s + hd * c).toFixed(1);
      blocksD += `M${x1} ${z1}L${x2} ${z2}L${x3} ${z3}L${x4} ${z4}Z`;
    }

    return {
      riverD: buildPolyPath(riverPts),
      canalD: buildPolyPath(canalPts),
      parksD,
      blocksD,
      highwayD: buildPolyPath(hwPts),
      boulevardD: buildPolyPath(blvdPts),
      streetD: buildPolyPath(streetPts),
      tertiaryD: buildPolyPath(tertPts),
      alleyD: buildPolyPath(alleyPts),
      majorLabels: majorLabels.slice(0, 85),
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const selectedLandmark = useMemo(
    () => MAP_LANDMARKS.find((l) => l.id === selectedId) || MAP_LANDMARKS[0],
    [selectedId],
  );

  const activeSelection = useMemo(() => {
    if (customPin) {
      return {
        x: customPin.x,
        z: customPin.z,
        name: customPin.name,
        nameFa: customPin.nameFa,
        isCustom: true,
        descEn: 'Custom map pin selected — press Navigate to display live route.',
        descFa: 'نقطه انتخاب‌شده روی نقشه — دکمه «مسیریابی» را بزنید تا مسیر روی صفحه نمایش داده شود.',
      };
    }
    return {
      x: selectedLandmark.x,
      z: selectedLandmark.z,
      name: selectedLandmark.name,
      nameFa: selectedLandmark.nameFa,
      isCustom: false,
      descEn: selectedLandmark.descEn,
      descFa: selectedLandmark.descFa,
    };
  }, [customPin, selectedLandmark]);

  const playerCellX = Math.round(hud.playerPos.x / 4) * 4;
  const playerCellZ = Math.round(hud.playerPos.z / 4) * 4;

  const previewRoute = useMemo(
    () =>
      findQazvinRoute(
        hud.playerPos.x,
        hud.playerPos.z,
        activeSelection.x,
        activeSelection.z,
        activeSelection.name,
        activeSelection.nameFa,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerCellX, playerCellZ, activeSelection.x, activeSelection.z, activeSelection.name, activeSelection.nameFa],
  );

  const previewRoutePathD = useMemo(() => {
    if (previewRoute.points.length < 2) return '';
    let d = `M${previewRoute.points[0][0].toFixed(1)} ${previewRoute.points[0][1].toFixed(1)}`;
    for (let i = 1; i < previewRoute.points.length; i++) {
      d += ` L${previewRoute.points[i][0].toFixed(1)} ${previewRoute.points[i][1].toFixed(1)}`;
    }
    return d;
  }, [previewRoute]);

  const activeRoutePathD = useMemo(() => {
    const pts = hud.navigationRoute?.points;
    if (!pts || pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
    }
    return d;
  }, [hud.navigationRoute]);

  const currentRoad = useMemo(
    () => getNearestRoadInfo(hud.playerPos.x, hud.playerPos.z),
    [hud.playerPos.x, hud.playerPos.z],
  );

  const vw = MAP_W / zoom;
  const vh = MAP_H / zoom;
  const viewMinX = center.x - vw * 0.5;
  const viewMinZ = center.z - vh * 0.5;
  const invZ = 1 / zoom;

  const centerOnPlayer = () => {
    setCenter({ x: hud.playerPos.x, z: hud.playerPos.z });
    setZoom((z) => Math.max(z, 3.6));
  };

  const resetView = () => {
    setZoom(1.0);
    setCenter({ x: EXPLORE_BOUNDS.centerX, z: EXPLORE_BOUNDS.centerZ });
  };

  const guide = hud.objectiveGuide;
  const playerRotDeg = 180 - (hud.playerPos.yaw * 180) / Math.PI;
  const wpDist = Math.round(Math.hypot(guide.targetX - hud.playerPos.x, guide.targetZ - hud.playerPos.z));

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-5 bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl h-[min(92vh,760px)] rounded-lg border border-cyan-500/45 bg-[#0a1018] text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#0e1722]">
          <div className="flex items-center gap-2.5">
            <MapIcon className="w-4 h-4 text-cyan-300" />
            <div>
              <h2 className="text-xs sm:text-sm font-bold tracking-wider uppercase text-amber-200">
                {t.mapTitle}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isPast ? t.eraPastFull : t.eraPresentFull}
                {currentRoad?.name ? (
                  <>
                    {' '}
                    · <span className="text-amber-300 font-medium">{currentRoad.name}</span>
                  </>
                ) : null}{' '}
                ·{' '}
                <span className="font-mono text-cyan-300" dir="ltr">
                  ({Math.round(hud.playerPos.x)}, {Math.round(hud.playerPos.z)})
                </span>
              </p>
            </div>
          </div>

          {/* Layer Toggles & Close */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { active: showRoads, toggle: () => setShowRoads((v) => !v), label: t.mapLayerRoads },
              { active: showLandmarks, toggle: () => setShowLandmarks((v) => !v), label: t.mapLayerLandmarks },
              { active: showVehicles, toggle: () => setShowVehicles((v) => !v), label: t.mapLayerVehicles },
              { active: showAnchors, toggle: () => setShowAnchors((v) => !v), label: t.mapLayerAnchors },
            ].map((item, idx) => (
              <button
                key={idx}
                onClick={item.toggle}
                className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                  item.active
                    ? 'border-cyan-400/60 bg-cyan-950/50 text-cyan-200'
                    : 'border-slate-700 bg-slate-900/70 text-slate-400'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>{item.label}</span>
              </button>
            ))}

            <button
              onClick={onClose}
              className="ms-1 p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="ESC / M"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Interactive Full Qazvin OSM Map Viewport */}
        <div
          ref={viewportRef}
          className="relative flex-1 overflow-hidden bg-[#0c141d] touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            dragRef.current = {
              active: true,
              lastX: e.clientX,
              lastY: e.clientY,
              startX: e.clientX,
              startY: e.clientY,
              movedDist: 0,
            };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const rect = viewportRef.current?.getBoundingClientRect();
            const pxW = rect?.width || 800;
            const pxH = rect?.height || 600;
            const dx = e.clientX - dragRef.current.lastX;
            const dy = e.clientY - dragRef.current.lastY;
            dragRef.current.movedDist += Math.hypot(dx, dy);
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
            if (dragRef.current.movedDist >= 5) {
              try {
                const el = e.currentTarget as HTMLElement;
                if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }
            const scalePerPx = Math.max(vw / pxW, vh / pxH);
            setCenter((prev) => ({
              x: Math.max(MAP_MIN_X, Math.min(MAP_MAX_X, prev.x - dx * scalePerPx)),
              z: Math.max(MAP_MIN_Z, Math.min(MAP_MAX_Z, prev.z - dy * scalePerPx)),
            }));
          }}
          onPointerUp={(e) => {
            const wasClick = dragRef.current.active && dragRef.current.movedDist < 6;
            dragRef.current.active = false;
            try {
              const el = e.currentTarget as HTMLElement;
              if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            if (
              wasClick &&
              !((e.target as HTMLElement).closest('button')) &&
              !((e.target as HTMLElement).closest('[data-map-landmark="true"]'))
            ) {
              const svg = svgRef.current;
              const ctm = svg?.getScreenCTM();
              if (svg && ctm) {
                const pt = svg.createSVGPoint();
                pt.x = e.clientX;
                pt.y = e.clientY;
                const worldPt = pt.matrixTransform(ctm.inverse());
                const wx = Math.max(MAP_MIN_X, Math.min(MAP_MAX_X, worldPt.x));
                const wz = Math.max(MAP_MIN_Z, Math.min(MAP_MAX_Z, worldPt.y));
                const place = describeQazvinLocation(wx, wz);
                setCustomPin({ x: wx, z: wz, name: place.name, nameFa: place.nameFa });
              }
            }
          }}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
          onWheel={(e) => {
            const factor = e.deltaY < 0 ? 1.18 : 0.85;
            setZoom((z) => Math.max(0.95, Math.min(14.0, Number((z * factor).toFixed(2)))));
          }}
        >
          {/* Floating Zoom & Center Controls */}
          <div className="absolute top-3 end-3 z-10 flex flex-col gap-1.5" dir="ltr">
            <button
              onClick={() => setZoom((z) => Math.min(14.0, Number((z * 1.4).toFixed(2))))}
              title={t.mapZoomIn}
              className="w-9 h-9 rounded border border-slate-600 bg-[#0d1622] hover:bg-slate-800 flex items-center justify-center text-slate-100 shadow cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.95, Number((z * 0.72).toFixed(2))))}
              title={t.mapZoomOut}
              className="w-9 h-9 rounded border border-slate-600 bg-[#0d1622] hover:bg-slate-800 flex items-center justify-center text-slate-100 shadow cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={centerOnPlayer}
              title={t.mapCenterPlayer}
              className="w-9 h-9 rounded border border-cyan-500/60 bg-[#0d1622] hover:bg-cyan-950 flex items-center justify-center text-cyan-300 shadow cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
            </button>
            <button
              onClick={resetView}
              title={t.mapResetView}
              className="w-9 h-9 rounded border border-slate-600 bg-[#0d1622] hover:bg-slate-800 flex items-center justify-center text-slate-300 shadow cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compass Rose & Legend Badge */}
          <div className="absolute top-3 start-3 z-10 flex flex-col gap-1.5 pointer-events-none">
            <div className="px-2.5 py-1.5 rounded border border-slate-700/90 bg-[#0a1018]/90 text-[10px] text-slate-300 flex items-center gap-2">
              <Compass className="w-3.5 h-3.5 text-amber-300" />
              <span>{t.mapTapHint}</span>
            </div>
            <div className="hidden sm:flex flex-wrap items-center gap-2.5 px-2.5 py-1.5 rounded border border-slate-700/80 bg-[#0a1018]/90 text-[10px] text-slate-300">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#d99b38] inline-block" />
                {isFa ? 'بنای تاریخی' : 'Heritage'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#a855f7] inline-block" />
                {isFa ? 'قابل ورود' : 'Enterable'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] inline-block" />
                {t.navBannerTitle}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#ef4444] inline-block" />
                {isFa ? 'پلیس' : 'Police'}
              </span>
              <span className="text-slate-400 font-mono" dir="ltr">
                {zoom.toFixed(1)}×
              </span>
            </div>
          </div>

          {/* Full Qazvin Vector Map */}
          <svg
            ref={svgRef}
            viewBox={`${viewMinX} ${viewMinZ} ${vw} ${vh}`}
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full"
          >
            {/* Qazvin Plateau Base */}
            <rect
              x={MAP_MIN_X}
              y={MAP_MIN_Z}
              width={MAP_W}
              height={MAP_H}
              fill={isPast ? '#1c2119' : '#0f1620'}
            />

            {/* Northern Alborz Foothills & Barajin Mountain Contour Band */}
            <path
              d="M -760,-1350 L 1040,-1350 L 1040,-860 C 620,-890 120,-870 -260,-920 C -500,-950 -650,-910 -760,-920 Z"
              fill={isPast ? '#2c271d' : '#18212b'}
              opacity="0.72"
            />
            <ellipse
              cx={486}
              cy={-1165}
              rx={195}
              ry={115}
              fill={isPast ? '#274428' : '#18382c'}
              opacity="0.88"
            />

            {/* Qazvin Parks & Green Belts (82 real OSM parks) */}
            <path d={geoPaths.parksD} fill={isPast ? '#274428' : '#18382c'} opacity="0.88" />

            {/* Seasonal Rivers & Qanat Irrigation Canals (98 real segments) */}
            <path
              d={geoPaths.canalD}
              fill="none"
              stroke="#0284c7"
              strokeWidth={Math.max(1.2, 2.2 * invZ)}
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d={geoPaths.riverD}
              fill="none"
              stroke={flags.WATER_CHANNEL_DIVERTED ? '#38bdf8' : '#0ea5e9'}
              strokeWidth={Math.max(2.2, 5.0 * invZ)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
            />

            {/* All 1,876 City Building Footprints */}
            {zoom >= 1.25 && (
              <path
                d={geoPaths.blocksD}
                fill={isPast ? '#3d3326' : '#1e293b'}
                stroke={isPast ? '#574632' : '#334155'}
                strokeWidth={0.4 * invZ}
                opacity={zoom >= 2.2 ? 0.92 : 0.65}
              />
            )}

            {/* Complete Qazvin Street & Alley Network (3,207 real OSM roads) */}
            {showRoads && (
              <g>
                {zoom >= 2.4 && (
                  <path
                    d={geoPaths.alleyD}
                    fill="none"
                    stroke={isPast ? '#9f7d52' : '#475569'}
                    strokeWidth={Math.max(1.0, 2.0 * invZ)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.85"
                  />
                )}
                {zoom >= 1.5 && (
                  <path
                    d={geoPaths.tertiaryD}
                    fill="none"
                    stroke={isPast ? '#7c6b53' : '#3b4a5e'}
                    strokeWidth={Math.max(1.4, 3.0 * invZ)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <path
                  d={geoPaths.streetD}
                  fill="none"
                  stroke={isPast ? '#86745b' : '#475569'}
                  strokeWidth={Math.max(2.0, 4.4 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={geoPaths.boulevardD}
                  fill="none"
                  stroke={isPast ? '#9c8667' : '#64748b'}
                  strokeWidth={Math.max(3.0, 6.4 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={geoPaths.highwayD}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth={Math.max(3.6, 7.6 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.92"
                />

                {/* 30 Qazvin Roundabouts */}
                {QAZVIN_ROUNDABOUTS.map((rb) => (
                  <g key={`rb_${rb.id}`} transform={`translate(${rb.x}, ${rb.z})`}>
                    <circle
                      r={Math.max(3.5, rb.r)}
                      fill={isPast ? '#274428' : '#1b352c'}
                      stroke={isPast ? '#b49464' : '#94a3b8'}
                      strokeWidth={Math.max(1.4, 2.5 * invZ)}
                    />
                    {zoom >= 1.7 && (
                      <text
                        y={-Math.max(5, rb.r) - 3 * invZ}
                        fill="#fde68a"
                        fontSize={10 * invZ}
                        fontWeight="bold"
                        textAnchor="middle"
                        stroke="#090f17"
                        strokeWidth={2.4 * invZ}
                        paintOrder="stroke"
                        style={{ pointerEvents: 'none' }}
                      >
                        {isFa ? rb.name : rb.nameEn}
                      </text>
                    )}
                  </g>
                ))}

                {/* Major Street & Boulevard Labels when zoomed in */}
                {zoom >= 2.2 &&
                  geoPaths.majorLabels.map((lbl, idx) => (
                    <text
                      key={`rdlbl_${idx}`}
                      x={lbl.x}
                      y={lbl.z - 2 * invZ}
                      fill={lbl.kind === 'highway' ? '#fcd34d' : '#cbd5e1'}
                      fontSize={(lbl.kind === 'street' ? 8.2 : 9.4) * invZ}
                      textAnchor="middle"
                      stroke="#0a1018"
                      strokeWidth={2.0 * invZ}
                      paintOrder="stroke"
                      opacity="0.88"
                      style={{ pointerEvents: 'none' }}
                    >
                      {lbl.name}
                    </text>
                  ))}
              </g>
            )}

            {/* 63 Authentic Qazvin Districts / Neighborhoods */}
            {QAZVIN_DISTRICTS.map((dist, idx) => {
              const isMajor = dist.kind === 'suburb' || dist.kind === 'quarter';
              if (!isMajor && zoom < 2.2) return null;
              return (
                <text
                  key={`dist_${idx}`}
                  x={dist.x}
                  y={dist.z}
                  fill={isMajor ? '#93c5fd' : '#94a3b8'}
                  fontSize={(isMajor ? 11.5 : 9.2) * invZ}
                  fontWeight={isMajor ? 'bold' : 'normal'}
                  textAnchor="middle"
                  stroke="#090f17"
                  strokeWidth={2.5 * invZ}
                  paintOrder="stroke"
                  opacity={zoom > 3.5 ? 0.55 : 0.85}
                  style={{ pointerEvents: 'none' }}
                >
                  {isFa ? dist.name : dist.nameEn}
                </text>
              );
            })}

            {/* Historic Sites & POIs */}
            {zoom >= 2.1 &&
              QAZVIN_POIS.map((poi, idx) => (
                <g key={`poi_${idx}`} transform={`translate(${poi.x}, ${poi.z})`}>
                  <circle r={3.2 * invZ} fill="#fbbf24" opacity="0.85" />
                  {zoom >= 2.8 && (
                    <text
                      y={-5 * invZ}
                      fill="#fef3c7"
                      fontSize={8.5 * invZ}
                      textAnchor="middle"
                      stroke="#0a1018"
                      strokeWidth={1.8 * invZ}
                      paintOrder="stroke"
                      style={{ pointerEvents: 'none' }}
                    >
                      {isFa ? poi.name : poi.nameEn}
                    </text>
                  )}
                </g>
              ))}

            {/* Time Anchors */}
            {showAnchors &&
              TIME_ANCHORS.map((anchor) => (
                <g key={anchor.id} transform={`translate(${anchor.x}, ${anchor.z})`}>
                  <circle
                    r={8 * invZ}
                    fill="#22d3ee"
                    fillOpacity="0.16"
                    stroke="#22d3ee"
                    strokeWidth={1.2 * invZ}
                  />
                  <polygon
                    points={`0,${-5.5 * invZ} ${5.5 * invZ},0 0,${5.5 * invZ} ${-5.5 * invZ},0`}
                    fill="#22d3ee"
                  />
                </g>
              ))}

            {/* Vehicles (Cars + Police Cruisers) */}
            {showVehicles &&
              hud.mapVehicles.map((v) => {
                const rot = 180 - (v.yaw * 180) / Math.PI;
                const sc = Math.max(0.85, invZ * 1.45);
                return (
                  <g key={v.id} transform={`translate(${v.x}, ${v.z}) rotate(${rot}) scale(${sc})`}>
                    <rect
                      x="-2.0"
                      y="-3.4"
                      width="4.0"
                      height="6.8"
                      rx="0.9"
                      fill={v.isPolice ? '#ef4444' : '#e2e8f0'}
                      stroke={v.isPolice ? '#38bdf8' : '#0f172a'}
                      strokeWidth="0.7"
                    />
                  </g>
                );
              })}

            {/* Interactive Qazvin Landmarks & Enterable Buildings */}
            {showLandmarks &&
              MAP_LANDMARKS.map((lm) => {
                const isSelected = !customPin && lm.id === selectedLandmark.id;
                const fill =
                  lm.category === 'building'
                    ? '#a855f7'
                    : lm.category === 'mission'
                      ? '#22d3ee'
                      : lm.category === 'gate'
                        ? '#f59e0b'
                        : '#eab308';
                const r = 6.2 * invZ;
                return (
                  <g
                    key={lm.id}
                    data-map-landmark="true"
                    transform={`translate(${lm.x}, ${lm.z})`}
                    className="cursor-pointer"
                    onPointerUp={(e) => {
                      if (dragRef.current.movedDist < 6) {
                        e.stopPropagation();
                        setSelectedId(lm.id);
                        setCustomPin(null);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle
                        r={r * 1.85}
                        fill="none"
                        stroke="#f8fafc"
                        strokeWidth={1.6 * invZ}
                        strokeDasharray={`${3 * invZ} ${2 * invZ}`}
                      />
                    )}
                    <circle r={r} fill={fill} stroke="#0a1018" strokeWidth={1.5 * invZ} />
                    {(zoom >= 1.55 || isSelected || lm.category !== 'building') && (
                      <text
                        y={14 * invZ}
                        fill={isSelected ? '#ffffff' : '#e2e8f0'}
                        fontSize={9.8 * invZ}
                        fontWeight="bold"
                        textAnchor="middle"
                        stroke="#0a1018"
                        strokeWidth={2.2 * invZ}
                        paintOrder="stroke"
                      >
                        {isFa ? lm.nameFa.split('(')[0].trim() : lm.name.split('&')[0].trim()}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* Preview GPS Street Route to Selected Destination */}
            {previewRoutePathD && (
              <g pointerEvents="none">
                <path
                  d={previewRoutePathD}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={Math.max(2.6, 5.2 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${6 * invZ} ${4 * invZ}`}
                  opacity="0.72"
                />
              </g>
            )}

            {/* Active Live GPS Navigation Route */}
            {activeRoutePathD && hud.navigationRoute && (
              <g pointerEvents="none">
                <path
                  d={activeRoutePathD}
                  fill="none"
                  stroke="#059669"
                  strokeWidth={Math.max(4.5, 8.2 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.45"
                />
                <path
                  d={activeRoutePathD}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth={Math.max(2.5, 4.4 * invZ)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <g transform={`translate(${hud.navigationRoute.destX}, ${hud.navigationRoute.destZ})`}>
                  <circle r={11 * invZ} fill="#10b981" fillOpacity="0.25" stroke="#34d399" strokeWidth={2 * invZ} />
                  <circle r={4.5 * invZ} fill="#ffffff" stroke="#059669" strokeWidth={1.6 * invZ} />
                </g>
              </g>
            )}

            {/* Custom Selected Map Destination Pin */}
            {customPin && (
              <g transform={`translate(${customPin.x}, ${customPin.z})`} pointerEvents="none">
                <circle
                  r={12 * invZ}
                  fill="#10b981"
                  fillOpacity="0.22"
                  stroke="#34d399"
                  strokeWidth={1.8 * invZ}
                  strokeDasharray={`${3 * invZ} ${2 * invZ}`}
                />
                <path
                  d={`M 0 ${-16 * invZ} C ${6 * invZ} ${-16 * invZ} ${9 * invZ} ${-10 * invZ} ${9 * invZ} ${-6 * invZ} C ${9 * invZ} ${-1 * invZ} 0 ${0} 0 ${0} C 0 ${0} ${-9 * invZ} ${-1 * invZ} ${-9 * invZ} ${-6 * invZ} C ${-9 * invZ} ${-10 * invZ} ${-6 * invZ} ${-16 * invZ} 0 ${-16 * invZ} Z`}
                  fill="#10b981"
                  stroke="#052e16"
                  strokeWidth={1.4 * invZ}
                />
                <circle cy={-7 * invZ} r={2.8 * invZ} fill="#ffffff" />
              </g>
            )}

            {/* Active Objective Waypoint Marker */}
            <g transform={`translate(${guide.targetX}, ${guide.targetZ})`}>
              <circle
                r={12 * invZ}
                fill="none"
                stroke={guide.targetEra === 'past' ? '#f59e0b' : '#22d3ee'}
                strokeWidth={1.8 * invZ}
              />
              <polygon
                points={`0,${-7.5 * invZ} ${7.5 * invZ},0 0,${7.5 * invZ} ${-7.5 * invZ},0`}
                fill={guide.targetEra === 'past' ? '#f59e0b' : '#22d3ee'}
              />
            </g>

            {/* Remote Co-op Partners */}
            {remotePlayers.map((rp) => (
              <g key={rp.id} transform={`translate(${rp.x}, ${rp.z})`}>
                <circle r={6.5 * invZ} fill="#f59e0b" stroke="#0f172a" strokeWidth={1.5 * invZ} />
                <text
                  y={-10 * invZ}
                  fill="#fcd34d"
                  fontSize={9.5 * invZ}
                  textAnchor="middle"
                  fontWeight="bold"
                >
                  {rp.name}
                </text>
              </g>
            ))}

            {/* Player Heading Arrow */}
            <g transform={`translate(${hud.playerPos.x}, ${hud.playerPos.z}) rotate(${playerRotDeg}) scale(${invZ * 1.4})`}>
              <circle r="8.5" fill="#22d3ee" fillOpacity="0.22" />
              <polygon
                points="0,-7.5 5.5,5.5 0,3.2 -5.5,5.5"
                fill="#ffffff"
                stroke="#0ea5e9"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        </div>

        {/* Selected Destination, Route Preview & Navigate Button Footer */}
        <div className="border-t border-slate-800 bg-[#0e1722] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {!activeSelection.isCustom && selectedLandmark.category === 'building' ? (
              <Building2 className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
            ) : (
              <MapPin className={`w-4 h-4 shrink-0 mt-0.5 ${activeSelection.isCustom ? 'text-emerald-400' : 'text-amber-300'}`} />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-slate-100">
                  {isFa ? activeSelection.nameFa : activeSelection.name}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300" dir="ltr">
                  {previewRoute.remainingDistanceMeters}m · ({Math.round(activeSelection.x)}, {Math.round(activeSelection.z)})
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isFa ? activeSelection.descFa : activeSelection.descEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 border-t sm:border-t-0 sm:border-s border-slate-800 pt-2 sm:pt-0 sm:ps-3 text-[11px]">
            <div className="hidden lg:flex items-center gap-1.5 text-cyan-300 me-1">
              <Compass className="w-3.5 h-3.5" />
              <span>
                {t.activeObjective}: <strong className="font-mono">{wpDist}m</strong>
              </span>
            </div>
            <div className="hidden xl:flex items-center gap-1 text-slate-400 me-1">
              <Car className="w-3.5 h-3.5" />
              <span>{hud.mapVehicles.length}</span>
            </div>

            {hud.navigationRoute && (
              <button
                type="button"
                onClick={onClearNavigation}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-rose-500/60 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 font-semibold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.mapCancelNavBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onStartNavigation(
                  activeSelection.x,
                  activeSelection.z,
                  activeSelection.name,
                  activeSelection.nameFa,
                );
                onClose();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-md border border-emerald-400/80 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg cursor-pointer transition-colors"
            >
              <Navigation className="w-4 h-4" />
              <span>{t.mapNavigateBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
