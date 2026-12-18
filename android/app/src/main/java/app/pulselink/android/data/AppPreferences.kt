package app.pulselink.android.data

import android.content.Context
import android.os.Build
import androidx.annotation.StringRes
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import app.pulselink.android.R
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.util.UUID

private val Context.pulseDataStore: DataStore<Preferences> by preferencesDataStore(name = "pulselink_prefs")

enum class TransportMode(val wire: String, val label: String) {
    AUTO("auto", "Auto"),
    WIFI("wifi", "Wi-Fi"),
    USB("usb", "USB"),
    BLUETOOTH("bluetooth", "Bluetooth");

    @StringRes
    fun labelRes(): Int = when (this) {
        AUTO -> R.string.transport_auto
        WIFI -> R.string.transport_wifi
        USB -> R.string.transport_usb
        BLUETOOTH -> R.string.transport_bluetooth
    }

    companion object {
        fun fromWire(raw: String?): TransportMode =
            entries.firstOrNull { it.wire.equals(raw?.trim(), ignoreCase = true) } ?: AUTO
    }
}

enum class ActiveTransport(val wire: String, val label: String) {
    WIFI("wifi", "Wi-Fi"),
    USB("usb", "USB"),
    BLUETOOTH("bluetooth", "Bluetooth");

    @StringRes
    fun labelRes(): Int = when (this) {
        WIFI -> R.string.transport_wifi
        USB -> R.string.transport_usb
        BLUETOOTH -> R.string.transport_bluetooth
    }
}

enum class AppThemeMode(val wire: String) {
    DARK("dark"),
    LIGHT("light"),
    SYSTEM("system");

    companion object {
        fun fromWire(raw: String?): AppThemeMode =
            entries.firstOrNull { it.wire.equals(raw?.trim(), ignoreCase = true) } ?: DARK
    }
}

enum class AppLanguage(val wire: String) {
    EN("en"),
    FA("fa");

    companion object {
        fun fromWire(raw: String?): AppLanguage =
            entries.firstOrNull { it.wire.equals(raw?.trim(), ignoreCase = true) } ?: EN
    }
}

data class PairedDesktop(
    val host: String,
    val altHosts: List<String>,
    val port: Int,
    val token: String,
    val desktopName: String,
    val desktopId: String,
    val btAddress: String? = null,
    val btName: String? = null,
) {
    val isConfigured: Boolean
        get() = token.isNotBlank() && port in 1..65535 &&
            (host.isNotBlank() || !btAddress.isNullOrBlank())

    fun candidateWifiHosts(): List<String> =
        (listOf(host) + altHosts)
            .map { it.trim() }
            .filter { it.isNotEmpty() && it != "127.0.0.1" && it != "localhost" }
            .distinct()
}

data class UserSettings(
    val deviceId: String,
    val deviceName: String,
    val pairedDesktop: PairedDesktop?,
    val connectionMode: TransportMode,
    val pairedBtAddress: String?,
    val pairedBtName: String?,
    val autoReconnect: Boolean,
    val notificationSync: Boolean,
    val excludeSystemApps: Boolean,
    val excludedPackages: Set<String>,
    val clipboardSync: Boolean,
    val userManuallyDisconnected: Boolean,
    val onboardingCompleted: Boolean,
    val themeMode: AppThemeMode = AppThemeMode.DARK,
    val language: AppLanguage = AppLanguage.EN,
)

class AppPreferences(private val context: Context) {

    private object Keys {
        val DEVICE_ID = stringPreferencesKey("device_id")
        val DEVICE_NAME = stringPreferencesKey("device_name")
        val HOST = stringPreferencesKey("host")
        val ALT_HOSTS = stringPreferencesKey("alt_hosts")
        val PORT = intPreferencesKey("port")
        val TOKEN = stringPreferencesKey("token")
        val DESKTOP_NAME = stringPreferencesKey("desktop_name")
        val DESKTOP_ID = stringPreferencesKey("desktop_id")
        val CONNECTION_MODE = stringPreferencesKey("connection_mode")
        val BT_ADDRESS = stringPreferencesKey("bt_address")
        val BT_NAME = stringPreferencesKey("bt_name")

