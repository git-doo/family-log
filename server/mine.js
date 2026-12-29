// 내 맞춤(custom.js · custom.css)과 '문제·제안 보내기'
// - 맞춤 파일은 서버 R2의 custom/ 자리에 있어요. 서버 업데이트는 이 자리를 건드리지 않아요.
// - 맞춤 코드는 window.FamilyLog(아래)만 써서 화면을 바꿔요. 본선 코드가 바뀌어도 덜 깨지게 하려는 약속이에요.
// - 맞춤이 오류를 내면 건너뛰고, 세 번 연달아 오류면 스스로 꺼요. 주소 끝에 ?safe=1 이면 맞춤 없이 열어요.
import { store, api, send, toast, openSheet, closeSheet, esc, injectStyle, storageGet, storageSet, APP_VERSION, recentErrors, reportError } from './core.js';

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
  addCss: (css) => injectStyle('custom-css-' + Math.random().toString(36).slice(2, 7), String(css)),
  onTab: (fn) => typeof fn === 'function' && tabHooks.push(fn), // fn(탭이름, 탭화면요소)
  addSettings: (title, render) => typeof render === 'function' && settingsHooks.push({ title: String(title || '내 맞춤'), render }), // ⚙ 맨 아래 칸
});
export function emitTab(name, panel) {
  for (const fn of tabHooks) {
    try {
      fn(name, panel);
    } catch (e) {
      customFailed('탭 연결 고리: ' + e.message);
    }
  }
}
export function renderCustomSettings(root) {
  for (const h of settingsHooks) {
    const sec = document.createElement('section');
    sec.className = 'set-sec custom-hook';
    sec.innerHTML = `<h3>🎨 ${esc(h.title)}</h3><div></div>`;
    root.appendChild(sec);
    try {
      h.render(sec.lastElementChild);
    } catch (e) {
      sec.lastElementChild.textContent = '맞춤 칸을 그리다 오류가 났어요: ' + e.message;
    }
  }
}

const safeMode = () => /[?&]safe=1/.test(location.search);
let failedThisRun = false; // 한 번 열 때 오류가 여러 개여도 '한 번'으로 세요
function customFailed(why) {
  reportError('custom', '맞춤 오류: ' + why);
  if (failedThisRun) return;
  failedThisRun = true;
  let n = 0;
  try {
    n = (Number(sessionStorage.getItem('customFails')) || 0) + 1;
    sessionStorage.setItem('customFails', String(n));
  } catch {}
  const fails = (storageGet('customFailRuns', 0) || 0) + 1;
  storageSet('customFailRuns', fails);
  if (fails >= 3) {
    api('/custom/state', send('PUT', { on: false, auto: true, why: String(why).slice(0, 200) })).catch(() => {});
    storageSet('customFailRuns', 0);
    toast('맞춤 코드가 계속 오류를 내서 꺼 두었어요. ⚙ → 내 맞춤에서 다시 켤 수 있어요.', { sticky: true });
  } else toast('맞춤 코드에 오류가 있어서 건너뛰었어요. (기록은 그대로예요)', { ms: 5000 });
}

