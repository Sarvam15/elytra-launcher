import { useEffect, useRef, useState, type FC } from 'react';
import * as THREE from 'three';

export interface EndDimensionStageProps {
  className?: string;
  forceFallback?: boolean;
  inspecting?: boolean;
  onReady?: (mode: 'webgl' | 'css-fallback') => void;
}

interface EndCrystalRig {
  group: THREE.Group;
  innerMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  light: THREE.PointLight | null;
  worldX: number;
  worldZ: number;
  baseY: number;
  baseIntensity: number;
  phase: number;
  spinSpeed: number;
}

interface CrystalBeamRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  crystalIndex: number;
}

interface FloatingChunk {
  group: THREE.Group;
  basePos: THREE.Vector3;
  driftAmp: THREE.Vector3;
  driftSpeed: number;
  rotSpeed: THREE.Vector3;
  phase: number;
}

interface EnderDragonRig {
  root: THREE.Group;
  jawGroup: THREE.Group;
  leftInnerWing: THREE.Group;
  leftOuterWing: THREE.Group;
  rightInnerWing: THREE.Group;
  rightOuterWing: THREE.Group;
  neckSegments: THREE.Group[];
  tailSegments: THREE.Group[];
  eyeSprites: THREE.Sprite[];
}

interface DragonTrailRig {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  positions: Float32Array;
  alphas: Float32Array;
  count: number;
}

interface EndSceneRig {
  worldGroup: THREE.Group;
  crystals: EndCrystalRig[];
  beams: CrystalBeamRig[];
  crystalMaterials: THREE.ShaderMaterial[];
  chunks: FloatingChunk[];
  dragon: EnderDragonRig;
  dragonTrail: DragonTrailRig;
  emberMaterial: THREE.ShaderMaterial;
  dispose: () => void;
}

const BASE_FLOOR_Y = -6.2;

const DRAGON_ORBIT = {
  speed: 0.22,
  centerX: 6.0,
  centerY: 10.35,
  centerZ: -7.4,
  radiusX: 2.85,
  radiusZ: 1.95,
  bobAmp: 0.38,
} as const;

const CRYSTAL_VERTEX_SHADER = `
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const CRYSTAL_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uPulse;
uniform float uOpacity;
uniform vec3 uCoreColor;
uniform vec3 uRimColor;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 normal = normalize(vNormalWorld);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(dot(viewDir, normal)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.0);

  float band = 0.5 + 0.5 * sin(vWorldPos.y * 5.2 - uTime * 2.6);
  vec3 color = mix(uCoreColor * 0.72, uRimColor * 1.55, fresnel);
  color += uRimColor * band * 0.32 * uPulse;
  color += vec3(0.98, 0.88, 1.0) * pow(fresnel, 3.2) * 0.85 * uPulse;

  float alpha = clamp(uOpacity + fresnel * (1.0 - uOpacity), 0.0, 1.0);
  gl_FragColor = vec4(color, alpha);
}
`;

const BEAM_VERTEX_SHADER = `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const BEAM_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uPhase;
uniform float uPulseBoost;
uniform vec3 uOuterColor;
uniform vec3 uCoreColor;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  vec3 viewDir = normalize(-vViewPos);
  float coreAlignment = abs(dot(normalize(vNormalView), viewDir));
  float radialSoft = pow(clamp(coreAlignment, 0.0, 1.0), 1.35);

  float endFade = smoothstep(0.0, 0.09, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
  float scrollWave = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 4.8 + uPhase * 3.0);
  float fastRipple = 0.5 + 0.5 * sin(vUv.y * 36.0 - uTime * 8.2 - uPhase);
  float pulse = 0.74 + 0.26 * sin(uTime * 3.1 + uPhase) + uPulseBoost;

  vec3 color = mix(uOuterColor, uCoreColor, pow(radialSoft, 1.4) * (0.55 + 0.45 * scrollWave));
  color += vec3(0.98, 0.86, 1.0) * fastRipple * pow(radialSoft, 2.2) * (0.55 + uPulseBoost * 0.65);

  float alpha = clamp(radialSoft * endFade * (0.34 + 0.42 * scrollWave) * pulse, 0.0, 1.0);
  if (alpha <= 0.01) discard;
  gl_FragColor = vec4(color, alpha);
}
`;

const EMBER_VERTEX_SHADER = `
attribute float aScale;
attribute float aPhase;
attribute float aSpeed;

uniform float uTime;
uniform float uPixelRatio;

varying float vAlpha;

void main() {
  vec3 pos = position;
  float span = 22.0;
  float yOffset = mod((pos.y + 8.0) + uTime * aSpeed + aPhase * 4.0, span) - 8.0;
  pos.y = yOffset;
  pos.x += sin(uTime * 0.55 + aPhase * 6.2831) * 0.42;
  pos.z += cos(uTime * 0.45 + aPhase * 6.2831) * 0.42;

  float normalizedY = clamp((yOffset + 8.0) / span, 0.0, 1.0);
  float fadeIn = smoothstep(0.0, 0.16, normalizedY);
  float fadeOut = 1.0 - smoothstep(0.68, 1.0, normalizedY);
  vAlpha = fadeIn * fadeOut * (0.55 + 0.45 * sin(uTime * 1.8 + aPhase * 12.0));

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = aScale * uPixelRatio * (145.0 / max(1.0, -mvPosition.z));
  gl_Position = projectionMatrix * mvPosition;
}
`;

const EMBER_FRAGMENT_SHADER = `
uniform vec3 uColorLow;
uniform vec3 uColorHigh;

varying float vAlpha;

void main() {
  vec2 centered = abs(gl_PointCoord - vec2(0.5)) * 2.0;
  float boxMask = 1.0 - smoothstep(0.62, 0.96, max(centered.x, centered.y));
  if (boxMask <= 0.01) discard;

  float core = 1.0 - smoothstep(0.0, 0.55, length(centered));
  vec3 color = mix(uColorLow, uColorHigh, core);
  gl_FragColor = vec4(color, boxMask * vAlpha * 0.85);
}
`;

const DRAGON_TRAIL_VERTEX_SHADER = `
attribute float aScale;
attribute float aAlpha;
attribute float aMix;

uniform float uPixelRatio;

varying float vAlpha;
varying float vMix;

void main() {
  vAlpha = aAlpha;
  vMix = aMix;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aScale * uPixelRatio * (165.0 / max(1.0, -mvPosition.z));
  gl_Position = projectionMatrix * mvPosition;
}
`;

