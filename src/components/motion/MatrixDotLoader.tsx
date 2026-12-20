import type { CSSProperties, FC } from 'react';

export type MatrixDotVariant = 'scan' | 'twinkle' | 'orbit' | 'pulse';

export interface MatrixDotLoaderProps {
  variant?: MatrixDotVariant;
  rounded?: boolean;
  size?: number;
  gap?: number;
  cycleMs?: number;
  baseColor?: string;
  activeColor?: string;
  label?: string;
  className?: string;
}

const TWINKLE_ORDER = [7, 2, 11, 5, 14, 9, 0, 12, 3, 15, 6, 10, 13, 1, 8, 4] as const;
const ORBIT_RING = [1, 2, 7, 11, 14, 13, 8, 4] as const;
const ROUNDED_CORNERS = new Set([0, 3, 12, 15]);
const INNER_CORE = new Set([5, 6, 9, 10]);

function computeDelayMs(index: number, variant: MatrixDotVariant, cycleMs: number): number {
  switch (variant) {
    case 'scan':
      return Math.round((index % 4) * (cycleMs / 10));
    case 'twinkle': {
      const slot = TWINKLE_ORDER.indexOf(index as (typeof TWINKLE_ORDER)[number]);
      return Math.round((slot >= 0 ? slot : index) * (cycleMs / 16));
    }
    case 'orbit': {
      const ringIndex = ORBIT_RING.indexOf(index as (typeof ORBIT_RING)[number]);
      return ringIndex >= 0 ? Math.round(ringIndex * (cycleMs / 8)) : 0;
    }
    case 'pulse':
    default:
      return INNER_CORE.has(index) ? 0 : Math.round(cycleMs * 0.16);
  }
}

/**
 * Transitions.dev-inspired 4x4 matrix dot loader (`t-matrix`):
 * 16 pixel-crisp cells pulsing cleanly across scan, twinkle, orbit, or pulse cycles.
 */
export const MatrixDotLoader: FC<MatrixDotLoaderProps> = ({
  variant = 'orbit',
  rounded = false,
  size = 2,
  gap = 2,
  cycleMs = 1200,
  baseColor = 'rgba(203, 213, 225, 0.28)',
  activeColor = '#A3E635',
  label,
  className = '',
}) => {
  const containerStyle = {
    '--matrix-dot': `${size}px`,
    '--matrix-gap': `${gap}px`,
    '--matrix-cycle': `${cycleMs}ms`,
    '--matrix-base': baseColor,
    '--matrix-active': activeColor,
  } as CSSProperties;

  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`t-matrix shrink-0 ${className}`.trim()}
      style={containerStyle}
    >
      {Array.from({ length: 16 }, (_, index) => {
        const isGap = rounded && ROUNDED_CORNERS.has(index);
        const delayMs = computeDelayMs(index, variant, cycleMs);
        return (
          <i
            key={index}
            className={isGap ? 'is-gap' : undefined}
            style={{ '--d': delayMs } as CSSProperties}
          />
        );
      })}
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
};

export default MatrixDotLoader;
