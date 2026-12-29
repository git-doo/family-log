// weekly.js — 조각 1 (읽기용으로 편 사본. 원본: server/weekly.js)
// 이 조각의 이름들: DAYS, DEFAULT_MEMBERS, DEFAULT_DAYS, BASE_LO, BASE_HI, PX, LANE_W, TIME_W, EMOJIS, S, pad, fmt, members, memberById, selectedPeople, visible, CSS, mount, load, range, conflictPairs, render, dayColumn, onClick, toggle, defaultMember, memberName, openDetail, timeOptions, openForm

// 나의 기록장 — 스케쥴 탭 (weekly.js)
// 요일별 고정 시간표예요. 한 표에 요일을 가로로, 시간을 세로로 보여 줘요.
// 기본 06:00~21:00이고, 그 밖의 시간을 입력하면 표가 그만큼 늘어나요.
// 시간은 5분 단위로 입력하고, 같은 사람의 시간이 겹치면 빨간색으로 표시해요.
// 보기는 모두 가능하고, 등록·수정·삭제는 기록하기 권한이 있는 사람만 할 수 있어요. (실제 차단은 서버가 해요)
import {
  $,
  $$,
  esc,
  api,
  send,
  injectStyle,
  can,
  store,
  toast,
  openSheet,
  closeSheet,
  confirmSheet,
  busy,
} from "./core.js";
import { PERSONAL } from "./config.js";
import { suggestEmoji, EMOJI_CHOICES } from "./emoji.js";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"]; // 0 = 월요일
const DEFAULT_MEMBERS = PERSONAL.weeklyDefault || null; // null = 처음엔 모두 보기
const DEFAULT_DAYS = [0, 1, 2, 3, 4]; // 월~금
const BASE_LO = 6 * 60; // 기본 시작 06:00
const BASE_HI = 21 * 60; // 기본 끝 21:00
const PX = 0.8; // 1분당 높이(px) → 1시간 48px
const LANE_W = 96; // 구성원 한 칸의 너비(px)
const TIME_W = 52; // 시간 칸 너비(px)
const EMOJIS = EMOJI_CHOICES;

const S = {
  items: [],
  days: new Set(DEFAULT_DAYS),
  who: new Set(DEFAULT_MEMBERS || []),
  whoInit: !!DEFAULT_MEMBERS,
  error: "",
};

const pad = (n) => String(n).padStart(2, "0");
const fmt = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const members = () => (store.members || []).filter((m) => m.id !== "family");
const memberById = (id) => members().find((m) => m.id === id);
const selectedPeople = () => {
  if (!S.whoInit && members().length) {
    members().forEach((m) => S.who.add(m.id));
    S.whoInit = true;
  }
  return members().filter((m) => S.who.has(m.id));
};
const visible = (it) => {
  if (!S.whoInit) selectedPeople();
  return S.who.has(it.member) && S.days.has(it.dow);
};

