package app.pulselink.android

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import app.pulselink.android.util.withAppLocale

/**
 * Transparent, zero-UI trampoline activity used by the ongoing notification
 * "Send Clipboard" action and [app.pulselink.android.service.PulseClipboardTileService].
 *
 * On Android 10–15+, background services cannot read `ClipboardManager.primaryClip`.
 * Briefly gaining window focus (~120–150ms) lets PulseLink read the clipboard
 * cleanly from any app, push `clipboard_update` to the PC, and finish at once.
 */
class ClipboardSendActivity : Activity() {

    companion object {
        fun createIntent(context: Context): Intent =
            Intent(context, ClipboardSendActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION or
                        Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS,
                )
            }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var handled = false

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(newBase.withAppLocale())
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Failsafe in case focus never arrives (e.g. lock screen)
        handler.postDelayed({ finishSafely() }, 850L)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && !handled) {
            handled = true
            handler.postDelayed({ readAndPushClipboard(retry = true) }, 90L)
        }
    }

    private fun readAndPushClipboard(retry: Boolean) {
        val app = application as? PulseLinkApp
        if (app == null) {
            finishSafely()
            return
        }
        val res = app.clipboardManager.pushCurrentClipboard(force = true)
        if (res.isSuccess) {
            Toast.makeText(this, getString(R.string.toast_clipboard_sent), Toast.LENGTH_SHORT).show()
            finishSafely()
            return
        }

        val err = res.exceptionOrNull()?.message.orEmpty()
        if (retry && err.contains("empty", ignoreCase = true)) {
            handler.postDelayed({ readAndPushClipboard(retry = false) }, 110L)
        } else {
            val toastMsg = if (app.engine.isConnected()) {
                getString(R.string.toast_clipboard_empty)
            } else {
                getString(R.string.toast_connect_first)
            }
            Toast.makeText(this, toastMsg, Toast.LENGTH_SHORT).show()
            finishSafely()
        }
    }

    private fun finishSafely() {
        handler.removeCallbacksAndMessages(null)
        if (!isFinishing) {
            finish()
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
