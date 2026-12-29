// track-worker.js — 조각 1 (읽기용으로 편 사본. 원본: server/track-worker.js)
// 이 조각의 이름들: PERSONAL, TRACK_VERSION, OWNER_USER, CREATE_TABLE, CREATE_SMS, CREATE_SIGNALS, WHO_TABLES, ensureWho, ready, ensureTable, json, dayKey, sameText, ownerOf, memberByKey, checkAuth, whoBearer, checkBearer, parseCard, parseSms, parseMg, seenNow, lastPt, THIN, distM, shouldSkip, chunk, STAGE_NAME, parseHealth, track_worker_default, volNearNow, volCandidate, smsFormats, SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks

// 나의 기록장 — track-worker.js (2026.12.28-a, 한 줄 배포용)
var PERSONAL = {};
const TRACK_VERSION = "2026.12.28-a",
  OWNER_USER = PERSONAL.ownerUser || "owner",
  CREATE_TABLE =
    "CREATE TABLE IF NOT EXISTS tracks (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  tst INTEGER NOT NULL,\n  day TEXT NOT NULL,\n  lat REAL NOT NULL,\n  lng REAL NOT NULL,\n  acc INTEGER,\n  vel INTEGER,\n  batt INTEGER,\n  tid TEXT NOT NULL DEFAULT '',\n  trigger TEXT NOT NULL DEFAULT '',\n  who TEXT NOT NULL DEFAULT '',\n  UNIQUE (tst, tid)\n)",
  CREATE_SMS =
    "CREATE TABLE IF NOT EXISTS sms_inbox (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  bank TEXT NOT NULL,\n  kind TEXT NOT NULL,\n  amount INTEGER NOT NULL,\n  merchant TEXT NOT NULL DEFAULT '',\n  account TEXT NOT NULL DEFAULT '',\n  balance INTEGER,\n  tx_at TEXT NOT NULL,\n  raw TEXT NOT NULL DEFAULT '',\n  status TEXT NOT NULL DEFAULT 'new',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  UNIQUE (bank, account, tx_at, amount, kind)\n)",
  CREATE_SIGNALS =
    "CREATE TABLE IF NOT EXISTS rec_signals (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  tst INTEGER NOT NULL,\n  kind TEXT NOT NULL,\n  who TEXT NOT NULL DEFAULT '',\n  UNIQUE (tst, kind)\n)",
  WHO_TABLES = {
    health_sleep: [
      "CREATE TABLE IF NOT EXISTS health_sleep (who TEXT NOT NULL DEFAULT '', end_tst INTEGER NOT NULL, start_tst INTEGER NOT NULL,\n    asleep_min INTEGER NOT NULL DEFAULT 0, stages TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (who, end_tst))",
      "end_tst, start_tst, asleep_min, stages, updated_at",
    ],
    health_steps: [
      "CREATE TABLE IF NOT EXISTS health_steps (who TEXT NOT NULL DEFAULT '', start_tst INTEGER NOT NULL, end_tst INTEGER NOT NULL, count INTEGER NOT NULL,\n    PRIMARY KEY (who, start_tst, end_tst))",
      "start_tst, end_tst, count",
    ],
    health_body: [
      "CREATE TABLE IF NOT EXISTS health_body (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (who, tst, kind))",
      "tst, kind, value",
    ],
  };
