// 나의 기록장 — 의료비/쿠폰 탭 (med.js)
// 위: 쿠폰 (사진·바코드·만료일). 아래: 병원비 청구 (서류 사진 → 자동 입력 → 회사 청구·실비 청구 따로 관리)
// 가계부 권한이 있는 사람만 봐요.
import { $, $$, esc, uid, won, api, send, injectStyle, openSheet, closeSheet, confirmSheet, chooseSheet, busy, toast, store, can, compressImage, todayStr, daysBetween, storageGet, storageSet, openViewer, memberById, feat } from './core.js';
import { parseMed, mergeMed, parseCoupon, medTotals, companySupport, DOC_TYPES, isReceipt, toNum, FAMILY_FLOOR, CO_TAX, groupMedDocs } from './medparse.js';

const CSS = `
.md{max-width:900px;margin:0 auto;padding:6px 6px 120px;display:grid;gap:16px}
.md-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.md-head h1{margin:0;font-size:26px;letter-spacing:-.01em}
.md-head .q{font-size:12px;color:var(--ink-3)}
.md-sec{border:1px solid var(--rule);border-radius:18px;background:var(--sheet);padding:12px 12px 10px;display:grid;gap:10px;min-width:0}
.md-sec > header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.md-sec > header h2{margin:0;font-size:18px}
.md-sec > header h2 small{font-size:13px;color:var(--ink-3);font-weight:600;margin-left:4px}
.md-tools{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;align-items:center}
.md-tools::-webkit-scrollbar{display:none}
.md-chip{appearance:none;flex:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 11px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.md-chip[aria-pressed="true"]{background:var(--jade);border-color:var(--jade);color:var(--jade-ink)}
.md-chip.sw{margin-left:auto}
.cp-list{list-style:none;margin:0;padding:0 2px 0 0;display:grid;gap:6px;max-height:calc(5 * 78px + 4 * 6px);overflow-y:auto;overscroll-behavior:contain}
.cp-row{appearance:none;width:100%;display:grid;grid-template-columns:54px minmax(0,1fr) auto;gap:10px;align-items:center;text-align:left;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);padding:5px 10px 5px 5px;min-height:66px;font:inherit;cursor:pointer}
.cp-row .th{width:54px;height:54px;border-radius:9px;background:var(--gold-tint);display:grid;place-items:center;font-size:24px;overflow:hidden}
.cp-row .th img{width:100%;height:100%;object-fit:cover}
.cp-row .t{font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-row .cd{display:block;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;font-weight:600;color:var(--ink-2);letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.cp-row .cd mark{background:var(--gold-tint,#fff3bf);color:var(--ink);border-radius:3px;padding:0 1px}
.cp-row.used .cd{text-decoration:line-through;color:var(--ink-3)}
.cp-row .s{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-row .r{display:grid;justify-items:end;gap:2px}
.cp-row .amt{font-weight:800;font-variant-numeric:tabular-nums;font-size:14px}
.cp-row .of{font-size:11.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.cpu{border:1px solid var(--rule);border-radius:12px;padding:10px;display:grid;gap:8px}
.cpu-sum{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.cpu-sum b{font-size:18px;font-variant-numeric:tabular-nums}
.cpu-list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.cpu-list li{display:flex;gap:8px;align-items:center;font-size:13.5px;font-variant-numeric:tabular-nums}
.cpu-list li span{flex:1;min-width:0;color:var(--ink-2)}
.cpu-list button{border:0;background:none;color:var(--ink-3);font-size:16px;cursor:pointer;padding:2px 6px}
.cpu-add{display:grid;grid-template-columns:1.1fr 1fr;gap:6px}
.cpu-add input{font:inherit;font-size:15px;padding:8px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);min-width:0}
.cpu-add .memo{grid-column:1/-1}
.cpu-add button{grid-column:1/-1}
.dday{font-size:12px;font-weight:700;border-radius:999px;padding:1px 8px;background:var(--jade-tint);color:var(--jade);white-space:nowrap}
.dday.soon{background:var(--warn-tint);color:var(--warn)}
.dday.over{background:var(--danger-tint);color:var(--danger-ink)}
.dday.none{background:var(--rule);color:var(--ink-3)}
.cp-find input{width:100%;box-sizing:border-box;border:1px solid var(--rule);border-radius:10px;padding:8px 10px;font:inherit;font-size:15px;background:var(--paper);color:var(--ink)}
.md-empty{margin:0;padding:14px 4px;color:var(--ink-3);font-size:14px;text-align:center}
.md-sum{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
@media (max-width:520px){.md-sum{grid-template-columns:1fr}}
.ms-card{border-radius:12px;background:var(--paper);padding:8px 10px;display:grid;gap:4px}
.ms-card h4{margin:0;font-size:13.5px}
.ms-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.ms-3 p{margin:0;display:grid;gap:0;min-width:0}
.ms-3 span{font-size:11.5px;color:var(--ink-3)}
.ms-3 b{font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ms-3 small{font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-list{list-style:none;margin:0;padding:0 2px 0 0;display:grid;gap:8px;overflow-y:auto;overscroll-behavior:contain}
.mc-card,.cp-row{position:relative;overflow:hidden}
.mc-card.done,.cp-row.used{opacity:.7}
.stamps{position:absolute;right:10px;top:7px;display:flex;gap:5px;pointer-events:none}
.stamp2{transform:rotate(-6deg);border:2px solid;border-radius:7px;padding:0 6px;font-weight:900;font-size:12px;letter-spacing:.06em;opacity:.82;background:color-mix(in srgb,var(--paper) 72%,transparent);white-space:nowrap}
.stamp2.co{color:#1c6dd0;border-color:#1c6dd0}
.stamp2.ins{color:#d6336c;border-color:#d6336c}
.stamp{position:absolute;right:12px;top:50%;transform:translateY(-50%) rotate(-14deg);border:2.5px solid #d6336c;color:#d6336c;border-radius:8px;padding:1px 9px;font-weight:900;font-size:17px;letter-spacing:.12em;opacity:.8;pointer-events:none;background:color-mix(in srgb,var(--paper) 70%,transparent)}
.mc-card{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);border-radius:14px;background:var(--paper);color:var(--ink);padding:10px 12px;font:inherit;cursor:pointer;display:grid;gap:5px}
.mc-card .l1{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;color:var(--ink-2)}
.mc-card .l2{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.mc-card .l2 b{font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-card .l2 .amt{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
.mc-card .l3{display:flex;gap:6px;flex-wrap:wrap}
.st{font-size:12px;font-weight:700;border-radius:8px;padding:2px 8px;white-space:nowrap;background:var(--rule);color:var(--ink-2)}
.st.todo{background:var(--warn-tint);color:var(--warn)}
.st.wait{background:var(--violet-tint);color:var(--violet)}
.st.done{background:var(--jade-tint);color:var(--jade)}
.st.off{background:transparent;border:1px dashed var(--rule-strong);color:var(--ink-3)}
.who-b{font-size:12px;font-weight:700;border-radius:999px;padding:1px 8px;background:color-mix(in srgb,var(--c,var(--ink-3)) 16%,var(--sheet));color:var(--ink)}
/* 입력 시트 */
.mf{display:grid;gap:14px}
.mf h3{margin:4px 0 0;font-size:14px;color:var(--ink-2);display:flex;align-items:center;gap:6px}
.mf .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.mf .grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
@media (max-width:420px){.mf .grid4{grid-template-columns:repeat(2,minmax(0,1fr))}}
.mf .field input.auto,.mf .field select.auto{border-color:var(--violet);background:color-mix(in srgb,var(--violet) 6%,var(--sheet))}
.mf .money{text-align:right;font-variant-numeric:tabular-nums}
.mf .box{border:1px solid var(--rule);border-radius:14px;padding:10px;display:grid;gap:8px;background:var(--paper)}
.mf .box.np{background:transparent}
.mf .tot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.mf .tot div{border-radius:12px;background:var(--sheet);border:1px solid var(--rule);padding:8px 10px;display:grid}
.mf .tot span{font-size:12px;color:var(--ink-3)}
.mf .tot b{font-size:18px;font-variant-numeric:tabular-nums}
.mf .elig{border-radius:12px;padding:9px 11px;font-size:13.5px;line-height:1.5}
.mf .elig.ok{background:var(--jade-tint)}
.mf .elig.no{background:var(--rule)}
.mf .elig b{font-size:16px}
.mf .ck{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink-2)}
.mf .ocr{font-size:13px;color:var(--violet);margin:0;min-height:18px}
.docs{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.doc{flex:none;width:96px;display:grid;gap:4px}
.doc .ph{position:relative;width:96px;height:96px;border-radius:10px;overflow:hidden;border:1px solid var(--rule);background:var(--paper);padding:0;cursor:pointer}
.doc .ph img{width:100%;height:100%;object-fit:cover;display:block}
.doc .ph .x{position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:14px;display:grid;place-items:center}
.doc .ph .busy{position:absolute;inset:0;background:rgba(0,0,0,.45);color:#fff;font-size:12px;display:grid;place-items:center}
.doc select{min-height:34px;padding:2px 4px;font-size:12px;border-radius:8px}
.doc.add .ph{display:grid;place-items:center;font-size:13px;color:var(--ink-2);border-style:dashed}
.cpf-photo{position:relative;border-radius:14px;overflow:hidden;border:1px solid var(--rule);background:var(--paper)}
.cpf-photo img{display:block;width:100%;max-height:58vh;object-fit:contain;background:#fff}
.cpf-code{font-family:ui-monospace,Menlo,monospace;font-size:20px;letter-spacing:.06em;text-align:center;padding:8px;border-radius:12px;background:var(--paper);word-break:break-all}
.mf .row-act{display:flex;gap:8px;flex-wrap:wrap}
.mf .row-act .btn{flex:1}
.mf .qbar{display:flex;align-items:center;justify-content:space-between;gap:8px;border-radius:12px;background:var(--violet-tint);color:var(--violet);padding:8px 12px;font-size:13.5px;font-weight:700}
.cp-hb{display:flex;gap:6px}
.confirm-msg{white-space:pre-line}
.med-dup{margin:8px 0;padding:8px 10px;border-radius:10px;background:var(--gold-tint,#fff3bf);color:var(--ink);font-size:13px;line-height:1.5}
.cb-mode{display:flex;gap:6px}.cb-mode .md-chip{flex:1;min-height:38px;font-size:13.5px}
.cb-list{list-style:none;margin:8px 0 10px;padding:0;display:grid;gap:6px}
.cb-list label{display:grid;grid-template-columns:auto 56px minmax(0,1fr);gap:8px;align-items:center;border:1px solid var(--rule);border-radius:12px;background:var(--paper);padding:6px 8px;cursor:pointer}
.cb-list li.no label{opacity:.75}
.cb-list input{width:20px;height:20px;accent-color:var(--jade)}
.cb-list img{width:56px;height:56px;object-fit:cover;border-radius:8px}
.cb-list .tx{min-width:0;display:grid;gap:1px}
.cb-list .tx b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cb-list .tx small{font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cb-list .tx small.cd{font-family:ui-monospace,Menlo,Consolas,monospace;color:var(--ink-2);font-weight:600}
.cb-list li.ok .st{color:var(--jade);font-weight:700}
.cb-list li.no .st{color:var(--warn,#b35c00);font-weight:600}
.rd-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rd-list img{width:56px;height:56px;object-fit:cover;border-radius:8px;border:2px solid transparent;opacity:.45}
.rd-list img.done{opacity:1;border-color:var(--jade)}
.rd-list img.now{opacity:1;border-color:var(--violet)}
`;

// 정렬: 같은 버튼을 한 번 더 누르면 거꾸로
const SORTS = [
  ['exp', '만료일'],
  ['abc', 'ㄱㄴㄷ'],
  ['amt', '금액'],
];
const addDaysStr = (d, k) => {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + k);
  return t.toISOString().slice(0, 10);
};
let cpQuery = '';
let panel = null;
let coupons = [];
let claims = [];
let vision = null; // { ready, used, limit }
let visionOff = ''; // 'nokey' | 'quota' → 휴대폰 안 읽기로
let showUsed = false;
let medFilter = 'todo';

const mediaUrl = (id) => `/api/media/${encodeURIComponent(id)}`;
const fmtD = (s) => (s ? `${Number(s.slice(5, 7))}.${Number(s.slice(8, 10))}` : '');
const fmtYD = (s) => (s ? `${s.slice(2, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)}` : '');

export async function mount(p) {
  panel = p;
  injectStyle('med-css', CSS);
  if (!can('ledger')) {
    panel.innerHTML = '<p class="md-empty">가계부 권한이 있는 사람만 볼 수 있어요.</p>';
    return;
  }
  panel.innerHTML = `
    <div class="md">
      <header class="md-head"><h1>의료비/쿠폰</h1><span class="q"></span></header>
      <section class="md-sec" aria-label="쿠폰">
        <header><h2>🎟 쿠폰<small class="cp-n"></small></h2>${can('edit') ? '<button type="button" class="btn sm primary" data-act="cp-new">+ 쿠폰</button>' : ''}</header>
        <div class="md-tools cp-sorts" role="group" aria-label="정렬"></div>
        <div class="cp-find" hidden><input type="search" placeholder="쿠폰 이름·번호·메모로 찾기 (번호 일부만 써도 돼요)" aria-label="쿠폰 찾기" enterkeyhint="search"></div>
        <ul class="cp-list"></ul>
      </section>
      <section class="md-sec" aria-label="의료비">
        <header><h2>🏥 의료비<small class="mc-n"></small></h2>${can('edit') ? '<button type="button" class="btn sm primary" data-act="mc-new">+ 새로운 의료비</button>' : ''}</header>
        <div class="md-sum"></div>
        <div class="md-tools mc-filter" role="group" aria-label="보기"></div>
        <ul class="mc-list"></ul>
      </section>
    </div>`;
  panel.addEventListener('click', onClick);
  panel.addEventListener('input', (e) => {
    if (!e.target.closest('.cp-find')) return;
    cpQuery = e.target.value;
    drawCoupons();
  });
  await load();
}

