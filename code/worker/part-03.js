// worker.js — 조각 3 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: ensureWho, ownerWho, HEALTH_DAY_SQL, familyEvents, migrate24, migrate20, migrate19, migrate18, migrate17, migrate16, migrate15, migrate14, migrate13, migrate12, migrate11, migrate10, migrate8, migrate7, NEARBY_CODES, SIDO_SHORT, placeFood, placeFoodKakao, QUOTA, quotaPeriod, quotaTake, quotaMsg, quotaStatus, quotaOdsay, dayCache, withTimeout, kakaoRating, ratingTest, withKakaoRatings, PARTY_CAT, placeParty, withBlogMentions, withBlogCounts, placeFoodTmap, placeReverse, kakaoDocs, pickPlace, placeSearch, placeNearby, GEO_SOURCES, geoOut, tileProxy, STAY_RADIUS_M, STAY_MIN_MS, distanceM, trackDay, REC, REC_DEFAULT, kstSec2, dayAdd, kstToday, cleanPts, daySteps, sleepFor, AREA_MARGIN_M, polyHas …


async function ensureWho(db, owner) {
  let colsOf = async (t) => {
    try {
      return (await db.prepare("PRAGMA table_info(".concat(t, ")")).all()).results.map((r) => r.name);
    } catch {
      return [];
    }
  };
  for (let t of ["tracks", "rec_signals"]) {
    let c = await colsOf(t);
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
  for (let [t, [create, cols]] of Object.entries(WHO_TABLES)) {
    let c = await colsOf(t);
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
async function ownerWho(env) {
  let v = await env.DB.prepare("SELECT value FROM settings WHERE key = '_owner_member'")
    .first("value")
    .catch(() => null);
  if (v != null) return v;
  let owner = emailList(env.OWNER_EMAIL)[0] || "";
  return (
    (owner
      ? await env.DB.prepare("SELECT id FROM members WHERE lower(email) = ? ORDER BY sort LIMIT 1")
          .bind(owner)
          .first("id")
      : null) || ""
  );
}
var HEALTH_DAY_SQL =
  "CREATE TABLE IF NOT EXISTS health_day (who TEXT NOT NULL, date TEXT NOT NULL, steps INTEGER, hr_avg INTEGER, hr_min INTEGER, hr_n INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY (who, date))";
async function familyEvents(env) {
  let db = env.DB,
    memberId = async (name) =>
      (await db
        .prepare("SELECT id FROM members WHERE name = ? LIMIT 1")
        .bind(name)
        .first("id")
        .catch(() => null)) || "",
    put = (id, title, emoji, cal, date, members = "") => [
      db
        .prepare(
          "UPDATE events SET title = ?, emoji = ?, cal = ?, date = ?, leap = 0, repeat_rule = 'yearly', updated_at = datetime('now') WHERE id = ?",
        )
        .bind(title, emoji, cal, date, id),
      db
        .prepare(
          "INSERT OR IGNORE INTO events (id, title, emoji, cal, date, repeat_rule, members)\n         SELECT ?, ?, ?, ?, ?, 'yearly', ? WHERE NOT EXISTS (SELECT 1 FROM events WHERE title = ?)",
        )
        .bind(id, title, emoji, cal, date, members, title),
    ];
  await db.batch(
    (PERSONAL.evRename || []).map(([title, old]) =>
      db
        .prepare(
          "UPDATE events SET title = ?, updated_at = datetime('now') WHERE title = ? AND NOT EXISTS (SELECT 1 FROM events WHERE title = ?)",
        )
        .bind(title, old, title),
    ),
  );
  let list = [];
  for (let [title, name, date] of PERSONAL.birthdays || [])
    (list.push(
      db
        .prepare(
          "UPDATE events SET date = substr(date, 1, 5) || ?, updated_at = datetime('now') WHERE title = ? AND cal = 'solar' AND substr(date, 6) <> ?",
        )
        .bind(date.slice(5), title, date.slice(5)),
    ),
      list.push(...put("fam-".concat(date), title, "🎂", "solar", date, await memberId(name))));
  for (let [id, title, emoji, cal, date] of PERSONAL.anniv || [])
    list.push(...put("fam-".concat(id), title, emoji, cal, date));
  await db.batch(list);
}
async function migrate24(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS coupons (id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL DEFAULT 0,\n      memo TEXT NOT NULL DEFAULT '', expires TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', thumb TEXT NOT NULL DEFAULT '',\n      used INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS med_claims (id TEXT PRIMARY KEY, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
  ]);
}
async function migrate20(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS app_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, email TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', msg TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', page TEXT NOT NULL DEFAULT '',\n      ua TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0)",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_app_errors_at ON app_errors (at)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS dev_seen (who TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, kind))",
    ),
  ]);
}
async function migrate19(env) {
  try {
    await env.DB.prepare("ALTER TABLE members ADD COLUMN dev_key TEXT NOT NULL DEFAULT ''").run();
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
  await env.DB.prepare("DELETE FROM settings WHERE key = '_owner_member'").run();
  let owner = await ownerWho(env);
  if (
    (await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_owner_member', ?)").bind(owner).run(),
    await ensureWho(env.DB, owner),
    owner)
  )
    for (let t of ["tracks", "rec_signals", "health_sleep", "health_steps", "health_body"])
      await env.DB.prepare("UPDATE OR IGNORE ".concat(t, " SET who = ? WHERE who = ''"))
        .bind(owner)
        .run()
        .catch(() => {});
  await env.DB.batch([
    env.DB.prepare("DROP TABLE IF EXISTS rec_cache"),
    env.DB.prepare(
      "CREATE TABLE rec_cache (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, ver TEXT NOT NULL, sleep_start INTEGER, sleep_end INTEGER,\n      sleep_src TEXT NOT NULL DEFAULT '', work_in INTEGER, work_out INTEGER, PRIMARY KEY (who, date))",
    ),
  ]);
}
async function migrate18(env) {
  try {
    (await env.DB.prepare("ALTER TABLE members ADD COLUMN perm_health INTEGER NOT NULL DEFAULT 0").run(),
      await env.DB.prepare("UPDATE members SET perm_health = perm_route").run());
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
}
async function migrate17(env) {
  try {
    await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN work_min INTEGER").run();
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS rec_months (ym TEXT PRIMARY KEY, wage INTEGER, required_h REAL, max_h REAL, ot_h REAL, ot_pay INTEGER,\n    updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  ).run();
}
async function migrate16(env) {
  try {
    await env.DB.prepare("ALTER TABLE rec_days ADD COLUMN work_clear INTEGER NOT NULL DEFAULT 0").run();
  } catch (err) {
    if (!/duplicate column/i.test(String(err && err.message))) throw err;
  }
}
async function migrate15(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (datetime('now')),\n      email TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '')",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_activity_email ON activity (email, at)"),
  ]);
}
async function migrate14(env) {
  for (let sql of [
    "ALTER TABLE accounts ADD COLUMN split INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE ledger ADD COLUMN scope TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE ledger_repeat ADD COLUMN scope TEXT NOT NULL DEFAULT ''",
  ])
    try {
      await env.DB.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  if (
    (await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL,\n    sort INTEGER NOT NULL DEFAULT 0, UNIQUE (type, name))",
    ).run(),
    !(await env.DB.prepare("SELECT COUNT(*) AS n FROM categories").first("n")))
  )
    for (let type of ["expense", "income"]) {
      let names = (DEFAULT_CATS && DEFAULT_CATS[type]) || [];
      for (let i = 0; i < names.length; i++)
        try {
          await env.DB.prepare("INSERT OR IGNORE INTO categories (id, type, name, sort) VALUES (?, ?, ?, ?)")
            .bind("cat-".concat(type, "-").concat(i), type, names[i], i + 1)
            .run();
        } catch (err) {
          console.error("기본 분류 넣기 실패:", err && err.message);
        }
    }
  let accs = ((await env.DB.prepare("SELECT id, name FROM accounts").all()).results || []).filter((a) =>
    /삼성\s*[14]$/.test(a.name || ""),
  );
  for (let a of accs) await env.DB.prepare("UPDATE accounts SET split = 1 WHERE id = ?").bind(a.id).run();
}
async function migrate13(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS health_sleep (end_tst INTEGER PRIMARY KEY, start_tst INTEGER NOT NULL,\n      asleep_min INTEGER NOT NULL DEFAULT 0, stages TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS health_steps (start_tst INTEGER NOT NULL, end_tst INTEGER NOT NULL, count INTEGER NOT NULL,\n      PRIMARY KEY (start_tst, end_tst))",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS health_body (tst INTEGER NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (tst, kind))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_health_sleep_start ON health_sleep (start_tst)"),
  ]);
}
async function migrate12(env) {
  for (let sql of [
    "ALTER TABLE rec_days ADD COLUMN leave_h INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE rec_days ADD COLUMN leave_note TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE rec_days ADD COLUMN extra_min INTEGER NOT NULL DEFAULT 0",
  ])
    try {
      await env.DB.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  await env.DB.prepare("UPDATE rec_days SET leave_h = 8 WHERE off = 1 AND leave_h = 0").run();
}
async function migrate11(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rec_cfg (key TEXT PRIMARY KEY, value TEXT NOT NULL)"),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS rec_days (date TEXT PRIMARY KEY, sleep_start INTEGER, sleep_end INTEGER,\n      work_in INTEGER, work_out INTEGER, off INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS rec_cache (date TEXT PRIMARY KEY, ver TEXT NOT NULL, sleep_start INTEGER, sleep_end INTEGER,\n      sleep_src TEXT NOT NULL DEFAULT '', work_in INTEGER, work_out INTEGER)",
    ),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS rec_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, kind TEXT NOT NULL,\n      UNIQUE (tst, kind))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_rec_signals ON rec_signals (tst)"),
  ]);
}
async function migrate10(env) {
  for (let sql of [
    "ALTER TABLE plans ADD COLUMN start_hour INTEGER NOT NULL DEFAULT 9",
    "ALTER TABLE plans ADD COLUMN end_hour INTEGER NOT NULL DEFAULT 18",
    "ALTER TABLE plans ADD COLUMN lat REAL",
    "ALTER TABLE plans ADD COLUMN lng REAL",
    "ALTER TABLE plan_items ADD COLUMN place_info TEXT NOT NULL DEFAULT '{}'",
  ])
    try {
      await env.DB.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
}
async function migrate8(env) {
  await env.DB.batch([
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS sms_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, bank TEXT NOT NULL,\n      kind TEXT NOT NULL, amount INTEGER NOT NULL, merchant TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '',\n      balance INTEGER, tx_at TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (bank, account, tx_at, amount, kind))",
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_inbox (status, tx_at)"),
  ]);
}
async function migrate7(env) {
  for (let sql of [
    "ALTER TABLE weekly ADD COLUMN start_min INTEGER NOT NULL DEFAULT -1",
    "ALTER TABLE weekly ADD COLUMN end_min INTEGER NOT NULL DEFAULT -1",
  ])
    try {
      await env.DB.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  await env.DB.prepare("UPDATE weekly SET start_min = start_h * 60, end_min = end_h * 60 WHERE start_min < 0").run();
}
var NEARBY_CODES = [
    "FD6",
    "CE7",
    "MT1",
    "CS2",
    "HP8",
    "PM9",
    "BK9",
    "AT4",
    "SW8",
    "PK6",
    "OL7",
    "SC4",
    "AC5",
    "CT1",
    "PO3",
    "AD5",
    "PS3",
    "AG2",
  ],
  SIDO_SHORT = {
    서울특별시: "서울",
    부산광역시: "부산",
    대구광역시: "대구",
    인천광역시: "인천",
    광주광역시: "광주",
    대전광역시: "대전",
    울산광역시: "울산",
    세종특별자치시: "세종",
    경기도: "경기",
    강원특별자치도: "강원",
    강원도: "강원",
    충청북도: "충북",
    충청남도: "충남",
    전북특별자치도: "전북",
    전라북도: "전북",
    전라남도: "전남",
    경상북도: "경북",
    경상남도: "경남",
    제주특별자치도: "제주",
  };
async function placeFood(env, url) {
  let lat = Number(url.searchParams.get("lat")),
    lng = Number(url.searchParams.get("lng")),
    radius = Math.min(5e3, Math.max(50, Math.round(Number(url.searchParams.get("radius")) || 500)));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("위치를 먼저 넣어 주세요.");
  let res =
    url.searchParams.get("src") === "tmap"
      ? await placeFoodTmap(env, lat, lng, radius)
      : await placeFoodKakao(env, lat, lng, radius);
  if (!res.ok || !res.list) return res.resp;
  let top = res.list.slice(0, 20);
  return (
    await Promise.all([withBlogCounts(env, top), withKakaoRatings(env, top, url.searchParams.get("src") === "tmap")]),
    json3(res.list)
  );
}
async function placeFoodKakao(env, lat, lng, radius) {
  if (!env.KAKAO_REST_KEY)
    return {
      resp: fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409),
    };
  try {
    let pages = await Promise.all(
        [1, 2, 3].map((page) =>
          kakaoDocs(env, "category.json", {
            category_group_code: "FD6",
            x: lng,
            y: lat,
            radius: Math.min(2e4, radius),
            sort: "accuracy",
            size: 15,
            page,
          }).catch(() => []),
        ),
      ),
      seen = new Map();
    for (let d of pages.flat()) {
      let pl = pickPlace(d);
      !seen.has(pl.id) && pl.distance <= radius && seen.set(pl.id, pl);
    }
    return { ok: !0, list: [...seen.values()] };
  } catch (err) {
    return { resp: fail3("카카오 장소 검색 오류: ".concat(err.message), 502) };
  }
}
var QUOTA = {
    odsay: { limit: 900, name: "대중교통(ODsay)", free: 1e3 },
    navi: { limit: 9e3, name: "자동차 길찾기(카카오)", free: 1e4 },
    tmap: { limit: 900, name: "도보 길찾기(TMAP)", free: 1e3 },
    daum: { limit: 25e3, name: "블로그 검색(다음)", free: 3e4 },
    vision: { limit: 900, name: "사진 글자 읽기(Google Vision)", free: 1e3, month: !0 },
    opinet: { limit: 280, name: "주유소 가격(오피넷)", free: 300 },
  },
  quotaPeriod = (q) => (q && q.month ? new Date(Date.now() - 8 * 36e5).toISOString().slice(0, 7) : kstToday());
