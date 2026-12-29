// cardimport.js — 조각 1 (읽기용으로 편 사본. 원본: server/cardimport.js)
// 이 조각의 이름들: num, ymd, hms, payYmd, extraOf, cardTail, LINE, parseCardText, parseCardSheet, groupCardRows, addDay, planCardImport, CSS, openCardImport, addDays, openCardExport

// 나의 기록장 — 카드 이용내역 가져오기 (cardimport.js)
// 삼성카드 홈페이지(PC)에서 받은 이용내역 엑셀, 또는 그 표를 복사해 붙여넣은 글을 읽어요.
//   · 같은 승인번호끼리 묶어요: 승인(+) − 취소(−) = 남은 금액. 0이면 전체 취소, 줄었으면 부분 취소.
//   · 이미 가계부에 있는 내역(문자·직접 입력)은 날짜·금액으로 찾아 승인번호·취소만 채워요. 이름·분류·회사 표시는 그대로.
//   · 없는 내역만 새로 넣어요(💻 표시). 전체 취소된 승인도 취소선으로 남겨요(합계에는 안 들어가요).
import {
  api,
  send,
  esc,
  won,
  toast,
  openSheet,
  closeSheet,
  busy,
  injectStyle,
  store,
  dataChanged,
  storageGet,
  storageSet,
} from "./core.js";
import { PERSONAL } from "./config.js";
import { suggestCategory, suggestScope } from "./bankparse.js";

