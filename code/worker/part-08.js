// worker.js — 조각 8 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: scrapGrab, scrapSummarize, scrapFill, scrapAdd, scrapRoute, saveCoupon, MED_DOC_TYPES, MED_MONEY, saveMed, visionStatus, b64, visionRead, HOME_DEFAULT, homePoint, distM, CAR_OPTS, carRoute, goHome, walkRoute, KAKAO_CRON, KAKAO_SQL, KAKAO_KINDS, kakaoKinds, nowSec, kakaoTable, kakaoErr, kakaoSecret, kakaoToken, kakaoSave, kakaoRefresh, kakaoSend, monthSummaryFor, kakaoSendSummary, kakaoMonthly, kakaoKeepAlive, kakaoCron, kakaoRoute, WATCH_CRON, watchState, saveWatchState, getSet, yqtTimeout, yqtCall, okStatus, watchLogin, watchPollOne


async function scrapGrab(url) {
  let site = scrapSite(url),
    info = { site, title: "", author: "", image: "", text: "" },
    BOT = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    MOB =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
  if (site === "youtube") {
    try {
      let o = await fetch("https://www.youtube.com/oembed?format=json&url=".concat(encodeURIComponent(url)));
      if (o.ok) {
        let j = await o.json();
        info.title = j.title || "";
        info.author = j.author_name || "";
        info.image = j.thumbnail_url || "";
      }
    } catch {}
    try {
      let r = await scrapFetchText(url, MOB, 9e5),
        m = r.text.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
      if (m) info.text = JSON.parse('"' + m[1] + '"').slice(0, 4e3);
      if (!info.text) {
        let mm = scrapMeta(r.text);
        info.text = mm.desc || "";
      }
    } catch {}
    return info;
  }
  let target = url;
  if (site === "naver" && /blog\.naver\.com/.test(url))
    target = url.replace("://blog.naver.com", "://m.blog.naver.com");
  let r = null;
  try {
    r = await scrapFetchText(target, site === "instagram" || site === "facebook" || site === "threads" ? BOT : MOB);
  } catch {}
  if (r && r.text) {
    let mm = scrapMeta(r.text);
    info.title = mm.title;
    info.image = mm.image;
    info.author = mm.author || mm.site || "";
    let body =
      site === "instagram" || site === "facebook" || site === "threads" || site === "tiktok" ? "" : scrapBody(r.text);
    info.text = [mm.desc, body].filter(Boolean).join("\n").slice(0, 5e3);
  }
  if (site === "naver" && /blog/.test(target) && !info.text && r && r.text) {
    let f = r.text.match(/<iframe[^>]+id=["']mainFrame["'][^>]+src=["']([^"']+)/i);
    if (f)
      try {
        let r2 = await scrapFetchText(new URL(htmlDecode(f[1]), "https://blog.naver.com").toString(), MOB);
        info.text = scrapBody(r2.text);
      } catch {}
  }
  return info;
}
async function scrapSummarize(env, info, extra) {
  if (!env.AI) return { error: "noai" };
  let src = [
    "주소 종류: ".concat(info.site),
    info.title ? "제목: ".concat(info.title) : "",
    info.author ? "작성자: ".concat(info.author) : "",
    extra ? "함께 보낸 글·캡처에서 읽은 글: ".concat(extra.slice(0, 3200)) : "",
    info.text ? "본문:\n".concat(info.text.slice(0, extra && extra.length > 800 ? 2e3 : 3500)) : "",
  ]
    .filter(Boolean)
    .join("\n");
  if (src.length < 30) return { error: "empty" };
  let today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10),
    use = await env.DB.prepare("SELECT value FROM settings WHERE key = '_ai_day'")
      .first()
      .catch(() => null),
    u = {};
  try {
    u = JSON.parse((use && use.value) || "{}");
  } catch {}
  if (u.d !== today) u = { d: today, n: 0 };
  if (u.n >= 150) return { error: "quota" };
  let sys =
    '너는 링크 내용을 한국어로 짧게 정리하는 도우미야. 반드시 JSON 하나만 출력해. 형식: {"title":"20자 안팎 제목","summary":["핵심 1","핵심 2","핵심 3"],"tags":["태그1","태그2"]}. summary는 2~4개, 각 60자 이내, 본문에 있는 사실만. 장소·가격·레시피 재료·날짜 같은 쓸모 있는 정보가 있으면 꼭 넣어. tags는 1~4개, 짧은 명사(예: 요리, 캠핑, 육아, 여행, 맛집). 내용을 알 수 없으면 summary에 \'내용을 읽지 못했어요\' 한 줄만.';
  let out = null,
    models = ["@cf/google/gemma-3-12b-it", "@cf/meta/llama-3.1-8b-instruct-fast"];
  for (let md of models) {
    try {
      let r = await env.AI.run(md, {
        messages: [
          { role: "system", content: sys },
          { role: "user", content: src },
        ],
        max_tokens: 400,
        temperature: 0.2,
      });
      let t = typeof r == "string" ? r : (r && (r.response ?? r.result?.response)) || "";
      if (typeof t != "string") t = JSON.stringify(t);
      let m = t.match(/\{[\s\S]*\}/);
      if (m) {
        out = JSON.parse(m[0]);
        break;
      }
    } catch (e) {
      if (/4006|quota|neuron/i.test(String(e && e.message))) return { error: "quota" };
    }
  }
  u.n++;
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_ai_day', ?)")
    .bind(JSON.stringify(u))
    .run()
    .catch(() => {});
  if (!out) return { error: "fail" };
  let sum = (Array.isArray(out.summary) ? out.summary : [out.summary])
      .map((x) => clip(x, 120).trim())
      .filter(Boolean)
      .slice(0, 4),
    tags = (Array.isArray(out.tags) ? out.tags : [])
      .map((x) => clip(String(x).replace(/^#/, ""), 20).trim())
      .filter(Boolean)
      .slice(0, 4);
  return { title: clip(out.title, 80).trim(), summary: sum.join("\n"), tags: tags.join(",") };
}
async function scrapFill(env, id, add = {}) {
  await scrapTable(env);
  let row = await env.DB.prepare("SELECT * FROM scraps WHERE id = ?").bind(id).first();
  if (!row) return fail3("스크랩을 찾지 못했어요.", 404);
  if (add && (add.text || add.image)) {
    let ctx = add.text
        ? clip([row.context, "[캡처에서 읽은 글]\n".concat(clip(add.text, 3e3))].filter(Boolean).join("\n"), 4e3)
        : row.context,
      img = typeof add.image == "string" && /^\/api\/media\/[\w-]+$/.test(add.image) ? add.image : row.image;
    await env.DB.prepare("UPDATE scraps SET context = ?, image = ? WHERE id = ?").bind(ctx, img, id).run();
    row = { ...row, context: ctx, image: img };
  }
  let info = { site: row.site || scrapSite(row.url), title: "", author: "", image: "", text: "" };
  try {
    info = await scrapGrab(row.url);
  } catch {}
  let extra = [row.context, row.note].filter(Boolean).join("\n"),
    s = await scrapSummarize(env, info, extra),
    status = s.error
      ? s.error === "quota"
        ? "quota"
        : s.error === "noai"
          ? "noai"
          : info.title || info.text
            ? "nosum"
            : "nometa"
      : "ok";
  await env.DB.prepare(
    "UPDATE scraps SET site = ?, title = ?, author = ?, image = ?, summary = ?, tags = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(
      info.site || row.site,
      clip(s.title || info.title || row.title || "", 200),
      clip(info.author || row.author || "", 100),
      clip(row.image && row.image.startsWith("/api/media/") ? row.image : info.image || row.image || "", 1e3),
      s.error ? row.summary || (info.text ? clip(info.text.replace(/\s+/g, " "), 200) : "") : s.summary,
      s.error ? row.tags || "" : s.tags,
      status,
      id,
    )
    .run();
  return json3(await env.DB.prepare("SELECT * FROM scraps WHERE id = ?").bind(id).first());
}
async function scrapAdd(env, user, items) {
  await scrapTable(env);
  let added = [],
    skipped = 0;
  for (let it of items.slice(0, 500)) {
    let url = scrapCleanUrl(it.url);
    if (!url) {
      skipped++;
      continue;
    }
    let ex = await env.DB.prepare("SELECT id FROM scraps WHERE url = ?").bind(url).first();
    if (ex) {
      skipped++;
      continue;
    }
    let id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO scraps (id, url, site, title, note, context, sender, shared_at, source, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
    )
      .bind(
        id,
        url,
        scrapSite(url),
        clip(it.title, 200),
        clip(it.note, 1e3),
        clip(it.context, 1500),
        clip(it.sender, 40),
        isDate(it.shared_at) ? it.shared_at : "",
        clip(it.source || "paste", 20),
        user.email || "",
      )
      .run();
    added.push(id);
  }
  return { added, skipped };
}
async function scrapRoute(req, env, user, p, m) {
  await scrapTable(env);
  let r;
  if (p === "/api/scraps" && m === "GET")
    return json3(
      (
        await env.DB.prepare(
          "SELECT * FROM scraps ORDER BY COALESCE(NULLIF(shared_at, ''), substr(created_at, 1, 10)) DESC, created_at DESC",
        ).all()
      ).results,
    );
  if (p === "/api/scraps" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      items = Array.isArray(b.items) ? b.items : [b];
    return json3(await scrapAdd(env, user, items));
  }
  if ((r = p.match(/^\/api\/scraps\/([\w-]+)\/fill$/)))
    return m === "POST" ? scrapFill(env, r[1], await req.json().catch(() => ({}))) : fail3("잘못된 요청이에요.", 405);
  if ((r = p.match(/^\/api\/scraps\/([\w-]+)$/))) {
    if (m === "PUT") {
      let b = await req.json().catch(() => ({}));
      await env.DB.prepare(
        "UPDATE scraps SET title = ?, summary = ?, tags = ?, note = ?, updated_at = datetime('now') WHERE id = ?",
      )
        .bind(clip(b.title, 200), clip(b.summary, 1500), clip(b.tags, 200), clip(b.note, 1e3), r[1])
        .run();
      return json3(await env.DB.prepare("SELECT * FROM scraps WHERE id = ?").bind(r[1]).first());
    }
    if (m === "DELETE") {
      await env.DB.prepare("DELETE FROM scraps WHERE id = ?").bind(r[1]).run();
      return json3({ ok: !0 });
    }
  }
  return fail3("잘못된 요청이에요.", 404);
}
async function saveCoupon(req, env, user, id) {
  let b = await req.json().catch(() => ({})),
    newId = id || b.id;
  if (!validId(newId)) return fail3("쿠폰 id가 올바르지 않아요.");
  let c = {
    title: clip(b.title, 100).trim(),
    amount: toWon(b.amount),
    memo: clip(b.memo, 1e3),
    expires: optDate(b.expires),
    code: clip(b.code, 300).trim(),
    photo: validId(b.photo) ? b.photo : "",
    thumb: validId(b.thumb) ? b.thumb : "",
    used: b.used ? 1 : 0,
    uses: couponUses(b.uses),
  };
  return !c.title && !c.photo && !c.code
    ? fail3("제목이나 사진 중 하나는 있어야 해요.")
    : (await env.DB.prepare(
        "INSERT INTO coupons (id, title, amount, memo, expires, code, photo, thumb, used, uses, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\n     ON CONFLICT(id) DO UPDATE SET title = excluded.title, amount = excluded.amount, memo = excluded.memo, expires = excluded.expires, code = excluded.code,\n       photo = excluded.photo, thumb = excluded.thumb, used = excluded.used, uses = excluded.uses, updated_at = datetime('now')",
      )
        .bind(newId, c.title, c.amount, c.memo, c.expires, c.code, c.photo, c.thumb, c.used, c.uses, user.email)
        .run(),
      id && (await pruneMedia(env, newId, new Set([c.photo, c.thumb].filter(Boolean)))),
      json3(await env.DB.prepare("SELECT * FROM coupons WHERE id = ?").bind(newId).first(), id ? 200 : 201));
}
var MED_DOC_TYPES = [
    "진료비 영수증",
    "약제비 영수증",
    "진료비 세부내역서",
    "처방전",
    "진단서",
    "소견서",
    "진료확인서",
    "통원확인서",
    "입퇴원확인서",
    "카드 영수증",
    "기타",
  ],
  MED_MONEY = [
    "pay_self",
    "pay_nhis",
    "pay_full",
    "nonpay",
    "ct",
    "mri",
    "us",
    "meal",
    "co_received",
    "ins_received",
    "receipt_total",
    "receipt_patient",
    "discount",
  ];
async function saveMed(req, env, user, id) {
  let b = await req.json().catch(() => ({})),
    newId = id || b.id;
  if (!validId(newId)) return fail3("의료비 id가 올바르지 않아요.");
  let d = {
    who: clip(b.who, 64),
    patient: clip(b.patient, 40).trim(),
    date_from: optDate(b.date_from),
    date_to: optDate(b.date_to),
    paid_date: optDate(b.paid_date),
    dept: clip(b.dept, 40).trim(),
    hospital: clip(b.hospital, 80).trim(),
    biz_no: clip(b.biz_no, 20).trim(),
    visit: b.visit === "입원" ? "입원" : "외래",
    co_date: optDate(b.co_date),
    co_skip: b.co_skip ? 1 : 0,
    co_got: optDate(b.co_got),
    co_ledger: validId(b.co_ledger) ? b.co_ledger : "",
    ins_company: clip(b.ins_company, 40).trim(),
    ins_date: optDate(b.ins_date),
    ins_skip: b.ins_skip ? 1 : 0,
    memo: clip(b.memo, 2e3),
    docs: (Array.isArray(b.docs) ? b.docs : [])
      .filter((x) => x && validId(x.id))
      .slice(0, 30)
      .map((x) => ({
        id: x.id,
        thumb: validId(x.thumb) ? x.thumb : "",
        type: MED_DOC_TYPES.includes(x.type) ? x.type : "기타",
      })),
  };
  for (let k of MED_MONEY) d[k] = toWon(b[k]);
  if (d.date_to && d.date_from && d.date_to < d.date_from) return fail3("진료기간 끝날이 시작날보다 빨라요.");
  (await env.DB.prepare(
    "INSERT INTO med_claims (id, date, data, created_by) VALUES (?, ?, ?, ?)\n     ON CONFLICT(id) DO UPDATE SET date = excluded.date, data = excluded.data, updated_at = datetime('now')",
  )
    .bind(newId, d.date_from || kstToday(), JSON.stringify(d), user.email)
    .run(),
    id && (await pruneMedia(env, newId, new Set(d.docs.flatMap((x) => [x.id, x.thumb]).filter(Boolean)))));
  let row = await env.DB.prepare("SELECT * FROM med_claims WHERE id = ?").bind(newId).first();
  return json3(
    { ...objJson(row.data), id: row.id, created_at: row.created_at, updated_at: row.updated_at },
    id ? 200 : 201,
  );
}
async function visionStatus(env) {
  let q = QUOTA.vision,
    used = 0;
  try {
    used =
      (await env.DB.prepare("SELECT n FROM api_usage WHERE day = ? AND api = ?")
        .bind(quotaPeriod(q), "vision")
        .first("n")) || 0;
  } catch {
    used = 0;
  }
  return json3({ ready: !!String(env.GOOGLE_VISION_KEY || "").trim(), used, limit: q.limit, month: quotaPeriod(q) });
}
function b64(buf) {
  let u = new Uint8Array(buf),
    s = "";
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(s);
}
async function visionRead(req, env) {
  let key = String(env.GOOGLE_VISION_KEY || "").trim();
  if (!key)
    return json3({
      ok: !1,
      reason: "nokey",
      error: "Google Vision 키(GOOGLE_VISION_KEY)가 아직 없어요. 휴대폰 안에서 읽을게요.",
    });
  let buf = await req.arrayBuffer();
  if (!buf.byteLength) return fail3("사진이 비어 있어요.");
  if (buf.byteLength > 8 * 1024 * 1024) return fail3("사진이 너무 커요(8MB 이하).", 413);
  if (!(await quotaTake(env, "vision", 1)))
    return json3({
      ok: !1,
      reason: "quota",
      error: "이번 달 Google Vision 무료 사용량(".concat(
        QUOTA.vision.limit,
        "장으로 제한)을 다 썼어요. 다음 달 1일에 다시 돼요. 지금은 휴대폰 안에서 읽을게요.",
      ),
    });
  let res = await fetch("https://vision.googleapis.com/v1/images:annotate?key=".concat(encodeURIComponent(key)), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        requests: [
          {
            image: { content: b64(buf) },
            features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            imageContext: { languageHints: ["ko", "en"] },
          },
        ],
      }),
    }),
    out = await res.json().catch(() => ({})),
    r0 = (out.responses && out.responses[0]) || {},
    err = (out.error && out.error.message) || (r0.error && r0.error.message);
  if (!res.ok || err)
    return (
      await logError(env, {
        kind: "vision",
        msg: "Google Vision 오류 ".concat(res.status),
        detail: String(err || "").slice(0, 500),
      }).catch(() => {}),
      json3({ ok: !1, reason: "error", error: "Google Vision 오류: ".concat(err || res.status) })
    );
  let ann = r0.textAnnotations || [],
    words = ann.slice(1).map((a) => {
      let v = (a.boundingPoly && a.boundingPoly.vertices) || [],
        xs = v.map((p) => p.x || 0),
        ys = v.map((p) => p.y || 0),
        x0 = Math.min(...xs),
        y0 = Math.min(...ys);
      return [a.description, x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0];
    });
  let votes = [0, 0, 0, 0];
  for (let a of ann.slice(1)) {
    let v = (a.boundingPoly && a.boundingPoly.vertices) || [];
    if (v.length < 2 || String(a.description || "").length < 2) continue;
    let dx = (v[1].x || 0) - (v[0].x || 0),
      dy = (v[1].y || 0) - (v[0].y || 0),
      k = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 2)) % 4) + 4) % 4;
    votes[k]++;
  }
  let best = votes.indexOf(Math.max(...votes)),
    rotate = votes[best] >= 3 && best ? ((4 - best) % 4) * 90 : 0;
  return json3({ ok: !0, text: (ann[0] && ann[0].description) || "", words, rotate });
}
var HOME_DEFAULT = PERSONAL.home || "";
async function homePoint(env) {
  let addr =
      ((await env.DB.prepare("SELECT value FROM settings WHERE key = 'home_address'").first("value")) || "").trim() ||
      HOME_DEFAULT,
    _noHome =
      addr ||
      (() => {
        throw new Error("집 주소가 아직 없어요. 길찾기 탭의 🏠 집 → 주소 바꾸기에서 넣어 주세요.");
      })(),
    cached = await env.DB.prepare("SELECT value FROM settings WHERE key = '_home_geo'").first("value");
  if (cached)
    try {
      let c2 = JSON.parse(cached);
      if (c2.addr === addr && Number.isFinite(c2.lat)) return c2;
    } catch {}
  let d = (await kakaoDocs(env, "address.json", { query: addr }))[0],
    name = "";
  if (
    (d
      ? (name = (d.road_address && d.road_address.address_name) || d.address_name || addr)
      : ((d = (await kakaoDocs(env, "keyword.json", { query: addr }))[0]),
        d && (name = d.road_address_name || d.address_name || d.place_name || addr)),
    !d)
  )
    throw new Error(
      "집 주소 '".concat(
        addr,
        "'의 위치를 찾지 못했어요. 길찾기 탭의 '✏️ 자주 가는 곳 관리'에서 집 주소를 고쳐 주세요.",
      ),
    );
  let c = { addr, name, lat: Number(d.y), lng: Number(d.x) };
  return (
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_home_geo', ?)")
      .bind(JSON.stringify(c))
      .run(),
    c
  );
}
var distM = (a, b) => {
    let toR = (x) => (x * Math.PI) / 180,
      dLat = toR(b.lat - a.lat),
      dLng = toR(b.lng - a.lng),
      h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371e3 * Math.asin(Math.sqrt(h));
  },
  CAR_OPTS = [
    { key: "recommend", label: "추천 (큰길 우선)", q: "priority=RECOMMEND" },
    { key: "free", label: "무료 우선", q: "priority=RECOMMEND&avoid=toll" },
    { key: "time", label: "최소 시간", q: "priority=TIME" },
  ];
