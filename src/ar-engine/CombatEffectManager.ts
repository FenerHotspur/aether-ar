import * as THREE from 'three';
import { AREntityInstance } from './AREntityFactory';

const _dirVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

interface BurstParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  velocity: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  isSpawnIn: boolean;
  spawnCenter: THREE.Vector3;
  orbitAngle: number;
  orbitRadius: number;
  active: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
  active: boolean;
}

interface FlashOrb {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
  active: boolean;
}

interface RailBeamFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

export class CombatEffectManager {
  private scene: THREE.Scene;
  private flashLight: THREE.PointLight;
  private flashLightTimer = 0;

  private particles: BurstParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private flashOrbs: FlashOrb[] = [];
  private railBeams: RailBeamFx[] = [];

  private shardGeo: THREE.TetrahedronGeometry;
  private spawnOrbGeo: THREE.OctahedronGeometry;
  private shockwaveGeo: THREE.RingGeometry;
  private flashOrbGeo: THREE.SphereGeometry;
  private railBeamGeo: THREE.CylinderGeometry;

  private shakeTrauma = 0;
  private recoilPitch = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.flashLight = new THREE.PointLight(0xf59e0b, 0, 16);
    this.flashLight.position.set(0, 0.35, -0.6);
    this.scene.add(this.flashLight);

