import { ResultAsync, err, ok, type Result } from "neverthrow";
import { hasLyricsText, parseLyrics, type ParsedLyrics } from "@/modules/player/lib/lrc";
import type { Nullish } from "@/types/utils";

export type LyricsError = | { type: "NOT_FOUND" }
  | { type: "NETWORK"; cause: unknown };

export interface LrcLibLyrics {
  raw: string;
  lyrics: ParsedLyrics;
}

interface LrclibTrack {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  artistName: string;
}

const LRCLIB_BASE = "https://lrclib.net/api";

const FEAT_KEYWORDS = ["feat.", "ft.", "with "] as const;
const VERSION_KEYWORDS = ["remastered", "radio edit", "live", "mono", "deluxe"] as const;

function removeFeatParenthetical(title: string): string {
  let result = "";
  let i = 0;

  while (i < title.length) {
    const ch = title[i];

    if (ch === "(" || ch === "[") {
      const closeChar = ch === "(" ? ")" : "]";
      const closeIdx = title.indexOf(closeChar, i + 1);

      if (closeIdx !== -1) {
        const inner = title.slice(i + 1, closeIdx).trimStart().toLowerCase();
        if (FEAT_KEYWORDS.some(k => inner.startsWith(k))) {
          result = result.trimEnd();
          i = closeIdx + 1;
          continue;
        }
      }
    }

    result += ch;
    i++;
  }

  return result;
}

function removeVersionSuffix(title: string): string {
  let searchFrom = 0;

  while (searchFrom < title.length) {
    const dashIdx = title.indexOf(" - ", searchFrom);
    if (dashIdx === -1) return title;

    const after = title.slice(dashIdx + 3).toLowerCase();
    if (VERSION_KEYWORDS.some(k => after.startsWith(k))) {
      return title.slice(0, dashIdx);
    }

    searchFrom = dashIdx + 3;
  }

  return title;
}

export function cleanTitle(title: string): string {
  return removeVersionSuffix(removeFeatParenthetical(title)).trim();
}

class LyricsFetchError extends Error {
  constructor(readonly info: LyricsError) {
    super(info.type);
  }
}

const fetchJson = <T>(url: string): ResultAsync<T, LyricsError> => {
  return ResultAsync.fromPromise(
    fetch(url).then((res) => {
      if (res.status === 404) throw new LyricsFetchError({ type: "NOT_FOUND" });
      if (!res.ok) throw new LyricsFetchError({ type: "NETWORK", cause: res.statusText });
      return res.json() as Promise<T>;
    }),
    (e): LyricsError => {
      if (e instanceof LyricsFetchError) return e.info;
      return { type: "NETWORK", cause: e };
    },
  );
};

const fetchExact = (title: string, artist: string): ResultAsync<LrclibTrack, LyricsError> => {
  const url = `${LRCLIB_BASE}/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`;
  return fetchJson<LrclibTrack>(url);
};

const fetchFuzzyMatches = (title: string, artist: string): ResultAsync<LrclibTrack[], LyricsError> => {
  const firstWord = cleanTitle(title).split(/\s+/)[0];
  const trackName = `${title} ${firstWord}`;
  const url = `${LRCLIB_BASE}/search?q=${encodeURIComponent(trackName)}`;

  return fetchJson<LrclibTrack[]>(url).map((results) => {
    const artistLower = artist.toLowerCase();

    return results.filter((r) => {
      const candidates = r.artistName.toLowerCase().split(/[,&]/).map(s => s.trim());
      return candidates.some(c => artistLower.includes(c));
    });
  });
};

const usableLyrics = (raw: Nullish<string>): LrcLibLyrics | null => {
  if (!raw) return null;
  const lyrics = parseLyrics(raw);
  return hasLyricsText(lyrics) ? { raw, lyrics } : null;
};

const firstUsableLyrics = (raws: readonly (string | null)[]): LrcLibLyrics | null => {
  for (const raw of raws) {
    const found = usableLyrics(raw);
    if (found) return found;
  }
  return null;
};

const findLrcLibLyrics = async (title: string, artist: string): Promise<Result<LrcLibLyrics, LyricsError>> => {
  const exact = await fetchExact(title, artist);
  const exactTrack = exact.isOk() ? exact.value : null;
  const exactSynced = usableLyrics(exactTrack?.syncedLyrics);
  if (exactSynced) return ok(exactSynced);

  const fuzzy = await fetchFuzzyMatches(title, artist);
  const matches = fuzzy.isOk() ? fuzzy.value : [];
  const found = firstUsableLyrics(matches.map(match => match.syncedLyrics))
    ?? usableLyrics(exactTrack?.plainLyrics)
    ?? firstUsableLyrics(matches.map(match => match.plainLyrics));
  if (found) return ok(found);

  for (const attempt of [exact, fuzzy]) {
    if (attempt.isErr() && attempt.error.type === "NETWORK") return err(attempt.error);
  }
  return err({ type: "NOT_FOUND" });
};

export interface GeneratedLyricsResult extends LrcLibLyrics {
  matchedTitle: string;
  matchedArtist: string;
  isSynced: boolean;
}

export interface GenerateLyricsInput {
  title?: string;
  artist?: string;
  albumName?: string;
  duration?: number;
}

interface LrclibSearchCandidate extends LrclibTrack {
  trackName?: string;
  albumName?: string;
  duration?: number;
}

const UNKNOWN_ARTIST_TOKENS = new Set(["unknown", "unknown artist", "неизвестен", "неизвестный исполнитель", "artist"]);

