// reccalc.js — 조각 1 (읽기용으로 편 사본. 원본: server/reccalc.js)
// 이 조각의 이름들: DAY_MIN, EXCL_MIN, breakMin, pad, kstSec, hhmm, clock, workDay, roundUp1, ceil10, monthCalc, monthLimits, sleepMin, tint, clamp01, sleepColor, workColor, sleepAverage

// 나의 기록장 — 기록 계산 (reccalc.js)
// 화면 없이 계산만 해요. (record.js가 써요)
// 근무: 출근~퇴근 = 체류, 그중 휴게시간 + 그날 넣은 제외시간을 빼면 근무
//   휴게시간(기본 제외): 체류 4시간 29분까지 0분, 4시간 30분~8시간 59분 30분, 9시간부터 1시간
//   평일: 8시간 넘는 근무 = 초과 (심야 포함), 밤 10시~아침 6시 근무 = 심야
//   주말·공휴일: 근무 전체 = 특근, 8시간 넘는 부분 = 추가특근
// 수당:
//   1) 평일초과근로수당 = (당월 누적 평일초과근로시간 − 초과기준시간) × 시급 × 1.5
//   2) 휴일근로수당 = 휴일근로시간 × 시급 × 1.5 + 휴일초과근로시간 × 시급 × 0.5
//   3) 심야근로수당 = 심야근로시간 × 시급 × 0.5
//   한 달 합계: 시간은 소수점 둘째 자리에서 올림(0.1시간), 수당은 일의 자리에서 올림(10원). (하루별 수당은 참고용 어림값)
// 필수근무시간 = min(평일일수 × 8, 40 ÷ 7 × 월일수) − 근태시간 합 (8시간 근태 = 하루 휴가 = 8시간)
//   근무일수 = 평일일수 − 8시간 근태일수 (8시간 미만 근태는 근무일수 그대로)
// 최대근무시간 = 52 ÷ 7 × 월일수 (시간 단위, 소수점 아래 버림)

export const DAY_MIN = 8 * 60;
export const EXCL_MIN = 60; // (예전 고정값, 이제는 breakMin을 써요)
// 체류시간(분)에 따른 휴게시간
export const breakMin = (stay) => (stay < 270 ? 0 : stay < 540 ? 30 : 60);

const pad = (n) => String(n).padStart(2, "0");
export const kstSec = (date, h, mi = 0) =>
  Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h - 9, mi) / 1000);
export const hhmm = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
// 초 → 'HH:MM' (한국 시간)
export const clock = (sec) => (sec == null ? "" : new Date(sec * 1000 + 9 * 3600e3).toISOString().slice(11, 16));

// 하루 근무. rec: { date, work_in, work_out, extra_min }
// work_min(최종 근무시간)이 있으면 출퇴근 계산 대신 그 값을 근무시간으로 써요(과거 엑셀에서 가져온 값 등).
export function workDay(rec, holiday) {
  if (!rec) return null;
  const hasTimes = rec.work_in != null && rec.work_out != null;
  const fixed =
    rec.work_min != null && Number.isFinite(Number(rec.work_min))
      ? Math.max(0, Math.round(Number(rec.work_min)))
      : null;
  if (!hasTimes && fixed == null) return null;
  const stay = hasTimes
    ? Math.max(0, Math.round((rec.work_out - rec.work_in) / 60))
    : fixed + (fixed < 270 ? 0 : fixed < 510 ? 30 : 60);
  const extra = Math.max(0, Number(rec.extra_min) || 0);
  const excl = fixed != null ? Math.max(0, stay - fixed) : Math.min(breakMin(stay) + extra, stay);
  const work = fixed != null ? fixed : stay - excl;
  // 심야 = 밤 10시~다음 날 아침 6시 사이에 걸친 시간 (전날 밤 22시~그날 6시도 포함)
  const ov = (a, b) => Math.max(0, Math.min(rec.work_out, b) - Math.max(rec.work_in, a));
  const nightSec = hasTimes
    ? ov(kstSec(rec.date, -2), kstSec(rec.date, 6)) + ov(kstSec(rec.date, 22), kstSec(rec.date, 30))
    : 0;
  const night = Math.min(work, Math.round(nightSec / 60));
  return holiday
    ? { stay, excl, extra, work, night, holiday: true, ot: 0, special: work, specialExtra: Math.max(0, work - DAY_MIN) }
    : { stay, excl, extra, work, night, holiday: false, ot: Math.max(0, work - DAY_MIN), special: 0, specialExtra: 0 };
}

