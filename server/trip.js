// 나의 기록장 — 여행일정 탭 (trip.js)
// 왼쪽: 여행 계획이 누적되는 목록 (맨 위 '여행계획 추가'). 계획을 열면 세부일정 또는 Overview가 같은 칸에 보여요.
// 오른쪽: 여행 지도 (tripmap.js) — 국내 시·군·구 / 해외 나라별로 다녀온 곳을 색으로 칠해요.
// 여행 계획은 여행일정 탭에만 있어요 (내 캘린더 일정에는 넣지 않아요).
// 보기는 모두 가능하고, 계획·일정 등록·수정·삭제는 기록하기 권한이 있는 사람만 할 수 있어요. (실제 차단은 서버가 해요)
import { $, $$, esc, api, send, injectStyle, can, toast, openSheet, closeSheet, confirmSheet, busy, dataChanged, store } from './core.js';
import { openPlanner, openAlts, openManual, openRecord, travel, travelText, stayFor, CSS as TQ_CSS } from './tripplan.js';
import { mountRecordMap } from './tripmap.js';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const ROW = 44; // 1시간 높이(px)
const pad = (n) => String(n).padStart(2, '0');
const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const hourLabel = (h) => (h >= 24 ? '자정' : `${pad(h)}:00`);

const S = {
  plans: [],
  plan: null, // 지금 열린 계획 (items 포함)
  view: 'detail', // 'detail' | 'overview'
  mode: 'plan', // 세부일정: 'plan' 계획 | 'log' 실제 기록
  day: 0,
  ovResults: [], // Overview에서 찾은 장소 목록
  ovPlace: null, // Overview에서 고른 장소
};
let MAP = null; // 오른쪽 지도 (tripmap.js)

const CSS = `
.tp-modes{display:flex;gap:0;margin:8px 0;border:1px solid var(--rule);border-radius:12px;overflow:hidden}
.tp-modes button{flex:1;appearance:none;border:0;background:var(--paper);color:var(--ink-2);font:inherit;font-weight:700;padding:9px 6px;cursor:pointer}
.tp-modes button[aria-pressed="true"]{background:var(--ink);color:var(--paper)}
.tp{padding:4px 0 28px}
.tp-wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:16px;align-items:start}
.tp-left{min-width:0}
.tp-right{position:sticky;top:12px;min-width:0}
@media (max-width:919px){.tp-wrap{grid-template-columns:minmax(0,1fr)}.tp-right{position:static;order:-1}}
.tp h1{margin:0;font-size:22px}
.tp-sub{margin:4px 0 10px;font-size:13px;color:var(--ink-3);line-height:1.5}
.tp-msg{color:var(--ink-3);font-size:13.5px}
.tp-btn{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:40px;padding:0 14px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tp-btn.primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tp-btn.danger{color:var(--warn)}
.tp-btn:disabled{opacity:.5}
.tp-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.tp-add{appearance:none;width:100%;text-align:left;display:grid;gap:2px;border:1.5px dashed var(--rule);background:var(--sheet);color:var(--ink);border-radius:14px;padding:14px;font:inherit;cursor:pointer;margin-top:4px}
.tp-add b{font-size:16px}
.tp-add small{font-size:12.5px;color:var(--ink-3)}
.tp-add .tp-plus{font-size:22px;line-height:1;color:var(--jade, #2f8f6a)}
.tp-cards{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.tp-card{border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:14px;padding:12px 14px;display:grid;gap:3px}
.tp-card-head{display:grid;gap:2px}
.tp-card-head span{font-size:13px;color:var(--ink-2)}
.tp-card small{font-size:12px;color:var(--ink-3)}
.tp-card-btns{display:flex;gap:8px;margin-top:8px}
.tp-card-btns .tp-btn{flex:1}
.tp-memo{font-size:13.5px;color:var(--ink-2);white-space:pre-wrap;margin:6px 0}
.tp-seg{display:flex;gap:6px;margin:10px 0 4px}
.tp-seg button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:12px;min-height:40px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tp-seg button[aria-selected="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tp-days{display:flex;gap:6px;overflow-x:auto;padding:4px 0 8px;scrollbar-width:none;max-width:100%}
.tp-days::-webkit-scrollbar{display:none}
.tp-chip{flex:none;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:36px;padding:0 12px;font:inherit;font-size:14px;cursor:pointer}
.tp-chip[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tp-scroll{overflow:auto;max-height:64vh;border:1px solid var(--rule);border-radius:14px;background:var(--sheet);max-width:100%;contain:inline-size}
.tp-table{display:grid;grid-template-columns:48px minmax(0,1fr);position:relative}
.tp-times{position:sticky;left:0;z-index:2;background:var(--sheet)}
.tp-times div{box-sizing:border-box;height:${ROW}px;padding:3px 6px 0 0;text-align:right;font-size:11px;color:var(--ink-3);border-top:1px solid var(--rule)}
.tp-times div:first-child{border-top:0}
.tp-col{position:relative;min-width:0;border-left:1px solid var(--rule)}
.tp-hour{position:absolute;left:0;right:0;height:${ROW}px;box-sizing:border-box;border-top:1px solid var(--rule);background:none;border-left:0;border-right:0;border-bottom:0;padding:0;margin:0;font:inherit;cursor:default}
.tp-hour.add{cursor:pointer}
.tp-hour.add:active{background:var(--paper)}
.tp-item{position:absolute;z-index:1;box-sizing:border-box;border:0;border-left:4px solid var(--jade, #2f8f6a);border-radius:8px;background:color-mix(in srgb,var(--jade, #2f8f6a) 18%,var(--paper));color:var(--ink);font:inherit;font-size:12px;text-align:left;padding:2px 5px;overflow:hidden;cursor:pointer;line-height:1.3;margin:0}
.tp-item b{display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tp-item.sug{border:1.5px dashed #c98a1b;border-left:4px solid #e0a43a;background:color-mix(in srgb,#f4c46b 16%,var(--paper));opacity:.92}
.tp-sugbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0 8px}
.tp-sugbar .tp-btn{min-height:34px;font-size:13px;padding:0 10px}
.tp-opt{display:grid;gap:12px}
.tp-opt h4{margin:6px 0 0;font-size:14px}
.tp-chips{display:flex;flex-wrap:wrap;gap:6px}
.tp-chips button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:999px;padding:7px 12px;font:inherit;font-size:13.5px;cursor:pointer}
.tp-chips button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tp-num{display:flex;align-items:center;gap:8px}
.tp-num button{width:34px;height:34px;border-radius:50%;border:1px solid var(--rule);background:var(--paper);font-size:18px;cursor:pointer}
.tp-num b{min-width:22px;text-align:center}
.tp-maplinks{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.tp-maplinks a{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--rule);border-radius:10px;padding:6px 10px;text-decoration:none;color:var(--ink);font-size:13px;font-weight:600}
.tp-item span{display:block;color:var(--ink-2);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tp-hint{margin:10px 2px 0;font-size:12.5px;color:var(--ink-3);line-height:1.5}
.tp-form label{display:grid;gap:4px;font-size:13px;color:var(--ink-2);margin-bottom:10px}
.tp-form input,.tp-form select,.tp-form textarea{font:inherit;font-size:15px;padding:9px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);width:100%;box-sizing:border-box}
.tp-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tp-field{display:grid;gap:4px;margin-bottom:10px}
.tp-lbl{font-size:13px;color:var(--ink-2)}
.tp-picked{font-size:12.5px;color:var(--ink-3);margin:2px 0 0}
.tp-city-list,.tp-pl-box{display:grid;gap:4px;margin-top:4px}
.tp-pl{appearance:none;text-align:left;border:1px solid var(--rule);background:var(--paper);border-radius:10px;padding:8px 10px;font:inherit;color:var(--ink);cursor:pointer;display:grid;gap:2px}
.tp-pl span{font-size:12px;color:var(--ink-3)}
.tp-pl-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.tp-links{display:grid;gap:6px;margin-bottom:10px}
.tp-link-row{display:flex;gap:6px}
.tp-link-row input{flex:1;min-width:0}
.tp-x{appearance:none;border:1px solid var(--rule);background:var(--paper);border-radius:10px;min-width:40px;font:inherit;cursor:pointer;color:var(--ink-3)}
.tp-actions{display:flex;justify-content:space-between;gap:8px;margin-top:6px}
.tp-err{color:var(--warn);font-size:13.5px;margin:0 0 8px}
.tp-ov-search{display:flex;gap:6px;margin:6px 0 8px}
.tp-ov-search input{flex:1;min-width:0;font:inherit;font-size:15px;padding:9px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
.tp-ov-list{margin-bottom:8px}
.tp-mapmsg{margin:6px 2px 0;font-size:12.5px;color:var(--ink-3);line-height:1.5}
.tp-place{margin-top:10px;border:1px solid var(--rule);border-radius:12px;padding:10px 12px;background:var(--sheet)}
.tp-place b{font-size:16px}
.tp-place p{margin:6px 0 0;font-size:13.5px;line-height:1.5}
.tp-place a{color:var(--ink);text-decoration:underline;word-break:break-all}
.tp-cat{font-size:12px;color:var(--ink-3);margin-left:6px}
.tp-detail p{margin:6px 0;font-size:14.5px;line-height:1.5}
.tp-detail a{color:var(--ink);text-decoration:underline;word-break:break-all}
`;

