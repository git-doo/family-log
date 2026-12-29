// mine.js — 조각 1 (읽기용으로 편 사본. 원본: server/mine.js)
// 이 조각의 이름들: $, settingsHooks, tabHooks, FamilyLog, emitTab, renderCustomSettings, safeMode, failedThisRun, customFailed, loadCustom, CLAUDE_PROMPT, RAW, CLAUDE_HELP, DEV_REPORT, sendToDev, mountBugsSec, BUG_ST, openBugs, mountCustomBox, copyText, deviceLine, openReport

// 내 맞춤(custom.js · custom.css)과 '문제·제안 보내기'
// - 맞춤 파일은 서버 R2의 custom/ 자리에 있어요. 서버 업데이트는 이 자리를 건드리지 않아요.
// - 맞춤 코드는 window.FamilyLog(아래)만 써서 화면을 바꿔요. 본선 코드가 바뀌어도 덜 깨지게 하려는 약속이에요.
// - 맞춤이 오류를 내면 건너뛰고, 세 번 연달아 오류면 스스로 꺼요. 주소 끝에 ?safe=1 이면 맞춤 없이 열어요.
import {
  store,
  api,
  send,
  toast,
  openSheet,
  closeSheet,
  esc,
  injectStyle,
  storageGet,
  storageSet,
  APP_VERSION,
  recentErrors,
  reportError,
} from "./core.js";

const $ = (s, r = document) => r.querySelector(s);
const settingsHooks = [];
const tabHooks = [];

// ── 맞춤 코드가 쓰는 연결 고리 (바꾸지 않기로 약속한 것만) ──
export const FamilyLog = Object.freeze({
  apiVersion: 1,
  version: () => APP_VERSION,
  store, // 읽기만 하세요 (가족·설정·지금 사용자)
  api, // api('/events') 처럼 서버 자료 읽기
  send, // api('/events', send('POST', {...})) 처럼 저장
  toast,
  openSheet,
  closeSheet,
  esc,
  addCss: (css) => injectStyle("custom-css-" + Math.random().toString(36).slice(2, 7), String(css)),
  onTab: (fn) => typeof fn === "function" && tabHooks.push(fn), // fn(탭이름, 탭화면요소)
  addSettings: (title, render) =>
    typeof render === "function" && settingsHooks.push({ title: String(title || "내 맞춤"), render }), // ⚙ 맨 아래 칸
});
export function emitTab(name, panel) {
  for (const fn of tabHooks) {
    try {
      fn(name, panel);
    } catch (e) {
      customFailed("탭 연결 고리: " + e.message);
    }
  }
}
export function renderCustomSettings(root) {
  for (const h of settingsHooks) {
    const sec = document.createElement("section");
    sec.className = "set-sec custom-hook";
    sec.innerHTML = `<h3>🎨 ${esc(h.title)}</h3><div></div>`;
    root.appendChild(sec);
    try {
      h.render(sec.lastElementChild);
    } catch (e) {
      sec.lastElementChild.textContent = "맞춤 칸을 그리다 오류가 났어요: " + e.message;
    }
  }
}

const safeMode = () => /[?&]safe=1/.test(location.search);
let failedThisRun = false; // 한 번 열 때 오류가 여러 개여도 '한 번'으로 세요
function customFailed(why) {
  reportError("custom", "맞춤 오류: " + why);
  if (failedThisRun) return;
  failedThisRun = true;
  let n = 0;
  try {
    n = (Number(sessionStorage.getItem("customFails")) || 0) + 1;
    sessionStorage.setItem("customFails", String(n));
  } catch {}
  const fails = (storageGet("customFailRuns", 0) || 0) + 1;
  storageSet("customFailRuns", fails);
  if (fails >= 3) {
    api("/custom/state", send("PUT", { on: false, auto: true, why: String(why).slice(0, 200) })).catch(() => {});
    storageSet("customFailRuns", 0);
    toast("맞춤 코드가 계속 오류를 내서 꺼 두었어요. ⚙ → 내 맞춤에서 다시 켤 수 있어요.", { sticky: true });
  } else toast("맞춤 코드에 오류가 있어서 건너뛰었어요. (기록은 그대로예요)", { ms: 5000 });
}