const DRAGON_TRAIL_FRAGMENT_SHADER = `
uniform vec3 uColorLow;
uniform vec3 uColorHigh;

varying float vAlpha;
varying float vMix;

void main() {
  vec2 centered = abs(gl_PointCoord - vec2(0.5)) * 2.0;
  float boxMask = 1.0 - smoothstep(0.55, 0.95, max(centered.x, centered.y));
  if (boxMask <= 0.01 || vAlpha <= 0.01) discard;

  float core = 1.0 - smoothstep(0.0, 0.65, length(centered));
  vec3 color = mix(uColorLow, uColorHigh, clamp(vMix * 0.55 + core * 0.65, 0.0, 1.0));
  gl_FragColor = vec4(color, boxMask * vAlpha * 0.9);
}
`;

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createPixelCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createObsidianBrickTextures(
  trackTex: <T extends THREE.Texture>(tex: T) => T,
): { albedoMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const albedoMap = trackTex(
    createPixelCanvasTexture(
      16,
      (ctx) => {
        for (let y = 0; y < 16; y += 1) {
          for (let x = 0; x < 16; x += 1) {
            const h = deterministicHash(x * 19 + y * 37 + 7);
            const row = Math.floor(y / 4);
            const isHorizMortar = y % 4 === 0;
            const jointOffset = row % 2 === 0 ? 0 : 4;
            const isVertMortar = (x + jointOffset) % 8 === 0;
            const isTopBevel = y % 4 === 1 && !isVertMortar;
            const isLeftBevel = (x + jointOffset) % 8 === 1 && !isHorizMortar;

            let color = '#121116';
            if (isHorizMortar || isVertMortar) {
              color = '#09080C';
            } else if (isTopBevel && isLeftBevel) {
              color = '#2A2732';
            } else if (isTopBevel || (isLeftBevel && h > 0.25)) {
              color = h > 0.65 ? '#2A2732' : '#1E1C24';
            } else if (h > 0.91) {
              color = '#352C40';
            } else if (h > 0.7) {
              color = '#1E1C24';
            } else if (h < 0.22) {
              color = '#09080C';
            }

            ctx.fillStyle = color;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      },
      THREE.SRGBColorSpace,
    ),
  );

  const roughnessMap = trackTex(
    createPixelCanvasTexture(
      16,
      (ctx) => {
        for (let y = 0; y < 16; y += 1) {
          for (let x = 0; x < 16; x += 1) {
            const h = deterministicHash(x * 19 + y * 37 + 7);
            const row = Math.floor(y / 4);
            const isHorizMortar = y % 4 === 0;
            const jointOffset = row % 2 === 0 ? 0 : 4;
            const isVertMortar = (x + jointOffset) % 8 === 0;
            const isBevel =
              (y % 4 === 1 && !isVertMortar) ||
              ((x + jointOffset) % 8 === 1 && !isHorizMortar);

            let v = 152;
            if (isHorizMortar || isVertMortar) {
              v = 235;
            } else if (h > 0.91) {
              v = 62;
            } else if (isBevel) {
              v = 92;
            } else if (h < 0.22) {
              v = 180;
            }

            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      },
      THREE.NoColorSpace,
    ),
  );

  return { albedoMap, roughnessMap };
}

function createEyeGlowTexture(
  trackTex: <T extends THREE.Texture>(tex: T) => T,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(240, 171, 252, 1)');
    grad.addColorStop(0.28, 'rgba(232, 121, 249, 0.82)');
    grad.addColorStop(0.62, 'rgba(168, 85, 247, 0.28)');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return trackTex(texture);
}

function createTiledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  tileSize = 1.75,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const uv = geo.attributes.uv;
  const faceDims: ReadonlyArray<readonly [number, number]> = [
    [depth, height], // +X
    [depth, height], // -X
    [width, depth], // +Y
    [width, depth], // -Y
    [width, height], // +Z
    [width, height], // -Z
  ];

  for (let face = 0; face < 6; face += 1) {
    const [uScale, vScale] = faceDims[face];
    const baseVertex = face * 4;
    for (let corner = 0; corner < 4; corner += 1) {
      const idx = baseVertex + corner;
      uv.setXY(
        idx,
        (uv.getX(idx) * uScale) / tileSize,
        (uv.getY(idx) * vScale) / tileSize,
      );
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createEndDragon(
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T,
  trackMat: <T extends THREE.Material>(mat: T) => T,
  trackTex: <T extends THREE.Texture>(tex: T) => T,
): EnderDragonRig {
  const root = new THREE.Group();

  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171225,
      roughness: 0.46,
      metalness: 0.26,
      emissive: 0x2a144e,
      emissiveIntensity: 0.45,
    }),
  );

  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      roughness: 0.38,
      metalness: 0.34,
      emissive: 0x3b176e,
      emissiveIntensity: 0.34,
    }),
  );

  const spineAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      roughness: 0.28,
      metalness: 0.22,
      emissive: 0xa855f7,
      emissiveIntensity: 0.95,
    }),
  );

  const membraneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b0764,
      roughness: 0.56,
      metalness: 0.14,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    }),
  );

  const eyeCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf0abfc,
      fog: false,
    }),
  );

  const eyeIrisMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      fog: false,
    }),
  );

  const eyeGlowTexture = createEyeGlowTexture(trackTex);
  const eyeSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: eyeGlowTexture,
      color: 0xe879f9,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );

  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));

  // Sculpted armored torso + chest keel + violet dorsal spines
  const chest = new THREE.Mesh(unitBox, bodyMat);
  chest.scale.set(0.96, 0.78, 1.42);
  chest.position.set(0, 0.04, 0.42);
  root.add(chest);

  const abdomen = new THREE.Mesh(unitBox, boneMat);
  abdomen.scale.set(0.76, 0.62, 1.15);
  abdomen.position.set(0, -0.02, -0.78);
  root.add(abdomen);

  const sternumKeel = new THREE.Mesh(unitBox, boneMat);
  sternumKeel.scale.set(0.56, 0.24, 1.35);
  sternumKeel.position.set(0, -0.36, 0.35);
  root.add(sternumKeel);

  for (let i = 0; i < 5; i += 1) {
    const dorsalPlate = new THREE.Mesh(unitBox, boneMat);
    dorsalPlate.scale.set(0.22, 0.24, 0.28);
    dorsalPlate.position.set(0, 0.48, -0.96 + i * 0.46);
    root.add(dorsalPlate);

    const dorsalCrystal = new THREE.Mesh(unitBox, spineAccentMat);
    dorsalCrystal.scale.set(0.11, 0.22, 0.16);
    dorsalCrystal.position.set(0, 0.66, -0.96 + i * 0.46);
    root.add(dorsalCrystal);
  }

  // Curved segmented neck with glowing dorsal spine accents
  const neckSegments: THREE.Group[] = [];
  let neckParent = root;
  for (let i = 0; i < 4; i += 1) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, i === 0 ? 0.14 : 0.09, i === 0 ? 1.14 : 0.4);
    const scaleFactor = 1 - i * 0.08;
    const segMesh = new THREE.Mesh(unitBox, bodyMat);
    segMesh.scale.set(0.42 * scaleFactor, 0.38 * scaleFactor, 0.44);
    segGroup.add(segMesh);

    const ridge = new THREE.Mesh(unitBox, spineAccentMat);
    ridge.scale.set(0.11, 0.17, 0.2);
    ridge.position.set(0, 0.24 * scaleFactor, 0);
    segGroup.add(ridge);

    neckParent.add(segGroup);
    neckSegments.push(segGroup);
    neckParent = segGroup;
  }

  // Sculpted horned head + articulated jaw + glowing eyes & eye glow sprites
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.08, 0.52);
  neckParent.add(headGroup);

  const cranium = new THREE.Mesh(unitBox, bodyMat);
  cranium.scale.set(0.76, 0.54, 0.78);
  headGroup.add(cranium);

  const browRidge = new THREE.Mesh(unitBox, boneMat);
  browRidge.scale.set(0.82, 0.14, 0.46);
  browRidge.position.set(0, 0.22, 0.18);
  headGroup.add(browRidge);

  const snout = new THREE.Mesh(unitBox, bodyMat);
  snout.scale.set(0.5, 0.3, 0.62);
  snout.position.set(0, -0.04, 0.62);
  headGroup.add(snout);

  const nasalCrest = new THREE.Mesh(unitBox, boneMat);
  nasalCrest.scale.set(0.24, 0.14, 0.44);
  nasalCrest.position.set(0, 0.14, 0.56);
  headGroup.add(nasalCrest);

  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.2, 0.24);
  headGroup.add(jawGroup);

  const jaw = new THREE.Mesh(unitBox, boneMat);
  jaw.scale.set(0.44, 0.13, 0.58);
  jaw.position.set(0, -0.04, 0.34);
  jawGroup.add(jaw);

  const eyeSprites: THREE.Sprite[] = [];

  for (const side of [-1, 1] as const) {
    // Swept-back twin horns (base + angled horn tip)
    const hornBase = new THREE.Mesh(unitBox, boneMat);
    hornBase.scale.set(0.15, 0.16, 0.42);
    hornBase.position.set(side * 0.24, 0.31, -0.14);
    hornBase.rotation.x = 0.32;
    hornBase.rotation.y = side * -0.14;
    headGroup.add(hornBase);

    const hornTip = new THREE.Mesh(unitBox, boneMat);
    hornTip.scale.set(0.1, 0.11, 0.42);
    hornTip.position.set(side * 0.3, 0.44, -0.46);
    hornTip.rotation.x = 0.22;
    hornTip.rotation.y = side * -0.18;
    headGroup.add(hornTip);

    // Subtle ear/cheek flare
    const earFin = new THREE.Mesh(unitBox, spineAccentMat);
    earFin.scale.set(0.06, 0.14, 0.24);
    earFin.position.set(side * 0.4, 0.12, -0.16);
    earFin.rotation.y = side * -0.22;
    headGroup.add(earFin);

    // Nostril detail
    const nostril = new THREE.Mesh(unitBox, boneMat);
    nostril.scale.set(0.08, 0.08, 0.12);
    nostril.position.set(side * 0.15, 0.12, 0.86);
    headGroup.add(nostril);

    // Glowing #F0ABFC / #E879F9 eyes + soft glow sprite
    const eyeSocket = new THREE.Mesh(unitBox, eyeIrisMat);
    eyeSocket.scale.set(0.12, 0.11, 0.22);
    eyeSocket.position.set(side * 0.33, 0.1, 0.36);
    headGroup.add(eyeSocket);

    const eyeCore = new THREE.Mesh(unitBox, eyeCoreMat);
    eyeCore.scale.set(0.09, 0.075, 0.14);
    eyeCore.position.set(side * 0.355, 0.1, 0.39);
    headGroup.add(eyeCore);

    const sprite = new THREE.Sprite(eyeSpriteMat);
    sprite.position.set(side * 0.4, 0.1, 0.41);
    sprite.scale.set(0.72, 0.56, 1);
    headGroup.add(sprite);
    eyeSprites.push(sprite);
  }

  // Sleek articulated multi-joint wings (#1E1B2E bones + translucent #3B0764 wing membranes)
  const buildWing = (side: -1 | 1): { inner: THREE.Group; outer: THREE.Group } => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.48, 0.24, 0.54);
    root.add(inner);

    const innerSpar = new THREE.Mesh(unitBox, boneMat);
    innerSpar.scale.set(1.88, 0.15, 0.19);
    innerSpar.position.set(side * 0.94, 0, 0);
    inner.add(innerSpar);

    const innerElbow = new THREE.Mesh(unitBox, boneMat);
    innerElbow.scale.set(0.24, 0.18, 0.24);
    innerElbow.position.set(side * 1.86, 0, 0);
    inner.add(innerElbow);

    const innerStrut = new THREE.Mesh(unitBox, boneMat);
    innerStrut.scale.set(0.1, 0.08, 1.48);
    innerStrut.position.set(side * 1.15, -0.01, -0.78);
    innerStrut.rotation.y = side * -0.14;
    inner.add(innerStrut);

    const innerWebMain = new THREE.Mesh(unitBox, membraneMat);
    innerWebMain.scale.set(1.84, 0.035, 1.46);
    innerWebMain.position.set(side * 0.92, -0.02, -0.78);
    inner.add(innerWebMain);

    const innerWebTail = new THREE.Mesh(unitBox, membraneMat);
    innerWebTail.scale.set(1.22, 0.03, 0.48);
    innerWebTail.position.set(side * 1.1, -0.02, -1.62);
    inner.add(innerWebTail);

    const outer = new THREE.Group();
    outer.position.set(side * 1.88, 0, 0);
    inner.add(outer);

    const outerSpar = new THREE.Mesh(unitBox, boneMat);
    outerSpar.scale.set(2.38, 0.11, 0.15);
    outerSpar.position.set(side * 1.18, 0, -0.06);
    outerSpar.rotation.y = side * 0.05;
    outer.add(outerSpar);

    const outerFingerA = new THREE.Mesh(unitBox, boneMat);
    outerFingerA.scale.set(0.08, 0.07, 1.32);
    outerFingerA.position.set(side * 0.72, -0.01, -0.72);
    outerFingerA.rotation.y = side * -0.16;
    outer.add(outerFingerA);

    const outerFingerB = new THREE.Mesh(unitBox, boneMat);
    outerFingerB.scale.set(0.07, 0.06, 1.08);
    outerFingerB.position.set(side * 1.58, -0.01, -0.62);
    outerFingerB.rotation.y = side * -0.24;
    outer.add(outerFingerB);

    const outerWebPrimary = new THREE.Mesh(unitBox, membraneMat);
    outerWebPrimary.scale.set(1.82, 0.03, 1.18);
    outerWebPrimary.position.set(side * 0.94, -0.02, -0.68);
    outer.add(outerWebPrimary);

    const outerWebTip = new THREE.Mesh(unitBox, membraneMat);
    outerWebTip.scale.set(0.92, 0.028, 0.74);
    outerWebTip.position.set(side * 2.16, -0.02, -0.46);
    outer.add(outerWebTip);

    return { inner, outer };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // Sinuous 7-segment tail with violet dorsal ridges + forked tip fin
  const tailSegments: THREE.Group[] = [];
  let tailParent = root;
  for (let i = 0; i < 7; i += 1) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, i === 0 ? -0.04 : 0, i === 0 ? -1.42 : -0.52);
    const size = Math.max(0.15, 0.42 - i * 0.04);
    const segMesh = new THREE.Mesh(unitBox, bodyMat);
    segMesh.scale.set(size, size * 0.88, 0.54);
    segGroup.add(segMesh);

    const ridge = new THREE.Mesh(unitBox, i % 2 === 0 ? spineAccentMat : boneMat);
    ridge.scale.set(size * 0.28, size * 0.5, 0.22);
    ridge.position.set(0, size * 0.62, 0);
    segGroup.add(ridge);

    if (i === 6) {
      const tipFin = new THREE.Mesh(unitBox, membraneMat);
      tipFin.scale.set(0.46, 0.04, 0.52);
      tipFin.position.set(0, 0, -0.34);
      segGroup.add(tipFin);
    }

    tailParent.add(segGroup);
    tailSegments.push(segGroup);
    tailParent = segGroup;
  }

  return {
    root,
    jawGroup,
    leftInnerWing: leftWing.inner,
    leftOuterWing: leftWing.outer,
    rightInnerWing: rightWing.inner,
    rightOuterWing: rightWing.outer,
    neckSegments,
    tailSegments,
    eyeSprites,
  };
}

