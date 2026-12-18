package app.pulselink.android.service

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.CallLog
import android.provider.ContactsContract
import android.util.Base64
import androidx.core.content.ContextCompat
import app.pulselink.android.data.CallLogItemPayload
import app.pulselink.android.data.ContactItemPayload
import app.pulselink.android.data.ContactPhonePayload
import java.io.ByteArrayOutputStream
import kotlin.math.min

data class CallerLookup(
    val contactName: String?,
    val photoBase64: String?,
)

class PermissionDeniedException(val code: String, message: String) : SecurityException(message)

/**
 * Thread-safe repository querying Android `CallLog` and `ContactsContract` providers.
 */
class ContactsAndCallsRepository(private val context: Context) {

    fun hasCallLogPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALL_LOG) ==
            PackageManager.PERMISSION_GRANTED

    fun hasContactsPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED

    fun lookupCaller(phoneNumber: String): CallerLookup {
        val cleaned = phoneNumber.trim()
        if (cleaned.isEmpty() || !hasContactsPermission()) {
            return CallerLookup(null, null)
        }
        return runCatching {
            val uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(cleaned),
            )
            val projection = arrayOf(
                ContactsContract.PhoneLookup.DISPLAY_NAME,
                ContactsContract.PhoneLookup.PHOTO_URI,
            )
            context.contentResolver.query(uri, projection, null, null, null)?.use { cursor ->
                if (!cursor.moveToFirst()) return@runCatching CallerLookup(null, null)
                val name = cursor.getString(0)?.trim()?.takeIf { it.isNotEmpty() }
                val photoUri = cursor.getString(1)?.trim()?.takeIf { it.isNotEmpty() }
                val photoB64 = photoUri?.let(::encodeThumbnailBase64)
                CallerLookup(name, photoB64)
            } ?: CallerLookup(null, null)
        }.getOrElse { CallerLookup(null, null) }
    }

    fun queryCallLog(limit: Int = 100): Result<List<CallLogItemPayload>> {
        if (!hasCallLogPermission()) {
            return Result.failure(
                PermissionDeniedException(
                    code = "permission_denied_call_log",
                    message = "Call History permission (READ_CALL_LOG) is not granted on the phone.",
                ),
            )
        }

        val safeLimit = limit.coerceIn(1, 300)
        return runCatching {
            val canResolveContacts = hasContactsPermission()
            val nameCache = HashMap<String, String?>()
            val items = ArrayList<CallLogItemPayload>(min(safeLimit, 64))

            val projection = arrayOf(
                CallLog.Calls._ID,
                CallLog.Calls.NUMBER,
                CallLog.Calls.CACHED_NAME,
                CallLog.Calls.TYPE,
                CallLog.Calls.DATE,
                CallLog.Calls.DURATION,
            )

            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} DESC",
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(CallLog.Calls._ID)
                val numIdx = cursor.getColumnIndexOrThrow(CallLog.Calls.NUMBER)
                val nameIdx = cursor.getColumnIndexOrThrow(CallLog.Calls.CACHED_NAME)
                val typeIdx = cursor.getColumnIndexOrThrow(CallLog.Calls.TYPE)
                val dateIdx = cursor.getColumnIndexOrThrow(CallLog.Calls.DATE)
                val durIdx = cursor.getColumnIndexOrThrow(CallLog.Calls.DURATION)

                while (cursor.moveToNext() && items.size < safeLimit) {
                    val id = cursor.getString(idIdx) ?: cursor.position.toString()
                    val number = cursor.getString(numIdx)?.trim().orEmpty()
                    var name = cursor.getString(nameIdx)?.trim()?.takeIf { it.isNotEmpty() }
                    if (name == null && canResolveContacts && number.isNotEmpty()) {
                        name = nameCache.getOrPut(number) {
                            lookupCallerName(number)
                        }
                    }

                    val callType = when (cursor.getInt(typeIdx)) {
                        CallLog.Calls.INCOMING_TYPE -> "incoming"
                        CallLog.Calls.OUTGOING_TYPE -> "outgoing"
                        CallLog.Calls.MISSED_TYPE -> "missed"
                        CallLog.Calls.REJECTED_TYPE,
                        CallLog.Calls.BLOCKED_TYPE,
                        -> "rejected"
                        else -> "incoming"
                    }

                    items += CallLogItemPayload(
                        id = id,
                        phoneNumber = number,
                        contactName = name,
                        callType = callType,
                        timestamp = cursor.getLong(dateIdx),
                        durationSec = cursor.getLong(durIdx).coerceAtLeast(0L),
                    )
                }
            }
            items
        }
    }

    fun queryContacts(): Result<List<ContactItemPayload>> {
        if (!hasContactsPermission()) {
            return Result.failure(
                PermissionDeniedException(
                    code = "permission_denied_contacts",
                    message = "Contacts permission (READ_CONTACTS) is not granted on the phone.",
                ),
            )
        }

        return runCatching {
            data class MutableContact(
                val id: String,
                val displayName: String,
                var starred: Boolean,
                val seenNumbers: MutableSet<String> = LinkedHashSet(),
                val phones: MutableList<ContactPhonePayload> = ArrayList(),
            )

            val grouped = LinkedHashMap<String, MutableContact>()
            val projection = arrayOf(
                ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY,
                ContactsContract.CommonDataKinds.Phone.STARRED,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.NORMALIZED_NUMBER,
                ContactsContract.CommonDataKinds.Phone.TYPE,
                ContactsContract.CommonDataKinds.Phone.LABEL,
            )

            val sortOrder =
                "${ContactsContract.CommonDataKinds.Phone.STARRED} DESC, " +
                    "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY} COLLATE LOCALIZED ASC"

            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                sortOrder,
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.CONTACT_ID)
                val nameIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME_PRIMARY)
                val starIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.STARRED)
                val numIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER)
                val normIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NORMALIZED_NUMBER)
                val typeIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.TYPE)
                val labelIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.LABEL)

                while (cursor.moveToNext()) {
                    val contactId = cursor.getString(idIdx) ?: continue
                    val rawNumber = cursor.getString(numIdx)?.trim().orEmpty()
                    if (rawNumber.isEmpty()) continue

                    val displayName = cursor.getString(nameIdx)?.trim()?.takeIf { it.isNotEmpty() }
                        ?: rawNumber
                    val starred = cursor.getInt(starIdx) == 1
                    val normalized = cursor.getString(normIdx)
                        ?.trim()
                        ?.takeIf { it.isNotEmpty() }
                        ?: rawNumber.filter { it.isDigit() || it == '+' }.ifEmpty { rawNumber }

                    val phoneType = cursor.getInt(typeIdx)
                    val customLabel = cursor.getString(labelIdx)
                    val label = ContactsContract.CommonDataKinds.Phone
                        .getTypeLabel(context.resources, phoneType, customLabel)
                        .toString()
                        .trim()
                        .ifEmpty { "Phone" }

                    val entry = grouped.getOrPut(contactId) {
                        MutableContact(id = contactId, displayName = displayName, starred = starred)
                    }
                    if (starred) entry.starred = true

                    if (entry.seenNumbers.add(normalized)) {
                        entry.phones += ContactPhonePayload(number = rawNumber, label = label)
                    }
                }
            }

            grouped.values
                .filter { it.phones.isNotEmpty() }
                .map {
                    ContactItemPayload(
                        id = it.id,
                        displayName = it.displayName,
                        starred = it.starred,
                        phones = it.phones,
                    )
                }
        }
    }

    fun lookupCallerName(phoneNumber: String): String? {
        if (phoneNumber.isBlank() || !hasContactsPermission()) return null
        return runCatching {
            val uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(phoneNumber),
            )
            context.contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null,
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0)?.trim()?.takeIf { it.isNotEmpty() }
                else null
            }
        }.getOrNull()
    }

    private fun encodeThumbnailBase64(photoUri: String): String? {
        return runCatching {
            val uri = Uri.parse(photoUri)
            val bitmap = context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream)
            } ?: return null

            val targetPx = 96
            val minSide = min(bitmap.width, bitmap.height).coerceAtLeast(1)
            val cropX = (bitmap.width - minSide) / 2
            val cropY = (bitmap.height - minSide) / 2
            val square = Bitmap.createBitmap(bitmap, cropX, cropY, minSide, minSide)
            val scaled = if (minSide == targetPx) square else Bitmap.createScaledBitmap(square, targetPx, targetPx, true)

            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 78, out)
            if (scaled !== square) scaled.recycle()
            if (square !== bitmap) square.recycle()
            bitmap.recycle()

            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        }.getOrNull()
    }
}
