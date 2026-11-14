import { ARAchievementNotification, AREntityKind, AR_ENTITY_CATALOG } from './types';

export interface ARAchievementDefinition {
  id: string;
  title: string;
  description: string;
  pointsBonus: number;
  check: (stats: AchievementStats) => boolean;
}

export interface AchievementStats {
  totalKills: number;
  titanKills: number;
  maxWave: number;
  maxCombo: number;
  maxEmpAffected: number;
  turretsDeployed: number;
  powerUpsCollected: number;
  walkedMeters: number;
}

interface ActiveNotification extends ARAchievementNotification {
  expiresAt: number;
}

const STORAGE_KEY = 'aether_ar_achievements_v1';
const NOTIFICATION_DURATION_MS = 4200;

const ACHIEVEMENTS: ARAchievementDefinition[] = [
  {
    id: 'first_kill',
    title: 'İlk Temas',
    description: 'İlk düşman dronunu başarıyla imha et.',
    pointsBonus: 100,
    check: (s) => s.totalKills >= 1,
  },
  {
    id: 'hunter_10',
    title: 'Sokak Avcısı',
    description: 'Toplam 10 düşman birimini yok et.',
    pointsBonus: 250,
    check: (s) => s.totalKills >= 10,
  },
  {
    id: 'slayer_25',
    title: 'Filo Kırıcı',
    description: 'Toplam 25 düşman birimini yok et.',
    pointsBonus: 500,
    check: (s) => s.totalKills >= 25,
  },
  {
    id: 'titan_fall',
    title: 'Titan Avcısı',
    description: 'Ağır zırhlı bir Kıyamet Titanı yok et.',
    pointsBonus: 400,
    check: (s) => s.titanKills >= 1,
  },
  {
    id: 'wave_3',
    title: 'Dalga Kıran',
    description: 'Dalga savunma modunda 3. dalgaya ulaş.',
    pointsBonus: 300,
    check: (s) => s.maxWave >= 3,
  },
  {
    id: 'wave_5',
    title: 'Kuşatma Ustası',
    description: 'Dalga savunma modunda 5. dalgaya ulaş.',
    pointsBonus: 600,
    check: (s) => s.maxWave >= 5,
  },
  {
    id: 'combo_5',
    title: 'Keskin Nişancı',
    description: '5x kombo serisine ulaş.',
    pointsBonus: 250,
    check: (s) => s.maxCombo >= 5,
  },
  {
    id: 'emp_tactician',
    title: 'Elektromanyetik Şok',
    description: 'EMP Şok Dalgası ile tek seferde en az 2 düşmanı vur.',
    pointsBonus: 250,
    check: (s) => s.maxEmpAffected >= 2,
  },
  {
    id: 'turret_engineer',
    title: 'Otonom Savunma',
    description: 'Sahaya bir savunma tareti konuşlandır.',
    pointsBonus: 150,
    check: (s) => s.turretsDeployed >= 1,
  },
  {
    id: 'powerup_collector',
    title: 'Takviye Avcısı',
    description: 'Toplam 3 taktiksel güçlendirme topla.',
    pointsBonus: 200,
    check: (s) => s.powerUpsCollected >= 3,
  },
  {
    id: 'walker_100',
    title: 'Sokak Kaşifi',
    description: 'Gerçek sokakta toplam 100 metre yürü.',
    pointsBonus: 300,
    check: (s) => s.walkedMeters >= 100,
  },
];

export class AchievementTracker {
  private unlockedIds = new Set<string>();
  private stats: AchievementStats = {
    totalKills: 0,
    titanKills: 0,
    maxWave: 1,
    maxCombo: 0,
    maxEmpAffected: 0,
    turretsDeployed: 0,
    powerUpsCollected: 0,
    walkedMeters: 0,
  };
  private notifications: ActiveNotification[] = [];

  constructor() {
    this.load();
  }

  public get totalCount(): number {
    return ACHIEVEMENTS.length;
  }

  public get unlockedCount(): number {
    return this.unlockedIds.size;
  }

  public recordEnemyKill(
    kind: AREntityKind,
    combo: number,
  ): ARAchievementNotification[] {
    if (!AR_ENTITY_CATALOG[kind].isEnemy) return [];
    this.stats.totalKills += 1;
    if (kind === 'drone_titan') {
      this.stats.titanKills += 1;
    }
    if (combo > this.stats.maxCombo) {
      this.stats.maxCombo = combo;
    }
    return this.evaluate();
  }

  public recordWaveReached(wave: number): ARAchievementNotification[] {
    if (wave > this.stats.maxWave) {
      this.stats.maxWave = wave;
    }
    return this.evaluate();
  }

  public recordEmpWave(affectedEnemies: number): ARAchievementNotification[] {
    if (affectedEnemies > this.stats.maxEmpAffected) {
      this.stats.maxEmpAffected = affectedEnemies;
    }
    return this.evaluate();
  }

  public recordTurretDeployed(): ARAchievementNotification[] {
    this.stats.turretsDeployed += 1;
    return this.evaluate();
  }

  public recordPowerUpCollected(): ARAchievementNotification[] {
    this.stats.powerUpsCollected += 1;
    return this.evaluate();
  }

  public recordWalkDistance(stepMeters: number): ARAchievementNotification[] {
    if (stepMeters <= 0) return [];
    this.stats.walkedMeters += stepMeters;
    return this.evaluate();
  }

  public getActiveNotifications(
    now = performance.now(),
  ): ARAchievementNotification[] {
    this.notifications = this.notifications.filter((n) => n.expiresAt > now);
    return this.notifications.map(({ expiresAt: _e, ...rest }) => rest);
  }

  public clearActiveNotifications(): void {
    this.notifications = [];
  }

  private evaluate(): ARAchievementNotification[] {
    const newlyUnlocked: ARAchievementNotification[] = [];
    const now = performance.now();

    for (const def of ACHIEVEMENTS) {
      if (this.unlockedIds.has(def.id)) continue;
      if (!def.check(this.stats)) continue;

      this.unlockedIds.add(def.id);
      const item: ARAchievementNotification = {
        id: def.id,
        title: def.title,
        description: def.description,
        pointsBonus: def.pointsBonus,
      };
      newlyUnlocked.push(item);

      this.notifications.push({
        ...item,
        expiresAt: now + NOTIFICATION_DURATION_MS + (this.notifications.length * 450),
      });
    }

    if (this.notifications.length > 3) {
      this.notifications = this.notifications.slice(-3);
    }

    this.save();
    return newlyUnlocked;
  }

  private load(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        unlockedIds?: string[];
        stats?: Partial<AchievementStats>;
      };
      if (Array.isArray(parsed.unlockedIds)) {
        for (const id of parsed.unlockedIds) {
          if (typeof id === 'string') this.unlockedIds.add(id);
        }
      }
      if (parsed.stats && typeof parsed.stats === 'object') {
        this.stats = {
          ...this.stats,
          ...parsed.stats,
        };
      }
    } catch {
      // Ignore storage read errors
    }
  }

  private save(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          unlockedIds: Array.from(this.unlockedIds),
          stats: this.stats,
        }),
      );
    } catch {
      // Ignore storage write errors
    }
  }
}
