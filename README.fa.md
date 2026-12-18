<div align="center">

<p>
  <a href="./README.md">English</a> | <strong>فارسی</strong>
</p>

<p align="center">
  <img src="./docs/screenshots/hero-banner.jpg" alt="Seam — همراه محلی دسکتاپ برای اندروید" width="100%" />
</p>

<p dir="rtl">
  <strong>همراه سریع، سبک و کاملاً محلی برای اتصال گوشی اندروید به دسکتاپ لینوکس — بدون سرور ابری، حساب کاربری یا ردیابی.</strong>
</p>

<p>
  <a href="https://github.com/amzolfaghari/Seam/releases/latest"><img src="https://img.shields.io/github/v/release/amzolfaghari/Seam?style=flat-square&color=6366F1&label=Release" alt="آخرین نسخه" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/amzolfaghari/Seam?style=flat-square&color=10B981&label=License" alt="مجوز MIT" /></a>
  <a href="https://github.com/amzolfaghari/Seam/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/amzolfaghari/Seam/release.yml?style=flat-square&label=Release%20CI" alt="وضعیت ساخت" /></a>
  <img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Android-09090B?style=flat-square" alt="پلتفرم‌ها: لینوکس و اندروید" />
  <img src="https://img.shields.io/badge/Stack-Rust%20%C2%B7%20Tauri%20v2%20%C2%B7%20Kotlin%20Compose-4F46E5?style=flat-square" alt="فناوری‌ها" />
</p>

<p dir="rtl">
  <a href="https://github.com/amzolfaghari/Seam/releases/latest">دانلود آخرین نسخه</a> ·
  <a href="#permissions">دسترسی‌ها و حریم خصوصی</a> ·
  <a href="#quick-start">شروع سریع</a> ·
  <a href="#faq">رفع اشکال</a>
</p>

</div>

---

<div dir="rtl">

## فهرست مطالب

