// worker.js — 조각 6 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: sheetTabs, syncSheet, cleanLinks, itemOut, hh, placeInfo, syncPlanEvents, listPlans, getPlan, savePlan, deletePlan, deleteItem, updateItem, saveItem, parseCard, parseSms, parseMg, CREATE_SMS_INBOX, pasteSms, listSms, setSmsStatus, toMinutes, saveWeekly, importHealth, kstDateOf, makeDevKey, canSeeTrack, readMembers, listMembers, deleteMember, saveMember, saveOrder, DEFAULT_CATS, listCategories, saveCategory, smsMine, listAccounts, saveAccount


async function sheetTabs(env, part, admin) {
  let db = env.DB,
    q = async (sql) => {
      try {
        return (await db.prepare(sql).all()).results || [];
      } catch {
        return [];
      }
    },
    members = await q("SELECT id, name FROM members"),
    names = Object.fromEntries(members.map((m) => [m.id, m.name])),
    who = (v) =>
      String(v ?? "")
        .split(",")
        .filter(Boolean)
        .map((id) => names[id] || id)
        .join(", "),
    DAYS = ["월", "화", "수", "목", "금", "토", "일"],
    row = (arr) => arr.map(sheetCell),
    io = (v) => (v === "income" ? "수입" : v === "expense" ? "지출" : v),
    yn = (v) => (v ? "예" : ""),
    tabs = {};
  if (part === 1) {
    let [ledger, visits, events, weekly, rep, accts, cats, mem] = await Promise.all([
      q("SELECT * FROM ledger ORDER BY date, created_at"),
      q("SELECT * FROM trips ORDER BY dt"),
      q("SELECT * FROM events ORDER BY date, time"),
      q("SELECT * FROM weekly ORDER BY member, dow, start_min"),
      q("SELECT * FROM ledger_repeat ORDER BY day"),
      q("SELECT * FROM accounts ORDER BY sort, name"),
      q("SELECT * FROM categories ORDER BY type, sort"),
      q("SELECT * FROM members ORDER BY sort"),
    ]);
    tabs.가계부 = [
      row([
        "날짜",
        "구분",
        "제목",
        "금액",
        "결제수단",
        "카드·계좌",
        "분류",
        "누구",
        "메모",
        "승인번호",
        "승인시각",
        "일시불/할부",
        "할부개월",
        "사용포인트",
        "결제일",
        "취소",
        "원래 금액",
        "입력 경로",
        "입력시각",
        "수정시각",
      ]),
      ...ledger.map((x) =>
        row([
          x.date,
          io(x.type),
          x.title || x.memo,
          x.amount,
          x.method,
          x.account,
          x.category,
          who(x.who),
          x.memo,
          x.appr,
          x.appr_time,
          x.inst,
          x.inst_months,
          x.points,
          x.pay_date,
          yn(x.canceled),
          x.orig_amount,
          x.src,
          x.created_at,
          x.updated_at,
        ]),
      ),
    ];
    tabs.장소기록 = [
      row(["날짜", "시간", "장소", "지역", "주소", "누구", "내용", "위도", "경도", "입력시각"]),
      ...visits.map((x) =>
        row([
          String(x.dt).slice(0, 10),
          String(x.dt).slice(11, 16),
          x.name,
          x.region,
          x.address,
          who(x.who),
          x.memo,
          x.lat,
          x.lng,
          x.created_at,
        ]),
      ),
    ];
    tabs.일정 = [
      row(["날짜", "끝날짜", "시작시간", "끝시간", "제목", "반복", "누구", "메모"]),
      ...events.map((x) =>
        row([x.date, x.end_date, x.time, x.end_time, x.title, x.repeat_rule, who(x.members), x.memo]),
      ),
    ];
    tabs.스케쥴 = [
      row(["요일", "시작", "끝", "구성원", "이름", "메모"]),
      ...weekly.map((x) =>
        row([
          DAYS[x.dow] + "요일",
          shHm(x.start_min),
          shHm(x.end_min),
          names[x.member] || x.member,
          "".concat(x.emoji, " ").concat(x.title),
          x.memo,
        ]),
      ),
    ];
    tabs.반복가계부 = shTab(rep, {
      first: [
        "day",
        "type",
        "title",
        "amount",
        "method",
        "account",
        "category",
        "who",
        "start_month",
        "end_month",
        "memo",
      ],
      skip: ["id"],
      conv: { type: io, who },
    });
    tabs["카드·계좌"] = shTab(accts, {
      first: ["name", "kind", "owner"],
      skip: ["id"],
      conv: { owner: (v) => (v ? names[v] || v : "관리자") },
    });
    tabs.분류 = shTab(cats, { first: ["type", "name", "sort"], skip: ["id"], conv: { type: io } });
    tabs.구성원 = shTab(mem, { first: ["name", "emoji", "email", "birth"], skip: ["id", "color"] });
  }
  if (part === 2) {
    let [car, med, coupons, plans, items, rec] = await Promise.all([
      q(
        "SELECT l.date, l.category, l.title, l.amount, l.who, l.memo, f.car, f.fuel, f.liters, f.price, f.km, f.full, f.station FROM ledger l LEFT JOIN car_fuel f ON f.ledger_id = l.id WHERE l.category IN ('주유', '차량관리') ORDER BY l.date",
      ),
      q("SELECT * FROM med_claims ORDER BY date"),
      q("SELECT * FROM coupons ORDER BY expires"),
      q("SELECT * FROM plans ORDER BY start_date"),
      q("SELECT * FROM plan_items ORDER BY date, start_min"),
      q("SELECT * FROM rec_days ORDER BY date"),
    ]);
    tabs.차계부 = shTab(car, {
      first: [
        "date",
        "category",
        "car",
        "fuel",
        "amount",
        "liters",
        "price",
        "km",
        "full",
        "station",
        "title",
        "who",
        "memo",
      ],
      conv: { who, full: (v, o) => (o.car == null ? "" : yn(v)) },
    });
    let n = (o, k) => Number(o[k]) || 0,
      medRows = med.map((x) => {
        let d = {};
        try {
          d = JSON.parse(x.data || "{}");
        } catch {}
        let docs = Array.isArray(d.docs) ? d.docs.length : 0;
        delete d.docs;
        delete d.id;
        let f = shFlat(d);
        return {
          ...f,
          date: f.date || x.date,
          _total: n(f, "pay_self") + n(f, "pay_nhis") + n(f, "pay_full") + n(f, "nonpay"),
          _patient: n(f, "pay_self") + n(f, "pay_full") + n(f, "nonpay"),
          _docs: docs,
          created_at: x.created_at,
        };
      });
    tabs.의료비 = shTab(medRows, {
      first: [
        "date",
        "who",
        "patient",
        "hospital",
        "dept",
        "visit",
        "date_from",
        "date_to",
        "paid_date",
        "_total",
        "_patient",
        "pay_self",
        "pay_nhis",
        "pay_full",
        "nonpay",
        "ct",
        "mri",
        "us",
        "meal",
        "ins_company",
        "ins_date",
        "ins_received",
        "ins_skip",
        "co_date",
        "co_received",
        "co_skip",
        "memo",
        "_docs",
      ],
      lbl: { _total: "진료비 총액", _patient: "환자 부담 합계", _docs: "사진 수" },
      conv: { who },
    });
    tabs.쿠폰 = shTab(coupons, {
      first: ["title", "amount", "expires", "code", "used", "memo"],
      skip: ["id", "photo", "thumb", "created_by"],
      conv: { used: yn },
    });
    let ptitle = Object.fromEntries(plans.map((p) => [p.id, p.title]));
    tabs.여행계획 = shTab(plans, {
      first: ["title", "country", "city", "start_date", "end_date", "memo"],
      skip: ["id", "created_by"],
    });
    tabs.여행일정 = shTab(items, {
      first: ["plan_id", "date", "start_min", "end_min", "title", "place", "memo", "links"],
      skip: ["id", "place_info"],
      lbl: { plan_id: "여행" },
      conv: {
        plan_id: (v) => ptitle[v] || v,
        start_min: shHm,
        end_min: shHm,
        links: (v) => {
          try {
            return JSON.parse(v || "[]").join(" ");
          } catch {
            return v;
          }
        },
      },
    });
    tabs.스크랩 = shTab(await q("SELECT * FROM scraps ORDER BY created_at"), {
      first: ["shared_at", "site", "title", "summary", "tags", "note", "sender", "url", "status", "created_at"],
      skip: ["id", "image", "context", "created_by", "source"],
      lbl: {
        shared_at: "보낸 날",
        site: "사이트",
        summary: "요약",
        tags: "태그",
        sender: "보낸 사람",
        url: "주소",
        status: "상태",
      },
    });
    tabs["출퇴근·수면"] = shTab(rec, {
      first: ["date", "sleep_start", "sleep_end", "work_in", "work_out", "off"],
      conv: { sleep_start: shHm, sleep_end: shHm, work_in: shHm, work_out: shHm, off: yn },
    });
    if (admin) {
      let [pay, months, cfg] = await Promise.all([
        q("SELECT * FROM pay_docs ORDER BY kind, key"),
        q("SELECT * FROM rec_months ORDER BY ym"),
        q("SELECT key, value FROM settings WHERE key IN ('_pay_rates', '_pay_tax')"),
      ]);
      let sum = (a) => (Array.isArray(a) ? a : []).reduce((s, x) => s + (Number(x && x.amt) || 0), 0),
        slips = [],
        wht = [],
        etc = [];
      for (let x of pay) {
        let d = {};
        try {
          d = JSON.parse(x.data || "{}");
        } catch {}
        if (x.kind === "slip") {
          let o = {
            _date: d.date || x.key,
            _year: d.year,
            _type: SH_PAYTYPE[d.type] || d.type,
            _title: d.title,
            _earn: sum(d.earn),
            _tax: sum(d.tax),
            _ded: sum(d.ded),
            _net: sum(d.earn) - sum(d.tax) - sum(d.ded),
            _other: sum(d.other),
          };
          for (let [sec, lab] of [
            ["earn", "급여"],
            ["tax", "세금"],
            ["ded", "공제"],
            ["other", "기타소득"],
          ])
            for (let it of Array.isArray(d[sec]) ? d[sec] : []) {
              if (!it) continue;
              let k = lab + "·" + (it.label || SH_PAY[it.k] || it.k);
              o[k] = (Number(o[k]) || 0) + (Number(it.amt) || 0);
            }
          o._memo = d.memo;
          slips.push(o);
        } else {
          let f = shFlat(d);
          (x.kind === "wht" ? wht : etc).push(
            x.kind === "wht" ? f : { 종류: x.kind === "contract" ? "연봉계약서" : x.kind, ...f },
          );
        }
      }
      slips.sort((a, b) => String(a._date).localeCompare(String(b._date)));
      tabs.급여명세서 = shTab(slips, {
        first: ["_date", "_year", "_type", "_title", "_earn", "_tax", "_ded", "_net", "_other", "_memo"],
        lbl: {
          _date: "지급일",
          _year: "귀속연도",
          _type: "종류",
          _title: "이름",
          _earn: "급여 계",
          _tax: "세금 계",
          _ded: "공제 계",
          _net: "실지급액",
          _other: "기타소득 계",
          _memo: "메모",
        },
      });
      tabs.원천징수 = shTab(wht, { first: ["year", "from", "to"] });
      tabs.연봉계약서 = shTab(etc, { first: ["종류", "year", "from", "to", "title"] });
      let setRows = [];
      for (let c of cfg) {
        let v = {};
        try {
          v = JSON.parse(c.value || "{}");
        } catch {}
        for (let [k, val] of Object.entries(shFlat(v)))
          setRows.push({ 구분: c.key === "_pay_tax" ? "소득세 설정" : "요율 설정", 항목: k, 값: val });
      }
      tabs.급여설정 = shTab(setRows, { first: ["구분", "항목", "값"] });
      tabs.근무월 = shTab(months, { first: ["ym", "wage", "required_h", "max_h", "ot_h", "ot_pay"] });
    }
  }
  if (part === 3) {
    let [media, kn, hday, sleep, body, sms, fix] = await Promise.all([
      q("SELECT * FROM media WHERE kind <> 'thumb' ORDER BY taken_at, created_at"),
      q("SELECT * FROM kn_items ORDER BY date"),
      q("SELECT * FROM health_day ORDER BY date, who"),
      q("SELECT * FROM health_sleep ORDER BY end_tst"),
      q("SELECT * FROM health_body ORDER BY tst"),
      q("SELECT * FROM sms_inbox ORDER BY tx_at"),
      q("SELECT * FROM health_fix ORDER BY date"),
    ]);
    tabs.사진목록 = shTab(media, {
      first: ["taken_at", "name", "kind", "mime", "size", "trip_id", "r2_key", "id"],
      skip: ["parent_id", "width", "height"],
      lbl: {
        taken_at: "찍은 시각",
        kind: "종류",
        mime: "형식",
        size: "크기(KB)",
        trip_id: "소속",
        r2_key: "저장 위치(R2)",
        id: "사진 번호",
      },
      conv: {
        kind: (v) => (v === "video" ? "동영상" : "사진"),
        size: (v) => (v ? Math.round(v / 1024) : ""),
        taken_at: (v) =>
          /^\d+$/.test(String(v ?? "")) ? shKst(v) : /T.*Z$/.test(String(v ?? "")) ? shKst(Date.parse(v)) : v,
      },
    });
    tabs.키즈노트 = shTab(kn, {
      first: ["date", "child_name", "kind", "title", "content", "author", "n_img", "video"],
      skip: ["id", "child_id", "images", "failed"],
    });
    tabs.건강_하루 = shTab(hday, {
      first: ["date", "who", "steps", "hr_avg", "hr_min", "hr_n"],
      conv: { who: (v) => names[v] || v },
    });
    tabs.건강_수면 = shTab(sleep, {
      first: ["who", "start_tst", "end_tst", "asleep_min"],
      skip: ["stages"],
      lbl: { start_tst: "잠든 시각", end_tst: "일어난 시각" },
      conv: { who: (v) => names[v] || v, start_tst: shKst, end_tst: shKst },
    });
    tabs.건강_몸 = shTab(body, {
      first: ["who", "tst", "kind", "value"],
      conv: { who: (v) => names[v] || v, tst: shKst },
    });
    tabs.걸음수보정 = shTab(fix, { first: ["date", "who", "steps"], conv: { who: (v) => names[v] || v } });
    tabs.문자수신 = shTab(sms, {
      first: ["tx_at", "bank", "kind", "amount", "merchant", "account", "balance", "status", "raw"],
      skip: ["id"],
    });
  }
  return tabs;
}
async function syncSheet(env, part = 0, admin = !0) {
  if (!env.GSHEET_URL || !env.GSHEET_TOKEN) throw new Error("GSHEET_URL 또는 GSHEET_TOKEN 설정이 없어요.");
  if (!part) {
    let out;
    for (let i = 1; i <= SHEET_PARTS; i++) out = await syncSheet(env, i, admin);
    return out;
  }
  let kst = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 16).replace("T", " "),
    tabs = await sheetTabs(env, part, admin),
    res = await fetch(env.GSHEET_URL, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token: env.GSHEET_TOKEN, syncedAt: kst, tabs }),
      redirect: "follow",
    }),
    result = await res.json().catch(() => null);
  if (!res.ok || !result || !result.ok)
    throw new Error("시트 저장 실패: ".concat((result && result.error) || res.status));
  part === SHEET_PARTS &&
    (await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('sheet_synced_at', ?)")
      .bind(kst)
      .run());
  let counts = {};
  for (let [k, v] of Object.entries(tabs)) counts[k] = Math.max(0, v.length - 1);
  return { ok: !0, syncedAt: kst, part, parts: SHEET_PARTS, counts };
}
var cleanLinks = (v) =>
    (Array.isArray(v) ? v : [])
      .map((s) =>
        String(s || "")
          .trim()
          .slice(0, 500),
      )
      .filter((s) => /^https?:\/\//i.test(s))
      .slice(0, 10),
  itemOut = (x) => ({ ...x, links: JSON.parse(x.links || "[]"), place_info: JSON.parse(x.place_info || "{}") }),
  hh = (h) => "".concat(String(Math.min(23, h)).padStart(2, "0"), ":").concat(h >= 24 ? "59" : "00"),
  placeInfo = (v) => {
    let o = v && typeof v == "object" ? v : {},
      num = (x) => (Number.isFinite(Number(x)) && x !== "" && x != null ? Number(x) : null);
    return JSON.stringify({
      name: clip(o.name, 120),
      address: clip(o.address, 200),
      road: clip(o.road, 200),
      phone: clip(o.phone, 40),
      category: clip(o.category, 80),
      url: /^https?:\/\//i.test(String(o.url || "")) ? clip(o.url, 500) : "",
      lat: num(o.lat),
      lng: num(o.lng),
      rating: num(o.rating),
      reviews: num(o.reviews),
      ...(o.visit ? { visit: clip(String(o.visit), 60) } : {}),
      ...(o.home ? { home: !0 } : {}),
      ...(Array.isArray(o.photos) && o.photos.length
        ? { photos: o.photos.slice(0, 12).map((x) => clip(String(x), 60)) }
        : {}),
    });
  };
async function syncPlanEvents(env, planId) {
  let pre = "plan-".concat(planId),
    stmts = [env.DB.prepare("DELETE FROM events WHERE id = ? OR id LIKE ?").bind(pre, "".concat(pre, "-%"))],
    plan = null;
  if (plan) {
    let place = [plan.country, plan.city].filter(Boolean).join(" · ");
    stmts.push(
      env.DB.prepare(
        "INSERT INTO events (id, title, emoji, cal, date, end_date, time, end_time, repeat_rule, members, memo, created_by)\n         VALUES (?, ?, '✈️', 'solar', ?, ?, ?, ?, 'none', '', ?, ?)",
      ).bind(
        pre,
        "✈️ ".concat(plan.title),
        plan.start_date,
        plan.end_date === plan.start_date ? "" : plan.end_date,
        hh(plan.start_hour),
        hh(plan.end_hour),
        place,
        plan.created_by,
      ),
    );
    let items = (await env.DB.prepare("SELECT * FROM plan_items WHERE plan_id = ?").bind(planId).all()).results.filter(
      (it) => !it.suggest,
    );
    for (let it of items) {
      let info = JSON.parse(it.place_info || "{}");
      stmts.push(
        env.DB.prepare(
          "INSERT INTO events (id, title, emoji, cal, date, end_date, time, end_time, repeat_rule, members, memo, created_by)\n           VALUES (?, ?, '📍', 'solar', ?, '', ?, ?, 'none', '', ?, ?)",
        ).bind(
          "".concat(pre, "-").concat(it.id),
          "".concat(it.title).concat(info.name && info.name !== it.title ? " (".concat(info.name, ")") : ""),
          it.date,
          hh(Math.floor(it.start_min / 60)),
          hh(Math.floor(it.end_min / 60)),
          ["여행: ".concat(plan.title), it.place, it.memo].filter(Boolean).join("\n"),
          plan.created_by,
        ),
      );
    }
  }
  await env.DB.batch(stmts);
}
async function listPlans(env) {
  let plans = (await env.DB.prepare("SELECT * FROM plans ORDER BY start_date DESC, created_at DESC").all()).results,
    items = (
      await env.DB.prepare("SELECT plan_id, place_info, kind FROM plan_items ORDER BY plan_id, date, start_min").all()
    ).results,
    course = new Map(),
    hasLog = new Set(items.filter((it) => it.kind === "log").map((it) => it.plan_id)),
    home = hasLog.size ? await homePoint(env).catch(() => null) : null;
  for (let it of items) {
    if (hasLog.has(it.plan_id) !== (it.kind === "log")) continue;
    let info = {};
    try {
      info = JSON.parse(it.place_info || "{}");
    } catch {
      info = {};
    }
    info.home ||
      (home &&
        Number.isFinite(home.lat) &&
        Number.isFinite(info.lat) &&
        it.kind === "log" &&
        distanceM(home, info) < 300) ||
      !Number.isFinite(info.lat) ||
      !Number.isFinite(info.lng) ||
      (course.has(it.plan_id) || course.set(it.plan_id, []),
      course.get(it.plan_id).push([info.lat, info.lng, info.name || ""]));
  }
  return json3(plans.map((p) => ({ ...p, course: course.get(p.id) || [] })));
}
async function getPlan(env, id) {
  let plan = await env.DB.prepare("SELECT * FROM plans WHERE id = ?").bind(id).first();
  if (!plan) return fail3("여행 계획을 찾을 수 없어요.", 404);
  let items = (
    await env.DB.prepare("SELECT * FROM plan_items WHERE plan_id = ? ORDER BY date, start_min").bind(id).all()
  ).results;
  return json3({ ...plan, items: items.map(itemOut) });
}
async function savePlan(req, env, user, id) {
  let b = await req.json(),
    plan = {
      title: clip(b.title, 100).trim(),
      country: clip(b.country, 40).trim(),
      city: clip(b.city, 60).trim(),
      start_date: b.start_date,
      end_date: b.end_date,
      memo: clip(b.memo, 2e3),
    };
  if (!plan.title) return fail3("여행 이름을 입력해 주세요.");
  if (!isDate(plan.start_date) || !isDate(plan.end_date) || plan.end_date < plan.start_date)
    return fail3("여행 기간을 확인해 주세요.");
  if ((Date.parse(plan.end_date) - Date.parse(plan.start_date)) / 864e5 + 1 > 90)
    return fail3("여행은 최대 90일까지 계획할 수 있어요.");
  let coord = (v, max) =>
    v == null || v === "" ? null : Number.isFinite(Number(v)) && Math.abs(Number(v)) <= max ? Number(v) : NaN;
  if (((plan.lat = coord(b.lat, 90)), (plan.lng = coord(b.lng, 180)), Number.isNaN(plan.lat) || Number.isNaN(plan.lng)))
    return fail3("도시 위치를 다시 골라 주세요.");
  if (
    ((plan.start_hour = b.start_hour === void 0 ? 9 : Number(b.start_hour)),
    (plan.end_hour = b.end_hour === void 0 ? 18 : Number(b.end_hour)),
    !Number.isInteger(plan.start_hour) ||
      !Number.isInteger(plan.end_hour) ||
      plan.start_hour < 0 ||
      plan.start_hour > 23 ||
      plan.end_hour < 1 ||
      plan.end_hour > 24 ||
      plan.end_hour <= plan.start_hour)
  )
    return fail3("하루 시간을 확인해 주세요.");
  if (id) {
    if (
      await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM plan_items WHERE plan_id = ? AND (date < ? OR date > ? OR start_min < ? OR end_min > ?)",
      )
        .bind(id, plan.start_date, plan.end_date, plan.start_hour * 60, plan.end_hour * 60)
        .first("n")
    )
      return fail3("이 기간이나 시간 밖에 넣은 일정이 있어요. 먼저 그 일정을 지우거나 옮겨 주세요.");
    let res = await env.DB.prepare(
      "UPDATE plans SET title = ?, country = ?, city = ?, start_date = ?, end_date = ?, memo = ?, start_hour = ?, end_hour = ?, lat = ?, lng = ?, updated_at = datetime('now') WHERE id = ?",
    )
      .bind(
        plan.title,
        plan.country,
        plan.city,
        plan.start_date,
        plan.end_date,
        plan.memo,
        plan.start_hour,
        plan.end_hour,
        plan.lat,
        plan.lng,
        id,
      )
      .run();
    return !res.meta || !res.meta.changes
      ? fail3("여행 계획을 찾을 수 없어요.", 404)
      : (await syncPlanEvents(env, id), json3({ id }));
  }
  let newId = validId(b.id) ? b.id : crypto.randomUUID();
  return (
    await env.DB.prepare(
      "INSERT INTO plans (id, title, country, city, start_date, end_date, memo, start_hour, end_hour, lat, lng, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(
        newId,
        plan.title,
        plan.country,
        plan.city,
        plan.start_date,
        plan.end_date,
        plan.memo,
        plan.start_hour,
        plan.end_hour,
        plan.lat,
        plan.lng,
        user,
      )
      .run(),
    await syncPlanEvents(env, newId),
    json3({ id: newId }, 201)
  );
}
async function deletePlan(env, id) {
  return (
    await env.DB.batch([
      env.DB.prepare("DELETE FROM plan_items WHERE plan_id = ?").bind(id),
      env.DB.prepare("DELETE FROM plans WHERE id = ?").bind(id),
    ]),
    await syncPlanEvents(env, id),
    json3({ ok: !0 })
  );
}
async function deleteItem(env, id) {
  let row = await env.DB.prepare("SELECT plan_id FROM plan_items WHERE id = ?").bind(id).first();
  return row
    ? (await env.DB.prepare("DELETE FROM plan_items WHERE id = ?").bind(id).run(),
      await syncPlanEvents(env, row.plan_id),
      json3({ ok: !0 }))
    : fail3("일정을 찾을 수 없어요.", 404);
}
async function updateItem(req, env, user, id) {
  let row = await env.DB.prepare("SELECT plan_id FROM plan_items WHERE id = ?").bind(id).first();
  return row ? saveItem(req, env, user, row.plan_id, id) : fail3("일정을 찾을 수 없어요.", 404);
}
async function saveItem(req, env, user, planId, id) {
  let plan = await env.DB.prepare("SELECT start_date, end_date, start_hour, end_hour FROM plans WHERE id = ?")
    .bind(planId)
    .first();
  if (!plan) return fail3("여행 계획을 찾을 수 없어요.", 404);
  let b = await req.json(),
    sMin = toMinutes(b.start),
    eMin = toMinutes(b.end),
    item = {
      date: b.date,
      start_min: sMin,
      end_min: eMin,
      title: clip(b.title, 100).trim(),
      place: clip(b.place, 120).trim(),
      memo: clip(b.memo, 2e3),
      links: JSON.stringify(cleanLinks(b.links)),
      place_info: placeInfo(b.place_info),
    };
  if (!isDate(item.date) || item.date < plan.start_date || item.date > plan.end_date)
    return fail3("여행 기간 안의 날짜를 골라 주세요.");
  if (
    ![sMin, eMin].every((v) => Number.isInteger(v) && v % 60 === 0) ||
    sMin < plan.start_hour * 60 ||
    eMin > plan.end_hour * 60 ||
    eMin <= sMin
  )
    return fail3("계획한 하루 시간 안에서 1시간 단위로 골라 주세요.");
  if (!item.title) return fail3("일정 이름을 입력해 주세요.");
  let cols = ["date", "start_min", "end_min", "title", "place", "memo", "links", "place_info"],
    vals = cols.map((c) => item[c]);
  if (id) {
    let res = await env.DB.prepare(
      "UPDATE plan_items SET ".concat(
        cols.map((c) => "".concat(c, " = ?")).join(", "),
        ", updated_at = datetime('now') WHERE id = ?",
      ),
    )
      .bind(...vals, id)
      .run();
    return !res.meta || !res.meta.changes
      ? fail3("일정을 찾을 수 없어요.", 404)
      : (await syncPlanEvents(env, planId), json3({ id }));
  }
  let newId = validId(b.id) ? b.id : crypto.randomUUID();
  return (
    await env.DB.prepare(
      "INSERT INTO plan_items (id, plan_id, "
        .concat(cols.join(", "), ") VALUES (?, ?, ")
        .concat(cols.map(() => "?").join(", "), ")"),
    )
      .bind(newId, planId, ...vals)
      .run(),
    await syncPlanEvents(env, planId),
    json3({ id: newId }, 201)
  );
}
function parseCard(text) {
  let m = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .match(
      /삼성\s*(\d{4})\s*(승인취소|취소|승인)\s*(?:\S*\*\S*\s+)?([\d,]+)\s*원\s*(일시불|\d+\s*개월)?\s*(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})\s*(.*?)\s*(?:누적\s*([\d,]+)\s*원.*)?$/,
    );
  if (!m) return null;
  let [, card, kindRaw, amt, plan, mo, dd, hh2, mi, merchant, acc] = m,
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
    tx_at: "".concat(year, "-").concat(p2(mo), "-").concat(p2(dd), " ").concat(p2(hh2), ":").concat(mi),
  };
}
function parseSms(text) {
  let g = parseMg(text);
  return g ? { bank: "새마을금고", ...g } : parseCard(text);
}
function parseMg(text) {
  let t = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/새마을금고/.test(t)) return null;
  let m = t.match(
    /<?새마을금고>?\s*(\d[\d*-]*\d|\d[\d*]*)\s+(.*?)\s*(출금|입금)\s*([\d,]+)\s*원?\s*(?:잔액\s*([\d,]+)\s*원?)?\s*(?:(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2}))?/,
  );
  if (!m) return null;
  let [, account, rawMerchant, kind, amt, bal, mo, dd, hh2, mi] = m;
  if (!mo) {
    let now2 = new Date(Date.now() + 324e5).toISOString();
    [mo, dd, hh2, mi] = [now2.slice(5, 7), now2.slice(8, 10), now2.slice(11, 13), now2.slice(14, 16)];
  }
  let p2 = (v) => String(v).padStart(2, "0");
  [mo, dd, hh2] = [p2(mo), p2(dd), p2(hh2)];
  let merchant = /^[\d*-]+$/.test(rawMerchant) ? "" : rawMerchant.trim(),
    year = new Date(Date.now() + 9 * 3600 * 1e3).getUTCFullYear();
  return {
    kind,
    account,
    amount: Number(amt.replace(/,/g, "")),
    balance: bal ? Number(bal.replace(/,/g, "")) : null,
    merchant,
    tx_at: "".concat(year, "-").concat(mo, "-").concat(dd, " ").concat(hh2, ":").concat(mi),
  };
}
var CREATE_SMS_INBOX =
  "CREATE TABLE IF NOT EXISTS sms_inbox (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  bank TEXT NOT NULL,\n  kind TEXT NOT NULL,\n  amount INTEGER NOT NULL,\n  merchant TEXT NOT NULL DEFAULT '',\n  account TEXT NOT NULL DEFAULT '',\n  balance INTEGER,\n  tx_at TEXT NOT NULL,\n  raw TEXT NOT NULL DEFAULT '',\n  status TEXT NOT NULL DEFAULT 'new',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  UNIQUE (bank, account, tx_at, amount, kind)\n)";
