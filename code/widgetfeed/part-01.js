// widgetfeed.js — 조각 1 (읽기용으로 편 사본. 원본: server/widgetfeed.js)
// 이 조각의 이름들: lastFeedRun, bridge, pad, hm, monthDays, prevYm, running, sendDevice, records, holidays, calendarData, workData, healthData, feed, lastFeed, feedSoon, inApp

import { trackBase } from "./config.js";
let lastFeedRun = 0;
// 우리가족 기록장 — 안드로이드 앱 위젯에 넣을 자료 보내기 (widgetfeed.js)
// 앱(APK) 안에서 열렸을 때만 움직여요. 웹에서 이미 쓰는 계산(근무·수면·일정)을 그대로 써서,
// 위젯 숫자가 앱 화면과 똑같이 나오게 해요. 지도는 앱이 위치 서버에서 직접 받아 그려요.
import { api, send, store, todayStr, addDays, holidaysForYear, weekday } from "./core.js";

const bridge = () => (typeof window !== "undefined" && window.LifeLogApp) || null;
const pad = (n) => String(n).padStart(2, "0");
const hm = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
};
const monthDays = (y, m) =>
  Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`);
const prevYm = (y, m) => (m > 1 ? [y, m - 1] : [y - 1, 12]);

let running = false;

// 앱에 기기 정보(위치 서버 주소·연결 키)를 알려 줘요. 출퇴근 기록·지도 위젯·위치 기록에 써요
export async function sendDevice() {
  const b = bridge();
  if (!b || !store.me || !store.me.member_id) return;
  try {
    const info = await api("/devkey", send("POST", {}));
    const o = location.origin;
    const track = trackBase();
    b.setDevice(
      JSON.stringify({
        member: info.member,
        key: info.key,
        track,
        api: o,
        admin: !!store.me.admin,
        name: (store.members || []).find((x) => x.id === info.member)?.name || "",
      }),
    );
  } catch (err) {
    console.warn("device info", err);
  }
}

async function records(from, to) {
  const days = new Map();
  let cfg = {};
  let months = new Map();
  let today = todayStr();
  for (let i = 0; i < 15; i++) {
    const r = await api(`/records?from=${from}&to=${to}`);
    cfg = r.cfg || cfg;
    today = r.today || today;
    if (Array.isArray(r.months)) months = new Map(r.months.map((x) => [x.ym, x]));
    for (const d of r.days || []) if (!d.pending) days.set(d.date, d);
    if (!r.pending) break;
  }
  return { days, cfg, months, today };
}

async function holidays(years) {
  const hol = new Map();
  for (const y of new Set(years))
    try {
      const { map } = await holidaysForYear(y);
      for (const [k, v] of map) hol.set(k, v);
    } catch {}
  return hol;
}

// 달력: 일정(반복·음력 포함) + 공휴일 + 장소 기록 수
async function calendarData(y, m, hol) {
  const dates = monthDays(y, m);
  const from = dates[0];
  const to = dates[dates.length - 1];
  const days = {};
  for (const d of dates) days[d] = {};
  for (const d of dates) if (hol.has(d)) days[d].h = hol.get(d);
  try {
    const [{ expandEvent }, events] = await Promise.all([import("./schedule.js"), api("/events")]);
    for (const ev of events || [])
      for (const o of expandEvent(ev, from, to)) {
        const x = days[o.date];
        if (!x) continue;
        (x.ev = x.ev || []).push(`${ev.emoji ? `${ev.emoji} ` : ""}${ev.title || ""}`.trim());
      }
  } catch (err) {
    console.warn("widget events", err);
  }
  try {
    const visits = await api(`/visits?from=${from}&to=${to}`);
    for (const v of visits || []) {
      const d = String(v.dt || "").slice(0, 10);
      if (days[d]) days[d].pl = (days[d].pl || 0) + 1;
    }
  } catch {}
  for (const d of dates) if (!Object.keys(days[d]).length) delete days[d];
  return { y, m, days };
}

// 근무 달력: 날마다 근무시간과 누적 %, 맨 위 요약 (근무 달력 화면과 같은 계산)
async function workData(y, m, hol) {
  const { workSummary } = await import("./workstats.js");
  const isHoliday = (d) => {
    const w = weekday(d);
    return w === 0 || w === 6 || hol.has(d);
  };
  // 이번 달 + 지난 3달 (3개월 평균용)
  let [py, pm] = [y, m];
  for (let i = 0; i < 3; i++) [py, pm] = prevYm(py, pm);
  const first = `${py}-${pad(pm)}-01`;
  const last = monthDays(y, m).slice(-1)[0];
  const today = todayStr();
  const rec = await records(first, last < today ? last : today);
  const sum = workSummary({ y, m, days: rec.days, isHoliday, cfg: rec.cfg, today: rec.today, months: rec.months });
  const days = {};
  let acc = 0;
  for (const d of monthDays(y, m)) {
    const c = sum.byDate.get(d);
    if (!c) continue;
    acc += c.work;
    const r = rec.days.get(d) || {};
    days[d] = {
      t: hm(c.work),
      lv: c.work >= 720 ? 4 : c.work >= 600 ? 3 : c.work >= 540 ? 2 : c.work > 0 ? 1 : 0,
      p: sum.max > 0 ? Math.round((acc / sum.max) * 1000) / 10 : null,
      hol: isHoliday(d) ? 1 : 0,
      off: r.leave_note || (r.leave_h ? `근태 ${r.leave_h}h` : ""),
    };
  }
  // 3개월 평균: 월 초과(평일 초과 + 휴일 근무), 평일 하루 근무
  const avg = [];
  let [ay, am] = [y, m];
  for (let i = 0; i < 3; i++) {
    [ay, am] = prevYm(ay, am);
    const s = workSummary({
      y: ay,
      m: am,
      days: rec.days,
      isHoliday,
      cfg: rec.cfg,
      today: rec.today,
      months: rec.months,
    });
    let wd = 0;
    for (const [d, c] of s.byDate) if (!isHoliday(d) && c.work > 0) wd++;
    if (wd || s.holidayWork)
      avg.push({ ot: (s.totals.weekdayOT || 0) + (s.holidayWork || 0), ww: s.weekdayWork || 0, wd });
  }
  const a3 = avg.length
    ? {
        ot: avg.reduce((t, x) => t + x.ot, 0) / avg.length,
        day: avg.reduce((t, x) => t + x.wd, 0)
          ? avg.reduce((t, x) => t + x.ww, 0) / avg.reduce((t, x) => t + x.wd, 0)
          : 0,
      }
    : null;
  const otNow = (sum.totals.weekdayOT || 0) + (sum.holidayWork || 0);
  // 오늘 요약 위젯용: 오늘 입문·출문 시각
  const tr = rec.days.get(today) || {};
  const kst = (sec) => (sec ? new Date((Number(sec) + 9 * 3600) * 1000).toISOString().slice(11, 16) : "");
  return {
    y,
    m,
    now: { in: kst(tr.work_in), out: kst(tr.work_out) },
    days,
    head: [
      `근무 ${hm(sum.total)}`,
      `초과 ${otNow < 0 ? "−" : ""}${hm(Math.abs(otNow))}`,
      sum.max > 0 ? `누적 ${Math.round((sum.total / sum.max) * 1000) / 10}%` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    avg: a3 ? `3개월 평균 초과 ${hm(a3.ot)} · 평일 ${hm(a3.day)}` : "",
  };
}

// 헬스 달력: 걸음 수 · 수면
async function healthData(y, m) {
  const dates = monthDays(y, m);
  const today = todayStr();
  const rec = await records(dates[0], dates[dates.length - 1] < today ? dates[dates.length - 1] : today);
  const days = {};
  let st = 0;
  let sn = 0;
  let sl = 0;
  let ln = 0;
  for (const d of dates) {
    const r = rec.days.get(d);
    if (!r) continue;
    const sleep =
      r.sleep_start != null && r.sleep_end != null && r.sleep_end > r.sleep_start
        ? Math.round((r.sleep_end - r.sleep_start) / 60)
        : null;
    const steps = Number(r.steps) || 0;
    if (!steps && sleep == null) continue;
    days[d] = { s: steps || null, z: sleep };
    if (steps) ((st += steps), sn++);
    if (sleep != null) ((sl += sleep), ln++);
  }
  return {
    y,
    m,
    days,
    head: [sn ? `걸음 평균 ${Math.round(st / sn).toLocaleString("ko-KR")}` : "", ln ? `수면 평균 ${hm(sl / ln)}` : ""]
      .filter(Boolean)
      .join(" · "),
  };
}

// 위젯 자료를 한 번에 모아 앱으로 보내요 (앱을 열 때, 화면을 떠날 때)
export async function feed() {
  const b = bridge();
  // 서버 읽기 한도를 아끼려고 15분에 한 번만 위젯 자료를 새로 만들어요
  if (!b || running || Date.now() - lastFeedRun < 15 * 60 * 1000) return;
  lastFeedRun = Date.now();
  running = true;
  try {
    const t = todayStr();
    const y = Number(t.slice(0, 4));
    const m = Number(t.slice(5, 7));
    const hol = await holidays([y, y - 1]);
    const out = { v: 1, at: Date.now(), today: t };
    const jobs = [
      calendarData(y, m, hol).then((x) => (out.cal = x)),
      store.me && store.me.admin ? workData(y, m, hol).then((x) => (out.work = x)) : null,
      healthData(y, m).then((x) => (out.health = x)),
    ].filter(Boolean);
    await Promise.allSettled(jobs);
    b.setWidgetData(JSON.stringify(out));
  } catch (err) {
    console.warn("widget feed", err);
  } finally {
    running = false;
  }
}

// 하루에 여러 번 열어도 5분에 한 번만 계산해요
let lastFeed = 0;
export function feedSoon() {
  if (!bridge() || Date.now() - lastFeed < 15 * 60 * 1000) return;
  lastFeed = Date.now();
  setTimeout(feed, 2500);
}
export const inApp = () => !!bridge();
void addDays;
