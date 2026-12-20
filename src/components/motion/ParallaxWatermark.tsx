import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

export interface ParallaxWatermarkProps {
  text: string;
  direction?: 'left' | 'right';
  className?: string;
}

export function ParallaxWatermark({
  text,
  direction = 'left',
  className,
}: ParallaxWatermarkProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const wrapper = wrapperRef.current;
      const track = trackRef.current;
      if (!wrapper || !track) {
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
            gsap.set(track, { xPercent: 0 });
            return;
          }

          const fromX = direction === 'left' ? 8 : -14;
          const toX = direction === 'left' ? -14 : 8;

          gsap.fromTo(
            track,
            { xPercent: fromX },
            {
              xPercent: toX,
              ease: 'none',
              scrollTrigger: {
                trigger: wrapper,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
              },
            },
          );
        },
      );

      return () => {
        mm.revert();
      };
    },
    { scope: wrapperRef, dependencies: [direction] },
  );

  const wrapperClasses = [
    'pointer-events-none select-none overflow-hidden',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={wrapperRef} aria-hidden="true" className={wrapperClasses}>
      <div
        ref={trackRef}
        className="relative inline-block whitespace-nowrap text-[clamp(4.5rem,14vw,13rem)] font-bold uppercase leading-none tracking-[-0.04em] will-change-transform"
        style={{ fontFamily: 'var(--font-sans)' }}
      >
        <span
          className="absolute inset-0 translate-x-[0.015em] translate-y-[0.025em] text-transparent"
          style={{
            WebkitTextStroke: '1px rgba(56, 189, 248, 0.055)',
          }}
        >
          {text}
        </span>
        <span className="relative text-[#F8FAFC]/[0.038]">{text}</span>
      </div>
    </div>
  );
}

export default ParallaxWatermark;
