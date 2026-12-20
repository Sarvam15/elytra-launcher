import {
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useSound } from '@/audio/SoundProvider';
import { MatrixDotLoader } from '@/components/motion/MatrixDotLoader';

export type VoxelButtonVariant = 'primary' | 'emerald' | 'glass' | 'ghost';
export type VoxelButtonSize = 'md' | 'lg';

export interface VoxelButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: VoxelButtonVariant;
  size?: VoxelButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<VoxelButtonVariant, string> = {
  primary:
    'voxel-bevel bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#059669] text-[#041B11] border border-[#6EE7B7]/40 hover:from-[#4ADE80] hover:via-[#10B981] hover:to-[#047857] disabled:from-[#065F46] disabled:to-[#064E3B] disabled:text-[#A7F3D0]/70',
  emerald:
    'cta-emerald-gem text-[#F8FAFC] disabled:text-[#A7F3D0]/70',
  glass:
    'voxel-bevel bg-[#161B28]/85 text-[#F8FAFC] border border-white/15 backdrop-blur-md hover:bg-[#1E2536]/95 hover:border-white/25 disabled:bg-[#10131C]/60 disabled:text-[#94A3B8]',
  ghost:
    'bg-transparent text-[#CBD5E1] border border-transparent hover:bg-white/[0.06] hover:border-white/20 hover:text-[#F8FAFC] disabled:text-[#64748B]',
};

const SIZE_CLASSES: Record<VoxelButtonSize, string> = {
  md: 'min-h-[44px] px-5 py-2.5 text-base',
  lg: 'min-h-[52px] px-6 py-3 text-base',
};

const CORNER_BRACKETS = [
  {
    key: 'tl',
    bracketClass: 'top-0 left-0 border-t-2 border-l-2 origin-top-left',
    hoverTranslateClass: 'group-hover:translate-x-[2px] group-hover:translate-y-[2px]',
    pipClass: 'top-0 left-0',
  },
  {
    key: 'tr',
    bracketClass: 'top-0 right-0 border-t-2 border-r-2 origin-top-right',
    hoverTranslateClass: 'group-hover:-translate-x-[2px] group-hover:translate-y-[2px]',
    pipClass: 'top-0 right-0',
  },
  {
    key: 'bl',
    bracketClass: 'bottom-0 left-0 border-b-2 border-l-2 origin-bottom-left',
    hoverTranslateClass: 'group-hover:translate-x-[2px] group-hover:-translate-y-[2px]',
    pipClass: 'bottom-0 left-0',
  },
  {
    key: 'br',
    bracketClass: 'bottom-0 right-0 border-b-2 border-r-2 origin-bottom-right',
    hoverTranslateClass: 'group-hover:-translate-x-[2px] group-hover:-translate-y-[2px]',
    pipClass: 'bottom-0 right-0',
  },
] as const;

const CORNER_THEME_CLASSES: Record<
  Exclude<VoxelButtonVariant, 'ghost'>,
  { bracket: string; pip: string }
> = {
  primary: {
    bracket: 'border-[#041B11]/60 group-hover:border-[#041B11]/95',
    pip: 'bg-[#ECFDF5]/80 shadow-[0_0_6px_rgba(236,253,245,0.75)]',
  },
  emerald: {
    bracket: 'border-[#A7F3D0]/45 group-hover:border-[#ECFDF5]/90',
    pip: 'bg-[#6EE7B7]/85 shadow-[0_0_8px_rgba(110,231,183,0.7)]',
  },
  glass: {
    bracket: 'border-white/25 group-hover:border-[#34D399]/80',
    pip: 'bg-[#34D399]/85 shadow-[0_0_8px_rgba(52,211,153,0.65)]',
  },
};

type ButtonStyleVars = CSSProperties & {
  '--btn-x'?: string;
  '--btn-y'?: string;
};

/**
 * 3D beveled tactile launcher CTA button with instant pointerdown press depression,
 * pointer-following radial sheen, hover light sweep, viewfinder corner brackets, and WebAudio feedback.
 */
