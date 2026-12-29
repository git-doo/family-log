// ledgerstats.js — 조각 1 (읽기용으로 편 사본. 원본: server/ledgerstats.js)
// 이 조각의 이름들: CSS, ymAdd, ymLabel, signed, openLedgerStats, insights, openCategory

// 나의 기록장 — 가계부 분석 (ledgerstats.js)
// 달력의 '📊 분석': 월별 정리(엑셀 2번째 시트처럼) · 월별 흐름 차트 · 분류별 변화 · 분석 문장
import { $, $$, esc, api, injectStyle, openSheet, won, pad2, store, todayStr, toast } from "./core.js";
import { chart, injectStatsCss } from "./recstats.js";

const CSS = `
.ls{display:grid;gap:10px;min-width:0}
.ls>*{min-width:0}
.ls-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ls-bar select{width:auto;min-height:36px;padding:0 10px;font-size:13.5px}
.ls-bar label{display:inline-flex;align-items:center;gap:6px;font-size:13px}
.ls-bar input[type=checkbox]{width:18px;height:18px}
.ls-tw{overflow:auto;border:1px solid var(--rule);border-radius:12px;max-height:60vh}
.ls-table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ls-table th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700;text-align:left;padding:7px 8px;border-bottom:1px solid var(--rule-strong)}
.ls-table td{padding:6px 8px;border-bottom:1px solid var(--rule)}
.ls-table .r{text-align:right}
.ls-table .out{color:var(--out)}
.ls-table .in{color:var(--sat)}
.ls-table tr.tot td{font-weight:800;border-top:2px solid var(--ink)}
.ls-table tr.now td{background:color-mix(in srgb,var(--jade) 8%,transparent)}
.ls-cat{cursor:pointer}
.ls-cat u{text-decoration-color:var(--rule-strong);text-underline-offset:3px}
.ls-cat:active td{background:var(--paper)}
.ls-table .up{color:var(--sun);font-weight:700}
.ls-table .down{color:var(--jade);font-weight:700}
.ls-wrap{--ex:#b35900;--inc:#2f6fd6;--net:#1f7a69}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .ls-wrap{--ex:#f0a04b;--inc:#5b93f0;--net:#4cc0a6}}
:root[data-theme="dark"] .ls-wrap{--ex:#f0a04b;--inc:#5b93f0;--net:#4cc0a6}
`;

