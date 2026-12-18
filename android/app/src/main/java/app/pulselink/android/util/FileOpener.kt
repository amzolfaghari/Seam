package app.pulselink.android.util

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import app.pulselink.android.BuildConfig
import java.io.File

object FileOpener {
    private const val TAG = "SeamFileOpener"

    private val EXTRA_MIME_TYPES = mapOf(
        "apk" to "application/vnd.android.package-archive",
        "jpg" to "image/jpeg",
        "jpeg" to "image/jpeg",
        "png" to "image/png",
        "webp" to "image/webp",
        "gif" to "image/gif",
        "heic" to "image/heic",
        "svg" to "image/svg+xml",
        "pdf" to "application/pdf",
        "mp4" to "video/mp4",
        "mkv" to "video/x-matroska",
        "webm" to "video/webm",
        "mov" to "video/quicktime",
        "mp3" to "audio/mpeg",
        "m4a" to "audio/mp4",
        "wav" to "audio/wav",
        "ogg" to "audio/ogg",
        "flac" to "audio/flac",
        "txt" to "text/plain",
        "md" to "text/markdown",
        "json" to "application/json",
        "csv" to "text/csv",
        "zip" to "application/zip",
        "rar" to "application/vnd.rar",
        "7z" to "application/x-7z-compressed",
        "doc" to "application/msword",
        "docx" to "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" to "application/vnd.ms-excel",
        "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" to "application/vnd.ms-powerpoint",
        "pptx" to "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    )

    fun resolveMimeType(
        context: Context,
        uri: Uri,
        fileName: String,
        hintedMime: String? = null,
    ): String {
        val resolverType = runCatching { context.contentResolver.getType(uri) }
            .getOrNull()
            ?.trim()
            ?.takeIf { it.isNotEmpty() && !it.equals("application/octet-stream", ignoreCase = true) }
        if (resolverType != null) return resolverType

        val ext = fileName.substringAfterLast('.', "").trim().lowercase()
        if (ext.isNotEmpty()) {
            val fromMap = MimeTypeMap.getSingleton()
                .getMimeTypeFromExtension(ext)
                ?.trim()
                ?.takeIf { it.isNotEmpty() && !it.equals("application/octet-stream", ignoreCase = true) }
            if (fromMap != null) return fromMap

            val fromExtra = EXTRA_MIME_TYPES[ext]
            if (fromExtra != null) return fromExtra
        }

        val hinted = hintedMime
            ?.trim()
            ?.takeIf { it.isNotEmpty() && !it.equals("application/octet-stream", ignoreCase = true) }
        if (hinted != null) return hinted

        return "*/*"
    }

    fun toProviderUri(context: Context, file: File): Uri? =
        runCatching {
            FileProvider.getUriForFile(context, "${BuildConfig.APPLICATION_ID}.fileprovider", file)
        }.onFailure { e ->
            Log.w(TAG, "FileProvider.getUriForFile failed for ${file.absolutePath}", e)
        }.getOrNull()

    fun ensureReadableContentUri(
        context: Context,
        uri: Uri?,
        fileName: String,
        savedLocation: String? = null,
    ): Uri? {
        if (uri != null) {
            if (uri.scheme == ContentResolver.SCHEME_FILE) {
                val path = uri.path
                if (!path.isNullOrBlank()) {
                    val file = File(path)
                    if (file.exists()) {
                        return toProviderUri(context, file)
                    }
                }
            } else if (isUriReadable(context, uri)) {
                return uri
            }
        }

        if (!savedLocation.isNullOrBlank()) {
            val f = File(savedLocation)
            if (f.exists()) {
                return toProviderUri(context, f)
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            findInMediaStoreDownloads(context, fileName)?.let { found ->
                if (isUriReadable(context, found)) {
                    return found
                }
            }
        }

        return null
    }

    private fun isUriReadable(context: Context, uri: Uri): Boolean {
        return runCatching {
            context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { true } ?: false
        }.getOrElse { e ->
            Log.w(TAG, "URI not directly readable ($uri): ${e.message}")
            false
        }
    }

    private fun findInMediaStoreDownloads(context: Context, fileName: String): Uri? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        val projection = arrayOf(MediaStore.Downloads._ID)
        val selection = "${MediaStore.Downloads.DISPLAY_NAME} = ?"
        val sortOrder = "${MediaStore.Downloads.DATE_ADDED} DESC"
        return runCatching {
            context.contentResolver.query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                arrayOf(fileName),
                sortOrder,
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val id = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.Downloads._ID))
                    ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                } else {
                    null
                }
            }
        }.onFailure { e ->
            Log.w(TAG, "MediaStore lookup failed for $fileName", e)
        }.getOrNull()
    }

    fun buildViewIntent(uri: Uri, mimeType: String, fromNonActivity: Boolean): Intent =
        Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            clipData = ClipData.newRawUri(null, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            if (fromNonActivity) {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }

    fun openTransferredFile(
        context: Context,
        uri: Uri?,
        fileName: String,
        hintedMime: String? = null,
        savedLocation: String? = null,
    ): Boolean {
        val readableUri = ensureReadableContentUri(context, uri, fileName, savedLocation)
        if (readableUri == null) {
            Log.w(TAG, "No readable content URI available for $fileName (raw=$uri)")
            return false
        }

        val mime = resolveMimeType(context, readableUri, fileName, hintedMime)
        val fromNonActivity = context !is Activity

        try {
            context.startActivity(buildViewIntent(readableUri, mime, fromNonActivity))
            return true
        } catch (e: ActivityNotFoundException) {
            Log.w(TAG, "No direct viewer for mime=$mime uri=$readableUri; retrying chooser with */*", e)
        } catch (e: SecurityException) {
            Log.w(TAG, "SecurityException opening uri=$readableUri with mime=$mime", e)
        } catch (e: Throwable) {
            Log.w(TAG, "Unexpected error opening uri=$readableUri with mime=$mime", e)
        }

        if (mime != "*/*") {
            try {
                val fallback = buildViewIntent(readableUri, "*/*", fromNonActivity)
                val chooser = Intent.createChooser(fallback, fileName).apply {
                    clipData = ClipData.newRawUri(null, readableUri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    if (fromNonActivity) {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                }
                context.startActivity(chooser)
                return true
            } catch (e: ActivityNotFoundException) {
                Log.w(TAG, "Fallback chooser */* also found no viewer for $readableUri", e)
            } catch (e: SecurityException) {
                Log.w(TAG, "Fallback chooser SecurityException for $readableUri", e)
            } catch (e: Throwable) {
                Log.w(TAG, "Fallback chooser failed for $readableUri", e)
            }
        }

        return false
    }
}
