// 나의 기록장 — 탭1 일정/가계부 (schedule.js)
// 달력(공휴일·음력·일정·사진·지출/수입) · 요약 3칸 · D-DAY · 날짜를 누르면 장소/가계부 기록 · 설정
import { trackBase } from './config.js';
import {
  $, $$, esc, uid, pad2, won, compactWon, injectStyle,
  api, send, WEEK, parseYmd, addDays, weekday, todayStr, daysBetween, daysInMonth, isLeapYear, fmtDay, fmtMDW, ddayText,
  toLunar, toSolar, toSolarLoose, lunarLabel, holidaysForYear, store, can, loadBootstrap, uploadPlan, memberById, whoLabel,
  whoPicker, whoBadges, ICON, toast, openSheet, closeSheet, confirmSheet, busy, openViewer, compressImage, onDataChanged, dataChanged, storageGet, storageSet, chooseSheet, APP_VERSION, onResume, takeResumed, feat, hiddenTabs, TAB_NAMES } from './core.js';
import { openMoneyForm, openLedgerList, deleteEntry, rowHtml, cardPeriod, isCardSettle, sumOf, signedWon, renderAccountsSection } from './ledger.js';
// 가계부 요약(왼쪽): 통장(새마을금고 등) 내역만. 신용카드로 쓴 건 카드값이 통장에서 빠져나갈 때 '카드' 분류로 한 번만 세요.
const isBankRow = (x) => !isCardSettle(x);
const bankKind = (x) => (x.category === '카드' ? '카드' : '계좌');
import { openPlaceForm, openPlaceList, openPlaceDetail, deleteVisit, placeRowHtml } from './places.js';
import { mountMap } from './map.js';
import { mountWeather } from './weather.js';
import { suggestEmoji, suggestEmojis, EMOJI_CHOICES, EMOJI_GROUPS } from './emoji.js';
import { openPaste } from './paste.js';
import { mountRecord } from './record.js';

const EMOJIS = EMOJI_CHOICES;
// 제목에 어울리는 이모지 후보 줄 (없음 버튼 포함)
const emojiRecHtml = (title) => `<button type="button" class="emoji-btn none" data-emoji="" aria-label="없음">없음</button>${(suggestEmojis(title, 7).length ? suggestEmojis(title, 7) : ['📌']).map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}" aria-label="${x}">${x}</button>`).join('')}`;
// QR 로그인 구성원은 내부용 주소(@member.local)를 가져요. 화면에는 진짜 이메일만 보여 줘요.
const loginLabel = (m) => (m && m.email && !/@member\.local$/i.test(m.email) ? m.email : '');
const MEMBER_EMOJIS = ['👨', '👩', '🐻', '🐰', '🐥', '🦊', '🐼', '🐯', '🐨', '🐸', '🙂', '😎', '👵', '👴'];
const MEMBER_COLORS = ['#2f8fbf', '#3f9d4b', '#7c5ce0', '#d9822b', '#d6457a', '#b0563f', '#6b7280', '#c2a100'];
const REPEAT_LABEL = { none: '반복 안 함', weekly: '매주', monthly: '매월', yearly: '매년' };
const DDAY_DAYS = 30;
const CAL_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/></svg>';

const S = {
  panel: null,
  y: 0,
  m: 0,
  from: '',
  to: '',
  card: { from: '', to: '' },
  token: 0,
  events: null,
  visits: [],
  ledger: [],
  hol: new Map(),
  occ: new Map(),
  visitsBy: new Map(),
  moneyBy: new Map(),
  sel: null,
  day: null,
  swipedAt: 0,
};

/* ================= 시작 ================= */
// Cloudflare 로그인: 로그인한 때 ~ 끝나는 때 (유지 시간이 맞게 설정됐는지 보려고)
function loginSpan(se) {
  const f = (t) => {
    const d = new Date(t * 1000);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const h = se.iat ? Math.round((se.exp - se.iat) / 3600) : null;
  return esc(`${se.iat ? f(se.iat) + ' ~ ' : ''}${f(se.exp)}까지${h ? ` (${h >= 48 ? Math.round(h / 24) + '일' : h + '시간'})` : ''}`);
}

export async function mount(panel) {
  injectStyle('schedule-css', CSS);
  S.panel = panel;
  const t = parseYmd(todayStr());
  S.y = t.getFullYear();
  S.m = t.getMonth() + 1;
  // 잠깐 다른 앱에 갔다 와서 새로 불렸으면 보던 달·날짜로
  const back = takeResumed('sch');
  if (back && back.y && back.m) {
    S.y = back.y;
    S.m = back.m;
  }
  onResume('sch', () => ({ y: S.y, m: S.m, day: S.day ? S.day.date : null }));

  panel.innerHTML = `
    <div class="sch">
      <div class="sch-main">
        <header class="cal-head">
          <button type="button" class="cal-title" aria-label="달 고르기">
            <span class="cal-year num"></span>
            <span class="cal-month"><span class="num cal-month-num"></span><span class="cal-month-unit">월</span></span>
          </button>
          <input type="month" class="cal-picker" tabindex="-1" aria-hidden="true">
          <div class="cal-nav">
            <button type="button" class="icon-btn" data-nav="-1" aria-label="이전 달">${ICON.left}</button>
            <button type="button" class="today-btn" data-nav="today">오늘</button>
            <button type="button" class="icon-btn" data-nav="1" aria-label="다음 달">${ICON.right}</button>
            <button type="button" class="icon-btn emo" data-act="search" aria-label="글자로 찾기" title="글자로 찾기">🔍</button>
            ${can('edit') ? '<button type="button" class="icon-btn emo" data-act="paste" aria-label="붙여넣기" title="붙여넣기">📋</button>' : ''}
            ${can('ledger') ? '<button type="button" class="icon-btn emo" data-act="lstats" aria-label="가계부 분석" title="가계부 분석">📊</button><button type="button" class="icon-btn emo" data-act="carlog" aria-label="차계부" title="차계부">🚗</button>' : ''}
            ${can('edit') ? `<button type="button" class="icon-btn" data-act="snap" aria-label="사진 찍고 장소 기록">${ICON.camera}</button><input type="file" name="snapv" accept="video/*" capture="environment" hidden>` : ''}
            <button type="button" class="icon-btn gear-btn" data-act="settings" aria-label="설정">${ICON.gear}${store.me.admin && store.alerts ? `<span class="alert-dot" title="문제 알림">${store.alerts > 9 ? '9+' : store.alerts}</span>` : ''}</button>
          </div>
        </header>
        <div class="cal-week" aria-hidden="true">${WEEK.map((w, i) => `<span class="${i === 0 ? 'red' : i === 6 ? 'blue' : ''}">${w}</span>`).join('')}</div>
        <div class="cal-grid" aria-label="달력"></div>
        <p class="cal-legend" aria-hidden="true"><span class="lg-cam">${ICON.camera}사진·영상</span>${can('ledger') ? '<span class="lg-out">지출</span><span class="lg-in">수입</span><span>(만원)</span>' : ''}</p>
        <p class="cal-status" role="alert" hidden></p>
        <div class="media-strip" aria-label="이번 달 사진·영상" hidden></div>
        <section class="sums" aria-label="이번 달 요약"></section>
      </div>
      <aside class="sch-side">
        <section class="dday">
          <h2 class="side-title">D-DAY <small>앞으로 ${DDAY_DAYS}일</small></h2>
          <ul class="list dd-list"></ul>
        </section>
        <section id="weather-card"></section>
        <section id="map-card"></section>
      </aside>
    </div>
    <section id="record-card"></section>`;

  mountWeather($('#weather-card', panel)).catch((err) => console.error(err));
  mountMap($('#map-card', panel)).catch((err) => console.error(err));
  mountRecord($('#record-card', panel)).catch((err) => console.error(err)); // 수면·근무 기록 (동선 권한)

  const grid = $('.cal-grid', panel);
  const picker = $('.cal-picker', panel);

  panel.addEventListener('click', onPanelClick);
  picker.addEventListener('change', () => {
    const [y, m] = picker.value.split('-').map(Number);
    if (y && m) {
      S.y = y;
      S.m = m;
      refresh();
    }
  });

  grid.addEventListener('click', (e) => {
    if (Date.now() - S.swipedAt < 300) return; // 밀기 직후 잘못 눌림 방지
    if (S.lpSkip) return void (S.lpSkip = false); // 길게 누른 손을 뗄 때의 클릭 한 번은 무시
    const cell = e.target.closest('.day');
    if (!cell) return;
    if (S.range) return rangePick(cell.dataset.date);
    openDay(cell.dataset.date);
  });
  // 날짜를 길게 누르면: 여러 날 고르기 시작
  let lpT = null, lp0 = null;
  grid.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.day');
    if (!cell || !can('edit')) return;
    lp0 = { x: e.clientX, y: e.clientY };
    clearTimeout(lpT);
    lpT = setTimeout(() => {
      S.lpSkip = true;
      if (navigator.vibrate) navigator.vibrate(15);
      rangeStart(cell.dataset.date);
    }, 550);
  });
  grid.addEventListener('pointermove', (e) => {
    if (lpT && lp0 && Math.hypot(e.clientX - lp0.x, e.clientY - lp0.y) > 10) clearTimeout(lpT);
  });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) grid.addEventListener(k, () => clearTimeout(lpT));
  grid.addEventListener('pointerup', () => S.lpSkip && setTimeout(() => (S.lpSkip = false), 80));
  grid.addEventListener('contextmenu', (e) => e.preventDefault());

  // 좌우로 밀어서 달 넘기기
  let sx = 0;
  let sy = 0;
  let st = 0;
  grid.addEventListener(
    'touchstart',
    (e) => {
      const t0 = e.touches[0];
      sx = t0.clientX;
      sy = t0.clientY;
      st = Date.now();
    },
    { passive: true }
  );
  grid.addEventListener(
    'touchend',
    (e) => {
      const t1 = e.changedTouches[0];
      const dx = t1.clientX - sx;
      const dy = t1.clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 800) {
        S.swipedAt = Date.now();
        moveMonth(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );

  // 가계부·장소를 저장/삭제하면 다시 그립니다.
  onDataChanged((what) => refresh({ events: what === 'events' || what === 'all' }));

  await refresh({ events: true });
  if (back && back.day) openDay(back.day);
  const draft = takeResumed('draft');
  if (draft && draft.kind === 'money' && can('ledger'))
    import('./ledger.js')
      .then((m) => m.openMoneyForm({ ...(draft.opts || {}), draft }))
      .catch(() => {});
}

async function onPanelClick(e) {
  const t = e.target;
  const nav = t.closest('[data-nav]');
  if (nav) {
    if (nav.dataset.nav === 'today') {
      const t2 = parseYmd(todayStr());
      S.y = t2.getFullYear();
      S.m = t2.getMonth() + 1;
      refresh();
    } else moveMonth(Number(nav.dataset.nav));
    return;
  }
  if (t.closest('[data-act="paste"]')) return openPaste();
  // 📷 사진(여러 장) 또는 동영상을 먼저 찍고 → 오늘·지금 시각·지금 위치로 장소 기록
  if (t.closest('[data-act="snap"]')) {
    chooseSheet('무엇을 찍을까요?', [
      { key: 'photos', label: '📷 사진 여러 장 찍기', primary: true },
      { key: 'video', label: '🎬 동영상 찍기' },
    ], { title: '찍어서 장소 기록' }).then(async (k) => {
      if (k === 'photos') {
        const { openMultiCamera } = await import('./camera.js');
        const files = await openMultiCamera();
        if (files && files.length) openPlaceForm({ date: todayStr(), files, camera: true });
        return;
      }
      if (k === 'video') {
        const inp = $('[name="snapv"]', S.panel);
        inp.onchange = () => {
          const files = Array.from(inp.files || []);
          inp.value = '';
          if (files.length) openPlaceForm({ date: todayStr(), files, camera: true });
        };
        inp.click();
      }
    });
    return;
  }
  if (t.closest('[data-act="lstats"]')) return import('./ledgerstats.js').then((m) => m.openLedgerStats()).catch((err) => toast(err.message));
  if (t.closest('[data-act="card-export"]')) return import('./cardimport.js').then((m) => m.openCardExport({ from: S.card.from, to: S.card.to })).catch((err) => toast(err.message));
  if (t.closest('[data-act="carlog"]')) return import('./carlog.js').then((m) => m.openCarLog()).catch((err) => toast(err.message));
  const ms = t.closest('.ms-item');
  if (ms) {
    const v = (S.visits || []).find((x) => x.id === ms.dataset.popen);
    if (v) openPlaceDetail(v);
    return;
  }
  if (t.closest('[data-act="settings"]')) return openSettings();
  if (t.closest('[data-act="search"]')) return openSearch();
  if (t.closest('[data-act="kidsnote"]')) {
    // 열면 '새 글' 표시를 지워요
    storageSet('knSeen', Math.floor(Date.now() / 1000));
    if (S.kn) S.kn.isNew = false;
    renderSums();
    return import('./kidsnote.js')
      .then((m) => m.openKidsnote({ onClose: () => { S.knAsked = false; renderSums(); } }))
      .catch((err) => toast(err.message));
  }
  if (t.closest('[data-act="month-events"]')) return openMonthEvents();
  if (t.closest('[data-act="budget"]')) return openBudget();
  if (t.closest('.cal-title')) {
    const picker = $('.cal-picker', S.panel);
    picker.value = `${S.y}-${pad2(S.m)}`;
    try {
      picker.showPicker();
    } catch {
      picker.focus();
      picker.click();
    }
    return;
  }
  // 요약 3칸
  const sum = t.closest('[data-sum]');
  if (sum) {
    const kind = sum.dataset.kind;
    const ym = `${S.y}-${pad2(S.m)}`;
    const monthFrom = `${ym}-01`;
    const monthTo = `${ym}-${pad2(daysInMonth(S.y, S.m))}`;
    const label = { expense: '지출', income: '입금', all: '합계' }[kind];
    if (sum.dataset.sum === 'month')
      return openLedgerList({ title: `${S.m}월 통장 ${label}`, from: monthFrom, to: monthTo, kind, note: '신용카드 사용분 제외 (카드값은 \'카드\' 분류로)', pick: isBankRow, inLabel: '입금', outSplit: bankKind });
    if (sum.dataset.sum === 'samsung') {
      // 지출: 카드 주기(예 11/13~12/12) · 정산: 그 주기가 끝난 다음날~한 달(예 12/13~1/12, 보통 25일 입금) + 이 카드 취소·환불(주기 안)
      const split = new Set(store.accounts.filter((a) => a.split).map((a) => a.name));
      const name = { company: '회사 지출', personal: '개인 지출', all: '지출 (개인·회사)', net: '회사 지출', settle: '회사 지출' }[kind];
      const inCycle = (x) => x.date >= S.card.from && x.date <= S.card.to;
      const md2 = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8))}`;
      return openLedgerList({
        title: `${S.m}월 정산 삼성카드 ${name}`,
        from: S.card.from,
        to: [S.card.to, S.settleWin.to].sort().pop(),
        period: `지출 ${md2(S.card.from)}~${md2(S.card.to)} · 정산 ${md2(S.settleWin.from)}~${md2(S.settleWin.to)} 입금`,
        kind: kind === 'settle' ? 'income' : kind === 'net' ? 'all' : 'expense',
        outSplit: (x) => (x.scope === 'company' ? '회사' : '개인'),
        note: `이번 카드 주기에 쓴 돈과, 그걸 갚아 준 돈(보통 25일)을 비교해요`,
        inLabel: '정산',
        pick: (x) =>
          x.type === 'income'
            ? isSettleRow(x, split)
            : inCycle(x) && split.has(x.account) && (kind === 'company' || kind === 'net' || kind === 'settle' ? x.scope === 'company' : kind === 'personal' ? x.scope !== 'company' : true),
      });
    }
    if (sum.dataset.sum === 'place') return openPlaceList({ title: `${S.m}월 장소`, from: monthFrom, to: monthTo });
  }
  // D-DAY
  const ed = t.closest('[data-ev-edit]');
  if (ed) {
    const ev = (S.events || []).find((x) => x.id === ed.dataset.evEdit);
    if (ev) openEventForm(ed.dataset.date, ev);
    return;
  }
  const del = t.closest('[data-ev-del]');
  if (del) {
    const ev = (S.events || []).find((x) => x.id === del.dataset.evDel);
    if (ev) deleteEvent(ev);
    return;
  }
  const up = t.closest('.dd-open');
  if (up) return gotoDate(up.dataset.date);
}

function moveMonth(delta) {
  S.m += delta;
  if (S.m > 12) {
    S.m = 1;
    S.y++;
  } else if (S.m < 1) {
    S.m = 12;
    S.y--;
  }
  refresh();
}

async function gotoDate(date) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  if (y !== S.y || m !== S.m) {
    S.y = y;
    S.m = m;
    await refresh();
  }
  openDay(date);
}

/* ================= 데이터 불러오기 ================= */
async function refresh({ events = false } = {}) {
  const first = `${S.y}-${pad2(S.m)}-01`;
  const last = `${S.y}-${pad2(S.m)}-${pad2(daysInMonth(S.y, S.m))}`;
  const from = addDays(first, -weekday(first));
  const to = addDays(last, 6 - weekday(last));
  const rangeChanged = from !== S.from || to !== S.to;
  S.from = from;
  S.to = to;
  S.card = cardPeriod(S.y, S.m);
  S.settleWin = settleWindow(S.card);
  const token = ++S.token;
  renderHead();

  if (rangeChanged) {
    S.visits = [];
    S.ledger = [];
    indexData();
  }

  // 공휴일은 서버가 안 돼도 계산값으로 항상 나오므로 먼저 그립니다.
  const years = [...new Set([from, to].map((d) => Number(d.slice(0, 4))))];
  const hols = await Promise.all(years.map(holidaysForYear));
  if (token !== S.token) return;
  S.hol = new Map();
  for (const h of hols) h.map.forEach((names, d) => S.hol.set(d, names));
  if (S.events) S.occ = buildOcc(S.events, from, to);
  renderGrid();
  renderSums();

  // 가계부는 카드 정산 기간(전월 14일~)까지 한 번에 받습니다.
  const ledgerFrom = S.card.from < from ? S.card.from : from;
  // 정산(회사가 갚아 준 돈)은 카드 주기가 끝난 다음 한 달(보통 25일 입금)까지 받아야 해요
  const ledgerTo = [S.card.to, to, S.settleWin.to].sort().pop();
  const status = $('.cal-status', S.panel);
  try {
    const [evs, visits, ledger] = await Promise.all([
      events || !S.events ? api('/events') : Promise.resolve(S.events),
      api(`/visits?from=${from}&to=${to}`),
      can('ledger') ? api(`/ledger?from=${ledgerFrom}&to=${ledgerTo}`) : Promise.resolve([]), // 권한이 없으면 아예 요청하지 않음
    ]);
    if (token !== S.token) return;
    S.events = evs.map(normalizeEvent);
    S.visits = visits;
    S.ledger = ledger;
    status.hidden = true;
  } catch (err) {
    if (token !== S.token) return;
    status.textContent = err.message;
    status.hidden = false;
    S.events = S.events || [];
  }
  indexData();
  S.occ = buildOcc(S.events, from, to);
  renderGrid();
  renderSums();
  renderStrip();
  renderDday();
  if (S.day) renderDay();
}

function normalizeEvent(ev) {
  return { ...ev, memberIds: ev.members ? String(ev.members).split(',').filter((id) => id && memberById(id)) : [] };
}

function indexData() {
  S.visitsBy = new Map();
  for (const v of S.visits) {
    const d = v.dt.slice(0, 10);
    if (!S.visitsBy.has(d)) S.visitsBy.set(d, []);
    S.visitsBy.get(d).push(v);
  }
  S.moneyBy = new Map();
  for (const x of S.ledger) {
    if (!S.moneyBy.has(x.date)) S.moneyBy.set(x.date, { in: 0, out: 0, items: [] });
    const b = S.moneyBy.get(x.date);
    b.items.push(x);
    if (x.type === 'income') b.in += x.amount;
    else b.out += x.amount;
  }
}

/* ================= 반복 일정 계산 ================= */
// 일정 하나가 from~to 사이 어느 날짜에 나타나는지 계산합니다.
export function expandEvent(ev, from, to) {
  const out = [];
  const push = (date, nth = null, multi = false) => out.push({ date, ev, nth, multi });
  const fromY = Number(from.slice(0, 4));
  const toY = Number(to.slice(0, 4));

  if (ev.cal === 'lunar') {
    const [ly, lm, ld] = ev.date.split('-').map(Number);
    if (ev.repeat_rule === 'yearly') {
      // 양력 1~2월에는 전년도 음력 날짜가 들어 있어서 한 해 앞부터 봅니다.
      for (let y = Math.max(fromY - 1, ly); y <= toY; y++) {
        const s = toSolarLoose(y, lm, ld, y === ly && !!ev.leap);
        if (s && s >= from && s <= to) push(s, y - ly);
      }
    } else {
      const s = toSolar(ly, lm, ld, !!ev.leap);
      if (s && s >= from && s <= to) push(s);
    }
    return out;
  }

  const start = ev.date;
  const [sy, sm, sd] = start.split('-').map(Number);
  if (ev.repeat_rule === 'yearly') {
    for (let y = Math.max(sy, fromY); y <= toY; y++) {
      const day = sm === 2 && sd === 29 && !isLeapYear(y) ? 28 : sd;
      const s = `${y}-${pad2(sm)}-${pad2(day)}`;
      if (s >= from && s <= to && s >= start) push(s, y - sy);
    }
  } else if (ev.repeat_rule === 'monthly') {
    let y = fromY;
    let m = Number(from.slice(5, 7));
    const endM = toY * 12 + Number(to.slice(5, 7));
    while (y * 12 + m <= endM) {
      if (sd <= daysInMonth(y, m)) {
        const s = `${y}-${pad2(m)}-${pad2(sd)}`;
        if (s >= from && s <= to && s >= start) push(s);
      }
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  } else if (ev.repeat_rule === 'weekly') {
    let s = start >= from ? start : addDays(start, Math.ceil(daysBetween(start, from) / 7) * 7);
    for (; s <= to; s = addDays(s, 7)) push(s);
  } else {
    const end = ev.end_date && ev.end_date > start ? ev.end_date : start;
    if (end >= from && start <= to) {
      const last = end > to ? to : end;
      for (let s = start < from ? from : start; s <= last; s = addDays(s, 1)) push(s, null, end !== start);
    }
  }
  return out;
}

// 이번 달 일정 목록 (누르면 그날 보기)
function openMonthEvents() {
  const ym = `${S.y}-${pad2(S.m)}`;
  const days = [...(S.occ || new Map())].filter(([d]) => d.startsWith(ym)).sort((a, b) => a[0].localeCompare(b[0]));
  const rows = days
    .map(([d, list]) => {
      const items = list.filter((o) => !o.multi || d === `${ym}-01`);
      if (!items.length) return '';
      return `<li><button type="button" class="row" data-day="${d}"><span class="row-main"><b>${Number(d.slice(8))}일 (${WEEK[weekday(d)]})</b><small>${items.map((o) => `${esc(o.ev.emoji || '')} ${esc(o.ev.title)}${o.ev.time ? ` ${esc(o.ev.time)}` : ''}`).join(' · ')}</small></span></button></li>`;
    })
    .join('');
  const sheet = openSheet({ title: `${S.m}월 일정`, body: `<ul class="list">${rows || '<li class="hint" style="padding:16px 4px">이번 달 일정이 없어요.</li>'}</ul>` });
  sheet.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    closeSheet(sheet);
    setTimeout(() => openDay(b.dataset.day), 350);
  });
}