const CSS = `
.wk{padding:4px 0 28px}
.wk-head h1{margin:0;font-size:22px}
.wk-sub{margin:4px 0 10px;font-size:13px;color:var(--ink-3)}
.wk-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}
.wk-chips::-webkit-scrollbar{display:none}
.wk-chip{flex:none;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:36px;padding:0 12px;font:inherit;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.wk-chip[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.wk-chip.day{min-width:42px;justify-content:center}
.wk-dot{width:10px;height:10px;border-radius:50%;background:var(--c)}
.wk-warn{margin:6px 0 10px;padding:10px 12px;border-radius:12px;background:var(--danger-tint);color:var(--danger-ink);font-size:13.5px;line-height:1.5}
.wk-warn ul{margin:4px 0 0;padding-left:18px}
.wk-msg{margin:8px 0;color:var(--ink-3);font-size:13.5px}
.wk-err-box{margin:8px 0;color:var(--warn);font-size:13.5px}
.wk-scroll{overflow:auto;max-height:70vh;border:1px solid var(--rule);border-radius:14px;background:var(--sheet);-webkit-overflow-scrolling:touch}
.wk-table{position:relative}
.wk-head{display:flex;position:sticky;top:0;z-index:3;background:var(--sheet);border-bottom:1px solid var(--rule)}
.wk-corner{position:sticky;left:0;z-index:4;flex:none;width:${TIME_W}px;background:var(--sheet)}
.wk-dh{flex:none;box-sizing:border-box;border-left:1px solid var(--rule);padding:7px 0 6px;text-align:center;font-size:13px}
.wk-dh b{font-weight:700}
.wk-dh.today{background:var(--jade-tint,color-mix(in srgb,var(--jade) 14%,var(--sheet)))}.wk-dh.today b{color:var(--jade)}
.wk-mrow{display:flex;margin-top:4px}
.wk-mrow span{flex:none;font-size:11px;font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wk-body{display:flex;position:relative}
.wk-times{position:sticky;left:0;z-index:2;flex:none;width:${TIME_W}px;background:var(--sheet)}
.wk-tl{position:absolute;left:0;right:6px;text-align:right;font-size:11px;color:var(--ink-3);transform:translateY(-7px)}
.wk-dayc{position:relative;flex:none;box-sizing:border-box;border-left:1px solid var(--rule);cursor:cell}
.wk-line{position:absolute;left:0;right:0;border-top:1px solid var(--rule);pointer-events:none}
.wk-item{position:absolute;z-index:1;box-sizing:border-box;border:0;border-left:4px solid var(--c);border-radius:7px;background:color-mix(in srgb,var(--c) 20%,var(--paper));color:var(--ink);font:inherit;font-size:12px;text-align:left;padding:2px 4px;overflow:hidden;cursor:pointer;line-height:1.3;margin:0}
.wk-item b{display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wk-item span{display:block;color:var(--ink-2);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wk-item.conflict{background:var(--danger-tint);border-left-color:var(--sun);box-shadow:inset 0 0 0 1px var(--sun)}
.wk-item.conflict span{color:var(--danger-ink)}
.wk-hint{margin:10px 2px 0;font-size:12.5px;color:var(--ink-3);line-height:1.5}
.wk-form label{display:grid;gap:4px;font-size:13px;color:var(--ink-2);margin-bottom:10px}
.wk-form select,.wk-form input,.wk-form textarea{font:inherit;font-size:15px;padding:9px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);width:100%;box-sizing:border-box}
.wk-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.wk-emoji{display:grid;gap:6px;margin-bottom:10px;font-size:13px;color:var(--ink-2)}
.wk-emoji-btn{justify-self:start;appearance:none;border:1px solid var(--rule);background:var(--paper);border-radius:10px;min-height:42px;padding:0 12px;font:inherit;font-size:20px;cursor:pointer}
.wk-emoji-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;padding:6px;border:1px solid var(--rule);border-radius:10px;background:var(--paper)}
.wk-emoji-grid[hidden]{display:none}
.wk-em{appearance:none;border:1px solid transparent;background:none;border-radius:8px;min-height:38px;font-size:20px;cursor:pointer;padding:0}
.wk-em[aria-pressed="true"]{border-color:var(--ink);background:var(--sheet)}
.wk-actions{display:flex;justify-content:space-between;gap:8px;margin-top:6px}
.wk-btn{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:44px;padding:0 16px;font:inherit;font-weight:600;cursor:pointer}
.wk-btn.primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.wk-btn.danger{color:var(--warn)}
.wk-btn:disabled{opacity:.5}
.wk-dowpick{display:grid;gap:4px;font-size:13px;color:var(--ink-2);margin-bottom:10px}
.wk-dowpick > div{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.wk-dowpick button{appearance:none;min-height:42px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);font:inherit;font-size:15px;font-weight:600;cursor:pointer;padding:0}
.wk-dowpick button.sat{color:var(--sat)}
.wk-dowpick button.sun{color:var(--sun)}
.wk-dowpick button[aria-pressed="true"]{background:var(--jade);border-color:var(--jade);color:var(--jade-ink)}
.wk-dowpick .quick{display:flex;gap:6px;grid-template-columns:none}
.wk-dowpick .quick button{min-height:30px;font-size:12.5px;font-weight:500;padding:0 10px;color:var(--ink-2)}
.wk-form-err{color:var(--warn);font-size:13.5px;margin:0 0 8px}
.wk-detail p{margin:6px 0;font-size:14.5px}
`;

