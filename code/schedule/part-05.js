// schedule.js — 조각 5 (읽기용으로 편 사본. 원본: server/schedule.js)
// 이 조각의 이름들: agoText, loadAlerts, updDay, changesHtml, runServerUpdate, serverUpdateBanner



// ---------- 관리자: 문제 알림 (가족 휴대폰 자료 끊김, 화면·서버 오류) ----------
const agoText = (t, now) => {
  if (!t) return "받은 적 없음";
  const m = Math.round((now - t) / 60);
  return m < 60 ? `${m}분 전` : m < 48 * 60 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};
async function loadAlerts(box) {
  if (!box) return;
  let a;
  try {
    a = await api("/alerts");
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const dev = a.devices.length
    ? `<ul class="alert-list">${a.devices
        .map(
          (d) => `<li><b>${esc(d.emoji || "")} ${esc(d.name)}</b>
            <span class="${d.loc_bad ? "bad" : "ok"}">📍 동선 ${esc(agoText(d.loc, a.now))}</span>
            <span class="${d.health_bad ? "bad" : "ok"}">❤️ 헬스 ${esc(agoText(d.health, a.now))}</span></li>`,
        )
        .join(
          "",
        )}</ul><p class="hint">동선은 36시간, 헬스는 12시간 넘게 안 들어오면 빨간색이에요. 그 사람 폰의 OwnTracks·HC Webhook 배터리 '제한 없음'과 로그를 확인해 주세요.</p>`
    : '<p class="hint">휴대폰을 연결한 가족이 아직 없어요.</p>';
  const when = (t) =>
    new Date(t * 1000).toLocaleString("ko-KR", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const errs = a.errors.length
    ? `<ul class="alert-list errs">${a.errors
        .slice(0, 30)
        .map(
          (
            e,
          ) => `<li class="${e.seen ? "seen" : ""}"><details><summary><b>${esc(e.name || "?")}</b> · ${esc(when(e.at))} · ${esc(e.kind)}<br><span>${esc(e.msg)}</span></summary>
            <small>${esc(e.page)}<br>${esc(e.detail)}<br>${esc(e.ua)}</small></details></li>`,
        )
        .join(
          "",
        )}</ul>${a.unseen ? '<button type="button" class="btn" data-act="alerts-seen">모두 확인했어요</button>' : ""}`
    : '<p class="hint">최근 오류가 없어요 👍</p>';
  box.innerHTML = `<h4 style="margin:4px 0">휴대폰 자료</h4>${dev}<h4 style="margin:12px 0 4px">오류 (최근 60일${a.unseen ? `, 새로 ${a.unseen}건` : ""})</h4>${errs}`;
  const btn = $('[data-act="alerts-seen"]', box);
  if (btn)
    btn.onclick = async () => {
      try {
        await busy(btn, () => api("/alerts/seen", send("POST", {})));
        store.alerts = Math.max(0, (store.alerts || 0) - a.unseen);
        const dot = $(".gear-btn .alert-dot");
        if (dot) store.alerts ? (dot.textContent = store.alerts) : dot.remove();
        loadAlerts(box);
      } catch (err) {
        toast(err.message);
      }
    };
}

// ───────── 범용판 서버 업데이트: 바뀐 점 · 업데이트 · 자동 업데이트 ─────────
const updDay = (ms) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
function changesHtml(list) {
  return (list || [])
    .map(
      (r) =>
        `<div class="upd-rel"><div class="upd-rel-h"><b>${esc(r.v)}</b>${r.at ? ` <small>${esc(updDay(r.at))} 나옴</small>` : ""}</div>${r.title ? `<div class="upd-title">${esc(r.title)}</div>` : ""}${
          r.items && r.items.length ? `<ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""
        }</div>`,
    )
    .join("");
}
injectStyle(
  "upd-css",
  `.upd-rel{margin:8px 0;padding:8px 10px;border-radius:10px;background:var(--paper);color:var(--ink)}.upd-rel-h small{color:var(--ink-3)}.upd-title{font-weight:600;margin:2px 0}.upd-rel ul{margin:4px 0 0;padding-left:18px}.upd-rel li{margin:2px 0;line-height:1.45}.upd-wait{margin-top:8px}.upd-wait details{margin-top:4px}.upd-sheet .upd-rel{background:var(--rule)}`,
);
// 받은 버전 보관본으로 올려요 (화면이 안 뜨면 감시 스크립트가 되돌려요)
async function runServerUpdate(v, btn, box, note, { ask = true } = {}) {
  if (ask) {
    const s = openSheet({
      title: `새 서버 ${v.latest}`,
      className: "upd-sheet",
      body: `<p>지금 ${esc(v.current)} → <b>${esc(v.latest)}</b></p>${changesHtml(v.changes)}<p class="hint">기록(데이터)은 그대로예요. 업데이트 뒤 화면이 제대로 안 뜨면 저절로 바로 전 버전으로 돌아가요.</p><div class="btn-row"><button type="button" class="btn" data-u="no">나중에</button><button type="button" class="btn primary" data-u="go">업데이트</button></div>`,
    });
    const go = await new Promise((res) => {
      s.body.addEventListener("click", (e) => {
        const b = e.target.closest("[data-u]");
        if (!b) return;
        res(b.dataset.u === "go");
        closeSheet(s);
      });
    });
    if (!go) return false;
  }
  if (note) note.textContent = "받는 중…";
  const res = await fetch(`/api/update/zip?v=${encodeURIComponent(v.latest)}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`받지 못했어요 (HTTP ${res.status})`);
  const file = new File([await res.blob()], "server.zip", { type: "application/zip" });
  await zipUpdate(btn || document.createElement("button"), box, file);
  return true;
}
// 관리자가 앱을 열면: 사흘 지난 새 서버가 있으면 아래에 띠 (자동 업데이트를 켰으면 띠 없이 바로 올려요)
export async function serverUpdateBanner() {
  try {
    if (!store.me || !store.me.admin) return;
    if (sessionStorage.getItem("updChecked")) return;
    sessionStorage.setItem("updChecked", "1");
    const v = await api("/update/check");
    if (!v || v.personal || !v.latest || !v.ready) return;
    if (v.auto) {
      const tried = storageGet("updAutoTried", {});
      if (tried[v.latest]) return;
      tried[v.latest] = Date.now();
      storageSet("updAutoTried", tried);
      toast(`🆕 새 서버 ${v.latest}로 자동 업데이트해요. 잠시 뒤 저절로 새로고침돼요.`, { ms: 6000 });
      return runServerUpdate(v, null, null, null, { ask: false });
    }
    if (storageGet("updLater", "") === v.latest) return;
    if (document.querySelector("[data-updbar]")) return;
    const bar = document.createElement("div");
    bar.dataset.updbar = "1";
    bar.style.cssText =
      "position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:8999;background:#2b4a8c;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:14px;display:flex;gap:8px;align-items:center";
    const first = v.changes && v.changes[0];
    bar.innerHTML = `<span style="flex:1">🆕 새 서버 <b>${esc(v.latest)}</b>이 있어요${first && first.title ? `<br><small style="opacity:.85">${esc(first.title.slice(0, 60))}</small>` : ""}</span><button type="button" data-u="go" style="border:0;border-radius:10px;background:#fff;color:#2b4a8c;font-weight:800;padding:8px 12px;white-space:nowrap">바뀐 점·업데이트</button><button type="button" data-u="later" aria-label="나중에" style="border:0;background:none;color:#fff;font-size:18px;padding:4px 6px">✕</button>`;
    document.body.appendChild(bar);
    bar.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-u]");
      if (!b) return;
      if (b.dataset.u === "later") {
        storageSet("updLater", v.latest);
        bar.remove();
        return;
      }
      bar.remove();
      try {
        await runServerUpdate(v, null, null, null);
      } catch (err) {
        toast(`업데이트를 못 했어요: ${err.message}`, { sticky: true });
      }
    });
  } catch {}
}