async function carRoute(env, from, to, opt = CAR_OPTS[0]) {
  let qs = "origin="
      .concat(from.lng, ",")
      .concat(from.lat, "&destination=")
      .concat(to.lng, ",")
      .concat(to.lat, "&")
      .concat(opt.q, "&car_fuel=GASOLINE&summary=false"),
    r = await fetch("https://apis-navi.kakaomobility.com/v1/directions?".concat(qs), {
      headers: { Authorization: "KakaoAK ".concat(env.KAKAO_REST_KEY) },
    }),
    j = await r.json().catch(() => ({}));
  if (!r.ok)
    return {
      error: "카카오모빌리티 길찾기를 쓸 수 없어요 ("
        .concat(r.status)
        .concat(j.msg ? " ".concat(j.msg) : j.message ? " ".concat(j.message) : "", ")"),
    };
  let rt = (j.routes || [])[0];
  if (!rt) return { error: "경로를 찾지 못했어요." };
  if (rt.result_code !== 0) return { error: rt.result_msg || "경로를 찾지 못했어요." };
  let sum = rt.summary || {},
    segs = [],
    jam = { 1: 0, 2: 0, 3: 0 },
    n = 0;
  for (let sec of rt.sections || [])
    for (let road of sec.roads || []) {
      let v = road.vertexes || [],
        pts = [];
      for (let i = 0; i + 1 < v.length; i += 2)
        pts.push([Math.round(v[i + 1] * 1e5) / 1e5, Math.round(v[i] * 1e5) / 1e5]);
      if (pts.length < 2) continue;
      let state = Number(road.traffic_state) || 0;
      jam[state] !== void 0 && (jam[state] += road.distance || 0);
      let last = segs[segs.length - 1];
      (last && last.s === state
        ? last.p.push(...pts.slice(1))
        : segs.push({ s: state, p: last ? [last.p[last.p.length - 1], ...pts.slice(1)] : pts }),
        (n += pts.length));
    }
  if (n > 2500) {
    let step = Math.ceil(n / 2500);
    for (let g of segs) g.p = g.p.filter((_, i) => i % step === 0 || i === g.p.length - 1);
  }
  let path = segs.flatMap((g, i) => (i ? g.p.slice(1) : g.p));
  return {
    key: opt.key,
    label: opt.label,
    duration: sum.duration || 0,
    distance: sum.distance || 0,
    taxi: (sum.fare && sum.fare.taxi) || 0,
    toll: (sum.fare && sum.fare.toll) || 0,
    jam: { heavy: jam[1], slow: jam[2] + jam[3] },
    segs,
    path,
  };
}
async function goHome(env, url) {
  let lat = Number(url.searchParams.get("lat")),
    lng = Number(url.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("지금 위치를 알 수 없어요.");
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  let home;
  try {
    home = await homePoint(env);
  } catch (err) {
    return fail3(err.message);
  }
  let from = { lat, lng },
    tLat = Number(url.searchParams.get("to_lat")),
    tLng = Number(url.searchParams.get("to_lng")),
    dest =
      Number.isFinite(tLat) && Number.isFinite(tLng) && url.searchParams.has("to_lat")
        ? { lat: tLat, lng: tLng }
        : home,
    straight = distM(from, dest),
    walkDist = Math.round(straight * 1.3),
    guess = {
      distance: walkDist,
      duration: Math.round((walkDist / 67) * 60),
      estimate: !0,
      path: [
        [lat, lng],
        [dest.lat, dest.lng],
      ],
    },
    near = straight < 100,
    carOk = !near && (await quotaTake(env, "navi", CAR_OPTS.length)),
    walkWanted = !near && straight <= 3e4 && !!env.TMAP_KEY,
    walkOk = walkWanted && (await quotaTake(env, "tmap", 1)),
    [cars, walkReal] = await Promise.all([
      near
        ? [{ error: "이미 도착지 근처예요." }]
        : carOk
          ? Promise.all(
              CAR_OPTS.map((o) =>
                carRoute(env, from, dest, o).catch((err) => ({ key: o.key, label: o.label, error: err.message })),
              ),
            )
          : [{ error: quotaMsg("navi") }],
      walkOk
        ? walkRoute(env, from, dest).catch((err) => ({ error: err.message }))
        : walkWanted
          ? { error: quotaMsg("tmap") }
          : null,
    ]),
    car = cars.find((c) => !c.error) || cars[0],
    walk =
      walkReal && !walkReal.error
        ? walkReal
        : {
            ...guess,
            why:
              walkReal && walkReal.error
                ? walkReal.error
                : env.TMAP_KEY
                  ? ""
                  : "TMAP_KEY가 없어 직선거리로 어림했어요.",
          };
  return json3({ home, to: dest, from, straight: Math.round(straight), car, cars, walk });
}
async function walkRoute(env, from, to) {
  let r = await fetch("https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1&format=json", {
      method: "POST",
      headers: { appKey: String(env.TMAP_KEY).trim(), "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        startX: String(from.lng),
        startY: String(from.lat),
        endX: String(to.lng),
        endY: String(to.lat),
        reqCoordType: "WGS84GEO",
        resCoordType: "WGS84GEO",
        startName: encodeURIComponent("지금 위치"),
        endName: encodeURIComponent("집"),
        searchOption: "0",
      }),
    }),
    j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.features)) {
    let e = j.error || {};
    return {
      error: "TMAP 도보 길찾기 오류 ("
        .concat(r.status)
        .concat(e.message ? " ".concat(e.message) : e.code ? " ".concat(e.code) : "", ")"),
    };
  }
  let distance = 0,
    duration = 0,
    path = [];
  for (let f of j.features) {
    let pr = f.properties || {};
    (pr.totalDistance && (distance = pr.totalDistance), pr.totalTime && (duration = pr.totalTime));
    let g = f.geometry || {};
    if (g.type === "LineString")
      for (let c of g.coordinates || []) {
        let pt = [Math.round(c[1] * 1e5) / 1e5, Math.round(c[0] * 1e5) / 1e5],
          last = path[path.length - 1];
        (!last || last[0] !== pt[0] || last[1] !== pt[1]) && path.push(pt);
      }
  }
  return path.length < 2 ? { error: "도보 경로를 찾지 못했어요." } : { distance, duration, estimate: !1, path };
}
var KAKAO_CRON = "0 23 * * *",
  KAKAO_SQL =
    "CREATE TABLE IF NOT EXISTS kakao_tokens (email TEXT PRIMARY KEY, access_token TEXT, access_exp INTEGER, refresh_token TEXT, refresh_exp INTEGER,\n  origin TEXT, sent_ym TEXT NOT NULL DEFAULT '', last_error TEXT NOT NULL DEFAULT '', updated_at INTEGER, kinds TEXT NOT NULL DEFAULT '')",
  KAKAO_KINDS = ["ledger", "work", "health", "coupon"];
