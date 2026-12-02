export type VisualizerModeId
  = "perimeter-ambilight"
    | "corner-shockwave"
    | "curtain-aurora"
    | "horizon-laser"
    | "border-lightning"
    | "edge-vortex-ribbons"
    | "halo-pulse"
    | "spectrum-crown"
    | "prism-wave"
    | "kinetic-orbit"
    | "aurora-silk"
    | "vinyl-gyro"
    | "neural-lattice"
    | "liquid-eclipse"
    | "spatial-eq"
    | "glass-morph"
    | "pulse-radar"
    | "lofi-sunset"
    | "chill-ripples"
    | "amber-bars"
    | "harmonic-mandala"
    | "lissajous-core"
    | "cyber-terrain"
    | "lyric-orbit"
    | "lyric-wave"
    | "lyric-prism"
    | "neon-vortex"
    | "aurora-waves"
    | "quantum-rings"
    | "holographic-matrix"
    | "stellar-nebula"
    | "liquid-plasma";

export type VisualizerCategory = "modern" | "casual" | "complex" | "edge" | "center" | "lyric";

export type FullscreenTab = "graphic" | "lyrics";

export type VisualizerTheme = "dark" | "light";

export function isVisualizerTheme(value: string): value is VisualizerTheme {
  return value === "dark" || value === "light";
}

export interface VisualizerCategoryMeta {
  id: VisualizerCategory;
  labelKey: string;
}

export const VISUALIZER_CATEGORIES: readonly VisualizerCategoryMeta[] = [
  { id: "modern", labelKey: "player.graphicCategories.modern" },
  { id: "casual", labelKey: "player.graphicCategories.casual" },
  { id: "complex", labelKey: "player.graphicCategories.complex" },
  { id: "edge", labelKey: "player.graphicCategories.edge" },
  { id: "center", labelKey: "player.graphicCategories.center" },
  { id: "lyric", labelKey: "player.graphicCategories.lyric" },
];

export interface VisualizerModeMeta {
  id: VisualizerModeId;
  labelKey: string;
  descKey: string;
  category: VisualizerCategory;
  previewColors: readonly [string, string, string];
}

