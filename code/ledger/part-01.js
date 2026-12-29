// ledger.js — 조각 1 (읽기용으로 편 사본. 원본: server/ledger.js)
// 이 조각의 이름들: catmapP, loadCatmap, CATS, cardPeriod, isCredit, isCardSettle, sumOf, signedWon, reloadAccounts, catList, reloadCategories, recommendCategory, isSplitAccount, enableSort, openMoneyForm, openCategoryForm, isCard, cardKey, cardLabel, cardMap, askCards, smsLedger, SMS_CSS, openSmsInbox

// 나의 기록장 — 가계부 (ledger.js)
// 입력·수정 화면 · 기간별 내역 목록(수정/삭제) · 카드·계좌 이름 관리 · 카드 정산 기간 계산
import {
  $,
  $$,
  esc,
  uid,
  pad2,
  won,
  injectStyle,
  storageGet,
  storageSet,
  api,
  send,
  todayStr,
  daysInMonth,
  fmtDay,
  fmtMDW,
  fmtShort,
  addMonthsYm,
  store,
  whoPicker,
  whoText,
  ICON,
  toast,
  openSheet,
  closeSheet,
  confirmSheet,
  chooseSheet,
  busy,
  onDataChanged,
  dataChanged,
  can,
  keepDraft,
} from "./core.js";
import { guessCategory } from "./pasteparse.js";
import { suggestCategory, suggestScope } from "./bankparse.js";

// 지난 가계부에서 '이름 → 분류·회사' 횟수 (한 번 받아 두고, 가계부가 바뀌면 다시 받아요)
let catmapP = null;
export function loadCatmap(fresh = false) {
  if (fresh || !catmapP) catmapP = api("/ledger/catmap").catch(() => ((catmapP = null), {}));
  return catmapP;
}

export const CATS = {
  expense: [
    "식비",
    "카페",
    "이자",
    "생활비",
    "보험",
    "교육",
    "공과금",
    "회비",
    "통신",
    "경조사",
    "주유",
    "문화",
    "여행",
    "쇼핑",
    "미용",
    "건강",
    "용돈",
    "선물",
  ],
  income: ["월급", "지원금", "정산", "용돈", "보험", "보너스", "적금", "학자금", "강사료"],
};

/* ================= 계산 도우미 ================= */
// 카드 정산 기간: 시작일이 14면 전월 14일 ~ 이번 달 13일 (시작일 1이면 전월 1일 ~ 전월 말일)
export function cardPeriod(y, m) {
  const d = Math.min(28, Math.max(1, Number(store.settings.card_cycle_start) || 14));
  const ym = `${y}-${pad2(m)}`;
  const prev = addMonthsYm(ym, -1);
  const from = `${prev}-${pad2(d)}`;
  // 끝나는 날을 따로 정했으면 이번 달 그날까지 (없는 날이면 말일)
  const end = Number(store.settings.card_cycle_end) || 0;
  if (end) return { from, to: `${ym}-${pad2(Math.min(end, daysInMonth(y, m)))}` };
  const to =
    d === 1
      ? `${prev}-${pad2(daysInMonth(Number(prev.slice(0, 4)), Number(prev.slice(5, 7))))}`
      : `${ym}-${pad2(d - 1)}`;
  return { from, to };
}

// 목록에 없는 이름(예전 기록)은 신용카드로 봅니다.
export function isCredit(name) {
  const a = store.accounts.find((x) => x.name === name);
  return a ? a.kind !== "check" : true;
}
export const isCardSettle = (x) => x.method === "카드" && !!x.account && isCredit(x.account);

export function sumOf(rows) {
  let out = 0;
  let inc = 0;
  for (const x of rows) {
    if (x.type === "income") inc += x.amount;
    else out += x.amount;
  }
  return { out, inc, net: inc - out };
}
export const signedWon = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + won(Math.abs(n));

async function reloadAccounts() {
  store.accounts = await api("/accounts");
}

/* ================= 분류 · 순서 도우미 ================= */
// 분류 목록: 서버에 저장한 목록(추가·편집·순서), 없으면 기본 분류
export function catList(type) {
  const list = (store.categories || []).filter((c) => c.type === type).sort((a, b) => a.sort - b.sort);
  return list.length ? list : CATS[type].map((name, i) => ({ id: "", type, name, sort: i }));
}
async function reloadCategories() {
  store.categories = await api("/categories");
}
// 제목을 보고 분류를 추천: 분류 이름이 제목에 들어 있으면 그것, 아니면 낱말 규칙
export function recommendCategory(title, type) {
  const t = String(title || "").trim();
  if (!t) return "";
  const names = catList(type).map((c) => c.name);
  const hit = names.filter((n) => n.length >= 2 && t.includes(n)).sort((a, b) => b.length - a.length)[0];
  if (hit) return hit;
  return guessCategory(t, type) || "";
}
export const isSplitAccount = (name) => {
  const a = store.accounts.find((x) => x.name === name);
  return !!(a && a.split) || /^삼성\s*[14]$/.test(String(name || "").trim()); // 삼성1·삼성4는 표시가 없어도 나눠 써요
};