async function quotaTake(env, api, n = 1) {
  let q = QUOTA[api];
  if (!q) return !0;
  let day = quotaPeriod(q);
  try {
    return (
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS api_usage (day TEXT NOT NULL, api TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, api))",
      ).run(),
      ((await env.DB.prepare("SELECT n FROM api_usage WHERE day = ? AND api = ?").bind(day, api).first("n")) || 0) + n >
      q.limit
        ? !1
        : (await env.DB.prepare(
            "INSERT INTO api_usage (day, api, n) VALUES (?, ?, ?) ON CONFLICT(day, api) DO UPDATE SET n = n + excluded.n",
          )
            .bind(day, api, n)
            .run(),
          !0)
    );
  } catch (err) {
    return (console.error("quota:", err && err.message), !1);
  }
}
var quotaMsg = (api) =>
  "오늘 "
    .concat(QUOTA[api].name, " 무료 사용량(하루 ")
    .concat(QUOTA[api].limit, "회로 제한)을 다 썼어요. 내일 0시에 다시 돼요.");
async function quotaStatus(env) {
  let day = kstToday(),
    rows = [];
  try {
    rows = (
      await env.DB.prepare("SELECT day, api, n FROM api_usage WHERE day = ? OR day = ?")
        .bind(day, quotaPeriod({ month: !0 }))
        .all()
    ).results.filter((r) => r.day === quotaPeriod(QUOTA[r.api]));
  } catch {
    rows = [];
  }
  let used = Object.fromEntries(rows.map((r) => [r.api, r.n]));
  return json3({
    day,
    apis: Object.fromEntries(
      Object.entries(QUOTA).map(([k, v]) => [k, { used: used[k] || 0, limit: v.limit, name: v.name }]),
    ),
  });
}
async function quotaOdsay(req, env) {
  let b = await req.json().catch(() => ({})),
    n = Math.min(10, Math.max(1, Math.round(Number(b.n) || 1))),
    ok = await quotaTake(env, "odsay", n);
  return json3(ok ? { ok: !0 } : { ok: !1, error: quotaMsg("odsay") });
}
async function dayCache(key, fn) {
  let cache = typeof caches < "u" ? caches.default : null,
    req = new Request("https://cache.life-log/".concat(key));
  if (cache) {
    let hit = await cache.match(req).catch(() => null);
    if (hit) return hit.json();
  }
  let v = await fn();
  return (
    cache &&
      v !== void 0 &&
      !(v && v.err) &&
      (await cache
        .put(
          req,
          new Response(JSON.stringify(v), {
            headers: { "content-type": "application/json", "cache-control": "max-age=86400" },
          }),
        )
        .catch(() => {})),
    v
  );
}
var withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
async function kakaoRating(id) {
  let tries = [
      "https://place-api.map.kakao.com/places/tab/reviews/kakaomap/".concat(
        id,
        "?order=RECOMMENDED&only_photo_review=false",
      ),
      "https://place.map.kakao.com/places/tab/reviews/kakaomap/".concat(
        id,
        "?order=RECOMMENDED&only_photo_review=false",
      ),
      "https://place.map.kakao.com/main/v/".concat(id),
    ],
    errs = [];
  for (let u of tries)
    try {
      let res = await withTimeout(
        fetch(u, {
          headers: {
            accept: "application/json, text/plain, */*",
            "accept-language": "ko-KR,ko;q=0.9",
            origin: "https://place.map.kakao.com",
            referer: "https://place.map.kakao.com/".concat(id),
            pf: "web",
            "user-agent":
              "Mozilla/5.0 (Linux; Android 14; SM-F956N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
          },
        }),
        4500,
      );
      if (!res.ok) {
        errs.push("".concat(new URL(u).host, ":").concat(res.status));
        continue;
      }
      let j = await res.json().catch(() => null);
      if (!j) {
        errs.push("".concat(new URL(u).host, ":not-json"));
        continue;
      }
      let sc =
        j.score_set ||
        (j.basicInfo &&
          j.basicInfo.feedback && {
            average_score: j.basicInfo.feedback.scorecnt
              ? j.basicInfo.feedback.scoresum / j.basicInfo.feedback.scorecnt
              : null,
            review_count: j.basicInfo.feedback.comntcnt,
          }) ||
        null;
      if (sc && sc.average_score != null) return { rating: sc.average_score, reviews: sc.review_count ?? null };
      errs.push("".concat(new URL(u).host, ":no-score"));
    } catch (err) {
      errs.push("".concat(new URL(u).host, ":").concat(err.message));
    }
  return { err: errs.join(", ") };
}
async function ratingTest(url) {
  let id = (url.searchParams.get("id") || "").replace(/\D/g, "");
  return id ? json3({ id, result: await kakaoRating(id) }) : fail3("id(카카오 장소 번호)를 넣어 주세요.");
}
async function withKakaoRatings(env, list, needMatch) {
  list.length &&
    (await Promise.all(
      list.map(async (p) => {
        try {
          let id = needMatch ? "" : p.id;
          if (
            (needMatch &&
              env.KAKAO_REST_KEY &&
              ((id = await dayCache(
                "kmatch/"
                  .concat(encodeURIComponent(p.name), "/")
                  .concat(p.lat.toFixed(4), ",")
                  .concat(p.lng.toFixed(4)),
                async () => {
                  let docs = await kakaoDocs(env, "keyword.json", {
                      query: p.name,
                      x: p.lng,
                      y: p.lat,
                      radius: 300,
                      sort: "distance",
                      size: 3,
                    }),
                    norm = (x) => String(x).replace(/\s+/g, ""),
                    d =
                      docs.find(
                        (x) => norm(x.place_name).includes(norm(p.name)) || norm(p.name).includes(norm(x.place_name)),
                      ) || null;
                  return d ? String(d.id) : "";
                },
              )),
              id && (p.kakao_id = id)),
            !id)
          )
            return;
          let r = await dayCache("krate/".concat(id), () => kakaoRating(id));
          r && r.rating != null
            ? ((p.rating = Math.round(Number(r.rating) * 10) / 10), (p.reviews = Number(r.reviews) || 0))
            : r && r.err && (p.rating_err = r.err);
        } catch {}
      }),
    ));
}
var PARTY_CAT = {
  한식: "한식",
  중식: "중식",
  일식: "일식",
  양식: "양식",
  고기: "육류,고기",
  해산물: "해물,생선",
  술집: "술집",
};
async function placeParty(env, url) {
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  let q = url.searchParams,
    lat = Number(q.get("lat")),
    lng = Number(q.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("지도에 핀을 꽂아 주세요.");
  let radius = Math.min(5e3, Math.max(200, Math.round(Number(q.get("radius")) || 1500))),
    menu =
      String(q.get("menu") || "")
        .trim()
        .slice(0, 20) || "회식",
    people = Math.min(200, Math.max(1, Math.round(Number(q.get("n")) || 10))),
    room = ["no", "want", "must"].includes(q.get("room")) ? q.get("room") : "want",
    near = { x: lng, y: lat, radius, category_group_code: "FD6", sort: "accuracy", size: 15 },
    catWord = PARTY_CAT[menu] || "",
    query = catWord ? "".concat(menu === "고기" ? "고기" : menu, " 맛집") : menu,
    base,
    roomDocs = [];
  try {
    ((base = (
      await Promise.all(
        [1, 2, 3].map((page) => kakaoDocs(env, "keyword.json", { ...near, query, page }).catch(() => [])),
      )
    ).flat()),
      room !== "no" &&
        (roomDocs = (
          await Promise.all(
            [1, 2].map((page) =>
              kakaoDocs(env, "keyword.json", { ...near, query: "".concat(menu, " 룸"), page }).catch(() => []),
            ),
          )
        ).flat()));
  } catch (err) {
    return fail3("카카오 장소 검색 오류: ".concat(err.message), 502);
  }
  let roomIds = new Set(roomDocs.map((d) => String(d.id))),
    seen = new Map();
  for (let d of [...base, ...roomDocs]) {
    let pl = pickPlace(d);
    seen.has(pl.id) ||
      pl.distance > radius ||
      (catWord && !pl.category.includes(catWord) && !pl.name.includes(menu)) ||
      seen.set(pl.id, {
        ...pl,
        url: d.place_url || "https://place.map.kakao.com/".concat(pl.id),
        room_hit: roomIds.has(pl.id),
      });
  }
  let all = [...seen.values()],
    list = (room === "no" ? all : [...all.filter((x) => x.room_hit), ...all.filter((x) => !x.room_hit)]).slice(0, 12);
  let bus = q.get("bus") === "1";
  await Promise.all([
    withKakaoRatings(env, list, !1),
    withBlogMentions(env, list, "룸", "blog_room"),
    withBlogMentions(env, list, people >= 12 ? "단체" : "회식", "blog_party"),
  ]);
  let lg = (v) => Math.log10(1 + (Number(v) || 0));
  for (let p of list) {
    let rs = (p.room_hit ? 2 : 0) + ((p.blog_room || 0) >= 10 ? 2 : (p.blog_room || 0) >= 3 ? 1 : 0);
    ((p.room_score = rs), (p.room_guess = rs >= 3 ? "high" : rs >= 1 ? "maybe" : "unknown"));
    let s =
      ((p.rating != null && (p.reviews || 0) >= 3 ? p.rating : 3.6) - 3) * 2 +
      lg(p.reviews) * 0.8 +
      lg(p.blog_party) * (people >= 8 ? 1.4 : 0.8);
    (room === "want" && (s += rs * 0.6),
      room === "must" && (s += rs * 1.5 - (rs === 0 ? 3 : 0)),
      (s -= (p.distance / radius) * 1.2),
      !catWord && (p.category.includes(menu) || p.name.includes(menu)) && (s += 1.5),
      (p.score = Math.round(s * 100) / 100));
    let why = [];
    (p.rating != null && why.push("★".concat(p.rating.toFixed(1), "(").concat(p.reviews || 0, ")")),
      p.blog_party && why.push("".concat(people >= 12 ? "단체" : "회식", " 후기 ").concat(p.blog_party)),
      p.room_guess !== "unknown" && why.push(p.room_guess === "high" ? "룸 가능성 높음" : "룸 있을 수도"),
      (p.why = why.join(" · ")));
  }
  return (list.sort((a, b) => b.score - a.score), json3({ menu, people, room, bus, radius, found: all.length, list }));
}
async function withBlogMentions(env, list, word, field) {
  !env.KAKAO_REST_KEY ||
    !list.length ||
    ((await quotaTake(env, "daum", list.length)) &&
      (await Promise.all(
        list.map(async (p) => {
          let dong = (
              String(p.address || "")
                .split(" ")
                .find((w) => /[동읍면리가]$/.test(w)) || ""
            ).replace(/\d+가$/, ""),
            qq = "".concat(p.name, " ").concat(dong, " ").concat(word).trim();
          try {
            let n = await dayCache("blogw/".concat(encodeURIComponent(qq)), async () => {
              let r = await fetch(
                "https://dapi.kakao.com/v2/search/blog?size=1&query=".concat(encodeURIComponent(qq)),
                { headers: { Authorization: "KakaoAK ".concat(env.KAKAO_REST_KEY) } },
              );
              if (!r.ok) return;
              let j = await r.json();
              return Number((j.meta && j.meta.total_count) || 0);
            });
            n != null && (p[field] = n);
          } catch {}
        }),
      )));
}
async function withBlogCounts(env, list) {
  if (!env.KAKAO_REST_KEY || !list.length || !(await quotaTake(env, "daum", list.length))) return;
  let cache = typeof caches < "u" ? caches.default : null;
  await Promise.all(
    list.map(async (p) => {
      let dong = (
          String(p.address || "")
            .split(" ")
            .find((w) => /[동읍면리가]$/.test(w)) || ""
        ).replace(/\d+가$/, ""),
        q = "".concat(p.name, " ").concat(dong).trim(),
        key = new Request("https://cache.life-log/blog?q=".concat(encodeURIComponent(q)));
      try {
        let hit = cache && (await cache.match(key));
        if (hit) {
          p.blogs = Number(await hit.text());
          return;
        }
        let r = await fetch("https://dapi.kakao.com/v2/search/blog?size=1&query=".concat(encodeURIComponent(q)), {
          headers: { Authorization: "KakaoAK ".concat(env.KAKAO_REST_KEY) },
        });
        if (!r.ok) return;
        let j = await r.json();
        ((p.blogs = Number((j.meta && j.meta.total_count) || 0)),
          cache &&
            (await cache.put(key, new Response(String(p.blogs), { headers: { "cache-control": "max-age=86400" } }))));
      } catch {}
    }),
  );
}
async function placeFoodTmap(env, lat, lng, radius) {
  if (!env.TMAP_KEY)
    return { resp: fail3("걸어가는 길 안내(TMAP) 키가 아직 없어요. 차·대중교통 길은 그대로 쓸 수 있어요.", 409) };
  if (!(await quotaTake(env, "tmap", 1))) return { resp: fail3(quotaMsg("tmap"), 429) };
  let qs = new URLSearchParams({
      version: "1",
      format: "json",
      searchKeyword: "음식점",
      searchType: "all",
      searchtypCd: "A",
      centerLat: String(lat),
      centerLon: String(lng),
      radius: String(Math.min(33, Math.max(1, Math.ceil(radius / 1e3)))),
      reqCoordType: "WGS84GEO",
      resCoordType: "WGS84GEO",
      multiPoint: "N",
      count: "60",
      page: "1",
    }),
    r = await fetch("https://apis.openapi.sk.com/tmap/pois?".concat(qs), {
      headers: { appKey: String(env.TMAP_KEY).trim(), accept: "application/json" },
    });
  if (r.status === 204) return { ok: !0, list: [] };
  let j = await r.json().catch(() => ({}));
  if (!r.ok)
    return {
      resp: fail3(
        "TMAP 장소 검색 오류 ("
          .concat(r.status)
          .concat(j.error && j.error.message ? " ".concat(j.error.message) : "", ")"),
        502,
      ),
    };
  let list = (((j.searchPoiInfo || {}).pois || {}).poi || []).map((p) => {
      let pl = { lat: Number(p.noorLat || p.frontLat), lng: Number(p.noorLon || p.frontLon) },
        road = ((p.newAddressList || {}).newAddress || [])[0];
      return {
        id: String(p.id || ""),
        name: p.name || "",
        category: [p.middleBizName, p.lowerBizName, p.detailBizName].filter(Boolean).join(" > ") || "음식점",
        address: [p.upperAddrName, p.middleAddrName, p.lowerAddrName, p.detailAddrName].filter(Boolean).join(" "),
        road: (road && road.fullAddressRoad) || "",
        phone: p.telNo || "",
        lat: pl.lat,
        lng: pl.lng,
        distance: Math.round(distM({ lat, lng }, pl)),
      };
    }),
    seen = new Set();
  return {
    ok: !0,
    list: list.filter((p) => Number.isFinite(p.lat) && p.distance <= radius && !seen.has(p.name) && seen.add(p.name)),
  };
}
async function placeReverse(env, url) {
  let lat = Number(url.searchParams.get("lat")),
    lng = Number(url.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("위치를 먼저 넣어 주세요.");
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  let geo = async (path) => {
      let r = await fetch("https://dapi.kakao.com/v2/local/geo/".concat(path, "?x=").concat(lng, "&y=").concat(lat), {
        headers: { Authorization: "KakaoAK ".concat(env.KAKAO_REST_KEY) },
      });
      return r.ok ? (await r.json()).documents || [] : [];
    },
    [addrs, regs] = await Promise.all([geo("coord2address.json"), geo("coord2regioncode.json")]),
    a = addrs[0] || {},
    road = a.road_address || null,
    jibun = a.address || null,
    h = regs.find((x) => x.region_type === "H") || regs[0] || {},
    region = [SIDO_SHORT[h.region_1depth_name] || h.region_1depth_name || "", h.region_2depth_name]
      .filter(Boolean)
      .join(" "),
    base = {
      id: "",
      lat,
      lng,
      distance: 0,
      address: jibun ? jibun.address_name : "",
      road: road ? road.address_name : "",
    },
    candidates = [];
  return (
    road && road.building_name && candidates.push({ ...base, name: road.building_name, category: "건물" }),
    road && candidates.push({ ...base, name: road.address_name, category: "도로명 주소" }),
    jibun && candidates.push({ ...base, name: jibun.address_name, category: "지번 주소" }),
    h.region_3depth_name &&
      candidates.push({ ...base, name: "".concat(region, " ").concat(h.region_3depth_name).trim(), category: "동네" }),
    json3({ region, dong: h.region_3depth_name || "", address: base.address, road: base.road, candidates })
  );
}
async function kakaoDocs(env, path, params) {
  let qs = new URLSearchParams(params).toString(),
    r = await fetch("https://dapi.kakao.com/v2/local/search/".concat(path, "?").concat(qs), {
      headers: { Authorization: "KakaoAK ".concat(env.KAKAO_REST_KEY) },
    });
  if (!r.ok) throw new Error("kakao ".concat(r.status));
  return (await r.json()).documents || [];
}
var pickPlace = (d) => ({
  id: String(d.id || ""),
  name: d.place_name || "",
  category: d.category_name || "",
  address: d.address_name || "",
  road: d.road_address_name || "",
  phone: d.phone || "",
  lat: Number(d.y),
  lng: Number(d.x),
  distance: Math.round(Number(d.distance) || 0),
});
async function placeSearch(env, url) {
  let q = (url.searchParams.get("q") || "").trim().slice(0, 60),
    lat = Number(url.searchParams.get("lat")),
    lng = Number(url.searchParams.get("lng"));
  if (!q) return fail3("검색할 이름을 입력해 주세요.");
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  let params = { query: q, size: 15 };
  Number.isFinite(lat) && Number.isFinite(lng) && Object.assign(params, { x: lng, y: lat, sort: "distance" });
  try {
    let [kw, ad] = await Promise.all([
        kakaoDocs(env, "keyword.json", params),
        kakaoDocs(env, "address.json", { query: q, size: 5 }).catch(() => []),
      ]),
      addrs = ad.map((d) => ({
        id: "addr-".concat(d.x, ",").concat(d.y),
        name: (d.road_address && d.road_address.address_name) || d.address_name || q,
        category:
          d.road_address && d.road_address.building_name ? "주소 · ".concat(d.road_address.building_name) : "주소",
        address: d.address_name || "",
        road: (d.road_address && d.road_address.address_name) || "",
        phone: "",
        lat: Number(d.y),
        lng: Number(d.x),
        distance: 0,
      }));
    return json3([...addrs, ...kw.map(pickPlace)]);
  } catch {
    return fail3("장소 검색 서버 응답이 올바르지 않아요. 잠시 후 다시 시도해 주세요.", 502);
  }
}
async function placeNearby(env, url) {
  let lat = Number(url.searchParams.get("lat")),
    lng = Number(url.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("위치를 먼저 넣어 주세요.");
  if (!env.KAKAO_REST_KEY)
    return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
  let groups = await Promise.all(
      NEARBY_CODES.map((code) =>
        kakaoDocs(env, "category.json", {
          category_group_code: code,
          x: lng,
          y: lat,
          radius: 100,
          sort: "distance",
          size: 15,
        }).catch(() => []),
      ),
    ),
    seen = new Map();
  for (let d of groups.flat()) {
    let place = pickPlace(d);
    place.distance <= 100 && !seen.has(place.id) && seen.set(place.id, place);
  }
  let list = [...seen.values()].sort((a, b) => a.distance - b.distance).slice(0, 30);
  return json3(list);
}
var GEO_SOURCES = {
  kr: [
    "https://cdn.jsdelivr.net/gh/southkorea/southkorea-maps@master/kostat/2018/json/skorea-municipalities-2018-geo.json",
    "https://raw.githubusercontent.com/southkorea/southkorea-maps/master/kostat/2018/json/skorea-municipalities-2018-geo.json",
  ],
  world: [
    "https://cdn.jsdelivr.net/gh/datasets/geo-countries@master/data/countries.geojson",
    "https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson",
  ],
};
async function geoOut(kind) {
  let cache = caches.default,
    key = new Request("https://geo.life-log.internal/".concat(kind)),
    hit = await cache.match(key);
  if (hit) return hit;
  for (let url of GEO_SOURCES[kind])
    try {
      let r = await fetch(url);
      if (!r.ok) continue;
      let body = await r.text(),
        headers = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=604800" };
      return (await cache.put(key, new Response(body, { headers })), new Response(body, { headers }));
    } catch {}
  return fail3("지도 경계 자료를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
}
async function tileProxy(env, src, z, x, y) {
  let url;
  if ((!env.VWORLD_KEY && !env.MAPTILER_KEY) || (src !== "vworld" && !env.MAPTILER_KEY))
    return new Response(null, {
      status: 302,
      headers: {
        location: "https://a.basemaps.cartocdn.com/rastertiles/voyager/"
          .concat(z, "/")
          .concat(x, "/")
          .concat(y, ".png"),
        "cache-control": "public, max-age=86400",
      },
    });
  if (src === "vworld") {
    if (!env.VWORLD_KEY) return fail3("VWORLD_KEY가 설정되지 않았어요.", 500);
    url = "https://api.vworld.kr/req/wmts/1.0.0/"
      .concat(env.VWORLD_KEY, "/Base/")
      .concat(z, "/")
      .concat(y, "/")
      .concat(x, ".png");
  } else {
    if (!env.MAPTILER_KEY) return fail3("MAPTILER_KEY가 설정되지 않았어요.", 500);
    url = "https://api.maptiler.com/maps/streets-v2/256/"
      .concat(z, "/")
      .concat(x, "/")
      .concat(y, ".png?key=")
      .concat(env.MAPTILER_KEY);
  }
  let r = await fetch(url, {
    headers: { Referer: (globalThis.__selfOrigin || "") + "/", Origin: globalThis.__selfOrigin || "" },
  });
  if (!r.ok) {
    let why = (await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    return new Response("tile error ".concat(r.status, " ").concat(why), {
      status: r.status === 404 ? 404 : 502,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return new Response(r.body, {
    headers: {
      "content-type": r.headers.get("content-type") || "image/png",
      "cache-control": "private, max-age=86400",
    },
  });
}
var STAY_RADIUS_M = 80,
  STAY_MIN_MS = 600 * 1e3;
function distanceM(a, b) {
  let toR = Math.PI / 180,
    dLat = (b.lat - a.lat) * toR,
    dLng = (b.lng - a.lng) * toR,
    h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371e3 * Math.asin(Math.sqrt(h));
}
async function trackDay(env, day, who) {
  if (!isDate(day)) return fail3("날짜가 올바르지 않습니다.");
  let points = cleanPts(
      (
        await env.DB.prepare(
          "SELECT tst AS t, lat, lng, acc FROM tracks WHERE who = ? AND tst >= ? AND tst < ? ORDER BY tst",
        )
          .bind(
            who,
            Math.floor(Date.parse(day + "T00:00:00+09:00") / 1e3),
            Math.floor(Date.parse(day + "T00:00:00+09:00") / 1e3) + 86400,
          )
          .all()
      ).results,
    ).map((r) => ({ t: r.t, lat: r.lat, lng: r.lng })),
    stays = [],
    i = 0;
  for (; i < points.length;) {
    let j = i + 1;
    for (; j < points.length && distanceM(points[i], points[j]) <= STAY_RADIUS_M;) j++;
    let last = j - 1,
      end = j < points.length ? points[j].t : points[last].t,
      span = (end - points[i].t) * 1e3;
    if ((last > i || j < points.length) && span >= STAY_MIN_MS) {
      let sLat = 0,
        sLng = 0;
      for (let k = i; k <= last; k++) ((sLat += points[k].lat), (sLng += points[k].lng));
      let n = last - i + 1;
      (stays.push({ lat: sLat / n, lng: sLng / n, start: points[i].t, end, minutes: Math.round(span / 6e4) }), (i = j));
    } else i++;
  }
  return json3({ day, points: points.map((p) => ({ lat: p.lat, lng: p.lng, t: p.t })), stays });
}
var REC = {
    sleepRadiusM: 150,
    ignoreMin: 15,
    minStayMin: 120,
    maxAcc: 150,
    cacheBatch: 10,
    edgeMin: 3,
    edgeStart: PERSONAL.edgeStart || "2000-01-01",
  },
  REC_DEFAULT = { wage: PERSONAL.wage || 0, threshold: 14, areas: null },
  kstSec2 = (date, h, mi = 0) =>
    Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h - 9, mi) / 1e3),
  dayAdd = (date, n) => {
    let t = new Date("".concat(date, "T00:00:00Z"));
    return (t.setUTCDate(t.getUTCDate() + n), t.toISOString().slice(0, 10));
  },
  kstToday = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
function cleanPts(pts) {
  let ok = pts.filter((p) => p.acc == null || p.acc <= REC.maxAcc),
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
    (prev && p.t > prev.t && distanceM(prev, p) / (p.t - prev.t) > 55) || out.push(p);
  }
  return out;
}
function daySteps(list) {
  let whole = 0,
    per = new Map();
  for (let r of list) {
    let len = r.end_tst - r.start_tst,
      fromMidnight = (r.start_tst + 9 * 3600) % 86400 === 0;
    if (len <= 0 || len >= 20 * 3600 || fromMidnight) {
      whole = Math.max(whole, r.count);
      continue;
    }
    let mins = Math.max(1, Math.ceil(len / 60)),
      v = r.count / mins,
      m0 = Math.floor(r.start_tst / 60);
    for (let k = 0; k < mins; k++) per.set(m0 + k, Math.max(per.get(m0 + k) || 0, v));
  }
  let sum = 0;
  for (let v of per.values()) sum += v;
  return Math.round(Math.max(sum, whole));
}
function sleepFor(pts, date, signals = [], watch = []) {
  let w = watchSleep(watch, date);
  if (w) return w;
  let night = kstSec2(dayAdd(date, -1), 22),
    latest = kstSec2(date, 5),
    ignore = REC.ignoreMin * 60,
    minStay = REC.minStayMin * 60,
    windowEnd = kstSec2(date, 14),
    gps = null,
    bestLen = 0,
    first = pts.findIndex((p) => p.t >= night);
  first < 0 && (first = pts.length);
  let i = Math.max(0, first - 1);
  for (; i < pts.length;) {
    let start = Math.max(pts[i].t, night);
    if (start > latest) break;
    let a = pts[i],
      away = null,
      awayIdx = -1,
      end = null,
      dep = -1;
    for (let k = i + 1; k < pts.length; k++) {
      let p = pts[k];
      if (distanceM(a, p) > REC.sleepRadiusM) {
        if (away === null) ((away = p.t), (awayIdx = k));
        else if (p.t - away > ignore) {
          ((end = away), (dep = awayIdx));
          break;
        }
      } else if (away !== null) {
        if (p.t - away > ignore) {
          ((end = away), (dep = awayIdx));
          break;
        }
        away = null;
      }
    }
    end === null && away !== null && ((end = away), (dep = awayIdx));
    let len = (end === null ? windowEnd : end) - start;
    if ((len >= minStay && len > bestLen && ((gps = { start, end }), (bestLen = len)), end === null)) break;
    i = dep > i ? dep : i + 1;
  }
  let wake = signals.find((s) => s.kind === "wake" && s.t >= kstSec2(date, 3) && s.t <= kstSec2(date, 14)),
    sleeps = signals.filter(
      (s) => s.kind === "sleep" && s.t >= kstSec2(dayAdd(date, -1), 18) && s.t <= (wake ? wake.t : latest),
    ),
    sleep = sleeps[sleeps.length - 1];
  return !wake && !sleep
    ? gps
      ? { ...gps, src: "gps" }
      : null
    : { start: sleep ? sleep.t : gps ? gps.start : null, end: wake ? wake.t : gps ? gps.end : null, src: "signal" };
}
var AREA_MARGIN_M = 0;
function polyHas(pts, lat, lng) {
  let inside = !1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    let [yi, xi] = pts[i],
      [yj, xj] = pts[j];
    yi > lat != yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
function edgeDistM(pts, lat, lng) {
  let kx = 111320 * Math.cos((lat * Math.PI) / 180),
    ky = 110540,
    best = 1 / 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    let ax = (pts[j][1] - lng) * kx,
      ay = (pts[j][0] - lat) * ky,
      dx = (pts[i][1] - lng) * kx - ax,
      dy = (pts[i][0] - lat) * ky - ay,
      len = dx * dx + dy * dy,
      t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
function inArea(area, p) {
  return area.circle
    ? distanceM(area.circle, p) <= area.circle.radius
    : !Array.isArray(area.pts) || area.pts.length < 3
      ? !1
      : polyHas(area.pts, p.lat, p.lng) || (AREA_MARGIN_M > 0 && edgeDistM(area.pts, p.lat, p.lng) <= AREA_MARGIN_M);
}
function recAreas(cfg) {
  return Array.isArray(cfg.areas)
    ? cfg.areas
    : cfg.company && cfg.company.lat != null
      ? [
          {
            name: cfg.company.name || "회사",
            circle: { lat: cfg.company.lat, lng: cfg.company.lng, radius: cfg.company.radius || 200 },
          },
        ]
      : [];
}
var STAGE_KIND = {
  1: "awake",
  2: "light",
  3: "awake",
  4: "light",
  5: "deep",
  6: "rem",
  7: "awake",
  awake: "awake",
  out_of_bed: "awake",
  awake_in_bed: "awake",
  sleeping: "light",
  light: "light",
  deep: "deep",
  rem: "rem",
};