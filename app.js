/* DelApp web version: a browser re-implementation of the Android DelApp v1.0.2
 * for research use. Test parameters are in config.js. Data stay on this device. */
"use strict";

const C = DELAPP_CONFIG;
const APP_VERSION = "web 0.1 (research prototype)";

/* ------------------------------------------------------------------ storage */
const store = (() => {
  const mem = {};
  let ok = true;
  try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); } catch (e) { ok = false; }
  return {
    persistent: ok,
    get(k, d) {
      try { const v = ok ? localStorage.getItem(k) : mem[k]; return v == null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set(k, v) { const s = JSON.stringify(v); if (ok) localStorage.setItem(k, s); else mem[k] = s; },
    del(k) { if (ok) localStorage.removeItem(k); else delete mem[k]; },
  };
})();

const K = { settings: "delapp.settings", participants: "delapp.participants", sessions: "delapp.sessions", current: "delapp.current" };

function defaultPxPerMm() {
  // Rough starting point until the screen is calibrated: CSS pixels per mm.
  const short = Math.min(screen.width, screen.height);
  const touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  if (!touch) return 3.78;
  return short < 600 ? 6.0 : 4.6;
}
const settings = Object.assign({ pxPerMm: null, calibrated: false }, store.get(K.settings, {}));
if (!settings.pxPerMm) settings.pxPerMm = defaultPxPerMm();
function saveSettings() { store.set(K.settings, settings); }

const participants = () => store.get(K.participants, []);
const sessions = () => store.get(K.sessions, []);
const currentCode = () => store.get(K.current, null);
const currentParticipant = () => participants().find(p => p.code === currentCode()) || null;

/* ------------------------------------------------------------------ helpers */
const $app = document.getElementById("app");
const $stage = document.getElementById("stage");
let H = {};
let accepted = false;

