// 나의 기록장 — 기록 (record.js): 수면시간 · 근무시간 달력 (동선 권한이 있는 사람만)
// 왼쪽 수면시간(길수록 초록), 오른쪽 근무시간(짧을수록 초록).
// 날짜를 누르면 '근태'(1~8시간 + 내용), '제외시간'(그날 근무에서 더 뺄 시간)과 시각 고치기를 할 수 있어요.
// 근무지는 지도에 테두리를 그려서 정해요(여러 곳 가능). 계산식은 reccalc.js에 있어요.
import { $, $$, esc, api, send, injectStyle, can, toast, openSheet, closeSheet, busy, pad2, won, WEEK, parseYmd, todayStr, addDays, holidaysForYear, weekday, ICON, store, feat } from './core.js';
import { monthCalc, monthLimits, sleepMin, sleepColor, workColor, hhmm, clock, workDay, sleepAverage } from './reccalc.js';
import { loadLeaflet } from './map.js';
import { openStats } from './recstats.js';
import { workSummary, openWorkStats } from './workstats.js';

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
const R = { who: '', other: new Map(), otherReady: false, box: null, cal: { sleep: { y: 0, m: 0 }, work: { y: 0, m: 0 } }, days: new Map(), cfg: { wage: 0, threshold: 14, areas: [], in_min: 3, out_min: 3 }, today: '', hol: new Map(), holYears: new Set(), yearReady: false, sel: null };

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
const toLocal = (sec) => (sec == null ? '' : new Date(sec * 1000 + 9 * 3600e3).toISOString().slice(0, 16));
const fromLocal = (s) => (s ? Math.floor((Date.parse(`${s}:00Z`) - 9 * 3600e3) / 1000) : null);
// '01:30' / '130' / '90분' 같은 입력 → 분
const parseHM = (s) => {
  const t = String(s || '').trim();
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
  if (!can('health')) {
    box.remove();
    return;
  }
  R.admin = !!store.me.admin;
  R.work = R.admin && feat('samsung'); // 근무 달력은 '삼성전자 기능'을 켠 관리자만
  injectStyle('rec-css', CSS);
  R.box = box;
  const t = parseYmd(todayStr());
  for (const k of ['sleep', 'work']) R.cal[k] = { y: t.getFullYear(), m: t.getMonth() + 1 };
  const nav = (k) => `<div class="rec-nav" data-cal="${k}">
        <button type="button" data-m="-1" aria-label="이전 달">‹</button>
        <b class="rec-month"></b>
        <button type="button" data-m="1" aria-label="다음 달">›</button>
        <button type="button" data-m="0">이번 달</button>
      </div>`;
  box.innerHTML = `<div class="rec-grid${R.work ? '' : ' solo'}">
    <div class="rec">
      <header class="rec-head"><h2 class="side-title">헬스 <small>${R.admin ? '가족은 각자 자기 것만 봐요' : '내 것만 보여요'}</small></h2></header>
      <section class="rec-cal" data-kind="sleep">
        <div class="rec-ch">${whoPickHtml()}<button type="button" class="rec-stats" data-act="rec-stats">📈 통계</button><button type="button" class="rec-stats" data-act="sh-import">📥 지난 기록</button>${nav('sleep')}</div>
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
        <p class="rec-note">수면은 갤럭시 워치 기록이 있으면 그 시각을, 없으면 밤 10시 이후 같은 자리에 2시간 넘게 머문 시간을 써요(15분 안의 움직임은 무시). 일어난 날에 표시해요. 걸음은 삼성헬스(Health Connect) 기록이에요.${R.admin ? ' 날짜를 누르면 시각을 고칠 수 있어요.' : ''}</p>
      </section>
    </div>
      ${R.work ? `<div class="rec">
      <header class="rec-head"><h2 class="side-title">근무 <small>나만 보여요</small></h2></header>
      <section class="rec-cal" data-kind="work">
        <div class="rec-ch"><button type="button" class="rec-stats" data-act="work-stats">📈 통계</button><button type="button" class="rec-stats" data-act="pay">💰 급여 명세서</button>
          <button type="button" class="rec-stats" data-act="multi">☑ 여러 날</button><button type="button" class="icon-btn rec-gear" data-act="rec-settings" aria-label="근무 설정">${ICON.gear}</button>${nav('work')}</div>
        <div class="rec-wavg"></div>
        <div class="rec-kpi"></div>
        <div class="rec-selbar" hidden><span></span><button type="button" data-sel="fill">↔ 사이 날짜 모두</button><button type="button" data-sel="leave">🌴 근태 넣기</button><button type="button" data-sel="times">🕘 출퇴근 시각</button><button type="button" class="del" data-sel="clear">근무 기록 지우기</button><button type="button" data-sel="restore">자동값 되살리기</button><button type="button" data-sel="cancel">취소</button></div>
        <div class="rec-week">${weekHtml()}</div>
        <div class="rec-days"></div>
        <p class="rec-note">날짜를 누르면 근태·제외시간을 넣거나 출퇴근 시각을 고칠 수 있어요. <b>☑ 여러 날</b>을 누르거나 날짜를 <b>길게 누르면</b> 여러 날을 골라 근태·출퇴근 시각을 한꺼번에 넣거나 지울 수 있어요(근무를 안 했는데 잡힌 날).</p>
      </section>
    </div>` : ''}
  </div>`;
  box.addEventListener('click', onClick);
  const wsel = $('.rec-who', box);
  if (wsel) wsel.addEventListener('change', () => setWho(wsel.value));
  setupSwipe($('[data-kind="sleep"] .rec-days', box), 'sleep');
  if (R.work) {
    setupLongPress($('[data-kind="work"] .rec-days', box));
    setupSwipe($('[data-kind="work"] .rec-days', box), 'work');
  }
  await Promise.all([loadMonth('sleep'), R.work && loadMonth('work')]);
  loadYear();
}

const weekHtml = () => WEEK.map((w, i) => `<span class="${i === 0 ? 'red' : i === 6 ? 'blue' : ''}">${w}</span>`).join('');

