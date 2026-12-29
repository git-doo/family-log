// popups.js — 조각 1 (읽기용으로 편 사본. 원본: server/popups.js)
// 이 조각의 이름들: sleep, sheetOpen, started, startPopups, SEEN, smsBusy, smsLast, waiting, startSmsWatch, smsCheck, showSmsForm, MONTH_KEY, FIRST_YM, monthPopup, hm, signHm, md, wd, pctTxt, row, openMonthSummary, errPart, ledgerPart, recCache, monthRecords, workPart, healthPart, CSS, KK_LABEL, mountKakao

// 나의 기록장 — 자동 팝업 (popups.js)
// 1) 등록한 카드·은행 문자가 새로 들어오면 가계부 입력 창을 바로 띄워요 (앱을 보고 있을 때)
// 2) 새 달이 되면 지난달 요약(가계부·근무·헬스)을 한 번 띄워요
import {
  api,
  send,
  store,
  can,
  storageGet,
  storageSet,
  toast,
  openSheet,
  closeSheet,
  esc,
  won,
  pad2,
  todayStr,
  daysInMonth,
  addMonthsYm,
  holidaysForYear,
  injectStyle,
  weekday,
} from "./core.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sheetOpen = () => document.body.classList.contains("sheet-open");
let started = false;

export function startPopups() {
  if (started) return;
  started = true;
  // 카톡 연결에서 돌아왔을 때 / 카톡 메시지의 '앱에서 보기'로 들어왔을 때
  try {
    const qs = new URLSearchParams(location.search);
    const k = qs.get("kakao");
    const msg = qs.get("msg") || "";
    const sum = qs.get("sum") || "";
    if (k || sum) history.replaceState(history.state, "", location.pathname);
    if (k === "ok")
      toast(`💬 카톡을 연결했어요. 매달 1일 아침 8시에 지난달 요약을 보내요.${msg ? ` (${msg})` : ""}`, { ms: 6000 });
    else if (k)
      toast(`카톡 연결 실패: ${msg || "다시 해 주세요"}`, {
        sticky: true,
        action: { label: "닫기", onClick: () => {} },
      });
    if (/^\d{4}-\d{2}$/.test(sum)) {
      if (storageGet(MONTH_KEY, "") < sum) storageSet(MONTH_KEY, sum);
      setTimeout(() => openMonthSummary(sum), 1200);
    }
  } catch {
    /* 주소 읽기 실패는 넘어가요 */
  }
  if (can("ledger")) startSmsWatch();
  setTimeout(() => monthPopup().catch(() => {}), 2500);
}

/* ================= 1) 문자 → 가계부 입력 창 ================= */
const SEEN = "smsPopSeen"; // 이 기기에서 이미 띄운 문자 번호(가장 큰 것)
let smsBusy = false;
let smsLast = 0;
let waiting = false; // 다른 창이 닫히길 기다리는 중

function startSmsWatch() {
  const tick = () => smsCheck().catch(() => {});
  setTimeout(tick, 4000);
  setInterval(tick, 60 * 1000); // 화면을 보고 있을 때만 1분마다 (서버 읽기 몇 줄)
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) setTimeout(tick, 800); // 앱으로 돌아오면 바로 확인
  });
}

