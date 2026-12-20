import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

export interface KineticHeadingProps {
  as?: 'h1' | 'h2' | 'h3';
  lines: string[];
  className?: string;
  immediate?: boolean;
  accentLineIndex?: number;
  accentColorClass?: string;
  showBracketOnAccent?: boolean;
  displayFont?: boolean;
}

export function KineticHeading({
  as = 'h2',
  lines,
  className,
  immediate = false,
  accentLineIndex,
  accentColorClass = 'text-[#A3E635]',
  showBracketOnAccent = false,
  displayFont = true,
}: KineticHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const lineKey = lines.join('\u0000');

  useGSAP(
    () => {
      const container = headingRef.current;
      if (!container) {
        return;
      }

      const lineEls = container.querySelectorAll<HTMLElement>('[data-kinetic-line]');
      if (lineEls.length === 0) {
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
            gsap.set(lineEls, {
              y: 0,
              opacity: 1,
              clipPath: 'inset(0 0 0% 0)',
              clearProps: 'willChange',
            });
            return;
          }

          const toVars: gsap.TweenVars = {
            y: 0,
            opacity: 1,
            clipPath: 'inset(0 0 0% 0)',
            duration: 0.78,
            stagger: 0.09,
            ease: 'power4.out',
            clearProps: 'willChange,clipPath',
          };

          if (!immediate) {
            toVars.scrollTrigger = {
              trigger: container,
              start: 'top 86%',
              once: true,
            };
          }

          gsap.fromTo(
            lineEls,
            { y: 22, opacity: 0, clipPath: 'inset(0 0 100% 0)' },
            toVars,
          );
        },
      );

      return () => {
        mm.revert();
      };
    },
    { scope: headingRef, dependencies: [immediate, lineKey] },
  );

  const Tag = as;
  const resolvedClassName =
    [displayFont ? 'font-display' : null, className].filter(Boolean).join(' ') || undefined;

  return (
    <Tag ref={headingRef} className={resolvedClassName}>
      {lines.map((line, index) => {
        const isAccentLine = accentLineIndex !== undefined && index === accentLineIndex;
        const showBracket = Boolean(showBracketOnAccent && isAccentLine);
        const lineClassName = [
          'block will-change-transform',
          isAccentLine ? accentColorClass : null,
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <span
            key={`${index}-${line}`}
            className="block overflow-hidden pt-[0.04em] -mt-[0.04em] pb-[0.08em] -mb-[0.08em]"
          >
            <span data-kinetic-line="" className={lineClassName}>
              {showBracket ? (
                <span className="relative inline-block pr-[0.22em]">
                  <span>{line}</span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 top-[0.04em] bottom-[0.04em] w-[0.15em] border-y border-r border-[#A3E635]/70"
                  />
                </span>
              ) : (
                line
              )}
              {index < lines.length - 1 ? ' ' : null}
            </span>
          </span>
        );
      })}
    </Tag>
  );
}

export default KineticHeading;
