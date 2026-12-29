// worker.js — 조각 4 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: stageSum, watchSleep, workFor, edgeMin, TO_DEFAULT_SHIFT, edgeTo, edgeFor, recConfig, exitGuess, pushEdge, saveRecCfgRaw, recalibrateEdges, recVer, listRecords, saveRecConfig, saveRecDay, importRecWork, clearRecWork, ACT_TARGETS, logActivity, listActivity, DEPLOY_TARGETS, deployFile, deployStatus, cfToken, cfAccount, cfApi, tokenHint, FREE, cfGraph, cfUsage, deployAutoCheck, deployFromR2, deployScript, heatCells, serveStatic, STATIC_MOD, staticCache


function stageSum(sessions, w) {
  let out = { deep: 0, rem: 0, light: 0, awake: 0 },
    any = !1;
  for (let s of sessions) {
    if (s.end_tst < w.start || s.start_tst > w.end || !s.stages) continue;
    let list = [];
    try {
      list = JSON.parse(s.stages);
    } catch {
      list = [];
    }
    for (let g of list) {
      let k = STAGE_KIND[String(g.stage).toLowerCase()];
      !k || !(g.end > g.start) || ((out[k] += (g.end - g.start) / 60), (any = !0));
    }
  }
  if (!any) return null;
  for (let k of Object.keys(out)) out[k] = Math.round(out[k]);
  return out;
}
function watchSleep(sessions, date) {
  let from = kstSec2(dayAdd(date, -1), 18),
    to = kstSec2(date, 14),
    list = sessions.filter((s) => s.start_tst >= from && s.start_tst < to).sort((a, b) => a.start_tst - b.start_tst);
  if (!list.length) return null;
  let blocks = [];
  for (let s of list) {
    let last = blocks[blocks.length - 1];
    last && s.start_tst - last.end <= 3600
      ? (last.end = Math.max(last.end, s.end_tst))
      : blocks.push({ start: s.start_tst, end: s.end_tst });
  }
  let night = blocks.filter((b) => b.end >= kstSec2(date, 3)).sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  return night ? { start: night.start, end: night.end, src: "watch" } : null;
}
function workFor(pts, date, areas, cfg = {}) {
  if (!areas || !areas.length) return null;
  let from = kstSec2(date, 1),
    to = kstSec2(dayAdd(date, 1), 1),
    late = kstSec2(dayAdd(date, 1), 3),
    runs = [],
    cur = null;
  for (let i = 0; i < pts.length; i++) {
    let p = pts[i];
    if (!(p.t < from)) {
      if (p.t >= to) break;
      areas.some((a) => inArea(a, p))
        ? cur && cur.e === i - 1
          ? (cur.e = i)
          : runs.push((cur = { s: i, e: i }))
        : (cur = null);
    }
  }
  if (!runs.length) return null;
  let real = runs.filter((r) => r.e - r.s + 1 >= 2),
    use = real.length ? real : runs,
    firstIn = use[0].s,
    lastIn = use[use.length - 1].e,
    next = pts[lastIn + 1],
    out = next ? (next.t <= late ? Math.min(next.t, to) : pts[lastIn].t) : null;
  next && next.t <= late && next.t - pts[lastIn].t > 90 && (out = Math.min(out, exitGuess(pts, lastIn, areas)));
  let e = edgeFor(cfg, date),
    inT = pts[firstIn].t + e.in * 60,
    outT = out !== null ? out - e.out * 60 : null;
  return { in: inT, out: outT !== null && outT > inT ? outT : null };
}
var edgeMin = (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 60 ? Number(v) : REC.edgeMin),
  TO_DEFAULT_SHIFT = 3,
  edgeTo = (h) =>
    h.to != null && Number.isInteger(Number(h.to)) && Number(h.to) >= 0 && Number(h.to) <= 60
      ? Number(h.to)
      : Math.min(60, edgeMin(h.out) + TO_DEFAULT_SHIFT),
  edgeFor = (cfg, date) => {
    let e = { in: REC.edgeMin, out: REC.edgeMin, to: REC.edgeMin + TO_DEFAULT_SHIFT };
    for (let h of cfg.edge_hist || [])
      h.from <= date && (e = { in: edgeMin(h.in), out: edgeMin(h.out), to: edgeTo(h) });
    return e;
  };
