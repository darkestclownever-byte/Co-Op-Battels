# Co-Op Battels — Android APK

This folder is a ready-to-build Android project (Capacitor). It packages the whole
game hub in `../web/` inside the APK, so the game runs offline on the phone and
needs no server.

- App id: `com.ultrahacker.coop`
- Name: Co-Op Battels
- Min Android: 5.1 (API 22) · Target: Android 14 (API 34)

## Build the APK (on your computer)

The APK is built on your own machine, because it needs the Android SDK and
Gradle, which download from Google. You need:

- **Android Studio** (includes JDK 17 and the Android SDK) — https://developer.android.com/studio
- **Node.js 18+** (for the Capacitor CLI)

### Option A — Android Studio (easiest)

```bash
cd mobile
npm install
npx cap sync android
```

1. Open Android Studio → **Open** → select the `mobile/android` folder.
2. Wait for Gradle sync to finish.
3. **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Click **locate** in the popup. The file is:
   `mobile/android/app/build/outputs/apk/debug/app-debug.apk`

### Option B — command line

```bash
cd mobile
npm install
npx cap sync android
cd android
./gradlew assembleDebug          # Windows: gradlew.bat assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

## Install on the phone

1. Copy `app-debug.apk` to the phone (USB, Google Drive, WhatsApp to yourself…).
2. Open it on the phone and allow **Install unknown apps** for that app when asked.
3. Open **Co-Op Battels** from the app drawer.

Or with USB debugging on: `adb install -r app-debug.apk`

## After you change the games

The APK copies the web files at build time. After editing anything in `../web/`:

```bash
cd mobile
npx cap sync android
```

…then build the APK again.

## Release APK (for Play Store / sharing signed builds)

Debug APKs install fine but are not signed for release. For a signed build:
Android Studio → **Build → Generate Signed Bundle / APK** → create a keystore
(keep the file and passwords safe — you need the same key for every future update).

## Notes

- Touch controls: car racing and the endless runner show on-screen buttons on
  phones. Chess is played by dragging pieces.
- Gameplay Football is a native C++ game and is **not** included in the APK; the
  app shows its source notice only.
- `node_modules/`, `android/app/build/` and the copied `android/app/src/main/assets/public/`
  are generated and not committed. `npx cap sync` recreates them.
