package app.pulselink.android.service

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import app.pulselink.android.data.ProtocolConstants
import app.pulselink.android.network.PulseLinkEngine

/**
 * Bidirectional loop-safe clipboard manager (`PROTOCOL.md` §4.8).
 *
 * Stores the hash + timestamp of the last clipboard text received from or pushed
 * to the PC so setting the Android clipboard never echoes a duplicate packet back.
 */
class ClipboardSyncManager(
    private val context: Context,
    private val engineProvider: () -> PulseLinkEngine,
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val clipboard: ClipboardManager?
        get() = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager

    @Volatile
    private var lastSyncedHash: Int = 0

    @Volatile
    private var lastSyncedAtMs: Long = 0L

    @Volatile
    private var lastReceivedFromPcHash: Int = 0

    @Volatile
    private var lastReceivedFromPcAtMs: Long = 0L

    fun readPrimaryText(): String? {
        val cm = clipboard ?: return null
        val clip = try {
            cm.primaryClip
        } catch (_: SecurityException) {
            return null
        } ?: return null

        if (clip.itemCount <= 0) return null
        val text = clip.getItemAt(0).coerceToText(context)?.toString().orEmpty()
        if (text.isEmpty() || text.toByteArray(Charsets.UTF_8).size > ProtocolConstants.MAX_CLIPBOARD_BYTES) {
            return null
        }
        return text
    }

    /**
     * Apply clipboard text received from the desktop without echoing it back.
     */
    fun onDesktopClipboard(text: String) {
        if (text.isEmpty() || text.toByteArray(Charsets.UTF_8).size > ProtocolConstants.MAX_CLIPBOARD_BYTES) {
            return
        }
        val hash = text.hashCode()
        val now = System.currentTimeMillis()
        lastReceivedFromPcHash = hash
        lastReceivedFromPcAtMs = now
        lastSyncedHash = hash
        lastSyncedAtMs = now

        mainHandler.post {
            try {
                clipboard?.setPrimaryClip(ClipData.newPlainText("PulseLink", text))
            } catch (_: Throwable) {
            }
        }
    }

    fun pushCurrentClipboard(force: Boolean = true, autoCopy: Boolean = false): Result<String> {
        val text = readPrimaryText()
            ?: return Result.failure(IllegalStateException("Clipboard is empty or restricted"))
        val sent = pushTextToPc(text, force = force, autoCopy = autoCopy)
        return if (sent) {
            Result.success(text)
        } else {
            Result.failure(IllegalStateException("Desktop is not connected"))
        }
    }

    fun pushTextToPc(text: String, force: Boolean = false, autoCopy: Boolean = false): Boolean {
        if (text.isEmpty() || text.toByteArray(Charsets.UTF_8).size > ProtocolConstants.MAX_CLIPBOARD_BYTES) {
            return false
        }
        val hash = text.hashCode()
        val now = System.currentTimeMillis()
        if (!force && hash == lastSyncedHash && (now - lastSyncedAtMs) < 1_500L) {
            return false
        }
        val sent = engineProvider().sendClipboardFromPhone(text, autoCopy = autoCopy)
        if (sent) {
            lastSyncedHash = hash
            lastSyncedAtMs = now
        }
        return sent
    }
}
