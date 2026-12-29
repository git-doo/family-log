// worksum.js — 조각 1 (읽기용으로 편 사본. 원본: server/worksum.js)
// 이 조각의 이름들: pad2, DAY, monthDates, workSummary

// 나의 기록장 — 한 달 근무 요약 계산 (worksum.js)
// 화면 없이 계산만 해요. 앱 화면(workstats.js·popups.js)과 서버(worker.js, 카톡 월간 요약)가 같이 써요.
import { monthCalc, monthLimits, roundUp1, ceil10 } from "./reccalc.js";

const pad2 = (n) => String(n).padStart(2, "0");
export const DAY = 8 * 60;

export const monthDates = (y, m) => {
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${y}-${pad2(m)}-${pad2(i + 1)}`);
};

// 한 달 요약 (분 단위)
// months: 회사 기준 월별 값(엑셀에서 가져온 것) Map 'YYYY-MM' → { wage, required_h, max_h, ot_h, ot_pay }
export function workSummary({ y, m, days, isHoliday, cfg, today, months }) {
  const dates = monthDates(y, m);
  const recs = dates.map((d) => ({ date: d, ...(days.get(d) || {}) }));
  const co = months && months.get ? months.get(`${y}-${pad2(m)}`) || null : null;
  const mcfg = co && co.wage ? { ...cfg, wage: co.wage } : cfg; // 그달 시급
  const { byDate, totals } = monthCalc(recs, mcfg, isHoliday);
  const lim = { ...monthLimits(y, m, isHoliday, totals.leaveHours, totals.fullLeaveDays) };
  // 회사 기준 필수·최대 근무시간이 있으면 그 값을 써요
  if (co && co.required_h != null) lim.required = Number(co.required_h);
  if (co && co.max_h != null) lim.max = Number(co.max_h);
  let weekdayWork = 0;
  let holidayWork = 0;
  for (const [d, c] of byDate) {
    if (isHoliday(d)) holidayWork += c.work;
    else weekdayWork += c.work;
  }
  const total = weekdayWork + holidayWork;
  const required = Math.round(lim.required * 60);
  const max = lim.max * 60;
  const leaveOf = (d) => Number((days.get(d) || {}).leave_h) || 0;

  // 남은 근무일: 오늘부터 말일까지 평일(공휴일·하루 휴가 빼고). 오늘 퇴근까지 기록됐으면 오늘은 빼요.
  let remainDays = 0;
  for (const d of dates) {
    if (d < today || isHoliday(d) || leaveOf(d) >= 8) continue;
    const r = days.get(d) || {};
    if (d === today && r.work_in != null && r.work_out != null && byDate.has(d)) continue;
    remainDays += 1;
  }
  const avail = max - total;
  const dailyAvail = remainDays ? Math.max(0, avail) / remainDays : null;

  // 평일 누적 초과: 어제까지 평일 근무 − 어제까지 필수(평일 × 8시간 − 근태시간)
  let elapsedReq = 0;
  let elapsedWork = 0;
  for (const d of dates) {
    if (d >= today) break;
    if (isHoliday(d)) continue;
    elapsedReq += Math.max(0, DAY - leaveOf(d) * 60);
    const c = byDate.get(d);
    if (c) elapsedWork += c.work;
  }
  // 평일 초과는 회사 방식으로: 한 달 평일 근무 합계 − 필수근무시간 (끝난 달)
  //   진행 중인 달은 어제까지 근무 − 어제까지 필수(평일 × 8시간 − 근태)로 어림해요.
  //   수당 = (평일 초과 − 초과기준시간)을 0.1시간 올림 × 시급 × 1.5 → 10원 올림
  //   (예: 9월 209:10 − 160:00 = 49:10 → −14시간 = 35:10 → 35.2시간 × 32,884 × 1.5 = 1,736,280원)
  const monthDone = dates[dates.length - 1] < today;
  const otBase = monthDone ? Math.max(0, weekdayWork - required) : Math.max(0, elapsedWork - elapsedReq);
  const thrMin = (Number(mcfg.threshold) || 0) * 60;
  totals.dailyOT = totals.weekdayOT; // (참고) 하루 8시간 넘은 시간의 합
  totals.weekdayOT = otBase;
  totals.otHours = roundUp1(Math.max(0, otBase - thrMin) / 60);
  totals.payOT = ceil10(totals.otHours * (Number(mcfg.wage) || 0) * 1.5);
  const pay = totals.payOT + totals.payHoliday + totals.payNight;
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
