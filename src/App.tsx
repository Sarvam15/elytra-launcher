import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import liquidGL, { type LiquidGLLensInstance } from 'liquid-gl';
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useSound } from '@/audio/SoundProvider';
import { BiomeAtmosphere } from '@/components/clouds/BiomeAtmosphere';
import { CloudVeilTransition, VEIL_THEMES } from '@/components/clouds/CloudVeilTransition';
import { VoxelCloudStrata } from '@/components/clouds/VoxelCloudStrata';
import { EndermanGlassShowcase } from '@/components/launcher/EndermanGlassShowcase';
import { HudBiomeFrame } from '@/components/launcher/HudBiomeFrame';
import { LauncherCommandCenter } from '@/components/launcher/LauncherCommandCenter';
import { XpScrollBar } from '@/components/launcher/XpScrollBar';
import { HeroHorizontalClouds, OranoSectionSeam } from '@/components/motion/BiomeTransitionStages';
import {
  ORANO_MENU_SECTIONS,
  OranoMenuSystem,
} from '@/components/navigation/OranoMenu';
import { HackyText } from '@/components/motion/HackyText';
import { KineticHeading } from '@/components/motion/KineticHeading';
import { MatrixDotLoader } from '@/components/motion/MatrixDotLoader';
import { StreamingText } from '@/components/motion/StreamingText';
import { CursorGrid } from '@/components/motion/CursorGrid';
import { MagneticCursor } from '@/components/motion/MagneticCursor';
import { MagneticWrap } from '@/components/motion/MagneticWrap';
import { OpeningBlockReveal } from '@/components/motion/OpeningBlockReveal';
import { ParallaxWatermark } from '@/components/motion/ParallaxWatermark';
import { AmbientParticlesCanvas } from '@/components/three/AmbientParticlesCanvas';
import { CinematicHeroWorld } from '@/components/three/CinematicHeroWorld';
import { EndDimensionStage } from '@/components/three/EndDimensionStage';
import { LiquidGlassFilter } from '@/components/three/LiquidGlassFilter';
import { NetherGhastStage } from '@/components/three/NetherGhastStage';

const AeroShards = lazy(() => import('@/components/three/AeroShards'));
import { CraftingMatrix } from '@/components/ui/CraftingMatrix';
import { HotbarDock } from '@/components/ui/HotbarDock';
import { ModpackCard } from '@/components/ui/ModpackCard';
import { VoxelButton } from '@/components/ui/VoxelButton';
import { VoxelIcon } from '@/components/ui/VoxelIcon';
import { BENCHMARK_METRICS, HOTBAR_SLOTS, MODPACK_VAULT } from '@/data/launcherData';
import type { BiomeId, HotbarSlot, ModpackItem, OsTarget } from '@/types/elytra';

gsap.registerPlugin(ScrollTrigger);

interface OsReleaseInfo {
  os: OsTarget;
  shortLabel: string;
  fileName: string;
  sizeLabel: string;
  sha256: string;
}

const OS_RELEASES: Record<OsTarget, OsReleaseInfo> = {
  'macOS Apple Silicon': {
    os: 'macOS Apple Silicon',
    shortLabel: 'macOS',
    fileName: 'Elytra-Launcher-arm64.dmg',
    sizeLabel: '28.4 MB',
    sha256: 'e8f9a2c417d8b3e90512a4f69c18d774b032e1f9a82b44c6d0e1a928f441c7b2',
  },
  'Windows x64': {
    os: 'Windows x64',
    shortLabel: 'Windows',
    fileName: 'Elytra-Launcher-x64.msi',
    sizeLabel: '24.1 MB',
    sha256: '7c31d8a904b2f61e8c33920b5d44a7e1f90c22b64e8a13d7f092c148a35b6e01',
  },
  'Linux AppImage': {
    os: 'Linux AppImage',
    shortLabel: 'Linux',
    fileName: 'Elytra-Launcher-x86_64.AppImage',
    sizeLabel: '26.8 MB',
    sha256: '4a90b12e77c5f38d19e4a2b60f83c712d549e0a1b82f6c39d140a772e5c8b913',
  },
};

const OS_ORDER: OsTarget[] = ['macOS Apple Silicon', 'Windows x64', 'Linux AppImage'];

const HERO_FEATURES = [
  { icon: Zap, title: 'Instant Launch', subtitle: 'Get in-game faster' },
  { icon: Layers, title: 'Massive Mod Ecosystem', subtitle: 'Customize your world' },
  { icon: Globe, title: 'Global Servers', subtitle: 'Play with millions' },
  { icon: Sparkles, title: 'Optimized Performance', subtitle: 'Smooth. Always.' },
] as const;

const BIOME_SECTIONS: ReadonlyArray<{ id: string; biome: BiomeId }> = [
  { id: 'biome-sky', biome: 'sky' },
  { id: 'biome-overworld', biome: 'overworld' },
  { id: 'biome-redstone', biome: 'redstone' },
  { id: 'section-enderman', biome: 'end' },
  { id: 'biome-end', biome: 'end' },
];

function detectClientOs(): OsTarget {
  if (typeof navigator === 'undefined') return 'macOS Apple Silicon';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'Windows x64';
  if (ua.includes('linux')) return 'Linux AppImage';
  return 'macOS Apple Silicon';
}

