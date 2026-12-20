import { useId, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { useSound } from '@/audio/SoundProvider';
import {
  renderVoxelCloudIsland,
  VoxelCloudCluster,
  VoxelCloudStrata,
  type VoxelCloudPalette,
  type VoxelDepthConfig,
  type VoxelSlab,
} from './VoxelCloudStrata';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type CloudVeilId = 'cloud-veil-1' | 'cloud-veil-2';
export type CloudVeilTheme = 'overworld' | 'redstone-end';

export interface CloudVeilTransitionProps {
  id: CloudVeilId;
  theme: CloudVeilTheme;
  title: string;
  subtitle?: string;
  yRange?: string;
  onEnterVeil?: () => void;
  className?: string;
}

type DepthPlane = 'far' | 'mid' | 'near';

type IslandShapeKey =
  | 'driftTiny'
  | 'driftSmallA'
  | 'driftSmallB'
  | 'driftSmallC'
  | 'steppedMidA'
  | 'steppedMidB'
  | 'steppedMidC'
  | 'steppedMidD'
  | 'bankNearA'
  | 'bankNearB'
  | 'bankNearC'
  | 'bankNearD';

interface FloatingCloudIslandSpec {
  x: number;
  y: number;
  plane: DepthPlane;
  shape: IslandShapeKey;
}

export interface VeilThemeConfig {
  strataVariant: 'veil-sky' | 'veil-redstone';
  accentHex: string;
  backdropGradient: string;
  haloHighlight: string;
  haloMid: string;
  titleColor: string;
  titleTextShadow: string;
  planes: Record<DepthPlane, VoxelCloudPalette>;
}

const CURTAIN_VIEWBOX_W = 760;
const CURTAIN_VIEWBOX_H = 540;

const DEPTH_GEOMETRY: Record<DepthPlane, VoxelDepthConfig> = {
  far: { dx: 5, dy: 3, undersideH: 6 },
  mid: { dx: 7, dy: 5, undersideH: 8 },
  near: { dx: 10, dy: 7, undersideH: 11 },
};

const ISLAND_SHAPES: Record<IslandShapeKey, readonly VoxelSlab[]> = {
  driftTiny: [
    { x: 8, y: 0, w: 22, h: 6 },
    { x: 0, y: 4, w: 44, h: 8 },
  ],
  driftSmallA: [
    { x: 10, y: 0, w: 32, h: 8 },
    { x: 0, y: 6, w: 56, h: 10 },
  ],
  driftSmallB: [
    { x: 18, y: 0, w: 28, h: 8 },
    { x: 0, y: 6, w: 68, h: 10 },
    { x: 46, y: 10, w: 24, h: 8 },
  ],
  driftSmallC: [
    { x: 8, y: 2, w: 24, h: 8 },
    { x: 36, y: 0, w: 20, h: 10 },
    { x: 0, y: 8, w: 64, h: 10 },
  ],
  steppedMidA: [
    { x: 28, y: 0, w: 56, h: 14 },
    { x: 84, y: 6, w: 28, h: 12 },
    { x: 8, y: 10, w: 104, h: 16 },
    { x: 0, y: 20, w: 124, h: 16 },
  ],
  steppedMidB: [
    { x: 48, y: 0, w: 48, h: 14 },
    { x: 16, y: 10, w: 112, h: 18 },
    { x: 0, y: 22, w: 142, h: 16 },
    { x: 96, y: 26, w: 38, h: 14 },
  ],
  steppedMidC: [
    { x: 18, y: 0, w: 44, h: 14 },
    { x: 64, y: 4, w: 48, h: 14 },
    { x: 0, y: 14, w: 132, h: 18 },
    { x: 24, y: 24, w: 80, h: 12 },
  ],
  steppedMidD: [
    { x: 24, y: 0, w: 48, h: 12 },
    { x: 6, y: 10, w: 92, h: 14 },
    { x: 0, y: 18, w: 112, h: 14 },
  ],
  bankNearA: [
    { x: 56, y: 0, w: 76, h: 18 },
    { x: 136, y: 8, w: 52, h: 18 },
    { x: 24, y: 14, w: 148, h: 22 },
    { x: 0, y: 28, w: 208, h: 24 },
    { x: 36, y: 42, w: 120, h: 14 },
  ],
  bankNearB: [
    { x: 44, y: 0, w: 92, h: 20 },
    { x: 16, y: 16, w: 160, h: 22 },
    { x: 128, y: 20, w: 68, h: 20 },
    { x: 0, y: 30, w: 188, h: 22 },
    { x: 52, y: 40, w: 96, h: 14 },
  ],
  bankNearC: [
    { x: 68, y: 0, w: 84, h: 18 },
    { x: 28, y: 12, w: 164, h: 20 },
    { x: 152, y: 16, w: 56, h: 18 },
    { x: 0, y: 24, w: 220, h: 22 },
    { x: 24, y: 38, w: 140, h: 14 },
  ],
  bankNearD: [
    { x: 36, y: 0, w: 68, h: 16 },
    { x: 12, y: 12, w: 136, h: 18 },
    { x: 98, y: 16, w: 56, h: 16 },
    { x: 0, y: 24, w: 172, h: 18 },
  ],
};

export const VEIL_THEMES: Record<CloudVeilTheme, VeilThemeConfig> = {
  overworld: {
    strataVariant: 'veil-sky',
    accentHex: '#38BDF8',
    backdropGradient:
      'radial-gradient(ellipse 92% 72% at 50% 44%, rgba(125, 211, 252, 0.42) 0%, rgba(56, 189, 248, 0.24) 45%, rgba(6, 7, 10, 0) 78%), linear-gradient(180deg, #06070A 0%, #15599C 22%, #2B87D3 48%, #4BA4E8 68%, #10355E 86%, #06070A 100%)',
    haloHighlight: '#E0F2FE',
    haloMid: '#7DD3FC',
    titleColor: '#FFFFFF',
    titleTextShadow: '0 2px 18px rgba(10, 48, 92, 0.22)',
    planes: {
      far: {
        topFace: '#CBD5E1',
        topOpacity: 0.56,
        topCrease: '#E2E8F0',
        topCreaseOpacity: 0.36,
        frontTop: '#94A3B8',
        frontBottom: '#64748B',
        frontOpacity: 0.58,
        sideFace: '#64748B',
        sideBottom: '#475569',
        sideOpacity: 0.58,
        undersideTop: '#475569',
        undersideBottom: '#334155',
        undersideOpacity: 0.76,
        rimGlow: 'rgba(186, 230, 253, 0.14)',
      },
      mid: {
        topFace: '#E2E8F0',
        topOpacity: 0.78,
        topCrease: '#F8FAFC',
        topCreaseOpacity: 0.58,
        frontTop: '#CBD5E1',
        frontBottom: '#94A3B8',
        frontOpacity: 0.8,
        sideFace: '#64748B',
        sideBottom: '#475569',
        sideOpacity: 0.82,
        undersideTop: '#475569',
        undersideBottom: '#334155',
        undersideOpacity: 0.88,
        rimGlow: 'rgba(186, 230, 253, 0.2)',
      },
      near: {
        topFace: '#F8FAFC',
        topOpacity: 0.88,
        topCrease: '#FFFFFF',
        topCreaseOpacity: 0.72,
        frontTop: '#E2E8F0',
        frontBottom: '#94A3B8',
        frontOpacity: 0.9,
        sideFace: '#64748B',
        sideBottom: '#475569',
        sideOpacity: 0.9,
        undersideTop: '#475569',
        undersideBottom: '#334155',
        undersideOpacity: 0.94,
        rimGlow: 'rgba(224, 242, 254, 0.28)',
      },
    },
  },
  'redstone-end': {
    strataVariant: 'veil-redstone',
    accentHex: '#C084FC',
    backdropGradient:
      'radial-gradient(ellipse 90% 60% at 50% 48%, rgba(168, 85, 247, 0.16) 0%, rgba(30, 22, 42, 0.36) 45%, rgba(7, 5, 10, 0.96) 100%)',
    haloHighlight: '#D8B4FE',
    haloMid: '#64748B',
    titleColor: '#F8FAFC',
    titleTextShadow: '0 4px 24px rgba(7, 5, 12, 0.52), 0 1px 3px rgba(7, 5, 12, 0.36)',
    planes: {
      far: {
        topFace: '#94A3B8',
        topOpacity: 0.42,
        topCrease: '#CBD5E1',
        topCreaseOpacity: 0.24,
        frontTop: '#64748B',
        frontBottom: '#475569',
        frontOpacity: 0.44,
        sideFace: '#475569',
        sideBottom: '#334155',
        sideOpacity: 0.5,
        undersideTop: '#334155',
        undersideBottom: '#1E293B',
        undersideOpacity: 0.74,
        rimGlow: 'rgba(192, 132, 252, 0.12)',
      },
      mid: {
        topFace: '#CBD5E1',
        topOpacity: 0.6,
        topCrease: '#E2E8F0',
        topCreaseOpacity: 0.42,
        frontTop: '#94A3B8',
        frontBottom: '#64748B',
        frontOpacity: 0.68,
        sideFace: '#475569',
        sideBottom: '#334155',
        sideOpacity: 0.78,
        undersideTop: '#334155',
        undersideBottom: '#1E293B',
        undersideOpacity: 0.9,
        rimGlow: 'rgba(192, 132, 252, 0.18)',
      },
      near: {
        topFace: '#CBD5E1',
        topOpacity: 0.72,
        topCrease: '#E2E8F0',
        topCreaseOpacity: 0.52,
        frontTop: '#94A3B8',
        frontBottom: '#64748B',
        frontOpacity: 0.78,
        sideFace: '#475569',
        sideBottom: '#334155',
        sideOpacity: 0.86,
        undersideTop: '#334155',
        undersideBottom: '#1E293B',
        undersideOpacity: 0.94,
        rimGlow: 'rgba(192, 132, 252, 0.26)',
      },
    },
  },
};

/**
 * 26 distinct floating Minecraft cloud islands for the left curtain bank across
 * 3 parallax depth planes (10 far drifts, 9 mid stepped clouds, 7 near banks).
 * All coordinates stay well inside the padded viewBox for zero wall seams.
 */
const LEFT_CURTAIN_ISLANDS: readonly FloatingCloudIslandSpec[] = [
  // Far plane: small distant twilight drifts
  { x: 180, y: 34, plane: 'far', shape: 'driftSmallA' },
  { x: 420, y: 42, plane: 'far', shape: 'driftSmallB' },
  { x: 615, y: 58, plane: 'far', shape: 'driftTiny' },
  { x: 260, y: 118, plane: 'far', shape: 'driftSmallC' },
  { x: 540, y: 148, plane: 'far', shape: 'driftSmallA' },
  { x: 140, y: 248, plane: 'far', shape: 'driftSmallB' },
  { x: 635, y: 268, plane: 'far', shape: 'driftSmallC' },
  { x: 350, y: 354, plane: 'far', shape: 'driftTiny' },
  { x: 520, y: 426, plane: 'far', shape: 'driftSmallB' },
  { x: 230, y: 468, plane: 'far', shape: 'driftSmallA' },

  // Mid plane: medium stepped voxel clouds
  { x: 280, y: 68, plane: 'mid', shape: 'steppedMidD' },
  { x: 510, y: 92, plane: 'mid', shape: 'steppedMidA' },
  { x: 110, y: 144, plane: 'mid', shape: 'steppedMidB' },
  { x: 390, y: 186, plane: 'mid', shape: 'steppedMidC' },
  { x: 575, y: 194, plane: 'mid', shape: 'steppedMidD' },
  { x: 245, y: 274, plane: 'mid', shape: 'steppedMidA' },
  { x: 560, y: 318, plane: 'mid', shape: 'steppedMidC' },
  { x: 155, y: 382, plane: 'mid', shape: 'steppedMidB' },
  { x: 405, y: 446, plane: 'mid', shape: 'steppedMidD' },

  // Near plane: large foreground volumetric cloud banks
  { x: 335, y: 114, plane: 'near', shape: 'bankNearD' },
  { x: 485, y: 136, plane: 'near', shape: 'bankNearB' },
  { x: 120, y: 204, plane: 'near', shape: 'bankNearA' },
  { x: 455, y: 244, plane: 'near', shape: 'bankNearC' },
  { x: 175, y: 312, plane: 'near', shape: 'bankNearB' },
  { x: 490, y: 364, plane: 'near', shape: 'bankNearA' },
  { x: 265, y: 416, plane: 'near', shape: 'bankNearD' },
];

/**
 * 26 distinct floating Minecraft cloud islands for the right curtain bank,
 * vertically staggered to interlock cleanly with the left bank across center.
 */
const RIGHT_CURTAIN_ISLANDS: readonly FloatingCloudIslandSpec[] = [
  // Far plane: small distant twilight drifts
  { x: 110, y: 46, plane: 'far', shape: 'driftSmallB' },
  { x: 340, y: 36, plane: 'far', shape: 'driftSmallA' },
  { x: 525, y: 66, plane: 'far', shape: 'driftSmallC' },
  { x: 64, y: 128, plane: 'far', shape: 'driftTiny' },
  { x: 255, y: 142, plane: 'far', shape: 'driftSmallA' },
  { x: 480, y: 222, plane: 'far', shape: 'driftSmallB' },
  { x: 92, y: 274, plane: 'far', shape: 'driftSmallC' },
  { x: 380, y: 344, plane: 'far', shape: 'driftTiny' },
  { x: 150, y: 422, plane: 'far', shape: 'driftSmallB' },
  { x: 460, y: 464, plane: 'far', shape: 'driftSmallA' },

  // Mid plane: medium stepped voxel clouds
  { x: 70, y: 74, plane: 'mid', shape: 'steppedMidA' },
  { x: 360, y: 82, plane: 'mid', shape: 'steppedMidD' },
  { x: 195, y: 156, plane: 'mid', shape: 'steppedMidC' },
  { x: 495, y: 148, plane: 'mid', shape: 'steppedMidB' },
  { x: 52, y: 228, plane: 'mid', shape: 'steppedMidD' },
  { x: 345, y: 266, plane: 'mid', shape: 'steppedMidA' },
  { x: 64, y: 332, plane: 'mid', shape: 'steppedMidB' },
  { x: 465, y: 374, plane: 'mid', shape: 'steppedMidC' },
  { x: 245, y: 444, plane: 'mid', shape: 'steppedMidD' },

  // Near plane: large foreground volumetric cloud banks
  { x: 185, y: 108, plane: 'near', shape: 'bankNearB' },
  { x: 42, y: 174, plane: 'near', shape: 'bankNearC' },
  { x: 390, y: 202, plane: 'near', shape: 'bankNearA' },
  { x: 62, y: 294, plane: 'near', shape: 'bankNearA' },
  { x: 375, y: 318, plane: 'near', shape: 'bankNearD' },
  { x: 86, y: 392, plane: 'near', shape: 'bankNearD' },
  { x: 330, y: 408, plane: 'near', shape: 'bankNearB' },
];

const SHELF_CLUSTER_LEFT: readonly VoxelSlab[] = [
  { x: 64, y: 14, w: 72, h: 16 },
  { x: 28, y: 26, w: 148, h: 20 },
  { x: 150, y: 18, w: 54, h: 16 },
  { x: 12, y: 40, w: 204, h: 20 },
  { x: 48, y: 54, w: 112, h: 12 },
];

const SHELF_CLUSTER_RIGHT: readonly VoxelSlab[] = [
  { x: 82, y: 14, w: 68, h: 16 },
  { x: 22, y: 22, w: 64, h: 16 },
  { x: 42, y: 28, w: 148, h: 20 },
  { x: 12, y: 40, w: 204, h: 20 },
  { x: 64, y: 54, w: 108, h: 12 },
];

function VoxelCurtainPlane({
  side,
  plane,
  islands,
  config,
}: {
  side: 'left' | 'right';
  plane: DepthPlane;
  islands: readonly FloatingCloudIslandSpec[];
  config: VeilThemeConfig;
}) {
  const uid = useId().replace(/:/g, '');
  const palette = config.planes[plane];
  const depth = DEPTH_GEOMETRY[plane];

  const frontGradId = `curtain-front-${side}-${plane}-${uid}`;
  const sideGradId = `curtain-side-${side}-${plane}-${uid}`;
  const undersideGradId = `curtain-under-${side}-${plane}-${uid}`;
  const haloGradId = `curtain-halo-${side}-${plane}-${uid}`;
  const maskXGradId = `curtain-mask-x-${side}-${plane}-${uid}`;
  const maskYGradId = `curtain-mask-y-${side}-${plane}-${uid}`;
  const maskXId = `curtain-mx-${side}-${plane}-${uid}`;
  const maskYId = `curtain-my-${side}-${plane}-${uid}`;

  const driftClass = plane === 'mid' ? 'animate-cloud-mid' : 'animate-cloud-slow';

  return (
    <div
      data-depth={plane}
      className={plane === 'mid' ? 'relative w-full' : 'absolute inset-0 w-full'}
    >
      <div className={`${driftClass} w-full`}>
        <svg
          viewBox={`0 0 ${CURTAIN_VIEWBOX_W} ${CURTAIN_VIEWBOX_H}`}
          fill="none"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid meet"
          className="h-auto w-full"
        >
          <defs>
            <linearGradient id={frontGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.frontTop} stopOpacity="1" />
              <stop offset="100%" stopColor={palette.frontBottom} stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id={sideGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.sideFace} stopOpacity="1" />
              <stop offset="100%" stopColor={palette.sideBottom} stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id={undersideGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.undersideTop} stopOpacity="0.95" />
              <stop offset="100%" stopColor={palette.undersideBottom} stopOpacity="1" />
            </linearGradient>

            <radialGradient
              id={haloGradId}
              cx={side === 'left' ? '52%' : '48%'}
              cy="50%"
              r="52%"
            >
              <stop offset="0%" stopColor={config.haloHighlight} stopOpacity="0.14" />
              <stop offset="52%" stopColor={config.haloMid} stopOpacity="0.07" />
              <stop offset="84%" stopColor={config.accentHex} stopOpacity="0.025" />
              <stop offset="100%" stopColor={palette.undersideBottom} stopOpacity="0" />
            </radialGradient>

            {/* 4-edge soft feather masks eliminate any rectangular boundary seams */}
            <linearGradient id={maskXGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="8%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="92%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={maskYGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="8%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="92%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            <mask id={maskXId}>
              <rect
                x="0"
                y="0"
                width={CURTAIN_VIEWBOX_W}
                height={CURTAIN_VIEWBOX_H}
                fill={`url(#${maskXGradId})`}
              />
            </mask>
            <mask id={maskYId}>
              <rect
                x="0"
                y="0"
                width={CURTAIN_VIEWBOX_W}
                height={CURTAIN_VIEWBOX_H}
                fill={`url(#${maskYGradId})`}
              />
            </mask>
          </defs>

          <g mask={`url(#${maskXId})`}>
            <g mask={`url(#${maskYId})`}>
              {plane === 'far' && (
                <ellipse
                  cx={side === 'left' ? 410 : 350}
                  cy={CURTAIN_VIEWBOX_H / 2}
                  rx={330}
                  ry={225}
                  fill={`url(#${haloGradId})`}
                />
              )}

              {islands.map((island, index) =>
                renderVoxelCloudIsland({
                  slabs: ISLAND_SHAPES[island.shape],
                  originX: island.x,
                  originY: island.y,
                  depth,
                  palette,
                  gradIds: { frontGradId, sideGradId, undersideGradId },
                  keyPrefix: `${side}-${plane}-${index}`,
                  leftStepAccent: plane !== 'far',
                }),
              )}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

export function VoxelCurtainBank({
  side,
  config,
}: {
  side: 'left' | 'right';
  config: VeilThemeConfig;
}) {
  const islands = side === 'left' ? LEFT_CURTAIN_ISLANDS : RIGHT_CURTAIN_ISLANDS;
  const farIslands = islands.filter((island) => island.plane === 'far');
  const midIslands = islands.filter((island) => island.plane === 'mid');
  const nearIslands = islands.filter((island) => island.plane === 'near');

  return (
    <div className="relative w-full">
      <VoxelCurtainPlane side={side} plane="far" islands={farIslands} config={config} />
      <VoxelCurtainPlane side={side} plane="mid" islands={midIslands} config={config} />
      <VoxelCurtainPlane side={side} plane="near" islands={nearIslands} config={config} />
    </div>
  );
}

function VoxelHorizonShelf({
  side,
  config,
}: {
  side: 'left' | 'right';
  config: VeilThemeConfig;
}) {
  const slabs = side === 'left' ? SHELF_CLUSTER_LEFT : SHELF_CLUSTER_RIGHT;

  return (
    <VoxelCloudCluster
      slabs={slabs}
      viewBoxW={244}
      viewBoxH={88}
      palette={config.planes.mid}
      depth={DEPTH_GEOMETRY.mid}
      className="h-auto w-full"
    />
  );
}

export function CloudVeilTransition({
  id,
  theme,
  title,
  onEnterVeil,
  className = '',
}: CloudVeilTransitionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const strataWrapRef = useRef<HTMLDivElement>(null);
  const leftCurtainRef = useRef<HTMLDivElement>(null);
  const rightCurtainRef = useRef<HTMLDivElement>(null);
  const crownShelfRef = useRef<HTMLDivElement>(null);
  const floorShelfRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  const { playCloudWhoosh } = useSound();
  const playCloudWhooshRef = useRef(playCloudWhoosh);
  playCloudWhooshRef.current = playCloudWhoosh;

  const onEnterVeilRef = useRef(onEnterVeil);
  onEnterVeilRef.current = onEnterVeil;

  const config = VEIL_THEMES[theme];

  useGSAP(
    () => {
      const section = sectionRef.current;
      const sticky = stickyRef.current;
      const backdrop = backdropRef.current;
      const strataWrap = strataWrapRef.current;
      const leftCurtain = leftCurtainRef.current;
      const rightCurtain = rightCurtainRef.current;
      const crownShelf = crownShelfRef.current;
      const floorShelf = floorShelfRef.current;
      const textEl = textRef.current;

      if (
        !section ||
        !sticky ||
        !backdrop ||
        !strataWrap ||
        !leftCurtain ||
        !rightCurtain ||
        !crownShelf ||
        !floorShelf ||
        !textEl
      ) {
        return;
      }

      const enterTrigger = ScrollTrigger.create({
        trigger: section,
        start: id === 'cloud-veil-1' ? 'top 15%' : 'top 55%',
        onEnter: () => {
          onEnterVeilRef.current?.();
        },
      });

      const leftFar = leftCurtain.querySelectorAll<HTMLElement>('[data-depth="far"]');
      const leftNear = leftCurtain.querySelectorAll<HTMLElement>('[data-depth="near"]');
      const rightFar = rightCurtain.querySelectorAll<HTMLElement>('[data-depth="far"]');
      const rightNear = rightCurtain.querySelectorAll<HTMLElement>('[data-depth="near"]');

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.set(textEl, { autoAlpha: 0, scale: 0.42 });
        if (id === 'cloud-veil-1') {
          // Keep cloud layer transparent via opacity (not visibility: hidden) so SVG tiles stay pre-warmed
          gsap.set(sticky, { opacity: 0 });
          gsap.set(strataWrap, { opacity: 0 });
        }

        let hasTriggeredClimax = false;
        let lastWhooshMs = 0;

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: id === 'cloud-veil-1' ? 'top 30%' : 'top bottom',
            end: 'bottom top',
            scrub: 0.2,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const progress = self.progress;
              if (progress < 0.25 || progress > 0.66) {
                hasTriggeredClimax = false;
                return;
              }
              if (!hasTriggeredClimax && progress >= 0.34 && progress <= 0.56) {
                const nowMs = performance.now();
                if (nowMs - lastWhooshMs >= 1200) {
                  hasTriggeredClimax = true;
                  lastWhooshMs = nowMs;
                  playCloudWhooshRef.current(0.5);
                }
              }
            },
          },
        });

        if (id === 'cloud-veil-1') {
          tl.fromTo(sticky, { opacity: 0 }, { opacity: 1, ease: 'none', duration: 0.06 }, 0);
        }

        // Phase 1 (0 -> 0.42): Hold Hero's exact +-34% / 1.18 alignment seamlessly past handoff (0.20), then converge cleanly
        tl.fromTo(
          backdrop,
          { autoAlpha: 1 },
          { autoAlpha: 1, ease: 'none', duration: 0.28 },
          0,
        )
          .fromTo(
            strataWrap,
            { opacity: id === 'cloud-veil-1' ? 0 : 1 },
            { opacity: 1, ease: 'sine.inOut', duration: 0.24 },
            0.22,
          )
          .fromTo(
            leftCurtain,
            { xPercent: -34, scale: 1.18, autoAlpha: 0.92 },
            { xPercent: 4, scale: 1.32, autoAlpha: 1, ease: 'sine.inOut', duration: 0.24 },
            0.2,
          )
          .fromTo(
            rightCurtain,
            { xPercent: 34, scale: 1.18, autoAlpha: 0.92 },
            { xPercent: -4, scale: 1.32, autoAlpha: 1, ease: 'sine.inOut', duration: 0.24 },
            0.2,
          )
          .fromTo(
            leftFar,
            { xPercent: id === 'cloud-veil-1' ? 0 : -4 },
            { xPercent: 0, ease: 'none', duration: 0.24 },
            0.2,
          )
          .fromTo(
            leftNear,
            { xPercent: id === 'cloud-veil-1' ? 0 : 3 },
            { xPercent: 0, ease: 'none', duration: 0.24 },
            0.2,
          )
          .fromTo(
            rightFar,
            { xPercent: id === 'cloud-veil-1' ? 0 : 4 },
            { xPercent: 0, ease: 'none', duration: 0.24 },
            0.2,
          )
          .fromTo(
            rightNear,
            { xPercent: id === 'cloud-veil-1' ? 0 : -3 },
            { xPercent: 0, ease: 'none', duration: 0.24 },
            0.2,
          )
          .fromTo(
            crownShelf,
            { yPercent: -100, autoAlpha: 0 },
            { yPercent: 0, autoAlpha: 0.88, ease: 'sine.out', duration: 0.24 },
            0.22,
          )
          .fromTo(
            floorShelf,
            { yPercent: 100, autoAlpha: 0 },
            { yPercent: 0, autoAlpha: 0.92, ease: 'sine.out', duration: 0.24 },
            0.22,
          )
          .fromTo(
            textEl,
            { autoAlpha: 0, scale: 0.42 },
            { autoAlpha: 0.16, scale: 0.48, ease: 'none', duration: 0.06 },
            0.32,
          );

        // Phase 2 (0.40 -> 0.79): Horizontal clouds part smoothly +-52% to flank text while INTO THE OVERWORLD scales forward
        tl.to(
          leftCurtain,
          { xPercent: -52, scale: 1.38, autoAlpha: 0.96, ease: 'power2.out', duration: 0.39 },
          0.4,
        )
          .to(
            rightCurtain,
            { xPercent: 52, scale: 1.38, autoAlpha: 0.96, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            leftFar,
            { xPercent: -3, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            leftNear,
            { xPercent: -7, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            rightFar,
            { xPercent: 3, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            rightNear,
            { xPercent: 7, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            crownShelf,
            { yPercent: -54, autoAlpha: 0.45, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            floorShelf,
            { yPercent: 56, autoAlpha: 0.45, ease: 'power2.out', duration: 0.39 },
            0.4,
          )
          .to(
            textEl,
            { scale: 1, autoAlpha: 1, ease: 'power2.out', duration: 0.42 },
            0.38,
          );

        // Phase 3 (0.82 -> 1.0): Clouds clear smoothly off the horizontal edges
        tl.to(
          leftCurtain,
          { xPercent: -108, scale: 1.12, autoAlpha: 0, ease: 'power1.in', duration: 0.18 },
          0.82,
        )
          .to(
            rightCurtain,
            { xPercent: 108, scale: 1.12, autoAlpha: 0, ease: 'power1.in', duration: 0.18 },
            0.82,
          )
          .to(
            crownShelf,
            { yPercent: -105, autoAlpha: 0, ease: 'power1.in', duration: 0.18 },
            0.82,
          )
          .to(
            floorShelf,
            { yPercent: 105, autoAlpha: 0, ease: 'power1.in', duration: 0.18 },
            0.82,
          )
          .to(
            textEl,
            { autoAlpha: 0, scale: 1.03, ease: 'none', duration: 0.12 },
            0.88,
          )
          .to(
            strataWrap,
            { autoAlpha: 0, ease: 'none', duration: 0.16 },
            0.84,
          )
          .to(
            backdrop,
            { autoAlpha: 0, ease: 'none', duration: 0.18 },
            0.82,
          );
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        const depthLayers = section.querySelectorAll<HTMLElement>('[data-depth]');
        gsap.set(sticky, { autoAlpha: 1 });
        gsap.set(strataWrap, { autoAlpha: 1 });
        gsap.set(depthLayers, { clearProps: 'transform' });
        gsap.set(backdrop, { autoAlpha: 0.85 });
        gsap.set(textEl, { clearProps: 'transform', autoAlpha: 1, scale: 1 });
        gsap.set(leftCurtain, { xPercent: -58, yPercent: 0, scale: 1, autoAlpha: 0.6 });
        gsap.set(rightCurtain, { xPercent: 58, yPercent: 0, scale: 1, autoAlpha: 0.6 });
        gsap.set(crownShelf, { yPercent: -40, autoAlpha: 0.4 });
        gsap.set(floorShelf, { yPercent: 40, autoAlpha: 0.4 });
      });

      return () => {
        enterTrigger.kill();
        mm.revert();
      };
    },
    { scope: sectionRef, dependencies: [id, theme] },
  );

  return (
    <section
      id={id}
      ref={sectionRef}
      aria-label={title}
      data-theme={theme}
      className={`relative min-h-[180vh] w-full ${className}`}
    >
      <div
        ref={stickyRef}
        className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden pointer-events-none"
      >
        {/* Atmospheric Veil Tint + Micro-Dither */}
        <div
          ref={backdropRef}
          data-veil-backdrop
          aria-hidden="true"
          className="dither-grain absolute inset-0"
          style={{
            background: config.backdropGradient,
            zIndex: 'var(--z-clouds-far)',
          }}
        />

        {/* 4-Layer Ambient + Scroll Voxel Cloud Strata */}
        <div ref={strataWrapRef} className="pointer-events-none absolute inset-0">
          <VoxelCloudStrata variant={config.strataVariant} />
        </div>

        {/* Upper Horizon Crown Shelf */}
        <div
          ref={crownShelfRef}
          data-curtain="crown"
          aria-hidden="true"
          className="absolute -top-6 inset-x-0 mx-auto flex max-w-7xl justify-between px-2 sm:px-6"
          style={{ zIndex: 'var(--z-clouds-mid)' }}
        >
          <div className="animate-cloud-slow w-72 sm:w-[28rem] opacity-85">
            <VoxelHorizonShelf side="left" config={config} />
          </div>
          <div className="animate-cloud-mid hidden sm:block w-[28rem] opacity-85">
            <VoxelHorizonShelf side="right" config={config} />
          </div>
        </div>

        {/* Left & Right 3-Plane Volumetric Minecraft Cloud Island Banks */}
        <div
          ref={leftCurtainRef}
          data-curtain="left"
          aria-hidden="true"
          className="absolute left-[-20vw] sm:left-[-14vw] top-1/2 -translate-y-1/2 w-[108vw] sm:w-[84vw]"
          style={{ zIndex: 'var(--z-clouds-near)' }}
        >
          <VoxelCurtainBank side="left" config={config} />
        </div>

        <div
          ref={rightCurtainRef}
          data-curtain="right"
          aria-hidden="true"
          className="absolute right-[-20vw] sm:right-[-14vw] top-1/2 -translate-y-1/2 w-[108vw] sm:w-[84vw]"
          style={{ zIndex: 'var(--z-clouds-near)' }}
        >
          <VoxelCurtainBank side="right" config={config} />
        </div>

        {/* Lower Volumetric Cloud Floor */}
        <div
          ref={floorShelfRef}
          data-curtain="floor"
          aria-hidden="true"
          className="absolute -bottom-10 inset-x-0 mx-auto flex max-w-7xl justify-between px-2 sm:px-6"
          style={{ zIndex: 'var(--z-clouds-near)' }}
        >
          <div className="animate-cloud-slow w-76 sm:w-[30rem] opacity-90">
            <VoxelHorizonShelf side="left" config={config} />
          </div>
          <div className="animate-cloud-mid w-76 sm:w-[30rem] opacity-90">
            <VoxelHorizonShelf side="right" config={config} />
          </div>
        </div>

        {/* Centered Biome Reveal Heading (emerges from behind parting near-plane clouds) */}
        <div
          ref={textRef}
          data-veil-marker
          className="relative mx-auto w-full max-w-4xl px-6 text-center pointer-events-none select-none"
          style={{ zIndex: 26 }}
        >
          <h2
            className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-[-0.035em] leading-[1.04]"
            style={{
              color: config.titleColor,
              textShadow: config.titleTextShadow,
            }}
          >
            {title}
          </h2>
        </div>

        {/* Bottom atmospheric dissolve into next dark biome */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48"
          style={{
            zIndex: 44,
            background:
              'linear-gradient(180deg, rgba(6,7,10,0) 0%, rgba(6,7,10,0.68) 65%, #06070A 100%)',
          }}
          aria-hidden="true"
        />
      </div>
    </section>
  );
}

export default CloudVeilTransition;
