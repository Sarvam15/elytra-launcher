export type BiomeId = 'sky' | 'overworld' | 'redstone' | 'end';

export type OsTarget = 'macOS Apple Silicon' | 'Windows x64' | 'Linux AppImage';

export type ModLoaderId = 'fabric' | 'neoforge' | 'forge' | 'quilt';

export type ShaderPresetId = 'none' | 'complementary' | 'bsl' | 'photon';

export type RarityTier = 'common' | 'rare' | 'epic' | 'mythic';

export interface HotbarSlot {
  slot: number; // 1..9
  id: string;
  label: string;
  shortLabel: string;
  targetSectionId: string;
  biome: BiomeId;
  yLevel: number;
  iconKey:
    | 'elytra'
    | 'cloud'
    | 'terminal'
    | 'crafting'
    | 'enchant'
    | 'redstone'
    | 'ender'
    | 'audio'
    | 'download';
}

export interface CraftingIngredient {
  id: string;
  name: string;
  material: 'emerald' | 'diamond' | 'redstone' | 'amethyst' | 'gold' | 'obsidian' | 'quartz' | 'ender' | 'blaze';
  subsystem: string;
  metric: string;
  summary: string;
  recipePattern: string;
}

export interface ModpackItem {
  id: string;
  name: string;
  author: string;
  version: string;
  loader: ModLoaderId;
  rarity: RarityTier;
  fpsGain: string;
  modCount: number;
  downloads: string;
  tagline: string;
  accentHex: string;
}

export interface LauncherInstance {
  id: string;
  name: string;
  mcVersion: string;
  loader: ModLoaderId;
  baseFps: number;
  bootMs: number;
  recommendedRamGb: number;
  badge: string;
}

export interface BenchmarkMetric {
  id: string;
  label: string;
  elytraValue: number;
  vanillaValue: number;
  unit: string;
  deltaLabel: string;
}

export interface SoundEngineApi {
  enabled: boolean;
  toggle: () => void;
  setBiome: (biome: BiomeId) => void;
  playTick: (pitchOffset?: number) => void;
  playHover: (pitchOffset?: number) => void;
  playChime: (pitchOffset?: number) => void;
  playCraft: () => void;
  playSelect: (pitchOffset?: number) => void;
  playPortalHum: (intensity?: number) => void;
  playCloudWhoosh: (intensity?: number) => void;
}
