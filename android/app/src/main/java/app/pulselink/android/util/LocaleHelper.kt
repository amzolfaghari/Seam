package app.pulselink.android.util

import android.content.Context
import android.content.res.Configuration
import android.os.LocaleList
import app.pulselink.android.data.AppLanguage
import app.pulselink.android.data.AppPreferences
import java.util.Locale

fun Context.withAppLocale(language: AppLanguage = AppPreferences.readBootLanguage(this)): Context {
    val locale = Locale(language.wire)
    Locale.setDefault(locale)
    val config = Configuration(resources.configuration)
    config.setLocales(LocaleList(locale))
    config.setLayoutDirection(locale)
    return createConfigurationContext(config)
}