$app.addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  unlockAudio();
  const f = H[b.dataset.act];
  if (f) f(b.dataset.arg, b);
});

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function page(title, body, handlers, opts = {}) {
  H = handlers || {};
  const who = opts.hideWho ? "" : (currentCode() ? "ID " + esc(currentCode()) : "No participant");
  const left = opts.back ? '<button class="back" data-act="__back">‹ Back</button>' : "";
  if (opts.back) H.__back = opts.back;
  $app.innerHTML = `<header class="bar">${left}<h1>${esc(title)}</h1><span class="who">${who}</span></header><main>${body}</main>`;
  window.scrollTo(0, 0);
}
function btn(act, label, cls = "", arg = "") {
  return `<button class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
}
const rand = (a, b) => a + Math.random() * (b - a);
function fmtDate(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* --------------------------------------------------- vibration, sound, screen */
let audioCtx = null;
function unlockAudio() {
  if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {}); return; }
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
}
const canVibrate = typeof navigator.vibrate === "function";
function vibrate(ms) { if (canVibrate) { try { navigator.vibrate(ms); } catch (e) {} } }
function beep(ms = 300) {
  if (!audioCtx) return;
  try {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; g.gain.value = 0.15;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + ms / 1000);
  } catch (e) {}
}
// End of a counting trial: vibrate; where the device cannot vibrate (iPhone, iPad),
// play a short tone instead, since the trial is over and the operator needs the signal.
function endOfTrialSignal() { if (canVibrate) vibrate(C.endVibrationMs); else beep(350); }

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && "wakeLock" in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request("screen");
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && A) { wakeLock = null; keepAwake(true); } });
function enterFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
}
function exitFullscreen() { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); }

/* ------------------------------------------------------------------- stimuli */
const SIN45 = Math.SQRT1_2;
function starPoints(cx, cy, r) {
  // Same construction as DrawStimulus: vertices at 0, 144, 288, ... degrees (a pentagram), filled.
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const a = (4 * Math.PI * i) / 5;
    pts.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]);
  }
  return pts;
}
function trianglePoints(cx, cy, r, down) {
  const pts = [], rot = down ? Math.PI / 3 : 0;
  for (let i = 0; i < 3; i++) {
    const a = (2 * Math.PI * i) / 3 + rot;
    pts.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]);
  }
  return pts;
}
function svgPoly(pts, w, h) {
  return `<svg class="shape" width="${w}" height="${h}" style="left:0;top:0" viewBox="0 0 ${w} ${h}"><polygon fill="#fff" fill-rule="nonzero" points="${pts.map(p => p.map(v => v.toFixed(2)).join(",")).join(" ")}"/></svg>`;
}

// Physical layout of star and triangles in CSS pixels for this screen.
function layout() {
  const W = window.innerWidth, Hh = window.innerHeight;
  const mm = dp => dp * C.mmPerDp * settings.pxPerMm;
  let starR = mm(C.starRadiusDp), triR = mm(C.distractorRadiusDp), ring = mm(C.distractorRingDp);
  // Space needed around the centre: the outer triangles reach ring*sqrt(2)*sin45 + triR.
  const need = Math.max(ring + triR, starR) + 4;
  const avail = Math.min(W, Hh) / 2;
  const scale = Math.min(1, avail / need);
  starR *= scale; triR *= scale; ring *= scale;
  return { W, H: Hh, cx: W / 2, cy: Hh / 2, starR, triR, ring, scale };
}
function distractorPositions(L, n) {
  const pos = [];
  for (let i = 0; i < n; i++) {
    const r = n === 4 ? L.ring * Math.SQRT2 : (i % 2 === 0 ? L.ring * Math.SQRT2 : L.ring);
    const a = (2 * Math.PI * i) / n + Math.PI / 4;
    pos.push([L.cx + Math.sin(a) * r, L.cy - Math.cos(a) * r]);
  }
  return pos;
}

// Build the timeline of one counting trial, as TrialActivity did.
function buildTrial(trialIdx, nStars, carryGapMs) {
  const tl = { stars: [], dist: [], vib: [], end: 0 };
  let t = C.leadInMs + (carryGapMs || 0);
  let lastGap = 0;
  for (let i = 0; i < nStars; i++) {
    const on = t, off = t + C.starDurationMs;
    tl.stars.push([on, off]);
    lastGap = rand(C.gapMinMs[trialIdx], C.gapMaxMs[trialIdx]);
    t = off + lastGap;
  }
  const vibAt = t + C.endDelayMs;
  tl.vibEnd = vibAt;
  tl.end = vibAt + C.answerDelayMs;
  tl.lastGap = lastGap;
  const nd = C.distractorsPerTrial[trialIdx];
  const start = tl.stars[0][0] + 50;
  for (let k = 0; k < nd; k++) {
    const intervals = [];
    let on = Math.random() < 0.5;            // dfl: next event switches the triangle on
    let next = start + rand(0, C.distractorFirstEventMaxMs);
    while (next < vibAt) {
      if (on) {
        const off = Math.min(next + C.distractorOnMs, vibAt);
        intervals.push([next, off, Math.random() < 0.5]); // random: up or down
        next = next + C.distractorOnMs; on = false;
      } else {
        next = next + rand(C.distractorOffMinMs, C.distractorOffMaxMs); on = true;
      }
    }
    tl.dist.push(intervals);
  }
  return tl;
}

let stageRun = null;
// Run a timeline on the black stage. Calls done({maxErr}) or aborted().
function runStage(spec, done, aborted) {
  const nDist = spec.dist ? spec.dist.length : 0;
  let starEl = null, triEls = [], numDiv = null, L = null;
  // Draw (or redraw) the shapes for the current screen size. Called again when the
  // screen size changes, e.g. when full screen takes effect just after the start.
  function draw() {
    L = layout();
    const parts = [];
    if (spec.stars) parts.push(svgPoly(starPoints(L.cx, L.cy, L.starR), L.W, L.H));
    const tri = [];
    if (nDist) {
      distractorPositions(L, nDist).forEach(p => {
        tri.push(parts.length);
        parts.push(svgPoly(trianglePoints(p[0], p[1], L.triR, false), L.W, L.H));
        parts.push(svgPoly(trianglePoints(p[0], p[1], L.triR, true), L.W, L.H));
      });
    }
    let numEl = "";
    if (spec.number) {
      const px = Math.min((C.icuNumberHeightMm / 0.72) * settings.pxPerMm, L.H * 0.8);
      numEl = `<div class="bignum" style="font-size:${px}px">${spec.number.text}</div>`;
    }
    $layer.innerHTML = parts.join("") + numEl;
    const shapes = $layer.querySelectorAll("svg.shape");
    starEl = spec.stars ? shapes[0] : null;
    triEls = tri.map(i => [shapes[i], shapes[i + 1]]);
    numDiv = $layer.querySelector(".bignum");
    paint(performance.now() - t0);
  }
  $stage.innerHTML = '<div id="layer"></div><button class="abort" id="abortBtn">Stop</button>';
  const $layer = document.getElementById("layer");
  $stage.hidden = false;
  const vibs = (spec.vib || []).map(v => ({ t: v[0], ms: v[1], fired: false, fn: v[2] }));
  let maxErr = 0, prevStar = false, minScale = 1;
  const t0 = performance.now();
  let raf = 0, stopped = false;

  function paint(t) {
    if (starEl) starEl.style.display = spec.stars.some(s => t >= s[0] && t < s[1]) ? "block" : "none";
    triEls.forEach((pair, k) => {
      const iv = spec.dist[k].find(d => t >= d[0] && t < d[1]);
      pair[0].style.display = iv && !iv[2] ? "block" : "none";
      pair[1].style.display = iv && iv[2] ? "block" : "none";
    });
    if (numDiv) numDiv.style.display = t >= spec.number.on && t < spec.number.off ? "flex" : "none";
  }
  function frame(now) {
    if (stopped) return;
    const t = now - t0;
    if (spec.stars) {
      const vis = spec.stars.some(s => t >= s[0] && t < s[1]);
      if (vis !== prevStar) {
        // how late is this change compared with the schedule?
        const edge = spec.stars.map(s => (vis ? s[0] : s[1])).filter(x => x <= t).pop();
        if (edge != null) maxErr = Math.max(maxErr, t - edge);
        prevStar = vis;
      }
    }
    paint(t);
    vibs.forEach(v => { if (!v.fired && t >= v.t) { v.fired = true; if (v.fn) v.fn(); else vibrate(v.ms); } });
    if (t >= spec.end) { finish(); done({ maxErr: Math.round(maxErr), scale: minScale }); return; }
    raf = requestAnimationFrame(frame);
  }
  const onResize = () => { if (!stopped) { draw(); minScale = Math.min(minScale, L.scale); } };
  function finish() {
    stopped = true; cancelAnimationFrame(raf);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("fullscreenchange", onResize);
    $stage.hidden = true; $stage.innerHTML = ""; stageRun = null;
  }
  draw();
  minScale = L.scale;
  window.addEventListener("resize", onResize);
  document.addEventListener("fullscreenchange", onResize);
  document.getElementById("abortBtn").onclick = () => { finish(); aborted(); };
  stageRun = { finish };
  raf = requestAnimationFrame(frame);
}
// A trial is invalid if the page is hidden while it runs (phone locked, app switched).
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && stageRun) { stageRun.finish(); if (A && A.onInterrupted) A.onInterrupted(); }
});

/* ------------------------------------------------------------------ texts */
const T = {
  q: [
    "Is the patient responsive or arousable, or does the patient open eyes to speech [say their name] or touch on shoulder for more than 10 seconds?",
    "Does the patient open eyes briefly (less than 10 seconds) to speech or touch on the shoulder?",
    "Can the patient say their name, or (if not) obey a one stage command, for example lifting one arm?",
    "Can the patient follow an object with their eyes? [move finger or pen in a square (approximately 1m² motion) for 5 seconds]",
  ],
  intubated: "Was the patient intubated?",
  coop: "Was the patient willing to co-operate?",
  labels: ["awake and restless", "drowsy or sleepy", "on sedative medication"],
  methods: [
    { key: "speech", name: "speech", ask: "Can you tell me as soon as you see this number?" },
    { key: "nod", name: "nodding", ask: "Can you nod when you see the number 3?" },
    { key: "tongue", name: "sticking out their tongue", ask: "Can you stick out your tongue when you see the number 3?" },
    { key: "thumb", name: "giving a thumbs up", ask: "Can you give a thumbs up [do yourself] when you see the number 3?" },
    { key: "hand", name: "squeezing the tester's hand", ask: "Can you squeeze my hand when you see the number 3?", note: "If the patient cannot do this, try again with their other hand." },
  ],
  ctInstr: "“You will see a series of stars appear on the screen. I want you to keep looking at the screen and count the stars. You should keep counting until I ask you how many stars you counted. Are you ready?”",
  distractorInstr: "“As before, every now and then a white star will appear on the screen. I want you to keep looking at the screen and count how many stars you see. You will also see some small triangles appearing on the screen. Please try ignoring these triangles and just keep counting the stars as before. You should keep counting until I ask you how many stars you counted. Is that clear? Are you ready? Here we go.”",
};

/* ------------------------------------------------------------------ screens */
function showDisclaimer() {
  page("DelApp: research use", `
    <div class="card">
      <h2>Before you start</h2>
      <p>This is a web version of the DelApp, a test of attention for delirium research. It reproduces the test as programmed in the Android DelApp used in the validation studies (${esc(C.sourceApp)}).</p>
      <p><b>For research use only. It must not be used to make clinical decisions.</b> It is not a medical device and has not been validated in this web form.</p>
      <p>Do not use it with anyone known or suspected to have photosensitive epilepsy. Near medical equipment, follow local rules on mobile devices.</p>
      <p>Results are stored only on this device, under a study code you choose. Do not enter names, dates of birth, CHI/NHS numbers or other identifying information. Following local data protection rules is the user's responsibility.</p>
    </div>
    <div class="row">${btn("reject", "Reject", "secondary")}${btn("accept", "Accept")}</div>`,
    { accept: () => { accepted = true; showMenu(); }, reject: () => page("DelApp", `<div class="card"><p>You need to accept the conditions to use the app. Reload the page to see them again.</p></div>`, {}) },
    { hideWho: true });
}

function showMenu() {
  const p = currentParticipant();
  const warn = !settings.calibrated
    ? `<div class="note">Calibrate the screen once on this device (Settings) so the star is shown at the right size.</div>` : "";
  const stor = !store.persistent
    ? `<div class="note">This browser does not allow storage here, so results will not be kept after you close the page. Open the app from its web address instead of a preview.</div>` : "";
  page("DelApp", `
    ${warn}${stor}
    <div class="card">
      <div class="muted">Current participant</div>
      <div class="score" style="font-size:22px">${p ? esc(p.code) : "None selected"}</div>
      ${p ? `<div class="muted small">Tester: ${esc(p.tester || "-")}</div>` : ""}
      <div class="row" style="margin-top:10px">${btn("parts", p ? "Change participant" : "Select or add participant", "secondary")}</div>
    </div>
    <div class="stack">
      ${btn("start", "Start DelApp assessment", "", "ward")}
      ${btn("start", "Start DelApp-ICU assessment", "", "icu")}
      ${btn("results", "View results", "secondary")}
      ${btn("export", "Export results", "secondary")}
      ${btn("instr", "Instructions", "secondary")}
      ${btn("settings", "Settings and screen calibration", "secondary")}
      ${btn("about", "About", "secondary")}
    </div>
    <p class="footer">DelApp ${esc(APP_VERSION)} · research use only</p>`,
    {
      parts: showParticipants, start: v => preStart(v), results: () => showResults(), export: showExport,
      instr: showInstructions, settings: showSettings, about: showAbout,
    });
}

/* ------------------------------------------------------------ participants */
function showParticipants(msg) {
  const list = participants();
  const cur = currentCode();
  const items = list.length
    ? list.map(p => `<button class="${p.code === cur ? "" : "secondary"}" data-act="pick" data-arg="${esc(p.code)}">${esc(p.code)}${p.tester ? ` <span class="small">&nbsp;(tester ${esc(p.tester)})</span>` : ""}</button>`).join("")
    : `<p class="muted">No participants on this device yet.</p>`;
  page("Participants", `
    ${msg ? `<div class="note">${esc(msg)}</div>` : ""}
    <div class="card">
      <h2>Add a participant</h2>
      <p class="muted small">Use a study code only, such as DA-017. Do not enter names, dates of birth, CHI or NHS numbers.</p>
      <label for="code">Participant study code</label>
      <input id="code" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <label for="tester">Tester code</label>
      <input id="tester" type="text" maxlength="20" autocomplete="off" spellcheck="false">
      <div class="row" style="margin-top:12px">${btn("add", "Add and select")}</div>
    </div>
    <div class="card">
      <h2>Select a participant</h2>
      <div class="stack">${items}</div>
      ${cur ? `<div class="row" style="margin-top:12px">${btn("unsel", "Unselect current", "secondary")}${btn("del", "Delete current…", "danger")}</div>` : ""}
    </div>`,
    {
      add: () => {
        const code = document.getElementById("code").value.trim();
        const tester = document.getElementById("tester").value.trim();
        if (!/^[A-Za-z0-9_-]{1,20}$/.test(code)) return showParticipants("The study code can contain letters, numbers, - and _ only (maximum 20).");
        if (/^\d{10}$/.test(code)) return showParticipants("That looks like a CHI number. Please use a study code instead.");
        if (!tester) return showParticipants("Please enter a tester code.");
        if (!/^[A-Za-z0-9_ .-]{1,20}$/.test(tester)) return showParticipants("The tester code can contain letters, numbers, spaces, ., - and _ only.");
        const l = participants();
        if (l.some(p => p.code.toLowerCase() === code.toLowerCase())) return showParticipants("This code already exists on this device. Select it from the list below.");
        l.push({ code, tester, created: Date.now() });
        store.set(K.participants, l);
        store.set(K.current, code);
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        showMenu();
      },
      pick: code => { store.set(K.current, code); showMenu(); },
      unsel: () => { store.del(K.current); showMenu(); },
      del: () => confirmPage(`Delete participant ${cur} and all their results from this device? This cannot be undone. Export the results first if you need them.`, "Delete", () => {
        store.set(K.participants, participants().filter(p => p.code !== cur));
        store.set(K.sessions, sessions().filter(s => s.participant !== cur));
        store.del(K.current);
        showParticipants("Participant deleted.");
      }, () => showParticipants()),
    },
    { back: showMenu });
}

function confirmPage(text, okLabel, ok, cancel) {
  page("Please confirm", `<div class="card"><p>${esc(text)}</p></div><div class="row">${btn("no", "Cancel", "secondary")}${btn("yes", esc(okLabel), "danger")}</div>`,
    { yes: ok, no: cancel });
}

/* ------------------------------------------------------------ starting a test */
function preStart(version) {
  const p = currentParticipant();
  if (!p) {
    page("No participant selected", `
      <div class="card"><p>There is no participant selected. Results from this assessment will not be saved.</p></div>
      <div class="stack">${btn("sel", "Select or add a participant")}${btn("go", "Continue without saving", "secondary")}</div>`,
      { sel: () => showParticipants(), go: () => chooseSet(version, null) }, { back: showMenu });
    return;
  }
  chooseSet(version, p);
}

function chooseSet(version, p) {
  const label = version === "icu" ? "DelApp-ICU assessment" : "DelApp assessment";
  const prev = p ? sessions().filter(s => s.participant === p.code) : [];
  const used = {};
  prev.forEach(s => { used[s.set] = (used[s.set] || 0) + 1; });
  const suggest = prev.length ? ((prev[prev.length - 1].set % 5) + 1) : 1;
  const buttons = [1, 2, 3, 4, 5].map(n =>
    `<button class="${n === suggest ? "" : "secondary"}" data-act="set" data-arg="${n}">Set ${n}${used[n] ? `<span class="small">&nbsp;(used ${used[n]}×)</span>` : ""}</button>`).join("");
  page(label, `
    <div class="card">
      <h2>Select a set</h2>
      <p class="muted">Use Set 1 for a participant's first assessment. For repeat assessments use sets 2-5, so the participant does not learn the sequences. Only one set is given per assessment.</p>
      ${prev.length ? `<p class="small">Suggested: <b>Set ${suggest}</b> (this participant has ${prev.length} earlier assessment${prev.length > 1 ? "s" : ""}).</p>` : ""}
      <div class="stack">${buttons}</div>
    </div>`,
    { set: n => beginAssessment(version, Number(n), p) }, { back: showMenu });
}

/* ------------------------------------------------------------ the assessment */
let A = null; // the assessment in progress

function beginAssessment(version, set, p) {
  A = {
    version, set,
    participant: p ? p.code : null, tester: p ? p.tester : null,
    startedAt: Date.now(),
    items: { q1: null, q2: null, q3: null, q4: null, intubated: null, method: null, methodsTried: [] },
    arousal: 0, coop: null, labels: [null, null, null],
    pretest: null, attentionDone: false,
    results: [0, 0, 0, 0, 0, 0, 0],   // 0 not attempted, 1 correct, 2 wrong, 3 no answer (as in the app)
    answers: [null, null, null, null, null, null, null],
    repeats: [0, 0, 0, 0, 0, 0, 0],
    cumulativeAccepted: false,
    carryGap: 0, maxTimingErr: 0, scale: 1,
    ended: null, notes: "",
  };
  keepAwake(true);
  if (version === "icu") icuQuestion(0); else wardQuestion(0);
}

function stopButtonHandlers(h) {
  h.__stop = () => confirmPage("Stop this assessment now? The score so far will be shown.", "Stop", () => endAssessment("stopped by operator"), () => A.resume());
  return h;
}
function aPage(title, body, h, resume) {
  A.resume = resume;
  const stop = `<div style="margin-top:22px" class="row">${btn("__stop", "Stop assessment", "danger")}</div>`;
  page(title, body + stop, stopButtonHandlers(h));
}
function yesNo(title, text, onYes, onNo, extra = "") {
  const show = () => aPage(title, `<div class="card"><p>${esc(text)}</p>${extra}</div><div class="row">${btn("n", "No", "secondary")}${btn("y", "Yes")}</div>`,
    { y: onYes, n: onNo }, show);
  show();
}
const NOTE_SCREEN = `<p class="muted small">Do not show the screen to the participant during the arousal assessment.</p>`;

/* General wards (ArousalActivityCT) */
function wardQuestion(i) {
  const it = A.items;
  if (i === 0) yesNo("Arousal test", T.q[0], () => { it.q1 = 1; it.q2 = 1; A.arousal = 2; wardQuestion(2); }, () => { it.q1 = 0; wardQuestion(1); }, NOTE_SCREEN);
  if (i === 1) yesNo("Arousal test", T.q[1], () => { it.q2 = 1; A.arousal += 1; wardQuestion(2); }, () => { it.q2 = 0; labelQuestion(0); });
  if (i === 2) yesNo("Arousal test", T.q[2], () => { it.q3 = 1; A.arousal += 1; wardQuestion(3); }, () => { it.q3 = 0; wardQuestion(3); });
  if (i === 3) {
    const after = () => (A.arousal >= C.arousalThreshold ? arousalPassed() : coopQuestion());
    yesNo("Arousal test", T.q[3], () => { it.q4 = 1; A.arousal += 1; after(); }, () => { it.q4 = 0; after(); });
  }
}
function coopQuestion() {
  yesNo("Arousal test", T.coop, () => { A.coop = 1; labelQuestion(0); }, () => { A.coop = 0; arousalEnded(); });
}
function labelQuestion(k) {
  if (k >= 3) return arousalEnded();
  yesNo("Arousal test", `Was the patient ${T.labels[k]}?`, () => { A.labels[k] = 1; labelQuestion(k + 1); }, () => { A.labels[k] = 0; labelQuestion(k + 1); });
}
function arousalEnded(reason = "arousal below 3") {
  const show = () => aPage("Arousal test", `<div class="card"><p>Arousal test finished.<br>Participant scored <b>${A.arousal}/${C.arousalMax}</b>.</p><p>The test is finished.</p></div>
    <div class="row">${btn("ok", "OK")}</div>`, { ok: () => endAssessment(reason) }, show);
  show();
}
function arousalPassed() {
  const next = A.version === "icu" ? "Press OK to begin the counting trials." : "Press OK to begin the vision pre-test.";
  const show = () => aPage("Arousal test", `<div class="card"><p>Arousal test finished.<br>Participant scored <b>${A.arousal}/${C.arousalMax}</b>.</p><p>${next}</p></div>
    <div class="row">${btn("ok", "OK")}</div>`, { ok: () => (A.version === "icu" ? trialIntro(0) : pretestIntro()) }, show);
  show();
}

/* ICU (ArousalActivityICU) */
function icuQuestion(i) {
  const it = A.items;
  if (i === 0) yesNo("Arousal test", T.q[0], () => { it.q1 = 1; it.q2 = 1; A.arousal = 2; icuQuestion(2); }, () => { it.q1 = 0; icuQuestion(1); }, NOTE_SCREEN);
  if (i === 1) yesNo("Arousal test", T.q[1], () => { it.q2 = 1; A.arousal += 1; icuQuestion(2); }, () => { it.q2 = 0; labelQuestion(0); });
  // Following an object credits the first two items as well (score 3), as in the app.
  if (i === 2) yesNo("Arousal test", T.q[3], () => { it.q4 = 1; it.q2 = 1; A.arousal = 3; icuQuestion(3); }, () => { it.q4 = 0; labelQuestion(0); });
  if (i === 3) yesNo("Arousal test", T.intubated, () => { it.intubated = 1; methodScreen(1); }, () => { it.intubated = 0; methodScreen(0); });
}
function methodScreen(m) {
  const meth = T.methods[m];
  const show = () => aPage("Arousal test: response method", `
    <div class="card">
      <p>Say:</p>
      <div class="say">“In a moment the number 3 will appear on the screen of the phone.<br>${esc(meth.ask)}”</div>
      ${meth.note ? `<p class="small">${esc(meth.note)}</p>` : ""}
      <p>Press GO and point the screen towards the patient.</p>
    </div>
    <div class="row">${btn("go", "GO")}</div>`,
    { go: () => runNumber(m) }, show);
  show();
}
function runNumber(m) {
  enterFullscreen();
  const on = rand(C.icuNumberDelayMinMs, C.icuNumberDelayMaxMs), off = on + C.icuNumberDurationMs;
  A.onInterrupted = () => methodScreen(m);
  runStage({ number: { text: "3", on, off }, vib: [[on, C.icuNumberDurationMs]], end: off + C.icuNumberAfterMs },
    () => methodAnswer(m), () => methodScreen(m));
}
function methodAnswer(m) {
  const it = A.items;
  it.methodsTried.push(T.methods[m].key);
  const show = () => aPage("Arousal test: response method", `
    <div class="card"><p>Did the patient indicate when 3 appeared?</p>
    <p class="small">When the patient has done this correctly AND you are confident that the patient can reproduce the response, press Yes. If not, try again or try the next method.</p></div>
    <div class="grid3">${btn("n", "No", "secondary")}${btn("r", "Retry", "secondary")}${btn("y", "Yes")}</div>`,
    {
      y: () => { it.method = T.methods[m].key; A.arousal = 4; arousalPassed(); },
      r: () => methodScreen(m),
      n: () => {
        if (m + 1 < T.methods.length) methodScreen(m + 1);
        else { it.method = "none"; coopQuestionIcu(); }
      },
    }, show);
  show();
}
function coopQuestionIcu() {
  yesNo("Arousal test", T.coop, () => { A.coop = 1; arousalEnded("no response method found"); }, () => { A.coop = 0; arousalEnded("no response method found"); });
}

/* Visual pre-test (VisAccActivity) */
function pretestIntro() {
  const show = () => aPage("Vision pre-test", `
    <div class="card"><p>Say to the participant:</p>
    <div class="say">“In a moment a white star will be shown on the screen of the phone. Can you tell me when you see this star appear?”</div>
    <p class="small">Press OK and immediately turn the screen towards the participant, in portrait, at about arm's length. ${canVibrate ? "The device vibrates briefly when the star appears and when it disappears." : "This device cannot vibrate: watch the participant. The star appears 3 seconds after OK and stays for 5 seconds."}</p></div>
    <div class="row">${btn("ok", "OK")}</div>`, { ok: runPretest }, show);
  show();
}
function runPretest() {
  enterFullscreen();
  const on = C.pretestDelayMs, off = on + C.pretestDurationMs;
  A.onInterrupted = pretestIntro;
  runStage({ stars: [[on, off]], vib: [[on, C.pretestVibrationMs], [off, C.pretestVibrationMs]], end: off + C.pretestAfterMs },
    () => {
      yesNo("Vision pre-test", "Did the participant observe the star?",
        () => { A.pretest = "pass"; trialIntro(0); },
        () => { A.pretest = "fail"; const show = () => aPage("Vision pre-test", `<div class="card"><p>The participant did not see the star. The test is finished.</p></div><div class="row">${btn("ok", "OK")}</div>`, { ok: () => endAssessment("failed vision pre-test") }, show); show(); });
    }, pretestIntro);
}

/* Count the Stars (TrialActivity) */
function nonVerbal() { return A.version === "icu" && A.items.method && A.items.method !== "speech"; }
function trialIntro(i) {
  const n = i + 1;
  const extra = [];
  if (i === 0) extra.push("This is the practice trial; it is not scored. It can be repeated, and it can help to count out loud with the participant.");
  if (i === 1) extra.push("Remind the participant to start counting from 0 again.");
  if (i >= 3) extra.push("Small triangles now appear around the star.");
  extra.push("Hold the phone in portrait at about arm's length from the participant's face. Make clear they can count silently. The device signals the end of the trial: then turn the screen away.");
  const show = () => aPage(`Set ${A.set}; Trial ${n}${i === 0 ? " (practice)" : ""}`, `
    <div class="card"><p>Please say to the participant:</p><div class="say">${i >= 3 ? T.distractorInstr : T.ctInstr}</div>
    ${extra.map(x => `<p class="small">${esc(x)}</p>`).join("")}</div>
    <div class="row">${btn("ok", "OK: start trial")}</div>`, { ok: () => runTrial(i) }, show);
  show();
}
function runTrial(i) {
  enterFullscreen();
  const count = C.starCounts[A.set][i];
  const tl = buildTrial(i, count, A.carryGap);
  A.onInterrupted = () => trialInterrupted(i);
  runStage({ stars: tl.stars, dist: tl.dist, vib: [[tl.vibEnd, 0, endOfTrialSignal]], end: tl.end },
    info => {
      A.carryGap = tl.lastGap;
      A.maxTimingErr = Math.max(A.maxTimingErr, info.maxErr);
      A.scale = Math.min(A.scale, info.scale);
      answerScreen(i, "");
    },
    () => trialInterrupted(i));
}
function trialInterrupted(i) {
  A.carryGap = 0;
  const show = () => aPage(`Trial ${i + 1} interrupted`, `<div class="card"><p>The trial was stopped before the end. Run it again from the start.</p></div>
    <div class="row">${btn("again", "Run trial again")}</div>`, { again: () => trialIntro(i) }, show);
  show();
}
function answerScreen(i, typed, err) {
  const opts = A.version === "icu" ? C.icuAnswerOptions[i] : null;
  const card = opts && nonVerbal()
    ? `<div class="note">Read out the possible answers, leaving at least 2 seconds between them: <b>${opts.join(" – ")}</b>. The participant indicates the right one by ${esc(T.methods.find(m => m.key === A.items.method).name)}. ${btn("card", "Show answer card", "secondary")}</div>` : "";
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => btn("k", k, "", k)).join("") + btn("bk", "⌫", "") + btn("k", "0", "", "0") + btn("clr", "C", "");
  const show = () => aPage(`Set ${A.set}; Trial ${i + 1}`, `
    <div class="card"><p>Trial complete: please enter the number of white stars observed by the participant.</p>
    ${card}
    ${err ? `<p class="badmsg">${esc(err)}</p>` : ""}
    <div class="display" id="disp">${esc(typed)}</div>
    <div class="keypad">${keys}</div></div>
    <div class="row">${btn("none", "No answer", "secondary")}${btn("ok", "OK")}</div>`,
    {
      k: d => { if (typed.length < 2) answerScreen(i, typed + d); },
      bk: () => answerScreen(i, typed.slice(0, -1)),
      clr: () => answerScreen(i, ""),
      card: () => showAnswerCard(opts, () => answerScreen(i, typed)),
      ok: () => { if (!typed) return answerScreen(i, typed, "Enter the answer, or press No answer."); scoreTrial(i, Number(typed)); },
      none: () => scoreTrial(i, null),
    }, show);
  show();
}
function showAnswerCard(opts, back) {
  $stage.innerHTML = `<div class="card-options">${opts.map(o => `<div>${o}</div>`).join("")}</div><button class="abort" id="abortBtn">Close</button>`;
  $stage.hidden = false;
  document.getElementById("abortBtn").onclick = () => { $stage.hidden = true; $stage.innerHTML = ""; back(); };
}
function scoreTrial(i, ans) {
  const count = C.starCounts[A.set][i];
  if (A.results[i] !== 0) A.repeats[i] += 1;
  A.answers[i] = ans;
  A.results[i] = ans == null ? 3 : (ans === count ? 1 : 2);
  // Manual: if the participant carried on counting from the practice trial, accept the sum.
  const sum = C.starCounts[A.set][0] + count;
  if (i === 1 && ans === sum && A.results[i] === 2) {
    const show = () => aPage(`Set ${A.set}; Trial 2`, `<div class="card">
      <p>The answer (${ans}) equals the stars in trials 1 and 2 together.</p>
      <p class="small">The manual says: if the participant started counting from the number of stars in the previous trial, accept the answer as correct, and before trial 3 remind them to start counting from 0 each time.</p></div>
      <div class="row">${btn("keep", "Score as wrong", "secondary")}${btn("acc", "Accept as correct")}</div>`,
      { acc: () => { A.results[i] = 1; A.cumulativeAccepted = true; feedback(i); }, keep: () => feedback(i) }, show);
    show();
    return;
  }
  feedback(i);
}
function feedback(i) {
  const count = C.starCounts[A.set][i];
  const r = A.results[i];
  const msg = r === 1 ? `<p class="okmsg">Participant's answer was correct!</p>`
    : r === 2 ? `<p class="badmsg">Participant's answer was wrong.</p><p>A total of ${count} white stars were shown.</p>`
      : `<p class="badmsg">No answer given.</p>`;
  const twoWrong = i >= 2 && r > 1 && A.results[i - 1] > 1;   // practice trial excluded, as in the app
  const last = i === A.results.length - 1;
  let body, h;
  if (twoWrong) {
    body = `${msg}<p>Two incorrect answers in a row: the test is finished.</p>`;
    h = { ok: () => endAssessment("two consecutive errors") };
  } else if (last) {
    body = `${msg}<p>Last trial reached.</p>`;
    h = { ok: () => endAssessment("completed") };
  }
  const reminder = i === 1 && A.cumulativeAccepted ? `<div class="say">“That's good, but remember to start counting from 0 again each time. OK?”</div>` : "";
  const practiceHelp = i === 0 && r !== 1 ? `<div class="say">“That's not quite right. Let's try it again. This time I will count with you to help you.”</div><p class="small">If the participant still does not understand after two attempts, carry on with trial 2.</p>` : "";
  const show = () => {
    if (body) aPage(`Set ${A.set}; Trial ${i + 1}`, `<div class="card">${body}</div><div class="row">${btn("ok", "OK")}</div>`, h, show);
    else aPage(`Set ${A.set}; Trial ${i + 1}`, `<div class="card">${msg}${practiceHelp}${reminder}<p>Move on to the next trial?</p></div>
      <div class="grid2">${btn("rep", "Repeat trial", "secondary")}${btn("next", "Next trial")}</div>`,
      { next: () => trialIntro(i + 1), rep: () => trialIntro(i) }, show);
  };
  A.attentionDone = true;
  show();
}

