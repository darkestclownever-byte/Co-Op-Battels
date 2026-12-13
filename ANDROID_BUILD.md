# Co-Op Battels — Android APK

The repo root is a complete Android project. Nothing needs to be installed or
run first: the Gradle build copies the game hub (`web/`) into the app and uses
Capacitor's Android runtime, which is vendored in `capacitor-android/`.

- App id: `com.ultrahacker.coop`
- Min Android 5.1 (API 22) · Target Android 14 (API 34)

## Option A — Android Studio (Windows / Mac / Linux)

1. Install **Android Studio** (includes JDK 17 and the Android SDK).
2. **Open** the repo root folder (`Co-Op-Battels`). Wait for Gradle sync.
3. **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Output: `app/build/outputs/apk/debug/app-debug.apk`

## Option B — command line

```bash
./gradlew assembleDebug          # Windows: gradlew.bat assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`

## Option C — cloud (no local setup)

GitHub Actions → **Build Android APK** → latest run → **Artifacts** →
`CoOpBattels-apk`. Every push to `main` that changes `web/` or `app/` builds it again.

## Install on the phone

1. Copy `app-debug.apk` to the phone.
2. Open it and allow **Install unknown apps** when asked.
3. Open **Co-Op Battels** from the app drawer.

## Layout

```
app/                       Android app module (+ generated web copy at build time)
capacitor-android/         Capacitor Android runtime (vendored)
capacitor-cordova-android-plugins/
gradlew, gradlew.bat, gradle/, settings.gradle, build.gradle, variables.gradle
web/                       the game hub (copied into the APK on every build)
capacitor.config.json      Capacitor settings (used only if you run the Capacitor CLI)
```

## Notes

- Debug APKs install directly. For a signed Play Store build use Android Studio →
  **Build → Generate Signed Bundle / APK** and keep your keystore safe.
- If you install a new build over an old one signed with a different key, uninstall
  the old app first.
- Gameplay Football is a native C++ game and is not included; the app shows its notice.
