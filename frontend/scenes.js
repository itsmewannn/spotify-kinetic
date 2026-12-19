/* 19 High-Craft Kinetic Typography Scene Modules */
(() => {
  "use strict";

  const hasGsap = () => typeof window.gsap !== "undefined";
  const q = (root, sel) => root.querySelector(sel);
  const qa = (root, sel) => Array.from(root.querySelectorAll(sel));

  function trackTitle(ctx) {
    return ctx.track ? ctx.track.title : "MIDNIGHT SIGNAL";
  }

  function trackArtist(ctx) {
    return ctx.track ? ctx.track.artist : "KINETIC ARCHIVE";
  }

  function populateRepeat(container, text, count, cls = "") {
    if (!container) return;
    container.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("span");
      if (cls) sp.className = cls;
      sp.textContent = text;
      container.appendChild(sp);
    }
  }

  function buildHlLine(container, words) {
    if (!container) return;
    container.innerHTML = "";
    words.forEach((w) => {
      const wrap = document.createElement("span");
      wrap.className = "hl-word";
      const fill = document.createElement("span");
      fill.className = "hl-fill";
      const txt = document.createElement("span");
      txt.className = "hl-text";
      txt.textContent = w.text;
      wrap.appendChild(fill);
      wrap.appendChild(txt);
      container.appendChild(wrap);
    });
  }

  let bookAppearCount = 0;
  let splitClashCount = 0;
  let stampAngleCursor = 0;
  let rsvpPolarity = 0;

  const STAMP_ANGLES = [-7, 5, -3.5, 6.5, -5.5, 3];
  const STAMP_INKS = ["ink-red", "ink-blue", "ink-black"];
  const FLAP_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/-";

  const SCENES = {
    /* 1. ACID COLOR-BLOCK */
    single: {
      mount(stage) {
        stage.innerHTML = `
          <div class="acid-ticker ticker-top" aria-hidden="true"><div class="ticker-track s-top"></div></div>
          <div class="acid-corner-tl mono-tag">01 / ACID</div>
          <div class="acid-corner-tr mono-tag s-clock">00:00</div>
          <div class="screen-view view-main">
            <div class="stage-camera acid-main-cam">
              <div class="acid-echo-bg acid-main-echo s-mecho" aria-hidden="true"></div>
              <div class="acid-word-clip"><div class="acid-hero-word fit-single s-mword"></div></div>
              <div class="acid-main-line s-mline"></div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="stage-camera acid-sec-cam">
              <div class="acid-echo-bg s-secho" aria-hidden="true"></div>
              <div class="acid-sec-line s-sline"></div>
              <div class="acid-sec-bar">
                <span class="mono-tag s-sidx">LINE 01</span>
                <span class="mono-tag s-strack"></span>
              </div>
            </div>
          </div>
          <div class="acid-ticker ticker-bottom" aria-hidden="true"><div class="ticker-track s-bot"></div></div>`;
      },
      onEnter(ctx) {
        const st = ctx.stage;
        if (!hasGsap()) return;
        const cam = q(st, `.view-${ctx.screenRole} .stage-camera`);
        if (cam) {
          gsap.set(cam, { scale: 1, x: 0, y: 0, rotation: 0 });
          ctx.trackAmbient(gsap.to(cam, { scale: 1.05, x: 8, y: -5, rotation: -0.45, duration: 3.4, ease: "sine.inOut", yoyo: true, repeat: -1 }));
        }
        gsap.set(q(st, ".s-top"), { xPercent: 0 });
        ctx.trackAmbient(gsap.to(q(st, ".s-top"), { xPercent: -50, duration: 9, ease: "none", repeat: -1 }));
        gsap.set(q(st, ".s-bot"), { xPercent: -50 });
        ctx.trackAmbient(gsap.to(q(st, ".s-bot"), { xPercent: 0, duration: 9, ease: "none", repeat: -1 }));
        ctx.trackAmbient(gsap.to(q(st, ".s-mecho"), { xPercent: -6, duration: 4.4, ease: "sine.inOut", yoyo: true, repeat: -1 }));
      },
      onLine(ctx, line, lineIdx) {
        const st = ctx.stage;
        const phrase = `${line.text.toUpperCase()}  ///  `;
        populateRepeat(q(st, ".s-top"), phrase, 12);
        populateRepeat(q(st, ".s-bot"), phrase, 12);
        q(st, ".s-mecho").textContent = line.keyword || "SIGNAL";
        const ml = q(st, ".s-mline");
        ml.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          const b = document.createElement("b");
          b.textContent = w.text;
          sp.appendChild(b);
          ml.appendChild(sp);
        });
        const sl = q(st, ".s-sline");
        sl.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.className = "acid-sec-word";
          sp.textContent = w.text;
          sl.appendChild(sp);
        });
        q(st, ".s-sidx").textContent = `LINE ${String(lineIdx + 1).padStart(2, "0")}`;
        q(st, ".s-strack").textContent = trackTitle(ctx);
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const up = (w.clean || w.text || "").toUpperCase();
        st.classList.toggle("is-inverted", Boolean(w.accent));
        const mw = q(st, ".s-mword");
        mw.textContent = up;
        q(st, ".s-mecho").textContent = up;
        q(st, ".s-secho").textContent = up;
        ctx.fitText(mw, window.innerWidth * 0.88, window.innerHeight * 0.42, Math.min(290, window.innerWidth * 0.21), 36);
        qa(st, ".s-mline span").forEach((sp, i) => sp.classList.toggle("is-current", i === wordIdx));
        const sw = qa(st, ".acid-sec-word");
        sw.forEach((sp, i) => {
          sp.classList.toggle("is-past", i < wordIdx);
          sp.classList.toggle("is-current", i === wordIdx);
        });
        if (!hasGsap()) return;
        if (ctx.screenRole === "main") {
          gsap.fromTo(mw, { scale: 1.4, yPercent: 18, clipPath: "inset(100% 0% 0% 0%)" }, { scale: 1, yPercent: 0, clipPath: "inset(0% 0% 0% 0%)", duration: 0.28, ease: "expo.out", overwrite: true });
        } else if (sw[wordIdx]) {
          gsap.fromTo(sw[wordIdx], { scale: 1.22, y: 12 }, { scale: 1, y: 0, duration: 0.24, ease: "back.out(1.4)", overwrite: true });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".s-mword"), window.innerWidth * 0.88, window.innerHeight * 0.42, Math.min(290, window.innerWidth * 0.21), 36);
      },
      onClock(ctx, t) {
        q(ctx.stage, ".s-clock").textContent = t;
      },
    },

    /* 2. KINETIC GRID */
    grid: {
      mount(stage) {
        stage.innerHTML = `
          <div class="screen-view view-main">
            <div class="kinetic-grid-stage stage-camera">
              <div class="kinetic-grid-rows g-mrows"></div>
              <div class="grid-center-box g-cbox"><span class="grid-center-word fit-single g-cword"></span></div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="grid-sec-layout stage-camera">
              <aside class="grid-sec-index">
                <span class="mono-tag">02</span>
                <span class="grid-sec-vert mono-tag g-skw"></span>
                <span class="mono-tag g-slno">L01</span>
              </aside>
              <div class="grid-sec-stripes g-srows"></div>
            </div>
          </div>`;
      },
      onLine(ctx, line, lineIdx) {
        const st = ctx.stage;
        const kw = (line.keyword || line.words[0].clean || "REPEAT").toUpperCase();
        const mrows = q(st, ".g-mrows");
        mrows.innerHTML = "";
        const rw = line.words.map((w) => (w.clean || w.text).toUpperCase());
        for (let r = 0; r < 5; r++) {
          const row = document.createElement("div");
          row.className = "kgrid-row";
          const track = document.createElement("div");
          track.className = "kgrid-track";
          const bw = rw[r % rw.length] || kw;
          for (let cp = 0; cp < 2; cp++) {
            for (let c = 0; c < 6; c++) {
              const cell = document.createElement("div");
              cell.className = "kgrid-cell";
              const label = c % 2 === 0 ? kw : bw;
              cell.textContent = label;
              if ((r + c) % 2 === 1) cell.classList.add("is-muted");
              cell.style.fontSize = label.length >= 10 ? "clamp(0.75rem, 1.35vw, 1.25rem)" : label.length >= 7 ? "clamp(0.9rem, 1.8vw, 1.65rem)" : "";
              track.appendChild(cell);
            }
          }
          row.appendChild(track);
          mrows.appendChild(row);
          if (hasGsap()) {
            const left = r % 2 === 0;
            gsap.set(track, { xPercent: left ? 0 : -50 });
            ctx.trackLoop(gsap.to(track, { xPercent: left ? -50 : 0, duration: 9 + (r % 3) * 2, ease: "none", repeat: -1 }));
          }
        }
        q(st, ".g-skw").textContent = kw;
        q(st, ".g-slno").textContent = `L${String(lineIdx + 1).padStart(2, "0")}`;
        const srows = q(st, ".g-srows");
        srows.innerHTML = "";
        for (let r = 0; r < 6; r++) {
          const row = document.createElement("div");
          row.className = "grid-stripe-row" + (r === 2 ? " is-highlight" : "");
          const track = document.createElement("div");
          track.className = "grid-stripe-track";
          for (let c = 0; c < 10; c++) {
            const sp = document.createElement("span");
            sp.className = "stripe-item" + (r !== 2 && (c + r) % 2 === 1 ? " is-outline" : "") + (r === 2 && c % 3 === 1 ? " is-focal" : "");
            sp.textContent = kw;
            track.appendChild(sp);
          }
          row.appendChild(track);
          srows.appendChild(row);
          if (hasGsap()) {
            const left = r % 2 === 1;
            gsap.set(track, { xPercent: left ? 0 : -50 });
            ctx.trackLoop(gsap.to(track, { xPercent: left ? -50 : 0, duration: 8 + (r % 3) * 1.8, ease: "none", repeat: -1 }));
          }
        }
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const cw = q(st, ".g-cword");
        cw.textContent = (w.clean || w.text).toUpperCase();
        q(st, ".g-cbox").classList.toggle("is-accent", Boolean(w.accent));
        ctx.fitText(cw, window.innerWidth * 0.7, window.innerHeight * 0.16, Math.min(126, window.innerWidth * 0.088), 24);
        if (!hasGsap() || ctx.screenRole !== "main") return;
        gsap.fromTo(q(st, ".g-cbox"), { scale: 1.18, xPercent: -50, yPercent: -50 }, { scale: 1, xPercent: -50, yPercent: -50, duration: 0.25, ease: "back.out(1.4)", overwrite: true });
        const cells = qa(st, ".kgrid-cell");
        cells.forEach((c) => c.classList.remove("is-flash-yellow", "is-flash-dark", "is-flash-red"));
        const cls = ["is-flash-yellow", "is-flash-dark", "is-flash-red"];
        for (let i = 0; i < Math.min(4, cells.length); i++) {
          cells[Math.floor(Math.random() * cells.length)].classList.add(cls[(i + wordIdx) % 3]);
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".g-cword"), window.innerWidth * 0.7, window.innerHeight * 0.16, Math.min(126, window.innerWidth * 0.088), 24);
      },
    },

    /* 3. OVERHAULED CINEMATIC MACRO ART BOOK */
    book: {
      mount(stage) {
        stage.innerHTML = `
          <div class="screen-view view-main">
            <div class="book-desk b-desk">
              <div class="book-sunlight" aria-hidden="true"></div>
              <div class="book-vignette" aria-hidden="true"></div>
              <div class="book-camera b-cam">
                <div class="book-spread-wrap b-spread">
                  <aside class="book-left-plate" aria-hidden="true">
                    <div class="book-plate-folio mono-tag">FIG. 04 — ARCHIVE</div>
                    <div class="book-plate-art">
                      <span class="book-plate-num">IV</span>
                      <div class="book-plate-bars"><i></i><i></i><i></i></div>
                    </div>
                    <div class="book-plate-caption mono-tag b-lcap">MONOCHROME STUDY</div>
                  </aside>
                  <article class="book-page b-page">
                    <div class="book-gutter-shadow" aria-hidden="true"></div>
                    <div class="book-paper-grain" aria-hidden="true"></div>
                    <header class="book-page-running-head">
                      <span class="b-chap">CHAPTER IV — ART EDITION</span>
                      <span class="b-pnum">142</span>
                    </header>
                    <div class="book-page-body">
                      <p class="book-para book-para-blur">
                        At the edge of the listening room the metronome kept its dry arithmetic, dividing the night into equal margins of amber light and silence. Every vowel leaned forward before the cotton leaf yielded to black ink, measured with the patience of a bookbinder checking leading by hand beside the north window.
                      </p>
                      <p class="book-para book-para-blur book-para-lead">
                        Across the open folio a warm diagonal of afternoon sun caught the exact passage where the voice rose into sharp focus:
                      </p>
                      <p class="book-para book-para-active b-mline"></p>
                      <p class="book-para book-para-blur book-para-italic">
                        Later, the shadows swung slowly across the linen spine and left only the translucent yellow mark behind—an imperfect margin note drawn while the melody lingered inside the room long enough to be remembered.
                      </p>
                      <p class="book-para book-para-blur">
                        The proof sheets dried in quiet stacks beside the brass ruler, each folio stamped in crisp monospace while the chorus returned one room over.
                      </p>
                    </div>
                    <footer class="book-page-footer">
                      <span class="b-ptrack"></span>
                      <span class="b-widx">01 / 05</span>
                    </footer>
                  </article>
                </div>
              </div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="book-sec-shell stage-camera">
              <div class="book-sec-header">
                <span class="mono-tag">03 / GALLERY FOLIO</span>
                <span class="mono-tag b-smeta"></span>
              </div>
              <div class="book-sec-card">
                <div class="book-sec-folio mono-tag b-sfolio">p. 142</div>
                <div class="book-sec-active-line b-sline"></div>
                <div class="book-sec-next-line b-snext"></div>
              </div>
              <div class="book-sec-footer">
                <span class="mono-tag">TRANSLUCENT MARKER</span>
                <div class="book-main-rule"><div class="book-main-rule-fill b-sprog"></div></div>
              </div>
            </div>
          </div>`;
      },
      onEnter(ctx) {
        const st = ctx.stage;
        const isSpread = bookAppearCount % 2 === 1;
        bookAppearCount += 1;
        st.classList.toggle("is-spread", isSpread);
        st.classList.toggle("is-macro", !isSpread);
        if (hasGsap() && ctx.screenRole === "main") {
          const cam = q(st, ".b-cam");
          gsap.fromTo(
            cam,
            { scale: isSpread ? 0.94 : 1.04, rotation: isSpread ? -1.5 : -2.6, x: 24, y: 18 },
            { scale: isSpread ? 1.0 : 1.14, rotation: isSpread ? 0.2 : -1.1, x: 0, y: 0, duration: 1.4, ease: "power2.inOut" }
          );
          ctx.trackAmbient(
            gsap.to(q(st, ".book-sunlight"), { xPercent: 8, opacity: 0.72, duration: 5.5, ease: "sine.inOut", yoyo: true, repeat: -1 })
          );
        }
      },
      onLine(ctx, line, lineIdx, lines) {
        const st = ctx.stage;
        const pnum = 138 + ((lineIdx * 3) % 46);
        q(st, ".b-pnum").textContent = String(pnum);
        q(st, ".b-ptrack").textContent = trackTitle(ctx);
        q(st, ".b-lcap").textContent = trackArtist(ctx);
        q(st, ".b-smeta").textContent = `${trackArtist(ctx)} — ${trackTitle(ctx)}`;
        q(st, ".b-sfolio").textContent = `p. ${pnum}`;
        q(st, ".b-snext").textContent = lines[lineIdx + 1] ? lines[lineIdx + 1].text : "—";
        buildHlLine(q(st, ".b-mline"), line.words);
        buildHlLine(q(st, ".b-sline"), line.words);
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        q(st, ".b-widx").textContent = `${String(wordIdx + 1).padStart(2, "0")} / ${String(line.words.length).padStart(2, "0")}`;
        q(st, ".b-sprog").style.transform = `scaleX(${((wordIdx + 1) / Math.max(1, line.words.length)).toFixed(3)})`;
        const dur = Math.max(0.18, Math.min(0.68, (w.end - w.start) * 0.94));
        [q(st, ".b-mline"), q(st, ".b-sline")].forEach((c) => {
          qa(c, ".hl-fill").forEach((fill, i) => {
            if (i < wordIdx) {
              if (hasGsap()) gsap.killTweensOf(fill);
              fill.style.transform = "scaleX(1) skewX(-5deg)";
            } else if (i === wordIdx) {
              if (hasGsap()) gsap.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: dur, ease: "power2.inOut", overwrite: true });
              else fill.style.transform = "scaleX(1) skewX(-5deg)";
            } else {
              if (hasGsap()) gsap.killTweensOf(fill);
              fill.style.transform = "scaleX(0) skewX(-5deg)";
            }
          });
        });
        if (hasGsap() && ctx.screenRole === "main") {
          const isSpread = st.classList.contains("is-spread");
          const frac = line.words.length > 1 ? wordIdx / (line.words.length - 1) : 0.5;
          gsap.to(q(st, ".b-cam"), {
            x: (0.5 - frac) * (isSpread ? 44 : 88),
            y: -4 - frac * 14,
            scale: isSpread ? 1.0 + frac * 0.05 : 1.14 + frac * 0.07,
            rotation: isSpread ? (0.5 - frac) * 0.9 : -1.4 + frac * 1.1,
            duration: 0.9,
            ease: "power2.inOut",
            overwrite: true,
          });
        }
      },
    },

    /* 4. 3D TACTILE KEYCAP */
    keycap: {
      mount(stage) {
        stage.innerHTML = `
          <div class="screen-view view-main">
            <div class="keycap-studio stage-camera">
              <div class="keycap-studio-top">
                <span class="mono-tag">04 / TACTILE</span>
                <span class="mono-tag k-cnt">ACTUATION 01</span>
              </div>
              <div class="keycap-shake-wrap k-shake">
                <div class="keycap-plate">
                  <div class="keycap-shadow k-shadow"></div>
                  <div class="keycap-housing">
                    <div class="keycap-body k-body">
                      <div class="keycap-top-face">
                        <div class="keycap-dish k-dish">
                          <span class="keycap-sublegend mono-tag k-sub">K1</span>
                          <span class="keycap-legend fit-single k-leg"></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="keycap-main-bottom">
                <div class="keycap-main-context k-ctx"></div>
                <div class="keycap-tick-row k-ticks"></div>
              </div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="keycap-sec-layout stage-camera">
              <div class="keycap-sec-top">
                <span class="mono-tag">CH.02 / SWITCH 62G</span>
                <span class="mono-tag k-scnt">K1</span>
              </div>
              <div class="keycap-sec-word-wrap"><div class="keycap-sec-word fit-single k-sword"></div></div>
              <div class="keycap-sec-line mono-tag k-sline"></div>
            </div>
          </div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        const ctxEl = q(st, ".k-ctx");
        const ticks = q(st, ".k-ticks");
        ctxEl.innerHTML = "";
        ticks.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.textContent = w.text;
          ctxEl.appendChild(sp);
          const tk = document.createElement("div");
          tk.className = "keycap-tick";
          ticks.appendChild(tk);
        });
        q(st, ".k-sline").textContent = line.text.toUpperCase();
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const up = (w.clean || w.text).toUpperCase();
        q(st, ".k-cnt").textContent = `ACTUATION ${String(wordIdx + 1).padStart(2, "0")}`;
        q(st, ".k-scnt").textContent = `K${wordIdx + 1}`;
        q(st, ".k-sub").textContent = `K${wordIdx + 1}`;
        const leg = q(st, ".k-leg");
        const sw = q(st, ".k-sword");
        leg.textContent = up;
        sw.textContent = up;
        q(st, ".k-body").classList.toggle("is-accent", Boolean(w.accent));
        const dw = Math.max(160, (q(st, ".k-dish")?.clientWidth || window.innerWidth * 0.72) - 48);
        ctx.fitText(leg, dw, 160, Math.min(120, window.innerWidth * 0.085), 24);
        ctx.fitText(sw, window.innerWidth * 0.88, window.innerHeight * 0.36, Math.min(220, window.innerWidth * 0.16), 30);
        qa(st, ".k-ctx span").forEach((sp, i) => sp.classList.toggle("is-current", i === wordIdx));
        qa(st, ".k-ticks .keycap-tick").forEach((tk, i) => {
          tk.classList.toggle("is-past", i < wordIdx);
          tk.classList.toggle("is-current", i === wordIdx);
        });
        if (!hasGsap()) return;
        if (ctx.screenRole === "main") {
          const body = q(st, ".k-body"), sh = q(st, ".k-shadow"), shake = q(st, ".k-shake");
          gsap.killTweensOf([body, sh, shake]);
          const tl = gsap.timeline();
          tl.to(body, { y: 14, duration: 0.06, ease: "power4.out" }, 0)
            .to(sh, { scaleX: 0.88, scaleY: 0.62, opacity: 0.56, duration: 0.06, ease: "power4.out" }, 0)
            .fromTo(shake, { x: wordIdx % 2 === 0 ? -5 : 5, y: 4 }, { x: 0, y: 0, duration: 0.18, ease: "elastic.out(1, 0.55)" }, 0.04)
            .to(body, { y: -10, duration: 0.25, ease: "back.out(1.4)" }, 0.075)
            .to(sh, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.25, ease: "back.out(1.4)" }, 0.075);
        } else {
          gsap.fromTo(sw, { scale: 1.24, y: -10 }, { scale: 1, y: 0, duration: 0.22, ease: "expo.out", overwrite: true });
        }
      },
      onRefit(ctx) {
        const st = ctx.stage;
        const dw = Math.max(160, (q(st, ".k-dish")?.clientWidth || window.innerWidth * 0.72) - 48);
        ctx.fitText(q(st, ".k-leg"), dw, 160, Math.min(120, window.innerWidth * 0.085), 24);
        ctx.fitText(q(st, ".k-sword"), window.innerWidth * 0.88, window.innerHeight * 0.36, Math.min(220, window.innerWidth * 0.16), 30);
      },
    },

    /* 5. BRUTALIST RED/BLACK POSTER */
    brutalist: {
      mount(stage) {
        stage.innerHTML = `
          <div class="brut-grid-lines" aria-hidden="true">
            <div class="brut-line-v v1"></div><div class="brut-line-v v2"></div>
            <div class="brut-line-h h1"></div><div class="brut-line-h h2"></div>
          </div>
          <div class="brut-slash-layer" aria-hidden="true">
            <div class="brut-slash-bar slash-a br-sa"></div>
            <div class="brut-slash-bar slash-b br-sb"></div>
          </div>
          <div class="screen-view view-main">
            <div class="brut-top-bar">
              <span class="mono-tag brut-red-tag">05 / BRUTALIST</span>
              <span class="mono-tag br-mtrack"></span>
            </div>
            <div class="brut-main-stack stage-camera br-stack"></div>
            <div class="brut-bottom-bar">
              <span class="mono-tag br-midx">FRAME 01</span>
              <span class="mono-tag br-clock">00:00</span>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="brut-sec-poster stage-camera">
              <div class="brut-sec-band">
                <span class="mono-tag">CH.02</span>
                <span class="mono-tag br-skw"></span>
                <span class="mono-tag brut-red-tag">LIVE</span>
              </div>
              <div class="brut-sec-canvas">
                <div class="brut-sec-giant-wrap"><div class="brut-sec-giant fit-single br-sword"></div></div>
                <div class="brut-sec-strip br-strip"></div>
              </div>
              <div class="brut-sec-footer">
                <span class="mono-tag br-sart"></span>
                <span class="mono-tag">16:9 / 60FPS</span>
              </div>
            </div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        const cam = q(ctx.stage, `.view-${ctx.screenRole} .stage-camera`);
        if (cam) {
          gsap.set(cam, { scale: 1, x: 0, y: 0, rotation: 0 });
          ctx.trackAmbient(gsap.to(cam, { scale: 1.02, y: -4, rotation: 0.25, duration: 3.4, ease: "sine.inOut", yoyo: true, repeat: -1 }));
        }
      },
      onLine(ctx, line, lineIdx) {
        const st = ctx.stage;
        q(st, ".br-mtrack").textContent = `${trackArtist(ctx)} / ${trackTitle(ctx)}`;
        q(st, ".br-midx").textContent = `FRAME ${String(lineIdx + 1).padStart(2, "0")}`;
        q(st, ".br-sart").textContent = trackArtist(ctx);
        q(st, ".br-skw").textContent = line.keyword || "SIGNAL";
        const stack = q(st, ".br-stack");
        stack.innerHTML = "";
        const aligns = ["align-left", "align-right", "align-center"];
        const maxH = Math.max(48, (window.innerHeight * 0.66) / Math.max(1, line.words.length));
        line.words.forEach((w, i) => {
          const row = document.createElement("div");
          row.className = `brut-word-row ${aligns[i % 3]}`;
          const sp = document.createElement("span");
          sp.className = "brut-word-item fit-single" + (w.accent ? " is-red" : "");
          sp.textContent = (w.clean || w.text).toUpperCase();
          row.appendChild(sp);
          stack.appendChild(row);
          ctx.fitText(sp, window.innerWidth * 0.78, maxH, Math.min(148, window.innerWidth * 0.11), 26);
          if (hasGsap() && ctx.screenRole === "main") {
            gsap.fromTo(sp, { xPercent: i % 2 === 0 ? -55 : 55, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.32, delay: Math.min(0.16, i * 0.04), ease: "expo.out", overwrite: true });
          }
        });
        const strip = q(st, ".br-strip");
        strip.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.textContent = w.text;
          strip.appendChild(sp);
        });
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const sw = q(st, ".br-sword");
        sw.textContent = (w.clean || w.text).toUpperCase();
        sw.classList.toggle("is-red", Boolean(w.accent));
        ctx.fitText(sw, window.innerWidth * 0.8, window.innerHeight * 0.34, Math.min(220, window.innerWidth * 0.15), 32);
        qa(st, ".brut-word-item").forEach((el, i) => el.classList.toggle("is-active-block", i === wordIdx));
        qa(st, ".br-strip span").forEach((el, i) => el.classList.toggle("is-current", i === wordIdx));
        if (!hasGsap()) return;
        const slash = q(st, wordIdx % 2 === 0 ? ".br-sa" : ".br-sb");
        if (slash && (w.accent || wordIdx === 0)) {
          gsap.fromTo(slash, { scaleX: 0 }, { scaleX: 1, duration: 0.15, ease: "expo.out", yoyo: true, repeat: 1, overwrite: true });
        }
      },
      onRefit(ctx) {
        const items = qa(ctx.stage, ".brut-word-item");
        const maxH = Math.max(48, (window.innerHeight * 0.66) / Math.max(1, items.length));
        items.forEach((it) => ctx.fitText(it, window.innerWidth * 0.78, maxH, Math.min(148, window.innerWidth * 0.11), 26));
        ctx.fitText(q(ctx.stage, ".br-sword"), window.innerWidth * 0.8, window.innerHeight * 0.34, Math.min(220, window.innerWidth * 0.15), 32);
      },
      onClock(ctx, t) {
        q(ctx.stage, ".br-clock").textContent = t;
      },
    },

    /* 6. KINETIC MARQUEE STACK */
    marquee: {
      mount(stage) {
        stage.innerHTML = `
          <div class="marquee-meta-tl mono-tag">06 / MARQUEE</div>
          <div class="marquee-meta-tr mono-tag mq-clock">00:00</div>
          <div class="screen-view view-main"><div class="marquee-stack-wrap stage-camera mq-mrows"></div></div>
          <div class="screen-view view-secondary"><div class="marquee-sec-wrap stage-camera"><div class="marquee-sec-tilt mq-srows"></div></div></div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        const phrase = `${line.text.toUpperCase()}  •  `;
        const build = (el, count, focal, speeds) => {
          el.innerHTML = "";
          for (let r = 0; r < count; r++) {
            const row = document.createElement("div");
            row.className = "mstack-row" + (r === focal ? " is-focal" : r % 2 === 1 ? " is-outline" : " is-dim");
            const track = document.createElement("div");
            track.className = "mstack-track";
            populateRepeat(track, phrase, 8, "mstack-item");
            row.appendChild(track);
            el.appendChild(row);
            if (hasGsap()) {
              const left = r % 2 === 0;
              gsap.set(track, { xPercent: left ? 0 : -50 });
              ctx.trackLoop(gsap.to(track, { xPercent: left ? -50 : 0, duration: speeds[r % speeds.length], ease: "none", repeat: -1 }));
            }
          }
        };
        build(q(st, ".mq-mrows"), 5, 2, [11, 7.5, 9.2, 6.8, 12]);
        build(q(st, ".mq-srows"), 4, 1, [8.5, 6.2, 10, 7]);
      },
      onWord(ctx, line, wordIdx) {
        const w = line.words[wordIdx];
        if (!w) return;
        qa(ctx.stage, ".mstack-row.is-focal").forEach((row) => {
          row.classList.toggle("is-accent", Boolean(w.accent));
          if (hasGsap()) gsap.fromTo(row, { y: -14, scale: 1.05 }, { y: 0, scale: 1, duration: 0.24, ease: "expo.out", overwrite: true });
        });
      },
      onClock(ctx, t) {
        q(ctx.stage, ".mq-clock").textContent = t;
      },
    },

    /* 7. RAPID STROBE WORD-STACK */
    stack: {
      mount(stage) {
        stage.innerHTML = `
          <div class="stack-strobe-flash sk-flash" aria-hidden="true"></div>
          <div class="stack-meta-tl mono-tag">07 / WORD-STACK</div>
          <div class="stack-meta-tr mono-tag sk-cnt">01 / 05</div>
          <div class="screen-view view-main"><div class="stack-viewport stage-camera"><div class="stack-list sk-mlist"></div></div></div>
          <div class="screen-view view-secondary"><div class="stack-viewport stage-camera"><div class="stack-list sk-slist"></div></div></div>`;
      },
      onLine(ctx) {
        q(ctx.stage, ".sk-mlist").innerHTML = "";
        q(ctx.stage, ".sk-slist").innerHTML = "";
        ctx.stage._skUpTo = -1;
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        q(st, ".sk-cnt").textContent = `${String(wordIdx + 1).padStart(2, "0")} / ${String(line.words.length).padStart(2, "0")}`;
        const ml = q(st, ".sk-mlist"), sl = q(st, ".sk-slist");
        if (wordIdx < (st._skUpTo ?? -1)) {
          ml.innerHTML = "";
          sl.innerHTML = "";
          st._skUpTo = -1;
        }
        const styles = ["style-solid", "style-italic", "style-outline", "style-block"];
        const add = (container, i) => {
          const el = document.createElement("div");
          el.className = `stack-word fit-single ${styles[i % 4]}`;
          el.textContent = (line.words[i].clean || line.words[i].text).toUpperCase();
          container.appendChild(el);
          const maxH = Math.max(44, (window.innerHeight * 0.72) / Math.max(3, Math.min(6, line.words.length)));
          ctx.fitText(el, window.innerWidth * 0.86, maxH, Math.min(165, window.innerWidth * 0.13), 26);
          if (hasGsap()) {
            gsap.fromTo(el, { y: 44, scale: 1.16, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.26, ease: "back.out(1.4)", overwrite: true });
            const all = qa(container, ".stack-word");
            all.forEach((node, idx) => {
              if (idx < all.length - 1) {
                const depth = all.length - 1 - idx;
                gsap.to(node, { scale: Math.max(0.76, 1 - depth * 0.055), opacity: Math.max(0.45, 1 - depth * 0.1), duration: 0.2, ease: "expo.out" });
              }
            });
          }
        };
        for (let i = (st._skUpTo ?? -1) + 1; i <= wordIdx; i++) {
          add(ml, i);
          add(sl, i);
        }
        st._skUpTo = wordIdx;
        if (hasGsap() && w.accent) {
          gsap.fromTo(q(st, ".sk-flash"), { opacity: ctx.screenRole === "main" ? 0.3 : 0.15 }, { opacity: 0, duration: 0.2, ease: "power4.out", overwrite: true });
        }
      },
      onRefit(ctx) {
        qa(ctx.stage, ".stack-word").forEach((el) => ctx.fitText(el, window.innerWidth * 0.86, 110, Math.min(165, window.innerWidth * 0.13), 26));
      },
    },

    /* 8. NEW — NEWSPAPER / BROADSHEET CUTOUT */
    broadsheet: {
      mount(stage) {
        stage.innerHTML = `
          <div class="bs-halftone" aria-hidden="true"></div>
          <div class="screen-view view-main">
            <div class="bs-paper stage-camera bs-cam">
              <header class="bs-masthead">
                <div class="bs-rule-double"></div>
                <div class="bs-mast-row">
                  <span class="mono-tag">08 / VOL. IV</span>
                  <span class="bs-mast-title">The Kinetic Times</span>
                  <span class="mono-tag bs-date">EDITION 2026</span>
                </div>
                <div class="bs-rule-double"></div>
              </header>
              <div class="bs-headline-wrap">
                <span class="bs-kicker mono-tag">BREAKING DISPATCH — <span class="bs-track"></span></span>
                <div class="bs-cutout-line bs-mline"></div>
              </div>
              <div class="bs-cols">
                <p>Special correspondence recorded live from the desktop transport layer. Every syllable arrives pressed onto cold newsprint without hesitation, governed strictly by tempo and column measure.</p>
                <p>Editors note that bold serif headlines carry sharper visual weight when surrounded by generous rules, restrained halftone texture, and disciplined margins of unbleached stock.</p>
                <p class="bs-italic">Continued on page A4 — Full synchronized transcript tracked in real time at sixty frames per second across dual monitors.</p>
              </div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="bs-sec-sheet stage-camera">
              <span class="mono-tag bs-sec-tag">PROOF SHEET / A1</span>
              <div class="bs-sec-word fit-single bs-sword"></div>
              <div class="bs-sec-sub bs-sline"></div>
            </div>
          </div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".bs-track").textContent = trackTitle(ctx);
        q(st, ".bs-sline").textContent = line.text.toUpperCase();
        const ml = q(st, ".bs-mline");
        ml.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.className = "bs-word";
          sp.textContent = w.text.toUpperCase();
          ml.appendChild(sp);
        });
        if (hasGsap() && ctx.screenRole === "main") {
          gsap.fromTo(q(st, ".bs-cam"), { scale: 1.0, y: 12 }, { scale: 1.05, y: 0, duration: 0.9, ease: "power2.inOut" });
        }
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const words = qa(st, ".bs-word");
        words.forEach((el, i) => {
          el.classList.toggle("is-cutout", i === wordIdx);
          el.classList.toggle("is-past", i < wordIdx);
        });
        const sw = q(st, ".bs-sword");
        sw.textContent = (w.clean || w.text).toUpperCase();
        ctx.fitText(sw, window.innerWidth * 0.84, window.innerHeight * 0.4, Math.min(240, window.innerWidth * 0.17), 32);
        if (hasGsap() && words[wordIdx]) {
          gsap.fromTo(words[wordIdx], { scale: 1.18, rotation: wordIdx % 2 === 0 ? -2.5 : 2.5 }, { scale: 1, rotation: wordIdx % 2 === 0 ? -0.8 : 0.8, duration: 0.28, ease: "back.out(1.4)", overwrite: true });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".bs-sword"), window.innerWidth * 0.84, window.innerHeight * 0.4, Math.min(240, window.innerWidth * 0.17), 32);
      },
    },

    /* 9. NEW — RECEIPT / THERMAL PRINT */
    receipt: {
      mount(stage) {
        stage.innerHTML = `
          <div class="screen-view view-main">
            <div class="rc-counter stage-camera">
              <div class="rc-tape">
                <div class="rc-head">
                  <div class="rc-logo">KINETIC PRESS</div>
                  <div class="mono-tag rc-meta"></div>
                  <div class="rc-dash">--------------------------------</div>
                </div>
                <div class="rc-feed-window">
                  <div class="rc-items rc-mrows"></div>
                </div>
                <div class="rc-dash">--------------------------------</div>
                <div class="rc-total-row"><span>TOTAL WORDS</span><span class="rc-tot">00</span></div>
                <svg class="rc-barcode" viewBox="0 0 220 34" aria-hidden="true">
                  <rect x="4" y="2" width="4" height="30"/><rect x="12" y="2" width="2" height="30"/><rect x="18" y="2" width="6" height="30"/>
                  <rect x="28" y="2" width="2" height="30"/><rect x="36" y="2" width="4" height="30"/><rect x="46" y="2" width="8" height="30"/>
                  <rect x="58" y="2" width="2" height="30"/><rect x="66" y="2" width="4" height="30"/><rect x="76" y="2" width="2" height="30"/>
                  <rect x="82" y="2" width="6" height="30"/><rect x="94" y="2" width="4" height="30"/><rect x="104" y="2" width="2" height="30"/>
                  <rect x="112" y="2" width="8" height="30"/><rect x="126" y="2" width="2" height="30"/><rect x="134" y="2" width="4" height="30"/>
                  <rect x="144" y="2" width="6" height="30"/><rect x="156" y="2" width="2" height="30"/><rect x="164" y="2" width="4" height="30"/>
                  <rect x="174" y="2" width="8" height="30"/><rect x="188" y="2" width="2" height="30"/><rect x="196" y="2" width="6" height="30"/>
                  <rect x="208" y="2" width="6" height="30"/>
                </svg>
                <div class="mono-tag rc-thanks">09 / THERMAL SYNC</div>
              </div>
            </div>
          </div>
          <div class="screen-view view-secondary">
            <div class="rc-pos stage-camera">
              <div class="mono-tag rc-pos-head">POS REGISTER / CH.02</div>
              <div class="rc-pos-word fit-single rc-sword"></div>
              <div class="mono-tag rc-pos-line rc-sline"></div>
            </div>
          </div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".rc-meta").textContent = `${trackTitle(ctx)} / ${trackArtist(ctx)}`;
        q(st, ".rc-tot").textContent = String(line.words.length).padStart(2, "0");
        q(st, ".rc-sline").textContent = line.text.toUpperCase();
        const rows = q(st, ".rc-mrows");
        rows.innerHTML = "";
        line.words.forEach((w, i) => {
          const r = document.createElement("div");
          r.className = "rc-row";
          r.innerHTML = `<span class="rc-idx">${String(i + 1).padStart(2, "0")}</span><span class="rc-txt"></span><span class="rc-ts">${w.start.toFixed(1)}s</span>`;
          q(r, ".rc-txt").textContent = (w.clean || w.text).toUpperCase();
          rows.appendChild(r);
        });
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        qa(st, ".rc-row").forEach((r, i) => {
          r.classList.toggle("is-printed", i <= wordIdx);
          r.classList.toggle("is-current", i === wordIdx);
        });
        const sw = q(st, ".rc-sword");
        sw.textContent = (w.clean || w.text).toUpperCase();
        ctx.fitText(sw, window.innerWidth * 0.86, window.innerHeight * 0.36, Math.min(220, window.innerWidth * 0.15), 30);
        if (hasGsap()) {
          const active = qa(st, ".rc-row")[wordIdx];
          if (active) gsap.fromTo(active, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.16, ease: "steps(4)", overwrite: true });
          const rowsEl = q(st, ".rc-mrows");
          const shift = Math.max(0, wordIdx - 3) * 44;
          gsap.to(rowsEl, { y: -shift, duration: 0.2, ease: "power3.out" });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".rc-sword"), window.innerWidth * 0.86, window.innerHeight * 0.36, Math.min(220, window.innerWidth * 0.15), 30);
      },
    },

    /* 10. NEW — 3D PERSPECTIVE TUNNEL */
    tunnel: {
      mount(stage) {
        stage.innerHTML = `
          <div class="tn-stage stage-camera">
            <div class="tn-meta mono-tag">10 / DEPTH TUNNEL</div>
            <div class="tn-frames" aria-hidden="true">
              <div class="tn-frame f1"></div><div class="tn-frame f2"></div>
              <div class="tn-frame f3"></div><div class="tn-frame f4"></div>
            </div>
            <div class="tn-word-prev fit-single tn-prev" aria-hidden="true"></div>
            <div class="tn-word-cur fit-single tn-cur"></div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        qa(ctx.stage, ".tn-frame").forEach((f, i) => {
          gsap.set(f, { scale: 0.18 + i * 0.22, opacity: 0.16 + i * 0.18 });
          ctx.trackAmbient(
            gsap.to(f, { scale: 2.35, opacity: 0, duration: 2.4, delay: i * 0.58, ease: "power1.in", repeat: -1 })
          );
        });
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const cur = q(st, ".tn-cur"), prev = q(st, ".tn-prev");
        prev.textContent = cur.textContent;
        cur.textContent = (w.clean || w.text).toUpperCase();
        cur.classList.toggle("is-orange", Boolean(w.accent));
        ctx.fitText(cur, window.innerWidth * 0.86, window.innerHeight * 0.42, Math.min(270, window.innerWidth * 0.19), 34);
        ctx.fitText(prev, window.innerWidth * 0.86, window.innerHeight * 0.42, Math.min(270, window.innerWidth * 0.19), 34);
        if (!hasGsap()) return;
        gsap.fromTo(prev, { z: 0, scale: 1, opacity: 0.55 }, { z: 520, scale: 1.9, opacity: 0, duration: 0.34, ease: "power3.in", overwrite: true });
        gsap.fromTo(cur, { z: -640, scale: 0.22, opacity: 0 }, { z: 0, scale: 1, opacity: 1, duration: 0.36, ease: "expo.out", overwrite: true });
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".tn-cur"), window.innerWidth * 0.86, window.innerHeight * 0.42, Math.min(270, window.innerWidth * 0.19), 34);
      },
    },

    /* 11. NEW — SPLIT-SCREEN DUOTONE CLASH */
    splitclash: {
      mount(stage) {
        stage.innerHTML = `
          <div class="sc-meta mono-tag">11 / DUOTONE CLASH</div>
          <div class="sc-half sc-a"><div class="sc-word fit-single sc-wa"></div></div>
          <div class="sc-half sc-b"><div class="sc-word fit-single sc-wb"></div></div>
          <div class="sc-divider" aria-hidden="true"></div>`;
      },
      onLine(ctx) {
        const st = ctx.stage;
        splitClashCount += 1;
        const isVert = (splitClashCount + (ctx.screenRole === "secondary" ? 1 : 0)) % 2 === 1;
        st.classList.toggle("is-vert", isVert);
        st.classList.toggle("is-horiz", !isVert);
        st.classList.toggle("pal-mint", splitClashCount % 2 === 0);
        st.classList.toggle("pal-orange", splitClashCount % 2 === 1);
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const up = (w.clean || w.text).toUpperCase();
        const wa = q(st, ".sc-wa"), wb = q(st, ".sc-wb");
        wa.textContent = up;
        wb.textContent = up;
        ctx.fitText(wa, window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(280, window.innerWidth * 0.2), 34);
        ctx.fitText(wb, window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(280, window.innerWidth * 0.2), 34);
        if (!hasGsap()) return;
        const isVert = st.classList.contains("is-vert");
        if (isVert) {
          gsap.fromTo(wa, { y: -42 }, { y: 0, duration: 0.28, ease: "expo.out", overwrite: true });
          gsap.fromTo(wb, { y: 42 }, { y: 0, duration: 0.28, ease: "expo.out", overwrite: true });
        } else {
          gsap.fromTo(wa, { x: -48 }, { x: 0, duration: 0.28, ease: "expo.out", overwrite: true });
          gsap.fromTo(wb, { x: 48 }, { x: 0, duration: 0.28, ease: "expo.out", overwrite: true });
        }
      },
      onRefit(ctx) {
        const st = ctx.stage;
        ctx.fitText(q(st, ".sc-wa"), window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(280, window.innerWidth * 0.2), 34);
        ctx.fitText(q(st, ".sc-wb"), window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(280, window.innerWidth * 0.2), 34);
      },
    },

    /* 12. NEW — LIQUID / ELASTIC STRETCH */
    elastic: {
      mount(stage) {
        stage.innerHTML = `
          <div class="el-wrap stage-camera">
            <div class="el-top mono-tag"><span>12 / ELASTIC</span><span class="el-ratio">1.00×</span></div>
            <div class="el-stage"><div class="el-word fit-single el-mword"></div></div>
            <div class="el-ruler" aria-hidden="true"></div>
            <div class="el-line mono-tag el-mline"></div>
          </div>`;
        const ruler = q(stage, ".el-ruler");
        for (let i = 0; i < 24; i++) {
          const tick = document.createElement("i");
          if (i % 4 === 0) tick.className = "tall";
          ruler.appendChild(tick);
        }
      },
      onLine(ctx, line) {
        q(ctx.stage, ".el-mline").textContent = line.text.toUpperCase();
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const mw = q(st, ".el-mword");
        mw.textContent = (w.clean || w.text).toUpperCase();
        mw.classList.toggle("is-accent", Boolean(w.accent));
        q(st, ".el-ratio").textContent = ctx.screenRole === "secondary" ? "SCALE-Y 1.50×" : "SCALE-X 1.38×";
        ctx.fitText(mw, window.innerWidth * 0.72, window.innerHeight * 0.4, Math.min(250, window.innerWidth * 0.17), 30);
        if (!hasGsap()) return;
        if (ctx.screenRole === "secondary") {
          gsap.fromTo(mw, { scaleY: 1.52, scaleX: 0.72, skewY: wordIdx % 2 === 0 ? 6 : -6 }, { scaleY: 1, scaleX: 1, skewY: 0, duration: 0.65, ease: "elastic.out(1, 0.38)", overwrite: true });
        } else {
          gsap.fromTo(mw, { scaleX: 1.38, scaleY: 0.66, skewX: wordIdx % 2 === 0 ? -12 : 12 }, { scaleX: 1, scaleY: 1, skewX: 0, duration: 0.65, ease: "elastic.out(1, 0.38)", overwrite: true });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".el-mword"), window.innerWidth * 0.72, window.innerHeight * 0.4, Math.min(250, window.innerWidth * 0.17), 30);
      },
    },

    /* 13. NEW — CIRCULAR / ORBITAL RING TEXT */
    orbital: {
      mount(stage) {
        const uid = "orb-" + Math.random().toString(36).slice(2, 7);
        stage.innerHTML = `
          <div class="orb-wrap stage-camera">
            <div class="orb-meta mono-tag">13 / ORBITAL</div>
            <div class="orb-cross-h" aria-hidden="true"></div>
            <div class="orb-cross-v" aria-hidden="true"></div>
            <svg class="orb-svg orb-outer" viewBox="0 0 600 600" aria-hidden="true">
              <defs><path id="${uid}-o" d="M 300,300 m -245,0 a 245,245 0 1,1 490,0 a 245,245 0 1,1 -490,0"/></defs>
              <text><textPath href="#${uid}-o" class="orb-otxt"></textPath></text>
            </svg>
            <svg class="orb-svg orb-inner" viewBox="0 0 600 600" aria-hidden="true">
              <defs><path id="${uid}-i" d="M 300,300 m -175,0 a 175,175 0 1,1 350,0 a 175,175 0 1,1 -350,0"/></defs>
              <text><textPath href="#${uid}-i" class="orb-itxt"></textPath></text>
            </svg>
            <div class="orb-center"><div class="orb-word fit-single orb-mword"></div></div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".orb-outer"), { rotation: 360, duration: 22, ease: "none", repeat: -1 }));
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".orb-inner"), { rotation: -360, duration: 15, ease: "none", repeat: -1 }));
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        const rep = `${line.text.toUpperCase()}  •  `;
        q(st, ".orb-otxt").textContent = rep.repeat(4);
        q(st, ".orb-itxt").textContent = `${(line.keyword || "ORBIT").toUpperCase()}  +  `.repeat(10);
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const mw = q(st, ".orb-mword");
        mw.textContent = (w.clean || w.text).toUpperCase();
        mw.classList.toggle("is-accent", Boolean(w.accent));
        ctx.fitText(mw, Math.min(310, window.innerHeight * 0.42), 110, 88, 22);
        if (hasGsap()) {
          gsap.fromTo(mw, { scale: 1.3 }, { scale: 1, duration: 0.28, ease: "expo.out", overwrite: true });
          gsap.to(q(st, ".orb-inner"), { rotation: "+=28", duration: 0.28, ease: "expo.out" });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".orb-mword"), Math.min(310, window.innerHeight * 0.42), 110, 88, 22);
      },
    },

    /* 14. NEW — SPLIT-FLAP AIRPORT BOARD */
    splitflap: {
      mount(stage) {
        stage.innerHTML = `
          <div class="sf-wrap stage-camera">
            <div class="sf-header">
              <span class="mono-tag">14 / DEPARTURES</span>
              <span class="mono-tag sf-track"></span>
              <span class="mono-tag sf-status">ON TIME</span>
            </div>
            <div class="screen-view view-main sf-main-box"><div class="sf-row sf-mrow"></div></div>
            <div class="screen-view view-secondary sf-sec-box"><div class="sf-board sf-sboard"></div></div>
            <div class="sf-footer mono-tag sf-line"></div>
          </div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".sf-track").textContent = trackTitle(ctx);
        q(st, ".sf-line").textContent = line.text.toUpperCase();
        const sb = q(st, ".sf-sboard");
        sb.innerHTML = "";
        line.words.slice(0, 4).forEach((w, r) => {
          const row = document.createElement("div");
          row.className = "sf-sec-row";
          row.innerHTML = `<span class="mono-tag sf-gate">G${r + 1}</span><span class="sf-sec-text"></span>`;
          q(row, ".sf-sec-text").textContent = (w.clean || w.text).toUpperCase();
          sb.appendChild(row);
        });
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const up = (w.clean || w.text).toUpperCase();
        const mrow = q(st, ".sf-mrow");
        mrow.innerHTML = "";
        const len = Math.max(1, up.length);
        const tileW = Math.max(32, Math.min(96, Math.floor((window.innerWidth * 0.86 - (len - 1) * 8) / len)));
        const tileH = Math.max(60, Math.min(168, Math.floor(tileW * 1.48)));
        const fs = Math.max(22, Math.floor(tileH * 0.6));

        for (let i = 0; i < len; i++) {
          const ch = up[i];
          const tile = document.createElement("div");
          tile.className = "sf-tile" + (w.accent ? " is-yellow" : "");
          tile.style.width = `${tileW}px`;
          tile.style.height = `${tileH}px`;
          tile.style.fontSize = `${fs}px`;
          const span = document.createElement("span");
          span.textContent = FLAP_GLYPHS[(i * 7 + wordIdx * 3) % FLAP_GLYPHS.length];
          tile.appendChild(span);
          mrow.appendChild(tile);

          const settle = () => {
            span.textContent = ch;
          };
          if (hasGsap()) {
            gsap.fromTo(
              tile,
              { rotateX: -88 },
              {
                rotateX: 0,
                duration: 0.22,
                delay: i * 0.022,
                ease: "power4.out",
                onStart: () => {
                  setTimeout(settle, 55);
                },
              }
            );
          } else {
            settle();
          }
        }
        qa(st, ".sf-sec-row").forEach((el, i) => el.classList.toggle("is-active", i === wordIdx % 4));
      },
    },

    /* 15. NEW — MINIMALIST TERMINAL / CODE REDACT */
    redact: {
      mount(stage) {
        stage.innerHTML = `
          <div class="rd-wrap stage-camera">
            <div class="rd-head">
              <span class="mono-tag">15 / DECLASSIFIED</span>
              <span class="mono-tag rd-file">FILE://SYNC_LYRIC.TXT</span>
            </div>
            <div class="rd-body">
              <div class="rd-meta mono-tag">SUBJECT: <span class="rd-subj"></span></div>
              <div class="rd-line rd-mline"></div>
              <div class="rd-cursor-row mono-tag">&gt; STATUS: <span class="rd-stat">REDACTING</span><span class="rd-caret">_</span></div>
            </div>
            <div class="rd-foot mono-tag"><span>EYES ONLY</span><span class="rd-cnt">00 / 00</span></div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".rd-caret"), { opacity: 0, duration: 0.45, ease: "steps(1)", repeat: -1, yoyo: true }));
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".rd-subj").textContent = `${trackArtist(ctx)} — ${trackTitle(ctx)}`.toUpperCase();
        const ml = q(st, ".rd-mline");
        ml.innerHTML = "";
        line.words.forEach((w) => {
          const wrap = document.createElement("span");
          wrap.className = "rd-word";
          const txt = document.createElement("span");
          txt.className = "rd-txt";
          txt.textContent = w.text.toUpperCase();
          const bar = document.createElement("span");
          bar.className = "rd-bar" + (w.accent ? " is-red" : "");
          wrap.appendChild(txt);
          wrap.appendChild(bar);
          ml.appendChild(wrap);
        });
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        q(st, ".rd-cnt").textContent = `${String(wordIdx + 1).padStart(2, "0")} / ${String(line.words.length).padStart(2, "0")}`;
        q(st, ".rd-stat").textContent = `REVEALED [${(line.words[wordIdx]?.clean || "").toUpperCase()}]`;
        qa(st, ".rd-word").forEach((wrap, i) => {
          wrap.classList.toggle("is-current", i === wordIdx);
          const bar = q(wrap, ".rd-bar");
          if (i <= wordIdx) {
            if (hasGsap()) {
              if (i === wordIdx) gsap.to(bar, { scaleX: 0, duration: 0.24, ease: "expo.out", overwrite: true });
              else gsap.set(bar, { scaleX: 0 });
            } else {
              bar.style.transform = "scaleX(0)";
            }
          } else {
            if (hasGsap()) gsap.set(bar, { scaleX: 1 });
            else bar.style.transform = "scaleX(1)";
          }
        });
      },
    },

    /* 16. NEW — GIANT KINETIC STAMP / COLLAGE */
    stamp: {
      mount(stage) {
        stage.innerHTML = `
          <div class="stp-wrap stage-camera stp-shake">
            <div class="stp-crop tl"></div><div class="stp-crop tr"></div>
            <div class="stp-crop bl"></div><div class="stp-crop br"></div>
            <div class="stp-meta mono-tag">16 / INK STAMP</div>
            <div class="stp-canvas stp-box"></div>
            <div class="stp-foot mono-tag stp-line"></div>
          </div>`;
      },
      onLine(ctx, line) {
        q(ctx.stage, ".stp-box").innerHTML = "";
        q(ctx.stage, ".stp-line").textContent = line.text.toUpperCase();
        ctx.stage._stpUpTo = -1;
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const box = q(st, ".stp-box");
        if (wordIdx < (st._stpUpTo ?? -1)) {
          box.innerHTML = "";
          st._stpUpTo = -1;
        }
        const addStamp = (i) => {
          const w = line.words[i];
          const el = document.createElement("div");
          el.className = `stp-badge ${STAMP_INKS[(i + stampAngleCursor) % 3]}`;
          const ang = STAMP_ANGLES[(i + stampAngleCursor) % STAMP_ANGLES.length];
          el.textContent = (w.clean || w.text).toUpperCase();
          box.appendChild(el);
          ctx.fitText(el, window.innerWidth * 0.46, 92, Math.min(72, window.innerWidth * 0.056), 20);
          if (hasGsap()) {
            gsap.fromTo(el, { scale: 1.75, rotation: ang + 6, opacity: 0 }, { scale: 1, rotation: ang, opacity: 1, duration: 0.22, ease: "power4.out", overwrite: true });
            if (i === wordIdx) {
              gsap.fromTo(q(st, ".stp-shake"), { x: -4, y: 5 }, { x: 0, y: 0, duration: 0.16, ease: "expo.out", overwrite: true });
            }
          } else {
            el.style.transform = `rotate(${ang}deg)`;
          }
        };
        for (let i = (st._stpUpTo ?? -1) + 1; i <= wordIdx; i++) addStamp(i);
        st._stpUpTo = wordIdx;
        stampAngleCursor += 1;
      },
    },

    /* 17. NEW ORIGINAL #1 — A24 CINEMA TITLE CARD */
    a24: {
      mount(stage) {
        stage.innerHTML = `
          <div class="a24-matte top"></div>
          <div class="a24-matte bottom"></div>
          <div class="a24-cam stage-camera">
            <div class="a24-kicker mono-tag">A KINETIC PRESENTATION</div>
            <div class="a24-title a24-line"></div>
            <div class="a24-credits mono-tag a24-cred"></div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        const cam = q(ctx.stage, ".a24-cam");
        gsap.fromTo(cam, { scale: 0.97 }, { scale: 1.05, duration: 3.4, ease: "power1.inOut" });
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".a24-cred").textContent = `${trackArtist(ctx)}  —  ${trackTitle(ctx)}`.toUpperCase();
        const c = q(st, ".a24-line");
        c.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.className = "a24-word";
          sp.textContent = w.text;
          c.appendChild(sp);
        });
      },
      onWord(ctx, line, wordIdx) {
        const words = qa(ctx.stage, ".a24-word");
        words.forEach((el, i) => {
          el.classList.toggle("is-lit", i === wordIdx);
          el.classList.toggle("is-seen", i < wordIdx);
        });
      },
    },

    /* 18. NEW ORIGINAL #2 — APPLE "DON'T BLINK" RSVP FLASH CUTTER */
    rsvp: {
      mount(stage) {
        stage.innerHTML = `
          <div class="rv-reticle" aria-hidden="true"><i></i><b></b></div>
          <div class="rv-meta mono-tag"><span>18 / RSVP FLASH</span><span class="rv-ms">000ms</span></div>
          <div class="rv-center stage-camera"><div class="rv-word fit-single rv-mword"></div></div>
          <div class="rv-bar-wrap"><div class="rv-bar rv-prog"></div></div>`;
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        rsvpPolarity = (rsvpPolarity + 1) % 3;
        const pol = ctx.screenRole === "secondary" ? (rsvpPolarity + 1) % 3 : rsvpPolarity;
        st.classList.remove("pol-0", "pol-1", "pol-2");
        st.classList.add(`pol-${pol}`);
        const mw = q(st, ".rv-mword");
        mw.textContent = (w.clean || w.text).toUpperCase();
        ctx.fitText(mw, window.innerWidth * 0.88, window.innerHeight * 0.48, Math.min(310, window.innerWidth * 0.22), 38);
        q(st, ".rv-ms").textContent = `${Math.round((w.end - w.start) * 1000)}ms`;
        q(st, ".rv-prog").style.transform = `scaleX(${((wordIdx + 1) / Math.max(1, line.words.length)).toFixed(3)})`;
        if (hasGsap()) {
          gsap.fromTo(mw, { scale: 1.06 }, { scale: 1, duration: 0.08, ease: "steps(2)", overwrite: true });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".rv-mword"), window.innerWidth * 0.88, window.innerHeight * 0.48, Math.min(310, window.innerWidth * 0.22), 38);
      },
    },

    /* 19. NEW ORIGINAL #3 — KINETIC VENETIAN / SLIT-SCAN LOUVER */
    slitscan: {
      mount(stage) {
        const bands = Array.from({ length: 7 }, (_, i) => {
          const p0 = ((i * 100) / 7).toFixed(2);
          const p1 = (100 - ((i + 1) * 100) / 7).toFixed(2);
          return `<div class="sl-band" style="--p0:${p0}%;--p1:${p1}%;"><div class="sl-word fit-single"></div></div>`;
        }).join("");
        stage.innerHTML = `
          <div class="sl-meta mono-tag">19 / SLIT-SCAN LOUVER</div>
          <div class="sl-stage stage-camera">${bands}</div>
          <div class="sl-foot mono-tag sl-line"></div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        qa(ctx.stage, ".sl-band").forEach((b, i) => {
          ctx.trackAmbient(
            gsap.to(b, {
              x: (i % 2 === 0 ? 1 : -1) * 8,
              duration: 1.6 + (i % 3) * 0.3,
              ease: "sine.inOut",
              yoyo: true,
              repeat: -1,
            })
          );
        });
      },
      onLine(ctx, line) {
        q(ctx.stage, ".sl-line").textContent = line.text.toUpperCase();
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const up = (w.clean || w.text).toUpperCase();
        st.classList.toggle("is-accent", Boolean(w.accent));
        const words = qa(st, ".sl-word");
        words.forEach((el) => {
          el.textContent = up;
          ctx.fitText(el, window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(270, window.innerWidth * 0.2), 34);
        });
        if (!hasGsap()) return;
        const isVert = ctx.screenRole === "secondary";
        words.forEach((el, i) => {
          const offset = (i - 3) * (isVert ? 20 : 28);
          gsap.fromTo(
            el,
            isVert ? { y: offset, opacity: 0.5 } : { x: offset, opacity: 0.5 },
            { x: 0, y: 0, opacity: 1, duration: 0.34, delay: Math.abs(i - 3) * 0.025, ease: "expo.out", overwrite: true }
          );
        });
      },
      onRefit(ctx) {
        qa(ctx.stage, ".sl-word").forEach((el) =>
          ctx.fitText(el, window.innerWidth * 0.86, window.innerHeight * 0.44, Math.min(270, window.innerWidth * 0.2), 34)
        );
      },
    },

    /* 20. NEW — CINEMA LETTERBOX (2.39:1 WIDESCREEN) */
    cinema: {
      mount(stage) {
        stage.innerHTML = `
          <div class="cn-grain" aria-hidden="true"></div>
          <div class="cn-vignette" aria-hidden="true"></div>
          <div class="cn-bar top"></div>
          <div class="cn-bar bottom"></div>
          <div class="cn-cam stage-camera">
            <div class="cn-meta mono-tag"><span class="cn-tc">00:00:00</span><span>24FPS // 2.39:1</span></div>
            <div class="cn-center">
              <div class="cn-line"></div>
            </div>
            <div class="cn-sub mono-tag cn-track"></div>
          </div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        const dur = 3.2 * (ctx.speedScale || 1);
        gsap.fromTo(q(ctx.stage, ".cn-cam"), { scale: 1.0 }, { scale: 1.07, duration: dur, ease: "power2.inOut" });
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".cn-track").textContent = `${trackArtist(ctx)} — ${trackTitle(ctx)}`.toUpperCase();
        const c = q(st, ".cn-line");
        c.innerHTML = "";
        line.words.forEach((w) => {
          const sp = document.createElement("span");
          sp.className = "cn-word";
          sp.textContent = w.text;
          c.appendChild(sp);
        });
      },
      onWord(ctx, line, wordIdx) {
        const words = qa(ctx.stage, ".cn-word");
        words.forEach((el, i) => {
          el.classList.toggle("is-current", i === wordIdx);
          el.classList.toggle("is-past", i < wordIdx);
        });
        if (hasGsap() && words[wordIdx]) {
          const dur = Math.min(0.9, 0.42 * (ctx.speedScale || 1));
          gsap.fromTo(words[wordIdx], { opacity: 0.25, y: 6 }, { opacity: 1, y: 0, duration: dur, ease: "power2.out", overwrite: true });
        }
      },
      onClock(ctx, t) {
        q(ctx.stage, ".cn-tc").textContent = `00:${t}:12`;
      },
    },

    /* 21. NEW — SPEED-LINE SLANT */
    speed: {
      mount(stage) {
        const lines = Array.from({ length: 8 }, (_, i) => `<i class="sp-streak" style="top:${8 + i * 11.5}%;"></i>`).join("");
        stage.innerHTML = `
          <div class="sp-streaks" aria-hidden="true">${lines}</div>
          <div class="sp-meta mono-tag"><span>21 / SPEED SLANT</span><span class="sp-vel">VEL 14°</span></div>
          <div class="sp-center stage-camera">
            <div class="sp-word fit-single sp-mword"></div>
          </div>
          <div class="sp-foot mono-tag sp-line"></div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        qa(ctx.stage, ".sp-streak").forEach((s, i) => {
          gsap.set(s, { xPercent: -100 + (i * 23) % 100 });
          ctx.trackAmbient(
            gsap.to(s, { xPercent: 180, duration: 0.45 + (i % 4) * 0.14, ease: "none", repeat: -1 })
          );
        });
      },
      onLine(ctx, line) {
        q(ctx.stage, ".sp-line").textContent = line.text.toUpperCase();
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        st.classList.toggle("is-accent", Boolean(w.accent));
        const mw = q(st, ".sp-mword");
        mw.textContent = (w.clean || w.text).toUpperCase();
        ctx.fitText(mw, window.innerWidth * 0.84, window.innerHeight * 0.42, Math.min(250, window.innerWidth * 0.18), 34);
        if (hasGsap()) {
          const fromX = ctx.screenRole === "secondary" ? -160 : 160;
          gsap.fromTo(
            mw,
            { x: fromX, opacity: 0.35, skewX: ctx.screenRole === "secondary" ? 22 : -22 },
            { x: 0, opacity: 1, skewX: ctx.screenRole === "secondary" ? 14 : -14, duration: 0.24 * (ctx.speedScale || 1), ease: "expo.out", overwrite: true }
          );
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".sp-mword"), window.innerWidth * 0.84, window.innerHeight * 0.42, Math.min(250, window.innerWidth * 0.18), 34);
      },
    },

    /* 22. NEW — SWISS CROSSHAIR RADAR */
    radar: {
      mount(stage) {
        stage.innerHTML = `
          <div class="rd2-grid" aria-hidden="true"></div>
          <div class="rd2-sweep" aria-hidden="true"></div>
          <div class="rd2-reticle" aria-hidden="true">
            <div class="rd2-ring outer"></div>
            <div class="rd2-ring inner"></div>
            <div class="rd2-axis h"></div>
            <div class="rd2-axis v"></div>
          </div>
          <div class="rd2-top mono-tag"><span>22 / RADAR LOCK</span><span class="rd2-coord">X:0640.0 Y:0360.0</span></div>
          <div class="rd2-center stage-camera">
            <div class="rd2-bracket">
              <span class="bkt l">[</span>
              <span class="rd2-word fit-single rd2-mword"></span>
              <span class="bkt r">]</span>
            </div>
          </div>
          <div class="rd2-bottom mono-tag"><span class="rd2-wps">WPS 0.00</span><span class="rd2-line"></span></div>`;
      },
      onEnter(ctx) {
        if (!hasGsap()) return;
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".rd2-ring.outer"), { rotation: 360, duration: 18, ease: "none", repeat: -1 }));
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".rd2-ring.inner"), { rotation: -360, duration: 11, ease: "none", repeat: -1 }));
        ctx.trackAmbient(gsap.to(q(ctx.stage, ".rd2-sweep"), { rotation: 360, duration: 4.2, ease: "none", repeat: -1 }));
      },
      onLine(ctx, line) {
        q(ctx.stage, ".rd2-line").textContent = line.text.toUpperCase();
        q(ctx.stage, ".rd2-wps").textContent = `WPS ${(line.wps || 2.0).toFixed(2)}`;
      },
      onWord(ctx, line, wordIdx) {
        const st = ctx.stage;
        const w = line.words[wordIdx];
        if (!w) return;
        const mw = q(st, ".rd2-mword");
        mw.textContent = (w.clean || w.text).toUpperCase();
        st.classList.toggle("is-lock", Boolean(w.accent));
        ctx.fitText(mw, window.innerWidth * 0.72, window.innerHeight * 0.34, Math.min(200, window.innerWidth * 0.14), 28);
        const rx = Math.round(320 + ((wordIdx * 173) % 640));
        const ry = Math.round(180 + ((wordIdx * 97) % 360));
        q(st, ".rd2-coord").textContent = `X:${String(rx).padStart(4, "0")}.0 Y:${String(ry).padStart(4, "0")}.0`;
        if (hasGsap()) {
          gsap.fromTo(q(st, ".rd2-bracket"), { scale: 1.24 }, { scale: 1, duration: 0.24 * (ctx.speedScale || 1), ease: "expo.out", overwrite: true });
        }
      },
      onRefit(ctx) {
        ctx.fitText(q(ctx.stage, ".rd2-mword"), window.innerWidth * 0.72, window.innerHeight * 0.34, Math.min(200, window.innerWidth * 0.14), 28);
      },
    },

    /* 23. NEW — LIQUID KINETIC WAVE */
    wave: {
      mount(stage) {
        stage.innerHTML = `
          <div class="wv-top mono-tag"><span>23 / HARMONIC WAVE</span><span class="wv-meta">SIN(T)</span></div>
          <div class="wv-stage stage-camera">
            <div class="wv-row wv-line"></div>
          </div>
          <div class="wv-foot mono-tag wv-track"></div>`;
      },
      onLine(ctx, line) {
        const st = ctx.stage;
        q(st, ".wv-track").textContent = `${trackArtist(ctx)} — ${trackTitle(ctx)}`.toUpperCase();
        const row = q(st, ".wv-line");
        row.innerHTML = "";
        line.words.forEach((w, i) => {
          const sp = document.createElement("span");
          sp.className = "wv-word fit-single" + (i % 2 === 1 ? " is-stroke" : "");
          sp.textContent = (w.clean || w.text).toUpperCase();
          row.appendChild(sp);
        });
        const words = qa(st, ".wv-word");
        const maxPerWord = Math.max(90, (window.innerWidth * 0.84) / Math.max(2, line.words.length));
        words.forEach((el) => ctx.fitText(el, maxPerWord, 120, Math.min(92, window.innerWidth * 0.068), 22));
        if (hasGsap()) {
          const amp = ctx.vibe === "sad" ? 28 : 44;
          const period = ctx.vibe === "sad" ? 1.9 : 1.05;
          words.forEach((el, i) => {
            gsap.set(el, { y: Math.sin(i * 0.9) * amp });
            ctx.trackLoop(
              gsap.to(el, {
                y: -Math.sin(i * 0.9) * amp,
                duration: period,
                delay: i * 0.08,
                ease: "sine.inOut",
                yoyo: true,
                repeat: -1,
              })
            );
          });
        }
      },
      onWord(ctx, line, wordIdx) {
        const words = qa(ctx.stage, ".wv-word");
        words.forEach((el, i) => {
          el.classList.toggle("is-active", i === wordIdx);
        });
        if (hasGsap() && words[wordIdx]) {
          gsap.fromTo(words[wordIdx], { scale: 1.24 }, { scale: 1, duration: 0.34 * (ctx.speedScale || 1), ease: "back.out(1.3)", overwrite: "auto" });
        }
      },
      onRefit(ctx) {
        const words = qa(ctx.stage, ".wv-word");
        const maxPerWord = Math.max(90, (window.innerWidth * 0.84) / Math.max(2, words.length));
        words.forEach((el) => ctx.fitText(el, maxPerWord, 120, Math.min(92, window.innerWidth * 0.068), 22));
      },
    },
  };

  window.KINETIC_SCENES = SCENES;
})();
