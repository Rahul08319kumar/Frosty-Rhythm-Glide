import * as THREE from 'three';
import { getSkaterPose } from '../rhythm/Choreography';
import { WINDOW_GOOD, WINDOW_PERFECT } from '../rhythm/JudgementSystem';
import type { OutfitDefinition } from '../rhythm/Outfits';
import type { StageTheme } from '../rhythm/Tracks';
import type { BeatNote } from '../types';
import { RINK_WORLD_RX, RINK_WORLD_RZ } from './ArenaWorld';

const MAX_BEAT_MARKERS = 16;
const MAX_HOLD_RIBBONS = 6;
const HOLD_RIBBON_SEGMENTS = 18;
const MAX_SHOCKWAVES = 24;
const MAX_GLOW_FLASHES = 8;
const MAX_STARBURSTS = 10;
const MAX_PARTICLES = 640;
const MAX_SHARDS = 220;
const MAX_PRISM_MOTES = 360;
const MAX_FROST_DUST = 480;
const PATH_SEGMENTS = 36;
const TRAIL_MAX_POINTS = 88;

interface BeatMarkerSlot {
  group: THREE.Group;
  disc: THREE.Mesh;
  targetRing: THREE.Mesh;
  approachHalo: THREE.Mesh;
  approachRing: THREE.Mesh;
  snowflake: THREE.Mesh;
  beacon: THREE.Mesh;
  holdRing: THREE.Mesh;
}

interface HoldRibbonSlot {
  group: THREE.Group;
  outerGeo: THREE.BufferGeometry;
  outerMat: THREE.MeshBasicMaterial;
  outerMesh: THREE.Mesh;
  fillGeo: THREE.BufferGeometry;
  fillMat: THREE.MeshBasicMaterial;
  fillMesh: THREE.Mesh;
  endRing: THREE.Mesh;
  endSpire: THREE.Mesh;
}

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxRadius: number;
  riseHeight: number;
}

interface GlowFlashSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxRadius: number;
}

interface StarburstSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxRadius: number;
  spinSpeed: number;
}

interface CrystalParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  swirl: number;
  gravity: number;
  color: THREE.Color;
}

interface IceShardParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  color: THREE.Color;
}

interface PrismMote {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseSize: number;
  swirl: number;
  gravity: number;
  phase: number;
  color: THREE.Color;
}

interface FrostDustParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseSize: number;
  drag: number;
  gravity: number;
  swirl: number;
  phase: number;
  color: THREE.Color;
}

interface BladeTrailNode {
  x: number;
  z: number;
  nx: number;
  nz: number;
  age: number;
  maxAge: number;
}

export function rinkNormToWorld(nx: number, ny: number): { x: number; z: number } {
  return {
    x: nx * (RINK_WORLD_RX * 0.84),
    z: ny * (RINK_WORLD_RZ * 0.84),
  };
}

export class RhythmVisuals3D {
  public readonly group = new THREE.Group();
  public readonly texturesToWarmup: THREE.Texture[] = [];

  private beatMarkers: BeatMarkerSlot[] = [];
  private holdRibbons: HoldRibbonSlot[] = [];
  private shockwaves: ShockwaveSlot[] = [];
  private glowFlashes: GlowFlashSlot[] = [];
  private starbursts: StarburstSlot[] = [];

  // 3D choreography path ribbon on the ice
  private pathBackMesh!: THREE.Mesh;
  private pathCoreMesh!: THREE.Mesh;
  private pathBackGeo!: THREE.BufferGeometry;
  private pathCoreGeo!: THREE.BufferGeometry;
  private pathBackMat!: THREE.MeshBasicMaterial;
  private pathCoreMat!: THREE.MeshBasicMaterial;

  // Shimmering reactive glitter spark trail ribbon behind skater
  private trailNodes: BladeTrailNode[] = [];
  private trailGeo!: THREE.BufferGeometry;
  private trailMat!: THREE.ShaderMaterial;
  private trailMesh!: THREE.Mesh;
  private trailSpawnAccum = 0;

  // Helical 3D spin vortex around skater during freestyle spin hold
  private spinVortexGroup = new THREE.Group();
  private spinVortexRings: THREE.Mesh[] = [];

  // 3D shimmering ice crystal instanced particles (trail + upward spark showers)
  private particles: CrystalParticle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private particleCursor = 0;
  private crystalSpawnAccum = 0;
  private handSparkAccum = 0;
  private prismTrailAccum = 0;

  // Faceted elongated ice crystal shards for dazzling Perfect bursts
  private shards: IceShardParticle[] = [];
  private shardMesh!: THREE.InstancedMesh;
  private shardCursor = 0;

  // Glowing 4-point prism starlight motes (Points with custom additive flare shader)
  private prismMotes: PrismMote[] = [];
  private prismGeo!: THREE.BufferGeometry;
  private prismMat!: THREE.ShaderMaterial;
  private prismPoints!: THREE.Points;
  private prismPositions!: Float32Array;
  private prismColors!: Float32Array;
  private prismSizes!: Float32Array;
  private prismAlphas!: Float32Array;
  private prismPhases!: Float32Array;
  private prismCursor = 0;

  // Fine frosty ice-dust & snow-shaving mist kicked up by skate blades
  private frostDust: FrostDustParticle[] = [];
  private frostDustGeo!: THREE.BufferGeometry;
  private frostDustMat!: THREE.ShaderMaterial;
  private frostDustPoints!: THREE.Points;
  private frostDustPositions!: Float32Array;
  private frostDustColors!: Float32Array;
  private frostDustSizes!: Float32Array;
  private frostDustAlphas!: Float32Array;
  private frostDustPhases!: Float32Array;
  private frostDustCursor = 0;
  private bladeDustAccum = 0;
  private rivalDustAccum = 0;

