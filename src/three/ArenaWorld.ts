import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { ArenaThemeId, ArenaThemeProfile, StageTheme } from '../rhythm/Tracks';
import type { GraphicsQuality, WeatherState } from '../types';

export const RINK_WORLD_RX = 16.2;
export const RINK_WORLD_RZ = 10.6;

const DEFAULT_ARENA_PROFILE: ArenaThemeProfile = {
  iceShaderMode: 0,
  icePrimaryColor: 0x7ce8ff,
  iceSecondaryColor: 0xd8f8ff,
  iceAccentColor: 0xffe69c,
  iceShimmerStrength: 0.6,
  reflectorColor: 0x4e7aa6,
  hemiSkyColor: 0x94d2ff,
  hemiGroundColor: 0x0b1834,
  hemiIntensity: 1.05,
  keyLightColor: 0xeef7ff,
  keyLightIntensity: 1.85,
  rimLightColor: 0x74d8ff,
  rimLightIntensity: 1.35,
  fogDensity: 0.0068,
  dasherColor: 0x6b2f20,
  trimColor: 0xf2c96b,
  balconyRailColor: 0x3ba8e8,
  groundColor: 0x223a60,
  snowColor: 0xeefbff,
  skyTintColor: 0x1e4a7a,
  skyTintOpacity: 0.12,
};

export class ArenaWorld {
  public readonly group = new THREE.Group();
  public readonly texturesToWarmup: THREE.Texture[] = [];

  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private graphicsQuality: GraphicsQuality = 'ultra';

  // Lighting rig (constant light count for zero runtime shader recompiles)
  public hemiLight!: THREE.HemisphereLight;
  public keyLight!: THREE.DirectionalLight;
  public rimLight!: THREE.DirectionalLight;
  public skaterSpot!: THREE.SpotLight;
  public skaterSpotTarget = new THREE.Object3D();

  // Dynamic themed meshes/materials
  private iceMaterial!: THREE.MeshPhysicalMaterial;
  private iceEffectMat!: THREE.ShaderMaterial;
  private iceReflector!: Reflector;
  private mahoganyMat!: THREE.MeshPhysicalMaterial;
  private goldTrimMat!: THREE.MeshStandardMaterial;
  private balconyRailMat!: THREE.MeshStandardMaterial;
  private snowGroundMat!: THREE.MeshStandardMaterial;
  private ledStripMaterial!: THREE.MeshStandardMaterial;
  private crystalMaterials: THREE.MeshStandardMaterial[] = [];
  private bulbWarmMat!: THREE.MeshStandardMaterial;
  private bulbIceMat!: THREE.MeshStandardMaterial;
  private gantryLightMat!: THREE.MeshStandardMaterial;
  private centerEmblemMat!: THREE.MeshBasicMaterial;
  private bokehMat!: THREE.MeshBasicMaterial;
  private skyTintMat!: THREE.ShaderMaterial;

  // Dynamic persistent shimmering skate-blade carved ice grooves
  private scratchCanvas!: HTMLCanvasElement;
  private scratchCtx!: CanvasRenderingContext2D;
  private scratchTex!: THREE.CanvasTexture;
  private scratchMat!: THREE.ShaderMaterial;
  private lastLeftBladeX = Number.NaN;
  private lastLeftBladeY = Number.NaN;
  private lastRightBladeX = Number.NaN;
  private lastRightBladeY = Number.NaN;
  private lastRivalLeftX = Number.NaN;
  private lastRivalLeftY = Number.NaN;
  private lastRivalRightX = Number.NaN;
  private lastRivalRightY = Number.NaN;
  private scratchFadeAccum = 0;

  // Volumetric spotlights & multi-layer dynamic sweeping northern lights auroras
  private auroraMat!: THREE.ShaderMaterial;
  private comboAuroraMat!: THREE.ShaderMaterial;
  private sweepAuroraMat!: THREE.ShaderMaterial;
  private spotBeamMats: THREE.ShaderMaterial[] = [];
  private spotBeamMeshes: THREE.Mesh[] = [];
  private heroSpotBeamMat!: THREE.ShaderMaterial;
  private heroSpotBeamMesh!: THREE.Mesh;

  // Themed Freestyle Arena architectural accents (zero lights inside -> zero shader recompiles)
  private themedAccentGroups: Record<ArenaThemeId, THREE.Group> = {
    crystal_rink: new THREE.Group(),
    northern_lights: new THREE.Group(),
    starlight_gala: new THREE.Group(),
    royal_ice_palace: new THREE.Group(),
    grand_championship: new THREE.Group(),
  };
  private auroraPillarMat!: THREE.ShaderMaterial;
  private starlightRingGroup!: THREE.Group;
  private chandelierGroup!: THREE.Group;
  private championshipArchMat!: THREE.MeshStandardMaterial;
  private activeArenaThemeId: ArenaThemeId = 'crystal_rink';
  private bootEnvTex: THREE.Texture | null = null;
  private iceAlbedoTex: THREE.Texture | null = null;
  private iceNormalTex: THREE.Texture | null = null;
  private iceRoughTex: THREE.Texture | null = null;
  private detailTexturesPromise: Promise<void> | null = null;

  // Rotating 3D Challenge Ice Pattern Rings (visible on Special Bonus Challenge stages)
  private challengeRingsGroup = new THREE.Group();
  private challengeRingMeshes: THREE.Group[] = [];
  private challengeRingPrimaryMat!: THREE.MeshStandardMaterial;
  private challengeRingSecondaryMat!: THREE.MeshStandardMaterial;
  private challengePatternActive = false;

  // Dynamic outdoor weather system (tempo & streak-reactive snow flurries + northern lights sweeps)
  private snowPoints!: THREE.Points;
  private snowShaderMat!: THREE.ShaderMaterial;
  private weatherIntensity = 0;
  private weatherState: WeatherState = 'calm';
  private auroraSweepPhase = 0;

