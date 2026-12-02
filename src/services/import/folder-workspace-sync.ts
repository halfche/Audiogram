import { exists, mkdir, readDir, readFile, writeFile } from "@tauri-apps/plugin-fs";
import type { PlaylistEntity, TrackEntity } from "@/db/entities";
import { playlistRepository, trackRepository } from "@/db/repositories";
import { normalizePath } from "@/lib/files/filterFiles";
import { platformCaps } from "@/lib/environment/platformCaps";
import { getLogger } from "@/lib/logger";
import { formatError } from "@/lib/errors";
import { PlaylistId, type TrackId } from "@/types/ids";
import type { WatchedFolder } from "@/modules/watched-folders/types";

const WORKSPACE_SYNC_STORAGE_KEY = "audiogram:workspace-playlist-sync";
const AUDIOGRAM_DIR = ".audiogram";
const WORKSPACE_FILE = "workspace.json";
const PLAYLISTS_DIR = "playlists";

export interface WorkspacePlaylistTrackRef {
  relativePath?: string;
  fingerprint?: string;
  title: string;
  artist: string;
  duration: number;
}

export interface WorkspacePlaylistEntry {
  name: string;
  description?: string;
  updatedAt: number;
  tracks: WorkspacePlaylistTrackRef[];
}

export interface WorkspaceManifest {
  version: 1;
  exportedAt: number;
  playlists: WorkspacePlaylistEntry[];
}

export interface WorkspaceSyncSummary {
  exportedPlaylists: number;
  importedPlaylists: number;
  addedTracksToPlaylists: number;
}

export function isWorkspacePlaylistSyncEnabled(): boolean {
  try {
    const raw = localStorage.getItem(WORKSPACE_SYNC_STORAGE_KEY);
    if (raw === "false") return false;
  }
  catch {
    // Ignore storage restriction
  }
  return true;
}

export function setWorkspacePlaylistSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WORKSPACE_SYNC_STORAGE_KEY, String(enabled));
  }
  catch {
    // Ignore storage restriction
  }
}

function safeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, "_").replace(/\s+/g, " ").trim() || "playlist";
}

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end--;
  return value.slice(0, end);
}

function toRelativePath(storagePath: string | undefined, folderPath: string): string | undefined {
  if (!storagePath) return undefined;
  const normStorage = normalizePath(storagePath);
  const normFolder = trimTrailingSlashes(normalizePath(folderPath));
  if (normStorage.startsWith(`${normFolder}/`)) {
    return normStorage.slice(normFolder.length + 1);
  }
  return undefined;
}

function encodePlaylistM3u8(name: string, tracks: TrackEntity[], folderPath?: string): string {
  const lines = ["#EXTM3U", `#PLAYLIST:${name}`];
  for (const track of tracks) {
    const dur = Math.round(track.duration || 0);
    const label = track.artistName ? `${track.artistName} - ${track.title}` : track.title;
    lines.push(`#EXTINF:${dur},${label}`);
    const rel = folderPath ? toRelativePath(track.storagePath, folderPath) : undefined;
    lines.push(rel ?? track.storagePath ?? `${label}.audio`);
  }
  return `${lines.join("\n")}\n`;
}

export function parseM3uLines(content: string): Array<{ pathOrTitle: string; extTitle?: string }> {
  const lines = content.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const items: Array<{ pathOrTitle: string; extTitle?: string }> = [];
  let pendingTitle: string | undefined;

  for (const line of lines) {
    if (line.startsWith("#EXTINF:")) {
      const commaIdx = line.indexOf(",");
      pendingTitle = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : undefined;
      continue;
    }
    if (line.startsWith("#")) continue;
    items.push({ pathOrTitle: normalizePath(line), extTitle: pendingTitle });
    pendingTitle = undefined;
  }
  return items;
}

function resolveTrackIdForRef(
  ref: WorkspacePlaylistTrackRef,
  folderPath: string | null,
  tracksByPath: Map<string, TrackEntity>,
  tracksByFp: Map<string, TrackEntity>,
  tracksByKey: Map<string, TrackEntity>,
): TrackId | null {
  if (ref.relativePath && folderPath) {
    const abs = normalizePath(`${folderPath}/${ref.relativePath}`);
    const byPath = tracksByPath.get(abs);
    if (byPath) return byPath.id;
  }
  if (ref.fingerprint) {
    const byFp = tracksByFp.get(ref.fingerprint);
    if (byFp) return byFp.id;
  }
  const key = `${ref.title.toLowerCase()}::${ref.artist.toLowerCase()}`;
  const byTitleArtist = tracksByKey.get(key);
  if (byTitleArtist) return byTitleArtist.id;

  if (ref.relativePath) {
    const fileName = ref.relativePath.split("/").pop()?.toLowerCase();
    if (fileName) {
      for (const track of tracksByPath.values()) {
        if (track.storagePath?.toLowerCase().endsWith(`/${fileName}`)) {
          return track.id;
        }
      }
    }
  }
  return null;
}

