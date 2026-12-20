import { useEffect, useRef, useState, type FC } from 'react';
import * as THREE from 'three';

export interface VoxelHeroDioramaProps {
  className?: string;
  /** Optional override to render the CSS-3D isometric fallback directly. */
  forceFallback?: boolean;
  /** Optional callback invoked once the diorama is mounted and ready. */
  onReady?: (mode: 'webgl' | 'css-fallback') => void;
}

interface ShardPivot {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  orbitSpeed: number;
  bobPhase: number;
  baseY: number;
  spinSpeed: number;
}

interface DioramaRig {
  rootGroup: THREE.Group;
  islandGroup: THREE.Group;
  coreGroup: THREE.Group;
  wingLeft: THREE.Group;
  wingRight: THREE.Group;
  shards: ShardPivot[];
  crystalMaterial: THREE.ShaderMaterial;
  dispose: () => void;
}

interface SpringAxis {
  value: number;
  velocity: number;
  target: number;
}

const ENCHANTED_VERTEX_SHADER = `
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const ENCHANTED_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uReducedMotion;
uniform vec2 uPointer;
uniform vec3 uColorObsidian;
uniform vec3 uColorEmerald;
uniform vec3 uColorDiamond;
uniform vec3 uColorAmethyst;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 normal = normalize(vNormalWorld);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);

  float fresnel = pow(1.0 - clamp(abs(dot(viewDir, normal)), 0.0, 1.0), 2.3);

  vec3 lightDir = normalize(vec3(0.45 + uPointer.x * 0.4, 0.85 - uPointer.y * 0.25, 0.65));
  float diff = clamp(dot(normal, lightDir), 0.0, 1.0);

  float phase = uReducedMotion > 0.5 ? 0.85 : uTime * 1.9;
  float glintCoord = (vWorldPos.x * 3.4 + vWorldPos.y * 4.6 + vWorldPos.z * 2.2) - phase;
  float glintPrimary = pow(clamp(sin(glintCoord) * 0.5 + 0.5, 0.0, 1.0), 6.0);
  float glintSecondary = pow(clamp(cos(glintCoord * 1.65 + 1.1) * 0.5 + 0.5, 0.0, 1.0), 8.0);

  vec3 baseColor = mix(uColorObsidian, uColorEmerald * 0.42, diff * 0.55 + 0.14);

  float hueShift = 0.5 + 0.5 * sin(vWorldPos.y * 3.0 + (uReducedMotion > 0.5 ? 0.0 : uTime * 1.1));
  vec3 rimColor = mix(uColorEmerald, uColorDiamond, hueShift * 0.65);
  rimColor = mix(rimColor, uColorAmethyst, glintSecondary * 0.78);

  vec3 finalColor = baseColor;
  finalColor += rimColor * fresnel * 1.5;
  finalColor += mix(uColorAmethyst, uColorDiamond, 0.45) * glintPrimary * (0.45 + fresnel * 0.9);
  finalColor += uColorEmerald * pow(fresnel, 4.0) * 0.6;

  float alpha = clamp(0.88 + fresnel * 0.12, 0.0, 1.0);
  gl_FragColor = vec4(finalColor, alpha);
}
`;

function stepSpring(axis: SpringAxis, stiffness: number, damping: number, dt: number): void {
  const force = (axis.target - axis.value) * stiffness;
  axis.velocity += force * dt;
  axis.velocity *= Math.exp(-damping * dt);
  axis.value += axis.velocity * dt;
}

