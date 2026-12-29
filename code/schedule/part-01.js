// schedule.js — 조각 1 (읽기용으로 편 사본. 원본: server/schedule.js)
// 이 조각의 이름들: isBankRow, bankKind, EMOJIS, emojiRecHtml, loginLabel, MEMBER_EMOJIS, MEMBER_COLORS, REPEAT_LABEL, DDAY_DAYS, CAL_ICON, S, loginSpan, mount, onPanelClick, moveMonth, gotoDate, refresh, normalizeEvent, indexData, expandEvent, openMonthEvents, buildOcc, nthLabel, eventColor, renderHead, cellWon, renderGrid, CELL_NAMES, cellHoliday, markSel, rangeStart, rangeBar, fmtMD, rangeLo, rangeHi, rangeDays, rangePick, rangeEnd, rangeMenu, rangeDelete, renderStrip, FOLD, MORE, simplifySettings, foldSettings, renderSums, renderDday, rangeText

// 나의 기록장 — 탭1 일정/가계부 (schedule.js)
// 달력(공휴일·음력·일정·사진·지출/수입) · 요약 3칸 · D-DAY · 날짜를 누르면 장소/가계부 기록 · 설정
import { trackBase } from "./config.js";
import {
  $,
  $$,
  esc,
  uid,
  pad2,
  won,
  compactWon,
  injectStyle,
  api,
  send,
  WEEK,
  parseYmd,
  addDays,
  weekday,
  todayStr,
  daysBetween,
  daysInMonth,
  isLeapYear,
  fmtDay,
  fmtMDW,
  ddayText,
  toLunar,
  toSolar,
  toSolarLoose,
  lunarLabel,
  holidaysForYear,
  store,
  can,
  loadBootstrap,
  uploadPlan,
  memberById,
  whoLabel,
  whoPicker,
  whoBadges,
  ICON,
  toast,
  openSheet,
  closeSheet,
  confirmSheet,
  busy,
  openViewer,
  compressImage,
  onDataChanged,
  dataChanged,
  storageGet,
  storageSet,
  chooseSheet,
  APP_VERSION,
  onResume,
  takeResumed,
  feat,
  hiddenTabs,
  TAB_NAMES,
} from "./core.js";
import {
  openMoneyForm,
  openLedgerList,
  deleteEntry,
  rowHtml,
  cardPeriod,
  isCardSettle,
  sumOf,
  signedWon,
  renderAccountsSection,
} from "./ledger.js";
// 가계부 요약(왼쪽): 통장(새마을금고 등) 내역만. 신용카드로 쓴 건 카드값이 통장에서 빠져나갈 때 '카드' 분류로 한 번만 세요.
const isBankRow = (x) => !isCardSettle(x);
const bankKind = (x) => (x.category === "카드" ? "카드" : "계좌");
import { openPlaceForm, openPlaceList, openPlaceDetail, deleteVisit, placeRowHtml } from "./places.js";
import { mountMap } from "./map.js";
import { mountWeather } from "./weather.js";
import { suggestEmoji, suggestEmojis, EMOJI_CHOICES, EMOJI_GROUPS } from "./emoji.js";
import { openPaste } from "./paste.js";
import { mountRecord } from "./record.js";