function sampleDragonOrbitPosition(time: number, out: THREE.Vector3): THREE.Vector3 {
  const angle = time * DRAGON_ORBIT.speed;
  const x = DRAGON_ORBIT.centerX + Math.cos(angle) * DRAGON_ORBIT.radiusX;
  const z = DRAGON_ORBIT.centerZ + Math.sin(angle) * DRAGON_ORBIT.radiusZ;
  const y = DRAGON_ORBIT.centerY + Math.sin(angle * 2.0) * DRAGON_ORBIT.bobAmp;
  return out.set(x, y, z);
}

function createDragonTrail(
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T,
  trackMat: <T extends THREE.Material>(mat: T) => T,
): DragonTrailRig {
  const count = 96;
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const alphas = new Float32Array(count);
  const mixes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    scales[i] = 0.65 + deterministicHash(i * 17 + 3) * 0.85;
    mixes[i] = deterministicHash(i * 29 + 11);
  }

  const geometry = trackGeo(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));

  const material = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DRAGON_TRAIL_VERTEX_SHADER,
      fragmentShader: DRAGON_TRAIL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorLow: { value: new THREE.Color(0x9333ea) },
        uColorHigh: { value: new THREE.Color(0xf0abfc) },
      },
    }),
  );

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return {
    points,
    geometry,
    material,
    positions,
    alphas,
    count,
  };
}

