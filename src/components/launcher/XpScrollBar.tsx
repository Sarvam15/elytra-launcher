import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import ScrollTrigger from 'gsap/ScrollTrigger';
import liquidGL, { type LiquidGLLensInstance } from 'liquid-gl';
import type { BiomeId } from '@/types/elytra';

gsap.registerPlugin(ScrollTrigger);

export interface XpScrollBarProps {
  /** Optional controlled scroll progress (0..1). Tracks window scroll when omitted. */
  progress?: number;
  /** Optional explicit biome override; derived from elevation when omitted. */
  activeBiome?: BiomeId;
  /** Optional visibility override; defaults to showing right from LVL 01 on Hero. */
  visible?: boolean;
  /** Optional click handler on the level & world telemetry pill. */
  onPillClick?: () => void;
  className?: string;
}

const TOTAL_NOTCHES = 18;

interface BiomeMeta {
  label: string;
  colorHex: string;
  borderRgba: string;
  glowRgba: string;
  edgeGlowOuter: string;
  edgeGlowSoft: string;
  edgeGlowInner: string;
  focusOutlineClass: string;
  notchShadow: string;
}

const COLOR_TRANSITION =
  'transition-[color,background-color,border-color,box-shadow] duration-500 ease-in-out motion-reduce:transition-none';

const BIOME_META: Record<BiomeId, BiomeMeta> = {
  sky: {
    label: 'Sky Aether',
    colorHex: '#38BDF8',
    borderRgba: 'rgba(56, 189, 248, 0.56)',
    glowRgba: 'rgba(56, 189, 248, 0.78)',
    edgeGlowOuter: 'rgba(56, 189, 248, 0.42)',
    edgeGlowSoft: 'rgba(56, 189, 248, 0.24)',
    edgeGlowInner: 'rgba(56, 189, 248, 0.22)',
    focusOutlineClass: 'focus-visible:outline-[#38BDF8]',
    notchShadow: '0 0 8px rgba(56, 189, 248, 0.55)',
  },
  overworld: {
    label: 'Overworld',
    colorHex: '#A3E635',
    borderRgba: 'rgba(163, 230, 53, 0.56)',
    glowRgba: 'rgba(163, 230, 53, 0.78)',
    edgeGlowOuter: 'rgba(163, 230, 53, 0.42)',
    edgeGlowSoft: 'rgba(163, 230, 53, 0.24)',
    edgeGlowInner: 'rgba(163, 230, 53, 0.22)',
    focusOutlineClass: 'focus-visible:outline-[#A3E635]',
    notchShadow: '0 0 8px rgba(163, 230, 53, 0.55)',
  },
  redstone: {
    label: 'Nether',
    colorHex: '#F97316',
    borderRgba: 'rgba(249, 115, 22, 0.6)',
    glowRgba: 'rgba(249, 115, 22, 0.82)',
    edgeGlowOuter: 'rgba(249, 115, 22, 0.46)',
    edgeGlowSoft: 'rgba(249, 115, 22, 0.28)',
    edgeGlowInner: 'rgba(249, 115, 22, 0.24)',
    focusOutlineClass: 'focus-visible:outline-[#F97316]',
    notchShadow: '0 0 8px rgba(249, 115, 22, 0.58)',
  },
  end: {
    label: 'End Dimension',
    colorHex: '#A855F7',
    borderRgba: 'rgba(168, 85, 247, 0.62)',
    glowRgba: 'rgba(168, 85, 247, 0.84)',
    edgeGlowOuter: 'rgba(168, 85, 247, 0.48)',
    edgeGlowSoft: 'rgba(168, 85, 247, 0.3)',
    edgeGlowInner: 'rgba(168, 85, 247, 0.26)',
    focusOutlineClass: 'focus-visible:outline-[#A855F7]',
    notchShadow: '0 0 8px rgba(168, 85, 247, 0.58)',
  },
};

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function resolveBiomeFromProgress(progress: number): BiomeId {
  if (progress < 0.26) return 'sky';
  if (progress < 0.62) return 'overworld';
  if (progress < 0.84) return 'redstone';
  return 'end';
}

