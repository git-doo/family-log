// worker.js — 조각 10 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: tripClean, VOL_WIN, applyVolPunches, PICKUP_RE, TAKEOUT_RE, placePickup, PARK_OK, PARK_NG, parkingOf, pickupOf, couponUsesReady, couponUsesCol, couponUses, AUTH_COOKIE, AUTH_DAYS, INVITE_HOURS, VIEW_DAYS, authReady, authSchema, auNow, auAdd, auRand, auHash, auRecovery, auNorm, auGet, auPut, auMail, auMemberEmail, auCookie, auSetCookie, auClearCookie, auNewSession, auSession, adminMemberId, authInfo, authJson, authPage, POST_JS, welcomePage, authRoutes, authApi, authForgetMember, ownerEmailCache, ownerEmailFromSettings, envWithOwner, _baseFetch, _baseScheduled, FEATURE_KEYS, TAB_KEYS, saveFeatures



// 여행용 점 정리: 정확도 나쁜 점과 '혼자 튄 점'만 빼요. (비행기로 멀리 가도 다음 점들이 이어지면 그대로 둬요)
function tripClean(rows) {
  let ok = rows.filter((p) => p.acc == null || p.acc <= REC.maxAcc),
    out = [];
  for (let i = 0; i < ok.length; i++) {
    let p = ok[i],
      prev = out[out.length - 1],
      next = ok[i + 1];
    if (prev && next) {
      let away = distanceM(prev, p) > 300 && distanceM(p, next) > 300,
        back = distanceM(prev, next) < 200 && next.t - prev.t < 1800;
      if (away && back) continue;
    }
    if (prev && p.t <= prev.t) continue;
    out.push(p);
  }
  return out;
}

// 볼륨키 두 번 누르기(후보) → 회사 영역 안에서 누른 것 중, 위치 기준 입·출 시각 30분 안쪽인 것만 그날 입문·출문으로 넣어요.
// 소리 조절하려고 누른 건 회사 입출 시각과 멀어서 자연히 빠져요. 이미 직접 고친 날은 건드리지 않아요.
var VOL_WIN = 30 * 60;
async function applyVolPunches(env, who, dates, computed, cached, ov) {
  if (!dates.length) return;
  let lo = kstSec2(dates[0], 0),
    hi = kstSec2(dayAdd(dates[dates.length - 1], 1), 6);
  let vols = (
    await env.DB.prepare(
      "SELECT tst FROM rec_signals WHERE kind = 'vol' AND who = ? AND tst >= ? AND tst < ? ORDER BY tst",
    )
      .bind(who, lo, hi)
      .all()
  ).results.map((r) => r.tst);
  if (!vols.length) return;
  // 회사 영역 안에서 누른 것만: 누른 시각 앞뒤 10분 안 위치 중 하나라도 회사 영역 안이어야 해요
  let areas = recAreas(await recConfig(env));
  if (!areas.length) return;
  let okv = [];
  for (let v of vols) {
    let pts = (
      await env.DB.prepare("SELECT lat, lng FROM tracks WHERE who = ? AND tst >= ? AND tst <= ?")
        .bind(who, v - 600, v + 600)
        .all()
    ).results;
    if (pts.some((p) => areas.some((a) => inArea(a, p)))) okv.push(v);
  }
  vols = okv;
  if (!vols.length) return;
  let near = (t) => {
    let best = null;
    for (let v of vols)
      if (Math.abs(v - t) <= VOL_WIN && (best == null || Math.abs(v - t) < Math.abs(best - t))) best = v;
    return best;
  };
  let ups = [];
  for (let d of dates) {
    let c = computed.get(d) || cached.get(d),
      o = ov.get(d) || {};
    if (!c || o.work_clear) continue;
    let vin = o.work_in == null && c.work_in != null ? near(c.work_in) : null;
    let vout = o.work_out == null && c.work_out != null ? near(c.work_out) : null;
    if (vin != null && vout != null && vin >= vout) vout = null;
    if (vin == null && vout == null) continue;
    let row = { ...o, date: d };
    if (vin != null) {
      row.work_in = vin;
      row.punch_in = vin;
    }
    if (vout != null) {
      row.work_out = vout;
      row.punch_out = vout;
    }
    ov.set(d, row);
    ups.push([d, vin, vout]);
  }
  if (!ups.length) return;
  for (let col of ["punch_in", "punch_out"])
    try {
      await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN " + col + " INTEGER").run();
    } catch {}
  await env.DB.batch(
    ups.map(([d, vin, vout]) =>
      env.DB.prepare(
        "INSERT INTO rec_days (date, work_in, punch_in, work_out, punch_out, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(date) DO UPDATE SET work_in = COALESCE(rec_days.work_in, excluded.work_in), punch_in = COALESCE(excluded.punch_in, rec_days.punch_in), work_out = COALESCE(rec_days.work_out, excluded.work_out), punch_out = COALESCE(excluded.punch_out, rec_days.punch_out), updated_at = datetime('now')",
      ).bind(d, vin, vin, vout, vout),
    ),
  );
}

// 회식 식당 '픽업 차량(배차)': 식당이 자체 차량으로 회사까지 데리러 오는지 — 블로그 후기에서 찾아요.
// 식당마다 '이름 + 동 + 픽업' 블로그 10개를 보고, 포장 픽업이 아닌 '차량 픽업' 이야기만 세요.
// (회식 찾기와 따로 불러요: 한 번에 부르면 무료 요금제 외부 호출 한도(50)를 넘어서)
var PICKUP_RE =
  /(픽업\s*(차량|서비스|해\s*주|해줘|가능|운행|오|와)|셔틀|차량\s*(운행|지원|픽업|서비스)|승합차|봉고|스타렉스|카니발|데리러|모시러|태우러|차로\s*(데리|모시|태워)|무료\s*픽업|단체\s*픽업)/;
