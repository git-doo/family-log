// worker.js — 조각 2 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: cleanKey, CAR_SQL, carLogRoute, mailRoute, payRoute, CIPHERS, YQT, YQT_REGIONS, yqtBase, enc, hex, unhex, md5, sha256, hashPassword, signOf, quotePlus, aes, buildEnvelope, openEnvelope, pairs, watchesOf, positionOf, YQT_CERT, YQT_KEY, VERSION, SCHEMA_VERSION, MAX_SINGLE, PAYMENT_METHODS, MEDIA_KINDS, REPEATS, HOLIDAY_TTL_MS, REPEAT_AHEAD_MONTHS, STATIC_TYPES, json3, fail3, isDate, isMonth, isTime, numOrNull, validId, validKey, clip, mediaKey, pad23, addMonths, lastDay, thisMonthKST, whoValue, emailList, loginEmail, resolveUser, deny, worker_default, recDebug, logError, STALE, alertList, notAllowedPage, schemaJob …


var cleanKey = (kind, d) => {
  if (kind === "wht") return /^\d{4}$/.test(String(d.year)) ? String(d.year) : "";
  let k = kind === "contract" ? d.from : d.date;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(k || "")) ? k : "";
}; // 차계부: 가계부 '주유' 항목에 붙는 주유 정보 (리터·단가·주행거리·유종·차량)
var CAR_SQL =
  "CREATE TABLE IF NOT EXISTS car_fuel (ledger_id TEXT PRIMARY KEY, car TEXT NOT NULL DEFAULT '', fuel TEXT NOT NULL DEFAULT '', liters REAL, price INTEGER, km INTEGER, full INTEGER NOT NULL DEFAULT 1, station TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))";
