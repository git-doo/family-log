// med.js — 조각 3 (읽기용으로 편 사본. 원본: server/med.js)
// 이 조각의 이름들: openMedForm, STAT_CSS, C_PAY, C_NON, openMedStats



function openMedForm(c, files = [], opts = {}) {
  let done;
  const result = new Promise((r) => (done = r));
  let outcome = "stop";
  const q = opts.queue || null;
  const isNew = !c;
  const edit = can("edit");
  const st = {
    id: uid(),
    who: "",
    patient: "",
    date_from: "",
    date_to: "",
    paid_date: "",
    dept: "",
    hospital: "",
    biz_no: "",
    visit: "외래",
    memo: "",
    docs: [],
    co_date: "",
    co_received: 0,
    co_skip: 0,
    ins_company: "",
    ins_date: "",
    ins_received: 0,
    ins_skip: 0,
    ...(c || {}),
  };
  st.docs = (st.docs || []).map((d) => ({ ...d }));
  const fresh = []; // 새 사진: { key, file, url, type, parsed, busy }
  const touched = new Set(); // 손으로 고친 칸은 자동 입력이 덮어쓰지 않아요
  const insList = [...new Set(claims.map((x) => x.ins_company).filter(Boolean))];
  const sheet = openSheet({
    title: isNew ? "새로운 의료비" : "의료비",
    className: "sheet-tall",
    onClose: () => {
      fresh.forEach((x) => URL.revokeObjectURL(x.url));
      done(outcome);
    },
    body: `<form class="mf" novalidate>
      ${queueBar(q)}
      <h3>📎 서류 사진</h3>
      <div class="docs"></div>
      <p class="ocr" aria-live="polite"></p>
      ${store.me && store.me.admin ? '<button type="button" class="md-chip" data-act="raw" hidden style="margin:-4px 0 8px">🔍 읽은 글자 복사 (잘못 읽을 때 보내 주세요)</button>' : ""}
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
        <div class="grid2">${MONEY_FIELDS.slice(0, 2)
          .map(
            ([k, l]) =>
              `<label class="field"><span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></label>`,
          )
          .join("")}</div>
        <label class="field"><span>전액본인부담 <small style="color:var(--ink-3)">(있을 때만)</small></span><input name="pay_full" class="money" inputmode="numeric" placeholder="0"></label>
      </div>
      <div class="box np"><b style="font-size:13px">비급여</b>
        <label class="field"><span>비급여 합계</span><input name="nonpay" class="money" inputmode="numeric" placeholder="0"></label>
        <span class="hint">그중 회사 지원 항목 (있을 때만)</span>
        <div class="grid4">${NP_ITEMS.map(([k, l]) => `<label class="field"><span>${l}</span><input name="${k}" class="money" inputmode="numeric" placeholder="0"></label>`).join("")}</div>
        <p class="hint np-warn" style="color:var(--warn)"></p>
      </div>
      <div class="box"><label class="field"><span>감면·할인 받은 금액 <small style="color:var(--ink-3)">(영수증의 기타감액·감면액 등, 있을 때만)</small></span><input name="discount" class="money" inputmode="numeric" placeholder="0"></label></div>
      <div class="tot"><div><span>진료비 총액</span><b class="t-total">0</b></div><div><span>환자부담금</span><b class="t-patient">0</b></div><div class="t-paidbox" style="display:none;grid-column:1/-1"><span>실제 낸 돈 (환자부담금 − 감면)</span><b class="t-paid">0</b></div></div>
      <p class="hint t-receipt"></p>
      <div class="co-part"${feat("samsung") ? "" : " hidden"}>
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
      <label class="field"><span>보험사</span><input name="ins_company" maxlength="40" list="ins-list" placeholder="예: 삼성화재"><datalist id="ins-list">${insList.map((x) => `<option value="${esc(x)}">`).join("")}</datalist></label>
      <div class="grid2">
        <label class="field"><span>청구한 날</span><input name="ins_date" type="date"></label>
        <label class="field"><span>받은 금액</span><input name="ins_received" class="money" inputmode="numeric" placeholder="0"></label>
      </div>
      <label class="ck"><input type="checkbox" name="ins_skip"> 실비 청구하지 않아요</label>
      <label class="field"><span>메모</span><textarea name="memo" rows="2" maxlength="2000"></textarea></label>
      ${edit ? `<div class="row-act">${isNew ? "" : '<button type="button" class="btn danger" data-act="del">삭제</button>'}<button type="button" class="btn primary" data-act="save">${saveLabel(q)}</button></div>` : ""}
    </form>`,
  });
  const f = sheet.body.querySelector("form");
  f.addEventListener("submit", (e) => e.preventDefault());
  const el = (k) => f.querySelector(`[name="${k}"]`);
  const setField = (k, v, auto = false) => {
    const i = el(k);
    if (!i) return;
    if (i.type === "checkbox") i.checked = !!v;
    else i.value = i.classList.contains("money") ? moneyVal(v) : v || "";
    i.classList.toggle("auto", auto);
  };
  for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS]) setField(k, st[k]);
  setField("discount", st.discount);
  for (const k of [
    ...TEXT_FIELDS,
    "co_date",
    "co_received",
    "co_got",
    "co_skip",
    "ins_company",
    "ins_date",
    "ins_received",
    "ins_skip",
    "memo",
  ])
    setField(k, st[k]);
  bindMoney(f);

  // 수진자: 가족 칩 + 이름
  const drawWho = () => {
    $(".who-pick", f).innerHTML = store.members
      .map(
        (m) =>
          `<button type="button" class="chip" data-who="${esc(m.id)}" style="--c:${esc(m.color)}" aria-pressed="${st.who === m.id}"><span class="dot"></span>${esc(m.emoji || "")} ${esc(m.name)}</button>`,
      )
      .join("");
  };
  const matchWho = (name) => {
    const n = String(name || "").replace(/\s/g, "");
    if (!n) return "";
    const m = store.members.find(
      (x) => n === x.name || (n.length >= 2 && n.endsWith(x.name)) || (x.name.length >= 2 && n.includes(x.name)),
    );
    return m ? m.id : "";
  };
  drawWho();
  const drawVisit = () =>
    $$("[data-visit]", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.visit === st.visit)));
  drawVisit();

  const read = () => {
    const o = { ...st };
    for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS]) o[k] = toNum(el(k).value);
    o.discount = toNum(el("discount").value);
    for (const k of TEXT_FIELDS) o[k] = el(k).value.trim();
    o.co_date = el("co_date").value;
    o.co_received = toNum(el("co_received").value);
    o.co_got = el("co_got").value;
    o.co_ledger = st.co_ledger || "";
    o.co_skip = el("co_skip").checked ? 1 : 0;
    o.ins_company = el("ins_company").value.trim();
    o.ins_date = el("ins_date").value;
    o.ins_received = toNum(el("ins_received").value);
    o.ins_skip = el("ins_skip").checked ? 1 : 0;
    o.memo = el("memo").value;
    return o;
  };
  const calc = () => {
    const o = read();
    const t = medTotals(o);
    $(".t-total", f).textContent = `${won(t.total)}원`;
    $(".t-patient", f).textContent = `${won(t.patient)}원`;
    $(".t-paidbox", f).style.display = t.discount ? "grid" : "none";
    $(".t-paid", f).textContent = `${won(t.paid)}원`;
    const rc = [];
    if (o.receipt_total && o.receipt_total !== t.total) rc.push(`진료비 총액 ${won(o.receipt_total)}원`);
    if (o.receipt_patient && o.receipt_patient !== t.patient) rc.push(`환자부담 총액 ${won(o.receipt_patient)}원`);
    $(".t-receipt", f).textContent = rc.length
      ? `영수증에 적힌 금액: ${rc.join(", ")} — 다르면 위 칸을 확인해 주세요.`
      : "";
    $(".np-warn", f).textContent =
      t.special > o.nonpay && o.nonpay ? "CT·MRI·초음파·식대를 더한 값이 비급여 합계보다 커요." : "";
    const kind = patientKind(o);
    const cs = companySupport(o, kind);
    const parts = [["본인부담금", o.pay_self], ...NP_ITEMS.map(([k, l]) => [l, o[k]])].filter(([, v]) => v > 0);
    const who =
      kind === "self" ? "본인(직원)" : kind === "family" ? `가족(${esc(memberById(o.who).name)})` : "가족이 아님";
    const box = $(".elig", f);
    box.className = `elig ${cs.ok ? "ok" : "no"}`;
    box.innerHTML =
      kind === "none"
        ? `수진자를 가족 중에서 고르면 회사 지원 금액을 계산해요.`
        : `${cs.ok ? "✅ <b>회사 지원 가능</b>" : "⛔ <b>회사 지원 대상 아님</b>"} · ${who}<br>
          대상 금액 ${parts.length ? parts.map(([l, v]) => `${l} ${won(v)}`).join(" + ") : "0"}${o.discount ? ` − 감면 ${won(o.discount)}` : ""} = <b>${won(cs.base)}원</b><br>
          ${kind === "family" ? `가족은 1건에 ${won(FAMILY_FLOOR)}원을 넘는 부분만 → ` : ""}지원 ${won(cs.gross)}원 − 소득세 ${Math.round(CO_TAX * 100)}% ${won(cs.tax)}원<br>
          받을 돈(세후) <b>${won(cs.support)}원</b>`;
  };
  calc();

  // 서류 사진 줄
  const docsBox = $(".docs", f);
  const typeSel = (key, type) =>
    `<select data-type="${esc(key)}" aria-label="서류 종류" ${edit ? "" : "disabled"}>${DOC_TYPES.map((t) => `<option ${t === type ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  const drawDocs = () => {
    docsBox.innerHTML =
      st.docs
        .map(
          (d) =>
            `<div class="doc"><button type="button" class="ph" data-view="${esc(d.id)}"><img src="${mediaUrl(d.thumb || d.id)}" alt="" loading="lazy">${edit ? `<span class="x" data-rm="${esc(d.id)}" aria-label="빼기">✕</span>` : ""}</button>${typeSel(d.id, d.type)}</div>`,
        )
        .join("") +
      fresh
        .map(
          (x) =>
            `<div class="doc"><button type="button" class="ph" data-view="${esc(x.key)}"><img src="${esc(x.url)}" alt="">${x.busy ? `<span class="busy">${esc(x.busy)}</span>` : ""}${edit ? `<span class="x" data-rm="${esc(x.key)}" aria-label="빼기">✕</span>` : ""}</button>${typeSel(x.key, x.type)}</div>`,
        )
        .join("") +
      (edit
        ? '<div class="doc add"><button type="button" class="ph" data-act="add">+ 사진<br>더하기</button></div>'
        : "");
  };
  drawDocs();
  const ocrLine = $(".ocr", f);
  const rawBtn = $('[data-act="raw"]', f);
  if (rawBtn)
    rawBtn.addEventListener("click", async () => {
      // 사진에서 읽은 글자와 위치(숫자만) — 앱이 잘못 읽을 때 원인을 찾는 데 써요
      const raws = fresh
        .filter((x) => x.raw)
        .map((x) => ({
          type: x.type,
          text: x.raw.text,
          words: (x.raw.words || []).map((w) => [
            w[0],
            Math.round(w[1]),
            Math.round(w[2]),
            Math.round(w[3]),
            Math.round(w[4]),
          ]),
        }));
      const s = JSON.stringify(raws);
      try {
        await navigator.clipboard.writeText(s);
        toast(`읽은 글자를 복사했어요 (${Math.round(s.length / 1000)}KB). 대화창에 붙여넣어 보내 주세요.`, {
          ms: 4000,
        });
      } catch {
        const ta = document.createElement("textarea");
        ta.value = s;
        ta.style.cssText = "width:100%;height:50vh;font-size:11px";
        openSheet({ title: "읽은 글자", body: ta });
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
      if (v === undefined || v === null || v === "" || touched.has(k)) return;
      setField(k, v, !!v);
      if (v) n++;
    };
    for (const k of TEXT_FIELDS) put(k, m[k]);
    for (const [k] of [...MONEY_FIELDS, ...NP_ITEMS])
      put(k, m[k] || (results.some((r) => isReceipt(r.type)) ? 0 : undefined));
    if (m.discount) put("discount", m.discount);
    if (m.visit && !touched.has("visit")) {
      st.visit = m.visit;
      drawVisit();
    }
    st.receipt_total = m.receipt_total || 0;
    st.receipt_patient = m.receipt_patient || 0;
    if (!touched.has("who") && !st.who) {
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
      x.busy = "읽는 중…";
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
      x.busy = "";
      drawDocs();
      applyParsed();
    }
    const kinds = list.filter((x) => x.parsed).map((x) => x.type);
    if (kinds.length)
      ocrLine.textContent = `${kinds.join(", ")} — 보라색 칸은 사진에서 읽어 채웠어요. 꼭 확인해 주세요.${failed ? ` (${failed}장 실패)` : ""}${list.some((x) => x.via === "device") ? " (휴대폰 안에서 읽음)" : ""}`;
  };
  const addFiles = (fs) => {
    // 새 사진을 올리면 그 사진이 기준이에요: 전에 손으로 고친 칸도 다시 사진 값으로 채워요
    touched.clear();
    const list = fs.map((file) => ({
      key: uid(),
      file,
      url: URL.createObjectURL(file),
      type: "기타",
      parsed: null,
      busy: "대기",
    }));
    fresh.push(...list);
    drawDocs();
    analyzeAll(list);
  };
  if (files.length) addFiles(files);
  if (opts.pre && opts.pre.length) {
    // 미리 읽어 둔 사진 (여러 장을 건별로 나눈 것)
    fresh.push(
      ...opts.pre.map((x) => ({
        key: uid(),
        file: x.file,
        url: URL.createObjectURL(x.file),
        type: x.parsed.type || "기타",
        parsed: x.error ? null : x.parsed,
        via: x.via,
        raw: x.raw,
        busy: "",
      })),
    );
    drawDocs();
    applyParsed();
    const kinds = fresh.map((x) => x.type);
    const bad = opts.pre.filter((x) => x.error);
    ocrLine.textContent = `${kinds.join(", ")} — 보라색 칸은 사진에서 읽어 채웠어요. 꼭 확인해 주세요.${bad.length ? ` (${bad.length}장 읽기 실패: ${bad[0].error})` : ""}`;
  }

  f.addEventListener("input", (e) => {
    const n = e.target.name;
    if (n) {
      touched.add(n);
      e.target.classList.remove("auto");
    }
    if (n === "patient") {
      const w = matchWho(e.target.value);
      if (w !== st.who && w) {
        st.who = w;
        drawWho();
      }
    }
    calc();
  });
  f.addEventListener("change", (e) => {
    const s = e.target.closest("[data-type]");
    if (s) {
      const d = st.docs.find((x) => x.id === s.dataset.type) || fresh.find((x) => x.key === s.dataset.type);
      if (d) d.type = s.value;
      if (fresh.includes(d)) applyParsed();
    }
    calc();
  });
  const coLinked = () => {
    const p = f.querySelector(".co-linked");
    if (p) p.textContent = st.co_ledger ? "가계부 입금 내역과 연결돼 있어요." : "";
  };
  coLinked();
  f.addEventListener("click", async (e) => {
    // 🏢 회사 의료비: 가계부의 '전자의료비' 입금 중에서 골라 받은 금액·입금된 날 채우기
    const cp = e.target.closest('[data-act="co-pick"]');
    if (cp) {
      const from =
        el("co_date").value || el("paid_date").value || el("date_from").value || addDaysStr(todayStr(), -180);
      let rows = [];
      try {
        rows = await busy(cp, () => api(`/ledger?from=${addDaysStr(from, -3)}&to=${addDaysStr(todayStr(), 1)}`));
      } catch (err) {
        return toast(err.message);
      }
      const hits = (Array.isArray(rows) ? rows : rows.rows || [])
        .filter(
          (r) => r.type === "income" && /전자\s*의료비/.test(`${r.title || ""} ${r.memo || ""} ${r.merchant || ""}`),
        )
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      if (!hits.length)
        return toast(`${from} 이후 가계부에 '전자의료비' 입금이 없어요. 은행 내역을 먼저 가져와 주세요.`, { ms: 4000 });
      const used = new Map(claims.filter((c) => c.co_ledger && c.id !== st.id).map((c) => [c.co_ledger, c]));
      const k = await chooseSheet(
        "회사에서 들어온 의료비 입금을 골라 주세요. 받은 금액과 입금된 날이 채워져요.",
        hits.slice(0, 30).map((r) => {
          const u = used.get(r.id);
          return {
            key: r.id,
            label: `${r.date.slice(5).replace("-", "/")} · ${won(r.amount)}원${u ? ` · (이미 ${u.patient || ""} ${u.hospital || ""} 청구에 연결)` : ""}`,
            primary: !u,
          };
        }),
        { title: "💰 전자의료비 입금" },
      );
      if (!k) return;
      const r = hits.find((x) => x.id === k);
      el("co_received").value = won(r.amount);
      el("co_got").value = r.date;
      st.co_ledger = r.id;
      coLinked();
      el("co_received").dispatchEvent(new Event("input", { bubbles: true }));
      toast(`${r.date.slice(5).replace("-", "/")} ${won(r.amount)}원을 넣었어요`);
      return;
    }
    const rm = e.target.closest("[data-rm]");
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
          $$("input.auto", f).forEach((el) => {
            el.value = el.classList.contains("money") ? "0" : "";
            el.classList.remove("auto");
          });
          st.receipt_total = 0;
          st.receipt_patient = 0;
          calc();
        }
      }
      return drawDocs();
    }
    const v = e.target.closest("[data-view]");
    if (v) {
      // 저장된 사진 + 새로 올린 사진을 한 화면에서 (앱 안에서 열어서 뒤로가기로 사진만 닫혀요)
      const all = [
        ...st.docs.map((d) => ({ key: d.id, id: d.id, kind: "image", name: d.type })),
        ...fresh.map((x) => ({ key: x.key, src: x.url, kind: "image", name: x.type })),
      ];
      return openViewer(
        all,
        Math.max(
          0,
          all.findIndex((x) => x.key === v.dataset.view),
        ),
      );
    }
    const w = e.target.closest("[data-who]");
    if (w && edit) {
      st.who = st.who === w.dataset.who ? "" : w.dataset.who;
      touched.add("who");
      const m = memberById(st.who);
      if (m && !el("patient").value.trim()) setField("patient", m.name);
      drawWho();
      return calc();
    }
    const vb = e.target.closest("[data-visit]");
    if (vb && edit) {
      st.visit = vb.dataset.visit;
      touched.add("visit");
      return drawVisit();
    }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "skip") {
      outcome = "skip";
      return closeSheet(sheet);
    }
    if (act === "add") {
      const k = await chooseSheet(
        "서류 사진을 더할게요.",
        [
          { key: "cam", label: "📷 여러 장 찍기", primary: true },
          { key: "pick", label: "🖼 사진 고르기" },
        ],
        { title: "사진 더하기" },
      );
      if (!k) return;
      await wait(450);
      let fs = [];
      if (k === "cam") {
        const { openMultiCamera } = await import("./camera.js");
        fs = await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` });
      } else fs = await pickFiles({ multiple: true });
      if (fs.length) addFiles(fs);
      return;
    }
    if (act === "del") {
      closeSheet(sheet);
      await wait(450);
      if (!(await confirmSheet("이 의료비 기록을 지울까요? 서류 사진도 함께 지워져요.", { ok: "삭제", danger: true })))
        return;
      await api(`/med/${encodeURIComponent(st.id)}`, { method: "DELETE" });
      claims = claims.filter((x) => x.id !== st.id);
      drawClaims();
      return toast("지웠어요.");
    }
    if (act === "save") {
      if (fresh.some((x) => x.busy)) return toast("사진을 다 읽을 때까지 잠시만 기다려 주세요.");
      return busy(b, async () => {
        const body = read();
        if (body.date_to && body.date_from && body.date_to < body.date_from)
          return toast("진료 끝난 날이 시작일보다 빨라요.");
        // 새로 넣는 건이 이미 있는 의료비와 같아 보이면 한 번 알려 주고, 한 번 더 누르면 저장
        if (isNew && !st.dupOk) {
          const dup = findDupMed(body, st.id);
          if (dup) {
            st.dupOk = true;
            const warn = document.createElement("p");
            warn.className = "med-dup";
            warn.innerHTML = `⚠️ 이미 넣은 의료비와 같아 보여요: <b>${esc(dup.hospital || "병원 미상")}</b> ${dup.date_from ? fmtYD(dup.date_from) : ""} ${won(medTotals(dup).patient)}원.<br>겹치면 <b>건너뛰기</b>(또는 닫기)를 누르고, 다른 건이면 <b>그래도 저장</b>을 눌러 주세요.`;
            (b.closest(".row-act") || b.parentElement).before(warn);
            b.textContent = "그래도 저장";
            warn.scrollIntoView({ behavior: "smooth", block: "center" });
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
          const saved = await api(
            isNew ? "/med" : `/med/${encodeURIComponent(st.id)}`,
            send(isNew ? "POST" : "PUT", body),
          );
          claims = isNew ? [saved, ...claims] : claims.map((x) => (x.id === saved.id ? saved : x));
          claims.sort((a, b2) => (b2.date_from || "").localeCompare(a.date_from || ""));
          fresh.length = 0;
          drawClaims();
          outcome = "saved";
          closeSheet(sheet);
          if (!q || q.n < 2) toast("저장했어요.");
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
    }
  });
  if (!edit) $$("input,textarea,select", f).forEach((i) => (i.disabled = true));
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
const C_PAY = "#2f6fd6"; // 급여 본인부담
const C_NON = "#e8590c"; // 비급여
function openMedStats() {
  injectStyle("med-stat-css", STAT_CSS);
  const box = document.createElement("div");
  box.className = "ms";
  const sheet = openSheet({ title: "📊 의료비 통계", body: box, className: "sheet-wide" });
  const y = todayStr().slice(0, 4);
  const PERS = [
    ["y0", `${y}년`, `${y}-01-01`, `${y}-12-31`],
    ["y1", `${Number(y) - 1}년`, `${Number(y) - 1}-01-01`, `${Number(y) - 1}-12-31`],
    [
      "m12",
      "최근 12개월",
      (() => {
        const d = new Date();
        d.setMonth(d.getMonth() - 11, 1);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
      })(),
      "9999-12-31",
    ],
    ["all", "전체", "0000-00-00", "9999-12-31"],
  ];
  let per = storageGet("ms_per", "y0");
  if (!PERS.some((p) => p[0] === per)) per = "y0";
  const draw = () => {
    const [, label, from, to] = PERS.find((p) => p[0] === per);
    const rows = claimRows().filter((r) => {
      const d = claimDate(r.c);
      return d >= from && d <= to;
    });
    const n = (c, k) => Number(c[k]) || 0;
    const tot = {
      total: 0,
      patient: 0,
      discount: 0,
      paySelf: 0,
      nhis: 0,
      nonpay: 0,
      ct: 0,
      mri: 0,
      us: 0,
      meal: 0,
      coTarget: 0,
      coClaimed: 0,
      coGot: 0,
      insClaimed: 0,
      insGot: 0,
    };
    for (const { c, t, co } of rows) {
      tot.total += t.total;
      tot.patient += t.patient;
      tot.discount += t.discount;
      tot.paySelf += n(c, "pay_self") + n(c, "pay_full");
      tot.nhis += n(c, "pay_nhis");
      tot.nonpay += n(c, "nonpay");
      for (const k of ["ct", "mri", "us", "meal"]) tot[k] += n(c, k);
      if (!c.co_skip && co.cs && co.cs.ok) tot.coTarget += co.cs.support;
      if (c.co_date) tot.coClaimed += 1;
      tot.coGot += n(c, "co_received");
      if (c.ins_date) tot.insClaimed += 1;
      tot.insGot += n(c, "ins_received");
    }
    const back = tot.coGot + tot.insGot;
    // 묶어서 세기: 이름 → { n, pay(급여 본인부담), non(비급여) }
    const group = (keyOf) => {
      const m = new Map();
      for (const { c } of rows) {
        const k = keyOf(c) || "(없음)";
        const g = m.get(k) || { n: 0, pay: 0, non: 0 };
        g.n += 1;
        g.pay += n(c, "pay_self") + n(c, "pay_full");
        g.non += n(c, "nonpay");
        m.set(k, g);
      }
      return [...m].sort((a, b) => b[1].pay + b[1].non - (a[1].pay + a[1].non));
    };
    const bars = (list, limit = 8) => {
      const max = Math.max(1, ...list.map(([, g]) => g.pay + g.non));
      return (
        list
          .slice(0, limit)
          .map(
            ([k, g]) =>
              `<div class="ms-row"><span class="n">${esc(k)}</span><span class="bar"><i style="width:${(g.pay / max) * 100}%;background:${C_PAY}"></i><i style="width:${(g.non / max) * 100}%;background:${C_NON}"></i></span><span class="v">${won(g.pay + g.non)} <small>${g.n}건</small></span></div>`,
          )
          .join("") +
        (list.length > limit ? `<p class="hint" style="margin:0">… 그 밖에 ${list.length - limit}곳</p>` : "")
      );
    };
    const month = group((c) => claimDate(c).slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]));
    const who = (c) => {
      const m = c.who && memberById(c.who);
      return m ? `${m.emoji || ""} ${m.name}`.trim() : c.patient || "";
    };
    box.innerHTML = `
      <div class="ms-per">${PERS.map(([k, t]) => `<button type="button" class="md-chip" data-per="${k}" aria-pressed="${k === per}">${t}</button>`).join("")}</div>
      ${
        rows.length
          ? `
      <div class="ms-tiles">
        <div><span>병원비 (환자 부담)</span><b>${won(tot.patient)}원</b><small>${rows.length}건 · 진료비 총액 ${man(tot.total)}</small></div>
        <div><span>돌려받은 돈</span><b>${won(back)}원</b><small>회사 ${man(tot.coGot)} · 실비 ${man(tot.insGot)}</small></div>
        <div><span>실제로 낸 돈</span><b>${won(Math.max(0, tot.patient - tot.discount - back))}원</b><small>환자 부담${tot.discount ? ` − 감면 ${won(tot.discount)}` : ""} − 돌려받은 돈</small></div>
        <div><span>돌려받은 비율</span><b>${tot.patient ? Math.round((back / tot.patient) * 100) : 0}%</b><small>${label}</small></div>
      </div>
      <section class="ms-box"><h4>급여 · 비급여</h4><div class="ms-kv">
        <span>급여 본인부담 (전액본인부담 포함)</span><b>${won(tot.paySelf)}원</b>
        <span>비급여</span><b>${won(tot.nonpay)}원</b>
        ${["ct", "mri", "us", "meal"]
          .filter((k) => tot[k])
          .map(
            (k) =>
              `<span class="sub">└ ${{ ct: "CT", mri: "MRI", us: "초음파", meal: "식대" }[k]}</span><b class="sub">${won(tot[k])}원</b>`,
          )
          .join("")}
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
      <section class="ms-box"><h4>외래 · 입원</h4>${bars(group((c) => c.visit || "외래"))}</section>`
          : `<p class="md-empty">${esc(label)}에는 의료비 기록이 없어요.</p>`
      }`;
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-per]");
    if (!b) return;
    per = b.dataset.per;
    storageSet("ms_per", per);
    draw();
  });
  draw();
  return sheet;
}
