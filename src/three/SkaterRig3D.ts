import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { OutfitDefinition } from '../rhythm/Outfits';
import type { SkaterFlourishState } from '../types';

export interface SkaterUpdateTelemetry {
  turnRate: number;
  turnSign: number;
  jumpHeight: number;
  justLanded: boolean;
  landingIntensity: number;
}

export class SkaterRig3D {
  public readonly root = new THREE.Group();
  public readonly ghostMode: boolean;

  private modelRoot: THREE.Object3D | null = null;
  private hips: THREE.Object3D | null = null;
  private headPivot: THREE.Object3D | null = null;
  private armL: THREE.Object3D | null = null;
  private armR: THREE.Object3D | null = null;
  private legL: THREE.Object3D | null = null;
  private legR: THREE.Object3D | null = null;

  private matPrimary: THREE.MeshStandardMaterial | null = null;
  private matSecondary: THREE.MeshStandardMaterial | null = null;
  private matTrim: THREE.MeshStandardMaterial | null = null;

  // Shared couture Fresnel rim & micro-rhinestone sparkle uniforms (zero runtime recompiles)
  private coutureUniforms = {
    uFrgTime: { value: 0 },
    uFrgRim: { value: 0.72 },
    uFrgSparkle: { value: 0.85 },
    uFrgRimColor: { value: new THREE.Color(0xc8f6ff) },
  };
  private sequinShaderMat!: THREE.ShaderMaterial;

  // Grounding & combo aura
  private contactShadow!: THREE.Mesh;
  private contactShadowMat!: THREE.ShaderMaterial;
  private auraRing!: THREE.Mesh;
  private auraMat!: THREE.MeshBasicMaterial;
  private outerAuraRing!: THREE.Mesh;
  private outerAuraMat!: THREE.MeshBasicMaterial;
  private sequinPoints!: THREE.Points;
  private sequinBaseAngles: number[] = [];

  // Dynamic flowing silk ribbons & skirt flare sash
  private ribbonGroup = new THREE.Group();
  private ribbonMeshes: THREE.Mesh[] = [];
  private ribbonGeos: THREE.PlaneGeometry[] = [];
  private ribbonBasePos: Float32Array[] = [];
  private ribbonMat!: THREE.MeshStandardMaterial;
  private skirtFlareMesh!: THREE.Mesh;
  private skirtFlareMat!: THREE.MeshStandardMaterial;

  private currentLean = 0;
  private currentPitch = 0.09;
  private prevHeading = 0;
  private initializedHeading = false;
  private readonly skaterScale = 1.58;

  // Smooth momentum & landing recovery state for freestyle spin & aerial jump
  private spinEntryBlend = 0;
  private residualSpinYaw = 0;
  private aerialStartYaw = 0;
  private aerialEndYaw = 0;
  private aerialStartSpeed = 0;
  private aerialPeakHeight = 2.15;
  private aerialForwardImpulse = 0;
  private prevFlourish: SkaterFlourishState = 'none';
  private prevJumpHeight = 0;
  private landingRecoveryTimer = 0;
  private landingRecoveryIntensity = 0;

  // Smoothed limb pose targets so transitions between spin, aerial jump, and glide never pop
  private smoothArmL = new THREE.Vector3(0, 0.22, -0.16);
  private smoothArmR = new THREE.Vector3(0, -0.22, 0.16);
  private smoothLegL = new THREE.Vector3(0, 0, 0);
  private smoothLegR = new THREE.Vector3(0, 0, 0);
  private smoothHipY = 0.88;
  private targetArmL = new THREE.Vector3();
  private targetArmR = new THREE.Vector3();
  private targetLegL = new THREE.Vector3();
  private targetLegR = new THREE.Vector3();

  constructor(scene: THREE.Scene, opts?: { ghostMode?: boolean }) {
    this.ghostMode = Boolean(opts?.ghostMode);
    this.buildGroundingAndAura();
    this.buildFlowingRibbons();
    scene.add(this.root);
  }

  private baseRimStrength = 0.82;
  private baseSparkleStrength = 0.95;
  private slowMoHighlight = 0;
  private photoRimMultiplier = 1;

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setUltraDetail(isUltra: boolean): void {
    this.baseRimStrength = isUltra ? 0.82 : 0.45;
    this.baseSparkleStrength = isUltra ? 0.95 : 0.45;
    this.syncCoutureUniforms();
    if (this.sequinShaderMat) {
      this.sequinShaderMat.uniforms.uUltraDetail.value = isUltra ? 1.0 : 0.6;
    }
  }

  public setSlowMoHighlight(boost01: number): void {
    this.slowMoHighlight = THREE.MathUtils.clamp(boost01, 0, 1);
    this.syncCoutureUniforms();
  }

  public setPhotoRimBoost(multiplier: number): void {
    this.photoRimMultiplier = THREE.MathUtils.clamp(multiplier, 0, 3.0);
    this.syncCoutureUniforms();
  }

  private syncCoutureUniforms(): void {
    const rim = (this.baseRimStrength + this.slowMoHighlight * 1.15) * this.photoRimMultiplier;
    const sparkle = this.baseSparkleStrength + this.slowMoHighlight * 1.05;
    this.coutureUniforms.uFrgRim.value = rim;
    this.coutureUniforms.uFrgSparkle.value = sparkle;
  }

