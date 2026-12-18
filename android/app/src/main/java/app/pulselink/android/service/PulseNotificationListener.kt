package app.pulselink.android.service

import android.app.ActivityOptions
import android.app.Notification
import android.app.Person
import android.app.RemoteInput
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Base64
import androidx.core.app.NotificationCompat
import app.pulselink.android.PulseLinkApp
import app.pulselink.android.data.NotificationPostedPayload
import java.io.ByteArrayOutputStream
import java.lang.ref.WeakReference
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap

/**
 * Mirrors active Android notifications to the connected PulseLink desktop,
 * caches `RemoteInput` actions for inline replies from the desktop, and
 * cancels notifications when dismissed from the desktop.
 */
class PulseNotificationListener : NotificationListenerService() {

    private data class ReplyTarget(
        val action: Notification.Action,
        val remoteInputs: Array<RemoteInput>,
    )

    private data class RecentReplyInfo(
        val replyText: String,
        val tsMs: Long,
    )

    companion object {
        private const val REPLY_COOLDOWN_MS = 10_000L

        @Volatile
        private var instanceRef: WeakReference<PulseNotificationListener>? = null

        private val replyTargets = ConcurrentHashMap<String, ReplyTarget>()
        private val recentlyRepliedKeys = ConcurrentHashMap<String, RecentReplyInfo>()
        private val lastPostedBodyByKey = ConcurrentHashMap<String, String>()
        private val desktopDismissedKeys: MutableSet<String> =
            Collections.synchronizedSet(mutableSetOf())

        private val IGNORED_PACKAGES = setOf(
            "android",
            "com.android.systemui",
            "com.android.providers.downloads",
            "com.google.android.gms",
        )

        private val DIALER_PACKAGES = setOf(
            "com.google.android.dialer",
            "com.android.dialer",
            "com.samsung.android.dialer",
            "com.samsung.android.incallui",
            "com.android.incallui",
            "com.miui.dialer",
        )

        private val MESSAGING_WHITELIST = setOf(
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.whatsapp",
            "com.whatsapp.w4b",
            "org.telegram.messenger",
            "org.thunderdog.challegram",
            "com.Slack",
            "com.discord",
            "com.instagram.android",
            "org.thoughtcrime.securesms",
        )

        fun executeReply(key: String, replyText: String): Boolean {
            val target = replyTargets[key] ?: return false
            val service = instanceRef?.get() ?: return false
            val cleanReply = replyText.trim()
            val now = System.currentTimeMillis()
            recentlyRepliedKeys[key] = RecentReplyInfo(cleanReply, now)
            return try {
                val intent = Intent()
                val bundle = Bundle()
                for (ri in target.remoteInputs) {
                    bundle.putCharSequence(ri.resultKey, replyText)
                }
                RemoteInput.addResultsToIntent(target.remoteInputs, intent, bundle)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    val opts = ActivityOptions.makeBasic()
                        .setPendingIntentBackgroundActivityStartMode(
                            ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
                        )
                    target.action.actionIntent.send(service, 0, intent, null, null, null, opts.toBundle())
                } else {
                    target.action.actionIntent.send(service, 0, intent)
                }
                true
            } catch (_: Throwable) {
                recentlyRepliedKeys.remove(key)
                false
            }
        }

