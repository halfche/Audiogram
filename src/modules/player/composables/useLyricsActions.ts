import { computed, ref } from "vue";
import { useQueryClient } from "@tanstack/vue-query";
import { useI18n } from "vue-i18n";
import { reportError } from "@/app/error-feedback";
import { toaster } from "@/app/toaster";
import { storageService } from "@/db/storage";
import { formatError } from "@/lib/errors";
import { valueOrThrow } from "@/lib/errors/unwrap";
import { getLogger } from "@/lib/logger";
import { searchTrackCoverOnline } from "@/modules/covers/service/cover-search.service";
import { useQueueStore } from "@/modules/queue/store/queue.store";
import { useAttachTrackLyrics } from "@/modules/tracks/composables/useAttachTrackLyrics";
import {
  applyCoverBlobToTrack,
  attachTrackLyricsAndSync,
  detachTrackLyricsAndSync,
  getTrackEntityById,
  setTrackLyricsOffsetAndSync,
} from "@/queries/track.queries";
import { deleteOwnedLyricsFile } from "@/services/track-files";
import { generateSyncedLyricsForTrack } from "../service/lyrics.service";
import { useLyricsStore } from "../store/lyrics.store";
import { usePlayerStore } from "../store/player.store";
import { isLibraryTrack, type PlayerTrack, type Track } from "@/types/track";

let deletions = 0;

