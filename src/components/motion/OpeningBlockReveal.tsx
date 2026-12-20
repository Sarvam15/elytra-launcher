import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface OpeningBlockRevealProps {
  /** Pixel size per square block; matches CursorGrid cellSize for seamless alignment. */
  cellSize?: number;
  /** Total duration in milliseconds for all blocks to clear. */
  durationMs?: number;
  /** Optional callback fired once the opening reveal finishes clearing the viewport. */
  onComplete?: () => void;
}

function tileHash(col: number, row: number): number {
  let h = Math.imul(col + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(row + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

const PALETTE_STEPS = 64;
const OBSIDIAN_ALPHA = Array.from({ length: PALETTE_STEPS + 1 }, (_, i) =>
  `rgba(6, 7, 10, ${(i / PALETTE_STEPS).toFixed(3)})`,
);
const LIME_GLINT = Array.from({ length: PALETTE_STEPS + 1 }, (_, i) =>
  `rgba(163, 230, 53, ${(i / PALETTE_STEPS).toFixed(3)})`,
);
const SKY_GLINT = Array.from({ length: PALETTE_STEPS + 1 }, (_, i) =>
  `rgba(56, 189, 248, ${(i / PALETTE_STEPS).toFixed(3)})`,
);

/**
 * Full-viewport block-by-block opening curtain aligned pixel-for-pixel with CursorGrid's
 * 60px coordinate grid. Renders batched unrevealed tiles + active shrinking voxel glints
 * without per-tile GC allocations so initial reveal stays locked at 60fps.
 */
export function OpeningBlockReveal({
  cellSize = 60,
  durationMs = 1150,
  onComplete,
}: OpeningBlockRevealProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [done, setDone] = useState(() =>
    typeof window !== 'undefined'
      ? (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
      : false,
  );

  useEffect(() => {
    if (done) {
      onCompleteRef.current?.();
    }
  }, [done]);

  useLayoutEffect(() => {
    if (done) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      setDone(true);
      return undefined;
    }

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) {
      setDone(true);
      return undefined;
    }

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    // 1x integer surface is crisp for axis-aligned 60px solid tiles & 1px seams while cutting GPU upload 4x
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const cols = Math.ceil(width / cellSize) + 1;
    const rows = Math.ceil(height / cellSize) + 1;
    const offX = (width - cols * cellSize) / 2;
    const offY = (height - rows * cellSize) / 2;

    const cx = (cols - 1) * 0.5;
    const cy = (rows - 1) * 0.5;
    const maxDist = Math.max(1, Math.hypot(cx, cy));

    const count = cols * rows;
    const startNorm = new Float32Array(count);
    const accentType = new Uint8Array(count);
    const revealSpan = 0.24;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const dist = Math.hypot(c - cx, r - cy) / maxDist;
        const jitter = tileHash(c, r);
        // Radiates from center outward with crisp organic block-cluster jitter
        startNorm[idx] = Math.min(0.76, dist * 0.52 + jitter * 0.26);
        accentType[idx] = jitter > 0.38 ? 1 : 0; // 1 = lime #A3E635, 0 = sky #38BDF8
      }
    }

    const renderFrame = (elapsedMs: number) => {
      const globalT = Math.min(1, Math.max(0, elapsedMs / durationMs));
      ctx.clearRect(0, 0, width, height);

      // Batch 1: All unrevealed obsidian block fills in a single path
      let hasUnrevealed = false;
      ctx.beginPath();
      for (let r = 0; r < rows; r += 1) {
        const y = offY + r * cellSize;
        for (let c = 0; c < cols; c += 1) {
          const idx = r * cols + c;
          if (globalT <= startNorm[idx]) {
            ctx.rect(offX + c * cellSize, y, cellSize + 0.5, cellSize + 0.5);
            hasUnrevealed = true;
          }
        }
      }
      if (hasUnrevealed) {
        ctx.fillStyle = '#06070A';
        ctx.fill();

        // Batch 2: All unrevealed blueprint seams in a single stroke pass
        ctx.beginPath();
        for (let r = 0; r < rows; r += 1) {
          const y = offY + r * cellSize + 0.5;
          for (let c = 0; c < cols; c += 1) {
            const idx = r * cols + c;
            if (globalT <= startNorm[idx]) {
              ctx.rect(offX + c * cellSize + 0.5, y, cellSize - 1, cellSize - 1);
            }
          }
        }
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Active shrinking/fading tiles with lime/sky glint rims (zero string allocation via lookup tables)
      ctx.lineWidth = 1.25;
      for (let r = 0; r < rows; r += 1) {
        const y = offY + r * cellSize;
        for (let c = 0; c < cols; c += 1) {
          const idx = r * cols + c;
          const local = (globalT - startNorm[idx]) / revealSpan;
          if (local <= 0 || local >= 1) continue;

          const x = offX + c * cellSize;
          const eased = easeOutCubic(local);
          const alphaStep = Math.min(PALETTE_STEPS, Math.max(0, Math.round((1 - eased) * PALETTE_STEPS)));
          const scale = 1 - eased * 0.14;
          const size = cellSize * scale;
          const inset = (cellSize - size) * 0.5;

          ctx.fillStyle = OBSIDIAN_ALPHA[alphaStep];
          ctx.fillRect(x + inset, y + inset, size, size);

          const glint = Math.sin(local * Math.PI) * 0.65;
          const glintStep = Math.min(
            PALETTE_STEPS,
            Math.max(0, Math.round((accentType[idx] === 1 ? glint : glint * 0.85) * PALETTE_STEPS)),
          );
          ctx.strokeStyle = accentType[idx] === 1 ? LIME_GLINT[glintStep] : SKY_GLINT[glintStep];
          ctx.strokeRect(x + inset + 0.5, y + inset + 0.5, size - 1, size - 1);
        }
      }

      return globalT < 1;
    };

    // Draw fully opaque frame 0 synchronously before first paint
    renderFrame(0);

    let rafId = 0;
    let settleTicks = 1;
    let prevNow = performance.now();
    let elapsedMs = 0;

    const tick = (now: number) => {
      if (settleTicks > 0) {
        settleTicks -= 1;
        prevNow = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rawDt = Math.max(0, now - prevNow);
      prevNow = now;
      // Cap single-frame delta so initial GPU settle never causes blocks to pop suddenly
      const dt = Math.min(28, Math.max(1, rawDt));
      elapsedMs = Math.min(durationMs, elapsedMs + dt);

      const hasMore = renderFrame(elapsedMs);
      if (hasMore) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDone(true);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [cellSize, durationMs, done]);

  if (done) return null;

  return (
    <canvas
      ref={canvasRef}
      data-opening-reveal
      data-liquid-ignore
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[95] h-full w-full"
    />
  );
}

export default OpeningBlockReveal;
