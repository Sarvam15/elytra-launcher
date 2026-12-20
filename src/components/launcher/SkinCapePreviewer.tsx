import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, RefreshCw, Sparkles, User } from 'lucide-react';

export type SkinModelType = 'classic' | 'slim';

export type CapeFinishId =
  | 'emerald-prism'
  | 'amethyst-end'
  | 'redstone-clock'
  | 'skyline-cloud';

export interface CapeFinishOption {
  id: CapeFinishId;
  name: string;
  shortName: string;
  accentHex: string;
  gradient: string;
  wingPattern: string;
  trimHex: string;
}

export const CAPE_FINISHES: CapeFinishOption[] = [
  {
    id: 'emerald-prism',
    name: 'Emerald Prism',
    shortName: 'Emerald',
    accentHex: '#10B981',
    gradient:
      'linear-gradient(155deg, #064E3B 0%, #059669 38%, #34D399 70%, #047857 100%)',
    wingPattern:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 4px, transparent 4px, transparent 10px)',
    trimHex: '#6EE7B7',
  },
  {
    id: 'amethyst-end',
    name: 'Amethyst End',
    shortName: 'Amethyst',
    accentHex: '#A855F7',
    gradient:
      'linear-gradient(155deg, #1E1035 0%, #6B21A8 42%, #C084FC 74%, #4C1D95 100%)',
    wingPattern:
      'repeating-linear-gradient(-45deg, rgba(248,250,252,0.14) 0px, rgba(248,250,252,0.14) 3px, transparent 3px, transparent 9px)',
    trimHex: '#E9D5FF',
  },
  {
    id: 'redstone-clock',
    name: 'Redstone Clock',
    shortName: 'Redstone',
    accentHex: '#EF4444',
    gradient:
      'linear-gradient(155deg, #450A0A 0%, #B91C1C 45%, #F59E0B 82%, #7F1D1D 100%)',
    wingPattern:
      'repeating-linear-gradient(0deg, rgba(254,202,202,0.16) 0px, rgba(254,202,202,0.16) 2px, transparent 2px, transparent 8px)',
    trimHex: '#FCA5A5',
  },
  {
    id: 'skyline-cloud',
    name: 'Skyline Cloud',
    shortName: 'Skyline',
    accentHex: '#38BDF8',
    gradient:
      'linear-gradient(155deg, #0C4A6E 0%, #0284C7 40%, #BAE6FD 76%, #0369A1 100%)',
    wingPattern:
      'repeating-linear-gradient(90deg, rgba(248,250,252,0.16) 0px, rgba(248,250,252,0.16) 4px, transparent 4px, transparent 12px)',
    trimHex: '#E0F2FE',
  },
];

export interface SkinCapePreviewerProps {
  /** Initial skin geometry model ('classic' = Steve, 'slim' = Alex). */
  defaultModel?: SkinModelType;
  /** Initial cape and elytra finish preset. */
  defaultCape?: CapeFinishId;
  /** Optional audio/telemetry interaction callback. */
  onInteract?: () => void;
  /** Optional external accent tint for ambient stage glow. */
  ambientTintHex?: string;
  className?: string;
}

interface VoxelBoxProps {
  w: number;
  h: number;
  d: number;
  transform: string;
  frontBg: string;
  backBg: string;
  sideBg: string;
  topBg: string;
  bottomBg: string;
  frontOverlay?: React.ReactNode;
  backOverlay?: React.ReactNode;
}

