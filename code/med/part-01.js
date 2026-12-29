// med.js — 조각 1 (읽기용으로 편 사본. 원본: server/med.js)
// 이 조각의 이름들: CSS, SORTS, addDaysStr, cpQuery, panel, coupons, claims, vision, visionOff, showUsed, medFilter, mediaUrl, fmtD, fmtYD, mount, load, drawQuota, draw, sortKey, sortRev, cpUses, cpSpent, cpLeft, couponDday, cpNorm, cpMatch, cpCodeHtml, sortedCoupons, drawCoupons, patientKind, coState, insState, whoBadge, man, claimDate, claimRows, drawClaims, fitFive, onClick, redateClaims, pickFiles, keepFiles, wait, tesseractJob, loadTesseract, rotateBlob, readText, readBarcode, uploadPhoto, moneyVal, bindMoney, newCoupon, findCoupon, splitCoupons

// 나의 기록장 — 의료비/쿠폰 탭 (med.js)
// 위: 쿠폰 (사진·바코드·만료일). 아래: 병원비 청구 (서류 사진 → 자동 입력 → 회사 청구·실비 청구 따로 관리)
// 가계부 권한이 있는 사람만 봐요.
import {
  $,
  $$,
  esc,
  uid,
  won,
  api,
  send,
  injectStyle,
  openSheet,
  closeSheet,
  confirmSheet,
  chooseSheet,
  busy,
  toast,
  store,
  can,
  compressImage,
  todayStr,
  daysBetween,
  storageGet,
  storageSet,
  openViewer,
  memberById,
  feat,
} from "./core.js";
import {
  parseMed,
  mergeMed,
  parseCoupon,
  medTotals,
  companySupport,
  DOC_TYPES,
  isReceipt,
  toNum,
  FAMILY_FLOOR,
  CO_TAX,
  groupMedDocs,
} from "./medparse.js";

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
  ["exp", "만료일"],
  ["abc", "ㄱㄴㄷ"],
  ["amt", "금액"],
];
const addDaysStr = (d, k) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + k);
  return t.toISOString().slice(0, 10);
};
let cpQuery = "";
let panel = null;
let coupons = [];
let claims = [];
let vision = null; // { ready, used, limit }
let visionOff = ""; // 'nokey' | 'quota' → 휴대폰 안 읽기로
let showUsed = false;
let medFilter = "todo";

const mediaUrl = (id) => `/api/media/${encodeURIComponent(id)}`;
const fmtD = (s) => (s ? `${Number(s.slice(5, 7))}.${Number(s.slice(8, 10))}` : "");
const fmtYD = (s) => (s ? `${s.slice(2, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)}` : "");

export async function mount(p) {
  panel = p;
  injectStyle("med-css", CSS);
  if (!can("ledger")) {
    panel.innerHTML = '<p class="md-empty">가계부 권한이 있는 사람만 볼 수 있어요.</p>';
    return;
  }
  panel.innerHTML = `
    <div class="md">
      <header class="md-head"><h1>의료비/쿠폰</h1><span class="q"></span></header>
      <section class="md-sec" aria-label="쿠폰">
        <header><h2>🎟 쿠폰<small class="cp-n"></small></h2>${can("edit") ? '<button type="button" class="btn sm primary" data-act="cp-new">+ 쿠폰</button>' : ""}</header>
        <div class="md-tools cp-sorts" role="group" aria-label="정렬"></div>
        <div class="cp-find" hidden><input type="search" placeholder="쿠폰 이름·번호·메모로 찾기 (번호 일부만 써도 돼요)" aria-label="쿠폰 찾기" enterkeyhint="search"></div>
        <ul class="cp-list"></ul>
      </section>
      <section class="md-sec" aria-label="의료비">
        <header><h2>🏥 의료비<small class="mc-n"></small></h2>${can("edit") ? '<button type="button" class="btn sm primary" data-act="mc-new">+ 새로운 의료비</button>' : ""}</header>
        <div class="md-sum"></div>
        <div class="md-tools mc-filter" role="group" aria-label="보기"></div>
        <ul class="mc-list"></ul>
      </section>
    </div>`;
  panel.addEventListener("click", onClick);
  panel.addEventListener("input", (e) => {
    if (!e.target.closest(".cp-find")) return;
    cpQuery = e.target.value;
    drawCoupons();
  });
  await load();
}

