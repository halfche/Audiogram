# Audiogram Fork — Complete Feature & Change Log (`halfche/Audiogram`)

This document summarizes every new feature, enhancement, visual upgrade, and architectural improvement added on top of upstream `Eg0r0k/Audiogram`.

---

## 1. High-Precision Audio DSP & 26 Graphic Visualizer Modes

- **4096-Point Log-Frequency & Waveform DSP** (`src/modules/player/composables/useAudioVisualizer.ts`)
  - Replaced coarse FFT slicing with a 4096-sample `AnalyserNode`, computing **32 logarithmic frequency bands** (`24 Hz` – `16 kHz`) aligned to human hearing, zero-crossing stabilized time-domain waveform capture, sub-bass/mid/treble energy extraction, transient beat detection, and dynamic frame smoothing.
- **Batched Lightweight `Path2D` Rendering Architecture** (`src/modules/player/lib/visualizer-renderers.ts`)
  - Eliminated per-bar gradient allocations inside animation loops in favor of double-pass `Path2D` strokes and gated expensive `shadowBlur` effects behind `!classicMode`, preserving smooth frame rates while enhancing visual sharpness (precision corner brackets, spinning vernier rings, orbit velocity tails, and chromatic rims).
- **26 Fullscreen & Card Visualizer Effects across 6 Categories** (`src/modules/player/lib/visualizer-modes.ts`, `FullscreenPlayer.vue`, `GraphicModeCard.vue`)
  - **3 Modern Effects**: **Spatial Bars (`spatial-eq`)**, **Glass Cards (`glass-morph`)**, **Pulse Radar (`pulse-radar`)**
  - **3 Casual Effects**: **Lo-Fi Sunset (`lofi-sunset`)**, **Chill Ripples (`chill-ripples`)**, **Amber Hills (`amber-bars`)**
  - **3 Complex Effects**: **Mandala (`harmonic-mandala`)**, **Lissajous 3D (`lissajous-core`)**, **Cyber Terrain (`cyber-terrain`)**
  - **6 Perimeter / Edge Effects**: **Edge Spectrum (`perimeter-ambilight`)**, **Corner Vectors (`corner-shockwave`)**, **Edge Aurora (`curtain-aurora`)**, **Horizon Matrix (`horizon-laser`)**, **Plasma Frame (`border-lightning`)**, **Edge Ribbons (`edge-vortex-ribbons`)**
  - **8 Center Harmonic Effects**: **Halo Pulse (`halo-pulse`)**, **Spectrum Crown (`spectrum-crown`)**, **Prism Wave (`prism-wave`)**, **Kinetic Orbit (`kinetic-orbit`)**, **Aurora Silk (`aurora-silk`)**, **Vinyl Gyro (`vinyl-gyro`)**, **Neural Lattice (`neural-lattice`)**, **Liquid Eclipse (`liquid-eclipse`)**
  - **3 Lyric-Reactive Graphic Effects**: **Lyric Orbit (`lyric-orbit`)**, **Lyric Wave (`lyric-wave`)**, **Lyric Prism (`lyric-prism`)**

---

## 2. Glassmorphism Fullscreen Player & Universal Liquid Glass Lyric Bar

- **Glassmorphic Fullscreen Stage** (`src/modules/player/components/FullscreenPlayer.vue`)
  - Atmospheric blurred album artwork backdrop paired with beat-reactive ambient color orbs, frosted-glass cover bezel, translucent navigation & scrub dock, and quick-access header pills.
- **Universal Liquid Glass Lyric Bar (`showLyricsOverlay`)**
  - Toggleable from both the Fullscreen header (**Lyrics Bar**) and the Right Panel **Graphic Mode** card.
  - Works seamlessly over *every* graphic visualizer mode (modern, casual, complex, edge, center, and lyric modes), displaying the active synced line, upcoming line, 1-click click-to-seek, or an instant **Generate Lyric** button when a track has no lyrics yet.
- **Light / Dark Visualizer Theme Toggle** (`src/modules/player/store/visualizer.store.ts`, `src/pages/settings/AppearanceSettings.vue`)
  - Independent light/dark toggle for the graphic visualizer and fullscreen backdrop, persisted in `localStorage` (`audiogram:visualizer-theme`).

---

## 3. Classic Lightweight Mode (Low CPU / RAM / Battery)

