// worker.js — 조각 9 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: watchPoll, watchView, watchRoute, cronStatus, addCron, COUPON_ALERT_DAYS, kakaoCouponAlerts, TRIP_THEMES, TRIP_ACT, inKorea, kmBetween, STAY_RE, tripCandidates, tripScore, tripSlots, tripAnchor, tripFill, tripSuggestSchema, tripInsert, tripRoute, bulkRecDays, tripSchema2, tripRoute2, aiDayTake, tripRecord


async function watchPoll(env, { cron = !1, only = "" } = {}) {
  if (!(await getSet(env, "_yqt_user"))) return { configured: !1 };
  if (cron) {
    let d = new Date(Date.now() + 324e5),
      h = d.getUTCHours();
    if ((h >= 23 || h < 6) && d.getUTCMinutes() >= 10) return { skipped: "night" };
  }
  let st = await watchState(env),
    out = { ok: !0, positions: {}, error: "" };
  try {
    (!st.sid || !st.login_at || Date.now() / 1e3 - st.login_at > 900) && (await watchLogin(env, st));
    for (let w of st.watches)
      if (!(only && w.member !== only && w.did !== only))
        try {
          let p = await watchPollOne(env, st, w);
          out.positions[w.did] = p;
        } catch (err) {
          if (((out.error = err.message), err.cert)) throw err;
        }
    ((st.poll_at = Math.floor(Date.now() / 1e3)), (st.err = out.error));
  } catch (err) {
    ((out.ok = !1),
      (out.error = err.message),
      (st.err = err.message),
      /로그인|아이디/.test(err.message) && (st.sid = ""));
  }
  return (await saveWatchState(env, st), out);
}
var watchView = (st, admin = !1) =>
  st.watches.map((w) => ({
    did: w.did,
    nickname: w.nickname,
    member: w.member,
    model: w.model,
    last: w.last || null,
    why: w.why || "",
    ...(admin ? { raw: w.raw || "", raw_at: w.raw_at || 0 } : {}),
  }));
