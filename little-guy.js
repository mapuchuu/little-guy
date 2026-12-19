// little guy: a small stick figure who walks on the text of a web page.
//
// He stands on the real tops of the letters, not on the boxes around them.
// He walks, turns round at the end of a line, sits on the edge, climbs up
// and down between lines, jumps and drops. He watches the cursor. You can
// pick him up by the head and throw him.
//
// Drop it in with <script src="little-guy.js" defer></script>, or call
// littleGuy.init({...}) yourself. See the README for the options.
//
// MIT License. https://github.com/mapuchuu/little-guy
(() => {
  "use strict";

  const DEFAULTS = {
    selector: "h1, h2, h3, h4, h5, h6, p, li, blockquote, dt, dd, figcaption",
    color: null, // null: the color of the text
    size: 1,
    reducedMotion: "respect", // "respect": sits still if the visitor asked for less motion. "ignore": walks anyway.
    draggable: true,
    zIndex: 9999,
    // What he does on his own. Turn any of them off with false.
    behaviors: {
      climb: true, // climbs up and down between lines
      jump: true, // jumps up to the line above
      sit: true, // sits on the end of a line
      hopOff: true, // hops off the end of a line
      cursor: true, // turns to look at the cursor
      dropIn: true, // drops in from the top of the screen at the start
    },
    energy: 0.5, // 0 to 1: how much he walks rather than stands and sits
    adventure: 0.5, // 0 to 1: how often he climbs, jumps and hops off
    head: null, // an image for his head: a URL, an <img> or a <canvas>
    headSize: null, // head size, 1 is the drawn head. Defaults to 1.6 with an image.
    headShape: "auto", // "circle": cut the picture into a circle. "cutout": draw it whole, for a head cut out on a see-through background. "auto": cutout if its corners are see-through.
    everyLine: true, // walks on every line, his head poking up past the one above. false: only where his head fits, dropping through lines set close together.
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const chance = (p) => Math.random() < p;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const smooth = (k) => k * k * (3 - 2 * k);
  const mix = (a, b, k) => a.map(([x, y], i) => [x + (b[i][0] - x) * k, y + (b[i][1] - y) * k]);

  // 0 gives lo, 0.5 gives 1, 1 gives hi
  const dial = (v, lo, hi) => (v < 0.5 ? lo + (1 - lo) * v * 2 : 1 + (hi - 1) * (v - 0.5) * 2);

  function create(opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    o.behaviors = Object.assign({}, DEFAULTS.behaviors, opts.behaviors);
    const S = clamp(+o.size || 1, 0.5, 3);
    const root = document.documentElement;
    const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = o.reducedMotion !== "ignore" && motionQuery.matches;

    // Every listener goes through on(), so destroy() can take them all off
    const offs = [];
    function on(target, type, fn, options) {
      target.addEventListener(type, fn, options);
      offs.push(() => target.removeEventListener(type, fn, options));
    }

    // ---- Canvas ----
    // The canvas sits in the page rather than being fixed to the screen, so a
    // scroll moves it together with the text and he can't trail behind. It
    // covers the screen plus a margin above and below and is moved as you
    // scroll. The layer around it is cut to the page's height so the canvas
    // never makes the page longer.
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = `position:absolute;left:0;top:0;height:0;overflow:hidden;pointer-events:none;z-index:${o.zIndex}`;
    const cv = document.createElement("canvas");
    cv.style.cssText = "position:absolute;left:0;top:0;pointer-events:none";
    layer.appendChild(cv);
    document.body.appendChild(layer);
    const ctx = cv.getContext("2d");

    // W x CH: canvas size in CSS px. VY: its top in page coordinates.
    let W, H, CH, dpr, VY = 0, docH = 0;
    function resize() {
      dpr = devicePixelRatio || 1;
      W = root.clientWidth;
      H = innerHeight;
      CH = Math.ceil(H * 1.8);
      cv.width = W * dpr;
      cv.height = CH * dpr;
      cv.style.width = W + "px";
      cv.style.height = CH + "px";
      layer.style.width = W + "px";
    }
    resize();
    function place() {
      const y = clamp(Math.round(scrollY - H * 0.4), 0, Math.max(0, docH - CH));
      if (y !== VY) { VY = y; cv.style.transform = `translateY(${y}px)`; }
    }
    // If the body is positioned, the layer is placed relative to it, not the page
    function anchor() {
      const bs = getComputedStyle(document.body);
      let x = 0, y = 0;
      if (bs.position !== "static") {
        const r = document.body.getBoundingClientRect();
        x = r.left + scrollX + parseFloat(bs.borderLeftWidth);
        y = r.top + scrollY + parseFloat(bs.borderTopWidth);
      }
      layer.style.left = -x + "px";
      layer.style.top = -y + "px";
    }

    // ink: his color. paper: the page behind him, to fill speech bubbles
    let ink = "#000", paper = "#fff";
    function pickColor() {
      paper = "#fff";
      for (const el of [document.body, root]) {
        const bg = getComputedStyle(el).backgroundColor;
        if (bg && bg !== "transparent" && !/,\s*0\)$/.test(bg)) { paper = bg; break; }
      }
      if (o.color) { ink = o.color; return; }
      const el = document.querySelector(o.selector) || document.body;
      ink = getComputedStyle(el).color || "#000";
    }

    // ---- Events ----
    const listeners = new Map();
    function emit(name, detail = {}) {
      for (const fn of listeners.get(name) || []) {
        try { fn(detail); } catch (e) { setTimeout(() => { throw e; }); } // a broken listener mustn't stop him
      }
    }

    // ---- Body ----
    // Sizes in px at size 1. The hip is the origin and y grows downward.
    const THIGH = 7 * S, SHIN = 7 * S, LEG = THIGH + SHIN, UPPER = 6.5 * S, FORE = 6.5 * S;
    const NECK = 11 * S, SHOULDER = 9.5 * S;
    const LW = Math.max(1.5, 2 * S); // line width
    const G = 2200, WALK = 30 * S;
    // The head can change size while he runs (a picture head is bigger), so
    // these are worked out again when it does
    let HS, HEAD_R, HEAD_Y, HEAD_W, TIGHT, LEDGE_GAP;
    function sizeHead() {
      HS = clamp(+o.headSize || (o.head ? 1.6 : 1), 0.6, 2.5);
      HEAD_R = HEAD_W = 6.5 * S * HS;
      HEAD_Y = NECK + HEAD_R - 0.5 * S;
      TIGHT = LEG + HEAD_Y + HEAD_R + 4 * S; // least room over a line he can stand in
      LEDGE_GAP = Math.ceil(HEAD_W) + 4 * S; // where he stands below a ledge: head clear of its letters
    }
    sizeHead();

    // ---- Ground: the real top of every letter, in page coordinates ----
    // The browser only gives a box per character, whose top sits above the
    // letter. Each glyph is drawn once off screen and scanned column by column
    // for the top of its ink, so an "h" is tall only over its stem and
    // x-height over its shoulder, a "T" is tall across its bar, and so on.
    const mcv = document.createElement("canvas");
    const mctx = mcv.getContext("2d", { willReadFrequently: true });
    const glyphCache = new Map();
    const GS = 4; // scan at 4x for sub-pixel tops
    function glyph(font, ch) {
      const key = font + "\u0000" + ch;
      let v = glyphCache.get(key);
      if (v) return v;
      mctx.font = font;
      const m = mctx.measureText(ch);
      const asc = m.actualBoundingBoxAscent, pad = 3;
      const w = Math.ceil(m.width + Math.max(0, m.actualBoundingBoxRight - m.width)) + pad * 2;
      const h = Math.ceil(asc + Math.max(0, m.actualBoundingBoxDescent)) + pad * 2;
      let runs = null;
      if (w > 0 && h > 0 && w < 200 && h < 200) {
        mcv.width = w * GS;
        mcv.height = h * GS;
        mctx.setTransform(GS, 0, 0, GS, 0, 0);
        mctx.font = font;
        mctx.textBaseline = "alphabetic";
        mctx.fillText(ch, pad, pad + asc);
        const d = mctx.getImageData(0, 0, mcv.width, mcv.height).data, W4 = mcv.width;
        runs = [];
        for (let c = 0; c < w; c++) {
          // First row from the top with solid ink anywhere in this pixel column
          let top = -1;
          for (let y = 0; y < mcv.height && top < 0; y++) {
            for (let k = 0; k < GS; k++) if (d[(y * W4 + c * GS + k) * 4 + 3] > 110) { top = y; break; }
          }
          if (top < 0) continue;
          const ht = pad + asc - top / GS, x = c - pad; // height above the baseline, x from the glyph's origin
          const last = runs[runs.length - 1];
          // Columns of about the same height make one run
          if (last && last[1] === x && Math.abs(last[2] - ht) < 0.8) { last[1] = x + 1; last[2] = Math.max(last[2], ht); }
          else runs.push([x, x + 1, ht]);
        }
        if (!runs.length) runs = null;
      }
      v = [asc, m.fontBoundingBoxAscent, runs];
      glyphCache.set(key, v);
      return v;
    }

    // plats: one per line of text, with segs, the letter tops along it.
    // floor: the bottom of the page.
    let plats = [], floor = { floor: true, l: 6, r: 600, y: 600 };

    function measure() {
      const sx = scrollX, sy = scrollY, out = [];
      const range = document.createRange();
      for (const el of document.querySelectorAll(o.selector)) {
        // Text inside another matched element is measured with that one
        if (el.parentElement && el.parentElement.closest(o.selector)) continue;
        // Skip text that isn't shown
        if (el.closest("details:not([open])") && !el.closest("summary")) continue;
        if (el.checkVisibility && !el.checkVisibility()) continue;
        if (layer.contains(el)) continue;
        const lines = [];
        const lineAt = (base) => {
          let L = lines.find((L) => Math.abs(L.base - base) < 4);
          if (!L) lines.push((L = { base, segs: [] }));
          return L;
        };
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent;
          if (!text.trim()) continue;
          const cs = getComputedStyle(n.parentElement);
          if (cs.visibility === "hidden") continue;
          const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          for (let i = 0; i < text.length; ) {
            const len = text.codePointAt(i) > 0xffff ? 2 : 1;
            const ch = text.slice(i, i + len);
            if (!/\s/.test(ch)) {
              range.setStart(n, i);
              range.setEnd(n, i + len);
              const q = range.getClientRects()[0];
              if (q && q.width > 0.5) {
                const [asc, fontAsc, runs] = glyph(font, ch);
                const base = q.top + fontAsc, L = lineAt(base);
                if (!runs) L.segs.push({ l: q.left + sx, r: q.right + sx, top: base - asc + sy });
                // The letter's outline, a run at a time, kept inside its box
                else for (const [a, b, ht] of runs) {
                  const l = Math.max(q.left, q.left + a), r = Math.min(q.right, q.left + b);
                  if (r - l > 0.2) L.segs.push({ l: l + sx, r: r + sx, top: base - ht + sy });
                }
              }
            }
            i += len;
          }
        }
        // Inline images are ground too
        for (const img of el.querySelectorAll("img")) {
          const q = img.getBoundingClientRect();
          if (!q.width) continue;
          const L = lines.find((L) => L.base > q.top - 2 && L.base < q.bottom + 6);
          if (L) L.segs.push({ l: q.left + sx, r: q.right + sx, top: q.top + sy });
        }
        for (const L of lines) {
          if (!L.segs.length) continue;
          L.segs.sort((a, b) => a.l - b.l);
          // The line's usual letter height (x-height, mostly): where his feet prefer to go
          const tops = L.segs.map((g) => g.top).sort((a, b) => a - b);
          out.push({
            xh: tops[Math.floor(tops.length * 0.6)],
            el,
            l: L.segs[0].l,
            r: Math.max(...L.segs.map((g) => g.r)),
            y: tops[0],
            base: L.base + sy,
            segs: L.segs,
          });
        }
      }
      plats = out;
      pickColor();
      anchor();
      layer.style.height = "0px";
      docH = Math.max(root.scrollHeight, innerHeight);
      layer.style.height = docH + "px";
      floor = { floor: true, l: 6, r: root.clientWidth - 6, y: docH - 2 };
      rebind();
      wake();
    }

    // Height of the ground under x: the tallest letter under his feet,
    // bridging the small gaps between words
    function surface(p, x, hw = 3) {
      if (p.floor) return p.y;
      let best = Infinity, left = null, right = null;
      for (const g of p.segs) {
        if (g.r < x - hw) { left = g; continue; }
        if (g.l > x + hw) { right = g; break; }
        best = Math.min(best, g.top);
      }
      if (best === Infinity) best = Math.min(left ? left.top : Infinity, right ? right.top : Infinity);
      return best === Infinity ? p.y : best;
    }

    // What a foot in the air has to clear at x: the tallest letter right
    // there. Over the narrow gap between two letters, the taller of them.
    // Over a space between words, nothing.
    function clearance(p, x, hw = 1) {
      if (p.floor) return p.y;
      let best = Infinity, left = null, right = null;
      for (const g of p.segs) {
        if (g.r < x - hw) { if (!left || g.r > left.r) left = g; continue; }
        if (g.l > x + hw) { right = g; break; }
        best = Math.min(best, g.top);
      }
      if (best === Infinity && left && right && right.l - left.r < 5 * S) best = Math.min(left.top, right.top);
      return best;
    }

    // Space between the ground under x and the line of text above it
    function headroom(p, x) {
      const top = surface(p, x);
      let above = -Infinity;
      for (const q of plats) {
        if (q === p || q.base >= top - 1 || q.r < x - 8 || q.l > x + 8) continue;
        above = Math.max(above, q.base);
      }
      return above === -Infinity ? Infinity : top - (above + 4);
    }
    const roomy = (p, x) => p.floor || headroom(p, x) >= (o.everyLine ? 0 : TIGHT);

    // After a layout change, put him back on the same line of the same element
    function rebind() {
      const old = s.plat;
      if (!old) return;
      let p = floor;
      if (old.floor && floor.y > old.y + 1) { fallFree(); return; } // page grew: free fall
      if (!old.floor) {
        const same = plats.filter((q) => q.el === old.el);
        if (!same.length) { fallFree(); return; }
        p = same.reduce((a, b) => (Math.abs(b.y - old.y) < Math.abs(a.y - old.y) ? b : a));
      }
      s.plat = p;
      if (s.mode === "sit") { s.x = edgeX(p, s.dir); s.y = surface(p, s.x, 2); }
      else { s.x = clamp(s.x, p.l + 3, p.r - 3); s.y = surface(p, s.x) - LEG; }
      s.gt = null;
    }

    // ---- State ----
    const s = {
      mode: "none", // walk | idle | sit | crouch | air | land | climb | held
      x: 0, y: 0, vx: 0, vy: 0, dir: 1, rot: 0, w: 0,
      t: 0, modeT: 0, timer: 0, kind: "stand",
      plat: null, target: null, intent: null, after: null, cl: null, ax: 0,
      blinkT: 3, lastMove: -99, lastNotice: -99, lookAt: null,
      gaze: 0, watchUntil: 0, watchNext: 0, floorT: 0, heldT: 0,
      ikH: 0, ikT: 0, ikG: null, ikV: null, gt: null, blend: null, lastP: null, lastPT: -9,
      // What drives his choices: tired builds up as he walks and goes as he
      // rests; platT is how long he's been on this line, and he gets bored of it
      tired: 0, platT: 0, task: null, bubble: null, headPt: null,
    };

    // The energy and adventure options, moved by how tired and bored he is
    const energy = () => clamp(o.energy - 0.45 * s.tired, 0, 1);
    const adventure = () => clamp(o.adventure + clamp((s.platT - 25) / 80, 0, 0.35), 0, 1);
    const can = (b) => o.behaviors[b] !== false;

    function setMode(m) {
      // Remember the pose he's in, to ease out of it
      s.blend = s.lastP && s.t - s.lastPT < 0.1 ? s.lastP : null;
      const was = s.mode;
      s.mode = m;
      s.modeT = 0;
      if (was !== m) emit("mode", { mode: m, was });
    }
    function stand(p) {
      if (p !== s.plat) s.platT = 0;
      s.plat = p;
      s.y = surface(p, s.x) - LEG;
    }
    function edgeX(p, dir) { return dir > 0 ? p.r - 6 * S : p.l + 6 * S; } // seat: hips well onto the last letter
    function idle(kind, dur) { setMode("idle"); s.kind = kind; s.timer = dur ?? rand(1.2, 3.5) * dial(energy(), 1.8, 0.5); }
    function walkOn(dir, dur) { setMode("walk"); if (dir) s.dir = dir; s.timer = dur ?? rand(2, 6) * dial(energy(), 0.6, 1.6); }
    function sitAtEdge(dur) {
      setMode("sit");
      s.x = edgeX(s.plat, s.dir);
      s.y = surface(s.plat, s.x, 2);
      s.intent = null;
      s.timer = dur ?? rand(6, 14) * dial(energy(), 1.6, 0.5);
      emit("sit", { element: s.plat.el });
    }
    function crouchThen(fn, dur = 0.16) { setMode("crouch"); s.timer = dur; s.after = fn; }
    // Jump so the hips reach (tx, ty) after T seconds
    function jumpTo(tx, ty, T, target) {
      setMode("air");
      s.plat = null;
      s.vx = (tx - s.x) / T;
      s.vy = (ty - s.y) / T - 0.5 * G * T;
      if (Math.abs(s.vx) > 5) s.dir = Math.sign(s.vx);
      s.target = target;
      emit("jump");
    }
    function fallFree() { setMode("air"); s.plat = null; s.target = null; s.intent = null; }

    function choose() {
      const fl = s.plat && s.plat.floor;
      if (reduce) { idle("stand", Infinity); return; }
      // At the bottom of the page he looks about for a bit, then heads back up.
      // This one ignores the jump option, or he'd be stuck down there.
      if (fl && s.t > s.floorT && tryLeapUp()) return;
      const adv = dial(adventure(), 0.15, 2.2);
      if (can("climb") && chance((fl ? 0.3 : 0.16) * adv) && tryClimb()) return;
      if (can("jump") && chance((fl ? 0.25 : 0.08) * adv) && tryJumpUp()) return;
      if (s.mode === "walk" || chance(clamp(0.35 * dial(energy(), 2.2, 0.3), 0, 0.9))) { idle(chance(0.5) ? "stand" : "look"); return; }
      walkOn(chance(0.4) ? -s.dir : s.dir);
    }

    const bounds = (p) => [p.l + 3, p.r - 3];

    function atEdge() {
      const p = s.plat;
      emit("edge", { element: p.el || null });
      if (s.task && s.task.kind === "sit") { sitAtEdge(s.task.dur); done(true); return; }
      if (s.task) { idle("look", 0.3); return; } // off course: the task works it out again
      if (p.floor) { s.dir *= -1; idle("look", rand(0.6, 1.4)); return; }
      const adv = dial(adventure(), 0.15, 2.2);
      if (can("climb") && chance(0.3 * adv) && tryClimbDown()) return;
      // Sit, turn round or hop off, weighted by his mood
      const w = [can("sit") ? 0.4 * dial(energy(), 1.6, 0.4) : 0, 0.35, can("hopOff") ? 0.25 * adv : 0];
      let r = Math.random() * (w[0] + w[1] + w[2]);
      if ((r -= w[0]) < 0) sitAtEdge();
      else if ((r -= w[1]) < 0) { s.dir *= -1; idle("look", rand(0.6, 1.4)); }
      else crouchThen(() => { fallFree(); s.vx = s.dir * rand(60, 110); s.vy = -rand(260, 380); emit("jump"); }); // hop off
    }

    // ---- Climbing onto the line above, from just past the end of it ----
    // He grabs the last letter, hangs, pulls up, gets a knee over and stands.
    function clear(x, top, bottom, skip) {
      return !plats.some((q) => !skip.includes(q) && q.r > x - 9 * S && q.l < x + 9 * S && q.base > top && q.y < bottom);
    }
    function tryClimb() {
      const cur = s.plat;
      if (!cur) return false;
      const [lo, hi] = bounds(cur), opts = [];
      for (const p of plats) {
        if (p === cur || p.r - p.l < 30) continue;
        for (const e of [1, -1]) {
          const edge = e > 0 ? p.r : p.l, xs = edge + e * LEDGE_GAP;
          if (xs < lo || xs > hi || Math.abs(xs - s.x) > 240) continue;
          const hy = surface(p, edge - e * 3, 2), feet = surface(cur, xs), h = feet - hy;
          if (h < 22 * S || h > 66 * S || !roomy(p, edge - e * 12 * S) || !roomy(p, edge - e * 4 * S)) continue; // room to get his head over
          if (!clear(xs, hy - 12 * S, feet - 1, [p, cur])) continue; // nothing else in the way
          let ok = true; // the walk there mustn't drop him through his line
          for (let x = s.x; Math.abs(x - xs) > 10; x += Math.sign(xs - x) * 6) if (!roomy(cur, x)) { ok = false; break; }
          if (ok) opts.push({ p, e, edge, xs, hy });
        }
      }
      if (!opts.length) return false;
      s.cl = pick(opts);
      if (Math.abs(s.cl.xs - s.x) < 3) { startClimb(); return true; }
      walkOn(s.cl.xs > s.x ? 1 : -1, Infinity);
      s.intent = "climb";
      s.ax = s.cl.xs;
      return true;
    }
    // Climbing down is the same climb played backwards: knee over the edge,
    // lower himself until he hangs from the last letter, drop to the line below
    function tryClimbDown() {
      const p = s.plat, e = s.dir;
      if (!p || p.floor) return false;
      const edge = e > 0 ? p.r : p.l, xs = edge + e * LEDGE_GAP, hy = surface(p, edge - e * 3, 2);
      for (const q of [...plats, floor]) {
        if (q === p || (!q.floor && (xs < q.l + 3 || xs > q.r - 3))) continue;
        const [lo, hi] = bounds(q);
        if (xs < lo || xs > hi) continue;
        const feet = surface(q, xs), h = feet - hy;
        if (h < 22 * S || h > 66 * S || !clear(xs, hy - 12 * S, feet - 1, [p, q])) continue;
        s.cl = { p: q, top: p, e, edge, xs, hy, down: true };
        startClimb();
        return true;
      }
      return false;
    }
    function startClimb() {
      const c = s.cl, { e, edge, hy } = c, p = c.down ? c.top : c.p;
      s.intent = null;
      if (!plats.includes(c.p) && c.p !== floor) { idle("look", 0.8); return; } // the page moved
      s.dir = -e;
      // Going down, the climb starts where he'll land and ends where he stands now
      const x0 = c.down ? c.xs : s.x, y0 = c.down ? surface(c.p, c.xs) - LEG : s.y;
      const endX = c.down ? s.x : edge - e * 12 * S;
      const L = UPPER + FORE; // arms straight up to the corner at about 45 degrees
      const hang = { x: edge + e * (0.735 * L - 3.85 * S), y: hy + 0.71 * L + 9.2 * S };
      const K = (t, x, y, lean, ph) => ({ t, x, y, lean, ph });
      const tail = (t) => [
        K(t + 0.38, edge + e * S, hy + 3 * S, 0.4, "pull"), // chest up to the letters, head clear above them
        K(t + 0.68, edge - e * 4 * S, hy - 6 * S, 0.5, "mantle"), // knee up, hips over
        K(t + 1.0, endX, surface(p, endX) - LEG, 0.02, "stand"),
      ];
      c.keys = y0 > hang.y + 1
        // Too high to reach: crouch, jump, hang for a moment
        ? [K(0, x0, y0, 0.02), K(0.14, x0, y0 + 3 * S, 0.15, "crouch"), K(0.36, hang.x, hang.y, -0.25, "hop"), K(0.64, hang.x, hang.y, -0.25, "hang"), ...tail(0.64)]
        // Low ledge: reach up and scramble straight over
        : [K(0, x0, y0, 0.02), K(0.22, x0, y0, 0.1, "reach"), ...tail(0.22)];
      c.T = c.keys[c.keys.length - 1].t;
      setMode("climb");
      s.plat = null;
      emit("climb", { direction: c.down ? "down" : "up", element: c.p.el || null });
      climb(); // set the first pose now, so the next frame has one
    }
    function climb() {
      const c = s.cl, K = c.keys, T = c.down ? Math.max(0, c.T - s.modeT) : s.modeT;
      let i = 1;
      while (i < K.length - 1 && T >= K[i].t) i++;
      const a = K[i - 1], b = K[i], k = clamp((T - a.t) / (b.t - a.t), 0, 1);
      const e = b.ph === "hop" ? 1 - (1 - k) * (1 - k) : smooth(k);
      s.x = a.x + (b.x - a.x) * e;
      s.y = a.y + (b.y - a.y) * e;
      if (b.ph === "hang") s.x += Math.sin(k * Math.PI * 2) * 1.5 * S * c.e; // a little swing
      c.ph = b.ph; c.k = k; c.lean = a.lean + (b.lean - a.lean) * e;
      if (s.modeT >= c.T) {
        if (!plats.includes(c.p) && c.p !== floor) { fallFree(); return; }
        stand(c.p);
        if (c.down) s.dir = c.e; // turns back round
        idle("look", 0.8);
      }
    }

    // Two-bone reach from (sx, sy) toward (tx, ty), in his facing frame.
    // Returns [first angle, bend] as the pose arrays use them. back: bend
    // the joint backward (elbows) rather than forward (knees).
    function reach(sx, sy, tx, ty, L1, L2, back) {
      let dx = tx - sx, dy = ty - sy;
      const d = Math.hypot(dx, dy), dc = clamp(d, 0.5, L1 + L2 - 0.01);
      dx *= dc / (d || 1); dy *= dc / (d || 1);
      const base = Math.atan2(dx, dy), al = Math.acos(clamp((L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc), -1, 1));
      // Of the two ways the joint can bend, take the one toward the back (or front)
      const opts = [base + al, base - al].map((a1) => {
        const jx = L1 * Math.sin(a1), jy = L1 * Math.cos(a1);
        return [a1, Math.atan2(dx - jx, dy - jy), jx];
      });
      const [a1, a2] = (opts[0][2] < opts[1][2]) === back ? opts[0] : opts[1];
      return [a1, a2 - a1];
    }

    // Jump up to a line of text above him, always off to one side so the
    // jump is an arc rather than straight up
    function tryJumpUp() {
      const feet = s.y + LEG;
      const opts = plats.filter((p) => p.y < feet - 18 * S && p.y > feet - 150 && p.r > s.x - 160 && p.l < s.x + 160 && p.r - p.l > 24);
      if (!opts.length) return false;
      const p = pick(opts), d = rand(35, 90);
      for (const dir of chance(0.7) ? [s.dir, -s.dir] : [-s.dir, s.dir]) {
        const tx = s.x + dir * d;
        if (tx < p.l + 8 || tx > p.r - 8 || !roomy(p, tx)) continue;
        s.dir = dir;
        const rise = feet - surface(p, tx);
        crouchThen(() => jumpTo(tx, surface(p, tx) - LEG, 0.5 + rise / 900 + d / 1200, p), 0.22);
        return true;
      }
      return false;
    }

    // From the bottom of the page, a big jump back up onto the lowest line
    function tryLeapUp() {
      const feet = s.y + LEG;
      // The lowest line with room to stand on, as near above him as it can be
      const opts = plats.filter((p) => p.y < feet - 18 * S && p.r - p.l > 40).sort((a, b) => b.base - a.base);
      let p = null, tx = null;
      for (const q of opts) {
        const x0 = clamp(s.x, q.l + 10, q.r - 10);
        for (let d = 0; d < q.r - q.l && tx == null; d += 8) {
          for (const x of d ? [x0 - d, x0 + d] : [x0]) {
            if (x > q.l + 8 && x < q.r - 8 && roomy(q, x)) { tx = x; break; }
          }
        }
        if (tx != null) { p = q; break; }
      }
      if (!p) return false;
      const ty = surface(p, tx) - LEG, up = 24 * S;
      const T = Math.sqrt((2 * Math.max(0, s.y - ty + up)) / G) + Math.sqrt((2 * up) / G);
      s.dir = tx >= s.x ? 1 : -1;
      crouchThen(() => jumpTo(tx, ty, T, p), 0.28);
      return true;
    }

    // ---- Cursor ----
    // Turn to look at the cursor when it comes close
    function notice() {
      if (!can("cursor") || s.task || ptr.sx == null || s.t - s.lastNotice < 8 || s.t - s.lastMove > 1) return false;
      if (!cursorNear(110)) return false;
      s.lastNotice = s.t;
      s.dir = ptr.sx + scrollX >= s.x ? 1 : -1;
      idle("look", 1.6);
      return true;
    }
    function cursorNear(r) {
      if (ptr.sx == null) return false;
      const dx = ptr.sx + scrollX - s.x, dy = ptr.sy + scrollY - (s.y - HEAD_Y);
      return dx * dx + dy * dy < r * r;
    }
    // Now and then he watches the cursor for a few seconds, head tipped a
    // little toward it
    function gaze(dt) {
      let target = 0;
      const calm = (s.mode === "idle" && (s.kind === "stand" || s.kind === "look")) || s.mode === "walk" || s.mode === "sit";
      if (s.lookAt && s.t > s.lookAt.until) s.lookAt = null;
      let tx = null, ty;
      if (s.lookAt) { tx = s.lookAt.x; ty = s.lookAt.y; }
      else if (calm && !reduce && can("cursor") && ptr.sx != null && s.t - s.lastMove < 4) {
        const px = ptr.sx + scrollX, py = ptr.sy + scrollY;
        if (Math.hypot(px - s.x, py - (s.y - HEAD_Y)) < 260) {
          if (s.t > s.watchUntil && s.t > s.watchNext && chance(dt * 0.5)) {
            s.watchUntil = s.t + rand(2, 5);
            s.watchNext = s.watchUntil + rand(3, 9);
          }
          if (s.t < s.watchUntil) { tx = px; ty = py; }
        }
      }
      if (calm && tx != null) {
        const dx = (tx - s.x) * s.dir, dy = ty - (s.y - HEAD_Y), d = Math.hypot(dx, dy);
        // Toward it sideways, and a touch more when it's up high
        if (d > 4) target = clamp((dx / d) * (0.2 + 0.1 * Math.max(0, -dy / d)), -0.26, 0.26);
      }
      s.gaze += (target - s.gaze) * Math.min(1, dt * 7);
      if (Math.abs(s.gaze) < 0.004 && !target) s.gaze = 0;
    }

    // ---- Simulation ----
    function step(dt) {
      act(dt);
      gaitStep(dt);
    }
    function act(dt) {
      s.t += dt;
      s.modeT += dt;
      if ((s.blinkT -= dt) < -0.13) s.blinkT = rand(2, 6);
      if (s.bubble && s.t > s.bubble.until) { const b = s.bubble; s.bubble = null; b.resolve(); }
      // Walking tires him out over about a minute; sitting is the quickest rest
      if (s.mode === "walk") s.tired = Math.min(1, s.tired + dt / 60);
      else if (s.mode === "sit") s.tired = Math.max(0, s.tired - dt / 12);
      else if (s.mode === "idle") s.tired = Math.max(0, s.tired - dt / 40);
      if (s.plat) s.platT += dt;
      gaze(dt);
      switch (s.mode) {
        case "none": return;
        case "held": return held(dt);
        case "climb": return climb();
        case "air": return air(dt);
        case "sit": return sit(dt);
      }
      // Everything else stands on a line of text
      ground(dt);
      switch (s.mode) {
        case "crouch":
          if ((s.timer -= dt) <= 0) s.after();
          return;
        case "land":
          if ((s.timer -= dt) <= 0) afterLanding();
          return;
        case "walk": return walk(dt);
        case "idle":
          s.timer -= dt;
          if (s.task && !s.task.busy) { runTask(); return; }
          if (s.kind !== "look" && notice()) return;
          if (s.timer <= 0) {
            if (s.task && s.task.kind === "wave") done(true);
            choose();
          }
          return;
      }
    }

    // ---- Things you ask him to do ----
    // One at a time. A task waits until he's standing on a line, then takes
    // over from his own choices until it's done. Anything that gets in the
    // way (being picked up, a new task) ends it with false.
    function done(ok) {
      const t = s.task;
      if (!t) return;
      s.task = null;
      t.resolve(ok);
    }
    function ask(kind, extra) {
      done(false);
      if (dead || (reduce && kind !== "say")) return Promise.resolve(false);
      return new Promise((resolve) => {
        s.task = Object.assign({ kind, resolve, tries: 0 }, extra);
        if (s.mode === "held" || s.mode === "none") { done(false); return; }
        if (s.mode === "sit") {
          if (kind === "sit") { if (extra.dur) s.timer = extra.dur; done(true); return; }
          getUp();
        }
        if (s.mode === "walk") { s.intent = null; idle("stand", 0.5); }
        wake();
      });
    }
    function getUp() {
      s.dir *= -1;
      s.x += s.dir * 4 * S;
      stand(s.plat);
      idle("stand", 0.4);
    }
    // Where on the page a target is: the line to stand on and a spot on it
    function locate(target) {
      if (typeof target === "string") target = document.querySelector(target);
      let p = null, want;
      if (target instanceof Element) {
        const q = target.getBoundingClientRect(), top = q.top + scrollY, bottom = q.bottom + scrollY;
        const l = q.left + scrollX, r = q.right + scrollX;
        p = plats.find((p) => (p.el === target || target.contains(p.el) || p.el.contains(target)) &&
          p.base > top - 2 && p.y < bottom + 2 && p.r > l && p.l < r) || null;
        // The middle of the words, for a block (its box is often much wider);
        // the middle of the element, for a link or the like inside a line
        want = p && (p.el === target || target.contains(p.el)) ? (p.l + p.r) / 2 : (l + r) / 2;
      } else if (target && isFinite(target.x)) {
        want = target.x;
        const y = isFinite(target.y) ? target.y : s.y;
        let best = Infinity;
        for (const q of plats) {
          if (want < q.l || want > q.r) continue;
          const d = Math.abs(q.y - y);
          if (d < best) { best = d; p = q; }
        }
      }
      if (!p) return null;
      // The nearest spot with room to stand
      const x0 = clamp(want, p.l + 8, p.r - 8);
      for (let d = 0; d < p.r - p.l; d += 4) {
        for (const x of d ? [x0 - d, x0 + d] : [x0]) if (x > p.l + 6 && x < p.r - 6 && roomy(p, x)) return { p, x };
      }
      return null;
    }
    // Called whenever he's standing about with a task: starts or carries on with it
    function runTask() {
      const t = s.task, p = s.plat;
      if (++t.tries > 6) { done(false); return; }
      switch (t.kind) {
        case "walkTo": {
          const at = locate(t.target);
          if (!at) { done(false); return; }
          if (at.p === p) {
            if (Math.abs(at.x - s.x) < 3) { done(true); idle("look", t.stay ?? rand(1.5, 3)); emit("arrive"); return; }
            t.x = at.x;
            walkOn(at.x > s.x ? 1 : -1, Infinity);
            return;
          }
          // On another line: jump straight there
          const ty = surface(at.p, at.x) - LEG, T = clamp(0.42 + Math.hypot(at.x - s.x, ty - s.y) / 1500, 0.45, 1.2);
          s.dir = at.x >= s.x ? 1 : -1;
          crouchThen(() => jumpTo(at.x, ty, T, at.p), 0.22);
          return;
        }
        case "sit": {
          if (p.floor) { done(false); return; }
          const [lo, hi] = bounds(p);
          walkOn(hi - s.x < s.x - lo ? 1 : -1, Infinity);
          return;
        }
        case "jump":
          if (t.jumped) { done(true); return; }
          t.jumped = true;
          if (!tryJumpUp()) crouchThen(() => jumpTo(s.x + s.dir * 4 * S, s.y, 0.5, p), 0.2); // a hop on the spot
          return;
        case "wave":
          t.busy = true;
          idle("wave", t.dur);
          emit("wave");
          return;
      }
    }

    // Follow the letter tops
    function ground(dt) {
      const ty = surface(s.plat, s.x) - LEG;
      s.y += (ty - s.y) * Math.min(1, dt * 30);
    }

    function afterLanding() {
      s.intent = null;
      if (s.plat.floor) s.floorT = s.t + rand(4, 10);
      idle(chance(0.5) ? "look" : "stand", rand(0.6, 1.4));
    }

    function walk(dt) {
      const p = s.plat;
      s.x += s.dir * WALK * dt;
      s.timer -= dt;
      if (s.intent === "climb" && (s.dir > 0 ? s.x >= s.ax : s.x <= s.ax)) { s.x = s.ax; startClimb(); return; }
      const t = s.task;
      if (t && t.kind === "walkTo" && t.x != null && (s.dir > 0 ? s.x >= t.x : s.x <= t.x)) {
        s.x = t.x;
        t.x = null;
        idle("stand", 0.1); // the next look at the task finds him there
        return;
      }
      const [lo, hi] = bounds(p);
      if (s.dir > 0 ? s.x >= hi : s.x <= lo) { s.x = clamp(s.x, lo, hi); atEdge(); return; }
      // Text right above his head: drop through to the next line with room
      if (!roomy(p, s.x)) { fallFree(); s.vx = s.dir * WALK; return; }
      if (!s.intent && notice()) return;
      if (s.timer <= 0) choose();
    }

    function sit(dt) {
      s.timer -= dt;
      if (s.timer > 0 || reduce) return;
      if (chance(clamp(0.45 * dial(energy(), 0.6, 1.5), 0, 1))) {
        getUp();
        walkOn(s.dir, rand(1.5, 4));
      } else s.timer = rand(6, 14) * dial(energy(), 1.6, 0.5);
    }

    // Held by the head: he hangs under the cursor and swings as it moves
    function held(dt) {
      s.heldT += dt;
      const { vx } = pointerVelocity();
      const target = clamp(vx * 0.0022, -1.3, 1.3);
      s.w += ((target - s.rot) * 120 - s.w * 7) * dt;
      s.rot += s.w * dt;
      const hx = ptr.sx + scrollX, hy = ptr.sy + scrollY;
      s.x = hx - HEAD_Y * Math.sin(s.rot);
      s.y = hy + HEAD_Y * Math.cos(s.rot);
    }

    function air(dt) {
      const prevFeet = s.y + LEG;
      s.x += s.vx * dt;
      s.y += s.vy * dt + 0.5 * G * dt * dt; // exact for constant gravity, so jumps land where aimed
      s.vy += G * dt;
      s.w += (-s.rot * 80 - s.w * 6) * dt; // swings back upright
      s.rot += s.w * dt;
      if (s.x < floor.l + 2) { s.x = floor.l + 2; s.vx = Math.abs(s.vx) * 0.5; }
      if (s.x > floor.r - 2) { s.x = floor.r - 2; s.vx = -Math.abs(s.vx) * 0.5; }
      const ceil = HEAD_Y + HEAD_R + 2;
      if (s.y < ceil && s.vy < 0) { s.y = ceil; s.vy = -s.vy * 0.4; }
      if (s.vy <= 0) return;
      const feet = s.y + LEG;
      if (feet > floor.y + 2) { s.y = floor.y - LEG; land(floor); return; }
      const cands = s.target ? [s.target, floor] : [...plats, floor];
      for (const p of cands) {
        if (!p.floor && (s.x < p.l || s.x > p.r)) continue;
        if (!roomy(p, s.x)) continue; // no room to stand: fall through
        const top = surface(p, s.x);
        if (prevFeet <= top + 0.5 && feet >= top) { land(p); return; }
      }
      if (s.target && s.y > s.target.y + 80) s.target = null; // missed: land anywhere
    }

    function land(p) {
      stand(p);
      if (s.vy > 1100) { s.vy *= -0.3; s.vx *= 0.5; s.plat = null; return; } // bounce
      s.vx = s.vy = s.rot = s.w = 0;
      s.target = null;
      setMode("land");
      s.timer = 0.28;
      emit("land", { element: p.el || null });
    }

    // ---- Poses ----
    // legs: [thigh angle, knee bend]; arms: [upper angle, elbow bend].
    // Angles are from straight down; positive points the way he faces.
    function pose() {
      const t = s.t;
      const P = {
        lean: 0.02, head: [0, 0.35 * S * Math.sin(t * 2.2)], ground: true, dy: 0,
        legs: [[0.08, 0.05], [-0.08, 0.05]],
        arms: [[0.12, 0.15], [-0.12, 0.15]],
      };
      switch (s.mode) {
        case "walk":
          P.lean = 0.07;
          P.head = [0, 0];
          break;
        case "idle":
          if (s.kind === "wave") {
            // Front arm out to the side, forearm up beside his head and going
            // side to side. A bigger head needs the elbow further out.
            const u = 2.2 - 0.6 * clamp((HS - 1) / 0.6, 0, 1);
            P.arms[0] = [u, 2.75 + 0.35 * Math.sin(s.modeT * 13) - u];
            P.head = [-0.4 * S, 0];
          }
          break;
        case "climb": {
          const c = s.cl, k = c.k, ph = c.ph, stand = { legs: P.legs, arms: P.arms };
          P.ground = false;
          P.lean = c.lean;
          P.head = ph === "hang" || ph === "hop" ? [-1.5 * S, S] : [0.5 * S, 0.2 * S]; // head back, looking up at his hands
          // Hands on the corner of the last letter; they move in as he gets over
          const gx = c.edge - c.e * S * (ph === "mantle" ? 1.5 + 5.5 * smooth(k) : ph === "stand" ? 7 : 1.5);
          const sx = Math.sin(P.lean) * SHOULDER, sy = -Math.cos(P.lean) * SHOULDER;
          const tx = (gx - s.x) * s.dir, ty = c.hy - s.y;
          const arm = (off) => reach(sx, sy, tx + off, ty, UPPER, FORE, true);
          P.arms = [arm(0), arm(-2.5 * S)];
          if (ph === "crouch") {
            P.legs = mix(stand.legs, [[0.6, 1.2], [0.45, 1.0]], smooth(k));
            P.arms = mix(stand.arms, [[-0.7, 0.4], [-0.9, 0.4]], smooth(k));
          } else if (ph === "reach") {
            P.legs = mix(stand.legs, [[0.25, 0.5], [-0.05, 0.1]], smooth(k));
            P.arms = mix(stand.arms, P.arms, smooth(k));
          } else if (ph === "hop") {
            P.legs = [[0.1, 0.15], [-0.2, 0.25]];
            P.arms = mix([[-0.6, 0.3], [-0.8, 0.3]], P.arms, smooth(clamp(k * 1.5, 0, 1)));
          } else if (ph === "hang") {
            P.legs = [[0.15 + 0.15 * Math.sin(t * 8), 0.25], [-0.05 + 0.12 * Math.sin(t * 8 + 1), 0.35]];
          } else if (ph === "pull") {
            // Front knee comes up, the other foot scrabbles at the text
            const sc = Math.sin(t * 22);
            P.legs = [[0.15 + 1.2 * smooth(k), 0.25 + 1.9 * smooth(k)], [0.15 + 0.25 * sc, 0.6 + 0.35 * sc]];
          } else if (ph === "mantle") {
            // Knee onto the letters, then the hips come up over it
            P.legs = mix([[1.35, 2.15], [0.15, 0.6]], [[0.46, 2.4], [-0.35, 0.3]], smooth(k));
          } else {
            // Stands up and lets go
            const e = smooth(k);
            P.legs = mix([[0.46, 2.4], [-0.35, 0.3]], stand.legs, e);
            P.arms = mix(P.arms, [[0.5, 0.6], [0.2, 0.6]], e);
            P.head = [0.5 * S * (1 - e), 0.2 * S * (1 - e)];
          }
          break;
        }
        case "crouch":
        case "land":
          P.legs = [[0.95, 1.7], [0.75, 1.5]];
          P.arms = [[0.7, 0.5], [-0.3, 0.5]];
          P.lean = 0.25;
          P.head = [0, 0];
          break;
        case "air":
          P.ground = false;
          P.head = [0, 0];
          if (s.vy < 0) {
            P.legs = [[0.7, 1.3], [0.2, 0.9]];
            P.arms = [[2.3, 0.3], [-2.3, 0.3]];
          } else {
            // Falling: arms up and out
            P.legs = [[0.35, 0.25], [-0.3, 0.35]];
            P.arms = [[1.9 + 0.25 * Math.sin(t * 20), 0.2], [-1.9 - 0.25 * Math.sin(t * 20 + 1), 0.2]];
          }
          break;
        case "held": {
          // Hanging limp from the head, legs trailing the swing a little
          P.ground = false;
          P.head = [0, 0];
          const sw = clamp(-s.w * 0.05, -0.5, 0.5) * s.dir;
          P.legs = [[0.05 + sw + 0.08 * Math.sin(t * 2), 0.1], [-0.05 + sw, 0.12]];
          P.arms = [[0.15 + sw, 0.1], [-0.15 + sw, 0.1]];
          break;
        }
        case "sit": {
          P.ground = false;
          P.dy = 0.5 * S;
          const th = Math.PI / 2 - 0.05, kick = reduce ? 0 : 0.35;
          P.legs = [[th, th - 0.1 - kick * Math.sin(t * 3)], [th, th - 0.1 - kick * Math.sin(t * 3 + Math.PI)]];
          P.arms = [[-0.55, -0.2], [-0.75, -0.2]];
          P.lean = -0.06;
          P.head = [0, 0.25 * S * Math.sin(t * 1.7)];
          break;
        }
      }
      if (P.ground) {
        // Lowest of feet, knees and hands touches the ground
        let low = 0;
        for (const [th, b] of P.legs) {
          const ky = THIGH * Math.cos(th);
          low = Math.max(low, ky, ky + SHIN * Math.cos(th - b));
        }
        const shy = -Math.cos(P.lean) * SHOULDER;
        for (const [u, f] of P.arms) low = Math.max(low, shy + UPPER * Math.cos(u) + FORE * Math.cos(u + f));
        P.dy = LEG - low;
        if (gaitPose(P)) { s.ikG = null; P.gait = true; }
        else footIK(P, low);
      }
      blendPose(P);
      if (P.ground) headClear(P);
      return P;
    }

    // Is there text (other than line p) inside the head at (x, y)?
    function textAt(x, y, p) {
      const hw = HEAD_W - 0.5, hh = HEAD_R - 0.5;
      for (const q of plats) {
        if (q === p || q.base < y - hh || q.l > x + hw || q.r < x - hw) continue;
        for (const g of q.segs) if (g.l < x + hw && g.r > x - hw && g.top < y + hh) return true;
      }
      return false;
    }
    // A lean or a head tilt mustn't put his head into the line above: he
    // straightens up as far as he needs to instead
    function headClear(P) {
      const p = s.plat;
      if (!p || p.floor || s.rot) return;
      const lean = P.lean, h0 = P.head[0];
      for (const k of [1, 0.6, 0.3, 0]) {
        P.lean = lean * k;
        P.head[0] = h0 * k;
        const x = s.x + s.dir * (Math.sin(P.lean) * HEAD_Y + P.head[0]);
        const y = s.y + P.dy - Math.cos(P.lean) * HEAD_Y + P.head[1];
        if (!textAt(x, y, p)) return;
      }
    }

    // ---- Feet on the letters, outside the gait ----
    // The body follows the tallest letter near his middle. Crouching or
    // landing, each foot finds the letter under it instead: the hips sit
    // over the lower one and the other knee bends to reach the taller letter.
    const IK_MODES = ["walk", "idle", "crouch", "land"];
    function footIK(P, low) {
      const p = s.plat, dt = clamp(s.t - s.ikT, 0, 0.1);
      s.ikT = s.t;
      if (!p || p.floor || !IK_MODES.includes(s.mode) || s.rot) { s.ikG = null; return; }
      const G0 = s.y + LEG, feet = []; // where the old pose puts his lowest point
      // Letter tops step up and down at their edges. Each foot's ground height
      // follows the letter under it on a critically damped spring, or the
      // knee snaps as a foot crosses an edge.
      const fresh = !s.ikG, Wn = 22;
      if (fresh) { s.ikG = [0, 0]; s.ikV = [0, 0]; }
      let Hh = -Infinity;
      P.legs.forEach(([th, b], i) => {
        const kx = THIGH * Math.sin(th), ky = THIGH * Math.cos(th);
        const fx = kx + SHIN * Math.sin(th - b), fy = ky + SHIN * Math.cos(th - b);
        const g = surface(p, s.x + s.dir * fx, 2);
        if (fresh) s.ikG[i] = g;
        else {
          for (let n = Math.ceil(dt * 120), h = dt / n; n--; ) { // small steps stay stable at low frame rates
            s.ikV[i] += (Wn * Wn * (g - s.ikG[i]) - 2 * Wn * s.ikV[i]) * h;
            s.ikG[i] += s.ikV[i] * h;
          }
        }
        // How much lower (+) or higher (-) the letter under this foot is. Only a
        // little lower: he shouldn't sink into a period or the gap between words.
        const d = clamp(s.ikG[i] - G0, -6, 2);
        // 1 when the foot is on the ground, 0 when it's up, blended in between
        const w = clamp((fy - (low - 2.5)) / 1.5, 0, 1);
        Hh = Math.max(Hh, d - (1 - w) * 8); // the hips follow the feet on the ground
        feet.push([fx, fy, d, w]);
      });
      const A = G0 + clamp(Hh, -6, 2);
      s.ikH = fresh ? A : s.ikH + (A - s.ikH) * Math.min(1, dt * 14);
      const h = clamp(s.ikH - G0, -8, 8);
      P.dy += h;
      feet.forEach(([fx, fy, d, w], i) => {
        const gy = low + d - h; // that letter's top, in his hip frame
        const up = Math.min(fy, gy - 0.5); // swinging feet clear the letters
        const ty = up + (fy + d - h - up) * w;
        if (Math.abs(ty - fy) < 0.05) return;
        const [a, f] = reach(0, 0, fx, ty, THIGH, SHIN, false);
        P.legs[i] = [a, -f];
      });
    }

    // ---- Gait: feet that stay put on the letters ----
    // Walking, each foot plants on a letter and stays exactly there while the
    // body passes over it, then lifts, arcs over the letters and comes down a
    // stride ahead. The hips ride as high as the planted feet allow, so they
    // dip as the legs spread and rise as he passes over a foot, and climb over
    // capitals and ascenders on their own. Standing after a walk, both feet
    // stay where they landed.
    const GAIT = {
      // Short steps for short legs, so he walks tall rather than in a crouch.
      // len: stride. duty: share of the stride a foot is down. lift: how
      // high a foot swings. reach: how straight a planted leg gets.
      // slack: how far a planted leg's tip may sit above the letter (a heel
      // lifting); without it, the hips riding even half a pixel low shows as
      // a deeply bent knee on legs this short. dip: how far the body sinks
      // onto a leg as it lands.
      len: 19 * S, duty: 0.6, lift: 2.9 * S, maxLift: 5 * S, reach: 0.998, slack: 0.6 * S, dip: 0.6 * S,
    };
    const gaitOn = () => s.plat && !s.rot && (s.mode === "walk" || s.mode === "idle");
    // A spot for a foot near x: on a letter rather than in the gap between
    // words, and at the line's usual letter height rather than on top of an
    // ascender or capital. His legs are short, so even a 3px step bends a knee
    // a long way; with both feet at one height he walks tall.
    function footing(p, x, ref, match) {
      if (p.floor) return [x, p.y];
      let best = null;
      // Walking: the line's usual height. Settling: level with the other foot.
      const lvl = match && ref != null ? ref : p.xh ?? ref, reachX = (match ? 7 : 5.5) * S;
      for (const g of p.segs) {
        if (g.r < x - reachX || g.l > x + reachX) continue;
        // Where it's nearest, or the middle of the letter (clear of a taller neighbour)
        for (const cx of g.r - g.l < 1.6 ? [(g.l + g.r) / 2] : [clamp(x, g.l + 0.8, g.r - 0.8), (g.l + g.r) / 2]) {
          // Lower than the line's letters (a comma, a period) is worse than higher
          const d = lvl == null ? 0 : surface(p, cx, 1) - lvl;
          const cost = Math.abs(cx - x) + (d > 0 ? 5 : 2.5) * Math.abs(d);
          if (!best || cost < best[1]) best = [cx, cost];
        }
      }
      const fx = best ? best[0] : x;
      return [fx, surface(p, fx, 1)];
    }
    function gaitStart() {
      const P = s.lastP && s.t - s.lastPT < 0.2 ? s.lastP : null;
      const feet = [0, 1].map((i) => {
        let x = s.x + s.dir * (i ? -1.2 : 1.2) * S;
        if (P && P.ground !== false) {
          const [th, b] = P.legs[i];
          x = s.x + s.dir * (THIGH * Math.sin(th) + SHIN * Math.sin(th - b));
        }
        return { x, y: surface(s.plat, x, 1), up: false };
      });
      s.gt = { feet, ph: 0, dir: s.dir, plat: s.plat, walking: false, hy: s.y + (P ? P.dy : 0), hv: 0 };
    }
    // Out fast, in fast: no hanging in the air before the heel comes down. The
    // foot comes up early, as the knee bends to swing it through, and reaches
    // forward on the way down.
    const swingEase = (k) => 0.45 * k + 0.55 * smooth(k);
    const swingUp = (k) => Math.sin(Math.PI * k) * (1.25 - 0.5 * k); // peaks a little before halfway
    function liftFoot(f, ph, len, duty, ref) {
      const p = s.plat;
      // Lands as this foot's phase comes round to 0, half a stance ahead of the hips
      const tx = s.x + s.dir * ((1 - ph) * len + (duty * len) / 2);
      let [x, y] = footing(p, clamp(tx, p.l + 1, p.r - 1), ref);
      // Not just past the edge of a taller letter: the foot would have to hover
      // over it and then drop. Land on it, or a little further on, instead.
      const tall = (x, y) => surface(p, x - s.dir * 1.6, 1.4) < y - 1.6;
      if (tall(x, y)) {
        let best = null;
        for (const d of [-3, -2.2, -1.4, -0.6, 0.6, 1.4, 2.2, 3]) {
          const cx = clamp(tx + d, p.l + 1, p.r - 1), c = [cx, surface(p, cx, 1)];
          if (!tall(c[0], c[1]) && (!best || Math.abs(c[0] - tx) + Math.abs(c[1] - y) < Math.abs(best[0] - tx) + Math.abs(best[1] - y))) best = c;
        }
        if (best) [x, y] = best;
      }
      // High enough to step over the tallest letter on the way, planned now so
      // the foot rises smoothly rather than jumping as it meets a capital.
      // If a tall letter is right in front of the foot, it first goes up and
      // only then forward (hold: the share of the swing spent going up).
      let lift = GAIT.lift, hold = 0;
      for (const h of [0, 0.1, 0.2, 0.3]) {
        let need = GAIT.lift;
        for (let i = 1; i < 12; i++) {
          const k = i / 12, e = swingX(k, h), up = swingUp(k);
          const top = clearance(p, f.x + (x - f.x) * e, 1.2) - 0.8, base = f.y + (y - f.y) * e;
          if (base > top && up > 0.25) need = Math.max(need, (base - top) / up);
        }
        lift = need;
        hold = h;
        if (need <= GAIT.maxLift) break;
      }
      Object.assign(f, { up: true, fx: f.x, fy: f.y, tx: x, ty: y, s0: ph, k: 0, dk: 0, hold, lift: Math.min(lift, GAIT.maxLift), py: f.y });
    }
    const swingX = (k, hold) => swingEase(clamp((k - hold) / (1 - hold), 0, 1));
    function gaitStep(dt) {
      if (!gaitOn()) { s.gt = null; return; }
      if (!s.gt || s.gt.plat !== s.plat) gaitStart();
      const g = s.gt, p = s.plat, walking = s.mode === "walk";
      const len = GAIT.len, duty = GAIT.duty;
      if (walking) {
        if (!g.walking || g.dir !== s.dir) {
          // First step: the foot further back swings through to land ahead,
          // while the other one takes his weight from under the hips
          g.walking = true;
          g.dir = s.dir;
          const back = (g.feet[0].x - g.feet[1].x) * s.dir < 0 ? 0 : 1;
          g.ph = (0.8 - back * 0.5 + 1) % 1;
          g.feet.forEach((f) => { f.up = false; });
          liftFoot(g.feet[back], 0.8, len, duty, g.feet[1 - back].y);
        }
        const prev = g.ph;
        g.ph = (g.ph + (WALK * dt) / len) % 1;
        g.feet.forEach((f, i) => {
          const a = (prev + i * 0.5) % 1, b = (g.ph + i * 0.5) % 1;
          const other = g.feet[1 - i];
          if (f.up) {
            // Came round: this frame brings it down (in the swing below)
            const k = b < a ? 1 : clamp((b - f.s0) / (1 - f.s0), 0, 1);
            f.dk = k - f.k;
            f.k = k;
          } else if (a < duty && b >= duty) liftFoot(f, b, len, duty, other.y);
        });
      } else {
        // Stopped: a foot still in the air comes down beside the other one,
        // then a foot left out wide shuffles in under him, so he stands up
        // straight instead of on bent knees
        if (g.walking) { g.restT = 0; g.shuffles = 0; }
        g.walking = false;
        g.restT = (g.restT || 0) + dt;
        if (g.restT > 0.12 && (g.shuffles || 0) < 2 && !g.feet[0].up && !g.feet[1].up) {
          const far = Math.abs(g.feet[0].x - s.x) > Math.abs(g.feet[1].x - s.x) ? 0 : 1;
          const f = g.feet[far], other = g.feet[1 - far];
          if (Math.abs(f.x - s.x) > 3.2 * S || Math.abs(f.y - other.y) > 1.5) {
            g.shuffles = (g.shuffles || 0) + 1;
            const side = -Math.sign(other.x - s.x) || Math.sign(f.x - s.x) || 1;
            const [x, y] = footing(p, clamp(s.x + side * 1.8 * S, p.l + 1, p.r - 1), other.y, true);
            Object.assign(f, { up: true, settle: true, fx: f.x, fy: f.y, tx: x, ty: y, s0: 0, k: 0, py: f.y });
            g.restT = 0;
          }
        }
        g.feet.forEach((f, i) => {
          if (!f.up) return;
          if (!f.settle) {
            const other = g.feet[1 - i], side = Math.sign((f.x - other.x) * s.dir) || -1;
            const [x, y] = footing(p, clamp(s.x + s.dir * side * 2 * S, p.l + 1, p.r - 1), other.y, true);
            Object.assign(f, { settle: true, fx: f.x, fy: f.y, tx: x, ty: y, s0: 0, k: 0, py: f.y });
          }
          f.k = Math.min(1, f.k + dt / 0.16);
          if (f.k >= 1) Object.assign(f, { up: false, settle: false, x: f.tx, y: f.ty });
        });
      }
      // Swinging feet: an arc that always clears the letters under it
      for (const f of g.feet) {
        if (!f.up) continue;
        const e = f.settle ? smooth(f.k) : swingX(f.k, f.hold || 0);
        f.x = f.fx + (f.tx - f.fx) * e;
        const up = f.settle ? Math.sin(Math.PI * f.k) : swingUp(f.k);
        const floorY = clearance(p, f.x) - 0.8;
        let y = Math.min(f.fy + (f.ty - f.fy) * e - (f.settle ? 1.5 * S : f.lift) * up, floorY);
        if (!f.settle) {
          // Once past a tall letter, come down off it smoothly rather than
          // drop, but in time to meet the letter it lands on as the step ends
          const share = f.k >= 1 ? 1 : f.dk / (1 - f.k + f.dk);
          const down = Math.max(80 * dt, (f.ty - f.py) * share);
          if (y > f.py + down) y = f.py + down;
          // and rise to clear one smoothly too, unless it would mean going through it
          if (y < f.py - 90 * dt && f.py - 90 * dt <= floorY) y = f.py - 90 * dt;
          if (f.k >= 1) { Object.assign(f, { up: false, x: f.tx, y: f.ty }); g.landT = 0; continue; }
        }
        f.y = f.py = y;
      }
      // Hips: as high as the planted feet let them, on a spring so they glide,
      // but never so high that a planted foot leaves the letter
      const sl = walking ? GAIT.slack : 0.4 * S;
      const R = LEG * (walking ? GAIT.reach : 0.999) + sl, Rmax = LEG * 0.9992 + sl;
      let want = -Infinity, need = -Infinity;
      for (const f of g.feet) {
        if (f.up) {
          // Settling toward where a swinging foot will land, before it lands:
          // from where the hips will be then, eased in over the second half
          if (f.k > 0.6) {
            const dx = f.settle ? f.tx - s.x : f.tx - (s.x + s.dir * len * (1 - f.s0) * (1 - f.k));
            const h = f.ty - Math.sqrt(Math.max(0, R * R - dx * dx));
            const w = smooth(clamp((f.k - 0.6) / 0.3, 0, 1));
            want = Math.max(want, h > g.hy ? g.hy + (h - g.hy) * w : h);
          }
          continue;
        }
        const dx = f.x - s.x;
        want = Math.max(want, f.y - Math.sqrt(Math.max(0, R * R - dx * dx)));
        need = Math.max(need, f.y - Math.sqrt(Math.max(0, Rmax * Rmax - dx * dx)));
      }
      if (want === -Infinity) want = g.hy; // both feet up
      // Just after each heel strike the body sinks a little onto the new leg,
      // its knee giving, then rises over it
      if (walking) {
        g.landT = (g.landT ?? 1) + dt;
        want += GAIT.dip * Math.sin(Math.PI * clamp(g.landT / 0.24, 0, 1));
      }
      const Wn = 45;
      for (let n = Math.ceil(dt * 120), h = dt / Math.max(1, n); n-- > 0; ) {
        g.hv += (Wn * Wn * (want - g.hy) - 2 * Wn * g.hv) * h;
        g.hy += g.hv * h;
      }
      if (g.hy < need) { g.hy = need; g.hv = Math.max(0, g.hv); }
    }
    // Legs (and walking arms) from the gait, in his hip frame
    function gaitPose(P) {
      const g = s.gt;
      if (!g || !gaitOn() || g.plat !== s.plat) return false;
      P.dy = g.hy - s.y;
      const lx = g.feet.map((f) => (f.x - s.x) * s.dir);
      const Lm = THIGH + SHIN - 0.02;
      g.feet.forEach((f, i) => {
        // Out of reach by a hair (the heel lifting): the tip rises straight up
        // rather than sliding along the letter
        const ly = Math.min(f.y - g.hy, Math.sqrt(Math.max(0, Lm * Lm - lx[i] * lx[i])));
        const [a, b] = reach(0, 0, lx[i], ly, THIGH, SHIN, false);
        P.legs[i] = [a, -b];
      });
      if (s.mode === "walk") {
        // Each arm swings with the opposite leg
        const sw = (i) => clamp(lx[1 - i] / LEG, -1, 1);
        P.arms = [[sw(0) * 1.3, 0.2 + 0.45 * Math.max(0, sw(0))], [sw(1) * 1.3, 0.2 + 0.45 * Math.max(0, sw(1))]];
      }
      return true;
    }

    // ---- Easing between poses ----
    // A new mode starts from the pose he was just in rather than snapping
    const BLEND = 0.14;
    function blendPose(P) {
      P.dir = s.dir;
      let B = s.blend;
      if (!B || s.modeT >= BLEND || s.rot) return;
      // He turned round since: the old pose, mirrored
      if (B.dir !== s.dir) {
        const flip = (a) => a.map(([x, y]) => [-x, -y]);
        B = { legs: flip(B.legs), arms: flip(B.arms), lean: -B.lean, head: [-B.head[0], B.head[1]], dy: B.dy, gait: B.gait };
      }
      const k = smooth(s.modeT / BLEND);
      // The gait starts from where the last pose put his feet, so its planted
      // feet carry on as they are
      if (!P.gait) {
        P.legs = mix(B.legs, P.legs, k);
        P.dy = B.dy + (P.dy - B.dy) * k;
      }
      P.arms = mix(B.arms, P.arms, k);
      P.lean = B.lean + (P.lean - B.lean) * k;
      P.head = [B.head[0] + (P.head[0] - B.head[0]) * k, B.head[1] + (P.head[1] - B.head[1]) * k];
    }

    // ---- Drawing ----
    function draw() {
      place();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, CH);
      if (s.mode !== "none") { drawGuy(); drawBubble(); }
    }

    // A speech bubble over his head, its tail pointing at him
    function drawBubble() {
      const b = s.bubble, h = s.headPt;
      if (!b || !h) return;
      const fs = Math.round(13 * clamp(S, 1, 1.5)), pad = 7, lh = fs * 1.3;
      ctx.font = `${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const lines = [];
      let line = "";
      for (const w of b.text.split(/\s+/)) {
        const t = line ? line + " " + w : w;
        if (line && ctx.measureText(t).width > 200) { lines.push(line); line = w; } else line = t;
      }
      lines.push(line);
      const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2, bh = lines.length * lh + pad * 2 - (lh - fs);
      const tipY = h.y - VY - HEAD_R - 3, by = tipY - 7 - bh;
      const bx = clamp(h.x - bw * 0.35, 4, W - bw - 4);
      const tx = clamp(h.x, bx + 10, bx + bw - 10);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 8);
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.stroke();
      // The tail, covering the bubble's edge where it joins
      ctx.beginPath();
      ctx.moveTo(tx - 5, by + bh - 1);
      ctx.lineTo(h.x, tipY);
      ctx.lineTo(tx + 5, by + bh - 1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.textBaseline = "top";
      lines.forEach((l, i) => ctx.fillText(l, bx + pad, by + pad + i * lh));
    }

    function drawGuy() {
      const P = pose();
      s.lastP = P;
      s.lastPT = s.t;
      ctx.save();
      ctx.translate(s.x, s.y - VY + P.dy);
      ctx.rotate(s.rot);
      ctx.scale(s.dir, 1);
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = LW;
      ctx.lineCap = ctx.lineJoin = "round";

      // Neck and legs
      const sl = Math.sin(P.lean), cl = Math.cos(P.lean);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sl * NECK, -cl * NECK);
      for (const [th, b] of P.legs) {
        const kx = THIGH * Math.sin(th), ky = THIGH * Math.cos(th);
        ctx.moveTo(0, 0);
        ctx.lineTo(kx, ky);
        ctx.lineTo(kx + SHIN * Math.sin(th - b), ky + SHIN * Math.cos(th - b));
      }
      ctx.stroke();

      const hx = sl * HEAD_Y + P.head[0], hy = -cl * HEAD_Y + P.head[1];
      // Arms go behind the head, except when his hands hold on to something above him
      const shx = sl * SHOULDER, shy = -cl * SHOULDER;
      const arms = (behind) => {
        ctx.save();
        if (behind) {
          ctx.beginPath();
          ctx.rect(-200, -200, 400, 400);
          ctx.arc(hx, hy, HEAD_R + LW / 2, 0, Math.PI * 2, true);
          ctx.clip("evenodd");
        }
        ctx.beginPath();
        for (const [u, f] of P.arms) {
          const ex = shx + UPPER * Math.sin(u), ey = shy + UPPER * Math.cos(u);
          ctx.moveTo(shx, shy);
          ctx.lineTo(ex, ey);
          ctx.lineTo(ex + FORE * Math.sin(u + f), ey + FORE * Math.cos(u + f));
        }
        ctx.stroke();
        ctx.restore();
      };
      const gripping = s.mode === "climb";
      if (!gripping) arms(true);

      // Where his head is on the page, for the speech bubble
      const hp = ctx.getTransform().transformPoint(new DOMPoint(hx, hy));
      s.headPt = { x: hp.x / dpr, y: hp.y / dpr + VY };

      // Head, tipped a little toward whatever he's watching
      ctx.save();
      if (s.gaze) {
        const cy = hy + HEAD_R;
        ctx.translate(hx, cy);
        ctx.rotate(s.gaze);
        ctx.translate(-hx, -cy);
      }
      ctx.beginPath();
      ctx.arc(hx, hy, HEAD_R, 0, Math.PI * 2);
      if (headImg && headCut) {
        // A cut-out head: the whole picture, as tall as the head, turning
        // with him
        const iw = headImg.naturalWidth || headImg.width, ih = headImg.naturalHeight || headImg.height;
        const h = HEAD_R * 2, w = (h * iw) / ih;
        ctx.save();
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(headImg, hx - w / 2, hy - h / 2, w, h);
        ctx.restore();
      } else if (headImg) {
        // The middle square of the picture, in a circle. Not mirrored when he
        // turns round, so a face or writing reads the right way.
        ctx.save();
        ctx.clip();
        ctx.translate(hx, hy);
        ctx.scale(s.dir, 1);
        const iw = headImg.naturalWidth || headImg.width, ih = headImg.naturalHeight || headImg.height, side = Math.min(iw, ih);
        ctx.drawImage(headImg, (iw - side) / 2, (ih - side) * 0.3, side, side, -HEAD_R, -HEAD_R, HEAD_R * 2, HEAD_R * 2);
        ctx.restore();
        ctx.stroke();
      } else {
        ctx.stroke();
        drawEyes(hx, hy);
      }
      ctx.restore();

      if (gripping) arms(false);
      ctx.restore();
    }

    // Two dots that look toward the cursor, or ahead, and blink now and then
    function drawEyes(hx, hy) {
      const m = 1.7 * S;
      let ex = 1.6 * S, ey = -0.2 * S;
      const head = ctx.getTransform().transformPoint(new DOMPoint(hx, hy));
      const headX = head.x / dpr, headY = head.y / dpr + VY;
      if (s.mode === "held") { ex = 0; ey = 0.6 * S; }
      else if (can("cursor") && ptr.sx != null && s.t - s.lastMove < 4) {
        const dx = ptr.sx + scrollX - headX, dy = ptr.sy + scrollY - headY, d = Math.hypot(dx, dy);
        if (d < 260 && d > 1) {
          const c = Math.cos(-s.rot), sn = Math.sin(-s.rot);
          ex = ((dx * c - dy * sn) / d) * m * s.dir;
          ey = ((dx * sn + dy * c) / d) * m;
        }
      } else if (s.mode === "idle" && s.kind === "look") {
        ex = m * Math.sin(s.modeT * 2.2); // looking around
      }
      const gx = hx + ex * 0.8, gy = hy + ey * 0.8, o = 1.6 * S;
      if (s.blinkT < 0) {
        ctx.lineWidth = Math.max(0.8, S);
        ctx.beginPath();
        for (const k of [-o, o]) { ctx.moveTo(gx + k - 0.8 * S, gy); ctx.lineTo(gx + k + 0.8 * S, gy); }
        ctx.stroke();
        return;
      }
      for (const k of [-o, o]) {
        ctx.beginPath();
        ctx.arc(gx + k, gy, 0.85 * S, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ---- Frame loop ----
    // With reduced motion he sits still, and the loop stops until something
    // changes (a scroll, a resize, a drag)
    let last = performance.now(), running = false, wokeAt = 0, paused = false, dead = false;
    function wake() {
      wokeAt = performance.now();
      if (running || paused || dead) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
    function still() {
      return reduce && !s.bubble && performance.now() - wokeAt > 600 &&
        (s.mode === "sit" || (s.mode === "idle" && s.timer === Infinity && !s.gt?.feet.some((f) => f.up)));
    }
    function frame(now) {
      if (paused || dead) { running = false; return; }
      step(Math.min(0.05, (now - last) / 1000));
      last = now;
      draw();
      if (still()) { running = false; return; }
      requestAnimationFrame(frame);
    }

    // ---- Input ----
    const ptr = { sx: null, sy: null, hist: [], downT: 0 };
    function pointerVelocity() {
      const now = performance.now();
      while (ptr.hist.length > 1 && now - ptr.hist[0].t > 80) ptr.hist.shift();
      const a = ptr.hist[0], dt = a ? (now - a.t) / 1000 : 0;
      if (dt <= 0.008) return { vx: 0, vy: 0 };
      return { vx: (ptr.sx - a.x) / dt, vy: (ptr.sy - a.y) / dt };
    }
    // Is the point (in window coordinates) on him?
    function hit(cx, cy) {
      if (s.mode === "none") return false;
      const dx = cx + scrollX - s.x, dy = cy + scrollY - s.y;
      const c = Math.cos(-s.rot), sn = Math.sin(-s.rot);
      const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
      return Math.abs(lx) < 12 * S && ly > -(HEAD_Y + HEAD_R + 2) && ly < LEG + 1;
    }
    let dragging = null, justDragged = false, hovering = false;
    const setCursor = (c) => { root.style.cursor = c; };
    function track(x, y) {
      ptr.sx = x;
      ptr.sy = y;
      s.lastMove = s.t;
      wake();
    }
    function grab(x, y) {
      track(x, y);
      done(false);
      setMode("held");
      Object.assign(s, { plat: null, target: null, intent: null, w: 0, heldT: 0 });
      s.rot = Math.atan2(Math.sin(s.rot), Math.cos(s.rot));
      ptr.hist = [{ x, y, t: performance.now() }];
      ptr.downT = performance.now();
      setCursor("grabbing");
      emit("grab");
    }
    function drag(x, y) {
      track(x, y);
      ptr.hist.push({ x, y, t: performance.now() });
    }
    function release() {
      const { vx, vy } = pointerVelocity();
      fallFree();
      s.vx = clamp(vx, -2500, 2500);
      s.vy = clamp(vy, -2500, 2500);
      emit("throw", { vx: s.vx, vy: s.vy });
      dragging = null;
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 0);
      setCursor(hovering ? "grab" : "");
    }

    on(window, "pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (dragging === e.pointerId) { drag(e.clientX, e.clientY); return; }
      track(e.clientX, e.clientY);
      if (!o.draggable) return;
      const h = hit(e.clientX, e.clientY);
      if (h !== hovering) { hovering = h; setCursor(h ? "grab" : ""); }
    }, true);

    if (o.draggable) {
      on(window, "pointerdown", (e) => {
        if (e.pointerType === "touch" || e.button !== 0 || !hit(e.clientX, e.clientY)) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = e.pointerId;
        grab(e.clientX, e.clientY);
      }, true);
      const end = (e) => { if (dragging === e.pointerId) release(); };
      on(window, "pointerup", end, true);
      on(window, "pointercancel", end, true);
      // A drag that ends over a link shouldn't click it
      on(window, "click", (e) => { if (justDragged) { e.preventDefault(); e.stopPropagation(); } }, true);
      on(window, "blur", () => { if (dragging != null) release(); });

      // Touch: only block scrolling while holding him
      on(window, "touchstart", (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (!hit(t.clientX, t.clientY)) { track(t.clientX, t.clientY); return; }
        e.preventDefault();
        dragging = "touch";
        grab(t.clientX, t.clientY);
      }, { passive: false, capture: true });
      on(window, "touchmove", (e) => {
        if (dragging !== "touch") return;
        e.preventDefault();
        drag(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: false, capture: true });
      const touchEnd = () => { if (dragging === "touch") release(); };
      on(window, "touchend", touchEnd, true);
      on(window, "touchcancel", touchEnd, true);
    }

    // ---- Layout tracking ----
    on(window, "resize", () => { resize(); measure(); });
    on(window, "scroll", wake, { passive: true });
    on(motionQuery, "change", wake);
    on(matchMedia("(prefers-color-scheme: dark)"), "change", () => { pickColor(); wake(); });
    const ro = new ResizeObserver(() => measure());
    ro.observe(document.body);
    if (document.fonts) document.fonts.ready.then(() => { if (!dead) measure(); });

    // ---- Start ----
    // He drops in from the top of the screen onto the first line in view.
    // With reduced motion he's sitting on the end of it already.
    function start() {
      measure();
      const inView = plats.filter((p) => p.y - scrollY > 30 && p.y - scrollY < innerHeight * 0.8 && p.r - p.l > 50);
      const p = inView[0] || plats.find((p) => p.r - p.l > 50) || plats[0];
      if (!p) {
        s.x = W / 2;
        s.y = scrollY - 40;
        fallFree();
        return;
      }
      if (reduce) {
        s.dir = 1;
        s.plat = p;
        sitAtEdge();
        return;
      }
      let x = p.l + (p.r - p.l) * rand(0.2, 0.6);
      for (let i = 0; i < 20 && !roomy(p, x); i++) x = p.l + (p.r - p.l) * Math.random();
      s.x = x;
      s.dir = chance(0.5) ? 1 : -1;
      if (!can("dropIn")) { stand(p); idle("look", rand(1, 2)); return; }
      s.y = Math.min(scrollY, p.y - 60) - LEG - 10;
      fallFree();
    }

    // ---- Head picture ----
    let headImg = null, headCut = false;
    // A picture with see-through corners is a head cut out of its background
    function seeThrough(img) {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 8;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0, 8, 8);
        const d = x.getImageData(0, 0, 8, 8).data;
        return [0, 7, 56, 63].some((i) => d[i * 4 + 3] < 128);
      } catch (e) {
        return false; // a picture from another site can't be read
      }
    }
    function setHead(h) {
      headImg = null;
      if (!h) return;
      const img = typeof h === "string" ? Object.assign(new Image(), { src: h }) : h;
      const ready = () => {
        if (dead || o.head !== h) return;
        headImg = img;
        headCut = o.headShape === "cutout" || (o.headShape !== "circle" && seeThrough(img));
        wake();
      };
      if (img instanceof HTMLImageElement && !(img.complete && img.naturalWidth)) img.addEventListener("load", ready, { once: true });
      else ready();
    }

    setHead(o.head);
    start();
    wake();

    const api = {
      // Stop the animation (he stays where he is) and start it again
      pause() { paused = true; },
      resume() { paused = false; wake(); },
      // Measure the text again, after you change the page
      refresh() { measure(); },
      destroy() {
        dead = true;
        done(false);
        if (s.bubble) s.bubble.resolve();
        offs.forEach((off) => off());
        ro.disconnect();
        layer.remove();
        listeners.clear();
        if (hovering || dragging != null) setCursor("");
      },

      // Change options while he runs: behaviors, energy, adventure, color,
      // head, headSize. (size is fixed once he's made.)
      set(opts = {}) {
        if (opts.behaviors) Object.assign(o.behaviors, opts.behaviors);
        for (const k of ["energy", "adventure"]) if (opts[k] != null) o[k] = clamp(+opts[k], 0, 1);
        if ("color" in opts) { o.color = opts.color; pickColor(); }
        if ("headShape" in opts) o.headShape = opts.headShape;
        if ("everyLine" in opts) o.everyLine = !!opts.everyLine;
        if ("head" in opts || "headShape" in opts) { if ("head" in opts) o.head = opts.head; setHead(o.head); }
        if ("head" in opts || "headSize" in opts) {
          if ("headSize" in opts) o.headSize = opts.headSize;
          sizeHead();
          // No room for the new head where he stands: down to the next line
          if ((s.mode === "walk" || s.mode === "idle") && !roomy(s.plat, s.x)) fallFree();
        }
        wake();
        return api;
      },

      // Things to do. Each returns a promise: true once he's done it, false
      // if he couldn't or something stopped him (being picked up, a new task).
      // With reduced motion they do nothing and give false, except say().
      walkTo(target, { stay } = {}) { return ask("walkTo", { target, stay }); }, // an element, a selector, or {x, y} on the page
      sit(seconds) { return ask("sit", { dur: seconds }); }, // at the nearer end of his line
      jump() { return ask("jump"); }, // up to a line above if there's one near, or a hop
      wave(seconds = 1.6) { return ask("wave", { dur: seconds }); },
      say(text, seconds) {
        if (s.bubble) s.bubble.resolve();
        s.bubble = null;
        text = String(text ?? "").trim();
        if (!text || dead) { wake(); return Promise.resolve(); }
        return new Promise((resolve) => {
          s.bubble = { text, resolve, until: s.t + (seconds ?? clamp(1.2 + text.length * 0.06, 1.8, 7)) };
          emit("say", { text });
          wake();
        });
      },

      // Events: mode, land, jump, climb, edge, sit, wave, arrive, grab, throw, say
      on(name, fn) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
        return () => api.off(name, fn);
      },
      off(name, fn) { listeners.get(name)?.delete(fn); return api; },

      // Where he is and what he's doing
      state() {
        return {
          mode: s.mode === "idle" ? s.kind : s.mode,
          x: s.x, y: s.y + LEG,
          element: s.plat?.el || null,
          facing: s.dir > 0 ? "right" : "left",
          tired: +s.tired.toFixed(2),
          busy: !!s.task,
        };
      },
    };
    return api;
  }

  let current = null;
  const littleGuy = {
    init(opts) {
      if (current) current.destroy();
      current = create(opts || {});
      return current;
    },
    destroy() {
      if (current) current.destroy();
      current = null;
    },
  };
  window.littleGuy = littleGuy;

  // Options from the script tag's data attributes, e.g.
  // <script src="little-guy.js" data-selector="article p" data-size="1.5" defer></script>
  // data-manual on the tag means: wait for littleGuy.init()
  const tag = document.currentScript;
  if (tag && !("manual" in tag.dataset)) {
    const d = tag.dataset, opts = {};
    if (d.selector) opts.selector = d.selector;
    if (d.color) opts.color = d.color;
    if (d.size) opts.size = parseFloat(d.size);
    if (d.reducedMotion) opts.reducedMotion = d.reducedMotion;
    if (d.draggable) opts.draggable = d.draggable !== "false";
    if (d.zIndex) opts.zIndex = d.zIndex;
    if (d.energy) opts.energy = parseFloat(d.energy);
    if (d.adventure) opts.adventure = parseFloat(d.adventure);
    if (d.head) opts.head = d.head;
    if (d.headSize) opts.headSize = parseFloat(d.headSize);
    if (d.headShape) opts.headShape = d.headShape;
    if (d.everyLine) opts.everyLine = d.everyLine !== "false";
    // data-disable="climb, hop-off"
    if (d.disable) {
      opts.behaviors = {};
      for (const b of d.disable.split(/[\s,]+/)) if (b) opts.behaviors[b.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = false;
    }
    const go = () => littleGuy.init(opts);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
    else go();
  }
})();