- **Global Performance Toggle** (`src/modules/player/store/visualizer.store.ts`, `src/styles/base.css`, `AudioVisualizerCanvas.vue`, `FullscreenPlayer.vue`, `GraphicModeCard.vue`, `AppearanceSettings.vue`)
  - Persisted via `localStorage` (`audiogram:classic-mode`) and toggles `:root.classic-mode` on `document.documentElement`.
  - Strips backdrop blurs (`backdrop-filter: none`), removes atmospheric blurred background layers & pulsing aura orbs, flattens cover scale transforms, and caps visualizer canvas DPR (`1`) and frame rate (~25 fps) for smooth playback on low-power laptops, phones, and minimal setups.

---

## 4. Automatic Online Lyrics Generator, LRC Importer & Online Cover Finder

- **Automatic Synced Lyrics Search (`Generate Lyric`)** (`src/modules/player/service/lyrics.service.ts`, `useLyricsActions.ts`, `lyrics.store.ts`)
  - Automatically cleans noisy audio filenames (`01.`, `[320kbps]`, `(Official Video)`, etc.), extracts `Artist - Title` hints, and queries **LRCLIB** (`/api/get` & `/api/search`) with duration & synced-timestamp scoring — zero manual typing required.
  - Saves fetched `.lrc` text directly into track storage (`storageService`) and syncs it to the database for library tracks, or loads ad-hoc synced preview for non-library tracks.
- **One-Click LRC File Import (`Import LRC`)**
  - Accessible directly from the Fullscreen Lyrics top action bar, Lyrics empty state cards, and Lyrics panel dropdown menu.
- **Automatic Online Cover Finder (`Find Cover`)** (`src/modules/covers/service/cover-search.service.ts`)
  - Searches **iTunes Search API** (upgrading artwork to `1000x1000bb` / `600x600bb`) with **MusicBrainz + Cover Art Archive** fallback (`front-500`), validates the returned image `Blob`, and applies it directly to the album/track cover repository & UI cache.

---

## 5. Portable Folder Workspace Sync & Playlist Tools

- **Automatic Watched-Folder Workspace & Playlist Sync** (`src/services/import/folder-workspace-sync.ts`, `useWatchedFolders.ts`, `LibrarySettings.vue`)
  - Exports/imports `<folder>/.audiogram/workspace.json` and `<folder>/.audiogram/playlists/*.m3u8` using relative file paths, audio fingerprints, and `title::artist` matching.
  - Reads existing `.m3u` / `.m3u8` files in watched folders as well as `.audiogram/workspace.json`, automatically reconciling playlists during startup and folder scans (toggleable in **Settings → Library**).
  - Includes Web-compatible manual **Export Workspace JSON** (`audiogram-workspace.json`) and **Restore Workspace JSON** backup actions.
- **Practical Playlist Settings & Management Bar** (`src/pages/PlaylistPage.vue`, `src/modules/playlist/lib/playlist-tools.ts`)
  - Direct toolbar on local playlists offering:
    - **Edit Settings** (name, description, cover artwork)
    - **Deduplicate** (removes duplicate track IDs or duplicate `title::artist::duration` entries)
    - **Save Permanent Sort Order** (Title A–Z, Artist A–Z, Duration, or Reverse Order)
    - **Import `.m3u / .m3u8 / .json`** directly into the active playlist
    - **Export `.m3u8` / `.audiogram.json`**
    - **Sync Folders** (reconciles playlist changes back to watched folders)

---

## 6. Cross-Platform Builds, Arch Linux Package & Android APK

- **Desktop & Arch Linux CI/CD Release Workflow** (`.github/workflows/release.yml`, `packaging/arch/`)
  - Builds installers automatically on Git tag push (`v*.*.*`) for **Windows**, **Linux** (`ubuntu-22.04` `.deb` & `.AppImage`), **macOS** (`universal-apple-darwin`), and **Arch Linux** (native `.pkg.tar.zst` archive + `PKGBUILD` built inside `archlinux:base-devel`).
  - Local 1-command Arch/Manjaro/EndeavourOS package build & install via:
    ```bash
    bash packaging/arch/install-arch.sh
    ```
- **Android APK Readiness** (`src-tauri/gen/android/app/build.gradle.kts`, `AndroidManifest.xml`)
  - The Tauri v2 Android project (`com.eg.audiogram`, `minSdk = 24`, `targetSdk = 36`, media playback foreground service & storage permissions) is pre-configured and falls back to the Android debug keystore if `key.properties` is omitted.
  - APKs can be built with Android SDK + NDK installed using:
    ```bash
    pnpm tauri android build --apk
    ```
