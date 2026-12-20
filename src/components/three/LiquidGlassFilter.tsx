import type { FC } from 'react';

export interface LiquidGlassFilterProps {
  id?: string;
  turbulenceFrequency?: number;
  displacementScale?: number;
}

/**
 * Invisible SVG filter definition providing optical liquid-glass edge refraction
 * for focal docks and navigation surfaces (referenced via `url(#liquid-glass-refract)`).
 */
export const LiquidGlassFilter: FC<LiquidGlassFilterProps> = ({
  id = 'liquid-glass-refract',
  turbulenceFrequency = 0.014,
  displacementScale = 7,
}) => {
  const freq = `${turbulenceFrequency} ${turbulenceFrequency}`;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className="sr-only pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        <filter
          id={id}
          x="-12%"
          y="-12%"
          width="124%"
          height="124%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency={freq}
            numOctaves={2}
            seed={7}
            result="refractNoise"
          />
          <feGaussianBlur
            in="refractNoise"
            stdDeviation="1.6"
            result="softLensMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softLensMap"
            scale={displacementScale}
            xChannelSelector="R"
            yChannelSelector="G"
            result="refractedGlass"
          />
        </filter>
      </defs>
    </svg>
  );
};

export default LiquidGlassFilter;