function createVoxelWing(
  sign: -1 | 1,
  geometry: THREE.BoxGeometry,
  outerMat: THREE.Material,
  innerMat: THREE.Material,
): THREE.Group {
  const wing = new THREE.Group();
  // Stepped Elytra wing-crest silhouette in voxel coordinates
  const cells: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [0.55, 0.9, -0.35, true],
    [0.95, 0.78, -0.42, false],
    [1.35, 0.62, -0.5, true],
    [1.72, 0.4, -0.58, false],
    [0.85, 0.35, -0.44, false],
    [1.25, 0.18, -0.52, true],
    [1.62, -0.04, -0.6, false],
    [1.12, -0.25, -0.52, false],
    [1.45, -0.46, -0.6, true],
  ];

  for (const [x, y, z, isEdge] of cells) {
    const plate = new THREE.Mesh(geometry, isEdge ? outerMat : innerMat);
    plate.position.set(sign * x, y, z);
    plate.scale.set(0.42, 0.42, 0.14);
    wing.add(plate);
  }

  return wing;
}

function buildSkyIslandDiorama(): DioramaRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };

  const unitBox = trackGeo(new THREE.BoxGeometry(0.46, 0.46, 0.46));
  const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.56, 0));
  const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));

  const grassTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.58,
      metalness: 0.08,
    }),
  );
  const grassEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x059669,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const grassHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      roughness: 0.5,
      metalness: 0.1,
      emissive: 0x059669,
      emissiveIntensity: 0.18,
    }),
  );
  const soilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3322,
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262e40,
      roughness: 0.78,
      metalness: 0.14,
    }),
  );
  const deepslateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x171c29,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );
  const emeraldOreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );
  const obsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x090a0f,
      roughness: 0.26,
      metalness: 0.65,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.24,
    }),
  );
  const diamondShardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.1,
      roughness: 0.18,
      metalness: 0.55,
    }),
  );
  const amethystShardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.5,
    }),
  );
  const wingEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.62,
      roughness: 0.18,
      metalness: 0.4,
      depthWrite: false,
    }),
  );
  const wingInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.36,
      roughness: 0.22,
      metalness: 0.35,
      depthWrite: false,
    }),
  );

  const crystalMaterial = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: ENCHANTED_VERTEX_SHADER,
      fragmentShader: ENCHANTED_FRAGMENT_SHADER,
      transparent: true,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uColorObsidian: { value: new THREE.Color(0x090a0f) },
        uColorEmerald: { value: new THREE.Color(0x10b981) },
        uColorDiamond: { value: new THREE.Color(0x38bdf8) },
        uColorAmethyst: { value: new THREE.Color(0xa855f7) },
      },
    }),
  );

  const rootGroup = new THREE.Group();
  const islandGroup = new THREE.Group();
  rootGroup.add(islandGroup);

  const step = 0.48;
  const addBlock = (gx: number, gy: number, gz: number, mat: THREE.Material, scaleY = 1) => {
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.position.set(gx * step, gy * step, gz * step);
    if (scaleY !== 1) {
      mesh.scale.set(1, scaleY, 1);
    }
    islandGroup.add(mesh);
  };

  // Top grass plateau (5x5 rounded sky-island silhouette)
  for (let x = -2; x <= 2; x += 1) {
    for (let z = -2; z <= 2; z += 1) {
      const manhattan = Math.abs(x) + Math.abs(z);
      if (manhattan >= 4) continue;
      const isCenter = Math.abs(x) <= 1 && Math.abs(z) <= 1;
      const mat = isCenter
        ? (x + z) % 2 === 0
          ? grassTopMat
          : grassHighlightMat
        : grassEdgeMat;
      addBlock(x, 0, z, mat);
    }
  }

  // Soil layer (y = -1)
  for (let x = -2; x <= 2; x += 1) {
    for (let z = -2; z <= 2; z += 1) {
      const manhattan = Math.abs(x) + Math.abs(z);
      if (manhattan >= 4) continue;
      const isOre = (x === 2 && z === 0) || (x === -1 && z === 2);
      addBlock(x, -1, z, isOre ? emeraldOreMat : soilMat);
    }
  }

  // Stone & deepslate tapered under-island (y = -2, -3, -4)
  for (let x = -1; x <= 1; x += 1) {
    for (let z = -1; z <= 1; z += 1) {
      const isEmeraldVein = (x === 1 && z === 1) || (x === -1 && z === -1);
      addBlock(x, -2, z, isEmeraldVein ? emeraldOreMat : stoneMat);
    }
  }
  addBlock(0, -2, 2, stoneMat);
  addBlock(-2, -2, 0, deepslateMat);

  addBlock(0, -3, 0, deepslateMat);
  addBlock(1, -3, 0, emeraldOreMat);
  addBlock(-1, -3, 0, stoneMat);
  addBlock(0, -3, 1, deepslateMat);
  addBlock(0, -3, -1, stoneMat);

  // Hanging stalactite tail
  addBlock(0, -4, 0, deepslateMat);
  addBlock(0, -4.9, 0, emeraldOreMat, 0.8);

  // Obsidian Plinth Core on top of grass plateau (y = +1)
  addBlock(0, 0.85, 0, obsidianMat, 0.72);
  addBlock(1, 0.68, 0, obsidianMat, 0.36);
  addBlock(-1, 0.68, 0, obsidianMat, 0.36);
  addBlock(0, 0.68, 1, obsidianMat, 0.36);
  addBlock(0, 0.68, -1, obsidianMat, 0.36);

  // Hero Obsidian-Emerald Enchanted Crystal Core
  const coreGroup = new THREE.Group();
  coreGroup.position.set(0, 1.38, 0);
  islandGroup.add(coreGroup);

  const heroCrystal = new THREE.Mesh(crystalGeo, crystalMaterial);
  heroCrystal.scale.set(0.95, 1.32, 0.95);
  coreGroup.add(heroCrystal);

  // Inner emissive emerald heart inside the shader shell
  const innerHeart = new THREE.Mesh(shardGeo, emeraldOreMat);
  innerHeart.scale.set(1.35, 1.8, 1.35);
  coreGroup.add(innerHeart);

  // Translucent Elytra Wing-Crest Silhouette flanking the core
  const wingLeft = createVoxelWing(-1, unitBox, wingEdgeMat, wingInnerMat);
  const wingRight = createVoxelWing(1, unitBox, wingEdgeMat, wingInnerMat);
  wingLeft.position.set(-0.18, 1.24, -0.18);
  wingRight.position.set(0.18, 1.24, -0.18);
  wingLeft.rotation.y = 0.24;
  wingRight.rotation.y = -0.24;
  islandGroup.add(wingLeft);
  islandGroup.add(wingRight);

  // Orbiting Diamond & Amethyst Enchanted Shards
  const shardConfigs: ReadonlyArray<{
    radius: number;
    y: number;
    angle: number;
    tiltX: number;
    tiltZ: number;
    orbitSpeed: number;
    spinSpeed: number;
    mat: THREE.Material;
  }> = [
    {
      radius: 1.65,
      y: 1.55,
      angle: 0.4,
      tiltX: 0.22,
      tiltZ: 0.14,
      orbitSpeed: 0.58,
      spinSpeed: 1.4,
      mat: diamondShardMat,
    },
    {
      radius: 1.85,
      y: 1.15,
      angle: 2.5,
      tiltX: -0.18,
      tiltZ: 0.24,
      orbitSpeed: 0.46,
      spinSpeed: -1.2,
      mat: amethystShardMat,
    },
    {
      radius: 1.5,
      y: 1.92,
      angle: 4.4,
      tiltX: 0.14,
      tiltZ: -0.22,
      orbitSpeed: 0.66,
      spinSpeed: 1.65,
      mat: diamondShardMat,
    },
    {
      radius: 1.95,
      y: 0.65,
      angle: 5.5,
      tiltX: -0.24,
      tiltZ: -0.12,
      orbitSpeed: 0.38,
      spinSpeed: -1.1,
      mat: amethystShardMat,
    },
  ];

  const shards: ShardPivot[] = shardConfigs.map((cfg, index) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(cfg.tiltX, cfg.angle, cfg.tiltZ);
    const mesh = new THREE.Mesh(shardGeo, cfg.mat);
    mesh.position.set(cfg.radius, cfg.y, 0);
    mesh.scale.set(0.85, 1.35, 0.85);
    pivot.add(mesh);
    islandGroup.add(pivot);

    return {
      pivot,
      mesh,
      orbitSpeed: cfg.orbitSpeed,
      bobPhase: index * 1.4,
      baseY: cfg.y,
      spinSpeed: cfg.spinSpeed,
    };
  });

  // Shift entire diorama slightly downward so crystal + wings sit centered in frame
  islandGroup.position.y = -0.35;

  const dispose = () => {
    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
  };

  return {
    rootGroup,
    islandGroup,
    coreGroup,
    wingLeft,
    wingRight,
    shards,
    crystalMaterial,
    dispose,
  };
}

