// worker.js — 조각 1 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: PERSONAL, PUBLIC_CFG, breakMin, pad, kstSec, workDay, roundUp1, ceil10, monthCalc, monthLimits, pad2, DAY, monthDates, workSummary, pad22, ymAdd, dim, monthEnd, weekdayOf, hm, won, cardPeriodOf, creditOf, ledgerRange, ledgerMonth, workMonth, healthMonth, pctTxt, fit, kakaoTexts, KN, UA, json, fail, now, kstDate, KN_SQL, knSchema, getSetting, putSetting, loadState, saveState, knConfigured, client, login, getJson, nextUrl, children, lists, toItem, saveItems, readPage, pullImages, kidsnoteSync, knCounts, kidsnoteRoute, PLURAL, cmOf, readComments, postComment …

// 우리가족 기록장 (나의 기록장) — worker.js (2026.12.29-e, 한 줄 배포용)
var PERSONAL = {};
var PUBLIC_CFG = {
  statsUrl: "https://family-log-dl.sw84-doo.workers.dev/stats/ingest",
  releaseBase: "https://family-log-dl.sw84-doo.workers.dev/",
};
var breakMin = (stay) => (stay < 270 ? 0 : stay < 540 ? 30 : 60),
  pad = (n) => String(n).padStart(2, "0"),
  kstSec = (date, h, mi = 0) =>
    Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h - 9, mi) / 1e3);
function workDay(rec, holiday) {
  if (!rec) return null;
  let hasTimes = rec.work_in != null && rec.work_out != null,
    fixed =
      rec.work_min != null && Number.isFinite(Number(rec.work_min))
        ? Math.max(0, Math.round(Number(rec.work_min)))
        : null;
  if (!hasTimes && fixed == null) return null;
  let stay = hasTimes
      ? Math.max(0, Math.round((rec.work_out - rec.work_in) / 60))
      : fixed + (fixed < 270 ? 0 : fixed < 510 ? 30 : 60),
    extra = Math.max(0, Number(rec.extra_min) || 0),
    excl = fixed != null ? Math.max(0, stay - fixed) : Math.min(breakMin(stay) + extra, stay),
    work = fixed ?? stay - excl,
    ov = (a, b) => Math.max(0, Math.min(rec.work_out, b) - Math.max(rec.work_in, a)),
    nightSec = hasTimes
      ? ov(kstSec(rec.date, -2), kstSec(rec.date, 6)) + ov(kstSec(rec.date, 22), kstSec(rec.date, 30))
      : 0,
    night = Math.min(work, Math.round(nightSec / 60));
  return holiday
    ? { stay, excl, extra, work, night, holiday: !0, ot: 0, special: work, specialExtra: Math.max(0, work - 480) }
    : { stay, excl, extra, work, night, holiday: !1, ot: Math.max(0, work - 480), special: 0, specialExtra: 0 };
}
var roundUp1 = (h) => Math.ceil(Number((h * 10).toFixed(6))) / 10,
  ceil10 = (won2) => Math.ceil(Number((won2 / 10).toFixed(6))) * 10;
function monthCalc(recs, cfg, isHoliday) {
  let wage = Number(cfg.wage) || 0,
    thr = (Number(cfg.threshold) || 0) * 60,
    byDate = new Map(),
    t = {
      work: 0,
      weekdayOT: 0,
      holidayWork: 0,
      holidayExtra: 0,
      night: 0,
      payOT: 0,
      payHoliday: 0,
      payNight: 0,
      leaveHours: 0,
      fullLeaveDays: 0,
    },
    cumOT = 0,
    paidOT = 0;
  for (let rec of recs) {
    let hol = isHoliday(rec.date),
      leave = Number(rec.leave_h) || 0;
    leave && !hol && ((t.leaveHours += leave), leave >= 8 && (t.fullLeaveDays += 1));
    let w = workDay(rec, hol);
    if (!w) continue;
    let payOT = 0;
    if (!hol) {
      cumOT += w.ot;
      let total = (Math.max(0, cumOT - thr) / 60) * wage * 1.5;
      ((payOT = total - paidOT), (paidOT = total));
    }
    let payHoliday = hol ? (w.special / 60) * wage * 1.5 + (w.specialExtra / 60) * wage * 0.5 : 0,
      payNight = (w.night / 60) * wage * 0.5;
    ((t.work += w.work),
      (t.weekdayOT += w.ot),
      (t.holidayWork += w.special),
      (t.holidayExtra += w.specialExtra),
      (t.night += w.night),
      (t.payHoliday += payHoliday),
      (t.payNight += payNight),
      byDate.set(rec.date, { ...w, payOT, payHoliday, payNight, pay: payOT + payHoliday + payNight, cumOT }));
  }
  let otMin = Math.max(0, cumOT - thr);
  return (
    (t.otHours = roundUp1(otMin / 60)),
    (t.holHours = roundUp1(t.holidayWork / 60)),
    (t.holExHours = roundUp1(t.holidayExtra / 60)),
    (t.nightHours = roundUp1(t.night / 60)),
    (t.payOT = ceil10(t.otHours * wage * 1.5)),
    (t.payHoliday = ceil10(t.holHours * wage * 1.5 + t.holExHours * wage * 0.5)),
    (t.payNight = ceil10(t.nightHours * wage * 0.5)),
    { byDate, totals: t }
  );
}
function monthLimits(y, m, isHoliday, leaveHours = 0, fullLeaveDays = 0) {
  let n = new Date(y, m, 0).getDate(),
    weekdays = 0;
  for (let d = 1; d <= n; d++) {
    let date = "".concat(y, "-").concat(pad(m), "-").concat(pad(d));
    isHoliday(date) || (weekdays += 1);
  }
  let byDays = weekdays * 8,
    byLaw = (40 / 7) * n;
  return {
    days: n,
    weekdays,
    workdays: weekdays - fullLeaveDays,
    byDays,
    byLaw,
    leaveHours,
    required: Math.min(byDays, byLaw) - leaveHours,
    max: Math.floor((52 / 7) * n),
  };
}
var pad2 = (n) => String(n).padStart(2, "0"),
  DAY = 480,
  monthDates = (y, m) => {
    let n = new Date(y, m, 0).getDate();
    return Array.from({ length: n }, (_, i) =>
      ""
        .concat(y, "-")
        .concat(pad2(m), "-")
        .concat(pad2(i + 1)),
    );
  };