/* End of an assessment */
function attentionScore(s) { return s.results.slice(1).filter(r => r === 1).length; }
function endAssessment(reason) {
  exitFullscreen();
  keepAwake(false);
  A.ended = reason;
  A.endedAt = Date.now();
  const att = attentionScore(A);
  const total = A.arousal + att;
  const secs = Math.round((A.endedAt - A.startedAt) / 1000);
  const label = A.coop === 0 ? `<p class="badmsg">The patient was not willing to co-operate.</p>` : "";
  const pre = A.pretest === "fail" ? `<p class="badmsg">Vision pre-test not passed: attention was not tested.</p>` : "";
  const saved = A.participant ? "" : `<div class="note">No participant was selected: this result will not be saved.</div>`;
  const show = () => page("Assessment finished", `
    <div class="card">
      <p>Participant's score was:</p>
      <table class="res">
        <tr><td>Arousal test</td><td><b>${A.arousal}/${C.arousalMax}</b></td></tr>
        <tr><td>Counting test</td><td><b>${att}/${C.attentionMax}</b></td></tr>
        <tr><td>Total</td><td class="score">${total}/10</td></tr>
      </table>
      ${label}${pre}
      <p class="muted small">The assessment took ${Math.floor(secs / 60)} min ${secs % 60} s. Ended: ${esc(reason)}.</p>
    </div>
    ${saved}
    ${A.participant ? `<div class="card"><label for="notes">Notes (optional, no identifying information)</label><textarea id="notes" rows="3" maxlength="300"></textarea></div>` : ""}
    <div class="row">${btn("save", A.participant ? "Save and finish" : "Finish")}</div>`,
    {
      save: () => {
        if (A.participant) {
          const el = document.getElementById("notes");
          A.notes = el ? el.value.trim() : "";
          saveSession(A, total, att, secs);
        }
        A = null;
        showMenu();
      },
    });
  show();
}
function saveSession(a, total, att, secs) {
  const list = sessions();
  const n = list.filter(s => s.participant === a.participant).length + 1;
  list.push({
    participant: a.participant, tester: a.tester, no: n,
    startedAt: a.startedAt, endedAt: a.endedAt, durationS: secs,
    test: a.version === "icu" ? "DelApp-ICU" : "DelApp", set: a.set,
    total, arousal: a.arousal, attention: att,
    items: a.items, coop: a.coop, labels: a.labels, pretest: a.pretest,
    attentionDone: a.attentionDone, results: a.results, answers: a.answers,
    counts: C.starCounts[a.set], repeats: a.repeats, cumulativeAccepted: a.cumulativeAccepted,
    ended: a.ended, notes: a.notes,
    pxPerMm: settings.pxPerMm, calibrated: settings.calibrated, scale: +a.scale.toFixed(3),
    maxTimingErrMs: a.maxTimingErr, screen: `${window.innerWidth}x${window.innerHeight}`,
    appVersion: APP_VERSION, sourceApp: C.sourceApp,
  });
  store.set(K.sessions, list);
}

