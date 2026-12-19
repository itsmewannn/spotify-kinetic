(() => {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const screenRole = params.get("screen") === "secondary" ? "secondary" : "main";
  const autoDemo = params.get("demo") === "true";
  const isNativeFlag = params.get("native") === "1";

  document.body.dataset.screen = screenRole;
  if (isNativeFlag || Boolean(window.pywebview)) {
    document.body.classList.add("is-desktop-app");
  }
  window.addEventListener("pywebviewready", () => {
    document.body.classList.add("is-desktop-app");
  });

  const hasGsap = () => typeof window.gsap !== "undefined";
  const sceneRegistry = window.KINETIC_SCENES || {};

  const state = {
    connected: false,
    mode: "live",
    status: "standby",
    track: null,
    duration: 0,
    lyrics: { status: "none", lines: [], plain_lyrics: null },
    vibe: { profile: "hype", label: "HYPE / KINETIC", avg_wps: 2.2, speed_scale: 1.0, dominant_theme: null },
    forcedScene: null,

    clockAnchorPos: 0,
    clockAnchorPerf: performance.now(),
    hasClockAnchor: false,

    activeStage: "standby",
    leavingCleanupTimer: null,
    transitionCounter: 0,

    activeLineIndex: -1,
    activeWordIndex: -1,
    lastLineText: "",

    ambientTweens: [],
    loopTweens: [],
    loadingTween: null,

    lastHudTimeStr: "",
    peerLastSeen: 0,
    autoDemoSent: false,
  };

  const stages = {
    standby: document.getElementById("stage-standby"),
    loading: document.getElementById("stage-loading"),
    ambient: document.getElementById("stage-ambient"),
  };

  // Mount all 19 dynamic kinetic scenes cleanly
  const dynRoot = document.getElementById("dynamic-stages");
  Object.keys(sceneRegistry).forEach((name) => {
    const sec = document.createElement("section");
    sec.id = `stage-${name}`;
    sec.className = "stage";
    sec.setAttribute("aria-label", name);
    sceneRegistry[name].mount(sec);
    dynRoot.appendChild(sec);
    stages[name] = sec;
  });

  const els = {
    standbyChannel: document.getElementById("standby-channel"),
    standbyStatusLabel: document.getElementById("standby-status-label"),
    standbyDemoBtn: document.getElementById("standby-demo-btn"),
    standbyScreenBtn: document.getElementById("standby-screen-btn"),
    loadingTitle: document.getElementById("loading-track-title"),
    loadingArtist: document.getElementById("loading-track-artist"),
    loadingDots: document.querySelectorAll(".l-dot"),
    ambientStatusBadge: document.getElementById("ambient-status-badge"),
    ambientTitle: document.getElementById("ambient-title"),
    ambientArtist: document.getElementById("ambient-artist"),
    ambientAlbum: document.getElementById("ambient-album"),
    ambientProgressFill: document.getElementById("ambient-progress-fill"),
    ambientTime: document.getElementById("ambient-time"),
    ambientPlainText: document.getElementById("ambient-plain-text"),
    hudBar: document.getElementById("hud-bar"),
    hudConnDot: document.getElementById("hud-conn-dot"),
    hudTrackTitle: document.getElementById("hud-track-title"),
    hudVibeChip: document.getElementById("hud-vibe-chip"),
    hudTime: document.getElementById("hud-time"),
    btnDemoToggle: document.getElementById("btn-demo-toggle"),
    btnSecondaryLaunch: document.getElementById("btn-secondary-launch"),
    hudPeerDot: document.getElementById("hud-peer-dot"),
    btnFullscreen: document.getElementById("btn-fullscreen"),
    btnMediaPrev: document.getElementById("btn-media-prev"),
    btnMediaPlayPause: document.getElementById("btn-media-playpause"),
    btnMediaNext: document.getElementById("btn-media-next"),
    btnDismiss: document.getElementById("btn-dismiss"),
    secHudBadge: document.getElementById("sec-hud-badge"),
    secConnDot: document.getElementById("sec-conn-dot"),
    btnSecFullscreen: document.getElementById("btn-sec-fullscreen"),
  };

  if (els.standbyChannel) {
    els.standbyChannel.textContent =
      screenRole === "secondary" ? "CH.02 / SECONDARY" : "CH.01 / PRIMARY";
  }

  // Dynamic fitText() — guarantees zero clipping or mid-word breaks across all 19 modes
  function fitText(el, maxWidthPx, maxHeightPx = null, maxFontPx = null, minFontPx = 18) {
    if (!el || !el.textContent) return;
    const targetW = Math.max(80, maxWidthPx || window.innerWidth * 0.88);
    const maxFs = maxFontPx || Math.min(260, window.innerWidth * 0.19);
    el.style.whiteSpace = "nowrap";
    el.style.wordBreak = "normal";
    el.style.overflowWrap = "normal";
    el.style.fontSize = `${Math.round(maxFs)}px`;

    let w = el.scrollWidth || el.getBoundingClientRect().width;
    let fs = maxFs;
    if (w > targetW && w > 0) {
      fs = Math.max(minFontPx, (fs * targetW) / w);
      el.style.fontSize = `${fs.toFixed(1)}px`;
    }
    if (maxHeightPx && maxHeightPx > 24) {
      const h = el.scrollHeight || el.getBoundingClientRect().height;
      if (h > maxHeightPx && h > 0) {
        fs = Math.max(minFontPx, (fs * maxHeightPx) / h);
        el.style.fontSize = `${fs.toFixed(1)}px`;
      }
    }
    w = el.scrollWidth || 0;
    if (w > targetW && w > 0) {
      fs = Math.max(minFontPx, ((fs * targetW) / w) * 0.96);
      el.style.fontSize = `${fs.toFixed(1)}px`;
    }
  }

  function clearTweens(list) {
    list.forEach((tw) => {
      try { tw.kill(); } catch (_) {}
    });
    list.length = 0;
  }

  const LIGHT_STAGES = new Set(["book", "broadsheet", "receipt", "keycap", "elastic", "redact", "stamp", "grid"]);
  const fx = window.KineticFX ? new window.KineticFX(document.getElementById("fx-canvas")) : null;

  function getSceneCtx(sceneName) {
    return {
      stage: stages[sceneName],
      screenRole,
      track: state.track,
      vibe: state.vibe ? state.vibe.profile : "hype",
      speedScale: state.vibe ? (state.vibe.speed_scale || 1.0) : 1.0,
      gsap: window.gsap,
      fitText,
      trackAmbient: (tw) => state.ambientTweens.push(tw),
      trackLoop: (tw) => state.loopTweens.push(tw),
    };
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const mod = sceneRegistry[state.activeStage];
      if (mod && mod.onRefit) mod.onRefit(getSceneCtx(state.activeStage));
    }, 90);
  });

  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
  }

  // BroadcastChannel peer indicator
  if ("BroadcastChannel" in window) {
    try {
      const bc = new BroadcastChannel("kinetic-lyric-sync");
      bc.onmessage = (e) => {
        if (e.data && e.data.role !== screenRole) {
          state.peerLastSeen = performance.now();
          els.hudPeerDot?.classList.add("is-connected");
        }
      };
      setInterval(() => {
        try { bc.postMessage({ type: "heartbeat", role: screenRole }); } catch (_) {}
        els.hudPeerDot?.classList.toggle("is-connected", performance.now() - state.peerLastSeen < 4000);
      }, 1500);
    } catch (_) {}
  }

  // WebSocket bridge
  let ws = null;
  let reconnectDelay = 1000;
  let reconnectTimer = null;

  function sendCommand(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  }

  function connectWebSocket() {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    } catch (_) {
      scheduleReconnect();
      return;
    }
    ws.onopen = () => {
      state.connected = true;
      reconnectDelay = 1000;
      updateHudMeta();
      if (autoDemo && !state.autoDemoSent && screenRole === "main") {
        state.autoDemoSent = true;
        sendCommand({ type: "set_demo", enabled: true, with_loading: false });
      }
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.type === "state") handleFullState(msg);
      else if (msg.type === "sync") handleSyncPulse(msg);
    };
    ws.onclose = () => {
      state.connected = false;
      updateHudMeta();
      scheduleReconnect();
    };
    ws.onerror = () => {};
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      reconnectDelay = Math.min(5000, reconnectDelay * 1.6);
      connectWebSocket();
    }, reconnectDelay);
  }

  function getEstimatedPosition(nowPerf = performance.now()) {
    if (!state.hasClockAnchor) return 0;
    let pos = state.clockAnchorPos;
    if (state.status === "playing") pos += (nowPerf - state.clockAnchorPerf) / 1000;
    if (state.duration > 0) {
      pos = state.mode === "demo"
        ? ((pos % state.duration) + state.duration) % state.duration
        : Math.max(0, Math.min(state.duration, pos));
    }
    return Math.max(0, pos);
  }

  function setClockAnchor(pos, nowPerf = performance.now()) {
    state.clockAnchorPos = Math.max(0, Number(pos) || 0);
    state.clockAnchorPerf = nowPerf;
    state.hasClockAnchor = true;
  }

  function handleFullState(msg) {
    const prevId = state.track ? state.track.id : null;
    const nextId = msg.track ? msg.track.id : null;
    const prevStatus = state.status;
    const prevMode = state.mode;
    state.mode = msg.mode || "live";
    state.status = msg.status || "standby";
    state.track = msg.track || null;
    state.duration = Number(msg.duration) || 0;
    state.lyrics = msg.lyrics || { status: "none", lines: [], plain_lyrics: null };
    state.vibe = msg.vibe || state.lyrics.vibe || { profile: "chill", label: "CHILL / LATE-NIGHT", avg_wps: 2.0, speed_scale: 1.1 };
    document.body.dataset.vibe = state.vibe.profile || "chill";
    state.forcedScene = msg.forced_scene || null;
    setClockAnchor(msg.position || 0, performance.now());
    if (prevId !== nextId || prevMode !== state.mode || prevStatus !== state.status) {
      state.activeLineIndex = -1;
      state.activeWordIndex = -1;
      state.lastLineText = "";
    }
    updateAmbientMeta();
    updateHudMeta();
  }

  function handleSyncPulse(msg) {
    const nowPerf = performance.now();
    const prevStatus = state.status;
    const incomingStatus = msg.status || "standby";
    const incomingPos = Number(msg.position) || 0;
    const incomingTrackId = msg.track_id || null;
    const currentTrackId = state.track ? state.track.id : null;
    state.mode = msg.mode || state.mode;
    state.status = incomingStatus;
    state.duration = Number(msg.duration) || state.duration;
    state.forcedScene = msg.forced_scene || null;

    let drift = Math.abs(incomingPos - getEstimatedPosition(nowPerf));
    if (state.mode === "demo" && state.duration > 0) drift = Math.min(drift, state.duration - drift);
    if (!state.hasClockAnchor || prevStatus !== incomingStatus || incomingTrackId !== currentTrackId || drift > 0.35) {
      setClockAnchor(incomingPos, nowPerf);
    }
    if (prevStatus !== incomingStatus) updateHudMeta();
  }

  function updateAmbientMeta() {
    if (!state.track) return;
    els.ambientTitle.textContent = state.track.title || "UNKNOWN TRACK";
    els.ambientArtist.textContent = state.track.artist || "UNKNOWN ARTIST";
    els.ambientAlbum.textContent = state.track.album || "";
    const plain = state.lyrics?.plain_lyrics;
    if (state.lyrics.status === "plain" && plain) {
      els.ambientStatusBadge.textContent = "PLAIN LYRICS / UNSYNCED";
      els.ambientPlainText.textContent = plain;
    } else {
      els.ambientStatusBadge.textContent = "NO SYNCED LYRICS";
      els.ambientPlainText.textContent = "No time-synced lyrics matched on LRCLIB for this track. Displaying ambient typographic poster until the next song begins.";
    }
    els.loadingTitle.textContent = (state.track.title || "FETCHING LYRICS").toUpperCase();
    els.loadingArtist.textContent = (state.track.artist || "LRCLIB SYNC").toUpperCase();
  }

  function updateHudMeta() {
    const isDemo = state.connected && state.mode === "demo";
    els.hudConnDot.classList.toggle("is-online", state.connected && !isDemo);
    els.hudConnDot.classList.toggle("is-demo", isDemo);
    els.secConnDot.classList.toggle("is-online", state.connected && !isDemo);
    els.secConnDot.classList.toggle("is-demo", isDemo);
    els.hudTrackTitle.textContent = state.track
      ? (state.mode === "demo" ? `[DEMO] ${state.track.title}` : `${state.track.title} — ${state.track.artist}`)
      : (state.connected ? "STANDBY" : "RECONNECTING");
    els.btnDemoToggle.classList.toggle("is-active", state.mode === "demo");
    els.btnDemoToggle.textContent = state.mode === "demo" ? "EXIT DEMO" : "DEMO";
    els.btnMediaPlayPause?.classList.toggle("is-playing", state.status === "playing");
    if (els.hudVibeChip && state.vibe) {
      els.hudVibeChip.textContent = `VIBE: ${state.vibe.label || state.vibe.profile.toUpperCase()}`;
    }
    if (els.standbyStatusLabel) {
      els.standbyStatusLabel.textContent = state.connected ? "WAITING FOR SPOTIFY DESKTOP" : "CONNECTING TO LOCAL BRIDGE";
    }
  }

  // 6 diverse snappy GSAP stage transitions
  function cleanupLeaving() {
    if (state.leavingCleanupTimer) {
      clearTimeout(state.leavingCleanupTimer);
      state.leavingCleanupTimer = null;
    }
    Object.keys(stages).forEach((name) => {
      if (name !== state.activeStage) {
        const el = stages[name];
        el.classList.remove("is-leaving");
        if (hasGsap()) gsap.killTweensOf(el);
        el.style.transform = "";
        el.style.clipPath = "";
        el.style.filter = "";
      }
    });
  }

  function transitionToStage(stageName) {
    if (state.activeStage === stageName) return;
    const prevName = state.activeStage;
    const prevStage = stages[prevName];
    const nextStage = stages[stageName];
    if (!nextStage) return;

    cleanupLeaving();
    clearTweens(state.ambientTweens);
    clearTweens(state.loopTweens);
    if (prevName === "loading" && state.loadingTween) {
      state.loadingTween.kill();
      state.loadingTween = null;
    }

    state.activeStage = stageName;
    document.body.dataset.stage = stageName;

    if (prevStage && hasGsap() && stageName !== "loading" && stageName !== "standby") {
      prevStage.classList.remove("is-active");
      prevStage.classList.add("is-leaving");
      nextStage.classList.add("is-active");
      const vibeProfile = state.vibe?.profile || "hype";

      const finish = () => {
        prevStage.classList.remove("is-leaving");
        gsap.set(prevStage, { clearProps: "transform,clipPath,filter,opacity" });
        gsap.set(nextStage, { clearProps: "clipPath,filter,opacity" });
      };

      gsap.killTweensOf([prevStage, nextStage]);
      if (vibeProfile === "sad") {
        // Poetic slow cross-dissolve — no harsh strobe or whip-pans
        gsap.to(prevStage, { opacity: 0, duration: 0.65, ease: "power2.inOut" });
        gsap.fromTo(nextStage, { opacity: 0, scale: 1.03 }, { opacity: 1, scale: 1, duration: 0.68, ease: "power2.inOut", onComplete: finish });
      } else if (vibeProfile === "chill") {
        // Smooth editorial wipe / glide
        const cMode = state.transitionCounter % 2;
        state.transitionCounter += 1;
        if (cMode === 0) {
          gsap.fromTo(nextStage, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.44, ease: "power3.out", onComplete: finish });
        } else {
          gsap.to(prevStage, { opacity: 0, duration: 0.42, ease: "power2.out" });
          gsap.fromTo(nextStage, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.44, ease: "power3.out", onComplete: finish });
        }
      } else {
        // Hype / Kinetic: 6 snappy razor-sharp cuts
        const mode = state.transitionCounter % 6;
        state.transitionCounter += 1;
        if (mode === 0) {
          gsap.fromTo(nextStage, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.26, ease: "expo.out", onComplete: finish });
        } else if (mode === 1) {
          gsap.to(prevStage, { xPercent: -24, duration: 0.26, ease: "expo.out" });
          gsap.fromTo(nextStage, { xPercent: 100 }, { xPercent: 0, duration: 0.26, ease: "expo.out", onComplete: finish });
        } else if (mode === 2) {
          gsap.fromTo(nextStage, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.26, ease: "expo.out", onComplete: finish });
        } else if (mode === 3) {
          gsap.fromTo(nextStage, { clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(82% at 50% 50%)", duration: 0.3, ease: "expo.out", onComplete: finish });
        } else if (mode === 4) {
          gsap.fromTo(nextStage, { scale: 1.2, clipPath: "inset(4% 4% 4% 4%)" }, { scale: 1, clipPath: "inset(0% 0% 0% 0%)", duration: 0.24, ease: "expo.out", onComplete: finish });
        } else {
          gsap.fromTo(nextStage, { filter: "invert(1)" }, { filter: "invert(0)", duration: 0.13, ease: "steps(2)", onComplete: finish });
        }
      }
      state.leavingCleanupTimer = setTimeout(finish, vibeProfile === "sad" ? 780 : 480);
    } else {
      if (prevStage) prevStage.classList.remove("is-active");
      nextStage.classList.add("is-active");
      if (hasGsap()) gsap.set(nextStage, { clearProps: "transform,clipPath,filter,opacity" });
    }

    if (stageName === "loading") {
      if (hasGsap()) {
        state.loadingTween = gsap.timeline({ repeat: -1 })
          .fromTo(els.loadingDots, { opacity: 0.2, scaleY: 0.6 }, { opacity: 1, scaleY: 1, duration: 0.3, stagger: 0.12, ease: "power4.out" })
          .to(els.loadingDots, { opacity: 0.2, scaleY: 0.6, duration: 0.25, stagger: 0.1, ease: "power2.in" });
      }
    } else {
      const mod = sceneRegistry[stageName];
      if (mod && mod.onEnter) mod.onEnter(getSceneCtx(stageName));
    }
  }

  function findActiveLineAndWord(lines, pos) {
    if (!lines || !lines.length) return { lineIdx: -1, wordIdx: -1 };
    let lineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (pos >= lines[i].start && pos < lines[i].end) { lineIdx = i; break; }
    }
    if (lineIdx === -1) {
      lineIdx = pos < lines[0].start ? 0 : lines.length - 1;
      if (pos < lines[0].start) return { lineIdx, wordIdx: 0 };
    }
    const words = lines[lineIdx].words || [];
    let wordIdx = 0;
    for (let j = 0; j < words.length; j++) {
      if (pos >= words[j].start) wordIdx = j;
      else break;
    }
    return { lineIdx, wordIdx };
  }

  function tick(nowPerf) {
    const pos = getEstimatedPosition(nowPerf);
    const timeStr = `${formatTime(pos)} / ${formatTime(state.duration)}`;
    if (timeStr !== state.lastHudTimeStr) {
      state.lastHudTimeStr = timeStr;
      els.hudTime.textContent = timeStr;
      els.ambientTime.textContent = timeStr;
      const mod = sceneRegistry[state.activeStage];
      if (mod && mod.onClock) mod.onClock(getSceneCtx(state.activeStage), formatTime(pos));
    }

    if (state.status === "fetching") {
      transitionToStage("loading");
    } else if (!state.track || state.status === "standby" || state.status === "stopped") {
      transitionToStage("standby");
    } else if (state.lyrics.status !== "synced" || !state.lyrics.lines.length) {
      transitionToStage("ambient");
      const ratio = state.duration > 0 ? Math.min(1, pos / state.duration) : 0;
      els.ambientProgressFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    } else {
      const lines = state.lyrics.lines;
      const { lineIdx, wordIdx } = findActiveLineAndWord(lines, pos);
      const line = lines[lineIdx];
      const scene = sceneRegistry[state.forcedScene || line.scene] ? (state.forcedScene || line.scene) : "single";
      transitionToStage(scene);

      const mod = sceneRegistry[scene];
      const ctx = getSceneCtx(scene);
      if (lineIdx !== state.activeLineIndex || line.text !== state.lastLineText) {
        state.activeLineIndex = lineIdx;
        state.lastLineText = line.text;
        state.activeWordIndex = -1;
        clearTweens(state.loopTweens);
        if (fx) fx.setAsset(line.assetTrigger || null, state.vibe?.profile || "hype", LIGHT_STAGES.has(scene));
        if (mod && mod.onLine) mod.onLine(ctx, line, lineIdx, lines);
      }
      if (wordIdx !== state.activeWordIndex) {
        state.activeWordIndex = wordIdx;
        if (fx) fx.pulse(Boolean(line.words[wordIdx]?.accent));
        if (mod && mod.onWord) mod.onWord(ctx, line, wordIdx);
      }
    }
    if ((state.status === "fetching" || !state.track || state.status === "standby" || state.lyrics.status !== "synced") && fx) {
      fx.setAsset(null, state.vibe?.profile || "chill", false);
    }
    requestAnimationFrame(tick);
  }

  let lastForcedScene = null;
  function watchForcedScene() {
    if (state.forcedScene !== lastForcedScene) {
      lastForcedScene = state.forcedScene;
      state.activeLineIndex = -1;
      state.activeWordIndex = -1;
    }
    requestAnimationFrame(watchForcedScene);
  }

  // Auto-hiding floating pill bar (2.5s mouse idle)
  let hudHideTimer = null;
  let hudHovered = false;
  function showHud() {
    els.hudBar.classList.remove("is-hidden");
    els.secHudBadge.classList.remove("is-hidden");
    clearTimeout(hudHideTimer);
    if (!hudHovered) {
      hudHideTimer = setTimeout(() => {
        if (!hudHovered) {
          els.hudBar.classList.add("is-hidden");
          els.secHudBadge.classList.add("is-hidden");
        }
      }, 2500);
    }
  }
  window.addEventListener("mousemove", showHud, { passive: true });
  window.addEventListener("mousedown", showHud, { passive: true });
  window.addEventListener("keydown", showHud, { passive: true });
  els.hudBar.addEventListener("mouseenter", () => { hudHovered = true; clearTimeout(hudHideTimer); });
  els.hudBar.addEventListener("mouseleave", () => { hudHovered = false; showHud(); });

  const toggleDemo = () => sendCommand({ type: "set_demo", enabled: state.mode !== "demo", with_loading: state.mode !== "demo" });
  const openSecondary = () => window.open(`${window.location.origin}/?screen=secondary`, "KineticLyricSecondary", "width=1280,height=720");
  const toggleFs = () => (!document.fullscreenElement ? document.documentElement.requestFullscreen?.().catch(() => {}) : document.exitFullscreen?.().catch(() => {}));
  const dismiss = () => {
    try { window.pywebview?.api?.dismiss?.(); } catch (_) {}
    sendCommand({ type: "dismiss_window" });
  };
  const sendMedia = (action) => sendCommand({ type: "media_control", action });

  els.btnDemoToggle.addEventListener("click", toggleDemo);
  els.hudVibeChip?.addEventListener("click", () => {
    if (state.mode === "demo") sendCommand({ type: "demo_cycle_vibe" });
  });
  els.standbyDemoBtn?.addEventListener("click", () => sendCommand({ type: "set_demo", enabled: true, with_loading: true }));
  els.btnSecondaryLaunch.addEventListener("click", openSecondary);
  els.standbyScreenBtn?.addEventListener("click", openSecondary);
  els.btnFullscreen.addEventListener("click", toggleFs);
  els.btnSecFullscreen.addEventListener("click", toggleFs);
  els.btnMediaPrev?.addEventListener("click", () => sendMedia("prev_track"));
  els.btnMediaPlayPause?.addEventListener("click", () => sendMedia("play_pause"));
  els.btnMediaNext?.addEventListener("click", () => sendMedia("next_track"));
  els.btnDismiss?.addEventListener("click", dismiss);

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "Escape") { e.preventDefault(); dismiss(); return; }
    const k = e.key.toLowerCase();
    if (k === "d") toggleDemo();
    else if (k === "f") toggleFs();
    else if (k === "2" && screenRole === "main") openSecondary();
    else if (e.code === "Space") { e.preventDefault(); sendMedia("play_pause"); }
    else if (e.key === "ArrowRight") sendMedia("next_track");
    else if (e.key === "ArrowLeft") sendMedia("prev_track");
  });

  window.__KINETIC_APP__ = {
    getState: () => ({
      role: screenRole,
      connected: state.connected,
      mode: state.mode,
      status: state.status,
      stage: state.activeStage,
      vibe: state.vibe,
      fx: fx ? fx.getState() : null,
      scenes: Object.keys(sceneRegistry),
      position: getEstimatedPosition(),
      duration: state.duration,
      gsapLoaded: hasGsap(),
    }),
    sendCommand,
  };

  showHud();
  connectWebSocket();
  requestAnimationFrame(tick);
  requestAnimationFrame(watchForcedScene);
})();
