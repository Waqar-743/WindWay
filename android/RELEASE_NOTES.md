# Windway 3.2 for Android: no more stop-start stutter

Windway 3.2 fixes the stutter where the road seemed to stop, move, and stop again while driving fast.

## What was causing it

Ten times a second, the race clock and gate markers made the game rebuild its whole 3D scene, more than a thousand parts. On a phone that work took longer than one frame, so the picture froze for a moment, caught up, and froze again. This happened every tenth of a second, which is the rhythm you could feel.

## What changed

- **The 3D scene is no longer rebuilt while you drive.** The gates and start lights change only when they actually change: at the countdown and when you pass a gate. The race clock, speedometer, lap counter and notices each update on their own without touching the scene.
- **Nothing loads mid-race.** During the countdown the game prepares every tree, house and surface in advance, so nothing new has to be loaded when it first comes into view at speed.
- **Still scenery is no longer recalculated every frame.** Trees, rocks, houses and signs that never move are fixed in place once. Each frame now positions about 80 moving parts instead of about 1,800.
- **The minimap is lighter.** The map is drawn once, and only the small car marker and progress line move. The blur behind the road on the live minimap is gone.
- **Auto graphics no longer pump.** Auto now only lowers sharpness, at most three small steps, when the phone is clearly struggling. It never jumps back up mid-race.
- **Costly effects are High-only.** See-through mist, light shafts, floating pollen, butterflies and the aurora now appear only on High. Low and Auto skip them.
- **Progress is saved less often** while driving (gates are still saved at once), so storage writes don't interrupt a frame.

## Graphics settings

- **Low**: fastest. Shorter view, no shadows, fewer trees. Best for older phones.
- **Auto**: smooth. Shadows on; sharpness steps down if your phone needs it.
- **High**: sharpest. Full resolution, long views, mist and light effects, glossy paint. Needs a fast phone.

Saves, best times, the Garage, Records, tilt steering and vibration all carry over from 3.1.

## Install

1. Download `windway-3.2.0-android.apk` below.
2. Open it on your Android phone (Android 7.0 or newer) and allow installing from this source if asked.
3. If Android says the app can't be updated, uninstall the older Windway first (this clears its saved progress), then install again.
4. Play offline. The app needs no internet permission.

`SHA256SUMS.txt` lets you check the download.