export async function mount(panel) {
  injectStyle("weekly-css", CSS);
  panel.innerHTML = `<section class="wk">
    <header class="wk-head"><h1>스케쥴</h1>
      <p class="wk-sub">요일별 고정 시간표예요. 한 번 넣으면 매주 같은 시간에 반복돼요.</p></header>
    <div class="wk-chips wk-who" aria-label="구성원 고르기"></div>
    <div class="wk-chips wk-days" aria-label="요일 고르기"></div>
    <div class="wk-warn-box"></div>
    <div class="wk-err-box"></div>
    <div class="wk-board-box"></div>
    <p class="wk-hint"></p>
  </section>`;
  panel.addEventListener("click", onClick);
  await load();
}

async function load() {
  try {
    S.items = await api("/weekly");
    S.error = "";
  } catch (err) {
    S.error = err.message;
  }
  render();
}

// ---------- 계산 ----------
// 보이는 항목 기준으로 표의 시작·끝 시간을 정합니다. 기본은 06:00~21:00.
function range() {
  let lo = BASE_LO;
  let hi = BASE_HI;
  for (const it of S.items) {
    if (!visible(it)) continue;
    lo = Math.min(lo, Math.floor(it.start_min / 60) * 60);
    hi = Math.max(hi, Math.ceil(it.end_min / 60) * 60);
  }
  return { lo, hi };
}

// 같은 사람의 시간이 겹치는 쌍
function conflictPairs() {
  const out = [];
  for (const m of selectedPeople()) {
    for (let d = 0; d < 7; d++) {
      if (!S.days.has(d)) continue;
      const list = S.items.filter((it) => it.member === m.id && it.dow === d).sort((a, b) => a.start_min - b.start_min);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          if (b.start_min < a.end_min && a.start_min < b.end_min) out.push({ m, d, a, b });
        }
      }
    }
  }
  return out;
}

// ---------- 그리기 ----------
function render() {
  const whoBox = $(".wk-who");
  const dayBox = $(".wk-days");
  const warnBox = $(".wk-warn-box");
  const errBox = $(".wk-err-box");
  const boardBox = $(".wk-board-box");
  const hint = $(".wk-hint");
  if (!whoBox || !boardBox) return;

  whoBox.innerHTML = members()
    .map(
      (m) => `<button type="button" class="wk-chip" data-who="${esc(m.id)}" aria-pressed="${S.who.has(m.id)}">
        <i class="wk-dot" style="--c:${esc(m.color)}"></i>${esc(m.name)}</button>`,
    )
    .join("");

  dayBox.innerHTML = DAYS.map(
    (d, i) => `<button type="button" class="wk-chip day" data-day="${i}" aria-pressed="${S.days.has(i)}">${d}</button>`,
  ).join("");

  errBox.textContent = S.error;

  const pairs = conflictPairs();
  warnBox.innerHTML = pairs.length
    ? `<div class="wk-warn"><b>⚠ 같은 사람의 시간이 겹치는 곳이 ${pairs.length}군데 있어요.</b>
        <ul>${pairs
          .slice(0, 6)
          .map(
            (p) =>
              `<li>${esc(p.m.name)} · ${DAYS[p.d]}요일 ${fmt(p.a.start_min)}~${fmt(p.b.end_min)}: ${esc(p.a.title)} ↔ ${esc(p.b.title)}</li>`,
          )
          .join("")}</ul>${pairs.length > 6 ? `<div>외 ${pairs.length - 6}건</div>` : ""}</div>`
    : "";

  const people = selectedPeople();
  const dayList = DAYS.map((_, i) => i).filter((i) => S.days.has(i));
  if (!people.length || !dayList.length) {
    boardBox.innerHTML = `<p class="wk-msg">${!people.length ? "구성원을 한 명 이상 골라 주세요." : "요일을 하나 이상 골라 주세요."}</p>`;
    hint.textContent = "";
    return;
  }

  const { lo, hi } = range();
  const H = (hi - lo) * PX;
  const colW = people.length * LANE_W;
  const totalW = TIME_W + dayList.length * colW;
  const editable = can("edit");

  const labels = [];
  for (let t = lo; t < hi; t += 60)
    labels.push(`<div class="wk-tl" style="top:${(t - lo) * PX}px">${pad(t / 60)}:00</div>`);

  const heads = dayList
    .map(
      (d) => `<div class="wk-dh" style="width:${colW}px"><b>${DAYS[d]}요일</b>
        <div class="wk-mrow">${people.map((m) => `<span style="width:${LANE_W}px;color:${esc(m.color)}">${esc(m.name)}</span>`).join("")}</div></div>`,
    )
    .join("");

  const cols = dayList.map((d) => dayColumn(d, people, lo, hi, colW, editable)).join("");

  const prev = $(".wk-scroll", boardBox);
  const layout = `${people.length}|${dayList.join(",")}`;
  const keep = prev ? { x: prev.scrollLeft, y: prev.scrollTop, same: S.layout === layout } : null;
  S.layout = layout;
  boardBox.innerHTML = `<div class="wk-scroll">
    <div class="wk-table" style="width:${totalW}px">
      <div class="wk-head"><div class="wk-corner"></div>${heads}</div>
      <div class="wk-body" style="height:${H}px">
        <div class="wk-times" style="height:${H}px">${labels.join("")}</div>
        ${cols}
      </div>
    </div></div>`;

  // 처음 열 때는 오늘 요일이 가운데 오게, 그 뒤로는 보던 자리 그대로
  const sc = $(".wk-scroll", boardBox);
  const todayIdx = (new Date().getDay() + 6) % 7;
  if (keep) sc.scrollTop = keep.y;
  if (keep && keep.same) sc.scrollLeft = keep.x;
  else {
    const pos = dayList.indexOf(todayIdx);
    if (pos >= 0)
      requestAnimationFrame(() => {
        const view = sc.clientWidth - TIME_W;
        sc.scrollLeft = Math.max(0, pos * colW + colW / 2 - view / 2);
      });
  }
  const ti = dayList.indexOf(todayIdx);
  if (ti >= 0) $$(".wk-dh", boardBox)[ti]?.classList.add("today");

  hint.textContent = editable
    ? "빈 곳을 누르면 그 시간에 추가돼요. 일정을 누르면 고칠 수 있어요. 옆으로 밀면 나머지 구성원도 볼 수 있어요."
    : "일정을 누르면 자세히 볼 수 있어요. 등록·수정·삭제는 기록하기 권한이 있는 사람만 할 수 있어요. 빨간 칸은 같은 사람의 시간이 겹친 곳이에요.";
}

