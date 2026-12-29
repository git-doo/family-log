// kidsnote.js — 조각 1 (읽기용으로 편 사본. 원본: server/kidsnote.js)
// 이 조각의 이름들: KIND, md, ago, CM_FROM, appLink, hmOf, cmHtml, KIDS, authorFor, img, openKidsnote, statusText, mountKidsnoteSettings, CSS

// 나의 기록장 — 🏫 키즈노트 화면 (kidsnote.js)
// 서버가 키즈노트에서 가져온 알림장·앨범·공지와 사진을 날짜순으로 보여 줘요.
// 화면을 열면 남은 사진을 이어서 받아요(한 번에 20장쯤씩, 무료 한도 안에서).
import {
  $,
  $$,
  api,
  send,
  esc,
  store,
  toast,
  openSheet,
  confirmSheet,
  injectStyle,
  openViewer,
  WEEK,
  weekday,
  todayStr,
  dataChanged,
} from "./core.js";

const KIND = { report: ["📒", "알림장"], album: ["📷", "앨범"], notice: ["📢", "공지"] };
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${WEEK[weekday(d)]})`;
const ago = (t) => {
  if (!t) return "아직 안 함";
  const s = Math.floor(Date.now() / 1000) - t;
  return s < 90
    ? "방금"
    : s < 3600
      ? `${Math.floor(s / 60)}분 전`
      : s < 86400
        ? `${Math.floor(s / 3600)}시간 전`
        : `${Math.floor(s / 86400)}일 전`;
};
const CM_FROM = "2026-11-01"; // 이 날짜부터 쓴 글은 댓글도 보여 줘요
// 키즈노트 앱 열기: 안드로이드는 앱(없으면 플레이스토어), 그 밖에는 키즈노트 웹
const appLink = () =>
  /Android/i.test(navigator.userAgent)
    ? `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.vaultmicro.kidsnote;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.vaultmicro.kidsnote")};end`
    : "https://www.kidsnote.com/";
