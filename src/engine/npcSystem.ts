import * as THREE from 'three';
import type { Era, Language, NpcDef, NpcDialogueNode, TimelineFlags } from '../types/game';
import { LANDMARKS, getTerrainHeight } from './terrain';
import { createProceduralCharacter, type ProceduralCharacterRig } from './character';

export const VILLAGE_NPCS: NpcDef[] = [
  {
    id: 'npc_arthur_past',
    name: 'Master Bahram Vance',
    nameFa: 'استاد بهرام ونس',
    role: 'Keeper of Sardar Ab-Anbar & Beacon Tower (1996)',
    roleFa: 'متولی آب‌انبار سردار و برج راهنما (۱۹۹۶)',
    era: 'past',
    homeX: LANDMARKS.LIGHTHOUSE.x + 8,
    homeZ: LANDMARKS.LIGHTHOUSE.z + 7,
    patrolRadius: 3.2,
    color: '#234669',
    hairColor: '#767a82',
    accentColor: '#fbbf24',
    linkedNpcId: 'npc_mira_present',
  },
  {
    id: 'npc_clara_past',
    name: 'Dr. Clara Thorne',
    nameFa: 'دکتر کلارا تورن',
    role: 'Barajin Chronos Field Researcher (1996)',
    roleFa: 'پژوهشگر ایستگاه زمانی باراجین (۱۹۹۶)',
    era: 'past',
    homeX: LANDMARKS.RESEARCH_STATION.x - 3,
    homeZ: LANDMARKS.RESEARCH_STATION.z + 7,
    patrolRadius: 3.5,
    color: '#345946',
    hairColor: '#4a2b1d',
    accentColor: '#22d3ee',
  },
  {
    id: 'npc_mira_present',
    name: 'Mira Vance',
    nameFa: 'میرا ونس',
    role: 'Qazvin City Archivist · Sabzeh Meydan (2026)',
    roleFa: 'آرشیودار میراث فرهنگی قزوین · سبزه‌میدان (۲۰۲۶)',
    era: 'present',
    homeX: LANDMARKS.HARBORMASTER_HOUSE.x - 5,
    homeZ: LANDMARKS.HARBORMASTER_HOUSE.z + 5,
    patrolRadius: 2.8,
    color: '#7c3f34',
    hairColor: '#2a221f',
    accentColor: '#38bdf8',
    linkedNpcId: 'npc_arthur_past',
  },
  {
    id: 'npc_barnaby_present',
    name: 'Haj Taghi Qazvini',
    nameFa: 'حاج تقی قزوینی',
    role: 'Elder Custodian · Imam Khomeini Bazaar (2026)',
    roleFa: 'پیرمرد بازار و خادم مسجد جامع عتیق (۲۰۲۶)',
    era: 'present',
    homeX: LANDMARKS.HARBOR_PIER.x - 2,
    homeZ: LANDMARKS.HARBOR_PIER.z - 2,
    patrolRadius: 2.5,
    color: '#52524c',
    hairColor: '#cbd5e1',
    accentColor: '#f59e0b',
  },
];

export interface NpcRuntimeInstance {
  def: NpcDef;
  rig: ProceduralCharacterRig;
  angle: number;
  currentPos: THREE.Vector3;
}

export function spawnNpcInstances(scene: THREE.Scene, flags: TimelineFlags): NpcRuntimeInstance[] {
  return VILLAGE_NPCS.map((def, idx) => {
    const rig = createProceduralCharacter({
      coatColor: def.color,
      pantsColor: '#2c3036',
      hairColor: def.hairColor,
      accentColor: def.accentColor,
    });
    const y = getTerrainHeight(def.homeX, def.homeZ, flags);
    rig.root.position.set(def.homeX, y, def.homeZ);
    scene.add(rig.root);
    return {
      def,
      rig,
      angle: idx * 1.6,
      currentPos: new THREE.Vector3(def.homeX, y, def.homeZ),
    };
  });
}