var TAKEOUT_RE = /(포장\s*픽업|픽업\s*(주문|할인|예약\s*주문)|매장\s*픽업|배달)/;
async function placePickup(req, env) {
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 500);
  let b = {};
  try {
    b = await req.json();
  } catch {}
  let list = (Array.isArray(b.list) ? b.list : [])
    .slice(0, 15)
    .map((x) => ({
      id: String(x.id || "").slice(0, 30),
      name: clip(String(x.name || ""), 60),
      address: clip(String(x.address || ""), 200),
    }))
    .filter((x) => x.id && x.name);
  if (!list.length) return json3({ list: [] });
  if (!(await quotaTake(env, "daum", list.length * 2)))
    return fail3("오늘 블로그 검색 한도를 다 썼어요. 내일 다시 해 주세요.", 429);
  let out = await Promise.all(list.map(async (p) => ({ ...(await pickupOf(env, p)), ...(await parkingOf(env, p)) })));
  return json3({ list: out });
}
// 주차: '이름 + 동 + 주차' 블로그 15개에서 '주차 가능/편함' vs '주차 어려움/불가' 말을 세요.
var PARK_OK =
  /(주차\s*(가능|편|넉넉|여유|공간\s*(있|넓|많|충분)|무료|지원|걱정\s*(없|no)|하기\s*(좋|편|쉬))|주차장\s*(있|넓|완비|구비|이\s*넓|이\s*있|도\s*있|완비)|전용\s*주차|발렛|발레|무료\s*주차)/;
var PARK_NG =
  /(주차\s*(불가|어렵|어려|힘들|힘듦|불편|안\s*돼|안\s*되|공간\s*(없|부족)|헬|지옥|난|가\s*어렵|할\s*곳\s*(이\s*)?없)|주차장\s*(없|이\s*없|은\s*없|이\s*좁|좁))/;
