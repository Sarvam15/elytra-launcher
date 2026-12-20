import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Check, Cpu, HardDrive, KeyRound, Sparkles } from 'lucide-react';
import { KineticHeading } from '@/components/motion/KineticHeading';
import { StreamingText } from '@/components/motion/StreamingText';

gsap.registerPlugin(ScrollTrigger);

export interface EndermanGlassShowcaseProps {
  /** Optional audio/UI tick callback triggered on module tab or toggle interaction. */
  onInteract?: () => void;
  className?: string;
}

type RuntimeModuleId = 'zgc' | 'oauth' | 'iris' | 'snapshots';

interface RuntimeModuleSpec {
  id: RuntimeModuleId;
  code: string;
  title: string;
  shortTitle: string;
  category: string;
  badge: string;
  summary: string;
  commandLine: string;
  telemetryValue: string;
  telemetryLabel: string;
  guarantees: readonly [string, string, string];
  accentColor: string;
}

interface EnderParticleSpec {
  id: string;
  left: string;
  top: string;
  size: number;
  color: string;
  delay: string;
  duration: string;
  behindBoard: boolean;
}

const RUNTIME_MODULES: readonly RuntimeModuleSpec[] = [
  {
    id: 'zgc',
    code: '01',
    title: 'ZGC Heap Auto-Tune',
    shortTitle: 'ZGC Heap',
    category: 'JVM MEMORY',
    badge: '-XX:+UseZGC',
    summary:
      'Generational ZGC dynamically sizes heap bounds to eliminate chunk-gen stutter and stop-the-world GC spikes.',
    commandLine: '-XX:+UseZGC -XX:+ZGenerational -XX:SoftMaxHeapSize=6G',
    telemetryValue: '0.0 ms',
    telemetryLabel: 'Chunk-Gen Pause',
    guarantees: ['Zero chunk-gen stutter', 'Sub-millisecond GC', 'Auto-scaled headroom'],
    accentColor: '#A3E635',
  },
  {
    id: 'oauth',
    code: '02',
    title: 'Keychain OAuth Vault',
    shortTitle: 'OAuth Vault',
    category: 'IDENTITY',
    badge: '42ms Refresh',
    summary:
      'Silent 42ms Microsoft token refresh backed by your OS hardware keychain—zero plaintext tokens on disk.',
    commandLine: 'vault.keychain.refresh("msa_oauth2") -> 42ms [hardware-sealed]',
    telemetryValue: '42 ms',
    telemetryLabel: 'Silent MS Refresh',
    guarantees: ['OS Keychain sealed', 'Zero plaintext JSON', 'Multi-account switch'],
    accentColor: '#C084FC',
  },
  {
    id: 'iris',
    code: '03',
    title: 'Iris Shader Hot-Swap',
    shortTitle: 'Shader Swap',
    category: 'RENDERING',
    badge: '0 Restarts',
    summary:
      'Switch full PBR shader packs and shadow-map resolutions live in-world without restarting the JVM.',
    commandLine: 'iris.pipeline.hotswap("Complementary_PBR.zip") -> 0 JVM restarts',
    telemetryValue: '0',
    telemetryLabel: 'JVM Restarts',
    guarantees: ['Live PBR reload', 'Uniform state preserved', 'Instant shadow toggle'],
    accentColor: '#E879F9',
  },
  {
    id: 'snapshots',
    code: '04',
    title: 'CoW World Snapshots',
    shortTitle: 'CoW Backups',
    category: 'STORAGE',
    badge: 'APFS / Btrfs',
    summary:
      'Instant copy-on-write world snapshots created automatically before every mod update with zero duplicate bytes.',
    commandLine: 'snapshot.cow_clone("saves/ElytraSMP") -> 0B delta [APFS/Btrfs]',
    telemetryValue: '0 B',
    telemetryLabel: 'Initial Copy Cost',
    guarantees: ['Pre-mod-update hook', 'APFS & Btrfs native', '1-click world rollback'],
    accentColor: '#38BDF8',
  },
] as const;

const ENDER_PARTICLES: readonly EnderParticleSpec[] = [
  { id: 'p-1', left: '16%', top: '14%', size: 6, color: '#E879F9', delay: '0s', duration: '3.6s', behindBoard: false },
  { id: 'p-2', left: '82%', top: '12%', size: 5, color: '#C084FC', delay: '0.6s', duration: '4.1s', behindBoard: false },
  { id: 'p-3', left: '28%', top: '26%', size: 4, color: '#A855F7', delay: '1.1s', duration: '3.4s', behindBoard: false },
  { id: 'p-4', left: '72%', top: '24%', size: 6, color: '#E879F9', delay: '0.3s', duration: '3.9s', behindBoard: false },
  { id: 'p-5', left: '43%', top: '44%', size: 7, color: '#E879F9', delay: '0.8s', duration: '4.4s', behindBoard: true },
  { id: 'p-6', left: '56%', top: '52%', size: 6, color: '#C084FC', delay: '1.4s', duration: '3.8s', behindBoard: true },
  { id: 'p-7', left: '38%', top: '63%', size: 5, color: '#A855F7', delay: '0.2s', duration: '4.2s', behindBoard: true },
  { id: 'p-8', left: '62%', top: '68%', size: 7, color: '#E879F9', delay: '1.7s', duration: '3.5s', behindBoard: true },
  { id: 'p-9', left: '49%', top: '76%', size: 5, color: '#A3E635', delay: '0.9s', duration: '4.6s', behindBoard: true },
  { id: 'p-10', left: '12%', top: '58%', size: 5, color: '#C084FC', delay: '1.2s', duration: '4.0s', behindBoard: false },
  { id: 'p-11', left: '87%', top: '55%', size: 6, color: '#E879F9', delay: '0.5s', duration: '3.7s', behindBoard: false },
  { id: 'p-12', left: '31%', top: '86%', size: 5, color: '#C084FC', delay: '1.5s', duration: '4.3s', behindBoard: false },
  { id: 'p-13', left: '68%', top: '88%', size: 4, color: '#E879F9', delay: '0.4s', duration: '3.9s', behindBoard: false },
] as const;

