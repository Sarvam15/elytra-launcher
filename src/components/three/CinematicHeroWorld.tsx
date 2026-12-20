import { useEffect, useRef, useState, type FC } from 'react';
import * as THREE from 'three';

export interface CinematicHeroWorldProps {
  className?: string;
  forceFallback?: boolean;
  onReady?: (mode: 'webgl' | 'css-fallback') => void;
  diveProgressRef?: { current: number };
}

interface SpringAxis {
  value: number;
  velocity: number;
  target: number;
}

interface VoxelSpec {
  x: number;
  y: number;
  z: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color: number;
}

interface CloudCluster {
  group: THREE.Group;
  speed: number;
  baseY: number;
  bobPhase: number;
}

interface MistPuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  baseScale: number;
  swirlRadius: number;
}

interface ProceduralTextures {
  mossyStoneBricks: THREE.CanvasTexture;
  deepslateRuinBricks: THREE.CanvasTexture;
  lushLeaves: THREE.CanvasTexture;
  obsidianCliffRock: THREE.CanvasTexture;
  darkBark: THREE.CanvasTexture;
  playerHood: THREE.CanvasTexture;
  playerTunic: THREE.CanvasTexture;
  playerLimb: THREE.CanvasTexture;
  creeperCape: THREE.CanvasTexture;
  creeperCapeLower: THREE.CanvasTexture;
}

interface WorldRig {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  farGroup: THREE.Group;
  ruinGroup: THREE.Group;
  midGroup: THREE.Group;
  heroCliffGroup: THREE.Group;
  mainIslandGroup: THREE.Group;
  secondaryIslandGroup: THREE.Group;
  heroCapePivot: THREE.Group;
  heroCapeUpper: THREE.Mesh;
  heroCapeLower: THREE.Mesh;
  portalLight: THREE.PointLight;
  lanternLights: THREE.PointLight[];
  portalMaterial: THREE.ShaderMaterial;
  waterfallMaterials: THREE.ShaderMaterial[];
  godRayMaterials: THREE.ShaderMaterial[];
  mistMaterial: THREE.ShaderMaterial;
  starsMaterial: THREE.ShaderMaterial;
  portalEmbersMaterial: THREE.ShaderMaterial;
  clouds: CloudCluster[];
  mistPuffs: MistPuff[];
  baseCameraPos: THREE.Vector3;
  baseLookAt: THREE.Vector3;
  dispose: () => void;
}

const SKY_DOME_VERTEX_SHADER = `
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_DOME_FRAGMENT_SHADER = `
varying vec3 vLocalDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 dir = normalize(vLocalDir);

  // Pitch-dark obsidian zenith (#040507) with localized silver-slate mist (#182430) behind portal chasm & waterfalls
  vec3 colZenith = vec3(0.0157, 0.0196, 0.0275);    // #040507
  vec3 colDeepSlate = vec3(0.0314, 0.0431, 0.0588); // #080B0F
  vec3 colChasmMist = vec3(0.0941, 0.1412, 0.1882); // #182430

  // Keep upper sky and outer flanks pitch-dark obsidian
  float midHorizonMask = exp(-pow((dir.y + 0.02) * 3.8, 2.0)) * smoothstep(-0.35, 0.35, -dir.z);
  vec3 sky = mix(colZenith, colDeepSlate, midHorizonMask * 0.65);

  // Localized moody silver-slate mist concentrated behind the portal chasm & waterfalls
  float frontMask = smoothstep(0.15, -0.45, dir.z);
  float chasmGlow = exp(
    -pow((dir.x - 0.16) / 0.28, 2.0)
    -pow((dir.y + 0.01) / 0.17, 2.0)
  ) * frontMask;
  sky = mix(sky, colChasmMist, clamp(chasmGlow * 0.92, 0.0, 1.0));

  // Tight atmospheric scatter around the blocky moon position
  vec3 moonDir = normalize(vec3(0.09, 0.26, -0.96));
  float moonScatter = pow(max(dot(dir, moonDir), 0.0), 14.0);
  sky += vec3(0.11, 0.16, 0.24) * moonScatter * 0.42;

  // Faint localized violet-magenta portal scatter directly behind the ruin archway
  vec3 portalDir = normalize(vec3(0.26, 0.07, -0.96));
  float portalScatter = pow(max(dot(dir, portalDir), 0.0), 16.0);
  sky += vec3(0.15, 0.05, 0.22) * portalScatter * 0.34;

  // Subtle wispy modulation strictly inside the localized chasm mist
  float mistWisp = valueNoise(vec2(dir.x * 4.5 + 1.3, dir.y * 8.0 - 0.8));
  sky += colChasmMist * chasmGlow * (mistWisp - 0.45) * 0.14;

  // Lower abyssal fade below horizon back to pitch-dark obsidian
  float abyssFade = smoothstep(-0.08, -0.42, dir.y);
  sky = mix(sky, colZenith, abyssFade * 0.9);

  gl_FragColor = vec4(sky, 1.0);
}
`;

const GOD_RAY_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GOD_RAY_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uReducedMotion;
uniform float uOpacity;
uniform float uSeed;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float t = uReducedMotion > 0.5 ? 0.8 : uTime;

  // Soft radial width falloff (narrower near moon top, wider & softer below)
  float xCenter = abs(vUv.x - 0.5) * 2.0;
  float beamWidth = mix(0.45, 0.98, 1.0 - vUv.y);
  float radialFalloff = 1.0 - smoothstep(0.0, beamWidth, xCenter);
  radialFalloff = pow(radialFalloff, 1.75);

  // Soft longitudinal top and bottom fade so plane bounds never show
  float topFade = smoothstep(1.0, 0.78, vUv.y);
  float bottomFade = smoothstep(0.0, 0.42, vUv.y);
  float verticalFalloff = topFade * bottomFade;

  // Gentle vertical/diagonal volumetric dust & light streaks
  float n1 = valueNoise(vec2(vUv.x * 5.5 + uSeed, vUv.y * 2.2 - t * 0.08));
  float n2 = valueNoise(vec2(vUv.x * 11.0 - t * 0.05 + uSeed * 2.3, vUv.y * 4.5 + 1.7));
  float streaks = 0.62 + 0.38 * (n1 * 0.65 + n2 * 0.35);

  vec3 beamCool = vec3(0.76, 0.86, 0.98);
  vec3 beamHaze = vec3(0.55, 0.68, 0.84);
  vec3 color = mix(beamHaze, beamCool, vUv.y * 0.7 + 0.3);

  float alpha = radialFalloff * verticalFalloff * streaks * uOpacity;
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.24));
}
`;

const MIST_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const MIST_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uReducedMotion;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(173.13, 297.41));
  p += dot(p, p + 31.7);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float t = uReducedMotion > 0.5 ? 0.6 : uTime;
  vec2 centered = (vUv - 0.5) * 2.0;
  float radial = length(centered);
  if (radial > 1.0) discard;

  float angle = atan(centered.y, centered.x) + t * 0.35;
  vec2 swirlUv = vec2(cos(angle), sin(angle)) * (radial * 2.4) + vec2(t * 0.14, -t * 0.1);
  float wisp = valueNoise(swirlUv * 1.8) * 0.65 + valueNoise(swirlUv * 3.6 + 4.1) * 0.35;

  float puff = exp(-radial * radial * 2.5) * (0.68 + 0.42 * wisp);
  vec3 cyanMist = vec3(0.404, 0.910, 0.976); // #67E8F9
  vec3 foamMist = vec3(0.925, 0.996, 1.000); // #ECFEFF
  vec3 color = mix(cyanMist, foamMist, smoothstep(0.32, 0.85, puff));

  gl_FragColor = vec4(color, clamp(puff * 0.42, 0.0, 0.48));
}
`;

const PORTAL_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PORTAL_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uReducedMotion;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return sum;
}

void main() {
  float t = uReducedMotion > 0.5 ? 1.4 : uTime;
  vec2 centered = vUv - 0.5;
  vec2 scaled = vec2(centered.x * 1.15, centered.y * 0.92);
  float dist = length(scaled);
  float angle = atan(scaled.y, scaled.x);

  float swirlAngle = angle + (1.0 - smoothstep(0.0, 0.65, dist)) * 3.2 - t * 0.85;
  vec2 swirlUv = vec2(cos(swirlAngle), sin(swirlAngle)) * (dist * 4.4);

  vec2 warp = vec2(
    fbm(swirlUv + vec2(t * 0.35, -t * 0.25)),
    fbm(swirlUv + vec2(-t * 0.28, t * 0.42) + 3.1)
  );

  float energy = fbm(swirlUv * 1.35 + warp * 2.1 - vec2(0.0, t * 0.55));
  float bands = sin(dist * 18.0 - t * 2.8 + warp.x * 6.28) * 0.5 + 0.5;
  float vortex = clamp(energy * 0.72 + bands * 0.28, 0.0, 1.0);

  vec3 colDeep = vec3(0.25, 0.04, 0.44);
  vec3 colViolet = vec3(0.576, 0.200, 0.918);
  vec3 colMagenta = vec3(0.851, 0.275, 0.937);
  vec3 colHot = vec3(0.953, 0.710, 0.996);

  vec3 color = mix(colDeep, colViolet, smoothstep(0.18, 0.52, vortex));
  color = mix(color, colMagenta, smoothstep(0.45, 0.76, vortex));
  color = mix(color, colHot, smoothstep(0.72, 0.95, vortex));

  float edgeMask = 1.0 - smoothstep(0.42, 0.50, max(abs(centered.x), abs(centered.y)));
  float coreGlow = exp(-dist * 3.0) * 0.62;
  color += colHot * coreGlow;

  float scanline = 0.92 + 0.08 * sin(vUv.y * 96.0 + t * 5.0);
  color *= scanline;

  float alpha = clamp(edgeMask * (0.82 + vortex * 0.18), 0.0, 0.98);
  gl_FragColor = vec4(color, alpha);
}
`;

