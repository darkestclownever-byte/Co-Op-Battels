# CO-OP Battle — Android app

- **Game name:** CO-OP Battle
- **Package:** `com.ultrahacker.coop`
- **Coding:** saari business/auth logic **native C** me (`app/src/main/cpp/`)
- Java sirf platform glue hai: XML layout inflation, Google Sign-In intent,
  HTTPS POST, SharedPreferences — C in sab ko JNI se call karta hai.

## Login methods
1. **Email + Password** — Firebase Identity Toolkit REST (pure C se)
2. **Google Sign-In** — Play Services se ID token milta hai, C usse
   Firebase `signInWithIdp` REST par exchange karta hai

## Pehli baar build kaise karein
1. **google-services.json** repo me placeholder hai
   (`app/src/main/assets/google-services.json`). Asli file Firebase
   console se download karke **us path par replace** karo.
2. Firebase console → **Authentication → Sign-in method**:
   - Email/Password → **Enable**
   - Google → **Enable** (Web client ID note karo)
3. `google-services.json` me `oauth_client` me **client_type 1 (web)**
   client_id chahiye — Google login usi se banta hai. Agar missing ho:
   Google Cloud Console → Credentials → *Web application* client banao
   aur json update karo.
4. Google sign-in ke liye **SHA-1** bhi Firebase project me add karo:
   ```
   keytool -list -v -keystore ~/.android/debug.keystore \
     -alias androiddebugkey -storepass android
   ```
5. **Android Studio** se `android/` folder kholo → Gradle sync → Run.

## CI — build + Firebase App Distribution
Workflow: `.github/workflows/android.yml`

- **push to `main` / `v*` tag / manual run** → debug APK build (native C
  included) → APK artifact upload → **Firebase App Distribution** se
  testers ko bhejta hai.
- **pull request** → sirf build (distribution nahi).

### Pehli baar setup (2 cheezein)
1. **Service account JSON** (token `firebase login:ci` ki zarurat NAHI —
   service account hi ab official/recommended auth hai):
   - Firebase Console → ⚙️ **Project settings → Service accounts** →
     service account banao (agar nahi hai) → role
     **Firebase App Distribution Admin** → **Generate new private key**
     → JSON file download
   - GitHub repo → **Settings → Secrets and variables → Actions →
     New repository secret**
   - Name: `FIREBASE_SERVICE_ACCOUNT_JSON`,
     Value: **JSON file ka pura content paste**
2. Firebase Console → **App Distribution → Testers & groups** → group
   banao jiska naam **`testers`** ho (ya workflow me `--groups` apna
   group naam daal do).

Bina secret ke bhi workflow chalega — build + artifact milega,
distribution skip ho jayega.

## Layout
```
android/app/src/main/
├── assets/google-services.json   ← real file yahan (placeholder hai abhi)
├── cpp/
│   ├── auth.c        ← login / signup / Google — saari auth logic C me
│   ├── config.c      ← google-services.json parser (api key, web client id)
│   ├── minjson.c     ← chhota JSON reader (Firebase responses ke liye)
│   └── jni_bridge.c  ← Java ↔ C bridge (Net, Session, onAuthResult callbacks)
├── java/com/ultrahacker/coop/
│   ├── MainActivity.java  ← layout + Google intent (glue only)
│   ├── Net.java           ← HTTPS POST (C se call hota hai)
│   └── Session.java       ← token storage (C se call hota hai)
└── res/
    ├── layout/activity_login.xml   ← login screen (layout aap bataoge to badalenge)
    └── drawable/ mipmap/           ← icons + board art
```

## Flow
```
UI click → nativeAuth(mode,email,pass)  [C]
        → validation (C)
        → worker pthread → Net.post (Java HTTPS, C se call)
        → response parse (C) → Session.save (C→Java)
        → MainActivity.onAuthResult(...)  [C→Java callback]
        → toast / status line
```