async function watchRoute(req, env, user, p, m) {
  let admin = !!user.admin,
    familyOk = admin || !!(user.perms && user.perms.family);
  if (p === "/api/watch" && m === "GET") {
    if (!familyOk) return deny("아이 위치를 볼");
    let st = await watchState(env);
    return json3({
      configured: !!(await getSet(env, "_yqt_user")),
      cert: !!env.YQT_CERT,
      certUploaded: !!(await getSet(env, "_yqt_cert_id")),
      user: admin ? await getSet(env, "_yqt_user") : void 0,
      region: (await getSet(env, "_yqt_region")) || "asia",
      regions: YQT_REGIONS,
      watches: watchView(st, admin),
      poll_at: st.poll_at || 0,
      error: st.err || "",
      cron: admin ? await cronStatus(env, WATCH_CRON).catch((err) => ({ ok: !1, msg: err.message })) : void 0,
    });
  }
  if (p === "/api/watch/cert" && m === "POST") {
    if (!admin) return deny("설정을 바꿀");
    if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID)
      return fail3("Cloudflare 연결 정보(CF_API_TOKEN)가 아직 없어요. ⚙ → ✅ 준비 점검에서 확인해 주세요.", 409);
    let cb = await req.json().catch(() => ({})),
      once = String(cb.token || "").trim(),
      certApi = once
        ? (path, init = {}) => cfApi({ ...env, CF_API_TOKEN: once }, path, init)
        : (path, init) => cfApi(env, path, init),
      id = await getSet(env, "_yqt_cert_id");
    if (!id) {
      try {
        let list = await certApi("/mtls_certificates").catch(() => []),
          have = (Array.isArray(list) ? list : []).find((c) => c.name === "life-log-yqt");
        if (have) id = have.id;
        else {
          let res = await certApi("/mtls_certificates", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "life-log-yqt", ca: !1, certificates: YQT_CERT, private_key: YQT_KEY }),
          });
          id = res && res.id;
        }
      } catch (err) {
        return fail3(
          "인증서를 올리지 못했어요: "
            .concat(err.message.replace(/ · .*$/, ""), ". ")
            .concat(
              once
                ? "붙여넣은 토큰에 'Account · SSL and Certificates · Edit' 권한이 있는지 확인해 주세요."
                : "아래 '인증서 전용 토큰' 칸에 새 토큰을 붙여넣고 다시 눌러 주세요.",
            ),
          502,
        );
      }
      if (!id) return fail3("인증서 번호를 받지 못했어요.", 502);
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_yqt_cert_id', ?)").bind(id).run();
    }
    let dep = await deployScript(env, "api"),
      body = await dep.json().catch(() => ({}));
    return dep.ok
      ? json3({ ok: !0, cert_id: id, deployed: !0 })
      : fail3("인증서는 올렸는데 Worker에 묶지 못했어요: ".concat(body.error || dep.status), 502);
  }
  if (p === "/api/watch/setup" && m === "PUT") {
    if (!admin) return deny("설정을 바꿀");
    let b = await req.json().catch(() => ({})),
      id = String(b.user || "")
        .trim()
        .slice(0, 100);
    if (!id) return fail3("SeTracker2 아이디를 넣어 주세요.");
    let oldUser = await getSet(env, "_yqt_user");
    if (!b.pass && oldUser !== id) return fail3("비밀번호를 넣어 주세요.");
    let stmts = [env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_yqt_user', ?)").bind(id)];
    (b.pass &&
      stmts.push(
        env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_yqt_pass', ?)").bind(
          await hashPassword(String(b.pass)),
        ),
      ),
      stmts.push(
        env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_yqt_region', ?)").bind(
          YQT_REGIONS.includes(b.region) ? b.region : "asia",
        ),
      ),
      await env.DB.batch(stmts));
    let st = await watchState(env);
    st.sid = "";
    try {
      (await watchLogin(env, st), await saveWatchState(env, st));
    } catch (err) {
      return (await saveWatchState(env, st), fail3(err.message, err.cert ? 409 : 502));
    }
    let cron = await addCron(env, WATCH_CRON).catch((err) => ({ ok: !1, msg: err.message })),
      first = await watchPoll(env);
    return json3({ ok: !0, watches: watchView(await watchState(env)), cron, poll: first });
  }
  if (p === "/api/watch/map" && m === "PUT") {
    if (!admin) return deny("설정을 바꿀");
    let b = await req.json().catch(() => ({})),
      st = await watchState(env),
      w = st.watches.find((x) => x.did === String(b.did || ""));
    return w
      ? ((w.member = String(b.member || "")), await saveWatchState(env, st), json3({ ok: !0, watches: watchView(st) }))
      : fail3("시계를 찾지 못했어요.", 404);
  }
  if (p === "/api/watch/poll" && m === "POST") {
    if (!familyOk) return deny("아이 위치를 볼");
    let b = await req.json().catch(() => ({})),
      r = await watchPoll(env, { only: String(b.member || "") });
    return json3({ ...r, watches: watchView(await watchState(env)) });
  }
  if (p === "/api/watch/locate" && m === "POST") {
    if (!familyOk) return deny("아이 위치를 볼");
    let b = await req.json().catch(() => ({})),
      st = await watchState(env),
      w = st.watches.find((x) => x.member === String(b.member || "") || x.did === String(b.member || ""));
    if (!w) return fail3("이 아이에게 연결된 시계가 없어요.", 404);
    try {
      (st.sid || (await watchLogin(env, st)),
        (!st.sid || !st.login_at || Date.now() / 1e3 - st.login_at > 900) && (await watchLogin(env, st)));
      let send = () =>
          yqtCall(
            env,
            "POST",
            "/app/".concat(st.sid, "/S10APP/v2_sendOrder"),
            { sid: st.sid, sendurl: "test?dev_id=".concat(w.did, "&com=D3&dev_model=").concat(w.model) },
            st,
          ),
        r = await send();
      return (
        yqtTimeout(r) && (await watchLogin(env, st), (r = await send())),
        await saveWatchState(env, st),
        Number(r && r.code) === 200 || okStatus(r)
          ? json3({ ok: !0 })
          : fail3(
              Number(r && (r.code || r.status)) === 601
                ? "시계가 꺼져 있거나 신호가 없어요."
                : "시계가 명령을 받지 않았어요: ".concat((r && (r.message || r.msg)) || ""),
              502,
            )
      );
    } catch (err) {
      return fail3(err.message, 502);
    }
  }
  return p === "/api/watch/setup" && m === "DELETE"
    ? admin
      ? (await env.DB.batch(
          ["_yqt_user", "_yqt_pass", "_yqt_state"].map((k) =>
            env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(k),
          ),
        ),
        json3({ ok: !0 }))
      : deny("설정을 바꿀")
    : fail3("not found", 404);
}
async function cronStatus(env, cron) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return { ok: !1, msg: "CF_API_TOKEN 설정이 없어요" };
  let cur = await cfApi(env, "/workers/scripts/".concat(DEPLOY_TARGETS.api.script, "/schedules")),
    list = ((cur && cur.schedules) || []).map((x) => x.cron);
  return { ok: list.includes(cron), list };
}
async function addCron(env, cron) {
  let s = await cronStatus(env, cron);
  if (s.ok || !s.list) return s;
  let path = "/workers/scripts/".concat(DEPLOY_TARGETS.api.script, "/schedules");
  return (
    await cfApi(env, path, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([...s.list, cron].map((c) => ({ cron: c }))),
    }),
    { ok: !0, list: [...s.list, cron], added: !0 }
  );
}
var COUPON_ALERT_DAYS = [30, 14, 7, 3, 1];
async function kakaoCouponAlerts(env, { force = !1, onlyEmail = "" } = {}) {
  let today = kstToday();
  if (!force) {
    if (
      (await env.DB.prepare("SELECT value FROM settings WHERE key = '_cp_alert_day'")
        .first("value")
        .catch(() => null)) === today
    )
      return { skipped: "already" };
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_cp_alert_day', ?)").bind(today).run();
  }
  let dates = COUPON_ALERT_DAYS.map((d) => dayAdd(today, d)),
    rows = (
      await env.DB.prepare(
        "SELECT title, amount, expires FROM coupons WHERE used = 0 AND expires IN (".concat(
          dates.map(() => "?").join(","),
          ") ORDER BY expires, title",
        ),
      )
        .bind(...dates)
        .all()
        .catch(() => ({ results: [] }))
    ).results;
  if (!rows.length) return { sent: 0, coupons: 0 };
  let md = (s) => "".concat(Number(s.slice(5, 7)), "/").concat(Number(s.slice(8, 10))),
    lines = rows.map((c) => {
      let left = COUPON_ALERT_DAYS[dates.indexOf(c.expires)];
      return "· "
        .concat(left === 1 ? "내일까지" : "D-".concat(left), " (")
        .concat(md(c.expires), ") ")
        .concat(String(c.title || "쿠폰").slice(0, 40))
        .concat(c.amount ? " ".concat(Number(c.amount).toLocaleString("ko-KR"), "원") : "");
    }),
    msgs = [],
    cur = "🎟 쿠폰 만료 알림";
  for (let l of lines)
    ((cur + "\n" + l).length > 195 && (msgs.push(cur), (cur = "🎟 쿠폰 만료 알림 (이어서)")), (cur += "\n".concat(l)));
  (msgs.push(cur), await kakaoTable(env));
  let users = (await env.DB.prepare("SELECT * FROM kakao_tokens").all()).results.filter(
      (r) => !onlyEmail || r.email === onlyEmail,
    ),
    sent = 0;
  for (let row of users)
    try {
      let user = await resolveUser(env, row.email);
      if (!user || !kakaoKinds(row, user).has("coupon")) continue;
      for (let t of msgs) await kakaoSend(env, row, t, "".concat(row.origin, "/?tab=med"));
      sent++;
    } catch (err) {
      await env.DB.prepare("UPDATE kakao_tokens SET last_error = ? WHERE email = ?")
        .bind("".concat(today, " 쿠폰 알림: ").concat(err.message).slice(0, 300), row.email)
        .run()
        .catch(() => {});
    }
  return { sent, coupons: rows.length };
}
export { worker_default as default };
// ===== 여행 빈 시간 추천 =====
// 정해 둔 일정(숙소·예약 등) 사이 빈 시간을 찾아, 근처 실제 장소로 채워요.
// 국내: 카카오 장소 검색(평점 포함) · 해외: OpenStreetMap(Overpass). 추천은 suggest 칸에 종류를 적어 '추천' 상태로 넣어요.
var TRIP_THEMES = {
  sight: { label: "관광지", kr: [{ cat: "AT4" }], osm: ['nwr["tourism"="attraction"]', 'nwr["tourism"="viewpoint"]'] },
  history: {
    label: "유적지·역사",
    kr: [{ q: "유적지" }, { q: "고궁" }, { q: "역사" }],
    osm: ['nwr["historic"]["name"]'],
  },
  culture: {
    label: "박물관·미술관",
    kr: [{ cat: "CT1" }],
    osm: ['nwr["tourism"="museum"]', 'nwr["tourism"="gallery"]'],
  },
  play: {
    label: "놀이·체험",
    kr: [{ q: "키즈카페" }, { q: "체험" }, { q: "놀이공원" }, { q: "아쿠아리움" }],
    osm: [
      'nwr["tourism"="theme_park"]',
      'nwr["tourism"="zoo"]',
      'nwr["tourism"="aquarium"]',
      'nwr["leisure"="water_park"]',
      'nwr["leisure"="playground"]["name"]',
    ],
  },
  nature: {
    label: "자연·공원",
    kr: [{ q: "공원" }, { q: "해변" }],
    osm: ['nwr["leisure"="park"]["name"]', 'nwr["natural"="beach"]["name"]'],
  },
  shop: {
    label: "쇼핑·시장",
    kr: [{ q: "전통시장" }, { q: "쇼핑몰" }],
    osm: ['nwr["shop"="mall"]', 'nwr["amenity"="marketplace"]'],
  },
  food: { label: "맛집", kr: [{ cat: "FD6" }], osm: ['nwr["amenity"="restaurant"]["name"]'] },
  cafe: { label: "카페", kr: [{ cat: "CE7" }], osm: ['nwr["amenity"="cafe"]["name"]'] },
};
var TRIP_ACT = ["sight", "history", "culture", "play", "nature", "shop"];
var inKorea = (lat, lng) => lat > 33 && lat < 38.7 && lng > 124.5 && lng < 131.9;
var kmBetween = (a, b) => {
  let R = 6371,
    dLat = ((b.lat - a.lat) * Math.PI) / 180,
    dLng = ((b.lng - a.lng) * Math.PI) / 180,
    x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
var STAY_RE = /숙소|호텔|리조트|펜션|민박|게스트|에어비앤비|airbnb|hotel|resort|체크인|check.?in|콘도|스테이/i;

async function tripCandidates(env, theme, at, radiusM, kids) {
  let T = TRIP_THEMES[theme];
  if (!T) return [];
  let key = "tripc/" + theme + "/" + at.lat.toFixed(3) + "," + at.lng.toFixed(3) + "/" + radiusM;
  let list = await dayCache(key, async () => {
    if (inKorea(at.lat, at.lng)) {
      if (!env.KAKAO_REST_KEY) return [];
      let groups = await Promise.all(
        T.kr.map((s) =>
          kakaoDocs(
            env,
            s.cat ? "category.json" : "keyword.json",
            s.cat
              ? { category_group_code: s.cat, x: at.lng, y: at.lat, radius: radiusM, sort: "accuracy", size: 15 }
              : { query: s.q, x: at.lng, y: at.lat, radius: radiusM, sort: "accuracy", size: 15 },
          ).catch(() => []),
        ),
      );
      let seen = new Map();
      for (let d of groups.flat()) {
        let p = pickPlace(d);
        p.id && !seen.has(p.id) && seen.set(p.id, { ...p, src: "kakao", url: "https://place.map.kakao.com/" + p.id });
      }
      let arr = [...seen.values()].slice(0, 14);
      // 평점은 가까운/정확한 순서 앞 10곳만 (무료 요청 한도 50개 안에서)
      await withKakaoRatings(env, arr.slice(0, 10), !1).catch(() => {});
      return arr;
    }
    // 해외: OpenStreetMap
    let q =
      "[out:json][timeout:20];(" +
      T.osm.map((f) => f + "(around:" + radiusM + "," + at.lat + "," + at.lng + ");").join("") +
      ");out center 40;";
    let r = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "family-life-log/1.0" },
      body: "data=" + encodeURIComponent(q),
    });
    if (!r.ok) return [];
    let j = await r.json().catch(() => ({}));
    return (j.elements || [])
      .map((e) => {
        let t = e.tags || {},
          lat = e.lat ?? (e.center && e.center.lat),
          lng = e.lon ?? (e.center && e.center.lon);
        let name = t["name:ko"] || t["name:en"] || t.name || "";
        let score =
          (t.wikipedia || t.wikidata ? 3 : 0) +
          (t.website ? 1 : 0) +
          (t["name:ko"] ? 1 : 0) +
          (t.opening_hours ? 0.5 : 0);
        return {
          id: "osm-" + e.type + "-" + e.id,
          name,
          local: t.name || "",
          category: [t.tourism, t.historic, t.amenity, t.leisure, t.cuisine].filter(Boolean).join(" · "),
          address: [t["addr:street"], t["addr:housenumber"], t["addr:city"]].filter(Boolean).join(" "),
          road: "",
          phone: t.phone || "",
          lat: Number(lat),
          lng: Number(lng),
          src: "osm",
          osm: score,
          url: t.website || "",
        };
      })
      .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  });
  list = (list || []).filter((p) => !(kids > 0 && /술집|호프|주점|바\(BAR\)|pub|bar\b|nightclub/i.test(p.category)));
  for (let p of list) p.dist = kmBetween(at, p);
  return list;
}

