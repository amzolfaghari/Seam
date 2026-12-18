package app.pulselink.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.InsertDriveFile
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.FileUpload
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.pulselink.android.R
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.network.ConnectionState
import app.pulselink.android.service.MobileTransferDirection
import app.pulselink.android.service.MobileTransferItem
import app.pulselink.android.service.MobileTransferStatus
import app.pulselink.android.service.formatBytes
import app.pulselink.android.ui.components.ObsidianButton
import app.pulselink.android.ui.components.ObsidianButtonTone
import app.pulselink.android.ui.components.ObsidianCard
import app.pulselink.android.ui.components.SectionLabel
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.theme.monoTextStyle
import app.pulselink.android.ui.theme.pulseColors
import app.pulselink.android.util.FileOpener

@Composable
fun FilesScreen(
    connectionState: ConnectionState,
    transfers: List<MobileTransferItem>,
    onPickFilesClick: () -> Unit,
    onCancelTransfer: (String) -> Unit,
    onClearCompleted: () -> Unit,
    onGoToPairClick: () -> Unit,
    onShowMessage: (String) -> Unit,
) {
    val colors = pulseColors()
    val context = LocalContext.current
    val isBluetooth = connectionState is ConnectionState.Connected &&
        connectionState.transport == ActiveTransport.BLUETOOTH

    val activeTransfers = transfers.filter {
        it.status == MobileTransferStatus.QUEUED || it.status == MobileTransferStatus.TRANSFERRING
    }
    val historyTransfers = transfers.filter {
        it.status != MobileTransferStatus.QUEUED && it.status != MobileTransferStatus.TRANSFERRING
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (isBluetooth) {
            item {
                ObsidianCard(
                    containerColor = colors.bluetoothBlueSoft,
                    borderColor = colors.bluetoothBlue.copy(alpha = 0.35f),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.surface)
                                .border(1.dp, colors.bluetoothBlue.copy(alpha = 0.35f), RoundedCornerShape(10.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Bluetooth,
                                contentDescription = null,
                                tint = colors.bluetoothBlue,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.files_bt_banner_title),
                                style = MaterialTheme.typography.titleMedium.copy(
                                    color = colors.textPrimary,
                                ),
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = stringResource(R.string.files_bt_banner_desc),
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    color = colors.textSecondary,
                                ),
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                    ObsidianButton(
                        text = stringResource(R.string.files_bt_switch_mode),
                        tone = ObsidianButtonTone.Secondary,
                        height = 36.dp,
                        onClick = onGoToPairClick,
                    )
                }
            }
        }

        // Prominent Send Files Picker Card
        item {
            ObsidianCard {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.indigoSoft)
                            .border(1.dp, colors.indigo.copy(alpha = 0.32f), RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.FileUpload,
                            contentDescription = null,
                            tint = colors.indigo,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.files_send_card_title),
                            style = MaterialTheme.typography.titleLarge,
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = stringResource(R.string.files_send_card_desc),
                            style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                        )
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
                ObsidianButton(
                    text = stringResource(R.string.files_pick_button),
                    tone = ObsidianButtonTone.Primary,
                    enabled = !isBluetooth,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.FileUpload,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                    },
                    onClick = onPickFilesClick,
                )
            }
        }

        // Active Transfers
        if (activeTransfers.isNotEmpty()) {
            item {
                SectionLabel(stringResource(R.string.files_active_transfers))
            }
            items(activeTransfers, key = { it.transferId }) { item ->
                TransferRowCard(
                    item = item,
                    onCancel = { onCancelTransfer(item.transferId) },
                    onOpen = null,
                )
            }
        }

        // History
        if (historyTransfers.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SectionLabel(stringResource(R.string.files_history))
                    Text(
                        text = stringResource(R.string.files_clear_history),
                        style = MaterialTheme.typography.labelMedium.copy(
                            color = colors.indigo,
                            fontWeight = FontWeight.SemiBold,
                        ),
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable(onClick = onClearCompleted)
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }
            items(historyTransfers, key = { it.transferId }) { item ->
                val canOpen = item.status == MobileTransferStatus.COMPLETED &&
                    (item.localUri != null || !item.savedLocation.isNullOrBlank())
                TransferRowCard(
                    item = item,
                    onCancel = null,
                    onOpen = if (canOpen) {
                        {
                            val opened = FileOpener.openTransferredFile(
                                context = context,
                                uri = item.localUri,
                                fileName = item.fileName,
                                hintedMime = item.mimeType,
                                savedLocation = item.savedLocation,
                            )
                            if (!opened) {
                                onShowMessage(context.getString(R.string.files_cannot_open))
                            }
                        }
                    } else {
                        null
                    },
                )
            }
        }

        // Empty State
        if (transfers.isEmpty()) {
            item {
                ObsidianCard(
                    containerColor = colors.surface,
                    borderColor = colors.border,
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 18.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.elevated)
                                .border(1.dp, colors.border, RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.InsertDriveFile,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                        Text(
                            text = stringResource(R.string.files_empty_title),
                            style = MaterialTheme.typography.titleMedium,
                        )
                        Text(
                            text = stringResource(R.string.files_empty_desc),
                            style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TransferRowCard(
    item: MobileTransferItem,
    onCancel: (() -> Unit)?,
    onOpen: (() -> Unit)?,
) {
    val colors = pulseColors()
    val mono = monoTextStyle()
    val isUpload = item.direction == MobileTransferDirection.PHONE_TO_PC
    val isActive = item.status == MobileTransferStatus.QUEUED || item.status == MobileTransferStatus.TRANSFERRING

    val statusColor = when (item.status) {
        MobileTransferStatus.COMPLETED -> colors.emerald
        MobileTransferStatus.FAILED, MobileTransferStatus.CANCELLED -> colors.rose
        MobileTransferStatus.TRANSFERRING -> colors.indigo
        MobileTransferStatus.QUEUED -> colors.amber
    }

    val statusLabel = when (item.status) {
        MobileTransferStatus.QUEUED -> stringResource(R.string.files_status_queued)
        MobileTransferStatus.TRANSFERRING -> stringResource(R.string.files_status_transferring)
        MobileTransferStatus.COMPLETED -> stringResource(R.string.files_status_completed)
        MobileTransferStatus.FAILED -> stringResource(R.string.files_status_failed)
        MobileTransferStatus.CANCELLED -> stringResource(R.string.files_status_cancelled)
    }

    ObsidianCard(
        containerColor = colors.surface,
        borderColor = if (isActive) colors.indigo.copy(alpha = 0.28f) else colors.border,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(colors.elevated)
                    .border(1.dp, colors.border, RoundedCornerShape(9.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = if (isUpload) Icons.Rounded.FileUpload else Icons.Rounded.Download,
                    contentDescription = null,
                    tint = if (isUpload) colors.indigo else colors.emerald,
                    modifier = Modifier.size(18.dp),
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = item.fileName,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.titleMedium.copy(
                        color = colors.textPrimary,
                        textDirection = TextDirection.Content,
                    ),
                )
                Spacer(modifier = Modifier.height(2.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (isUpload) {
                            stringResource(R.string.files_dir_upload)
                        } else {
                            stringResource(R.string.files_dir_download)
                        },
                        style = MaterialTheme.typography.labelMedium.copy(color = colors.textMuted),
                    )
                    Text(
                        text = if (item.totalBytes > 0) {
                            "${formatBytes(item.bytesTransferred)} / ${formatBytes(item.totalBytes)}"
                        } else {
                            formatBytes(item.bytesTransferred)
                        },
                        style = mono.copy(fontSize = 11.sp, color = colors.textSecondary),
                    )
                    if (isActive && item.bytesPerSec > 0L) {
                        Text(
                            text = "${formatBytes(item.bytesPerSec)}/s",
                            style = mono.copy(fontSize = 11.sp, color = colors.indigo),
                        )
                    }
                }
            }

            if (isActive && onCancel != null) {
                IconButton(
                    onClick = onCancel,
                    modifier = Modifier.size(32.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = stringResource(R.string.files_action_cancel),
                        tint = colors.textSecondary,
                        modifier = Modifier.size(17.dp),
                    )
                }
            } else if (onOpen != null) {
                ObsidianButton(
                    text = stringResource(R.string.files_action_open),
                    tone = ObsidianButtonTone.Accent,
                    height = 32.dp,
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.FolderOpen,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp),
                        )
                    },
                    onClick = onOpen,
                )
            } else {
                StatusPill(
                    label = statusLabel,
                    dotColor = statusColor,
                    textColor = statusColor,
                )
            }
        }

        if (isActive) {
            Spacer(modifier = Modifier.height(10.dp))
            if (item.totalBytes > 0L) {
                val progress = (item.bytesTransferred.toFloat() / item.totalBytes.toFloat()).coerceIn(0f, 1f)
                LinearProgressIndicator(
                    progress = { progress },
                    color = colors.indigo,
                    trackColor = colors.elevated,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(5.dp)
                        .clip(RoundedCornerShape(999.dp)),
                )
            } else {
                LinearProgressIndicator(
                    color = colors.indigo,
                    trackColor = colors.elevated,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(5.dp)
                        .clip(RoundedCornerShape(999.dp)),
                )
            }
        } else if (!item.error.isNullOrBlank() && item.status == MobileTransferStatus.FAILED) {
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = item.error,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium.copy(
                    color = colors.rose,
                    textDirection = TextDirection.Content,
                ),
            )
        }
    }
}
