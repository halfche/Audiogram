import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import type { WatchedFolder } from "../../types";
import { shownToasts } from "@/test/toasts";

const permissionMock = vi.hoisted(() => ({
  isAndroidPermissionBridgeAvailable: vi.fn(() => true),
  waitForAudioPermission: vi.fn<() => Promise<boolean>>(),
}));

const syncFolder = vi.hoisted(() => vi.fn(async () => ({ added: 3, removed: 0 })));

const storeMock = vi.hoisted(() => {
  const folders: WatchedFolder[] = [];
  return {
    folders,
    deviceImportDone: false,
    addFolder: vi.fn((path: string, options?: { name?: string }) => {
      folders.push({
        id: `f${folders.length + 1}`,
        path,
        name: options?.name ?? path.split("/").pop() ?? path,
        status: "idle",
      } as WatchedFolder);
      return { ok: true };
    }),
    updateFolderStatus: vi.fn(),
    getNestedFolderPaths: vi.fn(() => []),
    getFolder: vi.fn(),
  };
});

vi.mock("@/lib/environment/userAgent", () => ({ IS_TAURI: true, IS_MOBILE: true, IS_WINDOWS: false }));
vi.mock("@/lib/android/audioPermission", () => permissionMock);
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: vi.fn(async () => true),
  stat: vi.fn(),
}));
vi.mock("@/app/toaster", () => ({ toaster: { add: vi.fn() } }));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) =>
    params ? `${key} ${JSON.stringify(params)}` : key }),
}));
vi.mock("@tanstack/vue-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@/queries/library.queries", () => ({ invalidateLibraryData: vi.fn() }));
vi.mock("@/services/importer.service", () => ({ musicLibraryEngine: { syncFolder } }));
vi.mock("@/services/library-gc", () => ({ cleanupAfterTrackRemoval: vi.fn() }));
vi.mock("@/db/repositories", () => ({ trackRepository: {} }));
vi.mock("@/db/unit-of-work", () => ({ unitOfWork: {} }));
vi.mock("@/modules/watched-folders/service/folder-tracks.service", () => ({
  countFolderTracks: vi.fn(async () => 3),
  deleteFolderTracks: vi.fn(),
  getFolderTracks: vi.fn(),
  relinkFolderTracks: vi.fn(),
}));
vi.mock("@/modules/watched-folders/service/folder-watcher", () => ({
  startWatching: vi.fn(),
}));
vi.mock("@/modules/watched-folders/store/watched-folders.store", () => ({
  useWatchedFoldersStore: () => storeMock,
}));
vi.mock("pinia", () => ({
  storeToRefs: () => ({ folders: ref(storeMock.folders), autoScanOnStartup: ref(false) }),
}));

import { useWatchedFolders } from "../useWatchedFolders";

describe("useWatchedFolders.init first run on Android", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.folders.length = 0;
    storeMock.deviceImportDone = false;
    permissionMock.isAndroidPermissionBridgeAvailable.mockReturnValue(true);
    permissionMock.waitForAudioPermission.mockResolvedValue(true);
  });

  it("adds the whole internal storage and scans it once permission is granted", async () => {
    await useWatchedFolders().init();

    expect(storeMock.addFolder).toHaveBeenCalledWith("/storage/emulated/0", { name: "watchedFolders.deviceStorage" });
    expect(syncFolder).toHaveBeenCalledTimes(1);
    expect(storeMock.deviceImportDone).toBe(true);
  });

  it("imports nothing and tries again next launch when permission is refused", async () => {
    permissionMock.waitForAudioPermission.mockResolvedValue(false);

    await useWatchedFolders().init();

    expect(storeMock.addFolder).not.toHaveBeenCalled();
    expect(storeMock.deviceImportDone).toBe(false);
    expect(shownToasts("warning")).toContainEqual(expect.objectContaining({ title: "watchedFolders.deviceAccessDenied" }));
  });

  it("does not re-add the storage after it has been handled once", async () => {
    storeMock.deviceImportDone = true;

    await useWatchedFolders().init();

    expect(permissionMock.waitForAudioPermission).not.toHaveBeenCalled();
    expect(storeMock.addFolder).not.toHaveBeenCalled();
  });

  it("leaves installs that already have folders alone", async () => {
    storeMock.folders.push({ id: "f0", path: "/storage/emulated/0/Music", name: "Music", status: "idle" } as WatchedFolder);

    await useWatchedFolders().init();

    expect(storeMock.addFolder).not.toHaveBeenCalled();
    expect(storeMock.deviceImportDone).toBe(true);
  });

  it("does nothing when the permission bridge is missing", async () => {
    permissionMock.isAndroidPermissionBridgeAvailable.mockReturnValue(false);

    await useWatchedFolders().init();

    expect(permissionMock.waitForAudioPermission).not.toHaveBeenCalled();
    expect(storeMock.addFolder).not.toHaveBeenCalled();
  });
});