    this.shardGeo = new THREE.TetrahedronGeometry(0.095, 0);
    this.spawnOrbGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.shockwaveGeo = new THREE.RingGeometry(0.74, 1.0, 36);
    this.flashOrbGeo = new THREE.SphereGeometry(0.45, 14, 10);
    this.railBeamGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 10, 1, true);

    // Pooled combat & spawn-in particles
    for (let i = 0; i < 96; i++) {
      const isSpawnSlot = i >= 64;
      const mat = new THREE.MeshStandardMaterial({
        color: isSpawnSlot ? 0x38bdf8 : 0xf59e0b,
        emissive: isSpawnSlot ? 0x06b6d4 : 0xd97706,
        emissiveIntensity: 1.35,
        metalness: 0.45,
        roughness: 0.2,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(
        isSpawnSlot ? this.spawnOrbGeo : this.shardGeo,
        mat,
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        velocity: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
        gravity: 8.5,
        isSpawnIn: isSpawnSlot,
        spawnCenter: new THREE.Vector3(),
        orbitAngle: 0,
        orbitRadius: 0.8,
        active: false,
      });
    }

    // Pooled expanding shockwave rings
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.45,
        maxScale: 2.2,
        active: false,
      });
    }

    // Pooled 3D impact / muzzle / spawn visual flash orbs
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.flashOrbGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.flashOrbs.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.16,
        maxScale: 1.4,
        active: false,
      });
    }

    // Pooled Railbeam laser streaks
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.railBeamGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.railBeams.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.24,
        active: false,
      });
    }
  }

  public addScreenShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  public addRecoil(pitchDelta: number): void {
    this.recoilPitch = Math.min(0.055, this.recoilPitch + pitchDelta);
  }

  public triggerFlash(
    pos: THREE.Vector3,
    colorHex: number,
    intensity = 3.0,
    orbScale = 1.2,
    duration = 0.14,
  ): void {
    this.flashLight.position.copy(pos);
    this.flashLight.color.setHex(colorHex);
    this.flashLight.intensity = intensity;
    this.flashLightTimer = Math.max(this.flashLightTimer, duration);

    const orb = this.flashOrbs.find((f) => !f.active);
    if (orb) {
      orb.active = true;
      orb.life = 0;
      orb.maxLife = duration;
      orb.maxScale = orbScale;
      orb.mat.color.setHex(colorHex);
      orb.mat.opacity = 0.85;
      orb.mesh.position.copy(pos);
      orb.mesh.scale.setScalar(0.35);
      orb.mesh.visible = true;
    }
  }

  public triggerEntityHitFlash(entity: AREntityInstance): void {
    entity.hitFlash = 1;
  }

  public triggerEnemyHitImpact(
    pos: THREE.Vector3,
    camera: THREE.Camera,
    isHeavyHit = false,
  ): void {
    const color = isHeavyHit ? 0x38bdf8 : 0xf59e0b;
    this.triggerFlash(
      pos,
      color,
      isHeavyHit ? 4.2 : 2.6,
      isHeavyHit ? 1.55 : 0.95,
      isHeavyHit ? 0.18 : 0.12,
    );
    this.spawnExplosionBurst(pos, isHeavyHit ? 10 : 5, color);
    this.addScreenShake(isHeavyHit ? 0.28 : 0.14);
    this.spawnShockwave(
      pos,
      color,
      isHeavyHit ? 1.5 : 0.85,
      0.26,
      false,
      camera,
    );
  }

  public triggerPlayerHitEffect(
    cameraPos: THREE.Vector3,
    severity: number,
  ): void {
    this.addScreenShake(Math.min(0.85, 0.45 + severity * 0.01));
    this.triggerFlash(cameraPos, 0xef4444, 4.5, 1.8, 0.22);
  }

  public spawnEnemySpawnIn(
    pos: THREE.Vector3,
    colorHex: number,
    camera: THREE.Camera,
  ): void {
    // 1. Expanding warp portal ring + brief spawn flash
    this.spawnShockwave(pos, colorHex, 1.5, 0.42, false, camera);
    this.triggerFlash(pos, colorHex, 2.8, 1.35, 0.22);

    // 2. Converging / rising spiral spawn-in particles
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active || !p.isSpawnIn) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.22;
      p.gravity = 0;
      p.spawnCenter.copy(pos);
      p.orbitAngle = (spawned / 14) * Math.PI * 2 + Math.random() * 0.4;
      p.orbitRadius = 0.85 + Math.random() * 0.55;

      p.mat.color.setHex(colorHex);
      p.mat.emissive.setHex(colorHex);
      p.mat.opacity = 1;

      const startY = pos.y - 0.65 + Math.random() * 1.3;
      p.mesh.position.set(
        pos.x + Math.cos(p.orbitAngle) * p.orbitRadius,
        startY,
        pos.z + Math.sin(p.orbitAngle) * p.orbitRadius,
      );
      p.velocity.set(0, 1.1 + Math.random() * 0.9, 0);
      p.rotSpeed.set(4, 7, 3);
      p.mesh.scale.setScalar(1.1);
      p.mesh.visible = true;

      spawned++;
      if (spawned >= 14) break;
    }
  }

  public spawnExplosionBurst(
    pos: THREE.Vector3,
    count = 14,
    colorHex = 0xf59e0b,
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active || p.isSpawnIn) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.48 + Math.random() * 0.34;
      p.gravity = 8.5;
      p.mat.color.setHex(colorHex);
      p.mat.emissive.setHex(colorHex);
      p.mat.opacity = 1;
      p.mesh.position.copy(pos);
      p.mesh.scale.setScalar(0.85 + Math.random() * 0.85);
      p.velocity.set(
        (Math.random() - 0.5) * 6.2,
        Math.random() * 3.8 + 0.6,
        (Math.random() - 0.5) * 6.2,
      );
      p.rotSpeed.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
      );
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  public spawnShockwave(
    pos: THREE.Vector3,
    colorHex: number,
    maxScale: number,
    maxLife: number,
    horizontal: boolean,
    camera?: THREE.Camera,
  ): void {
    const slot = this.shockwaves.find((s) => !s.active);
    if (!slot) return;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.maxScale = maxScale;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.92;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(0.18);

    if (horizontal) {
      slot.mesh.rotation.set(-Math.PI / 2, 0, 0);
    } else if (camera) {
      slot.mesh.lookAt(camera.position);
    }
    slot.mesh.visible = true;
  }

  public spawnRailBeam(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
  ): void {
    const slot = this.railBeams.find((b) => !b.active);
    if (!slot) return;

    const dist = start.distanceTo(end);
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.24;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.95;

    slot.mesh.position.copy(start).lerp(end, 0.5);
    slot.mesh.scale.set(1, dist, 1);
    _dirVec.copy(end).sub(start).normalize();
    slot.mesh.quaternion.setFromUnitVectors(_upVec, _dirVec);
    slot.mesh.visible = true;
  }

  public applyCameraShakeAndRecoil(
    camera: THREE.Camera,
    delta: number,
  ): void {
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, delta);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - delta * 2.1);

    const shakeMag = this.shakeTrauma * this.shakeTrauma;
    if (this.recoilPitch > 0.0002 || shakeMag > 0.0002) {
      const shakeRx = (Math.random() - 0.5) * shakeMag * 0.055;
      const shakeRy = (Math.random() - 0.5) * shakeMag * 0.055;
      const shakeRz = (Math.random() - 0.5) * shakeMag * 0.03;
      camera.rotation.x += this.recoilPitch + shakeRx;
      camera.rotation.y += shakeRy;
      camera.rotation.z += shakeRz;
    }
  }

  public update(delta: number): void {
    if (this.flashLightTimer > 0) {
      this.flashLightTimer -= delta;
      if (this.flashLightTimer <= 0) {
        this.flashLight.intensity = 0;
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += delta;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const t = p.life / p.maxLife;
      if (p.isSpawnIn) {
        // Spiral inward onto enemy spawn center
        p.orbitAngle += delta * 7.5;
        const radius = p.orbitRadius * (1 - t);
        p.mesh.position.x = p.spawnCenter.x + Math.cos(p.orbitAngle) * radius;
        p.mesh.position.z = p.spawnCenter.z + Math.sin(p.orbitAngle) * radius;
        p.mesh.position.y = THREE.MathUtils.lerp(
          p.mesh.position.y,
          p.spawnCenter.y,
          delta * 6,
        );
        p.mesh.rotation.x += p.rotSpeed.x * delta;
        p.mesh.rotation.y += p.rotSpeed.y * delta;
        p.mat.opacity = Math.max(0, 1 - t * 0.85);
        p.mesh.scale.setScalar(Math.max(0.15, (1 - t * 0.7) * 1.15));
      } else {
        p.velocity.y -= p.gravity * delta;
        p.mesh.position.addScaledVector(p.velocity, delta);
        p.mesh.rotation.x += p.rotSpeed.x * delta;
        p.mesh.rotation.y += p.rotSpeed.y * delta;
        const scale = Math.max(0.01, 1 - t);
        p.mesh.scale.setScalar(scale);
        p.mat.opacity = Math.max(0, 1 - t * 0.6);
      }
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += delta;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.2 + eased * sw.maxScale);
      sw.mat.opacity = Math.max(0, 0.9 * (1 - t));
    }

    for (const orb of this.flashOrbs) {
      if (!orb.active) continue;
      orb.life += delta;
      if (orb.life >= orb.maxLife) {
        orb.active = false;
        orb.mesh.visible = false;
        continue;
      }
      const t = orb.life / orb.maxLife;
      orb.mesh.scale.setScalar(0.35 + t * orb.maxScale);
      orb.mat.opacity = Math.max(0, 0.85 * (1 - t));
    }

    for (const b of this.railBeams) {
      if (!b.active) continue;
      b.life += delta;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const t = b.life / b.maxLife;
      b.mat.opacity = Math.max(0, 0.95 * (1 - t));
    }
  }

  public dispose(): void {
    this.scene.remove(this.flashLight);
    this.shardGeo.dispose();
    this.spawnOrbGeo.dispose();
    this.shockwaveGeo.dispose();
    this.flashOrbGeo.dispose();
    this.railBeamGeo.dispose();

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    }
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    }
    for (const orb of this.flashOrbs) {
      this.scene.remove(orb.mesh);
      orb.mat.dispose();
    }
    for (const b of this.railBeams) {
      this.scene.remove(b.mesh);
      b.mat.dispose();
    }

    this.particles = [];
    this.shockwaves = [];
    this.flashOrbs = [];
    this.railBeams = [];
  }
}