function dayColumn(d, people, lo, hi, colW, editable) {
  const lines = [];
  for (let t = lo; t <= hi; t += 60) lines.push(`<div class="wk-line" style="top:${(t - lo) * PX}px"></div>`);

  const blocks = [];
  people.forEach((m, mi) => {
    const list = S.items
      .filter((it) => it.member === m.id && it.dow === d)
      .sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min);
    const ends = [];
    const lanes = list.map((it) => {
      let l = ends.findIndex((e) => e <= it.start_min);
      if (l < 0) {
        l = ends.length;
        ends.push(it.end_min);
      } else ends[l] = it.end_min;
      return l;
    });
    const count = Math.max(1, ends.length);
    const w = LANE_W / count;
    list.forEach((it, i) => {
      const conflict = list.some((o) => o !== it && o.start_min < it.end_min && it.start_min < o.end_min);
      const left = mi * LANE_W + lanes[i] * w + 2;
      const top = (it.start_min - lo) * PX + 1;
      const height = Math.max(4, (it.end_min - it.start_min) * PX - 2);
      blocks.push(`<button type="button" class="wk-item${conflict ? " conflict" : ""}" data-item="${esc(it.id)}"
        style="--c:${esc(m.color)};left:${left}px;width:${w - 4}px;top:${top}px;height:${height}px">
        <b>${esc(it.emoji)} ${esc(it.title)}</b><span>${fmt(it.start_min)}~${fmt(it.end_min)}</span></button>`);
    });
  });

  return `<div class="wk-dayc" data-dayc="${d}" style="width:${colW}px;height:${(hi - lo) * PX}px"${editable ? "" : ' data-ro="1"'}>
    ${lines.join("")}${blocks.join("")}</div>`;
}

// ---------- 누르기 ----------
function onClick(e) {
  const who = e.target.closest("[data-who]");
  if (who) {
    toggle(S.who, who.dataset.who);
    render();
    return;
  }
  const day = e.target.closest("[data-day]");
  if (day) {
    const d = Number(day.dataset.day);
    // 요일은 하나 이상 남아 있어야 해요
    if (S.days.has(d) && S.days.size === 1) return;
    toggle(S.days, d);
    render();
    return;
  }
  const item = e.target.closest("[data-item]");
  if (item) {
    const it = S.items.find((x) => x.id === item.dataset.item);
    if (it) openDetail(it);
    return;
  }
  const col = e.target.closest("[data-dayc]");
  if (col && can("edit") && !col.dataset.ro) {
    const d = Number(col.dataset.dayc);
    const rect = col.getBoundingClientRect();
    const { lo, hi } = range();
    const people = selectedPeople();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const mi = Math.min(people.length - 1, Math.max(0, Math.floor(x / LANE_W)));
    let start = Math.round((lo + y / PX) / 5) * 5;
    start = Math.min(hi - 5, Math.max(lo, start));
    openForm(null, { dow: d, start_min: start, member: people[mi] ? people[mi].id : defaultMember() });
  }
}

