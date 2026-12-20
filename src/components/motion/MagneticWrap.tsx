import { useEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';

export interface MagneticWrapProps {
  strength?: number;
  className?: string;
  children: ReactNode;
}

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const MAX_OFFSET_PX = 20;

export function MagneticWrap({
  strength = 0.28,
  className,
  children,
}: MagneticWrapProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) {
      return;
    }

    const pointerMq = window.matchMedia(FINE_POINTER_QUERY);
    const motionMq = window.matchMedia(REDUCED_MOTION_QUERY);

    let xTo: gsap.QuickToFunc | null = null;
    let yTo: gsap.QuickToFunc | null = null;
    let active = false;

    const ctx = gsap.context(() => {
      xTo = gsap.quickTo(el, 'x', {
        duration: 0.34,
        ease: 'power3.out',
      });
      yTo = gsap.quickTo(el, 'y', {
        duration: 0.34,
        ease: 'power3.out',
      });
    }, wrapRef);

    const isMotionAllowed = () => pointerMq.matches && !motionMq.matches;

    const resetPosition = () => {
      if (!active) {
        return;
      }
      active = false;
      xTo?.(0);
      yTo?.(0);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !isMotionAllowed() || strength === 0) {
        resetPosition();
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return;
      }

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const rawX = (event.clientX - centerX) * strength;
      const rawY = (event.clientY - centerY) * strength;

      const clampedX = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, rawX));
      const clampedY = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, rawY));

      active = true;
      xTo?.(clampedX);
      yTo?.(clampedY);
    };

    const handlePreferenceChange = () => {
      if (!isMotionAllowed()) {
        active = false;
        gsap.set(el, { x: 0, y: 0 });
      }
    };

    el.addEventListener('pointermove', handlePointerMove, { passive: true });
    el.addEventListener('pointerleave', resetPosition);
    el.addEventListener('pointercancel', resetPosition);
    pointerMq.addEventListener('change', handlePreferenceChange);
    motionMq.addEventListener('change', handlePreferenceChange);

    return () => {
      el.removeEventListener('pointermove', handlePointerMove);
      el.removeEventListener('pointerleave', resetPosition);
      el.removeEventListener('pointercancel', resetPosition);
      pointerMq.removeEventListener('change', handlePreferenceChange);
      motionMq.removeEventListener('change', handlePreferenceChange);
      ctx.revert();
    };
  }, [strength]);

  const wrapperClasses = ['inline-block', className].filter(Boolean).join(' ');

  return (
    <div ref={wrapRef} className={wrapperClasses}>
      {children}
    </div>
  );
}

export default MagneticWrap;