async function load() {
  try {
    [coupons, claims, vision] = await Promise.all([api("/coupons"), api("/med"), api("/vision").catch(() => null)]);
  } catch (err) {
    toast(err.message, { sticky: true });
  }
  draw();
}

function drawQuota() {
  if (!panel) return; // 스크랩 탭에서 글자 읽기만 빌려 쓸 때
  const q = $(".md-head .q", panel);
  if (!q) return;
  if (!vision) q.textContent = "";
  else if (!vision.ready) q.textContent = "사진 읽기: 휴대폰 안에서 (Google Vision 키 없음)";
  else q.textContent = `Google 사진 읽기 이번 달 ${vision.used}/${vision.limit}장`;
}

function draw() {
  drawQuota();
  drawCoupons();
  drawClaims();
}

// ================= 쿠폰 =================
const sortKey = () => {
  const k = storageGet("cp_sort", "exp");
  return SORTS.some(([x]) => x === k) ? k : "exp";
};
const sortRev = () => !!storageGet("cp_rev", false);
// 일부 사용: uses = [{date, amount, memo}] → 잔액 = 금액 − 쓴 돈 합계
function cpUses(c) {
  let a = c && c.uses;
  if (typeof a === "string")
    try {
      a = JSON.parse(a || "[]");
    } catch {
      a = [];
    }
  return Array.isArray(a) ? a : [];
}
const cpSpent = (c) => cpUses(c).reduce((s, u) => s + (Number(u.amount) || 0), 0);
const cpLeft = (c) => Math.max(0, (Number(c.amount) || 0) - cpSpent(c));
function couponDday(c) {
  if (!c.expires) return { cls: "none", text: "기한 없음" };
  const d = daysBetween(todayStr(), c.expires);
  if (d < 0) return { cls: "over", text: `${-d}일 지남` };
  if (d === 0) return { cls: "soon", text: "오늘까지" };
  return { cls: d <= 7 ? "soon" : "", text: `D-${d}` };
}
// 찾기: 이름·메모·장소는 글자 그대로, 쿠폰 번호는 띄어쓰기·'-' 빼고 비교 (일부 숫자만 넣어도 찾아요)
const cpNorm = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, "");
function cpMatch(c, query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return true;
  if (
    [c.title, c.memo, c.place, c.code].some((v) =>
      String(v || "")
        .toLowerCase()
        .includes(q),
    )
  )
    return true;
  const n = cpNorm(q);
  return n.length >= 2 && cpNorm(c.code).includes(n);
}
// 쿠폰 번호 보기 좋게: 숫자만 길게 이어지면 4자리씩 띄워요. 찾는 부분은 굵게
function cpCodeHtml(code, query) {
  let raw = String(code || "")
    .split("\n")[0]
    .trim();
  if (/^\d{9,}$/.test(raw)) raw = raw.replace(/(\d{4})(?=\d)/g, "$1 ");
  const n = cpNorm(query);
  if (n.length < 2) return esc(raw);
  // 띄어쓰기를 건너뛰며 찾은 자리를 굵게
  const idx = [];
  for (let i = 0; i < raw.length; i++) if (/[0-9a-z가-힣]/i.test(raw[i])) idx.push(i);
  const flat = idx.map((i) => raw[i].toLowerCase()).join("");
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
    exp: (a, b) => (a.expires || "9999").localeCompare(b.expires || "9999"),
    abc: (a, b) => (a.title || "").localeCompare(b.title || "", "ko"),
    amt: (a, b) => (cpUses(b).length ? cpLeft(b) : b.amount || 0) - (cpUses(a).length ? cpLeft(a) : a.amount || 0),
  }[k];
  // 사용한(완료) 쿠폰은 맨 아래
  return list.sort(
    (a, b) =>
      (a.used ? 1 : 0) - (b.used ? 1 : 0) || dir * cmp(a, b) || (a.title || "").localeCompare(b.title || "", "ko"),
  );
}
function drawCoupons() {
  const k = sortKey();
  const rev = sortRev();
  const live = coupons.filter((c) => !c.used).length;
  $(".cp-n", panel).textContent = coupons.length ? ` ${live}장` : "";
  const arrow = (key) => {
    const asc = { exp: "↑", abc: "↑", amt: "↓" }[key];
    const flip = { "↑": "↓", "↓": "↑" };
    return k === key ? ` ${rev ? flip[asc] : asc}` : "";
  };
  $(".cp-sorts", panel).innerHTML =
    SORTS.map(
      ([key, label]) =>
        `<button type="button" class="md-chip" data-sort="${key}" aria-pressed="${k === key}" title="한 번 더 누르면 거꾸로">${label}${arrow(key)}</button>`,
    ).join("") +
    `<button type="button" class="md-chip sw" data-act="cp-find" aria-pressed="${!!cpQuery}" aria-label="쿠폰 찾기">🔍</button>`;
  const findBox = $(".cp-find", panel);
  if (findBox) findBox.hidden = !findBox.dataset.open && !cpQuery;
  const list = sortedCoupons();
  const ul = $(".cp-list", panel);
  ul.innerHTML = list.length
    ? list
        .map((c) => {
          const dd = couponDday(c);
          return `<li><button type="button" class="cp-row${c.used ? " used" : ""}" data-cp="${esc(c.id)}">
            <span class="th">${c.thumb || c.photo ? `<img src="${mediaUrl(c.thumb || c.photo)}" alt="" loading="lazy">` : "🎟"}</span>
            <span style="min-width:0"><span class="t" style="display:block">${esc(c.title || "(제목 없음)")}</span>
              ${c.code ? `<span class="cd">${cpCodeHtml(c.code, cpQuery)}</span>` : ""}
              <span class="s" style="display:block">${c.expires ? `~${fmtYD(c.expires)}` : ""}${c.memo ? ` · ${esc(c.memo.split("\n")[0])}` : ""}</span></span>
            <span class="r">${c.amount ? (cpUses(c).length ? `<span class="amt">잔액 ${won(cpLeft(c))}원</span><small class="of">/ ${won(c.amount)}원</small>` : `<span class="amt">${won(c.amount)}원</span>`) : cpUses(c).length ? `<small class="of">쓴 돈 ${won(cpSpent(c))}원</small>` : ""}${c.used ? "" : `<span class="dday ${dd.cls}">${dd.text}</span>`}</span>
            ${c.used ? '<span class="stamp" aria-label="사용 완료">완료</span>' : ""}
          </button></li>`;
        })
        .join("")
    : `<li class="md-empty">${cpQuery ? `'${esc(cpQuery)}' 쿠폰이 없어요.` : "쿠폰 사진을 올려 두면 만료일 순서로 보여 드려요."}</li>`;
}

