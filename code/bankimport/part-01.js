// bankimport.js — 조각 1 (읽기용으로 편 사본. 원본: server/bankimport.js)
// 이 조각의 이름들: PDFJS_BASE, XLSX_JS, CSS, pdfJob, xlsxJob, loadScript, loadPdf, loadXlsx, readPdf, readXlsx, monthSummary, downloadXlsx, openBankImport

// 나의 기록장 — 통장 거래내역 가져오기 (bankimport.js)
// 새마을금고 '거래내역조회' PDF(또는 그걸 정리한 엑셀)를 넣으면
//   1) 거래내역·월별 요약 2개 시트 엑셀로 정리해 내려받고
//   2) 거래마다 가계부 분류를 추천해서, 확인한 뒤 한꺼번에 가계부에 넣어요(다시 넣어도 겹치지 않아요).
import { $, $$, esc, api, send, injectStyle, toast, openSheet, store, can, won, busy, dataChanged } from "./core.js";
import { parseBankItems, rowsFromSheet, suggestCategory, bankId } from "./bankparse.js";
import { catList } from "./ledger.js";

// 새마을금고 PDF는 글꼴에 글자표(ToUnicode)가 없어서, 글꼴 파일에서 글자를 찾아 주는 최신 pdf.js를 써요.
const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/legacy/build/";
const XLSX_JS = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";

const CSS = `
.bk{display:grid;gap:10px;min-width:0;max-width:100%}
.bk-out{display:grid;gap:10px;min-width:0}
.bk-out>*{min-width:0}
.bk-pick{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.bk-st{font-size:13px;color:var(--ink-2)}
.bk-sum{border:1px solid var(--rule);border-radius:14px;background:var(--paper);padding:10px 12px;display:grid;gap:4px;font-size:13.5px}
.bk-sum b{font-variant-numeric:tabular-nums}
.bk-sum .ok{color:var(--jade);font-weight:700}
.bk-sum .bad{color:var(--warn);font-weight:700}
.bk-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.bk-kpi div{border:1px solid var(--rule);border-radius:10px;padding:6px 8px;background:var(--sheet)}
.bk-kpi span{display:block;font-size:11.5px;color:var(--ink-3)}
.bk-kpi b{font-size:13.5px;white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.bk-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bk-bar label{display:inline-flex;align-items:center;gap:6px;font-size:13px}
.bk-bar input[type=date]{width:auto;min-height:36px;padding:0 8px}
.bk-bar input[type=checkbox]{width:18px;height:18px}
.bk-cats{display:flex;flex-wrap:wrap;gap:4px}
.bk-cats span{border:1px solid var(--rule);border-radius:999px;padding:3px 9px;font-size:12px;background:var(--sheet)}
.bk-cats span b{font-variant-numeric:tabular-nums}
.bk-month{border:1px solid var(--rule);border-radius:12px;background:var(--sheet)}
.bk-month summary{cursor:pointer;padding:9px 12px;font-weight:700;font-size:14px;display:flex;gap:8px;align-items:center}
.bk-month summary small{font-weight:400;color:var(--ink-3)}
.bk-list{list-style:none;margin:0;padding:0 8px 8px;display:grid;gap:4px}
.bk-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 8px;align-items:center;border:1px solid var(--rule);border-radius:10px;padding:6px 8px;background:var(--paper)}
.bk-row.off{opacity:.5}
.bk-row input[type=checkbox]{width:20px;height:20px;grid-row:1/3}
.bk-row .m{min-width:0;display:grid}
.bk-row .m b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bk-row .m small{font-size:11.5px;color:var(--ink-3)}
.bk-row .a{font-weight:800;font-variant-numeric:tabular-nums;text-align:right;font-size:14px}
.bk-row .a.out{color:var(--out)}
.bk-row .a.in{color:var(--sat)}
.bk-row select{grid-column:2/4;min-height:34px;padding:0 8px;font-size:13px}
.bk-row .why{grid-column:2/4;font-size:11px;color:var(--ink-3)}
.bk-tabs{display:flex;gap:6px}
.bk-tabs button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:36px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.bk-tabs button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.bk-tw{overflow:auto;max-height:65vh;border:1px solid var(--rule);border-radius:12px}
.bk-table{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.bk-table th{position:sticky;top:0;background:var(--sheet);color:var(--ink-2);font-weight:700;text-align:left;padding:7px 8px;border-bottom:1px solid var(--rule-strong);z-index:1}
.bk-table td{padding:6px 8px;border-bottom:1px solid var(--rule)}
.bk-table .r{text-align:right}
.bk-table .out{color:var(--out)}
.bk-table .in{color:var(--sat)}
.bk-table tr.tot td{font-weight:800;border-top:2px solid var(--ink)}
.bk-go{position:sticky;bottom:0;background:var(--sheet);padding:8px 0 4px;display:flex;gap:8px;border-top:1px solid var(--rule)}
.bk-go .btn{flex:1}
`;

