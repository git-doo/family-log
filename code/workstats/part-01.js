// workstats.js — 조각 1 (읽기용으로 편 사본. 원본: server/workstats.js)
// 이 조각의 이름들: sign, summaryRows, CSS_ID, CSS, openWorkStats, insights

// 나의 기록장 — 근무 요약·통계 (workstats.js)
// workSummary: 한 달의 근무 요약 숫자(달력 머리 지표와 통계 맨 위 '근무 요약'에 같이 써요)
// openWorkStats: 근무 요약 + 차트(하루 근무, 평일 누적 초과 흐름, 최근 12개월) + 분석 문장
import { $, esc, openSheet, won, pad2, WEEK, weekday } from "./core.js";
import { monthCalc, monthLimits, hhmm, clock } from "./reccalc.js";
import { chart, injectStatsCss } from "./recstats.js";

import { workSummary, monthDates, DAY } from "./worksum.js";

export { workSummary };
const sign = (min) => (min < 0 ? `−${hhmm(-min)}` : hhmm(min));

export function summaryRows(s) {
  return [
    ["월 근무시간 합계", `합계 ${hhmm(s.total)} | 평일 ${hhmm(s.weekdayWork)} | 휴일 ${hhmm(s.holidayWork)}`, ""],
    [
      "월 필수근무 시간",
      `기준 ${hhmm(s.required)} | 근무 ${hhmm(s.weekdayWork)} | 필요 ${hhmm(s.needed)}`,
      "기준 = 평일 × 8시간과 40 ÷ 7 × 월일수 중 적은 값 − 근태시간",
    ],
    [
      "월 최대근무 시간",
      `기준 ${hhmm(s.max)} | 근무 ${hhmm(s.total)} | 가능 ${sign(s.avail)}`,
      "기준 = 52 ÷ 7 × 월일수 (소수점 버림)",
    ],
    [
      "일평균 최대근무가능시간",
      s.dailyAvail == null ? "– (남은 근무일 없음)" : hhmm(s.dailyAvail),
      `(월 최대근무 시간 − 월 근무시간 합계) ÷ 잔여근무일수 ${s.remainDays}일`,
    ],
    ["평일 누적 초과근무시간", sign(s.accOT), "전일까지 누적 필수근무시간(평일 × 8시간 − 근태) 대비 초과"],
    [
      "예상 휴일/초과 근로 수당",
      `${won(Math.round(s.pay))}원`,
      `평일초과 ${won(Math.round(s.totals.payOT))} · 휴일 ${won(Math.round(s.totals.payHoliday))} · 심야 ${won(Math.round(s.totals.payNight))} (지금까지 기록 기준, 시급 ${won(s.wage)}원)`,
    ],
    ...(s.company && (s.company.ot_h != null || s.company.ot_pay != null)
      ? [
          [
            "회사 기록 (엑셀)",
            `오티비 발생 ${s.company.ot_h ?? "–"}시간 | 평일오티비 ${s.company.ot_pay != null ? `${won(s.company.ot_pay)}원` : "–"}`,
            `필수 ${s.company.required_h ?? "–"}시간 · 최대 ${s.company.max_h ?? "–"}시간 · 시급 ${s.company.wage != null ? won(s.company.wage) : "–"}원`,
          ],
        ]
      : []),
  ];
}

const CSS_ID = "ws-css";
const CSS = `
.ws-sum{border:1px solid var(--rule);border-radius:14px;background:var(--sheet);padding:10px 12px;margin-bottom:10px}
.ws-sum h4{margin:0 0 6px;font-size:15px}
.ws-row{display:grid;gap:1px;padding:7px 0;border-top:1px solid var(--rule)}
.ws-row:first-of-type{border-top:0}
.ws-row span{font-size:12.5px;color:var(--ink-2);font-weight:600}
.ws-row b{font-size:15.5px;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.ws-row small{font-size:11.5px;color:var(--ink-3)}
.ws-wrap{--wk:#2f6fd6;--hd:#d4363e;--req:#7a808c;--max:#a8701a}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .ws-wrap{--wk:#5b93f0;--hd:#f05a5f;--req:#9aa0aa;--max:#b98a30}}
:root[data-theme="dark"] .ws-wrap{--wk:#5b93f0;--hd:#f05a5f;--req:#9aa0aa;--max:#b98a30}
`;

