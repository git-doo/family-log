// pay.js — 조각 1 (읽기용으로 편 사본. 원본: server/pay.js)
// 이 조각의 이름들: P, floor10, ceilTo, num, pct, sum, RATE_BY_YEAR, RATE_DEFAULT, NP_CAP, npCapAt, rateFor, ceil1000, CONV_RATE, FOT_HOURS, baseFromRaise, fromBase, contractCalc, wageToBase, wageNear, bonusBase, L, TAX, TYPES, CARRY, slipTitle, slipTotals, autoValues, ltc2Of, yearTax, tableTax, kidsAt, kidDeduct, incomeTax, taxCalib, chainValues, docs, contractAt, whtOf, ruleYear, slipYear, slipsOfYear, whtExtra, whtTotal, load, workPay, CSS, md, ymd, openPay, render, slipTab, contractTab, whtTab, onClick, saveDoc, delDoc, negButtons, moneyInput, mv, openContract

// 나의 기록장 — 총급여 명세서 (pay.js)
// 근무 달력의 '💰 총급여 명세서' 버튼으로 열어요. 관리자(나)만 보여요.
//   ① 급여명세서: 월급여(매월 21일, 전월 근태 반영) + 인센티브·연차보상 같은 별도 지급
//   ② 연봉계약서: 계약연봉 → 기준급·전환급·고정시간외·시급 자동 계산 (시급은 계약기간 근무 초과수당에 반영)
//   ③ 원천징수영수증: 해마다 한 장. 다음 해 국민연금·건강보험·개인연금 계산의 기준이 돼요
import {
  api,
  send,
  esc,
  won,
  pad2,
  todayStr,
  toast,
  openSheet,
  closeSheet,
  injectStyle,
  holidaysForYear,
  confirmSheet,
} from "./core.js";

const P = { docs: [], rates: {}, tax: {}, year: 0, tab: "slip", box: null, sheet: null, onChange: null };

// ---------- 숫자 규칙 ----------
const floor10 = (n) => Math.floor((Number(n) || 0) / 10 + 1e-9) * 10; // 1의 자리 절삭
const ceilTo = (n, unit) => Math.ceil((Number(n) || 0) / unit - 1e-9) * unit;
const num = (v) => {
  const s = String(v ?? "").replace(/[^\d.-]/g, "");
  return s === "" || s === "-" ? 0 : Math.round(Number(s)) || 0;
};
const pct = (v) => (v == null || v === "" ? "" : String(v));
const sum = (arr) => arr.reduce((a, x) => a + (Number(x.amt) || 0), 0);

// 연도별 요율 (2026년 기준 기본값, ⚙에서 해마다 바꿔요)
// 법정 요율(근로자 몫): 2024·2025 국민연금 4.5% · 건강보험 3.545% · 장기요양 12.95%, 2026 국민연금 4.75% · 건강보험 3.595% · 장기요양 13.14%
const RATE_BY_YEAR = {
  2024: { np: 4.5, hi: 3.545, ltc: +((0.9182 / 7.09) * 100).toFixed(4) },
  2025: { np: 4.5, hi: 3.545, ltc: +((0.9182 / 7.09) * 100).toFixed(4) },
  2026: { np: 4.75, hi: 3.595, ltc: +((0.9448 / 7.19) * 100).toFixed(4) },
};
const RATE_DEFAULT = { np: 4.75, hi: 3.595, ltc: 13.14, ei: 0.9, pen: 3, np_cap: null, hi_amt: null, hi2_amt: null };
// 국민연금 기준소득월액 상한 (그해 7월 ~ 이듬해 6월), 보건복지부 고시
const NP_CAP = { 2023: 5900000, 2024: 6170000, 2025: 6370000, 2026: 6590000 };
export function npCapAt(date) {
  const y = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0);
  const ys = Object.keys(NP_CAP)
    .map(Number)
    .filter((k) => k <= y);
  return ys.length ? NP_CAP[Math.max(...ys)] : null;
}
export function rateFor(year, rates = P.rates) {
  // 순서: 기본값 → 저장한 가장 가까운 이전 해 → (그보다 새 법정 요율) → 그해에 저장한 값
  const out = { ...RATE_DEFAULT };
  const ys = Object.keys(rates || {})
    .filter((y) => Number(y) <= Number(year))
    .sort();
  const savedY = ys.length ? Number(ys[ys.length - 1]) : 0;
  const by = Object.keys(RATE_BY_YEAR)
    .map(Number)
    .filter((k) => k <= Number(year));
  const lawY = by.length ? Math.max(...by) : 0;
  const take = (r) => {
    if (r) for (const k of ["np", "hi", "ltc", "ei", "pen"]) if (r[k] != null && r[k] !== "") out[k] = Number(r[k]);
  };
  if (lawY && lawY >= savedY) {
    take(savedY ? rates[String(savedY)] : null);
    take(RATE_BY_YEAR[lawY]);
    if (savedY === Number(year)) take(rates[String(savedY)]);
  } else {
    if (lawY) take(RATE_BY_YEAR[lawY]);
    take(rates[String(savedY)]);
  }
  // 상한·고지 금액은 그해에 넣은 것만 써요
  const own = rates && rates[String(year)];
  out.np_cap = own && own.np_cap ? Number(own.np_cap) : null;
  out.hi_amt = own && own.hi_amt ? Number(own.hi_amt) : null;
  out.hi2_amt = own && own.hi2_amt ? Number(own.hi2_amt) : null;
  return out;
}

// ---------- 연봉계약서 계산 ----------
// ① 기준급 = 작년 연봉 ÷ 24 × (1 + 총인상률)        → 천원 단위 올림
// ② 전환급 = 기준급 × 83.9%                          → 천원 단위 올림
// ③ 시급   = (기준급 + 전환급) ÷ 240                  → 소수점 올림
// ④ 고정시간외수당 = 시급 × 1.5 × 14시간              → 천원 단위 올림
// ⑤ 연봉   = (기준급 + 전환급 + 고정시간외) × 12
// 전환급 비율·고정시간외 시간은 계약서마다 바꿀 수 있어요 (2024년은 81.32%·16.5시간이었어요)
const ceil1000 = (n) => ceilTo(n, 1000);
export const CONV_RATE = 83.9;
export const FOT_HOURS = 14;
export function baseFromRaise(prevAnnual, raise) {
  return ceil1000(((Number(prevAnnual) || 0) / 24) * (1 + (Number(raise) || 0) / 100));
}
// 기준급에서 나머지 (fix: 직접 넣은 값이 있으면 그 값을 써요)
export function fromBase(base, convRate = CONV_RATE, fotHours = FOT_HOURS, fix = {}) {
  const b = Number(base) || 0;
  const conv = fix.conv != null ? fix.conv : ceil1000((b * (Number(convRate) || 0)) / 100);
  const wage = fix.wage != null ? fix.wage : Math.ceil((b + conv) / 240 - 1e-9);
  const fot = fix.fot != null ? fix.fot : ceil1000(wage * 1.5 * (Number(fotHours) || 0));
  const monthly = b + conv + fot;
  return { base: b, conv, wage, fot, monthly, annual: monthly * 12 };
}
export const contractCalc = (prevAnnual, raise, convRate, fotHours) =>
  fromBase(baseFromRaise(prevAnnual, raise), convRate, fotHours);