function toggle(set, v) {
  if (set.has(v)) set.delete(v);
  else set.add(v);
}

const defaultMember = () => {
  const mine = store.me && store.me.member_id;
  if (mine && memberById(mine)) return mine;
  return members()[0] ? members()[0].id : "";
};

const memberName = (id) => (memberById(id) || {}).name || "";

// ---------- 시트 ----------
function openDetail(it) {
  const body = document.createElement("div");
  body.className = "wk-detail";
  body.innerHTML = `<p><b>${esc(it.emoji)} ${esc(it.title)}</b></p>
    <p>${esc(memberName(it.member))} · ${DAYS[it.dow]}요일 ${fmt(it.start_min)} ~ ${fmt(it.end_min)}</p>
    ${it.memo ? `<p class="wk-hint">${esc(it.memo)}</p>` : ""}
    ${can("edit") ? '<div class="wk-actions"><span></span><button type="button" class="wk-btn" data-act="edit">고치기</button></div>' : ""}`;
  const sheet = openSheet({ title: "시간표", body });
  body.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="edit"]')) {
      closeSheet(sheet);
      setTimeout(() => openForm(it), 220);
    }
  });
}

const timeOptions = (fromMin, toMin, selected) => {
  let out = "";
  for (let t = fromMin; t <= toMin; t += 5) {
    out += `<option value="${fmt(t)}" ${t === selected ? "selected" : ""}>${fmt(t)}</option>`;
  }
  return out;
};