/* ------------------------------------------------------------------ results */
function showResults(code) {
  code = code || currentCode();
  const all = participants();
  if (!code) {
    page("Results", `<div class="card"><p>Select a participant to view their results.</p>
      <div class="stack">${all.length ? all.map(p => btn("p", esc(p.code), "secondary", p.code)).join("") : '<p class="muted">No participants on this device.</p>'}</div></div>`,
      { p: c => showResults(c) }, { back: showMenu });
    return;
  }
  const list = sessions().filter(s => s.participant === code);
  const chart = list.length ? resultsChart(list) : "";
  const rows = list.slice().reverse().map(s => {
    const res = s.results.map((r, k) => `<tr><td>Trial ${k + 1}${k === 0 ? " (practice)" : ""}</td><td>${s.counts[k]}</td><td>${s.answers[k] == null ? (r === 3 ? "no answer" : "-") : s.answers[k]}</td><td>${["not done", "correct", "wrong", "no answer"][r]}${s.repeats[k] ? ` (repeated ${s.repeats[k]}×)` : ""}</td></tr>`).join("");
    const it = s.items;
    const yn = v => (v == null ? "-" : v ? "yes" : "no");
    return `<details class="card"><summary><b>${fmtDate(s.startedAt)}</b> · ${s.test} · Set ${s.set} · <b>${s.total}/10</b></summary>
      <p class="small">Arousal ${s.arousal}/4 · Counting ${s.attention}/6 · ${Math.floor(s.durationS / 60)} min ${s.durationS % 60} s · ended: ${esc(s.ended)}${s.tester ? " · tester " + esc(s.tester) : ""}</p>
      <p class="small">Eyes open >10 s: ${yn(it.q1)} · briefly: ${yn(it.q2)}${s.test === "DelApp" ? ` · name/command: ${yn(it.q3)}` : ""} · follows object: ${yn(it.q4)}${s.test === "DelApp-ICU" ? ` · intubated: ${yn(it.intubated)} · response: ${esc(it.method || "-")}` : ` · vision pre-test: ${esc(s.pretest || "-")}`}${s.coop === 0 ? " · not willing to co-operate" : ""}</p>
      ${s.attentionDone ? `<table class="res"><tr><th>Trial</th><th>Stars</th><th>Answer</th><th>Result</th></tr>${res}</table>` : ""}
      ${s.notes ? `<p class="small">Notes: ${esc(s.notes)}</p>` : ""}</details>`;
  }).join("");
  page("Results", `
    <div class="card"><div class="muted">Participant</div><div class="score" style="font-size:22px">${esc(code)}</div></div>
    ${list.length ? `<div class="card"><h2>Total score per assessment</h2>${chart}</div>${rows}` : '<div class="card"><p>There are no recorded results for this participant.</p></div>'}`,
    {}, { back: showMenu });
}
function resultsChart(list) {
  // One bar per assessment: total score out of 10, value printed above each bar.
  const bw = 34, gap = 14, h = 160, top = 22, left = 26, n = list.length;
  const w = left + n * (bw + gap) + gap;
  const y = v => top + h - (v / 10) * h;
  let s = `<div class="chart"><svg width="${w}" height="${top + h + 46}" role="img" aria-label="Total DelApp score per assessment">`;
  [0, 5, 10].forEach(v => { s += `<line x1="${left}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="#d5dbe1"/><text x="${left - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5b6672">${v}</text>`; });
  list.forEach((r, k) => {
    const x = left + gap + k * (bw + gap);
    const bh = Math.max(0, h - (y(r.total) - top));
    s += `<rect x="${x}" y="${y(r.total)}" width="${bw}" height="${bh}" rx="4" fill="#1f3b57"><title>${fmtDate(r.startedAt)}: ${r.total}/10</title></rect>`;
    s += `<text x="${x + bw / 2}" y="${y(r.total) - 5}" font-size="12" text-anchor="middle" fill="#1b2430">${r.total}</text>`;
    const d = new Date(r.startedAt);
    s += `<text x="${x + bw / 2}" y="${top + h + 15}" font-size="11" text-anchor="middle" fill="#5b6672">${d.getDate()}/${d.getMonth() + 1}</text>`;
    s += `<text x="${x + bw / 2}" y="${top + h + 29}" font-size="10" text-anchor="middle" fill="#5b6672">${r.test === "DelApp-ICU" ? "ICU" : "Ward"} S${r.set}</text>`;
  });
  return s + "</svg></div>";
}