export async function mount(panel) {
  injectStyle('trip-css', CSS);
  injectStyle('tripplan-css', TQ_CSS);
  panel.innerHTML = `<div class="tp-wrap"><div class="tp-left"></div><div class="tp-right"></div></div>`;
  const left = $('.tp-left', panel);
  left.addEventListener('click', (e) => onClick(e, left));
  try {
    MAP = await mountRecordMap($('.tp-right', panel));
  } catch {
    MAP = null;
  }
  await loadPlans(left);
  if (MAP) MAP.invalidate();
}

// 계획 목록을 다시 받고, 오른쪽 지도도 새로 칠해요.
async function reloadPlans() {
  try {
    S.plans = await api('/plans');
  } catch (err) {
    toast(err.message);
  }
  if (MAP) MAP.setPlans(S.plans);
}

async function loadPlans(left) {
  await reloadPlans();
  if (S.plan) return openPlan(left, S.plan.id, S.view);
  renderList(left);
}

// ---------- 날짜·표시 도우미 ----------
const dayList = (start, end) => {
  const out = [];
  const t = new Date(`${start}T00:00:00Z`);
  for (;;) {
    const s = t.toISOString().slice(0, 10);
    out.push(s);
    if (s >= end) break;
    t.setUTCDate(t.getUTCDate() + 1);
  }
  return out;
};
const dayLabel = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}(${DAYS[new Date(`${s}T00:00:00Z`).getUTCDay()]})`;
const placeText = (p) => [p.country, p.city].filter(Boolean).join(' · ') || '장소 미정';
const hourRange = (p) => `${pad(p.start_hour)}시 ~ ${hourLabel(p.end_hour)}`;
const hourOpts = (from, to, selected) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .map((h) => `<option value="${h}" ${h === Number(selected) ? 'selected' : ''}>${hourLabel(h)}</option>`)
    .join('');
const clockOpts = (from, to, selected) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .map((h) => `<option value="${pad(h)}:00" ${h * 60 === selected ? 'selected' : ''}>${hourLabel(h)}</option>`)
    .join('');

// 카카오 장소 한 줄: 분류 · 주소
const placeSub = (r) => {
  const cat = String(r.category || '').split('>').pop().trim();
  const addr = r.road || r.address || '';
  return [cat, addr].filter(Boolean).join(' · ');
};

// 카카오 검색 결과 → 일정에 저장할 장소 정보 (서버가 이 칸만 받아요)
const toPlaceInfo = (r) => ({
  name: r.name || '',
  category: String(r.category || '').split('>').pop().trim(),
  address: r.address || '',
  road: r.road || '',
  phone: r.phone || '',
  url: r.id ? `https://place.map.kakao.com/${r.id}` : r.url || '',
  lat: r.lat ?? null,
  lng: r.lng ?? null,
});

// ---------- 목록 (누적) ----------
function renderList(left) {
  destroyMap();
  S.plan = null;
  left.innerHTML = `<section class="tp">
    <header><h1>여행일정</h1>
      <p class="tp-sub">여행 계획은 여기에만 저장되고 내 캘린더 일정에는 들어가지 않아요. 아래 목록은 다녀온 순서대로 쌓여요.</p></header>
    ${can('edit') ? '<button type="button" class="tp-add" data-act="plan-add"><span class="tp-plus">+</span><b>여행계획 추가</b><small>제목 · 나라·도시 · 기간 · 하루 시간을 넣고 만들어요</small></button>' : ''}
    <ul class="tp-cards">${S.plans.map(cardHtml).join('')}</ul>
    ${S.plans.length ? '' : '<p class="tp-msg">아직 여행 계획이 없어요.</p>'}
  </section>`;
}