export function updateNpcInstances(
  npcs: NpcRuntimeInstance[],
  dt: number,
  elapsed: number,
  currentEra: Era,
  playerPos: THREE.Vector3,
  flags: TimelineFlags,
) {
  for (const npc of npcs) {
    const visible = npc.def.era === currentEra;
    npc.rig.root.visible = visible;
    if (!visible) continue;

    const distToPlayer = npc.currentPos.distanceTo(playerPos);
    if (distToPlayer < 6.0) {
      const dx = playerPos.x - npc.currentPos.x;
      const dz = playerPos.z - npc.currentPos.z;
      const targetYaw = Math.atan2(dx, dz);
      npc.rig.root.rotation.y = THREE.MathUtils.lerp(npc.rig.root.rotation.y, targetYaw, 1 - Math.exp(-8 * dt));
      npc.rig.updateAnimation(dt, 'idle', 0, elapsed, false);
    } else {
      npc.angle += dt * 0.32;
      const tx = npc.def.homeX + Math.cos(npc.angle) * npc.def.patrolRadius;
      const tz = npc.def.homeZ + Math.sin(npc.angle * 0.8) * npc.def.patrolRadius;
      const dx = tx - npc.currentPos.x;
      const dz = tz - npc.currentPos.z;
      const stepDist = Math.hypot(dx, dz);

      if (stepDist > 0.08) {
        const moveSpeed = 1.25 * dt;
        const factor = Math.min(1, moveSpeed / stepDist);
        npc.currentPos.x += dx * factor;
        npc.currentPos.z += dz * factor;
        npc.currentPos.y = getTerrainHeight(npc.currentPos.x, npc.currentPos.z, flags);
        npc.rig.root.position.copy(npc.currentPos);
        npc.rig.root.rotation.y = Math.atan2(dx, dz);
        npc.rig.updateAnimation(dt, 'walk', 0.55, elapsed, true);
      } else {
        npc.rig.updateAnimation(dt, 'idle', 0, elapsed, true);
      }
    }
  }
}

