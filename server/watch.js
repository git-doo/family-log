// 나의 기록장 — ⌚ 키즈워치 (watch.js)
// ⚙ 설정의 연결 칸, 지도에서 아이를 골랐을 때 '지금 위치 받기' 줄을 그려요.
import { api, send, esc, store, toast, injectStyle } from './core.js';

const ago = (t) => {
  if (!t) return '아직 없음';
  const s = Math.floor(Date.now() / 1000) - t;
  return s < 90 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : `${Math.floor(s / 86400)}일 전`;
};
const memberName = (id) => {
  const m = (store.members || []).find((x) => x.id === id);
  return m ? `${m.emoji || ''} ${m.name}`.trim() : '';
};

/* ================= ⚙ 키즈워치 연결 (관리자) ================= */
export async function mountWatchSettings(box) {
  injectStyle('watch-css', CSS);
  const draw = async () => {
    let s;
    try {
      s = await api('/watch');
    } catch (err) {
      box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
      return;
    }
    const kids = (store.members || []).filter((m) => !m.perm_family && !m.perm_ledger);
    const opts = (sel) => `<option value="">(연결 안 함)</option>${(store.members || []).map((m) => `<option value="${esc(m.id)}"${m.id === sel ? ' selected' : ''}>${esc(m.emoji || '')} ${esc(m.name)}</option>`).join('')}`;
    box.innerHTML = `
      <p class="hint">SeTracker2(부모 계정)에 묶인 아이 시계의 위치를 10분마다 읽어 <b>지도 동선</b>에 넣어요(밤 11시~아침 6시는 1시간마다). 비공식 방식이라 업체가 바꾸면 멈출 수 있어요.</p>
      <ol class="wt-steps">
        <li class="${s.cert ? 'done' : ''}"><b>① 시계 서버용 인증서 연결</b> ${s.cert ? '✅ 연결됨' : s.certUploaded ? '⏳ 올렸어요. Worker 다시 배포 필요' : ''}
          ${s.cert ? '' : `<p class="hint">시계 서버는 앱 공용 인증서를 내밀어야 들어갈 수 있어요. 버튼을 누르면 Cloudflare에 올리고 서버를 다시 배포해요(처음 한 번). Cloudflare 토큰에 <b>SSL and Certificates: Edit</b> 권한이 필요해요.</p><details class="wt-tok"><summary>권한 오류가 나면: 인증서 전용 토큰 쓰기</summary>
            <p class="hint">Cloudflare → 내 프로필 → API Tokens → <b>Create Token</b> → 맨 아래 <b>Create Custom Token</b>의 Get started → 이름 아무거나 → Permissions에 <b>Account · SSL and Certificates · Edit</b> 한 줄 → Account Resources는 <b>Include · 내 계정</b> → Continue to summary → Create Token → 나온 토큰을 복사해서 아래에 붙여넣어요. 이번 한 번만 쓰고 저장하지 않아요(다 끝나면 그 토큰은 지워도 돼요).</p>
            <input name="certtok" type="password" placeholder="인증서 전용 토큰 붙여넣기" autocomplete="off"></details>
          <button type="button" class="btn sm primary" data-wt="cert">인증서 연결</button>`}</li>
        <li class="${s.configured ? 'done' : ''}"><b>② SeTracker2 부모 계정</b> ${s.configured ? '✅' : ''}
          <form class="wt-form" autocomplete="off">
            <label>아이디<input name="user" value="${esc(s.user || '')}" autocapitalize="off" spellcheck="false" autocomplete="off"></label>
            <label>비밀번호<input name="pass" type="password" placeholder="${s.configured ? '바꿀 때만 입력' : ''}" autocomplete="new-password"></label>
            <label>서버 지역<select name="region">${(s.regions || ['asia']).map((r) => `<option value="${r}"${r === s.region ? ' selected' : ''}>${{ asia: '아시아 (한국)', hk: '홍콩', europe: '유럽', northam: '북미', southam: '남미', vie: '베트남', russ: '러시아' }[r] || r}</option>`).join('')}</select></label>
            <div class="wt-btns"><button type="submit" class="btn sm primary"${s.cert ? '' : ' disabled'}>저장하고 연결 확인</button>${s.configured ? '<button type="button" class="btn sm" data-wt="poll">지금 위치 읽기</button><button type="button" class="btn sm danger" data-wt="off">연결 끊기</button>' : ''}</div>
          </form></li>
      </ol>
      ${s.watches.length ? `<div class="wt-list">${s.watches
        .map(
          (w) => `<div class="wt-row"><div class="wt-name"><b>⌚ ${esc(w.nickname || w.did)}</b><small>${w.last ? `마지막 위치 ${ago(w.last.tst)}${w.last.batt != null ? ` · 배터리 ${w.last.batt}%` : ''}` : `위치 아직 없음${w.why ? ` — ${esc(w.why)}` : ''}`}</small>${w.raw ? `<details class="wt-raw"><summary>원본 보기 (${ago(w.raw_at)})</summary><pre>${esc(w.raw)}</pre></details>` : ''}</div>
          <label>동선 넣을 사람<select data-map="${esc(w.did)}">${opts(w.member)}</select></label></div>`
        )
        .join('')}</div>` : ''}
      <p class="wt-st hint">${s.configured ? `마지막으로 읽은 시각 ${ago(s.poll_at)}` : ''}${s.error ? ` · ⚠️ ${esc(s.error)}` : ''}${s.cron && !s.cron.ok && s.configured ? ' · ⚠️ 10분마다 읽는 예약 실행이 꺼져 있어요. [저장하고 연결 확인]을 다시 누르면 켜져요.' : ''}</p>`;
    void kids;
  };
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    btn.textContent = '확인 중…';
    try {
      const r = await api('/watch/setup', send('PUT', { user: f.elements.user.value, pass: f.elements.pass.value, region: f.elements.region.value }));
      toast(`시계 ${r.watches.length}대를 찾았어요${r.poll && r.poll.error ? ` (위치: ${r.poll.error})` : ''}. 아이와 연결됐는지 확인해 주세요.`, { ms: 6000 });
      await draw();
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: '닫기', onClick: () => {} } });
      btn.disabled = false;
      btn.textContent = '저장하고 연결 확인';
    }
  });
  box.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-map]');
    if (!sel) return;
    try {
      await api('/watch/map', send('PUT', { did: sel.dataset.map, member: sel.value }));
      toast(sel.value ? `${memberName(sel.value)} 동선으로 넣어요` : '연결을 뺐어요', { ms: 2000 });
    } catch (err) {
      toast(err.message);
    }
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-wt]');
    if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.wt === 'cert') {
        b.textContent = '올리는 중…';
        const tok = box.querySelector('[name="certtok"]');
        await api('/watch/cert', send('POST', { token: tok ? tok.value.trim() : '' }));
        toast('인증서를 연결하고 서버를 다시 배포했어요. 잠시 뒤 새로고침할게요.', { ms: 5000 });
        setTimeout(() => location.reload(), 6000);
        return;
      }
      if (b.dataset.wt === 'poll') {
        const r = await api('/watch/poll', send('POST', {}));
        toast(r.error ? `⚠️ ${r.error}` : '위치를 읽었어요', { ms: 3000 });
      }
      if (b.dataset.wt === 'off') {
        await api('/watch/setup', { method: 'DELETE' });
        toast('키즈워치 연결을 끊었어요. 이미 넣은 동선은 남아 있어요.');
      }
      await draw();
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: '닫기', onClick: () => {} } });
      if (b.dataset.wt === 'cert') {
        b.textContent = '인증서 연결';
        const d = box.querySelector('.wt-tok');
        if (d) d.open = true; // 전용 토큰 칸을 바로 펼쳐 줘요
      }
    } finally {
      b.disabled = false;
    }
  });
  await draw();
}

