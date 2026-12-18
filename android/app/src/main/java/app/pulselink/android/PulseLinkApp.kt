package app.pulselink.android

import android.app.Application
import app.pulselink.android.data.AppPreferences
import app.pulselink.android.network.MdnsDiscoveryManager
import app.pulselink.android.network.PulseLinkEngine
import app.pulselink.android.service.CallSyncManager
import app.pulselink.android.service.ClipboardSyncManager
import app.pulselink.android.service.ContactsAndCallsRepository
import app.pulselink.android.service.FileTransferManager
import app.pulselink.android.service.SmsSyncManager

class PulseLinkApp : Application() {

    lateinit var preferences: AppPreferences
        private set

    lateinit var clipboardManager: ClipboardSyncManager
        private set

    lateinit var contactsAndCallsRepository: ContactsAndCallsRepository
        private set

    lateinit var callSyncManager: CallSyncManager
        private set

    lateinit var smsSyncManager: SmsSyncManager
        private set

    lateinit var fileTransferManager: FileTransferManager
        private set

    lateinit var engine: PulseLinkEngine
        private set

    lateinit var mdnsDiscovery: MdnsDiscoveryManager
        private set

    override fun onCreate() {
        super.onCreate()
        preferences = AppPreferences(this)
        clipboardManager = ClipboardSyncManager(this) { engine }
        contactsAndCallsRepository = ContactsAndCallsRepository(this)
        callSyncManager = CallSyncManager(this, contactsAndCallsRepository) { engine }
        smsSyncManager = SmsSyncManager(this, contactsAndCallsRepository) { engine }
        fileTransferManager = FileTransferManager(this) { engine }
        engine = PulseLinkEngine(
            context = this,
            preferences = preferences,
            clipboardManager = clipboardManager,
            contactsAndCallsRepository = contactsAndCallsRepository,
            callSyncManager = callSyncManager,
            smsSyncManager = smsSyncManager,
            fileTransferManager = fileTransferManager,
        )
        mdnsDiscovery = MdnsDiscoveryManager(this)
    }
}