function buildOcc(events, from, to) {
  const map = new Map();
  for (const ev of events || []) {
    for (const o of expandEvent(ev, from, to)) {
      if (!map.has(o.date)) map.set(o.date, []);
      map.get(o.date).push(o);
    }
  }
  for (const list of map.values()) list.sort((a, b) => (a.ev.time || '').localeCompare(b.ev.time || '') || a.ev.title.localeCompare(b.ev.title));
  return map;
}

function nthLabel(ev, nth) {
  if (!nth || nth < 1) return '';
  if (Number(String(ev.date).slice(0, 4)) <= 1900) return ''; // 태어난 해를 모르는 날(1900년으로 넣음)은 몇 번째인지 안 보여요
  if (/생일|생신/.test(ev.title)) return `${nth}번째 ${ev.title.includes('생신') ? '생신' : '생일'}`;
  if (/제사|기일|추모/.test(ev.title)) return `${nth}주기`;
  return `${nth}주년`;
}

function eventColor(ev) {
  const m = ev.memberIds.length ? memberById(ev.memberIds[0]) : null;
  return m ? m.color : 'var(--ink-3)';
}

/* ================= 달력 그리기 ================= */
function renderHead() {
  $('.cal-year', S.panel).textContent = S.y;
  $('.cal-month-num', S.panel).textContent = S.m;
  $('.cal-title', S.panel).setAttribute('aria-label', `${S.y}년 ${S.m}월, 다른 달 고르기`);
}

// 달력 칸 금액: 넓은 화면은 999,000까지 그대로, 좁은 화면(접은 폰)은 10만 이상을 '27.8만'처럼 줄입니다.
// 달력 칸 금액: 만원 단위 숫자만 (예: 125,000 → 12.5, 44,208,675 → 4,421)
const cellWon = (n) => {
  const m = n / 10000;
  return m < 10 ? String(Math.max(0.1, Math.round(m * 10) / 10)) : Math.round(m).toLocaleString('ko-KR');
};