export function parseTrackSearchHints(input: GenerateLyricsInput): { title: string; artist: string } {
  const rawTitle = (input.title ?? "")
    .replace(/\.(?:mp3|flac|m4a|wav|ogg|opus|aac|alac|wma|aiff|ape)$/i, "")
    .replace(/^\d{1,3}[\s._-]+(?=[a-z\u0400-\u04FF\u0600-\u06FF])/i, "")
    .replace(/_/g, " ")
    .trim();

  const rawArtist = (input.artist ?? "").trim();
  const hasRealArtist = rawArtist.length > 0 && !UNKNOWN_ARTIST_TOKENS.has(rawArtist.toLowerCase());

  if (!hasRealArtist && rawTitle.includes(" - ")) {
    const parts = rawTitle.split(" - ");
    if (parts.length >= 2) {
      const guessedArtist = parts[0].trim();
      const guessedTitle = cleanTitle(parts.slice(1).join(" - ").trim());
      if (guessedArtist && guessedTitle) {
        return { title: guessedTitle, artist: guessedArtist };
      }
    }
  }

  return {
    title: cleanTitle(rawTitle || input.title || ""),
    artist: hasRealArtist ? rawArtist : "",
  };
}

function scoreCandidate(
  candidate: LrclibSearchCandidate,
  title: string,
  artist: string,
  duration?: number,
): { parsed: LrcLibLyrics; score: number; isSynced: boolean } | null {
  const synced = usableLyrics(candidate.syncedLyrics);
  const plain = synced ? null : usableLyrics(candidate.plainLyrics);
  const parsed = synced ?? plain;
  if (!parsed) return null;

  let score = synced ? 1000 : 100;
  const candArtist = candidate.artistName.toLowerCase();
  const candTitle = (candidate.trackName ?? "").toLowerCase();
  const targetTitle = title.toLowerCase();
  const targetArtist = artist.toLowerCase();

  if (targetTitle && candTitle.includes(targetTitle)) score += 160;
  if (targetArtist && candArtist.includes(targetArtist)) score += 180;
  if (duration && candidate.duration) {
    const diff = Math.abs(candidate.duration - duration);
    if (diff <= 3) score += 220;
    else if (diff <= 8) score += 110;
    else if (diff > 25) score -= 120;
  }

  return { parsed, score, isSynced: Boolean(synced) };
}

interface CandidateMatch {
  candidate: LrclibSearchCandidate;
  parsed: LrcLibLyrics;
  score: number;
  isSynced: boolean;
}

async function queryExactLyrics(
  title: string,
  artist: string,
  duration?: number,
): Promise<{ result?: GeneratedLyricsResult; networkError?: LyricsError }> {
  const durationQuery = duration && duration > 0 ? `&duration=${Math.round(duration)}` : "";
  const exactUrl = `${LRCLIB_BASE}/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}${durationQuery}`;
  const exact = await fetchJson<LrclibSearchCandidate>(exactUrl);

  if (exact.isErr()) {
    return exact.error.type === "NETWORK" ? { networkError: exact.error } : {};
  }

  const synced = usableLyrics(exact.value.syncedLyrics);
  if (!synced) return {};

  return {
    result: {
      ...synced,
      matchedTitle: exact.value.trackName || title,
      matchedArtist: exact.value.artistName || artist,
      isSynced: true,
    },
  };
}

async function searchBestLyricsCandidate(
  query: string,
  title: string,
  artist: string,
  duration?: number,
): Promise<{ best: CandidateMatch | null; networkError?: LyricsError }> {
  const searchRes = await fetchJson<LrclibSearchCandidate[]>(`${LRCLIB_BASE}/search?q=${encodeURIComponent(query)}`);
  if (searchRes.isErr()) {
    return {
      best: null,
      networkError: searchRes.error.type === "NETWORK" ? searchRes.error : undefined,
    };
  }

  let best: CandidateMatch | null = null;
  for (const candidate of searchRes.value) {
    const evaluated = scoreCandidate(candidate, title, artist, duration);
    if (evaluated && (!best || evaluated.score > best.score)) {
      best = { candidate, ...evaluated };
    }
  }
  return { best };
}

export async function generateSyncedLyricsForTrack(
  input: GenerateLyricsInput,
): Promise<Result<GeneratedLyricsResult, LyricsError>> {
  const { title, artist } = parseTrackSearchHints(input);
  if (!title) return err({ type: "NOT_FOUND" });

  let networkFailure: LyricsError | null = null;

  if (artist) {
    const exact = await queryExactLyrics(title, artist, input.duration);
    if (exact.result) return ok(exact.result);
    if (exact.networkError) networkFailure = exact.networkError;
  }

  const queries = artist ? [`${artist} ${title}`, title] : [title];
  let best: CandidateMatch | null = null;

  for (const q of queries) {
    const res = await searchBestLyricsCandidate(q, title, artist, input.duration);
    if (res.networkError) networkFailure = res.networkError;
    if (res.best && (!best || res.best.score > best.score)) best = res.best;
    if (best?.isSynced) break;
  }

  if (best) {
    return ok({
      ...best.parsed,
      matchedTitle: best.candidate.trackName || title,
      matchedArtist: best.candidate.artistName || artist,
      isSynced: best.isSynced,
    });
  }

  return networkFailure ? err(networkFailure) : err({ type: "NOT_FOUND" });
}

export const fetchLrcLibLyrics = (title: string, artist: string): ResultAsync<LrcLibLyrics, LyricsError> =>
  new ResultAsync(findLrcLibLyrics(cleanTitle(title), artist));
