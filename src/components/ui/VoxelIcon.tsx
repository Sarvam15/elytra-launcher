import type { SVGProps } from 'react';
import type { CraftingIngredient, HotbarSlot } from '@/types/elytra';

export type HotbarIconKey = HotbarSlot['iconKey'];
export type CraftingMaterialKey = CraftingIngredient['material'];
export type VoxelIconName = HotbarIconKey | CraftingMaterialKey;

export interface VoxelIconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: VoxelIconName;
  size?: number;
  muted?: boolean;
}

/**
 * Pixel-crisp geometric voxel SVG icon set for hotbar navigation and crafting materials.
 * Uses a 16x16 coordinate grid with faceted top/left/right shading for tactile depth.
 */
export function VoxelIcon({
  name,
  size = 24,
  muted = false,
  className = '',
  'aria-hidden': ariaHidden = true,
  ...rest
}: VoxelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
      focusable="false"
      className={`shrink-0 select-none ${className}`}
      {...rest}
    >
      {renderIconGeometry(name, muted)}
    </svg>
  );
}

function renderIconGeometry(name: VoxelIconName, muted: boolean) {
  switch (name) {
    case 'elytra':
      return (
        <g shapeRendering="crispEdges">
          {/* Left wing */}
          <path d="M2 4H6V6H7V11H5V13H3V10H2V4Z" fill="#64748B" />
          <path d="M2 4H6V5H3V10H2V4Z" fill="#CBD5E1" />
          <rect x="3" y="6" width="2" height="4" fill="#94A3B8" />
          {/* Right wing */}
          <path d="M10 4H14V10H13V13H11V11H9V6H10V4Z" fill="#475569" />
          <path d="M10 4H14V5H10V4Z" fill="#CBD5E1" />
          <rect x="11" y="6" width="2" height="4" fill="#94A3B8" />
          {/* Center emerald crest */}
          <rect x="7" y="3" width="2" height="8" fill="#10B981" />
          <rect x="7" y="3" width="2" height="2" fill="#34D399" />
          <rect x="7" y="9" width="2" height="2" fill="#059669" />
        </g>
      );

    case 'cloud':
      return (
        <g shapeRendering="crispEdges">
          <rect x="5" y="4" width="5" height="2" fill="#F8FAFC" />
          <rect x="3" y="6" width="10" height="4" fill="#E2E8F0" />
          <rect x="2" y="8" width="12" height="3" fill="#CBD5E1" />
          <rect x="2" y="10" width="12" height="2" fill="#94A3B8" />
          <rect x="5" y="5" width="4" height="1" fill="#FFFFFF" />
          <rect x="4" y="7" width="6" height="1" fill="#F8FAFC" />
        </g>
      );

    case 'terminal':
      return (
        <g shapeRendering="crispEdges">
          <rect x="1" y="2" width="14" height="12" fill="#1E2536" />
          <rect x="1" y="2" width="14" height="2" fill="#334155" />
          <rect x="2" y="4" width="12" height="9" fill="#090A0F" />
          {/* Prompt >_ */}
          <rect x="4" y="6" width="1" height="1" fill="#34D399" />
          <rect x="5" y="7" width="1" height="1" fill="#34D399" />
          <rect x="4" y="8" width="1" height="1" fill="#34D399" />
          <rect x="7" y="9" width="4" height="1" fill="#38BDF8" />
          {/* Title bar dots */}
          <rect x="3" y="2" width="1" height="1" fill="#EF4444" />
          <rect x="5" y="2" width="1" height="1" fill="#F59E0B" />
          <rect x="7" y="2" width="1" height="1" fill="#10B981" />
        </g>
      );

    case 'crafting':
      return (
        <g shapeRendering="crispEdges">
          {/* Oak frame */}
          <rect x="2" y="2" width="12" height="12" fill="#78492A" />
          <rect x="2" y="2" width="12" height="2" fill="#B47846" />
          <rect x="3" y="4" width="10" height="9" fill="#5A341C" />
          {/* 3x3 crafting grid top face */}
          <rect x="4" y="4" width="2" height="2" fill="#D9A066" />
          <rect x="7" y="4" width="2" height="2" fill="#E6B88A" />
          <rect x="10" y="4" width="2" height="2" fill="#D9A066" />
          <rect x="4" y="7" width="2" height="2" fill="#E6B88A" />
          <rect x="7" y="7" width="2" height="2" fill="#10B981" />
          <rect x="10" y="7" width="2" height="2" fill="#E6B88A" />
          <rect x="4" y="10" width="2" height="2" fill="#D9A066" />
          <rect x="7" y="10" width="2" height="2" fill="#E6B88A" />
          <rect x="10" y="10" width="2" height="2" fill="#D9A066" />
        </g>
      );

    case 'enchant':
      return (
        <g shapeRendering="crispEdges">
          {/* Book cover */}
          <rect x="3" y="3" width="10" height="10" fill="#7E22CE" />
          <rect x="2" y="4" width="2" height="9" fill="#581C87" />
          <rect x="4" y="2" width="9" height="2" fill="#C084FC" />
          {/* Pages */}
          <rect x="4" y="4" width="8" height="8" fill="#F8FAFC" />
          <rect x="5" y="5" width="6" height="6" fill="#E9D5FF" />
          {/* Enchantment ribbon & glint */}
          <rect x="7" y="4" width="2" height="9" fill="#A855F7" />
          <rect x="11" y="1" width="1" height="3" fill="#38BDF8" />
          <rect x="10" y="2" width="3" height="1" fill="#38BDF8" />
        </g>
      );

    case 'audio':
      return (
        <g shapeRendering="crispEdges">
          {/* Speaker cone */}
          <rect x="2" y="6" width="3" height="4" fill="#CBD5E1" />
          <rect x="5" y="4" width="2" height="8" fill="#94A3B8" />
          <rect x="7" y="3" width="2" height="10" fill="#F8FAFC" />
          {muted ? (
            <>
              <rect x="11" y="6" width="1" height="1" fill="#EF4444" />
              <rect x="13" y="6" width="1" height="1" fill="#EF4444" />
              <rect x="12" y="7" width="1" height="2" fill="#EF4444" />
              <rect x="11" y="9" width="1" height="1" fill="#EF4444" />
              <rect x="13" y="9" width="1" height="1" fill="#EF4444" />
            </>
          ) : (
            <>
              <rect x="11" y="6" width="1" height="4" fill="#34D399" />
              <rect x="13" y="4" width="1" height="8" fill="#10B981" />
            </>
          )}
        </g>
      );

    case 'download':
      return (
        <g shapeRendering="crispEdges">
          {/* Down arrow voxel */}
          <rect x="7" y="2" width="2" height="6" fill="#34D399" />
          <rect x="5" y="6" width="6" height="2" fill="#10B981" />
          <rect x="6" y="8" width="4" height="1" fill="#10B981" />
          <rect x="7" y="9" width="2" height="1" fill="#059669" />
          {/* Tray */}
          <rect x="2" y="10" width="2" height="4" fill="#CBD5E1" />
          <rect x="12" y="10" width="2" height="4" fill="#94A3B8" />
          <rect x="2" y="12" width="12" height="2" fill="#E2E8F0" />
        </g>
      );

    case 'emerald':
      return (
        <g shapeRendering="crispEdges">
          <rect x="5" y="2" width="6" height="12" fill="#059669" />
          <rect x="3" y="4" width="10" height="8" fill="#10B981" />
          <rect x="5" y="4" width="6" height="8" fill="#34D399" />
          <rect x="5" y="4" width="3" height="4" fill="#A7F3D0" />
          <rect x="8" y="8" width="3" height="4" fill="#047857" />
        </g>
      );

    case 'diamond':
      return (
        <g shapeRendering="crispEdges">
          <rect x="4" y="3" width="8" height="2" fill="#BAE6FD" />
          <rect x="2" y="5" width="12" height="4" fill="#38BDF8" />
          <rect x="4" y="9" width="8" height="3" fill="#0284C7" />
          <rect x="6" y="12" width="4" height="2" fill="#0369A1" />
          <rect x="4" y="5" width="4" height="3" fill="#E0F2FE" />
          <rect x="8" y="5" width="4" height="4" fill="#0EA5E9" />
        </g>
      );

    case 'redstone':
      return (
        <g shapeRendering="crispEdges">
          <rect x="6" y="2" width="4" height="2" fill="#FCA5A5" />
          <rect x="4" y="4" width="8" height="8" fill="#EF4444" />
          <rect x="2" y="6" width="12" height="4" fill="#DC2626" />
          <rect x="5" y="5" width="3" height="3" fill="#FECACA" />
          <rect x="8" y="8" width="3" height="3" fill="#991B1B" />
          <rect x="6" y="12" width="4" height="2" fill="#B91C1C" />
        </g>
      );

    case 'amethyst':
      return (
        <g shapeRendering="crispEdges">
          <rect x="7" y="1" width="2" height="3" fill="#E9D5FF" />
          <rect x="5" y="4" width="6" height="4" fill="#C084FC" />
          <rect x="3" y="7" width="10" height="5" fill="#A855F7" />
          <rect x="4" y="12" width="8" height="2" fill="#7E22CE" />
          <rect x="5" y="5" width="2" height="5" fill="#F3E8FF" />
          <rect x="9" y="8" width="3" height="4" fill="#6B21A8" />
        </g>
      );

    case 'gold':
      return (
        <g shapeRendering="crispEdges">
          {/* Isometric gold ingot */}
          <rect x="4" y="4" width="8" height="2" fill="#FDE68A" />
          <rect x="3" y="6" width="10" height="4" fill="#F59E0B" />
          <rect x="2" y="9" width="12" height="3" fill="#D97706" />
          <rect x="4" y="6" width="5" height="2" fill="#FBBF24" />
          <rect x="9" y="9" width="4" height="2" fill="#B45309" />
        </g>
      );

    case 'obsidian':
      return (
        <g shapeRendering="crispEdges">
          <rect x="2" y="2" width="12" height="12" fill="#1E1B2E" />
          <rect x="2" y="2" width="12" height="2" fill="#3B2D5E" />
          <rect x="2" y="12" width="12" height="2" fill="#090710" />
          {/* Crying obsidian veins */}
          <rect x="4" y="5" width="2" height="3" fill="#A855F7" />
          <rect x="9" y="4" width="3" height="2" fill="#7E22CE" />
          <rect x="7" y="8" width="4" height="2" fill="#C084FC" />
          <rect x="4" y="10" width="2" height="2" fill="#6B21A8" />
        </g>
      );

    case 'quartz':
      return (
        <g shapeRendering="crispEdges">
          <rect x="6" y="2" width="4" height="12" fill="#E2E8F0" />
          <rect x="4" y="4" width="8" height="8" fill="#F8FAFC" />
          <rect x="5" y="4" width="3" height="6" fill="#FFFFFF" />
          <rect x="8" y="6" width="4" height="5" fill="#CBD5E1" />
          <rect x="6" y="11" width="4" height="2" fill="#94A3B8" />
        </g>
      );

    case 'ender':
      return (
        <g shapeRendering="crispEdges">
          <rect x="4" y="2" width="8" height="12" fill="#0F766E" />
          <rect x="2" y="4" width="12" height="8" fill="#14B8A6" />
          <rect x="4" y="4" width="8" height="8" fill="#2DD4BF" />
          {/* Slit pupil */}
          <rect x="7" y="4" width="2" height="8" fill="#090A0F" />
          <rect x="6" y="6" width="1" height="4" fill="#042F2E" />
          <rect x="9" y="6" width="1" height="4" fill="#042F2E" />
          <rect x="5" y="4" width="2" height="2" fill="#CCFBF1" />
        </g>
      );

    case 'blaze':
      return (
        <g shapeRendering="crispEdges">
          <rect x="7" y="2" width="2" height="12" fill="#F59E0B" />
          <rect x="6" y="3" width="4" height="10" fill="#FBBF24" />
          <rect x="7" y="4" width="2" height="8" fill="#FEF3C7" />
          {/* Orbiting blaze rods */}
          <rect x="3" y="4" width="2" height="5" fill="#EA580C" />
          <rect x="11" y="7" width="2" height="5" fill="#EA580C" />
          <rect x="3" y="4" width="2" height="2" fill="#FDBA74" />
          <rect x="11" y="7" width="2" height="2" fill="#FDBA74" />
        </g>
      );
  }
}