// ================= 의료비 =================
function patientKind(c) {
  if (!c.who || !memberById(c.who)) return "none";
  return c.who === store.owner_member ? "self" : "family";
}
function coState(c) {
  const cs = companySupport(c, patientKind(c));
  if (!feat("samsung") && !c.co_date && !(c.co_received > 0)) return { cls: "off hide-co", text: "", todo: false, cs }; // 삼성전자 기능을 끄면 회사 청구는 안 보여요
  if (c.co_skip) return { cls: "off", text: "회사 · 안 함", todo: false, cs };
  if (c.co_received > 0)
    return {
      cls: "done",
      text: `회사 · ${c.co_got ? `${fmtD(c.co_got)} ` : ""}받음 ${won(c.co_received)}원`,
      todo: false,
      cs,
    };
  if (c.co_date)
    return {
      cls: "wait",
      text: `회사 · ${fmtD(c.co_date)} 청구함${cs.support ? ` (${won(cs.support)}원)` : ""}`,
      todo: true,
      cs,
    };
  if (!cs.ok) return { cls: "off", text: `회사 · 대상 아님`, todo: false, cs };
  return { cls: "todo", text: `회사 · 청구 가능 ${won(cs.support)}원 (세후)`, todo: true, cs };
}
function insState(c) {
  if (c.ins_skip) return { cls: "off", text: "실비 · 안 함", todo: false };
  if (c.ins_received > 0) return { cls: "done", text: `실비 · 받음 ${won(c.ins_received)}원`, todo: false };
  if (c.ins_date)
    return {
      cls: "wait",
      text: `실비 · ${esc(c.ins_company || "")} ${fmtD(c.ins_date)} 청구함`.replace("  ", " "),
      todo: true,
    };
  return { cls: "todo", text: "실비 · 청구 전", todo: true };
}
function whoBadge(c) {
  const m = c.who && memberById(c.who);
  if (m) return `<span class="who-b" style="--c:${esc(m.color)}">${esc(m.emoji || "")} ${esc(m.name)}</span>`;
  return c.patient ? `<span class="who-b">${esc(c.patient)}</span>` : "";
}
const man = (n) => {
  const v = (Number(n) || 0) / 10000;
  return `${v >= 100 ? Math.round(v).toLocaleString("ko-KR") : Math.round(v * 10) / 10}만원`;
};
const claimDate = (c) => c.date_from || (c.created_at || "").slice(0, 10) || "";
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
      <p><span>청구필요</span><b>${need}건</b><small>${needAmt ? man(needAmt) : "&nbsp;"}</small></p>
      <p><span>처리완료</span><b>${done}건</b><small>${wait ? `청구 후 대기 ${wait}건` : "&nbsp;"}</small></p>
      <p><span>지급금액</span><b>${man(paid)}</b><small>&nbsp;</small></p></div></div>`;
  $(".mc-n", panel).textContent = claims.length ? ` ${claims.length}건` : "";
  $(".md-sum", panel).innerHTML = claims.length
    ? (feat("samsung") || coWait.length || coDone.length
        ? box(
            "🏢 회사",
            coNeed.length,
            sum(coNeed, (r) => r.co.cs.support),
            coWait.length,
            coDone.length,
            sum(coDone, (r) => r.c.co_received),
          )
        : "") +
      box(
        "🛡 실비",
        insNeed.length,
        sum(insNeed, (r) => r.t.paid),
        insWait.length,
        insDone.length,
        sum(insDone, (r) => r.c.ins_received),
      )
    : "";
  $(".mc-filter", panel).innerHTML = claims.length
    ? `<button type="button" class="md-chip" data-act="mc-stats">📊 의료비 통계</button>${can("edit") ? '<button type="button" class="md-chip" data-act="mc-redate">📅 날짜 다시 맞추기</button>' : ""}`
    : "";
  // 처리 중인 건(청구 전·청구 후 대기)이 위, 끝난 건은 아래. 각각 최근 날짜가 위로
  const byDate = (a, b) =>
    claimDate(b.c).localeCompare(claimDate(a.c)) ||
    String(b.c.created_at || "").localeCompare(String(a.c.created_at || ""));
  const list = rows
    .filter((r) => !r.done)
    .sort(byDate)
    .concat(rows.filter((r) => r.done).sort(byDate));
  const ul = $(".mc-list", panel);
  ul.innerHTML = list.length
    ? list
        .map(({ c, co, ins, t, done }) => {
          const when = c.date_from
            ? c.date_to && c.date_to !== c.date_from
              ? `${fmtYD(c.date_from)}~${fmtD(c.date_to)}`
              : fmtYD(c.date_from)
            : "날짜 없음";
          return `<li><button type="button" class="mc-card${done ? " done" : ""}" data-mc="${esc(c.id)}">
            ${co.cls === "done" || ins.cls === "done" ? `<span class="stamps">${co.cls === "done" ? '<span class="stamp2 co" aria-label="회사 처리 완료">회사 완료</span>' : ""}${ins.cls === "done" ? '<span class="stamp2 ins" aria-label="실비 처리 완료">실비 완료</span>' : ""}</span>` : ""}
            <span class="l1">${esc(when)} ${whoBadge(c)} <span>${esc(c.visit || "외래")}${c.dept ? ` · ${esc(c.dept)}` : ""}</span>${c.docs && c.docs.length ? `<span>📎${c.docs.length}</span>` : ""}</span>
            ${c.paid_date && c.paid_date !== c.date_to ? `<span class="l1" style="margin-top:-2px"><span>영수 ${esc(fmtYD(c.paid_date))}</span></span>` : ""}
            <span class="l2"><b>${esc(c.hospital || "(의료기관 없음)")}</b><span class="amt">${won(t.paid)}원${t.discount ? `<small style="display:block;font-size:11px;color:var(--ink-3);font-weight:600">감면 −${won(t.discount)}</small>` : ""}</span></span>
            <span class="l3">${co.text ? `<span class="st ${co.cls}">${co.text}</span>` : ""}<span class="st ${ins.cls}">${ins.text}</span></span>
          </button></li>`;
        })
        .join("")
    : '<li class="md-empty">병원에서 받은 서류를 찍어 올리면 자동으로 채워 드려요.</li>';
  fitFive(ul);
}
// 목록이 5개까지 보이고 나머지는 목록 안에서 스크롤
function fitFive(ul) {
  requestAnimationFrame(() => {
    const items = [...ul.children].slice(0, 5);
    if (ul.children.length <= 5) {
      ul.style.maxHeight = "";
      return;
    }
    const top = items[0].getBoundingClientRect().top;
    const last = items[items.length - 1].getBoundingClientRect().bottom;
    ul.style.maxHeight = `${Math.ceil(last - top) + 2}px`;
  });
}

function onClick(e) {
  const t = e.target.closest("[data-act],[data-sort],[data-cp],[data-mc],[data-mf]");
  if (!t) return;
  if (t.dataset.sort) {
    // 같은 정렬을 다시 누르면 거꾸로
    if (sortKey() === t.dataset.sort) storageSet("cp_rev", !sortRev());
    else storageSet("cp_rev", false);
    storageSet("cp_sort", t.dataset.sort);
    const box = $(".cp-list", panel);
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
  if (act === "cp-find") {
    const f = $(".cp-find", panel);
    f.dataset.open = f.hidden ? "1" : "";
    if (!f.dataset.open) {
      cpQuery = "";
      f.querySelector("input").value = "";
    }
    drawCoupons();
    if (f.dataset.open) f.querySelector("input").focus();
    return;
  }
  if (act === "mc-stats") return openMedStats();
  if (act === "mc-redate") return redateClaims();
  if (act === "cp-new") return newCoupon();
  if (act === "mc-new") return newMed();
}

// ================= 지난 의료비: 영수증 사진을 다시 읽어 진료일·영수일 맞추기 =================
async function redateClaims() {
  const docOf = (c) => {
    const ds = c.docs || [];
    const rc = ds.filter((d) => isReceipt(d.type));
    return rc.length ? rc : ds.filter((d) => d.type === "기타"); // 종류를 못 정한 사진도 영수증일 수 있어요
  };
  const todo = claims.filter((c) => docOf(c).length);
  const n = todo.reduce((a, c) => a + docOf(c).length, 0);
  if (!todo.length) return toast("다시 읽을 영수증 사진이 없어요.");
  const left = vision && vision.ready ? Math.max(0, (vision.limit || 0) - (vision.used || 0)) : 0;
  const ok = await confirmSheet(
    `의료비 ${todo.length}건의 영수증 사진 ${n}장을 다시 읽어서, 영수증에 적힌 진료일·영수일로 날짜를 맞춰요.${left ? ` (Google 글자 읽기 이번 달 ${left}번 남음)` : ""} 바뀌는 건 고치기 전에 보여 드려요.`,
    { ok: "다시 읽기" },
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
        const blob = await (await fetch(mediaUrl(d.id), { credentials: "same-origin" })).blob();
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
    const nw = {
      date_from: m.date_from || c.date_from || "",
      date_to: m.date_to || m.date_from || c.date_to || "",
      paid_date: m.paid_date || c.paid_date || "",
    };
    if (
      turn.length ||
      nw.date_from !== (c.date_from || "") ||
      nw.date_to !== (c.date_to || "") ||
      nw.paid_date !== (c.paid_date || "")
    )
      changes.push({ c, nw, turn });
  }
  if (t) t.remove();
  if (!changes.length) return toast(`바꿀 날짜가 없어요.${failed ? ` (${failed}장 읽기 실패)` : ""}`, { ms: 4000 });
  const f = document.createElement("form");
  f.className = "mf";
  const dl = (a, b) =>
    (a || "") === (b || "")
      ? esc(fmtYD(b) || "-")
      : `<s style="color:var(--ink-3)">${esc(fmtYD(a) || "없음")}</s> → <b>${esc(fmtYD(b) || "없음")}</b>`;
  f.innerHTML = `<p class="hint">영수증에서 읽은 날짜예요. 틀린 줄은 체크를 빼면 그대로 둬요.${failed ? ` (${failed}장 읽기 실패)` : ""}</p>
    <ul style="list-style:none;margin:0;padding:0;display:grid;gap:8px">${changes
      .map(
        (
          { c, nw, turn },
          k,
        ) => `<li><label class="check" style="align-items:flex-start"><input type="checkbox" name="k${k}" checked><span><b>${esc(c.hospital || "(의료기관 없음)")}</b> ${whoBadge(c)}<br>
        <small>진료일 ${dl(c.date_from, nw.date_from)}${nw.date_to !== nw.date_from || c.date_to !== c.date_from ? ` ~ ${dl(c.date_to, nw.date_to)}` : ""} · 영수일 ${dl(c.paid_date, nw.paid_date)}${turn.length ? ` · 🔄 누운 사진 ${turn.length}장 똑바로` : ""}</small></span></label></li>`,
      )
      .join("")}</ul>
    <div class="row-act"><button type="submit" class="btn primary">고치기</button></div>`;
  const sheet = openSheet({ title: "📅 날짜 다시 맞추기", body: f });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pick = changes.filter((_, k) => f.elements[`k${k}`].checked);
    const btn = f.querySelector("[type=submit]");
    await busy(btn, async () => {
      let done = 0;
      for (const { c, nw, turn } of pick) {
        try {
          let docs = c.docs || [];
          for (const { d, file } of turn) {
            const up = await uploadPhoto(c.id, file);
            docs = docs.map((x) => (x.id === d.id ? { ...x, id: up.id, thumb: up.thumb } : x));
          }
          const saved = await api(`/med/${encodeURIComponent(c.id)}`, send("PUT", { ...c, ...nw, docs }));
          claims = claims.map((x) => (x.id === saved.id ? saved : x));
          done++;
          btn.textContent = `고치는 중 ${done}/${pick.length}`;
        } catch (err) {
          toast(err.message);
        }
      }
      claims.sort((a, b2) => (b2.date_from || "").localeCompare(a.date_from || ""));
      drawClaims();
      closeSheet(sheet);
      toast(`${done}건의 날짜를 고쳤어요.`);
    });
  });
}

// ================= 사진 고르기·글자 읽기 =================
export function pickFiles({ multiple = false, capture = false } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    if (multiple) inp.multiple = true;
    if (capture) inp.capture = "environment";
    // 갤러리(구글 포토 등)에서 고른 사진은 조금 지나면 다시 못 여는 경우가 있어서, 고르자마자 폰 메모리로 복사해 둬요
    inp.onchange = async () => resolve(await keepFiles(Array.from(inp.files || [])));
    inp.click();
  });
}
async function keepFiles(list) {
  const out = [];
  for (const f of list) {
    try {
      out.push(
        new File([await f.arrayBuffer()], f.name || "photo.jpg", {
          type: f.type || "image/jpeg",
          lastModified: f.lastModified || Date.now(),
        }),
      );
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
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        tesseractJob = null;
        reject(new Error("글자 읽기 도구를 불러오지 못했어요"));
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
  const c = document.createElement("canvas");
  const side = deg % 180 !== 0;
  c.width = side ? bmp.height : bmp.width;
  c.height = side ? bmp.width : bmp.height;
  const g = c.getContext("2d");
  g.translate(c.width / 2, c.height / 2);
  g.rotate((deg * Math.PI) / 180);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  if (bmp.close) bmp.close();
  return await new Promise((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(new Error("사진을 돌리지 못했어요"))), "image/jpeg", 0.88),
  );
}
// 사진 → { text, words, via, file? }. 글자가 옆으로·거꾸로 누워 있으면 똑바로 돌린 사진(file)으로 다시 읽어요
export async function readText(file, onStep = () => {}) {
  let blob = await compressImage(file, 2000, 0.85);
  if (!visionOff) {
    onStep("Google로 글자 읽는 중…");
    let r = await api("/vision", { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
    let turned = null;
    if (r && r.ok && r.rotate) {
      try {
        onStep("사진을 똑바로 돌려서 다시 읽는 중…");
        blob = await rotateBlob(blob, r.rotate);
        const r2 = await api("/vision", { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
        if (vision) vision.used += 1;
        if (r2 && r2.ok) {
          r = r2;
          turned = new File([blob], (file.name || "photo").replace(/\.\w+$/, "") + ".jpg", {
            type: "image/jpeg",
            lastModified: file.lastModified || Date.now(),
          });
        }
      } catch {}
    }
    if (r && r.ok) {
      if (vision) vision.used += 1;
      drawQuota();
      return { text: r.text || "", words: r.words || [], via: "google", file: turned };
    }
    if (r && (r.reason === "nokey" || r.reason === "quota")) {
      visionOff = r.reason;
      toast(r.error, { ms: 5000 });
    } else throw new Error((r && r.error) || "글자를 읽지 못했어요");
  }
  onStep("휴대폰 안에서 글자 읽는 중… (조금 걸려요)");
  const T = await loadTesseract();
  const { data } = await T.recognize(blob, "kor+eng");
  const words = (data.words || []).map((w) => [
    w.text,
    w.bbox.x0,
    w.bbox.y0,
    w.bbox.x1 - w.bbox.x0,
    w.bbox.y1 - w.bbox.y0,
  ]);
  return { text: data.text || "", words, via: "device" };
}
async function readBarcode(file) {
  if (!("BarcodeDetector" in window)) return "";
  try {
    const bmp = await createImageBitmap(file);
    const det = new window.BarcodeDetector();
    const found = await det.detect(bmp);
    return (found[0] && found[0].rawValue) || "";
  } catch {
    return "";
  }
}
// 사진 저장: 원본(긴 변 2000px)과 썸네일(320px)
export async function uploadPhoto(ownerId, file, max = 2000) {
  const id = uid();
  const thumb = uid();
  const big = await compressImage(file, max, 0.85);
  const q = (o) => new URLSearchParams(o).toString();
  await api(
    "/media?" +
      q({
        id,
        kind: "image",
        trip_id: ownerId,
        name: file.name || "photo.jpg",
        taken_at: new Date(file.lastModified || Date.now()).toISOString(),
      }),
    {
      method: "POST",
      headers: { "content-type": "image/jpeg" },
      body: big,
    },
  );
  try {
    const small = await compressImage(file, 320, 0.72);
    await api(
      "/media?" + q({ id: thumb, kind: "thumb", trip_id: ownerId, parent_id: id, name: file.name || "photo.jpg" }),
      {
        method: "POST",
        headers: { "content-type": "image/jpeg" },
        body: small,
      },
    );
    return { id, thumb };
  } catch {
    return { id, thumb: "" };
  }
}

const moneyVal = (v) => (v ? won(v) : "");
function bindMoney(root) {
  root.addEventListener("focusout", (e) => {
    const i = e.target.closest("input.money");
    if (i) i.value = moneyVal(toNum(i.value));
  });
}

// ================= 쿠폰 입력 =================
async function newCoupon() {
  const how = await chooseSheet(
    "쿠폰 사진을 올리면 새 쿠폰 등록이나 사용완료 처리를 골라서 한 번에 할 수 있어요.",
    [
      { key: "cam", label: "📷 사진 찍기", primary: true },
      { key: "pick", label: "🖼 갤러리에서 고르기 (여러 장·목록 캡처도 돼요)" },
      { key: "none", label: "✏️ 사진 없이 입력" },
    ],
    { title: "새 쿠폰" },
  );
  if (!how) return;
  await wait(450);
  let files = [];
  if (how === "cam") {
    const { openMultiCamera } = await import("./camera.js");
    files = await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` });
  } else if (how === "pick") files = await pickFiles({ multiple: true });
  if (how !== "none" && !files.length) return;
  if (!files.length) return openCouponForm(null, null);
  // 사진을 다 읽고 나서 정해요
  //  · 한 장에 쿠폰 하나이고 쿠폰함에 없는 새 쿠폰 → 그 쿠폰 입력 화면
  //  · 여러 장이거나, 목록 캡처(번호 여러 개)이거나, 이미 있는 쿠폰 → 한꺼번에 '등록 / 사용완료' 고르는 화면
  const res = await readMany(
    files,
    "쿠폰",
    analyzeCoupon,
    "다 읽으면 새 쿠폰으로 등록할지, 사용완료로 바꿀지 고를 수 있어요.",
  );
  if (!res) return;
  const one = res[0];
  if (files.length === 1 && one && !one.error && splitCoupons(one.text).length < 2 && !findCoupon(one.p || {}))
    return openCouponForm(null, files[0], { pre: one });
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
  const lines = String(text || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const codeRe = /(?:^|[^\d])(\d{2,6}(?:[ -]\d{2,6}){1,5}|\d{12,24})(?!\d)/;
  const isCode = (l) => {
    const m = l.match(codeRe);
    if (!m) return null;
    const digits = m[1].replace(/\D/g, "");
    if (digits.length < 12 || digits.length > 24) return null;
    if (/\d{4}[./]\d{1,2}[./]\d{1,2}/.test(l) && digits.length < 14) return null;
    return m[1].trim();
  };
  const dateRe = /(20\d{2})[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})/g;
  const out = [];
  lines.forEach((l, i) => {
    const code = isCode(l);
    if (!code) return;
    let title = "";
    for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
      const t = lines[j];
      if (isCode(t) || /\d{4}[./]\d{1,2}[./]\d{1,2}/.test(t) || /^(사용완료|사용가능|전체|\d+건)/.test(t)) break;
      if (/[가-힣a-z]/i.test(t)) {
        title = t;
        break;
      }
    }
    let expires = "";
    let used = false;
    for (let j = i; j < lines.length && j <= i + 3; j++) {
      if (j > i && isCode(lines[j])) break;
      const ds = [...lines[j].matchAll(dateRe)];
      if (ds.length && !expires) {
        const d = ds[ds.length - 1];
        expires = `${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`;
      }
      if (/사용\s?완료|사용함|사용됨/.test(lines[j])) used = true;
    }
    out.push({ code, title, expires, used });
  });
  return out;
}