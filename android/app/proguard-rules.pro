# --- Kotlin & Annotations ---
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class kotlin.Metadata { *; }
-keepclassmembers class * {
    @androidx.annotation.Keep *;
}

# --- Kotlinx Serialization (Protocol Models, QR Payloads, Enums) ---
-keepattributes *Annotation*
-keepclassmembers class * {
    @kotlinx.serialization.SerialName <fields>;
}
-keep,includedescriptorclasses class app.pulselink.android.data.**$$serializer { *; }
-keepclassmembers class app.pulselink.android.data.** {
    *** Companion;
}
-keep class app.pulselink.android.data.** { *; }
-keepclassmembers enum app.pulselink.android.data.** {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    static final <1>$Companion Companion;
    kotlinx.serialization.KSerializer serializer(...);
}

# --- OkHttp & Okio (WebSocket + HTTP Binary File Streaming) ---
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-keepnames class okhttp3.internal.publicsuffix.PublicSuffixDatabase

# --- CameraX & ML Kit Barcode Scanning (QR Pairing) ---
-keep class androidx.camera.core.** { *; }
-keep class androidx.camera.camera2.** { *; }
-keep class androidx.camera.lifecycle.** { *; }
-keep class androidx.camera.view.** { *; }
-keepclassmembers class * implements androidx.camera.core.impl.Config$Option { *; }
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**

# --- AndroidX DataStore & Coroutines ---
-keep class androidx.datastore.** { *; }
-keepclassmembers class * extends androidx.datastore.preferences.protobuf.GeneratedMessageLite {
    <fields>;
}
-dontwarn kotlinx.coroutines.**
