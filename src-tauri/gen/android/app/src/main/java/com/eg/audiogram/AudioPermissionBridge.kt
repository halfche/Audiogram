package com.eg.audiogram

import android.webkit.JavascriptInterface
import android.webkit.WebView

/**
 * Tells the web side whether the audio-library permission was granted, so the
 * first-run import knows when it may scan the device.
 *
 * Protocol: `window.AudiogramPermissions.audioStatus()` returns `"granted"`,
 * `"denied"` (the system dialog was answered with no) or `"pending"` (still
 * undecided). When the dialog resolves, `audiogram-audio-permission` fires as
 * a CustomEvent with `{ granted }`.
 */
class AudioPermissionBridge(
  private val activity: MainActivity,
  private val webView: WebView,
) {
  companion object {
    private const val RESULT_EVENT = "audiogram-audio-permission"
  }

  @JavascriptInterface
  fun audioStatus(): String = activity.audioPermissionStatus()

  /** Called by [MainActivity] once the permission dialog has been answered. */
  fun deliver(granted: Boolean) {
    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('$RESULT_EVENT',{detail:{granted:$granted}}))",
        null,
      )
    }
  }
}
