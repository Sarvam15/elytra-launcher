import { useEffect, useMemo, useRef, useState, type FC } from 'react';

export interface StreamingTextProps {
  text: string;
  as?: 'p' | 'span' | 'div';
  className?: string;
  delayMs?: number;
  gapMs?: number;
  triggerOnScroll?: boolean;
  replayKey?: string | number;
}

/**
 * Transitions.dev-inspired StreamingText component: words resolve sequentially
 * through opacity and a subtle 1px cross-blur (`t-stream-w` -> `.is-in`) while
 * keeping layout measurements and final typographic appearance identical.
 */
export const StreamingText: FC<StreamingTextProps> = ({
  text,
  as: Tag = 'p',
  className = '',
  delayMs = 0,
  gapMs = 48,
  triggerOnScroll = false,
  replayKey,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  const [started, setStarted] = useState<boolean>(prefersReducedMotion || !triggerOnScroll);
  const [revealedCount, setRevealedCount] = useState<number>(
    prefersReducedMotion ? words.length : 0,
  );

  // Trigger scroll entry when `triggerOnScroll` is enabled
  useEffect(() => {
    if (prefersReducedMotion || !triggerOnScroll) {
      setStarted(true);
      return undefined;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setStarted(true);
      return undefined;
    }

    let fired = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (fired) return;
        if (entries.some((entry) => entry.isIntersecting)) {
          fired = true;
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [triggerOnScroll, prefersReducedMotion]);

  // Reset & replay when `replayKey` or `text` changes after mount
  useEffect(() => {
    if (prefersReducedMotion) {
      setRevealedCount(words.length);
      return undefined;
    }
    if (!started) {
      return undefined;
    }

    setRevealedCount(0);
    let cancelled = false;
    const timers: number[] = [];

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const step = (index: number) => {
        if (cancelled) return;
        setRevealedCount(index + 1);
        if (index + 1 < words.length) {
          const id = window.setTimeout(() => step(index + 1), gapMs);
          timers.push(id);
        }
      };
      if (words.length > 0) {
        step(0);
      }
    }, Math.max(0, delayMs));
    timers.push(startTimer);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [started, text, replayKey, delayMs, gapMs, words.length, prefersReducedMotion]);

  return (
    <Tag
      ref={containerRef as React.RefObject<HTMLParagraphElement>}
      className={`t-stream ${className}`.trim()}
    >
      {words.map((word, index) => (
        <span key={`${replayKey ?? 's'}-${index}`}>
          <span
            className={`t-stream-w ${
              prefersReducedMotion || index < revealedCount ? 'is-in' : ''
            }`}
          >
            {word}
          </span>
          {index < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
};

export default StreamingText;