async function smsCheck() {
  if (smsBusy || document.hidden || storageGet("smsPop", "on") === "off") return;
  if (Date.now() - smsLast < 20 * 1000) return;
  smsLast = Date.now();
  smsBusy = true;
  try {
    const seen = Number(storageGet(SEEN, 0)) || 0;
    const rows = await api(`/sms/new?after=${seen}`);
    if (!Array.isArray(rows) || !rows.length) return;
    // 다른 창을 쓰는 중이면 방해하지 않고, 닫힌 뒤 다음 확인 때 띄워요
    if (sheetOpen()) {
      if (!waiting) {
        waiting = true;
        toast(`📩 새 문자 ${rows.length}건 — 지금 창을 닫으면 입력 창을 띄워요`, { ms: 3500 });
        (async () => {
          while (sheetOpen()) await sleep(1500);
          await sleep(700);
          waiting = false;
          smsLast = 0;
          smsCheck().catch(() => {});
        })();
      }
      return;
    }
    const ledger = await import("./ledger.js");
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      storageSet(SEEN, Math.max(Number(storageGet(SEEN, 0)) || 0, r.id));
      try {
        await ledger.askCards([r]); // 처음 보는 카드 번호면 어느 카드인지 한 번 물어봐요
      } catch (err) {
        toast(err.message);
      }
      await showSmsForm(ledger, r, i, rows.length);
      await sleep(550); // 창이 완전히 닫힌 뒤 다음 창
    }
  } finally {
    smsBusy = false;
  }
}

function showSmsForm(ledger, r, i, n) {
  injectStyle("popups-css", CSS);
  return new Promise((resolve) => {
    const card = r.kind === "승인" || r.kind === "취소";
    const when = String(r.tx_at || "")
      .slice(5)
      .replace("-", "/");
    const banner = `<div class="sp-bar">
      <div class="sp-t"><b>📩 새 문자${n > 1 ? ` ${i + 1}/${n}` : ""}</b><span>${esc(card ? `${r.bank === "삼성카드" ? `삼성${r.account}` : r.bank || "카드"} ${r.kind}` : `${r.bank || "은행"} ${r.kind}`)} · ${won(r.amount)}원 · ${esc(when)}</span></div>
      <div class="sp-b"><button type="button" class="btn sm" data-sp="later">나중에</button><button type="button" class="btn sm" data-sp="ignore">기록 안 함</button></div>
    </div>`;
    const sheet = ledger.openMoneyForm({ date: String(r.tx_at).slice(0, 10), sms: r, banner, onClose: resolve });
    sheet.body.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-sp]");
      if (!b) return;
      e.preventDefault();
      if (b.dataset.sp === "ignore") {
        try {
          await api(`/sms/${r.id}`, send("PUT", { status: "ignored" }));
          toast("기록하지 않는 문자로 넘겼어요");
        } catch (err) {
          toast(err.message);
        }
      } else toast("📩 문자로 받은 내역에 남겨 뒀어요", { ms: 2000 });
      closeSheet(sheet);
    });
  });
}

/* ================= 2) 지난달 요약 ================= */
const MONTH_KEY = "monthSumShown";
const FIRST_YM = "2026-10"; // 이 달부터 요약을 띄워요

async function monthPopup() {
  if (!(can("ledger") || can("health") || (store.me && store.me.admin))) return;
  const prev = addMonthsYm(todayStr().slice(0, 7), -1);
  if (prev < FIRST_YM || storageGet(MONTH_KEY, "") >= prev) return;
  // 설치한 달보다 앞선 달은 기록이 없으니 띄우지 않아요
  const since =
    (store.members || [])
      .map((m) => String(m.created_at || "").slice(0, 7))
      .filter(Boolean)
      .sort()[0] || "";
  if (since && prev < since) return;
  for (let k = 0; k < 20 && sheetOpen(); k++) await sleep(3000); // 다른 창이 닫힐 때까지 잠깐 기다려요
  if (sheetOpen()) return;
  storageSet(MONTH_KEY, prev);
  openMonthSummary(prev);
}

const hm = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}:${pad2(m % 60)}`;
};
const signHm = (min) => `${min < 0 ? "−" : "+"}${hm(Math.abs(min))}`;
const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
const wd = (s) => "일월화수목금토"[weekday(s)];
const pctTxt = (now, before) => {
  if (!before) return "";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "지난달과 같아요" : `지난달보다 ${Math.abs(p)}% ${p > 0 ? "많아요" : "적어요"}`;
};
const row = (label, value, sub = "", cls = "") =>
  `<div class="sp-row ${cls}"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;