/**
 * Crisp layered CSS-3D isometric voxel block composition fallback.
 * Guarantees the hero visual never renders empty when WebGL is unavailable.
 */
const FallbackIsometricVoxelDiorama: FC = () => (
  <div
    data-testid="voxel-diorama-fallback"
    className="relative flex h-full w-full items-center justify-center overflow-visible select-none"
    style={{ perspective: '920px' }}
  >
    {/* Atmospheric glow halo */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute h-64 w-64 rounded-full blur-3xl"
      style={{
        background:
          'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(56,189,248,0.16) 45%, rgba(168,85,247,0.12) 70%, transparent 100%)',
      }}
    />

    {/* Translucent Wing-Crest Silhouette */}
    <svg
      aria-hidden="true"
      viewBox="0 0 280 180"
      className="pointer-events-none absolute h-56 w-72 -translate-y-8 opacity-80"
    >
      <defs>
        <linearGradient id="wingCrestGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#A855F7" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <path
        d="M128 92 L78 44 L22 52 L44 96 L88 124 L124 108 Z"
        fill="url(#wingCrestGrad)"
        stroke="rgba(56,189,248,0.55)"
        strokeWidth="1.5"
      />
      <path
        d="M152 92 L202 44 L258 52 L236 96 L192 124 L156 108 Z"
        fill="url(#wingCrestGrad)"
        stroke="rgba(168,85,247,0.55)"
        strokeWidth="1.5"
      />
    </svg>

    {/* Isometric Sky-Island Stack */}
    <div
      className="relative flex flex-col items-center"
      style={{ transformStyle: 'preserve-3d' }}
    >
      {/* Enchanted Obsidian-Emerald Crystal Core */}
      <div
        className="enchant-glint voxel-bevel relative z-20 mb-3 h-16 w-16 rotate-45 rounded-[6px] border border-[#34D399]/60"
        data-enchanted="true"
        style={{
          background:
            'linear-gradient(135deg, #090A0F 10%, #059669 52%, #38BDF8 84%, #A855F7 100%)',
          boxShadow:
            '0 0 32px rgba(16, 185, 129, 0.48), inset 0 1px 0 rgba(255,255,255,0.4)',
        }}
      />

      {/* Obsidian Plinth */}
      <div
        className="voxel-bevel z-10 -mt-1 h-4 w-20 rounded-[4px] border border-[#38BDF8]/30"
        style={{ background: 'linear-gradient(180deg, #161B28 0%, #090A0F 100%)' }}
      />

      {/* Isometric Grass + Soil + Stone Base */}
      <div
        className="relative mt-1 h-36 w-36"
        style={{
          transform: 'rotateX(56deg) rotateZ(-42deg)',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Grass Plateau */}
        <div
          className="voxel-bevel absolute inset-0 rounded-[6px] border border-[#34D399]/50"
          style={{
            background:
              'linear-gradient(135deg, #34D399 0%, #10B981 55%, #059669 100%)',
            transform: 'translateZ(26px)',
          }}
        />
        {/* Soil Mid-Layer */}
        <div
          className="absolute inset-1 rounded-[5px] border border-black/40"
          style={{
            background: 'linear-gradient(135deg, #5C3D28 0%, #3E2819 100%)',
            transform: 'translateZ(12px)',
          }}
        />
        {/* Deepslate Base + Glowing Emerald Ore Accent */}
        <div
          className="absolute inset-3 rounded-[4px] border border-[#10B981]/50"
          style={{
            background:
              'radial-gradient(circle at 25% 25%, #34D399 0 12%, transparent 14%), radial-gradient(circle at 75% 75%, #10B981 0 14%, transparent 16%), #1E2536',
            transform: 'translateZ(-4px)',
          }}
        />
      </div>

      {/* Orbiting Diamond & Amethyst Shards */}
      <div
        aria-hidden="true"
        className="voxel-bevel absolute -top-2 -left-16 h-4 w-4 rotate-45 rounded-[3px] border border-[#BAE6FD]/60 bg-[#38BDF8]"
        style={{ boxShadow: '0 0 14px rgba(56,189,248,0.65)' }}
      />
      <div
        aria-hidden="true"
        className="voxel-bevel absolute top-6 -right-16 h-4 w-4 rotate-45 rounded-[3px] border border-[#E9D5FF]/60 bg-[#A855F7]"
        style={{ boxShadow: '0 0 14px rgba(168,85,247,0.65)' }}
      />
    </div>
  </div>
);

/**
 * Interactive 3D Floating Sky-Island Voxel Diorama powered by Three.js + custom
 * GLSL Enchanted Glint Fresnel shader, with IntersectionObserver throttling,
 * reduced-motion compliance, clean GPU disposal, and CSS-3D isometric fallback.
 */
export const VoxelHeroDiorama: FC<VoxelHeroDioramaProps> = ({
  className = '',
  forceFallback = false,
  onReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [useFallback, setUseFallback] = useState<boolean>(forceFallback);

  useEffect(() => {
    setUseFallback(forceFallback);
  }, [forceFallback]);

  useEffect(() => {
    if (useFallback) {
      onReady?.('css-fallback');
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;

    try {
      const testCanvas = document.createElement('canvas');
      const glContext =
        testCanvas.getContext('webgl2', { alpha: true, antialias: true }) ??
        testCanvas.getContext('webgl', { alpha: true, antialias: true });

      if (!glContext) {
        setUseFallback(true);
        return;
      }

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseFallback(true);
      return;
    }

    const activeRenderer = renderer;
    activeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    activeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    activeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    activeRenderer.toneMappingExposure = 1.12;
    activeRenderer.domElement.style.width = '100%';
    activeRenderer.domElement.style.height = '100%';
    activeRenderer.domElement.style.display = 'block';
    activeRenderer.domElement.setAttribute('aria-hidden', 'true');

    container.appendChild(activeRenderer.domElement);

    const scene = new THREE.Scene();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.35, 6.4);
    camera.lookAt(0, 0.25, 0);

    activeRenderer.setSize(width, height, false);

    // Three-point atmospheric lighting: cool sky key, emerald bounce, amethyst rim
    const ambientLight = new THREE.AmbientLight(0xcbd5e1, 0.72);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.85);
    keyLight.position.set(3.6, 5.4, 4.2);
    scene.add(keyLight);

    const emeraldBounce = new THREE.PointLight(0x10b981, 2.8, 9);
    emeraldBounce.position.set(0, -1.6, 1.8);
    scene.add(emeraldBounce);

    const amethystRim = new THREE.PointLight(0xa855f7, 2.2, 8);
    amethystRim.position.set(-2.6, 2.2, -2.4);
    scene.add(amethystRim);

    const rig = buildSkyIslandDiorama();
    scene.add(rig.rootGroup);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let isInView = true;
    let disposed = false;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const springRotX: SpringAxis = { value: 0.14, velocity: 0, target: 0.14 };
    const springRotY: SpringAxis = { value: -0.32, velocity: 0, target: -0.32 };
    const pointerNorm = new THREE.Vector2(0, 0);

    const applyStaticPose = () => {
      rig.crystalMaterial.uniforms.uReducedMotion.value = 1;
      rig.crystalMaterial.uniforms.uTime.value = 0;
      rig.rootGroup.rotation.set(0.14, -0.32, 0);
      rig.islandGroup.position.y = -0.35;
      rig.coreGroup.rotation.y = 0.4;
      activeRenderer.render(scene, camera);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (disposed || !isInView || document.hidden || reducedMotion) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // Critically-damped style spring parallax
      stepSpring(springRotX, 42, 9.2, dt);
      stepSpring(springRotY, 42, 9.2, dt);

      const idleYaw = Math.sin(elapsed * 0.45) * 0.14;
      const idleBob = Math.sin(elapsed * 1.15) * 0.14;

      rig.rootGroup.rotation.x = springRotX.value;
      rig.rootGroup.rotation.y = springRotY.value + idleYaw;
      rig.islandGroup.position.y = -0.35 + idleBob;

      // Core crystal levitation + shader uniforms
      rig.coreGroup.rotation.y = elapsed * 0.55;
      rig.coreGroup.position.y = 1.38 + Math.sin(elapsed * 1.8) * 0.06;
      rig.crystalMaterial.uniforms.uReducedMotion.value = 0;
      rig.crystalMaterial.uniforms.uTime.value = elapsed;
      rig.crystalMaterial.uniforms.uPointer.value.copy(pointerNorm);

      // Gentle wing-crest breathing
      const wingBreath = Math.sin(elapsed * 1.35) * 0.06;
      rig.wingLeft.rotation.y = 0.24 + wingBreath;
      rig.wingRight.rotation.y = -0.24 - wingBreath;

      // Orbiting crystal shards
      for (const shard of rig.shards) {
        shard.pivot.rotation.y += shard.orbitSpeed * dt;
        shard.mesh.rotation.y += shard.spinSpeed * dt;
        shard.mesh.position.y = shard.baseY + Math.sin(elapsed * 2.1 + shard.bobPhase) * 0.08;
      }

      activeRenderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrSyncLoop = () => {
      stopLoop();
      if (disposed) return;

      if (reducedMotion) {
        applyStaticPose();
        return;
      }

      if (isInView && !document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      const clampedX = Math.max(-1.25, Math.min(1.25, nx));
      const clampedY = Math.max(-1.25, Math.min(1.25, ny));

      pointerNorm.set(clampedX, clampedY);
      springRotY.target = -0.32 + clampedX * 0.42;
      springRotX.target = 0.14 + clampedY * 0.24;
    };

    const handlePointerLeave = () => {
      pointerNorm.set(0, 0);
      springRotY.target = -0.32;
      springRotX.target = 0.14;
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      startOrSyncLoop();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrSyncLoop();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      stopLoop();
      if (!disposed) {
        setUseFallback(true);
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(1, Math.floor(entry.contentRect.width));
      const nextH = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      activeRenderer.setSize(nextW, nextH, false);
      if (reducedMotion) {
        applyStaticPose();
      }
    });

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        if (isInView) {
          startOrSyncLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05 },
    );

    resizeObserver.observe(container);
    intersectionObserver.observe(container);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    activeRenderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    startOrSyncLoop();
    onReady?.('webgl');

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      activeRenderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      rig.dispose();
      activeRenderer.dispose();
      if (activeRenderer.domElement.parentNode === container) {
        container.removeChild(activeRenderer.domElement);
      }
    };
  }, [onReady, useFallback]);

  return (
    <div
      ref={containerRef}
      data-testid="voxel-hero-diorama"
      className={`relative h-full w-full min-h-[320px] select-none ${className}`.trim()}
    >
      {useFallback ? <FallbackIsometricVoxelDiorama /> : null}
    </div>
  );
};

export default VoxelHeroDiorama;