export default function App() {
  const sound = useSound();
  const lenisRef = useRef<Lenis | null>(null);
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroContentRef = useRef<HTMLDivElement | null>(null);
  const heroStripRef = useRef<HTMLDivElement | null>(null);
  const heroPortalBloomRef = useRef<HTMLDivElement | null>(null);
  const heroPortalIrisRef = useRef<SVGSVGElement | null>(null);
  const heroPortalCircleRef = useRef<SVGCircleElement | null>(null);
  const heroPortalSkyRef = useRef<HTMLDivElement | null>(null);
  const heroDiveProgressRef = useRef<number>(0);

  const overworldStageRef = useRef<HTMLElement | null>(null);
  const overworldWipeRef = useRef<HTMLDivElement | null>(null);
  const launcherDockRef = useRef<HTMLDivElement | null>(null);

  const craftingSectionRef = useRef<HTMLElement | null>(null);
  const modpacksSectionRef = useRef<HTMLElement | null>(null);
  const benchmarkSectionRef = useRef<HTMLElement | null>(null);
  const endSectionRef = useRef<HTMLElement | null>(null);
  const endApertureRef = useRef<HTMLDivElement | null>(null);
  const endLeftColRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLElement | null>(null);
  const footerTopShutterRef = useRef<HTMLDivElement | null>(null);
  const footerBottomShutterRef = useRef<HTMLDivElement | null>(null);

  const [selectedOs, setSelectedOs] = useState<OsTarget>(() => detectClientOs());
  const [isPastHero, setIsPastHero] = useState(false);
  const [activeBiome, setActiveBiome] = useState<BiomeId>('sky');
  const [activeSlot, setActiveSlot] = useState(1);
  const [activeNavId, setActiveNavId] = useState<string>('biome-sky');
  const [launchingPackId, setLaunchingPackId] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [aeroShardsError, setAeroShardsError] = useState(false);
  const [mountAeroShards, setMountAeroShards] = useState(false);
  const [belowFoldMounted, setBelowFoldMounted] = useState(false);
  const [inspectingStage, setInspectingStage] = useState(false);
  const [heroDownloadPulseKey, setHeroDownloadPulseKey] = useState(0);

  const armBelowFold = useCallback(() => {
    startTransition(() => {
      setBelowFoldMounted(true);
    });
  }, []);

  // Keep OpeningBlockReveal (1150ms) 100% uncontested at 60fps; mount below-fold sections
  // right when it clears (or immediately if the visitor scrolls/wheels/touches early).
  useEffect(() => {
    if (belowFoldMounted) return undefined;
    const onEarlyInteract = () => armBelowFold();
    window.addEventListener('wheel', onEarlyInteract, { passive: true, once: true });
    window.addEventListener('touchstart', onEarlyInteract, { passive: true, once: true });
    window.addEventListener('scroll', onEarlyInteract, { passive: true, once: true });
    const safetyTimer = window.setTimeout(armBelowFold, 1450);
    return () => {
      window.removeEventListener('wheel', onEarlyInteract);
      window.removeEventListener('touchstart', onEarlyInteract);
      window.removeEventListener('scroll', onEarlyInteract);
      window.clearTimeout(safetyTimer);
    };
  }, [belowFoldMounted, armBelowFold]);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const activeRelease = useMemo(() => OS_RELEASES[selectedOs], [selectedOs]);
  const canInspectStage = activeBiome === 'redstone' || activeBiome === 'end';

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const onMenuState = (event: Event) => {
      const lenis = lenisRef.current;
      if (!lenis) return;
      const open = (event as CustomEvent<{ open?: boolean }>).detail?.open;
      if (open) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };
    window.addEventListener('elytra:menu-state', onMenuState);
    return () => window.removeEventListener('elytra:menu-state', onMenuState);
  }, []);

  // Lenis + GSAP ScrollTrigger synchronization
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let tickerFn: ((time: number) => void) | null = null;

    if (!prefersReducedMotion) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.2,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ScrollTrigger.update);

      tickerFn = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    let spyRafId = 0;
    let lastPastHero = false;
    let lastSlot = 1;
    let lastBiome: BiomeId = 'sky';
    let lastNav = 'biome-sky';

    const updateProgressAndSpy = () => {
      spyRafId = 0;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const rawProgress = docHeight > 0 ? window.scrollY / docHeight : 0;
      const nextPastHero = rawProgress > 0.06;
      if (nextPastHero !== lastPastHero) {
        lastPastHero = nextPastHero;
        setIsPastHero(nextPastHero);
      }

      const probeY = window.innerHeight * 0.42;
      let matchedSlot: HotbarSlot = HOTBAR_SLOTS[0];
      for (const slot of HOTBAR_SLOTS) {
        if (slot.targetSectionId.startsWith('__')) continue;
        const el = document.getElementById(slot.targetSectionId);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= probeY) {
          matchedSlot = slot;
        }
      }
      if (matchedSlot.slot !== lastSlot) {
        lastSlot = matchedSlot.slot;
        setActiveSlot(matchedSlot.slot);
      }

      let matchedBiome: BiomeId = 'sky';
      for (const entry of BIOME_SECTIONS) {
        const el = document.getElementById(entry.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= probeY) {
          matchedBiome = entry.biome;
        }
      }
      if (matchedBiome !== lastBiome) {
        lastBiome = matchedBiome;
        setActiveBiome(matchedBiome);
      }

      let matchedNav: string = ORANO_MENU_SECTIONS[0].id;
      for (const item of ORANO_MENU_SECTIONS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= probeY) {
          matchedNav = item.id;
        }
      }
      if (matchedNav !== lastNav) {
        lastNav = matchedNav;
        setActiveNavId(matchedNav);
      }
    };

    const scheduleSpy = () => {
      if (spyRafId === 0) {
        spyRafId = window.requestAnimationFrame(updateProgressAndSpy);
      }
    };

    updateProgressAndSpy();
    window.addEventListener('scroll', scheduleSpy, { passive: true });
    window.addEventListener('resize', scheduleSpy, { passive: true });

    const refreshTimer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => ScrollTrigger.refresh(), { timeout: 180 });
      } else {
        ScrollTrigger.refresh();
      }
    }, 1120);

    return () => {
      if (spyRafId !== 0) window.cancelAnimationFrame(spyRafId);
      window.clearTimeout(refreshTimer);
      window.removeEventListener('scroll', scheduleSpy);
      window.removeEventListener('resize', scheduleSpy);
      if (tickerFn) {
        gsap.ticker.remove(tickerFn);
      }
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, []);

  // Master KPRverse-inspired pinned scroll choreography across all chapters
  useEffect(() => {
    const heroStage = heroStageRef.current;
    const heroSection = heroSectionRef.current;
    const heroContent = heroContentRef.current;
    const heroStrip = heroStripRef.current;
    const heroPortalBloom = heroPortalBloomRef.current;
    const heroPortalIris = heroPortalIrisRef.current;
    const heroPortalCircle = heroPortalCircleRef.current;
    const heroPortalSky = heroPortalSkyRef.current;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: reduce)', () => {
      heroDiveProgressRef.current = 0;
      if (heroStage) {
        gsap.set(heroStage.querySelectorAll('[data-hero-cloud]'), { opacity: 0 });
      }
      if (heroSection) gsap.set(heroSection, { autoAlpha: 1 });
      if (heroContent) gsap.set(heroContent, { y: 0, autoAlpha: 1, scale: 1 });
      if (heroStrip) gsap.set(heroStrip, { y: 0, autoAlpha: 1 });
      if (heroPortalBloom) gsap.set(heroPortalBloom, { opacity: 0 });
      if (heroPortalIris) gsap.set(heroPortalIris, { opacity: 0 });
      if (heroPortalSky) gsap.set(heroPortalSky, { opacity: 0 });
    });

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // ACT I: Pinned Hero Portal Dive -> Vector SVG Sky Circle Expansion + Horizontal Layer-Matched Clouds
      if (heroStage && heroContent && heroStrip) {
        const leftCloud = heroStage.querySelector('[data-hero-cloud="left"]');
        const rightCloud = heroStage.querySelector('[data-hero-cloud="right"]');

        if (leftCloud) gsap.set(leftCloud, { xPercent: -108, scale: 1.18, opacity: 0 });
        if (rightCloud) gsap.set(rightCloud, { xPercent: 108, scale: 1.18, opacity: 0 });
        if (heroPortalIris) gsap.set(heroPortalIris, { opacity: 0 });
        if (heroPortalCircle) gsap.set(heroPortalCircle, { attr: { r: 1.2 } });

        const heroTl = gsap.timeline({
          scrollTrigger: {
            trigger: heroStage,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
              heroDiveProgressRef.current = self.progress;
            },
          },
        });

        heroTl
          .to(heroContent, { y: -72, scale: 0.9, autoAlpha: 0, duration: 0.42, ease: 'power2.in' }, 0)
          .to(heroStrip, { y: 64, autoAlpha: 0, duration: 0.36, ease: 'power2.in' }, 0);

        if (heroPortalBloom) {
          heroTl
            .fromTo(
              heroPortalBloom,
              { scale: 0.35, opacity: 0 },
              { scale: 2.0, opacity: 0.9, duration: 0.42, ease: 'power2.in' },
              0.28
            )
            .to(heroPortalBloom, { opacity: 0, duration: 0.22, ease: 'power1.out' }, 0.74);
        }

        if (heroPortalIris && heroPortalCircle) {
          heroTl
            .to(
              heroPortalIris,
              { opacity: 1, duration: 0.08, ease: 'power1.out' },
              0.36
            )
            .to(
              heroPortalCircle,
              { attr: { r: 1188 }, duration: 0.5, ease: 'power2.inOut' },
              0.36
            );
        }
        if (heroPortalSky) {
          heroTl.fromTo(
            heroPortalSky,
            { opacity: 0 },
            { opacity: 1, duration: 0.22, ease: 'sine.inOut' },
            0.62
          );
        }

        if (leftCloud) {
          heroTl.to(
            leftCloud,
            { xPercent: -34, scale: 1.18, opacity: 0.92, duration: 0.46, ease: 'power1.inOut' },
            0.42
          );
        }
        if (rightCloud) {
          heroTl.to(
            rightCloud,
            { xPercent: 34, scale: 1.18, opacity: 0.92, duration: 0.46, ease: 'power1.inOut' },
            0.42
          );
        }
        if (heroSection) {
          heroTl.to(heroSection, { autoAlpha: 0, duration: 0.14, ease: 'none' }, 0.86);
        }
      }
    });

    return () => mm.revert();
  }, []);

  // Bind below-fold GSAP ScrollTrigger timelines once React 19 finishes concurrent below-fold mount
  useEffect(() => {
    if (!belowFoldMounted) return undefined;

    const overworldStage = overworldStageRef.current;
    const overworldWipe = overworldWipeRef.current;
    const launcherDock = launcherDockRef.current;
    const craftingSection = craftingSectionRef.current;
    const modpacksSection = modpacksSectionRef.current;
    const section = benchmarkSectionRef.current;
    const endSection = endSectionRef.current;
    const endAperture = endApertureRef.current;
    const endLeftCol = endLeftColRef.current;
    const footerEl = footerRef.current;
    const footerTop = footerTopShutterRef.current;
    const footerBottom = footerBottomShutterRef.current;

    const downstreamMm = gsap.matchMedia();
    downstreamMm.add('(prefers-reduced-motion: reduce)', () => {
      if (craftingSection) {
        const craftStage = craftingSection.querySelector('[data-crafting-stage]');
        const gridBay = craftingSection.querySelector('[data-craft-grid-bay]');
        const output = craftingSection.querySelector('[data-crafting-output]');
        if (craftStage) gsap.set(craftStage, { y: 0, scale: 1, autoAlpha: 1 });
        if (gridBay) gsap.set(gridBay, { x: 0, rotationY: 0, autoAlpha: 1 });
        if (output) gsap.set(output, { x: 0, rotationY: 0, autoAlpha: 1 });
      }
      if (modpacksSection) {
        gsap.set(modpacksSection.querySelectorAll('[data-modpack-slot]'), {
          y: 0,
          rotationX: 0,
          scale: 1,
          autoAlpha: 1,
        });
      }
      if (section) {
        const stageLoom = section.querySelector('[data-nether-stage-loom]');
        if (stageLoom) gsap.set(stageLoom, { scale: 1, autoAlpha: 1 });
        gsap.set(section.querySelectorAll('[data-bench-card]'), { y: 0, scale: 1, autoAlpha: 1 });
        gsap.set(section.querySelectorAll('[data-bench-bar]'), { scaleX: 1 });
      }
      if (endSection) {
        const endStage = endSection.querySelector('[data-end-stage-drift]');
        if (endStage) gsap.set(endStage, { y: 0, scale: 1, autoAlpha: 1 });
      }
      if (launcherDock) gsap.set(launcherDock, { rotationX: 0, rotationY: 0, y: 0, scale: 1, autoAlpha: 1 });
      if (endAperture) gsap.set(endAperture, { clipPath: 'none', scale: 1 });
      if (endLeftCol) gsap.set(endLeftCol, { x: 0, y: 0, autoAlpha: 1 });
      if (footerTop) gsap.set(footerTop, { y: 0, autoAlpha: 1 });
      if (footerBottom) gsap.set(footerBottom, { y: 0, autoAlpha: 1 });
    });

    downstreamMm.add('(prefers-reduced-motion: no-preference)', () => {

      // ACT II -> III: Overworld Architectural Multi-Slab Wipe + 3D Spatial Dock Entrance
      if (overworldStage && launcherDock) {
        if (overworldWipe) {
          const slabs = overworldWipe.querySelectorAll('[data-wipe-slab]');
          gsap.fromTo(
            slabs,
            { yPercent: 0 },
            {
              yPercent: -108,
              stagger: 0.08,
              ease: 'power3.inOut',
              scrollTrigger: {
                trigger: overworldStage,
                start: 'top 95%',
                end: 'top 25%',
                scrub: 0.65,
              },
            }
          );
        }

        gsap.fromTo(
          launcherDock,
          { rotationX: 16, rotationY: -6, scale: 0.85, y: 96, autoAlpha: 0.15 },
          {
            rotationX: 0,
            rotationY: 0,
            scale: 1,
            y: 0,
            autoAlpha: 1,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: overworldStage,
              start: 'top 86%',
              end: 'top 18%',
              scrub: 0.7,
            },
          }
        );
      }

      const addOranoSeamToTimeline = (tl: gsap.core.Timeline, root: HTMLElement) => {
        const line = root.querySelector('[data-orano-line]');
        const subline = root.querySelector('[data-orano-subline]');
        const wave = root.querySelector('[data-orano-wave]');

        if (line) {
          tl.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.72, ease: 'power2.out' }, 0);
        }
        if (subline) {
          tl.fromTo(subline, { scaleX: 0 }, { scaleX: 1, duration: 0.68, ease: 'power2.out' }, 0.08);
        }
        if (wave) {
          tl.fromTo(
            wave,
            { xPercent: -14, autoAlpha: 0 },
            { xPercent: 4, autoAlpha: 0.85, duration: 0.45, ease: 'sine.out' },
            0
          ).to(wave, { xPercent: 18, autoAlpha: 0, duration: 0.45, ease: 'sine.in' }, 0.45);
        }
      };

      // ACT IIIb: Balanced Twin-Bay Workbench Dock Lock + Orano Protect->P2 Seam
      if (craftingSection) {
        const craftWrap = craftingSection.querySelector('[data-crafting-stage]');
        const gridBay = craftingSection.querySelector('[data-craft-grid-bay]');
        const craftOutput = craftingSection.querySelector('[data-crafting-output]');

        const craftTl = gsap.timeline({
          scrollTrigger: {
            trigger: craftingSection,
            start: 'top 86%',
            end: 'top 26%',
            scrub: 1.0,
          },
        });

        addOranoSeamToTimeline(craftTl, craftingSection);
        if (craftWrap) {
          craftTl.fromTo(
            craftWrap,
            { scale: 0.95, y: 36, autoAlpha: 0.25 },
            { scale: 1, y: 0, autoAlpha: 1, duration: 0.85, ease: 'power2.out' },
            0
          );
        }
        if (gridBay) {
          craftTl.fromTo(
            gridBay,
            { x: -28, rotationY: 8 },
            { x: 0, rotationY: 0, duration: 0.9, ease: 'power2.out' },
            0.05
          );
        }
        if (craftOutput) {
          craftTl.fromTo(
            craftOutput,
            { x: 28, rotationY: -8 },
            { x: 0, rotationY: 0, duration: 0.9, ease: 'power2.out' },
            0.05
          );
        }
      }

      // ACT IIIc: Orano Protect->P2 Seam + Levitation Altar 2x2 Cascade & Differential Column Glide
      if (modpacksSection) {
        const cards = Array.from(modpacksSection.querySelectorAll<HTMLElement>('[data-modpack-slot]'));
        const leftColCards = cards.filter((_, idx) => idx % 2 === 0);
        const rightColCards = cards.filter((_, idx) => idx % 2 === 1);

        const modpacksEntryTl = gsap.timeline({
          scrollTrigger: {
            trigger: modpacksSection,
            start: 'top 86%',
            end: 'top 28%',
            scrub: 1.0,
          },
        });

        addOranoSeamToTimeline(modpacksEntryTl, modpacksSection);
        if (cards.length) {
          modpacksEntryTl.fromTo(
            cards,
            { y: 56, rotationX: 12, scale: 0.94, autoAlpha: 0.15 },
            {
              y: 0,
              rotationX: 0,
              scale: 1,
              autoAlpha: 1,
              stagger: 0.08,
              duration: 0.85,
              ease: 'power2.out',
            },
            0.05
          );
        }

        if (leftColCards.length) {
          gsap.fromTo(
            leftColCards,
            { y: 0 },
            {
              y: -28,
              ease: 'none',
              immediateRender: false,
              scrollTrigger: {
                trigger: modpacksSection,
                start: 'top 28%',
                end: 'bottom 20%',
                scrub: 1.0,
              },
            }
          );
        }
        if (rightColCards.length) {
          gsap.fromTo(
            rightColCards,
            { y: 0 },
            {
              y: -8,
              ease: 'none',
              immediateRender: false,
              scrollTrigger: {
                trigger: modpacksSection,
                start: 'top 28%',
                end: 'bottom 20%',
                scrub: 1.0,
              },
            }
          );
        }
      }

      // ACT IV: Orano Protect->P2 Seam + 3D Nether Ghast Cavern Loom + Weighted Molten Benchmark Cards
      if (section) {
        const stageLoom = section.querySelector('[data-nether-stage-loom]');
        const benchCards = Array.from(section.querySelectorAll<HTMLElement>('[data-bench-card]'));

        const netherTl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: 'top 88%',
            end: 'top 28%',
            scrub: 1.05,
          },
        });

        addOranoSeamToTimeline(netherTl, section);
        if (stageLoom) {
          netherTl.fromTo(
            stageLoom,
            { scale: 1.14, autoAlpha: 0.35 },
            { scale: 1, autoAlpha: 1, duration: 1.0, ease: 'power2.out' },
            0
          );
        }
        if (benchCards.length) {
          netherTl.fromTo(
            benchCards,
            { y: 52, scale: 0.94, autoAlpha: 0.2 },
            { y: 0, scale: 1, autoAlpha: 1, stagger: 0.08, duration: 0.9, ease: 'power2.out' },
            0.08
          );
        }

        gsap.fromTo(
          section.querySelectorAll('[data-bench-bar]'),
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.85,
            stagger: 0.1,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: section,
              start: 'top 76%',
              once: true,
            },
          }
        );
      }

      // ACT V: Orano Protect->P2 Seam + Unclipped 3D End Dimension Citadel Horizon Drift + Balanced Left Installer Rise
      if (endSection) {
        const endStage = endSection.querySelector('[data-end-stage-drift]');

        const endTl = gsap.timeline({
          scrollTrigger: {
            trigger: endSection,
            start: 'top 88%',
            end: 'top 28%',
            scrub: 1.1,
          },
        });

        addOranoSeamToTimeline(endTl, endSection);
        if (endStage) {
          endTl.fromTo(
            endStage,
            { y: -32, scale: 1.12, autoAlpha: 0.3 },
            { y: 0, scale: 1, autoAlpha: 1, duration: 1.0, ease: 'power2.out' },
            0
          );
        }

        if (endLeftCol) {
          endTl.fromTo(
            endLeftCol,
            { x: -32, y: 36, autoAlpha: 0.15 },
            { x: 0, y: 0, autoAlpha: 1, duration: 0.85, ease: 'power2.out' },
            0.12
          );
        }
      }

      // ACT VI: Unblocked AeroShards + ELYTRA Wordmark Glide Emergence
      if (footerEl) {
        const footerTl = gsap.timeline({
          scrollTrigger: {
            trigger: footerEl,
            start: 'top 92%',
            end: 'top 42%',
            scrub: 1.0,
          },
        });

        if (footerTop && footerBottom) {
          footerTl
            .fromTo(footerTop, { y: 36, autoAlpha: 0.15 }, { y: 0, autoAlpha: 1, ease: 'power2.out' }, 0.08)
            .fromTo(footerBottom, { y: 42, autoAlpha: 0.15 }, { y: 0, autoAlpha: 1, ease: 'power2.out' }, 0.14);
        }
      }
    });

    ScrollTrigger.refresh();
    return () => downstreamMm.revert();
  }, [belowFoldMounted]);

  // Initialize LiquidGL on all Emerald Download CTAs once Hero opening reveal & layout settle
  useEffect(() => {
    if (!belowFoldMounted || typeof window === 'undefined') return undefined;

    let cancelled = false;
    let idleId = 0;
    let lenses: LiquidGLLensInstance[] = [];

    const initDownloadGlass = () => {
      if (cancelled) return;
      try {
        const result = liquidGL({
          target: '.emerald-liquid-glass',
          snapshot: 'body',
          resolution: 0.5,
          zIndex: 1,
          content: false,
          refraction: 0.028,
          aberration: 0.16,
          bevelDepth: 0.22,
          bevelWidth: 0.22,
          frost: 1.4,
          magnify: 1.04,
          shadow: false,
          specular: true,
          reveal: 'none',
          tint: 'rgba(6, 78, 59, 0.32)',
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
        // Fallback translucent CSS emerald glass stays active if WebGL is unavailable
      }
    };

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(initDownloadGlass, { timeout: 240 });
      } else {
        initDownloadGlass();
      }
    }, 360);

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
  }, [belowFoldMounted]);

  // Defer AeroShards dynamic chunk + WebGPU init until post-intro idle or footer proximity
  useEffect(() => {
    if (!belowFoldMounted || mountAeroShards) return undefined;
    const footerEl = footerRef.current;
    const arm = () => setMountAeroShards(true);

    let observer: IntersectionObserver | null = null;
    if (footerEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            arm();
            observer?.disconnect();
          }
        },
        { rootMargin: '1400px 0px' },
      );
      observer.observe(footerEl);
    }

    const idleTimer = window.setTimeout(arm, 2200);
    return () => {
      observer?.disconnect();
      window.clearTimeout(idleTimer);
    };
  }, [belowFoldMounted, mountAeroShards]);

  // Reset stage inspect surge if scrolling out of inspectable dimensions
  useEffect(() => {
    if (!canInspectStage && inspectingStage) {
      setInspectingStage(false);
    }
  }, [canInspectStage, inspectingStage]);

  // Ensure Press-and-Hold Inspect ALWAYS releases cleanly on pointerup / cancel / blur
  useEffect(() => {
    if (!inspectingStage) return;
    const stopInspect = () => setInspectingStage(false);
    window.addEventListener('pointerup', stopInspect, { passive: true });
    window.addEventListener('pointercancel', stopInspect, { passive: true });
    window.addEventListener('blur', stopInspect);
    return () => {
      window.removeEventListener('pointerup', stopInspect);
      window.removeEventListener('pointercancel', stopInspect);
      window.removeEventListener('blur', stopInspect);
    };
  }, [inspectingStage]);

  const handleStageInspectDown = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('a, button, input, select, textarea, [role="button"]')) {
        return;
      }
      sound.playPortalHum(0.6);
      setInspectingStage(true);
    },
    [sound]
  );

  // Crossfade procedural biome soundtrack as visitor scrolls between dimensions
  useEffect(() => {
    sound.setBiome(activeBiome);
  }, [activeBiome, sound]);

  useEffect(() => {
    if (!trailerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTrailerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trailerOpen]);

  const scrollToSection = useCallback((sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (!target) return;

    document.body.style.overflow = '';
    if (lenisRef.current) {
      lenisRef.current.start();
      lenisRef.current.scrollTo(target, { offset: sectionId === 'biome-sky' ? 0 : -80, duration: 1.05 });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectHotbarSlot = useCallback(
    (slot: HotbarSlot) => {
      if (slot.targetSectionId === '__TOGGLE_AUDIO__') {
        sound.toggle();
        return;
      }
      sound.playSelect(slot.slot - 5);
      setActiveSlot(slot.slot);
      setActiveBiome(slot.biome);
      scrollToSection(slot.targetSectionId);
    },
    [scrollToSection, sound]
  );

  const handleTriggerDownload = useCallback(() => {
    sound.playCraft();
    setHeroDownloadPulseKey((k) => k + 1);
    setDownloadStatus(`Installer ready: ${activeRelease.fileName} (${activeRelease.sizeLabel})`);
    window.setTimeout(() => {
      setDownloadStatus((current) =>
        current && current.includes(activeRelease.fileName) ? null : current
      );
    }, 5200);
  }, [activeRelease, sound]);

  const handleCopySha = useCallback(async () => {
    sound.playSelect(3);
    try {
      await navigator.clipboard.writeText(activeRelease.sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2200);
    } catch {
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2200);
    }
  }, [activeRelease.sha256, sound]);

  const handleLaunchPack = useCallback(
    (pack: ModpackItem) => {
      sound.playCraft();
      setLaunchingPackId(pack.id);
      setDownloadStatus(`Synced ${pack.name} (${pack.version}) into Launcher`);
      window.setTimeout(() => {
        setLaunchingPackId((current) => (current === pack.id ? null : current));
      }, 2200);
    },
    [sound]
  );

  return (
    <div className="relative min-h-screen bg-[#06070A] text-[#F8FAFC] selection:bg-[#A3E635]/25">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[95] focus:rounded-[4px] focus:border focus:border-[#A3E635] focus:bg-[#0B0D13] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[#F8FAFC]"
      >
        Skip to main content
      </a>

      <LiquidGlassFilter />
      <OpeningBlockReveal cellSize={60} durationMs={1150} onComplete={armBelowFold} />
      <BiomeAtmosphere />
      <AmbientParticlesCanvas biome={activeBiome} />
      <MagneticCursor />
      <HudBiomeFrame
        activeBiome={activeBiome}
        visible={isPastHero}
        canInspect={canInspectStage}
        inspecting={inspectingStage}
      />
      <XpScrollBar
        activeBiome={activeBiome}
        visible={true}
        onPillClick={() => {
          sound.playSelect(1);
          scrollToSection('biome-overworld');
        }}
      />

      {/* ====================================================================
          ORANO-STYLE 2-ITEM TOP MENU BAR (HOME + MENU) & EXPANDING DRAWER
         ==================================================================== */}
      <OranoMenuSystem
        activeNavId={activeNavId}
        onGoHome={() => scrollToSection('biome-sky')}
        onSelectSection={scrollToSection}
      />

      {/* Offline connection toast (only appears when offline) */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="voxel-bevel fixed bottom-24 left-4 z-[var(--z-header)] flex items-center gap-3 rounded-[6px] border border-[#F59E0B]/40 bg-[#0B0D13]/92 px-3.5 py-2.5 backdrop-blur-md"
        >
          <MatrixDotLoader
            variant="twinkle"
            size={3}
            gap={2}
            activeColor="#F59E0B"
            baseColor="rgba(245, 158, 11, 0.25)"
            label="Offline mode"
          />
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FDE68A]">
            Offline · Local Launcher Cache
          </span>
        </div>
      )}

      {/* Live download toast */}
      {downloadStatus && (
        <div
          role="status"
          aria-live="polite"
          className="voxel-bevel fixed inset-x-4 bottom-24 z-[var(--z-header)] rounded-[4px] border border-[#A3E635]/40 bg-[#0B0D13]/95 px-4 py-3 text-sm text-[#F8FAFC] sm:inset-x-auto sm:bottom-auto sm:right-8 sm:top-24 sm:max-w-sm"
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#A3E635]" aria-hidden="true" />
            <p className="font-mono text-xs leading-relaxed text-[#E2E8F0]">{downloadStatus}</p>
          </div>
        </div>
      )}

      {/* Trailer Flythrough Modal */}
      {trailerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Elytra Engine Showcase"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="voxel-bevel relative w-full max-w-3xl overflow-hidden rounded-[6px] border border-white/15 bg-[#0B0D13]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3E635]">
                  REAL-TIME ENGINE REEL
                </p>
                <h2 className="font-display mt-0.5 text-lg font-bold text-[#F8FAFC]">
                  Inside Elytra Architecture
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTrailerOpen(false)}
                aria-label="Close trailer modal"
                className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-white/15 bg-white/5 text-[#CBD5E1] hover:border-white/30 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative h-72 w-full overflow-hidden bg-[#06070A] sm:h-96">
              <CinematicHeroWorld />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0D13] via-transparent to-transparent" />
              <div className="absolute inset-x-6 bottom-5 flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-[#CBD5E1]">
                  Zero-restart Iris shaders, instant Modrinth sync, native hardware acceleration.
                </p>
                <VoxelButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setTrailerOpen(false);
                    scrollToSection('biome-overworld');
                  }}
                >
                  <span>Explore Launcher</span>
                </VoxelButton>
              </div>
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className="relative z-[var(--z-section-content)]">
        {/* ================================================================
            SECTION 1: PINNED FULL-BLEED CINEMATIC HERO & PORTAL DIVE
           ================================================================ */}
        <div
          id="biome-sky"
          ref={heroStageRef}
          className="relative z-[15] min-h-[168vh]"
        >
          <section
            ref={heroSectionRef}
            aria-label="Hero Showcase"
            className="sticky top-0 flex h-screen flex-col justify-between overflow-hidden pt-24 pb-0"
          >
            <div className="absolute inset-0 z-0">
              <CinematicHeroWorld diveProgressRef={heroDiveProgressRef} />
            </div>
            <VoxelCloudStrata variant="hero" className="z-[1] isolate opacity-30" />

            {/* Portal Vortex Bloom & Expanding GPU Sky Circle matching Overworld Veil */}
            <div
              ref={heroPortalBloomRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-[18%] right-[6%] z-[4] h-[52vw] max-h-[620px] w-[52vw] max-w-[620px] rounded-full opacity-0 will-change-transform"
              style={{
                background:
                  'radial-gradient(circle, rgba(240, 171, 252, 0.54) 0%, rgba(168, 85, 247, 0.32) 32%, rgba(56, 189, 248, 0.14) 58%, rgba(56, 189, 248, 0.03) 78%, transparent 94%)',
              }}
            />
            <svg
              ref={heroPortalIrisRef}
              aria-hidden="true"
              viewBox="0 0 1440 900"
              preserveAspectRatio="xMidYMid slice"
              className="pointer-events-none absolute inset-0 z-[15] h-full w-full opacity-0"
            >
              <defs>
                <radialGradient id="hero-portal-sky-grad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#7DD3FC" />
                  <stop offset="28%" stopColor="#4BA4E8" />
                  <stop offset="58%" stopColor="#2B87D3" />
                  <stop offset="84%" stopColor="#15599C" />
                  <stop offset="100%" stopColor="#0E355E" />
                </radialGradient>
              </defs>
              <circle
                ref={heroPortalCircleRef}
                cx={1008}
                cy={378}
                r={1.2}
                fill="url(#hero-portal-sky-grad)"
              />
            </svg>
            <div
              ref={heroPortalSkyRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15] opacity-0 will-change-opacity"
              style={{
                background: VEIL_THEMES.overworld.backdropGradient,
              }}
            />
            <HeroHorizontalClouds />

          {/* Left obsidian atmospheric vignette for crisp headline contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[2] bg-[#06070A]/60 sm:bg-transparent"
            style={{
              backgroundImage:
                'linear-gradient(90deg, rgba(6,7,10,0.92) 0%, rgba(6,7,10,0.68) 36%, rgba(6,7,10,0.08) 68%, rgba(6,7,10,0.18) 100%), linear-gradient(180deg, rgba(6,7,10,0.45) 0%, transparent 20%, transparent 74%, rgba(6,7,10,0.92) 100%)',
            }}
          />

          {/* Interactive WebGL Cursor Grid opening effect */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
            <CursorGrid
              cellSize={60}
              color="#A3E635"
              gridColor="#38BDF8"
              highlight="area"
              gridStyle="lines"
              radius={160}
              holdTime={400}
              fadeDuration={800}
              fillOpacity={0.06}
              gridOpacity={0.08}
              spotlight={0.6}
              clickPulse
              intro={true}
            />
          </div>

          {/* Left Typographic Stack */}
          <div
            ref={heroContentRef}
            className="relative z-10 mx-auto my-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-10"
          >
            <div className="max-w-2xl">
              <div className="mb-5 flex items-center gap-4">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.26em] text-[#94A3B8]">
                  MINECRAFT • REIMAGINED
                </p>
                <span className="h-px w-24 bg-white/15 sm:w-36" aria-hidden="true" />
              </div>

              <KineticHeading
                as="h1"
                immediate
                lines={['BUILD', 'EXPLORE', 'TOGETHER']}
                accentLineIndex={2}
                accentColorClass="text-[#A3E635]"
                showBracketOnAccent
                className="text-4xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-6xl lg:text-[4.45rem] lg:leading-[0.94]"
              />

              <StreamingText
                as="p"
                delayMs={420}
                gapMs={42}
                text="The next-gen Minecraft launcher for a new generation of players."
                className="mt-6 max-w-[38ch] text-base leading-relaxed text-[#CBD5E1] sm:text-lg"
              />

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <MagneticWrap strength={0.18}>
                  <button
                    type="button"
                    onMouseEnter={() => sound.playHover(2)}
                    onPointerMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.style.setProperty('--btn-x', `${e.clientX - rect.left}px`);
                      e.currentTarget.style.setProperty('--btn-y', `${e.clientY - rect.top}px`);
                    }}
                    onClick={handleTriggerDownload}
                    className="cta-emerald-gem group relative inline-flex min-h-[54px] cursor-pointer items-center gap-3.5 rounded-[11px] px-5 pr-4 text-sm font-semibold text-[#ECFDF5]"
                  >
                    {/* Live LiquidGL Emerald Refractive Lens Layer */}
                    <span
                      aria-hidden="true"
                      className="emerald-liquid-glass pointer-events-none absolute inset-0 z-[1] rounded-[inherit]"
                      style={{
                        backgroundColor: 'rgba(6, 78, 59, 0.34)',
                        backdropFilter: 'blur(12px) saturate(165%)',
                        WebkitBackdropFilter: 'blur(12px) saturate(165%)',
                      }}
                    />

                    {/* Interactive cursor-tracking caustic emerald spotlight */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-[4] opacity-0 transition-opacity duration-200 group-hover:opacity-100 motion-reduce:hidden"
                      style={{
                        background:
                          'radial-gradient(160px circle at var(--btn-x, 50%) var(--btn-y, 50%), rgba(167, 243, 208, 0.36), rgba(163, 230, 53, 0.16) 44%, transparent 74%)',
                      }}
                    />

                    {/* Chamfered Emerald Precision Corner Brackets */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-1 z-[4] transition-[inset] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:inset-[6px] group-active:inset-[7px]"
                    >
                      <span className="absolute left-0 top-0 h-2 w-2 border-l-2 border-t-2 border-[#A7F3D0]/85 transition-transform duration-200 group-hover:translate-x-[2px] group-hover:translate-y-[2px]" />
                      <span className="absolute right-0 top-0 h-2 w-2 border-r-2 border-t-2 border-[#A7F3D0]/85 transition-transform duration-200 group-hover:-translate-x-[2px] group-hover:translate-y-[2px]" />
                      <span className="absolute bottom-0 left-0 h-2 w-2 border-b-2 border-l-2 border-[#A3E635]/80 transition-transform duration-200 group-hover:translate-x-[2px] group-hover:-translate-y-[2px]" />
                      <span className="absolute bottom-0 right-0 h-2 w-2 border-b-2 border-r-2 border-[#A3E635]/80 transition-transform duration-200 group-hover:-translate-x-[2px] group-hover:-translate-y-[2px]" />
                    </span>

                    {/* Click Energy Shockwave Ring */}
                    {heroDownloadPulseKey > 0 && (
                      <span
                        key={heroDownloadPulseKey}
                        aria-hidden="true"
                        className="cta-emerald-pulse-ring pointer-events-none absolute inset-0 z-[5] rounded-[inherit] border border-[#A3E635]/80"
                      />
                    )}

                    <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#A7F3D0]/45 bg-[#022C22]/55 shadow-inner transition-transform duration-200 group-hover:scale-105">
                      <VoxelIcon name="emerald" size={18} />
                    </span>
                    <span className="relative z-10 flex flex-col text-left leading-tight">
                      <span className="text-[14px] font-bold tracking-[-0.01em] text-[#FFFFFF]">
                        Download for {activeRelease.shortLabel}
                      </span>
                      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#A7F3D0]/90">
                        v2.4.0 · {activeRelease.sizeLabel}
                      </span>
                    </span>
                    <span className="relative z-10 ml-1 flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#A7F3D0]/30 bg-[#022C22]/45 font-mono text-xs text-[#A3E635] transition-transform duration-200 group-hover:translate-x-0.5">
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </MagneticWrap>

                <button
                  type="button"
                  onMouseEnter={() => sound.playHover(1)}
                  onClick={() => {
                    sound.playSelect(1);
                    setTrailerOpen(true);
                  }}
                  className="group inline-flex min-h-[48px] items-center gap-3 text-sm font-medium text-[#CBD5E1] transition-colors hover:text-[#F8FAFC]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.04] transition-colors group-hover:border-[#A3E635]/60 group-hover:bg-[#A3E635]/10">
                    <Play className="h-3.5 w-3.5 fill-current text-[#F8FAFC]" aria-hidden="true" />
                  </span>
                  <span>Watch Trailer</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Full-Width Glass Feature Strip + Watch Trailer */}
          <div
            ref={heroStripRef}
            className="relative z-10 border-t border-white/[0.08] bg-[#06070A]/75 backdrop-blur-xl"
          >
            <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-4 px-4 py-4 sm:px-6 lg:grid-cols-12 lg:px-10">
              <div className="hidden items-center gap-2.5 lg:col-span-2 lg:flex">
                <span className="flex h-7 w-4 items-start justify-center rounded-full border border-white/25 pt-1.5">
                  <span className="h-1.5 w-0.5 rounded-full bg-[#A3E635]" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#94A3B8]">
                  Scroll to explore
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-7">
                {HERO_FEATURES.map((feature, idx) => {
                  const Icon = feature.icon;
                  return (
                    <div
                      key={feature.title}
                      onMouseEnter={() => sound.playHover(idx)}
                      className="group flex items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[0.04]"
                    >
                      <Icon
                        className="h-4 w-4 shrink-0 text-[#A3E635] transition-transform duration-200 group-hover:scale-110"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#F8FAFC]">{feature.title}</p>
                        <p className="text-[11px] text-[#94A3B8]">{feature.subtitle}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end lg:col-span-3">
                <button
                  type="button"
                  onMouseEnter={() => sound.playHover(4)}
                  onClick={() => {
                    sound.playSelect(4);
                    setTrailerOpen(true);
                  }}
                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0D1017]/90 px-4 py-2.5 text-left transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[0.04] sm:w-auto"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#161B26] transition-transform duration-200 group-hover:scale-110 group-hover:border-[#A3E635]/60">
                    <Play className="h-3.5 w-3.5 fill-current text-[#F8FAFC]" aria-hidden="true" />
                  </span>
                    <div>
                      <p className="text-xs font-semibold text-[#F8FAFC]">Discover New Worlds</p>
                      <p className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8] group-hover:text-[#A3E635]">
                        <span>Watch Trailer</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ================================================================
            SECTION 2+: BELOW-FOLD CONCURRENT HYDRATION (ZERO HERO HALT)
           ================================================================ */}
        {belowFoldMounted ? (
          <>
            <CloudVeilTransition
              id="cloud-veil-1"
              theme="overworld"
              yRange="Y = 256 → Y = 72"
              title="INTO THE OVERWORLD"
              subtitle=""
              className="-mt-[112vh] z-[12]"
              onEnterVeil={() => sound.playCloudWhoosh(0.65)}
            />

        {/* ================================================================
            SECTION 3: MINECRAFT LAUNCHER & 3D SPATIAL DOCKING
           ================================================================ */}
        <section
          id="biome-overworld"
          ref={overworldStageRef}
          aria-label="Minecraft Launcher Showcase"
          className="relative overflow-hidden py-24 sm:py-32"
        >
          {/* KPRverse-inspired staggered multi-slab wipe at entry */}
          <div
            ref={overworldWipeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-20 grid h-48 grid-cols-4"
          >
            <div data-wipe-slab className="h-full border-r border-white/[0.04] bg-[#06070A]" />
            <div data-wipe-slab className="h-full border-r border-white/[0.04] bg-[#090C12]" />
            <div data-wipe-slab className="h-full border-r border-white/[0.04] bg-[#070B10]" />
            <div data-wipe-slab className="h-full bg-[#06070A]" />
          </div>

          <ParallaxWatermark text="ELYTRA CLIENT" direction="left" className="top-10" />

          <div
            className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10"
            style={{ perspective: '1400px' }}
          >
            <div className="mb-10 max-w-2xl">
              <KineticHeading
                as="h2"
                lines={['NATIVE', 'LAUNCHER']}
                accentLineIndex={1}
                accentColorClass="text-[#A3E635]"
                className="text-3xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-5xl"
              />
            </div>

            <div ref={launcherDockRef} className="will-change-transform">
              <LauncherCommandCenter
                onInteract={() => sound.playSelect()}
                onLaunch={() => sound.playCraft()}
              />
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 4: THE 3x3 CRAFTING MATRIX
           ================================================================ */}
        <section
          id="section-crafting"
          ref={craftingSectionRef}
          aria-label="3x3 Crafting Matrix"
          className="relative overflow-hidden py-24 sm:py-32"
        >
          <OranoSectionSeam accentHex="#38BDF8" />
          <div
            className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10"
            style={{ perspective: '1400px' }}
          >
            <div className="mb-10 max-w-2xl">
              <KineticHeading
                as="h2"
                lines={['NINE SUBSYSTEMS.', 'ONE GRID.']}
                accentLineIndex={1}
                accentColorClass="text-[#38BDF8]"
                className="text-3xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-5xl"
              />
            </div>

            <div data-crafting-stage className="will-change-transform">
              <CraftingMatrix
                onHoverSound={(idx?: number) => sound.playChime((idx ?? 0) - 2)}
                onCraftSound={() => sound.playCraft()}
              />
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 5: CURATED WORLDS (MODPACK VAULT)
           ================================================================ */}
        <section
          id="section-modpacks"
          ref={modpacksSectionRef}
          aria-label="Curated Worlds"
          className="relative overflow-hidden py-24 sm:py-32"
        >
          <OranoSectionSeam accentHex="#A3E635" />
          <ParallaxWatermark text="CURATED WORLDS" direction="right" className="top-14" />

          <div
            className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10"
            style={{ perspective: '1400px' }}
          >
            <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <KineticHeading
                  as="h2"
                  lines={['CURATED WORLDS,', 'TUNED FOR 60HZ+']}
                  accentLineIndex={1}
                  accentColorClass="text-[#A3E635]"
                  className="text-3xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-5xl"
                />
              </div>
              <StreamingText
                as="p"
                triggerOnScroll
                gapMs={44}
                text="One-click Modrinth and CurseForge profiles verified with shared hash caches."
                className="max-w-[40ch] text-base leading-relaxed text-[#CBD5E1]"
              />
            </div>

            <div className="grid grid-cols-1 gap-6 pb-8 md:grid-cols-2">
              {MODPACK_VAULT.map((pack) => (
                <div key={pack.id} data-modpack-slot className="will-change-transform">
                  <ModpackCard
                    pack={pack}
                    isLaunching={launchingPackId === pack.id}
                    onHoverSound={() => sound.playHover(4)}
                    onLaunchPack={handleLaunchPack}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 6: NETHER CAVERN BENCHMARKS (ABOVE ENDERMAN)
           ================================================================ */}
        <section
          id="biome-redstone"
          ref={benchmarkSectionRef}
          onPointerDown={handleStageInspectDown}
          aria-label="Nether Performance Benchmarks"
          className="relative overflow-hidden py-24 sm:py-32"
        >
          <OranoSectionSeam accentHex="#FB923C" />
          <div data-nether-stage-loom className="pointer-events-none absolute inset-0 z-0 will-change-transform">
            <NetherGhastStage inspecting={inspectingStage} />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                'radial-gradient(ellipse 85% 70% at 50% 40%, rgba(18, 6, 8, 0.35) 0%, rgba(6, 7, 10, 0.85) 100%)',
            }}
          />

          <div
            className={`relative z-10 mx-auto max-w-7xl px-4 transition-[opacity,transform] duration-300 sm:px-6 lg:px-10 ${
              inspectingStage && activeBiome === 'redstone' ? 'scale-[0.985] opacity-25' : 'scale-100 opacity-100'
            }`}
          >
            <div className="mb-10 max-w-2xl">
              <KineticHeading
                as="h2"
                lines={['MEASURED', 'FRAME PACING']}
                accentLineIndex={1}
                accentColorClass="text-[#FB923C]"
                className="text-3xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-5xl"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {BENCHMARK_METRICS.map((metric, idx) => {
                const isLowerBetter =
                  metric.unit === 'sec' || metric.unit === 'ms/tick' || metric.unit === 'MB RAM';
                const maxVal = Math.max(metric.elytraValue, metric.vanillaValue);
                const elytraPct = Math.max(8, Math.round((metric.elytraValue / maxVal) * 100));
                const vanillaPct = Math.max(8, Math.round((metric.vanillaValue / maxVal) * 100));
                const isBurningCard = idx === 0;

                return (
                  <article
                    key={metric.id}
                    data-bench-card
                    onMouseEnter={() => sound.playHover(-6 + idx)}
                    className={`voxel-bevel relative overflow-hidden rounded-[6px] border bg-[#0E0809]/90 p-6 backdrop-blur-md transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#FB923C]/45 hover:shadow-[0_12px_32px_-8px_rgba(249,115,22,0.22)] ${
                      isBurningCard ? 'burning-card-rim border-[#F97316]/60' : 'border-white/12'
                    }`}
                  >
                    {/* Low-opacity flowing Nether lava inside each card */}
                    <div aria-hidden="true" className="nether-lava-flow pointer-events-none absolute inset-0 z-0" />

                    <div className="relative z-10">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-[#F8FAFC]">{metric.label}</h3>
                        <span className="rounded-[2px] border border-[#FB923C]/45 bg-[#7C2D12]/35 px-2.5 py-1 font-mono text-xs font-semibold text-[#FDBA74]">
                          {metric.deltaLabel}
                        </span>
                      </div>

                      <div className="mt-5 space-y-3.5">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between font-mono text-xs">
                            <span className="font-semibold text-[#F8FAFC]">Elytra</span>
                            <span className="font-bold text-[#FDBA74]">
                              {metric.elytraValue} {metric.unit}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-[2px] border border-white/10 bg-[#06070A]">
                            <div
                              data-bench-bar
                              style={{ width: `${elytraPct}%` }}
                              className="h-full origin-left bg-gradient-to-r from-[#F97316] via-[#FB923C] to-[#FACC15]"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between font-mono text-xs">
                            <span className="text-[#94A3B8]">
                              Stock {isLowerBetter ? '(Baseline)' : ''}
                            </span>
                            <span className="text-[#CBD5E1]">
                              {metric.vanillaValue} {metric.unit}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-[2px] border border-white/10 bg-[#06070A]">
                            <div
                              data-bench-bar
                              style={{ width: `${vanillaPct}%` }}
                              className="h-full origin-left bg-[#3F292B]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 6B: ENDERMAN SCROLL-CHOREOGRAPHED GLASS UI BOARD
           ================================================================ */}
        <EndermanGlassShowcase
          onInteract={() => {
            sound.playPortalHum(0.65);
            sound.playSelect(2);
          }}
        />

        {/* ================================================================
            SECTION 7: FULL-BLEED END DIMENSION CITADEL & INSTALLER
           ================================================================ */}
        <section
          id="biome-end"
          ref={endSectionRef}
          onPointerDown={handleStageInspectDown}
          aria-label="End Dimension Ecosystem"
          className="relative overflow-hidden"
        >
          <OranoSectionSeam accentHex="#C084FC" />
          <div ref={endApertureRef} className="relative py-28 sm:py-36 will-change-transform">
            <div data-end-stage-drift className="pointer-events-none absolute inset-0 z-0 will-change-transform">
              <EndDimensionStage inspecting={inspectingStage} />
            </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                'linear-gradient(90deg, rgba(6,7,10,0.95) 0%, rgba(6,7,10,0.78) 44%, rgba(8,6,13,0.12) 72%, rgba(8,6,13,0.06) 100%)',
            }}
          />

          <div
            className={`relative z-10 mx-auto max-w-7xl px-4 transition-[opacity,transform] duration-300 sm:px-6 lg:px-10 ${
              inspectingStage && activeBiome === 'end' ? 'scale-[0.985] opacity-25' : 'scale-100 opacity-100'
            }`}
          >
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12" style={{ perspective: '1200px' }}>
              {/* Left Column: Headline + Compact Stats + Signed Download Panel (Leaves Right 50% open for Ender Dragon!) */}
              <div ref={endLeftColRef} className="lg:col-span-6 will-change-transform">
                <KineticHeading
                  as="h2"
                  lines={['ZERO BLOAT.', 'EVERY REALM READY.']}
                  accentLineIndex={1}
                  accentColorClass="text-[#C084FC]"
                  className="text-3xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-5xl"
                />
                <StreamingText
                  as="p"
                  triggerOnScroll
                  gapMs={44}
                  text="Native Rust & WebGPU shell with signed installers and deterministic modpack lockfiles."
                  className="mt-4 max-w-[44ch] text-base leading-relaxed text-[#CBD5E1]"
                />

                <div className="mt-6 grid grid-cols-3 gap-3">
                  <div className="voxel-bevel rounded-[4px] border border-white/12 bg-[#0B0D13]/88 p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      Footprint
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-[#F8FAFC]">48 MB</p>
                  </div>
                  <div className="voxel-bevel rounded-[4px] border border-white/12 bg-[#0B0D13]/88 p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      Cold Boot
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-[#A3E635]">1.4s</p>
                  </div>
                  <div className="voxel-bevel rounded-[4px] border border-white/12 bg-[#0B0D13]/88 p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      Privacy
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-[#C084FC]">Local</p>
                  </div>
                </div>

                <div className="voxel-bevel mt-6 rounded-[6px] border border-white/15 bg-[#0B0D13]/92 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#CBD5E1]">
                      <HackyText text="Signed Installer" triggerOnScroll />
                    </span>
                    <div className="flex gap-1.5">
                      {OS_ORDER.map((os, idx) => (
                        <button
                          key={os}
                          type="button"
                          onMouseEnter={() => sound.playHover(idx)}
                          onClick={() => {
                            sound.playSelect(idx);
                            setSelectedOs(os);
                          }}
                          className={`rounded-[2px] border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                            selectedOs === os
                              ? 'border-[#A3E635]/60 bg-[#A3E635]/15 text-[#BEF264]'
                              : 'border-white/10 bg-[#090B10] text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {OS_RELEASES[os].shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="mt-3.5 font-mono text-sm font-semibold text-[#F8FAFC]">
                    {activeRelease.fileName}
                  </p>

                  <div className="mt-3 rounded-[4px] border border-white/10 bg-[#06070A] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        SHA-256
                      </span>
                      <button
                        type="button"
                        onMouseEnter={() => sound.playHover(3)}
                        onClick={handleCopySha}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[2px] border border-white/12 bg-[#121621] px-2.5 font-mono text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-white/25 hover:text-[#F8FAFC]"
                      >
                        {copiedHash ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#A3E635]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <code className="mt-1.5 block break-all font-mono text-[11px] text-[#CBD5E1]">
                      {activeRelease.sha256}
                    </code>
                  </div>

                  <div className="mt-4">
                    <VoxelButton
                      variant="emerald"
                      size="lg"
                      onClick={handleTriggerDownload}
                      leftIcon={<VoxelIcon name="emerald" size={18} />}
                      className="w-full"
                    >
                      <span>Download {activeRelease.shortLabel} Build</span>
                    </VoxelButton>
                  </div>
                </div>
              </div>

              {/* Right Column intentionally open so the 3D Ender Dragon & End Crystal Spires remain unobstructed */}
              <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
            </div>
          </div>
          </div>
        </section>

        {/* ================================================================
            SIGNATURE END FOOTER
           ================================================================ */}
        <footer
          id="footer-end"
          ref={footerRef}
          className="relative z-10 flex min-h-[520px] flex-col justify-end overflow-hidden border-t border-white/[0.08] bg-[#06070A] pt-24 pb-32"
        >
          {/* AeroShards WebGPU interactive background behind ELYTRA watermark */}
          <div className="absolute inset-0 z-0">
            {mountAeroShards && !aeroShardsError ? (
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center">
                    <MatrixDotLoader
                      variant="orbit"
                      rounded
                      size={4}
                      gap={4}
                      activeColor="#A855F7"
                      baseColor="rgba(168, 85, 247, 0.25)"
                      label="Loading interactive shards"
                    />
                  </div>
                }
              >
                <AeroShards
                  shardColor="#896ABD"
                  accentColor="#A855F7"
                  placement="full"
                  material="glass"
                  markers="plus"
                  count={1300}
                  depthOfField={0.75}
                  vignette={0.3}
                  mouseInteraction
                  pulseOnClick
                  holdToGather
                  onError={() => setAeroShardsError(true)}
                />
              </Suspense>
            ) : (
              <div
                aria-hidden="true"
                className="h-full w-full"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 60% at 50% 45%, rgba(168, 85, 247, 0.22) 0%, rgba(137, 106, 189, 0.1) 42%, rgba(6, 7, 10, 0) 78%)',
                }}
              />
            )}
          </div>

          {/* Subtle top/bottom fade so footer flows seamlessly from the End stage */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                'linear-gradient(180deg, rgba(6,7,10,0.88) 0%, rgba(6,7,10,0.12) 28%, rgba(6,7,10,0.22) 72%, rgba(6,7,10,0.92) 100%)',
            }}
          />

          <div className="pointer-events-none relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
              <div ref={footerTopShutterRef}>
                <p
                  aria-label="Elytra"
                  className="font-display select-none text-5xl font-extrabold tracking-[-0.04em] text-[#F8FAFC]/95 sm:text-7xl lg:text-8xl"
                  style={{
                    textShadow: '0 8px 36px rgba(6, 7, 10, 0.85)',
                  }}
                >
                  ELYTRA
                </p>
              </div>
              <div ref={footerBottomShutterRef}>
                <p className="font-mono text-xs text-[#94A3B8]">
                  Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
                </p>
              </div>
            </div>
          </div>
        </footer>
          </>
        ) : (
          <div aria-hidden="true" className="min-h-[600vh] w-full bg-[#06070A]" />
        )}
      </main>

      {/* Pinned 9-Slot Minecraft Hotbar Dock (revealed below hero) */}
      <HotbarDock
        slots={HOTBAR_SLOTS}
        activeSlot={activeSlot}
        audioEnabled={sound.enabled}
        visible={isPastHero}
        onSelectSlot={handleSelectHotbarSlot}
      />
    </div>
  );
}