const ymAdd = (ym, k) => {
  let [y, m] = ym.split("-").map(Number);
  m += k;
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
const ymLabel = (ym) => `${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5))}월`;
const signed = (n) => `${n < 0 ? "−" : "+"}${won(Math.abs(n))}`;

export async function openLedgerStats() {
  injectStatsCss();
  injectStyle("ledger-stats-css", CSS);
  const box = document.createElement("div");
  box.className = "ls ls-wrap";
  box.innerHTML = '<p class="hint">불러오는 중이에요…</p>';
  const sheet = openSheet({ title: "가계부 분석", body: box, className: "sheet-wide" });
  const today = todayStr();
  const nowYm = today.slice(0, 7);
  let span = 12;
  let acct = "";
  let noCard = false; // 기본은 통장 엑셀과 같게(모두 포함). 카드 사용 내역도 넣으면 켜서 이중 계산을 막아요
  let rows = [];
  try {
    rows = await api(`/ledger?from=${ymAdd(nowYm, -23)}-01&to=${today}`);
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return sheet;
  }
  const accounts = [...new Set(rows.map((x) => x.account).filter(Boolean))];

  const draw = () => {
    // 기록이 시작된 달보다 앞의 빈 달은 빼요
    const firstData = rows.reduce((a, x) => (x.date < a ? x.date : a), nowYm + "-99").slice(0, 7);
    let first = ymAdd(nowYm, -(span - 1));
    if (firstData > first) first = firstData;
    const months = [];
    for (let m = first; m <= nowYm; m = ymAdd(m, 1)) months.push(m);
    // 카드대금(분류 '카드'·'카드대금')은 카드 사용 내역과 겹쳐서 기본으로 빼요
    const use = rows.filter(
      (x) =>
        x.date.slice(0, 7) >= first &&
        (!acct || x.account === acct) &&
        !(noCard && /^카드(대금)?$/.test(x.category || "")),
    );
    const per = months.map((m) => {
      const rs = use.filter((x) => x.date.startsWith(m));
      const inc = rs.filter((x) => x.type === "income").reduce((a, x) => a + x.amount, 0);
      const out = rs.filter((x) => x.type === "expense").reduce((a, x) => a + x.amount, 0);
      return { m, n: rs.length, inc, out, net: inc - out };
    });
    const tot = per.reduce((a, x) => ({ n: a.n + x.n, inc: a.inc + x.inc, out: a.out + x.out }), {
      n: 0,
      inc: 0,
      out: 0,
    });
    const done = per.filter((x) => x.m < nowYm && x.n); // 다 끝난 달만 평균
    const avg = (k) => (done.length ? done.reduce((a, x) => a + x[k], 0) / done.length : 0);

    // 분류별: 이번 달 vs 지난 달들 평균 (지출)
    const cats = {};
    for (const x of use) {
      if (x.type !== "expense") continue;
      const c = x.category || "미분류";
      const m = x.date.slice(0, 7);
      cats[c] ||= {};
      cats[c][m] = (cats[c][m] || 0) + x.amount;
    }
    const catRows = Object.entries(cats)
      .map(([c, by]) => {
        const now = by[nowYm] || 0;
        const past = done.map((d) => by[d.m] || 0);
        const a = past.length ? past.reduce((p, q) => p + q, 0) / past.length : 0;
        return { c, now, avg: a, sum: Object.values(by).reduce((p, q) => p + q, 0) };
      })
      .sort((p, q) => q.sum - p.sum);

    box.innerHTML = `
      <div class="ls-bar">
        <select name="span">${[
          [6, "최근 6개월"],
          [12, "최근 12개월"],
          [24, "최근 24개월"],
        ]
          .map(([k, t]) => `<option value="${k}" ${k === span ? "selected" : ""}>${t}</option>`)
          .join("")}</select>
        <select name="acct"><option value="">모든 카드·계좌</option>${accounts.map((a) => `<option ${a === acct ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>
        <label><input type="checkbox" name="nocard" ${noCard ? "checked" : ""}> 카드대금 빼기</label>
        <button type="button" class="btn sm" data-act="msum">📅 월간 요약</button>
      </div>
      <div class="st-tiles">
        <div class="st-tile"><span>월평균 지출</span><b>${won(Math.round(avg("out")))}</b><small>다 끝난 ${done.length}달 기준</small></div>
        <div class="st-tile"><span>월평균 수입</span><b>${won(Math.round(avg("inc")))}</b></div>
        <div class="st-tile"><span>이번 달 지출</span><b>${won(per[per.length - 1].out)}</b><small>${avg("out") ? `평균의 ${Math.round((per[per.length - 1].out / avg("out")) * 100)}%` : ""}</small></div>
        <div class="st-tile"><span>남긴 비율</span><b>${tot.inc ? `${Math.round(((tot.inc - tot.out) / tot.inc) * 100)}%` : "–"}</b><small>(수입 − 지출) ÷ 수입</small></div>
      </div>
      <section class="st-card"><h4>월별 정리</h4>
        <div class="ls-tw"><table class="ls-table"><thead><tr><th>월</th><th class="r">건수</th><th class="r">수입액</th><th class="r">지출액</th><th class="r">순증감</th></tr></thead><tbody>
        ${per
          .map(
            (x) =>
              `<tr class="${x.m === nowYm ? "now" : ""}"><td>${ymLabel(x.m)}${x.m === nowYm ? ' <small class="hint">(진행 중)</small>' : ""}</td><td class="r">${x.n}</td><td class="r in">${won(x.inc)}</td><td class="r out">${won(x.out)}</td><td class="r ${x.net < 0 ? "out" : "in"}">${signed(x.net)}</td></tr>`,
          )
          .join("")}
        <tr class="tot"><td>합계</td><td class="r">${tot.n}</td><td class="r in">${won(tot.inc)}</td><td class="r out">${won(tot.out)}</td><td class="r">${signed(tot.inc - tot.out)}</td></tr>
        </tbody></table></div></section>
      <section class="st-card"><h4>월별 지출</h4><p class="st-sub">점선 = 월평균</p><div class="st-chart" data-c="out"></div></section>
      <section class="st-card"><h4>월별 수입</h4><p class="st-sub">점선 = 월평균</p><div class="st-chart" data-c="inc"></div></section>
      <section class="st-card"><h4>월별 순증감</h4><p class="st-sub">0보다 위 = 남은 돈, 아래 = 모자란 돈</p><div class="st-chart" data-c="net"></div></section>
      <section class="st-card"><h4>분류별 지출 (이번 달 vs 월평균)</h4><p class="st-sub">분류를 누르면 그 분류만 따로 분석해요</p>
        <div class="ls-tw"><table class="ls-table"><thead><tr><th>분류</th><th class="r">이번 달</th><th class="r">월평균</th><th class="r">변화</th><th class="r">기간 합계</th></tr></thead><tbody>
        ${catRows
          .map((r) => {
            const d = r.avg ? Math.round(((r.now - r.avg) / r.avg) * 100) : null;
            return `<tr class="ls-cat" data-cat="${esc(r.c)}"><td><u>${esc(r.c)}</u></td><td class="r">${won(r.now)}</td><td class="r">${won(Math.round(r.avg))}</td><td class="r ${d == null ? "" : d > 10 ? "up" : d < -10 ? "down" : ""}">${d == null ? "–" : `${d > 0 ? "+" : ""}${d}%`}</td><td class="r">${won(r.sum)}</td></tr>`;
          })
          .join("")}
        </tbody></table></div><p class="st-note">이번 달은 아직 진행 중이라 월평균보다 적게 보일 수 있어요.</p></section>
      <section class="st-card"><h4>분석</h4><ul class="st-insights">${insights(per, done, catRows, use, nowYm)
        .map((x) => `<li>${x}</li>`)
        .join("")}</ul></section>`;

    const dates = months.map((m) => `${m}-01`);
    const xFmt = (d) => `${Number(d.slice(5, 7))}월`;
    const money = (v) => (Math.abs(v) >= 1e6 ? `${Math.round(v / 1e5) / 10}백만` : `${Math.round(v / 1e4)}만`);
    const ticks = (lo, hi) => {
      const span2 = hi - lo || 1;
      const step = [1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7].find((s) => span2 / s <= 5) || 1e8;
      const out = [];
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
      return out;
    };
    const barChart = (key, color, label) => {
      const vals = per.map((x) => x[key]);
      const hi = Math.max(...vals, 1) * 1.1;
      chart($(`[data-c="${key}"]`, box), {
        dates,
        xFmt,
        yMin: 0,
        yMax: hi,
        yTicks: ticks(0, hi),
        yFmt: money,
        bars: { values: vals.map((v) => v || null), color: () => color, opacity: 0.85 },
        guide: avg(key) ? { at: avg(key), label: "평균", dashed: true } : null,
        tip: (i) => `${ymLabel(per[i].m)} ${label} <b>${won(per[i][key])}원</b>`,
      });
    };
    setTimeout(() => {
      barChart("out", "var(--ex)", "지출");
      barChart("inc", "var(--inc)", "수입");
      const nets = per.map((x) => x.net);
      const lo = Math.min(0, ...nets) * 1.1;
      const hi = Math.max(0, ...nets) * 1.1 || 1;
      chart($('[data-c="net"]', box), {
        dates,
        xFmt,
        yMin: lo,
        yMax: hi,
        yTicks: ticks(lo, hi),
        yFmt: money,
        series: [{ values: nets, color: "var(--net)", line: true, dots: true }],
        guide: { at: 0, label: "0", dashed: false },
        tip: (i) => `${ymLabel(per[i].m)} <b>${signed(per[i].net)}원</b>`,
      });
    }, 40);
  };

  box.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="msum"]')) {
      const prev = new Date(Date.now() + 9 * 3600e3);
      prev.setUTCDate(1);
      prev.setUTCMonth(prev.getUTCMonth() - 1);
      import("./popups.js")
        .then((m) => m.openMonthSummary(prev.toISOString().slice(0, 7)))
        .catch((err) => toast(err.message));
      return;
    }
    const tr = e.target.closest("[data-cat]");
    if (!tr) return;
    const first = rows.reduce((a, x) => (x.date < a ? x.date : a), nowYm + "-99").slice(0, 7);
    openCategory(
      tr.dataset.cat,
      rows.filter(
        (x) => x.type === "expense" && (x.category || "미분류") === tr.dataset.cat && (!acct || x.account === acct),
      ),
      first,
      nowYm,
    );
  });
  box.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "span") span = Number(t.value);
    else if (t.name === "acct") acct = t.value;
    else if (t.name === "nocard") noCard = t.checked;
    else return;
    draw();
  });
  draw();
  void store;
  void $$;
  return sheet;
}

function insights(per, done, catRows, use, nowYm) {
  const out = [];
  if (done.length >= 2) {
    const last = done[done.length - 1];
    const prev = done[done.length - 2];
    const d = prev.out ? Math.round(((last.out - prev.out) / prev.out) * 100) : null;
    if (d != null)
      out.push(
        `지난달(${Number(last.m.slice(5))}월) 지출은 그 전달보다 <b>${d > 0 ? `${d}% 늘었어요` : d < 0 ? `${-d}% 줄었어요` : "같아요"}</b> (${won(prev.out)} → ${won(last.out)}원).`,
      );
  }
  if (done.length >= 3) {
    const recent = done.slice(-3).reduce((a, x) => a + x.out, 0) / 3;
    const older = done.slice(0, -3);
    if (older.length) {
      const o = older.reduce((a, x) => a + x.out, 0) / older.length;
      const d = Math.round(((recent - o) / o) * 100);
      out.push(
        `최근 3달 평균 지출은 그 전 기간보다 <b>${d >= 0 ? `${d}% 많아요` : `${-d}% 적어요`}</b> (${won(Math.round(o))} → ${won(Math.round(recent))}원).`,
      );
    }
    const minus = done.filter((x) => x.net < 0).map((x) => `${Number(x.m.slice(5))}월`);
    if (minus.length) out.push(`지출이 수입보다 많았던 달: ${minus.join(", ")}.`);
  }
  const growing = catRows.filter((r) => r.avg > 0 && r.now > r.avg * 1.3 && r.now - r.avg > 50000).slice(0, 3);
  if (growing.length)
    out.push(
      `이번 달 평소보다 많이 쓴 분류: ${growing.map((r) => `<b>${esc(r.c)}</b> ${won(r.now)}원(평균 ${won(Math.round(r.avg))}원)`).join(", ")}.`,
    );
  // 매달 나가는 돈(고정 지출): 같은 이름이 다 끝난 달의 70% 이상에 있는 지출
  if (done.length >= 3) {
    const byTitle = {};
    for (const x of use) {
      if (x.type !== "expense" || x.date.slice(0, 7) >= nowYm) continue;
      const k = String(x.title || "")
        .replace(/\d+/g, "")
        .trim();
      if (!k) continue;
      byTitle[k] ||= { months: new Set(), sum: 0 };
      byTitle[k].months.add(x.date.slice(0, 7));
      byTitle[k].sum += x.amount;
    }
    const fixed = Object.entries(byTitle)
      .filter(([, v]) => v.months.size >= Math.ceil(done.length * 0.7))
      .map(([k, v]) => ({ k, perMonth: v.sum / v.months.size }))
      .sort((a, b) => b.perMonth - a.perMonth)
      .slice(0, 6);
    if (fixed.length) {
      const total = fixed.reduce((a, x) => a + x.perMonth, 0);
      out.push(
        `매달 나가는 돈(고정 지출) 약 <b>${won(Math.round(total))}원</b>: ${fixed.map((x) => `${esc(x.k)} ${won(Math.round(x.perMonth))}`).join(", ")}.`,
      );
    }
  }
  const unc = use.filter((x) => (x.category || "미분류") === "미분류");
  if (unc.length)
    out.push(
      `미분류 ${unc.length}건(${won(unc.reduce((a, x) => a + x.amount, 0))}원)이 있어요. 분류를 넣으면 분석이 더 정확해져요.`,
    );
  if (!out.length) out.push("기록이 더 쌓이면 흐름을 보여 드릴게요.");
  return out;
}

// ---------- 분류 하나 분석 ----------
function openCategory(cat, list, first, nowYm) {
  const box = document.createElement("div");
  box.className = "ls ls-wrap";
  const sheet = openSheet({ title: `분류 분석 · ${cat}`, body: box, className: "sheet-wide" });
  const months = [];
  for (let m = first; m <= nowYm; m = ymAdd(m, 1)) months.push(m);
  const per = months.map((m) => {
    const rs = list.filter((x) => x.date.startsWith(m));
    return { m, n: rs.length, sum: rs.reduce((a, x) => a + x.amount, 0) };
  });
  const done = per.filter((x) => x.m < nowYm);
  const avg = done.length ? done.reduce((a, x) => a + x.sum, 0) / done.length : 0;
  const total = per.reduce((a, x) => a + x.sum, 0);
  const max = per.reduce((a, x) => (x.sum > a.sum ? x : a), { sum: 0, m: "" });
  // 어디에 썼나: 이름별(숫자 뺀 이름으로 묶어요)
  const by = {};
  for (const x of list) {
    const k =
      String(x.title || "(이름 없음)")
        .replace(/\d{3,}/g, "")
        .trim() || "(이름 없음)";
    by[k] ||= { n: 0, sum: 0, last: "" };
    by[k].n += 1;
    by[k].sum += x.amount;
    if (x.date > by[k].last) by[k].last = x.date;
  }
  const tops = Object.entries(by)
    .sort((a, b) => b[1].sum - a[1].sum)
    .slice(0, 15);
  const now = per[per.length - 1] ? per[per.length - 1].sum : 0;
  const last3 = done.slice(-3);
  const prev3 = done.slice(-6, -3);
  const a3 = last3.length ? last3.reduce((a, x) => a + x.sum, 0) / last3.length : 0;
  const p3 = prev3.length ? prev3.reduce((a, x) => a + x.sum, 0) / prev3.length : 0;
  const notes = [];
  notes.push(
    `월평균 <b>${won(Math.round(avg))}원</b>, 이번 달 지금까지 <b>${won(now)}원</b>${avg ? `(평균의 ${Math.round((now / avg) * 100)}%)` : ""}.`,
  );
  if (max.m) notes.push(`가장 많이 쓴 달은 ${ymLabel(max.m)} <b>${won(max.sum)}원</b>이에요.`);
  if (p3) {
    const d = Math.round(((a3 - p3) / p3) * 100);
    notes.push(
      `최근 3달 평균은 그 전 3달보다 <b>${d >= 0 ? `${d}% 많아요` : `${-d}% 적어요`}</b> (${won(Math.round(p3))} → ${won(Math.round(a3))}원).`,
    );
  }
  if (tops[0])
    notes.push(`가장 많이 쓴 곳은 <b>${esc(tops[0][0])}</b> ${won(tops[0][1].sum)}원(${tops[0][1].n}번)이에요.`);
  box.innerHTML = `
    <div class="st-tiles">
      <div class="st-tile"><span>기간 합계</span><b>${won(total)}</b><small>${list.length}건</small></div>
      <div class="st-tile"><span>월평균</span><b>${won(Math.round(avg))}</b><small>다 끝난 ${done.length}달</small></div>
      <div class="st-tile"><span>이번 달</span><b>${won(now)}</b></div>
    </div>
    <section class="st-card"><h4>월별 ${esc(cat)}</h4><p class="st-sub">점선 = 월평균</p><div class="st-chart" data-c="cat"></div></section>
    <section class="st-card"><h4>월별 정리</h4><div class="ls-tw"><table class="ls-table"><thead><tr><th>월</th><th class="r">건수</th><th class="r">금액</th><th class="r">평균 대비</th></tr></thead><tbody>
      ${per.map((x) => `<tr class="${x.m === nowYm ? "now" : ""}"><td>${ymLabel(x.m)}</td><td class="r">${x.n}</td><td class="r out">${won(x.sum)}</td><td class="r">${avg ? `${Math.round((x.sum / avg) * 100)}%` : "–"}</td></tr>`).join("")}
    </tbody></table></div></section>
    <section class="st-card"><h4>어디에 썼나</h4><div class="ls-tw"><table class="ls-table"><thead><tr><th>이름</th><th class="r">횟수</th><th class="r">합계</th><th class="r">마지막</th></tr></thead><tbody>
      ${tops.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.n}</td><td class="r out">${won(v.sum)}</td><td class="r">${v.last.slice(5).replace("-", "/")}</td></tr>`).join("")}
    </tbody></table></div></section>
    <section class="st-card"><h4>분석</h4><ul class="st-insights">${notes.map((x) => `<li>${x}</li>`).join("")}</ul></section>`;
  setTimeout(() => {
    const vals = per.map((x) => x.sum);
    const hi = Math.max(...vals, 1) * 1.1;
    const step = [1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7].find((st) => hi / st <= 5) || 2e7;
    const ticks = [];
    for (let v = 0; v <= hi; v += step) ticks.push(v);
    chart($('[data-c="cat"]', box), {
      dates: per.map((x) => `${x.m}-01`),
      xFmt: (d) => `${Number(d.slice(5, 7))}월`,
      yMin: 0,
      yMax: hi,
      yTicks: ticks,
      yFmt: (v) => (v >= 1e6 ? `${Math.round(v / 1e5) / 10}백만` : `${Math.round(v / 1e4)}만`),
      bars: { values: vals.map((v) => v || null), color: () => "var(--ex)", opacity: 0.85 },
      guide: avg ? { at: avg, label: "평균", dashed: true } : null,
      tip: (i) => `${ymLabel(per[i].m)} <b>${won(per[i].sum)}원</b> · ${per[i].n}건`,
    });
  }, 40);
  return sheet;
}
