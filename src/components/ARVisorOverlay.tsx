import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { ARHudSnapshot } from '../ar-engine/types';

interface ARVisorOverlayProps {
  hud: ARHudSnapshot;
  isPlayingDefense: boolean;
}

export const ARVisorOverlay: React.FC<ARVisorOverlayProps> = ({
  hud,
  isPlayingDefense,
}) => {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    let raf = 0;
    const recentHit =
      now - hud.lastHitAt < 260 ||
      now - hud.lastCritAt < 320 ||
      now - hud.lastDamageAt < 420;
    if (!recentHit) return;

    const tick = () => {
      const t = performance.now();
      setNow(t);
      if (
        t - hud.lastHitAt < 280 ||
        t - hud.lastCritAt < 340 ||
        t - hud.lastDamageAt < 440
      ) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hud.lastHitAt, hud.lastCritAt, hud.lastDamageAt]);

  const hitFlashActive = performance.now() - hud.lastHitAt < 180;
  const critFlashActive = performance.now() - hud.lastCritAt < 240;
  const damageFlashActive = performance.now() - hud.lastDamageAt < 320;

  const isRail = hud.weapon === 'railbeam';
  const energyArcRadius = 24;
  const energyArcCirc = 2 * Math.PI * energyArcRadius;
  const energyDash = (hud.weaponEnergy / 100) * (energyArcCirc * 0.35);

  const reticleStroke = hud.overdriveActive
    ? '#38BDF8'
    : hud.lockedTargetName
      ? '#F59E0B'
      : isRail
        ? '#22D3EE'
        : 'rgba(255,255,255,0.72)';

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-20 pointer-events-none overflow-hidden"
    >
      {/* Screen-edge Damage Flash */}
      <div
        className={`absolute inset-0 transition-opacity duration-150 ${
          damageFlashActive ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          boxShadow: 'inset 0 0 110px 26px rgba(239, 68, 68, 0.55)',
        }}
      />

      {/* Atmospheric Weather Screen Tint (Zero Backdrop-Filter) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          hud.weather === 'clear' ? 'opacity-0' : 'opacity-100'
        }`}
        style={
          hud.weather === 'fog'
            ? {
                background:
                  'radial-gradient(circle at 50% 45%, rgba(226,232,240,0.16) 0%, rgba(203,213,225,0.42) 100%)',
              }
            : hud.weather === 'rain'
              ? {
                  background:
                    'linear-gradient(to bottom, rgba(15,23,42,0.22), rgba(30,41,59,0.12))',
                }
              : hud.weather === 'snow'
                ? {
                    boxShadow:
                      'inset 0 0 95px 18px rgba(241, 245, 249, 0.36)',
                  }
                : undefined
        }
      />

      {/* Screen-edge Overdrive Aura */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          hud.overdriveActive ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          boxShadow: 'inset 0 0 85px 14px rgba(56, 189, 248, 0.28)',
        }}
      />

      {/* Top-Center HUD Stack: 2X Power-Up & Achievement Notifications */}
      {( (isPlayingDefense && hud.overchargeRemainingSec > 0) ||
        hud.achievementNotifications.length > 0 ) && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-[90vw] max-w-sm">
          {isPlayingDefense && hud.overchargeRemainingSec > 0 && (
            <div className="px-3 py-1 rounded-xl bg-white border border-zinc-200 text-xs font-mono-tabular font-bold text-zinc-900 shadow-md">
              2X Hasar · {hud.overchargeRemainingSec}s
            </div>
          )}

          {hud.achievementNotifications.map((ach) => (
            <div
              key={ach.id}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white border border-zinc-200 text-zinc-900 shadow-xl"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-amber-600" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-600">
                    Başarı Kazanıldı · {hud.unlockedAchievementsCount}/{hud.totalAchievementsCount}
                  </span>
                  <span className="text-[11px] font-mono-tabular font-bold text-emerald-600 shrink-0">
                    +{ach.pointsBonus}
                  </span>
                </div>
                <div className="text-sm font-display font-bold text-zinc-900 truncate">
                  {ach.title}
                </div>
                <div className="text-xs text-zinc-500 truncate">
                  {ach.description}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Projected 3D Enemy Brackets & Segmented HP Bars */}
      {isPlayingDefense &&
        hud.targets.map((target) => {
          if (target.onScreen) {
            const hpPct = Math.max(
              0,
              Math.min(100, (target.hp / target.maxHp) * 100),
            );
            const showBar = target.maxHp > 1 || target.isLocked || target.isTelegraphing;
            return (
              <div
                key={target.id}
                className="absolute -translate-x-1/2 -translate-y-full transition-transform duration-75"
                style={{
                  left: `${target.screenX.toFixed(1)}%`,
                  top: `${target.screenY.toFixed(1)}%`,
                }}
              >
                <div className="flex flex-col items-center gap-1">
                  {target.isTelegraphing && (
                    <span className="text-[10px] font-mono-tabular font-bold tracking-wider text-red-600 bg-white px-1.5 py-0.5 rounded border border-red-200 shadow-sm">
                      Saldırı
                    </span>
                  )}

                  {showBar && (
                    <div className="flex flex-col items-center">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-zinc-900 whitespace-nowrap bg-white/95 border border-zinc-200 px-1.5 py-0.5 rounded shadow-sm">
                        <span className="font-semibold">{target.name}</span>
                        <span className="text-zinc-500">{target.distanceM}m</span>
                      </div>
                      <div className="w-16 h-1.5 mt-0.5 rounded-full bg-white/90 border border-zinc-200 overflow-hidden shadow-xs">
                        <div
                          className={`h-full transition-all duration-100 ${
                            target.isTelegraphing
                              ? 'bg-red-500'
                              : target.kind === 'alien_xenomorph'
                                ? 'bg-lime-600'
                                : target.kind === 'harvester_saucer'
                                  ? 'bg-cyan-600'
                                  : target.kind === 'drone_titan'
                                    ? 'bg-orange-500'
                                    : target.kind === 'drone_striker'
                                      ? 'bg-purple-600'
                                      : 'bg-zinc-900'
                          }`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          }

          // Off-screen 360° directional threat chevron along elliptical perimeter
          const rad = (target.offscreenAngleDeg * Math.PI) / 180;
          const ringX = 50 + Math.sin(rad) * 41;
          const ringY = 50 - Math.cos(rad) * 35;

          return (
            <div
              key={target.id}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${ringX.toFixed(1)}%`,
                top: `${ringY.toFixed(1)}%`,
              }}
            >
              <div
                className="flex items-center justify-center"
                style={{ transform: `rotate(${target.offscreenAngleDeg}deg)` }}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path
                    d="M10 2L16.5 14.5L10 11.5L3.5 14.5L10 2Z"
                    fill={target.isTelegraphing ? '#EF4444' : '#F59E0B'}
                    fillOpacity="0.92"
                    stroke="#09090B"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>
            </div>
          );
        })}

      {/* Floating Combat Events (Scores, Crits, Intercepts, Wave Calls) */}
      {hud.combatEvents.map((ev) => {
        const toneClass =
          ev.tone === 'crit'
            ? 'text-cyan-300 text-sm font-bold'
            : ev.tone === 'kill'
              ? 'text-amber-300 text-sm font-bold'
              : ev.tone === 'damage'
                ? 'text-red-400 text-sm font-bold'
                : ev.tone === 'emp' || ev.tone === 'wave'
                  ? 'text-cyan-200 text-base font-display font-bold tracking-wide'
                  : ev.tone === 'walk'
                    ? 'text-emerald-300 text-xs font-semibold'
                    : 'text-zinc-100 text-xs font-semibold';
        return (
          <div
            key={ev.id}
            className={`absolute -translate-x-1/2 -translate-y-1/2 font-mono-tabular drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap animate-[fadeSlideUp_0.9s_ease-out_forwards] ${toneClass}`}
            style={{
              left: `${ev.xPct.toFixed(1)}%`,
              top: `${ev.yPct.toFixed(1)}%`,
            }}
          >
            {ev.text}
          </div>
        );
      })}

      {/* Center Dynamic Tactical Reticle & Hitmarker */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative flex flex-col items-center">
          <svg
            width="68"
            height="68"
            viewBox="0 0 68 68"
            fill="none"
            className={`transition-transform duration-100 ${
              hud.lockedTargetName ? 'scale-110' : 'scale-100'
            }`}
          >
            {/* Weapon Energy Arc */}
            <circle
              cx="34"
              cy="34"
              r={energyArcRadius}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="2"
              strokeDasharray={`${energyArcCirc * 0.35} ${energyArcCirc}`}
              transform="rotate(145 34 34)"
              strokeLinecap="round"
            />
            <circle
              cx="34"
              cy="34"
              r={energyArcRadius}
              stroke={hud.overdriveActive ? '#F59E0B' : '#22D3EE'}
              strokeWidth="2.2"
              strokeDasharray={`${energyDash} ${energyArcCirc}`}
              transform="rotate(145 34 34)"
              strokeLinecap="round"
            />

            {/* Precision Corner Brackets */}
            {isRail ? (
              <g stroke={reticleStroke} strokeWidth="1.6" strokeLinecap="round">
                <path d="M18 24V18H24M44 18H50V24M50 44V50H44M24 50H18V44" />
                <line x1="11" y1="34" x2="21" y2="34" />
                <line x1="47" y1="34" x2="57" y2="34" />
              </g>
            ) : (
              <g stroke={reticleStroke} strokeWidth="1.5" strokeLinecap="round">
                <circle
                  cx="34"
                  cy="34"
                  r="14"
                  strokeDasharray="6 6"
                  strokeOpacity="0.7"
                />
                <path d="M34 9V17M34 51V59M9 34H17M51 34H59" />
              </g>
            )}

            {/* Center Dot */}
            <circle
              cx="34"
              cy="34"
              r="2.4"
              fill={hud.lockedTargetName ? '#F59E0B' : '#FFFFFF'}
            />

            {/* Crisp Hitmarker X on Impact */}
            {(hitFlashActive || critFlashActive) && (
              <g
                stroke={critFlashActive ? '#38BDF8' : '#F59E0B'}
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <line x1="22" y1="22" x2="28" y2="28" />
                <line x1="46" y1="22" x2="40" y2="28" />
                <line x1="22" y1="46" x2="28" y2="40" />
                <line x1="46" y1="46" x2="40" y2="40" />
              </g>
            )}
          </svg>

          {hud.lockedTargetName && (
            <div className="mt-1 px-2.5 py-0.5 rounded-lg bg-white border border-zinc-200 text-[11px] font-semibold text-zinc-900 whitespace-nowrap font-mono-tabular shadow-sm">
              {hud.lockedTargetName} · {hud.lockedTargetDist} m
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