function tripScore(p, kids, theme) {
  let s = 0;
  if (p.src === "kakao")
    s +=
      ((p.rating != null && (p.reviews || 0) >= 3 ? p.rating : 3.5) - 3) * 2 + Math.log10(1 + (p.reviews || 0)) * 0.8;
  else s += (p.osm || 0) * 0.8;
  s -= (p.dist || 0) * 0.35;
  if (
    kids > 0 &&
    /키즈|어린이|아이|체험|동물|아쿠아|놀이|과학|공원|beach|zoo|aquarium|theme|playground|children/i.test(
      p.name + " " + p.category,
    )
  )
    s += 1.2;
  if (theme === "food" && kids > 0 && /아이|키즈|가족|패밀리/.test(p.name + p.category)) s += 0.5;
  return s;
}

// 하루의 빈 칸을 찾아 '무엇을 넣을지' 정해요
function tripSlots(plan, items, date, pace, themes, kids) {
  let busy = new Set();
  for (let it of items) if (it.date === date) for (let m = it.start_min; m < it.end_min; m += 60) busy.add(m / 60);
  let acts = themes.filter((t) => TRIP_ACT.includes(t));
  if (!acts.length) acts = ["sight"];
  let inDay = (h) => h >= plan.start_hour && h < plan.end_hour && !busy.has(h);
  let food = themes.includes("food"),
    cafe = themes.includes("cafe");
  let lunch = food ? [12, 13, 11].find(inDay) : null,
    dinner = food ? [18, 19, 17].find(inDay) : null;
  let cafeH = cafe ? [15, 16, 14].find((h) => inDay(h) && h !== lunch && h !== dinner) : null;
  // 아이와 함께면 저녁 먹고 나서는 숙소로 (추천 안 넣어요)
  let lastH = kids > 0 && dinner != null ? dinner + 1 : plan.end_hour;
  let slots = [],
    h = plan.start_hour,
    ai = 0,
    actLen = pace === "full" ? 1 : 2,
    gapAfter = pace === "easy" ? 1 : 0;
  while (h < lastH) {
    if (busy.has(h)) {
      h++;
      continue;
    }
    let kind = h === lunch || h === dinner ? "food" : h === cafeH ? "cafe" : acts[ai++ % acts.length];
    let len = kind === "food" || kind === "cafe" ? 1 : actLen;
    while (len > 1 && (busy.has(h + len - 1) || h + len > lastH || [lunch, dinner, cafeH].includes(h + len - 1))) len--;
    slots.push({ date, start: h, end: h + len, kind });
    h += len + (kind === "food" || kind === "cafe" ? 0 : gapAfter);
  }
  return slots;
}

