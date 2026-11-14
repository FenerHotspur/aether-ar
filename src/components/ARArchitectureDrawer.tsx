import React from 'react';
import {
  Compass,
  Footprints,
  Layers,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARCameraStatus,
  AREngineConfig,
  AREntityKind,
  ARHudSnapshot,
  ARWalkState,
  AR_ENTITY_CATALOG,
} from '../ar-engine/types';

interface ARArchitectureDrawerProps {
  open: boolean;
  onClose: () => void;
  hud: ARHudSnapshot;
  walk: ARWalkState;
  config: AREngineConfig;
  cameraStatus: ARCameraStatus;
  onUpdateConfig: (partial: Partial<AREngineConfig>) => void;
  onResetCamera: () => void;
  onRequestGyro: () => void;
  onToggleGps: () => void;
  onSpawnTestEntity: (kind: AREntityKind) => void;
}

const MODULES = [
  {
    name: 'GoogleStreetViewLayer',
    role: 'Google Maps StreetViewPanorama & StreetViewService ile 360° sokak katmanı',
  },
  {
    name: 'ARWalkingRadarMap',
    role: '@vis.gl/react-google-maps haritası, AdvancedMarker ve GPS yürüyüş radarı',
  },
  {
    name: 'ARTrackingSystem',
    role: 'Telefon arka kamerası, cihaz jiroskopu ve 360° bakış senkronizasyonu',
  },
  {
    name: 'AREntityFactory & CombatEffectManager',
    role: 'PBR 3D varlıklar, spawn-in partikülleri, ekran sarsıntısı ve parlama efektleri',
  },
  {
    name: 'ARGameEngine, DifficultyScaler & AdaptiveMusicEngine',
    role: 'Işın tarama, dalga bazlı zorluk ölçekleme ve dinamik gerilim müziği',
  },
];

export const ARArchitectureDrawer: React.FC<ARArchitectureDrawerProps> = ({
  open,
  onClose,
  hud,
  walk,
  config,
  cameraStatus,
  onUpdateConfig,
  onResetCamera,
  onRequestGyro,
  onToggleGps,
  onSpawnTestEntity,
}) => {
  if (!open) return null;

  const cameraLabel =
    cameraStatus === 'active'
      ? 'Telefon Kamerası Aktif'
      : cameraStatus === 'streetview'
        ? 'Google Street View Aktif'
        : cameraStatus === 'requesting'
          ? 'Kamera Bağlanıyor'
          : cameraStatus === 'denied'
            ? 'Kamera İzni Reddedildi'
            : cameraStatus === 'unavailable'
              ? 'Kamera Bulunamadı'
              : 'Simülatör Odası';

  return (
    <aside
      aria-label="AR Altyapı Mimarisi ve Motor Ayarları"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-md bg-white border-l border-zinc-200 text-zinc-900 flex flex-col shadow-2xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-zinc-900">
            AR Altyapı ve Yürüyüş Takibi
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {cameraLabel} · {hud.entitiesCount} Aktif Nesne
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Paneli Kapat"
          className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* Live Spatial & GPS Telemetry */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <Compass className="w-4 h-4 text-zinc-900" />
            <span>Konum ve Yürüyüş Verileri</span>
          </div>
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <div>
              <div className="text-xs text-zinc-500">Koordinat</div>
              <div className="font-mono-tabular text-xs font-medium text-zinc-900 mt-0.5">
                {walk.location.lat.toFixed(5)}, {walk.location.lng.toFixed(5)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Yürüyüş Mesafesi</div>
              <div className="font-mono-tabular text-sm font-semibold text-emerald-600 mt-0.5">
                {Math.round(walk.walkedMeters)} m
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Pusula / Eğim</div>
              <div className="font-mono-tabular text-sm font-medium text-zinc-900 mt-0.5">
                {hud.headingDeg}° / {hud.pitchDeg}°
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">GPS Durumu</div>
              <div className="text-xs font-medium text-zinc-900 mt-0.5">
                {walk.gpsActive
                  ? `Aktif (±${walk.accuracyM ? Math.round(walk.accuracyM) : '?'}m)`
                  : 'Kapalı'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={onToggleGps}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                walk.gpsActive
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              {walk.gpsActive ? 'GPS Açık' : 'GPS Aç'}
            </button>
            <button
              type="button"
              onClick={onRequestGyro}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              Jiroskop
            </button>
            <button
              type="button"
              onClick={onResetCamera}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Merkezle
            </button>
          </div>
        </section>

        <div className="h-px bg-zinc-200" />

        {/* Engine Calibration Controls */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <Sliders className="w-4 h-4 text-zinc-900" />
            <span>Motor Parametreleri</span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-700 font-medium">Nesne Ölçeği</span>
                <span className="font-mono-tabular text-zinc-900 font-semibold">
                  {config.entityScale.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={config.entityScale}
                onChange={(e) =>
                  onUpdateConfig({ entityScale: parseFloat(e.target.value) })
                }
                className="w-full ar-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-700 font-medium">Bakış Hassasiyeti</span>
                <span className="font-mono-tabular text-zinc-900 font-semibold">
                  {config.sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={config.sensitivity}
                onChange={(e) =>
                  onUpdateConfig({ sensitivity: parseFloat(e.target.value) })
                }
                className="w-full ar-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-700 font-medium">Süzülme Genliği</span>
                <span className="font-mono-tabular text-zinc-900 font-semibold">
                  {config.hoverAmplitude.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={config.hoverAmplitude}
                onChange={(e) =>
                  onUpdateConfig({ hoverAmplitude: parseFloat(e.target.value) })
                }
                className="w-full ar-slider"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-700 font-medium">
                Zemin Kalibrasyon Izgarası
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ showSpatialGrid: !config.showSpatialGrid })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  config.showSpatialGrid
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                {config.showSpatialGrid ? 'Görünür' : 'Gizli'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-700 font-medium">
                Prosedürel Ses Motoru
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ audioEnabled: !config.audioEnabled })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  config.audioEnabled
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                {config.audioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {config.audioEnabled ? 'Açık' : 'Kapalı'}
              </button>
            </div>
          </div>
        </section>

        <div className="h-px bg-zinc-200" />

        {/* Quick Entity Test Spawner */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <Layers className="w-4 h-4 text-zinc-900" />
            <span>Hızlı Test Nesnesi Ekle</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(AR_ENTITY_CATALOG) as AREntityKind[]).map((kind) => {
              const item = AR_ENTITY_CATALOG[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onSpawnTestEntity(kind)}
                  className="text-left p-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 transition-colors shadow-xs"
                >
                  <div className="text-xs font-semibold text-zinc-900 truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">
                    {item.isEnemy
                      ? `Hız ${item.moveSpeed.toFixed(1)} · Hasar ${item.attackDamage} · ${item.defaultHp} HP`
                      : 'Zemin Çapası'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="h-px bg-zinc-200" />

        {/* Modular Architecture Reference */}
        <section className="space-y-2.5">
          <div className="text-xs font-semibold text-zinc-500">
            Modüler Altyapı Katmanları
          </div>
          <div className="space-y-2">
            {MODULES.map((mod) => (
              <div
                key={mod.name}
                className="p-3 rounded-xl bg-zinc-50 border border-zinc-200"
              >
                <div className="font-mono-tabular text-xs font-semibold text-zinc-900">
                  {mod.name}
                </div>
                <div className="text-xs text-zinc-600 mt-1 leading-relaxed">
                  {mod.role}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
};