const num = (s) => {
  const t = String(s ?? "").replace(/[^\d-]/g, "");
  return t === "" || t === "-" ? 0 : Number(t);
};
const ymd = (s) => {
  const m = String(s || "").match(/(\d{4})[.\-/년\s]*(\d{1,2})[.\-/월\s]*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};
const hms = (s) => {
  const m = String(s || "").match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}${m[3] ? `:${m[3]}` : ""}` : "";
};
// 결제일 '20261225' → '2026-12-25'
const payYmd = (s) => {
  const t = String(s ?? "").replace(/\D/g, "");
  return /^20\d{6}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : "";
};
// 가계부에 함께 넣는 카드 정보: 승인시각·일시불/할부·할부개월·사용포인트·결제일
const extraOf = (r) =>
  r
    ? {
        appr_time: r.time || "",
        inst: /할부/.test(r.inst || "") ? "할부" : "일시불",
        inst_months: Number(r.months) || 0,
        points: Number(r.points) || 0,
        pay_date: payYmd(r.paydate),
      }
    : {};
// 카드번호 끝자리 (가려진 * 뒤 숫자): '379183******689' → '689'
export const cardTail = (no) => {
  const m = String(no || "").match(/\*+(\d+)\s*$/);
  return m
    ? m[1]
    : String(no || "")
        .replace(/\D/g, "")
        .slice(-4);
};

// ---------- 읽기 ----------
// 붙여넣은 글: 한 줄에 '카드번호 본인 날짜 시각 가맹점 금액 일시불 개월 승인번호 취소여부 포인트 [결제일]'
const LINE =
  /^\s*(\d{4,6}[*\d]*\*+\d+)\s+(본인|가족)\s+(\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+?)\s+(-?[\d,]+)\s+(일시불|할부\S*)\s+(\d+)\s+(\d{4,12})\s+(\S+)\s+([\d,]+)(?:\s+(\d{8}))?\s*$/;
export function parseCardText(text) {
  const rows = [];
  let bad = 0;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.replace(/　/g, " ").trim();
    if (!line || /카드번호|승인일자/.test(line)) continue;
    const m = line.match(LINE);
    if (!m) {
      bad++;
      continue;
    }
    rows.push({
      card: m[1],
      who: m[2],
      date: ymd(m[3]),
      time: hms(m[4]),
      merchant: m[5].replace(/\s{2,}/g, " ").trim(),
      amount: num(m[6]),
      inst: m[7],
      months: Number(m[8]) || 0,
      appr: m[9],
      cancel: m[10],
      points: num(m[11]),
      paydate: m[12] || "",
    });
  }
  return { rows, bad };
}
// 엑셀: 첫 줄(또는 머리글 줄)의 열 이름으로 찾아요
export function parseCardSheet(aoa) {
  const find = (row, re) => row.findIndex((c) => re.test(String(c || "").replace(/\s/g, "")));
  let h = -1;
  let col = null;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) {
    const r = aoa[i] || [];
    if (find(r, /승인번호/) >= 0 && find(r, /가맹점/) >= 0) {
      h = i;
      col = {
        card: find(r, /카드번호/),
        date: find(r, /승인일자|이용일자|거래일자/),
        time: find(r, /승인시각|이용시각|시간/),
        merchant: find(r, /가맹점/),
        amount: find(r, /승인금액|이용금액|금액/),
        inst: find(r, /일시불|할부구분/),
        months: find(r, /할부개월/),
        appr: find(r, /승인번호/),
        cancel: find(r, /취소/),
        points: find(r, /포인트/),
        paydate: find(r, /결제일/),
      };
      break;
    }
  }
  if (h < 0) return { rows: [], bad: 0, noHeader: true };
  const cell = (r, i) => (i >= 0 ? r[i] : "");
  // 엑셀 날짜가 숫자(일련번호)로 오면 바꿔요
  const xDate = (v) =>
    typeof v === "number" && v > 30000
      ? new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
      : ymd(v);
  const xTime = (v) => {
    if (typeof v === "number" && v < 1) {
      const s = Math.round(v * 86400);
      return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    }
    return hms(v);
  };
  const rows = [];
  let bad = 0;
  for (const r of aoa.slice(h + 1)) {
    if (!r || !r.length) continue;
    const date = xDate(cell(r, col.date));
    const appr = String(cell(r, col.appr) ?? "").replace(/\D/g, "");
    if (!date || !appr) {
      if (r.some((c) => String(c ?? "").trim())) bad++;
      continue;
    }
    rows.push({
      card: String(cell(r, col.card) || ""),
      date,
      time: xTime(cell(r, col.time)),
      merchant: String(cell(r, col.merchant) || "")
        .replace(/\s{2,}/g, " ")
        .trim(),
      amount: typeof cell(r, col.amount) === "number" ? Math.round(cell(r, col.amount)) : num(cell(r, col.amount)),
      inst: String(cell(r, col.inst) || "일시불"),
      months: Number(cell(r, col.months)) || 0,
      appr: appr.padStart(8, "0"),
      cancel: String(cell(r, col.cancel) || "-").trim() || "-",
      points: num(cell(r, col.points)),
      paydate: String(cell(r, col.paydate) ?? "").trim(),
    });
  }
  return { rows, bad };
}

// ---------- 맞춰 보기 ----------
// 같은 카드·승인번호끼리 묶어요
export function groupCardRows(rows, acctOf) {
  const g = new Map();
  for (const r of rows) {
    const account = acctOf(r.card);
    if (!account) continue;
    const key = `${account}|${r.appr}`;
    if (!g.has(key)) g.set(key, { account, appr: r.appr, card: r.card, approve: null, cancels: [] });
    const x = g.get(key);
    if (r.amount > 0 && !x.approve) x.approve = r;
    else if (r.amount > 0)
      x.approve = { ...x.approve, amount: x.approve.amount + r.amount }; // 같은 번호로 두 번 승인(드물어요)
    else if (r.amount < 0) x.cancels.push(r);
  }
  return [...g.values()].map((x) => {
    const orig = x.approve ? x.approve.amount : 0;
    const canc = x.cancels.reduce((a, c) => a - c.amount, 0);
    const net = Math.max(0, orig - canc);
    return { ...x, orig, canc, net, canceled: !!x.approve && net === 0, partial: !!x.approve && canc > 0 && net > 0 };
  });
}
const addDay = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

// ledger: 가져온 기간의 가계부 내역 · catmap: 지난 가계부 분류 횟수 · isSplit: 개인/회사 나눠 쓰는 카드인지
export function planCardImport({ groups, ledger, catmap = {}, isSplit = () => false }) {
  const accts = new Set(groups.map((g) => g.account));
  const pool = ledger.filter((x) => accts.has(x.account));
  const used = new Set();
  const updates = [];
  const inserts = [];
  const st = { matched: 0, already: 0, extra: 0, inserted: 0, canceled: 0, partial: 0, cancelRows: 0, orphan: 0 };
  const withAppr = new Map(pool.filter((x) => x.appr).map((x) => [`${x.account}|${x.appr}|${x.type}`, x]));
  const want = (g) =>
    g.canceled
      ? { amount: 0, orig_amount: g.orig, canceled: 1 }
      : g.partial
        ? { amount: g.net, orig_amount: g.orig, canceled: 0 }
        : { amount: g.orig, orig_amount: null, canceled: 0 };
  // 이미 있는 지출 찾기: ① 같은 승인번호 ② 같은 날·같은 금액 ③ 하루 앞뒤·같은 금액
  const findExp = (g) => {
    const byAppr = withAppr.get(`${g.account}|${g.appr}|expense`);
    if (byAppr && !used.has(byAppr.id)) return byAppr;
    const d = g.approve.date;
    const cand = (dd) =>
      pool.find(
        (x) =>
          !used.has(x.id) &&
          !x.appr &&
          x.type === "expense" &&
          x.date === dd &&
          (Number(x.orig_amount) || x.amount) === g.orig,
      );
    return cand(d) || cand(addDay(d, -1)) || cand(addDay(d, 1)) || null;
  };
  // 문자로 들어온 '취소' 수입 찾기
  const findCancelIncome = (g, c) => {
    const byAppr = pool.find(
      (x) =>
        !used.has(x.id) &&
        x.type === "income" &&
        x.appr === g.appr &&
        (Number(x.orig_amount) || x.amount) === -c.amount,
    );
    if (byAppr) return byAppr;
    const cand = (dd) =>
      pool.find((x) => !used.has(x.id) && !x.appr && x.type === "income" && x.date === dd && x.amount === -c.amount);
    return cand(c.date) || cand(addDay(c.date, -1)) || cand(addDay(c.date, 1)) || null;
  };
  const sorted = [...groups].sort((a, b) =>
    (a.approve || a.cancels[0]).date < (b.approve || b.cancels[0]).date ? -1 : 1,
  );
  for (const g of sorted) {
    if (!g.approve) {
      st.orphan++; // 가져온 기간 전에 승인된 건의 취소만 있어요
      continue;
    }
    if (g.canceled) st.canceled++;
    if (g.partial) st.partial++;
    const w = want(g);
    const hit = findExp(g);
    if (hit) {
      used.add(hit.id);
      const ex = extraOf(g.approve);
      const same =
        hit.appr === g.appr &&
        hit.amount === w.amount &&
        (Number(hit.canceled) || 0) === w.canceled &&
        (hit.orig_amount ?? null) === w.orig_amount;
      // 승인시각·할부·포인트·결제일이 비었거나 다르면 채워요 (결제일은 나중에 정해지기도 해요)
      const exSame =
        (hit.appr_time || "") === ex.appr_time &&
        (hit.inst || "") === ex.inst &&
        (Number(hit.inst_months) || 0) === ex.inst_months &&
        (Number(hit.points) || 0) === ex.points &&
        (!ex.pay_date || hit.pay_date === ex.pay_date);
      if (same && exSame) st.already++;
      else {
        if (same) st.extra++;
        else st.matched++;
        updates.push({
          id: hit.id,
          appr: g.appr,
          ...(g.canc || hit.canceled || hit.orig_amount ? w : {}),
          ...ex,
          _row: hit,
          _g: g,
        });
      }
    } else {
      st.inserted++;
      const a = g.approve;
      const cat = suggestCategory({ out: 1, in: 0, memo: a.merchant }, catmap, false);
      const sc = isSplit(g.account) ? suggestScope(a.merchant, catmap) : null;
      const memo = [
        a.months > 1 || /할부/.test(a.inst) ? `할부 ${a.months}개월` : "",
        g.canceled ? "전체 취소" : g.partial ? `부분 취소 ${won(g.canc)}원` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      inserts.push({
        id: `cd-${cardTail(g.card)}-${a.date.replace(/-/g, "")}-${g.appr}`,
        date: a.date,
        type: "expense",
        method: "카드",
        title: a.merchant,
        account: g.account,
        category: (cat && cat.category) || "미분류",
        who: "",
        scope: isSplit(g.account) ? (sc && sc.company ? "company" : "personal") : "",
        appr: g.appr,
        memo,
        ...w,
        ...extraOf(a),
        _g: g,
      });
    }
    // 문자로 들어온 취소(수입)는 원래 승인 줄에 합쳐서 셈하니, 그 줄은 0원(취소선)으로 바꿔요
    for (const c of g.cancels) {
      const inc = findCancelIncome(g, c);
      if (!inc) continue;
      used.add(inc.id);
      if (inc.appr === g.appr && Number(inc.canceled) === 1) continue;
      st.cancelRows++;
      updates.push({ id: inc.id, appr: g.appr, amount: 0, orig_amount: -c.amount, canceled: 1, _row: inc, _g: g });
    }
  }
  // 엑셀에는 없는데 가계부에만 있는 카드 지출 (가져온 기간 안): 두 번 넣었거나 다른 카드일 수 있어요
  const dates = groups.flatMap((g) => [g.approve, ...g.cancels].filter(Boolean).map((r) => r.date)).sort();
  const from = dates[0];
  const to = dates[dates.length - 1];
  const appOnly = pool.filter(
    (x) =>
      !used.has(x.id) &&
      x.type === "expense" &&
      x.amount > 0 &&
      x.src !== "card" &&
      !x.appr &&
      x.date >= from &&
      x.date <= to,
  );
  return { updates, inserts, stats: st, appOnly, from, to };
}

// ---------- 화면 ----------
const CSS = `
.ci{display:grid;gap:12px}
.ci textarea{width:100%;min-height:110px;font:inherit;font-size:12.5px;border:1px solid var(--rule);border-radius:12px;padding:8px 10px;background:var(--paper);color:var(--ink)}
.ci-map{display:grid;gap:6px}
.ci-map label{display:flex;align-items:center;gap:8px;font-size:14px}
.ci-map select{flex:1;width:auto;min-height:38px}
.ci-sum{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.ci-sum div{background:var(--paper);border-radius:10px;padding:8px 10px;display:grid;gap:2px}
.ci-sum span{font-size:12px;color:var(--ink-3);font-weight:600}
.ci-sum b{font-size:17px;font-variant-numeric:tabular-nums}
.ci-list{display:grid;gap:0;max-height:260px;overflow:auto;border:1px solid var(--rule);border-radius:12px;padding:0 10px}
.ci-list div{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--rule);font-size:13px}
.ci-list div:first-child{border-top:0}
.ci-list s{color:var(--ink-3)}
.ci-list small{color:var(--ink-3)}
`;

export function openCardImport(file) {
  injectStyle("ci-css", CSS);
  const box = document.createElement("div");
  box.className = "ci";
  box.innerHTML = `
    <p class="hint">삼성카드 홈페이지(PC) → 이용내역 조회에서 받은 <b>엑셀 파일</b>을 고르거나, 그 표를 복사해서 아래 칸에 붙여 넣어요. 같은 내역을 다시 넣어도 겹치지 않아요.</p>
    <label class="btn" style="justify-self:start">📂 엑셀 파일 고르기<input type="file" accept=".xlsx,.xls,.csv" hidden data-file></label>
    <textarea data-text placeholder="카드번호  본인  2026.11.10  22:14:05  가맹점  15,000  일시불  0  41307642  -  0 ..."></textarea>
    <button type="button" class="btn" data-read>붙여 넣은 글 읽기</button>
    <div data-out></div>`;
  const sheet = openSheet({ title: "💳 카드 이용내역 가져오기", body: box, className: "sheet-wide" });
  const out = box.querySelector("[data-out]");
  let parsed = null;
  let plan = null;

  const accounts = () => store.accounts.map((a) => a.name);
  const cardMapNow = () => {
    try {
      return JSON.parse((store.settings && store.settings.card_map) || "{}") || {};
    } catch {
      return {};
    }
  };
  // 카드 끝자리 → 가계부 카드 이름 (문자에서 정해 둔 연결을 먼저 써요)
  const guessAcct = (card) => {
    const tail = cardTail(card);
    for (const [k, v] of Object.entries(cardMapNow()))
      if (tail && (String(k).endsWith(tail) || tail.endsWith(String(k)))) return v;
    return "";
  };
  const show = async () => {
    if (!parsed || !parsed.rows.length) {
      out.innerHTML = `<p class="form-error">${parsed && parsed.noHeader ? "엑셀에서 '승인번호'·'가맹점명' 열을 못 찾았어요." : "읽은 내역이 없어요. 표 모양을 확인해 주세요."}</p>`;
      return;
    }
    const cards = [...new Set(parsed.rows.map((r) => r.card))];
    out.innerHTML = `<div class="ci-map">${cards
      .map((c) => {
        const g = guessAcct(c);
        return `<label>💳 …${esc(cardTail(c))} <small>${parsed.rows.filter((r) => r.card === c).length}건</small><select data-card="${esc(c)}"><option value="">넣지 않기</option>${accounts()
          .map((n) => `<option ${n === g ? "selected" : ""}>${esc(n)}</option>`)
          .join("")}</select></label>`;
      })
      .join("")}</div><div data-plan><p class="hint">맞춰 보는 중…</p></div>`;
    out.querySelectorAll("[data-card]").forEach((s) => s.addEventListener("change", () => makePlan()));
    await makePlan();
  };
  const makePlan = async () => {
    const pl = out.querySelector("[data-plan]");
    const map = {};
    out.querySelectorAll("[data-card]").forEach((s) => (map[s.dataset.card] = s.value));
    const groups = groupCardRows(parsed.rows, (c) => map[c] || "");
    if (!groups.length) {
      pl.innerHTML = '<p class="hint">넣을 카드를 골라 주세요.</p>';
      return;
    }
    const ds = parsed.rows.map((r) => r.date).sort();
    const [ledger, catmap] = await Promise.all([
      api(`/ledger?from=${addDay(ds[0], -2)}&to=${addDay(ds[ds.length - 1], 2)}`),
      api("/ledger/catmap").catch(() => ({})),
    ]);
    const { isSplitAccount } = await import("./ledger.js");
    plan = planCardImport({ groups, ledger, catmap, isSplit: isSplitAccount });
    const s = plan.stats;
    const line = (title, amt, sub, struck) =>
      `<div><span>${struck ? `<s>${esc(title)}</s>` : esc(title)}${sub ? ` <small>${esc(sub)}</small>` : ""}</span><b class="num">${amt}</b></div>`;
    const amtTxt = (w) =>
      w.canceled
        ? `<s>${won(w.orig_amount)}</s> 취소`
        : w.orig_amount
          ? `<s>${won(w.orig_amount)}</s> ${won(w.amount)}`
          : won(w.amount);
    pl.innerHTML = `
      <p class="hint">${plan.from.slice(5).replace("-", "/")} ~ ${plan.to.slice(5).replace("-", "/")} · 승인 ${groups.filter((g) => g.approve).length}건</p>
      <div class="ci-sum">
        <div><span>승인번호 채움 (📩·✍️ 그대로)</span><b>${s.matched}</b></div>
        <div><span>새로 넣기 (💻)</span><b>${s.inserted}</b></div>
        <div><span>전체 취소 (취소선)</span><b>${s.canceled}</b></div>
        <div><span>부분 취소</span><b>${s.partial}</b></div>
        <div><span>이미 넣음</span><b>${s.already}</b></div>
        <div><span>카드 정보만 채움 (시각·할부·결제일)</span><b>${s.extra}</b></div>
        <div><span>문자 '취소' 줄 정리</span><b>${s.cancelRows}</b></div>
      </div>
      ${plan.inserts.length ? `<details open><summary>새로 넣을 내역 ${plan.inserts.length}건</summary><div class="ci-list">${plan.inserts.map((x) => line(x.title, amtTxt(x), `${x.date.slice(5)} · ${x.category}${x.scope === "company" ? " · 🏢" : ""}`, x.canceled)).join("")}</div></details>` : ""}
      ${plan.updates.length ? `<details><summary>승인번호·취소를 채울 내역 ${plan.updates.length}건</summary><div class="ci-list">${plan.updates.map((u) => line(u._row.title || u._row.category, u.amount != null ? amtTxt(u) : won(u._row.amount), `${u._row.date.slice(5)} · 승인 ${u.appr}`, u.canceled)).join("")}</div></details>` : ""}
      ${plan.appOnly.length ? `<details><summary>⚠️ 가계부에만 있는 카드 지출 ${plan.appOnly.length}건</summary><p class="hint">엑셀에 없는 내역이에요. 두 번 넣었거나, 금액·날짜가 다르거나, 다른 카드일 수 있어요. 가계부에서 확인해 주세요.</p><div class="ci-list">${plan.appOnly.map((x) => line(x.title || x.category, won(x.amount), `${x.date.slice(5)} · ${x.account}`)).join("")}</div></details>` : ""}
      ${s.orphan ? `<p class="hint">가져온 기간 전에 승인된 건의 취소 ${s.orphan}건은 건너뛰어요.</p>` : ""}
      <button type="button" class="btn primary" data-go ${plan.updates.length + plan.inserts.length ? "" : "disabled"}>${plan.updates.length + plan.inserts.length ? `${plan.inserts.length}건 넣고 ${plan.updates.length}건 채우기` : "바꿀 내역이 없어요"}</button>`;
  };
  const readFile = async (f) => {
    try {
      out.innerHTML = '<p class="hint">읽는 중…</p>';
      if (/\.csv$/i.test(f.name)) {
        const t = await f.text();
        parsed = parseCardSheet(t.split(/\r?\n/).map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, ""))));
      } else {
        const { loadXlsx } = await import("./bankimport.js");
        const X = await loadXlsx();
        const wb = X.read(await f.arrayBuffer(), { cellDates: false });
        parsed = parseCardSheet(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
      }
      await show();
    } catch (err) {
      out.innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    }
  };
  box.addEventListener("change", (e) => {
    if (!e.target.matches("[data-file]")) return;
    const f = e.target.files && e.target.files[0];
    if (f) readFile(f);
  });
  if (file) readFile(file);
  box.addEventListener("click", async (e) => {
    if (e.target.closest("[data-read]")) {
      parsed = parseCardText(box.querySelector("[data-text]").value);
      if (parsed.bad && parsed.rows.length) toast(`${parsed.bad}줄은 모양이 달라서 건너뛰었어요`);
      try {
        await show();
      } catch (err) {
        out.innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
      }
      return;
    }
    const go = e.target.closest("[data-go]");
    if (go && plan) {
      const clean = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_")));
      try {
        const r = await busy(go, () =>
          api(
            "/ledger/card-apply",
            send("POST", { updates: plan.updates.map(clean), inserts: plan.inserts.map(clean) }),
          ),
        );
        dataChanged("ledger");
        closeSheet(sheet);
        toast(`새로 ${r.inserted}건 넣고, ${r.updated}건에 승인번호·취소를 채웠어요`, { ms: 4000 });
      } catch (err) {
        toast(err.message);
      }
    }
  });
}

// ---------- 내보내기: 정산 기간(또는 고른 기간)의 카드 지출을 엑셀로 ----------
// 열: 연도 · 월 · 일시불할부구분 · 가맹점명 · 금액 · 승인일자 · 승인번호
const addDays = (d, n) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
export function openCardExport({ from, to, accounts } = {}) {
  injectStyle("ci-css", CSS);
  const cards = store.accounts.filter((a) => a.kind !== "check");
  const def = new Set(
    accounts && accounts.length ? accounts : store.accounts.filter((a) => a.split).map((a) => a.name),
  );
  const box = document.createElement("form");
  box.className = "ci";
  box.innerHTML = `
    <div class="ci-map">
      <label>시작 <input type="date" name="from" value="${esc(from || "")}"></label>
      <label>끝 <input type="date" name="to" value="${esc(to || "")}"></label>
    </div>
    <div class="field"><span>카드</span><div class="chips">${cards.map((a) => `<label class="check" style="margin-right:10px"><input type="checkbox" name="acct" value="${esc(a.name)}"${def.has(a.name) ? " checked" : ""}> ${esc(a.name)}</label>`).join("")}</div></div>
    <div class="field"><span>개인/회사</span><select name="scope"><option value="">전체</option><option value="personal">개인만</option><option value="company">회사만</option></select></div>
    <label class="check"><input type="checkbox" name="canceled"> 전체 취소된 승인도 넣기 (금액 0)</label>
    <p class="hint ce-note">열: 연도 · 월 · 일시불할부구분 · 가맹점명 · 금액 · 승인일자 · 승인번호 (승인일자 순)</p>
    <div class="field"><span>메일 받는 사람</span><div class="chips ce-to"></div>
      <div style="display:flex;gap:6px;margin-top:6px"><input type="email" name="addto" placeholder="메일 주소 추가" style="flex:1"><button type="button" class="btn sm" data-addto>+ 추가</button></div></div>
    <div class="btn-row"><button type="submit" class="btn">📤 엑셀로 내보내기</button><button type="button" class="btn primary" data-mail>✉️ 메일로 보내기</button></div>`;
  const sheet = openSheet({ title: "📤 카드 내역 내보내기", body: box });
  // 받는 사람: 기본은 우리 집 설정값, 추가·삭제한 목록은 이 폰에 기억해요
  const saved = storageGet("cardMailTo", null);
  const mailTo = Array.isArray(saved) && saved.length ? saved : (PERSONAL.cardMailTo || []).slice();
  const drawTo = () => {
    box.querySelector(".ce-to").innerHTML =
      mailTo
        .map(
          (m, i) => `<button type="button" class="chip" data-rmto="${i}" aria-pressed="true">✉️ ${esc(m)} ✕</button>`,
        )
        .join("") || '<span class="hint">받는 사람을 추가해 주세요</span>';
    storageSet("cardMailTo", mailTo);
  };
  drawTo();
  const addTo = () => {
    const v = box.elements.addto.value.trim();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)) return toast("메일 주소를 확인해 주세요.");
    if (!mailTo.includes(v)) mailTo.push(v);
    box.elements.addto.value = "";
    drawTo();
  };
  box.elements.addto.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addTo();
    }
  });
  let mailing = false;
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-addto]")) return addTo();
    const rm = e.target.closest("[data-rmto]");
    if (rm) {
      mailTo.splice(Number(rm.dataset.rmto), 1);
      return drawTo();
    }
    if (e.target.closest("[data-mail]")) {
      mailing = true;
      box.requestSubmit();
    }
  });
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const mail = mailing;
    mailing = false;
    if (mail && !mailTo.length) return toast("메일 받는 사람을 추가해 주세요.");
    const f1 = box.elements.from.value;
    const t1 = box.elements.to.value;
    const accts = new Set([...box.querySelectorAll('[name="acct"]:checked')].map((x) => x.value));
    if (!f1 || !t1 || f1 > t1) return toast("기간을 확인해 주세요.");
    if (!accts.size) return toast("카드를 하나 이상 골라 주세요.");
    const scope = box.elements.scope.value;
    const withCanceled = box.elements.canceled.checked;
    await busy(box.querySelector(mail ? "[data-mail]" : "[type=submit]"), async () => {
      try {
        const all = await api(`/ledger?from=${addDays(f1, -40)}&to=${addDays(t1, 40)}`);
        // 취소로 볼 것: 취소 표시된 승인, 금액 0 이하, '취소' 문자로 들어온 줄, 그리고 취소된 승인과 같은 건(같은 승인번호 또는 같은 카드·금액·날짜)
        const isCancelRow = (x) =>
          Number(x.canceled) > 0 || /^\s*취소(\s|:|$)/.test(x.title || "") || /전체\s*취소/.test(x.memo || "");
        const cancels = all.filter((x) => isCancelRow(x) || (x.type === "income" && x.method === "카드"));
        const cancelAmt = (c) =>
          Number(c.canceled) > 0 ? Number(c.orig_amount) || 0 : Math.abs(Number(c.amount) || 0);
        const name = (t) =>
          String(t || "")
            .replace(/^\s*취소:\s*/, "")
            .replace(/[(（]\s*주\s*[)）]|㈜|주식회사|[\s()（）]/g, "");
        const cancelledBy = (x) =>
          cancels.some(
            (c) =>
              c !== x &&
              c.account === x.account &&
              ((x.appr && c.appr === x.appr) ||
                (cancelAmt(c) === Number(x.amount) &&
                  name(c.title) === name(x.title) &&
                  Math.abs(new Date(c.date) - new Date(x.date)) <= 40 * 864e5)),
          );
        let skipped = 0;
        const list = all
          .filter(
            (x) =>
              x.date >= f1 &&
              x.date <= t1 &&
              x.type === "expense" &&
              accts.has(x.account) &&
              (!scope || (scope === "company" ? x.scope === "company" : x.scope !== "company")),
          )
          .filter((x) => {
            if (withCanceled) return true;
            const off = isCancelRow(x) || !(Number(x.amount) > 0) || cancelledBy(x);
            if (off) skipped++;
            return !off;
          })
          .sort((a, b) => (a.date + (a.appr_time || "") < b.date + (b.appr_time || "") ? -1 : 1));
        if (!list.length) return toast("이 기간에 내보낼 카드 내역이 없어요.");
        const head = ["연도", "월", "일시불할부구분", "가맹점명", "금액", "승인일자", "승인번호"];
        const rows = list.map((x) => [
          Number(x.date.slice(0, 4)),
          Number(x.date.slice(5, 7)),
          Number(x.inst_months) > 0 ? `할부 ${x.inst_months}개월` : x.inst || "일시불",
          x.title || x.category || "",
          Number(x.amount) || 0,
          x.date,
          x.appr || "",
        ]);
        const total = rows.reduce((a, r) => a + r[4], 0);
        const { loadXlsx } = await import("./bankimport.js");
        const X = await loadXlsx();
        const ws = X.utils.aoa_to_sheet([head, ...rows, [], ["", "", "", "합계", total]]);
        ws["!cols"] = [{ wch: 6 }, { wch: 4 }, { wch: 12 }, { wch: 30 }, { wch: 12 }, { wch: 11 }, { wch: 11 }];
        for (let i = 0; i < rows.length + 3; i++) {
          const c = ws[X.utils.encode_cell({ r: i, c: 4 })];
          if (c && typeof c.v === "number") c.z = "#,##0";
        }
        const wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, ws, "카드내역");
        const fname = `카드내역_${f1}_${t1}.xlsx`;
        if (mail) {
          const b64 = X.write(wb, { type: "base64", bookType: "xlsx", compression: true });
          const names = [...accts].join("·");
          const r = await api(
            "/mail",
            send("POST", {
              to: mailTo,
              subject: `[카드내역] ${names} ${f1} ~ ${t1} (${rows.length}건, ${won(total)}원)`,
              text: `${names} 카드 내역이에요.\n기간: ${f1} ~ ${t1}\n건수: ${rows.length}건\n합계: ${won(total)}원\n\n우리가족 기록장에서 보냈어요.`,
              filename: fname,
              b64,
            }),
          );
          toast(`${r.to.join(", ")}(으)로 메일을 보냈어요.${skipped ? ` (취소 ${skipped}건 뺌)` : ""}`, { ms: 4000 });
        } else {
          X.writeFile(wb, fname, { compression: true });
          toast(`${rows.length}건 (${won(total)}원)을 엑셀로 내보냈어요.${skipped ? ` (취소 ${skipped}건 뺌)` : ""}`, {
            ms: 3500,
          });
        }
        closeSheet(sheet);
      } catch (err) {
        toast(err.message);
      }
    });
  });
}