async function load() {
  try {
    [coupons, claims, vision] = await Promise.all([api('/coupons'), api('/med'), api('/vision').catch(() => null)]);
  } catch (err) {
    toast(err.message, { sticky: true });
  }
  draw();
}

function drawQuota() {
  if (!panel) return; // 스크랩 탭에서 글자 읽기만 빌려 쓸 때
  const q = $('.md-head .q', panel);
  if (!q) return;
  if (!vision) q.textContent = '';
  else if (!vision.ready) q.textContent = '사진 읽기: 휴대폰 안에서 (Google Vision 키 없음)';
  else q.textContent = `Google 사진 읽기 이번 달 ${vision.used}/${vision.limit}장`;
}

function draw() {
  drawQuota();
  drawCoupons();
  drawClaims();
}

// ================= 쿠폰 =================
const sortKey = () => {
  const k = storageGet('cp_sort', 'exp');
  return SORTS.some(([x]) => x === k) ? k : 'exp';
};
const sortRev = () => !!storageGet('cp_rev', false);
// 일부 사용: uses = [{date, amount, memo}] → 잔액 = 금액 − 쓴 돈 합계
function cpUses(c) {
  let a = c && c.uses;
  if (typeof a === 'string') try { a = JSON.parse(a || '[]'); } catch { a = []; }
  return Array.isArray(a) ? a : [];
}
const cpSpent = (c) => cpUses(c).reduce((s, u) => s + (Number(u.amount) || 0), 0);
const cpLeft = (c) => Math.max(0, (Number(c.amount) || 0) - cpSpent(c));
function couponDday(c) {
  if (!c.expires) return { cls: 'none', text: '기한 없음' };
  const d = daysBetween(todayStr(), c.expires);
  if (d < 0) return { cls: 'over', text: `${-d}일 지남` };
  if (d === 0) return { cls: 'soon', text: '오늘까지' };
  return { cls: d <= 7 ? 'soon' : '', text: `D-${d}` };
}
// 찾기: 이름·메모·장소는 글자 그대로, 쿠폰 번호는 띄어쓰기·'-' 빼고 비교 (일부 숫자만 넣어도 찾아요)
const cpNorm = (v) => String(v || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
function cpMatch(c, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  if ([c.title, c.memo, c.place, c.code].some((v) => String(v || '').toLowerCase().includes(q))) return true;
  const n = cpNorm(q);
  return n.length >= 2 && cpNorm(c.code).includes(n);
}
// 쿠폰 번호 보기 좋게: 숫자만 길게 이어지면 4자리씩 띄워요. 찾는 부분은 굵게
function cpCodeHtml(code, query) {
  let raw = String(code || '').split('\n')[0].trim();
  if (/^\d{9,}$/.test(raw)) raw = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
  const n = cpNorm(query);
  if (n.length < 2) return esc(raw);
  // 띄어쓰기를 건너뛰며 찾은 자리를 굵게
  const idx = [];
  for (let i = 0; i < raw.length; i++) if (/[0-9a-z가-힣]/i.test(raw[i])) idx.push(i);
  const flat = idx.map((i) => raw[i].toLowerCase()).join('');
  const at = flat.indexOf(n);
  if (at < 0) return esc(raw);
  const a = idx[at];
  const b = idx[at + n.length - 1] + 1;
  return `${esc(raw.slice(0, a))}<mark>${esc(raw.slice(a, b))}</mark>${esc(raw.slice(b))}`;
}
function sortedCoupons() {
  const k = sortKey();
  const dir = sortRev() ? -1 : 1;
  const list = coupons.filter((c) => cpMatch(c, cpQuery));
  // 기본: 만료일 = 곧 끝나는 것부터, ㄱㄴㄷ = 가나다순, 금액 = 비싼 것부터
  const cmp = {
    exp: (a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'),
    abc: (a, b) => (a.title || '').localeCompare(b.title || '', 'ko'),
    amt: (a, b) => (cpUses(b).length ? cpLeft(b) : b.amount || 0) - (cpUses(a).length ? cpLeft(a) : a.amount || 0),
  }[k];
  // 사용한(완료) 쿠폰은 맨 아래
  return list.sort((a, b) => (a.used ? 1 : 0) - (b.used ? 1 : 0) || dir * cmp(a, b) || (a.title || '').localeCompare(b.title || '', 'ko'));
}
function drawCoupons() {
  const k = sortKey();
  const rev = sortRev();
  const live = coupons.filter((c) => !c.used).length;
  $('.cp-n', panel).textContent = coupons.length ? ` ${live}장` : '';
  const arrow = (key) => {
    const asc = { exp: '↑', abc: '↑', amt: '↓' }[key];
    const flip = { '↑': '↓', '↓': '↑' };
    return k === key ? ` ${rev ? flip[asc] : asc}` : '';
  };
  $('.cp-sorts', panel).innerHTML =
    SORTS.map(([key, label]) => `<button type="button" class="md-chip" data-sort="${key}" aria-pressed="${k === key}" title="한 번 더 누르면 거꾸로">${label}${arrow(key)}</button>`).join('') +
    `<button type="button" class="md-chip sw" data-act="cp-find" aria-pressed="${!!cpQuery}" aria-label="쿠폰 찾기">🔍</button>`;
  const findBox = $('.cp-find', panel);
  if (findBox) findBox.hidden = !findBox.dataset.open && !cpQuery;
  const list = sortedCoupons();
  const ul = $('.cp-list', panel);
  ul.innerHTML = list.length
    ? list
        .map((c) => {
          const dd = couponDday(c);
          return `<li><button type="button" class="cp-row${c.used ? ' used' : ''}" data-cp="${esc(c.id)}">
            <span class="th">${c.thumb || c.photo ? `<img src="${mediaUrl(c.thumb || c.photo)}" alt="" loading="lazy">` : '🎟'}</span>
            <span style="min-width:0"><span class="t" style="display:block">${esc(c.title || '(제목 없음)')}</span>
              ${c.code ? `<span class="cd">${cpCodeHtml(c.code, cpQuery)}</span>` : ''}
              <span class="s" style="display:block">${c.expires ? `~${fmtYD(c.expires)}` : ''}${c.memo ? ` · ${esc(c.memo.split('\n')[0])}` : ''}</span></span>
            <span class="r">${c.amount ? (cpUses(c).length ? `<span class="amt">잔액 ${won(cpLeft(c))}원</span><small class="of">/ ${won(c.amount)}원</small>` : `<span class="amt">${won(c.amount)}원</span>`) : cpUses(c).length ? `<small class="of">쓴 돈 ${won(cpSpent(c))}원</small>` : ''}${c.used ? '' : `<span class="dday ${dd.cls}">${dd.text}</span>`}</span>
            ${c.used ? '<span class="stamp" aria-label="사용 완료">완료</span>' : ''}
          </button></li>`;
        })
        .join('')
    : `<li class="md-empty">${cpQuery ? `'${esc(cpQuery)}' 쿠폰이 없어요.` : '쿠폰 사진을 올려 두면 만료일 순서로 보여 드려요.'}</li>`;
}

// ================= 의료비 =================
function patientKind(c) {
  if (!c.who || !memberById(c.who)) return 'none';
  return c.who === store.owner_member ? 'self' : 'family';
}
function coState(c) {
  const cs = companySupport(c, patientKind(c));
  if (!feat('samsung') && !c.co_date && !(c.co_received > 0)) return { cls: 'off hide-co', text: '', todo: false, cs }; // 삼성전자 기능을 끄면 회사 청구는 안 보여요
  if (c.co_skip) return { cls: 'off', text: '회사 · 안 함', todo: false, cs };
  if (c.co_received > 0) return { cls: 'done', text: `회사 · ${c.co_got ? `${fmtD(c.co_got)} ` : ''}받음 ${won(c.co_received)}원`, todo: false, cs };
  if (c.co_date) return { cls: 'wait', text: `회사 · ${fmtD(c.co_date)} 청구함${cs.support ? ` (${won(cs.support)}원)` : ''}`, todo: true, cs };
  if (!cs.ok) return { cls: 'off', text: `회사 · 대상 아님`, todo: false, cs };
  return { cls: 'todo', text: `회사 · 청구 가능 ${won(cs.support)}원 (세후)`, todo: true, cs };
}
function insState(c) {
  if (c.ins_skip) return { cls: 'off', text: '실비 · 안 함', todo: false };
  if (c.ins_received > 0) return { cls: 'done', text: `실비 · 받음 ${won(c.ins_received)}원`, todo: false };
  if (c.ins_date) return { cls: 'wait', text: `실비 · ${esc(c.ins_company || '')} ${fmtD(c.ins_date)} 청구함`.replace('  ', ' '), todo: true };
  return { cls: 'todo', text: '실비 · 청구 전', todo: true };
}
function whoBadge(c) {
  const m = c.who && memberById(c.who);
  if (m) return `<span class="who-b" style="--c:${esc(m.color)}">${esc(m.emoji || '')} ${esc(m.name)}</span>`;
  return c.patient ? `<span class="who-b">${esc(c.patient)}</span>` : '';
}
const man = (n) => {
  const v = (Number(n) || 0) / 10000;
  return `${v >= 100 ? Math.round(v).toLocaleString('ko-KR') : Math.round(v * 10) / 10}만원`;
};
const claimDate = (c) => c.date_from || (c.created_at || '').slice(0, 10) || '';
function claimRows() {
  return claims.map((c) => {
    const co = coState(c);
    const ins = insState(c);
    return { c, co, ins, t: medTotals(c), done: !co.todo && !ins.todo };
  });
}
function drawClaims() {
  const rows = claimRows();
  // 회사·실비 따로: 청구필요(아직 청구 전) · 처리완료(받음) · 지급금액(받은 돈)
  const coNeed = rows.filter((r) => r.co.todo && !r.c.co_date);
  const coWait = rows.filter((r) => r.c.co_date && !(r.c.co_received > 0) && !r.c.co_skip);
  const coDone = rows.filter((r) => r.c.co_received > 0);
  const insNeed = rows.filter((r) => r.ins.todo && !r.c.ins_date);
  const insWait = rows.filter((r) => r.c.ins_date && !(r.c.ins_received > 0) && !r.c.ins_skip);
  const insDone = rows.filter((r) => r.c.ins_received > 0);
  const sum = (list, f) => list.reduce((s, r) => s + (Number(f(r)) || 0), 0);
  const box = (title, need, needAmt, wait, done, paid) => `<div class="ms-card"><h4>${title}</h4><div class="ms-3">
      <p><span>청구필요</span><b>${need}건</b><small>${needAmt ? man(needAmt) : '&nbsp;'}</small></p>
      <p><span>처리완료</span><b>${done}건</b><small>${wait ? `청구 후 대기 ${wait}건` : '&nbsp;'}</small></p>
      <p><span>지급금액</span><b>${man(paid)}</b><small>&nbsp;</small></p></div></div>`;
  $('.mc-n', panel).textContent = claims.length ? ` ${claims.length}건` : '';
  $('.md-sum', panel).innerHTML = claims.length
    ? (feat('samsung') || coWait.length || coDone.length ? box('🏢 회사', coNeed.length, sum(coNeed, (r) => r.co.cs.support), coWait.length, coDone.length, sum(coDone, (r) => r.c.co_received)) : '') +
      box('🛡 실비', insNeed.length, sum(insNeed, (r) => r.t.paid), insWait.length, insDone.length, sum(insDone, (r) => r.c.ins_received))
    : '';
  $('.mc-filter', panel).innerHTML = claims.length ? `<button type="button" class="md-chip" data-act="mc-stats">📊 의료비 통계</button>${can('edit') ? '<button type="button" class="md-chip" data-act="mc-redate">📅 날짜 다시 맞추기</button>' : ''}` : '';
  // 처리 중인 건(청구 전·청구 후 대기)이 위, 끝난 건은 아래. 각각 최근 날짜가 위로
  const byDate = (a, b) => claimDate(b.c).localeCompare(claimDate(a.c)) || String(b.c.created_at || '').localeCompare(String(a.c.created_at || ''));
  const list = rows.filter((r) => !r.done).sort(byDate).concat(rows.filter((r) => r.done).sort(byDate));
  const ul = $('.mc-list', panel);
  ul.innerHTML = list.length
    ? list
        .map(({ c, co, ins, t, done }) => {
          const when = c.date_from ? (c.date_to && c.date_to !== c.date_from ? `${fmtYD(c.date_from)}~${fmtD(c.date_to)}` : fmtYD(c.date_from)) : '날짜 없음';
          return `<li><button type="button" class="mc-card${done ? ' done' : ''}" data-mc="${esc(c.id)}">
            ${co.cls === 'done' || ins.cls === 'done' ? `<span class="stamps">${co.cls === 'done' ? '<span class="stamp2 co" aria-label="회사 처리 완료">회사 완료</span>' : ''}${ins.cls === 'done' ? '<span class="stamp2 ins" aria-label="실비 처리 완료">실비 완료</span>' : ''}</span>` : ''}
            <span class="l1">${esc(when)} ${whoBadge(c)} <span>${esc(c.visit || '외래')}${c.dept ? ` · ${esc(c.dept)}` : ''}</span>${c.docs && c.docs.length ? `<span>📎${c.docs.length}</span>` : ''}</span>
            ${c.paid_date && c.paid_date !== c.date_to ? `<span class="l1" style="margin-top:-2px"><span>영수 ${esc(fmtYD(c.paid_date))}</span></span>` : ''}
            <span class="l2"><b>${esc(c.hospital || '(의료기관 없음)')}</b><span class="amt">${won(t.paid)}원${t.discount ? `<small style="display:block;font-size:11px;color:var(--ink-3);font-weight:600">감면 −${won(t.discount)}</small>` : ''}</span></span>
            <span class="l3">${co.text ? `<span class="st ${co.cls}">${co.text}</span>` : ''}<span class="st ${ins.cls}">${ins.text}</span></span>
          </button></li>`;
        })
        .join('')
    : '<li class="md-empty">병원에서 받은 서류를 찍어 올리면 자동으로 채워 드려요.</li>';
  fitFive(ul);
}
// 목록이 5개까지 보이고 나머지는 목록 안에서 스크롤
function fitFive(ul) {
  requestAnimationFrame(() => {
    const items = [...ul.children].slice(0, 5);
    if (ul.children.length <= 5) {
      ul.style.maxHeight = '';
      return;
    }
    const top = items[0].getBoundingClientRect().top;
    const last = items[items.length - 1].getBoundingClientRect().bottom;
    ul.style.maxHeight = `${Math.ceil(last - top) + 2}px`;
  });
}

function onClick(e) {
  const t = e.target.closest('[data-act],[data-sort],[data-cp],[data-mc],[data-mf]');
  if (!t) return;
  if (t.dataset.sort) {
    // 같은 정렬을 다시 누르면 거꾸로
    if (sortKey() === t.dataset.sort) storageSet('cp_rev', !sortRev());
    else storageSet('cp_rev', false);
    storageSet('cp_sort', t.dataset.sort);
    const box = $('.cp-list', panel);
    drawCoupons();
    box.scrollTop = 0;
    return;
  }
  if (t.dataset.mf) {
    medFilter = t.dataset.mf;
    return drawClaims();
  }
  if (t.dataset.cp) return openCouponForm(coupons.find((c) => c.id === t.dataset.cp));
  if (t.dataset.mc) return openMedForm(claims.find((c) => c.id === t.dataset.mc));
  const act = t.dataset.act;
  if (act === 'cp-find') {
    const f = $('.cp-find', panel);
    f.dataset.open = f.hidden ? '1' : '';
    if (!f.dataset.open) {
      cpQuery = '';
      f.querySelector('input').value = '';
    }
    drawCoupons();
    if (f.dataset.open) f.querySelector('input').focus();
    return;
  }
  if (act === 'mc-stats') return openMedStats();
  if (act === 'mc-redate') return redateClaims();
  if (act === 'cp-new') return newCoupon();
  if (act === 'mc-new') return newMed();
}

// ================= 지난 의료비: 영수증 사진을 다시 읽어 진료일·영수일 맞추기 =================
async function redateClaims() {
  const docOf = (c) => {
    const ds = c.docs || [];
    const rc = ds.filter((d) => isReceipt(d.type));
    return rc.length ? rc : ds.filter((d) => d.type === '기타'); // 종류를 못 정한 사진도 영수증일 수 있어요
  };
  const todo = claims.filter((c) => docOf(c).length);
  const n = todo.reduce((a, c) => a + docOf(c).length, 0);
  if (!todo.length) return toast('다시 읽을 영수증 사진이 없어요.');
  const left = vision && vision.ready ? Math.max(0, (vision.limit || 0) - (vision.used || 0)) : 0;
  const ok = await confirmSheet(
    `의료비 ${todo.length}건의 영수증 사진 ${n}장을 다시 읽어서, 영수증에 적힌 진료일·영수일로 날짜를 맞춰요.${left ? ` (Google 글자 읽기 이번 달 ${left}번 남음)` : ''} 바뀌는 건 고치기 전에 보여 드려요.`,
    { ok: '다시 읽기' }
  );
  if (!ok) return;
  const changes = [];
  let i = 0;
  let failed = 0;
  const t = toast(`읽는 중… 0/${n}`, { sticky: true });
  for (const c of todo) {
    const parsed = [];
    const turn = []; // 옆으로 누운 사진 → 똑바로 돌린 사진
    for (const d of docOf(c)) {
      i++;
      try {
        if (t && t.firstChild) t.firstChild.textContent = `읽는 중… ${i}/${n}`;
        const blob = await (await fetch(mediaUrl(d.id), { credentials: 'same-origin' })).blob();
        const r = await readText(blob);
        if (r.file) turn.push({ d, file: r.file });
        const p = parseMed(r.text, r.words);
        parsed.push({ ...p, type: isReceipt(d.type) ? d.type : p.type });
      } catch {
        failed++;
      }
    }
    if (!parsed.length) continue;
    const m = mergeMed(parsed);
    const nw = { date_from: m.date_from || c.date_from || '', date_to: m.date_to || m.date_from || c.date_to || '', paid_date: m.paid_date || c.paid_date || '' };
    if (turn.length || nw.date_from !== (c.date_from || '') || nw.date_to !== (c.date_to || '') || nw.paid_date !== (c.paid_date || '')) changes.push({ c, nw, turn });
  }
  if (t) t.remove();
  if (!changes.length) return toast(`바꿀 날짜가 없어요.${failed ? ` (${failed}장 읽기 실패)` : ''}`, { ms: 4000 });
  const f = document.createElement('form');
  f.className = 'mf';
  const dl = (a, b) => (a || '') === (b || '') ? esc(fmtYD(b) || '-') : `<s style="color:var(--ink-3)">${esc(fmtYD(a) || '없음')}</s> → <b>${esc(fmtYD(b) || '없음')}</b>`;
  f.innerHTML = `<p class="hint">영수증에서 읽은 날짜예요. 틀린 줄은 체크를 빼면 그대로 둬요.${failed ? ` (${failed}장 읽기 실패)` : ''}</p>
    <ul style="list-style:none;margin:0;padding:0;display:grid;gap:8px">${changes
      .map(({ c, nw, turn }, k) => `<li><label class="check" style="align-items:flex-start"><input type="checkbox" name="k${k}" checked><span><b>${esc(c.hospital || '(의료기관 없음)')}</b> ${whoBadge(c)}<br>
        <small>진료일 ${dl(c.date_from, nw.date_from)}${nw.date_to !== nw.date_from || c.date_to !== c.date_from ? ` ~ ${dl(c.date_to, nw.date_to)}` : ''} · 영수일 ${dl(c.paid_date, nw.paid_date)}${turn.length ? ` · 🔄 누운 사진 ${turn.length}장 똑바로` : ''}</small></span></label></li>`)
      .join('')}</ul>
    <div class="row-act"><button type="submit" class="btn primary">고치기</button></div>`;
  const sheet = openSheet({ title: '📅 날짜 다시 맞추기', body: f });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pick = changes.filter((_, k) => f.elements[`k${k}`].checked);
    const btn = f.querySelector('[type=submit]');
    await busy(btn, async () => {
      let done = 0;
      for (const { c, nw, turn } of pick) {
        try {
          let docs = c.docs || [];
          for (const { d, file } of turn) {
            const up = await uploadPhoto(c.id, file);
            docs = docs.map((x) => (x.id === d.id ? { ...x, id: up.id, thumb: up.thumb } : x));
          }
          const saved = await api(`/med/${encodeURIComponent(c.id)}`, send('PUT', { ...c, ...nw, docs }));
          claims = claims.map((x) => (x.id === saved.id ? saved : x));
          done++;
          btn.textContent = `고치는 중 ${done}/${pick.length}`;
        } catch (err) {
          toast(err.message);
        }
      }
      claims.sort((a, b2) => (b2.date_from || '').localeCompare(a.date_from || ''));
      drawClaims();
      closeSheet(sheet);
      toast(`${done}건의 날짜를 고쳤어요.`);
    });
  });
}