- [Seam چیست؟](#what-is-seam)
- [تصاویر محیط برنامه](#screenshots)
- [امکانات کلیدی](#features)
- [حریم خصوصی، امنیت و معماری](#security)
- [راهنمای دسترسی‌های اندروید و اعتمادسازی](#permissions)
- [نصب و راه‌اندازی سریع](#install)
- [رفع اشکال و پرسش‌های متداول](#faq)
- [ساخت از سورس‌کد](#build)
- [نقشه راه](#roadmap)
- [مشارکت در پروژه](#contributing)
- [مجوز انتشار](#license)

---

<a id="what-is-seam"></a>

## Seam چیست؟

**Seam** یک ابزار متن‌باز برای اتصال مستقیم گوشی اندروید به دسکتاپ لینوکس است که تمامی ارتباطات را روی شبکه وای‌فای محلی، کابل USB یا بلوتوث انجام می‌دهد؛ بدون هیچ سرور ابری، حساب کاربری یا جمع‌آوری داده.

این پروژه در دسکتاپ با **Rust + Tauri v2 + React/TypeScript** و در اندروید به صورت بومی با **Kotlin + Jetpack Compose** ساخته شده تا جایگزینی سریع، سبک و مدرن برای ابزارهای انحصاری اتصال گوشی به رایانه باشد.

---

<a id="screenshots"></a>

## تصاویر محیط برنامه

</div>

<table>
  <thead>
    <tr>
      <th align="center">دسکتاپ (حالت تیره)</th>
      <th align="center">دسکتاپ (حالت روشن)</th>
      <th align="center">نسخه اندروید</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./docs/screenshots/desktop-dark.png" alt="نمای تیره دسکتاپ Seam" width="320" />
      </td>
      <td align="center">
        <img src="./docs/screenshots/desktop-light.png" alt="نمای روشن دسکتاپ Seam" width="320" />
      </td>
      <td align="center">
        <img src="./docs/screenshots/android.png" alt="نمای برنامه اندروید Seam" width="180" />
      </td>
    </tr>
  </tbody>
</table>

<div dir="rtl">

---

<a id="features"></a>

## امکانات کلیدی

| بخش | قابلیت‌ها |
| :--- | :--- |
| **اعلان‌های زنده و تشخیص کد تایید (OTP)** | نمایش پنجره شناور اختصاصی در دسکتاپ (پشتیبانی از Wayland Layer Shell در KDE/Hyprland/Sway و جایگزین خودکار در GNOME/X11) همراه با **پاسخ مستقیم**، **حذف همگام اعلان**، **استخراج خودکار کدهای یک‌بارمصرف** (ارقام انگلیسی و فارسی `۰-۹`) با کپی یک‌کلیکی و پخش صدای بومی لینوکس (`pw-play` / `paplay` / `canberra-gtk-play`). |
| **همگام‌سازی دوطرفه کلیپ‌بورد** | ارسال متن کپی‌شده بین گوشی و رایانه با جلوگیری از حلقه تکرار، اعلان تایید کپی در دسکتاپ، کاشی تنظیمات سریع اندروید و گزینه **«کپی در رایانه»** در منوی اشتراک‌گذاری و انتخاب متن اندروید. |
| **انتقال پرسرعت فایل** | انتقال مستقیم فایل‌ها از طریق جریان HTTP/1.1 روی پورت `51820` با کشیدن و رها کردن (Drag & Drop) در دسکتاپ، گزینه **«ارسال به رایانه»** در منوی Share اندروید، تاریخچه انتقال‌ها و دکمه‌های **باز کردن فایل** و **نمایش در پوشه**. |
| **مدیریت تماس و پیامک (دوسیم‌کارته)** | پنجره زنده تماس ورودی و فعال (**پاسخ**، **رد تماس**، **پایان** و **بی‌صدا کردن زنگ**)، تاریخچه تماس‌ها، شماره‌گیری از رایانه، مرور مخاطبین، همگام‌سازی پیامک‌ها و ارسال پیامک‌های طولانی و فارسی با انتخاب سیم‌کارت. |
| **نمایش و کنترل صفحه گوشی** | مبتنی بر `adb` و `scrcpy` با پروفیل‌های کیفیت تصویر، اتصال بی‌سیم یک‌کلیکی (Wireless ADB)، اجرای تک‌برنامه در نمایشگر مجازی و کلیدهای کنترل سخت‌افزاری. |
| **اتصال چندمسیره هوشمند** | جابه‌جایی خودکار بر اساس اولویت بین **کابل USB** (`adb reverse`)، **وای‌فای محلی** (کشف خودکار `_seam._tcp.local.`) و **بلوتوث کلاسیک (RFCOMM/SPP)** تنها با یک بار اسکن کد QR. |
| **رابط کاربری دوپوسته و دوزبانه** | پوسته‌های هماهنگ **تیره**، **روشن** و **سیستم**، پشتیبانی کامل از **انگلیسی** و **فارسی (راست‌به‌چپ)** با فونت وزیرمتن و چیدمان خودکار `dir="auto"` برای متن‌های ترکیبی فارسی و انگلیسی. |

---

<a id="security"></a>

## حریم خصوصی، امنیت و معماری

- **انتقال ۱۰۰٪ محلی:** تمام اعلان‌ها، پیامک‌ها، مخاطبین، کلیپ‌بورد و فایل‌ها مستقیماً بین گوشی و رایانه شما (از طریق شبکه محلی، کابل USB یا بلوتوث) ردوبدل می‌شوند و هرگز به هیچ سرور خارجی ارسال نمی‌گردند.
- **احراز هویت با توکن اختصاصی:** نسخه دسکتاپ یک توکن امنیتی ماندگار تولید کرده و در کد QR جفت‌سازی (`pl: 1`) قرار می‌دهد. اتصال WebSocket/RFCOMM باید ظرف ۱۰ ثانیه احراز هویت شود و تمام درخواست‌های انتقال فایل HTTP نیازمند هدر `Authorization: Bearer <token>` هستند.
- **استفاده از یک پورت واحد (`51820/tcp`):** سرور Rust دسکتاپ (مبتنی بر Tokio) هم فرمان‌های JSON در WebSocket و هم انتقال باینری فایل‌ها در HTTP/1.1 را روی پورت `51820` مدیریت می‌کند.
- **نکته امنیت انتقال:** ارتباط وای‌فای محلی در حال حاضر از WebSocket (`ws://`) و HTTP (`http://`) احراز هویت‌شده با توکن (بدون TLS) استفاده می‌کند. در شبکه‌های وای‌فای عمومی و ناامن، استفاده از حالت **کابل USB** (تونل روی `127.0.0.1` با `adb reverse`) پیشنهاد می‌شود.
- **ساختار ماژولار:**
  - **دسکتاپ (`/desktop`):** هسته Rust (`src-tauri`) مدیریت شبکه، بلوتوث (`bluer`)، پل USB، کشف mDNS، کلیپ‌بورد (`arboard`) و پخش صدا را بر عهده دارد و رابط کاربری با React + TypeScript + Zustand ساخته شده است.
  - **اندروید (`/android`):** سرویس همگام‌سازی پس‌زمینه Seam همراه با ماژول‌های اعلان، تماس، پیامک و انتقال فایل با رابط کاربری Jetpack Compose هماهنگ است.
  - **مشخصات پروتکل:** مستندات کامل بسته‌های ارتباطی در [`docs/PROTOCOL.md`](./docs/PROTOCOL.md) قابل مشاهده است.

---

<a id="permissions"></a>

## راهنمای دسترسی‌های اندروید و اعتمادسازی

از آنجا که فایل نصبی اندروید مستقیماً از طریق GitHub Releases منتشر می‌شود (خارج از گوگل‌پلی)، تمام دسترسی‌های موجود در [`AndroidManifest.xml`](./android/app/src/main/AndroidManifest.xml) در جدول زیر شفاف‌سازی شده‌اند تا بدانید هر دسترسی دقیقاً چه کاربردی دارد و کدام‌یک اختیاری است:

| دسترسی (Permission) | کاربرد در برنامه | ضروری یا اختیاری؟ | تضمین حریم خصوصی |
| :--- | :--- | :--- | :--- |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` | اتصال محلی وای‌فای، انتقال فایل و کشف خودکار دسکتاپ (`_seam._tcp.`) | **ضروری** (برای وای‌فای) | فقط در شبکه محلی؛ بدون اتصال به اینترنت یا سرور خارجی. |
| `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` (`neverForLocation`) | اتصال بی‌سیم به رایانه جفت‌شده از طریق بلوتوث | **اختیاری** | تنها برای ارتباط مستقیم با رایانه؛ پرچم `neverForLocation` مانع دسترسی به موقعیت مکانی می‌شود. |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS` | پایدار نگه داشتن ارتباط در پس‌زمینه و نمایش پیشرفت انتقال فایل | **پیشنهادی** | فقط برای اعلان بی‌صدای وضعیت اتصال. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | جلوگیری از بسته‌شدن سرویس همگام‌سازی هنگام خاموش بودن صفحه | **اختیاری** | برای پایداری اعلان‌ها و تماس‌ها. |
| `CAMERA` | اسکن کد QR دسکتاپ برای جفت‌سازی سریع | **اختیاری** | دوربین فقط هنگام باز بودن اسکنر فعال می‌شود؛ ورود دستی هم موجود است. |
| `BIND_NOTIFICATION_LISTENER_SERVICE` | ارسال اعلان‌های گوشی به دسکتاپ و پاسخ مستقیم | **اختیاری** | اعلان‌ها فقط در لحظه به رایانه جفت‌شده شما ارسال می‌شوند. |
| `READ_PHONE_STATE`, `ANSWER_PHONE_CALLS`, `CALL_PHONE`, `READ_CALL_LOG`, `READ_CONTACTS` | نمایش تماس‌گیرنده، کنترل تماس، تاریخچه تماس و نام مخاطبین روی رایانه | **اختیاری** | فقط به درخواست دسکتاپ و مستقیماً به رایانه شما ارسال می‌شود. |
| `READ_SMS`, `SEND_SMS`, `RECEIVE_SMS` | همگام‌سازی گفتگوها و ارسال پیامک (از جمله پیامک‌های طولانی فارسی) از دسکتاپ | **اختیاری** | صرفاً بین گوشی و رایانه شما همگام می‌شود. |

> [!IMPORTANT]
> **تنظیمات محدود اندروید ۱۳ و بالاتر (Restricted Settings) برای فایل‌های APK**
>
> هنگام نصب فایل APK خارج از گوگل‌پلی در اندروید ۱۳ به بالا، هنگام فعال‌سازی **دسترسی به اعلان‌ها (Notification Access)** ممکن است پیغام *"For your security, this setting is currently unavailable"* را ببینید. این یک رفتار استاندارد امنیتی اندروید برای تمام برنامه‌های نصب‌شده از گیت‌هاب است.
>
> **روش فعال‌سازی در ۳ مرحله:**
> ۱. وارد **تنظیمات گوشی ← برنامه‌ها ← Seam** شوید (یا در کارت دسترسی اعلان‌ها دکمه **اطلاعات برنامه** را بزنید).
> ۲. از منوی **⋮** در گوشه بالا، گزینه **Allow restricted settings** (اجازه تنظیمات محدود) را انتخاب کنید.
> ۳. به Seam برگردید و از بخش **تنظیمات ← دسترسی‌ها**، گزینه **دسترسی به اعلان‌ها** را فعال کنید.

> [!TIP]
> **ساخت شفاف و قابل بررسی:** تمام فایل‌های `.apk`، `.AppImage`، `.deb` و `.rpm` به صورت خودکار و شفاف از روی همین سورس‌کد توسط [GitHub Actions](./.github/workflows/release.yml) ساخته می‌شوند و می‌توانید کد هش SHA-256 آن‌ها را در صفحه Releases بررسی کنید.

---

<a id="install"></a>

## نصب و راه‌اندازی سریع

آخرین نسخه منتشرشده را از صفحه [**آخرین انتشار در گیت‌هاب**](https://github.com/amzolfaghari/Seam/releases/latest) دریافت کنید:

### دسکتاپ لینوکس

#### فایل همگانی `.AppImage`

</div>

```bash
chmod +x Seam_*.AppImage
./Seam_*.AppImage
```

<div dir="rtl">

> **نکته:** برای افزودن آسان `.AppImage` به منوی برنامه‌ها می‌توانید از ابزار [Gear Lever](https://flathub.org/apps/it.mijorus.gearlever) استفاده کنید.

#### دبیان / اوبونتو (`.deb`)

</div>

```bash
sudo apt install ./Seam_*.deb
```

<div dir="rtl">

#### فدورا / RHEL (`.rpm`)

</div>

```bash
sudo dnf install ./Seam-*.rpm
```

<div dir="rtl">

### برنامه اندروید

۱. فایل `Seam-vX.X.X-android.apk` را از آخرین نسخه دانلود کرده و روی اندروید ۸.۰ یا بالاتر نصب کنید.
۲. در صورت نمایش هشدار Play Protect هنگام نصب مستقیم، گزینه **More details ← Install anyway** را بزنید.
۳. برنامه را باز کرده و دسترسی‌های دلخواه را بدهید (در ابتدای ورود می‌توانید دسترسی‌ها را رد کرده و هر زمان خواستید از بخش **تنظیمات ← دسترسی‌ها** فعال کنید).

### ابزارهای اختیاری میزبان (حالت USB و نمایش صفحه)

برای استفاده از اتصال **کابل USB** (`adb reverse`) و **نمایش صفحه گوشی** (پیشنهاد می‌شود `scrcpy` نسخه ۳.۰ به بالا نصب باشد):

#### آرچ / کچی‌اواس (Arch / CachyOS)

</div>

```bash
sudo pacman -S android-tools scrcpy
```

<div dir="rtl">

#### اوبونتو / دبیان (Ubuntu / Debian)

</div>

```bash
sudo apt install adb scrcpy
```

<div dir="rtl">

#### فدورا (Fedora)

</div>

```bash
sudo dnf install android-tools scrcpy
```

<div dir="rtl">

<a id="quick-start"></a>

### شروع سریع در ۳ مرحله

۱. برنامه **Seam** را در لینوکس اجرا کرده و وارد بخش **جفت‌سازی و اتصال** شوید تا کد QR نمایش داده شود.
۲. برنامه **Seam** را در اندروید باز کنید و در تب **اتصال**، گزینه **باز کردن اسکنر QR** را بزنید (یا نام رایانه را از لیست **رایانه‌های در دسترس** انتخاب کنید).
۳. کد QR را اسکن کنید؛ اطلاعات وای‌فای، USB و بلوتوث هم‌زمان تنظیم شده و اتصال برقرار می‌شود.

---

<a id="faq"></a>

## رفع اشکال و پرسش‌های متداول

<details>
<summary><strong>اتصال وای‌فای یا انتقال فایل برقرار نمی‌شود (فایروال / پورت 51820)</strong></summary>

<div dir="rtl">
Seam برای همگام‌سازی WebSocket و انتقال فایل HTTP از پورت TCP <code>51820</code> و برای کشف خودکار mDNS از UDP <code>5353</code> استفاده می‌کند. در صورت فعال بودن فایروال، پورت <code>51820</code> را باز کنید:
</div>

```bash
# UFW (Ubuntu / Debian)
sudo ufw allow 51820/tcp

# firewalld (Fedora)
sudo firewall-cmd --add-port=51820/tcp --permanent && sudo firewall-cmd --reload
```

</details>

<details>
<summary><strong>اتصال اندروید پس از خاموش شدن صفحه قطع می‌شود</strong></summary>

<div dir="rtl">
در اندروید وارد <strong>تنظیمات ← دسترسی‌ها</strong> شوید و گزینه <strong>مصرف باتری نامحدود</strong> را فعال کنید تا سیستم‌عامل سرویس همگام‌سازی پس‌زمینه Seam را متوقف نکند.
</div>

</details>

<details>
<summary><strong>نمایش صفحه یا حالت USB گوشی را شناسایی نمی‌کند</strong></summary>

<div dir="rtl">
۱. در تنظیمات توسعه‌دهندگان گوشی، گزینه <strong>USB Debugging</strong> را فعال کنید.<br />
۲. کابل را متصل کرده و پیغام تایید <em>Allow USB debugging?</em> را روی صفحه گوشی تایید کنید.<br />
۳. مطمئن شوید بسته‌های <code>adb</code> و <code>scrcpy</code> روی لینوکس نصب هستند (با دستور <code>adb devices</code>).
</div>

</details>

<details>
<summary><strong>خطای "For your security, this setting is currently unavailable" در اندروید ۱۳+</strong></summary>

<div dir="rtl">
مطابق راهنمای بخش <a href="#permissions">دسترسی‌های اندروید</a> عمل کنید: <strong>اطلاعات برنامه ← منوی ⋮ ← Allow restricted settings</strong>.
</div>

</details>

<details>
<summary><strong>صفحه سیاه یا خالی در Wayland + کارت گرافیک NVIDIA</strong></summary>

<div dir="rtl">
Seam هنگام تشخیص Wayland و درایور NVIDIA به صورت خودکار متغیر <code>WEBKIT_DISABLE_DMABUF_RENDERER=1</code> را تنظیم می‌کند. در موارد خاص می‌توانید برنامه را با دستور زیر اجرا کنید:
</div>

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Seam_*.AppImage
# یا در صورت نصب سیستمی:
WEBKIT_DISABLE_DMABUF_RENDERER=1 seam
```

</details>

---

<a id="build"></a>

## ساخت از سورس‌کد

### پیش‌نیازها

- **دسکتاپ:** ابزارهای Rust (`stable`)، نسخه LTS از Node.js و بسته‌های سیستمی Tauri v2 در لینوکس (`libwebkit2gtk-4.1-dev`، `libgtk-3-dev`، `libgtk-layer-shell-dev`، `libdbus-1-dev`، `libasound2-dev`، `libayatana-appindicator3-dev`، `librsvg2-dev`، `libssl-dev`، `libxdo-dev`، `patchelf`، `rpm`).
- **اندروید:** جاوا JDK 17 و Android SDK (API 35).

### دسکتاپ

</div>

```bash
cd desktop
npm install

# اجرا در حالت توسعه
npm run tauri dev

# بررسی ساخت فرانت‌اند و تست‌های Rust
npm run build
cd src-tauri && cargo check && cargo test

# ساخت بسته‌های نصبی لینوکس (.AppImage, .deb, .rpm)
cd ..
npm run tauri build -- --bundles deb,rpm,appimage
```

<div dir="rtl">

### اندروید

</div>

```bash
cd android

# اجرای تست‌های واحد و ساخت نسخه آزمایشی
./gradlew assembleDebug testDebugUnitTest

# ساخت نسخه نهایی APK (در صورت تنظیم متغیرهای محیطی KEYSTORE_PATH از آن‌ها استفاده می‌کند، وگرنه به امضای debug برمی‌گردد)
./gradlew assembleRelease
```

<div dir="rtl">

---

<a id="roadmap"></a>

## نقشه راه

### قابلیت‌های تکمیل‌شده
- [x] همگام‌سازی زنده اعلان‌ها، پاسخ مستقیم و تشخیص خودکار کدهای تایید انگلیسی و فارسی
- [x] پخش صدای بومی لینوکس (`pw-play` / `paplay` / `canberra-gtk-play`) و پنجره شناور Wayland Layer Shell
- [x] همگام‌سازی دوطرفه کلیپ‌بورد، گزینه‌های Share اندروید («کپی در رایانه» و «ارسال به رایانه») و کاشی تنظیمات سریع
- [x] انتقال پرسرعت فایل روی پورت `51820`
- [x] مدیریت تماس‌های دوسیم‌کارته، تاریخچه تماس، مخاطبین و همگام‌سازی زنده پیامک‌ها
- [x] نمایش صفحه و اجرای تک‌برنامه با `adb` و `scrcpy`
- [x] اتصال خودکار از طریق کابل USB، وای‌فای محلی و بلوتوث کلاسیک
- [x] پوسته‌های تیره/روشن/سیستم و بومی‌سازی کامل فارسی (RTL) و انگلیسی

### برنامه‌های آینده
- [ ] رمزنگاری اختیاری ارتباط شبکه محلی با TLS (`wss://` و `https://`)
- [ ] انتشار نسخه ویندوز (`.msi` / `.exe`)
- [ ] ارائه بسته مخزن AUR برای آرچ لینوکس (`seam-bin`)
- [ ] کنترل پخش رسانه (Media Controls) و نمودارهای وضعیت باتری/شبکه

---

<a id="contributing"></a>

## مشارکت در پروژه

از مشارکت شما استقبال می‌کنیم! برای گزارش باگ، پیشنهاد ویژگی جدید، بهبود ترجمه یا ارسال Pull Request:

۱. یک Issue جدید باز کنید یا موارد موجود را بررسی کنید.
۲. مخزن را Fork کرده، تغییرات خود را روی یک شاخه جدید اعمال کنید و پیش از ارسال PR تست‌های دسکتاپ و اندروید را اجرا نمایید.

---

<a id="license"></a>
### قدردانی
توسعه، رفع اشکال و مستندسازی این پروژه با همراهی **Google Gemini** و**Google Antigravity** انجام شده است.
##
---
مجوز انتشار

نرم‌افزار Seam تحت مجوز متن‌باز [MIT License](./LICENSE) منتشر شده است.

ساخته‌شده با [Tauri](https://tauri.app/)، [Rust](https://www.rust-lang.org/)، [Jetpack Compose](https://developer.android.com/compose) و [scrcpy](https://github.com/Genymobile/scrcpy).

</div>