function workSummary({ y, m, days, isHoliday, cfg, today, months }) {
  let dates = monthDates(y, m),
    recs = dates.map((d) => ({ date: d, ...(days.get(d) || {}) })),
    co = (months && months.get && months.get("".concat(y, "-").concat(pad2(m)))) || null,
    mcfg = co && co.wage ? { ...cfg, wage: co.wage } : cfg,
    { byDate, totals } = monthCalc(recs, mcfg, isHoliday),
    lim = { ...monthLimits(y, m, isHoliday, totals.leaveHours, totals.fullLeaveDays) };
  (co && co.required_h != null && (lim.required = Number(co.required_h)),
    co && co.max_h != null && (lim.max = Number(co.max_h)));
  let weekdayWork = 0,
    holidayWork = 0;
  for (let [d, c] of byDate) isHoliday(d) ? (holidayWork += c.work) : (weekdayWork += c.work);
  let total = weekdayWork + holidayWork,
    required = Math.round(lim.required * 60),
    max = lim.max * 60,
    leaveOf = (d) => Number((days.get(d) || {}).leave_h) || 0,
    remainDays = 0;
  for (let d of dates) {
    if (d < today || isHoliday(d) || leaveOf(d) >= 8) continue;
    let r = days.get(d) || {};
    (d === today && r.work_in != null && r.work_out != null && byDate.has(d)) || (remainDays += 1);
  }
  let avail = max - total,
    dailyAvail = remainDays ? Math.max(0, avail) / remainDays : null,
    elapsedReq = 0,
    elapsedWork = 0;
  for (let d of dates) {
    if (d >= today) break;
    if (isHoliday(d)) continue;
    elapsedReq += Math.max(0, DAY - leaveOf(d) * 60);
    let c = byDate.get(d);
    c && (elapsedWork += c.work);
  }
  let otBase =
      dates[dates.length - 1] < today ? Math.max(0, weekdayWork - required) : Math.max(0, elapsedWork - elapsedReq),
    thrMin = (Number(mcfg.threshold) || 0) * 60;
  ((totals.dailyOT = totals.weekdayOT),
    (totals.weekdayOT = otBase),
    (totals.otHours = roundUp1(Math.max(0, otBase - thrMin) / 60)),
    (totals.payOT = ceil10(totals.otHours * (Number(mcfg.wage) || 0) * 1.5)));
  let pay = totals.payOT + totals.payHoliday + totals.payNight;
  return {
    y,
    m,
    dates,
    byDate,
    totals,
    lim,
    total,
    weekdayWork,
    holidayWork,
    required,
    needed: Math.max(0, required - weekdayWork),
    max,
    avail,
    remainDays,
    dailyAvail,
    accOT: elapsedWork - elapsedReq,
    pay,
    wage: mcfg.wage,
    company: co,
  };
}
var pad22 = (n) => String(n).padStart(2, "0"),
  ymAdd = (ym, k) => {
    let y = Number(ym.slice(0, 4)),
      m = Number(ym.slice(5, 7)) + k;
    for (; m < 1;) ((m += 12), (y -= 1));
    for (; m > 12;) ((m -= 12), (y += 1));
    return "".concat(y, "-").concat(pad22(m));
  },
  dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(),
  monthEnd = (ym) => "".concat(ym, "-").concat(pad22(dim(Number(ym.slice(0, 4)), Number(ym.slice(5, 7))))),
  weekdayOf = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))).getUTCDay(),
  hm = (min) => {
    let m = Math.max(0, Math.round(min || 0));
    return "".concat(Math.floor(m / 60), ":").concat(pad22(m % 60));
  },
  won = (n) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
