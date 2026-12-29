// pay.js — 조각 2 (읽기용으로 편 사본. 원본: server/pay.js)
// 이 조각의 이름들: openWht, NAME2TYPE, parseSlipList, openSlipPaste, openTaxCfg, openRates, PERF_WAYS, annualTax, perfTaxAnnual, perfTaxBy, perfTaxModel, slipContext, payday, defaultDate, addDaysStr, nextRegularDate, openSlip



// ---------- 원천징수영수증 ----------
function openWht(doc) {
  const y = doc ? Number(doc.key) : P.year - 1;
  const w = doc ? { ...doc.data } : { year: y, from: `${y}-01-01`, to: `${y}-12-31` };
  const F = [
    ["salary", "급여"],
    ["bonus", "상여"],
    ["total", "합계"],
    ["discount", "종업원할인액"],
    ["nontax", "비과세소득 계"],
    ["decided", "결정세액"],
    ["due", "차감징수세액"],
    ["abroad", "국외근로"],
    ["training", "수련보조수당"],
    ["decided_lt", "결정세액 (지방소득세)"],
    ["paid", "기납부세액"],
    ["paid_lt", "기납부세액 (지방소득세)"],
    ["special", "납부특례세액"],
    ["special_lt", "납부특례세액 (지방소득세)"],
    ["due_lt", "차감징수세액 (지방소득세)"],
  ];
  const NT = ["abroad", "training", "discount"]; // 비과세 항목 (계는 자동으로 더해요)
  const form = document.createElement("form");
  form.className = "pzf";
  form.innerHTML = `
    <label class="field"><span>귀속연도</span><select name="year" required>${Array.from(
      { length: 8 },
      (_, i) => Number(todayStr().slice(0, 4)) - i,
    )
      .concat(doc && Number(doc.key) < Number(todayStr().slice(0, 4)) - 7 ? [Number(doc.key)] : [])
      .map((x) => `<option value="${x}">${x}년</option>`)
      .join("")}</select></label>
    <div class="grid2"><label class="field"><span>근무기간 시작</span><input name="from" type="date"></label><label class="field"><span>근무기간 끝</span><input name="to" type="date"></label></div>
    <fieldset data-wsec="income"><legend>소득명세</legend>${F.slice(0, 2)
      .map(
        ([k, l]) =>
          `<div class="it"><span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></div>`,
      )
      .join("")}<div class="x-rows"></div>
      <div class="it"><span>합계</span><input name="total" class="money" inputmode="numeric" placeholder="0"><small>급여 + 상여 + 추가 항목 (다르면 직접 고쳐요)</small></div>
      <button type="button" class="btn sm ghost add" data-wadd="income">+ 항목 추가 (주식매수선택권 행사이익 등)</button></fieldset>
    <fieldset data-wsec="nontax"><legend>비과세 및 감면 소득명세</legend>${NT.map((k) => `<div class="it"><span>${F.find((x) => x[0] === k)[1]}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></div>`).join("")}<div class="x-rows"></div>
      <button type="button" class="btn sm ghost add" data-wadd="nontax">+ 항목 추가 (식대 등)</button>
      <div class="it"><span>비과세소득 계</span><input name="nontax" class="money" inputmode="numeric" placeholder="0"><small>위 항목을 더해요 (영수증의 계와 다르면 직접 고쳐요)</small></div></fieldset>
    <fieldset data-wsec="tax"><legend>세액명세</legend>
      <div class="wt-grid"><span></span><b>소득세</b><b>지방소득세</b>
        ${[
          ["decided", "결정세액"],
          ["paid", "주(현)근무지 기납부"],
          ["special", "납부특례세액"],
          ["due", "차감징수세액"],
        ]
          .map(
            ([k, l]) =>
              `<span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0" data-neg="1"><input name="${k}_lt" class="money" inputmode="numeric" placeholder="0" data-neg="1">`,
          )
          .join("")}</div>
      <small class="hint">지방소득세는 소득세의 10%로 자동 · 차감징수세액 = 결정세액 − 주(현)근무지 − 납부특례세액, 1의 자리 버림 (자동, 돌려받으면 마이너스). 영수증과 다르면 직접 고쳐요</small><div class="x-rows"></div>
      <button type="button" class="btn sm ghost add" data-wadd="tax">+ 항목 추가</button></fieldset>
    <fieldset><legend>개인연금 계산용 (영수증에 없는 칸)</legend>
      <div class="it"><span>그해 받은 성과인센티브</span><input name="perf_paid" class="money" inputmode="numeric" placeholder="0"><small>이 해 귀속 성과인센티브 (다음 해 1월에 받은 것)</small></div>
      <div class="it"><span>그해 기타소득 합계</span><input name="other_inc" class="money" inputmode="numeric" placeholder="0"><small>개인연금 회사분 등 (명세서 '기타소득' 12달 합계)</small></div>
      <small class="hint">다음 해 개인연금 = (합계 − 위 두 금액) ÷ 12 × 3%</small></fieldset>
    <div class="btn-row">${doc ? '<button type="button" class="btn danger" data-act="del">삭제</button>' : ""}<button type="submit" class="btn primary">저장</button></div>`;
  const sheet = openSheet({
    title: doc ? `${y}년 원천징수영수증` : "새 원천징수영수증",
    body: form,
    className: "sheet-wide",
  });
  moneyInput(form);
  const el = (n) => form.elements[n];
  el("year").value = w.year || y;
  el("from").value = w.from || "";
  el("to").value = w.to || "";
  for (const [k] of F) el(k).value = w[k] != null && w[k] !== "" ? (w[k] < 0 ? `-${won(-w[k])}` : won(w[k])) : "";
  // 그해 명세서가 앱에 있으면 그 합계로 먼저 채워요
  const ys = slipsOfYear(w.year || y);
  const sumOf = (pred, sec) =>
    ys
      .filter((d) => pred(d.data))
      .reduce(
        (a, d) =>
          a +
          (sec === "other"
            ? slipTotals(d.data).other
            : (d.data.earn || []).filter((x) => x.k === "perf").reduce((b, x) => b + (Number(x.amt) || 0), 0)),
        0,
      );
  el("perf_paid").value = mv(w.perf_paid != null ? w.perf_paid : sumOf((d) => d.type === "perf", "perf"));
  el("other_inc").value = mv(w.other_inc != null ? w.other_inc : sumOf((d) => d.type === "regular", "other"));
  const xRow = (sec, x = { label: "", amt: "" }) => {
    const d = document.createElement("div");
    d.className = "it";
    d.dataset.x = sec;
    d.innerHTML = `<span><input class="lbl" maxlength="30" placeholder="항목 이름"><button type="button" class="x" data-xrm aria-label="항목 빼기">✕</button></span><input class="money" data-xv data-neg="1" inputmode="numeric" placeholder="0">`;
    d.querySelector(".lbl").value = x.label || "";
    d.querySelector("[data-xv]").value = x.amt ? (x.amt < 0 ? `-${won(-x.amt)}` : won(x.amt)) : "";
    form.querySelector(`[data-wsec="${sec}"] .x-rows`).appendChild(d);
    return d;
  };
  for (const x of w.extra || []) if (["income", "nontax", "tax"].includes(x.sec)) xRow(x.sec, x);
  const extras = () =>
    [...form.querySelectorAll("[data-x]")]
      .map((d) => ({
        sec: d.dataset.x,
        label: d.querySelector(".lbl").value.trim(),
        amt: num(d.querySelector("[data-xv]").value),
      }))
      .filter((x) => x.label || x.amt);
  const autoDue = (sfx) => {
    // 1의 자리 버림 (돌려받는 마이너스도 0 쪽으로: -476,544 → -476,540)
    const v = num(el(`decided${sfx}`).value) - num(el(`paid${sfx}`).value) - num(el(`special${sfx}`).value);
    return v < 0 ? -floor10(-v) : floor10(v);
  };
  const dueTouched = { "": false, _lt: false };
  // 직접 고친 적이 있을 때만 그대로 둬요 (예전 영수증은 기납부세액을 넣는 순간 다시 계산)
  if (doc) for (const sfx of ["", "_lt"]) dueTouched[sfx] = !!(w.due_manual && w.due_manual.includes(sfx || "it"));
  // 지방소득세 = 소득세 × 10% (10원 미만 버림). 직접 고친 칸은 그대로
  const LT = ["decided", "paid", "special"];
  const ltTouched = {};
  for (const k of LT) {
    const sv = Number(w[`${k}_lt`]) || 0;
    ltTouched[k] = doc
      ? Array.isArray(w.lt_manual)
        ? w.lt_manual.includes(k)
        : !!sv && sv !== floor10((Number(w[k]) || 0) * 0.1)
      : false;
  }
  const setLt = () => {
    for (const k of LT)
      if (!ltTouched[k]) {
        const v = floor10(num(el(k).value) * 0.1);
        el(`${k}_lt`).value = v ? (v < 0 ? `-${won(-v)}` : won(v)) : "";
      }
  };
  setLt();
  const setDue = () => {
    for (const sfx of ["", "_lt"])
      if (
        !dueTouched[sfx] &&
        (num(el(`paid${sfx}`).value) || num(el(`special${sfx}`).value) || !num(el(`due${sfx}`).value))
      ) {
        const v = autoDue(sfx);
        el(`due${sfx}`).value = v ? (v < 0 ? `-${won(-v)}` : won(v)) : "";
      }
  };
  setDue();
  const autoNt = () =>
    NT.reduce((a, k) => a + num(el(k).value), 0) +
    extras()
      .filter((x) => x.sec === "nontax")
      .reduce((a, x) => a + x.amt, 0);
  let ntTouched = !!(
    doc &&
    Number(w.nontax) &&
    Number(w.nontax) !== NT.reduce((a, k) => a + (Number(w[k]) || 0), 0) + whtExtra(w, "nontax")
  );
  const autoTot = () =>
    num(el("salary").value) +
    num(el("bonus").value) +
    extras()
      .filter((x) => x.sec === "income")
      .reduce((a, x) => a + x.amt, 0);
  let totTouched = !!(doc && whtTotal(w) !== (Number(w.salary) || 0) + (Number(w.bonus) || 0) + whtExtra(w, "income"));
  form.addEventListener("input", (e) => {
    if (e.target.name === "total") return (totTouched = true);
    if (e.target.name === "nontax") return (ntTouched = true);
    if (e.target.name === "due" || e.target.name === "due_lt")
      return (dueTouched[e.target.name === "due" ? "" : "_lt"] = true);
    const lk = LT.find((k) => e.target.name === `${k}_lt`);
    if (lk) ltTouched[lk] = true;
    else if (LT.includes(e.target.name)) setLt();
    if (e.target.name === "year" && /^\d{4}$/.test(e.target.value)) {
      el("from").value = `${e.target.value}-01-01`;
      el("to").value = `${e.target.value}-12-31`;
    }
    setDue();
    if (!totTouched) el("total").value = won(autoTot());
    if (!ntTouched) el("nontax").value = won(autoNt());
  });
  form.addEventListener("click", (e) => {
    const a = e.target.closest("[data-wadd]");
    if (a) return xRow(a.dataset.wadd).querySelector(".lbl").focus();
    const r = e.target.closest("[data-xrm]");
    if (r) {
      r.closest("[data-x]").remove();
      if (!totTouched) el("total").value = won(autoTot());
      if (!ntTouched) el("nontax").value = won(autoNt());
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { year: Number(el("year").value), from: el("from").value, to: el("to").value };
    for (const [k] of F) data[k] = num(el(k).value);
    data.lt_manual = LT.filter((k) => ltTouched[k]);
    data.due_manual = ["", "_lt"].filter((x) => dueTouched[x]).map((x) => x || "it");
    data.perf_paid = num(el("perf_paid").value);
    data.other_inc = num(el("other_inc").value);
    data.extra = extras();
    if (!/^\d{4}$/.test(String(data.year))) return toast("귀속연도를 확인해 주세요.");
    try {
      await saveDoc(doc, "wht", data);
      closeSheet(sheet);
      toast("저장했어요.");
    } catch (err) {
      toast(err.message);
    }
  });
  form.addEventListener("click", async (e) => {
    if (!e.target.closest('[data-act="del"]')) return;
    if (await delDoc(doc, "원천징수영수증")) closeSheet(sheet);
  });
}

// ---------- 회사 급여 목록 붙여넣기 (합계만 있는 명세서로 한꺼번에) ----------
const NAME2TYPE = {
  월급여: "regular",
  성과인센티브: "perf",
  목표인센티브: "target",
  업무성과급: "bonus",
  연차보상: "leave",
  특별격려금: "special",
};
export function parseSlipList(text) {
  const out = [];
  const n = (v) => Number(String(v).replace(/,/g, "")) || 0;
  const re =
    /([^\n\t\d][^\n\t]*?)?[\s]*(\d{4}-\d{2}-\d{2})[\s]+(-?[\d,]+)[\t ]+(-?[\d,]+)[\t ]+(-?[\d,]+)[\t ]+(-?[\d,]+)(?:[\t ]+(-?[\d,]+))?/g;
  let m;
  while ((m = re.exec(text))) {
    const name = String(m[1] || "").trim();
    const type = NAME2TYPE[name.replace(/\s+/g, "")] || "custom";
    const r = {
      name: name || "기타 지급",
      type,
      date: m[2],
      earn: n(m[3]),
      tax: n(m[4]),
      ded: n(m[5]),
      net: n(m[6]),
      other: m[7] != null ? n(m[7]) : 0,
    };
    r.ok = r.earn - r.tax - r.ded === r.net;
    if (r.earn || r.tax || r.ded || r.net || r.other) out.push(r); // 모두 0인 줄(지급 없음)은 빼요
  }
  return out;
}
function openSlipPaste() {
  const box = document.createElement("form");
  box.className = "pzf";
  box.innerHTML = `<p class="hint">회사 급여 시스템의 목록(급여구분 · 지급일 · 급여 · 세금 · 공제 · 실지급액 · 기타소득)을 복사해서 붙여넣으면, 한 줄에 한 장씩 <b>합계만 있는 명세서</b>로 넣어요. 같은 날 같은 종류 명세서가 이미 있으면 건너뛰어요.</p>
    <label class="field"><span>목록 붙여넣기</span><textarea name="t" rows="8" style="width:100%;font:inherit;font-size:13px"></textarea></label>
    <div class="pl-out"></div>
    <div class="btn-row"><button type="submit" class="btn primary" disabled>넣기</button></div>`;
  const sheet = openSheet({ title: "📋 급여 목록 붙여넣기", body: box, className: "sheet-wide" });
  let rows = [];
  const exists = (r) =>
    docs("slip").some(
      (d) => d.key === r.date && d.data.type === r.type && (r.type !== "custom" || d.data.title === r.name),
    );
  const draw = () => {
    rows = parseSlipList(box.elements.t.value).map((r) => ({ ...r, dup: exists(r) }));
    const add = rows.filter((r) => !r.dup);
    box.querySelector(".pl-out").innerHTML = rows.length
      ? `<div class="pz-card"><div class="pz-list">${rows
          .map(
            (
              r,
            ) => `<div class="pz-row" style="opacity:${r.dup ? 0.45 : 1}"><span class="d">${esc(r.date.slice(2).replace(/-/g, "."))}</span><span class="t">${esc(r.name)}${ruleYear(r.type, r.date) !== Number(r.date.slice(0, 4)) ? ` · ${ruleYear(r.type, r.date)}년 귀속` : ""}${r.dup ? " · 이미 있음" : ""}${r.ok ? "" : " · ⚠️ 실지급액이 안 맞아요"}</span><span class="a">${won(r.net)}원</span>
            <span class="s">급여 ${won(r.earn)} · 세금 ${won(r.tax)} · 공제 ${won(r.ded)}${r.other ? ` · 기타소득 ${won(r.other)}` : ""}</span></div>`,
          )
          .join("")}</div></div>`
      : box.elements.t.value.trim()
        ? '<p class="hint">읽을 수 있는 줄이 없어요. 날짜(YYYY-MM-DD)와 금액 4~5개가 있는 목록인지 봐 주세요.</p>'
        : "";
    const btn = box.querySelector('[type="submit"]');
    btn.disabled = !add.length;
    btn.textContent = add.length ? `${add.length}장 넣기` : "넣기";
  };
  box.elements.t.addEventListener("input", draw);
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const add = rows.filter((r) => !r.dup);
    const btn = box.querySelector('[type="submit"]');
    btn.disabled = true;
    let done = 0;
    try {
      for (const r of add) {
        const item = (amt, label) => (amt ? [{ k: "xsum", label, amt }] : []);
        const data = {
          type: r.type,
          date: r.date,
          year: ruleYear(r.type, r.date),
          title: r.type === "custom" ? r.name : "",
          rate: "",
          memo: "회사 목록에서 합계만 가져옴",
          manual: [],
          earn: item(r.earn, "급여 합계"),
          tax: item(r.tax, "세금 합계"),
          ded: item(r.ded, "공제 합계"),
          ...(r.other ? { other: item(r.other, "기타소득 합계") } : {}),
        };
        await api("/pay", send("POST", { kind: "slip", data }));
        done++;
        btn.textContent = `넣는 중… ${done}/${add.length}`;
      }
      await load();
      render();
      closeSheet(sheet);
      toast(`명세서 ${done}장을 넣었어요.`);
    } catch (err) {
      await load().catch(() => {});
      render();
      toast(`${done}장 넣고 멈췄어요: ${err.message}`, { sticky: true, action: { label: "닫기", onClick: () => {} } });
      btn.disabled = false;
    }
  });
}

// ---------- 소득세 기준 ----------
function openTaxCfg() {
  const t = P.tax || {};
  const form = document.createElement("form");
  form.className = "pzf";
  const kids = (t.kids || []).join(", ");
  form.innerHTML = `<p class="hint">월급여 명세서의 소득세를 국세청 근로소득 간이세액표로 계산해요. 지방소득세는 그 10%예요.</p>
    <label class="field"><span>공제대상 가족 수 (본인·배우자 포함)</span><input name="family" inputmode="numeric" value="${esc(t.family || "")}" placeholder="예: 5"></label>
    <label class="field"><span>자녀 생년월 (쉼표로)</span><input name="kids" value="${esc(kids)}" placeholder="예: 2018-10, 2020-01"><small class="hint">그해 8~20세인 자녀 수를 해마다 알아서 세요. 지금(${todayStr().slice(0, 4)}년): <b data-kn>${kidsAt(todayStr(), t.kids)}명</b></small></label>
    <label class="field"><span>원천징수 비율</span><select name="pct">${[80, 100, 120].map((p) => `<option value="${p}"${(t.pct || 100) === p ? " selected" : ""}>${p}%</option>`).join("")}</select></label>
    <button type="submit" class="btn primary">저장</button>`;
  const sheet = openSheet({ title: "소득세 기준", body: form });
  const parseKids = () =>
    (form.elements.kids.value.match(/\d{4}\s*[-./년]\s*\d{1,2}/g) || []).map((s) => {
      const [y, m] = s.split(/\s*[-./년]\s*/);
      return `${y}-${String(m).padStart(2, "0")}`;
    });
  form.elements.kids.addEventListener(
    "input",
    () => (form.querySelector("[data-kn]").textContent = `${kidsAt(todayStr(), parseKids())}명`),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await api(
        "/pay/tax",
        send("PUT", { family: form.elements.family.value, kids: parseKids(), pct: form.elements.pct.value }),
      );
      P.tax = res.tax || P.tax;
      closeSheet(sheet);
      toast("저장했어요. 새 월급여 명세서부터 소득세를 계산해요.");
    } catch (err) {
      toast(err.message);
    }
  });
}

// ---------- 요율 ----------
function openRates(year) {
  const r = rateFor(year);
  const own = P.rates[String(year)];
  const F = [
    ["np", "국민연금 (%)", "원천징수 합계 ÷ 12 (상한까지) × 요율 · 7~12월은 작년, 1~6월은 재작년 소득"],
    [
      "np_cap",
      "국민연금 기준소득월액 상한 (원)",
      `비우면 법정 상한을 7월마다 자동으로 써요 (${year}년 7월부터 ${won(npCapAt(`${year}-07-01`))}원)`,
    ],
    ["hi", "건강보험 (%)", "고지 금액이 없을 때만: 작년 원천징수 합계 × 요율 ÷ 12"],
    ["hi_amt", "건강보험 고지 금액 (원/월)", "명세서의 건강보험 금액. 넣으면 식 대신 이 금액을 써요"],
    ["hi2_amt", "건강보험추가 고지 금액 (원/월)", "정산 추가분. 다 내면 비워요"],
    ["ltc", "노인장기요양보험 (%)", "건강보험료(추가분도 따로) × 요율"],
    ["ei", "고용보험 (%)", "(급여 합계 + 기타소득) × 요율"],
    ["pen", "개인연금 공제 (%)", "작년 월평균소득 × 요율 (회사도 같은 만큼 지원)"],
  ];
  const form = document.createElement("form");
  form.className = "pzf";
  form.innerHTML = `<p class="hint">${own ? `${year}년 요율이에요.` : `${year}년 요율이 아직 없어서 ${Object.keys(P.rates).length ? "이전 해" : "2026년 기본"} 값을 보여 줘요. 저장하면 ${year}년부터 이 값을 써요.`} 모든 금액은 1의 자리를 버려요.</p>
    ${F.map(([k, l, h]) => `<label class="field"><span>${l}</span><input name="${k}" inputmode="decimal" value="${r[k] == null ? "" : r[k]}"><small class="hint">${h}</small></label>`).join("")}
    <button type="submit" class="btn primary">${year}년 요율 저장</button>`;
  const sheet = openSheet({ title: `${year}년 공제 요율`, body: form });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = { year };
    for (const [k] of F) b[k] = form.elements[k].value.replace(/,/g, "").trim();
    try {
      const res = await api("/pay/rates", send("PUT", b));
      P.rates = res.rates || P.rates;
      closeSheet(sheet);
      toast("저장했어요.");
    } catch (err) {
      toast(err.message);
    }
  });
}

// ---------- 급여명세서 ----------
// 근거 모으기 (계약서·전월 근무·작년 원천징수·작년 명세서·직전 명세서)
// ---------- 성과인센티브 소득세: '지급대상기간이 있는 상여' 법정 계산 (소득세법 시행령 제194조) ----------
//   (이번 상여 + 그 기간의 월급여·다른 상여) ÷ 개월 수 → 간이세액 × 개월 수 − 그 기간에 이미 뗀 소득세
//   기간을 어떻게 잡는지 회사마다 달라서, 몇 가지 방식으로 지난 성과인센티브를 다시 계산해 실제와 가장 잘 맞는 방식을 골라요.
const PERF_WAYS = [
  { id: "annual", label: "연말정산 방식(귀속연도 1년 결정세액 − 이미 뗀 세금)" },
  { id: "year", label: "귀속연도 1~12월(월급여+다른 상여)", pick: (d, x, y) => slipYear(d.data, d.key) === y },
  {
    id: "yearReg",
    label: "귀속연도 1~12월(월급여만)",
    pick: (d, x, y) => slipYear(d.data, d.key) === y && d.data.type === "regular",
  },
  {
    id: "last12",
    label: "지급일 전 12개월(월급여+다른 상여)",
    pick: (d, x) => d.key < x && d.key >= `${Number(x.slice(0, 4)) - 1}${x.slice(4)}`,
  },
  {
    id: "last12Reg",
    label: "지급일 전 12개월(월급여만)",
    pick: (d, x) => d.key < x && d.key >= `${Number(x.slice(0, 4)) - 1}${x.slice(4)}` && d.data.type === "regular",
  },
  // 지급대상기간이 없는 상여로 볼 때: 지급한 해 1월 1일 ~ 지급일 (1월에 주면 1개월)
  {
    id: "ytd",
    label: "지급한 해 1월~지급일(월급여+다른 상여)",
    n: (x) => Number(x.slice(5, 7)),
    min: 1,
    pick: (d, x) => d.key < x && d.key.slice(0, 4) === x.slice(0, 4),
  },
  {
    id: "ytdReg",
    label: "지급한 해 1월~지급일(월급여만)",
    n: (x) => Number(x.slice(5, 7)),
    min: 1,
    pick: (d, x) => d.key < x && d.key.slice(0, 4) === x.slice(0, 4) && d.data.type === "regular",
  },
];
// 연말정산 방식: 귀속연도 1년 총급여(이번 성과인센티브 포함)로 결정세액을 다시 계산 − 그해 이미 뗀 소득세
//   공제는 명세서로 알 수 있는 것만: 근로소득공제, 기본공제(가족 수 × 150만), 국민연금·건강·장기요양·고용보험, 근로소득세액공제, 자녀세액공제, 표준세액공제(13만)
function annualTax(year, G, ins, family, kids) {
  const E = Math.min(
    20e6,
    G <= 5e6
      ? G * 0.7
      : G <= 15e6
        ? 3.5e6 + (G - 5e6) * 0.4
        : G <= 45e6
          ? 7.5e6 + (G - 15e6) * 0.15
          : G <= 100e6
            ? 12e6 + (G - 45e6) * 0.05
            : 14.75e6 + (G - 100e6) * 0.02,
  );
  const taxable = Math.max(0, G - E - 1.5e6 * family - ins);
  const t = yearTax(taxable);
  const lim =
    G <= 33e6
      ? 740000
      : G <= 70e6
        ? Math.max(660000, 740000 - (G - 33e6) * 0.008)
        : G <= 120e6
          ? Math.max(500000, 660000 - (G - 70e6) * 0.5)
          : Math.max(200000, 500000 - (G - 120e6) * 0.5);
  const work = Math.min(lim, t <= 1.3e6 ? t * 0.55 : 715000 + (t - 1.3e6) * 0.3);
  const kid = !kids
    ? 0
    : year >= 2025
      ? kids === 1
        ? 250000
        : 550000 + (kids - 2) * 400000
      : kids === 1
        ? 150000
        : 350000 + (kids - 2) * 300000;
  return Math.max(0, t - work - kid - 130000);
}
function perfTaxAnnual(date, year, bonus, cfg, exceptKey) {
  const list = docs("slip").filter(
    (d) =>
      d.key !== exceptKey &&
      d.key < (exceptKey || "9999") &&
      slipYear(d.data, d.key) === year &&
      d.data.type !== "perf",
  );
  const regN = list.filter((d) => d.data.type === "regular").length;
  if (regN < 6) return null;
  const S = list.reduce((a, d) => a + sum(d.data.earn || []), 0);
  const paid = list.reduce((a, d) => a + (Number(((d.data.tax || []).find((t) => t.k === "it") || {}).amt) || 0), 0);
  const ins = list.reduce(
    (a, d) =>
      a +
      (d.data.ded || [])
        .filter((x) => ["np", "hi", "ltc", "hi2", "ltc2", "ei"].includes(x.k))
        .reduce((b, x) => b + (Number(x.amt) || 0), 0),
    0,
  );
  const kids = kidsAt(`${year}-12-31`, cfg.kids);
  const due = annualTax(year, S + bonus, ins, cfg.family, kids);
  return { it: floor10(Math.max(0, due - paid)), regN, S, paid, ins };
}
function perfTaxBy(way, date, year, bonus, cfg, exceptKey) {
  if (way.id === "annual") return perfTaxAnnual(date, year, bonus, cfg, exceptKey);
  const list = docs("slip").filter((d) => d.key !== exceptKey && d.data.type !== "perf" && way.pick(d, date, year));
  const regN = list.filter((d) => d.data.type === "regular").length;
  const n = way.n ? way.n(date) : 12;
  if (regN < (way.min || 6)) return null; // 월급여 명세서가 너무 적으면 계산 안 해요
  const S = list.reduce((a, d) => a + sum(d.data.earn || []), 0);
  const paid = list.reduce((a, d) => a + (Number(((d.data.tax || []).find((t) => t.k === "it") || {}).amt) || 0), 0);
  const per = incomeTax(date, (S + bonus) / n, cfg, rateFor(Number(date.slice(0, 4))));
  if (per == null) return null;
  return { it: floor10(Math.max(0, per * n - paid)), regN, S, paid };
}
function perfTaxModel(date, year, cfg) {
  if (!cfg || !cfg.family) return null;
  const past = docs("slip")
    .filter((d) => d.data.type === "perf" && d.key < date)
    .map((d) => ({
      d,
      earn: sum(d.data.earn || []),
      it: Number(((d.data.tax || []).find((t) => t.k === "it") || {}).amt) || 0,
    }))
    .filter((x) => x.earn > 0 && x.it > 0);
  let best = null;
  const all = [];
  for (const w of PERF_WAYS) {
    const checks = past.map((x) => {
      const r = perfTaxBy(w, x.d.key, slipYear(x.d.data, x.d.key), x.earn, cfg, x.d.key);
      return r
        ? {
            key: x.d.key,
            real: x.it,
            calc: r.it,
            err: Math.abs(r.it - x.it) / x.it,
            S: r.S,
            paid: r.paid,
            n: w.n ? w.n(x.d.key) : 12,
            regN: r.regN,
          }
        : null;
    });
    if (past.length && checks.some((c) => !c)) continue;
    const worst = checks.length ? Math.max(...checks.map((c) => c.err)) : 1;
    all.push(
      `${w.label}: ${checks.map((c) => `${c.key.slice(2, 7)} 계산 ${won(c.calc)} (${c.n}개월·월급여 ${c.regN}장·합계 ${won(c.S)}·기납부 ${won(c.paid)})`).join(", ")}`,
    );
    if (!best || worst < best.worst) best = { w, checks, worst };
  }
  if (!best) return null;
  const ok = best.worst <= 0.03;
  const show = best.checks
    .map((c) => `${c.key.slice(0, 7)} 실제 ${won(c.real)} · 계산 ${won(c.calc)} (${(c.err * 100).toFixed(1)}%)`)
    .join(" / ");
  return {
    ok,
    calc: (bonus) => {
      const r = perfTaxBy(best.w, date, year, bonus, cfg, null);
      return r ? r.it : null;
    },
    note: `법정 계산 · ${best.w.label}${show ? ` · 지난 성과인센티브로 확인: ${show}` : ""}${ok ? "" : ` · 실제와 차이가 커서 추정이에요 · [방식별 계산] ${all.join(" | ")}`}`,
  };
}

async function slipContext(type, date) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const ctx = { rate: rateFor(y), contract: contractAt(date), notes: {} };
  // 건강보험 추가(정산)분은 작년 보험료를 다시 계산한 것이라 장기요양도 작년 요율로 매겨요
  ctx.ltc2Rate = rateFor(y - 1).ltc;
  // 직전 월급여 명세서: 건강보험추가가 같으면 장기요양추가도 그 명세서 값 그대로
  const prevSlip = docs("slip")
    .filter((x) => x.data.type === "regular" && x.key < date)
    .sort((a, b) => (a.key < b.key ? 1 : -1))[0];
  if (prevSlip) {
    const g = (k) => Number(((prevSlip.data.ded || []).find((x) => x.k === k) || {}).amt) || 0;
    if (g("hi2") && g("ltc2")) ctx.prevLtc2 = { hi2: g("hi2"), ltc2: g("ltc2"), date: prevSlip.key };
  }
  if (ctx.contract) {
    const c = ctx.contract;
    const n = `${c.title || `${c.from.slice(0, 4)}년 연봉계약서`} 기준`;
    for (const k of ["base", "fot", "conv", "bonus"]) ctx.notes[k] = n;
  }
  if (type === "target" || type === "perf") {
    const c = ctx.contract;
    ctx.payRate = "";
    if (!c) ctx.notes[type] = "이 날짜에 맞는 연봉계약서가 없어요";
    else if (type === "target")
      ctx.notes.target = `상여기초금액 ${won(bonusBase(c))}원 (기준급 × 1.2, 천원 올림) × 지급률`;
    else ctx.notes.perf = `(연봉 ${won(c.annual)} + 업무성과급 ${won(c.bonus)}) × 지급률`;
  }
  if (type === "regular") {
    const r = ctx.rate;
    const w = whtOf(y - 1);
    ctx.whtTotal = whtTotal(w);
    // 국민연금은 7월에 기준이 바뀌어요: 7~12월은 작년, 1~6월은 재작년 소득 · 상한도 7월부터 새 금액
    const npY = m >= 7 ? y - 1 : y - 2;
    ctx.npTotal = whtTotal(whtOf(npY));
    ctx.npCap = npCapAt(date);
    const cap = r.np_cap || ctx.npCap;
    ctx.notes.np = ctx.npTotal
      ? `${npY}년 원천징수 합계 ${won(ctx.npTotal)}원 ÷ 12${cap ? ` (상한 ${won(cap)}원)` : ""} × ${r.np}%`
      : cap
        ? `${npY}년 원천징수영수증이 없어요 · 상한이면 ${won(floor10((cap * r.np) / 100))}원`
        : `${npY}년 원천징수영수증을 넣으면 자동으로 계산해요`;
    ctx.notes.hi = r.hi_amt
      ? `${y}년 고지 금액 (⚙ 요율에서 바꿔요)${ctx.whtTotal ? ` · 식으로는 ${won(floor10((ctx.whtTotal * r.hi) / 100 / 12))}원` : ""}`
      : ctx.whtTotal
        ? `${y - 1}년 원천징수 합계 × ${r.hi}% ÷ 12`
        : `${y - 1}년 원천징수영수증이나 ⚙ 요율의 고지 금액을 넣으면 자동으로 채워요`;
    if (r.hi2_amt) ctx.notes.hi2 = `${y}년 정산 추가 고지 금액 (⚙ 요율, 끝나면 비워요)`;
    ctx.notes.ltc = `건강보험 × ${r.ltc}%`;
    ctx.notes.ltc2 = ctx.prevLtc2
      ? `건강보험추가가 ${won(ctx.prevLtc2.hi2)}원이면 ${ctx.prevLtc2.date.slice(5, 7) * 1}월 명세서 값 그대로, 아니면 × ${ctx.ltc2Rate}% (${y - 1}년 요율)`
      : `건강보험추가 × ${ctx.ltc2Rate}% (정산이라 ${y - 1}년 요율)`;
    // 개인연금: 작년 명세서 (급여 합계 − 성과인센티브 − 비과세) ÷ 12 × 3%
    const last = slipsOfYear(y - 1);
    const regN = last.filter((d) => d.data.type === "regular").length;
    if (regN >= 12) {
      // 작년 귀속 명세서가 다 있으면 그걸로 (회사 계산과 같아요: 급여 계 − 성과인센티브)
      const all = last.reduce((a, d) => a + slipTotals(d.data).earn, 0);
      const perf = last.filter((d) => d.data.type === "perf").reduce((a, d) => a + slipTotals(d.data).earn, 0);
      ctx.penBase = Math.max(0, all - perf);
      ctx.notes.pen = `(${y - 1}년 급여 ${won(all)} − 성과인센티브 ${won(perf)}) ÷ 12 × ${ctx.rate.pen}%`;
    } else if (w && whtTotal(w)) {
      // 원천징수 합계(⑯계)는 이미 비과세를 뺀 금액이라 비과세는 다시 빼지 않아요
      const perf = Number(w.perf_paid) || 0;
      const other = Number(w.other_inc) || 0;
      ctx.penBase = Math.max(0, whtTotal(w) - perf - other);
      ctx.notes.pen = `(${y - 1}년 원천징수 합계 ${won(whtTotal(w))} − 성과인센티브 ${won(perf)} − 기타소득 ${won(other)}) ÷ 12 × ${ctx.rate.pen}%`;
    } else
      ctx.notes.pen = `${y - 1}년 원천징수영수증(또는 월급여 명세서 12장)이 있으면 자동 계산해요. 그 전엔 직접 넣어요`;
    // 개인연금은 1년 동안 같은 금액이라, 올해 앞선 월급여 명세서에 있으면 그 금액을 그대로 써요
    const samePen = docs("slip")
      .filter((x) => x.data.type === "regular" && x.key.slice(0, 4) === String(y) && x.key < date)
      .sort((a, b) => (a.key < b.key ? 1 : -1))
      .map((x) => ({ key: x.key, amt: Number(((x.data.ded || []).find((t) => t.k === "pen") || {}).amt) || 0 }))
      .find((x) => x.amt > 0);
    if (samePen) {
      ctx.penFixed = samePen.amt;
      ctx.notes.pen = `${Number(samePen.key.slice(5, 7))}월 명세서와 같은 금액 (개인연금은 1년 동안 같아요)${ctx.penBase ? ` · 식으로는 ${won(Math.round(((ctx.penBase / 12) * ctx.rate.pen) / 100 / 10) * 10)}원` : ""}`;
    }
    ctx.notes.pen_co = "개인연금과 같은 금액 (고용보험 계산에 들어가요)";
    // 전월 근무
    const pm = m === 1 ? 12 : m - 1;
    const py = m === 1 ? y - 1 : y;
    try {
      ctx.work = await workPay(py, pm);
    } catch {
      ctx.work = null;
    }
    const wn = ctx.work ? ctx.work.note : `${pm}월 근무 기록이 없어요`;
    ctx.notes.ot = ctx.notes.hol = ctx.notes.night = wn;
  }
  ctx.notes.lt = "소득세 × 10%";
  ctx.notes.ei = `(급여 합계${type === "regular" ? " + 기타소득" : ""}) × ${ctx.rate.ei}%`;
  if (type === "regular" && P.tax && P.tax.family) {
    ctx.taxCfg = P.tax;
    ctx.taxCal = taxCalib(P.tax);
    const n = kidsAt(date, P.tax.kids);
    ctx.notes.it = `간이세액표 · 가족 ${P.tax.family}명${n ? ` · 8~20세 자녀 ${n}명` : ""} · ${P.tax.pct || 100}%${ctx.taxCal ? ` · ${Number(ctx.taxCal.date.slice(5, 7))}월 명세서로 보정` : ""} (월급여 합계 기준)`;
  } else if (type !== "regular") {
    // 상여(목표·성과인센티브, 연차수당 등) 소득세: 같은 종류의 지난 명세서에서 실제로 떼인 비율을 그대로 써요.
    // 삼성전자는 목표인센티브·연차수당 등에 20%(10원 미만 버림)를 떼요(2024~2026 명세서 확인). 성과인센티브는 금액에 따라 달라서 '추정'이에요.
    const prev = docs("slip")
      .filter((x) => x.data.type === type && x.key < date && type !== "custom")
      .sort((a, b) => (a.key < b.key ? 1 : -1))
      .find(
        (x) =>
          (x.data.tax || []).some((t) => t.k === "it" && Number(t.amt) > 0) &&
          (x.data.earn || []).some((e) => Number(e.amt) > 0),
      );
    let r = null;
    let why = "";
    if (prev) {
      const earn = (prev.data.earn || []).reduce((a2, e) => a2 + (Number(e.amt) || 0), 0);
      const it = Number((prev.data.tax || []).find((t) => t.k === "it").amt) || 0;
      r = it / earn;
      if (Math.abs(r - 0.2) < 0.0015) r = 0.2; // 10원 버림 때문에 생기는 작은 차이는 20%로
      r = Math.round(r * 10000) / 10000;
      why = `${prev.key.slice(0, 4)}년 ${Number(prev.key.slice(5, 7))}월 ${(TYPES[type] || {}).label || ""} 명세서 비율 ${(r * 100).toFixed(r === 0.2 ? 0 : 2)}%`;
    } else if (type !== "perf" && type !== "custom") {
      r = 0.2;
      why = "상여 기본 20%";
    }
    const pm = type === "perf" && P.tax && P.tax.family ? perfTaxModel(date, ruleYear("perf", date), P.tax) : null;
    if (pm) {
      ctx.perfTax = pm;
      ctx.notes.it = pm.note;
    } else if (type === "perf")
      ctx.notes.it =
        P.tax && P.tax.family
          ? "명세서 보고 직접 넣어요 (월급여 명세서가 6개월 넘게 있어야 계산해요)"
          : "⚙ 소득세 기준(가족 수·자녀)을 넣으면 법정 방식으로 계산해요. 지금은 직접 넣어요";
    else if (r != null && r > 0 && r < 0.6) {
      ctx.bonusRate = r;
      ctx.notes.it = `급여 합계 × ${(r * 100).toFixed(r === 0.2 ? 0 : 2)}% (10원 미만 버림) · ${why}${type === "perf" ? " · 금액이 다르면 실제와 달라질 수 있어요(추정)" : ""}`;
    } else ctx.notes.it = "명세서 보고 직접 넣어요";
  } else ctx.notes.it = "⚙ 소득세 기준(가족 수·자녀)을 넣으면 간이세액표로 계산해요. 지금은 직접 넣어요";
  return ctx;
}

// 지급일이 주말·공휴일이면 그 전 근무일 (예: 2025년 9월 21일 일요일 → 9월 19일 금요일)
export async function payday(date) {
  let d = date;
  for (let i = 0; i < 10; i++) {
    const y = Number(d.slice(0, 4));
    let hol = new Map();
    try {
      hol = (await holidaysForYear(y)).map;
    } catch {
      /* 공휴일 없이 주말만 */
    }
    const w = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (w !== 0 && w !== 6 && !hol.has(d)) return d;
    d = addDaysStr(d, -1);
  }
  return date;
}
// 목표인센티브: 상반기 7월 8일 · 하반기 12월 24일, 성과인센티브: 1월 31일, 업무성과급: 3월 21일 (오늘 이후 가장 가까운 날)
function defaultDate(type) {
  const today = todayStr();
  const y = Number(today.slice(0, 4));
  const md = type === "target" ? ["07-08", "12-24"] : type === "perf" ? ["01-31"] : type === "bonus" ? ["03-21"] : null;
  if (!md) return today;
  const cands = [y - 1, y, y + 1].flatMap((yy) => md.map((x) => `${yy}-${x}`)).sort();
  const have = new Set(
    docs("slip")
      .filter((d) => d.data.type === type)
      .map((d) => d.key.slice(0, 7)),
  );
  return cands.find((d) => d >= addDaysStr(today, -20) && !have.has(d.slice(0, 7))) || today;
}
const addDaysStr = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
function nextRegularDate() {
  const today = todayStr();
  const have = new Set(
    docs("slip")
      .filter((d) => d.data.type === "regular")
      .map((d) => d.key.slice(0, 7)),
  );
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  if (Number(today.slice(8, 10)) < 21) m--;
  if (m < 1) {
    m = 12;
    y--;
  }
  for (let i = 0; i < 3 && have.has(`${y}-${pad2(m)}`); i++) {
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return `${y}-${pad2(m)}-21`;
}

async function openSlip(doc, newType) {
  const type = doc ? doc.data.type : newType;
  const T = TYPES[type] || TYPES.custom;
  const d0 = doc
    ? JSON.parse(JSON.stringify(doc.data))
    : { type, date: type === "regular" ? nextRegularDate() : defaultDate(type), title: "", rate: "" };
  if (!doc && type !== "custom" && type !== "special" && type !== "leave") d0.date = await payday(d0.date);
  // 항목 목록: 정해진 항목 + 직접 추가한 항목
  const secs = { earn: [...T.earn], tax: [...TAX], ded: [...T.ded], other: [...(T.other || [])] };
  const labels = { ...L };
  const vals = {};
  const manual = new Set(doc ? d0.manual || [] : []);
  const custom = new Set();
  if (doc)
    for (const s of Object.keys(secs))
      for (const it of d0[s] || []) {
        if (!secs[s].includes(it.k)) {
          secs[s].push(it.k);
          if (!L[it.k] || it.k.startsWith("x")) custom.add(it.k);
        }
        labels[it.k] = it.label || labels[it.k];
        vals[it.k] = Number(it.amt) || 0;
      }
  if (type === "custom" && d0.title) labels.custom = d0.title;

  const form = document.createElement("form");
  form.className = "pzf";
  form.innerHTML = '<p class="hint">근거를 모으는 중…</p>';
  const sheet = openSheet({ title: doc ? slipTitle(d0) : `새 ${T.label} 명세서`, body: form, className: "sheet-wide" });
  moneyInput(form);
  let ctx = await slipContext(type, d0.date);

  // 새 명세서: 직전 월급여 명세서에서 매달 같은 항목을 옮겨 와요
  if (!doc && type === "regular") {
    const prev = docs("slip")
      .filter((x) => x.data.type === "regular" && x.key < d0.date)
      .sort((a, b) => (a.key < b.key ? 1 : -1))[0];
    if (prev)
      for (const s of ["tax", "ded"])
        for (const it of prev.data[s] || []) {
          if (CARRY.includes(it.k)) vals[it.k] = Number(it.amt) || 0;
          if (it.k === "pen" && !ctx.penBase && !ctx.penFixed) vals.pen = Number(it.amt) || 0;
        }
  }
  if (doc && T.rate) ctx.payRate = d0.rate;
  const AUTO = new Set([
    "base",
    "fot",
    "conv",
    "ot",
    "hol",
    "night",
    "bonus",
    "target",
    "perf",
    "np",
    "hi",
    "hi2",
    "ltc",
    "ltc2",
    "pen",
    "pen_co",
    "lt",
    "ei",
    ...(ctx.taxCfg || ctx.bonusRate || ctx.perfTax ? ["it"] : []),
  ]);
  const isAuto = (k) =>
    AUTO.has(k) && !manual.has(k) && (k in autoValues(type, vals, ctx) || k === "lt" || k === "ei" || k === "it");
  // 저장된 명세서는 연 그대로 보여 줘요: 근거(근무·계약서)는 '자동값 다시'를 눌러야, 지방소득세·고용보험은 값을 고칠 때 다시 계산해요
  let autoLive = !doc;
  let chainLive = !doc;
  const compute = () => {
    if (!chainLive) return;
    const av = autoLive ? autoValues(type, vals, ctx) : {};
    for (const [k, v] of Object.entries(av))
      if (!manual.has(k) && (secs.earn.includes(k) || secs.ded.includes(k) || secs.other.includes(k))) vals[k] = v;
    // 장기요양(건강보험 따라)·개인연금 회사분(개인연금 따라)은 지금 칸 값을 보고 다시
    if (!manual.has("ltc") && secs.ded.includes("ltc") && vals.hi) vals.ltc = floor10((vals.hi * ctx.rate.ltc) / 100);
    if (!manual.has("ltc2") && secs.ded.includes("ltc2") && vals.hi2) vals.ltc2 = ltc2Of(vals.hi2, ctx);
    if (!manual.has("pen_co") && secs.other.includes("pen_co")) vals.pen_co = Number(vals.pen) || 0;
    if (ctx.taxCfg && !manual.has("it")) {
      const t = incomeTax(
        d0.date,
        secs.earn.reduce((a, k) => a + (Number(vals[k]) || 0), 0),
        ctx.taxCfg,
        ctx.rate,
        ctx.taxCal,
      );
      if (t != null) vals.it = t;
    }
    if (ctx.bonusRate && !manual.has("it"))
      vals.it = floor10(secs.earn.reduce((a, k) => a + (Number(vals[k]) || 0), 0) * ctx.bonusRate);
    if (ctx.perfTax && !manual.has("it")) {
      const t = ctx.perfTax.calc(secs.earn.reduce((a, k) => a + (Number(vals[k]) || 0), 0));
      if (t != null) vals.it = t;
    }
    const ch = chainValues(vals, secs.earn, secs.other, ctx.rate);
    if (!manual.has("lt")) vals.lt = ch.lt;
    if (!manual.has("ei") && secs.ded.includes("ei")) vals.ei = ch.ei;
  };

  const SEC = [
    ["earn", "급여 내역", "급여 합계"],
    ["tax", "세금 내역", "세금 합계"],
    ["ded", "공제 내역", "공제 합계"],
    ...(type === "regular" ? [["other", "기타소득 (지급 안 됨 · 고용보험 계산용)", "기타소득 합계"]] : []),
  ];
  const itemHtml = (k) => {
    const cu = custom.has(k);
    const tag = AUTO.has(k) ? (isAuto(k) ? '<i class="tag">자동</i>' : '<i class="tag man">직접</i>') : "";
    const note = ctx.notes[k] && !cu ? `<small>${esc(ctx.notes[k])}</small>` : "";
    return `<div class="it" data-k="${k}">${cu ? `<span><input class="lbl" data-lbl="${k}" maxlength="30" value="${esc(labels[k] || "")}" placeholder="항목 이름"><button type="button" class="x" data-rm="${k}" aria-label="항목 빼기">✕</button></span>` : `<span>${esc(labels[k])}${tag}</span>`}
      <input class="money" data-v="${k}" data-neg="1" inputmode="numeric" placeholder="0" value="${mv(vals[k])}">${note}</div>`;
  };
  const build = () => {
    compute();
    form.innerHTML = `
      <div class="grid2"><label class="field"><span>지급일</span><input name="date" type="date" value="${esc(d0.date)}" required></label>
        ${T.rate ? `<label class="field"><span>지급률 (%)</span><input name="rate" inputmode="decimal" value="${esc(d0.rate ?? "")}" placeholder="예: 150"></label>` : T.named ? `<label class="field"><span>명세서 이름</span><input name="title" maxlength="30" value="${esc(d0.title || "")}" placeholder="예: 창립기념 격려금"></label>` : "<span></span>"}</div>
      <label class="field"><span>귀속연도 <small style="font-weight:500;color:var(--ink-3)">이 해 소득으로 잡혀요</small></span><select name="year">${[
        0, -1,
      ]
        .map((o) => Number(d0.date.slice(0, 4)) + o)
        .concat(
          d0.year && ![0, -1].map((o) => Number(d0.date.slice(0, 4)) + o).includes(Number(d0.year))
            ? [Number(d0.year)]
            : [],
        )
        .map(
          (yy) =>
            `<option value="${yy}"${yy === (d0.year ? Number(d0.year) : ruleYear(type, d0.date)) ? " selected" : ""}>${yy}년 귀속${yy !== Number(d0.date.slice(0, 4)) ? " (전년도)" : ""}</option>`,
        )
        .join("")}</select></label>
      ${type === "regular" ? `<p class="calc" data-hours>${esc(hoursText())}</p>` : ""}
      ${SEC.map(
        ([s, title, tot]) => `<fieldset data-sec="${s}"><legend>${title}</legend>${secs[s].map(itemHtml).join("")}
          <div class="tot"><span>${tot}</span><span data-tot="${s}"></span></div>
          <button type="button" class="btn sm ghost add" data-add="${s}">+ 항목 추가</button></fieldset>`,
      ).join("")}
      <div class="net"><span>실지급액 <small style="font-weight:500;color:var(--ink-3)">급여 − 세금 − 공제</small></span><b data-net></b></div>
      <label class="field"><span>메모</span><input name="memo" maxlength="200" value="${esc(d0.memo || "")}"></label>
      <div class="btn-row">${doc ? '<button type="button" class="btn danger" data-act="del">삭제</button>' : ""}<button type="button" class="btn" data-act="reauto">자동값 다시</button><button type="submit" class="btn primary">저장</button></div>`;
    totals();
  };
  // 근로시간 수 (임금명세서에 적는 연장·휴일·야간 시간): 새로 계산하면 전월 근무에서, 아니면 저장된 값
  let hours = doc ? d0.hours || null : null;
  const hoursText = () => {
    const h = autoLive && ctx.work ? ctx.work.hours : hours;
    if (!h) return "⏱ 근로시간: 전월 근무 기록이 없어요";
    return `⏱ ${h.m}월 근로시간 · 평일 연장 ${h.ot}h · 휴일 ${h.hol}h${h.holEx ? ` (8시간 넘은 ${h.holEx}h)` : ""} · 야간 ${h.night}h`;
  };
  const totals = () => {
    const t = {};
    for (const [s] of SEC) {
      t[s] = secs[s].reduce((a, k) => a + (Number(vals[k]) || 0), 0);
      const e = form.querySelector(`[data-tot="${s}"]`);
      if (e) e.textContent = `${won(t[s])}원`;
    }
    const n = form.querySelector("[data-net]");
    if (n) n.textContent = `${won(t.earn - t.tax - t.ded)}원`;
  };
  // 자동 칸 값만 새로 써요 (지금 쓰고 있는 칸은 건드리지 않아요)
  const paint = () => {
    for (const i of form.querySelectorAll("[data-v]"))
      if (i !== document.activeElement) i.value = mv(vals[i.dataset.v]);
    for (const row of form.querySelectorAll(".it[data-k]")) {
      const k = row.dataset.k;
      const tag = row.querySelector(".tag");
      if (tag) {
        const a = isAuto(k);
        tag.className = `tag${a ? "" : " man"}`;
        tag.textContent = a ? "자동" : "직접";
      }
    }
    totals();
  };
  build();

  form.addEventListener("input", (e) => {
    const i = e.target;
    if (i.dataset.v) {
      const k = i.dataset.v;
      vals[k] = num(i.value);
      if (AUTO.has(k)) manual.add(k);
      chainLive = true;
      compute();
      paint();
    } else if (i.dataset.lbl) labels[i.dataset.lbl] = i.value;
    else if (i.name === "rate") {
      d0.rate = i.value;
      ctx.payRate = i.value;
      if (!doc || autoLive) {
        autoLive = chainLive = true;
        compute();
        paint();
      }
    } else if (i.name === "title") d0.title = i.value;
    else if (i.name === "memo") d0.memo = i.value;
  });
  form.addEventListener("change", async (e) => {
    if (e.target.name === "year") return (d0.year = Number(e.target.value));
    if (e.target.name !== "date" || !e.target.value) return;
    d0.date = e.target.value;
    if (!doc) autoLive = chainLive = true;
    ctx = await slipContext(type, d0.date); // 날짜가 바뀌면 근거(계약서·전월 근무)도 다시
    build();
  });
  form.addEventListener("click", async (e) => {
    const t = e.target;
    const add = t.closest("[data-add]");
    if (add) {
      const k = `x${Date.now().toString(36)}`;
      custom.add(k);
      labels[k] = "";
      vals[k] = 0;
      secs[add.dataset.add].push(k);
      build();
      const inp = form.querySelector(`[data-lbl="${k}"]`);
      if (inp) inp.focus();
      return;
    }
    const rm = t.closest("[data-rm]");
    if (rm) {
      const k = rm.dataset.rm;
      for (const s of Object.keys(secs)) secs[s] = secs[s].filter((x) => x !== k);
      delete vals[k];
      custom.delete(k);
      build();
      return;
    }
    if (t.closest('[data-act="reauto"]')) {
      manual.clear();
      autoLive = chainLive = true;
      build();
      return toast("자동 칸을 다시 계산했어요.");
    }
    if (t.closest('[data-act="del"]')) {
      if (await delDoc(doc, "명세서")) closeSheet(sheet);
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d0.date || "")) return toast("지급일을 확인해 주세요.");
    if (type === "regular" && autoLive && ctx.work) hours = ctx.work.hours;
    const out = {
      type,
      date: d0.date,
      year: d0.year ? Number(d0.year) : ruleYear(type, d0.date),
      ...(type === "regular" && hours ? { hours } : {}),
      title: type === "custom" ? (d0.title || "").trim() : "",
      rate: T.rate ? String(d0.rate || "").trim() : "",
      memo: (d0.memo || "").trim(),
      manual: [...manual],
    };
    for (const s of Object.keys(secs))
      out[s] = secs[s]
        .filter((k) => !custom.has(k) || (labels[k] || "").trim() || vals[k])
        .map((k) => ({
          k,
          label: custom.has(k)
            ? (labels[k] || "").trim() || "기타"
            : k === "custom"
              ? out.title || L.custom
              : labels[k],
          amt: Number(vals[k]) || 0,
        }));
    try {
      await saveDoc(doc, "slip", out);
      closeSheet(sheet);
      P.year = slipYear(out);
      render();
      toast("저장했어요.");
    } catch (err) {
      toast(err.message);
    }
  });
}