const cardHtml = (p) => {
  const n = dayList(p.start_date, p.end_date).length;
  return `<li class="tp-card">
    <div class="tp-card-head"><b>${esc(p.title)}</b><span>${esc(placeText(p))}</span></div>
    <small>${esc(p.start_date)} ~ ${esc(p.end_date)} · ${n}일 · 하루 ${pad(p.start_hour)}시~${hourLabel(p.end_hour)}</small>
    <div class="tp-card-btns">
      <button type="button" class="tp-btn" data-plan="${esc(p.id)}" data-view="detail">세부일정</button>
      <button type="button" class="tp-btn" data-plan="${esc(p.id)}" data-view="overview">Overview</button>
    </div>
  </li>`;
};

// ---------- 계획 하나 (왼쪽 칸) ----------
async function openPlan(left, id, view = 'detail') {
  try {
    S.plan = await api(`/plans/${encodeURIComponent(id)}`);
  } catch (err) {
    toast(err.message);
    return renderList(left);
  }
  S.view = view;
  const p = S.plan;
  const days = dayList(p.start_date, p.end_date);
  if (S.day >= days.length) S.day = 0;
  destroyMap();
  left.innerHTML = `<section class="tp">
    <div class="tp-top"><button type="button" class="tp-btn" data-act="back">← 목록</button>
      ${can('edit') ? '<button type="button" class="tp-btn" data-act="plan-edit">계획 고치기</button>' : ''}</div>
    <h1>${esc(p.title)}</h1>
    <p class="tp-sub">${esc(placeText(p))} · ${esc(p.start_date)} ~ ${esc(p.end_date)} (${days.length}일) · 하루 ${hourRange(p)}</p>
    ${p.memo ? `<p class="tp-memo">${esc(p.memo)}</p>` : ''}
    <div class="tp-seg" role="tablist">
      <button type="button" role="tab" data-view="detail" aria-selected="${view === 'detail'}">세부일정</button>
      <button type="button" role="tab" data-view="overview" aria-selected="${view === 'overview'}">Overview</button>
    </div>
    <div class="tp-body"></div>
  </section>`;
  if (view === 'overview') renderOverview(left);
  else renderDetail(left);
}

// ---------- 세부일정: 날짜별 시간표 ----------
function renderDetail(left) {
  const p = S.plan;
  const days = dayList(p.start_date, p.end_date);
  const date = days[S.day];
  const base = p.start_hour * 60;
  const span = p.end_hour - p.start_hour;
  const isLogItem = (it) => it.kind === 'log' || it.kind === 'move';
  const hasLog = p.items.some(isLogItem);
  const items = p.items.filter((it) => it.date === date && (S.mode === 'log' ? isLogItem(it) : !isLogItem(it)));
  // 겹치는 칸은 옆으로 나눠 그립니다.
  const sorted = [...items].sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min);
  const ends = [];
  const lane = sorted.map((it) => {
    let l = ends.findIndex((e) => e <= it.start_min);
    if (l < 0) {
      l = ends.length;
      ends.push(it.end_min);
    } else ends[l] = it.end_min;
    return l;
  });
  const lanes = Math.max(1, ends.length);
  // 앞 일정에서 오는 이동시간 (장소 위치가 있는 일정끼리)
  const trOf = (it) => {
    if (!it.place_info || it.place_info.lat == null) return '';
    const prev = sorted.filter((x) => x !== it && x.end_min <= it.start_min + 1 && x.place_info && x.place_info.lat != null).sort((a, b) => b.end_min - a.end_min)[0];
    return prev ? travelText(travel(prev.place_info, it.place_info)) : '';
  };
  const stay = stayFor(p, date);
  const blocks = sorted
    .map((it, i) => {
      const w = 100 / lanes;
      const tr = S.mode === 'log' ? '' : trOf(it);
      return `<button type="button" class="tp-item${it.suggest ? ' sug' : ''}" data-item="${esc(it.id)}"
        style="top:${((it.start_min - base) / 60) * ROW + 1}px;height:${((it.end_min - it.start_min) / 60) * ROW - 2}px;left:calc(${lane[i] * w}% + 2px);width:calc(${w}% - 4px)">
        <b>${it.suggest ? '✨ ' : ''}${esc(it.title)}</b><span>${hm(it.start_min)}~${hm(it.end_min)}${tr ? ` · ${esc(tr)}` : ''}${it.place_info && it.place_info.rating != null ? ` · ★${Number(it.place_info.rating).toFixed(1)}` : ''}</span></button>`;
    })
    .join('');
  const hours = Array.from({ length: span }, (_, i) => p.start_hour + i);
  const lines = hours
    .map(
      (h, i) => `<button type="button" class="tp-hour${can('edit') ? ' add' : ''}" data-hour="${h}" data-date="${esc(date)}"
        style="top:${i * ROW}px" ${can('edit') ? '' : 'tabindex="-1"'} aria-label="${esc(dayLabel(date))} ${h}시"></button>`
    )
    .join('');
  $('.tp-body', left).innerHTML = `
    <div class="tp-days" role="tablist">${days
      .map((d, i) => `<button type="button" class="tp-chip" data-day="${i}" aria-pressed="${i === S.day}">${esc(dayLabel(d))}</button>`)
      .join('')}</div>
    <div class="tp-modes"><button type="button" data-mode="plan" aria-pressed="${S.mode !== 'log'}">🗓 계획</button><button type="button" data-mode="log" aria-pressed="${S.mode === 'log'}">📒 실제 기록${hasLog ? '' : ' (없음)'}</button></div>
    ${S.mode === 'log' ? `${can('edit') ? `<div class="tp-sugbar"><button type="button" class="tp-btn primary" data-act="rec-make">📒 ${hasLog ? '실제 기록 다시 만들기' : '동선·사진으로 실제 기록 만들기'}</button></div>` : ''}` : `
    ${stay ? `<p class="tp-hint" style="margin:4px 0">🏨 오늘 숙소: <b>${esc(stay.name)}</b></p>` : ''}
    ${can('edit') ? `<div class="tp-sugbar"><button type="button" class="tp-btn primary" data-act="plan-ai">🧭 여행 계획 추천</button><button type="button" class="tp-btn" data-act="spot-add">➕ 장소 넣기</button>${
      items.some((x) => x.suggest) ? '<button type="button" class="tp-btn" data-act="sug-okall">✓ 이 날 추천 모두 확정</button><button type="button" class="tp-btn danger" data-act="sug-delall">✕ 이 날 추천 지우기</button>' : ''}</div>` : ''}`}
    <div class="tp-scroll"><div class="tp-table">
      <div class="tp-times">${hours.map((h) => `<div>${pad(h)}:00</div>`).join('')}</div>
      <div class="tp-col" style="height:${span * ROW}px">${lines}${blocks}</div>
    </div></div>
    <p class="tp-hint">${can('edit') ? (S.mode === 'log' ? '기록을 누르면 사진·장소 정보를 보고, 이름이 틀리면 🔄로 근처 장소를 고르거나 고치기로 바꿀 수 있어요.' : '빈 시간을 누르면 그 시간에 넣을 장소를 추천해 주고, 일정을 누르면 정보 보기·🔄 변경을 할 수 있어요.') : '일정을 누르면 자세히 볼 수 있어요. 등록·수정·삭제는 기록하기 권한이 있는 사람만 할 수 있어요.'}</p>
    ${items.length ? '' : `<p class="tp-hint">${S.mode === 'log' ? (hasLog ? '이 날은 실제 기록이 없어요.' : '집 출발~집 도착 시각을 넣으면 동선(머문 곳·이동)과 장소 기록(사진)으로 실제 여행 일정을 채워요.') : '이 날은 아직 일정이 없어요.'}</p>`}`;
}

