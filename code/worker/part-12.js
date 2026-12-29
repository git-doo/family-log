// worker.js — 조각 12 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: BACKUP_SKIP, BACKUP_SETTING_SKIP, MEDIA_PREFIXES, backupTables, safeTable, backupApi, SECRET_NAMES, keyCheck, setupApi, FAMILY_DL, ghBase, updateApi, bugsTable, bugsApi, bugNotify, CUSTOM_NAMES, customApi, LAZY_V, lazyRepair, UPD_GAP, UPD_WATCH, UPD_HOLD, updState, updSave, updBad, updPending, updHook, updVerify, updRollback, updPlan, SCHEMA_DUMP, BOOT_CHUNK


/*@SMSPARSE-END@*/

// ───────── 전체 내려받기·복원 (관리자) ─────────
// 화면(휴대폰)이 표를 1000줄씩 받아 암호를 걸어 파일로 만들어요. 서버는 표와 사진을 그대로 건네고 받기만 해요.
var BACKUP_SKIP = new Set([
  "auth_sessions",
  "auth_invites",
  "kakao_tokens",
  "api_usage",
  "app_errors",
  "activity",
  "rec_cache",
  "holiday_cache",
  "stats_installs",
  "stats_days",
  "sqlite_sequence",
  "_cf_KV",
  "d1_migrations",
]);
var BACKUP_SETTING_SKIP = new Set([
  "_schema",
  "_recovery_hash",
  "_ics_token",
  "_install_id",
  "_admin_member",
  "_owner_member",
  "_remind_last",
  "_stats_sent",
  "_recover_fail",
  "_sms_last",
]);
var MEDIA_PREFIXES = ["m/", "kn/"];
async function backupTables(env) {
  let rows = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()).results;
  let out = [];
  for (let { name } of rows) {
    if (BACKUP_SKIP.has(name) || name.startsWith("_") || name.startsWith("sqlite_")) continue;
    let n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM "${name}"`)
      .first("n")
      .catch(() => 0);
    out.push({ name, rows: n });
  }
  return out;
}
var safeTable = async (env, name) =>
  /^[a-z_][a-z0-9_]{0,40}$/.test(name) &&
  !BACKUP_SKIP.has(name) &&
  !!(await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").bind(name).first("name"));
async function backupApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method,
    q = url.searchParams;
  if (!p.startsWith("/api/backup/") && !p.startsWith("/api/restore/")) return null;
  if (!user.admin) return json3({ error: "전체 내려받기·복원은 관리자만 할 수 있어요." }, 403);
  if (p === "/api/backup/tables" && m === "GET") return json3({ version: VERSION, tables: await backupTables(env) });
  if (p === "/api/backup/table" && m === "GET") {
    let name = q.get("name") || "",
      off = Math.max(0, Number(q.get("offset")) || 0);
    if (!(await safeTable(env, name))) return json3({ error: "없는 표예요." }, 404);
    let rows = (await env.DB.prepare(`SELECT * FROM "${name}" LIMIT 1000 OFFSET ?`).bind(off).all()).results;
    if (name === "settings") rows = rows.filter((r) => !BACKUP_SETTING_SKIP.has(r.key));
    if (name === "members") rows = rows.map((r) => ({ ...r, dev_key: "" })); // 기기 키는 새로 만들어요
    return json3({ rows, more: rows.length === 1000 || (name === "settings" && off === 0 && false) });
  }
  if (p === "/api/backup/media-list" && m === "GET") {
    let out = [],
      total = 0;
    for (let prefix of MEDIA_PREFIXES) {
      let cursor;
      do {
        let r = await env.MEDIA.list({ prefix, cursor, limit: 1000 });
        for (let o of r.objects) {
          out.push({ key: o.key, size: o.size });
          total += o.size;
        }
        cursor = r.truncated ? r.cursor : undefined;
      } while (cursor && out.length < 50000);
    }
    return json3({ items: out, total });
  }
  if (p === "/api/backup/media" && m === "GET") {
    let key = q.get("key") || "";
    if (!MEDIA_PREFIXES.some((x) => key.startsWith(x)) || key.includes(".."))
      return json3({ error: "잘못된 이름" }, 400);
    let o = await env.MEDIA.get(key);
    if (!o) return json3({ error: "없음" }, 404);
    return new Response(o.body, {
      headers: {
        "content-type": (o.httpMetadata && o.httpMetadata.contentType) || "application/octet-stream",
        "cache-control": "no-store",
      },
    });
  }
  if (p === "/api/restore/table" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      name = String(b.name || "");
    if (!(await safeTable(env, name)))
      return json3({ error: `이 서버에 없는 표라 건너뛰어요: ${name}`, skip: true }, 200);
    let cols = new Set((await env.DB.prepare(`PRAGMA table_info("${name}")`).all()).results.map((c) => c.name));
    let rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [],
      stmts = [];
    for (let r of rows) {
      if (!r || typeof r !== "object") continue;
      if (name === "settings" && BACKUP_SETTING_SKIP.has(r.key)) continue;
      let ks = Object.keys(r).filter((k) => cols.has(k));
      if (!ks.length) continue;
      stmts.push(
        env.DB.prepare(
          `INSERT OR REPLACE INTO "${name}" (${ks.map((k) => `"${k}"`).join(", ")}) VALUES (${ks.map(() => "?").join(", ")})`,
        ).bind(...ks.map((k) => r[k] ?? null)),
      );
    }
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
    return json3({ ok: true, saved: stmts.length });
  }
  if (p === "/api/restore/media" && m === "PUT") {
    let key = q.get("key") || "";
    if (!MEDIA_PREFIXES.some((x) => key.startsWith(x)) || key.includes(".."))
      return json3({ error: "잘못된 이름" }, 400);
    if (q.get("skip") === "1" && (await env.MEDIA.head(key))) return json3({ ok: true, exists: true });
    await env.MEDIA.put(key, req.body, {
      httpMetadata: { contentType: req.headers.get("content-type") || "application/octet-stream" },
    });
    return json3({ ok: true });
  }
  // 복원 뒤 '백업 속 나'로 옮기기: 관리자 자리를 그 구성원으로 바꾸고 지금 기기를 그 사람에게 붙여요
  if (p === "/api/restore/become" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      id = String(b.member_id || "");
    if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?").bind(id).first()))
      return json3({ error: "구성원을 찾을 수 없어요." }, 404);
    let old = await adminMemberId(env);
    if (old && old !== id) {
      await env.DB.prepare("UPDATE auth_sessions SET member_id = ? WHERE member_id = ?").bind(id, old).run();
      if (b.remove_old) await env.DB.prepare("DELETE FROM members WHERE id = ?").bind(old).run();
    }
    await auPut(env, "_admin_member", id);
    await auPut(env, "_owner_member", id);
    ownerEmailCache = { v: null, at: 0 };
    await auMemberEmail(env, id);
    return json3({ ok: true });
  }
  return json3({ error: "없는 주소예요." }, 404);
}

// ───────── 처음 설정 도우미 (관리자): 키 넣기 · 확인 ─────────
// 키는 Cloudflare Worker '비밀값'으로 저장해요(설치할 때 넣어 둔 CF_API_TOKEN으로). 앱 화면이나 기록에는 남지 않아요.
var SECRET_NAMES = {
  GOOGLE_VISION_KEY: "구글 Vision",
  KAKAO_REST_KEY: "카카오 REST",
  KAKAO_CLIENT_SECRET: "카카오 Client Secret",
  TMAP_KEY: "TMAP",
  ODSAY_KEY: "ODsay",
  OPINET_KEY: "오피넷",
  HOLIDAY_API_KEY: "공공데이터 특일",
  VWORLD_KEY: "브이월드",
  MAPTILER_KEY: "MapTiler",
  GSHEET_URL: "구글 시트 주소",
  GSHEET_TOKEN: "구글 시트 토큰",
};
async function keyCheck(env, name) {
  let v = String(env[name] || "");
  if (!v) return { ok: false, why: "없음" };
  try {
    if (name === "GOOGLE_VISION_KEY") {
      let r = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(v)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requests: [] }),
      });
      if (r.status === 200 || r.status === 400) {
        let j = await r.json().catch(() => ({}));
        if (!(j.error && /API key|PERMISSION|billing|disabled/i.test(j.error.message || ""))) return { ok: true };
        return { ok: false, why: (j.error && j.error.message) || `HTTP ${r.status}` };
      }
      let j = await r.json().catch(() => ({}));
      return { ok: false, why: (j.error && j.error.message) || `HTTP ${r.status}` };
    }
    if (name === "KAKAO_REST_KEY") {
      let r = await fetch(
        "https://dapi.kakao.com/v2/local/search/keyword.json?query=" + encodeURIComponent("서울역") + "&size=1",
        { headers: { Authorization: "KakaoAK " + v } },
      );
      if (r.ok) return { ok: true };
      let j = await r.json().catch(() => ({}));
      return { ok: false, why: j.message || j.msg || `HTTP ${r.status}` };
    }
  } catch (e) {
    return { ok: false, why: String((e && e.message) || e) };
  }
  return { ok: true, why: "넣어 둠" };
}
async function setupApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method;
  if (!p.startsWith("/api/setup/")) return null;
  if (!user.admin) return json3({ error: "관리자만 할 수 있어요." }, 403);
  if (p === "/api/setup/status" && m === "GET") {
    let keys = {};
    for (let k of Object.keys(SECRET_NAMES)) keys[k] = !!env[k];
    return json3({
      done: (await auGet(env, "_wizard_done")) === "1",
      canSetSecrets: !!(cfToken(env) && cfAccount(env)),
      keys,
      version: VERSION,
    });
  }
  if (p === "/api/setup/check" && m === "POST") {
    let b = await req.json().catch(() => ({}));
    if (!SECRET_NAMES[b.name]) return json3({ error: "모르는 키예요." }, 400);
    return json3(await keyCheck(env, b.name));
  }
  if (p === "/api/setup/secret" && m === "PUT") {
    let b = await req.json().catch(() => ({})),
      name = String(b.name || ""),
      value = String(b.value || "").trim();
    if (!SECRET_NAMES[name]) return json3({ error: "모르는 키예요." }, 400);
    if (!value || value.length > 4000) return json3({ error: "키 값을 확인해 주세요." }, 400);
    if (!(cfToken(env) && cfAccount(env)))
      return json3(
        {
          error:
            "이 서버에는 Cloudflare 토큰이 없어서 앱에서 키를 넣을 수 없어요. Cloudflare → Workers → 설정 → 변수에서 직접 넣어 주세요.",
        },
        400,
      );
    let script = env.SCRIPT_API || DEPLOY_TARGETS.api.script;
    try {
      await cfApi(env, `/workers/scripts/${script}/secrets`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, text: value, type: "secret_text" }),
      });
    } catch (e) {
      return json3({ error: `키를 저장하지 못했어요: ${e.message}` }, 502);
    }
    return json3({ ok: true, note: "저장했어요. 몇 초 뒤부터 적용돼요." });
  }
  // 위치·건강·문자를 받는 track 서버의 workers.dev 주소가 켜져 있는지 Cloudflare에 물어보고, 꺼져 있으면 켜요
  // (Worker는 같은 계정의 다른 workers.dev 주소를 직접 불러 볼 수 없어서, 접속해 보는 대신 설정을 확인해요)
  if (p === "/api/setup/track" && m === "GET") {
    let track = url.origin.replace(/-api(?=[.-])/, "-track");
    if (!(cfToken(env) && cfAccount(env))) return json3({ ok: true, track, skipped: true });
    let script = env.SCRIPT_TRACK || DEPLOY_TARGETS.track.script;
    try {
      let st = await cfApi(env, `/workers/scripts/${script}/subdomain`);
      if (st && st.enabled === false) {
        await cfApi(env, `/workers/scripts/${script}/subdomain`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ enabled: true, previews_enabled: false }),
        });
        return json3({ ok: true, fixed: true, track });
      }
      return json3({ ok: true, track });
    } catch (e) {
      return json3({ ok: true, track, skipped: true, note: e.message }); // 확인을 못 해도 경고는 띄우지 않아요
    }
  }
  if (p === "/api/setup/done" && m === "POST") {
    await auPut(env, "_wizard_done", "1");
    return json3({ ok: true });
  }
  return json3({ error: "없는 주소예요." }, 404);
}

// ───────── 서버 업데이트: 최신 배포본(다운로드 주소)에서 한 번에 (관리자) ─────────
// 최신 server.zip을 받아 기존 'zip 업데이트'로 올려요. 문제가 생기면 '되돌리기'로 바로 전 버전으로.
var FAMILY_DL = "https://family-log-dl.sw84-doo.workers.dev/";
var ghBase = () =>
  PUBLIC_CFG.releaseBase ||
  `https://github.com/${PUBLIC_CFG.releaseRepo || "git-doo/family-log"}/releases/latest/download/`;
async function updateApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method;
  if (!p.startsWith("/api/update/")) return null;
  // 화면이 제대로 떴다는 신호 / 화면이 안 떠서 되돌리기 — 업데이트 직후 3시간 안에만, 가족 누구 폰이든 돼요
  if (p === "/api/update/ok" && m === "POST") return json3(await updVerify(env));
  if (p === "/api/update/rollback" && m === "POST" && !user.admin) {
    let b = await req
      .clone()
      .json()
      .catch(() => ({}));
    if (!b.auto) return json3({ error: "관리자만 할 수 있어요." }, 403);
    let s = await updState(env);
    if (!updPending(s)) return json3({ ok: false, skip: "지금은 되돌릴 업데이트가 없어요." });
    return json3(await updRollback(env, "auto"));
  }
  if (p === "/api/update/rollback" && m === "POST" && user.admin) {
    let b = await req
      .clone()
      .json()
      .catch(() => ({}));
    if (b.auto) {
      let s = await updState(env);
      if (!updPending(s)) return json3({ ok: false, skip: "지금은 되돌릴 업데이트가 없어요." });
      return json3(await updRollback(env, "auto"));
    }
  }
  if (!user.admin) return json3({ error: "관리자만 할 수 있어요." }, 403);
  // 우리 집 전용 서버(개인판)는 범용판 server.zip으로 덮으면 안 돼요 — Claude가 준 zip으로만 올려요
  if ((p === "/api/update/check" || p === "/api/update/zip") && PERSONAL && PERSONAL.scriptApi) {
    if (p === "/api/update/zip")
      return json3(
        { error: "우리 집 전용 서버라 범용판으로 업데이트하지 않아요. 받은 update zip을 '직접 올리기'로 올려 주세요." },
        403,
      );
    return json3({ current: VERSION, latest: "", personal: true, ready: !!(cfToken(env) && cfAccount(env)) });
  }
  if (p === "/api/update/check" && m === "GET") {
    let r = await fetch(ghBase() + "version.json", {
      headers: { "user-agent": "family-log" },
      cf: { cacheTtl: 600 },
    }).catch(() => null);
    let v = r && r.ok ? await r.json().catch(() => null) : null;
    let plan = updPlan(v, VERSION, await updBad(env), url.searchParams.get("now") === "1");
    return json3({
      current: VERSION,
      ...plan,
      app: (v && v.version) || "",
      notes: (v && v.notes) || "",
      auto: (await auGet(env, "_auto_update")) === "1",
      ready: !!(cfToken(env) && cfAccount(env)),
    });
  }
  // server.zip을 그대로 넘겨줘요(풀기·올리기·배포는 화면/휴대폰 앱이 기존 'zip 업데이트'로 해요 — 서버 CPU 한도 때문)
  // ?v=2026.12.28-d 처럼 버전을 주면 그 버전 보관본(srv/버전.zip)을 받아요 — 사흘 지켜본 버전으로 올리려고
  if (p === "/api/update/zip" && m === "GET") {
    let want = String(url.searchParams.get("v") || "");
    let r = null;
    if (/^20\d\d\.\d\d\.\d\d-[a-z]+$/.test(want))
      r = await fetch(ghBase() + "srv/" + want + ".zip", { headers: { "user-agent": "family-log" } }).catch(() => null);
    if (!r || !r.ok) r = await fetch(ghBase() + "server.zip", { headers: { "user-agent": "family-log" } });
    if (!r.ok) return json3({ error: `server.zip을 받지 못했어요 (HTTP ${r.status})` }, 502);
    return new Response(r.body, { headers: { "content-type": "application/zip", "cache-control": "no-store" } });
  }
  if (p === "/api/update/auto" && m === "PUT") {
    let b = await req.json().catch(() => ({}));
    await auPut(env, "_auto_update", b.on ? "1" : "0");
    return json3({ ok: true, auto: !!b.on });
  }
  if (p === "/api/update/rollback" && m === "POST") {
    let b = await req.json().catch(() => ({}));
    if (b.target === "all") return json3(await updRollback(env, "manual"));
    let target = b.target === "track" ? "track" : "api";
    let script = env["SCRIPT_" + target.toUpperCase()] || DEPLOY_TARGETS[target].script;
    try {
      let vs = await cfApi(env, `/workers/scripts/${script}/versions`);
      let items = (vs && (vs.items || vs)) || [];
      if (!Array.isArray(items) || items.length < 2) return json3({ error: "되돌릴 이전 버전이 없어요." }, 400);
      let prev = items[1];
      await cfApi(env, `/workers/scripts/${script}/deployments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ strategy: "percentage", versions: [{ version_id: prev.id, percentage: 100 }] }),
      });
      return json3({ ok: true, version: prev.id });
    } catch (e) {
      return json3({ error: `되돌리지 못했어요: ${e.message}` }, 502);
    }
  }
  return json3({ error: "없는 주소예요." }, 404);
}

// ───────── 📮 받은 버그 신고 (개발자 서버에서만 — 다른 집 앱의 '🐞 개발자에게 바로 보내기'가 여기로 와요) ─────────
// 내려받기 Worker(family-log-dl)가 같은 DB의 bug_reports에 쌓아요. 표가 없는 서버(일반 집)는 칸이 안 보여요.
async function bugsTable(env) {
  let t = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='bug_reports'").first();
  return !!t;
}
async function bugsApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method;
  if (!p.startsWith("/api/bugs")) return null;
  if (!user.admin) return json3({ error: "관리자만 볼 수 있어요." }, 403);
  if (!(await bugsTable(env))) return json3({ enabled: false, items: [] });
  if (p === "/api/bugs" && m === "GET") {
    let st = url.searchParams.get("status") || "open";
    let q =
      st === "all"
        ? "SELECT * FROM bug_reports ORDER BY id DESC LIMIT 100"
        : "SELECT * FROM bug_reports WHERE status IN ('new','seen') ORDER BY id DESC LIMIT 100";
    let items = (await env.DB.prepare(q).all()).results.map(({ ip, ...r }) => r);
    let c = await env.DB.prepare(
      "SELECT SUM(status='new') AS n, SUM(status IN ('new','seen')) AS open, COUNT(*) AS total FROM bug_reports",
    ).first();
    return json3({
      enabled: true,
      items,
      counts: { new: (c && c.n) || 0, open: (c && c.open) || 0, total: (c && c.total) || 0 },
    });
  }
  let mm = p.match(/^\/api\/bugs\/(\d+)$/);
  if (mm && m === "PUT") {
    let b = await req.json().catch(() => ({}));
    let status = ["new", "seen", "fixed", "closed"].includes(b.status) ? b.status : null;
    if (status)
      await env.DB.prepare("UPDATE bug_reports SET status = ? WHERE id = ?").bind(status, Number(mm[1])).run();
    if (typeof b.note === "string")
      await env.DB.prepare("UPDATE bug_reports SET note = ? WHERE id = ?")
        .bind(b.note.slice(0, 1000), Number(mm[1]))
        .run();
    return json3({ ok: true });
  }
  return json3({ error: "없는 주소예요." }, 404);
}
// 새 신고가 오면 관리자 카톡(나와의 채팅)으로 알려요 — 10분마다, 카톡을 연결한 관리자에게만
async function bugNotify(env) {
  if (!(await bugsTable(env))) return;
  let rows = (
    await env.DB.prepare("SELECT id, server, ver, text FROM bug_reports WHERE notified = 0 ORDER BY id LIMIT 5").all()
  ).results;
  if (!rows.length) return;
  await env.DB.prepare("UPDATE bug_reports SET notified = 1 WHERE id <= ? AND notified = 0")
    .bind(rows[rows.length - 1].id)
    .run();
  let owner = String(env.OWNER_EMAIL || "").toLowerCase();
  if (!owner) {
    let om = await env.DB.prepare(
      "SELECT m.email FROM settings s JOIN members m ON m.id = s.value WHERE s.key = '_owner_member'",
    )
      .first()
      .catch(() => null);
    owner = String((om && om.email) || "").toLowerCase();
  }
  if (!owner) return;
  await kakaoTable(env);
  let tok = (await env.DB.prepare("SELECT * FROM kakao_tokens").all()).results.filter(
    (t) => String(t.email).toLowerCase() === owner,
  );
  if (!tok.length) return;
  let text =
    `🐞 새 버그 신고 ${rows.length}건\n` +
    rows.map((r) => `#${r.id} ${r.server || "?"} (${r.ver || "?"})\n${String(r.text).slice(0, 120)}`).join("\n\n");
  for (let row of tok)
    try {
      await kakaoSend(env, row, text.slice(0, 900), `${row.origin || ""}/?bugs=1`);
    } catch (e) {
      console.error("bug kakao:", e && e.message);
    }
}

// ───────── 내 맞춤 (custom.js · custom.css) ─────────
// 각 집이 자기 Claude와 고친 화면 코드를 두는 자리예요. 서버 업데이트(zip)는 R2 맨 위 파일만 바꾸므로 custom/은 그대로 남아요.
// 켜고 끄기는 settings의 custom_on (밑줄이 없어 화면이 바로 알아요). 맞춤 코드가 계속 오류를 내면 화면이 스스로 꺼요(auto).
var CUSTOM_NAMES = ["custom.js", "custom.css"];
async function customApi(req, env, url, user) {
  let p = url.pathname,
    m = req.method;
  if (!p.startsWith("/api/custom")) return null;
  let setOn = (v) =>
    env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('custom_on', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
      .bind(v)
      .run();
  if (p === "/api/custom" && m === "GET") {
    let files = [];
    for (let n of CUSTOM_NAMES) {
      let h = await env.MEDIA.head("custom/" + n);
      if (h) files.push({ name: n, size: h.size, at: h.uploaded ? new Date(h.uploaded).getTime() : 0 });
    }
    let on = await env.DB.prepare("SELECT value FROM settings WHERE key = 'custom_on'").first();
    let off = await env.DB.prepare("SELECT value FROM settings WHERE key = '_custom_auto_off'").first();
    return json3({ on: !on || on.value !== "0", files, autoOff: off ? JSON.parse(off.value) : null });
  }
  // 맞춤 코드가 계속 오류를 내면 어느 폰에서든 끌 수 있어요 (켜는 건 관리자만)
  if (p === "/api/custom/state" && m === "PUT") {
    let b = await req.json().catch(() => ({}));
    if (!user.admin && !(b.on === false && b.auto)) return json3({ error: "관리자만 할 수 있어요." }, 403);
    await setOn(b.on ? "1" : "0");
    if (b.auto)
      await env.DB.prepare(
        "INSERT INTO settings (key, value) VALUES ('_custom_auto_off', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      )
        .bind(JSON.stringify({ at: Date.now(), why: String(b.why || "").slice(0, 300), by: user.name || "" }))
        .run();
    else await env.DB.prepare("DELETE FROM settings WHERE key = '_custom_auto_off'").run();
    return json3({ ok: true, on: !!b.on });
  }
  if (!user.admin) return json3({ error: "관리자만 할 수 있어요." }, 403);
  if (p === "/api/custom/file") {
    let name = String(url.searchParams.get("name") || "");
    if (!CUSTOM_NAMES.includes(name)) return json3({ error: "custom.js 또는 custom.css만 올릴 수 있어요." }, 400);
    if (m === "PUT") {
      let buf = await req.arrayBuffer();
      if (buf.byteLength > 512 * 1024) return json3({ error: "맞춤 파일은 512KB까지예요." }, 400);
      let old = await env.MEDIA.get("custom/" + name);
      if (old) await env.MEDIA.put("custom/bak-" + name, old.body); // 바로 전 맞춤 한 벌 보관
      await env.MEDIA.put("custom/" + name, buf, {
        httpMetadata: { contentType: name.endsWith(".js") ? "text/javascript" : "text/css" },
      });
      return json3({ ok: true, size: buf.byteLength });
    }
    if (m === "DELETE") {
      let old = await env.MEDIA.get("custom/" + name);
      if (old) await env.MEDIA.put("custom/bak-" + name, old.body);
      await env.MEDIA.delete("custom/" + name);
      return json3({ ok: true });
    }
  }
  if (p === "/api/custom/restore" && m === "POST") {
    let done = [];
    for (let n of CUSTOM_NAMES) {
      let b = await env.MEDIA.get("custom/bak-" + n);
      if (b) {
        await env.MEDIA.put("custom/" + n, b.body);
        done.push(n);
      }
    }
    return json3({ ok: true, files: done });
  }
  return json3({ error: "없는 주소예요." }, 404);
}

// ───────── 쓸 때 만드는 칸 미리 만들기 ─────────
// 일부 기능은 처음 쓸 때 표·칸을 만들어요(여행 추천의 kind 칸 등). 새로 만든 서버는 그 순간이 없어서
// 'no such column' 오류가 날 수 있어요. 화면이 1분마다 부르는 가벼운 주소에서 한 번만 모두 만들어 둬요.
var LAZY_V = "1";
async function lazyRepair(env, force) {
  if (!force && (await auGet(env, "_lazy_v")) === LAZY_V) return false;
  for (let f of [tripSchema2, ledgerSrcSchema, couponUsesCol, remindCol, paySchema, scrapTable, knSchema]) {
    try {
      await f(env);
    } catch (e) {
      console.error("lazy:", f.name, e && e.message);
    }
  }
  await auPut(env, "_lazy_v", LAZY_V);
  return true;
}

// ───────── 업데이트 안전장치 ─────────
// ① 올리기 직전 지금 파일을 R2 bak/에 한 벌 보관해요 (10분 넘게 쉬었다 올리면 '새 업데이트'로 봐요)
// ② 새 화면이 제대로 뜨면(어느 폰이든) '확인됨'으로 표시
// ③ 3시간 안에 화면이 안 뜨면 화면의 감시 스크립트가 되돌리기를 불러요: 보관한 파일을 돌려놓고 Worker도 바로 전 버전으로
// ④ 되돌린 버전은 다시 권하지 않아요 (_upd_bad)
var UPD_GAP = 10 * 60 * 1000,
  UPD_WATCH = 3 * 3600 * 1000,
  UPD_HOLD = 3 * 24 * 3600 * 1000;
async function updState(env) {
  try {
    return JSON.parse((await auGet(env, "_upd")) || "{}") || {};
  } catch {
    return {};
  }
}
async function updSave(env, s) {
  await auPut(env, "_upd", JSON.stringify(s));
}
async function updBad(env) {
  try {
    return JSON.parse((await auGet(env, "_upd_bad")) || "[]") || [];
  } catch {
    return [];
  }
}
var updPending = (s) => !!(s && s.burst && !s.verified && !s.rolledBack && Date.now() - (s.last || 0) < UPD_WATCH);
async function updHook(req, env, url) {
  let now = Date.now(),
    s = await updState(env);
  if (!s.last || now - s.last > UPD_GAP || s.rolledBack)
    s = { burst: now, from: VERSION, files: [], added: [], deployed: {}, verified: false };
  s.last = now;
  s.files = s.files || [];
  s.added = s.added || [];
  s.deployed = s.deployed || {};
  if (url.pathname === "/api/admin/r2file") {
    let name = String(url.searchParams.get("name") || "");
    if (/^[\w.-]{1,80}$/.test(name) && !s.files.includes(name) && !s.added.includes(name)) {
      let idx = await staticIndex(env).catch(() => null);
      let key = (idx && idx.get && (idx.get(name) || {}).key) || name;
      let old = await env.MEDIA.get(key);
      if (old) {
        await env.MEDIA.put("bak/" + name, old.body, {
          httpMetadata: old.httpMetadata,
          customMetadata: { burst: String(s.burst) },
        });
        s.files.push(name);
      } else s.added.push(name);
    }
  } else {
    let b = await req
      .clone()
      .json()
      .catch(() => ({}));
    s.deployed[b.target === "track" ? "track" : "api"] = now;
  }
  await updSave(env, s);
}
async function updVerify(env) {
  let s = await updState(env);
  if (!updPending(s)) return { ok: true, skip: true };
  if (Date.now() - (s.last || 0) < 15000) return { ok: true, early: true }; // 올리는 도중에 연 화면은 치지 않아요
  if (s.deployed && s.deployed.api && VERSION === s.from) return { ok: true, old: true }; // 아직 옛 서버
  s.verified = Date.now();
  await updSave(env, s);
  return { ok: true, verified: true };
}
async function updRollback(env, why) {
  let s = await updState(env),
    done = [],
    errs = [];
  if (!s.burst) return { ok: false, error: "되돌릴 업데이트 기록이 없어요." };
  for (let name of s.files || []) {
    try {
      let o = await env.MEDIA.get("bak/" + name);
      if (!o || (o.customMetadata && o.customMetadata.burst !== String(s.burst))) continue;
      await env.MEDIA.put(name, o.body, { httpMetadata: o.httpMetadata });
      done.push(name);
    } catch (e) {
      errs.push(name + ": " + e.message);
    }
  }
  try {
    staticCache.map = null;
    staticCache.at = 0;
  } catch {}
  let workers = {};
  for (let target of ["api", "track"]) {
    if (!(s.deployed && s.deployed[target])) continue;
    let script = env["SCRIPT_" + target.toUpperCase()] || DEPLOY_TARGETS[target].script;
    try {
      let vs = await cfApi(env, `/workers/scripts/${script}/versions`);
      let items = (vs && (vs.items || vs)) || [];
      if (!Array.isArray(items) || items.length < 2) throw new Error("이전 버전이 없어요");
      await cfApi(env, `/workers/scripts/${script}/deployments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ strategy: "percentage", versions: [{ version_id: items[1].id, percentage: 100 }] }),
      });
      workers[target] = items[1].id;
    } catch (e) {
      errs.push(target + ": " + e.message);
    }
  }
  // 되돌린 새 버전은 다시 권하지 않아요
  if (s.deployed && s.deployed.api && s.from && VERSION !== s.from) {
    let bad = await updBad(env);
    if (!bad.includes(VERSION)) bad.push(VERSION);
    await auPut(env, "_upd_bad", JSON.stringify(bad.slice(-20))).catch(() => {});
  }
  s.rolledBack = Date.now();
  s.why = why;
  await updSave(env, s);
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('_upd_rb_note', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify({ at: Date.now(), from: VERSION, to: s.from, why, files: done.length, errs }))
    .run()
    .catch(() => {});
  return { ok: !errs.length, files: done, workers, to: s.from, errs };
}
// 어느 버전으로 올릴지: 지금보다 새 버전 중 '나온 지 사흘 넘은' 가장 새 버전 (되돌린 적 있는 버전은 빼요)
// now=true(설정의 '기다리지 않고 지금')면 가장 새 버전
function updPlan(v, current, bad, now) {
  let rel =
    v && Array.isArray(v.releases)
      ? v.releases.filter((r) => r && r.v)
      : v && v.server
        ? [{ v: v.server, at: 0, items: [] }]
        : [];
  let newer = rel.filter((r) => r.v > current && !bad.includes(r.v)).sort((a, b) => (a.v < b.v ? 1 : -1));
  let newest = newer[0] ? newer[0].v : "";
  let ripe = newer.filter((r) => !r.at || r.urgent || Date.now() - r.at >= UPD_HOLD); // urgent: 오류 고침은 바로 권해요
  let latest = now ? newest : ripe[0] ? ripe[0].v : "";
  let waitFor = newer.find((r) => r.at && !r.urgent && Date.now() - r.at < UPD_HOLD);
  return {
    latest,
    newest,
    waitUntil: !latest && waitFor ? waitFor.at + UPD_HOLD : 0,
    changes: newer
      .filter((r) => latest && r.v <= latest)
      .map((r) => ({ v: r.v, at: r.at || 0, title: r.title || "", items: Array.isArray(r.items) ? r.items : [] })),
    pending: newer
      .filter((r) => !latest || r.v > latest)
      .map((r) => ({ v: r.v, at: r.at || 0, title: r.title || "", items: Array.isArray(r.items) ? r.items : [] })),
  };
}

// ───────── 새 서버 데이터베이스 한 번에 준비하기 ─────────
// 예전 방식(차례로 44단계 고치기)은 처음 한 번에 쿼리가 190번 넘게 필요해서, 무료 플랜 한도(요청 1번에 50번)에 걸려요.
// 그래서 완성된 표 모양(SCHEMA_DUMP)을 30개씩 나눠, 관리자 등록 화면이 몇 번에 걸쳐 만들게 해요.
var SCHEMA_DUMP = [
  "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,\n      kind TEXT NOT NULL DEFAULT 'credit', sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')), split INTEGER NOT NULL DEFAULT 0, owner TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (datetime('now')),\n      email TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS app_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, email TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', msg TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', page TEXT NOT NULL DEFAULT '',\n      ua TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS auth_invites (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', created_by TEXT NOT NULL DEFAULT '', expires_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, last_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL,\n    sort INTEGER NOT NULL DEFAULT 0, UNIQUE (type, name))",
  "CREATE TABLE IF NOT EXISTS coupons (id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL DEFAULT 0,\n      memo TEXT NOT NULL DEFAULT '', expires TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', thumb TEXT NOT NULL DEFAULT '',\n      used INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS dev_seen (who TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, kind))",
  "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      cal TEXT NOT NULL DEFAULT 'solar', date TEXT NOT NULL, leap INTEGER NOT NULL DEFAULT 0, end_date TEXT NOT NULL DEFAULT '',\n      time TEXT NOT NULL DEFAULT '', end_time TEXT NOT NULL DEFAULT '', repeat_rule TEXT NOT NULL DEFAULT 'none',\n      members TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), photos TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS \"health_body\" (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (who, tst, kind))",
  "CREATE TABLE IF NOT EXISTS health_day (who TEXT NOT NULL, date TEXT NOT NULL, steps INTEGER, hr_avg INTEGER, hr_min INTEGER, hr_n INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS health_fix (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, steps INTEGER, PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS health_hr (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, bpm REAL NOT NULL, PRIMARY KEY (who, tst))",
  "CREATE TABLE IF NOT EXISTS \"health_sleep\" (who TEXT NOT NULL DEFAULT '', end_tst INTEGER NOT NULL, start_tst INTEGER NOT NULL,\n    asleep_min INTEGER NOT NULL DEFAULT 0, stages TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (who, end_tst))",
  "CREATE TABLE IF NOT EXISTS \"health_steps\" (who TEXT NOT NULL DEFAULT '', start_tst INTEGER NOT NULL, end_tst INTEGER NOT NULL, count INTEGER NOT NULL,\n    PRIMARY KEY (who, start_tst, end_tst))",
  "CREATE TABLE IF NOT EXISTS holiday_cache (year INTEGER PRIMARY KEY, items TEXT NOT NULL, fetched_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS kakao_tokens (email TEXT PRIMARY KEY, access_token TEXT, access_exp INTEGER, refresh_token TEXT, refresh_exp INTEGER,\n  origin TEXT, sent_ym TEXT NOT NULL DEFAULT '', last_error TEXT NOT NULL DEFAULT '', updated_at INTEGER, kinds TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS kn_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, child_id TEXT NOT NULL DEFAULT '', child_name TEXT NOT NULL DEFAULT '',\n    member TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '',\n    class_name TEXT NOT NULL DEFAULT '', images TEXT NOT NULL DEFAULT '[]', video INTEGER NOT NULL DEFAULT 0, n_img INTEGER NOT NULL DEFAULT 0,\n    done INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), comments TEXT NOT NULL DEFAULT '', comments_at INTEGER NOT NULL DEFAULT 0, cm_new_at INTEGER NOT NULL DEFAULT 0, seen_at INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, date TEXT NOT NULL,\n      type TEXT NOT NULL CHECK (type IN ('income', 'expense')), method TEXT NOT NULL CHECK (method IN ('카드', '계좌이체', '현금')),\n      category TEXT NOT NULL DEFAULT '기타', account TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL CHECK (amount >= 0), created_at TEXT NOT NULL DEFAULT (datetime('now')), title TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', repeat_id TEXT, updated_at TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', appr_time TEXT, inst TEXT, inst_months INTEGER, points INTEGER, pay_date TEXT, src TEXT NOT NULL DEFAULT '', appr TEXT NOT NULL DEFAULT '', orig_amount INTEGER, canceled INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS ledger_repeat (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL, method TEXT NOT NULL, account TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', day INTEGER NOT NULL, start_month TEXT NOT NULL, end_month TEXT NOT NULL DEFAULT '',\n      generated_until TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), scope TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS med_claims (id TEXT PRIMARY KEY, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL,\n      kind TEXT NOT NULL CHECK (kind IN ('image', 'video', 'thumb')), parent_id TEXT, r2_key TEXT NOT NULL UNIQUE,\n      name TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT 'application/octet-stream', size INTEGER NOT NULL DEFAULT 0,\n      taken_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '🙂',\n      color TEXT NOT NULL DEFAULT '#6b7280', email TEXT NOT NULL DEFAULT '', birth TEXT NOT NULL DEFAULT '',\n      sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')), perm_ledger INTEGER NOT NULL DEFAULT 0, perm_route INTEGER NOT NULL DEFAULT 0, perm_edit INTEGER NOT NULL DEFAULT 0, perm_health INTEGER NOT NULL DEFAULT 0, dev_key TEXT NOT NULL DEFAULT '', perm_family INTEGER NOT NULL DEFAULT 0, perm_sub INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS pay_docs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS plan_items (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, date TEXT NOT NULL,\n      start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, title TEXT NOT NULL, place TEXT NOT NULL DEFAULT '',\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')),\n      updated_at TEXT NOT NULL DEFAULT (datetime('now')), place_info TEXT NOT NULL DEFAULT '{}')",
  "CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, title TEXT NOT NULL, country TEXT NOT NULL DEFAULT '',\n      city TEXT NOT NULL DEFAULT '', start_date TEXT NOT NULL, end_date TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), start_hour INTEGER NOT NULL DEFAULT 9, end_hour INTEGER NOT NULL DEFAULT 18, lat REAL, lng REAL)",
  "CREATE TABLE IF NOT EXISTS rec_cache (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, ver TEXT NOT NULL, sleep_start INTEGER, sleep_end INTEGER,\n      sleep_src TEXT NOT NULL DEFAULT '', work_in INTEGER, work_out INTEGER, PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS rec_cfg (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS rec_days (date TEXT PRIMARY KEY, sleep_start INTEGER, sleep_end INTEGER,\n      work_in INTEGER, work_out INTEGER, off INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), leave_h INTEGER NOT NULL DEFAULT 0, leave_note TEXT NOT NULL DEFAULT '', extra_min INTEGER NOT NULL DEFAULT 0, work_clear INTEGER NOT NULL DEFAULT 0, work_min INTEGER, edge_skip INTEGER NOT NULL DEFAULT 0, to_min INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS rec_months (ym TEXT PRIMARY KEY, wage INTEGER, required_h REAL, max_h REAL, ot_h REAL, ot_pay INTEGER,\n    updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS rec_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, kind TEXT NOT NULL, who TEXT NOT NULL DEFAULT '',\n      UNIQUE (tst, kind))",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sms_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, bank TEXT NOT NULL,\n      kind TEXT NOT NULL, amount INTEGER NOT NULL, merchant TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '',\n      balance INTEGER, tx_at TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (bank, account, tx_at, amount, kind))",
  "CREATE TABLE IF NOT EXISTS tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, day TEXT NOT NULL,\n      lat REAL NOT NULL, lng REAL NOT NULL, acc INTEGER, vel INTEGER, batt INTEGER, tid TEXT NOT NULL DEFAULT '',\n      trigger TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', UNIQUE (tst, tid))",
  "CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, dt TEXT NOT NULL, name TEXT NOT NULL, lat REAL, lng REAL,\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')), who TEXT NOT NULL DEFAULT '', region TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', place_ref TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS weekly (id TEXT PRIMARY KEY, member TEXT NOT NULL,\n      dow INTEGER NOT NULL CHECK (dow BETWEEN 0 AND 6), start_h INTEGER NOT NULL CHECK (start_h BETWEEN 0 AND 23),\n      end_h INTEGER NOT NULL CHECK (end_h BETWEEN 1 AND 24), title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), start_min INTEGER NOT NULL DEFAULT -1, end_min INTEGER NOT NULL DEFAULT -1)",
  "CREATE INDEX IF NOT EXISTS auth_sessions_member ON auth_sessions(member_id)",
  "CREATE INDEX IF NOT EXISTS idx_activity_email ON activity (email, at)",
  "CREATE INDEX IF NOT EXISTS idx_app_errors_at ON app_errors (at)",
  "CREATE INDEX IF NOT EXISTS idx_events_date ON events(date)",
  "CREATE INDEX IF NOT EXISTS idx_health_sleep_who ON health_sleep (who, start_tst)",
  "CREATE INDEX IF NOT EXISTS idx_kn_date ON kn_items (date)",
  "CREATE INDEX IF NOT EXISTS idx_kn_pending ON kn_items (date) WHERE done < n_img",
  "CREATE INDEX IF NOT EXISTS idx_ledger_appr ON ledger (appr)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger(date)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_repeat ON ledger(repeat_id)",
  "CREATE INDEX IF NOT EXISTS idx_media_parent ON media(parent_id)",
  "CREATE INDEX IF NOT EXISTS idx_media_trip ON media(trip_id)",
  "CREATE INDEX IF NOT EXISTS idx_pay_kind ON pay_docs (kind, key)",
  "CREATE INDEX IF NOT EXISTS idx_plan_items_plan ON plan_items (plan_id, date, start_min)",
  "CREATE INDEX IF NOT EXISTS idx_rec_signals ON rec_signals (tst)",
  "CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_inbox (status, tx_at)",
  "CREATE INDEX IF NOT EXISTS idx_tracks_day ON tracks (day, tst)",
  "CREATE INDEX IF NOT EXISTS idx_tracks_who ON tracks (who, tst)",
  "CREATE INDEX IF NOT EXISTS idx_trips_dt ON trips(dt)",
  "CREATE INDEX IF NOT EXISTS idx_weekly_member ON weekly (member, dow, start_h)",
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-0\', \'expense\', \'식비\', 1)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-1\', \'expense\', \'카페\', 2)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-2\', \'expense\', \'이자\', 3)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-3\', \'expense\', \'생활비\', 4)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-4\', \'expense\', \'보험\', 5)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-5\', \'expense\', \'교육\', 6)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-6\', \'expense\', \'공과금\', 7)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-7\', \'expense\', \'회비\', 8)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-8\', \'expense\', \'통신\', 9)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-9\', \'expense\', \'경조사\', 10)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-10\', \'expense\', \'주유\', 11)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-11\', \'expense\', \'문화\', 12)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-12\', \'expense\', \'여행\', 13)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-13\', \'expense\', \'쇼핑\', 14)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-14\', \'expense\', \'미용\', 15)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-15\', \'expense\', \'건강\', 16)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-16\', \'expense\', \'용돈\', 17)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-17\', \'expense\', \'선물\', 18)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-0\', \'income\', \'월급\', 1)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-1\', \'income\', \'지원금\', 2)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-2\', \'income\', \'정산\', 3)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-3\', \'income\', \'용돈\', 4)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-4\', \'income\', \'보험\', 5)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-5\', \'income\', \'보너스\', 6)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-6\', \'income\', \'적금\', 7)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-7\', \'income\', \'학자금\', 8)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-8\', \'income\', \'강사료\', 9)',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'card_cycle_start\', \'14\')',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'_owner_member\', \'\')',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'_pay_rates\', \'{"2026":{"hi_amt":611510,"hi2_amt":171210}}\')',
  "INSERT OR REPLACE INTO settings (key, value) VALUES ('_schema', '44')",
];
var BOOT_CHUNK = 30;