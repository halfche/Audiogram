<template>
  <SettingsScreen :title="$t('settings.index.library')">
    <WatchedFoldersSection v-if="platformCaps.hasFs" />

    <!-- Portable Workspace & Playlist Auto-Sync -->
    <SettingsGroup :class="{ 'mt-3': platformCaps.hasFs }">
      <div class="px-4 py-3">
        <div class="text-primary font-medium">
          {{ $t("watchedFolders.workspaceTitle") }}
        </div>
      </div>

      <Item
        v-if="platformCaps.hasFs"
        class="cursor-pointer"
        @click="toggleWorkspaceSync"
      >
        <ItemContent>
          <ItemTitle>{{ $t("watchedFolders.workspaceAutoSync") }}</ItemTitle>
          <ItemDescription>{{ $t("watchedFolders.workspaceAutoSyncDesc") }}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Switch
            :model-value="workspaceSyncEnabled"
            @click.stop
            @update:model-value="setWorkspaceSync"
          />
        </ItemActions>
      </Item>

      <Item
        v-if="platformCaps.hasFs"
        v-ripple
        as-child
        size="sm"
        class="cursor-pointer"
      >
        <button
          type="button"
          class="w-full text-left disabled:opacity-50"
          :disabled="isSyncingWorkspace"
          @click="handleSyncFoldersWorkspace"
        >
          <ItemMedia>
            <IconRefresh class="size-6 mr-3 text-primary" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{{ $t("watchedFolders.workspaceSyncNow") }}</ItemTitle>
            <ItemDescription>{{ $t("watchedFolders.workspaceSyncNowDesc") }}</ItemDescription>
          </ItemContent>
        </button>
      </Item>

      <Item
        v-ripple
        as-child
        size="sm"
        class="cursor-pointer"
      >
        <button
          type="button"
          class="w-full text-left"
          @click="handleExportWorkspaceFile"
        >
          <ItemMedia>
            <IconFileExport class="size-6 mr-3 text-primary" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{{ $t("watchedFolders.exportWorkspace") }}</ItemTitle>
            <ItemDescription>{{ $t("watchedFolders.exportWorkspaceDesc") }}</ItemDescription>
          </ItemContent>
        </button>
      </Item>

      <Item
        v-ripple
        as-child
        size="sm"
        class="cursor-pointer"
      >
        <button
          type="button"
          class="w-full text-left"
          @click="handleImportWorkspaceFile"
        >
          <ItemMedia>
            <IconFileImport class="size-6 mr-3 text-primary" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{{ $t("watchedFolders.importWorkspace") }}</ItemTitle>
            <ItemDescription>{{ $t("watchedFolders.importWorkspaceDesc") }}</ItemDescription>
          </ItemContent>
        </button>
      </Item>
    </SettingsGroup>

    <ActiveDownloads
      v-if="platformCaps.hasFs"
      class="mt-3"
    />

    <SettingsGroup class="mt-3">
      <Item
        v-ripple
        as-child
        size="sm"
        class="cursor-pointer"
      >
        <button
          type="button"
          class="w-full text-left disabled:pointer-events-none disabled:opacity-50"
          :disabled="isClearing"
          @click="clearFoldersData"
        >
          <ItemMedia>
            <IconTrash class="size-6 mr-3 text-destructive" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle class="text-destructive">
              {{ $t('settings.storage.folders') }}
            </ItemTitle>
            <ItemDescription>{{ $t('settings.storage.foldersDesc') }}</ItemDescription>
          </ItemContent>
        </button>
      </Item>
    </SettingsGroup>
  </SettingsScreen>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportError } from "@/app/error-feedback";
import { toaster } from "@/app/toaster";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import IconFileExport from "~icons/tabler/file-export";
import IconFileImport from "~icons/tabler/file-import";
import IconRefresh from "~icons/tabler/refresh";
import IconTrash from "~icons/tabler/trash";
import SettingsGroup from "@/modules/settings/components/SettingsGroup.vue";
import SettingsScreen from "@/modules/settings/components/SettingsScreen.vue";
import { useStorageSettings } from "@/modules/settings/store/storage";
import ActiveDownloads from "@/modules/downloads/components/ActiveDownloads.vue";
import WatchedFoldersSection from "@/modules/watched-folders/components/WatchedFoldersSection.vue";
import { useWatchedFoldersStore } from "@/modules/watched-folders/store/watched-folders.store";
import { platformCaps } from "@/lib/environment/platformCaps";
import {
  applyWorkspaceManifest,
  buildWorkspaceManifest,
  isWorkspacePlaylistSyncEnabled,
  setWorkspacePlaylistSyncEnabled,
  syncWorkspaceForFolders,
  type WorkspaceManifest,
} from "@/services/import/folder-workspace-sync";
import { triggerFileDownload } from "@/modules/playlist/lib/playlist-tools";

const { t } = useI18n();
const { isClearing, clearFoldersData } = useStorageSettings();
const watchedFoldersStore = useWatchedFoldersStore();

const workspaceSyncEnabled = ref(isWorkspacePlaylistSyncEnabled());
const isSyncingWorkspace = ref(false);

const setWorkspaceSync = (val: boolean) => {
  workspaceSyncEnabled.value = val;
  setWorkspacePlaylistSyncEnabled(val);
};

const toggleWorkspaceSync = () => {
  setWorkspaceSync(!workspaceSyncEnabled.value);
};

const handleSyncFoldersWorkspace = async () => {
  if (isSyncingWorkspace.value) return;
  isSyncingWorkspace.value = true;
  try {
    const res = await syncWorkspaceForFolders(watchedFoldersStore.folders);
    toaster.add({
      title: t("watchedFolders.workspaceSyncDone", {
        exported: res.exportedPlaylists,
        imported: res.importedPlaylists,
      }),
      color: "success",
    });
  }
  catch (error) {
    reportError(error, { title: t("watchedFolders.workspaceSyncFailed"), scope: "WorkspaceSync" });
  }
  finally {
    isSyncingWorkspace.value = false;
  }
};

const handleExportWorkspaceFile = async () => {
  try {
    const manifest = await buildWorkspaceManifest();
    triggerFileDownload(
      "audiogram-workspace.json",
      JSON.stringify(manifest, null, 2),
      "application/json",
    );
    toaster.add({ title: t("watchedFolders.exportWorkspaceDone"), color: "success" });
  }
  catch (error) {
    reportError(error, { title: t("watchedFolders.workspaceSyncFailed"), scope: "WorkspaceSync" });
  }
};

const processWorkspaceImportFile = async (input: HTMLInputElement) => {
  const file = input.files?.[0];
  input.remove();
  if (!file) return;
  try {
    const manifest = JSON.parse(await file.text()) as WorkspaceManifest;
    const res = await applyWorkspaceManifest(manifest, null);
    toaster.add({
      title: t("watchedFolders.importWorkspaceDone", {
        playlists: res.importedPlaylists,
        tracks: res.addedTracksToPlaylists,
      }),
      color: "success",
    });
  }
  catch (error) {
    reportError(error, { title: t("watchedFolders.workspaceSyncFailed"), scope: "WorkspaceSync" });
  }
};

const handleImportWorkspaceFile = () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.style.display = "none";
  input.addEventListener("change", () => {
    processWorkspaceImportFile(input).catch(() => undefined);
  }, { once: true });
  document.body.append(input);
  input.click();
};
</script>