// 시간에 가장 가까운 '기준점' (그 날 앞뒤 일정 → 그 날 숙소 → 전날 숙소 → 도시)
function tripAnchor(plan, items, date, hour) {
  let withPos = items.filter(
    (it) => it.place_info && Number.isFinite(it.place_info.lat) && Number.isFinite(it.place_info.lng),
  );
  let same = withPos
    .filter((it) => it.date === date)
    .sort((a, b) => Math.abs(a.start_min / 60 - hour) - Math.abs(b.start_min / 60 - hour));
  if (same.length) return { lat: same[0].place_info.lat, lng: same[0].place_info.lng, from: same[0].title };
  let stays = withPos
    .filter((it) => STAY_RE.test(it.title + " " + it.place + " " + (it.place_info.category || "")))
    .filter((it) => it.date <= date)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (stays.length) return { lat: stays[0].place_info.lat, lng: stays[0].place_info.lng, from: stays[0].title };
  if (Number.isFinite(plan.lat) && Number.isFinite(plan.lng))
    return { lat: plan.lat, lng: plan.lng, from: plan.city || plan.country };
  return null;
}

async function tripFill(env, plan, items, slot, opts, used) {
  let at = tripAnchor(plan, items.concat(opts.added || []), slot.date, slot.start);
  if (!at) return null;
  let kids = opts.kids || 0,
    radius = slot.kind === "food" || slot.kind === "cafe" ? (kids ? 1500 : 2000) : kids ? 6000 : 8000;
  let cands = await tripCandidates(env, slot.kind, at, radius, kids).catch(() => []);
  if (!cands.length && radius < 8000)
    cands = await tripCandidates(env, slot.kind, at, radius * 3, kids).catch(() => []);
  let pick = cands
    .filter((p) => !used.has(p.id) && !used.has(p.name))
    .sort((a, b) => tripScore(b, kids, slot.kind) - tripScore(a, kids, slot.kind))[opts.skip || 0];
  if (!pick) return null;
  used.add(pick.id);
  used.add(pick.name);
  let T = TRIP_THEMES[slot.kind],
    why = [T.label];
  pick.rating != null && why.push("★" + pick.rating.toFixed(1) + (pick.reviews ? "(" + pick.reviews + ")" : ""));
  why.push(
    (at.from ? at.from + "에서 " : "") +
      (pick.dist < 1 ? Math.round(pick.dist * 1000) + "m" : pick.dist.toFixed(1) + "km"),
  );
  return {
    id: crypto.randomUUID(),
    plan_id: plan.id,
    date: slot.date,
    start_min: slot.start * 60,
    end_min: slot.end * 60,
    title:
      (slot.kind === "food" ? (slot.start >= 17 ? "저녁 · " : "점심 · ") : slot.kind === "cafe" ? "카페 · " : "") +
      pick.name,
    place: pick.name,
    memo: "✨ 추천: " + why.join(" · ") + (pick.local && pick.local !== pick.name ? "\n현지 이름: " + pick.local : ""),
    links: "[]",
    place_info: placeInfo({
      name: pick.name,
      address: pick.address,
      road: pick.road,
      phone: pick.phone,
      category: String(pick.category || "")
        .split(">")
        .pop()
        .trim(),
      url: pick.url,
      lat: pick.lat,
      lng: pick.lng,
    }),
    suggest: slot.kind,
  };
}

async function tripSuggestSchema(env) {
  await env.DB.prepare("ALTER TABLE plan_items ADD COLUMN suggest TEXT NOT NULL DEFAULT ''")
    .run()
    .catch(() => {});
  await env.DB.prepare("ALTER TABLE plans ADD COLUMN opts TEXT NOT NULL DEFAULT '{}'")
    .run()
    .catch(() => {});
}

async function tripInsert(env, it) {
  await env.DB.prepare(
    "INSERT INTO plan_items (id, plan_id, date, start_min, end_min, title, place, memo, links, place_info, suggest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      it.id,
      it.plan_id,
      it.date,
      it.start_min,
      it.end_min,
      it.title,
      it.place,
      it.memo,
      it.links,
      it.place_info,
      it.suggest,
    )
    .run();
}