export function VoxelButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  style,
  type = 'button',
  onPointerEnter,
  onPointerMove,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onBlur,
  ...rest
}: VoxelButtonProps) {
  const sound = useSound();
  const [isPressed, setIsPressed] = useState(false);
  const isInteractive = !disabled && !loading;

  const updatePointerVars = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    event.currentTarget.style.setProperty('--btn-x', `${x.toFixed(1)}px`);
    event.currentTarget.style.setProperty('--btn-y', `${y.toFixed(1)}px`);
  };

  const handlePointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
    if (isInteractive) {
      updatePointerVars(event);
      sound.playHover(2);
    }
    onPointerEnter?.(event);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (isInteractive) {
      updatePointerVars(event);
    }
    onPointerMove?.(event);
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (isInteractive) {
      updatePointerVars(event);
      setIsPressed(true);
      sound.playTick();
    }
    onPointerDown?.(event);
  };

  const releasePress = () => {
    if (isPressed) {
      setIsPressed(false);
    }
  };

  const mergedStyle: ButtonStyleVars = {
    '--btn-x': '50%',
    '--btn-y': '50%',
    ...(isPressed && isInteractive && variant !== 'ghost'
      ? {
          boxShadow:
            'inset 0 2px 4px rgba(0, 0, 0, 0.45), inset 0 -1px 0 rgba(255, 255, 255, 0.14)',
        }
      : undefined),
    ...style,
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-pressed={isPressed ? 'true' : 'false'}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={(event) => {
        releasePress();
        onPointerUp?.(event);
      }}
      onPointerLeave={(event) => {
        releasePress();
        onPointerLeave?.(event);
      }}
      onPointerCancel={(event) => {
        releasePress();
        onPointerCancel?.(event);
      }}
      onBlur={(event) => {
        releasePress();
        onBlur?.(event);
      }}
      className={[
        'group relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-[8px] font-semibold tracking-[-0.01em] select-none',
        'transition-[transform,background-color,border-color,box-shadow,opacity] duration-[110ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        'focus-visible:outline-2 focus-visible:outline-[#10B981] focus-visible:outline-offset-[3px]',
        isInteractive
          ? 'cursor-pointer active:scale-[0.975] active:translate-y-[2px] motion-reduce:transform-none'
          : 'cursor-not-allowed opacity-55',
        isPressed && isInteractive
          ? 'scale-[0.975] translate-y-[2px] motion-reduce:transform-none'
          : '',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={mergedStyle}
      {...rest}
    >
      {/* Live LiquidGL Emerald Glass Backdrop Layer (fallback blur+tint if WebGL unavailable) */}
      {variant === 'emerald' && (
        <span
          aria-hidden="true"
          className="emerald-liquid-glass pointer-events-none absolute inset-0 z-[1] rounded-[inherit]"
          style={{
            backgroundColor: 'rgba(6, 78, 59, 0.34)',
            backdropFilter: 'blur(12px) saturate(165%)',
            WebkitBackdropFilter: 'blur(12px) saturate(165%)',
          }}
        />
      )}

      {/* Cursor-following local radial highlight sheen */}
      {isInteractive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[4] opacity-0 transition-opacity duration-200 group-hover:opacity-100 motion-reduce:hidden"
          style={{
            background:
              variant === 'primary'
                ? 'radial-gradient(140px circle at var(--btn-x, 50%) var(--btn-y, 50%), rgba(236, 253, 245, 0.28), transparent 72%)'
                : variant === 'emerald'
                  ? 'radial-gradient(155px circle at var(--btn-x, 50%) var(--btn-y, 50%), rgba(167, 243, 208, 0.34), rgba(163, 230, 53, 0.14) 44%, transparent 74%)'
                  : 'radial-gradient(140px circle at var(--btn-x, 50%) var(--btn-y, 50%), rgba(248, 250, 252, 0.14), transparent 72%)',
          }}
        />
      )}

      {/* Hover light sweep (emerald uses its crystalline glint sweep in .cta-emerald-gem) */}
      {isInteractive && variant !== 'emerald' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
        />
      )}

      {/* Chamfered corner lock brackets inspired by KPRverse btn-main */}
      {variant !== 'ghost' && (
        <>
          <span
            aria-hidden="true"
            className={[
              'pointer-events-none absolute inset-1 transition-[inset,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
              isInteractive ? 'group-hover:inset-[6px] group-active:inset-[7px]' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {CORNER_BRACKETS.map((corner) => (
              <span
                key={corner.key}
                className={[
                  'absolute h-2 w-2 transition-[transform,border-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none',
                  corner.bracketClass,
                  CORNER_THEME_CLASSES[variant].bracket,
                  isInteractive
                    ? `${corner.hoverTranslateClass} group-hover:scale-90`
                    : 'opacity-70',
                ].join(' ')}
              />
            ))}
          </span>

          {isInteractive && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 opacity-0 transition-[inset,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:inset-0 group-hover:opacity-100 motion-reduce:hidden"
            >
              {CORNER_BRACKETS.map((corner) => (
                <span
                  key={corner.key}
                  className={[
                    'absolute h-[3px] w-[3px] rounded-[1px]',
                    corner.pipClass,
                    CORNER_THEME_CLASSES[variant].pip,
                  ].join(' ')}
                />
              ))}
            </span>
          )}
        </>
      )}

      {/* Button content */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {loading ? (
          <VoxelSpinner variant={variant} />
        ) : (
          leftIcon && <span className="inline-flex shrink-0 items-center">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!loading && rightIcon && (
          <span className="inline-flex shrink-0 items-center">{rightIcon}</span>
        )}
      </span>
    </button>
  );
}

function VoxelSpinner({ variant }: { variant: VoxelButtonVariant }) {
  const activeColor =
    variant === 'primary'
      ? '#041B11'
      : variant === 'emerald'
        ? '#F8FAFC'
        : '#34D399';
  const baseColor =
    variant === 'primary'
      ? 'rgba(4, 27, 17, 0.28)'
      : 'rgba(248, 250, 252, 0.25)';

  return (
    <MatrixDotLoader
      variant="orbit"
      size={2}
      gap={2}
      activeColor={activeColor}
      baseColor={baseColor}
    />
  );
}
