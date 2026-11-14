import * as THREE from 'three';
import { AREntityKind, AR_ENTITY_CATALOG } from './types';

export interface ARAnimatedPart {
  object: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
  bobAmplitude?: number;
  bobSpeed?: number;
  baseY?: number;
  oscillateAmplitude?: number;
  oscillateBase?: number;
  oscillatePhase?: number;
}

export interface AREntityInstance {
  id: string;
  kind: AREntityKind;
  name: string;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  telegraphRing?: THREE.Mesh;
  hp: number;
  maxHp: number;
  points: number;
  grounded: boolean;
  uprightFacing?: boolean;
  animParts: ARAnimatedPart[];
  velocity: THREE.Vector3;
  spawnTime: number;
  hitFlash: number;
  turretCooldown: number;
  attackCooldown: number;
  telegraphTimer: number;
  stunTimer: number;
  orbitPhase: number;
  orbitRadius: number;
  basePosition: THREE.Vector3;
}

interface PbrEmissiveTextureSet {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

interface PbrTextureTriple {
  colorMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export class AREntityFactory {
  private contactShadowTex: THREE.CanvasTexture;
  private gridTex: THREE.CanvasTexture;
  private isSoftwareGl: boolean;
  private materialsToDispose: THREE.Material[] = [];
  private geometriesToDispose: THREE.BufferGeometry[] = [];
  private texturesToDispose: THREE.Texture[] = [];

  // Shared materials matching the photo's 4 iconic enemy rosters + base props
  private matDarkTitanium: THREE.MeshStandardMaterial;
  private matBrushedSteel: THREE.MeshPhysicalMaterial;
  private matMatteCeramic: THREE.MeshStandardMaterial;
  private matSwarmerChitin: THREE.MeshPhysicalMaterial;
  private matBrainCranium: THREE.MeshPhysicalMaterial;
  private matBrainTentacle: THREE.MeshPhysicalMaterial;
  private matStalkerBio: THREE.MeshPhysicalMaterial;
  private matShadowStalkerBio: THREE.MeshPhysicalMaterial;
  private matMoltenBrute: THREE.MeshPhysicalMaterial;

  // Emissive accent & bioluminescent materials
  private matToxicGreenGlow: THREE.MeshStandardMaterial;
  private matCyanBioGlow: THREE.MeshStandardMaterial;
  private matVioletPsionicGlow: THREE.MeshStandardMaterial;
  private matMagentaEyeGlow: THREE.MeshStandardMaterial;
  private matMoltenLavaGlow: THREE.MeshStandardMaterial;
  private matAmberAccent: THREE.MeshStandardMaterial;
  private matCyanCore: THREE.MeshStandardMaterial;
  private matEmeraldCore: THREE.MeshStandardMaterial;
  private matOpticalGlass: THREE.MeshPhysicalMaterial;

  constructor(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    this.contactShadowTex = this.buildRadialShadowTexture();
    this.gridTex = this.buildSpatialGridTexture(maxAniso);

    const armorMaps = this.buildArmorPbrMaps(maxAniso);
    const swarmerMaps = this.buildSwarmerChitinMaps(maxAniso);
    const brainMaps = this.buildBrainPbrMaps(maxAniso);
    const stalkerMaps = this.buildStalkerBioMaps(maxAniso);
    const bruteMaps = this.buildMoltenBruteMaps(maxAniso);

    this.texturesToDispose.push(
      this.contactShadowTex,
      this.gridTex,
      armorMaps.colorMap,
      armorMaps.normalMap,
      armorMaps.roughnessMap,
      swarmerMaps.colorMap,
      swarmerMaps.normalMap,
      swarmerMaps.roughnessMap,
      swarmerMaps.emissiveMap,
      brainMaps.colorMap,
      brainMaps.normalMap,
      brainMaps.roughnessMap,
      brainMaps.emissiveMap,
      stalkerMaps.colorMap,
      stalkerMaps.normalMap,
      stalkerMaps.roughnessMap,
      bruteMaps.colorMap,
      bruteMaps.normalMap,
      bruteMaps.roughnessMap,
      bruteMaps.emissiveMap,
    );

    this.matDarkTitanium = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      map: armorMaps.colorMap,
      normalMap: armorMaps.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: armorMaps.roughnessMap,
      metalness: 0.85,
      roughness: 0.42,
      envMapIntensity: 1.3,
    });

    this.matBrushedSteel = new THREE.MeshPhysicalMaterial({
      color: 0xbcc6d4,
      normalMap: armorMaps.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      metalness: 0.92,
      roughness: 0.22,
      anisotropy: 0.78,
      clearcoat: 0.25,
      envMapIntensity: 1.4,
    });

    this.matMatteCeramic = new THREE.MeshStandardMaterial({
      color: 0xd8dee6,
      map: armorMaps.colorMap,
      normalMap: armorMaps.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      metalness: 0.12,
      roughness: 0.68,
    });