/* ------------------------------------------------------------------ export */
function csvFor(list) {
  const head = ["participant_code", "tester_code", "assessment_no", "date", "time", "test", "set", "total_score", "arousal_score", "counting_score",
    "q1_eyes_open_over_10s", "q2_eyes_open_briefly", "q3_name_or_command", "q4_follows_object", "icu_intubated", "icu_response_method", "icu_methods_tried",
    "willing_to_cooperate", "was_awake_and_restless", "was_drowsy_or_sleepy", "was_on_sedative_medication", "vision_pretest",
    ...[1, 2, 3, 4, 5, 6, 7].flatMap(k => [`trial${k}_stars`, `trial${k}_answer`, `trial${k}_result`, `trial${k}_repeats`]),
    "trial2_cumulative_count_accepted", "ended", "duration_s", "notes", "screen_css_px", "px_per_mm", "screen_calibrated", "display_scale", "max_timing_error_ms", "app_version", "source_app"];
  const q = v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = list.map(s => {
    const d = new Date(s.startedAt);
    const p = n => String(n).padStart(2, "0");
    const it = s.items;
    return [s.participant, s.tester, s.no, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`, s.test, s.set,
      s.total, s.arousal, s.attention, it.q1, it.q2, it.q3, it.q4, it.intubated, it.method, (it.methodsTried || []).join(" "),
      s.coop, s.labels[0], s.labels[1], s.labels[2], s.pretest,
      ...[0, 1, 2, 3, 4, 5, 6].flatMap(k => [s.counts[k], s.answers[k], s.results[k], s.repeats[k]]),
      s.cumulativeAccepted ? 1 : 0, s.ended, s.durationS, s.notes, s.screen, s.pxPerMm, s.calibrated ? 1 : 0, s.scale, s.maxTimingErrMs, s.appVersion, s.sourceApp].map(q).join(",");
  });
  return [head.join(","), ...rows].join("\r\n") + "\r\n";
}
function showExport(msg) {
  const cur = currentCode();
  page("Export results", `
    ${msg ? `<div class="note">${esc(msg)}</div>` : ""}
    <div class="card">
      <p>Results are exported as a CSV file (opens in Excel, R, SPSS). Each row is one assessment. Trial results use the original app's codes: 0 = not attempted, 1 = correct, 2 = wrong, 3 = no answer.</p>
      <p class="small">On a phone or tablet you can usually choose where to send the file (email, Files, a cloud drive); elsewhere it is downloaded.</p>
    </div>
    <div class="stack">
      ${btn("one", cur ? `Export participant ${esc(cur)}` : "Export current participant", "", "")}
      ${btn("all", "Export all participants", "secondary")}
    </div>`,
    {
      one: () => { if (!cur) return showExport("No participant is selected."); confirmExport(sessions().filter(s => s.participant === cur), `DelApp_results_${cur}.csv`); },
      all: () => confirmExport(sessions(), "DelApp_results_all.csv"),
    }, { back: showMenu });
}
function confirmExport(list, name) {
  if (!list.length) return showExport("There are no results to export.");
  page("Export results", `<div class="card"><p>On continuing with the export you confirm that doing so conforms to local data protection regulations.</p><p>Continue?</p></div>
    <div class="row">${btn("no", "Cancel", "secondary")}${btn("yes", "Yes, export")}</div>`,
    { no: () => showExport(), yes: () => doExport(list, name) });
}
async function doExport(list, name) {
  const text = csvFor(list);
  const blob = new Blob([text], { type: "text/csv" });
  try {
    const file = new File([blob], name, { type: "text/csv" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return showExport(`${list.length} assessment(s) exported.`);
    }
  } catch (e) {
    if (e && e.name === "AbortError") return showExport("Export cancelled.");
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  showExport(`${list.length} assessment(s) exported as ${name}.`);
}

/* ------------------------------------------------------------------ settings */
function showSettings(msg) {
  const cardW = 53.98, cardH = 85.6; // bank card held upright (ISO/IEC 7810 ID-1), mm
  const px = settings.pxPerMm;
  page("Settings", `
    ${msg ? `<div class="note">${esc(msg)}</div>` : ""}
    <div class="card">
      <h2>Screen calibration</h2>
      <p class="small">Hold a bank card upright (or any card of that size) against the screen and move the slider until the blue box is exactly the size of the card. This makes the star the same physical size as in the original app (about 4.6 cm across). Calibrate once on each device.</p>
      <input type="range" id="cal" min="2" max="12" step="0.01" value="${px}">
      <div class="row" style="margin-top:10px">${btn("savecal", "Save calibration")}</div>
      <div class="cal-wrap"><div class="cal-card" id="calbox" style="width:${cardW * px}px;height:${cardH * px}px"></div></div>
      <p class="muted small">Status: ${settings.calibrated ? "calibrated" : "not calibrated (estimated)"} · ${px.toFixed(2)} screen pixels per mm</p>
    </div>
    <div class="card">
      <h2>Check the display</h2>
      <p class="small">Shows the star with four triangles for 4 seconds, as on trials 6 and 7.</p>
      ${btn("preview", "Show preview", "secondary")}
    </div>
    <div class="card">
      <h2>Signals</h2>
      <p class="small">${canVibrate ? "This device can vibrate: it signals the end of each trial and the vision pre-test like the original app." : "This device cannot vibrate (iPhones and iPads do not allow it in web apps). The end of each trial is signalled by a short tone instead; keep the sound on. During the vision pre-test and the ICU number test there is no signal, so watch the participant."}</p>
    </div>
    <div class="card">
      <h2>Data on this device</h2>
      <p class="small">${participants().length} participant(s), ${sessions().length} assessment(s). ${store.persistent ? "" : "Storage is not available here, so nothing is kept after closing."}</p>
      ${btn("wipe", "Delete all data…", "danger")}
    </div>`,
    {
      savecal: () => {
        settings.pxPerMm = Number(document.getElementById("cal").value);
        settings.calibrated = true; saveSettings(); showSettings("Calibration saved.");
      },
      preview: () => {
        settings.pxPerMm = Number(document.getElementById("cal").value);
        enterFullscreen();
        runStage({ stars: [[300, 4300]], dist: [[[300, 4300, false]], [[300, 4300, true]], [[300, 4300, false]], [[300, 4300, true]]], end: 4600 },
          () => { exitFullscreen(); settings.pxPerMm = store.get(K.settings, {}).pxPerMm || settings.pxPerMm; showSettings(); },
          () => { exitFullscreen(); showSettings(); });
      },
      wipe: () => confirmPage("Delete all participants and results from this device? This cannot be undone. Export the results first if you need them.", "Delete everything", () => {
        store.del(K.participants); store.del(K.sessions); store.del(K.current); showSettings("All data deleted.");
      }, () => showSettings()),
    }, { back: showMenu });
  const r = document.getElementById("cal"), box = document.getElementById("calbox");
  r.addEventListener("input", () => { const v = Number(r.value); box.style.width = cardW * v + "px"; box.style.height = cardH * v + "px"; });
}

/* ------------------------------------------------------------- information */
function showInstructions() {
  page("Instructions", `
    <div class="card">
      <h2>What the DelApp measures</h2>
      <p>The DelApp assesses arousal and sustained visual attention, the core deficit in delirium. It starts with a brief 4-point arousal assessment. Patients scoring 3 or 4 go on to “Count the Stars”: counting large white stars appearing one at a time. On later trials the gaps between stars get longer and small triangles appear as distractors.</p>
      <p>Total score 0-10: arousal (0-4) plus counting (0-6, trials 2-7; trial 1 is practice). Lower scores mean worse attention. The task ends after two consecutive wrong (or no) answers. It usually takes less than 5 minutes.</p>
    </div>
    <div class="card">
      <h2>Before you start</h2>
      <ul class="small">
        <li>Calibrate the screen once on each device (Settings).</li>
        <li>Make sure the participant wears their glasses or hearing aids if they normally do.</li>
        <li>Reduce distractions where possible, for example by closing the bed curtains.</li>
        <li>Charge the device, turn the sound on (needed on iPhone and iPad), and switch off notifications or use Do Not Disturb.</li>
        <li>On a phone or tablet, add the app to the home screen: it then opens full screen and works without a connection.</li>
      </ul>
    </div>
    <div class="card">
      <h2>During the assessment</h2>
      <ul class="small">
        <li>Choose Set 1 for a first assessment and sets 2-5 for repeat assessments.</li>
        <li>Do not show the screen to the participant during the arousal questions.</li>
        <li>For each trial, hold the device in portrait at about arm's length from the participant's face. Turn it away when the trial-end signal comes, ask “How many stars did you see?” and enter the answer.</li>
        <li>Do not tell the participant whether answers are right; encourage them regardless (“Well done”).</li>
        <li>If the participant carries on counting from the practice trial, accept the sum on trial 2 and remind them to start from 0.</li>
        <li>DelApp-ICU: if the patient cannot speak, the app helps find a response method (nod, tongue, thumbs up, hand squeeze). Read out the answer options after each trial.</li>
        <li>If the page is hidden during a trial (screen lock, another app), the trial is stopped and has to be run again.</li>
      </ul>
    </div>
    <p class="muted small">Based on the DelApp User Manual v1.4 (University of Edinburgh and Medical Devices Unit, NHS Greater Glasgow and Clyde, 2016).</p>`,
    {}, { back: showMenu });
}
function showAbout() {
  page("About", `
    <div class="card">
      <h2>DelApp, web version</h2>
      <p class="small">Version ${esc(APP_VERSION)}. A browser version of the Edinburgh Delirium Assessment Application (DelApp), for research. The test reproduces the timings, star sequences, distractors, arousal assessment and scoring of the Android app (${esc(C.sourceApp)}); all test parameters are listed in config.js.</p>
      <p class="small">The original app was developed by the University of Edinburgh's Department of Geriatric Medicine and the Medical Devices Unit, NHS Greater Glasgow and Clyde, building on the Edinburgh Delirium Test Box.</p>
      <p class="small"><b>For research use only. Not a medical device. Not for clinical decisions.</b> This web version has not itself been validated; differences in screens and browsers may affect timing and appearance. Each saved assessment records the screen size, calibration and the largest timing delay measured, so these can be checked.</p>
    </div>
    <div class="card">
      <h2>References</h2>
      <ol class="small">
        <li>Brown LJ, Fordyce C, Zaghdani H, et al. Detecting deficits of sustained visual attention in delirium. J Neurol Neurosurg Psychiatry 2011;82:1334-40.</li>
        <li>Tieges Z, McGrath A, Hall RJ, MacLullich AM. Abnormal level of arousal as a predictor of delirium and inattention: an exploratory study. Am J Geriatr Psychiatry 2013;21:1244-53.</li>
        <li>Tieges Z, Brown LJ, MacLullich AM. Objective assessment of attention in delirium: a narrative review. Int J Geriatr Psychiatry 2014.</li>
        <li>Tieges Z, Stíobhairt A, Scott K, et al. Development of a smartphone application for the objective detection of attentional deficits in delirium. Int Psychogeriatr 2015.</li>
      </ol>
    </div>`,
    {}, { back: showMenu });
}

/* ------------------------------------------------------------------ start */
window.addEventListener("beforeunload", e => { if (A) { e.preventDefault(); e.returnValue = ""; } });
showDisclaimer();
