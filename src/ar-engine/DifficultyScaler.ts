import { AREntityKind } from './types';

export interface WaveDifficultyProfile {
  wave: number;
  enemyCount: number;
  spawnInterval: number;
  speedMultiplier: number;
  strafeMultiplier: number;
  attackFrequencyMultiplier: number;
  telegraphDuration: number;
  boltSpeed: number;
}

export class DifficultyScaler {
  public getWaveProfile(wave: number): WaveDifficultyProfile {
    const w = Math.max(1, wave);
    const offset = w - 1;

    return {
      wave: w,
      enemyCount: this.getEnemyCount(w),
      spawnInterval: this.getSpawnInterval(w),
      speedMultiplier: 1 + Math.min(1.15, offset * 0.095),
      strafeMultiplier: 1 + Math.min(0.65, offset * 0.055),
      attackFrequencyMultiplier: 1 + Math.min(1.4, offset * 0.12),
      telegraphDuration: Math.max(0.62, 1.05 - offset * 0.045),
      boltSpeed: 3.9 + Math.min(4.2, offset * 0.28),
    };
  }

  public getEnemyCount(wave: number): number {
    const w = Math.max(1, wave);
    const base = 3 + w * 2 + Math.floor((w - 1) / 2);
    return Math.min(32, base);
  }

  public getSpawnInterval(wave: number): number {
    const w = Math.max(1, wave);
    return Math.max(0.48, 1.65 - (w - 1) * 0.12);
  }

  public getApproachSpeed(baseMoveSpeed: number, wave: number): number {
    const { speedMultiplier } = this.getWaveProfile(wave);
    return baseMoveSpeed * speedMultiplier;
  }

  public getStrafeSpeed(baseStrafeSpeed: number, wave: number): number {
    const { strafeMultiplier } = this.getWaveProfile(wave);
    return baseStrafeSpeed * strafeMultiplier;
  }

  public getInitialAttackCooldown(wave: number): number {
    const { attackFrequencyMultiplier } = this.getWaveProfile(wave);
    const base = 2.1 + Math.random() * 2.1;
    return Math.max(0.95, base / attackFrequencyMultiplier);
  }

  public getAttackCooldown(wave: number): number {
    const { attackFrequencyMultiplier } = this.getWaveProfile(wave);
    const base = 3.2 + Math.random() * 2.4;
    return Math.max(1.2, base / attackFrequencyMultiplier);
  }

  public getTelegraphDuration(wave: number): number {
    return this.getWaveProfile(wave).telegraphDuration;
  }

  public getBoltSpeed(wave: number): number {
    return this.getWaveProfile(wave).boltSpeed;
  }

  public getBoltDamage(baseAttackDamage: number, wave: number): number {
    const waveBonus = 1 + Math.min(0.6, Math.max(0, wave - 1) * 0.06);
    return Math.max(8, Math.round(baseAttackDamage * 0.6 * waveBonus));
  }

  public pickWaveEnemyKind(wave: number): AREntityKind {
    const offset = Math.max(0, wave - 1);
    const weights: Array<{ kind: AREntityKind; weight: number }> = [
      { kind: 'drone_scout', weight: Math.max(0.12, 0.32 - offset * 0.035) },
      { kind: 'drone_striker', weight: 0.2 + Math.min(0.12, offset * 0.02) },
      { kind: 'alien_xenomorph', weight: 0.22 + Math.min(0.16, offset * 0.03) },
      { kind: 'harvester_saucer', weight: 0.14 + Math.min(0.18, offset * 0.035) },
      { kind: 'drone_heavy', weight: 0.12 + Math.min(0.12, offset * 0.025) },
      { kind: 'drone_titan', weight: 0.08 + Math.min(0.14, offset * 0.03) },
    ];

    const totalWeight = weights.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const entry of weights) {
      roll -= entry.weight;
      if (roll <= 0) {
        return entry.kind;
      }
    }
    return 'drone_scout';
  }
}
