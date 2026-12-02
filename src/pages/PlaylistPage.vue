<template>
  <div
    class="track-list-grid flex-1 min-h-0"
  >
    <template v-if="isLoading">
      <div class="flex items-center justify-center h-full">
        <Spinner class="size-8 text-muted-foreground" />
      </div>
    </template>

    <template v-else-if="isError">
      <PageErrorState
        :message="errorMessage"
        @retry="refetch"
      />
    </template>

    <template v-else-if="playlistData">
      <TrackContextMenu
        context="playlist"
        :playlist-id="playlist?.id"
        :is-playlist-owner="canRemoveTracks"
      >
        <VirtualScrollable
          ref="scrollableRef"
          :items="tracks"
          :get-item-key="getTrackKey"
          :item-height="56"
          :load-more-offset="120"
          :padding-top="8"
          :padding-bottom="8"
          sticky-offset="72px"
          :loading="isTracksLoading || isFetchingNextPage"
          class="h-full bg-card [--sticky-surface:var(--card)]"
          @load-more="handleLoadMore"
        >
          <template #before>
            <MediaHero
              v-model:filter="searchQuery"
              :data="playlistData"
              :has-tracks="tracks.length > 0"
              :is-library-entity="!!playlist"
              :filterable="!!playlist"
              :catalog-route="catalogViewRoute('playlist', playlistId, !!playlist)"
              :like="playlistData.isOwner ? undefined : like.state.value"
              :can-delete-at-source="canDeleteAtSource"
              :can-add-tracks="!!playlist"
              @play="handlePlayAll"
              @shuffle="handleShuffle"
              @edit="openEditDialog"
              @delete="openDeleteDialog"
              @add-to-queue="handleAddToQueue"
              @add-tracks="openAddTracksPanel"
            />

            <div
              v-if="playlist"
              class="flex flex-wrap items-center gap-2 px-4 pt-1 pb-3 sm:px-6"
            >
              <Button
                variant="subtle"
                color="neutral"
                size="sm"
                :disabled="isToolBusy"
                @click="openEditDialog"
              >
                <IconAdjustmentsHorizontal class="size-4" />
                {{ $t("playlist.editSettings") }}
              </Button>

              <Button
                variant="subtle"
                color="neutral"
                size="sm"
                :disabled="isToolBusy || trackCount < 2"
                @click="handleDeduplicate"
              >
                <IconCopyX class="size-4" />
                {{ $t("playlist.deduplicate") }}
              </Button>

              <MenuTrigger as-child>
                <Button
                  variant="subtle"
                  color="neutral"
                  size="sm"
                  :disabled="isToolBusy || trackCount < 2"
                >
                  <IconArrowsSort class="size-4" />
                  {{ $t("playlist.sortOrder") }}
                </Button>
              </MenuTrigger>
              <Menu
                anchor="bottom start"
                self="top start"
              >
                <MenuItem @click="handleSortPermanent('title')">
                  {{ $t("playlist.sortTitle") }}
                </MenuItem>
                <MenuItem @click="handleSortPermanent('artist')">
                  {{ $t("playlist.sortArtist") }}
                </MenuItem>
                <MenuItem @click="handleSortPermanent('duration')">
                  {{ $t("playlist.sortDuration") }}
                </MenuItem>
                <MenuSeparator />
                <MenuItem @click="handleSortPermanent('reverse')">
                  {{ $t("playlist.sortReverse") }}
                </MenuItem>
              </Menu>

              <Button
                variant="subtle"
                color="neutral"
                size="sm"
                :disabled="isToolBusy"
                @click="handleImportPlaylist"
              >
                <IconFileImport class="size-4" />
                {{ $t("playlist.importPlaylist") }}
              </Button>

              <MenuTrigger as-child>
                <Button
                  variant="subtle"
                  color="neutral"
                  size="sm"
                  :disabled="isToolBusy || trackCount === 0"
                >
                  <IconFileExport class="size-4" />
                  {{ $t("playlist.exportPlaylist") }}
                </Button>
              </MenuTrigger>
              <Menu
                anchor="bottom start"
                self="top start"
              >
                <MenuItem @click="handleExportM3u8">
                  {{ $t("playlist.exportM3u8") }}
                </MenuItem>
                <MenuItem @click="handleExportJson">
                  {{ $t("playlist.exportJson") }}
                </MenuItem>
              </Menu>

              <Button
                v-if="platformCaps.hasFs"
                variant="subtle"
                color="neutral"
                size="sm"
                :disabled="isToolBusy"
                @click="handleSyncFoldersWorkspace"
              >
                <IconRefresh
                  class="size-4"
                  :class="{ 'animate-spin': isToolBusy }"
                />
                {{ $t("playlist.syncFolders") }}
              </Button>
            </div>
          </template>

          <template
            v-if="!isMobileLayout"
            #sticky
          >
            <LibrarySortHeader
              v-model:sort-key="sortKey"
              :sortable="canSort"
            />
          </template>

          <template #default="{ item, index }">
            <div class="px-4">
              <TrackExpanded
                :track="item"
                :index="index + 1"
                :is-active="currentTrackId === item.id"
                menu-target="playlist"
                @play="handlePlayTrack(index)"
              />
            </div>
          </template>

          <template
            v-if="isFetchNextPageError"
            #load-more-error
          >
            <LoadMoreError @retry="handleLoadMore" />
          </template>

          <template #loader>
            <div class="flex items-center px-4 flex-col w-full">
              <TrackRowLoading />
            </div>
          </template>
        </VirtualScrollable>
      </TrackContextMenu>

      <TrackDropdown
        context="playlist"
        :playlist-id="playlist?.id"
        :is-playlist-owner="canRemoveTracks"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import LoadMoreError from "@/components/common/LoadMoreError.vue";
