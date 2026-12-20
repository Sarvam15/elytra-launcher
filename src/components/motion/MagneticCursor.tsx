import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

type CursorMode = 'default' | 'interactive' | 'craft';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function resolveCursorMode(target: EventTarget | null): CursorMode {
  if (!(target instanceof Element)) {
    return 'default';
  }

  const explicitTarget = target.closest<HTMLElement>('[data-cursor]');
  const explicitMode = explicitTarget?.dataset.cursor;

  if (explicitMode === 'craft') {
    return 'craft';
  }

  if (explicitMode === 'interactive') {
    return 'interactive';
  }

  if (explicitMode === 'default') {
    return 'default';
  }

  if (target.closest('button, a, [role="button"], input')) {
    return 'interactive';
  }

  return 'default';
}

export function MagneticCursor() {
  const [enabled, setEnabled] = useState(false);

  const cursorRef = useRef<HTMLDivElement | null>(null);
  const crosshairRef = useRef<HTMLDivElement | null>(null);
  const cornersRef = useRef<HTMLDivElement | null>(null);
  const craftRef = useRef<HTMLDivElement | null>(null);

  const visibleRef = useRef(false);
  const modeRef = useRef<CursorMode>('default');

  useEffect(() => {
    const pointerMq = window.matchMedia(FINE_POINTER_QUERY);
    const motionMq = window.matchMedia(REDUCED_MOTION_QUERY);

    const syncAvailability = () => {
      setEnabled(pointerMq.matches && !motionMq.matches);
    };

    syncAvailability();
    pointerMq.addEventListener('change', syncAvailability);
    motionMq.addEventListener('change', syncAvailability);

    return () => {
      pointerMq.removeEventListener('change', syncAvailability);
      motionMq.removeEventListener('change', syncAvailability);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;

    if (!enabled) {
      root.classList.remove('has-custom-cursor');
      visibleRef.current = false;
      modeRef.current = 'default';
      return;
    }

    root.classList.add('has-custom-cursor');

    const cursorEl = cursorRef.current;
    const crosshairEl = crosshairRef.current;
    const cornersEl = cornersRef.current;
    const craftEl = craftRef.current;

    if (!cursorEl || !crosshairEl || !cornersEl || !craftEl) {
      return () => {
        root.classList.remove('has-custom-cursor');
      };
    }

    const ctx = gsap.context(() => {
      gsap.set(cursorEl, {
        xPercent: -50,
        yPercent: -50,
        opacity: 0,
        scale: 0.85,
      });

      gsap.set(crosshairEl, { opacity: 1, scale: 1 });
      gsap.set(cornersEl, { opacity: 0.45, scale: 0.72, rotation: 0 });
      gsap.set(craftEl, { opacity: 0, scale: 0.5, rotation: -18 });

      const xTo = gsap.quickTo(cursorEl, 'x', {
        duration: 0.045,
        ease: 'power2.out',
      });
      const yTo = gsap.quickTo(cursorEl, 'y', {
        duration: 0.045,
        ease: 'power2.out',
      });

      const applyMode = (nextMode: CursorMode) => {
        if (nextMode === modeRef.current) {
          return;
        }
        modeRef.current = nextMode;

        if (nextMode === 'interactive') {
          gsap.to(crosshairEl, {
            opacity: 0.3,
            scale: 0.65,
            duration: 0.22,
            ease: 'power3.out',
            overwrite: 'auto',
          });
          gsap.to(cornersEl, {
            opacity: 1,
            scale: 1.38,
            rotation: 45,
            color: '#34D399',
            duration: 0.28,
            ease: 'back.out(1.6)',
            overwrite: 'auto',
          });
          gsap.to(craftEl, {
            opacity: 0,
            scale: 0.5,
            rotation: -18,
            duration: 0.18,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          return;
        }

        if (nextMode === 'craft') {
          gsap.to(crosshairEl, {
            opacity: 0,
            scale: 0.45,
            duration: 0.18,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          gsap.to(cornersEl, {
            opacity: 0.92,
            scale: 1.24,
            rotation: 0,
            color: '#38BDF8',
            duration: 0.26,
            ease: 'power3.out',
            overwrite: 'auto',
          });
          gsap.to(craftEl, {
            opacity: 1,
            scale: 1,
            rotation: 0,
            duration: 0.28,
            ease: 'back.out(1.7)',
            overwrite: 'auto',
          });
          return;
        }

        gsap.to(crosshairEl, {
          opacity: 1,
          scale: 1,
          duration: 0.22,
          ease: 'power3.out',
          overwrite: 'auto',
        });
        gsap.to(cornersEl, {
          opacity: 0.45,
          scale: 0.72,
          rotation: 0,
          color: '#F8FAFC',
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
        gsap.to(craftEl, {
          opacity: 0,
          scale: 0.5,
          rotation: -18,
          duration: 0.18,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      };

      const handlePointerMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch') {
          return;
        }

        if (!visibleRef.current) {
          visibleRef.current = true;
          gsap.set(cursorEl, { x: event.clientX, y: event.clientY });
          gsap.to(cursorEl, {
            opacity: 1,
            scale: 1,
            duration: 0.2,
            ease: 'power3.out',
            overwrite: 'auto',
          });
        } else {
          xTo(event.clientX);
          yTo(event.clientY);
        }

        applyMode(resolveCursorMode(event.target));
      };

      const handlePointerDown = (event: PointerEvent) => {
        if (event.pointerType === 'touch' || !visibleRef.current) {
          return;
        }
        gsap.to(cursorEl, {
          scale: 0.84,
          duration: 0.1,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      };

      const handlePointerUp = (event: PointerEvent) => {
        if (event.pointerType === 'touch' || !visibleRef.current) {
          return;
        }
        gsap.to(cursorEl, {
          scale: 1,
          duration: 0.22,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      };

      const hideCursor = () => {
        if (!visibleRef.current) {
          return;
        }
        visibleRef.current = false;
        gsap.to(cursorEl, {
          opacity: 0,
          scale: 0.85,
          duration: 0.16,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      };

      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerdown', handlePointerDown, { passive: true });
      window.addEventListener('pointerup', handlePointerUp, { passive: true });
      document.addEventListener('mouseleave', hideCursor);
      window.addEventListener('blur', hideCursor);

      return () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerdown', handlePointerDown);
        window.removeEventListener('pointerup', handlePointerUp);
        document.removeEventListener('mouseleave', hideCursor);
        window.removeEventListener('blur', hideCursor);
      };
    }, cursorRef);

    return () => {
      root.classList.remove('has-custom-cursor');
      ctx.revert();
    };
  }, [enabled]);

  if (!enabled) {
    return null;
  }

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 h-9 w-9 select-none"
      style={{ zIndex: 'var(--z-cursor)' }}
    >
      {/* Default precision voxel crosshair (+) */}
      <div
        ref={crosshairRef}
        className="absolute inset-0 flex items-center justify-center"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          className="overflow-visible"
        >
          <rect x="8.25" y="1" width="1.5" height="5" fill="#F8FAFC" fillOpacity="0.85" />
          <rect x="8.25" y="12" width="1.5" height="5" fill="#F8FAFC" fillOpacity="0.85" />
          <rect x="1" y="8.25" width="5" height="1.5" fill="#F8FAFC" fillOpacity="0.85" />
          <rect x="12" y="8.25" width="5" height="1.5" fill="#F8FAFC" fillOpacity="0.85" />
          <rect x="8" y="8" width="2" height="2" fill="#10B981" />
        </svg>
      </div>

      {/* Interactive voxel corner brackets */}
      <div
        ref={cornersRef}
        className="absolute inset-0 flex items-center justify-center text-[#F8FAFC]"
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 28 28"
          fill="none"
        >
          <path d="M2 8V2H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          <path d="M20 2H26V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          <path d="M26 20V26H20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          <path d="M8 26H2V20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
        </svg>
      </div>

      {/* Craft diamond / pickaxe voxel reticle */}
      <div
        ref={craftRef}
        className="absolute inset-0 flex items-center justify-center"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
        >
          <rect x="8" y="2" width="4" height="2" fill="#38BDF8" />
          <rect x="6" y="4" width="2" height="2" fill="#38BDF8" />
          <rect x="12" y="4" width="2" height="2" fill="#7DD3FC" />
          <rect x="10" y="6" width="2" height="2" fill="#E0F2FE" />
          <rect x="8" y="8" width="2" height="2" fill="#F59E0B" />
          <rect x="6" y="10" width="2" height="2" fill="#D97706" />
          <rect x="4" y="12" width="2" height="2" fill="#B45309" />
          <rect x="2" y="14" width="2" height="2" fill="#92400E" />
        </svg>
      </div>
    </div>
  );
}

export default MagneticCursor;