// 꾹 눌러(0.4초) 끌어서 순서 바꾸기. container에 'sorting' 클래스가 있을 때만 동작해요.
function enableSort(container, sel, onDrop) {
  let timer = 0;
  let drag = null;
  let sx = 0;
  let sy = 0;
  let justDropped = false;
  const clear = () => {
    clearTimeout(timer);
    timer = 0;
  };
  container.addEventListener("pointerdown", (e) => {
    const item = e.target.closest(sel);
    if (!item || !container.classList.contains("sorting") || !item.dataset.id) return;
    sx = e.clientX;
    sy = e.clientY;
    clear();
    timer = setTimeout(() => {
      drag = item;
      item.classList.add("dragging");
      try {
        navigator.vibrate && navigator.vibrate(15);
        item.setPointerCapture(e.pointerId);
      } catch {
        /* 진동·포인터 고정이 없어도 괜찮아요 */
      }
    }, 400);
  });
  container.addEventListener("pointermove", (e) => {
    if (!drag) {
      if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clear();
      return;
    }
    e.preventDefault();
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const over = under && under.closest(sel);
    if (!over || over === drag || !container.contains(over) || !over.dataset.id) return;
    const r = over.getBoundingClientRect();
    const after = e.clientY > r.bottom || (e.clientY >= r.top && e.clientX > r.left + r.width / 2);
    over.parentNode.insertBefore(drag, after ? over.nextSibling : over);
  });
  const end = () => {
    clear();
    if (!drag) return;
    drag.classList.remove("dragging");
    drag = null;
    justDropped = true;
    setTimeout(() => (justDropped = false), 60);
    onDrop([...container.querySelectorAll(sel)].map((x) => x.dataset.id).filter(Boolean));
  };
  container.addEventListener("pointerup", end);
  container.addEventListener("pointercancel", end);
  container.addEventListener("contextmenu", (e) => container.classList.contains("sorting") && e.preventDefault());
  // 끌기가 끝난 직후의 '누르기'는 무시해요.
  container.addEventListener(
    "click",
    (e) => {
      if (justDropped) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
}

/* ================= 입력·수정 화면 ================= */
// entry가 있으면 수정 화면. 처음 입력할 때와 같은 화면을 씁니다.
export function openMoneyForm({ date, entry = null, sms = null, banner = "", onClose = null, draft = null } = {}) {
  injectStyle("ledger-css", CSS);
  const editing = !!entry;
  const lastAccount = storageGet("lastAccount", "");
  const st = {
    type: entry ? entry.type : "expense",
    method: entry
      ? entry.method === "현금"
        ? "현금"
        : "카드"
      : storageGet("lastMethod", "카드") === "현금"
        ? "현금"
        : "카드",
    account: entry ? entry.account || "" : store.accounts.some((a) => a.name === lastAccount) ? lastAccount : "",
    category: entry ? (entry.category === "미분류" ? "" : entry.category || "") : "",
    catTouched: editing, // 직접 고르면 추천을 멈춰요
    catWhy: "",
    scope: entry ? entry.scope || "" : "",
    scopeTouched: editing, // 🏢를 직접 누르면 추천을 멈춰요
    scopeWhy: "",
    map: null, // 지난 가계부 횟수 (받아 오면 채워요)
    acctEdit: false,
    catEdit: false,
    catOpen: false,
    smsId: null, // 문자에서 가져온 내역이면 그 번호 (저장하면 '저장함'으로 바꿔요)
  };
  const wasRepeat = !!(entry && entry.repeat_on);

  const f = document.createElement("form");
  f.className = "form money-form";
  f.noValidate = true;
  f.innerHTML = `${banner}
    <div class="seg type-seg big"><button type="button" data-type="expense">지출</button><button type="button" data-type="income">수입</button></div>
    ${editing || sms ? "" : '<div class="sms-bar"><button type="button" class="btn sm" data-act="sms">📩 문자로 받은 내역 <b class="sms-n"></b></button> <button type="button" class="btn sm" data-act="bank">🏦 통장 거래내역 가져오기</button> <button type="button" class="btn sm" data-act="cardx">💳 카드 내역 가져오기</button></div>'}
    <label class="field"><span>제목</span><input name="title" maxlength="100" placeholder="예: 점심 짜장면, 10월 월급" autocomplete="off" value="${esc(entry ? entry.title || "" : "")}"></label>
    <label class="field"><span>금액</span><span class="amount-wrap"><input name="amount" inputmode="numeric" autocomplete="off" placeholder="0" class="num" value="${entry ? won(Number(entry.canceled) ? entry.orig_amount : entry.amount) : ""}"><span>원</span></span></label>${entry && Number(entry.canceled) ? '<p class="hint">🚫 전체 취소된 승인이에요. 합계에는 들어가지 않아요.</p>' : entry && entry.orig_amount ? `<p class="hint">부분 취소: 원래 ${won(entry.orig_amount)}원에서 ${won(entry.orig_amount - entry.amount)}원이 취소됐어요.</p>` : ""}
    <div class="field"><span>결제수단</span><div class="seg method-seg"><button type="button" data-method="카드">카드</button><button type="button" data-method="현금">현금</button></div></div>
    <div class="field card-fields" hidden><span>💳 카드 승인 정보 <small class="hint">카드 내역 엑셀을 넣으면 채워져요</small></span>
      <div class="cf-grid">
        <label>승인시각<input type="time" step="1" name="cf_time" value="${esc(entry && entry.appr_time ? (entry.appr_time.length === 5 ? `${entry.appr_time}:00` : entry.appr_time) : "")}"></label>
        <label>승인번호<input name="cf_appr" inputmode="numeric" maxlength="12" value="${esc(entry ? entry.appr || "" : "")}"></label>
        <label>일시불·할부<select name="cf_inst"><option value="">-</option><option${entry && entry.inst === "일시불" ? " selected" : ""}>일시불</option><option${entry && entry.inst === "할부" ? " selected" : ""}>할부</option></select></label>
        <label>할부개월<input name="cf_months" inputmode="numeric" maxlength="2" value="${entry && Number(entry.inst_months) > 0 ? Number(entry.inst_months) : ""}"></label>
        <label>사용포인트<input name="cf_points" inputmode="numeric" value="${entry && Number(entry.points) > 0 ? won(entry.points) : ""}"></label>
        <label>결제일<input type="date" name="cf_pay" value="${esc(entry ? entry.pay_date || "" : "")}"></label>
      </div>
      ${entry && (Number(entry.canceled) || entry.orig_amount) ? `<p class="hint">취소여부: <b>${Number(entry.canceled) ? "전체 취소" : `부분 취소 (원래 ${won(entry.orig_amount)}원)`}</b></p>` : ""}
    </div>
    <div class="field acct-field"><span>카드·계좌 이름<em class="req">필수</em></span><div class="chips acct-chips"></div><p class="hint sort-hint acct-hint" hidden>꾹 눌러 끌면 순서가 바뀌어요. 짧게 누르면 수정·삭제해요.</p></div>
    <div class="field scope-field" hidden><span>회사 사용분이면 눌러요 <small class="hint">안 누르면 개인</small></span><div class="chips"><button type="button" class="chip scope-co" data-scope="company">🏢 회사</button></div><small class="hint scope-why"></small></div>
    <div class="field cat-field"><span>추천 분류</span>
      <button type="button" class="cat-pick" data-act="cat-open" aria-expanded="false"><b class="cat-now"></b><small class="cat-note"></small></button>
      <div class="cat-panel" hidden><div class="chips cat-chips"></div><p class="hint sort-hint cat-hint" hidden>꾹 눌러 끌면 순서가 바뀌어요. 짧게 누르면 이름을 고치거나 지워요.</p></div>
    </div>
    <div class="car-slot"></div>

    <div class="field"><span>반복</span>
      <label class="check rep-check"><input type="checkbox" name="repeat"${wasRepeat ? " checked" : ""}> <span class="rep-text"></span></label>
    </div>
    <label class="field"><span>날짜</span><input type="date" name="date" value="${esc(entry ? entry.date : date || todayStr())}"></label>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">
      ${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ""}
      <button type="submit" class="btn primary">저장</button>
    </div>`;
  const who = whoPicker(entry ? entry.who : "");
  // '누구' 칸은 쓰지 않아요(예전 값은 그대로 둬요)
  const el = (n) => f.elements[n];
  const sheet = openSheet({
    title: editing ? "가계부 수정" : `${fmtDay(el("date").value)} 가계부`,
    body: f,
    className: "money-sheet",
    onClose,
  });

  const renderAccounts = () => {
    const names = store.accounts.map((a) => a.name);
    if (st.account && !names.includes(st.account)) names.push(st.account); // 예전에 쓰던 이름
    const box = $(".acct-chips", f);
    box.classList.toggle("sorting", st.acctEdit);
    box.innerHTML =
      names
        .map((n) => {
          const a = store.accounts.find((x) => x.name === n);
          const tag = a && a.kind === "check" ? "<small>체크·계좌</small>" : "";
          const split = a && a.split ? "<small>개인/회사</small>" : "";
          return `<button type="button" class="chip acct${st.acctEdit ? " editing" : ""}" data-acct="${esc(n)}" data-id="${a ? esc(a.id) : ""}" aria-pressed="${!st.acctEdit && n === st.account}">${esc(n)}${tag}${split}</button>`;
        })
        .join("") +
      (st.acctEdit ? "" : '<button type="button" class="chip add" data-act="acct-add">+ 추가</button>') +
      (store.accounts.length
        ? `<button type="button" class="chip ghost" data-act="acct-edit">${st.acctEdit ? "완료" : "편집"}</button>`
        : "");
    $(".acct-hint", f).hidden = !st.acctEdit;
    renderScope();
  };
  const renderScope = () => {
    const show = isSplitAccount(st.account);
    $(".scope-field", f).hidden = !show;
    $(".scope-co", f).setAttribute("aria-pressed", String(st.scope === "company"));
    $(".scope-why", f).textContent =
      show && st.scopeWhy && !st.scopeTouched
        ? `${st.scope === "company" ? "🏢 회사로 미리 골랐어요" : "개인으로 두었어요"} · ${st.scopeWhy}`
        : "";
  };
  // 회사 사용분 추천 (새로 넣을 때, 나눠 쓰는 카드 지출만)
  const recommendScope = () => {
    if (st.scopeTouched) return;
    const g = isSplitAccount(st.account) && st.type === "expense" ? suggestScope(el("title").value, st.map) : null;
    st.scope = g && g.company ? "company" : isSplitAccount(st.account) ? "personal" : "";
    st.scopeWhy = g ? g.why : "";
  };
  // 분류가 '주유'면 주유 정보 칸(차계부)을 보여 줘요
  let fuelFx = null;
  let fuelJob = null;
  const carSync = () => {
    const slot = $(".car-slot", f);
    const on = st.type === "expense" && st.category === "주유";
    slot.hidden = !on;
    if (on && !fuelFx && !fuelJob)
      fuelJob = import("./carlog.js")
        .then((m) => {
          fuelFx = m.mountFuelFields(slot, {
            entryId: entry ? entry.id : "",
            title: () => el("title").value,
            amount: () => Number(el("amount").value.replace(/\D/g, "")) || 0,
            setAmount: (v) => (el("amount").value = won(v)),
            setDate: (d) => {
              if (!entry && !st.smsId) el("date").value = d;
            },
          });
        })
        .catch((err) => toast(err.message));
  };
  const renderCats = () => {
    setTimeout(carSync, 0);
    const box = $(".cat-chips", f);
    box.classList.toggle("sorting", st.catEdit);
    const list = catList(st.type);
    const names = list.map((c) => c.name);
    const extra = st.category && !names.includes(st.category) ? [{ id: "", name: st.category }] : [];
    box.innerHTML =
      [...list, ...extra]
        .map(
          (c) =>
            `<button type="button" class="chip${st.catEdit ? " editing" : ""}" data-cat="${esc(c.name)}" data-id="${esc(c.id || "")}" aria-pressed="${!st.catEdit && c.name === st.category}">${esc(c.name)}</button>`,
        )
        .join("") +
      (st.catEdit ? "" : '<button type="button" class="chip add" data-act="cat-add">+ 추가</button>') +
      `<button type="button" class="chip ghost" data-act="cat-edit">${st.catEdit ? "완료" : "편집"}</button>`;
    $(".cat-hint", f).hidden = !st.catEdit;
    $(".cat-now", f).textContent = st.category || "미분류";
    $(".cat-now", f).classList.toggle("none", !st.category);
    $(".cat-note", f).textContent = st.catTouched
      ? "직접 고른 분류 · 눌러서 바꾸기"
      : st.category
        ? `${st.catWhy || "제목을 보고 추천했어요"} · 눌러서 바꾸기`
        : "제목을 쓰면 추천해요 · 눌러서 고르기";
    $(".cat-panel", f).hidden = !st.catOpen;
    $(".cat-pick", f).setAttribute("aria-expanded", String(st.catOpen));
  };
  // 분류 추천: 지난 가계부에서 같은·비슷한 이름에 가장 많이 쓴 분류 → 없으면 분류 이름·낱말 규칙
  const recommend = () => {
    if (!st.catTouched) {
      const title = el("title").value.trim();
      const g =
        title && st.map
          ? suggestCategory(
              { out: st.type === "expense" ? 1 : 0, in: st.type === "income" ? 1 : 0, memo: title },
              st.map,
              false,
            )
          : null;
      if (g && g.category && g.category !== "미분류") {
        st.category = g.category;
        st.catWhy = `${g.why}에 쓴 분류예요`;
      } else {
        st.category = recommendCategory(title, st.type);
        st.catWhy = "";
      }
    }
    recommendScope();
    renderCats();
    renderScope();
  };
  const renderRepeat = () => {
    const d = Number((el("date").value || todayStr()).slice(8));
    $(".rep-text", f).innerHTML =
      `매월 <b>${d}일</b>에 같은 내용으로 자동 기록${d > 28 ? " <small>(없는 달은 말일)</small>" : ""}`;
  };
  const sync = () => {
    $(".card-fields", f).hidden = st.method !== "카드";
    $$(".type-seg button", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === st.type)));
    $$(".method-seg button", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.method === st.method)));
    f.classList.toggle("is-income", st.type === "income");
    renderAccounts();
    renderCats();
    renderRepeat();
  };

  enableSort($(".acct-chips", f), ".chip.acct", async (ids) => {
    try {
      await api("/accounts/order", send("PUT", { ids }));
      await reloadAccounts();
      dataChanged("accounts");
    } catch (err) {
      toast(err.message);
    }
  });
  enableSort($(".cat-chips", f), ".chip[data-cat]", async (ids) => {
    try {
      await api("/categories/order", send("PUT", { ids }));
      await reloadCategories();
    } catch (err) {
      toast(err.message);
    }
  });

  // 문자로 받은 새 내역 수
  if (!editing)
    api("/sms?status=new")
      .then((r) => {
        const n = f.querySelector(".sms-n");
        if (n && r && r.length) n.textContent = `(${r.length})`;
      })
      .catch(() => {});
  f.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest('[data-act="sms"]')) return openSmsPicker(f, st, sync);
    if (t.closest('[data-act="bank"]'))
      return import("./bankimport.js").then((m) => m.openBankImport()).catch((err) => toast(err.message));
    if (t.closest('[data-act="cardx"]'))
      return import("./cardimport.js").then((m) => m.openCardImport()).catch((err) => toast(err.message));
    const ty = t.closest("[data-type]");
    if (ty) {
      if (st.type !== ty.dataset.type) {
        st.type = ty.dataset.type;
        if (st.catTouched && !catList(st.type).some((c) => c.name === st.category)) {
          st.category = "";
          st.catTouched = false;
        }
        sync();
        recommend();
      }
      return;
    }
    const me = t.closest("[data-method]");
    if (me) {
      st.method = me.dataset.method;
      return sync();
    }
    const sc = t.closest("[data-scope]");
    if (sc) {
      st.scope = st.scope === "company" ? "personal" : "company"; // 누를 때마다 회사 ↔ 개인
      st.scopeTouched = true;
      return renderScope();
    }
    if (t.closest('[data-act="cat-open"]')) {
      st.catOpen = !st.catOpen;
      if (!st.catOpen) st.catEdit = false;
      return renderCats();
    }
    if (t.closest('[data-act="cat-edit"]')) {
      st.catEdit = !st.catEdit;
      return renderCats();
    }
    if (t.closest('[data-act="cat-add"]')) {
      const name = await openCategoryForm(null, st.type);
      if (name) {
        st.category = name;
        st.catTouched = true;
        renderCats();
      }
      return;
    }
    const cat = t.closest("[data-cat]");
    if (cat) {
      if (st.catEdit) {
        const c = catList(st.type).find((x) => x.id && x.id === cat.dataset.id);
        if (!c) return;
        const res = await openCategoryForm(c, st.type);
        if (res !== null && st.category === c.name) st.category = res;
        return renderCats();
      }
      st.category = cat.dataset.cat;
      st.catTouched = true;
      st.catOpen = false;
      return renderCats();
    }
    if (t.closest('[data-act="acct-add"]')) {
      const name = await openAccountForm();
      if (name) {
        st.account = name;
        renderAccounts();
      }
      return;
    }
    if (t.closest('[data-act="acct-edit"]')) {
      st.acctEdit = !st.acctEdit;
      return renderAccounts();
    }
    const ac = t.closest("[data-acct]");
    if (ac) {
      const name = ac.dataset.acct;
      if (!st.acctEdit) {
        st.account = name;
        if (!isSplitAccount(name)) st.scope = "";
        recommendScope();
        return renderAccounts();
      }
      const a = store.accounts.find((x) => x.name === name);
      if (!a) return;
      const res = await openAccountForm(a);
      if (res === "") {
        if (st.account === name) st.account = "";
      } else if (res && st.account === name) st.account = res;
      if (!store.accounts.length) st.acctEdit = false;
      return renderAccounts();
    }
    if (t.closest('[data-act="delete"]')) {
      if (await deleteEntry(entry)) closeSheet(sheet);
    }
  });
  el("title").addEventListener("input", recommend);
  el("title").addEventListener("input", () => fuelFx && fuelFx.refresh());
  // 지난 가계부 횟수를 받아 오면 (새로 넣을 때) 다시 추천해요
  if (!editing)
    loadCatmap().then((m) => {
      st.map = m || {};
      if (f.isConnected) recommend();
    });
  el("amount").addEventListener("input", () => {
    const digits = el("amount").value.replace(/\D/g, "").slice(0, 12);
    el("amount").value = digits ? Number(digits).toLocaleString("ko-KR") : "";
  });
  el("date").addEventListener("change", () => {
    renderRepeat();
    if (!editing && el("date").value) sheet.setTitle(`${fmtDay(el("date").value)} 가계부`);
  });

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const amount = Number(el("amount").value.replace(/\D/g, ""));
    const theDate = el("date").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(theDate)) return showError(f, "날짜를 골라 주세요.");
    if (!amount) return showError(f, "금액을 입력해 주세요.");
    if (!st.account) return showError(f, "카드·계좌 이름을 골라 주세요. 없으면 + 추가를 눌러 만들어 주세요.");
    const split = isSplitAccount(st.account);
    const repeat = el("repeat").checked;
    const payload = {
      id: entry ? entry.id : uid(),
      src: st.smsId ? "sms" : "manual", // 새로 넣을 때만 쓰여요 (문자 팝업 📩 / 직접 ✍️)
      date: theDate,
      type: st.type,
      title: el("title").value.trim(),
      amount,
      method: st.method,
      account: st.account,
      category: st.category,
      who: who.value,
      scope: split ? (st.scope === "company" ? "company" : "personal") : "", // 안 고르면 개인
      repeat,
    };
    // 카드 승인 정보 (카드일 때, 고쳤거나 원래 있던 것)
    if (st.method === "카드") {
      const card = {
        appr_time: el("cf_time").value,
        appr: el("cf_appr").value.replace(/\D/g, ""),
        inst: el("cf_inst").value,
        inst_months: Number(el("cf_months").value.replace(/\D/g, "")) || 0,
        points: Number(el("cf_points").value.replace(/\D/g, "")) || 0,
        pay_date: el("cf_pay").value,
      };
      const had = entry && (entry.appr || entry.appr_time || entry.inst || entry.pay_date || Number(entry.points));
      if (had || card.appr_time || card.appr || card.inst || card.inst_months || card.points || card.pay_date)
        payload.card = card;
    }

    // 반복 항목을 고칠 때는 이번 것만인지 이후 모두인지 물어봅니다.
    if (editing && entry.repeat_id) {
      if (wasRepeat && !repeat) {
        const ok = await confirmSheet("이번 달부터 매월 반복을 멈출까요? 다음 달부터 미리 만들어 둔 항목은 지워져요.", {
          ok: "반복 멈추기",
        });
        if (!ok) return;
        payload.scope_repeat = "future";
      } else if (repeat) {
        const k = await chooseSheet(
          "매월 반복되는 항목이에요. 어디까지 바꿀까요?",
          [
            { key: "one", label: "이번 달 것만 수정" },
            { key: "future", label: "이번 달부터 이후 모두 수정", primary: true },
          ],
          { title: "반복 항목 수정" },
        );
        if (!k) return;
        payload.scope_repeat = k;
      }
    }

    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      btn.textContent = "저장 중...";
      try {
        if (editing) await api(`/ledger/${encodeURIComponent(entry.id)}`, send("PUT", payload));
        else await api("/ledger", send("POST", payload));
        if (fuelFx && payload.type === "expense" && payload.category === "주유")
          await fuelFx.save(payload.id).catch((err) => toast(`주유 정보 저장 실패: ${err.message}`));
        if (st.smsId) api(`/sms/${st.smsId}`, send("PUT", { status: "saved" })).catch(() => {});
        catmapP = null; // 새로 넣은 내역도 다음 추천에 쓰여요
        storageSet("lastMethod", st.method);
        storageSet("lastAccount", st.account);
        closeSheet(sheet);
        toast(
          repeat && !wasRepeat ? `저장했어요. 매월 ${Number(theDate.slice(8))}일에 자동으로 기록돼요.` : "저장했어요",
        );
        dataChanged("ledger");
      } catch (err) {
        showError(f, err.message);
      }
    });
  });

  sync();
  // 다른 앱에 갔다 오는 사이 새로 불렸으면, 쓰던 내용을 그대로 되살려요
  const FORM_ST = ["type", "method", "account", "category", "catTouched", "scope", "scopeTouched", "smsId"];
  keepDraft(sheet, () => {
    const values = {};
    for (const x of f.elements) {
      if (!x.name || x.type === "file" || x.type === "submit" || x.type === "button") continue;
      values[x.name] = x.type === "checkbox" ? x.checked : x.value;
    }
    return {
      kind: "money",
      opts: { date, entry, sms, banner },
      st: Object.fromEntries(FORM_ST.map((k) => [k, st[k]])),
      values,
    };
  });
  if (draft) {
    for (const k of FORM_ST) if (draft.st && k in draft.st) st[k] = draft.st[k];
    sync();
    for (const [k, v] of Object.entries(draft.values || {})) {
      const x = f.elements[k];
      if (!x || (x.length > 1 && !x.tagName)) continue;
      if (x.type === "checkbox") x.checked = !!v;
      else x.value = v;
    }
    sync();
    sheet.setTitle(editing ? "가계부 수정" : `${fmtDay(el("date").value)} 가계부`);
    toast("쓰던 내용을 그대로 되살렸어요");
  } else if (sms)
    fillFromSms(f, st, sync, sms); // 문자 받은 내역에서 열었으면 바로 채워요
  else if (!editing) setTimeout(() => el("title").focus(), 250);
  return sheet;
}

