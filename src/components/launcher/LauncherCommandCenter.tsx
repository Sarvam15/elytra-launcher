import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Check, Play, ShieldCheck } from 'lucide-react';
import { useSound } from '@/audio/SoundProvider';
import { MatrixDotLoader } from '@/components/motion/MatrixDotLoader';
import {
  LAUNCHER_INSTANCES,
  MODPACK_VAULT,
  SHADER_PRESETS,
} from '@/data/launcherData';
import type {
  LauncherInstance,
  ModLoaderId,
  ModpackItem,
  ShaderPresetId,
} from '@/types/elytra';
import { SkinCapePreviewer } from '@/components/launcher/SkinCapePreviewer';
import { VoxelIcon, type VoxelIconName } from '@/components/ui/VoxelIcon';

export interface LauncherCommandCenterProps {
  /** Optional audio/UI tick callback triggered on control interactions. */
  onInteract?: () => void;
  /** Optional callback triggered when the user starts launching an instance. */
  onLaunch?: () => void;
  className?: string;
}

type LauncherMode = 'play' | 'modpacks' | 'shaders';
type LaunchStep = 'ready' | 'syncing' | 'launched';

interface ProfileMeta {
  displayName: string;
  mcVersion: string;
  icon: VoxelIconName;
  accentHex: string;
  bannerGradient: string;
  horizonFill: string;
  horizonAccent: string;
}

const LOADER_LABELS: Record<ModLoaderId, string> = {
  fabric: 'Fabric',
  neoforge: 'NeoForge',
  forge: 'Forge',
  quilt: 'Quilt',
};

const PROFILE_META_BY_ID: Record<string, ProfileMeta> = {
  'inst-soar': {
    displayName: 'Elytra Optimized 1.21.5',
    mcVersion: '1.21.5',
    icon: 'emerald',
    accentHex: '#10B981',
    bannerGradient:
      'linear-gradient(135deg, #071914 0%, #0C2B22 52%, #113C2E 100%)',
    horizonFill: '#061410',
    horizonAccent: '#34D399',
  },
  'inst-create': {
    displayName: 'Create: Astral',
    mcVersion: '1.21.1',
    icon: 'gold',
    accentHex: '#F59E0B',
    bannerGradient:
      'linear-gradient(135deg, #191208 0%, #2D1E0C 52%, #3F280E 100%)',
    horizonFill: '#120C05',
    horizonAccent: '#FBBF24',
  },
  'inst-legacy': {
    displayName: 'Hardcore Vanilla+',
    mcVersion: '1.20.4',
    icon: 'diamond',
    accentHex: '#38BDF8',
    bannerGradient:
      'linear-gradient(135deg, #07141F 0%, #0D2539 52%, #123652 100%)',
    horizonFill: '#050E17',
    horizonAccent: '#7DD3FC',
  },
  'inst-skyblock': {
    displayName: 'Arcane SMP',
    mcVersion: '1.19.2',
    icon: 'amethyst',
    accentHex: '#A855F7',
    bannerGradient:
      'linear-gradient(135deg, #140B22 0%, #24123D 52%, #331957 100%)',
    horizonFill: '#0D0717',
    horizonAccent: '#C084FC',
  },
};

const RAIL_MODES: Array<{
  id: LauncherMode;
  label: string;
  shortLabel: string;
  icon: VoxelIconName;
}> = [
  { id: 'play', label: 'Play', shortLabel: 'PLAY', icon: 'elytra' },
  { id: 'modpacks', label: 'Modpacks', shortLabel: 'PACKS', icon: 'crafting' },
  { id: 'shaders', label: 'Shaders', shortLabel: 'SHADER', icon: 'quartz' },
];

const SHADER_SLOTS: Array<{
  id: ShaderPresetId;
  shortName: string;
}> = [
  { id: 'none', shortName: 'Native' },
  { id: 'complementary', shortName: 'Complementary' },
  { id: 'bsl', shortName: 'BSL Ultra' },
  { id: 'photon', shortName: 'Photon PT' },
];