const WATERFALL_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WATERFALL_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uReducedMotion;
uniform float uPortalTint;
uniform float uStreakScale;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  float t = uReducedMotion > 0.5 ? 0.5 : uTime;
  vec2 gridUv = vec2(floor(vUv.x * 16.0) / 16.0, vUv.y);

  float colSeed = hash21(vec2(gridUv.x * 19.0, 7.0));
  float speed = 1.85 + colSeed * 1.25;
  float scrollY = fract(vUv.y * uStreakScale + t * speed + colSeed * 3.7);

  float streakA = smoothstep(0.18, 0.86, sin(scrollY * 6.28318) * 0.5 + 0.5);
  float streakB = hash21(vec2(gridUv.x * 16.0, floor((vUv.y * uStreakScale + t * speed) * 3.6)));
  float crispFoam = smoothstep(0.66, 0.96, streakB) * (0.45 + 0.55 * streakA);

  float foamCrest = smoothstep(0.78, 0.99, vUv.y);
  float mistFade = smoothstep(0.0, 0.20, vUv.y);
  float bottomFoam = (1.0 - smoothstep(0.03, 0.30, vUv.y)) * smoothstep(0.0, 0.08, vUv.y);

  vec3 deepWater = vec3(0.082, 0.325, 0.445);
  vec3 cyanStream = vec3(0.404, 0.910, 0.976); // #67E8F9
  vec3 foamWhite = vec3(0.925, 0.996, 1.000);  // #ECFEFF
  vec3 portalBounce = vec3(0.76, 0.34, 0.92);

  vec3 color = mix(deepWater, cyanStream, clamp(streakA * 0.72 + streakB * 0.38, 0.0, 1.0));
  color = mix(color, foamWhite, clamp(foamCrest * 0.92 + bottomFoam * 0.82 + crispFoam * 0.65, 0.0, 1.0));
  color = mix(color, portalBounce, uPortalTint * (0.24 * foamCrest + 0.12 * streakA));

  float edgeSoft = smoothstep(0.0, 0.11, vUv.x) * (1.0 - smoothstep(0.89, 1.0, vUv.x));
  float alpha = mistFade * edgeSoft * (0.72 + 0.28 * streakA + 0.22 * foamCrest + 0.16 * crispFoam);

  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.96));
}
`;

const MOON_BLOOM_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const MOON_BLOOM_FRAGMENT_SHADER = `
varying vec2 vUv;

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float radialDist = length(centered);
  if (radialDist >= 1.0) discard;

  float innerHalo = exp(-radialDist * radialDist * 4.2) * 0.68;
  float outerHalo = exp(-radialDist * 2.4) * 0.28;
  float edgeFade = smoothstep(1.0, 0.22, radialDist);
  float glow = (innerHalo + outerHalo) * edgeFade;

  vec3 color = mix(vec3(0.46, 0.60, 0.80), vec3(0.95, 0.975, 1.0), clamp(glow * 1.35, 0.0, 1.0));
  gl_FragColor = vec4(color, clamp(glow * 0.72, 0.0, 0.68));
}
`;

const STARS_VERTEX_SHADER = `
attribute float aPhase;
attribute float aSize;
attribute float aBrightness;

uniform float uTime;
uniform float uReducedMotion;
uniform float uPixelRatio;

varying float vAlpha;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float twinkle = uReducedMotion > 0.5
    ? 0.8
    : 0.6 + 0.4 * sin(uTime * (0.85 + fract(aPhase) * 1.1) + aPhase * 6.28318);
  vAlpha = aBrightness * twinkle;
  gl_PointSize = aSize * uPixelRatio;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const STARS_FRAGMENT_SHADER = `
varying float vAlpha;

void main() {
  vec2 p = abs(gl_PointCoord - 0.5);
  float squareMask = 1.0 - step(0.42, max(p.x, p.y));
  if (squareMask < 0.1) discard;
  gl_FragColor = vec4(0.89, 0.94, 1.0, vAlpha);
}
`;

const EMBERS_VERTEX_SHADER = `
attribute float aPhase;
attribute float aSpeed;
attribute float aSize;

uniform float uTime;
uniform float uReducedMotion;
uniform float uPixelRatio;

varying float vLife;

void main() {
  float t = uReducedMotion > 0.5 ? 0.35 : uTime;
  float cycle = fract(aPhase + t * aSpeed);
  vec3 displaced = position;
  displaced.y += cycle * 4.1;
  displaced.x += sin(t * 1.4 + aPhase * 12.0) * 0.34;
  displaced.z += cos(t * 1.1 + aPhase * 9.0) * 0.30;

  vLife = sin(cycle * 3.14159);
  vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
  gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mvPosition.z, 1.0));
  gl_Position = projectionMatrix * mvPosition;
}
`;

const EMBERS_FRAGMENT_SHADER = `
varying float vLife;

void main() {
  vec2 p = abs(gl_PointCoord - 0.5);
  if (max(p.x, p.y) > 0.42) discard;
  vec3 col = mix(vec3(0.576, 0.200, 0.918), vec3(0.941, 0.671, 0.988), vLife);
  gl_FragColor = vec4(col, vLife * 0.88);
}
`;