async function tripRoute(req, env, user, p, m) {
  let r;
  if ((r = p.match(/^\/api\/plans\/([\w-]+)\/suggest$/)) && m === "POST") {
    if (!user.perms.edit) return deny("여행 일정을 추천받을");
    await tripSuggestSchema(env);
    let plan = await env.DB.prepare("SELECT * FROM plans WHERE id = ?").bind(r[1]).first();
    if (!plan) return fail3("여행 계획을 찾을 수 없어요.", 404);
    let b = await req.json().catch(() => ({}));
    let themes = (Array.isArray(b.themes) ? b.themes : []).filter((t) => TRIP_THEMES[t]);
    if (!themes.length) themes = ["sight", "food", "cafe", "play"];
    let opts = {
      adults: Math.max(1, Math.min(30, Number(b.adults) || 2)),
      kids: Math.max(0, Math.min(30, Number(b.kids) || 0)),
      themes,
      pace: ["easy", "normal", "full"].includes(b.pace) ? b.pace : "normal",
    };
    await env.DB.prepare("UPDATE plans SET opts = ? WHERE id = ?").bind(JSON.stringify(opts), plan.id).run();
    let days = [];
    for (let d = plan.start_date; d <= plan.end_date; d = dayAdd(d, 1)) days.push(d);
    if (isDate(b.date)) days = days.filter((d) => d === b.date);
    // 이 날들의 예전 추천은 지우고 새로
    for (let d of days)
      await env.DB.prepare("DELETE FROM plan_items WHERE plan_id = ? AND date = ? AND suggest <> ''")
        .bind(plan.id, d)
        .run();
    let items = (await env.DB.prepare("SELECT * FROM plan_items WHERE plan_id = ?").bind(plan.id).all()).results.map(
      itemOut,
    );
    if (!tripAnchor(plan, items, days[0] || plan.start_date, plan.start_hour))
      return fail3(
        "여행 도시나 숙소 위치를 먼저 넣어 주세요. (계획 고치기에서 도시를 고르거나, 숙소 일정에 장소를 넣어 주세요)",
      );
    let used = new Set(items.flatMap((it) => [it.place_info && it.place_info.name, it.place].filter(Boolean)));
    opts.added = [];
    let n = 0;
    for (let d of days) {
      let slots = tripSlots(plan, items, d, opts.pace, themes, opts.kids);
      for (let s of slots) {
        let it = await tripFill(env, plan, items, s, opts, used).catch(() => null);
        if (!it) continue;
        await tripInsert(env, it);
        opts.added.push(itemOut(it));
        n++;
      }
    }
    return json3({
      ok: !0,
      added: n,
      overseas: !inKorea(
        ...(() => {
          let a = tripAnchor(plan, items, days[0] || plan.start_date, plan.start_hour);
          return [a.lat, a.lng];
        })(),
      ),
    });
  }
  if ((r = p.match(/^\/api\/plan-items\/([\w-]+)\/(confirm|reroll)$/)) && m === "POST") {
    if (!user.perms.edit) return deny("여행 일정을 고칠");
    await tripSuggestSchema(env);
    let row = await env.DB.prepare("SELECT * FROM plan_items WHERE id = ?").bind(r[1]).first();
    if (!row) return fail3("일정을 찾을 수 없어요.", 404);
    if (r[2] === "confirm") {
      await env.DB.prepare(
        "UPDATE plan_items SET suggest = '', memo = replace(memo, '✨ 추천: ', ''), updated_at = datetime('now') WHERE id = ?",
      )
        .bind(row.id)
        .run();
      await syncPlanEvents(env, row.plan_id);
      return json3({ ok: !0 });
    }
    let plan = await env.DB.prepare("SELECT * FROM plans WHERE id = ?").bind(row.plan_id).first(),
      o = {};
    try {
      o = JSON.parse(plan.opts || "{}");
    } catch {}
    let items = (await env.DB.prepare("SELECT * FROM plan_items WHERE plan_id = ?").bind(plan.id).all()).results.map(
      itemOut,
    );
    let used = new Set(items.flatMap((it) => [it.place_info && it.place_info.name, it.place].filter(Boolean)));
    let b = await req.json().catch(() => ({}));
    (Array.isArray(b.seen) ? b.seen : []).slice(0, 60).forEach((x) => used.add(String(x)));
    let others = items.filter((it) => it.id !== row.id);
    let it = await tripFill(
      env,
      plan,
      others,
      { date: row.date, start: row.start_min / 60, end: row.end_min / 60, kind: row.suggest || "sight" },
      { kids: o.kids || 0 },
      used,
    ).catch(() => null);
    if (!it) return fail3("근처에 다른 추천 장소가 없어요.");
    await env.DB.prepare("DELETE FROM plan_items WHERE id = ?").bind(row.id).run();
    await tripInsert(env, it);
    return json3({ ok: !0, item: itemOut(it) });
  }
  return null;
}
// 근무 달력에서 여러 날을 한 번에: 근태(휴가·반차) 넣기/지우기, 같은 출퇴근 시각 넣기. 다른 칸(수면·제외시간 등)은 그대로 둬요
async function bulkRecDays(req, env) {
  let b = await req.json().catch(() => ({}));
  let dates = [...new Set((Array.isArray(b.dates) ? b.dates : []).filter(isDate))].sort().slice(0, 62);
  if (!dates.length) return fail3("날짜를 골라 주세요.");
  let set = b.set || {},
    stmts = [],
    hmOk = (x) => typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
  if ("leave_h" in set) {
    let h = Math.max(0, Math.min(8, Math.round(Number(set.leave_h) || 0))),
      note = h ? clip(set.leave_note || "", 60) : "";
    for (let d of dates)
      stmts.push(
        env.DB.prepare(
          "INSERT INTO rec_days (date, leave_h, leave_note, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(date) DO UPDATE SET leave_h = excluded.leave_h, leave_note = excluded.leave_note, updated_at = datetime('now')",
        ).bind(d, h, note),
      );
  }
  if (hmOk(set.work_in) || hmOk(set.work_out)) {
    for (let d of dates) {
      let wi = hmOk(set.work_in) ? kstSec2(d, +set.work_in.slice(0, 2), +set.work_in.slice(3)) : null;
      let wo = hmOk(set.work_out) ? kstSec2(d, +set.work_out.slice(0, 2), +set.work_out.slice(3)) : null;
      if (wi != null && wo != null && wo <= wi) wo += 86400;
      stmts.push(
        env.DB.prepare(
          "INSERT INTO rec_days (date, work_in, work_out, work_clear, updated_at) VALUES (?, ?, ?, 0, datetime('now')) ON CONFLICT(date) DO UPDATE SET work_in = COALESCE(excluded.work_in, work_in), work_out = COALESCE(excluded.work_out, work_out), work_clear = 0, updated_at = datetime('now')",
        ).bind(d, wi, wo),
      );
    }
  }
  if (!stmts.length) return fail3("넣을 내용이 없어요.");
  for (let d of dates) stmts.push(env.DB.prepare("DELETE FROM rec_cache WHERE date = ?").bind(d));
  await env.DB.batch(stmts);
  return json3({ ok: !0, n: dates.length });
}
// ===== 여행 계획 추천 (2판): 장소 후보 묶음·여러 일정 한꺼번에 넣기·장소 바꾸기·AI 소개 =====
async function tripSchema2(env) {
  await tripSuggestSchema(env);
  await env.DB.prepare("ALTER TABLE plan_items ADD COLUMN kind TEXT NOT NULL DEFAULT ''")
    .run()
    .catch(() => {});
}
async function tripRoute2(req, env, user, p, m) {
  if (p === "/api/trip/record" && m === "GET") return tripRecord(env, user, new URL(req.url).searchParams);
  let r;
  if (p === "/api/trip/pool" && m === "GET") {
    let u = new URL(req.url),
      kind = u.searchParams.get("kind") || "",
      lat = Number(u.searchParams.get("lat")),
      lng = Number(u.searchParams.get("lng"));
    if (!TRIP_THEMES[kind] || !Number.isFinite(lat) || !Number.isFinite(lng))
      return fail3("장소 종류와 위치가 필요해요.");
    let kids = Number(u.searchParams.get("kids")) || 0,
      rad = Math.max(
        500,
        Math.min(20000, Number(u.searchParams.get("r")) || (kind === "food" || kind === "cafe" ? 2000 : 7000)),
      );
    let list = await tripCandidates(env, kind, { lat, lng }, rad, kids).catch(() => []);
    if (list.length < 4 && rad < 15000)
      list = await tripCandidates(env, kind, { lat, lng }, rad * 2, kids).catch(() => list);
    return json3({
      kind,
      overseas: !inKorea(lat, lng),
      list: list.map((x) => ({ ...x, score: tripScore(x, kids, kind) })),
    });
  }
  if (p === "/api/trip/describe" && m === "POST") {
    let b = await req.json().catch(() => ({})),
      plans = (Array.isArray(b.plans) ? b.plans : []).slice(0, 5);
    if (!plans.length || !env.AI) return json3({ intros: [] });
    let ok = await aiDayTake(env).catch(() => !1);
    if (!ok) return json3({ intros: [] });
    let prompt =
      '다음은 가족 여행 일정 후보들이에요. 각 후보마다 한국어로 친근하게 2문장(70자 안팎) 소개를 써 주세요. 장소 이름을 1~2개 넣고, 누구에게 좋은지 말해 주세요. 반드시 JSON 배열만 출력: ["소개1","소개2",...]\n\n' +
      "여행지: " +
      clip(b.where || "", 40) +
      " / 인원: 어른 " +
      (Number(b.adults) || 2) +
      "명, 아이 " +
      (Number(b.kids) || 0) +
      "명\n" +
      plans
        .map(
          (x, i) =>
            i +
            1 +
            ". " +
            clip(x.title, 40) +
            ": " +
            (Array.isArray(x.places)
              ? x.places
                  .slice(0, 10)
                  .map((n) => clip(n, 30))
                  .join(", ")
              : ""),
        )
        .join("\n");
    let out = "";
    for (let model of ["@cf/google/gemma-3-12b-it", "@cf/meta/llama-3.1-8b-instruct-fast"]) {
      try {
        let res = await env.AI.run(model, { messages: [{ role: "user", content: prompt }], max_tokens: 600 });
        out = String((res && (res.response || res.result || "")) || "");
        if (out) break;
      } catch {}
    }
    let arr = [];
    try {
      arr = JSON.parse((out.match(/\[[\s\S]*\]/) || ["[]"])[0]);
    } catch {}
    if (!Array.isArray(arr) || !arr.length)
      arr = out
        .split(/\n+/)
        .map((l) =>
          l
            .replace(/^\s*(\d+[.)]|[-*•])\s*/, "")
            .replace(/^["']|["'],?$/g, "")
            .trim(),
        )
        .filter((l) => l.length > 8);
    return json3({ intros: arr.map((x) => clip(String(x || ""), 200)).slice(0, plans.length) });
  }
  if ((r = p.match(/^\/api\/plans\/([\w-]+)\/opts$/)) && m === "POST") {
    if (!user.perms.edit) return deny("여행 계획을 고칠");
    await tripSchema2(env);
    let b = await req.json().catch(() => ({})),
      row = await env.DB.prepare("SELECT opts FROM plans WHERE id = ?").bind(r[1]).first();
    if (!row) return fail3("여행 계획을 찾을 수 없어요.", 404);
    let o = {};
    try {
      o = JSON.parse(row.opts || "{}");
    } catch {}
    let hm = (x) => (typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : null);
    if ("arrive" in b) o.arrive = hm(b.arrive);
    if ("leave" in b) o.leave = hm(b.leave);
    if ("adults" in b) o.adults = Math.max(1, Math.min(30, Number(b.adults) || 2));
    if ("kids" in b) o.kids = Math.max(0, Math.min(30, Number(b.kids) || 0));
    if ("pace" in b) o.pace = ["easy", "normal", "full"].includes(b.pace) ? b.pace : "normal";
    if (b.record && typeof b.record === "object")
      o.record = {
        from: clip(String(b.record.from || ""), 16),
        to: clip(String(b.record.to || ""), 16),
        who: clip(String(b.record.who || ""), 60),
      };
    if (Array.isArray(b.stays))
      o.stays = b.stays
        .slice(0, 20)
        .map((x) => ({
          name: clip(x.name, 120),
          address: clip(x.address || "", 200),
          url: /^https?:\/\//.test(String(x.url || "")) ? clip(x.url, 400) : "",
          lat: Number(x.lat),
          lng: Number(x.lng),
          from: isDate(x.from) ? x.from : null,
          to: isDate(x.to) ? x.to : null,
        }))
        .filter((x) => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lng) && x.from && x.to && x.from <= x.to);
    await env.DB.prepare("UPDATE plans SET opts = ? WHERE id = ?").bind(JSON.stringify(o), r[1]).run();
    return json3({ ok: !0, opts: o });
  }
  if ((r = p.match(/^\/api\/plans\/([\w-]+)\/items\/bulk$/)) && m === "POST") {
    if (!user.perms.edit) return deny("여행 일정을 넣을");
    await tripSchema2(env);
    let plan = await env.DB.prepare("SELECT * FROM plans WHERE id = ?").bind(r[1]).first();
    if (!plan) return fail3("여행 계획을 찾을 수 없어요.", 404);
    let b = await req.json().catch(() => ({})),
      list = (Array.isArray(b.items) ? b.items : []).slice(0, 200),
      stmts = [];
    // 추천으로 넣었던 일정(kind 있는 것)은 새 계획으로 바꿔요. 직접 넣은 일정은 그대로
    if (b.replace)
      stmts.push(
        env.DB.prepare(
          "DELETE FROM plan_items WHERE plan_id = ? AND ((kind <> '' AND kind NOT IN ('log', 'move')) OR suggest <> '')",
        ).bind(plan.id),
      );
    if (b.replaceLog)
      stmts.push(env.DB.prepare("DELETE FROM plan_items WHERE plan_id = ? AND kind IN ('log', 'move')").bind(plan.id));
    // 실제 기록이 계획 날짜·시간 밖이면 계획을 넓혀요
    if (b.extend) {
      let ds = list
          .map((x) => x.date)
          .filter(isDate)
          .sort(),
        sd = plan.start_date,
        ed = plan.end_date,
        sh = plan.start_hour,
        eh = plan.end_hour;
      if (ds.length) {
        if (ds[0] < sd) sd = ds[0];
        if (ds[ds.length - 1] > ed) ed = ds[ds.length - 1];
        sh = Math.min(sh, ...list.map((x) => Math.floor((Number(x.start_min) || 0) / 60)));
        eh = Math.max(eh, ...list.map((x) => Math.min(24, Math.ceil((Number(x.end_min) || 0) / 60))));
        if (sd !== plan.start_date || ed !== plan.end_date || sh !== plan.start_hour || eh !== plan.end_hour) {
          await env.DB.prepare(
            "UPDATE plans SET start_date = ?, end_date = ?, start_hour = ?, end_hour = ? WHERE id = ?",
          )
            .bind(sd, ed, sh, eh, plan.id)
            .run();
          Object.assign(plan, { start_date: sd, end_date: ed, start_hour: sh, end_hour: eh });
        }
      }
    }
    for (let x of list) {
      if (!isDate(x.date) || x.date < plan.start_date || x.date > plan.end_date) continue;
      let s0 = Math.max(0, Math.min(1439, Math.round(Number(x.start_min) || 0))),
        e0 = Math.max(s0 + 10, Math.min(1440, Math.round(Number(x.end_min) || s0 + 60)));
      stmts.push(
        env.DB.prepare(
          "INSERT INTO plan_items (id, plan_id, date, start_min, end_min, title, place, memo, links, place_info, suggest, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, '', ?)",
        ).bind(
          crypto.randomUUID(),
          plan.id,
          x.date,
          s0,
          e0,
          clip(x.title || "", 80) || "일정",
          clip(x.place || "", 120),
          clip(x.memo || "", 1000),
          placeInfo(x.place_info),
          TRIP_THEMES[x.kind] || x.kind === "log" || x.kind === "move" ? x.kind : "",
        ),
      );
    }
    if (stmts.length) await env.DB.batch(stmts);
    return json3({ ok: !0, n: list.length });
  }
  if ((r = p.match(/^\/api\/plan-items\/([\w-]+)\/swap$/)) && m === "POST") {
    if (!user.perms.edit) return deny("여행 일정을 고칠");
    await tripSchema2(env);
    let b = await req.json().catch(() => ({})),
      row = await env.DB.prepare("SELECT * FROM plan_items WHERE id = ?").bind(r[1]).first();
    if (!row) return fail3("일정을 찾을 수 없어요.", 404);
    let pi = b.place_info || {};
    if (!pi.name) return fail3("바꿀 장소를 골라 주세요.");
    await env.DB.prepare(
      "UPDATE plan_items SET title = ?, place = ?, place_info = ?, memo = ?, suggest = '', kind = ?, updated_at = datetime('now') WHERE id = ?",
    )
      .bind(
        clip(b.title || pi.name, 80),
        clip(pi.name, 120),
        placeInfo(pi),
        clip(b.memo || "", 1000),
        TRIP_THEMES[b.kind] && row.kind !== "log" ? b.kind : row.kind || "",
        row.id,
      )
      .run();
    return json3({ ok: !0 });
  }
  return null;
}
// AI 하루 사용량(스크랩 요약과 함께 하루 150번까지)
async function aiDayTake(env) {
  let today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10),
    row = await env.DB.prepare("SELECT value FROM settings WHERE key = '_ai_day'")
      .first()
      .catch(() => null),
    u = {};
  try {
    u = JSON.parse((row && row.value) || "{}");
  } catch {}
  if (u.d !== today) u = { d: today, n: 0 };
  if (u.n >= 150) return false;
  u.n++;
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('_ai_day', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify(u))
    .run()
    .catch(() => {});
  return true;
}