let pdfJob = null;
let xlsxJob = null;
const loadScript = (src, get) =>
  new Promise((resolve, reject) => {
    if (get()) return resolve(get());
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve(get());
    s.onerror = () => reject(new Error("도구를 받지 못했어요. 인터넷 연결을 확인해 주세요."));
    document.head.appendChild(s);
  });
const loadPdf = () =>
  (pdfJob ||= import(`${PDFJS_BASE}pdf.min.mjs`)
    .then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.mjs`;
      return lib;
    })
    .catch((e) => {
      pdfJob = null;
      throw new Error(`PDF 읽기 도구를 받지 못했어요 (${e.message || e})`);
    }));
export const loadXlsx = () =>
  (xlsxJob ||= loadScript(XLSX_JS, () => window.XLSX).catch((e) => ((xlsxJob = null), Promise.reject(e))));

async function readPdf(file, onPage) {
  const lib = await loadPdf();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(
      tc.items
        .filter((i) => i.str && i.str.trim())
        .map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })),
    );
    onPage && onPage(p, doc.numPages);
  }
  const res = parseBankItems(pages);
  // 못 찾았을 때 원인을 볼 수 있게 첫 장 글자 몇 개를 남겨요
  res.sample = (pages[0] || [])
    .slice(0, 40)
    .map((i) => i.s)
    .join(" | ");
  return res;
}
async function readXlsx(file) {
  const X = await loadXlsx();
  // 날짜·시간은 숫자(엑셀 일련번호)로 받아서 직접 바꿔요(시간대 때문에 몇 분씩 틀어지는 것 막기)
  const wb = X.read(await file.arrayBuffer(), { cellDates: false });
  const ws = wb.Sheets["거래내역"] || wb.Sheets[wb.SheetNames[0]];
  const aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true });
  const { rows, hasCat } = rowsFromSheet(aoa);
  const sumIn = rows.reduce((n, r) => n + r.in, 0);
  const sumOut = rows.reduce((n, r) => n + r.out, 0);
  let mismatch = 0;
  for (let i = 0; i + 1 < rows.length; i++)
    if (rows[i + 1].bal + rows[i].in - rows[i].out !== rows[i].bal) mismatch += 1;
  const dates = rows.map((r) => r.date).sort();
  return {
    meta: { from: dates[0], to: dates[dates.length - 1], balance: rows[0] ? rows[0].bal : 0 },
    rows,
    check: { count: rows.length, sumIn, sumOut, balanceOk: mismatch === 0, mismatch, totalsOk: true },
    fromSheet: hasCat,
  };
}

// 월별 요약(앱 표와 엑셀 2번째 시트에 같이 써요)
function monthSummary(rows) {
  const ym = (d) => d.slice(0, 7);
  const months = [];
  const first = rows.length ? ym(rows[rows.length - 1].date) : "";
  const lastM = rows.length ? ym(rows[0].date) : "";
  for (let m = first; m && m <= lastM;) {
    months.push(m);
    const [y, mm] = m.split("-").map(Number);
    m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
  }
  return months.map((m) => {
    const rs = rows.filter((r) => ym(r.date) === m);
    const i = rs.reduce((a, r) => a + r.in, 0);
    const o = rs.reduce((a, r) => a + r.out, 0);
    return { m, n: rs.length, in: i, out: o, net: i - o };
  });
}

// ---------- 엑셀 2개 시트 (거래내역 · 월별 요약) ----------
// 형식(앞으로 이 모양으로 통일): 거래일자 · 거래시간 · 거래구분 · 거래내용/메모 · 분류 · 출금액 · 입금액 · 잔액
async function downloadXlsx(res, catOf = () => "") {
  const X = await loadXlsx();
  const { rows, meta } = res;
  const n = rows.length;
  const last = 4 + n; // 5행부터 n줄
  const dot = (d) => (d || "").replace(/-/g, ".");
  const toDate = (d) => new Date(`${d}T00:00:00`);
  const toTime = (t) => {
    const [h, m, s] = String(t || "0:0:0")
      .split(":")
      .map(Number);
    return ((h || 0) * 3600 + (m || 0) * 60 + (s || 0)) / 86400;
  };
  const aoa = [
    ["MG 새마을금고 거래내역"],
    [`조회기간  ${dot(meta.from)} ~ ${dot(meta.to)}    ·    거래 ${n}건`],
    [],
    ["거래일자", "거래시간", "거래구분", "거래내용 / 메모", "분류", "출금액 (원)", "입금액 (원)", "잔액 (원)"],
    ...rows.map((r) => [toDate(r.date), toTime(r.time), r.kind, r.memo, catOf(r) || "미분류", r.out, r.in, r.bal]),
  ];
  const ws1 = X.utils.aoa_to_sheet(aoa, { cellDates: true });
  for (let i = 0; i < n; i++) {
    const R = 5 + i;
    if (ws1[`A${R}`]) ws1[`A${R}`].z = "yyyy-mm-dd";
    if (ws1[`B${R}`]) ws1[`B${R}`].z = "hh:mm:ss";
    for (const c of ["F", "G", "H"]) if (ws1[`${c}${R}`]) ws1[`${c}${R}`].z = "#,##0";
  }
  ws1["!cols"] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 11 },
    { wch: 26 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
  ];
  ws1["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
  ];
  ws1["!autofilter"] = { ref: `A4:H${last}` };

  // 월별 요약(식은 엑셀이 다시 계산해요. 휴대폰 미리보기용으로 값도 같이 넣어요)
  const months = [];
  const ym = (d) => d.slice(0, 7);
  const first = rows.length ? ym(rows[rows.length - 1].date) : "";
  const lastM = rows.length ? ym(rows[0].date) : "";
  for (let m = first; m && m <= lastM;) {
    months.push(m);
    const [y, mm] = m.split("-").map(Number);
    m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
  }
  const sumIn = rows.reduce((a, r) => a + r.in, 0);
  const sumOut = rows.reduce((a, r) => a + r.out, 0);
  const R2 = 11;
  const aoa2 = [
    ["거래내역 월별 요약"],
    [`${dot(meta.from)} ~ ${dot(meta.to)}  |  총 ${n}건`],
    [],
    ["총 입금액", null, "총 출금액", null, "조회일 현재 잔액"],
    [sumIn, null, sumOut, null, rows[0] ? rows[0].bal : 0],
    [],
    [],
    ["월별 입출금 현황"],
    [],
    ["월", "거래건수", "입금액 (원)", "출금액 (원)", "순증감 (원)", "비고"],
  ];
  for (const m of months) {
    const rs = rows.filter((r) => ym(r.date) === m);
    const i = rs.reduce((a, r) => a + r.in, 0);
    const o = rs.reduce((a, r) => a + r.out, 0);
    aoa2.push([
      toDate(`${m}-01`),
      rs.length,
      i,
      o,
      i - o,
      m === lastM && meta.to ? `${Number(meta.to.slice(5, 7))}/${Number(meta.to.slice(8))} 기준` : null,
    ]);
  }
  aoa2.push(["전체 합계", n, sumIn, sumOut, sumIn - sumOut]);
  const ws2 = X.utils.aoa_to_sheet(aoa2, { cellDates: true });
  const F = (addr, f) => {
    if (ws2[addr]) ws2[addr].f = f;
  };
  F("A5", `SUM(거래내역!G5:G${last})`);
  F("C5", `SUM(거래내역!F5:F${last})`);
  F("E5", "거래내역!H5");
  for (const c of ["A5", "C5", "E5"]) if (ws2[c]) ws2[c].z = "#,##0";
  months.forEach((_, k) => {
    const r = R2 + k;
    ws2[`A${r}`].z = 'yyyy"년" m"월"';
    const rng = (col) => `거래내역!$${col}$5:$${col}$${last}`;
    const cond = `${rng("A")},">="&$A${r},${rng("A")},"<"&EDATE($A${r},1)`;
    F(`B${r}`, `COUNTIFS(${cond})`);
    F(`C${r}`, `SUMIFS(${rng("G")},${cond})`);
    F(`D${r}`, `SUMIFS(${rng("F")},${cond})`);
    F(`E${r}`, `C${r}-D${r}`);
    for (const c of ["C", "D", "E"]) ws2[`${c}${r}`].z = "#,##0";
  });
  const tr = R2 + months.length;
  F(`B${tr}`, `SUM(B${R2}:B${tr - 1})`);
  for (const c of ["C", "D", "E"]) {
    F(`${c}${tr}`, `SUM(${c}${R2}:${c}${tr - 1})`);
    if (ws2[`${c}${tr}`]) ws2[`${c}${tr}`].z = "#,##0";
  }
  ws2["!cols"] = [{ wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 12 }];
  ws2["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 1 } },
    { s: { r: 3, c: 2 }, e: { r: 3, c: 3 } },
    { s: { r: 3, c: 4 }, e: { r: 3, c: 5 } },
    { s: { r: 4, c: 0 }, e: { r: 4, c: 1 } },
    { s: { r: 4, c: 2 }, e: { r: 4, c: 3 } },
    { s: { r: 4, c: 4 }, e: { r: 4, c: 5 } },
  ];
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws1, "거래내역");
  X.utils.book_append_sheet(wb, ws2, "월별 요약");
  X.writeFile(wb, `새마을금고_거래내역_${meta.from || ""}_${meta.to || ""}.xlsx`, { compression: true });
}

// ---------- 화면 ----------
export function openBankImport(file) {
  if (!can("ledger")) return toast("가계부 권한이 있어야 쓸 수 있어요.");
  injectStyle("bank-css", CSS);
  const box = document.createElement("div");
  box.className = "bk";
  box.innerHTML = `
    <div class="bk-pick"><button type="button" class="btn primary" data-act="pick">거래내역 PDF·엑셀 고르기</button><input type="file" name="bk-file" accept=".pdf,.xlsx,application/pdf" hidden>
      <span class="bk-st">새마을금고 앱 → 거래내역조회 → PDF 저장한 파일, 또는 분류를 적은 엑셀(거래내역 시트)을 골라 주세요.</span></div>
    <div class="bk-out"></div>`;
  const sheet = openSheet({ title: "통장 거래내역 가져오기", body: box, className: "sheet-wide" });
  const out = $(".bk-out", box);
  const st = $(".bk-st", box);
  let res = null;
  let items = []; // { r, id, type, category, why, on }
  let view = "ledger"; // ledger | tx | month
  const acct = (() => {
    const a = (store.accounts || []).find((x) => /새마을/.test(x.name));
    return a ? a.name : "새마을금고";
  })();
  let from = "";
  let to = "";
  const catOf = (r) => {
    const it = items.find((x) => x.r === r);
    return it ? it.category : "";
  };

  const tabs = () =>
    `<div class="bk-tabs" role="tablist">${[
      ["ledger", "가계부에 넣기"],
      ["tx", "거래내역 표"],
      ["month", "월별 요약 표"],
    ]
      .map(([k, t]) => `<button type="button" data-view="${k}" aria-pressed="${view === k}">${t}</button>`)
      .join("")}</div>`;

  const render = () => {
    const { meta, check } = res;
    const head = `
      <section class="bk-sum">
        <div>${esc(meta.holder || "")} ${esc(meta.product || "")} ${esc(meta.account || "")}</div>
        <div>기간 <b>${esc(meta.from || "")} ~ ${esc(meta.to || "")}</b> · 거래 <b>${check.count}건</b>${res.fromSheet ? " · <b>엑셀 분류 사용</b>" : ""}</div>
        <div class="bk-kpi"><div><span>총 입금</span><b>${won(check.sumIn)}</b></div><div><span>총 출금</span><b>${won(check.sumOut)}</b></div><div><span>현재 잔액</span><b>${won(meta.balance || 0)}</b></div></div>
        <div>${check.balanceOk ? '<span class="ok">✓ 잔액이 모든 줄에서 맞아요</span>' : `<span class="bad">잔액이 ${check.mismatch}곳에서 안 맞아요 — 표를 확인해 주세요</span>`}${
          meta.totalIn != null
            ? check.totalsOk
              ? ' · <span class="ok">✓ 총 입금·출금이 PDF와 같아요</span>'
              : ' · <span class="bad">총액이 PDF와 달라요</span>'
            : ""
        }</div>
      </section>
      <div class="bk-bar"><button type="button" class="btn" data-act="xlsx">📊 엑셀로 내려받기 (거래내역·월별 요약)</button></div>
      ${tabs()}`;
    if (view === "tx") {
      out.innerHTML = `${head}<div class="bk-tw"><table class="bk-table"><thead><tr><th>거래일자</th><th>시간</th><th>구분</th><th>거래내용 / 메모</th><th>분류</th><th class="r">출금액</th><th class="r">입금액</th><th class="r">잔액</th></tr></thead><tbody>${items
        .map(
          (
            it,
          ) => `<tr><td>${it.r.date}</td><td>${esc(it.r.time)}</td><td>${esc(it.r.kind)}</td><td>${esc(it.r.memo)}</td><td>${esc(it.category || "미분류")}</td>
          <td class="r out">${it.r.out ? won(it.r.out) : "0"}</td><td class="r in">${it.r.in ? won(it.r.in) : "0"}</td><td class="r">${won(it.r.bal)}</td></tr>`,
        )
        .join("")}</tbody></table></div>`;
      return;
    }
    if (view === "month") {
      const ms = monthSummary(res.rows);
      const tot = ms.reduce((a, x) => ({ n: a.n + x.n, in: a.in + x.in, out: a.out + x.out }), { n: 0, in: 0, out: 0 });
      out.innerHTML = `${head}<div class="bk-kpi" style="margin:4px 0"><div><span>총 입금액</span><b>${won(check.sumIn)}</b></div><div><span>총 출금액</span><b>${won(check.sumOut)}</b></div><div><span>조회일 현재 잔액</span><b>${won(meta.balance || 0)}</b></div></div>
        <div class="bk-tw"><table class="bk-table"><thead><tr><th>월</th><th class="r">거래건수</th><th class="r">입금액</th><th class="r">출금액</th><th class="r">순증감</th></tr></thead><tbody>${ms
          .map(
            (x) =>
              `<tr><td>${Number(x.m.slice(0, 4))}년 ${Number(x.m.slice(5))}월</td><td class="r">${x.n}</td><td class="r in">${won(x.in)}</td><td class="r out">${won(x.out)}</td><td class="r ${x.net < 0 ? "out" : "in"}">${x.net < 0 ? "−" : "+"}${won(Math.abs(x.net))}</td></tr>`,
          )
          .join(
            "",
          )}<tr class="tot"><td>전체 합계</td><td class="r">${tot.n}</td><td class="r in">${won(tot.in)}</td><td class="r out">${won(tot.out)}</td><td class="r">${tot.in - tot.out < 0 ? "−" : "+"}${won(Math.abs(tot.in - tot.out))}</td></tr></tbody></table></div>`;
      return;
    }
    const vis = items.filter((it) => (!from || it.r.date >= from) && (!to || it.r.date <= to));
    const picked = vis.filter((it) => it.on);
    const byCat = {};
    for (const it of picked) {
      const k = `${it.type === "expense" ? "지출" : "입금"} · ${it.category || "미분류"}`;
      byCat[k] = (byCat[k] || 0) + (it.type === "expense" ? it.r.out : it.r.in);
    }
    const months = [...new Set(vis.map((it) => it.r.date.slice(0, 7)))];
    const nSug = vis.filter((it) => it.why && !res.fromSheet).length;
    out.innerHTML = `${head}
      <div class="bk-bar">
        <label>가계부에 넣을 기간 <input type="date" name="from" value="${from}"> ~ <input type="date" name="to" value="${to}"></label>
      </div>
      <p class="hint">${
        res.fromSheet
          ? "엑셀의 분류를 그대로 써요(빈칸은 미분류). 이미 들어간 거래는 엑셀 분류로 바꿔요."
          : `지난 가계부에서 이름이 같거나 비슷한 거래의 분류를 추천했어요(${nSug}건). 나머지는 미분류예요.`
      } 분류는 여기서 바꿀 수 있고, 같은 거래는 다시 넣어도 겹치지 않아요.</p>
      <div class="bk-cats">${Object.entries(byCat)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `<span>${esc(k)} <b>${won(v)}</b></span>`)
        .join("")}</div>
      ${months
        .map((m, mi) => {
          const list = vis.filter((it) => it.r.date.startsWith(m));
          const on = list.filter((it) => it.on).length;
          return `<details class="bk-month"${mi === 0 ? " open" : ""}><summary>${Number(m.slice(0, 4))}년 ${Number(m.slice(5))}월 <small>${on}/${list.length}건 넣기</small></summary>
            <ul class="bk-list">${list.map(rowHtml).join("")}</ul></details>`;
        })
        .join("")}
      <div class="bk-go"><button type="button" class="btn primary" data-act="save">가계부에 넣기 (${picked.length}건)</button></div>`;
  };
  const rowHtml = (it) => {
    const r = it.r;
    const cats = catList(it.type).map((c) => c.name);
    if (it.category && it.category !== "미분류" && !cats.includes(it.category)) cats.unshift(it.category);
    const amt = it.type === "expense" ? r.out : r.in;
    return `<li class="bk-row${it.on ? "" : " off"}" data-id="${it.id}">
      <input type="checkbox" ${it.on ? "checked" : ""} aria-label="가계부에 넣기">
      <span class="m"><b>${esc(r.memo)}</b><small>${r.date.slice(5).replace("-", "/")} ${r.time.slice(0, 5)} · ${esc(r.kind)}</small></span>
      <span class="a ${it.type === "expense" ? "out" : "in"}">${it.type === "expense" ? "−" : "+"}${won(amt)}</span>
      <select aria-label="분류"><option value="미분류">미분류</option>${cats.map((c) => `<option ${c === it.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      ${it.why ? `<span class="why">${esc(it.why)}</span>` : ""}</li>`;
  };

  const load = async (file) => {
    st.textContent = "읽는 중이에요…";
    out.innerHTML = "";
    try {
      res = /\.xlsx$/i.test(file.name)
        ? await readXlsx(file)
        : await readPdf(file, (p, n) => (st.textContent = `PDF 읽는 중… ${p}/${n}쪽`));
      if (!res.rows.length) {
        st.textContent = `거래를 찾지 못했어요. 새마을금고 거래내역조회 PDF가 맞는지 확인해 주세요. ${res.sample ? `(읽은 글자: ${res.sample.slice(0, 300)})` : ""}`;
        return;
      }
      const map = res.fromSheet ? null : await api("/ledger/catmap").catch(() => null);
      items = res.rows.map((r) => {
        const c = suggestCategory(r, map, res.fromSheet);
        return { r, id: bankId(r), ...c, on: true };
      });
      from = res.meta.from || "";
      to = res.meta.to || "";
      view = "ledger";
      st.textContent = `${file.name} · ${res.rows.length}건을 읽었어요.`;
      render();
    } catch (err) {
      st.textContent = `읽지 못했어요: ${err.message || err}`;
    }
  };

  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="pick"]')) return $('[name="bk-file"]', box).click();
    const v = e.target.closest("[data-view]");
    if (v) {
      view = v.dataset.view;
      return render();
    }
    if (e.target.closest('[data-act="xlsx"]')) {
      try {
        await busy(e.target.closest("button"), () => downloadXlsx(res, catOf));
        toast("엑셀을 내려받았어요(다운로드 폴더)");
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const save = e.target.closest('[data-act="save"]');
    if (save) {
      const pick = items.filter((it) => it.on && (!from || it.r.date >= from) && (!to || it.r.date <= to));
      if (!pick.length) return toast("넣을 거래가 없어요.");
      try {
        let ins = 0;
        let dup = 0;
        let upd = 0;
        await busy(save, async () => {
          for (let i = 0; i < pick.length; i += 300) {
            const part = pick.slice(i, i + 300);
            save.textContent = `넣는 중… ${i + part.length}/${pick.length}`;
            const r = await api(
              "/ledger/bulk",
              send("POST", {
                overwrite: !!res.fromSheet,
                rows: part.map((it) => ({
                  id: it.id,
                  date: it.r.date,
                  type: it.type,
                  method: "카드",
                  title: it.r.memo.slice(0, 100) || it.r.kind,
                  amount: it.type === "expense" ? it.r.out : it.r.in,
                  account: acct,
                  category: it.category || "미분류",
                  who: "",
                  memo: `새마을금고 ${it.r.kind} ${it.r.time} · 잔액 ${won(it.r.bal)}원`,
                })),
              }),
            );
            ins += r.inserted;
            dup += r.duplicate;
            upd += r.updated || 0;
          }
        });
        // 새 분류가 생겼을 수 있어서 분류 목록을 다시 받아요
        try {
          store.categories = await api("/categories");
        } catch {
          /* 그대로 */
        }
        dataChanged("ledger");
        toast(
          `가계부에 ${ins}건 넣었어요${dup ? ` · 이미 있던 ${dup}건${upd ? `(분류 ${upd}건 바꿈)` : ""}은 건너뛰었어요` : ""}`,
          { sticky: true },
        );
        render();
      } catch (err) {
        toast(err.message, { sticky: true });
      }
    }
  });
  box.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "bk-file") {
      const f = t.files && t.files[0];
      t.value = "";
      if (f) load(f);
      return;
    }
    if (t.name === "from" || t.name === "to") {
      if (t.name === "from") from = t.value;
      else to = t.value;
      return render();
    }
    const li = t.closest(".bk-row");
    if (!li) return;
    const it = items.find((x) => x.id === li.dataset.id);
    if (!it) return;
    if (t.type === "checkbox") it.on = t.checked;
    else if (t.tagName === "SELECT") {
      it.category = t.value;
      it.why = "";
    }
    // 펼친 달은 그대로 두고 합계·버튼만 다시 그려요
    const open = $$(".bk-month", box).map((d) => d.open);
    const y = sheet.body.scrollTop;
    render();
    $$(".bk-month", box).forEach((d, i) => (d.open = !!open[i]));
    sheet.body.scrollTop = y;
  });
  if (file) load(file); // 붙여넣기 → 파일에서 고른 파일
  return sheet;
}