function stepSpring(axis: SpringAxis, stiffness: number, damping: number, dt: number): void {
  const force = (axis.target - axis.value) * stiffness;
  axis.velocity += force * dt;
  axis.velocity *= Math.exp(-damping * dt);
  axis.value += axis.velocity * dt;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createPixelCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createProceduralTextures(
  track: <T extends { dispose: () => void }>(item: T) => T,
): ProceduralTextures {
  // 1. Dark Charcoal-Slate Stone Bricks (#12151B-#1E232C stone, #0B0D12 mortar, sparse #264224/#365931 moss)
  const mossyStoneBricks = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 13 + y * 29 + 3);
          const row = Math.floor(y / 4);
          const isHorizMortar = y % 4 === 0;
          const jointOffset = row % 2 === 0 ? 0 : 4;
          const isVertMortar = (x + jointOffset) % 8 === 0;

          let color = '#171B22';
          if (isHorizMortar || isVertMortar) {
            color = '#0B0D12';
          } else if (y % 4 === 1 && h > 0.34) {
            color = '#1E232C';
          } else if (h < 0.28) {
            color = '#12151B';
          } else if (h > 0.78) {
            color = '#1E232C';
          }

          // Restrained dark-olive moss in sparse patches only
          const mossNoise = deterministicHash(x * 7 + y * 19 + 11);
          const isUpperMoss = y <= 2 && mossNoise > 0.62;
          const isCreviceMoss =
            ((y >= 4 && y <= 5 && x >= 3 && x <= 6) ||
              (y >= 9 && y <= 10 && x >= 10 && x <= 13)) &&
            mossNoise > 0.7;

          if (isUpperMoss || isCreviceMoss) {
            color = y === 0 && mossNoise > 0.78 ? '#365931' : '#264224';
          }

          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 2. Deepslate Ruin Bricks (#12151B-#1E232C stone, #0B0D12 mortar, sparse #264224/#365931 moss)
  const deepslateRuinBricks = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 17 + y * 31 + 9);
          const row = Math.floor(y / 4);
          const isHorizMortar = y % 4 === 0;
          const jointOffset = row % 2 === 0 ? 0 : 4;
          const isVertMortar = (x + jointOffset) % 8 === 0;

          let color = '#161A22';
          if (isHorizMortar || isVertMortar) {
            color = '#0B0D12';
          } else if (y % 4 === 1) {
            color = h > 0.32 ? '#1E232C' : '#181C25';
          } else if (h < 0.28) {
            color = '#12151B';
          } else if (h > 0.76) {
            color = '#1E232C';
          }

          const mossPatch = deterministicHash(x * 23 + y * 5 + 17);
          if ((y <= 1 || (x >= 12 && y >= 9 && y <= 11)) && mossPatch > 0.74) {
            color = y === 0 && mossPatch > 0.86 ? '#365931' : '#264224';
          }

          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 3. Deep Forest Shadow Foliage (#0F2616 shadowed undersides -> #1C3D24 mid -> #2C5833 moonlit crown clusters)
  const lushLeaves = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 19 + y * 41 + 7);
          const cluster = deterministicHash(Math.floor(x / 2) * 11 + Math.floor(y / 2) * 23);
          const isLower = y >= 11;
          let color = '#1C3D24';
          if (isLower && h < 0.72) {
            color = '#0F2616';
          } else if (cluster < 0.34 || h < 0.24) {
            color = '#0F2616';
          } else if ((y <= 4 && (h > 0.58 || cluster > 0.68)) || (y <= 8 && h > 0.8)) {
            color = '#2C5833';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 4. Deep Charcoal-Obsidian Cliff Rock (#0B0D12-#1E232C)
  const obsidianCliffRock = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 31 + y * 13 + 5);
          const isBorder = x === 0 || x === 15 || y === 0 || y === 15;
          const isStrata = (y === 4 || y === 10) && h > 0.36;

          let color = '#12151B';
          if (isBorder && (x === 0 || y === 0 || h > 0.4)) {
            color = '#1E232C';
          } else if (isStrata || h > 0.84) {
            color = '#1E232C';
          } else if (h < 0.28) {
            color = '#0B0D12';
          } else if (h > 0.58) {
            color = '#181C24';
          }

          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 5. Dark Bark for tree trunks
  const darkBark = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const colNoise = deterministicHash(x * 29 + 3);
          const grain = deterministicHash(x * 7 + y * 37);
          let color = '#2F221C';
          if (colNoise < 0.25 || grain < 0.2) {
            color = '#1E1512';
          } else if (colNoise > 0.72 && grain > 0.4) {
            color = '#45332A';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 6. Player Hood / Head (dark slate hood + subtle crown highlight)
  const playerHood = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 11 + y * 17 + 2);
          let color = '#1E293B';
          if (y <= 2 || x === 0 || x === 15) {
            color = '#334155';
          } else if (y >= 12 && x >= 4 && x <= 11) {
            color = '#2A394D';
          } else if (h > 0.7) {
            color = '#283548';
          } else if (h < 0.2) {
            color = '#151D2B';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 7. Player Tunic (blocky adventurer jacket + leather belt + emerald buckle)
  const playerTunic = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 13 + y * 23 + 4);
          let color = '#232F3E';
          if (y <= 2) {
            color = '#2B3547';
          } else if (y === 10 || y === 11) {
            color = x >= 6 && x <= 9 ? '#2B8A63' : '#2C2019';
          } else if (x === 7 || x === 8) {
            color = '#2C3B4F';
          } else if (h > 0.75) {
            color = '#2E3D52';
          } else if (h < 0.22) {
            color = '#18212C';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 8. Player Limbs (charcoal sleeves/legs + slate boot cuff)
  const playerLimb = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 19 + y * 11 + 8);
          let color = '#1D2634';
          if (y >= 12) {
            color = '#141923';
          } else if (y === 11) {
            color = '#3B495E';
          } else if (h > 0.7) {
            color = '#293547';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 9. Sleek Dark-Charcoal/Obsidian Cape Upper (#161A22 with #252B38 weave + ONE subtle centered emerald geometric emblem)
  const creeperCape = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 23 + y * 31 + 1);
          const isBorder = x === 0 || x === 15 || y === 0 || y === 15;
          const isWeave = (x + y) % 2 === 0;

          // Single clean centered subtle emerald geometric diamond-crest emblem (rows 4..11, cols 4..11)
          const dx = Math.abs(x - 7.5);
          const dy = Math.abs(y - 7.5);
          const manhattan = dx + dy;
          const isEmblemOuter = manhattan >= 2.5 && manhattan <= 4.0;
          const isEmblemCore = dx <= 1.0 && dy <= 1.0;
          const isEmblemShadow = manhattan > 1.0 && manhattan < 2.5;

          let color = '#161A22';
          if (isBorder) {
            color = '#12151B';
          } else if (isEmblemCore) {
            color = '#2C8C64';
          } else if (isEmblemOuter) {
            color = (x + y) % 2 === 0 ? '#247453' : '#1E6146';
          } else if (isEmblemShadow) {
            color = '#0E1218';
          } else if (isWeave && h > 0.35) {
            color = '#252B38';
          } else if (h < 0.24) {
            color = '#12151B';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  // 10. Plain Dark Woven Obsidian Cape Lower (#12151B with subtle #1D222D weave, no emblem)
  const creeperCapeLower = track(
    createPixelCanvasTexture((ctx) => {
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const h = deterministicHash(x * 29 + y * 17 + 5);
          const isWeave = (x + y) % 2 === 0;
          let color = '#12151B';
          if (x === 0 || x === 15 || y === 15) {
            color = '#0D1015';
          } else if (isWeave && h > 0.42) {
            color = '#1E232E';
          } else if (h > 0.78) {
            color = '#161A22';
          }
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }),
  );

  return {
    mossyStoneBricks,
    deepslateRuinBricks,
    lushLeaves,
    obsidianCliffRock,
    darkBark,
    playerHood,
    playerTunic,
    playerLimb,
    creeperCape,
    creeperCapeLower,
  };
}

function createVoxelInstancedMesh(
  specs: readonly VoxelSpec[],
  geometry: THREE.BoxGeometry,
  material: THREE.Material,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    dummy.position.set(spec.x, spec.y, spec.z);
    dummy.scale.set(spec.sx ?? 1, spec.sy ?? 1, spec.sz ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.setHex(spec.color);
    mesh.setColorAt(i, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  return mesh;
}

function addTreeSpecs(
  barkSpecs: VoxelSpec[],
  leafSpecs: VoxelSpec[],
  baseX: number,
  baseY: number,
  baseZ: number,
  height: number,
  seed: number,
): void {
  const lowerTints = [0x6b8271, 0x778f7d, 0x5f7565] as const;
  const midTints = [0xa4bba9, 0xb6ccb9, 0x95ad9b] as const;
  const crownTints = [0xe4efe6, 0xf2f7f3, 0xffffff] as const;

  for (let ty = 0; ty < height; ty += 1) {
    const isUnderCanopy = ty >= height - 1;
    barkSpecs.push({
      x: baseX,
      y: baseY + ty * 0.78,
      z: baseZ,
      sx: 0.62,
      sy: 0.84,
      sz: 0.62,
      color: isUnderCanopy ? 0xa3a3a3 : ty % 2 === 0 ? 0xebebeb : 0xd4d4d4,
    });
  }

  const canopyBaseY = baseY + height * 0.72;
  for (let lx = -1; lx <= 1; lx += 1) {
    for (let ly = 0; ly <= 2; ly += 1) {
      for (let lz = -1; lz <= 1; lz += 1) {
        if (ly === 2 && Math.abs(lx) + Math.abs(lz) > 1) continue;
        const h = deterministicHash(seed + lx * 11 + ly * 23 + lz * 5);
        const isCore = lx === 0 && lz === 0;
        const palette = ly === 0 ? lowerTints : ly === 1 ? midTints : crownTints;
        const cIdx = Math.floor(h * palette.length);
        const shadeColor = isCore && ly < 2 ? 0x586e5e : palette[cIdx];

        leafSpecs.push({
          x: baseX + lx * 0.84,
          y: canopyBaseY + ly * 0.76,
          z: baseZ + lz * 0.84,
          sx: 0.92,
          sy: 0.85,
          sz: 0.92,
          color: shadeColor,
        });

        // Subtle draped outer corner boughs on lower canopy for organic voxel silhouette
        if (ly === 0 && Math.abs(lx) + Math.abs(lz) === 2 && h > 0.45) {
          leafSpecs.push({
            x: baseX + lx * 0.84,
            y: canopyBaseY - 0.56,
            z: baseZ + lz * 0.84,
            sx: 0.76,
            sy: 0.54,
            sz: 0.76,
            color: 0x5c7262,
          });
        }
      }
    }
  }
}

function buildMainRuinIslandSpecs(): {
  stoneSpecs: VoxelSpec[];
  leafSpecs: VoxelSpec[];
  barkSpecs: VoxelSpec[];
  ruinSpecs: VoxelSpec[];
} {
  const stoneSpecs: VoxelSpec[] = [];
  const leafSpecs: VoxelSpec[] = [];
  const barkSpecs: VoxelSpec[] = [];
  const ruinSpecs: VoxelSpec[] = [];

  // Neutral cool-slate tint multipliers so the 16x16 pixel textures show their dark charcoal-slate & restrained moss tones
  const stoneTints = [0xffffff, 0xe2e8f0, 0xcbd5e1, 0x94a3b8] as const;
  const mossTints = [0xffffff, 0xe2e8f0, 0xcbd5e1] as const;

  for (let gx = -4; gx <= 4; gx += 1) {
    for (let gz = -4; gz <= 4; gz += 1) {
      const radial = Math.hypot(gx * 0.92, gz * 0.98);
      if (radial > 4.4) continue;

      const jitter = deterministicHash(gx * 17 + gz * 31);
      const topY = radial < 2.2 ? 0.5 : radial < 3.4 ? 0.0 : -0.5;
      const depth = Math.max(1, Math.round((4.5 - radial) * 1.15 + jitter * 1.4));

      for (let d = 0; d < depth; d += 1) {
        const y = topY - 0.5 - d;
        const toneIdx =
          d > depth - 2 ? 3 : Math.floor(deterministicHash(gx * 7 + gz * 13 + d) * 3);
        stoneSpecs.push({
          x: gx,
          y,
          z: gz,
          color: stoneTints[toneIdx],
        });
      }

      const isWaterfallNotch = gx === -3 && gz >= 1 && gz <= 2;
      const isRuinFootprint = gx >= -1 && gx <= 3 && gz >= -2 && gz <= 0;
      if (!isWaterfallNotch && !isRuinFootprint) {
        const mossTint = mossTints[Math.floor(jitter * mossTints.length)];
        leafSpecs.push({
          x: gx,
          y: topY + 0.24,
          z: gz,
          sx: 1,
          sy: 0.44,
          sz: 1,
          color: mossTint,
        });

        // Hanging moss vines around perimeter
        if (radial > 3.1 && jitter > 0.52) {
          leafSpecs.push({
            x: gx + Math.sign(gx) * 0.22,
            y: topY - 0.48,
            z: gz + Math.sign(gz) * 0.22,
            sx: 0.42,
            sy: 1.25,
            sz: 0.42,
            color: 0xcbd5e1,
          });
        }
      }
    }
  }

  // Stepped dark-stone terrace platform supporting the portal ruins (exposed stone with sparse edge moss)
  for (let gx = -1; gx <= 3; gx += 1) {
    for (let gz = -3; gz <= 1; gz += 1) {
      if (Math.abs(gx - 1) + Math.abs(gz + 1) > 3.5) continue;
      stoneSpecs.push({ x: gx, y: 1.0, z: gz, color: 0xe2e8f0 });
      if ((gx === -1 || gz === 1) && deterministicHash(gx * 13 + gz * 7) > 0.58) {
        leafSpecs.push({ x: gx, y: 1.56, z: gz, sx: 1, sy: 0.2, sz: 1, color: 0xcbd5e1 });
      }
    }
  }

  // Hanging floating debris chunks underneath the main island
  const debrisOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-2.4, -5.2, 1.2, 0.78],
    [0.5, -5.8, -0.4, 0.92],
    [2.1, -4.9, 1.6, 0.68],
    [-0.9, -6.7, 0.8, 0.56],
    [1.4, -6.2, -1.7, 0.62],
  ];
  for (const [dx, dy, dz, s] of debrisOffsets) {
    stoneSpecs.push({ x: dx, y: dy, z: dz, sx: s, sy: s * 1.35, sz: s, color: 0xcbd5e1 });
  }

  // Ancient Nether Portal archway
  const portalBaseY = 2.0;
  const frameZ = -1.0;
  for (let py = 0; py < 6; py += 1) {
    const leftTint = py % 2 === 0 ? 0xffffff : 0xe2e8f0;
    const rightTint = py % 2 === 1 ? 0xffffff : 0xe2e8f0;
    ruinSpecs.push({
      x: -1.1,
      y: portalBaseY + py * 0.9,
      z: frameZ,
      sx: 0.94,
      sy: 0.94,
      sz: 0.94,
      color: leftTint,
    });
    ruinSpecs.push({
      x: 2.7,
      y: portalBaseY + py * 0.9,
      z: frameZ,
      sx: 0.94,
      sy: 0.94,
      sz: 0.94,
      color: rightTint,
    });
  }
  for (let px = -1; px <= 3; px += 1) {
    const xPos = -1.1 + (px + 1) * 0.95;
    ruinSpecs.push({
      x: xPos,
      y: portalBaseY + 5.1,
      z: frameZ,
      sx: 0.96,
      sy: 0.9,
      sz: 1.02,
      color: 0xffffff,
    });
    ruinSpecs.push({
      x: xPos,
      y: portalBaseY - 0.55,
      z: frameZ,
      sx: 0.96,
      sy: 0.62,
      sz: 1.06,
      color: 0xe2e8f0,
    });
  }

  // Flanking weathered ruin pillars, mossy capstones & stepped altar blocks
  const ruinBlocks: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
    [-2.5, 1.9, -1.8, 0.88, 2.25, 0.88, 0xffffff],
    [-2.5, 3.2, -1.8, 0.98, 0.45, 0.98, 0xf8fafc],
    [3.8, 1.8, -0.2, 0.88, 1.85, 0.88, 0xe2e8f0],
    [3.8, 2.9, -0.2, 0.74, 0.6, 0.74, 0xffffff],
    [-0.4, 1.5, 0.9, 1.12, 0.48, 0.92, 0xffffff],
    [1.8, 1.5, 1.1, 1.22, 0.48, 0.88, 0xe2e8f0],
    [0.8, 7.3, -1.0, 1.85, 0.58, 0.92, 0xf8fafc],
  ];
  for (const [rx, ry, rz, sx, sy, sz, col] of ruinBlocks) {
    ruinSpecs.push({ x: rx, y: ry, z: rz, sx, sy, sz, color: col });
  }

  // Two lush pixelated Minecraft trees on the main island
  addTreeSpecs(barkSpecs, leafSpecs, 3.2, 0.95, 1.9, 4, 17);
  addTreeSpecs(barkSpecs, leafSpecs, -2.7, 0.85, -2.6, 3, 53);

  return { stoneSpecs, leafSpecs, barkSpecs, ruinSpecs };
}

function buildSecondaryIslandSpecs(): {
  stoneSpecs: VoxelSpec[];
  leafSpecs: VoxelSpec[];
  barkSpecs: VoxelSpec[];
} {
  const stoneSpecs: VoxelSpec[] = [];
  const leafSpecs: VoxelSpec[] = [];
  const barkSpecs: VoxelSpec[] = [];

  for (let gx = -2; gx <= 2; gx += 1) {
    for (let gz = -2; gz <= 2; gz += 1) {
      const r = Math.hypot(gx, gz);
      if (r > 2.4) continue;
      const depth = r < 1.2 ? 3 : 2;
      for (let d = 0; d < depth; d += 1) {
        stoneSpecs.push({
          x: gx,
          y: -0.4 - d * 0.9,
          z: gz,
          sx: 0.96,
          sy: 0.92,
          sz: 0.96,
          color: d === depth - 1 ? 0xcbd5e1 : 0xf1f5f9,
        });
      }
      if (!(gx === 0 && gz >= 1)) {
        leafSpecs.push({
          x: gx,
          y: 0.24,
          z: gz,
          sx: 0.98,
          sy: 0.4,
          sz: 0.98,
          color: r < 1.2 ? 0xffffff : 0xcbd5e1,
        });
      }
    }
  }

  stoneSpecs.push({ x: -0.6, y: -3.2, z: 0.2, sx: 0.65, sy: 0.85, sz: 0.65, color: 0xcbd5e1 });
  stoneSpecs.push({ x: 0.8, y: -2.8, z: -0.5, sx: 0.5, sy: 0.65, sz: 0.5, color: 0xcbd5e1 });

  addTreeSpecs(barkSpecs, leafSpecs, -0.95, 0.82, -0.7, 3, 91);

  return { stoneSpecs, leafSpecs, barkSpecs };
}

function buildDistantLeftCliffsSpecs(): VoxelSpec[] {
  const specs: VoxelSpec[] = [];
  const monoliths: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-14.5, -3.5, -21.0, 5.2, 13.0, 4.5],
    [-10.8, -5.0, -18.5, 4.4, 9.8, 3.8],
    [-7.6, -6.8, -16.5, 3.8, 7.2, 3.4],
    [-16.2, -1.5, -24.5, 6.0, 15.5, 5.0],
    [-12.2, 0.2, -26.0, 3.2, 6.2, 3.2],
  ];

  for (const [cx, cy, cz, sx, sy, sz] of monoliths) {
    specs.push({ x: cx, y: cy, z: cz, sx, sy, sz, color: 0x10141c });
    specs.push({
      x: cx + sx * 0.18,
      y: cy + sy * 0.45,
      z: cz + 0.4,
      sx: sx * 0.65,
      sy: 1.6,
      sz: sz * 0.7,
      color: 0x181e2a,
    });
  }

  return specs;
}

