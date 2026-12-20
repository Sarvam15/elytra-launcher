import { useEffect, useRef, type CSSProperties } from 'react';
import * as THREE from 'three';
import './AeroShards.css';

export interface AeroShardsFallbackProps {
  shardColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  lightMode?: boolean;
  placement?: 'full' | 'left' | 'right' | 'center';
  material?: 'glass' | 'chrome';
  count?: number;
  shardSize?: number;
  spread?: number;
  twist?: number;
  billow?: number;
  speed?: number;
  scale?: number;
  depthOfField?: number;
  glow?: number;
  vignette?: number;
  intro?: boolean;
  mouseInteraction?: boolean;
  mouseStrength?: number;
  markers?: 'plus' | 'dots' | 'none';
  pulseOnClick?: boolean;
  holdToGather?: boolean;
  parallax?: number;
  paused?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
  onError?: (error: Error) => void;
}

const TAU = Math.PI * 2;
const CAMERA_Z = 4;
const FOCUS = 3.1;
const SAMPLES = 160;
const DEPTHS = [2.7, 3.9, 5.6, 8.1, 11.6];
const SHARE = [0.26, 0.23, 0.2, 0.17, 0.14];
const GROWTH = [1, 1.3, 1.8, 2.6, 3.6];
const FADE = [1, 0.8, 0.52, 0.32, 0.2];
const LEVELS = DEPTHS.length;
const INTRO_SECONDS = 3.4;
const MAX_RINGS = 4;
const RING_SECONDS = 2.6;
const MAX_BANK = 1.0;

const FULL_SLOPES = [
  [0.2, -0.78],
  [-0.72, 0.02],
  [0.58, -0.06],
  [-0.24, 0.62],
  [0.8, 0.3],
];
const SIDE_OFFSETS = [0.84, 0.62, 0.44, 0.28, 0.14];
const RING_SIZES = [
  [0.98, 0.78],
  [0.9, 0.7],
  [0.84, 0.64],
  [0.8, 0.6],
  [0.76, 0.56],
];
const MARKER_PHASES = [
  [0.37, 0.61],
  [0.83, 0.12],
  [0.21, 0.88],
  [0.66, 0.44],
  [0.05, 0.27],
];

const PLACEMENTS = ['full', 'left', 'right', 'center'] as const;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const smoother = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

let colorProbe: CanvasRenderingContext2D | null = null;
const parseColor = (value: string, fallback: [number, number, number] | null): [number, number, number] | null => {
  if (value === 'transparent') return null;
  if (typeof document === 'undefined') return fallback;
  if (!colorProbe) colorProbe = document.createElement('canvas').getContext('2d');
  if (!colorProbe) return fallback;
  colorProbe.fillStyle = '#000000';
  colorProbe.fillStyle = value;
  const text = colorProbe.fillStyle;
  if (text.startsWith('#')) {
    const hex = parseInt(text.slice(1), 16);
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  }
  const match = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(text);
  if (!match) return fallback;
  if (match[4] !== undefined && Number(match[4]) === 0) return null;
  return [Number(match[1]) / 255, Number(match[2]) / 255, Number(match[3]) / 255];
};

const prefersReduced = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

