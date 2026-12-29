// recstats.js — 조각 1 (읽기용으로 편 사본. 원본: server/recstats.js)
// 이 조각의 이름들: CSS, kstHM, fromSix, sixLabel, mean, sd, md, movingAvg, injectStatsCss, openStats, chart, insights

// 나의 기록장 — 기록 통계 (recstats.js)
// 수면시간 · 취침/기상 시각 · 걸음수의 흐름을 차트로 보여 주고, 숫자로 계산한 분석을 덧붙여요.
// 차트는 측정값마다 따로 (축 하나), 손가락으로 누르거나 움직이면 그날 값이 보여요.
import { $, $$, esc, injectStyle, openSheet, won, WEEK, addDays, weekday } from "./core.js";
import { sleepMin, hhmm, clock, breakMin } from "./reccalc.js";

const CSS = `
.st-range{display:flex;gap:6px;margin-bottom:10px}
.st-range button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:36px;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
.st-range button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.st-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;margin-bottom:12px}
.st-tile{border:1px solid var(--rule);border-radius:12px;padding:8px 10px;background:var(--paper)}
.st-tile span{display:block;font-size:12px;color:var(--ink-3)}
.st-tile b{font-size:19px;font-variant-numeric:tabular-nums}
.st-tile small{display:block;font-size:11.5px;color:var(--ink-2)}
.st-card{border:1px solid var(--rule);border-radius:14px;padding:10px 10px 6px;margin-bottom:10px;background:var(--sheet)}
.st-card h4{margin:0 0 2px;font-size:14.5px}
.st-card .st-sub{margin:0 0 6px;font-size:12px;color:var(--ink-3)}
.st-legend{display:flex;gap:12px;font-size:12px;color:var(--ink-2);margin:0 0 4px}
.st-legend i{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:4px}
.st-chart{position:relative}
.st-chart svg{display:block;width:100%;height:auto;overflow:visible}
.st-chart text{font-size:10.5px;fill:var(--ink-3);font-family:inherit}
.st-tip{position:absolute;top:0;pointer-events:none;background:var(--sheet);border:1px solid var(--rule-strong);border-radius:8px;padding:5px 8px;font-size:12px;color:var(--ink);box-shadow:var(--shadow);white-space:nowrap;transform:translateX(-50%);z-index:2}
.st-tip b{font-variant-numeric:tabular-nums}
.st-insights{margin:4px 0 0;padding-left:18px;font-size:13.5px;line-height:1.6;color:var(--ink)}
.st-insights li{margin-bottom:4px}
.st-note{font-size:12px;color:var(--ink-3);margin:6px 0 0}
.st-wrap{--bed:#6a4fd1;--wake:#a8701a;--deep:#2456b8;--rem:#c98a1a;--hr:#d4363e}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .st-wrap{--bed:#8a6ff0;--wake:#b98a30;--deep:#4f86ec;--rem:#b8862c;--hr:#f05a5f}}
:root[data-theme="dark"] .st-wrap{--bed:#8a6ff0;--wake:#b98a30;--deep:#4f86ec;--rem:#b8862c;--hr:#f05a5f}
`;