// ---------- Overview: 지도(오른쪽)에서 도시 강조 + 장소 찾기(왼쪽) ----------
function destroyMap() {
  S.ovPlace = null;
  if (MAP) MAP.clearFocus();
}

function renderOverview(left) {
  $('.tp-body', left).innerHTML = `
    <form class="tp-ov-search">
      <input name="q" maxlength="60" placeholder="장소·건물·명소 이름 (비우면 도시 전체)" enterkeyhint="search" autocomplete="off">
      <button type="submit" class="tp-btn primary">찾기</button>
    </form>
    <div class="tp-ov-list"></div>
    <p class="tp-mapmsg"></p>
    <div class="tp-ov-info"></div>`;
  $('.tp-ov-search', left).addEventListener('submit', (e) => {
    e.preventDefault();
    ovSearch(left, $('.tp-ov-search input', left).value.trim());
  });
  focusOverview(left);
}

async function focusOverview(left) {
  const p = S.plan;
  const ok = MAP ? await MAP.focusPlan(p) : null;
  $('.tp-mapmsg', left).textContent = ok
    ? `오른쪽 지도에서 ${placeText(p)}을(를) 강조했어요. 장소를 찾으면 그곳으로 확대해요.`
    : '지도에서 도시 위치를 찾지 못했어요. 계획 고치기에서 나라·도시를 다시 골라 주세요.';
}

async function ovSearch(left, q) {
  const list = $('.tp-ov-list', left);
  if (!q) {
    list.innerHTML = '';
    showCity(left);
    return;
  }
  list.innerHTML = '<p class="tp-msg">찾는 중…</p>';
  try {
    const res = await findPlaces(q);
    S.ovResults = res;
    if (!res.length) {
      list.innerHTML = '<p class="tp-msg">찾지 못했어요. 이름을 다시 확인해 보세요.</p>';
      return;
    }
    list.innerHTML = `<ul class="tp-pl-list">${res
      .slice(0, 10)
      .map((r, i) => `<li><button type="button" class="tp-pl" data-pick="${i}"><b>${esc(r.name)}</b><span>${esc(placeSub(r))}</span></button></li>`)
      .join('')}</ul>`;
  } catch (err) {
    list.innerHTML = `<p class="tp-err">${esc(err.message)}</p>`;
  }
}

// 장소 검색: 계획한 도시 가까운 곳부터 보여 줘요.
async function findPlaces(q) {
  const p = S.plan;
  const near = p.lat != null && p.lng != null ? `&lat=${p.lat}&lng=${p.lng}` : '';
  return api(`/places/search?q=${encodeURIComponent(q)}${near}`);
}

// 찾은 장소 카드 (카카오맵 장소 페이지에서 사진·리뷰·영업시간을 볼 수 있어요)
const placeCard = (r) => `<div class="tp-place">
  <b>${esc(r.name)}</b>${placeSub(r) ? `<span class="tp-cat">${esc(String(r.category || '').split('>').pop().trim())}</span>` : ''}
  ${r.road || r.address ? `<p>📍 ${esc(r.road || r.address)}${r.road && r.address ? `<br><small>지번 ${esc(r.address)}</small>` : ''}</p>` : ''}
  ${r.phone ? `<p>☎️ <a href="tel:${esc(r.phone)}">${esc(r.phone)}</a></p>` : ''}
  <p><a href="${esc(r.url || `https://place.map.kakao.com/${r.id}`)}" target="_blank" rel="noopener noreferrer">리뷰·사진·영업시간 보기 ↗</a></p>
