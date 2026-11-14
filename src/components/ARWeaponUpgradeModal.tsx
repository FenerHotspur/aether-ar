import React from 'react';
import { ArrowRight, Flame, Gauge, Zap } from 'lucide-react';
import {
  ARWeaponKind,
  ARWeaponUpgradeStat,
  ARWeaponUpgradesSnapshot,
} from '../ar-engine/types';

interface ARWeaponUpgradeModalProps {
  wave: number;
  upgradeCredits: number;
  weaponUpgrades: ARWeaponUpgradesSnapshot;
  onUpgrade: (weapon: ARWeaponKind, stat: ARWeaponUpgradeStat) => void;
  onContinue: () => void;
}

const WEAPON_META: Array<{
  kind: ARWeaponKind;
  name: string;
  subtitle: string;
}> = [
  {
    kind: 'pulse',
    name: '1 · Plazma',
    subtitle: 'Yüksek seri atışlı standart enerji tüfeği',
  },
  {
    kind: 'railbeam',
    name: '2 · Raylı Işın',
    subtitle: 'Yüksek delici güce sahip lazer ışını',
  },
];

export const ARWeaponUpgradeModal: React.FC<ARWeaponUpgradeModalProps> = ({
  wave,
  upgradeCredits,
  weaponUpgrades,
  onUpgrade,
  onContinue,
}) => {
  return (
    <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center p-4">
      <div className="pointer-events-auto max-w-lg w-full max-h-[88vh] overflow-y-auto p-6 rounded-2xl bg-white border border-zinc-200 shadow-2xl space-y-5 text-zinc-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-emerald-600">
              Dalga {wave} Temizlendi · Kalkan +%15 Yenilenecek
            </div>
            <h2 className="font-display text-2xl font-bold text-zinc-900 mt-0.5">
              Silah Geliştirme
            </h2>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200 text-right shrink-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Kullanılabilir Puan
            </div>
            <div className="text-base font-mono-tabular font-bold text-zinc-900">
              {upgradeCredits.toLocaleString('tr-TR')}
            </div>
          </div>
        </div>

        {/* Weapon Upgrade Cards */}
        <div className="space-y-3">
          {WEAPON_META.map(({ kind, name, subtitle }) => {
            const track = weaponUpgrades[kind];
            const canBuyFireRate =
              track.fireRateCost !== null && upgradeCredits >= track.fireRateCost;
            const canBuyDamage =
              track.damageCost !== null && upgradeCredits >= track.damageCost;

            return (
              <div
                key={kind}
                className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-display font-bold text-zinc-900">
                      {kind === 'pulse' ? (
                        <Flame className="w-4 h-4 text-amber-500" />
                      ) : (
                        <Zap className="w-4 h-4 text-sky-600" />
                      )}
                      {name}
                    </div>
                    <div className="text-xs text-zinc-500 mt-0.5">{subtitle}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Fire Rate Upgrade */}
                  <div className="p-3 rounded-xl bg-white border border-zinc-200 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                        <Gauge className="w-3.5 h-3.5 text-zinc-600" />
                        Ateş Hızı
                      </span>
                      <span className="text-[11px] font-mono-tabular font-semibold text-zinc-500">
                        Sv. {track.fireRateLevel}/{track.maxLevel}
                      </span>
                    </div>

                    <div className="text-xs font-mono-tabular font-bold text-sky-600">
                      {track.fireRateLabel}
                    </div>

                    <button
                      type="button"
                      disabled={!canBuyFireRate}
                      onClick={() => onUpgrade(kind, 'fireRate')}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold transition-colors font-mono-tabular ${
                        track.fireRateCost === null
                          ? 'bg-zinc-100 text-zinc-400 border border-zinc-200'
                          : canBuyFireRate
                            ? 'bg-zinc-900 hover:bg-zinc-800 text-white shadow-xs'
                            : 'bg-white text-zinc-400 border border-zinc-200'
                      }`}
                    >
                      {track.fireRateCost === null
                        ? 'Maksimum Seviye'
                        : `Geliştir · ${track.fireRateCost.toLocaleString('tr-TR')} P`}
                    </button>
                  </div>

                  {/* Damage Upgrade */}
                  <div className="p-3 rounded-xl bg-white border border-zinc-200 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                        <Flame className="w-3.5 h-3.5 text-zinc-600" />
                        Mermi Hasarı
                      </span>
                      <span className="text-[11px] font-mono-tabular font-semibold text-zinc-500">
                        Sv. {track.damageLevel}/{track.maxLevel}
                      </span>
                    </div>

                    <div className="text-xs font-mono-tabular font-bold text-amber-600">
                      {track.damageLabel}
                    </div>

                    <button
                      type="button"
                      disabled={!canBuyDamage}
                      onClick={() => onUpgrade(kind, 'damage')}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold transition-colors font-mono-tabular ${
                        track.damageCost === null
                          ? 'bg-zinc-100 text-zinc-400 border border-zinc-200'
                          : canBuyDamage
                            ? 'bg-zinc-900 hover:bg-zinc-800 text-white shadow-xs'
                            : 'bg-white text-zinc-400 border border-zinc-200'
                      }`}
                    >
                      {track.damageCost === null
                        ? 'Maksimum Seviye'
                        : `Geliştir · ${track.damageCost.toLocaleString('tr-TR')} P`}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Next Wave CTA */}
        <button
          type="button"
          onClick={onContinue}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-sm font-bold text-white transition-colors shadow-sm"
        >
          Dalga {wave + 1} Başlat
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
