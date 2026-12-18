/*
 * DelApp web version: test parameters.
 *
 * All values below are taken from the original Android app, DelApp v1.0.2
 * (build of 1 October 2015), decompiled: classes TestDetails, TrialActivity,
 * DrawStimulus, VisAccActivity, ArousalActivityCT and ArousalActivityICU.
 * Where the user manual v1.4 (2016) or the 2015 requirements document differ,
 * the app code is followed, because that is what ran on the phones.
 *
 * Sizes: the Android app drew in density-independent pixels (dp). On the
 * Nexus 5 used in the studies (445 ppi, density 3), 1 dp = 0.1712 mm.
 * The web version draws the same physical sizes in millimetres, using the
 * screen calibration in Settings.
 */
const DELAPP_CONFIG = {
  sourceApp: "Android DelApp v1.0.2 (1 Oct 2015)",

  // Stars per trial for sets 1-5. Index 0 = trial 1 (practice), then trials 2-7.
  // TestDetails.mNFlashes (identical for DelApp and DelApp-ICU).
  starCounts: {
    1: [2, 3, 5, 4, 6, 6, 8],
    2: [2, 4, 3, 6, 5, 7, 6],
    3: [2, 5, 3, 5, 4, 8, 6],
    4: [2, 3, 5, 6, 4, 6, 7],
    5: [2, 4, 3, 4, 6, 8, 7],
  },

  // Star on-time: TestDetails.mTFlash = 1.5 s.
  starDurationMs: 1500,

  // Gap after each star, uniform between min and max: TestDetails.mTmin / mTmax.
  // Trials 1-7.
  gapMinMs: [2000, 2000, 2000, 2000, 2000, 2500, 2500],
  gapMaxMs: [3000, 3000, 3000, 3500, 3500, 4000, 4000],

  // TrialActivity: the first star follows 2 s after OK (mPauseTime). On later
  // trials in the same run the app also waited out the last gap of the previous
  // trial, so the lead-in was 2 s plus that gap; this version does the same.
  leadInMs: 2000,
  // After the last star and its gap: 1 s, then the phone vibrates (500 ms),
  // the screen stays black for 2 s, then the answer screen appears.
  endDelayMs: 1000,
  endVibrationMs: 500,
  answerDelayMs: 2000,
  // The app ran its clock in 50 ms steps; this version uses the screen refresh.

  // Distractors (TestDetails.mNDistractors, mTDistflash, mTDistmin/max):
  // number of triangles per trial, each flashing on for 1 s and off for 1-5 s,
  // independently, from the first star until the end-of-trial vibration.
  // Each starts at random either on or off, after a random 0-0.5 s.
  distractorsPerTrial: [0, 0, 0, 2, 2, 4, 4],
  distractorOnMs: 1000,
  distractorOffMinMs: 1000,
  distractorOffMaxMs: 5000,
  distractorFirstEventMaxMs: 500,

  // Geometry (DrawStimulus), in dp; converted with mmPerDp.
  mmPerDp: 0.1712,
  starRadiusDp: 143,          // outer radius of the five-pointed star (about 46 mm across)
  distractorRadiusDp: 18,     // circumradius of each triangle (19 - 1)
  distractorRingDp: 161,      // distance of the triangles from the centre ...
  // ... with 2 triangles: one at 161 x sqrt(2) dp (45 deg, upper right) and
  // one at 161 dp (225 deg, lower left); with 4: all at 161 x sqrt(2) dp on
  // the four diagonals. Each triangle points up or down at random each time.

  // Visual pre-test (VisAccActivity): after OK, 3 s, then the star for 5 s,
  // with a short vibration (200 ms) when it appears and when it disappears,
  // then 3 s before the question.
  pretestDelayMs: 3000,
  pretestDurationMs: 5000,
  pretestAfterMs: 3000,
  pretestVibrationMs: 200,

  // ICU response method (ArousalActivityICU): after GO, a random 3-5 s,
  // then a large "3" for 3 s while the phone vibrates, then 2 s of black.
  icuNumberDelayMinMs: 3000,
  icuNumberDelayMaxMs: 5000,
  icuNumberDurationMs: 3000,
  icuNumberAfterMs: 2000,
  icuNumberHeightMm: 47,      // height of the "3" on the Nexus 5 (380 sp text)

  // ICU answer cards for participants who cannot speak (manual v1.4).
  icuAnswerOptions: [[1, 2, 3, 4], [2, 3, 4, 5], [2, 3, 4, 5], [3, 4, 5, 6], [3, 4, 5, 6], [6, 7, 8, 9], [6, 7, 8, 9]],

  // Scoring
  arousalMax: 4,
  arousalThreshold: 3,   // the attention task follows only at 3 or 4
  attentionMax: 6,       // trials 2-7, one point each
};
