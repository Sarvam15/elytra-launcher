import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { ModpackItem, RarityTier } from '@/types/elytra';
import { VoxelButton } from './VoxelButton';
import { VoxelIcon } from './VoxelIcon';

export interface ModpackCardProps {
  pack: ModpackItem;
  onHoverSound?: () => void;
  onLaunchPack?: (pack: ModpackItem) => void;
  isLaunching?: boolean;
  className?: string;
}

const RARITY_STYLES: Record<
  RarityTier,
  {
    label: string;
    borderClass: string;
    badgeClass: string;
    accentHex: string;
  }
> = {
  common: {
    label: 'COMMON',
    borderClass: 'border-[#A3E635]/30 hover:border-[#A3E635]/70',
    badgeClass: 'bg-[#090B10] text-[#A3E635] border-[#A3E635]/35',
    accentHex: '#A3E635',
  },
  rare: {
    label: 'RARE',
    borderClass: 'border-[#38BDF8]/35 hover:border-[#38BDF8]/75',
    badgeClass: 'bg-[#090B10] text-[#38BDF8] border-[#38BDF8]/40',
    accentHex: '#38BDF8',
  },
  epic: {
    label: 'EPIC',
    borderClass: 'border-[#F59E0B]/35 hover:border-[#F59E0B]/75',
    badgeClass: 'bg-[#090B10] text-[#F59E0B] border-[#F59E0B]/40',
    accentHex: '#F59E0B',
  },
  mythic: {
    label: 'MYTHIC',
    borderClass: 'border-[#C084FC]/40 hover:border-[#C084FC]/80',
    badgeClass: 'bg-[#090B10] text-[#C084FC] border-[#C084FC]/45',
    accentHex: '#C084FC',
  },
};

const LOADER_LABELS: Record<ModpackItem['loader'], string> = {
  fabric: 'Fabric',
  neoforge: 'NeoForge',
  forge: 'Forge',
  quilt: 'Quilt',
};

/**
 * Enchanted Modpack & Version Card with cursor-tracking 3D tilt (fine pointer & motion-safe),
 * specular foil reflection, rarity border framing, and strict concentric border radii.
 */