// ================= 여행 실제 기록: 동선(머문 곳) + 장소 기록(사진)으로 일정 채우기 =================
// GET /api/trip/record?from=YYYY-MM-DDTHH:MM&to=...&who=  (KST, 하루 단위로 불러요: 무료 한도 안에서 장소 이름 찾기)
async function tripRecord(env, user, q) {
  if (!user.perms.route) return deny("동선을 볼");
  let from = String(q.get("from") || ""),
    to = String(q.get("to") || ""),
    who = String(q.get("who") || "") || user.who;
  let re = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if (!re.test(from) || !re.test(to) || to <= from) return fail3("출발·도착 시각을 확인해 주세요.");
  if (who !== user.who && !(await canSeeTrack(env, user, who))) return deny("이 가족의 동선을 볼");
  let lo = Math.floor(Date.parse(from + ":00+09:00") / 1e3),
    hi = Math.floor(Date.parse(to + ":00+09:00") / 1e3);
  if (hi - lo > 26 * 3600) return fail3("하루씩 불러 주세요.");
  let pts = tripClean(
    (
      await env.DB.prepare(
        "SELECT tst AS t, lat, lng, acc FROM tracks WHERE who = ? AND tst >= ? AND tst <= ? ORDER BY tst",
      )
        .bind(who, lo, hi)
        .all()
    ).results,
  ).map((r) => ({ t: r.t, lat: r.lat, lng: r.lng }));
  // 머문 곳: 반경 120m 안에서 15분 넘게
  let R = 120,
    MIN = 15 * 60,
    stays = [];
  for (let i = 0; i < pts.length;) {
    let j = i + 1,
      sLat = pts[i].lat,
      sLng = pts[i].lng,
      n = 1;
    while (j < pts.length && distanceM({ lat: sLat / n, lng: sLng / n }, pts[j]) <= R) {
      sLat += pts[j].lat;
      sLng += pts[j].lng;
      n++;
      j++;
    }
    let end = j < pts.length ? pts[j].t : pts[j - 1].t;
    if (end - pts[i].t >= MIN) {
      stays.push({ lat: sLat / n, lng: sLng / n, start: pts[i].t, end });
      i = j;
    } else i++;
  }
  // 가까운 머문 곳끼리 합치기 (잠깐 GPS가 튄 것)
  let merged = [];
  for (let s0 of stays) {
    let last = merged[merged.length - 1];
    if (last && distanceM(last, s0) < 200 && s0.start - last.end < 20 * 60) last.end = s0.end;
    else merged.push({ ...s0 });
  }
  // 집: 설정의 집 위치 근처(300m)에 머문 곳
  let home = await homePoint(env).catch(() => null);
  if (home && Number.isFinite(home.lat)) for (let s0 of merged) if (distanceM(home, s0) < 300) s0.home = true;
  // 장소 기록(사진)
  let d0 = from.slice(0, 10),
    visits = (
      await env.DB.prepare(
        "SELECT id, dt, name, lat, lng, memo, address FROM trips WHERE dt >= ? AND dt <= ? ORDER BY dt",
      )
        .bind(from, to)
        .all()
    ).results;
  let media = visits.length
    ? (
        await env.DB.prepare(
          "SELECT m.id, m.trip_id, m.kind, m.parent_id FROM trips t JOIN media m ON m.trip_id = t.id WHERE t.dt >= ? AND t.dt <= ?",
        )
          .bind(from, to)
          .all()
      ).results
    : [];
  let thumbOf = {},
    photos = {};
  for (let x of media) if (x.kind === "thumb") thumbOf[x.parent_id] = x.id;
  for (let x of media)
    if (x.kind !== "thumb") (photos[x.trip_id] ||= []).push(thumbOf[x.id] || (x.kind === "image" ? x.id : null));
  let sec = (dt) => Math.floor(Date.parse(dt.slice(0, 16) + ":00+09:00") / 1e3);
  let out = merged.map((s0) => ({ ...s0, visits: [] }));
  for (let v of visits) {
    let t = sec(v.dt),
      best = null,
      bd = 1e9;
    for (let s0 of out) {
      let near = v.lat == null ? 0 : distanceM(s0, v),
        inTime = t >= s0.start - 20 * 60 && t <= s0.end + 20 * 60;
      if (inTime && near < 500 && near < bd) {
        best = s0;
        bd = near;
      }
    }
    if (best) best.visits.push(v);
    else out.push({ lat: v.lat, lng: v.lng, start: t, end: t + 30 * 60, visits: [v], only: true });
  }
  out.sort((a, b) => a.start - b.start);
  for (let i = 0; i + 1 < out.length; i++)
    if (out[i].only && out[i].end > out[i + 1].start) out[i].end = Math.max(out[i].start + 600, out[i + 1].start);
  // 이름 붙이기: 장소 기록 > 카카오 근처 장소 > 주소
  let calls = 0,
    kr = (s0) => s0.lat != null && inKorea(s0.lat, s0.lng) && env.KAKAO_REST_KEY;
  let kst = (t) => new Date((t + 9 * 3600) * 1e3),
    minOf = (t) => {
      let d = kst(t);
      return d.getUTCHours() * 60 + d.getUTCMinutes();
    };
  await Promise.all(
    out.map(async (s0) => {
      let len = (s0.end - s0.start) / 60,
        sm = minOf(s0.start),
        em = sm + len;
      s0.night =
        len >= 180 && (em >= 24 * 60 || sm <= 60 || sm >= 21 * 60 || (minOf(s0.end) <= 10 * 60 && sm < 6 * 60));
      if (s0.home && !s0.visits.length) {
        s0.name = "집";
        return;
      }
      if (s0.visits.length) {
        let v = s0.visits[0];
        s0.name = v.name;
        s0.address = v.address || "";
        s0.visit = v.id;
        s0.photos = s0.visits.flatMap((x) => photos[x.id] || []).filter(Boolean);
        s0.memo = s0.visits
          .map((x) => x.memo)
          .filter(Boolean)
          .join("\n");
        return;
      }
      if (!kr(s0) || calls >= 40) return;
      let meal = (sm >= 11 * 60 && sm <= 14 * 60) || (sm >= 17 * 60 && sm <= 20 * 60);
      let code = s0.night ? "AD5" : meal && len <= 150 ? "FD6" : len <= 90 && sm >= 13 * 60 ? "CE7" : "AT4";
      calls += 2;
      let [docs, geo] = await Promise.all([
        kakaoDocs(env, "category.json", {
          category_group_code: code,
          x: s0.lng,
          y: s0.lat,
          radius: code === "AT4" ? 400 : 120,
          sort: "distance",
          size: 5,
        }).catch(() => []),
        fetch("https://dapi.kakao.com/v2/local/geo/coord2address.json?x=" + s0.lng + "&y=" + s0.lat, {
          headers: { Authorization: "KakaoAK " + env.KAKAO_REST_KEY },
        })
          .then((r) => (r.ok ? r.json() : {}))
          .then((j) => (j.documents || [])[0] || {})
          .catch(() => ({})),
      ]);
      let d = docs[0];
      s0.address =
        (geo.road_address && geo.road_address.address_name) || (geo.address && geo.address.address_name) || "";
      if (d) {
        let pp = pickPlace(d);
        s0.name = pp.name;
        s0.category = String(pp.category).split(">").pop().trim();
        s0.place = { ...pp, url: d.place_url || "" };
        s0.code = code;
      } else
        s0.name =
          (geo.road_address && geo.road_address.building_name) ||
          (s0.address ? s0.address.split(" ").slice(-2).join(" ") + " 근처" : "");
    }),
  );
  // 하루 단위 항목으로 (자정 넘으면 나눠요)
  let entries = [],
    prev = null;
  let pushSpan = (base, s, e) => {
    let t = s;
    while (t < e) {
      let d = kst(t),
        day = d.toISOString().slice(0, 10),
        mid = Math.floor(Date.parse(day + "T00:00:00+09:00") / 1e3) + 86400,
        e1 = Math.min(e, mid);
      entries.push({ ...base, date: day, start_min: minOf(t), end_min: e1 === mid ? 1440 : minOf(e1) });
      t = e1;
    }
  };
  for (let s0 of out) {
    if (prev && s0.lat != null && prev.lat != null) {
      let km = distanceM(prev, s0) / 1e3,
        gap = (s0.start - prev.end) / 60;
      if (km >= 1.5 && gap >= 10) {
        let kmh = km / (gap / 60),
          mode = kmh >= 150 ? "✈️" : kmh >= 8 ? "🚗" : "🚶";
        pushSpan(
          {
            kind: "move",
            title: mode + " 이동 · " + (km >= 10 ? Math.round(km) : km.toFixed(1)) + "km",
            place: "",
            memo: (prev.name || "") + " → " + (s0.name || ""),
            place_info: {},
          },
          prev.end,
          s0.start,
        );
      }
    }
    let icon = s0.home
      ? "🏠"
      : s0.night
        ? "🏨"
        : s0.code === "FD6"
          ? "🍽️"
          : s0.code === "CE7"
            ? "☕"
            : s0.visits.length
              ? "📍"
              : "📍";
    let name = s0.name || "머문 곳";
    pushSpan(
      {
        kind: "log",
        title: icon + " " + name,
        place: s0.name || "",
        memo: [
          s0.photos && s0.photos.length ? "📷 사진 " + s0.photos.length + "장" : "",
          s0.category || "",
          s0.memo || "",
        ]
          .filter(Boolean)
          .join(" · "),
        place_info: {
          ...(s0.place || {}),
          name: s0.name || "",
          address: (s0.place && s0.place.address) || s0.address || "",
          category: s0.category || "",
          lat: s0.lat,
          lng: s0.lng,
          visit: s0.visit || "",
          photos: s0.photos || [],
          home: !!s0.home,
        },
        guess: !s0.visits.length && !s0.home,
        night: !!s0.night,
      },
      s0.start,
      s0.end,
    );
    prev = s0;
  }
  return json3({ from, to, points: pts.length, entries: entries.filter((x) => x.end_min - x.start_min >= 5) });
}