/**
 * Android audio-library permission, as seen from the web side.
 *
 * MainActivity asks for READ_MEDIA_AUDIO at launch and exposes the outcome over
 * an `addJavascriptInterface` bridge (`window.AudiogramPermissions`). The first
 * run import waits on it: audio under any public folder is readable by direct
 * path only once the permission is granted.
 */

export const AUDIO_PERMISSION_EVENT = "audiogram-audio-permission";

export type AudioPermissionStatus = "granted" | "denied" | "pending";

declare global {
  interface Window {
    AudiogramPermissions?: {
      audioStatus: () => string;
    };
  }
}

export const isAndroidPermissionBridgeAvailable = (): boolean =>
  typeof window !== "undefined" && typeof window.AudiogramPermissions?.audioStatus === "function";

export const getAudioPermissionStatus = (): AudioPermissionStatus | null => {
  const bridge = window.AudiogramPermissions;
  if (typeof bridge?.audioStatus !== "function") return null;
  try {
    const status = bridge.audioStatus();
    return status === "granted" || status === "denied" || status === "pending" ? status : null;
  }
  catch {
    return null;
  }
};

/**
 * Resolves `true` once audio access is granted, `false` when the user refused
 * (or the bridge is missing). Stays pending while the system dialog is up.
 */
export const waitForAudioPermission = (): Promise<boolean> => {
  const initial = getAudioPermissionStatus();
  if (initial === null) return Promise.resolve(false);
  if (initial !== "pending") return Promise.resolve(initial === "granted");

  return new Promise((resolve) => {
    const onResult = (event: Event) => {
      const detail = (event as CustomEvent<{ granted?: boolean } | null>).detail;
      window.removeEventListener(AUDIO_PERMISSION_EVENT, onResult);
      resolve(detail?.granted === true);
    };
    window.addEventListener(AUDIO_PERMISSION_EVENT, onResult);

    // The answer may have landed between the first read and the listener.
    const current = getAudioPermissionStatus();
    if (current !== "pending") {
      window.removeEventListener(AUDIO_PERMISSION_EVENT, onResult);
      resolve(current === "granted");
    }
  });
};