function renderGrid() {
  const grid = $('.cal-grid', S.panel);
  const today = todayStr();
  const ym = `${S.y}-${pad2(S.m)}`;
  const html = [];
  for (let d = S.from; d <= S.to; d = addDays(d, 1)) {
    const w = weekday(d);
    const hol = S.hol.get(d) || [];
    const occ = S.occ.get(d) || [];
    const visits = S.visitsBy.get(d) || [];
    const media = visits.reduce((n, v) => n + v.media.length, 0);
    const money = S.moneyBy.get(d);
    const lunar = toLunar(d);
    const isRed = w === 0 || hol.length > 0;
    const cls = [
      'day',
      d.slice(0, 7) === ym ? '' : 'out',
      media || visits.length ? 'has-mark' : '',
      isRed ? 'red' : w === 6 ? 'blue' : '',
      d === today ? 'today' : '',
      d === S.sel ? 'sel' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const lunarKey = lunar && (lunar.day === 1 || lunar.day === 15);
    const lunarText = lunar ? `${lunar.leap ? '윤' : ''}${lunar.month}.${lunar.day}` : '';

    const label = [
      fmtDay(d),
      hol.join(', '),
      occ.map((o) => o.ev.title).join(', '),
      visits.length ? `장소 ${visits.length}곳` : '',
      media ? `사진·영상 ${media}개` : '',
      money && money.out ? `지출 ${won(money.out)}원` : '',
      money && money.in ? `수입 ${won(money.in)}원` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const evHtml = occ
      .slice(0, 3)
      .map((o) => `<span class="ev" style="--mc:${eventColor(o.ev)}">${o.ev.emoji ? `<i>${esc(o.ev.emoji)}</i>` : ''}<b>${esc(o.ev.title)}</b></span>`)
      .join('');
    const more = occ.length > 3 ? `<span class="ev-more">+${occ.length - 3}</span>` : '';
    // 맨 위: 장소 몇 곳 · 사진·영상 몇 개
    const mark =
      visits.length || media
        ? `<span class="d-marks">${visits.length ? `<span class="d-pin" title="장소 ${visits.length}곳">${ICON.pin}<b>${visits.length}</b></span>` : ''}${media ? `<span class="d-cam" title="사진·영상 ${media}개">${ICON.camera}<b>${media}</b></span>` : ''}</span>`
        : '';

    html.push(`<button type="button" class="${cls}" data-date="${d}" aria-label="${esc(label)}">
      <span class="d-top"><span class="d-num">${Number(d.slice(8))}</span>${lunarText && (!mark || lunarKey) ? `<span class="d-lunar${lunarKey ? ' key' : ''}">${lunarText}</span>` : ''}${mark}</span>
      ${hol.length ? `<span class="d-hol">${esc(cellHoliday(hol))}</span>` : ''}
      ${occ.length ? `<span class="d-evs">${evHtml}${more}</span>` : ''}
      ${money && (money.out || money.in) ? `<span class="d-money num"><span class="m-out">${money.out ? cellWon(money.out) : ''}</span><span class="m-in">${money.in ? cellWon(money.in) : ''}</span></span>` : ''}
    </button>`);
  }
  grid.innerHTML = html.join('');
  if (S.range) markSel();
}

// 좁은 달력 칸에서 두 줄로 자연스럽게 나뉘도록 띄어쓰기를 넣은 이름
const CELL_NAMES = {
  대체공휴일: '대체 공휴일',
  임시공휴일: '임시 공휴일',
  부처님오신날: '부처님 오신 날',
  국회의원선거: '국회의원 선거',
  대통령선거: '대통령 선거',
  '설날 연휴': '설 연휴',
};
const cellHoliday = (names) => names.map((n) => CELL_NAMES[n] || n).join(', ');

function markSel() {
  const r = S.range;
  $$('.day', S.panel).forEach((c) => {
    const d = c.dataset.date;
    c.classList.toggle('sel', !r && d === S.sel);
    c.classList.toggle('rsel', !!r && (d === r.a || (r.b && d >= (r.a < r.b ? r.a : r.b) && d <= (r.a < r.b ? r.b : r.a))));
  });
}

/* ================= 여러 날 고르기 (일정 한꺼번에 넣기·지우기) ================= */
function rangeStart(date) {
  S.range = { a: date, b: null };
  let bar = $('.range-bar', S.panel);
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'range-bar';
    S.panel.appendChild(bar);
    bar.addEventListener('click', (e) => {
      if (e.target.closest('[data-rg="cancel"]')) rangeEnd();
      if (e.target.closest('[data-rg="go"]')) rangeMenu();
    });
  }
  rangeBar();
  markSel();
}
function rangeBar() {
  const bar = $('.range-bar', S.panel);
  if (!bar || !S.range) return;
  const r = S.range;
  bar.hidden = false;
  bar.innerHTML = `<span>${r.b ? `${fmtMD(rangeLo())} ~ ${fmtMD(rangeHi())} (${rangeDays().length}일)` : `시작 ${fmtMD(r.a)} · 끝 날짜를 누르세요`}</span>
    ${r.b ? '<button type="button" class="btn sm primary" data-rg="go">이 기간으로…</button>' : ''}<button type="button" class="btn sm" data-rg="cancel">취소</button>`;
}
const fmtMD = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const rangeLo = () => (S.range.b && S.range.b < S.range.a ? S.range.b : S.range.a);
const rangeHi = () => (S.range.b && S.range.b > S.range.a ? S.range.b : S.range.a);
function rangeDays() {
  const out = [];
  for (let d = rangeLo(); d <= rangeHi(); d = addDays(d, 1)) out.push(d);
  return out;
}
function rangePick(date) {
  if (!S.range.b && date !== S.range.a) S.range.b = date;
  else if (S.range.b) S.range = { a: date, b: null };
  rangeBar();
  markSel();
  if (S.range.b) rangeMenu();
}
function rangeEnd() {
  S.range = null;
  const bar = $('.range-bar', S.panel);
  if (bar) bar.hidden = true;
  markSel();
}
async function rangeMenu() {
  const days = rangeDays();
  const lo = days[0], hi = days[days.length - 1];
  const how = await chooseSheet(`${fmtMD(lo)} ~ ${fmtMD(hi)} · ${days.length}일`, [
    { key: 'long', label: `➕ 하나로 이어진 일정 (${fmtMD(lo)}~${fmtMD(hi)})`, primary: true },
    { key: 'daily', label: `➕ 매일 같은 일정 ${days.length}개` },
    { key: 'del', label: '🗑 이 기간 일정 지우기' },
  ]);
  if (!how) return;
  // 고르는 창이 닫히는 동안 잠깐 기다렸다가 다음 창을 열어요
  await new Promise((r) => setTimeout(r, 260));
  if (how === 'long') {
    rangeEnd();
    return openEventForm(lo, null, { endDate: hi });
  }
  if (how === 'daily') {
    rangeEnd();
    return openEventForm(lo, null, { daily: days });
  }
  return rangeDelete(lo, hi);
}
async function rangeDelete(lo, hi) {
  // 이 기간에 걸친 일정 (반복 일정·공휴일·여행은 빼요: 반복 일정은 하나씩 열어서 지워요)
  const list = (S.events || []).filter((ev) => ev.repeat_rule === 'none' && ev.cal === 'solar' && !String(ev.id).startsWith('plan-') && ev.date <= hi && (ev.end_date || ev.date) >= lo);
  const rep = (S.events || []).filter((ev) => ev.repeat_rule !== 'none').length;
  if (!list.length) {
    toast('이 기간에 지울 수 있는 일정이 없어요 (반복 일정은 하나씩 열어서 지워요)');
    return rangeEnd();
  }
  const body = document.createElement('div');
  body.innerHTML = `<p class="hint">지울 일정을 고르세요. 반복 일정은 여기서 빠져요.</p>
    <ul class="rg-list">${list.map((ev) => `<li><label><input type="checkbox" data-id="${esc(ev.id)}" checked> <span>${esc(ev.emoji || '')} <b>${esc(ev.title)}</b> <small>${ev.end_date && ev.end_date !== ev.date ? `${fmtMD(ev.date)}~${fmtMD(ev.end_date)}` : fmtMD(ev.date)}</small></span></label></li>`).join('')}</ul>
    <div class="row-act"><button type="button" class="btn danger" data-go>고른 일정 지우기</button></div>`;
  const sheet = openSheet({ title: `${fmtMD(lo)} ~ ${fmtMD(hi)} 일정 지우기`, body, onClose: rangeEnd });
  const go = $('[data-go]', body);
  const count = () => {
    const n = $$('input:checked', body).length;
    go.textContent = n ? `고른 일정 ${n}개 지우기` : '고른 일정이 없어요';
    go.disabled = !n;
  };
  body.addEventListener('change', count);
  count();
  go.addEventListener('click', () =>
    busy(go, async () => {
      const ids = $$('input:checked', body).map((c) => c.dataset.id);
      let n = 0;
      for (const id of ids) {
        try {
          await api(`/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
          n++;
        } catch {}
      }
      closeSheet(sheet);
      toast(`${n}개를 지웠어요`);
      dataChanged('events');
    })
  );
  void rep;
}

/* ================= 달력 아래 사진·영상 띠 ================= */
// 이번 달 장소 기록의 사진·영상을 작은 썸네일로 가로로 넘겨 봐요. 누르면 그 장소 기록이 열려요.
function renderStrip() {
  const box = $('.media-strip', S.panel);
  if (!box) return;
  const ym = `${S.y}-${pad2(S.m)}`;
  const items = [];
  for (const v of S.visits || []) {
    if (!v.dt.startsWith(ym)) continue;
    for (const m of v.media || []) items.push({ v, m });
  }
  items.sort((a, b) => a.v.dt.localeCompare(b.v.dt));
  box.hidden = !items.length;
  // 오른쪽 끝이 가장 최근, 왼쪽으로 넘기면 지난 사진(이 달 것만)
  requestAnimationFrame(() => (box.scrollLeft = box.scrollWidth));
  box.innerHTML = items
    .map(
      ({ v, m }) => `<button type="button" class="ms-item${m.kind === 'video' ? ' video' : ''}" data-popen="${esc(v.id)}" title="${esc(v.name)}">
        ${m.thumb ? `<img src="/api/media/${esc(m.thumb)}" alt="" loading="lazy">` : `<span class="ms-ph">${m.kind === 'video' ? '🎬' : '🖼️'}</span>`}
        ${m.kind === 'video' && m.thumb ? '<span class="ms-play" aria-hidden="true">▶</span>' : ''}
        <span class="ms-d num">${Number(v.dt.slice(8, 10))}</span></button>`
    )
    .join('');
}

/* ================= ⚙ 설정: 긴 칸은 접어 두기 ================= */
// 제목을 누르면 펼쳐져요. 펼친 칸은 이 휴대폰에 기억해요(다음에 열 때도 펼쳐진 채로).
const FOLD = ['로그인·기기', '카드·은행 문자', '기능·탭 보이기', '공휴일 표시', '처음 설정 도우미', '전체 내려받기', '휴대폰 달력 연동', '로그인한 계정', '내 맞춤', '여는 그림', '문제 알림', '무료 사용량', '키즈워치 연결', '키즈노트 연결', '카톡 월간 요약', '가족 구성원', '카드·계좌', '카드 정산 기간', '구글 시트 저장', '서버 업데이트', '내 휴대폰 연결', '앱 버전'];
// 설정 단순하게: 자주 쓰는 칸만 위에 두고, 나머지는 맨 아래 '더 보기' 안에 모아요
const MORE = ['무료 사용량', '키즈노트 연결', '카드·계좌', '카드 정산 기간', '공휴일 표시', '구글 시트 저장', '처음 설정 도우미', '전체 내려받기', '서버 업데이트', '휴대폰 달력 연동', '내 휴대폰 연결', '로그인한 계정', '여는 그림', '내 맞춤', '앱 버전'];
function simplifySettings(root) {
  const secs = $$(':scope > .set-sec', root).filter((s) => {
    const h = s.querySelector('h3');
    const t = h ? h.textContent : '';
    if (t.includes('문제 알림')) return !store.alerts; // 알림이 없으면 안쪽으로
    return MORE.some((k) => t.includes(k));
  });
  if (!secs.length) return;
  const d = document.createElement('details');
  d.className = 'set-more';
  let open = {};
  try {
    open = JSON.parse(storageGet('setOpen', '{}')) || {};
  } catch {}
  d.open = !!open['더 보기'];
  d.innerHTML = `<summary><h3>🛠 더 보기 <small class="fold-note" style="font-weight:500;color:var(--ink-3)">관리·고급 ${secs.length}개</small></h3></summary><div class="set-more-body"></div>`;
  d.addEventListener('toggle', () => {
    open['더 보기'] = d.open;
    storageSet('setOpen', JSON.stringify(open));
  });
  const body = d.lastElementChild;
  for (const s of secs) body.appendChild(s);
  const rep = $(':scope > .rep-sec', root);
  root.insertBefore(d, rep || null);
}
function foldSettings(root) {
  let open = {};
  try {
    open = JSON.parse(storageGet('setOpen', '{}')) || {};
  } catch {
    open = {};
  }
  for (const sec of $$(':scope > .set-sec', root)) {
    const h = sec.querySelector(':scope > h3');
    if (!h) continue;
    const key = FOLD.find((t) => h.textContent.includes(t));
    if (!key) continue;
    const d = document.createElement('details');
    d.className = `${sec.className} fold`;
    const sum = document.createElement('summary');
    sum.appendChild(h);
    // 접혀 있어도 알 수 있게 짧은 요약
    const note =
      key === '문제 알림' && store.alerts ? `${store.alerts}건` : key === '앱 버전' ? APP_VERSION : key === '가족 구성원' ? `${store.members.length}명` : key === '카드·계좌' ? `${store.accounts.length}개` : '';
    if (note) sum.insertAdjacentHTML('beforeend', `<small class="fold-note${key === '문제 알림' ? ' warn' : ''}">${esc(String(note))}</small>`);
    d.appendChild(sum);
    // 펼친 내용은 한 덩어리(왼쪽 선)로, 끝에 '▲ 접기' — 어디까지가 이 칸인지 보이게
    const body = document.createElement('div');
    body.className = 'fold-body';
    while (sec.firstChild) body.appendChild(sec.firstChild);
    d.appendChild(body);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'fold-close';
    close.textContent = `▲ ${key} 접기`;
    close.addEventListener('click', () => {
      d.open = false;
      sum.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    d.appendChild(close);
    d.open = open[key] != null ? !!open[key] : key === '문제 알림' && !!store.alerts;
    d.addEventListener('toggle', () => {
      open[key] = d.open;
      storageSet('setOpen', JSON.stringify(open));
    });
    sec.replaceWith(d);
  }
}

// 카드 주기가 끝난 다음날 ~ 한 달 뒤 같은 날: 그 주기 카드값을 회사가 갚아 주는 때(보통 25일)
function settleWindow(card) {
  const d = new Date(card.to + 'T00:00:00');
  const from = new Date(d.getTime() + 86400000);
  const to = new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()));
  const f = (x) => `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
  return { from: f(from), to: f(to) };
}
// 정산으로 치는 입금: 분류 '정산'이고 정산 기간 안 + 나누는 카드의 취소·환불(카드 주기 안)
function isSettleRow(x, split) {
  if (x.type !== 'income') return false;
  if (x.category === '정산') return x.date >= S.settleWin.from && x.date <= S.settleWin.to;
  return split.has(x.account) && x.date >= S.card.from && x.date <= S.card.to;
}
/* ================= 요약 3칸 ================= */
function renderSums() {
  const ym = `${S.y}-${pad2(S.m)}`;
  const last = daysInMonth(S.y, S.m);
  const monthRows = S.ledger.filter((x) => x.date.startsWith(ym) && isBankRow(x));
  const outCard = monthRows.filter((x) => x.type !== 'income' && bankKind(x) === '카드').reduce((n, x) => n + x.amount, 0);
  // 정산-삼성카드: 카드 정산 기간에 '개인/회사 나누는 카드'(삼성1·삼성4)로 쓴 지출
  const splitAccts = new Set(store.accounts.filter((a) => a.split).map((a) => a.name));
  const samsungRows = S.ledger.filter((x) => x.type === 'expense' && x.date >= S.card.from && x.date <= S.card.to && splitAccts.has(x.account));
  const sumAmt = (rows) => rows.reduce((n, x) => n + x.amount, 0);
  const company = sumAmt(samsungRows.filter((x) => x.scope === 'company'));
  const personal = sumAmt(samsungRows.filter((x) => x.scope !== 'company'));
  // 지출 = 이번 카드 주기의 회사 사용분, 정산 = 그 주기를 갚아 준 돈(주기 끝 다음날~한 달, 보통 25일 입금) + 이 카드 취소·환불
  // 합계 = 정산 − 회사 지출 → +면 받은 돈이 더 많음(덜 씀), −면 더 씀
  const settleRows = S.ledger.filter((x) => isSettleRow(x, splitAccts));
  const settle = sumAmt(settleRows);
  const settlePending = !settleRows.some((x) => x.category === '정산') && todayStr() <= S.settleWin.to;
  const visits = S.visits.filter((v) => v.dt.startsWith(ym));
  const photos = visits.reduce((n, v) => n + v.media.filter((m) => m.kind === 'image').length, 0);
  const videos = visits.reduce((n, v) => n + v.media.filter((m) => m.kind === 'video').length, 0);
  const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8))}`;
  // 이번 달 일정 수 (여러 날 이어지는 일정은 한 번만)
  let evCount = 0;
  for (const [d, list] of S.occ || new Map()) if (d.startsWith(ym)) evCount += list.filter((o) => !o.multi || d === `${ym}-01`).length;
  // 키즈노트: 새 글·댓글 표시(N)와 마지막 글 날짜 (가볍게 한 번씩만 물어봐요)
  if (store.features && store.features.kidsnote && feat('kidsnote') && !S.knAsked) {
    S.knAsked = true;
    api('/kidsnote/status')
      .then((k) => {
        const seen = Number(storageGet('knSeen', 0)) || 0;
        S.kn = { last_date: k.last_date || '', isNew: !!k.activity_at && k.activity_at > seen };
        renderSums();
      })
      .catch(() => {});
  }

  const moneyCard = (key, title, period, rows) => {
    const s = sumOf(rows);
    return `<article class="sum-card">
      <header><span class="sum-tag">가계부</span><h3>${title}</h3><p class="sum-period num">${period}</p></header>
      <button type="button" class="sum-row" data-sum="${key}" data-kind="expense"><span>지출</span><b class="num amt-out">${won(s.out)}</b><span class="sum-subs num"><span>카드 ${won(outCard)}</span><span>계좌 ${won(s.out - outCard)}</span></span></button>
      <button type="button" class="sum-row" data-sum="${key}" data-kind="income"><span>입금</span><b class="num amt-in">${won(s.inc)}</b></button>
      <button type="button" class="sum-row total" data-sum="${key}" data-kind="all"><span>합계</span><b class="num ${s.net < 0 ? 'amt-out' : s.net > 0 ? 'amt-in' : ''}">${signedWon(s.net)}</b></button>
    </article>`;
  };
  const showMoney = can('ledger'); // 아이들 화면에는 가계부 카드가 없습니다.
  // 💰 예산 (기능을 켰을 때): 카드값 빠져나간 것은 빼고, 이번 달 실제로 쓴 돈
  const budget = Number(store.settings && store.settings.budget_month) || 0;
  const spent = sumAmt(S.ledger.filter((x) => x.type === 'expense' && x.date.startsWith(ym) && !(isBankRow(x) && bankKind(x) === '카드')));
  const budgetCard = () => {
    if (!feat('budget')) return '';
    if (!budget) return `<article class="sum-card budget"><header><span class="sum-tag">예산</span><h3>${S.m}월 예산</h3></header>
      <button type="button" class="sum-row" data-act="budget"><span>한 달 예산을 정해 보세요</span><b class="num">설정</b></button></article>`;
    const left = budget - spent;
    const pct = Math.min(100, Math.round((spent / budget) * 100));
    const t = todayStr();
    const curMonth = t.startsWith(ym);
    const daysLeft = curMonth ? last - Number(t.slice(8)) + 1 : 0;
    const pace = curMonth && left > 0 ? Math.floor(left / daysLeft / 100) * 100 : 0;
    return `<article class="sum-card budget"><header><span class="sum-tag">예산</span><h3>${S.m}월 예산</h3><p class="sum-period num">${won(budget)}원</p></header>
      <button type="button" class="sum-row" data-act="budget"><span>쓴 돈</span><b class="num amt-out">${won(spent)}</b></button>
      <div class="bud-bar${pct >= 100 ? ' over' : pct >= 80 ? ' warn' : ''}"><i style="width:${pct}%"></i></div>
      <button type="button" class="sum-row total" data-act="budget"><span>${left >= 0 ? '남은 돈' : '넘은 돈'}</span><b class="num ${left < 0 ? 'amt-out' : 'amt-in'}">${won(Math.abs(left))}</b></button>
      ${pace ? `<p class="bud-pace">남은 ${daysLeft}일 · 하루 ${won(pace)}원씩 쓰면 맞아요</p>` : ''}</article>`;
  };
  // 개인/회사 나누는 카드가 있을 때만 '정산' 카드를 보여요
  const splitTitle = [...splitAccts].some((n) => /삼성/.test(n)) ? '삼성카드' : '회사카드';
  $('.sums', S.panel).classList.toggle('solo', !showMoney);
  $('.sums', S.panel).innerHTML =
    (showMoney
      ? moneyCard('month', `${S.m}월 합계`, `${S.m}/1~${S.m}/${last}`, monthRows) + budgetCard() +
        (splitAccts.size ? `<article class="sum-card samsung">
      <header><span class="sum-tag">정산</span><h3>${splitTitle} <button type="button" class="sum-x" data-act="card-export" title="엑셀로 내보내기">📤 내보내기</button></h3><p class="sum-period num">${md(S.card.from)}~${md(S.card.to)}</p></header>
      <button type="button" class="sum-row" data-sum="samsung" data-kind="all"><span>지출</span><b class="num amt-out">${won(company + personal)}</b><span class="sum-subs num"><span>개인 ${won(personal)}</span><span>회사 ${won(company)}</span></span></button>
      <button type="button" class="sum-row" data-sum="samsung" data-kind="settle"><span>정산 <small style="font-weight:400;color:var(--ink-3)">${md(S.settleWin.from)}~${md(S.settleWin.to)} 입금</small></span><b class="num amt-in">${settlePending ? '<small style="font-weight:500;color:var(--ink-3)">아직 안 들어옴</small>' : won(settle)}</b></button>
      <button type="button" class="sum-row total" data-sum="samsung" data-kind="net"><span>합계 <small style="font-weight:400;color:var(--ink-3)">정산−회사</small></span><b class="num ${settle - company < 0 ? 'amt-out' : settle - company > 0 ? 'amt-in' : ''}">${signedWon(settle - company)}</b></button>
    </article>` : '')
      : '') +
    `<article class="sum-card place">
      <header><span class="sum-tag">장소</span><h3>${S.m}월 기록</h3><p class="sum-period num">${S.m}/1~${S.m}/${last}</p></header>
      <button type="button" class="sum-row" data-sum="place" data-kind="visits"><span>장소</span><b class="num">${visits.length}<small>곳</small></b></button>
      <button type="button" class="sum-row" data-act="month-events"><span>일정</span><b class="num">${evCount}<small>개</small></b></button>
      <button type="button" class="sum-row" data-sum="place" data-kind="photos"><span>사진·영상</span><b class="num">${photos}<small>장</small>${videos ? ` <span class="pv">· ${videos}<small>개</small></span>` : ''}</b></button>
      ${store.features && store.features.kidsnote && feat('kidsnote') ? `<button type="button" class="sum-row kn-row" data-act="kidsnote"><span>🏫 키즈노트${S.kn && S.kn.isNew ? ' <i class="kn-new" aria-label="새 글">N</i>' : ''}<small class="kn-last">${S.kn && S.kn.last_date ? `마지막 글 ${Number(S.kn.last_date.slice(5, 7))}/${Number(S.kn.last_date.slice(8, 10))}` : '&nbsp;'}</small></span><b class="num" style="font-size:15px">보기<small>›</small></b></button>` : ''}
    </article>`;
}

/* ================= D-DAY ================= */
async function renderDday() {
  const ul = $('.dd-list', S.panel);
  const from = todayStr();
  const to = addDays(from, DDAY_DAYS);
  const years = [...new Set([from, to].map((d) => Number(d.slice(0, 4))))];
  const hols = await Promise.all(years.map(holidaysForYear));

  // 연휴(설날 연휴·설날·설날 연휴)는 한 줄로 묶습니다.
  const holDays = [];
  for (const h of hols) h.map.forEach((names, d) => d >= from && d <= to && holDays.push({ date: d, names }));
  holDays.sort((a, b) => a.date.localeCompare(b.date));
  const items = [];
  for (const h of holDays) {
    const base = h.names.map((n) => n.replace(' 연휴', ''));
    const prev = items[items.length - 1];
    if (prev && prev.hol && addDays(prev.end, 1) === h.date && base.some((b) => prev.base.includes(b) || b === '대체공휴일')) {
      prev.end = h.date;
      continue;
    }
    items.push({ date: h.date, end: h.date, hol: true, base, title: [...new Set(base)].join(', ') });
  }
  // 반복 일정은 가장 가까운 한 번만 보여 줍니다.
  for (const ev of S.events || []) {
    const occ = expandEvent(ev, from, to);
    if (!occ.length) continue;
    const o = occ[0];
    const end = o.multi ? occ[occ.length - 1].date : o.date;
    items.push({ date: o.date, end, ev, nth: o.nth });
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.hol ? -1 : 1) || (a.ev.time || '').localeCompare(b.ev.time || ''));

  const rows = items.map((it) => {
    const when = rangeText(it.date, it.end);
    const dd = ddayText(it.date, from);
    if (it.hol) {
      return `<li class="dd-row hol"><button type="button" class="dd-open" data-date="${it.date}">
        <span class="dd-emoji" aria-hidden="true">🎌</span>
        <span class="dd-main"><b>${esc(it.title)}</b><small>${esc(when)}</small></span>
        <span class="dd-d num${dd === 'D-DAY' ? ' now' : ''}">${dd}</span></button>${can('edit') ? '<span class="dd-btns ph" aria-hidden="true"></span>' : ''}</li>`;
    }
    const extra = [nthLabel(it.ev, it.nth), it.ev.time ? it.ev.time : ''].filter(Boolean).join(' · ');
    return `<li class="dd-row"><button type="button" class="dd-open" data-date="${it.date}">
      <span class="dd-emoji" aria-hidden="true">${esc(it.ev.emoji)}</span>
      <span class="dd-main"><b>${esc(it.ev.title)}</b><small>${esc(when)}${extra ? ` · ${esc(extra)}` : ''}</small></span>
      <span class="dd-d num${dd === 'D-DAY' ? ' now' : ''}">${dd}</span></button>
      ${can('edit') ? `<span class="dd-btns"><button type="button" class="btn sm" data-ev-edit="${esc(it.ev.id)}" data-date="${it.date}">수정</button><button type="button" class="btn sm danger" data-ev-del="${esc(it.ev.id)}">삭제</button></span>` : ''}</li>`;
  });
  // 처음 5개만 보이고, 나머지는 펼쳐서 봐요
  const SHOW = 5;
  const more = rows.length - SHOW;
  ul.innerHTML =
    rows.slice(0, SHOW).join('') ||
    `<li class="empty">앞으로 ${DDAY_DAYS}일 동안 공휴일이나 등록된 일정이 없어요.</li>`;
  let wrap = $('.dd-more', S.panel);
  if (!wrap) {
    wrap = document.createElement('details');
    wrap.className = 'dd-more';
    ul.after(wrap);
    wrap.addEventListener('toggle', () => {
      S.ddOpen = wrap.open;
      $('summary', wrap).textContent = wrap.open ? '접기' : `${wrap.dataset.n}개 더 보기`;
    });
  }
  wrap.hidden = more <= 0;
  wrap.dataset.n = String(Math.max(0, more));
  wrap.open = !!S.ddOpen && more > 0;
  wrap.innerHTML = `<summary>${wrap.open ? '접기' : `${more}개 더 보기`}</summary><ul class="list dd-list-more">${rows.slice(SHOW).join('')}</ul>`;
}

// 10월 3일 (토) / 10월 3일 (토) ~ 5일 (월) / 9월 30일 (수) ~ 10월 2일 (금)
function rangeText(a, b) {
  if (!b || b === a) return fmtMDW(a);
  const end = a.slice(0, 7) === b.slice(0, 7) ? fmtMDW(b).replace(/^\d+월 /, '') : fmtMDW(b);
  return `${fmtMDW(a)} ~ ${end}`;
}

/* ================= 날짜를 눌렀을 때 ================= */
function openDay(date) {
  S.sel = date;
  markSel();
  const sheet = openSheet({
    title: `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`,
    className: 'day-sheet',
    onClose: () => {
      if (S.day && S.day.sheet === sheet) S.day = null;
      S.sel = null;
      markSel();
    },
  });
  S.day = { sheet, date };
  sheet.body.addEventListener('click', onDayClick);
  renderDay();
}

function renderDay() {
  const { sheet, date } = S.day;
  const w = weekday(date);
  const hol = S.hol.get(date) || [];
  const occ = S.occ.get(date) || [];
  const visits = S.visitsBy.get(date) || [];
  const money = S.moneyBy.get(date) || { in: 0, out: 0, items: [] };
  const tone = w === 0 || hol.length ? 'red' : w === 6 ? 'blue' : '';

  const evRows = occ
    .map((o) => {
      const ev = o.ev;
      const time = ev.time ? `${ev.time}${ev.end_time ? `~${ev.end_time}` : ''}` : '';
      const tags = [
        time,
        ev.cal === 'lunar' ? `음력 ${Number(ev.date.slice(5, 7))}월 ${Number(ev.date.slice(8))}일` : '',
        ev.repeat_rule !== 'none' ? REPEAT_LABEL[ev.repeat_rule] : '',
        nthLabel(ev, o.nth),
      ].filter(Boolean);
      return `<li><button type="button" class="row ev-row" data-ev="${esc(ev.id)}">
        <span class="row-emoji" aria-hidden="true">${esc(ev.emoji)}</span>
        <span class="row-main"><b>${esc(ev.title)}</b>${tags.length ? `<small>${esc(tags.join(', '))}</small>` : ''}${ev.memo ? `<small class="memo">${esc(ev.memo)}</small>` : ''}${evPhotos(ev).length ? `<small>📷 사진 ${evPhotos(ev).length}장</small>` : ''}</span>
        <span class="row-side">${whoBadges(ev.memberIds)}</span>
      </button></li>`;
    })
    .join('');

  const canEdit = can('edit');
  const empty = !occ.length && !visits.length && !money.items.length;
  sheet.body.innerHTML = `
    <div class="day-hero ${tone}">
      <span class="num day-hero-num">${Number(date.slice(8))}</span>
      <span class="day-hero-text">
        <span class="day-hero-w">${WEEK[w]}요일</span>
        <span class="day-hero-l">음력 ${esc(lunarLabel(date))}</span>
        ${hol.length ? `<span class="day-hero-h">${esc(hol.join(', '))}</span>` : ''}
      </span>
    </div>
    ${
      canEdit
        ? `<div class="choice${can('ledger') ? ' three' : ''}">
      <button type="button" class="choice-btn c-place" data-act="place">${ICON.pin}<b>장소</b><small>다녀온 곳·사진</small></button>
      ${can('ledger') ? `<button type="button" class="choice-btn c-money" data-act="money">${ICON.wallet}<b>가계부</b><small>지출·수입</small></button>` : ''}
      <button type="button" class="choice-btn c-event" data-act="event">${CAL_ICON}<b>일정·기념일</b><small>약속·생일</small></button>
    </div>
    <button type="button" class="btn sm" data-act="range" style="margin:6px 0 2px">📅 여기부터 여러 날 고르기 (일정 한꺼번에 넣기·지우기)</button>`
        : ''
    }
    ${empty ? (canEdit ? `<p class="day-empty">아직 기록이 없어요. 위에서 ${can('ledger') ? '장소나 가계부를' : '장소를'} 골라 기록해 보세요.</p>` : '<p class="day-empty">이 날에는 기록이 없어요.</p>') : ''}
    ${occ.length ? `<section class="day-sec"><h3>일정·기념일</h3><ul class="list">${evRows}</ul></section>` : ''}
    ${visits.length ? `<section class="day-sec"><h3>장소 <span class="sec-sum">${visits.length}곳</span></h3><ul class="list">${visits.map(placeRowHtml).join('')}</ul></section>` : ''}
    ${
      money.items.length
        ? `<section class="day-sec"><h3>가계부 <span class="sec-sum num">${money.out ? `<span class="amt-out">지출 ${won(money.out)}</span>` : ''}${money.out && money.in ? ' · ' : ''}${money.in ? `<span class="amt-in">수입 ${won(money.in)}</span>` : ''}</span></h3><ul class="list">${money.items.map(rowHtml).join('')}</ul></section>`
        : ''
    }`;
}

async function onDayClick(e) {
  if (!S.day) return;
  const date = S.day.date;
  const t = e.target;
  const act = t.closest('[data-act]');
  if (act) {
    if (act.dataset.act === 'place') return openPlaceForm({ date });
    if (act.dataset.act === 'money') return openMoneyForm({ date });
    if (act.dataset.act === 'event') return openEventForm(date);
    if (act.dataset.act === 'range') {
      closeSheet(S.day.sheet);
      setTimeout(() => {
        rangeStart(date);
        toast('끝 날짜를 누르세요. 달을 넘겨서 골라도 돼요. (날짜를 길게 눌러도 시작돼요)', { ms: 3500 });
      }, 250);
      return;
    }
  }
  const evBtn = t.closest('[data-ev]');
  if (evBtn) {
    const ev = (S.events || []).find((x) => x.id === evBtn.dataset.ev);
    if (ev) can('edit') ? openEventForm(date, ev) : openEventView(date, ev);
    return;
  }
  const findVisit = (id) => S.visits.find((x) => x.id === id);
  const findMoney = (id) => S.ledger.find((x) => x.id === id);
  const pe = t.closest('[data-pedit]');
  if (pe) return findVisit(pe.dataset.pedit) && openPlaceForm({ visit: findVisit(pe.dataset.pedit) });
  const pd = t.closest('[data-pdel]');
  if (pd) return findVisit(pd.dataset.pdel) && deleteVisit(findVisit(pd.dataset.pdel));
  const po = t.closest('[data-popen]');
  if (po) return findVisit(po.dataset.popen) && openPlaceDetail(findVisit(po.dataset.popen));
  const mco = t.closest('[data-co]');
  if (mco) return import('./ledger.js').then((m) => m.toggleCompany(findMoney(mco.dataset.co), mco));
  const me = t.closest('[data-edit]');
  if (me) return findMoney(me.dataset.edit) && openMoneyForm({ date, entry: findMoney(me.dataset.edit) });
  const md = t.closest('[data-del]');
  if (md) return findMoney(md.dataset.del) && deleteEntry(findMoney(md.dataset.del));
}

/* ================= 일정·기념일 추가/수정 ================= */
async function deleteEvent(ev) {
  const ok = await confirmSheet(`'${ev.title}' 일정을 삭제할까요?${ev.repeat_rule !== 'none' ? ' 반복되는 날짜가 모두 지워져요.' : ''}`, { ok: '삭제', danger: true });
  if (!ok) return false;
  try {
    await api(`/events/${encodeURIComponent(ev.id)}`, { method: 'DELETE' });
    toast('삭제했어요');
    dataChanged('events');
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
}

// 보기만 가능한 사람이 일정을 눌렀을 때: 수정 화면 대신 내용만 보여 줍니다.
function openEventView(date, ev) {
  const tags = [
    ev.time ? `${ev.time}${ev.end_time ? `~${ev.end_time}` : ''}` : '',
    ev.cal === 'lunar' ? `음력 ${Number(ev.date.slice(5, 7))}월 ${Number(ev.date.slice(8))}일${ev.leap ? ' (윤달)' : ''}` : '',
    ev.repeat_rule !== 'none' ? REPEAT_LABEL[ev.repeat_rule] : '',
  ].filter(Boolean);
  const when = ev.repeat_rule === 'none' && ev.end_date && ev.end_date !== ev.date ? rangeText(ev.date, ev.end_date) : fmtMDW(date);
  openSheet({
    title: '일정',
    className: 'ev-view-sheet',
    body: Object.assign(document.createElement('div'), {
      className: 'ev-view',
      innerHTML: `<div class="ev-view-head"><span class="row-emoji" aria-hidden="true">${esc(ev.emoji)}</span><h3 class="ev-view-title">${esc(ev.title)}</h3></div>
        <p class="ev-view-when">${esc(when)}${tags.length ? ` · ${esc(tags.join(', '))}` : ''}</p>
        ${ev.memberIds && ev.memberIds.length ? `<div class="who-row">${whoBadges(ev.memberIds)}</div>` : '<div class="who-row">가족 모두</div>'}
        ${ev.memo ? `<p class="ev-view-memo">${esc(ev.memo)}</p>` : ''}
        ${photoStrip(evPhotos(ev).map((x) => ({ src: mediaUrl(x.thumb || x.id), key: x.id })), false)}
        <p class="hint">일정은 기록하기 권한이 있는 사람만 고칠 수 있어요.</p>`,
    }),
  });
  const v = $$('.ev-view-sheet').pop();
  if (v)
    v.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pv]');
      if (!b) return;
      const list = evPhotos(ev);
      openViewer(list.map((x) => ({ id: x.id, kind: 'image' })), Math.max(0, list.findIndex((x) => x.id === b.dataset.pv)));
    });
}

// ---------- 일정 사진 ----------
const mediaUrl = (id) => `/api/media/${encodeURIComponent(id)}`;
function evPhotos(ev) {
  if (!ev || !ev.photos) return [];
  if (Array.isArray(ev.photos)) return ev.photos;
  try {
    const a = JSON.parse(ev.photos);
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function photoStrip(items, edit) {
  if (!items.length && !edit) return '';
  return `<div class="ev-photos">${items
    .map((x) => `<button type="button" class="ev-ph" data-pv="${esc(x.key)}"><img src="${esc(x.src)}" alt="" loading="lazy">${x.busy ? '<span class="busy">올리는 중</span>' : ''}${edit ? `<span class="x" data-prm="${esc(x.key)}" aria-label="사진 빼기">✕</span>` : ''}</button>`)
    .join('')}</div>`;
}
function pickImages({ multiple = true } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = multiple;
    inp.onchange = () => resolve(Array.from(inp.files || []));
    inp.click();
  });
}
// 원본(긴 변 2000px)과 작은 사진(320px)을 올려요
async function uploadEventPhoto(eventId, file) {
  const id = uid();
  const thumb = uid();
  const q = (o) => new URLSearchParams(o).toString();
  const big = await compressImage(file, 2000, 0.85);
  await api('/media?' + q({ id, kind: 'image', trip_id: eventId, name: file.name || 'photo.jpg', taken_at: new Date(file.lastModified || Date.now()).toISOString() }), { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: big });
  try {
    const small = await compressImage(file, 320, 0.72);
    await api('/media?' + q({ id: thumb, kind: 'thumb', trip_id: eventId, parent_id: id, name: file.name || 'photo.jpg' }), { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: small });
    return { id, thumb };
  } catch {
    return { id, thumb: '' };
  }
}

// 일정 알림: 시간이 있는 일정은 'N분 전', 하루 종일 일정은 당일 오전 9시 / 전날 저녁 8시
const REMIND_OPTS = [
  ['', '알림 없음'],
  ['at', '시작할 때 (하루 종일이면 당일 아침 9시)'],
  ['10', '10분 전'],
  ['30', '30분 전'],
  ['60', '1시간 전'],
  ['120', '2시간 전'],
  ['prev', '하루 전 (하루 종일이면 전날 저녁 8시)'],
];

function openEventForm(date, ev = null, opts = {}) {
  const editing = !!ev;
  const lunarNow = toLunar(date) || { year: Number(date.slice(0, 4)), month: 1, day: 1, leap: false };
  const st = ev
    ? {
        cal: ev.cal,
        repeat: ev.repeat_rule,
        solar: ev.cal === 'solar' ? ev.date : toSolar(...ev.date.split('-').map(Number), !!ev.leap) || date,
        lunar:
          ev.cal === 'lunar'
            ? { year: Number(ev.date.slice(0, 4)), month: Number(ev.date.slice(5, 7)), day: Number(ev.date.slice(8)), leap: !!ev.leap }
            : toLunar(ev.date) || lunarNow,
      }
    : { cal: 'solar', repeat: 'none', solar: date, lunar: lunarNow };

  const f = document.createElement('form');
  f.className = 'form ev-form';
  f.noValidate = true;
  const years = [];
  for (let y = 2050; y >= 1930; y--) years.push(y);
  f.innerHTML = `
    <label class="field"><span>제목</span><input name="title" maxlength="100" placeholder="예: 지우 생일, 치과 예약" value="${esc(ev ? ev.title : '')}" autocomplete="off"></label>
    <div class="field who-field"><span>누구 일정인가요</span></div>
    <div class="field emoji-field"><span>추천 이모지</span>
      <button type="button" class="emoji-pick" data-act="emoji-open" aria-expanded="false"><span class="emoji-now"></span><small class="emoji-note">제목을 보고 골랐어요 · 눌러서 바꾸기</small></button>
      <input type="hidden" name="emoji" value="${esc(ev ? ev.emoji : suggestEmoji(''))}">
      <div class="emoji-panel" hidden>
        <p class="emoji-gh">✨ 제목에 어울리는 것</p>
        <div class="emoji-grid emoji-rec">${emojiRecHtml(ev ? ev.title : '')}</div>
        ${EMOJI_GROUPS.map(([g, list]) => `<p class="emoji-gh">${esc(g)}</p><div class="emoji-grid">${list.map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}" aria-label="${x}">${x}</button>`).join('')}</div>`).join('')}
        <label class="emoji-custom"><span>직접 입력</span><input name="emoji_custom" maxlength="8" placeholder="키보드 이모지" autocomplete="off"></label>
      </div>
    </div>
    <div class="field"><span>날짜 기준</span>
      <div class="seg cal-seg"><button type="button" data-cal="solar">양력</button><button type="button" data-cal="lunar">음력</button></div>
    </div>
    <div class="solar-box">
      <label class="field"><span>날짜</span><input type="date" name="date" value="${st.solar}"></label>
    </div>
    <div class="lunar-box">
      <div class="lunar-row">
        <label class="field"><span>음력 연도</span><select name="ly">${years.map((y) => `<option value="${y}">${y}</option>`).join('')}</select></label>
        <label class="field"><span>월</span><select name="lm">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join('')}</select></label>
        <label class="field"><span>일</span><select name="ld">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${i + 1}일</option>`).join('')}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="leap"> 윤달</label>
      <p class="lunar-preview"></p>
    </div>
    <div class="field"><span>반복</span>
      <div class="seg rep-seg">${Object.entries(REPEAT_LABEL)
        .map(([k, v]) => `<button type="button" data-rep="${k}">${k === 'none' ? '안 함' : v}</button>`)
        .join('')}</div>
    </div>
    <div class="field"><span>시간</span>
      <label class="check"><input type="checkbox" name="allday"> 하루 종일</label>
      <div class="time-row"><input type="time" name="time" aria-label="시작 시간"><span aria-hidden="true">~</span><input type="time" name="end_time" aria-label="끝나는 시간"></div>
    </div>
    ${feat('remind') ? `<label class="field"><span>🔔 알림 <small class="hint">카톡으로 와요 (⚙ 카톡 연결한 사람만)</small></span><select name="remind">${REMIND_OPTS.map(([v, t]) => `<option value="${v}"${(ev ? ev.remind || '' : '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
    ${opts.daily ? `<p class="hint" style="margin:0">📅 <b>${opts.daily.length}일</b>(${fmtMD(opts.daily[0])} ~ ${fmtMD(opts.daily[opts.daily.length - 1])})에 같은 일정을 하루씩 따로 넣어요.</p>` : ''}
    <label class="field end-field"${opts.daily ? ' hidden' : ''}><span>끝나는 날 (여러 날 이어지는 일정일 때)</span><input type="date" name="end_date" value="${esc(ev ? ev.end_date : opts.endDate || '')}"></label>
    <label class="field"><span>메모</span><textarea name="memo" rows="3" maxlength="2000">${esc(ev ? ev.memo : '')}</textarea></label>
    <div class="field"><span>사진 <small class="hint">최대 20장</small></span>
      <div class="ev-pics"></div>
      <div class="btn-row"><button type="button" class="btn" data-act="ph-cam">📷 사진 찍기</button><button type="button" class="btn" data-act="ph-pick">🖼 갤러리에서 고르기</button></div>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">
      ${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ''}
      <button type="submit" class="btn primary">저장</button>
    </div>
    ${editing && ev.created_by ? `<p class="hint">등록한 사람: ${esc(whoLabel(ev.created_by))}</p>` : ''}`;

  const who = whoPicker(ev ? ev.memberIds : '');
  $('.who-field', f).appendChild(who.el);
  // 사진: 이미 올린 것(kept) + 새로 고른 것(fresh, 저장할 때 올려요)
  const evId = ev ? ev.id : uid();
  let kept = evPhotos(ev).slice();
  const fresh = []; // { key, file, url }
  const drawPics = () => {
    $('.ev-pics', f).innerHTML = photoStrip([...kept.map((x) => ({ src: mediaUrl(x.thumb || x.id), key: x.id })), ...fresh.map((x) => ({ src: x.url, key: x.key, busy: x.busy }))], true);
    const full = kept.length + fresh.length >= 20;
    $$('[data-act="ph-cam"],[data-act="ph-pick"]', f).forEach((b) => (b.disabled = full));
  };
  const addFiles = (files) => {
    const room = 20 - kept.length - fresh.length;
    for (const file of files.slice(0, room)) fresh.push({ key: uid(), file, url: URL.createObjectURL(file) });
    if (files.length > room) toast(`사진은 20장까지예요. ${files.length - room}장은 빼고 넣었어요.`);
    drawPics();
  };
  const sheet = openSheet({
    title: editing ? '일정·기념일 수정' : '일정·기념일 추가',
    body: f,
    onClose: () => fresh.forEach((x) => URL.revokeObjectURL(x.url)),
  });
  drawPics();
  const el = (n) => f.elements[n];

  el('ly').value = String(st.lunar.year);
  el('lm').value = String(st.lunar.month);
  el('ld').value = String(st.lunar.day);
  el('leap').checked = !!st.lunar.leap;
  el('allday').checked = !(ev && ev.time);
  el('time').value = ev && ev.time ? ev.time : '09:00';
  el('end_time').value = ev && ev.end_time ? ev.end_time : '';

  const syncEmoji = () => {
    const v = el('emoji').value.trim();
    $$('.emoji-btn', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.emoji === v)));
    $('.emoji-now', f).textContent = v || '없음';
    $('.emoji-now', f).classList.toggle('none', !v);
    $('.emoji-note', f).textContent = emojiTouched ? '직접 고른 이모지 · 눌러서 바꾸기' : '제목을 보고 골랐어요 · 눌러서 바꾸기';
  };
  // 새 일정은 제목에 맞춰 이모지를 추천하고, 사용자가 직접 고르면 추천을 멈춥니다.
  let emojiTouched = !!ev;
  const lunarPreview = () => {
    const s = toSolar(el('ly').value, el('lm').value, el('ld').value, el('leap').checked);
    const p = $('.lunar-preview', f);
    if (s) {
      p.textContent = `양력으로 ${Number(s.slice(0, 4))}년 ${fmtDay(s)}`;
      p.classList.remove('warn');
    } else {
      p.textContent = el('leap').checked ? '그해에는 이 달의 윤달이 없어요.' : '그해 그 달에는 이 날짜가 없어요. (매년 반복이면 29일로 표시돼요)';
      p.classList.add('warn');
    }
    return s;
  };
  const sync = () => {
    $$('.cal-seg button', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cal === st.cal)));
    $$('.rep-seg button', f).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rep === st.repeat));
      b.hidden = st.cal === 'lunar' && (b.dataset.rep === 'weekly' || b.dataset.rep === 'monthly');
    });
    $('.solar-box', f).hidden = st.cal !== 'solar';
    $('.lunar-box', f).hidden = st.cal !== 'lunar';
    $('.end-field', f).hidden = !(st.cal === 'solar' && st.repeat === 'none');
    $('.time-row', f).hidden = el('allday').checked;
    if (st.cal === 'lunar') lunarPreview();
  };

  f.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-act="emoji-open"]')) {
      const panel = $('.emoji-panel', f);
      panel.hidden = !panel.hidden;
      $('.emoji-pick', f).setAttribute('aria-expanded', String(!panel.hidden));
      return;
    }
    const em = t.closest('.emoji-btn');
    if (em) {
      emojiTouched = true;
      el('emoji').value = em.dataset.emoji;
      el('emoji_custom').value = '';
      syncEmoji();
      $('.emoji-panel', f).hidden = true;
      $('.emoji-pick', f).setAttribute('aria-expanded', 'false');
      return;
    }
    const cal = t.closest('[data-cal]');
    if (cal && cal.dataset.cal !== st.cal) {
      if (cal.dataset.cal === 'lunar') {
        const l = toLunar(el('date').value || date);
        if (l) {
          el('ly').value = String(l.year);
          el('lm').value = String(l.month);
          el('ld').value = String(l.day);
          el('leap').checked = l.leap;
        }
        if (st.repeat === 'weekly' || st.repeat === 'monthly') st.repeat = 'none';
      } else {
        const s = toSolar(el('ly').value, el('lm').value, el('ld').value, el('leap').checked);
        if (s) el('date').value = s;
      }
      st.cal = cal.dataset.cal;
      sync();
      return;
    }
    const rep = t.closest('[data-rep]');
    if (rep) {
      st.repeat = rep.dataset.rep;
      sync();
      return;
    }
    if (t.closest('[data-act="delete"]')) {
      if (await deleteEvent(ev)) closeSheet(sheet);
      return;
    }
    if (t.closest('[data-act="ph-cam"]')) {
      const { openMultiCamera } = await import('./camera.js');
      const files = await openMultiCamera({ okText: (n) => `${n}장 넣기` });
      if (files && files.length) addFiles(files);
      return;
    }
    if (t.closest('[data-act="ph-pick"]')) {
      const files = await pickImages();
      if (files.length) addFiles(files);
      return;
    }
    const rm = t.closest('[data-prm]');
    if (rm) {
      e.preventDefault();
      const k = rm.dataset.prm;
      const i = fresh.findIndex((x) => x.key === k);
      if (i >= 0) {
        URL.revokeObjectURL(fresh[i].url);
        fresh.splice(i, 1);
      } else kept = kept.filter((x) => x.id !== k);
      return drawPics();
    }
    const pv = t.closest('[data-pv]');
    if (pv) {
      const items = [...kept.map((x) => ({ id: x.id, kind: 'image' })), ...fresh.map((x) => ({ src: x.url, kind: 'image' }))];
      const keys = [...kept.map((x) => x.id), ...fresh.map((x) => x.key)];
      return openViewer(items, Math.max(0, keys.indexOf(pv.dataset.pv)));
    }
  });
  f.addEventListener('input', (e) => {
    if (e.target.name === 'emoji_custom') {
      emojiTouched = true;
      el('emoji').value = e.target.value.trim();
      syncEmoji();
    } else if (e.target.name === 'title') {
      const rec = f.querySelector('.emoji-rec');
      if (rec) rec.innerHTML = emojiRecHtml(e.target.value);
      if (!emojiTouched) el('emoji').value = suggestEmoji(e.target.value);
      syncEmoji();
    }
  });
  f.addEventListener('change', (e) => {
    if (['ly', 'lm', 'ld', 'leap'].includes(e.target.name)) lunarPreview();
    if (e.target.name === 'allday') sync();
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = el('title').value.trim();
    if (!title) return showFormError(f, '제목을 입력해 주세요.');
    const emoji = el('emoji').value.trim(); // 빈 값 = 이모지 없음
    const allDay = el('allday').checked;
    let dateValue;
    let leap = 0;
    if (st.cal === 'solar') {
      dateValue = el('date').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return showFormError(f, '날짜를 골라 주세요.');
    } else {
      const ly = Number(el('ly').value);
      const lm = Number(el('lm').value);
      const ld = Number(el('ld').value);
      leap = el('leap').checked ? 1 : 0;
      if (!toSolar(ly, lm, ld, !!leap) && !(st.repeat === 'yearly' && toSolarLoose(ly, lm, ld, !!leap)))
        return showFormError(f, '그해에는 없는 음력 날짜예요. 날짜를 다시 확인해 주세요.');
      dateValue = `${ly}-${pad2(lm)}-${pad2(ld)}`;
    }
    const endDate = st.cal === 'solar' && st.repeat === 'none' ? el('end_date').value : '';
    if (endDate && endDate < dateValue) return showFormError(f, '끝나는 날이 시작일보다 빨라요.');
    const payload = {
      id: evId,
      title,
      emoji,
      cal: st.cal,
      date: dateValue,
      leap,
      end_date: endDate && endDate > dateValue ? endDate : '',
      time: allDay ? '' : el('time').value || '',
      end_time: allDay ? '' : el('end_time').value || '',
      repeat_rule: st.repeat,
      members: who.value,
      memo: el('memo').value.trim(),
    };
    if (el('remind')) payload.remind = el('remind').value;
    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      btn.textContent = '저장 중...';
      try {
        // 새 사진을 먼저 하나씩 올리고, 일정에 붙여요
        while (fresh.length) {
          const x = fresh[0];
          btn.textContent = `사진 올리는 중 (${fresh.length}장 남음)`;
          x.busy = true;
          drawPics();
          kept.push(await uploadEventPhoto(evId, x.file));
          URL.revokeObjectURL(x.url);
          fresh.shift();
          drawPics();
        }
        btn.textContent = '저장 중...';
        payload.photos = kept;
        if (editing) await api(`/events/${encodeURIComponent(ev.id)}`, send('PUT', payload));
        else if (opts.daily && opts.daily.length > 1) {
          // 여러 날에 하루씩: 첫날은 이 일정, 나머지는 같은 내용으로 새로
          let i = 0;
          for (const d of opts.daily) {
            btn.textContent = `저장 중… ${++i}/${opts.daily.length}`;
            await api('/events', send('POST', { ...payload, id: i === 1 ? payload.id : uid(), date: d, end_date: '' }));
          }
        } else await api('/events', send('POST', payload));
        closeSheet(sheet);
        toast(opts.daily && opts.daily.length > 1 ? `${opts.daily.length}일에 넣었어요` : '저장했어요');
        dataChanged('events');
      } catch (err) {
        showFormError(f, err.message);
      }
    });
  });

  syncEmoji();
  sync();
  if (!editing) setTimeout(() => el('title').focus(), 250);
}

function showFormError(form, msg) {
  const p = $('.form-error', form);
  if (!p) return toast(msg);
  p.textContent = msg;
  p.hidden = false;
  p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* ================= 설정 ================= */
async function openSettings() {
  const sheet = openSheet({ title: '설정', className: 'settings-sheet' });
  // 여는 그림 목록 (사진 번호들)
  const splashIds = () => {
    try {
      const a = JSON.parse((store.settings && store.settings.splash_imgs) || '[]');
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  };
  const drawSplash = () => {
    const box = $('.splash-list', sheet.body);
    if (!box) return;
    const ids = splashIds();
    box.innerHTML = ids.length
      ? ids.map((id) => `<span style="position:relative;display:inline-block"><img src="/api/media/${esc(id)}" alt="" loading="lazy" style="width:72px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--rule)"><button type="button" data-act="splash-del" data-id="${esc(id)}" aria-label="이 그림 빼기" style="position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:0;background:#222;color:#fff;font-size:13px;line-height:24px;padding:0;cursor:pointer">✕</button></span>`).join('')
      : '<span class="hint">아직 없어요 (기본 그림이 나와요)</span>';
  };
  const render = async () => {
    const h = await holidaysForYear(S.y);
    const d = Number(store.settings.card_cycle_start) || 14;
    const endSet = store.settings.card_cycle_end ? Number(store.settings.card_cycle_end) : 0;
    const admin = !!store.me.admin;
    const boss = admin || !!store.me.sub; // 관리자·부관리자: 구성원·권한·초대
    const showMoney = can('ledger');
    const canEdit = can('edit');
    const permTags = (m) => [m.perm_ledger ? '가계부' : '', m.dev_key ? '📱폰 연결' : ''].filter(Boolean);
    const editTag = (m) => (m.email && m.email === store.me.email && admin ? '관리자' : m.perm_sub ? '부관리자' : m.perm_edit ? '기록 가능' : '보기만');
    const memberRow = (m) => {
      const sub = boss
        ? [m.birth ? `${m.birth} 출생` : '', loginLabel(m), editTag(m), permTags(m).length ? `${permTags(m).join('·')}` : '가계부 숨김'].filter(Boolean).join(' · ')
        : [m.birth ? `${m.birth} 출생` : '', m.mine ? '나' : ''].filter(Boolean).join(' · ');
      const inner = `<span class="mem-badge" style="--c:${esc(m.color)}">${esc(m.emoji)}</span>
              <span class="row-main"><b>${esc(m.name)}</b><small>${esc(sub)}</small></span>`;
      return boss
        ? `<li><button type="button" class="row" data-member="${esc(m.id)}">${inner}<span class="row-chev">${ICON.right}</span></button></li>`
        : `<li><div class="row static">${inner}</div></li>`;
    };
    const myRole = store.me.admin
      ? '관리자 · 가계부·근무를 포함해 모두 볼 수 있어요 (동선·헬스는 각자 자기 것만)'
      : `${store.me.name || '가족'} · ${can('edit') ? '기록(등록·수정·삭제)과 ' : '보기만 가능 · '}볼 수 있는 것: ${['일정', '장소', can('ledger') ? '가계부' : '', can('route') ? '내 동선·헬스' : ''].filter(Boolean).join(', ')}`;
    sheet.body.innerHTML = `
      ${window.LifeLogApp ? `<div class="set-quick">${window.LifeLogApp.openChecklist ? '<button type="button" class="btn" data-act="app-check">✅ 준비 점검</button>' : ''}<button type="button" class="btn" data-act="app-settings">📱 휴대폰 앱 설정</button></div>` : ''}
      ${admin ? '<section class="set-sec alert-sec"><h3>⚠️ 문제 알림</h3><div class="alert-box"><p class="hint">확인 중…</p></div></section>' : ''}
      ${admin ? '<section class="set-sec usage-sec"><h3>📊 무료 사용량</h3><div class="usage-box"><p class="hint">확인 중…</p></div></section>' : ''}
      ${admin && feat('kidsnote') ? '<section class="set-sec kn-sec"><h3>🏫 키즈노트 연결</h3><div class="kn-box"><p class="hint">확인 중…</p></div></section>' : ''}
      ${admin || can('ledger') || can('health') ? '<section class="set-sec kakao-sec"><h3>💬 카톡 월간 요약</h3><div class="kakao-box"><p class="hint">확인 중…</p></div></section>' : ''}
      <section class="set-sec">
        <h3>가족 구성원</h3>
        <ul class="list">${store.members.map(memberRow).join('')}</ul>
        ${boss ? `<button type="button" class="btn wide" data-act="add-member">${ICON.plus}구성원 추가</button>
        <p class="hint">구성원을 만든 뒤 아래 '로그인·기기'에서 <b>초대 QR</b>을 그 사람 휴대폰으로 찍게 하면 들어와요. 휴대폰이 없는 어린 아이는 구성원만 만들어 두면 돼요. 근무 달력은 관리자만 봐요.</p>` : '<p class="hint">구성원과 권한은 관리자만 바꿀 수 있어요.</p>'}
      </section>
      <section class="set-sec fam-sec"><h3>🔐 로그인·기기</h3><div class="fam-box"><p class="hint">확인 중…</p></div></section>
      ${
        showMoney && canEdit
          ? `<section class="set-sec">
        <h3>카드·계좌</h3>
        <div class="acct-sec"></div>
      </section>
      <section class="set-sec sf-sec">
        <h3>📩 카드·은행 문자</h3>
        <div class="sf-box"><p class="hint">불러오는 중…</p></div>
      </section>
      <section class="set-sec">
        <h3>카드 정산 기간</h3>
        <label class="cycle-row">전월 <select name="cycle">${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${i + 1 === d ? ' selected' : ''}>${i + 1}일</option>`).join('')}</select>
          ~ 이번 달 <select name="cycle_end"><option value="">자동 (${esc(cycleEndText(d).replace('~ ', ''))})</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${i + 1 === endSet ? ' selected' : ''}>${i + 1}일</option>`).join('')}</select></label>
        <p class="hint">시작일은 전월, 끝나는 날은 이번 달에서 골라요. 바꿔도 이미 기록된 내용은 그대로이고, 합계를 묶는 기간만 바뀌어요.</p>
        <p class="hint">개인/회사를 나누는 카드가 있으면, 달력 아래 '정산' 칸에 이 기간에 그 카드로 쓴 금액이 보여요.</p>
      </section>`
          : showMoney
            ? `<section class="set-sec"><h3>카드 정산 기간</h3><p>전월 ${d}일 ${endSet ? `~ 이번 달 ${endSet}일` : cycleEndText(d)}</p></section>`
            : ''
      }
      ${admin ? `<section class="set-sec">
        <h3>공휴일 표시</h3>
        <p>${esc(holidayStatus(h))}</p>
      </section>` : ''}
      ${showMoney ? `<section class="set-sec">
        <h3>구글 시트 저장</h3>
        <p>매일 새벽 4시에 앱의 기록을 구글 시트에 자동으로 저장해요. 가계부·장소·일정·스케쥴·차계부·의료비·쿠폰·여행·출퇴근${admin ? '·급여' : ''}·사진 목록·키즈노트·건강·문자까지 탭별로 들어가요.</p>
        <p class="hint">마지막 저장: ${esc(store.settings.sheet_synced_at || '아직 없음')}</p>
        <button type="button" class="btn wide" data-act="sheet-sync">지금 구글 시트에 저장</button>
      </section>` : ''}
      ${admin ? `<section class="set-sec">
        <h3>🧭 처음 설정 도우미</h3>
        <p>구글 Vision·카카오 키 넣기, 카드·은행 문자, 탭, 선택 기능, 가족 등록을 차례로 다시 해요.</p>
        <button type="button" class="btn wide" data-act="wizard">🧭 도우미 열기</button>
      </section>` : ''}
      ${admin ? `<section class="set-sec">
        <h3>💾 전체 내려받기·복원</h3>
        <p>모든 기록(원하면 사진까지)을 비밀번호를 건 파일로 휴대폰에 받아 두고, 나중에 그 파일로 되살려요. 새 휴대폰·새 계정으로 옮길 때 써요.</p>
        <button type="button" class="btn wide" data-act="backup">💾 내려받기 / 되살리기</button>
      </section>` : ''}
      ${admin ? `<section class="set-sec deploy-sec">
        <h3>서버 업데이트</h3>
        <p>R2에 올린 <b>worker.js</b>, <b>track-worker.js</b>를 버튼으로 배포해요. 편집기에 붙여넣지 않아도 돼요.</p>
        <div class="deploy-status hint">확인 중…</div>
        <div class="gh-update" style="margin:0 0 10px"><button type="button" class="btn wide primary" data-act="gh-update">⬆️ 최신 버전 확인·업데이트</button><div class="hint gh-note"></div>
          <label class="check upd-auto-row" hidden><input type="checkbox" data-act="upd-auto"> 자동 업데이트 <small class="opt">(새 버전이 나오고 사흘 동안 문제없으면, 관리자가 앱을 열 때 저절로 올려요)</small></label></div>
        <button type="button" class="btn wide" data-act="zip-update" style="margin:0 0 10px">📦 업데이트 zip 직접 올리기</button>
        <div class="btn-row"><button type="button" class="btn" data-deploy="api">서버(api) 배포</button><button type="button" class="btn" data-deploy="track">수신(track) 배포</button></div>
        <p class="hint">잘못되면 Cloudflare → 해당 Worker → Deployments에서 이전 버전으로 되돌릴 수 있어요.</p>
      </section>` : ''}
      ${feat('ics') ? `<section class="set-sec"><h3>📆 휴대폰 달력 연동</h3>
        <p class="hint">가족 일정을 휴대폰 기본 달력에서도 보게 해요(보기 전용, 몇 시간마다 저절로 새로 받아요). 고치는 건 이 앱에서 해요.</p>
        <button type="button" class="btn wide" data-act="ics">구독 주소와 연결 방법 보기</button></section>` : ''}
      <section class="set-sec feat-sec">
        <h3>🧩 기능·탭 보이기</h3>
        ${admin ? `<p class="hint">켜고 끄는 기능이에요. 꺼 두면 화면에서 사라지고, 켜면 바로 나타나요. 기록은 지워지지 않아요.</p>
        <div class="feat-list">${FEATURES.filter((f) => !f.hide || feat(f.k)).map((f) => `<label class="check feat-row"><input type="checkbox" data-feat="${f.k}"${feat(f.k) ? ' checked' : ''}> <span><b>${f.t}</b><small>${f.d}${f.more ? ` <a href="#" data-feat-more="${f.k}">${f.more}</a>` : ''}</small></span></label>`).join('')}</div>
        <h4 class="feat-h">가족 기본 탭</h4>
        <p class="hint">가족 모두에게 보이는 탭이에요. 일정/가계부 탭은 항상 보여요.</p>
        <div class="feat-list tabs">${Object.entries(TAB_NAMES).map(([k, t]) => `<label class="check"><input type="checkbox" data-famtab="${k}"${famTabs().has(k) ? '' : ' checked'}> ${t}</label>`).join('')}</div>` : ''}
        <h4 class="feat-h">내 탭 (이 휴대폰만)</h4>
        <p class="hint">나만 다르게 보고 싶을 때 써요. ${storageGet('my_tabs_hidden', '') ? '<button type="button" class="btn small" data-act="mytabs-reset">가족 기본으로 되돌리기</button>' : '지금은 가족 기본을 따라요.'}</p>
        <div class="feat-list tabs">${Object.entries(TAB_NAMES).map(([k, t]) => `<label class="check"><input type="checkbox" data-mytab="${k}"${hiddenTabs().has(k) ? '' : ' checked'}> ${t}</label>`).join('')}</div>
      </section>
      <section class="set-sec">
        <h3>화면 모드</h3>
        <div class="theme-seg" role="group" aria-label="화면 모드">${[
          ['auto', '휴대폰 설정 따라'],
          ['light', '☀️ 라이트'],
          ['dark', '🌙 다크'],
        ]
          .map(([k, t]) => `<button type="button" data-theme-set="${k}" aria-pressed="${(storageGet('theme', '') || 'auto') === k}">${t}</button>`)
          .join('')}</div>
        <p class="hint">이 휴대폰(브라우저)에만 적용돼요.</p>
      </section>
      ${store.me.member_id ? `<section class="set-sec">
        <h3>내 휴대폰 연결 (동선·헬스)</h3>
        <button type="button" class="btn wide" data-act="device">📱 연결 방법과 내 키 보기</button>
        <p class="hint">OwnTracks(동선)와 HC Webhook(수면·걸음)을 내 휴대폰에 설정하는 방법이에요. 연결하면 내 기록은 나만 봐요.</p>
      </section>` : ''}
      <section class="set-sec">
        <h3>로그인한 계정</h3>
        <p>${esc(loginLabel(store.me) || store.me.name || '-')}</p>
        <p class="hint">${esc(myRole)}</p>
      </section>
      ${admin ? `<section class="set-sec">
        <h3>여는 그림</h3>
        <p class="hint">앱을 열 때 잠깐 보이는 그림이에요. 여러 장 넣어 두면 열 때마다 한 장씩 골라서 보여 줘요. 비워 두면 기본 그림이 나와요.</p>
        <div class="splash-list" style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 10px"></div>
        <button type="button" class="btn wide" data-act="splash-add">+ 사진 넣기 (여러 장)</button>
      </section>` : ''}
      <section class="set-sec">
        <h3>앱 버전</h3>
        ${window.LifeLogApp ? `<button type="button" class="btn wide" data-act="app-settings" style="margin-bottom:8px">📱 휴대폰 앱 설정 (글자 크기·위치 기록·볼륨키 출퇴근·위젯)</button>` : /Android/i.test(navigator.userAgent) ? `<a class="btn wide primary" href="/api/app/apk" download="LifeLog.apk" style="margin-bottom:6px;display:block;text-align:center;text-decoration:none">📱 안드로이드 앱 받기 (위젯·볼륨키 출퇴근)</a><p class="muted" style="margin:0 0 10px;font-size:12px">받은 파일을 눌러 설치하세요. 'Play 프로텍트' 경고가 뜨면 '세부정보 → 무시하고 설치'를 누르면 돼요.</p>` : ''}
        <div class="ver-list" style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px">
          <span>화면</span><b>${esc(APP_VERSION)}</b>
          <span>서버 (api)</span><b>${esc(store.version || '-')}</b>
          <span>위치·헬스 수신 (track)</span><b class="ver-track">확인 중…</b>
          ${window.LifeLogApp ? `<span>휴대폰 앱</span><b class="ver-apk">${esc(String(window.LifeLogApp.version()))}</b>` : ''}
          ${admin ? '<span>Cloudflare 계정 ID</span><b class="ver-acct" style="word-break:break-all;font-weight:600">확인 중…</b>' : ''}
          ${store.session && store.session.exp ? `<span>로그인 유지 (API)</span><b>${loginSpan(store.session)}${store.session.app ? ` <small>앱 ${esc(store.session.app)}</small>` : ''}</b><span>로그인 유지 (첫 화면)</span><b class="ver-page">확인 중…</b>` : ''}
        </div>
        <p class="hint ver-note">${store.version && store.version !== APP_VERSION ? '⚠️ 화면과 서버 버전이 달라요. R2에 올린 뒤 배포를 눌렀는지, 앱을 새로고침했는지 확인해 주세요.' : '화면과 서버가 같으면 잘 올라간 거예요. 수신 Worker는 바뀐 때만 배포해서 날짜가 더 예전일 수 있어요.'}</p>
      </section>
      ${admin ? '<section class="set-sec bug-sec" hidden><h3>📮 받은 버그 신고</h3><div class="bug-box"></div></section>' : ''}
      ${admin ? '<section class="set-sec cu-sec"><h3>🎨 내 맞춤</h3><div class="cu-box"><p class="hint">확인 중…</p></div></section>' : ''}
      <section class="set-sec rep-sec"><button type="button" class="btn wide" data-act="report">💬 문제·제안 보내기</button></section>`;
    foldSettings(sheet.body);
    import('./mine.js')
      .then((m) => {
        const cb = $('.cu-box', sheet.body);
        if (cb) m.mountCustomBox(cb);
        const bs = $('.bug-sec', sheet.body);
        if (bs) m.mountBugsSec(bs);
        const more = $('.set-more-body', sheet.body) || sheet.body;
        m.renderCustomSettings(more);
      })
      .catch(() => {});
    simplifySettings(sheet.body);
    drawSplash();
    // 휴대폰 앱 최신 버전·계정 ID (자동 업데이트 설정에 써요)
    api(window.LifeLogApp && typeof window.LifeLogApp.healthSync === 'function' ? '/app/version?app=family' : '/app/version')
      .then((v) => {
        const ap = $('.ver-apk', sheet.body);
        if (ap && v.version) {
          const cur = String(window.LifeLogApp.version());
          const code = (s) => Number(String(s || '').split('.').pop()) || 0;
          if (code(v.version) > code(cur)) {
            ap.innerHTML = `${esc(cur)} <button type="button" class="btn small primary" data-act="apk-install" style="margin-left:6px">최신 ${esc(v.version)} 설치</button>`;
          } else ap.textContent = `${cur} (최신이에요)`;
        }
        const ac = $('.ver-acct', sheet.body);
        if (ac) ac.textContent = v.acct || '서버 설정에 CF_ACCOUNT_ID가 없어요';
      })
      .catch(() => {});
    // 위치·헬스 수신 Worker 버전 (다른 주소라 직접 물어봐요)
    {
      const tb = trackBase();
      const el = $('.ver-track', sheet.body);
      fetch(`${tb}/version`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j) => {
          el.textContent = j.version || '-';
          // 수신 Worker는 바뀔 때만 배포해서 버전이 앞 둘보다 예전일 수 있어요 (정상)
        })
        .catch(() => {
          el.textContent = '예전 버전 (배포 필요)';
        });
    }
    if (showMoney && canEdit) renderAccountsSection($('.acct-sec', sheet.body), () => refresh());
    if (admin) loadDeployStatus($('.deploy-status', sheet.body));
    if (admin) loadAlerts($('.alert-box', sheet.body));
    // 첫 화면(index.html) 쪽 로그인도 확인: API와 다른 Access 앱이 지키면 시간이 다를 수 있어요
    const vp = $('.ver-page', sheet.body);
    if (vp)
      fetch('/', { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          const se = JSON.parse(res.headers.get('x-access-session') || '{}');
          vp.innerHTML = se.exp ? `${loginSpan(se)}${se.app ? ` <small>앱 ${esc(se.app)}</small>` : ''}` : '알 수 없음';
        })
        .catch(() => (vp.textContent = '알 수 없음'));
    if (admin) loadUsage($('.usage-box', sheet.body));
    if ($('.kn-box', sheet.body)) import('./kidsnote.js').then((m) => m.mountKidsnoteSettings($('.kn-box', sheet.body))).catch((err) => ($('.kn-box', sheet.body).textContent = err.message));
    if ($('.sf-box', sheet.body)) import('./smsformats.js').then((m) => m.mountSmsFormats($('.sf-box', sheet.body))).catch((err) => ($('.sf-box', sheet.body).textContent = err.message));
    if ($('.fam-box', sheet.body)) import('./family.js').then((m) => m.mountFamilyLogin($('.fam-box', sheet.body), { onChange: render })).catch((err) => ($('.fam-box', sheet.body).textContent = err.message));
    if ($('.kakao-box', sheet.body)) import('./popups.js').then((m) => m.mountKakao($('.kakao-box', sheet.body))).catch((err) => ($('.kakao-box', sheet.body).textContent = err.message));
  };
  sheet.body.addEventListener('click', async (e) => {
    const th = e.target.closest('[data-theme-set]');
    if (th) {
      const k = th.dataset.themeSet;
      storageSet('theme', k === 'auto' ? '' : k);
      if (k === 'auto') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = k;
      $$('[data-theme-set]', sheet.body).forEach((b) => b.setAttribute('aria-pressed', String(b === th)));
      return;
    }
    if (e.target.closest('[data-act="ics"]')) return openIcs();
    if (e.target.closest('[data-act="wizard"]')) return import('./wizard.js').then((m) => m.openWizard()).catch((err) => toast(err.message));
    if (e.target.closest('[data-act="backup"]')) return import('./backup.js').then((m) => m.openBackup()).catch((err) => toast(err.message));
    if (e.target.closest('[data-feat-more="stats"]')) {
      e.preventDefault();
      try {
        const r = await api('/stats/preview');
        const box = document.createElement('div');
        box.innerHTML = `<p class="hint">켜 두면 하루 한 번 아래 내용만 보내요.${r.url ? '' : ' (이 설치에는 받는 곳이 정해져 있지 않아서 실제로는 보내지 않아요.)'}</p><pre class="stats-pre">${esc(JSON.stringify(r.payload, null, 2))}</pre>
          <p class="hint">id는 설치할 때 만든 무작위 번호라 누구인지 알 수 없어요. members=구성원 수, linked=기기 연결한 사람 수, active=어제·오늘 쓴 사람 수.</p>`;
        openSheet({ title: '보내는 내용', body: box });
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (e.target.closest('[data-act="mytabs-reset"]')) {
      storageSet('my_tabs_hidden', '');
      if (window.__applyTabs) window.__applyTabs();
      return render();
    }
    if (e.target.closest('[data-act="app-check"]')) {
      try {
        window.LifeLogApp.openChecklist();
      } catch {}
      return;
    }
    if (e.target.closest('[data-act="report"]')) {
      import('./mine.js').then((m) => m.openReport());
      return;
    }
    if (e.target.closest('[data-act="app-settings"]')) {
      try {
        window.LifeLogApp.openSettings();
      } catch {}
      return;
    }
    const sdel = e.target.closest('[data-act="splash-del"]');
    if (sdel) {
      const list = splashIds().filter((x) => x !== sdel.dataset.id);
      store.settings = await api('/settings', send('PUT', { splash_imgs: JSON.stringify(list) }));
      drawSplash();
      return;
    }
    const sadd = e.target.closest('[data-act="splash-add"]');
    if (sadd) {
      const med = await import('./med.js');
      const files = await med.pickFiles({ multiple: true });
      if (!files.length) return;
      uploadPlan(files.length * 2, '여는 그림 올리는 중');
      await busy(sadd, async () => {
        const list = splashIds();
        for (let i = 0; i < files.length && list.length < 30; i++) {
          sadd.textContent = `올리는 중 ${i + 1}/${files.length}`;
          try {
            const up = await med.uploadPhoto('splash-img', files[i], 1600);
            list.push(up.id);
          } catch (err) {
            toast(err.message);
          }
        }
        store.settings = await api('/settings', send('PUT', { splash_imgs: JSON.stringify(list) }));
        drawSplash();
        toast(`여는 그림 ${list.length}장이에요. 다음에 앱을 열 때부터 한 장씩 골라 보여 줘요.`);
      });
      return;
    }
    const sync = e.target.closest('[data-act="sheet-sync"]');
    if (sync) {
      try {
        await busy(sync, async () => {
          let r = null;
          let n = 0;
          for (let part = 1; part <= (r ? r.parts : 3); part++) {
            sync.textContent = `저장 중... (${part}/${r ? r.parts : 3})`;
            r = await api(`/sheets/sync?part=${part}`, send('POST', {}));
            n += Object.keys(r.counts || {}).length;
          }
          store.settings = { ...store.settings, sheet_synced_at: r.syncedAt };
          toast(`구글 시트에 저장했어요 (탭 ${n}개)`);
        });
        render();
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    if (e.target.closest('[data-act="apk-install"]')) {
      closeSheet(sheet);
      if (window.__checkAppUpdate) window.__checkAppUpdate(true, true);
      return;
    }
    if (e.target.closest('[data-act="device"]')) return import('./devsetup.js').then((x) => x.openDeviceSetup({}));
    if (store.me.admin || store.me.sub) {
      if (e.target.closest('[data-act="add-member"]')) return openMemberForm(null, render);
      const bm = e.target.closest('[data-member]');
      if (bm) return openMemberForm(memberById(bm.dataset.member), render);
    }
    if (!store.me.admin) return;
    const zu = e.target.closest('[data-act="zip-update"]');
    if (zu) return zipUpdate(zu, $('.deploy-status', sheet.body));
    const gu = e.target.closest('[data-act="gh-update"]');
    if (gu) {
      const note = $('.gh-note', sheet.body);
      try {
        const v = await busy(gu, () => api('/update/check'));
        const rb = '<button type="button" class="btn small" data-act="gh-rollback">바로 전 버전으로 되돌리기</button>';
        if (v.personal) return (note.innerHTML = `🏠 우리 집 전용 서버예요 (지금 ${esc(v.current)}). 받은 update zip을 아래 <b>📦 업데이트 zip 직접 올리기</b>로 올려 주세요. ${rb}`);
        const autoRow = $('.upd-auto-row', sheet.body);
        if (autoRow) {
          autoRow.hidden = false;
          $('input', autoRow).checked = !!v.auto;
        }
        const waitTxt = v.pending && v.pending.length ? `<div class="upd-wait">🕒 더 새 버전 <b>${esc(v.pending[0].v)}</b>은 사흘 동안 지켜보는 중이에요${v.waitUntil ? ` (${esc(updDay(v.waitUntil))}부터 권해요)` : ''}. <button type="button" class="btn small" data-act="gh-now">기다리지 않고 지금 올리기</button><details><summary>바뀐 점 미리 보기</summary>${changesHtml(v.pending)}</details></div>` : '';
        if (!v.latest) return (note.innerHTML = v.newest || waitTxt ? `✅ 지금 버전 ${esc(v.current)}. ${waitTxt} ${rb}` : `✅ 지금이 최신이에요 (${esc(v.current)}). ${rb}`);
        note.innerHTML = `🆕 새 서버 <b>${esc(v.latest)}</b> (지금 ${esc(v.current)})${changesHtml(v.changes)}${waitTxt}`;
        return runServerUpdate(v, gu, $('.deploy-status', sheet.body), note);
      } catch (err) {
        note.textContent = `❌ ${err.message}`;
      }
      return;
    }
    const gn = e.target.closest('[data-act="gh-now"]');
    if (gn) {
      const note = $('.gh-note', sheet.body);
      try {
        const v = await busy(gn, () => api('/update/check?now=1'));
        if (!v.latest) return toast('올릴 새 버전이 없어요.');
        return runServerUpdate(v, gn, $('.deploy-status', sheet.body), note);
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    if (e.target.closest('[data-act="gh-rollback"]')) {
      if (!(await confirmSheet('마지막 업데이트 전으로 되돌릴까요?\n그때 바뀐 화면 파일과 서버를 함께 돌려놓아요. 기록(데이터)은 그대로예요.', { ok: '되돌리기', danger: true }))) return;
      try {
        const r = await api('/update/rollback', send('POST', { target: 'all' }));
        if (r && r.errs && r.errs.length) toast(`일부만 되돌렸어요: ${r.errs.join(', ')}`, { sticky: true });
        else toast('되돌렸어요. 잠시 뒤 새로고침할게요.');
        setTimeout(() => location.reload(), 2500);
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    const dep = e.target.closest('[data-deploy]');
    if (dep) return runDeploy(dep, $('.deploy-status', sheet.body));
  });
  sheet.body.addEventListener('change', async (e) => {
    const ua = e.target.closest('[data-act="upd-auto"]');
    if (ua) {
      try {
        await api('/update/auto', send('PUT', { on: ua.checked }));
        toast(ua.checked ? '자동 업데이트를 켰어요. 새 버전이 사흘 동안 문제없으면 저절로 올려요.' : '자동 업데이트를 껐어요.');
      } catch (err) {
        ua.checked = !ua.checked;
        toast(err.message, { sticky: true });
      }
      return;
    }
    const fe = e.target.closest('[data-feat], [data-famtab]');
    if (fe) {
      const body = {};
      if (fe.dataset.feat) body[fe.dataset.feat] = fe.checked;
      else body.tabs_hidden = $$('[data-famtab]', sheet.body).filter((x) => !x.checked).map((x) => x.dataset.famtab);
      try {
        store.settings = await api('/features', send('PUT', body));
        toast(fe.checked ? '켰어요' : '껐어요');
        if (window.__applyTabs) window.__applyTabs();
        // 내 탭을 따로 정하지 않았으면 '내 탭' 체크도 가족 기본에 맞춰요
        if (!storageGet('my_tabs_hidden', '')) $$('[data-mytab]', sheet.body).forEach((x) => (x.checked = !hiddenTabs().has(x.dataset.mytab)));
        refresh();
      } catch (err) {
        fe.checked = !fe.checked;
        toast(err.message);
      }
      return;
    }
    const mt = e.target.closest('[data-mytab]');
    if (mt) {
      storageSet('my_tabs_hidden', JSON.stringify($$('[data-mytab]', sheet.body).filter((x) => !x.checked).map((x) => x.dataset.mytab)));
      if (window.__applyTabs) window.__applyTabs();
      return;
    }
    if (e.target.name !== 'cycle' && e.target.name !== 'cycle_end') return;
    const v = Number($('[name="cycle"]', sheet.body).value);
    const end = $('[name="cycle_end"]', sheet.body).value;
    try {
      store.settings = await api('/settings', send('PUT', { card_cycle_start: v, card_cycle_end: end }));
      render();
      toast('카드 정산 기간을 바꿨어요');
      refresh();
    } catch (err) {
      toast(err.message);
    }
  });
  await render();
}

// 💰 한 달 예산 정하기 (가계부 권한이 있는 사람)
function openBudget() {
  const cur = Number(store.settings && store.settings.budget_month) || 0;
  const f = document.createElement('form');
  f.className = 'form';
  f.innerHTML = `<label class="field"><span>한 달 예산 (원)</span><input name="b" class="money" inputmode="numeric" value="${cur ? won(cur) : ''}" placeholder="예: 2,500,000"></label>
    <p class="hint">카드로 쓴 돈과 계좌에서 쓴 돈을 더해서 셈해요. 카드값이 통장에서 빠져나가는 건 두 번 세지 않아요. 0이나 빈칸으로 저장하면 예산을 지워요.</p>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row"><button type="submit" class="btn primary">저장</button></div>`;
  const sheet = openSheet({ title: '💰 한 달 예산', body: f });
  f.elements.b.addEventListener('input', (e) => {
    const n = Number(String(e.target.value).replace(/[^\d]/g, '')) || 0;
    e.target.value = n ? won(n) : '';
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = Number(String(f.elements.b.value).replace(/[^\d]/g, '')) || 0;
    try {
      store.settings = await api('/settings', send('PUT', { budget_month: n ? String(n) : '' }));
      closeSheet(sheet);
      toast(n ? `예산을 ${won(n)}원으로 정했어요` : '예산을 지웠어요');
      renderSums();
    } catch (err) {
      showFormError(f, err.message);
    }
  });
}

// 휴대폰 달력 구독 주소 (ICS)
async function openIcs() {
  let r;
  try {
    r = await api('/ics');
  } catch (err) {
    return toast(err.message);
  }
  const box = document.createElement('div');
  box.className = 'ics-box';
  const draw = () => {
    box.innerHTML = `<p class="hint">이 주소를 아는 사람은 가족 일정을 볼 수 있어요. 가족에게만 알려 주세요.</p>
      <div class="ics-url">${esc(r.url)}</div>
      <div class="btn-row"><button type="button" class="btn" data-act="copy">주소 복사</button><a class="btn primary" href="${esc(r.webcal)}">달력 앱으로 열기</a></div>
      <h4>📱 아이폰</h4><p>위의 <b>달력 앱으로 열기</b> → <b>구독</b>을 누르면 끝이에요. (또는 설정 → 캘린더 → 계정 → 계정 추가 → 기타 → 구독 캘린더 추가에 주소 붙여넣기)</p>
      <h4>🤖 삼성 캘린더·구글 캘린더</h4><p>휴대폰 앱에서는 주소로 추가하는 메뉴가 없어서, <b>컴퓨터(또는 휴대폰 크롬의 '데스크톱 사이트')</b>에서 한 번만 해 주세요.</p>
      <ol><li>calendar.google.com 열기 → 왼쪽 <b>다른 캘린더 ＋</b> → <b>URL로 추가</b></li><li>복사한 주소 붙여넣기 → <b>캘린더 추가</b></li><li>휴대폰 구글 캘린더(또는 삼성 캘린더의 구글 계정)에 몇 분 뒤 나타나요. 안 보이면 구글 캘린더 앱 → 설정에서 그 캘린더의 <b>동기화</b>를 켜 주세요.</li></ol>
      <p class="hint">구글은 몇 시간에 한 번씩만 새로 받아서, 방금 바꾼 일정은 늦게 보일 수 있어요. 음력 일정은 올해 앞뒤 몇 해만 양력 날짜로 들어가요.</p>
      ${store.me.admin ? '<button type="button" class="btn wide danger" data-act="reset">주소 바꾸기 (예전 주소는 끊겨요)</button>' : ''}`;
  };
  draw();
  openSheet({ title: '휴대폰 달력 연동', body: box });
  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="copy"]')) {
      try {
        await navigator.clipboard.writeText(r.url);
        toast('주소를 복사했어요');
      } catch {
        prompt('길게 눌러 복사하세요', r.url);
      }
    }
    if (e.target.closest('[data-act="reset"]')) {
      if (!(await confirmSheet('구독 주소를 바꿀까요? 예전 주소로 구독한 달력은 더 이상 새로 받지 못해요.', { ok: '바꾸기', danger: true }))) return;
      try {
        r = await api('/ics', send('POST', {}));
        draw();
        toast('새 주소를 만들었어요. 달력에 다시 추가해 주세요.');
      } catch (err) {
        toast(err.message);
      }
    }
  });
}

