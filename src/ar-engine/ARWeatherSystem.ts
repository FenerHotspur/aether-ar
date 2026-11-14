import * as THREE from 'three';
import { ARWeatherKind, ARWeatherModifiers } from './types';

const WEATHER_PROFILES: Record<ARWeatherKind, ARWeatherModifiers> = {
  clear: {
    kind: 'clear',
    label: 'Açık',
    effectSummary: 'Standart görüş ve kalkan yenilenmesi',
    enemyAttackRange: 11.5,
    enemyLockRange: 22.0,
    shieldRegenMultiplier: 1.0,
    enemySpeedMultiplier: 1.0,
    energyRegenMultiplier: 1.0,
  },
  fog: {
    kind: 'fog',
    label: 'Sisli',
    effectSummary: 'Düşman görüş ve saldırı menzili %45 kısalır',
    enemyAttackRange: 6.2,
    enemyLockRange: 9.5,
    shieldRegenMultiplier: 1.0,
    enemySpeedMultiplier: 0.94,
    energyRegenMultiplier: 1.0,
  },
  rain: {
    kind: 'rain',
    label: 'Yağmurlu',
    effectSummary: 'Kalkan yenilenmesi %50 yavaşlar · Enerji +%15 hızlı',
    enemyAttackRange: 9.8,
    enemyLockRange: 18.0,
    shieldRegenMultiplier: 0.5,
    enemySpeedMultiplier: 1.0,
    energyRegenMultiplier: 1.15,
  },
  snow: {
    kind: 'snow',
    label: 'Karlı',
    effectSummary: 'Düşmanlar %22 yavaşlar · Enerji dolumu %25 düşer',
    enemyAttackRange: 9.0,
    enemyLockRange: 16.0,
    shieldRegenMultiplier: 1.0,
    enemySpeedMultiplier: 0.78,
    energyRegenMultiplier: 0.75,
  },
};

const WEATHER_ORDER: ARWeatherKind[] = ['clear', 'fog', 'rain', 'snow'];

const RAIN_COUNT = 380;
const SNOW_COUNT = 300;
const FOG_PUFF_COUNT = 46;

export class ARWeatherSystem {
  private scene: THREE.Scene;
  private current: ARWeatherKind = 'clear';
  public autoCycleByWave = true;

  private rainMesh: THREE.LineSegments;
  private rainPosAttr: THREE.BufferAttribute;
  private rainPositions: Float32Array;
  private rainSpeeds: Float32Array;

  private snowMesh: THREE.Points;
  private snowPosAttr: THREE.BufferAttribute;
  private snowPositions: Float32Array;
  private snowSeeds: Float32Array;

  private fogMesh: THREE.Points;
  private fogPosAttr: THREE.BufferAttribute;
  private fogPositions: Float32Array;
  private fogSeeds: Float32Array;

  private textures: THREE.Texture[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Rain Streak LineSegments (pre-allocated)
    this.rainPositions = new Float32Array(RAIN_COUNT * 6);
    this.rainSpeeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const x = (Math.random() - 0.5) * 14;
      const y = -2 + Math.random() * 10;
      const z = (Math.random() - 0.5) * 14;
      const idx = i * 6;
      this.rainPositions[idx] = x;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = z;
      this.rainPositions[idx + 3] = x - 0.08;
      this.rainPositions[idx + 4] = y + 0.42;
      this.rainPositions[idx + 5] = z - 0.04;
      this.rainSpeeds[i] = 11.5 + Math.random() * 4.5;
    }
    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(this.rainPositions, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);
    this.geometries.push(rainGeo);
    this.materials.push(rainMat);

    // 2. Soft Radial Snow Particles
    const snowTex = this.buildSoftCircleTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
    this.textures.push(snowTex);
    this.snowPositions = new Float32Array(SNOW_COUNT * 3);
    this.snowSeeds = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 15;
      this.snowPositions[i * 3 + 1] = -2 + Math.random() * 9;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 15;
      this.snowSeeds[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    this.snowPosAttr = new THREE.BufferAttribute(this.snowPositions, 3);
    snowGeo.setAttribute('position', this.snowPosAttr);
    const snowMat = new THREE.PointsMaterial({
      size: 0.14,
      map: snowTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      color: 0xf8fafc,
    });
    this.snowMesh = new THREE.Points(snowGeo, snowMat);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;
    this.scene.add(this.snowMesh);
    this.geometries.push(snowGeo);
    this.materials.push(snowMat);

    // 3. Drifting Volumetric Mist Clouds
    const fogTex = this.buildSoftCircleTexture('rgba(226,232,240,0.28)', 'rgba(226,232,240,0)');
    this.textures.push(fogTex);
    this.fogPositions = new Float32Array(FOG_PUFF_COUNT * 3);
    this.fogSeeds = new Float32Array(FOG_PUFF_COUNT);
    for (let i = 0; i < FOG_PUFF_COUNT; i++) {
      this.fogPositions[i * 3] = (Math.random() - 0.5) * 18;
      this.fogPositions[i * 3 + 1] = -1.4 + Math.random() * 3.8;
      this.fogPositions[i * 3 + 2] = (Math.random() - 0.5) * 18;
      this.fogSeeds[i] = Math.random() * Math.PI * 2;
    }
    const fogGeo = new THREE.BufferGeometry();
    this.fogPosAttr = new THREE.BufferAttribute(this.fogPositions, 3);
    fogGeo.setAttribute('position', this.fogPosAttr);
    const fogMat = new THREE.PointsMaterial({
      size: 5.2,
      map: fogTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      color: 0xe2e8f0,
    });
    this.fogMesh = new THREE.Points(fogGeo, fogMat);
    this.fogMesh.frustumCulled = false;
    this.fogMesh.visible = false;
    this.scene.add(this.fogMesh);
    this.geometries.push(fogGeo);
    this.materials.push(fogMat);

    this.applySceneAtmosphere('clear');
  }