export function getNpcDialogue(
  npcId: string,
  lang: Language,
  flags: TimelineFlags,
  inventory: string[],
  _clues: string[],
  _memories: string[],
): Record<string, NpcDialogueNode> {
  const isFa = lang === 'fa';

  if (npcId === 'npc_arthur_past') {
    const knowsBridge = flags.BRIDGE_REPAIRED;
    const powered = flags.LIGHTHOUSE_POWER_RESTORED;

    return {
      root: {
        id: 'root',
        speaker: isFa ? 'استاد بهرام ونس' : 'Master Bahram Vance',
        role: isFa ? 'متولی آب‌انبار سردار و برج راهنما · ۱۹۹۶' : 'Keeper of Sardar Ab-Anbar & Beacon · October 1996',
        text: powered
          ? isFa
            ? 'به نور آسمان قزوین قسم—پرتو برج دوباره از فراز بادگیرهای سردار تا دامنه‌های باراجین درخشید! دستت درد نکنه مسافر!'
            : 'Look at that beam sweep across Qazvin’s roofs from Sardar Ab-Anbar to Barajin! You saved the old quarter, traveler!'
          : knowsBridge
            ? isFa
              ? 'تویی که پل رودخانه ارنزک رو در خیابان طالقانی بازسازی کردی! دمت گرم. حالا فقط منشور نوری برج رو از کارگاه مسگرها در کوچه دباغان بیار و کد ۴-۷-۲ رو تنظیم کن.'
              : 'You’re the traveler who braced the Arnazak gorge bridge on Taleghani Ave! Now bring the missing Fresnel prism from the Dabbaghan Coppersmith Workshop and set code 4-7-2.'
            : isFa
              ? 'مسافر مراقب باش، دیشب یکی منشور اصلی برج راهنمای آب‌انبار سردار رو باز کرده و برده. برای پیدا کردنش باید از روی پل ارنزک بری کارگاه مسگری.'
              : 'Careful, traveler. Someone removed the primary prism from Sardar Beacon Tower last night. Check the Coppersmith Workshop near Dabbaghan Alley.',
        choices: [
          { label: isFa ? 'کی منشور رو برداشته؟' : 'Who took the beacon prism?', nextNodeId: 'suspects' },
          { label: isFa ? 'چطور رگولاتور فرکانس رو تنظیم کنم؟' : 'How do I calibrate the Frequency Regulator?', nextNodeId: 'calibration' },
          { label: isFa ? 'میرم کارگاه و ایستگاه دانشگاه رو بررسی کنم.' : 'I’ll check the Workshop and Daneshgah Station.', action: 'close' },
        ],
      },
      suspects: {
        id: 'suspects',
        speaker: isFa ? 'استاد بهرام ونس' : 'Master Bahram Vance',
        role: isFa ? 'متولی آب‌انبار سردار و برج راهنما · ۱۹۹۶' : 'Keeper of Sardar Ab-Anbar & Beacon · October 1996',
        text: isFa
          ? 'تیم تحقیقاتی بلوار نوروزیان و دانشگاه—دکتر کلارا تورن. می‌گفتن نور برج با آزمایش زیرزمینی باراجین تداخل داره. منشور رو تو صندوقچه جلوی کارگاه مسگری قایم کردن.'
          : 'Dr. Clara Thorne’s team near Daneshgah Blvd. She claimed the beacon interfered with their Barajin vault and locked the prism outside the Workshop.',
        choices: [{ label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' }],
      },
      calibration: {
        id: 'calibration',
        speaker: isFa ? 'استاد بهرام ونس' : 'Master Bahram Vance',
        role: isFa ? 'متولی آب‌انبار سردار و برج راهنما · ۱۹۹۶' : 'Keeper of Sardar Ab-Anbar & Beacon · October 1996',
        text: isFa
          ? 'برگه کد دست‌نویسم توی خانه قاجاری کنار سبزه‌میدانه و یه نسخه ضدآبش هم توی صندوقچه برنجی کنار قنات و آسیاب رودخانه ارنزکه. اگه مسیر آب قنات رو منحرف کنی، در آینده خشک میشه و صندوقچه پیداست!'
          : 'My Calibration Sheet is at the Qajar Courtyard House near Sabzeh Meydan—and a waterproof copy sits in my brass strongbox in the Arnazak creek below the Qanat Mill!',
        choices: [
          {
            label: isFa ? 'ثبت سرنخ صندوقچه رودخانه ارنزک' : 'Note the sunken strongbox clue',
            action: 'give_clue',
            payload: 'clue_sluice_strongbox',
          },
          { label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' },
        ],
      },
    };
  }

  if (npcId === 'npc_clara_past') {
    return {
      root: {
        id: 'root',
        speaker: isFa ? 'دکتر کلارا تورن' : 'Dr. Clara Thorne',
        role: isFa ? 'پژوهشگر ایستگاه زمانی باراجین · ۱۹۹۶' : 'Barajin Chronos Field Researcher · October 1996',
        text: flags.LIGHTHOUSE_POWER_RESTORED
          ? isFa
            ? 'موج هارمونیک برج سردار همین الان قفل مغناطیسی رصدخانه زیرزمینی باراجین رو باز کرد! چهره قزوین در سال ۲۰۲۶ تغییر کرد.'
            : 'The harmonic wave from Sardar Beacon just unsealed the Barajin hillside vault! You’ve reshaped 2026 Qazvin.'
          : isFa
            ? 'اون کرونو-اسطرلاب روی مچت مال آینده‌ست! گوش کن: من منشور رو تو صندوقچه کارگاه مسگری دباغان قایم کردم تا جلوی ناپایداری کوهستان باراجین رو بگیرم.'
            : 'That’s a future Chrono-Astrolabe! Listen: I locked the prism at the Dabbaghan Workshop to prevent a resonance cascade under Barajin.',
        choices: [
          {
            label: isFa ? 'ثبت اعتراف دکتر تورن در دفترچه' : 'Log Dr. Thorne’s confession as a clue',
            action: 'give_clue',
            payload: 'clue_chronos_sabotage',
          },
          { label: isFa ? 'رصدخانه زیرزمینی باراجین چیه؟' : 'What is the Barajin Underground Vault?', nextNodeId: 'facility' },
          { label: isFa ? 'متوجه شدم.' : 'Understood.', action: 'close' },
        ],
      },
      facility: {
        id: 'facility',
        speaker: isFa ? 'دکتر کلارا تورن' : 'Dr. Clara Thorne',
        role: isFa ? 'پژوهشگر ایستگاه زمانی باراجین · ۱۹۹۶' : 'Barajin Chronos Field Researcher · October 1996',
        text: isFa
          ? 'یک اتاقک لنگر زمانی در دل دامنه‌های شمالی باراجین ساختیم. اگر رگولاتور برج سردار رو تنظیم و منشور رو نصب کنی، درِ رصدخانه در سال ۲۰۲۶ باز میشه.'
          : 'We built a localized temporal vault into the northern Barajin hills. Realigning Sardar Beacon’s regulator unseals the bulkhead decades later.',
        choices: [{ label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' }],
      },
    };
  }

  if (npcId === 'npc_mira_present') {
    const houseSaved = flags.HOUSE_STORM_SHUTTERED;
    const lighthouseSaved = flags.LIGHTHOUSE_POWER_RESTORED;

    return {
      root: {
        id: 'root',
        speaker: isFa ? 'میرا ونس' : 'Mira Vance',
        role: isFa ? 'آرشیودار میراث فرهنگی قزوین · ۲۰۲۶' : 'Qazvin City Archivist · 2026 Present',
        text: lighthouseSaved
          ? isFa
            ? 'باورم نمیشه! سی سال بود برج سردار خاموش بود و الان پرتو نورش روی بافت تاریخی قزوین می‌چرخه و درِ رصدخانه باراجین هم باز شده!'
            : 'Incredible! For thirty years Sardar Beacon stood dark, and suddenly its beam sweeps Qazvin and the Barajin vault has unsealed!'
          : houseSaved
            ? isFa
              ? 'به عمارت آجرى پدربزرگم پشت سرم نگاه کن! کرکره‌های طوفان‌گیری که در ۱۹۹۶ بستی نجاتش دادن و برگه کد دقیقاً روی میز ایوانش سالم مونده!'
              : 'Look at Grandfather’s brick courtyard house behind me! Your 1996 storm shutters saved it from the gale—his Calibration Chart is right on the porch desk!'
            : isFa
              ? 'پدربزرگم بهرام تا ۱۹۹۶ برج آب‌انبار سردار رو روشن نگه داشت. بعدش طوفان ۱۹۹۸ سقف این خانه تاریخی و برج ساعت بلدیه رو خراب کرد و شهر نوسازی شد. با ستون کریستالی وسط سبزه‌میدان می‌تونی برگردی به ۱۹۹۶.'
              : 'My grandfather Bahram kept Sardar Beacon lit until October 1996 before the great storm damaged this heritage house and Baladiyeh clocktower. Use the Sabzeh Meydan Time Anchor to travel back to 1996.',
        choices: [
          { label: isFa ? 'از کجا کد برج راهنما رو پیدا کنم؟' : 'Where can I find the Beacon calibration code?', nextNodeId: 'blackout' },
          { label: isFa ? 'الان میرم قزوین رو بررسی کنم.' : 'I’ll explore Qazvin.', action: 'close' },
        ],
      },
      blackout: {
        id: 'blackout',
        speaker: isFa ? 'میرا ونس' : 'Mira Vance',
        role: isFa ? 'آرشیودار میراث فرهنگی قزوین · ۲۰۲۶' : 'Qazvin City Archivist · 2026 Present',
        text: houseSaved
          ? isFa
            ? 'چون خانه قاجاری سالم مونده، برگه کد دقیقاً روی میز جلوی خانه است! برش دار.'
            : 'Since the heritage house survived, Bahram’s Calibration Chart is right on the porch desk outside!'
          : isFa
            ? 'یا در ۱۹۹۶ کرکره‌های این خانه رو ببند تا برگه کد سالم بمونه، یا در ۱۹۹۶ دریچه آسیاب قنات ارنزک رو بچرخون تا بستر رودخانه خشک بشه و صندوقچه برنجی پیدا بشه.'
            : 'Either reinforce this courtyard house’s shutters in 1996, or divert the Qanat Mill Sluice in 1996 to drain Arnazak creek and expose the brass strongbox.',
        choices: [
          {
            label: isFa ? 'ثبت سرنخ صندوقچه رودخانه ارنزک' : 'Note the sunken strongbox location',
            action: 'give_clue',
            payload: 'clue_sluice_strongbox',
          },
          { label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' },
        ],
      },
    };
  }

  // Haj Taghi Qazvini (2026 Present)
  const beamLit = flags.LIGHTHOUSE_POWER_RESTORED;
  const creekDrained = flags.WATER_CHANNEL_DIVERTED;
  return {
    root: {
      id: 'root',
      speaker: isFa ? 'حاج تقی قزوینی' : 'Haj Taghi Qazvini',
      role: isFa ? 'پیرمرد بازار و خادم مسجد جامع · ۲۰۲۶' : 'Bazaar Elder · Imam Khomeini St · 2026 Present',
      text: beamLit
        ? isFa
          ? 'ماشاالله! اون نور بالای سردار رو ببین... از جوونی‌ام ندیده‌بودمش! پایین تپه غربی هم راه گنجینه سنگی روشن شده.'
          : 'Look at that light above Sardar Ab-Anbar... I haven’t seen it shine since my youth! Even the western ravine vault path is lit!'
        : creekDrained
          ? isFa
            ? 'عجب! مسیر آب ارنزک خشک شده و صندوقچه برنجی استاد بهرام روی سنگ‌های بستر رودخانه پیداست!'
            : 'Remarkable—the lower Arnazak channel dried right up! Master Bahram’s brass strongbox is sitting out on dry gravel now.'
          : isFa
            ? 'سی سال از حادثه ۹۶ می‌گذره... از وقتی پل خیابان طالقانی روی ارنزک ریخت و برج سردار خاموش شد، خیلی از کوچه‌های قدیمی دباغان و بازار سوت‌وکوره.'
            : 'Thirty years since ’96... Ever since the Arnazak bridge on Taleghani collapsed and Sardar Beacon went dark, the old alleys feel quieter.',
      choices: [
        { label: isFa ? 'درباره پل ارنزک بگو.' : 'Tell me about the Arnazak Bridge.', nextNodeId: 'bridge' },
        { label: isFa ? 'در سال ۱۹۹۶ چه اتفاقی افتاد؟' : 'What happened in 1996?', nextNodeId: 'incident' },
        { label: isFa ? 'خداحافظ حاج‌آقا.' : 'See you near the bazaar.', action: 'close' },
      ],
    },
    bridge: {
      id: 'bridge',
      speaker: isFa ? 'حاج تقی قزوینی' : 'Haj Taghi Qazvini',
      role: isFa ? 'پیرمرد بازار و خادم مسجد جامع · ۲۰۲۶' : 'Bazaar Elder · Imam Khomeini St · 2026 Present',
      text: flags.BRIDGE_REPAIRED
        ? isFa
          ? 'عجیبه—امروز پل خیابان طالقانی مثل روز اولش محکم و استواره! انگار یکی سال ۹۶ با تیر چوبی کارگاه محکمش کرده.'
          : 'Amazing—today the Arnazak Bridge on Taleghani Ave stands solid as oak and iron!'
        : isFa
          ? 'تیرهاش پوسید و فرو ریخت. اگه سال ۹۶ با الوار کارگاه دباغان مرمتش می‌کردن، الان هم ماشین‌ها از روش رد می‌شدن.'
          : 'Rotted clean through. If someone had braced it with workshop oak back in ’96, traffic would still cross it today.',
      choices: [{ label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' }],
    },
    incident: {
      id: 'incident',
      speaker: isFa ? 'حاج تقی قزوینی' : 'Haj Taghi Qazvini',
      role: isFa ? 'پیرمرد بازار و خادم مسجد جامع · ۲۰۲۶' : 'Bazaar Elder · Imam Khomeini St · 2026 Present',
      text: inventory.includes('keepers_cipher')
        ? isFa
          ? 'عکس قدیمی رو پیدا کردی! روی لنز توی عکس نوشته ۴ - ۷ - ۲.'
          : 'You found Bahram’s old photo! Look at the numbers etched on the lens: 4 - 7 - 2.'
        : isFa
          ? 'جرقه آبی بالای باراجین زد و بعدش برج خاموش شد. برو سراغ ستون زمانی وسط سبزه‌میدان تا بتونی برگردی به ۱۹۹۶.'
          : 'Strange blue sparks above Barajin, then the beacon died. Use that Time Anchor in Sabzeh Meydan to see 1996 Qazvin for yourself.',
      choices: [{ label: isFa ? 'بازگشت' : 'Back', nextNodeId: 'root' }],
    },
  };
}