// 시급 → 기준급·연봉: 기준급을 천원씩 훑어서 그 시급이 나오는 경우를 찾아요
export function wageToBase(W, convRate = CONV_RATE, fotHours = FOT_HOURS) {
  const mid = Math.round((W * 240) / (1 + convRate / 100) / 1000) * 1000;
  const out = [];
  for (let b = mid - 20000; b <= mid + 20000; b += 1000) {
    const c = fromBase(b, convRate, fotHours);
    if (c.wage === W) out.push(c);
  }
  return out;
}
export function wageNear(W, convRate = CONV_RATE, fotHours = FOT_HOURS) {
  const out = [];
  for (let d = 1; d < 20 && out.length < 2; d++)
    for (const x of [W - d, W + d]) if (out.length < 2 && wageToBase(x, convRate, fotHours).length) out.push(x);
  return out.sort((a, b) => a - b);
}

// 상여기초금액 = 기준급 × 1.2 (= 연봉 ÷ 20), 천원 단위 올림
export const bonusBase = (c) => ceil1000((Number(c && c.base) || 0) * 1.2);

// ---------- 명세서 종류·항목 ----------
const L = {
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
const TAX = ["it", "lt"];
export const TYPES = {
  regular: {
    label: "월급여",
    earn: ["base", "fot", "conv", "ot", "hol", "night", "retro"],
    ded: ["np", "hi", "hi2", "ltc", "ltc2", "ei", "pen", "don", "meal", "yet", "park", "car", "stock"],
    other: ["pen_co"],
  },
  target: { label: "목표인센티브", rate: true, earn: ["target"], ded: ["ei"] },
  perf: { label: "성과인센티브", rate: true, earn: ["perf", "stockadd"], ded: ["ei", "stock"] },
  leave: { label: "연차보상", earn: ["leave"], ded: ["ei"] },
  bonus: { label: "업무성과급", earn: ["bonus"], ded: ["ei"] },
  special: { label: "특별 격려금", earn: ["special"], ded: ["ei"] },
  custom: { label: "기타 지급", earn: ["custom"], ded: ["ei"], named: true },
};
// 다음 달 명세서에 그대로 옮겨 적는 항목 (매달 같은 금액인 것)
const CARRY = ["it", "don", "yet"]; // 식대는 매달 달라서 0원에서 시작

const slipTitle = (d) => {
  const t = TYPES[d.type] || TYPES.custom;
  const name = d.type === "custom" ? d.title || "기타 지급" : t.label;
  return t.rate && d.rate ? `${name} (${d.rate}%)` : name;
};
export const slipTotals = (d) => {
  const earn = sum(d.earn || []);
  const tax = sum(d.tax || []);
  const ded = sum(d.ded || []);
  return { earn, tax, ded, net: earn - tax - ded, other: sum(d.other || []) };
};

// ---------- 자동 계산 ----------
// ctx: 명세서를 열 때 한 번 모으는 근거(계약서·근무·작년 원천징수·작년 명세서)
// vals: 지금 입력된 값 (k → 금액). 반환: 자동으로 채울 값 (k → 금액)
export function autoValues(type, vals, ctx) {
  const r = ctx.rate;
  const out = {};
  const v = (k) => (k in out ? out[k] : Number(vals[k]) || 0);
  if (type === "regular") {
    if (ctx.contract) {
      out.base = ctx.contract.base;
      out.fot = ctx.contract.fot;
      out.conv = ctx.contract.conv;
    }
    if (ctx.work) {
      out.ot = ctx.work.ot;
      out.hol = ctx.work.hol;
      out.night = ctx.work.night;
    }
    if (ctx.npTotal) {
      let b = ctx.npTotal / 12;
      const cap = r.np_cap || ctx.npCap;
      if (cap && b > cap) b = cap;
      out.np = floor10((b * r.np) / 100);
    } else out.np = 0; // 근거(원천징수영수증)가 없으면 비워 두고 직접 넣어요
    if (r.hi_amt) out.hi = r.hi_amt;
    else if (ctx.whtTotal) out.hi = floor10((ctx.whtTotal * r.hi) / 100 / 12);
    if (r.hi2_amt) out.hi2 = r.hi2_amt;
    if (v("hi")) out.ltc = floor10((v("hi") * r.ltc) / 100);
    if (v("hi2")) out.ltc2 = ltc2Of(v("hi2"), ctx);
    if (ctx.penFixed) out.pen = ctx.penFixed;
    else if (ctx.penBase) out.pen = Math.round(((ctx.penBase / 12) * r.pen) / 100 / 10) * 10; // 10원 단위 반올림 (회사 명세서와 맞춰 봄)
    out.pen_co = v("pen");
  }
  if (type === "bonus" && ctx.contract && ctx.contract.bonus) out.bonus = ctx.contract.bonus;
  // 목표인센티브 = 상여기초금액(기준급 × 1.2) × 지급률 · 성과인센티브 = (연봉 + 업무성과급) × 지급률 (1원 단위 절삭)
  const pr = Number(ctx.payRate) || 0;
  if (type === "target" && ctx.contract && pr) out.target = floor10((bonusBase(ctx.contract) * pr) / 100);
  if (type === "perf" && ctx.contract && pr)
    out.perf = floor10((((ctx.contract.annual || 0) + (ctx.contract.bonus || 0)) * pr) / 100);
  return out;
}
function ltc2Of(hi2, ctx) {
  const p = ctx.prevLtc2;
  if (p && Number(hi2) === p.hi2) return p.ltc2;
  return floor10((Number(hi2) * (ctx.ltc2Rate ?? ctx.rate.ltc)) / 100);
}
// ---------- 소득세: 근로소득 간이세액표 (소득세법 시행령 별표2의 계산 방법) ----------
// 표의 세액은 월급여액 구간의 가운데 값으로 1년치 세금을 계산해 12로 나눈 것이에요.
// 표와 식이 몇십 원 다를 수 있어서, 직전 명세서의 실제 소득세로 비율을 맞춰요(보정).
const yearTax = (t) => {
  const B = [
    [14e6, 0.06, 0],
    [50e6, 0.15, 1.26e6],
    [88e6, 0.24, 5.76e6],
    [150e6, 0.35, 15.44e6],
    [300e6, 0.38, 19.94e6],
    [500e6, 0.4, 25.94e6],
    [1e9, 0.42, 35.94e6],
    [Infinity, 0.45, 65.94e6],
  ];
  const b = B.find((x) => t <= x[0]);
  return Math.max(0, t * b[1] - b[2]);
};
function tableTax(monthly, family, npRate, npCap) {
  const k = monthly / 1000; // 천원
  if (k > 10000) {
    const T = tableTax(10000e3, family, npRate, npCap);
    const x = monthly - 10000e3;
    if (k <= 14000) return floor10(T + x * 0.98 * 0.35 + 25000);
    if (k <= 28000) return floor10(T + 1397000 + (monthly - 14000e3) * 0.98 * 0.38);
    if (k <= 30000) return floor10(T + 6610600 + (monthly - 28000e3) * 0.98 * 0.4);
    if (k <= 45000) return floor10(T + 7394600 + (monthly - 30000e3) * 0.4);
    if (k <= 87000) return floor10(T + 13394600 + (monthly - 45000e3) * 0.42);
    return floor10(T + 31034600 + (monthly - 87000e3) * 0.45);
  }
  const step = k < 1500 ? 5 : k < 3000 ? 10 : 20;
  const mid = k >= 10000 ? 10000e3 : (Math.floor(k / step) * step + step / 2) * 1000;
  const G = mid * 12;
  const E = Math.min(
    20e6,
    G <= 5e6
      ? G * 0.7
      : G <= 15e6
        ? 3.5e6 + (G - 5e6) * 0.4
        : G <= 45e6
          ? 7.5e6 + (G - 15e6) * 0.15
          : G <= 100e6
            ? 12e6 + (G - 45e6) * 0.05
            : 14.75e6 + (G - 100e6) * 0.02,
  );
  const f = Math.min(3, family);
  const base = [0, 3.1e6, 3.6e6, 5e6][f];
  const rate = G <= 45e6 ? [0, 0.04, 0.04, 0.07][f] : G <= 70e6 ? [0, 0.015, 0.02, 0.05][f] : [0, 0.005, 0.01, 0.03][f];
  let sp =
    base + G * rate - (G > 30e6 && G <= 45e6 ? (G - 30e6) * 0.05 : 0) + (f >= 3 && G > 40e6 ? (G - 40e6) * 0.04 : 0);
  const np = Math.min(mid, npCap || mid) * (npRate / 100) * 12;
  const taxable = Math.max(0, G - E - 1.5e6 * family - np - Math.max(0, sp));
  const t = yearTax(taxable);
  const lim =
    G <= 33e6
      ? 740000
      : G <= 70e6
        ? Math.max(660000, 740000 - (G - 33e6) * 0.008)
        : G <= 120e6
          ? Math.max(500000, 660000 - (G - 70e6) * 0.5)
          : Math.max(200000, 500000 - (G - 120e6) * 0.5);
  const cr = Math.min(lim, t <= 1.3e6 ? t * 0.55 : 715000 + (t - 1.3e6) * 0.3);
  return floor10(Math.max(0, t - cr) / 12);
}
// 8~20세 자녀 (그해 나이 = 연도 − 출생연도) · 자녀 공제액은 2026년 3월 지급분부터 올랐어요
export function kidsAt(date, kids) {
  const y = Number(date.slice(0, 4));
  return (kids || []).filter((b) => {
    const a = y - Number(String(b).slice(0, 4));
    return a >= 8 && a <= 20;
  }).length;
}
function kidDeduct(date, n) {
  if (!n) return 0;
  const neu = date >= "2026-03-01";
  const one = neu ? 20830 : 12500;
  const two = neu ? 45830 : 29160;
  const more = neu ? 33330 : 25000;
  return n === 1 ? one : two + (n - 2) * more;
}
// 월급여(과세) → 소득세. cal: 직전 명세서로 맞춘 차이(원)
//   간이세액표의 1천만원 넘는 구간은 '1천만원일 때 세액 + 넘는 돈 × 98% × 35% + 25,000원'이라
//   식과 표의 차이는 앞부분(1천만원일 때 세액)에서만 생겨요. 그래서 비율이 아니라 차이(원)를 더해 맞춰요.
export function incomeTax(date, monthly, cfg, rate, cal = null) {
  if (!cfg || !cfg.family || !(monthly > 0)) return null;
  const T = tableTax(monthly, cfg.family, rate.np, npCapAt(date)) + (cal && Number.isFinite(cal.d) ? cal.d : 0);
  const n = kidsAt(date, cfg.kids);
  return floor10(Math.max(0, T - kidDeduct(date, n)) * ((cfg.pct || 100) / 100));
}
function taxCalib(cfg) {
  // 가장 최근 월급여 명세서의 실제 소득세 − 식으로 낸 값 (차이가 15% 안일 때만)
  const prev = docs("slip")
    .filter((x) => x.data.type === "regular")
    .sort((a, b) => (a.key < b.key ? 1 : -1))
    .find((x) => (x.data.tax || []).some((t) => t.k === "it" && Number(t.amt) > 0));
  if (!prev || !cfg || !cfg.family) return null;
  const d = prev.data;
  const earn = sum(d.earn || []);
  const it = Number((d.tax || []).find((t) => t.k === "it").amt) || 0;
  const r = rateFor(Number(prev.key.slice(0, 4)));
  const T = tableTax(earn, cfg.family, r.np, npCapAt(prev.key));
  if (!T) return null;
  // 명세서 소득세는 10원 단위로 잘려 있어서, 그 범위(0~9원)의 가운데로 맞춰요
  const want = (it + 5) / ((cfg.pct || 100) / 100) + kidDeduct(prev.key, kidsAt(prev.key, cfg.kids));
  const diff = want - T;
  return Math.abs(diff) <= T * 0.15 ? { d: diff, date: prev.key } : null;
}
// 다른 값에 따라 바로 바뀌는 항목: 지방소득세, 고용보험
export function chainValues(vals, earnKeys, otherKeys, rate) {
  const earn = earnKeys.reduce((a, k) => a + (Number(vals[k]) || 0), 0);
  const other = otherKeys.reduce((a, k) => a + (Number(vals[k]) || 0), 0);
  return { lt: floor10((Number(vals.it) || 0) * 0.1), ei: floor10(((earn + other) * rate.ei) / 100) };
}

// ---------- 자료 ----------
const docs = (kind) => P.docs.filter((d) => d.kind === kind);
const contractAt = (date) =>
  docs("contract")
    .map((d) => d.data)
    .filter((c) => c.from && c.from <= date && (!c.to || c.to >= date))
    .sort((a, b) => (a.from < b.from ? 1 : -1))[0] || null;
const whtOf = (y) => (docs("wht").find((d) => d.key === String(y)) || {}).data || null;
// 귀속연도: 1월에 받는 성과인센티브는 전년도 소득으로 잡혀요
// 명세서에 귀속연도(year)를 넣어 두면 그 값을, 없으면 규칙대로
export const ruleYear = (type, date) =>
  Number(String(date).slice(0, 4)) - (type === "perf" && String(date).slice(5, 7) === "01" ? 1 : 0);
export const slipYear = (data, key = data.date) =>
  /^\d{4}$/.test(String(data.year || "")) ? Number(data.year) : ruleYear(data.type, key);
const slipsOfYear = (y) =>
  docs("slip")
    .filter((d) => slipYear(d.data, d.key) === Number(y))
    .sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
const whtExtra = (w, sec) =>
  w && Array.isArray(w.extra) ? w.extra.filter((x) => x.sec === sec).reduce((a, x) => a + (Number(x.amt) || 0), 0) : 0;
const whtTotal = (w) =>
  w ? Number(w.total) || (Number(w.salary) || 0) + (Number(w.bonus) || 0) + whtExtra(w, "income") : 0;

async function load() {
  const r = await api("/pay");
  P.docs = r.docs || [];
  P.rates = r.rates || {};
  P.tax = r.tax || {};
}

// 전월 근무로 초과·휴일·심야 수당 (근무 달력과 같은 계산, 회사 엑셀 평일오티비가 있으면 그 값)
async function workPay(y, m) {
  const ym = `${y}-${pad2(m)}`;
  const from = `${ym}-01`;
  const last = `${ym}-${pad2(new Date(y, m, 0).getDate())}`;
  const today = todayStr();
  if (from > today) return null;
  const to = last < today ? last : today;
  const days = new Map();
  let cfg = null;
  let months = new Map();
  for (let i = 0; i < 6; i++) {
    const r = await api(`/records?from=${from}&to=${to}`);
    cfg = r.cfg || cfg;
    if (Array.isArray(r.months)) months = new Map(r.months.map((x) => [x.ym, x]));
    for (const d of r.days) if (!d.pending) days.set(d.date, d);
    if (!r.pending) break;
  }
  const [{ workMonth }, hol] = await Promise.all([import("./monthsum.js"), holidaysForYear(y)]);
  const W = workMonth({ y, m, days, cfg, months, holidays: hol.map, today });
  if (!W || !W.total) return null;
  const co = W.company && W.company.ot_pay != null ? W.company.ot_pay : null;
  return {
    m,
    ot: co != null ? co : W.payOT,
    hol: W.payHoliday,
    night: W.payNight,
    hours: { m, ot: W.otHours, hol: W.holHours, holEx: W.holExHours, night: W.nightHours },
    note: `${m}월 근무 · ${co != null ? "평일초과는 회사 기록 값" : `평일초과 ${W.otHours}h`} · 휴일 ${W.holHours}h · 심야 ${W.nightHours}h · 시급 ${won(W.wage)}원${last >= today ? " · 아직 진행 중인 달" : ""}`,
  };
}

// ---------- 화면 ----------
const CSS = `
.pz{display:grid;gap:12px}
.pz-top{display:flex;align-items:center;gap:8px}
.pz-top .seg{flex:1}
.pz-yr{display:flex;align-items:center;gap:2px}
.pz-yr b{min-width:58px;text-align:center;font-variant-numeric:tabular-nums}
.pz-yr button{appearance:none;border:1px solid var(--rule);background:var(--sheet);border-radius:10px;min-width:36px;min-height:36px;color:var(--ink-2);cursor:pointer}
.pz-card{border:1px solid var(--rule);border-radius:14px;background:var(--sheet);padding:12px}
.pz-card h4{margin:0 0 8px;font-size:15px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.pz-card h4 small{font-weight:500;color:var(--ink-3);font-size:12px}
.pz-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pz-kpi div{display:grid;gap:2px;padding:8px 10px;border-radius:10px;background:var(--paper)}
.pz-kpi span{font-size:12px;color:var(--ink-3);font-weight:600}
.pz-kpi b{font-size:16px;font-variant-numeric:tabular-nums}
.pz-kpi .net b{color:var(--jade)}
.pz-kpi .oth{grid-column:1/-1}.pz-kpi .oth small{font-weight:500;font-size:11px}
.pz-acts{display:flex;flex-wrap:wrap;gap:6px}
.pz-list{display:grid;gap:0}
.pz-row{appearance:none;display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;text-align:left;width:100%;padding:10px 4px;border:0;border-top:1px solid var(--rule);background:transparent;color:var(--ink);cursor:pointer}
.pz-row:first-child{border-top:0}
.pz-row .d{font-size:12.5px;color:var(--ink-3);font-variant-numeric:tabular-nums;min-width:44px}
.pz-row .t{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pz-row .a{text-align:right;font-variant-numeric:tabular-nums;font-weight:700}
.pz-row .s{grid-column:2 / 4;font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.pz-dl{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;font-size:14px;margin:0}
.pz-dl dt{color:var(--ink-3)}
.pz-dl dd{margin:0;text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.pz-dl dd small{display:block;font-weight:400;color:var(--ink-3);font-size:11.5px}
.pz-empty{padding:14px 4px;color:var(--ink-3);font-size:14px;text-align:center}
.pzf{display:grid;gap:12px}
.pzf .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pzf .money{text-align:right;font-variant-numeric:tabular-nums}
.pzf fieldset{border:1px solid var(--rule);border-radius:14px;padding:6px 12px 10px;margin:0;display:grid;gap:0;background:var(--sheet)}
.pzf legend{font-weight:700;font-size:14px;padding:0 4px}
.pzf .wt-grid{display:grid;grid-template-columns:minmax(0,1fr) 120px 120px;gap:6px 8px;align-items:center;padding:6px 0}.pzf .wt-grid b{font-size:12.5px;color:var(--ink-3);text-align:center}.pzf .wt-grid span{font-size:14px;font-weight:600}.pzf .wt-grid input{min-height:40px;padding:6px 10px}
@media (max-width:420px){.pzf .wt-grid{grid-template-columns:minmax(0,1fr) 100px 100px}}
.pzf .negw{position:relative;display:block;min-width:0}.pzf .negw input.money{width:100%;padding-left:34px}.pzf .negb{position:absolute;left:3px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;border-radius:8px;background:var(--paper);color:var(--ink-3);font:inherit;font-size:15px;font-weight:700;cursor:pointer;padding:0}
.pzf .it{display:grid;grid-template-columns:minmax(0,1fr) 132px;gap:2px 8px;align-items:center;padding:6px 0;border-top:1px solid var(--rule)}
.pzf .it:first-of-type{border-top:0}
.pzf .it > span{font-size:14px;font-weight:600;display:flex;align-items:center;gap:4px;min-width:0}
.pzf .it input{min-height:40px;padding:6px 10px}
.pzf .it input.lbl{text-align:left;font-weight:600}
.pzf .it small{grid-column:1 / 3;font-size:11.5px;color:var(--ink-3)}
.pzf .it .tag{font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;background:var(--jade-tint);color:var(--jade);flex:none}
.pzf .it .tag.man{background:var(--paper);color:var(--ink-3)}
.pzf .it .x{appearance:none;border:0;background:transparent;color:var(--ink-3);font-size:16px;cursor:pointer;padding:0 2px}
.pzf .tot{display:flex;justify-content:space-between;padding:8px 0 0;margin-top:4px;border-top:2px solid var(--rule-strong);font-weight:700;font-variant-numeric:tabular-nums}
.pzf .add{justify-self:start;margin-top:6px}
.pzf .net{display:flex;justify-content:space-between;align-items:baseline;padding:12px 14px;border-radius:14px;background:var(--jade-tint);font-weight:700}
.pzf .net b{font-size:20px;font-variant-numeric:tabular-nums}
.pzf .calc{font-size:12.5px;color:var(--ink-2);line-height:1.6;background:var(--paper);border-radius:12px;padding:10px 12px}
@media (max-width:380px){.pzf .it{grid-template-columns:minmax(0,1fr) 112px}}
`;

const md = (d) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
const ymd = (d) => (d ? d.replace(/-/g, ".") : "");

export async function openPay({ onChange } = {}) {
  injectStyle("pz-css", CSS);
  P.onChange = onChange || null;
  P.year = Number(todayStr().slice(0, 4));
  const box = document.createElement("div");
  box.className = "pz";
  box.innerHTML = '<p class="hint">불러오는 중…</p>';
  P.box = box;
  P.sheet = openSheet({ title: "💰 급여 명세서", body: box, className: "sheet-wide" });
  box.addEventListener("click", onClick);
  try {
    await load();
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  render();
}

function render() {
  const tabs = [
    ["slip", "급여명세서"],
    ["contract", "연봉계약서"],
    ["wht", "원천징수영수증"],
  ];
  const top = `<div class="pz-top"><div class="seg">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" aria-pressed="${P.tab === k}">${l}</button>`).join("")}</div></div>`;
  const yr = `<div class="pz-yr"><button type="button" data-yr="-1" aria-label="이전 해">◀</button><b>${P.year}년</b><button type="button" data-yr="1" aria-label="다음 해">▶</button></div>`;
  let body = "";
  if (P.tab === "slip") body = slipTab(yr);
  else if (P.tab === "contract") body = contractTab();
  else body = whtTab();
  P.box.innerHTML = top + body;
}

function slipTab(yr) {
  const list = slipsOfYear(P.year);
  const t = list.reduce(
    (a, d) => {
      const s = slipTotals(d.data);
      a.earn += s.earn;
      a.tax += s.tax;
      a.ded += s.ded;
      a.net += s.net;
      a.other += s.other;
      if (d.data.type === "regular") a.reg++;
      return a;
    },
    { earn: 0, tax: 0, ded: 0, net: 0, other: 0, reg: 0 },
  );
  const extra = Object.entries(TYPES)
    .filter(([k]) => k !== "regular")
    .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
    .join("");
  const rows = list.length
    ? list
        .map((d) => {
          const s = slipTotals(d.data);
          return `<button type="button" class="pz-row" data-slip="${d.id}"><span class="d">${slipYear(d.data, d.key) !== Number(d.key.slice(0, 4)) ? `'${d.key.slice(2, 4)}.` : ""}${md(d.key)}</span><span class="t">${esc(slipTitle(d.data))}${slipYear(d.data, d.key) !== Number(d.key.slice(0, 4)) ? ` <small style="font-weight:500;color:var(--ink-3)">${slipYear(d.data, d.key)}년 귀속</small>` : ""}</span><span class="a">${won(s.net)}원</span>
            <span class="s">급여 ${won(s.earn)} · 세금 ${won(s.tax)} · 공제 ${won(s.ded)}</span></button>`;
        })
        .join("")
    : '<p class="pz-empty">이 해에 넣은 명세서가 없어요.</p>';
  return `<div class="pz-card"><h4><span>${yr}</span><small>월급여 ${t.reg}번 · 전체 ${list.length}장</small></h4>
      <div class="pz-kpi"><div><span>급여 합계</span><b>${won(t.earn)}</b></div><div><span>세금 합계</span><b>${won(t.tax)}</b></div>
        <div><span>공제 합계</span><b>${won(t.ded)}</b></div><div class="net"><span>실지급액</span><b>${won(t.net)}</b></div>
        <div class="oth"><span>기타소득 합계 <small>개인연금 회사분 등 · 지급 안 됨</small></span><b>${won(t.other)}</b></div></div></div>
    <div class="pz-acts"><button type="button" class="btn sm primary" data-act="new-reg">+ 월급여 명세서</button>
      <select class="pz-extra" aria-label="별도 지급 명세서 추가" style="width:auto;min-height:36px;padding:4px 10px;border-radius:10px"><option value="">+ 별도 지급 (인센티브 등)</option>${extra}</select>
      <button type="button" class="btn sm" data-act="rates">⚙ ${P.year}년 요율</button><button type="button" class="btn sm" data-act="taxcfg">⚙ 소득세 기준</button><button type="button" class="btn sm" data-act="paste-slips">📋 목록 붙여넣기</button></div>
    <div class="pz-card"><div class="pz-list">${rows}</div></div>
    <p class="hint">월급여는 매월 21일, 전월 근태를 반영해 나와요. 새 명세서를 만들면 연봉계약서·전월 근무·작년 원천징수영수증으로 금액을 먼저 채워요(초록 '자동'). 고친 칸은 '직접'으로 바뀌어 그대로 둬요.</p>`;
}

function contractTab() {
  const list = docs("contract").sort((a, b) => (a.key < b.key ? 1 : -1));
  const card = (d, i) => {
    const c = d.data;
    const prev = list[i + 1] && list[i + 1].data;
    const real = prev && prev.annual ? ((c.annual / prev.annual - 1) * 100).toFixed(2) : null;
    return `<button type="button" class="pz-card" data-contract="${d.id}" style="text-align:left;width:100%;color:inherit;cursor:pointer">
      <h4>${esc(c.title || `${c.from.slice(0, 4)}년 연봉계약서`)}<small>${ymd(c.from)} ~ ${ymd(c.to)}</small></h4>
      <dl class="pz-dl">
        <dt>계약연봉액</dt><dd>${won(c.annual)}원<small>월급여 ${won(c.monthly)}원 × 12개월</small></dd>
        <dt>총 인상</dt><dd>${pct(c.raise_total) !== "" ? `${c.raise_total}%` : real != null ? `${real}%` : "–"}<small>${pct(c.raise_total) !== "" ? `Base-up ${pct(c.raise_base) || 0}% + 성과인상률 ${pct(c.raise_perf) || 0}%${real != null ? ` · 작년 대비 ${real}%` : ""}` : real != null ? "작년 연봉 대비 (인상 내역은 비어 있어요)" : ""}</small></dd>
        <dt>월급여</dt><dd>${won(c.monthly)}원<small>기준급 ${won(c.base)} + 전환급 ${won(c.conv)} + 고정시간외 ${won(c.fot)}</small></dd>
        <dt>시급</dt><dd>${won(c.wage)}원<small>(기준급 + 전환급) ÷ 240 · 고정시간외 ${c.fot_hours ?? FOT_HOURS}시간 · 전환급 ${c.conv_rate ?? CONV_RATE}%</small></dd>
        <dt>업무성과급</dt><dd>${c.bonus ? `${won(c.bonus)}원` : "–"}<small>일시금 · 인센티브 산정 시 포함</small></dd>
      </dl></button>`;
  };
  return `<div class="pz-acts"><button type="button" class="btn sm primary" data-act="new-contract">+ 연봉계약서</button></div>
    ${list.length ? list.map(card).join("") : '<p class="pz-empty">연봉계약서가 없어요. 넣어 두면 월급여 명세서의 기준급·전환급·고정시간외수당과 근무 시급이 자동으로 채워져요.</p>'}
    <p class="hint">시급은 계약기간 동안의 근무 초과수당 계산에 자동으로 쓰여요. 회사 엑셀에서 가져온 그달 시급이 있으면 그 값을 먼저 써요.</p>`;
}

function whtTab() {
  const list = docs("wht").sort((a, b) => (a.key < b.key ? 1 : -1));
  const card = (d) => {
    const w = d.data;
    const slips = slipsOfYear(d.key);
    const earn = slips.reduce((a, s) => a + slipTotals(s.data).earn, 0);
    const lt10 = (v) => (v < 0 ? -floor10(-v * 0.1) : floor10(v * 0.1));
    const ltOf = (k) =>
      w[`${k}_lt`] != null && w[`${k}_lt`] !== "" ? Number(w[`${k}_lt`]) || 0 : lt10(Number(w[k]) || 0);
    const both = (k) => {
      const a = Number(w[k]) || 0;
      const b = ltOf(k);
      return `${won(a + b)}원<small>소득세 ${won(a)} + 지방소득세 ${won(b)}</small>`;
    };
    const refund = (Number(w.due) || 0) + ltOf("due");
    return `<button type="button" class="pz-card" data-wht="${d.id}" style="text-align:left;width:100%;color:inherit;cursor:pointer">
      <h4>${d.key}년 귀속<small>${ymd(w.from)} ~ ${ymd(w.to)}</small></h4>
      <dl class="pz-dl">
        <dt>급여</dt><dd>${won(w.salary)}원</dd>
        <dt>상여</dt><dd>${won(w.bonus)}원</dd>
        ${(w.extra || [])
          .filter((x) => x.sec === "income")
          .map((x) => `<dt>${esc(x.label)}</dt><dd>${won(x.amt)}원</dd>`)
          .join("")}
        <dt>합계</dt><dd>${won(whtTotal(w))}원${slips.length ? `<small>그해 명세서 ${slips.length}장 급여 합계 ${won(earn)}원</small>` : ""}</dd>
        <dt>종업원할인액</dt><dd>${won(w.discount)}원</dd>
        <dt>비과세소득</dt><dd>${won(w.nontax)}원</dd>
        ${(w.extra || [])
          .filter((x) => x.sec === "nontax")
          .map((x) => `<dt>${esc(x.label)}</dt><dd>${won(x.amt)}원</dd>`)
          .join("")}
        <dt>결정세액</dt><dd>${both("decided")}</dd>
        <dt>차감징수세액</dt><dd>${both("due")}<small>${refund < 0 ? "돌려받는 돈(환급)" : refund > 0 ? "더 내는 돈(추징)" : ""}</small></dd>
        ${(w.extra || [])
          .filter((x) => x.sec === "tax")
          .map((x) => `<dt>${esc(x.label)}</dt><dd>${won(x.amt)}원</dd>`)
          .join("")}
      </dl></button>`;
  };
  return `<div class="pz-acts"><button type="button" class="btn sm primary" data-act="new-wht">+ 원천징수영수증</button></div>
    ${list.length ? list.map(card).join("") : '<p class="pz-empty">원천징수영수증이 없어요.</p>'}
    <p class="hint">작년 원천징수영수증의 합계(급여 + 상여)로 올해 월급여의 국민연금·건강보험을 계산해요.</p>`;
}

async function onClick(e) {
  const t = e.target;
  const tab = t.closest("[data-tab]");
  if (tab) {
    P.tab = tab.dataset.tab;
    return render();
  }
  const yr = t.closest("[data-yr]");
  if (yr) {
    P.year += Number(yr.dataset.yr);
    return render();
  }
  const sl = t.closest("[data-slip]");
  if (sl) return openSlip(P.docs.find((d) => d.id === sl.dataset.slip));
  const ct = t.closest("[data-contract]");
  if (ct) return openContract(P.docs.find((d) => d.id === ct.dataset.contract));
  const wh = t.closest("[data-wht]");
  if (wh) return openWht(P.docs.find((d) => d.id === wh.dataset.wht));
  const act = t.closest("[data-act]");
  if (!act) return;
  const a = act.dataset.act;
  if (a === "new-reg") return openSlip(null, "regular");
  if (a === "paste-slips") return openSlipPaste();
  if (a === "new-contract") return openContract(null);
  if (a === "new-wht") return openWht(null);
  if (a === "rates") return openRates(P.year);
  if (a === "taxcfg") return openTaxCfg();
}
// '별도 지급' 고르기
document.addEventListener("change", (e) => {
  if (!e.target.classList || !e.target.classList.contains("pz-extra")) return;
  const v = e.target.value;
  e.target.value = "";
  if (v) openSlip(null, v);
});

async function saveDoc(doc, kind, data) {
  const r = await api(doc ? `/pay/${doc.id}` : "/pay", send(doc ? "PUT" : "POST", { kind, data }));
  await load();
  render();
  return r;
}
async function delDoc(doc, what) {
  if (!(await confirmSheet(`이 ${what}를 지울까요?`, { ok: "지우기", danger: true }))) return false;
  await api(`/pay/${doc.id}`, { method: "DELETE" });
  await load();
  render();
  return true;
}
// 금액 칸: 쉼표 넣어 보여요
// 숫자 키패드에는 '-'가 없어서, 마이너스가 되는 칸 앞에 ± 버튼을 붙여요
function negButtons(root) {
  for (const i of root.querySelectorAll('input.money[data-neg="1"]')) {
    if (i.parentElement && i.parentElement.classList.contains("negw")) continue;
    const w = document.createElement("span");
    w.className = "negw";
    i.replaceWith(w);
    w.appendChild(i);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "negb";
    b.textContent = "±";
    b.setAttribute("aria-label", "마이너스 바꾸기");
    w.appendChild(b);
  }
}
function moneyInput(form) {
  negButtons(form);
  new MutationObserver(() => negButtons(form)).observe(form, { childList: true, subtree: true });
  form.addEventListener("click", (e) => {
    const b = e.target.closest(".negb");
    if (!b) return;
    e.preventDefault();
    const i = b.parentElement.querySelector("input");
    const v = i.value.trim();
    i.value = v.startsWith("-") ? v.slice(1) : `-${v}`;
    i.dispatchEvent(new Event("input", { bubbles: true }));
    i.dispatchEvent(new Event("change", { bubbles: true }));
  });
  form.addEventListener("input", (e) => {
    const i = e.target;
    if (!i.classList || !i.classList.contains("money")) return;
    const neg = /^\s*-/.test(i.value) && i.dataset.neg === "1";
    const d = i.value.replace(/\D/g, "").slice(0, 12);
    i.value = d ? `${neg ? "-" : ""}${Number(d).toLocaleString("ko-KR")}` : neg ? "-" : "";
  });
}
const mv = (n) => (n ? won(n) : "");

// ---------- 연봉계약서 ----------
// 총인상률만 넣으면 작년 연봉에서 기준급 → 전환급 → 시급 → 고정시간외 → 연봉이 차례로 나와요.
// 계약서와 다른 칸은 직접 고치면 '직접'으로 남고, 그 뒤 칸만 다시 계산해요.
function openContract(doc) {
  const sorted = docs("contract").sort((a, b) => (a.key < b.key ? -1 : 1));
  const before = (from) => [...sorted].reverse().find((d) => d.key < from && (!doc || d.id !== doc.id));
  const last = sorted[sorted.length - 1];
  const y = doc
    ? Number(doc.key.slice(0, 4))
    : last
      ? Number(last.key.slice(0, 4)) + 1
      : Number(todayStr().slice(0, 4));
  const leap = (yy) => (yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0;
  const c = doc
    ? { ...doc.data }
    : {
        from: `${y}-03-01`,
        to: `${y + 1}-02-${leap(y + 1) ? 29 : 28}`,
        raise_base: "",
        raise_perf: "",
        bonus: "",
        conv_rate: CONV_RATE,
        fot_hours: FOT_HOURS,
      };
  const prevOf = () => before(form.elements.from.value || c.from);
  const form = document.createElement("form");
  form.className = "pzf";
  const row = (k, l, h) =>
    `<div class="it" data-k="${k}"><span>${l}<i class="tag"></i></span><input name="${k}" class="money" inputmode="numeric"><small>${h}</small></div>`;
  form.innerHTML = `
    <label class="field"><span>이름</span><input name="title" maxlength="40" placeholder="${y}년 연봉계약서"></label>
    <div class="grid2"><label class="field"><span>계약 시작</span><input name="from" type="date" required></label><label class="field"><span>계약 끝</span><input name="to" type="date" required></label></div>
    <div class="grid2"><label class="field"><span>Base-up (%)</span><input name="raise_base" inputmode="decimal" placeholder="0"></label><label class="field"><span>성과인상률 (%)</span><input name="raise_perf" inputmode="decimal" placeholder="0"></label></div>
    <label class="field"><span>작년 연봉 (원)</span><input name="prev_annual" class="money" inputmode="numeric" placeholder="직전 계약서에서 가져와요"><small class="hint c-prev"></small></label>
    <fieldset><legend>월급여</legend>
      ${row("base", "① 기준급", "작년 연봉 ÷ 24 × (1 + 총인상률), 천원 올림")}
      ${row("conv", "② 전환급", "기준급 × 전환급 비율, 천원 올림")}
      ${row("wage", "③ 시급", "(기준급 + 전환급) ÷ 240, 소수점 올림")}
      ${row("fot", "④ 고정시간외수당", "시급 × 1.5 × 고정시간외 시간, 천원 올림")}
      <div class="tot"><span>월급여</span><span class="c-monthly">0원</span></div>
      <div class="tot" style="border-top:0;margin-top:0"><span>⑤ 연봉 (월급여 × 12)</span><span class="c-annual">0원</span></div>
    </fieldset>
    <div class="grid2"><label class="field"><span>전환급 비율 (%)</span><input name="conv_rate" inputmode="decimal"></label><label class="field"><span>고정시간외 시간</span><input name="fot_hours" inputmode="decimal"></label></div>
    <label class="field"><span>업무성과급 (원, 일시금)</span><input name="bonus" class="money" inputmode="numeric" placeholder="0"></label>
    <div class="calc c-sum"></div>
    <fieldset><legend>시급으로 찾기</legend>
      <div class="it"><span>시급</span><input name="find" class="money" inputmode="numeric" placeholder="예: 32,884"></div>
      <div class="c-find" style="display:grid;gap:6px;padding-top:6px"></div></fieldset>
    <div class="btn-row">${doc ? '<button type="button" class="btn danger" data-act="del">삭제</button>' : ""}<button type="button" class="btn" data-act="reauto">자동값 다시</button><button type="submit" class="btn primary">저장</button></div>`;
  const sheet = openSheet({ title: doc ? "연봉계약서" : "새 연봉계약서", body: form, className: "sheet-wide" });
  moneyInput(form);
  const el = (n) => form.elements[n];
  for (const k of ["title", "from", "to", "raise_base", "raise_perf"]) el(k).value = c[k] ?? "";
  el("conv_rate").value = c.conv_rate ?? CONV_RATE;
  el("fot_hours").value = c.fot_hours ?? FOT_HOURS;
  el("bonus").value = mv(Number(c.bonus) || 0);
  const KEYS = ["base", "conv", "wage", "fot"];
  // 저장된 계약서: 들어 있는 금액 그대로 ('직접' 표시는 규칙과 다른 칸만)
  const manual = new Set(doc ? c.manual || [] : []);
  const vals = {};
  if (doc) for (const k of KEYS) vals[k] = Number(c[k]) || 0;
  let prevTouched = !!(doc && c.prev_annual);
  el("prev_annual").value = doc && c.prev_annual ? won(c.prev_annual) : "";
  const fillPrev = () => {
    const p = prevOf();
    if (!prevTouched) el("prev_annual").value = p && p.data.annual ? won(p.data.annual) : "";
    form.querySelector(".c-prev").textContent = p
      ? `직전 계약서: ${p.data.title || p.key.slice(0, 4) + "년"} 연봉 ${won(p.data.annual)}원`
      : "직전 계약서가 없어요. 작년 연봉을 넣거나 기준급을 직접 넣어요.";
  };
  let live = !doc; // 저장된 계약서는 칸을 고쳐야 다시 계산해요
  const refresh = () => {
    const raise = (Number(el("raise_base").value) || 0) + (Number(el("raise_perf").value) || 0);
    const cr = Number(el("conv_rate").value) || 0;
    const fh = Number(el("fot_hours").value) || 0;
    const prevA = num(el("prev_annual").value);
    if (live) {
      const fix = {};
      for (const k of ["conv", "wage", "fot"]) if (manual.has(k)) fix[k] = vals[k];
      const base = manual.has("base") ? vals.base : prevA ? baseFromRaise(prevA, raise) : vals.base || 0;
      Object.assign(vals, fromBase(base, cr, fh, fix));
    }
    const rule = fromBase(vals.base, cr, fh);
    for (const k of KEYS) {
      if (document.activeElement !== el(k)) el(k).value = mv(vals[k]);
      const isMan =
        manual.has(k) ||
        (k !== "base" && vals[k] !== rule[k]) ||
        (k === "base" && prevA && vals.base !== baseFromRaise(prevA, raise));
      const tag = form.querySelector(`.it[data-k="${k}"] .tag`);
      tag.className = `tag${isMan ? " man" : ""}`;
      tag.textContent = isMan ? "직접" : "자동";
    }
    const monthly = vals.base + vals.conv + vals.fot;
    const prev = prevOf();
    const real = prev && prev.data.annual ? ((monthly * 12) / prev.data.annual - 1) * 100 : null;
    form.querySelector(".c-monthly").textContent = `${won(monthly)}원`;
    form.querySelector(".c-annual").textContent = `${won(monthly * 12)}원`;
    form.querySelector(".c-sum").innerHTML =
      `총 인상 <b>${+raise.toFixed(2)}%</b> (Base-up ${Number(el("raise_base").value) || 0}% + 성과인상률 ${Number(el("raise_perf").value) || 0}%)${real != null ? ` · 직전 연봉 대비 실제 ${real.toFixed(2)}%` : ""}<br>
      기준급 인상 ${prev && prev.data.base ? `${((vals.base / prev.data.base - 1) * 100).toFixed(2)}%` : "–"} · 상여기초금액 ${won(bonusBase(vals))}원 (기준급 × 1.2, 천원 올림)`;
    return { ...vals, monthly, annual: monthly * 12, raise };
  };
  form.addEventListener("input", (e) => {
    const n = e.target.name;
    if (n === "find") return showFind();
    if (KEYS.includes(n)) {
      vals[n] = num(e.target.value);
      manual.add(n);
    }
    if (n === "prev_annual") prevTouched = true;
    live = true;
    refresh();
  });
  form.addEventListener("change", (e) => {
    if (e.target.name === "from") fillPrev();
    if (e.target.name !== "find") refresh();
  });
  // 시급 → 기준급: 그 시급이 나오는 기준급(과 그때 연봉)을 보여 줘요
  const showFind = () => {
    const out = form.querySelector(".c-find");
    const W = num(el("find").value);
    if (!(W >= 1000)) {
      out.innerHTML = "";
      return;
    }
    const cr = Number(el("conv_rate").value) || 0;
    const fh = Number(el("fot_hours").value) || 0;
    const list = wageToBase(W, cr, fh);
    if (!list.length) {
      out.innerHTML = `<p class="hint">${won(W)}원은 이 규칙으로 나올 수 없는 시급이에요. 가까운 시급: ${wageNear(W, cr, fh).map(won).join(", ")}원</p>`;
      return;
    }
    out.innerHTML = list
      .map(
        (
          r,
        ) => `<p class="hint">기준급 <b>${won(r.base)}</b> · 전환급 ${won(r.conv)} · 고정시간외 ${won(r.fot)} → 월급여 ${won(r.monthly)} · 연봉 <b>${won(r.annual)}원</b></p>
        <div class="pz-acts"><button type="button" class="btn sm" data-pick="${r.base}">이 기준급으로 채우기</button></div>`,
      )
      .join("");
  };
  form.addEventListener("click", async (e) => {
    const t = e.target;
    const b = t.closest("[data-pick]");
    if (b) {
      manual.clear();
      manual.add("base");
      vals.base = Number(b.dataset.pick);
      live = true;
      refresh();
      return toast("기준급을 채우고 나머지를 계산했어요.");
    }
    if (t.closest('[data-act="reauto"]')) {
      manual.clear();
      prevTouched = false;
      fillPrev();
      live = true;
      refresh();
      return toast("작년 연봉과 인상률로 다시 계산했어요.");
    }
    if (t.closest('[data-act="del"]') && (await delDoc(doc, "연봉계약서"))) {
      closeSheet(sheet);
      if (P.onChange) P.onChange();
    }
  });
  fillPrev();
  refresh();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = refresh();
    const rb = el("raise_base").value.trim();
    const rp = el("raise_perf").value.trim();
    const data = {
      title: el("title").value.trim(),
      from: el("from").value,
      to: el("to").value,
      raise_base: rb === "" ? "" : Number(rb),
      raise_perf: rp === "" ? "" : Number(rp),
      raise_total: rb === "" && rp === "" ? "" : +r.raise.toFixed(2),
      prev_annual: num(el("prev_annual").value) || "",
      conv_rate: Number(el("conv_rate").value) || 0,
      fot_hours: Number(el("fot_hours").value) || 0,
      base: r.base,
      conv: r.conv,
      wage: r.wage,
      fot: r.fot,
      monthly: r.monthly,
      annual: r.annual,
      bonus: num(el("bonus").value),
      manual: [...manual],
    };
    if (!data.from || !data.to || data.to < data.from) return toast("계약기간을 확인해 주세요.");
    if (!(data.base > 0)) return toast("작년 연봉과 인상률을 넣거나 기준급을 직접 넣어 주세요.");
    try {
      await saveDoc(doc, "contract", data);
      closeSheet(sheet);
      toast(`저장했어요. ${ymd(data.from)}부터 회사 엑셀 시급이 없는 달은 시급 ${won(data.wage)}원으로 계산해요.`);
      if (P.onChange) P.onChange();
    } catch (err) {
      toast(err.message);
    }
  });
}