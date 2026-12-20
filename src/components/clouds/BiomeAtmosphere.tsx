import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export interface BiomeAtmosphereProps {
  className?: string;
}

const BIOME_SECTION_IDS = [
  'biome-sky',
  'biome-overworld',
  'biome-redstone',
  'biome-end',
] as const;

function countMountedBiomes(): number {
  if (typeof document === 'undefined') return 0;
  let count = 0;
  for (const id of BIOME_SECTION_IDS) {
    if (document.getElementById(id)) {
      count += 1;
    }
  }
  return count;
}

export function BiomeAtmosphere({ className = '' }: BiomeAtmosphereProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const skyHorizonRef = useRef<HTMLDivElement>(null);
  const overworldRef = useRef<HTMLDivElement>(null);
  const redstoneRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [mountSyncKey, setMountSyncKey] = useState(0);

  // Gracefully observe late-mounted biome sections if rendered asynchronously
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (countMountedBiomes() === BIOME_SECTION_IDS.length) return;

    let rafId = 0;
    const observer = new MutationObserver(() => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setMountSyncKey((prev) => prev + 1);
        if (countMountedBiomes() === BIOME_SECTION_IDS.length) {
          observer.disconnect();
        }
      });
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  useGSAP(
    () => {
      const skySection = document.getElementById('biome-sky');
      const overworldSection = document.getElementById('biome-overworld');
      const redstoneSection = document.getElementById('biome-redstone');
      const endSection = document.getElementById('biome-end');

      // Reset higher strata to 0 before binding ScrollTriggers
      if (overworldRef.current) gsap.set(overworldRef.current, { opacity: 0 });
      if (redstoneRef.current) gsap.set(redstoneRef.current, { opacity: 0 });
      if (endRef.current) gsap.set(endRef.current, { opacity: 0 });

      const mm = gsap.matchMedia();

      // Opacity-only crossfades are safe and subtle under both standard and reduced-motion modes
      mm.add('all', () => {
        if (skySection && skyHorizonRef.current) {
          gsap.fromTo(
            skyHorizonRef.current,
            { opacity: 0.9 },
            {
              opacity: 0.25,
              ease: 'none',
              scrollTrigger: {
                trigger: skySection,
                start: 'top top',
                end: 'bottom top',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (overworldSection && overworldRef.current) {
          gsap.fromTo(
            overworldRef.current,
            { opacity: 0 },
            {
              opacity: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: overworldSection,
                start: 'top bottom',
                end: 'top 25%',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (redstoneSection && redstoneRef.current) {
          gsap.fromTo(
            redstoneRef.current,
            { opacity: 0 },
            {
              opacity: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: redstoneSection,
                start: 'top bottom',
                end: 'top 25%',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        if (endSection && endRef.current) {
          gsap.fromTo(
            endRef.current,
            { opacity: 0 },
            {
              opacity: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: endSection,
                start: 'top bottom',
                end: 'top 25%',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }
      });

      return () => {
        mm.revert();
      };
    },
    { scope: containerRef, dependencies: [mountSyncKey] },
  );

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 overflow-hidden select-none ${className}`}
      style={{ zIndex: 'var(--z-backdrop)' }}
    >
      {/* Layer 1: Sky Zenith (#0B192C -> #15314B) — Base layer always visible */}
      <div
        data-biome-layer="sky"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, var(--biome-sky-zenith) 0%, #0F233B 54%, var(--biome-sky-horizon) 100%)',
        }}
      >
        <div
          ref={skyHorizonRef}
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 50% at 50% 82%, rgba(56, 189, 248, 0.16) 0%, rgba(21, 49, 75, 0.25) 52%, transparent 100%)',
          }}
        />
      </div>

      {/* Layer 2: Overworld (#0B1218) */}
      <div
        ref={overworldRef}
        data-biome-layer="overworld"
        className="absolute inset-0 opacity-0"
        style={{
          background:
            'linear-gradient(180deg, #0D1924 0%, var(--biome-overworld-bg) 42%, #080E14 100%)',
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 55% at 22% 28%, rgba(16, 185, 129, 0.11) 0%, transparent 65%), radial-gradient(ellipse 70% 50% at 80% 72%, rgba(56, 189, 248, 0.09) 0%, transparent 65%)',
          }}
        />
      </div>

      {/* Layer 3: Redstone Core (#120B0D) */}
      <div
        ref={redstoneRef}
        data-biome-layer="redstone"
        className="absolute inset-0 opacity-0"
        style={{
          background:
            'linear-gradient(180deg, #160D10 0%, var(--biome-redstone-bg) 52%, #0D0709 100%)',
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 52% at 50% 42%, rgba(239, 68, 68, 0.14) 0%, rgba(245, 158, 11, 0.06) 45%, transparent 72%)',
          }}
        />
      </div>

      {/* Layer 4: End Dimension (#0B0812) */}
      <div
        ref={endRef}
        data-biome-layer="end"
        className="absolute inset-0 opacity-0"
        style={{
          background:
            'linear-gradient(180deg, #0E0A18 0%, var(--biome-end-bg) 55%, #07050C 100%)',
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 78% 58% at 50% 35%, rgba(168, 85, 247, 0.15) 0%, rgba(56, 189, 248, 0.05) 48%, transparent 74%)',
          }}
        />
      </div>

      {/* Micro-Dither Grain Overlay to eliminate 8-bit gradient banding */}
      <div className="dither-grain absolute inset-0 opacity-70" />
    </div>
  );
}

export default BiomeAtmosphere;