// ================= 사진 고르기·글자 읽기 =================
export function pickFiles({ multiple = false, capture = false } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    if (multiple) inp.multiple = true;
    if (capture) inp.capture = 'environment';
    // 갤러리(구글 포토 등)에서 고른 사진은 조금 지나면 다시 못 여는 경우가 있어서, 고르자마자 폰 메모리로 복사해 둬요
    inp.onchange = async () => resolve(await keepFiles(Array.from(inp.files || [])));
    inp.click();
  });
}
async function keepFiles(list) {
  const out = [];
  for (const f of list) {
    try {
      out.push(new File([await f.arrayBuffer()], f.name || 'photo.jpg', { type: f.type || 'image/jpeg', lastModified: f.lastModified || Date.now() }));
    } catch {
      out.push(f);
    }
  }
  return out;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let tesseractJob = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractJob) {
    tesseractJob = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        tesseractJob = null;
        reject(new Error('글자 읽기 도구를 불러오지 못했어요'));
      };
      document.head.appendChild(s);
    });
  }
  return tesseractJob;
}
// 사진 → { text, words, via }. Google Vision(무료 한도 안) → 안 되면 휴대폰 안에서(Tesseract)
// 사진을 시계 방향으로 deg(90·180·270)만큼 돌린 JPEG
async function rotateBlob(blob, deg) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  const side = deg % 180 !== 0;
  c.width = side ? bmp.height : bmp.width;
  c.height = side ? bmp.width : bmp.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.rotate((deg * Math.PI) / 180);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  if (bmp.close) bmp.close();
  return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('사진을 돌리지 못했어요'))), 'image/jpeg', 0.88));
}
// 사진 → { text, words, via, file? }. 글자가 옆으로·거꾸로 누워 있으면 똑바로 돌린 사진(file)으로 다시 읽어요
export async function readText(file, onStep = () => {}) {
  let blob = await compressImage(file, 2000, 0.85);
  if (!visionOff) {
    onStep('Google로 글자 읽는 중…');
    let r = await api('/vision', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
    let turned = null;
    if (r && r.ok && r.rotate) {
      try {
        onStep('사진을 똑바로 돌려서 다시 읽는 중…');
        blob = await rotateBlob(blob, r.rotate);
        const r2 = await api('/vision', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
        if (vision) vision.used += 1;
        if (r2 && r2.ok) {
          r = r2;
          turned = new File([blob], (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified || Date.now() });
        }
      } catch {}
    }
    if (r && r.ok) {
      if (vision) vision.used += 1;
      drawQuota();
      return { text: r.text || '', words: r.words || [], via: 'google', file: turned };
    }
    if (r && (r.reason === 'nokey' || r.reason === 'quota')) {
      visionOff = r.reason;
      toast(r.error, { ms: 5000 });
    } else throw new Error((r && r.error) || '글자를 읽지 못했어요');
  }
  onStep('휴대폰 안에서 글자 읽는 중… (조금 걸려요)');
  const T = await loadTesseract();
  const { data } = await T.recognize(blob, 'kor+eng');
  const words = (data.words || []).map((w) => [w.text, w.bbox.x0, w.bbox.y0, w.bbox.x1 - w.bbox.x0, w.bbox.y1 - w.bbox.y0]);
  return { text: data.text || '', words, via: 'device' };
}
async function readBarcode(file) {
  if (!('BarcodeDetector' in window)) return '';
  try {
    const bmp = await createImageBitmap(file);
    const det = new window.BarcodeDetector();
    const found = await det.detect(bmp);
    return (found[0] && found[0].rawValue) || '';
  } catch {
    return '';
  }
}
// 사진 저장: 원본(긴 변 2000px)과 썸네일(320px)
export async function uploadPhoto(ownerId, file, max = 2000) {
  const id = uid();
  const thumb = uid();
  const big = await compressImage(file, max, 0.85);
  const q = (o) => new URLSearchParams(o).toString();
  await api('/media?' + q({ id, kind: 'image', trip_id: ownerId, name: file.name || 'photo.jpg', taken_at: new Date(file.lastModified || Date.now()).toISOString() }), {
    method: 'POST',
    headers: { 'content-type': 'image/jpeg' },
    body: big,
  });
  try {
    const small = await compressImage(file, 320, 0.72);
    await api('/media?' + q({ id: thumb, kind: 'thumb', trip_id: ownerId, parent_id: id, name: file.name || 'photo.jpg' }), {
      method: 'POST',
      headers: { 'content-type': 'image/jpeg' },
      body: small,
    });
    return { id, thumb };
  } catch {
    return { id, thumb: '' };
  }
}

const moneyVal = (v) => (v ? won(v) : '');
function bindMoney(root) {
  root.addEventListener('focusout', (e) => {
    const i = e.target.closest('input.money');
    if (i) i.value = moneyVal(toNum(i.value));
  });
}

// ================= 쿠폰 입력 =================
async function newCoupon() {
  const how = await chooseSheet('쿠폰 사진을 올리면 새 쿠폰 등록이나 사용완료 처리를 골라서 한 번에 할 수 있어요.', [
    { key: 'cam', label: '📷 사진 찍기', primary: true },
    { key: 'pick', label: '🖼 갤러리에서 고르기 (여러 장·목록 캡처도 돼요)' },
    { key: 'none', label: '✏️ 사진 없이 입력' },
  ], { title: '새 쿠폰' });
  if (!how) return;
  await wait(450);
  let files = [];
  if (how === 'cam') {
    const { openMultiCamera } = await import('./camera.js');
    files = await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` });
  } else if (how === 'pick') files = await pickFiles({ multiple: true });
  if (how !== 'none' && !files.length) return;
  if (!files.length) return openCouponForm(null, null);
  // 사진을 다 읽고 나서 정해요
  //  · 한 장에 쿠폰 하나이고 쿠폰함에 없는 새 쿠폰 → 그 쿠폰 입력 화면
  //  · 여러 장이거나, 목록 캡처(번호 여러 개)이거나, 이미 있는 쿠폰 → 한꺼번에 '등록 / 사용완료' 고르는 화면
  const res = await readMany(files, '쿠폰', analyzeCoupon, '다 읽으면 새 쿠폰으로 등록할지, 사용완료로 바꿀지 고를 수 있어요.');
  if (!res) return;
  const one = res[0];
  if (files.length === 1 && one && !one.error && splitCoupons(one.text).length < 2 && !findCoupon(one.p || {})) return openCouponForm(null, files[0], { pre: one });
  return couponBatch(files, res);
}

// ================= 쿠폰 여러 장 한꺼번에: 등록 / 사용완료 =================
// 캡처 여러 장 → 다 읽고 → '등록' 또는 '사용완료'를 고르고 → 반영 한 번
function findCoupon(p) {
  const code = cpNorm(p.code);
  if (code.length >= 6) {
    const same = coupons.find((c) => cpNorm(c.code) === code);
    if (same) return same;
    const part = coupons.find((c) => {
      const k = cpNorm(c.code);
      return k.length >= 8 && code.length >= 8 && (k.includes(code) || code.includes(k));
    });
    if (part) return part;
  }
  const t = cpNorm(p.title);
  if (t && p.expires) return coupons.find((c) => cpNorm(c.title) === t && c.expires === p.expires) || null;
  return null;
}
// 쿠폰함 목록 캡처처럼 한 장에 쿠폰번호가 여러 개 있으면 번호마다 따로 나눠요
// 번호: 숫자 12자리 이상(띄어쓰기·'-'로 끊겨 있어도 됨). 제목은 번호 바로 위 줄, 만료일은 번호 아래 '~ 날짜 까지'
function splitCoupons(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const codeRe = /(?:^|[^\d])(\d{2,6}(?:[ -]\d{2,6}){1,5}|\d{12,24})(?!\d)/;
  const isCode = (l) => {
    const m = l.match(codeRe);
    if (!m) return null;
    const digits = m[1].replace(/\D/g, '');
    if (digits.length < 12 || digits.length > 24) return null;
    if (/\d{4}[./]\d{1,2}[./]\d{1,2}/.test(l) && digits.length < 14) return null;
    return m[1].trim();
  };
  const dateRe = /(20\d{2})[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})/g;
  const out = [];
  lines.forEach((l, i) => {
    const code = isCode(l);
    if (!code) return;
    let title = '';
    for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
      const t = lines[j];
      if (isCode(t) || /\d{4}[./]\d{1,2}[./]\d{1,2}/.test(t) || /^(사용완료|사용가능|전체|\d+건)/.test(t)) break;
      if (/[가-힣a-z]/i.test(t)) {
        title = t;
        break;
      }
    }
    let expires = '';
    let used = false;
    for (let j = i; j < lines.length && j <= i + 3; j++) {
      if (j > i && isCode(lines[j])) break;
      const ds = [...lines[j].matchAll(dateRe)];
      if (ds.length && !expires) {
        const d = ds[ds.length - 1];
        expires = `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`;
      }
      if (/사용\s?완료|사용함|사용됨/.test(lines[j])) used = true;
    }
    out.push({ code, title, expires, used });
  });
  return out;
}
async function couponBatch(files, res) {
  const rows = [];
  res.forEach((r, i) => {
    const url = URL.createObjectURL(files[i]);
    const many = r && !r.error ? splitCoupons(r.text) : [];
    if (many.length >= 2) {
      // 목록 캡처: 번호마다 한 줄씩 (사진은 같이 써요)
      for (const c of many) {
        const p = { ...r.p, code: c.code, title: c.title || r.p.title || '', expires: c.expires || r.p.expires || '', amount: 0 };
        rows.push({ file: files[i], url, p, part: true, seenUsed: c.used, match: findCoupon(p) });
      }
      return;
    }
    const p = (r && r.p) || {};
    rows.push({ file: files[i], url, p, error: r && r.error, match: r && !r.error ? findCoupon(p) : null });
  });
  // 처음 고를 모드: 읽은 쿠폰 대부분이 이미 있는(안 쓴) 쿠폰이면 '사용완료', 아니면 '등록'
  // 이번에 고른 사진끼리 같은 번호면 뒤의 것은 '중복'으로 (등록할 때 체크를 빼요)
  const seenCode = new Set();
  for (const x of rows) {
    const k = cpNorm(x.p && x.p.code);
    if (k.length >= 6 && seenCode.has(k)) x.twin = true;
    else if (k.length >= 6) seenCode.add(k);
  }
  const liveHits = rows.filter((x) => x.match && !x.match.used).length;
  const seenUsed = rows.filter((x) => x.seenUsed).length;
  let mode = (liveHits * 2 >= rows.length && liveHits) || (seenUsed * 2 >= rows.length && liveHits) ? 'used' : 'add';
  const pick = new Map();
  const sheet = openSheet({
    title: rows.length === files.length ? `쿠폰 ${rows.length}장 처리` : `쿠폰 ${rows.length}개 처리 (사진 ${files.length}장)`,
    onClose: () => new Set(rows.map((x) => x.url)).forEach((u) => URL.revokeObjectURL(u)),
    body: `<div class="cb">
      <div class="cb-mode" role="group" aria-label="처리 방법">
        <button type="button" class="md-chip" data-mode="add">＋ 새 쿠폰으로 등록</button>
        <button type="button" class="md-chip" data-mode="used">✓ 사용완료 처리</button>
      </div>
      <p class="hint cb-hint"></p>
      <ul class="cb-list"></ul>
      <div class="row-act"><button type="button" class="btn primary" data-act="apply">반영</button></div>
    </div>`,
  });
  const box = sheet.body;
  // 줄마다 할 일과 기본 체크
  const plan = (x) => {
    const m = x.match;
    if (mode === 'add') {
      if (x.error) return { ok: false, text: '읽기 실패 · 체크하면 사진만으로 등록', def: false, can: true };
      // 같은 번호인데 기한만 다르면: 기한 연장 쿠폰 → 기존 쿠폰의 사진·기한을 바꿔요
      if (m && x.p.expires && m.expires !== x.p.expires && cpNorm(m.code) && cpNorm(m.code) === cpNorm(x.p.code))
        return { ok: true, ext: true, text: `기한 연장: ${m.expires ? `~${fmtYD(m.expires)}` : '기한 없음'} → ~${fmtYD(x.p.expires)} · 사진도 새것으로`, def: !x.twin, can: true };
      if (m) return { ok: false, text: `이미 있어요 (기한도 같아요): ${m.title || '(제목 없음)'}${m.used ? ' (사용완료)' : ''}`, def: false, can: true };
      if (x.twin) return { ok: false, text: '이번에 고른 사진 중 같은 번호가 앞에 있어요', def: false, can: true };
      return { ok: true, text: '새로 등록', def: true, can: true };
    }
    if (!m) return { ok: false, text: x.error ? '읽기 실패 · 맞는 쿠폰 없음' : '쿠폰함에서 못 찾았어요', def: false, can: false };
    if (m.used) return { ok: false, text: `이미 사용완료: ${m.title || ''}`, def: false, can: false };
    return { ok: true, text: `사용완료로: ${m.title || '(제목 없음)'}${m.expires ? ` · ~${fmtYD(m.expires)}` : ''}`, def: true, can: true };
  };
  const draw = () => {
    $$('.cb-mode [data-mode]', box).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    $('.cb-hint', box).textContent =
      mode === 'add'
        ? '체크한 사진을 새 쿠폰으로 넣어요. 같은 번호·같은 기한이 이미 있으면 체크를 빼 두었고, 번호는 같은데 기한만 늘어난 쿠폰은 기존 쿠폰의 사진·기한을 바꿔요.'
        : '사진의 쿠폰 번호로 쿠폰함에서 같은 쿠폰을 찾아 사용완료로 바꿔요. 쿠폰함 목록 캡처처럼 한 장에 번호가 여러 개면 번호마다 따로 찾아요.';
    pick.clear();
    $('.cb-list', box).innerHTML = rows
      .map((x, i) => {
        const pl = plan(x);
        if (pl.def) pick.set(i, true);
        const p = x.p;
        return `<li class="${pl.ok ? 'ok' : 'no'}"><label>
          <input type="checkbox" data-i="${i}" ${pl.def ? 'checked' : ''} ${pl.can ? '' : 'disabled'}>
          <img src="${x.url}" alt="">
          <span class="tx"><b>${esc(p.title || (x.match && x.match.title) || '(제목 못 읽음)')}</b>
            <small class="cd">${p.code ? cpCodeHtml(p.code, '') : '번호 못 읽음'}</small>
            <small>${[p.amount ? `${won(p.amount)}원` : '', p.expires ? `~${fmtYD(p.expires)}` : ''].filter(Boolean).join(' · ')}</small>
            <small class="st">${esc(pl.text)}${x.seenUsed ? ' · 사진에 사용완료 표시' : ''}</small></span>
        </label></li>`;
      })
      .join('');
    count();
  };
  const count = () => {
    const n = $$('.cb-list input:checked', box).length;
    const b = $('[data-act="apply"]', box);
    b.textContent = n ? `${mode === 'add' ? '등록·연장' : '사용완료'} 반영 (${n}개)` : '체크한 쿠폰이 없어요';
    b.disabled = !n;
  };
  box.addEventListener('change', count);
  box.addEventListener('click', async (e) => {
    const mb = e.target.closest('[data-mode]');
    if (mb) {
      mode = mb.dataset.mode;
      return draw();
    }
    const b = e.target.closest('[data-act="apply"]');
    if (!b) return;
    const idx = $$('.cb-list input:checked', box).map((c) => Number(c.dataset.i));
    if (!idx.length) return;
    await busy(b, async () => {
      let done = 0;
      const fails = [];
      for (const i of idx) {
        const x = rows[i];
        b.textContent = `처리 중… ${done + 1}/${idx.length}`;
        try {
          if (mode === 'used') {
            const saved = await api(`/coupons/${encodeURIComponent(x.match.id)}`, send('PUT', { ...x.match, used: 1 }));
            coupons = coupons.map((c) => (c.id === saved.id ? saved : c));
          } else if (plan(x).ext) {
            // 기한 연장: 같은 쿠폰의 사진과 기한만 새것으로
            const m = x.match;
            const up = await uploadPhoto(m.id, x.file, 1800);
            const saved = await api(`/coupons/${encodeURIComponent(m.id)}`, send('PUT', { ...m, expires: x.p.expires, photo: up.id, thumb: up.thumb, used: 0, amount: x.p.amount || m.amount || 0 }));
            coupons = coupons.map((c) => (c.id === saved.id ? saved : c));
            x.extended = true;
          } else {
            const p = x.p;
            const id = uid();
            // 쿠폰을 지우면 사진도 같이 지워지니, 목록 캡처에서 나온 쿠폰도 사진은 각자 따로 올려요
            const up = await uploadPhoto(id, x.file, 1800);
            const body = { id, title: p.title || '', amount: p.amount || 0, expires: p.expires || '', code: p.code || '', memo: p.place ? `사용처: ${p.place}` : '', photo: up.id, thumb: up.thumb, used: 0 };
            const saved = await api('/coupons', send('POST', body));
            coupons = [saved, ...coupons];
          }
          done++;
        } catch (err) {
          fails.push(`${x.p.code || i + 1}: ${err.message}`);
        }
      }
      drawCoupons();
      closeSheet(sheet);
      const ext = rows.filter((x) => x.extended).length;
      toast(`${mode === 'add' ? `${done - ext}개 등록${ext ? `, ${ext}개 기한 연장(사진 바꿈)` : ''}했어요` : `${done}개를 사용완료로 바꿨어요`}.${fails.length ? ` ${fails.length}장은 실패: ${fails[0]}` : ''}`, fails.length ? { sticky: true } : { ms: 3500 });
    });
  });
  draw();
}

// 쿠폰 사진 한 장 읽기 → { p, via } (실패하면 { error })
async function analyzeCoupon(file, onStep = () => {}) {
  try {
    const code = await readBarcode(file);
    const r = await readText(file, onStep);
    return { p: parseCoupon(r.text, r.words, code), via: r.via, text: r.text || '' };
  } catch (err) {
    return { error: err.message };
  }
}

// 여러 장 읽는 동안 보여 주는 화면. 다 읽으면 결과 배열, 닫으면 null
async function readMany(files, what, fn, hint = '다 읽으면 한 건씩 차례로 보여 드려요. 확인하고 저장하면 다음 건으로 넘어가요.') {
  const urls = files.map((f) => URL.createObjectURL(f));
  let stop = false;
  const sheet = openSheet({
    title: `${what} 사진 ${files.length}장 읽는 중`,
    className: 'sheet-small',
    onClose: () => {
      stop = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    },
    body: `<p class="confirm-msg rd-msg">준비 중…</p><div class="rd-list">${urls.map((u) => `<img src="${u}" alt="">`).join('')}</div>
      <p class="hint" style="margin-top:10px">${hint}</p>`,
  });
  const imgs = $$('.rd-list img', sheet.body);
  const msg = $('.rd-msg', sheet.body);
  const out = [];
  for (let i = 0; i < files.length; i++) {
    if (stop) return null;
    imgs[i].classList.add('now');
    out.push(await fn(files[i], (m) => (msg.textContent = `${i + 1}/${files.length} ${m}`)));
    imgs[i].classList.remove('now');
    imgs[i].classList.add('done');
  }
  if (stop) return null;
  closeSheet(sheet);
  await wait(500);
  return out;
}

// 한 건씩 차례로 열기. 각 화면은 'saved' | 'skip' | 'stop'을 돌려줘요.
async function reviewQueue(openers) {
  let saved = 0;
  for (let i = 0; i < openers.length; i++) {
    const r = await openers[i]({ i, n: openers.length });
    if (r === 'saved') saved++;
    if (r === 'stop') {
      if (i < openers.length - 1) toast(`남은 ${openers.length - i - 1}건은 넣지 않았어요.`);
      break;
    }
    await wait(500);
  }
  if (openers.length > 1 && saved) toast(`${saved}건을 저장했어요.`);
}
const queueBar = (q) => (q && q.n > 1 ? `<div class="qbar"><span>${q.i + 1} / ${q.n}건째 확인 중</span><button type="button" class="btn sm" data-act="skip">이 건 건너뛰기</button></div>` : '');
const saveLabel = (q) => (q && q.n > 1 ? (q.i + 1 < q.n ? `저장하고 다음 (${q.i + 2}/${q.n})` : '저장하고 끝') : '저장');

function openCouponForm(c, file = null, opts = {}) {
  let done;
  const result = new Promise((r) => (done = r));
  let outcome = 'stop';
  const q = opts.queue || null;
  const isNew = !c;
  const st = { id: (c && c.id) || uid(), title: '', amount: 0, memo: '', expires: '', code: '', photo: '', thumb: '', used: 0, ...(c || {}) };
  let pending = file; // 새로 고른 사진 File
  let pendingUrl = file ? URL.createObjectURL(file) : '';
  const edit = can('edit');
  const sheet = openSheet({
    title: isNew ? '새 쿠폰' : '쿠폰',
    onClose: () => {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      done(outcome);
    },
    body: `<div class="mf">
      ${queueBar(q)}
      <div class="cpf-pic"></div>
      <p class="ocr" aria-live="polite"></p>
      ${!isNew && edit ? `<button type="button" class="btn ${st.used ? '' : 'primary'}" data-act="used">${st.used ? '↩ 다시 쓸 수 있게 (사용 취소)' : '✓ 사용했어요'}</button>` : ''}
      <label class="field"><span>제목</span><input name="title" maxlength="100" placeholder="예: 스타벅스 아메리카노"></label>
      <div class="grid2">
        <label class="field"><span>금액</span><input name="amount" class="money" inputmode="numeric" placeholder="0"></label>
        <label class="field"><span>만료일</span><input name="expires" type="date"></label>
      </div>
      <label class="field"><span>쿠폰 번호·바코드</span><input name="code" maxlength="300" placeholder="사진에서 자동으로 읽어요"></label>
      <div class="cpu"></div>
      <label class="field"><span>내용</span><textarea name="memo" rows="2" maxlength="1000" placeholder="사용처, 조건 등"></textarea></label>
      ${edit ? `<div class="row-act">${isNew ? '' : '<button type="button" class="btn danger" data-act="del">삭제</button>'}<button type="button" class="btn primary" data-act="save">${saveLabel(q)}</button></div>` : ''}
    </div>`,
  });
  const f = sheet.body;
  const set = (k, v, auto = false) => {
    const el = f.querySelector(`[name="${k}"]`);
    if (!el) return;
    el.value = k === 'amount' ? moneyVal(v) : v || '';
    el.classList.toggle('auto', auto);
  };
  for (const k of ['title', 'amount', 'expires', 'code', 'memo']) set(k, st[k]);
  if (!edit) $$('input,textarea', f).forEach((i) => (i.readOnly = true));
  bindMoney(f);
  f.addEventListener('input', (e) => e.target.classList && e.target.classList.remove('auto'));
  const drawPic = () => {
    const src = pendingUrl || (st.photo ? mediaUrl(st.photo) : '');
    $('.cpf-pic', f).innerHTML = src
      ? `<div class="cpf-photo"><img src="${esc(src)}" alt="쿠폰 사진" data-act="zoom"></div>
         ${edit ? '<div class="row-act" style="margin-top:6px"><button type="button" class="btn sm" data-act="pic">사진 바꾸기</button><button type="button" class="btn sm" data-act="unpic">사진 빼기</button></div>' : ''}`
      : edit
        ? '<div class="row-act"><button type="button" class="btn" data-act="cam">📷 사진 찍기</button><button type="button" class="btn" data-act="pick">🖼 고르기</button></div>'
        : '';
    if (!src && st.code) $('.cpf-pic', f).insertAdjacentHTML('afterbegin', `<div class="cpf-code">${esc(st.code)}</div>`);
  };
  drawPic();
  // ----- 일부 사용 기록 · 잔액 -----
  st.uses = cpUses(st);
  const drawUses = () => {
    const amt = toNum(f.querySelector('[name="amount"]').value) || 0;
    const spent = st.uses.reduce((x, u) => x + (Number(u.amount) || 0), 0);
    $('.cpu', f).innerHTML = `
      <div class="cpu-sum"><span>${amt ? '남은 금액' : '쓴 돈 합계'}</span><b>${won(amt ? Math.max(0, amt - spent) : spent)}원</b></div>
      ${amt && st.uses.length ? `<small class="s">처음 ${won(amt)}원 − 쓴 돈 ${won(spent)}원</small>` : ''}
      ${st.uses.length ? `<ul class="cpu-list">${st.uses.map((u, i) => `<li><b>−${won(u.amount)}원</b><span>${esc(u.date ? fmtYD(u.date) : '')}${u.memo ? ` · ${esc(u.memo)}` : ''}</span>${edit ? `<button type="button" data-act="use-del" data-i="${i}" aria-label="이 사용 기록 지우기">✕</button>` : ''}</li>`).join('')}</ul>` : ''}
      ${edit && !st.used ? `<div class="cpu-add">
        <input name="use_amt" class="money" inputmode="numeric" placeholder="이번에 쓴 금액">
        <input name="use_date" type="date" value="${todayStr()}">
        <input name="use_memo" class="memo" maxlength="100" placeholder="어디서 썼는지 (안 써도 돼요)">
        <button type="button" class="btn" data-act="use-add">💳 일부 사용 기록</button></div>` : ''}`;
  };
  drawUses();
  f.addEventListener('change', (e) => e.target.name === 'amount' && drawUses());
  // 이미 저장된 쿠폰이면 사용 기록을 바로 저장 (다 쓰면 사용완료로)
  const saveUses = async (b) => {
    const amt = toNum(f.querySelector('[name="amount"]').value) || 0;
    const spent = st.uses.reduce((x, u) => x + (Number(u.amount) || 0), 0);
    const allUsed = amt > 0 && spent >= amt;
    if (isNew) return drawUses();
    await busy(b, async () => {
      const saved = await api(`/coupons/${encodeURIComponent(st.id)}`, send('PUT', { ...c, ...st, amount: amt || st.amount, uses: st.uses, used: allUsed ? 1 : st.used }));
      Object.assign(st, saved, { uses: cpUses(saved) });
      c = saved;
      coupons = coupons.map((x) => (x.id === saved.id ? saved : x));
      drawCoupons();
      if (allUsed) {
        toast('다 써서 사용한 쿠폰으로 옮겼어요.');
        closeSheet(sheet);
      } else drawUses();
    });
  };
  const ocrLine = $('.ocr', f);
  const analyze = async (file, pre = null) => {
    ocrLine.textContent = '바코드 찾는 중…';
    try {
      const res = pre || (await analyzeCoupon(file, (m) => (ocrLine.textContent = m)));
      if (res.error) throw new Error(res.error);
      const p = res.p;
      const r = { via: res.via };
      const cur = (k) => f.querySelector(`[name="${k}"]`).value.trim();
      let n = 0;
      for (const k of ['title', 'amount', 'expires', 'code']) {
        if (p[k] && (!cur(k) || f.querySelector(`[name="${k}"]`).classList.contains('auto') || cur(k) === '0')) {
          set(k, p[k], true);
          n++;
        }
      }
      if (p.place && !cur('memo')) set('memo', `사용처: ${p.place}`, true);
      ocrLine.textContent = n ? `보라색 칸은 사진에서 읽어 채웠어요. 맞는지 확인해 주세요.${r.via === 'device' ? ' (휴대폰 안에서 읽음)' : ''}` : '사진에서 읽을 만한 글자를 못 찾았어요. 직접 적어 주세요.';
    } catch (err) {
      ocrLine.textContent = `글자 읽기 실패: ${err.message}`;
    }
  };
  if (file) analyze(file, opts.pre || null);
  const takeNew = async (capture) => {
    const fs = await pickFiles({ capture });
    if (!fs.length) return;
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    pending = fs[0];
    pendingUrl = URL.createObjectURL(pending);
    drawPic();
    analyze(pending);
  };
  f.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'zoom') {
      if (pendingUrl) return window.open(pendingUrl, '_blank');
      return st.photo && openViewer([{ id: st.photo, kind: 'image' }], 0);
    }
    if (act === 'cam' || act === 'pick') return takeNew(act === 'cam');
    if (act === 'use-add') {
      const v = toNum(f.querySelector('[name="use_amt"]').value);
      if (!v) return toast('쓴 금액을 넣어 주세요.');
      st.uses = [...st.uses, { date: f.querySelector('[name="use_date"]').value || todayStr(), amount: v, memo: f.querySelector('[name="use_memo"]').value.trim() }];
      return saveUses(b);
    }
    if (act === 'use-del') {
      st.uses = st.uses.filter((_, i) => i !== Number(b.dataset.i));
      return saveUses(b);
    }
    if (act === 'skip') {
      outcome = 'skip';
      return closeSheet(sheet);
    }
    if (act === 'pic') {
      const k = await chooseSheet('사진을 어떻게 바꿀까요?', [{ key: 'cam', label: '📷 찍기', primary: true }, { key: 'pick', label: '🖼 고르기' }], { title: '사진 바꾸기' });
      if (!k) return;
      await wait(450);
      return takeNew(k === 'cam');
    }
    if (act === 'unpic') {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      pending = null;
      pendingUrl = '';
      st.photo = '';
      st.thumb = '';
      return drawPic();
    }
    if (act === 'used') {
      return busy(b, async () => {
        const saved = await api(`/coupons/${encodeURIComponent(st.id)}`, send('PUT', { ...c, uses: st.uses, used: !st.used }));
        coupons = coupons.map((x) => (x.id === saved.id ? saved : x));
        drawCoupons();
        toast(saved.used ? '사용한 쿠폰으로 옮겼어요.' : '다시 쓸 수 있는 쿠폰이 됐어요.');
        closeSheet(sheet);
      });
    }
    if (act === 'del') {
      closeSheet(sheet);
      await wait(450);
      if (!(await confirmSheet('이 쿠폰을 지울까요? 사진도 함께 지워져요.', { ok: '삭제', danger: true }))) return;
      await api(`/coupons/${encodeURIComponent(st.id)}`, { method: 'DELETE' });
      coupons = coupons.filter((x) => x.id !== st.id);
      drawCoupons();
      return toast('지웠어요.');
    }
    if (act === 'save') {
      return busy(b, async () => {
        const v = (k) => f.querySelector(`[name="${k}"]`).value;
        const body = { ...st, title: v('title').trim(), amount: toNum(v('amount')), expires: v('expires'), code: v('code').trim(), memo: v('memo'), uses: st.uses };
        if (!body.title && !pending && !body.photo && !body.code) return toast('제목이나 사진을 넣어 주세요.');
        try {
          if (pending) {
            b.textContent = '사진 올리는 중…';
            const up = await uploadPhoto(st.id, pending, 1800);
            body.photo = up.id;
            body.thumb = up.thumb;
          }
          const saved = await api(isNew ? '/coupons' : `/coupons/${encodeURIComponent(st.id)}`, send(isNew ? 'POST' : 'PUT', body));
          coupons = isNew ? [saved, ...coupons] : coupons.map((x) => (x.id === saved.id ? saved : x));
          drawCoupons();
          outcome = 'saved';
          closeSheet(sheet);
          if (!q || q.n < 2) toast('저장했어요.');
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
    }
  });
  return result;
}

// ================= 겹치는 의료비 찾기 =================
const hospKey = (h) => String(h || '').replace(/\s|\(.*?\)|의료법인|재단법인|사회복지법인|주식회사|㈜/g, '').slice(0, 6);
// 한 건의 여러 서류 읽은 값을 하나로 (날짜·병원은 먼저 나온 것, 금액은 환자부담이 가장 큰 영수증)
function mergeParsed(list) {
  const p = {};
  for (const x of list) for (const k of ['date_from', 'date_to', 'paid_date', 'hospital']) if (!p[k] && x && x[k]) p[k] = x[k];
  const best = list.filter(Boolean).sort((a, b) => medTotals(b).patient - medTotals(a).patient)[0];
  if (best) for (const k of ['pay_self', 'pay_nhis', 'pay_full', 'nonpay', 'discount']) p[k] = Number(best[k]) || 0;
  return p;
}
// 같은 날(진료일·영수일)이고 환자부담 금액이 같으면 같은 건. 금액을 모르면 같은 병원이면 같은 건
function findDupMed(p, exceptId = '') {
  const date = p.date_from || p.paid_date;
  if (!date) return null;
  const pt = medTotals(p).patient;
  const hk = hospKey(p.hospital);
  return (
    claims.find((c) => {
      if (c.id === exceptId) return false;
      // 중복 = 날짜·금액·병원이 모두 같을 때만 (하나라도 다르면 다른 건으로 봐요)
      const cDate = c.date_from || c.paid_date;
      if (cDate !== date) return false;
      if ((p.paid_date || '') && (c.paid_date || '') && p.paid_date !== c.paid_date) return false;
      const cpt = medTotals(c).patient;
      if (pt > 0 || cpt > 0) {
        if (pt !== cpt) return false;
      }
      const ck = hospKey(c.hospital);
      if (hk && ck && hk !== ck) return false;
      return pt > 0 || (!!hk && hk === ck);
    }) || null
  );
}

// ================= 의료비 입력 =================
async function newMed() {
  const how = await chooseSheet('병원에서 받은 서류(영수증·세부내역서·처방전 등)를 찍어 올리면 종류를 알아보고 자동으로 채워요.', [
    { key: 'cam', label: '📷 여러 장 찍기', primary: true },
    { key: 'pick', label: '🖼 사진 고르기 (여러 장)' },
    { key: 'none', label: '✏️ 사진 없이 입력' },
  ], { title: '새로운 의료비' });
  if (!how) return;
  await wait(450);
  let files = [];
  if (how === 'cam') {
    const { openMultiCamera } = await import('./camera.js');
    files = await keepFiles(await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` }));
  } else if (how === 'pick') files = await pickFiles({ multiple: true });
  if (how !== 'none' && !files.length) return;
  if (files.length <= 1) return openMedForm(null, files);
  // 여러 장: 다 읽고 → 날짜·병원·과목으로 건 나누기 → 한 건씩 확인
  const res = await readMany(files, '서류', async (file, onStep) => {
    try {
      const r = await readText(file, onStep);
      return { file: r.file || file, parsed: parseMed(r.text, r.words), via: r.via, raw: { text: r.text, words: r.words } };
    } catch (err) {
      return { file, parsed: { type: '기타' }, error: err.message };
    }
  });
  if (!res) return;
  let groups = groupMedDocs(res.map((x) => x.parsed));
  // 이미 넣은 의료비와 같은 건(같은 날 · 같은 금액, 금액을 못 읽었으면 같은 병원)은 건너뛸지 물어요
  const dups = groups.map((g) => findDupMed(mergeParsed(g.map((i) => res[i].parsed))));
  // 이번에 올린 사진끼리 같은 건(같은 영수증을 두 번 찍은 것)도 하나만 남겨요
  const seen = new Map();
  groups.forEach((g, k) => {
    if (dups[k]) return;
    const p = mergeParsed(g.map((i) => res[i].parsed));
    const key = `${p.date_from || p.paid_date || ''}|${medTotals(p).patient || hospKey(p.hospital)}`;
    if ((p.date_from || p.paid_date) && seen.has(key)) dups[k] = { self: true, ...p };
    else seen.set(key, k);
  });
  const nDup = dups.filter(Boolean).length;
  if (nDup) {
    const list = dups
      .map((d) => (d ? `· ${d.self ? '(이번 사진끼리 같음) ' : ''}${d.hospital || '병원 미상'} ${d.date_from ? fmtYD(d.date_from) : ''}${medTotals(d).patient ? ` ${won(medTotals(d).patient)}원` : ''}` : ''))
      .filter(Boolean)
      .join('\n');
    const pick = await chooseSheet(`${groups.length}건 중 ${nDup}건은 이미 넣은 의료비와 같아 보여요.\n${list}`, [
      { key: 'skip', label: `겹치는 ${nDup}건 건너뛰기`, primary: true },
      { key: 'all', label: '그래도 모두 넣기' },
    ], { title: '겹치는 의료비' });
    if (!pick) return;
    if (pick === 'skip') groups = groups.filter((g, k) => !dups[k]);
    if (!groups.length) return toast('새로 넣을 의료비가 없어요. 모두 이미 있어요.');
    await wait(450);
  }
  if (groups.length > 1) toast(`${groups.length}건으로 나눴어요. 한 건씩 확인해 주세요.`, { ms: 3500 });
  await reviewQueue(groups.map((g) => (q) => openMedForm(null, [], { pre: g.map((i) => res[i]), queue: q })));
}

