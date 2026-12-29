// 우리가족 기록장 — 내려받기 Worker (family-log-dl)
// 누구나 받을 수 있는 주소: /FamilyLog.apk · /server.zip · /version.json  (R2의 pub/ 아래 파일)
// 익명 사용 통계 받기: POST /stats/ingest (켠 집만, 하루 한 번)
// 받은 횟수는 날짜·파일별로 세요 (누가 받았는지는 남기지 않아요)
const FILES = {
  "FamilyLog.apk": "application/vnd.android.package-archive",
  "FamilyLog-sms.apk": "application/vnd.android.package-archive",
  "server.zip": "application/zip",
  "version.json": "application/json",
};
const FEATURES = ["kidsnote", "ics", "budget", "samsung", "remind", "stats"];
const TABS = ["weekly", "trip", "home", "med", "scrap"];
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

async function count(env, file) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS dl_counts (day TEXT NOT NULL, file TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, file))").run();
    await env.DB.prepare("INSERT INTO dl_counts (day, file, n) VALUES (?, ?, 1) ON CONFLICT(day, file) DO UPDATE SET n = n + 1").bind(kstDay(), file).run();
  } catch {}
}

async function ingest(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !/^[\w-]{8,40}$/.test(String(b.id || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.day || ""))) return new Response("bad", { status: 400 });
  const n = (v) => Math.max(0, Math.min(999, Math.round(Number(v) || 0)));
  const list = (a, ok) => (Array.isArray(a) ? a.filter((x) => ok.includes(x)) : []).join(",");
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS stats_installs (id TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, ver TEXT NOT NULL DEFAULT '', members INTEGER NOT NULL DEFAULT 0, linked INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 0, features TEXT NOT NULL DEFAULT '', tabs TEXT NOT NULL DEFAULT '')"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS stats_days (day TEXT NOT NULL, id TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, id))"),
  ]);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO stats_installs (id, first_day, last_day, ver, members, linked, active, features, tabs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET last_day = excluded.last_day, ver = excluded.ver, members = excluded.members, linked = excluded.linked, active = excluded.active, features = excluded.features, tabs = excluded.tabs")
      .bind(b.id, b.day, b.day, String(b.ver || "").slice(0, 20), n(b.members), n(b.linked), n(b.active), list(b.features, FEATURES), list(b.tabs, TABS)),
    env.DB.prepare("INSERT OR REPLACE INTO stats_days (day, id, active) VALUES (?, ?, ?)").bind(b.day, b.id, n(b.active)),
  ]);
  return new Response("ok");
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const name = url.pathname.replace(/^\/+/, "");
    if (req.method === "POST" && name === "stats/ingest") return ingest(req, env);
    // 🐞 개발자에게 바로 보내기: 각 집 앱이 보낸 버그 신고를 개발자 서버 DB(bug_reports)에 쌓아요
    if (name === "report" && req.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type" } });
    if (name === "report" && req.method === "POST") return bugReport(req, env);
    // 버전별 서버 보관본: /srv/2026.12.28-d.zip (사흘 지켜본 버전으로 올릴 때 써요)
    if (req.method === "GET" && /^srv\/20\d\d\.\d\d\.\d\d-[a-z]+\.zip$/.test(name)) {
      const o = await env.MEDIA.get("pub/" + name);
      if (!o) return new Response("그 버전 보관본이 없어요", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      ctx.waitUntil(count(env, "server.zip"));
      return new Response(o.body, { headers: { "content-type": "application/zip", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" } });
    }
    if (req.method === "GET" && FILES[name]) {
      const o = await env.MEDIA.get("pub/" + name);
      if (!o) return new Response("아직 올라온 파일이 없어요", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      if (name !== "version.json") ctx.waitUntil(count(env, name));
      return new Response(o.body, {
        headers: {
          "content-type": FILES[name],
          "cache-control": name === "version.json" ? "no-cache" : "public, max-age=300",
          ...(name.endsWith(".apk") ? { "content-disposition": `attachment; filename="${name}"` } : {}),
          "access-control-allow-origin": "*",
        },
      });
    }
    // 사용 설명서: 주소 그대로(/) 또는 /guide 로 열면 설명서가 떠요 (R2 pub/guide.html)
    if (req.method === "GET" && (name === "" || name === "index.html" || name === "guide" || name === "guide.html")) {
      const g = await env.MEDIA.get("pub/guide.html");
      if (g) return new Response(g.body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
    }
    if (req.method === "GET" && (name === "" || name === "index.html"))
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>우리가족 기록장 받기</title><body style="font-family:system-ui,sans-serif;max-width:440px;margin:40px auto;padding:0 20px;line-height:1.6"><h1>우리가족 기록장</h1><p>안드로이드 휴대폰에서 아래 버튼을 눌러 받으세요.</p><p><a href="/FamilyLog.apk" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#2f6fd8;color:#fff;text-decoration:none;font-weight:700">📱 앱 받기 (APK)</a></p></body>', { headers: { "content-type": "text/html; charset=utf-8" } });
    return new Response("Not found", { status: 404 });
  },
};

// ───────── 버그 신고 받기 ─────────
// 내용은 사용자가 화면에서 보고 보낸 글(버전·기종·최근 오류 포함, 이름·기록 없음). 스팸 막기: IP당 하루 5건, 서버당 하루 10건, 전체 하루 300건, 8KB까지.
async function bugReport(req, env) {
  const cors = { "access-control-allow-origin": "*", "content-type": "application/json; charset=utf-8" };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: cors });
  if (!env.DB) return out({ error: "받을 곳이 준비되지 않았어요." }, 503);
  const raw = await req.text();
  if (raw.length > 8192) return out({ error: "글이 너무 길어요(8KB까지)." }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return out({ error: "형식이 올바르지 않아요." }, 400); }
  const s = (v, n) => String(v == null ? "" : v).slice(0, n);
  const text = s(b.text, 2000).trim();
  if (text.length < 5) return out({ error: "무엇이 문제인지 조금 더 적어 주세요." }, 400);
  const server = s(b.server, 120).toLowerCase().replace(/[^a-z0-9.\-:]/g, "");
  const day = kstDay();
  const ipRaw = req.headers.get("cf-connecting-ip") || "";
  const ip = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(day + ipRaw)))).slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS bug_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, day TEXT NOT NULL, server TEXT NOT NULL DEFAULT '', ver TEXT NOT NULL DEFAULT '', app TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, info TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', notified INTEGER NOT NULL DEFAULT 0)").run();
  for (const col of ["kind TEXT NOT NULL DEFAULT 'bug'", "who TEXT NOT NULL DEFAULT ''"]) await env.DB.prepare("ALTER TABLE bug_reports ADD COLUMN " + col).run().catch(() => {});
  const c = await env.DB.prepare("SELECT SUM(CASE WHEN ip = ? THEN 1 ELSE 0 END) AS byip, SUM(CASE WHEN server = ? THEN 1 ELSE 0 END) AS bysv, COUNT(*) AS n FROM bug_reports WHERE day = ?").bind(ip, server, day).first();
  if ((c && c.byip) >= 5 || (c && c.bysv) >= 10 || (c && c.n) >= 300) return out({ error: "오늘은 더 보낼 수 없어요. 내일 다시 보내거나 카톡으로 알려 주세요." }, 429);
  const r = await env.DB.prepare("INSERT INTO bug_reports (at, day, server, ver, app, role, text, info, contact, ip, kind, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(Date.now(), day, server, s(b.ver, 40), s(b.app, 40), s(b.role, 20), text, s(b.info, 4000), s(b.contact, 80), ip, b.kind === "request" ? "request" : "bug", s(b.who, 40)).run();
  return out({ ok: true, id: r.meta && r.meta.last_row_id });
}
