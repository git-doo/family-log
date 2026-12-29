import { PERSONAL } from './config.js';
// 나의 기록장 — 공통 기능 (core.js)
// 서버 통신 · 날짜/음력/공휴일 · 화면 부품(시트, 알림) · 사진/영상 업로드
// 포함 라이브러리: korean-lunar-calendar 0.4.0 (MIT License, Copyright (c) 2022 Jinil Lee)

/* ================= 작은 도우미 ================= */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const uid = () =>
  crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
export const pad2 = (n) => String(n).padStart(2, '0');
export const won = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');

// 달력 칸처럼 좁은 곳에 쓰는 짧은 금액: 9,800 / 3.5만 / 123만 / 1.2억
export function compactWon(n) {
  n = Math.round(Math.abs(Number(n) || 0));
  if (n < 10000) return n.toLocaleString('ko-KR');
  if (n < 100000000) {
    const man = n / 10000;
    return (man < 100 ? Math.round(man * 10) / 10 : Math.round(man)).toLocaleString('ko-KR') + '만';
  }
  return (Math.round(n / 10000000) / 10).toLocaleString('ko-KR') + '억';
}

export function injectStyle(id, css) {
  if (document.getElementById(id)) return;
  const s = document.createElement('style');
  s.id = id;
  s.textContent = css;
  document.head.appendChild(s);
}

// 브라우저 저장소는 '마지막에 본 탭' 같은 편의 기능에만 씁니다.
export function storageGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
export function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 못 해도 동작에는 문제 없음 */
  }
}

/* ================= 서버 통신 ================= */
let loginNoticeShown = false;
function showLoginExpired() {
  if (loginNoticeShown) return;
  loginNoticeShown = true;
  toast('로그인이 끊겼어요. 새로고침해도 안 되면 관리자에게 새 초대 QR을 받아 주세요.', {
    sticky: true,
    action: { label: '새로고침', onClick: () => location.reload() },
  });
}

function friendlyError(msg) {
  if (!msg) return '';
  if (/no such table|no such column/i.test(msg))
    return `데이터베이스 표가 맞지 않아요. Worker에 이번 단계 worker.js를 붙여넣고 Deploy 했는지 확인해 주세요. (${msg})`;
  if (msg === 'forbidden') return '아직 가족으로 등록되지 않았어요. 관리자에게 초대 QR을 받아 주세요.';
  return msg;
}

// 화면이 다시 보인 직후(폰 잠금 해제·앱 전환)에는 네트워크가 아직 안 붙어 있을 때가 많아서 그때 실패는 알리지 않아요
let shownAt = Date.now();
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') shownAt = Date.now();
  });
// 뒤에서 저절로 도는 확인(문자·키즈노트·사용량 등)은 실패해도 다음에 다시 하니 알리지 않아요
const QUIET = /^\/(sms\/new|kidsnote\/sync|kidsnote\/status|quota\/|watch|heat|holidays|usage|alerts|places\/gas|weather)/;
// 사진·파일을 올리는 요청이면 휴대폰 앱에 알려서, 앱을 뒤로 보내거나 화면을 꺼도 끝까지 올리게 해요 (알림줄에 진행 표시)
const UP = { n: 0, started: 0, done: 0, total: 0, label: '', t: 0 };
const appBusyFn = () => window.LifeLogApp && typeof window.LifeLogApp.busy === 'function';
function upSay() {
  if (!appBusyFn()) return;
  const total = Math.max(UP.total, UP.started);
  const text = `${UP.label || '올리는 중'}… ${UP.done}/${total}`;
  try {
    window.LifeLogApp.busy(JSON.stringify({ on: true, text, done: UP.done, total }));
  } catch {}
}
// 여러 개를 한 번에 올릴 때 전체 개수를 미리 알려 주면 알림 진행 막대가 정확해져요
export function uploadPlan(total, label = '') {
  UP.total = Math.max(UP.total, UP.done + UP.n + (Number(total) || 0));
  if (label) UP.label = label;
  upSay();
}
function upBegin() {
  clearTimeout(UP.t);
  UP.n++;
  UP.started++;
  upSay();
}
function upEnd() {
  UP.n = Math.max(0, UP.n - 1);
  UP.done++;
  upSay();
  clearTimeout(UP.t);
  UP.t = setTimeout(() => {
    if (UP.n) return;
    const n = UP.done;
    Object.assign(UP, { started: 0, done: 0, total: 0, label: '' });
    if (appBusyFn())
      try {
        window.LifeLogApp.busy(JSON.stringify({ on: false, text: document.visibilityState === 'visible' ? '' : `다 올렸어요 (${n}개)` }));
      } catch {}
  }, 2500);
}
// 화면을 새로 불러왔으면 이전에 하던 올리기는 끝난 거라, 남아 있는 진행 알림을 지워요
if (appBusyFn())
  try {
    window.LifeLogApp.busy(JSON.stringify({ on: false, text: '' }));
  } catch {}
const isUpload = (b) => !!b && (b instanceof Blob || b instanceof ArrayBuffer || ArrayBuffer.isView(b) || (typeof FormData !== 'undefined' && b instanceof FormData));

export async function api(path, opts = {}) {
  const up = isUpload(opts.body);
  if (up) upBegin();
  try {
    return await apiInner(path, opts);
  } finally {
    if (up) upEnd();
  }
}

