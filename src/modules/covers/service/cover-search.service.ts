import { parseTrackSearchHints } from "@/modules/player/service/lyrics.service";

export interface FoundCoverResult {
  blob: Blob;
  sourceUrl: string;
  matchedTitle: string;
  matchedArtist: string;
}

interface ItunesTrackResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackTimeMillis?: number;
}

interface ItunesSearchResponse {
  results?: ItunesTrackResult[];
}

interface MusicBrainzRecordingResponse {
  recordings?: Array<{
    title?: string;
    releases?: Array<{ id?: string; title?: string }>;
  }>;
}

const REQUEST_TIMEOUT_MS = 10_000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  }
  finally {
    window.clearTimeout(timer);
  }
}

async function downloadImageBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/") || blob.size < 1024) return null;
    return blob;
  }
  catch {
    return null;
  }
}

function scoreItunesMatch(item: ItunesTrackResult, title: string, artist: string, durationSec?: number): number {
  let score = 0;
  const itemTitle = (item.trackName ?? "").toLowerCase();
  const itemArtist = (item.artistName ?? "").toLowerCase();
  const qTitle = title.toLowerCase();
  const qArtist = artist.toLowerCase();

  if (qTitle && itemTitle === qTitle) score += 120;
  else if (qTitle && itemTitle.includes(qTitle)) score += 75;

  if (qArtist && itemArtist.includes(qArtist)) score += 140;

  if (durationSec && item.trackTimeMillis) {
    const diff = Math.abs(item.trackTimeMillis / 1000 - durationSec);
    if (diff <= 4) score += 100;
    else if (diff <= 10) score += 45;
  }
  return score;
}

async function searchItunesCover(
  title: string,
  artist: string,
  duration?: number,
): Promise<FoundCoverResult | null> {
  const term = [artist, title].filter(Boolean).join(" ").trim();
  if (!term) return null;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=8`;
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const data = await res.json() as ItunesSearchResponse;
    const items = (data.results ?? []).filter(item => Boolean(item.artworkUrl100 || item.artworkUrl60));
    if (items.length === 0) return null;

    items.sort((a, b) => scoreItunesMatch(b, title, artist, duration) - scoreItunesMatch(a, title, artist, duration));
    const best = items[0];
    const baseArt = best.artworkUrl100 ?? best.artworkUrl60 ?? "";
    if (!baseArt) return null;

    const hiResUrl = baseArt.replace(/\/\d+x\d+bb\./i, "/1000x1000bb.");
    const midResUrl = baseArt.replace(/\/\d+x\d+bb\./i, "/600x600bb.");
    const blob = (await downloadImageBlob(hiResUrl))
      ?? (await downloadImageBlob(midResUrl))
      ?? (await downloadImageBlob(baseArt));

    if (!blob) return null;
    return {
      blob,
      sourceUrl: hiResUrl,
      matchedTitle: best.trackName ?? title,
      matchedArtist: best.artistName ?? artist,
    };
  }
  catch {
    return null;
  }
}

async function searchMusicBrainzCover(title: string, artist: string): Promise<FoundCoverResult | null> {
  const queryParts = [`recording:"${title.replace(/"/g, "")}"`];
  if (artist) {
    queryParts.push(`artist:"${artist.replace(/"/g, "")}"`);
  }
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(queryParts.join(" AND "))}&fmt=json&limit=4`;

  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const data = await res.json() as MusicBrainzRecordingResponse;

    for (const recording of data.recordings ?? []) {
      for (const release of recording.releases ?? []) {
        if (!release.id) continue;
        const caaUrl = `https://coverartarchive.org/release/${release.id}/front-500`;
        const blob = await downloadImageBlob(caaUrl);
        if (blob) {
          return {
            blob,
            sourceUrl: caaUrl,
            matchedTitle: recording.title ?? title,
            matchedArtist: artist,
          };
        }
      }
    }
    return null;
  }
  catch {
    return null;
  }
}

export async function searchTrackCoverOnline(input: {
  title?: string;
  artist?: string;
  albumName?: string;
  duration?: number;
}): Promise<FoundCoverResult | null> {
  const { title, artist } = parseTrackSearchHints(input);
  if (!title) return null;

  const itunesMatch = await searchItunesCover(title, artist, input.duration);
  if (itunesMatch) return itunesMatch;

  return searchMusicBrainzCover(title, artist);
}