const kstHM = (sec) => {
  const d = new Date(sec * 1000 + 9 * 3600e3);
  return { h: d.getUTCHours(), m: d.getUTCMinutes() };
};
// 저녁 6시부터 센 분 (취침 23:30 → 330, 다음날 기상 07:00 → 780)
const fromSix = (sec) => {
  const { h, m } = kstHM(sec);
  return (h < 18 ? h + 24 - 18 : h - 18) * 60 + m;
};
const sixLabel = (v) => {
  const t = (Math.round(v) + 18 * 60) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const sd = (a) => {
  const m = mean(a);
  return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : null;
};
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const movingAvg = (vals, win = 7) =>
  vals.map((_, i) => {
    const w = vals.slice(Math.max(0, i - win + 1), i + 1).filter((v) => v != null);
    return w.length >= 3 ? mean(w) : null;
  });

export const injectStatsCss = () => injectStyle("st-css", CSS);

export function openStats({ days, today, ready, stepGoal = 8000 }) {
  injectStyle("st-css", CSS);
  const box = document.createElement("div");
  box.className = "st-wrap";
  const sheet = openSheet({ title: "기록 통계", body: box, className: "sheet-wide" });
  let n = 90;
  const draw = () => {
    const dates = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
    const rec = dates.map((d) => days.get(d) || null);
    const sleep = rec.map((r) => sleepMin(r));
    const bed = rec.map((r) => (r && r.sleep_start != null && r.sleep_end != null ? fromSix(r.sleep_start) : null));
    const wake = rec.map((r) => (r && r.sleep_start != null && r.sleep_end != null ? fromSix(r.sleep_end) : null));
    const steps = rec.map((r) => (r && Number.isFinite(r.steps) ? r.steps : null));
    const deep = rec.map((r) => (r && r.stages ? r.stages.deep : null));
    const rem = rec.map((r) => (r && r.stages ? r.stages.rem : null));
    const hrAvg = rec.map((r) => (r && r.hr ? r.hr.avg : null));
    const hrMin = rec.map((r) => (r && r.hr ? r.hr.min : null));
    const work = rec.map((r) =>
      r && r.work_in != null && r.work_out != null
        ? ((st) => Math.max(0, st - breakMin(st) - (Number(r.extra_min) || 0)))((r.work_out - r.work_in) / 60)
        : null,
    );
    const has = (a) => a.filter((v) => v != null);

    const sl = has(sleep);
    const st = has(steps);
    const tile = (label, value, sub = "") =>
      `<div class="st-tile"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    box.innerHTML = `
      <div class="st-range">${[30, 90, 365].map((k) => `<button type="button" data-n="${k}" aria-pressed="${k === n}">${k === 30 ? "1개월" : k === 90 ? "3개월" : "1년"}</button>`).join("")}</div>
      ${ready || n <= 31 ? "" : '<p class="st-note">1년 치 계산이 아직 끝나지 않았어요. 잠시 뒤 다시 열면 더 채워져요.</p>'}
      <div class="st-tiles">
        ${tile("평균 수면", sl.length ? hhmm(mean(sl)) : "–", `${sl.length}일 기록`)}
        ${tile("평균 취침", has(bed).length ? sixLabel(mean(has(bed))) : "–", has(bed).length ? `들쭉날쭉 ±${Math.round(sd(has(bed)) || 0)}분` : "")}
        ${tile("평균 기상", has(wake).length ? sixLabel(mean(has(wake))) : "–", has(wake).length ? `들쭉날쭉 ±${Math.round(sd(has(wake)) || 0)}분` : "")}
        ${tile("평균 걸음", st.length ? `${won(Math.round(mean(st)))}보` : "–", st.length ? `목표 달성 ${Math.round((st.filter((v) => v >= stepGoal).length / st.length) * 100)}%` : "삼성헬스 연결 후")}
      </div>
      <section class="st-card"><h4>수면시간</h4><p class="st-sub">점 = 그날 수면, 선 = 7일 평균 · 일어난 날 기준</p><div class="st-chart" data-c="sleep"></div></section>
      <section class="st-card"><h4>취침·기상 시각</h4>
        <div class="st-legend"><span><i style="background:var(--bed)"></i>취침</span><span><i style="background:var(--wake)"></i>기상</span></div>
        <div class="st-chart" data-c="clock"></div></section>
      ${
        has(deep).length
          ? `<section class="st-card"><h4>수면 단계</h4><p class="st-sub">갤럭시 워치 기록이 있는 밤만 · 일어난 날 기준</p>
        <div class="st-legend"><span><i style="background:var(--deep)"></i>깊은잠</span><span><i style="background:var(--rem)"></i>렘수면</span></div>
        <div class="st-chart" data-c="stages"></div></section>`
          : ""
      }
      ${has(hrAvg).length ? `<section class="st-card"><h4>심박수</h4><p class="st-sub">선 = 하루 평균, 점 = 가장 낮을 때 (안정 심박에 가까워요)</p><div class="st-chart" data-c="hr"></div></section>` : ""}
      <section class="st-card"><h4>걸음수</h4><p class="st-sub">막대 = 그날 걸음, 점선 = 목표 ${won(stepGoal)}보, 선 = 7일 평균</p><div class="st-chart" data-c="steps"></div></section>
      <section class="st-card"><h4>분석</h4><ul class="st-insights">${insights({
        dates,
        sleep,
        bed,
        wake,
        steps,
        work,
        stepGoal,
      })
        .map((x) => `<li>${x}</li>`)
        .join("")}</ul>
        <p class="st-note">기록된 날만으로 계산했어요. 기록이 적으면 결과가 흔들릴 수 있어요.</p></section>`;

    chart($('[data-c="sleep"]', box), {
      dates,
      yMin: Math.min(240, ...sl) - 30,
      yMax: Math.max(600, ...sl) + 30,
      yTicks: [300, 360, 420, 480, 540].filter((v) => v >= Math.min(240, ...sl) - 30 && v <= Math.max(600, ...sl) + 30),
      yFmt: (v) => `${v / 60}시간`,
      series: [
        { values: sleep, color: "var(--jade)", dots: true, line: false },
        { values: movingAvg(sleep), color: "var(--jade)", line: true },
      ],
      guide: { at: 420, label: "7시간" },
      tip: (i) => (sleep[i] != null ? `${md(dates[i])} 수면 <b>${hhmm(sleep[i])}</b>` : `${md(dates[i])} 기록 없음`),
    });
    if (has(deep).length) {
      const top = Math.max(120, ...has(deep), ...has(rem));
      chart($('[data-c="stages"]', box), {
        dates,
        yMin: 0,
        yMax: top + 15,
        yTicks: [30, 60, 90, 120, 150, 180].filter((v) => v <= top + 15),
        yFmt: (v) => hhmm(v),
        series: [
          { values: deep, color: "var(--deep)", dots: true, line: true },
          { values: rem, color: "var(--rem)", dots: true, line: true },
        ],
        tip: (i) =>
          deep[i] != null
            ? `${md(dates[i])} 깊은잠 <b>${hhmm(deep[i])}</b> · 렘 <b>${hhmm(rem[i])}</b>`
            : `${md(dates[i])} 기록 없음`,
      });
    }
    if (has(hrAvg).length) {
      const lo = Math.min(...has(hrMin));
      const hi = Math.max(...has(hrAvg));
      chart($('[data-c="hr"]', box), {
        dates,
        yMin: Math.max(30, lo - 8),
        yMax: hi + 8,
        yTicks: [50, 60, 70, 80, 90, 100, 110].filter((v) => v >= lo - 8 && v <= hi + 8),
        yFmt: (v) => `${v}`,
        series: [
          { values: hrAvg, color: "var(--hr)", dots: false, line: true },
          { values: hrMin, color: "var(--hr)", dots: true, line: false },
        ],
        tip: (i) =>
          hrAvg[i] != null
            ? `${md(dates[i])} 평균 <b>${hrAvg[i]}</b> · 최저 <b>${hrMin[i]}</b> bpm`
            : `${md(dates[i])} 기록 없음`,
      });
    }
    chart($('[data-c="clock"]', box), {
      dates,
      yMin: 180,
      yMax: 960,
      yTicks: [240, 360, 480, 600, 720, 840],
      yFmt: sixLabel,
      invert: true, // 위쪽이 이른 시각
      series: [
        { values: bed, color: "var(--bed)", dots: true, line: true },
        { values: wake, color: "var(--wake)", dots: true, line: true },
      ],
      tip: (i) =>
        bed[i] != null
          ? `${md(dates[i])} 취침 <b>${sixLabel(bed[i])}</b> · 기상 <b>${sixLabel(wake[i])}</b>`
          : `${md(dates[i])} 기록 없음`,
    });
    const maxSteps = Math.max(stepGoal * 1.25, ...st);
    chart($('[data-c="steps"]', box), {
      dates,
      yMin: 0,
      yMax: maxSteps,
      yTicks: [0, 4000, 8000, 12000, 16000, 20000].filter((v) => v <= maxSteps),
      yFmt: (v) => (v ? `${v / 1000}천` : "0"),
      bars: { values: steps, color: (v) => (v >= stepGoal ? "var(--jade)" : "var(--sun)") },
      series: [{ values: movingAvg(steps), color: "var(--ink-2)", line: true }],
      guide: { at: stepGoal, label: "목표", dashed: true },
      tip: (i) =>
        steps[i] != null
          ? `${md(dates[i])} <b>${won(steps[i])}보</b> ${steps[i] >= stepGoal ? "달성" : "미달"}`
          : `${md(dates[i])} 기록 없음`,
    });
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-n]");
    if (b) {
      n = Number(b.dataset.n);
      draw();
    }
  });
  setTimeout(draw, 60); // 창이 열린 뒤 너비를 재요
  return sheet;
}

// ---------- 차트 (SVG) ----------
export function chart(el, o) {
  const fx = o.xFmt || md;
  const W = Math.max(280, el.clientWidth || 600);
  const H = 170;
  const pad = { l: 44, r: 8, t: 8, b: 22 };
  const n = o.dates.length;
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const x = (i) => pad.l + (n === 1 ? pw / 2 : (i * pw) / (n - 1));
  const y = (v) => {
    const t = (v - o.yMin) / (o.yMax - o.yMin || 1);
    return o.invert ? pad.t + t * ph : pad.t + ph - t * ph;
  };
  const parts = [];
  for (const v of o.yTicks || []) {
    parts.push(
      `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--rule)" stroke-width="1"/>`,
    );
    parts.push(`<text x="${pad.l - 6}" y="${y(v) + 3.5}" text-anchor="end">${esc(o.yFmt(v))}</text>`);
  }
  const xl = [0, Math.floor((n - 1) / 2), n - 1];
  for (const i of [...new Set(xl)])
    parts.push(
      `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}">${fx(o.dates[i])}</text>`,
    );
  if (o.bars) {
    const bw = Math.max(1, pw / n - 2);
    o.bars.values.forEach((v, i) => {
      if (v == null) return;
      const top = y(v);
      const h = Math.max(1, y(o.yMin) - top);
      parts.push(
        `<rect x="${x(i) - bw / 2}" y="${top}" width="${bw}" height="${h}" rx="${Math.min(2, bw / 2)}" fill="${o.bars.color(v, i)}" opacity="${o.bars.opacity ?? 0.75}"/>`,
      );
    });
  }
  if (o.guide) {
    parts.push(
      `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(o.guide.at)}" y2="${y(o.guide.at)}" stroke="var(--ink-3)" stroke-width="1" ${o.guide.dashed !== false ? 'stroke-dasharray="4 3"' : ""}/>`,
    );
    parts.push(`<text x="${W - pad.r}" y="${y(o.guide.at) - 4}" text-anchor="end">${esc(o.guide.label)}</text>`);
  }
  for (const s of o.series || []) {
    if (s.line) {
      let d = "";
      let pen = false;
      s.values.forEach((v, i) => {
        if (v == null) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
        pen = true;
      });
      if (d)
        parts.push(
          `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`,
        );
    }
    if (s.dots) {
      const r = n > 120 ? 2 : 3;
      s.values.forEach(
        (v, i) =>
          v != null &&
          parts.push(
            `<circle cx="${x(i)}" cy="${y(v)}" r="${r}" fill="${s.color}" stroke="var(--sheet)" stroke-width="1"/>`,
          ),
      );
    }
  }
  parts.push(
    `<line class="st-cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ph}" stroke="var(--ink-3)" stroke-width="1" visibility="hidden"/>`,
  );
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${parts.join("")}</svg><div class="st-tip" hidden></div>`;
  const svg = el.querySelector("svg");
  const tip = el.querySelector(".st-tip");
  const cross = el.querySelector(".st-cross");
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / pw) * (n - 1))));
    cross.setAttribute("x1", x(i));
    cross.setAttribute("x2", x(i));
    cross.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.innerHTML = o.tip(i);
    tip.style.left = `${Math.max(70, Math.min(r.width - 70, (x(i) / W) * r.width))}px`;
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => {
    tip.hidden = true;
    cross.setAttribute("visibility", "hidden");
  });
}

// ---------- 분석 문장 ----------
function insights({ dates, sleep, bed, wake, steps, work, stepGoal }) {
  const out = [];
  const pair = (a) => a.map((v, i) => [v, i]).filter(([v]) => v != null);
  const sl = pair(sleep);
  if (sl.length < 5) {
    out.push("수면 기록이 아직 적어요. 일주일 정도 쌓이면 흐름을 분석해 드릴게요.");
  } else {
    const avg = mean(sl.map(([v]) => v));
    const short = sl.filter(([v]) => v < 420).length;
    out.push(
      `평균 수면은 <b>${hhmm(avg)}</b>이고, 7시간보다 적게 잔 날이 ${short}일(${Math.round((short / sl.length) * 100)}%)이에요.`,
    );
    // 최근 30일 vs 그 전 30일
    const half = dates.length - 30;
    if (half >= 30) {
      const recent = sl.filter(([, i]) => i >= half).map(([v]) => v);
      const before = sl.filter(([, i]) => i >= half - 30 && i < half).map(([v]) => v);
      if (recent.length >= 7 && before.length >= 7) {
        const diff = mean(recent) - mean(before);
        out.push(
          `최근 30일 수면은 그 전 30일보다 <b>${Math.abs(Math.round(diff))}분 ${diff >= 0 ? "늘었어요" : "줄었어요"}</b>.`,
        );
      }
    }
    // 요일별
    const byW = Array.from({ length: 7 }, () => []);
    sl.forEach(([v, i]) => byW[weekday(dates[i])].push(v));
    const ws = byW.map((a, w) => [mean(a), w, a.length]).filter(([m, , c]) => m != null && c >= 2);
    if (ws.length >= 4) {
      ws.sort((a, b) => a[0] - b[0]);
      const lo = ws[0];
      const hi = ws[ws.length - 1];
      out.push(
        `요일별로는 <b>${WEEK[lo[1]]}요일</b>(일어난 날 기준)에 가장 적게(${hhmm(lo[0])}), <b>${WEEK[hi[1]]}요일</b>에 가장 많이(${hhmm(hi[0])}) 자요.`,
      );
    }
  }
  const bd = bed.filter((v) => v != null);
  if (bd.length >= 7) {
    const s = sd(bd);
    out.push(
      `취침 시각은 평균 ${sixLabel(mean(bd))}, 하루하루 차이는 ±${Math.round(s)}분이에요. ${s < 30 ? "꽤 규칙적이에요." : s < 60 ? "보통이에요. 30분 안으로 맞추면 수면의 질에 도움이 돼요." : "들쭉날쭉한 편이에요. 잠드는 시각을 일정하게 맞춰 보세요."}`,
    );
  }
  const stp = pair(steps);
  if (stp.length >= 5) {
    const hit = stp.filter(([v]) => v >= stepGoal).length;
    out.push(
      `걸음은 평균 <b>${won(Math.round(mean(stp.map(([v]) => v))))}보</b>, 목표(${won(stepGoal)}보) 달성은 ${hit}/${stp.length}일이에요.`,
    );
    // 많이 걸은 날 그날 밤 수면 (= 다음 날 기상 기준 수면)
    const pairs = stp.map(([v, i]) => [v, sleep[i + 1]]).filter(([, s]) => s != null);
    if (pairs.length >= 8) {
      const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
      const k = Math.floor(sorted.length / 2);
      const low = mean(sorted.slice(0, k).map(([, s]) => s));
      const high = mean(sorted.slice(k).map(([, s]) => s));
      const d = high - low;
      out.push(
        `많이 걸은 날 밤에는 적게 걸은 날보다 <b>${Math.abs(Math.round(d))}분 ${d >= 0 ? "더" : "덜"}</b> 잤어요.`,
      );
    }
  } else {
    out.push("걸음 기록이 아직 없어요. 삼성헬스 → Health Connect → HC Webhook 연결을 마치면 함께 분석해요.");
  }
  // 오래 일한 날 그날 밤 수면
  const wp = work.map((w, i) => [w, sleep[i + 1]]).filter(([w, s]) => w != null && s != null);
  if (wp.length >= 6) {
    const long = wp.filter(([w]) => w >= 600).map(([, s]) => s);
    const normal = wp.filter(([w]) => w < 600).map(([, s]) => s);
    if (long.length >= 2 && normal.length >= 2) {
      const d = mean(long) - mean(normal);
      out.push(
        `10시간 넘게 일한 날 밤에는 평소보다 <b>${Math.abs(Math.round(d))}분 ${d >= 0 ? "더" : "덜"}</b> 잤어요.`,
      );
    }
  }
  return out;
}