function buildForegroundCliffSpecs(): VoxelSpec[] {
  const rockSpecs: VoxelSpec[] = [];

  for (let gx = -3; gx <= 5; gx += 1) {
    for (let gz = -2; gz <= 2; gz += 1) {
      // Carve an irregular, jagged obsidian cliff promontory (no square grass carpet)
      if (gx === -3 && (gz === -2 || gz === 2)) continue;
      if (gx === 4 && Math.abs(gz) > 1) continue;
      if (gx === 5 && gz !== 0) continue;

      const jitter = deterministicHash(gx * 29 + gz * 43 + 7);
      let topSurfaceY = 0.28;
      if (gx < -1) {
        // Left jagged obsidian ridge rising beside the hero
        topSurfaceY = gz <= 0 ? 0.58 + (jitter > 0.5 ? 0.22 : 0) : 0.12;
      } else if (gx === -1) {
        topSurfaceY = gz === -1 ? 0.46 : 0.22;
      } else if (gx >= 0 && gx <= 1) {
        // Flat craggy stone foothold at y = 0.28 for the hero's boots
        topSurfaceY = Math.abs(gz) <= 1 ? 0.28 : -0.14;
      } else {
        // Steep jagged drop-off toward the right chasm
        topSurfaceY = 0.28 - (gx - 1) * 0.48 - (Math.abs(gz) > 0 ? 0.32 : 0) - jitter * 0.18;
      }

      const depth = gx <= 1 ? 4 + (jitter > 0.6 ? 1 : 0) : 3;
      for (let d = 0; d < depth; d += 1) {
        rockSpecs.push({
          x: gx * 0.92,
          y: topSurfaceY - 0.48 - d * 0.92,
          z: gz * 0.92,
          sx: 0.96,
          sy: 0.96,
          sz: 0.96,
          color: d === 0 ? 0xe2e8f0 : d === 1 ? 0x94a3b8 : 0x64748b,
        });
      }
    }
  }

  // Jagged obsidian spire/outcrop flanking the cliff edge
  const crags: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
    [-2.4, 0.72, -1.1, 0.84, 0.9, 0.84, 0xe2e8f0],
    [-1.5, 0.56, -1.45, 0.76, 0.68, 0.76, 0xcbd5e1],
    [1.65, -0.45, 1.15, 0.78, 0.82, 0.78, 0x94a3b8],
    [2.75, -1.15, -0.45, 0.82, 1.1, 0.82, 0x64748b],
  ];
  for (const [cx, cy, cz, sx, sy, sz, col] of crags) {
    rockSpecs.push({ x: cx, y: cy, z: cz, sx, sy, sz, color: col });
  }

  return rockSpecs;
}

