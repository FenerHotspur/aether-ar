import {
  ARWeaponKind,
  ARWeaponUpgradeLevels,
  ARWeaponUpgradeStat,
  ARWeaponUpgradesSnapshot,
} from './types';

interface WeaponUpgradeTrack {
  fireRateLevel: number;
  damageLevel: number;
}

const MAX_UPGRADE_LEVEL = 5;

const FIRE_RATE_COSTS: Record<ARWeaponKind, number[]> = {
  pulse: [250, 450, 750, 1150],
  railbeam: [300, 550, 850, 1250],
};

const DAMAGE_COSTS: Record<ARWeaponKind, number[]> = {
  pulse: [300, 550, 900, 1350],
  railbeam: [350, 650, 1050, 1500],
};

const COOLDOWN_MULTIPLIERS = [1.0, 0.85, 0.72, 0.62, 0.54];
const PULSE_DAMAGE_BY_LEVEL = [1, 2, 3, 4, 5];
const RAIL_DAMAGE_BY_LEVEL = [2, 3, 4, 5, 7];

export class WeaponUpgradeSystem {
  private levels: Record<ARWeaponKind, WeaponUpgradeTrack> = {
    pulse: { fireRateLevel: 1, damageLevel: 1 },
    railbeam: { fireRateLevel: 1, damageLevel: 1 },
  };

  public reset(): void {
    this.levels = {
      pulse: { fireRateLevel: 1, damageLevel: 1 },
      railbeam: { fireRateLevel: 1, damageLevel: 1 },
    };
  }

  public getCooldownMultiplier(weapon: ARWeaponKind): number {
    const lv = this.levels[weapon].fireRateLevel;
    return COOLDOWN_MULTIPLIERS[Math.min(lv - 1, COOLDOWN_MULTIPLIERS.length - 1)];
  }

  public getBaseDamage(weapon: ARWeaponKind): number {
    const lv = this.levels[weapon].damageLevel;
    const table = weapon === 'pulse' ? PULSE_DAMAGE_BY_LEVEL : RAIL_DAMAGE_BY_LEVEL;
    return table[Math.min(lv - 1, table.length - 1)];
  }

  public getUpgradeCost(
    weapon: ARWeaponKind,
    stat: ARWeaponUpgradeStat,
  ): number | null {
    const track = this.levels[weapon];
    const currentLv = stat === 'fireRate' ? track.fireRateLevel : track.damageLevel;
    if (currentLv >= MAX_UPGRADE_LEVEL) return null;
    const costs = stat === 'fireRate' ? FIRE_RATE_COSTS[weapon] : DAMAGE_COSTS[weapon];
    return costs[currentLv - 1] ?? null;
  }

  public upgrade(
    weapon: ARWeaponKind,
    stat: ARWeaponUpgradeStat,
    availablePoints: number,
  ): { success: boolean; cost: number; level: number } {
    const cost = this.getUpgradeCost(weapon, stat);
    if (cost === null || availablePoints < cost) {
      return {
        success: false,
        cost: cost ?? 0,
        level:
          stat === 'fireRate'
            ? this.levels[weapon].fireRateLevel
            : this.levels[weapon].damageLevel,
      };
    }

    if (stat === 'fireRate') {
      this.levels[weapon].fireRateLevel += 1;
      return {
        success: true,
        cost,
        level: this.levels[weapon].fireRateLevel,
      };
    }

    this.levels[weapon].damageLevel += 1;
    return {
      success: true,
      cost,
      level: this.levels[weapon].damageLevel,
    };
  }

  public getSnapshot(): ARWeaponUpgradesSnapshot {
    return {
      pulse: this.buildWeaponSnapshot('pulse'),
      railbeam: this.buildWeaponSnapshot('railbeam'),
    };
  }

  private buildWeaponSnapshot(weapon: ARWeaponKind): ARWeaponUpgradeLevels {
    const track = this.levels[weapon];
    const mult = this.getCooldownMultiplier(weapon);
    const speedBonusPct = Math.round((1 / mult - 1) * 100);
    const dmg = this.getBaseDamage(weapon);

    return {
      fireRateLevel: track.fireRateLevel,
      damageLevel: track.damageLevel,
      maxLevel: MAX_UPGRADE_LEVEL,
      fireRateCost: this.getUpgradeCost(weapon, 'fireRate'),
      damageCost: this.getUpgradeCost(weapon, 'damage'),
      fireRateLabel: speedBonusPct > 0 ? `+%${speedBonusPct} Hız` : 'Standart',
      damageLabel: `${dmg} Hasar`,
    };
  }
}