const MONEY_FIELDS = [
  ['pay_self', '본인부담금'],
  ['pay_nhis', '공단부담금'],
  ['pay_full', '전액본인부담'],
  ['nonpay', '비급여 합계'],
];
const NP_ITEMS = [
  ['ct', 'CT'],
  ['mri', 'MRI'],
  ['us', '초음파'],
  ['meal', '식대'],
];
const TEXT_FIELDS = ['patient', 'date_from', 'date_to', 'paid_date', 'dept', 'hospital', 'biz_no'];

function openMedForm(c, files = [], opts = {}) {
  let done;
  const result = new Promise((r) => (done = r));
  let outcome = 'stop';
  const q = opts.queue || null;
  const isNew = !c;
  const edit = can('edit');
  const st = { id: uid(), who: '', patient: '', date_from: '', date_to: '', paid_date: '', dept: '', hospital: '', biz_no: '', visit: '외래', memo: '', docs: [], co_date: '', co_received: 0, co_skip: 0, ins_company: '', ins_date: '', ins_received: 0, ins_skip: 0, ...(c || {}) };
  st.docs = (st.docs || []).map((d) => ({ ...d }));
  const fresh = []; // 새 사진: { key, file, url, type, parsed, busy }
  const touched = new Set(); // 손으로 고친 칸은 자동 입력이 덮어쓰지 않아요
  const insList = [...new Set(claims.map((x) => x.ins_company).filter(Boolean))];
  const sheet = openSheet({
    title: isNew ? '새로운 의료비' : '의료비',
    className: 'sheet-tall',
    onClose: () => {
      fresh.forEach((x) => URL.revokeObjectURL(x.url));
      done(outcome);
    },
    body: `<form class="mf" novalidate>
      ${queueBar(q)}
      <h3>📎 서류 사진</h3>
      <div class="docs"></div>
      <p class="ocr" aria-live="polite"></p>
      ${store.me && store.me.admin ? '<button type="button" class="md-chip" data-act="raw" hidden style="margin:-4px 0 8px">🔍 읽은 글자 복사 (잘못 읽을 때 보내 주세요)</button>' : ''}
      <h3>🩺 진료 정보</h3>
      <div class="field"><span>수진자</span><div class="chips who-pick"></div>
        <input name="patient" maxlength="40" placeholder="이름 (가족이 아니면 직접 적기)"></div>
      <div class="grid2">
        <label class="field"><span>진료일 (시작)</span><input name="date_from" type="date"></label>
        <label class="field"><span>진료일 (끝)</span><input name="date_to" type="date"></label>
      </div>
      <label class="field"><span>영수일 <small style="font-weight:500;color:var(--ink-3)">영수증의 영수·수납일</small></span><input name="paid_date" type="date"></label>
      <div class="grid2">
        <label class="field"><span>진료과목</span><input name="dept" maxlength="40" placeholder="예: 소아청소년과"></label>
        <div class="field"><span>진료구분</span><div class="seg visit"><button type="button" data-visit="외래">외래</button><button type="button" data-visit="입원">입원</button></div></div>
      </div>
      <label class="field"><span>의료기관</span><input name="hospital" maxlength="80" placeholder="병원·의원·약국 이름"></label>
      <label class="field"><span>사업자등록번호</span><input name="biz_no" maxlength="20" inputmode="numeric" placeholder="000-00-00000"></label>
      <h3>💳 금액</h3>
      <div class="box"><b style="font-size:13px">급여</b>
        <div class="grid2">${MONEY_FIELDS.slice(0, 2).map(([k, l]) => `<label class="field"><span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></label>`).join('')}</div>
        <label class="field"><span>전액본인부담 <small style="color:var(--ink-3)">(있을 때만)</small></span><input name="pay_full" class="money" inputmode="numeric" placeholder="0"></label>
      </div>
      <div class="box np"><b style="font-size:13px">비급여</b>
        <label class="field"><span>비급여 합계</span><input name="nonpay" class="money" inputmode="numeric" placeholder="0"></label>
        <span class="hint">그중 회사 지원 항목 (있을 때만)</span>
        <div class="grid4">${NP_ITEMS.map(([k, l]) => `<label class="field"><span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></label>`).join('')}</div>
        <p class="hint np-warn" style="color:var(--warn)"></p>
      </div>
      <div class="box"><label class="field"><span>감면·할인 받은 금액 <small style="color:var(--ink-3)">(영수증의 기타감액·감면액 등, 있을 때만)</small></span><input name="discount" class="money" inputmode="numeric" placeholder="0"></label></div>
      <div class="tot"><div><span>진료비 총액</span><b class="t-total">0</b></div><div><span>환자부담금</span><b class="t-patient">0</b></div><div class="t-paidbox" style="display:none;grid-column:1/-1"><span>실제 낸 돈 (환자부담금 − 감면)</span><b class="t-paid">0</b></div></div>
      <p class="hint t-receipt"></p>
      <div class="co-part"${feat('samsung') ? '' : ' hidden'}>
      <h3>🏢 회사 청구 <small style="color:var(--ink-3);font-weight:400">(삼성전자)</small></h3>
      <div class="elig"></div>
      <div class="grid2">
        <label class="field"><span>청구한 날</span><input name="co_date" type="date"></label>
        <label class="field"><span>받은 금액</span><input name="co_received" class="money" inputmode="numeric" placeholder="0"></label>
        <label class="field"><span>입금된 날</span><input name="co_got" type="date"></label>
        <div class="field"><span>&nbsp;</span><button type="button" class="btn" data-act="co-pick">💰 '전자의료비' 입금에서 고르기</button></div>
      </div>
      <p class="hint co-linked"></p>
      <label class="ck"><input type="checkbox" name="co_skip"> 회사에 청구하지 않아요</label>
      </div>
      <h3>🛡 실비 청구</h3>
      <label class="field"><span>보험사</span><input name="ins_company" maxlength="40" list="ins-list" placeholder="예: 삼성화재"><datalist id="ins-list">${insList.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label>
      <div class="grid2">
        <label class="field"><span>청구한 날</span><input name="ins_date" type="date"></label>
        <label class="field"><span>받은 금액</span><input name="ins_received" class="money" inputmode="numeric" placeholder="0"></label>
      </div>
      <label class="ck"><input type="checkbox" name="ins_skip"> 실비 청구하지 않아요</label>
      <label class="field"><span>메모</span><textarea name="memo" rows="2" maxlength="2000"></textarea></label>
      ${edit ? `<div class="row-act">${isNew ? '' : '<button type="button" class="btn danger" data-act="del">삭제</button>'}<button type="button" class="btn primary" data-act="save">${saveLabel(q)}</button></div>` : ''}
    </form>`,
  });
  const f = sheet.body.querySelector('form');
  f.addEventListener('submit', (e) => e.preventDefault());
  const el = (k) => f.querySelector(`[name="${k}"]`);
  const setField = (k, v, auto = false) => {
    const i = el(k);
    if (!i) return;
    if (i.type === 'checkbox') i.checked = !!v;
    else i.value = i.classList.contains('money') ? moneyVal(v) : v || '';
    i.classList.toggle('auto', auto);
  };
  for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS]) setField(k, st[k]);
  setField('discount', st.discount);
  for (const k of [...TEXT_FIELDS, 'co_date', 'co_received', 'co_got', 'co_skip', 'ins_company', 'ins_date', 'ins_received', 'ins_skip', 'memo']) setField(k, st[k]);
  bindMoney(f);

  // 수진자: 가족 칩 + 이름
  const drawWho = () => {
    $('.who-pick', f).innerHTML = store.members
      .map((m) => `<button type="button" class="chip" data-who="${esc(m.id)}" style="--c:${esc(m.color)}" aria-pressed="${st.who === m.id}"><span class="dot"></span>${esc(m.emoji || '')} ${esc(m.name)}</button>`)
      .join('');
  };
  const matchWho = (name) => {
    const n = String(name || '').replace(/\s/g, '');
    if (!n) return '';
    const m = store.members.find((x) => n === x.name || (n.length >= 2 && n.endsWith(x.name)) || (x.name.length >= 2 && n.includes(x.name)));
    return m ? m.id : '';
  };
  drawWho();
  const drawVisit = () => $$('[data-visit]', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.visit === st.visit)));
  drawVisit();

  const read = () => {
    const o = { ...st };
    for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS]) o[k] = toNum(el(k).value);
    o.discount = toNum(el('discount').value);
    for (const k of TEXT_FIELDS) o[k] = el(k).value.trim();
    o.co_date = el('co_date').value;
    o.co_received = toNum(el('co_received').value);
    o.co_got = el('co_got').value;
    o.co_ledger = st.co_ledger || '';
    o.co_skip = el('co_skip').checked ? 1 : 0;
    o.ins_company = el('ins_company').value.trim();
    o.ins_date = el('ins_date').value;
    o.ins_received = toNum(el('ins_received').value);
    o.ins_skip = el('ins_skip').checked ? 1 : 0;
    o.memo = el('memo').value;
    return o;
  };
  const calc = () => {
    const o = read();
    const t = medTotals(o);
    $('.t-total', f).textContent = `${won(t.total)}원`;
    $('.t-patient', f).textContent = `${won(t.patient)}원`;
    $('.t-paidbox', f).style.display = t.discount ? 'grid' : 'none';
    $('.t-paid', f).textContent = `${won(t.paid)}원`;
    const rc = [];
    if (o.receipt_total && o.receipt_total !== t.total) rc.push(`진료비 총액 ${won(o.receipt_total)}원`);
    if (o.receipt_patient && o.receipt_patient !== t.patient) rc.push(`환자부담 총액 ${won(o.receipt_patient)}원`);
    $('.t-receipt', f).textContent = rc.length ? `영수증에 적힌 금액: ${rc.join(', ')} — 다르면 위 칸을 확인해 주세요.` : '';
    $('.np-warn', f).textContent = t.special > o.nonpay && o.nonpay ? 'CT·MRI·초음파·식대를 더한 값이 비급여 합계보다 커요.' : '';
    const kind = patientKind(o);
    const cs = companySupport(o, kind);
    const parts = [['본인부담금', o.pay_self], ...NP_ITEMS.map(([k, l]) => [l, o[k]])].filter(([, v]) => v > 0);
    const who = kind === 'self' ? '본인(직원)' : kind === 'family' ? `가족(${esc(memberById(o.who).name)})` : '가족이 아님';
    const box = $('.elig', f);
    box.className = `elig ${cs.ok ? 'ok' : 'no'}`;
    box.innerHTML =
      kind === 'none'
        ? `수진자를 가족 중에서 고르면 회사 지원 금액을 계산해요.`
        : `${cs.ok ? '✅ <b>회사 지원 가능</b>' : '⛔ <b>회사 지원 대상 아님</b>'} · ${who}<br>
          대상 금액 ${parts.length ? parts.map(([l, v]) => `${l} ${won(v)}`).join(' + ') : '0'}${o.discount ? ` − 감면 ${won(o.discount)}` : ''} = <b>${won(cs.base)}원</b><br>
          ${kind === 'family' ? `가족은 1건에 ${won(FAMILY_FLOOR)}원을 넘는 부분만 → ` : ''}지원 ${won(cs.gross)}원 − 소득세 ${Math.round(CO_TAX * 100)}% ${won(cs.tax)}원<br>
          받을 돈(세후) <b>${won(cs.support)}원</b>`;
  };
  calc();

  // 서류 사진 줄
  const docsBox = $('.docs', f);
  const typeSel = (key, type) =>
    `<select data-type="${esc(key)}" aria-label="서류 종류" ${edit ? '' : 'disabled'}>${DOC_TYPES.map((t) => `<option ${t === type ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const drawDocs = () => {
    docsBox.innerHTML =
      st.docs
        .map(
          (d) => `<div class="doc"><button type="button" class="ph" data-view="${esc(d.id)}"><img src="${mediaUrl(d.thumb || d.id)}" alt="" loading="lazy">${edit ? `<span class="x" data-rm="${esc(d.id)}" aria-label="빼기">✕</span>` : ''}</button>${typeSel(d.id, d.type)}</div>`
        )
        .join('') +
      fresh
        .map(
          (x) => `<div class="doc"><button type="button" class="ph" data-view="${esc(x.key)}"><img src="${esc(x.url)}" alt="">${x.busy ? `<span class="busy">${esc(x.busy)}</span>` : ''}${edit ? `<span class="x" data-rm="${esc(x.key)}" aria-label="빼기">✕</span>` : ''}</button>${typeSel(x.key, x.type)}</div>`
        )
        .join('') +
      (edit ? '<div class="doc add"><button type="button" class="ph" data-act="add">+ 사진<br>더하기</button></div>' : '');
  };
  drawDocs();
  const ocrLine = $('.ocr', f);
  const rawBtn = $('[data-act="raw"]', f);
  if (rawBtn)
    rawBtn.addEventListener('click', async () => {
      // 사진에서 읽은 글자와 위치(숫자만) — 앱이 잘못 읽을 때 원인을 찾는 데 써요
      const raws = fresh.filter((x) => x.raw).map((x) => ({ type: x.type, text: x.raw.text, words: (x.raw.words || []).map((w) => [w[0], Math.round(w[1]), Math.round(w[2]), Math.round(w[3]), Math.round(w[4])]) }));
      const s = JSON.stringify(raws);
      try {
        await navigator.clipboard.writeText(s);
        toast(`읽은 글자를 복사했어요 (${Math.round(s.length / 1000)}KB). 대화창에 붙여넣어 보내 주세요.`, { ms: 4000 });
      } catch {
        const ta = document.createElement('textarea');
        ta.value = s;
        ta.style.cssText = 'width:100%;height:50vh;font-size:11px';
        openSheet({ title: '읽은 글자', body: ta });
        ta.select();
      }
    });

  // 읽은 결과를 칸에 넣기 (손으로 고친 칸은 그대로)
  const applyParsed = () => {
    if (rawBtn) rawBtn.hidden = !fresh.some((x) => x.raw);
    const results = fresh.filter((x) => x.parsed).map((x) => ({ ...x.parsed, type: x.type }));
    if (!results.length) return 0;
    const m = mergeMed(results);
    let n = 0;
    const put = (k, v) => {
      if (v === undefined || v === null || v === '' || touched.has(k)) return;
      setField(k, v, !!v);
      if (v) n++;
    };
    for (const k of TEXT_FIELDS) put(k, m[k]);
    for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS]) put(k, m[k] || (results.some((r) => isReceipt(r.type)) ? 0 : undefined));
    if (m.discount) put('discount', m.discount);
    if (m.visit && !touched.has('visit')) {
      st.visit = m.visit;
      drawVisit();
    }
    st.receipt_total = m.receipt_total || 0;
    st.receipt_patient = m.receipt_patient || 0;
    if (!touched.has('who') && !st.who) {
      const w = matchWho(m.patient);
      if (w) {
        st.who = w;
        drawWho();
      }
    }
    calc();
    return n;
  };
  const analyzeAll = async (list) => {
    let failed = 0;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      x.busy = '읽는 중…';
      drawDocs();
      try {
        const r = await readText(x.file, (msg) => (ocrLine.textContent = `${i + 1}/${list.length} ${msg}`));
        if (r.file) {
          // 똑바로 돌린 사진으로 바꿔서 저장해요
          x.file = r.file;
          URL.revokeObjectURL(x.url);
          x.url = URL.createObjectURL(r.file);
        }
        x.parsed = parseMed(r.text, r.words);
        x.raw = { text: r.text, words: r.words };
        x.type = x.parsed.type;
        x.via = r.via;
      } catch (err) {
        failed++;
        ocrLine.textContent = `${i + 1}번째 사진 읽기 실패: ${err.message}`;
      }
      x.busy = '';
      drawDocs();
      applyParsed();
    }
    const kinds = list.filter((x) => x.parsed).map((x) => x.type);
    if (kinds.length)
      ocrLine.textContent = `${kinds.join(', ')} — 보라색 칸은 사진에서 읽어 채웠어요. 꼭 확인해 주세요.${failed ? ` (${failed}장 실패)` : ''}${list.some((x) => x.via === 'device') ? ' (휴대폰 안에서 읽음)' : ''}`;
  };
  const addFiles = (fs) => {
    // 새 사진을 올리면 그 사진이 기준이에요: 전에 손으로 고친 칸도 다시 사진 값으로 채워요
    touched.clear();
    const list = fs.map((file) => ({ key: uid(), file, url: URL.createObjectURL(file), type: '기타', parsed: null, busy: '대기' }));
    fresh.push(...list);
    drawDocs();
    analyzeAll(list);
  };
  if (files.length) addFiles(files);
  if (opts.pre && opts.pre.length) {
    // 미리 읽어 둔 사진 (여러 장을 건별로 나눈 것)
    fresh.push(...opts.pre.map((x) => ({ key: uid(), file: x.file, url: URL.createObjectURL(x.file), type: x.parsed.type || '기타', parsed: x.error ? null : x.parsed, via: x.via, raw: x.raw, busy: '' })));
    drawDocs();
    applyParsed();
    const kinds = fresh.map((x) => x.type);
    const bad = opts.pre.filter((x) => x.error);
    ocrLine.textContent = `${kinds.join(', ')} — 보라색 칸은 사진에서 읽어 채웠어요. 꼭 확인해 주세요.${bad.length ? ` (${bad.length}장 읽기 실패: ${bad[0].error})` : ''}`;
  }

  f.addEventListener('input', (e) => {
    const n = e.target.name;
    if (n) {
      touched.add(n);
      e.target.classList.remove('auto');
    }
    if (n === 'patient') {
      const w = matchWho(e.target.value);
      if (w !== st.who && w) {
        st.who = w;
        drawWho();
      }
    }
    calc();
  });
  f.addEventListener('change', (e) => {
    const s = e.target.closest('[data-type]');
    if (s) {
      const d = st.docs.find((x) => x.id === s.dataset.type) || fresh.find((x) => x.key === s.dataset.type);
      if (d) d.type = s.value;
      if (fresh.includes(d)) applyParsed();
    }
    calc();
  });
  const coLinked = () => {
    const p = f.querySelector('.co-linked');
    if (p) p.textContent = st.co_ledger ? '가계부 입금 내역과 연결돼 있어요.' : '';
  };
  coLinked();
  f.addEventListener('click', async (e) => {
    // 🏢 회사 의료비: 가계부의 '전자의료비' 입금 중에서 골라 받은 금액·입금된 날 채우기
    const cp = e.target.closest('[data-act="co-pick"]');
    if (cp) {
      const from = el('co_date').value || el('paid_date').value || el('date_from').value || addDaysStr(todayStr(), -180);
      let rows = [];
      try {
        rows = await busy(cp, () => api(`/ledger?from=${addDaysStr(from, -3)}&to=${addDaysStr(todayStr(), 1)}`));
      } catch (err) {
        return toast(err.message);
      }
      const hits = (Array.isArray(rows) ? rows : rows.rows || [])
        .filter((r) => r.type === 'income' && /전자\s*의료비/.test(`${r.title || ''} ${r.memo || ''} ${r.merchant || ''}`))
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      if (!hits.length) return toast(`${from} 이후 가계부에 '전자의료비' 입금이 없어요. 은행 내역을 먼저 가져와 주세요.`, { ms: 4000 });
      const used = new Map(claims.filter((c) => c.co_ledger && c.id !== st.id).map((c) => [c.co_ledger, c]));
      const k = await chooseSheet(
        '회사에서 들어온 의료비 입금을 골라 주세요. 받은 금액과 입금된 날이 채워져요.',
        hits.slice(0, 30).map((r) => {
          const u = used.get(r.id);
          return { key: r.id, label: `${r.date.slice(5).replace('-', '/')} · ${won(r.amount)}원${u ? ` · (이미 ${u.patient || ''} ${u.hospital || ''} 청구에 연결)` : ''}`, primary: !u };
        }),
        { title: '💰 전자의료비 입금' },
      );
      if (!k) return;
      const r = hits.find((x) => x.id === k);
      el('co_received').value = won(r.amount);
      el('co_got').value = r.date;
      st.co_ledger = r.id;
      coLinked();
      el('co_received').dispatchEvent(new Event('input', { bubbles: true }));
      toast(`${r.date.slice(5).replace('-', '/')} ${won(r.amount)}원을 넣었어요`);
      return;
    }
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      e.stopPropagation();
      const k = rm.dataset.rm;
      st.docs = st.docs.filter((d) => d.id !== k);
      const i = fresh.findIndex((x) => x.key === k);
      if (i >= 0) {
        URL.revokeObjectURL(fresh[i].url);
        fresh.splice(i, 1);
        // 지운 사진에서 읽어 넣은 값은 빼고, 남은 사진으로 다시 채워요
        if (fresh.some((x) => x.parsed)) applyParsed();
        else {
          $$('input.auto', f).forEach((el) => {
            el.value = el.classList.contains('money') ? '0' : '';
            el.classList.remove('auto');
          });
          st.receipt_total = 0;
          st.receipt_patient = 0;
          calc();
        }
      }
      return drawDocs();
    }
    const v = e.target.closest('[data-view]');
    if (v) {
      // 저장된 사진 + 새로 올린 사진을 한 화면에서 (앱 안에서 열어서 뒤로가기로 사진만 닫혀요)
      const all = [...st.docs.map((d) => ({ key: d.id, id: d.id, kind: 'image', name: d.type })), ...fresh.map((x) => ({ key: x.key, src: x.url, kind: 'image', name: x.type }))];
      return openViewer(all, Math.max(0, all.findIndex((x) => x.key === v.dataset.view)));
    }
    const w = e.target.closest('[data-who]');
    if (w && edit) {
      st.who = st.who === w.dataset.who ? '' : w.dataset.who;
      touched.add('who');
      const m = memberById(st.who);
      if (m && !el('patient').value.trim()) setField('patient', m.name);
      drawWho();
      return calc();
    }
    const vb = e.target.closest('[data-visit]');
    if (vb && edit) {
      st.visit = vb.dataset.visit;
      touched.add('visit');
      return drawVisit();
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'skip') {
      outcome = 'skip';
      return closeSheet(sheet);
    }
    if (act === 'add') {
      const k = await chooseSheet('서류 사진을 더할게요.', [{ key: 'cam', label: '📷 여러 장 찍기', primary: true }, { key: 'pick', label: '🖼 사진 고르기' }], { title: '사진 더하기' });
      if (!k) return;
      await wait(450);
      let fs = [];
      if (k === 'cam') {
        const { openMultiCamera } = await import('./camera.js');
        fs = await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` });
      } else fs = await pickFiles({ multiple: true });
      if (fs.length) addFiles(fs);
      return;
    }
    if (act === 'del') {
      closeSheet(sheet);
      await wait(450);
      if (!(await confirmSheet('이 의료비 기록을 지울까요? 서류 사진도 함께 지워져요.', { ok: '삭제', danger: true }))) return;
      await api(`/med/${encodeURIComponent(st.id)}`, { method: 'DELETE' });
      claims = claims.filter((x) => x.id !== st.id);
      drawClaims();
      return toast('지웠어요.');
    }
    if (act === 'save') {
      if (fresh.some((x) => x.busy)) return toast('사진을 다 읽을 때까지 잠시만 기다려 주세요.');
      return busy(b, async () => {
        const body = read();
        if (body.date_to && body.date_from && body.date_to < body.date_from) return toast('진료 끝난 날이 시작일보다 빨라요.');
        // 새로 넣는 건이 이미 있는 의료비와 같아 보이면 한 번 알려 주고, 한 번 더 누르면 저장
        if (isNew && !st.dupOk) {
          const dup = findDupMed(body, st.id);
          if (dup) {
            st.dupOk = true;
            const warn = document.createElement('p');
            warn.className = 'med-dup';
            warn.innerHTML = `⚠️ 이미 넣은 의료비와 같아 보여요: <b>${esc(dup.hospital || '병원 미상')}</b> ${dup.date_from ? fmtYD(dup.date_from) : ''} ${won(medTotals(dup).patient)}원.<br>겹치면 <b>건너뛰기</b>(또는 닫기)를 누르고, 다른 건이면 <b>그래도 저장</b>을 눌러 주세요.`;
            (b.closest('.row-act') || b.parentElement).before(warn);
            b.textContent = '그래도 저장';
            warn.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
          }
        }
        if (!body.date_to) body.date_to = body.date_from;
        try {
          const docs = [...st.docs];
          for (let i = 0; i < fresh.length; i++) {
            b.textContent = `사진 올리는 중 ${i + 1}/${fresh.length}`;
            const up = await uploadPhoto(st.id, fresh[i].file);
            docs.push({ id: up.id, thumb: up.thumb, type: fresh[i].type });
          }
          body.docs = docs;
          const saved = await api(isNew ? '/med' : `/med/${encodeURIComponent(st.id)}`, send(isNew ? 'POST' : 'PUT', body));
          claims = isNew ? [saved, ...claims] : claims.map((x) => (x.id === saved.id ? saved : x));
          claims.sort((a, b2) => (b2.date_from || '').localeCompare(a.date_from || ''));
          fresh.length = 0;
          drawClaims();
          outcome = 'saved';
          closeSheet(sheet);
          if (!q || q.n < 2) toast('저장했어요.');
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
    }
  });
  if (!edit) $$('input,textarea,select', f).forEach((i) => (i.disabled = true));
  return result;
}

// ================= 📊 의료비 통계 =================
// 기간을 고르면 금액·급여/비급여·회사/실비 청구·월별·과목별·병원별·사람별로 모아 보여요.
const STAT_CSS = `
.ms{display:grid;gap:12px}
.ms-per{display:flex;gap:6px;flex-wrap:wrap}
.ms-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
@media (min-width:600px){.ms-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
.ms-tiles div{border-radius:12px;background:var(--paper);padding:8px 10px;display:grid;gap:1px}
.ms-tiles span{font-size:12px;color:var(--ink-3)}
.ms-tiles b{font-size:18px;font-variant-numeric:tabular-nums}
.ms-tiles small{font-size:11.5px;color:var(--ink-3)}
.ms-box{border:1px solid var(--rule);border-radius:14px;padding:10px 12px;display:grid;gap:6px}
.ms-box h4{margin:0;font-size:14.5px}
.ms-row{display:grid;grid-template-columns:minmax(4.5em,8em) minmax(0,1fr) auto;gap:8px;align-items:center;font-size:13px}
.ms-row .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-2)}
.ms-row .bar{height:10px;border-radius:5px;background:var(--paper);overflow:hidden;display:flex}
.ms-row .bar i{display:block;height:100%}
.ms-row .v{font-variant-numeric:tabular-nums;font-weight:600;text-align:right;white-space:nowrap}
.ms-row .v small{font-weight:400;color:var(--ink-3)}
.ms-kv{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;font-size:13.5px}
.ms-kv span{color:var(--ink-2)}
.ms-kv b{text-align:right;font-variant-numeric:tabular-nums}
.ms-kv .sub{padding-left:10px;font-size:12.5px;color:var(--ink-3)}
.ms-leg{display:flex;gap:10px;font-size:11.5px;color:var(--ink-3)}
.ms-leg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:3px;vertical-align:-1px}
`;
const C_PAY = '#2f6fd6'; // 급여 본인부담
const C_NON = '#e8590c'; // 비급여
function openMedStats() {
  injectStyle('med-stat-css', STAT_CSS);
  const box = document.createElement('div');
  box.className = 'ms';
  const sheet = openSheet({ title: '📊 의료비 통계', body: box, className: 'sheet-wide' });
  const y = todayStr().slice(0, 4);
  const PERS = [
    ['y0', `${y}년`, `${y}-01-01`, `${y}-12-31`],
    ['y1', `${Number(y) - 1}년`, `${Number(y) - 1}-01-01`, `${Number(y) - 1}-12-31`],
    ['m12', '최근 12개월', (() => {
      const d = new Date();
      d.setMonth(d.getMonth() - 11, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    })(), '9999-12-31'],
    ['all', '전체', '0000-00-00', '9999-12-31'],
  ];
  let per = storageGet('ms_per', 'y0');
  if (!PERS.some((p) => p[0] === per)) per = 'y0';
  const draw = () => {
    const [, label, from, to] = PERS.find((p) => p[0] === per);
    const rows = claimRows().filter((r) => {
      const d = claimDate(r.c);
      return d >= from && d <= to;
    });
    const n = (c, k) => Number(c[k]) || 0;
    const tot = { total: 0, patient: 0, discount: 0, paySelf: 0, nhis: 0, nonpay: 0, ct: 0, mri: 0, us: 0, meal: 0, coTarget: 0, coClaimed: 0, coGot: 0, insClaimed: 0, insGot: 0 };
    for (const { c, t, co } of rows) {
      tot.total += t.total;
      tot.patient += t.patient;
      tot.discount += t.discount;
      tot.paySelf += n(c, 'pay_self') + n(c, 'pay_full');
      tot.nhis += n(c, 'pay_nhis');
      tot.nonpay += n(c, 'nonpay');
      for (const k of ['ct', 'mri', 'us', 'meal']) tot[k] += n(c, k);
      if (!c.co_skip && co.cs && co.cs.ok) tot.coTarget += co.cs.support;
      if (c.co_date) tot.coClaimed += 1;
      tot.coGot += n(c, 'co_received');
      if (c.ins_date) tot.insClaimed += 1;
      tot.insGot += n(c, 'ins_received');
    }
    const back = tot.coGot + tot.insGot;
    // 묶어서 세기: 이름 → { n, pay(급여 본인부담), non(비급여) }
    const group = (keyOf) => {
      const m = new Map();
      for (const { c } of rows) {
        const k = keyOf(c) || '(없음)';
        const g = m.get(k) || { n: 0, pay: 0, non: 0 };
        g.n += 1;
        g.pay += n(c, 'pay_self') + n(c, 'pay_full');
        g.non += n(c, 'nonpay');
        m.set(k, g);
      }
      return [...m].sort((a, b) => b[1].pay + b[1].non - (a[1].pay + a[1].non));
    };
    const bars = (list, limit = 8) => {
      const max = Math.max(1, ...list.map(([, g]) => g.pay + g.non));
      return list
        .slice(0, limit)
        .map(
          ([k, g]) => `<div class="ms-row"><span class="n">${esc(k)}</span><span class="bar"><i style="width:${(g.pay / max) * 100}%;background:${C_PAY}"></i><i style="width:${(g.non / max) * 100}%;background:${C_NON}"></i></span><span class="v">${won(g.pay + g.non)} <small>${g.n}건</small></span></div>`
        )
        .join('') + (list.length > limit ? `<p class="hint" style="margin:0">… 그 밖에 ${list.length - limit}곳</p>` : '');
    };
    const month = group((c) => claimDate(c).slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]));
    const who = (c) => {
      const m = c.who && memberById(c.who);
      return m ? `${m.emoji || ''} ${m.name}`.trim() : c.patient || '';
    };
    box.innerHTML = `
      <div class="ms-per">${PERS.map(([k, t]) => `<button type="button" class="md-chip" data-per="${k}" aria-pressed="${k === per}">${t}</button>`).join('')}</div>
      ${rows.length ? `
      <div class="ms-tiles">
        <div><span>병원비 (환자 부담)</span><b>${won(tot.patient)}원</b><small>${rows.length}건 · 진료비 총액 ${man(tot.total)}</small></div>
        <div><span>돌려받은 돈</span><b>${won(back)}원</b><small>회사 ${man(tot.coGot)} · 실비 ${man(tot.insGot)}</small></div>
        <div><span>실제로 낸 돈</span><b>${won(Math.max(0, tot.patient - tot.discount - back))}원</b><small>환자 부담${tot.discount ? ` − 감면 ${won(tot.discount)}` : ''} − 돌려받은 돈</small></div>
        <div><span>돌려받은 비율</span><b>${tot.patient ? Math.round((back / tot.patient) * 100) : 0}%</b><small>${label}</small></div>
      </div>
      <section class="ms-box"><h4>급여 · 비급여</h4><div class="ms-kv">
        <span>급여 본인부담 (전액본인부담 포함)</span><b>${won(tot.paySelf)}원</b>
        <span>비급여</span><b>${won(tot.nonpay)}원</b>
        ${['ct', 'mri', 'us', 'meal'].filter((k) => tot[k]).map((k) => `<span class="sub">└ ${{ ct: 'CT', mri: 'MRI', us: '초음파', meal: '식대' }[k]}</span><b class="sub">${won(tot[k])}원</b>`).join('')}
        <span>공단부담 (참고)</span><b>${won(tot.nhis)}원</b>
      </div></section>
      <section class="ms-box"><h4>회사 · 실비 청구</h4><div class="ms-kv">
        <span>🏢 회사 지원 대상 금액</span><b>${won(tot.coTarget)}원</b>
        <span class="sub">청구한 건 · 받은 돈</span><b class="sub">${tot.coClaimed}건 · ${won(tot.coGot)}원</b>
        <span>🛡 실비 청구한 건</span><b>${tot.insClaimed}건</b>
        <span class="sub">받은 돈</span><b class="sub">${won(tot.insGot)}원</b>
      </div></section>
      <p class="ms-leg"><span><i style="background:${C_PAY}"></i>급여 본인부담</span><span><i style="background:${C_NON}"></i>비급여</span></p>
      <section class="ms-box"><h4>월별</h4>${bars(month, 24)}</section>
      <section class="ms-box"><h4>과목별</h4>${bars(group((c) => c.dept))}</section>
      <section class="ms-box"><h4>병원별</h4>${bars(group((c) => c.hospital))}</section>
      <section class="ms-box"><h4>사람별</h4>${bars(group(who))}</section>
      <section class="ms-box"><h4>외래 · 입원</h4>${bars(group((c) => c.visit || '외래'))}</section>`
      : `<p class="md-empty">${esc(label)}에는 의료비 기록이 없어요.</p>`}`;
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-per]');
    if (!b) return;
    per = b.dataset.per;
    storageSet('ms_per', per);
    draw();
  });
  draw();
  return sheet;
}
