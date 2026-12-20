import { useEffect, useRef, type FC } from 'react';
import type { BiomeId } from '@/types/elytra';

export interface AmbientParticlesCanvasProps {
  /** Active biome stop when not continuously driven by scrollProgress. */
  biome?: BiomeId;
  /** Normalized page scroll progress in [0, 1] across Sky -> Overworld -> Redstone -> End. */
  scrollProgress?: number;
  className?: string;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface BiomeParticleProfile {
  primary: RGB;
  secondary: RGB;
  vx: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  flicker: number;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  speedFactor: number;
  phase: number;
  alphaBase: number;
  toneMix: number;
  diamondShape: boolean;
}

const BIOME_PROFILES: readonly BiomeParticleProfile[] = [
  // 0.00 — Sky (ice-blue motes drifting diagonally across high-altitude clouds)
  {
    primary: { r: 56, g: 189, b: 248 }, // #38BDF8
    secondary: { r: 186, g: 230, b: 253 }, // #BAE6FD
    vx: 0.34,
    vy: -0.14,
    swayAmp: 0.22,
    swayFreq: 0.85,
    flicker: 0.15,
  },
  // 0.33 — Overworld (emerald spores floating gently upward)
  {
    primary: { r: 16, g: 185, b: 129 }, // #10B981
    secondary: { r: 52, g: 211, b: 153 }, // #34D399
    vx: 0.08,
    vy: -0.28,
    swayAmp: 0.35,
    swayFreq: 1.15,
    flicker: 0.22,
  },
  // 0.66 — Redstone (rising cavern embers with warm gold highlights)
  {
    primary: { r: 239, g: 68, b: 68 }, // #EF4444
    secondary: { r: 245, g: 158, b: 11 }, // #F59E0B
    vx: 0.05,
    vy: -0.62,
    swayAmp: 0.26,
    swayFreq: 2.1,
    flicker: 0.48,
  },
  // 1.00 — End (amethyst ender sparks levitating through the void)
  {
    primary: { r: 168, g: 85, b: 247 }, // #A855F7
    secondary: { r: 192, g: 132, b: 252 }, // #C084FC
    vx: -0.14,
    vy: -0.18,
    swayAmp: 0.42,
    swayFreq: 1.4,
    flicker: 0.35,
  },
];

const BIOME_TO_PROGRESS: Record<BiomeId, number> = {
  sky: 0,
  overworld: 1 / 3,
  redstone: 2 / 3,
  end: 1,
};

const DESKTOP_PARTICLE_CAP = 45;
const MOBILE_PARTICLE_CAP = 20;
const MOBILE_BREAKPOINT_PX = 768;

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(lerp(a.r, b.r, t)),
    g: Math.round(lerp(a.g, b.g, t)),
    b: Math.round(lerp(a.b, b.b, t)),
  };
}

function sampleProfile(progress: number): BiomeParticleProfile {
  const clamped = clamp01(progress);
  const scaled = clamped * (BIOME_PROFILES.length - 1);
  const idx = Math.min(Math.floor(scaled), BIOME_PROFILES.length - 2);
  const localT = scaled - idx;
  const from = BIOME_PROFILES[idx];
  const to = BIOME_PROFILES[idx + 1];

  return {
    primary: lerpRgb(from.primary, to.primary, localT),
    secondary: lerpRgb(from.secondary, to.secondary, localT),
    vx: lerp(from.vx, to.vx, localT),
    vy: lerp(from.vy, to.vy, localT),
    swayAmp: lerp(from.swayAmp, to.swayAmp, localT),
    swayFreq: lerp(from.swayFreq, to.swayFreq, localT),
    flicker: lerp(from.flicker, to.flicker, localT),
  };
}

function createParticlePool(count: number, width: number, height: number): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    pool.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 2 + Math.floor(Math.random() * 3), // 2px..4px crisp voxel squares
      speedFactor: 0.65 + Math.random() * 0.75,
      phase: Math.random() * Math.PI * 2,
      alphaBase: 0.28 + Math.random() * 0.44,
      toneMix: Math.random(),
      diamondShape: i % 5 === 0,
    });
  }
  return pool;
}

