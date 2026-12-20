import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { CRAFTING_INGREDIENTS } from '@/data/launcherData';
import type { CraftingIngredient } from '@/types/elytra';
import { VoxelIcon } from './VoxelIcon';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export interface CraftingMatrixProps {
  ingredients?: CraftingIngredient[];
  selectedId?: string;
  defaultSelectedId?: string;
  onSelectIngredient?: (ingredient: CraftingIngredient) => void;
  onHoverSound?: (index?: number) => void;
  onCraftSound?: () => void;
  className?: string;
}

const CORNER_TICKS = [
  'top-0 left-0 border-t-2 border-l-2',
  'top-0 right-0 border-t-2 border-r-2',
  'bottom-0 left-0 border-b-2 border-l-2',
  'bottom-0 right-0 border-b-2 border-r-2',
] as const;

/**
 * Interactive 3x3 Minecraft Crafting Table matrix with tactile slot bezels,
 * full keyboard arrow navigation, and a live Elytra subsystem output inspector.
 */
export function CraftingMatrix({
  ingredients = CRAFTING_INGREDIENTS,
  selectedId,
  defaultSelectedId,
  onSelectIngredient,
  onHoverSound,
  onCraftSound,
  className = '',
}: CraftingMatrixProps) {
  const slots = ingredients.slice(0, 9);
  const initialId = defaultSelectedId ?? slots[0]?.id ?? '';
  const [internalId, setInternalId] = useState<string>(initialId);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);
  const quiverRef = useRef<HTMLDivElement | null>(null);
  const sparkRef = useRef<HTMLDivElement | null>(null);
  const hitGlowRef = useRef<HTMLDivElement | null>(null);
  const bridgeBeamRef = useRef<HTMLSpanElement | null>(null);
  const bridgeNodeARef = useRef<HTMLSpanElement | null>(null);
  const bridgeNodeBRef = useRef<HTMLSpanElement | null>(null);
  const outputSlotRef = useRef<HTMLDivElement | null>(null);
  const prevActiveIdRef = useRef<string | null>(null);

  useGSAP(
    () => {
      const matrix = matrixRef.current;
      const arrow = arrowRef.current;
      const quiver = quiverRef.current;
      const spark = sparkRef.current;
      const hitGlow = hitGlowRef.current;

      if (!matrix || !arrow || !quiver || !spark || !hitGlow) {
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
            gsap.set(arrow, { x: 0, y: 0, autoAlpha: 1 });
            gsap.set(quiver, { rotation: 0 });
            gsap.set(spark, { autoAlpha: 0, scale: 0.6 });
            gsap.set(matrix, { x: 0, rotation: 0 });
            gsap.set(hitGlow, { autoAlpha: 0 });
            return;
          }

          gsap.set(arrow, { x: -180, y: -130, autoAlpha: 0 });
          gsap.set(quiver, { rotation: 0 });
          gsap.set(spark, { autoAlpha: 0, scale: 0.4 });
          gsap.set(matrix, { x: 0, rotation: 0 });
          gsap.set(hitGlow, { autoAlpha: 0 });

          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: matrix,
              start: 'top 78%',
              once: true,
            },
          });

          timeline
            .to(arrow, {
              x: 0,
              y: 0,
              autoAlpha: 1,
              duration: 0.38,
              ease: 'power3.in',
            })
            .addLabel('impact')
            .fromTo(
              spark,
              { autoAlpha: 0, scale: 0.4 },
              {
                autoAlpha: 1,
                scale: 1.15,
                duration: 0.07,
                ease: 'power2.out',
              },
              'impact',
            )
            .to(
              spark,
              {
                autoAlpha: 0,
                scale: 1.55,
                duration: 0.24,
                ease: 'power2.out',
              },
              'impact+=0.07',
            )
            .to(
              quiver,
              {
                keyframes: [
                  { rotation: -3, duration: 0.045, ease: 'power2.out' },
                  { rotation: 3, duration: 0.06, ease: 'sine.inOut' },
                  { rotation: -1.8, duration: 0.055, ease: 'sine.inOut' },
                  { rotation: 0.8, duration: 0.05, ease: 'sine.inOut' },
                  { rotation: 0, duration: 0.065, ease: 'power2.out' },
                ],
              },
              'impact',
            )
            .to(
              matrix,
              {
                keyframes: [
                  { x: -7, rotation: -0.6, duration: 0.06, ease: 'power2.out' },
                  { x: 6, rotation: 0.45, duration: 0.08, ease: 'sine.inOut' },
                  { x: -4, rotation: -0.25, duration: 0.08, ease: 'sine.inOut' },
                  { x: 2, rotation: 0, duration: 0.07, ease: 'sine.inOut' },
                  { x: 0, rotation: 0, duration: 0.07, ease: 'power2.out' },
                ],
              },
              'impact',
            )
            .fromTo(
              hitGlow,
              { autoAlpha: 0.92 },
              {
                autoAlpha: 0,
                duration: 0.24,
                ease: 'power3.out',
                immediateRender: false,
              },
              'impact',
            );
        },
      );

      return () => {
        mm.revert();
      };
    },
    { scope: matrixRef },
  );

  const activeId = selectedId ?? internalId;
  const activeItem = slots.find((item) => item.id === activeId) ?? slots[0];

  useEffect(() => {
    if (!activeItem) return;
    if (prevActiveIdRef.current === null) {
      prevActiveIdRef.current = activeItem.id;
      return;
    }
    if (prevActiveIdRef.current === activeItem.id) {
      return;
    }
    prevActiveIdRef.current = activeItem.id;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const beam = bridgeBeamRef.current;
    const nodeA = bridgeNodeARef.current;
    const nodeB = bridgeNodeBRef.current;
    const outputSlot = outputSlotRef.current;

    if (beam) {
      gsap.killTweensOf(beam);
      gsap.fromTo(
        beam,
        { xPercent: -120, opacity: 0 },
        {
          xPercent: 140,
          opacity: 1,
          duration: 0.36,
          ease: 'power2.out',
          onComplete: () => {
            gsap.set(beam, { opacity: 0 });
          },
        },
      );
    }

    if (nodeA && nodeB) {
      gsap.killTweensOf([nodeA, nodeB]);
      gsap.fromTo(
        [nodeA, nodeB],
        { scale: 1, opacity: 0.65 },
        {
          scale: 1.55,
          opacity: 1,
          duration: 0.14,
          stagger: 0.05,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
        },
      );
    }

    if (outputSlot) {
      gsap.killTweensOf(outputSlot);
      gsap.fromTo(
        outputSlot,
        { scale: 0.9 },
        {
          scale: 1,
          duration: 0.28,
          ease: 'back.out(2)',
        },
      );
    }
  }, [activeItem?.id]);

  if (!activeItem) {
    return null;
  }

  const activateSlot = (
    item: CraftingIngredient,
    index: number,
    trigger: 'hover' | 'focus' | 'click',
  ) => {
    const changed = item.id !== activeItem.id;
    if (selectedId === undefined) {
      setInternalId(item.id);
    }

    if (trigger === 'click') {
      onCraftSound?.();
      onSelectIngredient?.(item);
      return;
    }

    if (changed) {
      onHoverSound?.(index);
      onSelectIngredient?.(item);
    }
  };

  const handleSlotKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const colCount = 3;
    let nextIndex: number | null = null;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % slots.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + slots.length) % slots.length;
        break;
      case 'ArrowDown':
        nextIndex = (index + colCount) % slots.length;
        break;
      case 'ArrowUp':
        nextIndex = (index - colCount + slots.length) % slots.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = slots.length - 1;
        break;
      default:
        return;
    }

    if (nextIndex !== null && slots[nextIndex]) {
      event.preventDefault();
      slotRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={matrixRef}
      className={[
        'voxel-bevel relative rounded-[6px] border border-white/15 bg-[#0C0E14] p-4 sm:p-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Minecraft crimson damage flash overlay on arrow impact */}
      <div
        ref={hitGlowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 rounded-[6px] border border-red-500/80 opacity-0"
        style={{
          backgroundColor: 'rgba(239, 68, 68, 0.42)',
          boxShadow: '0 0 36px rgba(239, 68, 68, 0.65), inset 0 0 24px rgba(239, 68, 68, 0.45)',
        }}
      />

      {/* Embedded Minecraft Arrow hitting the left bezel diagonally */}
      <div
        ref={arrowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 sm:-left-20 top-7 sm:top-9 z-20 h-12 w-24 sm:h-14 sm:w-32 select-none"
      >
        <div className="h-full w-full origin-right rotate-[34deg]">
          <div ref={quiverRef} className="h-full w-full origin-right">
            <svg
              viewBox="0 0 36 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              focusable="false"
              className="h-full w-full drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]"
            >
              <g shapeRendering="crispEdges">
                {/* Fuller feather fletching trailing diagonally */}
                <rect x="0" y="3" width="2" height="1" fill="#F8FAFC" />
                <rect x="1" y="4" width="4" height="1" fill="#F8FAFC" />
                <rect x="6" y="4" width="2" height="1" fill="#E2E8F0" />
                <rect x="2" y="5" width="5" height="1" fill="#E2E8F0" />
                <rect x="3" y="6" width="5" height="1" fill="#CBD5E1" />
                <rect x="2" y="7" width="2" height="1" fill="#94A3B8" />
                <rect x="2" y="8" width="2" height="1" fill="#64748B" />
                <rect x="3" y="9" width="5" height="1" fill="#CBD5E1" />
                <rect x="2" y="10" width="5" height="1" fill="#CBD5E1" />
                <rect x="1" y="11" width="4" height="1" fill="#94A3B8" />
                <rect x="6" y="11" width="2" height="1" fill="#94A3B8" />
                <rect x="0" y="12" width="2" height="1" fill="#94A3B8" />

                {/* Extended oak wood shaft */}
                <rect x="4" y="7" width="24" height="1" fill="#B45309" />
                <rect x="4" y="8" width="24" height="1" fill="#78350F" />
                <rect x="9" y="7" width="3" height="1" fill="#92400E" />
                <rect x="16" y="7" width="2" height="1" fill="#92400E" />
                <rect x="23" y="7" width="3" height="1" fill="#92400E" />
                <rect x="12" y="8" width="4" height="1" fill="#92400E" />
                <rect x="20" y="8" width="3" height="1" fill="#92400E" />

                {/* Flint / dark-iron arrowhead embedded into the left bezel */}
                <rect x="27" y="4" width="2" height="1" fill="#E2E8F0" />
                <rect x="28" y="5" width="3" height="1" fill="#CBD5E1" />
                <rect x="29" y="6" width="4" height="1" fill="#CBD5E1" />
                <rect x="28" y="7" width="1" height="2" fill="#475569" />
                <rect x="29" y="7" width="7" height="1" fill="#E2E8F0" />
                <rect x="29" y="8" width="7" height="1" fill="#94A3B8" />
                <rect x="29" y="9" width="4" height="1" fill="#94A3B8" />
                <rect x="28" y="10" width="3" height="1" fill="#64748B" />
                <rect x="27" y="11" width="2" height="1" fill="#64748B" />
              </g>
            </svg>
          </div>
        </div>
      </div>

      {/* Subtle lime/flint spark flash at the bezel impact point */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 sm:-left-20 top-7 sm:top-9 z-20 h-12 w-24 sm:h-14 sm:w-32 select-none"
      >
        <div
          ref={sparkRef}
          className="absolute right-0.5 top-1/2 h-5 w-5 -translate-y-1/2"
        >
          <svg
            viewBox="0 0 12 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            focusable="false"
            className="h-full w-full"
          >
            <g shapeRendering="crispEdges">
              <rect x="5" y="1" width="1" height="2" fill="#A3E635" />
              <rect x="2" y="3" width="1" height="1" fill="#CBD5E1" />
              <rect x="8" y="3" width="1" height="1" fill="#A3E635" />
              <rect x="1" y="5" width="2" height="1" fill="#CBD5E1" />
              <rect x="5" y="5" width="2" height="2" fill="#A3E635" />
              <rect x="2" y="8" width="1" height="1" fill="#A3E635" />
              <rect x="8" y="8" width="1" height="1" fill="#94A3B8" />
              <rect x="5" y="9" width="1" height="2" fill="#CBD5E1" />
            </g>
          </svg>
        </div>
      </div>
      {/* Crisp pixel corner ticks */}
      {CORNER_TICKS.map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`pointer-events-none absolute h-2.5 w-2.5 border-[#A3E635]/60 ${pos}`}
        />
      ))}

      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[auto_auto_1fr]">
        {/* 3x3 Recessed Slot Bay */}
        <div
          data-craft-grid-bay
          className="relative rounded-[2px] border border-white/15 bg-[#090B10] p-3 will-change-transform sm:p-4"
          style={{
            boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.85), inset 0 -1px 0 rgba(255,255,255,0.06)',
          }}
        >
          <div
            role="grid"
            aria-label="Elytra subsystem crafting grid"
            className="grid grid-cols-3 gap-2 sm:gap-2.5"
          >
            {slots.map((item, index) => {
              const isSelected = item.id === activeItem.id;

              return (
                <div key={item.id} role="gridcell" className="contents">
                  <button
                    ref={(el) => {
                      slotRefs.current[index] = el;
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${item.name}: ${item.subsystem}`}
                    onMouseEnter={() => activateSlot(item, index, 'hover')}
                    onFocus={() => activateSlot(item, index, 'focus')}
                    onClick={() => activateSlot(item, index, 'click')}
                    onKeyDown={(event) => handleSlotKeyDown(event, index)}
                    className={[
                      'group relative flex min-h-[56px] min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-[2px] border p-2 transition-[transform,border-color,background-color,box-shadow] duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                      'sm:h-[76px] sm:w-[76px]',
                      'focus-visible:outline-2 focus-visible:outline-[#A3E635] focus-visible:outline-offset-2',
                      'hover:scale-[1.03] active:scale-[0.95] active:translate-y-[1px] motion-reduce:transform-none',
                      isSelected
                        ? 'border-[#A3E635] bg-[#131F1B] shadow-[0_0_20px_-4px_rgba(16,185,129,0.55)] -translate-y-0.5 motion-reduce:translate-y-0'
                        : 'border-white/12 bg-[#121622] hover:border-white/30 hover:bg-[#181E2E]',
                    ].join(' ')}
                    style={{
                      boxShadow: isSelected
                        ? '0 0 20px -4px rgba(16,185,129,0.55), inset 0 1px 0 rgba(163,230,53,0.35), inset 0 -2px 0 rgba(0,0,0,0.65)'
                        : 'inset 0 2px 4px rgba(0,0,0,0.7), inset 0 -1px 0 rgba(255,255,255,0.08)',
                    }}
                  >
                    {/* Subtle glow accent border pulse on active slot */}
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-px rounded-[2px] border border-[#A3E635]/65 animate-pulse motion-reduce:animate-none"
                      />
                    )}

                    {/* Slot coordinate index */}
                    <span
                      className={`pointer-events-none absolute top-1 left-1.5 font-mono text-[10px] leading-none ${
                        isSelected ? 'text-[#A3E635]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {index + 1}
                    </span>

                    <VoxelIcon
                      name={item.material}
                      size={28}
                      className="transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none"
                    />

                    {/* Crisp pixel corner ticks on active slot */}
                    {isSelected && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0.5 left-0.5 h-1.5 w-1.5 border-t border-l border-[#A3E635]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-0.5 bottom-0.5 h-1.5 w-1.5 border-r border-b border-[#10B981]"
                        />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Crafting Output Arrow Bridge */}
        <div
          aria-hidden="true"
          className="flex items-center justify-center lg:flex-col"
        >
          <div className="relative flex items-center gap-1.5 overflow-hidden rounded-[2px] border border-white/15 bg-[#090B10] px-3 py-2">
            {/* Animated energy pulse beam triggered when switching ingredients */}
            <span
              ref={bridgeBeamRef}
              className="pointer-events-none absolute inset-y-0 left-0 w-10 opacity-0 bg-gradient-to-r from-transparent via-[#A3E635]/55 to-transparent motion-reduce:hidden"
            />
            <span ref={bridgeNodeARef} className="relative z-10 h-1.5 w-1.5 bg-[#A3E635]" />
            <span ref={bridgeNodeBRef} className="relative z-10 h-1.5 w-1.5 bg-[#10B981]" />
            <svg
              width="20"
              height="20"
              viewBox="0 0 16 16"
              fill="none"
              className="relative z-10 rotate-90 lg:rotate-0"
            >
              <g shapeRendering="crispEdges">
                <rect x="2" y="7" width="8" height="2" fill="#CBD5E1" />
                <rect x="8" y="5" width="2" height="6" fill="#F8FAFC" />
                <rect x="10" y="6" width="2" height="4" fill="#A3E635" />
                <rect x="12" y="7" width="2" height="2" fill="#10B981" />
              </g>
            </svg>
          </div>
        </div>

        {/* Clean Recessed Output Frame */}
        <div
          data-crafting-output
          aria-live="polite"
          className="relative flex h-full flex-col justify-center gap-4 rounded-[2px] border border-white/15 bg-[#090B10] p-4 will-change-transform sm:p-6"
          style={{
            boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.85), inset 0 -1px 0 rgba(255,255,255,0.06)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Crafted Output Slot */}
              <div
                ref={outputSlotRef}
                className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-[2px] border-2 border-[#A3E635] bg-[#06070B] shadow-[0_0_24px_-4px_rgba(16,185,129,0.5)]"
                style={{
                  boxShadow:
                    '0 0 24px -4px rgba(16, 185, 129, 0.5), inset 0 2px 6px rgba(0, 0, 0, 0.8), inset 0 -1px 0 rgba(163, 230, 53, 0.25)',
                }}
              >
                <VoxelIcon name={activeItem.material} size={36} />
              </div>

              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold tracking-[0.08em] text-[#A3E635] uppercase">
                  {activeItem.name}
                </p>
                <h3 className="mt-1 text-xl font-bold tracking-[-0.02em] text-[#F8FAFC] sm:text-2xl">
                  {activeItem.subsystem}
                </h3>
              </div>
            </div>

            <span className="inline-flex items-center rounded-[2px] border border-[#10B981]/45 bg-[#10B981]/12 px-3 py-1.5 font-mono text-xs font-semibold text-[#A3E635]">
              {activeItem.metric}
            </span>
          </div>

          <p className="max-w-[66ch] text-base leading-[1.55] text-[#CBD5E1]">
            {activeItem.summary}
          </p>
        </div>
      </div>
    </div>
  );
}