    this.matSwarmerChitin = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: swarmerMaps.colorMap,
      normalMap: swarmerMaps.normalMap,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: swarmerMaps.roughnessMap,
      emissive: 0x4ade80,
      emissiveMap: swarmerMaps.emissiveMap,
      emissiveIntensity: 1.4,
      metalness: 0.35,
      roughness: 0.34,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.45,
    });

    this.matBrainCranium = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: brainMaps.colorMap,
      normalMap: brainMaps.normalMap,
      normalScale: new THREE.Vector2(2.2, 2.2),
      roughnessMap: brainMaps.roughnessMap,
      emissive: 0xc026d3,
      emissiveMap: brainMaps.emissiveMap,
      emissiveIntensity: 1.25,
      metalness: 0.08,
      roughness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xe879f9),
      envMapIntensity: 1.5,
    });

    this.matBrainTentacle = new THREE.MeshPhysicalMaterial({
      color: 0x7e22ce,
      normalMap: brainMaps.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: brainMaps.roughnessMap,
      emissive: 0x581c87,
      emissiveIntensity: 0.45,
      metalness: 0.1,
      roughness: 0.26,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    });

    this.matStalkerBio = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: stalkerMaps.colorMap,
      normalMap: stalkerMaps.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: stalkerMaps.roughnessMap,
      metalness: 0.48,
      roughness: 0.3,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      iridescence: isSoftwareGl ? 0 : 0.4,
      envMapIntensity: 1.55,
    });

    this.matShadowStalkerBio = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      map: stalkerMaps.colorMap,
      normalMap: stalkerMaps.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: stalkerMaps.roughnessMap,
      metalness: 0.58,
      roughness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.5,
    });

    this.matMoltenBrute = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bruteMaps.colorMap,
      normalMap: bruteMaps.normalMap,
      normalScale: new THREE.Vector2(2.1, 2.1),
      roughnessMap: bruteMaps.roughnessMap,
      emissive: 0xff3b1f,
      emissiveMap: bruteMaps.emissiveMap,
      emissiveIntensity: 1.85,
      metalness: 0.35,
      roughness: 0.46,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.35,
    });

    this.matToxicGreenGlow = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.1,
      metalness: 0.1,
      roughness: 0.15,
    });

    this.matCyanBioGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      metalness: 0.1,
      roughness: 0.14,
    });

    this.matVioletPsionicGlow = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xa855f7,
      emissiveIntensity: 2.1,
      metalness: 0.1,
      roughness: 0.15,
    });

    this.matMagentaEyeGlow = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xd946ef,
      emissiveIntensity: 2.4,
      metalness: 0.05,
      roughness: 0.12,
    });

    this.matMoltenLavaGlow = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xef4444,
      emissiveIntensity: 2.3,
      metalness: 0.15,
      roughness: 0.18,
    });

    this.matAmberAccent = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.0,
      metalness: 0.35,
      roughness: 0.24,
    });

    this.matCyanCore = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
      metalness: 0.15,
      roughness: 0.18,
    });

    this.matEmeraldCore = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      metalness: 0.2,
      roughness: 0.22,
    });

    this.matOpticalGlass = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.0,
      roughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.85,
      transparent: true,
      opacity: isSoftwareGl ? 0.35 : 1.0,
      ior: 1.52,
      thickness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    this.materialsToDispose.push(
      this.matDarkTitanium,
      this.matBrushedSteel,
      this.matMatteCeramic,
      this.matSwarmerChitin,
      this.matBrainCranium,
      this.matBrainTentacle,
      this.matStalkerBio,
      this.matShadowStalkerBio,
      this.matMoltenBrute,
      this.matToxicGreenGlow,
      this.matCyanBioGlow,
      this.matVioletPsionicGlow,
      this.matMagentaEyeGlow,
      this.matMoltenLavaGlow,
      this.matAmberAccent,
      this.matCyanCore,
      this.matEmeraldCore,
      this.matOpticalGlass,
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometriesToDispose.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materialsToDispose.push(mat);
    return mat;
  }

  private fbm3(x: number, y: number, z: number): number {
    let val = 0;
    let amp = 0.5;
    let freq = 1.0;
    for (let i = 0; i < 3; i++) {
      const s =
        Math.sin(x * freq * 3.1 + Math.cos(y * freq * 2.7)) *
        Math.cos(z * freq * 3.3 + Math.sin(x * freq * 1.9));
      val += s * amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return val;
  }

  private sculptGeometry<T extends THREE.BufferGeometry>(
    geo: T,
    deform: (x: number, y: number, z: number) => [number, number, number],
  ): T {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [nx, ny, nz] = deform(pos.getX(i), pos.getY(i), pos.getZ(i));
      pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return this.trackGeo(geo);
  }

  private heightCanvasToNormalTexture(
    heightCanvas: HTMLCanvasElement,
    strength: number,
    repeatX: number,
    repeatY: number,
    maxAniso: number,
  ): THREE.CanvasTexture {
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

    const nCanvas = document.createElement('canvas');
    nCanvas.width = w;
    nCanvas.height = h;
    const nCtx = nCanvas.getContext('2d')!;
    const dst = nCtx.createImageData(w, h);
    const out = dst.data;

    const sample = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return src[(wy * w + wx) * 4] / 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        const dX = tr + 2 * r + br - (tl + 2 * l + bl);
        const dY = bl + 2 * b + br - (tl + 2 * t + tr);

        let nx = -dX * strength;
        let ny = -dY * strength;
        let nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        const idx = (y * w + x) * 4;
        out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        out[idx + 3] = 255;
      }
    }
    nCtx.putImageData(dst, 0, 0);

    const tex = new THREE.CanvasTexture(nCanvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
  }

  private wrapTexture(
    canvas: HTMLCanvasElement,
    cs: THREE.ColorSpace,
    repX: number,
    repY: number,
    maxAniso: number,
  ): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = maxAniso;
    tex.colorSpace = cs;
    return tex;
  }

  private buildRadialShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildSpatialGridTexture(maxAniso: number): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    const step = size / 4;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.anisotropy = maxAniso;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildArmorPbrMaps(maxAniso: number): PbrTextureTriple {
    const size = 256;
    const cColor = document.createElement('canvas');
    const cHeight = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cColor.width = cHeight.width = cRough.width = size;
    cColor.height = cHeight.height = cRough.height = size;

    const ctxC = cColor.getContext('2d')!;
    const ctxH = cHeight.getContext('2d')!;
    const ctxR = cRough.getContext('2d')!;

    ctxC.fillStyle = '#c8cfd8';
    ctxC.fillRect(0, 0, size, size);
    ctxH.fillStyle = '#888888';
    ctxH.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#909090';
    ctxR.fillRect(0, 0, size, size);

    ctxC.strokeStyle = 'rgba(20, 26, 36, 0.7)';
    ctxC.lineWidth = 3;
    ctxC.strokeRect(2, 2, size - 4, size - 4);
    ctxH.strokeStyle = '#242424';
    ctxH.lineWidth = 4;
    ctxH.strokeRect(2, 2, size - 4, size - 4);

    return {
      colorMap: this.wrapTexture(cColor, THREE.SRGBColorSpace, 2, 2, maxAniso),
      normalMap: this.heightCanvasToNormalTexture(cHeight, 2.0, 2, 2, maxAniso),
      roughnessMap: this.wrapTexture(cRough, THREE.NoColorSpace, 2, 2, maxAniso),
    };
  }

  // Toxic-Green Spiked Arachnid Chitin Texture (for Swarmer)
  private buildSwarmerChitinMaps(maxAniso: number): PbrEmissiveTextureSet {
    const size = 512;
    const cColor = document.createElement('canvas');
    const cHeight = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    const cEmissive = document.createElement('canvas');
    cColor.width = cHeight.width = cRough.width = cEmissive.width = size;
    cColor.height = cHeight.height = cRough.height = cEmissive.height = size;

    const ctxC = cColor.getContext('2d')!;
    const ctxH = cHeight.getContext('2d')!;
    const ctxR = cRough.getContext('2d')!;
    const ctxE = cEmissive.getContext('2d')!;

    ctxC.fillStyle = '#1c2420';
    ctxC.fillRect(0, 0, size, size);
    ctxH.fillStyle = '#757575';
    ctxH.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#484848';
    ctxR.fillRect(0, 0, size, size);
    ctxE.fillStyle = '#000000';
    ctxE.fillRect(0, 0, size, size);

    // Chitin plate segments with glowing green acid fissures
    for (let y = 0; y < size; y += 64) {
      ctxC.fillStyle = '#26322b';
      ctxC.fillRect(0, y + 6, size, 52);

      ctxH.fillStyle = '#c8c8c8';
      ctxH.fillRect(0, y + 8, size, 48);

      // Glowing green crevice seam
      ctxC.fillStyle = '#4ade80';
      ctxC.fillRect(0, y, size, 4);
      ctxE.fillStyle = '#38d964';
      ctxE.fillRect(0, y, size, 5);
      ctxH.fillStyle = '#1f1f1f';
      ctxH.fillRect(0, y, size, 5);
      ctxR.fillStyle = '#1a1a1a';
      ctxR.fillRect(0, y, size, 6);
    }

    // Chitin pores & scale bumps
    for (let i = 0; i < 480; i++) {
      const px = (i * 151) % size;
      const py = (i * 257) % size;
      const r = 1.8 + (i % 4);
      ctxH.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#3a3a3a';
      ctxH.beginPath();
      ctxH.arc(px, py, r, 0, Math.PI * 2);
      ctxH.fill();
    }

    return {
      colorMap: this.wrapTexture(cColor, THREE.SRGBColorSpace, 2, 2, maxAniso),
      normalMap: this.heightCanvasToNormalTexture(cHeight, 3.0, 2, 2, maxAniso),
      roughnessMap: this.wrapTexture(cRough, THREE.NoColorSpace, 2, 2, maxAniso),
      emissiveMap: this.wrapTexture(cEmissive, THREE.SRGBColorSpace, 2, 2, maxAniso),
    };
  }

  // Convoluted Purple Cerebral Gyri/Sulci Brain Texture (for Brain-Octopus)
  private buildBrainPbrMaps(maxAniso: number): PbrEmissiveTextureSet {
    const size = 512;
    const cColor = document.createElement('canvas');
    const cHeight = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    const cEmissive = document.createElement('canvas');
    cColor.width = cHeight.width = cRough.width = cEmissive.width = size;
    cColor.height = cHeight.height = cRough.height = cEmissive.height = size;

    const ctxC = cColor.getContext('2d')!;
    const ctxH = cHeight.getContext('2d')!;
    const ctxR = cRough.getContext('2d')!;
    const ctxE = cEmissive.getContext('2d')!;

    ctxC.fillStyle = '#6d28d9';
    ctxC.fillRect(0, 0, size, size);
    ctxH.fillStyle = '#303030';
    ctxH.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#242424';
    ctxR.fillRect(0, 0, size, size);
    ctxE.fillStyle = '#6b21a8';
    ctxE.fillRect(0, 0, size, size);

    // Draw thick meandering brain gyri coils
    ctxC.lineCap = 'round';
    ctxH.lineCap = 'round';
    ctxE.lineCap = 'round';

    for (let i = 0; i < 64; i++) {
      let x = (i * 97) % size;
      let y = (i * 149) % size;

      // Glowing deep sulcus outline
      ctxE.strokeStyle = '#e879f9';
      ctxE.lineWidth = 24;
      ctxC.strokeStyle = '#4c1d95';
      ctxC.lineWidth = 24;
      ctxH.strokeStyle = '#181818';
      ctxH.lineWidth = 24;

      const pts: [number, number][] = [[x, y]];
      for (let s = 0; s < 5; s++) {
        x += Math.cos(i * 1.3 + s * 1.1) * 38;
        y += Math.sin(i * 0.9 + s * 1.4) * 38;
        pts.push([x, y]);
      }

      const drawPath = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) {
          ctx.lineTo(pts[k][0], pts[k][1]);
        }
        ctx.stroke();
      };

      drawPath(ctxE);
      drawPath(ctxC);
      drawPath(ctxH);

      // Raised fleshy brain gyrus ridge
      ctxC.strokeStyle = '#a855f7';
      ctxC.lineWidth = 15;
      drawPath(ctxC);

      ctxC.strokeStyle = '#d8b4fe';
      ctxC.lineWidth = 7;
      drawPath(ctxC);

      ctxH.strokeStyle = '#ececec';
      ctxH.lineWidth = 14;
      drawPath(ctxH);

      ctxE.strokeStyle = '#2e1065';
      ctxE.lineWidth = 10;
      drawPath(ctxE);
    }

    return {
      colorMap: this.wrapTexture(cColor, THREE.SRGBColorSpace, 2, 2, maxAniso),
      normalMap: this.heightCanvasToNormalTexture(cHeight, 3.6, 2, 2, maxAniso),
      roughnessMap: this.wrapTexture(cRough, THREE.NoColorSpace, 2, 2, maxAniso),
      emissiveMap: this.wrapTexture(cEmissive, THREE.SRGBColorSpace, 2, 2, maxAniso),
    };
  }

  // Sleek Cobalt Metallic Bio-Muscle Texture (for Stalker)
  private buildStalkerBioMaps(maxAniso: number): PbrTextureTriple {
    const size = 512;
    const cColor = document.createElement('canvas');
    const cHeight = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cColor.width = cHeight.width = cRough.width = size;
    cColor.height = cHeight.height = cRough.height = size;

    const ctxC = cColor.getContext('2d')!;
    const ctxH = cHeight.getContext('2d')!;
    const ctxR = cRough.getContext('2d')!;

    ctxC.fillStyle = '#334e6e';
    ctxC.fillRect(0, 0, size, size);
    ctxH.fillStyle = '#7c7c7c';
    ctxH.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#3c3c3c';
    ctxR.fillRect(0, 0, size, size);

    // Striated sinew muscle fibers & biomechanical exoskeleton seams
    for (let y = 0; y < size; y += 6) {
      const wave = Math.sin(y * 0.06) * 18;
      ctxC.strokeStyle =
        y % 18 === 0 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(125, 211, 252, 0.14)';
      ctxC.lineWidth = y % 18 === 0 ? 3 : 1.5;
      ctxC.beginPath();
      ctxC.moveTo(0, y);
      ctxC.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
      ctxC.stroke();

      ctxH.strokeStyle = y % 18 === 0 ? '#303030' : '#c8c8c8';
      ctxH.lineWidth = 2.5;
      ctxH.beginPath();
      ctxH.moveTo(0, y);
      ctxH.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
      ctxH.stroke();
    }

    return {
      colorMap: this.wrapTexture(cColor, THREE.SRGBColorSpace, 2, 2, maxAniso),
      normalMap: this.heightCanvasToNormalTexture(cHeight, 2.8, 2, 2, maxAniso),
      roughnessMap: this.wrapTexture(cRough, THREE.NoColorSpace, 2, 2, maxAniso),
    };
  }

  // Molten Lava Fissures & Cracked Obsidian Armor (for 4-Armed Brute)
  private buildMoltenBruteMaps(maxAniso: number): PbrEmissiveTextureSet {
    const size = 512;
    const cColor = document.createElement('canvas');
    const cHeight = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    const cEmissive = document.createElement('canvas');
    cColor.width = cHeight.width = cRough.width = cEmissive.width = size;
    cColor.height = cHeight.height = cRough.height = cEmissive.height = size;

    const ctxC = cColor.getContext('2d')!;
    const ctxH = cHeight.getContext('2d')!;
    const ctxR = cRough.getContext('2d')!;
    const ctxE = cEmissive.getContext('2d')!;

    ctxC.fillStyle = '#25272e';
    ctxC.fillRect(0, 0, size, size);
    ctxH.fillStyle = '#909090';
    ctxH.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#6a6a6a';
    ctxR.fillRect(0, 0, size, size);
    ctxE.fillStyle = '#000000';
    ctxE.fillRect(0, 0, size, size);

    // Rough rock-armor pitting
    for (let i = 0; i < 600; i++) {
      const px = (i * 173) % size;
      const py = (i * 239) % size;
      const r = 2 + (i % 5);
      ctxC.fillStyle = i % 2 === 0 ? '#1b1d22' : '#353842';
      ctxC.beginPath();
      ctxC.arc(px, py, r, 0, Math.PI * 2);
      ctxC.fill();
      ctxH.fillStyle = i % 2 === 0 ? '#505050' : '#bcbcbc';
      ctxH.beginPath();
      ctxH.arc(px, py, r, 0, Math.PI * 2);
      ctxH.fill();
    }

    // Branching glowing magma cracks across armor & muscles
    ctxC.lineCap = 'round';
    ctxE.lineCap = 'round';
    ctxH.lineCap = 'round';
    for (let v = 0; v < 28; v++) {
      let vx = (v * 97) % size;
      let vy = (v * 131) % size;
      const pts: [number, number][] = [[vx, vy]];
      for (let s = 0; s < 6; s++) {
        vx += Math.cos(v * 1.4 + s * 0.9) * 32;
        vy += Math.sin(v * 0.8 + s * 1.2) * 32;
        pts.push([vx, vy]);
      }

      const strokePts = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      };

      ctxH.strokeStyle = '#141414';
      ctxH.lineWidth = 6;
      strokePts(ctxH);

      ctxC.strokeStyle = '#ef4444';
      ctxC.lineWidth = 4.5;
      strokePts(ctxC);

      ctxE.strokeStyle = '#ff4500';
      ctxE.lineWidth = 5.5;
      strokePts(ctxE);

      ctxE.strokeStyle = '#fed7aa';
      ctxE.lineWidth = 2;
      strokePts(ctxE);

      ctxR.strokeStyle = '#181818';
      ctxR.lineWidth = 5;
      strokePts(ctxR);
    }

    return {
      colorMap: this.wrapTexture(cColor, THREE.SRGBColorSpace, 2, 2, maxAniso),
      normalMap: this.heightCanvasToNormalTexture(cHeight, 3.4, 2, 2, maxAniso),
      roughnessMap: this.wrapTexture(cRough, THREE.NoColorSpace, 2, 2, maxAniso),
      emissiveMap: this.wrapTexture(cEmissive, THREE.SRGBColorSpace, 2, 2, maxAniso),
    };
  }

  // Crisp glowing AR holographic ground ring under each enemy (matching uploaded photo)
  private attachARTargetRing(
    group: THREE.Group,
    radius: number,
    yOffset: number,
    accentHex: number,
    animParts: ARAnimatedPart[],
  ): void {
    const ringGroup = new THREE.Group();
    ringGroup.position.y = yOffset;

    const outerGeo = this.trackGeo(
      new THREE.RingGeometry(radius * 0.86, radius * 0.95, 42),
    );
    const outerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    );
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.rotation.x = -Math.PI / 2;
    ringGroup.add(outer);

    const innerGeo = this.trackGeo(
      new THREE.RingGeometry(radius * 0.62, radius * 0.68, 36),
    );
    const innerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.rotation.x = -Math.PI / 2;
    ringGroup.add(inner);

    // 4 segmented arc brackets spinning slowly
    const arcGroup = new THREE.Group();
    const arcGeo = this.trackGeo(
      new THREE.RingGeometry(radius * 0.99, radius * 1.06, 12, 1, 0, Math.PI * 0.34),
    );
    const arcMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(arcGeo, arcMat);
      arc.rotation.x = -Math.PI / 2;
      arc.rotation.z = (i * Math.PI) / 2;
      arcGroup.add(arc);
    }
    ringGroup.add(arcGroup);
    animParts.push({ object: arcGroup, axis: 'y', speed: 0.85 });

    group.add(ringGroup);
  }

  public createContactShadow(radius: number): THREE.Mesh {
    const geo = this.trackGeo(new THREE.PlaneGeometry(radius * 2, radius * 2));
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.015;
    mesh.renderOrder = 1;
    return mesh;
  }

  public createSpatialGridPlane(floorY: number): THREE.Mesh {
    const geo = this.trackGeo(new THREE.PlaneGeometry(24, 24));
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.gridTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const plane = new THREE.Mesh(geo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = floorY;
    plane.receiveShadow = false;
    plane.renderOrder = 0;
    return plane;
  }

  public createSpatialReticle(): THREE.Group {
    const group = new THREE.Group();

    const outerRingGeo = this.trackGeo(new THREE.RingGeometry(0.19, 0.22, 32));
    const outerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.025;
    group.add(outerRing);

    const innerRingGeo = this.trackGeo(new THREE.RingGeometry(0.06, 0.078, 24));
    const innerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    const innerRing = new THREE.Mesh(innerRingGeo, innerMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.028;
    group.add(innerRing);

    const tickGeo = this.trackGeo(new THREE.PlaneGeometry(0.022, 0.09));
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(tickGeo, outerMat);
      tick.rotation.x = -Math.PI / 2;
      const angle = (i * Math.PI) / 2;
      tick.rotation.z = angle;
      tick.position.set(
        Math.sin(angle) * 0.27,
        0.026,
        Math.cos(angle) * 0.27,
      );
      group.add(tick);
    }

    return group;
  }

  private attachHitProxy(
    group: THREE.Group,
    radius: number,
    centerY: number,
    entityId: string,
  ): THREE.Mesh {
    const proxyGeo = this.trackGeo(new THREE.SphereGeometry(radius, 12, 10));
    const proxyMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        visible: false,
      }),
    );
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.position.y = centerY;
    proxy.layers.set(1);
    proxy.userData.entityId = entityId;
    group.add(proxy);
    return proxy;
  }

  private buildTube(
    points: THREE.Vector3[],
    radius: number,
    tubularSegments: number,
    radialSegments: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = this.trackGeo(
      new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !this.isSoftwareGl;
    return mesh;
  }

  // 1. LVL 5 SWARMER (Bottom-left of photo: Toxic-Green Spiked Arachnid Chitin Monster)
  private buildSwarmerArachnid(
    group: THREE.Group,
    animParts: ARAnimatedPart[],
  ): { hitRadius: number; hitCenterY: number } {
    const bodyRoot = new THREE.Group();
    bodyRoot.position.y = -0.08;
    group.add(bodyRoot);

    // Sculpted spiked carapace thorax & abdomen
    const thoraxGeo = this.sculptGeometry(
      new THREE.SphereGeometry(0.24, 24, 18),
      (x, y, z) => {
        const taper = z < 0 ? 1.15 : 0.88;
        const ridge = y > 0.04 ? Math.exp(-Math.pow(x * 10, 2)) * 0.04 : 0;
        const n = this.fbm3(x * 10, y * 10, z * 10) * 0.015;
        return [x * taper + n, y * 0.72 + ridge + n, z * 1.45 + n];
      },
    );
    const thorax = new THREE.Mesh(thoraxGeo, this.matSwarmerChitin);
    thorax.castShadow = !this.isSoftwareGl;
    bodyRoot.add(thorax);

    // Dorsal spiked chitin crown plates & tail crest
    const dorsalSpikeGeo = this.trackGeo(new THREE.ConeGeometry(0.055, 0.24, 5));
    const spikeConfigs = [
      { x: 0, y: 0.2, z: -0.05, rx: -0.55, rz: 0, s: 1.2 },
      { x: -0.1, y: 0.17, z: 0.02, rx: -0.45, rz: 0.35, s: 1.0 },
      { x: 0.1, y: 0.17, z: 0.02, rx: -0.45, rz: -0.35, s: 1.0 },
      { x: 0, y: 0.19, z: -0.22, rx: -0.75, rz: 0, s: 1.05 },
      { x: -0.09, y: 0.15, z: -0.18, rx: -0.65, rz: 0.38, s: 0.85 },
      { x: 0.09, y: 0.15, z: -0.18, rx: -0.65, rz: -0.38, s: 0.85 },
    ];
    for (const sc of spikeConfigs) {
      const sp = new THREE.Mesh(dorsalSpikeGeo, this.matSwarmerChitin);
      sp.position.set(sc.x, sc.y, sc.z);
      sp.rotation.set(sc.rx, 0, sc.rz);
      sp.scale.setScalar(sc.s);
      bodyRoot.add(sp);
    }

    // Fierce horned insectoid head + glowing toxic-green eyes & vents
    const headGroup = new THREE.Group();
    headGroup.position.set(0, -0.02, 0.28);

    const headGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.135, 1));
    headGeo.scale(1.05, 0.85, 1.15);
    const head = new THREE.Mesh(headGeo, this.matSwarmerChitin);
    headGroup.add(head);

    // Glowing toxic green slit eyes
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.028, 10, 8));
    [-0.062, 0.062].forEach((ex, idx) => {
      const eye = new THREE.Mesh(eyeGeo, this.matToxicGreenGlow);
      eye.scale.set(1.3, 0.65, 0.8);
      eye.position.set(ex, 0.02, 0.11);
      eye.rotation.z = idx === 0 ? -0.3 : 0.3;
      headGroup.add(eye);
    });

    // Twin curved scissor mandibles snapping rapidly
    [-1, 1].forEach((side, idx) => {
      const mandiblePivot = new THREE.Group();
      mandiblePivot.position.set(side * 0.08, -0.05, 0.1);

      const pincer = this.buildTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.08, -0.02, 0.12),
          new THREE.Vector3(side * 0.02, -0.03, 0.24),
        ],
        0.022,
        8,
        6,
        this.matToxicGreenGlow,
      );
      mandiblePivot.add(pincer);
      headGroup.add(mandiblePivot);
      animParts.push({
        object: mandiblePivot,
        axis: 'y',
        speed: 7.5,
        oscillateAmplitude: 0.28,
        oscillateBase: side * -0.1,
        oscillatePhase: idx === 0 ? 0 : Math.PI,
      });
    });

    bodyRoot.add(headGroup);
    animParts.push({
      object: bodyRoot,
      axis: 'x',
      speed: 5.5,
      bobAmplitude: 0.035,
      bobSpeed: 6.5,
      baseY: -0.08,
    });

    // 6 Articulated multi-jointed arachnid spider legs with glowing green joints/claws
    const femurGeo = this.trackGeo(new THREE.CylinderGeometry(0.024, 0.03, 0.28, 8));
    const tibiaGeo = this.trackGeo(new THREE.ConeGeometry(0.026, 0.36, 6));
    const jointGeo = this.trackGeo(new THREE.SphereGeometry(0.032, 8, 8));

    const legAngles = [0.65, 0.0, -0.68]; // front, middle, back per side
    [-1, 1].forEach((side) => {
      legAngles.forEach((yaw, legIdx) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.18, -0.02, 0.12 - legIdx * 0.15);
        legPivot.rotation.y = side * -yaw;

        // Femur arching up and outward
        const femur = new THREE.Mesh(femurGeo, this.matSwarmerChitin);
        femur.position.set(side * 0.13, 0.08, 0);
        femur.rotation.z = side * -0.95;
        legPivot.add(femur);

        // Glowing green knee joint
        const knee = new THREE.Mesh(jointGeo, this.matToxicGreenGlow);
        knee.position.set(side * 0.25, 0.15, 0);
        legPivot.add(knee);

        // Long sharp claw tibia reaching down to floor
        const tibia = new THREE.Mesh(tibiaGeo, this.matSwarmerChitin);
        tibia.position.set(side * 0.32, -0.06, 0);
        tibia.rotation.z = side * 2.75;
        legPivot.add(tibia);

        const tip = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(0.015, 0.12, 5)),
          this.matToxicGreenGlow,
        );
        tip.position.set(side * 0.38, -0.23, 0);
        tip.rotation.z = side * 2.85;
        legPivot.add(tip);

        bodyRoot.add(legPivot);
        animParts.push({
          object: legPivot,
          axis: 'y',
          speed: 9.5,
          oscillateAmplitude: 0.28,
          oscillateBase: side * -yaw,
          oscillatePhase: (legIdx % 2 === 0 ? 0 : Math.PI) + (side > 0 ? Math.PI : 0),
        });
      });
    });

    this.attachARTargetRing(group, 0.62, -0.34, 0x4ade80, animParts);
    return { hitRadius: 0.62, hitCenterY: -0.04 };
  }

  // 2. FLOATING BRAIN-OCTOPUS (Top-center of photo: Violet Convoluted Brain & 8 Tentacles)
  private buildPsionicBrainOctopus(
    group: THREE.Group,
    animParts: ARAnimatedPart[],
  ): { hitRadius: number; hitCenterY: number } {
    // Sculpted two-hemisphere convoluted cerebral brain dome
    const brainGeo = this.sculptGeometry(
      new THREE.SphereGeometry(0.36, 40, 28),
      (x, y, z) => {
        const lobeSplit = Math.exp(-Math.pow(x * 16, 2)) * 0.045;
        const gyri =
          Math.sin(x * 26 + Math.cos(z * 22)) *
          Math.cos(y * 24 + Math.sin(x * 18)) *
          0.022;
        const lowerTaper = y < 0 ? 0.72 + (y + 0.36) * 0.45 : 1.05;
        return [
          x * 1.04 * lowerTaper + Math.sign(x) * 0.012,
          y * 0.92 - lobeSplit + gyri,
          z * 1.12 + gyri,
        ];
      },
    );
    const brain = new THREE.Mesh(brainGeo, this.matBrainCranium);
    brain.position.y = 0.22;
    brain.castShadow = !this.isSoftwareGl;
    group.add(brain);

    // Lower armored cephalon face & fierce magenta eyes
    const faceGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.13, 0.22, 12));
    const face = new THREE.Mesh(faceGeo, this.matBrainTentacle);
    face.position.set(0, -0.04, 0.04);
    group.add(face);

    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.048, 12, 10));
    [-0.095, 0.095].forEach((ex, idx) => {
      const eye = new THREE.Mesh(eyeGeo, this.matMagentaEyeGlow);
      eye.scale.set(1.25, 0.65, 0.9);
      eye.position.set(ex, 0.0, 0.19);
      eye.rotation.z = idx === 0 ? -0.32 : 0.32;
      group.add(eye);
    });

    // Luminous psionic aura halo behind cranium (matching photo's purple ring!)
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.16, -0.06);

    const haloGeo = this.trackGeo(new THREE.TorusGeometry(0.54, 0.022, 10, 44));
    const halo = new THREE.Mesh(haloGeo, this.matVioletPsionicGlow);
    haloGroup.add(halo);

    const innerHaloGeo = this.trackGeo(new THREE.TorusGeometry(0.45, 0.012, 8, 36));
    const innerHalo = new THREE.Mesh(innerHaloGeo, this.matMagentaEyeGlow);
    haloGroup.add(innerHalo);

    group.add(haloGroup);
    animParts.push({ object: haloGroup, axis: 'z', speed: 1.6 });

    // 8 Thick undulating S-curved purple tentacles with glowing tips
    const tipGeo = this.trackGeo(new THREE.SphereGeometry(0.028, 8, 8));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      const pivot = new THREE.Group();
      pivot.position.set(Math.sin(a) * 0.14, -0.1, Math.cos(a) * 0.14);
      pivot.rotation.y = a;

      const curlOut = 0.22 + (i % 2) * 0.12;
      const len = 0.65 + (i % 3) * 0.1;
      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.04, -len * 0.32, curlOut),
        new THREE.Vector3(-0.05, -len * 0.68, curlOut * 0.45),
        new THREE.Vector3(0.03, -len, curlOut * 1.1),
      ];
      const tentacle = this.buildTube(pts, 0.042, 16, 8, this.matBrainTentacle);
      pivot.add(tentacle);

      const tip = new THREE.Mesh(tipGeo, this.matMagentaEyeGlow);
      tip.position.copy(pts[3]);
      pivot.add(tip);

      group.add(pivot);
      animParts.push({
        object: pivot,
        axis: 'x',
        speed: 3.6 + (i % 3) * 0.5,
        oscillateAmplitude: 0.28,
        oscillateBase: 0.08,
        oscillatePhase: i * 0.8,
      });
    }

    this.attachARTargetRing(group, 0.56, -0.95, 0xc084fc, animParts);
    return { hitRadius: 0.82, hitCenterY: 0.02 };
  }

  // 3. LVL 15 STALKER (Middle-right of photo: Cobalt-Blue Bioluminescent Alien Stalker)
  private buildBioluminescentStalker(
    group: THREE.Group,
    animParts: ARAnimatedPart[],
    variant: 'cobalt' | 'shadow' = 'cobalt',
  ): { hitRadius: number; hitCenterY: number } {
    const bodyMat =
      variant === 'cobalt' ? this.matStalkerBio : this.matShadowStalkerBio;
    const glowMat =
      variant === 'cobalt' ? this.matCyanBioGlow : this.matVioletPsionicGlow;
    const ringColor = variant === 'cobalt' ? 0x38bdf8 : 0xa855f7;

    const rootBody = new THREE.Group();
    rootBody.position.y = -0.08;
    group.add(rootBody);

    // Slender athletic pelvis
    const pelvisGeo = this.trackGeo(new THREE.SphereGeometry(0.115, 14, 10));
    const pelvis = new THREE.Mesh(pelvisGeo, bodyMat);
    pelvis.scale.set(1.05, 0.85, 0.9);
    rootBody.add(pelvis);

    // Hunched lean muscular torso
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.06, 0.01);
    torsoGroup.rotation.x = 0.28;
    rootBody.add(torsoGroup);

    const torsoGeo = this.sculptGeometry(
      new THREE.CylinderGeometry(0.15, 0.095, 0.44, 22, 14),
      (x, y, z) => {
        const ny = y / 0.22;
        const flare = ny > 0 ? 1 + ny * 0.22 : 1;
        const rib = z > 0 && ny > -0.4 ? Math.sin(ny * 20) * 0.008 : 0;
        return [x * flare * 1.1, y, z * flare * 0.78 + rib];
      },
    );
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 0.22;
    torso.castShadow = !this.isSoftwareGl;
    torsoGroup.add(torso);

    // 6 Curved sharp dorsal spine quills glowing at tips (matching photo!)
    const quillGeo = this.trackGeo(new THREE.ConeGeometry(0.022, 0.22, 5));
    for (let q = 0; q < 6; q++) {
      const qy = 0.14 + q * 0.056;
      const quill = new THREE.Mesh(quillGeo, glowMat);
      quill.position.set(0, qy, -0.14);
      quill.rotation.x = -0.85 - q * 0.08;
      torsoGroup.add(quill);
    }

    // Sleek elongated swept-back alien skull + twin glowing cyan antennae!
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.5, 0.07);
    headGroup.rotation.x = -0.25;

    const craniumGeo = this.sculptGeometry(
      new THREE.SphereGeometry(0.115, 28, 20),
      (x, y, z) => {
        const nz = z / 0.115;
        const elongZ = nz < 0 ? z * 3.1 : z * 1.45;
        const crest = y > 0.03 ? Math.exp(-Math.pow(x * 20, 2)) * 0.024 : 0;
        return [x * 0.8, y * 0.92 + crest, elongZ];
      },
    );
    const cranium = new THREE.Mesh(craniumGeo, bodyMat);
    cranium.position.set(0, 0.04, 0.02);
    cranium.rotation.x = -0.18;
    cranium.castShadow = !this.isSoftwareGl;
    headGroup.add(cranium);

    // Bright glowing cyan/violet eyes
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
    [-0.044, 0.044].forEach((ex, idx) => {
      const eye = new THREE.Mesh(eyeGeo, glowMat);
      eye.scale.set(1.3, 0.65, 0.9);
      eye.position.set(ex, 0.015, 0.13);
      eye.rotation.z = idx === 0 ? -0.3 : 0.3;
      headGroup.add(eye);
    });

    // Twin curved glowing bioluminescent forehead antennae filaments
    [-0.045, 0.045].forEach((ax) => {
      const ant = this.buildTube(
        [
          new THREE.Vector3(ax, 0.08, 0.08),
          new THREE.Vector3(ax * 1.8, 0.24, -0.02),
          new THREE.Vector3(ax * 2.2, 0.3, -0.2),
        ],
        0.01,
        10,
        6,
        glowMat,
      );
      headGroup.add(ant);
    });

    torsoGroup.add(headGroup);
    animParts.push({
      object: headGroup,
      axis: 'y',
      speed: 2.2,
      oscillateAmplitude: 0.16,
      oscillateBase: 0,
    });
    animParts.push({
      object: torsoGroup,
      axis: 'x',
      speed: 4.0,
      oscillateAmplitude: 0.06,
      oscillateBase: 0.28,
    });

    // Long slender arms with sharp elbow fins & 3 long clawed fingers
    const armSegGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.024, 0.28, 10));
    const finGeo = this.trackGeo(new THREE.ConeGeometry(0.022, 0.14, 4));
    const clawGeo = this.trackGeo(new THREE.ConeGeometry(0.011, 0.15, 4));

    [-1, 1].forEach((side, idx) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.18, 0.39, 0.02);

      const upper = new THREE.Mesh(armSegGeo, bodyMat);
      upper.position.set(side * 0.025, -0.12, 0.02);
      upper.rotation.z = side * 0.16;
      upper.rotation.x = -0.25;
      shoulder.add(upper);

      const elbowFin = new THREE.Mesh(finGeo, bodyMat);
      elbowFin.position.set(side * 0.05, -0.22, -0.04);
      elbowFin.rotation.x = -2.1;
      shoulder.add(elbowFin);

      const fore = new THREE.Mesh(armSegGeo, bodyMat);
      fore.position.set(side * 0.045, -0.32, 0.12);
      fore.rotation.x = -0.85;
      shoulder.add(fore);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(clawGeo, bodyMat);
        claw.position.set(side * 0.05 + c * 0.02, -0.44, 0.24);
        claw.rotation.x = Math.PI * 0.72;
        shoulder.add(claw);
      }

      torsoGroup.add(shoulder);
      animParts.push({
        object: shoulder,
        axis: 'x',
        speed: variant === 'shadow' ? 7.6 : 5.4,
        oscillateAmplitude: 0.42,
        oscillateBase: -0.15,
        oscillatePhase: idx === 0 ? 0 : Math.PI,
      });
    });

    // Digitigrade muscular legs with 3-toed talon feet
    const thighGeo = this.trackGeo(new THREE.CylinderGeometry(0.058, 0.042, 0.28, 12));
    const shinGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.024, 0.32, 10));

    [-1, 1].forEach((side, idx) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, -0.02, 0);

      const thigh = new THREE.Mesh(thighGeo, bodyMat);
      thigh.position.set(0, -0.13, 0.05);
      thigh.rotation.x = -0.42;
      hip.add(thigh);

      const shin = new THREE.Mesh(shinGeo, bodyMat);
      shin.position.set(0, -0.37, 0.02);
      shin.rotation.x = 0.42;
      hip.add(shin);

      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(clawGeo, bodyMat);
        toe.position.set(t * 0.032, -0.54, 0.08);
        toe.rotation.x = Math.PI / 2.2;
        hip.add(toe);
      }

      rootBody.add(hip);
      animParts.push({
        object: hip,
        axis: 'x',
        speed: variant === 'shadow' ? 7.6 : 5.4,
        oscillateAmplitude: 0.46,
        oscillateBase: 0,
        oscillatePhase: idx === 0 ? Math.PI : 0,
      });
    });

    this.attachARTargetRing(group, 0.66, -0.66, ringColor, animParts);
    return { hitRadius: 0.74, hitCenterY: -0.02 };
  }

  // 4. LVL 15 BRUTE (Right of photo: Massive 4-Armed Molten-Veined Obsidian Colossus)
  private buildFourArmedMoltenBrute(
    group: THREE.Group,
    animParts: ARAnimatedPart[],
    isTitanBoss = true,
  ): { hitRadius: number; hitCenterY: number } {
    const scaleFactor = isTitanBoss ? 1.08 : 0.88;
    const rootBody = new THREE.Group();
    rootBody.position.y = -0.1;
    rootBody.scale.setScalar(scaleFactor);
    group.add(rootBody);

    // Muscular armored pelvis
    const pelvisGeo = this.trackGeo(new THREE.SphereGeometry(0.22, 18, 12));
    const pelvis = new THREE.Mesh(pelvisGeo, this.matMoltenBrute);
    pelvis.scale.set(1.25, 0.85, 0.95);
    pelvis.castShadow = !this.isSoftwareGl;
    rootBody.add(pelvis);

    // Massive hunched muscular obsidian torso with glowing molten chest fissures
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.1, 0);
    torsoGroup.rotation.x = 0.12;
    rootBody.add(torsoGroup);

    const torsoGeo = this.sculptGeometry(
      new THREE.CylinderGeometry(0.34, 0.2, 0.56, 28, 16),
      (x, y, z) => {
        const ny = y / 0.28;
        const pec = z > 0 && ny > 0.1 ? Math.sin(Math.abs(x) * 14) * 0.025 : 0;
        const n = this.fbm3(x * 8, y * 8, z * 8) * 0.018;
        return [x * 1.18 + n, y + n, z * 0.88 + pec + n];
      },
    );
    const torso = new THREE.Mesh(torsoGeo, this.matMoltenBrute);
    torso.position.y = 0.3;
    torso.castShadow = !this.isSoftwareGl;
    torsoGroup.add(torso);

    // Glowing Y-shaped molten lava chest fissure (signature detail in photo!)
    const lavaVeinLeft = this.buildTube(
      [
        new THREE.Vector3(0, 0.22, 0.25),
        new THREE.Vector3(-0.04, 0.34, 0.28),
        new THREE.Vector3(-0.18, 0.44, 0.24),
      ],
      0.016,
      8,
      6,
      this.matMoltenLavaGlow,
    );
    const lavaVeinRight = this.buildTube(
      [
        new THREE.Vector3(0, 0.22, 0.25),
        new THREE.Vector3(0.04, 0.34, 0.28),
        new THREE.Vector3(0.18, 0.44, 0.24),
      ],
      0.016,
      8,
      6,
      this.matMoltenLavaGlow,
    );
    torsoGroup.add(lavaVeinLeft, lavaVeinRight);

    // Fierce tucked horned Brute skull head with glowing red slit eyes & jagged jaw
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.56, 0.16);

    const headGeo = this.sculptGeometry(
      new THREE.SphereGeometry(0.16, 22, 16),
      (x, y, z) => {
        const brow = z > 0.04 && y > 0.02 ? 0.03 : 0;
        const n = this.fbm3(x * 12, y * 12, z * 12) * 0.01;
        return [x * 0.92 + n, y * 1.08 + n, z * 1.08 + brow + n];
      },
    );
    const head = new THREE.Mesh(headGeo, this.matMoltenBrute);
    headGroup.add(head);

    const eyeGeo = this.trackGeo(new THREE.BoxGeometry(0.042, 0.016, 0.03));
    [-0.055, 0.055].forEach((ex, idx) => {
      const eye = new THREE.Mesh(eyeGeo, this.matMoltenLavaGlow);
      eye.position.set(ex, 0.02, 0.155);
      eye.rotation.z = idx === 0 ? -0.28 : 0.28;
      headGroup.add(eye);
    });

    torsoGroup.add(headGroup);
    animParts.push({
      object: headGroup,
      axis: 'y',
      speed: 1.5,
      oscillateAmplitude: 0.14,
      oscillateBase: 0,
    });
    animParts.push({
      object: torsoGroup,
      axis: 'x',
      speed: 2.5,
      oscillateAmplitude: 0.05,
      oscillateBase: 0.12,
    });

    // Massive Spiked Shoulder Pauldrons + FOUR Articulated Arms!
    const pauldronGeo = this.trackGeo(new THREE.SphereGeometry(0.19, 16, 12));
    const spikeGeo = this.trackGeo(new THREE.ConeGeometry(0.036, 0.22, 6));
    const bigUpperGeo = this.trackGeo(new THREE.CylinderGeometry(0.1, 0.082, 0.34, 12));
    const bigForeGeo = this.trackGeo(new THREE.CylinderGeometry(0.095, 0.072, 0.36, 12));
    const bigClawGeo = this.trackGeo(new THREE.ConeGeometry(0.024, 0.18, 5));

    [-1, 1].forEach((side, idx) => {
      // Primary Massive Outer Arms
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.42, 0.48, 0.02);

      const pauldron = new THREE.Mesh(pauldronGeo, this.matMoltenBrute);
      pauldron.scale.set(1.15, 0.9, 1.05);
      shoulder.add(pauldron);

      for (let s = 0; s < 3; s++) {
        const spike = new THREE.Mesh(spikeGeo, this.matDarkTitanium);
        spike.position.set(side * (0.04 + s * 0.05), 0.18 - s * 0.02, -0.04 + s * 0.05);
        spike.rotation.z = side * -(0.3 + s * 0.25);
        shoulder.add(spike);
      }

      const upper = new THREE.Mesh(bigUpperGeo, this.matMoltenBrute);
      upper.position.set(side * 0.06, -0.18, 0.03);
      upper.rotation.z = side * 0.18;
      upper.rotation.x = -0.25;
      upper.castShadow = !this.isSoftwareGl;
      shoulder.add(upper);

      const fore = new THREE.Mesh(bigForeGeo, this.matMoltenBrute);
      fore.position.set(side * 0.1, -0.44, 0.15);
      fore.rotation.x = -0.75;
      fore.castShadow = !this.isSoftwareGl;
      shoulder.add(fore);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(bigClawGeo, this.matMoltenLavaGlow);
        claw.position.set(side * 0.1 + c * 0.036, -0.58, 0.3);
        claw.rotation.x = Math.PI * 0.72;
        shoulder.add(claw);
      }

      torsoGroup.add(shoulder);
      animParts.push({
        object: shoulder,
        axis: 'x',
        speed: 2.6,
        oscillateAmplitude: 0.26,
        oscillateBase: -0.08,
        oscillatePhase: idx === 0 ? 0 : Math.PI,
      });

      // Secondary Inner Lower Arms (characteristic 4-armed Brute in photo!)
      if (isTitanBoss) {
        const subShoulder = new THREE.Group();
        subShoulder.position.set(side * 0.26, 0.22, 0.08);

        const subArm = new THREE.Mesh(bigUpperGeo, this.matMoltenBrute);
        subArm.scale.set(0.55, 0.75, 0.55);
        subArm.position.set(side * 0.04, -0.12, 0.08);
        subArm.rotation.x = -0.65;
        subArm.rotation.z = side * 0.22;
        subShoulder.add(subArm);

        for (let c = -1; c <= 1; c += 2) {
          const subClaw = new THREE.Mesh(bigClawGeo, this.matMoltenLavaGlow);
          subClaw.scale.setScalar(0.65);
          subClaw.position.set(side * 0.06 + c * 0.018, -0.24, 0.2);
          subClaw.rotation.x = Math.PI * 0.65;
          subShoulder.add(subClaw);
        }

        torsoGroup.add(subShoulder);
        animParts.push({
          object: subShoulder,
          axis: 'x',
          speed: 3.4,
          oscillateAmplitude: 0.34,
          oscillateBase: -0.1,
          oscillatePhase: idx === 0 ? 0.9 : 4.04,
        });
      }
    });

    // Massive obsidian-veined pillar legs with 3-clawed feet
    const thighGeo = this.trackGeo(new THREE.CylinderGeometry(0.135, 0.105, 0.34, 14));
    const shinGeo = this.trackGeo(new THREE.CylinderGeometry(0.1, 0.085, 0.36, 14));

    [-1, 1].forEach((side, idx) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.21, -0.04, 0);

      const thigh = new THREE.Mesh(thighGeo, this.matMoltenBrute);
      thigh.position.set(0, -0.18, 0.03);
      thigh.rotation.x = -0.16;
      thigh.castShadow = !this.isSoftwareGl;
      hip.add(thigh);

      const shin = new THREE.Mesh(shinGeo, this.matMoltenBrute);
      shin.position.set(0, -0.5, 0);
      shin.castShadow = !this.isSoftwareGl;
      hip.add(shin);

      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(bigClawGeo, this.matDarkTitanium);
        toe.position.set(t * 0.05, -0.68, 0.1);
        toe.rotation.x = Math.PI / 2.1;
        hip.add(toe);
      }

      rootBody.add(hip);
      animParts.push({
        object: hip,
        axis: 'x',
        speed: 2.6,
        oscillateAmplitude: 0.26,
        oscillateBase: 0,
        oscillatePhase: idx === 0 ? Math.PI : 0,
      });
    });

    this.attachARTargetRing(
      group,
      0.86 * scaleFactor,
      -0.84 * scaleFactor,
      0xef4444,
      animParts,
    );
    return { hitRadius: 0.96 * scaleFactor, hitCenterY: 0.06 };
  }

  public createEntity(
    kind: AREntityKind,
    id: string,
    position: THREE.Vector3,
    scaleMultiplier = 1,
    spawnTime = 0,
  ): AREntityInstance {
    const meta = AR_ENTITY_CATALOG[kind];
    const group = new THREE.Group();
    group.position.copy(position);
    group.scale.setScalar(scaleMultiplier);

    const animParts: ARAnimatedPart[] = [];
    let hitRadius = 0.6;
    let hitCenterY = 0;
    let uprightFacing = false;

    if (kind === 'drone_scout') {
      ({ hitRadius, hitCenterY } = this.buildSwarmerArachnid(group, animParts));
      uprightFacing = true;
    } else if (kind === 'drone_striker') {
      ({ hitRadius, hitCenterY } = this.buildBioluminescentStalker(
        group,
        animParts,
        'shadow',
      ));
      uprightFacing = true;
    } else if (kind === 'drone_heavy') {
      ({ hitRadius, hitCenterY } = this.buildFourArmedMoltenBrute(
        group,
        animParts,
        false,
      ));
      uprightFacing = true;
    } else if (kind === 'drone_titan') {
      ({ hitRadius, hitCenterY } = this.buildFourArmedMoltenBrute(
        group,
        animParts,
        true,
      ));
      uprightFacing = true;
    } else if (kind === 'alien_xenomorph') {
      ({ hitRadius, hitCenterY } = this.buildBioluminescentStalker(
        group,
        animParts,
        'cobalt',
      ));
      uprightFacing = true;
    } else if (kind === 'harvester_saucer') {
      ({ hitRadius, hitCenterY } = this.buildPsionicBrainOctopus(
        group,
        animParts,
      ));
    } else if (kind === 'anchor_beacon') {
      group.add(this.createContactShadow(0.45));

      const baseGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 0.08, 6));
      const base = new THREE.Mesh(baseGeo, this.matDarkTitanium);
      base.position.y = 0.04;
      base.castShadow = !this.isSoftwareGl;
      base.receiveShadow = true;
      group.add(base);

      const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 0.08, 12));
      const collar = new THREE.Mesh(collarGeo, this.matBrushedSteel);
      collar.position.y = 0.12;
      group.add(collar);

      const strutGeo = this.trackGeo(new THREE.BoxGeometry(0.035, 0.24, 0.035));
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const strut = new THREE.Mesh(strutGeo, this.matMatteCeramic);
        strut.position.set(Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14);
        strut.rotation.z = Math.cos(a) * 0.35;
        strut.rotation.x = -Math.sin(a) * 0.35;
        group.add(strut);
      }

      const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(0.14, 0));
      const crystal = new THREE.Mesh(crystalGeo, this.matCyanCore);
      crystal.position.y = 0.48;
      group.add(crystal);
      animParts.push({
        object: crystal,
        axis: 'y',
        speed: 1.8,
        bobAmplitude: 0.045,
        bobSpeed: 2.6,
        baseY: 0.48,
      });

      const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.24, 0.015, 8, 28));
      const ring = new THREE.Mesh(ringGeo, this.matAmberAccent);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.48;
      group.add(ring);
      animParts.push({ object: ring, axis: 'z', speed: -1.6 });

      hitRadius = 0.42;
      hitCenterY = 0.35;
    } else if (kind === 'relic_crystal') {
      group.add(this.createContactShadow(0.38));

      const plinthGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.06, 8));
      const plinth = new THREE.Mesh(plinthGeo, this.matDarkTitanium);
      plinth.position.y = 0.03;
      group.add(plinth);

      const prismGeo = this.trackGeo(new THREE.OctahedronGeometry(0.2, 0));
      prismGeo.scale(0.85, 1.45, 0.85);
      const prism = new THREE.Mesh(prismGeo, this.matEmeraldCore);
      prism.position.y = 0.44;
      prism.castShadow = !this.isSoftwareGl;
      group.add(prism);
      animParts.push({
        object: prism,
        axis: 'y',
        speed: 1.4,
        bobAmplitude: 0.06,
        bobSpeed: 2.2,
        baseY: 0.44,
      });

      const cageGeo = this.trackGeo(new THREE.TorusGeometry(0.28, 0.014, 8, 32));
      const cage1 = new THREE.Mesh(cageGeo, this.matBrushedSteel);
      cage1.position.y = 0.44;
      cage1.rotation.x = Math.PI / 3;
      group.add(cage1);
      animParts.push({ object: cage1, axis: 'y', speed: 2.3 });

      const cage2 = new THREE.Mesh(cageGeo, this.matAmberAccent);
      cage2.position.y = 0.44;
      cage2.rotation.y = Math.PI / 3;
      group.add(cage2);
      animParts.push({ object: cage2, axis: 'x', speed: -1.9 });

      hitRadius = 0.45;
      hitCenterY = 0.42;
    } else if (kind === 'turret_sentry') {
      group.add(this.createContactShadow(0.46));

      const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 8));
      const hub = new THREE.Mesh(hubGeo, this.matDarkTitanium);
      hub.position.y = 0.22;
      group.add(hub);

      const legGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 0.28, 0.07));
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(legGeo, this.matBrushedSteel);
        leg.position.set(Math.cos(a) * 0.18, 0.11, Math.sin(a) * 0.18);
        leg.rotation.y = -a;
        leg.rotation.z = 0.48;
        leg.castShadow = !this.isSoftwareGl;
        group.add(leg);
      }

      const headGroup = new THREE.Group();
      headGroup.position.y = 0.38;
      headGroup.name = 'turretHead';

      const bodyGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.18, 0.3));
      const body = new THREE.Mesh(bodyGeo, this.matMatteCeramic);
      body.castShadow = !this.isSoftwareGl;
      headGroup.add(body);

      const barrelGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 10));
      [-0.07, 0.07].forEach((offsetX) => {
        const barrel = new THREE.Mesh(barrelGeo, this.matDarkTitanium);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(offsetX, 0.01, 0.24);
        headGroup.add(barrel);
      });

      const opticGeo = this.trackGeo(new THREE.SphereGeometry(0.05, 12, 10));
      const optic = new THREE.Mesh(opticGeo, this.matAmberAccent);
      optic.position.set(0, 0.09, 0.08);
      headGroup.add(optic);

      group.add(headGroup);
      hitRadius = 0.48;
      hitCenterY = 0.32;
    }

    let telegraphRing: THREE.Mesh | undefined;
    if (meta.isEnemy) {
      const teleGeo = this.trackGeo(
        new THREE.RingGeometry(hitRadius * 0.85, hitRadius * 0.96, 28),
      );
      const teleMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      telegraphRing = new THREE.Mesh(teleGeo, teleMat);
      telegraphRing.position.y = hitCenterY;
      telegraphRing.visible = false;
      group.add(telegraphRing);
    }

    const hitProxy = this.attachHitProxy(group, hitRadius, hitCenterY, id);

    return {
      id,
      kind,
      name: meta.label,
      group,
      hitProxy,
      telegraphRing,
      hp: meta.defaultHp,
      maxHp: meta.defaultHp,
      points: meta.points,
      grounded: meta.grounded,
      uprightFacing,
      animParts,
      velocity: new THREE.Vector3(),
      spawnTime,
      hitFlash: 0,
      turretCooldown: 0,
      attackCooldown: 2.2 + Math.random() * 2.4,
      telegraphTimer: 0,
      stunTimer: 0,
      orbitPhase: Math.random() * Math.PI * 2,
      orbitRadius: 0.35 + Math.random() * 0.45,
      basePosition: position.clone(),
    };
  }

  public createPowerUpRig(): {
    group: THREE.Group;
    coreMat: THREE.MeshStandardMaterial;
    ring: THREE.Mesh;
    core: THREE.Mesh;
  } {
    const group = new THREE.Group();

    const coreGeo = this.trackGeo(new THREE.OctahedronGeometry(0.18, 0));
    const coreMat = this.trackMat(this.matEmeraldCore.clone());
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const shellGeo = this.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
    const shell = new THREE.Mesh(shellGeo, this.matOpticalGlass);
    group.add(shell);

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.32, 0.022, 8, 28));
    const ring = new THREE.Mesh(ringGeo, this.matBrushedSteel);
    ring.rotation.x = Math.PI / 3;
    group.add(ring);

    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 8));
    const topCap = new THREE.Mesh(collarGeo, this.matDarkTitanium);
    topCap.position.y = 0.26;
    group.add(topCap);

    const botCap = new THREE.Mesh(collarGeo, this.matDarkTitanium);
    botCap.position.y = -0.26;
    group.add(botCap);

    group.visible = false;
    return { group, coreMat, ring, core };
  }

  public dispose(): void {
    this.geometriesToDispose.forEach((g) => g.dispose());
    this.materialsToDispose.forEach((m) => m.dispose());
    this.texturesToDispose.forEach((t) => t.dispose());
    this.geometriesToDispose = [];
    this.materialsToDispose = [];
    this.texturesToDispose = [];
  }
}