function createVoxelCloudCluster(
  geometry: THREE.BoxGeometry,
  material: THREE.Material,
  seed: number,
  scale: number,
): THREE.Group {
  const group = new THREE.Group();
  const blocks: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0, 0, 0, 2.8, 0.75, 1.6],
    [-1.4, -0.15, 0.25, 1.8, 0.55, 1.3],
    [1.5, -0.1, -0.2, 2.0, 0.6, 1.4],
    [0.2, 0.52, 0.05, 1.6, 0.52, 1.15],
  ];

  for (let i = 0; i < blocks.length; i += 1) {
    const [bx, by, bz, sx, sy, sz] = blocks[i];
    if (i === 3 && deterministicHash(seed) < 0.35) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(bx * scale, by * scale, bz * scale);
    mesh.scale.set(sx * scale, sy * scale, sz * scale);
    group.add(mesh);
  }

  return group;
}

function createHeroRig(
  boxGeometry: THREE.BoxGeometry,
  tunicMat: THREE.Material,
  limbMat: THREE.Material,
  hoodMat: THREE.Material,
  capeUpperMat: THREE.Material,
  capeLowerMat: THREE.Material,
): {
  heroGroup: THREE.Group;
  capePivot: THREE.Group;
  heroCapeUpper: THREE.Mesh;
  capeLower: THREE.Mesh;
} {
  const heroGroup = new THREE.Group();

  // Authentic Minecraft blocky adventurer proportions (8:12:4 scale)
  const legLeft = new THREE.Mesh(boxGeometry, limbMat);
  legLeft.position.set(-0.125, 0.34, -0.02);
  legLeft.rotation.x = 0.06;
  legLeft.scale.set(0.23, 0.68, 0.24);
  heroGroup.add(legLeft);

  const legRight = new THREE.Mesh(boxGeometry, limbMat);
  legRight.position.set(0.125, 0.34, 0.05);
  legRight.rotation.x = -0.08;
  legRight.scale.set(0.23, 0.68, 0.24);
  heroGroup.add(legRight);

  const torso = new THREE.Mesh(boxGeometry, tunicMat);
  torso.position.set(0, 1.0, 0);
  torso.scale.set(0.5, 0.68, 0.28);
  heroGroup.add(torso);

  const armLeft = new THREE.Mesh(boxGeometry, limbMat);
  armLeft.position.set(-0.36, 0.99, -0.02);
  armLeft.rotation.z = 0.06;
  armLeft.scale.set(0.21, 0.64, 0.23);
  heroGroup.add(armLeft);

  const armRight = new THREE.Mesh(boxGeometry, limbMat);
  armRight.position.set(0.36, 1.0, 0.08);
  armRight.rotation.x = -0.24;
  armRight.rotation.z = -0.06;
  armRight.scale.set(0.21, 0.64, 0.23);
  heroGroup.add(armRight);

  const head = new THREE.Mesh(boxGeometry, hoodMat);
  head.position.set(0, 1.56, 0);
  head.rotation.y = -0.1;
  head.scale.set(0.46, 0.46, 0.46);
  heroGroup.add(head);

  // Articulated dark-obsidian cape billowing behind the hero (emblem on upper panel only)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 1.32, -0.15);
  capePivot.rotation.x = 0.24;

  const heroCapeUpper = new THREE.Mesh(boxGeometry, capeUpperMat);
  heroCapeUpper.position.set(0, -0.35, -0.02);
  heroCapeUpper.scale.set(0.54, 0.7, 0.05);
  capePivot.add(heroCapeUpper);

  const capeLower = new THREE.Mesh(boxGeometry, capeLowerMat);
  capeLower.position.set(0, -0.82, -0.07);
  capeLower.rotation.x = 0.16;
  capeLower.scale.set(0.58, 0.34, 0.045);
  capePivot.add(capeLower);

  heroGroup.add(capePivot);
  return { heroGroup, capePivot, heroCapeUpper, capeLower };
}