function cardPeriodOf(settings, y, m) {
  let d = Math.min(28, Math.max(1, Number(settings && settings.card_cycle_start) || 14)),
    ym = "".concat(y, "-").concat(pad22(m)),
    prev = ymAdd(ym, -1),
    from = "".concat(prev, "-").concat(pad22(d)),
    end = Number(settings && settings.card_cycle_end) || 0;
  if (end) return { from, to: "".concat(ym, "-").concat(pad22(Math.min(end, dim(y, m)))) };
  let to = d === 1 ? monthEnd(prev) : "".concat(ym, "-").concat(pad22(d - 1));
  return { from, to };
}
var creditOf = (accounts) => (name) => {
  let a = (accounts || []).find((x) => x.name === name);
  return a ? a.kind !== "check" : !0;
};
function ledgerRange(settings, y, m) {
  let ym = "".concat(y, "-").concat(pad22(m)),
    card = cardPeriodOf(settings, y, m),
    p = "".concat(ymAdd(ym, -1), "-01");
  return { from: card.from < p ? card.from : p, to: monthEnd(ym) };
}
function ledgerMonth(rows, { accounts = [], settings = {} }, y, m) {
  let ym = "".concat(y, "-").concat(pad22(m)),
    pym = ymAdd(ym, -1),
    isCredit = creditOf(accounts),
    isCardSettle = (x) => x.method === "카드" && !!x.account && isCredit(x.account),
    card = cardPeriodOf(settings, y, m),
    inM = (x, k) => String(x.date).startsWith(k),
    sum = (list) => list.reduce((n, x) => n + (Number(x.amount) || 0), 0),
    bank = rows.filter((x) => inM(x, ym) && !isCardSettle(x)),
    bOut = bank.filter((x) => x.type !== "income"),
    bankOut = sum(bOut),
    bankCard = sum(bOut.filter((x) => x.category === "카드")),
    bankIn = sum(bank.filter((x) => x.type === "income")),
    spent = (k) =>
      rows.filter(
        (x) => inM(x, k) && x.type === "expense" && !(!isCardSettle(x) && /^카드(대금)?$/.test(x.category || "")),
      ),
    now2 = spent(ym),
    before = spent(pym),
    byCat = (list) => {
      let mp = new Map();
      for (let x of list)
        mp.set(x.category || "미분류", (mp.get(x.category || "미분류") || 0) + (Number(x.amount) || 0));
      return mp;
    },
    cats = byCat(now2),
    prevCats = byCat(before),
    top = [...cats]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([c, v]) => ({ cat: c, amount: v, prev: prevCats.get(c) || 0 })),
    big = now2.slice().sort((a, b) => b.amount - a.amount)[0] || null,
    split = new Set((accounts || []).filter((a) => a.split).map((a) => a.name)),
    sam = rows.filter((x) => x.type === "expense" && x.date >= card.from && x.date <= card.to && split.has(x.account));
  return {
    bankOut,
    bankCard,
    bankIn,
    net: bankIn - bankOut,
    spent: sum(now2),
    spentPrev: sum(before),
    top,
    big: big ? { date: big.date, amount: big.amount, title: big.title || big.category || "" } : null,
    card,
    hasSplit: split.size > 0,
    company: sum(sam.filter((x) => x.scope === "company")),
    personal: sum(sam.filter((x) => x.scope !== "company")),
    settle: sum(rows.filter((x) => x.type === "income" && x.category === "정산" && inM(x, ym))),
  };
}
function workMonth({ y, m, days, cfg, months, holidays: holidays2, today }) {
  if (!cfg) return null;
  let s = workSummary({
      y,
      m,
      days,
      isHoliday: (d) => {
        let w = weekdayOf(d);
        return w === 0 || w === 6 || (holidays2 && holidays2.has(d));
      },
      cfg,
      today,
      months,
    }),
    t = s.totals,
    maxDay = null,
    workDays = 0;
  for (let [d, c] of s.byDate)
    (c.work > 0 && workDays++, (!maxDay || c.work > maxDay.work) && (maxDay = { date: d, work: c.work }));
  let thr = (Number(cfg.threshold) || 0) * 60;
  return {
    total: s.total,
    max: s.max,
    avail: s.avail,
    maxDay,
    workDays,
    weekdayWork: s.weekdayWork,
    required: s.required,
    otSum: t.weekdayOT + t.holidayWork,
    weekdayOT: t.weekdayOT,
    otPaid: Math.max(0, t.weekdayOT - thr),
    otHours: t.otHours,
    holHours: t.holHours,
    holExHours: t.holExHours,
    nightHours: t.nightHours,
    threshold: thr,
    holidayWork: t.holidayWork,
    holidayExtra: t.holidayExtra,
    night: t.night,
    pay: s.pay,
    payOT: t.payOT,
    payHoliday: t.payHoliday,
    payNight: t.payNight,
    wage: s.wage,
    company: s.company || null,
  };
}
function healthMonth(days) {
  let list = [...days.values()],
    steps = list.filter((d) => d.steps != null && d.steps > 0),
    sleeps = list
      .map((d) =>
        d.sleep_start != null && d.sleep_end != null && d.sleep_end > d.sleep_start
          ? Math.round((d.sleep_end - d.sleep_start) / 60)
          : null,
      )
      .filter((v) => v != null),
    hrs = list.filter((d) => d.hr && d.hr.avg),
    wts = list.filter((d) => d.body && d.body.weight).map((d) => ({ date: d.date, w: Number(d.body.weight) }));
  if (!steps.length && !sleeps.length && !hrs.length && !wts.length) return null;
  let totSteps = steps.reduce((n, d) => n + d.steps, 0),
    best = steps.slice().sort((a, b) => b.steps - a.steps)[0] || null;
  return {
    stepDays: steps.length,
    stepsAvg: steps.length ? Math.round(totSteps / steps.length) : 0,
    stepsTotal: totSteps,
    stepsBest: best ? { date: best.date, steps: best.steps } : null,
    steps10k: steps.filter((d) => d.steps >= 1e4).length,
    sleepDays: sleeps.length,
    sleepAvg: sleeps.length ? sleeps.reduce((n, v) => n + v, 0) / sleeps.length : 0,
    sleepShort: sleeps.filter((v) => v < 360).length,
    hrAvg: hrs.length ? Math.round(hrs.reduce((n, d) => n + d.hr.avg, 0) / hrs.length) : 0,
    weightFirst: wts[0] || null,
    weightLast: wts.length ? wts[wts.length - 1] : null,
  };
}
var pctTxt = (now2, before) => {
    if (!before) return "";
    let p = Math.round(((now2 - before) / before) * 100);
    return p === 0 ? "지난달과 같음" : "지난달보다 ".concat(Math.abs(p), "% ").concat(p > 0 ? "↑" : "↓");
  },
  fit = (lines) => {
    let out = lines.filter(Boolean);
    for (; out.join("\n").length > 200 && out.length > 1;) out.pop();
    return out.join("\n").slice(0, 200);
  };
function kakaoTexts(ym, { ledger, work, health }) {
  let M = "".concat(Number(ym.slice(5, 7)), "월"),
    msgs = [];
  if (ledger) {
    let L = ledger;
    msgs.push(
      fit([
        "💰 ".concat(M, " 가계부"),
        "통장 지출 ".concat(won(L.bankOut), "원 (카드값 ").concat(won(L.bankCard), ")"),
        "통장 입금 ".concat(won(L.bankIn), "원"),
        "합계 ".concat(L.net < 0 ? "−" : "+").concat(won(Math.abs(L.net)), "원"),
        "실제 쓴 돈 "
          .concat(won(L.spent), "원")
          .concat(L.spentPrev ? " (".concat(pctTxt(L.spent, L.spentPrev), ")") : ""),
        L.top.length
          ? "많이 쓴 곳: ".concat(
              L.top
                .slice(0, 3)
                .map((c) => "".concat(c.cat, " ").concat(won(c.amount)))
                .join(", "),
            )
          : "",
        L.hasSplit ? "삼성카드 회사 ".concat(won(L.company), " · 정산 ").concat(won(L.settle)) : "",
      ]),
    );
  }
  if (work) {
    let W = work;
    msgs.push(
      fit([
        "🏢 ".concat(M, " 근무 (").concat(W.workDays, "일)"),
        "월 근무 ".concat(hm(W.total), " / 최대 ").concat(hm(W.max)),
        "평일 근무 ".concat(hm(W.weekdayWork), " (필수 ").concat(hm(W.required), ")"),
        "초과근무 합계 ".concat(hm(W.otSum)),
        " · 평일초과 "
          .concat(hm(W.weekdayOT), " · 주말·휴일 ")
          .concat(hm(W.holidayWork), " · 심야 ")
          .concat(hm(W.night)),
        "초과수당 ".concat(won(W.pay), "원"),
        " (평일 ".concat(won(W.payOT), " · 휴일 ").concat(won(W.payHoliday), " · 심야 ").concat(won(W.payNight), ")"),
      ]),
    );
  }
  if (health) {
    let H = health,
      dw = H.weightFirst && H.weightLast && H.weightFirst !== H.weightLast ? H.weightLast.w - H.weightFirst.w : null;
    msgs.push(
      fit([
        "❤️ ".concat(M, " 헬스"),
        H.stepDays ? "걸음 하루 ".concat(won(H.stepsAvg), " (1만↑ ").concat(H.steps10k, "일)") : "",
        H.sleepDays ? "수면 평균 ".concat(hm(H.sleepAvg), " (6시간 미만 ").concat(H.sleepShort, "일)") : "",
        H.hrAvg ? "심박 평균 ".concat(H.hrAvg) : "",
        H.weightLast
          ? "체중 "
              .concat(H.weightLast.w, "kg")
              .concat(dw != null ? " (".concat(dw >= 0 ? "+" : "").concat(dw.toFixed(1), ")") : "")
          : "",
      ]),
    );
  }
  return msgs;
}
var KN = "https://www.kidsnote.com",
  UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36";