async function apiInner(path, opts = {}) {
  let res;
  const go = () => fetch('/api' + path, { redirect: 'manual', credentials: 'same-origin', ...opts });
  try {
    res = await go();
  } catch {
    // 읽기 요청은 잠깐 뒤 한 번 더 해 봐요 (순간 끊김)
    if (!opts.method || opts.method === 'GET') {
      await new Promise((r) => setTimeout(r, 1500));
      res = await go().catch(() => null);
    }
    if (!res) {
      const quiet = navigator.onLine === false || document.visibilityState !== 'visible' || Date.now() - shownAt < 5000 || QUIET.test(path);
      if (!quiet) reportError('network', `서버 연결 실패: ${path.split('?')[0]}`);
      throw new Error(navigator.onLine === false ? '인터넷 연결을 확인해 주세요.' : '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }
  // Access 로그인이 만료되면 로그인 페이지로 돌려보내는 응답이 옵니다.
  if (res.type === 'opaqueredirect' || res.status === 401) {
    showLoginExpired();
    throw new Error('로그인이 필요합니다.');
  }
  const type = res.headers.get('content-type') || '';
  const body = type.includes('application/json') ? await res.json().catch(() => null) : null;
  // 서버 오류(500대)는 서버가 직접 남겨요. 여기서는 그 밖의 이상한 응답만 알려요
  if (!res.ok && res.status !== 403 && res.status < 500 && res.status !== 400 && res.status !== 404)
    // 409 = '아직 키·설정을 안 넣었어요' 안내라 오류 기록에 남기지 않아요
    if (res.status !== 409) reportError('api', `HTTP ${res.status} ${path.split('?')[0]}`, body && body.error);
  if (!res.ok) throw new Error(friendlyError(body && body.error) || `요청이 실패했어요 (HTTP ${res.status})`);
  return body;
}

// ---------- 문제 알림: 화면에서 난 오류를 관리자에게 보내요 (한 번 켜진 화면에서 같은 내용은 한 번, 최대 10건) ----------
const reported = new Set();
export const recentErrors = []; // '문제·제안 보내기'에 붙이는 최근 오류 (이 화면에서 난 것만)
export function reportError(kind, msg, detail = '') {
  try {
    const m = String(msg || '').slice(0, 400);
    if (m && recentErrors.length < 10 && !recentErrors.some((x) => x.msg === m)) recentErrors.push({ kind, msg: m, at: Date.now() });
    if (!m || reported.has(m) || reported.size >= 10) return;
    reported.add(m);
    fetch('/api/errlog', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, msg: m, detail: String(detail || '').slice(0, 1500), page: `${location.pathname}#${(storageGet && storageGet('tab', '')) || ''} · ${APP_VERSION}` }),
    }).catch(() => {});
  } catch {
    /* 알림 실패는 조용히 */
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => {
    if (!e.message || /ResizeObserver|Script error/.test(e.message)) return;
    reportError('app', e.message, `${e.filename || ''}:${e.lineno || ''}:${e.colno || ''}\n${(e.error && e.error.stack) || ''}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    const msg = (r && r.message) || String(r);
    if (/로그인이 필요|인터넷 연결|서버에 연결하지/.test(msg)) return; // 이미 따로 알렸거나 사용자 사정
    reportError('app', msg, (r && r.stack) || '');
  });
}

export const send = (method, data) => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(data),
});

/* ================= 날짜 ================= */
export const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
// 정오 기준으로 만들면 서머타임이 있는 나라에서도 날짜가 밀리지 않습니다.
export function parseYmd(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export const weekday = (s) => parseYmd(s).getDay();
export const todayStr = () => ymd(new Date());
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
export const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function nowHM() {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function fmtMD(s) {
  const d = parseYmd(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
export function fmtDay(s) {
  const d = parseYmd(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`;
}
// 10/25 (일)
export function fmtShort(s) {
  const d = parseYmd(s);
  return `${d.getMonth() + 1}/${d.getDate()} (${WEEK[d.getDay()]})`;
}
// 10월 25일 (일)
export function fmtMDW(s) {
  const d = parseYmd(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
}
// 오늘 기준 D-day 글자: D-DAY, D-3, D+2
export function ddayText(date, today = todayStr()) {
  const n = daysBetween(today, date);
  return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;
}
// 'YYYY-MM' 더하기
export function addMonthsYm(ym, n) {
  let y = Number(ym.slice(0, 4));
  let m = Number(ym.slice(5, 7)) + n;
  y += Math.floor((m - 1) / 12);
  m = ((((m - 1) % 12) + 12) % 12) + 1;
  return `${y}-${pad2(m)}`;
}

/* ================= 음력 ================= */
// --- korean-lunar-calendar 0.4.0 (MIT License, Copyright (c) 2022 Jinil Lee) https://github.com/usingsky/korean_lunar_calendar_js ---
var __KLC=(()=>{var l=Object.defineProperty;var f=Object.getOwnPropertyDescriptor;var _=Object.getOwnPropertyNames;var N=Object.prototype.hasOwnProperty;var h=(t,x)=>{for(var c in x)l(t,c,{get:x[c],enumerable:!0})},D=(t,x,c,e)=>{if(x&&typeof x=="object"||typeof x=="function")for(let a of _(x))!N.call(t,a)&&a!==c&&l(t,a,{get:()=>x[a],enumerable:!(e=f(x,a))||e.enumerable});return t};var m=t=>D(l({},"__esModule",{value:!0}),t);var L={};h(L,{default:()=>A});var d={KOREAN_LUNAR_MIN_VALUE:10000101,KOREAN_LUNAR_MAX_VALUE:20501118,KOREAN_SOLAR_MIN_VALUE:10000213,KOREAN_SOLAR_MAX_VALUE:20501231,KOREAN_LUNAR_BASE_YEAR:1e3,SOLAR_LUNAR_DAY_DIFF:43,LUNAR_SMALL_MONTH_DAY:29,LUNAR_BIG_MONTH_DAY:30,SOLAR_SMALL_YEAR_DAY:365,SOLAR_BIG_YEAR_DAY:366,SOLAR_DAYS:[31,28,31,30,31,30,31,31,30,31,30,31,29],KOREAN_CHEONGAN:[44049,51012,48337,51221,47924,44592,44221,49888,51076,44228].map(t=>String.fromCharCode(t)),KOREAN_GANJI:[51088,52629,51064,47896,51652,49324,50724,48120,49888,50976,49696,54644].map(t=>String.fromCharCode(t)),KOREAN_GAPJA_UNIT:[45380,50900,51068].map(t=>String.fromCharCode(t)),CHINESE_CHEONGAN:[30002,20057,19993,19969,25098,24049,24218,36763,22764,30328].map(t=>String.fromCharCode(t)),CHINESE_GANJI:[23376,19985,23493,21359,36784,24051,21320,26410,30003,37193,25100,20133].map(t=>String.fromCharCode(t)),CHINESE_GAPJA_UNIT:[24180,26376,26085].map(t=>String.fromCharCode(t)),INTERCALATION_STR:[50980,38287].map(t=>String.fromCharCode(t)),KOREAN_LUNAR_DATA:[2194016855,2197734699,2193886506,2194017621,3271595437,2193884522,2194016621,2197837021,3267626157,2193885773,2197827149,2193885990,3271600982,2194016981,2193883994,2197842298,3267758427,2193884315,2197834395,2193885771,3271674533,2193884842,2194016981,2197852893,3267625653,2194016599,2197705902,2194017431,3267626571,2197759306,2194017705,2197857974,3267757677,2193883758,2197907758,2193885486,3267628182,2197835157,2193886538,2197867881,3267627864,2194148715,2197918315,2193883741,3267627307,2197838507,2193885845,2193886026,3271696043,2193883861,2197927258,2194015419,3267625563,2197845303,2193884459,2193884821,3271571285,2193884842,2198063797,2193883765,3267626166,2197850718,2193885782,2193886502,3271581350,2194017621,2193884586,2197822826,3267758445,2197861551,2193884317,2193885773,3271589165,2193885862,2194017109,2197833173,3267625818,2194016605,2197885299,2193884251,3271596623,2193884747,2193885861,2197842793,3267757749,2193883866,2197826230,2194016567,3271476375,2194017431,2193884747,2197718698,3267759525,2193884596,2198030957,2193883822,3267628641,2197826862,2193886358,2197855565,2193886538,2194017637,2197906837,2194015581,3267625581,2197826141,2193885483,2197858967,3267627669,2193886026,2197850970,2194016981,3267757403,2197832375,2193884247,2193884459,3271564587,2193884821,2197853997,2193884586,3267758773,2197837037,2193884342,2194016855,3271504974,2193886502,2197929618,2194017621,3267626410,2197850554,2194016621,2193884334,3271576221,2193885773,2193886501,2197827365,3267627860,2198056297,2193883866,2194016605,3271648411,2193884315,2193885771,2197834571,3267626661,2197863251,2193884852,2194016950,3271657814,2194016663,2193884311,2197833367,3267626315,2197735077,2194017701,2193884588,3271797429,2193883758,2193885486,2197843118,3267628182,2193886538,2197827402,2194017621,3271603563,2194015579,2193883741,2197846333,3267627303,2193885845,2197904661,2193886026,3267758933,2197885653,2194015451,2197721694,3267758679,2193884459,2197842603,2193884821,3267626666,2197830570,2194016949,2197861559,3267626158,2194016855,2197714222,2193886502,3267759763,2197837525,2193884586,2194016693,3271566701,2193884334,2197924429,2193885773,3267628326,2197843301,2193886034,2194017642,3271567066,2194016605,2197931165,2193884315,3267627595,2197850795,2193884837,2193886036,3271576500,2194016950,2194016603,2197824823,3267626135,2197853775,2193884491,2193884837,3271653061,2193884588,2194016950,2197895278,3267627310,2197867671,2193886358,2193886538,3271593386,2194017109,2193884522,2197969627,3267625565,2193885486,2197826859,2193885845,3271597389,2193885994,2194017109,2197845365,3267626202,2194016859,2197833047,2193884459,3271674515,2193884819,2193884842,2197850842,3267758821,2193884342,2197834414,2194016855,3267626279,2197759270,2194017875,2197857995,3267626410,2194015661,2197906605,2193884334,3267627598,2197835085,2193886502,2197863763,3267627858,2194017130,2197919082,2194015575,3267626141,2197903899,2193885771,2193885861,3271564965,2193886034,2197863258,2194016950,3267758427,2197841079,2193884311,2193884747,3271571275,2193884837,2197862067,2193884588,3267758774,2197914285,2193884318,2193885773,3271581003,2193885989,2193886034,2197892690,3267758938,2197858654,2194016603,2193884315,3271584343,2193885771,2193885861,2197834661,3267626708,2197867222,2194016950,2194016567,2197849247,2193884311,2193884747,2197706442,3267759525,2193884586,2197822828,2194016878,3271604527,2193885486,2193886358,2197847381,3267628362,2194017621,2197894485,2193884522,3267758701,2197822045,2193885483,2197850715,3267627669,2193885994,2197904170,2194016981,3267626202,2197822650,2194016855,2197853487,3267626279,2193884819,2197845683,2193884842,3267758773,2197828981,2193884342,2197867111,3267627566,2193886486,2197851798,2193886538,3267759530,2197837290,2194015597,2193884334,3271632989,2193885741,2197859607,2193885861,3267627858,2197847412,2194016986,2194015581,3271570747,2193884251,2193885739,2197887531,3267627685,2197855061,2193884850,2194016982,3271644470,2194016567,2193884247,2197830231,3267626283,2197727910,2194017685,2193884586,3271654060,2194016878,2193884462,2197830830,3267627606,2197863723,2193886506,2194017621,3271595437,2193884522,2194016877,2197837149,3267626283,2193885837,2197827157,2193885994,3271600982,2194016981,2193884378,2197842554,3267758679,2193884443,2197899799,2193884755,3271673513,2193884586,2194016949,2197852861,3267625654,2194016823,2197706030,2193886486,2194017867,2197698386,2194017706,2197927348,3267757421,2193883822,2197846589,2193885741,3267628309,2197835157,2193886034,2197867369,3267758810,2194015581,2197918299,2193884251,3267627563,2197838507,2193885845,2193886034,3271564970,2194016950,2197865819,2194015415,3267626071,2197845303,2193884459,2193884821,3271640725,2193884586,2197867189,2194016878,3267626158,2197850718,2193885782,2193886506,3271585450,2194017621,2193884522,2197891418,3267758429,2197861551,2193884315,2193885773,3271589165,2193885994,2194017109,2197833173,3267625690,2194016603,2197885271,2193884315,3271596623,2193884747,2193884841,2197842666,3267757749,2193883830,2197826222,2194016567,3271537814,2193886358,2194017867,2197714610,3267759530,2194015661,2197828461,2193883758,3267627310,2197826861,2193886357,2197855565,3267627850,2194017129,2197906778,2194015579,3267625565,2197826139,2193885483,2197858967,3267626645,2193885002,2197850970,2194016950,3267757371,2197832375,2193883735,2193884459,3271564587,2193884821,2197853869,2193884586,3267758773,2197837037,2193884334,2194016855,3271504974,2193886506,2197929364,2194017109,2193884522,2197846394,2194016605,2193884334,3271576219,2193885773,2193886501,2197887658,3267758933,2197853549,2193883866,2194016603,3271578807,2193884311,2193885771,2197834571,3267626665,2197867221,2194015669,2193883830,3271592286,2194016559,2193884311,2197702294,3267628362,2197868197,2194017641,2194015597,3271664309,2193883758,2193885486,2197843117,3267628181,2193886538,2197827402,2194017113,3271607661,2194015579,2193883741,2197846331,3267627307,2193885845,2197904149,2193884874,3267758805,2197885622,2194015419,2197852767,3267625559,2193884459,2197711530,2194017941,3267626666,2197830570,2194016949,2197861559,3267626158,2194016855,2197714221,2193886502,3267759509,2197837269,2193884522,2194016621,3271566685,2193884334,2197858895,2193885773,3267628325,2197843305,2194017109,2193883994,3271568058,2194016603,2197931163,2193884311,3267627595,2197850923,2193884837,2193884884,3271772853,2193883830,2194016567,2197824815,3267626135,2197722702,2193886538,2194017957,3271648937,2194015597,2193883830,2197895262,3267627310,2197863575,2193885845,2193886538,3271593386,2194017101,2194015595,2197832411,3267625565,2193885485,2197826859,2193885845,3271596877,2193884842,2194016981,2197841269,3267757243,2193883739,2197894231,2193884459,3271539348,2194017941,2193884842,2197850842,3267758517,2193884342,2197834414,2194016847,3267495206,2197892390,2194017621,2197923241,3267626346,2194016621,2197906589,2193884318,3267627597,2197835085,2193886501,2197863763,3267627860,2194017114,2197915994,2194016603,3267626139,2197834391,2193885771,2193885861,3271564965,2193884884,2197994203,2193883830,3267758391,2197841071,2193884311,2193884747,3271440202,2194017701,2197862069,2194015597,3267625646,2197846334,2193885486,2193886358,3271646485,2193886538,2194017701,2197894485,3267626346,2197846650,2194016861,2193885485,3271584427,2193885845,2193886026,2197834666,3267758805,2193884506,2197891258,2194016859,3271587127,2193884459,2193884819,2197903125,3267626666,2194016981,2197829045,2193884342,3271592542,2193885774,2193886502,2197843622,3267628370,2194017706,2197898858,2194015597,3267626158,2197830301,2193885773,2197847339,3267627813,2193886546,2197904724,2194017114,3267757405,2197828955,2193884315,2197845591,2193885771,2193885861,2197842789,2193884882,3267758810,2197833142,2194016567,2193884311,3271571095,2193884749,2197714602,2194017701,3267626410,2197838572,2194016942,2193885486,3271572782,2193886358,2197916997,2193886538,3267759445,2197906837,2193884522,2194016877,3271574877,2193884461,2193885845,2197896341,3267627850,2197912394,2194016981,2193884506,3271645754,2194016859,2193884459,2197899799,3267626643,2197853867,2193884842,2194016949,3271582965,2193884342,2194016855,2197701934,3267628310,2194017939,2197698386,2194017706,3271652778,2194015597,2193884334,2197903901,3267627565,2193886485,2197835173,2193886034,3271597418,2194016986,2194015581,2197906075,3267626075,2193885739,2197838635,2193885845,3267627858,2197891762,2194016982,2197910870,3267757367,2193884247,2197837399,2193884459,3267626645,2197829525,2193884586,2197858998,3267758701,2193884334,2197842542,2193885782,3267628330,2197839530,2194017621,2193884586,3271572330,2194016877,2197845181,2193884331,3267627661,2197839189,2193885994,2194017109,3271574997,2193884378,2194016605,2197824855,3267626139,2197842583,2193884747,2193884841,2197834666,2194015925,2193883834,2197826230,3267758391,2197710126,2193886486,2194017867,3271448274,2194017705,2194015669,2197828461,3267625646,2193885742,2197827117,2193886357,3271585109,2193886034,2194017129,2197833178,3267757405,2193883741,2197830235,2193885739,3271654027,2193885845,2193886026,2197904170,3267758805,2194015579,2197832375,2193883735,3271595311,2193884459,2193884821,2197841621,3267626410,2194016949,2197833069,2193884334,3267758679,2197763158,2193886506,2197913226,3267759445,2193884586,2197838554,2194016605,3267626158,2197834411,2193885773,2197851435,3267627817,2194017109,2197845365,2193883866,3267758429,2197837015,2193884315,2193885771,3271637579,2193884841,2197850841,2194015925,3267625654,2197903670,2194016567,2193884311,3271444118,2193886794,2197860006,2194017705,3267757485,2197906093,2193883822,2193885486,3271580845,2193886357,2193886538,2197896522,3267758953,2197845370,2194015579,2193883741,3271579995,2193885483,2193885845,2197835157,3267627850,2194017109,2197825237,2194015579,3271582327,2193883735,2193884459,2197707434,3267759765,2193884842,2197830570,2194016949,2197849277,2193884334,2194016855,2197706061,3267628326,2194017685,2197898837,2193884522,3267758509,2197824861,2193884334,2197842523,3267627597,2193886501,2197839273,2194017109,3267626346,2197826266,2194016605,2197845179,3267626139,2193885771,2197838667,2193884841,3267627732,2197965749,2193883830,2194016603,3271566647,2193884311,2197710422,2193886794,3267759781,2197903017,2194015669,2193883830,3271637166,2193885486,2197912717,2193886357,3267628362,2197908874,2194017129,2194015597,3271639643,2193883741,2193885485,2197826859,3267627669,2197847381,2193886026,2194017109,3271644501,2194015451,2193883739,2197895255,3267626283,2197850779,2193884821,2193884842,3271584490,2194016949,2193884342,2197834414,3267758679,2193884455,2197698342,2194017685,3271587509,2193884522,2194016685,2197837021,3267626158,2193885774,2197835085,2193886501,3271593305,2193886036,2194017642,2197907802,3267758427,2193884315,2197834395,2193885771,3271600935,2193884837,2193884884,2197973877,3267625654,2194016603,2197836983,2193884311,3267626571,2197698378,2194017957,2197849817,3267757485,2193883830,2197838190,2193885486,3267628182,2197835413,2193886538,2194017701,3271567189,2193884524,2197977787,2193883741,3267627309,2197839019,2193885845,2193886026,3271637834,2194017109,2197853533,2193884346,3267758683,2197837143,2193884459,2193885845,3271576469,2193884842,2194016981,2197825205,3267626166,2197842542,2194016855,2193884455,3271448230,2194017683,2193884586,2197830506,3267758445,2197861551,2193884334,2193885773,3271650573,2193886501,2193886546,2197839316,3267758954,2194016621,2197824859,2193884315,3271588439,2193885771,2193885989,2197904165,3267626708,2194016986,2197895350]};var i={YEAR_CHEONGAN:6,YEAR_GANJI:0,MONTH_CHEONGAN:3,MONTH_GANJI:1,DAY_CHEONGAN:4,DAY_GANJI:2},A=class{constructor(){this.cumulativeLunarYearDays=new Map;this.cumulativeSolarYearDays=new Map;this.solarCalendar={year:0,month:0,day:0},this.lunarCalendar={year:0,month:0,day:0,intercalation:!1};let x=new Date;this.setSolarDate(x.getFullYear(),x.getMonth()+1,x.getDate())}getLunarData(x){return d.KOREAN_LUNAR_DATA[x-d.KOREAN_LUNAR_BASE_YEAR]}getLunarIntercalationMonth(x){return x>>12&15}getLunarYearDays(x){return this.getLunarData(x)>>17&511}getLunarMonthDays(x,c,e){let a=this.getLunarData(x);return(e&&this.getLunarIntercalationMonth(a)===c?(a>>16&1)>0:(a>>12-c&1)>0)?d.LUNAR_BIG_MONTH_DAY:d.LUNAR_SMALL_MONTH_DAY}getLunarDaysBeforeBaseYear(x){return this.accumulateYearDays(x,this.cumulativeLunarYearDays,c=>this.getLunarYearDays(c))}getLunarDaysBeforeBaseMonth(x,c,e){let a=0;if(x>=d.KOREAN_LUNAR_BASE_YEAR&&c>0){for(let b=1;b<c+1;b++)a+=this.getLunarMonthDays(x,b,!1);if(e){let b=this.getLunarIntercalationMonth(this.getLunarData(x));b>0&&b<c+1&&(a+=this.getLunarMonthDays(x,b,!0))}}return a}getLunarAbsDays(x,c,e,a){let b=this.getLunarDaysBeforeBaseYear(x-1)+this.getLunarDaysBeforeBaseMonth(x,c-1,!0)+e;return a&&this.getLunarIntercalationMonth(this.getLunarData(x))===c&&(b+=this.getLunarMonthDays(x,c,!1)),b}isSolarIntercalationYear(x){return(x>>30&1)>0}getSolarYearDays(x){return this.isSolarIntercalationYear(this.getLunarData(x))?d.SOLAR_BIG_YEAR_DAY:d.SOLAR_SMALL_YEAR_DAY}getSolarMonthDays(x,c){return c===2&&this.isSolarIntercalationYear(this.getLunarData(x))?d.SOLAR_DAYS[12]:d.SOLAR_DAYS[c-1]}getSolarDaysBeforeBaseYear(x){return this.accumulateYearDays(x,this.cumulativeSolarYearDays,c=>this.getSolarYearDays(c))}accumulateYearDays(x,c,e){let a=c.get(x);if(a!==void 0)return a;let b=d.KOREAN_LUNAR_BASE_YEAR,r=c.get(x-1),n=0;if(r!==void 0&&x>b)n=r+e(x);else for(let s=b;s<x+1;s++)n+=e(s);return c.set(x,n),n}getSolarDaysBeforeBaseMonth(x,c){let e=0;for(let a=1;a<c+1;a++)e+=this.getSolarMonthDays(x,a);return e}getSolarAbsDays(x,c,e){return this.getSolarDaysBeforeBaseYear(x-1)+this.getSolarDaysBeforeBaseMonth(x,c-1)+e-d.SOLAR_LUNAR_DAY_DIFF}setSolarDateByLunarDate(x,c,e,a){let b=this.getLunarAbsDays(x,c,e,a),r=b<this.getSolarAbsDays(x+1,1,1)?x:x+1,n=0,s=0;for(let o=12;o>0;o--){let u=this.getSolarAbsDays(r,o,1);if(b>=u){n=o,s=b-u+1;break}}this.solarCalendar={year:r,month:n,day:s}}setLunarDateBySolarDate(x,c,e){let a=this.getSolarAbsDays(x,c,e),b=a>=this.getLunarAbsDays(x,1,1,!1)?x:x-1,r=0,n=0,s=!1;for(let o=12;o>0;o--){let u=this.getLunarAbsDays(b,o,1,!1);if(a>=u){r=o,this.getLunarIntercalationMonth(this.getLunarData(b))===o&&(s=a>=this.getLunarAbsDays(b,o,1,!0)),n=a-this.getLunarAbsDays(b,r,1,s)+1;break}}this.lunarCalendar={year:b,month:r,day:n,intercalation:s}}checkValidDate(x,c,e,a,b){let r=!1;if(!Number.isInteger(e)||!Number.isInteger(a)||!Number.isInteger(b))return!1;let n=e*1e4+a*100+b;if((x?d.KOREAN_LUNAR_MIN_VALUE:d.KOREAN_SOLAR_MIN_VALUE)<=n&&(x?d.KOREAN_LUNAR_MAX_VALUE:d.KOREAN_SOLAR_MAX_VALUE)>=n&&a>0&&a<13&&b>0){if(x&&c&&this.getLunarIntercalationMonth(this.getLunarData(e))!==a)return!1;let s=x?this.getLunarMonthDays(e,a,c):this.getSolarMonthDays(e,a);if(!x&&e===1582&&a===10&&b>4&&b<15)return!1;b<=s&&(r=!0)}return r}setLunarDate(x,c,e,a){let b=!1;return this.checkValidDate(!0,a,x,c,e)&&(this.lunarCalendar={year:x,month:c,day:e,intercalation:a&&this.getLunarIntercalationMonth(this.getLunarData(x))===c},this.setSolarDateByLunarDate(x,c,e,a),b=!0),b}setSolarDate(x,c,e){let a=!1;return this.checkValidDate(!1,!1,x,c,e)&&(this.solarCalendar={year:x,month:c,day:e},this.setLunarDateBySolarDate(x,c,e),a=!0),a}computeGapJa(){let x=this.lunarCalendar,c=this.getLunarAbsDays(x.year,x.month,x.day,!!x.intercalation);if(c<=0)return{cheongan:{year:0,month:0,day:0},ganji:{year:0,month:0,day:0}};let e=d.KOREAN_LUNAR_BASE_YEAR,a=d.KOREAN_CHEONGAN.length,b=d.KOREAN_GANJI.length,r=x.month+12*(x.year-e);return{cheongan:{year:(x.year+i.YEAR_CHEONGAN-e)%a,month:(r+i.MONTH_CHEONGAN)%a,day:(c+i.DAY_CHEONGAN)%a},ganji:{year:(x.year+i.YEAR_GANJI-e)%b,month:(r+i.MONTH_GANJI)%b,day:(c+i.DAY_GANJI)%b}}}getGapJaIndex(){return this.computeGapJa()}getGapja(x){let c=this.getGapJaIndex(),e=x?d.CHINESE_CHEONGAN:d.KOREAN_CHEONGAN,a=x?d.CHINESE_GANJI:d.KOREAN_GANJI,b=x?d.CHINESE_GAPJA_UNIT:d.KOREAN_GAPJA_UNIT,r=x?`${d.INTERCALATION_STR[1]}${d.CHINESE_GAPJA_UNIT[1]}`:`${d.INTERCALATION_STR[0]}${d.KOREAN_GAPJA_UNIT[1]}`;return{year:`${e[c.cheongan.year]}${a[c.ganji.year]}${b[0]}`,month:`${e[c.cheongan.month]}${a[c.ganji.month]}${b[1]}`,day:`${e[c.cheongan.day]}${a[c.ganji.day]}${b[2]}`,intercalation:this.lunarCalendar.intercalation?r:""}}getKoreanGapja(){return this.getGapja()}getChineseGapja(){return this.getGapja(!0)}getLunarCalendar(){return{...this.lunarCalendar}}getSolarCalendar(){return{...this.solarCalendar}}};return m(L);})();
// --- 라이브러리 끝 ---
const KoreanLunarCalendar = __KLC.default;
const lunarCal = new KoreanLunarCalendar();
const lunarCache = new Map();

// 양력 'YYYY-MM-DD' → { year, month, day, leap } (지원 범위: 1000년 ~ 2050년)
export function toLunar(s) {
  if (lunarCache.has(s)) return lunarCache.get(s);
  const [y, m, d] = String(s).split('-').map(Number);
  let r = null;
  if (lunarCal.setSolarDate(y, m, d)) {
    const l = lunarCal.getLunarCalendar();
    r = { year: l.year, month: l.month, day: l.day, leap: !!l.intercalation };
  }
  lunarCache.set(s, r);
  return r;
}

// 음력 → 양력 'YYYY-MM-DD' (없는 날짜면 null)
export function toSolar(ly, lm, ld, leap = false) {
  if (!lunarCal.setLunarDate(Number(ly), Number(lm), Number(ld), !!leap)) return null;
  const s = lunarCal.getSolarCalendar();
  return `${s.year}-${pad2(s.month)}-${pad2(s.day)}`;
}

// 매년 반복용: 그해 그 달에 30일이 없으면 29일로 계산
export const toSolarLoose = (ly, lm, ld, leap = false) =>
  toSolar(ly, lm, ld, leap) || (Number(ld) === 30 ? toSolar(ly, lm, 29, leap) : null);

export function lunarLabel(s, withLeap = true) {
  const l = toLunar(s);
  return l ? `${withLeap && l.leap ? '윤' : ''}${l.month}월 ${l.day}일` : '';
}

/* ================= 공휴일 ================= */
// 선거일·임시공휴일처럼 해마다 따로 정해지는 날 (공공데이터포털 키가 있으면 그쪽이 우선)
const EXTRA_HOLIDAYS = {
  '2017-05-09': '대통령선거',
  '2017-10-02': '임시공휴일',
  '2018-06-13': '지방선거',
  '2020-04-15': '국회의원선거',
  '2020-08-17': '임시공휴일',
  '2022-03-09': '대통령선거',
  '2022-06-01': '지방선거',
  '2023-10-02': '임시공휴일',
  '2024-04-10': '국회의원선거',
  '2024-10-01': '임시공휴일',
  '2025-01-27': '임시공휴일',
  '2025-06-03': '대통령선거',
  '2026-06-03': '지방선거',
};

// 관공서 공휴일 규정에 따른 계산 (설·추석·부처님오신날은 음력, 대체공휴일 포함)
export function calcHolidays(year) {
  const map = new Map();
  const add = (d, name) => {
    if (!d || d.slice(0, 4) !== String(year)) return;
    if (!map.has(d)) map.set(d, []);
    if (!map.get(d).includes(name)) map.get(d).push(name);
  };
  const S = (m, d) => `${year}-${pad2(m)}-${pad2(d)}`;

  add(S(1, 1), '신정');
  const seol = toSolar(year, 1, 1);
  if (seol) {
    add(addDays(seol, -1), '설날 연휴');
    add(seol, '설날');
    add(addDays(seol, 1), '설날 연휴');
  }
  add(S(3, 1), '삼일절');
  if (year >= 2026) add(S(5, 1), '노동절');
  add(S(5, 5), '어린이날');
  const buddha = toSolar(year, 4, 8);
  if (buddha) add(buddha, '부처님오신날');
  add(S(6, 6), '현충일');
  if (year >= 2026 || year <= 2007) add(S(7, 17), '제헌절');
  add(S(8, 15), '광복절');
  const chuseok = toSolar(year, 8, 15);
  if (chuseok) {
    add(addDays(chuseok, -1), '추석 연휴');
    add(chuseok, '추석');
    add(addDays(chuseok, 1), '추석 연휴');
  }
  add(S(10, 3), '개천절');
  add(S(10, 9), '한글날');
  add(S(12, 25), '성탄절');
  for (const [d, name] of Object.entries(EXTRA_HOLIDAYS)) if (d.startsWith(`${year}-`)) add(d, name);

  // 대체공휴일: 설·추석은 일요일이나 다른 공휴일과 겹칠 때,
  // 어린이날·국경일·부처님오신날·성탄절·노동절은 토/일요일이나 다른 공휴일과 겹칠 때
  const kindOf = (name) => {
    if (name.startsWith('설날') || name.startsWith('추석')) return year >= 2014 ? 'sun' : null;
    if (name === '어린이날') return year >= 2014 ? 'wk' : null;
    if (['삼일절', '광복절', '개천절', '한글날'].includes(name)) return year >= 2021 ? 'wk' : null;
    if (['부처님오신날', '성탄절'].includes(name)) return year >= 2023 ? 'wk' : null;
    if (['노동절', '제헌절'].includes(name)) return year >= 2026 ? 'wk' : null;
    return null;
  };
  const isOff = (d) => map.has(d) || weekday(d) === 0 || weekday(d) === 6;
  for (const d of [...map.keys()].sort()) {
    const names = map.get(d);
    const kinds = names.map(kindOf).filter(Boolean);
    if (!kinds.length) continue;
    const w = weekday(d);
    let need = 0;
    if (w === 0) need = kinds.length;
    else if (w === 6) need = kinds.filter((k) => k === 'wk').length;
    else need = names.length - 1;
    for (let i = 0; i < need; i++) {
      let x = addDays(d, 1);
      while (isOff(x)) x = addDays(x, 1);
      add(x, '대체공휴일');
    }
  }
  return map;
}

function holidayName(raw) {
  const n = String(raw || '').trim();
  if (n === '1월1일') return '신정';
  if (n === '기독탄신일') return '성탄절';
  if (/부처님|석가/.test(n)) return '부처님오신날';
  if (/근로자|노동절/.test(n)) return '노동절';
  if (/지방선거/.test(n)) return '지방선거';
  if (/대통령선거/.test(n)) return '대통령선거';
  if (/국회의원선거/.test(n)) return '국회의원선거';
  return n;
}

const holidayCache = new Map();
// { map: Map<'YYYY-MM-DD', 이름[]>, source: 'api' | 'calc', error }
export function holidaysForYear(year) {
  if (!holidayCache.has(year)) {
    holidayCache.set(
      year,
      (async () => {
        const fallback = { map: calcHolidays(year), source: 'calc', error: '' };
        try {
          const r = await api(`/holidays?year=${year}`);
          if (r && Array.isArray(r.items) && r.items.length) {
            const map = new Map();
            for (const it of r.items) {
              const name = holidayName(it.name);
              if (!map.has(it.date)) map.set(it.date, []);
              if (!map.get(it.date).includes(name)) map.get(it.date).push(name);
            }
            return { map, source: 'api', error: r.error || '' };
          }
          return { ...fallback, error: (r && r.error) || '' };
        } catch (err) {
          return { ...fallback, error: err.message };
        }
      })()
    );
  }
  return holidayCache.get(year);
}

/* ================= 가족 정보 ================= */
// me: 로그인한 사람 { email, admin, member_id, name, perms: { ledger, route } } — 서버가 알려 줍니다.
// 화면 파일 버전 (업데이트 zip마다 올려요). 서버(worker.js)의 VERSION과 같으면 둘 다 최신이에요.
// 기능 켜기·끄기: 관리자가 ⚙에서 정한 값(feat_이름), 없으면 이 설치의 기본값(PERSONAL.features)
export const feat = (k) => {
  const v = store.settings && store.settings['feat_' + k];
  if (v === '1' || v === '0') return v === '1';
  const own = PERSONAL.features || {};
  return k in own ? !!own[k] : !!DEFAULT_FEAT[k];
};
const DEFAULT_FEAT = { remind: 1 }; // 처음부터 켜 두는 기능
// 탭 보이기: 내 탭(이 휴대폰)에 정한 게 있으면 그걸, 없으면 가족 기본값
export const TAB_NAMES = { weekly: '스케쥴', trip: '여행', home: '길찾기', med: '의료비/쿠폰', scrap: '스크랩' };
export const hiddenTabs = () => {
  const parse = (s) => {
    try {
      const a = JSON.parse(s || '[]');
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  };
  const mine = storageGet('my_tabs_hidden', '');
  return new Set(mine ? parse(mine) : parse(store.settings && store.settings.tabs_hidden));
};
export const APP_VERSION = '2026.12.29-e';

export const store = {
  me: { email: '', admin: false, member_id: '', name: '', perms: { ledger: false, route: false, edit: false, health: false } },
  members: [],
  accounts: [],
  settings: { card_cycle_start: '14' },
  features: {},
  version: '',
};
// 권한 확인: can('ledger') = 가계부를 볼 수 있는가, can('route') = 동선을 볼 수 있는가,
// can('edit') = 등록·수정·삭제를 할 수 있는가 (아니면 보기만)
// (화면을 가리는 용도예요. 실제 차단은 서버가 합니다.)
export const can = (perm) => !!(store.me && store.me.perms && store.me.perms[perm]);

export async function loadBootstrap() {
  // 첫 화면이 미리 받기 시작한 자료가 있으면 그걸 써요 (안 되면 다시 받아요)
  let data = null;
  const pre = window.__boot;
  window.__boot = null;
  if (pre) {
    try {
      const res = await pre;
      if (res && res.ok && (res.headers.get('content-type') || '').includes('application/json')) data = await res.json();
    } catch {
      data = null;
    }
  }
  Object.assign(store, data || (await api('/bootstrap')));
  store.accounts = store.accounts || [];
  store.settings = { card_cycle_start: '14', ...(store.settings || {}) };
  return store;
}
export const memberById = (id) => store.members.find((m) => m.id === id);
export function whoLabel(email) {
  if (!email) return '';
  const m = store.members.find((x) => x.email && x.email === email);
  return m ? `${m.emoji} ${m.name}` : email.split('@')[0];
}

// '누구' 값: 빈 값이면 가족, 'a,b'면 그 사람들 (없는 사람은 빼고)
export const parseWho = (v) =>
  (Array.isArray(v) ? v : String(v || '').split(','))
    .map((s) => String(s).trim())
    .filter((id) => id && id !== 'family' && memberById(id));

export function whoBadges(v) {
  const ids = parseWho(v);
  if (!ids.length) return '<span class="who fam">🏠 가족</span>';
  return ids
    .map(memberById)
    .map((m) => `<span class="who" style="--c:${esc(m.color)}">${esc(m.emoji)} ${esc(m.name)}</span>`)
    .join('');
}
export const whoText = (v) => {
  const ids = parseWho(v);
  return ids.length ? ids.map((id) => memberById(id).name).join('·') : '가족';
};

// 가족(하나만) 또는 사람(여러 명) 고르기. '가족'을 누르면 사람 선택이 풀리고,
// 사람을 고르면 '가족'이 풀립니다. 아무도 안 고르면 다시 '가족'.
export function whoPicker(initial = '') {
  const el = document.createElement('div');
  el.className = 'chips who-picker';
  el.setAttribute('role', 'group');
  let sel = parseWho(initial);
  const render = () => {
    el.innerHTML =
      `<button type="button" class="chip fam" data-who="" aria-pressed="${!sel.length}">🏠 가족</button>` +
      store.members
        .map(
          (m) =>
            `<button type="button" class="chip" data-who="${esc(m.id)}" style="--c:${esc(m.color)}" aria-pressed="${sel.includes(m.id)}"><span class="dot"></span>${esc(m.emoji)} ${esc(m.name)}</button>`
        )
        .join('');
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-who]');
    if (!b) return;
    const id = b.dataset.who;
    if (!id) sel = [];
    else sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
    // 고른 순서가 아니라 가족 순서대로
    sel = store.members.map((m) => m.id).filter((x) => sel.includes(x));
    render();
  });
  render();
  return {
    el,
    get value() {
      return [...sel];
    },
  };
}

/* ================= 데이터가 바뀌었을 때 알리기 ================= */
// 가계부·장소를 저장하면 달력과 열려 있는 목록이 함께 새로 그려지도록 합니다.
const changeListeners = new Set();
export function onDataChanged(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}
export function dataChanged(what = 'all') {
  for (const fn of [...changeListeners]) {
    try {
      fn(what);
    } catch (err) {
      console.error(err);
    }
  }
}

/* ================= 아이콘 ================= */
const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICON = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  gear: svg(
    '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'
  ),
  pin: svg('<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>'),
  wallet: svg(
    '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="11" rx="2.5"/><path d="M16 13.5h1.5"/>'
  ),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  trash: svg('<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12.2h9.4L17.5 7"/>'),
  locate: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="7"/>'),
  camera: svg('<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.3"/>'),
  video: svg('<rect x="3.5" y="6.5" width="12" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3z"/>'),
  image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 15.5l-5-5-9 9"/>'),
  edit: svg('<path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5z"/><path d="M14 7l3 3"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  repeat: svg('<path d="M17 3.5l3 3-3 3"/><path d="M4 11v-1.5a3 3 0 0 1 3-3h13"/><path d="M7 20.5l-3-3 3-3"/><path d="M20 13v1.5a3 3 0 0 1-3 3H4"/>'),
};

/* ================= 알림 ================= */
export function toast(msg, { sticky = false, action = null, ms = 2600 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return null;
  // 같은 문구는 하나만, 최대 두 개까지
  for (const old of Array.from(root.children)) if (old.firstChild && old.firstChild.textContent === msg) old.remove();
  while (root.children.length >= 2) root.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action.label;
    b.addEventListener('click', () => {
      action.onClick();
      el.remove();
    });
    el.appendChild(b);
  }
  root.appendChild(el);
  if (!sticky) setTimeout(() => el.remove(), ms);
  return el;
}

/* ================= 아래에서 올라오는 시트 ================= */
// 안드로이드 뒤로가기 버튼을 누르면 맨 위 시트가 닫히도록 브라우저 기록과 맞춥니다.
const sheetStack = [];

/* ================= 잠깐 다른 앱 갔다 와도 그대로 =================
   폰이 메모리가 모자라면 뒤에 있던 크롬 탭을 지웠다가 돌아올 때 새로 불러요.
   화면을 떠날 때 보던 달·날짜·스크롤·쓰던 가계부를 적어 두고, 15분 안에 다시 열리면 그대로 되살려요. */
const RESUME_KEY = 'resume';
const RESUME_MS = 15 * 60 * 1000;
const resumeParts = {};
let resumeSnap = null;
try {
  const raw = sessionStorage.getItem(RESUME_KEY) || localStorage.getItem(RESUME_KEY);
  const r = raw ? JSON.parse(raw) : null;
  if (r && Date.now() - r.at < RESUME_MS) resumeSnap = r;
} catch {
  /* 없으면 처음부터 */
}
const clearResume = () => {
  try {
    sessionStorage.removeItem(RESUME_KEY);
    localStorage.removeItem(RESUME_KEY);
  } catch {}
};
clearResume(); // 한 번 읽었으면 지워요 (다음 새로고침 때 또 되살아나지 않게)
// 다른 화면이 '떠날 때 적어 둘 것'을 알려 줘요: onResume('sch', () => ({ y, m }))
export function onResume(key, getter) {
  resumeParts[key] = getter;
}
// 되살릴 값을 한 번만 꺼내요
export function takeResumed(key) {
  if (!resumeSnap || !(key in resumeSnap)) return undefined;
  const v = resumeSnap[key];
  delete resumeSnap[key];
  return v;
}
export const isResumed = () => !!resumeSnap;
// 열린 창이 '쓰던 내용'을 남길 수 있게: keepDraft(sheet, () => ({ kind: 'money', ... }))
export function keepDraft(sheet, fn) {
  sheet.draft = fn;
}
function saveResume() {
  const o = { at: Date.now() };
  for (const [k, g] of Object.entries(resumeParts)) {
    try {
      const v = g();
      if (v !== undefined && v !== null) o[k] = v;
    } catch {}
  }
  const panel = document.querySelector('.tab-panel:not([hidden])');
  o.scroll = { win: Math.round(window.scrollY || 0), panel: panel ? Math.round(panel.scrollTop || 0) : 0 };
  for (let i = sheetStack.length - 1; i >= 0; i--) {
    const s = sheetStack[i];
    if (s.draft) {
      try {
        o.draft = s.draft();
      } catch {}
      break;
    }
  }
  try {
    const txt = JSON.stringify(o);
    sessionStorage.setItem(RESUME_KEY, txt);
    localStorage.setItem(RESUME_KEY, txt);
  } catch {}
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveResume();
    else clearResume(); // 지워지지 않고 그대로 돌아왔으면 필요 없어요
  });
  window.addEventListener('pagehide', saveResume);
}
window.addEventListener('popstate', (e) => {
  const depth = (e.state && e.state.sheet) || 0;
  while (sheetStack.length > depth) removeSheet(sheetStack[sheetStack.length - 1]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetStack.length) closeSheet(sheetStack[sheetStack.length - 1]);
});

export function openSheet({ title = '', body = '', className = '', onClose } = {}) {
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div>
    <section class="sheet ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
      <div class="sheet-grip" aria-hidden="true"></div>
      <header class="sheet-head"><h2>${esc(title)}</h2>
        <button type="button" class="icon-btn sheet-close" aria-label="닫기">${ICON.close}</button></header>
      <div class="sheet-body"></div>
    </section>`;
  const sheet = {
    wrap,
    el: wrap.querySelector('.sheet'),
    body: wrap.querySelector('.sheet-body'),
    onClose,
    setTitle(t) {
      wrap.querySelector('.sheet-head h2').textContent = t;
    },
  };
  if (typeof body === 'string') sheet.body.innerHTML = body;
  else if (body) sheet.body.appendChild(body);
  wrap.querySelector('.sheet-backdrop').addEventListener('click', () => closeSheet(sheet));
  wrap.querySelector('.sheet-close').addEventListener('click', () => closeSheet(sheet));
  root.appendChild(wrap);
  document.body.classList.add('sheet-open');
  sheetStack.push(sheet);
  history.pushState({ sheet: sheetStack.length }, '');
  requestAnimationFrame(() => wrap.classList.add('open'));
  setTimeout(() => sheet.el.focus({ preventScroll: true }), 30);
  return sheet;
}

function removeSheet(sheet) {
  const i = sheetStack.indexOf(sheet);
  if (i < 0) return;
  sheetStack.splice(i, 1);
  sheet.wrap.classList.remove('open');
  sheet.wrap.classList.add('closing');
  setTimeout(() => sheet.wrap.remove(), 200);
  if (!sheetStack.length) document.body.classList.remove('sheet-open');
  try {
    if (sheet.onClose) sheet.onClose();
  } catch (err) {
    console.error(err);
  }
}

export function closeSheet(sheet) {
  const i = sheetStack.indexOf(sheet);
  if (i < 0) return;
  const closing = sheetStack.slice(i).reverse(); // 이 시트와 그 위에 열린 시트들
  if (history.state && history.state.sheet === sheetStack.length) {
    history.go(-closing.length);
    // 뒤로가기 이벤트가 오지 않는 경우를 대비. 그사이 새로 연 시트는 건드리지 않습니다.
    setTimeout(() => closing.forEach(removeSheet), 400);
  } else {
    closing.forEach(removeSheet);
  }
}

export function confirmSheet(message, { ok = '확인', cancel = '취소', danger = false, title = '확인' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const sheet = openSheet({
      title,
      className: 'sheet-small',
      body: `<p class="confirm-msg">${esc(message)}</p>
        <div class="btn-row"><button type="button" class="btn" data-act="cancel">${esc(cancel)}</button>
        <button type="button" class="btn ${danger ? 'danger-fill' : 'primary'}" data-act="ok">${esc(ok)}</button></div>`,
      onClose: () => {
        if (!done) {
          done = true;
          resolve(false);
        }
      },
    });
    sheet.body.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act) return;
      done = true;
      resolve(act.dataset.act === 'ok');
      closeSheet(sheet);
    });
  });
}

// 여러 선택지 중 하나 고르기. 고른 key를, 닫으면 null을 돌려줍니다.
// options: [{ key, label, danger, primary }]
export function chooseSheet(message, options, { title = '선택' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const sheet = openSheet({
      title,
      className: 'sheet-small',
      body: `<p class="confirm-msg">${esc(message)}</p>
        <div class="choose-list">${options
          .map(
            (o) =>
              `<button type="button" class="btn ${o.danger ? 'danger-fill' : o.primary ? 'primary' : ''}" data-key="${esc(o.key)}">${esc(o.label)}</button>`
          )
          .join('')}<button type="button" class="btn ghost" data-key="">취소</button></div>`,
      onClose: () => {
        if (!done) {
          done = true;
          resolve(null);
        }
      },
    });
    sheet.body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      done = true;
      resolve(b.dataset.key || null);
      closeSheet(sheet);
    });
  });
}

// 버튼을 누른 동안 중복 클릭 막기
export async function busy(button, fn) {
  if (!button || button.disabled) return;
  const label = button.innerHTML;
  button.disabled = true;
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.innerHTML = label;
  }
}

/* ================= 사진·영상 업로드 ================= */
const SINGLE_LIMIT = 90 * 1024 * 1024;
const PART_SIZE = 10 * 1024 * 1024;

export function compressImage(file, max = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('압축 실패'))), 'image/jpeg', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이 브라우저에서 열 수 없는 사진 형식이에요'));
    };
    img.src = url;
  });
}

// 영상 앞부분 한 장면을 썸네일로 캡처 (실패하면 null)
export function videoThumb(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    let finished = false;
    const done = (blob) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(url);
      v.removeAttribute('src');
      resolve(blob);
    };
    setTimeout(() => done(null), 8000);
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.onloadeddata = () => {
      v.currentTime = Math.min(1, (v.duration || 1) / 2);
    };
    v.onseeked = () => {
      if (!v.videoWidth) return done(null);
      const s = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * s);
      c.height = Math.round(v.videoHeight * s);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), 'image/jpeg', 0.8);
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

async function uploadSingle({ id, kind, tripId, parentId, name, blob, mime, takenAt }) {
  const qs = new URLSearchParams({ id, kind, trip_id: tripId, name: name || '', taken_at: takenAt || '' });
  if (parentId) qs.set('parent_id', parentId);
  return api('/media?' + qs.toString(), { method: 'POST', headers: { 'content-type': mime }, body: blob });
}

// 큰 영상: 10MB 조각을 동시에 4개씩 올려요(한 줄씩보다 빨라요). 조각이 실패하면 2번까지 다시 해요.
async function uploadMultipart({ id, kind, tripId, name, file, mime, takenAt, onProgress }) {
  const { uploadId } = await api('/media/mp/create', send('POST', { id, kind, trip_id: tripId, name, mime, taken_at: takenAt }));
  const n = Math.ceil(file.size / PART_SIZE);
  const parts = new Array(n);
  let next = 1;
  let done = 0;
  const one = async (i) => {
    const chunk = file.slice((i - 1) * PART_SIZE, i * PART_SIZE);
    for (let t = 0; ; t++) {
      try {
        return await api(`/media/mp/part?id=${encodeURIComponent(id)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=${i}`, { method: 'PUT', body: chunk });
      } catch (err) {
        if (t >= 2) throw err;
        await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
      }
    }
  };
  const worker = async () => {
    while (next <= n) {
      const i = next++;
      parts[i - 1] = await one(i);
      done++;
      onProgress(`영상 ${Math.round((done / n) * 100)}% (${done}/${n})`);
    }
  };
  onProgress(`영상 0% (0/${n})`);
  await Promise.all(Array.from({ length: Math.min(4, n) }, worker));
  await api('/media/mp/complete', send('POST', { id, uploadId, parts, kind, trip_id: tripId, name, mime, size: file.size, taken_at: takenAt }));
}

// 장소 기록 하나에 사진/영상 여러 개 올리기. 실패한 파일 이름 목록을 돌려줍니다.
// onFile: 한 파일이 올라갈 때마다 불러요(화면에 바로 보이게)
export async function uploadVisitMedia(tripId, files, onProgress = () => {}, onFile = () => {}) {
  const failed = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const takenAt = new Date(f.lastModified || Date.now()).toISOString();
    const head = files.length > 1 ? `${i + 1}/${files.length} · ` : '';
    onProgress(`${head}올리는 중`);
    try {
      if (f.type.startsWith('image/')) {
        const blob = await compressImage(f);
        const imageId = uid();
        await uploadSingle({ id: imageId, kind: 'image', tripId, name: f.name, blob, mime: 'image/jpeg', takenAt });
        // 목록·달력용 작은 썸네일(긴 변 320px)도 같이 올려요. 실패해도 사진은 그대로예요.
        try {
          const small = await compressImage(f, 320, 0.72);
          await uploadSingle({ id: uid(), kind: 'thumb', tripId, parentId: imageId, name: f.name, blob: small, mime: 'image/jpeg' });
        } catch {
          /* 썸네일 없이도 괜찮아요 */
        }
      } else if (f.type.startsWith('video/')) {
        const videoId = uid();
        const thumb = await videoThumb(f);
        if (thumb) await uploadSingle({ id: uid(), kind: 'thumb', tripId, parentId: videoId, name: f.name, blob: thumb, mime: 'image/jpeg' });
        const mime = f.type || 'video/mp4';
        const meta = { id: videoId, kind: 'video', tripId, name: f.name, mime, takenAt };
        // 20MB 넘는 영상은 조각으로 나눠 동시에 올려요
        if (f.size <= 20 * 1024 * 1024) await uploadSingle({ ...meta, blob: f });
        else await uploadMultipart({ ...meta, file: f, onProgress: (m) => onProgress(`${head}${m}`) });
      } else {
        failed.push(`${f.name} (지원하지 않는 형식)`);
        continue;
      }
      onFile(f);
    } catch (err) {
      failed.push(`${f.name} (${err.message})`);
    }
  }
  return failed;
}

// ---------- 뒤에서 올리기: 저장하고 바로 다른 화면으로 가도 계속 올려요 ----------
// 앱(이 탭)을 닫거나 새로고침하면 멈춰요. 그래서 올리는 동안 아래에 진행 막대를 보여 주고, 닫으려 하면 물어봐요.
const BG = { jobs: [], busy: false, bar: null, wake: null };
const BG_CSS = `.bg-up{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:30;max-width:min(92vw,520px);
  display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:var(--ink);color:var(--paper);font-size:13px;font-weight:600;box-shadow:var(--shadow)}
.bg-up .sp{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:bgspin 1s linear infinite;flex:none}
.bg-up .tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes bgspin{to{transform:rotate(360deg)}}`;
function drawBg() {
  if (!BG.busy) {
    if (BG.bar) BG.bar.remove();
    BG.bar = null;
    return;
  }
  injectStyle('bg-up-css', BG_CSS);
  if (!BG.bar) {
    BG.bar = document.createElement('div');
    BG.bar.className = 'bg-up';
    BG.bar.setAttribute('role', 'status');
    document.body.appendChild(BG.bar);
  }
  const j = BG.jobs[0];
  const more = BG.jobs.length - 1;
  BG.bar.innerHTML = `<span class="sp" aria-hidden="true"></span><span class="tx">📤 ${esc(j ? j.label : '')} · ${esc(j && j.msg ? j.msg : '준비 중')}${more > 0 ? ` · 대기 ${more}곳` : ''} · 앱을 닫지 마세요</span>`;
}
async function keepAwake(on) {
  try {
    if (on && !BG.wake && navigator.wakeLock && document.visibilityState === 'visible') BG.wake = await navigator.wakeLock.request('screen');
    if (!on && BG.wake) {
      await BG.wake.release();
      BG.wake = null;
    }
  } catch {
    BG.wake = null;
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (BG.busy && document.visibilityState === 'visible') {
      BG.wake = null;
      keepAwake(true);
    }
  });
if (typeof window !== 'undefined')
  window.addEventListener('beforeunload', (e) => {
    if (BG.busy) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
export const isUploading = () => BG.busy;
export function uploadInBackground(tripId, files, label = '장소') {
  if (!files || !files.length) return;
  BG.jobs.push({ tripId, files, label, msg: '' });
  if (!BG.busy) runBg();
  else drawBg();
}
async function runBg() {
  BG.busy = true;
  keepAwake(true);
  drawBg();
  while (BG.jobs.length) {
    const j = BG.jobs[0];
    const failed = await uploadVisitMedia(
      j.tripId,
      j.files,
      (m) => {
        j.msg = m;
        drawBg();
      },
      () => dataChanged('visits')
    );
    BG.jobs.shift();
    toast(failed.length ? `'${j.label}' 올리지 못한 파일: ${failed.join(', ')}` : `'${j.label}' 사진·영상 ${j.files.length}개를 다 올렸어요`, { ms: failed.length ? 7000 : 3000 });
    dataChanged('visits');
  }
  BG.busy = false;
  keepAwake(false);
  drawBg();
}

// 휴대폰에서 바로 찍은 사진·영상은 갤러리에 저장되지 않아서,
// 원본을 내려받기(다운로드 폴더)로 한 장 더 저장합니다. 갤러리 앱의 'Download' 앨범에 보여요.
export function saveToDevice(file) {
  try {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    const ext = (file.name && file.name.includes('.') ? file.name.split('.').pop() : '') || (file.type.startsWith('video/') ? 'mp4' : 'jpg');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = `${file.type.startsWith('video/') ? 'VID' : 'IMG'}_${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 4000);
    return true;
  } catch {
    return false;
  }
}

// 사진·영상 크게 보기: 좌우로 밀어서 넘기기, 화살표 키, 뒤로가기로 닫기
let viewerClose = null;
window.addEventListener('popstate', (e) => {
  if (viewerClose && !(e.state && e.state.viewer)) viewerClose(true);
});

export function openViewer(items, startIndex = 0) {
  if (!items || !items.length) return;
  let i = Math.max(0, Math.min(startIndex, items.length - 1));
  const wrap = document.createElement('div');
  wrap.className = 'viewer';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', '사진 보기');
  wrap.innerHTML = `<button type="button" class="viewer-close icon-btn" aria-label="닫기">${ICON.close}</button>
    <button type="button" class="viewer-prev icon-btn" aria-label="이전">${ICON.left}</button>
    <div class="viewer-stage"><div class="viewer-item"></div></div>
    <button type="button" class="viewer-next icon-btn" aria-label="다음">${ICON.right}</button>
    <div class="viewer-count num"></div>`;
  const stage = wrap.querySelector('.viewer-stage');
  let item = wrap.querySelector('.viewer-item');
  const html = (it) =>
    it.kind === 'video'
      ? `<video src="/api/media/${esc(it.id)}" controls playsinline preload="metadata"${it.thumb ? ` poster="/api/media/${esc(it.thumb)}"` : ''}></video>`
      : `<img src="${esc(it.src || `/api/media/${it.id}`)}" alt="${esc(it.name || '')}" draggable="false">`;
  const show = (dir = 0) => {
    const next = document.createElement('div');
    next.className = 'viewer-item';
    next.innerHTML = html(items[i]);
    if (dir) {
      next.style.transform = `translateX(${dir * 100}%)`;
      stage.appendChild(next);
      const old = item;
      requestAnimationFrame(() => {
        old.style.transition = next.style.transition = 'transform .22s ease';
        old.style.transform = `translateX(${-dir * 100}%)`;
        next.style.transform = 'translateX(0)';
        old.querySelector('video')?.pause();
        setTimeout(() => old.remove(), 260);
      });
    } else {
      stage.replaceChildren(next);
    }
    item = next;
    Z = { s: 1, tx: 0, ty: 0 };
    wrap.querySelector('.viewer-count').textContent = `${i + 1} / ${items.length}`;
    wrap.querySelector('.viewer-prev').hidden = i === 0;
    wrap.querySelector('.viewer-next').hidden = i === items.length - 1;
  };
  const go = (d) => {
    const n = i + d;
    if (n < 0 || n >= items.length) return false;
    i = n;
    show(d);
    return true;
  };
  const close = (fromPop = false) => {
    wrap.remove();
    document.removeEventListener('keydown', onKey, true);
    viewerClose = null;
    if (!fromPop) history.back();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  };

  // ---- 확대·축소: 두 손가락 벌리기/오므리기, 두 번 톡 치기, (PC) 마우스 휠 ----
  // 사진 좌표: 화면 위치 = 원래 자리(L,T) + 이동(tx,ty) + 배율(s) × 사진 안 위치
  let Z = { s: 1, tx: 0, ty: 0 };
  const img = () => item && item.querySelector('img');
  const applyZ = (anim = false) => {
    const im = img();
    if (!im) return;
    im.style.transformOrigin = '0 0';
    im.style.transition = anim ? 'transform .2s ease' : 'none';
    im.style.transform = Z.s === 1 && !Z.tx && !Z.ty ? '' : `translate(${Z.tx}px, ${Z.ty}px) scale(${Z.s})`;
  };
  const base = () => {
    const im = img();
    const r = im.getBoundingClientRect();
    return { L: r.left - Z.tx, T: r.top - Z.ty, w: im.offsetWidth, h: im.offsetHeight };
  };
  // 확대한 사진이 화면 밖으로 날아가지 않게 (작으면 가운데로)
  const clampZ = () => {
    const im = img();
    if (!im) return;
    if (Z.s <= 1.02) {
      Z = { s: 1, tx: 0, ty: 0 };
      return;
    }
    const { L, T, w, h } = base();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const fit = (len, start, view, t) => (len <= view ? (view - len) / 2 - start : Math.min(-start, Math.max(view - start - len, t)));
    Z.tx = fit(Z.s * w, L, vw, Z.tx);
    Z.ty = fit(Z.s * h, T, vh, Z.ty);
  };
  const zoomAt = (x, y, s1) => {
    const im = img();
    if (!im) return;
    const { L, T } = base();
    const px = (x - L - Z.tx) / Z.s;
    const py = (y - T - Z.ty) / Z.s;
    Z.s = Math.min(5, Math.max(1, s1));
    Z.tx = x - L - Z.s * px;
    Z.ty = y - T - Z.s * py;
  };

  // 손가락으로 밀기(넘기기) · 확대 중에는 끌어서 보기
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dragging = false;
  let pinch = null;
  let pan = null;
  let lastTap = { t: 0, x: 0, y: 0 };
  let touchAt = 0; // 손가락으로 만진 직후의 마우스 더블클릭(휴대폰이 따라 보내는 것)은 무시해요
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  stage.addEventListener(
    'touchstart',
    (e) => {
      touchAt = Date.now();
      if (e.touches.length === 2 && img()) {
        dragging = false;
        pan = null;
        item.style.transform = 'translateX(0)';
        const m = mid(e.touches);
        const { L, T } = base();
        pinch = { d0: dist(e.touches) || 1, s0: Z.s, px: (m.x - L - Z.tx) / Z.s, py: (m.y - T - Z.ty) / Z.s, L, T };
        return;
      }
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      // 두 번 톡: 확대 ↔ 원래대로
      const now = Date.now();
      if (img() && now - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
        lastTap.t = 0;
        if (Z.s > 1.02) Z = { s: 1, tx: 0, ty: 0 };
        else {
          zoomAt(t.clientX, t.clientY, 2.5);
          clampZ();
        }
        applyZ(true);
        dragging = false;
        return;
      }
      lastTap = { t: now, x: t.clientX, y: t.clientY };
      if (Z.s > 1.02) {
        pan = { x: t.clientX, y: t.clientY, tx: Z.tx, ty: Z.ty };
        return;
      }
      sx = t.clientX;
      sy = t.clientY;
      dx = 0;
      dragging = true;
      item.style.transition = 'none';
    },
    { passive: true }
  );
  stage.addEventListener(
    'touchmove',
    (e) => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const m = mid(e.touches);
        Z.s = Math.min(5, Math.max(1, pinch.s0 * (dist(e.touches) / pinch.d0)));
        Z.tx = m.x - pinch.L - Z.s * pinch.px;
        Z.ty = m.y - pinch.T - Z.s * pinch.py;
        applyZ();
        return;
      }
      if (pan && e.touches.length === 1) {
        e.preventDefault();
        Z.tx = pan.tx + e.touches[0].clientX - pan.x;
        Z.ty = pan.ty + e.touches[0].clientY - pan.y;
        applyZ();
        return;
      }
      if (!dragging) return;
      dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > Math.abs(dx) * 1.2 && Math.abs(dx) < 20) return;
      const edge = (dx > 0 && i === 0) || (dx < 0 && i === items.length - 1);
      item.style.transform = `translateX(${edge ? dx / 3 : dx}px)`;
    },
    { passive: false }
  );
  stage.addEventListener('touchend', (e) => {
    if (pinch || pan) {
      if (e.touches.length === 0 || (pinch && e.touches.length < 2)) {
        pinch = null;
        pan = null;
        clampZ();
        applyZ(true);
        // 손가락 하나가 남아 있으면 이어서 끌기
        if (e.touches.length === 1 && Z.s > 1.02) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: Z.tx, ty: Z.ty };
      }
      return;
    }
    if (!dragging) return;
    dragging = false;
    const w = stage.clientWidth || 360;
    if (Math.abs(dx) > Math.min(80, w * 0.18) && go(dx < 0 ? 1 : -1)) return;
    item.style.transition = 'transform .18s ease';
    item.style.transform = 'translateX(0)';
  });
  // PC: 휠로 확대·축소, 확대한 상태에서 끌기
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!img()) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Z.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
      clampZ();
      applyZ();
    },
    { passive: false }
  );
  stage.addEventListener('dblclick', (e) => {
    if (!img() || Date.now() - touchAt < 1000) return;
    if (Z.s > 1.02) Z = { s: 1, tx: 0, ty: 0 };
    else {
      zoomAt(e.clientX, e.clientY, 2.5);
      clampZ();
    }
    applyZ(true);
  });
  let mpan = null;
  stage.addEventListener('mousedown', (e) => {
    if (Date.now() - touchAt < 1000) return;
    if (Z.s > 1.02) mpan = { x: e.clientX, y: e.clientY, tx: Z.tx, ty: Z.ty };
  });
  window.addEventListener('mousemove', (e) => {
    if (!mpan) return;
    Z.tx = mpan.tx + e.clientX - mpan.x;
    Z.ty = mpan.ty + e.clientY - mpan.y;
    applyZ();
  });
  window.addEventListener('mouseup', () => {
    if (!mpan) return;
    mpan = null;
    clampZ();
    applyZ(true);
  });

  wrap.querySelector('.viewer-close').onclick = () => close();
  wrap.querySelector('.viewer-prev').onclick = () => go(-1);
  wrap.querySelector('.viewer-next').onclick = () => go(1);
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(wrap);
  history.pushState({ sheet: sheetStack.length, viewer: true }, '');
  viewerClose = close;
  show();
}
