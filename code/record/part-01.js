// record.js — 조각 1 (읽기용으로 편 사본. 원본: server/record.js)
// 이 조각의 이름들: STEP_GOAL, stepsOf, stepsAverage, H, hReady, R, CSS, toLocal, fromLocal, parseHM, monthDates, loadHolidays, isHoliday, areaText, mountRecord, weekHtml, fetchRange, loadMonth, loadYear, render, monthWorkStat, prevYm, ymKey, lastDoneYm, avgOf, workAverages, openWorkAvg, periodDates, renderAverages, onClick, setupSwipe, pressed, setupLongPress, toggleSel, showSelBar, endSelect, selAction, addDay, bulkForm, openRaw, openRawSteps

// 나의 기록장 — 기록 (record.js): 수면시간 · 근무시간 달력 (동선 권한이 있는 사람만)
// 왼쪽 수면시간(길수록 초록), 오른쪽 근무시간(짧을수록 초록).
// 날짜를 누르면 '근태'(1~8시간 + 내용), '제외시간'(그날 근무에서 더 뺄 시간)과 시각 고치기를 할 수 있어요.
// 근무지는 지도에 테두리를 그려서 정해요(여러 곳 가능). 계산식은 reccalc.js에 있어요.
import {
  $,
  $$,
  esc,
  api,
  send,
  injectStyle,
  can,
  toast,
  openSheet,
  closeSheet,
  busy,
  pad2,
  won,
  WEEK,
  parseYmd,
  todayStr,
  addDays,
  holidaysForYear,
  weekday,
  ICON,
  store,
  feat,
} from "./core.js";
import {
  monthCalc,
  monthLimits,
  sleepMin,
  sleepColor,
  workColor,
  hhmm,
  clock,
  workDay,
  sleepAverage,
} from "./reccalc.js";
import { loadLeaflet } from "./map.js";
import { openStats } from "./recstats.js";
import { workSummary, openWorkStats } from "./workstats.js";

export const STEP_GOAL = 8000; // 하루 걸음 목표
const stepsOf = (r) => (r && Number.isFinite(r.steps) ? r.steps : null);
const stepsAverage = (dates, get) => {
  let sum = 0;
  let n = 0;
  for (const d of dates) {
    const v = stepsOf(get(d));
    if (v != null) {
      sum += v;
      n += 1;
    }
  }
  return n ? { avg: sum / n, n } : { avg: null, n: 0 };
};

// 달력마다 따로 넘기는 연·월: sleep = Health, work = 근무
const H = () => (R.who ? R.other : R.days); // 지금 Health 달력에 보이는 사람의 자료
const hReady = () => (R.who ? R.otherReady : R.yearReady);
const R = {
  who: "",
  other: new Map(),
  otherReady: false,
  box: null,
  cal: { sleep: { y: 0, m: 0 }, work: { y: 0, m: 0 } },
  days: new Map(),
  cfg: { wage: 0, threshold: 14, areas: [], in_min: 3, out_min: 3 },
  today: "",
  hol: new Map(),
  holYears: new Set(),
  yearReady: false,
  sel: null,
};