/* ================= 지도: 아이를 고르면 보이는 시계 줄 ================= */
// box: 지도 카드, who: 고른 사람 id, reload: 동선 다시 그리기
export async function watchBar(el, who, reload) {
  injectStyle('watch-css', CSS);
  const m = (store.members || []).find((x) => x.id === who);
  if (!who || !m || !m.watch) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  const show = (w) => {
    el.innerHTML = `<span class="wt-info">⌚ ${w === undefined ? '위치 확인 중…' : !w ? '연결된 시계가 없어요' : w.last ? `마지막 위치 ${ago(w.last.tst)}${w.last.batt != null ? ` · 🔋${w.last.batt}%` : ''}` : `위치 아직 없음${w.why ? ` — ${esc(w.why)}` : ''}`}</span>
      <button type="button" data-wb="poll">다시 읽기</button><button type="button" data-wb="locate" title="시계에 지금 위치를 보내라고 해요 (배터리를 조금 써요)">지금 위치 받기</button>`;
  };
  const watchOf = (s) => (s.watches || []).find((x) => x.member === who) || null;
  show(undefined);
  api('/watch')
    .then((s) => show(watchOf(s)))
    .catch(() => show(null));
  el.onclick = async (e) => {
    const b = e.target.closest('[data-wb]');
    if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.wb === 'poll') {
        const r = await api('/watch/poll', send('POST', { member: who }));
        show(watchOf(r));
        if (r.error) toast(`⚠️ ${r.error}`);
        reload();
      } else {
        await api('/watch/locate', send('POST', { member: who }));
        toast('시계에 위치 요청을 보냈어요. 1분쯤 뒤에 자동으로 다시 읽어요.', { ms: 4000 });
        $info(el, '⌚ 위치 요청 보냄 · 1분 뒤 다시 읽어요…');
        setTimeout(async () => {
          const r = await api('/watch/poll', send('POST', { member: who })).catch(() => null);
          if (r) show(watchOf(r));
          reload();
        }, 60000);
      }
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: '닫기', onClick: () => {} } });
    } finally {
      b.disabled = false;
    }
  };
}
const $info = (el, t) => {
  const i = el.querySelector('.wt-info');
  if (i) i.textContent = t;
};

