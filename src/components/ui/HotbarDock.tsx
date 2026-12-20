import { useCallback, useEffect, useRef, useState } from 'react';
import { useSound } from '@/audio/SoundProvider';
import { HOTBAR_SLOTS } from '@/data/launcherData';
import type { HotbarSlot } from '@/types/elytra';
import { VoxelIcon } from './VoxelIcon';

export interface HotbarDockProps {
  slots?: HotbarSlot[];
  activeSlot: number;
  audioEnabled: boolean;
  visible?: boolean;
  onSelectSlot: (slot: HotbarSlot) => void;
  className?: string;
}

/**
 * Pinned 9-slot Minecraft Hotbar Navigation Dock with obsidian glass surface,
 * keys 1-9 global keyboard shortcuts, floating tooltips, flash pop feedback, and WebAudio cues.
 */
export function HotbarDock({
  slots = HOTBAR_SLOTS,
  activeSlot,
  audioEnabled,
  visible = true,
  onSelectSlot,
  className = '',
}: HotbarDockProps) {
  const sound = useSound();
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [flashingSlot, setFlashingSlot] = useState<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerSlot = useCallback(
    (slotItem: HotbarSlot) => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      setFlashingSlot(slotItem.slot);
      flashTimerRef.current = window.setTimeout(() => {
        setFlashingSlot((curr) => (curr === slotItem.slot ? null : curr));
      }, 240);

      sound.playSelect(slotItem.slot - 5);
      onSelectSlot(slotItem);
    },
    [onSelectSlot, sound],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (!/^[1-9]$/.test(event.key)) return;

      const numericSlot = Number(event.key);
      const matched = slots.find((item) => item.slot === numericSlot);
      if (!matched) return;

      event.preventDefault();
      triggerSlot(matched);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [slots, triggerSlot]);

  return (
    <div
      aria-hidden={!visible}
      className={[
        'pointer-events-none fixed inset-x-0 bottom-3 z-[70] flex justify-center px-2 sm:bottom-4 sm:px-4',
        'transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <nav
        aria-label="Hotbar quick navigation (press keys 1 to 9)"
        className={[
          'relative flex max-w-full items-center gap-[2px] rounded-[16px] border border-white/15 bg-[#090B11]/88 p-1.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_20px_50px_-12px_rgba(0,0,0,0.85)] sm:gap-1.5 sm:p-2',
          visible ? 'pointer-events-auto' : 'pointer-events-none',
        ].join(' ')}
      >
        {slots.slice(0, 9).map((slotItem) => {
          const isAudioToggle = slotItem.iconKey === 'audio';
          const isActive = isAudioToggle ? false : slotItem.slot === activeSlot;
          const isFlashing = flashingSlot === slotItem.slot;
          const isTooltipVisible = visible && hoveredSlot === slotItem.slot;

          const tooltipAlignClass =
            slotItem.slot <= 2
              ? 'left-0'
              : slotItem.slot >= 8
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2';

          const statusLabel = isAudioToggle
            ? `${slotItem.label} (${audioEnabled ? 'On' : 'Muted'})`
            : `${slotItem.label} · Key ${slotItem.slot}`;

          return (
            <div key={slotItem.id} className="relative flex items-center">
              {/* Floating Label Tooltip on Hover / Focus */}
              <div
                role="tooltip"
                aria-hidden={!isTooltipVisible}
                className={[
                  'pointer-events-none absolute bottom-full mb-3 whitespace-nowrap rounded-[8px] border border-white/15 bg-[#090B11]/95 px-3 py-1.5 shadow-xl transition-[opacity,transform] duration-150 motion-reduce:transition-none',
                  tooltipAlignClass,
                  isTooltipVisible
                    ? 'translate-y-0 opacity-100'
                    : 'translate-y-1 opacity-0',
                ].join(' ')}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-[4px] bg-[#141925] px-1 font-mono text-[11px] text-[#A3E635]">
                    {slotItem.slot}
                  </span>
                  <span>
                    {isAudioToggle
                      ? `${slotItem.label}: ${audioEnabled ? 'ON' : 'MUTED'}`
                      : slotItem.label}
                  </span>
                </span>
              </div>

              <button
                type="button"
                tabIndex={visible ? undefined : -1}
                aria-label={statusLabel}
                aria-current={isActive ? 'location' : undefined}
                aria-pressed={isAudioToggle ? audioEnabled : undefined}
                onMouseEnter={() => {
                  setHoveredSlot(slotItem.slot);
                  sound.playHover(slotItem.slot - 4);
                }}
                onMouseLeave={() =>
                  setHoveredSlot((curr) => (curr === slotItem.slot ? null : curr))
                }
                onFocus={() => setHoveredSlot(slotItem.slot)}
                onBlur={() =>
                  setHoveredSlot((curr) => (curr === slotItem.slot ? null : curr))
                }
                onClick={() => triggerSlot(slotItem)}
                className={[
                  'group relative flex h-[44px] w-[36px] cursor-pointer items-center justify-center rounded-[8px] border transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  'sm:h-[48px] sm:w-[48px] md:h-[52px] md:w-[52px]',
                  'focus-visible:outline-2 focus-visible:outline-[#A3E635] focus-visible:outline-offset-2',
                  'active:scale-[0.94] active:translate-y-[2px] motion-reduce:transform-none',
                  isFlashing
                    ? 'scale-110 -translate-y-1.5 border-[#A3E635] bg-[#192420] shadow-[0_0_24px_rgba(163,230,53,0.55)] motion-reduce:transform-none'
                    : isActive
                      ? '-translate-y-1 border-[#A3E635]/80 bg-gradient-to-b from-[#A3E635]/20 via-[#10141F]/95 to-[#10B981]/25 shadow-[0_0_20px_-2px_rgba(16,185,129,0.5),0_0_12px_-2px_rgba(163,230,53,0.4)] motion-reduce:translate-y-0'
                      : 'border-white/10 bg-[#0D1018]/85 hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#171C29]/90 motion-reduce:transform-none',
                ].join(' ')}
              >
                {/* Keyboard & click flash pop ring */}
                {isFlashing && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-[3px] rounded-[10px] border-2 border-[#A3E635] opacity-90 shadow-[0_0_16px_rgba(163,230,53,0.65)] motion-reduce:hidden"
                  />
                )}

                {/* Raised lime-emerald active selector frame */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-[2px] rounded-[8px] border-2 border-[#A3E635]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                  />
                )}

                {/* Crisp slot index badge 1-9 */}
                <span
                  aria-hidden="true"
                  className={[
                    'pointer-events-none absolute top-0.5 left-1 font-mono text-[10px] leading-none font-bold',
                    isActive ? 'text-[#A3E635]' : 'text-[#94A3B8]',
                  ].join(' ')}
                >
                  {slotItem.slot}
                </span>

                {/* Audio live indicator pip for slot 8 */}
                {isAudioToggle && (
                  <span
                    aria-hidden="true"
                    className={[
                      'pointer-events-none absolute top-1 right-1 h-1.5 w-1.5 rounded-full',
                      audioEnabled ? 'bg-[#34D399]' : 'bg-[#EF4444]',
                    ].join(' ')}
                  />
                )}

                <VoxelIcon
                  name={slotItem.iconKey}
                  size={22}
                  muted={isAudioToggle ? !audioEnabled : false}
                  className="transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none sm:h-6 sm:w-6"
                />
              </button>
            </div>
          );
        })}
      </nav>
    </div>
  );
}