const CSS = `
.rec{margin-top:28px;padding:14px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet)}
.rec-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.rec-head .side-title{margin:0}
.rec-head small{font-size:12px;color:var(--ink-3);font-weight:400}
.rec-who{width:auto !important;max-width:140px;display:inline-block;margin-left:6px;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:999px;min-height:30px;padding:0 8px;font:inherit;font-size:13px;font-weight:600;vertical-align:middle}
.rec-day small.deep{color:var(--ink-2)}
.rec-cal.other .rec-days{outline:2px dashed var(--rule-strong);outline-offset:4px;border-radius:8px}
.rec-stats{appearance:none;margin-left:6px;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:999px;min-height:30px;padding:0 11px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;vertical-align:middle}
.rec-top2{min-height:34px;margin-top:-2px}
.rec-avg b.ok,.rec-day small.steps.ok{color:var(--jade)}
.rec-avg b.low,.rec-day small.steps.low{color:var(--sun)}
.rec-day small.steps{font-weight:700}
.rec-nav{display:flex;align-items:center;gap:4px}
.rec-nav button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;min-height:34px;padding:0 10px;font:inherit;font-size:14px;cursor:pointer}
.rec-nav b{min-width:96px;text-align:center;font-size:15px}
.rec-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-top:28px;align-items:start}
.rec-grid > .rec{margin-top:0}
@media (min-width:720px){.rec-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.rec-grid.solo{grid-template-columns:minmax(0,1fr)}}
.rec-cal{min-width:0}
.rec-top{display:flex;align-items:flex-start;gap:8px;margin-bottom:6px;min-height:40px}
.rec-name{font-size:16px;white-space:nowrap;padding-top:6px}
.rec-avg{display:flex;flex-wrap:wrap;align-items:center;gap:4px;flex:1;min-width:0}
.rec-lbl{font-size:11.5px;color:var(--ink-3);margin-right:4px;white-space:nowrap}
.rec-avg button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:30px;padding:0 9px;font:inherit;font-size:12px;cursor:pointer}
.rec-avg button b{color:var(--ink);font-weight:700}
.rec-sum{flex:1;min-width:0;display:grid;gap:2px;font-size:12px;color:var(--ink-2);line-height:1.45}
.rec-gear{flex:none}
.rec-req{margin:0 0 6px;font-size:11.5px;color:var(--ink-3);line-height:1.5}
.rec-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));font-size:11px;color:var(--ink-3);text-align:center;margin-bottom:2px}
.rec-week .red{color:var(--warn)}
.rec-week .blue{color:var(--sat)}
.rec-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px}
.rec-day.edited{position:relative}
.rec-day.edited::after{content:'✎';position:absolute;top:2px;right:3px;font-size:10px;line-height:1;color:var(--violet);font-weight:700}
.rec-day.punched{position:relative}
.rec-day.punched::before{content:'🔊';position:absolute;bottom:2px;right:2px;font-size:9px;line-height:1}
.rec-day{appearance:none;border:1px solid var(--rule);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;min-height:66px;padding:3px 3px 4px;text-align:left;display:flex;flex-direction:column;gap:1px;cursor:pointer;min-width:0;overflow:hidden}
.rec-day:disabled{opacity:.45;cursor:default}
.rec-day .rd{font-size:11px;color:var(--ink-3)}
.rec-day .rd.red{color:var(--warn)}
.rec-day .rd.blue{color:var(--sat)}
.rec-day b{font-size:12.5px;font-variant-numeric:tabular-nums}
.rec-day small{font-size:9.5px;line-height:1.25;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.rec-day small.pay{color:var(--jade);font-weight:700}.rec-day small.pay.over{color:var(--danger,#c0392b)}
.rec-day small.off{color:var(--violet);font-weight:700}
.rec-day.today{outline:2px solid var(--ink);outline-offset:-2px}
.rec-blank{min-height:66px}
@media (max-width:520px){.rec-days{gap:1px}.rec-day{padding:2px 2px 3px;border-radius:6px}.rec-day b{font-size:11px}.rec-day small{font-size:8.5px;letter-spacing:-.3px;white-space:normal;overflow:visible}}
.rec-note{margin:10px 2px 0;font-size:11.5px;color:var(--ink-3);line-height:1.5}
.rec-form h3{margin:14px 0 6px;font-size:15px}
.rec-form h3:first-child{margin-top:0}
.rec-form label{display:grid;gap:4px;font-size:13px;color:var(--ink-2);margin-bottom:8px}
.rec-form input,.rec-form select{font:inherit;font-size:15px;padding:8px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);width:100%;box-sizing:border-box}
.rec-form .row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.rec-form .to-wrap{display:grid;gap:4px;font-size:13px;color:var(--ink-2);margin-bottom:8px;min-width:0}
.rec-form .row2 > *,.rec-form .row2 input{min-width:0}
.rec-form .to-head{display:flex;align-items:center;flex-wrap:wrap;gap:2px 10px;min-width:0}
.rec-form .to-head > span{margin-right:auto}
.rec-form .to-opts{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:6px}
.rec-form .ref{display:block;margin-top:3px;font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rec-form .ref:empty{display:none}
.rec-form label.to-chk{display:inline-flex;align-items:center;gap:4px;margin:0;font-size:12px;font-weight:700;color:var(--violet);white-space:nowrap}
.rec-form label.to-chk input{width:16px;height:16px;min-height:0;padding:0;margin:0;accent-color:var(--violet)}
.rec-form .row-leave{display:grid;grid-template-columns:110px 1fr;gap:8px}
.rec-form .auto{margin:0 0 6px;font-size:12px;color:var(--ink-3);line-height:1.5}
.rec-form .calc{margin:4px 0 0;font-size:13px;line-height:1.6;background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:8px 10px}
.rec-form .acts{display:flex;justify-content:space-between;gap:8px;margin-top:14px;flex-wrap:wrap}
.rec-form .err{color:var(--warn);font-size:13px;margin:6px 0 0}
.rec-form .co-row{display:flex;gap:6px;margin-bottom:8px}
.rec-form .co-row input{flex:1;min-width:0}
.rec-form .co-list{display:grid;gap:4px;margin-bottom:8px}
.rec-form .co-pick{appearance:none;text-align:left;border:1px solid var(--rule);background:var(--paper);border-radius:10px;padding:7px 10px;font:inherit;font-size:13px;color:var(--ink);cursor:pointer}
.rec-tabs{display:flex;gap:6px;margin-bottom:10px}
.rec-tabs button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:12px;min-height:42px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.rec-tabs button[aria-pressed="true"]{background:var(--violet);color:var(--paper);border-color:var(--violet)}
.rec-panel{border:1px solid var(--rule);border-radius:12px;padding:10px 10px 4px;margin-bottom:10px;background:var(--paper)}
.rec-areas{display:grid;gap:6px;margin-bottom:8px}
.rec-area{display:flex;align-items:center;gap:8px;border:1px solid var(--rule);border-radius:10px;padding:8px 10px;background:var(--paper);font-size:13.5px}
.rec-area span{flex:1;min-width:0}
.rec-area small{color:var(--ink-3)}
.rec-area button{appearance:none;border:1px solid var(--rule);background:var(--sheet);border-radius:8px;min-height:32px;padding:0 9px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--ink)}
.rec-amap{height:360px;border-radius:12px;overflow:hidden;border:1px solid var(--rule);margin-bottom:6px;background:var(--paper);position:relative;z-index:0;isolation:isolate}
.rec-formula{font-size:12.5px;line-height:1.7;color:var(--ink-2);background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:10px 12px;margin-top:6px}
.rec-formula b{color:var(--ink)}
.rec-btn{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:40px;padding:0 14px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.rec-btn.primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rec-raw{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.rec-raw th,.rec-raw td{padding:6px 4px;border-bottom:1px solid var(--rule);text-align:left}
.rec-form .row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.rec-ch{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.rec-ch .rec-name{font-size:17px;padding:0;margin-right:2px}
.rec-ch .rec-nav{margin-left:auto}
.rec-ch .rec-nav b{min-width:84px;font-size:14px}
.rec-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-bottom:6px}
.rec-kpi div{border:1px solid var(--rule);border-radius:10px;background:var(--paper);padding:5px 6px;min-width:0}
.rec-kpi span{display:block;font-size:10.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rec-kpi b{font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.rec-kpi b.neg{color:var(--sun)}
.rec-wavg{display:grid;gap:4px;margin-bottom:6px}.rec-wavg button{appearance:none;font:inherit;text-align:left;cursor:pointer;width:100%;color:inherit;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);padding:5px 8px;font-size:12px}.rec-wavg span{color:var(--ink-3);min-width:96px}.rec-wavg span small{font-size:10.5px}.rec-wavg em{font-style:normal;color:var(--ink-2)}.rec-wavg b{font-size:14px;color:var(--ink);font-variant-numeric:tabular-nums}.rec-wavg i{font-style:normal;margin-left:auto;color:var(--ink-3)}
.wavg-pick{display:flex;gap:8px}.wavg-pick label{flex:1;display:grid;gap:3px;font-size:12px;color:var(--ink-3)}.wavg-pick input{font:inherit;font-size:15px;padding:8px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);min-width:0}
.wavg-quick{display:flex;gap:6px;margin:8px 0}.wavg-quick button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 12px;font:inherit;font-size:12.5px;cursor:pointer}
.wavg-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px}.wavg-sum div{border:1px solid var(--rule);border-radius:10px;background:var(--paper);padding:6px 8px}.wavg-sum span{display:block;font-size:11px;color:var(--ink-3)}.wavg-sum b{font-size:17px;font-variant-numeric:tabular-nums}.wavg-sum p{grid-column:1/-1;margin:0;color:var(--ink-3)}
.wavg-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.wavg-tbl th{font-weight:600;color:var(--ink-3);font-size:11.5px;text-align:right;padding:4px;border-bottom:1px solid var(--rule)}.wavg-tbl td{text-align:right;padding:6px 4px;border-bottom:1px solid var(--rule)}.wavg-tbl th:first-child,.wavg-tbl td:first-child{text-align:left}.wavg-tbl tr.none td{color:var(--ink-3)}.wavg-tbl td.neg{color:var(--sun)}.wavg-tbl td small{color:var(--ink-3);font-size:10.5px}
.rec-selbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 6px;padding:6px 8px;border-radius:10px;background:var(--violet-tint);border:1px solid var(--violet);font-size:13px}
.rec-selbar span{flex:1;min-width:0;font-weight:700}
.rec-selbar button{appearance:none;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:8px;min-height:32px;padding:0 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.rec-selbar button.del{background:var(--danger-ink);border-color:var(--danger-ink);color:#fff}
.rec-day.sel{outline:2px solid var(--violet);outline-offset:-2px;background:var(--violet-tint)!important}
.rec-day small.clr{color:var(--ink-3);font-style:italic}
.rec-days.selecting .rec-day{user-select:none;-webkit-user-select:none}
.rec-day{-webkit-touch-callout:none}
.rec-raw th{font-size:12px;color:var(--ink-3);font-weight:600;position:sticky;top:0;background:var(--sheet)}
`;