import { computed, ref, useTemplateRef } from "vue";
import { loadErrorText, reportError } from "@/app/error-feedback";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useDeviceLayout } from "@/composables/useDeviceLayout";
import { catalogViewRoute } from "@/app/router/route-locations";
import { useScrollRestoration } from "@/components/ui/scrollable/useScrollRestoration";
import VirtualScrollable from "@/components/ui/scrollable/VirtualScrollable.vue";
import PageErrorState from "@/components/common/PageErrorState.vue";
import { useEntityPlayback } from "@/modules/player/composables/useEntityPlayback";
import type { QueueSource } from "@/modules/queue/types";
import { useRightPanelStore } from "@/modules/right-panel/store/right-panel.store";
import TrackContextMenu from "@/modules/tracks/components/menu/context-menu/TrackContextMenu.vue";
import TrackDropdown from "@/modules/tracks/components/menu/dropdown/TrackDropdown.vue";
import { usePlaylistPage } from "@/modules/playlist/composables/usePlaylistPage";
import { useEntityLike } from "@/modules/sources/composables/useEntityLike";
import MediaHero from "@/modules/media-hero/components/MediaHero.vue";
import TrackRowLoading from "@/modules/tracks/components/TrackRowLoading.vue";
import { summonDialog } from "@/components/dialogs/summonDialog";
import { useEditPlaylistDialog } from "@/modules/playlist/composables/useEditPlaylistDialog";
import { Spinner } from "@/components/ui/spinner";
import type { TrackSortKey } from "@/modules/tracks/types";
import { usePlayerStore } from "@/modules/player/store/player.store";
import LibrarySortHeader from "@/modules/library/components/LibrarySortHeader.vue";
import TrackExpanded from "@/modules/tracks/components/TrackExpanded.vue";
import { getLogger } from "@/lib/logger";
import { formatError } from "@/lib/errors";
import { toaster } from "@/app/toaster";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { platformCaps } from "@/lib/environment/platformCaps";
import {
  deduplicatePlaylistTracks,
  exportPlaylistAsJson,
  exportPlaylistAsM3u8,
  importFileTracksIntoPlaylist,
  pickPlaylistImportFile,
  reorderPlaylistByField,
  type PermanentSortField,
} from "@/modules/playlist/lib/playlist-tools";
import { useWatchedFoldersStore } from "@/modules/watched-folders/store/watched-folders.store";
import {
  isWorkspacePlaylistSyncEnabled,
  syncWorkspaceForFolders,
} from "@/services/import/folder-workspace-sync";
import IconAdjustmentsHorizontal from "~icons/tabler/adjustments-horizontal";
import IconArrowsSort from "~icons/tabler/arrows-sort";
import IconCopyX from "~icons/tabler/copy-x";
import IconFileExport from "~icons/tabler/file-export";
import IconFileImport from "~icons/tabler/file-import";
import IconRefresh from "~icons/tabler/refresh";