export function openMonthSummary(ym) {
  injectStyle("popups-css", CSS);
  const box = document.createElement("div");
  box.className = "sp-month";
  const sheet = openSheet({ title: "", body: box, className: "sheet-wide" });
  const draw = async () => {
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    sheet.setTitle(`📅 ${y}년 ${m}월 요약`);
    const isLast = ym >= addMonthsYm(todayStr().slice(0, 7), -1);
    box.innerHTML = `<div class="sp-nav"><button type="button" class="btn sm" data-mm="-1">‹ ${Number(addMonthsYm(ym, -1).slice(5))}월</button><span>${ym === todayStr().slice(0, 7) ? "이번 달 (진행 중)" : `${m}월 한 달`}</span><button type="button" class="btn sm" data-mm="1"${ym >= todayStr().slice(0, 7) ? " disabled" : ""}>${Number(addMonthsYm(ym, 1).slice(5))}월 ›</button></div>
      <div class="sp-secs"><p class="hint">불러오는 중이에요…</p></div>`;
    const secs = box.querySelector(".sp-secs");
    const parts = await Promise.all([
      can("ledger") ? ledgerPart(y, m).catch((e) => errPart("💰 가계부", e)) : "",
      store.me && store.me.admin ? workPart(y, m).catch((e) => errPart("🏢 근무", e)) : "",
      can("health") ? healthPart(y, m).catch((e) => errPart("❤️ 헬스", e)) : "",
    ]);
    secs.innerHTML = parts.join("") || '<p class="hint">볼 수 있는 기록이 없어요.</p>';
    if (isLast)
      secs.insertAdjacentHTML(
        "beforeend",
        "<p class=\"hint sp-foot\">📊 가계부 분석 화면의 '📅 월간 요약'에서 언제든 다시 볼 수 있어요.</p>",
      );
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mm]");
    if (!b || b.disabled) return;
    ym = addMonthsYm(ym, Number(b.dataset.mm));
    draw();
  });
  draw();
  return sheet;
}

const errPart = (title, e) =>
  `<section class="sp-sec"><h4>${title}</h4><p class="hint">${esc(e && e.message ? e.message : String(e))}</p></section>`;

/* ----- 가계부 (계산은 monthsum.js — 카톡 요약과 같은 숫자) ----- */
async function ledgerPart(y, m) {
  const { ledgerMonth, ledgerRange } = await import("./monthsum.js");
  const r = ledgerRange(store.settings, y, m);
  const rows = await api(`/ledger?from=${r.from}&to=${r.to}`);
  const L = ledgerMonth(rows, { accounts: store.accounts, settings: store.settings }, y, m);
  const maxCat = L.top.length ? L.top[0].amount : 1;
  return `<section class="sp-sec"><h4>💰 가계부</h4>
    ${row("통장 지출", `<span class="amt-out">${won(L.bankOut)}원</span>`, `카드값 ${won(L.bankCard)} · 계좌 ${won(L.bankOut - L.bankCard)}`)}
    ${row("통장 입금", `<span class="amt-in">${won(L.bankIn)}원</span>`)}
    ${row("합계", `<span class="${L.net < 0 ? "amt-out" : "amt-in"}">${L.net < 0 ? "−" : "+"}${won(Math.abs(L.net))}원</span>`, "", "tot")}
    ${row("실제로 쓴 돈", `${won(L.spent)}원`, `카드 사용 + 계좌 지출(카드값 빼고) · ${pctTxt(L.spent, L.spentPrev) || "지난달 기록 없음"}`)}
    ${
      L.top.length
        ? `<div class="sp-cats">${L.top
            .map((c) => {
              const d = c.amount - c.prev;
              return `<div class="sp-cat"><span class="n">${esc(c.cat)}</span><span class="bar"><i style="width:${Math.max(4, Math.round((c.amount / maxCat) * 100))}%"></i></span><b>${won(c.amount)}</b><small>${c.prev ? `${d >= 0 ? "▲" : "▼"}${won(Math.abs(d))}` : "새로"}</small></div>`;
            })
            .join("")}</div>`
        : ""
    }
    ${L.big ? row("가장 큰 지출", `${won(L.big.amount)}원`, `${md(L.big.date)} ${esc(L.big.title)}`) : ""}
    ${L.hasSplit ? row(`삼성카드 정산 <small>${md(L.card.from)}~${md(L.card.to)}</small>`, `${won(L.company + L.personal)}원`, `개인 ${won(L.personal)} · 회사 ${won(L.company)} · 정산 받은 돈 ${won(L.settle)} (${L.settle - L.company >= 0 ? "+" : "−"}${won(Math.abs(L.settle - L.company))})`) : ""}
  </section>`;
}

