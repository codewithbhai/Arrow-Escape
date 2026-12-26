# Arrow Escape

![Arrow Escape](playstore/feature-image/feature-graphic-1024x500.png)

A 3D arrow puzzle for Android and iOS. Tap an arrow to slide it off the board. If another arrow is in the way, you lose a kite. Some boards are flat, some wrap around all six sides of a cube.

| | | | |
| --- | --- | --- | --- |
| ![Clearing a board](playstore/screenshots/phone-en/1.png) | ![A cube board](playstore/screenshots/phone-en/2.png) | ![Frozen arrows](playstore/screenshots/phone-en/3.png) | ![The level map](playstore/screenshots/phone-en/6.png) |

- **Six worlds and 120 levels**, and more levels after that. Every tenth level is a cube.
- **Five modes:** Journey, Daily, Cube, Rush and Zen.
- **Special pieces:** arrows with two heads, tiles that turn arrows, ice, locks and keys.
- **Nine arrow styles**, bought with coins you earn by playing.
- **English and Hindi.**
- **Offline**, with no ads, no purchases and no data collection.

[Privacy policy](https://codewithbhai.github.io/Arrow-Escape/privacy.html) | [Terms and conditions](https://codewithbhai.github.io/Arrow-Escape/terms.html)

## Run it

You need Node.js. For the native apps you also need Android Studio or Xcode.

```bash
git clone https://github.com/codewithbhai/Arrow-Escape.git
cd Arrow-Escape
npm install
npm run dev        # in the browser
npm run android    # builds, then opens Android Studio
npm run ios        # builds, then opens Xcode
```

A debug APK without opening Android Studio:

```bash
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Run `npm run build && npx cap sync` after every change in `src/`. The native apps hold a copy of the built files.

## Check it

```bash
npm run typecheck
npm test
```

The tests solve journey levels 1–300, a year of daily boards, and the cube, rush and zen boards. If you change the generator, run them before you ship.

## How it is built

TypeScript, [Three.js](https://threejs.org) and [Vite](https://vite.dev), packaged with [Capacitor](https://capacitorjs.com). The generator builds each board backwards from its solution, so every board can be solved and a correct tap never leads to a dead end.

| Folder | What it holds |
| --- | --- |
| `src/core` | Boards, shapes, the level generator and the rules. No drawing code. |
| `src/three` | The 3D scene: arrows, board, sky, confetti, camera and touch. |
| `src/game` | A play session, coins, awards, streaks and the demo on the home screen. |
| `src/ui` | Splash, onboarding, home, levels, style, daily, awards, settings and the game screen. |
| `src/data` | Worlds, arrow skins, awards, and all text in English and Hindi. |
| `src/platform` | Saving, sound and vibration. |
| `android`, `ios` | The native projects. |
| `docs` | The privacy policy and terms, served by GitHub Pages. |
| `playstore` | Screenshots, feature image, logo and listing text for Google Play. |
| `scripts/brand` | Draws the logo, icons and store pictures. |

To add a language, add its text to `src/data/i18n.ts`. To add a world or a skin, edit `themes.ts` or `skins.ts` in the same folder.

## Release for Google Play

The app id is `com.codewithbhai.arrowescape`.

1. Put the signing key and a file named `keystore.properties` together in a folder named `signing`. Git ignores this folder. Never commit it, and keep a backup somewhere safe.

   ```properties
   storeFile=arrow-escape.jks
   storePassword=...
   keyAlias=...
   keyPassword=...
   ```

2. Raise `versionCode` in `android/app/build.gradle` for every upload.
3. Build the signed bundle:

   ```bash
   npm run build && npx cap sync android
   cd android && ./gradlew bundleRelease
   # android/app/build/outputs/bundle/release/app-release.aab
   ```

4. Upload the `.aab` in Play Console with the pictures and text from `playstore`.

If you change what the game does with data, update `docs/privacy.html` and the policy text in `src/data/i18n.ts` together.

## Redraw the store pictures

This needs Google Chrome and the dev server on port 5199:

```bash
npx vite --port 5199
node scripts/brand/store.mjs            # everything
node scripts/brand/store.mjs phone-hi   # only names that contain this
```

`scripts/brand/icons.py` makes the app icons. It needs Python with Pillow.
