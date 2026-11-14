import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AchievementTracker } from './AchievementTracker';
import { AdaptiveMusicEngine, AdaptiveMusicMetrics } from './AdaptiveMusicEngine';
import { ARAudioSynth } from './ARAudioSynth';
import { AREntityFactory, AREntityInstance } from './AREntityFactory';
import { ARTrackingSystem } from './ARTrackingSystem';
import { ARWeatherSystem } from './ARWeatherSystem';
import { CombatEffectManager } from './CombatEffectManager';
import { DifficultyScaler } from './DifficultyScaler';
import { WeaponUpgradeSystem } from './WeaponUpgradeSystem';
import {
  ARAchievementNotification,
  ARCameraStatus,
  ARCombatEvent,
  AREngineConfig,
  AREntityKind,
  ARGameMode,
  ARHudSnapshot,
  ARPlayState,
  ARPowerUpKind,
  ARProjectedTarget,
  ARTrackingSource,
  ARWeaponKind,
  ARWeaponUpgradeStat,
  ARWeatherKind,
  AR_ENTITY_CATALOG,
} from './types';

// Pre-allocated math helpers outside the render loop (zero GC pressure)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _ndc = new THREE.Vector2(0, 0);
const _raycaster = new THREE.Raycaster();
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.25);
const _centerNdc = new THREE.Vector2(0, 0);

interface Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
  fromTurret: boolean;
  damage: number;
}

interface EnemyBolt {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  damage: number;
  active: boolean;
}

interface PowerUpSlot {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  kind: ARPowerUpKind;
  baseY: number;
  life: number;
  maxLife: number;
  active: boolean;
}

export interface AREngineListeners {
  onHudUpdate: (snapshot: ARHudSnapshot) => void;
  onPlayStateChange: (state: ARPlayState) => void;
  onCameraStatusChange: (status: ARCameraStatus, message?: string) => void;
  onParallaxUpdate: (yawRad: number, pitchRad: number) => void;
  onPovUpdate?: (headingDeg: number, pitchDeg: number) => void;
}

export class ARGameEngine {
  private container: HTMLElement;
  private listeners: AREngineListeners;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private factory!: AREntityFactory;
  private effects!: CombatEffectManager;
  private weather!: ARWeatherSystem;
  private difficultyScaler = new DifficultyScaler();
  private achievementTracker = new AchievementTracker();
  private weaponUpgrades = new WeaponUpgradeSystem();
  private adaptiveMusic!: AdaptiveMusicEngine;
  public audio: ARAudioSynth;
  public tracking: ARTrackingSystem;
  private musicMetrics: AdaptiveMusicMetrics = {
    isPlaying: false,
    nearestEnemyDist: 15,
    activeEnemyCount: 0,
    wave: 1,
    waveTotal: 5,
    overdriveActive: false,
  };

  private spatialGrid!: THREE.Mesh;
  private reticle!: THREE.Group;
  private reticleValid = false;
  private reticlePos = new THREE.Vector3(0, -1.25, -3.5);

  private entities: AREntityInstance[] = [];
  private hitProxies: THREE.Object3D[] = [];
  private projectiles: Projectile[] = [];
  private enemyBolts: EnemyBolt[] = [];
  private powerUps: PowerUpSlot[] = [];

  private projectileGeo!: THREE.CapsuleGeometry;
  private projectilePlayerMat!: THREE.MeshBasicMaterial;
  private projectileOverdriveMat!: THREE.MeshBasicMaterial;
  private projectileTurretMat!: THREE.MeshBasicMaterial;
  private enemyBoltGeo!: THREE.IcosahedronGeometry;
  private enemyBoltMat!: THREE.MeshStandardMaterial;

  private mode: ARGameMode = 'defense';
  private playState: ARPlayState = 'ready';
  private config: AREngineConfig = {
    entityScale: 1.0,
    sensitivity: 1.0,
    showSpatialGrid: true,
    hoverAmplitude: 1.0,
    audioEnabled: true,
    sandboxSpawnKind: 'anchor_beacon',
  };

  private score = 0;
  private upgradeCredits = 0;
  private highScore = 0;
  private wave = 1;
  private waveTotal = 5;
  private combo = 0;
  private comboTimer = 0;
  private shield = 100;
  private maxShield = 100;
  private waveRemainingToSpawn = 0;
  private waveSpawnTimer = 0;
  private waveBreakTimer = 0;
  private fireCooldown = 0;

  // Modern tactical combat state
  private weapon: ARWeaponKind = 'pulse';
  private weaponEnergy = 100;
  private empCooldown = 0;
  private readonly empMaxCooldown = 10;
  private overdrive = 0;
  private overdriveTimer = 0;
  private overchargeTimer = 0;
  private hitstopTimer = 0;
  private lastHitAt = 0;
  private lastCritAt = 0;
  private lastDamageAt = 0;
  private combatEvents: Array<ARCombatEvent & { expiresAt: number }> = [];
  private eventCounter = 0;

  private lockedTargetId: string | null = null;
  private lockedTargetName: string | null = null;
  private lockedTargetDist: number | null = null;
  private gyroActive = false;
  private webglError: string | null = null;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudEmitAccumulator = 0;
  private entityCounter = 0;

