import { useEffect, useRef, type FC } from 'react';

export interface NetherGhastStageProps {
  className?: string;
  inspecting?: boolean;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
}

interface RenderQuad {
  points: readonly [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  depth: number;
  fillStyle: string;
  strokeStyle?: string;
  lineWidth?: number;
  gradient?: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    topColor: string;
    bottomColor: string;
  };
}

type ParticleKind = 'ash' | 'ember';

interface NetherParticle {
  x: number;
  y: number;
  size: number;
  vxBase: number;
  vyBase: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alphaBase: number;
  toneMix: number;
  kind: ParticleKind;
}

interface GhastPose {
  centerX: number;
  centerY: number;
  bodySize: number;
  pitch: number;
  yaw: number;
  roll: number;
  vxNorm: number;
  flare: number;
}

const DESKTOP_PARTICLE_COUNT = 54;
const MOBILE_PARTICLE_COUNT = 26;
const MOBILE_BREAKPOINT_PX = 768;

// Ghast figure-8 + flare cadence
const FLARE_CYCLE_SEC = 7.4;
const STATIC_REDUCED_MOTION_TIME = 1.35;

// 3x3 Minecraft Ghast tentacle grid offsets (normalized to bodySize) and relative lengths
const TENTACLE_GRID: ReadonlyArray<{
  gx: number;
  gz: number;
  lengthScale: number;
  phaseOffset: number;
}> = [
  { gx: -0.31, gz: -0.31, lengthScale: 0.92, phaseOffset: 0.0 },
  { gx: 0.0, gz: -0.31, lengthScale: 1.08, phaseOffset: 0.75 },
  { gx: 0.31, gz: -0.31, lengthScale: 0.88, phaseOffset: 1.5 },
  { gx: -0.31, gz: 0.0, lengthScale: 1.04, phaseOffset: 2.15 },
  { gx: 0.0, gz: 0.0, lengthScale: 1.18, phaseOffset: 2.9 },
  { gx: 0.31, gz: 0.0, lengthScale: 0.96, phaseOffset: 3.65 },
  { gx: -0.31, gz: 0.31, lengthScale: 0.86, phaseOffset: 4.35 },
  { gx: 0.0, gz: 0.31, lengthScale: 1.02, phaseOffset: 5.1 },
  { gx: 0.31, gz: 0.31, lengthScale: 0.9, phaseOffset: 5.85 },
];

// Subtle 16x16 Minecraft Ghast surface mottling blocks (u, v, w, h, shade)
const GHAST_PANEL_PATCHES: ReadonlyArray<readonly [number, number, number, number, string]> = [
  [1, 1, 3, 2, 'rgba(203, 213, 225, 0.34)'],
  [11, 2, 4, 2, 'rgba(148, 163, 184, 0.22)'],
  [6, 1, 3, 2, 'rgba(241, 245, 249, 0.28)'],
  [1, 12, 3, 3, 'rgba(253, 186, 116, 0.25)'],
  [12, 12, 3, 3, 'rgba(253, 186, 116, 0.25)'],
  [6, 13, 4, 2, 'rgba(251, 146, 60, 0.22)'],
];

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Smooth periodic flare envelope [0..1] that aligns the Ghast's ember-orange
 * eye/mouth ignition with rising magma spark surges.
 */
function computeFlareIntensity(timeSec: number): number {
  const cyclePos = (timeSec % FLARE_CYCLE_SEC) / FLARE_CYCLE_SEC;
  if (cyclePos < 0.52 || cyclePos > 0.88) {
    return 0;
  }
  const rise = smoothstep(0.52, 0.64, cyclePos);
  const fall = 1 - smoothstep(0.74, 0.88, cyclePos);
  return clamp(rise * fall, 0, 1);
}

function rotateVec3(v: Vec3, pitch: number, yaw: number, roll: number): Vec3 {
  // Roll around Z
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const rx = v.x * cr - v.y * sr;
  const ry = v.x * sr + v.y * cr;
  const rz = v.z;

  // Pitch around X
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const py = ry * cp - rz * sp;
  const pz = ry * sp + rz * cp;
  const px = rx;

  // Yaw around Y
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return {
    x: px * cy + pz * sy,
    y: py,
    z: -px * sy + pz * cy,
  };
}

function projectPoint(
  v: Vec3,
  originX: number,
  originY: number,
  focalLength: number,
): ProjectedPoint {
  const cameraDist = focalLength;
  const denom = Math.max(80, cameraDist - v.z);
  const scale = cameraDist / denom;
  return {
    x: originX + v.x * scale,
    y: originY + v.y * scale,
    z: v.z,
  };
}