/**
 * High-DPI hardware-accelerated 2D canvas particle field that smoothly morphs
 * color and drift vector across Sky, Overworld, Redstone, and End biomes.
 */
export const AmbientParticlesCanvas: FC<AmbientParticlesCanvasProps> = ({
  biome = 'sky',
  scrollProgress,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetProgressRef = useRef<number>(
    typeof scrollProgress === 'number' ? clamp01(scrollProgress) : BIOME_TO_PROGRESS[biome],
  );
  const redrawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetProgressRef.current =
      typeof scrollProgress === 'number' ? clamp01(scrollProgress) : BIOME_TO_PROGRESS[biome];
    redrawStaticRef.current?.();
  }, [biome, scrollProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: Particle[] = [];
    let currentProgress = targetProgressRef.current;
    let rafId: number | null = null;
    let lastTimestamp = performance.now();

    const syncCanvasDimensions = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < MOBILE_BREAKPOINT_PX ? MOBILE_PARTICLE_CAP : DESKTOP_PARTICLE_CAP;
      if (particles.length !== targetCount) {
        particles = createParticlePool(targetCount, width, height);
      } else {
        for (let i = 0; i < particles.length; i += 1) {
          particles[i].x = particles[i].x % Math.max(1, width);
          particles[i].y = particles[i].y % Math.max(1, height);
        }
      }
    };

    const drawFrame = (elapsedSec: number, dtSec: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      // Smoothly ease current biome progress toward target progress
      const blendRate = animate ? Math.min(1, dtSec * 4.5) : 1;
      currentProgress = lerp(currentProgress, targetProgressRef.current, blendRate);
      const profile = sampleProfile(currentProgress);
      const stepScale = dtSec * 60;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (animate) {
          const sway = Math.sin(elapsedSec * profile.swayFreq + p.phase) * profile.swayAmp;
          p.x += (profile.vx * p.speedFactor + sway) * stepScale;
          p.y += profile.vy * p.speedFactor * stepScale;

          if (p.x < -12) p.x = width + 8;
          else if (p.x > width + 12) p.x = -8;

          if (p.y < -12) p.y = height + 8;
          else if (p.y > height + 12) p.y = -8;
        }

        const color = lerpRgb(profile.primary, profile.secondary, p.toneMix);
        const flickerMod = animate
          ? 1 - profile.flicker * 0.5 + Math.sin(elapsedSec * 3.4 + p.phase * 2) * (profile.flicker * 0.5)
          : 1;
        const alpha = Math.max(0.08, Math.min(0.9, p.alphaBase * flickerMod));

        ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha.toFixed(3)})`;

        if (p.diamondShape && currentProgress > 0.65) {
          // Crisp 45deg rotated ender spark
          const cx = Math.round(p.x);
          const cy = Math.round(p.y);
          const half = p.size * 0.85;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-half, -half, half * 2, half * 2);
          ctx.restore();
        } else {
          // Pixel-crisp voxel mote
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      drawFrame(now / 1000, dtSec, true);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrDrawStatic = () => {
      stopLoop();
      if (reducedMotion) {
        drawFrame(0, 0.016, false);
        return;
      }
      if (!document.hidden) {
        lastTimestamp = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      syncCanvasDimensions();
      if (reducedMotion) {
        drawFrame(0, 0.016, false);
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      startOrDrawStatic();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrDrawStatic();
      }
    };

    syncCanvasDimensions();
    startOrDrawStatic();

    redrawStaticRef.current = () => {
      if (reducedMotion) {
        drawFrame(0, 0.016, false);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      redrawStaticRef.current = null;
      stopLoop();
      window.removeEventListener('resize', handleResize);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[var(--z-clouds-far)] block select-none ${className}`.trim()}
    />
  );
};

export default AmbientParticlesCanvas;