var json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    }),
  fail = (error, status = 400) => json({ error }, status),
  now = () => Math.floor(Date.now() / 1e3),
  kstDate = (iso) => {
    if (!iso) return "";
    let s = String(iso);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    let t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t + 324e5).toISOString().slice(0, 10) : s.slice(0, 10);
  },
  KN_SQL = [
    "CREATE TABLE IF NOT EXISTS kn_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, child_id TEXT NOT NULL DEFAULT '', child_name TEXT NOT NULL DEFAULT '',\n    member TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '',\n    class_name TEXT NOT NULL DEFAULT '', images TEXT NOT NULL DEFAULT '[]', video INTEGER NOT NULL DEFAULT 0, n_img INTEGER NOT NULL DEFAULT 0,\n    done INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE INDEX IF NOT EXISTS idx_kn_date ON kn_items (date)",
    "ALTER TABLE kn_items ADD COLUMN comments TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE kn_items ADD COLUMN comments_at INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE kn_items ADD COLUMN cm_new_at INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE kn_items ADD COLUMN seen_at INTEGER NOT NULL DEFAULT 0",
    "CREATE INDEX IF NOT EXISTS idx_kn_pending ON kn_items (date) WHERE done < n_img",
  ];
async function knSchema(env) {
  for (let sql of KN_SQL)
    await env.DB.prepare(sql)
      .run()
      .catch((err) => {
        if (!/duplicate column/i.test(String(err && err.message))) throw err;
      });
}
var getSetting = async (env, key) =>
    (await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
      .bind(key)
      .first("value")
      .catch(() => null)) || "",
  putSetting = (env, key, value) =>
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").bind(key, value).run();
async function loadState(env) {
  try {
    return JSON.parse((await getSetting(env, "_kn_state")) || "{}") || {};
  } catch {
    return {};
  }
}
var saveState = (env, st) => putSetting(env, "_kn_state", JSON.stringify(st));
async function knConfigured(env) {
  return !!(await getSetting(env, "_kn_user"));
}
function client(env, st, budget) {
  let c = {
    left: budget,
    async get(url, { auth = !0, raw = !1 } = {}) {
      if (c.left <= 0) throw Object.assign(new Error("budget"), { budget: !0 });
      c.left--;
      let headers = {
        "User-Agent": UA,
        Accept: raw ? "*/*" : "application/json, text/plain, */*",
        "Accept-Language": "ko",
        Referer: "".concat(KN, "/"),
      };
      return (
        auth &&
          st.session &&
          /(^|\.)kidsnote\.com$/.test(new URL(url).hostname) &&
          (headers.Cookie = "sessionid=".concat(st.session)),
        fetch(url, { headers })
      );
    },
  };
  return c;
}
async function login(env, st, c) {
  let user = await getSetting(env, "_kn_user"),
    pass = await getSetting(env, "_kn_pass");
  if (!user || !pass) throw new Error("키즈노트 아이디·비밀번호가 없어요. ⚙에서 넣어 주세요.");
  if (st.login_fail && now() - st.login_fail < 1800 && !st.force_login)
    throw new Error(
      "키즈노트 로그인을 잠시 쉬는 중이에요(".concat(st.login_err || "지난번 실패", "). 30분 뒤에 다시 해요."),
    );
  if (((st.login_fail = now()), (st.force_login = !1), c.left < 3))
    throw Object.assign(new Error("budget"), { budget: !0 });
  c.left--;
  let f2 = await fetch("".concat(KN, "/api/v1/second-factors/").concat(encodeURIComponent(user), "/"), {
    headers: { "User-Agent": UA, Accept: "application/json" },
  }).catch(() => null);
  if (f2 && f2.ok) {
    let b = await f2.json().catch(() => ({}));
    if (b && b.is_enabled && Array.isArray(b.second_factors) && b.second_factors.length)
      throw (
        (st.login_err = "2단계 인증이 켜져 있어요"),
        new Error(
          "키즈노트 2단계 인증이 켜져 있어서 자동 로그인을 할 수 없어요. 키즈노트 앱 설정에서 2단계 인증을 꺼 주세요.",
        )
      );
  }
  c.left--;
  let r = await fetch("".concat(KN, "/api/web/login/"), {
      method: "POST",
      headers: {
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "ko",
        Origin: KN,
        Referer: "".concat(KN, "/login"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username: user, password: pass, remember_me: !0 }),
    }),
    body = await r.json().catch(() => ({})),
    code = (body && (body.code || body.err_code)) || "";
  if (r.status >= 400 || code) {
    let msg =
      code === "invalid_password"
        ? "아이디 또는 비밀번호가 맞지 않아요"
        : code === "blocked"
          ? "키즈노트가 계정을 잠갔어요. 키즈노트 앱에서 한 번 로그인해 주세요"
          : code === "already_login"
            ? "다른 곳에서 로그인 중이라 거절됐어요"
            : "로그인 실패 (HTTP ".concat(r.status).concat(code ? " ".concat(code) : "", ")");
    throw ((st.login_err = msg), new Error("키즈노트: ".concat(msg)));
  }
  let sid = "",
    cookies =
      typeof r.headers.getSetCookie == "function" ? r.headers.getSetCookie() : [r.headers.get("set-cookie") || ""];
  for (let ck of cookies) {
    let m = String(ck).match(/(?:^|[;,]\s*)sessionid=([^;,\s]+)/);
    m && (sid = m[1]);
    let t = String(ck).match(/(?:^|[;,]\s*)csrftoken=([^;,\s]+)/);
    t && (st.csrf = t[1]);
  }
  if ((sid || (sid = (body && (body.session_id || body.sessionid)) || ""), !sid))
    throw (
      (st.login_err = "로그인은 됐는데 세션을 못 받았어요"),
      new Error("키즈노트 로그인은 됐는데 세션 값을 받지 못했어요.")
    );
  return ((st.session = sid), (st.session_at = now()), (st.login_err = ""), (st.login_fail = 0), sid);
}
async function getJson(env, st, c, url) {
  st.session || (await login(env, st, c));
  let r = await c.get(url);
  if ((r.status === 401 && ((st.session = ""), await login(env, st, c), (r = await c.get(url))), !r.ok))
    throw new Error("키즈노트 ".concat(r.status, " (").concat(new URL(url).pathname, ")"));
  return r.json();
}
var nextUrl = (base, nxt) => {
  if (!nxt) return null;
  if (/^https?:/.test(nxt)) {
    let u2 = new URL(nxt);
    return /(^|\.)kidsnote\.com$/.test(u2.hostname) ? ((u2.protocol = "https:"), u2.toString()) : null;
  }
  let u = new URL(base);
  return (u.searchParams.set("cursor", nxt), u.toString());
};
async function children(env, st, c) {
  let b = await getJson(env, st, c, "".concat(KN, "/api/v1/me/children/")),
    list = (b && (b.results || b.children)) || [],
    members = (await env.DB.prepare("SELECT id, name FROM members").all()).results;
  return (
    (st.children = list.map((x) => {
      let en = Array.isArray(x.enrollment) ? x.enrollment[0] || {} : x.enrollment || {},
        mem = members
          .filter((mm) => mm.name && String(x.name || "").includes(mm.name))
          .sort((a, b2) => b2.name.length - a.name.length)[0],
        ft = String(x.family_type || (x.parent && (x.parent.family_type || x.parent.type)) || "").toLowerCase();
      return {
        rel: /mother|mom|엄마/.test(ft) ? "엄마" : /father|dad|아빠/.test(ft) ? "아빠" : "",
        id: String(x.id),
        name: String(x.name || ""),
        center: String(en.center_id || en.center || ""),
        center_name: String(en.center_name || ""),
        cls: String(en.class_id || en.belong_to_class || ""),
        member: mem ? mem.id : "",
      };
    })),
    st.children
  );
}
function lists(st) {
  let out = [];
  for (let ch of st.children || [])
    (out.push({
      key: "r-".concat(ch.id),
      kind: "report",
      child: ch,
      url: ""
        .concat(KN, "/api/v1_2/children/")
        .concat(ch.id, "/reports/?page_size=30&tz=Asia/Seoul&child=")
        .concat(ch.id),
    }),
      out.push({
        key: "a-".concat(ch.id),
        kind: "album",
        child: ch,
        url: "".concat(KN, "/api/v1/children/").concat(ch.id, "/albums/?page_size=30&tz=Asia/Seoul"),
      }));
  let centers = new Set();
  for (let ch of st.children || [])
    !ch.center ||
      centers.has(ch.center) ||
      (centers.add(ch.center),
      out.push({
        key: "n-".concat(ch.center),
        kind: "notice",
        child: { id: "", name: ch.center_name || "원 공지", member: "" },
        url: "".concat(KN, "/api/v1/centers/").concat(ch.center, "/notices/?page_size=30"),
      }));
  return out;
}
function toItem(kind, x, child) {
  let date = kstDate(kind === "album" ? x.created || x.date_written : x.date_written || x.created),
    imgs = (x.attached_images || x.attached_pictures || x.images || [])
      .map((im) =>
        typeof im == "string"
          ? { l: im, s: im }
          : { l: im.large || im.original || im.url || "", s: im.small || im.large || im.original || "" },
      )
      .filter((im) => im.l),
    author = x.author_name || (x.author && (x.author.name || x.author.type)) || "";
  return {
    id: "".concat(kind[0], "-").concat(x.id),
    kind,
    child_id: child ? child.id : "",
    child_name: child ? child.name : x.center_name || "",
    member: child ? child.member : "",
    date,
    title: String(x.title || (kind === "report" ? "알림장" : kind === "album" ? "앨범" : "공지")).slice(0, 200),
    content: String(x.content || x.body || "").slice(0, 8e3),
    author: String(author).slice(0, 60),
    class_name: String(x.class_name || "").slice(0, 60),
    images: imgs,
    video: x.attached_video || x.video ? 1 : 0,
  };
}
async function saveItems(env, items, since) {
  let keep = items.filter((it) => it.date && it.date >= since);
  return keep.length
    ? (
        await env.DB.batch(
          keep.map((it) =>
            env.DB.prepare(
              "INSERT OR IGNORE INTO kn_items (id, kind, child_id, child_name, member, date, title, content, author, class_name, images, video, n_img, seen_at)\n         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ).bind(
              it.id,
              it.kind,
              it.child_id,
              it.child_name,
              it.member,
              it.date,
              it.title,
              it.content,
              it.author,
              it.class_name,
              JSON.stringify(it.images),
              it.video,
              it.images.length,
              now(),
            ),
          ),
        )
      ).reduce((n, r) => n + ((r.meta && r.meta.changes) || 0), 0)
    : 0;
}
async function readPage(env, st, c, L, url, since) {
  let b = await getJson(env, st, c, url),
    items = ((b && (b.results || b.reports || b.albums || b.notices)) || []).map((x) => toItem(L.kind, x, L.child)),
    added = await saveItems(env, items, since),
    oldest = items.reduce((a, it) => (it.date && it.date < a ? it.date : a), "9999");
  return { added, next: nextUrl(L.url, b && b.next), oldest };
}
async function pullImages(env, st, c) {
  let saved = 0,
    failed = 0,
    rows = (
      await env.DB.prepare(
        "SELECT id, images, done, n_img, failed FROM kn_items WHERE done < n_img ORDER BY date DESC, id DESC LIMIT 12",
      ).all()
    ).results;
  for (let row of rows) {
    let imgs = JSON.parse(row.images || "[]"),
      done = row.done,
      bad = row.failed;
    for (; done < row.n_img && c.left >= 2;) {
      let im = imgs[done] || {},
        ok = !1;
      try {
        let r = await c.get(im.l, { raw: !0 });
        if (r.ok) {
          let type = r.headers.get("content-type") || "image/jpeg";
          if (
            (await env.MEDIA.put("kn/".concat(row.id, "/").concat(done), await r.arrayBuffer(), {
              httpMetadata: { contentType: type },
            }),
            im.s && im.s !== im.l)
          ) {
            let s = await c.get(im.s, { raw: !0 });
            s.ok &&
              (await env.MEDIA.put("kn/".concat(row.id, "/").concat(done, "s"), await s.arrayBuffer(), {
                httpMetadata: { contentType: s.headers.get("content-type") || type },
              }));
          }
          ok = !0;
        }
      } catch (err) {
        if (err.budget) break;
      }
      (ok ? saved++ : (failed++, bad++),
        done++,
        await env.DB.prepare("UPDATE kn_items SET done = ?, failed = ? WHERE id = ?").bind(done, bad, row.id).run());
    }
    if (c.left < 2) break;
  }
  return { saved, failed };
}
async function kidsnoteSync(env, { budget = 45, force = !1, backlog = !0 } = {}) {
  if (!(await knConfigured(env))) return { configured: !1 };
  let lock = Number(await getSetting(env, "_kn_lock")) || 0;
  if (now() - lock < 60) return { busy: !0, ...(await knCounts(env)) };
  await putSetting(env, "_kn_lock", String(now()));
  let st = await loadState(env),
    since = (await getSetting(env, "_kn_since")) || "2026-03-01",
    c = client(env, st, budget),
    out = { added: 0, saved: 0, failed: 0, error: "" };
  try {
    if (force || !st.head_at || now() - st.head_at >= 3600 || !st.children) {
      (await children(env, st, c), (st.lists = st.lists || {}));
      for (let L of lists(st)) {
        let prev = st.lists[L.key];
        try {
          let p = await readPage(env, st, c, L, prev ? L.url.replace("page_size=30", "page_size=10") : L.url, since);
          ((out.added += p.added), prev || (st.lists[L.key] = { next: p.oldest < since ? null : p.next }));
        } catch (err) {
          if (err.budget) throw err;
          if (L.kind === "album" && !prev) {
            L.url = L.url.replace("/api/v1/children/", "/api/v1_2/children/");
            try {
              let p = await readPage(env, st, c, L, L.url, since);
              ((out.added += p.added), (st.lists[L.key] = { next: p.oldest < since ? null : p.next, url: L.url }));
            } catch (e2) {
              if (e2.budget) throw e2;
              st.lists[L.key] = { next: null, err: e2.message };
            }
          } else prev || (st.lists[L.key] = { next: null, err: err.message });
        }
      }
      let since7 = new Date(Date.now() + 9 * 36e5 - 7 * 864e5).toISOString().slice(0, 10),
        recent = (
          await env.DB.prepare(
            "SELECT id FROM kn_items WHERE date >= ? AND date >= '2026-11-01' AND comments_at < ? ORDER BY date DESC LIMIT 6",
          )
            .bind(since7, now() - 3600)
            .all()
            .catch(() => ({ results: [] }))
        ).results;
      for (let row of recent) {
        if (c.left < 12) break;
        await readComments(env, st, c, row.id).catch((err) => {
          if (err.budget) throw err;
        });
      }
      ((st.head_at = now()), await saveState(env, st));
    }
    for (let L of backlog ? lists(st) : []) {
      let s = (st.lists || {})[L.key];
      if (!s || !s.next || c.left < 10) continue;
      s.url && (L.url = s.url);
      let p = await readPage(env, st, c, L, s.next, since);
      ((out.added += p.added), (s.next = p.oldest < since ? null : p.next));
      break;
    }
    let im = await pullImages(env, st, c);
    ((out.saved = im.saved), (out.failed = im.failed), (st.error = ""));
  } catch (err) {
    err.budget || ((out.error = err.message), (st.error = err.message));
  } finally {
    ((st.sync_at = now()), await saveState(env, st), await putSetting(env, "_kn_lock", "0"));
  }
  return { ...out, ...(await knCounts(env)) };
}
async function knCounts(env) {
  let r = await env.DB.prepare(
      "SELECT COUNT(*) AS n, COALESCE(SUM(n_img - done), 0) AS pending FROM kn_items WHERE done < n_img",
    )
      .first()
      .catch(() => null),
    backlog = Object.values((await loadState(env)).lists || {}).some((x) => x && x.next);
  return { pending: (r && Number(r.pending)) || 0, backlog };
}
async function kidsnoteRoute(req, env, url, user, p, m) {
  let q = url.searchParams,
    r;
  if ((r = p.match(/^\/api\/kidsnote\/img\/([a-z]-\d+)\/(\d+s?)$/)) && m === "GET") {
    let obj = await env.MEDIA.get("kn/".concat(r[1], "/").concat(r[2])),
      alt = !obj && r[2].endsWith("s") ? await env.MEDIA.get("kn/".concat(r[1], "/").concat(r[2].slice(0, -1))) : null,
      o = obj || alt;
    if (!o) return fail("not found", 404);
    let h = new Headers();
    return (
      o.writeHttpMetadata(h),
      h.set("etag", o.httpEtag),
      h.set("cache-control", "private, max-age=2592000, immutable"),
      new Response(o.body, { headers: h })
    );
  }
  if (p === "/api/kidsnote" && m === "GET") {
    let limit = Math.min(60, Math.max(1, Number(q.get("limit")) || 30)),
      before = q.get("before") || "9999-12-31",
      where2 = ["date <= ?"],
      args = [before];
    (q.get("after_id") && (where2.push("NOT (date = ? AND id >= ?)"), args.push(before, q.get("after_id"))),
      q.get("child") && (where2.push("(child_name = ? OR kind = 'notice')"), args.push(q.get("child"))),
      ["report", "album", "notice"].includes(q.get("kind")) && (where2.push("kind = ?"), args.push(q.get("kind"))));
    let rows = (
      await env.DB.prepare(
        "SELECT id, kind, child_id, child_name, member, date, title, content, author, class_name, video, n_img, done, failed, comments, comments_at FROM kn_items WHERE ".concat(
          where2.join(" AND "),
          " ORDER BY date DESC, id DESC LIMIT ?",
        ),
      )
        .bind(...args, limit)
        .all()
    ).results;
    return json(rows);
  }
  if (p === "/api/kidsnote/status" && m === "GET") {
    let st = await loadState(env),
      total = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(done - failed), 0) AS imgs FROM kn_items")
        .first()
        .catch(() => ({ n: 0, imgs: 0 }));
    return json({
      configured: await knConfigured(env),
      user: user.admin ? await getSetting(env, "_kn_user") : void 0,
      since: (await getSetting(env, "_kn_since")) || "2026-03-01",
      children: (st.children || []).map((x) => ({
        id: x.id,
        name: x.name,
        member: x.member,
        center_name: x.center_name,
        rel: x.rel || "",
      })),
      sync_at: st.sync_at || 0,
      head_at: st.head_at || 0,
      error: st.error || "",
      items: Number(total.n) || 0,
      images: Number(total.imgs) || 0,
      ...(await env.DB.prepare(
        "SELECT MAX(date) AS last_date, MAX(seen_at) AS seen, MAX(cm_new_at) AS cm FROM kn_items",
      )
        .first()
        .then((x) => ({
          last_date: (x && x.last_date) || "",
          activity_at: Math.max(Number(x && x.seen) || 0, Number(x && x.cm) || 0),
        }))
        .catch(() => ({ last_date: "", activity_at: 0 }))),
      ...(await knCounts(env)),
    });
  }
  if (p === "/api/kidsnote/comments" && m === "GET") {
    let ids = String(q.get("ids") || "")
        .split(",")
        .filter((x) => /^[ran]-\d+$/.test(x))
        .slice(0, 8),
      st = await loadState(env),
      c = client(env, st, 12),
      out = {};
    try {
      for (let id of ids) {
        let row = await env.DB.prepare("SELECT comments, comments_at FROM kn_items WHERE id = ?").bind(id).first();
        if (row) {
          if (row.comments_at && now() - row.comments_at < 1200 && !q.get("fresh")) {
            out[id] = JSON.parse(row.comments || "[]");
            continue;
          }
          out[id] = await readComments(env, st, c, id);
        }
      }
    } catch (err) {
      if (!err.budget) return fail(err.message, 502);
    } finally {
      await saveState(env, st);
    }
    return json(out);
  }
  if ((r = p.match(/^\/api\/kidsnote\/comments\/([ran]-\d+)$/)) && m === "POST") {
    if (!user.perms || !user.perms.edit) return fail("기록을 쓸 권한이 없어요.", 403);
    let b = await req.json().catch(() => ({})),
      text = String(b.content || "")
        .trim()
        .slice(0, 2e3),
      author = String(b.author_name || "")
        .trim()
        .slice(0, 30);
    if (!text) return fail("댓글을 입력해 주세요.");
    let st = await loadState(env),
      c = client(env, st, 10);
    try {
      let item = await env.DB.prepare("SELECT child_id, child_name FROM kn_items WHERE id = ?").bind(r[1]).first(),
        ch =
          (st.children || []).find((x) => item && (x.id === item.child_id || x.name === item.child_name)) ||
          (st.children || [])[0] ||
          {},
        short = String(ch.name || "").length >= 3 ? ch.name.slice(1) : ch.name || "";
      await postComment(
        env,
        st,
        c,
        r[1],
        text,
        author ||
          ""
            .concat(short, " ")
            .concat(ch.rel || "엄마")
            .trim(),
      );
      let list = await readComments(env, st, c, r[1], { mine: !0 });
      return json({ ok: !0, comments: list });
    } catch (err) {
      return fail(err.message, 502);
    } finally {
      await saveState(env, st);
    }
  }
  if (p === "/api/kidsnote/sync" && m === "POST") {
    let b = await req.json().catch(() => ({}));
    return json(await kidsnoteSync(env, { budget: 45, force: !!b.force }));
  }
  if (p === "/api/kidsnote/setup" && m === "PUT") {
    if (!user.admin) return fail("키즈노트 연결은 관리자만 바꿀 수 있어요.", 403);
    let b = await req.json().catch(() => ({})),
      id = String(b.user || "")
        .trim()
        .slice(0, 100),
      pw = String(b.pass || "").slice(0, 200),
      since = /^\d{4}-\d{2}-\d{2}$/.test(b.since || "") ? b.since : "2026-03-01";
    if (!id) return fail("키즈노트 아이디를 넣어 주세요.");
    let oldUser = await getSetting(env, "_kn_user");
    if (!pw && (!oldUser || oldUser !== id)) return fail("비밀번호를 넣어 주세요.");
    (await knSchema(env), await putSetting(env, "_kn_user", id), pw && (await putSetting(env, "_kn_pass", pw)));
    let oldSince = await getSetting(env, "_kn_since");
    await putSetting(env, "_kn_since", since);
    let st = await loadState(env);
    ((pw || oldUser !== id) && ((st.session = ""), (st.login_fail = 0), (st.force_login = !0)),
      oldSince !== since && (st.lists = {}),
      (st.head_at = 0),
      await saveState(env, st));
    let c = client(env, st, 6);
    try {
      return (
        await children(env, st, c),
        (st.error = ""),
        await saveState(env, st),
        json({ ok: !0, children: st.children })
      );
    } catch (err) {
      return ((st.error = err.message), await saveState(env, st), fail(err.message, 502));
    }
  }
  return p === "/api/kidsnote/setup" && m === "DELETE"
    ? user.admin
      ? (await env.DB.batch(
          ["_kn_user", "_kn_pass", "_kn_state", "_kn_lock"].map((k) =>
            env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(k),
          ),
        ),
        json({ ok: !0 }))
      : fail("키즈노트 연결은 관리자만 바꿀 수 있어요.", 403)
    : fail("not found", 404);
}
var PLURAL = { r: "reports", a: "albums", n: "notices" },
  cmOf = (x) => ({
    id: x.id,
    text: String(x.content || x.comment || x.body || x.text || "").slice(0, 2e3),
    who: String(
      x.author_name ||
        (x.author && (x.author.name || x.author.nickname)) ||
        (x.user && x.user.name) ||
        x.writer_name ||
        x.name ||
        "",
    ).slice(0, 40),
    role: String((x.author && x.author.type) || x.author_type || x.type || ""),
    at: String(x.created || x.created_at || x.date_created || ""),
    replies: Array.isArray(x.replies || x.children) ? (x.replies || x.children).map(cmOf) : [],
  });