async function recConfig(env) {
  let row = await env.DB.prepare("SELECT value FROM rec_cfg WHERE key = 'cfg'").first(),
    saved = {};
  try {
    saved = row ? JSON.parse(row.value) : {};
  } catch {
    saved = {};
  }
  let cfg = { ...REC_DEFAULT, ...saved },
    hist = Array.isArray(cfg.edge_hist)
      ? cfg.edge_hist
      : cfg.in_min != null || cfg.out_min != null
        ? [
            {
              from: "2000-01-01",
              in: edgeMin(cfg.in_min),
              out: edgeMin(cfg.out_min),
              to: Math.min(60, edgeMin(cfg.out_min) + TO_DEFAULT_SHIFT),
            },
          ]
        : [],
    now2 = edgeFor({ edge_hist: hist }, kstToday());
  if (saved.edge_zero === 1) {
    let raw = { ...saved };
    raw.edge_hist = (Array.isArray(raw.edge_hist) ? raw.edge_hist : []).filter(
      (h) => !(h.from === "2026-12-10" && Number(h.in) === 0 && Number(h.out) === 0 && Number(h.to) === 0),
    );
    raw.auto_edge = !0;
    raw.edge_zero = 2;
    await saveRecCfgRaw(env, raw);
    try {
      await env.DB.prepare("DELETE FROM rec_cache WHERE date >= ?").bind("2026-12-10").run();
    } catch {}
    return recConfig(env);
  }
  return {
    wage: cfg.wage,
    threshold: cfg.threshold,
    areas: recAreas(cfg),
    in_min: now2.in,
    out_min: now2.out,
    out_to_min: now2.to,
    edge_hist: hist,
    auto_edge: cfg.auto_edge !== !1,
    edge_auto: cfg.edge_auto || null,
  };
}
function exitGuess(pts, lastIn, areas) {
  let prev = pts[lastIn],
    next = pts[lastIn + 1],
    outDist = Math.max(
      0,
      Math.min(
        ...areas.map((a) =>
          polyHas(a.pts, next.lat, next.lng) ? 0 : edgeDistM(a.pts, next.lat, next.lng) - AREA_MARGIN_M,
        ),
      ),
    ),
    speed = 1.3;
  for (let k = lastIn + 2; k < pts.length; k++) {
    let q = pts[k],
      dt = q.t - next.t;
    if (dt < 60) continue;
    if (dt > 900) break;
    let d = distanceM({ lat: next.lat, lng: next.lng }, { lat: q.lat, lng: q.lng });
    if (dt >= 120) {
      speed = Math.min(25, Math.max(0.8, d / dt));
      break;
    }
  }
  let est = Math.round(next.t - outDist / speed);
  return Math.max(prev.t, Math.min(next.t, est));
}
function pushEdge(hist, prev, next) {
  let out = (hist || []).slice();
  if (next.in === prev.in && next.out === prev.out && next.to === prev.to) return out;
  let today = kstToday();
  for (
    out.length || out.push({ from: "2000-01-01", in: prev.in, out: prev.out, to: prev.to });
    out.length > 1 && out[out.length - 1].from >= today;
  )
    out.pop();
  let last = out[out.length - 1];
  return (
    (last.in === next.in && last.out === next.out && edgeTo(last) === next.to) ||
      out.push({ from: today, in: next.in, out: next.out, to: next.to }),
    out.slice(-50)
  );
}
async function saveRecCfgRaw(env, cfg) {
  let { in_min, out_min, out_to_min, ...rest } = cfg;
  await env.DB.prepare("INSERT OR REPLACE INTO rec_cfg (key, value) VALUES ('cfg', ?)")
    .bind(JSON.stringify(rest))
    .run();
}
async function recalibrateEdges(env) {
  let cfg = await recConfig(env);
  if (!cfg.auto_edge) return null;
  let today = kstToday(),
    start = REC.edgeStart,
    from = dayAdd(today, -30) > start ? dayAdd(today, -30) : start,
    who = await ownerWho(env),
    ver = recVer(cfg),
    auto = new Map(
      (
        await env.DB.prepare(
          "SELECT date, work_in, work_out FROM rec_cache WHERE who = ? AND date >= ? AND date <= ? AND ver = ?",
        )
          .bind(who, from, today, ver)
          .all()
      ).results.map((r) => [r.date, r]),
    ),
    missing = [];
  for (let d = from; d <= today; d = dayAdd(d, 1)) auto.has(d) || missing.push(d);
  if (missing.length) {
    let lo = kstSec2(missing[0], 0),
      hi = kstSec2(dayAdd(missing[missing.length - 1], 1), 3),
      pts = cleanPts(
        (
          await env.DB.prepare(
            "SELECT tst AS t, lat, lng, acc FROM tracks WHERE who = ? AND tst >= ? AND tst <= ? ORDER BY tst",
          )
            .bind(who, lo, hi)
            .all()
        ).results,
      );
    for (let d of missing) {
      let a = kstSec2(d, 1),
        b = kstSec2(dayAdd(d, 1), 3),
        wk = workFor(
          pts.filter((p) => p.t >= a && p.t <= b),
          d,
          cfg.areas,
          cfg,
        );
      wk && auto.set(d, { date: d, work_in: wk.in, work_out: wk.out });
    }
  }
  let ov = new Map(
      (
        await env.DB.prepare("SELECT * FROM rec_days WHERE date >= ? AND date <= ?").bind(from, today).all()
      ).results.map((r) => [r.date, r]),
    ),
    ins = [],
    outs = [],
    tos = [],
    editedIn = 0,
    editedOut = 0,
    editedTo = 0;
  for (let c of [...auto.values()].sort((x, y) => (x.date < y.date ? -1 : 1))) {
    let o = ov.get(c.date) || {};
    if (o.work_clear || c.work_in == null) continue;
    let e = edgeFor(cfg, c.date),
      skipBits = Number(o.edge_skip) || 0;
    if (c.date > start && !(skipBits & 2))
      if (o.work_in != null) {
        let d = (o.work_in - (c.work_in - e.in * 60)) / 60;
        Math.abs(d) <= 60 && (ins.push(d), (editedIn += 1));
      } else c.date < today && ins.push(e.in);
    let isTo = Number(o.to_min) > 0,
      arr = skipBits & 1 ? [] : isTo ? tos : outs;
    if (o.work_out != null) {
      if (c.work_out != null) {
        let d = (c.work_out + e.out * 60 - o.work_out) / 60;
        Math.abs(d) <= 60 && !(skipBits & 1) && (arr.push(d), isTo ? (editedTo += 1) : (editedOut += 1));
      }
    } else c.work_out != null && c.date < today && arr.push(isTo ? e.to : e.out);
  }
  let avg = (a) => a.reduce((x, y) => x + y, 0) / a.length,
    info = {
      at: today,
      from,
      n_in: ins.length,
      n_out: outs.length,
      n_to: tos.length,
      edited_in: editedIn,
      edited_out: editedOut,
      edited_to: editedTo,
      avg_in: ins.length ? Math.round(avg(ins) * 10) / 10 : null,
      avg_out: outs.length ? Math.round(avg(outs) * 10) / 10 : null,
      avg_to: tos.length ? Math.round(avg(tos) * 10) / 10 : null,
    },
    fit2 = (a, cur) => (a.length ? Math.min(60, Math.max(0, Math.round(avg(a)))) : cur),
    newIn = fit2(ins, cfg.in_min),
    newOut = fit2(outs, cfg.out_min),
    newTo = fit2(tos, cfg.out_to_min),
    row = await env.DB.prepare("SELECT value FROM rec_cfg WHERE key = 'cfg'").first(),
    raw = {};
  try {
    raw = row ? JSON.parse(row.value) : {};
  } catch {
    raw = {};
  }
  return (
    (raw.edge_hist = pushEdge(
      cfg.edge_hist,
      { in: cfg.in_min, out: cfg.out_min, to: cfg.out_to_min },
      { in: newIn, out: newOut, to: newTo },
    )),
    (raw.edge_auto = {
      ...info,
      in_min: newIn,
      out_min: newOut,
      out_to_min: newTo,
      changed: newIn !== cfg.in_min || newOut !== cfg.out_min || newTo !== cfg.out_to_min,
    }),
    await saveRecCfgRaw(env, raw),
    raw.edge_auto
  );
}
var recVer = (cfg) => {
  let s = JSON.stringify(cfg.areas || []),
    h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return "a".concat(h.toString(36));
};
async function listRecords(env, q, user) {
  let today = kstToday(),
    from = q.get("from"),
    to = q.get("to");
  if (!isDate(from) || !isDate(to) || from > to) return fail3("기간을 확인해 주세요.");
  if ((Date.parse(to) - Date.parse(from)) / 864e5 > 400) return fail3("기간은 400일까지 볼 수 있어요.");
  let cfg = await recConfig(env),
    askedTo = to,
    future = [];
  if (
    (askedTo > today &&
      user &&
      user.admin &&
      !q.get("who") &&
      (future = (
        await env.DB.prepare(
          "SELECT date, leave_h, leave_note FROM rec_days WHERE date > ? AND date >= ? AND date <= ? AND (leave_h > 0 OR leave_note <> '')",
        )
          .bind(today, from, askedTo)
          .all()
          .catch(() => ({ results: [] }))
      ).results.map((x) => ({
        date: x.date,
        leave_h: Number(x.leave_h) || 0,
        leave_note: x.leave_note || "",
        future: 1,
      }))),
    to > today && (to = today),
    from > to)
  )
    return json3({ cfg, today, days: future, pending: 0 });
  let ver = recVer(cfg),
    asked = String(q.get("who") || ""),
    who = asked && user && user.admin ? asked : (user && user.who) || "",
    admin = !!(user && user.admin) && who === ((user && user.who) || ""),
    dates = [];
  for (let d = from; d <= to; d = dayAdd(d, 1)) dates.push(d);
  let finalBefore = dayAdd(today, -1),
    cached = new Map(
      (
        await env.DB.prepare("SELECT * FROM rec_cache WHERE who = ? AND date >= ? AND date <= ? AND ver = ?")
          .bind(who, from, to, ver)
          .all()
      ).results.map((r) => [r.date, r]),
    ),
    old = dates.filter((d) => d < finalBefore && !cached.has(d)),
    oldNow = old.slice(-REC.cacheBatch),
    todo = oldNow.concat(dates.filter((d) => d >= finalBefore)),
    computed = new Map();
  if (todo.length) {
    let lo = kstSec2(dayAdd(todo[0], -1), 18),
      hi = kstSec2(dayAdd(todo[todo.length - 1], 1), 3),
      pts = cleanPts(
        (
          await env.DB.prepare(
            "SELECT tst AS t, lat, lng, acc FROM tracks WHERE who = ? AND tst >= ? AND tst <= ? ORDER BY tst",
          )
            .bind(who, lo, hi)
            .all()
        ).results,
      ),
      sigs = [];
    try {
      sigs = (
        await env.DB.prepare(
          "SELECT tst AS t, kind FROM rec_signals WHERE who = ? AND tst >= ? AND tst <= ? ORDER BY tst",
        )
          .bind(who, lo, hi)
          .all()
      ).results;
    } catch {
      sigs = [];
    }
    let watch = [];
    try {
      watch = (
        await env.DB.prepare(
          "SELECT start_tst, end_tst FROM health_sleep WHERE who = ? AND end_tst >= ? AND start_tst <= ?",
        )
          .bind(who, lo - 14 * 86400, hi + 14 * 86400)
          .all()
      ).results;
    } catch {
      watch = [];
    }
    let between = (a, b) => pts.filter((p) => p.t >= a && p.t <= b);
    for (let d of todo) {
      let mid = kstSec2(d, 7),
        sl = watch.some((w) => Math.abs(w.end_tst - mid) < 14 * 86400)
          ? watchSleep(watch, d)
          : sleepFor(between(kstSec2(dayAdd(d, -1), 18), kstSec2(d, 14)), d, sigs, watch),
        wk = admin ? workFor(between(kstSec2(d, 1), kstSec2(dayAdd(d, 1), 3)), d, cfg.areas, cfg) : null;
      computed.set(d, {
        sleep_start: sl ? sl.start : null,
        sleep_end: sl ? sl.end : null,
        sleep_src: sl ? sl.src : "",
        work_in: wk ? wk.in : null,
        work_out: wk ? wk.out : null,
      });
    }
    let saves = oldNow.map((d) => {
      let c = computed.get(d);
      return env.DB.prepare(
        "INSERT OR REPLACE INTO rec_cache (who, date, ver, sleep_start, sleep_end, sleep_src, work_in, work_out) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(who, d, ver, c.sleep_start, c.sleep_end, c.sleep_src, c.work_in, c.work_out);
    });
    for (let i = 0; i < saves.length; i += 50) await env.DB.batch(saves.slice(i, i + 50));
  }
  let ov = admin
      ? new Map(
          (
            await env.DB.prepare("SELECT * FROM rec_days WHERE date >= ? AND date <= ?").bind(from, to).all()
          ).results.map((r) => [r.date, r]),
        )
      : new Map(),
    kstDay = (t) => new Date((t + 9 * 3600) * 1e3).toISOString().slice(0, 10),
    steps = new Map(),
    body = new Map(),
    hr = new Map(),
    stepsFixed = new Set();
  try {
    let a = kstSec2(from, 0),
      b = kstSec2(dayAdd(to, 1), 0),
      hd = new Map();
    try {
      hd = new Map(
        (
          await env.DB.prepare("SELECT * FROM health_day WHERE who = ? AND date >= ? AND date <= ?")
            .bind(who, from, to)
            .all()
        ).results.map((r) => [r.date, r]),
      );
    } catch {
      await env.DB.prepare(HEALTH_DAY_SQL).run();
    }
    let need = dates.filter((d) => d >= finalBefore || !hd.has(d)),
      runs = [];
    for (let d of need) {
      let last = runs[runs.length - 1];
      last && dayAdd(last[last.length - 1], 1) === d ? last.push(d) : runs.push([d]);
    }
    let saveDay = [];
    for (let run of runs) {
      let ra = kstSec2(run[0], 0),
        rb = kstSec2(dayAdd(run[run.length - 1], 1), 0),
        byDay = new Map();
      for (let r of (
        await env.DB.prepare(
          "SELECT start_tst, end_tst, count FROM health_steps WHERE who = ? AND start_tst >= ? AND start_tst < ?",
        )
          .bind(who, ra, rb)
          .all()
      ).results) {
        let d = kstDay(r.start_tst);
        (byDay.has(d) || byDay.set(d, []), byDay.get(d).push(r));
      }
      let hrDay = new Map();
      try {
        for (let r of (
          await env.DB.prepare("SELECT tst, bpm FROM health_hr WHERE who = ? AND tst >= ? AND tst < ?")
            .bind(who, ra, rb)
            .all()
        ).results) {
          let d = kstDay(r.tst),
            x = hrDay.get(d) || { sum: 0, n: 0, min: 1 / 0 };
          ((x.sum += r.bpm), x.n++, (x.min = Math.min(x.min, r.bpm)), hrDay.set(d, x));
        }
      } catch {}
      for (let d of run) {
        let st = byDay.has(d) ? daySteps(byDay.get(d)) : null,
          x = hrDay.get(d),
          row = {
            date: d,
            steps: st,
            hr_avg: x ? Math.round(x.sum / x.n) : null,
            hr_min: x ? Math.round(x.min) : null,
            hr_n: x ? x.n : 0,
          };
        (hd.set(d, row), d < finalBefore && saveDay.push(row));
      }
    }
    for (let i = 0; i < Math.min(saveDay.length, 12); i += 12)
      await env.DB.batch(
        saveDay
          .slice(i, i + 12)
          .map((r) =>
            env.DB.prepare(
              "INSERT OR REPLACE INTO health_day (who, date, steps, hr_avg, hr_min, hr_n) VALUES (?, ?, ?, ?, ?, ?)",
            ).bind(who, r.date, r.steps, r.hr_avg, r.hr_min, r.hr_n),
          ),
      );
    for (let [d, r] of hd)
      (r.steps != null && steps.set(d, r.steps), r.hr_n && hr.set(d, { avg: r.hr_avg, min: r.hr_min, n: r.hr_n }));
    try {
      for (let r of (
        await env.DB.prepare(
          "SELECT date, steps FROM health_fix WHERE who = ? AND date >= ? AND date <= ? AND steps IS NOT NULL",
        )
          .bind(who, from, to)
          .all()
      ).results)
        (steps.set(r.date, r.steps), stepsFixed.add(r.date));
    } catch {}
    for (let r of (
      await env.DB.prepare(
        "SELECT tst, kind, value FROM health_body WHERE who = ? AND tst >= ? AND tst < ? ORDER BY tst",
      )
        .bind(who, a, b)
        .all()
    ).results) {
      let d = kstDay(r.tst);
      body.set(d, { ...(body.get(d) || {}), [r.kind]: r.value });
    }
  } catch {}
  if (admin)
    try {
      await applyVolPunches(env, who, dates, computed, cached, ov);
    } catch (err) {
      console.error("vol", err);
    }
  let watchAll = [];
  try {
    watchAll = (
      await env.DB.prepare(
        "SELECT start_tst, end_tst, stages FROM health_sleep WHERE who = ? AND end_tst >= ? AND start_tst <= ?",
      )
        .bind(who, kstSec2(dayAdd(from, -15), 0), kstSec2(dayAdd(to, 15), 0))
        .all()
    ).results;
  } catch {
    watchAll = [];
  }
  let watchFix = (d, c) => {
      if (!c || !watchAll.length) return c;
      let mid = kstSec2(d, 7);
      if (!watchAll.some((w2) => Math.abs(w2.end_tst - mid) < 14 * 86400)) return c;
      let w = watchSleep(watchAll, d);
      return {
        ...c,
        sleep_start: w ? w.start : null,
        sleep_end: w ? w.end : null,
        sleep_src: w ? "watch" : "",
        sleep_stages: w ? stageSum(watchAll, w) : null,
      };
    },
    days = dates.map((d) => {
      let c = watchFix(d, computed.get(d) || cached.get(d) || null),
        o = ov.get(d) || {},
        cleared = !!o.work_clear && o.work_in == null && o.work_out == null,
        toOn = Number(o.to_min) > 0,
        eD = toOn ? edgeFor(cfg, d) : null,
        toSec = toOn ? (eD.to - eD.out) * 60 : 0,
        pick = (k) =>
          o[k] != null
            ? o[k]
            : cleared && (k === "work_in" || k === "work_out")
              ? null
              : c
                ? k === "work_out" && c.work_out != null
                  ? c.work_out - toSec
                  : c[k]
                : null;
      return {
        date: d,
        sleep_start: pick("sleep_start"),
        sleep_end: pick("sleep_end"),
        sleep_src: o.sleep_start != null || o.sleep_end != null ? "manual" : (c && c.sleep_src) || "",
        work_in: pick("work_in"),
        work_out: pick("work_out"),
        work_src:
          o.work_in != null || o.work_out != null
            ? "manual"
            : cleared
              ? "cleared"
              : c && c.work_in != null
                ? "gps"
                : "",
        in_src:
          o.work_in != null
            ? o.punch_in != null && o.punch_in === o.work_in
              ? "punch"
              : "manual"
            : c && c.work_in != null && !cleared
              ? "gps"
              : "",
        out_src:
          o.work_out != null
            ? o.punch_out != null && o.punch_out === o.work_out
              ? "punch"
              : "manual"
            : c && c.work_out != null && !cleared
              ? "gps"
              : "",
        leave_h: Number(o.leave_h) || (o.off ? 8 : 0),
        leave_note: o.leave_note || "",
        extra_min: Number(o.extra_min) || 0,
        work_min: o.work_min != null && !o.work_clear ? Number(o.work_min) : null,
        to_on: toOn ? 1 : 0,
        edge_skip: Math.max(0, Math.min(3, Number(o.edge_skip) || 0)),
        to_min: toSec / 60,
        steps: steps.has(d) ? steps.get(d) : null,
        steps_fixed: stepsFixed.has(d) || void 0,
        stages: c && c.sleep_stages ? c.sleep_stages : null,
        hr: hr.get(d) || null,
        body: body.get(d) || null,
        auto: c
          ? { sleep_start: c.sleep_start, sleep_end: c.sleep_end, work_in: c.work_in, work_out: c.work_out }
          : null,
        pending: !c,
      };
    }),
    months = [];
  try {
    months = (
      await env.DB.prepare("SELECT ym, wage, required_h, max_h, ot_h, ot_pay FROM rec_months ORDER BY ym").all()
    ).results;
  } catch {
    months = [];
  }
  if ((admin && (months = await contractWages(env, months)), !admin)) {
    let HEALTH = [
      "date",
      "sleep_start",
      "sleep_end",
      "sleep_src",
      "steps",
      "steps_fixed",
      "stages",
      "hr",
      "body",
      "pending",
    ];
    return json3({
      cfg: null,
      today,
      days: days.map((d) => Object.fromEntries(HEALTH.map((k) => [k, d[k]]))),
      months: [],
      pending: old.length - oldNow.length,
    });
  }
  return json3({
    cfg,
    today,
    days: future.length ? days.concat(future) : days,
    months,
    pending: old.length - oldNow.length,
  });
}
async function saveRecConfig(req, env) {
  let b = await req.json(),
    wage = Math.round(Number(String(b.wage ?? "").replace(/,/g, ""))),
    threshold = Number(b.threshold);
  if (!(wage > 0 && wage < 1e7)) return fail3("시급을 확인해 주세요.");
  if (!(threshold >= 0 && threshold <= 300)) return fail3("초과기준시간을 확인해 주세요.");
  let list = Array.isArray(b.areas) ? b.areas : [];
  if (list.length > 10) return fail3("근무지는 10곳까지 넣을 수 있어요.");
  let areas = [];
  for (let a of list) {
    let name = clip(a && a.name, 40).trim() || "근무지 ".concat(areas.length + 1);
    if (a && a.circle) {
      let c = {
        lat: Number(a.circle.lat),
        lng: Number(a.circle.lng),
        radius: Math.round(Number(a.circle.radius) || 200),
      };
      if (!(Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180 && c.radius >= 50 && c.radius <= 3e3))
        return fail3("'".concat(name, "' 위치를 확인해 주세요."));
      areas.push({ name, circle: c });
      continue;
    }
    let pts = Array.isArray(a && a.pts) ? a.pts.map((q) => [Number(q && q[0]), Number(q && q[1])]) : [];
    if (pts.length < 3 || pts.length > 300 || pts.some(([la, ln]) => !(Math.abs(la) <= 90 && Math.abs(ln) <= 180)))
      return fail3("'".concat(name, "' 영역은 지도에서 점을 3개 이상 찍어 주세요."));
    areas.push({ name, pts: pts.map(([la, ln]) => [Math.round(la * 1e6) / 1e6, Math.round(ln * 1e6) / 1e6]) });
  }
  let prev = await recConfig(env),
    inMin = Number(b.in_min ?? REC.edgeMin),
    outMin = Number(b.out_min ?? REC.edgeMin),
    toMin = Number(b.out_to_min ?? prev.out_to_min);
  if (![inMin, outMin, toMin].every((v) => Number.isInteger(v) && v >= 0 && v <= 60))
    return fail3("출근·퇴근 보정은 0~60분으로 넣어 주세요.");
  let hist = pushEdge(
      prev.edge_hist,
      { in: prev.in_min, out: prev.out_min, to: prev.out_to_min },
      { in: inMin, out: outMin, to: toMin },
    ),
    autoEdge = b.auto_edge === void 0 ? prev.auto_edge : !!b.auto_edge;
  return (
    await saveRecCfgRaw(env, {
      wage,
      threshold,
      areas,
      edge_hist: hist,
      auto_edge: autoEdge,
      edge_auto: prev.edge_auto,
    }),
    json3(await recConfig(env))
  );
}
async function saveRecDay(req, env, date) {
  if (!isDate(date)) return fail3("날짜가 올바르지 않습니다.");
  let b = await req.json(),
    t = (v) => {
      if (v == null || v === "") return null;
      let n = Number(v);
      return Number.isInteger(n) && n > 946684800 && n < 4102444800 ? n : NaN;
    },
    row = { sleep_start: t(b.sleep_start), sleep_end: t(b.sleep_end), work_in: t(b.work_in), work_out: t(b.work_out) };
  if (Object.values(row).some((v) => Number.isNaN(v))) return fail3("시각을 확인해 주세요.");
  if (row.sleep_start && row.sleep_end && row.sleep_end <= row.sleep_start)
    return fail3("기상 시각이 취침 시각보다 빨라요.");
  if (row.work_in && row.work_out && row.work_out <= row.work_in) return fail3("퇴근 시각이 출근 시각보다 빨라요.");
  if (row.work_in && (row.work_in < kstSec2(date, 0) || row.work_in >= kstSec2(dayAdd(date, 1), 6)))
    return fail3("출근 시각의 날짜가 ".concat(date, "가 아니에요. 날짜를 확인해 주세요."));
  if (row.work_out && row.work_in && row.work_out - row.work_in > 24 * 3600)
    return fail3("출근부터 퇴근까지 24시간이 넘어요. 퇴근 날짜를 확인해 주세요.");
  let leave = Number(b.leave_h) || 0,
    extra = Number(b.extra_min) || 0;
  if (!Number.isInteger(leave) || leave < 0 || leave > 8) return fail3("근태는 1~8시간 중에서 골라 주세요.");
  if (!Number.isInteger(extra) || extra < 0 || extra > 1440) return fail3("제외시간을 확인해 주세요.");
  let note = leave ? clip(b.leave_note, 60).trim() : "",
    toMin = Number(b.to_min) > 0 ? 1 : 0,
    edgeSkip = Math.max(0, Math.min(3, Math.round(Number(b.edge_skip) || 0))),
    clear = b.work_clear && row.work_in === null && row.work_out === null ? 1 : 0,
    workMin = null;
  if (b.work_min !== void 0) {
    if (
      ((workMin = b.work_min === null || b.work_min === "" ? null : Math.round(Number(b.work_min))),
      workMin !== null && !(workMin >= 0 && workMin <= 1440))
    )
      return fail3("최종 근무시간을 확인해 주세요.");
  } else {
    let prev = await env.DB.prepare("SELECT work_min FROM rec_days WHERE date = ?")
      .bind(date)
      .first()
      .catch(() => null);
    workMin = prev && prev.work_min != null ? prev.work_min : null;
  }
  [row.sleep_start, row.sleep_end, row.work_in, row.work_out].every((v) => v === null) &&
  !leave &&
  !extra &&
  !clear &&
  workMin === null &&
  !toMin &&
  !edgeSkip
    ? await env.DB.prepare("DELETE FROM rec_days WHERE date = ?").bind(date).run()
    : await env.DB.prepare(
        "INSERT INTO rec_days (date, sleep_start, sleep_end, work_in, work_out, off, leave_h, leave_note, extra_min, work_clear, work_min, to_min, edge_skip, updated_at)\n       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(date) DO UPDATE SET sleep_start = excluded.sleep_start, sleep_end = excluded.sleep_end, work_in = excluded.work_in, work_out = excluded.work_out, off = excluded.off, leave_h = excluded.leave_h, leave_note = excluded.leave_note, extra_min = excluded.extra_min, work_clear = excluded.work_clear, work_min = excluded.work_min, to_min = excluded.to_min, edge_skip = excluded.edge_skip, updated_at = datetime('now')",
      )
        .bind(
          date,
          row.sleep_start,
          row.sleep_end,
          row.work_in,
          row.work_out,
          leave === 8 ? 1 : 0,
          leave,
          note,
          extra,
          clear,
          clear ? null : workMin,
          toMin,
          edgeSkip,
        )
        .run();
  let edge = await recalibrateEdges(env).catch((err) => (console.error("edge:", err && err.message), null));
  return json3({ ok: !0, edge });
}
async function importRecWork(req, env) {
  let b = await req.json().catch(() => ({})),
    days = (Array.isArray(b.days) ? b.days : []).filter(
      (d) => isDate(d && d.date) && Number.isFinite(Number(d.min)) && d.min >= 0 && d.min <= 1440,
    ),
    months = (Array.isArray(b.months) ? b.months : []).filter((m) => /^\d{4}-\d{2}$/.test(m && m.ym));
  if (days.length > 3e3 || months.length > 400) return fail3("한 번에 3000일·400달까지 넣을 수 있어요.");
  let stmts = [
    ...days.map((d) =>
      env.DB.prepare(
        "INSERT INTO rec_days (date, work_min, work_clear, updated_at) VALUES (?, ?, 0, datetime('now'))\n         ON CONFLICT(date) DO UPDATE SET work_min = excluded.work_min, work_clear = 0, updated_at = datetime('now')",
      ).bind(d.date, Math.round(Number(d.min))),
    ),
    ...months.map((m) =>
      env.DB.prepare(
        "INSERT OR REPLACE INTO rec_months (ym, wage, required_h, max_h, ot_h, ot_pay, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
      ).bind(m.ym, numOrNull(m.wage), numOrNull(m.required), numOrNull(m.max), numOrNull(m.ot), numOrNull(m.pay)),
    ),
  ];
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return json3({ ok: !0, days: days.length, months: months.length });
}
async function clearRecWork(req, env) {
  let b = await req.json().catch(() => ({})),
    dates = Array.isArray(b.dates) ? [...new Set(b.dates.filter(isDate))] : [];
  if (!dates.length || dates.length > 62) return fail3("날짜를 1~62개 골라 주세요.");
  let on = b.restore ? 0 : 1;
  return (
    await env.DB.batch(
      dates.map((d) =>
        env.DB.prepare(
          "INSERT INTO rec_days (date, work_in, work_out, work_clear, updated_at) VALUES (?, NULL, NULL, ?, datetime('now'))\n         ON CONFLICT(date) DO UPDATE SET work_in = NULL, work_out = NULL, work_min = NULL, work_clear = excluded.work_clear, updated_at = datetime('now')",
        ).bind(d, on),
      ),
    ),
    json3({ ok: !0, count: dates.length })
  );
}
var ACT_TARGETS = [
  [/^\/api\/events/, "일정"],
  [/^\/api\/ledger/, "가계부"],
  [/^\/api\/visits/, "장소"],
  [/^\/api\/media/, "사진·영상"],
  [/^\/api\/weekly/, "스케쥴"],
  [/^\/api\/(plans|plan-items)/, "여행일정"],
  [/^\/api\/accounts/, "카드·계좌"],
  [/^\/api\/categories/, "가계부 분류"],
  [/^\/api\/members/, "가족 구성원"],
  [/^\/api\/settings/, "설정"],
  [/^\/api\/records/, "기록"],
  [/^\/api\/pay/, "급여 명세서"],
  [/^\/api\/sms/, "문자"],
  [/^\/api\/sheets/, "구글 시트"],
  [/^\/api\/admin/, "서버 업데이트"],
];
async function logActivity(env, user, method, path, body, status) {
  if (!user || status >= 400) return;
  if (method === "GET") {
    if (
      path !== "/api/bootstrap" ||
      (await env.DB.prepare(
        "SELECT id FROM activity WHERE email = ? AND action = '앱 열기' AND at > datetime('now', '-30 minutes')",
      )
        .bind(user.email)
        .first())
    )
      return;
    await env.DB.prepare("INSERT INTO activity (email, action) VALUES (?, '앱 열기')").bind(user.email).run();
    return;
  }
  let t = ACT_TARGETS.find(([re]) => re.test(path));
  if (!t) return;
  let verb = method === "DELETE" ? "삭제" : method === "POST" && !/\/(order|sync|deploy)$/.test(path) ? "추가" : "수정",
    detail = "";
  try {
    let b = JSON.parse(body || "{}");
    detail = String(
      b.title || b.name || (b.amount ? "".concat(Number(b.amount).toLocaleString("ko-KR"), "원") : "") || "",
    ).slice(0, 60);
  } catch {
    detail = "";
  }
  await env.DB.prepare("INSERT INTO activity (email, action, target, detail) VALUES (?, ?, ?, ?)")
    .bind(user.email, verb, t[1], detail)
    .run();
}
async function listActivity(env, url) {
  let email = (url.searchParams.get("email") || "").trim().toLowerCase(),
    limit = Math.min(300, Math.max(10, Number(url.searchParams.get("limit")) || 100)),
    stmt = email
      ? env.DB.prepare("SELECT * FROM activity WHERE lower(email) = ? ORDER BY id DESC LIMIT ?").bind(email, limit)
      : env.DB.prepare("SELECT * FROM activity ORDER BY id DESC LIMIT ?").bind(limit);
  try {
    return json3((await stmt.all()).results);
  } catch {
    return json3([]);
  }
}
var DEPLOY_TARGETS = {
  api: { script: PERSONAL.scriptApi || "family-log-api", files: ["worker.js", "worker.min.js"] },
  track: { script: PERSONAL.scriptTrack || "family-log-track", files: ["track-worker.js", "track-worker.min.js"] },
};
async function deployFile(env, target) {
  let t = DEPLOY_TARGETS[target];
  if (!t) return null;
  let best = null;
  for (let f of t.files) {
    let key = await newestUpload(env, f);
    if (!key) continue;
    let head = await env.MEDIA.head(key);
    head &&
      (!best || new Date(head.uploaded) > new Date(best.uploaded)) &&
      (best = { key, uploaded: head.uploaded, size: head.size });
  }
  return best;
}
async function deployStatus(env) {
  let out = { ready: !!(cfToken(env) && cfAccount(env)), targets: {}, schemaError };
  for (let k of Object.keys(DEPLOY_TARGETS)) {
    let f = await deployFile(env, k);
    out.targets[k] = {
      script: DEPLOY_TARGETS[k].script,
      file: f ? f.key : "",
      uploaded: f ? new Date(f.uploaded).toISOString() : "",
      size: f ? f.size : 0,
    };
  }
  return json3(out);
}
var cfToken = (env) =>
    String(env.CF_API_TOKEN || "")
      .replace(/^\s*(bearer\s+)?["']?|["']?\s*$/gi, "")
      .trim(),
  cfAccount = (env) => String(env.CF_ACCOUNT_ID || "").replace(/[^0-9a-f]/gi, "");
async function cfApi(env, path, init = {}) {
  let r = await fetch("https://api.cloudflare.com/client/v4/accounts/".concat(cfAccount(env)).concat(path), {
      ...init,
      headers: { Authorization: "Bearer ".concat(cfToken(env)), ...(init.headers || {}) },
    }),
    body = await r.json().catch(() => ({}));
  if (!r.ok || body.success === !1) {
    let msg =
      (body.errors || [])
        .map((e) =>
          ""
            .concat(e.code || "", " ")
            .concat(e.message || "")
            .trim(),
        )
        .join(" / ") || "HTTP ".concat(r.status);
    throw (/10000|Authentication/i.test(msg) && (msg += " · ".concat(await tokenHint(env))), new Error(msg));
  }
  return body.result;
}
async function tokenHint(env) {
  let t = cfToken(env);
  if (!t) return "CF_API_TOKEN이 비어 있어요";
  let shape = "토큰 길이 ".concat(t.length, "자").concat(/\s/.test(t) ? ", 중간에 빈칸 있음" : "");
  try {
    let j = await (
      await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
        headers: { Authorization: "Bearer ".concat(t) },
      })
    )
      .json()
      .catch(() => ({}));
    return j.success && j.result && j.result.status === "active"
      ? ""
          .concat(shape, ", 토큰은 정상(active)이에요 → 토큰의 계정(Account Resources)이 CF_ACCOUNT_ID(")
          .concat(cfAccount(env).slice(0, 6), "…)와 다른지 확인해 주세요")
      : "".concat(
          shape,
          ", Cloudflare가 이 토큰을 모른대요 → 토큰 값을 다시 복사해 넣어 주세요 (토큰 이름이나 Global API Key가 아니라, 만들 때 한 번 보여 준 긴 값)",
        );
  } catch {
    return shape;
  }
}
var FREE = { d1Read: 5e6, d1Write: 1e5, workerReq: 1e5, d1SizeMB: 500, r2A: 1e6, r2B: 1e7, r2GB: 10 };
async function cfGraph(env, query) {
  let r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { Authorization: "Bearer ".concat(cfToken(env)), "content-type": "application/json" },
      body: JSON.stringify({ query }),
    }),
    j = await r.json().catch(() => ({}));
  if (j.errors && j.errors.length) throw new Error(j.errors.map((e) => e.message).join(" / "));
  let acc = j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
  if (!acc) throw new Error("HTTP ".concat(r.status));
  return acc;
}
async function cfUsage(env) {
  if (!cfToken(env) || !cfAccount(env))
    return fail3("Cloudflare 연결 정보(CF_API_TOKEN)가 아직 없어요. ⚙ → ✅ 준비 점검에서 확인해 주세요.", 409);
  let today = new Date().toISOString().slice(0, 10),
    week = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10),
    month = "".concat(today.slice(0, 8), "01"),
    acc = 'accounts(filter: { accountTag: "'.concat(cfAccount(env), '" })'),
    q = (body) => "query { viewer { ".concat(acc, " { ").concat(body, " } } }"),
    out = { day: today, free: FREE, errors: [] },
    run = async (name, query, fn) => {
      try {
        fn(await cfGraph(env, query));
      } catch (err) {
        out.errors.push("".concat(name, ": ").concat(err.message));
      }
    };
  await Promise.all([
    run(
      "D1",
      q(
        'd1AnalyticsAdaptiveGroups(limit: 1000, filter: { date_geq: "'
          .concat(week, '", date_leq: "')
          .concat(today, '" }) { sum { rowsRead rowsWritten readQueries writeQueries } dimensions { date } }'),
      ),
      (a) => {
        let by = new Map();
        for (let g of a.d1AnalyticsAdaptiveGroups || []) {
          let d = g.dimensions.date,
            x = by.get(d) || { date: d, read: 0, write: 0 };
          ((x.read += g.sum.rowsRead || 0), (x.write += g.sum.rowsWritten || 0), by.set(d, x));
        }
        out.d1 = [...by.values()].sort((x, y) => (x.date < y.date ? 1 : -1));
      },
    ),
    run(
      "Worker",
      q(
        'workersInvocationsAdaptive(limit: 1000, filter: { date_geq: "'
          .concat(week, '", date_leq: "')
          .concat(today, '" }) { sum { requests errors } dimensions { date scriptName } }'),
      ),
      (a) => {
        let by = new Map();
        for (let g of a.workersInvocationsAdaptive || []) {
          let d = g.dimensions.date,
            x = by.get(d) || { date: d, requests: 0, errors: 0, scripts: {} };
          ((x.requests += g.sum.requests || 0),
            (x.errors += g.sum.errors || 0),
            (x.scripts[g.dimensions.scriptName] = (x.scripts[g.dimensions.scriptName] || 0) + (g.sum.requests || 0)),
            by.set(d, x));
        }
        out.workers = [...by.values()].sort((x, y) => (x.date < y.date ? 1 : -1));
      },
    ),
    run(
      "D1 크기",
      q(
        'd1StorageAdaptiveGroups(limit: 100, filter: { date_geq: "'
          .concat(week, '", date_leq: "')
          .concat(today, '" }, orderBy: [date_DESC]) { max { databaseSizeBytes } dimensions { date databaseId } }'),
      ),
      (a) => {
        let last = new Map();
        for (let g of a.d1StorageAdaptiveGroups || [])
          last.has(g.dimensions.databaseId) || last.set(g.dimensions.databaseId, g.max.databaseSizeBytes || 0);
        out.d1SizeBytes = Math.max(0, ...last.values());
      },
    ),
    run(
      "R2",
      q(
        'r2OperationsAdaptiveGroups(limit: 1000, filter: { date_geq: "'
          .concat(month, '", date_leq: "')
          .concat(today, '" }) { sum { requests } dimensions { actionType } }'),
      ),
      (a) => {
        let A = 0,
          B = 0;
        for (let g of a.r2OperationsAdaptiveGroups || []) {
          let t = g.dimensions.actionType || "";
          /^(Get|Head)/.test(t) ? (B += g.sum.requests || 0) : /^Delete/.test(t) || (A += g.sum.requests || 0);
        }
        out.r2 = { month: month.slice(0, 7), classA: A, classB: B };
      },
    ),
    run(
      "R2 용량",
      q(
        'r2StorageAdaptiveGroups(limit: 100, filter: { date_geq: "'
          .concat(week, '", date_leq: "')
          .concat(
            today,
            '" }, orderBy: [date_DESC]) { max { payloadSize metadataSize } dimensions { date bucketName } }',
          ),
      ),
      (a) => {
        let last = new Map();
        for (let g of a.r2StorageAdaptiveGroups || [])
          last.has(g.dimensions.bucketName) ||
            last.set(g.dimensions.bucketName, (g.max.payloadSize || 0) + (g.max.metadataSize || 0));
        out.r2Bytes = [...last.values()].reduce((x, y) => x + y, 0);
      },
    ),
  ]);
  try {
    out.apis = await (await quotaStatus(env)).json();
  } catch {
    out.apis = null;
  }
  return json3(out);
}
async function deployAutoCheck(env) {
  let f = await deployFile(env, "api");
  if (!f) return json3({ running: VERSION, r2: "" });
  let obj = await env.MEDIA.get(f.key, { range: { offset: 0, length: 12e4 } }),
    head = obj ? await obj.text() : "",
    v =
      (head.match(/VERSION\s*=\s*["'](20\d\d\.\d\d\.\d\d-[a-z]+)["']/) ||
        head.match(/\((20\d\d\.\d\d\.\d\d-[a-z]+), 한 줄 배포용\)/) ||
        [])[1] || "",
    age = Math.round((Date.now() - new Date(f.uploaded).getTime()) / 1e3);
  return json3({
    running: VERSION,
    r2: v,
    file: f.key,
    uploaded: f.uploaded,
    age,
    newer: !!v && v > VERSION,
    ready: !!(cfToken(env) && cfAccount(env)),
  });
}
async function deployFromR2(req, env) {
  let b = await req.json().catch(() => ({}));
  return deployScript(env, b.target);
}
async function deployScript(env, target) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID)
    return fail3("Cloudflare 연결 정보(CF_API_TOKEN)가 아직 없어요. ⚙ → ✅ 준비 점검에서 확인해 주세요.", 409);
  let b = { target },
    t = DEPLOY_TARGETS[b.target];
  if (!t) return fail3("배포할 대상을 골라 주세요.");
  let f = await deployFile(env, b.target);
  if (!f) return fail3("R2에 ".concat(t.files.join(" 또는 "), " 파일이 없어요."));
  let obj = await env.MEDIA.get(f.key),
    code = obj ? await obj.text() : "";
  if (code.length < 2e3 || !/export\s*(default|\{[^}]*\bas\s+default\s*\})/.test(code))
    return fail3("".concat(f.key, " 파일이 Worker 코드가 아닌 것 같아요. 파일을 확인해 주세요."));
  if (
    b.target === "api" &&
    !code.includes("life-log") &&
    !code.includes("나의 기록장") &&
    !code.includes("우리가족 기록장")
  )
    return fail3("우리가족 기록장 Worker 코드가 아닌 것 같아요.");
  try {
    let cur = await cfApi(
        env,
        "/workers/scripts/".concat(env["SCRIPT_" + String(b.target).toUpperCase()] || t.script, "/settings"),
      ),
      bindings = (cur.bindings || []).filter((x) => !/^secret/.test(x.type));
    if (b.target === "api") {
      let certId = await env.DB.prepare("SELECT value FROM settings WHERE key = '_yqt_cert_id'")
        .first("value")
        .catch(() => null);
      certId &&
        !bindings.some((x) => x.name === "YQT_CERT") &&
        bindings.push({ type: "mtls_certificate", name: "YQT_CERT", certificate_id: certId });
    }
    let metadata = {
      main_module: "worker.js",
      compatibility_date: cur.compatibility_date || "2024-09-23",
      compatibility_flags: cur.compatibility_flags || [],
      bindings,
      keep_bindings: ["secret_text", "secret_key"],
    };
    cur.observability && (metadata.observability = cur.observability);
    let form = new FormData();
    (form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" })),
      form.append("worker.js", new Blob([code], { type: "application/javascript+module" }), "worker.js"));
    let res = await cfApi(
      env,
      "/workers/scripts/".concat(env["SCRIPT_" + String(b.target).toUpperCase()] || t.script),
      { method: "PUT", body: form },
    );
    return json3({
      ok: !0,
      script: env["SCRIPT_" + String(b.target).toUpperCase()] || t.script,
      file: f.key,
      size: code.length,
      id: res && (res.id || res.etag || ""),
      keptBindings: bindings.map((x) => "".concat(x.name, "(").concat(x.type, ")")),
    });
  } catch (err) {
    return fail3("배포하지 못했어요: ".concat(err.message), 502);
  }
}
async function heatCells(env) {
  let rows = (
      await env.DB.prepare("SELECT name, lat, lng, scope FROM trips WHERE lat IS NOT NULL AND lng IS NOT NULL")
        .all()
        .catch(() => env.DB.prepare("SELECT name, lat, lng FROM trips WHERE lat IS NOT NULL AND lng IS NOT NULL").all())
    ).results,
    cells = new Map();
  for (let r of rows) {
    let scope = r.scope === "company" ? "company" : "",
      key = "".concat(Number(r.lat).toFixed(3), ",").concat(Number(r.lng).toFixed(3), ",").concat(scope),
      c = cells.get(key) || { lat: Number(r.lat), lng: Number(r.lng), count: 0, names: new Set(), scope };
    (c.count++, c.names.size < 3 && r.name && c.names.add(r.name), cells.set(key, c));
  }
  return json3(
    [...cells.values()].map((c) => ({ lat: c.lat, lng: c.lng, count: c.count, names: [...c.names], scope: c.scope })),
  );
}
async function serveStatic(request, env, pathname) {
  let key = pathname === "/" ? "index.html" : pathname.slice(1);
  try {
    key = decodeURIComponent(key);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  let ext = key.split(".").pop().toLowerCase();
  if (!/^[\w.-]+$/.test(key) || !STATIC_TYPES[ext]) return new Response("Not found", { status: 404 });
  if (/^(track-)?worker(\.min)?(\s?\(\d+\)|[-_]\d+)?\.js$/.test(key)) return new Response("Not found", { status: 404 });
  let idx = await staticIndex(env),
    realKey = (idx.get(key) || {}).key || (await newestUpload(env, key)) || key;
  if (key === "index.html") return serveIndex(request, env, realKey, idx);
  let obj = await env.MEDIA.get(realKey, { onlyIf: request.headers });
  if (!obj)
    return new Response("R2 버킷에 ".concat(key, " 파일이 없습니다."), {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  let versioned = new URL(request.url).searchParams.has("v"),
    headers = new Headers({
      "content-type": STATIC_TYPES[ext],
      "cache-control": versioned ? "private, max-age=31536000, immutable" : "no-cache",
      etag: obj.httpEtag,
    });
  return (
    ext === "html" && headers.set("x-access-session", JSON.stringify(accessSession(request) || {})),
    obj.body
      ? new Response(request.method === "HEAD" ? null : obj.body, { headers })
      : new Response(null, { status: 304, headers })
  );
}
var STATIC_MOD = /^(.+?)(?:\s?\(\d+\)|[-_]\d+)?(\.(?:js|css|html|json|webmanifest|svg|png|webp|jpg))$/,
  staticCache = { at: 0, map: null, job: null };