// ⚙ 기능 켜기·끄기 목록 (hide: 이 설치에서 기본으로 켜진 경우에만 보여요)
const FEATURES = [
  { k: 'kidsnote', t: '🏫 키즈노트', d: '어린이집·유치원 알림장과 사진을 달력에 모아 봐요. 키즈노트 계정이 필요해요.' },
  { k: 'ics', t: '📆 휴대폰 달력 연동', d: '가족 일정을 휴대폰 기본 달력(삼성·구글·아이폰)에서도 보게 구독 주소를 만들어요. 보기 전용이에요.' },
  { k: 'budget', t: '💰 가계부 예산', d: '한 달 예산을 정하면 얼마 남았는지 가계부에 보여 줘요.' },
  { k: 'samsung', t: '🏢 삼성전자 기능', d: '삼성전자 직원용: 근무시간 달력·출퇴근 자동 기록·급여 명세서·의료비 회사 청구. 다른 회사는 맞지 않아요.' },
  { k: 'remind', t: '🔔 일정 알림', d: '일정마다 알림 시간을 고르면 그때 카톡으로 알려 줘요. 받을 사람은 ⚙ → 카톡 월간 요약에서 카카오 연결을 해 두면 돼요.' },
  { k: 'stats', t: '📈 익명 사용 통계 보내기', d: '앱을 더 좋게 만들 수 있게 설치 수·구성원 수·켠 기능 이름만 하루 한 번 만든 사람에게 보내요. 이름·기록·위치·금액은 절대 보내지 않아요.', more: '보내는 내용 보기' },
];
const famTabs = () => {
  try {
    return new Set(JSON.parse((store.settings && store.settings.tabs_hidden) || '[]'));
  } catch {
    return new Set();
  }
};

