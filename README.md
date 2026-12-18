# DelApp: web research version

A browser version of the DelApp (Edinburgh Delirium Assessment Application): a 4-point arousal assessment followed by "Count the Stars", a test of sustained visual attention for delirium research. It runs on phones and tablets in the browser, works offline once installed, and stores results only on the device.

**For research use only. Not a medical device. Not for clinical decisions.**

## Where the test comes from

The test reproduces the Android DelApp v1.0.2 (build of 1 October 2015), decompiled. Star sequences, star and gap timings, the distractor triangles (number, timing, size and positions), the vision pre-test, the arousal and ICU response-method logic, the scoring and the two-error stop rule all follow the app's code. All values are in `config.js`, with the source of each.

Differences from the Android app:
- Sizes are drawn in millimetres on any screen, using a one-off calibration with a bank card (Settings). Without calibration the size is estimated.
- iPhones and iPads cannot vibrate from a web page: the end of each trial is signalled with a short tone instead, and the vision pre-test and ICU number test have no signal.
- Participants are identified by a study code only (CHI-like 10-digit numbers are refused). No device encryption check; use a locked, encrypted device.
- The trial-by-trial menu is replaced by a fixed sequence (practice, then trials 2-7), with Repeat trial available as in the app.
- On trial 2, if the answer equals the stars of trials 1 and 2 together, the operator can accept it as correct (as the manual instructs).
- Each saved assessment records screen size, calibration, any downscaling and the largest measured timing delay.

## Putting it online (free, GitHub Pages)

1. Create a GitHub repository, for example `delapp-web`, and upload all files in this folder (keep the `icons` folder).
2. In the repository: Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
3. After a minute the app is at `https://<your-account>.github.io/delapp-web/`.
4. On each phone or tablet: open that address, then "Add to Home Screen" (Safari: Share button; Chrome: menu). It then opens full screen and works without a connection.

Any HTTPS web server works the same way. Opening `index.html` straight from a computer folder works for trying it, but offline use and installing need HTTPS.

## Data

Results stay in the browser's storage on that device until deleted (Settings → Delete all data, or Participants → Delete). Export gives a CSV with one row per assessment. Clearing the browser's data also deletes the results, so export regularly.