export const useLyricsActions = () => {
  const queryClient = useQueryClient();
  const queueStore = useQueueStore();
  const playerStore = usePlayerStore();
  const lyricsStore = useLyricsStore();
  const { t } = useI18n();
  const { attachTrackLyrics, isAttachingLyrics } = useAttachTrackLyrics();
  const running = ref(0);
  const isGenerating = ref(false);
  const isFindingCover = ref(false);

  const isPending = computed(() =>
    running.value > 0 || isAttachingLyrics.value || isGenerating.value || isFindingCover.value,
  );

  const run = async <T>(action: () => Promise<T>): Promise<T> => {
    running.value++;
    try {
      return await action();
    }
    finally {
      running.value--;
    }
  };

  const isPlaying = (track: Track) => {
    const current = playerStore.currentTrack;
    return isLibraryTrack(current) && current.id === track.id;
  };

  // The queue patch announces no track change, and a rewritten file keeps its path.
  const present = (next: Track) => {
    queueStore.syncTrackMetadata(next);
    if (!isPlaying(next)) return;
    lyricsStore.reload()
      .catch(error => getLogger().error(`[Lyrics] Reloading lyrics failed: ${formatError(error)}`));
  };

  const saveText = (track: Track, text: string, { resetOffset = false }: { resetOffset?: boolean } = {}): Promise<Track> =>
    run(async () => {
      try {
        const lyricsPath = valueOrThrow(await storageService.saveFile(`lyrics/${track.id}.lrc`, new Blob([text], { type: "text/plain" })));

        const next = await attachTrackLyricsAndSync(queryClient, track, {
          lyricsPath,
          lyricsFileName: null,
          lyricsOffsetMs: resetOffset ? 0 : undefined,
        });
        present(next);
        toaster.add({ title: t("lyrics.saved"), color: "success" });
        return next;
      }
      catch (error) {
        reportError(error, { title: t("lyrics.saveFailed"), scope: "Lyrics" });
        throw error;
      }
    });

  // The attach mutation reports its own failures.
  const attachFile = (track: Track): Promise<Track | null> => attachTrackLyrics(track).catch(() => null);

  const generateLyrics = async (target: PlayerTrack): Promise<boolean> => {
    if (isGenerating.value) return false;
    isGenerating.value = true;
    try {
      const duration = target.duration && target.duration > 0 ? target.duration : undefined;
      const found = await generateSyncedLyricsForTrack({
        title: target.title,
        artist: target.artist,
        duration,
      });

      if (found.isErr()) {
        if (found.error.type === "NETWORK") {
          reportError(null, { title: t("lyrics.emptyState.network"), scope: "Lyrics" });
        }
        else {
          toaster.add({ title: t("lyrics.generateNotFound"), color: "neutral" });
        }
        return false;
      }

      const generated = found.value;
      if (isLibraryTrack(target)) {
        const lyricsPath = valueOrThrow(
          await storageService.saveFile(`lyrics/${target.id}.lrc`, new Blob([generated.raw], { type: "text/plain" })),
        );
        const next = await attachTrackLyricsAndSync(queryClient, target, {
          lyricsPath,
          lyricsFileName: `${generated.matchedTitle || target.title}.lrc`,
          lyricsOffsetMs: 0,
        });
        present(next);
      }
      else {
        lyricsStore.setAdHocLyrics({
          status: "ready",
          lyrics: generated.lyrics,
          raw: generated.raw,
          source: { type: "lrclib" },
        });
      }

      toaster.add({
        title: generated.isSynced ? t("lyrics.generatedSynced") : t("lyrics.generatedPlain"),
        color: "success",
      });
      return true;
    }
    catch (error) {
      reportError(error, { title: t("lyrics.generateFailed"), scope: "Lyrics" });
      return false;
    }
    finally {
      isGenerating.value = false;
    }
  };

  const findAndApplyCover = async (target: PlayerTrack): Promise<boolean> => {
    if (isFindingCover.value) return false;
    isFindingCover.value = true;
    try {
      const duration = target.duration && target.duration > 0 ? target.duration : undefined;
      const result = await searchTrackCoverOnline({
        title: target.title,
        artist: target.artist,
        duration,
      });

      if (!result) {
        toaster.add({ title: t("lyrics.coverNotFound"), color: "neutral" });
        return false;
      }

      if (isLibraryTrack(target)) {
        await applyCoverBlobToTrack(target, result.blob);
        queueStore.syncTrackMetadata({ ...target });
      }
      else {
        toaster.add({ title: t("lyrics.coverLibraryOnly"), color: "neutral" });
        return false;
      }

      toaster.add({ title: t("lyrics.coverApplied"), color: "success" });
      return true;
    }
    catch (error) {
      reportError(error, { title: t("lyrics.coverSearchFailed"), scope: "CoverSearch" });
      return false;
    }
    finally {
      isFindingCover.value = false;
    }
  };

  const deleteLyrics = async (track: Track): Promise<void> => {
    const lyricsPath = track.lyricsPath;
    if (!lyricsPath) return;
    const snapshot = {
      lyricsPath,
      lyricsFileName: track.lyricsFileName ?? null,
      lyricsOffsetMs: track.lyricsOffsetMs ?? 0,
    };

    const detached = await run(() => detachTrackLyricsAndSync(queryClient, track)).catch((error: unknown) => {
      reportError(error, { title: t("lyrics.deleteFailed"), scope: "Lyrics" });
      return null;
    });
    if (!detached) return;
    present(detached);

    let undone = false;

    const restore = async () => {
      present(await run(() => attachTrackLyricsAndSync(queryClient, detached, snapshot)));
    };

    // New lyrics written while the toast was open reuse the same path.
    const purge = async () => {
      const row = await getTrackEntityById(track.id);
      if (row?.lyricsPath === lyricsPath) return;
      await deleteOwnedLyricsFile(lyricsPath);
    };

    toaster.add({
      id: `lyrics-deleted-${++deletions}`,
      title: t("lyrics.deleted"),
      color: "success",
      actions: [{
        label: t("common.undo"),
        onClick: () => {
          undone = true;
          restore().catch((error: unknown) => {
            reportError(error, { title: t("lyrics.restoreFailed"), scope: "Lyrics" });
          });
        },
      }],
      onClose: () => {
        if (undone) return;
        purge().catch((error: unknown) => {
          getLogger().warn(`[Lyrics] Deleting ${lyricsPath} failed: ${formatError(error)}`);
        });
      },
    });
  };

  const removeMissing = async (track: Track): Promise<void> => {
    try {
      present(await run(() => detachTrackLyricsAndSync(queryClient, track)));
    }
    catch (error) {
      reportError(error, { title: t("lyrics.removeFailed"), scope: "Lyrics" });
    }
  };

  const setOffset = (track: Track, offsetMs: number): Promise<Track> =>
    run(async () => {
      try {
        const next = await setTrackLyricsOffsetAndSync(queryClient, track, offsetMs);
        queueStore.syncTrackMetadata(next);
        return next;
      }
      catch (error) {
        reportError(error, { title: t("lyrics.timingSaveFailed"), scope: "Lyrics" });
        throw error;
      }
    });

  return {
    saveText,
    attachFile,
    generateLyrics,
    findAndApplyCover,
    deleteLyrics,
    removeMissing,
    setOffset,
    isPending,
    isGenerating,
    isFindingCover,
  };
};