const cycleEndText = (d) => (d === 1 ? '~ 전월 말일' : `~ 이번 달 ${d - 1}일`);

function holidayStatus(h) {
  if (h.source === 'api') return `공공데이터포털 특일 정보로 표시하고 있어요. 새로 지정되는 임시공휴일도 자동으로 반영돼요.${h.error ? ` (최근 갱신 실패: ${h.error})` : ''}`;
  if (store.features && store.features.holidayApi)
    return `공공데이터포털 연결에 실패해서 기본 계산으로 표시하고 있어요. 인증키를 막 발급받았다면 1~2시간 뒤 다시 확인해 주세요. (${h.error || '응답 없음'})`;
  return '기본 계산(설·추석·대체공휴일, 알려진 선거일 포함)으로 표시하고 있어요. 새로 지정되는 임시공휴일까지 자동으로 받으려면 공공데이터포털 인증키를 HOLIDAY_API_KEY로 등록하세요.';
}

function openMemberForm(m, onSaved) {
  const editing = !!m;
  const isAdminMember = !!(m && m.email && m.email === store.me.email && store.me.admin); // 관리자 본인
  const st = { emoji: m ? m.emoji : '🙂', color: m ? m.color : MEMBER_COLORS[store.members.length % MEMBER_COLORS.length] };
  const f = document.createElement('form');
  f.className = 'form';
  f.noValidate = true;
  f.innerHTML = `
    <label class="field"><span>이름</span><input name="name" maxlength="20" value="${esc(m ? m.name : '')}" placeholder="예: 할머니, 할아버지" autocomplete="off"></label>
    <div class="field"><span>이모티콘</span><div class="emoji-grid small">${MEMBER_EMOJIS.map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}">${x}</button>`).join('')}</div>
      <label class="emoji-custom"><span>직접 입력</span><input name="emoji" maxlength="8" value="${esc(st.emoji)}"></label></div>
    <div class="field"><span>색깔</span><div class="swatches">${MEMBER_COLORS.map((c) => `<button type="button" class="swatch" data-color="${c}" style="--c:${c}" aria-label="색 ${c}"></button>`).join('')}</div></div>
    ${m && loginLabel(m) ? `<label class="field"><span>로그인 이메일 (예전 Access 방식)</span><input name="email" type="email" maxlength="120" value="${esc(loginLabel(m))}" autocomplete="off">
      <small class="hint">Cloudflare Access로 들어올 때만 써요. QR 로그인만 쓰면 비워 둬도 돼요.</small></label>` : '<input type="hidden" name="email" value="">'}
    ${editing && (store.me.admin || store.me.sub) ? `<div class="field"><span>로그인</span><button type="button" class="btn" data-act="invite">📷 이 사람 초대 QR 보여 주기</button>
      <small class="hint">그 사람 휴대폰 카메라로 찍으면 바로 들어와요. 휴대폰이 없는 어린 아이는 안 해도 돼요.</small></div>` : ''}
    <div class="field"><span>할 수 있는 것</span>
      <label class="check"><input type="checkbox" name="perm_edit"${isAdminMember || (m && m.perm_edit) ? ' checked' : ''}${isAdminMember ? ' disabled' : ''}> 기록하기 (일정·장소·가계부를 등록·수정·삭제)</label>
      <label class="check"><input type="checkbox" name="perm_ledger"${isAdminMember || (m && m.perm_ledger) ? ' checked' : ''}${isAdminMember ? ' disabled' : ''}> 가계부 (금액·합계·카드정산)</label>
      <label class="check"><input type="checkbox" name="perm_family"${isAdminMember || (m && m.perm_family) ? ' checked' : ''}${isAdminMember ? ' disabled' : ''}> 부모 — 아이들 동선 보기 (이 칸이 꺼진 구성원 = 아이)</label>
      <small class="hint">${isAdminMember ? '관리자는 항상 모두 할 수 있어요.' : '기록하기를 끄면 이 사람은 보기만 할 수 있어요. 가계부를 끄면 그 정보는 화면에도, 서버에서도 이 사람에게 내려가지 않아요. 근무 달력은 관리자만 봐요.'}</small></div>
    ${editing ? `<div class="field"><span>동선·헬스</span><button type="button" class="btn" data-act="device">📱 이 사람 휴대폰 연결 정보${m.dev_key ? ' (연결 키 있음)' : ''}</button>
      <small class="hint">이 사람 휴대폰에 OwnTracks·HC Webhook을 설정할 때 쓰는 값이에요. 연결하면 그 사람 동선·헬스는 그 사람만 봐요.</small></div>` : ''}
    <label class="field"><span>생일 (선택, 양력)</span><input name="birth" type="date" value="${esc(m ? m.birth : '')}"></label>
    <label class="field"><span>보이는 순서</span><input name="sort" type="number" inputmode="numeric" min="0" max="99" value="${esc(m ? m.sort : store.members.length + 1)}"></label>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ''}<button type="submit" class="btn primary">저장</button></div>
    ${editing && store.me.admin ? `<section class="act-sec"><h3>최근 활동 <small class="hint">관리자만 보여요</small></h3><div class="act-list">${m.email ? '<p class="hint">불러오는 중…</p>' : '<p class="hint">아직 로그인한 적이 없어서 기록이 없어요.</p>'}</div></section>` : ''}`;
  const sheet = openSheet({ title: editing ? '구성원 수정' : '구성원 추가', body: f });
  if (editing && store.me.admin && m.email) loadActivity($('.act-list', f), m.email);
  const sync = () => {
    $$('.emoji-btn', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.emoji === f.elements.emoji.value.trim())));
    $$('.swatch', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === st.color)));
  };
  f.addEventListener('click', async (e) => {
    if (m && e.target.closest('[data-act="invite"]')) return import('./family.js').then((x) => x.showInviteQr(m, 'main'));
    if (m && e.target.closest('[data-act="device"]')) return import('./devsetup.js').then((x) => x.openDeviceSetup({ member: m.id, name: m.name }));
    const em = e.target.closest('.emoji-btn');
    if (em) {
      f.elements.emoji.value = em.dataset.emoji;
      return sync();
    }
    const sw = e.target.closest('.swatch');
    if (sw) {
      st.color = sw.dataset.color;
      return sync();
    }
    if (e.target.closest('[data-act="delete"]')) {
      const ok = await confirmSheet(`'${m.name}'을(를) 구성원에서 삭제할까요?\n· 일정·가계부·사진 같은 가족 기록은 남아요 (일정은 '가족'으로 보여요).\n· 이 사람의 동선·헬스 기록과 연결된 기기는 지워지고, 되돌릴 수 없어요.`, { ok: '삭제', danger: true });
      if (!ok) return;
      try {
        await api(`/members/${encodeURIComponent(m.id)}`, { method: 'DELETE' });
        await afterMemberChange(sheet, onSaved);
      } catch (err) {
        showFormError(f, err.message);
      }
    }
  });
  f.elements.emoji.addEventListener('input', sync);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = f.elements.name.value.trim();
    if (!name) return showFormError(f, '이름을 입력해 주세요.');
    const payload = {
      name,
      emoji: f.elements.emoji.value.trim() || '🙂',
      color: st.color,
      email: f.elements.email.value.trim(),
      birth: f.elements.birth.value,
      sort: Number(f.elements.sort.value) || 50,
      perm_edit: isAdminMember || f.elements.perm_edit.checked,
      perm_ledger: isAdminMember || f.elements.perm_ledger.checked,
      perm_family: isAdminMember || f.elements.perm_family.checked,
    };
    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      try {
        if (editing) await api(`/members/${encodeURIComponent(m.id)}`, send('PUT', payload));
        else await api('/members', send('POST', payload));
        await afterMemberChange(sheet, onSaved);
      } catch (err) {
        showFormError(f, err.message);
      }
    });
  });
  sync();
}

async function afterMemberChange(sheet, onSaved) {
  await loadBootstrap();
  closeSheet(sheet);
  toast('저장했어요');
  if (onSaved) await onSaved();
  dataChanged('all');
}

/* ================= 이 탭 전용 스타일 ================= */
const CSS = `
.feat-list{display:grid;gap:8px;margin:6px 0 12px}.feat-list.tabs{grid-template-columns:1fr 1fr}
.feat-row{align-items:flex-start}.feat-row input{margin-top:3px}
.feat-row span{display:inline-grid}.feat-row small{color:var(--ink-3);font-size:12px;line-height:1.45}
.feat-h{font-size:14px;margin:14px 0 2px}
.stats-pre{font:12px ui-monospace,monospace;background:var(--bg-2,#f3f1ec);padding:10px;border-radius:10px;white-space:pre-wrap;word-break:break-all}
.bud-bar{height:8px;border-radius:99px;background:var(--rule);margin:2px 12px 4px;overflow:hidden}.bud-bar i{display:block;height:100%;background:var(--jade,#2f9e6e);border-radius:99px}.bud-bar.warn i{background:#e0a020}.bud-bar.over i{background:var(--danger,#d4363e)}
.bud-pace{margin:2px 12px 8px;font-size:12px;color:var(--ink-3)}
.ics-url{font:13px ui-monospace,monospace;word-break:break-all;background:var(--bg-2,#f3f1ec);padding:10px;border-radius:10px;margin:8px 0;user-select:all}
.ics-box h4{margin:14px 0 4px;font-size:14px}.ics-box p,.ics-box li{line-height:1.6;font-size:14px}.ics-box ol{padding-left:20px;margin:4px 0}
.gear-btn{position:relative}
.alert-dot{position:absolute;top:2px;right:0;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:#d4363e;color:#fff;font-size:10px;font-weight:800;line-height:16px;text-align:center}
.alert-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.alert-list li{border:1px solid var(--rule);border-radius:10px;padding:8px 10px;font-size:13px;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}
.alert-list li b{min-width:70px}
.alert-list .bad{color:#d4363e;font-weight:700}
.alert-list .ok{color:var(--ink-3)}
.alert-list.errs li{display:block}
.alert-list.errs li.seen{opacity:.55}
.alert-list.errs span{color:var(--ink-2)}
.alert-list.errs small{display:block;margin-top:6px;overflow-wrap:anywhere;color:var(--ink-3);white-space:pre-wrap}
:root[data-theme="dark"] .alert-list .bad{color:#f05a5f}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .alert-list .bad{color:#f05a5f}}
.sch{display:grid;gap:22px}
@media (min-width:1180px){.sch{grid-template-columns:minmax(0,1fr) 330px;align-items:start;gap:32px}.sch-side{position:sticky;top:20px}}

.cal-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;padding:6px 2px 12px;position:relative}
.cal-title{appearance:none;border:0;background:none;padding:0;text-align:left;cursor:pointer;display:flex;flex-direction:column;line-height:1;color:var(--ink)}
.cal-year{font-size:17px;font-weight:600;color:var(--ink-2);letter-spacing:.06em}
.cal-month{display:flex;align-items:baseline;gap:3px;margin-top:2px}
.cal-month-num{font-size:58px;font-weight:700;line-height:.86;letter-spacing:-.01em}
.cal-month-unit{font-size:21px;font-weight:700}
.cal-picker{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0;min-height:0}
.cal-nav{display:flex;align-items:center;gap:2px}
.today-btn{appearance:none;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:999px;height:34px;padding:0 13px;font-weight:600;font-size:14px;cursor:pointer;margin:0 2px}

.cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));font-size:12.5px;font-weight:700;color:var(--ink-2);padding:0 0 6px;border-bottom:2px solid var(--ink)}
.cal-week span{padding-left:6px}
.cal-week .red{color:var(--sun)}
.cal-week .blue{color:var(--sat)}

.cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));touch-action:pan-y;--day-line:color-mix(in srgb,var(--rule) 70%,transparent);border-top:1px solid var(--rule);border-left:1px solid var(--day-line)}
.day{appearance:none;background:none;border:0;border-bottom:1px solid var(--rule);border-right:1px solid var(--day-line);border-radius:0;min-height:88px;padding:5px 2px 4px 5px;text-align:left;display:flex;flex-direction:column;align-items:stretch;gap:1px;cursor:pointer;min-width:0;color:var(--ink);font:inherit;overflow:hidden}
.day:focus-visible{outline-offset:-2px}
.day{position:relative}
.d-top{display:flex;align-items:baseline;gap:0 3px;min-width:0}
.day.has-mark .d-top{padding-right:0}
.d-num{flex:none;white-space:nowrap;font-family:var(--font-num);font-weight:600;font-size:19px;line-height:1.1;font-variant-numeric:tabular-nums}
.day.red .d-num{color:var(--sun)}
.day.blue .d-num{color:var(--sat)}
.day.out > *{opacity:.36}
.day.today .d-num{background:var(--jade);color:var(--jade-ink);border-radius:7px;padding:0 5px;margin-left:-4px}
.day.today{box-shadow:inset 0 0 0 2px var(--jade);border-radius:8px}
.day.sel{background:var(--jade-tint)}
.d-lunar{display:none;min-width:0;font-family:var(--font-num);font-size:10px;color:var(--ink-3);white-space:nowrap;overflow:hidden}
.d-lunar.key{display:inline}
.day.has-mark .d-lunar.key{display:none}
.d-marks{display:inline-flex;gap:3px;align-items:center;font-size:10px;line-height:1;color:var(--jade);margin-left:2px;align-self:center;white-space:nowrap}
.d-cam,.d-pin{display:inline-flex;align-items:center;gap:1px}
.d-cam svg{width:11px;height:11px;stroke-width:2.3}
.d-pin svg{width:10px;height:10px;stroke-width:2.4}
.d-marks b{font-weight:700;font-variant-numeric:tabular-nums}
.d-hol{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;max-width:100%;font-size:10px;line-height:1.25;color:var(--sun);font-weight:500;word-break:keep-all;overflow:hidden}
.d-evs{display:flex;flex-direction:column;align-items:stretch;gap:1px;font-size:10px;line-height:1.25;width:100%;max-width:100%;min-width:0}
.ev{display:flex;align-items:center;gap:1px;min-width:0;width:100%;overflow:hidden}
.ev i{font-style:normal;flex:none;font-size:10px}
.ev b{display:block;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:clip;letter-spacing:-.03em}
.ev-more{font-family:var(--font-num);font-size:10.5px;color:var(--ink-2);margin-left:1px}
.d-money{margin-top:auto;display:flex;justify-content:space-between;gap:2px;font-size:10px;line-height:1.2;font-weight:700;letter-spacing:-.02em;white-space:nowrap;width:100%;overflow:hidden}
.d-money .m-out{color:var(--cal-out)}
.d-money .m-in{color:var(--cal-in);margin-left:auto}
.cal-legend .lg-out{color:var(--cal-out)}.cal-legend .lg-in{color:var(--cal-in)}
.cal-legend .lg-out::before,.cal-legend .lg-in::before{content:"";width:8px;height:8px;border-radius:2px;background:currentColor}
.sch{--cal-out:var(--out);--cal-in:#2652c4}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .sch{--cal-out:#f0a04b;--cal-in:#80a3ff}}
:root[data-theme="dark"] .sch{--cal-out:#f0a04b;--cal-in:#80a3ff}
.d-money .w-long{display:none}
@media (min-width:600px){
  .day{min-height:112px;padding:7px 6px 6px 8px}
  .d-num{font-size:23px}
  .d-lunar,.day.has-mark .d-lunar.key{display:inline;font-size:11px}
  .d-marks{font-size:12px;gap:6px}
  .d-cam svg{width:14px;height:14px}
  .d-pin svg{width:13px;height:13px}
  .d-money .w-long{display:inline}
  .d-money .w-short{display:none}
  .d-hol{font-size:11.5px}
  .d-evs{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:2px;margin-top:2px;width:100%}
  .ev{gap:3px;font-size:12px;border-left:3px solid var(--mc);padding-left:4px;line-height:1.3}
  .ev i{font-size:inherit}
  .ev b{font-weight:500;text-overflow:ellipsis;letter-spacing:0}
  .d-money{font-size:12.5px}
}
.theme-seg{display:flex;gap:6px}
.theme-seg button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:42px;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
.theme-seg button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.cal-nav .icon-btn.emo{font-size:18px;line-height:1}
.cal-title{flex:none}
.cal-month{white-space:nowrap}
/* 화면 높이가 낮으면(가로 폰) 큰 달 글씨·칸 높이를 줄여 달력이 더 보이게 */
@media (max-height:520px) and (orientation:landscape){.cal-month-num{font-size:38px}.cal-month-unit{font-size:16px}.cal-head{padding:2px 2px 6px}.day{min-height:64px}}
.cal-nav{flex-wrap:nowrap;min-width:0}
/* 좁은 폰: 버튼 줄이 화면보다 길면 두 줄로 (화면이 옆으로 밀려 ⚙가 잘리던 문제) */
@media (max-width:470px){.cal-head{align-items:flex-end}.cal-nav{flex:1 1 0;flex-wrap:wrap;justify-content:flex-end;row-gap:4px}}
@media (max-width:430px){.cal-nav .icon-btn{width:34px;min-width:34px}.cal-nav .today-btn{padding:0 10px}}
.cal-nav .today-btn{white-space:nowrap}
.set-quick{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:0 0 14px}
.set-quick .btn{min-height:46px;font-weight:700}
.set-more{margin:18px 0 8px;border-radius:14px;background:var(--rule)}
.set-more>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;min-height:54px;padding:0 14px}
.set-more>summary::-webkit-details-marker{display:none}
.set-more>summary h3{margin:0;font-size:16px;flex:1}
.set-more>summary::after{content:'펼치기 ▾';font-size:12px;font-weight:700;color:var(--ink-2);background:var(--card,var(--paper));border-radius:999px;padding:4px 9px}
.set-more[open]>summary::after{content:'접기 ▴'}
.set-more[open]>summary{border-bottom:1px dashed color-mix(in srgb,var(--ink-3) 40%,transparent)}
.set-more-body{padding:10px 8px 6px 14px}
.set-more-body details.set-sec.fold>summary{min-height:46px}
.set-more-body details.set-sec.fold>summary h3{font-size:14.5px;font-weight:600}
.set-more-body>.set-sec:not(.fold){border:1px solid var(--rule);border-radius:14px;padding:12px 14px;margin:0 0 8px;background:var(--card,var(--paper))}
.rep-sec{margin-top:10px}
.cal-legend{display:flex;justify-content:flex-end;gap:12px;margin:6px 2px 0;font-size:12px;color:var(--ink-3)}
.cal-legend span{display:inline-flex;align-items:center;gap:3px}
.cal-legend .lg-cam{color:var(--jade)}
.cal-legend .lg-cam svg{width:13px;height:13px}
.cal-legend .amt-out::before,.cal-legend .amt-in::before{content:"";width:8px;height:8px;border-radius:2px;background:currentColor}
.cal-status{margin:10px 2px 0;padding:10px 12px;border-radius:12px;background:var(--warn-tint);color:var(--warn);font-size:14px}

/* 요약 3칸 */
.sums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:16px}
.sums.solo{grid-template-columns:minmax(0,1fr)}
.sums.solo .sum-row{flex-direction:row;align-items:baseline;justify-content:space-between;gap:6px}
.sum-card{display:flex;flex-direction:column;min-width:0;padding:10px 9px 6px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet)}
.sum-card header{margin-bottom:4px}
.sum-x{border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:8px;font-size:11px;font-weight:600;padding:1px 6px;margin-left:4px;vertical-align:middle;cursor:pointer;white-space:nowrap}
.sum-tag{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.02em;padding:0 6px;border-radius:5px;background:var(--gold-tint);color:var(--gold)}
.sum-card.place .sum-tag{background:var(--jade-tint);color:var(--jade)}
.sum-card.samsung .sum-tag{background:color-mix(in srgb,var(--sat) 16%,var(--sheet));color:var(--sat)}
.sum-card h3{margin:3px 0 0;font-size:15px;font-weight:700;line-height:1.25}
.sum-period{margin:0;font-size:12.5px;color:var(--ink-3)}
.sum-row{appearance:none;display:flex;flex-direction:column;align-items:stretch;gap:0;width:100%;padding:6px 1px 7px;border:0;border-top:1px solid var(--rule);background:none;cursor:pointer;color:var(--ink);font:inherit;text-align:left;min-height:44px}
.sum-row span{font-size:12.5px;color:var(--ink-2);font-weight:600;line-height:1.3}
.sum-row b{font-size:18px;font-weight:600;text-align:right;white-space:nowrap;line-height:1.2;overflow:hidden;text-overflow:ellipsis}
.sum-row b small{font-family:var(--font-ui);font-size:12px;font-weight:500;color:var(--ink-2);margin-left:1px}
.sum-row.total{border-top:2px solid var(--ink)}
.sum-row .sum-sub{display:block;font-size:10.5px;font-weight:400;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sum-row:active{background:var(--paper)}
.sum-row .pv{font-size:13px;font-weight:600;color:var(--ink-2)}
.sum-row .kn-new{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:#e03131;color:#fff;font-size:10.5px;font-weight:800;font-style:normal;vertical-align:1px;margin-left:2px}
.sum-row .kn-last{display:block;font-size:10.5px;font-weight:400;color:var(--ink-3)}
.sum-row .sum-subs{display:flex;flex-direction:column;align-items:flex-end;margin-top:1px}
@media (min-width:600px){.sum-row{flex-wrap:wrap}.sum-row .sum-subs{flex-direction:row;justify-content:flex-end;column-gap:10px;flex-basis:100%}}
.sum-row .sum-subs span{font-size:11px;font-weight:500;color:var(--ink-3);white-space:nowrap;line-height:1.35}
@media (min-width:600px){
  .sums{gap:12px}
  .sum-card{padding:14px 14px 8px}
  .sum-card h3{font-size:17px}
  .sum-row{flex-direction:row;align-items:baseline;justify-content:space-between;gap:6px;padding:8px 2px}
  .sum-row span{font-size:14.5px}
  .sum-row b{font-size:23px}
}

/* D-DAY */
.side-title{display:flex;align-items:baseline;gap:8px;font-size:17px;font-weight:700;margin:0 0 6px}
.side-title small{font-size:12.5px;font-weight:500;color:var(--ink-3)}
.dd-row{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--rule)}
.dd-open{appearance:none;flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:10px 0;border:0;background:none;text-align:left;cursor:pointer;color:var(--ink);font:inherit}
.dd-emoji{flex:0 0 26px;font-size:20px;text-align:center}
.dd-main{flex:1;min-width:0;display:grid}
.dd-main b{font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dd-main small{font-size:13px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dd-d{flex:0 0 auto;min-width:52px;text-align:right;font-size:19px;font-weight:700;color:var(--ink-2)}
.dd-d.now{color:var(--jade)}
.dd-row.hol b,.dd-row.hol .dd-d{color:var(--sun)}
.dd-btns{display:flex;gap:4px;flex:0 0 auto}
.dd-btns .btn{padding:0 9px;min-height:34px;font-size:13.5px}
.dd-btns.ph{width:96px}
.dd-list .empty{color:var(--ink-3);font-size:14px;padding:8px 0}
.soon-card{margin-top:24px;padding:14px 16px;border:1px dashed var(--rule-strong);border-radius:14px;color:var(--ink-3)}
.soon-card .side-title{color:var(--ink-2);font-size:16px}
.soon-card p{margin:0;font-size:13.5px}
.media-strip{display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;padding:8px 2px 4px;margin:4px 0 2px;scrollbar-width:thin}
.ms-item{appearance:none;flex:0 0 64px;width:64px;height:64px;position:relative;border:0;border-radius:10px;overflow:hidden;padding:0;background:var(--rule);cursor:pointer;scroll-snap-align:start}
.ms-item img{width:100%;height:100%;object-fit:cover;display:block}
.ms-ph{display:grid;place-items:center;height:100%;font-size:22px}
.ms-play{position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-size:16px;text-shadow:0 1px 5px rgba(0,0,0,.6);pointer-events:none}
.ms-d{position:absolute;left:3px;top:3px;font-size:10.5px;font-weight:700;line-height:1;padding:2px 4px;border-radius:5px;background:rgba(0,0,0,.55);color:#fff}
.dday{margin-top:2px}
.dd-more{margin-top:2px}
.dd-more summary{cursor:pointer;list-style:none;text-align:center;font-size:13px;font-weight:600;color:var(--ink-2);padding:8px;border:1px dashed var(--rule-strong);border-radius:10px;margin-top:4px}
.dd-more summary::-webkit-details-marker{display:none}
.dd-more[open] summary{margin-bottom:4px}

/* 날짜 시트 */
.day-hero{display:flex;align-items:center;gap:14px;padding:2px 0 16px}
.day-hero-num{font-size:68px;font-weight:700;line-height:.82}
.day-hero.red .day-hero-num{color:var(--sun)}
.day-hero.blue .day-hero-num{color:var(--sat)}
.day-hero-text{display:flex;flex-direction:column;gap:1px}
.day-hero-w{font-size:18px;font-weight:700}
.day-hero-l{font-size:13.5px;color:var(--ink-2)}
.day-hero-h{font-size:13.5px;color:var(--sun);font-weight:600}
.choice{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.choice.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.choice.three .choice-btn{padding:12px 10px 11px;min-height:92px}
.choice.three .choice-btn b{font-size:15.5px;white-space:nowrap}
.c-event{background:var(--violet-tint)}
.c-event svg{color:var(--violet)}
.ev-view-head{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.ev-view-head .row-emoji{font-size:30px}
.ev-view-title{margin:0;font-size:22px;font-weight:700}
.ev-view-when{margin:0 0 10px;font-size:15px;color:var(--ink-2)}
.ev-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:6px;margin:4px 0 8px}
.ev-ph{appearance:none;position:relative;aspect-ratio:1;padding:0;border:1px solid var(--rule);border-radius:10px;overflow:hidden;background:var(--paper);cursor:pointer}
.ev-ph img{width:100%;height:100%;object-fit:cover;display:block}
.ev-ph .x{position:absolute;top:3px;right:3px;width:24px;height:24px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font-size:13px;display:grid;place-items:center}
.ev-ph .busy{position:absolute;inset:auto 0 0 0;background:rgba(0,0,0,.55);color:#fff;font-size:11px;padding:2px 0;text-align:center}
.ev-view-memo{white-space:pre-line;margin:14px 0;padding:12px 14px;border-radius:12px;background:var(--paper);font-size:15.5px;line-height:1.6}
.ev-view .hint{margin-top:14px}
.choice-btn{appearance:none;border:0;border-radius:16px;padding:14px 14px 13px;text-align:left;cursor:pointer;display:grid;gap:1px;min-height:98px;align-content:start;color:var(--ink);font:inherit}
.choice-btn svg{width:26px;height:26px;margin-bottom:8px}
.choice-btn b{font-size:17px}
.choice-btn small{font-size:12.5px;color:var(--ink-2)}
.c-place{background:var(--jade-tint)}
.c-place svg{color:var(--jade)}
.c-money{background:var(--gold-tint)}
.c-money svg{color:var(--gold)}
.add-event{appearance:none;width:100%;min-height:46px;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:6px;border:1px dashed var(--rule-strong);border-radius:12px;background:transparent;color:var(--ink-2);font:inherit;font-weight:600;cursor:pointer}
.add-event svg{width:18px;height:18px}
.day-empty{color:var(--ink-3);font-size:14px;margin:18px 0 4px}
.day-sec{margin-top:22px}
.day-sec h3{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 0 2px;font-size:14px;font-weight:700}
.sec-sum{font-size:13px;font-weight:500;color:var(--ink-2)}
.row-side{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}

/* 일정 입력 */
.emoji-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}
.act-sec{margin-top:18px;padding-top:12px;border-top:1px solid var(--rule)}
.act-sec h3{margin:0 0 6px;font-size:15px}
.act-list{max-height:320px;overflow:auto}
.act-day{margin-bottom:8px}
.act-day b{font-size:13px}
.act-day ul{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:3px;font-size:13.5px}
.act-day li small{color:var(--ink-3)}
.act-day .num{color:var(--ink-2);margin-right:4px}
.emoji-pick{appearance:none;display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:6px 12px;border:1px solid var(--rule-strong);border-radius:12px;background:var(--sheet);color:var(--ink);font:inherit;cursor:pointer;text-align:left}
.emoji-now{font-size:28px;line-height:1;min-width:36px;text-align:center}
.emoji-now.none{font-size:14px;color:var(--ink-3);font-weight:600}
.emoji-note{color:var(--ink-3);font-size:12.5px}
.emoji-panel{margin-top:8px}
.emoji-btn.none{font-size:12px;font-weight:600;color:var(--ink-2)}
.day.rsel{outline:2.5px solid var(--jade);outline-offset:-2px;background:color-mix(in srgb,var(--jade) 14%,var(--paper))}
.range-bar{position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:6px;padding:10px 12px;border-radius:14px;background:var(--ink);color:var(--paper);box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:14px}
.range-bar span{flex:1;font-weight:700}
.rg-list{list-style:none;margin:8px 0;padding:0;display:grid;gap:6px}
.rg-list label{display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--rule);border-radius:10px}
.emoji-gh{margin:10px 2px 4px;font-size:12px;font-weight:700;color:var(--ink-3)}
.emoji-panel{max-height:52vh;overflow:auto}
.emoji-grid.small{grid-template-columns:repeat(7,minmax(0,1fr))}
.emoji-btn{appearance:none;aspect-ratio:1;border:1px solid transparent;border-radius:10px;background:var(--paper);font-size:21px;cursor:pointer;padding:0}
.emoji-btn[aria-pressed="true"]{border-color:var(--jade);background:var(--jade-tint)}
.emoji-custom{display:flex;align-items:center;gap:10px;margin-top:6px;font-size:13px;color:var(--ink-2)}
.emoji-custom input{width:84px;min-height:40px;text-align:center;font-size:18px}
.lunar-row{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px}
.lunar-preview{margin:6px 0 0;font-size:14px;color:var(--jade);font-weight:500}
.lunar-preview.warn{color:var(--warn)}
.time-row{display:flex;align-items:center;gap:8px}
.time-row input{flex:1}

/* 설정 */
.swatches{display:flex;flex-wrap:wrap;gap:8px}
.swatch{appearance:none;width:36px;height:36px;border-radius:50%;border:3px solid var(--sheet);background:var(--c);box-shadow:0 0 0 1px var(--rule-strong);cursor:pointer}
.swatch[aria-pressed="true"]{box-shadow:0 0 0 2px var(--ink)}
.mem-badge{flex:0 0 38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:20px;background:color-mix(in srgb,var(--c) 18%,transparent);box-shadow:inset 0 0 0 2px var(--c)}
.row-chev{color:var(--ink-3)}
.set-sec{margin:0 0 10px}
.set-sec h3{font-size:15px;margin:0 0 6px}
/* 칸마다 카드. 펼치면 제목줄에 색, 내용은 왼쪽 선과 함께 들여쓰기, 끝에 '▲ 접기' */
details.set-sec.fold{margin:0 0 8px;border:1px solid var(--rule);border-radius:14px;background:var(--card,var(--paper));overflow:hidden}
details.set-sec.fold>summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:52px;padding:0 14px;cursor:pointer;-webkit-tap-highlight-color:transparent}
details.set-sec.fold>summary::-webkit-details-marker{display:none}
details.set-sec.fold>summary h3{margin:0;flex:1;font-size:15.5px;font-weight:700}
details.set-sec.fold>summary::after{content:'펼치기 ▾';flex:none;font-size:12px;font-weight:700;color:var(--ink-3);border:1px solid var(--rule);border-radius:999px;padding:4px 9px;white-space:nowrap}
details.set-sec.fold[open]>summary{background:color-mix(in srgb,var(--jade,#1f7a63) 10%,transparent);border-bottom:1px solid var(--rule)}
details.set-sec.fold[open]>summary h3{color:var(--jade,#1f7a63)}
details.set-sec.fold[open]>summary::after{content:'접기 ▴';color:var(--jade,#1f7a63);border-color:currentColor}
details.set-sec.fold[open]{box-shadow:0 2px 10px rgba(0,0,0,.06)}
details.set-sec.fold .fold-body{border-left:3px solid color-mix(in srgb,var(--jade,#1f7a63) 35%,transparent);padding:2px 0 2px 12px;margin:12px 14px 0}
details.set-sec.fold .fold-close{display:block;margin:12px auto 12px;border:0;background:none;color:var(--ink-3);font-size:13px;font-weight:700;padding:8px 16px;cursor:pointer}
details.set-sec.fold .fold-note{font-size:12.5px;color:var(--ink-3);font-variant-numeric:tabular-nums;font-weight:600}
details.set-sec.fold .fold-note.warn{color:var(--danger-ink);font-weight:700}
.sheet-body>.set-sec:not(.fold):not(.set-more):not(.rep-sec){border:1px solid var(--rule);border-radius:14px;padding:12px 14px;margin:0 0 8px}
.set-sec p{margin:0;font-size:14px;color:var(--ink-2)}
.set-sec .hint{margin-top:6px;font-size:13px;color:var(--ink-3)}
.cycle-row{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600}
.cycle-row select{width:auto;min-height:42px;padding:6px 10px}
.btn.wide{width:100%;margin-top:10px}
`;

/* ================= 서버 업데이트 (관리자) ================= */
const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

async function loadDeployStatus(box) {
  if (!box) return;
  try {
    const st = await api('/admin/deploy');
    const line = (k, label) => {
      const t = st.targets[k];
      return t.file ? `${label}: ${esc(t.file)} · ${Math.round(t.size / 1024)}KB · 올린 시각 ${esc(fmtWhen(t.uploaded))}` : `${label}: R2에 파일이 없어요`;
    };
    box.innerHTML = `${line('api', '서버(api)')}<br>${line('track', '수신(track)')}${
      st.ready ? '' : '<br><b>먼저 Worker 설정에 CF_ACCOUNT_ID와 CF_API_TOKEN(Secret)을 넣어 주세요.</b>'
    }`;
  } catch (err) {
    box.textContent = err.message;
  }
}

// Claude가 준 update-XXXX.zip을 골라 주면: 폰에서 압축을 풀고 → 파일마다 R2에 올리고 → 서버 배포 → 새로고침
async function unzipAll(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('zip 파일을 읽지 못했어요.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen)).split('/').pop();
    p += 46 + nlen + elen + clen;
    if (!name) continue;
    const lnl = dv.getUint16(off + 26, true);
    const lel = dv.getUint16(off + 28, true);
    const data = buf.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
    let raw;
    if (method === 0) raw = data;
    else if (method === 8) raw = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    out.push({ name, data: raw });
  }
  if (!out.length) throw new Error('zip 안에 파일이 없어요.');
  return out;
}

function pickZip() {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.zip,application/zip,application/x-zip-compressed,application/octet-stream';
    inp.onchange = () => resolve((inp.files || [])[0] || null);
    inp.click();
  });
}

async function zipUpdate(btn, box, given) {
  const file = given || (await pickZip());
  if (!file) return;
  // 휴대폰 앱이면: 앱이 뒤에서 풀기·올리기·배포까지 해요 (창을 닫거나 다른 앱으로 가도 계속, 끝나면 알림)
  const app = window.LifeLogApp;
  if (app && typeof app.zipUpdate === 'function') {
    try {
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.onerror = () => rej(new Error('파일을 읽지 못했어요.'));
        r.readAsDataURL(file);
      });
      if (!app.zipUpdate(b64, location.origin)) return toast('이미 서버 업데이트를 하는 중이에요. 알림줄에서 진행을 볼 수 있어요.');
      const msg = '📦 휴대폰 앱이 뒤에서 올리고 배포해요. 이 창을 닫거나 다른 앱으로 가도 괜찮아요. 진행과 결과는 알림줄에 떠요.';
      if (box) box.innerHTML = esc(msg);
      toast(msg, { sticky: true });
      // 화면을 열어 두면: 새 서버로 바뀌는 순간 저절로 새로고침
      const was = store.version;
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        if (document.visibilityState !== 'visible') continue;
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          if (b && b.version && b.version !== was) {
            try {
              sessionStorage.setItem('splash', '1');
            } catch {}
            location.reload();
            return;
          }
        } catch {}
      }
    } catch (err) {
      toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
    }
    return;
  }
  const label = btn.textContent;
  btn.disabled = true;
  const say = (s) => {
    btn.textContent = s;
    if (box) box.innerHTML = esc(s);
  };
  try {
    say('압축 푸는 중…');
    const files = await unzipAll(file);
    const ver = (name) => {
      const f = files.find((x) => x.name === name);
      if (!f) return '';
      const head = new TextDecoder().decode(f.data.subarray(0, 120000));
      // 실제 코드의 VERSION 값을 먼저 봐요 (맨 윗줄 설명은 가끔 안 바뀌어 있어요)
      return (head.match(/VERSION\s*=\s*["'](20\d\d\.\d\d\.\d\d-[a-z]+)["']/) || head.match(/\((20\d\d\.\d\d\.\d\d-[a-z]+), 한 줄 배포용\)/) || [])[1] || '?';
    };
    const apiVer = ver('worker.js');
    const trackVer = ver('track-worker.js');
    uploadPlan(files.length, '업데이트 파일 올리는 중');
    for (let i = 0; i < files.length; i++) {
      say(`R2에 올리는 중 ${i + 1}/${files.length} · ${files[i].name}`);
      await api(`/admin/r2file?name=${encodeURIComponent(files[i].name)}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: files[i].data });
    }
    // 위치 수신 Worker는 버전이 바뀌었을 때만 배포해요
    if (trackVer) {
      const tb = trackBase();
      const now = await fetch(`${tb}/version`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
      if (now.version !== trackVer) {
        say(`수신(track) ${trackVer} 배포 중…`);
        await api('/admin/deploy', send('POST', { target: 'track' }));
      }
    }
    if (apiVer && apiVer !== store.version) {
      say(`서버(api) ${apiVer} 배포 중…`);
      storageSet('autoDeploy', { v: apiVer, at: Date.now() });
      await api('/admin/deploy', send('POST', { target: 'api' }));
      say('새 서버로 바꾸는 중이에요. 잠시 후 저절로 새로고침해요…');
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, i ? 1500 : 1000));
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          if (b && b.version && b.version !== store.version) break;
        } catch {}
      }
    } else say(`파일 ${files.length}개를 올렸어요. 화면을 새로 불러와요…`);
    try {
      sessionStorage.setItem('splash', '1');
    } catch {}
    setTimeout(() => location.reload(), 600);
  } catch (err) {
    toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
    btn.textContent = label;
    btn.disabled = false;
  }
}

async function runDeploy(btn, box) {
  const target = btn.dataset.deploy;
  const name = target === 'api' ? '서버(api)' : '수신(track)';
  const ok = await confirmSheet(`R2에 올린 최신 파일로 ${name}을(를) 배포할까요?`, { ok: '배포', title: '서버 업데이트' });
  if (!ok) return;
  try {
    await busy(btn, async () => {
      btn.textContent = '배포 중...';
      const r = await api('/admin/deploy', send('POST', { target }));
      toast(`${r.script} 배포했어요 (${r.file})`, { sticky: true });
      if (box) box.innerHTML += `<br>✓ ${esc(r.script)} 배포 완료 · 연결 유지: ${esc(r.keptBindings.join(', ') || '없음')}`;
    });
    if (target === 'api') {
      // 새 서버가 뜰 때까지 잠깐 기다렸다가 저절로 새로고침해요
      const before = (store.bootstrap && store.bootstrap.version) || store.version || '';
      toast('새 서버로 바꾸는 중이에요. 잠시 후 저절로 새로고침해요…', { ms: 15000 });
      let ver = '';
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, i ? 1500 : 1000));
        try {
          const b = await api(`/bootstrap?t=${Date.now()}`);
          ver = (b && b.version) || '';
          if (ver && ver !== before) break;
        } catch {}
      }
      try {
        sessionStorage.setItem('splash', '1');
      } catch {}
      location.reload();
    }
  } catch (err) {
    toast(err.message, { sticky: true });
  }
}

/* ================= 가족 활동 기록 (관리자) ================= */
async function loadActivity(box, email) {
  try {
    const rows = await api(`/activity?email=${encodeURIComponent(email)}&limit=120`);
    if (!rows.length) {
      box.innerHTML = '<p class="hint">아직 기록이 없어요. 오늘 이후 앱을 열거나 기록하면 여기에 쌓여요.</p>';
      return;
    }
    // 서버 시각(UTC) → 한국 시각, 날짜별로 묶기
    const kst = (at) => new Date(`${at.replace(' ', 'T')}Z`).getTime() + 9 * 3600e3;
    const groups = new Map();
    for (const r of rows) {
      const t = new Date(kst(r.at));
      const day = t.toISOString().slice(0, 10);
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push({ ...r, hm: t.toISOString().slice(11, 16) });
    }
    box.innerHTML = [...groups.entries()]
      .map(
        ([day, list]) => `<div class="act-day"><b>${esc(fmtMDW(day))}</b><ul>${list
          .map((r) => `<li><span class="num">${r.hm}</span> ${r.action === '앱 열기' ? '앱 열기' : `${esc(r.target)} ${esc(r.action)}`}${r.detail ? ` <small>· ${esc(r.detail)}</small>` : ''}</li>`)
          .join('')}</ul></div>`
      )
      .join('');
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
  }
}

// ---------- 글자로 찾기: 가계부·장소·일정 ----------
const SEARCH_CSS = `
.sr-box{position:sticky;top:0;z-index:2;background:var(--sheet);padding-bottom:8px;display:grid;gap:8px}
.sr-kinds{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.sr-kinds button{appearance:none;flex:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 12px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.sr-kinds button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.sr-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.sr-item{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);padding:8px 10px;font:inherit;cursor:pointer;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 10px;align-items:center}
.sr-item .ic{font-size:18px}
.sr-item .t{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item .s{grid-column:2/4;font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item .r{font-size:12.5px;color:var(--ink-2);white-space:nowrap;font-variant-numeric:tabular-nums}
.sr-item mark{background:color-mix(in srgb,#f5c542 55%,transparent);color:inherit;border-radius:3px;padding:0 1px}
.sr-n{font-size:13px;color:var(--ink-3);margin:2px 0 6px}`;
function openSearch() {
  injectStyle('search-css', SEARCH_CSS);
  const showMoney = can('ledger');
  const kinds = [['all', '전체'], ...(showMoney ? [['ledger', '💰 가계부']] : []), ['visits', '📍 장소'], ['events', '📅 일정']];
  let kind = 'all';
  let data = null;
  let timer = null;
  let seq = 0;
  const sheet = openSheet({
    title: '글자로 찾기',
    body: `<div class="sr-box"><input type="search" class="sr-q" placeholder="예: 스타벅스, 병원, 생일 (이름·메모·분류·카드)" autocomplete="off" enterkeyhint="search">
      <div class="sr-kinds" role="group" aria-label="찾을 곳">${kinds.map(([k, t]) => `<button type="button" data-sk="${k}" aria-pressed="${k === kind}">${t}</button>`).join('')}</div></div>
      <p class="sr-n"></p><ul class="sr-list"></ul>`,
  });
  const box = sheet.body;
  const qEl = $('.sr-q', box);
  setTimeout(() => qEl.focus(), 250);
  const mark = (text, w) => {
    const t = String(text || '');
    if (!w) return esc(t);
    const i = t.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0) return esc(t);
    return `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + w.length))}</mark>${esc(t.slice(i + w.length))}`;
  };
  // 메모에서 찾은 글자 둘레만 짧게
  const around = (text, w) => {
    const t = String(text || '').replace(/\s+/g, ' ');
    const i = t.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0) return '';
    const a = Math.max(0, i - 18);
    return (a ? '…' : '') + mark(t.slice(a, i + w.length + 30), w) + (i + w.length + 30 < t.length ? '…' : '');
  };
  const md = (d) => (d ? `${d.slice(2, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}` : '');
  const draw = () => {
    const list = $('.sr-list', box);
    const n = $('.sr-n', box);
    if (!data) {
      list.innerHTML = '';
      n.textContent = '찾을 글자를 넣어 주세요.';
      return;
    }
    const w = data.q;
    const rows = [];
    if (kind === 'all' || kind === 'ledger')
      for (const x of data.ledger || [])
        rows.push({ d: x.date, html: `<button type="button" class="sr-item" data-sl="${esc(x.id)}"><span class="ic">${x.type === 'income' ? '💰' : '💸'}</span><span class="t">${mark(x.title || x.category, w)}</span><span class="r ${x.type === 'income' ? 'amt-in' : 'amt-out'}">${x.type === 'income' ? '+' : ''}${won(x.amount)}</span><span class="s">${md(x.date)} · ${mark(x.category, w)}${x.account ? ` · ${mark(x.account, w)}` : ''}${x.memo && x.memo.toLowerCase().includes(w.toLowerCase()) ? ` · ${around(x.memo, w)}` : ''}</span></button>` });
    if (kind === 'all' || kind === 'visits')
      for (const x of data.visits || [])
        rows.push({ d: String(x.dt).slice(0, 10), html: `<button type="button" class="sr-item" data-sv="${esc(x.id)}"><span class="ic">${x.scope === 'company' ? '🏢' : '📍'}</span><span class="t">${mark(x.name, w)}</span><span class="r">${esc(md(String(x.dt).slice(0, 10)))}</span><span class="s">${mark(x.region || x.address, w)}${x.memo && x.memo.toLowerCase().includes(w.toLowerCase()) ? ` · ${around(x.memo, w)}` : ''}</span></button>` });
    if (kind === 'all' || kind === 'events')
      for (const x of data.events || [])
        rows.push({ d: x.date, html: `<button type="button" class="sr-item" data-se="${esc(x.id)}"><span class="ic">${esc(x.emoji || '📅')}</span><span class="t">${mark(x.title, w)}</span><span class="r">${esc(md(x.date))}${x.repeat_rule && x.repeat_rule !== 'none' ? ' 🔁' : ''}</span><span class="s">${x.memo ? around(x.memo, w) || esc(x.memo.slice(0, 40)) : ''}</span></button>` });
    rows.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)); // 최근 것부터
    const cnt = (k) => (data[k] || []).length;
    n.textContent = rows.length
      ? `'${w}' ${rows.length}건${kind === 'all' ? ` (${[showMoney ? `가계부 ${cnt('ledger')}` : '', `장소 ${cnt('visits')}`, `일정 ${cnt('events')}`].filter(Boolean).join(' · ')})` : ''}${rows.length >= 200 ? ' · 많아서 최근 것만 보여요' : ''}`
      : `'${w}'이(가) 들어간 기록이 없어요.`;
    list.innerHTML = rows.map((r) => `<li>${r.html}</li>`).join('');
  };
  const run = async () => {
    const w = qEl.value.trim();
    const my = ++seq;
    if (!w) {
      data = null;
      return draw();
    }
    try {
      const r = await api(`/search?q=${encodeURIComponent(w)}`);
      if (my === seq) {
        data = r;
        draw();
      }
    } catch (err) {
      if (my === seq) $('.sr-n', box).textContent = err.message;
    }
  };
  draw();
  qEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 350);
  });
  qEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      clearTimeout(timer);
      run();
      qEl.blur();
    }
  });
  box.addEventListener('click', async (e) => {
    const kb = e.target.closest('[data-sk]');
    if (kb) {
      kind = kb.dataset.sk;
      $$('[data-sk]', box).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.sk === kind)));
      return draw();
    }
    const l = e.target.closest('[data-sl]');
    if (l) {
      const x = data.ledger.find((y) => y.id === l.dataset.sl);
      if (x) openMoneyForm({ date: x.date, entry: x });
      return;
    }
    const v = e.target.closest('[data-sv]');
    if (v) {
      try {
        openPlaceDetail(await api(`/visits/${encodeURIComponent(v.dataset.sv)}`));
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const ev = e.target.closest('[data-se]');
    if (ev) {
      const x = data.events.find((y) => y.id === ev.dataset.se);
      if (x) openEventForm(x.date, x);
    }
  });
  // 고치고 돌아오면 다시 찾아요
  const off = onDataChanged(() => data && run());
  sheet.onClose = () => off();
}

