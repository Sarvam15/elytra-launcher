import { useEffect, useRef } from 'react';
import type { BiomeId } from '@/types/elytra';

export interface HudBiomeFrameProps {
  progress?: number;
  activeBiome: BiomeId;
  visible?: boolean;
  inspecting?: boolean;
  canInspect?: boolean;
  className?: string;
}

interface BiomeFrameTheme {
  strokeHex: string;
  glowRgba: string;
  pillBorderRgba: string;
  pillActiveBgRgba: string;
  label: string;
}

const BIOME_FRAME_THEME: Record<BiomeId, BiomeFrameTheme> = {
  sky: {
    strokeHex: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    pillBorderRgba: 'rgba(56, 189, 248, 0.34)',
    pillActiveBgRgba: 'rgba(56, 189, 248, 0.14)',
    label: 'SKY',
  },
  overworld: {
    strokeHex: '#A3E635',
    glowRgba: 'rgba(163, 230, 53, 0.55)',
    pillBorderRgba: 'rgba(163, 230, 53, 0.34)',
    pillActiveBgRgba: 'rgba(163, 230, 53, 0.14)',
    label: 'OVW',
  },
  redstone: {
    strokeHex: '#F97316',
    glowRgba: 'rgba(249, 115, 22, 0.6)',
    pillBorderRgba: 'rgba(249, 115, 22, 0.38)',
    pillActiveBgRgba: 'rgba(249, 115, 22, 0.16)',
    label: 'NTH',
  },
  end: {
    strokeHex: '#A855F7',
    glowRgba: 'rgba(168, 85, 247, 0.6)',
    pillBorderRgba: 'rgba(168, 85, 247, 0.38)',
    pillActiveBgRgba: 'rgba(168, 85, 247, 0.16)',
    label: 'END',
  },
};

