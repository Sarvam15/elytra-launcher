import { useCallback, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const CIPHER_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%';
const PRESERVE_CHAR_RE = /[\s•]/;

export interface HackyTextProps {
  text: string;
  className?: string;
  delay?: number;
  speed?: number;
  triggerOnScroll?: boolean;
  triggerOnHover?: boolean;
  immediate?: boolean;
  as?: 'span' | 'p' | 'div';
}

function randomCipherGlyph(): string {
  return CIPHER_GLYPHS[Math.floor(Math.random() * CIPHER_GLYPHS.length)] ?? '#';
}

function buildCipherFrame(
  targetText: string,
  at: number,
  glitch: number,
  preserveAhead: boolean,
): string {
  const length = targetText.length;
  const resolvedEnd = Math.min(length, Math.max(0, Math.floor(glitch)));
  const scrambleEnd = Math.min(length, Math.max(resolvedEnd, Math.ceil(at)));

  let result = targetText.slice(0, resolvedEnd);

  for (let i = resolvedEnd; i < scrambleEnd; i += 1) {
    const ch = targetText[i];
    result += PRESERVE_CHAR_RE.test(ch) ? ch : randomCipherGlyph();
  }

  if (preserveAhead && scrambleEnd < length) {
    result += targetText.slice(scrambleEnd);
  }

  return result;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * KPRverse-inspired dual-progress cipher text reveal with zero layout shift (CLS = 0).
 * Renders an invisible `.spacer` in normal flow to lock intrinsic box dimensions and line breaks
 * while an `aria-hidden` overlay animates the glyph sweep.
 */
export function HackyText({
  text,
  className,
  delay = 0,
  speed = 1,
  triggerOnScroll = true,
  triggerOnHover = false,
  immediate = false,
  as = 'span',
}: HackyTextProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const revealTlRef = useRef<gsap.core.Timeline | null>(null);
  const hoverTlRef = useRef<gsap.core.Timeline | null>(null);
  const isReducedRef = useRef(false);
  const hasRevealedRef = useRef(!immediate && !triggerOnScroll);
  const lastFrameRef = useRef<string>('');

  const [displayText, setDisplayText] = useState<string>(() => {
    const shouldStartVisible =
      (!immediate && !triggerOnScroll) || prefersReducedMotion() || text.length === 0;
    const initial = shouldStartVisible ? text : '';
    lastFrameRef.current = initial;
    return initial;
  });

  const commitFrame = useCallback((next: string) => {
    if (lastFrameRef.current === next) {
      return;
    }
    lastFrameRef.current = next;
    setDisplayText(next);
  }, []);

  const getSweepDuration = useCallback(
    (source: string) => {
      const safeSpeed = speed > 0 ? speed : 1;
      return Math.min(1.1, Math.max(0.45, (source.length * 0.032) / safeSpeed));
    },
    [speed],
  );

  const runCipherTimeline = useCallback(
    (opts: {
      source: string;
      duration: number;
      tweenDelay: number;
      preserveAhead: boolean;
      targetRef: { current: gsap.core.Timeline | null };
      onDone?: () => void;
    }) => {
      const { source, duration, tweenDelay, preserveAhead, targetRef, onDone } = opts;
      targetRef.current?.kill();

      if (source.length === 0) {
        hasRevealedRef.current = true;
        commitFrame('');
        onDone?.();
        return null;
      }

      const state = { at: 0, glitch: 0 };
      const tl = gsap.timeline({
        delay: tweenDelay,
        onUpdate: () => {
          commitFrame(buildCipherFrame(source, state.at, state.glitch, preserveAhead));
        },
        onComplete: () => {
          hasRevealedRef.current = true;
          commitFrame(source);
          onDone?.();
        },
      });

      tl.to(
        state,
        {
          at: source.length,
          duration: duration * 0.72,
          ease: 'power2.out',
        },
        0,
      );

      tl.to(
        state,
        {
          glitch: source.length,
          duration: duration * 0.82,
          ease: 'power2.inOut',
        },
        duration * 0.18,
      );

      targetRef.current = tl;
      return tl;
    },
    [commitFrame],
  );

  useGSAP(
    () => {
      const container = rootRef.current;
      if (!container) {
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
          isReducedRef.current = isReduced;

          if (isReduced || text.length === 0 || (!immediate && !triggerOnScroll)) {
            hasRevealedRef.current = true;
            commitFrame(text);
            return;
          }

          hasRevealedRef.current = false;
          commitFrame('');
          const duration = getSweepDuration(text);
          const safeDelay = Math.max(0, delay);

          if (immediate) {
            runCipherTimeline({
              source: text,
              duration,
              tweenDelay: safeDelay,
              preserveAhead: false,
              targetRef: revealTlRef,
            });
            return;
          }

          ScrollTrigger.create({
            trigger: container,
            start: 'top 90%',
            once: true,
            onEnter: () => {
              runCipherTimeline({
                source: text,
                duration,
                tweenDelay: safeDelay,
                preserveAhead: false,
                targetRef: revealTlRef,
              });
            },
          });
        },
      );

      return () => {
        revealTlRef.current?.kill();
        revealTlRef.current = null;
        hoverTlRef.current?.kill();
        hoverTlRef.current = null;
        mm.revert();
      };
    },
    {
      scope: rootRef,
      dependencies: [text, delay, speed, triggerOnScroll, immediate],
    },
  );

  const handleMouseEnter = () => {
    if (!triggerOnHover || isReducedRef.current || prefersReducedMotion() || text.length === 0) {
      return;
    }
    if (!hasRevealedRef.current || revealTlRef.current?.isActive()) {
      return;
    }

    const baseDuration = getSweepDuration(text);
    const hoverDuration = Math.min(0.65, Math.max(0.32, baseDuration * 0.7));

    runCipherTimeline({
      source: text,
      duration: hoverDuration,
      tweenDelay: 0,
      preserveAhead: true,
      targetRef: hoverTlRef,
    });
  };

  const Tag = as;
  const layoutClass = as === 'span' ? 'relative inline-block' : 'relative block';
  const resolvedClassName = [layoutClass, className].filter(Boolean).join(' ');
  const setRootRef = useCallback((node: HTMLElement | null) => {
    rootRef.current = node;
  }, []);

  return (
    <Tag
      ref={setRootRef}
      className={resolvedClassName}
      onMouseEnter={triggerOnHover ? handleMouseEnter : undefined}
    >
      <span className="spacer block opacity-0 select-none pointer-events-none">{text}</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none"
      >
        {displayText}
      </span>
    </Tag>
  );
}

export default HackyText;
