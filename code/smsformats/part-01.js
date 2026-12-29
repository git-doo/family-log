// smsformats.js — 조각 1 (읽기용으로 편 사본. 원본: server/smsformats.js)
// 이 조각의 이름들: current, reEsc, mountSmsFormats, SF_CSS

// ⚙ 카드·은행 문자: 쓰는 카드사·은행을 고르고, 샘플 문자로 잘 읽는지 확인하고, 틀리면 가르쳐요.
import { $, $$, esc, api, send, store, toast, won, injectStyle } from "./core.js";
import { SMS_PRESETS, parseByFormats, smsTeachChunks } from "./smsparse.js";

const current = () => {
  try {
    const a = JSON.parse((store.settings && store.settings.sms_formats) || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function mountSmsFormats(box) {
  let list = current();
  let sample = "";
  let teach = null; // { f, words, lines }
  const save = async (msg) => {
    try {
      store.settings = await api("/settings", send("PUT", { sms_formats: JSON.stringify(list) }));
      list = current();
      try {
        if (window.LifeLogApp && window.LifeLogApp.setSmsFormats) window.LifeLogApp.setSmsFormats(JSON.stringify(list));
      } catch {}
      if (msg) toast(msg);
    } catch (err) {
      toast(err.message, { sticky: true });
    }
    draw();
  };
  const on = (id) => list.some((f) => f.id === id);
  const presetRow = (p) =>
    `<label class="check"><input type="checkbox" data-preset="${p.id}"${on(p.id) ? " checked" : ""}> ${esc(p.name)}</label>`;
  const result = () => {
    if (!sample.trim())
      return '<p class="hint">카드 결제나 은행 출금 문자를 길게 눌러 복사한 뒤 여기에 붙여 넣어 보세요.</p>';
    const r = parseByFormats(sample, list);
    if (!r)
      return `<p class="sf-bad">❌ 읽지 못했어요. 위에서 이 문자의 카드사·은행을 골랐는지 확인하거나, 아래 <b>직접 추가</b>로 문자에 늘 들어 있는 글자(예: 카드 이름)를 넣어 주세요.</p>`;
    return `<div class="sf-ok"><b>✅ ${esc(r.bank)} · ${esc(r.kind)}</b>
      <div class="sf-grid"><span>금액</span><b>${won(r.amount)}원</b><span>가게·내용</span><b>${esc(r.merchant || "(없음)")}</b><span>날짜</span><b>${esc(r.tx_at)}</b>${r.account ? `<span>카드·계좌</span><b>${esc(r.account)}</b>` : ""}</div>
      <button type="button" class="btn small" data-act="teach" data-fmt="${esc(r.fmt)}">가게 이름이 틀렸어요 (가르치기)</button></div>`;
  };
  const teachHtml = () => {
    if (!teach) return "";
    const multi = teach.lines.length > 1;
    if (!multi)
      return '<p class="hint">한 줄로 오는 문자는 시각 뒤의 말을 가게 이름으로 읽어요. 줄바꿈이 있는 문자를 붙여 넣으면 줄을 골라 가르칠 수 있어요.</p>';
    return `<div class="sf-teach"><p><b>가게 이름이 있는 줄을 눌러 주세요.</b> 다음부터 이 카드사 문자는 그 줄을 가게 이름으로 읽어요.</p>
      ${teach.lines.map((l, n) => `<button type="button" class="sf-line" data-line="${n}">${esc(l)}</button>`).join("")}
      ${teach.f.rule ? '<button type="button" class="btn small" data-act="untaught">가르친 것 지우기 (자동으로 읽기)</button>' : ""}</div>`;
  };
  const draw = () => {
    box.innerHTML = `
      <p class="hint">휴대폰 앱이 문자를 받으면, <b>여기서 고른 카드사·은행 문자만</b> 서버로 보내 가계부에 넣어요. 다른 문자(인증번호·광고·대화)는 휴대폰 밖으로 나가지 않아요.</p>
      <h4 class="feat-h">💳 카드</h4><div class="feat-list tabs">${SMS_PRESETS.filter((p) => p.kind === "card")
        .map(presetRow)
        .join("")}</div>
      <h4 class="feat-h">🏦 은행</h4><div class="feat-list tabs">${SMS_PRESETS.filter((p) => p.kind === "bank")
        .map(presetRow)
        .join("")}</div>
      ${list
        .filter((f) => !SMS_PRESETS.some((p) => p.id === f.id))
        .map(
          (f) =>
            `<div class="sf-custom"><span>✏️ ${esc(f.name)} <small>(${f.kind === "bank" ? "은행" : "카드"} · '${esc(f.match)}')</small></span><button type="button" class="btn small" data-del="${esc(f.id)}">빼기</button></div>`,
        )
        .join("")}
      <h4 class="feat-h">🔍 샘플 문자로 확인</h4>
      <textarea class="sf-sample" rows="5" placeholder="[Web발신]&#10;○○카드(1234)승인 홍*동 12,500원 일시불 12/23 14:05 스타벅스">${esc(sample)}</textarea>
      <div class="sf-result">${result()}</div>
      ${teachHtml()}
      <details class="sf-add"><summary>➕ 목록에 없는 카드·은행 직접 추가</summary>
        <label class="field"><span>이름 (가계부에 보일 이름)</span><input name="sf_name" maxlength="20" placeholder="예: 케이뱅크"></label>
        <label class="field"><span>문자에 늘 들어 있는 글자</span><input name="sf_match" maxlength="40" placeholder="예: 케이뱅크"></label>
        <div class="chips"><label class="check"><input type="radio" name="sf_kind" value="card" checked> 카드</label><label class="check"><input type="radio" name="sf_kind" value="bank"> 은행</label></div>
        <button type="button" class="btn" data-act="add">추가</button>
      </details>`;
    $(".sf-sample", box).addEventListener("input", (e) => {
      sample = e.target.value;
      teach = null;
      $(".sf-result", box).innerHTML = result();
      const t = $(".sf-teach", box);
      if (t) t.remove();
    });
  };
  box.addEventListener("change", (e) => {
    const p = e.target.closest("[data-preset]");
    if (!p) return;
    const pre = SMS_PRESETS.find((x) => x.id === p.dataset.preset);
    if (p.checked) list.push({ id: pre.id, name: pre.name, kind: pre.kind, match: pre.match });
    else list = list.filter((f) => f.id !== pre.id);
    save(p.checked ? `${pre.name} 문자를 받을게요` : `${pre.name} 문자는 이제 안 받아요`);
  });
  box.addEventListener("click", (e) => {
    const t = e.target.closest('[data-act="teach"]');
    if (t) {
      const f = list.find((x) => x.id === t.dataset.fmt) || list[0];
      if (!f) return;
      const c = smsTeachChunks(sample, f);
      teach = { f, lines: c.lines };
      draw();
      return;
    }
    const ln = e.target.closest("[data-line]");
    if (ln && teach) {
      const f = list.find((x) => x.id === teach.f.id);
      f.rule = { type: "line", n: Number(ln.dataset.line) };
      teach = null;
      save(`${f.name}: ${Number(ln.dataset.line) + 1}번째 줄을 가게 이름으로 읽을게요`);
      return;
    }
    if (e.target.closest('[data-act="untaught"]') && teach) {
      const f = list.find((x) => x.id === teach.f.id);
      delete f.rule;
      teach = null;
      save("자동으로 읽게 되돌렸어요");
      return;
    }
    const del = e.target.closest("[data-del]");
    if (del) {
      list = list.filter((f) => f.id !== del.dataset.del);
      save("뺐어요");
      return;
    }
    if (e.target.closest('[data-act="add"]')) {
      const name = $('[name="sf_name"]', box).value.trim();
      const m = $('[name="sf_match"]', box).value.trim();
      const kind = ($('[name="sf_kind"]:checked', box) || {}).value || "card";
      if (!name || !m) return toast("이름과 글자를 넣어 주세요");
      list.push({ id: "c" + Date.now().toString(36), name, kind, match: reEsc(m) });
      save(`${name}을(를) 추가했어요. 샘플 문자로 확인해 보세요`);
    }
  });
  draw();
}

export const SF_CSS = `
.sf-sample{width:100%;box-sizing:border-box;font:14px/1.5 inherit;border:1px solid var(--rule);border-radius:10px;padding:10px;background:var(--paper);color:var(--ink)}
.sf-ok,.sf-bad{border-radius:10px;padding:10px 12px;margin:8px 0;font-size:14px;line-height:1.5}
.sf-ok{background:color-mix(in srgb,var(--jade,#2f9e6e) 12%,transparent)}.sf-bad{background:color-mix(in srgb,#d4363e 10%,transparent)}
.sf-grid{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:6px 0 8px}.sf-grid span{color:var(--ink-3)}
.sf-teach{display:grid;gap:6px;margin:8px 0}.sf-line{appearance:none;text-align:left;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:8px;padding:8px 10px;font:inherit;cursor:pointer}
.sf-custom{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:4px 0;font-size:14px}.sf-custom small{color:var(--ink-3)}
.sf-add{margin-top:12px}.sf-add summary{cursor:pointer;font-weight:600}
`;
injectStyle("sf-css", SF_CSS);
