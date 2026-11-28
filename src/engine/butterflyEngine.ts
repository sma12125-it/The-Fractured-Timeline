import type {
  ClueEntry,
  Era,
  InventoryItem,
  MissionDef,
  ObjectiveGuide,
  TimelineFlagKey,
  TimelineFlags,
} from '../types/game';
import { LANDMARKS } from './terrain';

export const DEFAULT_TIMELINE_FLAGS: TimelineFlags = {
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

export const ITEMS_CATALOG: Record<string, InventoryItem> = {
  chrono_astrolabe: {
    id: 'chrono_astrolabe',
    name: 'Chrono-Astrolabe Mk.II',
    nameFa: 'کرونو-اسطرلاب نسل ۲',
    category: 'device',
    eraOrigin: 'timeless',
    description:
      'A weathered brass-and-quartz temporal instrument. Detects anomalies and lets you travel between 1996 and 2026 at Time Anchors.',
    descriptionFa:
      'ابزار برنجی و کوارتزی سفر در زمان. ناهنجاری‌ها را ردیابی می‌کند و کنار لنگرهای زمانی بین ۱۹۹۶ و ۲۰۲۶ جابه‌جایتان می‌کند.',
    inspectVisual: 'device_schematic',
    inspectCaption: 'Recovered Field Schematic — Chrono-Astrolabe Synchronization Rings',
    inspectCaptionFa: 'نقشه فنی بازیابی‌شده — حلقه‌های همگام‌سازی کرونو-اسطرلاب',
  },
  bridge_timber_kit: {
    id: 'bridge_timber_kit',
    name: 'Reinforced Timber & Iron Bolts',
    nameFa: 'تیرهای چوبی و پیچ‌های آهنی',
    category: 'tool',
    eraOrigin: 'past',
    description:
      'Heavy walnut & oak beams salvaged from the 1996 Dabbaghan Coppersmith Workshop. Used to rebuild the Arnazak Bridge.',
    descriptionFa:
      'تیرهای چوبی مقاوم و پیچ‌های آهنی از کارگاه مسگری دباغان ۱۹۹۶؛ مخصوص بازسازی پل رودخانه ارنزک.',
  },
  fresnel_prism: {
    id: 'fresnel_prism',
    name: 'Mercury-Brass Fresnel Prism',
    nameFa: 'منشور برنجی-جیوه‌ای فرنل',
    category: 'component',
    eraOrigin: 'past',
    description:
      'The missing primary optical prism assembly from Sardar Ab-Anbar Beacon Tower, hidden in the 1996 Dabbaghan Workshop chest.',
    descriptionFa:
      'منشور نوری اصلی و گمشده برج آب‌انبار سردار که در صندوقچه کارگاه دباغان ۱۹۹۶ پنهان شده بود.',
  },
  calibration_chart: {
    id: 'calibration_chart',
    name: '1996 Beacon Calibration Chart',
    nameFa: 'برگه کالیبراسیون برج سردار ۱۹۹۶',
    category: 'document',
    eraOrigin: 'present',
    description:
      'Master Bahram Vance’s waterproof frequency sheet. Lists the three harmonic settings: Dial A = 4 Hz, Dial B = 7 Hz, Dial C = 2 Hz.',
    descriptionFa:
      'برگه تنظیمات استاد بهرام ونس؛ شامل کد فرکانس سه‌گانه: A = 4 Hz · B = 7 Hz · C = 2 Hz.',
    inspectVisual: 'blueprint_fresnel',
    inspectCaption: 'Sardar Beacon Regulator Frequencies: Dial A = 4 Hz · Dial B = 7 Hz · Dial C = 2 Hz',
    inspectCaptionFa: 'فرکانس‌های رگولاتور برج سردار: ولوم A = 4 · ولوم B = 7 · ولوم C = 2',
  },
  keepers_cipher: {
    id: 'keepers_cipher',
    name: "Keeper's Brass Cipher & 1994 Photo",
    nameFa: 'عکس ۱۹۹۴ و رمز برنجی متولی',
    category: 'document',
    eraOrigin: 'present',
    description:
      'Recovered from the drained Arnazak creek strongbox. Shows the 1994 Sardar Tower crew with frequency 4-7-2 etched on the lens.',
    descriptionFa:
      'پیداشده از صندوقچه رودخانه خشک‌شده ارنزک. عکس تیم ۱۹۹۴ را نشان می‌دهد که کد ۴-۷-۲ روی لنز آن حک شده است.',
    inspectVisual: 'photo_1994',
    inspectCaption: 'Sardar Beacon Crew, Oct 1994 — Lens Frequency 4-7-2 etched on housing.',
    inspectCaptionFa: 'تیم برج سردار قزوین، اکتبر ۱۹۹۴ — کد فرکانس ۴-۷-۲ روی بدنه لنز.',
  },
  temporal_shard: {
    id: 'temporal_shard',
    name: 'Resonant Quartz Shard',
    nameFa: 'تکه کوارتز تشدیدگر زمانی',
    category: 'relic',
    eraOrigin: 'present',
    description:
      'A crystalline sliver humming at 4.72 Hz, unearthed after shifting the 1996 Daneshgah Survey Beacon.',
    descriptionFa:
      'تکه کریستالی با فرکانس ۴.۷۲ هرتز که پس از جابه‌جایی بیکن ۱۹۹۶ بلوار دانشگاه نمایان شد.',
    inspectVisual: 'facility_seal',
    inspectCaption: 'Resonant frequency matches the Barajin Underground Observatory bulkhead glyphs.',
    inspectCaptionFa: 'فرکانس این کریستال با نمادهای رصدخانه زیرزمینی باراجین هم‌خوانی دارد.',
  },
  storm_bracing_pins: {
    id: 'storm_bracing_pins',
    name: 'Storm Shutter Iron Braces',
    nameFa: 'بست‌های آهنی پنجره طوفان‌گیر',
    category: 'tool',
    eraOrigin: 'past',
    description:
      'Forged storm-shutter pins used to reinforce the Qajar Heritage House near Sabzeh Meydan against the 1998 gale.',
    descriptionFa:
      'بست‌های آهنی محکم برای ایمن‌سازی پنجره‌ها و سقف خانه قاجاری کنار سبزه‌میدان در سال ۱۹۹۶.',
  },
};

export const CLUES_CATALOG: Record<string, ClueEntry> = {
  clue_broken_lens: {
    id: 'clue_broken_lens',
    title: 'Shattered Fresnel Housing (2026)',
    titleFa: 'محفظه شکسته لنز برج سردار (۲۰۲۶)',
    eraFound: 'present',
    location: 'Sardar Ab-Anbar & Beacon Tower',
    locationFa: 'آب‌انبار سردار و برج راهنما',
    summary:
      'The present-day beacon above Sardar Ab-Anbar is dead. Logs show the optical prism vanished in October 1996.',
    summaryFa:
      'برج راهنمای آب‌انبار سردار خاموش است. گزارش‌ها نشان می‌دهد منشور نوری آن در اکتبر ۱۹۹۶ ناپدید شده است.',
    puzzleHint: 'Travel to 1996 via a Time Anchor [Q] and check the Dabbaghan Workshop & Sardar Tower.',
    puzzleHintFa: 'با لنگر زمانی [Q] به ۱۹۹۶ بروید و کارگاه دباغان و برج سردار را بررسی کنید.',
  },
  clue_bridge_collapse: {
    id: 'clue_bridge_collapse',
    title: 'Collapsed Arnazak Crossing',
    titleFa: 'پل فروریخته رودخانه ارنزک',
    eraFound: 'present',
    location: 'Taleghani Arnazak Bridge',
    locationFa: 'پل ارنزک (خیابان طالقانی)',
    summary:
      'Rotted timbers from 1996 never survived the decades. Rebuilding the Arnazak bridge in 1996 preserves a crossing into 2026.',
    summaryFa:
      'تیرهای پوسیده سال ۱۹۹۶ طاقت نیاوردند. بازسازی پل ارنزک در ۱۹۹۶ راه را تا ۲۰۲۶ باز نگه می‌دارد.',
  },
  clue_calibration_freqs: {
    id: 'clue_calibration_freqs',
    title: 'Fresnel Frequency Sequence: 4 - 7 - 2',
    titleFa: 'کد فرکانس برج سردار: ۴ - ۷ - ۲',
    eraFound: 'present',
    location: 'Qajar Heritage House / Strongbox',
    locationFa: 'خانه قاجاری سبزه‌میدان / صندوقچه ارنزک',
    summary:
      'Master Bahram logged the exact harmonic dial ratios (4 Hz / 7 Hz / 2 Hz) needed to stabilize Sardar Beacon’s Regulator.',
    summaryFa:
      'استاد بهرام مقادیر دقیق تنظیم‌کننده را ثبت کرده بود: ولوم اول ۴، ولوم دوم ۷، ولوم سوم ۲.',
    puzzleHint: 'Set the 1996 Sardar Beacon Frequency Regulator dials to 4 - 7 - 2.',
    puzzleHintFa: 'ولوم‌های رگولاتور برج سردار ۱۹۹۶ را روی ۴ - ۷ - ۲ تنظیم کنید.',
  },
  clue_sluice_strongbox: {
    id: 'clue_sluice_strongbox',
    title: 'Submerged Strongbox in Arnazak Creek',
    titleFa: 'صندوقچه غرق‌شده در بستر ارنزک',
    eraFound: 'present',
    location: 'Arnazak Seasonal Riverbed',
    locationFa: 'بستر رودخانه ارنزک',
    summary:
      'A heavy brass box lies underwater below the Qanat Mill sluice in 2026. Diverting the 1996 sluice gate drains this basin.',
    summaryFa:
      'یک صندوقچه برنجی زیر آب در رودخانه ارنزک ۲۰۲۶ دیده می‌شود. با چرخاندن دریچه قنات در ۱۹۹۶ بستر آن خشک می‌شود.',
  },
  clue_chronos_sabotage: {
    id: 'clue_chronos_sabotage',
    title: 'Dr. Thorne’s Temporal Incident Report',
    titleFa: 'گزارش حادثه آزمایشگاه باراجین',
    eraFound: 'past',
    location: 'Daneshgah Research Station (1996)',
    locationFa: 'ایستگاه تحقیقاتی بلوار دانشگاه (۱۹۹۶)',
    summary:
      'Researchers pulled the Sardar Beacon prism to prevent resonance with the underground observatory beneath Barajin Hills.',
    summaryFa:
      'محققان منشور برج سردار را جدا کردند و در صندوقچه کارگاه دباغان پنهان نمودند تا با رصدخانه باراجین تداخل نکند.',
  },
  clue_facility_glyphs: {
    id: 'clue_facility_glyphs',
    title: 'Barajin Subsurface Bulkhead',
    titleFa: 'درِ مهروموم‌شده رصدخانه باراجین',
    eraFound: 'present',
    location: 'Barajin Underground Observatory',
    locationFa: 'رصدخانه زیرزمینی باراجین',
    summary:
      'The northern hillside hatch is magnetically sealed. Restoring Sardar Beacon in 1996 unlocks its outer mechanism in 2026.',
    summaryFa:
      'درِ فولادی قفل است. روشن کردن برج سردار در ۱۹۹۶ قفل مغناطیسی این در را در ۲۰۲۶ باز می‌کند.',
  },
};

export interface ButterflyConsequenceDef {
  flag: TimelineFlagKey;
  pastActionTitle: string;
  pastActionTitleFa: string;
  presentConsequences: string[];
  presentConsequencesFa: string[];
}

export const BUTTERFLY_CONSEQUENCES: ButterflyConsequenceDef[] = [
  {
    flag: 'BRIDGE_REPAIRED',
    pastActionTitle: 'Rebuilt Arnazak Gorge Bridge (1996)',
    pastActionTitleFa: 'بازسازی پل ارنزک طالقانی (۱۹۹۶)',
    presentConsequences: [
      'Arnazak Bridge remains standing and drivable in 2026 Qazvin.',
      'Direct route from Sabzeh Meydan to Sardar Ab-Anbar & Darb-e Koushk unlocked.',
    ],
    presentConsequencesFa: [
      'پل خیابان طالقانی در سال ۲۰۲۶ سالم مانده و ماشین‌ها از آن عبور می‌کنند.',
      'مسیر مستقیم از سبزه‌میدان به آب‌انبار سردار و دروازه کوشک باز می‌شود.',
    ],
  },
  {
    flag: 'WATER_CHANNEL_DIVERTED',
    pastActionTitle: 'Diverted Qanat Mill Sluice (1996)',
    pastActionTitleFa: 'انحراف دریچه قنات و آسیاب ارنزک (۱۹۹۶)',
    presentConsequences: [
      'Lower Arnazak creek bed dries out in 2026 Present, rerouting water west.',
      'Sunken Brass Strongbox becomes accessible on dry gravel.',
    ],
    presentConsequencesFa: [
      'رودخانه پایین‌دست ارنزک در ۲۰۲۶ خشک می‌شود و آب به غرب می‌رود.',
      'صندوقچه غرق‌شده برنجی روی سنگریزه خشک قابل باز کردن است.',
    ],
  },
  {
    flag: 'HOUSE_STORM_SHUTTERED',
    pastActionTitle: 'Reinforced Qajar Heritage House (1996)',
    pastActionTitleFa: 'ایمن‌سازی خانه قاجاری سبزه‌میدان (۱۹۹۶)',
    presentConsequences: [
      'Qajar Heritage House survives the 1998 storm with intact roof & warm lights.',
      'Calibration Chart outside remains preserved in 2026.',
    ],
    presentConsequencesFa: [
      'خانه قاجاری از طوفان ۱۹۹۸ سالم می‌ماند و سقف و چراغ‌هایش حفظ می‌شود.',
      'برگه کالیبراسیون در ۲۰۲۶ سالم باقی می‌ماند.',
    ],
  },
  {
    flag: 'CHRONO_BEACON_MOVED',
    pastActionTitle: 'Relocated Daneshgah Survey Beacon (1996)',
    pastActionTitleFa: 'جابه‌جایی بیکن بلوار دانشگاه (۱۹۹۶)',
    presentConsequences: [
      'Exposes buried Resonant Quartz Shard in 2026 Present.',
    ],
    presentConsequencesFa: [
      'تکه کوارتز تشدیدگر زمانی را در سال ۲۰۲۶ نمایان می‌کند.',
    ],
  },
  {
    flag: 'LIGHTHOUSE_POWER_RESTORED',
    pastActionTitle: 'Restored Sardar Ab-Anbar Beacon (1996)',
    pastActionTitleFa: 'روشن کردن برج آب‌انبار سردار (۱۹۹۶)',
    presentConsequences: [
      'Beacon beam sweeps across Qazvin rooftops in 2026 Present.',
      'Outer seal of the Barajin Underground Observatory unlocks.',
      'Western Ravine Vault shortcut illuminates north-west of Sardar.',
    ],
    presentConsequencesFa: [
      'پرتو برج سردار در ۲۰۲۶ بر فراز شهر قزوین می‌تابد.',
      'قفل درِ رصدخانه زیرزمینی باراجین در ۲۰۲۶ باز می‌شود.',
      'مسیر مخفی غار شمالی زیر تپه روشن می‌گردد.',
    ],
  },
];

export function computeMissions(flags: TimelineFlags, clues: string[], inventory: string[]): MissionDef[] {
  const inspectedPresentLh = clues.includes('clue_broken_lens');
  const gotBridgeOrCrossed = flags.BRIDGE_REPAIRED || clues.includes('clue_chronos_sabotage');
  const hasPrism = inventory.includes('fresnel_prism') || flags.PRISM_INSTALLED;
  const hasFreqClue =
    clues.includes('clue_calibration_freqs') ||
    inventory.includes('calibration_chart') ||
    inventory.includes('keepers_cipher');
  const regulatorDone = flags.REGULATOR_ALIGNED;
  const lighthouseDone = flags.LIGHTHOUSE_POWER_RESTORED;

  return [
    {
      id: 'mission_silent_lighthouse',
      title: 'Main Story: Beacon of Qazvin',
      titleFa: 'داستان اصلی: برج خاموش آب‌انبار سردار',
      isMain: true,
      status: lighthouseDone ? 'completed' : 'active',
      summary:
        'Investigate why Sardar Ab-Anbar Beacon went dark in 1996, recover its prism & 4-7-2 calibration code, and restore the beam over Qazvin.',
      summaryFa:
        'راز خاموشی برج راهنمای آب‌انبار سردار قزوین در سال ۱۹۹۶ را کشف کنید، منشور و کد ۴-۷-۲ را بیابید و برج را روشن کنید.',
      stages: [
        {
          id: 'st_inspect_present',
          title: '1. Inspect the Darkened Sardar Beacon (2026)',
          titleFa: '۱. بررسی برج خاموش سردار (۲۰۲۶)',
          description: 'Follow the glowing cyan waypoint north-west to inspect Sardar Ab-Anbar Beacon.',
          descriptionFa: 'ستون نوری راهنما را به شمال‌غرب دنبال کنید و درِ برج سردار را بررسی کنید [E].',
          completed: inspectedPresentLh,
        },
        {
          id: 'st_cross_1996',
          title: '2. Travel to 1996 & Rebuild Arnazak Bridge',
          titleFa: '۲. سفر به ۱۹۹۶ و بازسازی پل ارنزک',
          description:
            'Use a Time Anchor [Q] at Sabzeh Meydan to enter 1996, grab Timber at Dabbaghan Workshop (-10, 7), and rebuild Arnazak Bridge (-24, -16).',
          descriptionFa:
            'کنار لنگر سبزه‌میدان [Q] به ۱۹۹۶ بروید، الوار را از کارگاه دباغان (-10, 7) بردارید و پل ارنزک را بسازید.',
          completed: gotBridgeOrCrossed,
        },
        {
          id: 'st_clues_and_prism',
          title: '3. Recover the Fresnel Prism & 4-7-2 Code',
          titleFa: '۳. یافتن منشور نوری و کد ۴-۷-۲',
          description:
            'Take the Fresnel Prism from the 1996 Dabbaghan Workshop chest, and obtain the 4-7-2 code (drain the 1996 Qanat Sluice to open the 2026 Strongbox, or protect the Qajar House).',
          descriptionFa:
            'منشور را از کارگاه دباغان ۱۹۹۶ بردارید؛ سپس با بستن دریچه قنات ارنزک در ۱۹۹۶، صندوقچه ۲۰۲۶ را باز کنید یا خانه قاجاری را ایمن کنید.',
          completed: hasPrism && hasFreqClue,
        },
        {
          id: 'st_regulator',
          title: '4. Align the Sardar Frequency Regulator (1996)',
          titleFa: '۴. تنظیم رگولاتور فرکانس برج سردار (۱۹۹۶)',
          description: 'Set the 3 dials beside the 1996 Sardar Beacon to 4 - 7 - 2.',
          descriptionFa: 'ولوم‌های رگولاتور کنار برج سردار ۱۹۹۶ را روی ۴ - ۷ - ۲ قرار دهید.',
          completed: regulatorDone,
        },
        {
          id: 'st_power_choice',
          title: '5. Engage the Master Power Console (1996)',
          titleFa: '۵. فعال‌سازی کنسول اصلی برق (۱۹۹۶)',
          description: 'Install the prism and choose the fate of Qazvin at the Sardar Beacon Console.',
          descriptionFa: 'منشور را نصب کنید و تصمیم نهایی برای آینده شهر قزوین را انتخاب کنید.',
          completed: lighthouseDone,
        },
      ],
    },
    {
      id: 'mission_house_two_histories',
      title: 'Side Quest: Heritage House of Sabzeh Meydan',
      titleFa: 'مأموریت فرعی: خانه قاجاری سبزه‌میدان',
      isMain: false,
      status: flags.HOUSE_STORM_SHUTTERED ? 'completed' : 'active',
      summary:
        'Collect Storm Shutter Braces outside the 1996 Dabbaghan Workshop and reinforce the Qajar Courtyard House so it survives the 1998 storm.',
      summaryFa:
        'بست‌های آهنی را از کنار کارگاه دباغان ۱۹۹۶ بردارید و خانه قاجاری را محکم کنید تا در ۲۰۲۶ سالم بماند.',
      stages: [
        {
          id: 'hq_1',
          title: 'Reinforce Qajar Heritage House (1996)',
          titleFa: 'ایمن‌سازی خانه قاجاری در ۱۹۹۶',
          description: 'Use Storm Shutter Braces on the 1996 Qajar House near Sabzeh Meydan.',
          descriptionFa: 'بست‌های آهنی را روی خانه قاجاری کنار سبزه‌میدان (۱۹۹۶) نصب کنید.',
          completed: flags.HOUSE_STORM_SHUTTERED,
        },
      ],
    },
    {
      id: 'mission_storm_water',
      title: 'Side Quest: Secrets of Arnazak Creek',
      titleFa: 'مأموریت فرعی: راز بستر رودخانه ارنزک',
      isMain: false,
      status: flags.STRONGBOX_OPENED ? 'completed' : 'active',
      summary:
        'Turn the 1996 Qanat Mill Sluice Wheel to drain Arnazak creek in 2026 and unlock the Keeper’s Brass Strongbox.',
      summaryFa:
        'چرخ دریچه آب آسیاب قنات را در ۱۹۹۶ بچرخانید تا رودخانه ارنزک ۲۰۲۶ خشک شود و صندوقچه برنجی باز گردد.',
      stages: [
        {
          id: 'sq_1',
          title: 'Turn the 1996 Qanat Mill Sluice Wheel',
          titleFa: 'چرخاندن دریچه قنات و آسیاب (۱۹۹۶)',
          description: 'Divert water westward at the Qanat Mill (-20, 14).',
          descriptionFa: 'آب را در آسیاب قنات (-20, 14) به سمت غرب منحرف کنید.',
          completed: flags.WATER_CHANNEL_DIVERTED,
        },
        {
          id: 'sq_2',
          title: 'Open the Exposed Strongbox (2026)',
          titleFa: 'باز کردن صندوقچه در ۲۰۲۶',
          description: 'Inspect the dry Arnazak riverbed in 2026 (-24, 20).',
          descriptionFa: 'در سال ۲۰۲۶ به بستر خشک رودخانه ارنزک بروید و صندوقچه را باز کنید.',
          completed: flags.STRONGBOX_OPENED,
        },
      ],
    },
    {
      id: 'mission_temporal_station',
      title: 'Chapter II Lead: Barajin Observatory',
      titleFa: 'ادامه داستان: رصدخانه زیرزمینی باراجین',
      isMain: true,
      status: flags.FACILITY_UNLOCKED ? 'active' : 'upcoming',
      summary:
        'Restoring Sardar Beacon unseals the Barajin Underground Observatory in the northern mountains in 2026.',
      summaryFa:
        'با روشن شدن برج سردار در ۱۹۹۶، درِ رصدخانه زیرزمینی کوهستان باراجین در ۲۰۲۶ باز می‌شود.',
      stages: [
        {
          id: 'ts_1',
          title: 'Inspect the Unsealed Barajin Hatch (2026)',
          titleFa: 'بررسی درِ بازشده رصدخانه باراجین (۲۰۲۶)',
          description: 'Approach the Barajin mountain bunker (-6, -58) in 2026.',
          descriptionFa: 'در سال ۲۰۲۶ به رصدخانه باراجین (-6, -58) سر بزنید.',
          completed: flags.FACILITY_UNLOCKED,
        },
      ],
    },
  ];
}

// Guided objective coordinates & clear step-by-step hints so the player never feels lost!
export function computeObjectiveGuide(
  flags: TimelineFlags,
  clues: string[],
  inventory: string[],
  era: Era,
): ObjectiveGuide {
  const hasTimber = inventory.includes('bridge_timber_kit');
  const hasPrism = inventory.includes('fresnel_prism') || flags.PRISM_INSTALLED;
  const hasCode =
    clues.includes('clue_calibration_freqs') ||
    inventory.includes('calibration_chart') ||
    inventory.includes('keepers_cipher');

  // Step 1: Inspect Present Sardar Beacon
  if (!clues.includes('clue_broken_lens')) {
    return {
      stepNumber: 1,
      totalSteps: 6,
      textEn: 'Follow the Cyan Beacon NW and inspect Sardar Ab-Anbar Beacon Tower [E].',
      textFa: 'ستون نور آبی را به شمال‌غرب دنبال کنید و درِ برج آب‌انبار سردار را بررسی کنید [E].',
      subHintEn: era === 'past' ? 'Switch to 2026 Present at an Anchor [Q] to inspect the present tower.' : 'Drive or walk west along Taleghani / Molavi if the Arnazak bridge is out.',
      subHintFa: era === 'past' ? 'ابتدا با لنگر زمانی [Q] به ۲۰۲۶ برگردید.' : 'در حال حاضر پل ارنزک خراب است؛ از مسیر جنوبی کنار آسیاب قنات دور بزنید.',
      targetX: LANDMARKS.LIGHTHOUSE.x,
      targetZ: LANDMARKS.LIGHTHOUSE.z + 5.2,
      targetEra: 'present',
    };
  }

  // Step 2: Travel to 1996 & get Timber + Prism in Dabbaghan Workshop
  if (!flags.BRIDGE_REPAIRED && !hasTimber) {
    return {
      stepNumber: 2,
      totalSteps: 6,
      textEn:
        era === 'present'
          ? 'Approach the Sabzeh Meydan Time Anchor and press [Q] to travel to 1996.'
          : 'Visit the 1996 Dabbaghan Coppersmith Workshop to collect Timber & the Fresnel Prism [E].',
      textFa:
        era === 'present'
          ? 'نزدیک ستون کریستالی سبزه‌میدان بروید و کلید [Q] را برای سفر به ۱۹۹۶ بزنید.'
          : 'به کارگاه مسگری محله دباغان (۱۹۹۶) بروید و تیرهای چوبی و منشور نوری را بردارید [E].',
      subHintEn: era === 'present' ? 'Time travel is performed at any glowing brass-crystal Anchor.' : 'Look for glowing beacons right outside Dabbaghan Workshop.',
      subHintFa: era === 'present' ? 'سفر زمانی کنار هر لنگر زمانی درخشان انجام می‌شود.' : 'اشیای مهم کنار کارگاه با نور درخشان مشخص شده‌اند.',
      targetX: era === 'present' ? LANDMARKS.VILLAGE_SQUARE.x : LANDMARKS.WORKSHOP.x + 2.5,
      targetZ: era === 'present' ? LANDMARKS.VILLAGE_SQUARE.z : LANDMARKS.WORKSHOP.z + 2.8,
      targetEra: 'past',
    };
  }

  // Step 3: Rebuild Arnazak Bridge in 1996
  if (!flags.BRIDGE_REPAIRED && hasTimber) {
    return {
      stepNumber: 3,
      totalSteps: 6,
      textEn:
        era === 'present'
          ? 'Travel to 1996 via a Time Anchor [Q] to rebuild the Arnazak Bridge (Navvab).'
          : 'Take your Timber to the Arnazak Bridge on Imam Khomeini West and press [E] to rebuild it.',
      textFa:
        era === 'present'
          ? 'با لنگر زمانی [Q] به ۱۹۹۶ بروید تا پل نواب روی رودخانه ارنزک را بازسازی کنید.'
          : 'به لبه پل خراب ارنزک در غرب خیابان امام خمینی بروید و با [E] پل را در ۱۹۹۶ بسازید.',
      subHintEn: 'Rebuilding Arnazak Bridge in 1996 keeps it intact in 2026 too!',
      subHintFa: 'ساخت پل در ۱۹۹۶ باعث می‌شود در ۲۰۲۶ هم قابل عبور باشد!',
      targetX: LANDMARKS.BRIDGE.x + 6.5,
      targetZ: LANDMARKS.BRIDGE.z,
      targetEra: 'past',
    };
  }

  // Step 4: Recover Prism if not picked up yet
  if (!hasPrism) {
    return {
      stepNumber: 3,
      totalSteps: 6,
      textEn:
        era === 'present'
          ? 'Travel to 1996 [Q] and open the Brass Lockbox at Dabbaghan Workshop.'
          : 'Pick up the missing Fresnel Prism from the Dabbaghan Workshop Lockbox [E].',
      textFa:
        era === 'present'
          ? 'به ۱۹۹۶ بروید [Q] و منشور نوری را از کارگاه دباغان بردارید.'
          : 'منشور نوری گمشده برج سردار را از صندوقچه کارگاه دباغان بردارید [E].',
      subHintEn: 'Dr. Thorne hid the prism inside the Dabbaghan Workshop chest.',
      subHintFa: 'دکتر تورن منشور را در صندوقچه جلوی کارگاه مسگری پنهان کرده است.',
      targetX: LANDMARKS.WORKSHOP.x + 0.5,
      targetZ: LANDMARKS.WORKSHOP.z + 3.8,
      targetEra: 'past',
    };
  }

  // Step 5: Obtain 4-7-2 Calibration Code (via Sluice + 2026 Strongbox)
  if (!hasCode) {
    if (!flags.WATER_CHANNEL_DIVERTED) {
      return {
        stepNumber: 4,
        totalSteps: 6,
        textEn:
          era === 'present'
            ? 'Travel to 1996 [Q] and turn the Arnazak Mill Sluice to drain the creek.'
            : 'Turn the Arnazak Mill Sluice Wheel [E] so the river bed drains in 2026!',
        textFa:
          era === 'present'
            ? 'به ۱۹۹۶ بروید [Q] و دریچه آسیاب آبی ارنزک را بچرخانید تا بستر رودخانه خشک شود.'
            : 'چرخ دریچه آب آسیاب ارنزک را بچرخانید [E] تا صندوقچه رمز در ۲۰۲۶ نمایان شود!',
        subHintEn: 'You need the 3-dial frequency code (stored in the 2026 Arnazak Strongbox or Qajar House).',
        subHintFa: 'برای تنظیم برج به کد ۳ رقمی نیاز دارید که داخل صندوقچه ارنزک است.',
        targetX: LANDMARKS.SLUICE_MILL.x - 0.5,
        targetZ: LANDMARKS.SLUICE_MILL.z + 2.6,
        targetEra: 'past',
      };
    }
    return {
      stepNumber: 4,
      totalSteps: 6,
      textEn:
        era === 'past'
          ? 'Use a Time Anchor [Q] to return to 2026 and open the drained Arnazak Strongbox!'
          : 'Open the exposed Brass Strongbox in the dry Arnazak bed [E] for the 4-7-2 Code.',
      textFa:
        era === 'past'
          ? 'به ۲۰۲۶ برگردید [Q] و صندوقچه نمایان شده در بستر خشک ارنزک را باز کنید!'
          : 'در بستر خشک ارنزک صندوقچه برنجی را باز کنید [E] تا کد ۴-۷-۲ را بگیرید.',
      subHintEn: 'Inspect the 1994 Photo inside your Journal [Tab] anytime.',
      subHintFa: 'کد داخل عکس ۱۹۹۴ در دفترچه [Tab] هم قابل مشاهده است.',
      targetX: era === 'past' ? LANDMARKS.VILLAGE_SQUARE.x : LANDMARKS.SUNKEN_STRONGBOX.x,
      targetZ: era === 'past' ? LANDMARKS.VILLAGE_SQUARE.z : LANDMARKS.SUNKEN_STRONGBOX.z,
      targetEra: 'present',
    };
  }

  // Step 6: Calibrate Regulator & Restore Sardar Beacon in 1996
  if (!flags.REGULATOR_ALIGNED) {
    return {
      stepNumber: 5,
      totalSteps: 6,
      textEn:
        era === 'present'
          ? 'Return to 1996 [Q] and head south along Sepah / Rah-Rey to Sardar Ab-Anbar Beacon.'
          : 'Align the Frequency Regulator beside Sardar Ab-Anbar Beacon to 4-7-2 [E].',
      textFa:
        era === 'present'
          ? 'به ۱۹۹۶ بروید [Q] و از خیابان سپه به سمت آب‌انبار سردار در جنوب شهر حرکت کنید.'
          : 'دستگاه رگولاتور کنار آب‌انبار سردار را روی ۴-۷-۲ تنظیم کنید [E].',
      subHintEn: 'Dial A = 4 Hz · Dial B = 7 Hz · Dial C = 2 Hz.',
      subHintFa: 'تنظیم دقیق: ولوم اول ۴، ولوم دوم ۷، ولوم سوم ۲.',
      targetX: era === 'present' ? LANDMARKS.BRIDGE.x + 6 : LANDMARKS.LIGHTHOUSE.x + 1.8,
      targetZ: era === 'present' ? LANDMARKS.BRIDGE.z + 3 : LANDMARKS.LIGHTHOUSE.z + 4.8,
      targetEra: 'past',
    };
  }

  if (!flags.LIGHTHOUSE_POWER_RESTORED) {
    return {
      stepNumber: 5,
      totalSteps: 6,
      textEn:
        era === 'present'
          ? 'Travel to 1996 [Q] and engage the Sardar Beacon Master Console.'
          : 'Interact with the Sardar Beacon Master Power Console [E] to restore the beam!',
      textFa:
        era === 'present'
          ? 'به ۱۹۹۶ بروید [Q] و کنسول برق برج سردار را فعال کنید.'
          : 'کنسول اصلی برق کنار آب‌انبار سردار را فعال کنید [E] تا تاریخ دگرگون شود!',
      subHintEn: 'Choose how to route the beacon power.',
      subHintFa: 'نوع نور و فرکانس برج سردار را برای آینده انتخاب کنید.',
      targetX: LANDMARKS.LIGHTHOUSE.x - 1.8,
      targetZ: LANDMARKS.LIGHTHOUSE.z + 4.8,
      targetEra: 'past',
    };
  }

  // Final Step: Return to 2026 and inspect the unsealed Barajin Observatory
  if (!flags.FACILITY_UNLOCKED || era === 'past') {
    return {
      stepNumber: 6,
      totalSteps: 6,
      textEn:
        era === 'past'
          ? 'Mission Accomplished in 1996! Return to 2026 [Q] to see Qazvin transformed!'
          : 'Drive north to the Barajin Foothill Observatory [E] or explore all of Qazvin!',
      textFa:
        era === 'past'
          ? 'کار در ۱۹۹۶ تمام شد! با لنگر زمانی [Q] به ۲۰۲۶ برگردید تا نتیجه تغییرات را ببینید!'
          : 'به رصدخانه زیرزمینی باراجین در شمال قزوین بروید [E] یا کل شهر قزوین را بگردید!',
      subHintEn: 'Notice the blazing Sardar Beacon, intact Arnazak Bridge, and new NPC reactions.',
      subHintFa: 'پرتو برج سردار، پل سالم ارنزک و واکنش جدید اهالی قزوین را در ۲۰۲۶ ببینید.',
      targetX: era === 'past' ? LANDMARKS.LIGHTHOUSE.x + 5 : LANDMARKS.TEMPORAL_FACILITY.x,
      targetZ: era === 'past' ? LANDMARKS.LIGHTHOUSE.z + 4 : LANDMARKS.TEMPORAL_FACILITY.z + 3.2,
      targetEra: 'present',
    };
  }

  return {
    stepNumber: 6,
    totalSteps: 6,
    textEn: 'Chapter I Complete! Explore the Sardar Cistern Cache or test Butterfly Effects across Qazvin.',
    textFa: 'فصل اول با موفقیت تکمیل شد! می‌توانید مخفیگاه زیرزمینی سردار و بقیه آثار پروانه‌ای قزوین را کاوش کنید.',
    subHintEn: 'Try protecting the Qajar Heritage House or moving the 1996 Daneshgah Beacon.',
    subHintFa: 'می‌توانید خانه قاجاری را هم نجات دهید یا بیکن بلوار دانشگاه را جابه‌جا کنید.',
    targetX: LANDMARKS.SEA_CAVE_CACHE.x,
    targetZ: LANDMARKS.SEA_CAVE_CACHE.z,
    targetEra: 'present',
  };
}

export interface TimeAnchorDef {
  id: string;
  name: string;
  nameFa: string;
  x: number;
  z: number;
  description: string;
}

export const TIME_ANCHORS: TimeAnchorDef[] = [
  {
    id: 'anchor_square',
    name: 'Sabzeh Meydan Plaza Anchor',
    nameFa: 'لنگر زمانی سبزه‌میدان',
    x: LANDMARKS.VILLAGE_SQUARE.x,
    z: LANDMARKS.VILLAGE_SQUARE.z - 8,
    description: 'Ancient bronze sundial in Sabzeh Meydan resonating with ambient temporal drift.',
  },
  {
    id: 'anchor_lighthouse',
    name: 'Sardar Ab-Anbar Beacon Anchor',
    nameFa: 'لنگر زمانی آب‌انبار سردار',
    x: LANDMARKS.LIGHTHOUSE.x + 5,
    z: LANDMARKS.LIGHTHOUSE.z + 4,
    description: 'High-voltage harmonic rift beside Sardar Ab-Anbar & Beacon Tower.',
  },
  {
    id: 'anchor_miremadd',
    name: 'Meydan-e Mir Emad Anchor',
    nameFa: 'لنگر زمانی میدان میرعماد',
    x: 15,
    z: -270,
    description: 'Temporal node stationed inside Mir Emad Square roundabout garden.',
  },
  {
    id: 'anchor_tehranqadim',
    name: 'Tehran Qadim Gate Anchor',
    nameFa: 'لنگر زمانی میدان تهران قدیم',
    x: 209,
    z: 253,
    description: 'Safavid-era brick gateway vortex at Tehran Qadim Square.',
  },
  {
    id: 'anchor_research',
    name: 'Daneshgah Station Anchor',
    nameFa: 'لنگر زمانی بلوار دانشگاه',
    x: LANDMARKS.RESEARCH_STATION.x - 4,
    z: LANDMARKS.RESEARCH_STATION.z + 5,
    description: 'Dr. Thorne’s stabilized electromagnetic field emitter near Daneshgah Blvd.',
  },
  {
    id: 'anchor_bridge',
    name: 'Arnazak Bridge Anchor',
    nameFa: 'لنگر زمانی پل ارنزک',
    x: LANDMARKS.BRIDGE.x + 8,
    z: LANDMARKS.BRIDGE.z + 4,
    description: 'Spatial fracture hovering beside the Navvab Arnazak bridge.',
  },
  {
    id: 'anchor_facility',
    name: 'Barajin Observatory Anchor',
    nameFa: 'لنگر زمانی رصدخانه باراجین',
    x: LANDMARKS.TEMPORAL_FACILITY.x,
    z: LANDMARKS.TEMPORAL_FACILITY.z + 5,
    description: 'Primary singularity conduit outside the Barajin underground hatch.',
  },
];