function buildWorld(pixelRatio: number, reducedMotion: boolean): WorldRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040507);
  scene.fog = new THREE.FogExp2(0x090d14, 0.013);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 150);
  const baseCameraPos = new THREE.Vector3(0, 2.2, 22);
  const baseLookAt = new THREE.Vector3(0, 1.1, 0);
  camera.position.copy(baseCameraPos);
  camera.lookAt(baseLookAt);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const textures = createProceduralTextures(track);

  // Atmospheric Sky Dome (BackSide gradient: #06080E zenith -> #1A2B3C horizon mist -> #2D454E chasm haze)
  const skyDomeGeo = track(new THREE.SphereGeometry(96, 32, 24));
  const skyDomeMat = track(
    new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERTEX_SHADER,
      fragmentShader: SKY_DOME_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.renderOrder = -10;
  scene.add(skyDomeMesh);

  // Dramatic Chiaroscuro Sculptural Lighting
  // 1. Low cool-slate ambient hemisphere so deep shadows stay pitch-dark
  const hemiLight = new THREE.HemisphereLight(0x64748b, 0x090b10, 0.72);
  scene.add(hemiLight);

  // 2. Crisp directional silver moonlight key carving sunlit ridges from above against deep shadows
  const moonKeyLight = new THREE.DirectionalLight(0xdce6f5, 2.85);
  moonKeyLight.position.set(2.2, 18.5, 6.2);
  moonKeyLight.target.position.set(2.8, -0.5, -1.0);
  scene.add(moonKeyLight);
  scene.add(moonKeyLight.target);

  // 3. Crisp violet portal rim light behind foreground hero for dramatic silhouette edge separation
  const heroPortalRimLight = new THREE.DirectionalLight(0xc084fc, 2.25);
  heroPortalRimLight.position.set(5.8, 3.6, -4.5);
  heroPortalRimLight.target.position.set(1.55, -1.0, 9.5);
  scene.add(heroPortalRimLight);
  scene.add(heroPortalRimLight.target);

  // 4. Subtle cool cyan waterfall edge fill on foreground obsidian cliff
  const waterfallRimLight = new THREE.DirectionalLight(0x67e8f9, 0.32);
  waterfallRimLight.position.set(-4.0, 4.8, 10.5);
  waterfallRimLight.target.position.set(1.55, -1.0, 9.5);
  scene.add(waterfallRimLight);
  scene.add(waterfallRimLight.target);

  // 4 Distinct Parallax Depth Planes
  const farGroup = new THREE.Group(); // 0.25x: moon, stars, distant cliffs & deep clouds
  const ruinGroup = new THREE.Group(); // 0.65x: main floating portal ruins + tall waterfall + trees
  const midGroup = new THREE.Group(); // 1.00x: left-center floating waterfall island + drifting mist clouds
  const heroCliffGroup = new THREE.Group(); // 1.65x: foreground dark mossy cliff + larger caped Minecraft hero

  scene.add(farGroup);
  scene.add(ruinGroup);
  scene.add(midGroup);
  scene.add(heroCliffGroup);

  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));

  // Textured pixel-crisp voxel materials
  const mossyStoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.mossyStoneBricks,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const ruinBricksMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.deepslateRuinBricks,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.1,
    }),
  );

  const lushLeavesMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.lushLeaves,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const barkMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.darkBark,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const obsidianCliffMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.obsidianCliffRock,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );

  const distantCliffMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.obsidianCliffRock,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.02,
    }),
  );

  // =========================================================================
  // PLANE 1: FAR GROUP (0.25x) — Stars, Moon, Distant Left Cliffs, Deep Clouds
  // =========================================================================
  const starCount = 165;
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSize = new Float32Array(starCount);
  const starBright = new Float32Array(starCount);

  for (let i = 0; i < starCount; i += 1) {
    const h1 = deterministicHash(i * 1.13 + 0.5);
    const h2 = deterministicHash(i * 2.71 + 1.9);
    const h3 = deterministicHash(i * 4.37 + 3.1);
    const sx = -18 + h1 * 44;
    const sy = -1 + h2 * 18;
    const sz = -34 - h3 * 16;

    starPos[i * 3] = sx;
    starPos[i * 3 + 1] = sy;
    starPos[i * 3 + 2] = sz;
    starPhase[i] = h3;
    starSize[i] = 1.6 + h2 * 2.4;
    starBright[i] = sx < -2.5 ? 0.18 + h1 * 0.18 : 0.4 + h1 * 0.55;
  }

  const starsGeo = track(new THREE.BufferGeometry());
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starsGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starsGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starsGeo.setAttribute('aBrightness', new THREE.BufferAttribute(starBright, 1));

  const starsMaterial = track(
    new THREE.ShaderMaterial({
      vertexShader: STARS_VERTEX_SHADER,
      fragmentShader: STARS_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  farGroup.add(new THREE.Points(starsGeo, starsMaterial));

  const moonGroup = new THREE.Group();
  moonGroup.position.set(3.85, 11.75, -27);

  const moonBloomGeo = track(new THREE.PlaneGeometry(9.2, 9.2));
  const moonBloomMat = track(
    new THREE.ShaderMaterial({
      vertexShader: MOON_BLOOM_VERTEX_SHADER,
      fragmentShader: MOON_BLOOM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const moonBloomPlane = new THREE.Mesh(moonBloomGeo, moonBloomMat);
  moonBloomPlane.position.z = -0.35;
  moonGroup.add(moonBloomPlane);

  const moonCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf4f8ff,
      fog: false,
    }),
  );
  const moonCoreGeo = track(new THREE.BoxGeometry(3.5, 3.5, 0.3));
  moonGroup.add(new THREE.Mesh(moonCoreGeo, moonCoreMat));

  const moonCraterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      fog: false,
    }),
  );
  const moonCraterSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.75, 0.65, 0.72, 0.72],
    [0.82, -0.55, 0.85, 0.55],
    [-0.25, -0.95, 0.55, 0.45],
    [0.55, 0.88, 0.45, 0.45],
  ];
  for (const [cx, cy, sx, sy] of moonCraterSpecs) {
    const patch = new THREE.Mesh(unitBoxGeo, moonCraterMat);
    patch.position.set(cx, cy, 0.18);
    patch.scale.set(sx, sy, 0.08);
    moonGroup.add(patch);
  }
  farGroup.add(moonGroup);

  // 3 Angled Additive Volumetric God-Ray Planes streaming diagonally down from moon toward chasm & ruins
  const godRayGeo = track(new THREE.PlaneGeometry(6.8, 22.5));
  const godRayConfigs: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    rotZ: number;
    rotY: number;
    scaleX: number;
    opacity: number;
    seed: number;
  }> = [
    { x: 3.6, y: 3.1, z: -22.0, rotZ: -0.31, rotY: 0.14, scaleX: 1.05, opacity: 0.08, seed: 1.1 },
    { x: 5.6, y: 2.5, z: -18.5, rotZ: -0.37, rotY: 0.22, scaleX: 1.32, opacity: 0.07, seed: 3.7 },
    { x: 2.4, y: 2.8, z: -15.5, rotZ: -0.25, rotY: -0.1, scaleX: 0.85, opacity: 0.05, seed: 6.4 },
  ];
  const godRayMaterials: THREE.ShaderMaterial[] = [];
  for (const cfg of godRayConfigs) {
    const rayMat = track(
      new THREE.ShaderMaterial({
        vertexShader: GOD_RAY_VERTEX_SHADER,
        fragmentShader: GOD_RAY_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
          uOpacity: { value: cfg.opacity },
          uSeed: { value: cfg.seed },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    godRayMaterials.push(rayMat);
    const rayMesh = new THREE.Mesh(godRayGeo, rayMat);
    rayMesh.position.set(cfg.x, cfg.y, cfg.z);
    rayMesh.rotation.set(0.06, cfg.rotY, cfg.rotZ);
    rayMesh.scale.set(cfg.scaleX, 1, 1);
    farGroup.add(rayMesh);
  }

  const leftCliffsSpecs = buildDistantLeftCliffsSpecs();
  farGroup.add(createVoxelInstancedMesh(leftCliffsSpecs, unitBoxGeo, distantCliffMat));

  // =========================================================================
  // PLANE 2: RUIN GROUP (0.65x) — Main Floating Portal Ruins, Waterfall, Trees
  // =========================================================================
  const mainIslandGroup = new THREE.Group();
  mainIslandGroup.position.set(5.9, 0.25, -1.8);
  mainIslandGroup.rotation.y = -0.34;

  const { stoneSpecs, leafSpecs, barkSpecs, ruinSpecs } = buildMainRuinIslandSpecs();
  mainIslandGroup.add(createVoxelInstancedMesh(stoneSpecs, unitBoxGeo, mossyStoneMat));
  mainIslandGroup.add(createVoxelInstancedMesh(leafSpecs, unitBoxGeo, lushLeavesMat));
  mainIslandGroup.add(createVoxelInstancedMesh(barkSpecs, unitBoxGeo, barkMat));
  mainIslandGroup.add(createVoxelInstancedMesh(ruinSpecs, unitBoxGeo, ruinBricksMat));

  const portalGeo = track(new THREE.PlaneGeometry(2.95, 4.45));
  const portalMaterial = track(
    new THREE.ShaderMaterial({
      vertexShader: PORTAL_VERTEX_SHADER,
      fragmentShader: PORTAL_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const portalMesh = new THREE.Mesh(portalGeo, portalMaterial);
  portalMesh.position.set(0.8, 4.2, -1.0);
  mainIslandGroup.add(portalMesh);

  const portalCoreBackingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x3b0764,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  const portalBacking = new THREE.Mesh(portalGeo, portalCoreBackingMat);
  portalBacking.position.set(0.8, 4.2, -1.06);
  mainIslandGroup.add(portalBacking);

  const portalLight = new THREE.PointLight(0xd946ef, 26, 22, 1.45);
  portalLight.position.set(0.8, 4.2, -0.35);
  mainIslandGroup.add(portalLight);

  // Warm Glowing Ruin Lanterns (#F59E0B) tucked into the ancient archway near the Nether portal
  const lanternCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x12151b,
      roughness: 0.6,
      metalness: 0.45,
    }),
  );
  const lanternCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.2,
      roughness: 0.25,
      metalness: 0.05,
    }),
  );
  const lanternPositions: ReadonlyArray<readonly [number, number, number]> = [
    [-0.38, 2.12, -0.68],
    [1.98, 2.12, -0.68],
  ];
  const lanternLights: THREE.PointLight[] = [];
  for (const [lx, ly, lz] of lanternPositions) {
    const lanternGroup = new THREE.Group();
    lanternGroup.position.set(lx, ly, lz);

    const core = new THREE.Mesh(unitBoxGeo, lanternCoreMat);
    core.scale.set(0.32, 0.4, 0.32);
    lanternGroup.add(core);

    const capTop = new THREE.Mesh(unitBoxGeo, lanternCapMat);
    capTop.position.y = 0.24;
    capTop.scale.set(0.38, 0.1, 0.38);
    lanternGroup.add(capTop);

    const capBase = new THREE.Mesh(unitBoxGeo, lanternCapMat);
    capBase.position.y = -0.24;
    capBase.scale.set(0.38, 0.1, 0.38);
    lanternGroup.add(capBase);

    const warmLight = new THREE.PointLight(0xf59e0b, 6.5, 5.5, 2.8);
    warmLight.position.set(0, 0.06, 0.14);
    lanternGroup.add(warmLight);
    lanternLights.push(warmLight);

    mainIslandGroup.add(lanternGroup);
  }

  const emberCount = 36;
  const emberPos = new Float32Array(emberCount * 3);
  const emberPhase = new Float32Array(emberCount);
  const emberSpeed = new Float32Array(emberCount);
  const emberSize = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i += 1) {
    const h1 = deterministicHash(i * 3.17 + 0.3);
    const h2 = deterministicHash(i * 5.29 + 1.1);
    const h3 = deterministicHash(i * 7.41 + 2.7);
    emberPos[i * 3] = 0.8 + (h1 - 0.5) * 2.5;
    emberPos[i * 3 + 1] = 2.1 + h2 * 2.5;
    emberPos[i * 3 + 2] = -0.8 + (h3 - 0.5) * 1.4;
    emberPhase[i] = h2;
    emberSpeed[i] = 0.14 + h3 * 0.18;
    emberSize[i] = 2.6 + h1 * 2.5;
  }
  const embersGeo = track(new THREE.BufferGeometry());
  embersGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  embersGeo.setAttribute('aPhase', new THREE.BufferAttribute(emberPhase, 1));
  embersGeo.setAttribute('aSpeed', new THREE.BufferAttribute(emberSpeed, 1));
  embersGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1));

  const portalEmbersMaterial = track(
    new THREE.ShaderMaterial({
      vertexShader: EMBERS_VERTEX_SHADER,
      fragmentShader: EMBERS_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  mainIslandGroup.add(new THREE.Points(embersGeo, portalEmbersMaterial));

  const mainWaterfallGeo = track(new THREE.PlaneGeometry(1.6, 11.8));
  const mainWaterfallMat = track(
    new THREE.ShaderMaterial({
      vertexShader: WATERFALL_VERTEX_SHADER,
      fragmentShader: WATERFALL_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
        uPortalTint: { value: 0.85 },
        uStreakScale: { value: 3.4 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const mainWaterfall = new THREE.Mesh(mainWaterfallGeo, mainWaterfallMat);
  mainWaterfall.position.set(-3.05, -5.6, 1.65);
  mainWaterfall.rotation.y = 0.25;
  mainIslandGroup.add(mainWaterfall);

  const mainWaterfallLight = new THREE.PointLight(0x67e8f9, 8.2, 13, 1.5);
  mainWaterfallLight.position.set(-3.0, -2.1, 2.3);
  mainIslandGroup.add(mainWaterfallLight);

  ruinGroup.add(mainIslandGroup);

  // =========================================================================
  // PLANE 3: MID GROUP (1.0x) — Left-Center Waterfall Island + Mist Clouds
  // =========================================================================
  const secondaryIslandGroup = new THREE.Group();
  secondaryIslandGroup.position.set(0.85, 2.35, -5.4);
  secondaryIslandGroup.rotation.y = 0.22;

  const secondarySpecs = buildSecondaryIslandSpecs();
  secondaryIslandGroup.add(
    createVoxelInstancedMesh(secondarySpecs.stoneSpecs, unitBoxGeo, mossyStoneMat),
  );
  secondaryIslandGroup.add(
    createVoxelInstancedMesh(secondarySpecs.leafSpecs, unitBoxGeo, lushLeavesMat),
  );
  secondaryIslandGroup.add(
    createVoxelInstancedMesh(secondarySpecs.barkSpecs, unitBoxGeo, barkMat),
  );

  const secWaterfallGeo = track(new THREE.PlaneGeometry(1.2, 8.6));
  const secWaterfallMat = track(
    new THREE.ShaderMaterial({
      vertexShader: WATERFALL_VERTEX_SHADER,
      fragmentShader: WATERFALL_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
        uPortalTint: { value: 0.22 },
        uStreakScale: { value: 2.6 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const secWaterfall = new THREE.Mesh(secWaterfallGeo, secWaterfallMat);
  secWaterfall.position.set(0.0, -4.1, 1.95);
  secondaryIslandGroup.add(secWaterfall);

  const waterfallAccentLight = new THREE.PointLight(0x67e8f9, 7.2, 13, 1.5);
  waterfallAccentLight.position.set(0.0, -1.2, 2.5);
  secondaryIslandGroup.add(waterfallAccentLight);

  midGroup.add(secondaryIslandGroup);

  // Swirling volumetric mist puffs at the base of both waterfalls
  const mistGeo = track(new THREE.PlaneGeometry(2.1, 1.4));
  const mistMaterial = track(
    new THREE.ShaderMaterial({
      vertexShader: MIST_VERTEX_SHADER,
      fragmentShader: MIST_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const mistPuffs: MistPuff[] = [];
  const createMistCluster = (
    parent: THREE.Group,
    cx: number,
    cy: number,
    cz: number,
    count: number,
    seedOffset: number,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      const h1 = deterministicHash(seedOffset + i * 2.1);
      const h2 = deterministicHash(seedOffset + i * 3.7);
      const h3 = deterministicHash(seedOffset + i * 5.3);
      const puff = new THREE.Mesh(mistGeo, mistMaterial);
      const bx = cx + (h1 - 0.5) * 2.2;
      const by = cy + (h2 - 0.5) * 1.1;
      const bz = cz + (h3 - 0.5) * 1.3;
      const baseScale = 0.8 + h1 * 0.85;
      puff.position.set(bx, by, bz);
      puff.rotation.y = (h3 - 0.5) * 0.55;
      puff.scale.set(baseScale * 1.3, baseScale * 0.85, baseScale);
      parent.add(puff);
      mistPuffs.push({
        mesh: puff,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        phase: h2 * Math.PI * 2,
        speed: 0.85 + h1 * 0.75,
        baseScale,
        swirlRadius: 0.22 + h3 * 0.24,
      });
    }
  };
  createMistCluster(mainIslandGroup, -3.05, -10.4, 1.65, 9, 10);
  createMistCluster(secondaryIslandGroup, 0.0, -7.5, 1.95, 8, 40);

  // Layered 3D Voxel Clouds split across farGroup (distant) and midGroup (drifting mist clouds)
  const cloudMatFront = track(
    new THREE.MeshStandardMaterial({
      color: 0x263142,
      roughness: 0.92,
      metalness: 0.04,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      flatShading: true,
    }),
  );
  const cloudMatDeep = track(
    new THREE.MeshStandardMaterial({
      color: 0x18202c,
      roughness: 0.95,
      metalness: 0.02,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      flatShading: true,
    }),
  );

  const cloudConfigs: ReadonlyArray<readonly [number, number, number, number, number, boolean]> = [
    [-2.5, 5.8, -15.5, 1.35, 0.22, false],
    [8.2, 6.4, -17.0, 1.55, 0.18, false],
    [14.5, 3.6, -11.5, 1.25, 0.28, true],
    [2.8, -1.2, -9.8, 1.15, 0.31, true],
    [-9.5, 4.2, -20.5, 1.4, 0.16, false],
    [11.2, 8.2, -21.0, 1.65, 0.14, false],
    [-4.8, -2.2, -16.5, 1.2, 0.2, false],
    [6.4, 1.8, -8.5, 0.98, 0.34, true],
    [16.0, -2.0, -13.5, 1.3, 0.24, true],
  ];

  const clouds: CloudCluster[] = [];
  for (let i = 0; i < cloudConfigs.length; i += 1) {
    const [cx, cy, cz, scale, speed, isFront] = cloudConfigs[i];
    const cluster = createVoxelCloudCluster(
      unitBoxGeo,
      isFront ? cloudMatFront : cloudMatDeep,
      i * 19 + 3,
      scale,
    );
    cluster.position.set(cx, cy, cz);
    if (isFront) {
      midGroup.add(cluster);
    } else {
      farGroup.add(cluster);
    }
    clouds.push({
      group: cluster,
      speed,
      baseY: cy,
      bobPhase: i * 1.15,
    });
  }

  // =========================================================================
  // PLANE 4: HERO CLIFF GROUP (1.65x) — Jagged Obsidian Cliff + Caped Hero
  // =========================================================================
  const foregroundGroup = new THREE.Group();
  foregroundGroup.position.set(1.55, -2.05, 9.5);
  foregroundGroup.rotation.y = -0.12;

  const fgRockSpecs = buildForegroundCliffSpecs();
  foregroundGroup.add(createVoxelInstancedMesh(fgRockSpecs, unitBoxGeo, obsidianCliffMat));

  const heroTunicMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.playerTunic,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.1,
    }),
  );
  const heroLimbMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.playerLimb,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const heroHoodMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.playerHood,
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.08,
    }),
  );
  const heroCapeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.creeperCape,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const heroCapeLowerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.creeperCapeLower,
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const {
    heroGroup,
    capePivot: heroCapePivot,
    heroCapeUpper,
    capeLower: heroCapeLower,
  } = createHeroRig(
    unitBoxGeo,
    heroTunicMat,
    heroLimbMat,
    heroHoodMat,
    heroCapeMat,
    heroCapeLowerMat,
  );
  heroGroup.scale.setScalar(1.38);
  heroGroup.position.set(0.05, 0.28, 0.12);
  heroGroup.rotation.y = 2.66;
  foregroundGroup.add(heroGroup);

  heroCliffGroup.add(foregroundGroup);

  return {
    scene,
    camera,
    farGroup,
    ruinGroup,
    midGroup,
    heroCliffGroup,
    mainIslandGroup,
    secondaryIslandGroup,
    heroCapePivot,
    heroCapeUpper,
    heroCapeLower,
    portalLight,
    lanternLights,
    portalMaterial,
    waterfallMaterials: [mainWaterfallMat, secWaterfallMat],
    godRayMaterials,
    mistMaterial,
    starsMaterial,
    portalEmbersMaterial,
    clouds,
    mistPuffs,
    baseCameraPos,
    baseLookAt,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}

export const CinematicHeroWorld: FC<CinematicHeroWorldProps> = ({
  className = '',
  forceFallback = false,
  onReady,
  diveProgressRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const diveRef = useRef<{ current: number } | undefined>(diveProgressRef);
  diveRef.current = diveProgressRef;
  const [useCssFallback, setUseCssFallback] = useState<boolean>(forceFallback);

  useEffect(() => {
    if (forceFallback) {
      setUseCssFallback(true);
      onReady?.('css-fallback');
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReducedMotion = motionQuery.matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseCssFallback(true);
      onReady?.('css-fallback');
      return;
    }

    if (!renderer.getContext()) {
      renderer.dispose();
      setUseCssFallback(true);
      onReady?.('css-fallback');
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    container.appendChild(renderer.domElement);

    const rig = buildWorld(pixelRatio, isReducedMotion);

    let baseFov = rig.camera.fov;

    const syncViewportSize = (): void => {
      if (!renderer) return;
      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      const aspect = width / height;

      baseFov = 42;
      rig.camera.aspect = aspect;
      rig.baseCameraPos.x = aspect < 1.25 ? 2.2 : 0;
      rig.baseLookAt.x = aspect < 1.25 ? 2.2 : 0;
      if (isReducedMotion) {
        rig.camera.fov = baseFov;
      }
      rig.camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    syncViewportSize();
    onReady?.('webgl');

    const springX: SpringAxis = { value: 0, velocity: 0, target: 0 };
    const springY: SpringAxis = { value: 0, velocity: 0, target: 0 };
    const springScroll: SpringAxis = { value: 0, velocity: 0, target: 0 };

    const isHeroCanvas = (): boolean =>
      container.clientHeight >= Math.max(window.innerHeight, 1) * 0.7;

    const updateScrollTarget = (): void => {
      if (isReducedMotion || !isHeroCanvas()) {
        springScroll.target = 0;
        return;
      }
      if (diveRef.current) {
        springScroll.target = clamp(diveRef.current.current, 0, 1);
        return;
      }
      const vh = Math.max(window.innerHeight, 1);
      springScroll.target = clamp(window.scrollY / vh, 0, 1);
    };

    updateScrollTarget();
    springScroll.value = springScroll.target;

    const handlePointerMove = (event: PointerEvent): void => {
      if (isReducedMotion) return;
      const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      springX.target = clamp(nx * 0.65, -0.65, 0.65);
      springY.target = clamp(-ny * 0.42, -0.42, 0.42);
    };

    const handlePointerLeave = (): void => {
      springX.target = 0;
      springY.target = 0;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      syncViewportSize();
      updateScrollTarget();
      if (isReducedMotion && renderer) {
        renderer.render(rig.scene, rig.camera);
      }
    });
    resizeObserver.observe(container);

    let isVisible = true;
    let rafId = 0;
    let lastTimestamp = performance.now();
    let elapsed = 0;

    const renderFrame = (dt: number): void => {
      if (!renderer) return;

      if (!isReducedMotion) {
        elapsed += dt;
        stepSpring(springX, 58, 12, dt);
        stepSpring(springY, 58, 12, dt);
        if (diveRef.current && isHeroCanvas()) {
          springScroll.target = clamp(diveRef.current.current, 0, 1);
        } else if (!isHeroCanvas()) {
          springScroll.target = 0;
        }
        stepSpring(springScroll, 58, 12, dt);
      }

      const px = isReducedMotion ? 0 : clamp(springX.value, -0.65, 0.65);
      const py = isReducedMotion ? 0 : clamp(springY.value, -0.42, 0.42);
      const scrollRatio = isReducedMotion || !isHeroCanvas() ? 0 : clamp(springScroll.value, 0, 1);
      const dive = isReducedMotion ? 0 : scrollRatio * scrollRatio * (3 - 2 * scrollRatio);

      // Scroll-driven 3D fly-through & FOV compression into the Nether portal
      const camScrollX = dive * 3.15;
      const camScrollY = dive * 0.45;
      const camScrollZ = -dive * 9.8;
      rig.camera.position.set(
        rig.baseCameraPos.x + px * 0.35 + camScrollX,
        rig.baseCameraPos.y + py * 0.28 + camScrollY,
        rig.baseCameraPos.z + camScrollZ,
      );
      rig.camera.lookAt(
        rig.baseLookAt.x + px * 0.12 + dive * 2.15,
        rig.baseLookAt.y + py * 0.1 + dive * 0.55,
        rig.baseLookAt.z - dive * 2.0,
      );

      const targetFov = Math.max(18, baseFov - dive * 22);
      if (Math.abs(rig.camera.fov - targetFov) > 0.02) {
        rig.camera.fov = targetFov;
        rig.camera.updateProjectionMatrix();
      }

      // Multi-plane parallax separation across the 4 depth planes (0.25x, 0.65x, 1.0x, 1.65x)
      const shiftX = -px;
      const shiftY = -py * 0.65 + scrollRatio * 0.95;

      rig.farGroup.position.set(shiftX * 0.25, shiftY * 0.25, 0);
      rig.ruinGroup.position.set(shiftX * 0.65, shiftY * 0.65, 0);
      rig.midGroup.position.set(shiftX * 1.0, shiftY * 1.0, 0);
      rig.heroCliffGroup.position.set(shiftX * 1.65 - dive * 1.6, shiftY * 1.65 - dive * 4.2, dive * 2.4);

      rig.portalMaterial.uniforms.uTime.value = elapsed;
      rig.starsMaterial.uniforms.uTime.value = elapsed;
      rig.portalEmbersMaterial.uniforms.uTime.value = elapsed;
      rig.mistMaterial.uniforms.uTime.value = elapsed;
      for (const wfMat of rig.waterfallMaterials) {
        wfMat.uniforms.uTime.value = elapsed;
      }
      for (const rayMat of rig.godRayMaterials) {
        rayMat.uniforms.uTime.value = elapsed;
      }

      if (!isReducedMotion) {
        rig.mainIslandGroup.position.y = 0.25 + Math.sin(elapsed * 0.72) * 0.16;
        rig.secondaryIslandGroup.position.y = 2.35 + Math.sin(elapsed * 0.9 + 1.4) * 0.18;

        // Billowing sine animation on the hero's Creeper-style cape
        rig.heroCapePivot.rotation.x =
          0.24 + Math.sin(elapsed * 2.3) * 0.15 + Math.sin(elapsed * 4.2) * 0.045;
        rig.heroCapeLower.rotation.x = 0.16 + Math.sin(elapsed * 2.3 - 0.7) * 0.14;

        // Subtle portal & warm ruin lantern pulses
        rig.portalLight.intensity =
          26 + dive * 38 + Math.sin(elapsed * 3.1) * 3.0 + Math.cos(elapsed * 5.3) * 1.2;
        for (let i = 0; i < rig.lanternLights.length; i += 1) {
          const lanternLight = rig.lanternLights[i];
          lanternLight.intensity =
            6.5 + Math.sin(elapsed * 4.4 + i * 2.1) * 0.65 + Math.cos(elapsed * 7.2 + i) * 0.25;
        }

        for (const cloud of rig.clouds) {
          cloud.group.position.x += cloud.speed * dt;
          if (cloud.group.position.x > 24) {
            cloud.group.position.x = -22;
          }
          cloud.group.position.y =
            cloud.baseY + Math.sin(elapsed * 0.45 + cloud.bobPhase) * 0.12;
        }

        for (const puff of rig.mistPuffs) {
          const angle = elapsed * puff.speed + puff.phase;
          const wave = Math.sin(angle);
          puff.mesh.position.set(
            puff.baseX + Math.cos(angle) * puff.swirlRadius,
            puff.baseY + Math.sin(angle * 1.15) * 0.16,
            puff.baseZ + Math.sin(angle * 0.85) * (puff.swirlRadius * 0.6),
          );
          const s = puff.baseScale * (0.9 + 0.18 * wave);
          puff.mesh.scale.set(s * 1.3, s * 0.85, s);
        }
      }

      renderer.render(rig.scene, rig.camera);
    };

    const stopLoop = (): void => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number): void => {
      if (!isVisible || isReducedMotion) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;
      renderFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = (): void => {
      if (isReducedMotion) {
        renderFrame(0);
        return;
      }
      if (rafId === 0 && isVisible) {
        lastTimestamp = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (isVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(container);

    const handleMotionChange = (event: MediaQueryListEvent): void => {
      isReducedMotion = event.matches;
      const flag = isReducedMotion ? 1.0 : 0.0;
      rig.portalMaterial.uniforms.uReducedMotion.value = flag;
      rig.starsMaterial.uniforms.uReducedMotion.value = flag;
      rig.portalEmbersMaterial.uniforms.uReducedMotion.value = flag;
      rig.mistMaterial.uniforms.uReducedMotion.value = flag;
      for (const wfMat of rig.waterfallMaterials) {
        wfMat.uniforms.uReducedMotion.value = flag;
      }
      for (const rayMat of rig.godRayMaterials) {
        rayMat.uniforms.uReducedMotion.value = flag;
      }
      if (isReducedMotion) {
        stopLoop();
        renderFrame(0);
      } else {
        startLoop();
      }
    };
    motionQuery.addEventListener('change', handleMotionChange);

    startLoop();

    return () => {
      stopLoop();
      motionQuery.removeEventListener('change', handleMotionChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', updateScrollTarget);
      document.removeEventListener('mouseleave', handlePointerLeave);

      rig.dispose();
      renderer?.dispose();
      if (renderer && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [forceFallback, onReady]);

  if (useCssFallback) {
    return (
      <div
        aria-hidden="true"
        className={`relative h-full w-full overflow-hidden bg-[#040507] select-none ${className}`}
      >
        {/* Pitch-dark obsidian sky with localized silver-slate mist (#182430) behind chasm */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 42% 36% at 72% 48%, rgba(24, 36, 48, 0.88) 0%, rgba(12, 18, 26, 0.55) 45%, rgba(4, 5, 7, 0.98) 78%, #040507 100%)',
          }}
        />
        {/* Blocky Moon upper-center */}
        <div
          className="absolute top-[11%] right-[35%] h-14 w-14 bg-[#F4F8FF]"
          style={{
            boxShadow: '0 0 54px 18px rgba(220, 230, 245, 0.35)',
          }}
        />
        {/* Distant left dark cliff silhouette */}
        <div
          className="absolute bottom-0 left-[2%] h-[46%] w-[24%] bg-[#0E1218]"
          style={{
            clipPath: 'polygon(0 100%, 0 28%, 35% 18%, 62% 38%, 100% 100%)',
          }}
        />
        {/* Secondary floating island & waterfall */}
        <div className="absolute top-[33%] right-[44%] h-12 w-24 border-t-4 border-[#1E4427] bg-[#161A22]" />
        <div
          className="absolute top-[40%] right-[47.5%] h-36 w-5 opacity-90"
          style={{
            background:
              'linear-gradient(180deg, #ECFEFF 0%, #67E8F9 40%, rgba(15, 76, 92, 0) 100%)',
          }}
        />
        {/* Main floating ruin island & Nether portal */}
        <div className="absolute top-[43%] right-[12%] h-24 w-56 border-t-4 border-[#264224] bg-[#161A22]" />
        <div
          className="absolute top-[24%] right-[19%] h-28 w-20 border-4 border-[#1E232C]"
          style={{
            background: 'radial-gradient(circle, #F0ABFC 0%, #D946EF 45%, #9333EA 85%)',
            boxShadow: '0 0 58px 18px rgba(217, 70, 239, 0.52)',
          }}
        />
        {/* Warm ruin lantern accent */}
        <div
          className="absolute top-[40%] right-[24.5%] h-2.5 w-2.5 bg-[#F59E0B]"
          style={{ boxShadow: '0 0 22px 8px rgba(245, 158, 11, 0.6)' }}
        />
        {/* Main waterfall */}
        <div
          className="absolute top-[51%] right-[29%] h-44 w-6 opacity-90"
          style={{
            background:
              'linear-gradient(180deg, #ECFEFF 0%, #67E8F9 42%, rgba(15, 76, 92, 0) 100%)',
          }}
        />
        {/* Foreground jagged obsidian cliff & caped adventurer */}
        <div
          className="absolute right-[26%] bottom-0 h-[28%] w-[34%] border-t-2 border-[#252B38] bg-[#12151B]"
          style={{
            clipPath: 'polygon(8% 100%, 16% 18%, 68% 24%, 100% 100%)',
          }}
        />
        <div
          className="absolute right-[41%] bottom-[22%] h-20 w-8 bg-[#1B2230]"
          style={{ boxShadow: '2px 0 12px rgba(192, 132, 252, 0.5)' }}
        >
          <div className="absolute -top-6 left-1 h-6 w-6 bg-[#242D3E]" />
          <div className="absolute top-3 -left-3 h-14 w-5 -rotate-12 bg-[#161A22]" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`relative h-full w-full overflow-hidden bg-[#040507] ${className}`}
    />
  );
};

export default CinematicHeroWorld;