// 올림 도우미 (컴퓨터 소수 오차 때문에 생기는 0.0000001 같은 값은 무시해요)
export const roundUp1 = (h) => Math.ceil(Number((h * 10).toFixed(6))) / 10;
export const ceil10 = (won) => Math.ceil(Number((won / 10).toFixed(6))) * 10;

// 한 달 계산. recs: 그 달 날짜 순 기록, isHoliday(date) → 주말·공휴일이면 true
export function monthCalc(recs, cfg, isHoliday) {
  const wage = Number(cfg.wage) || 0;
  const thr = (Number(cfg.threshold) || 0) * 60;
  const byDate = new Map();
  const t = {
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
  };
  let cumOT = 0;
  let paidOT = 0;
  for (const rec of recs) {
    const hol = isHoliday(rec.date);
    const leave = Number(rec.leave_h) || 0;
    if (leave && !hol) {
      t.leaveHours += leave;
      if (leave >= 8) t.fullLeaveDays += 1;
    }
    const w = workDay(rec, hol);
    if (!w) continue;
    let payOT = 0;
    if (!hol) {
      cumOT += w.ot;
      const total = (Math.max(0, cumOT - thr) / 60) * wage * 1.5;
      payOT = total - paidOT; // 기준시간을 넘긴 날부터 그날 늘어난 만큼
      paidOT = total;
    }
    const payHoliday = hol ? (w.special / 60) * wage * 1.5 + (w.specialExtra / 60) * wage * 0.5 : 0;
    const payNight = (w.night / 60) * wage * 0.5;
    t.work += w.work;
    t.weekdayOT += w.ot;
    t.holidayWork += w.special;
    t.holidayExtra += w.specialExtra;
    t.night += w.night;
    t.payHoliday += payHoliday;
    t.payNight += payNight;
    byDate.set(rec.date, { ...w, payOT, payHoliday, payNight, pay: payOT + payHoliday + payNight, cumOT });
  }
  // 회사 계산 방식: 시간은 소수점 둘째 자리에서 올림(0.1시간 단위), 수당은 일의 자리에서 올림(10원 단위)
  const otMin = Math.max(0, cumOT - thr);
  t.otHours = roundUp1(otMin / 60); // 수당이 붙는 평일 초과(초과기준시간 뺀 뒤)
  t.holHours = roundUp1(t.holidayWork / 60);
  t.holExHours = roundUp1(t.holidayExtra / 60);
  t.nightHours = roundUp1(t.night / 60);
  t.payOT = ceil10(t.otHours * wage * 1.5);
  t.payHoliday = ceil10(t.holHours * wage * 1.5 + t.holExHours * wage * 0.5);
  t.payNight = ceil10(t.nightHours * wage * 0.5);
  return { byDate, totals: t };
}

// 그 달의 필수·최대 근무시간 (시간 단위)
export function monthLimits(y, m, isHoliday, leaveHours = 0, fullLeaveDays = 0) {
  const n = new Date(y, m, 0).getDate();
  let weekdays = 0;
  for (let d = 1; d <= n; d++) {
    const date = `${y}-${pad(m)}-${pad(d)}`;
    if (!isHoliday(date)) weekdays += 1;
  }
  const byDays = weekdays * 8;
  const byLaw = (40 / 7) * n;
  return {
    days: n,
    weekdays,
    workdays: weekdays - fullLeaveDays,
    byDays,
    byLaw,
    leaveHours,
    required: Math.min(byDays, byLaw) - leaveHours,
    max: Math.floor((52 / 7) * n), // 소수점 아래는 버려요 (31일 → 230시간)
  };
}

// 수면 분 (취침·기상이 다 있을 때만)
export const sleepMin = (rec) =>
  rec && rec.sleep_start != null && rec.sleep_end != null && rec.sleep_end > rec.sleep_start
    ? Math.round((rec.sleep_end - rec.sleep_start) / 60)
    : null;

// 배경색: 연하게. 수면은 5시간 이하 빨강 → 8시간 이상 초록, 근무는 8시간 이하 초록 → 12시간 이상 빨강
const tint = (hue) => `hsla(${Math.round(hue)}, 70%, 48%, 0.2)`;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const sleepColor = (min) => tint(120 * clamp01((min / 60 - 5) / 3));
export const workColor = (min) => tint(120 * (1 - clamp01((min / 60 - 8) / 4)));

// 기간 평균 수면 (dates: 날짜 목록)
export function sleepAverage(dates, get) {
  let sum = 0;
  let n = 0;
  for (const d of dates) {
    const v = sleepMin(get(d));
    if (v != null) {
      sum += v;
      n += 1;
    }
  }
  return n ? { avg: sum / n, n } : { avg: null, n: 0 };
}