async function carLogRoute(req, env, user, p, m) {
  const js = (o, st = 200) =>
    new Response(JSON.stringify(o), {
      status: st,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  if (!user.perms || !user.perms.ledger) return js({ error: "가계부를 볼 수 있는 사람만 차계부를 볼 수 있어요." }, 403);
  await env.DB.prepare(CAR_SQL).run();
  if (p === "/api/car" && m === "GET") {
    const rows =
      (
        await env.DB.prepare(
          "SELECT l.*, f.car, f.fuel, f.liters, f.price, f.km, f.full, f.station FROM ledger l LEFT JOIN car_fuel f ON f.ledger_id = l.id WHERE l.type = 'expense' AND l.category IN ('주유', '차량관리') ORDER BY l.date, l.id",
        ).all()
      ).results || [];
    return js({ rows });
  }
  const mm = p.match(/^\/api\/car\/([\w.-]{1,64})$/);
  if (mm && m === "GET")
    return js((await env.DB.prepare("SELECT * FROM car_fuel WHERE ledger_id = ?").bind(mm[1]).first()) || {});
  if (mm && m === "PUT") {
    const b = await req.json().catch(() => ({}));
    const num = (v, max) => {
      const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
      return Number.isFinite(n) && n > 0 && n <= max ? n : null;
    };
    const car = String(b.car || "").slice(0, 20),
      fuel = String(b.fuel || "").slice(0, 20),
      station = String(b.station || "").slice(0, 60);
    const liters = num(b.liters, 1000),
      price = num(b.price, 10000),
      km = num(b.km, 3000000);
    if (!(await env.DB.prepare("SELECT 1 FROM ledger WHERE id = ?").bind(mm[1]).first()))
      return js({ error: "가계부 항목을 찾지 못했어요." }, 404);
    await env.DB.prepare(
      "INSERT INTO car_fuel (ledger_id, car, fuel, liters, price, km, full, station, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(ledger_id) DO UPDATE SET car = excluded.car, fuel = excluded.fuel, liters = excluded.liters, price = excluded.price, km = excluded.km, full = excluded.full, station = excluded.station, updated_at = excluded.updated_at",
    )
      .bind(
        mm[1],
        car,
        fuel,
        liters,
        price == null ? null : Math.round(price),
        km == null ? null : Math.round(km),
        b.full === false || b.full === 0 ? 0 : 1,
        station,
      )
      .run();
    return js({ ok: true });
  }
  if (mm && m === "DELETE") {
    await env.DB.prepare("DELETE FROM car_fuel WHERE ledger_id = ?").bind(mm[1]).run();
    return js({ ok: true });
  }
  return js({ error: "없는 주소예요." }, 404);
}
// 메일 보내기: 구글 시트 저장용 Apps Script(내 구글 계정)로 첨부 파일과 함께 보내요
async function mailRoute(req, env, user) {
  const js = (o, st = 200) =>
    new Response(JSON.stringify(o), {
      status: st,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  if (!user.perms || !user.perms.ledger) return js({ error: "가계부 권한이 있어야 보낼 수 있어요." }, 403);
  if (!env.GSHEET_URL || !env.GSHEET_TOKEN)
    return js({ error: "메일 보내기 준비가 안 됐어요. ⚙ '구글 시트 저장'을 먼저 연결해 주세요.", need: "sheet" }, 400);
  const b = await req.json().catch(() => ({}));
  const to = (Array.isArray(b.to) ? b.to : [])
    .map((x) => String(x).trim())
    .filter((x) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(x))
    .slice(0, 10);
  if (!to.length) return js({ error: "받는 사람 메일 주소를 확인해 주세요." }, 400);
  const b64 = String(b.b64 || "");
  if (b64.length > 7e6) return js({ error: "첨부 파일이 너무 커요." }, 400);
  const res = await fetch(env.GSHEET_URL, {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8" },
    redirect: "follow",
    body: JSON.stringify({
      token: env.GSHEET_TOKEN,
      action: "mail",
      to: to.join(","),
      subject: String(b.subject || "우리가족 기록장").slice(0, 200),
      body: String(b.text || "").slice(0, 5000),
      filename: String(b.filename || "file.xlsx").slice(0, 120),
      mime: String(b.mime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
      b64,
    }),
  });
  const r = await res.json().catch(() => null);
  if (!r || !r.ok)
    return js(
      {
        error:
          (r && r.error === "unknown action") || (r && /tabs|undefined|Cannot|null/i.test(String(r.error || "")))
            ? "구글 Apps Script를 새 코드로 바꿔 주세요(메일 보내기 추가)."
            : "메일을 못 보냈어요: " + ((r && r.error) || res.status),
        need: "script",
      },
      502,
    );
  return js({ ok: true, to });
}
async function payRoute(req, env, url, user, p, m) {
  if (!user.admin) return fail2("급여 명세서는 관리자만 볼 수 있어요.", 403);
  if (p === "/api/pay" && m === "GET") {
    let rows = (await env.DB.prepare("SELECT * FROM pay_docs ORDER BY kind, key").all()).results,
      tax = JSON.parse(
        (await env.DB.prepare("SELECT value FROM settings WHERE key = '_pay_tax'")
          .first("value")
          .catch(() => null)) || "{}",
      );
    return json2({ docs: rows.map(rowOut), rates: await readRates(env), tax });
  }
  if (p === "/api/pay/tax" && m === "PUT") {
    let b = await req.json().catch(() => ({})),
      fam = Math.max(1, Math.min(11, Math.round(Number(b.family) || 1))),
      kids = (Array.isArray(b.kids) ? b.kids : [])
        .map(String)
        .filter((k) => /^\d{4}-\d{2}$/.test(k))
        .slice(0, 10),
      pct = [80, 100, 120].includes(Number(b.pct)) ? Number(b.pct) : 100,
      tax = { family: fam, kids, pct };
    return (
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_pay_tax', ?)")
        .bind(JSON.stringify(tax))
        .run(),
      json2({ ok: !0, tax })
    );
  }
  if (p === "/api/pay/rates" && m === "PUT") {
    let b = await req.json().catch(() => ({})),
      y = String(b.year || "");
    if (!/^\d{4}$/.test(y)) return fail2("연도를 확인해 주세요.");
    let all = await readRates(env),
      num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    return (
      (all[y] = {
        np: num(b.np),
        hi: num(b.hi),
        ltc: num(b.ltc),
        ei: num(b.ei),
        pen: num(b.pen),
        np_cap: num(b.np_cap),
        hi_amt: num(b.hi_amt),
        hi2_amt: num(b.hi2_amt),
      }),
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_pay_rates', ?)")
        .bind(JSON.stringify(all))
        .run(),
      json2({ ok: !0, rates: all })
    );
  }
  let mm = p.match(/^\/api\/pay(?:\/([\w-]{6,40}))?$/);
  if (!mm) return fail2("없는 주소예요.", 404);
  let id = mm[1] || "";
  if (m === "DELETE" && id)
    return (await env.DB.prepare("DELETE FROM pay_docs WHERE id = ?").bind(id).run(), json2({ ok: !0 }));
  if ((m === "POST" && !id) || (m === "PUT" && id)) {
    let b = await req.json().catch(() => ({})),
      kind = String(b.kind || "");
    if (!KINDS.includes(kind)) return fail2("종류를 확인해 주세요.");
    let d = b.data && typeof b.data == "object" ? b.data : {},
      key = cleanKey(kind, d);
    if (!key) return fail2(kind === "wht" ? "귀속연도를 확인해 주세요." : "날짜를 확인해 주세요.");
    let text = JSON.stringify(d);
    if (text.length > 2e4) return fail2("내용이 너무 길어요.");
    if (
      kind !== "slip" &&
      (await env.DB.prepare("SELECT id FROM pay_docs WHERE kind = ? AND key = ? AND id != ?")
        .bind(kind, key, id)
        .first("id"))
    )
      return fail2(
        kind === "wht"
          ? "".concat(key, "년 원천징수영수증이 이미 있어요.")
          : "같은 날 시작하는 연봉계약서가 이미 있어요.",
      );
    let newId = id || "p".concat(Date.now().toString(36)).concat(Math.random().toString(36).slice(2, 6));
    if (id) {
      let r = await env.DB.prepare(
        "UPDATE pay_docs SET kind = ?, key = ?, data = ?, updated_at = datetime('now') WHERE id = ?",
      )
        .bind(kind, key, text, id)
        .run();
      if (!r.meta || !r.meta.changes) return fail2("지워졌거나 없는 명세서예요.", 404);
    } else
      await env.DB.prepare("INSERT INTO pay_docs (id, kind, key, data) VALUES (?, ?, ?, ?)")
        .bind(newId, kind, key, text)
        .run();
    return json2({ ok: !0, id: newId });
  }
  return fail2("없는 주소예요.", 404);
}
var CIPHERS = {
    1: ["c04680dcfacba69d", "c6e134f528459fe0"],
    2: ["029fd8027e50b5f7", "d69026a0c6550792"],
    3: ["bdc637d99503579d", "562d9ee5da4daa34"],
    4: ["ee3fa426e9acc406", "6ee2d4bec18f67e3"],
    5: ["e439c3a631357fe3", "e4f8b2aa45f3e159"],
  },
  YQT = { appid: "aaagg11145", flag: 394, version: "1.0.2", isIPHONE: 1, signFlag: "KHDIW", language: "enUS" },
  YQT_REGIONS = ["asia", "hk", "europe", "northam", "southam", "vie", "russ"],
  yqtBase = (region) => "https://".concat(YQT_REGIONS.includes(region) ? region : "asia", ".myaqsh.com:11001"),
  enc = new TextEncoder(),
  hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""),
  unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
function md5(str) {
  let bytes = enc.encode(str),
    n = bytes.length,
    words = new Uint32Array((((n + 8) >>> 6) + 1) * 16);
  for (let i = 0; i < n; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8);
  ((words[n >> 2] |= 128 << ((n % 4) * 8)),
    (words[words.length - 2] = n * 8),
    (words[words.length - 1] = Math.floor(n / 536870912)));
  let K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
  let S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21],
    a0 = 1732584193,
    b0 = 4023233417,
    c0 = 2562383102,
    d0 = 271733878;
  for (let o = 0; o < words.length; o += 16) {
    let A = a0,
      B = b0,
      C = c0,
      D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      i < 16
        ? ((F = (B & C) | (~B & D)), (g = i))
        : i < 32
          ? ((F = (D & B) | (~D & C)), (g = (5 * i + 1) % 16))
          : i < 48
            ? ((F = B ^ C ^ D), (g = (3 * i + 5) % 16))
            : ((F = C ^ (B | ~D)), (g = (7 * i) % 16));
      let s = S[(i >> 4) * 4 + (i % 4)],
        t = (A + F + K[i] + words[o + g]) >>> 0;
      ((A = D), (D = C), (C = B), (B = (B + ((t << s) | (t >>> (32 - s)))) >>> 0));
    }
    ((a0 = (a0 + A) >>> 0), (b0 = (b0 + B) >>> 0), (c0 = (c0 + C) >>> 0), (d0 = (d0 + D) >>> 0));
  }
  return [a0, b0, c0, d0]
    .map((v) => [0, 8, 16, 24].map((sh) => ((v >>> sh) & 255).toString(16).padStart(2, "0")).join(""))
    .join("");
}
var sha256 = async (str) => hex(await crypto.subtle.digest("SHA-256", enc.encode(str))),
  hashPassword = (pw) => sha256(md5(pw));
async function signOf(params) {
  let keys = Object.keys(params)
      .filter((k) => params[k] != null && k !== "sign")
      .sort(),
    msg = "SECRPRO".concat(keys.map((k) => "".concat(k).concat(String(params[k]))).join(""), "SECRPRO");
  return (await sha256(md5(md5(md5(msg))))).toLowerCase();
}
var quotePlus = (s) =>
  encodeURIComponent(String(s))
    .replace(/[!'()*]/g, (c) => "%".concat(c.charCodeAt(0).toString(16).toUpperCase()))
    .replace(/%20/g, "+");
async function aes(index, data, decrypt) {
  let [k, iv] = CIPHERS[index] || [];
  if (!k) throw new Error("암호 번호가 이상해요 (".concat(index, ")"));
  let key = await crypto.subtle.importKey("raw", enc.encode(k), { name: "AES-CBC" }, !1, [
    decrypt ? "decrypt" : "encrypt",
  ]);
  return crypto.subtle[decrypt ? "decrypt" : "encrypt"]({ name: "AES-CBC", iv: enc.encode(iv) }, key, data);
}
async function buildEnvelope(params, { form = !1, index = null, now: now2 = Date.now() } = {}) {
  let p = {};
  for (let [k, v] of Object.entries(params)) v != null && (p[k] = v === "" ? "" : String(v));
  (p.timestamppp == null && (p.timestamppp = String(now2)),
    p.sign_flag == null && (p.sign_flag = YQT.signFlag),
    p.app_flag == null && (p.app_flag = String(YQT.flag)),
    delete p.sign);
  let signed = { ...p, sign: await signOf(p) };
  form && (signed = Object.fromEntries(Object.entries(signed).map(([k, v]) => [quotePlus(k), quotePlus(v)])));
  let idx = index || 1 + Math.floor(Math.random() * 5),
    data = await aes(idx, enc.encode(JSON.stringify(signed)), !1);
  return { encryptIndex: idx, encryptData: hex(data) };
}
async function openEnvelope(payload) {
  if (!payload || typeof payload.encryptData != "string" || !payload.encryptData) return payload;
  let plain = await aes(Number(payload.encryptIndex), unhex(payload.encryptData), !0);
  return JSON.parse(new TextDecoder().decode(plain));
}
var pairs = (v) => {
  let m = {};
  for (let item of String(v || "").split(",")) {
    let i = item.indexOf("-");
    i > 0 && (m[item.slice(0, i)] = item.slice(i + 1));
  }
  return m;
};
function watchesOf(payload) {
  let keys = ["didstr", "didrole", "total_did_id", "total_did_model", "total_did_config"],
    meta = {};
  for (let k of keys) typeof payload[k] == "string" && payload[k] && (meta[k] = payload[k]);
  let row = Array.isArray(payload.data) && payload.data[0] && typeof payload.data[0] == "object" ? payload.data[0] : {};
  for (let k of keys) !meta[k] && typeof row[k] == "string" && row[k] && (meta[k] = row[k]);
  let names = pairs(meta.didstr),
    ids = pairs(meta.total_did_id),
    models = pairs(meta.total_did_model);
  return (Object.keys(names).length ? Object.keys(names) : Object.keys(ids)).map((did) => ({
    did,
    did_id: ids[did] || "",
    model: models[did] || "",
    nickname: names[did] || "",
  }));
}
function positionOf(resp, nowSec2 = Math.floor(Date.now() / 1e3)) {
  let r = (
    Array.isArray(resp && resp.data) ? resp.data : resp && resp.data && typeof resp.data == "object" ? [resp.data] : []
  ).find((x) => x && typeof x == "object");
  if (!r) return null;
  let num = (v) => (v == null || v === "" ? NaN : Number(v)),
    lat = num(r.lat ?? r.latitude),
    lng = num(r.lng ?? r.lon ?? r.longitude),
    latCo = num(r.lat_co),
    lngCo = num(r.lng_co);
  if (
    (latCo && lngCo && (Math.abs(Number(r.datatype) || 0) === 3 || !lat || !lng) && ((lat = latCo), (lng = lngCo)),
    !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      (lat === 0 && lng === 0) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180)
  )
    return null;
  let raw = r.positiondate ?? r.position_date ?? r.gpstime ?? r.createtime ?? r.create_time ?? r.updatetime ?? "",
    tst = null;
  if (/^\d{10,13}$/.test(String(raw))) tst = Number(raw) > 1e12 ? Math.floor(Number(raw) / 1e3) : Number(raw);
  else {
    let m = String(raw)
      .replace("T", " ")
      .match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ ]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    m && (tst = Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1e3));
  }
  let guessed = !1;
  (tst || ((tst = nowSec2), (guessed = !0)), tst > nowSec2 + 1800 && (tst -= 9 * 3600));
  let batt = Number(r.battery ?? r.electricity ?? resp.battery),
    acc = Number(r.gpsrang ?? r.radius);
  return {
    lat,
    lng,
    tst,
    guessed,
    acc: acc > 0 ? Math.round(acc) : null,
    batt: Number.isFinite(batt) ? batt : null,
    address: String(r.address || r.replacePosition || "").slice(0, 200),
  };
}
var YQT_CERT = PERSONAL.yqtCert || "",
  YQT_KEY = PERSONAL.yqtKey || "";
var VERSION = "2026.12.29-e",
  SCHEMA_VERSION = 44,
  MAX_SINGLE = 90 * 1024 * 1024,
  PAYMENT_METHODS = ["카드", "현금"],
  MEDIA_KINDS = ["image", "video", "thumb"],
  REPEATS = ["none", "weekly", "monthly", "yearly"],
  HOLIDAY_TTL_MS = 12 * 3600 * 1e3,
  REPEAT_AHEAD_MONTHS = 12,
  STATIC_TYPES = {
    html: "text/html; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    json: "application/json; charset=utf-8",
    svg: "image/svg+xml",
    png: "image/png",
    webp: "image/webp",
    jpg: "image/jpeg",
    ico: "image/x-icon",
    webmanifest: "application/manifest+json",
  },
  json3 = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    }),
  fail3 = (msg, status = 400) => json3({ error: msg }, status),
  isDate = (s) => typeof s == "string" && /^\d{4}-\d{2}-\d{2}$/.test(s),
  isMonth = (s) => typeof s == "string" && /^\d{4}-\d{2}$/.test(s),
  isTime = (s) => s === "" || (typeof s == "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)),
  numOrNull = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v)),
  validId = (id) => typeof id == "string" && /^[\w-]{8,64}$/.test(id),
  validKey = (id) => typeof id == "string" && /^[\w-]{1,40}$/.test(id),
  clip = (v, n) => String(v ?? "").slice(0, n),
  mediaKey = (id) => "m/".concat(id),
  pad23 = (n) => String(n).padStart(2, "0");
