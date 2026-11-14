export type ARTrackingSource = 'simulator' | 'streetview' | 'camera';

export type ARGameMode = 'defense' | 'sandbox';

export type AREntityKind =
  | 'drone_scout'
  | 'drone_heavy'
  | 'drone_striker'
  | 'drone_titan'
  | 'alien_xenomorph'
  | 'harvester_saucer'
  | 'anchor_beacon'
  | 'relic_crystal'
  | 'turret_sentry';

export type ARPlayState = 'ready' | 'playing' | 'wave_clear' | 'paused' | 'gameover';

export type ARCameraStatus =
  | 'simulator'
  | 'streetview'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface StreetViewNavLink {
  pano: string;
  heading: number;
  description: string;
}

export interface ARGeoWaypoint {
  id: string;
  label: string;
  position: GeoPoint;
  kind: 'rift' | 'relic';
  collected: boolean;
}

export interface ARWalkState {
  location: GeoPoint;
  accuracyM: number | null;
  walkedMeters: number;
  gpsActive: boolean;
  gpsError: string | null;
  streetLabel: string | null;
  streetViewReady: boolean;
  streetViewError: string | null;
  svLinks: StreetViewNavLink[];
}

export interface AREngineConfig {
  entityScale: number;
  sensitivity: number;
  showSpatialGrid: boolean;
  hoverAmplitude: number;
  audioEnabled: boolean;
  sandboxSpawnKind: AREntityKind;
}

export type ARWeaponKind = 'pulse' | 'railbeam';

export type ARWeaponUpgradeStat = 'fireRate' | 'damage';

export interface ARWeaponUpgradeLevels {
  fireRateLevel: number;
  damageLevel: number;
  maxLevel: number;
  fireRateCost: number | null;
  damageCost: number | null;
  fireRateLabel: string;
  damageLabel: string;
}

export type ARWeaponUpgradesSnapshot = Record<ARWeaponKind, ARWeaponUpgradeLevels>;

export type ARPowerUpKind = 'shield' | 'energy' | 'overcharge';

export type ARWeatherKind = 'clear' | 'fog' | 'rain' | 'snow';

export interface ARWeatherModifiers {
  kind: ARWeatherKind;
  label: string;
  effectSummary: string;
  enemyAttackRange: number;
  enemyLockRange: number;
  shieldRegenMultiplier: number;
  enemySpeedMultiplier: number;
  energyRegenMultiplier: number;
}

export interface ARProjectedTarget {
  id: string;
  name: string;
  kind: AREntityKind;
  hp: number;
  maxHp: number;
  screenX: number; // percentage 0..100
  screenY: number; // percentage 0..100
  inFront: boolean;
  onScreen: boolean;
  offscreenAngleDeg: number;
  distanceM: number;
  isTelegraphing: boolean;
  isLocked: boolean;
}

export interface ARCombatEvent {
  id: number;
  text: string;
  tone: 'hit' | 'kill' | 'crit' | 'damage' | 'emp' | 'walk' | 'wave';
  xPct: number;
  yPct: number;
}

export interface ARAchievementNotification {
  id: string;
  title: string;
  description: string;
  pointsBonus: number;
}

export interface ARHudSnapshot {
  score: number;
  highScore: number;
  wave: number;
  waveRemaining: number;
  waveTotal: number;
  combo: number;
  shield: number;
  maxShield: number;
  weapon: ARWeaponKind;
  weaponEnergy: number;
  empCooldown: number;
  empMaxCooldown: number;
  overdrive: number;
  overdriveActive: boolean;
  overchargeRemainingSec: number;
  entitiesCount: number;
  anchorsCount: number;
  lockedTargetName: string | null;
  lockedTargetDist: number | null;
  reticleSurfaceValid: boolean;
  reticlePos: { x: number; y: number; z: number };
  headingDeg: number;
  pitchDeg: number;
  gyroActive: boolean;
  lastHitAt: number;
  lastCritAt: number;
  lastDamageAt: number;
  targets: ARProjectedTarget[];
  combatEvents: ARCombatEvent[];
  achievementNotifications: ARAchievementNotification[];
  unlockedAchievementsCount: number;
  totalAchievementsCount: number;
  upgradeCredits: number;
  weaponUpgrades: ARWeaponUpgradesSnapshot;
  weather: ARWeatherKind;
  weatherLabel: string;
  weatherEffectSummary: string;
  webglError: string | null;
}

export type ARMovementPattern = 'standard' | 'zigzag' | 'surge';

export interface AREntityMetadata {
  kind: AREntityKind;
  label: string;
  description: string;
  defaultHp: number;
  points: number;
  grounded: boolean;
  isEnemy: boolean;
  movementPattern?: ARMovementPattern;
  moveSpeed: number;
  strafeSpeed: number;
  strafeFreq: number;
  attackDamage: number;
  hitRadius: number;
}