const CSS = `
.wt-steps{margin:8px 0;padding-left:0;list-style:none;display:grid;gap:10px}
.wt-steps li{border:1px solid var(--rule);border-radius:12px;padding:8px 10px;font-size:13.5px;display:grid;gap:6px}
.wt-steps li.done{border-color:var(--jade)}
.wt-form{display:grid;gap:6px}
.wt-tok summary{cursor:pointer;color:var(--ink-2);font-size:12.5px}
.wt-tok input{width:100%;margin-top:6px;border:1px solid var(--rule);border-radius:10px;padding:7px 9px;font:inherit;font-size:14px;background:var(--paper);color:var(--ink);box-sizing:border-box}
.wt-form label{display:grid;gap:3px;font-size:12.5px;color:var(--ink-2)}
.wt-form input,.wt-form select,.wt-row select{border:1px solid var(--rule);border-radius:10px;padding:7px 9px;font:inherit;font-size:15px;background:var(--paper);color:var(--ink)}
.wt-btns{display:flex;flex-wrap:wrap;gap:6px}
.wt-list{display:grid;gap:6px;margin:6px 0}
.wt-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;border-top:1px solid var(--rule);padding-top:6px}
.wt-row .wt-name{display:grid}
.wt-row small{font-size:12px;color:var(--ink-3)}
.wt-row label{display:grid;gap:2px;font-size:11.5px;color:var(--ink-3)}
.wt-st{margin:4px 0 0}
.wt-raw summary{font-size:11.5px;color:var(--ink-3);cursor:pointer}
.wt-raw pre{white-space:pre-wrap;word-break:break-all;font-size:11px;background:var(--paper);border:1px solid var(--rule);border-radius:8px;padding:6px;max-height:180px;overflow:auto;margin:4px 0 0;user-select:text}
.mc-watch{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 6px;font-size:13px}
.mc-watch[hidden]{display:none}
.mc-watch .wt-info{flex:1;min-width:150px;color:var(--ink-2)}
.mc-watch button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:10px;min-height:34px;padding:0 10px;font:inherit;font-size:13px;cursor:pointer}
`;
