import type { FC } from 'react';
import { VEIL_THEMES, VoxelCurtainBank } from '@/components/clouds/CloudVeilTransition';

/**
 * Horizontal-only Left & Right volumetric cloud curtains inside the Hero sky-iris
 * transition using the exact same `VoxelCurtainBank` geometry, layer depth, and
 * palette as `CloudVeilTransition` (Page 2), so hero clouds glide horizontally
 * on the exact same plane into "INTO THE OVERWORLD".
 *
 * Keeps initial state invisible (`opacity-0 invisible`) until scrolled so the
 * initial OpeningBlockReveal & 3D Hero launch stay completely uncontested at 60fps.
 */
export const HeroHorizontalClouds: FC = () => {
  const config = VEIL_THEMES.overworld;

  return (
    <div
      data-hero-edge-clouds
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[16] overflow-hidden"
    >
      <div
        data-hero-cloud="left"
        className="opacity-0 absolute left-[-20vw] sm:left-[-14vw] top-1/2 -translate-y-1/2 w-[108vw] sm:w-[84vw] will-change-transform"
        style={{ zIndex: 'var(--z-clouds-near)' }}
      >
        <VoxelCurtainBank side="left" config={config} />
      </div>

      <div
        data-hero-cloud="right"
        className="opacity-0 absolute right-[-20vw] sm:right-[-14vw] top-1/2 -translate-y-1/2 w-[108vw] sm:w-[84vw] will-change-transform"
        style={{ zIndex: 'var(--z-clouds-near)' }}
      >
        <VoxelCurtainBank side="right" config={config} />
      </div>
    </div>
  );
};

const ORANO_WAVE_BLOCKS = [
  { left: '8%', top: '18px', w: 46, h: 10 },
  { left: '24%', top: '42px', w: 64, h: 12 },
  { left: '46%', top: '14px', w: 54, h: 10 },
  { left: '68%', top: '36px', w: 72, h: 12 },
  { left: '84%', top: '20px', w: 48, h: 10 },
] as const;

export interface OranoSectionSeamProps {
  accentHex?: string;
}

/**
 * Orano Page 1 ("Protect") -> Page 2 transition accent: draws a luminous 1px
 * horizon laser line from left-to-right alongside a sleek secondary hairline
 * and brief rectangular telemetry wave sweeping horizontally on scroll entry.
 */
export const OranoSectionSeam: FC<OranoSectionSeamProps> = ({
  accentHex = '#38BDF8',
}) => (
  <div
    data-orano-seam
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 top-0 z-[5] mx-auto max-w-7xl px-4 sm:px-6 lg:px-10"
  >
    {/* Top sweeping hairline matching Orano /protect Page 2 spec rules */}
    <div
      data-orano-line
      className="h-px w-full origin-left will-change-transform"
      style={{
        background: `linear-gradient(90deg, ${accentHex} 0%, rgba(255,255,255,0.22) 48%, transparent 100%)`,
        boxShadow: `0 0 14px ${accentHex}55`,
      }}
    />

    {/* Horizontal Orano wireframe secondary rule (no number/label) */}
    <div className="mt-4 flex justify-end">
      <div
        data-orano-subline
        className="hidden h-px w-32 origin-right bg-white/15 sm:block will-change-transform"
      />
    </div>

    {/* Brief rectangular Orano telemetry wave blocks sweeping sideways */}
    <div data-orano-wave className="relative h-14 w-full overflow-hidden opacity-0 will-change-transform">
      {ORANO_WAVE_BLOCKS.map((blk, idx) => (
        <span
          key={`orano-w-${idx}`}
          style={{
            left: blk.left,
            top: blk.top,
            width: blk.w,
            height: blk.h,
            backgroundColor: `${accentHex}26`,
            border: `1px solid ${accentHex}33`,
          }}
          className="absolute"
        />
      ))}
    </div>
  </div>
);