export function ModpackCard({
  pack,
  onHoverSound,
  onLaunchPack,
  isLaunching = false,
  className = '',
}: ModpackCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const [canTilt, setCanTilt] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, foilX: 50, foilY: 50, active: false });

  useEffect(() => {
    const pointerQuery = window.matchMedia('(pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCapabilities = () => {
      setCanTilt(pointerQuery.matches && !motionQuery.matches);
    };

    syncCapabilities();
    pointerQuery.addEventListener('change', syncCapabilities);
    motionQuery.addEventListener('change', syncCapabilities);

    return () => {
      pointerQuery.removeEventListener('change', syncCapabilities);
      motionQuery.removeEventListener('change', syncCapabilities);
    };
  }, []);

  const rarity = RARITY_STYLES[pack.rarity];

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const node = cardRef.current;
    if (!node || !canTilt) return;

    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;

    const clampedX = Math.max(0, Math.min(1, relX));
    const clampedY = Math.max(0, Math.min(1, relY));

    const maxTiltDeg = 6;
    const rotateY = (clampedX - 0.5) * 2 * maxTiltDeg;
    const rotateX = (0.5 - clampedY) * 2 * maxTiltDeg;

    setTilt({
      rotateX,
      rotateY,
      foilX: Math.round(clampedX * 100),
      foilY: Math.round(clampedY * 100),
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setIsPressed(false);
    setTilt((prev) => ({
      ...prev,
      rotateX: 0,
      rotateY: 0,
      active: false,
    }));
  };

  return (
    <article
      ref={cardRef}
      data-enchanted="true"
      onMouseEnter={() => onHoverSound?.()}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={[
        'voxel-bevel enchant-glint group relative flex h-full flex-col justify-between gap-4 overflow-hidden rounded-[6px] border bg-[#0C0E14] p-4',
        'transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        !canTilt ? 'active:scale-[0.985] motion-reduce:transform-none' : '',
        rarity.borderClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        transform: canTilt
          ? `perspective(920px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg) scale(${isPressed ? 0.985 : 1})`
          : undefined,
        boxShadow: tilt.active
          ? `0 22px 48px -14px rgba(0, 0, 0, 0.85), 0 0 28px -14px ${rarity.accentHex}55, inset 0 1px 0 rgba(255, 255, 255, 0.18)`
          : undefined,
      }}
    >
      {/* Subtle top-edge border glint highlight on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100 motion-reduce:transition-none"
      />

      {/* Crisp pixel corner glint accents */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-2.5 w-2.5 border-t-2 border-l-2 opacity-65 transition-[opacity,transform] duration-200 group-hover:opacity-100 motion-reduce:transition-none"
        style={{ borderColor: rarity.accentHex }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 h-2 w-2 border-t-2 border-r-2 opacity-0 transition-opacity duration-200 group-hover:opacity-85 motion-reduce:transition-none"
        style={{ borderColor: rarity.accentHex }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b-2 border-l-2 opacity-0 transition-opacity duration-200 group-hover:opacity-85 motion-reduce:transition-none"
        style={{ borderColor: rarity.accentHex }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-2.5 w-2.5 border-r-2 border-b-2 opacity-65 transition-[opacity,transform] duration-200 group-hover:opacity-100 motion-reduce:transition-none"
        style={{ borderColor: rarity.accentHex }}
      />

      {/* Cursor-following ambient spotlight reflection anchored to foilX / foilY */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[6px] transition-opacity duration-200 motion-reduce:hidden"
        style={{
          opacity: tilt.active ? 1 : 0,
          background: `radial-gradient(circle 240px at ${tilt.foilX}% ${tilt.foilY}%, ${rarity.accentHex}24 0%, rgba(248, 250, 252, 0.08) 32%, transparent 72%)`,
        }}
      />

      <div className="relative z-10 flex flex-col gap-4">
        {/* Top Metadata & Rarity Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border bg-[#090B10] transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none"
              style={{ borderColor: `${rarity.accentHex}55` }}
            >
              <VoxelIcon name="enchant" size={24} />
            </div>

            <div>
              <span className="block font-mono text-xs font-medium text-[#CBD5E1]">
                {pack.version} · {LOADER_LABELS[pack.loader]}
              </span>
              <h3 className="mt-0.5 text-xl font-bold tracking-[-0.02em] text-[#F8FAFC]">
                {pack.name}
              </h3>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center rounded-[2px] border px-2.5 py-1 font-mono text-xs font-semibold tracking-[0.06em] ${rarity.badgeClass}`}
          >
            {rarity.label}
          </span>
        </div>

        {/* Author + Tagline (strict 16px body text) */}
        <p className="text-base leading-[1.55] text-[#CBD5E1]">
          {pack.tagline}
        </p>

        {/* Telemetry & Modpack Specs Grid (inner 2px radius concentric to 6px - 4px = 2px) */}
        <div
          className="grid grid-cols-3 gap-2 rounded-[2px] border border-white/12 bg-[#090B10] p-3"
          style={{
            boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.75)',
          }}
        >
          <div>
            <span className="block font-mono text-[11px] text-[#94A3B8] uppercase">
              Perf
            </span>
            <span className="mt-0.5 block font-mono text-sm font-semibold text-[#34D399]">
              {pack.fpsGain}
            </span>
          </div>
          <div>
            <span className="block font-mono text-[11px] text-[#94A3B8] uppercase">
              Mods
            </span>
            <span className="mt-0.5 block font-mono text-sm font-semibold text-[#F8FAFC]">
              {pack.modCount}
            </span>
          </div>
          <div>
            <span className="block font-mono text-[11px] text-[#94A3B8] uppercase">
              Installs
            </span>
            <span className="mt-0.5 block font-mono text-sm font-semibold text-[#F8FAFC]">
              {pack.downloads}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Author & Launch Action */}
      <div className="relative z-10 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
        <span className="font-mono text-xs text-[#CBD5E1]">
          by <strong className="font-semibold text-[#F8FAFC]">{pack.author}</strong>
        </span>

        <VoxelButton
          variant="glass"
          size="md"
          loading={isLaunching}
          onClick={() => onLaunchPack?.(pack)}
          aria-label={`Launch ${pack.name}`}
          className="rounded-[2px]"
          rightIcon={<VoxelIcon name="elytra" size={18} />}
        >
          {isLaunching ? 'Syncing' : 'Launch Pack'}
        </VoxelButton>
      </div>
    </article>
  );
}