// 첫 화면이 뜬 뒤에 불러요. 본선 화면은 맞춤과 상관없이 먼저 다 떠요.
export async function loadCustom() {
  window.FamilyLog = FamilyLog;
  if ((store.settings || {}).custom_on === "0") return;
  if (safeMode()) {
    toast("안전 모드: 내 맞춤을 빼고 열었어요.", { ms: 4000 });
    return;
  }
  // CSS: 넣은 뒤 아래 탭 줄이 사라지면(맞춤 CSS가 화면을 가림) 바로 빼요
  try {
    const r = await fetch("/custom/custom.css", { credentials: "same-origin", cache: "no-store" });
    if (r.ok) {
      const css = await r.text();
      const st = document.createElement("style");
      st.id = "custom-css";
      st.textContent = css;
      document.head.appendChild(st);
      await new Promise((res) => setTimeout(res, 300));
      const bar = $(".tabbar");
      const hid = (el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          Number(cs.opacity) < 0.1 ||
          r.height < 20 ||
          r.top >= innerHeight ||
          r.bottom <= 0
        );
      };
      if (bar && hid(bar)) {
        st.remove();
        customFailed("custom.css가 아래 탭 줄을 가려서 뺐어요");
      }
    }
  } catch {}
  try {
    const h = await fetch("/custom/custom.js", { method: "GET", credentials: "same-origin", cache: "no-store" });
    if (!h.ok) return;
    const code = await h.text();
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    await import(url);
    URL.revokeObjectURL(url);
    storageSet("customFailRuns", 0);
  } catch (e) {
    customFailed("custom.js: " + (e && e.message));
  }
}
window.addEventListener("error", (e) => {
  if (e && e.filename && /^blob:/.test(e.filename)) customFailed("custom.js 실행 중: " + e.message);
});

// ── ⚙ 내 맞춤 칸 (관리자) ──
const CLAUDE_PROMPT = (origin) => `우리 집 '우리가족 기록장' 앱을 조금 바꾸고 싶어요.
맞춤 안내서를 먼저 가져와 읽고, 그 규칙대로만 해 주세요: https://raw.githubusercontent.com/git-doo/family-log/main/CUSTOMIZE.md
(본선 코드를 참고해야 하면 코드 지도: https://raw.githubusercontent.com/git-doo/family-log/main/CODEMAP.md · 주소를 열 수 없으면 저에게 'Claude 설정에서 웹 검색을 켜 달라'고 말해 주세요.)
- 본선 파일은 고치지 말고 custom.js / custom.css 두 파일만 만들어 주세요.
- 다 되면 두 파일을 저에게 파일로 보내 주세요. 제가 앱의 ⚙ → 🛠 더 보기 → 🎨 내 맞춤 → 📤 파일 올리기로 올릴게요.
- 지금 쓰는 맞춤이 있으면 아래에 붙여 둘게요. 그걸 바탕으로 고쳐 주세요.
- 오류(버그)처럼 보이는 건 고치지 말고, 앱의 '문제·제안 보내기'로 보낼 글을 써 주세요.
지금 앱 버전: ${APP_VERSION}
바꾸고 싶은 것: (여기에 적어 주세요)`;

const RAW = "https://raw.githubusercontent.com/git-doo/family-log/main/";
const CLAUDE_HELP = (report) => `'우리가족 기록장' 앱에서 문제가 있어요. 원인을 같이 찾아 주세요.
이 앱은 공개 코드예요. 아래 주소를 직접 가져와 읽고 그 순서대로 봐 주세요.
1) 문제 해결 안내서: ${RAW}HELP.md
2) 코드 지도(어느 파일·함수인지, 읽기용 조각 주소): ${RAW}CODEMAP.md
3) 버전별 고친 내용: ${RAW}changes.json
쓰는 법 설명서: https://family-log-dl.sw84-doo.workers.dev/
(주소를 열 수 없다고 나오면 저에게 'Claude 설정에서 웹 검색을 켜 달라'고 말해 주세요.)
- 제가 할 수 있는 해결책(설정·권한·업데이트·되돌리기 등)을 쉬운 말로 단계별로 알려 주세요.
- 앱 본선 코드를 고쳐서 제 서버에 올리게 하지는 말아 주세요. 진짜 버그 같으면 관리자에게 보낼 글을 HELP.md 양식으로 써 주세요.
- 필요하면 화면 캡처나 ⚙ → 🛠 더 보기 → ⚠️ 문제 알림 내용을 달라고 해 주세요.

${report}`;

