package app.pulselink.android

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import app.pulselink.android.service.PulseLinkService
import app.pulselink.android.util.withAppLocale

/**
 * Transparent no-UI Share Sheet target labeled "Send to PC" (`ACTION_SEND` and
 * `ACTION_SEND_MULTIPLE` for media/documents/binaries). Hands content URIs directly
 * to `PulseLinkService` (preserving `FLAG_GRANT_READ_URI_PERMISSION`) and exits at once.
 */
class ShareToPcFilesActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val uris = extractStreamUris(intent)
        if (uris.isEmpty()) {
            finishSilently()
            return
        }

        val app = application as? PulseLinkApp
        if (app == null) {
            finishSilently()
            return
        }

        val lCtx = applicationContext.withAppLocale()
        val configured = app.engine.currentSettings()?.pairedDesktop?.isConfigured == true
        if (!configured) {
            Toast.makeText(lCtx, lCtx.getString(R.string.toast_not_connected), Toast.LENGTH_SHORT).show()
            finishSilently()
            return
        }

        PulseLinkService.enqueueSharedFiles(this, uris)
        val label = if (uris.size == 1) {
            lCtx.getString(R.string.toast_sending_single_file)
        } else {
            lCtx.getString(R.string.toast_sending_multi_files, uris.size)
        }
        Toast.makeText(lCtx, label, Toast.LENGTH_SHORT).show()
        finishSilently()
    }

    private fun extractStreamUris(intent: Intent?): List<Uri> {
        intent ?: return emptyList()
        val list = ArrayList<Uri>()

        when (intent.action) {
            Intent.ACTION_SEND -> {
                val single = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_STREAM)
                }
                if (single != null) list += single
            }

            Intent.ACTION_SEND_MULTIPLE -> {
                val multi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
                }
                if (multi != null) list += multi
            }
        }

        if (list.isEmpty()) {
            val clip: ClipData? = intent.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) {
                    clip.getItemAt(i).uri?.let { list += it }
                }
            }
        }
        return list.distinct()
    }

    private fun finishSilently() {
        if (!isFinishing) {
            finish()
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }
    }
}