        val AUTO_RECONNECT = booleanPreferencesKey("auto_reconnect")
        val NOTIFICATION_SYNC = booleanPreferencesKey("notification_sync")
        val EXCLUDE_SYSTEM_APPS = booleanPreferencesKey("exclude_system_apps")
        val EXCLUDED_PACKAGES = stringSetPreferencesKey("excluded_packages")
        val CLIPBOARD_SYNC = booleanPreferencesKey("clipboard_sync")
        val USER_DISCONNECTED = booleanPreferencesKey("user_disconnected")
        val ONBOARDING_COMPLETED = booleanPreferencesKey("onboarding_completed")
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val LANGUAGE = stringPreferencesKey("language")
    }

    val settingsFlow: Flow<UserSettings> = context.pulseDataStore.data.map { prefs ->
        val deviceId = prefs[Keys.DEVICE_ID] ?: ""
        val defaultName = Build.MODEL?.takeIf { it.isNotBlank() } ?: "Android Phone"
        val deviceName = prefs[Keys.DEVICE_NAME]?.takeIf { it.isNotBlank() } ?: defaultName

        val host = prefs[Keys.HOST].orEmpty()
        val token = prefs[Keys.TOKEN].orEmpty()
        val port = prefs[Keys.PORT] ?: ProtocolConstants.DEFAULT_PORT
        val btAddr = prefs[Keys.BT_ADDRESS]?.trim()?.takeIf { it.isNotBlank() }
        val btName = prefs[Keys.BT_NAME]?.trim()?.takeIf { it.isNotBlank() }
        val desktop = if (token.isNotBlank() && (host.isNotBlank() || btAddr != null)) {
            PairedDesktop(
                host = host.ifBlank { "127.0.0.1" },
                altHosts = prefs[Keys.ALT_HOSTS]
                    ?.split(",")
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?: emptyList(),
                port = port,
                token = token,
                desktopName = prefs[Keys.DESKTOP_NAME]?.takeIf { it.isNotBlank() } ?: "PulseLink Desktop",
                desktopId = prefs[Keys.DESKTOP_ID].orEmpty(),
                btAddress = btAddr,
                btName = btName,
            )
        } else {
            null
        }

        UserSettings(
            deviceId = deviceId,
            deviceName = deviceName,
            pairedDesktop = desktop,
            connectionMode = TransportMode.fromWire(prefs[Keys.CONNECTION_MODE]),
            pairedBtAddress = btAddr,
            pairedBtName = btName,
            autoReconnect = prefs[Keys.AUTO_RECONNECT] ?: true,
            notificationSync = prefs[Keys.NOTIFICATION_SYNC] ?: true,
            excludeSystemApps = prefs[Keys.EXCLUDE_SYSTEM_APPS] ?: true,
            excludedPackages = prefs[Keys.EXCLUDED_PACKAGES] ?: emptySet(),
            clipboardSync = prefs[Keys.CLIPBOARD_SYNC] ?: true,
            userManuallyDisconnected = prefs[Keys.USER_DISCONNECTED] ?: false,
            onboardingCompleted = prefs[Keys.ONBOARDING_COMPLETED] ?: false,
            themeMode = AppThemeMode.fromWire(prefs[Keys.THEME_MODE]),
            language = AppLanguage.fromWire(prefs[Keys.LANGUAGE]),
        )
    }

    suspend fun ensureDeviceId(): String {
        val current = context.pulseDataStore.data.first()[Keys.DEVICE_ID]
        if (!current.isNullOrBlank()) return current
        val generated = UUID.randomUUID().toString().replace("-", "").take(16)
        context.pulseDataStore.edit { it[Keys.DEVICE_ID] = generated }
        return generated
    }

    suspend fun currentSettings(): UserSettings {
        val id = ensureDeviceId()
        return settingsFlow.first().copy(deviceId = id)
    }

    suspend fun savePairedDesktop(desktop: PairedDesktop) {
        ensureDeviceId()
        context.pulseDataStore.edit { prefs ->
            prefs[Keys.HOST] = desktop.host.trim().ifEmpty { "127.0.0.1" }
            prefs[Keys.ALT_HOSTS] = desktop.altHosts.joinToString(",")
            prefs[Keys.PORT] = desktop.port
            prefs[Keys.TOKEN] = desktop.token.trim()
            prefs[Keys.DESKTOP_NAME] = desktop.desktopName.ifBlank { "PulseLink Desktop" }
            prefs[Keys.DESKTOP_ID] = desktop.desktopId
            val bt = desktop.btAddress?.trim()?.takeIf { it.isNotEmpty() }
            if (bt != null) {
                prefs[Keys.BT_ADDRESS] = bt
                desktop.btName?.trim()?.takeIf { it.isNotEmpty() }?.let { prefs[Keys.BT_NAME] = it }
            }
            prefs[Keys.USER_DISCONNECTED] = false
        }
    }