const APPEAR_WARP_CUBES = [
  { x: -118, y: -38, size: 7, color: '#E879F9' },
  { x: 114, y: -42, size: 6, color: '#C084FC' },
  { x: -94, y: 24, size: 5, color: '#A855F7' },
  { x: 96, y: 18, size: 6, color: '#E879F9' },
  { x: -62, y: -76, size: 5, color: '#C084FC' },
  { x: 64, y: -72, size: 7, color: '#A855F7' },
  { x: -48, y: 68, size: 6, color: '#E879F9' },
  { x: 52, y: 62, size: 5, color: '#C084FC' },
] as const;

function renderModuleIcon(id: RuntimeModuleId, accentColor: string) {
  const props = {
    size: 16,
    strokeWidth: 2,
    style: { color: accentColor },
    'aria-hidden': true as const,
  };
  switch (id) {
    case 'zgc':
      return <Cpu {...props} />;
    case 'oauth':
      return <KeyRound {...props} />;
    case 'iris':
      return <Sparkles {...props} />;
    case 'snapshots':
      return <HardDrive {...props} />;
  }
}

/**
 * Scroll-animated Enderman showcase: an articulated obsidian voxel Enderman rises
 * from ambient mist with arms lifted overhead, then sweeps his arms downward to
 * cradle a genuinely transparent Liquid-Glass UI Board exposing 4 interactive
 * runtime architecture modules.
 */
