package app.pulselink.android.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import app.pulselink.android.R
import app.pulselink.android.data.FileCompletePayload
import app.pulselink.android.data.FileOfferPayload
import app.pulselink.android.data.FileProgressPayload
import app.pulselink.android.data.FileUploadInitPayload
import app.pulselink.android.network.PulseLinkEngine
import app.pulselink.android.util.FileOpener
import app.pulselink.android.util.withAppLocale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okio.BufferedSink
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.math.abs

enum class MobileTransferDirection { PC_TO_PHONE, PHONE_TO_PC }
enum class MobileTransferStatus { QUEUED, TRANSFERRING, COMPLETED, FAILED, CANCELLED }

data class MobileTransferItem(
    val transferId: String,
    val fileName: String,
    val mimeType: String,
    val direction: MobileTransferDirection,
    val bytesTransferred: Long,
    val totalBytes: Long,
    val bytesPerSec: Long,
    val status: MobileTransferStatus,
    val savedLocation: String? = null,
    val localUri: Uri? = null,
    val error: String? = null,
    val updatedAtMs: Long = System.currentTimeMillis(),
)

/**
 * High-speed HTTP/1.1 binary streaming client sharing port 51820 with the WebSocket server.
 * Zero full-file RAM buffering on both MediaStore downloads and ContentResolver uploads.
 */