const EMOJIS = EMOJI_CHOICES;
// 제목에 어울리는 이모지 후보 줄 (없음 버튼 포함)
const emojiRecHtml = (title) =>
  `<button type="button" class="emoji-btn none" data-emoji="" aria-label="없음">없음</button>${(suggestEmojis(title, 7).length ? suggestEmojis(title, 7) : ["📌"]).map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}" aria-label="${x}">${x}</button>`).join("")}`;
// QR 로그인 구성원은 내부용 주소(@member.local)를 가져요. 화면에는 진짜 이메일만 보여 줘요.
const loginLabel = (m) => (m && m.email && !/@member\.local$/i.test(m.email) ? m.email : "");
const MEMBER_EMOJIS = ["👨", "👩", "🐻", "🐰", "🐥", "🦊", "🐼", "🐯", "🐨", "🐸", "🙂", "😎", "👵", "👴"];
const MEMBER_COLORS = ["#2f8fbf", "#3f9d4b", "#7c5ce0", "#d9822b", "#d6457a", "#b0563f", "#6b7280", "#c2a100"];
const REPEAT_LABEL = { none: "반복 안 함", weekly: "매주", monthly: "매월", yearly: "매년" };
const DDAY_DAYS = 30;
const CAL_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/></svg>';

const S = {
  panel: null,
  y: 0,
  m: 0,
  from: "",
  to: "",
  card: { from: "", to: "" },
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
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const h = se.iat ? Math.round((se.exp - se.iat) / 3600) : null;
  return esc(
    `${se.iat ? f(se.iat) + " ~ " : ""}${f(se.exp)}까지${h ? ` (${h >= 48 ? Math.round(h / 24) + "일" : h + "시간"})` : ""}`,
  );
}

export async function mount(panel) {
  injectStyle("schedule-css", CSS);
  S.panel = panel;
  const t = parseYmd(todayStr());
  S.y = t.getFullYear();
  S.m = t.getMonth() + 1;
  // 잠깐 다른 앱에 갔다 와서 새로 불렸으면 보던 달·날짜로
  const back = takeResumed("sch");
  if (back && back.y && back.m) {
    S.y = back.y;
    S.m = back.m;
  }
  onResume("sch", () => ({ y: S.y, m: S.m, day: S.day ? S.day.date : null }));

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
            ${can("edit") ? '<button type="button" class="icon-btn emo" data-act="paste" aria-label="붙여넣기" title="붙여넣기">📋</button>' : ""}
            ${can("ledger") ? '<button type="button" class="icon-btn emo" data-act="lstats" aria-label="가계부 분석" title="가계부 분석">📊</button><button type="button" class="icon-btn emo" data-act="carlog" aria-label="차계부" title="차계부">🚗</button>' : ""}
            ${can("edit") ? `<button type="button" class="icon-btn" data-act="snap" aria-label="사진 찍고 장소 기록">${ICON.camera}</button><input type="file" name="snapv" accept="video/*" capture="environment" hidden>` : ""}
            <button type="button" class="icon-btn gear-btn" data-act="settings" aria-label="설정">${ICON.gear}${store.me.admin && store.alerts ? `<span class="alert-dot" title="문제 알림">${store.alerts > 9 ? "9+" : store.alerts}</span>` : ""}</button>
          </div>
        </header>
        <div class="cal-week" aria-hidden="true">${WEEK.map((w, i) => `<span class="${i === 0 ? "red" : i === 6 ? "blue" : ""}">${w}</span>`).join("")}</div>
        <div class="cal-grid" aria-label="달력"></div>
        <p class="cal-legend" aria-hidden="true"><span class="lg-cam">${ICON.camera}사진·영상</span>${can("ledger") ? '<span class="lg-out">지출</span><span class="lg-in">수입</span><span>(만원)</span>' : ""}</p>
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

  mountWeather($("#weather-card", panel)).catch((err) => console.error(err));
  mountMap($("#map-card", panel)).catch((err) => console.error(err));
  mountRecord($("#record-card", panel)).catch((err) => console.error(err)); // 수면·근무 기록 (동선 권한)

  const grid = $(".cal-grid", panel);
  const picker = $(".cal-picker", panel);

  panel.addEventListener("click", onPanelClick);
  picker.addEventListener("change", () => {
    const [y, m] = picker.value.split("-").map(Number);
    if (y && m) {
      S.y = y;
      S.m = m;
      refresh();
    }
  });

  grid.addEventListener("click", (e) => {
    if (Date.now() - S.swipedAt < 300) return; // 밀기 직후 잘못 눌림 방지
    if (S.lpSkip) return void (S.lpSkip = false); // 길게 누른 손을 뗄 때의 클릭 한 번은 무시
    const cell = e.target.closest(".day");
    if (!cell) return;
    if (S.range) return rangePick(cell.dataset.date);
    openDay(cell.dataset.date);
  });
  // 날짜를 길게 누르면: 여러 날 고르기 시작
  let lpT = null,
    lp0 = null;
  grid.addEventListener("pointerdown", (e) => {
    const cell = e.target.closest(".day");
    if (!cell || !can("edit")) return;
    lp0 = { x: e.clientX, y: e.clientY };
    clearTimeout(lpT);
    lpT = setTimeout(() => {
      S.lpSkip = true;
      if (navigator.vibrate) navigator.vibrate(15);
      rangeStart(cell.dataset.date);
    }, 550);
  });
  grid.addEventListener("pointermove", (e) => {
    if (lpT && lp0 && Math.hypot(e.clientX - lp0.x, e.clientY - lp0.y) > 10) clearTimeout(lpT);
  });
  for (const k of ["pointerup", "pointercancel", "pointerleave"]) grid.addEventListener(k, () => clearTimeout(lpT));
  grid.addEventListener("pointerup", () => S.lpSkip && setTimeout(() => (S.lpSkip = false), 80));
  grid.addEventListener("contextmenu", (e) => e.preventDefault());

  // 좌우로 밀어서 달 넘기기
  let sx = 0;
  let sy = 0;
  let st = 0;
  grid.addEventListener(
    "touchstart",
    (e) => {
      const t0 = e.touches[0];
      sx = t0.clientX;
      sy = t0.clientY;
      st = Date.now();
    },
    { passive: true },
  );
  grid.addEventListener(
    "touchend",
    (e) => {
      const t1 = e.changedTouches[0];
      const dx = t1.clientX - sx;
      const dy = t1.clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 800) {
        S.swipedAt = Date.now();
        moveMonth(dx < 0 ? 1 : -1);
      }
    },
    { passive: true },
  );

  // 가계부·장소를 저장/삭제하면 다시 그립니다.
  onDataChanged((what) => refresh({ events: what === "events" || what === "all" }));

  await refresh({ events: true });
  if (back && back.day) openDay(back.day);
  const draft = takeResumed("draft");
  if (draft && draft.kind === "money" && can("ledger"))
    import("./ledger.js").then((m) => m.openMoneyForm({ ...(draft.opts || {}), draft })).catch(() => {});
}

async function onPanelClick(e) {
  const t = e.target;
  const nav = t.closest("[data-nav]");
  if (nav) {
    if (nav.dataset.nav === "today") {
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
    chooseSheet(
      "무엇을 찍을까요?",
      [
        { key: "photos", label: "📷 사진 여러 장 찍기", primary: true },
        { key: "video", label: "🎬 동영상 찍기" },
      ],
      { title: "찍어서 장소 기록" },
    ).then(async (k) => {
      if (k === "photos") {
        const { openMultiCamera } = await import("./camera.js");
        const files = await openMultiCamera();
        if (files && files.length) openPlaceForm({ date: todayStr(), files, camera: true });
        return;
      }
      if (k === "video") {
        const inp = $('[name="snapv"]', S.panel);
        inp.onchange = () => {
          const files = Array.from(inp.files || []);
          inp.value = "";
          if (files.length) openPlaceForm({ date: todayStr(), files, camera: true });
        };
        inp.click();
      }
    });
    return;
  }
  if (t.closest('[data-act="lstats"]'))
    return import("./ledgerstats.js").then((m) => m.openLedgerStats()).catch((err) => toast(err.message));
  if (t.closest('[data-act="card-export"]'))
    return import("./cardimport.js")
      .then((m) => m.openCardExport({ from: S.card.from, to: S.card.to }))
      .catch((err) => toast(err.message));
  if (t.closest('[data-act="carlog"]'))
    return import("./carlog.js").then((m) => m.openCarLog()).catch((err) => toast(err.message));
  const ms = t.closest(".ms-item");
  if (ms) {
    const v = (S.visits || []).find((x) => x.id === ms.dataset.popen);
    if (v) openPlaceDetail(v);
    return;
  }
  if (t.closest('[data-act="settings"]')) return openSettings();
  if (t.closest('[data-act="search"]')) return openSearch();
  if (t.closest('[data-act="kidsnote"]')) {
    // 열면 '새 글' 표시를 지워요
    storageSet("knSeen", Math.floor(Date.now() / 1000));
    if (S.kn) S.kn.isNew = false;
    renderSums();
    return import("./kidsnote.js")
      .then((m) =>
        m.openKidsnote({
          onClose: () => {
            S.knAsked = false;
            renderSums();
          },
        }),
      )
      .catch((err) => toast(err.message));
  }
  if (t.closest('[data-act="month-events"]')) return openMonthEvents();
  if (t.closest('[data-act="budget"]')) return openBudget();
  if (t.closest(".cal-title")) {
    const picker = $(".cal-picker", S.panel);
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
  const sum = t.closest("[data-sum]");
  if (sum) {
    const kind = sum.dataset.kind;
    const ym = `${S.y}-${pad2(S.m)}`;
    const monthFrom = `${ym}-01`;
    const monthTo = `${ym}-${pad2(daysInMonth(S.y, S.m))}`;
    const label = { expense: "지출", income: "입금", all: "합계" }[kind];
    if (sum.dataset.sum === "month")
      return openLedgerList({
        title: `${S.m}월 통장 ${label}`,
        from: monthFrom,
        to: monthTo,
        kind,
        note: "신용카드 사용분 제외 (카드값은 '카드' 분류로)",
        pick: isBankRow,
        inLabel: "입금",
        outSplit: bankKind,
      });
    if (sum.dataset.sum === "samsung" && kind === "settle") {
      return openLedgerList({
        title: `${S.m}월 정산`,
        from: monthFrom,
        to: monthTo,
        kind: "income",
        note: "분류가 '정산'인 수입(회사 카드비 정산 등)",
        pick: (x) => x.category === "정산",
      });
    }
    if (sum.dataset.sum === "samsung") {
      const split = new Set(store.accounts.filter((a) => a.split).map((a) => a.name));
      const name = { company: "회사 지출", personal: "개인 지출", all: "지출 (개인·회사)", net: "회사 지출" }[kind];
      return openLedgerList({
        title: `${S.m}월 정산 삼성카드 ${name}`,
        from: S.card.from,
        to: S.card.to,
        kind: "expense",
        outSplit: (x) => (x.scope === "company" ? "회사" : "개인"),
        note: `삼성카드(${[...split].join("·") || "개인/회사 나누는 카드 없음"}) ${name}`,
        // 카드에는 수입이 없어요: 가운데 칸은 '정산' = 같은 기간에 들어온 정산(분류 '정산', 회사 카드비 등) + 이 카드의 취소·환불
        inLabel: "정산",
        pick: (x) =>
          x.type === "income"
            ? x.category === "정산" || split.has(x.account)
            : split.has(x.account) &&
              (kind === "company" || kind === "net"
                ? x.scope === "company"
                : kind === "personal"
                  ? x.scope !== "company"
                  : true),
      });
    }
    if (sum.dataset.sum === "place") return openPlaceList({ title: `${S.m}월 장소`, from: monthFrom, to: monthTo });
  }
  // D-DAY
  const ed = t.closest("[data-ev-edit]");
  if (ed) {
    const ev = (S.events || []).find((x) => x.id === ed.dataset.evEdit);
    if (ev) openEventForm(ed.dataset.date, ev);
    return;
  }
  const del = t.closest("[data-ev-del]");
  if (del) {
    const ev = (S.events || []).find((x) => x.id === del.dataset.evDel);
    if (ev) deleteEvent(ev);
    return;
  }
  const up = t.closest(".dd-open");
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
  const ledgerTo = S.card.to > to ? S.card.to : to;
  const status = $(".cal-status", S.panel);
  try {
    const [evs, visits, ledger] = await Promise.all([
      events || !S.events ? api("/events") : Promise.resolve(S.events),
      api(`/visits?from=${from}&to=${to}`),
      can("ledger") ? api(`/ledger?from=${ledgerFrom}&to=${ledgerTo}`) : Promise.resolve([]), // 권한이 없으면 아예 요청하지 않음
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
  return {
    ...ev,
    memberIds: ev.members
      ? String(ev.members)
          .split(",")
          .filter((id) => id && memberById(id))
      : [],
  };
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
    if (x.type === "income") b.in += x.amount;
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

  if (ev.cal === "lunar") {
    const [ly, lm, ld] = ev.date.split("-").map(Number);
    if (ev.repeat_rule === "yearly") {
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
  const [sy, sm, sd] = start.split("-").map(Number);
  if (ev.repeat_rule === "yearly") {
    for (let y = Math.max(sy, fromY); y <= toY; y++) {
      const day = sm === 2 && sd === 29 && !isLeapYear(y) ? 28 : sd;
      const s = `${y}-${pad2(sm)}-${pad2(day)}`;
      if (s >= from && s <= to && s >= start) push(s, y - sy);
    }
  } else if (ev.repeat_rule === "monthly") {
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
  } else if (ev.repeat_rule === "weekly") {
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
      if (!items.length) return "";
      return `<li><button type="button" class="row" data-day="${d}"><span class="row-main"><b>${Number(d.slice(8))}일 (${WEEK[weekday(d)]})</b><small>${items.map((o) => `${esc(o.ev.emoji || "")} ${esc(o.ev.title)}${o.ev.time ? ` ${esc(o.ev.time)}` : ""}`).join(" · ")}</small></span></button></li>`;
    })
    .join("");
  const sheet = openSheet({
    title: `${S.m}월 일정`,
    body: `<ul class="list">${rows || '<li class="hint" style="padding:16px 4px">이번 달 일정이 없어요.</li>'}</ul>`,
  });
  sheet.body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-day]");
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
  for (const list of map.values())
    list.sort((a, b) => (a.ev.time || "").localeCompare(b.ev.time || "") || a.ev.title.localeCompare(b.ev.title));
  return map;
}

function nthLabel(ev, nth) {
  if (!nth || nth < 1) return "";
  if (Number(String(ev.date).slice(0, 4)) <= 1900) return ""; // 태어난 해를 모르는 날(1900년으로 넣음)은 몇 번째인지 안 보여요
  if (/생일|생신/.test(ev.title)) return `${nth}번째 ${ev.title.includes("생신") ? "생신" : "생일"}`;
  if (/제사|기일|추모/.test(ev.title)) return `${nth}주기`;
  return `${nth}주년`;
}

function eventColor(ev) {
  const m = ev.memberIds.length ? memberById(ev.memberIds[0]) : null;
  return m ? m.color : "var(--ink-3)";
}

/* ================= 달력 그리기 ================= */
function renderHead() {
  $(".cal-year", S.panel).textContent = S.y;
  $(".cal-month-num", S.panel).textContent = S.m;
  $(".cal-title", S.panel).setAttribute("aria-label", `${S.y}년 ${S.m}월, 다른 달 고르기`);
}

// 달력 칸 금액: 넓은 화면은 999,000까지 그대로, 좁은 화면(접은 폰)은 10만 이상을 '27.8만'처럼 줄입니다.
// 달력 칸 금액: 만원 단위 숫자만 (예: 125,000 → 12.5, 44,208,675 → 4,421)
const cellWon = (n) => {
  const m = n / 10000;
  return m < 10 ? String(Math.max(0.1, Math.round(m * 10) / 10)) : Math.round(m).toLocaleString("ko-KR");
};

function renderGrid() {
  const grid = $(".cal-grid", S.panel);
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
      "day",
      d.slice(0, 7) === ym ? "" : "out",
      media || visits.length ? "has-mark" : "",
      isRed ? "red" : w === 6 ? "blue" : "",
      d === today ? "today" : "",
      d === S.sel ? "sel" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const lunarKey = lunar && (lunar.day === 1 || lunar.day === 15);
    const lunarText = lunar ? `${lunar.leap ? "윤" : ""}${lunar.month}.${lunar.day}` : "";

    const label = [
      fmtDay(d),
      hol.join(", "),
      occ.map((o) => o.ev.title).join(", "),
      visits.length ? `장소 ${visits.length}곳` : "",
      media ? `사진·영상 ${media}개` : "",
      money && money.out ? `지출 ${won(money.out)}원` : "",
      money && money.in ? `수입 ${won(money.in)}원` : "",
    ]
      .filter(Boolean)
      .join(", ");

    const evHtml = occ
      .slice(0, 3)
      .map(
        (o) =>
          `<span class="ev" style="--mc:${eventColor(o.ev)}">${o.ev.emoji ? `<i>${esc(o.ev.emoji)}</i>` : ""}<b>${esc(o.ev.title)}</b></span>`,
      )
      .join("");
    const more = occ.length > 3 ? `<span class="ev-more">+${occ.length - 3}</span>` : "";
    // 맨 위: 장소 몇 곳 · 사진·영상 몇 개
    const mark =
      visits.length || media
        ? `<span class="d-marks">${visits.length ? `<span class="d-pin" title="장소 ${visits.length}곳">${ICON.pin}<b>${visits.length}</b></span>` : ""}${media ? `<span class="d-cam" title="사진·영상 ${media}개">${ICON.camera}<b>${media}</b></span>` : ""}</span>`
        : "";

    html.push(`<button type="button" class="${cls}" data-date="${d}" aria-label="${esc(label)}">
      <span class="d-top"><span class="d-num">${Number(d.slice(8))}</span>${lunarText && (!mark || lunarKey) ? `<span class="d-lunar${lunarKey ? " key" : ""}">${lunarText}</span>` : ""}${mark}</span>
      ${hol.length ? `<span class="d-hol">${esc(cellHoliday(hol))}</span>` : ""}
      ${occ.length ? `<span class="d-evs">${evHtml}${more}</span>` : ""}
      ${money && (money.out || money.in) ? `<span class="d-money num"><span class="m-out">${money.out ? cellWon(money.out) : ""}</span><span class="m-in">${money.in ? cellWon(money.in) : ""}</span></span>` : ""}
    </button>`);
  }
  grid.innerHTML = html.join("");
  if (S.range) markSel();
}

// 좁은 달력 칸에서 두 줄로 자연스럽게 나뉘도록 띄어쓰기를 넣은 이름
const CELL_NAMES = {
  대체공휴일: "대체 공휴일",
  임시공휴일: "임시 공휴일",
  부처님오신날: "부처님 오신 날",
  국회의원선거: "국회의원 선거",
  대통령선거: "대통령 선거",
  "설날 연휴": "설 연휴",
};
const cellHoliday = (names) => names.map((n) => CELL_NAMES[n] || n).join(", ");

function markSel() {
  const r = S.range;
  $$(".day", S.panel).forEach((c) => {
    const d = c.dataset.date;
    c.classList.toggle("sel", !r && d === S.sel);
    c.classList.toggle(
      "rsel",
      !!r && (d === r.a || (r.b && d >= (r.a < r.b ? r.a : r.b) && d <= (r.a < r.b ? r.b : r.a))),
    );
  });
}

/* ================= 여러 날 고르기 (일정 한꺼번에 넣기·지우기) ================= */
function rangeStart(date) {
  S.range = { a: date, b: null };
  let bar = $(".range-bar", S.panel);
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "range-bar";
    S.panel.appendChild(bar);
    bar.addEventListener("click", (e) => {
      if (e.target.closest('[data-rg="cancel"]')) rangeEnd();
      if (e.target.closest('[data-rg="go"]')) rangeMenu();
    });
  }
  rangeBar();
  markSel();
}
function rangeBar() {
  const bar = $(".range-bar", S.panel);
  if (!bar || !S.range) return;
  const r = S.range;
  bar.hidden = false;
  bar.innerHTML = `<span>${r.b ? `${fmtMD(rangeLo())} ~ ${fmtMD(rangeHi())} (${rangeDays().length}일)` : `시작 ${fmtMD(r.a)} · 끝 날짜를 누르세요`}</span>
    ${r.b ? '<button type="button" class="btn sm primary" data-rg="go">이 기간으로…</button>' : ""}<button type="button" class="btn sm" data-rg="cancel">취소</button>`;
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
  const bar = $(".range-bar", S.panel);
  if (bar) bar.hidden = true;
  markSel();
}
async function rangeMenu() {
  const days = rangeDays();
  const lo = days[0],
    hi = days[days.length - 1];
  const how = await chooseSheet(`${fmtMD(lo)} ~ ${fmtMD(hi)} · ${days.length}일`, [
    { key: "long", label: `➕ 하나로 이어진 일정 (${fmtMD(lo)}~${fmtMD(hi)})`, primary: true },
    { key: "daily", label: `➕ 매일 같은 일정 ${days.length}개` },
    { key: "del", label: "🗑 이 기간 일정 지우기" },
  ]);
  if (!how) return;
  // 고르는 창이 닫히는 동안 잠깐 기다렸다가 다음 창을 열어요
  await new Promise((r) => setTimeout(r, 260));
  if (how === "long") {
    rangeEnd();
    return openEventForm(lo, null, { endDate: hi });
  }
  if (how === "daily") {
    rangeEnd();
    return openEventForm(lo, null, { daily: days });
  }
  return rangeDelete(lo, hi);
}
async function rangeDelete(lo, hi) {
  // 이 기간에 걸친 일정 (반복 일정·공휴일·여행은 빼요: 반복 일정은 하나씩 열어서 지워요)
  const list = (S.events || []).filter(
    (ev) =>
      ev.repeat_rule === "none" &&
      ev.cal === "solar" &&
      !String(ev.id).startsWith("plan-") &&
      ev.date <= hi &&
      (ev.end_date || ev.date) >= lo,
  );
  const rep = (S.events || []).filter((ev) => ev.repeat_rule !== "none").length;
  if (!list.length) {
    toast("이 기간에 지울 수 있는 일정이 없어요 (반복 일정은 하나씩 열어서 지워요)");
    return rangeEnd();
  }
  const body = document.createElement("div");
  body.innerHTML = `<p class="hint">지울 일정을 고르세요. 반복 일정은 여기서 빠져요.</p>
    <ul class="rg-list">${list.map((ev) => `<li><label><input type="checkbox" data-id="${esc(ev.id)}" checked> <span>${esc(ev.emoji || "")} <b>${esc(ev.title)}</b> <small>${ev.end_date && ev.end_date !== ev.date ? `${fmtMD(ev.date)}~${fmtMD(ev.end_date)}` : fmtMD(ev.date)}</small></span></label></li>`).join("")}</ul>
    <div class="row-act"><button type="button" class="btn danger" data-go>고른 일정 지우기</button></div>`;
  const sheet = openSheet({ title: `${fmtMD(lo)} ~ ${fmtMD(hi)} 일정 지우기`, body, onClose: rangeEnd });
  const go = $("[data-go]", body);
  const count = () => {
    const n = $$("input:checked", body).length;
    go.textContent = n ? `고른 일정 ${n}개 지우기` : "고른 일정이 없어요";
    go.disabled = !n;
  };
  body.addEventListener("change", count);
  count();
  go.addEventListener("click", () =>
    busy(go, async () => {
      const ids = $$("input:checked", body).map((c) => c.dataset.id);
      let n = 0;
      for (const id of ids) {
        try {
          await api(`/events/${encodeURIComponent(id)}`, { method: "DELETE" });
          n++;
        } catch {}
      }
      closeSheet(sheet);
      toast(`${n}개를 지웠어요`);
      dataChanged("events");
    }),
  );
  void rep;
}

/* ================= 달력 아래 사진·영상 띠 ================= */
// 이번 달 장소 기록의 사진·영상을 작은 썸네일로 가로로 넘겨 봐요. 누르면 그 장소 기록이 열려요.
function renderStrip() {
  const box = $(".media-strip", S.panel);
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
      ({
        v,
        m,
      }) => `<button type="button" class="ms-item${m.kind === "video" ? " video" : ""}" data-popen="${esc(v.id)}" title="${esc(v.name)}">
        ${m.thumb ? `<img src="/api/media/${esc(m.thumb)}" alt="" loading="lazy">` : `<span class="ms-ph">${m.kind === "video" ? "🎬" : "🖼️"}</span>`}
        ${m.kind === "video" && m.thumb ? '<span class="ms-play" aria-hidden="true">▶</span>' : ""}
        <span class="ms-d num">${Number(v.dt.slice(8, 10))}</span></button>`,
    )
    .join("");
}

/* ================= ⚙ 설정: 긴 칸은 접어 두기 ================= */
// 제목을 누르면 펼쳐져요. 펼친 칸은 이 휴대폰에 기억해요(다음에 열 때도 펼쳐진 채로).
const FOLD = [
  "로그인·기기",
  "카드·은행 문자",
  "기능·탭 보이기",
  "공휴일 표시",
  "처음 설정 도우미",
  "전체 내려받기",
  "휴대폰 달력 연동",
  "로그인한 계정",
  "내 맞춤",
  "여는 그림",
  "문제 알림",
  "무료 사용량",
  "키즈워치 연결",
  "키즈노트 연결",
  "카톡 월간 요약",
  "가족 구성원",
  "카드·계좌",
  "카드 정산 기간",
  "구글 시트 저장",
  "서버 업데이트",
  "내 휴대폰 연결",
  "앱 버전",
];
// 설정 단순하게: 자주 쓰는 칸만 위에 두고, 나머지는 맨 아래 '더 보기' 안에 모아요
const MORE = [
  "무료 사용량",
  "키즈노트 연결",
  "카드·계좌",
  "카드 정산 기간",
  "공휴일 표시",
  "구글 시트 저장",
  "처음 설정 도우미",
  "전체 내려받기",
  "서버 업데이트",
  "휴대폰 달력 연동",
  "내 휴대폰 연결",
  "로그인한 계정",
  "여는 그림",
  "내 맞춤",
  "앱 버전",
];
function simplifySettings(root) {
  const secs = $$(":scope > .set-sec", root).filter((s) => {
    const h = s.querySelector("h3");
    const t = h ? h.textContent : "";
    if (t.includes("문제 알림")) return !store.alerts; // 알림이 없으면 안쪽으로
    return MORE.some((k) => t.includes(k));
  });
  if (!secs.length) return;
  const d = document.createElement("details");
  d.className = "set-more";
  let open = {};
  try {
    open = JSON.parse(storageGet("setOpen", "{}")) || {};
  } catch {}
  d.open = !!open["더 보기"];
  d.innerHTML =
    '<summary><h3>🛠 더 보기 <small class="fold-note">관리·고급 설정</small></h3></summary><div class="set-more-body"></div>';
  d.addEventListener("toggle", () => {
    open["더 보기"] = d.open;
    storageSet("setOpen", JSON.stringify(open));
  });
  const body = d.lastElementChild;
  for (const s of secs) body.appendChild(s);
  const rep = $(":scope > .rep-sec", root);
  root.insertBefore(d, rep || null);
}
function foldSettings(root) {
  let open = {};
  try {
    open = JSON.parse(storageGet("setOpen", "{}")) || {};
  } catch {
    open = {};
  }
  for (const sec of $$(":scope > .set-sec", root)) {
    const h = sec.querySelector(":scope > h3");
    if (!h) continue;
    const key = FOLD.find((t) => h.textContent.includes(t));
    if (!key) continue;
    const d = document.createElement("details");
    d.className = `${sec.className} fold`;
    const sum = document.createElement("summary");
    sum.appendChild(h);
    // 접혀 있어도 알 수 있게 짧은 요약
    const note =
      key === "문제 알림" && store.alerts
        ? `${store.alerts}건`
        : key === "앱 버전"
          ? APP_VERSION
          : key === "가족 구성원"
            ? `${store.members.length}명`
            : key === "카드·계좌"
              ? `${store.accounts.length}개`
              : "";
    if (note)
      sum.insertAdjacentHTML(
        "beforeend",
        `<small class="fold-note${key === "문제 알림" ? " warn" : ""}">${esc(String(note))}</small>`,
      );
    d.appendChild(sum);
    while (sec.firstChild) d.appendChild(sec.firstChild);
    d.open = open[key] != null ? !!open[key] : key === "문제 알림" && !!store.alerts;
    d.addEventListener("toggle", () => {
      open[key] = d.open;
      storageSet("setOpen", JSON.stringify(open));
    });
    sec.replaceWith(d);
  }
}

/* ================= 요약 3칸 ================= */
function renderSums() {
  const ym = `${S.y}-${pad2(S.m)}`;
  const last = daysInMonth(S.y, S.m);
  const monthRows = S.ledger.filter((x) => x.date.startsWith(ym) && isBankRow(x));
  const outCard = monthRows
    .filter((x) => x.type !== "income" && bankKind(x) === "카드")
    .reduce((n, x) => n + x.amount, 0);
  // 정산-삼성카드: 카드 정산 기간에 '개인/회사 나누는 카드'(삼성1·삼성4)로 쓴 지출
  const splitAccts = new Set(store.accounts.filter((a) => a.split).map((a) => a.name));
  const samsungRows = S.ledger.filter(
    (x) => x.type === "expense" && x.date >= S.card.from && x.date <= S.card.to && splitAccts.has(x.account),
  );
  const sumAmt = (rows) => rows.reduce((n, x) => n + x.amount, 0);
  const company = sumAmt(samsungRows.filter((x) => x.scope === "company"));
  const personal = sumAmt(samsungRows.filter((x) => x.scope !== "company"));
  // 지출 = 삼성카드 회사 사용분, 입금 = 이번 달에 들어온 '정산' 수입(회사 카드비 정산), 합계 = 입금 − 지출
  const settleRows = S.ledger.filter((x) => x.type === "income" && x.category === "정산" && x.date.startsWith(ym));
  const settle = sumAmt(settleRows);
  const visits = S.visits.filter((v) => v.dt.startsWith(ym));
  const photos = visits.reduce((n, v) => n + v.media.filter((m) => m.kind === "image").length, 0);
  const videos = visits.reduce((n, v) => n + v.media.filter((m) => m.kind === "video").length, 0);
  const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8))}`;
  // 이번 달 일정 수 (여러 날 이어지는 일정은 한 번만)
  let evCount = 0;
  for (const [d, list] of S.occ || new Map())
    if (d.startsWith(ym)) evCount += list.filter((o) => !o.multi || d === `${ym}-01`).length;
  // 키즈노트: 새 글·댓글 표시(N)와 마지막 글 날짜 (가볍게 한 번씩만 물어봐요)
  if (store.features && store.features.kidsnote && feat("kidsnote") && !S.knAsked) {
    S.knAsked = true;
    api("/kidsnote/status")
      .then((k) => {
        const seen = Number(storageGet("knSeen", 0)) || 0;
        S.kn = { last_date: k.last_date || "", isNew: !!k.activity_at && k.activity_at > seen };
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
      <button type="button" class="sum-row total" data-sum="${key}" data-kind="all"><span>합계</span><b class="num ${s.net < 0 ? "amt-out" : s.net > 0 ? "amt-in" : ""}">${signedWon(s.net)}</b></button>
    </article>`;
  };
  const showMoney = can("ledger"); // 아이들 화면에는 가계부 카드가 없습니다.
  // 💰 예산 (기능을 켰을 때): 카드값 빠져나간 것은 빼고, 이번 달 실제로 쓴 돈
  const budget = Number(store.settings && store.settings.budget_month) || 0;
  const spent = sumAmt(
    S.ledger.filter((x) => x.type === "expense" && x.date.startsWith(ym) && !(isBankRow(x) && bankKind(x) === "카드")),
  );
  const budgetCard = () => {
    if (!feat("budget")) return "";
    if (!budget)
      return `<article class="sum-card budget"><header><span class="sum-tag">예산</span><h3>${S.m}월 예산</h3></header>
      <button type="button" class="sum-row" data-act="budget"><span>한 달 예산을 정해 보세요</span><b class="num">설정</b></button></article>`;
    const left = budget - spent;
    const pct = Math.min(100, Math.round((spent / budget) * 100));
    const t = todayStr();
    const curMonth = t.startsWith(ym);
    const daysLeft = curMonth ? last - Number(t.slice(8)) + 1 : 0;
    const pace = curMonth && left > 0 ? Math.floor(left / daysLeft / 100) * 100 : 0;
    return `<article class="sum-card budget"><header><span class="sum-tag">예산</span><h3>${S.m}월 예산</h3><p class="sum-period num">${won(budget)}원</p></header>
      <button type="button" class="sum-row" data-act="budget"><span>쓴 돈</span><b class="num amt-out">${won(spent)}</b></button>
      <div class="bud-bar${pct >= 100 ? " over" : pct >= 80 ? " warn" : ""}"><i style="width:${pct}%"></i></div>
      <button type="button" class="sum-row total" data-act="budget"><span>${left >= 0 ? "남은 돈" : "넘은 돈"}</span><b class="num ${left < 0 ? "amt-out" : "amt-in"}">${won(Math.abs(left))}</b></button>
      ${pace ? `<p class="bud-pace">남은 ${daysLeft}일 · 하루 ${won(pace)}원씩 쓰면 맞아요</p>` : ""}</article>`;
  };
  // 개인/회사 나누는 카드가 있을 때만 '정산' 카드를 보여요
  const splitTitle = [...splitAccts].some((n) => /삼성/.test(n)) ? "삼성카드" : "회사카드";
  $(".sums", S.panel).classList.toggle("solo", !showMoney);
  $(".sums", S.panel).innerHTML =
    (showMoney
      ? moneyCard("month", `${S.m}월 합계`, `${S.m}/1~${S.m}/${last}`, monthRows) +
        budgetCard() +
        (splitAccts.size
          ? `<article class="sum-card samsung">
      <header><span class="sum-tag">정산</span><h3>${splitTitle} <button type="button" class="sum-x" data-act="card-export" title="엑셀로 내보내기">📤 내보내기</button></h3><p class="sum-period num">${md(S.card.from)}~${md(S.card.to)}</p></header>
      <button type="button" class="sum-row" data-sum="samsung" data-kind="all"><span>지출</span><b class="num amt-out">${won(company + personal)}</b><span class="sum-subs num"><span>개인 ${won(personal)}</span><span>회사 ${won(company)}</span></span></button>
      <button type="button" class="sum-row" data-sum="samsung" data-kind="settle"><span>정산</span><b class="num amt-in">${won(settle)}</b></button>
      <button type="button" class="sum-row total" data-sum="samsung" data-kind="net"><span>합계 <small style="font-weight:400;color:var(--ink-3)">정산−회사</small></span><b class="num ${settle - company < 0 ? "amt-out" : settle - company > 0 ? "amt-in" : ""}">${signedWon(settle - company)}</b></button>
    </article>`
          : "")
      : "") +
    `<article class="sum-card place">
      <header><span class="sum-tag">장소</span><h3>${S.m}월 기록</h3><p class="sum-period num">${S.m}/1~${S.m}/${last}</p></header>
      <button type="button" class="sum-row" data-sum="place" data-kind="visits"><span>장소</span><b class="num">${visits.length}<small>곳</small></b></button>
      <button type="button" class="sum-row" data-act="month-events"><span>일정</span><b class="num">${evCount}<small>개</small></b></button>
      <button type="button" class="sum-row" data-sum="place" data-kind="photos"><span>사진·영상</span><b class="num">${photos}<small>장</small>${videos ? ` <span class="pv">· ${videos}<small>개</small></span>` : ""}</b></button>
      ${store.features && store.features.kidsnote && feat("kidsnote") ? `<button type="button" class="sum-row kn-row" data-act="kidsnote"><span>🏫 키즈노트${S.kn && S.kn.isNew ? ' <i class="kn-new" aria-label="새 글">N</i>' : ""}<small class="kn-last">${S.kn && S.kn.last_date ? `마지막 글 ${Number(S.kn.last_date.slice(5, 7))}/${Number(S.kn.last_date.slice(8, 10))}` : "&nbsp;"}</small></span><b class="num" style="font-size:15px">보기<small>›</small></b></button>` : ""}
    </article>`;
}

/* ================= D-DAY ================= */
async function renderDday() {
  const ul = $(".dd-list", S.panel);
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
    const base = h.names.map((n) => n.replace(" 연휴", ""));
    const prev = items[items.length - 1];
    if (
      prev &&
      prev.hol &&
      addDays(prev.end, 1) === h.date &&
      base.some((b) => prev.base.includes(b) || b === "대체공휴일")
    ) {
      prev.end = h.date;
      continue;
    }
    items.push({ date: h.date, end: h.date, hol: true, base, title: [...new Set(base)].join(", ") });
  }
  // 반복 일정은 가장 가까운 한 번만 보여 줍니다.
  for (const ev of S.events || []) {
    const occ = expandEvent(ev, from, to);
    if (!occ.length) continue;
    const o = occ[0];
    const end = o.multi ? occ[occ.length - 1].date : o.date;
    items.push({ date: o.date, end, ev, nth: o.nth });
  }
  items.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.hol ? -1 : 1) || (a.ev.time || "").localeCompare(b.ev.time || ""),
  );

  const rows = items.map((it) => {
    const when = rangeText(it.date, it.end);
    const dd = ddayText(it.date, from);
    if (it.hol) {
      return `<li class="dd-row hol"><button type="button" class="dd-open" data-date="${it.date}">
        <span class="dd-emoji" aria-hidden="true">🎌</span>
        <span class="dd-main"><b>${esc(it.title)}</b><small>${esc(when)}</small></span>
        <span class="dd-d num${dd === "D-DAY" ? " now" : ""}">${dd}</span></button>${can("edit") ? '<span class="dd-btns ph" aria-hidden="true"></span>' : ""}</li>`;
    }
    const extra = [nthLabel(it.ev, it.nth), it.ev.time ? it.ev.time : ""].filter(Boolean).join(" · ");
    return `<li class="dd-row"><button type="button" class="dd-open" data-date="${it.date}">
      <span class="dd-emoji" aria-hidden="true">${esc(it.ev.emoji)}</span>
      <span class="dd-main"><b>${esc(it.ev.title)}</b><small>${esc(when)}${extra ? ` · ${esc(extra)}` : ""}</small></span>
      <span class="dd-d num${dd === "D-DAY" ? " now" : ""}">${dd}</span></button>
      ${can("edit") ? `<span class="dd-btns"><button type="button" class="btn sm" data-ev-edit="${esc(it.ev.id)}" data-date="${it.date}">수정</button><button type="button" class="btn sm danger" data-ev-del="${esc(it.ev.id)}">삭제</button></span>` : ""}</li>`;
  });
  // 처음 5개만 보이고, 나머지는 펼쳐서 봐요
  const SHOW = 5;
  const more = rows.length - SHOW;
  ul.innerHTML =
    rows.slice(0, SHOW).join("") ||
    `<li class="empty">앞으로 ${DDAY_DAYS}일 동안 공휴일이나 등록된 일정이 없어요.</li>`;
  let wrap = $(".dd-more", S.panel);
  if (!wrap) {
    wrap = document.createElement("details");
    wrap.className = "dd-more";
    ul.after(wrap);
    wrap.addEventListener("toggle", () => {
      S.ddOpen = wrap.open;
      $("summary", wrap).textContent = wrap.open ? "접기" : `${wrap.dataset.n}개 더 보기`;
    });
  }
  wrap.hidden = more <= 0;
  wrap.dataset.n = String(Math.max(0, more));
  wrap.open = !!S.ddOpen && more > 0;
  wrap.innerHTML = `<summary>${wrap.open ? "접기" : `${more}개 더 보기`}</summary><ul class="list dd-list-more">${rows.slice(SHOW).join("")}</ul>`;
}

// 10월 3일 (토) / 10월 3일 (토) ~ 5일 (월) / 9월 30일 (수) ~ 10월 2일 (금)
function rangeText(a, b) {
  if (!b || b === a) return fmtMDW(a);
  const end = a.slice(0, 7) === b.slice(0, 7) ? fmtMDW(b).replace(/^\d+월 /, "") : fmtMDW(b);
  return `${fmtMDW(a)} ~ ${end}`;
}