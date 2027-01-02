# Arrow Escape

![Arrow Escape](playstore/feature-image/feature-graphic-1024x500.png)

A 3D arrow puzzle for Android and iOS. Tap an arrow to slide it off the board. If another arrow is in the way, you lose a kite. Some boards are flat, some wrap around all six sides of a cube.

| | | | |
| --- | --- | --- | --- |
| ![Clearing a board](playstore/screenshots/phone-en/1.png) | ![A cube board](playstore/screenshots/phone-en/2.png) | ![Frozen arrows](playstore/screenshots/phone-en/3.png) | ![The level map](playstore/screenshots/phone-en/6.png) |

- **Arrows that change as you go:** snakes that bite, trains, caterpillars, sharks, dragons and rockets.
- **Twelve worlds and 240 levels**, and levels without end after that. Every tenth level is a cube or a skull.
- **Danger levels:** every 20th level has only two kites, and every 100th has one.
- **Five modes:** Journey, Daily, Cube, Rush and Zen.
- **Special pieces:** arrows with two heads, tiles that turn arrows, ice, locks and keys.
- **Arrow power, 14 styles and 7 shapes**, bought with coins from playing or from rewarded ads.
- **English and Hindi.**
- **Works offline.** Ads on Android can be switched on and off from Firebase. Nothing costs real money.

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

## Ads

Android builds contain AdMob, controlled from Firebase Remote Config. No new build is needed to change these:

| Parameter | Type | What it does |
| --- | --- | --- |
| `ads_enabled` | Boolean | `true` runs ads, `false` stops every ad. Without Firebase, or with any other value, no ad is loaded or shown. |
| `admob_rewarded_id` | String | Ad unit for rewarded ads. Empty or mistyped: the id in `src/platform/ads.ts` is used. |
| `admob_interstitial_id` | String | Ad unit for ads between levels. Same fallback. |

The AdMob app id (the one with `~`) is in `AndroidManifest.xml` and needs a new build to change.

1. In the [Firebase console](https://console.firebase.google.com), add an Android app with the package name `com.codewithbhai.arrowescape`.
2. Save its `google-services.json` in `android/app/`. Git ignores this file.
3. In Remote Config, add the three parameters with the values in `firebase/remote-config.json`, then publish.
4. Build the app again, once.

To try the ads while developing, build with Google's sample ads. Never tap your own live ads, and never ship a build made this way:

```bash
VITE_TEST_ADS=1 npm run build && npx cap sync android
```

iOS builds leave the ad plugins out until iOS has its own AdMob and Firebase apps.

## Check it

```bash
npm run typecheck
npm test
```

The tests solve journey levels 1–300 and samples up to 2,000, a year of daily boards, and the cube, rush and zen boards. They also check the ad switch. If you change the generator, run them before you ship.

## How it is built

TypeScript, [Three.js](https://threejs.org) and [Vite](https://vite.dev), packaged with [Capacitor](https://capacitorjs.com). The generator builds each board backwards from its solution, so every board can be solved and a correct tap never leads to a dead end.

| Folder | What it holds |
| --- | --- |
| `src/core` | Boards, shapes, the level generator and the rules. No drawing code. |
| `src/three` | The 3D scene: arrows, board, sky, confetti, camera and touch. |
| `src/game` | A play session, coins, awards, streaks and the demo on the home screen. |
| `src/ui` | Splash, onboarding, home, levels, style, daily, awards, settings and the game screen. |
| `src/data` | Worlds, arrow shapes and skins, awards, and all text in English and Hindi. |
| `src/platform` | Saving, sound, vibration and ads. |
| `android`, `ios` | The native projects. |
| `firebase` | The Remote Config parameters that control ads. |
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

2. Put `google-services.json` in `android/app/`, or ads stay off for everyone. Check that the last web build was made without `VITE_TEST_ADS`.
3. Raise `versionCode` in `android/app/build.gradle` for every upload.
4. Build the signed bundle:

   ```bash
   npm run build && npx cap sync android
   cd android && ./gradlew bundleRelease
   # android/app/build/outputs/bundle/release/app-release.aab
   ```

5. Upload the `.aab` in Play Console with the pictures and text from `playstore`.

If you change what the game does with data, update `docs/privacy.html` and the policy text in `src/data/i18n.ts` together.

## Redraw the store pictures

This needs Google Chrome and the dev server on port 5199:

```bash
npx vite --port 5199
node scripts/brand/store.mjs            # everything
node scripts/brand/store.mjs phone-hi   # only names that contain this
```

## Redraw the logo

The logo is a ray-traced 3D picture. `scripts/brand/real` holds the snake model and the scenes. This needs Blender, and Python with Pillow:

```bash
mkdir -p /tmp/logo
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/brand/real/logos.py -- /tmp/logo 1024 64 bite,bite_front,bite_wall,bite_free
python scripts/brand/icons.py /tmp/logo   # every icon, launch image and logo file
```

`logos.py` also draws the other ideas: `coil`, `naag`, `strike`, `skin` and `eye`.
