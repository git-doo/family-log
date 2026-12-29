// med.js — 조각 2 (읽기용으로 편 사본. 원본: server/med.js)
// 이 조각의 이름들: couponBatch, analyzeCoupon, readMany, reviewQueue, queueBar, saveLabel, openCouponForm, hospKey, mergeParsed, findDupMed, newMed, MONEY_FIELDS, NP_ITEMS, TEXT_FIELDS


async function couponBatch(files, res) {
  const rows = [];
  res.forEach((r, i) => {
    const url = URL.createObjectURL(files[i]);
    const many = r && !r.error ? splitCoupons(r.text) : [];
    if (many.length >= 2) {
      // 목록 캡처: 번호마다 한 줄씩 (사진은 같이 써요)
      for (const c of many) {
        const p = {
          ...r.p,
          code: c.code,
          title: c.title || r.p.title || "",
          expires: c.expires || r.p.expires || "",
          amount: 0,
        };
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
  let mode = (liveHits * 2 >= rows.length && liveHits) || (seenUsed * 2 >= rows.length && liveHits) ? "used" : "add";
  const pick = new Map();
  const sheet = openSheet({
    title:
      rows.length === files.length
        ? `쿠폰 ${rows.length}장 처리`
        : `쿠폰 ${rows.length}개 처리 (사진 ${files.length}장)`,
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
    if (mode === "add") {
      if (x.error) return { ok: false, text: "읽기 실패 · 체크하면 사진만으로 등록", def: false, can: true };
      // 같은 번호인데 기한만 다르면: 기한 연장 쿠폰 → 기존 쿠폰의 사진·기한을 바꿔요
      if (m && x.p.expires && m.expires !== x.p.expires && cpNorm(m.code) && cpNorm(m.code) === cpNorm(x.p.code))
        return {
          ok: true,
          ext: true,
          text: `기한 연장: ${m.expires ? `~${fmtYD(m.expires)}` : "기한 없음"} → ~${fmtYD(x.p.expires)} · 사진도 새것으로`,
          def: !x.twin,
          can: true,
        };
      if (m)
        return {
          ok: false,
          text: `이미 있어요 (기한도 같아요): ${m.title || "(제목 없음)"}${m.used ? " (사용완료)" : ""}`,
          def: false,
          can: true,
        };
      if (x.twin) return { ok: false, text: "이번에 고른 사진 중 같은 번호가 앞에 있어요", def: false, can: true };
      return { ok: true, text: "새로 등록", def: true, can: true };
    }
    if (!m)
      return {
        ok: false,
        text: x.error ? "읽기 실패 · 맞는 쿠폰 없음" : "쿠폰함에서 못 찾았어요",
        def: false,
        can: false,
      };
    if (m.used) return { ok: false, text: `이미 사용완료: ${m.title || ""}`, def: false, can: false };
    return {
      ok: true,
      text: `사용완료로: ${m.title || "(제목 없음)"}${m.expires ? ` · ~${fmtYD(m.expires)}` : ""}`,
      def: true,
      can: true,
    };
  };
  const draw = () => {
    $$(".cb-mode [data-mode]", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $(".cb-hint", box).textContent =
      mode === "add"
        ? "체크한 사진을 새 쿠폰으로 넣어요. 같은 번호·같은 기한이 이미 있으면 체크를 빼 두었고, 번호는 같은데 기한만 늘어난 쿠폰은 기존 쿠폰의 사진·기한을 바꿔요."
        : "사진의 쿠폰 번호로 쿠폰함에서 같은 쿠폰을 찾아 사용완료로 바꿔요. 쿠폰함 목록 캡처처럼 한 장에 번호가 여러 개면 번호마다 따로 찾아요.";
    pick.clear();
    $(".cb-list", box).innerHTML = rows
      .map((x, i) => {
        const pl = plan(x);
        if (pl.def) pick.set(i, true);
        const p = x.p;
        return `<li class="${pl.ok ? "ok" : "no"}"><label>
          <input type="checkbox" data-i="${i}" ${pl.def ? "checked" : ""} ${pl.can ? "" : "disabled"}>
          <img src="${x.url}" alt="">
          <span class="tx"><b>${esc(p.title || (x.match && x.match.title) || "(제목 못 읽음)")}</b>
            <small class="cd">${p.code ? cpCodeHtml(p.code, "") : "번호 못 읽음"}</small>
            <small>${[p.amount ? `${won(p.amount)}원` : "", p.expires ? `~${fmtYD(p.expires)}` : ""].filter(Boolean).join(" · ")}</small>
            <small class="st">${esc(pl.text)}${x.seenUsed ? " · 사진에 사용완료 표시" : ""}</small></span>
        </label></li>`;
      })
      .join("");
    count();
  };
  const count = () => {
    const n = $$(".cb-list input:checked", box).length;
    const b = $('[data-act="apply"]', box);
    b.textContent = n ? `${mode === "add" ? "등록·연장" : "사용완료"} 반영 (${n}개)` : "체크한 쿠폰이 없어요";
    b.disabled = !n;
  };
  box.addEventListener("change", count);
  box.addEventListener("click", async (e) => {
    const mb = e.target.closest("[data-mode]");
    if (mb) {
      mode = mb.dataset.mode;
      return draw();
    }
    const b = e.target.closest('[data-act="apply"]');
    if (!b) return;
    const idx = $$(".cb-list input:checked", box).map((c) => Number(c.dataset.i));
    if (!idx.length) return;
    await busy(b, async () => {
      let done = 0;
      const fails = [];
      for (const i of idx) {
        const x = rows[i];
        b.textContent = `처리 중… ${done + 1}/${idx.length}`;
        try {
          if (mode === "used") {
            const saved = await api(`/coupons/${encodeURIComponent(x.match.id)}`, send("PUT", { ...x.match, used: 1 }));
            coupons = coupons.map((c) => (c.id === saved.id ? saved : c));
          } else if (plan(x).ext) {
            // 기한 연장: 같은 쿠폰의 사진과 기한만 새것으로
            const m = x.match;
            const up = await uploadPhoto(m.id, x.file, 1800);
            const saved = await api(
              `/coupons/${encodeURIComponent(m.id)}`,
              send("PUT", {
                ...m,
                expires: x.p.expires,
                photo: up.id,
                thumb: up.thumb,
                used: 0,
                amount: x.p.amount || m.amount || 0,
              }),
            );
            coupons = coupons.map((c) => (c.id === saved.id ? saved : c));
            x.extended = true;
          } else {
            const p = x.p;
            const id = uid();
            // 쿠폰을 지우면 사진도 같이 지워지니, 목록 캡처에서 나온 쿠폰도 사진은 각자 따로 올려요
            const up = await uploadPhoto(id, x.file, 1800);
            const body = {
              id,
              title: p.title || "",
              amount: p.amount || 0,
              expires: p.expires || "",
              code: p.code || "",
              memo: p.place ? `사용처: ${p.place}` : "",
              photo: up.id,
              thumb: up.thumb,
              used: 0,
            };
            const saved = await api("/coupons", send("POST", body));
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
      toast(
        `${mode === "add" ? `${done - ext}개 등록${ext ? `, ${ext}개 기한 연장(사진 바꿈)` : ""}했어요` : `${done}개를 사용완료로 바꿨어요`}.${fails.length ? ` ${fails.length}장은 실패: ${fails[0]}` : ""}`,
        fails.length ? { sticky: true } : { ms: 3500 },
      );
    });
  });
  draw();
}

// 쿠폰 사진 한 장 읽기 → { p, via } (실패하면 { error })
async function analyzeCoupon(file, onStep = () => {}) {
  try {
    const code = await readBarcode(file);
    const r = await readText(file, onStep);
    return { p: parseCoupon(r.text, r.words, code), via: r.via, text: r.text || "" };
  } catch (err) {
    return { error: err.message };
  }
}

// 여러 장 읽는 동안 보여 주는 화면. 다 읽으면 결과 배열, 닫으면 null
async function readMany(
  files,
  what,
  fn,
  hint = "다 읽으면 한 건씩 차례로 보여 드려요. 확인하고 저장하면 다음 건으로 넘어가요.",
) {
  const urls = files.map((f) => URL.createObjectURL(f));
  let stop = false;
  const sheet = openSheet({
    title: `${what} 사진 ${files.length}장 읽는 중`,
    className: "sheet-small",
    onClose: () => {
      stop = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    },
    body: `<p class="confirm-msg rd-msg">준비 중…</p><div class="rd-list">${urls.map((u) => `<img src="${u}" alt="">`).join("")}</div>
      <p class="hint" style="margin-top:10px">${hint}</p>`,
  });
  const imgs = $$(".rd-list img", sheet.body);
  const msg = $(".rd-msg", sheet.body);
  const out = [];
  for (let i = 0; i < files.length; i++) {
    if (stop) return null;
    imgs[i].classList.add("now");
    out.push(await fn(files[i], (m) => (msg.textContent = `${i + 1}/${files.length} ${m}`)));
    imgs[i].classList.remove("now");
    imgs[i].classList.add("done");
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
    if (r === "saved") saved++;
    if (r === "stop") {
      if (i < openers.length - 1) toast(`남은 ${openers.length - i - 1}건은 넣지 않았어요.`);
      break;
    }
    await wait(500);
  }
  if (openers.length > 1 && saved) toast(`${saved}건을 저장했어요.`);
}
const queueBar = (q) =>
  q && q.n > 1
    ? `<div class="qbar"><span>${q.i + 1} / ${q.n}건째 확인 중</span><button type="button" class="btn sm" data-act="skip">이 건 건너뛰기</button></div>`
    : "";
const saveLabel = (q) =>
  q && q.n > 1 ? (q.i + 1 < q.n ? `저장하고 다음 (${q.i + 2}/${q.n})` : "저장하고 끝") : "저장";

function openCouponForm(c, file = null, opts = {}) {
  let done;
  const result = new Promise((r) => (done = r));
  let outcome = "stop";
  const q = opts.queue || null;
  const isNew = !c;
  const st = {
    id: (c && c.id) || uid(),
    title: "",
    amount: 0,
    memo: "",
    expires: "",
    code: "",
    photo: "",
    thumb: "",
    used: 0,
    ...(c || {}),
  };
  let pending = file; // 새로 고른 사진 File
  let pendingUrl = file ? URL.createObjectURL(file) : "";
  const edit = can("edit");
  const sheet = openSheet({
    title: isNew ? "새 쿠폰" : "쿠폰",
    onClose: () => {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      done(outcome);
    },
    body: `<div class="mf">
      ${queueBar(q)}
      <div class="cpf-pic"></div>
      <p class="ocr" aria-live="polite"></p>
      ${!isNew && edit ? `<button type="button" class="btn ${st.used ? "" : "primary"}" data-act="used">${st.used ? "↩ 다시 쓸 수 있게 (사용 취소)" : "✓ 사용했어요"}</button>` : ""}
      <label class="field"><span>제목</span><input name="title" maxlength="100" placeholder="예: 스타벅스 아메리카노"></label>
      <div class="grid2">
        <label class="field"><span>금액</span><input name="amount" class="money" inputmode="numeric" placeholder="0"></label>
        <label class="field"><span>만료일</span><input name="expires" type="date"></label>
      </div>
      <label class="field"><span>쿠폰 번호·바코드</span><input name="code" maxlength="300" placeholder="사진에서 자동으로 읽어요"></label>
      <div class="cpu"></div>
      <label class="field"><span>내용</span><textarea name="memo" rows="2" maxlength="1000" placeholder="사용처, 조건 등"></textarea></label>
      ${edit ? `<div class="row-act">${isNew ? "" : '<button type="button" class="btn danger" data-act="del">삭제</button>'}<button type="button" class="btn primary" data-act="save">${saveLabel(q)}</button></div>` : ""}
    </div>`,
  });
  const f = sheet.body;
  const set = (k, v, auto = false) => {
    const el = f.querySelector(`[name="${k}"]`);
    if (!el) return;
    el.value = k === "amount" ? moneyVal(v) : v || "";
    el.classList.toggle("auto", auto);
  };
  for (const k of ["title", "amount", "expires", "code", "memo"]) set(k, st[k]);
  if (!edit) $$("input,textarea", f).forEach((i) => (i.readOnly = true));
  bindMoney(f);
  f.addEventListener("input", (e) => e.target.classList && e.target.classList.remove("auto"));
  const drawPic = () => {
    const src = pendingUrl || (st.photo ? mediaUrl(st.photo) : "");
    $(".cpf-pic", f).innerHTML = src
      ? `<div class="cpf-photo"><img src="${esc(src)}" alt="쿠폰 사진" data-act="zoom"></div>
         ${edit ? '<div class="row-act" style="margin-top:6px"><button type="button" class="btn sm" data-act="pic">사진 바꾸기</button><button type="button" class="btn sm" data-act="unpic">사진 빼기</button></div>' : ""}`
      : edit
        ? '<div class="row-act"><button type="button" class="btn" data-act="cam">📷 사진 찍기</button><button type="button" class="btn" data-act="pick">🖼 고르기</button></div>'
        : "";
    if (!src && st.code)
      $(".cpf-pic", f).insertAdjacentHTML("afterbegin", `<div class="cpf-code">${esc(st.code)}</div>`);
  };
  drawPic();
  // ----- 일부 사용 기록 · 잔액 -----
  st.uses = cpUses(st);
  const drawUses = () => {
    const amt = toNum(f.querySelector('[name="amount"]').value) || 0;
    const spent = st.uses.reduce((x, u) => x + (Number(u.amount) || 0), 0);
    $(".cpu", f).innerHTML = `
      <div class="cpu-sum"><span>${amt ? "남은 금액" : "쓴 돈 합계"}</span><b>${won(amt ? Math.max(0, amt - spent) : spent)}원</b></div>
      ${amt && st.uses.length ? `<small class="s">처음 ${won(amt)}원 − 쓴 돈 ${won(spent)}원</small>` : ""}
      ${st.uses.length ? `<ul class="cpu-list">${st.uses.map((u, i) => `<li><b>−${won(u.amount)}원</b><span>${esc(u.date ? fmtYD(u.date) : "")}${u.memo ? ` · ${esc(u.memo)}` : ""}</span>${edit ? `<button type="button" data-act="use-del" data-i="${i}" aria-label="이 사용 기록 지우기">✕</button>` : ""}</li>`).join("")}</ul>` : ""}
      ${
        edit && !st.used
          ? `<div class="cpu-add">
        <input name="use_amt" class="money" inputmode="numeric" placeholder="이번에 쓴 금액">
        <input name="use_date" type="date" value="${todayStr()}">
        <input name="use_memo" class="memo" maxlength="100" placeholder="어디서 썼는지 (안 써도 돼요)">
        <button type="button" class="btn" data-act="use-add">💳 일부 사용 기록</button></div>`
          : ""
      }`;
  };
  drawUses();
  f.addEventListener("change", (e) => e.target.name === "amount" && drawUses());
  // 이미 저장된 쿠폰이면 사용 기록을 바로 저장 (다 쓰면 사용완료로)
  const saveUses = async (b) => {
    const amt = toNum(f.querySelector('[name="amount"]').value) || 0;
    const spent = st.uses.reduce((x, u) => x + (Number(u.amount) || 0), 0);
    const allUsed = amt > 0 && spent >= amt;
    if (isNew) return drawUses();
    await busy(b, async () => {
      const saved = await api(
        `/coupons/${encodeURIComponent(st.id)}`,
        send("PUT", { ...c, ...st, amount: amt || st.amount, uses: st.uses, used: allUsed ? 1 : st.used }),
      );
      Object.assign(st, saved, { uses: cpUses(saved) });
      c = saved;
      coupons = coupons.map((x) => (x.id === saved.id ? saved : x));
      drawCoupons();
      if (allUsed) {
        toast("다 써서 사용한 쿠폰으로 옮겼어요.");
        closeSheet(sheet);
      } else drawUses();
    });
  };
  const ocrLine = $(".ocr", f);
  const analyze = async (file, pre = null) => {
    ocrLine.textContent = "바코드 찾는 중…";
    try {
      const res = pre || (await analyzeCoupon(file, (m) => (ocrLine.textContent = m)));
      if (res.error) throw new Error(res.error);
      const p = res.p;
      const r = { via: res.via };
      const cur = (k) => f.querySelector(`[name="${k}"]`).value.trim();
      let n = 0;
      for (const k of ["title", "amount", "expires", "code"]) {
        if (p[k] && (!cur(k) || f.querySelector(`[name="${k}"]`).classList.contains("auto") || cur(k) === "0")) {
          set(k, p[k], true);
          n++;
        }
      }
      if (p.place && !cur("memo")) set("memo", `사용처: ${p.place}`, true);
      ocrLine.textContent = n
        ? `보라색 칸은 사진에서 읽어 채웠어요. 맞는지 확인해 주세요.${r.via === "device" ? " (휴대폰 안에서 읽음)" : ""}`
        : "사진에서 읽을 만한 글자를 못 찾았어요. 직접 적어 주세요.";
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
  f.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "zoom") {
      if (pendingUrl) return window.open(pendingUrl, "_blank");
      return st.photo && openViewer([{ id: st.photo, kind: "image" }], 0);
    }
    if (act === "cam" || act === "pick") return takeNew(act === "cam");
    if (act === "use-add") {
      const v = toNum(f.querySelector('[name="use_amt"]').value);
      if (!v) return toast("쓴 금액을 넣어 주세요.");
      st.uses = [
        ...st.uses,
        {
          date: f.querySelector('[name="use_date"]').value || todayStr(),
          amount: v,
          memo: f.querySelector('[name="use_memo"]').value.trim(),
        },
      ];
      return saveUses(b);
    }
    if (act === "use-del") {
      st.uses = st.uses.filter((_, i) => i !== Number(b.dataset.i));
      return saveUses(b);
    }
    if (act === "skip") {
      outcome = "skip";
      return closeSheet(sheet);
    }
    if (act === "pic") {
      const k = await chooseSheet(
        "사진을 어떻게 바꿀까요?",
        [
          { key: "cam", label: "📷 찍기", primary: true },
          { key: "pick", label: "🖼 고르기" },
        ],
        { title: "사진 바꾸기" },
      );
      if (!k) return;
      await wait(450);
      return takeNew(k === "cam");
    }
    if (act === "unpic") {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      pending = null;
      pendingUrl = "";
      st.photo = "";
      st.thumb = "";
      return drawPic();
    }
    if (act === "used") {
      return busy(b, async () => {
        const saved = await api(
          `/coupons/${encodeURIComponent(st.id)}`,
          send("PUT", { ...c, uses: st.uses, used: !st.used }),
        );
        coupons = coupons.map((x) => (x.id === saved.id ? saved : x));
        drawCoupons();
        toast(saved.used ? "사용한 쿠폰으로 옮겼어요." : "다시 쓸 수 있는 쿠폰이 됐어요.");
        closeSheet(sheet);
      });
    }
    if (act === "del") {
      closeSheet(sheet);
      await wait(450);
      if (!(await confirmSheet("이 쿠폰을 지울까요? 사진도 함께 지워져요.", { ok: "삭제", danger: true }))) return;
      await api(`/coupons/${encodeURIComponent(st.id)}`, { method: "DELETE" });
      coupons = coupons.filter((x) => x.id !== st.id);
      drawCoupons();
      return toast("지웠어요.");
    }
    if (act === "save") {
      return busy(b, async () => {
        const v = (k) => f.querySelector(`[name="${k}"]`).value;
        const body = {
          ...st,
          title: v("title").trim(),
          amount: toNum(v("amount")),
          expires: v("expires"),
          code: v("code").trim(),
          memo: v("memo"),
          uses: st.uses,
        };
        if (!body.title && !pending && !body.photo && !body.code) return toast("제목이나 사진을 넣어 주세요.");
        try {
          if (pending) {
            b.textContent = "사진 올리는 중…";
            const up = await uploadPhoto(st.id, pending, 1800);
            body.photo = up.id;
            body.thumb = up.thumb;
          }
          const saved = await api(
            isNew ? "/coupons" : `/coupons/${encodeURIComponent(st.id)}`,
            send(isNew ? "POST" : "PUT", body),
          );
          coupons = isNew ? [saved, ...coupons] : coupons.map((x) => (x.id === saved.id ? saved : x));
          drawCoupons();
          outcome = "saved";
          closeSheet(sheet);
          if (!q || q.n < 2) toast("저장했어요.");
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
    }
  });
  return result;
}

// ================= 겹치는 의료비 찾기 =================
const hospKey = (h) =>
  String(h || "")
    .replace(/\s|\(.*?\)|의료법인|재단법인|사회복지법인|주식회사|㈜/g, "")
    .slice(0, 6);
// 한 건의 여러 서류 읽은 값을 하나로 (날짜·병원은 먼저 나온 것, 금액은 환자부담이 가장 큰 영수증)
function mergeParsed(list) {
  const p = {};
  for (const x of list)
    for (const k of ["date_from", "date_to", "paid_date", "hospital"]) if (!p[k] && x && x[k]) p[k] = x[k];
  const best = list.filter(Boolean).sort((a, b) => medTotals(b).patient - medTotals(a).patient)[0];
  if (best) for (const k of ["pay_self", "pay_nhis", "pay_full", "nonpay", "discount"]) p[k] = Number(best[k]) || 0;
  return p;
}
// 같은 날(진료일·영수일)이고 환자부담 금액이 같으면 같은 건. 금액을 모르면 같은 병원이면 같은 건
function findDupMed(p, exceptId = "") {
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
      if ((p.paid_date || "") && (c.paid_date || "") && p.paid_date !== c.paid_date) return false;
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
  const how = await chooseSheet(
    "병원에서 받은 서류(영수증·세부내역서·처방전 등)를 찍어 올리면 종류를 알아보고 자동으로 채워요.",
    [
      { key: "cam", label: "📷 여러 장 찍기", primary: true },
      { key: "pick", label: "🖼 사진 고르기 (여러 장)" },
      { key: "none", label: "✏️ 사진 없이 입력" },
    ],
    { title: "새로운 의료비" },
  );
  if (!how) return;
  await wait(450);
  let files = [];
  if (how === "cam") {
    const { openMultiCamera } = await import("./camera.js");
    files = await keepFiles(await openMultiCamera({ okText: (n) => `고른 ${n}장 올리기` }));
  } else if (how === "pick") files = await pickFiles({ multiple: true });
  if (how !== "none" && !files.length) return;
  if (files.length <= 1) return openMedForm(null, files);
  // 여러 장: 다 읽고 → 날짜·병원·과목으로 건 나누기 → 한 건씩 확인
  const res = await readMany(files, "서류", async (file, onStep) => {
    try {
      const r = await readText(file, onStep);
      return {
        file: r.file || file,
        parsed: parseMed(r.text, r.words),
        via: r.via,
        raw: { text: r.text, words: r.words },
      };
    } catch (err) {
      return { file, parsed: { type: "기타" }, error: err.message };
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
    const key = `${p.date_from || p.paid_date || ""}|${medTotals(p).patient || hospKey(p.hospital)}`;
    if ((p.date_from || p.paid_date) && seen.has(key)) dups[k] = { self: true, ...p };
    else seen.set(key, k);
  });
  const nDup = dups.filter(Boolean).length;
  if (nDup) {
    const list = dups
      .map((d) =>
        d
          ? `· ${d.self ? "(이번 사진끼리 같음) " : ""}${d.hospital || "병원 미상"} ${d.date_from ? fmtYD(d.date_from) : ""}${medTotals(d).patient ? ` ${won(medTotals(d).patient)}원` : ""}`
          : "",
      )
      .filter(Boolean)
      .join("\n");
    const pick = await chooseSheet(
      `${groups.length}건 중 ${nDup}건은 이미 넣은 의료비와 같아 보여요.\n${list}`,
      [
        { key: "skip", label: `겹치는 ${nDup}건 건너뛰기`, primary: true },
        { key: "all", label: "그래도 모두 넣기" },
      ],
      { title: "겹치는 의료비" },
    );
    if (!pick) return;
    if (pick === "skip") groups = groups.filter((g, k) => !dups[k]);
    if (!groups.length) return toast("새로 넣을 의료비가 없어요. 모두 이미 있어요.");
    await wait(450);
  }
  if (groups.length > 1) toast(`${groups.length}건으로 나눴어요. 한 건씩 확인해 주세요.`, { ms: 3500 });
  await reviewQueue(groups.map((g) => (q) => openMedForm(null, [], { pre: g.map((i) => res[i]), queue: q })));
}

const MONEY_FIELDS = [
  ["pay_self", "본인부담금"],
  ["pay_nhis", "공단부담금"],
  ["pay_full", "전액본인부담"],
  ["nonpay", "비급여 합계"],
];
const NP_ITEMS = [
  ["ct", "CT"],
  ["mri", "MRI"],
  ["us", "초음파"],
  ["meal", "식대"],
];
const TEXT_FIELDS = ["patient", "date_from", "date_to", "paid_date", "dept", "hospital", "biz_no"];