// ---------- 도우미 ----------
const toLocal = (sec) => (sec == null ? "" : new Date(sec * 1000 + 9 * 3600e3).toISOString().slice(0, 16));
const fromLocal = (s) => (s ? Math.floor((Date.parse(`${s}:00Z`) - 9 * 3600e3) / 1000) : null);
// '01:30' / '130' / '90분' 같은 입력 → 분
const parseHM = (s) => {
  const t = String(s || "").trim();
  if (!t) return 0;
  const m = t.match(/^(\d{1,2})\s*:\s*(\d{1,2})$/) || t.match(/^(\d{1,2})(\d{2})$/);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  const only = t.match(/^(\d{1,4})\s*분?$/);
  return only ? Number(only[1]) : NaN;
};
const monthDates = (kind) => {
  const { y, m } = R.cal[kind];
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${y}-${pad2(m)}-${pad2(i + 1)}`);
};
// 공휴일은 해마다 한 번 불러서 합쳐 둬요
async function loadHolidays(y) {
  if (R.holYears.has(y)) return;
  try {
    const { map } = await holidaysForYear(y);
    for (const [k, v] of map) R.hol.set(k, v);
    R.holYears.add(y);
  } catch {
    /* 공휴일 없이도 계속 */
  }
}
const isHoliday = (date) => {
  const w = weekday(date);
  return w === 0 || w === 6 || R.hol.has(date);
};
const areaText = (a) => (a.circle ? `반경 ${a.circle.radius}m (예전 설정)` : `점 ${a.pts.length}개`);

// ---------- 시작 ----------
export async function mountRecord(box) {
  // Health는 헬스 권한이 있는 사람, 근무는 관리자만
  if (!can("health")) {
    box.remove();
    return;
  }
  R.admin = !!store.me.admin;
  R.work = R.admin && feat("samsung"); // 근무 달력은 '삼성전자 기능'을 켠 관리자만
  injectStyle("rec-css", CSS);
  R.box = box;
  const t = parseYmd(todayStr());
  for (const k of ["sleep", "work"]) R.cal[k] = { y: t.getFullYear(), m: t.getMonth() + 1 };
  const nav = (k) => `<div class="rec-nav" data-cal="${k}">
        <button type="button" data-m="-1" aria-label="이전 달">‹</button>
        <b class="rec-month"></b>
        <button type="button" data-m="1" aria-label="다음 달">›</button>
        <button type="button" data-m="0">이번 달</button>
      </div>`;
  box.innerHTML = `<div class="rec-grid${R.work ? "" : " solo"}">
    <div class="rec">
      <header class="rec-head"><h2 class="side-title">헬스 <small>${R.admin ? "가족은 각자 자기 것만 봐요" : "내 것만 보여요"}</small></h2></header>
      <section class="rec-cal" data-kind="sleep">
        <div class="rec-ch">${whoPickHtml()}<button type="button" class="rec-stats" data-act="rec-stats">📈 통계</button><button type="button" class="rec-stats" data-act="sh-import">📥 지난 기록</button>${nav("sleep")}</div>
        <div class="rec-top"><b class="rec-name">수면시간</b>
          <div class="rec-avg"><span class="rec-lbl">평균</span>
            <button type="button" data-avg="30">1개월 <b>–</b></button>
            <button type="button" data-avg="90">3개월 <b>–</b></button>
            <button type="button" data-avg="365">1년 <b>–</b></button>
          </div></div>
        <div class="rec-top rec-top2"><b class="rec-name">걸음수</b>
          <div class="rec-avg"><span class="rec-lbl">평균</span>
            <button type="button" data-steps="30">1개월 <b>–</b></button>
            <button type="button" data-steps="90">3개월 <b>–</b></button>
            <button type="button" data-steps="365">1년 <b>–</b></button>
          </div></div>
        <div class="rec-week">${weekHtml()}</div>
        <div class="rec-days"></div>
        <p class="rec-note">수면은 갤럭시 워치 기록이 있으면 그 시각을, 없으면 밤 10시 이후 같은 자리에 2시간 넘게 머문 시간을 써요(15분 안의 움직임은 무시). 일어난 날에 표시해요. 걸음은 삼성헬스(Health Connect) 기록이에요.${R.admin ? " 날짜를 누르면 시각을 고칠 수 있어요." : ""}</p>
      </section>
    </div>
      ${
        R.work
          ? `<div class="rec">
      <header class="rec-head"><h2 class="side-title">근무 <small>나만 보여요</small></h2></header>
      <section class="rec-cal" data-kind="work">
        <div class="rec-ch"><button type="button" class="rec-stats" data-act="work-stats">📈 통계</button><button type="button" class="rec-stats" data-act="pay">💰 급여 명세서</button>
          <button type="button" class="rec-stats" data-act="multi">☑ 여러 날</button><button type="button" class="icon-btn rec-gear" data-act="rec-settings" aria-label="근무 설정">${ICON.gear}</button>${nav("work")}</div>
        <div class="rec-wavg"></div>
        <div class="rec-kpi"></div>
        <div class="rec-selbar" hidden><span></span><button type="button" data-sel="fill">↔ 사이 날짜 모두</button><button type="button" data-sel="leave">🌴 근태 넣기</button><button type="button" data-sel="times">🕘 출퇴근 시각</button><button type="button" class="del" data-sel="clear">근무 기록 지우기</button><button type="button" data-sel="restore">자동값 되살리기</button><button type="button" data-sel="cancel">취소</button></div>
        <div class="rec-week">${weekHtml()}</div>
        <div class="rec-days"></div>
        <p class="rec-note">날짜를 누르면 근태·제외시간을 넣거나 출퇴근 시각을 고칠 수 있어요. <b>☑ 여러 날</b>을 누르거나 날짜를 <b>길게 누르면</b> 여러 날을 골라 근태·출퇴근 시각을 한꺼번에 넣거나 지울 수 있어요(근무를 안 했는데 잡힌 날).</p>
      </section>
    </div>`
          : ""
      }
  </div>`;
  box.addEventListener("click", onClick);
  const wsel = $(".rec-who", box);
  if (wsel) wsel.addEventListener("change", () => setWho(wsel.value));
  setupSwipe($('[data-kind="sleep"] .rec-days', box), "sleep");
  if (R.work) {
    setupLongPress($('[data-kind="work"] .rec-days', box));
    setupSwipe($('[data-kind="work"] .rec-days', box), "work");
  }
  await Promise.all([loadMonth("sleep"), R.work && loadMonth("work")]);
  loadYear();
}

const weekHtml = () =>
  WEEK.map((w, i) => `<span class="${i === 0 ? "red" : i === 6 ? "blue" : ""}">${w}</span>`).join("");

// ---------- 불러오기 ----------
// 서버가 한 번에 10일씩 계산하므로(무료 한도: 한 번에 DB 50번), 남은 날이 있으면 이어서 불러요.
// who: 관리자가 다른 가족 Health를 볼 때 그 사람 id (자료는 R.other에 따로 담아요. 근무 달력은 늘 내 것)
async function fetchRange(from, to, who = "") {
  for (let i = 0; i < 45; i++) {
    const r = await api(`/records?from=${from}&to=${to}${who ? `&who=${encodeURIComponent(who)}` : ""}`);
    if (who) {
      if (who !== R.who) return; // 그사이 다른 사람으로 바꿨으면 버려요
      for (const d of r.days) if (!d.pending) R.other.set(d.date, d);
      if (!r.pending) return;
      continue;
    }
    R.cfg = r.cfg || R.cfg;
    R.today = r.today || todayStr();
    if (Array.isArray(r.months)) R.months = new Map(r.months.map((x) => [x.ym, x]));
    for (const d of r.days) if (!d.pending) R.days.set(d.date, d);
    if (!r.pending) return;
  }
}

async function loadMonth(kind) {
  const { y, m } = R.cal[kind];
  $(`[data-cal="${kind}"] .rec-month`, R.box).textContent = `${y}년 ${m}월`;
  await loadHolidays(y);
  const dates = monthDates(kind);
  const today = R.today || todayStr();
  const map = kind === "sleep" ? H() : R.days;
  const futureWork = kind === "work" && R.work && dates[dates.length - 1] > today; // 앞날 근태도 받아요
  if ((dates[0] <= today && (dates.includes(today) || dates.some((d) => d <= today && !map.has(d)))) || futureWork) {
    try {
      await fetchRange(
        dates[0],
        futureWork ? dates[dates.length - 1] : dates[dates.length - 1] < today ? dates[dates.length - 1] : today,
        kind === "sleep" ? R.who : "",
      );
    } catch (err) {
      toast(err.message);
    }
  }
  render(kind);
}

async function loadYear() {
  const today = R.today || todayStr();
  await loadHolidays(Number(today.slice(0, 4)) - 1);
  try {
    await fetchRange(addDays(today, -364), today);
    R.yearReady = true;
  } catch (err) {
    console.error(err);
  }
  renderAverages();
  if (R.work && R.cal.work.y) render("work");
}

// ---------- 그리기 ----------
function render(kind) {
  if (!kind) {
    render("sleep");
    if (R.work) render("work");
    return;
  }
  const dates = monthDates(kind);
  const today = R.today || todayStr();
  const blanks = '<span class="rec-blank"></span>'.repeat(weekday(dates[0]));
  const numCls = (d) => {
    const w = weekday(d);
    return w === 0 || R.hol.has(d) ? "red" : w === 6 ? "blue" : "";
  };
  const cell = (d, inner, bg, title = "", extra = "") =>
    `<button type="button" class="rec-day${extra ? ` ${extra}` : ""}${d === today ? " today" : ""}${R.sel && R.sel.has(d) ? " sel" : ""}" data-date="${d}" ${d > today && !(kind === "work" && R.work) ? "disabled" : ""}${d > today ? ' data-future="1"' : ""} style="${bg ? `background:${bg}` : ""}"${title ? ` title="${esc(title)}"` : ""}>
      <span class="rd ${numCls(d)}">${Number(d.slice(8))}</span>${inner}</button>`;

  if (kind === "sleep") {
    // Health 달력: 수면시간 · 취침 · 기상 · 걸음
    $('[data-kind="sleep"] .rec-days', R.box).innerHTML =
      blanks +
      dates
        .map((d) => {
          const r = H().get(d);
          const min = sleepMin(r);
          const st = stepsOf(r);
          const stepLine =
            st != null
              ? `<small class="steps ${st >= STEP_GOAL ? "ok" : "low"}">👣${st >= 10000 ? `${(st / 1000).toFixed(1)}k` : won(st)}</small>`
              : "";
          // 깊은잠 비율 (워치 단계가 있을 때)
          const sg = r && r.stages;
          const sgTot = sg ? sg.deep + sg.rem + sg.light : 0;
          const deepLine = sgTot ? `<small class="deep">깊은잠 ${Math.round((sg.deep / sgTot) * 100)}%</small>` : "";
          if (min != null)
            return cell(
              d,
              `<b>${hhmm(min)}</b><small>취침 ${clock(r.sleep_start)}</small><small>기상 ${clock(r.sleep_end)}</small>${deepLine}${stepLine}`,
              sleepColor(min),
            );
          if (r && r.sleep_start != null)
            return cell(d, `<b>–</b><small>취침 ${clock(r.sleep_start)}</small><small>기상 ?</small>${stepLine}`);
          return cell(d, stepLine);
        })
        .join("");
    renderAverages();
    return;
  }

  // 근무 달력
  const { y, m } = R.cal.work;
  const sum = workSummary({ y, m, days: R.days, isHoliday, cfg: R.cfg, today, months: R.months });
  const byDate = sum.byDate;
  // 그날까지 누적 근무가 한 달 최대 근무시간의 몇 %인지
  let accWork = 0;
  const accPct = new Map();
  for (const d of dates) {
    const c = byDate.get(d);
    if (c) accWork += c.work;
    accPct.set(d, sum.max > 0 ? (accWork / sum.max) * 100 : null);
  }
  $('[data-kind="work"] .rec-days', R.box).innerHTML =
    blanks +
    dates
      .map((d) => {
        const r = R.days.get(d) || {};
        const leave = Number(r.leave_h) || 0;
        const leaveLine = leave
          ? `<small class="off">근태 ${leave >= 8 ? "1일" : `${leave}h`}${r.leave_note ? ` ${esc(r.leave_note)}` : ""}</small>`
          : "";
        const c = byDate.get(d);
        // 손으로 고친 값(✎)과 볼륨키로 찍은 값(🔊)을 구분해서 표시해요
        const isEdited = r.in_src ? r.in_src === "manual" || r.out_src === "manual" : r.work_src === "manual";
        const isPunch = r.in_src === "punch" || r.out_src === "punch";
        const mark = [isEdited ? "edited" : "", isPunch ? "punched" : ""].filter(Boolean).join(" ");
        if (!c) {
          if (r.work_src === "cleared")
            return cell(d, `<small class="clr">지움</small>${leaveLine}`, "", "근무 기록을 지운 날");
          if (r.work_in != null)
            return cell(
              d,
              `<small>출근 ${clock(r.work_in)}</small><small>${d === today ? "근무 중" : "퇴근 ?"}</small>${leaveLine}`,
              "",
              isPunch ? `볼륨키로 기록${r.leave_note ? ` · ${r.leave_note}` : ""}` : r.leave_note,
              mark,
            );
          return cell(d, leaveLine, "", r.leave_note);
        }
        const lines = [];
        if (c.holiday) {
          if (c.special) lines.push(`특근 ${hhmm(c.special)}`);
          if (c.specialExtra) lines.push(`추가특근 ${hhmm(c.specialExtra)}`);
        } else if (c.ot) lines.push(`초과 ${hhmm(c.ot)}`);
        if (c.night) lines.push(`심야 ${hhmm(c.night)}`);
        if (c.extra) lines.push(`제외 +${hhmm(c.extra)}`);
        const pct = accPct.get(d);
        return cell(
          d,
          `<b>${hhmm(c.work)}</b>${lines.map((l) => `<small>${l}</small>`).join("")}${leaveLine}${pct != null ? `<small class="pay${pct > 100 ? " over" : ""}" title="최대 근무시간 대비 누적">누적 ${pct.toFixed(1)}%</small>` : ""}`,
          workColor(c.work),
          [isPunch ? "볼륨키로 기록" : "", isEdited ? "손으로 고친 날" : "", r.leave_note || ""]
            .filter(Boolean)
            .join(" · "),
          mark,
        );
      })
      .join("");
  // 머리 지표 4가지 (한 줄)
  $(".rec-kpi", R.box).innerHTML = [
    ["일평균 가능", sum.dailyAvail == null ? "–" : hhmm(sum.dailyAvail), false],
    ["월 근무 합계", hhmm(sum.total), false],
    ["평일 누적 초과", `${sum.accOT < 0 ? "−" : ""}${hhmm(Math.abs(sum.accOT))}`, sum.accOT < 0],
    ["휴일 근무", hhmm(sum.holidayWork || 0), false],
  ]
    .map(([k, v, neg]) => `<div><span>${k}</span><b class="${neg ? "neg" : ""}">${v}</b></div>`)
    .join("");
  const wavg = $(".rec-wavg", R.box);
  if (wavg) wavg.innerHTML = workAverages(y, m, today);
}

// 한 달 근무 요약: 월 초과 = 평일 초과(평일 근무 − 필수근무) + 휴일 근무, 평일 근무 합계, 평일 근무한 날 수
function monthWorkStat(y, m, today) {
  const s = workSummary({ y, m, days: R.days, isHoliday, cfg: R.cfg, today, months: R.months });
  let wd = 0;
  for (const [d, c] of s.byDate) if (!isHoliday(d) && c.work > 0) wd += 1;
  const wot = s.totals.weekdayOT || 0;
  const hw = s.holidayWork || 0;
  return { y, m, wot, hw, ot: wot + hw, ww: s.weekdayWork || 0, wd, total: s.total || 0 };
}
const prevYm = (y, m) => (m > 1 ? [y, m - 1] : [y - 1, 12]);
const ymKey = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
// 보고 있는 달이 아직 안 끝났으면 지난달이 '최근 끝난 달'
function lastDoneYm(y, m, today) {
  return `${ymKey(y, m)}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}` >= today ? prevYm(y, m) : [y, m];
}
function avgOf(list) {
  const ms = list.filter((x) => x.wd > 0 || x.hw > 0);
  if (!ms.length) return null;
  return {
    n: ms.length,
    ot: ms.reduce((a, x) => a + x.ot, 0) / ms.length,
    day: ms.reduce((a, x) => a + x.wd, 0) ? ms.reduce((a, x) => a + x.ww, 0) / ms.reduce((a, x) => a + x.wd, 0) : 0,
  };
}

// 최근 끝난 달 3개월 평균 (누르면 기간을 골라 볼 수 있어요)
function workAverages(y, m, today) {
  let [cy, cm] = lastDoneYm(y, m, today);
  const list = [];
  for (let i = 0; i < 3; i++) {
    list.push(monthWorkStat(cy, cm, today));
    [cy, cm] = prevYm(cy, cm);
  }
  const row = (n) => {
    const part = list.slice(0, n);
    const a = avgOf(part);
    const range = `${list[n - 1].m}~${list[0].m}월`;
    const from = ymKey(list[n - 1].y, list[n - 1].m);
    const to = ymKey(list[0].y, list[0].m);
    const inner = !a
      ? `<b>${R.yearReady ? "기록 없음" : "계산 중…"}</b>`
      : `<em>월 초과근무 <b>${(a.ot < 0 ? "−" : "") + hhmm(Math.abs(a.ot))}</b></em><em>평일 하루 근무 <b>${hhmm(a.day)}</b></em>`;
    return `<button type="button" data-wavg="${from}|${to}"><span>${n}개월 평균 <small>${range}${a && a.n < n ? ` · ${a.n}달 기록` : ""}</small></span>${inner}<i>›</i></button>`;
  };
  return row(3);
}

// 기간을 직접 골라 월 평균 보기
async function openWorkAvg(from, to) {
  const today = R.today || todayStr();
  const [ly, lm] = lastDoneYm(Number(today.slice(0, 4)), Number(today.slice(5, 7)), today);
  const box = document.createElement("div");
  box.className = "wavg-sheet";
  box.innerHTML = `
    <div class="wavg-pick">
      <label>부터 <input type="month" name="from" value="${from}" max="${ymKey(ly, lm)}"></label>
      <label>까지 <input type="month" name="to" value="${to}" max="${today.slice(0, 7)}"></label>
    </div>
    <div class="wavg-quick">${[3, 6, 12].map((n) => `<button type="button" data-n="${n}">최근 ${n}개월</button>`).join("")}</div>
    <div class="wavg-out"></div>
    <p class="rec-note">월 초과근무 = 평일 초과(평일 근무 합계 − 그달 필수근무시간) + 휴일 근무. 평일 하루 근무는 평일에 실제로 일한 날만 세요. 진행 중인 달을 넣으면 오늘까지의 기록으로 계산해요.</p>`;
  openSheet({ title: "근무 월 평균", body: box });
  const fromEl = box.querySelector("[name=from]");
  const toEl = box.querySelector("[name=to]");
  const out = box.querySelector(".wavg-out");
  let seq = 0;
  const draw = async () => {
    let f = fromEl.value;
    let t = toEl.value;
    if (!f || !t) return;
    if (f > t) [f, t] = [t, f];
    const my = seq + 1;
    seq = my;
    const months = [];
    for (
      let [y, m] = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
      ymKey(y, m) >= f && months.length < 60;
      [y, m] = prevYm(y, m)
    )
      months.push([y, m]);
    // 아직 안 불러온 기간이면 받아 와요
    const first = `${f}-01`;
    const lastYm = months[0];
    const last = `${t}-${String(new Date(lastYm[0], lastYm[1], 0).getDate()).padStart(2, "0")}`;
    R.loadedYm = R.loadedYm || new Set();
    const yearFrom = addDays(today, -364);
    const need = months.filter(
      ([y, m]) =>
        !R.loadedYm.has(ymKey(y, m)) &&
        !(R.yearReady && `${ymKey(y, m)}-01` >= yearFrom) &&
        `${ymKey(y, m)}-01` <= today,
    );
    if (need.length) {
      out.innerHTML = '<p class="rec-note">기록을 불러오는 중…</p>';
      try {
        for (const y of new Set(months.map(([yy]) => yy))) await loadHolidays(y);
        await fetchRange(first, last < today ? last : today);
        for (const [y, m] of months) R.loadedYm.add(ymKey(y, m));
      } catch (err) {
        toast(err.message);
      }
      if (my !== seq) return;
    }
    const list = months.map(([y, m]) => monthWorkStat(y, m, today));
    const a = avgOf(list);
    out.innerHTML = `
      <div class="wavg-sum">${a ? `<div><span>월 초과근무 평균</span><b>${(a.ot < 0 ? "−" : "") + hhmm(Math.abs(a.ot))}</b></div><div><span>평일 하루 근무 평균</span><b>${hhmm(a.day)}</b></div><div><span>기록 있는 달</span><b>${a.n} / ${list.length}</b></div>` : "<p>이 기간에는 근무 기록이 없어요.</p>"}</div>
      <table class="wavg-tbl"><thead><tr><th>월</th><th>월 초과</th><th>평일 초과</th><th>휴일</th><th>평일 근무</th><th>하루 평균</th></tr></thead><tbody>
      ${list
        .map(
          (x) =>
            `<tr class="${x.wd || x.hw ? "" : "none"}"><td>${x.y !== list[0].y || list.some((z) => z.y !== x.y) ? `${String(x.y).slice(2)}.` : ""}${x.m}월</td><td class="${x.ot < 0 ? "neg" : ""}"><b>${x.wd || x.hw ? `${x.ot < 0 ? "−" : ""}${hhmm(Math.abs(x.ot))}` : "–"}</b></td><td class="${x.wot < 0 ? "neg" : ""}">${x.wd ? `${x.wot < 0 ? "−" : ""}${hhmm(Math.abs(x.wot))}` : "–"}</td><td>${x.hw ? hhmm(x.hw) : "–"}</td><td>${x.wd ? `${hhmm(x.ww)}<small> ${x.wd}일</small>` : "–"}</td><td>${x.wd ? hhmm(x.ww / x.wd) : "–"}</td></tr>`,
        )
        .join("")}
      </tbody></table>`;
  };
  fromEl.addEventListener("change", draw);
  toEl.addEventListener("change", draw);
  box.querySelector(".wavg-quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-n]");
    if (!b) return;
    let [y, m] = [ly, lm];
    toEl.value = ymKey(y, m);
    for (let i = 1; i < Number(b.dataset.n); i++) [y, m] = prevYm(y, m);
    fromEl.value = ymKey(y, m);
    draw();
  });
  draw();
}

function periodDates(n) {
  const today = R.today || todayStr();
  return Array.from({ length: n }, (_, i) => addDays(today, -i));
}

function renderAverages() {
  $$("[data-avg]", R.box).forEach((b) => {
    const n = Number(b.dataset.avg);
    const { avg } = sleepAverage(periodDates(n), (d) => H().get(d));
    const label = n === 30 ? "1개월" : n === 90 ? "3개월" : "1년";
    b.innerHTML = `${label} <b>${avg == null ? (hReady() || n === 30 ? "–" : "…") : hhmm(avg)}</b>`;
  });
  $$("[data-steps]", R.box).forEach((b) => {
    const n = Number(b.dataset.steps);
    const { avg } = stepsAverage(periodDates(n), (d) => H().get(d));
    const label = n === 30 ? "1개월" : n === 90 ? "3개월" : "1년";
    b.innerHTML = `${label} <b class="${avg == null ? "" : avg >= STEP_GOAL ? "ok" : "low"}">${avg == null ? (hReady() || n === 30 ? "–" : "…") : won(Math.round(avg))}</b>`;
  });
}

// ---------- 누르기 ----------
async function onClick(e) {
  const t = e.target;
  const nav = t.closest("[data-m]");
  if (nav) {
    const kind = nav.closest("[data-cal]").dataset.cal;
    const c = R.cal[kind];
    const k = Number(nav.dataset.m);
    if (k === 0) {
      const d = parseYmd(todayStr());
      c.y = d.getFullYear();
      c.m = d.getMonth() + 1;
    } else {
      c.m += k;
      if (c.m < 1) {
        c.m = 12;
        c.y -= 1;
      } else if (c.m > 12) {
        c.m = 1;
        c.y += 1;
      }
    }
    if (kind === "work") endSelect();
    return loadMonth(kind);
  }
  const avg = t.closest("[data-avg]");
  if (avg) return openRaw(Number(avg.dataset.avg));
  const stp = t.closest("[data-steps]");
  if (stp) return openRawSteps(Number(stp.dataset.steps));
  if (t.closest('[data-act="sh-import"]')) return openShImport();
  if (t.closest('[data-act="rec-stats"]'))
    return openStats({ days: H(), today: R.today || todayStr(), ready: hReady(), cfg: R.cfg, stepGoal: STEP_GOAL });
  const wv = t.closest("[data-wavg]");
  if (wv) {
    const [f, to] = wv.dataset.wavg.split("|");
    return openWorkAvg(f, to);
  }
  if (t.closest('[data-act="work-stats"]'))
    return openWorkStats({
      days: R.days,
      ...R.cal.work,
      isHoliday,
      cfg: R.cfg,
      today: R.today || todayStr(),
      ready: R.yearReady,
      months: R.months,
    });
  if (t.closest('[data-act="pay"]'))
    return import("./pay.js")
      .then((mod) =>
        mod.openPay({ onChange: () => fetchRange(R.today || todayStr(), R.today || todayStr()).then(() => render()) }),
      )
      .catch((err) => toast(err.message));
  if (t.closest('[data-act="rec-settings"]')) return openSettings();
  if (t.closest('[data-act="multi"]')) {
    if (R.sel) return endSelect();
    R.sel = new Set();
    showSelBar();
    render("work");
    return toast('시작 날짜와 끝 날짜를 누르고 "↔ 사이 날짜 모두"를 누르면 그 사이가 다 골라져요.', { ms: 4000 });
  }
  const sb = t.closest("[data-sel]");
  if (sb) return selAction(sb.dataset.sel, sb);
  const day = t.closest(".rec-day");
  if (!day || day.disabled) return;
  if (pressed) {
    pressed = false; // 길게 누른 직후의 클릭은 무시
    return;
  }
  if (R.sel && day.closest('[data-kind="work"]')) return toggleSel(day.dataset.date);
  if (!R.admin) return; // 관리자가 아니면 보기만
  if (R.who && day.closest('[data-kind="sleep"]')) return; // 다른 가족 Health는 보기만
  openDay(day.dataset.date, day.closest('[data-kind="work"]') ? "work" : "sleep");
}

// ---------- 달력 좌우로 쓸어 넘기기: 왼쪽으로 밀면 다음 달, 오른쪽으로 밀면 지난달 ----------
function setupSwipe(grid, kind) {
  let s0 = null;
  grid.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      s0 = t ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    },
    { passive: true },
  );
  grid.addEventListener(
    "touchend",
    (e) => {
      const t = e.changedTouches[0];
      if (!s0 || !t) return;
      const dx = t.clientX - s0.x;
      const dy = t.clientY - s0.y;
      const fast = Date.now() - s0.at < 700;
      s0 = null;
      if (!fast || Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      pressed = true; // 쓸어 넘긴 뒤의 클릭(날짜 열기)은 무시
      setTimeout(() => (pressed = false), 350);
      const btn = R.box.querySelector(`[data-cal="${kind}"] [data-m="${dx < 0 ? 1 : -1}"]`);
      if (btn) btn.click();
    },
    { passive: true },
  );
}

// ---------- 근무 달력: 길게 눌러 여러 날 고르기 ----------
let pressed = false;
function setupLongPress(grid) {
  let timer = null;
  let start = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  grid.addEventListener("pointerdown", (e) => {
    const day = e.target.closest(".rec-day");
    if (!day || day.disabled) return;
    start = { x: e.clientX, y: e.clientY };
    cancel();
    timer = setTimeout(() => {
      timer = null;
      pressed = true;
      if (navigator.vibrate) navigator.vibrate(15);
      if (!R.sel) R.sel = new Set();
      toggleSel(day.dataset.date, true);
    }, 500);
  });
  grid.addEventListener("pointermove", (e) => {
    if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) grid.addEventListener(ev, cancel);
  // 길게 누른 손을 뗀 직후의 클릭 한 번만 무시하고, 그다음 누르기부터는 정상으로
  grid.addEventListener("pointerup", () => {
    if (pressed) setTimeout(() => (pressed = false), 0);
  });
  grid.addEventListener("contextmenu", (e) => e.preventDefault());
}
function toggleSel(date, on) {
  if (!R.sel) R.sel = new Set();
  if (on === true || !R.sel.has(date)) R.sel.add(date);
  else R.sel.delete(date);
  showSelBar();
  render("work");
}
function showSelBar() {
  const bar = $(".rec-selbar", R.box);
  bar.hidden = !R.sel;
  $('[data-kind="work"] .rec-days', R.box).classList.toggle("selecting", !!R.sel);
  if (R.sel)
    $("span", bar).textContent = R.sel.size
      ? `${R.sel.size}일 골랐어요 · 날짜를 눌러 더 고르거나 빼기`
      : "날짜를 눌러 고르세요 (시작·끝만 누르고 ↔ 사이 날짜 모두)";
}
function endSelect() {
  R.sel = null;
  pressed = false;
  showSelBar();
  render("work");
}
async function selAction(act, btn) {
  if (act === "cancel" || !R.sel) return endSelect();
  if (act === "fill") {
    const ds = [...R.sel].sort();
    if (ds.length < 2) return toast("시작 날짜와 끝 날짜, 두 날을 먼저 골라 주세요.");
    for (let d = ds[0]; d <= ds[ds.length - 1]; d = addDay(d, 1)) R.sel.add(d);
    showSelBar();
    return render("work");
  }
  if (!R.sel.size) return toast("날짜를 먼저 골라 주세요.");
  if (act === "leave" || act === "times") return bulkForm(act);
  const today = R.today || todayStr();
  const dates = [...R.sel].sort().filter((d) => d <= today);
  if (!dates.length) return toast("앞날은 근무 기록이 없어요. 근태만 넣을 수 있어요.");
  try {
    await busy(btn, () => api("/records/clear", send("POST", { dates, restore: act === "restore" })));
    for (const d of dates) R.days.delete(d);
    toast(act === "restore" ? `${dates.length}일을 자동값으로 되살렸어요` : `${dates.length}일의 근무 기록을 지웠어요`);
    R.sel = null;
    showSelBar();
    await reloadAll();
  } catch (err) {
    toast(err.message);
  }
}

// 고른 여러 날에 근태 또는 같은 출퇴근 시각을 한 번에 넣어요 (주말·공휴일은 기본으로 빼요)
const addDay = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
function bulkForm(kind) {
  const all = [...R.sel].sort();
  const workday = (d) => ![0, 6].includes(weekday(d)) && !isHoliday(d);
  const form = document.createElement("form");
  form.className = "rec-form";
  const nWork = all.filter(workday).length;
  form.innerHTML = `${
    kind === "leave"
      ? `
    <div class="row-leave">
      <label>근태<select name="leave_h"><option value="0">없음 (지우기)</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === 8 ? "selected" : ""}>${h === 8 ? "1일" : `${h}시간`}</option>`).join("")}</select></label>
      <label>내용<input name="leave_note" maxlength="60" value="연차" placeholder="예: 연차, 반차, 병가, 여름휴가"></label>
    </div>`
      : `
    <div class="row-leave">
      <label>출근<input type="time" name="work_in" value="09:00"></label>
      <label>퇴근<input type="time" name="work_out" value="18:00"></label>
    </div>`
  }
    <label class="to-chk"><input type="checkbox" name="workonly" checked> 주말·공휴일은 빼기 (${nWork}일만)</label>
    <p class="auto">${all.length}일 골랐어요: ${all[0].slice(5).replace("-", "/")} ~ ${all[all.length - 1].slice(5).replace("-", "/")}. ${kind === "leave" ? "근태만 바꾸고 출퇴근 시각은 그대로 둬요." : "출퇴근 시각만 바꾸고 근태·제외시간은 그대로 둬요. 비워 둔 칸은 바꾸지 않아요."}</p>
    <p class="err" hidden></p>
    <div class="acts"><button type="submit" class="rec-btn primary">${all.length}일에 넣기</button></div>`;
  const sheet = openSheet({ title: kind === "leave" ? "🌴 여러 날 근태" : "🕘 여러 날 출퇴근 시각", body: form });
  const err = form.querySelector(".err");
  const btn = form.querySelector('[type="submit"]');
  const sync = () => {
    const n = form.elements.workonly.checked ? nWork : all.length;
    btn.textContent = `${n}일에 넣기`;
  };
  form.addEventListener("change", sync);
  sync();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const today = R.today || todayStr();
    let dates = form.elements.workonly.checked ? all.filter(workday) : all;
    if (kind === "times") dates = dates.filter((d) => d <= today);
    if (!dates.length) {
      err.hidden = false;
      err.textContent = kind === "times" ? "출퇴근 시각은 오늘까지만 넣을 수 있어요." : "넣을 날짜가 없어요.";
      return;
    }
    const set =
      kind === "leave"
        ? { leave_h: Number(form.elements.leave_h.value), leave_note: form.elements.leave_note.value.trim() }
        : { work_in: form.elements.work_in.value || null, work_out: form.elements.work_out.value || null };
    try {
      await busy(btn, () => api("/records/bulk", send("POST", { dates, set })));
      for (const d of dates) R.days.delete(d);
      closeSheet(sheet);
      toast(`${dates.length}일에 넣었어요`);
      R.sel = null;
      showSelBar();
      await reloadAll();
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
}