    suspend fun setConnectionMode(mode: TransportMode) {
        context.pulseDataStore.edit { it[Keys.CONNECTION_MODE] = mode.wire }
    }

    suspend fun savePairedBluetoothDevice(address: String, name: String?) {
        val clean = address.trim()
        if (clean.isEmpty()) return
        context.pulseDataStore.edit { prefs ->
            prefs[Keys.BT_ADDRESS] = clean
            if (!name.isNullOrBlank()) {
                prefs[Keys.BT_NAME] = name.trim()
            }
        }
    }

    suspend fun updateDesktopIdentity(desktopId: String, desktopName: String) {
        context.pulseDataStore.edit { prefs ->
            if (desktopId.isNotBlank()) prefs[Keys.DESKTOP_ID] = desktopId
            if (desktopName.isNotBlank()) prefs[Keys.DESKTOP_NAME] = desktopName
        }
    }

    suspend fun updateDeviceName(name: String) {
        val clean = name.trim().take(48).ifEmpty { Build.MODEL ?: "Android Phone" }
        context.pulseDataStore.edit { it[Keys.DEVICE_NAME] = clean }
    }

    suspend fun setAutoReconnect(enabled: Boolean) {
        context.pulseDataStore.edit { it[Keys.AUTO_RECONNECT] = enabled }
    }

    suspend fun setNotificationSync(enabled: Boolean) {
        context.pulseDataStore.edit { it[Keys.NOTIFICATION_SYNC] = enabled }
    }

    suspend fun setExcludeSystemApps(enabled: Boolean) {
        context.pulseDataStore.edit { it[Keys.EXCLUDE_SYSTEM_APPS] = enabled }
    }

    suspend fun togglePackageExcluded(packageName: String, excluded: Boolean) {
        context.pulseDataStore.edit { prefs ->
            val current = prefs[Keys.EXCLUDED_PACKAGES] ?: emptySet()
            prefs[Keys.EXCLUDED_PACKAGES] = if (excluded) current + packageName else current - packageName
        }
    }

    suspend fun setClipboardSync(enabled: Boolean) {
        context.pulseDataStore.edit { it[Keys.CLIPBOARD_SYNC] = enabled }
    }

    suspend fun setUserManuallyDisconnected(disconnected: Boolean) {
        context.pulseDataStore.edit { it[Keys.USER_DISCONNECTED] = disconnected }
    }

    suspend fun setOnboardingCompleted(completed: Boolean) {
        context.pulseDataStore.edit { it[Keys.ONBOARDING_COMPLETED] = completed }
    }

    suspend fun setThemeMode(mode: AppThemeMode) {
        context.getSharedPreferences(BOOT_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(BOOT_THEME_KEY, mode.wire)
            .apply()
        context.pulseDataStore.edit { it[Keys.THEME_MODE] = mode.wire }
    }

    suspend fun setLanguage(language: AppLanguage) {
        context.getSharedPreferences(BOOT_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(BOOT_LANGUAGE_KEY, language.wire)
            .apply()
        context.pulseDataStore.edit { it[Keys.LANGUAGE] = language.wire }
    }

    suspend fun clearPairedDesktop() {
        context.pulseDataStore.edit { prefs ->
            prefs.remove(Keys.HOST)
            prefs.remove(Keys.ALT_HOSTS)
            prefs.remove(Keys.PORT)
            prefs.remove(Keys.TOKEN)
            prefs.remove(Keys.DESKTOP_NAME)
            prefs.remove(Keys.DESKTOP_ID)
            prefs.remove(Keys.BT_ADDRESS)
            prefs.remove(Keys.BT_NAME)
            prefs[Keys.USER_DISCONNECTED] = true
        }
    }

    companion object {
        private const val BOOT_PREFS = "pulselink_boot"
        private const val BOOT_THEME_KEY = "theme_mode"
        private const val BOOT_LANGUAGE_KEY = "language"

        fun readBootThemeMode(context: Context): AppThemeMode {
            val raw = context.getSharedPreferences(BOOT_PREFS, Context.MODE_PRIVATE)
                .getString(BOOT_THEME_KEY, null)
            return AppThemeMode.fromWire(raw)
        }

        fun readBootLanguage(context: Context): AppLanguage {
            val raw = context.getSharedPreferences(BOOT_PREFS, Context.MODE_PRIVATE)
                .getString(BOOT_LANGUAGE_KEY, null)
            return AppLanguage.fromWire(raw)
        }
    }
}