export function EndermanGlassShowcase({
  onInteract,
  className = '',
}: EndermanGlassShowcaseProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const endermanRigRef = useRef<HTMLDivElement | null>(null);
  const headFloatRef = useRef<HTMLDivElement | null>(null);
  const eyeCoreRef = useRef<SVGGElement | null>(null);
  const leftArmRef = useRef<HTMLDivElement | null>(null);
  const rightArmRef = useRef<HTMLDivElement | null>(null);
  const leftForearmRef = useRef<SVGGElement | null>(null);
  const rightForearmRef = useRef<SVGGElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const enderOrbRef = useRef<HTMLDivElement | null>(null);
  const appearRiftRef = useRef<HTMLDivElement | null>(null);
  const appearEchoRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const baseId = useId();
  const [activeModuleId, setActiveModuleId] = useState<RuntimeModuleId>('zgc');
  const [enabledModules, setEnabledModules] = useState<Record<RuntimeModuleId, boolean>>({
    zgc: true,
    oauth: true,
    iris: true,
    snapshots: true,
  });
  const [prefersReducedTransparency, setPrefersReducedTransparency] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const media = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const sync = () => setPrefersReducedTransparency(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useGSAP(
    () => {
      const section = sectionRef.current;
      const rig = endermanRigRef.current;
      const headFloat = headFloatRef.current;
      const eyeCore = eyeCoreRef.current;
      const leftArm = leftArmRef.current;
      const rightArm = rightArmRef.current;
      const leftForearm = leftForearmRef.current;
      const rightForearm = rightForearmRef.current;
      const aura = auraRef.current;
      const enderOrb = enderOrbRef.current;
      const appearRift = appearRiftRef.current;
      const appearEcho = appearEchoRef.current;
      const board = boardRef.current;

      if (
        !section ||
        !rig ||
        !headFloat ||
        !eyeCore ||
        !leftArm ||
        !rightArm ||
        !leftForearm ||
        !rightForearm ||
        !aura ||
        !board
      ) {
        return;
      }

      const mm = gsap.matchMedia();

      mm.add(
        {
          reduced: '(prefers-reduced-motion: reduce)',
          motion: '(prefers-reduced-motion: no-preference)',
        },
        (context) => {
          const isReduced = context.conditions?.reduced ?? false;

          if (isReduced) {
            gsap.set(rig, { yPercent: 0, autoAlpha: 1 });
            gsap.set(headFloat, { y: 0 });
            gsap.set(aura, { scale: 1, autoAlpha: 1 });
            if (enderOrb) gsap.set(enderOrb, { autoAlpha: 0 });
            if (appearRift) gsap.set(appearRift, { autoAlpha: 0 });
            if (appearEcho) gsap.set(appearEcho, { autoAlpha: 0 });
            gsap.set(section.querySelectorAll('[data-ender-warp-in]'), { autoAlpha: 0 });
            gsap.set(eyeCore, { opacity: 1 });
            gsap.set([leftArm, rightArm], { rotation: 0, y: 0 });
            gsap.set(leftForearm, { rotation: 0, svgOrigin: '139 108' });
            gsap.set(rightForearm, { rotation: 0, svgOrigin: '77 108' });
            gsap.set(board, { yPercent: 0, scale: 1, autoAlpha: 1 });
            return;
          }

          gsap.set(rig, { yPercent: 42, autoAlpha: 0 });
          gsap.set(aura, { scale: 0.78, autoAlpha: 0.12 });
          if (enderOrb) gsap.set(enderOrb, { scale: 0.14, autoAlpha: 0, rotation: -18 });
          if (appearRift) gsap.set(appearRift, { scaleY: 0.15, autoAlpha: 0 });
          if (appearEcho) gsap.set(appearEcho, { scaleX: 1.24, x: 14, autoAlpha: 0 });
          gsap.set(leftArm, { rotation: 36, y: -4 });
          gsap.set(rightArm, { rotation: -36, y: -4 });
          gsap.set(leftForearm, { rotation: 20, svgOrigin: '139 108' });
          gsap.set(rightForearm, { rotation: -20, svgOrigin: '77 108' });
          gsap.set(board, { yPercent: -22, scale: 0.94, autoAlpha: 0 });

          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: section,
              start: 'top 84%',
              end: 'center 42%',
              scrub: 1.15,
              invalidateOnRefresh: true,
            },
          });

          // Additive Enderman Teleport-In Appearance: spatial rift + amethyst particle convergence + wireframe ghost echo
          if (appearRift) {
            timeline
              .fromTo(
                appearRift,
                { scaleY: 0.1, scaleX: 1.8, autoAlpha: 0 },
                { scaleY: 1.05, scaleX: 1, autoAlpha: 0.95, duration: 0.18, ease: 'power2.out' },
                0,
              )
              .to(
                appearRift,
                { scaleY: 1.25, scaleX: 0.25, autoAlpha: 0, duration: 0.22, ease: 'power2.in' },
                0.18,
              );
          }

          if (appearEcho) {
            timeline
              .fromTo(
                appearEcho,
                { scaleX: 1.26, x: 16, autoAlpha: 0.15 },
                { scaleX: 1.06, x: -6, autoAlpha: 0.72, duration: 0.2, ease: 'power2.out' },
                0.04,
              )
              .to(
                appearEcho,
                { scaleX: 1, x: 0, autoAlpha: 0, duration: 0.22, ease: 'power2.in' },
                0.24,
              );
          }

          const warpInCubes = section.querySelectorAll<HTMLElement>('[data-ender-warp-in]');
          if (warpInCubes.length) {
            timeline
              .fromTo(
                warpInCubes,
                {
                  x: (_i: number, el: HTMLElement) => Number(el.getAttribute('data-wx') || 0),
                  y: (_i: number, el: HTMLElement) => Number(el.getAttribute('data-wy') || 0),
                  scale: 1.35,
                  autoAlpha: 0.95,
                },
                {
                  x: 0,
                  y: 0,
                  scale: 0.2,
                  autoAlpha: 0,
                  stagger: 0.02,
                  duration: 0.34,
                  ease: 'power3.in',
                },
                0,
              );
          }

          // Incoming scaling glowing Ender orb behind Enderman body that dissolves cleanly after arrival
          if (enderOrb) {
            timeline
              .to(
                enderOrb,
                {
                  scale: 1.16,
                  autoAlpha: 1,
                  rotation: 24,
                  duration: 0.36,
                  ease: 'power3.out',
                },
                0,
              )
              .to(
                enderOrb,
                {
                  scale: 1.54,
                  autoAlpha: 0,
                  rotation: 64,
                  duration: 0.3,
                  ease: 'power2.in',
                },
                0.38,
              );
          }

          // Phase 1: Enderman rises smoothly from deep Ender mist
          timeline.to(
            rig,
            {
              yPercent: 0,
              autoAlpha: 1,
              duration: 0.44,
              ease: 'power2.inOut',
            },
            0,
          );

          timeline.to(
            aura,
            {
              scale: 1,
              autoAlpha: 1,
              duration: 0.48,
              ease: 'sine.inOut',
            },
            0,
          );

          // Phase 2: Slender arms lift up from the shoulders
          timeline.to(
            leftArm,
            {
              rotation: 50,
              y: -6,
              duration: 0.34,
              ease: 'sine.inOut',
            },
            0.06,
          );

          timeline.to(
            rightArm,
            {
              rotation: -50,
              y: -6,
              duration: 0.34,
              ease: 'sine.inOut',
            },
            0.06,
          );

          timeline.to(
            leftForearm,
            {
              rotation: 28,
              svgOrigin: '139 108',
              duration: 0.34,
              ease: 'sine.inOut',
            },
            0.08,
          );

          timeline.to(
            rightForearm,
            {
              rotation: -28,
              svgOrigin: '77 108',
              duration: 0.34,
              ease: 'sine.inOut',
            },
            0.08,
          );

          // Phase 3: Long arms pivot smoothly downward onto the top corners of the glass board
          timeline.to(
            leftArm,
            {
              rotation: 0,
              y: 0,
              duration: 0.56,
              ease: 'power2.inOut',
            },
            0.42,
          );

          timeline.to(
            rightArm,
            {
              rotation: 0,
              y: 0,
              duration: 0.56,
              ease: 'power2.inOut',
            },
            0.42,
          );

          timeline.to(
            leftForearm,
            {
              rotation: 0,
              svgOrigin: '139 108',
              duration: 0.56,
              ease: 'sine.inOut',
            },
            0.44,
          );

          timeline.to(
            rightForearm,
            {
              rotation: 0,
              svgOrigin: '77 108',
              duration: 0.56,
              ease: 'sine.inOut',
            },
            0.44,
          );

          // Phase 4: Transparent Liquid-Glass UI Board glides into the gripping hands
          timeline.to(
            board,
            {
              yPercent: 0,
              scale: 1,
              autoAlpha: 1,
              duration: 0.54,
              ease: 'power2.inOut',
            },
            0.44,
          );

          // Subtle idle float on head + periodic eye-intensity pulse (eyes-only glow)
          gsap.to(headFloat, {
            y: -3,
            duration: 3.1,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          });

          gsap.fromTo(
            eyeCore,
            { opacity: 0.86 },
            {
              opacity: 1,
              duration: 2.4,
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            },
          );
        },
      );

      return () => {
        mm.revert();
      };
    },
    { scope: sectionRef },
  );

  const handleSelectModule = useCallback(
    (id: RuntimeModuleId) => {
      setActiveModuleId(id);
      onInteract?.();
    },
    [onInteract],
  );

  const handleToggleModuleState = useCallback(
    (id: RuntimeModuleId) => {
      setEnabledModules((prev) => ({
        ...prev,
        [id]: !prev[id],
      }));
      onInteract?.();
    },
    [onInteract],
  );

  const handleTabKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
      const count = RUNTIME_MODULES.length;
      let nextIndex: number | null = null;

      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % count;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + count) % count;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = count - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        const nextModule = RUNTIME_MODULES[nextIndex];
        setActiveModuleId(nextModule.id);
        tabRefs.current[nextIndex]?.focus();
        onInteract?.();
      }
    },
    [onInteract],
  );

  const activeModule =
    RUNTIME_MODULES.find((mod) => mod.id === activeModuleId) ?? RUNTIME_MODULES[0];
  const isActiveEnabled = enabledModules[activeModule.id];
  const activeCount = RUNTIME_MODULES.filter((mod) => enabledModules[mod.id]).length;

  return (
    <section
      id="section-enderman"
      ref={sectionRef}
      aria-label="Enderman Runtime Architecture Showcase"
      className={`relative min-h-[140vh] overflow-x-clip border-t border-white/[0.08] bg-[#06070A] ${className}`}
    >
      <div className="sticky top-20 mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col items-center justify-center px-4 py-6 sm:px-6 lg:px-10">
        {/* Section Heading */}
        <div className="relative z-30 mb-4 text-center sm:mb-6">
          <KineticHeading
            as="h2"
            lines={['ENGINEERED TO', 'HOLD THE FRAME']}
            accentLineIndex={1}
            accentColorClass="text-[#C084FC]"
            className="text-2xl font-extrabold uppercase tracking-[-0.025em] text-[#F8FAFC] sm:text-4xl"
          />
        </div>

        {/* ================================================================
            ARTICULATED ENDERMAN RIG + TRANSPARENT LIQUID-GLASS UI BOARD
           ================================================================ */}
        <div className="relative mx-auto w-full max-w-[700px] pb-12 pt-2 sm:pb-16">
          {/* Subtle Ground Anchor Mist Only (no circular glow around head/body) */}
          <div
            ref={auraRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 bottom-0 z-0 h-28"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(168, 85, 247, 0.14) 0%, rgba(9, 10, 15, 0.65) 54%, transparent 78%)',
            }}
          />

          {/* Scaling Glowing Void Orb behind Enderman body (z-[5] < rig z-10) — dissolves after arrival */}
          <div
            ref={enderOrbRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[134px] z-[5] h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 opacity-0 will-change-transform sm:h-[420px] sm:w-[420px]"
          >
            {/* Wide atmospheric violet bloom */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(217, 70, 239, 0.42) 0%, rgba(168, 85, 247, 0.24) 36%, rgba(126, 34, 206, 0.08) 62%, transparent 74%)',
              }}
            />
            {/* High-energy plasma sphere core */}
            <div
              className="absolute inset-[18%] rounded-full"
              style={{
                background:
                  'radial-gradient(circle at 46% 42%, rgba(250, 232, 255, 0.88) 0%, rgba(232, 121, 249, 0.62) 26%, rgba(168, 85, 247, 0.34) 56%, transparent 76%)',
                boxShadow:
                  '0 0 48px rgba(232, 121, 249, 0.48), inset 0 0 28px rgba(245, 208, 254, 0.5)',
              }}
            />
            {/* Precision orbital contour ring */}
            <div
              className="absolute inset-[11%] rounded-full border border-[#E879F9]/45"
              style={{
                boxShadow:
                  '0 0 20px rgba(192, 132, 252, 0.32), inset 0 0 18px rgba(168, 85, 247, 0.22)',
              }}
            />
            {/* Outer delicate resonance rim */}
            <div className="absolute inset-[3%] rounded-full border border-[#A855F7]/25" />
          </div>

          {/* Floating Amethyst Ender Particles (z-10, includes particles behind glass board) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-visible">
            {ENDER_PARTICLES.map((particle) => (
              <span
                key={particle.id}
                className="absolute animate-pulse motion-reduce:animate-none"
                style={{
                  left: particle.left,
                  top: particle.top,
                  width: `${particle.size}px`,
                  height: `${particle.size}px`,
                  backgroundColor: particle.color,
                  boxShadow: `0 0 ${particle.size * 2.4}px ${particle.color}`,
                  animationDelay: particle.delay,
                  animationDuration: particle.duration,
                  opacity: particle.behindBoard ? 0.85 : 0.7,
                }}
              />
            ))}
          </div>

          {/* Enderman Body Rig (z-10 behind the transparent glass board so torso & legs refract) */}
          <div
            ref={endermanRigRef}
            className="relative z-10 mx-auto w-full"
          >
            {/* Additive Enderman Teleport-In Appearance Layers (spatial rift + wireframe ghost + converging Ender motes) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center"
            >
              <div
                ref={appearRiftRef}
                className="h-72 w-[3px] origin-center opacity-0 will-change-transform"
                style={{
                  background:
                    'linear-gradient(180deg, transparent 0%, #E879F9 26%, #60A5FA 52%, #A855F7 78%, transparent 100%)',
                  boxShadow: '0 0 26px rgba(232, 121, 249, 0.85), 0 0 48px rgba(96, 165, 250, 0.5)',
                }}
              />
              <div
                ref={appearEchoRef}
                className="absolute top-2 h-24 w-24 border border-[#E879F9]/60 bg-[#A855F7]/10 opacity-0 will-change-transform"
                style={{
                  boxShadow: 'inset 0 0 18px rgba(232, 121, 249, 0.35), 0 0 24px rgba(168, 85, 247, 0.3)',
                }}
              />
              <div className="absolute top-12 left-1/2 -translate-x-1/2">
                {APPEAR_WARP_CUBES.map((cube, idx) => (
                  <span
                    key={`warp-cube-${idx}`}
                    data-ender-warp-in
                    data-wx={cube.x}
                    data-wy={cube.y}
                    style={{
                      width: cube.size,
                      height: cube.size,
                      backgroundColor: cube.color,
                      boxShadow: `0 0 12px ${cube.color}`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[1px] opacity-0 will-change-transform"
                  />
                ))}
              </div>
            </div>

            {/* Head + Torso + Legs Layer (Behind Glass Board: z-10) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center"
            >
              {/* Tilted 3D Isometric 96x96 Cube Obsidian Head (eyes-only glow + crisp depth borders) */}
              <div ref={headFloatRef} className="relative z-20 h-[96px] w-[96px] -rotate-[3deg]">
                <svg
                  viewBox="0 0 96 96"
                  className="relative h-full w-full drop-shadow-[0_14px_28px_rgba(0,0,0,0.95)]"
                >
                  <defs>
                    <linearGradient id={`${baseId}-head-top`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#12141D" />
                      <stop offset="55%" stopColor="#0A0B10" />
                      <stop offset="100%" stopColor="#050609" />
                    </linearGradient>
                    <linearGradient id={`${baseId}-head-side`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#030305" />
                      <stop offset="60%" stopColor="#06070B" />
                      <stop offset="100%" stopColor="#090B11" />
                    </linearGradient>
                    <linearGradient id={`${baseId}-head-front`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0D0F16" />
                      <stop offset="48%" stopColor="#06070B" />
                      <stop offset="100%" stopColor="#020305" />
                    </linearGradient>
                    <radialGradient id={`${baseId}-head-sheen`} cx="32%" cy="22%" r="72%">
                      <stop offset="0%" stopColor="#1B1F2E" stopOpacity="0.32" />
                      <stop offset="55%" stopColor="#0D0F17" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#020305" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* 3D Isometric Top Face (smooth obsidian plane) */}
                  <g transform="translate(20, 4) skewX(-45)">
                    <rect x="0" y="0" width="72" height="16" fill={`url(#${baseId}-head-top)`} />
                    <rect x="0" y="0" width="72" height="1.2" fill="#4C3B75" opacity="0.72" />
                    <rect x="0" y="14.5" width="72" height="1.5" fill="#3B2E5C" opacity="0.78" />
                  </g>

                  {/* 3D Isometric Right Side Face (smooth deep-shadow obsidian plane) */}
                  <g transform="translate(76, 20) skewY(-45)">
                    <rect x="0" y="0" width="16" height="72" fill={`url(#${baseId}-head-side)`} />
                    <rect x="0" y="0" width="1.5" height="72" fill="#020204" opacity="0.9" />
                    <rect x="14.5" y="0" width="1.5" height="72" fill="#433468" opacity="0.65" />
                  </g>

                  {/* 3D Isometric Front Face (smooth black obsidian + 3-pixel horizontal glowing eyes) */}
                  <g transform="translate(4, 20)">
                    <rect x="0" y="0" width="72" height="72" fill={`url(#${baseId}-head-front)`} />
                    <rect x="0" y="0" width="72" height="72" fill={`url(#${baseId}-head-sheen)`} />

                    {/* Crisp Edge Borders for Depth Separation */}
                    <rect x="0" y="0" width="72" height="1.5" fill="#523E7D" opacity="0.72" />
                    <rect x="0" y="0" width="1.5" height="72" fill="#3D305E" opacity="0.68" />
                    <rect x="70.5" y="0" width="1.5" height="72" fill="#4E3B78" opacity="0.78" />
                    <rect x="0" y="70.5" width="72" height="1.5" fill="#2A2142" opacity="0.85" />

                    {/* Glowing Enderman Eyes with Rich Dark Pink Inner Pupils & Magenta Bloom */}
                    <g
                      ref={eyeCoreRef}
                      shapeRendering="crispEdges"
                      style={{
                        filter:
                          'drop-shadow(0 0 6px rgba(244, 114, 182, 0.98)) drop-shadow(0 0 14px rgba(232, 121, 249, 0.9)) drop-shadow(0 0 28px rgba(219, 39, 119, 0.75)) drop-shadow(0 0 44px rgba(190, 24, 93, 0.55))',
                      }}
                    >
                      {/* Soft Multi-Layered Radial Eye Bloom Behind Each Eye */}
                      <rect x="-2" y="33" width="31" height="15" fill="#E879F9" opacity="0.34" />
                      <rect x="0" y="34" width="27" height="13" fill="#F472B6" opacity="0.4" />
                      <rect x="43" y="33" width="31" height="15" fill="#E879F9" opacity="0.34" />
                      <rect x="45" y="34" width="27" height="13" fill="#F472B6" opacity="0.4" />

                      {/* Left Eye (3-pixel horizontal bar: #E879F9 / #F472B6 glow + rich dark pink #DB2777 / #BE185D center) */}
                      <rect x="0" y="36" width="9" height="9" fill="#E879F9" />
                      <rect x="2" y="37" width="7" height="7" fill="#F472B6" />
                      <rect x="9" y="36" width="9" height="9" fill="#DB2777" />
                      <rect x="10" y="37" width="7" height="7" fill="#BE185D" />
                      <rect x="18" y="36" width="9" height="9" fill="#E879F9" />
                      <rect x="18" y="37" width="7" height="7" fill="#F472B6" />

                      {/* Right Eye (3-pixel horizontal bar: #E879F9 / #F472B6 glow + rich dark pink #DB2777 / #BE185D center) */}
                      <rect x="45" y="36" width="9" height="9" fill="#E879F9" />
                      <rect x="47" y="37" width="7" height="7" fill="#F472B6" />
                      <rect x="54" y="36" width="9" height="9" fill="#DB2777" />
                      <rect x="55" y="37" width="7" height="7" fill="#BE185D" />
                      <rect x="63" y="36" width="9" height="9" fill="#E879F9" />
                      <rect x="63" y="37" width="7" height="7" fill="#F472B6" />
                    </g>
                  </g>
                </svg>
              </div>

              {/* Recessed 21px Smooth Obsidian Neck */}
              <div className="relative z-10 -mt-[8px] h-[14px] w-[21px]">
                <svg viewBox="0 0 21 14" className="h-full w-full">
                  <defs>
                    <linearGradient id={`${baseId}-neck-fill`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#020204" />
                      <stop offset="55%" stopColor="#06070B" />
                      <stop offset="100%" stopColor="#040508" />
                    </linearGradient>
                  </defs>
                  <rect x="0" y="0" width="21" height="14" fill={`url(#${baseId}-neck-fill)`} />
                  <rect x="0" y="0" width="1" height="14" fill="#181C28" opacity="0.4" />
                  <rect x="20" y="0" width="1" height="14" fill="#181C28" opacity="0.4" />
                </svg>
              </div>

              {/* Narrow 56px x 252px Smooth Obsidian Torso (crisp depth rim borders, no circular body halo) */}
              <div className="relative z-10 -mt-[2px] h-[252px] w-[56px]">
                <svg viewBox="0 0 56 252" className="h-full w-full">
                  <defs>
                    <linearGradient id={`${baseId}-torso-h`} x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#030406" />
                      <stop offset="28%" stopColor="#07080D" />
                      <stop offset="52%" stopColor="#090B12" />
                      <stop offset="78%" stopColor="#05060A" />
                      <stop offset="100%" stopColor="#020305" />
                    </linearGradient>
                    <linearGradient id={`${baseId}-torso-v`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#10131F" stopOpacity="0.38" />
                      <stop offset="35%" stopColor="#07080D" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#020204" stopOpacity="0.78" />
                    </linearGradient>
                    <linearGradient id={`${baseId}-torso-rim`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#523E7D" stopOpacity="0.72" />
                      <stop offset="60%" stopColor="#352952" stopOpacity="0.48" />
                      <stop offset="100%" stopColor="#1E1830" stopOpacity="0.24" />
                    </linearGradient>
                  </defs>
                  <rect x="0" y="0" width="56" height="252" fill={`url(#${baseId}-torso-h)`} />
                  <rect x="0" y="0" width="56" height="252" fill={`url(#${baseId}-torso-v)`} />
                  {/* Crisp Edge Bevel Highlights to Separate Depth */}
                  <rect x="0" y="0" width="56" height="1.5" fill="#4C3B75" opacity="0.7" />
                  <rect x="0" y="0" width="1.5" height="252" fill={`url(#${baseId}-torso-rim)`} />
                  <rect x="54.5" y="0" width="1.5" height="252" fill={`url(#${baseId}-torso-rim)`} />
                </svg>
              </div>

              {/* Long Slender 14px-Wide Smooth Obsidian Legs */}
              <div className="flex w-[42px] justify-between">
                <div className="h-[224px] w-[14px] sm:h-[294px]">
                  <svg viewBox="0 0 14 294" className="h-full w-full">
                    <defs>
                      <linearGradient id={`${baseId}-leg-left`} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0C0E16" />
                        <stop offset="45%" stopColor="#06070B" />
                        <stop offset="100%" stopColor="#020305" />
                      </linearGradient>
                      <linearGradient id={`${baseId}-leg-rim-left`} x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#45356B" stopOpacity="0.65" />
                        <stop offset="100%" stopColor="#211936" stopOpacity="0.3" />
                      </linearGradient>
                    </defs>
                    <rect x="0" y="0" width="14" height="294" fill={`url(#${baseId}-leg-left)`} />
                    <rect x="0" y="0" width="1.5" height="294" fill={`url(#${baseId}-leg-rim-left)`} />
                  </svg>
                </div>
                <div className="h-[224px] w-[14px] sm:h-[294px]">
                  <svg viewBox="0 0 14 294" className="h-full w-full">
                    <defs>
                      <linearGradient id={`${baseId}-leg-right`} x1="100%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#0C0E16" />
                        <stop offset="45%" stopColor="#06070B" />
                        <stop offset="100%" stopColor="#020305" />
                      </linearGradient>
                      <linearGradient id={`${baseId}-leg-rim-right`} x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#45356B" stopOpacity="0.65" />
                        <stop offset="100%" stopColor="#211936" stopOpacity="0.3" />
                      </linearGradient>
                    </defs>
                    <rect x="0" y="0" width="14" height="294" fill={`url(#${baseId}-leg-right)`} />
                    <rect x="12.5" y="0" width="1.5" height="294" fill={`url(#${baseId}-leg-rim-right)`} />
                  </svg>
                </div>
              </div>
            </div>

            {/* Slender 14px-Wide Articulated Left Arm (attached flush to 56px torso at 50%+28px) */}
            <div
              ref={leftArmRef}
              aria-hidden="true"
              className="pointer-events-none absolute right-[calc(50%+28px)] top-[102px] z-30 w-[138px] sm:w-[216px]"
              style={{ transformOrigin: '96.76% 5.3%' }}
            >
              <svg
                viewBox="0 0 216 188"
                className="h-auto w-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.9)]"
              >
                <defs>
                  <linearGradient id={`${baseId}-left-limb`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0D0F17" />
                    <stop offset="48%" stopColor="#06070B" />
                    <stop offset="100%" stopColor="#020305" />
                  </linearGradient>
                  <linearGradient id={`${baseId}-left-joint`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0E1119" />
                    <stop offset="55%" stopColor="#06070B" />
                    <stop offset="100%" stopColor="#030305" />
                  </linearGradient>
                  <linearGradient id={`${baseId}-left-bevel`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3B2E5C" stopOpacity="0.62" />
                    <stop offset="50%" stopColor="#523E7D" stopOpacity="0.78" />
                    <stop offset="100%" stopColor="#31264D" stopOpacity="0.5" />
                  </linearGradient>
                </defs>

                {/* Shoulder Joint Block */}
                <rect x="201" y="2" width="15" height="16" fill={`url(#${baseId}-left-joint)`} />
                <rect x="201" y="2" width="15" height="1.5" fill="#212638" opacity="0.6" />
                <rect x="214.5" y="2" width="1.5" height="16" fill="#181C29" opacity="0.5" />

                {/* Slender 14px-Wide Smooth Upper Arm */}
                <g transform="translate(209, 10) rotate(-54.5)">
                  <rect x="-120" y="-7" width="120" height="14" fill={`url(#${baseId}-left-limb)`} />
                  <rect x="-120" y="-7" width="120" height="1.5" fill={`url(#${baseId}-left-bevel)`} />
                </g>

                {/* 16x16 Elbow Joint centered at (139, 108) */}
                <rect x="131" y="100" width="16" height="16" fill={`url(#${baseId}-left-joint)`} />
                <rect x="131" y="100" width="16" height="1.5" fill="#212638" opacity="0.55" />
                <rect x="131" y="100" width="1.5" height="16" fill="#1A1E2C" opacity="0.5" />

                {/* Articulated 14px-Wide Smooth Forearm + Boxy Hand & 3 Slender Voxel Fingers */}
                <g ref={leftForearmRef}>
                  <g transform="translate(139, 108) rotate(-22)">
                    <rect x="-136" y="-7" width="136" height="14" fill={`url(#${baseId}-left-limb)`} />
                    <rect x="-136" y="-7" width="136" height="1.5" fill={`url(#${baseId}-left-bevel)`} />
                  </g>

                  {/* Smooth Obsidian Hand */}
                  <rect x="5" y="151" width="18" height="16" fill={`url(#${baseId}-left-joint)`} />
                  <rect x="5" y="151" width="18" height="1.5" fill="#212638" opacity="0.6" />
                  <rect x="5" y="151" width="1.5" height="16" fill="#1B1F2E" opacity="0.55" />
                  <rect x="21.5" y="152" width="1.5" height="14" fill="#141824" opacity="0.4" />

                  {/* 3 Slender Voxel Fingers Clamping Top-Left Glass Corner */}
                  <rect x="3" y="164" width="5" height="15" fill={`url(#${baseId}-left-joint)`} />
                  <rect x="3" y="164" width="1.2" height="15" fill="#202536" opacity="0.55" />
                  <rect x="3" y="177.8" width="5" height="1.2" fill="#191D2B" opacity="0.5" />

                  <rect x="10" y="166" width="5" height="17" fill={`url(#${baseId}-left-joint)`} />
                  <rect x="10" y="166" width="1.2" height="17" fill="#1D2130" opacity="0.5" />
                  <rect x="10" y="181.8" width="5" height="1.2" fill="#1E2333" opacity="0.55" />

                  <rect x="17" y="166" width="5" height="15" fill={`url(#${baseId}-left-joint)`} />
                  <rect x="17" y="166" width="1.2" height="15" fill="#1D2130" opacity="0.5" />
                  <rect x="17" y="179.8" width="5" height="1.2" fill="#1E2333" opacity="0.55" />
                </g>
              </svg>
            </div>

            {/* Slender 14px-Wide Articulated Right Arm (attached flush to 56px torso at 50%+28px) */}
            <div
              ref={rightArmRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-[calc(50%+28px)] top-[102px] z-30 w-[138px] sm:w-[216px]"
              style={{ transformOrigin: '3.24% 5.3%' }}
            >
              <svg
                viewBox="0 0 216 188"
                className="h-auto w-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.9)]"
              >
                <defs>
                  <linearGradient id={`${baseId}-right-limb`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0D0F17" />
                    <stop offset="48%" stopColor="#06070B" />
                    <stop offset="100%" stopColor="#020305" />
                  </linearGradient>
                  <linearGradient id={`${baseId}-right-joint`} x1="100%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0E1119" />
                    <stop offset="55%" stopColor="#06070B" />
                    <stop offset="100%" stopColor="#030305" />
                  </linearGradient>
                  <linearGradient id={`${baseId}-right-bevel`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#31264D" stopOpacity="0.5" />
                    <stop offset="50%" stopColor="#523E7D" stopOpacity="0.78" />
                    <stop offset="100%" stopColor="#3B2E5C" stopOpacity="0.62" />
                  </linearGradient>
                </defs>

                {/* Shoulder Joint Block */}
                <rect x="0" y="2" width="15" height="16" fill={`url(#${baseId}-right-joint)`} />
                <rect x="0" y="2" width="15" height="1.5" fill="#212638" opacity="0.6" />
                <rect x="0" y="2" width="1.5" height="16" fill="#181C29" opacity="0.5" />

                {/* Slender 14px-Wide Smooth Upper Arm */}
                <g transform="translate(7, 10) rotate(54.5)">
                  <rect x="0" y="-7" width="120" height="14" fill={`url(#${baseId}-right-limb)`} />
                  <rect x="0" y="-7" width="120" height="1.5" fill={`url(#${baseId}-right-bevel)`} />
                </g>

                {/* 16x16 Elbow Joint centered at (77, 108) */}
                <rect x="69" y="100" width="16" height="16" fill={`url(#${baseId}-right-joint)`} />
                <rect x="69" y="100" width="16" height="1.5" fill="#212638" opacity="0.55" />
                <rect x="83.5" y="100" width="1.5" height="16" fill="#1A1E2C" opacity="0.5" />

                {/* Articulated 14px-Wide Smooth Forearm + Boxy Hand & 3 Slender Voxel Fingers */}
                <g ref={rightForearmRef}>
                  <g transform="translate(77, 108) rotate(22)">
                    <rect x="0" y="-7" width="136" height="14" fill={`url(#${baseId}-right-limb)`} />
                    <rect x="0" y="-7" width="136" height="1.5" fill={`url(#${baseId}-right-bevel)`} />
                  </g>

                  {/* Smooth Obsidian Hand */}
                  <rect x="193" y="151" width="18" height="16" fill={`url(#${baseId}-right-joint)`} />
                  <rect x="193" y="151" width="18" height="1.5" fill="#212638" opacity="0.6" />
                  <rect x="209.5" y="151" width="1.5" height="16" fill="#1B1F2E" opacity="0.55" />
                  <rect x="193" y="152" width="1.5" height="14" fill="#141824" opacity="0.4" />

                  {/* 3 Slender Voxel Fingers Clamping Top-Right Glass Corner */}
                  <rect x="194" y="166" width="5" height="15" fill={`url(#${baseId}-right-joint)`} />
                  <rect x="197.8" y="166" width="1.2" height="15" fill="#1D2130" opacity="0.5" />
                  <rect x="194" y="179.8" width="5" height="1.2" fill="#1E2333" opacity="0.55" />

                  <rect x="201" y="166" width="5" height="17" fill={`url(#${baseId}-right-joint)`} />
                  <rect x="204.8" y="166" width="1.2" height="17" fill="#1D2130" opacity="0.5" />
                  <rect x="201" y="181.8" width="5" height="1.2" fill="#1E2333" opacity="0.55" />

                  <rect x="208" y="164" width="5" height="15" fill={`url(#${baseId}-right-joint)`} />
                  <rect x="211.8" y="164" width="1.2" height="15" fill="#202536" opacity="0.55" />
                  <rect x="208" y="177.8" width="5" height="1.2" fill="#191D2B" opacity="0.5" />
                </g>
              </svg>
            </div>

            {/* ============================================================
                TRANSPARENT LIQUID-GLASS UI BOARD (z-20)
                Genuinely translucent so Enderman torso & Ender particles
                refract visibly through the optical backdrop.
               ============================================================ */}
            <div className="relative z-20 pt-[200px] sm:pt-[258px]">
              <div
                ref={boardRef}
                className="liquid-glass relative mx-auto w-full max-w-[520px] rounded-[16px] p-4 sm:p-6"
                style={
                  prefersReducedTransparency
                    ? undefined
                    : {
                        background:
                          'linear-gradient(160deg, rgba(30, 35, 56, 0.36) 0%, rgba(11, 14, 24, 0.24) 50%, rgba(28, 16, 46, 0.38) 100%)',
                        backdropFilter: 'blur(12px) saturate(1.7)',
                        WebkitBackdropFilter: 'blur(12px) saturate(1.7)',
                        borderColor: 'rgba(248, 250, 252, 0.24)',
                        boxShadow:
                          'inset 0 1px 0 0 rgba(255, 255, 255, 0.34), inset 0 -1px 0 0 rgba(192, 132, 252, 0.22), 0 28px 64px -16px rgba(0, 0, 0, 0.85)',
                      }
                }
              >
                {/* Optical Liquid-Glass Refraction Rim Layer (keeps inner text crisp) */}
                <div
                  aria-hidden="true"
                  className="liquid-glass-lens pointer-events-none absolute inset-0 rounded-[16px] border border-white/15 opacity-60"
                />

                {/* Subtle Amethyst / Lime Corner Brackets */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[1px] -top-[1px] h-5 w-5 rounded-tl-[16px] border-l-2 border-t-2 border-[#E879F9]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-[1px] -top-[1px] h-5 w-5 rounded-tr-[16px] border-r-2 border-t-2 border-[#E879F9]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-[1px] -left-[1px] h-5 w-5 rounded-bl-[16px] border-b-2 border-l-2 border-[#A3E635]/80"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-[1px] -right-[1px] h-5 w-5 rounded-br-[16px] border-b-2 border-r-2 border-[#A3E635]/80"
                />

                <div className="relative z-10">
                  {/* Board Top Status Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#E879F9]/45 bg-[#120A1F]/70"
                      >
                        <span className="h-1.5 w-3 rounded-[1px] bg-[#E879F9] shadow-[0_0_8px_#E879F9]" />
                      </span>
                      <div>
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CBD5E1]">
                          Elytra Runtime Board
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#A3E635]/35 bg-[#090A0F]/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#BEF264]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[#A3E635]"
                      />
                      {activeCount}/4 Modules Armed
                    </span>
                  </div>

                  {/* 4 Interactive Runtime Architecture Module Tabs */}
                  <div
                    role="tablist"
                    aria-label="Runtime architecture modules"
                    className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
                  >
                    {RUNTIME_MODULES.map((mod, index) => {
                      const isSelected = mod.id === activeModule.id;
                      const isArmed = enabledModules[mod.id];
                      const tabId = `${baseId}-tab-${mod.id}`;
                      const panelId = `${baseId}-panel`;

                      return (
                        <button
                          key={mod.id}
                          ref={(el) => {
                            tabRefs.current[index] = el;
                          }}
                          id={tabId}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          aria-controls={panelId}
                          tabIndex={isSelected ? 0 : -1}
                          onClick={() => handleSelectModule(mod.id)}
                          onKeyDown={(e) => handleTabKeyDown(e, index)}
                          className={`group flex min-h-[44px] cursor-pointer flex-col justify-between rounded-[12px] border px-3 py-2.5 text-left transition-all duration-150 active:scale-[0.98] ${
                            isSelected
                              ? 'border-white/35 bg-[#090A0F]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                              : 'border-white/12 bg-[#090A0F]/40 hover:border-white/25 hover:bg-[#090A0F]/60'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold tracking-wider text-[#94A3B8]">
                              {mod.code}
                            </span>
                            <span
                              className="h-2 w-2 rounded-[2px] transition-opacity"
                              style={{
                                backgroundColor: isArmed ? mod.accentColor : '#475569',
                                boxShadow: isArmed ? `0 0 8px ${mod.accentColor}` : 'none',
                              }}
                            />
                          </div>

                          <div className="mt-1.5 flex items-center gap-1.5">
                            {renderModuleIcon(mod.id, mod.accentColor)}
                            <span className="truncate text-xs font-semibold text-[#F8FAFC] sm:text-[13px]">
                              {mod.shortTitle}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Preview Detail Strip */}
                  <div
                    id={`${baseId}-panel`}
                    role="tabpanel"
                    aria-labelledby={`${baseId}-tab-${activeModule.id}`}
                    className="mt-3 rounded-[12px] border border-white/15 bg-[#090A0F]/68 p-4 backdrop-blur-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                            {activeModule.category}
                          </span>
                          <span
                            className="rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold"
                            style={{
                              borderColor: `${activeModule.accentColor}55`,
                              backgroundColor: `${activeModule.accentColor}1A`,
                              color: activeModule.accentColor,
                            }}
                          >
                            {activeModule.badge}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-lg font-bold tracking-tight text-[#F8FAFC]">
                          {activeModule.title}
                        </h3>
                        <StreamingText
                          as="p"
                          text={activeModule.summary}
                          replayKey={activeModule.id}
                          triggerOnScroll
                          gapMs={36}
                          className="mt-1 text-base leading-snug text-[#CBD5E1]"
                        />
                      </div>

                      {/* Interactive Live Module Switch + Telemetry Readout */}
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="rounded-[8px] border border-white/12 bg-[#06070A]/75 px-3 py-2 text-right">
                          <div
                            className="font-mono text-base font-bold leading-none"
                            style={{ color: activeModule.accentColor }}
                          >
                            {activeModule.telemetryValue}
                          </div>
                          <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                            {activeModule.telemetryLabel}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isActiveEnabled}
                          aria-label={`Toggle ${activeModule.title}`}
                          onClick={() => handleToggleModuleState(activeModule.id)}
                          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[8px] border px-3.5 py-2 font-mono text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                            isActiveEnabled
                              ? 'border-[#A3E635]/50 bg-[#A3E635]/15 text-[#BEF264]'
                              : 'border-white/20 bg-[#10131C]/80 text-[#CBD5E1]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full ${
                              isActiveEnabled
                                ? 'bg-[#A3E635] shadow-[0_0_8px_#A3E635]'
                                : 'bg-[#64748B]'
                            }`}
                          />
                          {isActiveEnabled ? 'ACTIVE' : 'STANDBY'}
                        </button>
                      </div>
                    </div>

                    {/* Runtime Command / Flag Preview */}
                    <div className="mt-3 flex items-center gap-2 overflow-x-auto rounded-[8px] border border-white/10 bg-[#06070A]/80 px-3 py-2 font-mono text-xs text-[#E2E8F0]">
                      <span aria-hidden="true" className="select-none text-[#E879F9]">
                        $
                      </span>
                      <code className="whitespace-nowrap">{activeModule.commandLine}</code>
                    </div>

                    {/* 3-Point Guarantee Strip */}
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {activeModule.guarantees.map((guarantee) => (
                        <div
                          key={guarantee}
                          className="flex items-center gap-2 rounded-[8px] border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1]"
                        >
                          <Check
                            size={14}
                            aria-hidden="true"
                            style={{ color: activeModule.accentColor }}
                            className="shrink-0"
                          />
                          <span className="truncate">{guarantee}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default EndermanGlassShowcase;