function kakaoKinds(row, user) {
  let can = { ledger: user.perms.ledger, work: user.admin, health: user.perms.health, coupon: !0 },
    raw = String((row && row.kinds) || "").trim(),
    want = raw ? raw.split(",") : user.admin ? KAKAO_KINDS : ["health", "coupon"];
  return new Set(want.filter((k) => can[k]));
}
var nowSec = () => Math.floor(Date.now() / 1e3),
  kakaoTable = (env) => env.DB.prepare(KAKAO_SQL).run(),
  kakaoErr = (b) => {
    let code = String((b && (b.error_code || b.error)) || ""),
      desc = String((b && (b.error_description || b.msg)) || "");
    return /KOE010|invalid_client/i.test(code + desc)
      ? "카카오 앱의 Client Secret이 켜져 있어요. ⚙ 카톡 알림에서 Client Secret 코드를 넣거나, 콘솔에서 사용 안 함으로 바꿔 주세요. (KOE010)"
      : /KOE006|redirect/i.test(code + desc)
        ? "카카오 콘솔에 Redirect URI가 등록되지 않았어요. (KOE006)"
        : /KOE320|invalid_grant/i.test(code + desc)
          ? "카카오 연결이 만료됐어요. 다시 연결해 주세요."
          : /-402|insufficient_scope/i.test(code + desc)
            ? "'카카오톡 메시지 전송' 동의가 필요해요. 다시 연결해 주세요."
            : "".concat(code, " ").concat(desc).trim() || "카카오 오류";
  };