function buildLookupMaps(allTracks: TrackEntity[]) {
  const tracksByPath = new Map<string, TrackEntity>();
  const tracksByFp = new Map<string, TrackEntity>();
  const tracksByKey = new Map<string, TrackEntity>();

  for (const track of allTracks) {
    if (track.storagePath) {
      tracksByPath.set(normalizePath(track.storagePath), track);
    }
    if (track.fingerprint) {
      tracksByFp.set(track.fingerprint, track);
    }
    tracksByKey.set(`${track.title.toLowerCase()}::${track.artistName.toLowerCase()}`, track);
  }
  return { tracksByPath, tracksByFp, tracksByKey };
}

export async function buildWorkspaceManifest(folderPath?: string): Promise<WorkspaceManifest> {
  const [playlists, allTracks] = await Promise.all([
    playlistRepository.findAll(),
    trackRepository.findAll(),
  ]);
  const trackMap = new Map(allTracks.map(track => [track.id, track]));

  const entries: WorkspacePlaylistEntry[] = [];
  for (const playlist of playlists) {
    const refs: WorkspacePlaylistTrackRef[] = [];
    for (const id of playlist.trackIds) {
      const track = trackMap.get(id);
      if (!track) continue;
      if (folderPath && !toRelativePath(track.storagePath, folderPath)) {
        continue;
      }
      refs.push({
        relativePath: folderPath ? toRelativePath(track.storagePath, folderPath) : track.storagePath,
        fingerprint: track.fingerprint,
        title: track.title,
        artist: track.artistName,
        duration: track.duration,
      });
    }
    if (!folderPath || refs.length > 0) {
      entries.push({
        name: playlist.name,
        description: playlist.description,
        updatedAt: playlist.updatedAt,
        tracks: refs,
      });
    }
  }

  return {
    version: 1,
    exportedAt: Date.now(),
    playlists: entries,
  };
}

export async function applyWorkspaceManifest(
  manifest: WorkspaceManifest,
  folderPath: string | null = null,
): Promise<{ importedPlaylists: number; addedTracksToPlaylists: number }> {
  if (manifest.playlists.length === 0) {
    return { importedPlaylists: 0, addedTracksToPlaylists: 0 };
  }

  const [allTracks, existingPlaylists] = await Promise.all([
    trackRepository.findAll(),
    playlistRepository.findAll(),
  ]);
  const { tracksByPath, tracksByFp, tracksByKey } = buildLookupMaps(allTracks);
  const existingByName = new Map(existingPlaylists.map(p => [p.name.trim().toLowerCase(), p]));

  let importedPlaylists = 0;
  let addedTracksToPlaylists = 0;

  for (const entry of manifest.playlists) {
    const resolvedIds: TrackId[] = [];
    for (const ref of entry.tracks) {
      const id = resolveTrackIdForRef(ref, folderPath, tracksByPath, tracksByFp, tracksByKey);
      if (id && !resolvedIds.includes(id)) {
        resolvedIds.push(id);
      }
    }

    if (resolvedIds.length === 0 && entry.tracks.length > 0) continue;

    const existing = existingByName.get(entry.name.trim().toLowerCase());
    if (!existing) {
      const now = Date.now();
      const created: PlaylistEntity = {
        id: PlaylistId(crypto.randomUUID()),
        name: entry.name.trim() || "Imported Playlist",
        description: entry.description,
        trackIds: resolvedIds,
        addedAt: now,
        updatedAt: entry.updatedAt || now,
      };
      await playlistRepository.create(created);
      existingByName.set(created.name.toLowerCase(), created);
      importedPlaylists++;
      addedTracksToPlaylists += resolvedIds.length;
    }
    else {
      const added = await playlistRepository.addTracks(existing.id, resolvedIds);
      addedTracksToPlaylists += added.length;
    }
  }

  return { importedPlaylists, addedTracksToPlaylists };
}

