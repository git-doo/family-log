// ledger.js — 조각 2 (읽기용으로 편 사본. 원본: server/ledger.js)
// 이 조각의 이름들: openSmsPicker, fillFromSms, showError, deleteEntry, openAccountForm, renderAccountsSection, openLedgerList, SRC_ICON, SRC_NAME, rowHtml, toggleCompany, CSS, smsRe, scanSmsXml, scanKakao, zipLibJob, loadZipLib



async function openSmsPicker(f, st, sync) {
  injectStyle("ledger-sms-css", SMS_CSS);
  let rows = [];
  try {
    rows = await api("/sms?status=new");
  } catch (err) {
    return toast(err.message);
  }
  const body = document.createElement("div");
  // 한꺼번에 넣기: 분류는 지난 가계부에서 추천 (통장 가져오기와 같은 방식)
  let catmap = null;
  const sugg = new Map();
  const pickOn = new Set();
  // 가계부에 이미 같은 거래가 있는지: 같은 날짜 + 같은 금액 + 같은 지출/수입
  const dupe = new Map(); // id → { title, account, strong }
  const loadSugg = async (list) => {
    if (!catmap) catmap = await loadCatmap(true);
    const todo = list.filter((r) => !sugg.has(r.id));
    if (todo.length) {
      const ds = todo.map((r) => r.tx_at.slice(0, 10)).sort();
      const have = await api(`/ledger?from=${ds[0]}&to=${ds[ds.length - 1]}`).catch(() => []);
      for (const r of todo) {
        const L = smsLedger(r);
        const same = have.filter((x) => x.date === r.tx_at.slice(0, 10) && x.amount === r.amount && x.type === L.type);
        if (!same.length) continue;
        const strong =
          same.find((x) =>
            isCard(r) ? L.account && x.account === L.account : !!L.account && x.account === L.account,
          ) || null;
        const m = strong || same[0];
        dupe.set(r.id, { title: m.title || "", account: m.account || "", strong: !!strong });
      }
    }
    const { suggestCategory } = await import("./bankparse.js");
    for (const r of list) {
      if (sugg.has(r.id)) continue;
      const L = smsLedger(r);
      const g = L.cancel
        ? { category: "환불" }
        : suggestCategory(
            {
              out: L.type === "expense" ? r.amount : 0,
              in: L.type === "income" ? r.amount : 0,
              memo: r.merchant || "",
            },
            catmap,
            false,
          );
      sugg.set(r.id, g.category || "미분류");
      if (!dupe.has(r.id)) pickOn.add(r.id); // 이미 있는 건 처음부터 체크를 꺼 둬요
    }
  };
  // 나눠 쓰는 카드 지출 중 지난번 대부분 회사로 넣은 가게 (넣을 때 회사로 들어가요)
  const coOf = (r) => {
    const L = smsLedger(r);
    if (!isSplitAccount(L.account) || L.type !== "expense" || !catmap) return null;
    const g = suggestScope(L.title, catmap);
    return g && g.company ? g : null;
  };
  const draw = (list) => {
    body.innerHTML = list.length
      ? `${
          f
            ? ""
            : `<div class="sms-bulk"><label><input type="checkbox" data-all ${list.every((r) => pickOn.has(r.id)) ? "checked" : ""}> 모두</label>
          <span class="sms-bbtn"><button type="button" class="btn primary" data-act="bulk">✓ 고른 ${list.filter((r) => pickOn.has(r.id)).length}건 가계부에 넣기</button>
          <button type="button" class="btn" data-act="bulk-ignore">고른 ${list.filter((r) => pickOn.has(r.id)).length}건 무시</button></span></div>
          <p class="sms-empty" style="margin-top:0">분류와 🏢 회사 표시는 지난 가계부의 같은·비슷한 이름을 보고 추천했어요(회사는 지난 2번 이상 중 절반 넘게 회사였던 가게). <b>⚠️ 이미 있음 / ❔ 비슷한 내역</b>은 같은 날·같은 금액이 가계부에 있어서 체크를 꺼 뒀어요. 다른 거래가 맞으면 체크해서 넣으면 돼요.${list.some((r) => dupe.has(r.id)) ? ` <button type="button" class="btn sm" data-act="dupe-ignore">⚠️❔ ${list.filter((r) => dupe.has(r.id)).length}건 모두 무시</button>` : ""}</p>`
        }
        <div class="sms-list">${list
          .map(
            (
              r,
            ) => `<div class="sms-row">${f ? "" : `<input type="checkbox" class="sms-ck" data-ck="${r.id}" ${pickOn.has(r.id) ? "checked" : ""}>`}<button type="button" class="sms-item" data-sms="${r.id}">
              <b>${isCard(r) ? `💳 ${r.kind === "승인" ? "" : "취소 · "}${esc(r.merchant || r.bank || "카드")} <small class="sms-card">${esc(cardLabel(r))}${cardMap()[cardKey(r)] ? `→${esc(cardMap()[cardKey(r)])}` : ""}</small>` : `${r.kind === "입금" ? "💰 입금" : "💸 출금"} · ${esc(r.merchant || "새마을금고")}`}${sugg.has(r.id) ? ` <small class="sms-cat">${esc(sugg.get(r.id))}</small>` : ""}${coOf(r) ? ` <small class="sms-cat" title="${esc(coOf(r).why)}">🏢 회사</small>` : ""}</b>
              <span>${esc(r.tx_at.replace("T", " "))} · ${won(r.amount)}원${r.balance != null ? ` · ${isCard(r) ? "누적" : "잔액"} ${won(r.balance)}원` : ""}</span>
              ${dupe.has(r.id) ? `<em class="sms-dupe ${dupe.get(r.id).strong ? "strong" : ""}">${dupe.get(r.id).strong ? "⚠️ 가계부에 이미 있음" : "❔ 비슷한 내역 있음"}: ${esc(dupe.get(r.id).title)}${dupe.get(r.id).account ? ` · ${esc(dupe.get(r.id).account)}` : ""}</em>` : ""}</button>
              <button type="button" class="sms-ignore" data-ignore="${r.id}">무시</button></div>`,
          )
          .join("")}</div>`
      : '<p class="sms-empty">가져올 문자가 없어요. ⚙ 카드·은행 문자에서 고른 카드사·은행 문자가 오면 여기에 자동으로 쌓여요.</p>';
    body.insertAdjacentHTML(
      "beforeend",
      `<details class="sms-paste" ${list.length ? "" : "open"}><summary>📁 지난 문자 파일로 한꺼번에 넣기</summary>
        <div class="sms-range"><label>언제부터<input type="date" name="smsx-from"></label><label>언제까지<input type="date" name="smsx-to"></label></div>
        <p class="sms-empty" style="margin:0">비워 두면 전체 기간이에요. 고른 날짜 사이에 받은 것만 넣어요.</p>
        <label class="sms-skip"><input type="checkbox" name="smsx-skip" checked> 가계부에 이미 있는 건 빼고 넣기 (같은 날·같은 금액·같은 계좌/카드)</label>
        <div class="sms-files">
          <button type="button" class="btn wide" data-act="smsk">💬 카카오톡 대화 파일(.txt)</button>
          <button type="button" class="btn wide" data-act="smsx">📁 문자 백업 파일(.xml)</button>
        </div>
        <input type="file" name="smsk" accept=".txt,text/plain,.zip,application/zip,*/*" hidden>
        <input type="file" name="smsx" accept=".xml,text/xml,application/xml,*/*" hidden>
        <p class="sms-empty smsx-msg"></p>
        <details class="sms-how"><summary>💬 카카오톡 대화 파일 만드는 법</summary>
          <ol class="sms-empty" style="padding-left:18px;margin:6px 0">
            <li>카카오톡에서 은행·카드 알림이 온 <b>채팅방</b>(예: 삼성카드, 새마을금고, 또는 문자를 모아 둔 나와의 채팅)을 열어요.</li>
            <li>오른쪽 위 <b>☰</b> → 아래 <b>⚙ 설정</b>(톱니) → <b>대화 내용 내보내기</b> → <b>텍스트만 보내기</b>.</li>
            <li>보낼 곳에서 <b>내 파일에 저장</b>(또는 '파일로 저장', 'Drive' 말고 휴대폰)을 골라요. <b>KakaoTalk_….txt</b> 파일이 생겨요.</li>
            <li>위 <b>💬 카카오톡 대화 파일</b> 버튼으로 그 파일을 골라요.</li>
          </ol></details>
        <details class="sms-how"><summary>📁 문자 백업 파일 만드는 법</summary>
          <ol class="sms-empty" style="padding-left:18px;margin:6px 0">
            <li>Play 스토어에서 <b>SMS Backup &amp; Restore</b>(SyncTech) 설치 (무료)</li>
            <li>앱 열기 → <b>백업 설정</b>(Set up a backup) → <b>메시지</b>만 켜기(통화 기록 끔) → 저장 위치 <b>내 휴대폰</b>(로컬) → <b>지금 백업</b></li>
            <li>위 <b>📁 문자 백업 파일</b> 버튼으로 <b>sms-….xml</b> 파일을 골라요 (보통 내 파일 → SMSBackupRestore 폴더)</li>
          </ol></details>
      </details>
      ${list.length ? '<button type="button" class="btn danger wide sms-clear" data-act="sms-clear">🗑 받은 문자 목록 모두 지우기 (가계부에 넣은 것은 그대로)</button>' : ""}
      <p class="sms-empty sms-last" style="margin-top:10px">마지막으로 휴대폰에서 받은 문자 확인 중…</p>`,
    );
    // 문자 전달 앱이 잘 보내고 있는지: 서버가 마지막으로 받은 문자
    api("/sms/last")
      .then((x) => {
        const el = body.querySelector(".sms-last");
        if (!el) return;
        if (!x || !x.at) return (el.textContent = "아직 휴대폰(문자 전달 앱)에서 받은 문자가 없어요.");
        const d = new Date(x.at * 1000);
        el.textContent = `마지막으로 휴대폰에서 받은 문자: ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} · ${x.ok ? "은행·카드 문자 ✓" : "은행·카드 문자 아님"} · "${x.head}"`;
      })
      .catch(() => {});
  };
  if (!f) await loadSugg(rows).catch(() => {});
  draw(rows);
  const sheet = openSheet({ title: "문자에서 가져오기", body });
  // 파일로 한꺼번에: 카카오톡 대화(.txt) 또는 문자 백업(.xml)
  body.addEventListener("change", async (e) => {
    const inp = e.target.closest('[name="smsx"], [name="smsk"]');
    if (!inp || !inp.files[0]) return;
    const kakao = inp.name === "smsk";
    const msg = body.querySelector(".smsx-msg");
    const from = body.querySelector('[name="smsx-from"]').value;
    const to = body.querySelector('[name="smsx-to"]').value;
    const skip = body.querySelector('[name="smsx-skip"]').checked;
    try {
      msg.textContent = "파일 읽는 중… (크면 1분쯤 걸려요)";
      let items = kakao
        ? await scanKakao(inp.files[0])
        : await scanSmsXml(inp.files[0], (n) => (msg.textContent = `읽는 중… 은행·카드 문자 ${n}건`));
      inp.value = "";
      const all = items.length;
      const kd = (ts) => new Date(ts + 9 * 3600e3).toISOString().slice(0, 10);
      items = items.filter((x) => (!from || kd(x.ts) >= from) && (!to || kd(x.ts) <= to));
      if (!all)
        return (msg.textContent = kakao
          ? "이 대화 파일에서 새마을금고·삼성카드 내역을 찾지 못했어요. 알림 모양이 문자와 다르면 그 메시지를 캡처해서 알려 주세요."
          : "새마을금고·삼성카드 문자를 찾지 못했어요. 백업할 때 메시지(MMS 포함)가 켜져 있었는지 확인해 주세요.");
      if (!items.length)
        return (msg.textContent = `은행·카드 내역 ${all}건 중 고른 기간(${from || "처음"} ~ ${to || "끝"})에 받은 게 없어요.`);
      const before = new Set(rows.map((r) => r.id));
      let found = 0;
      let saved = 0;
      for (let i = 0; i < items.length; i += 500) {
        msg.textContent = `넣는 중… ${Math.min(items.length, i + 500)}/${items.length}`;
        const r = await api("/sms/paste", send("POST", { items: items.slice(i, i + 500) }));
        found += r.found;
        saved += r.saved;
      }
      rows = await api("/sms?status=new");
      await loadSugg(rows).catch(() => {});
      // 가계부에 이미 있는 건 빼기: 이번에 새로 들어온 것 중 '이미 있음'은 바로 무시로
      let skipped = 0;
      if (skip) {
        const done = rows.filter((r) => !before.has(r.id) && dupe.has(r.id) && dupe.get(r.id).strong);
        if (done.length) {
          await api("/sms/status", send("POST", { ids: done.map((r) => r.id), status: "ignored" }));
          rows = rows.filter((r) => !done.includes(r));
          skipped = done.length;
        }
      }
      draw(rows);
      const m2 = body.querySelector(".smsx-msg");
      if (m2)
        m2.textContent = `은행·카드 내역 ${all}건 중 기간 안 ${found}건 → 새로 ${saved - skipped}건 목록에 넣었어요${found - saved ? ` · 이미 받은 ${found - saved}건` : ""}${skipped ? ` · 가계부에 이미 있는 ${skipped}건 뺌` : ""}.`;
      const det = body.querySelector(".sms-paste");
      if (det) det.open = true;
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  body.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="smsx"]')) return body.querySelector('[name="smsx"]').click();
    if (e.target.closest('[data-act="smsk"]')) return body.querySelector('[name="smsk"]').click();
    const ck = e.target.closest("[data-ck]");
    if (ck) {
      const id = Number(ck.dataset.ck);
      ck.checked ? pickOn.add(id) : pickOn.delete(id);
      return draw(rows);
    }
    const all = e.target.closest("[data-all]");
    if (all) {
      rows.forEach((r) => (all.checked ? pickOn.add(r.id) : pickOn.delete(r.id)));
      return draw(rows);
    }
    const dig = e.target.closest('[data-act="dupe-ignore"]');
    if (dig) {
      const pick = rows.filter((r) => dupe.has(r.id));
      try {
        await busy(dig, () => api("/sms/status", send("POST", { ids: pick.map((r) => r.id), status: "ignored" })));
        toast(`이미 있던 ${pick.length}건을 무시했어요`);
        rows = rows.filter((r) => !dupe.has(r.id));
        draw(rows);
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const bign = e.target.closest('[data-act="bulk-ignore"]');
    if (bign) {
      const pick = rows.filter((r) => pickOn.has(r.id));
      if (!pick.length) return toast("고른 문자가 없어요.");
      try {
        await busy(bign, () => api("/sms/status", send("POST", { ids: pick.map((r) => r.id), status: "ignored" })));
        toast(`${pick.length}건을 무시했어요`);
        rows = rows.filter((r) => !pickOn.has(r.id));
        draw(rows);
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const clr = e.target.closest('[data-act="sms-clear"]');
    if (clr) {
      if (
        !(await confirmSheet(
          "아직 가계부에 안 넣은 문자와 무시한 문자를 모두 지울까요? 가계부에 넣은 문자는 남아요(다시 들어오지 않게).",
          { ok: "모두 지우기", danger: true },
        ))
      )
        return;
      try {
        const r = await busy(clr, () => api("/sms/clear", send("POST", {})));
        toast(`${r.deleted}건을 지웠어요. 백업 파일을 다시 넣어도 돼요.`);
        rows = [];
        sugg.clear();
        pickOn.clear();
        draw(rows);
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const bulk = e.target.closest('[data-act="bulk"]');
    if (bulk) {
      const pick = rows.filter((r) => pickOn.has(r.id));
      if (!pick.length) return toast("고른 문자가 없어요.");
      try {
        let ins = 0;
        let dup = 0;
        await busy(bulk, async () => {
          const map = await askCards(pick); // 처음 보는 카드 번호는 어느 카드인지 물어봐요
          // 겹치는 건 목록에서 미리 체크를 꺼 뒀어요. 체크된 건 직접 고른 거라 그대로 넣어요.
          const todo = pick;
          for (let i = 0; i < todo.length; i += 300) {
            const part = todo.slice(i, i + 300);
            const r = await api(
              "/ledger/bulk",
              send("POST", {
                rows: part.map((x) => {
                  const L = smsLedger(x, map);
                  return {
                    id: `sms-${String(x.id).padStart(8, "0")}`,
                    date: x.tx_at.slice(0, 10),
                    type: L.type,
                    method: L.method,
                    title: L.title.slice(0, 100),
                    amount: x.amount,
                    account: L.account,
                    category: sugg.get(x.id) || "미분류",
                    who: "",
                    // 나눠 쓰는 카드: 지난번 같은 가게를 대부분 회사로 넣었으면 회사, 아니면 개인 (나중에 그 줄에서 🏢로 바꿔요)
                    scope: isSplitAccount(L.account)
                      ? L.type === "expense" && (suggestScope(L.title, catmap) || {}).company
                        ? "company"
                        : "personal"
                      : "",
                    memo: `${isCard(x) ? `${cardLabel(x)} 문자` : `${x.bank || "은행"} 문자`} ${x.tx_at.slice(11, 16)}${x.balance != null ? ` · ${isCard(x) ? "누적" : "잔액"} ${won(x.balance)}원` : ""}`,
                  };
                }),
              }),
            );
            ins += r.inserted;
            dup += r.duplicate;
          }
          await api("/sms/status", send("POST", { ids: pick.map((r) => r.id), status: "saved" }));
        });
        toast(`가계부에 ${ins}건 넣었어요${dup ? ` (이미 있던 ${dup}건 건너뜀)` : ""}`, { ms: 4000 });
        dataChanged("ledger");
        rows = rows.filter((r) => !pickOn.has(r.id));
        draw(rows);
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const ig = e.target.closest("[data-ignore]");
    if (ig) {
      try {
        await api(`/sms/${ig.dataset.ignore}`, send("PUT", { status: "ignored" }));
        rows = rows.filter((r) => String(r.id) !== ig.dataset.ignore);
        draw(rows);
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const pick = e.target.closest("[data-sms]");
    if (!pick) return;
    const r = rows.find((x) => String(x.id) === pick.dataset.sms);
    if (!r) return;
    if (isCard(r)) {
      try {
        await askCards([r]);
      } catch (err) {
        return toast(err.message);
      }
    }
    closeSheet(sheet);
    if (f) fillFromSms(f, st, sync, r);
    else setTimeout(() => openMoneyForm({ date: r.tx_at.slice(0, 10), sms: r }), 450); // 닫는 '뒤로가기'가 끝난 뒤 열어요
  });
}

// 문자 내용으로 입력 화면을 채웁니다. 출금은 지출, 입금은 수입으로 넣고,
// 결제수단은 '현금'(계좌이체 포함), 계좌는 문자의 은행 이름과 같은 계좌로 둡니다.
function fillFromSms(f, st, sync, r) {
  const el = (n) => f.elements[n];
  const L = smsLedger(r);
  st.type = L.type;
  st.category = L.cancel ? "환불" : "";
  st.method = L.method;
  st.account = L.account;
  st.smsId = r.id;
  el("amount").value = won(r.amount);
  el("title").value = L.title;
  el("date").value = r.tx_at.slice(0, 10);
  sync();
  el("title").dispatchEvent(new Event("input")); // 제목을 보고 분류 추천
  toast(`${isCard(r) ? `카드 ${r.kind}` : r.kind} 내용을 채웠어요. 분류를 고르고 저장해 주세요.`, { ms: 4000 });
}

function showError(form, msg) {
  const p = $(".form-error", form);
  p.textContent = msg;
  p.hidden = false;
  p.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// 삭제 (반복 항목이면 이번 것만 / 이번 달부터 반복 끝내기)
export async function deleteEntry(x) {
  const name = x.title || x.category || "이 항목";
  let scope = "one";
  if (x.repeat_id && x.repeat_on) {
    const k = await chooseSheet(
      `'${name}'은(는) 매월 반복 항목이에요.`,
      [
        { key: "one", label: "이번 달 것만 삭제" },
        { key: "future", label: "이번 달부터 반복 끝내기", danger: true },
      ],
      { title: "삭제" },
    );
    if (!k) return false;
    scope = k;
  } else {
    const ok = await confirmSheet(`'${name}' ${won(x.amount)}원 항목을 삭제할까요?`, { ok: "삭제", danger: true });
    if (!ok) return false;
  }
  try {
    await api(`/ledger/${encodeURIComponent(x.id)}?scope=${scope}`, { method: "DELETE" });
    toast("삭제했어요");
    dataChanged("ledger");
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
}

/* ================= 카드·계좌 이름 추가 ================= */
// 저장한 이름을 돌려줍니다. (지우면 '', 취소하면 null)
export function openAccountForm(acc = null) {
  injectStyle("ledger-css", CSS);
  return new Promise((resolve) => {
    let result = null;
    let kind = acc ? acc.kind : "credit";
    const f = document.createElement("form");
    f.className = "form";
    f.noValidate = true;
    f.innerHTML = `
      <label class="field"><span>이름</span><input name="name" maxlength="40" placeholder="예: 신한카드, 우리은행 통장" autocomplete="off" value="${esc(acc ? acc.name : "")}"></label>
      <div class="field"><span>종류</span><div class="seg kind-seg"><button type="button" data-kind="credit">신용카드</button><button type="button" data-kind="check">체크카드·계좌</button></div>
        <p class="hint">신용카드만 '카드정산 합계'에 들어가요.</p></div>
      <label class="check"><input type="checkbox" name="split"${acc ? (acc.split ? " checked" : "") : ""}> 쓸 때마다 개인/회사 나눠 기록 (예: 삼성1, 삼성4)</label>
      <p class="hint">켜 두면 이 카드로 입력할 때 '개인'·'회사' 중 하나를 골라야 하고, 달력 아래 '정산-삼성카드'에 회사·개인 지출이 따로 나와요.</p>
      <label class="field"><span>주인 <small style="font-weight:500;color:var(--ink-3)">문자 입력 창은 주인 폰에만 떠요</small></span><select name="owner">
        <option value="">관리자</option>${(store.members || []).map((m) => `<option value="${esc(m.id)}"${acc && acc.owner === m.id ? " selected" : ""}>${esc(m.emoji || "")} ${esc(m.name)}</option>`).join("")}</select></label>
      <p class="form-error" role="alert" hidden></p>
      <div class="btn-row">${acc ? '<button type="button" class="btn danger" data-act="acc-del">삭제</button>' : ""}<button type="submit" class="btn primary">저장</button></div>`;
    const sheet = openSheet({
      title: acc ? "카드·계좌 수정" : "카드·계좌 추가",
      body: f,
      className: "sheet-small",
      onClose: () => resolve(result),
    });
    const sync = () =>
      $$(".kind-seg button", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)));
    f.addEventListener("click", (e) => {
      const k = e.target.closest("[data-kind]");
      if (k) {
        kind = k.dataset.kind;
        sync();
      }
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = f.elements.name.value.trim();
      if (!name) return showError(f, "이름을 입력해 주세요.");
      const btn = f.querySelector('button[type="submit"]');
      await busy(btn, async () => {
        try {
          const split = f.elements.split.checked;
          const owner = f.elements.owner.value;
          if (acc) await api(`/accounts/${encodeURIComponent(acc.id)}`, send("PUT", { name, kind, split, owner }));
          else await api("/accounts", send("POST", { name, kind, split, owner }));
          await reloadAccounts();
          result = name;
          closeSheet(sheet);
          if (acc && acc.name !== name) dataChanged("ledger");
        } catch (err) {
          showError(f, err.message);
        }
      });
    });
    f.querySelector('[data-act="acc-del"]')?.addEventListener("click", async () => {
      const ok = await confirmSheet(`'${acc.name}'을(를) 목록에서 지울까요? 이미 기록된 가계부 항목은 그대로 남아요.`, {
        ok: "지우기",
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/accounts/${encodeURIComponent(acc.id)}`, { method: "DELETE" });
        await reloadAccounts();
        result = "";
        closeSheet(sheet);
      } catch (err) {
        showError(f, err.message);
      }
    });
    // 새로 만들 때 이름이 삼성1·삼성4면 개인/회사 나누기를 미리 켜요.
    if (!acc)
      f.elements.name.addEventListener(
        "input",
        () => (f.elements.split.checked = /삼성\s*[14]$/.test(f.elements.name.value.trim())),
      );
    sync();
    setTimeout(() => f.elements.name.focus(), 250);
  });
}

// 설정 화면에서 쓰는 카드·계좌 목록 (추가/수정/삭제)
export function renderAccountsSection(container, onChange) {
  injectStyle("ledger-css", CSS);
  const draw = () => {
    container.innerHTML = `
      <ul class="list">${
        store.accounts
          .map(
            (
              a,
            ) => `<li class="acct-row"><span class="row-main"><b>${esc(a.name)}</b><small>${a.kind === "check" ? "체크카드·계좌 (카드정산 제외)" : "신용카드 (카드정산 포함)"}</small></span>
            <button type="button" class="btn sm" data-acc-edit="${esc(a.id)}">수정</button>
            <button type="button" class="btn sm danger" data-acc-del="${esc(a.id)}">삭제</button></li>`,
          )
          .join("") ||
        '<li class="hint" style="padding:8px 0">아직 없어요. 가계부 입력 화면에서도 추가할 수 있어요.</li>'
      }</ul>
      <button type="button" class="btn wide" data-act="acc-add">${ICON.plus}카드·계좌 추가</button>`;
  };
  container.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="acc-add"]')) {
      if (await openAccountForm()) (draw(), onChange && onChange());
      return;
    }
    const ed = e.target.closest("[data-acc-edit]");
    if (ed) {
      const a = store.accounts.find((x) => x.id === ed.dataset.accEdit);
      if (a && (await openAccountForm(a))) (draw(), onChange && onChange());
      return;
    }
    const del = e.target.closest("[data-acc-del]");
    if (del) {
      const a = store.accounts.find((x) => x.id === del.dataset.accDel);
      if (!a) return;
      const ok = await confirmSheet(`'${a.name}'을(를) 목록에서 지울까요? 이미 기록된 가계부 항목은 그대로 남아요.`, {
        ok: "지우기",
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/accounts/${encodeURIComponent(a.id)}`, { method: "DELETE" });
        await reloadAccounts();
        draw();
        if (onChange) onChange();
      } catch (err) {
        toast(err.message);
      }
    }
  });
  draw();
}

/* ================= 기간별 내역 목록 ================= */
// kind: 'expense' | 'income' | 'all',  cardOnly: 신용카드 결제만,  pick: 더 거를 조건(함수), note: 기간 옆 설명
export function openLedgerList({
  title,
  from,
  to,
  kind = "all",
  cardOnly = false,
  pick = null,
  note = "",
  inLabel = "수입",
  outSplit = null,
  period = "",
}) {
  injectStyle("ledger-css", CSS);
  const st = { kind, rows: [], loaded: false, error: "" };
  const sheet = openSheet({ title, className: "ledger-sheet", onClose: () => off() });

  const load = async () => {
    try {
      const rows = await api(`/ledger?from=${from}&to=${to}`);
      st.rows = (cardOnly ? rows.filter(isCardSettle) : rows).filter((x) => !pick || pick(x));
      st.error = "";
    } catch (err) {
      st.error = err.message;
    }
    st.loaded = true;
    render();
  };
  const off = onDataChanged((what) => {
    if (what === "ledger" || what === "all") load();
  });

  const render = () => {
    const sum = sumOf(st.rows);
    const shown = st.rows.filter((x) => st.kind === "all" || x.type === st.kind);
    const groups = new Map();
    for (const x of shown) {
      if (!groups.has(x.date)) groups.set(x.date, []);
      groups.get(x.date).push(x);
    }
    const today = todayStr();
    const label = { expense: "지출", income: inLabel, all: "전체" }[st.kind];
    // 지출 나눠 보기 (예: 카드 / 계좌)
    let outSub = "";
    if (outSplit) {
      const by = new Map();
      for (const x of st.rows) if (x.type !== "income") by.set(outSplit(x), (by.get(outSplit(x)) || 0) + x.amount);
      outSub = [...by.entries()].map(([k, v]) => `${k} ${won(v)}`).join(" · ");
    }
    sheet.body.innerHTML = `
      <p class="ll-period">${period ? esc(period) : `${fmtMDW(from)} ~ ${fmtMDW(to)}`}${note ? ` · ${esc(note)}` : cardOnly ? " · 신용카드 결제만" : ""}</p>
      <div class="ll-sum" role="group" aria-label="보기 고르기">
        <button type="button" data-kind="expense" aria-pressed="${st.kind === "expense"}"><span>지출</span><b class="num amt-out">${won(sum.out)}</b>${outSub ? `<small class="ll-sub">${esc(outSub)}</small>` : ""}</button>
        <button type="button" data-kind="income" aria-pressed="${st.kind === "income"}"><span>${esc(inLabel)}</span><b class="num amt-in">${won(sum.inc)}</b></button>
        <button type="button" data-kind="all" aria-pressed="${st.kind === "all"}"><span>합계</span><b class="num ${sum.net < 0 ? "amt-out" : sum.net > 0 ? "amt-in" : ""}">${signedWon(sum.net)}</b></button>
      </div>
      ${st.error ? `<p class="form-error">${esc(st.error)}</p>` : ""}
      ${!st.loaded ? '<p class="hint">불러오는 중...</p>' : ""}
      ${st.loaded && !shown.length && !st.error ? `<p class="ll-empty">이 기간에 ${label} 내역이 없어요.</p>` : ""}
      ${[...groups.entries()]
        .map(([d, items]) => {
          const s = sumOf(items);
          return `<section class="ll-day"><h4><span>${fmtMDW(d)}${d > today ? ' <em class="tag-plan">예정</em>' : ""}</span>
            <span class="num">${s.out ? `<span class="amt-out">${won(s.out)}</span>` : ""}${s.out && s.inc ? " · " : ""}${s.inc ? `<span class="amt-in">${won(s.inc)}</span>` : ""}</span></h4>
            <ul class="list">${items.map(rowHtml).join("")}</ul></section>`;
        })
        .join("")}`;
  };

  sheet.body.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-kind]");
    if (k) {
      st.kind = k.dataset.kind;
      return render();
    }
    const co = e.target.closest("[data-co]");
    if (co)
      return toggleCompany(
        st.rows.find((r) => r.id === co.dataset.co),
        co,
      );
    const ed = e.target.closest("[data-edit]");
    if (ed) {
      const x = st.rows.find((r) => r.id === ed.dataset.edit);
      if (x) openMoneyForm({ date: x.date, entry: x });
      return;
    }
    const del = e.target.closest("[data-del]");
    if (del) {
      const x = st.rows.find((r) => r.id === del.dataset.del);
      if (x) deleteEntry(x);
    }
  });

  render();
  load();
  return sheet;
}

// 한 줄: 제목(분류·카드·누구) | 금액 | 수정 삭제
// 어디서 들어온 내역인지: 📩 문자 · ✍️ 직접 · 💻 카드 엑셀(PC) · 🏦 통장 엑셀 · 🔁 매월 반복
const SRC_ICON = { sms: "📩", manual: "✍️", card: "💻", bank: "🏦", repeat: "🔁" };
const SRC_NAME = {
  sms: "문자로 넣은 내역",
  manual: "직접 넣은 내역",
  card: "카드 이용내역 엑셀(PC)로 넣은 내역",
  bank: "통장 거래내역으로 넣은 내역",
  repeat: "매월 반복",
};
export function rowHtml(x) {
  injectStyle("ledger-css", CSS); // 날짜 화면에서 처음 그릴 때도 모양이 맞게
  const scope = x.scope === "company" ? "회사" : x.scope === "personal" ? "개인" : "";
  const meta = [
    x.title ? x.category : "",
    x.method === "현금" ? ["현금", x.account].filter(Boolean).join("·") : x.account,
    scope,
    x.repeat_on ? "매월" : "",
    Number(x.inst_months) > 0 ? `할부 ${x.inst_months}개월` : "",
    Number(x.points) > 0 ? `포인트 ${won(x.points)}` : "",
    x.appr ? `승인 ${x.appr}` : "",
  ].filter(Boolean);
  const src = SRC_ICON[x.src] || "";
  const cancel = Number(x.canceled) > 0;
  const part = !cancel && Number(x.orig_amount) > 0 && Number(x.orig_amount) !== Number(x.amount);
  const sign = x.type === "income" ? "+" : "";
  const amt = cancel
    ? `<s>${sign}${won(x.orig_amount)}</s> <small>취소</small>`
    : part
      ? `<s class="lrow-orig">${won(x.orig_amount)}</s> ${sign}${won(x.amount)}`
      : `${sign}${won(x.amount)}`;
  return `<li class="lrow${cancel ? " cancel" : ""}">
    <span class="lrow-main"><b>${esc(x.title || x.category || "미분류")}</b><small>${src ? `<span class="lrow-src" title="${esc(SRC_NAME[x.src])}">${src}</span> ` : ""}${esc(meta.join(" · "))}${part ? " · 부분 취소" : ""}</small></span>
    <b class="lrow-amt num ${x.type === "income" ? "amt-in" : "amt-out"}">${amt}</b>
    ${can("edit") ? `<span class="lrow-btns">${isSplitAccount(x.account) && x.type === "expense" ? `<button type="button" class="btn sm co-btn" data-co="${esc(x.id)}" aria-pressed="${x.scope === "company"}" title="회사 사용분이면 눌러요">🏢</button>` : ""}<button type="button" class="btn sm" data-edit="${esc(x.id)}">수정</button><button type="button" class="btn sm danger" data-del="${esc(x.id)}">삭제</button></span>` : ""}
  </li>`;
}

// 목록에서 🏢 눌러 회사 ↔ 개인 (삼성1·삼성4처럼 나눠 쓰는 카드)
export async function toggleCompany(x, btn) {
  if (!x) return;
  const next = x.scope === "company" ? "personal" : "company";
  try {
    btn.disabled = true;
    await api(`/ledger/${encodeURIComponent(x.id)}/scope`, send("PUT", { scope: next }));
    x.scope = next;
    catmapP = null; // 고친 회사/개인도 다음 추천에 쓰여요
    const li = btn.closest(".lrow");
    if (li) li.outerHTML = rowHtml(x); // '회사/개인' 글자까지 새로 그려요
    toast(next === "company" ? "회사 사용분으로 바꿨어요" : "개인으로 바꿨어요", { ms: 1500 });
    dataChanged("ledger");
  } catch (err) {
    toast(err.message);
  } finally {
    if (btn.isConnected) btn.disabled = false;
  }
}

/* ================= 스타일 ================= */
const CSS = `
.money-form .cf-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.money-form .cf-grid label{display:grid;gap:3px;font-size:12.5px;color:var(--ink-3)}.money-form .cf-grid input,.money-form .cf-grid select{min-height:40px;width:100%}
.seg.big button{min-height:48px;font-size:16px}
.co-btn{opacity:.45;filter:grayscale(1)}
.co-btn[aria-pressed="true"]{opacity:1;filter:none;border-color:var(--violet);background:var(--violet-tint)}
.money-form .type-seg button[data-type="expense"][aria-pressed="true"]{color:var(--out)}
.money-form .type-seg button[data-type="income"][aria-pressed="true"]{color:var(--sat)}
.money-form .amount-wrap input{color:var(--out)}
.money-form.is-income .amount-wrap input{color:var(--sat)}
.amount-wrap{display:flex;align-items:center;gap:8px}
.amount-wrap input{font-size:26px;font-weight:600;text-align:right}
.amount-wrap span{font-weight:600}
.chip.acct small{font-size:11px;color:var(--ink-3);margin-left:2px}
.chip.acct.editing{border-style:dashed}
.chip .x{font-size:17px;line-height:1;color:var(--sun);margin-left:2px}
.chip.add{border-style:dashed;color:var(--ink-2)}
.chips.sorting .chip[data-id]{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.chip.dragging{opacity:.55;outline:2px dashed var(--jade);outline-offset:2px;transform:scale(1.05)}
.sort-hint{margin:6px 0 0}
.cat-pick{appearance:none;display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:6px 12px;border:1px solid var(--rule-strong);border-radius:12px;background:var(--sheet);color:var(--ink);font:inherit;cursor:pointer;text-align:left}
.cat-now{font-size:16px;font-weight:700;padding:2px 10px;border-radius:999px;background:var(--jade-tint);color:var(--jade);white-space:nowrap}
.cat-now.none{background:var(--paper);color:var(--ink-3)}
.cat-pick small{color:var(--ink-3);font-size:12.5px}
.cat-panel{margin-top:8px}
.chip.ghost{border-color:transparent;background:transparent;color:var(--ink-2);text-decoration:underline;text-underline-offset:3px}
.rep-check{align-items:flex-start;line-height:1.45}
.rep-check input{margin-top:1px}
.rep-check small{color:var(--ink-3)}

.ll-period{margin:0 0 10px;font-size:14px;color:var(--ink-2)}
.ll-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:6px}
.ll-sum button{appearance:none;display:grid;gap:0;justify-items:start;padding:9px 11px;border:1px solid var(--rule);border-radius:12px;background:var(--paper);cursor:pointer;text-align:left;color:var(--ink);font:inherit;min-width:0}
.ll-sum button span{font-size:12.5px;color:var(--ink-2);font-weight:600}
.ll-sum button b{font-size:18px;font-weight:600;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ll-sum button[aria-pressed="true"]{border-color:var(--ink);background:var(--sheet);box-shadow:0 0 0 1px var(--ink)}
.ll-empty{color:var(--ink-3);margin:20px 0}
.ll-day{margin-top:14px}
.ll-day h4{display:flex;justify-content:space-between;gap:8px;margin:0;padding:6px 0;font-size:14px;font-weight:700;border-bottom:2px solid var(--ink)}
.ll-day h4 .num{font-size:15px;font-weight:600}
.tag-plan{font-style:normal;font-size:11px;font-weight:700;color:var(--ink-2);background:var(--paper);border:1px solid var(--rule-strong);border-radius:6px;padding:0 5px;margin-left:4px}
.lrow{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--rule)}
.lrow-main{flex:1;min-width:0;display:grid;gap:1px}
.lrow-main b{font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lrow-main small{font-size:12.5px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lrow-amt{font-size:17px;font-weight:600;white-space:nowrap}
.lrow-amt s,.lrow-orig{font-size:12.5px;font-weight:500;color:var(--ink-3)}
.lrow.cancel .lrow-main b{text-decoration:line-through;color:var(--ink-3)}
.lrow.cancel .lrow-amt{color:var(--ink-3)}
.lrow.cancel .lrow-amt s{font-size:15px}
.lrow-src{font-size:12px}
.ll-sub{display:block;font-size:11px;color:var(--ink-3);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow-btns{display:flex;gap:4px;flex:0 0 auto}
.lrow-btns .btn{padding:0 9px;min-height:34px;font-size:13.5px}
.acct-row{display:flex;align-items:center;gap:6px;padding:9px 0;border-bottom:1px solid var(--rule)}
.acct-row .row-main{flex:1;min-width:0;display:grid}
.acct-row small{font-size:12.5px;color:var(--ink-2)}
`;

// 예전 형식(새마을금고·삼성카드) + ⚙ 카드·은행 문자에서 고른 형식
const smsRe = () => {
  let fm = [];
  try {
    fm = JSON.parse((store.settings && store.settings.sms_formats) || "[]");
  } catch {}
  const parts = [
    "새마을금고",
    "삼성\\s*\\d{4}\\s*(승인|취소)",
    ...(Array.isArray(fm) ? fm.map((f) => `(?:${f.match})`) : []),
  ];
  try {
    return new RegExp(parts.join("|"));
  } catch {
    return /새마을금고|삼성\s*\d{4}\s*(승인|취소)/;
  }
};
// 'SMS Backup & Restore' 앱의 xml 백업에서 새마을금고·삼성카드 문자만 골라요 (큰 파일도 조금씩 읽어요)
//   <sms body="…" date="밀리초" …/>  ·  <mms date="초" …><parts><part text="…" …/></parts></mms>
async function scanSmsXml(file, onProgress) {
  const out = [];
  const seen = new Set();
  const unesc = (v) =>
    String(v)
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
    return m ? m[1] : null;
  };
  const add = (text, ts) => {
    const t = unesc(text);
    if (!smsRe().test(t)) return;
    const key = `${ts}|${t}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ text: t, ts });
    if (out.length % 200 === 0 && onProgress) onProgress(out.length);
  };
  let mmsTs = 0;
  let buf = "";
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    // 끝난 태그까지만 처리하고, 덜 들어온 마지막 태그는 남겨 둬요
    let cut = done ? buf.length : buf.lastIndexOf("<");
    if (cut < 0) cut = 0;
    const part = buf.slice(0, cut);
    buf = buf.slice(cut);
    for (const m of part.matchAll(/<(sms|mms|part)\b[^>]*>/g)) {
      const tag = m[0];
      if (m[1] === "mms") {
        const d = Number(attr(tag, "date"));
        mmsTs = d < 1e12 ? d * 1000 : d;
      } else if (m[1] === "sms") {
        const b = attr(tag, "body");
        if (b && smsRe().test(b)) add(b, Number(attr(tag, "date")));
      } else {
        const tx = attr(tag, "text");
        if (tx && smsRe().test(tx)) add(tx, mmsTs);
      }
    }
    if (done) break;
  }
  if (onProgress) onProgress(out.length);
  return out;
}

// 카카오톡 '대화 내용 내보내기' 텍스트에서 은행·카드 알림만 골라요
//   안드로이드: --------------- 2026년 10월 21일 화요일 ---------------  /  [삼성카드] [오후 10:00] 내용…
//   PC·아이폰: 2026. 10. 21. 오후 10:00, 삼성카드 : 내용…   (또는 2026년 10월 21일 오후 10:00, …)
async function scanKakao(file) {
  let text;
  if (/\.zip$/i.test(file.name)) {
    const JSZip = await loadZipLib();
    const zip = await JSZip.loadAsync(file);
    const t = Object.values(zip.files).find((x) => !x.dir && /\.txt$/i.test(x.name));
    if (!t) throw new Error("zip 안에 대화 텍스트(.txt)가 없어요.");
    text = await t.async("string");
  } else text = await file.text();
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const msgs = [];
  let day = null;
  let cur = null;
  const ts = (y, mo, d, ap, h, mi) => {
    let H = Number(h) % 12;
    if (ap === "오후") H += 12;
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), H - 9, Number(mi));
  };
  for (const line of lines) {
    let m = line.match(/^-{3,}\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (m) {
      day = [m[1], m[2], m[3]];
      cur = null;
      continue;
    }
    m = line.match(/^\[(.+?)\]\s*\[(오전|오후)\s*(\d{1,2}):(\d{2})\]\s?(.*)$/);
    if (m && day) {
      cur = { ts: ts(...day, m[2], m[3], m[4]), text: m[5] };
      msgs.push(cur);
      continue;
    }
    m = line.match(
      /^(\d{4})[.년]\s*(\d{1,2})[.월]\s*(\d{1,2})[.일]?\s*(오전|오후)\s*(\d{1,2}):(\d{2}),?\s*(.*?)\s*:\s(.*)$/,
    );
    if (m) {
      cur = { ts: ts(m[1], m[2], m[3], m[4], m[5], m[6]), text: m[8] };
      msgs.push(cur);
      continue;
    }
    if (
      /^(\d{4})[.년]\s*(\d{1,2})[.월]\s*(\d{1,2})[.일]?\s*(오전|오후)?\s*\d{1,2}:\d{2}\s*$/.test(line) ||
      /^(\d{4})[.년]\s*\d{1,2}[.월]\s*\d{1,2}[.일]?\s*\S*요일\s*$/.test(line)
    ) {
      cur = null; // 날짜만 있는 줄
      continue;
    }
    if (cur) cur.text += `\n${line}`; // 여러 줄 메시지
  }
  return msgs.filter((x) => smsRe().test(x.text));
}
let zipLibJob = null;
const loadZipLib = () =>
  (zipLibJob ||= new Promise((resolve, reject) => {
    if (window.JSZip) return resolve(window.JSZip);
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    sc.onload = () => resolve(window.JSZip);
    sc.onerror = () => {
      zipLibJob = null;
      reject(new Error("압축 풀기 도구를 받지 못했어요. 인터넷 연결을 확인해 주세요."));
    };
    document.head.appendChild(sc);
  }));
