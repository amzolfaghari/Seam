package app.pulselink.android

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import app.pulselink.android.util.withAppLocale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Lightweight, transparent no-UI Activity registered for `ACTION_SEND` and
 * `ACTION_PROCESS_TEXT` (`text/plain`). Sends shared or highlighted text directly
 * to the connected PC with `autoCopy = true` without opening PulseLink's main UI.
 */
class ShareToPcClipboardActivity : Activity() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val sharedText = extractSharedText(intent)?.trim().orEmpty()
        if (sharedText.isEmpty()) {
            finishSilently()
            return
        }

        val app = application as? PulseLinkApp
        if (app == null) {
            finishSilently()
            return
        }

        scope.launch {
            val sent = app.engine.sendSharedClipboardToPc(sharedText)
            val lCtx = applicationContext.withAppLocale()
            val msg = if (sent) {
                lCtx.getString(R.string.toast_copied_to_pc)
            } else {
                lCtx.getString(R.string.toast_not_connected)
            }
            Toast.makeText(lCtx, msg, Toast.LENGTH_SHORT).show()
            finishSilently()
        }
    }

    private fun extractSharedText(intent: Intent?): String? {
        intent ?: return null
        return when (intent.action) {
            Intent.ACTION_PROCESS_TEXT ->
                intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()
            Intent.ACTION_SEND ->
                intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
                    ?: intent.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()
            else -> null
        }
    }

    private fun finishSilently() {
        if (!isFinishing) {
            finish()
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
