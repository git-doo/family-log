// worker.js — 조각 5 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: staticIndex, PRELOAD, serveIndex, shortHash, newestUpload, route, deleteRow, accessSession, bootstrap, SETTING_RULES, readSettings, saveSettings, listEvents, saveEvent, eventPhotos, listWeekly, sheetCell, SHEET_PARTS, SH_LBL, SH_PAY, SH_PAYTYPE, shKst, shHm, shFlat, shTab


async function staticIndex(env) {
  return staticCache.map && Date.now() - staticCache.at < 3e4
    ? staticCache.map
    : (staticCache.job ||
        (staticCache.job = (async () => {
          let map = new Map(),
            cursor;
          for (let i = 0; i < 5; i++) {
            let r = await env.MEDIA.list({ delimiter: "/", limit: 1e3, cursor });
            for (let o of r.objects) {
              let m = o.key.match(STATIC_MOD);
              if (!m) continue;
              let name = m[1] + m[2],
                cur = map.get(name);
              (!cur || new Date(o.uploaded) > new Date(cur.uploaded)) &&
                map.set(name, { key: o.key, etag: String(o.etag || "").replace(/"/g, ""), uploaded: o.uploaded });
            }
            if (!r.truncated) break;
            cursor = r.cursor;
          }
          return ((staticCache = { at: Date.now(), map, job: null }), map);
        })().catch((err) => ((staticCache.job = null), console.error("staticIndex:", err && err.message), new Map()))),
      staticCache.job);
}
var PRELOAD = [
  "core.js",
  "schedule.js",
  "ledger.js",
  "pasteparse.js",
  "bankparse.js",
  "places.js",
  "map.js",
  "weather.js",
  "emoji.js",
  "paste.js",
  "record.js",
  "reccalc.js",
  "recstats.js",
  "workstats.js",
  "worksum.js",
  "popups.js",
];
async function serveIndex(request, env, realKey, idx) {
  let obj = await env.MEDIA.get(realKey);
  if (!obj)
    return new Response("R2 버킷에 index.html 파일이 없습니다.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  let ver = (name) => {
      let x = idx.get(name);
      return x ? (x.etag || "").slice(0, 12) || String(Date.parse(x.uploaded) || "") : "";
    },
    imports = {};
  for (let [name] of idx)
    name.endsWith(".js") &&
      !/^(track-)?worker/.test(name) &&
      ver(name) &&
      (imports["/".concat(name)] = "/".concat(name, "?v=").concat(ver(name)));
  let splash = ver("splash.webp") ? "/splash.webp?v=".concat(ver("splash.webp")) : "",
    splashList = [];
  try {
    splashList = JSON.parse(
      (await env.DB.prepare("SELECT value FROM settings WHERE key = 'splash_imgs'").first("value")) || "[]",
    )
      .filter((x) => /^[\w-]{6,64}$/.test(x))
      .map((x) => "/api/media/".concat(x));
  } catch {}
  let tag = '"i'
      .concat((obj.etag || "").slice(0, 12), "-")
      .concat(await shortHash(JSON.stringify(imports) + splash + splashList.join(",")), '"'),
    headers = new Headers({
      "content-type": STATIC_TYPES.html,
      "cache-control": "no-cache",
      etag: tag,
      "x-access-session": JSON.stringify(accessSession(request) || {}),
    });
  if ((request.headers.get("if-none-match") || "") === tag) return new Response(null, { status: 304, headers });
  let head = [
      '<script type="importmap">'.concat(JSON.stringify({ imports }), "<\/script>"),
      ...PRELOAD.filter((n) => imports["/".concat(n)]).map((n) =>
        '<link rel="modulepreload" href="'.concat(imports["/".concat(n)], '">'),
      ),
      "<script>window.__boot=fetch('/api/bootstrap',{redirect:'manual',credentials:'same-origin'}).catch(function(){return null});<\/script>",
      ...(splashList.length ? ["<script>window.__splashList=".concat(JSON.stringify(splashList), ";<\/script>")] : []),
      ...(splash
        ? [
            splashList.length ? "" : '<link rel="preload" as="image" href="'.concat(splash, '" fetchpriority="high">'),
            "<script>window.__splash=".concat(JSON.stringify(splash), ";<\/script>"),
          ]
        : []),
    ].join("\n"),
    html = await obj.text();
  return (
    (html = html.includes("</head>") ? html.replace("</head>", "".concat(head, "\n</head>")) : head + html),
    new Response(request.method === "HEAD" ? null : html, { headers })
  );
}
async function shortHash(s) {
  let d = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(d)]
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
async function newestUpload(env, key) {
  let dot = key.lastIndexOf("."),
    base = key.slice(0, dot),
    ext = key.slice(dot),
    reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    re = new RegExp("^".concat(reEsc(base), "(?:\\s?\\(\\d+\\)|[-_]\\d+)?").concat(reEsc(ext), "$")),
    found = (await env.MEDIA.list({ prefix: base, limit: 100 })).objects.filter((o) => re.test(o.key));
  return found.length ? (found.sort((a, b) => new Date(b.uploaded) - new Date(a.uploaded)), found[0].key) : null;
}
async function route(req, env, url, user) {
  let p = url.pathname,
    m = req.method,
    q = url.searchParams,
    r;
  if (p === "/api/devkey" && m === "POST") return makeDevKey(req, env, user);
  if (p === "/api/errlog" && m === "POST") {
    let b = await req.json().catch(() => ({}));
    return (
      await logError(env, {
        email: user.email,
        who: user.who,
        kind: b.kind || "app",
        msg: b.msg,
        detail: b.detail,
        page: b.page,
        ua: req.headers.get("user-agent") || "",
      }),
      json3({ ok: !0 })
    );
  }
  if (p === "/api/alerts" && m === "GET") return user.admin ? json3(await alertList(env)) : deny("볼");
  if (p === "/api/alerts/seen" && m === "POST")
    return user.admin
      ? (await env.DB.prepare("UPDATE app_errors SET seen = 1 WHERE seen = 0").run(), json3({ ok: !0 }))
      : deny("바꿀");
  if (p === "/api/health/fix" && m === "PUT") {
    if (!user.who) return fail3("구성원에 연결된 로그인만 고칠 수 있어요.");
    let b = await req.json().catch(() => ({}));
    if (!isDate(b.date)) return fail3("날짜를 확인해 주세요.");
    let v = b.steps === null || b.steps === "" || b.steps === void 0 ? null : Math.round(Number(b.steps));
    return v !== null && !(v >= 0 && v < 2e5)
      ? fail3("걸음 수를 확인해 주세요.")
      : (v === null
          ? await env.DB.prepare("DELETE FROM health_fix WHERE who = ? AND date = ?").bind(user.who, b.date).run()
          : await env.DB.prepare("INSERT OR REPLACE INTO health_fix (who, date, steps) VALUES (?, ?, ?)")
              .bind(user.who, b.date, v)
              .run(),
        json3({ ok: !0 }));
  }
  if (p === "/api/health/import" && m === "POST") return importHealth(req, env, user);
  if (p === "/api/records/debug" && m === "GET") return user.admin ? recDebug(env, q, user) : deny("볼");
  if (p === "/api/health/sample" && m === "GET") {
    if (!user.admin) return deny("볼");
    let v = await env.DB.prepare("SELECT value FROM settings WHERE key = '_hc_sample'").first("value");
    return new Response(v || '{"none":"아직 받은 자료가 없어요. HC Webhook에서 지금 동기화를 눌러 주세요."}', {
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }
  if (m !== "GET" && m !== "HEAD" && !user.perms.edit) return deny("등록·수정·삭제할");
  if (/^\/api\/scraps(\/|$)/.test(p)) return scrapRoute(req, env, user, p, m);
  if (/^\/api\/(ledger|accounts|sms|categories|coupons|med|vision)(\/|$)/.test(p) && !user.perms.ledger)
    return deny("가계부를 볼");
  if (p === "/api/vision" && m === "GET") return visionStatus(env);
  if (p === "/api/vision" && m === "POST") return visionRead(req, env);
  if (p.startsWith("/api/coupons")) await couponUsesCol(env);
  if (p === "/api/coupons" && m === "GET")
    return json3((await env.DB.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all()).results);
  if (p === "/api/coupons" && m === "POST") return saveCoupon(req, env, user, null);
  if ((r = p.match(/^\/api\/coupons\/([\w-]+)$/))) {
    if (m === "PUT") return saveCoupon(req, env, user, r[1]);
    if (m === "DELETE") return deleteOwned(env, "coupons", r[1]);
  }
  if (p === "/api/med" && m === "GET") {
    let rows = (await env.DB.prepare("SELECT * FROM med_claims ORDER BY date DESC, created_at DESC").all()).results;
    return json3(
      rows.map((x) => ({ ...objJson(x.data), id: x.id, created_at: x.created_at, updated_at: x.updated_at })),
    );
  }
  if (p === "/api/med" && m === "POST") return saveMed(req, env, user, null);
  if ((r = p.match(/^\/api\/med\/([\w-]+)$/))) {
    if (m === "PUT") return saveMed(req, env, user, r[1]);
    if (m === "DELETE") return deleteOwned(env, "med_claims", r[1]);
  }
  if (p === "/api/bootstrap" && m === "GET") return bootstrap(env, user, req);
  if (p === "/api/holidays" && m === "GET") return holidays(env, Number(q.get("year")));
  if (p === "/api/features" && m === "PUT") return user.admin ? saveFeatures(req, env) : deny("기능 설정을 바꿀");
  if (p === "/api/settings" && m === "PUT") return user.perms.ledger ? saveSettings(req, env) : deny("설정을 바꿀");
  if (p === "/api/events") {
    if (m === "GET") return listEvents(env);
    if (m === "POST") return saveEvent(req, env, user.email, null);
  }
  if ((r = p.match(/^\/api\/events\/([\w-]+)$/))) {
    if (m === "PUT") return saveEvent(req, env, user.email, r[1]);
    if (m === "DELETE") {
      let old = await env.DB.prepare("SELECT photos FROM events WHERE id = ?")
        .bind(r[1])
        .first("photos")
        .catch(() => "");
      for (let x of eventPhotos(old)) await deleteMedia(env, x.id).catch(() => {});
      return deleteRow(env, "events", r[1]);
    }
  }
  if (p === "/api/weekly") {
    if (m === "GET") return listWeekly(env);
    if (m === "POST") return saveWeekly(req, env, user.email, null);
  }
  if ((r = p.match(/^\/api\/weekly\/([\w-]+)$/))) {
    if (m === "PUT") return saveWeekly(req, env, user.email, r[1]);
    if (m === "DELETE") return deleteRow(env, "weekly", r[1]);
  }
  if (p === "/api/members") {
    if (m === "GET") return listMembers(env, user);
    if (m === "POST") return user.admin || user.sub ? saveMember(req, env, null, user) : deny("구성원을 바꿀");
  }
  if ((r = p.match(/^\/api\/members\/([\w-]+)$/))) {
    if (!user.admin && !(user.sub && m === "PUT")) return deny("구성원을 바꿀");
    if (m === "PUT") return saveMember(req, env, r[1], user);
    if (m === "DELETE") return deleteMember(env, r[1]);
  }
  if (p === "/api/accounts/order" && m === "PUT") return saveOrder(req, env, "accounts");
  if (p === "/api/categories/order" && m === "PUT") return saveOrder(req, env, "categories");
  if (p === "/api/categories") {
    if (m === "GET") return listCategories(env);
    if (m === "POST") return saveCategory(req, env, null);
  }
  if ((r = p.match(/^\/api\/categories\/([\w-]+)$/))) {
    if (m === "PUT") return saveCategory(req, env, r[1]);
    if (m === "DELETE") return deleteRow(env, "categories", r[1]);
  }
  if (p === "/api/accounts") {
    if (m === "GET") return listAccounts(env);
    if (m === "POST") return saveAccount(req, env, null);
  }
  if ((r = p.match(/^\/api\/accounts\/([\w-]+)$/))) {
    if (m === "PUT") return saveAccount(req, env, r[1]);
    if (m === "DELETE") return deleteRow(env, "accounts", r[1]);
  }
  if (p === "/api/search" && m === "GET") return searchAll(env, q, user);
  if (p.startsWith("/api/kakao")) return kakaoRoute(req, env, url, user, p, m);
  if (p.startsWith("/api/watch")) return fail3("키즈워치 연결 기능은 없어졌어요.", 410);
  if (p === "/api/kidsnote" || p.startsWith("/api/kidsnote/")) return kidsnoteRoute(req, env, url, user, p, m);
  if (p === "/api/mail" && m === "POST") return mailRoute(req, env, user);
  if (p === "/api/car" || p.startsWith("/api/car/")) return carLogRoute(req, env, user, p, m);
  if (p === "/api/pay" || p.startsWith("/api/pay/")) return payRoute(req, env, url, user, p, m);
  if (p === "/api/visits") {
    if (m === "GET") return listVisits(env, q.get("from"), q.get("to"));
    if (m === "POST") return saveVisit(req, env, null);
  }
  if ((r = p.match(/^\/api\/visits\/([\w-]+)$/))) {
    if (m === "GET") return getVisit(env, r[1]);
    if (m === "PUT") return saveVisit(req, env, r[1]);
    if (m === "DELETE") return deleteVisit(env, r[1]);
  }
  if (p === "/api/ledger/bulk" && m === "POST") return bulkLedger(req, env);
  if (p === "/api/ledger/card-apply" && m === "POST") return cardApply(req, env);
  if (p === "/api/ledger/catmap" && m === "GET") return ledgerCatMap(env);
  if (p === "/api/ledger") {
    if (m === "GET") return listLedger(env, q);
    if (m === "POST") return createLedger(req, env);
  }
  if ((r = p.match(/^\/api\/ledger\/([\w-]+)\/scope$/)) && m === "PUT") {
    let sc = (await req.json().catch(() => ({}))).scope === "company" ? "company" : "personal",
      res = await env.DB.prepare("UPDATE ledger SET scope = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(sc, r[1])
        .run();
    return !res.meta || !res.meta.changes
      ? fail3("가계부 항목을 찾을 수 없습니다.", 404)
      : json3({ id: r[1], scope: sc });
  }
  if ((r = p.match(/^\/api\/ledger\/([\w-]+)$/))) {
    if (m === "PUT") return updateLedger(req, env, r[1]);
    if (m === "DELETE") return deleteLedger(env, r[1], q.get("scope"));
  }
  if ((r = p.match(/^\/api\/tiles\/(vworld|maptiler)\/(\d+)\/(\d+)\/(\d+)$/)) && m === "GET")
    return tileProxy(env, r[1], r[2], r[3], r[4]);
  if (p === "/api/track" && m === "GET") {
    if (!user.perms.route) return deny("동선을 볼");
    let asked = String(q.get("who") || "");
    if (asked && asked !== user.who && !(await canSeeTrack(env, user, asked))) return deny("이 가족의 동선을 볼");
    let res = await trackDay(env, q.get("day"), asked || user.who);
    if (!q.get("last") || !res.ok) return res;
    let body = await res.json(),
      lastRow = await env.DB.prepare(
        "SELECT tst AS t, lat, lng, batt, trigger FROM tracks WHERE who = ? AND tst >= ? ORDER BY tst DESC LIMIT 1",
      )
        .bind(asked || user.who, Math.floor(Date.now() / 1e3) - 7 * 86400)
        .first()
        .catch(() => null);
    return json3({ ...body, last: lastRow || null });
  }
  if (p === "/api/heat" && m === "GET") return heatCells(env);
  if (p === "/api/records" || p.startsWith("/api/records/")) {
    if (!user.perms.health) return deny("헬스 기록을 볼");
    if (p === "/api/records" && m === "GET") return listRecords(env, q, user);
    if (!user.admin) return deny("기록을 고칠");
    if (p === "/api/records/config" && m === "PUT") return saveRecConfig(req, env);
    if (p === "/api/records/clear" && m === "POST") return clearRecWork(req, env);
    if (p === "/api/records/bulk" && m === "POST") return bulkRecDays(req, env);
    if (p === "/api/records/import" && m === "POST") return importRecWork(req, env);
    if ((r = p.match(/^\/api\/records\/day\/(\d{4}-\d{2}-\d{2})$/)) && m === "PUT") return saveRecDay(req, env, r[1]);
  }
  if (p === "/api/sheets/sync" && m === "POST") {
    if (!user.perms.ledger) return deny("가계부를 볼");
    try {
      let part = Math.min(SHEET_PARTS, Math.max(0, Number(q.get("part")) || 0));
      return json3(await syncSheet(env, part, !!user.admin));
    } catch (err) {
      return fail3(err.message, 502);
    }
  }
  if (p === "/api/app/version" && m === "GET") {
    let o = await env.MEDIA.get("app/version.json"),
      v = null;
    try {
      v = o ? JSON.parse(await o.text()) : null;
    } catch {}
    return json3({ ...(v || {}), acct: user.admin ? cfAccount(env) : void 0 });
  }
  if (p === "/api/app/apk" && m === "GET") {
    let o = await env.MEDIA.get("app/LifeLog.apk");
    return o
      ? new Response(o.body, {
          headers: {
            "content-type": "application/vnd.android.package-archive",
            "content-disposition": 'attachment; filename="LifeLog.apk"',
            "cache-control": "no-store",
            "content-length": String(o.size),
          },
        })
      : fail3("APK가 아직 없어요.", 404);
  }
  if (p === "/api/admin/deploy/auto" && m === "GET") {
    if (!user.admin) return json3({ skip: !0 });
    return deployAutoCheck(env);
  }
  if (p === "/api/admin/r2file" && m === "PUT") {
    if (!user.admin) return deny("서버 파일을 올릴");
    let name = String(q.get("name") || ""),
      ext = name.split(".").pop().toLowerCase();
    if (!/^[\w.-]{1,80}$/.test(name) || !STATIC_TYPES[ext]) return fail3("올릴 수 없는 파일 이름이에요: " + name);
    let buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 25 * 1024 * 1024) return fail3("파일 크기가 이상해요: " + name);
    await env.MEDIA.put(name, buf, { httpMetadata: { contentType: STATIC_TYPES[ext] } });
    staticCache.map = null;
    staticCache.at = 0;
    return json3({ ok: !0, name, size: buf.byteLength });
  }
  if (p === "/api/admin/deploy") {
    if (!user.admin) return deny("서버를 업데이트할");
    if (m === "GET") return deployStatus(env);
    if (m === "POST") return deployFromR2(req, env);
  }
  if (p === "/api/geo/kr" && m === "GET") return geoOut("kr");
  if (p === "/api/geo/world" && m === "GET") return geoOut("world");
  if (/^\/api\/(trip\/(pool|describe|record)|plans\/[\w-]+\/(items\/bulk|opts)|plan-items\/[\w-]+\/swap)$/.test(p)) {
    let tr = await tripRoute2(req, env, user, p, m);
    if (tr) return tr;
  }
  if (/^\/api\/(plans\/[\w-]+\/suggest|plan-items\/[\w-]+\/(confirm|reroll))$/.test(p)) {
    let tr = await tripRoute(req, env, user, p, m);
    if (tr) return tr;
  }
  if (p === "/api/plans") {
    if (m === "GET") {
      if (!globalThis.__planEvClean) {
        globalThis.__planEvClean = 1;
        try {
          await env.DB.prepare("DELETE FROM events WHERE id LIKE 'plan-%'").run();
        } catch {}
      }
      return listPlans(env);
    }
    if (m === "POST") return savePlan(req, env, user.email, null);
  }
  if ((r = p.match(/^\/api\/plans\/([\w-]+)$/))) {
    if (m === "GET") return getPlan(env, r[1]);
    if (m === "PUT") return savePlan(req, env, user.email, r[1]);
    if (m === "DELETE") return deletePlan(env, r[1]);
  }
  if ((r = p.match(/^\/api\/plans\/([\w-]+)\/items$/)) && m === "POST")
    return saveItem(req, env, user.email, r[1], null);
  if ((r = p.match(/^\/api\/plan-items\/([\w-]+)$/))) {
    if (m === "PUT") return updateItem(req, env, user.email, r[1]);
    if (m === "DELETE") return deleteItem(env, r[1]);
  }
  if (p === "/api/sms" && m === "GET") return listSms(env, q);
  if (p === "/api/sms/new" && m === "GET") {
    let after = Math.max(0, Number(q.get("after")) || 0),
      since = dayAdd(kstToday(), -3),
      rows = (
        await env.DB.prepare(
          "SELECT * FROM sms_inbox WHERE status = 'new' AND tx_at >= ? AND id > ? AND created_at >= datetime('now', '-2 days') ORDER BY id LIMIT 20",
        )
          .bind(since, after)
          .all()
      ).results;
    return rows.length ? json3(await smsMine(env, user, rows)) : json3(rows);
  }
  if (p === "/api/sms/last" && m === "GET") {
    let v = await env.DB.prepare("SELECT value FROM settings WHERE key = '_sms_last'")
      .first("value")
      .catch(() => null);
    return json3(v ? JSON.parse(v) : {});
  }
  if (p === "/api/sms/paste" && m === "POST") return pasteSms(req, env);
  if (p === "/api/sms/clear" && m === "POST") {
    let r2 = await env.DB.prepare("DELETE FROM sms_inbox WHERE status IN ('new', 'ignored')").run();
    return json3({ ok: !0, deleted: (r2.meta && r2.meta.changes) || 0 });
  }
  if (p === "/api/sms/status" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isInteger).slice(0, 2e3);
    if (!["new", "saved", "ignored"].includes(b.status)) return fail3("상태 값이 올바르지 않아요.");
    for (let i = 0; i < ids.length; i += 90) {
      let g = ids.slice(i, i + 90);
      await env.DB.prepare("UPDATE sms_inbox SET status = ? WHERE id IN (".concat(g.map(() => "?").join(","), ")"))
        .bind(b.status, ...g)
        .run();
    }
    return json3({ ok: !0, n: ids.length });
  }
  if ((r = p.match(/^\/api\/sms\/(\d+)$/)) && m === "PUT") return setSmsStatus(req, env, r[1]);
  if (p === "/api/places/search" && m === "GET") return placeSearch(env, url);
  if (p === "/api/places/reverse" && m === "GET") return placeReverse(env, url);
  if (p === "/api/places/food" && m === "GET") return placeFood(env, url);
  if (p === "/api/places/party" && m === "GET") return placeParty(env, url);
  if (p === "/api/places/pickup" && m === "POST") return placePickup(req, env);
  if (p === "/api/places/gas" && m === "GET") return gasNear(env, url);
  if (p === "/api/places/rating-test" && m === "GET") return ratingTest(url);
  if (p === "/api/gohome" && m === "GET") return goHome(env, url);
  if (p === "/api/quota" && m === "GET") return quotaStatus(env);
  if (p === "/api/usage" && m === "GET") return user.admin ? cfUsage(env) : deny("볼");
  if (p === "/api/quota/odsay" && m === "POST") return quotaOdsay(req, env);
  if (p === "/api/activity" && m === "GET") return user.admin ? listActivity(env, url) : deny("활동 기록을 볼");
  if (p === "/api/places/nearby" && m === "GET") return placeNearby(env, url);
  if (p === "/api/media" && m === "POST") return uploadSingle(req, env, url);
  if (p === "/api/media/mp/create" && m === "POST") return mpCreate(req, env);
  if (p === "/api/media/mp/part" && m === "PUT") return mpPart(req, env, url);
  if (p === "/api/media/mp/complete" && m === "POST") return mpComplete(req, env);
  if ((r = p.match(/^\/api\/media\/([\w-]+)$/))) {
    if (m === "GET") return getMedia(req, env, r[1]);
    if (m === "DELETE") return deleteMedia(env, r[1]);
  }
  return fail3("not found", 404);
}
async function deleteRow(env, table, id) {
  return (await env.DB.prepare("DELETE FROM ".concat(table, " WHERE id = ?")).bind(id).run(), json3({ ok: !0 }));
}
function accessSession(req) {
  try {
    let part = ((req && req.headers.get("cf-access-jwt-assertion")) || "").split(".")[1];
    if (!part) return null;
    let o = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4))),
      aud = Array.isArray(o.aud) ? o.aud[0] : o.aud;
    return { iat: Number(o.iat) || null, exp: Number(o.exp) || null, app: String(aud || "").slice(0, 8) };
  } catch {
    return null;
  }
}
async function bootstrap(env, user, req = null) {
  let alertsP = user.admin
      ? alertList(env)
          .then((a) => a.unseen + a.bad)
          .catch(() => 0)
      : Promise.resolve(0),
    ownerP = ownerWho(env).catch(() => ""),
    knP = knConfigured(env).catch(() => !1),
    [members, accounts, settings, categories, alerts, owner, kn] = await Promise.all([
      readMembers(env, user),
      user.perms.ledger
        ? env.DB.prepare("SELECT * FROM accounts ORDER BY sort, created_at").all()
        : Promise.resolve({ results: [] }),
      readSettings(env),
      user.perms.ledger
        ? env.DB.prepare("SELECT * FROM categories ORDER BY type, sort, name")
            .all()
            .catch(() => ({ results: [] }))
        : Promise.resolve({ results: [] }),
      alertsP,
      ownerP,
      knP,
    ]);
  return json3({
    me: {
      email: user.email,
      admin: user.admin,
      sub: !!user.sub,
      member_id: user.member_id,
      name: user.name,
      perms: user.perms,
      dev_key: user.dev_key,
    },
    owner_member: owner,
    alerts,
    members,
    accounts: accounts.results,
    categories: categories.results,
    settings,
    features: {
      kidsnote: kn,
      holidayApi: !!env.HOLIDAY_API_KEY,
      vworldKey: env.VWORLD_KEY || "",
      osmTiles: !env.MAPTILER_KEY,
      odsayKey: String(env.ODSAY_KEY || "").trim(),
    },
    version: VERSION,
    session: accessSession(req),
  });
}
var SETTING_RULES = {
  splash_imgs: (v) => {
    let a = v;
    if (typeof a == "string")
      try {
        a = JSON.parse(a);
      } catch {
        return null;
      }
    return Array.isArray(a) && a.length <= 30 && a.every((x) => typeof x == "string" && /^[\w-]{6,64}$/.test(x))
      ? JSON.stringify(a)
      : null;
  },
  card_cycle_start: (v) =>
    Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 28 ? String(Number(v)) : null,
  home_address: (v) => (typeof v == "string" && v.trim().length <= 100 ? v.trim() : null),
  card_map: (v) => {
    try {
      let o = JSON.parse(v);
      return o && typeof o == "object" && !Array.isArray(o) && v.length <= 2e3 ? JSON.stringify(o) : null;
    } catch {
      return null;
    }
  },
  gohome_places: (v) => {
    let a = v;
    if (typeof a == "string")
      try {
        a = JSON.parse(a);
      } catch {
        return null;
      }
    if (!Array.isArray(a) || a.length > 20) return null;
    let out = [];
    for (let x of a) {
      let lat = Number(x && x.lat),
        lng = Number(x && x.lng),
        name = String((x && x.name) || "")
          .trim()
          .slice(0, 30);
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      out.push({
        name,
        addr: String(x.addr || "")
          .trim()
          .slice(0, 100),
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
      });
    }
    return JSON.stringify(out);
  },
  card_cycle_end: (v) =>
    v === "" ? "" : Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 31 ? String(Number(v)) : null,
  sms_formats: (v) => {
    let a = v;
    if (typeof a == "string")
      try {
        a = JSON.parse(a);
      } catch {
        return null;
      }
    if (!Array.isArray(a) || a.length > 40) return null;
    let out = [];
    for (let f of a) {
      if (!f || typeof f != "object") return null;
      let name = String(f.name || "")
          .trim()
          .slice(0, 20),
        match = String(f.match || "").slice(0, 120);
      if (!name || !match) return null;
      try {
        new RegExp(match);
      } catch {
        return null;
      }
      let r = f.rule && typeof f.rule == "object" ? f.rule : null,
        rule =
          r && r.type === "line" && Number.isInteger(r.n) && r.n >= 0 && r.n < 30
            ? { type: "line", n: r.n }
            : r && r.type === "text" && typeof r.text == "string"
              ? { type: "text", text: r.text.slice(0, 40) }
              : null;
      out.push({
        id: String(f.id || "")
          .replace(/[^\w-]/g, "")
          .slice(0, 30),
        name,
        kind: f.kind === "bank" ? "bank" : "card",
        match,
        ...(rule ? { rule } : {}),
      });
    }
    return JSON.stringify(out);
  },
  budget_month: (v) =>
    v === "" ? "" : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1e10 ? String(Number(v)) : null,
};
async function readSettings(env) {
  let rows = (await env.DB.prepare("SELECT key, value FROM settings WHERE substr(key, 1, 1) <> '_'").all()).results,
    out = { card_cycle_start: "14" };
  for (let r of rows) out[r.key] = r.value;
  return out;
}
async function saveSettings(req, env) {
  let b = await req.json(),
    stmts = [];
  for (let [key, check] of Object.entries(SETTING_RULES)) {
    if (!(key in b)) continue;
    let v = check(b[key]);
    if (v == null) return fail3("".concat(key, " 값이 올바르지 않습니다."));
    stmts.push(env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").bind(key, v));
  }
  for (let [key, v] of Object.entries(b)) {
    if (!/^custom_[a-z0-9_]{1,40}$/.test(key) || key === "custom_on" || stmts.length >= 20) continue;
    v = typeof v === "string" ? v : JSON.stringify(v);
    if (v.length > 4000) return fail3("".concat(key, " 값이 너무 길어요(4000자까지)."));
    stmts.push(env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").bind(key, v));
  }
  return (stmts.length && (await env.DB.batch(stmts)), json3(await readSettings(env)));
}
async function listEvents(env) {
  return json3((await env.DB.prepare("SELECT * FROM events ORDER BY date, time").all()).results);
}
async function saveEvent(req, env, user, id) {
  let b = await req.json(),
    ev = {
      title: clip(b.title, 100).trim(),
      emoji: b.emoji === "" || b.emoji === "none" ? "" : clip(b.emoji || "📌", 16).trim() || "📌",
      cal: b.cal === "lunar" ? "lunar" : "solar",
      date: b.date,
      leap: b.leap ? 1 : 0,
      end_date: b.end_date || "",
      time: b.time || "",
      end_time: b.end_time || "",
      repeat_rule: REPEATS.includes(b.repeat_rule) ? b.repeat_rule : "none",
      members: whoValue(b.members),
      memo: clip(b.memo, 2e3),
    },
    photosIn = b.photos === void 0 ? null : Array.isArray(b.photos) ? b.photos : [],
    photos = photosIn
      ? photosIn
          .filter((x) => x && validId(x.id))
          .slice(0, 20)
          .map((x) => ({ id: x.id, thumb: validId(x.thumb) ? x.thumb : "" }))
      : null;
  if (!ev.title) return fail3("제목을 입력해 주세요.");
  if (!isDate(ev.date)) return fail3("날짜 형식이 올바르지 않습니다.");
  if (ev.end_date && (!isDate(ev.end_date) || ev.end_date < ev.date)) return fail3("끝나는 날짜가 올바르지 않습니다.");
  if (!isTime(ev.time) || !isTime(ev.end_time)) return fail3("시간 형식이 올바르지 않습니다.");
  if (ev.cal === "lunar") {
    if (!["none", "yearly"].includes(ev.repeat_rule)) return fail3("음력 일정은 반복 안 함 또는 매년만 가능합니다.");
    ev.end_date = "";
  }
  ev.repeat_rule !== "none" && (ev.end_date = "");
  let cols = [
    "title",
    "emoji",
    "cal",
    "date",
    "leap",
    "end_date",
    "time",
    "end_time",
    "repeat_rule",
    "members",
    "memo",
  ];
  b.remind !== void 0 &&
    ((ev.remind = ["", "at", "10", "30", "60", "120", "prev"].includes(String(b.remind)) ? String(b.remind) : ""),
    cols.push("remind"));
  photos && ((ev.photos = photos.length ? JSON.stringify(photos) : ""), cols.push("photos"));
  let vals = cols.map((c) => ev[c]);
  if (id) {
    if (photos) {
      let old = await env.DB.prepare("SELECT photos FROM events WHERE id = ?")
          .bind(id)
          .first("photos")
          .catch(() => ""),
        keep = new Set(photos.map((x) => x.id));
      for (let x of eventPhotos(old)) keep.has(x.id) || (await deleteMedia(env, x.id).catch(() => {}));
    }
    let res2 = await env.DB.prepare(
      "UPDATE events SET ".concat(
        cols.map((c) => "".concat(c, " = ?")).join(", "),
        ", updated_at = datetime('now') WHERE id = ?",
      ),
    )
      .bind(...vals, id)
      .run();
    return !res2.meta || !res2.meta.changes ? fail3("일정을 찾을 수 없습니다.", 404) : json3({ id });
  }
  let newId = validId(b.id) ? b.id : crypto.randomUUID(),
    res = await env.DB.prepare(
      "INSERT OR IGNORE INTO events (id, "
        .concat(cols.join(", "), ", created_by) VALUES (?, ")
        .concat(cols.map(() => "?").join(", "), ", ?)"),
    )
      .bind(newId, ...vals, user)
      .run();
  return res.meta && res.meta.changes === 0 ? json3({ id: newId, duplicate: !0 }) : json3({ id: newId }, 201);
}
function eventPhotos(s) {
  try {
    let a = JSON.parse(s || "[]");
    return Array.isArray(a) ? a.filter((x) => x && validId(x.id)) : [];
  } catch {
    return [];
  }
}
async function listWeekly(env) {
  return json3((await env.DB.prepare("SELECT * FROM weekly ORDER BY member, dow, start_min").all()).results);
}
var sheetCell = (v) => {
  if (v == null) return "";
  if (typeof v == "number") return Number.isFinite(v) ? v : "";
  if (typeof v == "boolean") return v ? "예" : "";
  let s = String(v);
  if (s.length > 45e3) s = s.slice(0, 45e3) + "…";
  return /^[=+\-@]/.test(s) ? "'".concat(s) : s;
};
var SHEET_PARTS = 3;
var SH_LBL = {
  date: "날짜",
  end_date: "끝날짜",
  title: "제목",
  name: "이름",
  amount: "금액",
  memo: "메모",
  who: "누구",
  type: "구분",
  method: "결제수단",
  account: "카드·계좌",
  category: "분류",
  created_at: "입력시각",
  updated_at: "수정시각",
  kind: "종류",
  sort: "순서",
  owner: "주인",
  emoji: "이모지",
  color: "색",
  email: "이메일",
  birth: "생일",
  day: "날(일)",
  start_month: "시작월",
  end_month: "끝월",
  expires: "유효기간",
  code: "코드",
  used: "사용함",
  country: "나라",
  city: "도시",
  start_date: "시작일",
  place: "장소",
  links: "링크",
  start_min: "시작",
  end_min: "끝",
  lat: "위도",
  lng: "경도",
  bank: "은행·카드",
  merchant: "가맹점",
  balance: "잔액",
  tx_at: "거래시각",
  raw: "문자 원문",
  status: "처리상태",
  steps: "걸음수",
  hr_avg: "평균 심박",
  hr_min: "최저 심박",
  hr_n: "심박 측정수",
  value: "값",
  tst: "시각",
  start_tst: "시작",
  end_tst: "끝",
  asleep_min: "잠잔 시간(분)",
  sleep_start: "잠든 시각",
  sleep_end: "일어난 시각",
  work_in: "출근",
  work_out: "퇴근",
  off: "쉬는 날",
  ym: "월",
  wage: "시급",
  required_h: "필수시간",
  max_h: "최대시간",
  ot_h: "초과시간",
  ot_pay: "초과수당",
  child_name: "아이",
  content: "내용",
  author: "작성자",
  n_img: "사진 수",
  video: "동영상",
  hospital: "병원",
  dept: "진료과",
  patient: "환자",
  visit: "입원/외래",
  date_from: "진료 시작일",
  date_to: "진료 끝일",
  paid_date: "영수일",
  pay_self: "급여 본인부담",
  pay_nhis: "공단부담",
  pay_full: "전액본인부담",
  nonpay: "비급여",
  ct: "CT",
  mri: "MRI",
  us: "초음파",
  meal: "식대",
  ins_company: "보험사",
  ins_date: "보험 청구일",
  ins_received: "보험 받은 금액",
  ins_skip: "보험 청구 안 함",
  co_date: "회사 청구일",
  co_received: "회사 받은 금액",
  co_skip: "회사 청구 안 함",
  appr: "승인번호",
  appr_time: "승인시각",
  inst: "일시불/할부",
  inst_months: "할부개월",
  points: "사용포인트",
  pay_date: "결제일",
  canceled: "취소",
  orig_amount: "원래 금액",
  src: "입력 경로",
  scope: "공개 범위",
  region: "지역",
  address: "주소",
  dt: "일시",
  repeat_rule: "반복",
  time: "시작시간",
  end_time: "끝시간",
  members: "누구",
  member: "구성원",
  dow: "요일",
  car: "차",
  fuel: "유종",
  liters: "리터",
  price: "단가(원/L)",
  km: "주행거리(km)",
  full: "가득 주유",
  station: "주유소",
  decided: "결정세액",
  decided_lt: "결정세액(지방)",
  paid: "기납부세액",
  paid_lt: "기납부세액(지방)",
  special: "납부특례세액",
  special_lt: "납부특례세액(지방)",
  due: "차감징수세액",
  due_lt: "차감징수세액(지방)",
  salary: "급여",
  bonus: "상여",
  total: "합계",
  discount: "종업원할인액",
  nontax: "비과세소득 계",
  abroad: "국외근로",
  training: "수련보조수당",
  from: "시작",
  to: "끝",
  base: "기준급",
  conv: "전환급",
  fot: "고정시간외수당",
  year: "귀속연도",
  income: "소득",
};
var SH_PAY = {
  base: "기준급",
  fot: "고정시간외수당",
  conv: "전환급",
  ot: "평일초과근로수당",
  hol: "휴일근로수당",
  night: "심야수당",
  retro: "소급적용",
  target: "목표인센티브",
  perf: "성과인센티브",
  stockadd: "추가주식보상",
  leave: "연차수당",
  bonus: "업무성과급",
  special: "특별격려금",
  custom: "지급액",
  it: "소득세",
  lt: "지방소득세",
  np: "국민연금",
  hi: "건강보험",
  hi2: "건강보험추가",
  ltc: "노인장기요양보험",
  ltc2: "노인장기요양보험추가",
  ei: "고용보험",
  pen: "개인연금",
  don: "후원금",
  meal: "식대",
  yet: "연말정산추징세상환",
  park: "테마파크이용료",
  car: "귀성차량이용료",
  stock: "주식보상",
  pen_co: "개인연금(회사 3%)",
};
var SH_PAYTYPE = {
  regular: "월급여",
  target: "목표인센티브",
  perf: "성과인센티브",
  leave: "연차보상",
  bonus: "업무성과급",
  special: "특별 격려금",
  custom: "기타 지급",
};
var shKst = (t) => {
  if (t == null || t === "") return "";
  let n = Number(t);
  if (!Number.isFinite(n)) return t;
  if (n < 1e11) n *= 1e3;
  return new Date(n + 9 * 36e5).toISOString().slice(0, 16).replace("T", " ");
};
var shHm = (v) => {
  if (v == null || v === "") return "";
  let n = Number(v);
  if (!Number.isFinite(n)) return v;
  if (n > 1e9) return shKst(n);
  return ""
    .concat(String(Math.floor(n / 60)).padStart(2, "0"), ":")
    .concat(String(Math.round(n % 60)).padStart(2, "0"));
};
var shFlat = (o, pre = "", out = {}) => {
  for (let [k, v] of Object.entries(o || {})) {
    let key = pre ? pre + "." + k : k;
    v && typeof v == "object" && !Array.isArray(v)
      ? shFlat(v, key, out)
      : (out[key] = Array.isArray(v) ? (v.length && typeof v[0] == "object" ? JSON.stringify(v) : v.join(", ")) : v);
  }
  return out;
};
var shTab = (objs, { first = [], skip = [], lbl = {}, conv = {} } = {}) => {
  let keys = first.filter((k) => objs.some((o) => k in o));
  for (let o of objs) for (let k of Object.keys(o)) !keys.includes(k) && !skip.includes(k) && keys.push(k);
  if (!keys.length) keys = first.length ? first : ["(비어 있음)"];
  return [
    keys.map((k) =>
      sheetCell(
        lbl[k] ||
          SH_LBL[k] ||
          (k.includes(".")
            ? k
                .split(".")
                .map((p) => SH_LBL[p] || SH_PAY[p] || p)
                .join("·")
            : k),
      ),
    ),
    ...objs.map((o) => keys.map((k) => sheetCell(conv[k] ? conv[k](o[k], o) : o[k]))),
  ];
};