  constructor(
    container: HTMLElement,
    videoElement: HTMLVideoElement | null,
    listeners: AREngineListeners,
  ) {
    this.container = container;
    this.listeners = listeners;
    this.audio = new ARAudioSynth();

    try {
      const saved = localStorage.getItem('aether_ar_highscore');
      if (saved) this.highScore = parseInt(saved, 10) || 0;
    } catch {
      // Ignore storage errors
    }

    this.tracking = new ARTrackingSystem({
      onCameraStatusChange: (status, msg) =>
        this.listeners.onCameraStatusChange(status, msg),
      onGyroStateChange: (active) => {
        this.gyroActive = active;
        this.emitHud();
      },
    });

    this.adaptiveMusic = new AdaptiveMusicEngine(
      () => this.audio.getContext(),
      () => this.audio.enabled,
    );

    this.initScene(videoElement);
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene(videoElement: HTMLVideoElement | null): void {
    this.isSoftwareGl = this.detectSoftwareWebGL();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL bağlamı başlatılamadı.';
      this.emitHud();
      return;
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLost,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    );

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 100);
    this.camera.position.set(0, 0.35, 0);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xbcd0e8, 0x18181b, 0.72);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(3.8, 7.5, 3.2);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.55);
    rimLight.position.set(-5, 3.5, -6);
    this.scene.add(rimLight);

    const frontFillLight = new THREE.DirectionalLight(0xdbeafe, 0.36);
    frontFillLight.position.set(-1.5, 1.2, 5.5);
    this.scene.add(frontFillLight);

    this.scene.fog = new THREE.FogExp2(0x0b0f17, 0.012);

    this.factory = new AREntityFactory(this.renderer, this.isSoftwareGl);
    this.effects = new CombatEffectManager(this.scene);
    this.weather = new ARWeatherSystem(this.scene);
    this.spatialGrid = this.factory.createSpatialGridPlane(-1.25);
    this.scene.add(this.spatialGrid);

    this.reticle = this.factory.createSpatialReticle();
    this.reticle.position.copy(this.reticlePos);
    this.scene.add(this.reticle);

    this.initPools();
    this.seedInitialShowcase();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tracking.attach(this.renderer.domElement, videoElement);
    this.renderer.domElement.addEventListener('click', this.onCanvasClick);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);

    this.emitHud();
    this.clock.start();
    this.tick();
  }

  private initPools(): void {
    this.projectileGeo = new THREE.CapsuleGeometry(0.036, 0.28, 4, 8);
    this.projectileGeo.rotateX(Math.PI / 2);

    this.projectilePlayerMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
    });
    this.projectileOverdriveMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    });
    this.projectileTurretMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
    });

    for (let i = 0; i < 32; i++) {
      const fromTurret = i >= 22;
      const mesh = new THREE.Mesh(
        this.projectileGeo,
        fromTurret ? this.projectileTurretMat : this.projectilePlayerMat,
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5,
        active: false,
        fromTurret,
        damage: 1,
      });
    }

    // Enemy incoming plasma orbs (interceptable!)
    this.enemyBoltGeo = new THREE.IcosahedronGeometry(0.14, 1);
    this.enemyBoltMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff4500,
      emissiveIntensity: 1.8,
      metalness: 0.1,
      roughness: 0.2,
    });

    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(this.enemyBoltGeo, this.enemyBoltMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.enemyBolts.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 4.5,
        damage: 10,
        active: false,
      });
    }

    // Pooled 3D tactical power-up drops
    for (let i = 0; i < 6; i++) {
      const rig = this.factory.createPowerUpRig();
      this.scene.add(rig.group);
      this.powerUps.push({
        ...rig,
        kind: 'shield',
        baseY: 0,
        life: 0,
        maxLife: 14,
        active: false,
      });
    }
  }

  private seedInitialShowcase(): void {
    this.clearEntities();
    // Exact 4-creature AR showcase matching the reference roster
    this.spawnEntityAt('drone_scout', new THREE.Vector3(-1.45, -0.88, -3.7));
    this.spawnEntityAt('harvester_saucer', new THREE.Vector3(-0.32, 0.62, -4.75));
    this.spawnEntityAt('alien_xenomorph', new THREE.Vector3(0.45, -0.56, -4.15));
    this.spawnEntityAt('drone_titan', new THREE.Vector3(1.65, -0.4, -4.35));
  }

  public setVideoElement(video: HTMLVideoElement | null): void {
    this.tracking.setVideoElement(video);
  }

  public async setTrackingSource(source: ARTrackingSource): Promise<void> {
    await this.tracking.setSource(source);
  }

  public setExternalHeadingPitch(headingDeg: number, pitchDeg: number): void {
    this.tracking.setHeadingPitchDeg(headingDeg, pitchDeg);
  }

  public setWeapon(weapon: ARWeaponKind): void {
    this.weapon = weapon;
    this.audio.playAnchorPlace();
    this.emitHud();
  }

  public cycleWeapon(): void {
    this.setWeapon(this.weapon === 'pulse' ? 'railbeam' : 'pulse');
  }

  public triggerEmpWave(): void {
    this.audio.unlock();
    if (this.mode !== 'defense' || this.playState !== 'playing') return;
    if (this.empCooldown > 0) return;

    this.empCooldown = this.empMaxCooldown;
    this.effects.addScreenShake(0.75);
    this.hitstopTimer = 0.045;
    this.audio.playEmpBlast();
    this.effects.triggerFlash(this.camera.position, 0x38bdf8, 4.8, 2.0, 0.24);

    const ringOrigin = this.camera.position.clone();
    ringOrigin.y -= 0.45;
    this.effects.spawnShockwave(ringOrigin, 0x38bdf8, 12.5, 0.62, true);
    this.pushCombatEvent('EMP ŞOK DALGASI!', 'emp', 50, 38);

    // Clear all incoming enemy bolts
    let clearedBolts = 0;
    for (const bolt of this.enemyBolts) {
      if (!bolt.active) continue;
      bolt.active = false;
      bolt.mesh.visible = false;
      this.effects.spawnExplosionBurst(bolt.mesh.position, 4, 0x38bdf8);
      clearedBolts++;
    }
    if (clearedBolts > 0) {
      this.addScore(clearedBolts * 40);
    }

    // Damage, knockback, and stun nearby enemies
    let empAffected = 0;
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      if (!AR_ENTITY_CATALOG[ent.kind].isEnemy) continue;

      const dist = ent.group.position.distanceTo(this.camera.position);
      if (dist <= 15) {
        empAffected += 1;
        ent.stunTimer = 2.4;
        ent.telegraphTimer = 0;
        if (ent.telegraphRing) ent.telegraphRing.visible = false;

        _vec3.copy(ent.group.position).sub(this.camera.position).normalize();
        ent.group.position.addScaledVector(_vec3, 2.5);

        this.damageEntityAtIndex(i, 2, true);
      }
    }

    this.handleUnlockedAchievements(
      this.achievementTracker.recordEmpWave(empAffected),
    );
    this.emitHud();
  }

  public handleWalkAdvance(stepMeters: number): void {
    if (stepMeters <= 0) return;

    _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _vec3.y = 0;
    if (_vec3.lengthSq() > 0.001) {
      _vec3.normalize();
      for (let i = this.entities.length - 1; i >= 0; i--) {
        const ent = this.entities[i];
        if (ent.grounded) {
          ent.group.position.addScaledVector(_vec3, -Math.min(stepMeters, 6));
          ent.basePosition.copy(ent.group.position);
          if (ent.group.position.distanceTo(this.camera.position) > 22) {
            this.removeEntity(i);
          }
        }
      }
    }

    if (this.mode === 'defense' && this.playState === 'playing') {
      const wMods = this.weather.getModifiers();
      const shieldGain = Math.max(1, Math.round(6 * wMods.shieldRegenMultiplier));
      this.addScore(35);
      this.shield = Math.min(this.maxShield, this.shield + shieldGain);
      this.weaponEnergy = Math.min(100, this.weaponEnergy + 22);
      this.empCooldown = Math.max(0, this.empCooldown - 2.2);
      this.addOverdrive(12);
      this.pushCombatEvent(`YÜRÜYÜŞ +35 · KALKAN +${shieldGain}%`, 'walk', 50, 62);

      if (Math.random() < 0.7) {
        _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        _vec3.y = 0;
        _vec3.normalize();
        const lateral = (Math.random() - 0.5) * 3.2;
        _vec3B.set(-_vec3.z, 0, _vec3.x);
        const pos = new THREE.Vector3()
          .copy(this.camera.position)
          .addScaledVector(_vec3, 5.2)
          .addScaledVector(_vec3B, lateral);
        pos.y = -1.25;
        this.spawnEntityAt('relic_crystal', pos);
      }

      if (Math.random() < 0.4) {
        _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        _vec3.y = 0;
        _vec3.normalize();
        const dropPos = new THREE.Vector3()
          .copy(this.camera.position)
          .addScaledVector(_vec3, 4.4);
        dropPos.y = -0.15;
        this.spawnPowerUp(dropPos);
      }
    } else if (this.mode === 'sandbox') {
      _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      _vec3.y = 0;
      _vec3.normalize();
      const pos = new THREE.Vector3()
        .copy(this.camera.position)
        .addScaledVector(_vec3, 4.8);
      pos.y = -1.25;
      this.spawnEntityAt('relic_crystal', pos);
    }

    this.handleUnlockedAchievements(
      this.achievementTracker.recordWalkDistance(stepMeters),
    );
    this.audio.playAnchorPlace();
    this.emitHud();
  }

  public setGameMode(nextMode: ARGameMode): void {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    this.clearEntities();
    this.clearEnemyBolts();
    this.clearPowerUps();

    if (nextMode === 'sandbox') {
      this.playState = 'playing';
      this.listeners.onPlayStateChange('playing');
      this.spawnEntityAt('anchor_beacon', new THREE.Vector3(-1.2, -1.25, -3.8));
      this.spawnEntityAt('turret_sentry', new THREE.Vector3(1.2, -1.25, -3.6));
    } else {
      this.resetDefenseGame(false);
    }
    this.emitHud();
  }

  public updateConfig(partial: Partial<AREngineConfig>): void {
    const prevScale = this.config.entityScale;
    this.config = { ...this.config, ...partial };
    this.audio.enabled = this.config.audioEnabled;
    this.tracking.setSensitivity(this.config.sensitivity);
    this.spatialGrid.visible = this.config.showSpatialGrid;

    if (Math.abs(prevScale - this.config.entityScale) > 0.001) {
      for (const ent of this.entities) {
        ent.group.scale.setScalar(this.config.entityScale);
      }
    }
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    if (this.mode === 'sandbox') {
      this.playState = 'playing';
      this.listeners.onPlayStateChange('playing');
      return;
    }

    if (this.playState === 'ready' || this.playState === 'gameover') {
      this.resetDefenseGame(true);
    } else if (this.playState === 'paused') {
      this.playState = 'playing';
      this.listeners.onPlayStateChange('playing');
    }
  }

  public togglePause(): void {
    if (this.playState === 'playing') {
      this.playState = 'paused';
      this.listeners.onPlayStateChange('paused');
    } else if (this.playState === 'paused') {
      this.playState = 'playing';
      this.listeners.onPlayStateChange('playing');
    } else {
      this.startGame();
    }
  }

  public resetDefenseGame(autoStart = false): void {
    this.clearEntities();
    this.clearEnemyBolts();
    this.clearPowerUps();
    this.score = 0;
    this.upgradeCredits = 0;
    this.weaponUpgrades.reset();
    this.wave = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.shield = this.maxShield;
    this.weaponEnergy = 100;
    this.empCooldown = 0;
    this.overdrive = 0;
    this.overdriveTimer = 0;
    this.overchargeTimer = 0;
    this.waveBreakTimer = 0;
    this.combatEvents = [];

    if (autoStart) {
      this.playState = 'playing';
      this.listeners.onPlayStateChange('playing');
      this.beginWave(1);
    } else {
      this.playState = 'ready';
      this.listeners.onPlayStateChange('ready');
      this.seedInitialShowcase();
    }
    this.emitHud();
  }

  public clearScene(): void {
    this.clearEntities();
    this.clearEnemyBolts();
    this.clearPowerUps();
    this.emitHud();
  }

  public resetCameraOrientation(): void {
    this.tracking.resetOrientation();
    this.audio.playAnchorPlace();
  }

  public spawnAtReticle(kind?: AREntityKind): void {
    this.audio.unlock();
    const targetKind = kind ?? this.config.sandboxSpawnKind;
    const pos = this.reticlePos.clone();
    if (!AR_ENTITY_CATALOG[targetKind].grounded) {
      pos.y = Math.max(-0.4, pos.y + 1.35);
    }
    this.spawnEntityAt(targetKind, pos);
    this.audio.playAnchorPlace();
    this.emitHud();
  }

  public deployDefenseTurret(): void {
    this.audio.unlock();
    if (this.mode !== 'defense') return;
    const pos = this.reticlePos.clone();
    this.spawnEntityAt('turret_sentry', pos);
    this.effects.spawnShockwave(pos, 0x06b6d4, 1.4, 0.35, true);
    this.audio.playAnchorPlace();
    this.handleUnlockedAchievements(
      this.achievementTracker.recordTurretDeployed(),
    );
    this.emitHud();
  }

  public upgradeWeapon(weapon: ARWeaponKind, stat: ARWeaponUpgradeStat): boolean {
    this.audio.unlock();
    const res = this.weaponUpgrades.upgrade(weapon, stat, this.upgradeCredits);
    if (!res.success) return false;
    this.upgradeCredits -= res.cost;
    this.audio.playWeaponUpgrade();
    this.emitHud();
    return true;
  }

  public setWeather(kind: ARWeatherKind): void {
    this.audio.unlock();
    this.weather.setWeather(kind, true);
    const mods = this.weather.getModifiers();
    this.audio.playAnchorPlace();
    this.pushCombatEvent(`HAVA: ${mods.label.toUpperCase()}`, 'wave', 50, 38);
    this.emitHud();
  }

  public cycleWeather(): ARWeatherKind {
    this.audio.unlock();
    const next = this.weather.cycleWeather();
    const mods = this.weather.getModifiers();
    this.audio.playAnchorPlace();
    this.pushCombatEvent(`HAVA: ${mods.label.toUpperCase()}`, 'wave', 50, 38);
    this.emitHud();
    return next;
  }

  public continueToNextWave(): void {
    this.audio.unlock();
    if (this.mode !== 'defense' || this.playState !== 'wave_clear') return;
    const wMods = this.weather.getModifiers();
    const waveHeal = Math.max(5, Math.round(15 * wMods.shieldRegenMultiplier));
    this.shield = Math.min(this.maxShield, this.shield + waveHeal);
    this.weaponEnergy = Math.min(100, this.weaponEnergy + 35);
    this.playState = 'playing';
    this.listeners.onPlayStateChange('playing');
    this.beginWave(this.wave + 1);
  }

  private beginWave(waveNum: number): void {
    const profile = this.difficultyScaler.getWaveProfile(waveNum);
    this.wave = profile.wave;
    this.waveTotal = profile.enemyCount;
    this.waveRemainingToSpawn = this.waveTotal;
    this.waveSpawnTimer = 0.25;
    this.weather.applyWaveWeather(profile.wave);
    this.audio.playWaveStart();
    const callout =
      profile.wave > 1
        ? `DALGA ${profile.wave} · HIZ x${profile.speedMultiplier.toFixed(2)}`
        : `DALGA ${profile.wave} BAŞLADI`;
    this.pushCombatEvent(callout, 'wave', 50, 32);
    this.handleUnlockedAchievements(
      this.achievementTracker.recordWaveReached(profile.wave),
    );
    this.emitHud();
  }

  private pickRandomWaveEnemyKind(): AREntityKind {
    return this.difficultyScaler.pickWaveEnemyKind(this.wave);
  }

  private spawnWaveEnemy(): void {
    _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _vec3.y = 0;
    if (_vec3.lengthSq() < 0.001) _vec3.set(0, 0, -1);
    _vec3.normalize();

    const kind = this.pickRandomWaveEnemyKind();
    const spreadAngle = (Math.random() - 0.5) * Math.PI * 1.15;
    const dist = 6.5 + Math.random() * 3.0;
    const height =
      kind === 'harvester_saucer'
        ? 0.45 + Math.random() * 0.65
        : kind === 'drone_scout'
          ? -0.82 + Math.random() * 0.25
          : -0.58 + Math.random() * 0.25;

    const cosA = Math.cos(spreadAngle);
    const sinA = Math.sin(spreadAngle);
    const dirX = _vec3.x * cosA - _vec3.z * sinA;
    const dirZ = _vec3.x * sinA + _vec3.z * cosA;

    const pos = new THREE.Vector3(
      this.camera.position.x + dirX * dist,
      height,
      this.camera.position.z + dirZ * dist,
    );

    this.spawnEntityAt(kind, pos);
  }

  public spawnEntityAt(kind: AREntityKind, pos: THREE.Vector3): AREntityInstance {
    this.entityCounter += 1;
    const id = `${kind}_${this.entityCounter}`;
    const ent = this.factory.createEntity(
      kind,
      id,
      pos,
      this.config.entityScale,
      this.clock.elapsedTime,
    );

    if (AR_ENTITY_CATALOG[kind].isEnemy) {
      ent.group.lookAt(this.camera.position);
      ent.attackCooldown = this.difficultyScaler.getInitialAttackCooldown(this.wave);
      const spawnColor =
        kind === 'alien_xenomorph'
          ? 0x84cc16
          : kind === 'harvester_saucer'
            ? 0x22d3ee
            : kind === 'drone_striker'
              ? 0xa855f7
              : kind === 'drone_heavy'
                ? 0xef4444
                : kind === 'drone_titan'
                  ? 0xf97316
                  : 0x38bdf8;
      this.effects?.spawnEnemySpawnIn(pos, spawnColor, this.camera);
    }

    this.scene.add(ent.group);
    this.entities.push(ent);
    this.hitProxies.push(ent.hitProxy);
    return ent;
  }

  private removeEntity(index: number): void {
    const ent = this.entities[index];
    this.scene.remove(ent.group);
    const proxyIdx = this.hitProxies.indexOf(ent.hitProxy);
    if (proxyIdx !== -1) this.hitProxies.splice(proxyIdx, 1);
    this.entities.splice(index, 1);
  }

  private clearEntities(): void {
    for (const ent of this.entities) {
      this.scene.remove(ent.group);
    }
    this.entities = [];
    this.hitProxies = [];
  }

  private clearEnemyBolts(): void {
    for (const bolt of this.enemyBolts) {
      bolt.active = false;
      bolt.mesh.visible = false;
    }
  }

  private clearPowerUps(): void {
    for (const pu of this.powerUps) {
      pu.active = false;
      pu.group.visible = false;
    }
  }

  private spawnPowerUp(pos: THREE.Vector3, preferredKind?: ARPowerUpKind): void {
    const slot = this.powerUps.find((p) => !p.active);
    if (!slot) return;

    const roll = Math.random();
    const kind: ARPowerUpKind =
      preferredKind ??
      (this.shield < 65 && roll < 0.55
        ? 'shield'
        : roll < 0.36
          ? 'shield'
          : roll < 0.72
            ? 'energy'
            : 'overcharge');

    const colorHex =
      kind === 'shield' ? 0x10b981 : kind === 'energy' ? 0x06b6d4 : 0xa855f7;

    slot.kind = kind;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 14;
    slot.baseY = Math.max(-0.65, pos.y);
    slot.coreMat.color.setHex(colorHex);
    slot.coreMat.emissive.setHex(colorHex);
    slot.group.position.set(pos.x, slot.baseY, pos.z);
    slot.group.scale.setScalar(1);
    slot.group.visible = true;
  }

  private collectPowerUp(slot: PowerUpSlot): void {
    slot.active = false;
    slot.group.visible = false;

    const colorHex =
      slot.kind === 'shield'
        ? 0x10b981
        : slot.kind === 'energy'
          ? 0x06b6d4
          : 0xa855f7;

    this.effects.spawnShockwave(
      slot.group.position,
      colorHex,
      1.8,
      0.38,
      false,
      this.camera,
    );
    this.effects.triggerFlash(slot.group.position, colorHex, 3.2, 1.3, 0.18);
    this.audio.playPowerUp(slot.kind);
    this.addScore(75);

    const { xPct, yPct, inFront } = this.projectWorldPoint(slot.group.position);
    const evX = inFront ? xPct : 50;
    const evY = inFront ? Math.max(20, yPct - 4) : 40;

    if (slot.kind === 'shield') {
      const wMods = this.weather.getModifiers();
      const gain = Math.max(8, Math.round(25 * wMods.shieldRegenMultiplier));
      this.shield = Math.min(this.maxShield, this.shield + gain);
      this.pushCombatEvent(`+${gain}% KALKAN`, 'walk', evX, evY);
    } else if (slot.kind === 'energy') {
      this.weaponEnergy = Math.min(100, this.weaponEnergy + 45);
      this.empCooldown = Math.max(0, this.empCooldown - 3);
      this.pushCombatEvent('+45% ENERJİ', 'emp', evX, evY);
    } else {
      this.overchargeTimer = 10;
      this.pushCombatEvent('2X HASAR AKTİF (10s)', 'crit', evX, evY);
    }
    this.handleUnlockedAchievements(
      this.achievementTracker.recordPowerUpCollected(),
    );
    this.emitHud();
  }

  public triggerPrimaryAction(clientX?: number, clientY?: number): void {
    this.audio.unlock();

    if (this.mode === 'sandbox') {
      if (clientX !== undefined && clientY !== undefined) {
        this.updateNdcFromClient(clientX, clientY);
        _raycaster.setFromCamera(_ndc, this.camera);
        if (_raycaster.ray.intersectPlane(_floorPlane, _vec3)) {
          const dist = _vec3.distanceTo(this.camera.position);
          if (dist < 16) {
            const spawnPos = _vec3.clone();
            const kind = this.config.sandboxSpawnKind;
            if (!AR_ENTITY_CATALOG[kind].grounded) {
              spawnPos.y += 1.35;
            }
            this.spawnEntityAt(kind, spawnPos);
            this.audio.playAnchorPlace();
            this.emitHud();
            return;
          }
        }
      }
      this.spawnAtReticle();
      return;
    }

    if (this.playState !== 'playing') return;
    if (this.fireCooldown > 0) return;

    if (clientX !== undefined && clientY !== undefined) {
      this.updateNdcFromClient(clientX, clientY);
    } else {
      _ndc.set(0, 0);
    }

    _raycaster.setFromCamera(_ndc, this.camera);
    const origin = this.camera.position.clone();
    origin.y -= 0.16;
    const dir = _raycaster.ray.direction.clone().normalize();
    origin.addScaledVector(dir, 0.45);

    const overdriveActive = this.overdriveTimer > 0;
    const damageMult = this.overchargeTimer > 0 ? 2 : 1;

    if (this.weapon === 'railbeam') {
      const energyCost = overdriveActive ? 14 : 26;
      if (this.weaponEnergy >= energyCost) {
        this.weaponEnergy -= energyCost;
        const railCdMult = this.weaponUpgrades.getCooldownMultiplier('railbeam');
        const railBaseDmg = this.weaponUpgrades.getBaseDamage('railbeam');
        this.fireCooldown = (overdriveActive ? 0.24 : 0.36) * railCdMult;
        this.fireRailBeam(
          origin,
          dir,
          (railBaseDmg + (overdriveActive ? 1 : 0)) * damageMult,
        );
        return;
      }
      // Fallback smoothly to pulse if railbeam energy is depleted
      this.weapon = 'pulse';
    }

    const pulseCdMult = this.weaponUpgrades.getCooldownMultiplier('pulse');
    const pulseBaseDmg = this.weaponUpgrades.getBaseDamage('pulse');
    this.fireCooldown = (overdriveActive ? 0.085 : 0.135) * pulseCdMult;
    this.effects.addRecoil(0.011);
    this.effects.addScreenShake(0.1);
    this.spawnProjectile(
      origin,
      dir,
      false,
      (pulseBaseDmg + (overdriveActive ? 1 : 0)) * damageMult,
    );
    this.effects.triggerFlash(
      origin,
      this.overchargeTimer > 0
        ? 0xa855f7
        : overdriveActive
          ? 0x38bdf8
          : 0xf59e0b,
      2.0,
      0.7,
      0.1,
    );
    this.audio.playPulseShot();
  }

  private fireRailBeam(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    damage: number,
  ): void {
    this.effects.addRecoil(0.025);
    this.effects.addScreenShake(0.36);
    this.audio.playRailBeam();
    this.effects.triggerFlash(origin, 0x38bdf8, 3.4, 1.1, 0.14);

    // Check enemy bolts & power-up drops along beam ray first
    for (const bolt of this.enemyBolts) {
      if (!bolt.active) continue;
      _vec3.copy(bolt.mesh.position).sub(origin);
      const proj = _vec3.dot(direction);
      if (proj > 0 && proj < 24) {
        _vec3B.copy(origin).addScaledVector(direction, proj);
        if (_vec3B.distanceTo(bolt.mesh.position) <= 0.65) {
          bolt.active = false;
          bolt.mesh.visible = false;
          this.effects.spawnExplosionBurst(bolt.mesh.position, 6, 0x38bdf8);
          this.effects.triggerFlash(bolt.mesh.position, 0x38bdf8, 2.2, 0.9, 0.12);
          this.addScore(50);
          this.pushCombatEvent('ÖNLENDİ +50', 'crit', 50, 44);
        }
      }
    }

    for (const pu of this.powerUps) {
      if (!pu.active) continue;
      _vec3.copy(pu.group.position).sub(origin);
      const proj = _vec3.dot(direction);
      if (proj > 0 && proj < 24) {
        _vec3B.copy(origin).addScaledVector(direction, proj);
        if (_vec3B.distanceTo(pu.group.position) <= 0.72) {
          this.collectPowerUp(pu);
        }
      }
    }

    // Raycast against layer 1 hit proxies
    _raycaster.set(origin, direction);
    _raycaster.layers.set(1);
    const hits = _raycaster.intersectObjects(this.hitProxies, false);
    _raycaster.layers.set(0);

    let beamLength = 22;
    if (hits.length > 0) {
      const hitEntityId = hits[0].object.userData.entityId as string;
      const idx = this.entities.findIndex((e) => e.id === hitEntityId);
      beamLength = Math.max(1.5, hits[0].distance);
      this.effects.triggerEnemyHitImpact(hits[0].point, this.camera, true);
      if (idx !== -1) {
        this.damageEntityAtIndex(idx, damage, true);
      }
    }

    const endPoint = _vec3.copy(origin).addScaledVector(direction, beamLength);
    this.effects.spawnRailBeam(
      origin,
      endPoint,
      this.overdriveTimer > 0 ? 0xf59e0b : 0x38bdf8,
    );
  }

  private updateNdcFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    fromTurret: boolean,
    damage = 1,
  ): void {
    const slot = this.projectiles.find(
      (p) => !p.active && p.fromTurret === fromTurret,
    );
    if (!slot) return;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.4;
    slot.damage = damage;
    if (!fromTurret) {
      slot.mesh.material =
        this.overdriveTimer > 0
          ? this.projectileOverdriveMat
          : this.projectilePlayerMat;
    }
    slot.mesh.position.copy(origin);
    _vec3B.copy(origin).add(direction);
    slot.mesh.lookAt(_vec3B);
    slot.velocity.copy(direction).multiplyScalar(fromTurret ? 20 : 27);
    slot.mesh.visible = true;
  }

  private spawnEnemyBolt(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    damage: number,
  ): void {
    const slot = this.enemyBolts.find((b) => !b.active);
    if (!slot) return;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = 4.2;
    slot.damage = damage;
    slot.mesh.position.copy(origin);
    _vec3B.copy(target).sub(origin).normalize();
    slot.velocity.copy(_vec3B).multiplyScalar(this.difficultyScaler.getBoltSpeed(this.wave));
    slot.mesh.visible = true;
  }

  private onCanvasClick = (e: MouseEvent): void => {
    if (this.tracking.didDragJustOccur()) return;
    if (this.mode === 'defense' && this.playState === 'ready') return;
    this.triggerPrimaryAction(e.clientX, e.clientY);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.mode === 'defense' && this.playState === 'ready') {
        this.startGame();
      } else if (this.mode === 'defense' && this.playState === 'wave_clear') {
        this.continueToNextWave();
      } else {
        this.triggerPrimaryAction();
      }
    } else if (e.key === 'e' || e.key === 'E') {
      this.triggerEmpWave();
    } else if (e.key === '1') {
      this.setWeapon('pulse');
    } else if (e.key === '2') {
      this.setWeapon('railbeam');
    } else if (e.key === 'q' || e.key === 'Q') {
      this.cycleWeapon();
    } else if (e.key === 't' || e.key === 'T') {
      this.deployDefenseTurret();
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (this.playState === 'playing' || this.playState === 'paused') {
        this.togglePause();
      }
    }
  };

  private onResize = (): void => {
    if (!this.container || !this.renderer) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'WebGL grafik bağlamı geçici olarak kesildi.';
    this.emitHud();
  };

  private onContextRestored = (): void => {
    this.webglError = null;
    this.emitHud();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.05);
    const elapsed = this.clock.elapsedTime;

    const { yaw, pitch, headingDeg, pitchDeg } = this.tracking.update(
      delta,
      this.camera,
    );
    this.listeners.onParallaxUpdate(yaw, pitch);
    this.listeners.onPovUpdate?.(headingDeg, pitchDeg);

    // Apply decaying recoil & trauma camera shake cleanly after tracking
    this.effects.applyCameraShakeAndRecoil(this.camera, delta);

    this.updateReticleAndAimTarget();

    if (this.fireCooldown > 0) this.fireCooldown -= delta;
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - delta);

    // Passive energy & trickle shield recharge scaled by weather balance modifiers
    const weatherMods = this.weather.getModifiers();
    if (this.mode === 'defense' && this.playState === 'playing') {
      this.weaponEnergy = Math.min(
        100,
        this.weaponEnergy + delta * 13 * weatherMods.energyRegenMultiplier,
      );
      if (this.shield > 0 && this.shield < this.maxShield) {
        this.shield = Math.min(
          this.maxShield,
          this.shield + delta * 0.9 * weatherMods.shieldRegenMultiplier,
        );
      }
    }

    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - delta);
      if (this.overdriveTimer <= 0) {
        this.overdrive = 0;
      } else {
        this.overdrive = (this.overdriveTimer / 7.5) * 100;
      }
    }

    if (this.overchargeTimer > 0) {
      this.overchargeTimer = Math.max(0, this.overchargeTimer - delta);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Hitstop briefly freezes combat simulation on heavy/titan kills for tactile impact
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= delta;
    } else {
      this.updateEntities(delta, elapsed);
      this.updateProjectiles(delta);
      this.updateEnemyBolts(delta);
      this.updatePowerUps(delta, elapsed);
      if (this.mode === 'defense' && this.playState === 'playing') {
        this.updateWaveLogic(delta);
      }
    }

    this.effects.update(delta);
    this.weather.update(delta, elapsed, this.camera.position);

    let nearestEnemyDist = 15;
    let activeEnemyCount = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const ent = this.entities[i];
      if (!AR_ENTITY_CATALOG[ent.kind].isEnemy) continue;
      activeEnemyCount++;
      const d = ent.group.position.distanceTo(this.camera.position);
      if (d < nearestEnemyDist) nearestEnemyDist = d;
    }

    this.musicMetrics.isPlaying =
      this.mode === 'defense' && this.playState === 'playing';
    this.musicMetrics.nearestEnemyDist = nearestEnemyDist;
    this.musicMetrics.activeEnemyCount = activeEnemyCount;
    this.musicMetrics.wave = this.wave;
    this.musicMetrics.waveTotal = this.waveTotal;
    this.musicMetrics.overdriveActive = this.overdriveTimer > 0;
    this.adaptiveMusic.update(delta, this.musicMetrics);

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccumulator += delta;
    if (this.hudEmitAccumulator >= 0.05) {
      this.hudEmitAccumulator = 0;
      this.emitHud(headingDeg, pitchDeg);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateReticleAndAimTarget(): void {
    _raycaster.setFromCamera(_centerNdc, this.camera);
    _raycaster.layers.set(0);

    if (_raycaster.ray.intersectPlane(_floorPlane, _vec3)) {
      const d = _vec3.distanceTo(this.camera.position);
      if (d > 1.0 && d < 15.0) {
        this.reticleValid = true;
        this.reticlePos.lerp(_vec3, 0.35);
        this.reticle.position.copy(this.reticlePos);
        this.reticle.visible = true;
      } else {
        this.reticleValid = false;
        this.reticle.visible = false;
      }
    } else {
      this.reticleValid = false;
      this.reticle.visible = false;
    }

    _raycaster.layers.set(1);
    const hits = _raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length > 0) {
      const entityId = hits[0].object.userData.entityId as string;
      const ent = this.entities.find((e) => e.id === entityId);
      if (ent) {
        this.lockedTargetId = ent.id;
        this.lockedTargetName = ent.name;
        this.lockedTargetDist = Number(hits[0].distance.toFixed(1));
      }
    } else {
      this.lockedTargetId = null;
      this.lockedTargetName = null;
      this.lockedTargetDist = null;
    }
    _raycaster.layers.set(0);
  }

  private updateEntities(delta: number, elapsed: number): void {
    const isPlayingDefense =
      this.mode === 'defense' && this.playState === 'playing';

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];

      for (const part of ent.animParts) {
        if (part.oscillateAmplitude !== undefined) {
          part.object.rotation[part.axis] =
            (part.oscillateBase ?? 0) +
            Math.sin(
              elapsed * part.speed + ent.orbitPhase + (part.oscillatePhase ?? 0),
            ) *
              part.oscillateAmplitude;
        } else {
          part.object.rotation[part.axis] += part.speed * delta;
        }
        if (part.bobAmplitude && part.baseY !== undefined) {
          part.object.position.y =
            part.baseY +
            Math.sin(
              elapsed * (part.bobSpeed ?? 2) +
                ent.orbitPhase +
                (part.oscillatePhase ?? 0),
            ) *
              part.bobAmplitude *
              this.config.hoverAmplitude;
        }
      }

      if (ent.hitFlash > 0) {
        ent.hitFlash = Math.max(0, ent.hitFlash - delta * 6);
        const pulse = 1 + ent.hitFlash * 0.16;
        ent.group.scale.setScalar(this.config.entityScale * pulse);
      }

      const meta = AR_ENTITY_CATALOG[ent.kind];
      if (meta.isEnemy) {
        const hoverY =
          Math.sin(elapsed * 2.2 + ent.orbitPhase) *
          0.16 *
          this.config.hoverAmplitude;

        if (ent.stunTimer > 0) {
          ent.stunTimer = Math.max(0, ent.stunTimer - delta);
          // Stunned jitter
          ent.group.rotation.z = Math.sin(elapsed * 28) * 0.14;
          continue;
        } else {
          ent.group.rotation.z = 0;
        }

        if (isPlayingDefense) {
          _vec3.copy(this.camera.position).sub(ent.group.position);
          const dist = _vec3.length();
          _vec3.normalize();

          const baseApproach = this.difficultyScaler.getApproachSpeed(
            meta.moveSpeed,
            this.wave,
          );
          const strafeAmp = this.difficultyScaler.getStrafeSpeed(
            meta.strafeSpeed,
            this.wave,
          );

          _vec3B.set(-_vec3.z, 0, _vec3.x).normalize();

          let approachSpeed = baseApproach;
          let strafe = 0;
          let verticalDelta = hoverY * delta * 2.2;
          let bankAngle = 0;

          if (meta.movementPattern === 'zigzag') {
            // Sharp triangular zigzag evasion with agile pounce vertical weave
            const triWave =
              (2 / Math.PI) *
              Math.asin(
                Math.sin(elapsed * meta.strafeFreq * 1.45 + ent.orbitPhase),
              );
            strafe = triWave * strafeAmp;
            approachSpeed = baseApproach * (0.95 + Math.abs(triWave) * 0.35);
            verticalDelta +=
              Math.cos(elapsed * meta.strafeFreq * 2.4 + ent.orbitPhase) *
              0.55 *
              delta;
            bankAngle = -triWave * 0.3;
          } else if (meta.movementPattern === 'surge') {
            // Periodic sudden acceleration bursts ("ani ivmelenme")
            const surgeCycle = (elapsed + ent.orbitPhase * 0.6) % 2.6;
            const isSurging = surgeCycle > 1.85;
            approachSpeed = baseApproach * (isSurging ? 3.35 : 0.42);
            strafe =
              Math.sin(elapsed * meta.strafeFreq + ent.orbitPhase) *
              strafeAmp *
              (isSurging ? 0.35 : 1.15);
            bankAngle = isSurging
              ? Math.sin(elapsed * 14) * 0.12
              : Math.sin(elapsed * 2 + ent.orbitPhase) * 0.08;
          } else {
            strafe =
              Math.sin(elapsed * meta.strafeFreq + ent.orbitPhase) * strafeAmp;
          }

          const wMods = this.weather.getModifiers();
          approachSpeed *= wMods.enemySpeedMultiplier;
          strafe *= wMods.enemySpeedMultiplier;

          ent.group.position.addScaledVector(_vec3, approachSpeed * delta);
          ent.group.position.addScaledVector(_vec3B, strafe * delta);
          ent.group.position.y += verticalDelta;
          if (ent.uprightFacing) {
            _vec3C.set(
              this.camera.position.x,
              ent.group.position.y,
              this.camera.position.z,
            );
            ent.group.lookAt(_vec3C);
          } else {
            ent.group.lookAt(this.camera.position);
          }
          if (bankAngle !== 0) {
            ent.group.rotateZ(bankAngle);
          }

          // Ranged attack windup telegraphing scaled by wave attack frequency and weather visibility
          const telegraphWindow = this.difficultyScaler.getTelegraphDuration(
            this.wave,
          );
          if (dist > 2.8 && dist < wMods.enemyAttackRange) {
            if (ent.telegraphTimer > 0) {
              ent.telegraphTimer -= delta;
              if (ent.telegraphRing) {
                ent.telegraphRing.visible = true;
                const tNorm = 1 - Math.max(0, ent.telegraphTimer) / telegraphWindow;
                ent.telegraphRing.scale.setScalar(1.35 - tNorm * 0.65);
                const mat = ent.telegraphRing.material as THREE.MeshBasicMaterial;
                mat.opacity = 0.35 + tNorm * 0.6;
              }
              if (ent.telegraphTimer <= 0) {
                if (ent.telegraphRing) ent.telegraphRing.visible = false;
                const boltDmg = this.difficultyScaler.getBoltDamage(
                  meta.attackDamage,
                  this.wave,
                );
                this.spawnEnemyBolt(ent.group.position, this.camera.position, boltDmg);
                ent.attackCooldown = this.difficultyScaler.getAttackCooldown(
                  this.wave,
                );
              }
            } else {
              ent.attackCooldown -= delta;
              if (ent.attackCooldown <= 0) {
                ent.telegraphTimer = telegraphWindow;
                this.audio.playEnemyTelegraph();
              }
            }
          } else if (ent.telegraphRing) {
            ent.telegraphRing.visible = false;
          }

          if (dist < 1.35) {
            this.effects.spawnExplosionBurst(ent.group.position, 14, 0xef4444);
            this.effects.spawnShockwave(
              ent.group.position,
              0xef4444,
              1.7,
              0.35,
              false,
              this.camera,
            );
            this.removeEntity(i);
            this.applyPlayerDamage(meta.attackDamage);
          }
        } else {
          ent.group.position.y =
            ent.basePosition.y + (ent.uprightFacing ? 0 : hoverY);
          if (ent.uprightFacing) {
            _vec3C.set(
              this.camera.position.x,
              ent.group.position.y,
              this.camera.position.z,
            );
            ent.group.lookAt(_vec3C);
          } else {
            ent.group.lookAt(this.camera.position);
          }
        }
      }

      if (ent.kind === 'turret_sentry') {
        ent.turretCooldown = Math.max(0, ent.turretCooldown - delta);
        const head = ent.group.getObjectByName('turretHead');
        let nearestEnemy: AREntityInstance | null = null;
        let nearestDist = 12.5;

        for (const candidate of this.entities) {
          if (AR_ENTITY_CATALOG[candidate.kind].isEnemy) {
            const d = candidate.group.position.distanceTo(ent.group.position);
            if (d < nearestDist) {
              nearestDist = d;
              nearestEnemy = candidate;
            }
          }
        }

        if (nearestEnemy && head) {
          head.lookAt(nearestEnemy.group.position);
          if (
            ent.turretCooldown <= 0 &&
            (this.playState === 'playing' || this.mode === 'sandbox')
          ) {
            ent.turretCooldown = 0.82;
            ent.group.getWorldPosition(_vec3);
            _vec3.y += 0.42;
            _vec3B.copy(nearestEnemy.group.position).sub(_vec3).normalize();
            _vec3.addScaledVector(_vec3B, 0.35);
            this.spawnProjectile(
              _vec3,
              _vec3B,
              true,
              this.overchargeTimer > 0 ? 2 : 1,
            );
            this.audio.playTurretShot();
          }
        } else if (head) {
          head.rotation.y += delta * 0.6;
        }
      }
    }
  }

  private damageEntityAtIndex(
    index: number,
    damage: number,
    isCrit = false,
  ): void {
    const ent = this.entities[index];
    if (!ent) return;

    ent.hp -= damage;
    this.effects.triggerEntityHitFlash(ent);
    const now = performance.now();
    this.lastHitAt = now;
    if (isCrit) this.lastCritAt = now;

    // Project screen coordinates for floating combat text
    const { xPct, yPct, inFront } = this.projectWorldPoint(ent.group.position);

    if (ent.hp <= 0) {
      const isBoss =
        ent.kind === 'drone_titan' ||
        ent.kind === 'drone_heavy' ||
        ent.kind === 'harvester_saucer';
      const boomColor =
        ent.kind === 'alien_xenomorph'
          ? 0x84cc16
          : ent.kind === 'harvester_saucer'
            ? 0x22d3ee
            : isBoss
              ? 0xf97316
              : 0xf59e0b;
      this.effects.spawnExplosionBurst(
        ent.group.position,
        isBoss ? 24 : 14,
        boomColor,
      );
      this.effects.spawnShockwave(
        ent.group.position,
        boomColor,
        isBoss ? 2.5 : 1.5,
        0.4,
        false,
        this.camera,
      );
      this.effects.triggerFlash(
        ent.group.position,
        boomColor,
        isBoss ? 4.4 : 3.0,
        isBoss ? 1.8 : 1.3,
        0.2,
      );

      if (isBoss) {
        this.hitstopTimer = 0.045;
        this.effects.addScreenShake(0.52);
        this.audio.playCritKill();
      } else {
        this.effects.addScreenShake(0.25);
        this.audio.playExplosion();
      }

      this.combo += 1;
      this.comboTimer = 3.5;
      const mult = Math.max(1, Math.min(this.combo, 6));
      const gained = ent.points * mult;
      this.addScore(gained);
      this.weaponEnergy = Math.min(100, this.weaponEnergy + 14);
      this.addOverdrive(isBoss ? 24 : 14);

      if (inFront) {
        this.pushCombatEvent(
          isCrit ? `KRİTİK +${gained}` : `+${gained}`,
          isCrit ? 'crit' : 'kill',
          xPct,
          Math.max(16, yPct - 4),
        );
      }

      if (
        this.mode === 'defense' &&
        AR_ENTITY_CATALOG[ent.kind].isEnemy &&
        (isBoss || Math.random() < 0.35)
      ) {
        this.spawnPowerUp(ent.group.position);
      }

      if (AR_ENTITY_CATALOG[ent.kind].isEnemy) {
        this.handleUnlockedAchievements(
          this.achievementTracker.recordEnemyKill(ent.kind, this.combo),
        );
      }

      this.removeEntity(index);
    } else {
      this.effects.triggerEnemyHitImpact(
        ent.group.position,
        this.camera,
        isCrit,
      );
      this.combo += 1;
      this.comboTimer = 3.5;
      this.weaponEnergy = Math.min(100, this.weaponEnergy + 5);
      this.addOverdrive(6);
      this.audio.playHitConfirm(this.combo);
      if (inFront) {
        this.pushCombatEvent(
          `-${damage}`,
          isCrit ? 'crit' : 'hit',
          xPct,
          Math.max(18, yPct - 3),
        );
      }
    }
  }

  private handleUnlockedAchievements(
    unlocked: ARAchievementNotification[],
  ): void {
    if (unlocked.length === 0) return;
    for (const ach of unlocked) {
      this.addScore(ach.pointsBonus);
    }
    this.audio.playAchievementUnlock();
    this.emitHud();
  }

  private addScore(points: number): void {
    this.score += points;
    this.upgradeCredits += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem('aether_ar_highscore', String(this.highScore));
      } catch {
        // Ignore
      }
    }
  }

  private addOverdrive(amount: number): void {
    if (this.overdriveTimer > 0) return;
    this.overdrive = Math.min(100, this.overdrive + amount);
    if (this.overdrive >= 100) {
      this.overdriveTimer = 7.5;
      this.audio.playOverdriveActivate();
      this.pushCombatEvent('AŞIRI YÜK AKTİF!', 'emp', 50, 34);
    }
  }

  private updateProjectiles(delta: number): void {
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      proj.life += delta;
      if (proj.life >= proj.maxLife) {
        proj.active = false;
        proj.mesh.visible = false;
        continue;
      }

      proj.mesh.position.addScaledVector(proj.velocity, delta);

      // Intercept incoming enemy plasma orbs or shoot power-up drops to collect!
      if (!proj.fromTurret) {
        let intercepted = false;
        for (const bolt of this.enemyBolts) {
          if (!bolt.active) continue;
          if (proj.mesh.position.distanceTo(bolt.mesh.position) <= 0.58) {
            proj.active = false;
            proj.mesh.visible = false;
            bolt.active = false;
            bolt.mesh.visible = false;
            this.effects.spawnExplosionBurst(bolt.mesh.position, 8, 0x38bdf8);
            this.effects.triggerFlash(bolt.mesh.position, 0x38bdf8, 2.4, 0.9, 0.12);
            this.effects.addScreenShake(0.12);
            this.addScore(50);
            this.lastHitAt = performance.now();
            this.audio.playHitConfirm(this.combo + 1);
            const { xPct, yPct, inFront } = this.projectWorldPoint(bolt.mesh.position);
            if (inFront) this.pushCombatEvent('ÖNLENDİ +50', 'crit', xPct, yPct);
            intercepted = true;
            break;
          }
        }
        if (intercepted) continue;

        let collectedDrop = false;
        for (const pu of this.powerUps) {
          if (!pu.active) continue;
          if (proj.mesh.position.distanceTo(pu.group.position) <= 0.72) {
            proj.active = false;
            proj.mesh.visible = false;
            this.collectPowerUp(pu);
            collectedDrop = true;
            break;
          }
        }
        if (collectedDrop) continue;
      }

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const ent = this.entities[i];
        const entMeta = AR_ENTITY_CATALOG[ent.kind];
        if (ent.kind === 'anchor_beacon' || ent.kind === 'turret_sentry') {
          continue;
        }
        if (proj.fromTurret && !entMeta.isEnemy) {
          continue;
        }

        const hitDist = entMeta.hitRadius * this.config.entityScale;
        if (proj.mesh.position.distanceTo(ent.group.position) <= hitDist) {
          proj.active = false;
          proj.mesh.visible = false;
          this.damageEntityAtIndex(i, proj.damage, this.overdriveTimer > 0);
          break;
        }
      }
    }
  }

  private updatePowerUps(delta: number, elapsed: number): void {
    for (const pu of this.powerUps) {
      if (!pu.active) continue;
      pu.life += delta;
      if (pu.life >= pu.maxLife) {
        pu.active = false;
        pu.group.visible = false;
        continue;
      }

      pu.core.rotation.y += delta * 2.2;
      pu.ring.rotation.z += delta * 2.8;
      pu.group.position.y = pu.baseY + Math.sin(elapsed * 3.1) * 0.11;

      if (pu.life > pu.maxLife - 2) {
        const fadeScale = Math.max(0.1, (pu.maxLife - pu.life) / 2);
        pu.group.scale.setScalar(fadeScale);
      }

      if (pu.group.position.distanceTo(this.camera.position) <= 2.2) {
        this.collectPowerUp(pu);
      }
    }
  }

  private updateEnemyBolts(delta: number): void {
    for (const bolt of this.enemyBolts) {
      if (!bolt.active) continue;
      bolt.life += delta;
      if (bolt.life >= bolt.maxLife) {
        bolt.active = false;
        bolt.mesh.visible = false;
        continue;
      }

      bolt.mesh.position.addScaledVector(bolt.velocity, delta);
      bolt.mesh.rotation.x += delta * 6;
      bolt.mesh.rotation.y += delta * 8;

      if (bolt.mesh.position.distanceTo(this.camera.position) <= 1.15) {
        bolt.active = false;
        bolt.mesh.visible = false;
        this.applyPlayerDamage(bolt.damage);
      }
    }
  }

  private updateWaveLogic(delta: number): void {
    if (this.waveRemainingToSpawn > 0) {
      this.waveSpawnTimer -= delta;
      if (this.waveSpawnTimer <= 0) {
        this.spawnWaveEnemy();
        this.waveRemainingToSpawn -= 1;
        this.waveSpawnTimer = this.difficultyScaler.getSpawnInterval(this.wave);
      }
      return;
    }

    const activeEnemies = this.entities.filter(
      (e) => AR_ENTITY_CATALOG[e.kind].isEnemy,
    ).length;

    if (activeEnemies === 0) {
      if (this.waveBreakTimer <= 0) {
        this.waveBreakTimer = 0.85;
        this.pushCombatEvent(`DALGA ${this.wave} TEMİZLENDİ!`, 'wave', 50, 34);
      } else {
        this.waveBreakTimer -= delta;
        if (this.waveBreakTimer <= 0) {
          this.clearEnemyBolts();
          this.playState = 'wave_clear';
          this.listeners.onPlayStateChange('wave_clear');
          this.emitHud();
        }
      }
    }
  }

  private applyPlayerDamage(amount: number): void {
    this.shield = Math.max(0, this.shield - amount);
    this.combo = 0;
    this.lastDamageAt = performance.now();
    this.effects.triggerPlayerHitEffect(this.camera.position, amount);
    this.audio.playShieldDamage();
    this.pushCombatEvent(`-${amount}% KALKAN`, 'damage', 50, 68);
    if (this.shield <= 0) {
      this.playState = 'gameover';
      this.listeners.onPlayStateChange('gameover');
    }
    this.emitHud();
  }

  private pushCombatEvent(
    text: string,
    tone: ARCombatEvent['tone'],
    xPct: number,
    yPct: number,
  ): void {
    const now = performance.now();
    this.eventCounter += 1;
    this.combatEvents.push({
      id: this.eventCounter,
      text,
      tone,
      xPct: Math.max(14, Math.min(86, xPct)),
      yPct: Math.max(18, Math.min(78, yPct)),
      expiresAt: now + 950,
    });
    if (this.combatEvents.length > 6) {
      this.combatEvents.shift();
    }
  }

  private projectWorldPoint(worldPos: THREE.Vector3): {
    xPct: number;
    yPct: number;
    inFront: boolean;
  } {
    _projVec.copy(worldPos).project(this.camera);
    const inFront = _projVec.z >= -1 && _projVec.z <= 1;
    return {
      xPct: (_projVec.x * 0.5 + 0.5) * 100,
      yPct: (-_projVec.y * 0.5 + 0.5) * 100,
      inFront,
    };
  }

  private collectProjectedTargets(): ARProjectedTarget[] {
    if (!this.camera) return [];

    const targets: ARProjectedTarget[] = [];
    _camForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    for (const ent of this.entities) {
      const meta = AR_ENTITY_CATALOG[ent.kind];
      if (!meta.isEnemy) continue;

      const dist = ent.group.position.distanceTo(this.camera.position);

      // Project slightly above entity center for floating health bar
      _projVec.copy(ent.group.position);
      _projVec.y += 0.52 * this.config.entityScale;
      _projVec.project(this.camera);

      const inFront = _projVec.z < 1;
      const screenX = (_projVec.x * 0.5 + 0.5) * 100;
      const screenY = (-_projVec.y * 0.5 + 0.5) * 100;
      const onScreen =
        inFront &&
        screenX >= 6 &&
        screenX <= 94 &&
        screenY >= 12 &&
        screenY <= 86;

      // Directional azimuth/elevation angle for off-screen threat indicators
      _vec3.copy(ent.group.position).sub(this.camera.position).normalize();
      const rx = _vec3.dot(_camRight);
      const ry = _vec3.dot(_camUp);
      const offscreenAngleDeg = Math.round(
        (Math.atan2(rx, ry) * 180) / Math.PI,
      );

      targets.push({
        id: ent.id,
        name: ent.name,
        kind: ent.kind,
        hp: ent.hp,
        maxHp: ent.maxHp,
        screenX,
        screenY,
        inFront,
        onScreen,
        offscreenAngleDeg,
        distanceM: Number(dist.toFixed(1)),
        isTelegraphing: ent.telegraphTimer > 0,
        isLocked: ent.id === this.lockedTargetId,
      });
    }

    return targets;
  }

  private emitHud(headingDeg = 0, pitchDeg = 0): void {
    const now = performance.now();
    this.combatEvents = this.combatEvents.filter((ev) => ev.expiresAt > now);

    const anchorsCount = this.entities.filter((e) => e.grounded).length;
    const activeEnemyCount = this.entities.filter(
      (e) => AR_ENTITY_CATALOG[e.kind].isEnemy,
    ).length;

    this.listeners.onHudUpdate({
      score: this.score,
      highScore: this.highScore,
      wave: this.wave,
      waveRemaining: this.waveRemainingToSpawn + activeEnemyCount,
      waveTotal: this.waveTotal,
      combo: this.combo,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      weapon: this.weapon,
      weaponEnergy: Math.round(this.weaponEnergy),
      empCooldown: Number(this.empCooldown.toFixed(1)),
      empMaxCooldown: this.empMaxCooldown,
      overdrive: Math.round(this.overdrive),
      overdriveActive: this.overdriveTimer > 0,
      overchargeRemainingSec: Math.ceil(this.overchargeTimer),
      entitiesCount: this.entities.length,
      anchorsCount,
      lockedTargetName: this.lockedTargetName,
      lockedTargetDist: this.lockedTargetDist,
      reticleSurfaceValid: this.reticleValid,
      reticlePos: {
        x: Number(this.reticlePos.x.toFixed(2)),
        y: Number(this.reticlePos.y.toFixed(2)),
        z: Number(this.reticlePos.z.toFixed(2)),
      },
      headingDeg: Math.round(headingDeg),
      pitchDeg: Math.round(pitchDeg),
      gyroActive: this.gyroActive,
      lastHitAt: this.lastHitAt,
      lastCritAt: this.lastCritAt,
      lastDamageAt: this.lastDamageAt,
      targets: this.collectProjectedTargets(),
      combatEvents: this.combatEvents.map(({ expiresAt: _e, ...rest }) => rest),
      achievementNotifications: this.achievementTracker.getActiveNotifications(now),
      unlockedAchievementsCount: this.achievementTracker.unlockedCount,
      totalAchievementsCount: this.achievementTracker.totalCount,
      upgradeCredits: this.upgradeCredits,
      weaponUpgrades: this.weaponUpgrades.getSnapshot(),
      weather: this.weather?.getWeather() ?? 'clear',
      weatherLabel: this.weather?.getModifiers().label ?? 'Açık',
      weatherEffectSummary:
        this.weather?.getModifiers().effectSummary ?? 'Standart koşullar',
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('click', this.onCanvasClick);
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        this.onContextLost,
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.onContextRestored,
      );
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }

    this.tracking.dispose();
    this.adaptiveMusic.dispose();
    this.audio.dispose();
    this.weather?.dispose();
    this.effects?.dispose();
    this.factory?.dispose();
    this.projectileGeo?.dispose();
    this.projectilePlayerMat?.dispose();
    this.projectileOverdriveMat?.dispose();
    this.projectileTurretMat?.dispose();
    this.enemyBoltGeo?.dispose();
    this.enemyBoltMat?.dispose();
    this.renderer?.dispose();
  }
}