async function kakaoSecret(env) {
  return env.KAKAO_CLIENT_SECRET
    ? String(env.KAKAO_CLIENT_SECRET).trim()
    : String(
        (await env.DB.prepare("SELECT value FROM settings WHERE key = '_kakao_secret'")
          .first("value")
          .catch(() => null)) || "",
      ).trim();
}
async function kakaoToken(env, params) {
  let secret = await kakaoSecret(env),
    body = new URLSearchParams({
      client_id: env.KAKAO_REST_KEY,
      ...params,
      ...(secret ? { client_secret: secret } : {}),
    }),
    r = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8" },
      body,
    });
  return r.json().catch(() => ({ error: "HTTP ".concat(r.status) }));
}
async function kakaoSave(env, email, tok, extra = {}) {
  let now2 = nowSec(),
    sets = ["access_token = ?", "access_exp = ?", "updated_at = ?"],
    vals = [tok.access_token, now2 + (Number(tok.expires_in) || 3600), now2];
  tok.refresh_token &&
    (sets.push("refresh_token = ?", "refresh_exp = ?"),
    vals.push(tok.refresh_token, now2 + (Number(tok.refresh_token_expires_in) || 59 * 86400)));
  for (let [k, v] of Object.entries(extra)) (sets.push("".concat(k, " = ?")), vals.push(v));
  await env.DB.prepare("UPDATE kakao_tokens SET ".concat(sets.join(", "), " WHERE email = ?"))
    .bind(...vals, email)
    .run();
}
async function kakaoRefresh(env, row) {
  let tok = await kakaoToken(env, { grant_type: "refresh_token", refresh_token: row.refresh_token });
  if (!tok.access_token) {
    let msg = kakaoErr(tok);
    throw (
      await env.DB.prepare("UPDATE kakao_tokens SET last_error = ? WHERE email = ?").bind(msg, row.email).run(),
      new Error(msg)
    );
  }
  return (
    await kakaoSave(env, row.email, tok),
    (row.access_token = tok.access_token),
    (row.access_exp = nowSec() + (Number(tok.expires_in) || 3600)),
    tok.refresh_token && (row.refresh_token = tok.refresh_token),
    row.access_token
  );
}
async function kakaoSend(env, row, text, link) {
  /-api[.-]/.test(link) &&
    (link = link.replace(
      /^(https:\/\/[^/]*?)-api([.-][^/]*)(\/.*)?$/,
      (_, a, b, c) => a + "-track" + b + "/go?to=" + encodeURIComponent(c || "/"),
    ));
  let tpl = { object_type: "text", text, link: { web_url: link, mobile_web_url: link }, button_title: "앱에서 보기" };
  for (let k = 0; k < 2; k++) {
    let access =
        k === 0 && row.access_token && row.access_exp - 300 > nowSec()
          ? row.access_token
          : await kakaoRefresh(env, row),
      r = await fetch("https://kapi.kakao.com/v2/api/talk/memo/default/send", {
        method: "POST",
        headers: {
          Authorization: "Bearer ".concat(access),
          "content-type": "application/x-www-form-urlencoded;charset=utf-8",
        },
        body: new URLSearchParams({ template_object: JSON.stringify(tpl) }),
      }),
      b = await r.json().catch(() => ({}));
    if (r.ok && b.result_code === 0) return;
    if (!(r.status === 401 && k === 0))
      throw new Error(kakaoErr({ error_code: b.code, msg: b.msg || "HTTP ".concat(r.status) }));
  }
}
async function monthSummaryFor(env, user, ym, kinds = null) {
  let on = (k) => !kinds || kinds.has(k),
    y = Number(ym.slice(0, 4)),
    m = Number(ym.slice(5, 7)),
    out = { ledger: null, work: null, health: null };
  if (user.perms.ledger && on("ledger")) {
    let settings = await readSettings(env),
      accounts = (await env.DB.prepare("SELECT * FROM accounts ORDER BY sort, created_at").all()).results,
      r = ledgerRange(settings, y, m),
      rows = await (await listLedger(env, new URLSearchParams({ from: r.from, to: r.to }))).json();
    out.ledger = ledgerMonth(Array.isArray(rows) ? rows : [], { accounts, settings }, y, m);
  }
  if (user.perms.health && (on("health") || (user.admin && on("work")))) {
    let today = kstToday(),
      from = "".concat(ym, "-01"),
      to = monthEnd(ym);
    to > today && (to = today);
    let days = new Map(),
      cfg = null,
      months = new Map();
    for (let i = 0; i < 6; i++) {
      let r = await (await listRecords(env, new URLSearchParams({ from, to }), user)).json();
      if (r.error) throw new Error(r.error);
      ((cfg = r.cfg || cfg), Array.isArray(r.months) && (months = new Map(r.months.map((x) => [x.ym, x]))));
      for (let d of r.days || []) d.pending || days.set(d.date, d);
      if (!r.pending) break;
    }
    if (user.admin && cfg && on("work")) {
      let hol = await (await holidays(env, y)).json().catch(() => ({ items: [] })),
        W = workMonth({ y, m, days, cfg, months, holidays: new Set((hol.items || []).map((x) => x.date)), today });
      out.work = W && W.total ? W : null;
    }
    on("health") && (out.health = healthMonth(days));
  }
  return out;
}
async function kakaoSendSummary(env, row, user, ym) {
  let kinds = kakaoKinds(row, user);
  if (!kinds.has("ledger") && !kinds.has("work") && !kinds.has("health")) return 0;
  let texts = kakaoTexts(ym, await monthSummaryFor(env, user, ym, kinds));
  texts.length || texts.push("📅 ".concat(Number(ym.slice(5, 7)), "월 요약\n볼 수 있는 기록이 없어요."));
  let link = "".concat(row.origin, "/?sum=").concat(ym);
  for (let t of texts) await kakaoSend(env, row, t, link);
  return texts.length;
}
async function kakaoMonthly(env) {
  let today = kstToday();
  if (Number(today.slice(8)) > 3) return;
  let ym = ymAdd(today.slice(0, 7), -1);
  await kakaoTable(env);
  let rows = (await env.DB.prepare("SELECT * FROM kakao_tokens WHERE sent_ym < ?").bind(ym).all()).results;
  for (let row of rows)
    try {
      let user = await resolveUser(env, row.email);
      if (!user) continue;
      (await kakaoSendSummary(env, row, user, ym),
        await env.DB.prepare("UPDATE kakao_tokens SET sent_ym = ?, last_error = '' WHERE email = ?")
          .bind(ym, row.email)
          .run());
    } catch (err) {
      await env.DB.prepare("UPDATE kakao_tokens SET last_error = ? WHERE email = ?")
        .bind("".concat(today, " ").concat(err.message).slice(0, 300), row.email)
        .run()
        .catch(() => {});
    }
}
async function kakaoKeepAlive(env) {
  if (!env.KAKAO_REST_KEY) return;
  let rows = (
    await env.DB.prepare("SELECT * FROM kakao_tokens WHERE refresh_exp < ?")
      .bind(nowSec() + 29 * 86400)
      .all()
      .catch(() => ({ results: [] }))
  ).results;
  for (let row of rows) await kakaoRefresh(env, row).catch(() => {});
}
async function kakaoCron(env, fix) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return { ok: !1, msg: "CF_API_TOKEN 설정이 없어요" };
  let path = "/workers/scripts/".concat(DEPLOY_TARGETS.api.script, "/schedules"),
    cur = await cfApi(env, path),
    list = ((cur && cur.schedules) || []).map((x) => x.cron);
  return list.includes(KAKAO_CRON)
    ? { ok: !0, list }
    : fix
      ? (await cfApi(env, path, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify([...list, KAKAO_CRON].map((cron) => ({ cron }))),
        }),
        { ok: !0, list: [...list, KAKAO_CRON], added: !0 })
      : { ok: !1, list };
}
async function kakaoRoute(req, env, url, user, p, m) {
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  await kakaoTable(env);
  let callback = "".concat(url.origin, "/api/kakao/callback"),
    back = (ok, msg = "") =>
      Response.redirect(
        ""
          .concat(url.origin, "/?kakao=")
          .concat(ok ? "ok" : "err")
          .concat(msg ? "&msg=".concat(encodeURIComponent(msg)) : ""),
        302,
      );
  if (p === "/api/kakao" && m === "GET") {
    let row = await env.DB.prepare(
        "SELECT access_exp, refresh_exp, sent_ym, last_error, origin, updated_at, kinds FROM kakao_tokens WHERE email = ?",
      )
        .bind(user.email)
        .first(),
      can = KAKAO_KINDS.filter(
        (k) => ({ ledger: user.perms.ledger, work: user.admin, health: user.perms.health, coupon: !0 })[k],
      ),
      cron = null;
    return (
      user.admin && (cron = await kakaoCron(env, !1).catch((err) => ({ ok: !1, msg: err.message }))),
      json3({
        connected: !!row,
        can,
        kinds: [...kakaoKinds(row, user)],
        refresh_exp: row ? row.refresh_exp : null,
        sent_ym: row ? row.sent_ym : "",
        last_error: row ? row.last_error : "",
        redirect: callback,
        site: url.origin,
        secret: user.admin ? !!(await kakaoSecret(env)) : void 0,
        cron,
      })
    );
  }
  if (p === "/api/kakao/start" && m === "GET") {
    let nonce = crypto.randomUUID().replace(/-/g, "");
    (await env.DB.prepare("DELETE FROM settings WHERE key LIKE '\\_kakao\\_state\\_%' ESCAPE '\\' AND key <> ?")
      .bind("_kakao_state_".concat(nonce))
      .run()
      .catch(() => {}),
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)")
        .bind("_kakao_state_".concat(nonce), JSON.stringify({ email: user.email, at: Date.now() }))
        .run());
    let qs = new URLSearchParams({
      client_id: env.KAKAO_REST_KEY,
      redirect_uri: callback,
      response_type: "code",
      scope: "talk_message",
      state: nonce,
    });
    return Response.redirect("https://kauth.kakao.com/oauth/authorize?".concat(qs), 302);
  }
  if (p === "/api/kakao/callback" && m === "GET") {
    if (url.searchParams.get("error"))
      return back(!1, url.searchParams.get("error_description") || url.searchParams.get("error"));
    let nonce = String(url.searchParams.get("state") || "").replace(/[^0-9a-f]/gi, ""),
      key = "_kakao_state_".concat(nonce),
      st = JSON.parse(
        (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first("value")) || "null",
      );
    if (
      (await env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(key).run(),
      !st || st.email !== user.email || Date.now() - st.at > 15 * 6e4)
    )
      return back(!1, "연결 요청이 오래됐어요. ⚙에서 다시 눌러 주세요.");
    let tok = await kakaoToken(env, {
      grant_type: "authorization_code",
      redirect_uri: callback,
      code: url.searchParams.get("code") || "",
    });
    if (!tok.access_token) return back(!1, kakaoErr(tok));
    if (tok.scope && !/talk_message/.test(tok.scope))
      return back(!1, "'카카오톡 메시지 전송'에 동의해야 보낼 수 있어요. 다시 연결해 주세요.");
    (await env.DB.prepare("INSERT OR IGNORE INTO kakao_tokens (email, sent_ym) VALUES (?, '')").bind(user.email).run(),
      await kakaoSave(env, user.email, tok, {
        origin: url.origin,
        last_error: "",
        sent_ym: ymAdd(kstToday().slice(0, 7), -1),
      }));
    let note = "";
    if (user.admin) {
      let c = await kakaoCron(env, !0).catch((err) => ({ ok: !1, msg: err.message }));
      c.ok || (note = "아침 8시 예약 실행을 켜지 못했어요: ".concat(c.msg || ""));
    }
    return back(!0, note);
  }
  if (p === "/api/kakao/test" && m === "POST") {
    let row = await env.DB.prepare("SELECT * FROM kakao_tokens WHERE email = ?").bind(user.email).first();
    if (!row) return fail3("먼저 카톡을 연결해 주세요.");
    let b = await req.json().catch(() => ({})),
      ym = /^\d{4}-\d{2}$/.test(b.ym || "") ? b.ym : ymAdd(kstToday().slice(0, 7), -1);
    try {
      let n = await kakaoSendSummary(env, row, user, ym);
      return (
        await env.DB.prepare("UPDATE kakao_tokens SET last_error = '' WHERE email = ?").bind(user.email).run(),
        json3({ ok: !0, sent: n, ym })
      );
    } catch (err) {
      return fail3(err.message, 502);
    }
  }
  if (p === "/api/kakao/coupon-test" && m === "POST")
    try {
      let r = await kakaoCouponAlerts(env, { force: !0, onlyEmail: user.email });
      return json3({ ok: !0, ...r });
    } catch (err) {
      return fail3(err.message, 502);
    }
  if (p === "/api/kakao/kinds" && m === "PUT") {
    let b = await req.json().catch(() => ({})),
      list = (Array.isArray(b.kinds) ? b.kinds : []).filter((k) => KAKAO_KINDS.includes(k));
    return (
      await env.DB.prepare("UPDATE kakao_tokens SET kinds = ? WHERE email = ?")
        .bind(list.length ? list.join(",") : "none", user.email)
        .run(),
      json3({ ok: !0, kinds: list })
    );
  }
  if (p === "/api/kakao/cron" && m === "POST") {
    if (!user.admin) return deny("예약 실행을 바꿀");
    try {
      return json3(await kakaoCron(env, !0));
    } catch (err) {
      return fail3("예약 실행을 켜지 못했어요: ".concat(err.message), 502);
    }
  }
  if (p === "/api/kakao/secret" && m === "PUT") {
    if (!user.admin) return deny("카카오 설정을 바꿀");
    let b = await req.json().catch(() => ({})),
      v = String(b.secret || "")
        .trim()
        .slice(0, 100);
    return (
      v
        ? await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_kakao_secret', ?)").bind(v).run()
        : await env.DB.prepare("DELETE FROM settings WHERE key = '_kakao_secret'").run(),
      json3({ ok: !0, secret: !!v })
    );
  }
  return p === "/api/kakao" && m === "DELETE"
    ? (await env.DB.prepare("DELETE FROM kakao_tokens WHERE email = ?").bind(user.email).run(), json3({ ok: !0 }))
    : fail3("not found", 404);
}
var WATCH_CRON = "*/10 * * * *";
async function watchState(env) {
  try {
    let st =
      JSON.parse(
        (await env.DB.prepare("SELECT value FROM settings WHERE key = '_yqt_state'").first("value")) || "{}",
      ) || {};
    return ((st.watches = Array.isArray(st.watches) ? st.watches : []), st);
  } catch {
    return { watches: [] };
  }
}
var saveWatchState = (env, st) =>
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_yqt_state', ?)")
      .bind(JSON.stringify(st))
      .run(),
  getSet = async (env, key) =>
    (await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
      .bind(key)
      .first("value")
      .catch(() => null)) || "",
  yqtTimeout = (b) =>
    !!b &&
    (Number(b.status) === 607 ||
      Number(b.code) === 607 ||
      /login\s*time\s*out|please\s*login/i.test(String(b.message || b.msg || "")));