/* ----- 근무·헬스: /records 한 달 (지난달은 서버에 저장된 계산이라 가벼워요) ----- */
const recCache = new Map();
function monthRecords(y, m) {
  const ym = `${y}-${pad2(m)}`;
  if (!recCache.has(ym))
    recCache.set(
      ym,
      (async () => {
        const from = `${ym}-01`;
        const last = `${ym}-${pad2(daysInMonth(y, m))}`;
        const today = todayStr();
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
        return { days, cfg, months, today };
      })().catch((e) => {
        recCache.delete(ym);
        throw e;
      }),
    );
  return recCache.get(ym);
}

async function workPart(y, m) {
  const [{ days, cfg, months, today }, { workMonth }, hol] = await Promise.all([
    monthRecords(y, m),
    import("./monthsum.js"),
    holidaysForYear(y),
  ]);
  const W = workMonth({ y, m, days, cfg, months, holidays: hol.map, today });
  if (!W) return "";
  if (!W.total)
    return `<section class="sp-sec"><h4>🏢 근무</h4><p class="hint">이 달은 근무 기록이 없어요.</p></section>`;
  const co = W.company;
  return `<section class="sp-sec"><h4>🏢 근무 <small>${W.workDays}일 일함</small></h4>
    ${row("월 최대 근무", `${hm(W.total)} <small>/ ${hm(W.max)}</small>`, `${W.avail >= 0 ? `${hm(W.avail)} 남음` : `${hm(-W.avail)} 넘음`}${W.maxDay ? ` · 가장 길게 일한 날 ${md(W.maxDay.date)}(${wd(W.maxDay.date)}) ${hm(W.maxDay.work)}` : ""}`)}
    ${row("평일 근무", hm(W.weekdayWork), `필수 ${hm(W.required)} 대비 ${signHm(W.weekdayWork - W.required)}`)}
    ${row("초과근무 합계", hm(W.otSum), "평일 초과 + 주말·휴일 근무 (심야는 겹치는 시간이라 따로)", "tot")}
    <div class="sp-sub">
      ${row("· 평일 초과", hm(W.weekdayOT), `평일 근무 − 필수 · 수당은 초과기준 ${hm(W.threshold)} 뺀 ${W.otHours}시간 × 시급 × 1.5`)}
      ${row("· 주말·휴일 근무", hm(W.holidayWork), `${W.holHours}시간 × 시급 × 1.5${W.holidayExtra ? ` + 8시간 넘은 ${W.holExHours}시간 × 0.5` : ""}`)}
      ${row("· 심야 (밤 10시~아침 6시)", hm(W.night), W.night ? `${W.nightHours}시간 × 시급 × 0.5` : "")}
    </div>
    ${row("초과수당 (예상)", `<span class="amt-in">${won(Math.round(W.pay))}원</span>`, `평일초과 ${won(W.payOT)} · 휴일 ${won(W.payHoliday)} · 심야 ${won(W.payNight)} · 시급 ${won(W.wage)}원 (시간은 0.1시간 올림, 수당은 10원 올림)`, "tot")}
    ${co && (co.ot_pay != null || co.ot_h != null) ? row("회사 기록 (엑셀)", co.ot_pay != null ? `${won(co.ot_pay)}원` : "–", `오티비 ${co.ot_h ?? "–"}시간`) : ""}
  </section>`;
}

