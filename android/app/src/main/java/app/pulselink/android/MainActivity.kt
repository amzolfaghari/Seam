package app.pulselink.android

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import app.pulselink.android.data.AppPreferences
import app.pulselink.android.data.AppThemeMode
import app.pulselink.android.service.PulseLinkService
import app.pulselink.android.ui.PulseLinkRoot
import app.pulselink.android.ui.theme.PulseLinkTheme
import app.pulselink.android.ui.theme.isPulseDarkTheme
import app.pulselink.android.util.withAppLocale
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(newBase.withAppLocale())
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val bootTheme = AppPreferences.readBootThemeMode(this)
        val systemNight = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        val initialDark = when (bootTheme) {
            AppThemeMode.DARK -> true
            AppThemeMode.LIGHT -> false
            AppThemeMode.SYSTEM -> systemNight
        }
        applyEdgeToEdge(initialDark)
        super.onCreate(savedInstanceState)

        val app = application as PulseLinkApp

        // Auto-start persistent companion link if a paired PC is saved and user didn't manually disconnect
        lifecycleScope.launch {
            val settings = app.preferences.currentSettings()
            if (settings.pairedDesktop?.isConfigured == true &&
                settings.autoReconnect &&
                !settings.userManuallyDisconnected &&
                !app.engine.isConnected()
            ) {
                PulseLinkService.startAndConnect(this@MainActivity)
            }
        }

        setContent {
            val bootLang = remember { AppPreferences.readBootLanguage(this@MainActivity) }
            val settings by app.engine.settingsSnapshot.collectAsStateWithLifecycle()
            val themeMode = settings?.themeMode ?: bootTheme
            val language = settings?.language ?: bootLang
            val isDark = isPulseDarkTheme(themeMode)

            LaunchedEffect(isDark) {
                applyEdgeToEdge(isDark)
            }

            PulseLinkTheme(
                themeMode = themeMode,
                language = language,
            ) {
                PulseLinkRoot(app = app)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        (application as PulseLinkApp).engine.refreshLocalBatteryAndWifi()
    }

    private fun applyEdgeToEdge(isDark: Boolean) {
        val style = if (isDark) {
            SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        enableEdgeToEdge(
            statusBarStyle = style,
            navigationBarStyle = style,
        )
    }
}