// ---------- 평균 원자료 ----------
function openRaw(n) {
  const dates = periodDates(n);
  const rows = dates.map((d) => H().get(d)).filter((r) => r && (r.sleep_start != null || r.sleep_end != null));
  const { avg, n: cnt } = sleepAverage(dates, (d) => H().get(d));
  const src = { gps: "GPS", signal: "신호", manual: "수정", watch: "워치" };
  const label = n === 30 ? "1개월" : n === 90 ? "3개월" : "1년";
  const body = `<p class="rec-req">최근 ${label}(${dates[dates.length - 1]} ~ ${dates[0]}) · 기록 ${cnt}일 · 평균 ${avg == null ? "–" : hhmm(avg)}${R.yearReady || n === 30 ? "" : " · 아직 계산 중이에요"}</p>
    <table class="rec-raw"><thead><tr><th>일어난 날</th><th>취침</th><th>기상</th><th>수면</th><th>출처</th></tr></thead><tbody>${
      rows.length
        ? rows
            .map((r) => {
              const min = sleepMin(r);
              const prev =
                r.sleep_start != null
                  ? new Date(r.sleep_start * 1000 + 9 * 3600e3).toISOString().slice(5, 10).replace("-", "/")
                  : "";
              return `<tr><td>${r.date.slice(5).replace("-", "/")} (${WEEK[weekday(r.date)]})</td><td>${r.sleep_start != null ? `${prev} ${clock(r.sleep_start)}` : "–"}</td><td>${r.sleep_end != null ? clock(r.sleep_end) : "?"}</td><td><b>${min == null ? "–" : hhmm(min)}</b></td><td>${src[r.sleep_src] || ""}</td></tr>`;
            })
            .join("")
        : '<tr><td colspan="5">아직 기록이 없어요.</td></tr>'
    }</tbody></table>`;
  openSheet({ title: `수면 원자료 · ${label}`, body });
}

