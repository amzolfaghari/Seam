package app.pulselink.android.ui.components

import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.pulselink.android.R
import app.pulselink.android.ui.theme.QrVignetteColors
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Embedded CameraX + ML Kit QR Scanner with dark obsidian viewfinder overlay
 * and indigo corner brackets.
 */
@Composable
fun QrScannerCard(
    onQrScanned: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraExecutor = remember { Executors.newSingleThreadExecutor() }
    val scannedOnce = remember { AtomicBoolean(false) }

    val scanner = remember {
        val opts = BarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build()
        BarcodeScanning.getClient(opts)
    }

    val previewView = remember {
        PreviewView(context).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
        }
    }

    DisposableEffect(lifecycleOwner) {
        val providerFuture = ProcessCameraProvider.getInstance(context)
        val executor = ContextCompat.getMainExecutor(context)

        providerFuture.addListener(
            {
                try {
                    val provider = providerFuture.get()
                    val preview = Preview.Builder().build().apply {
                        surfaceProvider = previewView.surfaceProvider
                    }

                    @Suppress("DEPRECATION")
                    val analysis = ImageAnalysis.Builder()
                        .setTargetResolution(Size(1280, 720))
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()

                    analysis.setAnalyzer(cameraExecutor) { imageProxy ->
                        analyzeImageProxy(imageProxy, scanner) { rawValue ->
                            if (scannedOnce.compareAndSet(false, true)) {
                                ContextCompat.getMainExecutor(context).execute {
                                    onQrScanned(rawValue)
                                }
                            }
                        }
                    }

                    provider.unbindAll()
                    provider.bindToLifecycle(
                        lifecycleOwner,
                        CameraSelector.DEFAULT_BACK_CAMERA,
                        preview,
                        analysis,
                    )
                } catch (_: Throwable) {
                }
            },
            executor,
        )

        onDispose {
            try {
                providerFuture.get().unbindAll()
            } catch (_: Throwable) {
            }
            scanner.close()
            cameraExecutor.shutdown()
        }
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(276.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(QrVignetteColors.Canvas)
            .border(1.dp, QrVignetteColors.BorderStrong, RoundedCornerShape(14.dp)),
    ) {
        AndroidView(
            factory = { previewView },
            modifier = Modifier.fillMaxSize(),
        )

        // Dark obsidian vignette with clear square cutout + indigo corner brackets
        Canvas(modifier = Modifier.fillMaxSize()) {
            val boxSize = minOf(size.width, size.height) * 0.64f
            val left = (size.width - boxSize) / 2f
            val top = (size.height - boxSize) / 2f
            val right = left + boxSize
            val bottom = top + boxSize
            val corner = 18.dp.toPx()
            val bracket = 24.dp.toPx()

            val cutout = Path().apply {
                addRoundRect(
                    RoundRect(
                        rect = Rect(left, top, right, bottom),
                        cornerRadius = CornerRadius(corner, corner),
                    ),
                )
            }

            clipPath(cutout, clipOp = ClipOp.Difference) {
                drawRect(Color(0xFF09090B).copy(alpha = 0.72f))
            }

            val strokeWidth = 3.2.dp.toPx()
            val c = QrVignetteColors.Indigo

            // Top-Left
            drawLine(c, Offset(left, top + bracket), Offset(left, top), strokeWidth, StrokeCap.Round)
            drawLine(c, Offset(left, top), Offset(left + bracket, top), strokeWidth, StrokeCap.Round)
            // Top-Right
            drawLine(c, Offset(right - bracket, top), Offset(right, top), strokeWidth, StrokeCap.Round)
            drawLine(c, Offset(right, top), Offset(right, top + bracket), strokeWidth, StrokeCap.Round)
            // Bottom-Left
            drawLine(c, Offset(left, bottom - bracket), Offset(left, bottom), strokeWidth, StrokeCap.Round)
            drawLine(c, Offset(left, bottom), Offset(left + bracket, bottom), strokeWidth, StrokeCap.Round)
            // Bottom-Right
            drawLine(c, Offset(right - bracket, bottom), Offset(right, bottom), strokeWidth, StrokeCap.Round)
            drawLine(c, Offset(right, bottom), Offset(right, bottom - bracket), strokeWidth, StrokeCap.Round)
        }

        Text(
            text = stringResource(R.string.pair_qr_hint),
            fontSize = 12.sp,
            color = QrVignetteColors.TextPrimary.copy(alpha = 0.88f),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 12.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(QrVignetteColors.Canvas.copy(alpha = 0.80f))
                .padding(horizontal = 12.dp, vertical = 4.dp),
        )
    }
}

@androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
private fun analyzeImageProxy(
    imageProxy: ImageProxy,
    scanner: com.google.mlkit.vision.barcode.BarcodeScanner,
    onFound: (String) -> Unit,
) {
    val mediaImage = imageProxy.image
    if (mediaImage == null) {
        imageProxy.close()
        return
    }
    val input = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
    scanner.process(input)
        .addOnSuccessListener { barcodes ->
            val qr = barcodes.firstOrNull { !it.rawValue.isNullOrBlank() }?.rawValue
            if (qr != null) {
                onFound(qr)
            }
        }
        .addOnCompleteListener {
            imageProxy.close()
        }
}
