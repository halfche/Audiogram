import { afterEach, describe, expect, it } from "vitest";
import {
  AUDIO_PERMISSION_EVENT,
  getAudioPermissionStatus,
  isAndroidPermissionBridgeAvailable,
  waitForAudioPermission,
} from "../audioPermission";

const installBridge = (status: () => string) => {
  window.AudiogramPermissions = { audioStatus: status };
};

afterEach(() => {
  delete window.AudiogramPermissions;
});

describe("getAudioPermissionStatus", () => {
  it("is null without the bridge", () => {
    expect(isAndroidPermissionBridgeAvailable()).toBe(false);
    expect(getAudioPermissionStatus()).toBeNull();
  });

  it("passes through the three known statuses", () => {
    for (const status of ["granted", "denied", "pending"] as const) {
      installBridge(() => status);
      expect(getAudioPermissionStatus()).toBe(status);
    }
  });

  it("treats unknown values and a throwing bridge as unavailable", () => {
    installBridge(() => "maybe");
    expect(getAudioPermissionStatus()).toBeNull();
    installBridge(() => {
      throw new Error("bridge gone");
    });
    expect(getAudioPermissionStatus()).toBeNull();
  });
});

describe("waitForAudioPermission", () => {
  it("resolves false when there is no bridge", async () => {
    await expect(waitForAudioPermission()).resolves.toBe(false);
  });

  it("resolves immediately for granted and denied", async () => {
    installBridge(() => "granted");
    await expect(waitForAudioPermission()).resolves.toBe(true);
    installBridge(() => "denied");
    await expect(waitForAudioPermission()).resolves.toBe(false);
  });

  it("waits for the dialog result while pending", async () => {
    installBridge(() => "pending");
    const result = waitForAudioPermission();
    window.dispatchEvent(new CustomEvent(AUDIO_PERMISSION_EVENT, { detail: { granted: true } }));
    await expect(result).resolves.toBe(true);
  });

  it("resolves false when the dialog is refused", async () => {
    installBridge(() => "pending");
    const result = waitForAudioPermission();
    window.dispatchEvent(new CustomEvent(AUDIO_PERMISSION_EVENT, { detail: { granted: false } }));
    await expect(result).resolves.toBe(false);
  });
});