async function yqtCall(env, method, path, params, st = null) {
  if (!env.YQT_CERT)
    throw Object.assign(
      new Error("시계 서버용 인증서가 아직 연결되지 않았어요. ⚙ 키즈워치에서 [인증서 연결]을 눌러 주세요."),
      { cert: !0 },
    );
  let region = (await getSet(env, "_yqt_region")) || "asia",
    envl = await buildEnvelope({ language: YQT.language, ...params }, { form: method === "POST" }),
    url = "".concat(yqtBase(region)).concat(path),
    init = {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json; charset=utf-8",
        "X-Encrypt-Index": String(envl.encryptIndex),
      },
    };
  (method === "GET"
    ? (url += "?encryptData=".concat(envl.encryptData, "&encryptIndex=").concat(envl.encryptIndex))
    : (init.body = JSON.stringify(envl)),
    st &&
      st.cookies &&
      Object.keys(st.cookies).length &&
      (init.headers.Cookie = Object.entries(st.cookies)
        .map(([k, v]) => "".concat(k, "=").concat(v))
        .join("; ")));
  let r;
  try {
    r = await env.YQT_CERT.fetch(url, init);
  } catch (err) {
    throw new Error("시계 서버에 연결하지 못했어요 (".concat(err.message, ")"));
  }
  if (st) {
    let list =
      typeof r.headers.getSetCookie == "function" ? r.headers.getSetCookie() : [r.headers.get("set-cookie") || ""];
    for (let ck of list) {
      let m = String(ck).match(/^\s*([^=;\s]+)=([^;]*)/);
      m && ((st.cookies ||= {})[m[1]] = m[2]);
    }
  }
  let text = await r.text();
  if (r.status >= 400) throw new Error("시계 서버 HTTP ".concat(r.status, ": ").concat(text.slice(0, 120)));
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error("시계 서버가 이상한 답을 줬어요: ".concat(text.slice(0, 120)));
  }
  return openEnvelope(body);
}
var okStatus = (b, extra = []) => [1, 4, ...extra].includes(Number(b && b.status));
async function watchLogin(env, st) {
  let loginname = await getSet(env, "_yqt_user"),
    password = await getSet(env, "_yqt_pass");
  if (!loginname || !password) throw new Error("SeTracker2 아이디·비밀번호를 ⚙에서 넣어 주세요.");
  st.cookies = {};
  let b = await yqtCall(
    env,
    "POST",
    "/app/public/S10APP/v2_new_userLogin2",
    { appid: YQT.appid, password, loginname, flag: YQT.flag, version: YQT.version, isIPHONE: YQT.isIPHONE },
    st,
  );
  if (!okStatus(b))
    throw (
      (st.err =
        Number(b && b.status) === 2
          ? "아이디 또는 비밀번호가 맞지 않거나 서버 지역이 달라요 (".concat((b && b.message) || "", ")")
          : "로그인 실패: ".concat((b && b.message) || JSON.stringify(b).slice(0, 100))),
      new Error(st.err)
    );
  ((st.sid = String(b.sid || "")), (st.user_id = Array.isArray(b.data) && b.data[0] ? b.data[0].id : st.user_id));
  let list = watchesOf(b);
  if (st.user_id != null) {
    let d = await yqtCall(
      env,
      "GET",
      "/app/public/S10APP/v2_findDeviceListByUserId",
      { user_id: st.user_id, loginname },
      st,
    ).catch(() => null);
    if (d && okStatus(d)) {
      let more = watchesOf(d);
      for (let w of more) {
        let cur = list.find((x) => x.did === w.did);
        if (!cur) list.push(w);
        else for (let k of ["did_id", "model", "nickname"]) cur[k] = cur[k] || w[k];
      }
    }
  }
  if (!list.length) throw new Error("로그인은 됐는데 계정에 묶인 시계를 찾지 못했어요.");
  let members = (await env.DB.prepare("SELECT id, name FROM members").all()).results,
    old = new Map(st.watches.map((w) => [w.did, w]));
  return (
    (st.watches = list.map((w) => {
      let prev = old.get(w.did) || {},
        guess = members
          .filter((mm) => mm.name && w.nickname.includes(mm.name))
          .sort((a, b2) => b2.name.length - a.name.length)[0];
      return { ...w, member: prev.member != null ? prev.member : guess ? guess.id : "", last: prev.last || null };
    })),
    (st.login_at = Math.floor(Date.now() / 1e3)),
    (st.err = ""),
    st
  );
}
async function watchPollOne(env, st, w) {
  let call = () =>
      yqtCall(
        env,
        "GET",
        "/app/".concat(st.sid, "/S10APP/v2_findLastPosition"),
        { did_id: w.did_id, did: w.did, id: "" },
        st,
      ),
    b = await call();
  if (
    (yqtTimeout(b) &&
      (await watchLogin(env, st), (w = st.watches.find((x) => x.did === w.did) || w), (b = await call())),
    (w.raw = JSON.stringify(b).slice(0, 1500)),
    (w.raw_at = Math.floor(Date.now() / 1e3)),
    !okStatus(b, [2]))
  )
    throw new Error(
      ""
        .concat(w.nickname || w.did, ": ")
        .concat((b && b.message) || "위치를 못 받았어요", " (status ")
        .concat(b && b.status, ")"),
    );
  let pos = positionOf(b);
  if (!pos)
    return (
      (w.why = Number(b && b.status) === 2 ? "서버에 아직 위치가 없어요 (status 2)" : "위치 값이 비었거나 0,0이에요"),
      null
    );
  if (
    (pos.guessed && w.last && Math.abs(w.last.lat - pos.lat) < 1e-5 && Math.abs(w.last.lng - pos.lng) < 1e-5) ||
    ((w.why = ""),
    (w.last = { tst: pos.tst, lat: pos.lat, lng: pos.lng, batt: pos.batt, acc: pos.acc, address: pos.address }),
    !w.member)
  )
    return pos;
  let day = new Date((pos.tst + 9 * 3600) * 1e3).toISOString().slice(0, 10);
  return (
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO tracks (tst, day, lat, lng, acc, vel, batt, tid, trigger, who) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)",
      ).bind(pos.tst, day, pos.lat, pos.lng, pos.acc, pos.batt, "w".concat(String(w.did).slice(-6)), "watch", w.member),
      env.DB.prepare(
        "INSERT INTO dev_seen (who, kind, at) VALUES (?, ?, ?) ON CONFLICT(who, kind) DO UPDATE SET at = excluded.at WHERE excluded.at > at",
      ).bind(w.member, "watch", pos.tst),
    ]),
    pos
  );
}