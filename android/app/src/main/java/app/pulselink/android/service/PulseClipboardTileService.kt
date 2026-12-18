package app.pulselink.android.service

import android.app.PendingIntent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import app.pulselink.android.ClipboardSendActivity
import app.pulselink.android.PulseLinkApp
import app.pulselink.android.R
import app.pulselink.android.network.ConnectionState
import app.pulselink.android.util.withAppLocale

/**
 * Quick Settings Tile that lets the user push the phone clipboard to their PC
 * from anywhere in Android (bypassing Android 10+ background clipboard limits
 * via [ClipboardSendActivity]).
 */
class PulseClipboardTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        val tile = qsTile ?: return
        val app = application as? PulseLinkApp
        val state = app?.engine?.connectionState?.value
        val lCtx = withAppLocale()

        when (state) {
            is ConnectionState.Connected -> {
                tile.state = Tile.STATE_ACTIVE
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.subtitle = state.desktopName
                }
            }
            is ConnectionState.Connecting -> {
                tile.state = Tile.STATE_INACTIVE
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.subtitle = lCtx.getString(R.string.status_connecting)
                }
            }
            else -> {
                tile.state = Tile.STATE_INACTIVE
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.subtitle = lCtx.getString(R.string.status_disconnected)
                }
            }
        }
        tile.updateTile()
    }

    override fun onClick() {
        super.onClick()
        val intent = ClipboardSendActivity.createIntent(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pi = PendingIntent.getActivity(
                this,
                42,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            startActivityAndCollapse(pi)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }
}