</div>`;

function showPlace(left, r) {
  S.ovPlace = r;
  if (MAP) MAP.showPlace(r);
  $('.tp-mapmsg', left).textContent = '지도를 움직이거나 "도시 전체"로 돌아갈 수 있어요.';
  $('.tp-ov-info', left).innerHTML =
    placeCard(r) +
    `<div class="tp-actions"><button type="button" class="tp-btn" data-act="ov-city">도시 전체</button>${
      can('edit') ? '<button type="button" class="tp-btn primary" data-act="ov-add">이 장소로 일정 넣기</button>' : '<span></span>'
    }</div>`;
}

function showCity(left) {
  S.ovPlace = null;
  if (MAP) MAP.cityView(S.plan);
  $('.tp-ov-info', left).innerHTML = '';
  $('.tp-mapmsg', left).textContent = `${placeText(S.plan)} 전체를 보여 주고 있어요.`;
}

// ---------- 누르기 ----------
function onClick(e, left) {
  const t = e.target;
  if (t.closest('[data-act="back"]')) return loadPlansAndList(left);
  if (t.closest('[data-act="plan-add"]')) return openPlanForm(left, null);
  if (t.closest('[data-act="plan-edit"]')) return openPlanForm(left, S.plan);
  if (t.closest('[data-act="ov-city"]')) return showCity(left);
  if (t.closest('[data-act="plan-ai"]')) return openPlanner(planCtx(left));
  const md = t.closest('[data-mode]');
  if (md && S.plan) {
    S.mode = md.dataset.mode;
    return renderDetail(left);
  }
  if (t.closest('[data-act="rec-make"]')) return openRecord(planCtx(left));
  if (t.closest('[data-act="spot-add"]')) {
    const ds = dayList(S.plan.start_date, S.plan.end_date);
    return openManual(planCtx(left), ds[S.day]);
  }
  if (t.closest('[data-act="sug-open"]')) return openSuggest(left);
  if (t.closest('[data-act="sug-okall"]')) return sugAll(left, 'confirm');
  if (t.closest('[data-act="sug-delall"]')) return sugAll(left, 'delete');
  if (t.closest('[data-act="ov-add"]') && S.ovPlace) {
    const p = S.plan;
    const days = dayList(p.start_date, p.end_date);
    return openItemForm(left, null, { date: days[S.day], start: p.start_hour, place: S.ovPlace });
  }
  const pick = t.closest('[data-pick]');
  if (pick && S.ovResults[Number(pick.dataset.pick)]) return showPlace(left, S.ovResults[Number(pick.dataset.pick)]);
  const card = t.closest('[data-plan]');
  if (card) {
    S.mode = 'plan';
    return openPlan(left, card.dataset.plan, card.dataset.view || 'detail');
  }
  const seg = t.closest('.tp-seg [data-view]');
  if (seg && S.plan) return openPlan(left, S.plan.id, seg.dataset.view);
  const chip = t.closest('[data-day]');
  if (chip && S.plan) {
    S.day = Number(chip.dataset.day);
    $$('.tp-chip', left).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.day) === S.day)));
    return renderDetail(left);
  }
  const item = t.closest('[data-item]');
  if (item && S.plan) {
    const it = S.plan.items.find((x) => x.id === item.dataset.item);
    if (it) openItem(left, it);
    return;
  }
  const hour = t.closest('[data-hour]');
  if (hour && S.plan && can('edit')) {
    if (S.mode === 'log') openItemForm(left, null, { date: hour.dataset.date, start: Number(hour.dataset.hour) });
    else openManual(planCtx(left), hour.dataset.date, Number(hour.dataset.hour) * 60);
  }
}

async function loadPlansAndList(left) {
  destroyMap();
  await reloadPlans();
  renderList(left);
}

// ---------- 계획 만들기·고치기 ----------
function openPlanForm(left, plan) {
  const editing = !!plan;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const v = plan || { title: '', country: '', city: '', lat: null, lng: null, start_date: today, end_date: today, start_hour: 9, end_hour: 18, memo: '' };
  let pick = null; // 목록에서 고른 도시 { city, country, lat, lng }
  let cityHits = [];
  let seq = 0;
  let timer = 0;

  const form = document.createElement('form');
  form.className = 'tp-form';
  form.innerHTML = `
    <label>여행 제목<input name="title" maxlength="100" value="${esc(v.title)}" placeholder="예: 가을 오사카 여행"></label>
    <div class="tp-field"><span class="tp-lbl">나라 · 도시</span>
      <input name="q" maxlength="60" value="${esc(v.city)}" placeholder="도시 이름을 적으면 골라 주세요 (예: 오사카)" autocomplete="off">
      <div class="tp-city-list"></div>
      <p class="tp-picked">${v.city ? `지금: ${esc(placeText(v))}` : '아직 고르지 않았어요'}</p>
    </div>
    <div class="tp-row">
      <label>시작 날짜<input type="date" name="start_date" value="${esc(v.start_date)}"></label>
      <label>끝나는 날<input type="date" name="end_date" value="${esc(v.end_date)}"></label>
    </div>
    <div class="tp-row">
      <label>하루 시작<select name="start_hour">${hourOpts(0, 23, v.start_hour)}</select></label>
      <label>하루 끝<select name="end_hour">${hourOpts(1, 24, v.end_hour)}</select></label>
    </div>
    <label>메모<textarea name="memo" rows="2" maxlength="2000" placeholder="항공·숙소 예약 번호, 준비물 등">${esc(v.memo)}</textarea></label>
    <p class="tp-err" hidden></p>
    <div class="tp-actions">
      ${editing ? '<button type="button" class="tp-btn danger" data-act="plan-del">계획 삭제</button>' : '<span></span>'}
      <button type="submit" class="tp-btn primary">${editing ? '저장' : '생성'}</button>
    </div>`;
  const sheet = openSheet({ title: editing ? '여행 계획 고치기' : '여행계획 추가', body: form });
  const errBox = form.querySelector('.tp-err');
  const qIn = form.querySelector('[name="q"]');
  const list = form.querySelector('.tp-city-list');
  const picked = form.querySelector('.tp-picked');

  // 도시 찾기: 글자를 적으면 잠깐 뒤에 후보를 보여 줘요.
  async function findCity(q) {
    const my = ++seq;
    list.innerHTML = '<p class="tp-msg">찾는 중…</p>';
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=ko&format=json`);
      const d = r.ok ? await r.json() : {};
      if (my !== seq) return;
      cityHits = d.results || [];
      list.innerHTML = cityHits.length
        ? cityHits
            .map((h, i) => `<button type="button" class="tp-pl" data-city="${i}"><b>${esc(h.name)}</b><span>${esc([h.admin1, h.country].filter(Boolean).join(' · '))}</span></button>`)
            .join('')
        : '<p class="tp-msg">찾지 못했어요. 다른 이름으로 적어 보세요.</p>';
    } catch {
      if (my === seq) list.innerHTML = '<p class="tp-err">도시 찾기에 실패했어요. 인터넷 연결을 확인해 주세요.</p>';
    }
  }
  qIn.addEventListener('input', () => {
    pick = null;
    picked.textContent = '아직 고르지 않았어요';
    clearTimeout(timer);
    const q = qIn.value.trim();
    if (!q) {
      list.innerHTML = '';
      return;
    }
    timer = setTimeout(() => findCity(q), 300);
  });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-city]');
    const h = b && cityHits[Number(b.dataset.city)];
    if (!h) return;
    pick = { city: h.name, country: h.country || '', lat: h.latitude, lng: h.longitude };
    qIn.value = h.name;
    picked.textContent = `고른 곳: ${placeText(pick)}`;
    list.innerHTML = '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    // 도시를 새로 고르지 않았다면 고쳐 쓰는 계획의 원래 도시를 씁니다.
    const keep = editing && qIn.value.trim() === v.city;
    const src = pick || (keep ? v : null);
    if (!src || !src.city) {
      errBox.hidden = false;
      errBox.textContent = '나라·도시를 목록에서 골라 주세요.';
      return;
    }
    const payload = {
      title: String(f.get('title') || '').trim(),
      country: src.country || '',
      city: src.city,
      lat: src.lat ?? null,
      lng: src.lng ?? null,
      start_date: String(f.get('start_date') || ''),
      end_date: String(f.get('end_date') || ''),
      start_hour: Number(f.get('start_hour')),
      end_hour: Number(f.get('end_hour')),
      memo: String(f.get('memo') || ''),
    };
    try {
      const btn = form.querySelector('button[type="submit"]');
      const r = await busy(btn, () => api(editing ? `/plans/${encodeURIComponent(plan.id)}` : '/plans', send(editing ? 'PUT' : 'POST', payload)));
      closeSheet(sheet);
      dataChanged('events');
      toast(editing ? '고쳤어요.' : '여행 계획을 만들었어요.');
      await reloadPlans();
      await openPlan(left, editing ? plan.id : r.id, 'detail');
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });

  form.querySelector('[data-act="plan-del"]')?.addEventListener('click', async () => {
    const ok = await confirmSheet(`'${plan.title}' 여행 계획과 그 안의 일정을 모두 지울까요?`, { ok: '삭제', danger: true, title: '삭제' });
    if (!ok) return;
    try {
      await api(`/plans/${encodeURIComponent(plan.id)}`, { method: 'DELETE' });
      closeSheet(sheet);
      dataChanged('events');
      toast('지웠어요.');
      await loadPlansAndList(left);
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });
}