        fun dismissFromDesktop(key: String) {
            val service = instanceRef?.get() ?: return
            replyTargets.remove(key)
            recentlyRepliedKeys.remove(key)
            lastPostedBodyByKey.remove(key)
            desktopDismissedKeys.add(key)
            try {
                service.cancelNotification(key)
            } catch (_: Throwable) {
                desktopDismissedKeys.remove(key)
            }
        }
    }

    private val iconCache = ConcurrentHashMap<String, String>()

    override fun onListenerConnected() {
        super.onListenerConnected()
        instanceRef = WeakReference(this)
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        if (instanceRef?.get() === this) {
            instanceRef = null
        }
    }

    override fun onDestroy() {
        if (instanceRef?.get() === this) {
            instanceRef = null
        }
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        val app = application as? PulseLinkApp ?: return
        val engine = app.engine
        if (!engine.isConnected() || !engine.isNotificationSyncEnabled()) return

        val pkg = sbn.packageName ?: return
        if (pkg == packageName || pkg in IGNORED_PACKAGES) return

        val notification = sbn.notification ?: return
        // Suppress duplicate native dialer incoming/ongoing call notifications while our
        // dedicated live call banner is already active on the desktop.
        if (app.callSyncManager.isCallBannerActive() &&
            (notification.category == Notification.CATEGORY_CALL || pkg in DIALER_PACKAGES)
        ) {
            return
        }
        val flags = notification.flags
        // Ignore group summary headers and silent ongoing system/media services
        if ((flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        val isOngoing = sbn.isOngoing || (flags and Notification.FLAG_ONGOING_EVENT) != 0
        if (isOngoing) return
        if (notification.category == Notification.CATEGORY_TRANSPORT ||
            notification.category == Notification.CATEGORY_SERVICE
        ) {
            return
        }

        val settings = engine.currentSettings()
        if (settings != null) {
            if (pkg in settings.excludedPackages) return
            if (settings.excludeSystemApps && pkg !in MESSAGING_WHITELIST && isSystemPackage(pkg)) {
                return
            }
        }

        val extras = notification.extras ?: Bundle.EMPTY

        // Keep reply target fresh for future incoming messages on this thread
        val replyTarget = findReplyTarget(notification)
        if (replyTarget != null) {
            if (replyTargets.size > 200) {
                replyTargets.clear()
            }
            replyTargets[sbn.key] = replyTarget
        } else {
            replyTargets.remove(sbn.key)
        }

        // 1. Suppress MessagingStyle outgoing self-reply updates
        if (isOutgoingSelfReply(extras)) {
            return
        }

        val appName = resolveAppName(pkg)
        val (title, text, bigText) = extractTextContent(extras)
        if (title.isBlank() && text.isBlank() && bigText.isNullOrBlank()) return

        // 2. Suppress post-reply re-posting within cooldown window if body is unchanged or echoes reply
        val effectiveBody = (bigText ?: text).trim()
        val now = System.currentTimeMillis()
        pruneExpiredCooldowns(now)
        val recent = recentlyRepliedKeys[sbn.key]
        if (recent != null && (now - recent.tsMs) <= REPLY_COOLDOWN_MS) {
            val prevBody = lastPostedBodyByKey[sbn.key]
            val matchesReply = recent.replyText.isNotEmpty() &&
                (effectiveBody == recent.replyText || effectiveBody.endsWith(recent.replyText))
            val unchangedBody = prevBody != null && effectiveBody == prevBody
            if (effectiveBody.isEmpty() || matchesReply || unchangedBody) {
                return
            }
        }

        lastPostedBodyByKey[sbn.key] = effectiveBody

        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)
            ?.toString()
            ?.trim()
            ?.takeIf { it.isNotEmpty() }

        val payload = NotificationPostedPayload(
            key = sbn.key,
            packageName = pkg,
            appName = appName,
            title = title,
            text = text,
            bigText = bigText,
            subText = subText,
            postedAt = sbn.postTime,
            canReply = replyTarget != null,
            isOngoing = false,
            category = notification.category,
            iconBase64 = resolveAppIconBase64(pkg),
        )
        engine.sendNotificationPosted(payload)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        sbn ?: return
        replyTargets.remove(sbn.key)
        lastPostedBodyByKey.remove(sbn.key)
        recentlyRepliedKeys.remove(sbn.key)
        if (desktopDismissedKeys.remove(sbn.key)) {
            // Do not echo back dismissals initiated by the desktop (PROTOCOL.md §4.7)
            return
        }
        val app = application as? PulseLinkApp ?: return
        if (app.engine.isConnected() && app.engine.isNotificationSyncEnabled()) {
            app.engine.sendNotificationRemoved(sbn.key)
        }
    }

    private fun pruneExpiredCooldowns(now: Long) {
        if (recentlyRepliedKeys.isEmpty()) return
        val it = recentlyRepliedKeys.entries.iterator()
        while (it.hasNext()) {
            if (now - it.next().value.tsMs > REPLY_COOLDOWN_MS) {
                it.remove()
            }
        }
    }

    private fun isOutgoingSelfReply(extras: Bundle): Boolean {
        val messages = readExtraMessages(extras) ?: return false
        val lastMsg = messages.lastOrNull() ?: return false

        val senderName = lastMsg.getCharSequence("sender")?.toString()?.trim()
        val selfName = extras.getCharSequence(Notification.EXTRA_SELF_DISPLAY_NAME)?.toString()?.trim()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val senderPerson = readPerson(lastMsg, "sender_person")
            val selfPerson = readPerson(extras, Notification.EXTRA_MESSAGING_PERSON)

            // In Android MessagingStyle, a null sender_person + null sender means the local user
            if (senderPerson == null && senderName.isNullOrEmpty()) {
                return true
            }
            if (senderPerson != null && selfPerson != null) {
                val senderKey = senderPerson.key
                val selfKey = selfPerson.key
                if (!senderKey.isNullOrEmpty() && senderKey == selfKey) {
                    return true
                }
            }
            val personName = senderPerson?.name?.toString()?.trim()
            if (!selfName.isNullOrEmpty() &&
                (personName.equals(selfName, ignoreCase = true) ||
                    senderName.equals(selfName, ignoreCase = true))
            ) {
                return true
            }
            val selfPersonName = selfPerson?.name?.toString()?.trim()
            if (!selfPersonName.isNullOrEmpty() &&
                (personName.equals(selfPersonName, ignoreCase = true) ||
                    senderName.equals(selfPersonName, ignoreCase = true))
            ) {
                return true
            }
            return false
        }

        if (senderName.isNullOrEmpty()) return true
        return !selfName.isNullOrEmpty() && senderName.equals(selfName, ignoreCase = true)
    }

    private fun readExtraMessages(extras: Bundle): Array<Bundle>? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            extras.getParcelableArray(Notification.EXTRA_MESSAGES, Bundle::class.java)
        } else {
            @Suppress("DEPRECATION")
            extras.getParcelableArray(Notification.EXTRA_MESSAGES)
                ?.mapNotNull { it as? Bundle }
                ?.toTypedArray()
        }
    }

    private fun readPerson(bundle: Bundle, key: String): Person? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            bundle.getParcelable(key, Person::class.java)
        } else {
            @Suppress("DEPRECATION")
            bundle.getParcelable(key)
        }
    }

    private fun extractTextContent(extras: Bundle): Triple<String, String, String?> {
        val rawTitle = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)
            ?: extras.getCharSequence(Notification.EXTRA_TITLE)
            ?: extras.getCharSequence(Notification.EXTRA_TITLE_BIG)
        var title = rawTitle?.toString()?.trim().orEmpty()

        var text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?.toString()
            ?.trim()
            ?.takeIf { it.isNotEmpty() && it != text }

        // Support MessagingStyle (WhatsApp, Telegram, Messages) where latest message lives in EXTRA_MESSAGES
        val messages = readExtraMessages(extras)
        val lastMsg = messages?.lastOrNull()
        if (lastMsg != null) {
            val msgText = lastMsg.getCharSequence("text")?.toString()?.trim()
            val sender = lastMsg.getCharSequence("sender")?.toString()?.trim()
            if (!msgText.isNullOrEmpty() && text.isEmpty()) {
                text = msgText
            }
            if (!sender.isNullOrEmpty() && title.isEmpty()) {
                title = sender
            }
        }

        if (text.isEmpty() && !bigText.isNullOrEmpty()) {
            text = bigText
        }
        return Triple(title, text, bigText)
    }

    private fun findReplyTarget(notification: Notification): ReplyTarget? {
        val actions = notification.actions ?: return null
        for (action in actions) {
            val inputs = action.remoteInputs
            if (inputs != null && inputs.isNotEmpty() && action.actionIntent != null) {
                val semantic = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    action.semanticAction
                } else {
                    Notification.Action.SEMANTIC_ACTION_NONE
                }
                if (semantic == Notification.Action.SEMANTIC_ACTION_REPLY ||
                    semantic == Notification.Action.SEMANTIC_ACTION_NONE ||
                    inputs.any { it.allowFreeFormInput }
                ) {
                    return ReplyTarget(action, inputs)
                }
            }
        }
        // Fallback to NotificationCompat wearable/compat action extraction
        val compatCount = NotificationCompat.getActionCount(notification)
        for (i in 0 until compatCount) {
            val compatAction = NotificationCompat.getAction(notification, i) ?: continue
            if (!compatAction.remoteInputs.isNullOrEmpty() && compatAction.actionIntent != null) {
                val nativeAction = actions.getOrNull(i) ?: continue
                val nativeInputs = nativeAction.remoteInputs ?: continue
                return ReplyTarget(nativeAction, nativeInputs)
            }
        }
        return null
    }

    private fun resolveAppName(pkg: String): String {
        return try {
            val info = packageManager.getApplicationInfo(pkg, 0)
            packageManager.getApplicationLabel(info).toString().ifBlank { pkg }
        } catch (_: PackageManager.NameNotFoundException) {
            pkg
        }
    }

    private fun isSystemPackage(pkg: String): Boolean {
        return try {
            val info = packageManager.getApplicationInfo(pkg, 0)
            val isSys = (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            val isUpdatedSys = (info.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
            isSys && !isUpdatedSys
        } catch (_: Throwable) {
            false
        }
    }

    private fun resolveAppIconBase64(pkg: String): String? {
        iconCache[pkg]?.let { return it }
        return try {
            val drawable = packageManager.getApplicationIcon(pkg)
            val bitmap = drawableToBitmap(drawable, 64)
            val baos = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, baos)
            val encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
            if (iconCache.size < 80) {
                iconCache[pkg] = encoded
            }
            encoded
        } catch (_: Throwable) {
            null
        }
    }

    private fun drawableToBitmap(drawable: Drawable, targetPx: Int): Bitmap {
        if (drawable is BitmapDrawable && drawable.bitmap != null) {
            return Bitmap.createScaledBitmap(drawable.bitmap, targetPx, targetPx, true)
        }
        val bmp = Bitmap.createBitmap(targetPx, targetPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        drawable.setBounds(0, 0, canvas.width, canvas.height)
        drawable.draw(canvas)
        return bmp
    }
}