async function ensureWho(db, owner) {
  const colsOf = async (t) => {
    try {
      return (await db.prepare("PRAGMA table_info(".concat(t, ")")).all()).results.map((r) => r.name);
    } catch {
      return [];
    }
  };
  for (const t of ["tracks", "rec_signals"]) {
    const c = await colsOf(t);
    if (!(!c.length || c.includes("who"))) {
      try {
        await db.prepare("ALTER TABLE ".concat(t, " ADD COLUMN who TEXT NOT NULL DEFAULT ''")).run();
      } catch (err) {
        if (!/duplicate column/i.test(String(err && err.message))) throw err;
      }
      owner && (await db.prepare("UPDATE ".concat(t, " SET who = ? WHERE who = ''")).bind(owner).run());
    }
  }
  (await colsOf("tracks")).includes("who") &&
    (await db.prepare("CREATE INDEX IF NOT EXISTS idx_tracks_who ON tracks (who, tst)").run());
  for (const [t, [create, cols]] of Object.entries(WHO_TABLES)) {
    const c = await colsOf(t);
    if (!c.includes("who")) {
      if (!c.length) {
        await db.prepare(create).run();
        continue;
      }
      await db.batch([
        db.prepare("DROP TABLE IF EXISTS ".concat(t, "_new")),
        db.prepare(create.replace("IF NOT EXISTS ".concat(t, " "), "".concat(t, "_new "))),
        db
          .prepare(
            "INSERT OR IGNORE INTO "
              .concat(t, "_new (who, ")
              .concat(cols, ") SELECT ?, ")
              .concat(cols, " FROM ")
              .concat(t),
          )
          .bind(owner || ""),
        db.prepare("DROP TABLE ".concat(t)),
        db.prepare("ALTER TABLE ".concat(t, "_new RENAME TO ").concat(t)),
      ]);
    }
  }
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_health_sleep_who ON health_sleep (who, start_tst)").run();
}
let ready = null;
function ensureTable(env) {
  return (
    ready ||
      (ready = env.DB.batch([
        env.DB.prepare(CREATE_TABLE),
        env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tracks_day ON tracks (day, tst)"),
        env.DB.prepare(CREATE_SMS),
        env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_inbox (status, tx_at)"),
        env.DB.prepare(CREATE_SIGNALS),
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS health_hr (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, bpm REAL NOT NULL, PRIMARY KEY (who, tst))",
        ),
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS dev_seen (who TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, kind))",
        ),
        env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_rec_signals ON rec_signals (tst)"),
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS health_day (who TEXT NOT NULL, date TEXT NOT NULL, steps INTEGER, hr_avg INTEGER, hr_min INTEGER, hr_n INTEGER NOT NULL DEFAULT 0,\n        PRIMARY KEY (who, date))",
        ),
      ])
        .then(async () => ensureWho(env.DB, await ownerOf(env)))
        .catch((err) => {
          throw ((ready = null), err);
        })),
    ready
  );
}
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
function dayKey(tst) {
  return new Date(tst * 1e3 + 324e5 - 144e5).toISOString().slice(0, 10);
}
function sameText(a, b) {
  if (a.length !== b.length) return !1;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function ownerOf(env) {
  try {
    return (await env.DB.prepare("SELECT value FROM settings WHERE key = '_owner_member'").first("value")) || "";
  } catch {
    return "";
  }
}
async function memberByKey(env, key, id) {
  if (!key || key.length < 16) return null;
  try {
    const row = id
      ? await env.DB.prepare("SELECT id FROM members WHERE id = ? AND dev_key = ? AND dev_key <> ''")
          .bind(id, key)
          .first()
      : await env.DB.prepare("SELECT id FROM members WHERE dev_key = ? AND dev_key <> ''").bind(key).first();
    return row ? row.id : null;
  } catch {
    return null;
  }
}
async function checkAuth(request, env) {
  const h = request.headers.get("Authorization") || "";
  if (!h.startsWith("Basic ")) return null;
  let text;
  try {
    text = atob(h.slice(6));
  } catch {
    return !1;
  }
  const i = text.indexOf(":");
  if (i < 0) return null;
  const user = text.slice(0, i).trim(),
    pass = text.slice(i + 1);
  return env.OWNTRACKS_PASSWORD && sameText(user, OWNER_USER) && sameText(pass, env.OWNTRACKS_PASSWORD)
    ? ownerOf(env)
    : memberByKey(env, pass, user);
}
async function whoBearer(request, env) {
  const h = request.headers.get("Authorization") || "",
    tok = h.startsWith("Bearer ") ? h.slice(7).trim() : (new URL(request.url).searchParams.get("key") || "").trim();
  return tok ? (env.SMS_TOKEN && sameText(tok, env.SMS_TOKEN) ? ownerOf(env) : memberByKey(env, tok)) : null;
}
function checkBearer(request, env) {
  const h = request.headers.get("Authorization") || "";
  return !h.startsWith("Bearer ") || !env.SMS_TOKEN ? !1 : sameText(h.slice(7).trim(), env.SMS_TOKEN);
}
function parseCard(text) {
  const m = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .match(
      /삼성\s*(\d{4})\s*(승인취소|취소|승인)\s*(?:\S*\*\S*\s+)?([\d,]+)\s*원\s*(일시불|\d+\s*개월)?\s*(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})\s*(.*?)\s*(?:누적\s*([\d,]+)\s*원.*)?$/,
    );
  if (!m) return null;
  const [, card, kindRaw, amt, plan, mo, dd, hh, mi, merchant, acc] = m,
    year = new Date(Date.now() + 9 * 3600 * 1e3).getUTCFullYear(),
    p2 = (v) => String(v).padStart(2, "0");
  return {
    bank: "삼성카드",
    kind: kindRaw === "승인" ? "승인" : "취소",
    account: card,
    amount: Number(amt.replace(/,/g, "")),
    balance: acc ? Number(acc.replace(/,/g, "")) : null,
    merchant: ""
      .concat(merchant.trim())
      .concat(plan && plan !== "일시불" ? " (".concat(plan.replace(/\s+/g, ""), ")") : "")
      .slice(0, 60),
    tx_at: "".concat(year, "-").concat(p2(mo), "-").concat(p2(dd), " ").concat(p2(hh), ":").concat(mi),
  };
}
function parseSms(text) {
  const g = parseMg(text);
  return g ? { bank: "새마을금고", ...g } : parseCard(text);
}
function parseMg(text) {
  const t = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/새마을금고/.test(t)) return null;
  const m = t.match(
    /<?새마을금고>?\s*(\d[\d*-]*\d|\d[\d*]*)\s+(.*?)\s*(출금|입금)\s*([\d,]+)\s*원?\s*(?:잔액\s*([\d,]+)\s*원?)?\s*(?:(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2}))?/,
  );
  if (!m) return null;
  let [, account, rawMerchant, kind, amt, bal, mo, dd, hh, mi] = m;
  if (!mo) {
    const now = new Date(Date.now() + 324e5).toISOString();
    [mo, dd, hh, mi] = [now.slice(5, 7), now.slice(8, 10), now.slice(11, 13), now.slice(14, 16)];
  }
  const p2 = (v) => String(v).padStart(2, "0");
  [mo, dd, hh] = [p2(mo), p2(dd), p2(hh)];
  const merchant = /^[\d*-]+$/.test(rawMerchant) ? "" : rawMerchant.trim(),
    year = new Date(Date.now() + 9 * 3600 * 1e3).getUTCFullYear();
  return {
    kind,
    account,
    amount: Number(amt.replace(/,/g, "")),
    balance: bal ? Number(bal.replace(/,/g, "")) : null,
    merchant,
    tx_at: "".concat(year, "-").concat(mo, "-").concat(dd, " ").concat(hh, ":").concat(mi),
  };
}
const seenNow = (env, who, kind) =>
    env.DB.prepare(
      "INSERT INTO dev_seen (who, kind, at) VALUES (?, ?, ?) ON CONFLICT(who, kind) DO UPDATE SET at = excluded.at WHERE excluded.at - at >= 600",
    )
      .bind(who, kind, Math.floor(Date.now() / 1e3))
      .run()
      .catch(() => {}),
  lastPt = new Map(),
  THIN = { sec: 300, m: 30, maxM: 100 },
  distM = (a, b) => {
    const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
    return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * 110540);
  };
