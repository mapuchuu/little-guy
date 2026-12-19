// Checks for the walking. Open the demo page, then run this in the console:
//
//   await import("/test/check.js").then((m) => m.soak())
//
// or with options, e.g. m.soak(4, 30000, { size: 1.5 }).
//
// It reloads little-guy.js with its insides exposed, stops the animation,
// and steps him by hand. Each run reports:
//   nan    frames with a NaN anywhere in his body
//   slide  most a planted foot moved along the line in one frame (should be 0)
//   float  most a planted foot sat above its letter (a heel lifting, < 2px)
//   jump   most any joint moved in one frame, relative to his hips
//   errors anything thrown

export async function load(opts) {
  if (window.littleGuy) window.littleGuy.destroy();
  let src = await (await fetch("/little-guy.js?" + Date.now())).text();
  const hook = "    const api = {";
  if (!src.includes(hook)) throw new Error("check.js: can't find where to hook in");
  src = src.replace(hook, "    window.__s = s; window.__f = { step, pose, draw, measure, plats: () => plats, floor: () => floor, surface, headroom, roomy, idle, walkOn, tryClimb, tryClimbDown, tryJumpUp, tryLeapUp, tryCartwheel, trySprint, startSkid, trip, tryHook, tryGrabCursor, startHang, letGo, startTumble, startSlide, fidget, fallFree, ptr, THIGH, SHIN, LEG, UPPER, FORE, SHOULDER, HEAD_Y };\n" + hook);
  new Function(src)();
  const guy = window.littleGuy.init(opts);
  guy.pause();
  return guy;
}

// Where each joint is on the page this frame
export function joints() {
  const s = window.__s, F = window.__f, P = F.pose();
  s.lastP = P;
  s.lastPT = s.t;
  const c = Math.cos(s.rot), sn = Math.sin(s.rot);
  const at = (x, y) => [s.x + x * s.dir * c - y * sn, s.y + P.dy + x * s.dir * sn + y * c];
  const legs = P.legs.map(([th, b]) => {
    const kx = F.THIGH * Math.sin(th), ky = F.THIGH * Math.cos(th);
    return { knee: at(kx, ky), foot: at(kx + F.SHIN * Math.sin(th - b), ky + F.SHIN * Math.cos(th - b)) };
  });
  const sl = Math.sin(P.lean), cl = Math.cos(P.lean), shx = sl * F.SHOULDER, shy = -cl * F.SHOULDER;
  const arms = P.arms.map(([u, f]) => {
    const ex = shx + F.UPPER * Math.sin(u), ey = shy + F.UPPER * Math.cos(u);
    return { elbow: at(ex, ey), hand: at(ex + F.FORE * Math.sin(u + f), ey + F.FORE * Math.cos(u + f)) };
  });
  return { P, hip: at(0, 0), head: at(sl * F.HEAD_Y + P.head[0], -cl * F.HEAD_Y + P.head[1]), legs, arms };
}

export function run(frames, dt = 1 / 60) {
  const s = window.__s, F = window.__f;
  const st = { frames: 0, nan: 0, slide: 0, float: 0, jump: 0, errors: [], modes: {} };
  let prev = null, prevFeet = null;
  for (let i = 0; i < frames; i++) {
    try { F.step(dt); } catch (e) { st.errors.push(String(e.stack || e).slice(0, 300)); break; }
    const J = joints();
    st.frames++;
    st.modes[s.mode] = (st.modes[s.mode] || 0) + 1;
    const pts = [J.hip, J.head, ...J.legs.flatMap((l) => [l.knee, l.foot]), ...J.arms.flatMap((a) => [a.elbow, a.hand])];
    if (pts.some((p) => !isFinite(p[0]) || !isFinite(p[1]))) st.nan++;
    const rel = pts.map((p) => [p[0] - J.hip[0], p[1] - J.hip[1]]);
    if (prev && prev.mode === s.mode && s.modeT > 0.2 && ["walk", "idle", "sit"].includes(s.mode)) {
      st.jump = Math.max(st.jump, ...rel.map((p, k) => Math.hypot(p[0] - prev.rel[k][0], p[1] - prev.rel[k][1])));
    }
    const g = s.gt;
    if (g && s.plat && !s.plat.floor && (s.mode === "walk" || s.mode === "idle")) {
      g.feet.forEach((f, k) => {
        const foot = J.legs[k].foot;
        const pf = prevFeet && prevFeet[k];
        if (!f.up && pf && !pf.up && pf.plat === s.plat) st.slide = Math.max(st.slide, Math.abs(foot[0] - pf.x));
        if (!f.up && s.modeT > 0.3) st.float = Math.max(st.float, F.surface(s.plat, foot[0], 1) - foot[1]);
      });
      prevFeet = g.feet.map((f, k) => ({ up: f.up, x: J.legs[k].foot[0], plat: s.plat }));
    } else prevFeet = null;
    prev = { mode: s.mode, rel };
  }
  for (const k of ["slide", "float", "jump"]) st[k] = +st[k].toFixed(2);
  return st;
}

// Several long runs from a fresh start
export async function soak(runs = 4, frames = 30000, opts) {
  await load(opts);
  const out = [];
  for (let i = 0; i < runs; i++) out.push(run(frames));
  console.table(out.map(({ modes, errors, ...r }) => ({ ...r, errors: errors.length, modes: Object.keys(modes).join(" ") })));
  return out;
}
