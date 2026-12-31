<p align="center">
  <img src="public/branding/windway-mark.svg" width="120" height="120" alt="Windway: a winding road through mountains and jungle" />
</p>

<h1 align="center">Windway</h1>

<p align="center">
  <strong>Take the long way.</strong><br />
  Open-wheel racing in your browser. Eight cars, five tracks, no download. Plays on computers, tablets and phones.
</p>

<p align="center">
  <a href="https://waqar-743.github.io/WindWay/">Play Windway</a> ·
  <a href="https://github.com/Waqar-743/WindWay">Explore the source</a>
</p>

![The maps: Frostbite Ascent, Alpine Loop, Old Town, Canopy Run and Windway Grand Prix](docs/maps.webp)

## The race

Windway started as a 3D car viewer. I kept coming back to one question: **where would I drive it?** So I gave it a road, then a jungle, then a mountain, then a town, then a proper Grand Prix circuit, and then seven rivals to race.

A short slow-motion film shows the track, the grid and Waqar climbing in (press Skip to go straight to the lights). Then the lights go out, and it's Waqar against Ahmed, Ali, Akram, Tahir, Imran, Hamza and Bilal. Choose Easy, Medium or Hard. Rivals use the same boosts and weapons you do.

- **Alpine Loop**: a fast open valley with river bridges and a boost ramp. One lap.
- **Old Town**: a street circuit at dusk between shopfronts and old lamps.
- **Canopy Run**: two laps through wet jungle, past a ruin and a waterfall.
- **Frostbite Ascent**: a 6.44 km climb over snow and black ice to the summit.
- **Windway Grand Prix**: a purpose-built circuit with a pit straight, fast sweepers, hairpins and gravel run-off. Two laps.

Pick the lively **Firecracker** or the grippier **Mountain Arrow** and choose its paint. Your best time is kept on your device for each map and car.

## Controls

| Action | Keys |
| --- | --- |
| Drive, brake, steer | W S A D or the arrow keys |
| Drift | Hold Space and steer |
| Charge a boost, then let go | Shift |
| Use your item | F |
| Camera, recover, pause | C, R, Escape |

Hold Space and steer to swing the tail out. Steer into the bend to tighten the slide or away to open it, then let go for a push. Hard crashes break the wings off; the car still races, a little worse, and Recover (R) repairs it.

Drifting and following closely fill the boost meter. Let go of Shift in the green zone for a perfect boost. Sound, music, announcer, graphics and calmer motion are in Settings.

### With a game controller

Plug in or pair an Xbox, PlayStation or similar controller and press any button. It works in the menus too.

| Action | Xbox | PlayStation |
| --- | --- | --- |
| Steer | Left stick or D-pad | Left stick or D-pad |
| Go, brake | RT, LT | R2, L2 |
| Drift | A | Cross |
| Boost: hold, then let go | RB or X | R1 or Square |
| Use your item | B | Circle |
| Camera, recover, pause | Y, View, Menu | Triangle, Share, Options |

### On a phone or tablet

Open the same link in your phone browser. Steer with the arrows on the left and use Go, Brake, Drift and Boost on the right. Slide your thumb from Go to Drift or Boost and the gas stays on. Hold Boost and let go in the green zone. Tap your item to fire it. It works upright or sideways; sideways gives the best view of the road.

## Plays offline

A first race downloads about 4 MB, and the whole site is about 11 MB. After your first visit the game is stored on your device and opens without a connection, and you can install it from the browser menu.

## Run it locally

With Node.js 20 or newer:

```sh
git clone https://github.com/Waqar-743/WindWay.git
cd WindWay
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:4175/WindWay/).

## A peek under the bonnet

### Windway for Android

Windway's Android edition lives in [`android/`](android/) as a **native Kotlin Android app** (`com.waqar.windway`) that plays fully offline with no `INTERNET` permission. Version 4.0 plays the same game as the website: every track, level, car, rival and item, the opening film, music and announcer. The driving controls are round Go, Brake, Drift and Boost buttons with button, wheel or tilt steering. Strong phones use the full-size pictures; Auto graphics adjust while you drive, or choose Low or High. Tilt steering, vibration and local saves are native. Download the APK from the [latest release](https://github.com/Waqar-743/WindWay/releases/latest), or see the [Android app guide](android/README.md) to build it or preview it locally (`npm run preview:mobile`).

### The browser game

Built with React, TypeScript, Three.js, React Three Fiber, Rapier and Zustand. The skies, roads and walls come from photographs, the far mountains from real elevation data, and the sunlight on every map is ray traced ahead of time, so a normal laptop can draw it. Buildings, music, engines and effects are made in code. Sources are in the [artwork credits](src/world/CREDITS.md). The [game guide](docs/WILDWAY.md) explains how the parts fit together, and the [performance notes](docs/PERFORMANCE.md) list measured frame rates.

```sh
npm run test:game
npm run test:site
npm run build
npm run test:build
npm run test:offline
```

GitHub Actions publishes the main branch to GitHub Pages.

## Credit where it's due

Car models are by [MattsActuallyUsefulModels](https://sketchfab.com/MattsActuallyUsefulModels), under **CC BY-NC-SA 4.0**: non-commercial use only, with modified model assets retaining the same license. Full sources, changes and notices are in [MODEL_CREDITS.md](public/MODEL_CREDITS.md). Credits for the [interface](src/ui/CREDITS.md), [opening film](src/cinema/CREDITS.md), [scenery](src/world/CREDITS.md) and [sound](src/audio/CREDITS.md) sit beside their code.

Windway is an independent learning/demo project, not affiliated with Formula 1, McLaren, Mercedes-AMG or the model artist. Their names and marks belong to their owners. The named cartoon crew are fictional designs, not portraits of real people.

---

Made with curiosity. Still finding out what's around the next bend.

[Follow Windway on GitHub](https://github.com/Waqar-743/WindWay).