  private activeTheme: StageTheme | null = null;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.scene.add(this.group);
    this.setupLights();
    this.buildSkyTintDome();
    this.buildIceRink();
    this.buildArenaArchitectureAndGarlands();
    this.buildDistantSeatingAndBokeh();
    this.buildAuroraAndSpotBeams();
    this.buildThemedArenaAccents();
    this.buildChallengeIceRings();
    this.buildSnowfall();
  }

  public getActiveThemeId(): ArenaThemeId {
    return this.activeArenaThemeId;
  }

  private createBootEnvironment(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, '#0a1c3c');
    grad.addColorStop(0.45, '#194978');
    grad.addColorStop(0.65, '#3b7bb0');
    grad.addColorStop(1, '#0c1d36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 32);

    const bootEquirect = new THREE.CanvasTexture(canvas);
    bootEquirect.mapping = THREE.EquirectangularReflectionMapping;
    bootEquirect.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.bootEnvTex = pmrem.fromEquirectangular(bootEquirect).texture;
    pmrem.dispose();
    bootEquirect.dispose();

    this.scene.background = new THREE.Color(0x0c1d36);
    this.scene.environment = this.bootEnvTex;
    this.scene.environmentIntensity = 0.86;
  }

  private createBaseIceTexture(
    fillStyle: string,
    srgb: boolean,
    maxAniso: number
  ): THREE.Texture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = fillStyle;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.Texture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.5, 2.4);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  }

  public async loadAssets(): Promise<void> {
    const gltfLoader = new GLTFLoader();

    // 1. Instant boot sky/PMREM environment & 512px base PBR ice maps + blade etchings (zero extra RTTs)
    this.createBootEnvironment();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const iceAlbedo = this.createBaseIceTexture('#d4efff', true, maxAniso);
    const iceNormal = this.createBaseIceTexture('rgb(128, 128, 255)', false, maxAniso);
    const iceRough = this.createBaseIceTexture('rgb(190, 190, 190)', false, maxAniso);
    this.iceAlbedoTex = iceAlbedo;
    this.iceNormalTex = iceNormal;
    this.iceRoughTex = iceRough;

    const { clearcoatNormal, clearcoatRough } = this.createSkateEtchingMaps(maxAniso);
    this.texturesToWarmup.push(iceAlbedo, iceNormal, iceRough, clearcoatNormal, clearcoatRough);

    this.iceMaterial.map = iceAlbedo;
    this.iceMaterial.normalMap = iceNormal;
    this.iceMaterial.normalScale.set(0.32, 0.32);
    this.iceMaterial.roughnessMap = iceRough;
    this.iceMaterial.clearcoatNormalMap = clearcoatNormal;
    this.iceMaterial.clearcoatNormalScale.set(0.22, 0.22);
    this.iceMaterial.clearcoatRoughnessMap = clearcoatRough;
    this.iceMaterial.needsUpdate = true;

    // 2. Load compact arena props GLB for Frame 1
    const propsGltf = await gltfLoader.loadAsync('assets/models/arena_props.glb');
    this.populateArenaProps(propsGltf.scene);
  }

  /**
   * Streams hi-res skybox + 512px PBR ice maps after gameReady() without blocking startup or recompiling shaders.
   */
  public loadDetailTexturesInBackground(onError?: () => void): Promise<void> {
    if (this.detailTexturesPromise) return this.detailTexturesPromise;

    const imgLoader = new THREE.ImageLoader();
    const texLoader = new THREE.TextureLoader();

    const upgradeImageInPlace = async (url: string, target: THREE.Texture | null) => {
      if (!target) return;
      const img = await imgLoader.loadAsync(url);
      target.image = img;
      target.needsUpdate = true;
    };

    const upgradeSkybox = async () => {
      const skyTex = await texLoader.loadAsync('assets/textures/aurora_skybox.webp');
      skyTex.mapping = THREE.EquirectangularReflectionMapping;
      skyTex.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = skyTex;
      this.scene.backgroundIntensity = 0.94;

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envTex = pmrem.fromEquirectangular(skyTex).texture;
      pmrem.dispose();

      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.86;
      if (this.bootEnvTex) {
        this.bootEnvTex.dispose();
        this.bootEnvTex = null;
      }
    };

    this.detailTexturesPromise = Promise.all([
      upgradeSkybox(),
      upgradeImageInPlace('assets/textures/ice_surface.webp', this.iceAlbedoTex),
      upgradeImageInPlace('assets/textures/ice_surface_normal.webp', this.iceNormalTex),
      upgradeImageInPlace('assets/textures/ice_surface_roughness.webp', this.iceRoughTex),
    ])
      .then(() => undefined)
      .catch(() => {
        onError?.();
      });

    return this.detailTexturesPromise;
  }

  /**
   * Generates crisp 512x512 procedural skate-blade etching normal & roughness maps
   * with multi-scale hairline figure-8 carves and crystalline micro-frost facets.
   */
  private createSkateEtchingMaps(maxAniso: number): {
    clearcoatNormal: THREE.CanvasTexture;
    clearcoatRough: THREE.CanvasTexture;
  } {
    const size = 512;
    const normCanvas = document.createElement('canvas');
    normCanvas.width = size;
    normCanvas.height = size;
    const nCtx = normCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;

    // Neutral tangent-space normal (#8080FF) and ultra-smooth clearcoat roughness base
    nCtx.fillStyle = 'rgb(128, 128, 255)';
    nCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = 'rgb(14, 14, 14)';
    rCtx.fillRect(0, 0, size, size);

    // Deterministic pseudo-random skate arcs & razor-fine figure-8 micro-etchings
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Layer 1: Broad sweeping figure-skating edge arcs
    for (let i = 0; i < 120; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const radius = 32 + rand() * 115;
      const a0 = rand() * Math.PI * 2;
      const arcLen = 0.22 + rand() * 0.9;
      const width = 0.7 + rand() * 1.2;

      const tiltX = Math.floor(128 + (rand() - 0.5) * 96);
      const tiltY = Math.floor(128 + (rand() - 0.5) * 96);

      nCtx.strokeStyle = `rgba(${tiltX}, ${tiltY}, 248, ${0.22 + rand() * 0.28})`;
      nCtx.lineWidth = width;
      nCtx.beginPath();
      nCtx.arc(cx, cy, radius, a0, a0 + arcLen);
      nCtx.stroke();

      const roughVal = Math.floor(72 + rand() * 120);
      rCtx.strokeStyle = `rgba(${roughVal}, ${roughVal}, ${roughVal}, ${0.24 + rand() * 0.34})`;
      rCtx.lineWidth = width + 0.4;
      rCtx.beginPath();
      rCtx.arc(cx, cy, radius, a0, a0 + arcLen);
      rCtx.stroke();
    }

    // Layer 2: Ultra-fine hairline micro-scratches that catch overhead spotlight speculars
    for (let i = 0; i < 220; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const radius = 14 + rand() * 68;
      const a0 = rand() * Math.PI * 2;
      const arcLen = 0.12 + rand() * 0.45;
      const width = 0.4 + rand() * 0.55;

      const tiltX = Math.floor(128 + (rand() - 0.5) * 116);
      const tiltY = Math.floor(128 + (rand() - 0.5) * 116);

      nCtx.strokeStyle = `rgba(${tiltX}, ${tiltY}, 250, ${0.18 + rand() * 0.24})`;
      nCtx.lineWidth = width;
      nCtx.beginPath();
      nCtx.arc(cx, cy, radius, a0, a0 + arcLen);
      nCtx.stroke();

      const roughVal = Math.floor(55 + rand() * 105);
      rCtx.strokeStyle = `rgba(${roughVal}, ${roughVal}, ${roughVal}, ${0.18 + rand() * 0.26})`;
      rCtx.lineWidth = width + 0.3;
      rCtx.beginPath();
      rCtx.arc(cx, cy, radius, a0, a0 + arcLen);
      rCtx.stroke();
    }

    // Layer 3: Subtle crystalline micro-frost speckles & trapped ice air-bubbles
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 0.5 + rand() * 1.4;
      rCtx.fillStyle = `rgba(116, 116, 116, ${0.07 + rand() * 0.14})`;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();
    }

    const clearcoatNormal = new THREE.CanvasTexture(normCanvas);
    clearcoatNormal.wrapS = THREE.RepeatWrapping;
    clearcoatNormal.wrapT = THREE.RepeatWrapping;
    clearcoatNormal.repeat.set(3.2, 2.3);
    clearcoatNormal.anisotropy = maxAniso;

    const clearcoatRough = new THREE.CanvasTexture(roughCanvas);
    clearcoatRough.wrapS = THREE.RepeatWrapping;
    clearcoatRough.wrapT = THREE.RepeatWrapping;
    clearcoatRough.repeat.set(3.2, 2.3);
    clearcoatRough.anisotropy = maxAniso;

    return { clearcoatNormal, clearcoatRough };
  }

  private createMahoganyWoodTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#4a2016');
    baseGrad.addColorStop(0.5, '#3a1710');
    baseGrad.addColorStop(1, '#2b100a');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Rich horizontal mahogany wood grain streaks
    for (let y = 0; y < h; y += 3) {
      const alpha = 0.08 + Math.sin(y * 0.27) * 0.06 + Math.cos(y * 0.71) * 0.04;
      ctx.strokeStyle = y % 6 === 0 ? `rgba(112, 54, 34, ${alpha})` : `rgba(24, 8, 5, ${alpha})`;
      ctx.lineWidth = 1.5 + (y % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.025 + y * 0.08) * 2.2);
      }
      ctx.stroke();
    }

    // Vertical panel seam accents
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 64; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 1);
    tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  private setupLights(): void {
    this.scene.fog = new THREE.FogExp2(0x061022, 0.0068);

    this.hemiLight = new THREE.HemisphereLight(0x94d2ff, 0x0b1834, 1.05);
    this.scene.add(this.hemiLight);

    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const initialShadowSize = isCoarse ? 1024 : 2048;

    this.keyLight = new THREE.DirectionalLight(0xeef7ff, 1.92);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.camera.left = -18;
    this.keyLight.shadow.camera.right = 18;
    this.keyLight.shadow.camera.top = 15;
    this.keyLight.shadow.camera.bottom = -15;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.022;
    this.keyLight.shadow.radius = 2.2;
    this.scene.add(this.keyLight);

    // Opposite cool-ice rim light for dramatic 3D figure skater separation
    this.rimLight = new THREE.DirectionalLight(0x8ae4ff, 1.55);
    this.rimLight.position.set(-16, 13, -18);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // Dynamic overhead skater-tracking spotlight
    this.skaterSpot = new THREE.SpotLight(0xa8f2ff, 44, 48, Math.PI * 0.24, 0.52, 1.18);
    this.skaterSpot.position.set(0, 15.8, 2.5);
    this.skaterSpot.castShadow = false;
    this.skaterSpot.target = this.skaterSpotTarget;
    this.scene.add(this.skaterSpot);
    this.scene.add(this.skaterSpotTarget);
  }

  private buildSkyTintDome(): void {
    const domeGeo = new THREE.SphereGeometry(86, 32, 18);
    this.skyTintMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTintColor: { value: new THREE.Color(0x1e4a7a) },
        uOpacity: { value: 0.14 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTintColor;
        uniform float uOpacity;
        varying vec3 vDir;
        void main() {
          float horizonBand = smoothstep(-0.18, 0.22, vDir.y) * smoothstep(0.95, 0.08, vDir.y);
          float zenithGlow = smoothstep(0.1, 0.9, vDir.y) * 0.45;
          gl_FragColor = vec4(uTintColor, (horizonBand + zenithGlow) * uOpacity);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, this.skyTintMat);
    dome.renderOrder = -2;
    this.group.add(dome);
  }

  private createOvalShape(rx: number, rz: number, segments = 96): THREE.Shape {
    const shape = new THREE.Shape();
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * rz;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    return shape;
  }

  private getTargetReflectorResolution(quality: GraphicsQuality): number {
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    if (quality === 'ultra') {
      return isCoarse ? 512 : 1024;
    }
    return isCoarse ? 384 : 768;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const isUltra = quality === 'ultra';
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

    // 1. Update crisp shadow map resolution (disposing old target cleanly)
    const targetShadow = isUltra ? (isCoarse ? 1024 : 2048) : 1024;
    if (this.keyLight && this.keyLight.shadow.mapSize.x !== targetShadow) {
      this.keyLight.shadow.mapSize.set(targetShadow, targetShadow);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
      this.keyLight.shadow.needsUpdate = true;
    }

    // 2. Update planar mirror reflector resolution for razor-sharp ice reflections
    if (this.iceReflector) {
      const reflRes = this.getTargetReflectorResolution(quality);
      const rt = this.iceReflector.getRenderTarget();
      if (rt.width !== reflRes || rt.height !== reflRes) {
        rt.setSize(reflRes, reflRes);
      }
    }

    // 3. Tune ice clearcoat & shader ultra-detail uniforms (zero shader recompiles)
    if (this.iceMaterial) {
      this.iceMaterial.clearcoatRoughness = isUltra ? 0.018 : 0.032;
      this.iceMaterial.roughness = isUltra ? 0.085 : 0.115;
      this.iceMaterial.opacity = isUltra ? 0.31 : 0.36;
      this.iceMaterial.envMapIntensity = isUltra ? 2.05 : 1.75;
    }
    if (this.iceEffectMat) {
      this.iceEffectMat.uniforms.uUltraDetail.value = isUltra ? 1.0 : 0.45;
    }
    for (const mat of this.spotBeamMats) {
      mat.uniforms.uUltraDetail.value = isUltra ? 1.0 : 0.5;
    }
    if (this.heroSpotBeamMat) {
      this.heroSpotBeamMat.uniforms.uUltraDetail.value = isUltra ? 1.0 : 0.5;
    }
  }

  private buildIceRink(): void {
    const ovalShape = this.createOvalShape(RINK_WORLD_RX, RINK_WORLD_RZ, 96);

    // 1. Real-Time Planar Mirror Reflector underneath the translucent clearcoat ice!
    // Ultra (8K) uses a razor-sharp 2048x2048 reflection buffer on desktop (1024x1024 on mobile).
    const reflRes = this.getTargetReflectorResolution(this.graphicsQuality);
    const reflectorGeo = new THREE.ShapeGeometry(ovalShape, 1);
    this.iceReflector = new Reflector(reflectorGeo, {
      clipBias: 0.002,
      textureWidth: reflRes,
      textureHeight: reflRes,
      color: 0x6292c2,
      multisample: 0,
    });
    this.iceReflector.rotation.x = -Math.PI / 2;
    this.iceReflector.position.y = -0.012;
    this.group.add(this.iceReflector);

    // 2. Primary ultra-crisp translucent clearcoat PBR ice surface (real ice IOR 1.31 + glacial sheen)
    const iceGeo = new THREE.ShapeGeometry(ovalShape, 1);
    iceGeo.rotateX(-Math.PI / 2);

    const pos = iceGeo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      uvs[i * 2] = x / (RINK_WORLD_RX * 2) + 0.5;
      uvs[i * 2 + 1] = z / (RINK_WORLD_RZ * 2) + 0.5;
    }
    iceGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    this.iceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xb2e4ff,
      roughness: 0.085,
      metalness: 0.06,
      ior: 1.31,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      reflectivity: 1.0,
      specularIntensity: 1.0,
      specularColor: new THREE.Color(0xedfaff),
      sheen: 0.42,
      sheenRoughness: 0.2,
      sheenColor: new THREE.Color(0xd2f7ff),
      envMapIntensity: 2.05,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    });
    const iceMesh = new THREE.Mesh(iceGeo, this.iceMaterial);
    iceMesh.position.y = 0.0;
    iceMesh.receiveShadow = true;
    this.group.add(iceMesh);

    // 2b. Unified 5-Mode Themed Freestyle Ice Shader Layer with dual-layer subsurface frost depth,
    // Fresnel grazing sheen, and crisp spotlight micro-crystal specular highlights
    this.iceEffectMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: 0.0 },
        uBeatPulse: { value: 0.0 },
        uComboEnergy: { value: 0.0 },
        uSpeedMult: { value: 1.0 },
        uStrength: { value: 0.62 },
        uUltraDetail: { value: 1.0 },
        uSkaterUv: { value: new THREE.Vector2(0.5, 0.5) },
        uSkaterWorld: { value: new THREE.Vector3(0, 0, 0) },
        uColorA: { value: new THREE.Color(0x7ce8ff) },
        uColorB: { value: new THREE.Color(0xd8f8ff) },
        uColorC: { value: new THREE.Color(0xffe69c) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMode;
        uniform float uBeatPulse;
        uniform float uComboEnergy;
        uniform float uSpeedMult;
        uniform float uStrength;
        uniform float uUltraDetail;
        uniform vec2 uSkaterUv;
        uniform vec3 uSkaterWorld;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float rimFade = smoothstep(1.02, 0.68, r);
          float skaterDist = length((vUv - uSkaterUv) * vec2(1.52, 1.0));
          float skaterGlow = exp(-skaterDist * 4.8) * (0.20 + uBeatPulse * 0.18 + uComboEnergy * 0.18);

          // View-dependent Fresnel specular sheen & dual-layer parallax subsurface frost depth
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.4);

          // Shallow trapped frost micro-veins (depth 1)
          vec2 subUv1 = vUv - viewDir.xz * 0.015;
          float vein1 = sin(subUv1.x * 32.0 + sin(subUv1.y * 22.0) * 1.45) * cos(subUv1.y * 26.0 - subUv1.x * 13.0);
          float subShallow = smoothstep(0.62, 0.98, vein1 * 0.5 + 0.5) * 0.11;

          // Deep glacial ice fracture caustics (depth 2 — gives genuine 3D ice thickness)
          vec2 subUv2 = vUv - viewDir.xz * 0.038;
          float vein2 = sin(subUv2.x * 18.0 - cos(subUv2.y * 15.0) * 1.6) * sin(subUv2.y * 17.0 + subUv2.x * 12.0);
          float subDeep = smoothstep(0.68, 0.99, vein2 * 0.5 + 0.5) * 0.11 * uUltraDetail;
          float subDepth = subShallow + subDeep;

          // Crisp specular highlight under the overhead skater spotlight
          vec3 spotLightPos = vec3(uSkaterWorld.x * 0.35, 15.8, uSkaterWorld.z * 0.35 + 2.5);
          vec3 spotDir = normalize(spotLightPos - vWorldPos);
          vec3 halfVec = normalize(spotDir + viewDir);
          float specCore = pow(max(halfVec.y, 0.0), 110.0) * (0.26 + uUltraDetail * 0.18);

          // Tiny circular micro-crystalline ice-grain diamond pinpoints catching the spotlight
          vec2 glintGrid = vWorldPos.xz * (5.5 + uUltraDetail * 2.5);
          vec2 glintId = floor(glintGrid);
          vec2 glintLocal = fract(glintGrid) - 0.5;
          float glintRnd = hash21(glintId);
          vec2 jitter = vec2(hash21(glintId + 13.7), hash21(glintId + 29.3)) - 0.5;
          float glintDot = smoothstep(0.14, 0.0, length(glintLocal - jitter * 0.55));
          float glintTwinkle = pow(max(0.0, sin(uTime * (3.2 + glintRnd * 4.5) + glintRnd * 40.0 + viewDir.x * 6.0)), 6.0);
          float microGlint = step(0.72, glintRnd) * glintDot * glintTwinkle * (0.28 + skaterGlow * 0.9 + specCore * 1.2) * uUltraDetail;

          vec3 col = uColorA;
          float pattern = 0.0;
          float spinSpeed = 0.75 + uSpeedMult * 0.38;

          if (uMode < 0.5) {
            // Mode 0: Crystal Rink — delicate glacial frost veins & diamond specular caustics
            float ang = atan(p.y, p.x);
            float frost = pow(0.5 + 0.5 * sin(ang * 6.0 + r * 9.0 - uTime * 0.5), 4.0);
            float caustic = sin(p.x * 11.0 + uTime * 0.8) * cos(p.y * 9.0 - uTime * 0.65);
            caustic = smoothstep(0.35, 0.95, caustic * 0.5 + 0.5);
            pattern = (frost * 0.24 + caustic * 0.22 + subDepth) * (0.64 + uBeatPulse * 0.32);
            col = mix(uColorA, uColorB, caustic);
          } else if (uMode < 1.5) {
            // Mode 1: Northern Lights — sweeping polar aurora reflection curtains rippling across the ice
            float wave1 = sin(p.x * 4.5 + sin(p.y * 3.0 + uTime * 0.7) * 1.4 + uTime * 1.15);
            float wave2 = sin(p.x * 7.2 - p.y * 3.8 - uTime * 1.5);
            float curtain = smoothstep(-0.1, 0.92, wave1 * 0.6 + wave2 * 0.4);
            float streaks = pow(0.5 + 0.5 * sin(p.x * 22.0 + p.y * 6.0 + uTime * 1.8), 3.0);
            pattern = (curtain * 0.32 + streaks * 0.22 + subDepth * 0.75) * (0.72 + uBeatPulse * 0.34);
            col = mix(uColorA, uColorB, smoothstep(-0.6, 0.6, p.y + wave1 * 0.25));
            col = mix(col, uColorC, smoothstep(0.35, 0.95, streaks));
          } else if (uMode < 2.5) {
            // Mode 2: Starlight Gala — twinkling celestial starfield & golden moonbeam ripples
            vec2 grid = vUv * vec2(26.0, 18.0);
            vec2 id = floor(grid);
            vec2 gv = fract(grid) - 0.5;
            float rnd = hash21(id);
            float twinkle = 0.5 + 0.5 * sin(uTime * (2.5 + rnd * 4.0) + rnd * 28.0);
            float star = smoothstep(0.24, 0.02, length(gv)) * step(0.62, rnd) * twinkle;
            float moonRipple = pow(0.5 + 0.5 * sin(r * 14.0 - uTime * 1.6), 5.0) * 0.22;
            pattern = star * 0.8 + (moonRipple + subDepth * 0.65) * (0.68 + uBeatPulse * 0.35);
            col = mix(uColorB, uColorA, smoothstep(0.1, 0.8, star + moonRipple));
            col = mix(col, uColorC, star * 0.7);
          } else if (uMode < 3.5) {
            // Mode 3: Royal Ice Palace — ornate prismatic diamond chandelier facet lattice
            vec2 dUv = vec2(p.x * 1.5, p.y) * 5.2;
            vec2 rotUv = vec2(dUv.x + dUv.y, dUv.x - dUv.y);
            vec2 f = abs(fract(rotUv) - 0.5);
            float edge = smoothstep(0.08, 0.0, min(f.x, f.y));
            float prism = 0.5 + 0.5 * sin((p.x + p.y) * 8.0 + uTime * 1.4);
            float facetGlint = pow(0.5 + 0.5 * sin(rotUv.x * 3.14 - uTime * 1.6) * cos(rotUv.y * 3.14 + uTime * 1.1), 3.0);
            pattern = (edge * 0.30 + facetGlint * 0.28 + subDepth * 0.75) * (0.72 + uBeatPulse * 0.32);
            col = mix(uColorA, uColorB, prism);
            col = mix(col, uColorC, facetGlint * 0.65);
          } else if (uMode < 4.5) {
            // Mode 4: Grand Championship — radiant golden caustic waves & concentric beat pulse rings
            float pulseRing = pow(0.5 + 0.5 * sin(r * 18.0 - uTime * 3.4), 6.0);
            float goldWave = smoothstep(0.2, 0.95, 0.5 + 0.5 * sin(p.x * 6.5 + p.y * 4.5 + uTime * 2.1));
            float rays = pow(0.5 + 0.5 * sin(atan(p.y, p.x) * 12.0 + uTime * 1.2), 4.0) * smoothstep(0.15, 0.85, r);
            pattern = (pulseRing * 0.30 + goldWave * 0.20 + rays * 0.18 + subDepth * 0.75) * (0.76 + uBeatPulse * 0.4);
            col = mix(uColorA, uColorB, goldWave);
            col = mix(col, uColorC, pulseRing * 0.55);
          } else if (uMode < 5.5) {
            // Mode 5: Vortex Prism Challenge — counter-rotating holographic rings & 8-arm vortex arcs
            float ang = atan(p.y, p.x);
            float spiralA = pow(0.5 + 0.5 * sin(ang * 8.0 + r * 12.0 - uTime * 2.6 * spinSpeed), 4.0);
            float spiralB = pow(0.5 + 0.5 * sin(ang * 4.0 - r * 10.0 + uTime * 2.0 * spinSpeed), 5.0);
            float rings = pow(0.5 + 0.5 * sin(r * 24.0 - uTime * 3.8 * spinSpeed), 8.0);
            pattern = (spiralA * 0.28 + spiralB * 0.24 + rings * 0.34 + subDepth * 0.65) * (0.78 + uBeatPulse * 0.42);
            col = mix(uColorA, uColorB, spiralB);
            col = mix(col, uColorC, rings * 0.75);
          } else if (uMode < 6.5) {
            // Mode 6: Celestial Clockwork Challenge — interlocking rotating gear rings & radial spokes
            float ang = atan(p.y, p.x);
            float ringBand = smoothstep(0.16, 0.20, r) * smoothstep(0.95, 0.88, r);
            float gearOuter = pow(0.5 + 0.5 * sin(ang * 16.0 + uTime * 1.4 * spinSpeed), 6.0) * smoothstep(0.52, 0.58, r);
            float gearInner = pow(0.5 + 0.5 * sin(ang * 12.0 - uTime * 1.9 * spinSpeed), 6.0) * smoothstep(0.58, 0.48, r);
            float dialRings = pow(0.5 + 0.5 * sin(r * 20.0), 12.0) * ringBand;
            float sweep = pow(0.5 + 0.5 * sin(ang * 2.0 - uTime * 2.4 * spinSpeed), 10.0);
            pattern = ((gearOuter + gearInner) * 0.28 + dialRings * 0.36 + sweep * 0.22 + subDepth * 0.6) * (0.78 + uBeatPulse * 0.42);
            col = mix(uColorB, uColorA, clamp(dialRings + gearOuter * 0.6, 0.0, 1.0));
            col = mix(col, uColorC, sweep * 0.75);
          } else {
            // Mode 7: Hypernova Overdrive Challenge — kaleidoscopic star-mandala & counter-rotating energy spirals
            float ang = atan(p.y, p.x);
            float starA = pow(0.5 + 0.5 * sin(ang * 10.0 + r * 14.0 - uTime * 3.2 * spinSpeed), 4.0);
            float starB = pow(0.5 + 0.5 * sin(ang * 10.0 - r * 14.0 + uTime * 2.8 * spinSpeed), 4.0);
            float shockRings = pow(0.5 + 0.5 * sin(r * 26.0 - uTime * 4.8 * spinSpeed), 8.0);
            float kaleidoscope = starA * starB * 1.4 + (starA + starB) * 0.16;
            pattern = (kaleidoscope * 0.34 + shockRings * 0.34 + subDepth * 0.65) * (0.82 + uBeatPulse * 0.45);
            col = mix(uColorA, uColorB, starB);
            col = mix(col, uColorC, shockRings * 0.8);
          }

          vec3 skaterCol = mix(uColorA, uColorC, 0.5);
          vec3 fresnelCol = mix(uColorB, vec3(0.88, 0.97, 1.0), 0.5) * fresnel * (0.12 + uBeatPulse * 0.06);
          vec3 specCol = mix(uColorB, vec3(1.0, 0.99, 0.96), 0.65) * (specCore * 0.34 + microGlint * 0.85);
          vec3 finalCol = col * pattern + skaterCol * skaterGlow + fresnelCol + specCol;
          float alpha = clamp((pattern * uStrength + skaterGlow * 0.52 + fresnel * 0.11 + specCore * 0.20 + microGlint * 0.44) * rimFade, 0.0, 0.52);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    });
    const iceEffectMesh = new THREE.Mesh(iceGeo, this.iceEffectMat);
    iceEffectMesh.position.y = 0.005;
    this.group.add(iceEffectMesh);

    // 3. Dynamic persistent skate-blade scratch marks canvas etched in real time
    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = 1024;
    this.scratchCanvas.height = 1024;
    this.scratchCtx = this.scratchCanvas.getContext('2d')!;
    this.scratchTex = new THREE.CanvasTexture(this.scratchCanvas);
    this.scratchTex.colorSpace = THREE.SRGBColorSpace;
    this.scratchTex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.texturesToWarmup.push(this.scratchTex);

    this.scratchMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: this.scratchTex },
        uTime: { value: 0 },
        uBeatPulse: { value: 0 },
        uShimmerColor: { value: new THREE.Color(0xc8f6ff) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uBeatPulse;
        uniform vec3 uShimmerColor;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.015) discard;

          // Traveling specular ice-groove glint & micro-crystalline frost sparkle along carved blades
          float sweep = 0.5 + 0.5 * sin((vUv.x * 18.0 + vUv.y * 14.0) - uTime * 3.4);
          float specWave = pow(sweep, 3.0);
          vec2 cell = floor(vUv * 260.0);
          float rnd = hash21(cell);
          float sparkle = step(0.72, rnd) * (0.5 + 0.5 * sin(uTime * (7.0 + rnd * 8.0) + rnd * 25.0));

          vec3 col = tex.rgb * (0.95 + specWave * 0.55 + uBeatPulse * 0.25);
          col += uShimmerColor * (specWave * 0.42 + sparkle * 0.65);
          float alpha = clamp(tex.a * (0.82 + specWave * 0.28 + sparkle * 0.22), 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const scratchMesh = new THREE.Mesh(iceGeo, this.scratchMat);
    scratchMesh.position.y = 0.01;
    this.group.add(scratchMesh);

    // 4. Delicate 1024x1024 center-ice frosted snowflake decal
    const emblemTex = this.createCenterIceEmblemTexture();
    this.texturesToWarmup.push(emblemTex);
    this.centerEmblemMat = new THREE.MeshBasicMaterial({
      map: emblemTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const emblemPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.8), this.centerEmblemMat);
    emblemPlane.rotation.x = -Math.PI / 2;
    emblemPlane.position.y = 0.012;
    this.group.add(emblemPlane);

    // 5. Crisp inner championship rink oval line painted under the ice
    const innerLinePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      innerLinePts.push(
        new THREE.Vector3(
          Math.cos(a) * (RINK_WORLD_RX - 0.85),
          0.014,
          Math.sin(a) * (RINK_WORLD_RZ - 0.72)
        )
      );
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(innerLinePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x9ceeff,
      transparent: true,
      opacity: 0.44,
    });
    this.group.add(new THREE.Line(lineGeo, lineMat));

    // Snowy amphitheater ground skirt surrounding the oval rink
    const groundGeo = new THREE.RingGeometry(0.1, 70, 96, 18);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const gx = gPos.getX(i);
      const gz = gPos.getZ(i);
      const normDist = Math.hypot(gx / (RINK_WORLD_RX + 0.65), gz / (RINK_WORLD_RZ + 0.65));
      if (normDist > 1.06) {
        const rise = Math.pow(Math.min(1.65, normDist - 1.06), 1.45) * 2.2;
        const undul = Math.sin(gx * 0.14) * Math.cos(gz * 0.14) * 0.32;
        gPos.setY(i, -0.18 + rise + undul);
      } else {
        gPos.setY(i, -0.75);
      }
    }
    groundGeo.computeVertexNormals();
    this.snowGroundMat = new THREE.MeshStandardMaterial({
      color: 0x223a60,
      roughness: 0.7,
      metalness: 0.08,
    });
    const snowGround = new THREE.Mesh(groundGeo, this.snowGroundMat);
    snowGround.receiveShadow = true;
    this.group.add(snowGround);
  }

  private createCenterIceEmblemTexture(): THREE.CanvasTexture {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const c = size * 0.5;

    ctx.strokeStyle = 'rgba(205, 246, 255, 0.94)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(c, c, 424, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 356, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, 384, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + cos * 330, c + sin * 330);
      ctx.stroke();

      for (const dist of [136, 224, 290]) {
        const bx = c + cos * dist;
        const by = c + sin * dist;
        const bLen = dist > 260 ? 44 : 68;
        for (const dir of [-1, 1]) {
          const ba = a + dir * 0.62;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * bLen, by + Math.sin(ba) * bLen);
          ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  private buildArenaArchitectureAndGarlands(): void {
    const segments = 96;

    // 1. Polished Mahogany Wood Dasher Boards
    const woodTex = this.createMahoganyWoodTexture();
    this.texturesToWarmup.push(woodTex);

    const outerShape = this.createOvalShape(RINK_WORLD_RX + 0.68, RINK_WORLD_RZ + 0.68, segments);
    const innerHole = this.createOvalShape(RINK_WORLD_RX - 0.02, RINK_WORLD_RZ - 0.02, segments);
    outerShape.holes.push(innerHole);

    const wallGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.94,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 2,
      curveSegments: segments,
    });
    wallGeo.rotateX(Math.PI / 2);
    wallGeo.translate(0, 0.94, 0);

    this.mahoganyMat = new THREE.MeshPhysicalMaterial({
      map: woodTex,
      color: 0x6b2f20,
      roughness: 0.24,
      metalness: 0.1,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const wallMesh = new THREE.Mesh(wallGeo, this.mahoganyMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    this.group.add(wallMesh);

    // 2. Brushed Gold Metallic Top Rail & Lower Kickplate Trim
    this.goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf2c96b,
      roughness: 0.22,
      metalness: 0.88,
      emissive: 0x3b2606,
      emissiveIntensity: 0.18,
    });

    const railShape = this.createOvalShape(RINK_WORLD_RX + 0.74, RINK_WORLD_RZ + 0.74, segments);
    const railHole = this.createOvalShape(RINK_WORLD_RX - 0.07, RINK_WORLD_RZ - 0.07, segments);
    railShape.holes.push(railHole);
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    railGeo.rotateX(Math.PI / 2);
    railGeo.translate(0, 1.07, 0);
    const railMesh = new THREE.Mesh(railGeo, this.goldTrimMat);
    railMesh.receiveShadow = true;
    this.group.add(railMesh);

    // Lower gold kickplate ring along the ice edge
    const kickPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      kickPts.push(
        new THREE.Vector3(Math.cos(a) * (RINK_WORLD_RX - 0.01), 0.11, Math.sin(a) * (RINK_WORLD_RZ - 0.01))
      );
    }
    const kickGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(kickPts, true), 128, 0.055, 8, true);
    this.group.add(new THREE.Mesh(kickGeo, this.goldTrimMat));

    // 3. Frosted Glass Safety Barrier & Gold Stanchions around the back/sides (low/open in front for clear camera sightline)
    const glassHeight = 1.15;
    const glassSegs = 80;
    const glassPositions: number[] = [];
    const glassNormals: number[] = [];
    const glassIndices: number[] = [];
    const rxGlass = RINK_WORLD_RX + 0.34;
    const rzGlass = RINK_WORLD_RZ + 0.34;

    for (let i = 0; i <= glassSegs; i++) {
      // Span around the back & sides (-195 deg to +15 deg, keeping front camera sightline crystal clear)
      const a = -Math.PI * 1.06 + (i / glassSegs) * (Math.PI * 1.12);
      const gx = Math.cos(a) * rxGlass;
      const gz = Math.sin(a) * rzGlass;
      const nx = -Math.cos(a);
      const nz = -Math.sin(a);

      glassPositions.push(gx, 1.08, gz);
      glassPositions.push(gx, 1.08 + glassHeight, gz);
      glassNormals.push(nx, 0, nz, nx, 0, nz);

      if (i < glassSegs) {
        const base = i * 2;
        glassIndices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    const glassGeo = new THREE.BufferGeometry();
    glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(glassPositions, 3));
    glassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(glassNormals, 3));
    glassGeo.setIndex(glassIndices);

    const frostedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8eeff,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.group.add(new THREE.Mesh(glassGeo, frostedGlassMat));

    // Gold stanchion posts holding the frosted glass barrier
    const stanchionCount = 15;
    const stanchionGeo = new THREE.CylinderGeometry(0.045, 0.055, glassHeight + 0.08, 10);
    const stanchionInst = new THREE.InstancedMesh(stanchionGeo, this.goldTrimMat, stanchionCount);
    const sDummy = new THREE.Object3D();
    for (let i = 0; i < stanchionCount; i++) {
      const a = -Math.PI * 1.06 + (i / (stanchionCount - 1)) * (Math.PI * 1.12);
      sDummy.position.set(Math.cos(a) * rxGlass, 1.08 + glassHeight * 0.5, Math.sin(a) * rzGlass);
      sDummy.updateMatrix();
      stanchionInst.setMatrixAt(i, sDummy.matrix);
    }
    stanchionInst.instanceMatrix.needsUpdate = true;
    this.group.add(stanchionInst);

    // 4. Luminous inner arena LED ribbon along the dasher board
    const ledPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      ledPts.push(
        new THREE.Vector3(
          Math.cos(a) * (RINK_WORLD_RX - 0.04),
          0.74,
          Math.sin(a) * (RINK_WORLD_RZ - 0.04)
        )
      );
    }
    const ledCurve = new THREE.CatmullRomCurve3(ledPts, true);
    const ledGeo = new THREE.TubeGeometry(ledCurve, 128, 0.048, 8, true);
    this.ledStripMaterial = new THREE.MeshStandardMaterial({
      color: 0x7ce8ff,
      emissive: 0x7ce8ff,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });
    this.group.add(new THREE.Mesh(ledGeo, this.ledStripMaterial));

    // 5. Dual-tier Glowing Fairy-Light Garlands draped between the 12 perimeter lamp posts
    const postCount = 12;
    const postRx = RINK_WORLD_RX + 1.05;
    const postRz = RINK_WORLD_RZ + 1.05;
    const postTopY = 3.24;

    const bulbGeo = new THREE.SphereGeometry(0.095, 10, 8);
    this.bulbWarmMat = new THREE.MeshStandardMaterial({
      color: 0xfff4c8,
      emissive: 0xffd573,
      emissiveIntensity: 1.95,
      roughness: 0.14,
    });
    this.bulbIceMat = new THREE.MeshStandardMaterial({
      color: 0xe6faff,
      emissive: 0x7ce8ff,
      emissiveIntensity: 1.75,
      roughness: 0.14,
    });

    const bulbsPerSpan = 9;
    const warmTotal = postCount * 5;
    const iceTotal = postCount * 4;
    const warmInst = new THREE.InstancedMesh(bulbGeo, this.bulbWarmMat, warmTotal);
    const iceInst = new THREE.InstancedMesh(bulbGeo, this.bulbIceMat, iceTotal);
    const dummy = new THREE.Object3D();
    const cablePointsAll: THREE.Vector3[] = [];
    let wIdx = 0;
    let iIdx = 0;

    for (let i = 0; i < postCount; i++) {
      const a0 = (i / postCount) * Math.PI * 2;
      const a1 = ((i + 1) / postCount) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a0) * postRx, postTopY, Math.sin(a0) * postRz);
      const p1 = new THREE.Vector3(Math.cos(a1) * postRx, postTopY, Math.sin(a1) * postRz);

      for (let s = 0; s < 12; s++) {
        const t = s / 12;
        const pt = new THREE.Vector3().lerpVectors(p0, p1, t);
        pt.y -= Math.sin(t * Math.PI) * 0.68;
        cablePointsAll.push(pt);
      }

      for (let b = 1; b <= bulbsPerSpan; b++) {
        const t = b / (bulbsPerSpan + 1);
        const pt = new THREE.Vector3().lerpVectors(p0, p1, t);
        pt.y -= Math.sin(t * Math.PI) * 0.68 + 0.08;
        dummy.position.copy(pt);
        dummy.scale.setScalar(b % 2 === 1 ? 1.05 : 0.82);
        dummy.updateMatrix();
        if (b % 2 === 1 && wIdx < warmTotal) {
          warmInst.setMatrixAt(wIdx++, dummy.matrix);
        } else if (iIdx < iceTotal) {
          iceInst.setMatrixAt(iIdx++, dummy.matrix);
        }
      }
    }
    warmInst.instanceMatrix.needsUpdate = true;
    iceInst.instanceMatrix.needsUpdate = true;
    this.group.add(warmInst, iceInst);

    const cableCurve = new THREE.CatmullRomCurve3(cablePointsAll, true);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 144, 0.022, 5, true);
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x1e283b, roughness: 0.65 });
    this.group.add(new THREE.Mesh(cableGeo, cableMat));
  }

  /**
   * Grand stepped stadium seating tiers, glowing VIP balcony rails, architectural steel light gantries,
   * and warm/cool crowd gallery bokeh lights for unmistakable 3D championship arena depth.
   */
  private buildDistantSeatingAndBokeh(): void {
    const tierMat = new THREE.MeshStandardMaterial({
      color: 0x0e1930,
      roughness: 0.72,
      metalness: 0.22,
    });
    this.balconyRailMat = new THREE.MeshStandardMaterial({
      color: 0x7ce8ff,
      emissive: 0x3ba8e8,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });

    // 4 stepped curved arena amphitheater tiers around the rear & side panorama
    for (let t = 0; t < 4; t++) {
      const rx = RINK_WORLD_RX * (1.36 + t * 0.22);
      const rz = RINK_WORLD_RZ * (1.42 + t * 0.22);
      const yBase = 1.45 + t * 2.05;
      const segs = 48;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = -Math.PI * 1.12 + (i / segs) * (Math.PI * 1.24);
        pts.push(new THREE.Vector3(Math.cos(a) * rx, yBase, Math.sin(a) * rz));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false);
      const geo = new THREE.TubeGeometry(curve, 54, 0.85, 6, false);
      this.group.add(new THREE.Mesh(geo, tierMat));

      // Glowing balcony trim strip along each stadium tier
      if (t === 0 || t === 2) {
        const railPts = pts.map((p) => new THREE.Vector3(p.x * 0.985, p.y + 0.62, p.z * 0.985));
        const railCurve = new THREE.CatmullRomCurve3(railPts, false);
        const railGeo = new THREE.TubeGeometry(railCurve, 54, 0.06, 6, false);
        this.group.add(new THREE.Mesh(railGeo, this.balconyRailMat));
      }
    }

    // Architectural Steel Stadium Light-Gantry Towers & Blazing Overhead Floodlight Banks
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x2c4264,
      roughness: 0.26,
      metalness: 0.88,
      envMapIntensity: 1.4,
    });
    this.gantryLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdaf6ff,
      emissiveIntensity: 2.45,
      roughness: 0.08,
    });
    const floodHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xc8f4ff) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float core = exp(-dot(p, p) * 4.5);
          float streak = exp(-abs(p.y) * 9.0) * exp(-abs(p.x) * 1.4) * 0.55;
          float alpha = clamp((core * 0.52 + streak * 0.42), 0.0, 0.78);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const towerAngles = [-Math.PI * 0.82, -Math.PI * 0.58, -Math.PI * 0.42, -Math.PI * 0.18];
    const towerRx = RINK_WORLD_RX * 1.24;
    const towerRz = RINK_WORLD_RZ * 1.28;
    const towerH = 12.6;
    const diagGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.6, 6);
    const haloGeo = new THREE.PlaneGeometry(5.2, 2.2);

    for (const a of towerAngles) {
      const tx = Math.cos(a) * towerRx;
      const tz = Math.sin(a) * towerRz;
      const towerGrp = new THREE.Group();
      towerGrp.position.set(tx, 0, tz);
      towerGrp.lookAt(0, 0, 0);

      // Twin angled steel pylon legs
      const legGeo = new THREE.CylinderGeometry(0.14, 0.24, towerH, 8);
      const legL = new THREE.Mesh(legGeo, trussMat);
      legL.position.set(-0.55, towerH * 0.5, 0);
      legL.rotation.z = -0.04;
      const legR = new THREE.Mesh(legGeo, trussMat);
      legR.position.set(0.55, towerH * 0.5, 0);
      legR.rotation.z = 0.04;
      towerGrp.add(legL, legR);

      // Horizontal crossbars & architectural X-bracing struts
      const barGeo = new THREE.BoxGeometry(1.12, 0.12, 0.16);
      for (const yBar of [3.4, 6.8, 10.2]) {
        const bar = new THREE.Mesh(barGeo, trussMat);
        bar.position.set(0, yBar, 0);
        towerGrp.add(bar);

        const strutA = new THREE.Mesh(diagGeo, trussMat);
        strutA.position.set(0, yBar - 1.7, 0);
        strutA.rotation.z = 0.34;
        const strutB = new THREE.Mesh(diagGeo, trussMat);
        strutB.position.set(0, yBar - 1.7, 0);
        strutB.rotation.z = -0.34;
        towerGrp.add(strutA, strutB);
      }

      // Cantilevered spotlight rig head angled down toward center ice
      const headHousing = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.74, 0.68), trussMat);
      headHousing.position.set(0, towerH + 0.1, 0.65);
      headHousing.rotation.x = 0.42;
      towerGrp.add(headHousing);

      // Glowing floodlight array lamps + subtle anamorphic lens-flare halo
      const lampGeo = new THREE.BoxGeometry(2.34, 0.46, 0.12);
      const lampMesh = new THREE.Mesh(lampGeo, this.gantryLightMat);
      lampMesh.position.set(0, towerH + 0.02, 0.98);
      lampMesh.rotation.x = 0.42;
      towerGrp.add(lampMesh);

      const haloMesh = new THREE.Mesh(haloGeo, floodHaloMat);
      haloMesh.position.set(0, towerH + 0.0, 1.08);
      haloMesh.rotation.x = 0.42;
      towerGrp.add(haloMesh);

      this.group.add(towerGrp);
    }

    // Sweeping dual-rail overhead stadium catwalk arch connecting the rear light towers
    const archPts: THREE.Vector3[] = [];
    const archPtsUpper: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const a = -Math.PI * 0.86 + (i / 32) * (Math.PI * 0.72);
      const archY = towerH + 0.45 + Math.sin((i / 32) * Math.PI) * 1.8;
      archPts.push(new THREE.Vector3(Math.cos(a) * towerRx, archY, Math.sin(a) * towerRz));
      archPtsUpper.push(new THREE.Vector3(Math.cos(a) * towerRx, archY + 0.65, Math.sin(a) * towerRz));
    }
    const archCurve = new THREE.CatmullRomCurve3(archPts, false);
    const archCurveUpper = new THREE.CatmullRomCurve3(archPtsUpper, false);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.16, 8, false), trussMat));
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(archCurveUpper, 44, 0.09, 6, false), trussMat));

    // Distant warm/cool arena crowd & gallery bokeh lights (instanced glowing orbs)
    const bokehCount = 140;
    const bokehGeo = new THREE.SphereGeometry(0.22, 8, 6);
    this.bokehMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bokehInst = new THREE.InstancedMesh(bokehGeo, this.bokehMat, bokehCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < bokehCount; i++) {
      const a = -Math.PI * 1.12 + (i / (bokehCount - 1)) * (Math.PI * 1.24);
      const tier = i % 4;
      const rx = RINK_WORLD_RX * (1.35 + tier * 0.22 + ((i * 7) % 5) * 0.025);
      const rz = RINK_WORLD_RZ * (1.41 + tier * 0.22 + ((i * 11) % 5) * 0.025);
      const y = 2.15 + tier * 2.05 + ((i * 13) % 7) * 0.22;
      dummy.position.set(Math.cos(a) * rx, y, Math.sin(a) * rz);
      dummy.scale.setScalar(0.55 + (i % 4) * 0.24);
      dummy.updateMatrix();
      bokehInst.setMatrixAt(i, dummy.matrix);

      if (i % 3 === 0) color.setHex(0xffdf8e);
      else if (i % 3 === 1) color.setHex(0x88e6ff);
      else color.setHex(0xffc6e0);
      bokehInst.setColorAt(i, color);
    }
    bokehInst.instanceMatrix.needsUpdate = true;
    if (bokehInst.instanceColor) bokehInst.instanceColor.needsUpdate = true;
    this.group.add(bokehInst);
  }

  private populateArenaProps(propsRoot: THREE.Object3D): void {
    const lampTemplate = propsRoot.getObjectByName('ArenaLampPost');
    const crystalTemplate = propsRoot.getObjectByName('IceCrystalCluster');
    const pineTemplate = propsRoot.getObjectByName('SnowPine');

    if (lampTemplate) {
      const postCount = 12;
      const postRx = RINK_WORLD_RX + 1.05;
      const postRz = RINK_WORLD_RZ + 1.05;
      for (let i = 0; i < postCount; i++) {
        const a = (i / postCount) * Math.PI * 2;
        const clone = lampTemplate.clone(true);
        clone.position.set(Math.cos(a) * postRx, 0, Math.sin(a) * postRz);
        clone.rotation.y = -a + Math.PI * 0.5;
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        this.group.add(clone);
      }
    }

    if (crystalTemplate) {
      const crystalSpots = [
        { a: -Math.PI * 0.88, rMult: 1.18, scale: 1.25 },
        { a: -Math.PI * 0.68, rMult: 1.2, scale: 1.45 },
        { a: -Math.PI * 0.5, rMult: 1.22, scale: 1.65 },
        { a: -Math.PI * 0.32, rMult: 1.2, scale: 1.4 },
        { a: -Math.PI * 0.12, rMult: 1.18, scale: 1.2 },
        { a: Math.PI * 0.08, rMult: 1.22, scale: 1.1 },
        { a: Math.PI * 0.92, rMult: 1.22, scale: 1.1 },
      ];
      for (const spot of crystalSpots) {
        const clone = crystalTemplate.clone(true);
        clone.position.set(
          Math.cos(spot.a) * RINK_WORLD_RX * spot.rMult,
          -0.05,
          Math.sin(spot.a) * RINK_WORLD_RZ * spot.rMult
        );
        clone.scale.setScalar(spot.scale);
        clone.rotation.y = spot.a * 1.7;
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            const srcMat = child.material;
            const mat = new THREE.MeshPhysicalMaterial({
              color: srcMat.color.clone(),
              emissive: srcMat.emissive.clone(),
              emissiveIntensity: srcMat.emissiveIntensity,
              roughness: 0.08,
              metalness: 0.22,
              clearcoat: 1.0,
              clearcoatRoughness: 0.04,
              iridescence: 0.65,
              iridescenceIOR: 1.38,
              envMapIntensity: 1.9,
            });
            child.material = mat;
            this.crystalMaterials.push(mat);
          }
        });
        this.group.add(clone);
      }
    }

    if (pineTemplate) {
      // Frame the outer alpine horizon behind the stadium bowl so the architectural stadium shines
      const pineCount = 16;
      for (let i = 0; i < pineCount; i++) {
        const a = (i / pineCount) * Math.PI * 2;
        if (Math.sin(a) > 0.35) continue;
        const rMult = 2.08 + (i % 3) * 0.16;
        const clone = pineTemplate.clone(true);
        clone.position.set(
          Math.cos(a) * RINK_WORLD_RX * rMult,
          1.4 + (i % 2) * 0.6,
          Math.sin(a) * RINK_WORLD_RZ * rMult
        );
        const s = 1.45 + (i % 4) * 0.24;
        clone.scale.setScalar(s);
        clone.rotation.y = i * 1.13;
        this.group.add(clone);
      }
    }
  }

  private buildAuroraAndSpotBeams(): void {
    // 1. Primary panoramic aurora curtain positioned to shimmer right above the stadium rim
    const auroraGeo = new THREE.CylinderGeometry(36, 39, 15, 72, 12, true, Math.PI * 0.52, Math.PI * 0.96);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.78 },
        uColorA: { value: new THREE.Color(0x52e5ff) },
        uColorB: { value: new THREE.Color(0x6cf2c8) },
        uColorC: { value: new THREE.Color(0xc58cff) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.x * 10.0 + uTime * 0.9) * 1.8 + cos(uv.x * 18.0 - uTime * 1.3) * 0.8;
          pos.z += wave * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        varying vec2 vUv;
        void main() {
          float vertFade = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
          float horizFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          float curtain = 0.55 + 0.45 * sin(vUv.x * 26.0 + uTime * 1.4 + sin(vUv.y * 5.0 - uTime));
          float shimmer = 0.65 + 0.35 * sin(vUv.x * 48.0 - uTime * 2.1);
          vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.6, vUv.y));
          col = mix(col, uColorC, 0.45 * sin(vUv.x * 6.0 + uTime * 0.6) + 0.45);
          float alpha = vertFade * horizFade * curtain * shimmer * uIntensity * 0.72;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const auroraMesh = new THREE.Mesh(auroraGeo, this.auroraMat);
    auroraMesh.position.set(0, 11.2, 4.5);
    this.group.add(auroraMesh);

    // 2. High-Combo Overhead Shimmering 3D Aurora Ribbon Canopy
    const comboGeo = new THREE.PlaneGeometry(48, 9.5, 64, 8);
    this.comboAuroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.18 },
        uColorA: { value: new THREE.Color(0x62f5d0) },
        uColorB: { value: new THREE.Color(0xffe082) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float arch = -pow((uv.x - 0.5) * 2.0, 2.0) * 4.2;
          float wave = sin(uv.x * 9.0 + uTime * 1.8) * 1.4 + cos(uv.x * 16.0 - uTime * 2.4) * 0.5;
          pos.y += arch + wave * 0.6;
          pos.z += sin(uv.x * 7.0 - uTime * 1.2) * 2.2;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float vFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          float hFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float streaks = 0.5 + 0.5 * sin(vUv.x * 38.0 + uTime * 3.0 + vUv.y * 4.0);
          vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(vUv.x * 5.0 - uTime * 1.1));
          gl_FragColor = vec4(col, vFade * hFade * streaks * uIntensity * 0.64);
        }
      `,
    });
    const comboRibbon = new THREE.Mesh(comboGeo, this.comboAuroraMat);
    comboRibbon.position.set(0, 12.6, -12.0);
    comboRibbon.rotation.x = 0.24;
    this.group.add(comboRibbon);

    // 2b. Dynamic Weather Event: Sweeping Upper-Arena Northern Lights Aurora Ribbon Arc
    const sweepGeo = new THREE.PlaneGeometry(76, 13.5, 96, 12);
    this.sweepAuroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSweepPhase: { value: 0 },
        uIntensity: { value: 0.0 },
        uBeatPulse: { value: 0.0 },
        uColorA: { value: new THREE.Color(0x36f5b8) },
        uColorB: { value: new THREE.Color(0x48e6ff) },
        uColorC: { value: new THREE.Color(0xb874ff) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSweepPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float sx = (uv.x - 0.5) * 2.0;
          float domeArch = -sx * sx * 5.8;
          float ribbonWave =
            sin(uv.x * 11.0 + uSweepPhase * 1.4) * 2.4 +
            cos(uv.x * 19.0 - uTime * 1.6) * 0.9;
          pos.y += domeArch + ribbonWave * (0.45 + uv.y * 0.55);
          pos.z += sin(uv.x * 6.5 - uSweepPhase * 0.9) * 5.5 + sx * sx * 4.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSweepPhase;
        uniform float uIntensity;
        uniform float uBeatPulse;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        varying vec2 vUv;
        void main() {
          if (uIntensity <= 0.005) discard;
          float vFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
          float hFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

          // Traveling sweeping curtain envelope across the sky
          float sweepFront = 0.5 + 0.5 * sin(vUv.x * 5.2 - uSweepPhase * 1.85);
          float rays = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * 2.6 + sin(vUv.y * 4.0) * 1.8), 2.0);
          float fineShimmer = 0.72 + 0.28 * sin(vUv.x * 84.0 - uTime * 4.2);

          vec3 col = mix(uColorA, uColorB, smoothstep(0.12, 0.62, vUv.y));
          col = mix(col, uColorC, smoothstep(0.45, 0.95, vUv.y) * (0.45 + 0.55 * sweepFront));
          col *= 1.0 + uBeatPulse * 0.34;

          float alpha = vFade * hFade * (0.35 + 0.65 * sweepFront) * rays * fineShimmer * uIntensity * 0.78;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `,
    });
    const sweepRibbon = new THREE.Mesh(sweepGeo, this.sweepAuroraMat);
    sweepRibbon.position.set(0, 17.5, -16.5);
    sweepRibbon.rotation.x = 0.36;
    this.group.add(sweepRibbon);

    // 3. Six Dynamic Volumetric God-Ray Gala Spotlight Cones + Overhead Hero Skater Spotlight Cone
    const beamGeo = new THREE.ConeGeometry(2.6, 22.5, 28, 1, true);
    beamGeo.translate(0, -11.25, 0);
    const towerRx = RINK_WORLD_RX * 1.22;
    const towerRz = RINK_WORLD_RZ * 1.26;
    const beamPositions: Array<[number, number, number]> = [
      [Math.cos(-Math.PI * 0.82) * towerRx, 12.6, Math.sin(-Math.PI * 0.82) * towerRz],
      [Math.cos(-Math.PI * 0.58) * towerRx, 12.6, Math.sin(-Math.PI * 0.58) * towerRz],
      [Math.cos(-Math.PI * 0.42) * towerRx, 12.6, Math.sin(-Math.PI * 0.42) * towerRz],
      [Math.cos(-Math.PI * 0.18) * towerRx, 12.6, Math.sin(-Math.PI * 0.18) * towerRz],
      [-18.5, 13.8, -1.8],
      [18.5, 13.8, -1.8],
    ];

    const createVolumetricBeamMat = (baseOpacity: number) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0x7ce8ff) },
          uOpacity: { value: baseOpacity },
          uTime: { value: 0 },
          uUltraDetail: { value: 1.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying float vViewDist;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mv.xyz);
            vViewDist = length(mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          uniform float uUltraDetail;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying float vViewDist;
          void main() {
            float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.1);
            float vertical = smoothstep(0.04, 0.34, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
            float camFade = smoothstep(6.0, 14.0, vViewDist);
            // Volumetric god-ray shaft striations & subtle floating ice-crystal air motes
            float shafts = 0.72 + 0.28 * sin(vUv.x * 37.699 + uTime * 0.45) * cos(vUv.x * 18.85 - uTime * 0.3);
            float dust = 0.85 + 0.15 * sin(vUv.y * 28.0 - uTime * 1.4 + sin(vUv.x * 24.0) * 2.0);
            float detail = mix(1.0, shafts * dust, uUltraDetail);
            vec3 col = mix(uColor, vec3(0.95, 0.99, 1.0), vertical * 0.18);
            gl_FragColor = vec4(col, edge * vertical * camFade * detail * uOpacity);
          }
        `,
      });

    for (let i = 0; i < beamPositions.length; i++) {
      const mat = createVolumetricBeamMat(0.18);
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.position.set(...beamPositions[i]);
      this.group.add(mesh);
      this.spotBeamMats.push(mat);
      this.spotBeamMeshes.push(mesh);
    }

    // Dedicated overhead hero skater spotlight cone tracking the skater from the arena ceiling
    const heroBeamGeo = new THREE.ConeGeometry(2.35, 16.4, 28, 1, true);
    heroBeamGeo.translate(0, -8.2, 0);
    this.heroSpotBeamMat = createVolumetricBeamMat(0.085);
    this.heroSpotBeamMesh = new THREE.Mesh(heroBeamGeo, this.heroSpotBeamMat);
    this.heroSpotBeamMesh.position.set(0, 15.8, 2.5);
    this.group.add(this.heroSpotBeamMesh);
  }

  private buildThemedArenaAccents(): void {
    // 1. Crystal Rink: Glowing crystalline frost halo arches flanking the rear rink
    const crystalGrp = this.themedAccentGroups.crystal_rink;
    const crystalArchMat = new THREE.MeshStandardMaterial({
      color: 0xbef5ff,
      emissive: 0x5cd8ff,
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.82,
    });
    for (const side of [-1, 1]) {
      const archGeo = new THREE.TorusGeometry(4.2, 0.08, 8, 40, Math.PI);
      const arch = new THREE.Mesh(archGeo, crystalArchMat);
      arch.position.set(side * 12.6, 0.8, -8.8);
      arch.rotation.y = side * -0.45;
      crystalGrp.add(arch);
    }
    this.group.add(crystalGrp);

    // 2. Northern Lights: Twin sweeping vertical Polar Aurora Curtain Pillars around the rear rim
    const auroraGrp = this.themedAccentGroups.northern_lights;
    this.auroraPillarMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(0x36f5c8) },
        uColorB: { value: new THREE.Color(0x9b72ff) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.x += sin(uv.y * 5.0 + uTime * 1.8) * 0.35;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          float hFade = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float bands = 0.55 + 0.45 * sin(vUv.x * 18.0 + uTime * 2.2 + vUv.y * 4.0);
          vec3 col = mix(uColorA, uColorB, vUv.y);
          gl_FragColor = vec4(col, vFade * hFade * bands * 0.62);
        }
      `,
    });
    const pillarGeo = new THREE.PlaneGeometry(5.5, 11.5, 12, 16);
    const auroraAngles = [-Math.PI * 0.76, -Math.PI * 0.5, -Math.PI * 0.24];
    for (const a of auroraAngles) {
      const mesh = new THREE.Mesh(pillarGeo, this.auroraPillarMat);
      mesh.position.set(Math.cos(a) * (RINK_WORLD_RX + 2.4), 6.2, Math.sin(a) * (RINK_WORLD_RZ + 2.4));
      mesh.lookAt(0, 6.2, 0);
      auroraGrp.add(mesh);
    }
    auroraGrp.visible = false;
    this.group.add(auroraGrp);

    // 3. Starlight Gala: Floating Celestial Golden Star Rings & Orbiting Star Orbs
    const starGrp = this.themedAccentGroups.starlight_gala;
    this.starlightRingGroup = new THREE.Group();
    this.starlightRingGroup.position.set(0, 8.6, -10.4);
    const starGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe89e,
      emissive: 0xffd25a,
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.85,
    });
    const starOrbMat = new THREE.MeshBasicMaterial({
      color: 0xfff6d2,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
    });
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.065, 10, 56), starGoldMat);
    outerHalo.rotation.x = Math.PI * 0.36;
    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 10, 48), starGoldMat);
    innerHalo.rotation.x = -Math.PI * 0.28;
    innerHalo.rotation.y = Math.PI * 0.2;
    this.starlightRingGroup.add(outerHalo, innerHalo);

    const orbGeo = new THREE.OctahedronGeometry(0.28, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const orb = new THREE.Mesh(orbGeo, starOrbMat);
      orb.position.set(Math.cos(a) * 4.8, Math.sin(a) * 2.1, Math.sin(a) * 2.4);
      this.starlightRingGroup.add(orb);
    }
    starGrp.add(this.starlightRingGroup);
    starGrp.visible = false;
    this.group.add(starGrp);

    // 4. Royal Ice Palace: Grand Suspended Crystal Chandelier Halo over the arena
    const palaceGrp = this.themedAccentGroups.royal_ice_palace;
    this.chandelierGroup = new THREE.Group();
    this.chandelierGroup.position.set(0, 9.8, -6.5);
    const chandelierGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf4d8ff,
      emissive: 0xd978ff,
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.82,
    });
    const prismDropMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x9cf0ff,
      emissiveIntensity: 1.8,
      roughness: 0.08,
      metalness: 0.45,
    });
    const tierRadii = [4.6, 3.1, 1.65];
    const tierHeights = [0.6, -0.45, -1.35];
    const dropGeo = new THREE.OctahedronGeometry(0.16, 0);
    dropGeo.scale(0.65, 2.2, 0.65);

    for (let t = 0; t < tierRadii.length; t++) {
      const r = tierRadii[t];
      const y = tierHeights[t];
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 8, 48), chandelierGoldMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = y;
      this.chandelierGroup.add(ring);

      const dropCount = 12 - t * 3;
      for (let d = 0; d < dropCount; d++) {
        const a = (d / dropCount) * Math.PI * 2;
        const drop = new THREE.Mesh(dropGeo, prismDropMat);
        drop.position.set(Math.cos(a) * r, y - 0.52, Math.sin(a) * r);
        this.chandelierGroup.add(drop);
      }
    }
    palaceGrp.add(this.chandelierGroup);
    palaceGrp.visible = false;
    this.group.add(palaceGrp);

    // 5. Grand Championship: Golden Triumph Crown Light-Arches & Championship Trophy Spires
    const champGrp = this.themedAccentGroups.grand_championship;
    this.championshipArchMat = new THREE.MeshStandardMaterial({
      color: 0xffe484,
      emissive: 0xffb838,
      emissiveIntensity: 1.65,
      roughness: 0.16,
      metalness: 0.88,
    });
    const champAccentMat = new THREE.MeshStandardMaterial({
      color: 0xffa6d0,
      emissive: 0xff62a8,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.5,
    });
    // Sweeping twin golden championship triumph arches spanning the rear stadium
    for (let i = 0; i < 2; i++) {
      const archGeo = new THREE.TorusGeometry(13.2 + i * 2.2, 0.13, 10, 64, Math.PI);
      const arch = new THREE.Mesh(archGeo, i === 0 ? this.championshipArchMat : champAccentMat);
      arch.position.set(0, 1.0, -11.4 - i * 1.6);
      champGrp.add(arch);
    }
    // Glowing golden crown crystal spires flanking the rear rink
    const spireGeo = new THREE.ConeGeometry(0.42, 4.4, 6);
    const spireAngles = [-Math.PI * 0.85, -Math.PI * 0.65, -Math.PI * 0.35, -Math.PI * 0.15];
    for (const a of spireAngles) {
      const spire = new THREE.Mesh(spireGeo, this.championshipArchMat);
      spire.position.set(Math.cos(a) * (RINK_WORLD_RX + 1.8), 2.6, Math.sin(a) * (RINK_WORLD_RZ + 1.8));
      champGrp.add(spire);
    }
    champGrp.visible = false;
    this.group.add(champGrp);
  }

  private buildChallengeIceRings(): void {
    this.challengeRingPrimaryMat = new THREE.MeshStandardMaterial({
      color: 0x4cf4ff,
      emissive: 0x3ef4ff,
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.65,
      transparent: true,
      opacity: 0.78,
    });
    this.challengeRingSecondaryMat = new THREE.MeshStandardMaterial({
      color: 0xffd452,
      emissive: 0xffb838,
      emissiveIntensity: 1.45,
      roughness: 0.16,
      metalness: 0.72,
      transparent: true,
      opacity: 0.74,
    });

    const ringSpecs = [
      { radius: 3.8, tube: 0.055, segs: 64, ticks: 6, y: 0.032, mat: this.challengeRingPrimaryMat },
      { radius: 6.7, tube: 0.062, segs: 80, ticks: 8, y: 0.038, mat: this.challengeRingSecondaryMat },
      { radius: 9.6, tube: 0.07, segs: 96, ticks: 12, y: 0.044, mat: this.challengeRingPrimaryMat },
    ];
    const diamondGeo = new THREE.OctahedronGeometry(0.24, 0);
    diamondGeo.scale(1.0, 0.35, 1.0);

    for (let i = 0; i < ringSpecs.length; i++) {
      const spec = ringSpecs[i];
      const ringHolder = new THREE.Group();
      ringHolder.position.y = spec.y;

      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius, spec.tube, 8, spec.segs),
        spec.mat
      );
      torus.rotation.x = Math.PI * 0.5;
      ringHolder.add(torus);

      // Orbiting crystalline prism markers / clockwork teeth along each rotating ring
      for (let t = 0; t < spec.ticks; t++) {
        const a = (t / spec.ticks) * Math.PI * 2;
        const marker = new THREE.Mesh(
          diamondGeo,
          t % 2 === 0 ? this.challengeRingPrimaryMat : this.challengeRingSecondaryMat
        );
        marker.position.set(Math.cos(a) * spec.radius, 0.04, Math.sin(a) * spec.radius);
        marker.rotation.y = -a;
        ringHolder.add(marker);
      }

      this.challengeRingMeshes.push(ringHolder);
      this.challengeRingsGroup.add(ringHolder);
    }

    // Scale gently to harmonize with the oval rink proportions
    this.challengeRingsGroup.scale.set(1.24, 1.0, 0.88);
    this.challengeRingsGroup.visible = false;
    this.group.add(this.challengeRingsGroup);
  }

  private buildSnowfall(): void {
    const count = 820;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const layers = new Float32Array(count); // 0 = gentle ambient snow, 1 = high-combo shimmering flurry

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 1] = Math.random() * 21;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 40;
      phases[i] = Math.random() * Math.PI * 2;
      const isFlurry = i >= 400 ? 1.0 : 0.0;
      layers[i] = isFlurry;
      speeds[i] = isFlurry ? 1.05 + Math.random() * 1.15 : 0.62 + Math.random() * 0.72;
      sizes[i] = isFlurry ? 0.2 + Math.random() * 0.24 : 0.16 + Math.random() * 0.16;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));

    this.snowShaderMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTempo: { value: 1.0 },
        uFlurryIntensity: { value: 0.0 },
        uBeatPulse: { value: 0.0 },
        uSnowColor: { value: new THREE.Color(0xeefbff) },
        uFlurryAccent: { value: new THREE.Color(0x9cf2ff) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uTempo;
        uniform float uFlurryIntensity;
        uniform float uBeatPulse;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        attribute float aLayer;
        varying float vAlpha;
        varying float vLayer;
        varying float vSparkle;
        void main() {
          vec3 pos = position;
          float fallMult = 1.0 + uFlurryIntensity * (0.45 + aLayer * 0.65) * uTempo;
          float h = 21.0;
          pos.y = mod(pos.y - uTime * aSpeed * fallMult, h) + 0.25;

          // Swirling diagonal winter breeze & beat-synced shimmer drift
          float windX = uFlurryIntensity * (1.8 + aLayer * 2.4) * uTime;
          float sway = sin(uTime * (0.85 * uTempo) + aPhase + pos.y * 0.22) * (0.55 + uFlurryIntensity * 1.15);
          pos.x = mod(pos.x + windX + sway + 28.0, 56.0) - 28.0;
          pos.z = mod(pos.z + cos(uTime * 0.62 + aPhase) * (0.45 + uFlurryIntensity * 0.9) + 20.0, 40.0) - 20.0;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float layerVis = mix(0.76, smoothstep(0.08, 0.72, uFlurryIntensity) * 0.96, aLayer);
          float heightFade = smoothstep(0.25, 1.8, pos.y) * smoothstep(21.2, 18.2, pos.y);
          vAlpha = layerVis * heightFade;
          vLayer = aLayer;
          vSparkle = 0.5 + 0.5 * sin(uTime * (4.5 * uTempo) + aPhase * 3.0);

          float beatGrow = 1.0 + uBeatPulse * (0.14 + aLayer * 0.22);
          gl_PointSize = clamp(aSize * beatGrow * (290.0 / max(1.0, -mvPos.z)), 0.0, 26.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSnowColor;
        uniform vec3 uFlurryAccent;
        uniform float uBeatPulse;
        varying float vAlpha;
        varying float vLayer;
        varying float vSparkle;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;

          float softDisc = pow(1.0 - d, 1.9);
          float crystalGlint = exp(-d * d * 12.0) * (0.55 + 0.45 * vSparkle) * (0.5 + vLayer * 0.7 + uBeatPulse * 0.4);
          vec3 col = mix(uSnowColor, uFlurryAccent, vLayer * 0.42) + vec3(0.35) * crystalGlint;
          float alpha = clamp((softDisc * 0.85 + crystalGlint * 0.45) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.snowPoints = new THREE.Points(geo, this.snowShaderMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);
  }

  public getActiveArenaThemeId(): ArenaThemeId {
    return this.activeArenaThemeId;
  }

  public getWeatherState(): WeatherState {
    return this.weatherState;
  }

  public getWeatherIntensity(): number {
    return Math.round(this.weatherIntensity * 1000) / 1000;
  }

  public clearBladeScratches(): void {
    if (!this.scratchCtx) return;
    this.scratchCtx.clearRect(0, 0, this.scratchCanvas.width, this.scratchCanvas.height);
    this.scratchTex.needsUpdate = true;
    this.lastLeftBladeX = Number.NaN;
    this.lastLeftBladeY = Number.NaN;
    this.lastRightBladeX = Number.NaN;
    this.lastRightBladeY = Number.NaN;
    this.lastRivalLeftX = Number.NaN;
    this.lastRivalLeftY = Number.NaN;
    this.lastRivalRightX = Number.NaN;
    this.lastRivalRightY = Number.NaN;
  }

  private worldToScratchCanvas(worldX: number, worldZ: number): { x: number; y: number } {
    const u = worldX / (RINK_WORLD_RX * 2) + 0.5;
    const v = 1.0 - (worldZ / (RINK_WORLD_RZ * 2) + 0.5);
    return {
      x: u * this.scratchCanvas.width,
      y: v * this.scratchCanvas.height,
    };
  }

  /**
   * Carves crisp twin landing gouge marks & frost fan arcs into the ice upon jump touchdown.
   */
  public carveLandingMarks(
    worldX: number,
    worldZ: number,
    headingAngle: number,
    intensity = 1.0,
    isGhost = false
  ): void {
    if (!this.scratchCtx) return;
    const center = this.worldToScratchCanvas(worldX, worldZ);
    const fwdX = Math.cos(headingAngle);
    const fwdY = -Math.sin(headingAngle);
    const perpX = -fwdY;
    const perpY = fwdX;
    const len = 10 + intensity * 12;
    const spread = 4.2;

    this.scratchCtx.save();
    this.scratchCtx.lineCap = 'round';
    this.scratchCtx.strokeStyle = isGhost
      ? `rgba(196, 174, 255, ${(0.34 * intensity).toFixed(2)})`
      : `rgba(235, 252, 255, ${Math.min(0.82, 0.48 * intensity).toFixed(2)})`;
    this.scratchCtx.lineWidth = isGhost ? 1.6 : 2.3;

    for (const side of [-1, 1]) {
      const sx = center.x + perpX * spread * side;
      const sy = center.y + perpY * spread * side;
      this.scratchCtx.beginPath();
      this.scratchCtx.moveTo(sx - fwdX * len * 0.45, sy - fwdY * len * 0.45);
      this.scratchCtx.lineTo(sx + fwdX * len * 0.65, sy + fwdY * len * 0.65);
      this.scratchCtx.stroke();
    }

    // Soft frosted impact spray halo on the ice
    const grad = this.scratchCtx.createRadialGradient(center.x, center.y, 1, center.x, center.y, 12 + intensity * 8);
    grad.addColorStop(0, isGhost ? 'rgba(180, 155, 255, 0.22)' : 'rgba(225, 248, 255, 0.34)');
    grad.addColorStop(1, 'rgba(200, 240, 255, 0)');
    this.scratchCtx.fillStyle = grad;
    this.scratchCtx.beginPath();
    this.scratchCtx.arc(center.x, center.y, 12 + intensity * 8, 0, Math.PI * 2);
    this.scratchCtx.fill();
    this.scratchCtx.restore();
    this.scratchTex.needsUpdate = true;
  }

  private carveDualBlades(
    dt: number,
    leftBlade: THREE.Vector3,
    rightBlade: THREE.Vector3,
    turnRate: number,
    jumpHeight: number,
    isSpinning: boolean,
    isGhost: boolean
  ): void {
    if (!this.scratchCtx) return;

    let dirty = false;
    if (!isGhost) {
      // Gentle resurface fade so recent choreography arcs stay shimmering without saturating
      this.scratchFadeAccum += dt;
      if (this.scratchFadeAccum >= 0.32) {
        this.scratchFadeAccum = 0;
        this.scratchCtx.save();
        this.scratchCtx.globalCompositeOperation = 'destination-out';
        this.scratchCtx.fillStyle = 'rgba(0, 0, 0, 0.015)';
        this.scratchCtx.fillRect(0, 0, this.scratchCanvas.width, this.scratchCanvas.height);
        this.scratchCtx.restore();
        dirty = true;
      }
    }

    if (jumpHeight > 0.14) {
      if (isGhost) {
        this.lastRivalLeftX = Number.NaN;
        this.lastRivalLeftY = Number.NaN;
        this.lastRivalRightX = Number.NaN;
        this.lastRivalRightY = Number.NaN;
      } else {
        this.lastLeftBladeX = Number.NaN;
        this.lastLeftBladeY = Number.NaN;
        this.lastRightBladeX = Number.NaN;
        this.lastRightBladeY = Number.NaN;
      }
      if (dirty) this.scratchTex.needsUpdate = true;
      return;
    }

    const lPt = this.worldToScratchCanvas(leftBlade.x, leftBlade.z);
    const rPt = this.worldToScratchCanvas(rightBlade.x, rightBlade.z);

    const prevLX = isGhost ? this.lastRivalLeftX : this.lastLeftBladeX;
    const prevLY = isGhost ? this.lastRivalLeftY : this.lastLeftBladeY;
    const prevRX = isGhost ? this.lastRivalRightX : this.lastRightBladeX;
    const prevRY = isGhost ? this.lastRivalRightY : this.lastRightBladeY;

    const carveBoost = Math.min(1, turnRate * 0.48 + (isSpinning ? 0.55 : 0));
    const baseAlpha = isGhost ? 0.18 + carveBoost * 0.2 : 0.3 + carveBoost * 0.42;
    const strokeRgb = isGhost ? '194, 174, 255' : '222, 248, 255';
    const coreRgb = isGhost ? '220, 210, 255' : '255, 255, 255';

    const drawGroove = (x0: number, y0: number, x1: number, y1: number) => {
      if (!Number.isFinite(x0) || !Number.isFinite(y0)) return;
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist <= 0.45 || dist >= 95) return;

      this.scratchCtx.save();
      this.scratchCtx.lineCap = 'round';
      // Soft outer frost groove edge
      this.scratchCtx.strokeStyle = `rgba(${strokeRgb}, ${(baseAlpha * 0.65).toFixed(2)})`;
      this.scratchCtx.lineWidth = (isGhost ? 1.5 : 2.2) + carveBoost * 1.45;
      this.scratchCtx.beginPath();
      this.scratchCtx.moveTo(x0, y0);
      this.scratchCtx.lineTo(x1, y1);
      this.scratchCtx.stroke();

      // Razor-crisp bright carved steel-blade core
      this.scratchCtx.strokeStyle = `rgba(${coreRgb}, ${Math.min(0.92, baseAlpha * 1.15).toFixed(2)})`;
      this.scratchCtx.lineWidth = (isGhost ? 0.75 : 1.05) + carveBoost * 0.55;
      this.scratchCtx.beginPath();
      this.scratchCtx.moveTo(x0, y0);
      this.scratchCtx.lineTo(x1, y1);
      this.scratchCtx.stroke();
      this.scratchCtx.restore();
      dirty = true;
    };

    drawGroove(prevLX, prevLY, lPt.x, lPt.y);
    drawGroove(prevRX, prevRY, rPt.x, rPt.y);

    // Etch subtle swirling spin rings on the ice during pirouette holds
    if (isSpinning && !isGhost) {
      const cx = (lPt.x + rPt.x) * 0.5;
      const cy = (lPt.y + rPt.y) * 0.5;
      this.scratchCtx.save();
      this.scratchCtx.strokeStyle = 'rgba(232, 252, 255, 0.22)';
      this.scratchCtx.lineWidth = 1.1;
      this.scratchCtx.beginPath();
      this.scratchCtx.arc(cx, cy, 4.5 + Math.random() * 3.5, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2 + 1.4);
      this.scratchCtx.stroke();
      this.scratchCtx.restore();
      dirty = true;
    }

    if (isGhost) {
      this.lastRivalLeftX = lPt.x;
      this.lastRivalLeftY = lPt.y;
      this.lastRivalRightX = rPt.x;
      this.lastRivalRightY = rPt.y;
    } else {
      this.lastLeftBladeX = lPt.x;
      this.lastLeftBladeY = lPt.y;
      this.lastRightBladeX = rPt.x;
      this.lastRightBladeY = rPt.y;
    }

    if (dirty) this.scratchTex.needsUpdate = true;
  }

  private cinematicBoost = 0;
  private baseHemiIntensity = DEFAULT_ARENA_PROFILE.hemiIntensity;
  private baseKeyIntensity = DEFAULT_ARENA_PROFILE.keyLightIntensity;
  private baseRimIntensity = DEFAULT_ARENA_PROFILE.rimLightIntensity;
  private baseIceShimmerStrength = DEFAULT_ARENA_PROFILE.iceShimmerStrength;
  private baseKeyColor = new THREE.Color(DEFAULT_ARENA_PROFILE.keyLightColor);
  private baseRimColor = new THREE.Color(DEFAULT_ARENA_PROFILE.rimLightColor);
  private photoOverride: {
    keyIntensity: number;
    rimIntensity: number;
    spotlightIntensity?: number;
    keyTint?: number;
    rimTint?: number;
    tintBlend?: number;
  } | null = null;

  public setCinematicBoost(boost01: number): void {
    this.cinematicBoost = THREE.MathUtils.clamp(boost01, 0, 1);
    if (!this.photoOverride) {
      this.rimLight.intensity = this.baseRimIntensity * (1 + this.cinematicBoost * 0.65);
      this.keyLight.intensity = this.baseKeyIntensity * (1 + this.cinematicBoost * 0.12);
      this.iceEffectMat.uniforms.uStrength.value =
        this.baseIceShimmerStrength + this.cinematicBoost * 0.22;
      const baseEnv = this.graphicsQuality === 'ultra' ? 2.05 : 1.75;
      this.iceMaterial.envMapIntensity = baseEnv + this.cinematicBoost * 0.45;
    }
  }

  public getBaseLighting(): {
    keyIntensity: number;
    rimIntensity: number;
    hemiIntensity: number;
    spotlightIntensity: number;
  } {
    return {
      keyIntensity: this.baseKeyIntensity,
      rimIntensity: this.baseRimIntensity,
      hemiIntensity: this.baseHemiIntensity,
      spotlightIntensity: Math.round(this.skaterSpot.intensity),
    };
  }

  public snapSpotlightToSkater(pos: THREE.Vector3): void {
    this.skaterSpotTarget.position.copy(pos);
    this.skaterSpotTarget.updateMatrixWorld();
  }

  public setPhotoLightingOverride(
    override: {
      keyIntensity: number;
      rimIntensity: number;
      spotlightIntensity?: number;
      keyTint?: number;
      rimTint?: number;
      tintBlend?: number;
    } | null
  ): void {
    this.photoOverride = override;
    if (!override) {
      this.keyLight.color.copy(this.baseKeyColor);
      this.rimLight.color.copy(this.baseRimColor);
      this.keyLight.intensity = this.baseKeyIntensity * (1 + this.cinematicBoost * 0.12);
      this.rimLight.intensity = this.baseRimIntensity * (1 + this.cinematicBoost * 0.65);
      return;
    }
    this.keyLight.intensity = override.keyIntensity;
    this.rimLight.intensity = override.rimIntensity;
    if (override.spotlightIntensity !== undefined) {
      this.skaterSpot.intensity = override.spotlightIntensity;
    }
    this.keyLight.color.copy(this.baseKeyColor);
    this.rimLight.color.copy(this.baseRimColor);
    const blend = override.tintBlend ?? 0.55;
    if (override.keyTint !== undefined) {
      this.keyLight.color.lerp(new THREE.Color(override.keyTint), blend);
    }
    if (override.rimTint !== undefined) {
      this.rimLight.color.lerp(new THREE.Color(override.rimTint), blend);
    }
  }

  public applyStageTheme(theme: StageTheme): void {
    this.activeTheme = theme;
    const profile = theme.arenaProfile ?? DEFAULT_ARENA_PROFILE;
    const themeId: ArenaThemeId = theme.arenaThemeId ?? 'crystal_rink';
    this.activeArenaThemeId = themeId;

    this.baseHemiIntensity = profile.hemiIntensity;
    this.baseKeyIntensity = profile.keyLightIntensity;
    this.baseRimIntensity = profile.rimLightIntensity;
    this.baseIceShimmerStrength = profile.iceShimmerStrength;
    this.baseKeyColor.setHex(profile.keyLightColor);
    this.baseRimColor.setHex(profile.rimLightColor);

    // 1. Ice PBR tint, planar mirror reflector tint & unique 8-mode ice shader uniforms
    const iceTint = new THREE.Color(theme.rinkTint).lerp(new THREE.Color(profile.icePrimaryColor), 0.28);
    this.iceMaterial.color.copy(iceTint);

    const reflectorMat = this.iceReflector.material as THREE.ShaderMaterial | undefined;
    if (reflectorMat?.uniforms?.color?.value instanceof THREE.Color) {
      reflectorMat.uniforms.color.value.setHex(profile.reflectorColor);
    }

    this.iceEffectMat.uniforms.uMode.value = profile.iceShaderMode;
    this.iceEffectMat.uniforms.uStrength.value = profile.iceShimmerStrength;
    this.iceEffectMat.uniforms.uColorA.value.setHex(profile.icePrimaryColor);
    this.iceEffectMat.uniforms.uColorB.value.setHex(profile.iceSecondaryColor);
    this.iceEffectMat.uniforms.uColorC.value.setHex(profile.iceAccentColor);
    this.scratchMat.uniforms.uShimmerColor.value.setHex(profile.iceSecondaryColor);

    // 1b. Toggle & tint rotating 3D Challenge Ice Pattern Rings
    this.challengePatternActive = Boolean(theme.challengeIcePattern || profile.iceShaderMode >= 5);
    this.challengeRingsGroup.visible = this.challengePatternActive;
    if (this.challengePatternActive) {
      this.challengeRingPrimaryMat.color.setHex(profile.icePrimaryColor);
      this.challengeRingPrimaryMat.emissive.setHex(profile.icePrimaryColor);
      this.challengeRingSecondaryMat.color.setHex(profile.iceAccentColor);
      this.challengeRingSecondaryMat.emissive.setHex(profile.iceSecondaryColor);
    }

    // 2. Distinct themed ambient, key, and rim lighting (constant light count -> zero recompiles)
    this.hemiLight.color.setHex(profile.hemiSkyColor);
    this.hemiLight.groundColor.setHex(profile.hemiGroundColor);
    this.hemiLight.intensity = profile.hemiIntensity;

    this.keyLight.color.setHex(profile.keyLightColor);
    this.keyLight.intensity = profile.keyLightIntensity;

    this.rimLight.color.setHex(profile.rimLightColor);
    this.rimLight.intensity = profile.rimLightIntensity;

    // 3. Matching stadium architecture, dasher boards, metallic trim, ground, snow & sky atmosphere
    this.mahoganyMat.color.setHex(profile.dasherColor);
    this.goldTrimMat.color.setHex(profile.trimColor);
    this.balconyRailMat.color.setHex(profile.balconyRailColor);
    this.balconyRailMat.emissive.setHex(profile.balconyRailColor);
    this.snowGroundMat.color.setHex(profile.groundColor);
    this.snowShaderMat.uniforms.uSnowColor.value.setHex(profile.snowColor);
    this.snowShaderMat.uniforms.uFlurryAccent.value.setHex(theme.auroraColors[0]);

    this.skyTintMat.uniforms.uTintColor.value.setHex(profile.skyTintColor);
    this.skyTintMat.uniforms.uOpacity.value = profile.skyTintOpacity * 0.65;

    this.ledStripMaterial.color.setHex(theme.ringAccentColor);
    this.ledStripMaterial.emissive.setHex(theme.ringAccentColor);

    this.bulbWarmMat.emissive.setHex(theme.cornerGlowColor);
    this.bulbIceMat.emissive.setHex(theme.ringAccentColor);
    this.gantryLightMat.emissive.setHex(theme.ringAccentColor).lerp(new THREE.Color(0xffffff), 0.55);
    this.centerEmblemMat.color.setHex(theme.pathRibbonColor);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(theme.bgTop).lerp(new THREE.Color(theme.bgBottom), 0.42).multiplyScalar(0.68);
      this.scene.fog.density = profile.fogDensity;
    }

    for (const mat of this.crystalMaterials) {
      mat.color.setHex(theme.auroraColors[0]).lerp(new THREE.Color(0xcff6ff), 0.42);
      mat.emissive.setHex(theme.auroraColors[1]);
      mat.emissiveIntensity = 0.68;
    }

    this.auroraMat.uniforms.uColorA.value.setHex(theme.auroraColors[0]);
    this.auroraMat.uniforms.uColorB.value.setHex(theme.auroraColors[1]);
    this.auroraMat.uniforms.uColorC.value.setHex(theme.auroraColors[2]);

    this.comboAuroraMat.uniforms.uColorA.value.setHex(theme.auroraColors[1]);
    this.comboAuroraMat.uniforms.uColorB.value.setHex(theme.auroraColors[2]);

    this.sweepAuroraMat.uniforms.uColorA.value.setHex(0x36f5b8);
    this.sweepAuroraMat.uniforms.uColorB.value.setHex(theme.auroraColors[0]);
    this.sweepAuroraMat.uniforms.uColorC.value.setHex(theme.auroraColors[2]);

    // 4. Toggle themed architectural prop accent groups (non-light meshes only)
    const keys = Object.keys(this.themedAccentGroups) as ArenaThemeId[];
    for (const k of keys) {
      this.themedAccentGroups[k].visible = k === themeId;
    }
  }

  public update(
    dt: number,
    timeSec: number,
    skaterPos: THREE.Vector3,
    beatPulse: number,
    energy: number,
    comboTier: number,
    comboEdgePulse: number,
    turnRate = 0,
    jumpHeight = 0,
    opts?: {
      combo?: number;
      score?: number;
      bpm?: number;
      speedMultiplier?: number;
      isSpinning?: boolean;
      leftBlade?: THREE.Vector3;
      rightBlade?: THREE.Vector3;
      rivalActive?: boolean;
      rivalLeftBlade?: THREE.Vector3;
      rivalRightBlade?: THREE.Vector3;
      rivalTurnRate?: number;
      rivalJumpHeight?: number;
      rivalSpinning?: boolean;
    }
  ): void {
    const combo = opts?.combo ?? 0;
    const score = opts?.score ?? 0;
    const bpm = opts?.bpm ?? 112;
    const speedMult = opts?.speedMultiplier ?? 1;
    const tempoScale = THREE.MathUtils.clamp(bpm / 112, 0.72, 1.55);

    // 1. Dynamic Outdoor Weather Intensity & State Machine driven by combo streaks, score, and tempo
    const comboDrive = Math.min(1, combo / 32);
    const scoreDrive = Math.min(1, score / 24000);
    const targetWeather = Math.min(
      1,
      Math.max(comboDrive * 0.78 + energy * 0.22, scoreDrive * 0.72 + comboTier * 0.16)
    );
    this.weatherIntensity = THREE.MathUtils.lerp(
      this.weatherIntensity,
      targetWeather,
      1 - Math.exp(-dt * 2.2)
    );

    if (this.weatherIntensity >= 0.72 || comboTier >= 3) {
      this.weatherState = 'aurora_flurry';
    } else if (this.weatherIntensity >= 0.44 || comboTier >= 2) {
      this.weatherState = 'aurora_sweep';
    } else if (this.weatherIntensity >= 0.18 || combo >= 5) {
      this.weatherState = 'snow_flurry';
    } else {
      this.weatherState = 'calm';
    }

    this.auroraSweepPhase += dt * (0.48 + this.weatherIntensity * 0.95) * tempoScale;

    this.skaterSpotTarget.position.lerp(skaterPos, Math.min(1, dt * 8.5));
    if (!this.photoOverride) {
      this.skaterSpot.intensity =
        34 + energy * 20 + beatPulse * 16 + comboTier * 12 + this.cinematicBoost * 14;
    }

    // Update unified 8-mode themed ice shader & shimmering blade-carve shader uniforms
    this.iceEffectMat.uniforms.uTime.value = timeSec;
    this.iceEffectMat.uniforms.uBeatPulse.value = beatPulse;
    this.iceEffectMat.uniforms.uComboEnergy.value = Math.min(1, energy * 0.6 + comboTier * 0.25 + comboEdgePulse * 0.4);
    this.iceEffectMat.uniforms.uSpeedMult.value = speedMult;
    this.iceEffectMat.uniforms.uSkaterUv.value.set(
      skaterPos.x / (RINK_WORLD_RX * 2) + 0.5,
      skaterPos.z / (RINK_WORLD_RZ * 2) + 0.5
    );
    this.iceEffectMat.uniforms.uSkaterWorld.value.copy(skaterPos);

    // Animate counter-rotating 3D Challenge Ice Pattern Rings scaled by high-speed beat multiplier
    if (this.challengePatternActive && this.challengeRingMeshes.length >= 3) {
      const spinDrive = (0.45 + speedMult * 0.34) * tempoScale;
      this.challengeRingMeshes[0].rotation.y = timeSec * spinDrive * 1.15;
      this.challengeRingMeshes[1].rotation.y = -timeSec * spinDrive * 0.82;
      this.challengeRingMeshes[2].rotation.y = timeSec * spinDrive * 0.56;
      const pulseGlow = 1.08 + beatPulse * 0.45 + (speedMult - 1) * 0.22;
      this.challengeRingPrimaryMat.emissiveIntensity = pulseGlow;
      this.challengeRingSecondaryMat.emissiveIntensity = pulseGlow * 0.92;
    }

    this.scratchMat.uniforms.uTime.value = timeSec;
    this.scratchMat.uniforms.uBeatPulse.value = beatPulse;

    // Animate active themed arena architectural accents
    if (this.activeArenaThemeId === 'northern_lights') {
      this.auroraPillarMat.uniforms.uTime.value = timeSec;
    } else if (this.activeArenaThemeId === 'starlight_gala') {
      this.starlightRingGroup.rotation.y = timeSec * 0.28;
      this.starlightRingGroup.position.y = 8.6 + Math.sin(timeSec * 1.1) * 0.35;
    } else if (this.activeArenaThemeId === 'royal_ice_palace') {
      this.chandelierGroup.rotation.y = timeSec * 0.22;
      this.chandelierGroup.position.y = 9.8 + Math.sin(timeSec * 1.4) * 0.18;
    } else if (this.activeArenaThemeId === 'grand_championship') {
      this.championshipArchMat.emissiveIntensity = 1.55 + beatPulse * 0.75 + comboTier * 0.25;
    }

    // Etch real-time dual-blade shimmering skate grooves into the ice
    if (opts?.leftBlade && opts?.rightBlade) {
      this.carveDualBlades(
        dt,
        opts.leftBlade,
        opts.rightBlade,
        turnRate,
        jumpHeight,
        Boolean(opts.isSpinning),
        false
      );
    }
    if (opts?.rivalActive && opts.rivalLeftBlade && opts.rivalRightBlade) {
      this.carveDualBlades(
        dt,
        opts.rivalLeftBlade,
        opts.rivalRightBlade,
        opts.rivalTurnRate ?? 0,
        opts.rivalJumpHeight ?? 0,
        Boolean(opts.rivalSpinning),
        true
      );
    }

    const tierBoost = comboTier >= 3 ? 1.0 : comboTier === 2 ? 0.68 : comboTier === 1 ? 0.38 : 0.0;
    this.ledStripMaterial.emissiveIntensity = 1.45 + beatPulse * 0.85 + tierBoost * 0.95 + comboEdgePulse * 0.85;
    this.gantryLightMat.emissiveIntensity = 2.1 + beatPulse * 0.65 + tierBoost * 0.7;

    // Subtle twinkle on fairy-light garlands & distant arena bokeh
    this.bulbWarmMat.emissiveIntensity = 1.85 + Math.sin(timeSec * 3.1) * 0.2 + beatPulse * 0.35;
    this.bulbIceMat.emissiveIntensity = 1.7 + Math.cos(timeSec * 3.7) * 0.25 + beatPulse * 0.45;
    this.bokehMat.opacity = 0.68 + Math.sin(timeSec * 1.9) * 0.1 + beatPulse * 0.16;

    // Multi-layer northern lights auroras reacting to weather intensity, tempo, and beat pulse
    this.auroraMat.uniforms.uTime.value = timeSec * (0.85 + tempoScale * 0.25);
    this.auroraMat.uniforms.uIntensity.value =
      0.56 + energy * 0.32 + tierBoost * 0.58 + this.weatherIntensity * 0.42 + beatPulse * 0.24 + comboEdgePulse * 0.32;

    this.comboAuroraMat.uniforms.uTime.value = timeSec * (0.9 + tempoScale * 0.28);
    const targetComboAurora =
      comboTier >= 1 || this.weatherIntensity > 0.3
        ? 0.34 + tierBoost * 0.62 + this.weatherIntensity * 0.48 + beatPulse * 0.22
        : 0.14;
    this.comboAuroraMat.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      this.comboAuroraMat.uniforms.uIntensity.value,
      targetComboAurora,
      Math.min(1, dt * 4.5)
    );

    // Sweeping upper-sky Northern Lights aurora ribbon arc
    this.sweepAuroraMat.uniforms.uTime.value = timeSec;
    this.sweepAuroraMat.uniforms.uSweepPhase.value = this.auroraSweepPhase;
    this.sweepAuroraMat.uniforms.uBeatPulse.value = beatPulse;
    const sweepTarget =
      this.weatherIntensity > 0.28
        ? THREE.MathUtils.smoothstep(this.weatherIntensity, 0.28, 0.85) * (0.85 + beatPulse * 0.25)
        : 0.0;
    this.sweepAuroraMat.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      this.sweepAuroraMat.uniforms.uIntensity.value,
      sweepTarget,
      Math.min(1, dt * 3.2)
    );

    if (comboTier >= 3) {
      const h = (timeSec * 0.22) % 1;
      this.auroraMat.uniforms.uColorA.value.setHSL(h, 0.88, 0.66);
      this.auroraMat.uniforms.uColorB.value.setHSL((h + 0.33) % 1, 0.88, 0.66);
      this.auroraMat.uniforms.uColorC.value.setHSL((h + 0.66) % 1, 0.88, 0.66);
      this.comboAuroraMat.uniforms.uColorA.value.setHSL((h + 0.2) % 1, 0.9, 0.7);
      this.comboAuroraMat.uniforms.uColorB.value.setHSL((h + 0.55) % 1, 0.9, 0.72);
      this.sweepAuroraMat.uniforms.uColorA.value.setHSL((h + 0.38) % 1, 0.92, 0.66);
      this.sweepAuroraMat.uniforms.uColorB.value.setHSL((h + 0.55) % 1, 0.9, 0.68);
      this.sweepAuroraMat.uniforms.uColorC.value.setHSL((h + 0.78) % 1, 0.9, 0.72);
      this.skaterSpot.color.setHSL((h + 0.15) % 1, 0.75, 0.78);
    } else if (this.activeTheme) {
      this.auroraMat.uniforms.uColorA.value.setHex(this.activeTheme.auroraColors[0]);
      this.auroraMat.uniforms.uColorB.value.setHex(this.activeTheme.auroraColors[1]);
      this.auroraMat.uniforms.uColorC.value.setHex(this.activeTheme.auroraColors[2]);
      this.comboAuroraMat.uniforms.uColorA.value.setHex(this.activeTheme.auroraColors[1]);
      this.comboAuroraMat.uniforms.uColorB.value.setHex(this.activeTheme.auroraColors[2]);
      this.sweepAuroraMat.uniforms.uColorA.value.setHex(0x36f5b8);
      this.sweepAuroraMat.uniforms.uColorB.value.setHex(this.activeTheme.auroraColors[0]);
      this.sweepAuroraMat.uniforms.uColorC.value.setHex(this.activeTheme.auroraColors[2]);
      const spotHex = comboTier >= 2 ? this.activeTheme.auroraColors[1] : this.activeTheme.ringAccentColor;
      this.skaterSpot.color.setHex(spotHex).lerp(new THREE.Color(0xffffff), 0.38);
    }

    for (let i = 0; i < this.spotBeamMeshes.length; i++) {
      const mesh = this.spotBeamMeshes[i];
      const mat = this.spotBeamMats[i];
      const sway = Math.sin(timeSec * (0.65 + i * 0.14) + i * 1.5) * 0.22;
      const targetX = skaterPos.x * 0.62 + Math.cos(timeSec * 0.55 + i * 1.4) * 3.8;
      const targetZ = skaterPos.z * 0.62 + Math.sin(timeSec * 0.55 + i * 1.4) * 2.6;
      mesh.lookAt(targetX, 0, targetZ);
      mesh.rotateX(-Math.PI * 0.5 + sway * 0.14);

      if (comboTier >= 3) {
        mat.uniforms.uColor.value.setHSL((timeSec * 0.25 + i * 0.18) % 1, 0.85, 0.68);
      } else if (this.activeTheme) {
        mat.uniforms.uColor.value.setHex(this.activeTheme.auroraColors[i % 3]);
      }
      mat.uniforms.uTime.value = timeSec + i * 1.7;
      mat.uniforms.uOpacity.value = 0.072 + energy * 0.048 + tierBoost * 0.062 + beatPulse * 0.034;
    }

    // Track the skater smoothly with the overhead hero volumetric spotlight cone
    if (this.heroSpotBeamMesh && this.heroSpotBeamMat) {
      this.heroSpotBeamMesh.lookAt(
        this.skaterSpotTarget.position.x,
        0.2,
        this.skaterSpotTarget.position.z
      );
      this.heroSpotBeamMesh.rotateX(-Math.PI * 0.5);
      this.heroSpotBeamMat.uniforms.uTime.value = timeSec;
      this.heroSpotBeamMat.uniforms.uColor.value.copy(this.skaterSpot.color);
      this.heroSpotBeamMat.uniforms.uOpacity.value =
        0.052 + energy * 0.032 + tierBoost * 0.036 + beatPulse * 0.024;
    }

    // GPU-driven snow & shimmering flurry uniforms (zero per-frame CPU particle loop!)
    this.snowShaderMat.uniforms.uTime.value = timeSec;
    this.snowShaderMat.uniforms.uTempo.value = tempoScale;
    this.snowShaderMat.uniforms.uFlurryIntensity.value = this.weatherIntensity;
    this.snowShaderMat.uniforms.uBeatPulse.value = beatPulse;
  }
}