async function shouldSkip(env, who, p) {
  let last = lastPt.get(who);
  if (
    (last ||
      ((last = await env.DB.prepare("SELECT tst, lat, lng FROM tracks WHERE who = ? ORDER BY tst DESC LIMIT 1")
        .bind(who)
        .first()
        .catch(() => null)),
      last && lastPt.set(who, last)),
    !last || p.tst <= last.tst || p.trigger === "u" || p.trigger === "c" || p.trigger === "C")
  )
    return !1;
  const near = Math.max(THIN.m, Math.min(THIN.maxM, Number(p.acc) || 0));
  return p.tst - last.tst < THIN.sec && distM(last, p) < near;
}
const chunk = (a, n) => {
    const out = [];
    for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
    return out;
  },
  STAGE_NAME = { 1: "awake", 2: "sleeping", 3: "out_of_bed", 4: "light", 5: "deep", 6: "rem", 7: "awake_in_bed" };
function parseHealth(body) {
  const sec = (v) => {
      const n = Date.parse(v);
      return Number.isFinite(n) ? Math.floor(n / 1e3) : null;
    },
    num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null),
    arr = (v) => (Array.isArray(v) ? v : []),
    sleep = [];
  for (const s of arr(body && body.sleep)) {
    const end = sec(s.session_end_time || s.end_time);
    if (end === null) continue;
    const stages = arr(s.stages)
        .map((g) => ({
          stage:
            STAGE_NAME[String(g.stage)] ||
            String(g.stage || "")
              .toLowerCase()
              .slice(0, 20),
          start: sec(g.start_time),
          end: sec(g.end_time),
        }))
        .filter((g) => g.start !== null && g.end !== null && g.end > g.start),
      dur = num(s.duration_seconds);
    let start = sec(s.session_start_time || s.start_time);
    if (
      (start === null && stages.length && (start = Math.min(...stages.map((g) => g.start))),
      start === null && dur && (start = end - Math.round(dur)),
      start === null || start >= end || end - start > 20 * 3600)
    )
      continue;
    const awake = stages.filter((g) => /awake|out/.test(g.stage)).reduce((a, g) => a + (g.end - g.start), 0),
      asleep = Math.round(
        ((stages.length ? stages.reduce((a, g) => a + (g.end - g.start), 0) : end - start) - awake) / 60,
      );
    sleep.push({ start, end, asleep: Math.max(0, asleep), stages: JSON.stringify(stages.slice(0, 200)) });
  }
  const steps = [];
  for (const s of arr(body && body.steps)) {
    const start = sec(s.start_time),
      end = sec(s.end_time),
      count = Math.round(num(s.count) || 0);
    start !== null && end !== null && end >= start && count > 0 && count < 2e5 && steps.push({ start, end, count });
  }
  const bodyRows = [],
    add = (list, kind, field, f = (v) => v) => {
      for (const x of arr(list)) {
        const t = sec(x.time),
          v = num(x[field]);
        t !== null && v !== null && v > 0 && bodyRows.push({ t, kind, value: Math.round(f(v) * 100) / 100 });
      }
    };
  (add(body && body.weight, "weight", "kilograms"),
    add(body && body.body_fat, "body_fat", "percentage"),
    add(body && body.lean_body_mass, "lean_mass", "kilograms"),
    add(body && body.basal_metabolic_rate, "bmr", "watts", (w) => (w * 86400) / 4184));
  const hr = [];
  for (const x of arr(body && body.heart_rate)) {
    const t = sec(x.time || x.start_time),
      v = num(x.bpm != null ? x.bpm : x.avg);
    t !== null && v !== null && v > 20 && v < 250 && hr.push({ t, bpm: v });
  }
  return { sleep, steps, body: bodyRows, hr };
}
var track_worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/go") {
      const to = String(url.searchParams.get("to") || "/");
      const path = /^\/(?!\/)/.test(to) ? to : "/";
      const api = "https://" + url.hostname.replace(/-track(?=[.-])/, "-api");
      const web = api + path;
      const ua = request.headers.get("user-agent") || "";
      const intent =
        "intent://open?to=" +
        encodeURIComponent(path) +
        "#Intent;scheme=" +
        (PERSONAL.appScheme || "familylog") +
        ";package=" +
        (PERSONAL.appPackage || "com.familylog.app") +
        ";S.browser_fallback_url=" +
        encodeURIComponent(web) +
        ";end";
      const esc = (x) => x.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      const target = /Android/i.test(ua) ? intent : web;
      return new Response(
        '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>우리가족 기록장</title><style>body{font-family:system-ui,sans-serif;background:#f5f6f2;color:#222;display:flex;min-height:90vh;align-items:center;justify-content:center;margin:0}main{text-align:center;padding:24px}a{display:block;margin:12px auto;padding:14px 18px;border-radius:14px;text-decoration:none;font-weight:700;max-width:260px}.a{background:#1f5f4a;color:#fff}.b{background:#fff;color:#1f5f4a;border:1px solid #cfd8d3}</style></head><body><main><p>📱 기록장 앱을 여는 중이에요…</p><a class="a" href="' +
          esc(target) +
          '">앱으로 열기</a><a class="b" href="' +
          esc(web) +
          '">웹으로 열기</a></main><script>location.replace(' +
          JSON.stringify(target) +
          ");</script></body></html>",
        { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
      );
    }
    if (url.pathname === "/punch" && request.method === "POST") {
      const who2 = await whoBearer(request, env);
      if (who2 === null) return json({ error: "unauthorized" }, 401);
      const owner = await ownerOf(env);
      if (owner && who2 !== owner) return json({ error: "근무 기록은 관리자만 할 수 있어요" }, 403);
      const real = Math.floor(Date.now() / 1e3);
      let at = null,
        src = "";
      try {
        const pb = await request.json();
        at = Number(pb.at) || null;
        src = String(pb.src || "");
      } catch {}
      const now = at && at <= real + 60 && at >= real - 3 * 86400 ? Math.floor(at) : real,
        day = new Date((now + 9 * 3600) * 1e3).toISOString().slice(0, 10),
        hour = new Date((now + 9 * 3600) * 1e3).getUTCHours();
      if (src === "dbl" && !(await volNearNow(env, who2, now))) return volCandidate(env, who2, now);
      if (src === "dbl") {
        try {
          await ensureTable(env);
          await env.DB.prepare("INSERT OR IGNORE INTO rec_signals (tst, kind, who) VALUES (?, 'vol', ?)")
            .bind(now, who2)
            .run();
        } catch {}
      }
      try {
        await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN punch_in INTEGER").run();
      } catch {}
      try {
        await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN punch_out INTEGER").run();
      } catch {}
      let row = null;
      try {
        row = await env.DB.prepare("SELECT work_in, work_out FROM rec_days WHERE date = ?").bind(day).first();
      } catch {}
      let gpsIn = null;
      try {
        const g = await env.DB.prepare("SELECT work_in FROM rec_cache WHERE date = ? AND work_in IS NOT NULL LIMIT 1")
          .bind(day)
          .first();
        gpsIn = g ? g.work_in : null;
      } catch {}
      const fmt = (t) => new Date((t + 9 * 3600) * 1e3).toISOString().slice(11, 16);
      let kind;
      if (row && row.work_in != null) {
        if (now - row.work_in < 1800 && row.work_out == null)
          return json({ ok: !0, kind: "dup", day, time: fmt(row.work_in), label: "이미 입문" });
        kind = "out";
      } else if (hour < 12) kind = "in";
      else kind = (gpsIn != null && now - gpsIn > 2 * 3600) || hour >= 15 ? "out" : "in";
      if (kind === "in")
        await env.DB.prepare(
          "INSERT INTO rec_days (date, work_in, punch_in, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(date) DO UPDATE SET work_in = excluded.work_in, punch_in = excluded.punch_in, updated_at = datetime('now')",
        )
          .bind(day, now, now)
          .run();
      else
        await env.DB.prepare(
          "INSERT INTO rec_days (date, work_out, punch_out, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(date) DO UPDATE SET work_out = excluded.work_out, punch_out = excluded.punch_out, updated_at = datetime('now')",
        )
          .bind(day, now, now)
          .run();
      try {
        await env.DB.prepare("DELETE FROM rec_cache WHERE date = ?").bind(day).run();
      } catch {}
      const hm = new Date((now + 9 * 3600) * 1e3).toISOString().slice(11, 16);
      return json({ ok: !0, kind, day, time: hm, label: kind === "in" ? "입문" : "출문" });
    }
    if (url.pathname === "/w/track" && request.method === "GET") {
      const who2 = await whoBearer(request, env);
      if (who2 === null) return json({ error: "unauthorized" }, 401);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("day") || "")
        ? url.searchParams.get("day")
        : new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
      let pts = [];
      try {
        pts = (
          await env.DB.prepare(
            "SELECT tst, lat, lng FROM tracks WHERE who = ? AND tst >= ? AND tst < ? ORDER BY tst LIMIT 4000",
          )
            .bind(
              who2,
              Math.floor(Date.parse(day + "T00:00:00+09:00") / 1e3),
              Math.floor(Date.parse(day + "T00:00:00+09:00") / 1e3) + 86400,
            )
            .all()
        ).results.map((r) => [r.tst, Math.round(r.lat * 1e5) / 1e5, Math.round(r.lng * 1e5) / 1e5]);
      } catch {}
      return json({ day, pts });
    }
    if (request.method === "GET" && url.pathname === "/version")
      return new Response(JSON.stringify({ version: TRACK_VERSION }), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "access-control-allow-origin": "*",
          "cache-control": "no-store",
        },
      });
    if (request.method === "GET" && url.pathname === "/")
      return new Response("나의 기록장 위치·문자 수신 Worker가 켜져 있어요.", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    if (url.pathname === "/sms" && request.method === "POST") {
      const who2 = await whoBearer(request, env);
      if (who2 === null) return json({ error: "unauthorized" }, 401);
      if (!checkBearer(request, env)) {
        const mem = await env.DB.prepare("SELECT perm_ledger FROM members WHERE id = ?")
            .bind(who2)
            .first()
            .catch(() => null),
          owner = await ownerOf(env);
        if (who2 !== owner && !(mem && mem.perm_ledger)) return json({ error: "가계부 권한이 없는 키예요" }, 403);
      }
      try {
        let text = (await request.text()).slice(0, 3e6),
          p = null;
        if (/^\s*[{[]/.test(text))
          try {
            const strs = [],
              walk = (v) => {
                typeof v == "string"
                  ? v.length < 3e3 && strs.push(v)
                  : Array.isArray(v)
                    ? v.forEach(walk)
                    : v && typeof v == "object" && Object.values(v).forEach(walk);
              };
            walk(JSON.parse(text));
            const cands = [...strs.filter((x) => /새마을금고|삼성\s*\d{4}/.test(x)), strs.join(" ")];
            const _fm = await smsFormats(env);
            for (const c of cands)
              if (((p = parseSms(c) || parseByFormats(c, _fm)), p)) {
                text = c;
                break;
              }
            p || (text = [...strs].sort((a2, b2) => b2.length - a2.length)[0] || "");
          } catch {}
        if (
          ((text = text.slice(0, 2e3)),
          p || (p = parseSms(text) || parseByFormats(text, await smsFormats(env))),
          await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_sms_last', ?)")
            .bind(
              JSON.stringify({
                at: Math.floor(Date.now() / 1e3),
                who: who2,
                ok: !!p,
                head: text.replace(/\s+/g, " ").slice(0, 60),
              }),
            )
            .run()
            .catch(() => {}),
          !p)
        )
          return json({ saved: !1, reason: "등록한 카드·은행 문자가 아니에요 (⚙ 카드·은행 문자에서 등록)" });
        await ensureTable(env);
        const r = await env.DB.prepare(
            "INSERT OR IGNORE INTO sms_inbox (bank, kind, amount, merchant, account, balance, tx_at, raw)\n           VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          )
            .bind(p.bank, p.kind, p.amount, p.merchant, p.account, p.balance, p.tx_at, text.slice(0, 300))
            .run(),
          saved = !!(r.meta && r.meta.changes);
        return json({ saved, duplicate: !saved });
      } catch (err) {
        return (
          console.error(err),
          json({ error: "server error: ".concat(err && err.message ? err.message : err) }, 500)
        );
      }
    }
    if (url.pathname === "/health" && request.method === "POST") {
      const who2 = await whoBearer(request, env);
      if (who2 === null) return json({ error: "unauthorized" }, 401);
      let body2;
      try {
        body2 = JSON.parse((await request.text()).slice(0, 3e7));
      } catch {
        return json({ error: "JSON 형식이 올바르지 않아요" }, 400);
      }
      try {
        await ensureTable(env);
        const h = parseHealth(body2);
        try {
          const sample = Object.fromEntries(
            Object.entries(body2 || {}).map(([k, v]) => [
              k,
              Array.isArray(v) ? { n: v.length, first: v.slice(0, 2) } : v,
            ]),
          );
          await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_hc_sample', ?)")
            .bind(JSON.stringify(sample).slice(0, 6e4))
            .run();
        } catch {}
        const kstDate = (t, plus = 0) => new Date((t + 9 * 3600 + plus * 86400) * 1e3).toISOString().slice(0, 10),
          stmts = [];
        for (const x of h.sleep)
          stmts.push([
            env.DB.prepare(
              "INSERT INTO health_sleep (who, end_tst, start_tst, asleep_min, stages) VALUES (?, ?, ?, ?, ?)\n               ON CONFLICT(who, end_tst) DO UPDATE SET start_tst = excluded.start_tst, asleep_min = excluded.asleep_min, stages = excluded.stages, updated_at = datetime('now')\n               WHERE start_tst <> excluded.start_tst OR asleep_min <> excluded.asleep_min OR stages <> excluded.stages",
            ).bind(who2, x.end, x.start, x.asleep, x.stages),
            [kstDate(x.start), kstDate(x.end, 1)],
            "sleep",
          ]);
        for (const g of chunk(h.steps, 25))
          stmts.push([
            env.DB.prepare(
              "INSERT INTO health_steps (who, start_tst, end_tst, count) VALUES ".concat(
                g.map(() => "(?, ?, ?, ?)").join(", "),
                "\n               ON CONFLICT(who, start_tst, end_tst) DO UPDATE SET count = excluded.count WHERE count <> excluded.count",
              ),
            ).bind(...g.flatMap((x) => [who2, x.start, x.end, x.count])),
            g.map((x) => kstDate(x.start)),
            "day",
          ]);
        for (const g of chunk(h.hr, 30))
          stmts.push([
            env.DB.prepare(
              "INSERT INTO health_hr (who, tst, bpm) VALUES ".concat(
                g.map(() => "(?, ?, ?)").join(", "),
                " ON CONFLICT(who, tst) DO UPDATE SET bpm = excluded.bpm WHERE bpm <> excluded.bpm",
              ),
            ).bind(...g.flatMap((x) => [who2, x.t, x.bpm])),
            g.map((x) => kstDate(x.t)),
            "day",
          ]);
        for (const g of chunk(h.body, 25))
          stmts.push([
            env.DB.prepare(
              "INSERT OR REPLACE INTO health_body (who, tst, kind, value) VALUES ".concat(
                g.map(() => "(?, ?, ?, ?)").join(", "),
              ),
            ).bind(...g.flatMap((x) => [who2, x.t, x.kind, x.value])),
            [],
            "body",
          ]);
        const sleepDays = new Set(),
          dayDays = new Set();
        for (let i = 0; i < stmts.length; i += 200) {
          const part = stmts.slice(i, i + 200),
            res = await env.DB.batch(part.map((x) => x[0]));
          part.forEach(([, dates, kind], k) => {
            const r = res && res[k];
            (!r || !r.meta || r.meta.changes === void 0 || r.meta.changes > 0) &&
              (kind === "sleep" && dates.forEach((d) => sleepDays.add(d)),
              kind === "day" && dates.forEach((d) => dayDays.add(d)));
          });
        }
        const delIn = async (table, set) => {
          const list = [...set].sort();
          for (let i = 0; i < list.length; i += 90)
            await env.DB.prepare(
              "DELETE FROM ".concat(table, " WHERE who = ? AND date IN (").concat(
                list
                  .slice(i, i + 90)
                  .map(() => "?")
                  .join(","),
                ")",
              ),
            )
              .bind(who2, ...list.slice(i, i + 90))
              .run();
        };
        try {
          (sleepDays.size && (await delIn("rec_cache", sleepDays)),
            dayDays.size && (await delIn("health_day", dayDays)));
        } catch {}
        return (
          await seenNow(env, who2, "health"),
          json({
            who: who2,
            saved: { sleep: h.sleep.length, steps: h.steps.length, body: h.body.length, hr: h.hr.length },
          })
        );
      } catch (err) {
        return (
          console.error(err),
          json({ error: "server error: ".concat(err && err.message ? err.message : err) }, 500)
        );
      }
    }
    if (url.pathname === "/signal" && request.method === "POST") {
      const who2 = await whoBearer(request, env);
      if (who2 === null) return json({ error: "unauthorized" }, 401);
      try {
        const raw = (await request.text()).slice(0, 500).trim(),
          now = Math.floor(Date.now() / 1e3),
          sec = (v) => {
            const n = Number(v);
            if (!Number.isFinite(n) || n <= 0) return null;
            const s = Math.floor(n > 1e12 ? n / 1e3 : n);
            return s > now - 14 * 86400 && s < now + 3600 ? s : null;
          },
          rows = [];
        if (raw.startsWith("{")) {
          let body2 = {};
          try {
            body2 = JSON.parse(raw);
          } catch {
            return json({ saved: !1, reason: "JSON 형식이 올바르지 않아요" }, 400);
          }
          if (body2.start != null || body2.end != null) {
            const s = sec(body2.start),
              e = sec(body2.end);
            (s !== null && rows.push([s, "sleep"]), e !== null && rows.push([e, "wake"]));
          } else if (/^(sleep|wake)$/.test(body2.kind)) {
            const t = body2.tst == null ? now : sec(body2.tst);
            t !== null && rows.push([t, body2.kind]);
          }
        } else {
          const text = raw.toLowerCase(),
            kind = /wake|기상/.test(text) ? "wake" : /sleep|잠|취침/.test(text) ? "sleep" : "";
          kind && rows.push([now, kind]);
        }
        if (!rows.length) return json({ saved: !1, reason: "sleep/wake 또는 start/end 시각을 넣어 주세요" });
        (await ensureTable(env),
          await env.DB.batch(
            rows.map(([t, k]) =>
              env.DB.prepare("INSERT OR IGNORE INTO rec_signals (tst, kind, who) VALUES (?, ?, ?)").bind(t, k, who2),
            ),
          ));
        const kstDate = (t, plus = 0) => new Date((t + 9 * 3600 + plus * 86400) * 1e3).toISOString().slice(0, 10),
          dates = [...new Set(rows.flatMap(([t]) => [kstDate(t), kstDate(t, 1)]))];
        try {
          await env.DB.prepare(
            "DELETE FROM rec_cache WHERE who = ? AND date IN (".concat(dates.map(() => "?").join(","), ")"),
          )
            .bind(who2, ...dates)
            .run();
        } catch {}
        return json({ saved: !0, signals: rows.map(([tst, kind]) => ({ kind, tst })) });
      } catch (err) {
        return (
          console.error(err),
          json({ error: "server error: ".concat(err && err.message ? err.message : err) }, 500)
        );
      }
    }
    if (url.pathname !== "/pub" || request.method !== "POST") return json({ error: "not found" }, 404);
    const who = await checkAuth(request, env);
    if (who === null)
      return new Response("unauthorized", {
        status: 401,
        headers: { "www-authenticate": 'Basic realm="owntracks"', "content-type": "text/plain; charset=utf-8" },
      });
    let body = null;
    try {
      body = await request.json();
    } catch {
      return json([]);
    }
    try {
      if ((await ensureTable(env), body && body._type === "location")) {
        const lat = Number(body.lat),
          lng = Number(body.lon),
          tst = Math.round(Number(body.tst)),
          trig = String(body.t || "").slice(0, 4);
        if (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          Number.isFinite(tst) &&
          !(await shouldSkip(env, who, { tst, lat, lng, acc: body.acc, trigger: trig }))
        ) {
          const num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null),
            prev = lastPt.get(who);
          (!prev || tst > prev.tst) && lastPt.set(who, { tst, lat, lng });
          const kd = (t) => new Date((t + 9 * 3600) * 1e3).toISOString().slice(0, 10),
            nowS = Math.floor(Date.now() / 1e3);
          if (kd(tst + 86400) < kd(nowS)) {
            const d1 = kd(tst),
              d0 = kd(tst - 86400),
              d2 = kd(tst + 86400);
            await env.DB.prepare("DELETE FROM rec_cache WHERE who = ? AND date IN (?, ?, ?)")
              .bind(who, d0, d1, d2)
              .run()
              .catch(() => {});
          }
          await env.DB.prepare(
            "INSERT OR IGNORE INTO tracks (tst, day, lat, lng, acc, vel, batt, tid, trigger, who)\n             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          )
            .bind(
              tst,
              dayKey(tst),
              lat,
              lng,
              num(body.acc),
              num(body.vel),
              num(body.batt),
              String(body.tid || "").slice(0, 8),
              String(body.t || "").slice(0, 4),
              who,
            )
            .run();
        }
      }
      return (await seenNow(env, who, "loc"), json([]));
    } catch (err) {
      return (
        console.error(err),
        json({ error: "server error: ".concat(err && err.message ? err.message : err) }, 500)
      );
    }
  },
};
export { track_worker_default as default };

// 볼륨키 두 번 누르기: 바로 입문·출문으로 넣지 않고 '후보'로만 저장해요.
// 나중에 근무 기록을 볼 때, 회사 영역 입·출 시각(위치 기준) 30분 안쪽인 후보만 반영돼요.
// 지금 회사 영역 안(마지막 위치 기준)이면 near:true → 앱이 알림을 띄우고, 아니면 조용히 넘어가요(소리 조절과 구분).
// 볼륨키를 누른 때 ±15분 안의 위치가 회사 구역 안이면 '후보'가 아니라 바로 출근·퇴근으로 기록해요
async function volNearNow(env, who, now) {
  try {
    await ensureTable(env);
    const row = await env.DB.prepare("SELECT value FROM rec_cfg WHERE key = 'cfg'").first();
    const cfg = row ? JSON.parse(row.value) : {};
    const areas = Array.isArray(cfg.areas)
      ? cfg.areas
      : cfg.company && cfg.company.lat != null
        ? [{ circle: { lat: cfg.company.lat, lng: cfg.company.lng, radius: cfg.company.radius || 200 } }]
        : [];
    if (!areas.length) return false;
    const pt = await env.DB.prepare(
      "SELECT tst, lat, lng FROM tracks WHERE who = ? AND tst BETWEEN ? AND ? ORDER BY ABS(tst - ?) LIMIT 1",
    )
      .bind(who, now - 900, now + 900, now)
      .first();
    if (!pt) return false;
    return areas.some((a) => {
      if (a.circle) return distM(a.circle, pt) <= (a.circle.radius || 200) + 30;
      const pts = (a.pts || []).map((p) => (Array.isArray(p) ? { lat: p[0], lng: p[1] } : p));
      if (pts.length < 3) return false;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i].lat,
          xi = pts[i].lng,
          yj = pts[j].lat,
          xj = pts[j].lng;
        if (yi > pt.lat !== yj > pt.lat && pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside || pts.some((p) => distM(p, pt) <= 30);
    });
  } catch {
    return false;
  }
}
async function volCandidate(env, who, now) {
  await ensureTable(env);
  await env.DB.prepare("INSERT OR IGNORE INTO rec_signals (tst, kind, who) VALUES (?, 'vol', ?)").bind(now, who).run();
  let near = null;
  try {
    const row = await env.DB.prepare("SELECT value FROM rec_cfg WHERE key = 'cfg'").first();
    const cfg = row ? JSON.parse(row.value) : {};
    const areas = Array.isArray(cfg.areas)
      ? cfg.areas
      : cfg.company && cfg.company.lat != null
        ? [{ circle: { lat: cfg.company.lat, lng: cfg.company.lng, radius: cfg.company.radius || 200 } }]
        : [];
    const last = await env.DB.prepare(
      "SELECT tst, lat, lng FROM tracks WHERE who = ? AND tst >= ? ORDER BY tst DESC LIMIT 1",
    )
      .bind(who, now - 4 * 3600)
      .first();
    if (areas.length && last) {
      near = areas.some((a) => {
        if (a.circle) return distM(a.circle, last) <= (a.circle.radius || 200) + 30;
        const pts = (a.pts || []).map((p) => (Array.isArray(p) ? { lat: p[0], lng: p[1] } : p));
        if (pts.length < 3) return false;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const yi = pts[i].lat,
            xi = pts[i].lng,
            yj = pts[j].lat,
            xj = pts[j].lng;
          if (yi > last.lat !== yj > last.lat && last.lng < ((xj - xi) * (last.lat - yi)) / (yj - yi) + xi)
            inside = !inside;
        }
        return inside || pts.some((p) => distM(p, last) <= 30);
      });
    }
  } catch {}
  const time = new Date((now + 9 * 3600) * 1e3).toISOString().slice(11, 16);
  return json({ ok: true, kind: "cand", near, time, label: "볼륨키 기록" });
}

// ───────── 등록한 카드·은행 형식으로 문자 읽기 (smsparse.js와 같은 코드, 빌드할 때 맞춰 넣어요) ─────────
async function smsFormats(env) {
  try {
    const v = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sms_formats'").first("value");
    const a = JSON.parse(v || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
/*@SMSPARSE-BEGIN@*/
// @@begin
// 고를 수 있는 카드사·은행 (match: 문자에 들어 있는 글자)
const SMS_PRESETS = [
  { id: "samsungcard", name: "삼성카드", kind: "card", match: "삼성" },
  { id: "shinhancard", name: "신한카드", kind: "card", match: "신한카드" },
  { id: "kbcard", name: "KB국민카드", kind: "card", match: "KB국민카드|국민카드" },
  { id: "hyundaicard", name: "현대카드", kind: "card", match: "현대카드" },
  { id: "lottecard", name: "롯데카드", kind: "card", match: "롯데카드" },
  { id: "hanacard", name: "하나카드", kind: "card", match: "하나카드" },
  { id: "wooricard", name: "우리카드", kind: "card", match: "우리카드" },
  { id: "bccard", name: "BC카드", kind: "card", match: "BC카드|비씨카드" },
  { id: "nhcard", name: "NH농협카드", kind: "card", match: "NH카드|농협카드|NH농협카드" },
  { id: "citicard", name: "씨티카드", kind: "card", match: "씨티카드" },
  { id: "kakaobankcard", name: "카카오뱅크카드", kind: "card", match: "카카오뱅크.*(승인|취소)" },
  { id: "mgbank", name: "새마을금고", kind: "bank", match: "새마을금고" },
  { id: "kbbank", name: "KB국민은행", kind: "bank", match: "\\[KB\\]|KB국민은행|국민은행" },
  { id: "shinhanbank", name: "신한은행", kind: "bank", match: "^신한[ \\d]|신한은행" },
  { id: "wooribank", name: "우리은행", kind: "bank", match: "우리은행" },
  { id: "hanabank", name: "하나은행", kind: "bank", match: "^하나[,\\s]|하나은행" },
  { id: "nhbank", name: "NH농협은행", kind: "bank", match: "^농협|NH농협은행|농협은행" },
  { id: "ibkbank", name: "IBK기업은행", kind: "bank", match: "\\[IBK\\]|기업은행" },
  { id: "postbank", name: "우체국", kind: "bank", match: "우체국" },
  { id: "suhyup", name: "수협", kind: "bank", match: "수협" },
  { id: "shinhyup", name: "신협", kind: "bank", match: "신협" },
];
const smsNorm = (text) =>
  String(text || "")
    .replace(/\[(Web발신|국외발신|국제발신)\]/g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean);
const smsP2 = (v) => String(v).padStart(2, "0");
// 문자 한 통을 등록한 형식들로 읽어요. 못 읽으면 null.
function parseByFormats(text, formats) {
  const lines = smsNorm(text);
  const flat = lines.join(" ");
  for (const f of formats || []) {
    let re;
    try {
      re = new RegExp(f.match);
    } catch {
      continue;
    }
    if (!re.test(flat) && !lines.some((l) => re.test(l))) continue;
    const r = smsReadOne(lines, f);
    if (r) return r;
  }
  return null;
}
function smsReadOne(lines, f) {
  const flat = lines.join(" ");
  const isCard = f.kind === "card";
  // 종류
  let kind;
  if (isCard) kind = /취소/.test(flat) ? "취소" : /승인|사용|결제|일시불|할부/.test(flat) ? "승인" : "";
  else kind = /입금/.test(flat) ? "입금" : /출금|이체|지급|결제|인출/.test(flat) ? "출금" : "";
  if (!kind) return null;
  // 날짜·시각: 12/23 14:05 · 12/23,14:05 · 12.23 14:05 · 12월23일 14:05
  const dm = flat.match(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/);
  const now = new Date(Date.now() + 9 * 3600e3);
  let year = now.getUTCFullYear();
  let mo = now.getUTCMonth() + 1,
    dd = now.getUTCDate(),
    hh = now.getUTCHours(),
    mi = now.getUTCMinutes();
  if (dm) {
    [mo, dd, hh, mi] = [+dm[1], +dm[2], +dm[3], +dm[4]];
    if (mo === 12 && now.getUTCMonth() === 0) year -= 1; // 1월에 받은 12월 문자
  }
  // 금액: 누적·잔액·한도 바로 뒤 숫자는 빼고, '원'이 붙거나 승인/출금 근처의 첫 숫자
  const nums = [];
  const numRe = /(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?/g;
  let m;
  while ((m = numRe.exec(flat))) {
    const before = flat.slice(Math.max(0, m.index - 6), m.index);
    const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 3);
    const v = Number(m[1].replace(/,/g, ""));
    if (/\d[:/.]$|[\-*]$/.test(before) || /^[:\-*]|^[/.]\d/.test(after) || /^\d/.test(after)) continue; // 시각·날짜·계좌번호 조각
    if (dm && m.index >= flat.indexOf(dm[0]) && m.index < flat.indexOf(dm[0]) + dm[0].length) continue;
    const ctx = /누적|잔액|한도|잔고|포인트/.test(before);
    nums.push({ v, won: !!m[2] || /,/.test(m[1]), ctx, i: m.index, raw: m[0] });
  }
  const cand = nums.filter((n) => !n.ctx && n.won && n.v > 0);
  const pick = cand[0];
  if (!pick) return null;
  const bal = nums.find((n) => n.ctx);
  // 카드 끝번호: (1234) · 1234승인 · 1*2* · 삼성1337
  let account = "";
  const am =
    flat.match(/\((\d[\d*]{2,5})\)/) ||
    flat.match(/(?:카드|삼성|NH|BC)\s?(\d[\d*]{2,5})(?=\s?(?:승인|취소|\s|$))/) ||
    flat.match(/(\d\*\d\*)/);
  if (am) account = am[1];
  if (!isCard) {
    const acc = flat.match(/(\d{2,6}[-*][\d*-]{3,}\d)/);
    if (acc) account = acc[1];
  }
  // 가게 이름: 알려진 조각을 지우고 남은 말
  const strip = (s) =>
    s
      .replace(new RegExp(f.match, "g"), " ")
      .replace(/\(?\d[\d*]{2,5}\)?(?=\s?(승인|취소))/g, " ")
      .replace(/(누적|총누적|잔액|한도|잔고)\s*:?\s*[\d,]+\s*원?/g, " ")
      .replace(/\d{1,3}(?:,\d{3})+\s*원?|\d+\s*원/g, " ")
      .replace(/\(?(일시불|\d+\s*개월|할부\s*\d*\s*개월?)\)?/g, " ")
      .replace(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/g, " ")
      .replace(/\d{2,6}[-*][\d*-]{3,}\d/g, " ")
      .replace(/\S*\*\S*님?/g, " ")
      .replace(/(승인취소|승인|취소|출금|입금|이체|체크|사용|결제|해외|국내|일시불|님|카드|\[|\]|<|>|\/|,)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const chunks = lines.map(strip).filter((x) => x && !/^\d+$/.test(x));
  let merchant = "";
  const rule = f.rule || {};
  if (rule.type === "line" && lines[rule.n] != null) merchant = strip(lines[rule.n]);
  else if (rule.type === "text") merchant = chunks.find((c) => c.includes(rule.text)) ? rule.text : "";
  if (!merchant) {
    // 한 줄짜리 문자는 시각 뒤에 오는 말, 여러 줄이면 시각 다음 줄
    if (dm) {
      const after = strip(flat.slice(flat.indexOf(dm[0]) + dm[0].length));
      if (after) merchant = after.split(" ").slice(0, 4).join(" ");
    }
    if (!merchant) merchant = chunks.sort((a, b) => b.length - a.length)[0] || "";
  }
  return {
    bank: f.name,
    kind,
    account,
    amount: pick.v,
    balance: bal ? bal.v : null,
    merchant: merchant.slice(0, 60),
    tx_at: `${year}-${smsP2(mo)}-${smsP2(dd)} ${smsP2(hh)}:${smsP2(mi)}`,
    fmt: f.id || "",
  };
}
// 가르치기: 문자에서 가게 이름 후보(조각)를 보여 주고, 고른 조각이 몇 번째 줄인지 기억해요
function smsTeachChunks(text, f) {
  const lines = smsNorm(text);
  const r = smsReadOne(lines, f) || {};
  const out = [];
  lines.forEach((l, n) => {
    for (const w of l.split(/\s+/))
      if (w && !/^[\d,:/.원*()-]+$/.test(w) && !new RegExp(f.match).test(w)) out.push({ n, w });
  });
  return { result: r, words: out, lines };
}
/*@SMSPARSE-END@*/