function transformAndProject(
  local: Vec3,
  offset: Vec3,
  pitch: number,
  yaw: number,
  roll: number,
  originX: number,
  originY: number,
  focalLength: number,
): ProjectedPoint {
  const rotated = rotateVec3(
    { x: local.x + offset.x, y: local.y + offset.y, z: local.z + offset.z },
    pitch,
    yaw,
    roll,
  );
  return projectPoint(rotated, originX, originY, focalLength);
}

/**
 * Computes signed 2D area to cull backfaces (positive = front-facing in screen space).
 */
function isFrontFacing(
  p0: ProjectedPoint,
  p1: ProjectedPoint,
  p2: ProjectedPoint,
): boolean {
  const ax = p1.x - p0.x;
  const ay = p1.y - p0.y;
  const bx = p2.x - p0.x;
  const by = p2.y - p0.y;
  return ax * by - ay * bx > 0;
}

function appendCuboidQuads(
  quads: RenderQuad[],
  halfW: number,
  halfH: number,
  halfD: number,
  offset: Vec3,
  bodyPitch: number,
  bodyYaw: number,
  bodyRoll: number,
  localPitch: number,
  localRoll: number,
  originX: number,
  originY: number,
  focalLength: number,
  flare: number,
  isTentacle: boolean,
): void {
  const rawCorners: readonly Vec3[] = [
    { x: -halfW, y: -halfH, z: halfD }, // 0: front-top-left
    { x: halfW, y: -halfH, z: halfD }, // 1: front-top-right
    { x: halfW, y: halfH, z: halfD }, // 2: front-bottom-right
    { x: -halfW, y: halfH, z: halfD }, // 3: front-bottom-left
    { x: -halfW, y: -halfH, z: -halfD }, // 4: back-top-left
    { x: halfW, y: -halfH, z: -halfD }, // 5: back-top-right
    { x: halfW, y: halfH, z: -halfD }, // 6: back-bottom-right
    { x: -halfW, y: halfH, z: -halfD }, // 7: back-bottom-left
  ];

  const projected: ProjectedPoint[] = new Array(8);
  for (let i = 0; i < 8; i += 1) {
    const localRotated =
      localPitch !== 0 || localRoll !== 0
        ? rotateVec3(rawCorners[i], localPitch, 0, localRoll)
        : rawCorners[i];
    projected[i] = transformAndProject(
      localRotated,
      offset,
      bodyPitch,
      bodyYaw,
      bodyRoll,
      originX,
      originY,
      focalLength,
    );
  }

  // Face winding in screen coordinates (y-down) so front-facing normals point toward camera
  const faces: ReadonlyArray<{
    idx: readonly [number, number, number, number];
    fill: string;
    topGrad?: string;
    bottomGrad?: string;
  }> = isTentacle
    ? [
        {
          idx: [0, 1, 2, 3],
          fill: '#CBD5E1',
          topGrad: '#CBD5E1',
          bottomGrad: flare > 0.1 ? '#FB923C' : '#FDBA74',
        },
        {
          idx: [5, 4, 7, 6],
          fill: '#94A3B8',
          topGrad: '#94A3B8',
          bottomGrad: '#EA8C55',
        },
        {
          idx: [4, 0, 3, 7],
          fill: '#B8C4D4',
          topGrad: '#B8C4D4',
          bottomGrad: '#FDBA74',
        },
        {
          idx: [1, 5, 6, 2],
          fill: '#A7B4C6',
          topGrad: '#A7B4C6',
          bottomGrad: '#FDBA74',
        },
        { idx: [4, 5, 1, 0], fill: '#E2E8F0' },
        { idx: [3, 2, 6, 7], fill: flare > 0.25 ? '#FB923C' : '#FDBA74' },
      ]
    : [
        // Front face: pale ash-white #E2E8F0 top shaded down to warm #FDBA74 lava underlight
        {
          idx: [0, 1, 2, 3],
          fill: '#E2E8F0',
          topGrad: '#E2E8F0',
          bottomGrad: flare > 0.15 ? '#FDBA74' : '#F6C28B',
        },
        // Back face
        {
          idx: [5, 4, 7, 6],
          fill: '#94A3B8',
          topGrad: '#94A3B8',
          bottomGrad: '#D9824C',
        },
        // Left side face
        {
          idx: [4, 0, 3, 7],
          fill: '#CBD5E1',
          topGrad: '#CBD5E1',
          bottomGrad: '#FDBA74',
        },
        // Right side face
        {
          idx: [1, 5, 6, 2],
          fill: '#B8C4D4',
          topGrad: '#B8C4D4',
          bottomGrad: '#F5A665',
        },
        // Top face (cool pale ash-white)
        { idx: [4, 5, 1, 0], fill: '#EDF2F7' },
        // Bottom face (warmly lit by magma below)
        {
          idx: [3, 2, 6, 7],
          fill: '#FDBA74',
          topGrad: '#FDBA74',
          bottomGrad: flare > 0.15 ? '#FB923C' : '#EA7C44',
        },
      ];

  for (let f = 0; f < faces.length; f += 1) {
    const face = faces[f];
    const p0 = projected[face.idx[0]];
    const p1 = projected[face.idx[1]];
    const p2 = projected[face.idx[2]];
    const p3 = projected[face.idx[3]];

    if (!isFrontFacing(p0, p1, p2)) continue;

    const depth = (p0.z + p1.z + p2.z + p3.z) * 0.25;
    const quad: RenderQuad = {
      points: [p0, p1, p2, p3],
      depth,
      fillStyle: face.fill,
      strokeStyle: isTentacle
        ? 'rgba(30, 9, 11, 0.22)'
        : 'rgba(69, 18, 11, 0.24)',
      lineWidth: isTentacle ? 0.75 : 1,
    };

    if (face.topGrad && face.bottomGrad) {
      quad.gradient = {
        x0: (p0.x + p1.x) * 0.5,
        y0: (p0.y + p1.y) * 0.5,
        x1: (p2.x + p3.x) * 0.5,
        y1: (p2.y + p3.y) * 0.5,
        topColor: face.topGrad,
        bottomColor: face.bottomGrad,
      };
    }

    quads.push(quad);
  }
}

