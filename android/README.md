# Windway for Android

A native Kotlin app (`com.waqar.windway`, Android 7.0 / API 24+, landscape) that hosts the Windway 3D game offline. AndroidX `WebViewAssetLoader` serves the bundled game from `https://appassets.androidplatform.net/assets/game/`, so the app has **no `INTERNET` permission** and opens no local server.

## How it fits together

- **Kotlin host** (`app/src/main/kotlin`): splash screen, full-screen landscape with cutout support, tilt steering from the gravity or accelerometer sensor, vibration, `SharedPreferences` saves, Back button and pause on leaving the app. The web app reaches it through `window.WindwayAndroidHost`.
- **App menus** (`src/game/MobileAppShell.tsx`, `MobileAppPages.tsx`, `mobile-app-shell.css`): a left navigation rail, quick start, the Play screen (the chosen path as a full-screen hero, level tiles, car and Drive), Garage, Records and Settings.
- **Race cockpit** (`src/game/MobileTouchControls.tsx`, `mobile-game.css`): large steering pads, wheel or tilt steering, BRAKE and GO pedals, and readable instruments in the corners. The drive runs in a same-origin frame driven by `src/game/mobileBridge.ts`.

## Build and test

With Node.js 22, Java 17 and the Android SDK installed, from the repository root:

```sh
npm ci
npm run android:prepare
npm run test:mobile:app && npm run test:android:bridge && npm run test:android:assets && npm run test:android:web
cd android && gradle testDebugUnitTest assembleRelease
```

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`. To try the app in a desktop browser, run `npm run preview:mobile` and open `http://127.0.0.1:4186/index.html?native=1`.

## Releases

GitHub Actions (`.github/workflows/android.yml`) tests and builds the APK on every push and pull request. On `main` it publishes a GitHub Release named `v<versionName>` with the APK and `SHA256SUMS.txt`, using `android/RELEASE_NOTES.md` as the notes. To ship a new release, raise `versionCode` and `versionName` in `app/build.gradle.kts` and update the notes. The release APK is signed with the CI debug key; set up a private upload key before publishing to Google Play.
