import { useCallback, useEffect, useRef, useState, type FC } from 'react';
import gsap from 'gsap';
import ScrollTrigger from 'gsap/ScrollTrigger';
import liquidGL, { type LiquidGLLensInstance } from 'liquid-gl';
import { Volume2, VolumeX } from 'lucide-react';
import { useSound } from '@/audio/SoundProvider';

gsap.registerPlugin(ScrollTrigger);

export interface OranoMenuSectionItem {
  id: string;
  index: string;
  label: string;
  subtitle: string;
}

export const ORANO_MENU_SECTIONS: readonly OranoMenuSectionItem[] = [
  { id: 'biome-sky', index: '01', label: 'Home', subtitle: 'Skyline Portal' },
  { id: 'cloud-veil-1', index: '02', label: 'Into The Overworld', subtitle: 'Volumetric Clouds' },
  { id: 'biome-overworld', index: '03', label: 'Launcher', subtitle: 'Command Center' },
  { id: 'section-crafting', index: '04', label: 'Subsystems', subtitle: '3×3 Craft Matrix' },
  { id: 'section-modpacks', index: '05', label: 'Curated Worlds', subtitle: 'Modpack Vault' },
  { id: 'biome-redstone', index: '06', label: 'Benchmarks', subtitle: 'Nether Frame Pacing' },
  { id: 'section-enderman', index: '07', label: 'Runtime Board', subtitle: 'Enderman Liquid Glass' },
  { id: 'biome-end', index: '08', label: 'Download', subtitle: 'End Citadel' },
] as const;

const MENU_GLITCH_BLOCKS = [
  { left: '6%', top: '14%', w: 54, h: 16, delay: '0s' },
  { left: '22%', top: '26%', w: 42, h: 20, delay: '0.7s' },
  { left: '72%', top: '18%', w: 68, h: 14, delay: '1.1s' },
  { left: '14%', top: '54%', w: 76, h: 18, delay: '0.4s' },
  { left: '58%', top: '44%', w: 48, h: 14, delay: '1.6s' },
  { left: '84%', top: '62%', w: 60, h: 18, delay: '0.9s' },
  { left: '34%', top: '76%', w: 64, h: 16, delay: '1.4s' },
  { left: '66%', top: '82%', w: 52, h: 14, delay: '0.2s' },
] as const;

const ORANO_CREST_DEPTH_LAYERS = Array.from({ length: 17 }, (_, idx) => {
  const z = idx - 8; // -8px .. +8px true extruded slices
  if (z === -8 || z === 8) {
    return { z, tone: 'brightness(1.06) drop-shadow(0 0 24px rgba(192,132,252,0.56))' };
  }
  const distNorm = Math.abs(z) / 8;
  const lum = (0.34 + (1 - distNorm) * 0.36).toFixed(2);
  return { z, tone: `brightness(${lum}) saturate(1.25)` };
});

export interface OranoHeaderBarProps {
  menuOpen: boolean;
  onGoHome: () => void;
  onToggleMenu: () => void;
}

/**
 * Minimalist 2-control Orano top navigation (no background bar container):
 * 1) Left "HOME" anchor with Nether-Portal purple vertical indicator bar
 * 2) Right "MENU / CLOSE" trigger with Orano's 6-bar CSS morph animation
 */