function openRawSteps(n) {
  const dates = periodDates(n);
  const rows = dates.map((d) => H().get(d)).filter((r) => r && stepsOf(r) != null);
  const { avg, n: cnt } = stepsAverage(dates, (d) => H().get(d));
  const hit = rows.filter((r) => r.steps >= STEP_GOAL).length;
  const label = n === 30 ? "1개월" : n === 90 ? "3개월" : "1년";
  const body = `<p class="rec-req">최근 ${label} · 기록 ${cnt}일 · 평균 ${avg == null ? "–" : `${won(Math.round(avg))}보`} · 목표(${won(STEP_GOAL)}보) 달성 ${hit}일${cnt ? ` (${Math.round((hit / cnt) * 100)}%)` : ""}</p>
    <table class="rec-raw"><thead><tr><th>날짜</th><th>걸음</th><th>목표</th></tr></thead><tbody>${
      rows.length
        ? rows
            .map(
              (r) =>
                `<tr><td>${r.date.slice(5).replace("-", "/")} (${WEEK[weekday(r.date)]})</td><td><b>${won(r.steps)}</b></td><td style="color:var(${r.steps >= STEP_GOAL ? "--jade" : "--sun"})">${r.steps >= STEP_GOAL ? "달성" : `${won(STEP_GOAL - r.steps)} 부족`}</td></tr>`,
            )
            .join("")
        : '<tr><td colspan="3">아직 걸음 기록이 없어요. 삼성헬스 연결(HC Webhook)을 마치면 들어와요.</td></tr>'
    }</tbody></table>`;
  openSheet({ title: `걸음 원자료 · ${label}`, body });
}