async function healthPart(y, m) {
  const [{ days }, { healthMonth }] = await Promise.all([monthRecords(y, m), import("./monthsum.js")]);
  const H = healthMonth(days);
  if (!H) return `<section class="sp-sec"><h4>❤️ 헬스</h4><p class="hint">이 달은 헬스 기록이 없어요.</p></section>`;
  const a = H.weightFirst;
  const b = H.weightLast;
  return `<section class="sp-sec"><h4>❤️ 헬스</h4>
    ${H.stepDays ? row("걸음 (하루 평균)", `${won(H.stepsAvg)}걸음`, `한 달 ${won(H.stepsTotal)}걸음 · 가장 많이 걸은 날 ${md(H.stepsBest.date)} ${won(H.stepsBest.steps)}걸음 · 1만 걸음 넘은 날 ${H.steps10k}일`) : ""}
    ${H.sleepDays ? row("수면 (하루 평균)", hm(H.sleepAvg), `${H.sleepDays}일 기록 · 6시간 못 잔 날 ${H.sleepShort}일`) : ""}
    ${H.hrAvg ? row("심박 (평균)", `${H.hrAvg}회/분`) : ""}
    ${b ? row("체중", `${b.w}kg`, a && a !== b ? `${md(a.date)} ${a.w}kg → ${md(b.date)} (${b.w - a.w >= 0 ? "+" : ""}${(b.w - a.w).toFixed(1)}kg)` : "") : ""}
  </section>`;
}

const CSS = `
.sp-bar{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--jade-tint);border-radius:12px;padding:8px 10px;margin:0 0 10px}
.sp-t{display:grid;gap:1px;min-width:0}
.sp-t b{font-size:14px}
.sp-t span{font-size:12.5px;color:var(--ink-2)}
.sp-b{display:flex;gap:6px}
.sp-b .btn{min-height:36px;font-size:13px}
.sp-month{display:grid;gap:10px}
.sp-nav{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sp-nav span{font-size:13px;color:var(--ink-2);font-weight:600}
.sp-secs{display:grid;gap:10px}
.sp-sec{border:1px solid var(--rule);border-radius:14px;background:var(--sheet);padding:10px 12px}
.sp-sec h4{margin:0 0 4px;font-size:15.5px}
.sp-sec h4 small{font-weight:500;color:var(--ink-3);font-size:12.5px;margin-left:4px}
.sp-row{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:10px;padding:7px 0;border-top:1px solid var(--rule);align-items:baseline}
.sp-sec h4+.sp-row{border-top:0}
.sp-row>span{font-size:13px;color:var(--ink-2);font-weight:600}
.sp-row>b{font-family:var(--font-num);font-size:19px;font-weight:600;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.sp-row>b small{font-size:13px;color:var(--ink-3);font-weight:500}
.sp-row>small{grid-column:1/-1;font-size:11.5px;color:var(--ink-3);line-height:1.4}
.sp-row.tot{border-top:2px solid var(--ink)}
.sp-sub{padding-left:6px}
.sp-sub .sp-row>b{font-size:16px}
.sp-sub .sp-row>span{font-weight:500}
.sp-cats{display:grid;gap:4px;padding:2px 0 8px}
.sp-cat{display:grid;grid-template-columns:4.5em minmax(0,1fr) auto 4.8em;gap:6px;align-items:center;font-size:12.5px}
.sp-cat .n{color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-cat .bar{height:8px;background:var(--paper);border-radius:4px;overflow:hidden}
.sp-cat .bar i{display:block;height:100%;background:var(--out);border-radius:4px}
.sp-cat b{font-variant-numeric:tabular-nums;font-weight:600;text-align:right}
.sp-cat small{color:var(--ink-3);text-align:right;font-size:11px}
.sp-foot{text-align:center}
.kk-ok{margin:0 0 8px;font-size:14px}
.kk-err{margin:0 0 8px;font-size:13px;color:var(--danger-ink)}
.kk-btns{display:flex;flex-wrap:wrap;gap:6px}
.kk-kinds{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;margin:0 0 10px;font-size:14px}.kk-kinds>span{color:var(--ink-3);font-size:13px;width:100%}.kk-kinds label{display:flex;gap:4px;align-items:center}
.kk-admin{margin-top:10px;font-size:13px}
.kk-admin summary{cursor:pointer;color:var(--ink-2);font-weight:600;padding:4px 0}
.kk-copy{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px;align-items:center;margin:6px 0}
.kk-copy span{color:var(--ink-2);font-size:12.5px}
.kk-copy code{font-size:12px;background:var(--paper);border:1px solid var(--rule);border-radius:8px;padding:5px 7px;overflow-wrap:anywhere}
.kk-line{margin:6px 0;color:var(--ink-2)}
.kk-sec{display:flex;gap:6px}
.kk-sec input{flex:1;min-width:0;border:1px solid var(--rule);border-radius:10px;padding:6px 8px;font:inherit;background:var(--paper);color:var(--ink)}
`;