  private buildSoftCircleTexture(
    innerColor: string,
    outerColor: string,
  ): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0, innerColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public getWeather(): ARWeatherKind {
    return this.current;
  }

  public getModifiers(): ARWeatherModifiers {
    return WEATHER_PROFILES[this.current];
  }

  public setWeather(kind: ARWeatherKind, disableAuto = false): void {
    if (disableAuto) {
      this.autoCycleByWave = false;
    }
    this.current = kind;
    this.applySceneAtmosphere(kind);
  }

  public cycleWeather(): ARWeatherKind {
    const idx = WEATHER_ORDER.indexOf(this.current);
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.setWeather(next, true);
    return next;
  }

  public applyWaveWeather(wave: number): ARWeatherKind {
    if (!this.autoCycleByWave) return this.current;
    const wavePattern: ARWeatherKind[] = ['clear', 'rain', 'fog', 'snow'];
    const next = wavePattern[(Math.max(1, wave) - 1) % wavePattern.length];
    this.setWeather(next, false);
    return next;
  }

  private applySceneAtmosphere(kind: ARWeatherKind): void {
    this.rainMesh.visible = kind === 'rain';
    this.snowMesh.visible = kind === 'snow';
    this.fogMesh.visible = kind === 'fog';

    if (kind === 'fog') {
      this.scene.fog = new THREE.FogExp2(0xcbd5e1, 0.115);
    } else if (kind === 'rain') {
      this.scene.fog = new THREE.FogExp2(0x1e293b, 0.036);
    } else if (kind === 'snow') {
      this.scene.fog = new THREE.FogExp2(0xe2e8f0, 0.052);
    } else {
      this.scene.fog = new THREE.FogExp2(0x0b0f17, 0.012);
    }
  }

  public update(delta: number, elapsed: number, cameraPos: THREE.Vector3): void {
    if (this.current === 'rain') {
      for (let i = 0; i < RAIN_COUNT; i++) {
        const idx = i * 6;
        const speed = this.rainSpeeds[i];
        this.rainPositions[idx] -= 1.8 * delta;
        this.rainPositions[idx + 1] -= speed * delta;
        this.rainPositions[idx + 2] -= 0.7 * delta;

        if (this.rainPositions[idx + 1] < cameraPos.y - 2.4) {
          this.rainPositions[idx] = cameraPos.x + (Math.random() - 0.5) * 14;
          this.rainPositions[idx + 1] = cameraPos.y + 6.5 + Math.random() * 2;
          this.rainPositions[idx + 2] = cameraPos.z + (Math.random() - 0.5) * 14;
        }

        this.rainPositions[idx + 3] = this.rainPositions[idx] + 0.07;
        this.rainPositions[idx + 4] = this.rainPositions[idx + 1] + 0.44;
        this.rainPositions[idx + 5] = this.rainPositions[idx + 2] + 0.03;
      }
      this.rainPosAttr.needsUpdate = true;
    } else if (this.current === 'snow') {
      for (let i = 0; i < SNOW_COUNT; i++) {
        const idx = i * 3;
        const seed = this.snowSeeds[i];
        this.snowPositions[idx] += Math.sin(elapsed * 1.4 + seed) * 0.65 * delta;
        this.snowPositions[idx + 1] -= (1.55 + (seed % 0.7)) * delta;
        this.snowPositions[idx + 2] += Math.cos(elapsed * 1.1 + seed) * 0.5 * delta;

        if (this.snowPositions[idx + 1] < cameraPos.y - 2.2) {
          this.snowPositions[idx] = cameraPos.x + (Math.random() - 0.5) * 15;
          this.snowPositions[idx + 1] = cameraPos.y + 6.2 + Math.random() * 2;
          this.snowPositions[idx + 2] = cameraPos.z + (Math.random() - 0.5) * 15;
        }
      }
      this.snowPosAttr.needsUpdate = true;
    } else if (this.current === 'fog') {
      for (let i = 0; i < FOG_PUFF_COUNT; i++) {
        const idx = i * 3;
        const seed = this.fogSeeds[i];
        this.fogPositions[idx] += Math.sin(elapsed * 0.35 + seed) * 0.55 * delta;
        this.fogPositions[idx + 2] += Math.cos(elapsed * 0.28 + seed) * 0.45 * delta;

        if (Math.abs(this.fogPositions[idx] - cameraPos.x) > 10) {
          this.fogPositions[idx] = cameraPos.x + (Math.random() - 0.5) * 16;
        }
        if (Math.abs(this.fogPositions[idx + 2] - cameraPos.z) > 10) {
          this.fogPositions[idx + 2] = cameraPos.z + (Math.random() - 0.5) * 16;
        }
      }
      this.fogPosAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.scene.remove(this.rainMesh);
    this.scene.remove(this.snowMesh);
    this.scene.remove(this.fogMesh);
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries = [];
    this.materials = [];
    this.textures = [];
  }
}