async function readComments(env, st, c, id, { mine = !1 } = {}) {
  let [k, num] = id.split("-"),
    b = await getJson(
      env,
      st,
      c,
      "".concat(KN, "/api/v1/").concat(PLURAL[k], "/").concat(num, "/comments/?page_size=100"),
    ),
    list = ((b && (b.results || b.comments)) || (Array.isArray(b) ? b : [])).map(cmOf),
    prev = await env.DB.prepare("SELECT comments, comments_at FROM kn_items WHERE id = ?")
      .bind(id)
      .first()
      .catch(() => null),
    count = (l) => l.reduce((n, x) => n + 1 + (x.replies || []).length, 0),
    before = 0;
  try {
    before = prev && prev.comments ? count(JSON.parse(prev.comments)) : 0;
  } catch {
    before = 0;
  }
  let grew = prev && prev.comments_at && count(list) > before && !mine;
  return (
    await env.DB.prepare(
      "UPDATE kn_items SET comments = ?, comments_at = ?".concat(grew ? ", cm_new_at = ?" : "", " WHERE id = ?"),
    )
      .bind(JSON.stringify(list), now(), ...(grew ? [now()] : []), id)
      .run(),
    list
  );
}
async function postComment(env, st, c, id, text, author) {
  let [k, num] = id.split("-");
  if ((st.session || (await login(env, st, c)), !st.csrf)) {
    c.left--;
    let h = await fetch("".concat(KN, "/"), {
        headers: { "User-Agent": UA, Cookie: "sessionid=".concat(st.session) },
      }).catch(() => null),
      cookies = h
        ? typeof h.headers.getSetCookie == "function"
          ? h.headers.getSetCookie()
          : [h.headers.get("set-cookie") || ""]
        : [];
    for (let ck of cookies) {
      let t = String(ck).match(/(?:^|[;,]\s*)csrftoken=([^;,\s]+)/);
      t && (st.csrf = t[1]);
    }
  }
  let send = async () => (
      c.left--,
      fetch("".concat(KN, "/api/v1/").concat(PLURAL[k], "/").concat(num, "/comments/"), {
        method: "POST",
        headers: {
          "User-Agent": UA,
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "ko",
          "Content-Type": "application/json",
          Origin: KN,
          Referer: "".concat(KN, "/"),
          Cookie: "sessionid=".concat(st.session).concat(st.csrf ? "; csrftoken=".concat(st.csrf) : ""),
          ...(st.csrf ? { "X-CSRFToken": st.csrf } : {}),
        },
        body: JSON.stringify({ content: text, author_name: author }),
      })
    ),
    r = await send();
  if ((r.status === 401 && ((st.session = ""), await login(env, st, c), (r = await send())), !r.ok)) {
    let body = (await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
    throw new Error(
      "키즈노트가 댓글을 받지 않았어요 (HTTP "
        .concat(r.status)
        .concat(body ? ": ".concat(body) : "", "). 키즈노트 앱에서 써 주세요."),
    );
  }
}
var json2 = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    }),
  fail2 = (msg, status = 400) => json2({ error: msg }, status),
  KINDS = ["contract", "slip", "wht"];
