// monthsum.js — 조각 1 (읽기용으로 편 사본. 원본: server/monthsum.js)
// 이 조각의 이름들: pad2, ymAdd, dim, monthEnd, weekdayOf, hm, won, md, cardPeriodOf, creditOf, ledgerRange, ledgerMonth, workMonth, healthMonth, pctTxt, fit, kakaoTexts

// 나의 기록장 — 한 달 요약 계산 (monthsum.js)
// 화면 없이 계산만 해요. 앱의 '월간 요약' 창(popups.js)과 서버의 카톡 월간 요약(worker.js)이 같은 숫자를 쓰도록 한곳에 둬요.
import { workSummary } from "./worksum.js";

const pad2 = (n) => String(n).padStart(2, "0");
export const ymAdd = (ym, k) => {
  let y = Number(ym.slice(0, 4));
  let m = Number(ym.slice(5, 7)) + k;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  return `${y}-${pad2(m)}`;
};
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const monthEnd = (ym) => `${ym}-${pad2(dim(Number(ym.slice(0, 4)), Number(ym.slice(5, 7))))}`;
export const weekdayOf = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))).getUTCDay();
export const hm = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}:${pad2(m % 60)}`;
};
export const won = (n) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
export const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;

// 카드 정산 기간 (ledger.js의 cardPeriod와 같은 규칙)
export function cardPeriodOf(settings, y, m) {
  const d = Math.min(28, Math.max(1, Number(settings && settings.card_cycle_start) || 14));
  const ym = `${y}-${pad2(m)}`;
  const prev = ymAdd(ym, -1);
  const from = `${prev}-${pad2(d)}`;
  const end = Number(settings && settings.card_cycle_end) || 0;
  if (end) return { from, to: `${ym}-${pad2(Math.min(end, dim(y, m)))}` };
  const to = d === 1 ? monthEnd(prev) : `${ym}-${pad2(d - 1)}`;
  return { from, to };
}
// 목록에 없는 이름(예전 기록)은 신용카드로 봐요 (ledger.js isCredit과 같게)
const creditOf = (accounts) => (name) => {
  const a = (accounts || []).find((x) => x.name === name);
  return a ? a.kind !== "check" : true;
};
// 가계부를 읽을 기간: 지난달 1일(비교용)과 카드 정산 시작일 중 이른 날 ~ 그달 말일
export function ledgerRange(settings, y, m) {
  const ym = `${y}-${pad2(m)}`;
  const card = cardPeriodOf(settings, y, m);
  const p = `${ymAdd(ym, -1)}-01`;
  return { from: card.from < p ? card.from : p, to: monthEnd(ym) };
}

/* ----- 가계부 ----- */
export function ledgerMonth(rows, { accounts = [], settings = {} }, y, m) {
  const ym = `${y}-${pad2(m)}`;
  const pym = ymAdd(ym, -1);
  const isCredit = creditOf(accounts);
  const isCardSettle = (x) => x.method === "카드" && !!x.account && isCredit(x.account);
  const card = cardPeriodOf(settings, y, m);
  const inM = (x, k) => String(x.date).startsWith(k);
  const sum = (list) => list.reduce((n, x) => n + (Number(x.amount) || 0), 0);
  // 통장 기준(달력 아래 'N월 합계'와 같아요): 신용카드 사용분은 빼고, 카드값은 '카드' 분류로
  const bank = rows.filter((x) => inM(x, ym) && !isCardSettle(x));
  const bOut = bank.filter((x) => x.type !== "income");
  const bankOut = sum(bOut);
  const bankCard = sum(bOut.filter((x) => x.category === "카드"));
  const bankIn = sum(bank.filter((x) => x.type === "income"));
  // 실제로 쓴 돈: 카드 사용 + 통장 지출(카드값 빼고)
  const spent = (k) =>
    rows.filter(
      (x) => inM(x, k) && x.type === "expense" && !(!isCardSettle(x) && /^카드(대금)?$/.test(x.category || "")),
    );
  const now = spent(ym);
  const before = spent(pym);
  const byCat = (list) => {
    const mp = new Map();
    for (const x of list)
      mp.set(x.category || "미분류", (mp.get(x.category || "미분류") || 0) + (Number(x.amount) || 0));
    return mp;
  };
  const cats = byCat(now);
  const prevCats = byCat(before);
  const top = [...cats]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([c, v]) => ({ cat: c, amount: v, prev: prevCats.get(c) || 0 }));
  const big = now.slice().sort((a, b) => b.amount - a.amount)[0] || null;
  const split = new Set((accounts || []).filter((a) => a.split).map((a) => a.name));
  const sam = rows.filter(
    (x) => x.type === "expense" && x.date >= card.from && x.date <= card.to && split.has(x.account),
  );
  return {
    bankOut,
    bankCard,
    bankIn,
    net: bankIn - bankOut,
    spent: sum(now),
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

/* ----- 근무 ----- */
// days: Map 날짜 → /records 하루 값, holidays: Set/Map(공휴일 날짜), months: Map 'YYYY-MM' → 회사 기준 값
export function workMonth({ y, m, days, cfg, months, holidays, today }) {
  if (!cfg) return null;
  const isHoliday = (d) => {
    const w = weekdayOf(d);
    return w === 0 || w === 6 || (holidays && holidays.has(d));
  };
  const s = workSummary({ y, m, days, isHoliday, cfg, today, months });
  const t = s.totals;
  let maxDay = null;
  let workDays = 0;
  for (const [d, c] of s.byDate) {
    if (c.work > 0) workDays++;
    if (!maxDay || c.work > maxDay.work) maxDay = { date: d, work: c.work };
  }
  const thr = (Number(cfg.threshold) || 0) * 60;
  return {
    total: s.total,
    max: s.max,
    avail: s.avail,
    maxDay,
    workDays,
    weekdayWork: s.weekdayWork,
    required: s.required,
    otSum: t.weekdayOT + t.holidayWork, // 심야는 다른 시간과 겹쳐서 합계에 따로 더하지 않아요
    weekdayOT: t.weekdayOT,
    otPaid: Math.max(0, t.weekdayOT - thr), // 수당이 붙는 평일 초과(초과기준시간 넘는 부분, 분)
    otHours: t.otHours, // 위 시간을 0.1시간 단위로 올림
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

/* ----- 헬스 ----- */
export function healthMonth(days) {
  const list = [...days.values()];
  const steps = list.filter((d) => d.steps != null && d.steps > 0);
  const sleeps = list
    .map((d) =>
      d.sleep_start != null && d.sleep_end != null && d.sleep_end > d.sleep_start
        ? Math.round((d.sleep_end - d.sleep_start) / 60)
        : null,
    )
    .filter((v) => v != null);
  const hrs = list.filter((d) => d.hr && d.hr.avg);
  const wts = list.filter((d) => d.body && d.body.weight).map((d) => ({ date: d.date, w: Number(d.body.weight) }));
  if (!steps.length && !sleeps.length && !hrs.length && !wts.length) return null;
  const totSteps = steps.reduce((n, d) => n + d.steps, 0);
  const best = steps.slice().sort((a, b) => b.steps - a.steps)[0] || null;
  return {
    stepDays: steps.length,
    stepsAvg: steps.length ? Math.round(totSteps / steps.length) : 0,
    stepsTotal: totSteps,
    stepsBest: best ? { date: best.date, steps: best.steps } : null,
    steps10k: steps.filter((d) => d.steps >= 10000).length,
    sleepDays: sleeps.length,
    sleepAvg: sleeps.length ? sleeps.reduce((n, v) => n + v, 0) / sleeps.length : 0,
    sleepShort: sleeps.filter((v) => v < 360).length,
    hrAvg: hrs.length ? Math.round(hrs.reduce((n, d) => n + d.hr.avg, 0) / hrs.length) : 0,
    weightFirst: wts[0] || null,
    weightLast: wts.length ? wts[wts.length - 1] : null,
  };
}

/* ----- 카톡 글 (한 통에 200자까지라 칸마다 따로 보내요) ----- */
const pctTxt = (now, before) => {
  if (!before) return "";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "지난달과 같음" : `지난달보다 ${Math.abs(p)}% ${p > 0 ? "↑" : "↓"}`;
};
const fit = (lines) => {
  // 200자를 넘으면 뒤에서부터 줄을 빼요
  const out = lines.filter(Boolean);
  while (out.join("\n").length > 200 && out.length > 1) out.pop();
  return out.join("\n").slice(0, 200);
};
export function kakaoTexts(ym, { ledger, work, health }) {
  const M = `${Number(ym.slice(5, 7))}월`;
  const msgs = [];
  if (ledger) {
    const L = ledger;
    msgs.push(
      fit([
        `💰 ${M} 가계부`,
        `통장 지출 ${won(L.bankOut)}원 (카드값 ${won(L.bankCard)})`,
        `통장 입금 ${won(L.bankIn)}원`,
        `합계 ${L.net < 0 ? "−" : "+"}${won(Math.abs(L.net))}원`,
        `실제 쓴 돈 ${won(L.spent)}원${L.spentPrev ? ` (${pctTxt(L.spent, L.spentPrev)})` : ""}`,
        L.top.length
          ? `많이 쓴 곳: ${L.top
              .slice(0, 3)
              .map((c) => `${c.cat} ${won(c.amount)}`)
              .join(", ")}`
          : "",
        L.hasSplit ? `삼성카드 회사 ${won(L.company)} · 정산 ${won(L.settle)}` : "",
      ]),
    );
  }
  if (work) {
    const W = work;
    msgs.push(
      fit([
        `🏢 ${M} 근무 (${W.workDays}일)`,
        `월 근무 ${hm(W.total)} / 최대 ${hm(W.max)}`,
        `평일 근무 ${hm(W.weekdayWork)} (필수 ${hm(W.required)})`,
        `초과근무 합계 ${hm(W.otSum)}`,
        ` · 평일초과 ${hm(W.weekdayOT)} · 주말·휴일 ${hm(W.holidayWork)} · 심야 ${hm(W.night)}`,
        `초과수당 ${won(W.pay)}원`,
        ` (평일 ${won(W.payOT)} · 휴일 ${won(W.payHoliday)} · 심야 ${won(W.payNight)})`,
      ]),
    );
  }
  if (health) {
    const H = health;
    const dw =
      H.weightFirst && H.weightLast && H.weightFirst !== H.weightLast ? H.weightLast.w - H.weightFirst.w : null;
    msgs.push(
      fit([
        `❤️ ${M} 헬스`,
        H.stepDays ? `걸음 하루 ${won(H.stepsAvg)} (1만↑ ${H.steps10k}일)` : "",
        H.sleepDays ? `수면 평균 ${hm(H.sleepAvg)} (6시간 미만 ${H.sleepShort}일)` : "",
        H.hrAvg ? `심박 평균 ${H.hrAvg}` : "",
        H.weightLast ? `체중 ${H.weightLast.w}kg${dw != null ? ` (${dw >= 0 ? "+" : ""}${dw.toFixed(1)})` : ""}` : "",
      ]),
    );
  }
  return msgs;
}
