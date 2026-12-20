import { useId, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type VoxelCloudStrataVariant = 'hero' | 'veil-sky' | 'veil-redstone';

export interface VoxelCloudStrataProps {
  variant?: VoxelCloudStrataVariant;
  className?: string;
}

export interface VoxelSlab {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VoxelDepthConfig {
  /** Horizontal 3D oblique extrusion for the receding side face */
  dx: number;
  /** Vertical 3D oblique extrusion for the moonlit top face */
  dy: number;
  /** Distinct underside shadow thickness (6px-12px) */
  undersideH: number;
}

export interface VoxelCloudPalette {
  topFace: string;
  topOpacity: number;
  topCrease: string;
  topCreaseOpacity: number;
  frontTop: string;
  frontBottom: string;
  frontOpacity: number;
  sideFace: string;
  sideBottom: string;
  sideOpacity: number;
  undersideTop: string;
  undersideBottom: string;
  undersideOpacity: number;
  rimGlow: string;
}

export interface VoxelIslandGradientIds {
  frontGradId: string;
  sideGradId: string;
  undersideGradId: string;
}

interface CloudClusterProps {
  slabs: readonly VoxelSlab[];
  viewBoxW: number;
  viewBoxH: number;
  palette: VoxelCloudPalette;
  depth: VoxelDepthConfig;
  className?: string;
  opacity?: number;
  showHalo?: boolean;
}

const VARIANT_PALETTES: Record<VoxelCloudStrataVariant, VoxelCloudPalette> = {
  hero: {
    topFace: '#CBD5E1',
    topOpacity: 0.62,
    topCrease: '#E2E8F0',
    topCreaseOpacity: 0.42,
    frontTop: '#94A3B8',
    frontBottom: '#64748B',
    frontOpacity: 0.66,
    sideFace: '#475569',
    sideBottom: '#334155',
    sideOpacity: 0.72,
    undersideTop: '#334155',
    undersideBottom: '#1E293B',
    undersideOpacity: 0.88,
    rimGlow: 'rgba(163, 230, 53, 0.14)',
  },
  'veil-sky': {
    topFace: '#E2E8F0',
    topOpacity: 0.72,
    topCrease: '#F8FAFC',
    topCreaseOpacity: 0.52,
    frontTop: '#94A3B8',
    frontBottom: '#64748B',
    frontOpacity: 0.78,
    sideFace: '#475569',
    sideBottom: '#334155',
    sideOpacity: 0.84,
    undersideTop: '#334155',
    undersideBottom: '#1E293B',
    undersideOpacity: 0.92,
    rimGlow: 'rgba(163, 230, 53, 0.18)',
  },
  'veil-redstone': {
    topFace: '#CBD5E1',
    topOpacity: 0.58,
    topCrease: '#E2E8F0',
    topCreaseOpacity: 0.4,
    frontTop: '#94A3B8',
    frontBottom: '#64748B',
    frontOpacity: 0.7,
    sideFace: '#475569',
    sideBottom: '#334155',
    sideOpacity: 0.82,
    undersideTop: '#334155',
    undersideBottom: '#1E293B',
    undersideOpacity: 0.92,
    rimGlow: 'rgba(192, 132, 252, 0.24)',
  },
};

/**
 * Renders an authentic 3D Minecraft shader cloud island made of interlocking
 * rectangular prism slabs in 4 painter passes (underside -> side -> top -> front)
 * so internal overlaps fuse seamlessly while exposed crowns, shoulders, and
 * 6px-12px slate undersides retain crisp volumetric 3D depth.
 */
export function renderVoxelCloudIsland({
  slabs,
  originX = 0,
  originY = 0,
  depth,
  palette,
  gradIds,
  keyPrefix,
  leftStepAccent = false,
}: {
  slabs: readonly VoxelSlab[];
  originX?: number;
  originY?: number;
  depth: VoxelDepthConfig;
  palette: VoxelCloudPalette;
  gradIds: VoxelIslandGradientIds;
  keyPrefix: string;
  leftStepAccent?: boolean;
}) {
  const { dx, dy, undersideH } = depth;

  return (
    <g key={keyPrefix}>
      {/* Pass 1: 6px-12px deep slate underside shadow thickness */}
      {slabs.map((slab, idx) => {
        const sx = originX + slab.x;
        const sy = originY + slab.y;
        const bottomY = sy + slab.h;
        return (
          <g key={`${keyPrefix}-under-${idx}`}>
            <rect
              x={sx}
              y={bottomY}
              width={slab.w}
              height={undersideH}
              fill={`url(#${gradIds.undersideGradId})`}
              fillOpacity={palette.undersideOpacity}
            />
            <polygon
              points={`${sx + slab.w},${bottomY} ${sx + slab.w + dx},${bottomY - dy} ${sx + slab.w + dx},${bottomY - dy + undersideH} ${sx + slab.w},${bottomY + undersideH}`}
              fill={palette.undersideBottom}
              fillOpacity={palette.undersideOpacity}
            />
            <rect
              x={sx}
              y={bottomY + undersideH - 1.5}
              width={slab.w}
              height={1.5}
              fill={palette.rimGlow}
            />
          </g>
        );
      })}

      {/* Pass 2: 3D oblique receding right side faces */}
      {slabs.map((slab, idx) => {
        const sx = originX + slab.x;
        const sy = originY + slab.y;
        return (
          <polygon
            key={`${keyPrefix}-side-${idx}`}
            points={`${sx + slab.w},${sy} ${sx + slab.w + dx},${sy - dy} ${sx + slab.w + dx},${sy + slab.h - dy} ${sx + slab.w},${sy + slab.h}`}
            fill={`url(#${gradIds.sideGradId})`}
            fillOpacity={palette.sideOpacity}
          />
        );
      })}

      {/* Pass 3: Soft moonlit mist-silver top faces + top-front bevel crease */}
      {slabs.map((slab, idx) => {
        const sx = originX + slab.x;
        const sy = originY + slab.y;
        return (
          <g key={`${keyPrefix}-top-${idx}`}>
            <polygon
              points={`${sx},${sy} ${sx + dx},${sy - dy} ${sx + slab.w + dx},${sy - dy} ${sx + slab.w},${sy}`}
              fill={palette.topFace}
              fillOpacity={palette.topOpacity}
            />
            <rect
              x={sx}
              y={sy - 1.4}
              width={slab.w}
              height={1.6}
              fill={palette.topCrease}
              fillOpacity={palette.topCreaseOpacity}
            />
          </g>
        );
      })}

      {/* Pass 4: Crisp translucent lit front faces */}
      {slabs.map((slab, idx) => {
        const sx = originX + slab.x;
        const sy = originY + slab.y;
        return (
          <g key={`${keyPrefix}-front-${idx}`}>
            <rect
              x={sx}
              y={sy}
              width={slab.w}
              height={slab.h}
              fill={`url(#${gradIds.frontGradId})`}
              fillOpacity={palette.frontOpacity}
            />
            {leftStepAccent && (
              <rect
                x={sx}
                y={sy}
                width={2}
                height={slab.h}
                fill={palette.topCrease}
                fillOpacity={0.16}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

const CLUSTER_HORIZON_DRIFT_A: readonly VoxelSlab[] = [
  { x: 34, y: 10, w: 56, h: 12 },
  { x: 12, y: 18, w: 112, h: 14 },
  { x: 96, y: 12, w: 40, h: 12 },
];

const CLUSTER_HORIZON_DRIFT_B: readonly VoxelSlab[] = [
  { x: 22, y: 10, w: 44, h: 10 },
  { x: 74, y: 12, w: 48, h: 12 },
  { x: 8, y: 18, w: 124, h: 14 },
];

const CLUSTER_WIDE_SHELF: readonly VoxelSlab[] = [
  { x: 52, y: 12, w: 72, h: 16 },
  { x: 22, y: 24, w: 144, h: 20 },
  { x: 132, y: 16, w: 52, h: 16 },
  { x: 8, y: 38, w: 188, h: 20 },
  { x: 44, y: 52, w: 104, h: 12 },
];

const CLUSTER_STEPPED_TOWER: readonly VoxelSlab[] = [
  { x: 56, y: 10, w: 68, h: 18 },
  { x: 26, y: 24, w: 124, h: 20 },
  { x: 120, y: 18, w: 48, h: 16 },
  { x: 8, y: 38, w: 168, h: 22 },
  { x: 32, y: 52, w: 96, h: 12 },
];

const CLUSTER_FLANK_LEFT: readonly VoxelSlab[] = [
  { x: 64, y: 12, w: 88, h: 20 },
  { x: 26, y: 28, w: 164, h: 24 },
  { x: 152, y: 20, w: 64, h: 20 },
  { x: 8, y: 44, w: 224, h: 24 },
  { x: 42, y: 60, w: 136, h: 14 },
];

const CLUSTER_FLANK_RIGHT: readonly VoxelSlab[] = [
  { x: 78, y: 12, w: 80, h: 20 },
  { x: 18, y: 22, w: 72, h: 18 },
  { x: 38, y: 28, w: 168, h: 24 },
  { x: 8, y: 44, w: 224, h: 24 },
  { x: 56, y: 60, w: 128, h: 14 },
];

export function VoxelCloudCluster({
  slabs,
  viewBoxW,
  viewBoxH,
  palette,
  depth,
  className = '',
  opacity = 1,
  showHalo = true,
}: CloudClusterProps) {
  const uid = useId().replace(/:/g, '');
  const frontGradId = `voxel-front-${uid}`;
  const sideGradId = `voxel-side-${uid}`;
  const undersideGradId = `voxel-under-${uid}`;
  const haloGradId = `voxel-halo-${uid}`;

  return (
    <svg
      viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ opacity }}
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
        {showHalo && (
          <radialGradient id={haloGradId} cx="50%" cy="54%" r="52%">
            <stop offset="0%" stopColor={palette.topFace} stopOpacity="0.14" />
            <stop offset="65%" stopColor={palette.frontBottom} stopOpacity="0.06" />
            <stop offset="100%" stopColor={palette.undersideBottom} stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {showHalo && (
        <ellipse
          cx={viewBoxW / 2}
          cy={viewBoxH / 2}
          rx={viewBoxW * 0.46}
          ry={viewBoxH * 0.42}
          fill={`url(#${haloGradId})`}
        />
      )}

      {renderVoxelCloudIsland({
        slabs,
        depth,
        palette,
        gradIds: { frontGradId, sideGradId, undersideGradId },
        keyPrefix: `cluster-${uid}`,
        leftStepAccent: true,
      })}
    </svg>
  );
}

export function VoxelCloudStrata({
  variant = 'hero',
  className = '',
}: VoxelCloudStrataProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const palette = VARIANT_PALETTES[variant];

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container) return;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const leftEls = container.querySelectorAll<HTMLElement>('[data-part="left"]');
        const rightEls = container.querySelectorAll<HTMLElement>('[data-part="right"]');
        const centerEls = container.querySelectorAll<HTMLElement>('[data-part="center"]');

        if (variant === 'hero') {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: container,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.85,
              invalidateOnRefresh: true,
            },
          });

          tl.to(
            leftEls,
            {
              xPercent: -46,
              yPercent: -26,
              scale: 1.22,
              autoAlpha: 0.14,
              ease: 'none',
              stagger: { amount: 0.12, from: 'start' },
            },
            0,
          )
            .to(
              rightEls,
              {
                xPercent: 46,
                yPercent: -26,
                scale: 1.22,
                autoAlpha: 0.14,
                ease: 'none',
                stagger: { amount: 0.12, from: 'start' },
              },
              0,
            )
            .to(
              centerEls,
              {
                yPercent: -18,
                scale: 1.12,
                autoAlpha: 0.25,
                ease: 'none',
              },
              0,
            );
        } else {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: container,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.9,
              invalidateOnRefresh: true,
            },
          });

          tl.fromTo(
            leftEls,
            { xPercent: -34, yPercent: 16, scale: 0.92, autoAlpha: 0.35 },
            { xPercent: 4, yPercent: 0, scale: 1.04, autoAlpha: 1, ease: 'none', duration: 0.45 },
            0,
          )
            .fromTo(
              rightEls,
              { xPercent: 34, yPercent: 16, scale: 0.92, autoAlpha: 0.35 },
              { xPercent: -4, yPercent: 0, scale: 1.04, autoAlpha: 1, ease: 'none', duration: 0.45 },
              0,
            )
            .fromTo(
              centerEls,
              { yPercent: 20, scale: 0.92, autoAlpha: 0.4 },
              { yPercent: 0, scale: 1.02, autoAlpha: 0.95, ease: 'none', duration: 0.45 },
              0,
            )
            .to(
              leftEls,
              { xPercent: -56, yPercent: -34, scale: 1.26, autoAlpha: 0, ease: 'none', duration: 0.55 },
              0.45,
            )
            .to(
              rightEls,
              { xPercent: 56, yPercent: -34, scale: 1.26, autoAlpha: 0, ease: 'none', duration: 0.55 },
              0.45,
            )
            .to(
              centerEls,
              { yPercent: -24, scale: 1.18, autoAlpha: 0, ease: 'none', duration: 0.55 },
              0.45,
            );
        }
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        const allParts = container.querySelectorAll<HTMLElement>('[data-part]');
        gsap.set(allParts, {
          clearProps: 'transform',
          autoAlpha: variant === 'hero' ? 0.55 : 0.68,
        });
      });

      return () => {
        mm.revert();
      };
    },
    { scope: containerRef, dependencies: [variant] },
  );

  const isHero = variant === 'hero';

  return (
    <div
      ref={containerRef}
      data-variant={variant}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${
        isHero ? 'opacity-65 md:opacity-100' : ''
      } ${className}`}
    >
      {/* Stratum 1: Horizon (farthest, small distant floating voxel drifts) */}
      <div
        data-strata="horizon"
        className="absolute inset-x-0 bottom-[14%] sm:bottom-[18%]"
        style={{ zIndex: 'var(--z-clouds-far)' }}
      >
        <div data-part="center" className="relative mx-auto flex w-full max-w-7xl justify-between px-6">
          <div className="animate-cloud-slow w-40 sm:w-56">
            <VoxelCloudCluster
              slabs={CLUSTER_HORIZON_DRIFT_A}
              viewBoxW={156}
              viewBoxH={44}
              palette={palette}
              depth={{ dx: 5, dy: 3, undersideH: 6 }}
              opacity={isHero ? 0.5 : 0.48}
              className="w-full h-auto"
            />
          </div>
          <div className="animate-cloud-mid hidden sm:block w-52">
            <VoxelCloudCluster
              slabs={CLUSTER_HORIZON_DRIFT_B}
              viewBoxW={148}
              viewBoxH={44}
              palette={palette}
              depth={{ dx: 5, dy: 3, undersideH: 6 }}
              opacity={isHero ? 0.46 : 0.42}
              className="w-full h-auto"
            />
          </div>
          <div className="animate-cloud-slow w-36 sm:w-52">
            <VoxelCloudCluster
              slabs={CLUSTER_HORIZON_DRIFT_A}
              viewBoxW={156}
              viewBoxH={44}
              palette={palette}
              depth={{ dx: 5, dy: 3, undersideH: 6 }}
              opacity={isHero ? 0.48 : 0.46}
              className="w-full h-auto"
            />
          </div>
        </div>
      </div>

      {/* Stratum 2: Mid-Far (stepped volumetric voxel islands) */}
      <div
        data-strata="mid-far"
        className="absolute inset-0"
        style={{ zIndex: 12 }}
      >
        <div
          data-part="left"
          className="absolute top-[15%] -left-6 sm:left-[4%] w-52 sm:w-72"
        >
          <div className="animate-cloud-mid">
            <VoxelCloudCluster
              slabs={CLUSTER_WIDE_SHELF}
              viewBoxW={214}
              viewBoxH={80}
              palette={palette}
              depth={{ dx: 7, dy: 5, undersideH: 7 }}
              opacity={isHero ? 0.58 : 0.62}
              className="w-full h-auto"
            />
          </div>
        </div>
        <div
          data-part="right"
          className="absolute top-[20%] -right-6 sm:right-[5%] w-48 sm:w-68"
        >
          <div className="animate-cloud-slow">
            <VoxelCloudCluster
              slabs={CLUSTER_STEPPED_TOWER}
              viewBoxW={194}
              viewBoxH={80}
              palette={palette}
              depth={{ dx: 7, dy: 5, undersideH: 7 }}
              opacity={isHero ? 0.56 : 0.6}
              className="w-full h-auto"
            />
          </div>
        </div>
      </div>

      {/* Stratum 3: Mid-Near (3D moonlit voxel slabs with 8px-9px slate undersides) */}
      <div
        data-strata="mid-near"
        className="absolute inset-0"
        style={{ zIndex: 'var(--z-clouds-mid)' }}
      >
        <div
          data-part="left"
          className="absolute bottom-[25%] -left-8 sm:left-[2%] w-60 sm:w-88"
        >
          <div className="animate-cloud-slow">
            <VoxelCloudCluster
              slabs={CLUSTER_STEPPED_TOWER}
              viewBoxW={194}
              viewBoxH={82}
              palette={palette}
              depth={{ dx: 8, dy: 6, undersideH: 9 }}
              opacity={isHero ? 0.72 : 0.8}
              className="w-full h-auto"
            />
          </div>
        </div>
        <div
          data-part="right"
          className="absolute bottom-[27%] -right-8 sm:right-[2%] w-60 sm:w-[360px]"
        >
          <div className="animate-cloud-mid">
            <VoxelCloudCluster
              slabs={CLUSTER_WIDE_SHELF}
              viewBoxW={214}
              viewBoxH={82}
              palette={palette}
              depth={{ dx: 8, dy: 6, undersideH: 9 }}
              opacity={isHero ? 0.74 : 0.82}
              className="w-full h-auto"
            />
          </div>
        </div>
      </div>

      {/* Stratum 4: Foreground (framing 3D voxel flanks with 10px-11px slate undersides) */}
      <div
        data-strata="foreground"
        className="absolute inset-0"
        style={{ zIndex: 'var(--z-clouds-near)' }}
      >
        <div
          data-part="left"
          className="absolute -bottom-3 -left-14 sm:-left-8 w-68 sm:w-[410px]"
        >
          <div className="animate-cloud-mid">
            <VoxelCloudCluster
              slabs={CLUSTER_FLANK_LEFT}
              viewBoxW={254}
              viewBoxH={92}
              palette={palette}
              depth={{ dx: 10, dy: 7, undersideH: 10 }}
              opacity={isHero ? 0.82 : 0.9}
              className="w-full h-auto"
            />
          </div>
        </div>
        <div
          data-part="right"
          className="absolute -bottom-3 -right-14 sm:-right-8 w-68 sm:w-[410px]"
        >
          <div className="animate-cloud-slow">
            <VoxelCloudCluster
              slabs={CLUSTER_FLANK_RIGHT}
              viewBoxW={254}
              viewBoxH={92}
              palette={palette}
              depth={{ dx: 10, dy: 7, undersideH: 10 }}
              opacity={isHero ? 0.82 : 0.9}
              className="w-full h-auto"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default VoxelCloudStrata;
