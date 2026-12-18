package app.pulselink.android.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import app.pulselink.android.data.ProtocolConstants
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address
import kotlin.coroutines.resume

data class DiscoveredDesktop(
    val serviceName: String,
    val host: String,
    val port: Int,
    val desktopId: String,
    val desktopName: String,
    val os: String,
    val protocolVersion: Int,
)

/**
 * Discovers `_seam._tcp.` desktop instances on the local Wi-Fi network
 * via Android's [NsdManager], serializing `resolveService` calls so API < 34
 * never hits `FAILURE_ALREADY_ACTIVE`.
 */
class MdnsDiscoveryManager(private val context: Context) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val nsdManager: NsdManager? by lazy {
        context.getSystemService(Context.NSD_SERVICE) as? NsdManager
    }
    private val wifiManager: WifiManager? by lazy {
        context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
    }

    private val _discovered = MutableStateFlow<List<DiscoveredDesktop>>(emptyList())
    val discovered: StateFlow<List<DiscoveredDesktop>> = _discovered.asStateFlow()

    private val _isScanning = MutableStateFlow(false)
    val isScanning: StateFlow<Boolean> = _isScanning.asStateFlow()

    private val resolveQueue = Channel<NsdServiceInfo>(Channel.UNLIMITED)
    private var resolveWorkerJob: Job? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null
    private var multicastLock: WifiManager.MulticastLock? = null

    fun startDiscovery() {
        val nsd = nsdManager ?: return
        if (discoveryListener != null) return

        acquireMulticastLock()
        _discovered.value = emptyList()
        ensureResolveWorker()

        val listener = object : NsdManager.DiscoveryListener {
            override fun onStartDiscoveryFailed(serviceType: String?, errorCode: Int) {
                _isScanning.value = false
                stopDiscovery()
            }

            override fun onStopDiscoveryFailed(serviceType: String?, errorCode: Int) {
                _isScanning.value = false
            }

            override fun onDiscoveryStarted(serviceType: String?) {
                _isScanning.value = true
            }

            override fun onDiscoveryStopped(serviceType: String?) {
                _isScanning.value = false
            }

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                if (serviceInfo.serviceType?.contains("_seam") == true) {
                    resolveQueue.trySend(serviceInfo)
                }
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                val lostName = serviceInfo.serviceName
                _discovered.value = _discovered.value.filterNot { it.serviceName == lostName }
            }
        }

        discoveryListener = listener
        try {
            nsd.discoverServices(
                ProtocolConstants.MDNS_SERVICE_TYPE,
                NsdManager.PROTOCOL_DNS_SD,
                listener,
            )
        } catch (_: Throwable) {
            discoveryListener = null
            _isScanning.value = false
            releaseMulticastLock()
        }
    }

    fun stopDiscovery() {
        val nsd = nsdManager
        val listener = discoveryListener
        discoveryListener = null
        _isScanning.value = false
        if (nsd != null && listener != null) {
            try {
                nsd.stopServiceDiscovery(listener)
            } catch (_: Throwable) {
            }
        }
        resolveWorkerJob?.cancel()
        resolveWorkerJob = null
        releaseMulticastLock()
    }

    private fun ensureResolveWorker() {
        if (resolveWorkerJob?.isActive == true) return
        resolveWorkerJob = scope.launch {
            for (info in resolveQueue) {
                val resolved = withTimeoutOrNull(4_000L) {
                    resolveSingle(info)
                } ?: continue
                upsertDiscovered(resolved)
            }
        }
    }

    private fun upsertDiscovered(item: DiscoveredDesktop) {
        val current = _discovered.value.toMutableList()
        val existingIdx = current.indexOfFirst {
            (item.desktopId.isNotBlank() && it.desktopId == item.desktopId) ||
                (it.host == item.host && it.port == item.port)
        }
        if (existingIdx >= 0) {
            current[existingIdx] = item
        } else {
            current.add(item)
        }
        _discovered.value = current
    }

    @Suppress("DEPRECATION")
    private suspend fun resolveSingle(serviceInfo: NsdServiceInfo): DiscoveredDesktop? {
        val nsd = nsdManager ?: return null
        return suspendCancellableCoroutine { cont ->
            val listener = object : NsdManager.ResolveListener {
                override fun onResolveFailed(info: NsdServiceInfo?, errorCode: Int) {
                    if (cont.isActive) cont.resume(null)
                }

                override fun onServiceResolved(resolved: NsdServiceInfo) {
                    val hostAddr = selectBestIpv4(resolved)
                    if (hostAddr == null || resolved.port <= 0) {
                        if (cont.isActive) cont.resume(null)
                        return
                    }
                    val attrs = resolved.attributes
                    fun txt(key: String): String? =
                        attrs[key]?.let { String(it, Charsets.UTF_8).trim() }?.takeIf { it.isNotEmpty() }

                    val item = DiscoveredDesktop(
                        serviceName = resolved.serviceName,
                        host = hostAddr,
                        port = resolved.port,
                        desktopId = txt("id").orEmpty(),
                        desktopName = txt("name") ?: resolved.serviceName,
                        os = txt("os") ?: "desktop",
                        protocolVersion = txt("v")?.toIntOrNull() ?: 1,
                    )
                    if (cont.isActive) cont.resume(item)
                }
            }
            try {
                nsd.resolveService(serviceInfo, listener)
            } catch (_: Throwable) {
                if (cont.isActive) cont.resume(null)
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun selectBestIpv4(resolved: NsdServiceInfo): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val v4 = resolved.hostAddresses.firstOrNull { addr ->
                addr is Inet4Address && !addr.isLoopbackAddress && !addr.isLinkLocalAddress
            } ?: resolved.hostAddresses.firstOrNull { it is Inet4Address }
            if (v4?.hostAddress != null) return v4.hostAddress
        }
        val legacyHost = resolved.host
        if (legacyHost is Inet4Address && !legacyHost.isLoopbackAddress) {
            return legacyHost.hostAddress
        }
        return legacyHost?.hostAddress?.takeIf { !it.contains(':') }
    }

    private fun acquireMulticastLock() {
        try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val caps = cm?.getNetworkCapabilities(cm.activeNetwork)
            if (caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) != true) return
            val lock = multicastLock ?: wifiManager?.createMulticastLock("SeamMdns")?.apply {
                setReferenceCounted(false)
            }
            multicastLock = lock
            if (lock != null && !lock.isHeld) {
                lock.acquire()
            }
        } catch (_: Throwable) {
        }
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) {
                multicastLock?.release()
            }
        } catch (_: Throwable) {
        }
    }
}