function drawQuad(ctx: CanvasRenderingContext2D, quad: RenderQuad): void {
  const [p0, p1, p2, p3] = quad.points;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();

  if (quad.gradient) {
    const g = ctx.createLinearGradient(
      quad.gradient.x0,
      quad.gradient.y0,
      quad.gradient.x1,
      quad.gradient.y1,
    );
    g.addColorStop(0, quad.gradient.topColor);
    g.addColorStop(1, quad.gradient.bottomColor);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = quad.fillStyle;
  }

  ctx.fill();
  if (quad.strokeStyle && quad.lineWidth) {
    ctx.strokeStyle = quad.strokeStyle;
    ctx.lineWidth = quad.lineWidth;
    ctx.stroke();
  }
}

function drawFrontPixelRect(
  ctx: CanvasRenderingContext2D,
  u: number,
  v: number,
  w: number,
  h: number,
  half: number,
  pose: GhastPose,
  focalLength: number,
  fillStyle: string,
): void {
  const unit = (half * 2) / 16;
  const x0 = -half + u * unit;
  const x1 = -half + (u + w) * unit;
  const y0 = -half + v * unit;
  const y1 = -half + (v + h) * unit;
  const z = half + 0.35;

  const p0 = transformAndProject(
    { x: x0, y: y0, z },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const p1 = transformAndProject(
    { x: x1, y: y0, z },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const p2 = transformAndProject(
    { x: x1, y: y1, z },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const p3 = transformAndProject(
    { x: x0, y: y1, z },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );

  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function drawGhastFaceDetails(
  ctx: CanvasRenderingContext2D,
  pose: GhastPose,
  focalLength: number,
): void {
  const half = pose.bodySize * 0.5;

  // Verify front face is visible before projecting face pixels
  const tl = transformAndProject(
    { x: -half, y: -half, z: half },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const tr = transformAndProject(
    { x: half, y: -half, z: half },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const br = transformAndProject(
    { x: half, y: half, z: half },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  if (!isFrontFacing(tl, tr, br)) return;

  // Subtle Minecraft ash-block texture patches
  for (let i = 0; i < GHAST_PANEL_PATCHES.length; i += 1) {
    const [u, v, w, h, shade] = GHAST_PANEL_PATCHES[i];
    drawFrontPixelRect(ctx, u, v, w, h, half, pose, focalLength, shade);
  }

  // Pale slate tear streaks under the eyes
  drawFrontPixelRect(ctx, 2, 7, 1, 2, half, pose, focalLength, 'rgba(148, 163, 184, 0.72)');
  drawFrontPixelRect(ctx, 3, 7, 1, 1, half, pose, focalLength, 'rgba(148, 163, 184, 0.45)');
  drawFrontPixelRect(ctx, 13, 7, 1, 2, half, pose, focalLength, 'rgba(148, 163, 184, 0.72)');
  drawFrontPixelRect(ctx, 12, 7, 1, 1, half, pose, focalLength, 'rgba(148, 163, 184, 0.45)');

  const flare = pose.flare;
  if (flare <= 0.08) {
    // Closed / sad dark pixel eyes & mouth
    const darkPixel = '#1E1B24';
    // Left sad slit eye
    drawFrontPixelRect(ctx, 2, 6, 3, 1, half, pose, focalLength, darkPixel);
    drawFrontPixelRect(ctx, 2, 7, 1, 0.65, half, pose, focalLength, darkPixel);
    // Right sad slit eye
    drawFrontPixelRect(ctx, 11, 6, 3, 1, half, pose, focalLength, darkPixel);
    drawFrontPixelRect(ctx, 13, 7, 1, 0.65, half, pose, focalLength, darkPixel);
    // Sad closed mouth
    drawFrontPixelRect(ctx, 6, 10, 4, 1, half, pose, focalLength, darkPixel);
    drawFrontPixelRect(ctx, 5, 11, 1, 0.75, half, pose, focalLength, darkPixel);
    drawFrontPixelRect(ctx, 10, 11, 1, 0.75, half, pose, focalLength, darkPixel);
    return;
  }

  // Ember-orange flare halo around the face center
  const faceCenter = transformAndProject(
    { x: 0, y: pose.bodySize * 0.04, z: half + 1 },
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    pose.centerX,
    pose.centerY,
    focalLength,
  );
  const glowRadius = pose.bodySize * (0.72 + flare * 0.45);
  const glow = ctx.createRadialGradient(
    faceCenter.x,
    faceCenter.y,
    pose.bodySize * 0.08,
    faceCenter.x,
    faceCenter.y,
    glowRadius,
  );
  glow.addColorStop(0, `rgba(251, 146, 60, ${(0.36 * flare).toFixed(3)})`);
  glow.addColorStop(0.55, `rgba(251, 146, 60, ${(0.14 * flare).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(faceCenter.x, faceCenter.y, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  // Flaring eyes & open mouth (#FB923C outer + #FDBA74 hot core)
  const emberOuter = '#FB923C';
  const emberCore = `rgba(253, 186, 116, ${clamp(flare * 1.15, 0, 1).toFixed(3)})`;
  const eyeOpenH = lerp(1, 2.3, flare);

  // Left eye flare
  drawFrontPixelRect(ctx, 2, 5.4, 3, eyeOpenH, half, pose, focalLength, emberOuter);
  drawFrontPixelRect(ctx, 2.6, 5.9, 1.8, eyeOpenH * 0.52, half, pose, focalLength, emberCore);

  // Right eye flare
  drawFrontPixelRect(ctx, 11, 5.4, 3, eyeOpenH, half, pose, focalLength, emberOuter);
  drawFrontPixelRect(ctx, 11.6, 5.9, 1.8, eyeOpenH * 0.52, half, pose, focalLength, emberCore);

  // Open mouth flare
  const mouthOpenH = lerp(1, 2.8, flare);
  drawFrontPixelRect(ctx, 6, 9.4, 4, mouthOpenH, half, pose, focalLength, emberOuter);
  drawFrontPixelRect(ctx, 6.7, 10.0, 2.6, mouthOpenH * 0.55, half, pose, focalLength, emberCore);
}

function drawGhast(
  ctx: CanvasRenderingContext2D,
  pose: GhastPose,
  timeSec: number,
  focalLength: number,
): void {
  const half = pose.bodySize * 0.5;
  const quads: RenderQuad[] = [];

  // Subtle ambient lava underglow aura behind the Ghast
  const auraRadius = pose.bodySize * (1.28 + pose.flare * 0.25);
  const aura = ctx.createRadialGradient(
    pose.centerX,
    pose.centerY + pose.bodySize * 0.28,
    pose.bodySize * 0.2,
    pose.centerX,
    pose.centerY + pose.bodySize * 0.28,
    auraRadius,
  );
  aura.addColorStop(0, `rgba(253, 186, 116, ${(0.11 + pose.flare * 0.14).toFixed(3)})`);
  aura.addColorStop(0.55, `rgba(251, 146, 60, ${(0.06 + pose.flare * 0.08).toFixed(3)})`);
  aura.addColorStop(1, 'rgba(69, 18, 11, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(pose.centerX, pose.centerY + pose.bodySize * 0.28, auraRadius, 0, Math.PI * 2);
  ctx.fill();

  // Main cubic Ghast body
  appendCuboidQuads(
    quads,
    half,
    half,
    half,
    { x: 0, y: 0, z: 0 },
    pose.pitch,
    pose.yaw,
    pose.roll,
    0,
    0,
    pose.centerX,
    pose.centerY,
    focalLength,
    pose.flare,
    false,
  );

  // 9 hanging articulated blocky tentacles (3x3 grid), swaying in phase offset behind travel vector
  const segHalfW = pose.bodySize * 0.072;
  const segCount = 3;

  for (let i = 0; i < TENTACLE_GRID.length; i += 1) {
    const tSpec = TENTACLE_GRID[i];
    const segLen = pose.bodySize * 0.23 * tSpec.lengthScale;
    const segHalfH = segLen * 0.5;

    let curX = tSpec.gx * pose.bodySize;
    let curY = half - segHalfH * 0.15;
    let curZ = tSpec.gz * pose.bodySize;

    for (let s = 0; s < segCount; s += 1) {
      const wave = Math.sin(timeSec * 2.25 + tSpec.phaseOffset - s * 0.72);
      const secondaryWave = Math.cos(timeSec * 1.45 + tSpec.phaseOffset * 0.8 + s * 0.6);

      // Trail behind horizontal flight velocity + phase-offset sinusoidal ripple
      const trailSwing = pose.vxNorm * (0.16 + s * 0.13);
      const localRoll = trailSwing + wave * (0.14 + s * 0.08);
      const localPitch = -0.14 - s * 0.1 + secondaryWave * (0.09 + s * 0.05);

      const segDelta = rotateVec3({ x: 0, y: segLen, z: 0 }, localPitch, 0, localRoll);
      const centerX = curX + segDelta.x * 0.5;
      const centerY = curY + segDelta.y * 0.5;
      const centerZ = curZ + segDelta.z * 0.5;

      const taper = 1 - s * 0.12;
      appendCuboidQuads(
        quads,
        segHalfW * taper,
        segHalfH,
        segHalfW * taper,
        { x: centerX, y: centerY, z: centerZ },
        pose.pitch,
        pose.yaw,
        pose.roll,
        localPitch,
        localRoll,
        pose.centerX,
        pose.centerY,
        focalLength,
        pose.flare,
        true,
      );

      // Advance joint anchor seamlessly to bottom of this segment (slight overlap prevents gaps)
      curX += segDelta.x * 0.94;
      curY += segDelta.y * 0.94;
      curZ += segDelta.z * 0.94;
    }
  }

  // Painter's depth sort (back-to-front: smallest camera-space z first)
  quads.sort((a, b) => a.depth - b.depth);
  for (let i = 0; i < quads.length; i += 1) {
    drawQuad(ctx, quads[i]);
  }

  // Project pixel eyes, tear streaks & flaring mouth onto the front face
  drawGhastFaceDetails(ctx, pose, focalLength);
}

function createParticles(count: number, width: number, height: number): NetherParticle[] {
  const pool: NetherParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const isEmber = i % 3 !== 0; // ~2/3 rising lava embers, ~1/3 drifting Nether ash
    pool.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: isEmber ? 2 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 2),
      vxBase: isEmber ? (Math.random() - 0.5) * 0.18 : (Math.random() - 0.45) * 0.14,
      vyBase: isEmber ? -(0.42 + Math.random() * 0.65) : -(0.16 + Math.random() * 0.24),
      swayAmp: isEmber ? 0.28 + Math.random() * 0.25 : 0.18 + Math.random() * 0.18,
      swayFreq: isEmber ? 1.6 + Math.random() * 1.2 : 0.8 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      alphaBase: isEmber ? 0.42 + Math.random() * 0.48 : 0.18 + Math.random() * 0.24,
      toneMix: Math.random(),
      kind: isEmber ? 'ember' : 'ash',
    });
  }
  return pool;
}

function updateAndDrawParticles(
  ctx: CanvasRenderingContext2D,
  particles: NetherParticle[],
  width: number,
  height: number,
  timeSec: number,
  dtSec: number,
  flare: number,
  scrollYOffset: number,
  animate: boolean,
): void {
  const stepScale = dtSec * 60;
  const emberBoost = 1 + flare * 0.85;
  const spanY = height + 24;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];

    if (animate) {
      const sway = Math.sin(timeSec * p.swayFreq + p.phase) * p.swayAmp;
      const speedMul = p.kind === 'ember' ? emberBoost : 1;
      p.x += (p.vxBase + sway) * stepScale;
      p.y += p.vyBase * speedMul * stepScale;

      if (p.x < -12) p.x = width + 8;
      else if (p.x > width + 12) p.x = -8;

      if (p.y < -12) {
        p.y = height + 8;
        p.x = Math.random() * width;
      } else if (p.y > height + 12) {
        p.y = -8;
      }
    }

    const parallaxFactor = p.kind === 'ember' ? 0.9 : 0.55;
    const wrappedY =
      ((((p.y + 12 + scrollYOffset * parallaxFactor) % spanY) + spanY) % spanY) - 12;
    const px = Math.round(p.x);
    const py = Math.round(wrappedY);

    if (p.kind === 'ash') {
      const ashAlpha = p.alphaBase * (0.85 + 0.15 * Math.sin(timeSec * 1.4 + p.phase));
      ctx.fillStyle =
        p.toneMix > 0.5
          ? `rgba(148, 163, 184, ${ashAlpha.toFixed(3)})`
          : `rgba(100, 116, 139, ${ashAlpha.toFixed(3)})`;
      ctx.fillRect(px, py, p.size, p.size);
    } else {
      const flicker = animate
        ? 0.72 + 0.28 * Math.sin(timeSec * 4.2 + p.phase * 2.1)
        : 0.92;
      const alpha = clamp(p.alphaBase * flicker + flare * 0.28, 0.16, 0.96);

      // Soft warm spark bloom near lower magma horizon or during flare
      if (wrappedY > height * 0.62 || flare > 0.2) {
        const haloR = p.size * (2.2 + flare * 1.4);
        ctx.fillStyle = `rgba(251, 146, 60, ${(alpha * 0.22).toFixed(3)})`;
        ctx.fillRect(
          Math.round(px - haloR * 0.5 + p.size * 0.5),
          Math.round(py - haloR * 0.5 + p.size * 0.5),
          Math.round(haloR),
          Math.round(haloR),
        );
      }

      // Crisp voxel ember (#FB923C -> #FDBA74)
      ctx.fillStyle =
        p.toneMix > 0.62 || flare > 0.45
          ? `rgba(253, 186, 116, ${alpha.toFixed(3)})`
          : `rgba(251, 146, 60, ${alpha.toFixed(3)})`;
      ctx.fillRect(px, py, p.size, p.size);
    }
  }
}

function drawMagmaHorizonGlow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  flare: number,
): void {
  const glowHeight = Math.max(120, height * 0.28);
  const grad = ctx.createLinearGradient(0, height - glowHeight, 0, height);
  const peakAlpha = 0.24 + flare * 0.18;
  grad.addColorStop(0, 'rgba(69, 18, 11, 0)');
  grad.addColorStop(0.55, `rgba(124, 45, 18, ${(peakAlpha * 0.55).toFixed(3)})`);
  grad.addColorStop(1, `rgba(251, 146, 60, ${peakAlpha.toFixed(3)})`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, height - glowHeight, width, glowHeight);
}

function computeGhastPose(width: number, height: number, timeSec: number): GhastPose {
  const freqX = 0.24;
  const freqY = 0.48;
  const ampX = width * 0.28;
  const ampY = height * 0.1;

  const centerX = width * 0.52 + ampX * Math.sin(timeSec * freqX);
  const centerY =
    height * 0.39 + ampY * Math.sin(timeSec * freqY) + Math.sin(timeSec * 1.35) * 6;

  // Analytical derivatives for subtle banking & tentacle trailing
  const vx = ampX * freqX * Math.cos(timeSec * freqX);
  const vy = ampY * freqY * Math.cos(timeSec * freqY);
  const maxVx = Math.max(1, ampX * freqX);
  const maxVy = Math.max(1, ampY * freqY);

  const vxNorm = clamp(vx / maxVx, -1, 1);
  const vyNorm = clamp(vy / maxVy, -1, 1);

  const bodySize = clamp(Math.min(width, height) * 0.15, 50, 98);
  const yaw = vxNorm * 0.34;
  const pitch = 0.14 - vyNorm * 0.08;
  const roll = -vxNorm * 0.07;

  return {
    centerX,
    centerY,
    bodySize,
    pitch,
    yaw,
    roll,
    vxNorm,
    flare: computeFlareIntensity(timeSec),
  };
}

/**
 * Full-bleed atmospheric Nether cavern stage featuring deep crimson-basalt haze,
 * layered basalt pillars and suspended netherrack ledges, rising ash & magma embers,
 * and a 3D-projected blocky Minecraft Ghast gliding on a smooth figure-8 trajectory.
 */
export const NetherGhastStage: FC<NetherGhastStageProps> = ({
  className = '',
  inspecting = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inspectingRef = useRef<boolean>(inspecting);

  useEffect(() => {
    inspectingRef.current = inspecting;
  }, [inspecting]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let isInView = false;
    let disposed = false;
    let rafId: number | null = null;

    let width = Math.max(1, container.clientWidth || window.innerWidth);
    let height = Math.max(1, container.clientHeight || window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: NetherParticle[] = [];
    let elapsedSec = 0;
    let lastTimestamp = performance.now();

    const computeScrollProgress = (): number => {
      const rect = container.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const totalTravel = Math.max(1, vh + rect.height);
      return clamp((vh - rect.top) / totalTravel, 0, 1);
    };

    let scrollProgressTarget = reducedMotion ? 0 : computeScrollProgress();
    let scrollSmooth = scrollProgressTarget;
    let inspectSmooth = !reducedMotion && inspectingRef.current ? 1 : 0;

    const syncCanvasDimensions = (nextW: number, nextH: number) => {
      width = Math.max(1, Math.floor(nextW));
      height = Math.max(1, Math.floor(nextH));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount =
        width < MOBILE_BREAKPOINT_PX ? MOBILE_PARTICLE_COUNT : DESKTOP_PARTICLE_COUNT;
      if (particles.length !== targetCount) {
        particles = createParticles(targetCount, width, height);
      } else {
        for (let i = 0; i < particles.length; i += 1) {
          particles[i].x = particles[i].x % width;
          particles[i].y = particles[i].y % height;
        }
      }
    };

    const renderFrame = (timeSec: number, dtSec: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      const activeScroll = reducedMotion ? 0 : scrollSmooth;
      const activeInspect = reducedMotion ? 0 : inspectSmooth;

      const basePose = computeGhastPose(width, height, timeSec);
      const focalMultiplier = 1 + activeScroll * 0.1 + activeInspect * 0.22;
      const scrollYOffset = (0.5 - activeScroll) * Math.min(64, height * 0.08);
      const effectiveFlare = clamp(basePose.flare + activeInspect * 0.45, 0, 1);

      const pose: GhastPose = {
        ...basePose,
        centerY: basePose.centerY + scrollYOffset,
        bodySize: basePose.bodySize * focalMultiplier,
        flare: effectiveFlare,
      };
      const focalLength = Math.max(420, Math.min(width, height) * 0.92) * focalMultiplier;

      drawMagmaHorizonGlow(ctx, width, height, effectiveFlare);
      updateAndDrawParticles(
        ctx,
        particles,
        width,
        height,
        timeSec,
        dtSec,
        effectiveFlare,
        scrollYOffset,
        animate,
      );
      drawGhast(ctx, pose, timeSec, focalLength);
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

      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsedSec += dtSec;

      const scrollAlpha = 1 - Math.exp(-7.5 * dtSec);
      scrollSmooth += (scrollProgressTarget - scrollSmooth) * scrollAlpha;

      const inspectTarget = inspectingRef.current ? 1 : 0;
      const inspectAlpha = 1 - Math.exp(-(inspectTarget > inspectSmooth ? 6.8 : 4.6) * dtSec);
      inspectSmooth += (inspectTarget - inspectSmooth) * inspectAlpha;

      renderFrame(elapsedSec, dtSec, true);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrSyncLoop = () => {
      stopLoop();
      if (disposed) return;

      if (reducedMotion) {
        scrollSmooth = 0;
        inspectSmooth = 0;
        renderFrame(STATIC_REDUCED_MOTION_TIME, 0.016, false);
        return;
      }

      if (isInView && !document.hidden) {
        lastTimestamp = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleScroll = () => {
      if (reducedMotion || disposed || !isInView) return;
      scrollProgressTarget = computeScrollProgress();
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        scrollProgressTarget = 0;
        scrollSmooth = 0;
        inspectSmooth = 0;
      } else {
        scrollProgressTarget = computeScrollProgress();
        scrollSmooth = scrollProgressTarget;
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

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      syncCanvasDimensions(entry.contentRect.width, entry.contentRect.height);
      if (!reducedMotion) {
        scrollProgressTarget = computeScrollProgress();
      } else {
        renderFrame(STATIC_REDUCED_MOTION_TIME, 0.016, false);
      }
    });

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        if (isInView) {
          if (!reducedMotion) {
            scrollProgressTarget = computeScrollProgress();
          }
          startOrSyncLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 },
    );

    syncCanvasDimensions(width, height);
    resizeObserver.observe(container);
    intersectionObserver.observe(container);
    window.addEventListener('scroll', handleScroll, { passive: true });
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    startOrSyncLoop();

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('scroll', handleScroll);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="nether-ghast-stage"
      className={`pointer-events-none relative h-full w-full overflow-hidden select-none ${className}`.trim()}
      style={{
        background:
          'linear-gradient(180deg, #120608 0%, #1E090B 56%, #45120B 100%)',
      }}
    >
      {/* Magma floor radial haze */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 42% at 50% 100%, rgba(251, 146, 60, 0.22) 0%, rgba(69, 18, 11, 0.65) 48%, transparent 80%)',
        }}
      />

      {/* Distant basalt pillars & suspended netherrack ledges */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="nether-ledge-underglow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#140A0C" />
            <stop offset="86%" stopColor="#140A0C" />
            <stop offset="100%" stopColor="#45120B" />
          </linearGradient>
          <linearGradient id="nether-pillar-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#140A0C" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#2B0D0A" stopOpacity="0.82" />
          </linearGradient>
        </defs>

        {/* Far cavern basalt columns */}
        <g fill="url(#nether-pillar-far)">
          <rect x="210" y="0" width="54" height="900" />
          <rect x="264" y="90" width="22" height="810" opacity="0.7" />
          <rect x="520" y="0" width="38" height="420" />
          <rect x="528" y="610" width="44" height="290" />
          <rect x="960" y="0" width="46" height="900" />
          <rect x="1006" y="140" width="20" height="760" opacity="0.65" />
          <rect x="1220" y="0" width="60" height="540" />
        </g>

        {/* Far suspended netherrack arch & stalactites */}
        <path
          d="M320 0 H1120 V112 H1030 V160 H930 V120 H770 V176 H660 V132 H510 V156 H410 V96 H320 Z"
          fill="#140A0C"
          opacity="0.72"
        />

        {/* Midground left basalt mega-pillar cluster */}
        <g fill="#140A0C">
          <rect x="0" y="0" width="118" height="900" />
          <rect x="118" y="40" width="48" height="860" />
          <rect x="166" y="210" width="28" height="690" />
          {/* Basalt bevel rim facing lava */}
          <rect x="114" y="40" width="4" height="860" fill="#2A1114" />
          <rect x="162" y="210" width="4" height="690" fill="#3A1512" />
        </g>

        {/* Midground suspended netherrack ledge (upper-left overhang) */}
        <path
          d="M0 160 H370 V218 H318 V264 H254 V232 H190 V284 H126 V240 H0 Z"
          fill="url(#nether-ledge-underglow)"
        />

        {/* Midground right basalt pillar & suspended netherrack shelf */}
        <g fill="#140A0C">
          <rect x="1312" y="0" width="128" height="900" />
          <rect x="1264" y="120" width="48" height="780" />
          <rect x="1264" y="120" width="4" height="780" fill="#3A1512" />
        </g>
        <path
          d="M1060 220 H1440 V286 H1340 V338 H1245 V300 H1160 V326 H1100 V272 H1060 Z"
          fill="url(#nether-ledge-underglow)"
        />

        {/* Bottom magma horizon jagged basalt crags */}
        <path
          d="M0 900 V790 H90 V818 H184 V776 H270 V838 H380 V856 H490 V822 H610 V864 H760 V842 H890 V868 H1010 V824 H1140 V848 H1250 V792 H1350 V816 H1440 V900 Z"
          fill="#140A0C"
        />
        <path
          d="M0 790 H90 V818 H184 V776 H270 V838 H380 V856 H490 V822 H610 V864 H760 V842 H890 V868 H1010 V824 H1140 V848 H1250 V792 H1350 V816 H1440"
          fill="none"
          stroke="#7C2D12"
          strokeOpacity="0.45"
          strokeWidth="3"
        />
      </svg>

      {/* Hardware-accelerated 2D canvas: rising ash/embers + 3D blocky flying Ghast */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 block h-full w-full"
      />
    </div>
  );
};

export default NetherGhastStage;
