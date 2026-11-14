import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Crosshair,
  Footprints,
  Grid3X3,
  Map as MapIcon,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Snowflake,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ARGameEngine } from './ar-engine/ARGameEngine';
import {
  generateNearbyWaypoints,
  haversineMeters,
} from './ar-engine/geoUtils';
import {
  ARCameraStatus,
  AREngineConfig,
  AREntityKind,
  ARGameMode,
  ARGeoWaypoint,
  ARHudSnapshot,
  ARPlayState,
  ARTrackingSource,
  ARWalkState,
  AR_ENTITY_CATALOG,
  GeoPoint,
  PRESET_STREET_SPOTS,
  StreetViewNavLink,
} from './ar-engine/types';
import { ARArchitectureDrawer } from './components/ARArchitectureDrawer';
import {
  ARLeaderboard,
  LeaderboardEntry,
  clearLeaderboardStorage,
  loadLeaderboard,
  loadSavedPlayerName,
  recordLeaderboardRun,
  updateLeaderboardEntryName,
} from './components/ARLeaderboard';
import { ARWalkingRadarMap } from './components/ARWalkingRadarMap';
import { ARWeaponUpgradeModal } from './components/ARWeaponUpgradeModal';
import {
  GoogleStreetViewHandle,
  GoogleStreetViewLayer,
} from './components/GoogleStreetViewLayer';
import { ARVisorOverlay } from './components/ARVisorOverlay';
import { WeaponUpgradeSystem } from './ar-engine/WeaponUpgradeSystem';
import arStudioBackdrop from './assets/images/ar_studio_backdrop_1794596815297.jpg';

const GOOGLE_MAPS_API_KEY =
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
  (import.meta.env as Record<string, string | undefined>).GOOGLE_MAPS_API_KEY ||
  '';

const DEFAULT_SPOT = PRESET_STREET_SPOTS[0];

const INITIAL_HUD: ARHudSnapshot = {
  score: 0,
  highScore: 0,
  wave: 1,
  waveRemaining: 5,
  waveTotal: 5,
  combo: 0,
  shield: 100,
  maxShield: 100,
  weapon: 'pulse',
  weaponEnergy: 100,
  empCooldown: 0,
  empMaxCooldown: 10,
  overdrive: 0,
  overdriveActive: false,
  overchargeRemainingSec: 0,
  entitiesCount: 4,
  anchorsCount: 2,
  lockedTargetName: null,
  lockedTargetDist: null,
  reticleSurfaceValid: true,
  reticlePos: { x: 0, y: -1.25, z: -3.5 },
  headingDeg: DEFAULT_SPOT.heading,
  pitchDeg: -3,
  gyroActive: false,
  lastHitAt: 0,
  lastCritAt: 0,
  lastDamageAt: 0,
  targets: [],
  combatEvents: [],
  achievementNotifications: [],
  unlockedAchievementsCount: 0,
  totalAchievementsCount: 11,
  upgradeCredits: 0,
  weaponUpgrades: new WeaponUpgradeSystem().getSnapshot(),
  weather: 'clear',
  weatherLabel: 'Açık',
  weatherEffectSummary: 'Standart görüş ve kalkan yenilenmesi',
  webglError: null,
};

const INITIAL_CONFIG: AREngineConfig = {
  entityScale: 1.0,
  sensitivity: 1.0,
  showSpatialGrid: true,
  hoverAmplitude: 1.0,
  audioEnabled: true,
  sandboxSpawnKind: 'anchor_beacon',
};