/* ================= 분류 추가·수정 ================= */
// 저장한 이름을 돌려줘요. 지우면 '', 취소하면 null
export function openCategoryForm(cat, type) {
  injectStyle("ledger-css", CSS);
  return new Promise((resolve) => {
    let result = null;
    const f = document.createElement("form");
    f.className = "form";
    f.noValidate = true;
    f.innerHTML = `
      <label class="field"><span>${type === "income" ? "수입" : "지출"} 분류 이름</span><input name="name" maxlength="30" placeholder="예: 육아, 반려동물" autocomplete="off" value="${esc(cat ? cat.name : "")}"></label>
      ${cat ? '<p class="hint">이름을 바꾸면 지난 기록의 분류도 함께 바뀌어요.</p>' : ""}
      <p class="form-error" role="alert" hidden></p>
      <div class="btn-row">${cat ? '<button type="button" class="btn danger" data-act="cat-del">삭제</button>' : ""}<button type="submit" class="btn primary">저장</button></div>`;
    const sheet = openSheet({
      title: cat ? "분류 수정" : "분류 추가",
      body: f,
      className: "sheet-small",
      onClose: () => resolve(result),
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = f.elements.name.value.trim();
      if (!name) return showError(f, "이름을 입력해 주세요.");
      const btn = f.querySelector('button[type="submit"]');
      await busy(btn, async () => {
        try {
          if (cat) await api(`/categories/${encodeURIComponent(cat.id)}`, send("PUT", { name }));
          else await api("/categories", send("POST", { name, type }));
          await reloadCategories();
          result = name;
          closeSheet(sheet);
          if (cat && cat.name !== name) dataChanged("ledger");
        } catch (err) {
          showError(f, err.message);
        }
      });
    });
    f.querySelector('[data-act="cat-del"]')?.addEventListener("click", async () => {
      const ok = await confirmSheet(
        `'${cat.name}' 분류를 목록에서 지울까요? 이미 기록된 항목의 분류는 그대로 남아요.`,
        { ok: "지우기", danger: true },
      );
      if (!ok) return;
      try {
        await api(`/categories/${encodeURIComponent(cat.id)}`, { method: "DELETE" });
        await reloadCategories();
        result = "";
        closeSheet(sheet);
      } catch (err) {
        showError(f, err.message);
      }
    });
    setTimeout(() => f.elements.name.focus(), 250);
  });
}