export const OranoHeaderBar: FC<OranoHeaderBarProps> = ({
  menuOpen,
  onGoHome,
  onToggleMenu,
}) => {
  const sound = useSound();
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const headerEl = headerRef.current;
    if (!headerEl || typeof window === 'undefined') return undefined;

    let cancelled = false;
    let idleId = 0;
    let lenses: LiquidGLLensInstance[] = [];

    const initHeaderGlass = () => {
      if (cancelled) return;
      try {
        const result = liquidGL({
          target: '.orano-liquid-glass',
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
          shadow: true,
          specular: true,
          reveal: 'none',
          tint: 'rgba(11, 15, 26, 0.36)',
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
        // Fallback CSS glass pill styling stays intact if GPU initialization fails
      }
    };

    // Defer DOM snapshotting cleanly right after OpeningBlockReveal (1150ms) finishes
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(initHeaderGlass, { timeout: 220 });
      } else {
        initHeaderGlass();
      }
    }, 1320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleId && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
      lenses.forEach((lens) => {
        try {
          lens?.destroy?.();
        } catch {
          // Ignore teardown errors
        }
      });
    };
  }, []);

  return (
    <header
      ref={headerRef}
      aria-label="Primary Navigation"
      className="pointer-events-none fixed inset-x-0 top-0 z-[95]"
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-10">
        {/* Item 1: HOME */}
        <div className="pointer-events-auto relative inline-flex rounded-full">
          <span
            aria-hidden="true"
            className="orano-liquid-glass pointer-events-none absolute inset-0 z-[2] rounded-full"
            style={{
              backgroundColor: 'rgba(11, 15, 26, 0.48)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[4] rounded-full border border-white/[0.16] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.2)]"
          />
          <a
            href="#biome-sky"
            onMouseEnter={() => sound.playHover(0)}
            onClick={(e) => {
              e.preventDefault();
              sound.playSelect(0);
              onGoHome();
            }}
            className="relative z-[6] group inline-flex min-h-[44px] items-center gap-3.5 rounded-full px-5 text-[#CBD5E1] transition-colors hover:text-[#F8FAFC]"
          >
            <span
              aria-hidden="true"
              className="h-4 w-[3px] bg-[#A855F7] shadow-[0_0_12px_rgba(168,85,247,0.85)] transition-transform duration-200 group-hover:scale-y-110"
            />
            <span className="font-mono text-[11px] font-light uppercase tracking-[0.26em]">
              Home
            </span>
          </a>
        </div>

        {/* Item 2: MENU / CLOSE (Exact 6-bar Orano morph trigger) */}
        <div className="pointer-events-auto relative inline-flex rounded-full">
          <span
            aria-hidden="true"
            className="orano-liquid-glass pointer-events-none absolute inset-0 z-[2] rounded-full"
            style={{
              backgroundColor: 'rgba(11, 15, 26, 0.48)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[4] rounded-full border border-white/[0.16] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.2)]"
          />
          <button
            type="button"
            onMouseEnter={() => sound.playHover(2)}
            onClick={() => {
              sound.playSelect(2);
              onToggleMenu();
            }}
            aria-expanded={menuOpen}
            aria-controls="orano-menu-drawer"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`orano-menu-trigger relative z-[6] rounded-full ${menuOpen ? 'is-active' : ''}`}
          >
            <span className="orano-label-open">Menu</span>
            <span className="orano-label-close" aria-hidden="true">
              Close
            </span>
            <span className="orano-bars" aria-hidden="true">
              <span className="orano-bar orano-bar-1" />
              <span className="orano-bar orano-bar-2" />
              <span className="orano-bar orano-bar-3" />
              <span className="orano-bar orano-bar-4" />
              <span className="orano-bar orano-bar-5" />
              <span className="orano-bar orano-bar-6" />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};

export interface OranoMenuOverlayProps {
  open: boolean;
  activeNavId: string;
  onClose: () => void;
  onSelectSection: (sectionId: string) => void;
}

/**
 * Full-viewport Orano-themed navigation drawer featuring deep cobalt-midnight
 * veil, pulsing digital telemetry blocks, horizontal horizon wave, and
 * staggered split-ghost typography links with 2-digit index badges.
 */
export const OranoMenuOverlay: FC<OranoMenuOverlayProps> = ({
  open,
  activeNavId,
  onClose,
  onSelectSection,
}) => {
  const sound = useSound();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const curtainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevOpenRef = useRef(false);
  const waveRafRef = useRef(0);

  // Pre-size wipe canvas and decode crest artwork after initial hero reveal
  // so the very first Menu open/close allocates zero textures and drops zero frames.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const syncCanvasSize = () => {
      const canvas = curtainCanvasRef.current;
      if (!canvas) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const warmTimer = window.setTimeout(() => {
      syncCanvasSize();
      const canvas = curtainCanvasRef.current;
      const ctx = canvas?.getContext('2d', { alpha: true });
      if (canvas && ctx) {
        // Warm Skia 2D GPU pipeline once during idle so frame 0 on first click is immediate
        ctx.fillStyle = 'rgba(192, 132, 252, 0.92)';
        ctx.fillRect(0, 0, 8, 8);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      const preload = new Image();
      preload.src = '/elytra-crest.png';
      preload.decode?.().catch(() => {});
    }, 900);

    window.addEventListener('resize', syncCanvasSize, { passive: true });
    return () => {
      window.clearTimeout(warmTimer);
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, []);

  // Lock background page scroll via passive-false wheel/touchmove interception while open
  // instead of mutating document.body.style.overflow (which triggers full-page reflow spikes).
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onWheel = (event: WheelEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (!root.contains(event.target as Node)) {
        event.preventDefault();
        return;
      }
      if (root.scrollHeight <= root.clientHeight + 2) {
        event.preventDefault();
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      const root = rootRef.current;
      if (!root || root.scrollHeight <= root.clientHeight + 2) {
        event.preventDefault();
      }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, [open]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = curtainCanvasRef.current;
    if (!root) return;

    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (waveRafRef.current) {
      cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = 0;
    }

    const reduce =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    const items = root.querySelectorAll<HTMLElement>('[data-orano-menu-item]');
    const showcase = root.querySelector<HTMLElement>('[data-orano-menu-showcase]');
    const footer = root.querySelector<HTMLElement>('[data-orano-menu-footer]');

    root.inert = !open;

    // Skip exit curtain on initial mount when open is false
    if (!open && !wasOpen) {
      gsap.set(root, { opacity: 0, visibility: 'visible', pointerEvents: 'none', clipPath: 'inset(0 0 0 100%)' });
      return undefined;
    }

    if (reduce) {
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.opacity = '0';
      }
      if (open) {
        gsap.set(root, { opacity: 1, visibility: 'visible', pointerEvents: 'auto', clearProps: 'clipPath' });
        gsap.set(items, { y: 0, x: 0, autoAlpha: 1 });
        if (showcase) gsap.set(showcase, { x: 0, scale: 1, autoAlpha: 1 });
        if (footer) gsap.set(footer, { y: 0, autoAlpha: 1 });
      } else {
        gsap.set(root, { opacity: 0, visibility: 'visible', pointerEvents: 'none', clearProps: 'clipPath' });
      }
      return undefined;
    }

    // Horizontal Orano-style pixelated/rectangular block wave sweeping right-to-left on open,
    // and sweeping back out left-to-right on close in Elytra's amethyst/indigo palette.
    const runHorizontalPixelWipe = (mode: 'enter' | 'exit') => {
      if (!canvas) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      canvas.style.opacity = '1';

      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const rowHeight = 20;
      const rows = Math.ceil(h / rowHeight);
      const bandWidth = Math.max(280, w * 0.36);

      // Deterministic pseudo-random helper
      const hash = (a: number, b: number) => {
        let x = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
        x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
        return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
      };

      // Prebuild staggered horizontal bars per row once per transition (0 runtime allocations)
      interface BarSpec {
        u: number;
        wPx: number;
        jitter: number;
        phase: number;
        speed: number;
        wSpeed: number;
        driftAmp: number;
      }
      interface RowBarSpec {
        rowY: number;
        rowStagger: number;
        rowPhase: number;
        bars: BarSpec[];
      }
      const rowSpecs: RowBarSpec[] = [];
      for (let r = 0; r < rows; r += 1) {
        const bars: BarSpec[] = [];
        let cursor = 0;
        let idx = 0;
        while (cursor < 1.0) {
          const rnd = hash(r, idx);
          const barW = 24 + rnd * 82;
          const stepU = barW / bandWidth;
          const pSeed = hash(idx + 57, r + 13);
          const isEdge = cursor < 0.24 || cursor > 0.68;
          bars.push({
            u: cursor,
            wPx: barW + 1,
            jitter: hash(idx + 31, r),
            phase: pSeed * Math.PI * 2,
            speed: 5.5 + hash(r + 7, idx + 19) * 8.5,
            wSpeed: 4.0 + hash(idx + 41, r + 29) * 7.0,
            driftAmp: isEdge ? 14 + pSeed * 28 : 4 + pSeed * 10,
          });
          cursor += stepU * 0.86;
          idx += 1;
        }
        rowSpecs.push({
          rowY: r * rowHeight,
          rowStagger: (hash(r, 991) - 0.5) * 0.14,
          rowPhase: r * 0.42 + hash(r, 773) * 1.8,
          bars,
        });
      }

      // Detached 2D kinetic glitch particles: diagonal voxel sparks, thin scanline tears, and fractured blocks
      const particleCount = 124;
      const particles = Array.from({ length: particleCount }, (_, i) => {
        const s1 = hash(i + 11, 203);
        const s2 = hash(i + 71, 419);
        const s3 = hash(i + 131, 617);
        const s4 = hash(i + 179, 829);
        const isLead = i % 2 === 0;
        const kind = i % 7 === 0 ? 'slash' : i % 3 === 0 ? 'voxel' : 'bar';
        return {
          y: Math.floor(s1 * rows) * rowHeight + (s2 - 0.5) * 14,
          h:
            kind === 'slash'
              ? 2 + Math.floor(s4 * 2)
              : kind === 'voxel'
                ? 6 + Math.floor(s3 * 9)
                : Math.max(5, Math.floor(rowHeight * (0.35 + s3 * 0.6))),
          w:
            kind === 'slash'
              ? 64 + s2 * 140
              : kind === 'voxel'
                ? 6 + Math.floor(s2 * 10)
                : isLead
                  ? 14 + s2 * 46
                  : 18 + s3 * 58,
          leadDist: isLead ? 16 + s3 * 165 : 12 + s2 * 145,
          // Diagonal vertical drift velocity (upward or downward away from the row)
          velY: (s4 - 0.5) * (kind === 'voxel' ? 140 : 68),
          speed: 0.75 + s2 * 1.7,
          phase: s1 * Math.PI * 2,
          jitter: hash(i + 211, 907),
          isLead,
          kind,
          hasChroma: i % 5 === 0,
        };
      });

      // Elytra palette: electric white-lavender/lime leading sparks -> vivid amethyst -> Nether purple -> deep obsidian
      const paletteFor = (u: number, jitter: number, alphaMul = 1): string => {
        const a = (base: number) => (base * alphaMul).toFixed(2);
        if (u < 0.14) {
          if (jitter > 0.84) return `rgba(163, 230, 53, ${a(0.96)})`; // Hero emerald-lime spark
          if (jitter > 0.68) return `rgba(56, 189, 248, ${a(0.92)})`; // subtle sky accent
          return jitter > 0.34
            ? `rgba(245, 208, 254, ${a(0.96)})`
            : `rgba(232, 121, 249, ${a(0.94)})`;
        }
        if (u < 0.36) {
          return jitter > 0.45
            ? `rgba(192, 132, 252, ${a(0.93)})`
            : `rgba(168, 85, 247, ${a(0.91)})`;
        }
        if (u < 0.62) {
          return jitter > 0.5
            ? `rgba(126, 34, 206, ${a(0.89)})`
            : `rgba(88, 28, 135, ${a(0.87)})`;
        }
        if (u < 0.84) {
          return jitter > 0.4
            ? `rgba(49, 46, 129, ${a(0.82)})`
            : `rgba(30, 27, 75, ${a(0.82)})`;
        }
        return `rgba(10, 13, 28, ${a(0.68)})`;
      };

      // Orano-paced sweep (980ms enter / 900ms exit) with easeInOutSine and ZERO dead-zone lead-in
      const durationMs = mode === 'enter' ? 980 : 900;
      const easeInOutSine = (t: number) => 0.5 * (1 - Math.cos(Math.PI * t));
      const bandFraction = bandWidth / w;

      if (mode === 'enter') {
        root.style.backdropFilter = 'none';
        root.style.setProperty('-webkit-backdrop-filter', 'none');
        gsap.set(root, { opacity: 1, visibility: 'visible', pointerEvents: 'auto', clipPath: 'inset(0 0 0 100%)' });
      } else {
        root.style.backdropFilter = 'none';
        root.style.setProperty('-webkit-backdrop-filter', 'none');
        gsap.set(root, { opacity: 1, visibility: 'visible', pointerEvents: 'none', clipPath: 'inset(0 0 0 0%)' });
      }

      let elapsedMs = 0;
      let prevNow = performance.now();

      const paintAtProgress = (rawT: number) => {
        const eased = easeInOutSine(rawT);
        const tSec = elapsedMs * 0.001;
        // Quantized glitch step clock (~14 Hz) makes edge blocks shimmer/flicker like live telemetry
        const step = Math.floor(tSec * 14);
        // Smooth energy envelope keeps particles calm on frame 0/end and dynamic mid-sweep
        const midEnergy = Math.sin(rawT * Math.PI);

        // Zero dead-zone: enter starts exactly where (enterStart + 0.08) === 1.00 (100% -> 0% on frame 1);
        // exit starts exactly where (exitStart + bandFraction * 0.56) === 0.00 (0% -> 100% on frame 1)
        const enterStart = 0.92;
        const enterEnd = -bandFraction - 0.08;
        const exitStart = -(bandFraction * 0.56);
        const exitEnd = 1.02;

        const frontRatio =
          mode === 'enter'
            ? enterStart + eased * (enterEnd - enterStart)
            : exitStart + eased * (exitEnd - exitStart);

        const clipLeftPct =
          mode === 'enter'
            ? Math.max(0, Math.min(100, (frontRatio + 0.08) * 100))
            : Math.max(0, Math.min(100, (frontRatio + bandFraction * 0.56) * 100));
        root.style.clipPath = `inset(0 0 0 ${clipLeftPct.toFixed(2)}%)`;

        ctx.clearRect(0, 0, w, h);

        for (let r = 0; r < rowSpecs.length; r += 1) {
          const spec = rowSpecs[r];
          // Travelling sine ripple animates adjacent row fronts organically while crossing
          const rowWave = Math.sin(tSec * 6.2 + spec.rowPhase) * 0.02 * (0.35 + 0.65 * midEnergy);
          const rowFrontX = (frontRatio + spec.rowStagger + rowWave) * w;

          for (let b = 0; b < spec.bars.length; b += 1) {
            const bar = spec.bars[b];
            const isEdge = bar.u < 0.24 || bar.u > 0.68;

            // Organic per-bar horizontal glide + breathing width
            const slideX =
              Math.sin(tSec * bar.speed + bar.phase) * bar.driftAmp * (0.4 + 0.6 * midEnergy);
            const wScale = isEdge
              ? 0.8 + 0.36 * Math.sin(tSec * bar.wSpeed + bar.phase)
              : 0.95 + 0.12 * Math.sin(tSec * bar.wSpeed + bar.phase);
            const drawW = bar.wPx * wScale;

            // Dynamic flicker along leading/trailing edges for Orano-style glitch vitality
            const flicker = isEdge ? hash(r * 13 + step, b * 29 + step) : 0.5;
            if (bar.u > 0.72 && (bar.jitter < 0.22 || flicker < 0.24)) continue;

            const distFromFront = bar.u * bandWidth;
            const bx =
              mode === 'enter'
                ? rowFrontX + distFromFront + slideX
                : rowFrontX + bandWidth - distFromFront - drawW - slideX;

            if (bx + drawW < 0 || bx > w) continue;

            const dynamicJitter = isEdge
              ? (bar.jitter + flicker * 0.42) % 1
              : bar.jitter;
            const alphaMul = isEdge
              ? 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 12 + bar.phase))
              : 1;

            // Vertical glitch hop on active edge blocks so rows tear vertically as well as horizontally
            const hopSeed = isEdge ? hash(r * 19 + step, b * 37 + step) : 0.5;
            const yHop =
              isEdge && hopSeed > 0.74
                ? Math.round((hash(b + step, r * 11) - 0.5) * 2) * (rowHeight * 0.55)
                : 0;
            const drawY = spec.rowY + yHop;

            // RGB chromatic glitch echo on sporadic bright leading blocks
            if (bar.u < 0.16 && hopSeed > 0.84 && midEnergy > 0.15) {
              const splitX = mode === 'enter' ? -8 : 8;
              const splitY = (flicker - 0.5) * 10;
              ctx.fillStyle = `rgba(56, 189, 248, ${(0.5 * midEnergy).toFixed(2)})`;
              ctx.fillRect(bx + splitX, drawY + splitY, drawW * 0.92, Math.max(4, rowHeight * 0.45));
              ctx.fillStyle = `rgba(232, 121, 249, ${(0.45 * midEnergy).toFixed(2)})`;
              ctx.fillRect(bx - splitX * 0.6, drawY - splitY * 0.6, drawW * 0.85, Math.max(4, rowHeight * 0.35));
            }

            ctx.fillStyle = paletteFor(bar.u, dynamicJitter, alphaMul);
            ctx.fillRect(bx, drawY, drawW, rowHeight + 0.5);
          }
        }

        // Render detached 2D glitch particles (diagonal voxel bursts, scanline slashes, RGB ghosts)
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          const life = (tSec * p.speed + p.phase) % 1;
          const pulse = Math.sin(life * Math.PI);
          if (pulse < 0.14) continue;

          // Quantized vertical glitch jump mixed with smooth diagonal velocity
          const glitchStepY = (hash(i * 11 + step, step * 13) - 0.5) * (p.kind === 'voxel' ? 28 : 16);
          const travel = (0.28 + 0.92 * life) * p.leadDist * (0.45 + 0.7 * midEnergy);
          const waveBaseX = frontRatio * w;
          let px: number;
          if (mode === 'enter') {
            px = p.isLead ? waveBaseX - travel : waveBaseX + bandWidth + travel * 0.75;
          } else {
            px = p.isLead
              ? waveBaseX + bandWidth + travel
              : waveBaseX - travel * 0.75 - p.w;
          }
          const py = p.y + p.velY * life * (0.4 + 0.8 * midEnergy) + glitchStepY * midEnergy;

          if (px + p.w < -40 || px > w + 40 || py < -30 || py > h + 30) continue;
          const drawW = p.kind === 'slash' ? p.w * (0.6 + 0.8 * pulse) : p.w * (0.75 + 0.4 * pulse);
          const colorU = p.isLead ? 0.04 : 0.68;
          const dynJ = (p.jitter + hash(i + step, step * 7) * 0.48) % 1;
          const alpha = (0.42 + 0.58 * pulse) * (0.35 + 0.65 * midEnergy);

          if (p.hasChroma && midEnergy > 0.2) {
            ctx.fillStyle = `rgba(56, 189, 248, ${(alpha * 0.62).toFixed(2)})`;
            ctx.fillRect(px - 6, py + 2, drawW, p.h);
            ctx.fillStyle = `rgba(232, 121, 249, ${(alpha * 0.58).toFixed(2)})`;
            ctx.fillRect(px + 6, py - 2, drawW, p.h);
          }

          ctx.fillStyle = paletteFor(colorU, dynJ, alpha);
          ctx.fillRect(px, py, drawW, p.h);
        }

        // Random high-contrast scanline glitch tears slicing across the wave front
        if (midEnergy > 0.12) {
          for (let s = 0; s < 5; s += 1) {
            const seed = hash(s * 31 + step, step * 19 + 7);
            if (seed < 0.35) continue;
            const sy = hash(step + s * 7, 503) * h;
            const sw = 120 + hash(s * 13, step + 23) * 280;
            const sx =
              mode === 'enter'
                ? frontRatio * w - sw * 0.45 + (seed - 0.5) * 140
                : frontRatio * w + bandWidth - sw * 0.55 + (seed - 0.5) * 140;
            ctx.fillStyle =
              s % 2 === 0
                ? `rgba(245, 208, 254, ${(0.55 * midEnergy).toFixed(2)})`
                : `rgba(56, 189, 248, ${(0.48 * midEnergy).toFixed(2)})`;
            ctx.fillRect(sx, sy, sw, 1.5 + (seed > 0.78 ? 1.5 : 0));
          }
        }
      };

      // Paint frame 0 immediately so click responds on the very first frame
      paintAtProgress(0);

      const drawFrame = (now: number) => {
        // Clamped dt ensures no teleport/snap even if a GC or frame hiccup occurs
        const dt = Math.min(28, Math.max(0, now - prevNow));
        prevNow = now;
        elapsedMs = Math.min(durationMs, elapsedMs + dt);
        const rawT = elapsedMs / durationMs;

        paintAtProgress(rawT);

        if (rawT < 1) {
          waveRafRef.current = requestAnimationFrame(drawFrame);
        } else {
          ctx.clearRect(0, 0, w, h);
          canvas.style.opacity = '0';
          waveRafRef.current = 0;
          if (mode === 'enter') {
            root.style.backdropFilter = 'blur(22px)';
            root.style.setProperty('-webkit-backdrop-filter', 'blur(22px)');
            gsap.set(root, { opacity: 1, visibility: 'visible', pointerEvents: 'auto', clearProps: 'clipPath' });
          } else {
            root.style.backdropFilter = 'none';
            root.style.setProperty('-webkit-backdrop-filter', 'none');
            gsap.set(root, { opacity: 0, visibility: 'visible', pointerEvents: 'none', clipPath: 'inset(0 0 0 100%)' });
          }
        }
      };

      waveRafRef.current = requestAnimationFrame(drawFrame);
    };

    if (open) {
      gsap.killTweensOf([items, showcase, footer]);
      runHorizontalPixelWipe('enter');

      if (showcase) {
        gsap.fromTo(
          showcase,
          { x: -32, scale: 0.94, autoAlpha: 0 },
          { x: 0, scale: 1, autoAlpha: 1, duration: 0.68, delay: 0.26, ease: 'power3.out' },
        );
      }
      gsap.fromTo(
        items,
        { x: 42, y: 10, autoAlpha: 0 },
        {
          x: 0,
          y: 0,
          autoAlpha: 1,
          duration: 0.56,
          stagger: 0.052,
          delay: 0.24,
          ease: 'power3.out',
        },
      );
      if (footer) {
        gsap.fromTo(
          footer,
          { y: 16, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.44, delay: 0.46, ease: 'power2.out' },
        );
      }
      window.setTimeout(() => {
        rootRef.current?.focus({ preventScroll: true });
      }, 240);
    } else {
      gsap.killTweensOf([items, showcase, footer]);
      runHorizontalPixelWipe('exit');
    }

    return () => {
      gsap.killTweensOf([items, showcase, footer]);
      if (waveRafRef.current) {
        cancelAnimationFrame(waveRafRef.current);
        waveRafRef.current = 0;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {/* Orano Horizontal Pixel-Bar Wipe Curtain Canvas (always GPU-warm via opacity) */}
      <canvas
        ref={curtainCanvasRef}
        aria-hidden="true"
        data-liquid-ignore
        className="pointer-events-none fixed inset-0 z-[88] h-full w-full opacity-0"
      />
      <div
        id="orano-menu-drawer"
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label="Section navigation menu"
        aria-hidden={!open}
        tabIndex={-1}
        className="pointer-events-none opacity-0 fixed inset-0 z-[85] flex flex-col justify-between overflow-y-auto overscroll-contain px-4 pt-24 pb-8 focus:outline-none sm:px-6 lg:px-10"
        style={{
          background:
            'radial-gradient(ellipse 82% 64% at 32% 52%, rgba(18, 28, 68, 0.96) 0%, rgba(5, 8, 22, 0.985) 58%, rgba(4, 6, 16, 0.995) 100%)',
          willChange: 'clip-path, opacity',
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
      {/* Orano Architectural Blueprint Grid Lines + Cobalt Rectangular Shimmer Blocks */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(96, 165, 250, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(96, 165, 250, 0.14) 1px, transparent 1px)',
            backgroundSize: '20vw 25vh',
          }}
        />
        <div
          className="absolute inset-x-0 top-[54%] h-[2px] -translate-y-1/2"
          style={{
            background:
              'linear-gradient(90deg, rgba(59, 130, 246, 0.65) 0%, rgba(96, 165, 250, 0.45) 45%, rgba(59, 130, 246, 0.08) 100%)',
            boxShadow: '0 0 28px rgba(59, 130, 246, 0.55)',
          }}
        />
        {MENU_GLITCH_BLOCKS.map((block, idx) => (
          <span
            key={`orano-blk-${idx}`}
            className="orano-glitch-block absolute bg-[#1E3A8A]/35"
            style={{
              left: block.left,
              top: block.top,
              width: block.w,
              height: block.h,
              animationDelay: block.delay,
            }}
          />
        ))}
      </div>

      {/* Left 3D Diagonal Rotating Crest + Vertical ELYTRA Watermark | Right Section Directory */}
      <nav
        aria-label="Full section directory"
        className="relative z-10 mx-auto my-auto flex w-full max-w-6xl items-center justify-between gap-8 lg:gap-12"
      >
        {/* Left Spatial Showcase: Vertical ELYTRA Typography + Falling Purple Light + 3D Spinning Crest */}
        <div
          data-orano-menu-showcase
          aria-hidden="true"
          className="pointer-events-none relative hidden h-[560px] flex-1 select-none items-center justify-center overflow-visible lg:flex lg:-translate-x-8 xl:-translate-x-12"
        >
          {/* Falling overhead white-to-violet volumetric light bloom (feathered 360° with zero box edges) */}
          <div
            className="pointer-events-none absolute -inset-28"
            style={{
              background:
                'radial-gradient(ellipse 38% 44% at 50% 35%, rgba(255, 255, 255, 0.22) 0%, rgba(232, 121, 249, 0.22) 30%, rgba(168, 85, 247, 0.13) 54%, transparent 72%), radial-gradient(ellipse 42% 44% at 50% 55%, rgba(168, 85, 247, 0.28) 0%, rgba(126, 34, 206, 0.12) 42%, transparent 70%)',
            }}
          />

          {/* Bold Hero-font Vertical Background "ELYTRA" with white-to-purple falling light */}
          <div
            className="font-display relative z-0 flex items-center justify-center text-[clamp(5.4rem,10.8vh,8.8rem)] font-black uppercase leading-[0.86] tracking-[-0.03em]"
            style={{
              writingMode: 'vertical-rl',
              transform: 'rotate(180deg)',
              backgroundImage:
                'linear-gradient(0deg, rgba(255, 255, 255, 0.98) 0%, rgba(248, 250, 252, 0.9) 34%, rgba(216, 180, 254, 0.74) 68%, rgba(168, 85, 247, 0.36) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter:
                'drop-shadow(0 0 38px rgba(168, 85, 247, 0.36)) drop-shadow(0 14px 28px rgba(4, 6, 16, 0.78))',
            }}
          >
            ELYTRA
          </div>

          {/* 3D Extruded Diagonal Rotating Winged Crest floating cleanly in front of vertical text */}
          <div
            className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ perspective: '1100px' }}
          >
            <div
              style={{
                transform: 'rotateZ(-20deg) rotateX(14deg)',
                transformStyle: 'preserve-3d',
              }}
            >
              <div
                className="orano-crest-spin-3d relative h-[300px] w-[300px] lg:h-[325px] lg:w-[325px] xl:h-[370px] xl:w-[370px]"
                style={{
                  animationPlayState: open ? 'running' : 'paused',
                }}
              >
                {ORANO_CREST_DEPTH_LAYERS.map((layer) => (
                  <img
                    key={layer.z}
                    src="/elytra-crest.png"
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    style={{
                      transform: `translateZ(${layer.z}px)`,
                      filter: layer.tone,
                      backfaceVisibility: 'visible',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <ul className="w-full max-w-2xl shrink-0 space-y-2 sm:space-y-3">
          {ORANO_MENU_SECTIONS.map((item, idx) => {
            const isActive = activeNavId === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-orano-menu-item
                  onMouseEnter={() => sound.playHover(idx)}
                  onClick={() => {
                    sound.playSelect(idx);
                    onClose();
                    onSelectSection(item.id);
                  }}
                  className="orano-nav-link group flex min-h-[48px] w-full items-baseline justify-between border-b border-white/[0.06] py-2 text-left transition-colors hover:border-[#A855F7]/45 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#C084FC]"
                >
                  <span className="relative flex flex-col">
                    <span className="relative inline-block font-sans text-xl font-extralight uppercase tracking-[0.26em] text-[#E2E8F0] transition-colors group-hover:text-[#FFFFFF] sm:text-3xl">
                      {item.label}
                      <span
                        aria-hidden="true"
                        className="orano-ghost orano-ghost-top pointer-events-none absolute inset-0 text-[#60A5FA] opacity-0"
                      >
                        {item.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className="orano-ghost orano-ghost-bottom pointer-events-none absolute inset-0 text-[#C084FC] opacity-0"
                      >
                        {item.label}
                      </span>
                    </span>
                    <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#94A3B8] transition-colors group-hover:text-[#D8B4FE]">
                      {item.subtitle}
                    </span>
                  </span>

                  <span
                    className={`ml-6 shrink-0 font-mono text-xs tracking-[0.2em] transition-colors ${
                      isActive ? 'font-semibold text-[#C084FC]' : 'text-[#C084FC]/75 group-hover:text-[#E879F9]'
                    }`}
                  >
                    {item.index}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Utility Strip matching Orano's bottom menu footer */}
      <div
        data-orano-menu-footer
        className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-5"
      >
        <div className="flex items-center gap-3">
          <svg
            width="22"
            height="22"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M14 2L25 8.5V19.5L14 26L3 19.5V8.5L14 2Z"
              stroke="#F8FAFC"
              strokeWidth="1.5"
              fill="rgba(168, 85, 247, 0.16)"
            />
            <path d="M14 6.5L20 10V17L14 20.5L8 17V10L14 6.5Z" fill="#A855F7" />
          </svg>
          <span className="font-mono text-xs font-medium uppercase tracking-[0.24em] text-[#F8FAFC]">
            ELYTRA LAUNCHER
          </span>
        </div>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => sound.toggle()}
            aria-pressed={sound.enabled}
            className="inline-flex min-h-[44px] items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
          >
            {sound.enabled ? (
              <Volume2 className="h-4 w-4 text-[#C084FC]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            )}
            <span>{sound.enabled ? 'Sound On' : 'Sound Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playSelect(7);
              onClose();
              onSelectSection('biome-end');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#CBD5E1] transition-colors hover:text-[#C084FC]"
          >
            <span>Download Installer</span>
            <span aria-hidden="true" className="text-[#C084FC]">
              →
            </span>
          </button>
        </div>
      </div>
    </div>
    </>
  );
};

export interface OranoMenuSystemProps {
  activeNavId: string;
  onGoHome: () => void;
  onSelectSection: (sectionId: string) => void;
}

/**
 * Isolated menu state container so opening/closing the Orano menu overlay
 * never re-renders the main App tree on click.
 */
export const OranoMenuSystem: FC<OranoMenuSystemProps> = ({
  activeNavId,
  onGoHome,
  onSelectSection,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('elytra:menu-state', { detail: { open: menuOpen } }));
  }, [menuOpen]);

  const handleGoHome = useCallback(() => {
    setMenuOpen(false);
    onGoHome();
  }, [onGoHome]);

  const handleToggle = useCallback(() => {
    setMenuOpen((prev) => !prev);
  }, []);

  const handleClose = useCallback(() => {
    setMenuOpen(false);
  }, []);

  return (
    <>
      <OranoHeaderBar
        menuOpen={menuOpen}
        onGoHome={handleGoHome}
        onToggleMenu={handleToggle}
      />
      <OranoMenuOverlay
        open={menuOpen}
        activeNavId={activeNavId}
        onClose={handleClose}
        onSelectSection={onSelectSection}
      />
    </>
  );
};