/* ================= ⚙ 설정: 카톡 월간 요약 ================= */
const KK_LABEL = { ledger: "💰 가계부 요약", work: "🏢 근무 요약", health: "❤️ 헬스 요약", coupon: "🎟 쿠폰 만료 알림" };
export async function mountKakao(box) {
  injectStyle("popups-css", CSS);
  const draw = async () => {
    let k;
    try {
      k = await api("/kakao");
    } catch (err) {
      box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
      return;
    }
    const today = todayStr();
    const prevYm = addMonthsYm(today.slice(0, 7), -1);
    const nextYm = k.sent_ym >= prevYm ? today.slice(0, 7) : prevYm; // 다음에 보낼 달
    const sendDay =
      k.sent_ym >= prevYm
        ? `${Number(addMonthsYm(today.slice(0, 7), 1).slice(5))}월 1일`
        : Number(today.slice(8)) <= 3
          ? "내일"
          : "다음 달 1일";
    const admin = store.me && store.me.admin;
    const copyRow = (label, v) =>
      `<div class="kk-copy"><span>${label}</span><code>${esc(v)}</code><button type="button" class="btn sm" data-kk-copy="${esc(v)}">복사</button></div>`;
    box.innerHTML = `
      ${
        k.connected
          ? `<p class="kk-ok">✅ 내 카톡에 연결됨 · <b>${sendDay} 아침 8시</b>에 ${Number(nextYm.slice(5))}월 요약을 보내요</p>
           <div class="kk-kinds"><span>받을 것</span>${(k.can || []).map((x) => `<label><input type="checkbox" data-kk-kind="${x}"${(k.kinds || []).includes(x) ? " checked" : ""}> ${KK_LABEL[x]}</label>`).join("")}</div>
           ${k.last_error ? `<p class="kk-err">⚠️ 지난번 보내기 실패: ${esc(k.last_error)}</p>` : ""}
           <div class="kk-btns"><button type="button" class="btn sm" data-kk="test">지금 보내 보기 (${Number(prevYm.slice(5))}월 요약)</button><button type="button" class="btn sm" data-kk="cptest">쿠폰 알림 시험</button><button type="button" class="btn sm" data-kk="start">다시 연결</button><button type="button" class="btn sm danger" data-kk="off">연결 끊기</button></div>`
          : `<p class="hint">카카오 로그인으로 한 번 연결하면, 쿠폰 만료 30·14·7·3·1일 전 알림과 매달 1일 아침 8시에 지난달 요약(가계부·근무·헬스 중 내가 볼 수 있는 것)을 내 카톡 <b>'나와의 채팅'</b>으로 보내요. 가족도 각자 자기 폰에서 연결하면 자기 카톡으로 받아요.</p>
           <div class="kk-btns"><button type="button" class="btn primary" data-kk="start">💬 카톡 연결하기</button></div>`
      }
      ${
        admin
          ? `<details class="kk-admin"${k.cron && k.cron.ok ? "" : " open"}><summary>카카오 개발자 콘솔에 넣을 값 · 서버 설정</summary>
            ${copyRow("Redirect URI", k.redirect)}
            ${copyRow("사이트 도메인", k.site)}
            <p class="kk-line">${k.cron && k.cron.ok ? "✅ 아침 8시 예약 실행 켜짐" : `❌ 아침 8시 예약 실행 꺼짐${k.cron && k.cron.msg ? ` (${esc(k.cron.msg)})` : ""} <button type="button" class="btn sm" data-kk="cron">켜기</button>`}</p>
            <p class="kk-line">Client Secret: ${k.secret ? "✅ 넣음" : "없음 (콘솔에서 '사용 안 함'이면 비워 두면 돼요)"}</p>
            <div class="kk-sec"><input type="password" name="kk-secret" placeholder="Client Secret 코드 붙여넣기" autocomplete="off"><button type="button" class="btn sm" data-kk="secret">저장</button></div>
          </details>`
          : ""
      }`;
  };
  box.addEventListener("change", async (e) => {
    if (!e.target.matches("[data-kk-kind]")) return;
    const kinds = [...box.querySelectorAll("[data-kk-kind]:checked")].map((x) => x.dataset.kkKind);
    try {
      await api("/kakao/kinds", send("PUT", { kinds }));
      toast(kinds.length ? "저장했어요" : "아무것도 안 받도록 저장했어요", { ms: 1500 });
    } catch (err) {
      toast(err.message);
      e.target.checked = !e.target.checked;
    }
  });
  box.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-kk-copy]");
    if (c) {
      try {
        await navigator.clipboard.writeText(c.dataset.kkCopy);
        toast("복사했어요", { ms: 1500 });
      } catch {
        toast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
      }
      return;
    }
    const b = e.target.closest("[data-kk]");
    if (!b) return;
    const act = b.dataset.kk;
    if (act === "start") {
      location.href = "/api/kakao/start";
      return;
    }
    b.disabled = true;
    try {
      if (act === "test") {
        const r = await api("/kakao/test", send("POST", {}));
        toast(
          r.sent
            ? `카톡으로 ${Number(r.ym.slice(5))}월 요약 ${r.sent}통을 보냈어요. '나와의 채팅'을 확인해 보세요.`
            : "받을 요약이 체크돼 있지 않아요.",
          { ms: 5000 },
        );
      } else if (act === "cptest") {
        const r = await api("/kakao/coupon-test", send("POST", {}));
        toast(
          r.coupons
            ? `오늘 기준 만료 30·14·7·3·1일 전 쿠폰 ${r.coupons}장을 카톡으로 보냈어요.`
            : "오늘은 만료 30·14·7·3·1일 전인 쿠폰이 없어요. (매일 아침 8시에 확인해요)",
          { ms: 5000 },
        );
      } else if (act === "off") {
        await api("/kakao", { method: "DELETE" });
        toast("카톡 연결을 끊었어요");
      } else if (act === "cron") {
        await api("/kakao/cron", send("POST", {}));
        toast("아침 8시 예약 실행을 켰어요");
      } else if (act === "secret") {
        await api("/kakao/secret", send("PUT", { secret: box.querySelector('[name="kk-secret"]').value }));
        toast("저장했어요");
      }
      await draw();
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: "닫기", onClick: () => {} } });
    } finally {
      b.disabled = false;
    }
  });
  await draw();
}