  private buildGroundingAndAura(): void {
    const shadowGeo = new THREE.PlaneGeometry(2.5, 2.5);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      uniforms: { uOpacity: { value: 0.46 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float alpha = (1.0 - smoothstep(0.14, 1.0, d)) * uOpacity;
          gl_FragColor = vec4(0.02, 0.07, 0.17, alpha);
        }
      `,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.contactShadow.position.y = 0.022;
    this.root.add(this.contactShadow);

    const ringGeo = new THREE.RingGeometry(0.92, 1.12, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0x7ce8ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.auraRing = new THREE.Mesh(ringGeo, this.auraMat);
    this.auraRing.position.y = 0.038;
    this.root.add(this.auraRing);

    const outerRingGeo = new THREE.RingGeometry(1.22, 1.32, 48);
    outerRingGeo.rotateX(-Math.PI / 2);
    this.outerAuraMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.outerAuraRing = new THREE.Mesh(outerRingGeo, this.outerAuraMat);
    this.outerAuraRing.position.y = 0.042;
    this.root.add(this.outerAuraRing);

    const count = 28;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.sequinBaseAngles.push(a);
      positions[i * 3] = Math.cos(a) * 0.76;
      positions[i * 3 + 1] = 1.05 + (i % 4) * 0.22;
      positions[i * 3 + 2] = Math.sin(a) * 0.76;
      phases[i] = i * 1.618;
    }
    const seqGeo = new THREE.BufferGeometry();
    seqGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    seqGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.sequinShaderMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xe6f9ff) },
        uUltraDetail: { value: 1.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uUltraDetail;
        attribute float aPhase;
        varying float vTwinkle;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vTwinkle = 0.45 + 0.55 * sin(uTime * 6.2 + aPhase * 3.1);
          float baseSize = (18.0 + vTwinkle * 14.0) * (0.75 + 0.25 * uUltraDetail);
          gl_PointSize = clamp(baseSize * (10.0 / max(1.5, -mvPos.z)), 3.0, 26.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vTwinkle;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          // Crisp 4-point diamond star-sparkle flare + bright crystal core
          float core = exp(-d * d * 14.0);
          float rayH = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.4);
          float rayV = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.4);
          float star = max(core, (rayH + rayV) * 0.65);
          vec3 col = mix(uColor, vec3(1.0), core * 0.85) * (1.05 + vTwinkle * 0.55);
          float alpha = clamp(star * (0.65 + vTwinkle * 0.35), 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.sequinPoints = new THREE.Points(seqGeo, this.sequinShaderMat);
    this.root.add(this.sequinPoints);
  }

  private buildFlowingRibbons(): void {
    this.ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xbef5ff,
      emissive: 0x7ce8ff,
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });

    // Twin flowing silk sash ribbons trailing from the skater's waist
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.PlaneGeometry(0.11, 0.88, 2, 10);
      // Anchor top edge at local origin y = 0 so it hangs downward & trails backward (-z)
      geo.translate(0, -0.44, 0);
      const basePos = new Float32Array(geo.attributes.position.array);
      const mesh = new THREE.Mesh(geo, this.ribbonMat);
      mesh.position.set(i === 0 ? -0.11 : 0.11, 0.02, -0.16);
      mesh.castShadow = false;
      this.ribbonGroup.add(mesh);
      this.ribbonMeshes.push(mesh);
      this.ribbonGeos.push(geo);
      this.ribbonBasePos.push(basePos);
    }

    // Translucent dynamic outer chiffon skirt-flare layer that expands during spins & leaps
    const skirtGeo = new THREE.ConeGeometry(0.36, 0.42, 24, 1, true);
    skirtGeo.translate(0, -0.18, 0);
    this.skirtFlareMat = new THREE.MeshStandardMaterial({
      color: 0xdaf6ff,
      emissive: 0x7ce8ff,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.skirtFlareMesh = new THREE.Mesh(skirtGeo, this.skirtFlareMat);
    this.skirtFlareMesh.position.set(0, 0.04, 0);
    this.ribbonGroup.add(this.skirtFlareMesh);
  }

  public async loadModel(): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync('assets/models/skater.glb');
    const model = gltf.scene;
    model.scale.setScalar(this.skaterScale);

    const box = new THREE.Box3().setFromObject(model);
    if (Number.isFinite(box.min.y)) {
      model.position.y -= box.min.y;
    }

    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = !this.ghostMode;
        obj.receiveShadow = !this.ghostMode;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (this.ghostMode) {
            const ghostMat = mat.clone();
            ghostMat.transparent = true;
            ghostMat.opacity = 0.62;
            ghostMat.roughness = 0.14;
            ghostMat.metalness = 0.28;
            ghostMat.depthWrite = true;
            if (ghostMat.name === 'DressPrimary') {
              ghostMat.color.setHex(0xa882ff);
              ghostMat.emissive.setHex(0x6e44ff);
              ghostMat.emissiveIntensity = 0.95;
              this.matPrimary = ghostMat;
            } else if (ghostMat.name === 'DressSecondary') {
              ghostMat.color.setHex(0xbef4ff);
              ghostMat.emissive.setHex(0x66dcff);
              ghostMat.emissiveIntensity = 0.78;
              this.matSecondary = ghostMat;
            } else if (ghostMat.name === 'DressTrim') {
              ghostMat.color.setHex(0xe5c8ff);
              ghostMat.emissive.setHex(0xc88aff);
              ghostMat.emissiveIntensity = 1.65;
              this.matTrim = ghostMat;
            } else {
              // Spectral silver-lavender skin, hair, and boots
              ghostMat.color.lerp(new THREE.Color(0xc8d8ff), 0.72);
              ghostMat.emissive.setHex(0x6c88e8);
              ghostMat.emissiveIntensity = 0.58;
            }
            obj.material = ghostMat;
          } else {
            // Upgrade player costume & skates to ultra-HD physical velvet/silk sheen + Fresnel rim + micro-rhinestone sparkle
            if (mat.name === 'DressPrimary' || mat.name === 'DressSecondary' || mat.name === 'DressTrim') {
              const isTrim = mat.name === 'DressTrim';
              const phys = new THREE.MeshPhysicalMaterial({
                name: mat.name,
                color: mat.color.clone(),
                map: mat.map,
                normalMap: mat.normalMap,
                roughnessMap: mat.roughnessMap,
                emissive: mat.emissive.clone(),
                emissiveIntensity: mat.emissiveIntensity,
                roughness: isTrim ? 0.09 : 0.24,
                metalness: isTrim ? 0.72 : 0.16,
                clearcoat: isTrim ? 1.0 : 0.65,
                clearcoatRoughness: isTrim ? 0.06 : 0.16,
                sheen: isTrim ? 0.35 : 1.0,
                sheenRoughness: 0.26,
                sheenColor: new THREE.Color(0xdcf6ff),
                iridescence: isTrim ? 0.88 : 0.42,
                iridescenceIOR: 1.42,
                envMapIntensity: isTrim ? 1.95 : 1.6,
              });
              phys.customProgramCacheKey = () => 'skater-couture-fresnel-v1';
              phys.onBeforeCompile = (shader) => {
                shader.uniforms.uFrgTime = this.coutureUniforms.uFrgTime;
                shader.uniforms.uFrgRim = this.coutureUniforms.uFrgRim;
                shader.uniforms.uFrgSparkle = this.coutureUniforms.uFrgSparkle;
                shader.uniforms.uFrgRimColor = this.coutureUniforms.uFrgRimColor;
                shader.fragmentShader = shader.fragmentShader
                  .replace(
                    '#include <common>',
                    `#include <common>
                    uniform float uFrgTime;
                    uniform float uFrgRim;
                    uniform float uFrgSparkle;
                    uniform vec3 uFrgRimColor;
                    float frgHash21(vec2 p) {
                      p = fract(p * vec2(127.1, 311.7));
                      p += dot(p, p + 34.12);
                      return fract(p.x * p.y);
                    }`
                  )
                  .replace(
                    '#include <opaque_fragment>',
                    `// Crisp Fresnel rim silhouette separation + couture micro-rhinestone crystal sparkle
                    float frgNdotV = clamp(abs(dot(normalize(normal), normalize(geometryViewDir))), 0.0, 1.0);
                    float frgFresnel = pow(1.0 - frgNdotV, 3.1);
                    outgoingLight += uFrgRimColor * frgFresnel * uFrgRim * 0.42;
                    vec2 frgCell = floor(gl_FragCoord.xy * 0.45 + normal.xy * 18.0);
                    float frgRnd = frgHash21(frgCell);
                    float frgTwinkle = pow(max(0.0, sin(uFrgTime * (5.2 + frgRnd * 6.0) + frgRnd * 42.0 + frgNdotV * 8.0)), 10.0);
                    float frgGlint = step(0.96, frgRnd) * frgTwinkle * uFrgSparkle;
                    outgoingLight += mix(uFrgRimColor, vec3(1.0), 0.72) * frgGlint * 0.95;
                    #include <opaque_fragment>`
                  );
              };
              obj.material = phys;
              if (mat.name === 'DressPrimary') this.matPrimary = phys;
              else if (mat.name === 'DressSecondary') this.matSecondary = phys;
              else if (mat.name === 'DressTrim') this.matTrim = phys;
            } else if (mat.name.toLowerCase().includes('blade') || mat.name.toLowerCase().includes('steel')) {
              const bladeMat = new THREE.MeshPhysicalMaterial({
                name: mat.name,
                color: new THREE.Color(0xeef6ff),
                roughness: 0.05,
                metalness: 0.98,
                clearcoat: 1.0,
                clearcoatRoughness: 0.03,
                envMapIntensity: 2.2,
              });
              obj.material = bladeMat;
            } else {
              mat.envMapIntensity = 1.28;
            }
          }
        }
      }
    });

    this.hips = model.getObjectByName('Hips') ?? null;
    this.headPivot = model.getObjectByName('HeadPivot') ?? null;
    this.armL = model.getObjectByName('ArmPivot_L') ?? null;
    this.armR = model.getObjectByName('ArmPivot_R') ?? null;
    this.legL = model.getObjectByName('LegPivot_L') ?? null;
    this.legR = model.getObjectByName('LegPivot_R') ?? null;

    if (this.hips) {
      this.hips.add(this.ribbonGroup);
    } else {
      this.ribbonGroup.position.y = 0.88;
      model.add(this.ribbonGroup);
    }

    this.modelRoot = model;
    this.root.add(model);
  }

  public applyOutfit(outfit: OutfitDefinition, timeSec: number): void {
    this.coutureUniforms.uFrgTime.value = timeSec;
    this.sequinShaderMat.uniforms.uTime.value = timeSec;

    if (this.ghostMode) {
      // Shimmering cool violet / silver-cyan phantom palette
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.2);
      if (this.matPrimary && this.matSecondary && this.matTrim) {
        this.matPrimary.emissiveIntensity = 0.82 + pulse * 0.34;
        this.matSecondary.emissiveIntensity = 0.65 + pulse * 0.28;
        this.matTrim.emissiveIntensity = 1.45 + pulse * 0.55;
      }
      this.ribbonMat.color.setHex(0xc8b4ff);
      this.ribbonMat.emissive.setHex(0x9a6eff);
      this.ribbonMat.opacity = 0.68;
      this.skirtFlareMat.color.setHex(0xb4f0ff);
      this.skirtFlareMat.emissive.setHex(0x7e6bff);
      this.skirtFlareMat.opacity = 0.38;
      this.sequinShaderMat.uniforms.uColor.value.setHex(0xc4b0ff);
      return;
    }

    if (this.matPrimary && this.matSecondary && this.matTrim) {
      if (outfit.prismCycle) {
        const h1 = (timeSec * 0.28) % 1;
        const h2 = (h1 + 0.35) % 1;
        const h3 = (h1 + 0.65) % 1;
        this.matPrimary.color.setHSL(h1, 0.78, 0.72);
        this.matPrimary.emissive.setHSL(h1, 0.85, 0.45);
        this.matPrimary.emissiveIntensity = 0.28;

        this.matSecondary.color.setHSL(h2, 0.72, 0.84);
        this.matSecondary.emissive.setHSL(h2, 0.8, 0.5);
        this.matSecondary.emissiveIntensity = 0.22;

        this.matTrim.color.setHSL(h3, 0.9, 0.78);
        this.matTrim.emissive.setHSL(h3, 0.92, 0.6);
        this.matTrim.emissiveIntensity = 1.2;

        this.coutureUniforms.uFrgRimColor.value.setHSL(h2, 0.85, 0.86);
        this.ribbonMat.color.setHSL(h2, 0.82, 0.8);
        this.ribbonMat.emissive.setHSL(h3, 0.9, 0.62);
        this.skirtFlareMat.color.setHSL(h1, 0.75, 0.8);
        this.skirtFlareMat.emissive.setHSL(h2, 0.85, 0.55);
      } else {
        this.matPrimary.color.setHex(outfit.swatchPrimary);
        this.matPrimary.emissive.setHex(outfit.shimmerPrimary);
        this.matPrimary.emissiveIntensity = 0.18;

        this.matSecondary.color.setHex(outfit.swatchSecondary);
        this.matSecondary.emissive.setHex(outfit.shimmerSecondary);
        this.matSecondary.emissiveIntensity = 0.14;

        this.matTrim.color.setHex(outfit.trailAccentColor);
        this.matTrim.emissive.setHex(outfit.trailAccentColor);
        this.matTrim.emissiveIntensity = 1.05;

        this.coutureUniforms.uFrgRimColor.value
          .setHex(outfit.shimmerPrimary)
          .lerp(new THREE.Color(0xe6f9ff), 0.45);
        this.ribbonMat.color.setHex(outfit.swatchSecondary);
        this.ribbonMat.emissive.setHex(outfit.trailAccentColor);
        this.skirtFlareMat.color.setHex(outfit.swatchPrimary);
        this.skirtFlareMat.emissive.setHex(outfit.shimmerPrimary);
      }
    }

    if (outfit.prismCycle) {
      this.sequinShaderMat.uniforms.uColor.value.setHSL((timeSec * 0.4) % 1, 0.9, 0.82);
    } else {
      this.sequinShaderMat.uniforms.uColor.value.setHex(outfit.shimmerPrimary);
    }
  }

  public beginAerialJumpFromSpin(
    startSpinAngle: number,
    releaseSpinSpeed: number,
    holdCharge01: number,
    comboTier: number,
    fullCompletion: boolean
  ): number {
    const twoPi = Math.PI * 2;
    this.aerialStartYaw = startSpinAngle;
    this.aerialStartSpeed = Math.max(4.0, releaseSpinSpeed);
    const isQuad = fullCompletion && (comboTier >= 1 || holdCharge01 >= 0.72);
    const minExtraTurns = isQuad ? 4.0 : fullCompletion ? 3.0 : 1.15;
    const rawEnd = startSpinAngle + minExtraTurns * twoPi;
    // Align landing yaw cleanly to a full 2*PI multiple so the skater lands facing forward with zero snap
    this.aerialEndYaw = Math.ceil(rawEnd / twoPi) * twoPi;
    this.aerialPeakHeight = fullCompletion
      ? (isQuad ? 2.42 : 2.15) + comboTier * 0.16 + holdCharge01 * 0.28
      : 1.32 + comboTier * 0.1 + holdCharge01 * 0.18;
    this.aerialForwardImpulse = fullCompletion ? 0.65 + holdCharge01 * 0.24 : 0.34;
    this.residualSpinYaw = 0;
    return isQuad ? 4 : fullCompletion ? 3 : 1;
  }

  public releaseSpinGracefully(currentSpinAngle: number): void {
    const twoPi = Math.PI * 2;
    // Wrap remaining angle to nearest [-PI, PI] so skater unwinds smoothly back to forward heading
    let rem = currentSpinAngle % twoPi;
    if (rem > Math.PI) rem -= twoPi;
    if (rem < -Math.PI) rem += twoPi;
    this.residualSpinYaw = rem;
  }

  public update(
    dt: number,
    timeSec: number,
    worldX: number,
    worldZ: number,
    headingAngle: number,
    beatPulse: number,
    energy: number,
    comboTier: number,
    outfit: OutfitDefinition,
    activeFlourish: SkaterFlourishState,
    flourishProgress: number,
    freestyleSpinAngle = 0,
    holdProgress = 0,
    freestyleSpinSpeed = 0
  ): SkaterUpdateTelemetry {
    // Detect transition out of aerial_jump / leap for gentle post-landing glide recovery
    if (
      (this.prevFlourish === 'aerial_jump' || this.prevFlourish === 'leap') &&
      activeFlourish === 'none'
    ) {
      this.landingRecoveryTimer = 0.26;
      this.landingRecoveryIntensity = this.prevFlourish === 'aerial_jump' ? 1.0 : 0.55;
    }
    this.prevFlourish = activeFlourish;

    if (this.landingRecoveryTimer > 0) {
      this.landingRecoveryTimer = Math.max(0, this.landingRecoveryTimer - dt);
    }

    // Smooth entry/exit blend for freestyle spin posture
    const targetSpinBlend = activeFlourish === 'freestyle_spin' ? 1 : 0;
    this.spinEntryBlend = THREE.MathUtils.lerp(
      this.spinEntryBlend,
      targetSpinBlend,
      1 - Math.exp(-dt * 8.5)
    );

    // Smoothly unwind any residual spin yaw if a hold ended early
    if (Math.abs(this.residualSpinYaw) > 0.002) {
      this.residualSpinYaw = THREE.MathUtils.lerp(this.residualSpinYaw, 0, 1 - Math.exp(-dt * 7.5));
    } else {
      this.residualSpinYaw = 0;
    }

    // Subtle forward glide momentum arc during aerial_jump release (peaks mid-air, settles cleanly on landing)
    let forwardOffset = 0;
    if (activeFlourish === 'aerial_jump') {
      const airStart = 0.07;
      const airEnd = 0.78;
      if (flourishProgress > airStart && flourishProgress < airEnd) {
        const u = (flourishProgress - airStart) / (airEnd - airStart);
        forwardOffset = Math.sin(u * Math.PI) * this.aerialForwardImpulse;
      }
    }
    const finalWorldX = worldX + Math.cos(headingAngle) * forwardOffset;
    const finalWorldZ = worldZ + Math.sin(headingAngle) * forwardOffset;
    this.root.position.set(finalWorldX, 0, finalWorldZ);

    const targetYaw = Math.PI * 0.5 - headingAngle;
    if (!this.initializedHeading) {
      this.prevHeading = targetYaw;
      this.initializedHeading = true;
    }
    let deltaYaw = targetYaw - this.prevHeading;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    this.prevHeading = targetYaw;

    const angularVel = deltaYaw / Math.max(0.008, dt);
    const turnRate = Math.abs(angularVel);
    const turnSign = angularVel >= 0 ? 1 : -1;

    // Smooth expressive banking into turns (gradually centers upright during freestyle spins)
    const rawTurnLean = THREE.MathUtils.clamp(angularVel * 0.18, -0.42, 0.42);
    const targetLean =
      activeFlourish === 'freestyle_spin'
        ? rawTurnLean * (1 - this.spinEntryBlend)
        : rawTurnLean;
    this.currentLean = THREE.MathUtils.lerp(this.currentLean, targetLean, 1 - Math.exp(-dt * 8.0));

    let targetPitch = 0.1 + Math.min(0.12, turnRate * 0.03) + beatPulse * 0.035;
    if (activeFlourish === 'freestyle_spin') {
      targetPitch = THREE.MathUtils.lerp(0.11, 0.02, this.spinEntryBlend);
    } else if (activeFlourish === 'aerial_jump') {
      if (flourishProgress < 0.07) {
        // Athletic forward dip into takeoff edge
        targetPitch = 0.18;
      } else if (flourishProgress < 0.78) {
        const u = (flourishProgress - 0.07) / 0.71;
        targetPitch = 0.05 - Math.sin(u * Math.PI) * 0.15;
      } else {
        // Cushioned forward-leaning landing check-out
        const landU = (flourishProgress - 0.78) / 0.22;
        targetPitch = 0.12 + Math.sin(landU * Math.PI) * 0.11;
      }
    } else if (activeFlourish === 'leap') {
      targetPitch = 0.04 - Math.sin(flourishProgress * Math.PI) * 0.12;
    } else if (activeFlourish === 'glide') {
      targetPitch = 0.18 + Math.sin(flourishProgress * Math.PI) * 0.12;
    }
    this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, targetPitch, 1 - Math.exp(-dt * 9.0));

    this.applyOutfit(outfit, timeSec);

    let jumpY = 0;
    let isSpinningFast = false;
    const spinEnergy01 = THREE.MathUtils.clamp(freestyleSpinSpeed / 22, 0, 1);

    if (this.modelRoot) {
      let spinYaw = this.residualSpinYaw;
      let stumbleRoll = 0;
      const glidePhase = timeSec * 4.0;

      if (activeFlourish === 'freestyle_spin') {
        // Smooth momentum-ramped 3D pirouette driven by player hold
        spinYaw = freestyleSpinAngle;
        const liftTarget = 0.06 + holdProgress * 0.16 + Math.sin(timeSec * 10) * 0.018;
        jumpY = liftTarget * this.spinEntryBlend;
        isSpinningFast = spinEnergy01 > 0.25 || this.spinEntryBlend > 0.35;
      } else if (activeFlourish === 'aerial_jump') {
        // 3-phase Axel/Lutz aerial arc: quick takeoff prep -> true parabolic gravity curve -> cushioned landing
        const airStart = 0.07;
        const airEnd = 0.78;
        const totalDeltaYaw = Math.max(Math.PI * 2, this.aerialEndYaw - this.aerialStartYaw);

        if (flourishProgress < airStart) {
          // Takeoff wind-up: preserve spin angular momentum seamlessly into launch
          const u = flourishProgress / airStart;
          jumpY = 0;
          spinYaw = this.aerialStartYaw + u * (totalDeltaYaw * 0.07);
          isSpinningFast = true;
        } else if (flourishProgress < airEnd) {
          const u = (flourishProgress - airStart) / (airEnd - airStart);
          // True graceful parabolic height curve: 4*u*(1-u) with slight hang-time loft
          const parabola = 4 * u * (1 - u);
          jumpY = Math.pow(Math.max(0, parabola), 0.92) * this.aerialPeakHeight;
          // Momentum-preserving cubic ease-out: fast rotation at launch matching spin speed, graceful deceleration into landing
          const speedRatio = THREE.MathUtils.clamp(this.aerialStartSpeed / 18, 0.7, 1.35);
          const power = 1.65 + 0.35 * speedRatio;
          const easedRot = 1 - Math.pow(1 - u, power);
          spinYaw = this.aerialStartYaw + totalDeltaYaw * (0.07 + 0.93 * easedRot);
          isSpinningFast = u < 0.85;
        } else {
          // Cushioned landing phase: grounded, facing cleanly forward (aerialEndYaw % 2PI == 0)
          jumpY = 0;
          spinYaw = this.aerialEndYaw;
          isSpinningFast = false;
        }
      } else if (activeFlourish === 'spin') {
        // Expressive high-speed 3D pirouette (double/triple rotation on high combos)
        const rotations = comboTier >= 2 ? 3 : 2;
        const eased = 1 - Math.pow(1 - flourishProgress, 2.3);
        spinYaw = eased * Math.PI * 2 * rotations;
        jumpY = Math.sin(flourishProgress * Math.PI) * (0.22 + comboTier * 0.06);
        isSpinningFast = true;
      } else if (activeFlourish === 'leap') {
        // Soaring figure-skating axel leap with parabolic hang-time & cushioned finish
        const airEnd = 0.84;
        if (flourishProgress < airEnd) {
          const u = flourishProgress / airEnd;
          const parabola = 4 * u * (1 - u);
          jumpY = Math.pow(Math.max(0, parabola), 0.9) * (1.28 + comboTier * 0.12);
          const easedRot = 1 - Math.pow(1 - u, 1.75);
          spinYaw = easedRot * Math.PI * (comboTier >= 2 ? 4 : 2);
          isSpinningFast = u < 0.88;
        } else {
          jumpY = 0;
          spinYaw = 0;
          isSpinningFast = false;
        }
      } else if (activeFlourish === 'glide') {
        // Graceful low arabesque glide lift
        jumpY = Math.sin(flourishProgress * Math.PI) * 0.09;
      } else if (activeFlourish === 'stumble') {
        stumbleRoll = Math.sin(flourishProgress * Math.PI * 3) * 0.3;
      }

      this.modelRoot.position.y = jumpY;
      this.modelRoot.rotation.set(
        this.currentPitch,
        targetYaw + spinYaw,
        this.currentLean + stumbleRoll
      );

      if (this.hips) {
        // Deep knee-bend absorption on takeoff/landing + post-landing recovery + rhythmic skating bounce
        let landingDip = 0;
        if (activeFlourish === 'aerial_jump') {
          if (flourishProgress < 0.08) {
            // Takeoff coil
            landingDip = Math.sin((flourishProgress / 0.08) * Math.PI) * 0.14;
          } else if (flourishProgress >= 0.78) {
            // Cushioned landing knee-bend absorbing impact then rising smoothly back to skating posture
            const landU = (flourishProgress - 0.78) / 0.22;
            landingDip = Math.sin(landU * Math.PI) * 0.21;
          }
        } else if (activeFlourish === 'leap' && flourishProgress >= 0.82) {
          const landU = (flourishProgress - 0.82) / 0.18;
          landingDip = Math.sin(landU * Math.PI) * 0.14;
        } else if (this.landingRecoveryTimer > 0) {
          const recU = this.landingRecoveryTimer / 0.26;
          landingDip = recU * recU * 0.06 * this.landingRecoveryIntensity;
        }
        const kneeBounce = Math.sin(glidePhase * 2) * 0.026 + beatPulse * 0.03 + landingDip;
        const targetHipY = 0.88 - kneeBounce;
        this.smoothHipY = THREE.MathUtils.lerp(this.smoothHipY, targetHipY, 1 - Math.exp(-dt * 16));
        this.hips.position.y = this.smoothHipY;
      }

      const limbLerp = 1 - Math.exp(-dt * 14);

      if (this.armL && this.armR) {
        if (activeFlourish === 'freestyle_spin') {
          // Arms sweep smoothly from open ballet prep into a soaring overhead fifth-position crown as spin builds
          const crown = this.spinEntryBlend * Math.min(1, 0.25 + holdProgress * 0.85);
          this.targetArmL.set(-0.28 * crown, 0.42 * crown, -0.3 - crown * 1.52);
          this.targetArmR.set(-0.28 * crown, -0.42 * crown, 0.3 + crown * 1.52);
        } else if (activeFlourish === 'aerial_jump') {
          // Tight rotational axel tuck -> soaring extended wingspan at apex -> wide graceful check-out landing
          if (flourishProgress < 0.44) {
            const tuck = Math.sin((flourishProgress / 0.44) * Math.PI * 0.5);
            this.targetArmL.set(-0.55 * tuck, 0.65 * tuck, -0.25 - tuck * 0.35);
            this.targetArmR.set(-0.55 * tuck, -0.65 * tuck, 0.25 + tuck * 0.35);
          } else if (flourishProgress < 0.78) {
            const open = Math.sin(((flourishProgress - 0.44) / 0.34) * Math.PI * 0.5);
            this.targetArmL.set(-0.35 * open, 0.4 * open, -0.25 - open * 1.15);
            this.targetArmR.set(-0.35 * open, -0.4 * open, 0.25 + open * 1.15);
          } else {
            // Wide poised landing check-out arms easing smoothly back into glide
            const landU = (flourishProgress - 0.78) / 0.22;
            const checkOut = Math.cos(landU * Math.PI * 0.5);
            this.targetArmL.set(-0.22 * checkOut, 0.35 * checkOut, -0.22 - checkOut * 0.85);
            this.targetArmR.set(-0.22 * checkOut, -0.35 * checkOut, 0.22 + checkOut * 0.85);
          }
        } else if (activeFlourish === 'spin') {
          const lift = Math.sin(flourishProgress * Math.PI);
          this.targetArmL.set(-0.25 * lift, 0.35 * lift, -0.35 - lift * 1.35);
          this.targetArmR.set(-0.25 * lift, -0.35 * lift, 0.35 + lift * 1.35);
        } else if (activeFlourish === 'leap') {
          const spread = Math.sin(flourishProgress * Math.PI);
          this.targetArmL.set(-0.3 * spread, 0.45 * spread, -0.15 - spread * 0.72);
          this.targetArmR.set(-0.3 * spread, -0.45 * spread, 0.15 + spread * 0.72);
        } else if (activeFlourish === 'glide') {
          const ext = Math.sin(flourishProgress * Math.PI);
          this.targetArmL.set(-0.65 * ext, 0.3 * ext, -0.22 - ext * 0.35);
          this.targetArmR.set(0.35 * ext, -0.4 * ext, 0.25 + ext * 0.45);
        } else {
          // Graceful post-landing check-out arms blending smoothly into rhythmic skating glide
          const recU = this.landingRecoveryTimer / 0.26;
          const checkOut = recU * recU * this.landingRecoveryIntensity;
          const sway = Math.sin(glidePhase) * 0.28;
          this.targetArmL.set(
            sway * 0.5 - checkOut * 0.24,
            0.22 + sway * 0.3 + checkOut * 0.42,
            -0.18 + beatPulse * 0.15 - this.currentLean * 0.38 - checkOut * 0.62
          );
          this.targetArmR.set(
            -sway * 0.5 - checkOut * 0.24,
            -0.22 + sway * 0.3 - checkOut * 0.42,
            0.18 - beatPulse * 0.15 - this.currentLean * 0.38 + checkOut * 0.62
          );
        }
        this.smoothArmL.lerp(this.targetArmL, limbLerp);
        this.smoothArmR.lerp(this.targetArmR, limbLerp);
        this.armL.rotation.set(this.smoothArmL.x, this.smoothArmL.y, this.smoothArmL.z);
        this.armR.rotation.set(this.smoothArmR.x, this.smoothArmR.y, this.smoothArmR.z);
      }

      if (this.legL && this.legR) {
        if (activeFlourish === 'freestyle_spin') {
          // Crisp attitude / passé pirouette leg smoothly tightening as spin accelerates
          const tuck = this.spinEntryBlend * (0.42 + holdProgress * 0.58);
          this.targetLegL.set(0.06 * tuck, 0, 0);
          this.targetLegR.set(-0.78 * tuck, 0.28 * tuck, 0.42 * tuck);
        } else if (activeFlourish === 'aerial_jump') {
          if (flourishProgress < 0.42) {
            const arc = Math.sin((flourishProgress / 0.42) * Math.PI * 0.5);
            this.targetLegL.set(0.24 * arc, 0, -0.08 * arc);
            this.targetLegR.set(-0.76 * arc, 0.22 * arc, 0.24 * arc);
          } else if (flourishProgress < 0.78) {
            const u = (flourishProgress - 0.42) / 0.36;
            const arc = Math.sin(u * Math.PI);
            this.targetLegL.set(0.68 * arc, 0, -0.14 * arc);
            this.targetLegR.set(-0.92 * arc, 0, 0.14 * arc);
          } else {
            // Cushioned one-foot landing knee bend with free leg sweeping back in graceful check-out
            const landU = (flourishProgress - 0.78) / 0.22;
            const bend = Math.sin(landU * Math.PI);
            this.targetLegL.set(0.32 * bend, 0, -0.05 * bend);
            this.targetLegR.set(-0.62 * bend, 0.08 * bend, 0.12 * bend);
          }
        } else if (activeFlourish === 'spin') {
          const tuck = Math.sin(flourishProgress * Math.PI);
          this.targetLegL.set(0.05 * tuck, 0, 0);
          this.targetLegR.set(-0.68 * tuck, 0.22 * tuck, 0.34 * tuck);
        } else if (activeFlourish === 'leap') {
          const arc = Math.sin(flourishProgress * Math.PI);
          this.targetLegL.set(0.58 * arc, 0, -0.12 * arc);
          this.targetLegR.set(-0.82 * arc, 0, 0.12 * arc);
        } else {
          const recU = this.landingRecoveryTimer / 0.26;
          const postArabesque = recU * recU * this.landingRecoveryIntensity * 0.52;
          const stride = Math.sin(glidePhase) * 0.32;
          const arabesque = activeFlourish === 'glide' ? Math.sin(flourishProgress * Math.PI) * 0.76 : 0;
          this.targetLegL.set(stride * 0.68 + postArabesque * 0.22, 0, -this.currentLean * 0.24);
          this.targetLegR.set(-stride * 0.68 - arabesque - postArabesque, 0, -this.currentLean * 0.24);
        }
        this.smoothLegL.lerp(this.targetLegL, limbLerp);
        this.smoothLegR.lerp(this.targetLegR, limbLerp);
        this.legL.rotation.set(this.smoothLegL.x, this.smoothLegL.y, this.smoothLegL.z);
        this.legR.rotation.set(this.smoothLegR.x, this.smoothLegR.y, this.smoothLegR.z);
      }

      if (this.headPivot) {
        const spotYaw = isSpinningFast ? Math.sin(timeSec * 14.0) * 0.12 : Math.sin(glidePhase * 0.5) * 0.15;
        this.headPivot.rotation.set(
          -0.06 - jumpY * 0.09 + beatPulse * 0.03,
          spotYaw + this.currentLean * 0.34,
          -this.currentLean * 0.55
        );
      }

      // Dynamic vertex-animated flowing silk sash ribbons & skirt flare
      this.updateRibbonsAndSkirt(
        timeSec,
        turnRate,
        turnSign,
        jumpY,
        isSpinningFast,
        energy,
        comboTier,
        activeFlourish === 'freestyle_spin' ? holdProgress * this.spinEntryBlend : 0
      );

      const shadowScale = Math.max(0.42, 1.0 - jumpY * 0.24);
      this.contactShadow.scale.setScalar(shadowScale);
      this.contactShadowMat.uniforms.uOpacity.value = 0.46 * shadowScale;
    }

    // Inner & outer combo aura rings
    const spinBoost = activeFlourish === 'freestyle_spin' ? 0.25 + holdProgress * 0.32 : 0;
    const auraScale = 1.0 + energy * 0.3 + beatPulse * 0.16 + comboTier * 0.1 + spinBoost;
    this.auraRing.scale.setScalar(auraScale);
    if (this.ghostMode) {
      this.auraMat.color.setHex(activeFlourish === 'freestyle_spin' ? 0xd8a8ff : 0x9c7eff);
      this.auraMat.opacity = Math.min(0.82, 0.34 + beatPulse * 0.26 + spinBoost * 0.5);
    } else if (activeFlourish === 'freestyle_spin') {
      this.auraMat.color.setHex(0xffd97d);
      this.auraMat.opacity = Math.min(0.95, 0.38 + beatPulse * 0.34 + comboTier * 0.08 + spinBoost);
    } else if (outfit.prismCycle || comboTier >= 3) {
      this.auraMat.color.setHSL((timeSec * 0.32) % 1, 0.88, 0.74);
      this.auraMat.opacity = Math.min(0.95, 0.38 + beatPulse * 0.34 + comboTier * 0.08 + spinBoost);
    } else {
      this.auraMat.color.setHex(energy > 0.72 ? outfit.trailAccentColor : outfit.auraColor);
      this.auraMat.opacity = Math.min(0.95, 0.38 + beatPulse * 0.34 + comboTier * 0.08 + spinBoost);
    }

    this.outerAuraRing.scale.setScalar(auraScale * (1.16 + Math.sin(timeSec * 5.2) * 0.04));
    this.outerAuraRing.rotation.z = timeSec * (activeFlourish === 'freestyle_spin' ? 5.2 : 1.4);
    if (this.ghostMode) {
      this.outerAuraMat.color.setHex(0x7ee8ff);
      this.outerAuraMat.opacity =
        activeFlourish === 'freestyle_spin' ? 0.52 + holdProgress * 0.28 : 0.24 + beatPulse * 0.2;
    } else {
      this.outerAuraMat.opacity =
        activeFlourish === 'freestyle_spin'
          ? 0.58 + holdProgress * 0.35
          : comboTier >= 2
          ? 0.28 + beatPulse * 0.32 + (comboTier >= 3 ? 0.18 : 0)
          : 0;
      if (activeFlourish === 'freestyle_spin') {
        this.outerAuraMat.color.setHex(0xff84e8);
      } else if (comboTier >= 3) {
        this.outerAuraMat.color.setHSL((timeSec * 0.4 + 0.33) % 1, 0.9, 0.76);
      } else {
        this.outerAuraMat.color.setHex(outfit.trailAccentColor);
      }
    }

    const seqPos = this.sequinPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.sequinBaseAngles.length; i++) {
      const a =
        this.sequinBaseAngles[i] +
        timeSec * (1.9 + comboTier * 0.5 + (isSpinningFast ? 2.4 : 0) + holdProgress * 3.0);
      const r = 0.76 + Math.sin(timeSec * 4.2 + i) * 0.14 + (isSpinningFast ? 0.22 : 0);
      seqPos.setXYZ(
        i,
        Math.cos(a) * r,
        0.95 + Math.sin(timeSec * 3.2 + i * 1.1) * 0.26 + jumpY,
        Math.sin(a) * r
      );
    }
    seqPos.needsUpdate = true;

    const justLanded = this.prevJumpHeight > 0.24 && jumpY <= 0.04;
    const landingIntensity = justLanded
      ? Math.min(1.6, 0.75 + this.prevJumpHeight * 0.45)
      : 0;
    this.prevJumpHeight = jumpY;

    return { turnRate, turnSign, jumpHeight: jumpY, justLanded, landingIntensity };
  }

  private updateRibbonsAndSkirt(
    timeSec: number,
    turnRate: number,
    turnSign: number,
    jumpY: number,
    isSpinningFast: boolean,
    energy: number,
    comboTier: number,
    spinCharge = 0
  ): void {
    const flare =
      1.0 +
      (isSpinningFast ? 0.45 + spinCharge * 0.28 : 0) +
      Math.min(0.24, turnRate * 0.06) +
      jumpY * 0.15;
    this.skirtFlareMesh.scale.set(flare, 1.0 - (isSpinningFast ? 0.18 : 0), flare);
    this.skirtFlareMat.opacity = 0.36 + energy * 0.18 + (isSpinningFast ? 0.2 : 0);
    this.ribbonMat.emissiveIntensity = 0.42 + energy * 0.35 + comboTier * 0.22 + spinCharge * 0.5;

    const flutterFreq = 7.5 + energy * 3.5 + (isSpinningFast ? 6.5 + spinCharge * 4.0 : 0);
    for (let r = 0; r < this.ribbonGeos.length; r++) {
      const geo = this.ribbonGeos[r];
      const base = this.ribbonBasePos[r];
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const sideDir = r === 0 ? -1 : 1;

      for (let v = 0; v < posAttr.count; v++) {
        const bx = base[v * 3];
        const by = base[v * 3 + 1]; // 0 at waist down to -0.88 at tip
        const bz = base[v * 3 + 2];
        const t = Math.max(0, Math.min(1, -by / 0.88)); // 0 at waist, 1 at tip
        const t2 = t * t;

        const waveX = Math.sin(timeSec * flutterFreq - t * 4.8 + r * 2.1) * 0.14 * t2;
        const turnSway = -turnSign * Math.min(0.32, turnRate * 0.09) * t2;
        const spinOut = isSpinningFast ? sideDir * (0.38 + spinCharge * 0.22) * t2 : 0;
        const trailBack = -(0.28 + energy * 0.22 + (isSpinningFast ? 0.24 : 0)) * t2;
        const liftY = (jumpY * 0.25 + (isSpinningFast ? 0.3 + spinCharge * 0.16 : 0.08)) * t2;

        posAttr.setXYZ(v, bx + waveX + turnSway + spinOut, by + liftY, bz + trailBack);
      }
      posAttr.needsUpdate = true;
    }
  }

  public getHeadWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    target.copy(this.root.position);
    target.y += 2.85 + (this.modelRoot?.position.y ?? 0);
    return target;
  }

  public getHandWorldPositions(leftOut: THREE.Vector3, rightOut: THREE.Vector3): void {
    const yaw = this.modelRoot?.rotation.y ?? 0;
    const jumpY = this.modelRoot?.position.y ?? 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const armSpan = 0.72;
    const handY = 1.65 + jumpY;

    // Rotate local (+/-armSpan, handY, 0.15) by modelRoot yaw so hand spark trails spiral cleanly during spins
    leftOut.set(
      this.root.position.x + (-armSpan * cosY + 0.15 * sinY),
      handY,
      this.root.position.z + (armSpan * sinY + 0.15 * cosY)
    );
    rightOut.set(
      this.root.position.x + (armSpan * cosY + 0.15 * sinY),
      handY,
      this.root.position.z + (-armSpan * sinY + 0.15 * cosY)
    );
  }

  /**
   * Computes the approximate world-space contact positions of both skate blades
   * for dual-blade ice groove carving and frosty ice-dust emission.
   */
  public getBladeWorldPositions(
    leftOut: THREE.Vector3,
    rightOut: THREE.Vector3,
    timeSec: number,
    headingAngle: number
  ): void {
    const jumpY = this.modelRoot?.position.y ?? 0;
    const fwdX = Math.cos(headingAngle);
    const fwdZ = Math.sin(headingAngle);
    const perpX = -fwdZ;
    const perpZ = fwdX;

    const isSpin = this.prevFlourish === 'freestyle_spin' || this.prevFlourish === 'spin';
    const stanceHalf = isSpin ? 0.16 : 0.24 + Math.abs(this.currentLean) * 0.22;
    const stride = isSpin ? 0 : Math.sin(timeSec * 4.0) * 0.22;

    leftOut.set(
      this.root.position.x - perpX * stanceHalf + fwdX * stride,
      0.04 + jumpY,
      this.root.position.z - perpZ * stanceHalf + fwdZ * stride
    );
    rightOut.set(
      this.root.position.x + perpX * stanceHalf - fwdX * stride,
      0.04 + jumpY,
      this.root.position.z + perpZ * stanceHalf - fwdZ * stride
    );
  }
}