const { t } = useI18n();
const playerStore = usePlayerStore();
const rightPanelStore = useRightPanelStore();
const route = useRoute();
const { isMobileLayout } = useDeviceLayout();
const sortKey = ref<TrackSortKey | null>(null);
const searchQuery = ref("");

const {
  remoteKind,
  playlist,
  tracks,
  canSort,
  isComplete,
  loadAllTracks,
  playlistData,
  isLoading,
  isError,
  coverUrl,
  trackCount,
  error,
  deletePlaylist,
  canDeleteAtSource,
  deleteAtSource,
  updatePlaylist,
  refetch,
  fetchNextPage,
  hasNextPage,
  isTracksLoading,
  isFetchingNextPage,
  isFetchNextPageError,
} = usePlaylistPage(sortKey, searchQuery);

const playlistId = computed(() => route.params.id as string);
const like = useEntityLike(remoteKind, "playlist", playlistId);

// A catalog playlist is the source's list: no provider removes a track from
// one, so its track menu offers no removal. An own YM playlist still reports
// isOwner, which only the hero's delete-at-source reads.
const canRemoveTracks = computed(() => !remoteKind.value);

const editPlaylist = useEditPlaylistDialog();
const currentTrackId = computed(() => playerStore.currentTrack?.id ?? null);

function getTrackKey(index: number) {
  return tracks.value[index]?.id ?? index;
}

function openAddTracksPanel() {
  if (!playlist.value) return;

  rightPanelStore.openAddTracks({
    entityType: "playlist",
    entityId: playlist.value.id,
  }, {
    scope: { type: "route", routeKey: route.fullPath },
    depth: 1,
  });
}

function handleLoadMore() {
  if (!hasNextPage.value || isFetchingNextPage.value) return;
  // The query keeps its own error state for the UI; the log is what tells us
  // WHY a scroll stopped loading more playlist tracks.
  fetchNextPage().catch((err: unknown) => {
    getLogger().warn(`[PlaylistPage] Loading the next playlist tracks page failed: ${formatError(err)}`);
  });
}

const errorMessage = computed(() => error.value ? loadErrorText(error.value) : t("errors.unknown"));

const queueSource = computed<QueueSource | null>(() => {
  const vm = playlistData.value;
  return vm ? { type: "playlist", playlistId: vm.id } : null;
});

const {
  playAll: handlePlayAll,
  playTrack: handlePlayTrack,
  shuffle: handleShuffle,
  addToQueue: handleAddToQueue,
} = useEntityPlayback({
  tracks,
  source: queueSource,
  isComplete,
  loadAll: loadAllTracks,
});

const openDeleteDialog = async () => {
  if (playlist.value) {
    const result = await summonDialog("deleteConfirm", {
      data: {
        type: "playlist",
        id: playlist.value.id,
        name: playlist.value.name,
        trackCount: trackCount.value,
      },
    }, { key: `delete:${playlist.value.id}` });
    if (result) await handleDelete(result.deleteTracks);
    return;
  }

  const data = playlistData.value;
  if (!data || !canDeleteAtSource.value || !remoteKind.value) return;
  const confirmed = await summonDialog("deleteConfirm", {
    data: {
      type: "playlist",
      id: data.id,
      name: data.title,
      trackCount: data.trackCount,
      atSource: t(`source.${remoteKind.value}`),
    },
  }, { key: `delete:${data.id}` });
  if (!confirmed) return;
  if (!(await deleteAtSource())) reportError(null, { title: t("playlist.deleteFailed"), scope: "Playlist" });
};

async function handleDelete(deleteTracks: boolean) {
  try {
    await deletePlaylist({ deleteTracks });
  }
  catch (error) {
    reportError(error, { title: t("playlist.deleteFailed"), scope: "Playlist" });
  }
}