export function XpScrollBar({
  progress,
  activeBiome,
  visible,
  onPillClick,
  className = '',
}: XpScrollBarProps) {
  const asideRef = useRef<HTMLElement | null>(null);
  const [measuredProgress, setMeasuredProgress] = useState<number>(0);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setEntered(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const asideEl = asideRef.current;
    if (!asideEl || typeof window === 'undefined') return undefined;

    let cancelled = false;
    let idleId = 0;
    let lenses: LiquidGLLensInstance[] = [];

    const initGlass = () => {
      if (cancelled || lenses.length > 0) return;
      const targetEl = asideEl.querySelector<HTMLElement>('.xp-liquid-glass');
      const rect = targetEl?.getBoundingClientRect();
      if (!targetEl || !rect || rect.width === 0 || rect.height === 0) return;

      try {
        const result = liquidGL({
          target: '.xp-liquid-glass',
          snapshot: 'body',
          resolution: 0.5,
          zIndex: 2,
          content: false,
          refraction: 0.024,
          aberration: 0.12,
          bevelDepth: 0.14,
          bevelWidth: 0.18,
          frost: 2.2,
          magnify: 1.02,
          shadow: false,
          specular: true,
          reveal: 'none',
          tint: 'rgba(9, 11, 18, 0.36)',
        });

        if (cancelled) {
          const cleanupList = Array.isArray(result) ? result : result ? [result] : [];
          cleanupList.forEach((lens) => lens?.destroy?.());
          return;
        }

        lenses = Array.isArray(result) ? result : result ? [result] : [];
        if (!(window as { __elytraLiquidSynced?: boolean }).__elytraLiquidSynced) {
          (window as { __elytraLiquidSynced?: boolean }).__elytraLiquidSynced = true;
          liquidGL.syncWith?.({ gsap, ScrollTrigger });
        }
      } catch {
        // Fallback CSS glass pill styling remains active if GPU init is unavailable
      }
    };

    // Stagger idle initialization cleanly after OpeningBlockReveal and header liquidGL settle
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(initGlass, { timeout: 220 });
      } else {
        initGlass();
      }
    }, 1520);

    const handleResize = () => {
      if (!lenses.length) {
        initGlass();
      } else {
        lenses.forEach((lens) => lens?.updateMetrics?.());
      }
    };
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleId && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
      window.removeEventListener('resize', handleResize);
      lenses.forEach((lens) => {
        try {
          lens?.destroy?.();
        } catch {
          // Ignore teardown errors
        }
      });
    };
  }, []);

  useEffect(() => {
    if (typeof progress === 'number') {
      return;
    }

    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollableHeight = doc.scrollHeight - window.innerHeight;
      if (scrollableHeight <= 0) {
        setMeasuredProgress(0);
        return;
      }
      const next = clamp01(window.scrollY / scrollableHeight);
      setMeasuredProgress((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
    };

    const handleScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [progress]);

  const effectiveProgress = clamp01(typeof progress === 'number' ? progress : measuredProgress);
  const isBarVisible = (typeof visible === 'boolean' ? visible : true) && entered;
  const isPillVisible = isBarVisible;
  const xpLevel = Math.max(1, Math.min(50, Math.round(1 + effectiveProgress * 49)));
  const biomeId = activeBiome ?? resolveBiomeFromProgress(effectiveProgress);
  const biome = BIOME_META[biomeId];
  const filledNotches = Math.round(effectiveProgress * TOTAL_NOTCHES);
  const partialRemainder = effectiveProgress * TOTAL_NOTCHES - Math.floor(effectiveProgress * TOTAL_NOTCHES);
  const activePartialIndex =
    effectiveProgress > 0 && effectiveProgress < 1
      ? Math.min(TOTAL_NOTCHES - 1, Math.floor(effectiveProgress * TOTAL_NOTCHES))
      : -1;

  const formattedLevel = `LVL ${String(xpLevel).padStart(2, '0')}`;

  const pillContent = (
    <div
      className={[
        isPillVisible ? 'pointer-events-auto' : 'pointer-events-none',
        'relative inline-flex min-h-[44px] max-w-full items-center gap-2.5 sm:gap-3 rounded-[var(--radius-inner)] px-4 py-1.5',
      ].join(' ')}
    >
      {/* WebGPU/WebGL liquidGL glass lens background */}
      <span
        aria-hidden="true"
        className="xp-liquid-glass pointer-events-none absolute inset-0 z-[2] rounded-[var(--radius-inner)]"
        style={{
          backgroundColor: 'rgba(9, 11, 18, 0.48)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      />

      {/* Synchronized biome colored outer edge glow + specular glass rim */}
      <span
        data-liquid-ignore
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[4] rounded-[var(--radius-inner)] border ${COLOR_TRANSITION}`}
        style={{
          borderColor: biome.borderRgba,
          boxShadow: `0 0 18px 1px ${biome.edgeGlowOuter}, 0 0 36px -4px ${biome.edgeGlowSoft}, 0 8px 24px -8px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 12px -2px ${biome.edgeGlowInner}`,
        }}
      />

      {/* Foreground telemetry sitting cleanly above liquidGL canvas & edge rim */}
      <span
        data-liquid-ignore
        className={`relative z-[6] flex items-center gap-1.5 font-mono text-xs font-semibold tracking-tight ${COLOR_TRANSITION}`}
        style={{ color: biome.colorHex }}
      >
        <span
          className={`inline-block h-2 w-2 rounded-[2px] ${COLOR_TRANSITION}`}
          style={{
            backgroundColor: biome.colorHex,
            boxShadow: `0 0 8px ${biome.glowRgba}`,
          }}
          aria-hidden="true"
        />
        {formattedLevel}
      </span>

      <span
        data-liquid-ignore
        className="relative z-[6] h-3.5 w-px bg-[var(--hairline-strong)]"
        aria-hidden="true"
      />

      <span
        data-liquid-ignore
        className="relative z-[6] inline-flex items-center gap-1.5 truncate font-mono text-xs font-medium text-[var(--ink-secondary)]"
      >
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${COLOR_TRANSITION}`}
          style={{
            backgroundColor: biome.colorHex,
            boxShadow: `0 0 8px ${biome.glowRgba}`,
          }}
          aria-hidden="true"
        />
        <span className="truncate">{biome.label}</span>
      </span>
    </div>
  );

  return (
    <aside
      ref={asideRef}
      aria-label="Minecraft experience scroll telemetry"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[var(--z-chrome-xp)] flex flex-col items-center ${className}`}
    >
      <div
        role="progressbar"
        data-liquid-ignore
        aria-label="World descent XP progress"
        aria-valuemin={1}
        aria-valuemax={50}
        aria-valuenow={xpLevel}
        aria-valuetext={`${formattedLevel}, ${biome.label}`}
        aria-hidden={!isBarVisible}
        className={[
          'fixed inset-x-0 top-0 grid h-[3px] w-full gap-[2px] bg-[#090B11]/88',
          'transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          isBarVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0',
        ].join(' ')}
        style={{
          gridTemplateColumns: `repeat(${TOTAL_NOTCHES}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: TOTAL_NOTCHES }, (_, index) => {
          const isFull = index < filledNotches;
          const isPartial = !isFull && index === activePartialIndex && partialRemainder > 0.15;
          const notchOpacity = isFull ? 1 : isPartial ? Math.max(0.35, partialRemainder) : 0;

          return (
            <div
              key={index}
              className="relative h-[3px] overflow-hidden bg-white/[0.06]"
            >
              <div
                className="h-full w-full"
                style={{ opacity: notchOpacity }}
              >
                <div
                  className={`h-full w-full ${COLOR_TRANSITION}`}
                  style={{
                    backgroundColor: biome.colorHex,
                    boxShadow: isFull ? biome.notchShadow : 'none',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div
        aria-hidden={!isPillVisible}
        className={[
          'mt-2.5 hidden justify-center px-3 sm:px-6 lg:flex',
          'transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          isPillVisible
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-4 opacity-0',
        ].join(' ')}
      >
        {onPillClick ? (
          <button
            type="button"
            onClick={onPillClick}
            tabIndex={isPillVisible ? 0 : -1}
            className={[
              `rounded-[var(--radius-inner)] focus:outline-none focus-visible:outline-2 ${biome.focusOutlineClass}`,
              isPillVisible ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none',
            ].join(' ')}
            title="Jump biome waypoint"
          >
            {pillContent}
          </button>
        ) : (
          pillContent
        )}
      </div>
    </aside>
  );
}