function openForm(item, preset = {}) {
  const editing = !!item;
  const v = item || {
    member: preset.member || defaultMember(),
    dow: preset.dow ?? 0,
    start_min: preset.start_min ?? 9 * 60,
    end_min: (preset.start_min ?? 9 * 60) + 60,
    title: "",
    emoji: "📌",
    memo: "",
  };
  const form = document.createElement("form");
  form.className = "wk-form";
  form.innerHTML = `
    <label>구성원<select name="member">${members()
      .map((m) => `<option value="${esc(m.id)}" ${m.id === v.member ? "selected" : ""}>${esc(m.name)}</option>`)
      .join("")}</select></label>
    <div class="wk-dowpick" role="group" aria-label="요일 (여러 개 고를 수 있어요)"><span>요일 <small>· 여러 개 고를 수 있어요</small></span>
      <div>${DAYS.map((d, i) => `<button type="button" data-dow="${i}" class="${i === 5 ? "sat" : i === 6 ? "sun" : ""}" aria-pressed="${i === v.dow}">${d}</button>`).join("")}</div>
      <div class="quick"><button type="button" data-days="0,1,2,3,4">평일</button><button type="button" data-days="5,6">주말</button><button type="button" data-days="0,1,2,3,4,5,6">매일</button></div>
    </div>
    <div class="wk-row">
      <label>시작<select name="start">${timeOptions(0, 1435, v.start_min)}</select></label>
      <label>끝<select name="end">${timeOptions(5, 1440, v.end_min)}</select></label>
    </div>
    <label>이름<input name="title" maxlength="60" value="${esc(v.title)}" placeholder="예: 피아노, 수영, 야근"></label>
    <div class="wk-emoji">
      <span>이모지</span>
      <button type="button" class="wk-emoji-btn" data-emoji-toggle aria-expanded="false"><span data-emoji-now>${esc(v.emoji)}</span> 선택</button>
      <div class="wk-emoji-grid" hidden>${EMOJIS.map(
        (em) =>
          `<button type="button" class="wk-em" data-em="${esc(em)}" aria-pressed="${em === v.emoji}" aria-label="${esc(em)}">${esc(em)}</button>`,
      ).join("")}</div>
      <input type="hidden" name="emoji" value="${esc(v.emoji)}">
    </div>
    <label>메모<textarea name="memo" rows="2" maxlength="500">${esc(v.memo)}</textarea></label>
    <p class="wk-form-err" hidden></p>
    <div class="wk-actions">
      ${editing ? '<button type="button" class="wk-btn danger" data-act="del">삭제</button>' : "<span></span>"}
      <button type="submit" class="wk-btn primary">${editing ? "저장" : "추가"}</button>
    </div>`;

  const sheet = openSheet({ title: editing ? "시간표 고치기" : "시간표 추가", body: form });
  const errBox = form.querySelector(".wk-form-err");

  // 이모지: 제목에 맞춰 추천하고, 직접 고르면 추천을 멈춥니다. 버튼을 누르면 목록이 펼쳐져요.
  let emojiTouched = editing;
  const showEmoji = (val) => {
    form.querySelector('input[name="emoji"]').value = val;
    form.querySelector("[data-emoji-now]").textContent = val;
    form.querySelectorAll("[data-em]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.em === val)));
  };
  form.addEventListener("input", (e) => {
    if (e.target.name === "title" && !emojiTouched) showEmoji(suggestEmoji(e.target.value));
  });
  // 요일: 눌러서 켜고 끄기. 평일·주말·매일은 한 번에
  const days = new Set([v.dow]);
  const drawDays = () =>
    form
      .querySelectorAll("[data-dow]")
      .forEach((b) => b.setAttribute("aria-pressed", String(days.has(Number(b.dataset.dow)))));
  form.addEventListener("click", (e) => {
    const db = e.target.closest("[data-dow]");
    if (db) {
      const d = Number(db.dataset.dow);
      if (days.has(d)) days.delete(d);
      else days.add(d);
      return drawDays();
    }
    const qb = e.target.closest("[data-days]");
    if (qb) {
      days.clear();
      qb.dataset.days.split(",").forEach((x) => days.add(Number(x)));
      return drawDays();
    }
    const toggleBtn = e.target.closest("[data-emoji-toggle]");
    if (toggleBtn) {
      const grid = form.querySelector(".wk-emoji-grid");
      grid.hidden = !grid.hidden;
      toggleBtn.setAttribute("aria-expanded", String(!grid.hidden));
      return;
    }
    const em = e.target.closest("[data-em]");
    if (em) {
      emojiTouched = true;
      showEmoji(em.dataset.em);
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const list = [...days].sort((a, b) => a - b);
    if (!list.length) {
      errBox.hidden = false;
      errBox.textContent = "요일을 하나 이상 골라 주세요.";
      return;
    }
    const payload = {
      member: String(f.get("member") || ""),
      start: String(f.get("start") || ""),
      end: String(f.get("end") || ""),
      title: String(f.get("title") || "").trim(),
      emoji: String(f.get("emoji") || "").trim() || "📌",
      memo: String(f.get("memo") || ""),
    };
    const btn = form.querySelector('button[type="submit"]');
    try {
      // 고를 때마다 요일별로 한 줄씩 저장해요. 고치는 중이면 지금 항목은 첫 요일(원래 요일이 남아 있으면 그 요일)로, 나머지는 새로 추가
      await busy(btn, async () => {
        let rest = list;
        if (editing) {
          const keep = list.includes(item.dow) ? item.dow : list[0];
          await api(`/weekly/${encodeURIComponent(item.id)}`, send("PUT", { ...payload, dow: keep }));
          rest = list.filter((d) => d !== keep);
        }
        for (const d of rest) await api("/weekly", send("POST", { ...payload, dow: d }));
      });
      closeSheet(sheet);
      const n = list.length;
      toast(
        editing
          ? n > 1
            ? `고치고 ${n - 1}개 요일에 더 넣었어요.`
            : "고쳤어요."
          : n > 1
            ? `${list.map((d) => DAYS[d]).join("·")} ${n}개 요일에 추가했어요.`
            : "추가했어요.",
      );
      await load();
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });

  form.querySelector('[data-act="del"]')?.addEventListener("click", async () => {
    const ok = await confirmSheet(`'${item.title}' 항목을 지울까요?`, { ok: "삭제", danger: true, title: "삭제" });
    if (!ok) return;
    try {
      await api(`/weekly/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      closeSheet(sheet);
      toast("지웠어요.");
      await load();
    } catch (err) {
      errBox.hidden = false;
      errBox.textContent = err.message;
    }
  });
}