const latticeHash = (a: number, b: number, c: number, d: number) => {
  let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= Math.imul(c + 0x27d4eb2f, 0x165667b1) ^ Math.imul(d + 0x7f4a7c15, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

const createRng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const ribbonPoint = (placement: number, level: number, s: number, aspect: number, out: [number, number, number]) => {
  let u: number;
  let v: number;
  let d: number;
  if (placement === 0) {
    u = -1.32 + 2.64 * s;
    const slope = FULL_SLOPES[level];
    v =
      slope[0] +
      (slope[1] - slope[0]) * s +
      0.1 * Math.sin(s * TAU * 0.7 + level * 2.3) +
      0.045 * Math.sin(s * TAU * 1.9 + level);
    d = DEPTHS[level] + 0.35 * Math.sin(s * Math.PI * 1.4 + level * 1.9);
  } else if (placement === 3) {
    const angle = s * TAU + level * 0.9 + Math.PI * 0.5;
    const size = RING_SIZES[level];
    u = Math.cos(angle) * size[0];
    v = Math.sin(angle) * size[1] - 0.02;
    d = DEPTHS[level] * 1.1 - Math.sin(angle) * (0.5 + level * 0.25);
  } else {
    const mirror = placement === 1 ? -1 : 1;
    v = 1.32 - 2.64 * s;
    u =
      mirror *
      (SIDE_OFFSETS[level] +
        0.1 * Math.sin(s * TAU * 0.6 + level * 1.3) +
        0.03 * Math.sin(s * TAU * 2.1 + level) -
        0.08 * (1 - s));
    d = DEPTHS[level] + 0.3 * Math.sin(s * Math.PI * 1.2 + level);
  }
  out[0] = (u * aspect * d) / CAMERA_Z;
  out[1] = (v * d) / CAMERA_Z;
  out[2] = CAMERA_Z - d;
  return out;
};

interface FallbackShard {
  level: number;
  phase: number;
  lane: number;
  layer: number;
  size: number;
  aspect: number;
  yaw: number;
  bank: number;
  pitch: number;
  tint: number;
  drift: [number, number, number];
  rate: [number, number, number];
  flutter: [number, number];
  arrive: number;
  sign: number;
  slot: [number, number, number, number];
  offset: [number, number, number];
  velocity: [number, number, number];
  tilt: number;
  tiltVelocity: number;
  flash: number;
  gather: number;
  joined: boolean;
  position: [number, number, number];
  matrix: THREE.Matrix4;
  depth: number;
  appear: number;
}

const createFallbackShards = (count: number, seed: number): FallbackShard[] => {
  const next = createRng(seed);
  const shards: FallbackShard[] = [];
  let made = 0;
  for (let level = 0; level < LEVELS; level += 1) {
    const amount = level === LEVELS - 1 ? count - made : Math.round(count * SHARE[level]);
    made += amount;
    for (let index = 0; index < amount; index += 1) {
      const flat = next() * 2 - 1;
      shards.push({
        level,
        phase: (index + next()) / Math.max(amount, 1),
        lane: Math.sign(flat) * Math.pow(Math.abs(flat), 0.85),
        layer: Math.sqrt(-2 * Math.log(Math.max(next(), 1e-6))) * Math.cos(TAU * next()),
        size: 0.6 + next() * next() * 1.25,
        aspect: 0.65 + next() * 0.6,
        yaw: (next() - 0.5) * 0.36,
        bank: (next() - 0.5) * 0.5,
        pitch: (next() - 0.5) * 0.24,
        tint: next(),
        drift: [next() * TAU, next() * TAU, next() * TAU],
        rate: [0.3 + next() * 0.35, 0.25 + next() * 0.35, 0.3 + next() * 0.3],
        flutter: [next() * TAU, 0.5 + next() * 0.5],
        arrive: next(),
        sign: next() < 0.5 ? -1 : 1,
        slot: [next() * TAU, 0.06 + 0.3 * Math.sqrt(next()), next() - 0.5, next() < 0.85 ? 1 : -1],
        offset: [0, 0, 0],
        velocity: [0, 0, 0],
        tilt: 0,
        tiltVelocity: 0,
        flash: 0,
        gather: 0,
        joined: false,
        position: [0, 0, 0],
        matrix: new THREE.Matrix4(),
        depth: DEPTHS[level],
        appear: 1,
      });
    }
  }
  return shards;
};

/** Builds a thin, beveled kite/crystal shard geometry with angled rim facets for specular catchlights. */
function buildCrystalShardGeometry(): THREE.BufferGeometry {
  const outer: [number, number][] = [
    [1.0, 0.0],
    [-0.12, 0.34],
    [-0.85, 0.06],
    [-0.2, -0.32],
  ];
  const innerScale = 0.72;
  const halfZ = 0.055;
  const positions: number[] = [];

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Top & bottom flat cap faces
  const topCenter: [number, number, number] = [0, 0, halfZ];
  const botCenter: [number, number, number] = [0, 0, -halfZ];
  const n = outer.length;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const p0: [number, number, number] = [outer[i][0] * innerScale, outer[i][1] * innerScale, halfZ];
    const p1: [number, number, number] = [outer[j][0] * innerScale, outer[j][1] * innerScale, halfZ];
    const b0: [number, number, number] = [outer[i][0] * innerScale, outer[i][1] * innerScale, -halfZ];
    const b1: [number, number, number] = [outer[j][0] * innerScale, outer[j][1] * innerScale, -halfZ];
    const o0: [number, number, number] = [outer[i][0], outer[i][1], 0];
    const o1: [number, number, number] = [outer[j][0], outer[j][1], 0];

    pushTri(topCenter, p0, p1);
    pushTri(botCenter, b1, b0);
    // Top bevel
    pushTri(p0, o0, o1);
    pushTri(p0, o1, p1);
    // Bottom bevel
    pushTri(b0, o1, o0);
    pushTri(b0, b1, o1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const SHARD_VERT = `
attribute vec4 aMeta;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vWorldPos;
varying vec4 vMeta;

void main() {
  vMeta = aMeta;
  vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vec4 mvPos = viewMatrix * worldPos;
  vViewPos = mvPos.xyz;
  mat3 normalMat = mat3(viewMatrix * modelMatrix * instanceMatrix);
  vNormalView = normalize(normalMat * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const SHARD_FRAG = `
uniform vec3 uShard;
uniform vec3 uAccent;
uniform float uChrome;
uniform float uLightMode;
uniform float uDof;
uniform float uGlow;

varying vec3 vNormalView;
varying vec3 vViewPos;
varying vec3 vWorldPos;
varying vec4 vMeta;

float lobe(vec3 r, vec3 d, float w) {
  return exp((dot(r, d) - 1.0) / (w * w));
}

void main() {
  float appear = vMeta.w;
  if (appear <= 0.005) discard;

  vec3 N = normalize(vNormalView);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(-vViewPos);
  vec3 R = reflect(-V, N);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.2);

  vec3 keyDir = normalize(vec3(-0.28, 0.72, 0.64));
  vec3 rimDir = normalize(vec3(0.78, 0.22, -0.58));
  vec3 leftDir = normalize(vec3(-0.86, 0.12, 0.50));

  float height = clamp(0.5 + vWorldPos.y * 0.45, 0.0, 1.0);
  vec3 tone = mix(uAccent, uShard, height);
  vec3 body = mix(tone, mix(uShard, uAccent, 0.5), vMeta.x * 0.35);

  float levelNorm = vMeta.z;
  float levelFade = mix(1.0, 0.22, levelNorm);
  float blurFactor = smoothstep(0.22, 1.0, levelNorm) * uDof;

  vec3 env = mix(body * 0.08, body * 0.22 + uAccent * 0.08, clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
  env += mix(body, vec3(1.0), 0.65) * lobe(R, keyDir, 0.38 + blurFactor * 0.2) * 2.2;
  env += mix(uAccent, vec3(1.0), 0.25) * lobe(R, rimDir, 0.34 + blurFactor * 0.2) * 2.0;
  env += vec3(1.0, 0.97, 1.0) * lobe(R, leftDir, 0.45) * 1.1;

  float bevelEdge = pow(1.0 - ndv, 1.45);
  vec3 edgeGlow = mix(mix(body, uAccent, 0.45), vec3(1.0), 0.42) * bevelEdge * (0.45 + uGlow * 0.55);

  vec3 color;
  float alpha;
  if (uLightMode > 0.5) {
    float diff = clamp(dot(N, keyDir) * 0.5 + 0.5, 0.0, 1.0);
    color = mix(body, vec3(1.0), 0.2) * (0.55 + 0.4 * diff) + env * fresnel * 0.5;
    alpha = clamp(0.32 + fresnel * 0.48, 0.0, 1.0);
  } else if (uChrome > 0.5) {
    color = env * mix(body, vec3(1.0), 0.55) * 0.95 + body * 0.04;
    alpha = 0.92;
  } else {
    color = env * fresnel * 0.85 + body * 0.16 + edgeGlow;
    alpha = clamp(0.28 + fresnel * 0.68 + bevelEdge * 0.18, 0.0, 0.96);
  }

  float haze = smoothstep(0.35, 1.0, levelNorm) * 0.65;
  vec3 hazeColor = mix(uShard, uAccent, 0.5) * 0.38;
  color = mix(color, hazeColor, haze * (1.0 - bevelEdge * 0.5));

  float flash = vMeta.y;
  color += mix(uAccent, vec3(1.0), 0.4) * flash * 0.8;
  alpha = clamp((alpha + flash * 0.35) * levelFade * (1.0 - blurFactor * 0.35) * appear, 0.0, 1.0);

  gl_FragColor = vec4(color, alpha);
}
`;

const MARKER_VERT = `
attribute vec4 aMarkerMeta;
varying vec2 vLocal;
varying vec4 vMeta;

void main() {
  vMeta = aMarkerMeta;
  vLocal = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const MARKER_FRAG = `
uniform vec3 uShard;
uniform vec3 uAccent;
uniform float uMarkerStyle;
uniform float uLightMode;

varying vec2 vLocal;
varying vec4 vMeta;

float bar(float value, float edge, float soft) {
  return clamp((edge - value) / soft + 0.5, 0.0, 1.0);
}

void main() {
  float fade = vMeta.x;
  if (fade <= 0.002) discard;
  float glow = vMeta.y;
  float bracket = vMeta.z;
  vec2 q = abs(vLocal);
  float soft = 0.18;
  float size = 0.42;
  float thick = 0.075;
  float cover = 0.0;

  if (uMarkerStyle < 0.5) {
    float across = bar(q.x, size, soft) * bar(q.y, thick, soft);
    float down = bar(q.y, size, soft) * bar(q.x, thick, soft);
    cover = max(across, down);
  } else {
    cover = bar(length(vLocal), 0.24, soft);
  }

  if (bracket > 0.005) {
    float edge = 0.86;
    float span = 0.38;
    float line = 0.055;
    float sides = bar(abs(q.x - edge), line, soft) * bar(edge - span - q.y, 0.0, soft) * bar(q.y - edge - line, 0.0, soft);
    float caps = bar(abs(q.y - edge), line, soft) * bar(edge - span - q.x, 0.0, soft) * bar(q.x - edge - line, 0.0, soft);
    cover = max(cover, max(sides, caps) * bracket * 0.9);
  }

  if (cover <= 0.002) discard;
  vec3 tint = mix(uShard, uAccent, 0.4);
  if (uLightMode > 0.5) {
    float ink = (1.0 - exp(-glow * 1.6)) * 0.8 * cover * fade;
    gl_FragColor = vec4(mix(tint, uAccent, 0.5) * 0.55, ink);
  } else {
    float light = cover * glow * fade;
    vec3 col = (1.0 - exp(-mix(tint, vec3(1.0), 0.42) * light * 1.8)) * 1.35;
    float a = clamp(max(max(col.r, col.g), col.b) * 0.88, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
}
`;

export function AeroShardsFallback({
  shardColor = '#896ABD',
  accentColor = '#A855F7',
  backgroundColor = 'transparent',
  lightMode = false,
  placement = 'full',
  material = 'glass',
  count = 1300,
  shardSize = 1,
  spread = 1,
  twist = 1,
  billow = 1,
  speed = 1,
  scale = 1,
  depthOfField = 0.75,
  glow = 0.35,
  vignette = 0.3,
  intro = true,
  mouseInteraction = true,
  mouseStrength = 0.6,
  markers = 'plus',
  pulseOnClick = true,
  holdToGather = true,
  parallax = 0.5,
  paused = false,
  dpr = 2,
  className = '',
  style,
  onError,
}: AeroShardsFallbackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const settings = {
    shard: parseColor(shardColor, [0.54, 0.42, 0.74]) ?? [0.54, 0.42, 0.74],
    accent: parseColor(accentColor, [0.66, 0.33, 0.97]) ?? [0.66, 0.33, 0.97],
    paper: parseColor(backgroundColor, null),
    lightMode,
    placement: Math.max(0, PLACEMENTS.indexOf(placement)),
    chrome: material === 'chrome',
    count: Math.round(clamp(count, 100, 6000)),
    shardSize: clamp(shardSize, 0.2, 4),
    spread: clamp(spread, 0, 3),
    twist: clamp(twist, 0, 3),
    billow: clamp(billow, 0, 3),
    speed: clamp(speed, 0, 4),
    scale: clamp(scale, 0.4, 2.5),
    depthOfField: clamp(depthOfField, 0, 1),
    glow: clamp(glow, 0, 2),
    vignette: clamp(vignette, 0, 1),
    intro,
    mouseInteraction,
    mouseStrength: clamp(mouseStrength, 0, 1),
    markerStyle: markers === 'plus' ? 0 : markers === 'dots' ? 1 : -1,
    pulseOnClick,
    holdToGather,
    parallax: clamp(parallax, 0, 1),
    paused,
    dpr: Math.max(0.5, dpr),
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'aero-shards-canvas';
    container.appendChild(canvas);

    let disposed = false;
    let raf = 0;
    const cleanups: (() => void)[] = [];

    let renderer: THREE.WebGLRenderer | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      renderer = null;
      ctx2d = canvas.getContext('2d');
      if (!ctx2d) {
        canvas.remove();
        onErrorRef.current?.(new Error('Neither WebGL nor 2D Canvas is available for AeroShardsFallback'));
        return undefined;
      }
    }

    const getSize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const ratio = Math.min(window.devicePixelRatio || 1, settingsRef.current.dpr);
      return { w, h, ratio };
    };

    const initialSize = getSize();
    if (renderer) {
      renderer.setPixelRatio(initialSize.ratio);
      renderer.setSize(initialSize.w, initialSize.h, false);
      renderer.sortObjects = false;
    } else if (ctx2d) {
      canvas.width = Math.round(initialSize.w * initialSize.ratio);
      canvas.height = Math.round(initialSize.h * initialSize.ratio);
    }

    // Three.js scene setup
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, initialSize.w / initialSize.h, 0.1, 40);
    camera.position.set(0, 0, CAMERA_Z);

    const updateCameraProjection = (w: number, h: number, scaleVal: number) => {
      const fovRad = 2 * Math.atan(1 / (CAMERA_Z * scaleVal));
      camera.fov = (fovRad * 180) / Math.PI;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    updateCameraProjection(initialSize.w, initialSize.h, settingsRef.current.scale);

    // Build instanced shards & markers for WebGL path
    const maxCapacity = Math.max(settingsRef.current.count, 1300);
    const shardGeo = buildCrystalShardGeometry();
    const shardMetaArr = new Float32Array(maxCapacity * 4);
    const shardMetaAttr = new THREE.InstancedBufferAttribute(shardMetaArr, 4);
    shardMetaAttr.setUsage(THREE.DynamicDrawUsage);
    shardGeo.setAttribute('aMeta', shardMetaAttr);

    const shardUniforms = {
      uShard: { value: new THREE.Vector3(...settingsRef.current.shard) },
      uAccent: { value: new THREE.Vector3(...settingsRef.current.accent) },
      uChrome: { value: settingsRef.current.chrome ? 1 : 0 },
      uLightMode: { value: settingsRef.current.lightMode ? 1 : 0 },
      uDof: { value: settingsRef.current.depthOfField },
      uGlow: { value: settingsRef.current.glow },
    };

    const shardMat = new THREE.ShaderMaterial({
      vertexShader: SHARD_VERT,
      fragmentShader: SHARD_FRAG,
      uniforms: shardUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, maxCapacity);
    shardMesh.frustumCulled = false;
    shardMesh.renderOrder = 1;
    scene.add(shardMesh);

    const maxMarkers = 768;
    const markerGeo = new THREE.PlaneGeometry(1, 1);
    const markerMetaArr = new Float32Array(maxMarkers * 4);
    const markerMetaAttr = new THREE.InstancedBufferAttribute(markerMetaArr, 4);
    markerMetaAttr.setUsage(THREE.DynamicDrawUsage);
    markerGeo.setAttribute('aMarkerMeta', markerMetaAttr);

    const markerUniforms = {
      uShard: { value: new THREE.Vector3(...settingsRef.current.shard) },
      uAccent: { value: new THREE.Vector3(...settingsRef.current.accent) },
      uMarkerStyle: { value: settingsRef.current.markerStyle },
      uLightMode: { value: settingsRef.current.lightMode ? 1 : 0 },
    };

    const markerMat = new THREE.ShaderMaterial({
      vertexShader: MARKER_VERT,
      fragmentShader: MARKER_FRAG,
      uniforms: markerUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const markerMesh = new THREE.InstancedMesh(markerGeo, markerMat, maxMarkers);
    markerMesh.frustumCulled = false;
    markerMesh.renderOrder = 0;
    scene.add(markerMesh);

    cleanups.push(() => {
      shardGeo.dispose();
      shardMat.dispose();
      markerGeo.dispose();
      markerMat.dispose();
      renderer?.dispose();
    });

    // Shared path & simulation state
    const paths = Array.from({ length: LEVELS }, () => ({
      position: new Float32Array(SAMPLES * 3),
      tangent: new Float32Array(SAMPLES * 3),
      across: new Float32Array(SAMPLES * 3),
      lift: new Float32Array(SAMPLES * 3),
      length: 1,
    }));
    const raw = new Float32Array((SAMPLES + 1) * 3);
    const lengths = new Float32Array(SAMPLES + 1);
    const pt: [number, number, number] = [0, 0, 0];
    let pathKey = '';

    const state = {
      visible: true,
      clock: 0,
      last: 0,
      travel: new Float64Array(LEVELS),
      roll: 0,
      twist: 0,
      drift: 0,
      introAt: -1,
      weights: PLACEMENTS.map((_, i): number => (i === settingsRef.current.placement ? 1 : 0)),
      weightVelocity: [0, 0, 0, 0],
      shards: createFallbackShards(settingsRef.current.count, 1337),
      order: [] as number[],
      pointer: [0.5, 0.5] as [number, number],
      inside: false,
      presence: 0,
      yaw: 0,
      pitch: 0,
      yawVelocity: 0,
      pitchVelocity: 0,
      pressAt: -1,
      pressPoint: null as [number, number] | null,
      holding: false,
      hold: 0,
      reach: 0,
      gatherCenter: [0, 0, 0] as [number, number, number],
      rings: [] as { x: number; y: number; age: number }[],
      markerDrift: 0,
      markerTarget: '',
      targets: new Map<string, number>(),
      viewW: initialSize.w,
      viewH: initialSize.h,
    };

    const buildPaths = (aspect: number) => {
      const closed = state.weights[3] > 0.999;
      const key = `${aspect.toFixed(4)}|${state.weights.map(w => w.toFixed(4)).join(',')}`;
      if (key === pathKey) return closed;
      pathKey = key;
      for (let level = 0; level < LEVELS; level += 1) {
        const path = paths[level];
        let total = 0;
        for (let i = 0; i <= SAMPLES; i += 1) {
          const s = i / SAMPLES;
          let x = 0;
          let y = 0;
          let z = 0;
          for (let k = 0; k < 4; k += 1) {
            const w = state.weights[k];
            if (w < 0.0001) continue;
            ribbonPoint(k, level, s, aspect, pt);
            x += pt[0] * w;
            y += pt[1] * w;
            z += pt[2] * w;
          }
          raw[i * 3] = x;
          raw[i * 3 + 1] = y;
          raw[i * 3 + 2] = z;
          if (i > 0) total += Math.hypot(x - raw[i * 3 - 3], y - raw[i * 3 - 2], z - raw[i * 3 - 1]);
          lengths[i] = total;
        }
        path.length = Math.max(total, 1e-3);
        let cursor = 0;
        for (let i = 0; i < SAMPLES; i += 1) {
          const want = (i / (SAMPLES - 1)) * total;
          while (cursor < SAMPLES - 1 && lengths[cursor + 1] < want) cursor += 1;
          const span = Math.max(lengths[cursor + 1] - lengths[cursor], 1e-6);
          const f = clamp((want - lengths[cursor]) / span, 0, 1);
          for (let c = 0; c < 3; c += 1) {
            path.position[i * 3 + c] = raw[cursor * 3 + c] + (raw[cursor * 3 + 3 + c] - raw[cursor * 3 + c]) * f;
          }
        }
        let px = 0;
        let py = 1;
        let pz = 0;
        for (let i = 0; i < SAMPLES; i += 1) {
          const a = Math.max(0, i - 1);
          const b = Math.min(SAMPLES - 1, i + 1);
          let tx = path.position[b * 3] - path.position[a * 3];
          let ty = path.position[b * 3 + 1] - path.position[a * 3 + 1];
          let tz = path.position[b * 3 + 2] - path.position[a * 3 + 2];
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx /= tl;
          ty /= tl;
          tz /= tl;
          if (i === 0) {
            px = -ty;
            py = tx;
            pz = 0;
          }
          const along = px * tx + py * ty + pz * tz;
          px -= tx * along;
          py -= ty * along;
          pz -= tz * along;
          const pl = Math.hypot(px, py, pz) || 1;
          px /= pl;
          py /= pl;
          pz /= pl;
          path.tangent[i * 3] = tx;
          path.tangent[i * 3 + 1] = ty;
          path.tangent[i * 3 + 2] = tz;
          path.across[i * 3] = px;
          path.across[i * 3 + 1] = py;
          path.across[i * 3 + 2] = pz;
          path.lift[i * 3] = ty * pz - tz * py;
          path.lift[i * 3 + 1] = tz * px - tx * pz;
          path.lift[i * 3 + 2] = tx * py - ty * px;
        }
      }
      return closed;
    };

    const cam = { eye: [0, 0, CAMERA_Z], forward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], focal: 1 };
    const updateCamera = (s: typeof settings) => {
      const cy = Math.cos(state.yaw);
      const sy = Math.sin(state.yaw);
      const cp = Math.cos(state.pitch);
      const sp = Math.sin(state.pitch);
      cam.eye[0] = sy * cp * CAMERA_Z;
      cam.eye[1] = sp * CAMERA_Z;
      cam.eye[2] = cy * cp * CAMERA_Z;
      cam.forward[0] = -sy * cp;
      cam.forward[1] = -sp;
      cam.forward[2] = -cy * cp;
      const rl = Math.hypot(cam.forward[2], cam.forward[0]) || 1;
      cam.right[0] = -cam.forward[2] / rl;
      cam.right[1] = 0;
      cam.right[2] = cam.forward[0] / rl;
      cam.up[0] = cam.right[1] * cam.forward[2] - cam.right[2] * cam.forward[1];
      cam.up[1] = cam.right[2] * cam.forward[0] - cam.right[0] * cam.forward[2];
      cam.up[2] = cam.right[0] * cam.forward[1] - cam.right[1] * cam.forward[0];
      cam.focal = state.viewH * 0.5 * CAMERA_Z * s.scale;

      camera.position.set(cam.eye[0], cam.eye[1], cam.eye[2]);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    };

    const ray = [0, 0, 1];
    const rayAt = (px: number, py: number) => {
      const x = (px - 0.5) * state.viewW;
      const y = (0.5 - py) * state.viewH;
      ray[0] = cam.forward[0] * cam.focal + cam.right[0] * x + cam.up[0] * y;
      ray[1] = cam.forward[1] * cam.focal + cam.right[1] * x + cam.up[1] * y;
      ray[2] = cam.forward[2] * cam.focal + cam.right[2] * x + cam.up[2] * y;
      const len = Math.hypot(ray[0], ray[1], ray[2]) || 1;
      ray[0] /= len;
      ray[1] /= len;
      ray[2] /= len;
      return ray;
    };

    const basisMat = new THREE.Matrix4();
    const scaleVec = new THREE.Vector3();
    const posVec = new THREE.Vector3();
    const markerPos = new THREE.Vector3();
    const markerScale = new THREE.Vector3();
    const markerQuat = new THREE.Quaternion();
    const markerMat4 = new THREE.Matrix4();
    const flat: [number, number] = [0, 0];

    const renderFrame = (s: typeof settings, dt: number, reduced: boolean) => {
      updateCamera(s);
      const aspect = state.viewW / Math.max(state.viewH, 1);
      const closed = buildPaths(aspect);
      const introOn = s.intro && !reduced;
      const introAge = state.introAt < 0 ? 0 : state.clock - state.introAt;
      const hover = s.mouseInteraction && !reduced ? state.presence * s.mouseStrength : 0;

      let rx = 0;
      let ry = 0;
      let rz = 0;
      if (hover > 0.001) {
        rayAt(state.pointer[0], state.pointer[1]);
        rx = ray[0];
        ry = ray[1];
        rz = ray[2];
      }

      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / Math.max(steps, 1);
      const halfHeight = state.viewH * 0.5;
      const rings = state.rings.map(ring => {
        const life = ring.age / RING_SECONDS;
        return {
          x: ring.x,
          y: ring.y,
          age: ring.age,
          strength: (1 - Math.exp(-ring.age / 0.06)) * (1 - life) * (1 - life),
        };
      });

      const screenOf = (x: number, y: number, z: number, out: [number, number]) => {
        const ex = x - cam.eye[0];
        const ey = y - cam.eye[1];
        const ez = z - cam.eye[2];
        const depth = Math.max(ex * cam.forward[0] + ey * cam.forward[1] + ez * cam.forward[2], 0.05);
        out[0] = ((ex * cam.right[0] + ey * cam.right[1] + ez * cam.right[2]) * cam.focal) / depth / halfHeight;
        out[1] = ((ex * cam.up[0] + ey * cam.up[1] + ez * cam.up[2]) * cam.focal) / depth / halfHeight;
        return depth;
      };

      const ringBand = (sx: number, sy: number, level: number) => {
        let total = 0;
        for (const ring of rings) {
          const radius = Math.max(0, ring.age - level * 0.07) * 2.3;
          const dist = Math.hypot(sx - ring.x, sy - ring.y);
          total += Math.exp(-((dist - radius) * (dist - radius)) / 0.012) * ring.strength;
        }
        return total;
      };

      const shards = state.shards;
      const twistWeight = Math.min(1, s.twist);

      for (let index = 0; index < shards.length; index += 1) {
        const shard = shards[index];
        const level = shard.level;
        const path = paths[level];
        let s0 = (shard.phase + state.travel[level]) % 1;
        let appear = 1;
        let introBank = 0;
        if (introOn) {
          const begin =
            level * 0.22 + Math.max(0, s0 - 0.1) * (INTRO_SECONDS - 1.0 - (LEVELS - 1) * 0.22) + shard.arrive * 0.15;
          const local = clamp((introAge - begin) / 0.9, 0, 1);
          appear = smoother(local);
          const glide = (1 - local) * (1 - local);
          s0 = closed ? s0 - glide * 0.06 : Math.max(0, s0 - glide * 0.06);
          introBank = glide * 0.9 * shard.sign;
        }
        shard.appear = appear;

        const f = (((s0 % 1) + 1) % 1) * (SAMPLES - 1);
        const i0 = Math.floor(f);
        const i1 = Math.min(i0 + 1, SAMPLES - 1);
        const t = f - i0;
        const at = (arr: Float32Array, c: number) => arr[i0 * 3 + c] + (arr[i1 * 3 + c] - arr[i0 * 3 + c]) * t;

        const cx = at(path.position, 0);
        const cy = at(path.position, 1);
        const cz = at(path.position, 2);
        const tx = at(path.tangent, 0);
        const ty = at(path.tangent, 1);
        const tz = at(path.tangent, 2);
        const ax0 = at(path.across, 0);
        const ay0 = at(path.across, 1);
        const az0 = at(path.across, 2);
        const lx0 = at(path.lift, 0);
        const ly0 = at(path.lift, 1);
        const lz0 = at(path.lift, 2);

        const angle = s.twist * (s0 * TAU * 0.6 + state.twist + level * 1.7);
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const ax = ax0 * ca + lx0 * sa;
        const ay = ay0 * ca + ly0 * sa;
        const az = az0 * ca + lz0 * sa;
        const bx = lx0 * ca - ax0 * sa;
        const by = ly0 * ca - ay0 * sa;
        const bz = lz0 * ca - az0 * sa;

        const depthScale = DEPTHS[level] / CAMERA_Z;
        const width =
          s.spread * (0.15 + 0.035 * DEPTHS[level]) * (0.8 + 0.3 * Math.sin(s0 * TAU * 1.3 + level * 0.8));
        const lane = shard.lane * width;
        const layer = shard.layer * 0.012 * depthScale;
        const taper = closed ? 1 : smoother(s0 / 0.12) * smoother((1 - s0) / 0.12);
        const billowVal =
          s.billow *
          0.16 *
          depthScale *
          Math.sin(s0 * TAU * 1.3 - state.drift * 0.5 + level * 1.1) *
          (0.4 + 0.6 * taper);
        const sway = s.billow * 0.06 * depthScale * Math.sin(s0 * TAU * 0.8 - state.drift * 0.35 + level * 2.4);
        const wobble = 0.009 * depthScale;
        const drift = state.drift;

        const hx =
          cx + lx0 * billowVal + ax0 * sway + ax * lane + bx * layer + Math.sin(drift * shard.rate[0] + shard.drift[0]) * wobble;
        const hy =
          cy + ly0 * billowVal + ay0 * sway + ay * lane + by * layer + Math.sin(drift * shard.rate[1] + shard.drift[1]) * wobble;
        const hz =
          cz + lz0 * billowVal + az0 * sway + az * lane + bz * layer + Math.sin(drift * shard.rate[2] + shard.drift[2]) * wobble;

        let fx = 0;
        let fy = 0;
        let fz = 0;
        let tiltTarget = 0;
        const px = hx + shard.offset[0];
        const py = hy + shard.offset[1];
        const pz = hz + shard.offset[2];

        if (hover > 0.001) {
          const ex = px - cam.eye[0];
          const ey = py - cam.eye[1];
          const ez = pz - cam.eye[2];
          const along = ex * rx + ey * ry + ez * rz;
          const qx = ex - rx * along;
          const qy = ey - ry * along;
          const qz = ez - rz * along;
          const gap = Math.hypot(qx, qy, qz);
          const reach = (0.24 * depthScale) / s.scale;
          const falloff = Math.exp(-(gap * gap) / (reach * reach));
          if (falloff > 0.002 && gap > 1e-5) {
            const nx = qx / gap;
            const ny = qy / gap;
            const nz = qz / gap;
            const sideways = (nx * tx + ny * ty + nz * tz) * 0.7;
            const strength = hover * falloff * 9 * depthScale;
            fx += (nx - tx * sideways) * strength;
            fy += (ny - ty * sideways) * strength;
            fz += (nz - tz * sideways) * strength;
            tiltTarget += hover * falloff * 1.1 * (nx * ax0 + ny * ay0 + nz * az0);
          }
        }

        if (state.hold > 0.001 && shard.joined) {
          const slot = shard.slot;
          const orbit = slot[0] + state.clock * (0.8 / (0.12 + slot[1])) * slot[3];
          const radius = slot[1] / s.scale;
          const gx = state.gatherCenter[0] + Math.cos(orbit) * radius;
          const gy = state.gatherCenter[1] + Math.sin(orbit) * radius * 0.75;
          const gz = state.gatherCenter[2] + Math.sin(orbit) * radius * 0.45 + slot[2] * 0.3;
          shard.gather += (state.hold - shard.gather) * (1 - Math.exp(-dt / 0.3));
          const pull = shard.gather * 30;
          fx += (gx - px) * pull;
          fy += (gy - py) * pull;
          fz += (gz - pz) * pull;
          tiltTarget += shard.gather * 0.6 * Math.sin(orbit);
        } else {
          shard.gather += (0 - shard.gather) * (1 - Math.exp(-dt / 0.2));
        }

        if (rings.length) {
          screenOf(px, py, pz, flat);
          for (const ring of rings) {
            const radius = Math.max(0, ring.age - level * 0.07) * 2.3;
            const dxr = flat[0] - ring.x;
            const dyr = flat[1] - ring.y;
            const dist = Math.hypot(dxr, dyr);
            const band = Math.exp(-((dist - radius) * (dist - radius)) / 0.012) * ring.strength;
            if (band > 0.01) {
              shard.flash = Math.max(shard.flash, band * 0.75);
              const outward = Math.max(dist, 0.05);
              const ux = (cam.right[0] * dxr + cam.up[0] * dyr) / outward;
              const uy = (cam.right[1] * dxr + cam.up[1] * dyr) / outward;
              const uz = (cam.right[2] * dxr + cam.up[2] * dyr) / outward;
              tiltTarget += band * 1.4 * (ux * ax0 + uy * ay0 + uz * az0);
              const push = (band * 2.2 * depthScale) / outward;
              fx += (cam.right[0] * dxr + cam.up[0] * dyr) * push;
              fy += (cam.right[1] * dxr + cam.up[1] * dyr) * push;
              fz += (cam.right[2] * dxr + cam.up[2] * dyr) * push;
            }
          }
        }

        const stiffness = 24 * (1 - shard.gather * 0.95);
        for (let step = 0; step < steps; step += 1) {
          shard.velocity[0] += (fx - stiffness * shard.offset[0] - 7.5 * shard.velocity[0]) * h;
          shard.velocity[1] += (fy - stiffness * shard.offset[1] - 7.5 * shard.velocity[1]) * h;
          shard.velocity[2] += (fz - stiffness * shard.offset[2] - 7.5 * shard.velocity[2]) * h;
          shard.offset[0] += shard.velocity[0] * h;
          shard.offset[1] += shard.velocity[1] * h;
          shard.offset[2] += shard.velocity[2] * h;
          shard.tiltVelocity += (90 * (tiltTarget - shard.tilt) - 15 * shard.tiltVelocity) * h;
          shard.tilt += shard.tiltVelocity * h;
        }
        shard.flash *= Math.exp(-dt / 0.45);

        const ox = hx + shard.offset[0];
        const oy = hy + shard.offset[1];
        const oz = hz + shard.offset[2];
        shard.position[0] = ox;
        shard.position[1] = oy;
        shard.position[2] = oz;

        let vx = cam.eye[0] - ox;
        let vy = cam.eye[1] - oy;
        let vz = cam.eye[2] - oz;
        const vl = Math.hypot(vx, vy, vz) || 1;
        vx /= vl;
        vy /= vl;
        vz /= vl;

        let dx = tx + shard.velocity[0] * 0.05;
        let dy = ty + shard.velocity[1] * 0.05;
        let dz = tz + shard.velocity[2] * 0.05;
        const facingPart = dx * vx + dy * vy + dz * vz;
        dx -= vx * facingPart;
        dy -= vy * facingPart;
        dz -= vz * facingPart;
        let dl = Math.hypot(dx, dy, dz);
        if (dl < 1e-4) {
          dx = cam.right[0];
          dy = cam.right[1];
          dz = cam.right[2];
          dl = 1;
        }
        dx /= dl;
        dy /= dl;
        dz /= dl;

        const wx = vy * dz - vz * dy;
        const wy = vz * dx - vx * dz;
        const wz = vx * dy - vy * dx;

        const yaw = shard.yaw + 0.05 * Math.sin(state.clock * shard.flutter[1] * 0.7 + shard.flutter[0]);
        const cyaw = Math.cos(yaw);
        const syaw = Math.sin(yaw);
        const kx = dx * cyaw + wx * syaw;
        const ky = dy * cyaw + wy * syaw;
        const kz = dz * cyaw + wz * syaw;
        const jx = wx * cyaw - dx * syaw;
        const jy = wy * cyaw - dy * syaw;
        const jz = wz * cyaw - dz * syaw;

        const wave =
          0.8 * twistWeight * Math.sin(angle) +
          0.3 * Math.sin(s0 * TAU * 1.6 - state.roll * 0.55 + level * 0.9 + shard.lane * 0.7);
        const flutter = 0.06 * Math.sin(state.clock * shard.flutter[1] + shard.flutter[0]);
        const bank = MAX_BANK * Math.tanh((wave + shard.bank + flutter + shard.tilt + introBank) / MAX_BANK);
        const cb = Math.cos(bank);
        const sb = Math.sin(bank);
        const mx = vx * cb + jx * sb;
        const my = vy * cb + jy * sb;
        const mz = vz * cb + jz * sb;

        const pitch = shard.pitch + 0.2 * Math.sin(s0 * TAU * 1.1 - state.roll * 0.4 + level * 2.1);
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const axisX = kx * cp + mx * sp;
        const axisY = ky * cp + my * sp;
        const axisZ = kz * cp + mz * sp;
        const nx = mx * cp - kx * sp;
        const ny = my * cp - ky * sp;
        const nz = mz * cp - kz * sp;
        // side = cross(normal, axis)
        const sx = ny * axisZ - nz * axisY;
        const sy = nz * axisX - nx * axisZ;
        const sz = nx * axisY - ny * axisX;

        const ex = ox - cam.eye[0];
        const ey = oy - cam.eye[1];
        const ez = oz - cam.eye[2];
        const viewDepth = ex * cam.forward[0] + ey * cam.forward[1] + ez * cam.forward[2];
        shard.depth = viewDepth + level * 100;

        const core = 1 - 0.45 * shard.lane * shard.lane;
        const size = 0.062 * s.shardSize * shard.size * GROWTH[level] * appear * Math.sqrt(taper) * core;

        basisMat.set(
          axisX, sx, nx, 0,
          axisY, sy, ny, 0,
          axisZ, sz, nz, 0,
          0, 0, 0, 1,
        );
        scaleVec.set(size, size * shard.aspect, size);
        basisMat.scale(scaleVec);
        posVec.set(ox, oy, oz);
        basisMat.setPosition(posVec);
        shard.matrix.copy(basisMat);
      }

      // Sort back-to-front by level & depth for clean glass alpha blending
      if (state.order.length !== shards.length) state.order = shards.map((_, i) => i);
      const order = state.order;
      order.sort((a, b) => shards[b].depth - shards[a].depth);

      // Compute markers
      let markerTotal = 0;
      const markerDrawList: { x: number; y: number; z: number; fade: number; glow: number; bracket: number; size: number }[] = [];
      if (s.markerStyle >= 0) {
        const pointerX = (state.pointer[0] - 0.5) * 2 * aspect;
        const pointerY = (0.5 - state.pointer[1]) * 2;
        const engaged = s.mouseInteraction && !reduced ? state.presence : 0;
        const previousTargets = state.targets;
        const nextTargets = new Map<string, number>();
        const targetEase = 1 - Math.exp(-dt / 0.12);
        let nearestKey = '';
        let nearestGap = 72;

        for (let level = LEVELS - 1; level >= 0; level -= 1) {
          const depth = DEPTHS[level];
          const depthScale = depth / CAMERA_Z;
          const spacing = 0.42 * Math.pow(depthScale, 0.55);
          const halfW = ((aspect * depth) / (CAMERA_Z * s.scale)) * 1.12 + spacing;
          const halfH = (depth / (CAMERA_Z * s.scale)) * 1.12 + spacing;
          const drift = state.markerDrift;
          const phase = MARKER_PHASES[level];
          const i0 = Math.floor((drift - halfW) / spacing - phase[0]);
          const i1 = Math.ceil((drift + halfW) / spacing - phase[0]);
          const j0 = Math.floor(-halfH / spacing - phase[1]);
          const j1 = Math.ceil(halfH / spacing - phase[1]);
          const band = s.spread * (0.15 + 0.035 * depth) * 1.4;
          const position = paths[level].position;

          for (let i = i0; i <= i1; i += 1) {
            for (let j = j0; j <= j1; j += 1) {
              if (latticeHash(level, i, j, 11) > 0.5) continue;
              const x = (i + phase[0]) * spacing - drift;
              const y = (j + phase[1]) * spacing;
              const z = CAMERA_Z - depth;
              const markerDepth = screenOf(x, y, z, flat);
              if (Math.abs(flat[0]) > aspect * 1.05 || Math.abs(flat[1]) > 1.05) continue;
              let best = Infinity;
              for (let k = 0; k < SAMPLES; k += 2) {
                const dx = x - position[k * 3];
                const dy = y - position[k * 3 + 1];
                const dz = z - position[k * 3 + 2];
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 < best) best = d2;
              }
              const near = Math.exp(-best / (band * band));
              const blinkSeed = latticeHash(level, i, j, 23);
              const blinkRate = latticeHash(level, i, j, 37);
              const blink =
                blinkSeed < 0.07 ? 0.5 + 0.5 * Math.sin(state.clock * (1.4 + blinkRate * 2.2) + blinkRate * 40) : 0;
              const pointerGap = Math.hypot(flat[0] - pointerX, flat[1] - pointerY) * halfHeight;
              const key = `${level}:${i}:${j}`;
              if (level <= 2 && engaged > 0.01 && pointerGap < nearestGap) {
                nearestGap = pointerGap;
                nearestKey = key;
              }
              const wanted = key === state.markerTarget ? engaged * (1 - smoother((pointerGap - 30) / 42)) : 0;
              const before = previousTargets.get(key) ?? 0;
              const target = before + (wanted - before) * targetEase;
              if (target > 0.002) nextTargets.set(key, target);
              const bracket = Math.max(smoother((blink - 0.55) / 0.4), target);
              let ring = 0;
              if (rings.length) ring = ringBand(flat[0], flat[1], level);
              let reveal = 1;
              if (introOn) {
                const across = clamp((flat[0] / aspect + 1) * 0.5, 0, 1);
                const begin = level * 0.22 + 0.35 + across * (INTRO_SECONDS - 1.3 - (LEVELS - 1) * 0.22);
                reveal = smoother((introAge - begin) / 0.5);
              }
              const fade = FADE[level] * (1 - smoother((markerDepth - 3) / 10) * 0.45) * reveal;
              if (fade < 0.002) continue;
              const glowVal = 0.42 + 0.5 * near + blink * 0.9 + target * 1.3 + ring * 2.5;
              const sizeScale = (1 + 0.15 * near + 0.3 * blink + 0.2 * target) * (depth / Math.max(cam.focal, 1)) * 10;
              markerDrawList.push({ x, y, z, fade, glow: glowVal, bracket, size: sizeScale });
              markerTotal += 1;
            }
          }
        }
        state.targets = nextTargets;
        state.markerTarget = nearestKey;
      }

      if (renderer) {
        shardUniforms.uShard.value.set(...s.shard);
        shardUniforms.uAccent.value.set(...s.accent);
        shardUniforms.uChrome.value = s.chrome ? 1 : 0;
        shardUniforms.uLightMode.value = s.lightMode ? 1 : 0;
        shardUniforms.uDof.value = s.depthOfField;
        shardUniforms.uGlow.value = s.glow;

        markerUniforms.uShard.value.set(...s.shard);
        markerUniforms.uAccent.value.set(...s.accent);
        markerUniforms.uMarkerStyle.value = s.markerStyle;
        markerUniforms.uLightMode.value = s.lightMode ? 1 : 0;

        const activeShards = Math.min(order.length, maxCapacity);
        shardMesh.count = activeShards;
        for (let slot = 0; slot < activeShards; slot += 1) {
          const shard = shards[order[slot]];
          shardMesh.setMatrixAt(slot, shard.matrix);
          shardMetaArr[slot * 4] = shard.tint;
          shardMetaArr[slot * 4 + 1] = shard.flash;
          shardMetaArr[slot * 4 + 2] = shard.level / (LEVELS - 1);
          shardMetaArr[slot * 4 + 3] = shard.appear;
        }
        shardMesh.instanceMatrix.needsUpdate = true;
        shardMetaAttr.needsUpdate = true;

        const activeMarkers = Math.min(markerTotal, maxMarkers);
        markerMesh.count = activeMarkers;
        markerQuat.copy(camera.quaternion);
        for (let i = 0; i < activeMarkers; i += 1) {
          const m = markerDrawList[i];
          markerPos.set(m.x, m.y, m.z);
          markerScale.set(m.size, m.size, 1);
          markerMat4.compose(markerPos, markerQuat, markerScale);
          markerMesh.setMatrixAt(i, markerMat4);
          markerMetaArr[i * 4] = m.fade;
          markerMetaArr[i * 4 + 1] = m.glow;
          markerMetaArr[i * 4 + 2] = m.bracket;
          markerMetaArr[i * 4 + 3] = 0;
        }
        markerMesh.instanceMatrix.needsUpdate = true;
        markerMetaAttr.needsUpdate = true;

        if (s.paper) {
          renderer.setClearColor(new THREE.Color(...s.paper), 1);
        } else {
          renderer.setClearColor(0x000000, 0);
        }
        renderer.render(scene, camera);
      } else if (ctx2d) {
        // 2D Canvas 3D-projected fallback when even WebGL is unavailable
        const cw = canvas.width;
        const ch = canvas.height;
        ctx2d.clearRect(0, 0, cw, ch);
        if (s.paper) {
          ctx2d.fillStyle = `rgb(${Math.round(s.paper[0] * 255)}, ${Math.round(s.paper[1] * 255)}, ${Math.round(s.paper[2] * 255)})`;
          ctx2d.fillRect(0, 0, cw, ch);
        }
        const scalePx = cw / Math.max(state.viewW, 1);
        const focalPx = cam.focal * scalePx;

        // Markers
        for (const m of markerDrawList) {
          const ex = m.x - cam.eye[0];
          const ey = m.y - cam.eye[1];
          const ez = m.z - cam.eye[2];
          const d = Math.max(ex * cam.forward[0] + ey * cam.forward[1] + ez * cam.forward[2], 0.1);
          const sx = cw * 0.5 + ((ex * cam.right[0] + ey * cam.right[1] + ez * cam.right[2]) * focalPx) / d;
          const sy = ch * 0.5 - ((ex * cam.up[0] + ey * cam.up[1] + ez * cam.up[2]) * focalPx) / d;
          const r = 4 * scalePx;
          ctx2d.strokeStyle = `rgba(216, 190, 255, ${clamp(m.fade * m.glow * 0.55, 0, 0.85)})`;
          ctx2d.lineWidth = Math.max(1, 1.2 * scalePx);
          ctx2d.beginPath();
          if (s.markerStyle === 0) {
            ctx2d.moveTo(sx - r, sy);
            ctx2d.lineTo(sx + r, sy);
            ctx2d.moveTo(sx, sy - r);
            ctx2d.lineTo(sx, sy + r);
          } else {
            ctx2d.arc(sx, sy, r * 0.4, 0, TAU);
          }
          ctx2d.stroke();
        }

        // Shards
        for (let slot = 0; slot < order.length; slot += 1) {
          const shard = shards[order[slot]];
          if (shard.appear <= 0.01) continue;
          const [ox, oy, oz] = shard.position;
          const ex = ox - cam.eye[0];
          const ey = oy - cam.eye[1];
          const ez = oz - cam.eye[2];
          const d = Math.max(ex * cam.forward[0] + ey * cam.forward[1] + ez * cam.forward[2], 0.1);
          const sx = cw * 0.5 + ((ex * cam.right[0] + ey * cam.right[1] + ez * cam.right[2]) * focalPx) / d;
          const sy = ch * 0.5 - ((ex * cam.up[0] + ey * cam.up[1] + ez * cam.up[2]) * focalPx) / d;
          const m = shard.matrix.elements;
          const pxSize = Math.hypot(m[0], m[1], m[2]) * (focalPx / d);
          const levelFade = FADE[shard.level] * shard.appear;
          const rCol = Math.round((s.shard[0] * (1 - shard.tint * 0.4) + s.accent[0] * shard.tint * 0.4) * 255);
          const gCol = Math.round((s.shard[1] * (1 - shard.tint * 0.4) + s.accent[1] * shard.tint * 0.4) * 255);
          const bCol = Math.round((s.shard[2] * (1 - shard.tint * 0.4) + s.accent[2] * shard.tint * 0.4) * 255);
          ctx2d.save();
          ctx2d.translate(sx, sy);
          ctx2d.rotate(Math.atan2(-m[1], m[0]));
          ctx2d.beginPath();
          ctx2d.moveTo(pxSize, 0);
          ctx2d.lineTo(-pxSize * 0.2, pxSize * 0.34);
          ctx2d.lineTo(-pxSize * 0.85, pxSize * 0.06);
          ctx2d.lineTo(-pxSize * 0.2, -pxSize * 0.32);
          ctx2d.closePath();
          ctx2d.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${clamp(levelFade * 0.35, 0.03, 0.7)})`;
          ctx2d.strokeStyle = `rgba(225, 200, 255, ${clamp(levelFade * 0.65 + shard.flash * 0.3, 0.05, 0.9)})`;
          ctx2d.lineWidth = Math.max(0.8, 1.1 * scalePx);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.restore();
        }
      }
    };

    const handleResize = () => {
      const next = getSize();
      if (next.w === state.viewW && next.h === state.viewH) return;
      state.viewW = next.w;
      state.viewH = next.h;
      if (renderer) {
        renderer.setPixelRatio(next.ratio);
        renderer.setSize(next.w, next.h, false);
      } else if (ctx2d) {
        canvas.width = Math.round(next.w * next.ratio);
        canvas.height = Math.round(next.h * next.ratio);
      }
      updateCameraProjection(next.w, next.h, settingsRef.current.scale);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    cleanups.push(() => resizeObserver.disconnect());

    const visibilityObserver = new IntersectionObserver(entries => {
      state.visible = entries.some(entry => entry.isIntersecting);
    });
    visibilityObserver.observe(container);
    cleanups.push(() => visibilityObserver.disconnect());

    const localPointer = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      return {
        point: [
          (event.clientX - rect.left) / Math.max(rect.width, 1),
          (event.clientY - rect.top) / Math.max(rect.height, 1),
        ] as [number, number],
        inside:
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom,
      };
    };

    const onMove = (event: PointerEvent) => {
      const hit = localPointer(event);
      state.inside = hit.inside;
      if (hit.inside) state.pointer = hit.point;
    };

    const onLeave = () => {
      state.inside = false;
    };

    const onDown = (event: PointerEvent) => {
      const s = settingsRef.current;
      if (event.button !== 0 || prefersReduced() || !s.mouseInteraction) return;
      if (
        event.target instanceof Element &&
        event.target.closest('a, button, input, textarea, select, label, [role="button"]')
      ) {
        return;
      }
      const hit = localPointer(event);
      if (!hit.inside) return;
      state.pointer = hit.point;
      state.pressAt = state.clock;
      state.pressPoint = hit.point;
    };

    const onUp = () => {
      const s = settingsRef.current;
      if (state.pressAt < 0) return;
      if (!state.holding && s.pulseOnClick && state.pressPoint) {
        const aspect = state.viewW / Math.max(state.viewH, 1);
        state.rings.push({
          x: (state.pressPoint[0] * 2 - 1) * aspect,
          y: 1 - state.pressPoint[1] * 2,
          age: 0,
        });
        if (state.rings.length > MAX_RINGS) state.rings.shift();
      }
      if (state.holding) {
        for (const shard of state.shards) {
          if (shard.joined) shard.tiltVelocity += 9 * shard.sign;
        }
      }
      state.pressAt = -1;
      state.holding = false;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.documentElement.addEventListener('pointerleave', onLeave);
    cleanups.push(() => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    });

    const tick = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      if (!state.visible || document.hidden) {
        state.last = now;
        return;
      }
      const s = settingsRef.current;
      const dt = state.last ? Math.min((now - state.last) / 1000, 0.05) : 0;
      state.last = now;
      const reduced = prefersReduced();
      state.clock += dt;
      if (state.introAt < 0) state.introAt = state.clock;
      if (state.shards.length !== s.count) {
        state.shards = createFallbackShards(Math.min(s.count, maxCapacity), 1337);
        state.order = [];
      }

      const moving = !s.paused && !reduced;
      if (moving) {
        for (let level = 0; level < LEVELS; level += 1) {
          state.travel[level] = (state.travel[level] + (dt * s.speed * 0.09) / paths[level].length) % 1;
        }
        state.roll += dt * s.speed * 1.0;
        state.twist += dt * s.speed * 0.08;
        state.drift += dt * s.speed;
      }

      const goal: number[] = PLACEMENTS.map((_, i) => (i === s.placement ? 1 : 0));
      let settling = false;
      const decay = Math.exp(-4 * dt);
      for (let i = 0; i < 4; i += 1) {
        const offset = state.weights[i] - goal[i];
        const momentum = state.weightVelocity[i] + 4 * offset;
        state.weights[i] = goal[i] + (offset + momentum * dt) * decay;
        state.weightVelocity[i] = (state.weightVelocity[i] - 4 * momentum * dt) * decay;
        if (Math.abs(state.weights[i] - goal[i]) > 0.0005) settling = true;
      }
      if (!settling) {
        state.weights = goal;
        state.weightVelocity = [0, 0, 0, 0];
      }

      const engaged = s.mouseInteraction && state.inside && !reduced;
      state.presence += ((engaged ? 1 : 0) - state.presence) * (1 - Math.exp(-dt / 0.25));
      const lean = engaged ? s.parallax : 0;
      const targetYaw = (state.pointer[0] - 0.5) * lean * 0.14;
      const targetPitch = (state.pointer[1] - 0.5) * lean * 0.08;
      state.yawVelocity += (38 * (targetYaw - state.yaw) - 11 * state.yawVelocity) * dt;
      state.pitchVelocity += (38 * (targetPitch - state.pitch) - 11 * state.pitchVelocity) * dt;
      state.yaw += state.yawVelocity * dt;
      state.pitch += state.pitchVelocity * dt;

      if (
        state.pressAt >= 0 &&
        state.pressPoint &&
        s.holdToGather &&
        !reduced &&
        state.clock - state.pressAt > 0.18
      ) {
        if (!state.holding) {
          state.holding = true;
          updateCamera(s);
          rayAt(state.pressPoint[0], state.pressPoint[1]);
          const travelTo =
            FOCUS / Math.max(ray[0] * cam.forward[0] + ray[1] * cam.forward[1] + ray[2] * cam.forward[2], 0.2);
          state.gatherCenter = [
            cam.eye[0] + ray[0] * travelTo,
            cam.eye[1] + ray[1] * travelTo,
            cam.eye[2] + ray[2] * travelTo,
          ];
          state.reach = 0;
        }
        state.hold = Math.min(1, state.hold + dt / 0.5);
        state.reach = Math.min(state.reach + dt * 0.5, 0.55);
        const reach = (0.22 + state.reach) / s.scale;
        for (const shard of state.shards) {
          if (shard.joined || shard.level > 2) continue;
          const gx = shard.position[0] - state.gatherCenter[0];
          const gy = shard.position[1] - state.gatherCenter[1];
          if (gx * gx + gy * gy < reach * reach) shard.joined = true;
        }
      } else if (state.hold > 0) {
        state.hold = Math.max(0, state.hold - dt / 0.3);
        if (state.hold === 0) {
          for (const shard of state.shards) shard.joined = false;
        }
      }

      for (const ring of state.rings) ring.age += dt;
      state.rings = state.rings.filter(ring => ring.age < RING_SECONDS);
      if (moving) state.markerDrift += dt * s.speed * 0.045;

      handleResize();
      renderFrame(s, dt, reduced);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanups.forEach(cleanup => cleanup());
      canvas.remove();
    };
  }, []);

  const vignettePct = Math.round(clamp(vignette, 0, 1) * 35);
  return (
    <div ref={containerRef} className={['aero-shards', className].filter(Boolean).join(' ')} style={style}>
      {vignette > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background: `radial-gradient(ellipse at center, transparent ${100 - vignettePct * 2}%, rgba(6, 7, 10, 0.78) 100%)`,
          }}
        />
      )}
    </div>
  );
}

export default AeroShardsFallback;