function ARGameExperience({ hasMapsKey }: { hasMapsKey: boolean }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgImgRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ARGameEngine | null>(null);
  const svLayerRef = useRef<GoogleStreetViewHandle | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);
  const lastGpsFixRef = useRef<GeoPoint | null>(null);
  const trackingSourceRef = useRef<ARTrackingSource>('streetview');

  const [hud, setHud] = useState<ARHudSnapshot>(INITIAL_HUD);
  const [config, setConfig] = useState<AREngineConfig>(INITIAL_CONFIG);
  const [trackingSource, setTrackingSource] = useState<ARTrackingSource>(
    hasMapsKey ? 'streetview' : 'simulator',
  );
  const [cameraStatus, setCameraStatus] = useState<ARCameraStatus>(
    hasMapsKey ? 'streetview' : 'simulator',
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [gameMode, setGameMode] = useState<ARGameMode>('defense');
  const [playState, setPlayState] = useState<ARPlayState>('ready');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const [walk, setWalk] = useState<ARWalkState>({
    location: DEFAULT_SPOT.location,
    accuracyM: null,
    walkedMeters: 0,
    gpsActive: false,
    gpsError: null,
    streetLabel: DEFAULT_SPOT.name,
    streetViewReady: false,
    streetViewError: null,
    svLinks: [],
  });

  const [waypoints, setWaypoints] = useState<ARGeoWaypoint[]>(() =>
    generateNearbyWaypoints(DEFAULT_SPOT.location),
  );
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard(),
  );
  const [playerName, setPlayerName] = useState<string>(() =>
    loadSavedPlayerName(),
  );
  const [currentRunEntryId, setCurrentRunEntryId] = useState<string | null>(null);
  const recordedGameOverRef = useRef(false);
  const latestHudRef = useRef(hud);
  const latestWalkRef = useRef(walk);

  latestHudRef.current = hud;
  latestWalkRef.current = walk;
  trackingSourceRef.current = trackingSource;

  // Record score and reached wave to localStorage leaderboard on game over
  useEffect(() => {
    if (gameMode === 'defense' && playState === 'gameover') {
      if (!recordedGameOverRef.current) {
        recordedGameOverRef.current = true;
        const { entries, entryId } = recordLeaderboardRun({
          playerName,
          score: latestHudRef.current.score,
          wave: latestHudRef.current.wave,
          walkedMeters: latestWalkRef.current.walkedMeters,
        });
        setLeaderboardEntries(entries);
        setCurrentRunEntryId(entryId);
      }
    } else if (playState === 'playing' || playState === 'ready') {
      recordedGameOverRef.current = false;
      setCurrentRunEntryId(null);
    }
  }, [gameMode, playState, playerName]);

  useEffect(() => {
    if (!mountRef.current) return;

    const engine = new ARGameEngine(mountRef.current, videoRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPlayStateChange: (state) => setPlayState(state),
      onCameraStatusChange: (status, message) => {
        setCameraStatus(status);
        if (message) {
          setStatusBanner(message);
        } else if (
          status === 'active' ||
          status === 'simulator' ||
          status === 'streetview'
        ) {
          setStatusBanner(null);
        }
      },
      onParallaxUpdate: (yawRad, pitchRad) => {
        if (bgImgRef.current) {
          const offsetX = Math.max(-9, Math.min(9, yawRad * 14));
          const offsetY = Math.max(-6, Math.min(6, -pitchRad * 14));
          bgImgRef.current.style.transform = `scale(1.16) translate3d(${offsetX.toFixed(2)}%, ${offsetY.toFixed(2)}%, 0)`;
        }
      },
      onPovUpdate: (headingDeg, pitchDeg) => {
        if (trackingSourceRef.current === 'streetview') {
          svLayerRef.current?.setPov(headingDeg, pitchDeg);
        }
      },
    });

    if (hasMapsKey) {
      engine.setExternalHeadingPitch(DEFAULT_SPOT.heading, -3);
      engine.setTrackingSource('streetview');
    }

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [hasMapsKey]);

  // Stop GPS watch on unmount
  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  // Keyboard shortcut H to toggle bottom control dock, Enter to start from title screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (
        e.key === 'Enter' &&
        gameMode === 'defense' &&
        playState === 'ready'
      ) {
        e.preventDefault();
        engineRef.current?.startGame();
      } else if (
        e.key === 'Enter' &&
        gameMode === 'defense' &&
        playState === 'wave_clear'
      ) {
        e.preventDefault();
        engineRef.current?.continueToNextWave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameMode, playState]);

  const stopGpsWatch = useCallback(() => {
    if (gpsWatchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    lastGpsFixRef.current = null;
    setWalk((prev) => ({ ...prev, gpsActive: false }));
  }, []);

  const startGpsWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatusBanner('Bu cihazda GPS / konum servisi desteklenmiyor.');
      return;
    }
    if (gpsWatchIdRef.current !== null) return;

    setWalk((prev) => ({ ...prev, gpsActive: true, gpsError: null }));
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLoc: GeoPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const accuracyM = pos.coords.accuracy;

        const prevFix = lastGpsFixRef.current;
        if (!prevFix) {
          lastGpsFixRef.current = nextLoc;
          setWaypoints(generateNearbyWaypoints(nextLoc));
          setWalk((prev) => ({
            ...prev,
            location: nextLoc,
            accuracyM,
            streetLabel: 'Canlı GPS Konumu',
            gpsActive: true,
            gpsError: null,
          }));
          return;
        }

        const deltaMeters = haversineMeters(prevFix, nextLoc);
        // Filter stationary GPS drift (< 3m) and teleport spikes (> 120m)
        if (deltaMeters >= 3 && deltaMeters <= 120) {
          lastGpsFixRef.current = nextLoc;
          engineRef.current?.handleWalkAdvance(deltaMeters);
          setWalk((prev) => ({
            ...prev,
            location: nextLoc,
            accuracyM,
            walkedMeters: prev.walkedMeters + deltaMeters,
            gpsActive: true,
            gpsError: null,
          }));

          // Collect nearby geo waypoints within 18m
          setWaypoints((prevWps) =>
            prevWps.map((wp) => {
              if (!wp.collected && haversineMeters(nextLoc, wp.position) < 18) {
                engineRef.current?.spawnAtReticle('relic_crystal');
                return { ...wp, collected: true };
              }
              return wp;
            }),
          );
        } else if (deltaMeters > 120) {
          // Major location jump (first real fix after city preset)
          lastGpsFixRef.current = nextLoc;
          setWaypoints(generateNearbyWaypoints(nextLoc));
          setWalk((prev) => ({
            ...prev,
            location: nextLoc,
            accuracyM,
            streetLabel: 'Canlı GPS Konumu',
            gpsActive: true,
          }));
        } else {
          setWalk((prev) => ({ ...prev, accuracyM }));
        }
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Konum izni reddedildi. Sokak Haritasından manuel konum seçebilirsiniz.'
            : 'GPS sinyali alınamadı.';
        setStatusBanner(msg);
        stopGpsWatch();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      },
    );
  }, [stopGpsWatch]);

  const handleToggleGps = useCallback(() => {
    if (walk.gpsActive) {
      stopGpsWatch();
    } else {
      startGpsWatch();
    }
  }, [walk.gpsActive, startGpsWatch, stopGpsWatch]);

  const handleSourceChange = useCallback(
    async (next: ARTrackingSource) => {
      if (next === 'streetview' && !hasMapsKey) {
        setStatusBanner(
          'Google Street View için geçerli bir Maps API anahtarı gerekli.',
        );
        return;
      }
      setTrackingSource(next);
      if (engineRef.current) {
        engineRef.current.setVideoElement(videoRef.current);
        await engineRef.current.setTrackingSource(next);
      }
      // When switching to live phone camera for walking play, offer/start GPS & gyro
      if (next === 'camera' && !walk.gpsActive && 'geolocation' in navigator) {
        startGpsWatch();
      }
    },
    [hasMapsKey, startGpsWatch, walk.gpsActive],
  );

  const handleSelectLocation = useCallback(
    (loc: GeoPoint, heading?: number, label?: string) => {
      lastGpsFixRef.current = loc;
      setWaypoints(generateNearbyWaypoints(loc));
      setWalk((prev) => ({
        ...prev,
        location: loc,
        streetLabel: label ?? 'Seçili Sokak',
        streetViewError: null,
      }));
      if (heading !== undefined) {
        engineRef.current?.setExternalHeadingPitch(heading, -3);
      }
      if (trackingSource !== 'streetview' && hasMapsKey) {
        handleSourceChange('streetview');
      }
    },
    [handleSourceChange, hasMapsKey, trackingSource],
  );

  const bestForwardLink = useMemo((): StreetViewNavLink | null => {
    if (walk.svLinks.length === 0) return null;
    let best = walk.svLinks[0];
    let bestDiff = 999;
    for (const link of walk.svLinks) {
      let diff = Math.abs(link.heading - hud.headingDeg);
      if (diff > 180) diff = 360 - diff;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = link;
      }
    }
    return best;
  }, [walk.svLinks, hud.headingDeg]);

  const handleStreetViewStep = useCallback(() => {
    if (!bestForwardLink || !svLayerRef.current) return;
    svLayerRef.current.stepToPano(bestForwardLink.pano, hud.headingDeg);
    engineRef.current?.handleWalkAdvance(10);
    setWalk((prev) => ({
      ...prev,
      walkedMeters: prev.walkedMeters + 10,
    }));
  }, [bestForwardLink, hud.headingDeg]);

  const handleModeChange = useCallback((next: ARGameMode) => {
    setGameMode(next);
    engineRef.current?.setGameMode(next);
  }, []);

  const handleUpdateConfig = useCallback((partial: Partial<AREngineConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateConfig(partial);
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    if (trackingSource === 'streetview') {
      engineRef.current?.setExternalHeadingPitch(DEFAULT_SPOT.heading, -3);
    } else {
      engineRef.current?.resetCameraOrientation();
    }
  }, [trackingSource]);

  const handleRequestGyro = useCallback(() => {
    engineRef.current?.tracking.tryEnableGyroscope();
  }, []);

  const showLiveVideo =
    trackingSource === 'camera' && cameraStatus === 'active';
  const showStreetView = trackingSource === 'streetview' && hasMapsKey;

  const shieldColor =
    hud.shield > 60
      ? 'text-emerald-300'
      : hud.shield > 30
        ? 'text-amber-300'
        : 'text-red-400';

  return (
    <div className="relative w-full h-full overflow-hidden bg-white text-zinc-900">
      {/* Layer 0: Reality Pass-Through (Google Street View / Live Camera / Studio Simulator) */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-zinc-100">
        {hasMapsKey && (
          <GoogleStreetViewLayer
            ref={svLayerRef}
            visible={showStreetView}
            location={walk.location}
            initialHeadingDeg={hud.headingDeg}
            onPanoramaReady={(info) => {
              setWalk((prev) => ({
                ...prev,
                location: info.latLng,
                streetViewReady: true,
                streetLabel: info.description || prev.streetLabel,
                svLinks: info.links,
              }));
            }}
            onStreetViewError={(msg) => {
              setWalk((prev) => ({ ...prev, streetViewError: msg }));
              if (msg) setStatusBanner(msg);
            }}
            onLinksUpdate={(links) => {
              setWalk((prev) => ({ ...prev, svLinks: links }));
            }}
          />
        )}

        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            showLiveVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {!showLiveVideo && !showStreetView && (
          <div
            ref={bgImgRef}
            className="absolute inset-0 w-full h-full will-change-transform"
            style={{ transform: 'scale(1.16) translate3d(0, 0, 0)' }}
          >
            {!backdropFailed ? (
              <img
                src={arStudioBackdrop}
                alt="Simüle Edilmiş AR Stüdyo Ortamı"
                referrerPolicy="no-referrer"
                onError={() => setBackdropFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-zinc-100 via-white to-zinc-200" />
            )}
          </div>
        )}
      </div>

      {/* Layer 1: Three.js Transparent WebGL AR Overlay */}
      <div
        ref={mountRef}
        className="absolute inset-0 z-10 cursor-crosshair touch-none"
      />

      {/* WebGL Error Fallback Notice */}
      {hud.webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-white/90">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white border border-zinc-200 shadow-2xl text-center space-y-3">
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              3D Grafik Motoru Başlatılamadı
            </h2>
            <p className="text-sm text-zinc-600">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Layer 2: Modern Tactical AR Visor Overlay (Projected HP Bars, 360 Chevrons, Reticle, Hitmarkers) */}
      <ARVisorOverlay
        hud={hud}
        isPlayingDefense={gameMode === 'defense' && playState === 'playing'}
      />

      {/* Layer 3: Background-Free Top Telemetry & Floating White Utility Buttons */}
      <div className="absolute top-4 inset-x-4 z-30 pointer-events-none flex items-center justify-end gap-3">
        {/* Top-Center Unboxed Live Combat Numerals */}
        <div className="pointer-events-none hidden md:flex items-center gap-4 mx-auto text-xs font-mono-tabular text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {gameMode === 'defense' ? (
            <>
              <span className="font-bold">
                Skor {hud.score.toLocaleString('tr-TR')}
                {hud.combo > 1 ? ` · x${Math.min(hud.combo, 6)}` : ''}
              </span>
              <span>
                Dalga {hud.wave}
                {playState === 'playing' ? ` (${hud.waveRemaining})` : ''}
              </span>
              <span className={`inline-flex items-center gap-1 font-bold ${shieldColor}`}>
                <Shield className="w-3.5 h-3.5" />%{hud.shield}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  hud.overdriveActive ? 'text-sky-300' : 'text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {hud.overdriveActive ? 'Aşırı Yük' : `%${hud.overdrive}`}
              </span>
              <span className="text-emerald-300 font-semibold">
                {Math.round(walk.walkedMeters)} m
              </span>
              {hud.overchargeRemainingSec > 0 && (
                <span className="text-purple-300 font-bold">
                  2X · {hud.overchargeRemainingSec}s
                </span>
              )}
            </>
          ) : (
            <>
              <span>Nesne {hud.entitiesCount}</span>
              <span className="text-emerald-300 font-semibold">
                {Math.round(walk.walkedMeters)} m
              </span>
              <span>Yön {hud.headingDeg}°</span>
            </>
          )}
        </div>

        {/* Top-Right Standalone White Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => engineRef.current?.cycleWeather()}
            title={hud.weatherEffectSummary}
            aria-label={`Hava Durumu: ${hud.weatherLabel}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap shadow-md"
          >
            {hud.weather === 'fog' ? (
              <CloudFog className="w-3.5 h-3.5 text-slate-600" />
            ) : hud.weather === 'rain' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-600" />
            ) : hud.weather === 'snow' ? (
              <Snowflake className="w-3.5 h-3.5 text-cyan-600" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span className="hidden sm:inline">{hud.weatherLabel}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleUpdateConfig({ audioEnabled: !config.audioEnabled })
            }
            aria-label={config.audioEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
            className="p-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-900 transition-colors shadow-md"
          >
            {config.audioEnabled ? (
              <Volume2 className="w-4 h-4 text-zinc-900" />
            ) : (
              <VolumeX className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            aria-label="Kamerayı Merkeze Al"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap shadow-md"
          >
            <RotateCcw className="w-3.5 h-3.5 text-zinc-700" />
            Merkezle
          </button>

          {gameMode === 'defense' &&
            (playState === 'playing' || playState === 'paused') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={playState === 'playing' ? 'Duraklat' : 'Devam Et'}
                className="p-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-900 transition-colors shadow-md"
              >
                {playState === 'playing' ? (
                  <Pause className="w-4 h-4 text-zinc-900" />
                ) : (
                  <Play className="w-4 h-4 text-emerald-600 fill-current" />
                )}
              </button>
            )}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap shrink-0 shadow-md"
          >
            <Sliders className="w-3.5 h-3.5 text-zinc-700" />
            Altyapı
          </button>
        </div>
      </div>

      {/* Mobile Background-Free Score/Shield Numerals */}
      {gameMode === 'defense' && (
        <div className="md:hidden fixed top-16 right-4 z-30 pointer-events-none flex items-center gap-2 text-xs font-mono-tabular text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          <span className="font-bold">{hud.score}</span>
          <span>·</span>
          <span>D{hud.wave}</span>
          <span>·</span>
          <span className={shieldColor}>%{hud.shield}</span>
        </div>
      )}

      {/* Google Maps Mini Walking Radar (Top-Left Floating White Buttons) */}
      {hasMapsKey && (
        <ARWalkingRadarMap
          location={walk.location}
          headingDeg={hud.headingDeg}
          waypoints={waypoints}
          walkedMeters={walk.walkedMeters}
          gpsActive={walk.gpsActive}
          streetLabel={walk.streetLabel}
          onSelectLocation={handleSelectLocation}
          onToggleGps={handleToggleGps}
        />
      )}

      {/* Non-blocking White Status Banner */}
      {statusBanner && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-md w-[92vw] px-4 py-2.5 rounded-2xl bg-white border border-zinc-200 flex items-center justify-between gap-3 text-xs text-zinc-800 shadow-lg">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white font-medium whitespace-nowrap"
          >
            Tamam
          </button>
        </div>
      )}

      {/* Modern White Title Screen Lockup */}
      {gameMode === 'defense' && playState === 'ready' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-lg w-full p-7 rounded-2xl bg-white border border-zinc-200 shadow-2xl space-y-5 text-zinc-900">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 32 32"
                  fill="none"
                  aria-hidden="true"
                >
                  <polygon
                    points="16,2 28,9 28,23 16,30 4,23 4,9"
                    stroke="#18181B"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx="16"
                    cy="16"
                    r="6"
                    stroke="#0284C7"
                    strokeWidth="1.6"
                  />
                  <circle cx="16" cy="16" r="2" fill="#18181B" />
                </svg>
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-semibold text-sky-600">
                  Google Street View · Telefon Kamerası · GPS Yürüyüş AR
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 text-balance">
                  AetherAR: Sokak Savunması
                </h1>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Raylı Işın, EMP Şok Dalgası ve otomatik savunma taretleriyle
                  gerçek sokaklarda düşman filolarını durdurun.
                </p>
              </div>
            </div>

            {hud.highScore > 0 && (
              <div className="flex items-center gap-3 text-xs text-zinc-500 font-mono-tabular pt-1">
                <span>
                  En Yüksek Skor:{' '}
                  <strong className="text-zinc-900">
                    {hud.highScore.toLocaleString('tr-TR')}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>4 Düşman Sınıfı</span>
                <span aria-hidden="true">·</span>
                <span>Aşırı Yük Modu</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-sm font-bold text-white transition-colors whitespace-nowrap shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                Savunmayı Başlat
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSourceChange('camera');
                  engineRef.current?.startGame();
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-sm font-semibold text-zinc-900 transition-colors whitespace-nowrap shadow-sm"
              >
                <Camera className="w-4 h-4 text-sky-600" />
                Kamera + GPS
              </button>
            </div>

            <div className="text-[11px] text-zinc-500 font-mono-tabular pt-2 border-t border-zinc-100 text-center">
              Nişan: Sürükle veya Çevir · Ateş: Tıkla / Boşluk · EMP: E · Silah: 1 / 2 · Taret: T
            </div>
          </div>
        </div>
      )}

      {/* Between-Waves Weapon Upgrade Modal */}
      {gameMode === 'defense' && playState === 'wave_clear' && (
        <ARWeaponUpgradeModal
          wave={hud.wave}
          upgradeCredits={hud.upgradeCredits}
          weaponUpgrades={hud.weaponUpgrades}
          onUpgrade={(weapon, stat) => {
            engineRef.current?.upgradeWeapon(weapon, stat);
          }}
          onContinue={() => engineRef.current?.continueToNextWave()}
        />
      )}

      {/* White Pause Modal */}
      {gameMode === 'defense' && playState === 'paused' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-sm w-full p-6 rounded-2xl bg-white border border-zinc-200 shadow-2xl space-y-4 text-zinc-900">
            <div>
              <div className="text-xs font-semibold text-zinc-500">
                Oyun Duraklatıldı
              </div>
              <h2 className="font-display text-2xl font-bold text-zinc-900 mt-1">
                Dalga {hud.wave}
              </h2>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-sm font-bold text-white transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Devam Et
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.resetDefenseGame(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Yeniden Başlat
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('sandbox')}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800 transition-colors"
                >
                  Alan Yerleştirme
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* White Game Over Modal */}
      {gameMode === 'defense' && playState === 'gameover' && (
        <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-md w-full max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-white border border-zinc-200 shadow-2xl space-y-4 text-zinc-900">
            <div>
              <div className="text-xs font-semibold text-red-600">
                Kalkan Tükendi
              </div>
              <h2 className="font-display text-2xl font-bold text-zinc-900 mt-1">
                Savunma Sona Erdi
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-zinc-200 font-mono-tabular">
              <div>
                <div className="text-xs text-zinc-500">Skor</div>
                <div className="text-lg font-bold text-zinc-900">
                  {hud.score.toLocaleString('tr-TR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Dalga</div>
                <div className="text-lg font-bold text-zinc-900">{hud.wave}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Yürüyüş</div>
                <div className="text-lg font-bold text-emerald-600">
                  {Math.round(walk.walkedMeters)}m
                </div>
              </div>
            </div>

            <ARLeaderboard
              entries={leaderboardEntries}
              currentEntryId={currentRunEntryId}
              playerName={playerName}
              onRenameCurrentEntry={(nextName) => {
                setPlayerName(nextName.trim() || 'Savunmacı');
                if (currentRunEntryId) {
                  setLeaderboardEntries(
                    updateLeaderboardEntryName(currentRunEntryId, nextName),
                  );
                }
              }}
              onClearLeaderboard={() => {
                setLeaderboardEntries(clearLeaderboardStorage());
                setCurrentRunEntryId(null);
              }}
            />

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => engineRef.current?.resetDefenseGame(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-sm font-bold text-white transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Tekrar Oyna
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('sandbox')}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-sm font-semibold text-zinc-800 transition-colors whitespace-nowrap"
              >
                Serbest Alan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Layer 4: Background-Free Floating White Buttons Only */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[94vw] max-w-[860px] pointer-events-none flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800 transition-colors whitespace-nowrap shadow-md"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-zinc-700" />
              Tuşları Göster
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-700" />
              Tuşları Gizle
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex flex-col items-center gap-2 w-full">
            {/* Combat Action Buttons */}
            {gameMode === 'defense' && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.setWeapon('pulse')}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                    hud.weapon === 'pulse'
                      ? 'bg-zinc-900 border-zinc-900 text-white'
                      : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                  }`}
                >
                  1 Plazma
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setWeapon('railbeam')}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap font-mono-tabular shadow-md ${
                    hud.weapon === 'railbeam'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                  }`}
                >
                  2 Raylı Işın · %{hud.weaponEnergy}
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerEmpWave()}
                  disabled={playState !== 'playing' || hud.empCooldown > 0}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap font-mono-tabular shadow-md ${
                    hud.empCooldown <= 0 && playState === 'playing'
                      ? 'bg-sky-600 hover:bg-sky-500 border-sky-600 text-white'
                      : 'bg-white/90 border-zinc-200 text-zinc-400'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  {hud.empCooldown > 0
                    ? `EMP ${hud.empCooldown.toFixed(1)}s`
                    : 'E EMP Şok'}
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.deployDefenseTurret()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 transition-colors whitespace-nowrap shadow-md"
                >
                  <Plus className="w-3.5 h-3.5 text-sky-600" />
                  Taret
                </button>

                {showStreetView && bestForwardLink && (
                  <button
                    type="button"
                    onClick={handleStreetViewStep}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-600 text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-md"
                  >
                    <Footprints className="w-3.5 h-3.5" />
                    İleri Yürü
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerPrimaryAction()}
                  disabled={playState !== 'playing'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-50 disabled:opacity-45 border border-zinc-200 text-xs font-bold text-zinc-900 transition-colors whitespace-nowrap shadow-md"
                >
                  <Crosshair className="w-3.5 h-3.5 text-zinc-900" />
                  Ateş Et
                </button>
              </div>
            )}

            {/* Reality Source & Mode Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSourceChange('streetview')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                  trackingSource === 'streetview'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Street View
              </button>
              <button
                type="button"
                onClick={() => handleSourceChange('camera')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                  trackingSource === 'camera'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Kamera
              </button>
              <button
                type="button"
                onClick={() => handleSourceChange('simulator')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                  trackingSource === 'simulator'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Simülatör
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('defense')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                  gameMode === 'defense'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                }`}
              >
                Dalga Savunması
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('sandbox')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                  gameMode === 'sandbox'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                }`}
              >
                Alan Yerleştirme
              </button>

              {gameMode === 'sandbox' && (
                <>
                  <select
                    aria-label="Yerleştirilecek AR Nesnesi"
                    value={config.sandboxSpawnKind}
                    onChange={(e) =>
                      handleUpdateConfig({
                        sandboxSpawnKind: e.target.value as AREntityKind,
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-900 outline-none focus:border-zinc-900 shadow-md"
                  >
                    {(Object.keys(AR_ENTITY_CATALOG) as AREntityKind[]).map(
                      (kind) => (
                        <option key={kind} value={kind}>
                          {AR_ENTITY_CATALOG[kind].label}
                        </option>
                      ),
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.spawnAtReticle()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-md"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Yerleştir
                  </button>

                  {showStreetView && bestForwardLink && (
                    <button
                      type="button"
                      onClick={handleStreetViewStep}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-md"
                    >
                      <Footprints className="w-3.5 h-3.5" />
                      İleri Yürü
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateConfig({
                        showSpatialGrid: !config.showSpatialGrid,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shadow-md ${
                      config.showSpatialGrid
                        ? 'bg-zinc-900 border-zinc-900 text-white'
                        : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
                    }`}
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                    Izgara
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.clearScene()}
                    aria-label="Sahneyi Temizle"
                    className="p-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-800 transition-colors shadow-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Infrastructure & Calibration Drawer */}
      <ARArchitectureDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        hud={hud}
        walk={walk}
        config={config}
        cameraStatus={cameraStatus}
        onUpdateConfig={handleUpdateConfig}
        onResetCamera={handleResetCamera}
        onRequestGyro={handleRequestGyro}
        onToggleGps={handleToggleGps}
        onSpawnTestEntity={(kind) => engineRef.current?.spawnAtReticle(kind)}
      />
    </div>
  );
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const hasMapsKey = Boolean(GOOGLE_MAPS_API_KEY);

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden bg-white">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="relative flex-1 min-h-0">
        {hasMapsKey ? (
          <APIProvider
            apiKey={GOOGLE_MAPS_API_KEY}
            language="tr"
            region="TR"
          >
            <ARGameExperience hasMapsKey={true} />
          </APIProvider>
        ) : (
          <ARGameExperience hasMapsKey={false} />
        )}
      </div>
    </div>
  );
}
