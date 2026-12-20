import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { BiomeId, SoundEngineApi } from '../types/elytra';
import {
  ELYTRA_SOUND_STORAGE_KEY,
  readStoredSoundEnabled,
  soundEngine,
  writeStoredSoundEnabled,
} from './soundEngine';

const defaultSoundApi: SoundEngineApi = {
  enabled: false,
  toggle: () => undefined,
  setBiome: () => undefined,
  playTick: () => undefined,
  playHover: () => undefined,
  playChime: () => undefined,
  playCraft: () => undefined,
  playSelect: () => undefined,
  playPortalHum: () => undefined,
  playCloudWhoosh: () => undefined,
};

const SoundContext = createContext<SoundEngineApi>(defaultSoundApi);

export interface SoundProviderProps {
  children: ReactNode;
}

export function SoundProvider({ children }: SoundProviderProps) {
  const [enabled, setEnabled] = useState<boolean>(() => {
    const initial = readStoredSoundEnabled();
    soundEngine.setEnabled(initial);
    return initial;
  });

  useEffect(() => {
    soundEngine.setEnabled(enabled);
  }, [enabled]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    let unlocked = false;
    const handleFirstGesture = () => {
      if (unlocked) {
        return;
      }
      unlocked = true;
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
      soundEngine.unlock();
    };

    window.addEventListener('pointerdown', handleFirstGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', handleFirstGesture, {
      capture: true,
      passive: true,
    });

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ELYTRA_SOUND_STORAGE_KEY) {
        return;
      }
      const next = event.newValue !== 'false';
      soundEngine.setEnabled(next);
      setEnabled(next);
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      writeStoredSoundEnabled(next);
      if (next) {
        soundEngine.unlock();
        soundEngine.playSelect(2);
      }
      return next;
    });
  }, []);

  const setBiome = useCallback((biome: BiomeId) => {
    soundEngine.setBiome(biome);
  }, []);

  const playTick = useCallback((pitchOffset?: number) => {
    soundEngine.playTick(pitchOffset);
  }, []);

  const playHover = useCallback((pitchOffset?: number) => {
    soundEngine.playHover(pitchOffset);
  }, []);

  const playChime = useCallback((pitchOffset?: number) => {
    soundEngine.playChime(pitchOffset);
  }, []);

  const playCraft = useCallback(() => {
    soundEngine.playCraft();
  }, []);

  const playSelect = useCallback((pitchOffset?: number) => {
    soundEngine.playSelect(pitchOffset);
  }, []);

  const playPortalHum = useCallback((intensity?: number) => {
    soundEngine.playPortalHum(intensity);
  }, []);

  const playCloudWhoosh = useCallback((intensity?: number) => {
    soundEngine.playCloudWhoosh(intensity);
  }, []);

  const value = useMemo<SoundEngineApi>(
    () => ({
      enabled,
      toggle,
      setBiome,
      playTick,
      playHover,
      playChime,
      playCraft,
      playSelect,
      playPortalHum,
      playCloudWhoosh,
    }),
    [
      enabled,
      toggle,
      setBiome,
      playTick,
      playHover,
      playChime,
      playCraft,
      playSelect,
      playPortalHum,
      playCloudWhoosh,
    ],
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundEngineApi {
  return useContext(SoundContext);
}