function VoxelBox({
  w,
  h,
  d,
  transform,
  frontBg,
  backBg,
  sideBg,
  topBg,
  bottomBg,
  frontOverlay,
  backOverlay,
}: VoxelBoxProps) {
  const halfW = w / 2;
  const halfH = h / 2;
  const halfD = d / 2;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${w}px`,
        height: `${h}px`,
        marginLeft: `-${halfW}px`,
        marginTop: `-${halfH}px`,
        transformStyle: 'preserve-3d',
        transform,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: frontBg,
          transform: `translateZ(${halfD}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.10)',
          backfaceVisibility: 'hidden',
        }}
      >
        {frontOverlay}
      </div>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: backBg,
          transform: `rotateY(180deg) translateZ(${halfD}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.28)',
          backfaceVisibility: 'hidden',
        }}
      >
        {backOverlay}
      </div>

      <div
        style={{
          position: 'absolute',
          left: `${(w - d) / 2}px`,
          top: 0,
          width: `${d}px`,
          height: `${h}px`,
          background: sideBg,
          transform: `rotateY(90deg) translateZ(${halfW}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.22)',
          backfaceVisibility: 'hidden',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: `${(w - d) / 2}px`,
          top: 0,
          width: `${d}px`,
          height: `${h}px`,
          background: sideBg,
          transform: `rotateY(-90deg) translateZ(${halfW}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.22)',
          backfaceVisibility: 'hidden',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: 0,
          top: `${(h - d) / 2}px`,
          width: `${w}px`,
          height: `${d}px`,
          background: topBg,
          transform: `rotateX(90deg) translateZ(${halfH}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.14)',
          backfaceVisibility: 'hidden',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: 0,
          top: `${(h - d) / 2}px`,
          width: `${w}px`,
          height: `${d}px`,
          background: bottomBg,
          transform: `rotateX(-90deg) translateZ(${halfH}px)`,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.35)',
          backfaceVisibility: 'hidden',
        }}
      />
    </div>
  );
}

const DEFAULT_YAW = -26;
const DEFAULT_PITCH = -8;