function addMonths(ym, n) {
  let y = Number(ym.slice(0, 4)),
    m = Number(ym.slice(5, 7)) + n;
  return ((y += Math.floor((m - 1) / 12)), (m = ((((m - 1) % 12) + 12) % 12) + 1), "".concat(y, "-").concat(pad23(m)));
}
var lastDay = (ym) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate(),
  thisMonthKST = () => new Date(Date.now() + 9 * 3600 * 1e3).toISOString().slice(0, 7);
function whoValue(v) {
  let list = (Array.isArray(v) ? v : String(v || "").split(","))
    .map((s) => String(s).trim())
    .filter((s) => validKey(s) && s !== "family");
  return [...new Set(list)].slice(0, 20).join(",");
}
var emailList = (s) =>
    String(s || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  loginEmail = (request) => (request.headers.get("Cf-Access-Authenticated-User-Email") || "").trim().toLowerCase();
async function resolveUser(env, email) {
  if (!email) return null;
  let owners = emailList(env.OWNER_EMAIL),
    admin = owners[0] === email,
    mem = await env.DB.prepare("SELECT * FROM members WHERE lower(email) = ? ORDER BY sort LIMIT 1")
      .bind(email)
      .first();
  return !(admin || owners.includes(email) || emailList(env.FAMILY_EMAILS).includes(email)) && !mem
    ? null
    : {
        email,
        admin,
        member_id: mem ? mem.id : "",
        name: mem ? mem.name : "",
        who: mem ? mem.id : "",
        dev_key: (mem && mem.dev_key) || "",
        sub: !admin && !!(mem && mem.perm_sub),
        perms: {
          ledger: admin || !!(mem && mem.perm_ledger),
          edit: admin || !!(mem && mem.perm_edit),
          health: admin || !!(mem && mem.dev_key),
          family: admin || !!(mem && mem.perm_family),
          route: admin || !!(mem && (mem.dev_key || mem.perm_family)),
        },
      };
}
var deny = (what) => fail3("".concat(what, " 권한이 없어요."), 403),
  worker_default = {
    async scheduled(event, env, ctx) {
      if (event.cron === WATCH_CRON) {
        (ctx.waitUntil(
          env.DB.prepare(
            "DELETE FROM settings WHERE key IN ('_yqt_user','_yqt_pass','_yqt_state','_yqt_cert_id','_yqt_region')",
          )
            .run()
            .catch(() => {}),
        ),
          ctx.waitUntil(
            kidsnoteSync(env, { budget: 30, backlog: !1 }).catch((err) =>
              console.error("kidsnote:", err && err.message),
            ),
          ));
        return;
      }
      if (event.cron === KAKAO_CRON) {
        (ctx.waitUntil(kakaoMonthly(env).catch((err) => console.error("kakao monthly:", err && err.message))),
          ctx.waitUntil(kakaoCouponAlerts(env).catch((err) => console.error("coupon alert:", err && err.message))),
          ctx.waitUntil(
            kidsnoteSync(env, { budget: 40 }).catch((err) => console.error("kidsnote:", err && err.message)),
          ));
        return;
      }
      (ctx.waitUntil(kidsnoteSync(env, { budget: 35 }).catch((err) => console.error("kidsnote:", err && err.message))),
        ctx.waitUntil(kakaoKeepAlive(env).catch((err) => console.error("kakao keep:", err && err.message))),
        env.GSHEET_URL &&
          env.GSHEET_TOKEN &&
          ctx.waitUntil(
            (async () => {
              for (let i = 1; i <= SHEET_PARTS; i++)
                await syncSheet(env, i, !0).catch((err) =>
                  console.error("sheet sync " + i + " failed:", err && err.message),
                );
            })(),
          ),
        ctx.waitUntil(
          env.DB.prepare("DELETE FROM activity WHERE at < datetime('now', '-120 days')")
            .run()
            .catch(() => {}),
        ),
        ctx.waitUntil(
          env.DB.prepare("DELETE FROM app_errors WHERE at < ?")
            .bind(Math.floor(Date.now() / 1e3) - 60 * 86400)
            .run()
            .catch(() => {}),
        ),
        ctx.waitUntil(recalibrateEdges(env).catch((err) => console.error("edge:", err && err.message))));
    },
    async fetch(request, env) {
      let url = new URL(request.url),
        _so = (globalThis.__selfOrigin = url.origin),
        isApi = url.pathname.startsWith("/api/"),
        email = loginEmail(request);
      if (!email) return isApi ? fail3("unauthorized", 401) : notAllowedPage("");
      try {
        let isPage = !isApi && (url.pathname === "/" || url.pathname.endsWith(".html")),
          rawPath = url.pathname;
        try {
          rawPath = decodeURIComponent(rawPath);
        } catch {}
        let isSecret = !isApi && /^\/pay(\s?\(\d+\)|[-_]\d+)?\.js$/i.test(rawPath),
          user = null;
        if (isApi || isPage || isSecret) {
          if (
            (await ensureSchema(env).catch((err) => {
              ((schemaError = "".concat(err && err.message ? err.message : err).concat(where(err))),
                console.error("schema:", err));
            }),
            (user = await resolveUser(env, email)),
            !user)
          )
            return isApi ? json3({ error: "forbidden", email }, 403) : notAllowedPage(email);
          if (isSecret && !user.admin) return new Response("Not found", { status: 404 });
        }
        if (isApi) {
          let peek =
              request.method !== "GET" &&
              request.method !== "HEAD" &&
              /json/.test(request.headers.get("content-type") || "")
                ? await request
                    .clone()
                    .text()
                    .catch(() => "")
                : "",
            res = await route(request, env, url, user);
          return (
            logActivity(env, user, request.method, url.pathname, peek, res.status).catch((err) =>
              console.error("activity log:", err && err.message),
            ),
            res
          );
        }
        return request.method !== "GET" && request.method !== "HEAD"
          ? fail3("method not allowed", 405)
          : await serveStatic(request, env, url.pathname);
      } catch (err) {
        console.error(err);
        let msg = "server error: ".concat(err && err.message ? err.message : err).concat(where(err));
        return (
          await logError(env, {
            email,
            kind: "server",
            msg,
            page: "".concat(request.method, " ").concat(url.pathname),
          }).catch(() => {}),
          fail3(msg, 500)
        );
      }
    },
  };
async function recDebug(env, q, user) {
  let date = q.get("date");
  if (!isDate(date)) return fail3("date=YYYY-MM-DD 를 붙여 주세요.");
  let who = q.get("who") || user.who || "",
    hm2 = (t) => (t == null ? "-" : new Date((t + 9 * 3600) * 1e3).toISOString().slice(5, 16).replace("T", " ")),
    L = ["# ".concat(date, " 기록 풀이 (who=").concat(who, ")")],
    a = kstSec2(date, 0),
    b = kstSec2(dayAdd(date, 1), 0),
    st = (
      await env.DB.prepare(
        "SELECT start_tst, end_tst, count FROM health_steps WHERE who = ? AND start_tst >= ? AND start_tst < ? ORDER BY start_tst",
      )
        .bind(who, a, b)
        .all()
    ).results,
    raw = st.reduce((x, r) => x + r.count, 0);
  L.push("\n## 걸음: 기록 ".concat(st.length, "건, 그냥 더하면 ").concat(raw, ", 겹침 빼면 ").concat(daySteps(st)));
  let lens = {};
  for (let r of st) lens[r.end_tst - r.start_tst] = (lens[r.end_tst - r.start_tst] || 0) + 1;
  L.push("구간 길이(초):건수 ".concat(JSON.stringify(lens).slice(0, 300)));
  for (let r of st.slice(0, 40))
    L.push("  ".concat(hm2(r.start_tst), " ~ ").concat(hm2(r.end_tst), "  ").concat(r.count));
  st.length > 40 && L.push("  … ".concat(st.length - 40, "건 더"));
  let ws = (
    await env.DB.prepare(
      "SELECT start_tst, end_tst, asleep_min FROM health_sleep WHERE who = ? AND end_tst >= ? AND start_tst <= ? ORDER BY start_tst",
    )
      .bind(who, kstSec2(dayAdd(date, -1), 12), kstSec2(date, 18))
      .all()
  ).results;
  L.push("\n## 워치 수면 ".concat(ws.length, "건"));
  for (let r of ws)
    L.push("  ".concat(hm2(r.start_tst), " ~ ").concat(hm2(r.end_tst), " (잠 ").concat(r.asleep_min, "분)"));
  let lo = kstSec2(dayAdd(date, -1), 18),
    hi = kstSec2(dayAdd(date, 1), 3),
    all = (
      await env.DB.prepare(
        "SELECT tst AS t, lat, lng, acc FROM tracks WHERE who = ? AND tst >= ? AND tst <= ? ORDER BY tst",
      )
        .bind(who, lo, hi)
        .all()
    ).results,
    clean = cleanPts(all),
    kept = new Set(clean.map((p) => p.t)),
    cfg = await recConfig(env),
    areas = cfg.areas || [];
  L.push(
    "\n## 위치 ".concat(all.length, "개 (걸러낸 것 ").concat(all.length - clean.length, "개) · 전날 18시 ~ 다음날 3시"),
  );
  for (let p of all)
    L.push(
      "  "
        .concat(hm2(p.t), " ")
        .concat(p.lat.toFixed(5), ",")
        .concat(p.lng.toFixed(5), " ±")
        .concat(p.acc ?? "?", "m")
        .concat(areas.some((ar) => inArea(ar, p)) ? " [근무지]" : "")
        .concat(kept.has(p.t) ? "" : " ✗걸러냄"),
    );
  let sl = sleepFor(
      clean.filter((p) => p.t <= kstSec2(date, 14)),
      date,
      [],
      ws,
    ),
    wk = workFor(clean, date, areas, cfg);
  (L.push("\n## 계산 결과"),
    L.push(
      "  수면: ".concat(sl ? "".concat(hm2(sl.start), " ~ ").concat(hm2(sl.end), " (").concat(sl.src, ")") : "없음"),
    ),
    L.push("  근무: ".concat(wk ? "출근 ".concat(hm2(wk.in), " · 퇴근 ").concat(hm2(wk.out)) : "없음")));
  let ov = await env.DB.prepare("SELECT * FROM rec_days WHERE date = ?")
    .bind(date)
    .first()
    .catch(() => null);
  return (
    ov && L.push("  손으로 고친 값: ".concat(JSON.stringify(ov))),
    new Response(L.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } })
  );
}
async function logError(env, e) {
  let now2 = Math.floor(Date.now() / 1e3),
    msg = String(e.msg || "").slice(0, 500);
  (await env.DB.prepare("SELECT id FROM app_errors WHERE email = ? AND msg = ? AND at > ? LIMIT 1")
    .bind(e.email || "", msg, now2 - 600)
    .first()) ||
    (await env.DB.prepare(
      "INSERT INTO app_errors (at, email, who, kind, msg, detail, page, ua) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(
        now2,
        e.email || "",
        e.who || "",
        String(e.kind || "").slice(0, 20),
        msg,
        String(e.detail || "").slice(0, 2e3),
        String(e.page || "").slice(0, 200),
        String(e.ua || "").slice(0, 200),
      )
      .run());
}
var STALE = { loc: 36 * 3600, health: 12 * 3600 };
async function alertList(env) {
  let now2 = Math.floor(Date.now() / 1e3),
    members = (
      await env.DB.prepare("SELECT id, name, emoji, dev_key FROM members WHERE dev_key <> '' ORDER BY sort").all()
    ).results,
    seen = (
      await env.DB.prepare("SELECT who, kind, at FROM dev_seen")
        .all()
        .catch(() => ({ results: [] }))
    ).results,
    devices = members.map((m) => {
      let at = (k) => (seen.find((x) => x.who === m.id && x.kind === k) || {}).at || null,
        loc = at("loc"),
        health = at("health");
      return {
        id: m.id,
        name: m.name,
        emoji: m.emoji,
        loc,
        health,
        loc_bad: !loc || now2 - loc > STALE.loc,
        health_bad: !health || now2 - health > STALE.health,
      };
    }),
    errors = (
      await env.DB.prepare("SELECT * FROM app_errors ORDER BY id DESC LIMIT 60")
        .all()
        .catch(() => ({ results: [] }))
    ).results,
    names = new Map(
      (await env.DB.prepare("SELECT email, name FROM members").all()).results.map((r) => [
        String(r.email || "").toLowerCase(),
        r.name,
      ]),
    );
  for (let e of errors) e.name = names.get(String(e.email).toLowerCase()) || e.email;
  let unseen = errors.filter((e) => !e.seen).length;
  return { now: now2, devices, errors, unseen, bad: devices.filter((d) => d.loc_bad || d.health_bad).length };
}
function notAllowedPage(email) {
  let body =
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<title>접속 권한 필요</title>\n<body style="font-family:system-ui,sans-serif;padding:32px 20px;max-width:520px;margin:auto;line-height:1.6">\n<h1 style="font-size:20px">아직 접속이 허용되지 않은 이메일이에요</h1>\n<p>'.concat(
      email ? "로그인한 이메일: <b>".concat(email.replace(/[<>&"]/g, ""), "</b>") : "로그인 정보가 없습니다.",
      "</p>\n<p>관리자에게 이 이메일을 알려 주세요. 관리자가 앱의 <b>⚙ 설정 → 가족 구성원</b>에서 이 이메일을 등록하면 들어올 수 있어요.</p>\n</body>",
    );
  return new Response(body, {
    status: 403,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
var schemaJob = null,
  schemaError = "",
  where = (err) => {
    let m = String((err && err.stack) || "")
      .split("\n")
      .slice(1, 4)
      .map((l) => (l.match(/at\s+(?:async\s+)?([\w$.]+)/) || [])[1])
      .filter((x) => x && !/^(Object|new|Promise)/.test(x));
    return m.length ? " (".concat(m.join(" < "), ")") : "";
  };
function ensureSchema(env) {
  return (
    schemaJob ||
      (schemaJob = runMigrations(env).catch((err) => {
        throw ((schemaJob = null), err);
      })),
    schemaJob
  );
}
async function runMigrations(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
  let row = await env.DB.prepare("SELECT value FROM settings WHERE key = '_schema'").first(),
    current = (row && Number(row.value)) || 0;
  (current < 1 && (await migrate1(env)),
    current < 2 && (await migrate2(env)),
    current < 3 && (await migrate3(env)),
    current < 4 && (await migrate4(env)),
    current < 5 && (await migrate5(env)),
    current < 6 && (await migrate6(env)),
    current < 7 && (await migrate7(env)),
    current < 8 && (await migrate8(env)),
    current < 9 && (await migrate9(env)),
    current < 10 && (await migrate10(env)),
    current < 11 && (await migrate11(env)),
    current < 12 && (await migrate12(env)),
    current < 13 && (await migrate13(env)),
    current < 14 && (await migrate14(env)),
    current < 15 && (await migrate15(env)),
    current < 16 && (await migrate16(env)),
    current < 17 && (await migrate17(env)),
    current < 18 && (await migrate18(env)),
    current < 19 && (await migrate19(env)),
    current < 20 && (await migrate20(env)),
    current < 24 && (await migrate24(env)),
    current < 30 && (await familyEvents(env)),
    current < 34 && (await paySchema(env)),
    current < 44 && (await cardExtraSchema(env)),
    current < 43 &&
      (await env.DB.prepare("ALTER TABLE accounts ADD COLUMN owner TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => {})),
    current < 42 &&
      (await kakaoTable(env).catch(() => {}),
      await env.DB.prepare("ALTER TABLE kakao_tokens ADD COLUMN kinds TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => {})),
    current < 41 && (await ledgerSrcSchema(env)),
    current < 40 &&
      (await env.DB.prepare("DELETE FROM rec_cache WHERE date >= ?")
        .bind(dayAdd(kstToday(), -14))
        .run()
        .catch(() => {})),
    current < 38 &&
      (await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN edge_skip INTEGER NOT NULL DEFAULT 0")
        .run()
        .catch(() => {})),
    current < 37 &&
      (await env.DB.prepare("ALTER TABLE events ADD COLUMN photos TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => {})),
    current < 36 && (await paySeed(env)),
    current < 33 && (await knSchema(env)),
    current < 27 &&
      (await env.DB.prepare("ALTER TABLE trips ADD COLUMN scope TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => {}),
      await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN to_min INTEGER NOT NULL DEFAULT 0")
        .run()
        .catch(() => {})),
    current < 26 &&
      (await env.DB.prepare("ALTER TABLE members ADD COLUMN perm_family INTEGER NOT NULL DEFAULT 0")
        .run()
        .catch(() => {}),
      await env.DB.prepare("UPDATE members SET perm_family = 1 WHERE 0")
        .run()
        .catch(() => {})),
    current < 25 && (await env.DB.prepare(HEALTH_DAY_SQL).run()),
    current < 23 &&
      (await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS health_fix (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, steps INTEGER, PRIMARY KEY (who, date))",
      ).run()),
    current < 22 &&
      (await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS health_hr (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, bpm REAL NOT NULL, PRIMARY KEY (who, tst))",
      ).run()),
    current < 21 &&
      (await env.DB.prepare("DELETE FROM rec_cache WHERE date >= ?")
        .bind(dayAdd(kstToday(), -10))
        .run()
        .catch(() => {})),
    (schemaError = ""),
    current < SCHEMA_VERSION &&
      (await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_schema', ?)")
        .bind(String(SCHEMA_VERSION))
        .run()));
}
async function migrate1(env) {
  let db = env.DB;
  (await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, dt TEXT NOT NULL, name TEXT NOT NULL, lat REAL, lng REAL,\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_trips_dt ON trips(dt)"),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL,\n      kind TEXT NOT NULL CHECK (kind IN ('image', 'video', 'thumb')), parent_id TEXT, r2_key TEXT NOT NULL UNIQUE,\n      name TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT 'application/octet-stream', size INTEGER NOT NULL DEFAULT 0,\n      taken_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_media_trip ON media(trip_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_media_parent ON media(parent_id)"),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, date TEXT NOT NULL,\n      type TEXT NOT NULL CHECK (type IN ('income', 'expense')), method TEXT NOT NULL CHECK (method IN ('카드', '계좌이체', '현금')),\n      category TEXT NOT NULL DEFAULT '기타', account TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL CHECK (amount >= 0), created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger(date)"),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      cal TEXT NOT NULL DEFAULT 'solar', date TEXT NOT NULL, leap INTEGER NOT NULL DEFAULT 0, end_date TEXT NOT NULL DEFAULT '',\n      time TEXT NOT NULL DEFAULT '', end_time TEXT NOT NULL DEFAULT '', repeat_rule TEXT NOT NULL DEFAULT 'none',\n      members TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_date ON events(date)"),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '🙂',\n      color TEXT NOT NULL DEFAULT '#6b7280', email TEXT NOT NULL DEFAULT '', birth TEXT NOT NULL DEFAULT '',\n      sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS holiday_cache (year INTEGER PRIMARY KEY, items TEXT NOT NULL, fetched_at TEXT NOT NULL)",
    ),
  ]),
    (await db.prepare("SELECT COUNT(*) AS n FROM members").first("n")) ||
      ((PERSONAL.seedSQL || []).length && (await db.batch((PERSONAL.seedSQL || []).map((q) => db.prepare(q))))));
}
async function migrate2(env) {
  let db = env.DB,
    addColumns = [
      "ALTER TABLE ledger ADD COLUMN title TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE ledger ADD COLUMN who TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE ledger ADD COLUMN repeat_id TEXT",
      "ALTER TABLE ledger ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE trips ADD COLUMN who TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE trips ADD COLUMN region TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE trips ADD COLUMN address TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE trips ADD COLUMN place_ref TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE trips ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''",
    ];
  for (let sql of addColumns)
    try {
      await db.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  let family = PERSONAL.family || [];
  await db.batch([
    db.prepare("CREATE INDEX IF NOT EXISTS idx_ledger_repeat ON ledger(repeat_id)"),
    db.prepare("UPDATE ledger SET title = memo WHERE title = '' AND memo <> ''"),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,\n      kind TEXT NOT NULL DEFAULT 'credit', sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare(
      "INSERT OR IGNORE INTO accounts (id, name)\n      SELECT 'a' || lower(hex(randomblob(6))), account FROM ledger WHERE account <> '' GROUP BY account",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS ledger_repeat (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL, method TEXT NOT NULL, account TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', day INTEGER NOT NULL, start_month TEXT NOT NULL, end_month TEXT NOT NULL DEFAULT '',\n      generated_until TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('card_cycle_start', '14')"),
    ...family.map(([id, name, emoji, color, birth, sort]) =>
      db
        .prepare(
          "INSERT OR IGNORE INTO members (id, name, emoji, color, birth, sort)\n           SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM members WHERE name = ?)",
        )
        .bind(id, name, emoji, color, birth, sort, name),
    ),
    ...family.map(([, name, , , birth]) =>
      db
        .prepare(
          "INSERT OR IGNORE INTO events (id, title, emoji, cal, date, repeat_rule, members)\n           SELECT 'birthday-' || id, ?, '🎂', 'solar', ?, 'yearly', id FROM members\n           WHERE name = ? AND NOT EXISTS (SELECT 1 FROM events WHERE title = ?) LIMIT 1",
        )
        .bind("".concat(name, " 생일"), birth, name, "".concat(name, " 생일")),
    ),
  ]);
}
async function migrate3(env) {
  let db = env.DB;
  for (let sql of [
    "ALTER TABLE members ADD COLUMN perm_ledger INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE members ADD COLUMN perm_route INTEGER NOT NULL DEFAULT 0",
  ])
    try {
      await db.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  let admin = emailList(env.OWNER_EMAIL)[0] || "";
  await db.batch([
    db.prepare("UPDATE members SET perm_ledger = 1 WHERE 0"),
    db.prepare("UPDATE members SET perm_route = 1 WHERE 0"),
    db
      .prepare(
        "UPDATE members SET email = ? WHERE 0 AND email = '' AND ? <> '' AND NOT EXISTS (SELECT 1 FROM members WHERE lower(email) = ?)",
      )
      .bind(admin, admin, admin),
  ]);
}
async function migrate4(env) {
  let db = env.DB;
  try {
    await db.prepare("ALTER TABLE members ADD COLUMN perm_edit INTEGER NOT NULL DEFAULT 0").run();
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
  await db.prepare("UPDATE members SET perm_edit = 1 WHERE 0").run();
}
async function migrate5(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, day TEXT NOT NULL,\n      lat REAL NOT NULL, lng REAL NOT NULL, acc INTEGER, vel INTEGER, batt INTEGER, tid TEXT NOT NULL DEFAULT '',\n      trigger TEXT NOT NULL DEFAULT '', UNIQUE (tst, tid))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tracks_day ON tracks (day, tst)"),
  ]);
}
async function migrate6(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS weekly (id TEXT PRIMARY KEY, member TEXT NOT NULL,\n      dow INTEGER NOT NULL CHECK (dow BETWEEN 0 AND 6), start_h INTEGER NOT NULL CHECK (start_h BETWEEN 0 AND 23),\n      end_h INTEGER NOT NULL CHECK (end_h BETWEEN 1 AND 24), title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_weekly_member ON weekly (member, dow, start_h)"),
  ]);
}
async function migrate9(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, title TEXT NOT NULL, country TEXT NOT NULL DEFAULT '',\n      city TEXT NOT NULL DEFAULT '', start_date TEXT NOT NULL, end_date TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS plan_items (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, date TEXT NOT NULL,\n      start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, title TEXT NOT NULL, place TEXT NOT NULL DEFAULT '',\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')),\n      updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_plan_items_plan ON plan_items (plan_id, date, start_min)"),
  ]);
}
var WHO_TABLES = {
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