async function paySchema(env) {
  (await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS pay_docs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  ).run(),
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_pay_kind ON pay_docs (kind, key)").run());
}
var SEED = PERSONAL.paySeed || [];
async function paySeed(env) {
  for (let x of SEED) {
    let monthly = x.base + x.conv + x.fot,
      d = { ...x, monthly, annual: monthly * 12, manual: [], seed: 1 },
      row = await env.DB.prepare("SELECT id, data FROM pay_docs WHERE kind = 'contract' AND key = ?")
        .bind(x.from)
        .first();
    row
      ? String(row.id).startsWith("pseed") &&
        (await env.DB.prepare("UPDATE pay_docs SET data = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(JSON.stringify(d), row.id)
          .run())
      : await env.DB.prepare("INSERT INTO pay_docs (id, kind, key, data) VALUES (?, 'contract', ?, ?)")
          .bind("pseed".concat(x.from.slice(0, 4)), x.from, JSON.stringify(d))
          .run();
  }
  let all = await readRates(env),
    r = all[2026] || {};
  !r.hi_amt &&
    !r.hi2_amt &&
    ((all[2026] = { ...r, hi_amt: 611510, hi2_amt: 171210 }),
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_pay_rates', ?)")
      .bind(JSON.stringify(all))
      .run());
}
var parse = (s) => {
    try {
      return JSON.parse(s || "{}") || {};
    } catch {
      return {};
    }
  },
  rowOut = (r) => ({ id: r.id, kind: r.kind, key: r.key, data: parse(r.data), updated_at: r.updated_at });
async function readRates(env) {
  let v = await env.DB.prepare("SELECT value FROM settings WHERE key = '_pay_rates'")
    .first("value")
    .catch(() => null);
  return parse(v);
}
async function contractWages(env, months) {
  let rows = [];
  try {
    rows = (await env.DB.prepare("SELECT data FROM pay_docs WHERE kind = 'contract' ORDER BY key").all()).results;
  } catch {
    return months;
  }
  if (!rows.length) return months;
  let byYm = new Map(months.map((x) => [x.ym, { ...x }]));
  for (let r of rows) {
    let d = parse(r.data),
      wage = Math.round(Number(d.wage) || 0);
    if (!(wage > 0) || !/^\d{4}-\d{2}/.test(d.from || "") || !/^\d{4}-\d{2}/.test(d.to || "")) continue;
    let y = Number(d.from.slice(0, 4)),
      m = Number(d.from.slice(5, 7)),
      end = d.to.slice(0, 7);
    for (let i = 0; i < 36; i++) {
      let ym = "".concat(y, "-").concat(String(m).padStart(2, "0"));
      if (ym > end) break;
      let cur = byYm.get(ym);
      (cur
        ? cur.wage || (cur.wage = wage)
        : byYm.set(ym, { ym, wage, required_h: null, max_h: null, ot_h: null, ot_pay: null, from_contract: !0 }),
        m++,
        m > 12 && ((m = 1), y++));
    }
  }
  return [...byYm.values()].sort((a, b) => (a.ym < b.ym ? -1 : 1));
}