// ── 🐞 개발자에게 바로 보내기 ──
// 앱 개발자의 내려받기 서버로 바로 보내요. 보내는 내용은 화면에 보이는 글 그대로(이름·기록 없음) + 서버 주소.
const DEV_REPORT = "https://family-log-dl.sw84-doo.workers.dev/report";
function sendToDev(fullText, txt, withInfo) {
  const appVer =
    window.LifeLogApp && window.LifeLogApp.version
      ? (() => {
          try {
            return window.LifeLogApp.version();
          } catch {
            return "";
          }
        })()
      : "";
  const s = openSheet({
    title: "📮 개발자에게 보내기",
    body: `<div class="seg" role="radiogroup" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px">
        <label class="check" style="border:1px solid var(--rule);border-radius:12px;padding:10px"><input type="radio" name="dk" value="bug" checked> 🐞 버그·오류</label>
        <label class="check" style="border:1px solid var(--rule);border-radius:12px;padding:10px"><input type="radio" name="dk" value="request"> 💡 수정·기능 요청</label>
      </div>
      <label class="check"><input type="checkbox" data-d="name" checked> 보낸 사람 이름 같이 보내기 (<b>${esc((store.me && store.me.name) || "")}</b>)</label>
      <p class="hint">아래 내용이 그대로 개발자에게 가요. 우리 집 서버 주소(${esc(location.host)})도 함께 가요. 가계부·위치 같은 기록은 가지 않아요.</p>
      <pre style="white-space:pre-wrap;font-size:12px;background:var(--rule);padding:8px;border-radius:8px;max-height:34vh;overflow:auto">${esc(fullText)}</pre>
      <label class="field"><span>답장 받을 연락처 (선택)</span><input type="text" data-d="contact" maxlength="80" placeholder="예) 카톡 아이디 또는 이메일 — 비워도 돼요"></label>
      <p class="hint">캡처가 필요하면 개발자가 연락처로 부탁드릴 수 있어요. 비밀번호·토큰·복구 코드는 적지 마세요.</p>
      <div class="btn-row"><button type="button" class="btn" data-d="no">취소</button><button type="button" class="btn primary" data-d="go">보내기</button></div>`,
  });
  s.body.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-d]");
    if (!b || b.dataset.d === "contact" || b.dataset.d === "name") return;
    if (b.dataset.d === "no") return closeSheet(s);
    b.disabled = true;
    b.textContent = "보내는 중…";
    try {
      const r = await fetch(DEV_REPORT, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({
          server: location.host,
          ver: APP_VERSION,
          app: appVer,
          role: store.me && store.me.admin ? "admin" : "member",
          kind: ($('input[name="dk"]:checked', s.body) || {}).value || "bug",
          who: $('[data-d="name"]', s.body).checked ? (store.me && store.me.name) || "" : "",
          text: txt,
          info: withInfo ? fullText : "",
          contact: $('[data-d="contact"]', s.body).value.trim(),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `보내지 못했어요 (HTTP ${r.status})`);
      closeSheet(s);
      toast(`보냈어요 (#${j.id}). 고쳐지면 업데이트로 받아요. 고마워요!`, { ms: 6000 });
    } catch (err) {
      b.disabled = false;
      b.textContent = "보내기";
      toast(`${err.message} — '글 복사하기'로 카톡에 보내도 돼요.`, { sticky: true });
    }
  });
}