export const AR_ENTITY_CATALOG: Record<AREntityKind, AREntityMetadata> = {
  drone_scout: {
    kind: 'drone_scout',
    label: 'Swarmer',
    description:
      'Zehir yeşili dikenli kabuklu, parlayan yeşil gözlü ve 6 eklemli örümcek bacaklı hızlı sürü yaratığı.',
    defaultHp: 1,
    points: 100,
    grounded: false,
    isEnemy: true,
    moveSpeed: 1.02,
    strafeSpeed: 0.9,
    strafeFreq: 1.5,
    attackDamage: 15,
    hitRadius: 0.62,
  },
  drone_striker: {
    kind: 'drone_striker',
    label: 'Gölge Avcısı',
    description:
      'Yüksek hızda zikzak çizerek saldıran biyo-zırhlı çevik avcı yaratık.',
    defaultHp: 1,
    points: 190,
    grounded: false,
    isEnemy: true,
    moveSpeed: 1.62,
    strafeSpeed: 1.7,
    strafeFreq: 2.8,
    attackDamage: 20,
    hitRadius: 0.68,
  },
  drone_heavy: {
    kind: 'drone_heavy',
    label: 'Zırhlı Muhafız',
    description:
      'Magma damarlı ağır obsidyen zırhıyla yaklaşan yüksek dayanıklılıklı savaşçı.',
    defaultHp: 3,
    points: 280,
    grounded: false,
    isEnemy: true,
    moveSpeed: 0.62,
    strafeSpeed: 0.35,
    strafeFreq: 1.1,
    attackDamage: 25,
    hitRadius: 0.78,
  },
  drone_titan: {
    kind: 'drone_titan',
    label: 'Kıyamet Brute',
    description:
      'Lav damarlı 4 kollu devasa obsidyen zırhlı, omuz dikenli ağır kuşatma canavarı.',
    defaultHp: 5,
    points: 480,
    grounded: false,
    isEnemy: true,
    movementPattern: 'standard',
    moveSpeed: 0.44,
    strafeSpeed: 0.16,
    strafeFreq: 0.8,
    attackDamage: 40,
    hitRadius: 0.96,
  },
  alien_xenomorph: {
    kind: 'alien_xenomorph',
    label: 'Biyo-Stalker',
    description:
      'Kobalt mavisi biyolüminesan kafatası antenli, sırt dikenli ve keskin zigzag manevralı çevik avcı.',
    defaultHp: 3,
    points: 340,
    grounded: false,
    isEnemy: true,
    movementPattern: 'zigzag',
    moveSpeed: 1.18,
    strafeSpeed: 2.35,
    strafeFreq: 2.4,
    attackDamage: 26,
    hitRadius: 0.72,
  },
  harvester_saucer: {
    kind: 'harvester_saucer',
    label: 'Psiyonik Beyin Ahtapotu',
    description:
      'Mor parlayan kıvrımlı beyin küreli, psiyonik haleli ve 8 dokunaçlı uçan uzaylı yaratık.',
    defaultHp: 4,
    points: 420,
    grounded: false,
    isEnemy: true,
    movementPattern: 'surge',
    moveSpeed: 0.92,
    strafeSpeed: 0.95,
    strafeFreq: 1.3,
    attackDamage: 32,
    hitRadius: 0.84,
  },
  anchor_beacon: {
    kind: 'anchor_beacon',
    label: 'Çapa İşaretçisi',
    description: 'Zemin düzlemine sabitlenen uzamsal referans istasyonu.',
    defaultHp: 999,
    points: 0,
    grounded: true,
    isEnemy: false,
    moveSpeed: 0,
    strafeSpeed: 0,
    strafeFreq: 0,
    attackDamage: 0,
    hitRadius: 0.45,
  },
  relic_crystal: {
    kind: 'relic_crystal',
    label: 'Enerji Kristali',
    description: 'Yüzey üzerinde dönen kırılımlı rezonans prizması.',
    defaultHp: 1,
    points: 150,
    grounded: true,
    isEnemy: false,
    moveSpeed: 0,
    strafeSpeed: 0,
    strafeFreq: 0,
    attackDamage: 0,
    hitRadius: 0.55,
  },
  turret_sentry: {
    kind: 'turret_sentry',
    label: 'Savunma Tareti',
    description: 'Yakındaki düşman dronelara otomatik ateş açan zemin tareti.',
    defaultHp: 999,
    points: 0,
    grounded: true,
    isEnemy: false,
    moveSpeed: 0,
    strafeSpeed: 0,
    strafeFreq: 0,
    attackDamage: 0,
    hitRadius: 0.5,
  },
};

export interface PresetStreetSpot {
  id: string;
  name: string;
  location: GeoPoint;
  heading: number;
}

export const PRESET_STREET_SPOTS: PresetStreetSpot[] = [
  {
    id: 'galata',
    name: 'Galata Kulesi',
    location: { lat: 41.02563, lng: 28.97412 },
    heading: 15,
  },
  {
    id: 'istiklal',
    name: 'İstiklal Caddesi',
    location: { lat: 41.03358, lng: 28.97791 },
    heading: 205,
  },
  {
    id: 'kadikoy',
    name: 'Kadıköy Moda Sahil',
    location: { lat: 40.98374, lng: 29.02685 },
    heading: 240,
  },
  {
    id: 'besiktas',
    name: 'Beşiktaş Meydan',
    location: { lat: 41.04218, lng: 29.00635 },
    heading: 120,
  },
];