function buildEndScene(): EndSceneRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    textures.push(tex);
    return tex;
  };

  const worldGroup = new THREE.Group();

  const { albedoMap: obsidianBrickMap, roughnessMap: obsidianRoughnessMap } =
    createObsidianBrickTextures(trackTex);

  const obsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: obsidianBrickMap,
      roughnessMap: obsidianRoughnessMap,
      roughness: 0.78,
      metalness: 0.14,
      emissive: 0x000000,
      emissiveIntensity: 0,
    }),
  );

  const obsidianTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: obsidianBrickMap,
      roughnessMap: obsidianRoughnessMap,
      roughness: 0.54,
      metalness: 0.24,
      emissive: 0x000000,
      emissiveIntensity: 0,
    }),
  );

  const crystalRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261b42,
      roughness: 0.38,
      metalness: 0.55,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.38,
    }),
  );

  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const crystalOctaGeo = trackGeo(new THREE.OctahedronGeometry(0.64, 0));
  const crystalOuterGeo = trackGeo(new THREE.OctahedronGeometry(0.88, 0));
  const crystalRingGeo = trackGeo(new THREE.TorusGeometry(0.98, 0.055, 4, 8));
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.2, 1, 12, 1, true));

  const crystals: EndCrystalRig[] = [];
  const crystalMaterials: THREE.ShaderMaterial[] = [];

  // Compact heroic spire cluster on the right half (x > 0), topped by two tallest caged hero spires
  const pillarSpecs: ReadonlyArray<{
    x: number;
    z: number;
    height: number;
    width: number;
    hasCage: boolean;
    hasLight: boolean;
    phase: number;
  }> = [
    { x: 2.2, z: -3.2, height: 8.8, width: 1.85, hasCage: false, hasLight: true, phase: 0.2 },
    { x: 5.2, z: -5.4, height: 11.4, width: 2.25, hasCage: true, hasLight: true, phase: 1.5 },
    { x: 8.2, z: -2.8, height: 9.2, width: 1.95, hasCage: false, hasLight: true, phase: 2.8 },
    { x: 0.9, z: -7.6, height: 7.6, width: 1.55, hasCage: false, hasLight: false, phase: 3.9 },
    { x: 9.8, z: -7.2, height: 10.6, width: 2.08, hasCage: true, hasLight: true, phase: 5.1 },
  ];

  for (const spec of pillarSpecs) {
    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(spec.x, BASE_FLOOR_Y, spec.z);

    const shaftGeo = trackGeo(createTiledBoxGeometry(spec.width, spec.height, spec.width, 1.7));
    const shaft = new THREE.Mesh(shaftGeo, obsidianMat);
    shaft.position.y = spec.height * 0.5;
    pillarGroup.add(shaft);

    const coreRibGeo = trackGeo(
      createTiledBoxGeometry(spec.width * 1.07, spec.height * 0.88, spec.width * 0.62, 1.7),
    );
    const coreRib = new THREE.Mesh(coreRibGeo, obsidianTrimMat);
    coreRib.position.y = spec.height * 0.48;
    pillarGroup.add(coreRib);

    const crossRibGeo = trackGeo(
      createTiledBoxGeometry(spec.width * 0.62, spec.height * 0.88, spec.width * 1.07, 1.7),
    );
    const crossRib = new THREE.Mesh(crossRibGeo, obsidianTrimMat);
    crossRib.position.y = spec.height * 0.48;
    pillarGroup.add(crossRib);

    const crownGeo = trackGeo(
      createTiledBoxGeometry(spec.width * 1.2, 0.56, spec.width * 1.2, 1.7),
    );
    const crown = new THREE.Mesh(crownGeo, obsidianTrimMat);
    crown.position.y = spec.height + 0.18;
    pillarGroup.add(crown);

    const plinthGeo = trackGeo(
      createTiledBoxGeometry(spec.width * 0.74, 0.38, spec.width * 0.74, 1.7),
    );
    const plinth = new THREE.Mesh(plinthGeo, obsidianMat);
    plinth.position.y = spec.height + 0.6;
    pillarGroup.add(plinth);

    if (spec.hasCage) {
      const barSpan = spec.width * 0.9;
      const barH = 2.4;
      const barY = spec.height + 1.55;
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const post = new THREE.Mesh(unitBox, obsidianTrimMat);
          post.scale.set(0.11, barH, 0.11);
          post.position.set(sx * barSpan, barY, sz * barSpan);
          pillarGroup.add(post);
        }
      }
      const capFrame = new THREE.Mesh(unitBox, obsidianTrimMat);
      capFrame.scale.set(barSpan * 2.1, 0.1, barSpan * 2.1);
      capFrame.position.set(0, barY + barH * 0.5, 0);
      pillarGroup.add(capFrame);
    }

    const innerMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_VERTEX_SHADER,
        fragmentShader: CRYSTAL_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPulse: { value: 1 },
          uOpacity: { value: 0.92 },
          uCoreColor: { value: new THREE.Color(0xc026d3) },
          uRimColor: { value: new THREE.Color(0xf0abfc) },
        },
      }),
    );

    const outerMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_VERTEX_SHADER,
        fragmentShader: CRYSTAL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPulse: { value: 1 },
          uOpacity: { value: 0.24 },
          uCoreColor: { value: new THREE.Color(0x9333ea) },
          uRimColor: { value: new THREE.Color(0xe879f9) },
        },
      }),
    );

    crystalMaterials.push(innerMat, outerMat);

    const crystalGroup = new THREE.Group();
    const baseY = spec.height + 1.85;
    crystalGroup.position.set(0, baseY, 0);

    const innerMesh = new THREE.Mesh(crystalOctaGeo, innerMat);
    const outerMesh = new THREE.Mesh(crystalOuterGeo, outerMat);
    const ringMesh = new THREE.Mesh(crystalRingGeo, crystalRingMat);
    ringMesh.rotation.x = Math.PI * 0.35;

    crystalGroup.add(innerMesh);
    crystalGroup.add(outerMesh);
    crystalGroup.add(ringMesh);

    let light: THREE.PointLight | null = null;
    if (spec.hasLight) {
      light = new THREE.PointLight(spec.hasCage ? 0xe879f9 : 0xc084fc, 5.0, 9.5, 1.75);
      light.position.set(0, 0.2, 0.35);
      crystalGroup.add(light);
    }

    pillarGroup.add(crystalGroup);
    worldGroup.add(pillarGroup);

    crystals.push({
      group: crystalGroup,
      innerMesh,
      outerMesh,
      ringMesh,
      light,
      worldX: spec.x,
      worldZ: spec.z,
      baseY,
      baseIntensity: 5.0,
      phase: spec.phase,
      spinSpeed: 0.65 + (spec.phase % 1) * 0.45,
    });
  }

  // Healing beams connecting the top two crystal towers (indices 1 and 4) up toward the circling Ender Dragon
  const topTowerIndices = crystals
    .map((crystal, idx) => ({ idx, height: crystal.baseY }))
    .sort((a, b) => b.height - a.height)
    .slice(0, 2)
    .map((entry) => entry.idx);

  const beams: CrystalBeamRig[] = topTowerIndices.map((crystalIndex, beamIdx) => {
    const material = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERTEX_SHADER,
        fragmentShader: BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: beamIdx * 1.9 },
          uPulseBoost: { value: 0 },
          uOuterColor: { value: new THREE.Color(0xa855f7) },
          uCoreColor: { value: new THREE.Color(0xf0abfc) },
        },
      }),
    );

    const mesh = new THREE.Mesh(beamGeo, material);
    mesh.frustumCulled = false;
    worldGroup.add(mesh);

    return {
      mesh,
      material,
      crystalIndex,
    };
  });

  // Pale square blocky End moon in the upper-right sky
  const moonGroup = new THREE.Group();
  moonGroup.position.set(14.8, 12.6, -19.5);

  const moonCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf3e8ff,
      fog: false,
    }),
  );
  const moonCraterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc4b5fd,
      fog: false,
    }),
  );
  const moonHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );

  const moonFace = new THREE.Mesh(unitBox, moonCoreMat);
  moonFace.scale.set(3.2, 3.2, 0.2);
  moonGroup.add(moonFace);

  const moonHalo = new THREE.Mesh(unitBox, moonHaloMat);
  moonHalo.scale.set(4.5, 4.5, 0.1);
  moonHalo.position.z = -0.15;
  moonGroup.add(moonHalo);

  const craterOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.68, 0.62, 0.64, 0.64],
    [0.72, -0.52, 0.8, 0.58],
    [-0.44, -0.78, 0.52, 0.46],
    [0.5, 0.7, 0.4, 0.4],
  ];
  for (const [cx, cy, cw, ch] of craterOffsets) {
    const crater = new THREE.Mesh(unitBox, moonCraterMat);
    crater.scale.set(cw, ch, 0.05);
    crater.position.set(cx, cy, 0.12);
    moonGroup.add(crater);
  }
  worldGroup.add(moonGroup);

  // Drifting floating obsidian chunks clustered cleanly in the right half
  const chunks: FloatingChunk[] = [];
  const chunkSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [1.4, 3.4, -4.4, 0.68, 0.4],
    [4.2, 6.2, -7.0, 0.56, 1.1],
    [7.6, 2.8, -2.0, 0.62, 1.9],
    [10.2, 5.4, -5.6, 0.8, 2.5],
    [3.4, 0.8, 0.4, 0.5, 3.2],
    [6.6, 7.6, -9.8, 0.86, 3.8],
    [11.4, 2.4, -6.2, 0.74, 4.4],
    [0.8, 5.8, -9.4, 0.5, 5.0],
    [5.4, -1.4, -2.2, 0.64, 0.8],
    [9.4, 0.2, -7.2, 0.82, 2.2],
    [2.2, 7.4, -11.4, 0.58, 4.7],
    [11.6, 6.8, -8.8, 0.66, 1.6],
    [6.0, 4.0, 1.0, 0.42, 5.6],
    [8.4, -2.2, -4.4, 0.72, 3.5],
  ];

  const chunkGeo = trackGeo(createTiledBoxGeometry(1, 0.82, 0.94, 1.2));

  for (const [cx, cy, cz, scale, phase] of chunkSpecs) {
    const chunkGroup = new THREE.Group();
    chunkGroup.position.set(cx, cy, cz);

    const mainBlock = new THREE.Mesh(chunkGeo, obsidianMat);
    mainBlock.scale.set(scale * 1.12, scale, scale);
    chunkGroup.add(mainBlock);

    const subBlock = new THREE.Mesh(chunkGeo, obsidianTrimMat);
    subBlock.scale.set(scale * 0.6, scale * 0.64, scale * 0.68);
    subBlock.position.set(scale * 0.36, -scale * 0.36, scale * 0.14);
    chunkGroup.add(subBlock);

    worldGroup.add(chunkGroup);
    chunks.push({
      group: chunkGroup,
      basePos: new THREE.Vector3(cx, cy, cz),
      driftAmp: new THREE.Vector3(0.18, 0.3, 0.16),
      driftSpeed: 0.45 + (phase % 0.6) * 0.35,
      rotSpeed: new THREE.Vector3(
        ((phase % 0.5) - 0.25) * 0.24,
        0.12 + (phase % 0.4) * 0.2,
        ((phase % 0.3) - 0.15) * 0.2,
      ),
      phase,
    });
  }

  // Enlarged heroic Ender Dragon silhouette + amethyst breath/energy trail
  const dragon = createEndDragon(trackGeo, trackMat, trackTex);
  dragon.root.scale.setScalar(1.18);
  worldGroup.add(dragon.root);

  const dragonTrail = createDragonTrail(trackGeo, trackMat);
  worldGroup.add(dragonTrail.points);

  // Slow rising amethyst void embers
  const emberCount = 210;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberScales = new Float32Array(emberCount);
  const emberPhases = new Float32Array(emberCount);
  const emberSpeeds = new Float32Array(emberCount);

  for (let i = 0; i < emberCount; i += 1) {
    const randA = deterministicHash(i * 12.9898 + 1);
    const randB = deterministicHash(i * 78.233 + 2);
    const randC = deterministicHash(i * 39.425 + 3);

    // Concentrated over the right End citadel with soft edge bleed
    emberPositions[i * 3] = -0.4 + randA * 13.8;
    emberPositions[i * 3 + 1] = -8.0 + randB * 22.0;
    emberPositions[i * 3 + 2] = -13.0 + randC * 15.0;

    emberScales[i] = 0.72 + (i % 5) * 0.24;
    emberPhases[i] = randB;
    emberSpeeds[i] = 0.45 + randC * 0.65;
  }

  const emberGeo = trackGeo(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  emberGeo.setAttribute('aScale', new THREE.BufferAttribute(emberScales, 1));
  emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(emberPhases, 1));
  emberGeo.setAttribute('aSpeed', new THREE.BufferAttribute(emberSpeeds, 1));

  const emberMaterial = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: EMBER_VERTEX_SHADER,
      fragmentShader: EMBER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorLow: { value: new THREE.Color(0xa855f7) },
        uColorHigh: { value: new THREE.Color(0xf0abfc) },
      },
    }),
  );

  const emberPoints = new THREE.Points(emberGeo, emberMaterial);
  worldGroup.add(emberPoints);

  return {
    worldGroup,
    crystals,
    beams,
    crystalMaterials,
    chunks,
    dragon,
    dragonTrail,
    emberMaterial,
    dispose: () => {
      for (const geo of geometries) {
        geo.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}

const tempBeamStart = new THREE.Vector3();
const tempBeamDir = new THREE.Vector3();
const tempTrailPos = new THREE.Vector3();
const UP_AXIS = new THREE.Vector3(0, 1, 0);

function updateDragonPose(dragon: EnderDragonRig, time: number): void {
  const orbitAngle = time * DRAGON_ORBIT.speed;
  sampleDragonOrbitPosition(time, dragon.root.position);

  const dx = -Math.sin(orbitAngle) * DRAGON_ORBIT.radiusX;
  const dz = Math.cos(orbitAngle) * DRAGON_ORBIT.radiusZ;
  const dy = Math.cos(orbitAngle * 2.0) * DRAGON_ORBIT.bobAmp * 2.0;

  const yaw = Math.atan2(dx, dz);
  const horizSpeed = Math.hypot(dx, dz);
  const pitch = -Math.atan2(dy, horizSpeed) * 0.45;
  const bank = 0.24 + Math.sin(orbitAngle) * 0.14;

  dragon.root.rotation.order = 'YXZ';
  dragon.root.rotation.set(pitch, yaw, bank);

  const flapCycle = time * 2.45;
  const innerFlap = Math.sin(flapCycle) * 0.54 + 0.08;
  const outerFlap = Math.sin(flapCycle - 0.58) * 0.64;

  dragon.leftInnerWing.rotation.z = -innerFlap;
  dragon.leftOuterWing.rotation.z = -outerFlap;
  dragon.rightInnerWing.rotation.z = innerFlap;
  dragon.rightOuterWing.rotation.z = outerFlap;

  dragon.jawGroup.rotation.x = 0.14 + (0.5 + 0.5 * Math.sin(time * 1.9)) * 0.12;

  for (let i = 0; i < dragon.neckSegments.length; i += 1) {
    const seg = dragon.neckSegments[i];
    seg.rotation.y = Math.sin(time * 1.45 - i * 0.42) * 0.065;
    seg.rotation.x = -0.05 + Math.cos(time * 1.65 - i * 0.38) * 0.045;
  }

  for (let i = 0; i < dragon.tailSegments.length; i += 1) {
    const seg = dragon.tailSegments[i];
    seg.rotation.y = Math.sin(time * 2.15 - i * 0.52) * 0.12;
    seg.rotation.x = Math.cos(time * 1.95 - i * 0.48) * 0.055;
  }

  const eyePulse = 0.78 + 0.22 * Math.sin(time * 3.4);
  for (const sprite of dragon.eyeSprites) {
    sprite.scale.set(0.72 * eyePulse, 0.56 * eyePulse, 1);
  }
}

function updateDragonTrail(trail: DragonTrailRig, time: number): void {
  const maxAge = 2.6;
  for (let i = 0; i < trail.count; i += 1) {
    const phase = deterministicHash(i * 43.17 + 5);
    const speed = 0.42 + deterministicHash(i * 19.73 + 9) * 0.34;
    const life = (time * speed + phase) % 1;
    const age = life * maxAge;

    sampleDragonOrbitPosition(time - age, tempTrailPos);

    const spreadRadius = 0.22 + life * 1.15;
    const swirlAngle = time * 1.4 + i * 2.39996;
    const verticalDrift = Math.sin(life * Math.PI) * 0.35 - life * 0.55;

    trail.positions[i * 3] = tempTrailPos.x + Math.cos(swirlAngle) * spreadRadius * 0.75;
    trail.positions[i * 3 + 1] = tempTrailPos.y + verticalDrift + Math.sin(swirlAngle * 1.3) * 0.32;
    trail.positions[i * 3 + 2] = tempTrailPos.z + Math.sin(swirlAngle) * spreadRadius * 0.75;

    const fadeIn = Math.min(1, life / 0.12);
    const fadeOut = Math.max(0, 1 - life);
    trail.alphas[i] = fadeIn * fadeOut * fadeOut * 0.85;
  }

  (trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  (trail.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
}

function updateCrystalBeams(
  beams: CrystalBeamRig[],
  crystals: EndCrystalRig[],
  dragonPos: THREE.Vector3,
  time: number,
  pulseBoost: number,
): void {
  for (const beam of beams) {
    const crystal = crystals[beam.crystalIndex];
    if (!crystal) continue;

    tempBeamStart.set(
      crystal.worldX,
      BASE_FLOOR_Y + crystal.group.position.y,
      crystal.worldZ,
    );
    tempBeamDir.subVectors(dragonPos, tempBeamStart);
    const distance = Math.max(0.1, tempBeamDir.length());
    tempBeamDir.normalize();

    beam.mesh.position.copy(tempBeamStart).addScaledVector(tempBeamDir, distance * 0.5);
    beam.mesh.quaternion.setFromUnitVectors(UP_AXIS, tempBeamDir);
    beam.mesh.scale.set(1, distance, 1);
    beam.material.uniforms.uTime.value = time;
    beam.material.uniforms.uPulseBoost.value = pulseBoost;
  }
}

const EndVoidCssFallback: FC = () => (
  <div
    aria-hidden="true"
    className="relative h-full w-full overflow-hidden bg-[#08060D]"
    style={{
      backgroundImage:
        'radial-gradient(ellipse 68% 72% at 76% 42%, rgba(26, 15, 46, 0.92) 0%, rgba(11, 8, 18, 0.85) 52%, #08060D 100%)',
    }}
  >
    <div
      className="absolute right-[10%] top-[12%] h-14 w-14 border border-[#DDD6FE]/40 bg-[#F3E8FF]/90"
      style={{
        boxShadow: '0 0 42px 8px rgba(168, 85, 247, 0.32)',
      }}
    />
    <div
      className="absolute bottom-0 right-[8%] h-[62%] w-[10%] border-t border-[#C084FC]/30 bg-gradient-to-b from-[#110F17] to-[#08070B]"
    >
      <div
        className="mx-auto -mt-8 h-6 w-6 rotate-45 bg-[#C084FC]"
        style={{ boxShadow: '0 0 28px 8px rgba(192, 132, 252, 0.55)' }}
      />
    </div>
    <div
      className="absolute bottom-0 right-[24%] h-[74%] w-[12%] border-t border-[#C084FC]/35 bg-gradient-to-b from-[#110F17] to-[#08070B]"
    >
      <div
        className="mx-auto -mt-9 h-7 w-7 rotate-45 bg-[#F0ABFC]"
        style={{ boxShadow: '0 0 36px 10px rgba(232, 121, 249, 0.65)' }}
      />
    </div>
    <div
      className="absolute bottom-0 right-[42%] h-[54%] w-[9%] border-t border-[#A855F7]/25 bg-gradient-to-b from-[#110F17] to-[#08070B]"
    >
      <div
        className="mx-auto -mt-7 h-5 w-5 rotate-45 bg-[#A855F7]"
        style={{ boxShadow: '0 0 24px 6px rgba(168, 85, 247, 0.5)' }}
      />
    </div>
    <div
      className="pointer-events-none absolute inset-y-0 left-0 w-[44%]"
      style={{
        background: 'linear-gradient(90deg, #08060D 0%, rgba(8, 6, 13, 0.86) 68%, transparent 100%)',
      }}
    />
  </div>
);

export const EndDimensionStage: FC<EndDimensionStageProps> = ({
  className = '',
  forceFallback = false,
  inspecting = false,
  onReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inspectingRef = useRef<boolean>(inspecting);
  const [useFallback, setUseFallback] = useState<boolean>(forceFallback);
  const [shouldInitWebGL, setShouldInitWebGL] = useState<boolean>(false);

  useEffect(() => {
    inspectingRef.current = inspecting;
  }, [inspecting]);

  useEffect(() => {
    setUseFallback(forceFallback);
  }, [forceFallback]);

  // Defer off-fold EndDimension WebGL compilation until post-intro idle or near viewport
  useEffect(() => {
    if (shouldInitWebGL || useFallback) return undefined;
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') {
      setShouldInitWebGL(true);
      return undefined;
    }

    let armed = false;
    const arm = () => {
      if (armed) return;
      armed = true;
      setShouldInitWebGL(true);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          arm();
          observer.disconnect();
        }
      },
      { rootMargin: '1400px 0px' },
    );
    observer.observe(container);

    const idleTimer = window.setTimeout(arm, 2400);
    return () => {
      observer.disconnect();
      window.clearTimeout(idleTimer);
    };
  }, [shouldInitWebGL, useFallback]);

  useEffect(() => {
    if (useFallback) {
      onReady?.('css-fallback');
      return;
    }
    if (!shouldInitWebGL) {
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        probeCanvas.getContext('webgl2', { alpha: true, antialias: true }) ??
        probeCanvas.getContext('webgl', { alpha: true, antialias: true });
      if (!gl) {
        setUseFallback(true);
        return;
      }

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseFallback(true);
      return;
    }

    const activeRenderer = renderer;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    activeRenderer.setPixelRatio(pixelRatio);
    activeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    activeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    activeRenderer.toneMappingExposure = 1.28;
    activeRenderer.domElement.style.width = '100%';
    activeRenderer.domElement.style.height = '100%';
    activeRenderer.domElement.style.display = 'block';
    activeRenderer.domElement.setAttribute('aria-hidden', 'true');

    container.appendChild(activeRenderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b080f, 0.012);

    const baseFov = 42;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(baseFov, width / height, 0.1, 100);

    const lookTarget = new THREE.Vector3(-0.6, 3.8, -5.0);
    const baseCameraPos = new THREE.Vector3(-0.3, 4.2, 18.2);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5));

    const syncResponsiveFraming = (viewW: number, viewH: number) => {
      const aspect = Math.max(0.45, viewW / Math.max(1, viewH));
      if (viewW < 768) {
        const mobileZ = THREE.MathUtils.clamp(9.2 / (tanHalfFov * aspect) - 5.5, 22.0, 36.0);
        baseCameraPos.set(5.4, 4.1, mobileZ);
        lookTarget.set(5.6, 3.8, -5.0);
        return;
      }

      // Fit the entire right-side citadel + dragon orbit cleanly in the right 52% without clipping
      const minZForHeight = 17.6;
      const minZForWidth = 13.8 / (tanHalfFov * aspect) - 6.0;
      const camZ = THREE.MathUtils.clamp(Math.max(minZForHeight, minZForWidth), 17.6, 25.5);
      const halfWAtCitadel = (camZ + 6.0) * tanHalfFov * aspect;
      const camX = 6.2 - 0.46 * halfWAtCitadel;

      baseCameraPos.set(camX, 4.2, camZ);
      lookTarget.set(camX - 0.25, 3.8, -5.0);
    };

    syncResponsiveFraming(width, height);
    camera.position.copy(baseCameraPos);
    camera.lookAt(lookTarget);
    activeRenderer.setSize(width, height, false);

    // Neutral zinc-charcoal hemisphere + pale moonlight key so obsidian bricks catch sculptural stone shading from base to crown
    const hemiLight = new THREE.HemisphereLight(0x71717a, 0x18181b, 1.05);
    scene.add(hemiLight);

    const moonKeyLight = new THREE.DirectionalLight(0xf4f4f5, 2.9);
    moonKeyLight.position.set(12, 16, 12);
    scene.add(moonKeyLight);

    const abyssRimLight = new THREE.DirectionalLight(0xa855f7, 0.85);
    abyssRimLight.position.set(-8, 11, 10);
    scene.add(abyssRimLight);

    const rig = buildEndScene();
    scene.add(rig.worldGroup);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let isInView = false;
    let disposed = false;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const computeScrollProgress = (): number => {
      const rect = container.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const totalTravel = Math.max(1, vh + rect.height);
      return THREE.MathUtils.clamp((vh - rect.top) / totalTravel, 0, 1);
    };

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let scrollTarget = reducedMotion ? 0 : computeScrollProgress();
    let scrollSmooth = scrollTarget;
    let inspectSmooth = !reducedMotion && inspectingRef.current ? 1 : 0;

    const applySceneState = (
      time: number,
      px: number,
      py: number,
      scroll = 0,
      inspect = 0,
    ) => {
      const activeScroll = reducedMotion ? 0 : scroll;
      const activeInspect = reducedMotion ? 0 : inspect;
      const pulseBoost = activeInspect * 0.38;

      for (const crystal of rig.crystals) {
        const pulse = 0.78 + 0.22 * Math.sin(time * 2.2 + crystal.phase) + pulseBoost;
        crystal.group.position.y = crystal.baseY + Math.sin(time * 1.45 + crystal.phase) * 0.24;
        crystal.innerMesh.rotation.y = time * crystal.spinSpeed + crystal.phase;
        crystal.innerMesh.rotation.x = Math.sin(time * 0.7 + crystal.phase) * 0.25;
        crystal.outerMesh.rotation.y = -time * crystal.spinSpeed * 0.7 + crystal.phase;
        crystal.outerMesh.rotation.z = Math.cos(time * 0.55 + crystal.phase) * 0.2;
        crystal.ringMesh.rotation.z = time * 0.45 + crystal.phase;
        crystal.ringMesh.rotation.y = time * 0.35;

        if (crystal.light) {
          crystal.light.intensity = crystal.baseIntensity * pulse;
        }
      }

      for (const mat of rig.crystalMaterials) {
        mat.uniforms.uTime.value = time;
        mat.uniforms.uPulse.value = 0.8 + 0.2 * Math.sin(time * 2.3) + pulseBoost;
      }

      for (const chunk of rig.chunks) {
        const t = time * chunk.driftSpeed + chunk.phase;
        chunk.group.position.set(
          chunk.basePos.x + Math.sin(t) * chunk.driftAmp.x,
          chunk.basePos.y + Math.cos(t * 1.15) * chunk.driftAmp.y,
          chunk.basePos.z + Math.sin(t * 0.8) * chunk.driftAmp.z,
        );
        chunk.group.rotation.set(
          time * chunk.rotSpeed.x,
          time * chunk.rotSpeed.y,
          time * chunk.rotSpeed.z,
        );
      }

      updateDragonPose(rig.dragon, time);
      updateDragonTrail(rig.dragonTrail, time);
      updateCrystalBeams(rig.beams, rig.crystals, rig.dragon.root.position, time, pulseBoost);
      rig.emberMaterial.uniforms.uTime.value = time;

      const targetFov = baseFov - activeInspect * 9;
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      const pointerScale = 1 - activeInspect * 0.45;
      camera.position.set(
        baseCameraPos.x - activeScroll * 0.9 + px * 0.75 * pointerScale,
        baseCameraPos.y + activeScroll * 0.22 - py * 0.48 * pointerScale,
        baseCameraPos.z - activeScroll * 1.45 - activeInspect * 2.2,
      );
      camera.lookAt(
        lookTarget.x + activeScroll * 0.18 + activeInspect * 0.35 + px * 0.22 * pointerScale,
        lookTarget.y + activeScroll * 0.25 + activeInspect * 0.85 - py * 0.14 * pointerScale,
        lookTarget.z,
      );
      rig.worldGroup.rotation.y =
        px * 0.025 * pointerScale + (activeScroll - 0.5) * 0.04;
      rig.worldGroup.rotation.x = py * 0.015 * pointerScale;

      activeRenderer.render(scene, camera);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (disposed || !isInView || document.hidden || reducedMotion) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const lerpAlpha = 1 - Math.exp(-5.5 * dt);
      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * lerpAlpha;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * lerpAlpha;

      const scrollAlpha = 1 - Math.exp(-6.5 * dt);
      scrollSmooth += (scrollTarget - scrollSmooth) * scrollAlpha;

      const inspectTarget = inspectingRef.current ? 1 : 0;
      const inspectAlpha = 1 - Math.exp(-(inspectTarget > inspectSmooth ? 6.4 : 4.4) * dt);
      inspectSmooth += (inspectTarget - inspectSmooth) * inspectAlpha;

      applySceneState(elapsed, pointerSmooth.x, pointerSmooth.y, scrollSmooth, inspectSmooth);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrSyncLoop = () => {
      stopLoop();
      if (disposed) return;

      if (reducedMotion) {
        scrollSmooth = 0;
        inspectSmooth = 0;
        applySceneState(1.2, 0, 0, 0, 0);
        return;
      }

      if (isInView && !document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion || !isInView) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const nx = (event.clientX / vw) * 2 - 1;
      const ny = (event.clientY / vh) * 2 - 1;
      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };

    const handleScroll = () => {
      if (reducedMotion || disposed || !isInView) return;
      scrollTarget = computeScrollProgress();
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        scrollTarget = 0;
        scrollSmooth = 0;
        inspectSmooth = 0;
      } else {
        scrollTarget = computeScrollProgress();
        scrollSmooth = scrollTarget;
      }
      startOrSyncLoop();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrSyncLoop();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      stopLoop();
      if (!disposed) {
        setUseFallback(true);
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(1, Math.floor(entry.contentRect.width));
      const nextH = Math.max(1, Math.floor(entry.contentRect.height));
      const nextRatio = Math.min(window.devicePixelRatio || 1, 2);

      syncResponsiveFraming(nextW, nextH);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      activeRenderer.setPixelRatio(nextRatio);
      activeRenderer.setSize(nextW, nextH, false);
      rig.emberMaterial.uniforms.uPixelRatio.value = nextRatio;
      rig.dragonTrail.material.uniforms.uPixelRatio.value = nextRatio;

      if (!reducedMotion) {
        scrollTarget = computeScrollProgress();
      } else {
        applySceneState(1.2, 0, 0, 0, 0);
      }
    });

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        if (isInView) {
          if (!reducedMotion) {
            scrollTarget = computeScrollProgress();
          }
          startOrSyncLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.02 },
    );

    resizeObserver.observe(container);
    intersectionObserver.observe(container);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    activeRenderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    startOrSyncLoop();
    onReady?.('webgl');

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      activeRenderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      rig.dispose();
      activeRenderer.dispose();
      if (activeRenderer.domElement.parentNode === container) {
        container.removeChild(activeRenderer.domElement);
      }
    };
  }, [onReady, shouldInitWebGL, useFallback]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="end-dimension-stage"
      className={`pointer-events-none relative h-full w-full overflow-hidden select-none bg-[#08060D] ${className}`.trim()}
      style={
        useFallback
          ? undefined
          : {
              backgroundImage:
                'radial-gradient(ellipse 68% 76% at 76% 42%, rgba(59, 28, 104, 0.72) 0%, rgba(20, 14, 34, 0.84) 56%, #08060D 100%)',
            }
      }
    >
      {useFallback ? (
        <EndVoidCssFallback />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[44%]"
          style={{
            background:
              'linear-gradient(90deg, #08060D 0%, rgba(8, 6, 13, 0.9) 58%, rgba(8, 6, 13, 0.42) 82%, transparent 100%)',
          }}
        />
      )}
    </div>
  );
};

export default EndDimensionStage;
