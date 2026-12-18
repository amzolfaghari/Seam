package app.pulselink.android.data

import app.pulselink.android.service.formatBytes
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProtocolModelsTest {

    @Test
    fun parsesDesktopQrPayload() {
        val raw = """
            {
              "pl": 1,
              "host": "192.168.1.42",
              "alt": ["10.0.0.5"],
              "port": 51820,
              "token": "q8Vb3XzK9pLmN2rT7wYc4dFh6jGs1aEu",
              "name": "Amin's Workstation",
              "id": "5d7c0e9a-3b1f-4c55-9a52-3f0f0b7a6c11",
              "bt": "AA:BB:CC:DD:EE:FF"
            }
        """.trimIndent()
        val parsed = PulseJson.decodeFromString<QrPairingPayload>(raw)
        assertEquals(1, parsed.pl)
        assertEquals("192.168.1.42", parsed.host)
        assertEquals(listOf("10.0.0.5"), parsed.alt)
        assertEquals(51820, parsed.port)
        assertEquals("q8Vb3XzK9pLmN2rT7wYc4dFh6jGs1aEu", parsed.token)
        assertEquals("Amin's Workstation", parsed.name)
        assertEquals("5d7c0e9a-3b1f-4c55-9a52-3f0f0b7a6c11", parsed.id)
        assertEquals("AA:BB:CC:DD:EE:FF", parsed.bt)

        val legacyRaw = """{"pl":1,"host":"127.0.0.1","port":51820,"token":"abc","name":"PC","id":"1"}"""
        val legacyParsed = PulseJson.decodeFromString<QrPairingPayload>(legacyRaw)
        assertEquals(null, legacyParsed.bt)
    }

    @Test
    fun serializesAuthEnvelopeWithDefaults() {
        val env = PacketEnvelope.create(
            PacketType.AUTH,
            AuthPayload(
                token = "abc123",
                deviceId = "dev-1",
                deviceName = "Pixel 9 Pro",
                model = "Google Pixel 9 Pro",
                osVersion = "15",
                transport = "bluetooth",
            ),
        )
        val obj = PulseJson.parseToJsonElement(env.toJsonString()).jsonObject
        assertEquals(1, obj["v"]?.jsonPrimitive?.int)
        assertEquals("auth", obj["type"]?.jsonPrimitive?.content)
        val payload = obj["payload"]!!.jsonObject
        assertEquals("android", payload["platform"]?.jsonPrimitive?.content)
        assertEquals(1, payload["protocolVersion"]?.jsonPrimitive?.int)
        assertEquals("Pixel 9 Pro", payload["deviceName"]?.jsonPrimitive?.content)
        assertEquals("bluetooth", payload["transport"]?.jsonPrimitive?.content)
    }

    @Test
    fun roundTripsNotificationAndDeviceStatus() {
        val notifEnv = PacketEnvelope.create(
            PacketType.NOTIFICATION_POSTED,
            NotificationPostedPayload(
                key = "0|org.telegram.messenger|1234|null|10123",
                packageName = "org.telegram.messenger",
                appName = "Telegram",
                title = "Sara",
                text = "سلام! امشب میای؟",
                postedAt = 1765665001950L,
                canReply = true,
            ),
        )
        val decodedNotif = PulseJson.decodeFromString<PacketEnvelope>(notifEnv.toJsonString())
            .parsePayload<NotificationPostedPayload>()
        assertEquals("سلام! امشب میای؟", decodedNotif.text)
        assertTrue(decodedNotif.canReply)

        val statusEnv = PacketEnvelope.create(
            PacketType.DEVICE_STATUS,
            DeviceStatusPayload(
                battery = BatteryInfo(level = 78, charging = true),
                network = NetworkInfo(kind = "wifi", ssid = "HomeNet-5G", signal = 3),
                sims = listOf(SimInfoPayload(subscriptionId = 1, displayName = "MCI", slotIndex = 0)),
            ),
        )
        val statusObj = PulseJson.parseToJsonElement(statusEnv.toJsonString()).jsonObject["payload"]!!.jsonObject
        assertEquals("wifi", statusObj["network"]!!.jsonObject["type"]!!.jsonPrimitive.content)
        val statusDecoded = PulseJson.decodeFromString<PacketEnvelope>(statusEnv.toJsonString())
            .parsePayload<DeviceStatusPayload>()
        assertEquals(1, statusDecoded.sims.single().subscriptionId)

        val legacyStatusRaw = """{"v":1,"type":"device_status","id":"2","ts":100,"payload":{"battery":{"level":50,"charging":false}}}"""
        val legacyStatusDecoded = PulseJson.decodeFromString<PacketEnvelope>(legacyStatusRaw)
            .parsePayload<DeviceStatusPayload>()
        assertTrue(legacyStatusDecoded.sims.isEmpty())

        val pingEnv = PacketEnvelope.create(PacketType.PING, PingPayload(nonce = JsonPrimitive(42)))
        val pingDecoded = PulseJson.decodeFromString<PacketEnvelope>(pingEnv.toJsonString())
            .parsePayload<PingPayload>()
        assertEquals(42, pingDecoded.nonce?.jsonPrimitive?.int)
    }

    @Test
    fun clipboardUpdateAutoCopyAndBackwardCompat() {
        val defaultEnv = PacketEnvelope.create(
            PacketType.CLIPBOARD_UPDATE,
            ClipboardUpdatePayload(text = "hello", source = "phone"),
        )
        val defaultObj = PulseJson.parseToJsonElement(defaultEnv.toJsonString()).jsonObject["payload"]!!.jsonObject
        assertFalse(defaultObj["autoCopy"]!!.jsonPrimitive.content.toBoolean())

        val shareEnv = PacketEnvelope.create(
            PacketType.CLIPBOARD_UPDATE,
            ClipboardUpdatePayload(text = "shared text", source = "phone", autoCopy = true),
        )
        val shareDecoded = PulseJson.decodeFromString<PacketEnvelope>(shareEnv.toJsonString())
            .parsePayload<ClipboardUpdatePayload>()
        assertTrue(shareDecoded.autoCopy)
        assertEquals("shared text", shareDecoded.text)

        val legacyRaw = """{"v":1,"type":"clipboard_update","id":"1","ts":100,"payload":{"text":"legacy","source":"phone"}}"""
        val legacyDecoded = PulseJson.decodeFromString<PacketEnvelope>(legacyRaw)
            .parsePayload<ClipboardUpdatePayload>()
        assertFalse(legacyDecoded.autoCopy)
        assertEquals("legacy", legacyDecoded.text)
    }

    @Test
    fun roundTripsCallAndContactsPackets() {
        val callEnv = PacketEnvelope.create(
            PacketType.CALL_STATE_CHANGED,
            CallStateChangedPayload(
                callId = "call-1",
                state = "ringing",
                direction = "incoming",
                phoneNumber = "+989123456789",
                contactName = "سارا راد",
                photoBase64 = null,
                startedAt = 1765665010000L,
                connectedAt = null,
                ringerSilenced = true,
            ),
        )
        val callDecoded = PulseJson.decodeFromString<PacketEnvelope>(callEnv.toJsonString())
            .parsePayload<CallStateChangedPayload>()
        assertEquals("ringing", callDecoded.state)
        assertEquals("سارا راد", callDecoded.contactName)
        assertTrue(callDecoded.ringerSilenced)

        val legacyCallRaw = """{"v":1,"type":"call_state_changed","id":"3","ts":100,"payload":{"callId":"c0","state":"ringing","direction":"incoming","phoneNumber":"123","startedAt":100}}"""
        val legacyCallDecoded = PulseJson.decodeFromString<PacketEnvelope>(legacyCallRaw)
            .parsePayload<CallStateChangedPayload>()
        assertFalse(legacyCallDecoded.ringerSilenced)

        val actionEnv = PacketEnvelope.create(
            PacketType.CALL_ACTION,
            CallActionPayload(action = "dial", phoneNumber = "+989123456789", subscriptionId = 2),
        )
        val actionDecoded = PulseJson.decodeFromString<PacketEnvelope>(actionEnv.toJsonString())
            .parsePayload<CallActionPayload>()
        assertEquals("dial", actionDecoded.action)
        assertEquals("+989123456789", actionDecoded.phoneNumber)
        assertEquals(2, actionDecoded.subscriptionId)

        val legacyActionRaw = """{"v":1,"type":"call_action","id":"4","ts":100,"payload":{"action":"answer"}}"""
        val legacyActionDecoded = PulseJson.decodeFromString<PacketEnvelope>(legacyActionRaw)
            .parsePayload<CallActionPayload>()
        assertEquals(null, legacyActionDecoded.subscriptionId)

        val logEnv = PacketEnvelope.create(
            PacketType.CALL_LOG_RESPONSE,
            CallLogResponsePayload(
                requestId = "req-1",
                items = listOf(
                    CallLogItemPayload(
                        id = "1",
                        phoneNumber = "09123456789",
                        contactName = "Ali",
                        callType = "missed",
                        timestamp = 1765665000000L,
                        durationSec = 0L,
                    ),
                ),
            ),
        )
        val logDecoded = PulseJson.decodeFromString<PacketEnvelope>(logEnv.toJsonString())
            .parsePayload<CallLogResponsePayload>()
        assertEquals("missed", logDecoded.items.single().callType)

        val contactsEnv = PacketEnvelope.create(
            PacketType.CONTACTS_RESPONSE,
            ContactsResponsePayload(
                requestId = "req-2",
                items = listOf(
                    ContactItemPayload(
                        id = "10",
                        displayName = "سارا راد",
                        starred = true,
                        phones = listOf(ContactPhonePayload("+989123456789", "Mobile")),
                    ),
                ),
            ),
        )
        val contactsDecoded = PulseJson.decodeFromString<PacketEnvelope>(contactsEnv.toJsonString())
            .parsePayload<ContactsResponsePayload>()
        assertTrue(contactsDecoded.items.single().starred)
        assertEquals("Mobile", contactsDecoded.items.single().phones.single().label)
    }

    @Test
    fun roundTripsSmsPacketsWithPersianAndDualSim() {
        val threadsEnv = PacketEnvelope.create(
            PacketType.SMS_THREADS_RESPONSE,
            SmsThreadsResponsePayload(
                requestId = "sms-req-1",
                sims = listOf(SimInfoPayload(subscriptionId = 2, displayName = "Irancell", slotIndex = 1)),
                threads = listOf(
                    SmsThreadSummaryPayload(
                        threadId = "42",
                        address = "+989123456789",
                        contactName = "سارا راد",
                        snippet = "سلام! خوبی؟",
                        timestamp = 1765665001000L,
                        unreadCount = 2,
                        messageCount = 15,
                    ),
                ),
            ),
        )
        val threadsDecoded = PulseJson.decodeFromString<PacketEnvelope>(threadsEnv.toJsonString())
            .parsePayload<SmsThreadsResponsePayload>()
        assertEquals("Irancell", threadsDecoded.sims.single().displayName)
        assertEquals("سارا راد", threadsDecoded.threads.single().contactName)
        assertEquals(2, threadsDecoded.threads.single().unreadCount)

        val updatedEnv = PacketEnvelope.create(
            PacketType.SMS_UPDATED,
            SmsUpdatedPayload(
                threadId = "42",
                address = "+989123456789",
                contactName = "سارا راد",
                latestMessage = SmsMessagePayload(
                    id = "900",
                    threadId = "42",
                    address = "+989123456789",
                    body = "کد تایید شما: ۴۸۲۹۱۹",
                    timestamp = 1765665005000L,
                    direction = "incoming",
                    status = "received",
                    read = false,
                ),
            ),
        )
        val updatedDecoded = PulseJson.decodeFromString<PacketEnvelope>(updatedEnv.toJsonString())
            .parsePayload<SmsUpdatedPayload>()
        assertEquals("received", updatedDecoded.latestMessage.status)
        assertEquals("کد تایید شما: ۴۸۲۹۱۹", updatedDecoded.latestMessage.body)
    }

    @Test
    fun roundTripsFileTransferSignalingPackets() {
        val offerEnv = PacketEnvelope.create(
            PacketType.FILE_OFFER,
            FileOfferPayload(
                transferId = "tr-1",
                fileName = "گزارش طراحی.pdf",
                mimeType = "application/pdf",
                sizeBytes = 14_820_412L,
            ),
        )
        val offerDecoded = PulseJson.decodeFromString<PacketEnvelope>(offerEnv.toJsonString())
            .parsePayload<FileOfferPayload>()
        assertEquals("tr-1", offerDecoded.transferId)
        assertEquals("گزارش طراحی.pdf", offerDecoded.fileName)
        assertEquals(14_820_412L, offerDecoded.sizeBytes)

        val initEnv = PacketEnvelope.create(
            PacketType.FILE_UPLOAD_INIT,
            FileUploadInitPayload(
                transferId = "tr-2",
                fileName = "photo.jpg",
                mimeType = "image/jpeg",
                sizeBytes = 2_048_000L,
            ),
        )
        val initDecoded = PulseJson.decodeFromString<PacketEnvelope>(initEnv.toJsonString())
            .parsePayload<FileUploadInitPayload>()
        assertEquals("image/jpeg", initDecoded.mimeType)

        val progEnv = PacketEnvelope.create(
            PacketType.FILE_PROGRESS,
            FileProgressPayload(transferId = "tr-1", bytesTransferred = 5_000_000L, totalBytes = 14_820_412L),
        )
        val progDecoded = PulseJson.decodeFromString<PacketEnvelope>(progEnv.toJsonString())
            .parsePayload<FileProgressPayload>()
        assertEquals(5_000_000L, progDecoded.bytesTransferred)

        val compEnv = PacketEnvelope.create(
            PacketType.FILE_COMPLETE,
            FileCompletePayload(
                transferId = "tr-2",
                success = true,
                savedLocation = "/home/amin/Downloads/PulseLink/photo.jpg",
            ),
        )
        val compDecoded = PulseJson.decodeFromString<PacketEnvelope>(compEnv.toJsonString())
            .parsePayload<FileCompletePayload>()
        assertTrue(compDecoded.success)
        assertEquals("/home/amin/Downloads/PulseLink/photo.jpg", compDecoded.savedLocation)
    }

    @Test
    fun parsesThemeLanguageAndTransportModes() {
        assertEquals(AppThemeMode.DARK, AppThemeMode.fromWire("dark"))
        assertEquals(AppThemeMode.LIGHT, AppThemeMode.fromWire("LIGHT"))
        assertEquals(AppThemeMode.SYSTEM, AppThemeMode.fromWire(" system "))
        assertEquals(AppThemeMode.DARK, AppThemeMode.fromWire(null))
        assertEquals(AppThemeMode.DARK, AppThemeMode.fromWire("unknown"))

        assertEquals(AppLanguage.EN, AppLanguage.fromWire("en"))
        assertEquals(AppLanguage.FA, AppLanguage.fromWire("FA"))
        assertEquals(AppLanguage.EN, AppLanguage.fromWire(null))
        assertEquals(AppLanguage.EN, AppLanguage.fromWire("de"))

        assertEquals(TransportMode.AUTO, TransportMode.fromWire("auto"))
        assertEquals(TransportMode.WIFI, TransportMode.fromWire("wifi"))
        assertEquals(TransportMode.USB, TransportMode.fromWire("USB"))
        assertEquals(TransportMode.BLUETOOTH, TransportMode.fromWire("bluetooth"))
        assertEquals(TransportMode.AUTO, TransportMode.fromWire("other"))
    }

    @Test
    fun formatsBytesHumanReadably() {
        assertEquals("0 B", formatBytes(0L))
        assertEquals("512 B", formatBytes(512L))
        assertEquals("1.5 KB", formatBytes(1536L))
        assertEquals("10.0 MB", formatBytes(10L * 1024L * 1024L))
        assertEquals("2.0 GB", formatBytes(2L * 1024L * 1024L * 1024L))
    }
}