export function openWorkStats({ days, y, m, isHoliday, cfg, today, ready, months }) {
  injectStatsCss();
  if (!document.getElementById(CSS_ID)) {
    const st = document.createElement("style");
    st.id = CSS_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const box = document.createElement("div");
  box.className = "st-wrap ws-wrap";
  const sheet = openSheet({ title: "근무 통계", body: box, className: "sheet-wide" });
  const s = workSummary({ y, m, days, isHoliday, cfg, today, months });

  // 최근 12개월
  const mlist = [];
  for (let k = 11; k >= 0; k--) {
    let yy = y;
    let mm = m - k;
    while (mm < 1) {
      mm += 12;
      yy -= 1;
    }
    mlist.push(workSummary({ y: yy, m: mm, days, isHoliday, cfg, today, months }));
  }
  const prev = mlist[10];

  // 이번 달 하루 근무·누적 초과 흐름
  const dates = s.dates;
  const work = dates.map((d) => (s.byDate.get(d) ? s.byDate.get(d).work : null));
  let cum = 0;
  let seen = false;
  const cumLine = dates.map((d) => {
    if (d >= today && d !== today) return null;
    if (!isHoliday(d)) {
      const c = s.byDate.get(d);
      const leave = Number((days.get(d) || {}).leave_h) || 0;
      if (c || d < today) {
        cum += (c ? c.work : 0) - Math.max(0, DAY - leave * 60);
        seen = true;
      }
    }
    return seen ? cum : null;
  });

  box.innerHTML = `
    <section class="ws-sum"><h4>근무 요약 · ${y}년 ${m}월</h4>
      ${summaryRows(s)
        .map(
          ([k, v, n]) =>
            `<div class="ws-row"><span>${k}</span><b>${esc(v)}</b>${n ? `<small>${esc(n)}</small>` : ""}</div>`,
        )
        .join("")}
    </section>
    ${ready ? "" : '<p class="st-note">1년 치 계산이 아직 끝나지 않았어요. 잠시 뒤 다시 열면 지난달 비교가 더 채워져요.</p>'}
    <section class="st-card"><h4>하루 근무시간</h4>
      <div class="st-legend"><span><i style="background:var(--wk)"></i>평일</span><span><i style="background:var(--hd)"></i>주말·공휴일</span></div>
      <p class="st-sub">점선 = 8시간</p><div class="st-chart" data-c="day"></div></section>
    <section class="st-card"><h4>평일 누적 초과근무 흐름</h4><p class="st-sub">0보다 위 = 필수(평일 × 8시간 − 근태)보다 더 일한 시간</p><div class="st-chart" data-c="cum"></div></section>
    <section class="st-card"><h4>최근 12개월 근무시간</h4>
      <div class="st-legend"><span><i style="background:var(--wk)"></i>근무 합계</span><span><i style="background:var(--req)"></i>필수</span><span><i style="background:var(--max)"></i>최대</span></div>
      <div class="st-chart" data-c="mlist"></div></section>
    <section class="st-card"><h4>분석</h4><ul class="st-insights">${insights(s, prev, days, isHoliday)
      .map((x) => `<li>${x}</li>`)
      .join("")}</ul>
      <p class="st-note">기록된 날만으로 계산했어요. 근무지 영역 밖에서 일한 시간은 날짜를 눌러 직접 넣어 주세요.</p></section>`;

  const draw = () => {
    const maxDay = Math.max(DAY + 120, ...work.filter((v) => v != null));
    chart($('[data-c="day"]', box), {
      dates,
      yMin: 0,
      yMax: maxDay,
      yTicks: [0, 240, 480, 720, 960].filter((v) => v <= maxDay),
      yFmt: (v) => `${v / 60}h`,
      bars: { values: work, color: (v, i) => (isHoliday(dates[i]) ? "var(--hd)" : "var(--wk)"), opacity: 0.85 },
      guide: { at: DAY, label: "8시간", dashed: true },
      tip: (i) => {
        const c = s.byDate.get(dates[i]);
        const r = days.get(dates[i]) || {};
        return c
          ? `${Number(dates[i].slice(8))}일(${WEEK[weekday(dates[i])]}) <b>${hhmm(c.work)}</b> · ${clock(r.work_in)}~${clock(r.work_out)}`
          : `${Number(dates[i].slice(8))}일 근무 기록 없음`;
      },
    });
    const vals = cumLine.filter((v) => v != null);
    const lo = Math.min(-120, ...vals);
    const hi = Math.max(120, ...vals);
    const step = hi - lo > 2400 ? 600 : hi - lo > 1200 ? 300 : 120;
    const ticks = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    chart($('[data-c="cum"]', box), {
      dates,
      yMin: lo - 30,
      yMax: hi + 30,
      yTicks: ticks,
      yFmt: (v) => `${v < 0 ? "−" : ""}${Math.abs(v / 60)}h`,
      series: [{ values: cumLine, color: "var(--wk)", line: true, dots: true }],
      guide: { at: 0, label: "필수", dashed: false },
      tip: (i) =>
        cumLine[i] != null
          ? `${Number(dates[i].slice(8))}일까지 <b>${sign(cumLine[i])}</b>`
          : `${Number(dates[i].slice(8))}일`,
    });
    const mdates = mlist.map((x) => `${x.y}-${pad2(x.m)}-01`);
    const mmax = Math.max(...mlist.map((x) => Math.max(x.total, x.max)), 60);
    chart($('[data-c="mlist"]', box), {
      dates: mdates,
      xFmt: (d) => `${Number(d.slice(5, 7))}월`,
      yMin: 0,
      yMax: mmax + 600,
      yTicks: [0, 3000, 6000, 9000, 12000, 15000].filter((v) => v <= mmax + 600),
      yFmt: (v) => `${v / 60}h`,
      bars: { values: mlist.map((x) => (x.total ? x.total : null)), color: () => "var(--wk)", opacity: 0.85 },
      series: [
        { values: mlist.map((x) => x.required), color: "var(--req)", line: true },
        { values: mlist.map((x) => x.max), color: "var(--max)", line: true },
      ],
      tip: (i) =>
        `${mlist[i].y}년 ${mlist[i].m}월 <b>${hhmm(mlist[i].total)}</b> · 필수 ${hhmm(mlist[i].required)} · 최대 ${hhmm(mlist[i].max)}`,
    });
  };
  setTimeout(draw, 60);
  return sheet;
}

function insights(s, prev, days, isHoliday) {
  const out = [];
  const wk = [...s.byDate].filter(([d]) => !isHoliday(d));
  if (wk.length) {
    const avg = wk.reduce((a, [, c]) => a + c.work, 0) / wk.length;
    const ins = wk.map(([d]) => (days.get(d) || {}).work_in).filter((v) => v != null);
    const outs = wk.map(([d]) => (days.get(d) || {}).work_out).filter((v) => v != null);
    const avgClock = (arr) => {
      const mins = arr.map((t) => {
        const k = new Date(t * 1000 + 9 * 3600e3);
        let v = k.getUTCHours() * 60 + k.getUTCMinutes();
        if (v < 300) v += 1440; // 새벽 퇴근은 전날 밤 이어서
        return v;
      });
      const v = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) % 1440;
      return `${pad2(Math.floor(v / 60))}:${pad2(v % 60)}`;
    };
    out.push(
      `평일 ${wk.length}일 평균 <b>${hhmm(avg)}</b> 일했어요${ins.length ? ` (평균 출근 ${avgClock(ins)}, 퇴근 ${avgClock(outs)})` : ""}.`,
    );
    const long = wk.slice().sort((a, b) => b[1].work - a[1].work)[0];
    out.push(
      `가장 오래 일한 날은 ${Number(long[0].slice(5, 7))}/${Number(long[0].slice(8))}(${WEEK[weekday(long[0])]}) <b>${hhmm(long[1].work)}</b>이에요.`,
    );
  } else out.push("이번 달 평일 근무 기록이 아직 없어요.");
  if (s.remainDays) {
    out.push(
      `남은 근무일 <b>${s.remainDays}일</b>: 최대 근무시간을 넘지 않으려면 하루 평균 <b>${hhmm(s.dailyAvail)}</b> 이하로 일하면 돼요.` +
        (s.needed > 0
          ? ` 필수를 채우려면 하루 평균 <b>${hhmm(s.needed / s.remainDays)}</b> 더 일해야 해요.`
          : " 필수근무시간은 이미 채웠어요."),
    );
  }
  if (s.avail < 0) out.push(`최대근무 시간을 <b>${hhmm(-s.avail)}</b> 넘었어요.`);
  if (prev && prev.total) {
    const diff = s.total - prev.total;
    out.push(
      `지난달(${prev.m}월) 합계 ${hhmm(prev.total)}보다 지금까지 ${diff >= 0 ? `<b>${hhmm(diff)}</b> 더` : `<b>${hhmm(-diff)}</b> 덜`} 일했어요. 수당은 지난달 ${won(Math.round(prev.pay))}원 → 이번 달 지금까지 ${won(Math.round(s.pay))}원.`,
    );
  }
  if (s.totals.night) out.push(`밤 10시 이후 심야근무가 ${hhmm(s.totals.night)} 있어요.`);
  return out;
}