export const VISUALIZER_MODES: readonly VisualizerModeMeta[] = [
  // Edge / Perimeter
  {
    id: "perimeter-ambilight",
    labelKey: "player.graphicModes.perimeterAmbilight",
    descKey: "player.graphicModes.perimeterAmbilightDesc",
    category: "edge",
    previewColors: ["#38bdf8", "#818cf8", "#f472b6"],
  },
  {
    id: "corner-shockwave",
    labelKey: "player.graphicModes.cornerShockwave",
    descKey: "player.graphicModes.cornerShockwaveDesc",
    category: "edge",
    previewColors: ["#f43f5e", "#fb923c", "#facc15"],
  },
  {
    id: "curtain-aurora",
    labelKey: "player.graphicModes.curtainAurora",
    descKey: "player.graphicModes.curtainAuroraDesc",
    category: "edge",
    previewColors: ["#34d399", "#22d3ee", "#a78bfa"],
  },
  {
    id: "horizon-laser",
    labelKey: "player.graphicModes.horizonLaser",
    descKey: "player.graphicModes.horizonLaserDesc",
    category: "edge",
    previewColors: ["#22d3ee", "#3b82f6", "#e879f9"],
  },
  {
    id: "border-lightning",
    labelKey: "player.graphicModes.borderLightning",
    descKey: "player.graphicModes.borderLightningDesc",
    category: "edge",
    previewColors: ["#60a5fa", "#c084fc", "#f8fafc"],
  },
  {
    id: "edge-vortex-ribbons",
    labelKey: "player.graphicModes.edgeVortexRibbons",
    descKey: "player.graphicModes.edgeVortexRibbonsDesc",
    category: "edge",
    previewColors: ["#fb7185", "#a855f7", "#38bdf8"],
  },
  // Center Harmonic
  {
    id: "halo-pulse",
    labelKey: "player.graphicModes.haloPulse",
    descKey: "player.graphicModes.haloPulseDesc",
    category: "center",
    previewColors: ["#818cf8", "#38bdf8", "#c084fc"],
  },
  {
    id: "spectrum-crown",
    labelKey: "player.graphicModes.spectrumCrown",
    descKey: "player.graphicModes.spectrumCrownDesc",
    category: "center",
    previewColors: ["#34d399", "#2dd4bf", "#38bdf8"],
  },
  {
    id: "prism-wave",
    labelKey: "player.graphicModes.prismWave",
    descKey: "player.graphicModes.prismWaveDesc",
    category: "center",
    previewColors: ["#f59e0b", "#fb7185", "#a855f7"],
  },
  {
    id: "kinetic-orbit",
    labelKey: "player.graphicModes.kineticOrbit",
    descKey: "player.graphicModes.kineticOrbitDesc",
    category: "center",
    previewColors: ["#f43f5e", "#fb923c", "#e879f9"],
  },
  {
    id: "aurora-silk",
    labelKey: "player.graphicModes.auroraSilk",
    descKey: "player.graphicModes.auroraSilkDesc",
    category: "center",
    previewColors: ["#60a5fa", "#a78bfa", "#2dd4bf"],
  },
  {
    id: "vinyl-gyro",
    labelKey: "player.graphicModes.vinylGyro",
    descKey: "player.graphicModes.vinylGyroDesc",
    category: "center",
    previewColors: ["#38bdf8", "#818cf8", "#f472b6"],
  },
  {
    id: "neural-lattice",
    labelKey: "player.graphicModes.neuralLattice",
    descKey: "player.graphicModes.neuralLatticeDesc",
    category: "center",
    previewColors: ["#22d3ee", "#a855f7", "#f43f5e"],
  },
  {
    id: "liquid-eclipse",
    labelKey: "player.graphicModes.liquidEclipse",
    descKey: "player.graphicModes.liquidEclipseDesc",
    category: "center",
    previewColors: ["#fb7185", "#c084fc", "#60a5fa"],
  },
  // Modern (Minimalist, Spatial & Crisp Digital)
  {
    id: "spatial-eq",
    labelKey: "player.graphicModes.spatialEq",
    descKey: "player.graphicModes.spatialEqDesc",
    category: "modern",
    previewColors: ["#38bdf8", "#a78bfa", "#f8fafc"],
  },
  {
    id: "glass-morph",
    labelKey: "player.graphicModes.glassMorph",
    descKey: "player.graphicModes.glassMorphDesc",
    category: "modern",
    previewColors: ["#818cf8", "#2dd4bf", "#e2e8f0"],
  },
  {
    id: "pulse-radar",
    labelKey: "player.graphicModes.pulseRadar",
    descKey: "player.graphicModes.pulseRadarDesc",
    category: "modern",
    previewColors: ["#22d3ee", "#10b981", "#60a5fa"],
  },
  // Casual (Cozy, Relaxing & Ambient)
  {
    id: "lofi-sunset",
    labelKey: "player.graphicModes.lofiSunset",
    descKey: "player.graphicModes.lofiSunsetDesc",
    category: "casual",
    previewColors: ["#fb7185", "#f59e0b", "#c084fc"],
  },
  {
    id: "chill-ripples",
    labelKey: "player.graphicModes.chillRipples",
    descKey: "player.graphicModes.chillRipplesDesc",
    category: "casual",
    previewColors: ["#38bdf8", "#5eead4", "#a5b4fc"],
  },
  {
    id: "amber-bars",
    labelKey: "player.graphicModes.amberBars",
    descKey: "player.graphicModes.amberBarsDesc",
    category: "casual",
    previewColors: ["#fb923c", "#f472b6", "#facc15"],
  },
  // Complex (Generative Math, Symmetries & 3D Wireframes)
  {
    id: "harmonic-mandala",
    labelKey: "player.graphicModes.harmonicMandala",
    descKey: "player.graphicModes.harmonicMandalaDesc",
    category: "complex",
    previewColors: ["#e879f9", "#38bdf8", "#facc15"],
  },
  {
    id: "lissajous-core",
    labelKey: "player.graphicModes.lissajousCore",
    descKey: "player.graphicModes.lissajousCoreDesc",
    category: "complex",
    previewColors: ["#a855f7", "#22d3ee", "#fb7185"],
  },
  {
    id: "cyber-terrain",
    labelKey: "player.graphicModes.cyberTerrain",
    descKey: "player.graphicModes.cyberTerrainDesc",
    category: "complex",
    previewColors: ["#34d399", "#38bdf8", "#c084fc"],
  },
  // Lyric Kinetic
  {
    id: "lyric-orbit",
    labelKey: "player.graphicModes.lyricOrbit",
    descKey: "player.graphicModes.lyricOrbitDesc",
    category: "lyric",
    previewColors: ["#f472b6", "#38bdf8", "#a855f7"],
  },
  {
    id: "lyric-wave",
    labelKey: "player.graphicModes.lyricWave",
    descKey: "player.graphicModes.lyricWaveDesc",
    category: "lyric",
    previewColors: ["#22d3ee", "#34d399", "#facc15"],
  },
  {
    id: "lyric-prism",
    labelKey: "player.graphicModes.lyricPrism",
    descKey: "player.graphicModes.lyricPrismDesc",
    category: "lyric",
    previewColors: ["#c084fc", "#fb7185", "#f8fafc"],
  },
  {
    id: "neon-vortex",
    labelKey: "player.graphicModes.neonVortex",
    descKey: "player.graphicModes.neonVortexDesc",
    category: "complex",
    previewColors: ["#06b6d4", "#ec4899", "#8b5cf6"],
  },
  {
    id: "aurora-waves",
    labelKey: "player.graphicModes.auroraWaves",
    descKey: "player.graphicModes.auroraWavesDesc",
    category: "casual",
    previewColors: ["#10b981", "#06b6d4", "#6366f1"],
  },
  {
    id: "quantum-rings",
    labelKey: "player.graphicModes.quantumRings",
    descKey: "player.graphicModes.quantumRingsDesc",
    category: "modern",
    previewColors: ["#f59e0b", "#ef4444", "#3b82f6"],
  },
  {
    id: "holographic-matrix",
    labelKey: "player.graphicModes.holographicMatrix",
    descKey: "player.graphicModes.holographicMatrixDesc",
    category: "complex",
    previewColors: ["#22c55e", "#0ea5e9", "#a855f7"],
  },
  {
    id: "stellar-nebula",
    labelKey: "player.graphicModes.stellarNebula",
    descKey: "player.graphicModes.stellarNebulaDesc",
    category: "edge",
    previewColors: ["#f43f5e", "#fb923c", "#38bdf8"],
  },
  {
    id: "liquid-plasma",
    labelKey: "player.graphicModes.liquidPlasma",
    descKey: "player.graphicModes.liquidPlasmaDesc",
    category: "center",
    previewColors: ["#3b82f6", "#ec4899", "#14b8a6"],
  },
];

export function getVisualizerCategory(id: VisualizerModeId): VisualizerCategory {
  return VISUALIZER_MODES.find(mode => mode.id === id)?.category ?? "edge";
}

export function isVisualizerModeId(value: string): value is VisualizerModeId {
  return VISUALIZER_MODES.some(mode => mode.id === value);
}