// ---------- 세부 일정 입력 ----------
function openItemForm(left, item, preset = {}) {
  const editing = !!item;
  const p = S.plan;
  const days = dayList(p.start_date, p.end_date);
  const startH = preset.start ?? p.start_hour;
  const v = item || {
    date: preset.date || days[S.day],
    start_min: startH * 60,
    end_min: Math.min(p.end_hour, startH + 1) * 60,
    title: '',
    place: preset.place ? preset.place.name : '',
    place_info: preset.place ? toPlaceInfo(preset.place) : {},
    memo: '',
    links: [],
  };
  // 장소 정보: 찾기로 고른 곳(카카오 정보)을 함께 저장해요. 이름을 직접 고치면 정보는 떼어요.
  let pinfo = v.place_info && v.place_info.name ? { ...v.place_info } : {};
  let plRes = [];

  const form = document.createElement('form');
  form.className = 'tp-form';
  form.innerHTML = `
    <label>날짜<select name="date">${days.map((d) => `<option value="${d}" ${d === v.date ? 'selected' : ''}>${esc(dayLabel(d))}</option>`).join('')}</select></label>
    <div class="tp-row">
      <label>시작<select name="start">${clockOpts(p.start_hour, p.end_hour - 1, v.start_min)}</select></label>
      <label>끝<select name="end">${clockOpts(p.start_hour + 1, p.end_hour, v.end_min)}</select></label>
    </div>
    <label>일정 이름<input name="title" maxlength="100" value="${esc(v.title)}" placeholder="예: 점심 라멘, 성 관람"></label>
    <div class="tp-field"><span class="tp-lbl">장소</span>
      <div class="tp-link-row">
        <input name="place" maxlength="120" value="${esc(v.place)}" placeholder="장소 이름" autocomplete="off">
        <button type="button" class="tp-btn" data-act="pl-find">장소 찾기</button>
      </div>
      <div class="tp-pl-box"></div>
    </div>
    <label>메모<textarea name="memo" rows="2" maxlength="2000" placeholder="예약 시간, 준비물, 메모">${esc(v.memo)}</textarea></label>
    <div class="tp-field"><span class="tp-lbl">참고 링크</span>
      <div class="tp-links"></div>
      <button type="button" class="tp-btn" data-act="link-add">+ 링크 추가</button>
    </div>
    <p class="tp-err" hidden></p>
    <div class="tp-actions">
      ${editing ? '<button type="button" class="tp-btn danger" data-act="item-del">삭제</button>' : '<span></span>'}
      <button type="submit" class="tp-btn primary">${editing ? '저장' : '추가'}</button>
    </div>`;

  const placeIn = form.querySelector('[name="place"]');
  const plBox = form.querySelector('.tp-pl-box');
  const linksBox = form.querySelector('.tp-links');
  placeIn.addEventListener('input', () => {
    if (pinfo.name && pinfo.name !== placeIn.value.trim()) pinfo = {};
  });
  const addLink = (val = '') => {
    const row = document.createElement('div');
    row.className = 'tp-link-row';
    row.innerHTML = `<input name="link" maxlength="500" placeholder="https://" value="${esc(val)}"><button type="button" class="tp-x" data-x aria-label="링크 지우기">×</button>`;
    linksBox.appendChild(row);
  };
  (v.links || []).forEach((l) => addLink(l));
  if (!(v.links || []).length) addLink();

  const sheet = openSheet({ title: editing ? '일정 고치기' : '세부 일정 추가', body: form });
  const errBox = form.querySelector('.tp-err');

  form.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="link-add"]')) {
      if (linksBox.children.length >= 10) return toast('링크는 10개까지 넣을 수 있어요.');
      addLink();
      return;
    }
    const x = e.target.closest('[data-x]');
    if (x) return x.closest('.tp-link-row').remove();
    if (e.target.closest('[data-act="pl-find"]')) {
      const q = placeIn.value.trim();
      if (!q) return toast('장소 이름을 먼저 적어 주세요.');
      plBox.innerHTML = '<p class="tp-msg">찾는 중…</p>';
      try {
        plRes = await findPlaces(q);
        plBox.innerHTML = plRes.length
          ? plRes
              .slice(0, 8)
              .map((r, i) => `<button type="button" class="tp-pl" data-pl="${i}"><b>${esc(r.name)}</b><span>${esc(placeSub(r))}</span></button>`)
              .join('')
          : '<p class="tp-msg">찾지 못했어요. 이름을 다시 적어 보세요.</p>';
      } catch (err) {
        plBox.innerHTML = `<p class="tp-err">${esc(err.message)}</p>`;
      }
      return;
    }
    const pl = e.target.closest('[data-pl]');
    if (pl && plRes[Number(pl.dataset.pl)]) {
      const r = plRes[Number(pl.dataset.pl)];
      pinfo = toPlaceInfo(r);
      placeIn.value = r.name;
      plBox.innerHTML = `<p class="tp-picked">고른 곳: ${esc(r.name)}${placeSub(r) ? ` · ${esc(placeSub(r))}` : ''}</p>`;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const placeName = String(f.get('place') || '').trim();
    const payload = {
      date: String(f.get('date') || ''),
      start: String(f.get('start') || ''),
      end: String(f.get('end') || ''),
      title: String(f.get('title') || '').trim(),
      place: placeName,
      place_info: pinfo.name && pinfo.name === placeName ? pinfo : {},
      memo: String(f.get('memo') || ''),
      links: f.getAll('link').map((s) => String(s).trim()).filter(Boolean),
    };
    const btn = form.querySelector('button[type="submit"]');
    try {
      await busy(btn, () =>
        api(editing ? `/plan-items/${encodeURIComponent(item.id)}` : `/plans/${encodeURIComponent(p.id)}/items`, send(editing ? 'PUT' : 'POST', payload))
      );
      closeSheet(sheet);
      dataChanged('events');
      toast(editing ? '고쳤어요.' : '추가했어요.');
      await reloadPlans(); // 지도 코스도 다시 그려요
      await openPlan(left, p.id, S.view);
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });

  form.querySelector('[data-act="item-del"]')?.addEventListener('click', async () => {
    const ok = await confirmSheet(`'${item.title}' 일정을 지울까요?`, { ok: '삭제', danger: true, title: '삭제' });
    if (!ok) return;
    try {
      await api(`/plan-items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      closeSheet(sheet);
      dataChanged('events');
      toast('지웠어요.');
      await reloadPlans();
      await openPlan(left, p.id, S.view);
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });
}

// 일정 보기 (장소 정보와 링크는 새 창에서 열어요)
function openItem(left, it) {
  const info = it.place_info && it.place_info.name ? it.place_info : null;
  const body = document.createElement('div');
  body.className = 'tp-detail';
  body.innerHTML = `<p><b>${esc(it.title)}</b></p>
    <p>${esc(dayLabel(it.date))} · ${hm(it.start_min)} ~ ${hm(it.end_min)}</p>
    ${it.place ? `<p>📍 ${esc(it.place)}</p>` : ''}
    ${info ? `<div class="tp-place"><b>${esc(info.name)}</b>${info.category ? `<span class="tp-cat">${esc(info.category)}</span>` : ''}
      ${info.road || info.address ? `<p>${esc(info.road || info.address)}</p>` : ''}
      ${info.phone ? `<p>☎️ <a href="tel:${esc(info.phone)}">${esc(info.phone)}</a></p>` : ''}
      ${info.url ? `<p><a href="${esc(info.url)}" target="_blank" rel="noopener noreferrer">리뷰·사진·영업시간 보기 ↗</a></p>` : ''}</div>` : ''}
    ${it.memo ? `<p>${esc(it.memo).replace(/\n/g, '<br>')}</p>` : ''}
    ${(it.links || []).length ? `<p>${it.links.map((l) => `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer">${esc(l)}</a>`).join('<br>')}</p>` : ''}
    ${info && info.rating != null ? `<p style="margin:6px 0 0"><b style="color:#e8a200">★ ${Number(info.rating).toFixed(1)}</b>${info.reviews ? ` <small>리뷰 ${info.reviews}개</small>` : ''}${info.category ? ` · <small>${esc(info.category)}</small>` : ''}</p>` : ''}
    ${it.place || info ? mapLinks(it) : ''}
    ${info && info.photos && info.photos.length ? `<div class="tp-photos" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:8px 0">${info.photos.map((id) => `<a href="/api/media/${esc(id)}" target="_blank" rel="noopener"><img src="/api/media/${esc(id)}" alt="" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px"></a>`).join('')}</div>` : ''}
    ${can('edit') && it.kind ? `<div class="tp-actions" style="flex-wrap:wrap;gap:6px">${it.kind === 'move' ? '' : `<button type="button" class="tp-btn primary" data-act="alt">${it.kind === 'log' ? '🔄 근처 장소로 이름 바꾸기' : '🔄 다른 곳으로 변경'}</button>`}<button type="button" class="tp-btn danger" data-act="sug-del">🗑 제거</button></div>` : ''}
    ${can('edit') && it.suggest ? `<div class="tp-actions" style="flex-wrap:wrap;gap:6px"><button type="button" class="tp-btn primary" data-act="sug-ok">✓ 확정</button><button type="button" class="tp-btn" data-act="sug-re">↻ 다른 곳</button><button type="button" class="tp-btn danger" data-act="sug-del">✕ 빼기</button></div>` : ''}
    ${can('edit') ? '<div class="tp-actions"><span></span><button type="button" class="tp-btn" data-act="edit">고치기</button></div>' : ''}`;
  const sheet = openSheet({ title: it.suggest ? '✨ 추천 일정' : '세부 일정', body });
  body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="alt"]')) {
      closeSheet(sheet);
      return setTimeout(() => openAlts(planCtx(left), it), 250);
    }
    const sb = e.target.closest('[data-act^="sug-"]');
    if (sb) {
      const act = sb.dataset.act;
      try {
        await busy(sb, async () => {
          if (act === 'sug-ok') await api(`/plan-items/${encodeURIComponent(it.id)}/confirm`, send('POST', {}));
          else if (act === 'sug-re') await api(`/plan-items/${encodeURIComponent(it.id)}/reroll`, send('POST', { seen: [it.place] }));
          else await api(`/plan-items/${encodeURIComponent(it.id)}`, { method: 'DELETE' });
        });
        closeSheet(sheet);
        toast(act === 'sug-ok' ? '확정했어요.' : act === 'sug-re' ? '다른 곳으로 바꿨어요.' : '뺐어요.');
        dataChanged('plans');
        openPlan(left, S.plan.id, 'detail');
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (e.target.closest('[data-act="edit"]')) {
      closeSheet(sheet);
      setTimeout(() => openItemForm(left, it), 220);
    }
  });
}


// ---------- 네이버·카카오 지도에서 장소 보기 ----------
function naverHref(q) {
  const web = `https://m.map.naver.com/search2/search.naver?query=${encodeURIComponent(q)}`;
  if (!/Android/i.test(navigator.userAgent)) return web;
  return `intent://search?query=${encodeURIComponent(q)}&appname=${encodeURIComponent(location.hostname)}#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`;
}
function mapLinks(it) {
  const info = it.place_info || {};
  const name = info.name || it.place;
  const p = S.plan || {};
  const overseas = info.lat != null && !(info.lat > 33 && info.lat < 38.7 && info.lng > 124.5 && info.lng < 131.9);
  const q = overseas ? `${name} ${p.city || p.country || ''}`.trim() : `${name} ${(info.road || info.address || '').split(' ').slice(0, 2).join(' ')}`.trim();
  const google = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  return `<div class="tp-maplinks"><a href="${esc(naverHref(q))}" target="_blank" rel="noopener">🟢 네이버 지도</a>${
    /kakao/.test(info.url || '') ? `<a href="${esc(info.url)}" target="_blank" rel="noopener">🟡 카카오맵</a>` : ''}${
    overseas ? `<a href="${esc(google)}" target="_blank" rel="noopener">🔵 구글 지도</a>` : ''}</div>`;
}

// ---------- ✨ 빈 시간 추천 ----------
const SUG_THEMES = [
  ['sight', '🏞️ 관광지'], ['history', '🏯 유적지·역사'], ['culture', '🖼️ 박물관·미술관'], ['play', '🎢 놀이·체험'],
  ['nature', '🌳 자연·공원'], ['shop', '🛍️ 쇼핑·시장'], ['food', '🍽️ 맛집'], ['cafe', '☕ 카페'],
];
function familyCount() {
  const now = new Date();
  let adults = 0, kids = 0;
  for (const m of store.members || []) {
    const b = m.birth ? new Date(m.birth) : null;
    const age = b && !isNaN(b) ? (now - b) / 31557600000 : 30;
    if (age < 19) kids++;
    else adults++;
  }
  return { adults: adults || 2, kids };
}
function openSuggest(left) {
  const p = S.plan;
  const days = dayList(p.start_date, p.end_date);
  const fam = familyCount();
  let o = {};
  try {
    o = typeof p.opts === 'string' ? JSON.parse(p.opts || '{}') : p.opts || {};
  } catch {}
  const st = {
    who: o.adults != null && (o.adults !== fam.adults || o.kids !== fam.kids) ? 'custom' : 'family',
    adults: o.adults ?? fam.adults,
    kids: o.kids ?? fam.kids,
    themes: new Set(o.themes && o.themes.length ? o.themes : ['sight', 'food', 'cafe', fam.kids ? 'play' : 'history']),
    pace: o.pace || 'normal',
    scope: 'day',
  };
  const body = document.createElement('div');
  body.className = 'tp-opt';
  const draw = () => {
    body.innerHTML = `<p class="tp-sub" style="margin:0">정해 둔 일정(숙소·예약)은 그대로 두고, 빈 시간만 근처 장소로 채워요. 추천은 <b>✨ 노란 점선</b>으로 들어가고, 눌러서 확정하거나 바꿀 수 있어요.</p>
      <h4>누구와 가요?</h4>
      <div class="tp-chips"><button type="button" data-who="family" aria-pressed="${st.who === 'family'}">👨‍👩‍👧‍👦 우리가족 (어른 ${fam.adults}, 아이 ${fam.kids})</button><button type="button" data-who="custom" aria-pressed="${st.who === 'custom'}">✏️ 직접 정하기</button></div>
      ${st.who === 'custom' ? `<div style="display:flex;gap:18px;flex-wrap:wrap">
        <div class="tp-num">어른 <button type="button" data-n="adults:-1">−</button><b>${st.adults}</b><button type="button" data-n="adults:1">+</button></div>
        <div class="tp-num">아이 <button type="button" data-n="kids:-1">−</button><b>${st.kids}</b><button type="button" data-n="kids:1">+</button></div></div>` : ''}
      <h4>어떤 곳을 넣을까요? (여러 개)</h4>
      <div class="tp-chips">${SUG_THEMES.map(([k, l]) => `<button type="button" data-th="${k}" aria-pressed="${st.themes.has(k)}">${l}</button>`).join('')}</div>
      <h4>하루 일정은</h4>
      <div class="tp-chips">${[['easy', '🐢 여유롭게'], ['normal', '🚶 보통'], ['full', '🏃 알차게']].map(([k, l]) => `<button type="button" data-pace="${k}" aria-pressed="${st.pace === k}">${l}</button>`).join('')}</div>
      <h4>어느 날을 채울까요?</h4>
      <div class="tp-chips"><button type="button" data-scope="day" aria-pressed="${st.scope === 'day'}">${esc(dayLabel(days[S.day]))}만</button><button type="button" data-scope="all" aria-pressed="${st.scope === 'all'}">여행 전체 (${days.length}일)</button></div>
      <p class="tp-sub" style="margin:0">국내는 카카오 지도(평점 포함), 해외는 오픈스트리트맵 장소로 찾아요. 그 날의 예전 추천은 새 추천으로 바뀌어요.</p>
      <button type="button" class="tp-btn primary" data-go style="min-height:48px">✨ 추천 받기</button>`;
  };
  draw();
  const sheet = openSheet({ title: '✨ 빈 시간 추천', body });
  body.addEventListener('click', async (e) => {
    const t = e.target;
    const w = t.closest('[data-who]');
    if (w) {
      st.who = w.dataset.who;
      if (st.who === 'family') Object.assign(st, fam);
      return draw();
    }
    const n = t.closest('[data-n]');
    if (n) {
      const [k, d] = n.dataset.n.split(':');
      st[k] = Math.max(k === 'adults' ? 1 : 0, Math.min(30, st[k] + Number(d)));
      return draw();
    }
    const th = t.closest('[data-th]');
    if (th) {
      st.themes.has(th.dataset.th) ? st.themes.delete(th.dataset.th) : st.themes.add(th.dataset.th);
      return draw();
    }
    const pc = t.closest('[data-pace]');
    if (pc) {
      st.pace = pc.dataset.pace;
      return draw();
    }
    const sc = t.closest('[data-scope]');
    if (sc) {
      st.scope = sc.dataset.scope;
      return draw();
    }
    const go = t.closest('[data-go]');
    if (go) {
      if (!st.themes.size) return toast('넣을 곳을 하나 이상 골라 주세요.');
      try {
        go.textContent = '근처 장소를 찾는 중… (10~30초)';
        const r = await busy(go, () =>
          api(`/plans/${encodeURIComponent(p.id)}/suggest`, send('POST', { adults: st.adults, kids: st.kids, themes: [...st.themes], pace: st.pace, date: st.scope === 'day' ? days[S.day] : null }))
        );
        closeSheet(sheet);
        toast(r.added ? `✨ ${r.added}개를 추천했어요. 눌러서 확정하거나 바꿀 수 있어요.` : '근처에서 추천할 장소를 찾지 못했어요. 숙소 일정에 장소를 넣어 보세요.', { ms: 4000 });
        openPlan(left, p.id, 'detail');
      } catch (err) {
        go.textContent = '✨ 추천 받기';
        toast(err.message, { sticky: true });
      }
    }
  });
}

async function sugAll(left, mode) {
  const p = S.plan;
  const date = dayList(p.start_date, p.end_date)[S.day];
  const list = p.items.filter((x) => x.date === date && x.suggest);
  if (!list.length) return;
  if (mode === 'delete' && !(await confirmSheet(`${list.length}개의 추천을 지울까요? 정해 둔 일정은 그대로예요.`, { title: '이 날 추천 지우기', ok: '지우기', danger: true }))) return;
  try {
    for (const it of list) {
      if (mode === 'confirm') await api(`/plan-items/${encodeURIComponent(it.id)}/confirm`, send('POST', {}));
      else await api(`/plan-items/${encodeURIComponent(it.id)}`, { method: 'DELETE' });
    }
    toast(mode === 'confirm' ? `${list.length}개를 확정했어요.` : '추천을 지웠어요.');
    dataChanged('plans');
    openPlan(left, p.id, 'detail');
  } catch (err) {
    toast(err.message);
  }
}


// 계획 추천 모듈에 넘기는 연결 고리
function planCtx(left) {
  return {
    plan: S.plan,
    reload: (mode) => {
      if (mode) S.mode = mode;
      dataChanged('plans');
      openPlan(left, S.plan.id, 'detail');
    },
    manual: (date, startMin, dur = 60) => openItemForm(left, null, { date, start: Math.floor(startMin / 60), end: Math.min(24, Math.ceil((startMin + dur) / 60)) }),
  };
}