async function parkingOf(env, p) {
  let dong = (
    String(p.address)
      .split(" ")
      .find((w) => /[동읍면리가]$/.test(w)) || ""
  ).replace(/\d+가$/, "");
  let qq = (p.name + " " + dong + " 주차").trim();
  try {
    let r = await dayCache("parking/" + encodeURIComponent(qq), async () => {
      let res = await fetch("https://dapi.kakao.com/v2/search/blog?size=15&query=" + encodeURIComponent(qq), {
        headers: { Authorization: "KakaoAK " + env.KAKAO_REST_KEY },
      });
      if (!res.ok) return null;
      let j = await res.json(),
        ok = 0,
        ng = 0,
        q = "",
        nm = p.name.replace(/\s+/g, "");
      for (let d of j.documents || []) {
        let t = String((d.title || "") + " " + (d.contents || ""))
          .replace(/<[^>]+>/g, "")
          .replace(/&[a-z#0-9]+;/g, " ");
        if (!t.replace(/\s+/g, "").includes(nm.slice(0, Math.min(nm.length, 4)))) continue;
        let o = PARK_OK.test(t),
          n = PARK_NG.test(t);
        if (o && !n) ok++;
        if (n) ng++;
        if (!q && (o || n)) {
          let k = t.search(n ? PARK_NG : PARK_OK);
          q = t
            .slice(Math.max(0, k - 25), k + 35)
            .replace(/\s+/g, " ")
            .trim();
        }
      }
      return { ok, ng, q };
    });
    return r ? { park_ok: r.ok, park_ng: r.ng, park_q: r.q } : { park_ok: null };
  } catch {
    return { park_ok: null };
  }
}
async function pickupOf(env, p) {
  {
    let dong = (
      String(p.address)
        .split(" ")
        .find((w) => /[동읍면리가]$/.test(w)) || ""
    ).replace(/\d+가$/, "");
    let qq = (p.name + " " + dong + " 픽업").trim();
    try {
      let r = await dayCache("pickup/" + encodeURIComponent(qq), async () => {
        let res = await fetch("https://dapi.kakao.com/v2/search/blog?size=15&query=" + encodeURIComponent(qq), {
          headers: { Authorization: "KakaoAK " + env.KAKAO_REST_KEY },
        });
        if (!res.ok) return null;
        let j = await res.json(),
          hits = 0,
          sample = "",
          nm = p.name.replace(/\s+/g, "");
        for (let d of j.documents || []) {
          let t = String((d.title || "") + " " + (d.contents || ""))
            .replace(/<[^>]+>/g, "")
            .replace(/&[a-z#0-9]+;/g, " ");
          if (!t.replace(/\s+/g, "").includes(nm.slice(0, Math.min(nm.length, 4)))) continue; // 다른 가게 글 제외
          if (PICKUP_RE.test(t) && !TAKEOUT_RE.test(t)) {
            hits++;
            if (!sample) {
              let k = t.search(PICKUP_RE);
              sample = t
                .slice(Math.max(0, k - 30), k + 40)
                .replace(/\s+/g, " ")
                .trim();
            }
          }
        }
        return { hits, sample };
      });
      return { id: p.id, ...(r || { hits: null }) };
    } catch {
      return { id: p.id, hits: null };
    }
  }
}

// 쿠폰 일부 사용 기록: [{date, amount, memo}] (JSON 글자로 저장)
var couponUsesReady = false;
async function couponUsesCol(env) {
  if (couponUsesReady) return;
  try {
    await env.DB.prepare("ALTER TABLE coupons ADD COLUMN uses TEXT NOT NULL DEFAULT '[]'").run();
  } catch {}
  couponUsesReady = true;
}
function couponUses(v) {
  let a = v;
  if (typeof a === "string")
    try {
      a = JSON.parse(a || "[]");
    } catch {
      a = [];
    }
  if (!Array.isArray(a)) a = [];
  return JSON.stringify(
    a
      .slice(0, 100)
      .map((x) => ({
        date: optDate(x && x.date) || "",
        amount: toWon(x && x.amount),
        memo: clip(String((x && x.memo) || ""), 100),
      }))
      .filter((x) => x.amount > 0),
  );
}

// ───────────────────────── 범용판 로그인 (QR 초대 · 기기 · 복구 코드 · 부관리자) ─────────────────────────
// Cloudflare Access 없이도 쓸 수 있게, 쿠키 세션으로 '누구인지'를 정해서 기존 코드에 넘겨요.
// 기존 코드는 Cf-Access-Authenticated-User-Email 헤더로 사람을 찾으므로, 여기서 그 헤더를 만들어 줘요.
// 바깥에서 그 헤더를 직접 보내 속이는 것을 막으려고, ACCESS_MODE=1 이 아니면 들어온 헤더는 항상 지워요.
var AUTH_COOKIE = "fl_s",
  AUTH_DAYS = 400,
  INVITE_HOURS = 24,
  VIEW_DAYS = 30;
var authReady = new WeakSet();
async function authSchema(env) {
  if (authReady.has(env.DB)) return;
  let db = env.DB;
  if (!(await bootState(env)).done) throw new Error("BOOTING");
  await ensureSchema(env).catch((e) => console.error("schema:", e && e.message));
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, last_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS auth_invites (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', created_by TEXT NOT NULL DEFAULT '', expires_at TEXT NOT NULL)",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS auth_sessions_member ON auth_sessions(member_id)"),
  ]);
  try {
    await db.prepare("ALTER TABLE members ADD COLUMN perm_sub INTEGER NOT NULL DEFAULT 0").run();
  } catch (e) {
    if (!/duplicate column/i.test(String(e && e.message))) throw e;
  }
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
  } catch {}
  authReady.add(env.DB);
}
var auNow = () => new Date().toISOString();
var auAdd = (ms) => new Date(Date.now() + ms).toISOString();
function auRand(n = 24) {
  let b = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...b))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
async function auHash(s) {
  let d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// 복구 코드: 헷갈리는 글자(0/O, 1/I/L)를 뺀 4글자 × 4묶음
function auRecovery() {
  let abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
    b = crypto.getRandomValues(new Uint8Array(16)),
    out = "";
  for (let i = 0; i < 16; i++) out += abc[b[i] % abc.length] + (i % 4 === 3 && i < 15 ? "-" : "");
  return out;
}
var auNorm = (s) =>
  String(s || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
async function auGet(env, key) {
  return await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
    .bind(key)
    .first("value")
    .catch(() => null);
}
async function auPut(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(key, String(value))
    .run();
}
var auMail = (id) => String(id).toLowerCase() + "@member.local";
// 구성원에게 이메일이 없으면 내부용 주소를 붙여 줘요(기존 코드가 이메일로 사람을 찾기 때문).
async function auMemberEmail(env, id) {
  let m = await env.DB.prepare("SELECT id, email FROM members WHERE id = ?").bind(id).first();
  if (!m) return "";
  if (m.email) return String(m.email).toLowerCase();
  let e = auMail(m.id);
  await env.DB.prepare("UPDATE members SET email = ? WHERE id = ?").bind(e, m.id).run();
  return e;
}
function auCookie(req, name) {
  let c = req.headers.get("Cookie") || "";
  for (let part of c.split(/;\s*/)) {
    let i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return "";
}
var auSetCookie = (token, days) =>
  `${AUTH_COOKIE}=${token}; Path=/; Max-Age=${Math.round(days * 86400)}; HttpOnly; Secure; SameSite=Lax`;
var auClearCookie = () => `${AUTH_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
async function auNewSession(env, memberId, kind, label) {
  let token = auRand(32),
    id = auRand(9),
    days = kind === "view" ? VIEW_DAYS : AUTH_DAYS,
    t = auNow();
  // 한 사람당 기기 1대: 새 '기본 기기'가 들어오면 예전 기본 기기는 끊어요.
  if (kind === "main")
    await env.DB.prepare("DELETE FROM auth_sessions WHERE member_id = ? AND kind = 'main'").bind(memberId).run();
  await env.DB.prepare(
    "INSERT INTO auth_sessions (id, hash, member_id, kind, label, created_at, last_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, await auHash(token), memberId, kind, clip(label || "", 60), t, t, auAdd(days * 864e5))
    .run();
  return { token, days };
}
async function auSession(req, env) {
  let token = auCookie(req, AUTH_COOKIE);
  if (!token) return null;
  await authSchema(env);
  let s = await env.DB.prepare("SELECT * FROM auth_sessions WHERE hash = ?")
    .bind(await auHash(token))
    .first();
  if (!s) return null;
  if (s.expires_at < auNow()) {
    await env.DB.prepare("DELETE FROM auth_sessions WHERE id = ?").bind(s.id).run();
    return null;
  }
  // 마지막 사용 시각은 하루에 한 번만 적어요(쓰기 횟수 아끼기).
  if (String(s.last_at).slice(0, 10) !== auNow().slice(0, 10))
    await env.DB.prepare("UPDATE auth_sessions SET last_at = ? WHERE id = ?").bind(auNow(), s.id).run();
  return s;
}
async function adminMemberId(env) {
  return (await auGet(env, "_admin_member")) || "";
}
async function authInfo(env, memberId) {
  let m = await env.DB.prepare("SELECT id, name, perm_sub FROM members WHERE id = ?").bind(memberId).first();
  let admin = memberId && memberId === (await adminMemberId(env));
  return {
    member_id: memberId,
    name: m ? m.name : "",
    admin: !!admin,
    sub: !admin && !!(m && m.perm_sub),
    admin_member: await adminMemberId(env),
  };
}
var authJson = (data, status = 200, cookie) => {
  let h = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (cookie) h["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(data), { status, headers: h });
};
function authPage(title, inner, script = "") {
  return new Response(
    `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;margin:0;background:#f6f4ef;color:#222}main{max-width:440px;margin:0 auto;padding:36px 20px}
h1{font-size:22px;margin:0 0 6px}p{line-height:1.6;color:#555}.card{background:#fff;border-radius:16px;padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:16px 0}
label{display:block;font-size:14px;color:#555;margin:12px 0 6px}input{width:100%;box-sizing:border-box;font-size:17px;padding:12px;border:1px solid #ccc;border-radius:10px}
button{width:100%;font-size:17px;padding:14px;border:0;border-radius:12px;background:#3b6fd8;color:#fff;margin-top:16px;font-weight:600}button.ghost{background:#e9e6df;color:#333}
.code{font:600 22px ui-monospace,monospace;letter-spacing:2px;text-align:center;padding:14px;background:#fff7d6;border-radius:10px;user-select:all}.err{color:#c0392b;min-height:1.4em}small{color:#888}</style>
<main>${inner}<p style="text-align:center;margin-top:28px"><a href="#" onclick="try{window.LifeLogApp.resetServer()}catch(e){location.href=\'/\'}return false" style="color:#888;font-size:13px">다른 서버 주소로 바꾸기 (앱 처음 화면)</a></p></main><script>${script}</script></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
var POST_JS = `async function post(u,b){const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});let j={};try{j=await r.json()}catch{}if(!r.ok)throw new Error(j.error||('오류 '+r.status));return j}
const $=s=>document.querySelector(s);const devName=()=>{const u=navigator.userAgent;return /Android/.test(u)?(/; wv\\)/.test(u)?'안드로이드 앱':'안드로이드 브라우저'):/iPhone|iPad/.test(u)?'아이폰/아이패드':'컴퓨터 브라우저'};`;

function welcomePage(hasAdmin) {
  return authPage(
    "우리가족 기록장",
    `<h1>우리가족 기록장</h1>
<div class="card"><p><b>가족에게 초대받았나요?</b><br>관리자 폰의 ⚙ 설정 → <b>🔐 로그인·기기</b> → <b>초대 QR</b>을 이 폰 카메라로 찍어 주세요.</p></div>
${hasAdmin ? "" : `<div class="card"><p><b>처음 설치했나요?</b><br>설치할 때 받은 <b>시작 링크</b>로 들어오면 관리자 등록이 시작돼요.</p></div>`}
<div class="card"><p><b>관리자인데 폰을 바꿨나요?</b><br>설치할 때 적어 둔 <b>관리자 복구 코드</b>로 다시 들어올 수 있어요.</p><button class="ghost" onclick="location.href='/recover'">복구 코드로 들어가기</button></div>`,
  );
}

async function authRoutes(req, env, url) {
  let p = url.pathname,
    m = req.method;
  // ① 첫 관리자 등록: /setup?t=SETUP_TOKEN (설치기가 만들어 둔 비밀값). 관리자가 생기면 다시는 못 써요.
  if (p === "/setup" && m === "GET") {
    if ((await bootState(env)).done) await authSchema(env);
    if (await adminMemberId(env).catch(() => ""))
      return authPage("이미 설정됨", `<h1>이미 관리자가 있어요</h1><p>관리자 폰에서 초대 QR을 받아 들어오세요.</p>`);
    if (!env.SETUP_TOKEN || url.searchParams.get("t") !== env.SETUP_TOKEN)
      return authPage(
        "시작 링크 필요",
        `<h1>시작 링크가 맞지 않아요</h1><p>설치를 마칠 때 받은 <b>시작 링크</b>를 그대로 열어 주세요. 직접 설치했다면 Cloudflare에 <b>SETUP_TOKEN</b> 비밀값을 넣고 <code>/setup?t=그값</code>으로 들어오면 돼요.</p>`,
      );
    return authPage(
      "관리자 등록",
      `<h1>관리자 등록</h1><p>이 폰이 <b>관리자 폰</b>이 돼요. 가족 초대·권한·키 설정을 여기서 해요.</p>
<div class="card" id="boot"><p id="bt">서버 데이터베이스를 준비하는 중이에요… (처음 한 번, 몇 초)</p></div>
<div class="card" id="form" hidden><label>내 이름 (가족이 보는 이름)</label><input id="nm" maxlength="20" placeholder="예: 아빠, 지훈"><div class="err" id="er"></div><button id="go">관리자로 시작하기</button></div>
<div class="card" id="rc" hidden><p><b>관리자 복구 코드</b> — 폰을 잃어버리거나 바꿨을 때 이 코드로만 관리자를 되찾을 수 있어요. <b>지금 사진을 찍거나 종이에 적어 두세요.</b> 다시는 보여 주지 않아요.</p><div class="code" id="code"></div><button id="done">적어 뒀어요, 시작하기</button></div>`,
      POST_JS +
        `(async()=>{const t=new URLSearchParams(location.search).get('t');for(let i=0;i<60;i++){try{const j=await post('/api/auth/boot',{t});if(j.done){$('#boot').hidden=true;$('#form').hidden=false;return}$('#bt').textContent='서버 데이터베이스를 준비하는 중이에요… '+(j.total?Math.round(100*(j.next||0)/j.total)+'%':'')}catch(e){$('#bt').textContent='준비 중 문제가 생겼어요: '+e.message+' (새로고침해 주세요)';return}}})();
$('#go').onclick=async()=>{try{const j=await post('/api/auth/setup',{t:new URLSearchParams(location.search).get('t'),name:$('#nm').value,label:devName()});$('#code').textContent=j.recovery;$('#rc').hidden=false;$('#go').disabled=true}catch(e){$('#er').textContent=e.message}};$('#done').onclick=()=>location.href='/';`,
    );
  }
  if (p === "/api/auth/boot" && m === "POST") {
    let b = await req.json().catch(() => ({}));
    if (!env.SETUP_TOKEN || b.t !== env.SETUP_TOKEN) return authJson({ error: "시작 링크가 맞지 않아요." }, 403);
    return authJson(await bootStep(env));
  }
  if (p === "/api/auth/setup" && m === "POST") {
    if (!(await bootState(env)).done)
      return authJson({ error: "서버 준비가 아직 안 끝났어요. 새로고침해 주세요." }, 409);
    await authSchema(env);
    if (await adminMemberId(env)) return authJson({ error: "이미 관리자가 있어요." }, 409);
    let b = await req.json().catch(() => ({}));
    if (!env.SETUP_TOKEN || b.t !== env.SETUP_TOKEN) return authJson({ error: "시작 링크가 맞지 않아요." }, 403);
    let name = clip(b.name, 20).trim();
    if (!name) return authJson({ error: "이름을 넣어 주세요." }, 400);
    await ensureSchema(env).catch(() => {});
    let id = "m" + auRand(6).replace(/[^\w]/g, "x").toLowerCase(),
      code = auRecovery();
    await env.DB.prepare(
      "INSERT INTO members (id, name, emoji, color, sort, email, perm_ledger, perm_edit, perm_family, perm_route) VALUES (?, ?, '🙂', '#3b6fd8', 1, ?, 1, 1, 1, 1)",
    )
      .bind(id, name, auMail(id))
      .run();
    await auPut(env, "_admin_member", id);
    await auPut(env, "_owner_member", id);
    await auPut(env, "_recovery_hash", await auHash(auNorm(code)));
    let s = await auNewSession(env, id, "main", b.label);
    return authJson({ ok: true, recovery: code }, 200, auSetCookie(s.token, s.days));
  }
  // ② 초대로 들어오기: 링크 미리보기 로봇이 초대를 써 버리지 않게, 페이지에서 버튼을 눌러야 들어가요.
  if (p === "/join" && m === "GET") {
    return authPage(
      "가족 초대",
      `<h1>가족 기록장에 초대됐어요</h1><p id="who">이 기기로 들어가려면 아래 버튼을 눌러 주세요.</p>
<div class="card"><div class="err" id="er"></div><button id="go">이 기기로 들어가기</button><p><small>초대 QR은 한 번만 쓸 수 있고 24시간 뒤 만료돼요.</small></p></div>`,
      POST_JS +
        `$('#go').onclick=async()=>{try{await post('/api/auth/join',{t:new URLSearchParams(location.search).get('t'),label:devName()});location.href='/'}catch(e){$('#er').textContent=e.message}};`,
    );
  }
  if (p === "/api/auth/join" && m === "POST") {
    await authSchema(env);
    let b = await req.json().catch(() => ({})),
      h = await auHash(String(b.t || ""));
    let inv = await env.DB.prepare("SELECT * FROM auth_invites WHERE hash = ?").bind(h).first();
    if (!inv) return authJson({ error: "이미 쓴 초대이거나 잘못된 QR이에요. 관리자에게 새 QR을 받아 주세요." }, 404);
    await env.DB.prepare("DELETE FROM auth_invites WHERE hash = ?").bind(h).run();
    if (inv.expires_at < auNow()) return authJson({ error: "초대가 만료됐어요(24시간). 새 QR을 받아 주세요." }, 410);
    if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?").bind(inv.member_id).first()))
      return authJson({ error: "구성원이 지워져서 들어갈 수 없어요." }, 404);
    await auMemberEmail(env, inv.member_id);
    let s = await auNewSession(env, inv.member_id, inv.kind, b.label);
    return authJson({ ok: true }, 200, auSetCookie(s.token, s.days));
  }
  // ③ 관리자 복구 코드
  if (p === "/recover" && m === "GET") {
    return authPage(
      "관리자 복구",
      `<h1>관리자 복구</h1><p>설치할 때 적어 둔 16글자 코드를 넣어 주세요. 들어오면 <b>예전 관리자 폰은 자동으로 끊기고</b>, 새 복구 코드를 드려요.</p>
<div class="card"><label>복구 코드</label><input id="c" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX"><div class="err" id="er"></div><button id="go">들어가기</button></div>
<div class="card" id="rc" hidden><p><b>새 복구 코드</b> — 예전 코드는 이제 못 써요. 다시 적어 두세요.</p><div class="code" id="code"></div><button id="done">적어 뒀어요</button></div>`,
      POST_JS +
        `$('#go').onclick=async()=>{try{const j=await post('/api/auth/recover',{code:$('#c').value,label:devName()});$('#code').textContent=j.recovery;$('#rc').hidden=false;$('#go').disabled=true}catch(e){$('#er').textContent=e.message}};$('#done').onclick=()=>location.href='/';`,
    );
  }
  if (p === "/api/auth/recover" && m === "POST") {
    await authSchema(env);
    let b = await req.json().catch(() => ({})),
      want = await auGet(env, "_recovery_hash"),
      admin = await adminMemberId(env);
    // 마구 넣어 보기 막기: 실패하면 1분에 5번까지만
    let key = "_recover_fail",
      fails = JSON.parse((await auGet(env, key)) || "[]").filter((t) => t > Date.now() - 6e4);
    if (fails.length >= 5) return authJson({ error: "너무 많이 틀렸어요. 1분 뒤에 다시 해 주세요." }, 429);
    if (!want || !admin || (await auHash(auNorm(b.code))) !== want) {
      fails.push(Date.now());
      await auPut(env, key, JSON.stringify(fails));
      return authJson({ error: "코드가 맞지 않아요." }, 403);
    }
    let code = auRecovery();
    await auPut(env, "_recovery_hash", await auHash(auNorm(code)));
    let s = await auNewSession(env, admin, "main", b.label);
    return authJson({ ok: true, recovery: code }, 200, auSetCookie(s.token, s.days));
  }
  if (p === "/stats/ingest" && m === "POST") return statsIngest(req, env);
  let ic = p.match(/^\/ics\/([\w-]+)\.ics$/);
  if (ic && m === "GET") return icsPublic(env, ic[1]);
  if (p === "/logout")
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": auClearCookie() } });
  return null;
}

// 로그인한 뒤에만 쓰는 관리 API (초대 만들기, 기기 목록/끊기, 부관리자, 복구 코드 새로 만들기)
async function authApi(req, env, url, sess) {
  let p = url.pathname,
    m = req.method,
    me = await authInfo(env, sess.member_id),
    boss = me.admin || me.sub;
  if (p === "/api/auth/me" && m === "GET") return authJson({ ...me, session: { id: sess.id, kind: sess.kind } });
  if (p === "/api/auth/invite" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      kind = b.kind === "view" ? "view" : "main",
      target = String(b.member_id || "");
    // '다른 기기에서 보기'는 누구나 자기 것만, 가족 초대는 관리자·부관리자만
    if (kind === "view") target = sess.member_id;
    else if (!boss) return authJson({ error: "초대는 관리자·부관리자만 할 수 있어요." }, 403);
    if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?").bind(target).first()))
      return authJson({ error: "구성원을 먼저 만들어 주세요." }, 404);
    if (kind === "main" && target === (await adminMemberId(env)) && !me.admin)
      return authJson({ error: "관리자 기기는 관리자만 바꿀 수 있어요." }, 403);
    await env.DB.prepare("DELETE FROM auth_invites WHERE expires_at < ?").bind(auNow()).run();
    let t = auRand(24),
      hours = kind === "view" ? 0.25 : INVITE_HOURS;
    await env.DB.prepare(
      "INSERT INTO auth_invites (hash, member_id, kind, created_by, expires_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(await auHash(t), target, kind, sess.member_id, auAdd(hours * 36e5))
      .run();
    return authJson({ url: `${url.origin}/join?t=${t}`, expires_at: auAdd(hours * 36e5), kind });
  }
  if (p === "/api/auth/devices" && m === "GET") {
    let rows = (
      await env.DB.prepare(
        "SELECT s.id, s.member_id, s.kind, s.label, s.created_at, s.last_at, m.name FROM auth_sessions s LEFT JOIN members m ON m.id = s.member_id ORDER BY m.sort, s.kind, s.created_at",
      ).all()
    ).results;
    if (!boss) rows = rows.filter((r) => r.member_id === sess.member_id);
    return authJson(rows.map((r) => ({ ...r, mine: r.id === sess.id })));
  }
  let r = p.match(/^\/api\/auth\/devices\/([\w-]+)$/);
  if (r && m === "DELETE") {
    let row = await env.DB.prepare("SELECT * FROM auth_sessions WHERE id = ?").bind(r[1]).first();
    if (!row) return authJson({ ok: true });
    let adminId = await adminMemberId(env);
    if (row.member_id !== sess.member_id && !(me.admin || (me.sub && row.member_id !== adminId)))
      return authJson({ error: "이 기기를 끊을 권한이 없어요." }, 403);
    await env.DB.prepare("DELETE FROM auth_sessions WHERE id = ?").bind(r[1]).run();
    return authJson({ ok: true }, 200, row.id === sess.id ? auClearCookie() : undefined);
  }
  if ((r = p.match(/^\/api\/auth\/sub\/([\w-]+)$/)) && m === "PUT") {
    if (!me.admin) return authJson({ error: "부관리자는 관리자만 정할 수 있어요." }, 403);
    let b = await req.json().catch(() => ({}));
    await env.DB.prepare("UPDATE members SET perm_sub = ? WHERE id = ?")
      .bind(b.on ? 1 : 0, r[1])
      .run();
    return authJson({ ok: true });
  }
  if (p === "/api/auth/recovery" && m === "POST") {
    if (!me.admin) return authJson({ error: "관리자만 할 수 있어요." }, 403);
    let code = auRecovery();
    await auPut(env, "_recovery_hash", await auHash(auNorm(code)));
    return authJson({ recovery: code });
  }
  return null;
}

// 구성원을 지우면 그 사람의 기기 연결·초대도 함께 지워요.
// 일정·가계부·사진 같은 가족 기록은 남기고, 그 사람만의 기록(동선·헬스·기기)만 지워요.
async function authForgetMember(env, id, email) {
  await authSchema(env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_sessions WHERE member_id = ?").bind(id),
    env.DB.prepare("DELETE FROM auth_invites WHERE member_id = ?").bind(id),
  ]);
  if (!id) return;
  for (let t of [
    "tracks",
    "health_day",
    "health_fix",
    "health_hr",
    "health_sleep",
    "health_steps",
    "health_body",
    "dev_seen",
  ])
    try {
      await env.DB.prepare(`DELETE FROM ${t} WHERE who = ?`).bind(id).run();
    } catch {}
  if (email)
    try {
      await env.DB.prepare("DELETE FROM kakao_tokens WHERE email = ?").bind(email).run();
    } catch {}
}

var ownerEmailCache = { v: null, at: 0 };
async function ownerEmailFromSettings(env) {
  if (ownerEmailCache.v != null && Date.now() - ownerEmailCache.at < 6e4) return ownerEmailCache.v;
  let id = await adminMemberId(env).catch(() => ""),
    e = id ? await auMemberEmail(env, id).catch(() => "") : "";
  ownerEmailCache = { v: e, at: Date.now() };
  return e;
}
// OWNER_EMAIL 비밀값이 없으면(범용판) 설정에 적힌 관리자 구성원의 주소를 써요.
function envWithOwner(env, ownerMail) {
  if (env.OWNER_EMAIL || !ownerMail) return env;
  return new Proxy(env, { get: (t, k) => (k === "OWNER_EMAIL" ? ownerMail : t[k]) });
}
var _baseFetch = worker_default.fetch,
  _baseScheduled = worker_default.scheduled;
worker_default.fetch = async function (request, env, ctx) {
  let url = new URL(request.url),
    accessMode = String(env.ACCESS_MODE || "") === "1" || (String(env.ACCESS_MODE || "") !== "0" && !!env.OWNER_EMAIL); // 예전 설치(OWNER_EMAIL 있음)는 옮기기 전까지 Access 방식 유지
  try {
    let pub = await authRoutes(request, env, url);
    if (pub) return pub;
    let headers = new Headers(request.headers),
      email = accessMode ? (headers.get("Cf-Access-Authenticated-User-Email") || "").trim().toLowerCase() : "";
    if (!accessMode) headers.delete("Cf-Access-Authenticated-User-Email");
    let sess = email ? null : await auSession(request, env);
    // 예전 방식(Access 이메일)으로 들어온 사람도 로그인·기기 관리를 쓸 수 있게 해요.
    if (email && url.pathname.startsWith("/api/auth/")) {
      await authSchema(env);
      let mem = await env.DB.prepare("SELECT id FROM members WHERE lower(email) = ? ORDER BY sort LIMIT 1")
        .bind(email)
        .first();
      // 예전 관리자(OWNER_EMAIL)는 구성원 표에 이메일이 없을 수 있어요: 관리자 구성원(_owner_member) 또는 첫 구성원으로 봐요
      if (!mem && emailList(env.OWNER_EMAIL)[0] === email) {
        let oid =
          (await auGet(env, "_owner_member")) ||
          (await env.DB.prepare("SELECT id FROM members ORDER BY sort LIMIT 1").first("id"));
        if (oid) mem = { id: oid };
      }
      if (!mem) return authJson({ error: "구성원에 이 이메일이 없어요. 관리자에게 구성원 등록을 부탁하세요." }, 403);
      if (url.pathname === "/api/auth/adopt" && request.method === "POST") {
        let b = await request.json().catch(() => ({})),
          out = { ok: true };
        let isOwner = emailList(env.OWNER_EMAIL)[0] === email;
        // Access 관리자가 처음 옮길 때: 이 사람을 관리자로 적고 복구 코드를 만들어 줘요.
        if (isOwner)
          await env.DB.prepare(
            "UPDATE members SET email = ? WHERE id = ? AND (email = '' OR email LIKE '%@member.local')",
          )
            .bind(email, mem.id)
            .run();
        if (isOwner && !(await adminMemberId(env))) {
          await auPut(env, "_admin_member", mem.id);
          let code = auRecovery();
          await auPut(env, "_recovery_hash", await auHash(auNorm(code)));
          out.recovery = code;
        }
        let s = await auNewSession(env, mem.id, "main", b.label);
        return authJson(out, 200, auSetCookie(s.token, s.days));
      }
      let a = await authApi(request, env, url, { id: "access", member_id: mem.id, kind: "access" });
      if (a) return a;
    }
    if (sess) {
      if (url.pathname.startsWith("/api/auth/")) {
        let a = await authApi(request, env, url, sess);
        if (a) return a;
      }
      email = await auMemberEmail(env, sess.member_id);
      if (!email) return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": auClearCookie() } });
    }
    if (!email) {
      let isApi = url.pathname.startsWith("/api/");
      if (isApi) return authJson({ error: "unauthorized" }, 401);
      // 기기 키로 오는 위젯·앱 요청은 기존 코드가 처리해요.
      if (url.pathname === "/" || url.pathname.endsWith(".html")) {
        await authSchema(env).catch(() => {});
        return welcomePage(!!(await adminMemberId(env).catch(() => "")));
      }
      return _baseFetch.call(this, request, env, ctx);
    }
    let delMail = "";
    if (url.pathname.startsWith("/api/members/") && request.method === "DELETE") {
      let id = url.pathname.split("/").pop();
      if (id === (await adminMemberId(env))) return authJson({ error: "관리자 본인은 삭제할 수 없어요." }, 400);
      delMail =
        (await env.DB.prepare("SELECT email FROM members WHERE id = ?")
          .bind(id)
          .first("email")
          .catch(() => "")) || "";
    }
    headers.set("Cf-Access-Authenticated-User-Email", email);
    let owner = await ownerEmailFromSettings(env);
    if (url.pathname.startsWith("/api/events") && request.method !== "GET") await remindCol(env);
    if (
      url.pathname === "/api/ics" ||
      url.pathname.startsWith("/api/stats/") ||
      url.pathname.startsWith("/api/backup/") ||
      url.pathname.startsWith("/api/restore/") ||
      url.pathname.startsWith("/api/setup/") ||
      url.pathname.startsWith("/api/app/") ||
      url.pathname.startsWith("/api/update/") ||
      url.pathname.startsWith("/api/custom") ||
      url.pathname.startsWith("/api/bugs")
    ) {
      let u = await resolveUser(envWithOwner(env, owner), email);
      if (!u) return authJson({ error: "forbidden" }, 403);
      let x =
        (await backupApi(request, env, url, u)) ||
        (await setupApi(request, env, url, u)) ||
        (await updateApi(request, env, url, u)) ||
        (await customApi(request, env, url, u)) ||
        (await bugsApi(request, env, url, u)) ||
        (await extraApi(request, env, url, u));
      if (x) return x;
    }
    // 내 맞춤 파일 (R2 custom/ — 서버 업데이트가 절대 건드리지 않는 자리)
    if (request.method === "GET" && /^\/custom\/custom\.(js|css)$/.test(url.pathname)) {
      let u = await resolveUser(envWithOwner(env, owner), email).catch(() => null);
      if (!u) return new Response("", { status: 401 });
      let o = await env.MEDIA.get(url.pathname.slice(1));
      if (!o) return new Response("", { status: 404 });
      return new Response(o.body, {
        headers: {
          "content-type": url.pathname.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }
    if (
      (url.pathname === "/api/admin/r2file" && request.method === "PUT") ||
      (url.pathname === "/api/admin/deploy" && request.method === "POST")
    ) {
      let u = await resolveUser(envWithOwner(env, owner), email).catch(() => null);
      if (u && u.admin) await updHook(request, env, url).catch((e) => console.error("upd hook:", e && e.message));
    }
    let req2 = new Request(request, { headers }); // 본문을 넘겨받으므로 위의 추가 API 처리 뒤에 만들어요
    let res = await _baseFetch.call(this, req2, envWithOwner(env, owner), ctx);
    // 안전망: 표·칸이 없어서 난 오류면(새 서버에서 처음 쓰는 기능) 한 번 만들어 두고 다시 해 봐요 — 읽기(GET)만
    if (res.status === 500 && request.method === "GET" && url.pathname.startsWith("/api/")) {
      let body = await res
        .clone()
        .text()
        .catch(() => "");
      if (/no such (column|table)/i.test(body)) {
        await lazyRepair(env, true).catch(() => {});
        res = await _baseFetch.call(this, new Request(request, { headers }), envWithOwner(env, owner), ctx);
      }
    }
    if (url.pathname.startsWith("/api/members/") && request.method === "DELETE" && res.ok)
      await authForgetMember(env, url.pathname.split("/").pop(), delMail).catch(() => {});
    return res;
  } catch (err) {
    return authJson({ error: String((err && err.message) || err) }, 500);
  }
};
worker_default.scheduled = async function (event, env, ctx) {
  let owner = env.OWNER_EMAIL ? "" : await ownerEmailFromSettings(env).catch(() => "");
  if (event.cron === KAKAO_CRON) ctx.waitUntil(statsDaily(env).catch((e) => console.error("stats:", e && e.message)));
  if (event.cron === WATCH_CRON) ctx.waitUntil(remindTick(env).catch((e) => console.error("remind:", e && e.message)));
  if (event.cron === WATCH_CRON)
    ctx.waitUntil(bugNotify(env).catch((e) => console.error("bug notify:", e && e.message)));
  return _baseScheduled.call(this, event, envWithOwner(env, owner), ctx);
};

// ───────── 기능 켜기·끄기 / 탭 보이기 (관리자) ─────────
// settings 표에 feat_이름 = '1' | '0', tabs_hidden = ["trip", ...] 로 저장해요. 모든 가족에게 bootstrap으로 내려가요.
var FEATURE_KEYS = ["kidsnote", "ics", "budget", "samsung", "remind", "stats"];
var TAB_KEYS = ["weekly", "trip", "home", "med", "scrap"];
async function saveFeatures(req, env) {
  let b = await req.json().catch(() => ({})),
    stmts = [];
  for (let k of FEATURE_KEYS)
    if (b[k] != null)
      stmts.push(
        env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").bind(
          "feat_" + k,
          b[k] ? "1" : "0",
        ),
      );
  if (Array.isArray(b.tabs_hidden))
    stmts.push(
      env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('tabs_hidden', ?)").bind(
        JSON.stringify(b.tabs_hidden.filter((t) => TAB_KEYS.includes(t))),
      ),
    );
  if (stmts.length) await env.DB.batch(stmts);
  return json3(await readSettings(env));
}