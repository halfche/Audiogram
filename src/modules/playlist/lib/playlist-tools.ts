import type { PlaylistEntity } from "@/db/entities";
import type { PlaylistId } from "@/types/ids";
import type { Track } from "@/types/track";
import type { WorkspaceManifest } from "@/services/import/folder-workspace-sync";
import {
  deduplicatePlaylistTracksInDb,
  importFileTracksIntoPlaylistInDb,
  reorderPlaylistByFieldInDb,
  type PermanentSortField,
} from "@/queries/playlist.queries";

export type { PermanentSortField };

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1500);
}

export function deduplicatePlaylistTracks(playlistId: PlaylistId): Promise<number> {
  return deduplicatePlaylistTracksInDb(playlistId);
}

export function reorderPlaylistByField(
  playlistId: PlaylistId,
  field: PermanentSortField,
): Promise<boolean> {
  return reorderPlaylistByFieldInDb(playlistId, field);
}

export function exportPlaylistAsM3u8(playlist: PlaylistEntity, tracks: readonly Track[]): void {
  const lines = ["#EXTM3U", `#PLAYLIST:${playlist.name}`];
  for (const track of tracks) {
    const dur = Math.round(track.duration || 0);
    const label = track.artist ? `${track.artist} - ${track.title}` : track.title;
    lines.push(`#EXTINF:${dur},${label}`);
    lines.push(track.storagePath || `${label}.audio`);
  }
  const safeName = playlist.name.replace(/[<>:"/\\|?*]+/g, "_").trim() || "playlist";
  triggerFileDownload(`${safeName}.m3u8`, `${lines.join("\n")}\n`, "audio/x-mpegurl");
}

export function exportPlaylistAsJson(playlist: PlaylistEntity, tracks: readonly Track[]): void {
  const manifest: WorkspaceManifest = {
    version: 1,
    exportedAt: Date.now(),
    playlists: [{
      name: playlist.name,
      description: playlist.description,
      updatedAt: playlist.updatedAt,
      tracks: tracks.map(t => ({
        relativePath: t.storagePath,
        title: t.title,
        artist: t.artist,
        duration: t.duration,
      })),
    }],
  };
  const safeName = playlist.name.replace(/[<>:"/\\|?*]+/g, "_").trim() || "playlist";
  triggerFileDownload(`${safeName}.audiogram.json`, JSON.stringify(manifest, null, 2), "application/json");
}

export function pickPlaylistImportFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      resolve(file);
    };
    input.type = "file";
    input.accept = ".m3u,.m3u8,.json";
    input.style.display = "none";
    input.addEventListener("change", () => {
      finish(input.files?.[0] ?? null);
      input.remove();
    }, { once: true });
    window.addEventListener("focus", () => {
      window.setTimeout(() => {
        finish(input.files?.[0] ?? null);
        input.remove();
      }, 300);
    }, { once: true });
    document.body.append(input);
    input.click();
  });
}

export async function importFileTracksIntoPlaylist(playlistId: PlaylistId, file: File): Promise<number> {
  const content = await file.text();
  return importFileTracksIntoPlaylistInDb(playlistId, file.name, content);
}