const EDGE_TICK_POSITIONS = [0, 0.25, 0.5, 0.75, 1] as const;

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function HudBiomeFrame({
  progress,
  activeBiome,
  visible = true,
  className = '',
}: HudBiomeFrameProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const yLevelRef = useRef<HTMLSpanElement | null>(null);
  const leftTickRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const rightTickRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const theme = BIOME_FRAME_THEME[activeBiome];
  const strokeHexRef = useRef(theme.strokeHex);
  strokeHexRef.current = theme.strokeHex;

  const clampedProgress = clamp01(typeof progress === 'number' ? progress : 0);
  const yLevel = Math.round(256 - clampedProgress * 320);

  // Direct DOM ref sync when `progress` is uncontrolled so scrolling avoids React re-renders
  useEffect(() => {
    if (typeof progress === 'number' || typeof window === 'undefined') return undefined;

    let rafId = 0;

    const applyDomProgress = () => {
      rafId = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const p = scrollable > 0 ? clamp01(window.scrollY / scrollable) : 0;

      if (railRef.current) {
        railRef.current.style.transform = `scaleY(${p})`;
      }
      if (yLevelRef.current) {
        yLevelRef.current.textContent = `Y:${Math.round(256 - p * 320)}`;
      }
      EDGE_TICK_POSITIONS.forEach((stop, index) => {
        const reached = p >= stop;
        const leftEl = leftTickRefs.current[index];
        const rightEl = rightTickRefs.current[index];
        const hex = strokeHexRef.current;
        if (leftEl) {
          leftEl.style.backgroundColor = reached ? hex : 'rgba(248, 250, 252, 0.14)';
          leftEl.style.opacity = reached ? '0.72' : '0.6';
        }
        if (rightEl) {
          rightEl.style.backgroundColor = reached ? hex : 'rgba(248, 250, 252, 0.14)';
          rightEl.style.opacity = reached ? '0.65' : '0.5';
        }
      });
    };

    const onScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(applyDomProgress);
      }
    };

    applyDomProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [progress, activeBiome]);

  const cornerTransition =
    'transition-colors duration-500 ease-in-out motion-reduce:transition-none';

  return (
    <div
      data-liquid-ignore
      aria-hidden="true"
      className={[
        'pointer-events-none fixed inset-0 z-[48] hidden sm:block',
        'transition-opacity duration-300 motion-reduce:transition-none',
        visible ? 'opacity-100' : 'opacity-0',
        className,
      ].join(' ')}
    >
      {/* KPR-inspired four corner L-bracket perimeter hairlines */}
      <div className="absolute inset-x-4 top-[84px] bottom-5 lg:inset-x-6">
        <span
          className={`absolute top-0 left-0 h-3.5 w-3.5 border-t border-l opacity-75 ${cornerTransition}`}
          style={{ borderColor: theme.strokeHex }}
        />
        <span
          className={`absolute top-0 right-0 h-3.5 w-3.5 border-t border-r opacity-75 ${cornerTransition}`}
          style={{ borderColor: theme.strokeHex }}
        />
        <span
          className={`absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l opacity-75 ${cornerTransition}`}
          style={{ borderColor: theme.strokeHex }}
        />
        <span
          className={`absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b opacity-75 ${cornerTransition}`}
          style={{ borderColor: theme.strokeHex }}
        />
      </div>

      {/* Far-left gutter vertical scaleY biome scroll progress rail */}
      <div className="absolute top-28 bottom-24 left-3 w-[2px] overflow-hidden rounded-full bg-white/[0.06]">
        <div
          ref={railRef}
          className="h-full w-full origin-top transition-[background-color,box-shadow] duration-500 ease-in-out motion-reduce:transition-none"
          style={{
            transform: `scaleY(${clampedProgress})`,
            backgroundColor: theme.strokeHex,
            boxShadow: `0 0 8px ${theme.glowRgba}`,
          }}
        />
      </div>

      {/* Subtle left vertical telemetry edge ticks */}
      <div className="absolute top-28 bottom-24 left-1.5 flex flex-col justify-between">
        {EDGE_TICK_POSITIONS.map((stop, index) => {
          const isReached = clampedProgress >= stop;
          return (
            <span
              key={`left-${stop}`}
              ref={(el) => {
                leftTickRefs.current[index] = el;
              }}
              className="block h-px w-1 transition-colors duration-500 ease-in-out motion-reduce:transition-none"
              style={{
                backgroundColor: isReached ? theme.strokeHex : 'rgba(248, 250, 252, 0.14)',
                opacity: isReached ? 0.72 : 0.6,
              }}
            />
          );
        })}
      </div>

      {/* Subtle right vertical telemetry edge ticks */}
      <div className="absolute top-28 right-1.5 bottom-24 flex flex-col items-end justify-between">
        {EDGE_TICK_POSITIONS.map((stop, index) => {
          const isReached = clampedProgress >= stop;
          return (
            <span
              key={`right-${stop}`}
              ref={(el) => {
                rightTickRefs.current[index] = el;
              }}
              className="block h-px w-1 transition-colors duration-500 ease-in-out motion-reduce:transition-none"
              style={{
                backgroundColor: isReached ? theme.strokeHex : 'rgba(248, 250, 252, 0.14)',
                opacity: isReached ? 0.65 : 0.5,
              }}
            />
          );
        })}
      </div>

      {/* Crisp rotated Y-coordinate telemetry in desktop left gutter */}
      <div className="absolute bottom-24 left-[18px] hidden items-center lg:flex">
        <span
          className="origin-bottom-left -rotate-90 font-mono text-[9px] font-medium tracking-[0.16em] whitespace-nowrap text-[#94A3B8]/85 uppercase tabular-nums select-none"
        >
          <span
            className="transition-colors duration-500 ease-in-out motion-reduce:transition-none"
            style={{ color: theme.strokeHex }}
          >
            {theme.label}
          </span>
          <span className="mx-1.5 text-white/25">/</span>
          <span ref={yLevelRef} className="text-[#E2E8F0]/90">
            Y:{yLevel}
          </span>
        </span>
      </div>
    </div>
  );
}

export default HudBiomeFrame;