const openEditDialog = () => {
  if (!playlist.value) return;
  editPlaylist(playlist.value, coverUrl.value, async (changes) => {
    try {
      await updatePlaylist(changes);
    }
    catch (e) {
      getLogger().error(`[PlaylistPage] Updating the playlist failed: ${formatError(e)}`);
      throw e;
    }
  }).catch(() => undefined);
};

const watchedFoldersStore = useWatchedFoldersStore();
const isToolBusy = ref(false);

const syncFoldersInBackground = () => {
  if (!platformCaps.hasFs || !isWorkspacePlaylistSyncEnabled()) return;
  if (watchedFoldersStore.folders.length === 0) return;
  syncWorkspaceForFolders(watchedFoldersStore.folders).catch(() => undefined);
};

async function handleDeduplicate() {
  if (!playlist.value || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const removed = await deduplicatePlaylistTracks(playlist.value.id);
    if (removed > 0) {
      refetch();
      syncFoldersInBackground();
      toaster.add({ title: t("playlist.deduplicateDone", { count: removed }), color: "success" });
    }
    else {
      toaster.add({ title: t("playlist.deduplicateNone"), color: "neutral" });
    }
  }
  catch (err) {
    reportError(err, { title: t("playlist.updateFailed"), scope: "Playlist" });
  }
  finally {
    isToolBusy.value = false;
  }
}

async function handleSortPermanent(field: PermanentSortField) {
  if (!playlist.value || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const changed = await reorderPlaylistByField(playlist.value.id, field);
    if (changed) {
      sortKey.value = null;
      refetch();
      syncFoldersInBackground();
      toaster.add({ title: t("playlist.sortApplied"), color: "success" });
    }
  }
  catch (err) {
    reportError(err, { title: t("playlist.updateFailed"), scope: "Playlist" });
  }
  finally {
    isToolBusy.value = false;
  }
}

async function handleExportM3u8() {
  if (!playlist.value || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const all = await loadAllTracks();
    exportPlaylistAsM3u8(playlist.value, all);
  }
  catch (err) {
    reportError(err, { title: t("playlist.updateFailed"), scope: "Playlist" });
  }
  finally {
    isToolBusy.value = false;
  }
}

async function handleExportJson() {
  if (!playlist.value || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const all = await loadAllTracks();
    exportPlaylistAsJson(playlist.value, all);
  }
  catch (err) {
    reportError(err, { title: t("playlist.updateFailed"), scope: "Playlist" });
  }
  finally {
    isToolBusy.value = false;
  }
}

async function handleImportPlaylist() {
  if (!playlist.value || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const file = await pickPlaylistImportFile();
    if (!file) return;
    const added = await importFileTracksIntoPlaylist(playlist.value.id, file);
    if (added > 0) {
      refetch();
      syncFoldersInBackground();
      toaster.add({ title: t("playlist.importDone", { count: added }), color: "success" });
    }
    else {
      toaster.add({ title: t("playlist.importNone"), color: "neutral" });
    }
  }
  catch (err) {
    reportError(err, { title: t("playlist.addTrackFailed"), scope: "Playlist" });
  }
  finally {
    isToolBusy.value = false;
  }
}

async function handleSyncFoldersWorkspace() {
  if (!platformCaps.hasFs || isToolBusy.value) return;
  isToolBusy.value = true;
  try {
    const res = await syncWorkspaceForFolders(watchedFoldersStore.folders);
    refetch();
    toaster.add({
      title: t("playlist.syncFoldersDone", {
        exported: res.exportedPlaylists,
        imported: res.importedPlaylists,
      }),
      color: "success",
    });
  }
  catch (err) {
    reportError(err, { title: t("watchedFolders.workspaceSyncFailed"), scope: "WorkspaceSync" });
  }
  finally {
    isToolBusy.value = false;
  }
}

const scrollableRef = useTemplateRef("scrollableRef");
// Declared after the page state it reads: the hook evaluates `ready`
// immediately, so placing this any earlier hits the temporal dead zone.
useScrollRestoration(scrollableRef, {
  key: () => `playlist:${String(route.params.id)}`,
  ready: () => !isLoading.value,
  deps: () => tracks.value.length,
});

</script>