// ── 📮 받은 버그 신고 (개발자 서버의 관리자만 — 다른 서버는 이 칸이 안 보여요) ──
export async function mountBugsSec(sec) {
  try {
    const r = await api("/bugs");
    if (!r.enabled) return sec.remove();
    sec.hidden = false;
    const c = r.counts || {};
    $(".bug-box", sec).innerHTML =
      `<p class="hint">다른 집 앱에서 '🐞 개발자에게 바로 보내기'로 온 신고예요. 새 신고 <b>${c.new || 0}</b> · 처리 중 ${c.open || 0} · 모두 ${c.total || 0}</p><button type="button" class="btn wide" data-act="bugs-open">📮 신고 보기</button>`;
    $('[data-act="bugs-open"]', sec).addEventListener("click", () => openBugs());
  } catch {
    sec.remove();
  }
}
const BUG_ST = { new: "🆕 새 신고", seen: "👀 확인함", fixed: "✅ 고침", closed: "닫음" };
export async function openBugs() {
  let all = false;
  const s = openSheet({ title: "📮 받은 버그 신고", body: '<p class="hint">불러오는 중…</p>' });
  const draw = async () => {
    let r;
    try {
      r = await api(`/bugs?status=${all ? "all" : "open"}`);
    } catch (e) {
      s.body.innerHTML = `<p class="hint">${esc(e.message)}</p>`;
      return;
    }
    if (!r.enabled) {
      s.body.innerHTML = '<p class="hint">이 서버는 버그 신고를 받는 서버가 아니에요.</p>';
      return;
    }
    const items = r.items || [];
    s.body.innerHTML = `<label class="check"><input type="checkbox" data-b="all" ${all ? "checked" : ""}> 고친 것·닫은 것도 보기</label>
      ${
        items.length
          ? items
              .map(
                (
                  x,
                ) => `<div class="bug-it" data-id="${x.id}" style="border:1px solid var(--rule);border-radius:12px;padding:10px;margin:8px 0">
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap"><b>#${x.id} ${esc(BUG_ST[x.status] || x.status)}</b><small>${esc(new Date(x.at).toLocaleString("ko-KR"))}</small></div>
        <div class="hint">${x.kind === "request" ? "💡 수정·기능 요청" : "🐞 버그·오류"} · 보낸 사람 <b>${esc(x.who || "(이름 없음)")}</b> (${x.role === "admin" ? "관리자" : "가족"})${x.contact ? ` · 연락처 ${esc(x.contact)}` : ""}<br>${esc(x.server || "?")} · 서버 ${esc(x.ver || "?")}${x.app ? ` · 앱 ${esc(x.app)}` : ""}</div>
        <p style="white-space:pre-wrap;margin:6px 0">${esc(x.text)}</p>
        ${x.info ? `<details><summary>자세한 정보</summary><pre style="white-space:pre-wrap;font-size:12px">${esc(x.info)}</pre></details>` : ""}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${["seen", "fixed", "closed"].map((k) => `<button type="button" class="btn small" style="flex:0 0 auto;width:auto" data-b="st" data-v="${k}" ${x.status === k ? "disabled" : ""}>${BUG_ST[k]}</button>`).join("")}<button type="button" class="btn small" style="flex:0 0 auto;width:auto" data-b="copy">📋 Claude용 복사</button></div>
      </div>`,
              )
              .join("")
          : '<p class="hint">처리할 신고가 없어요. 🎉</p>'
      }`;
    s.body._items = items;
  };
  s.body.addEventListener("change", (e) => {
    if (e.target.dataset.b === "all") {
      all = e.target.checked;
      draw();
    }
  });
  s.body.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-b]");
    const it = e.target.closest(".bug-it");
    if (!b || !it) return;
    const id = Number(it.dataset.id);
    try {
      if (b.dataset.b === "st") {
        await api(`/bugs/${id}`, send("PUT", { status: b.dataset.v }));
        draw();
      } else if (b.dataset.b === "copy") {
        const x = (s.body._items || []).find((y) => y.id === id) || {};
        await copyText(
          `[우리가족 기록장 ${x.kind === "request" ? "수정 요청" : "버그 신고"} #${id}]\n보낸 사람 ${x.who || "-"} (${x.role}) · 서버 ${x.server} · ${x.ver}\n${x.text}\n\n${x.info || ""}\n\n위 ${x.kind === "request" ? "요청을 검토해서 본선에 넣어" : "신고를 보고 원인을 찾아 본선에서 고쳐"} 줘.`,
        );
        toast("복사했어요. Claude에게 붙여넣어 고쳐 달라고 하세요.");
      }
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
  draw();
}