export function SkinCapePreviewer({
  defaultModel = 'classic',
  defaultCape = 'emerald-prism',
  onInteract,
  ambientTintHex,
  className = '',
}: SkinCapePreviewerProps) {
  const [skinModel, setSkinModel] = useState<SkinModelType>(defaultModel);
  const [capeId, setCapeId] = useState<CapeFinishId>(defaultCape);
  const [yaw, setYaw] = useState<number>(DEFAULT_YAW);
  const [pitch, setPitch] = useState<number>(DEFAULT_PITCH);
  const [hoverTilt, setHoverTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [wingsFlared, setWingsFlared] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    startYaw: number;
    startPitch: number;
  } | null>(null);

  const activeCape =
    CAPE_FINISHES.find((finish) => finish.id === capeId) ?? CAPE_FINISHES[0];

  const isSlim = skinModel === 'slim';
  const armWidth = isSlim ? 12 : 16;
  const armOffsetX = isSlim ? 22 : 24;

  const palette = isSlim
    ? {
        skin: '#DCA984',
        skinShadow: '#C28A65',
        hair: '#C2591B',
        hairDark: '#9A3412',
        eye: '#10B981',
        shirtFront: 'linear-gradient(180deg, #65A30D 0%, #4D7C0F 100%)',
        shirtSide: '#3F6212',
        pantsFront: 'linear-gradient(180deg, #78350F 0%, #57260A 78%, #475569 78%)',
        pantsSide: '#451A03',
        bootBottom: '#1E293B',
      }
    : {
        skin: '#C99470',
        skinShadow: '#AD7754',
        hair: '#3F2719',
        hairDark: '#2B190F',
        eye: '#4F46E5',
        shirtFront: 'linear-gradient(180deg, #14B8A6 0%, #0D9488 100%)',
        shirtSide: '#0F766E',
        pantsFront: 'linear-gradient(180deg, #3730A3 0%, #312E81 80%, #334155 80%)',
        pantsSide: '#1E1B4B',
        bootBottom: '#0F172A',
      };

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
      dragStartRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        startYaw: yaw,
        startPitch: pitch,
      };
      onInteract?.();
    },
    [onInteract, pitch, yaw]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStartRef.current;
      if (drag && drag.pointerId === event.pointerId) {
        const dx = event.clientX - drag.clientX;
        const dy = event.clientY - drag.clientY;
        setYaw(drag.startYaw + dx * 0.65);
        setPitch(Math.max(-38, Math.min(36, drag.startPitch - dy * 0.45)));
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = (event.clientX - rect.left) / rect.width - 0.5;
        const ny = (event.clientY - rect.top) / rect.height - 0.5;
        setHoverTilt({ x: nx * 10, y: -ny * 8 });
      }
    },
    []
  );

  const endDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    setHoverTilt({ x: 0, y: 0 });
  }, []);

  const handleModelToggle = (nextModel: SkinModelType) => {
    if (nextModel === skinModel) return;
    setSkinModel(nextModel);
    onInteract?.();
  };

  const handleCapeSelect = (nextCape: CapeFinishId) => {
    setCapeId(nextCape);
    onInteract?.();
  };

  const handleFlipBack = () => {
    setYaw((prev) => (Math.abs(((prev % 360) + 360) % 360 - 165) < 40 ? DEFAULT_YAW : 162));
    setPitch(-10);
    onInteract?.();
  };

  const handleResetView = () => {
    setYaw(DEFAULT_YAW);
    setPitch(DEFAULT_PITCH);
    setWingsFlared(true);
    onInteract?.();
  };

  useEffect(() => {
    const onGlobalUp = () => {
      dragStartRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener('pointerup', onGlobalUp);
    return () => window.removeEventListener('pointerup', onGlobalUp);
  }, []);

  const effectiveYaw = yaw + (isDragging ? 0 : hoverTilt.x);
  const effectivePitch = pitch + (isDragging ? 0 : hoverTilt.y);
  const wingSpread = wingsFlared ? 24 : 7;
  const wingTiltZ = wingsFlared ? 19 : 5;
  const wingPitchX = wingsFlared ? 16 : 6;
  const stageTint = ambientTintHex ?? activeCape.accentHex;

  return (
    <div
      className={`flex flex-col rounded-[var(--radius-inner)] border border-[var(--hairline-subtle)] bg-[var(--surface-elevated-1)] p-3 sm:p-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--hairline-subtle)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-micro)] border border-[var(--hairline-strong)] bg-[var(--surface-elevated-2)] text-[var(--accent-emerald-bright)]"
            aria-hidden="true"
          >
            <User className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--ink-primary)]">
              3D Skin &amp; Elytra Studio
            </h3>
            <p className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
              {isSlim ? 'Alex Slim (3px Arm)' : 'Steve Classic (4px Arm)'} · {activeCape.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleFlipBack}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--hairline-subtle)] bg-[var(--surface-elevated-2)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] active:scale-[0.97]"
            aria-label="Rotate character 180 degrees to inspect Elytra cape"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--hairline-subtle)] bg-[var(--surface-elevated-2)] text-[var(--ink-secondary)] transition hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] active:scale-[0.97]"
            aria-label="Reset 3D camera angle"
            title="Reset camera angle"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 3D Viewport */}
      <div
        role="application"
        aria-label="Interactive 3D voxel skin and Elytra cape preview. Drag to rotate."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={handlePointerLeave}
        className={`relative mt-3 flex h-[228px] sm:h-[248px] w-full select-none items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--hairline-subtle)] bg-[var(--surface-obsidian)] touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Atmospheric Stage Glow + Ground Isometric Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-colors duration-300"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${stageTint}26 0%, rgba(16,19,28,0.4) 55%, rgba(9,10,15,0.96) 100%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(248,250,252,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(248,250,252,0.12) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            transform: 'perspective(320px) rotateX(68deg) translateY(18px)',
            transformOrigin: 'bottom center',
          }}
        />

        {/* Drag hint + Wing flare toggle badge */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 rounded-[var(--radius-micro)] border border-[var(--hairline-subtle)] bg-[rgba(9,10,15,0.78)] px-2 py-1 font-mono text-[10px] text-[var(--ink-muted)] backdrop-blur-sm">
          Drag 360° · {Math.round(((effectiveYaw % 360) + 360) % 360)}°
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            setWingsFlared((prev) => !prev);
            onInteract?.();
          }}
          className="absolute right-2.5 top-2.5 z-10 inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-micro)] border border-[var(--hairline-strong)] bg-[rgba(16,19,28,0.86)] px-2.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] backdrop-blur-sm transition hover:text-[var(--ink-primary)] active:scale-[0.97]"
        >
          <Sparkles className="h-3 w-3 text-[var(--accent-emerald-bright)]" />
          <span>{wingsFlared ? 'Elytra Flared' : 'Elytra Stowed'}</span>
        </button>

        {/* CSS 3D Articulated Voxel Rig */}
        <div
          style={{
            perspective: '780px',
            width: '180px',
            height: '180px',
            position: 'relative',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              position: 'relative',
              transformStyle: 'preserve-3d',
              transform: `translateZ(-10px) rotateX(${effectivePitch}deg) rotateY(${effectiveYaw}deg)`,
              transition: isDragging
                ? 'none'
                : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Head (8x8x8 texels -> 32x32x32) */}
            <VoxelBox
              w={32}
              h={32}
              d={32}
              transform="translate3d(0, -48px, 0)"
              frontBg={palette.skin}
              backBg={palette.hairDark}
              sideBg={`linear-gradient(180deg, ${palette.hair} 0%, ${palette.hair} 34%, ${palette.skinShadow} 34%)`}
              topBg={palette.hair}
              bottomBg={palette.skinShadow}
              frontOverlay={
                <div className="relative h-full w-full">
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: isSlim ? '10px' : '8px',
                      background: palette.hair,
                    }}
                  />
                  {/* Left & Right Eyes */}
                  <div
                    style={{
                      position: 'absolute',
                      top: '15px',
                      left: '5px',
                      width: '8px',
                      height: '4px',
                      background: '#F8FAFC',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        width: '4px',
                        height: '4px',
                        background: palette.eye,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      top: '15px',
                      right: '5px',
                      width: '8px',
                      height: '4px',
                      background: '#F8FAFC',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: '4px',
                        height: '4px',
                        background: palette.eye,
                      }}
                    />
                  </div>
                  {/* Nose & Mouth pixel detail */}
                  <div
                    style={{
                      position: 'absolute',
                      top: '20px',
                      left: '12px',
                      width: '8px',
                      height: '4px',
                      background: palette.skinShadow,
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      top: '25px',
                      left: '10px',
                      width: '12px',
                      height: '3px',
                      background: '#7C4D3A',
                    }}
                  />
                </div>
              }
            />

            {/* Torso (8x12x4 texels -> 32x48x16) */}
            <VoxelBox
              w={32}
              h={48}
              d={16}
              transform="translate3d(0, -8px, 0)"
              frontBg={palette.shirtFront}
              backBg={palette.shirtSide}
              sideBg={palette.shirtSide}
              topBg={palette.shirtSide}
              bottomBg={palette.pantsSide}
              frontOverlay={
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: '10px',
                    width: '12px',
                    height: '6px',
                    background: palette.skinShadow,
                    opacity: 0.75,
                  }}
                />
              }
            />

            {/* Right Arm */}
            <VoxelBox
              w={armWidth}
              h={48}
              d={16}
              transform={`translate3d(-${armOffsetX}px, -8px, 0) rotateX(6deg) rotateZ(4deg)`}
              frontBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skin} 36%)`}
              backBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skinShadow} 36%)`}
              sideBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skinShadow} 36%)`}
              topBg={palette.shirtSide}
              bottomBg={palette.skinShadow}
            />

            {/* Left Arm */}
            <VoxelBox
              w={armWidth}
              h={48}
              d={16}
              transform={`translate3d(${armOffsetX}px, -8px, 0) rotateX(-6deg) rotateZ(-4deg)`}
              frontBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skin} 36%)`}
              backBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skinShadow} 36%)`}
              sideBg={`linear-gradient(180deg, ${palette.shirtSide} 0%, ${palette.shirtSide} 36%, ${palette.skinShadow} 36%)`}
              topBg={palette.shirtSide}
              bottomBg={palette.skinShadow}
            />

            {/* Right Leg */}
            <VoxelBox
              w={16}
              h={48}
              d={16}
              transform="translate3d(-8px, 40px, 0) rotateX(-4deg)"
              frontBg={palette.pantsFront}
              backBg={palette.pantsSide}
              sideBg={palette.pantsSide}
              topBg={palette.pantsSide}
              bottomBg={palette.bootBottom}
            />

            {/* Left Leg */}
            <VoxelBox
              w={16}
              h={48}
              d={16}
              transform="translate3d(8px, 40px, 0) rotateX(4deg)"
              frontBg={palette.pantsFront}
              backBg={palette.pantsSide}
              sideBg={palette.pantsSide}
              topBg={palette.pantsSide}
              bottomBg={palette.bootBottom}
            />

            {/* Back Cape Underlay */}
            <VoxelBox
              w={26}
              h={42}
              d={3}
              transform="translate3d(0, -6px, -10px) rotateX(7deg)"
              frontBg={activeCape.gradient}
              backBg={activeCape.gradient}
              sideBg={activeCape.trimHex}
              topBg={activeCape.trimHex}
              bottomBg={activeCape.trimHex}
              backOverlay={
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: activeCape.wingPattern,
                    boxShadow: `inset 0 0 0 2px ${activeCape.trimHex}66`,
                  }}
                />
              }
            />

            {/* Left Flared Elytra Wing */}
            <VoxelBox
              w={22}
              h={52}
              d={3}
              transform={`translate3d(-12px, -4px, -13px) rotateY(${wingSpread}deg) rotateZ(${wingTiltZ}deg) rotateX(${wingPitchX}deg)`}
              frontBg={activeCape.gradient}
              backBg={activeCape.gradient}
              sideBg={activeCape.trimHex}
              topBg={activeCape.trimHex}
              bottomBg={activeCape.trimHex}
              frontOverlay={
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: activeCape.wingPattern,
                    boxShadow: `inset 0 0 0 1px ${activeCape.trimHex}88`,
                  }}
                />
              }
              backOverlay={
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: activeCape.wingPattern,
                    boxShadow: `inset 0 0 0 2px ${activeCape.trimHex}88`,
                  }}
                />
              }
            />

            {/* Right Flared Elytra Wing */}
            <VoxelBox
              w={22}
              h={52}
              d={3}
              transform={`translate3d(12px, -4px, -13px) rotateY(-${wingSpread}deg) rotateZ(-${wingTiltZ}deg) rotateX(${wingPitchX}deg)`}
              frontBg={activeCape.gradient}
              backBg={activeCape.gradient}
              sideBg={activeCape.trimHex}
              topBg={activeCape.trimHex}
              bottomBg={activeCape.trimHex}
              frontOverlay={
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: activeCape.wingPattern,
                    boxShadow: `inset 0 0 0 1px ${activeCape.trimHex}88`,
                  }}
                />
              }
              backOverlay={
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: activeCape.wingPattern,
                    boxShadow: `inset 0 0 0 2px ${activeCape.trimHex}88`,
                  }}
                />
              }
            />
          </div>
        </div>
      </div>

      {/* Controls: Slim vs Classic + 4 Cape Finishes */}
      <div className="mt-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
            Rig Profile
          </span>
          <div
            role="group"
            aria-label="Skin arm model"
            className="grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-[var(--hairline-subtle)] bg-[var(--surface-obsidian)] p-1"
          >
            <button
              type="button"
              onClick={() => handleModelToggle('classic')}
              aria-pressed={skinModel === 'classic'}
              className={`min-h-[44px] rounded-[var(--radius-micro)] px-3 text-xs font-medium transition active:scale-[0.97] ${
                skinModel === 'classic'
                  ? 'bg-[var(--surface-elevated-3)] text-[var(--ink-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              Classic (Steve)
            </button>
            <button
              type="button"
              onClick={() => handleModelToggle('slim')}
              aria-pressed={skinModel === 'slim'}
              className={`min-h-[44px] rounded-[var(--radius-micro)] px-3 text-xs font-medium transition active:scale-[0.97] ${
                skinModel === 'slim'
                  ? 'bg-[var(--surface-elevated-3)] text-[var(--ink-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              Slim (Alex)
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              Cape &amp; Elytra Finish
            </span>
            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
              {activeCape.name}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CAPE_FINISHES.map((finish) => {
              const selected = finish.id === capeId;
              return (
                <button
                  key={finish.id}
                  type="button"
                  onClick={() => handleCapeSelect(finish.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 text-left text-xs font-medium transition active:scale-[0.97] ${
                    selected
                      ? 'border-[var(--hairline-strong)] bg-[var(--surface-elevated-3)] text-[var(--ink-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                      : 'border-[var(--hairline-subtle)] bg-[var(--surface-elevated-2)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-[rgba(255,255,255,0.28)]"
                    style={{ background: finish.gradient }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{finish.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