/* ================= 문자에서 가져오기 (⚙ 카드·은행 문자에서 고른 카드사·은행) ================= */
const isCard = (r) => r.bank === "삼성카드" || r.kind === "승인" || r.kind === "취소";
// 카드 연결 기억: 삼성카드는 예전처럼 번호만, 다른 카드는 '카드사|번호'
const cardKey = (r) => (r.bank === "삼성카드" ? r.account : `${r.bank}|${r.account}`);
const cardLabel = (r) =>
  r.bank === "삼성카드" ? `삼성${r.account}` : `${r.bank}${r.account ? ` (${r.account})` : ""}`;
// 카드 문자 번호(예: 1689) → 가계부 카드 이름(예: 삼성1). 처음 보는 번호는 물어보고 기억해요(가족 공용 설정).
const cardMap = () => {
  try {
    return JSON.parse((store.settings && store.settings.card_map) || "{}") || {};
  } catch {
    return {};
  }
};
export async function askCards(list) {
  const map = cardMap();
  const seen = new Map();
  for (const r of list) if (isCard(r) && !map[cardKey(r)] && !seen.has(cardKey(r))) seen.set(cardKey(r), r);
  for (const [key, r] of seen) {
    const brand = String(r.bank || "")
      .replace(/카드$/, "")
      .slice(0, 2);
    const opts = store.accounts.map((a) => ({
      key: a.name,
      label: a.name,
      primary: !!brand && a.name.includes(brand),
    }));
    const k = await chooseSheet(
      `문자의 '${cardLabel(r)}' 카드는 가계부의 어느 카드인가요? 한 번만 고르면 기억해요.`,
      opts,
      { title: "카드 연결" },
    );
    // 고른 창이 '뒤로가기'로 닫히는 걸 기다려요 (바로 다음 창을 열면 같이 닫혀 버려요)
    await new Promise((res) => setTimeout(res, 500));
    if (!k) throw new Error(`${cardLabel(r)} 카드를 고르지 않아서 멈췄어요. 다시 눌러 주세요.`);
    map[key] = k;
    toast(`${cardLabel(r)} → ${k} 로 기억했어요`, { ms: 1800 });
  }
  const need = [...seen.keys()];
  if (need.length) store.settings = await api("/settings", send("PUT", { card_map: JSON.stringify(map) }));
  return map;
}
// 문자 한 줄 → 가계부 값
function smsLedger(r, map = cardMap()) {
  if (isCard(r)) {
    const cancel = r.kind !== "승인";
    return {
      type: cancel ? "income" : "expense",
      method: "카드",
      account: map[cardKey(r)] || "",
      title: `${cancel ? "취소: " : ""}${r.merchant || r.bank || "카드"}`,
      cancel,
    };
  }
  const bank = r.bank || "은행";
  const acct =
    store.accounts.find((a) => a.name.includes(bank)) ||
    store.accounts.find((a) => a.name.includes(bank.replace(/은행$/, "")));
  return {
    type: r.kind === "입금" ? "income" : "expense",
    method: "현금",
    account: acct ? acct.name : bank,
    title: r.merchant || `${bank} ${r.kind}`,
  };
}
const SMS_CSS = `
.sms-bar{margin:0 0 10px}
.sms-list{display:grid;gap:6px}
.sms-item{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;padding:10px 12px;font:inherit;cursor:pointer;display:grid;gap:3px}
.sms-item span{font-size:12.5px;color:var(--ink-3)}
.sms-row{display:flex;align-items:center;gap:8px}
.sms-row .sms-item{flex:1}
.sms-ignore{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-3);border-radius:10px;min-height:44px;padding:0 10px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.sms-empty{font-size:13.5px;color:var(--ink-3);line-height:1.6;margin:4px 0}
.sms-bulk{display:flex;align-items:center;gap:10px;justify-content:space-between;margin-bottom:6px}
.sms-bulk .sms-bbtn{display:flex;gap:6px;flex:1}
.sms-bulk .btn{flex:1;min-height:40px;font-size:13.5px}
.sms-range{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0}
.sms-range label{display:grid;gap:2px;font-size:12.5px;color:var(--ink-3)}
.sms-range input{border:1px solid var(--rule);border-radius:10px;padding:6px 8px;font:inherit;background:var(--paper);color:var(--ink)}
.sms-clear{margin-top:14px}
.sms-skip{display:flex;gap:6px;align-items:flex-start;font-size:13px;color:var(--ink-2);margin:8px 0}
.sms-files{display:grid;gap:6px}
.sms-how{margin-top:8px}
.sms-how summary{font-size:13px;color:var(--ink-2);cursor:pointer}
.sms-ck{width:20px;height:20px;flex:none}
.sms-cat{font-weight:500;color:var(--jade);margin-left:4px}
.sms-card{font-weight:500;color:var(--ink-3);font-size:12px}
.sms-dupe{font-style:normal;font-size:12px;color:var(--ink-2);background:var(--gold-tint);border-radius:6px;padding:2px 6px;justify-self:start}
.sms-dupe.strong{color:var(--danger-ink);background:var(--danger-tint)}
.sms-paste{margin-top:12px;border-top:1px solid var(--rule);padding-top:10px}
.sms-paste summary{cursor:pointer;font-weight:600;font-size:14px}
.sms-paste textarea{width:100%;box-sizing:border-box;margin:6px 0;border:1px solid var(--rule);border-radius:10px;padding:8px;font:inherit;font-size:13px;background:var(--paper);color:var(--ink)}
`;

// 붙여넣기 → 📩 문자: 받은 문자 목록에서 고르면 가계부 입력창이 채워져서 열려요
export function openSmsInbox() {
  return openSmsPicker(null, null, null);
}