const hmOf = (iso) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 9 * 3600e3).toISOString();
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} ${d.slice(11, 16)}`;
};
const cmHtml = (list) => {
  if (!list) return '<p class="kn-cm-empty">댓글 불러오는 중…</p>';
  if (!list.length) return '<p class="kn-cm-empty">댓글 없음</p>';
  const one = (c, reply) =>
    `<div class="kn-cm${reply ? " re" : ""}${/teacher|staff|center/i.test(c.role) ? " t" : ""}"><b>${esc(c.who || "")}</b><span>${esc(c.text)}</span><small>${esc(hmOf(c.at))}</small></div>${(c.replies || []).map((x) => one(x, true)).join("")}`;
  return list.map((c) => one(c, false)).join("");
};
// 댓글 작성자 이름: 이 폰에서 마지막에 쓴 이름(아이별), 없으면 '지우 엄마'
let KIDS = [];
const authorFor = (x) => {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem("knAuthor") || "{}") || {};
    } catch {
      return {};
    }
  })();
  const name = x.child_name || "";
  if (saved[name]) return saved[name];
  const k = KIDS.find((c) => c.name === name) || KIDS[0] || {};
  const short = String(k.name || name).length >= 3 ? String(k.name || name).slice(1) : k.name || name;
  return `${short} ${k.rel || "엄마"}`.trim();
};
const img = (id, i, small) => `/api/kidsnote/img/${id}/${i}${small ? "s" : ""}`;

export async function openKidsnote({ onClose = null } = {}) {
  injectStyle("kidsnote-css", CSS);
  const box = document.createElement("div");
  box.className = "kn";
  box.innerHTML = `<div class="kn-bar"><div class="kn-chips kn-child"></div><div class="kn-chips kn-kind">${[
    ["", "전체"],
    ["report", "📒 알림장"],
    ["album", "📷 앨범"],
    ["notice", "📢 공지"],
  ]
    .map(([k, t]) => `<button type="button" data-kk="${k}" aria-pressed="${k === "" ? "true" : "false"}">${t}</button>`)
    .join("")}</div><p class="kn-st hint">확인 중…</p></div><div class="kn-list"></div><div class="kn-more"></div>`;
  const sheet = openSheet({ title: "🏫 키즈노트", body: box, className: "sheet-wide" });
  const F = { child: "", kind: "", items: [], end: false, open: true, cm: {} };
  const stEl = $(".kn-st", box);
  const listEl = $(".kn-list", box);
  const moreEl = $(".kn-more", box);
  const close0 = sheet.onClose;
  sheet.onClose = () => {
    F.open = false;
    try {
      localStorage.setItem("knSeen", JSON.stringify(Math.floor(Date.now() / 1000))); // 보고 닫으면 'N' 지워요
    } catch {
      /* 저장 못 해도 괜찮아요 */
    }
    if (close0) close0();
    if (onClose) onClose();
  };

  const card = (x) => {
    const [emo, label] = KIND[x.kind] || ["📌", ""];
    const n = x.n_img || 0;
    const photos = Array.from({ length: n }, (_, i) =>
      i < x.done
        ? `<button type="button" class="kn-ph" data-ph="${i}"><img src="${img(x.id, i, true)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('bad')"></button>`
        : '<span class="kn-ph wait" aria-label="받는 중">⏳</span>',
    ).join("");
    const who = x.kind === "notice" ? x.child_name || "원 공지" : x.child_name;
    const long = (x.content || "").length > 160 || (x.content || "").split("\n").length > 4;
    return `<article class="kn-card" data-id="${esc(x.id)}">
      <header><b>${md(x.date)}</b><span class="kn-tag k-${x.kind}">${emo} ${label}</span><span class="kn-who">${esc(who || "")}</span></header>
      ${x.kind !== "report" && x.title ? `<h4>${esc(x.title)}</h4>` : ""}
      ${x.content ? `<p class="kn-text${long ? " clamp" : ""}">${esc(x.content)}</p>${long ? '<button type="button" class="kn-open">더 보기</button>' : ""}` : ""}
      ${n ? `<div class="kn-phs">${photos}</div>` : ""}
      ${x.video ? '<p class="kn-vid">🎬 영상은 키즈노트 앱에서 볼 수 있어요</p>' : ""}
      ${x.author || x.class_name ? `<p class="kn-by">${esc([x.class_name, x.author].filter(Boolean).join(" · "))}</p>` : ""}
      ${x.date >= CM_FROM ? `<div class="kn-cms">${cmHtml(F.cm[x.id])}</div>` : ""}
      <div class="kn-acts">${store.me && store.me.perms && store.me.perms.edit ? '<button type="button" class="btn sm" data-write>💬 댓글 쓰기</button>' : ""}<a class="btn sm" href="${esc(appLink())}" target="_blank" rel="noopener">키즈노트 앱에서 열기 <small>(${md(x.date)} ${label})</small></a></div>
      <form class="kn-wf" hidden><label class="kn-an">보내는 이름<input name="an" maxlength="30" value="${esc(authorFor(x))}" autocomplete="off"></label><textarea name="t" rows="3" maxlength="2000" placeholder="키즈노트에 올라갈 댓글 (선생님께 보여요)"></textarea><div class="kn-wb"><span class="hint">글자만 올라가요. 사진·영상은 키즈노트 앱에서 올려 주세요.</span><button type="submit" class="btn sm primary">올리기</button></div></form>
    </article>`;
  };
  const draw = () => {
    // 쓰던 댓글은 다시 그려도 그대로 남겨요
    const keep = {};
    for (const f of $$(".kn-wf", listEl)) if (!f.hidden) keep[f.closest(".kn-card").dataset.id] = f.elements.t.value;
    listEl.innerHTML = F.items.length
      ? F.items.map(card).join("")
      : '<p class="hint kn-empty">아직 가져온 글이 없어요. 잠시 기다리면 받아 와요.</p>';
    moreEl.innerHTML =
      F.items.length && !F.end ? '<button type="button" class="btn wide" data-more>더 보기</button>' : "";
    for (const [id, v] of Object.entries(keep)) {
      const f = $(`.kn-card[data-id="${id}"] .kn-wf`, listEl);
      if (f) {
        f.hidden = false;
        f.elements.t.value = v;
      }
    }
  };
  const drawCm = (id) => {
    const el = $(`.kn-card[data-id="${id}"] .kn-cms`, listEl);
    if (el) el.innerHTML = cmHtml(F.cm[id]);
  };
  // 11월부터 쓴 글의 댓글을 8개씩 불러와요
  const loadCm = async (fresh = false) => {
    const ids = F.items.filter((x) => x.date >= CM_FROM && (fresh || !F.cm[x.id])).map((x) => x.id);
    for (let i = 0; i < ids.length && F.open; i += 8) {
      try {
        const r = await api(`/kidsnote/comments?ids=${ids.slice(i, i + 8).join(",")}`);
        for (const [id, list] of Object.entries(r)) {
          F.cm[id] = list;
          drawCm(id);
        }
      } catch {
        break;
      }
    }
  };
  const qs = (extra = {}) => {
    const p = new URLSearchParams({ limit: "30", ...extra });
    if (F.child) p.set("child", F.child);
    if (F.kind) p.set("kind", F.kind);
    return p.toString();
  };
  const load = async (more = false) => {
    try {
      const last = F.items[F.items.length - 1];
      const rows = await api(
        `/kidsnote?${qs(more && last ? { before: last.date, after_id: last.id } : { limit: String(Math.max(30, F.items.length)) })}`,
      );
      F.items = more ? F.items.concat(rows) : rows;
      F.end = rows.length < 30;
      for (const x of rows)
        if (!F.cm[x.id] && x.comments_at && Date.now() / 1000 - x.comments_at < 1200)
          F.cm[x.id] = JSON.parse(x.comments || "[]");
      draw();
      loadCm();
    } catch (err) {
      listEl.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    }
  };
  const status = async () => {
    const s = await api("/kidsnote/status");
    const kids = s.children || [];
    KIDS = kids;
    const names = [...new Set(kids.map((k) => k.name))];
    $(".kn-child", box).innerHTML =
      names.length > 1
        ? [["", "모두"], ...names.map((n) => [n, n])]
            .map(
              ([k, t]) =>
                `<button type="button" data-kc="${esc(k)}" aria-pressed="${k === F.child}">${esc(t)}</button>`,
            )
            .join("")
        : "";
    stEl.textContent = statusText(s);
    return s;
  };
  // 남은 사진·예전 글을 이어서 받기 (화면이 열려 있는 동안 계속, 한 번에 20장쯤)
  const pull = async () => {
    let s = await status().catch(() => null);
    if (!s || !s.configured) {
      stEl.textContent = "키즈노트가 연결되지 않았어요. ⚙ 설정 → 🏫 키즈노트 연결에서 아이디를 넣어 주세요.";
      return;
    }
    let first = true;
    let fails = 0;
    for (let k = 0; k < 600 && F.open; k++) {
      if (!first && !s.pending && !s.backlog) break;
      first = false;
      try {
        s = await api("/kidsnote/sync", send("POST", {}));
        fails = 0;
      } catch (err) {
        // 서버가 잠깐 바쁘거나 끊겨도 몇 번은 다시 해요
        if (++fails >= 3) {
          stEl.textContent = `⚠️ ${err.message}`;
          return;
        }
        await new Promise((r) => setTimeout(r, 4000));
        continue;
      }
      if (!F.open) return;
      if (s.busy) {
        stEl.textContent = "다른 기기에서 받는 중이에요…";
        await new Promise((r) => setTimeout(r, 6000));
        continue;
      }
      if (s.error) {
        stEl.textContent = `⚠️ ${s.error}`;
        return;
      }
      stEl.textContent =
        s.pending || s.backlog
          ? `받는 중… 남은 사진 ${s.pending.toLocaleString("ko-KR")}장${s.backlog ? " · 예전 글 확인 중" : ""} · 이 화면을 열어 두면 계속 받아요`
          : "✅ 모두 받았어요";
      if (s.added || s.saved) await load();
    }
    await status().catch(() => {});
  };

  box.addEventListener("click", (e) => {
    const t = e.target;
    const kc = t.closest("[data-kc]");
    if (kc) {
      F.child = kc.dataset.kc;
      $$("[data-kc]", box).forEach((b) => b.setAttribute("aria-pressed", String(b === kc)));
      F.items = [];
      return load();
    }
    const kk = t.closest("[data-kk]");
    if (kk) {
      F.kind = kk.dataset.kk;
      $$("[data-kk]", box).forEach((b) => b.setAttribute("aria-pressed", String(b === kk)));
      F.items = [];
      return load();
    }
    if (t.closest("[data-more]")) return load(true);
    if (t.closest("[data-write]")) {
      const f = t.closest(".kn-card").querySelector(".kn-wf");
      f.hidden = !f.hidden;
      if (!f.hidden) f.elements.t.focus();
      return;
    }
    if (t.closest(".kn-open")) {
      const p = t.closest(".kn-card").querySelector(".kn-text");
      p.classList.toggle("clamp");
      t.closest(".kn-open").textContent = p.classList.contains("clamp") ? "더 보기" : "접기";
      return;
    }
    const ph = t.closest("[data-ph]");
    if (ph) {
      const id = ph.closest(".kn-card").dataset.id;
      const x = F.items.find((y) => y.id === id);
      if (!x) return;
      const items = Array.from({ length: x.done }, (_, i) => ({
        kind: "image",
        id: `${id}-${i}`,
        src: img(id, i, false),
      }));
      openViewer(items, Number(ph.dataset.ph));
    }
  });

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.closest(".kn-wf");
    if (!f) return;
    const id = f.closest(".kn-card").dataset.id;
    const text = f.elements.t.value.trim();
    const an = f.elements.an.value.trim();
    if (!an) return toast("보내는 이름을 넣어 주세요. (예: 지우 엄마)");
    if (!text) return toast("댓글을 입력해 주세요.");
    const ok = await confirmSheet(
      `'${an}' 이름으로 키즈노트에 이 댓글을 올릴까요? 선생님께 보여요.\n\n"${text.slice(0, 120)}"`,
      { ok: "올리기" },
    );
    if (!ok) return;
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    btn.textContent = "올리는 중…";
    try {
      const r = await api(`/kidsnote/comments/${id}`, send("POST", { content: text, author_name: an }));
      try {
        const x = F.items.find((y) => y.id === id) || {};
        const saved = JSON.parse(localStorage.getItem("knAuthor") || "{}") || {};
        saved[x.child_name || ""] = an;
        localStorage.setItem("knAuthor", JSON.stringify(saved));
      } catch {
        /* 기억 못 해도 괜찮아요 */
      }
      F.cm[id] = r.comments;
      f.elements.t.value = "";
      f.hidden = true;
      drawCm(id);
      if (!$(`.kn-card[data-id="${id}"] .kn-cms`, listEl)) toast("올렸어요");
      else toast("키즈노트에 올렸어요");
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: "닫기", onClick: () => {} } });
    } finally {
      btn.disabled = false;
      btn.textContent = "올리기";
    }
  });

  await load();
  pull();
  return sheet;
}

function statusText(s) {
  if (!s.configured) return "키즈노트가 연결되지 않았어요.";
  const parts = [`글 ${s.items}개 · 사진 ${s.images}장`, `마지막 확인 ${ago(s.sync_at)}`];
  if (s.pending) parts.push(`남은 사진 ${s.pending}장`);
  if (s.error) parts.push(`⚠️ ${s.error}`);
  return parts.join(" · ");
}

/* ================= ⚙ 키즈노트 연결 (관리자) ================= */
export async function mountKidsnoteSettings(box) {
  injectStyle("kidsnote-css", CSS);
  const draw = async () => {
    let s;
    try {
      s = await api("/kidsnote/status");
    } catch (err) {
      box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
      return;
    }
    const kids = (s.children || [])
      .map((k) => {
        const m = (store.members || []).find((x) => x.id === k.member);
        return `<li>${esc(k.name)}${k.center_name ? ` <small>${esc(k.center_name)}</small>` : ""} → ${m ? `${esc(m.emoji || "")} ${esc(m.name)}` : "<small>가족 구성원과 연결 안 됨</small>"}</li>`;
      })
      .join("");
    box.innerHTML = `
      ${s.configured ? `<p class="kn-line">${esc(statusText(s))}</p>${kids ? `<ul class="kn-kids">${kids}</ul>` : ""}` : '<p class="hint">키즈노트의 알림장·앨범·공지와 사진을 매일 자동으로 가져와 <b>🏫 키즈노트</b> 화면에 모아요. 사진은 키즈노트가 줄여 둔 크기로 저장해요(저장공간 절약).</p>'}
      <form class="kn-form" autocomplete="off">
        <label>키즈노트 아이디<input name="user" value="${esc(s.user || "")}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <label>비밀번호<input name="pass" type="password" placeholder="${s.configured ? "바꿀 때만 입력" : ""}" autocomplete="new-password"></label>
        <label>이 날짜부터 가져오기<input name="since" type="date" value="${esc(s.since || "2026-03-01")}" max="${todayStr()}"></label>
        <div class="kn-btns"><button type="submit" class="btn sm primary">저장하고 연결 확인</button>${s.configured ? '<button type="button" class="btn sm" data-kn="open">🏫 화면 열기</button><button type="button" class="btn sm danger" data-kn="off">연결 끊기</button>' : ""}</div>
      </form>
      <details class="kn-how"><summary>알아 둘 점</summary><p class="hint">· 키즈노트 공식 기능이 아니라 키즈노트 웹사이트 방식을 그대로 써요. 키즈노트가 사이트를 바꾸면 멈출 수 있어요.<br>· 카카오·네이버 등 간편로그인만 쓰면 키즈노트 앱에서 비밀번호를 만든 뒤 넣어 주세요. 2단계 인증이 켜져 있으면 자동 로그인이 안 돼요.<br>· 로그인은 한 달에 한 번 정도만 해요(자주 로그인하면 키즈노트가 막을 수 있어요). 비밀번호는 우리 서버(D1)에만 저장되고 화면에는 다시 보이지 않아요.<br>· 영상은 저장공간이 커서 가져오지 않아요. 키즈노트 앱에서 보세요.</p></details>`;
  };
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    btn.textContent = "확인 중…";
    try {
      const r = await api(
        "/kidsnote/setup",
        send("PUT", { user: f.elements.user.value, pass: f.elements.pass.value, since: f.elements.since.value }),
      );
      store.features = { ...(store.features || {}), kidsnote: true };
      dataChanged("all"); // 달력 아래 '🏫 키즈노트 보기' 줄을 바로 보여 줘요
      toast(`키즈노트 연결됨 · 아이 ${r.children.length}명. 달력 아래 '🏫 키즈노트'에서 볼 수 있어요.`, { ms: 5000 });
      await draw();
    } catch (err) {
      toast(err.message, { sticky: true, action: { label: "닫기", onClick: () => {} } });
      btn.disabled = false;
      btn.textContent = "저장하고 연결 확인";
    }
  });
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-kn]");
    if (!b) return;
    if (b.dataset.kn === "open") return openKidsnote();
    if (b.dataset.kn === "off") {
      try {
        await api("/kidsnote/setup", { method: "DELETE" });
        store.features = { ...(store.features || {}), kidsnote: false };
        toast("키즈노트 연결을 끊었어요. 이미 가져온 글·사진은 남아 있어요.");
        await draw();
      } catch (err) {
        toast(err.message);
      }
    }
  });
  await draw();
}

const CSS = `
.kn-bar{position:sticky;top:-1px;z-index:2;background:var(--sheet);padding:2px 0 6px;display:grid;gap:6px}
.kn-chips{display:flex;gap:6px;flex-wrap:wrap}
.kn-chips:empty{display:none}
.kn-chips button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:999px;min-height:34px;padding:0 12px;font:inherit;font-size:13px;cursor:pointer}
.kn-chips button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.kn-st{margin:0;font-size:12.5px}
.kn-list{display:grid;gap:10px}
.kn-card{border:1px solid var(--rule);border-radius:14px;background:var(--sheet);padding:10px 12px;display:grid;gap:6px}
.kn-card header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px}
.kn-tag{font-size:12px;border-radius:999px;padding:1px 8px;background:var(--paper);border:1px solid var(--rule)}
.kn-tag.k-report{background:var(--jade-tint);border-color:transparent}
.kn-tag.k-notice{background:var(--gold-tint);border-color:transparent}
.kn-who{color:var(--ink-2);font-size:13px}
.kn-card h4{margin:0;font-size:15px}
.kn-text{margin:0;white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.55}
.kn-text.clamp{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}
.kn-open{appearance:none;border:0;background:none;color:var(--jade);font:inherit;font-size:13px;padding:0;justify-self:start;cursor:pointer}
.kn-phs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.kn-ph{appearance:none;border:0;padding:0;background:var(--paper);border-radius:8px;overflow:hidden;aspect-ratio:1;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px}
.kn-ph img{width:100%;height:100%;object-fit:cover;display:block}
.kn-ph.bad img{display:none}
.kn-ph.bad::after{content:'✕';color:var(--ink-3)}
.kn-ph.wait{cursor:default;opacity:.6}
.kn-vid,.kn-by{margin:0;font-size:12px;color:var(--ink-3)}
.kn-more{margin-top:10px}
.kn-cms{display:grid;gap:4px;border-top:1px solid var(--rule);padding-top:6px}
.kn-cm{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:6px;font-size:13px;line-height:1.45}
.kn-cm b{font-weight:600}
.kn-cm span{white-space:pre-wrap;word-break:break-word}
.kn-cm small{grid-column:2;font-size:11px;color:var(--ink-3)}
.kn-cm.t b{color:var(--jade)}
.kn-cm.re{margin-left:14px}
.kn-cm-empty{margin:0;font-size:12px;color:var(--ink-3)}
.kn-acts{display:flex;flex-wrap:wrap;gap:6px}
.kn-acts a.btn{text-decoration:none;display:inline-flex;align-items:center;gap:4px}
.kn-acts small{font-weight:400;color:var(--ink-3)}
.kn-wf{display:grid;gap:6px}
.kn-an{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-2)}
.kn-an input{flex:1;min-width:0;border:1px solid var(--rule);border-radius:8px;padding:5px 8px;font:inherit;font-size:14px;background:var(--paper);color:var(--ink)}
.kn-wf textarea{border:1px solid var(--rule);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;background:var(--paper);color:var(--ink);resize:vertical}
.kn-wb{display:flex;gap:8px;align-items:center;justify-content:space-between}
.kn-wb .hint{font-size:11.5px}
.kn-empty{text-align:center;padding:24px 0}
.kn-line{margin:0 0 6px;font-size:13px;color:var(--ink-2)}
.kn-kids{margin:0 0 8px;padding-left:18px;font-size:13.5px}
.kn-kids small{color:var(--ink-3)}
.kn-form{display:grid;gap:8px}
.kn-form label{display:grid;gap:3px;font-size:12.5px;color:var(--ink-2)}
.kn-form input{border:1px solid var(--rule);border-radius:10px;padding:8px 10px;font:inherit;font-size:15px;background:var(--paper);color:var(--ink)}
.kn-btns{display:flex;flex-wrap:wrap;gap:6px}
.kn-how{margin-top:8px;font-size:13px}
.kn-how summary{cursor:pointer;color:var(--ink-2);font-weight:600}
@media (min-width:600px){.kn-phs{grid-template-columns:repeat(6,minmax(0,1fr))}}
`;