  private dummy = new THREE.Object3D();
  private snowflakeTex: THREE.Texture | null = null;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.buildPathRibbon();
    this.buildBladeTrail();
    this.buildBeatMarkerPool();
    this.buildHoldRibbonPool();
    this.buildSpinVortex();
    this.buildShockwavePool();
    this.buildGlowFlashPool();
    this.buildStarburstPool();
    this.buildParticleSystem();
    this.buildShardSystem();
    this.buildPrismMoteSystem();
    this.buildFrostDustSystem();
  }

  public async loadAssets(): Promise<void> {
    const loader = new THREE.TextureLoader();
    try {
      const tex = await loader.loadAsync('assets/sprites/snowflake_gem.webp');
      tex.colorSpace = THREE.SRGBColorSpace;
      this.snowflakeTex = tex;
      this.texturesToWarmup.push(tex);
      for (const slot of this.beatMarkers) {
        const mat = slot.snowflake.material as THREE.MeshBasicMaterial;
        mat.map = tex;
        mat.needsUpdate = true;
      }
    } catch {
      // Fallback gracefully if texture missing
    }
  }

  private buildPathRibbon(): void {
    const vertCount = (PATH_SEGMENTS + 1) * 2;
    const indices: number[] = [];
    for (let i = 0; i < PATH_SEGMENTS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    const makeRibbonGeo = () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
      geo.setIndex(indices);
      return geo;
    };

    this.pathBackGeo = makeRibbonGeo();
    this.pathBackMat = new THREE.MeshBasicMaterial({
      color: 0x103566,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pathBackMesh = new THREE.Mesh(this.pathBackGeo, this.pathBackMat);
    this.pathBackMesh.frustumCulled = false;
    this.group.add(this.pathBackMesh);

    this.pathCoreGeo = makeRibbonGeo();
    this.pathCoreMat = new THREE.MeshBasicMaterial({
      color: 0x9ef0ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.pathCoreMesh = new THREE.Mesh(this.pathCoreGeo, this.pathCoreMat);
    this.pathCoreMesh.frustumCulled = false;
    this.group.add(this.pathCoreMesh);
  }

  private buildBladeTrail(): void {
    const vertCount = TRAIL_MAX_POINTS * 2;
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_MAX_POINTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
    this.trailGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
    this.trailGeo.setIndex(indices);
    this.trailGeo.setDrawRange(0, 0);

    this.trailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(0x9ef0ff) },
        uColorB: { value: new THREE.Color(0xffe98a) },
        uOpacity: { value: 0.8 },
        uPerfectBoost: { value: 0 },
        uComboLevel: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        uniform float uPerfectBoost;
        uniform float uComboLevel;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        void main() {
          // vUv.x = 0 (oldest tail) -> 1 (fresh behind skates), vUv.y = 0..1 across width
          float across = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-across * across * 6.5);
          float edgeSheen = smoothstep(0.92, 0.55, across) * 0.42;
          float tailFade = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.94, vUv.x);

          // Animated scrolling crystal glitter speckles along the ribbon
          vec2 glitterGrid = vec2(vUv.x * 42.0 - uTime * 5.2, vUv.y * 5.0);
          vec2 gid = floor(glitterGrid);
          vec2 gfrac = fract(glitterGrid) - 0.5;
          float rnd = hash21(gid);
          float twinkle = 0.5 + 0.5 * sin(uTime * (8.0 + rnd * 9.0) + rnd * 31.4);
          float sparkle = smoothstep(0.32, 0.04, length(gfrac)) * step(0.42 - uPerfectBoost * 0.22 - uComboLevel * 0.08, rnd) * twinkle;

          float shimmerWave = 0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 7.5);
          vec3 col = mix(uColorA, uColorB, clamp(uPerfectBoost * 0.78 + shimmerWave * 0.35 + uComboLevel * 0.14, 0.0, 1.0));
          col += vec3(1.0, 0.97, 0.88) * sparkle * (0.85 + uPerfectBoost * 1.1 + uComboLevel * 0.35);

          float intensity = (core * 0.95 + edgeSheen + sparkle * (0.65 + uPerfectBoost * 0.7)) * tailFade;
          gl_FragColor = vec4(col * (1.0 + uPerfectBoost * 0.45), clamp(intensity * uOpacity, 0.0, 1.0));
        }
      `,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.group.add(this.trailMesh);
  }

  private buildBeatMarkerPool(): void {
    const discGeo = new THREE.CircleGeometry(1.18, 36);
    discGeo.rotateX(-Math.PI / 2);

    const targetRingGeo = new THREE.RingGeometry(0.96, 1.24, 48);
    targetRingGeo.rotateX(-Math.PI / 2);

    const approachHaloGeo = new THREE.RingGeometry(0.92, 1.26, 48);
    approachHaloGeo.rotateX(-Math.PI / 2);

    const approachRingGeo = new THREE.RingGeometry(0.96, 1.22, 48);
    approachRingGeo.rotateX(-Math.PI / 2);

    const sfGeo = new THREE.PlaneGeometry(1.42, 1.42);
    sfGeo.rotateX(-Math.PI / 2);

    // Translucent 3D vertical hologram light-pillar rising from each beat note
    const beaconGeo = new THREE.CylinderGeometry(0.16, 0.92, 2.2, 20, 1, true);
    beaconGeo.translate(0, 1.1, 0);

    for (let i = 0; i < MAX_BEAT_MARKERS; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const disc = new THREE.Mesh(
        discGeo,
        new THREE.MeshBasicMaterial({
          color: 0x05142d,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      disc.position.y = 0.036;

      const targetRing = new THREE.Mesh(
        targetRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7ce8ff,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        })
      );
      targetRing.position.y = 0.044;

      const approachHalo = new THREE.Mesh(
        approachHaloGeo,
        new THREE.MeshBasicMaterial({
          color: 0x061938,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        })
      );
      approachHalo.position.y = 0.048;

      const approachRing = new THREE.Mesh(
        approachRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.98,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      approachRing.position.y = 0.054;

      const snowflake = new THREE.Mesh(
        sfGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      snowflake.position.y = 0.058;

      const beacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7ce8ff,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      );
      beacon.position.y = 0.05;

      // Distinctive outer rotating halo ring shown on sustained hold notes
      const holdRingGeo = new THREE.RingGeometry(1.3, 1.48, 48);
      holdRingGeo.rotateX(-Math.PI / 2);
      const holdRing = new THREE.Mesh(
        holdRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff84e8,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      holdRing.position.y = 0.06;
      holdRing.visible = false;

      grp.add(disc, targetRing, approachHalo, approachRing, snowflake, beacon, holdRing);
      this.group.add(grp);
      this.beatMarkers.push({
        group: grp,
        disc,
        targetRing,
        approachHalo,
        approachRing,
        snowflake,
        beacon,
        holdRing,
      });
    }
  }

  private buildHoldRibbonPool(): void {
    const vertCount = (HOLD_RIBBON_SEGMENTS + 1) * 2;
    const indices: number[] = [];
    for (let i = 0; i < HOLD_RIBBON_SEGMENTS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    const endRingGeo = new THREE.RingGeometry(0.82, 1.15, 42);
    endRingGeo.rotateX(-Math.PI / 2);
    const endSpireGeo = new THREE.ConeGeometry(0.32, 1.8, 6, 1, true);
    endSpireGeo.translate(0, 0.9, 0);

    for (let i = 0; i < MAX_HOLD_RIBBONS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const outerGeo = new THREE.BufferGeometry();
      outerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
      outerGeo.setIndex(indices);
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff7ae8,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.frustumCulled = false;

      const fillGeo = new THREE.BufferGeometry();
      fillGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
      fillGeo.setIndex(indices);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xffe98a,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const fillMesh = new THREE.Mesh(fillGeo, fillMat);
      fillMesh.frustumCulled = false;

      const endRing = new THREE.Mesh(
        endRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffe98a,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      endRing.position.y = 0.056;

      const endSpire = new THREE.Mesh(
        endSpireGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff9ef0,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      endSpire.position.y = 0.06;

      group.add(outerMesh, fillMesh, endRing, endSpire);
      this.group.add(group);
      this.holdRibbons.push({
        group,
        outerGeo,
        outerMat,
        outerMesh,
        fillGeo,
        fillMat,
        fillMesh,
        endRing,
        endSpire,
      });
    }
  }

  private buildSpinVortex(): void {
    this.spinVortexGroup.visible = false;
    const colors = [0xffe98a, 0xff84e8, 0x8ef6ff];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.TorusGeometry(0.95 + i * 0.22, 0.032, 8, 40);
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = Math.PI * 0.5 + (i - 1) * 0.22;
      ring.position.y = 0.55 + i * 0.55;
      this.spinVortexGroup.add(ring);
      this.spinVortexRings.push(ring);
    }
    this.group.add(this.spinVortexGroup);
  }

  private buildShockwavePool(): void {
    const geo = new THREE.RingGeometry(0.84, 1.0, 48);
    geo.rotateX(-Math.PI / 2);

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7ce8ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.position.y = 0.062;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.4,
        maxRadius: 3.0,
        riseHeight: 0,
      });
    }
  }

  private buildGlowFlashPool(): void {
    const geo = new THREE.PlaneGeometry(2.0, 2.0);
    geo.rotateX(-Math.PI / 2);

    for (let i = 0; i < MAX_GLOW_FLASHES; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0xffe484) },
          uOpacity: { value: 0.0 },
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
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float core = pow(max(0.0, 1.0 - d), 2.1);
            float halo = smoothstep(1.0, 0.25, d) * 0.45;
            gl_FragColor = vec4(uColor, (core + halo) * uOpacity);
          }
        `,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.position.y = 0.052;
      this.group.add(mesh);
      this.glowFlashes.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.42,
        maxRadius: 4.5,
      });
    }
  }

  private buildStarburstPool(): void {
    const geo = new THREE.PlaneGeometry(2.0, 2.0);
    geo.rotateX(-Math.PI / 2);

    for (let i = 0; i < MAX_STARBURSTS; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColorA: { value: new THREE.Color(0xffe98a) },
          uColorB: { value: new THREE.Color(0x7ef2ff) },
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uProgress;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float ang = atan(p.y, p.x);

            // Expanding crisp crystal ring + 6-fold snowflake starburst rays
            float ringPos = 0.25 + uProgress * 0.65;
            float ring = exp(-pow((r - ringPos) * 11.0, 2.0));
            float innerRing = exp(-pow((r - ringPos * 0.68) * 14.0, 2.0)) * 0.65;
            float rays = pow(max(0.0, cos(ang * 6.0)), 6.0) * smoothstep(1.0, 0.12, r) * (1.0 - uProgress * 0.65);
            float microRays = pow(max(0.0, cos(ang * 12.0 + 0.5)), 8.0) * smoothstep(0.85, 0.2, r) * 0.5;

            float glow = (ring + innerRing + rays * 0.82 + microRays * 0.45) * smoothstep(1.0, 0.82, r);
            vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(ang * 3.0 + r * 6.0));
            col += vec3(1.0) * ring * 0.45;
            gl_FragColor = vec4(col, clamp(glow * uOpacity, 0.0, 1.0));
          }
        `,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.position.y = 0.068;
      this.group.add(mesh);
      this.starbursts.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.52,
        maxRadius: 4.8,
        spinSpeed: 1.8,
      });
    }
  }

  private buildParticleSystem(): void {
    // Faceted 3D octahedron ice crystal sparkles!
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x99ecff,
      emissiveIntensity: 1.45,
      roughness: 0.1,
      metalness: 0.3,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const initColor = new THREE.Color(0x99ecff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, zeroMat);
      this.particleMesh.setColorAt(i, initColor);
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.6,
        baseScale: 1,
        swirl: 0,
        gravity: 1.8,
        color: new THREE.Color(0x99ecff),
      });
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.particleMesh);
  }

  private buildShardSystem(): void {
    // Elongated faceted ice crystal shards for dazzling Perfect & Aerial Jump bursts
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    geo.scale(0.62, 2.35, 0.62);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbcf6ff,
      emissiveIntensity: 1.95,
      roughness: 0.06,
      metalness: 0.5,
    });
    this.shardMesh = new THREE.InstancedMesh(geo, mat, MAX_SHARDS);
    this.shardMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const initColor = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_SHARDS; i++) {
      this.shardMesh.setMatrixAt(i, zeroMat);
      this.shardMesh.setColorAt(i, initColor);
      this.shards.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.75,
        baseScale: 1,
        color: new THREE.Color(0xffffff),
      });
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.shardMesh);
  }

  private buildPrismMoteSystem(): void {
    this.prismPositions = new Float32Array(MAX_PRISM_MOTES * 3);
    this.prismColors = new Float32Array(MAX_PRISM_MOTES * 3);
    this.prismSizes = new Float32Array(MAX_PRISM_MOTES);
    this.prismAlphas = new Float32Array(MAX_PRISM_MOTES);
    this.prismPhases = new Float32Array(MAX_PRISM_MOTES);

    for (let i = 0; i < MAX_PRISM_MOTES; i++) {
      this.prismMotes.push({
        active: false,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.8,
        baseSize: 1.0,
        swirl: 0,
        gravity: 0.8,
        phase: Math.random() * Math.PI * 2,
        color: new THREE.Color(0xffe98a),
      });
      this.prismPositions[i * 3 + 1] = -10;
      this.prismSizes[i] = 0;
      this.prismAlphas[i] = 0;
      this.prismPhases[i] = this.prismMotes[i].phase;
    }

    this.prismGeo = new THREE.BufferGeometry();
    this.prismGeo.setAttribute('position', new THREE.BufferAttribute(this.prismPositions, 3));
    this.prismGeo.setAttribute('aColor', new THREE.BufferAttribute(this.prismColors, 3));
    this.prismGeo.setAttribute('aSize', new THREE.BufferAttribute(this.prismSizes, 1));
    this.prismGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.prismAlphas, 1));
    this.prismGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.prismPhases, 1));

    this.prismMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vPhase = aPhase;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (240.0 / max(1.0, -mvPos.z)), 0.0, 56.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float ang = uTime * 3.2 + vPhase;
          float ca = cos(ang);
          float sa = sin(ang);
          vec2 rp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);

          // Crisp 4-point diamond prism star flare + radiant core halo
          float d = length(p);
          float core = exp(-d * d * 7.5);
          float flareX = exp(-abs(rp.y) * 9.5) * exp(-abs(rp.x) * 2.1);
          float flareY = exp(-abs(rp.x) * 9.5) * exp(-abs(rp.y) * 2.1);
          float star = clamp(core + (flareX + flareY) * 0.72, 0.0, 1.4) * smoothstep(1.0, 0.25, d);

          vec3 col = vColor + vec3(1.0) * core * 0.55;
          gl_FragColor = vec4(col, clamp(star * vAlpha, 0.0, 1.0));
        }
      `,
    });

    this.prismPoints = new THREE.Points(this.prismGeo, this.prismMat);
    this.prismPoints.frustumCulled = false;
    this.group.add(this.prismPoints);
  }

  private buildFrostDustSystem(): void {
    this.frostDustPositions = new Float32Array(MAX_FROST_DUST * 3);
    this.frostDustColors = new Float32Array(MAX_FROST_DUST * 3);
    this.frostDustSizes = new Float32Array(MAX_FROST_DUST);
    this.frostDustAlphas = new Float32Array(MAX_FROST_DUST);
    this.frostDustPhases = new Float32Array(MAX_FROST_DUST);

    for (let i = 0; i < MAX_FROST_DUST; i++) {
      const phase = Math.random() * Math.PI * 2;
      this.frostDust.push({
        active: false,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.7,
        baseSize: 1.0,
        drag: 0.94,
        gravity: 0.9,
        swirl: 0,
        phase,
        color: new THREE.Color(0xeaf9ff),
      });
      this.frostDustPositions[i * 3 + 1] = -10;
      this.frostDustSizes[i] = 0;
      this.frostDustAlphas[i] = 0;
      this.frostDustPhases[i] = phase;
    }

    this.frostDustGeo = new THREE.BufferGeometry();
    this.frostDustGeo.setAttribute('position', new THREE.BufferAttribute(this.frostDustPositions, 3));
    this.frostDustGeo.setAttribute('aColor', new THREE.BufferAttribute(this.frostDustColors, 3));
    this.frostDustGeo.setAttribute('aSize', new THREE.BufferAttribute(this.frostDustSizes, 1));
    this.frostDustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.frostDustAlphas, 1));
    this.frostDustGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.frostDustPhases, 1));

    this.frostDustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vPhase = aPhase;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (210.0 / max(1.0, -mvPos.z)), 0.0, 46.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          // Soft billowing powdery frost puff with tiny sparkling crystalline core
          float puff = pow(1.0 - d, 1.85) * 0.72;
          float glint = exp(-d * d * 14.0) * (0.55 + 0.45 * sin(uTime * 11.0 + vPhase));
          float alpha = clamp((puff + glint * 0.5) * vAlpha, 0.0, 1.0);
          vec3 col = vColor + vec3(0.28, 0.35, 0.42) * glint;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.frostDustPoints = new THREE.Points(this.frostDustGeo, this.frostDustMat);
    this.frostDustPoints.frustumCulled = false;
    this.group.add(this.frostDustPoints);
  }

  public clearAll(): void {
    this.trailNodes = [];
    this.trailGeo.setDrawRange(0, 0);
    this.pathBackMesh.visible = false;
    this.pathCoreMesh.visible = false;
    this.spinVortexGroup.visible = false;

    for (const slot of this.beatMarkers) {
      slot.group.visible = false;
    }
    for (const hr of this.holdRibbons) {
      hr.group.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    for (const gf of this.glowFlashes) {
      gf.active = false;
      gf.mesh.visible = false;
    }
    for (const sb of this.starbursts) {
      sb.active = false;
      sb.mesh.visible = false;
    }
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
      this.particleMesh.setMatrixAt(i, zeroMat);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_SHARDS; i++) {
      this.shards[i].active = false;
      this.shardMesh.setMatrixAt(i, zeroMat);
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_PRISM_MOTES; i++) {
      this.prismMotes[i].active = false;
      this.prismAlphas[i] = 0;
      this.prismSizes[i] = 0;
    }
    (this.prismGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.prismGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;

    for (let i = 0; i < MAX_FROST_DUST; i++) {
      this.frostDust[i].active = false;
      this.frostDustAlphas[i] = 0;
      this.frostDustSizes[i] = 0;
    }
    (this.frostDustGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.frostDustGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }

  public spawnShockwave(
    worldX: number,
    worldZ: number,
    maxRadius: number,
    colorHex: number,
    maxAge: number,
    doubleRing = false
  ): void {
    const slot = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.maxRadius = maxRadius;
    slot.riseHeight = 0;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.94;
    slot.mesh.position.set(worldX, 0.065, worldZ);
    slot.mesh.scale.setScalar(0.5);
    slot.mesh.visible = true;

    if (doubleRing) {
      const slot2 = this.shockwaves.find((s) => !s.active && s !== slot);
      if (slot2) {
        slot2.active = true;
        slot2.age = 0;
        slot2.maxAge = maxAge * 1.18;
        slot2.maxRadius = maxRadius * 0.82;
        slot2.riseHeight = 1.65;
        slot2.mat.color.setHex(0xffffff);
        slot2.mat.opacity = 0.85;
        slot2.mesh.position.set(worldX, 0.14, worldZ);
        slot2.mesh.scale.setScalar(0.42);
        slot2.mesh.visible = true;
      }
    }
  }

  public spawnGlowFlash(worldX: number, worldZ: number, maxRadius: number, colorHex: number, maxAge = 0.42): void {
    const slot = this.glowFlashes.find((g) => !g.active) ?? this.glowFlashes[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.maxRadius = maxRadius;
    slot.mat.uniforms.uColor.value.setHex(colorHex);
    slot.mat.uniforms.uOpacity.value = 0.95;
    slot.mesh.position.set(worldX, 0.052, worldZ);
    slot.mesh.scale.setScalar(0.8);
    slot.mesh.visible = true;
  }

  public spawnCarveSpray(
    worldX: number,
    worldZ: number,
    headingAngle: number,
    turnSign: number,
    intensity: number
  ): void {
    const count = Math.min(8, Math.max(2, Math.round(intensity * 5)));
    const perpX = -Math.sin(headingAngle) * turnSign;
    const perpZ = Math.cos(headingAngle) * turnSign;
    const backX = -Math.cos(headingAngle);
    const backZ = -Math.sin(headingAngle);

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const spread = (Math.random() - 0.5) * 0.55;
      const speed = (2.0 + Math.random() * 2.8) * Math.min(1.6, intensity);

      p.active = true;
      p.age = 0;
      p.maxAge = 0.34 + Math.random() * 0.24;
      p.baseScale = 0.42 + Math.random() * 0.45;
      p.swirl = 0;
      p.gravity = 2.4;
      p.pos.set(worldX + perpX * 0.18, 0.09 + Math.random() * 0.14, worldZ + perpZ * 0.18);
      p.vel.set(
        (perpX * 0.85 + backX * 0.55 + spread * 0.4) * speed,
        0.9 + Math.random() * 1.65,
        (perpZ * 0.85 + backZ * 0.55 + spread * 0.4) * speed
      );
      p.color.setHex(Math.random() < 0.65 ? 0xf2fbff : 0x9ceeff);
    }
  }

  public spawnFrostBurst(worldX: number, worldZ: number, count: number, colorHex: number, comboTier: number): void {
    const boosted = Math.min(48, Math.round(count * 1.25));
    for (let i = 0; i < boosted; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = (i / Math.max(1, boosted)) * Math.PI * 2 + Math.random() * 0.45;
      const speed = (2.8 + Math.random() * 4.8) * (1 + comboTier * 0.14);
      p.active = true;
      p.pos.set(worldX, 0.35 + Math.random() * 0.55, worldZ);
      p.vel.set(Math.cos(a) * speed, 2.2 + Math.random() * 3.4, Math.sin(a) * speed);
      p.age = 0;
      p.maxAge = 0.52 + Math.random() * 0.34 + comboTier * 0.06;
      p.baseScale = (0.85 + Math.random() * 0.95) * (1 + comboTier * 0.14);
      p.swirl = (Math.random() - 0.5) * 4.2;
      p.gravity = 1.9;
      p.color.setHex(colorHex);
    }
  }

  public spawnStarburstRing(
    worldX: number,
    worldZ: number,
    maxRadius: number,
    colorAHex: number,
    colorBHex: number,
    maxAge = 0.52
  ): void {
    const slot = this.starbursts.find((s) => !s.active) ?? this.starbursts[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.maxRadius = maxRadius;
    slot.spinSpeed = (Math.random() < 0.5 ? 1 : -1) * (1.4 + Math.random() * 1.2);
    slot.mat.uniforms.uColorA.value.setHex(colorAHex);
    slot.mat.uniforms.uColorB.value.setHex(colorBHex);
    slot.mat.uniforms.uProgress.value = 0;
    slot.mat.uniforms.uOpacity.value = 1.0;
    slot.mesh.position.set(worldX, 0.068, worldZ);
    slot.mesh.rotation.y = Math.random() * Math.PI;
    slot.mesh.scale.setScalar(0.8);
    slot.mesh.visible = true;
  }

  private emitPrismMote(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    baseSize: number,
    colorHex: number,
    swirl = 0,
    gravity = 0.7
  ): void {
    const m = this.prismMotes[this.prismCursor];
    this.prismCursor = (this.prismCursor + 1) % MAX_PRISM_MOTES;
    m.active = true;
    m.age = 0;
    m.maxAge = maxAge;
    m.baseSize = baseSize;
    m.swirl = swirl;
    m.gravity = gravity;
    m.phase = Math.random() * Math.PI * 2;
    m.pos.set(x, y, z);
    m.vel.set(vx, vy, vz);
    m.color.setHex(colorHex);
  }

  private emitFrostDust(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    baseSize: number,
    colorHex: number,
    drag = 0.93,
    gravity = 0.85,
    swirl = 0
  ): void {
    const d = this.frostDust[this.frostDustCursor];
    this.frostDustCursor = (this.frostDustCursor + 1) % MAX_FROST_DUST;
    d.active = true;
    d.age = 0;
    d.maxAge = maxAge;
    d.baseSize = baseSize;
    d.drag = drag;
    d.gravity = gravity;
    d.swirl = swirl;
    d.phase = Math.random() * Math.PI * 2;
    d.pos.set(x, y, z);
    d.vel.set(vx, vy, vz);
    d.color.setHex(colorHex);
  }

  /**
   * Emits fine frosty ice-dust & snow shavings kicked up from both skate blades
   * during fast glides, sharp carving turns, and active pirouette spins.
   */
  public spawnBladeFrostDust(
    dt: number,
    leftBlade: THREE.Vector3,
    rightBlade: THREE.Vector3,
    headingAngle: number,
    speed: number,
    turnRate: number,
    turnSign: number,
    jumpHeight: number,
    isSpinning: boolean,
    isGhost = false
  ): void {
    if (jumpHeight > 0.14) return;

    const backX = -Math.cos(headingAngle);
    const backZ = -Math.sin(headingAngle);
    const perpX = -Math.sin(headingAngle) * turnSign;
    const perpZ = Math.cos(headingAngle) * turnSign;

    const carveStrength = Math.min(1.6, Math.max(0, (turnRate - 0.55) * 0.65));
    const speedFactor = Math.min(1.6, Math.max(0.35, speed * 1.4));
    const rate = isGhost
      ? 14 + carveStrength * 16 + (isSpinning ? 14 : 0)
      : 28 * speedFactor + carveStrength * 44 + (isSpinning ? 36 : 0);

    const interval = 1 / Math.max(8, rate);
    if (isGhost) {
      this.rivalDustAccum += dt;
      if (this.rivalDustAccum < interval) return;
    } else {
      this.bladeDustAccum += dt;
      if (this.bladeDustAccum < interval) return;
    }

    let spawned = 0;
    const maxPerStep = isGhost ? 3 : 7;
    while (
      (isGhost ? this.rivalDustAccum : this.bladeDustAccum) >= interval &&
      spawned < maxPerStep
    ) {
      if (isGhost) this.rivalDustAccum -= interval;
      else this.bladeDustAccum -= interval;
      spawned++;

      const blade = spawned % 2 === 0 ? leftBlade : rightBlade;
      const colorHex = isGhost
        ? Math.random() < 0.55
          ? 0xc4b0ff
          : 0x9cf0ff
        : Math.random() < 0.62
        ? 0xf0fbff
        : 0xaeeeff;

      if (isSpinning) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.14 + Math.random() * 0.34;
        const spd = 1.1 + Math.random() * 1.8;
        this.emitFrostDust(
          blade.x + Math.cos(a) * r,
          0.06 + Math.random() * 0.14,
          blade.z + Math.sin(a) * r,
          Math.cos(a + 1.35) * spd,
          0.55 + Math.random() * 1.05,
          Math.sin(a + 1.35) * spd,
          0.42 + Math.random() * 0.3,
          isGhost ? 0.8 + Math.random() * 0.55 : 0.95 + Math.random() * 0.75,
          colorHex,
          0.93,
          0.7,
          3.2
        );
      } else if (carveStrength > 0.25) {
        // Directional rooster-tail ice shavings kicked outward from the carving blade edge
        const fan = (Math.random() - 0.5) * 0.65;
        const spd = (1.5 + Math.random() * 2.4) * (0.75 + carveStrength * 0.55);
        this.emitFrostDust(
          blade.x + (Math.random() - 0.5) * 0.12,
          0.05 + Math.random() * 0.1,
          blade.z + (Math.random() - 0.5) * 0.12,
          (perpX * 0.88 + backX * 0.48 + fan * 0.35) * spd,
          0.65 + Math.random() * 1.25 * (0.7 + carveStrength * 0.4),
          (perpZ * 0.88 + backZ * 0.48 + fan * 0.35) * spd,
          0.38 + Math.random() * 0.28,
          (isGhost ? 0.82 : 1.05) + Math.random() * 0.85,
          colorHex,
          0.92,
          1.45,
          0
        );
      } else {
        // Fine low-lying frosty mist trailing behind both blades during smooth glides
        const spd = (0.55 + Math.random() * 1.15) * speedFactor;
        this.emitFrostDust(
          blade.x + (Math.random() - 0.5) * 0.1,
          0.05 + Math.random() * 0.08,
          blade.z + (Math.random() - 0.5) * 0.1,
          backX * spd + (Math.random() - 0.5) * 0.45,
          0.25 + Math.random() * 0.52,
          backZ * spd + (Math.random() - 0.5) * 0.45,
          0.36 + Math.random() * 0.26,
          (isGhost ? 0.72 : 0.85) + Math.random() * 0.65,
          colorHex,
          0.94,
          0.65,
          0
        );
      }
    }
  }

  /**
   * Emits a crisp radial frosty ice-dust cloud when the skater lands a leap or aerial jump.
   */
  public spawnLandingFrostCloud(
    worldX: number,
    worldZ: number,
    intensity = 1.0,
    isGhost = false
  ): void {
    const count = Math.min(34, Math.round((isGhost ? 14 : 24) * Math.max(0.7, intensity)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = (1.8 + Math.random() * 3.1) * Math.min(1.5, intensity);
      const colorHex = isGhost
        ? i % 2 === 0
          ? 0xc8b2ff
          : 0x9cf0ff
        : i % 3 === 0
        ? 0xffffff
        : 0xc2f4ff;
      this.emitFrostDust(
        worldX + Math.cos(a) * 0.24,
        0.07 + Math.random() * 0.12,
        worldZ + Math.sin(a) * 0.24,
        Math.cos(a) * spd,
        0.75 + Math.random() * 1.55 * intensity,
        Math.sin(a) * spd,
        0.48 + Math.random() * 0.34,
        (isGhost ? 0.95 : 1.25) + Math.random() * 0.9,
        colorHex,
        0.9,
        1.55,
        0
      );
    }
  }

  /**
   * Emits a swirling burst of frosty ice powder on freestyle spin release.
   */
  public spawnSpinReleaseFrostBurst(worldX: number, worldZ: number, isGhost = false): void {
    const count = isGhost ? 16 : 26;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 2.0 + Math.random() * 2.8;
      const colorHex = isGhost
        ? i % 2 === 0
          ? 0xd4b6ff
          : 0x8ef2ff
        : i % 2 === 0
        ? 0xf4fcff
        : 0x9ef0ff;
      this.emitFrostDust(
        worldX + Math.cos(a) * 0.35,
        0.1 + Math.random() * 0.22,
        worldZ + Math.sin(a) * 0.35,
        Math.cos(a + 0.6) * spd,
        0.95 + Math.random() * 1.6,
        Math.sin(a + 0.6) * spd,
        0.5 + Math.random() * 0.34,
        1.15 + Math.random() * 0.8,
        colorHex,
        0.92,
        1.1,
        2.8
      );
    }
  }

  /**
   * Compact spectral violet/cyan hit reaction for the Ghost Rival skater on beat hits.
   */
  public spawnRivalBeatHit(worldX: number, worldZ: number, judgement: string): void {
    const color =
      judgement === 'PERFECT'
        ? 0xd0a6ff
        : judgement === 'GREAT'
        ? 0x8eeeff
        : judgement === 'GOOD'
        ? 0x9aaeff
        : 0xff80a8;
    const rad = judgement === 'PERFECT' ? 2.8 : 2.0;
    this.spawnShockwave(worldX, worldZ, rad, color, 0.34, false);
    if (judgement === 'PERFECT' || judgement === 'GREAT') {
      for (let i = 0; i < (judgement === 'PERFECT' ? 8 : 4); i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.0;
        this.emitPrismMote(
          worldX + Math.cos(a) * 0.2,
          0.25 + Math.random() * 0.5,
          worldZ + Math.sin(a) * 0.2,
          Math.cos(a) * spd,
          1.4 + Math.random() * 1.8,
          Math.sin(a) * spd,
          0.45 + Math.random() * 0.25,
          0.95 + Math.random() * 0.55,
          color,
          1.5,
          0.7
        );
      }
    }
  }

  /**
   * Dazzling Multi-Layered 3D Ice Crystal Particle Burst:
   * Prismatic starburst shockwave + radial ice glow + faceted tumbling crystal shards + glowing 4-point prism motes!
   */
  public spawnPerfectCrystalBurst(
    worldX: number,
    worldZ: number,
    colorHex: number,
    comboTier: number,
    isAerial = false
  ): void {
    const secondaryHex = isAerial ? 0xff8ef0 : 0x7ef2ff;

    // 1. Radial glowing ice flash + double shockwave + prismatic 6-fold crystal starburst ring
    this.spawnGlowFlash(worldX, worldZ, (isAerial ? 6.4 : 4.6) + comboTier * 0.65, colorHex, isAerial ? 0.58 : 0.44);
    this.spawnShockwave(worldX, worldZ, (isAerial ? 5.8 : 4.2) + comboTier * 0.55, colorHex, isAerial ? 0.6 : 0.48, true);
    this.spawnStarburstRing(
      worldX,
      worldZ,
      (isAerial ? 6.2 : 4.5) + comboTier * 0.6,
      colorHex,
      secondaryHex,
      isAerial ? 0.62 : 0.48
    );

    // 2. Faceted 3D elongated ice crystal shards bursting outward & tumbling in 3D
    const shardCount = Math.min(48, (isAerial ? 36 : 24) + comboTier * 4);
    const palette = [colorHex, 0xffffff, 0x8ef6ff, isAerial ? 0xff8ef0 : 0xffe98a];
    for (let i = 0; i < shardCount; i++) {
      const s = this.shards[this.shardCursor];
      this.shardCursor = (this.shardCursor + 1) % MAX_SHARDS;

      const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
      const isLowSkitter = i % 3 === 0;
      const radialSpd = (isLowSkitter ? 5.0 + Math.random() * 4.5 : 3.2 + Math.random() * 5.0) * (isAerial ? 1.2 : 1.0) * (1 + comboTier * 0.1);
      const upSpd = (isLowSkitter ? 1.2 + Math.random() * 1.8 : 3.4 + Math.random() * 5.0) * (isAerial ? 1.25 : 1.0);

      s.active = true;
      s.age = 0;
      s.maxAge = 0.65 + Math.random() * 0.38 + comboTier * 0.05;
      s.baseScale = (isLowSkitter ? 0.68 + Math.random() * 0.6 : 0.9 + Math.random() * 0.95) * (isAerial ? 1.2 : 1.0);
      s.pos.set(worldX + Math.cos(angle) * 0.25, 0.28 + Math.random() * 0.5, worldZ + Math.sin(angle) * 0.25);
      s.vel.set(Math.cos(angle) * radialSpd, upSpd, Math.sin(angle) * radialSpd);
      s.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      s.rotVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      s.color.setHex(palette[i % palette.length]);
    }

    // 3. Upward glittering octahedron spark fountain rising above the rink
    const sparkCount = Math.min(48, (isAerial ? 36 : 24) + comboTier * 5);
    for (let i = 0; i < sparkCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const radius = 0.2 + Math.random() * 1.1;
      const outSpd = 0.8 + Math.random() * 2.6;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.68 + Math.random() * 0.42;
      p.baseScale = 0.55 + Math.random() * 0.72;
      p.swirl = (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 2.8);
      p.gravity = 1.25;
      p.pos.set(worldX + Math.cos(angle) * radius, 0.2 + Math.random() * 0.6, worldZ + Math.sin(angle) * radius);
      p.vel.set(Math.cos(angle) * outSpd, (4.2 + Math.random() * 4.4) * (isAerial ? 1.2 : 1.0), Math.sin(angle) * outSpd);
      p.color.setHex(palette[(i + 1) % palette.length]);
    }

    // 4. Dazzling glowing 4-point Prism Starlight Motes spiraling up into the spotlight beam!
    const moteCount = Math.min(54, (isAerial ? 44 : 32) + comboTier * 5);
    const prismPalette = [0xffffff, colorHex, 0x7ef2ff, 0xffe98a, 0xff94f0];
    for (let i = 0; i < moteCount; i++) {
      const a = (i / moteCount) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 0.15 + Math.random() * 0.95;
      const outSpd = 1.2 + Math.random() * 3.4;
      const upSpd = (2.8 + Math.random() * 4.8) * (isAerial ? 1.25 : 1.0);
      this.emitPrismMote(
        worldX + Math.cos(a) * rad,
        0.25 + Math.random() * 0.75,
        worldZ + Math.sin(a) * rad,
        Math.cos(a) * outSpd,
        upSpd,
        Math.sin(a) * outSpd,
        0.72 + Math.random() * 0.48 + comboTier * 0.06,
        (1.45 + Math.random() * 1.45) * (isAerial ? 1.2 : 1.0),
        prismPalette[i % prismPalette.length],
        (Math.random() < 0.5 ? 1 : -1) * (2.2 + Math.random() * 3.2),
        0.95
      );
    }
  }

  public updateBeatMarkersAndPath(
    playing: boolean,
    notes: BeatNote[],
    songTime: number,
    currentBeat: number,
    beatDuration: number,
    totalBeats: number,
    theme: StageTheme,
    approachBeats = 2.6,
    pathSpeedScale = 1.0,
    winPerfect = WINDOW_PERFECT,
    winGood = WINDOW_GOOD
  ): void {
    if (!playing) {
      this.pathBackMesh.visible = false;
      this.pathCoreMesh.visible = false;
      for (const slot of this.beatMarkers) {
        slot.group.visible = false;
      }
      for (const hr of this.holdRibbons) {
        hr.group.visible = false;
      }
      return;
    }

    // 1. Update 3D glowing choreography path ribbon ahead of skater
    this.pathBackMesh.visible = true;
    this.pathCoreMesh.visible = true;
    this.pathBackMat.color.setHex(theme.pathBackingColor);
    this.pathCoreMat.color.setHex(theme.pathRibbonColor);

    const lookaheadBeats = Math.max(1.8, approachBeats + 0.2);
    const backPos = this.pathBackGeo.attributes.position as THREE.BufferAttribute;
    const corePos = this.pathCoreGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i <= PATH_SEGMENTS; i++) {
      const frac = i / PATH_SEGMENTS;
      const b = Math.min(totalBeats, currentBeat + frac * lookaheadBeats);
      const pose = getSkaterPose(b, totalBeats, pathSpeedScale);
      const w = rinkNormToWorld(pose.x, pose.y);
      const perpX = -Math.sin(pose.angle);
      const perpZ = Math.cos(pose.angle);

      const taper = 1 - frac * 0.72;
      const halfBack = 0.32 * taper;
      const halfCore = 0.13 * taper;

      backPos.setXYZ(i * 2, w.x - perpX * halfBack, 0.03, w.z - perpZ * halfBack);
      backPos.setXYZ(i * 2 + 1, w.x + perpX * halfBack, 0.03, w.z + perpZ * halfBack);

      corePos.setXYZ(i * 2, w.x - perpX * halfCore, 0.034, w.z - perpZ * halfCore);
      corePos.setXYZ(i * 2 + 1, w.x + perpX * halfCore, 0.034, w.z + perpZ * halfCore);
    }
    backPos.needsUpdate = true;
    corePos.needsUpdate = true;

    // 2. Update pooled 3D beat target markers, vertical light beacons & shrinking timing rings
    for (const slot of this.beatMarkers) {
      slot.group.visible = false;
    }
    for (const hr of this.holdRibbons) {
      hr.group.visible = false;
    }

    const lookaheadSec = beatDuration * approachBeats;
    let slotIdx = 0;
    let holdIdx = 0;

    for (const note of notes) {
      const isHold = Boolean(note.durationBeats && note.durationBeats > 0 && note.endBeat && note.endTime);

      // Render sustained 3D Hold Ribbon for upcoming or currently-active hold notes
      if (isHold && holdIdx < this.holdRibbons.length) {
        const endTime = note.endTime!;
        const showRibbon =
          (note.holdState === 'active') ||
          (!note.judged && note.time - songTime <= lookaheadSec && endTime - songTime >= -0.15);

        if (showRibbon) {
          const hr = this.holdRibbons[holdIdx++];
          hr.group.visible = true;

          const startBeat = note.beat;
          const endBeat = note.endBeat!;
          const progress = note.holdState === 'active' ? (note.holdProgress ?? 0) : 0;
          const fadeIn = note.holdState === 'active'
            ? 1
            : THREE.MathUtils.clamp((1 - (note.time - songTime) / lookaheadSec) * 3.5, 0.25, 1);

          const outerPos = hr.outerGeo.attributes.position as THREE.BufferAttribute;
          const fillPos = hr.fillGeo.attributes.position as THREE.BufferAttribute;

          for (let s = 0; s <= HOLD_RIBBON_SEGMENTS; s++) {
            const frac = s / HOLD_RIBBON_SEGMENTS;
            const b = startBeat + (endBeat - startBeat) * frac;
            const pose = getSkaterPose(Math.min(totalBeats, b), totalBeats, pathSpeedScale);
            const pt = rinkNormToWorld(pose.x, pose.y);
            const perpX = -Math.sin(pose.angle);
            const perpZ = Math.cos(pose.angle);

            const halfOut = 0.56;
            outerPos.setXYZ(s * 2, pt.x - perpX * halfOut, 0.041, pt.z - perpZ * halfOut);
            outerPos.setXYZ(s * 2 + 1, pt.x + perpX * halfOut, 0.041, pt.z + perpZ * halfOut);

            // Inner glowing progress fill advances smoothly as player holds!
            const fillBeat = startBeat + (endBeat - startBeat) * (frac * Math.max(0.06, progress));
            const fPose = getSkaterPose(Math.min(totalBeats, fillBeat), totalBeats, pathSpeedScale);
            const fPt = rinkNormToWorld(fPose.x, fPose.y);
            const fPerpX = -Math.sin(fPose.angle);
            const fPerpZ = Math.cos(fPose.angle);
            const halfFill = note.holdState === 'active' ? 0.36 : 0.22;
            fillPos.setXYZ(s * 2, fPt.x - fPerpX * halfFill, 0.046, fPt.z - fPerpZ * halfFill);
            fillPos.setXYZ(s * 2 + 1, fPt.x + fPerpX * halfFill, 0.046, fPt.z + fPerpZ * halfFill);
          }
          outerPos.needsUpdate = true;
          fillPos.needsUpdate = true;

          hr.outerMat.color.setHex(note.holdState === 'active' ? 0xff94f0 : 0xd966ff);
          hr.outerMat.opacity = (note.holdState === 'active' ? 0.8 : 0.52) * fadeIn;
          hr.fillMat.color.setHex(note.holdState === 'active' ? 0xffe98a : 0xffd97d);
          hr.fillMat.opacity = (note.holdState === 'active' ? 0.96 : 0.65) * fadeIn;

          const endPose = getSkaterPose(Math.min(totalBeats, endBeat), totalBeats, pathSpeedScale);
          const endPt = rinkNormToWorld(endPose.x, endPose.y);
          hr.endRing.position.set(endPt.x, 0.056, endPt.z);
          const pulse = 1.0 + Math.sin(songTime * 10) * 0.08 + (note.holdState === 'active' ? progress * 0.25 : 0);
          hr.endRing.scale.setScalar(pulse);
          (hr.endRing.material as THREE.MeshBasicMaterial).opacity = 0.94 * fadeIn;

          hr.endSpire.position.set(endPt.x, 0.06, endPt.z);
          hr.endSpire.rotation.y = songTime * 3.2;
          hr.endSpire.scale.set(1.0, 0.9 + (note.holdState === 'active' ? progress * 0.75 : 0), 1.0);
          (hr.endSpire.material as THREE.MeshBasicMaterial).opacity = (note.holdState === 'active' ? 0.68 : 0.38) * fadeIn;
        }
      }

      if (note.judged) continue;
      const timeUntil = note.time - songTime;
      if (timeUntil < -winGood) continue;
      if (timeUntil > lookaheadSec) break;
      if (slotIdx >= this.beatMarkers.length) break;

      const slot = this.beatMarkers[slotIdx++];
      const pose = getSkaterPose(note.beat, totalBeats, pathSpeedScale);
      const pt = rinkNormToWorld(pose.x, pose.y);

      const progress = 1 - THREE.MathUtils.clamp(timeUntil / lookaheadSec, 0, 1);
      const fadeIn = THREE.MathUtils.clamp(progress * 3.5, 0, 1);
      const isSpecial = note.type !== 'glide';
      const inPerfectZone = Math.abs(timeUntil) <= winPerfect;

      slot.group.visible = true;
      slot.group.position.set(pt.x, 0, pt.z);

      (slot.disc.material as THREE.MeshBasicMaterial).opacity = 0.68 * fadeIn;

      const tMat = slot.targetRing.material as THREE.MeshBasicMaterial;
      tMat.color.setHex(
        inPerfectZone ? 0xffffff : isHold ? 0xffd97d : isSpecial ? 0xffd97d : theme.ringAccentColor
      );
      tMat.opacity = 0.98 * fadeIn;
      slot.targetRing.scale.setScalar(inPerfectZone ? 1.12 : isHold ? 1.14 : 1.0);

      // Converging approach ring scales cleanly from ~2.85 down to 1.0 at exact beat hit!
      const approachScale = 1.0 + Math.max(0, timeUntil / lookaheadSec) * 1.85;
      const ringAlpha = THREE.MathUtils.clamp(0.46 + progress * 0.54, 0, 1);

      slot.approachHalo.scale.setScalar(approachScale);
      (slot.approachHalo.material as THREE.MeshBasicMaterial).opacity = ringAlpha * 0.54;

      slot.approachRing.scale.setScalar(approachScale);
      const aMat = slot.approachRing.material as THREE.MeshBasicMaterial;
      aMat.color.setHex(inPerfectZone ? 0xffe484 : isHold ? 0xff94f0 : isSpecial ? 0xffd97d : 0xe8fbff);
      aMat.opacity = ringAlpha;

      const sfMat = slot.snowflake.material as THREE.MeshBasicMaterial;
      sfMat.color.setHex(isHold ? 0xffe98a : isSpecial ? 0xffd97d : 0xffffff);
      sfMat.opacity = 0.96 * fadeIn;
      slot.snowflake.rotation.y = progress * Math.PI * (isHold ? 1.6 : 0.85);
      slot.snowflake.scale.setScalar(inPerfectZone ? 1.24 : isHold ? 1.16 : 1.0);

      // Vertical 3D hologram light-pillar rising cleanly off the ice for unmistakable 3D spatial depth
      const bMat = slot.beacon.material as THREE.MeshBasicMaterial;
      bMat.color.setHex(inPerfectZone ? 0xffe484 : isHold ? 0xff84e8 : isSpecial ? 0xffd97d : theme.ringAccentColor);
      bMat.opacity = (isHold ? 0.42 : isSpecial ? 0.34 : 0.2) * fadeIn * (0.45 + progress * 0.55);
      const beaconScaleY = (isHold ? 1.65 : isSpecial ? 1.35 : 0.85) * (0.45 + progress * 0.65);
      slot.beacon.scale.set(inPerfectZone ? 1.16 : isHold ? 1.1 : 0.92, beaconScaleY, inPerfectZone ? 1.16 : isHold ? 1.1 : 0.92);

      // Show pulsing outer magenta-gold halo ring on sustained hold start markers
      slot.holdRing.visible = isHold;
      if (isHold) {
        slot.holdRing.scale.setScalar(1.0 + Math.sin(songTime * 11) * 0.08);
        (slot.holdRing.material as THREE.MeshBasicMaterial).opacity = 0.88 * fadeIn;
      }
    }
  }

  public updateTrailsAndParticles(
    dt: number,
    timeSec: number,
    skaterX: number,
    skaterZ: number,
    skaterAngle: number,
    outfit: OutfitDefinition,
    energy: number,
    comboTier: number,
    isSpinning: boolean,
    surgeActive: boolean,
    handLeft?: THREE.Vector3,
    handRight?: THREE.Vector3,
    perfectTrailBoost = 0,
    isHoldingSpin = false,
    holdProgress = 0
  ): void {
    // 0. Update 3D helical spin vortex around skater during freestyle spin hold
    this.spinVortexGroup.visible = isHoldingSpin;
    if (isHoldingSpin) {
      this.spinVortexGroup.position.set(skaterX, 0, skaterZ);
      for (let i = 0; i < this.spinVortexRings.length; i++) {
        const ring = this.spinVortexRings[i];
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z = timeSec * (5.5 + holdProgress * 7.0) * dir + i;
        ring.rotation.y = timeSec * (2.8 + holdProgress * 4.0) * dir;
        const sc = 0.85 + holdProgress * 0.45 + Math.sin(timeSec * 10 + i) * 0.06;
        ring.scale.setScalar(sc);
        ring.position.y = 0.45 + i * 0.62 + holdProgress * 0.25;
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.48 + holdProgress * 0.44;
      }
    }

    // 1. Update carved ice-blade trail ribbon
    this.trailSpawnAccum += dt;
    if (this.trailSpawnAccum >= 0.022) {
      this.trailSpawnAccum = 0;
      const perpX = -Math.sin(skaterAngle);
      const perpZ = Math.cos(skaterAngle);
      this.trailNodes.push({
        x: skaterX,
        z: skaterZ,
        nx: perpX,
        nz: perpZ,
        age: 0,
        maxAge: 1.5 + energy * 0.75 + perfectTrailBoost * 0.45,
      });
      if (this.trailNodes.length > TRAIL_MAX_POINTS) {
        this.trailNodes.shift();
      }
    }

    for (let i = this.trailNodes.length - 1; i >= 0; i--) {
      this.trailNodes[i].age += dt;
      if (this.trailNodes[i].age >= this.trailNodes[i].maxAge) {
        this.trailNodes.splice(i, 1);
      }
    }

    if (this.trailNodes.length >= 2) {
      const posAttr = this.trailGeo.attributes.position as THREE.BufferAttribute;
      const uvAttr = this.trailGeo.attributes.uv as THREE.BufferAttribute;
      const denom = Math.max(1, this.trailNodes.length - 1);
      for (let i = 0; i < this.trailNodes.length; i++) {
        const n = this.trailNodes[i];
        const life = Math.max(0, 1 - n.age / n.maxAge);
        const halfW =
          (0.11 + energy * 0.16 + comboTier * 0.04 + (isSpinning || surgeActive ? 0.09 : 0) + perfectTrailBoost * 0.14) * life;
        posAttr.setXYZ(i * 2, n.x - n.nx * halfW, 0.028, n.z - n.nz * halfW);
        posAttr.setXYZ(i * 2 + 1, n.x + n.nx * halfW, 0.028, n.z + n.nz * halfW);

        const u = i / denom;
        uvAttr.setXY(i * 2, u, 0);
        uvAttr.setXY(i * 2 + 1, u, 1);
      }
      posAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
      this.trailGeo.setDrawRange(0, (this.trailNodes.length - 1) * 6);

      this.trailMat.uniforms.uTime.value = timeSec;
      this.trailMat.uniforms.uPerfectBoost.value = Math.min(1, perfectTrailBoost + (isHoldingSpin ? 0.85 : 0));
      this.trailMat.uniforms.uComboLevel.value = comboTier;

      if (isHoldingSpin) {
        this.trailMat.uniforms.uColorA.value.setHex(0xff8ef0);
        this.trailMat.uniforms.uColorB.value.setHex(0xffe98a);
        this.trailMat.uniforms.uOpacity.value = 0.96;
      } else if (outfit.prismCycle || comboTier >= 3) {
        this.trailMat.uniforms.uColorA.value.setHSL((timeSec * 0.35) % 1, 0.88, 0.72);
        this.trailMat.uniforms.uColorB.value.setHSL((timeSec * 0.35 + 0.38) % 1, 0.92, 0.78);
        this.trailMat.uniforms.uOpacity.value = 0.88 + perfectTrailBoost * 0.12;
      } else if (perfectTrailBoost > 0.08) {
        this.trailMat.uniforms.uColorA.value.setHex(outfit.trailAccentColor);
        this.trailMat.uniforms.uColorB.value.setHex(0xffe98a);
        this.trailMat.uniforms.uOpacity.value = 0.86 + perfectTrailBoost * 0.14;
      } else {
        this.trailMat.uniforms.uColorA.value.setHex(outfit.trailColor);
        this.trailMat.uniforms.uColorB.value.setHex(surgeActive || energy > 0.68 ? outfit.trailAccentColor : 0x9ef6ff);
        this.trailMat.uniforms.uOpacity.value = 0.72 + comboTier * 0.08;
      }
    } else {
      this.trailGeo.setDrawRange(0, 0);
    }

    // 2. Spawn shimmering 3D ice crystal spark trail behind blades (heightened on Perfect hits & freestyle spins)
    const boostMult = 1 + (isSpinning ? 1.4 : 0) + (surgeActive ? 1.2 : 0) + perfectTrailBoost * 2.2 + comboTier * 0.4 + energy * 0.4;
    const spawnInterval = Math.max(0.01, 0.042 / boostMult);
    this.crystalSpawnAccum += dt;
    let spawned = 0;
    while (this.crystalSpawnAccum >= spawnInterval && spawned < 6) {
      this.crystalSpawnAccum -= spawnInterval;
      spawned++;

      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const backX = -Math.cos(skaterAngle);
      const backZ = -Math.sin(skaterAngle);
      const perpX = -backZ;
      const perpZ = backX;

      p.active = true;
      p.age = 0;
      p.maxAge = (isSpinning || surgeActive || perfectTrailBoost > 0 ? 0.86 : 0.62) + Math.random() * 0.32;
      p.baseScale =
        (0.52 + Math.random() * 0.55) * (1 + comboTier * 0.12 + (surgeActive ? 0.2 : 0) + perfectTrailBoost * 0.32);
      p.gravity = 1.6;

      if (isSpinning || isHoldingSpin) {
        const ra = Math.random() * Math.PI * 2;
        const rad = 0.52 + Math.random() * 0.72;
        p.pos.set(skaterX + Math.cos(ra) * rad, 0.22 + Math.random() * 1.25, skaterZ + Math.sin(ra) * rad);
        const spd = 1.5 + Math.random() * 2.2 + holdProgress * 1.4;
        p.vel.set(Math.cos(ra + 1.25) * spd, 1.0 + Math.random() * 1.8, Math.sin(ra + 1.25) * spd);
        p.swirl = (Math.random() < 0.5 ? 1 : -1) * (3.8 + holdProgress * 3.2);
      } else {
        const spread = (Math.random() - 0.5) * 0.72;
        p.pos.set(
          skaterX + backX * 0.45 + perpX * spread,
          0.12 + Math.random() * 0.28,
          skaterZ + backZ * 0.45 + perpZ * spread
        );
        p.vel.set(
          backX * (0.9 + Math.random() * 1.5) + perpX * (Math.random() - 0.5) * 0.9,
          0.65 + Math.random() * (1.1 + perfectTrailBoost * 1.2),
          backZ * (0.9 + Math.random() * 1.5) + perpZ * (Math.random() - 0.5) * 0.9
        );
        p.swirl = perfectTrailBoost > 0.2 ? (Math.random() - 0.5) * 2.4 : 0;
      }

      if (isHoldingSpin) {
        p.color.setHex(Math.random() < 0.5 ? 0xffe98a : 0xff8ef0);
      } else if (perfectTrailBoost > 0.2 && Math.random() < 0.55) {
        p.color.setHex(Math.random() < 0.6 ? 0xffe98a : 0xffffff);
      } else if (outfit.prismCycle) {
        p.color.setHSL((timeSec * 0.35 + Math.random() * 0.5) % 1, 0.88, 0.78);
      } else if (Math.random() < 0.3 + comboTier * 0.15) {
        p.color.setHex(outfit.trailAccentColor);
      } else {
        const cArr = outfit.crystalColors;
        p.color.setHex(cArr[Math.floor(Math.random() * cArr.length)]);
      }
    }

    // 2b. Heightened trailing spark ribbons from skater's hands after Perfect hits & during freestyle spins
    if (handLeft && handRight && (perfectTrailBoost > 0.05 || isHoldingSpin || isSpinning)) {
      const handInterval = isHoldingSpin ? 0.016 : 0.024;
      this.handSparkAccum += dt;
      let handSpawned = 0;
      while (this.handSparkAccum >= handInterval && handSpawned < 4) {
        this.handSparkAccum -= handInterval;
        handSpawned++;
        for (const handPos of [handLeft, handRight]) {
          const p = this.particles[this.particleCursor];
          this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
          p.active = true;
          p.age = 0;
          p.maxAge = 0.45 + Math.random() * 0.28;
          p.baseScale = 0.42 + Math.random() * 0.38 + (isHoldingSpin ? 0.22 : 0);
          p.gravity = 0.55;
          p.swirl = isHoldingSpin ? 3.2 : 0;
          p.pos.set(
            handPos.x + (Math.random() - 0.5) * 0.12,
            handPos.y + (Math.random() - 0.5) * 0.12,
            handPos.z + (Math.random() - 0.5) * 0.12
          );
          p.vel.set(
            (Math.random() - 0.5) * 0.7,
            0.35 + Math.random() * 0.75,
            (Math.random() - 0.5) * 0.7
          );
          p.color.setHex(
            isHoldingSpin
              ? Math.random() < 0.5
                ? 0xffe98a
                : 0xff8ef0
              : Math.random() < 0.55
              ? 0xffe98a
              : 0x8ef6ff
          );
        }
      }
    }

    // 2c. Reactive glowing 4-point Prism Starlight Mote trail behind skates & hands (intensifies on Perfects & combos!)
    const trailIntensity = perfectTrailBoost * 1.4 + comboTier * 0.42 + (isHoldingSpin ? 1.2 : 0) + (isSpinning ? 0.45 : 0);
    if (trailIntensity > 0.08) {
      const prismInterval = Math.max(0.014, 0.068 / (1 + trailIntensity * 1.8));
      this.prismTrailAccum += dt;
      let pCount = 0;
      const backX = -Math.cos(skaterAngle);
      const backZ = -Math.sin(skaterAngle);
      const perpX = -backZ;
      const perpZ = backX;

      while (this.prismTrailAccum >= prismInterval && pCount < 5) {
        this.prismTrailAccum -= prismInterval;
        pCount++;

        const side = pCount % 2 === 0 ? 1 : -1;
        const colorHex = isHoldingSpin
          ? Math.random() < 0.5
            ? 0xffe98a
            : 0xff8ef0
          : perfectTrailBoost > 0.15
          ? Math.random() < 0.55
            ? 0xffe98a
            : 0xffffff
          : comboTier >= 2
          ? Math.random() < 0.5
            ? 0x7ef2ff
            : 0xffa6ef
          : outfit.trailAccentColor;

        // Twin-skate trailing prism starlight sparkle
        this.emitPrismMote(
          skaterX + backX * 0.35 + perpX * (side * 0.24 + (Math.random() - 0.5) * 0.18),
          0.14 + Math.random() * 0.32,
          skaterZ + backZ * 0.35 + perpZ * (side * 0.24 + (Math.random() - 0.5) * 0.18),
          backX * (0.7 + Math.random() * 1.1) + perpX * (Math.random() - 0.5) * 0.7,
          0.65 + Math.random() * (0.95 + perfectTrailBoost * 0.9),
          backZ * (0.7 + Math.random() * 1.1) + perpZ * (Math.random() - 0.5) * 0.7,
          0.55 + Math.random() * 0.4 + perfectTrailBoost * 0.22,
          0.95 + Math.random() * 0.85 + perfectTrailBoost * 0.55 + comboTier * 0.18,
          colorHex,
          isHoldingSpin ? 3.5 : (Math.random() - 0.5) * 1.8,
          0.45
        );

        // Extra elevated hand prism mote during Perfect bursts & spins
        if (handLeft && handRight && (perfectTrailBoost > 0.22 || isHoldingSpin)) {
          const hp = side > 0 ? handLeft : handRight;
          this.emitPrismMote(
            hp.x,
            hp.y,
            hp.z,
            (Math.random() - 0.5) * 0.5,
            0.45 + Math.random() * 0.65,
            (Math.random() - 0.5) * 0.5,
            0.48 + Math.random() * 0.3,
            0.85 + Math.random() * 0.75 + perfectTrailBoost * 0.4,
            Math.random() < 0.5 ? 0xffffff : 0xffe98a,
            isHoldingSpin ? -2.8 : 0,
            0.3
          );
        }
      }
    }

    // 3. Step all 3D ice crystal spark particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.age / p.maxAge;
      if (p.swirl !== 0) {
        const c = Math.cos(p.swirl * dt);
        const s = Math.sin(p.swirl * dt);
        const nx = p.vel.x * c - p.vel.z * s;
        const nz = p.vel.x * s + p.vel.z * c;
        p.vel.x = nx;
        p.vel.z = nz;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      p.vel.y -= p.gravity * dt;
      if (p.pos.y < 0.08) {
        p.pos.y = 0.08;
        p.vel.y *= -0.3;
      }

      const env = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
      const twinkle = 0.7 + 0.3 * Math.sin(p.age * 18 + i);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.age * 3.5 + i, p.age * 4.8, p.age * 2.2);
      this.dummy.scale.setScalar(Math.max(0.01, p.baseScale * env * twinkle));
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 3b. Step faceted 3D ice crystal shards
    for (let i = 0; i < MAX_SHARDS; i++) {
      const s = this.shards[i];
      if (!s.active) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = s.age / s.maxAge;
      s.pos.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(0.96);
      s.vel.y -= 5.2 * dt;
      if (s.pos.y < 0.12) {
        s.pos.y = 0.12;
        s.vel.y *= -0.38;
        s.vel.x *= 0.82;
        s.vel.z *= 0.82;
      }
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;

      const env = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.35);
      this.dummy.position.copy(s.pos);
      this.dummy.rotation.copy(s.rot);
      this.dummy.scale.setScalar(Math.max(0.01, s.baseScale * env));
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      this.shardMesh.setColorAt(i, s.color);
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }

    // 3c. Step glowing 4-point Prism Starlight Motes
    this.prismMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < MAX_PRISM_MOTES; i++) {
      const m = this.prismMotes[i];
      if (!m.active) {
        this.prismAlphas[i] = 0;
        this.prismSizes[i] = 0;
        continue;
      }
      m.age += dt;
      if (m.age >= m.maxAge) {
        m.active = false;
        this.prismAlphas[i] = 0;
        this.prismSizes[i] = 0;
        continue;
      }
      const t = m.age / m.maxAge;
      if (m.swirl !== 0) {
        const c = Math.cos(m.swirl * dt);
        const s = Math.sin(m.swirl * dt);
        const nx = m.vel.x * c - m.vel.z * s;
        const nz = m.vel.x * s + m.vel.z * c;
        m.vel.x = nx;
        m.vel.z = nz;
      }
      m.pos.addScaledVector(m.vel, dt);
      m.vel.multiplyScalar(0.95);
      m.vel.y -= m.gravity * dt;
      if (m.pos.y < 0.08) {
        m.pos.y = 0.08;
        m.vel.y *= -0.35;
      }

      const env = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.2);
      const twinkle = 0.65 + 0.35 * Math.sin(m.age * 20 + m.phase);
      this.prismPositions[i * 3] = m.pos.x;
      this.prismPositions[i * 3 + 1] = m.pos.y;
      this.prismPositions[i * 3 + 2] = m.pos.z;
      this.prismColors[i * 3] = m.color.r;
      this.prismColors[i * 3 + 1] = m.color.g;
      this.prismColors[i * 3 + 2] = m.color.b;
      this.prismSizes[i] = m.baseSize * (0.7 + 0.5 * env);
      this.prismAlphas[i] = env * twinkle * 0.96;
    }
    (this.prismGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.prismGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.prismGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.prismGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;

    // 3d. Step fine frosty ice-dust particles kicked up by skate blades
    this.frostDustMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < MAX_FROST_DUST; i++) {
      const d = this.frostDust[i];
      if (!d.active) {
        this.frostDustAlphas[i] = 0;
        this.frostDustSizes[i] = 0;
        continue;
      }
      d.age += dt;
      if (d.age >= d.maxAge) {
        d.active = false;
        this.frostDustAlphas[i] = 0;
        this.frostDustSizes[i] = 0;
        continue;
      }
      const t = d.age / d.maxAge;
      if (d.swirl !== 0) {
        const c = Math.cos(d.swirl * dt);
        const s = Math.sin(d.swirl * dt);
        const nx = d.vel.x * c - d.vel.z * s;
        const nz = d.vel.x * s + d.vel.z * c;
        d.vel.x = nx;
        d.vel.z = nz;
      }
      d.pos.addScaledVector(d.vel, dt);
      const dragPow = Math.pow(d.drag, dt * 60);
      d.vel.x *= dragPow;
      d.vel.z *= dragPow;
      d.vel.y -= d.gravity * dt;
      if (d.pos.y < 0.04) {
        d.pos.y = 0.04;
        d.vel.y *= -0.18;
        d.vel.x *= 0.85;
        d.vel.z *= 0.85;
      }

      const fadeIn = t < 0.14 ? t / 0.14 : 1;
      const fadeOut = Math.pow(Math.max(0, 1 - t), 1.35);
      const billow = 0.72 + t * 0.95;
      this.frostDustPositions[i * 3] = d.pos.x;
      this.frostDustPositions[i * 3 + 1] = d.pos.y;
      this.frostDustPositions[i * 3 + 2] = d.pos.z;
      this.frostDustColors[i * 3] = d.color.r;
      this.frostDustColors[i * 3 + 1] = d.color.g;
      this.frostDustColors[i * 3 + 2] = d.color.b;
      this.frostDustSizes[i] = d.baseSize * billow;
      this.frostDustAlphas[i] = fadeIn * fadeOut * 0.78;
    }
    (this.frostDustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.frostDustGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.frostDustGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.frostDustGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;

    // 4. Step expanding 3D shockwave rings on the ice
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / sw.maxAge;
      const eased = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.6 + (sw.maxRadius - 0.6) * eased);
      if (sw.riseHeight > 0) {
        sw.mesh.position.y = 0.14 + sw.riseHeight * eased;
      }
      sw.mat.opacity = (1 - t) * 0.88;
    }

    // 5. Step radial ice glow flashes
    for (const gf of this.glowFlashes) {
      if (!gf.active) continue;
      gf.age += dt;
      if (gf.age >= gf.maxAge) {
        gf.active = false;
        gf.mesh.visible = false;
        continue;
      }
      const t = gf.age / gf.maxAge;
      const eased = 1 - Math.pow(1 - t, 2.5);
      gf.mesh.scale.setScalar(0.8 + (gf.maxRadius - 0.8) * eased);
      gf.mat.uniforms.uOpacity.value = Math.pow(1 - t, 1.6) * 0.72;
    }

    // 6. Step prismatic 6-fold crystal starburst shockwave rings
    for (const sb of this.starbursts) {
      if (!sb.active) continue;
      sb.age += dt;
      if (sb.age >= sb.maxAge) {
        sb.active = false;
        sb.mesh.visible = false;
        continue;
      }
      const t = sb.age / sb.maxAge;
      const eased = 1 - Math.pow(1 - t, 2.4);
      sb.mesh.scale.setScalar(0.9 + (sb.maxRadius - 0.9) * eased);
      sb.mesh.rotation.y += sb.spinSpeed * dt;
      sb.mat.uniforms.uProgress.value = eased;
      sb.mat.uniforms.uOpacity.value = Math.pow(1 - t, 1.45) * 0.96;
    }
  }
}
