package app.pulselink.android.network

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.data.ProtocolConstants
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

data class BondedBtDevice(
    val name: String,
    val address: String,
    val isComputer: Boolean,
)

/**
 * Manages Bluetooth Classic RFCOMM / SPP connections to PulseLink Desktop
 * using 4-byte big-endian length-prefixed UTF-8 JSON frames.
 */
object BluetoothTransportManager {

    private val SPP_UUID: UUID = UUID.fromString(ProtocolConstants.PULSELINK_SPP_UUID)

    fun hasConnectPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun isBluetoothEnabled(context: Context): Boolean =
        runCatching { adapter(context)?.isEnabled == true }.getOrDefault(false)

    private fun adapter(context: Context): BluetoothAdapter? {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return bm?.adapter
    }

    @SuppressLint("MissingPermission")
    fun listBondedDevices(context: Context): List<BondedBtDevice> {
        if (!hasConnectPermission(context)) return emptyList()
        val btAdapter = adapter(context) ?: return emptyList()
        val bonded = runCatching { btAdapter.bondedDevices }.getOrNull().orEmpty()
        return bonded.map { dev ->
            val major = runCatching { dev.bluetoothClass?.majorDeviceClass }.getOrNull()
            val isComputer = major == BluetoothClass.Device.Major.COMPUTER
            val name = runCatching { dev.name }.getOrNull()
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
                ?: dev.address
            BondedBtDevice(
                name = name,
                address = dev.address,
                isComputer = isComputer,
            )
        }.sortedWith(
            compareByDescending<BondedBtDevice> { it.isComputer }
                .thenBy { it.name.lowercase() },
        )
    }

    @SuppressLint("MissingPermission")
    suspend fun openRfcommSession(
        context: Context,
        scope: CoroutineScope,
        targetAddress: String,
        onConnected: (ActiveLink) -> Unit,
        onFrame: (String) -> Unit,
        onClosed: (Int, String) -> Unit,
    ) {
        if (!hasConnectPermission(context)) {
            onClosed(0, "Bluetooth permission required")
            return
        }
        val btAdapter = adapter(context)
        if (btAdapter == null || !btAdapter.isEnabled) {
            onClosed(0, "Bluetooth is turned off")
            return
        }

        val device = try {
            btAdapter.getRemoteDevice(targetAddress.trim().uppercase())
        } catch (e: IllegalArgumentException) {
            onClosed(0, "Invalid Bluetooth address: ${e.message}")
            return
        }

        runCatching { btAdapter.cancelDiscovery() }

        var socket: BluetoothSocket? = null
        try {
            socket = try {
                val primary = device.createRfcommSocketToServiceRecord(SPP_UUID)
                primary.connect()
                primary
            } catch (primaryErr: IOException) {
                val insecure = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
                insecure.connect()
                insecure
            }
        } catch (t: Throwable) {
            runCatching { socket?.close() }
            onClosed(0, t.message ?: "Bluetooth RFCOMM connect failed")
            return
        }

        val connectedSocket = socket ?: run {
            onClosed(0, "Bluetooth socket unavailable")
            return
        }

        val outbound = Channel<String>(capacity = 128)
        val closedFlag = AtomicBoolean(false)
        var writerJob: Job? = null

        val link = object : ActiveLink {
            override val transport: ActiveTransport = ActiveTransport.BLUETOOTH

            override fun send(json: String): Boolean {
                if (closedFlag.get()) return false
                val res = outbound.trySend(json)
                return res.isSuccess
            }

            override fun close(code: Int, reason: String) {
                if (closedFlag.compareAndSet(false, true)) {
                    outbound.close()
                    writerJob?.cancel()
                    runCatching { connectedSocket.close() }
                }
            }
        }

        val output = DataOutputStream(connectedSocket.outputStream)
        writerJob = scope.launch(Dispatchers.IO) {
            try {
                for (json in outbound) {
                    val bytes = json.toByteArray(Charsets.UTF_8)
                    if (bytes.isEmpty() || bytes.size > ProtocolConstants.MAX_FRAME_BYTES) continue
                    output.writeInt(bytes.size)
                    output.write(bytes)
                    output.flush()
                }
            } catch (_: Throwable) {
                link.close(0, "write error")
            }
        }

        onConnected(link)

        var endReason = "closed"
        try {
            val input = DataInputStream(connectedSocket.inputStream)
            while (scope.isActive && !closedFlag.get()) {
                val len = input.readInt()
                if (len <= 0 || len > ProtocolConstants.MAX_FRAME_BYTES) {
                    throw IOException("Invalid RFCOMM frame length: $len")
                }
                val buf = ByteArray(len)
                input.readFully(buf)
                onFrame(String(buf, Charsets.UTF_8))
            }
        } catch (t: Throwable) {
            endReason = t.message?.takeIf { it.isNotBlank() } ?: "Bluetooth link closed"
        } finally {
            link.close(0, endReason)
            onClosed(0, endReason)
        }
    }
}