// 첫 화면이 뜬 뒤에 불러요. 본선 화면은 맞춤과 상관없이 먼저 다 떠요.
export async function loadCustom() {
  window.FamilyLog = FamilyLog;
  if ((store.settings || {}).custom_on === '0') return;
  if (safeMode()) {
    toast('안전 모드: 내 맞춤을 빼고 열었어요.', { ms: 4000 });
    return;
  }
  // CSS: 넣은 뒤 아래 탭 줄이 사라지면(맞춤 CSS가 화면을 가림) 바로 빼요
  try {
    const r = await fetch('/custom/custom.css', { credentials: 'same-origin', cache: 'no-store' });
    if (r.ok) {
      const css = await r.text();
      const st = document.createElement('style');
      st.id = 'custom-css';
      st.textContent = css;
      document.head.appendChild(st);
      await new Promise((res) => setTimeout(res, 300));
      const bar = $('.tabbar');
      const hid = (el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1 || r.height < 20 || r.top >= innerHeight || r.bottom <= 0;
      };
      if (bar && hid(bar)) {
        st.remove();
        customFailed('custom.css가 아래 탭 줄을 가려서 뺐어요');
      }
    }
  } catch {}
  try {
    const h = await fetch('/custom/custom.js', { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    if (!h.ok) return;
    const code = await h.text();
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    await import(url);
    URL.revokeObjectURL(url);
    storageSet('customFailRuns', 0);
  } catch (e) {
    customFailed('custom.js: ' + (e && e.message));
  }
}
window.addEventListener('error', (e) => {
  if (e && e.filename && /^blob:/.test(e.filename)) customFailed('custom.js 실행 중: ' + e.message);
});

// ── ⚙ 내 맞춤 칸 (관리자) ──
const CLAUDE_PROMPT = (origin) => `우리 집 '우리가족 기록장' 앱을 조금 바꾸고 싶어요.
GitHub 공개 저장소 git-doo/family-log 의 CUSTOMIZE.md(맞춤 안내서)를 먼저 읽고, 그 규칙대로만 해 주세요.
- 본선 파일은 고치지 말고 custom.js / custom.css 두 파일만 만들어 주세요.
- 다 되면 두 파일을 저에게 파일로 보내 주세요. 제가 앱의 ⚙ → 🛠 더 보기 → 🎨 내 맞춤 → 📤 파일 올리기로 올릴게요.
- 지금 쓰는 맞춤이 있으면 아래에 붙여 둘게요. 그걸 바탕으로 고쳐 주세요.
- 오류(버그)처럼 보이는 건 고치지 말고, 앱의 '문제·제안 보내기'로 보낼 글을 써 주세요.
지금 앱 버전: ${APP_VERSION}
바꾸고 싶은 것: (여기에 적어 주세요)`;

const CLAUDE_HELP = (report) => `'우리가족 기록장' 앱에서 문제가 있어요. 원인을 같이 찾아 주세요.
먼저 GitHub 공개 저장소 git-doo/family-log 의 HELP.md(문제 해결 안내서)를 읽고 그 순서대로 봐 주세요.
쓰는 법 설명서: https://family-log-dl.sw84-doo.workers.dev/
- 제가 할 수 있는 해결책(설정·권한·업데이트·되돌리기 등)을 쉬운 말로 단계별로 알려 주세요.
- 앱 본선 코드를 고쳐서 제 서버에 올리게 하지는 말아 주세요. 진짜 버그 같으면 관리자에게 보낼 글을 HELP.md 양식으로 써 주세요.
- 필요하면 화면 캡처나 ⚙ → 🛠 더 보기 → ⚠️ 문제 알림 내용을 달라고 해 주세요.

${report}`;

export async function mountCustomBox(box) {
  const draw = async () => {
    let s;
    try {
      s = await api('/custom');
    } catch (e) {
      box.innerHTML = `<p class="hint">${esc(e.message)}</p>`;
      return;
    }
    const files = s.files || [];
    const kb = (n) => (n < 1024 ? `${n}B` : `${Math.round(n / 102.4) / 10}KB`);
    box.innerHTML = `
      <p class="hint">우리 집만의 화면 바꾸기예요. 내 Claude에게 부탁해서 받은 <b>custom.js · custom.css</b>를 올리면 돼요. 서버 업데이트를 해도 지워지지 않아요.</p>
      ${s.autoOff ? `<p class="hint" style="color:var(--warn,#c2410c)">⚠️ ${esc(new Date(s.autoOff.at).toLocaleString('ko-KR'))}에 맞춤 코드 오류로 저절로 꺼졌어요. ${esc(s.autoOff.why || '')}</p>` : ''}
      <label class="check"><input type="checkbox" data-c="on" ${s.on ? 'checked' : ''}> 내 맞춤 켜기</label>
      <ul class="cu-files">${files.length ? files.map((f) => `<li><b>${esc(f.name)}</b> <small>${kb(f.size)} · ${esc(new Date(f.at).toLocaleDateString('ko-KR'))}</small> <button type="button" class="btn small" data-c="copy" data-n="${esc(f.name)}">복사</button> <button type="button" class="btn small" data-c="del" data-n="${esc(f.name)}">빼기</button></li>`).join('') : '<li class="hint">아직 올린 맞춤 파일이 없어요.</li>'}</ul>
      <div class="btn-row" style="flex-wrap:wrap">
        <button type="button" class="btn" data-c="up">📤 파일 올리기</button>
        <button type="button" class="btn" data-c="prompt">🤖 Claude에게 부탁할 말 복사</button>
        <button type="button" class="btn small" data-c="restore">바로 전 맞춤으로</button>
      </div>
      <input type="file" accept=".js,.css,text/javascript,text/css" multiple hidden data-c="file">
      <p class="hint">화면이 이상해지면 위 '내 맞춤 켜기'를 끄세요. 맞춤 코드가 세 번 연달아 오류를 내면 저절로 꺼져요.</p>`;
  };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const c = b.dataset.c;
    try {
      if (c === 'up') $('[data-c="file"]', box).click();
      else if (c === 'prompt') {
        await copyText(CLAUDE_PROMPT(location.origin));
        toast('복사했어요. 내 Claude 대화창에 붙여넣고 바꾸고 싶은 걸 적어 주세요.', { ms: 5000 });
      } else if (c === 'copy') {
        // 지금 맞춤을 고쳐 달라고 할 때: 이 내용을 Claude에게 같이 붙여 주세요
        const r = await fetch(`/custom/${encodeURIComponent(b.dataset.n)}`, { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) throw new Error('파일을 읽지 못했어요.');
        await copyText(`--- 지금 우리 집 ${b.dataset.n} ---\n${await r.text()}`);
        toast(`${b.dataset.n} 내용을 복사했어요. Claude 대화창에 같이 붙여넣어 주세요.`, { ms: 5000 });
      } else if (c === 'del') {
        await api(`/custom/file?name=${encodeURIComponent(b.dataset.n)}`, { method: 'DELETE' });
        toast('뺐어요. 새로고침하면 적용돼요.');
        draw();
      } else if (c === 'restore') {
        const r = await api('/custom/restore', send('POST', {}));
        toast(r.files.length ? '바로 전 맞춤으로 돌려놓았어요. 새로고침하면 적용돼요.' : '돌려놓을 맞춤이 없어요.');
        draw();
      }
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
  box.addEventListener('change', async (e) => {
    const t = e.target;
    try {
      if (t.dataset.c === 'on') {
        await api('/custom/state', send('PUT', { on: t.checked }));
        toast(t.checked ? '켰어요. 새로고침하면 적용돼요.' : '껐어요. 새로고침하면 적용돼요.');
        draw();
      } else if (t.dataset.c === 'file') {
        for (const f of t.files) {
          const name = /\.css$/i.test(f.name) ? 'custom.css' : /\.js$/i.test(f.name) ? 'custom.js' : '';
          if (!name) throw new Error(`${f.name}: .js 또는 .css 파일만 올릴 수 있어요.`);
          const r = await fetch(`/api/custom/file?name=${name}`, { method: 'PUT', credentials: 'same-origin', body: f });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `올리지 못했어요 (HTTP ${r.status})`);
        }
        storageSet('customFailRuns', 0);
        toast('올렸어요. 잠시 뒤 새로고침할게요.');
        setTimeout(() => location.reload(), 1200);
      }
    } catch (err) {
      toast(err.message, { sticky: true });
    } finally {
      if (t.type === 'file') t.value = '';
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
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;top:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
function deviceLine() {
  const ua = navigator.userAgent;
  const m = ua.match(/Android [\d.]+;(?: [^;)]*;)*? ([^;)]+?)(?: Build|\))/);
  const app = window.LifeLogApp && window.LifeLogApp.version ? (() => { try { return window.LifeLogApp.version(); } catch { return ''; } })() : '';
  return `${m ? m[1].trim() : /iPhone/.test(ua) ? 'iPhone' : '브라우저'} · 화면 ${innerWidth}×${innerHeight} (x${devicePixelRatio}) · 글자 ${Math.round((parseFloat(getComputedStyle(document.body).fontSize) / 15) * 100)}%${app ? ` · 앱 ${app}` : ''}`;
}
export function openReport() {
  const s = openSheet({
    title: '💬 문제·제안 보내기',
    body: `
      <p class="hint">불편한 점이나 바랐으면 하는 것을 적으면, 앱을 알려 준 분에게 보낼 글을 만들어 드려요. 이름·가계부 같은 기록은 들어가지 않아요.</p>
      <label class="field"><span>무엇이 불편했나요? / 무엇이 있었으면 좋겠나요?</span><textarea rows="5" data-r="txt" placeholder="예) 여행일정 탭을 열면 오류가 나요 / 가계부에 메모 칸이 더 컸으면 좋겠어요"></textarea></label>
      <label class="check"><input type="checkbox" data-r="err" checked> 최근 오류 기록과 휴대폰 정보 같이 보내기</label>
      <pre class="rep-prev" style="white-space:pre-wrap;font-size:12px;background:var(--rule);padding:8px;border-radius:8px;max-height:30vh;overflow:auto"></pre>
      <div class="btn-row"><button type="button" class="btn primary wide" data-r="copy">📋 글 복사하기</button></div>
      <p class="hint">복사한 뒤 카톡 등에 붙여넣어 보내 주세요. 화면 캡처도 같이 보내면 더 빨리 고칠 수 있어요.</p>
      <div class="btn-row"><button type="button" class="btn wide" data-r="claude">🤖 내 Claude에게 물어볼 말 복사</button></div>
      <p class="hint">내 Claude(claude.ai)와 먼저 원인을 찾아보고 싶을 때예요. 붙여넣고 화면 캡처를 같이 주세요. 토큰·복구 코드·초대 QR은 주지 마세요.</p>`,
  });
  const build = () => {
    const txt = $('[data-r="txt"]', s.body).value.trim();
    const withErr = $('[data-r="err"]', s.body).checked;
    const lines = ['[우리가족 기록장 문제·제안]', txt || '(내용 없음)', '', `서버 ${APP_VERSION} · ${(storageGet('tab', '') || '')} 탭`];
    if (withErr) {
      lines.push(deviceLine());
      if (recentErrors.length) lines.push('최근 오류:', ...recentErrors.map((e) => `- ${new Date(e.at).toTimeString().slice(0, 5)} ${e.kind}: ${e.msg}`));
      if ((store.settings || {}).custom_on !== '0') lines.push('(내 맞춤 사용 중일 수 있음 — 맞춤을 끄고도 같은지 확인해 주세요)');
    }
    return lines.join('\n');
  };
  const prev = () => ($('.rep-prev', s.body).textContent = build());
  s.body.addEventListener('input', prev);
  s.body.addEventListener('change', prev);
  prev();
  s.body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-r="claude"]')) {
      const ok = await copyText(CLAUDE_HELP(build()));
      toast(ok ? '복사했어요. 내 Claude 대화창에 붙여넣고 화면 캡처를 같이 주세요.' : '복사하지 못했어요.', { ms: 5000 });
      return;
    }
    if (!e.target.closest('[data-r="copy"]')) return;
    const ok = await copyText(build());
    toast(ok ? '복사했어요. 카톡 등에 붙여넣어 보내 주세요.' : '복사하지 못했어요. 위 글을 길게 눌러 복사해 주세요.', { ms: 5000 });
  });
}