async function importLooseM3uPlaylistsFromFolder(
  folderPath: string,
  allTracks: TrackEntity[],
): Promise<{ importedPlaylists: number; addedTracksToPlaylists: number }> {
  const normFolder = normalizePath(folderPath);
  const { tracksByPath, tracksByFp, tracksByKey } = buildLookupMaps(allTracks);
  const existingPlaylists = await playlistRepository.findAll();
  const existingByName = new Map(existingPlaylists.map(p => [p.name.trim().toLowerCase(), p]));
  const decoder = new TextDecoder();

  let importedPlaylists = 0;
  let addedTracksToPlaylists = 0;

  const entries = await readDir(normFolder).catch(() => []);
  const m3uFiles = entries.filter(e => e.isFile && /\.(?:m3u8?|M3U8?)$/.test(e.name));

  for (const file of m3uFiles) {
    try {
      const rawBytes = await readFile(`${normFolder}/${file.name}`);
      const items = parseM3uLines(decoder.decode(rawBytes));
      const trackIds: TrackId[] = [];
      for (const item of items) {
        const ref: WorkspacePlaylistTrackRef = {
          relativePath: item.pathOrTitle,
          title: item.extTitle?.split(" - ").slice(1).join(" - ").trim() ?? item.pathOrTitle,
          artist: item.extTitle?.includes(" - ") ? item.extTitle.split(" - ")[0].trim() : "",
          duration: 0,
        };
        const resolved = resolveTrackIdForRef(ref, normFolder, tracksByPath, tracksByFp, tracksByKey);
        if (resolved && !trackIds.includes(resolved)) {
          trackIds.push(resolved);
        }
      }
      if (trackIds.length === 0) continue;

      const baseName = file.name.replace(/\.(?:m3u8?|M3U8?)$/i, "").trim();
      const existing = existingByName.get(baseName.toLowerCase());
      if (!existing) {
        const now = Date.now();
        const created: PlaylistEntity = {
          id: PlaylistId(crypto.randomUUID()),
          name: baseName,
          trackIds,
          addedAt: now,
          updatedAt: now,
        };
        await playlistRepository.create(created);
        existingByName.set(baseName.toLowerCase(), created);
        importedPlaylists++;
        addedTracksToPlaylists += trackIds.length;
      }
      else {
        const added = await playlistRepository.addTracks(existing.id, trackIds);
        addedTracksToPlaylists += added.length;
      }
    }
    catch (error) {
      getLogger().warn(`[WorkspaceSync] Importing ${file.name} failed: ${formatError(error)}`);
    }
  }

  return { importedPlaylists, addedTracksToPlaylists };
}

export async function exportWorkspaceToWatchedFolder(folderPath: string): Promise<number> {
  if (!platformCaps.hasFs) return 0;

  const normFolder = trimTrailingSlashes(normalizePath(folderPath));
  if (!(await exists(normFolder))) return 0;

  const metaDir = `${normFolder}/${AUDIOGRAM_DIR}`;
  const playlistsDir = `${metaDir}/${PLAYLISTS_DIR}`;
  await mkdir(playlistsDir, { recursive: true });

  const manifest = await buildWorkspaceManifest(normFolder);
  const encoder = new TextEncoder();

  await writeFile(
    `${metaDir}/${WORKSPACE_FILE}`,
    encoder.encode(JSON.stringify(manifest, null, 2)),
  );

  const [playlists, allTracks] = await Promise.all([
    playlistRepository.findAll(),
    trackRepository.findAll(),
  ]);
  const trackMap = new Map(allTracks.map(t => [t.id, t]));

  let written = 0;
  for (const playlist of playlists) {
    const folderTracks = playlist.trackIds
      .map(id => trackMap.get(id))
      .filter((t): t is TrackEntity => Boolean(t && toRelativePath(t.storagePath, normFolder)));
    if (folderTracks.length === 0) continue;

    const m3u = encodePlaylistM3u8(playlist.name, folderTracks, normFolder);
    await writeFile(`${playlistsDir}/${safeFileName(playlist.name)}.m3u8`, encoder.encode(m3u));
    written++;
  }
  return written;
}

export async function syncWorkspaceForFolders(folders: readonly WatchedFolder[]): Promise<WorkspaceSyncSummary> {
  const summary: WorkspaceSyncSummary = {
    exportedPlaylists: 0,
    importedPlaylists: 0,
    addedTracksToPlaylists: 0,
  };
  if (!platformCaps.hasFs || folders.length === 0) return summary;

  const allTracks = await trackRepository.findAll();
  const decoder = new TextDecoder();

  for (const folder of folders) {
    const normFolder = trimTrailingSlashes(normalizePath(folder.path));
    try {
      if (!(await exists(normFolder))) continue;

      const manifestPath = `${normFolder}/${AUDIOGRAM_DIR}/${WORKSPACE_FILE}`;
      if (await exists(manifestPath)) {
        const raw = await readFile(manifestPath);
        const manifest = JSON.parse(decoder.decode(raw)) as WorkspaceManifest;
        const res = await applyWorkspaceManifest(manifest, normFolder);
        summary.importedPlaylists += res.importedPlaylists;
        summary.addedTracksToPlaylists += res.addedTracksToPlaylists;
      }

      const m3uRes = await importLooseM3uPlaylistsFromFolder(normFolder, allTracks);
      summary.importedPlaylists += m3uRes.importedPlaylists;
      summary.addedTracksToPlaylists += m3uRes.addedTracksToPlaylists;

      summary.exportedPlaylists += await exportWorkspaceToWatchedFolder(normFolder);
    }
    catch (error) {
      getLogger().warn(`[WorkspaceSync] Syncing folder ${folder.path} failed: ${formatError(error)}`);
    }
  }

  return summary;
}