class FileTransferManager(
    private val context: Context,
    private val engineProvider: () -> PulseLinkEngine,
) {
    companion object {
        const val FILE_CHANNEL_ID = "seam_file_transfers"
        private const val CHUNK_SIZE = 64 * 1024
        private const val PROGRESS_THROTTLE_MS = 200L
        private const val MAX_ITEMS = 40
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val uploadSemaphore = Semaphore(2)

    private val streamClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .callTimeout(0, TimeUnit.MILLISECONDS)
        .retryOnConnectionFailure(false)
        .build()

    private val _transfers = MutableStateFlow<List<MobileTransferItem>>(emptyList())
    val transfers: StateFlow<List<MobileTransferItem>> = _transfers.asStateFlow()

    private val activeJobs = ConcurrentHashMap<String, Job>()
    private val activeCalls = ConcurrentHashMap<String, Call>()
    private val pendingMediaUris = ConcurrentHashMap<String, Uri>()
    private val notifIds = ConcurrentHashMap<String, Int>()

    private fun notificationIdFor(transferId: String): Int =
        notifIds.getOrPut(transferId) { 2000 + abs(transferId.hashCode() % 10000) }

    fun handleFileOffer(offer: FileOfferPayload) {
        val job = scope.launch {
            runCatching {
                executeDownload(offer)
            }.onFailure { t ->
                val lCtx = context.withAppLocale()
                if (t is CancellationException) {
                    cleanupPendingMedia(offer.transferId)
                    updateStatus(
                        offer.transferId,
                        MobileTransferStatus.CANCELLED,
                        error = lCtx.getString(R.string.files_err_cancelled),
                    )
                    cancelTransferNotification(offer.transferId)
                } else {
                    cleanupPendingMedia(offer.transferId)
                    val msg = t.message ?: lCtx.getString(R.string.files_err_failed)
                    updateStatus(offer.transferId, MobileTransferStatus.FAILED, error = msg)
                    showTerminalNotification(offer.transferId, offer.fileName, success = false, viewUri = null, mimeType = offer.mimeType, subtitle = msg)
                    engineProvider().sendFileComplete(
                        FileCompletePayload(
                            transferId = offer.transferId,
                            success = false,
                            error = msg,
                        ),
                    )
                }
            }
            activeJobs.remove(offer.transferId)
            activeCalls.remove(offer.transferId)
        }
        activeJobs[offer.transferId] = job
    }

    fun enqueueUploads(uris: List<Uri>) {
        if (uris.isEmpty()) return
        for (uri in uris) {
            val meta = resolveUriMetadata(uri) ?: continue
            val transferId = UUID.randomUUID().toString()
            upsertTransfer(
                MobileTransferItem(
                    transferId = transferId,
                    fileName = meta.name,
                    mimeType = meta.mimeType,
                    direction = MobileTransferDirection.PHONE_TO_PC,
                    bytesTransferred = 0L,
                    totalBytes = meta.sizeBytes,
                    bytesPerSec = 0L,
                    status = MobileTransferStatus.QUEUED,
                    localUri = uri,
                ),
            )

            val job = scope.launch {
                uploadSemaphore.withPermit {
                    runCatching {
                        executeUpload(transferId, uri, meta)
                    }.onFailure { t ->
                        val lCtx = context.withAppLocale()
                        if (t is CancellationException) {
                            updateStatus(
                                transferId,
                                MobileTransferStatus.CANCELLED,
                                error = lCtx.getString(R.string.files_err_cancelled),
                            )
                            cancelTransferNotification(transferId)
                        } else {
                            val msg = t.message ?: lCtx.getString(R.string.files_err_failed)
                            updateStatus(transferId, MobileTransferStatus.FAILED, error = msg)
                            showTerminalNotification(
                                transferId = transferId,
                                fileName = meta.name,
                                success = false,
                                viewUri = null,
                                mimeType = meta.mimeType,
                                subtitle = msg,
                            )
                            engineProvider().sendFileCancel(transferId)
                        }
                    }
                }
                activeJobs.remove(transferId)
                activeCalls.remove(transferId)
            }
            activeJobs[transferId] = job
        }
    }

    fun handlePeerComplete(payload: FileCompletePayload) {
        val current = _transfers.value.firstOrNull { it.transferId == payload.transferId } ?: return
        if (current.status == MobileTransferStatus.CANCELLED) return
        val lCtx = context.withAppLocale()
        if (payload.success) {
            upsertTransfer(
                current.copy(
                    status = MobileTransferStatus.COMPLETED,
                    bytesTransferred = current.totalBytes.coerceAtLeast(current.bytesTransferred),
                    bytesPerSec = 0L,
                    savedLocation = payload.savedLocation,
                    updatedAtMs = System.currentTimeMillis(),
                ),
            )
            showTerminalNotification(
                transferId = payload.transferId,
                fileName = current.fileName,
                success = true,
                viewUri = null,
                mimeType = current.mimeType,
                subtitle = lCtx.getString(R.string.files_notif_sent, current.fileName),
            )
        } else {
            val err = payload.error ?: lCtx.getString(R.string.files_err_failed)
            updateStatus(payload.transferId, MobileTransferStatus.FAILED, error = err)
            showTerminalNotification(
                transferId = payload.transferId,
                fileName = current.fileName,
                success = false,
                viewUri = null,
                mimeType = current.mimeType,
                subtitle = err,
            )
        }
    }

    fun cancelTransfer(transferId: String, notifyPeer: Boolean) {
        activeCalls.remove(transferId)?.cancel()
        activeJobs.remove(transferId)?.cancel()
        cleanupPendingMedia(transferId)
        val lCtx = context.withAppLocale()
        updateStatus(transferId, MobileTransferStatus.CANCELLED, error = lCtx.getString(R.string.files_err_cancelled))
        cancelTransferNotification(transferId)
        if (notifyPeer) {
            engineProvider().sendFileCancel(transferId)
        }
    }

    fun cancelAllActive() {
        val activeIds = _transfers.value
            .filter { it.status == MobileTransferStatus.QUEUED || it.status == MobileTransferStatus.TRANSFERRING }
            .map { it.transferId }
        for (id in activeIds) {
            cancelTransfer(id, notifyPeer = false)
        }
    }

    fun clearCompleted() {
        _transfers.update { list ->
            list.filter { it.status == MobileTransferStatus.QUEUED || it.status == MobileTransferStatus.TRANSFERRING }
        }
    }

    private suspend fun executeDownload(offer: FileOfferPayload) {
        val engine = engineProvider()
        val lCtx = context.withAppLocale()
        val creds = engine.activeHttpCredentials()
            ?: throw IllegalStateException(
                if (engine.isConnected()) lCtx.getString(R.string.files_err_bt_unsupported)
                else lCtx.getString(R.string.files_err_not_connected),
            )

        val startedMs = System.currentTimeMillis()
        upsertTransfer(
            MobileTransferItem(
                transferId = offer.transferId,
                fileName = offer.fileName,
                mimeType = offer.mimeType,
                direction = MobileTransferDirection.PC_TO_PHONE,
                bytesTransferred = 0L,
                totalBytes = offer.sizeBytes,
                bytesPerSec = 0L,
                status = MobileTransferStatus.TRANSFERRING,
                updatedAtMs = startedMs,
            ),
        )

        val request = Request.Builder()
            .url("http://${creds.host}:${creds.port}/api/files/download/${offer.transferId}")
            .addHeader("Authorization", "Bearer ${creds.token}")
            .get()
            .build()

        val call = streamClient.newCall(request)
        activeCalls[offer.transferId] = call

        call.execute().use { response ->
            if (!response.isSuccessful) {
                throw IllegalStateException("HTTP ${response.code}: ${response.message}")
            }
            val body = response.body ?: throw IllegalStateException("Empty download body")
            val totalBytes = if (offer.sizeBytes > 0) offer.sizeBytes else body.contentLength().coerceAtLeast(0L)

            val dest = createDownloadDestination(offer.fileName, offer.mimeType)
            dest.mediaUri?.let { pendingMediaUris[offer.transferId] = it }

            var transferred = 0L
            var lastNotifyMs = 0L
            val buffer = ByteArray(CHUNK_SIZE)

            body.byteStream().use { input ->
                dest.openOutputStream().use { output ->
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        transferred += read
                        val now = System.currentTimeMillis()
                        if (now - lastNotifyMs >= PROGRESS_THROTTLE_MS) {
                            lastNotifyMs = now
                            val bps = computeSpeed(transferred, startedMs, now)
                            upsertProgress(offer.transferId, transferred, totalBytes, bps)
                            showProgressNotification(
                                transferId = offer.transferId,
                                title = lCtx.getString(R.string.files_notif_receiving, offer.fileName),
                                transferred = transferred,
                                total = totalBytes,
                            )
                            engineProvider().sendFileProgress(
                                FileProgressPayload(
                                    transferId = offer.transferId,
                                    bytesTransferred = transferred,
                                    totalBytes = totalBytes,
                                ),
                            )
                        }
                    }
                    output.flush()
                }
            }

            finalizeDownloadDestination(dest)
            pendingMediaUris.remove(offer.transferId)

            val savedDesc = "Downloads/Seam/${offer.fileName}"
            upsertTransfer(
                MobileTransferItem(
                    transferId = offer.transferId,
                    fileName = offer.fileName,
                    mimeType = offer.mimeType,
                    direction = MobileTransferDirection.PC_TO_PHONE,
                    bytesTransferred = transferred,
                    totalBytes = totalBytes.coerceAtLeast(transferred),
                    bytesPerSec = 0L,
                    status = MobileTransferStatus.COMPLETED,
                    savedLocation = savedDesc,
                    localUri = dest.viewUri,
                ),
            )
            showTerminalNotification(
                transferId = offer.transferId,
                fileName = offer.fileName,
                success = true,
                viewUri = dest.viewUri,
                mimeType = offer.mimeType,
                subtitle = lCtx.getString(R.string.files_notif_saved_downloads),
            )
            engineProvider().sendFileComplete(
                FileCompletePayload(
                    transferId = offer.transferId,
                    success = true,
                    savedLocation = savedDesc,
                ),
            )
        }
    }

    private fun executeUpload(transferId: String, uri: Uri, meta: UriFileMeta) {
        val engine = engineProvider()
        val lCtx = context.withAppLocale()
        val creds = engine.activeHttpCredentials()
            ?: throw IllegalStateException(
                if (engine.isConnected()) lCtx.getString(R.string.files_err_bt_unsupported)
                else lCtx.getString(R.string.files_err_not_connected),
            )

        val initSent = engineProvider().sendFileUploadInit(
            FileUploadInitPayload(
                transferId = transferId,
                fileName = meta.name,
                mimeType = meta.mimeType,
                sizeBytes = meta.sizeBytes,
            ),
        )
        if (!initSent) {
            throw IllegalStateException("WebSocket link lost before upload started")
        }

        val startedMs = System.currentTimeMillis()
        upsertTransfer(
            MobileTransferItem(
                transferId = transferId,
                fileName = meta.name,
                mimeType = meta.mimeType,
                direction = MobileTransferDirection.PHONE_TO_PC,
                bytesTransferred = 0L,
                totalBytes = meta.sizeBytes,
                bytesPerSec = 0L,
                status = MobileTransferStatus.TRANSFERRING,
                localUri = uri,
                updatedAtMs = startedMs,
            ),
        )

        val streamingBody = object : RequestBody() {
            override fun contentType() = meta.mimeType.toMediaTypeOrNull()

            override fun contentLength(): Long = if (meta.sizeBytes >= 0) meta.sizeBytes else -1L

            override fun writeTo(sink: BufferedSink) {
                val input = context.contentResolver.openInputStream(uri)
                    ?: throw IllegalStateException("Cannot read selected file")
                val buffer = ByteArray(CHUNK_SIZE)
                var sent = 0L
                var lastEmitMs = 0L

                input.use { stream ->
                    while (true) {
                        val read = stream.read(buffer)
                        if (read == -1) break
                        sink.write(buffer, 0, read)
                        sent += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmitMs >= PROGRESS_THROTTLE_MS) {
                            lastEmitMs = now
                            val bps = computeSpeed(sent, startedMs, now)
                            upsertProgress(transferId, sent, meta.sizeBytes, bps)
                            showProgressNotification(
                                transferId = transferId,
                                title = lCtx.getString(R.string.files_notif_sending, meta.name),
                                transferred = sent,
                                total = meta.sizeBytes,
                            )
                        }
                    }
                    sink.flush()
                }
            }
        }

        val request = Request.Builder()
            .url("http://${creds.host}:${creds.port}/api/files/upload/$transferId")
            .addHeader("Authorization", "Bearer ${creds.token}")
            .put(streamingBody)
            .build()

        val call = streamClient.newCall(request)
        activeCalls[transferId] = call

        call.execute().use { response ->
            if (!response.isSuccessful) {
                throw IllegalStateException("HTTP ${response.code}: ${response.message}")
            }
        }

        upsertTransfer(
            MobileTransferItem(
                transferId = transferId,
                fileName = meta.name,
                mimeType = meta.mimeType,
                direction = MobileTransferDirection.PHONE_TO_PC,
                bytesTransferred = meta.sizeBytes,
                totalBytes = meta.sizeBytes,
                bytesPerSec = 0L,
                status = MobileTransferStatus.COMPLETED,
                savedLocation = "PC Downloads",
                localUri = uri,
            ),
        )
        showTerminalNotification(
            transferId = transferId,
            fileName = meta.name,
            success = true,
            viewUri = null,
            mimeType = meta.mimeType,
            subtitle = lCtx.getString(R.string.files_notif_sent, meta.name),
        )
    }

    private data class UriFileMeta(
        val name: String,
        val sizeBytes: Long,
        val mimeType: String,
    )

    private fun resolveUriMetadata(uri: Uri): UriFileMeta? {
        val resolver = context.contentResolver
        var name: String? = null
        var size = -1L

        runCatching {
            resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    val nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = c.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0) name = c.getString(nameIdx)?.trim()
                    if (sizeIdx >= 0 && !c.isNull(sizeIdx)) size = c.getLong(sizeIdx)
                }
            }
        }

        if (size < 0L) {
            runCatching {
                resolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                    if (afd.length >= 0) size = afd.length
                }
            }
        }

        val cleanName = name?.takeIf { it.isNotEmpty() }
            ?: uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotEmpty() }
            ?: "shared_file.bin"
        val mime = resolver.getType(uri)?.takeIf { it.isNotBlank() } ?: "application/octet-stream"
        return UriFileMeta(cleanName, size.coerceAtLeast(0L), mime)
    }

    private interface DownloadDestination {
        val mediaUri: Uri?
        val viewUri: Uri?
        fun openOutputStream(): java.io.OutputStream
    }

    private fun createDownloadDestination(fileName: String, mimeType: String): DownloadDestination {
        val resolver = context.contentResolver
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                put(MediaStore.Downloads.MIME_TYPE, mimeType)
                put(
                    MediaStore.Downloads.RELATIVE_PATH,
                    "${Environment.DIRECTORY_DOWNLOADS}/Seam",
                )
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Failed to allocate MediaStore download entry")
            return object : DownloadDestination {
                override val mediaUri: Uri = uri
                override val viewUri: Uri = uri
                override fun openOutputStream() =
                    resolver.openOutputStream(uri)
                        ?: throw IllegalStateException("Cannot open MediaStore output stream")
            }
        } else {
            val baseDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                ?: context.filesDir
            val dir = File(baseDir, "Seam").apply { mkdirs() }
            var outFile = File(dir, fileName)
            if (outFile.exists()) {
                val base = outFile.nameWithoutExtension
                val ext = outFile.extension
                var n = 1
                while (outFile.exists()) {
                    outFile = File(dir, if (ext.isNotEmpty()) "$base ($n).$ext" else "$base ($n)")
                    n++
                }
            }
            return object : DownloadDestination {
                override val mediaUri: Uri? = null
                override val viewUri: Uri? = FileOpener.toProviderUri(context, outFile)
                override fun openOutputStream() = FileOutputStream(outFile)
            }
        }
    }

    private fun finalizeDownloadDestination(dest: DownloadDestination) {
        val uri = dest.mediaUri ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.IS_PENDING, 0)
            }
            runCatching { context.contentResolver.update(uri, values, null, null) }
        }
    }

    private fun cleanupPendingMedia(transferId: String) {
        val uri = pendingMediaUris.remove(transferId) ?: return
        runCatching { context.contentResolver.delete(uri, null, null) }
    }

    private fun computeSpeed(transferred: Long, startedMs: Long, nowMs: Long): Long {
        val elapsedMs = (nowMs - startedMs).coerceAtLeast(1L)
        return (transferred * 1000L) / elapsedMs
    }

    private fun upsertTransfer(item: MobileTransferItem) {
        _transfers.update { current ->
            val exists = current.any { it.transferId == item.transferId }
            val next = if (exists) {
                current.map { if (it.transferId == item.transferId) item else it }
            } else {
                listOf(item) + current
            }
            next.take(MAX_ITEMS)
        }
    }

    private fun upsertProgress(transferId: String, transferred: Long, total: Long, bps: Long) {
        _transfers.update { current ->
            current.map {
                if (it.transferId != transferId) it
                else it.copy(
                    bytesTransferred = transferred,
                    totalBytes = total.coerceAtLeast(transferred),
                    bytesPerSec = bps,
                    status = MobileTransferStatus.TRANSFERRING,
                    updatedAtMs = System.currentTimeMillis(),
                )
            }
        }
    }

    private fun updateStatus(transferId: String, status: MobileTransferStatus, error: String? = null) {
        _transfers.update { current ->
            current.map {
                if (it.transferId != transferId) it
                else it.copy(
                    status = status,
                    bytesPerSec = 0L,
                    error = error,
                    updatedAtMs = System.currentTimeMillis(),
                )
            }
        }
    }

    private fun canPostNotifications(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun ensureFileChannel(nm: NotificationManager) {
        if (nm.getNotificationChannel(FILE_CHANNEL_ID) != null) return
        val ch = NotificationChannel(
            FILE_CHANNEL_ID,
            context.getString(R.string.notif_files_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = context.getString(R.string.notif_files_channel_desc)
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
        }
        nm.createNotificationChannel(ch)
    }

    private fun showProgressNotification(
        transferId: String,
        title: String,
        transferred: Long,
        total: Long,
    ) {
        if (!canPostNotifications()) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureFileChannel(nm)

        val cancelIntent = PendingIntent.getService(
            context,
            notificationIdFor(transferId) + 20_000,
            Intent(context, PulseLinkService::class.java).apply {
                action = PulseLinkService.ACTION_CANCEL_TRANSFER
                putExtra(PulseLinkService.EXTRA_TRANSFER_ID, transferId)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val lCtx = context.withAppLocale()
        val indeterminate = total <= 0L
        val pct = if (!indeterminate) ((transferred * 100L) / total).toInt().coerceIn(0, 100) else 0
        val notif = NotificationCompat.Builder(context, FILE_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_seam)
            .setContentTitle(title)
            .setContentText(
                if (indeterminate) formatBytes(transferred)
                else "${formatBytes(transferred)} / ${formatBytes(total)} · $pct%",
            )
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setProgress(100, pct, indeterminate)
            .addAction(0, lCtx.getString(R.string.files_action_cancel), cancelIntent)
            .build()

        nm.notify(notificationIdFor(transferId), notif)
    }

    private fun showTerminalNotification(
        transferId: String,
        fileName: String,
        success: Boolean,
        viewUri: Uri?,
        mimeType: String,
        subtitle: String,
    ) {
        if (!canPostNotifications()) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        ensureFileChannel(nm)

        val lCtx = context.withAppLocale()
        val builder = NotificationCompat.Builder(context, FILE_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_seam)
            .setContentTitle(
                if (success) fileName else lCtx.getString(R.string.files_notif_failed, fileName),
            )
            .setContentText(subtitle)
            .setAutoCancel(true)
            .setSilent(true)

        if (success && viewUri != null) {
            val readableUri = FileOpener.ensureReadableContentUri(context, viewUri, fileName) ?: viewUri
            val resolvedMime = FileOpener.resolveMimeType(context, readableUri, fileName, mimeType)
            val viewIntent = FileOpener.buildViewIntent(readableUri, resolvedMime, fromNonActivity = true)
            val pi = PendingIntent.getActivity(
                context,
                notificationIdFor(transferId) + 30_000,
                viewIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            builder.setContentIntent(pi)
        }

        nm.notify(notificationIdFor(transferId), builder.build())
    }

    private fun cancelTransferNotification(transferId: String) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        nm.cancel(notificationIdFor(transferId))
    }
}

fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val units = arrayOf("B", "KB", "MB", "GB")
    var valNum = bytes.toDouble()
    var idx = 0
    while (valNum >= 1024.0 && idx < units.lastIndex) {
        valNum /= 1024.0
        idx++
    }
    return if (idx == 0) "$bytes B"
    else if (valNum >= 100.0) String.format(java.util.Locale.US, "%.0f %s", valNum, units[idx])
    else String.format(java.util.Locale.US, "%.1f %s", valNum, units[idx])
}