export function LauncherCommandCenter({
  onInteract: _onInteract,
  onLaunch,
  className = '',
}: LauncherCommandCenterProps) {
  const sound = useSound();
  const [mode, setMode] = useState<LauncherMode>('play');
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>(
    LAUNCHER_INSTANCES[0].id
  );
  const [selectedPackId, setSelectedPackId] = useState<string>(
    MODPACK_VAULT[0].id
  );
  const [shaderId, setShaderId] = useState<ShaderPresetId>('complementary');
  const [ramGb, setRamGb] = useState<number>(
    LAUNCHER_INSTANCES[0].recommendedRamGb
  );
  const [launchStep, setLaunchStep] = useState<LaunchStep>('ready');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const launchTimersRef = useRef<number[]>([]);
  const [canParallax, setCanParallax] = useState<boolean>(false);
  const [stageTilt, setStageTilt] = useState({
    rotateX: 0,
    rotateY: 0,
    glowX: 50,
    glowY: 38,
    active: false,
  });

  const selectedInstance: LauncherInstance =
    LAUNCHER_INSTANCES.find((inst) => inst.id === selectedInstanceId) ??
    LAUNCHER_INSTANCES[0];
  const profileMeta: ProfileMeta =
    PROFILE_META_BY_ID[selectedInstance.id] ??
    PROFILE_META_BY_ID['inst-soar'];
  const activeShader = SHADER_PRESETS[shaderId];

  const clearLaunchTimers = useCallback(() => {
    for (const timerId of launchTimersRef.current) {
      window.clearTimeout(timerId);
    }
    launchTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearLaunchTimers();
  }, [clearLaunchTimers]);

  useEffect(() => {
    const pointerQuery = window.matchMedia('(pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCapabilities = () => {
      setCanParallax(pointerQuery.matches && !motionQuery.matches);
    };

    syncCapabilities();
    pointerQuery.addEventListener('change', syncCapabilities);
    motionQuery.addEventListener('change', syncCapabilities);

    return () => {
      pointerQuery.removeEventListener('change', syncCapabilities);
      motionQuery.removeEventListener('change', syncCapabilities);
    };
  }, []);

  const handleModeSelect = (nextMode: LauncherMode, index: number) => {
    setMode(nextMode);
    sound.playSelect(index);
  };

  const handleProfileSelect = (instanceId: string, index: number) => {
    clearLaunchTimers();
    setLaunchStep('ready');
    setSelectedInstanceId(instanceId);
    const nextInstance = LAUNCHER_INSTANCES.find((inst) => inst.id === instanceId);
    if (nextInstance) {
      setRamGb(nextInstance.recommendedRamGb);
    }
    sound.playSelect(index - 1);
  };

  const handleShaderSelect = (nextShader: ShaderPresetId, index: number) => {
    clearLaunchTimers();
    setLaunchStep('ready');
    setShaderId(nextShader);
    sound.playSelect(index + 1);
  };

  const handlePackSelect = (pack: ModpackItem, index: number) => {
    clearLaunchTimers();
    setLaunchStep('ready');
    setSelectedPackId(pack.id);
    const matchingInstance = LAUNCHER_INSTANCES.find(
      (inst) => inst.loader === pack.loader
    );
    if (matchingInstance) {
      setSelectedInstanceId(matchingInstance.id);
      setRamGb(matchingInstance.recommendedRamGb);
    }
    sound.playSelect(index);
  };

  const handleRamChange = (nextGb: number) => {
    if (nextGb === ramGb) return;
    setRamGb(nextGb);
    sound.playTick(nextGb - 6);
  };

  const handleSkinCapeInteract = useCallback(() => {
    sound.playSelect(2);
  }, [sound]);

  const handlePlay = () => {
    if (launchStep === 'syncing') return;
    clearLaunchTimers();
    if (onLaunch) {
      onLaunch();
    } else {
      sound.playCraft();
    }
    setLaunchStep('syncing');

    const launchedTimer = window.setTimeout(() => {
      setLaunchStep('launched');
    }, 900);

    launchTimersRef.current = [launchedTimer];
  };

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const node = stageRef.current;
    if (!node || !canParallax) return;

    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const relX = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / rect.width)
    );
    const relY = Math.max(
      0,
      Math.min(1, (event.clientY - rect.top) / rect.height)
    );

    const maxTiltDeg = 3.2;
    setStageTilt({
      rotateY: (relX - 0.5) * 2 * maxTiltDeg,
      rotateX: (0.5 - relY) * 2 * maxTiltDeg,
      glowX: Math.round(relX * 100),
      glowY: Math.round(relY * 100),
      active: true,
    });
  };

  const handleStagePointerLeave = () => {
    setStageTilt((prev) => ({
      ...prev,
      rotateX: 0,
      rotateY: 0,
      active: false,
    }));
  };

  const stepIndex = launchStep === 'ready' ? 1 : launchStep === 'syncing' ? 2 : 3;
  const stepText =
    launchStep === 'ready'
      ? 'Ready'
      : launchStep === 'syncing'
        ? 'Syncing Assets'
        : 'Launched';
  const playButtonText =
    launchStep === 'ready'
      ? 'PLAY'
      : launchStep === 'syncing'
        ? 'SYNCING...'
        : 'LAUNCHED';

  return (
    <section
      aria-label="Elytra Launcher"
      className={`w-full overflow-hidden rounded-[4px] border border-white/15 bg-[#0B0D12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_28px_64px_-16px_rgba(0,0,0,0.85)] ${className}`}
    >
      {/* Top Launcher Window Frame Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#0E1118] px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-white/15 bg-[#0B0D12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
            aria-hidden="true"
          >
            <VoxelIcon name="elytra" size={18} />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-xs font-bold tracking-[0.14em] text-[#F8FAFC] sm:text-sm">
              ELYTRA LAUNCHER
            </span>
            <span className="hidden rounded-[4px] border border-white/15 bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8] sm:inline-block">
              2.4.1
            </span>
          </div>
        </div>

        <div className="inline-flex min-h-[34px] items-center gap-2 rounded-[4px] border border-white/15 bg-[#121620] px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
            aria-hidden="true"
          />
          <span className="font-mono text-xs font-medium text-[#CBD5E1]">
            Steve_Dev
          </span>
        </div>
      </header>

      {/* Main Split Architecture: Left/Main Launcher + Right 3D Parallax Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left/Main Authentic Launcher Panel */}
        <div className="flex min-w-0 flex-col border-b border-white/15 md:flex-row lg:col-span-7 lg:border-r lg:border-b-0">
          {/* Minimal Left Vertical Icon Rail (64px wide on desktop) */}
          <nav
            aria-label="Launcher modes"
            className="flex shrink-0 flex-row items-center justify-start gap-2 border-b border-white/15 bg-[#080A0F] p-2 md:w-16 md:flex-col md:border-r md:border-b-0"
          >
            {RAIL_MODES.map((item, index) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => sound.playHover(index - 1)}
                  onClick={() => handleModeSelect(item.id, index)}
                  aria-pressed={active}
                  aria-label={item.label}
                  title={item.label}
                  className={`group flex h-12 w-12 min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[4px] border transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.96] motion-reduce:transform-none motion-reduce:transition-none ${
                    active
                      ? 'border-[#A3E635]/75 bg-[#151B26] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-2px_0_rgba(163,230,53,0.45),0_8px_18px_-10px_rgba(163,230,53,0.4)]'
                      : 'border-white/15 bg-[#0C0F16] text-[#94A3B8] shadow-[inset_0_2px_4px_rgba(0,0,0,0.65)] hover:border-[#A3E635]/45 hover:bg-[#131823] hover:text-[#F8FAFC] hover:shadow-[0_8px_18px_-10px_rgba(163,230,53,0.28)]'
                  }`}
                >
                  <VoxelIcon
                    name={item.icon}
                    size={20}
                    className="transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transform-none"
                  />
                  <span className="font-mono text-[9px] font-semibold tracking-[0.06em] uppercase">
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Main Workspace */}
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 bg-[#0B0D12] p-3 sm:p-4">
            <div className="space-y-4">
              {/* Clean Atmospheric Hero Banner */}
              <div
                className="relative overflow-hidden rounded-[4px] border border-white/15 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-5"
                style={{ background: profileMeta.bannerGradient }}
              >
                <div
                  aria-hidden="true"
                  className="dither-grain pointer-events-none absolute inset-0 opacity-65"
                />
                {/* Stepped Voxel Horizon Silhouette */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 96"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full opacity-70"
                >
                  <path
                    d="M0 96V64H36V52H84V68H132V42H176V56H224V34H272V48H318V28H364V44H400V96H0Z"
                    fill={profileMeta.horizonFill}
                  />
                  <rect
                    x="318"
                    y="28"
                    width="46"
                    height="3"
                    fill={profileMeta.horizonAccent}
                    fillOpacity="0.45"
                  />
                  <rect
                    x="224"
                    y="34"
                    width="48"
                    height="3"
                    fill={profileMeta.horizonAccent}
                    fillOpacity="0.35"
                  />
                  <rect
                    x="132"
                    y="42"
                    width="44"
                    height="3"
                    fill={profileMeta.horizonAccent}
                    fillOpacity="0.3"
                  />
                </svg>

                <div className="relative z-10 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p
                      className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase"
                      style={{ color: profileMeta.horizonAccent }}
                    >
                      ACTIVE PROFILE
                    </p>
                    <h3 className="mt-1 truncate text-xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-2xl">
                      {profileMeta.displayName}
                    </h3>
                    <p className="mt-1 font-mono text-xs text-[#CBD5E1]">
                      {LOADER_LABELS[selectedInstance.loader]} ·{' '}
                      {profileMeta.mcVersion}
                    </p>
                  </div>

                  <div
                    aria-hidden="true"
                    className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-white/15 bg-[#0B0D12]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:flex"
                  >
                    <VoxelIcon name={profileMeta.icon} size={24} />
                  </div>
                </div>
              </div>

              {/* Mode View: PLAY (Profiles + Horizontal Shaders) */}
              {mode === 'play' && (
                <div className="space-y-3.5">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
                        Installations
                      </span>
                      <span className="font-mono text-[11px] text-[#CBD5E1]">
                        {LAUNCHER_INSTANCES.length} Profiles
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label="Minecraft installations"
                      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    >
                      {LAUNCHER_INSTANCES.map((instance, index) => {
                        const meta =
                          PROFILE_META_BY_ID[instance.id] ??
                          PROFILE_META_BY_ID['inst-soar'];
                        const active = instance.id === selectedInstance.id;

                        return (
                          <button
                            key={instance.id}
                            type="button"
                            onMouseEnter={() => sound.playHover(index - 1)}
                            onClick={() => handleProfileSelect(instance.id, index)}
                            aria-pressed={active}
                            className={`group flex min-h-[54px] cursor-pointer items-center gap-3 rounded-[4px] border px-3 py-2 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none ${
                              active
                                ? 'border-[#A3E635]/70 bg-[#141A24] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),inset_0_-2px_0_rgba(163,230,53,0.35),0_8px_18px_-12px_rgba(16,185,129,0.45)]'
                                : 'border-white/15 bg-[#0F131B] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#A3E635]/40 hover:bg-[#141925] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_18px_-12px_rgba(16,185,129,0.28)]'
                            }`}
                          >
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-white/15 bg-[#080A0F] transition-[transform,border-color] duration-150 group-hover:scale-105 group-hover:border-white/30 motion-reduce:transform-none"
                              aria-hidden="true"
                            >
                              <VoxelIcon name={meta.icon} size={18} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-[#F8FAFC]">
                                {meta.displayName}
                              </span>
                              <span className="mt-0.5 block truncate font-mono text-[11px] text-[#94A3B8]">
                                {LOADER_LABELS[instance.loader]} ·{' '}
                                {meta.mcVersion}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
                        Shader Preset
                      </span>
                      <span className="font-mono text-[11px] text-[#CBD5E1]">
                        {activeShader.name}
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label="Shader presets"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    >
                      {SHADER_SLOTS.map((slot, index) => {
                        const preset = SHADER_PRESETS[slot.id];
                        const active = slot.id === shaderId;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onMouseEnter={() => sound.playHover(index)}
                            onClick={() => handleShaderSelect(slot.id, index)}
                            aria-pressed={active}
                            className={`group flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[4px] border px-2.5 text-left text-xs font-medium transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none ${
                              active
                                ? 'border-white/35 bg-[#161C28] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_16px_-10px_rgba(255,255,255,0.22)]'
                                : 'border-white/15 bg-[#0F131B] text-[#94A3B8] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-white/35 hover:bg-[#141A26] hover:text-[#F8FAFC]'
                            }`}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-[2px] border border-white/25 transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none"
                              style={{ backgroundColor: preset.skyTint }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{slot.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Stepped JVM RAM Allocation Control */}
                  <div className="rounded-[4px] border border-white/15 bg-[#0F131B] px-3 py-2.5 transition-[border-color,background-color] duration-150 hover:border-white/25">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="elytra-ram-slider"
                        className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase"
                      >
                        JVM Memory
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          Rec {selectedInstance.recommendedRamGb} GB
                        </span>
                        <span className="rounded-[2px] border border-[#10B981]/40 bg-[#10B981]/12 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#A3E635]">
                          {ramGb} GB
                        </span>
                      </div>
                    </div>

                    <div className="relative mt-1.5 flex min-h-[32px] items-center gap-3">
                      <span className="font-mono text-[10px] text-[#64748B]">2G</span>
                      <div className="relative flex flex-1 items-center">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full border border-white/10 bg-[#080A0F]"
                        >
                          <div
                            className="h-full w-full origin-left bg-gradient-to-r from-[#059669] via-[#10B981] to-[#A3E635] transition-transform duration-100 motion-reduce:transition-none"
                            style={{
                              transform: `scaleX(${((ramGb - 2) / 14).toFixed(3)})`,
                            }}
                          />
                        </div>
                        <input
                          id="elytra-ram-slider"
                          type="range"
                          min={2}
                          max={16}
                          step={1}
                          value={ramGb}
                          onChange={(event) => handleRamChange(Number(event.target.value))}
                          aria-label="JVM memory allocation in gigabytes"
                          aria-valuetext={`${ramGb} gigabytes`}
                          className="relative z-10 h-6 w-full cursor-pointer appearance-none bg-transparent accent-[#A3E635] focus-visible:outline-2 focus-visible:outline-[#A3E635] focus-visible:outline-offset-2"
                        />
                      </div>
                      <span className="font-mono text-[10px] text-[#64748B]">16G</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Mode View: MODPACKS */}
              {mode === 'modpacks' && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
                      Curated Modpacks
                    </span>
                    <span className="font-mono text-[11px] text-[#CBD5E1]">
                      Click to equip
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {MODPACK_VAULT.map((pack, index) => {
                      const active = pack.id === selectedPackId;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onMouseEnter={() => sound.playHover(index - 1)}
                          onClick={() => handlePackSelect(pack, index)}
                          aria-pressed={active}
                          className={`group flex min-h-[72px] cursor-pointer flex-col justify-between rounded-[4px] border p-3 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none ${
                            active
                              ? 'border-[#A3E635]/70 bg-[#141A24] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_18px_-12px_rgba(16,185,129,0.4)]'
                              : 'border-white/15 bg-[#0F131B] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#A3E635]/40 hover:bg-[#141925] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_18px_-12px_rgba(16,185,129,0.25)]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[#F8FAFC]">
                              {pack.name}
                            </span>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/20 transition-transform duration-150 group-hover:scale-125 motion-reduce:transform-none"
                              style={{ backgroundColor: pack.accentHex }}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="mt-1.5 flex w-full items-center justify-between gap-2 font-mono text-[11px] text-[#94A3B8]">
                            <span className="truncate">
                              {LOADER_LABELS[pack.loader]} ·{' '}
                              {pack.version.replace('MC ', '')}
                            </span>
                            <span className="shrink-0 text-[#CBD5E1]">
                              {pack.modCount} mods
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mode View: SHADERS */}
              {mode === 'shaders' && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
                      Iris Shader Pipeline
                    </span>
                    <span className="font-mono text-[11px] text-[#CBD5E1]">
                      Zero-restart swap
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SHADER_SLOTS.map((slot, index) => {
                      const preset = SHADER_PRESETS[slot.id];
                      const active = slot.id === shaderId;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onMouseEnter={() => sound.playHover(index)}
                          onClick={() => handleShaderSelect(slot.id, index)}
                          aria-pressed={active}
                          className={`group flex min-h-[68px] cursor-pointer items-center gap-3 rounded-[4px] border p-3 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none ${
                            active
                              ? 'border-[#A3E635]/70 bg-[#141A24] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_18px_-12px_rgba(16,185,129,0.4)]'
                              : 'border-white/15 bg-[#0F131B] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/35 hover:bg-[#141925] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_18px_-12px_rgba(255,255,255,0.18)]'
                          }`}
                        >
                          <span
                            className="h-7 w-7 shrink-0 rounded-[4px] border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none"
                            style={{ backgroundColor: preset.skyTint }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-[#F8FAFC]">
                              {preset.name}
                            </span>
                            <span className="mt-0.5 block truncate font-mono text-[11px] text-[#94A3B8]">
                              {slot.id === 'none'
                                ? 'Vanilla Render'
                                : 'Iris 1.8 · PBR Lighting'}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Launch Dock: 3-Step Sequence + Iconic Minecraft Beveled PLAY Button */}
            <div className="rounded-[4px] border border-white/15 bg-[#07090D] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {/* 3-Step Launch Readout */}
                <div aria-live="polite" className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="truncate font-semibold text-[#F8FAFC]">
                      {stepText}
                    </span>
                    <span className="shrink-0 text-[#94A3B8]">
                      Step {stepIndex}/3
                    </span>
                  </div>

                  <div
                    className="mt-2 grid grid-cols-3 gap-1.5"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-2 rounded-[2px] border border-white/10 transition-colors duration-150 ${
                        stepIndex >= 1 ? 'bg-[#10B981]' : 'bg-[#141822]'
                      }`}
                    />
                    <div
                      className={`h-2 rounded-[2px] border border-white/10 transition-colors duration-150 ${
                        stepIndex >= 2 ? 'bg-[#A3E635]' : 'bg-[#141822]'
                      }`}
                    />
                    <div
                      className={`h-2 rounded-[2px] border border-white/10 transition-colors duration-150 ${
                        stepIndex >= 3 ? 'bg-[#34D399]' : 'bg-[#141822]'
                      }`}
                    />
                  </div>
                </div>

                {/* Iconic Minecraft Beveled PLAY Button */}
                <button
                  type="button"
                  onMouseEnter={() => {
                    if (launchStep !== 'syncing') {
                      sound.playHover(4);
                    }
                  }}
                  onClick={handlePlay}
                  disabled={launchStep === 'syncing'}
                  className="inline-flex min-h-[48px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[4px] border border-[#A3E635]/60 bg-[#10B981] px-6 py-3 font-mono text-sm font-extrabold tracking-[0.14em] text-[#031B11] uppercase shadow-[inset_0_2px_0_#A3E635,inset_2px_0_0_rgba(163,230,53,0.4),inset_-2px_0_0_rgba(6,95,70,0.5),0_4px_0_#065F46] transition-[transform,background-color,box-shadow] duration-100 ease-[cubic-bezier(0.22,1,0.36,1)] select-none hover:-translate-y-0.5 hover:bg-[#19C48B] active:scale-[0.97] active:translate-y-[2px] active:shadow-[inset_0_2px_0_#A3E635,0_2px_0_#065F46] disabled:cursor-wait disabled:opacity-90 motion-reduce:transform-none motion-reduce:transition-none sm:w-52"
                >
                  {launchStep === 'launched' ? (
                    <Check className="h-4 w-4 shrink-0 stroke-[3]" aria-hidden="true" />
                  ) : launchStep === 'syncing' ? (
                    <MatrixDotLoader
                      variant="scan"
                      size={2}
                      gap={2}
                      activeColor="#031B11"
                      baseColor="rgba(3, 27, 17, 0.28)"
                    />
                  ) : (
                    <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                  )}
                  <span>{playButtonText}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right 3D Character Parallax Stage */}
        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          className="relative flex min-w-0 flex-col justify-between bg-[#080A0E] p-3 sm:p-4 lg:col-span-5"
          style={{ perspective: '1100px' }}
        >
          {/* Subtle Stage Specular Backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              opacity: stageTilt.active ? 1 : 0.45,
              background: `radial-gradient(circle at ${stageTilt.glowX}% ${stageTilt.glowY}%, ${activeShader.skyTint}1A 0%, transparent 62%)`,
            }}
          />

          <div
            className="relative z-10 flex flex-1 flex-col"
            style={{
              transform: `rotateX(${stageTilt.rotateX.toFixed(2)}deg) rotateY(${stageTilt.rotateY.toFixed(2)}deg)`,
              transition: stageTilt.active
                ? 'transform 90ms ease-out'
                : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              transformStyle: 'preserve-3d',
            }}
          >
            <SkinCapePreviewer
              onInteract={handleSkinCapeInteract}
              ambientTintHex={activeShader.skyTint}
              className="flex-1 rounded-[4px]! border-white/15! bg-[#0B0D12]! shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]!"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
