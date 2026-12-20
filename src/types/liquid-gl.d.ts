declare module 'liquid-gl' {
  export interface LiquidGLLensInstance {
    el: HTMLElement;
    destroy: () => void;
    setTint: (tint: string | null) => unknown;
    setDraggable: (enabled: boolean) => void;
    setTilt: (enabled: boolean) => void;
    updateMetrics: () => void;
  }

  export interface LiquidGLOptions {
    target: string;
    engine?: 'auto' | 'webgpu' | 'webgl2' | 'webgl';
    snapshot?: string;
    resolution?: number;
    zIndex?: number;
    content?: string | false;
    refraction?: number;
    aberration?: number;
    bevelDepth?: number;
    bevelWidth?: number;
    frost?: number;
    shadow?: boolean;
    specular?: boolean;
    reveal?: 'fade' | 'none';
    tilt?: boolean;
    tiltFactor?: number;
    tiltEase?: number;
    draggable?: boolean;
    interaction?: 'none' | 'fluid';
    interactionStrength?: number;
    interactionRadius?: number;
    interactionViscosity?: number;
    magnify?: number;
    tint?: string | null;
    helper?: boolean;
    on?: {
      init?: (instance: LiquidGLLensInstance) => void;
      dragstart?: (instance: LiquidGLLensInstance, info: { x: number; y: number }) => void;
      drag?: (instance: LiquidGLLensInstance, info: { x: number; y: number }) => void;
      dragend?: (instance: LiquidGLLensInstance, info: { x: number; y: number }) => void;
    };
  }

  export interface LiquidGLFunction {
    (options: LiquidGLOptions): LiquidGLLensInstance | LiquidGLLensInstance[] | undefined;
    registerDynamic?: (elements: string | Element | Element[]) => void;
    syncWith?: (config: {
      gsap?: unknown;
      ScrollTrigger?: unknown;
      lenis?: unknown;
      locomotiveScroll?: unknown;
    }) => void;
  }

  const liquidGL: LiquidGLFunction;
  export default liquidGL;
}