async function pasteSms(req, env) {
  let b = await req.json().catch(() => ({})),
    found = String(b.text || "")
      .slice(0, 2e5)
      .split(/(?=<새마을금고>|삼성\s*\d{4}\s*(?:승인|취소))/)
      .filter((x) => /새마을금고|삼성\s*\d{4}/.test(x))
      .map((x) => ({ raw: x.trim(), p: parseSms(x) }))
      .filter((x) => x.p);
  let _fm = await smsFormatsW(env);
  for (let it of Array.isArray(b.items) ? b.items.slice(0, 2e4) : []) {
    let p = parseSms(it && it.text) || parseByFormats(it && it.text, _fm);
    if (!p) continue;
    let ts = Number(it.ts);
    if (Number.isFinite(ts) && ts > 0) {
      let k = new Date(ts + 324e5).toISOString(),
        y = Number(k.slice(0, 4));
      (p.tx_at.slice(5, 7) === "12" && k.slice(5, 7) === "01" && y--,
        (p.tx_at = "".concat(y).concat(p.tx_at.slice(4))));
    }
    found.push({ raw: String(it.text).trim(), p });
  }
  let saved = 0;
  await env.DB.prepare(CREATE_SMS_INBOX).run();
  for (let { raw, p } of found) {
    let r = await env.DB.prepare(
      "INSERT OR IGNORE INTO sms_inbox (bank, kind, amount, merchant, account, balance, tx_at, raw) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(p.bank, p.kind, p.amount, p.merchant, p.account, p.balance, p.tx_at, raw.slice(0, 300))
      .run();
    r.meta && r.meta.changes && saved++;
  }
  return json3({ found: found.length, saved });
}
async function listSms(env, q) {
  let status = ["new", "saved", "ignored"].includes(q.get("status")) ? q.get("status") : "new",
    rows = (
      await env.DB.prepare("SELECT * FROM sms_inbox WHERE status = ? ORDER BY tx_at DESC LIMIT 2000").bind(status).all()
    ).results;
  return json3(rows);
}
async function setSmsStatus(req, env, id) {
  let b = await req.json();
  if (!["new", "saved", "ignored"].includes(b.status)) return fail3("상태 값이 올바르지 않아요.");
  let res = await env.DB.prepare("UPDATE sms_inbox SET status = ? WHERE id = ?").bind(b.status, Number(id)).run();
  return !res.meta || !res.meta.changes
    ? fail3("문자를 찾을 수 없어요.", 404)
    : json3({ id: Number(id), status: b.status });
}
function toMinutes(s) {
  let m = /^(\d{2}):(\d{2})$/.exec(String(s || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}
async function saveWeekly(req, env, user, id) {
  let b = await req.json(),
    sMin = toMinutes(b.start),
    eMin = toMinutes(b.end),
    item = {
      member: String(b.member || ""),
      dow: Number(b.dow),
      start_min: sMin,
      end_min: eMin,
      start_h: Math.floor(sMin / 60),
      end_h: Math.ceil(eMin / 60),
      title: clip(b.title, 60).trim(),
      emoji: clip(b.emoji || "📌", 16).trim() || "📌",
      memo: clip(b.memo, 500),
    };
  if (!validKey(item.member) || item.member === "family") return fail3("구성원을 골라 주세요.");
  if (!(await env.DB.prepare("SELECT id FROM members WHERE id = ?").bind(item.member).first()))
    return fail3("구성원을 찾을 수 없습니다.");
  if (!Number.isInteger(item.dow) || item.dow < 0 || item.dow > 6) return fail3("요일이 올바르지 않습니다.");
  if (![sMin, eMin].every((v) => Number.isInteger(v) && v % 5 === 0) || sMin < 0 || eMin > 1440 || eMin <= sMin)
    return fail3("시작·끝 시간을 5분 단위로 확인해 주세요. (끝은 시작보다 뒤여야 해요)");
  if (!item.title) return fail3("일정 이름을 입력해 주세요.");
  let cols = ["member", "dow", "start_min", "end_min", "start_h", "end_h", "title", "emoji", "memo"],
    vals = cols.map((c) => item[c]);
  if (id) {
    let res = await env.DB.prepare(
      "UPDATE weekly SET ".concat(
        cols.map((c) => "".concat(c, " = ?")).join(", "),
        ", updated_at = datetime('now') WHERE id = ?",
      ),
    )
      .bind(...vals, id)
      .run();
    return !res.meta || !res.meta.changes ? fail3("시간표 항목을 찾을 수 없습니다.", 404) : json3({ id });
  }
  let newId = validId(b.id) ? b.id : crypto.randomUUID();
  return (
    await env.DB.prepare(
      "INSERT INTO weekly (id, "
        .concat(cols.join(", "), ", created_by) VALUES (?, ")
        .concat(cols.map(() => "?").join(", "), ", ?)"),
    )
      .bind(newId, ...vals, user)
      .run(),
    json3({ id: newId }, 201)
  );
}
async function importHealth(req, env, user) {
  let who = user.who || "";
  if (!who) return fail3("구성원에 연결된 로그인만 가져올 수 있어요.");
  let b = await req.json().catch(() => ({})),
    arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []),
    int = (v) => (Number.isInteger(Number(v)) ? Number(v) : null),
    T = (v) => {
      let n = int(v);
      return n !== null && n > 946684800 && n < 4102444800 ? n : null;
    },
    sleep = arr(b.sleep, 3e3)
      .map((x) => ({ start: T(x.start), end: T(x.end) }))
      .filter((x) => x.start && x.end && x.end > x.start && x.end - x.start <= 20 * 3600),
    steps = arr(b.steps, 3e3)
      .map((x) => ({ date: String(x.date || ""), count: int(x.count) }))
      .filter((x) => isDate(x.date) && x.count > 0 && x.count < 2e5),
    body = arr(b.body, 5e3)
      .map((x) => ({ t: T(x.t), kind: String(x.kind || ""), value: Number(x.value) }))
      .filter(
        (x) => x.t && /^(weight|body_fat|lean_mass|bmr)$/.test(x.kind) && Number.isFinite(x.value) && x.value > 0,
      );
  if (steps.length) {
    let lo = kstSec2(steps[0].date, 0),
      hi = kstSec2(dayAdd(steps[steps.length - 1].date, 1), 0),
      have = new Set(
        (
          await env.DB.prepare("SELECT start_tst FROM health_steps WHERE who = ? AND start_tst >= ? AND start_tst < ?")
            .bind(who, lo, hi)
            .all()
        ).results.map((r) => new Date((r.start_tst + 9 * 3600) * 1e3).toISOString().slice(0, 10)),
      );
    steps = steps.filter((x) => !have.has(x.date));
  }
  let group = (a, n) => {
      let out = [];
      for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
      return out;
    },
    stmts = [
      ...group(sleep, 20).map((g) =>
        env.DB.prepare(
          "INSERT OR IGNORE INTO health_sleep (who, end_tst, start_tst, asleep_min, stages) VALUES ".concat(
            g.map(() => "(?, ?, ?, ?, '[]')").join(", "),
          ),
        ).bind(...g.flatMap((x) => [who, x.end, x.start, Math.round((x.end - x.start) / 60)])),
      ),
      ...group(steps, 25).map((g) =>
        env.DB.prepare(
          "INSERT OR IGNORE INTO health_steps (who, start_tst, end_tst, count) VALUES ".concat(
            g.map(() => "(?, ?, ?, ?)").join(", "),
          ),
        ).bind(...g.flatMap((x) => [who, kstSec2(x.date, 12), kstSec2(x.date, 12), x.count])),
      ),
      ...group(body, 25).map((g) =>
        env.DB.prepare(
          "INSERT OR IGNORE INTO health_body (who, tst, kind, value) VALUES ".concat(
            g.map(() => "(?, ?, ?, ?)").join(", "),
          ),
        ).bind(...g.flatMap((x) => [who, x.t, x.kind, x.value])),
      ),
    ];
  for (let i = 0; i < stmts.length; i += 200) await env.DB.batch(stmts.slice(i, i + 200));
  let days = [
    ...sleep.flatMap((x) => [kstDateOf(x.start), kstDateOf(x.end + 86400)]),
    ...steps.map((x) => x.date),
  ].sort();
  days.length &&
    (await env.DB.prepare("DELETE FROM rec_cache WHERE who = ? AND date >= ? AND date <= ?")
      .bind(who, days[0], days[days.length - 1])
      .run());
  let sd = steps.map((x) => x.date).sort();
  return (
    sd.length &&
      (await env.DB.prepare("DELETE FROM health_day WHERE who = ? AND date >= ? AND date <= ?")
        .bind(who, sd[0], sd[sd.length - 1])
        .run()
        .catch(() => {})),
    json3({ saved: { sleep: sleep.length, steps: steps.length, body: body.length } })
  );
}
var kstDateOf = (t) => new Date((t + 9 * 3600) * 1e3).toISOString().slice(0, 10);
async function makeDevKey(req, env, user) {
  let b = await req.json().catch(() => ({})),
    id = String(b.member || user.member_id || "");
  if (!id) return fail3("구성원에 연결된 로그인만 휴대폰을 연결할 수 있어요.");
  if (id !== user.member_id && !user.admin) return deny("다른 사람 휴대폰을 연결할");
  let row = await env.DB.prepare("SELECT id, dev_key FROM members WHERE id = ?").bind(id).first();
  if (!row) return fail3("구성원을 찾을 수 없어요.", 404);
  let key = row.dev_key || "";
  if (!key || b.renew) {
    let a = new Uint8Array(20);
    (crypto.getRandomValues(a),
      (key = Array.from(a, (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("")),
      await env.DB.prepare("UPDATE members SET dev_key = ? WHERE id = ?").bind(key, id).run());
  }
  return json3({ member: id, key });
}
async function canSeeTrack(env, user, id) {
  if (user.admin) return !0;
  if (!user.perms.family) return !1;
  let m = await env.DB.prepare("SELECT id, perm_family FROM members WHERE id = ?").bind(id).first();
  return !!m && !m.perm_family && m.id !== (await ownerWho(env));
}
async function readMembers(env, user) {
  let rows0 = (await env.DB.prepare("SELECT * FROM members ORDER BY sort, created_at").all()).results,
    watched = new Set(
      (await watchState(env).catch(() => ({ watches: [] }))).watches.filter((w) => w.member).map((w) => w.member),
    ),
    rows = rows0.map((r) => (watched.has(r.id) ? { ...r, watch: !0 } : r));
  if (user.admin) return rows.map((r) => ({ ...r, viewable: (!!r.dev_key || !!r.watch) && r.id !== user.member_id }));
  let owner = user.perms.family ? await ownerWho(env) : "";
  return rows.map(({ email, perm_ledger, perm_route, perm_edit, perm_health, perm_family, dev_key, ...rest }) => ({
    ...rest,
    email: "",
    mine: rest.id === user.member_id,
    viewable:
      !!user.perms.family &&
      (!!dev_key || !!rest.watch) &&
      !perm_family &&
      rest.id !== owner &&
      rest.id !== user.member_id,
  }));
}
async function listMembers(env, user) {
  return json3(await readMembers(env, user));
}
async function deleteMember(env, id) {
  let m = await env.DB.prepare("SELECT email FROM members WHERE id = ?").bind(id).first();
  return m && m.email && m.email === emailList(env.OWNER_EMAIL)[0]
    ? fail3("관리자 본인은 삭제할 수 없어요.")
    : deleteRow(env, "members", id);
}
async function saveMember(req, env, id, user) {
  if (
    id &&
    user &&
    !user.admin &&
    emailList(env.OWNER_EMAIL).length &&
    ((await env.DB.prepare("SELECT email FROM members WHERE id = ?").bind(id).first("email")) || "").toLowerCase() ===
      emailList(env.OWNER_EMAIL)[0]
  )
    return deny("관리자 정보를 바꿀");
  let b = await req.json(),
    name = clip(b.name, 20).trim();
  if (!name) return fail3("이름을 입력해 주세요.");
  let email = clip(b.email, 120).trim().toLowerCase();
  if (!email && id)
    email = (
      (await env.DB.prepare("SELECT email FROM members WHERE id = ?")
        .bind(id)
        .first("email")
        .catch(() => "")) || ""
    ).endsWith("@member.local")
      ? await env.DB.prepare("SELECT email FROM members WHERE id = ?").bind(id).first("email")
      : "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail3("이메일 모양이 올바르지 않아요.");
  if (email) {
    let dup = await env.DB.prepare("SELECT name FROM members WHERE lower(email) = ? AND id <> ?")
      .bind(email, id || "")
      .first();
    if (dup) return fail3("이 이메일은 '".concat(dup.name, "'에 이미 쓰고 있어요."));
  }
  let row = {
    name,
    emoji: clip(b.emoji || "🙂", 16).trim() || "🙂",
    color: /^#[0-9a-fA-F]{6}$/.test(b.color || "") ? b.color : "#6b7280",
    email,
    birth: isDate(b.birth) ? b.birth : "",
    sort: Number.isFinite(Number(b.sort)) ? Math.round(Number(b.sort)) : 50,
  };
  ((!id || "perm_ledger" in b) && (row.perm_ledger = b.perm_ledger ? 1 : 0),
    (!id || "perm_route" in b) && (row.perm_route = b.perm_route ? 1 : 0),
    (!id || "perm_edit" in b) && (row.perm_edit = b.perm_edit ? 1 : 0),
    (!id || "perm_health" in b) && (row.perm_health = b.perm_health ? 1 : 0),
    (!id || "perm_family" in b) && (row.perm_family = b.perm_family ? 1 : 0));
  let cols = Object.keys(row);
  if (id) {
    let res = await env.DB.prepare(
      "UPDATE members SET ".concat(cols.map((c) => "".concat(c, " = ?")).join(", "), " WHERE id = ?"),
    )
      .bind(...cols.map((c) => row[c]), id)
      .run();
    return !res.meta || !res.meta.changes ? fail3("구성원을 찾을 수 없습니다.", 404) : json3({ id });
  }
  let newId =
    validKey(b.id) && b.id !== "family" ? b.id : "m".concat(crypto.randomUUID().replace(/-/g, "").slice(0, 10));
  return (
    await env.DB.prepare(
      "INSERT INTO members (id, ".concat(cols.join(", "), ") VALUES (?, ").concat(cols.map(() => "?").join(", "), ")"),
    )
      .bind(newId, ...cols.map((c) => row[c]))
      .run(),
    json3({ id: newId }, 201)
  );
}
async function saveOrder(req, env, table) {
  let b = await req.json(),
    ids = Array.isArray(b.ids) ? b.ids.filter(validId).slice(0, 300) : [];
  return ids.length
    ? (await env.DB.batch(
        ids.map((id, i) => env.DB.prepare("UPDATE ".concat(table, " SET sort = ? WHERE id = ?")).bind(i + 1, id)),
      ),
      json3({ ok: !0 }))
    : fail3("순서를 확인해 주세요.");
}
var DEFAULT_CATS = {
  expense: [
    "식비",
    "카페",
    "이자",
    "생활비",
    "보험",
    "교육",
    "공과금",
    "회비",
    "통신",
    "경조사",
    "주유",
    "문화",
    "여행",
    "쇼핑",
    "미용",
    "건강",
    "용돈",
    "선물",
  ],
  income: ["월급", "지원금", "정산", "용돈", "보험", "보너스", "적금", "학자금", "강사료"],
};
async function listCategories(env) {
  return json3((await env.DB.prepare("SELECT * FROM categories ORDER BY type, sort, name").all()).results);
}
async function saveCategory(req, env, id) {
  let b = await req.json(),
    name = clip(b.name, 30).trim(),
    type = b.type === "income" ? "income" : "expense";
  if (!name) return fail3("분류 이름을 입력해 주세요.");
  if (id) {
    let old = await env.DB.prepare("SELECT * FROM categories WHERE id = ?").bind(id).first();
    if (!old) return fail3("분류를 찾을 수 없어요.", 404);
    if (
      await env.DB.prepare("SELECT id FROM categories WHERE type = ? AND name = ? AND id <> ?")
        .bind(old.type, name, id)
        .first()
    )
      return fail3("같은 이름이 이미 있어요.");
    let stmts = [env.DB.prepare("UPDATE categories SET name = ? WHERE id = ?").bind(name, id)];
    return (
      old.name !== name &&
        (stmts.push(
          env.DB.prepare("UPDATE ledger SET category = ? WHERE category = ? AND type = ?").bind(
            name,
            old.name,
            old.type,
          ),
        ),
        stmts.push(
          env.DB.prepare("UPDATE ledger_repeat SET category = ? WHERE category = ? AND type = ?").bind(
            name,
            old.name,
            old.type,
          ),
        )),
      await env.DB.batch(stmts),
      json3({ id })
    );
  }
  let exists = await env.DB.prepare("SELECT id FROM categories WHERE type = ? AND name = ?").bind(type, name).first();
  if (exists) return json3({ id: exists.id, existed: !0 });
  let max = await env.DB.prepare("SELECT COALESCE(MAX(sort), 0) AS n FROM categories WHERE type = ?")
      .bind(type)
      .first("n"),
    newId = "c".concat(crypto.randomUUID().replace(/-/g, "").slice(0, 12));
  return (
    await env.DB.prepare("INSERT INTO categories (id, type, name, sort) VALUES (?, ?, ?, ?)")
      .bind(newId, type, name, (max || 0) + 1)
      .run(),
    json3({ id: newId }, 201)
  );
}
async function smsMine(env, user, rows) {
  let accs = (await env.DB.prepare("SELECT name, owner FROM accounts").all()).results || [],
    map = {};
  try {
    map =
      JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key = 'card_map'").first("value")) || "{}") ||
      {};
  } catch {}
  let ownerOf = (r) => {
    let name = r.bank === "삼성카드" ? map[r.account] : (accs.find((a2) => /새마을금고/.test(a2.name)) || {}).name,
      a = name ? accs.find((x) => x.name === name) : null;
    return (a && a.owner) || "";
  };
  return rows.filter((r) => {
    let o = ownerOf(r);
    return o ? o === user.member_id : user.admin;
  });
}
async function listAccounts(env) {
  return json3((await env.DB.prepare("SELECT * FROM accounts ORDER BY sort, created_at").all()).results);
}
async function saveAccount(req, env, id) {
  let b = await req.json(),
    name = clip(b.name, 40).trim(),
    kind = b.kind === "check" ? "check" : "credit";
  if (!name) return fail3("카드·계좌 이름을 입력해 주세요.");
  let hasSplit = b.split != null,
    split = b.split ? 1 : 0,
    hasSort = b.sort != null && Number.isFinite(Number(b.sort)),
    sort = hasSort ? Math.round(Number(b.sort)) : 50;
  if (id) {
    let old = await env.DB.prepare("SELECT name, sort, split, owner FROM accounts WHERE id = ?").bind(id).first();
    if (!old) return fail3("카드·계좌를 찾을 수 없습니다.", 404);
    if (
      (hasSort || (sort = old.sort),
      hasSplit || (split = old.split || 0),
      await env.DB.prepare("SELECT id FROM accounts WHERE name = ? AND id <> ?").bind(name, id).first())
    )
      return fail3("같은 이름이 이미 있어요.");
    let owner = b.owner != null ? clip(b.owner, 40) : old.owner || "",
      stmts = [
        env.DB.prepare("UPDATE accounts SET name = ?, kind = ?, sort = ?, split = ?, owner = ? WHERE id = ?").bind(
          name,
          kind,
          sort,
          split,
          owner,
          id,
        ),
      ];
    return (
      old.name !== name &&
        (stmts.push(env.DB.prepare("UPDATE ledger SET account = ? WHERE account = ?").bind(name, old.name)),
        stmts.push(env.DB.prepare("UPDATE ledger_repeat SET account = ? WHERE account = ?").bind(name, old.name))),
      await env.DB.batch(stmts),
      json3({ id })
    );
  }
  let exists = await env.DB.prepare("SELECT id FROM accounts WHERE name = ?").bind(name).first();
  if (exists) return json3({ id: exists.id, existed: !0 });
  let newId = validId(b.id) ? b.id : "a".concat(crypto.randomUUID().replace(/-/g, "").slice(0, 12));
  return (
    hasSplit || (split = /삼성\s*[14]$/.test(name) ? 1 : 0),
    await env.DB.prepare("INSERT INTO accounts (id, name, kind, sort, split, owner) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(newId, name, kind, sort, split, clip(b.owner || "", 40))
      .run(),
    json3({ id: newId }, 201)
  );
}