export async function mountCustomBox(box) {
  const draw = async () => {
    let s;
    try {
      s = await api("/custom");
    } catch (e) {
      box.innerHTML = `<p class="hint">${esc(e.message)}</p>`;
      return;
    }
    const files = s.files || [];
    const kb = (n) => (n < 1024 ? `${n}B` : `${Math.round(n / 102.4) / 10}KB`);
    box.innerHTML = `
      <p class="hint">우리 집만의 화면 바꾸기예요. 내 Claude에게 부탁해서 받은 <b>custom.js · custom.css</b>를 올리면 돼요. 서버 업데이트를 해도 지워지지 않아요.</p>
      ${s.autoOff ? `<p class="hint" style="color:var(--warn,#c2410c)">⚠️ ${esc(new Date(s.autoOff.at).toLocaleString("ko-KR"))}에 맞춤 코드 오류로 저절로 꺼졌어요. ${esc(s.autoOff.why || "")}</p>` : ""}
      <label class="check"><input type="checkbox" data-c="on" ${s.on ? "checked" : ""}> 내 맞춤 켜기</label>
      <ul class="cu-files">${files.length ? files.map((f) => `<li><b>${esc(f.name)}</b> <small>${kb(f.size)} · ${esc(new Date(f.at).toLocaleDateString("ko-KR"))}</small> <button type="button" class="btn small" data-c="copy" data-n="${esc(f.name)}">복사</button> <button type="button" class="btn small" data-c="del" data-n="${esc(f.name)}">빼기</button></li>`).join("") : '<li class="hint">아직 올린 맞춤 파일이 없어요.</li>'}</ul>
      <div class="btn-row" style="flex-wrap:wrap">
        <button type="button" class="btn" data-c="up">📤 파일 올리기</button>
        <button type="button" class="btn" data-c="prompt">🤖 Claude에게 부탁할 말 복사</button>
        <button type="button" class="btn small" data-c="restore">바로 전 맞춤으로</button>
      </div>
      <input type="file" accept=".js,.css,text/javascript,text/css" multiple hidden data-c="file">
      <p class="hint">화면이 이상해지면 위 '내 맞춤 켜기'를 끄세요. 맞춤 코드가 세 번 연달아 오류를 내면 저절로 꺼져요.</p>`;
  };
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-c]");
    if (!b) return;
    const c = b.dataset.c;
    try {
      if (c === "up") $('[data-c="file"]', box).click();
      else if (c === "prompt") {
        await copyText(CLAUDE_PROMPT(location.origin));
        toast("복사했어요. 내 Claude 대화창에 붙여넣고 바꾸고 싶은 걸 적어 주세요.", { ms: 5000 });
      } else if (c === "copy") {
        // 지금 맞춤을 고쳐 달라고 할 때: 이 내용을 Claude에게 같이 붙여 주세요
        const r = await fetch(`/custom/${encodeURIComponent(b.dataset.n)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!r.ok) throw new Error("파일을 읽지 못했어요.");
        await copyText(`--- 지금 우리 집 ${b.dataset.n} ---\n${await r.text()}`);
        toast(`${b.dataset.n} 내용을 복사했어요. Claude 대화창에 같이 붙여넣어 주세요.`, { ms: 5000 });
      } else if (c === "del") {
        await api(`/custom/file?name=${encodeURIComponent(b.dataset.n)}`, { method: "DELETE" });
        toast("뺐어요. 새로고침하면 적용돼요.");
        draw();
      } else if (c === "restore") {
        const r = await api("/custom/restore", send("POST", {}));
        toast(r.files.length ? "바로 전 맞춤으로 돌려놓았어요. 새로고침하면 적용돼요." : "돌려놓을 맞춤이 없어요.");
        draw();
      }
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
  box.addEventListener("change", async (e) => {
    const t = e.target;
    try {
      if (t.dataset.c === "on") {
        await api("/custom/state", send("PUT", { on: t.checked }));
        toast(t.checked ? "켰어요. 새로고침하면 적용돼요." : "껐어요. 새로고침하면 적용돼요.");
        draw();
      } else if (t.dataset.c === "file") {
        for (const f of t.files) {
          const name = /\.css$/i.test(f.name) ? "custom.css" : /\.js$/i.test(f.name) ? "custom.js" : "";
          if (!name) throw new Error(`${f.name}: .js 또는 .css 파일만 올릴 수 있어요.`);
          const r = await fetch(`/api/custom/file?name=${name}`, {
            method: "PUT",
            credentials: "same-origin",
            body: f,
          });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `올리지 못했어요 (HTTP ${r.status})`);
        }
        storageSet("customFailRuns", 0);
        toast("올렸어요. 잠시 뒤 새로고침할게요.");
        setTimeout(() => location.reload(), 1200);
      }
    } catch (err) {
      toast(err.message, { sticky: true });
    } finally {
      if (t.type === "file") t.value = "";
    }
  });
  draw();
}

// ── 문제·제안 보내기 (모두) ──
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0;top:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
function deviceLine() {
  const ua = navigator.userAgent;
  const m = ua.match(/Android [\d.]+;(?: [^;)]*;)*? ([^;)]+?)(?: Build|\))/);
  const app =
    window.LifeLogApp && window.LifeLogApp.version
      ? (() => {
          try {
            return window.LifeLogApp.version();
          } catch {
            return "";
          }
        })()
      : "";
  return `${m ? m[1].trim() : /iPhone/.test(ua) ? "iPhone" : "브라우저"} · 화면 ${innerWidth}×${innerHeight} (x${devicePixelRatio}) · 글자 ${Math.round((parseFloat(getComputedStyle(document.body).fontSize) / 15) * 100)}%${app ? ` · 앱 ${app}` : ""}`;
}
export function openReport() {
  const s = openSheet({
    title: "💬 문제·제안 보내기",
    body: `
      <p class="hint">불편한 점이나 바랐으면 하는 것을 적으면, 앱을 알려 준 분에게 보낼 글을 만들어 드려요. 이름·가계부 같은 기록은 들어가지 않아요.</p>
      <label class="field"><span>무엇이 불편했나요? / 무엇이 있었으면 좋겠나요?</span><textarea rows="5" data-r="txt" placeholder="예) 여행일정 탭을 열면 오류가 나요 / 가계부에 메모 칸이 더 컸으면 좋겠어요"></textarea></label>
      <label class="check"><input type="checkbox" data-r="err" checked> 최근 오류 기록과 휴대폰 정보 같이 보내기</label>
      <pre class="rep-prev" style="white-space:pre-wrap;font-size:12px;background:var(--rule);padding:8px;border-radius:8px;max-height:30vh;overflow:auto"></pre>
      <div class="btn-row"><button type="button" class="btn primary wide" data-r="copy">📋 글 복사하기</button></div>
      <p class="hint">복사한 뒤 카톡 등에 붙여넣어 보내 주세요. 화면 캡처도 같이 보내면 더 빨리 고칠 수 있어요.</p>
      <div class="btn-row"><button type="button" class="btn wide" data-r="dev">📮 개발자에게 바로 보내기 (버그·수정 요청)</button></div>
      <p class="hint">버그·오류나 고쳐 줬으면 하는 것을 앱 개발자에게 바로 보내요(카톡 없이). 하루 5건까지예요.</p>
      <div class="btn-row"><button type="button" class="btn wide" data-r="claude">🤖 내 Claude에게 물어볼 말 복사</button></div>
      <p class="hint">내 Claude(claude.ai)와 먼저 원인을 찾아보고 싶을 때예요. 붙여넣고 화면 캡처를 같이 주세요. 토큰·복구 코드·초대 QR은 주지 마세요.</p>`,
  });
  const build = () => {
    const txt = $('[data-r="txt"]', s.body).value.trim();
    const withErr = $('[data-r="err"]', s.body).checked;
    const lines = [
      "[우리가족 기록장 문제·제안]",
      txt || "(내용 없음)",
      "",
      `서버 ${APP_VERSION} · ${storageGet("tab", "") || ""} 탭`,
    ];
    if (withErr) {
      lines.push(deviceLine());
      if (recentErrors.length)
        lines.push(
          "최근 오류:",
          ...recentErrors.map((e) => `- ${new Date(e.at).toTimeString().slice(0, 5)} ${e.kind}: ${e.msg}`),
        );
      if ((store.settings || {}).custom_on !== "0")
        lines.push("(내 맞춤 사용 중일 수 있음 — 맞춤을 끄고도 같은지 확인해 주세요)");
    }
    return lines.join("\n");
  };
  const prev = () => ($(".rep-prev", s.body).textContent = build());
  s.body.addEventListener("input", prev);
  s.body.addEventListener("change", prev);
  prev();
  s.body.addEventListener("click", async (e) => {
    if (e.target.closest('[data-r="dev"]')) {
      const txt = $('[data-r="txt"]', s.body).value.trim();
      if (txt.length < 5)
        return toast("무엇이 문제인지 먼저 적어 주세요. (어느 탭, 무엇을 눌렀을 때, 어떻게 됐는지)", { ms: 4000 });
      sendToDev(build(), txt, $('[data-r="err"]', s.body).checked);
      return;
    }
    if (e.target.closest('[data-r="claude"]')) {
      const ok = await copyText(CLAUDE_HELP(build()));
      toast(ok ? "복사했어요. 내 Claude 대화창에 붙여넣고 화면 캡처를 같이 주세요." : "복사하지 못했어요.", {
        ms: 5000,
      });
      return;
    }
    if (!e.target.closest('[data-r="copy"]')) return;
    const ok = await copyText(build());
    toast(ok ? "복사했어요. 카톡 등에 붙여넣어 보내 주세요." : "복사하지 못했어요. 위 글을 길게 눌러 복사해 주세요.", {
      ms: 5000,
    });
  });
}