// ---------- 불러오기 ----------
// 서버가 한 번에 10일씩 계산하므로(무료 한도: 한 번에 DB 50번), 남은 날이 있으면 이어서 불러요.
// who: 관리자가 다른 가족 Health를 볼 때 그 사람 id (자료는 R.other에 따로 담아요. 근무 달력은 늘 내 것)
async function fetchRange(from, to, who = '') {
  for (let i = 0; i < 45; i++) {
    const r = await api(`/records?from=${from}&to=${to}${who ? `&who=${encodeURIComponent(who)}` : ''}`);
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
  const map = kind === 'sleep' ? H() : R.days;
  const futureWork = kind === 'work' && R.work && dates[dates.length - 1] > today; // 앞날 근태도 받아요
  if ((dates[0] <= today && (dates.includes(today) || dates.some((d) => d <= today && !map.has(d)))) || futureWork) {
    try {
      await fetchRange(dates[0], futureWork ? dates[dates.length - 1] : dates[dates.length - 1] < today ? dates[dates.length - 1] : today, kind === 'sleep' ? R.who : '');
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
  if (R.work && R.cal.work.y) render('work');
}

// ---------- 그리기 ----------
function render(kind) {
  if (!kind) {
    render('sleep');
    if (R.work) render('work');
    return;
  }
  const dates = monthDates(kind);
  const today = R.today || todayStr();
  const blanks = '<span class="rec-blank"></span>'.repeat(weekday(dates[0]));
  const numCls = (d) => {
    const w = weekday(d);
    return w === 0 || R.hol.has(d) ? 'red' : w === 6 ? 'blue' : '';
  };
  const cell = (d, inner, bg, title = '', extra = '') =>
    `<button type="button" class="rec-day${extra ? ` ${extra}` : ''}${d === today ? ' today' : ''}${R.sel && R.sel.has(d) ? ' sel' : ''}" data-date="${d}" ${d > today && !(kind === 'work' && R.work) ? 'disabled' : ''}${d > today ? ' data-future="1"' : ''} style="${bg ? `background:${bg}` : ''}"${title ? ` title="${esc(title)}"` : ''}>
      <span class="rd ${numCls(d)}">${Number(d.slice(8))}</span>${inner}</button>`;

  if (kind === 'sleep') {
    // Health 달력: 수면시간 · 취침 · 기상 · 걸음
    $('[data-kind="sleep"] .rec-days', R.box).innerHTML =
      blanks +
      dates
        .map((d) => {
          const r = H().get(d);
          const min = sleepMin(r);
          const st = stepsOf(r);
          const stepLine = st != null ? `<small class="steps ${st >= STEP_GOAL ? 'ok' : 'low'}">👣${st >= 10000 ? `${(st / 1000).toFixed(1)}k` : won(st)}</small>` : '';
          // 깊은잠 비율 (워치 단계가 있을 때)
          const sg = r && r.stages;
          const sgTot = sg ? sg.deep + sg.rem + sg.light : 0;
          const deepLine = sgTot ? `<small class="deep">깊은잠 ${Math.round((sg.deep / sgTot) * 100)}%</small>` : '';
          if (min != null) return cell(d, `<b>${hhmm(min)}</b><small>취침 ${clock(r.sleep_start)}</small><small>기상 ${clock(r.sleep_end)}</small>${deepLine}${stepLine}`, sleepColor(min));
          if (r && r.sleep_start != null) return cell(d, `<b>–</b><small>취침 ${clock(r.sleep_start)}</small><small>기상 ?</small>${stepLine}`);
          return cell(d, stepLine);
        })
        .join('');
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
        const leaveLine = leave ? `<small class="off">근태 ${leave >= 8 ? '1일' : `${leave}h`}${r.leave_note ? ` ${esc(r.leave_note)}` : ''}</small>` : '';
        const c = byDate.get(d);
        // 손으로 고친 값(✎)과 볼륨키로 찍은 값(🔊)을 구분해서 표시해요
        const isEdited = r.in_src ? r.in_src === 'manual' || r.out_src === 'manual' : r.work_src === 'manual';
        const isPunch = r.in_src === 'punch' || r.out_src === 'punch';
        const mark = [isEdited ? 'edited' : '', isPunch ? 'punched' : ''].filter(Boolean).join(' ');
        if (!c) {
          if (r.work_src === 'cleared') return cell(d, `<small class="clr">지움</small>${leaveLine}`, '', '근무 기록을 지운 날');
          if (r.work_in != null) return cell(d, `<small>출근 ${clock(r.work_in)}</small><small>${d === today ? '근무 중' : '퇴근 ?'}</small>${leaveLine}`, '', isPunch ? `볼륨키로 기록${r.leave_note ? ` · ${r.leave_note}` : ''}` : r.leave_note, mark);
          return cell(d, leaveLine, '', r.leave_note);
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
          `<b>${hhmm(c.work)}</b>${lines.map((l) => `<small>${l}</small>`).join('')}${leaveLine}${pct != null ? `<small class="pay${pct > 100 ? ' over' : ''}" title="최대 근무시간 대비 누적">누적 ${pct.toFixed(1)}%</small>` : ''}`,
          workColor(c.work),
          [isPunch ? '볼륨키로 기록' : '', isEdited ? '손으로 고친 날' : '', r.leave_note || ''].filter(Boolean).join(' · '),
          mark
        );
      })
      .join('');
  // 머리 지표 4가지 (한 줄)
  $('.rec-kpi', R.box).innerHTML = [
    ['일평균 가능', sum.dailyAvail == null ? '–' : hhmm(sum.dailyAvail), false],
    ['월 근무 합계', hhmm(sum.total), false],
    ['평일 누적 초과', `${sum.accOT < 0 ? '−' : ''}${hhmm(Math.abs(sum.accOT))}`, sum.accOT < 0],
    ['휴일 근무', hhmm(sum.holidayWork || 0), false],
  ]
    .map(([k, v, neg]) => `<div><span>${k}</span><b class="${neg ? 'neg' : ''}">${v}</b></div>`)
    .join('');
  const wavg = $('.rec-wavg', R.box);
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
const ymKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
// 보고 있는 달이 아직 안 끝났으면 지난달이 '최근 끝난 달'
function lastDoneYm(y, m, today) {
  return `${ymKey(y, m)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` >= today ? prevYm(y, m) : [y, m];
}
function avgOf(list) {
  const ms = list.filter((x) => x.wd > 0 || x.hw > 0);
  if (!ms.length) return null;
  return { n: ms.length, ot: ms.reduce((a, x) => a + x.ot, 0) / ms.length, day: ms.reduce((a, x) => a + x.wd, 0) ? ms.reduce((a, x) => a + x.ww, 0) / ms.reduce((a, x) => a + x.wd, 0) : 0 };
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
      ? `<b>${R.yearReady ? '기록 없음' : '계산 중…'}</b>`
      : `<em>월 초과근무 <b>${(a.ot < 0 ? "−" : "") + hhmm(Math.abs(a.ot))}</b></em><em>평일 하루 근무 <b>${hhmm(a.day)}</b></em>`;
    return `<button type="button" data-wavg="${from}|${to}"><span>${n}개월 평균 <small>${range}${a && a.n < n ? ` · ${a.n}달 기록` : ''}</small></span>${inner}<i>›</i></button>`;
  };
  return row(3);
}

// 기간을 직접 골라 월 평균 보기
async function openWorkAvg(from, to) {
  const today = R.today || todayStr();
  const [ly, lm] = lastDoneYm(Number(today.slice(0, 4)), Number(today.slice(5, 7)), today);
  const box = document.createElement('div');
  box.className = 'wavg-sheet';
  box.innerHTML = `
    <div class="wavg-pick">
      <label>부터 <input type="month" name="from" value="${from}" max="${ymKey(ly, lm)}"></label>
      <label>까지 <input type="month" name="to" value="${to}" max="${today.slice(0, 7)}"></label>
    </div>
    <div class="wavg-quick">${[3, 6, 12].map((n) => `<button type="button" data-n="${n}">최근 ${n}개월</button>`).join('')}</div>
    <div class="wavg-out"></div>
    <p class="rec-note">월 초과근무 = 평일 초과(평일 근무 합계 − 그달 필수근무시간) + 휴일 근무. 평일 하루 근무는 평일에 실제로 일한 날만 세요. 진행 중인 달을 넣으면 오늘까지의 기록으로 계산해요.</p>`;
  openSheet({ title: '근무 월 평균', body: box });
  const fromEl = box.querySelector('[name=from]');
  const toEl = box.querySelector('[name=to]');
  const out = box.querySelector('.wavg-out');
  let seq = 0;
  const draw = async () => {
    let f = fromEl.value;
    let t = toEl.value;
    if (!f || !t) return;
    if (f > t) [f, t] = [t, f];
    const my = seq + 1;
    seq = my;
    const months = [];
    for (let [y, m] = [Number(t.slice(0, 4)), Number(t.slice(5, 7))]; ymKey(y, m) >= f && months.length < 60; [y, m] = prevYm(y, m)) months.push([y, m]);
    // 아직 안 불러온 기간이면 받아 와요
    const first = `${f}-01`;
    const lastYm = months[0];
    const last = `${t}-${String(new Date(lastYm[0], lastYm[1], 0).getDate()).padStart(2, '0')}`;
    R.loadedYm = R.loadedYm || new Set();
    const yearFrom = addDays(today, -364);
    const need = months.filter(([y, m]) => !R.loadedYm.has(ymKey(y, m)) && !(R.yearReady && `${ymKey(y, m)}-01` >= yearFrom) && `${ymKey(y, m)}-01` <= today);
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
      <div class="wavg-sum">${a ? `<div><span>월 초과근무 평균</span><b>${(a.ot < 0 ? "−" : "") + hhmm(Math.abs(a.ot))}</b></div><div><span>평일 하루 근무 평균</span><b>${hhmm(a.day)}</b></div><div><span>기록 있는 달</span><b>${a.n} / ${list.length}</b></div>` : '<p>이 기간에는 근무 기록이 없어요.</p>'}</div>
      <table class="wavg-tbl"><thead><tr><th>월</th><th>월 초과</th><th>평일 초과</th><th>휴일</th><th>평일 근무</th><th>하루 평균</th></tr></thead><tbody>
      ${list
        .map((x) => `<tr class="${x.wd || x.hw ? '' : 'none'}"><td>${x.y !== list[0].y || list.some((z) => z.y !== x.y) ? `${String(x.y).slice(2)}.` : ''}${x.m}월</td><td class="${x.ot < 0 ? 'neg' : ''}"><b>${x.wd || x.hw ? `${x.ot < 0 ? '−' : ''}${hhmm(Math.abs(x.ot))}` : '–'}</b></td><td class="${x.wot < 0 ? 'neg' : ''}">${x.wd ? `${x.wot < 0 ? '−' : ''}${hhmm(Math.abs(x.wot))}` : '–'}</td><td>${x.hw ? hhmm(x.hw) : '–'}</td><td>${x.wd ? `${hhmm(x.ww)}<small> ${x.wd}일</small>` : '–'}</td><td>${x.wd ? hhmm(x.ww / x.wd) : '–'}</td></tr>`)
        .join('')}
      </tbody></table>`;
  };
  fromEl.addEventListener('change', draw);
  toEl.addEventListener('change', draw);
  box.querySelector('.wavg-quick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]');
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
  $$('[data-avg]', R.box).forEach((b) => {
    const n = Number(b.dataset.avg);
    const { avg } = sleepAverage(periodDates(n), (d) => H().get(d));
    const label = n === 30 ? '1개월' : n === 90 ? '3개월' : '1년';
    b.innerHTML = `${label} <b>${avg == null ? (hReady() || n === 30 ? '–' : '…') : hhmm(avg)}</b>`;
  });
  $$('[data-steps]', R.box).forEach((b) => {
    const n = Number(b.dataset.steps);
    const { avg } = stepsAverage(periodDates(n), (d) => H().get(d));
    const label = n === 30 ? '1개월' : n === 90 ? '3개월' : '1년';
    b.innerHTML = `${label} <b class="${avg == null ? '' : avg >= STEP_GOAL ? 'ok' : 'low'}">${avg == null ? (hReady() || n === 30 ? '–' : '…') : won(Math.round(avg))}</b>`;
  });
}

// ---------- 누르기 ----------
async function onClick(e) {
  const t = e.target;
  const nav = t.closest('[data-m]');
  if (nav) {
    const kind = nav.closest('[data-cal]').dataset.cal;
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
    if (kind === 'work') endSelect();
    return loadMonth(kind);
  }
  const avg = t.closest('[data-avg]');
  if (avg) return openRaw(Number(avg.dataset.avg));
  const stp = t.closest('[data-steps]');
  if (stp) return openRawSteps(Number(stp.dataset.steps));
  if (t.closest('[data-act="sh-import"]')) return openShImport();
  if (t.closest('[data-act="rec-stats"]')) return openStats({ days: H(), today: R.today || todayStr(), ready: hReady(), cfg: R.cfg, stepGoal: STEP_GOAL });
  const wv = t.closest('[data-wavg]');
  if (wv) {
    const [f, to] = wv.dataset.wavg.split('|');
    return openWorkAvg(f, to);
  }
  if (t.closest('[data-act="work-stats"]'))
    return openWorkStats({ days: R.days, ...R.cal.work, isHoliday, cfg: R.cfg, today: R.today || todayStr(), ready: R.yearReady, months: R.months });
  if (t.closest('[data-act="pay"]')) return import('./pay.js').then((mod) => mod.openPay({ onChange: () => fetchRange(R.today || todayStr(), R.today || todayStr()).then(() => render()) })).catch((err) => toast(err.message));
  if (t.closest('[data-act="rec-settings"]')) return openSettings();
  if (t.closest('[data-act="multi"]')) {
    if (R.sel) return endSelect();
    R.sel = new Set();
    showSelBar();
    render('work');
    return toast('시작 날짜와 끝 날짜를 누르고 "↔ 사이 날짜 모두"를 누르면 그 사이가 다 골라져요.', { ms: 4000 });
  }
  const sb = t.closest('[data-sel]');
  if (sb) return selAction(sb.dataset.sel, sb);
  const day = t.closest('.rec-day');
  if (!day || day.disabled) return;
  if (pressed) {
    pressed = false; // 길게 누른 직후의 클릭은 무시
    return;
  }
  if (R.sel && day.closest('[data-kind="work"]')) return toggleSel(day.dataset.date);
  if (!R.admin) return; // 관리자가 아니면 보기만
  if (R.who && day.closest('[data-kind="sleep"]')) return; // 다른 가족 Health는 보기만
  openDay(day.dataset.date, day.closest('[data-kind="work"]') ? 'work' : 'sleep');
}

// ---------- 달력 좌우로 쓸어 넘기기: 왼쪽으로 밀면 다음 달, 오른쪽으로 밀면 지난달 ----------
function setupSwipe(grid, kind) {
  let s0 = null;
  grid.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    s0 = t ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  grid.addEventListener('touchend', (e) => {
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
  }, { passive: true });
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
  grid.addEventListener('pointerdown', (e) => {
    const day = e.target.closest('.rec-day');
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
  grid.addEventListener('pointermove', (e) => {
    if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) grid.addEventListener(ev, cancel);
  // 길게 누른 손을 뗀 직후의 클릭 한 번만 무시하고, 그다음 누르기부터는 정상으로
  grid.addEventListener('pointerup', () => {
    if (pressed) setTimeout(() => (pressed = false), 0);
  });
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
}
function toggleSel(date, on) {
  if (!R.sel) R.sel = new Set();
  if (on === true || !R.sel.has(date)) R.sel.add(date);
  else R.sel.delete(date);
  showSelBar();
  render('work');
}
function showSelBar() {
  const bar = $('.rec-selbar', R.box);
  bar.hidden = !R.sel;
  $('[data-kind="work"] .rec-days', R.box).classList.toggle('selecting', !!R.sel);
  if (R.sel) $('span', bar).textContent = R.sel.size ? `${R.sel.size}일 골랐어요 · 날짜를 눌러 더 고르거나 빼기` : '날짜를 눌러 고르세요 (시작·끝만 누르고 ↔ 사이 날짜 모두)';
}
function endSelect() {
  R.sel = null;
  pressed = false;
  showSelBar();
  render('work');
}
async function selAction(act, btn) {
  if (act === 'cancel' || !R.sel) return endSelect();
  if (act === 'fill') {
    const ds = [...R.sel].sort();
    if (ds.length < 2) return toast('시작 날짜와 끝 날짜, 두 날을 먼저 골라 주세요.');
    for (let d = ds[0]; d <= ds[ds.length - 1]; d = addDay(d, 1)) R.sel.add(d);
    showSelBar();
    return render('work');
  }
  if (!R.sel.size) return toast('날짜를 먼저 골라 주세요.');
  if (act === 'leave' || act === 'times') return bulkForm(act);
  const today = R.today || todayStr();
  const dates = [...R.sel].sort().filter((d) => d <= today);
  if (!dates.length) return toast('앞날은 근무 기록이 없어요. 근태만 넣을 수 있어요.');
  try {
    await busy(btn, () => api('/records/clear', send('POST', { dates, restore: act === 'restore' })));
    for (const d of dates) R.days.delete(d);
    toast(act === 'restore' ? `${dates.length}일을 자동값으로 되살렸어요` : `${dates.length}일의 근무 기록을 지웠어요`);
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
  const form = document.createElement('form');
  form.className = 'rec-form';
  const nWork = all.filter(workday).length;
  form.innerHTML = `${kind === 'leave' ? `
    <div class="row-leave">
      <label>근태<select name="leave_h"><option value="0">없음 (지우기)</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === 8 ? 'selected' : ''}>${h === 8 ? '1일' : `${h}시간`}</option>`).join('')}</select></label>
      <label>내용<input name="leave_note" maxlength="60" value="연차" placeholder="예: 연차, 반차, 병가, 여름휴가"></label>
    </div>` : `
    <div class="row-leave">
      <label>출근<input type="time" name="work_in" value="09:00"></label>
      <label>퇴근<input type="time" name="work_out" value="18:00"></label>
    </div>`}
    <label class="to-chk"><input type="checkbox" name="workonly" checked> 주말·공휴일은 빼기 (${nWork}일만)</label>
    <p class="auto">${all.length}일 골랐어요: ${all[0].slice(5).replace('-', '/')} ~ ${all[all.length - 1].slice(5).replace('-', '/')}. ${kind === 'leave' ? '근태만 바꾸고 출퇴근 시각은 그대로 둬요.' : '출퇴근 시각만 바꾸고 근태·제외시간은 그대로 둬요. 비워 둔 칸은 바꾸지 않아요.'}</p>
    <p class="err" hidden></p>
    <div class="acts"><button type="submit" class="rec-btn primary">${all.length}일에 넣기</button></div>`;
  const sheet = openSheet({ title: kind === 'leave' ? '🌴 여러 날 근태' : '🕘 여러 날 출퇴근 시각', body: form });
  const err = form.querySelector('.err');
  const btn = form.querySelector('[type="submit"]');
  const sync = () => {
    const n = form.elements.workonly.checked ? nWork : all.length;
    btn.textContent = `${n}일에 넣기`;
  };
  form.addEventListener('change', sync);
  sync();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const today = R.today || todayStr();
    let dates = form.elements.workonly.checked ? all.filter(workday) : all;
    if (kind === 'times') dates = dates.filter((d) => d <= today);
    if (!dates.length) {
      err.hidden = false;
      err.textContent = kind === 'times' ? '출퇴근 시각은 오늘까지만 넣을 수 있어요.' : '넣을 날짜가 없어요.';
      return;
    }
    const set = kind === 'leave'
      ? { leave_h: Number(form.elements.leave_h.value), leave_note: form.elements.leave_note.value.trim() }
      : { work_in: form.elements.work_in.value || null, work_out: form.elements.work_out.value || null };
    try {
      await busy(btn, () => api('/records/bulk', send('POST', { dates, set })));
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
  const src = { gps: 'GPS', signal: '신호', manual: '수정', watch: '워치' };
  const label = n === 30 ? '1개월' : n === 90 ? '3개월' : '1년';
  const body = `<p class="rec-req">최근 ${label}(${dates[dates.length - 1]} ~ ${dates[0]}) · 기록 ${cnt}일 · 평균 ${avg == null ? '–' : hhmm(avg)}${R.yearReady || n === 30 ? '' : ' · 아직 계산 중이에요'}</p>
    <table class="rec-raw"><thead><tr><th>일어난 날</th><th>취침</th><th>기상</th><th>수면</th><th>출처</th></tr></thead><tbody>${
      rows.length
        ? rows
            .map((r) => {
              const min = sleepMin(r);
              const prev = r.sleep_start != null ? new Date(r.sleep_start * 1000 + 9 * 3600e3).toISOString().slice(5, 10).replace('-', '/') : '';
              return `<tr><td>${r.date.slice(5).replace('-', '/')} (${WEEK[weekday(r.date)]})</td><td>${r.sleep_start != null ? `${prev} ${clock(r.sleep_start)}` : '–'}</td><td>${r.sleep_end != null ? clock(r.sleep_end) : '?'}</td><td><b>${min == null ? '–' : hhmm(min)}</b></td><td>${src[r.sleep_src] || ''}</td></tr>`;
            })
            .join('')
        : '<tr><td colspan="5">아직 기록이 없어요.</td></tr>'
    }</tbody></table>`;
  openSheet({ title: `수면 원자료 · ${label}`, body });
}

function openRawSteps(n) {
  const dates = periodDates(n);
  const rows = dates.map((d) => H().get(d)).filter((r) => r && stepsOf(r) != null);
  const { avg, n: cnt } = stepsAverage(dates, (d) => H().get(d));
  const hit = rows.filter((r) => r.steps >= STEP_GOAL).length;
  const label = n === 30 ? '1개월' : n === 90 ? '3개월' : '1년';
  const body = `<p class="rec-req">최근 ${label} · 기록 ${cnt}일 · 평균 ${avg == null ? '–' : `${won(Math.round(avg))}보`} · 목표(${won(STEP_GOAL)}보) 달성 ${hit}일${cnt ? ` (${Math.round((hit / cnt) * 100)}%)` : ''}</p>
    <table class="rec-raw"><thead><tr><th>날짜</th><th>걸음</th><th>목표</th></tr></thead><tbody>${
      rows.length
        ? rows.map((r) => `<tr><td>${r.date.slice(5).replace('-', '/')} (${WEEK[weekday(r.date)]})</td><td><b>${won(r.steps)}</b></td><td style="color:var(${r.steps >= STEP_GOAL ? '--jade' : '--sun'})">${r.steps >= STEP_GOAL ? '달성' : `${won(STEP_GOAL - r.steps)} 부족`}</td></tr>`).join('')
        : '<tr><td colspan="3">아직 걸음 기록이 없어요. 삼성헬스 연결(HC Webhook)을 마치면 들어와요.</td></tr>'
    }</tbody></table>`;
  openSheet({ title: `걸음 원자료 · ${label}`, body });
}

// ---------- 하루: 근태 · 제외시간 · 시각 고치기 ----------
// kind: 'sleep'(헬스) 또는 'work'(근무) — 고르는 창도 따로 떠요. 저장할 때 다른 쪽 값은 그대로 둬요.
// 앞날(내일부터): 근태만 미리 넣어요. 출퇴근·제외시간은 그날이 되어야 넣을 수 있어요.
function openFutureLeave(date) {
  const r = R.days.get(date) || { date };
  const leave0 = Number(r.leave_h) || 0;
  const form = document.createElement('form');
  form.className = 'rec-form';
  form.innerHTML = `
    <div class="row-leave">
      <label>근태<select name="leave_h"><option value="0">없음</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === leave0 ? 'selected' : ''}>${h === 8 ? '1일' : `${h}시간`}</option>`).join('')}</select></label>
      <label>내용<input name="leave_note" maxlength="60" value="${esc(r.leave_note || '')}" placeholder="예: 연차, 반차, 병가"></label>
    </div>
    <p class="auto">앞날은 근태만 미리 넣을 수 있어요. 출퇴근·제외시간은 그날이 되면 넣어요. '1일'은 그달 근무일수에서 하루, 필수근무시간에서 8시간이 빠져요.</p>
    <p class="err" hidden></p>
    <div class="acts">${leave0 ? '<button type="button" class="rec-btn" data-act="clear">근태 지우기</button>' : ''}<button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({ title: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 근태 (미리)`, body: form });
  const err = form.querySelector('.err');
  const save = async (btn, h, note) => {
    try {
      await busy(btn, () => api(`/records/day/${date}`, send('PUT', { sleep_start: null, sleep_end: null, work_in: null, work_out: null, leave_h: h, leave_note: h ? note : '', extra_min: 0, work_min: null, to_min: 0, edge_skip: 0 })));
      if (h) R.days.set(date, { date, leave_h: h, leave_note: note, future: 1 });
      else R.days.delete(date);
      closeSheet(sheet);
      toast(h ? '근태를 미리 넣었어요' : '근태를 지웠어요');
      render('work');
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const h = Number(form.querySelector('[name="leave_h"]').value) || 0;
    save(form.querySelector('button[type="submit"]'), h, form.querySelector('[name="leave_note"]').value.trim());
  });
  const clr = form.querySelector('[data-act="clear"]');
  if (clr) clr.addEventListener('click', (e) => save(e.currentTarget, 0, ''));
}

function openDay(date, kind = 'work') {
  if (kind === 'work' && date > (R.today || todayStr())) return openFutureLeave(date);
  const W = kind === 'work';
  const r = R.days.get(date) || { date };
  const a = r.auto || {};
  const hol = isHoliday(date);
  const leave0 = Number(r.leave_h) || 0;
  const extra0 = Number(r.extra_min) || 0;
  const form = document.createElement('form');
  form.className = 'rec-form';
  const autoText = (s, e) => (s == null && e == null ? '자동 계산 없음' : `자동: ${s == null ? '?' : clock(s)} → ${e == null ? '?' : clock(e)}`);
  // 다른 쪽(헬스/근무)에서 손으로 고친 값은 그대로 다시 보내요
  const autoOf = (n) => {
    const v = (r.auto || {})[n] ?? null;
    return n === 'work_out' && v != null && r.to_on ? v - (Number(r.to_min) || 0) * 60 : v; // T/O 반영한 날은 T/O 퇴근 보정으로 계산한 값이 자동값
  };
  const keep = (n) => (r[n] == null || r[n] === autoOf(n) ? null : r[n]);
  form.innerHTML = `${W ? `
    <div class="rec-tabs">
      <button type="button" data-tab="leave" aria-pressed="${leave0 > 0}">근태</button>
      <button type="button" data-tab="extra" aria-pressed="${extra0 > 0}">제외시간</button>
    </div>
    <div class="rec-panel" data-panel="leave" ${leave0 ? '' : 'hidden'}>
      <div class="row-leave">
        <label>시간<select name="leave_h"><option value="0">없음</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === leave0 ? 'selected' : ''}>${h === 8 ? '1일' : `${h}시간`}</option>`).join('')}</select></label>
        <label>내용<input name="leave_note" maxlength="60" value="${esc(r.leave_note || '')}" placeholder="예: 연차, 반차, 병가"></label>
      </div>
      <p class="auto">'1일'은 하루를 쉬는 거예요: 그달 근무일수에서 하루 빠지고 필수근무시간에서 8시간 빠져요. 1~7시간은 필수근무시간에서만 그만큼 빠져요.</p>
    </div>
    <div class="rec-panel" data-panel="extra" ${extra0 ? '' : 'hidden'}>
      <div class="row2">
        <label>제외 시간<input name="extra_h" type="number" inputmode="numeric" min="0" max="24" value="${extra0 ? Math.floor(extra0 / 60) : ''}" placeholder="0"></label>
        <label>제외 분<input name="extra_m" type="number" inputmode="numeric" min="0" max="1440" value="${extra0 ? extra0 % 60 : ''}" placeholder="0"></label>
      </div>
      <p class="auto extra-sum"></p>
      <p class="auto">그날 근무시간에서만 더 빼요(기본 휴게시간에 더해져요: 체류 4:29까지 0분, 4:30~8:59 30분, 9시간부터 1시간). 평일일수·필수근무시간에는 영향이 없어요.</p>
    </div>
    <h3>근무 <small class="rec-lbl">${hol ? '주말·공휴일' : '평일'}</small></h3>
    <div class="row2" style="align-items:start">
      <div class="to-wrap"><div class="to-head"><span>출근${r.in_src === 'punch' ? ' <small>🔊 볼륨키</small>' : r.in_src === 'gps' ? ' <small>📍 회사 영역</small>' : ''}</span></div><input type="datetime-local" name="work_in" value="${toLocal(r.work_in)}"><small class="ref" data-ref="work_in"></small>
</div>
      <div class="to-wrap"><div class="to-head"><span>퇴근${r.out_src === 'punch' ? ' <small>🔊 볼륨키</small>' : r.out_src === 'gps' ? ' <small>📍 회사 영역</small>' : ''}</span></div><input type="datetime-local" name="work_out" value="${toLocal(r.work_out)}"><small class="ref" data-ref="work_out"></small>
</div>
    </div>
    <label>최종 근무시간 (시:분) <input name="work_min" inputmode="numeric" placeholder="비우면 출퇴근으로 계산" value="${r.work_min != null ? hhmm(r.work_min) : ''}"></label>
    <p class="auto">${autoText(a.work_in, a.work_out)}${r.work_src === 'cleared' ? ' · <b>지금은 근무 기록을 지운 상태예요</b>' : ''}${r.work_min != null ? ' · 최종 근무시간이 있으면 그 값을 근무시간으로 써요' : ''}</p>
    <button type="button" class="rec-btn" data-act="work-clear" style="margin-bottom:6px">${r.work_src === 'cleared' ? '근무 기록 되살리기' : '이 날 근무 기록 지우기'}</button>` : `
    <h3>수면 <small class="rec-lbl">${esc(date)}에 일어난 잠</small></h3>
    <div class="row2">
      <label>취침<input type="datetime-local" name="sleep_start" value="${toLocal(r.sleep_start)}"></label>
      <label>기상<input type="datetime-local" name="sleep_end" value="${toLocal(r.sleep_end)}"></label>
    </div>
    <p class="auto">${autoText(a.sleep_start, a.sleep_end)}${r.sleep_src === 'signal' ? ' (휴대폰 신호)' : r.sleep_src === 'watch' ? ' (갤럭시 워치)' : ''}</p>
    ${r.stages ? `<p class="auto">수면 단계: 깊은잠 <b>${hhmm(r.stages.deep)}</b> · 렘 <b>${hhmm(r.stages.rem)}</b> · 얕은잠 <b>${hhmm(r.stages.light)}</b> · 깸 ${hhmm(r.stages.awake)}</p>` : ''}
    ${r.hr ? `<p class="auto">심박: 하루 평균 <b>${r.hr.avg}</b> · 가장 낮을 때 <b>${r.hr.min}</b> bpm</p>` : ''}
    <label>걸음 수 <small class="rec-lbl">${r.steps_fixed ? '손으로 고친 값 · 비우면 원래 값으로' : '틀리면 삼성헬스 숫자로 고쳐요'}</small><input name="steps_fix" inputmode="numeric" value="${r.steps != null ? r.steps : ''}" placeholder="예: 15742"></label>`}
    <div class="calc"></div>
    <p class="err" hidden></p>
    <div class="acts"><button type="button" class="rec-btn" data-act="reset">${W ? '근무를 자동값으로' : '수면을 자동값으로'}</button><button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({ title: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 ${W ? '근무' : '헬스'}`, body: form });
  const el = (n) => form.querySelector(`[name="${n}"]`);
  const err = form.querySelector('.err');

  form.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (!tab) return;
    const panel = form.querySelector(`[data-panel="${tab.dataset.tab}"]`);
    panel.hidden = !panel.hidden;
    tab.setAttribute('aria-pressed', String(!panel.hidden));
    // 제외시간을 처음 열면 10분을 기본으로 넣어 둬요
    if (!panel.hidden && tab.dataset.tab === 'extra' && !extraMin()) {
      el('extra_h').value = '0';
      el('extra_m').value = '10';
      showExtra();
      showCalc();
    }
    if (!panel.hidden) panel.querySelector('select, input').focus();
  });
  // 분을 60 넘게 적으면 시간·분으로 나눠 보여 줘요 (예: 90분 → 1시간 30분)
  const extraMin = () => (Math.max(0, Math.floor(Number(el('extra_h').value) || 0)) * 60) + Math.max(0, Math.floor(Number(el('extra_m').value) || 0));
  const showExtra = () => {
    const t = extraMin();
    form.querySelector('.extra-sum').textContent = t ? `= ${Math.floor(t / 60)}시간 ${t % 60}분 빼요` : '';
  };
  // 빈 출퇴근 칸을 누르면 그 날짜로 먼저 채워요 (안 그러면 달력이 오늘 날짜로 열려요)
  if (W)
    for (const [n, hm] of [['work_in', '09:00'], ['work_out', '18:00']])
      el(n).addEventListener('focus', () => {
        if (!el(n).value) el(n).value = `${date}T${hm}`;
      });
  if (W) {
    el('extra_m').addEventListener('change', () => {
      const t = extraMin();
      if (Number(el('extra_m').value) >= 60) {
        el('extra_h').value = Math.floor(t / 60);
        el('extra_m').value = t % 60;
      }
      showExtra();
    });
    form.addEventListener('input', showExtra);
    showExtra();
  }

  // T/O 시간 반영: 켜면 자동 퇴근을 'T/O 퇴근 보정'으로 계산해요(보통 날 보정과 따로 평균). 차이만큼 퇴근 칸을 옮겨요.
  const cfgShift = (Number(R.cfg.out_to_min ?? (Number(R.cfg.out_min) || 0) + 3) || 0) - (Number(R.cfg.out_min) || 0);
  const SHIFT = r.to_on ? Number(r.to_min) || 0 : cfgShift; // 분
  const toOn = () => !!r.to_on;
  if (W && el('to_adj'))
    el('to_adj').addEventListener('change', () => {
      // 앱이 인식한 값이면 T/O만큼 옮기고, 직접 넣은 시각은 그대로 둬요
      const on = el('to_adj').checked;
      const v = fromLocal(el('work_out').value);
      const before = a.work_out != null ? a.work_out - (on ? 0 : SHIFT * 60) : null; // 체크를 바꾸기 전의 자동값
      if (a.work_out != null && (v == null || v === before)) el('work_out').value = toLocal(a.work_out - (on ? SHIFT * 60 : 0));
      showCalc();
    });
  const values = () => {
    if (!W) return { leave_h: Number(r.leave_h) || 0, leave_note: r.leave_note || '', extra_min: Number(r.extra_min) || 0 };
    const leavePanel = !form.querySelector('[data-panel="leave"]').hidden;
    const extraPanel = !form.querySelector('[data-panel="extra"]').hidden;
    return {
      leave_h: leavePanel ? Number(el('leave_h').value) : 0,
      leave_note: leavePanel ? el('leave_note').value.trim() : '',
      extra_min: extraPanel ? extraMin() : 0,
    };
  };
  const showCalc = () => {
    if (!W) {
      const sl = sleepMin({ sleep_start: fromLocal(el('sleep_start').value), sleep_end: fromLocal(el('sleep_end').value) });
      form.querySelector('.calc').innerHTML = `수면 ${sl == null ? '–' : hhmm(sl)}`;
      return;
    }
    const v = values();
    const wm = parseHM(el('work_min').value);
    const rec = { date, work_in: fromLocal(el('work_in').value), work_out: fromLocal(el('work_out').value), extra_min: Number.isNaN(v.extra_min) ? 0 : v.extra_min, work_min: el('work_min').value.trim() && !Number.isNaN(wm) ? wm : null };
    const w = workDay(rec, hol);
    const parts = [];
    if (v.leave_h) parts.push(`근태 ${v.leave_h}시간${v.leave_note ? ` (${esc(v.leave_note)})` : ''}`);
    if (w) {
      parts.push(`출근 ${clock(rec.work_in)} · 퇴근 ${clock(rec.work_out)} · 제외 ${hhmm(w.excl)} · 근무 <b>${hhmm(w.work)}</b>`);
      parts.push(hol ? `특근 ${hhmm(w.special)} · 추가특근 ${hhmm(w.specialExtra)} · 심야 ${hhmm(w.night)}` : `초과 ${hhmm(w.ot)} · 심야 ${hhmm(w.night)}`);
    } else parts.push('근무 –');
    form.querySelector('.calc').innerHTML = parts.join('<br>');
  };
  // 고친 칸 아래에 앱이 인식한 값(수정 전)을 적어 둬요
  const showRef = () => {
    if (!W) return;
    for (const n of ['work_in', 'work_out']) {
      const box = form.querySelector(`[data-ref="${n}"]`);
      if (!box) continue;
      const auto = n === 'work_out' && a.work_out != null && toOn() ? a.work_out - SHIFT * 60 : a[n] ?? null;
      const x = fromLocal(el(n).value);
      box.textContent = x === auto ? '' : auto == null ? '앱 인식 없음' : `수정 전 ${clock(auto)}${n === 'work_out' && toOn() ? ' · T/O' : ''}`;
      box.title = '앱이 위치 기록으로 인식한 시각';
    }
  };
  const showAll = () => {
    showCalc();
    showRef();
  };
  form.addEventListener('input', showAll);
  form.addEventListener('change', showAll);
  form.addEventListener('click', () => setTimeout(showAll, 0));
  showAll();

  const put = async (payload) => {
    const res = await api(`/records/day/${date}`, send('PUT', payload));
    R.days.delete(date);
    closeSheet(sheet);
    const e = res && res.edge;
    if (e && e.changed) {
      R.cfg = { ...R.cfg, in_min: e.in_min, out_min: e.out_min, out_to_min: e.out_to_min, edge_auto: e };
      toast(`저장했어요 · 출퇴근 보정이 출근 +${e.in_min}분, 퇴근 −${e.out_min}분, T/O 퇴근 −${e.out_to_min}분으로 바뀌었어요(오늘부터)`, { ms: 4500 });
    } else toast('저장했어요');
    await reloadAll();
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = values();
    if (Number.isNaN(v.extra_min) || v.extra_min > 1440) {
      err.hidden = false;
      err.textContent = '제외시간은 00:00 모양으로 넣어 주세요.';
      return;
    }
    // 자동값과 같은 시각은 비워 둬서 계속 자동 계산을 따르게 해요.
    const tv = (n) => {
      const x = fromLocal(el(n).value);
      const auto = n === 'work_out' && a.work_out != null && toOn() ? a.work_out - SHIFT * 60 : a[n] ?? null;
      return x === auto ? null : x;
    };
    const btn = form.querySelector('button[type="submit"]');
    if (!W) {
      // 헬스 창: 수면(+걸음 고치기)만 바꾸고 근무 쪽은 그대로
      try {
        const stText = el('steps_fix').value.replace(/[^0-9]/g, '');
        const stNow = stText === '' ? null : Number(stText);
        if (stNow !== (r.steps ?? null) || (r.steps_fixed && stText === '')) await api('/health/fix', send('PUT', { date, steps: stNow }));
        await busy(btn, () =>
          put({ sleep_start: tv('sleep_start'), sleep_end: tv('sleep_end'), work_in: keep('work_in'), work_out: keep('work_out'), work_clear: r.work_src === 'cleared' ? 1 : 0, to_min: r.to_on ? 1 : 0, edge_skip: Number(r.edge_skip) || 0, ...v })
        );
      } catch (ex) {
        err.hidden = false;
        err.textContent = ex.message;
      }
      return;
    }
    try {
      const wi = tv('work_in');
      const wo = tv('work_out');
      // 지운 날은 시각을 새로 넣지 않는 한 계속 지운 상태로 둬요
      const keepClear = r.work_src === 'cleared' && !el('work_in').value && !el('work_out').value ? 1 : 0;
      const wmText = el('work_min').value.trim();
      const wm = wmText ? parseHM(wmText) : null;
      if (wmText && (Number.isNaN(wm) || wm > 1440)) {
        err.hidden = false;
        err.textContent = '최종 근무시간은 10:45 모양으로 넣어 주세요.';
        return;
      }
      await busy(btn, () => put({ sleep_start: keep('sleep_start'), sleep_end: keep('sleep_end'), work_in: wi, work_out: wo, work_clear: keepClear, work_min: wm, to_min: toOn() ? 1 : 0, edge_skip: Number(r.edge_skip) || 0, ...v }));
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
  if (W) form.querySelector('[data-act="work-clear"]').addEventListener('click', async (e) => {
    try {
      await busy(e.currentTarget, () => api('/records/clear', send('POST', { dates: [date], restore: r.work_src === 'cleared' })));
      R.days.delete(date);
      closeSheet(sheet);
      toast(r.work_src === 'cleared' ? '근무 기록을 되살렸어요' : '이 날 근무 기록을 지웠어요');
      await reloadAll();
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
  form.querySelector('[data-act="reset"]').addEventListener('click', async (e) => {
    try {
      await busy(e.currentTarget, () =>
        put(
          W
            ? { sleep_start: keep('sleep_start'), sleep_end: keep('sleep_end'), work_in: null, work_out: null, leave_h: 0, leave_note: '', extra_min: 0, work_min: null }
            : { sleep_start: null, sleep_end: null, work_in: keep('work_in'), work_out: keep('work_out'), work_clear: r.work_src === 'cleared' ? 1 : 0, to_min: r.to_on ? 1 : 0, edge_skip: Number(r.edge_skip) || 0, ...values() }
        )
      );
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
}

async function reloadAll() {
  await Promise.all([loadMonth('sleep'), R.work && loadMonth('work')]);
  loadYear();
}

// ---------- 근무 설정 ----------
function noteHtml(wage, thr) {
  const { y: Y, m: M } = R.cal.work;
  const lim = monthLimits(Y, M, isHoliday, 0, 0);
  const w = `${won(wage)}원`;
  return `<b>① 평일초과근로수당</b> = (평일초과근로시간 - 초과기준시간) x 시급 x 1.5<br>
    &nbsp;&nbsp;※ 평일초과근로시간 = 한 달 평일 근무시간 합계 − 필수근무시간 (진행 중인 달은 어제까지 기준)<br>
    <b>② 휴일근로수당</b> = (휴일근로시간 x 시급 x 1.5) + (휴일초과근로시간 x 시급 x 0.5)<br>    &nbsp;&nbsp;※ 시간(초과기준시간 뺀 평일초과·휴일·휴일초과·심야)은 소수점 둘째 자리에서 올림, 수당은 일의 자리에서 올림 (예: 14.678시간 → 14.7시간)<br>
    &nbsp;&nbsp;※ 휴일초과근로시간은 휴일근로시간이 8시간 이상일 때, 8시간을 뺀 초과근로 시간<br>
    <b>③ 필수근무시간</b> = (평일일수 × 8시간 or 40시간 ÷ 7일 × 월일수) 中 적은 값 - 비근무일수 × 8시간<br>
    &nbsp;&nbsp;※ (근로일수 - 비근무근태(휴가)일수) × 8시간 : 사내 필수근무시간 기준<br>
    &nbsp;&nbsp;※ 40시간 ÷ 7일 × 월일수 : 고용노동부 법정근로시간 변경 기준<br>
    <b>④ 최대근무시간</b> = 52시간 ÷ 7일 x 월일수<br>
    <hr style="border:0;border-top:1px solid var(--rule);margin:8px 0">
    지금 값: 시급 ${w} · 초과기준시간 ${thr}시간<br>
    ${M}월: 평일 ${lim.weekdays}일 × 8 = ${hhmm(lim.byDays * 60)}, 40 ÷ 7 × ${lim.days} = ${hhmm(lim.byLaw * 60)} → 적은 값 ${hhmm(Math.min(lim.byDays, lim.byLaw) * 60)} − 근태시간 · 최대 ${hhmm(lim.max * 60)}<br>
    심야(22시 이후): 8시간을 넘긴 시간이면 초과 1.5배(①, 초과기준시간 적용) + 심야 0.5배 = 시급의 2배예요. 8시간 안이면 심야 0.5배만 더해져요.<br>
    근태: 8시간 = 하루 휴가(근무일수와 필수근무시간에서 빠짐), 8시간 미만 = 필수근무시간에서만 그 시간만큼 빠짐.<br>
    제외시간: 그날 근무시간에서만 빠져요(기본 휴게시간에 더해짐 — 체류 4:29까지 0분, 4:30~8:59 30분, 9시간부터 1시간).`;
}

// 마지막 자동 보정 결과 한 줄
function edgeInfo(cfg) {
  const a = cfg.edge_auto;
  if (cfg.auto_edge === false) return '자동 보정 꺼짐 · 위 값을 그대로 써요.';
  if (!a) return '아직 자동 보정 기록이 없어요. 10/28 퇴근부터 근무한 날이 쌓이면 반영돼요.';
  const one = (n, ed, avg, v, sign) => (n ? `${n}일(고친 날 ${ed}일) 평균 ${sign}${avg}분 → ${sign}${v}분` : '기록 없음');
  return `${Number(a.at.slice(5, 7))}/${Number(a.at.slice(8))} 자동 보정 · 출근 ${one(a.n_in, a.edited_in, a.avg_in, a.in_min, '+')} · 퇴근 ${one(a.n_out, a.edited_out, a.avg_out, a.out_min, '−')}${a.out_to_min != null ? ` · T/O 퇴근 ${one(a.n_to, a.edited_to, a.avg_to, a.out_to_min, '−')}` : ''}`;
}

function openSettings() {
  const cfg = R.cfg;
  let areas = (cfg.areas || []).map((x) => JSON.parse(JSON.stringify(x)));
  const form = document.createElement('form');
  form.className = 'rec-form';
  form.innerHTML = `
    <div class="row2">
      <label>시급 (원)<input name="wage" inputmode="numeric" value="${won(cfg.wage)}"></label>
      <label>초과기준시간 (시간)<input name="threshold" type="number" min="0" max="300" step="0.5" value="${cfg.threshold}"></label>
    </div>
    <p class="hint" style="margin:-4px 0 10px">💰 급여 명세서에 연봉계약서를 넣으면 계약기간 달은 계약서 시급을 써요(회사 엑셀 시급이 있으면 그 값). 이 시급은 그 밖의 달에 써요.</p>
    <h3>출근·퇴근 시각 보정</h3>
    <div class="row3">
      <label>출근 + (분)<input name="in_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.in_min ?? 3}"></label>
      <label>퇴근 − (분)<input name="out_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.out_min ?? 3}"></label>
      <label>T/O 퇴근 − (분)<input name="out_to_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.out_to_min ?? (Number(cfg.out_min ?? 3) + 3)}"></label>
    </div>
    <p class="auto">출근 = 영역에 들어온 시각 + 분 · 퇴근 = 영역을 벗어난 시각 − 분. T/O 시간을 넣은 날은 'T/O 퇴근' 값을 쓰고, 자동 보정도 T/O 날끼리만 따로 평균내요.</p>
    <label class="auto-row" style="display:flex;align-items:center;gap:8px;flex-direction:row"><input type="checkbox" name="auto_edge" ${cfg.auto_edge !== false ? 'checked' : ''} style="width:20px;height:20px;flex:none"> <span>직접 고친 출퇴근 시각으로 <b>자동 보정</b> (10/28부터 누적, 30일 넘으면 최근 30일 평균)</span></label>
    <p class="auto edge-info">${edgeInfo(cfg)}</p>
    <p class="auto">주차장에서 사무실까지 걷는 시간처럼, 영역 경계와 실제 태깅 사이의 시간이에요(0~60분). 바뀌면 <b>그날부터</b> 적용되고, 지난 날짜의 기록(자동·직접 고친 값 모두)은 그대로예요. 자동 보정은 출퇴근 시각을 고칠 때마다, 그리고 매일 새벽에 다시 계산해요. 10/28 퇴근부터 근무한 모든 날을 평균내요. 고친 날은 고친 만큼의 차이로, 고치지 않은 날은 자동값이 맞은 날(그날 보정값 그대로)로 넣어요. 30일이 넘으면 오늘 기준 최근 30일만 써요.</p>
    <h3>과거 근무시간 가져오기</h3>
    <p class="auto">엑셀의 <b>'일일 근무시간'</b>(날짜·근무시간) 시트는 그날 <b>최종 근무시간</b>으로, <b>'월별 근무시간'</b>(시급·필수·최대·오티비) 시트는 그달 회사 기준 값으로 한꺼번에 넣어요. 다시 넣으면 같은 날짜는 새 값으로 바뀌어요.</p>
    <button type="button" class="rec-btn" data-act="work-import">📥 근무시간 엑셀 고르기</button><input type="file" name="work-file" accept=".xlsx" hidden>
    <p class="auto work-import-st"></p>
    <h3>근무지 영역</h3>
    <p class="auto">지도에서 사업장 테두리를 따라 점을 찍어 그려요. 여러 곳을 넣으면 어느 곳이든 들어오면 출근, 마지막으로 나간 시각이 퇴근이에요.</p>
    <div class="rec-areas"></div>
    <button type="button" class="rec-btn" data-act="area-add">+ 근무지 그리기</button>
    <h3>참고사항</h3>
    <div class="rec-formula"></div>
    <p class="err" hidden></p>
    <div class="acts"><span></span><button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({ title: '근무 설정', body: form });
  const el = (n) => form.querySelector(`[name="${n}"]`);
  const err = form.querySelector('.err');
  const wageNum = () => Number(el('wage').value.replace(/\D/g, '')) || 0;
  const showAreas = () => {
    form.querySelector('.rec-areas').innerHTML = areas.length
      ? areas
          .map(
            (x, i) => `<div class="rec-area"><span><b>${esc(x.name)}</b> <small>${esc(areaText(x))}</small></span>
            <button type="button" data-area-edit="${i}">고치기</button><button type="button" data-area-del="${i}">삭제</button></div>`
          )
          .join('')
      : '<p class="auto">아직 근무지가 없어요.</p>';
  };
  const showNote = () => {
    form.querySelector('.rec-formula').innerHTML = noteHtml(wageNum(), Number(el('threshold').value) || 0);
  };
  showAreas();
  showNote();
  el('wage').addEventListener('input', () => {
    const d = el('wage').value.replace(/\D/g, '').slice(0, 8);
    el('wage').value = d ? Number(d).toLocaleString('ko-KR') : '';
    showNote();
  });
  el('threshold').addEventListener('input', showNote);

  form.querySelector('[name="work-file"]').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importWorkBook(f, form.querySelector('.work-import-st'));
  });
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="work-import"]')) return form.querySelector('[name="work-file"]').click();
    if (e.target.closest('[data-act="area-add"]')) {
      if (areas.length >= 10) return toast('근무지는 10곳까지 넣을 수 있어요.');
      return openAreaEditor(null, (x) => {
        areas.push(x);
        showAreas();
      });
    }
    const ed = e.target.closest('[data-area-edit]');
    if (ed) {
      const i = Number(ed.dataset.areaEdit);
      return openAreaEditor(areas[i], (x) => {
        areas[i] = x;
        showAreas();
      });
    }
    const del = e.target.closest('[data-area-del]');
    if (del) {
      areas.splice(Number(del.dataset.areaDel), 1);
      showAreas();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inMin = Number(el('in_min').value);
    const outMin = Number(el('out_min').value);
    const outToMin = Number(el('out_to_min').value);
    if (![inMin, outMin, outToMin].every((v) => Number.isInteger(v) && v >= 0 && v <= 60)) {
      err.hidden = false;
      err.textContent = '출근·퇴근 보정은 0~60분으로 넣어 주세요.';
      return;
    }
    const payload = { wage: wageNum(), threshold: Number(el('threshold').value), areas, in_min: inMin, out_min: outMin, out_to_min: outToMin, auto_edge: el('auto_edge').checked };
    const btn = form.querySelector('button[type="submit"]');
    try {
      await busy(btn, async () => {
        R.cfg = await api('/records/config', send('PUT', payload));
        // 근무지가 바뀌면 출퇴근을 다시 계산해요. 보정값만 바뀌면 오늘·어제만 새로 계산돼요.
        R.days.clear();
        closeSheet(sheet);
        toast('저장했어요');
        await reloadAll();
      });
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
}

// ---------- 과거 근무시간 엑셀 ----------
// '일일 근무시간': [_, 날짜, 근무시간(시:분)] · '월별 근무시간': [_, '23년 1월', 시급, 필수, 최대, 오티비시간, 평일오티비(원)]
const xlDate = (v) => {
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = String(v || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
  return m ? `${m[1]}-${pad2(m[2])}-${pad2(m[3])}` : '';
};
const xlMin = (v) => {
  if (typeof v === 'number') return Math.round((v % 1 === 0 && v > 1 ? v / 24 : v % 1) * 1440); // 시간 값(하루의 몇 분의 1)
  const m = String(v || '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
export function parseWorkBook(sheets) {
  const days = [];
  const months = [];
  for (const [name, aoa] of Object.entries(sheets)) {
    const head = aoa.findIndex((r) => r && r.some((c) => /날짜|세부내역/.test(String(c || ''))));
    if (head < 0) continue;
    const H = aoa[head].map((c) => String(c || '').replace(/\s/g, ''));
    if (H.some((h) => h === '날짜')) {
      const cd = H.indexOf('날짜');
      const cw = H.findIndex((h) => /근무시간/.test(h));
      for (const r of aoa.slice(head + 1)) {
        if (!r || r[cd] == null || r[cd] === '') continue;
        const date = xlDate(r[cd]);
        const min = xlMin(r[cw]);
        if (date && Number.isFinite(min) && min >= 0 && min <= 1440) days.push({ date, min });
      }
    } else if (H.some((h) => h === '세부내역')) {
      const ci = (re) => H.findIndex((h) => re.test(h));
      const c = { k: ci(/세부내역/), wage: ci(/시급/), req: ci(/필수/), max: ci(/최대/), ot: ci(/오티비발생|오티비\(시|발생근무/), pay: ci(/평일오티비|오티비\(원/) };
      for (const r of aoa.slice(head + 1)) {
        const m = String((r && r[c.k]) || '').match(/(\d{2,4})\s*년\s*(\d{1,2})\s*월/);
        if (!m) continue;
        const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
        const n = (i) => (i >= 0 && r[i] !== '' && r[i] != null && Number.isFinite(Number(r[i])) ? Number(r[i]) : null);
        months.push({ ym: `${y}-${pad2(m[2])}`, wage: n(c.wage), required: n(c.req), max: n(c.max), ot: n(c.ot), pay: n(c.pay) });
      }
    }
    void name;
  }
  return { days, months };
}
async function importWorkBook(file, st) {
  st.textContent = '읽는 중이에요…';
  try {
    const { loadXlsx } = await import('./bankimport.js');
    const X = await loadXlsx();
    const wb = X.read(await file.arrayBuffer(), { cellDates: false });
    const sheets = {};
    for (const n of wb.SheetNames) sheets[n] = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
    const { days, months } = parseWorkBook(sheets);
    if (!days.length && !months.length) {
      st.textContent = "'일일 근무시간'(날짜·근무시간)이나 '월별 근무시간'(세부내역·시급…) 표를 찾지 못했어요.";
      return;
    }
    const range = days.length ? `${days[0].date} ~ ${days[days.length - 1].date}` : '';
    st.textContent = `일일 ${days.length}일(${range}) · 월별 ${months.length}달 넣는 중…`;
    for (let i = 0; i < days.length; i += 1000) await api('/records/import', send('POST', { days: days.slice(i, i + 1000), months: i === 0 ? months : [] }));
    if (!days.length) await api('/records/import', send('POST', { days: [], months }));
    st.textContent = `넣었어요: 일일 ${days.length}일 · 월별 ${months.length}달. 달력에 바로 반영돼요.`;
    toast('과거 근무시간을 넣었어요');
    R.days.clear();
    await reloadAll();
  } catch (err) {
    st.textContent = `넣지 못했어요: ${err.message || err}`;
  }
}

// 지도에 근무지 테두리 그리기. 점을 차례로 찍으면 다각형이 돼요.
async function openAreaEditor(area, onDone) {
  const box = document.createElement('div');
  box.className = 'rec-form';
  box.innerHTML = `
    <label>이름<input name="aname" maxlength="40" value="${esc(area ? area.name : '')}" placeholder="예: 기흥사업장"></label>
    <div class="co-row"><input name="aq" placeholder="지도 옮기기: 장소 이름 (예: 삼성전자 기흥)" autocomplete="off"><button type="button" class="rec-btn" data-act="a-find">찾기</button></div>
    <div class="co-list"></div>
    <div class="rec-amap" aria-label="근무지 그리기 지도"></div>
    <p class="auto">지도를 눌러 사업장 테두리를 따라 점을 차례로 찍어 주세요(3개 이상). 마지막 점은 첫 점과 자동으로 이어져요. GPS 흔들림을 감안해 그려 주세요. 선 안쪽만 영역으로 보고, 연달아 2개 이상 찍혀야 영역에 있었던 것으로 봐요.</p>
    <p class="err" hidden></p>
    <div class="acts"><div style="display:flex;gap:6px"><button type="button" class="rec-btn" data-act="a-undo">되돌리기</button><button type="button" class="rec-btn" data-act="a-clear">모두 지우기</button></div>
      <button type="button" class="rec-btn primary" data-act="a-done">완료</button></div>`;
  const sheet = openSheet({ title: area ? '근무지 고치기' : '근무지 그리기', body: box });
  const err = box.querySelector('.err');
  let pts = area && area.pts ? area.pts.map((p) => [p[0], p[1]]) : [];
  let found = [];
  let L;
  try {
    L = await loadLeaflet();
  } catch (ex) {
    err.hidden = false;
    err.textContent = ex.message;
    return;
  }
  const map = L.map(box.querySelector('.rec-amap'), { zoomSnap: 0.5 });
  // 국내 지도(브이월드)가 막혀도 그릴 수 있게 MapTiler 지도를 써요.
  L.tileLayer('/api/tiles/maptiler/{z}/{x}/{y}', { maxZoom: 18, attribution: 'MapTiler' }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  const draw = () => {
    layer.clearLayers();
    if (pts.length >= 2) L.polygon(pts, { color: '#1d4fa8', weight: 2, fillColor: '#1d4fa8', fillOpacity: 0.15, interactive: false }).addTo(layer);
    pts.forEach((p) => L.circleMarker(p, { radius: 5, color: '#1d4fa8', weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(layer));
  };
  if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] });
  else if (area && area.circle) map.setView([area.circle.lat, area.circle.lng], 15);
  else map.setView([37.22, 127.07], 12);
  map.on('click', (e) => {
    pts.push([Math.round(e.latlng.lat * 1e6) / 1e6, Math.round(e.latlng.lng * 1e6) / 1e6]);
    draw();
  });
  draw();
  setTimeout(() => map.invalidateSize(), 300);

  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="a-undo"]')) {
      pts.pop();
      return draw();
    }
    if (e.target.closest('[data-act="a-clear"]')) {
      pts = [];
      return draw();
    }
    if (e.target.closest('[data-act="a-find"]')) {
      const q = box.querySelector('[name="aq"]').value.trim();
      if (!q) return toast('장소 이름을 적어 주세요.');
      const list = box.querySelector('.co-list');
      list.innerHTML = '<p class="auto">찾는 중…</p>';
      try {
        found = await api(`/places/search?q=${encodeURIComponent(q)}`);
        list.innerHTML = found.length
          ? found
              .slice(0, 6)
              .map((f, i) => `<button type="button" class="co-pick" data-pick="${i}"><b>${esc(f.name)}</b> · ${esc(f.road || f.address)}</button>`)
              .join('')
          : '<p class="auto">찾지 못했어요.</p>';
      } catch (ex) {
        list.innerHTML = `<p class="err">${esc(ex.message)}</p>`;
      }
      return;
    }
    const pick = e.target.closest('[data-pick]');
    if (pick && found[Number(pick.dataset.pick)]) {
      const f = found[Number(pick.dataset.pick)];
      map.setView([f.lat, f.lng], 16);
      box.querySelector('.co-list').innerHTML = '';
      if (!box.querySelector('[name="aname"]').value.trim()) box.querySelector('[name="aname"]').value = f.name;
      return;
    }
    if (e.target.closest('[data-act="a-done"]')) {
      const name = box.querySelector('[name="aname"]').value.trim();
      if (!name) {
        err.hidden = false;
        err.textContent = '이름을 적어 주세요.';
        return;
      }
      if (pts.length < 3) {
        err.hidden = false;
        err.textContent = '테두리 점을 3개 이상 찍어 주세요.';
        return;
      }
      onDone({ name, pts });
      closeSheet(sheet);
      toast('근무지를 넣었어요. 설정에서 저장을 눌러 주세요.');
    }
  });
}

// ---------- 삼성헬스 '개인 데이터 다운로드' 파일로 지난 기록 한 번에 넣기 (내 것만) ----------
function openShImport() {
  const box = document.createElement('div');
  box.className = 'form';
  box.innerHTML = `
    <p class="hint" style="margin:0">HC Webhook은 최근 기록만 보내서, 그 전 기록은 삼성헬스에서 꺼낸 파일로 한 번만 넣어요. <b>내 기록으로만</b> 저장되고, 이미 들어온 날은 그대로 둬요.</p>
    <ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.6">
      <li>삼성헬스 → 설정 → <b>개인 데이터 다운로드</b> → 다운로드</li>
      <li>아래 버튼을 눌러 <b>다운로드 → Samsung Health → samsunghealth_…</b> 폴더에서 이 3개를 골라요. 폴더를 <b>zip으로 압축한 파일 하나</b>를 골라도 돼요 (필요한 것만 읽어요)
        <br><small>com.samsung.shealth.<b>sleep</b>.…csv · com.samsung.shealth.<b>step_daily_trend</b>.…csv · com.samsung.health.<b>weight</b>.…csv</small></li>
    </ol>
    <input type="file" name="shf" accept=".zip,.csv,application/zip,text/csv,text/comma-separated-values,*/*" multiple hidden>
    <button type="button" class="btn wide" data-act="pick">📁 파일 고르기</button>
    <div class="sh-sum"></div>`;
  const sh = openSheet({ title: '📥 삼성헬스 지난 기록 가져오기', body: box });
  const inp = $('[name="shf"]', box);
  let parsed = null;
  inp.onchange = async () => {
    const sum = $('.sh-sum', box);
    sum.innerHTML = '<p class="hint">읽는 중…</p>';
    try {
      const { parseSamsungHealth, kindOfFile } = await import('./shealthparse.js');
      const files = [];
      for (const f of inp.files) {
        if (/\.zip$/i.test(f.name)) {
          // 압축 파일이면 안에서 수면·걸음·체중 CSV만 꺼내요
          sum.innerHTML = '<p class="hint">압축 푸는 중…</p>';
          const JSZip = await loadZip();
          const zip = await JSZip.loadAsync(f);
          for (const e of Object.values(zip.files)) if (!e.dir && kindOfFile(e.name)) files.push({ name: e.name, text: await e.async('string') });
        } else if (kindOfFile(f.name)) files.push({ name: f.name, text: await f.text() });
      }
      parsed = parseSamsungHealth(files);
      const { sleep, steps, body } = parsed;
      const kd = (t) => new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10);
      const range = (a, b) => (a ? `${a} ~ ${b}` : '-');
      const nights = new Set(sleep.map((x) => kd(x.end))).size;
      const lastSteps = steps.slice(-3).map((x) => `${x.date.slice(5)} 👣${x.count.toLocaleString()}`).join(' · ');
      const lastSleep = sleep.slice(-2).map((x) => `${kd(x.start).slice(5)} ${clock(x.start)}~${clock(x.end)}`).join(' · ');
      sum.innerHTML = parsed.files.length
        ? `<div style="border:1px solid var(--rule);border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.7">
            <div>😴 수면 <b>${nights}일</b> (${sleep.length}건) <small class="hint">${range(sleep[0] && kd(sleep[0].start), sleep.length && kd(sleep[sleep.length - 1].end))}</small></div>
            <div>👣 걸음 <b>${steps.length}일</b> <small class="hint">${range(steps[0] && steps[0].date, steps.length && steps[steps.length - 1].date)}</small></div>
            <div>⚖️ 체중·체지방 <b>${body.length}건</b></div>
            <small class="hint">최근 확인: ${esc(lastSleep || '수면 없음')}<br>${esc(lastSteps || '걸음 없음')}</small>
            <small class="hint" style="display:block">읽은 파일: ${parsed.files.map((f) => esc(f.name)).join(', ')}</small>
            ${!steps.length ? parsed.files.filter((f) => /steps/.test(f.kind)).map((f) => `<details style="margin-top:6px"><summary class="hint">걸음 파일 내용 보기 (캡처해서 보내 주세요)</summary><small style="display:block;overflow-wrap:anywhere;font-size:11px">${esc(f.name)} · ${f.rows}줄<br>열: ${esc(f.cols.join(', '))}<br>첫 줄: ${esc(JSON.stringify(f.first).slice(0, 600))}</small></details>`).join('') : ''}
          </div>
          <p class="hint">위 최근 값이 삼성헬스 화면과 맞는지 한 번 보고 넣어 주세요.</p>
          <button type="button" class="btn primary wide" data-act="go" ${sleep.length + steps.length + body.length ? '' : 'disabled'}>내 기록으로 넣기</button>`
        : '<p class="gh-err">수면·걸음·체중 파일을 찾지 못했어요. 파일 이름에 sleep, step_daily_trend, weight가 들어간 CSV를 골라 주세요.</p>';
    } catch (err) {
      sum.innerHTML = `<p class="gh-err">${esc(err.message)}</p>`;
    }
  };
  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="pick"]')) return inp.click();
    const go = e.target.closest('[data-act="go"]');
    if (!go || !parsed) return;
    try {
      const tot = { sleep: 0, steps: 0, body: 0 };
      await busy(go, async () => {
        const N = 1000;
        const n = Math.max(parsed.sleep.length, parsed.steps.length, parsed.body.length);
        for (let i = 0; i < n; i += N) {
          go.textContent = `넣는 중… ${Math.min(100, Math.round((i / n) * 100))}%`;
          const r = await api('/health/import', send('POST', { sleep: parsed.sleep.slice(i, i + N), steps: parsed.steps.slice(i, i + N), body: parsed.body.slice(i, i + N) }));
          for (const k of Object.keys(tot)) tot[k] += r.saved[k] || 0;
        }
      });
      toast(`넣었어요: 수면 ${tot.sleep}건 · 걸음 ${tot.steps}일 · 체중 ${tot.body}건 (이미 있던 날은 그대로)`, { sticky: true });
      closeSheet(sh);
      R.days.clear();
      R.yearReady = false;
      await loadMonth('sleep');
      loadYear();
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
}

// 압축 풀기 도구 (처음 한 번만 받아요)
let zipJob = null;
const loadZip = () =>
  (zipJob ||= new Promise((resolve, reject) => {
    if (window.JSZip) return resolve(window.JSZip);
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    sc.onload = () => resolve(window.JSZip);
    sc.onerror = () => {
      zipJob = null;
      reject(new Error('압축 풀기 도구를 받지 못했어요. 인터넷 연결을 확인하거나 CSV 파일을 직접 골라 주세요.'));
    };
    document.head.appendChild(sc);
  }));

// ---------- 관리자: Health 달력에서 볼 사람 고르기 ----------
function whoPickHtml() {
  if (!R.admin) return '';
  const others = (store.members || []).filter((m) => m.dev_key && m.id !== store.me.member_id);
  if (!others.length) return '';
  return `<select class="rec-who" aria-label="볼 사람">
    <option value="">${esc(store.me.name || '나')} (나)</option>
    ${others.map((m) => `<option value="${esc(m.id)}">${esc(m.emoji || '')} ${esc(m.name)}</option>`).join('')}
  </select>`;
}
async function setWho(id) {
  R.who = id;
  R.other = new Map();
  R.otherReady = false;
  const box = $('[data-kind="sleep"]', R.box);
  box.classList.toggle('other', !!id);
  await loadMonth('sleep');
  if (!id) return renderAverages();
  try {
    const today = R.today || todayStr();
    await fetchRange(addDays(today, -364), today, id);
    if (R.who === id) R.otherReady = true;
  } catch (err) {
    console.error(err);
  }
  if (R.who === id) renderAverages();
}