// ---------- 관리자: Cloudflare·바깥 API 무료 사용량 ----------
const nfmt = (n) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10}백만` : n >= 1e4 ? `${Math.round(n / 1e3) / 10}만` : Math.round(n).toLocaleString('ko-KR'));
const bytesText = (b) => (b >= 1e9 ? `${Math.round(b / 1e8) / 10}GB` : b >= 1e6 ? `${Math.round(b / 1e5) / 10}MB` : `${Math.round(b / 1e3)}KB`);
function usageBar(label, used, limit, text, note = '') {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const cls = pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok';
  return `<div class="u-row"><div class="u-top"><span>${esc(label)}</span><b class="${cls}">${Math.round(pct)}%</b></div>
    <div class="u-bar" role="img" aria-label="${esc(label)} ${Math.round(pct)}%"><i class="${cls}" style="width:${pct.toFixed(1)}%"></i></div>
    <small>${esc(text)}${note ? ` · ${esc(note)}` : ''}</small></div>`;
}
async function loadUsage(box) {
  if (!box) return;
  injectStyle('usage-css', `
.u-row{display:grid;gap:3px;margin:8px 0 10px}
.u-top{display:flex;justify-content:space-between;font-size:13.5px}
.u-top b{font-variant-numeric:tabular-nums}
.u-top b.ok{color:var(--jade)}.u-top b.warn{color:var(--warn)}.u-top b.bad{color:var(--danger-ink)}
.u-bar{height:8px;border-radius:4px;background:var(--rule);overflow:hidden}
.u-bar i{display:block;height:100%;border-radius:4px}
.u-bar i.ok{background:var(--jade)}.u-bar i.warn{background:var(--warn)}.u-bar i.bad{background:var(--danger-ink)}
.u-row small{font-size:12px;color:var(--ink-3)}
.u-days{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px;font-variant-numeric:tabular-nums}
.u-days th,.u-days td{padding:3px 4px;text-align:right;border-bottom:1px solid var(--rule)}
.u-days th:first-child,.u-days td:first-child{text-align:left}
.u-days td.bad{color:var(--danger-ink);font-weight:700}`);
  let u;
  try {
    u = await api('/usage');
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const F = u.free;
  const d1 = (u.d1 || []).find((x) => x.date === u.day) || { read: 0, write: 0 };
  const wk = (u.workers || []).find((x) => x.date === u.day) || { requests: 0, scripts: {} };
  const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  let html = '<h4 style="margin:4px 0">오늘 (한국 오전 9시부터, 매일 9시에 다시 0)</h4>';
  if (u.d1) {
    html += usageBar('D1 쓰기', d1.write, F.d1Write, `${nfmt(d1.write)} / ${nfmt(F.d1Write)}줄`, '넘으면 저장이 멈춰요');
    html += usageBar('D1 읽기', d1.read, F.d1Read, `${nfmt(d1.read)} / ${nfmt(F.d1Read)}줄`, '넘으면 앱이 안 열려요');
  }
  if (u.workers)
    html += usageBar('Worker 요청', wk.requests, F.workerReq, `${nfmt(wk.requests)} / ${nfmt(F.workerReq)}번`, Object.entries(wk.scripts || {}).map(([k, v]) => `${k.replace(/^(life|family)-log-/, '')} ${nfmt(v)}`).join(', '));
  html += '<h4 style="margin:12px 0 4px">이번 달·전체</h4>';
  if (u.r2) {
    html += usageBar('R2 쓰기 작업 (Class A)', u.r2.classA, F.r2A, `${nfmt(u.r2.classA)} / ${nfmt(F.r2A)}번 (${u.r2.month})`);
    html += usageBar('R2 읽기 작업 (Class B)', u.r2.classB, F.r2B, `${nfmt(u.r2.classB)} / ${nfmt(F.r2B)}번 (${u.r2.month})`);
  }
  if (u.r2Bytes != null) html += usageBar('R2 저장 용량 (사진·화면 파일)', u.r2Bytes, F.r2GB * 1e9, `${bytesText(u.r2Bytes)} / ${F.r2GB}GB`);
  if (u.d1SizeBytes != null) html += usageBar('D1 데이터베이스 크기', u.d1SizeBytes, F.d1SizeMB * 1e6, `${bytesText(u.d1SizeBytes)} / ${F.d1SizeMB}MB`);
  if (u.apis && u.apis.apis) {
    html += '<h4 style="margin:12px 0 4px">바깥 API (우리 앱이 스스로 멈추는 한도)</h4>';
    for (const [k, a] of Object.entries(u.apis.apis)) html += usageBar(a.name, a.used, a.limit, `${nfmt(a.used)} / ${nfmt(a.limit)}번 (${k === 'vision' ? '이번 달' : '오늘'})`);
  }
  if (u.d1 && u.d1.length) {
    html += `<h4 style="margin:12px 0 4px">최근 7일 D1</h4><table class="u-days"><thead><tr><th>날짜</th><th>쓰기</th><th>읽기</th>${u.workers ? '<th>요청</th>' : ''}</tr></thead><tbody>${u.d1
      .map((x) => {
        const w = (u.workers || []).find((y) => y.date === x.date);
        return `<tr><td>${md(x.date)}</td><td class="${x.write >= F.d1Write ? 'bad' : ''}">${nfmt(x.write)}</td><td class="${x.read >= F.d1Read ? 'bad' : ''}">${nfmt(x.read)}</td>${u.workers ? `<td>${w ? nfmt(w.requests) : '-'}</td>` : ''}</tr>`;
      })
      .join('')}</tbody></table>`;
  }
  if (u.errors && u.errors.length) {
    const perm = u.errors.some((e) => /auth|permission|not authorized|access/i.test(e));
    html += `<p class="hint" style="color:var(--warn)">${perm ? 'Cloudflare 토큰(CF_API_TOKEN)에 <b>Account Analytics 읽기</b> 권한을 더해 주세요. ' : ''}일부를 못 읽었어요: ${esc(u.errors.join(' · '))}</p>`;
  }
  html += '<p class="hint">Cloudflare 집계는 몇 분 늦게 반영돼요. 날짜는 UTC 기준이에요.</p>';
  box.innerHTML = html;
}

// ---------- 관리자: 문제 알림 (가족 휴대폰 자료 끊김, 화면·서버 오류) ----------
const agoText = (t, now) => {
  if (!t) return '받은 적 없음';
  const m = Math.round((now - t) / 60);
  return m < 60 ? `${m}분 전` : m < 48 * 60 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};
async function loadAlerts(box) {
  if (!box) return;
  let a;
  try {
    a = await api('/alerts');
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const dev = a.devices.length
    ? `<ul class="alert-list">${a.devices
        .map(
          (d) => `<li><b>${esc(d.emoji || '')} ${esc(d.name)}</b>
            <span class="${d.loc_bad ? 'bad' : 'ok'}">📍 동선 ${esc(agoText(d.loc, a.now))}</span>
            <span class="${d.health_bad ? 'bad' : 'ok'}">❤️ 헬스 ${esc(agoText(d.health, a.now))}</span></li>`
        )
        .join('')}</ul><p class="hint">동선은 36시간, 헬스는 12시간 넘게 안 들어오면 빨간색이에요. 그 사람 폰의 OwnTracks·HC Webhook 배터리 '제한 없음'과 로그를 확인해 주세요.</p>`
    : '<p class="hint">휴대폰을 연결한 가족이 아직 없어요.</p>';
  const when = (t) => new Date(t * 1000).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const errs = a.errors.length
    ? `<ul class="alert-list errs">${a.errors
        .slice(0, 30)
        .map(
          (e) => `<li class="${e.seen ? 'seen' : ''}"><details><summary><b>${esc(e.name || '?')}</b> · ${esc(when(e.at))} · ${esc(e.kind)}<br><span>${esc(e.msg)}</span></summary>
            <small>${esc(e.page)}<br>${esc(e.detail)}<br>${esc(e.ua)}</small></details></li>`
        )
        .join('')}</ul>${a.unseen ? '<button type="button" class="btn" data-act="alerts-seen">모두 확인했어요</button>' : ''}`
    : '<p class="hint">최근 오류가 없어요 👍</p>';
  box.innerHTML = `<h4 style="margin:4px 0">휴대폰 자료</h4>${dev}<h4 style="margin:12px 0 4px">오류 (최근 60일${a.unseen ? `, 새로 ${a.unseen}건` : ''})</h4>${errs}`;
  const btn = $('[data-act="alerts-seen"]', box);
  if (btn)
    btn.onclick = async () => {
      try {
        await busy(btn, () => api('/alerts/seen', send('POST', {})));
        store.alerts = Math.max(0, (store.alerts || 0) - a.unseen);
        const dot = $('.gear-btn .alert-dot');
        if (dot) store.alerts ? (dot.textContent = store.alerts) : dot.remove();
        loadAlerts(box);
      } catch (err) {
        toast(err.message);
      }
    };
}

// ───────── 범용판 서버 업데이트: 바뀐 점 · 업데이트 · 자동 업데이트 ─────────
const updDay = (ms) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
function changesHtml(list) {
  return (list || [])
    .map(
      (r) =>
        `<div class="upd-rel"><div class="upd-rel-h"><b>${esc(r.v)}</b>${r.at ? ` <small>${esc(updDay(r.at))} 나옴</small>` : ''}</div>${r.title ? `<div class="upd-title">${esc(r.title)}</div>` : ''}${
          r.items && r.items.length ? `<ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''
        }</div>`
    )
    .join('');
}
injectStyle(
  'upd-css',
  `.upd-rel{margin:8px 0;padding:8px 10px;border-radius:10px;background:var(--paper);color:var(--ink)}.upd-rel-h small{color:var(--ink-3)}.upd-title{font-weight:600;margin:2px 0}.upd-rel ul{margin:4px 0 0;padding-left:18px}.upd-rel li{margin:2px 0;line-height:1.45}.upd-wait{margin-top:8px}.upd-wait details{margin-top:4px}.upd-sheet .upd-rel{background:var(--rule)}`
);
// 받은 버전 보관본으로 올려요 (화면이 안 뜨면 감시 스크립트가 되돌려요)
async function runServerUpdate(v, btn, box, note, { ask = true } = {}) {
  if (ask) {
    const s = openSheet({ title: `새 서버 ${v.latest}`, className: 'upd-sheet', body: `<p>지금 ${esc(v.current)} → <b>${esc(v.latest)}</b></p>${changesHtml(v.changes)}<p class="hint">기록(데이터)은 그대로예요. 업데이트 뒤 화면이 제대로 안 뜨면 저절로 바로 전 버전으로 돌아가요.</p><div class="btn-row"><button type="button" class="btn" data-u="no">나중에</button><button type="button" class="btn primary" data-u="go">업데이트</button></div>` });
    const go = await new Promise((res) => {
      s.body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-u]');
        if (!b) return;
        res(b.dataset.u === 'go');
        closeSheet(s);
      });
    });
    if (!go) return false;
  }
  if (note) note.textContent = '받는 중…';
  const res = await fetch(`/api/update/zip?v=${encodeURIComponent(v.latest)}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`받지 못했어요 (HTTP ${res.status})`);
  const file = new File([await res.blob()], 'server.zip', { type: 'application/zip' });
  await zipUpdate(btn || document.createElement('button'), box, file);
  return true;
}
// 관리자가 앱을 열면: 사흘 지난 새 서버가 있으면 아래에 띠 (자동 업데이트를 켰으면 띠 없이 바로 올려요)
export async function serverUpdateBanner() {
  try {
    if (!store.me || !store.me.admin) return;
    if (sessionStorage.getItem('updChecked')) return;
    sessionStorage.setItem('updChecked', '1');
    const v = await api('/update/check');
    if (!v || v.personal || !v.latest || !v.ready) return;
    if (v.auto) {
      const tried = storageGet('updAutoTried', {});
      if (tried[v.latest]) return;
      tried[v.latest] = Date.now();
      storageSet('updAutoTried', tried);
      toast(`🆕 새 서버 ${v.latest}로 자동 업데이트해요. 잠시 뒤 저절로 새로고침돼요.`, { ms: 6000 });
      return runServerUpdate(v, null, null, null, { ask: false });
    }
    if (storageGet('updLater', '') === v.latest) return;
    if (document.querySelector('[data-updbar]')) return;
    const bar = document.createElement('div');
    bar.dataset.updbar = '1';
    bar.style.cssText = 'position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:8999;background:#2b4a8c;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:14px;display:flex;gap:8px;align-items:center';
    const first = v.changes && v.changes[0];
    bar.innerHTML = `<span style="flex:1">🆕 새 서버 <b>${esc(v.latest)}</b>이 있어요${first && first.title ? `<br><small style="opacity:.85">${esc(first.title.slice(0, 60))}</small>` : ''}</span><button type="button" data-u="go" style="border:0;border-radius:10px;background:#fff;color:#2b4a8c;font-weight:800;padding:8px 12px;white-space:nowrap">바뀐 점·업데이트</button><button type="button" data-u="later" aria-label="나중에" style="border:0;background:none;color:#fff;font-size:18px;padding:4px 6px">✕</button>`;
    document.body.appendChild(bar);
    bar.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-u]');
      if (!b) return;
      if (b.dataset.u === 'later') {
        storageSet('updLater', v.latest);
        bar.remove();
        return;
      }
      bar.remove();
      try {
        await runServerUpdate(v, null, null, null);
      } catch (err) {
        toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
      }
    });
  } catch {}
}
