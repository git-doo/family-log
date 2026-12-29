// scrap.js — 조각 1 (읽기용으로 편 사본. 원본: server/scrap.js)
// 이 조각의 이름들: CSS, SITES, siteOf, siteLabel, siteCls, URL_RE, trimUrl, normUrl, lowValue, box, list, query, siteFilter, filling, showN, mount, mountScrap, load, matches, draw, card, onClick, fromShots, openPaste, openEdit, fillPending, parseKakao, textsFromZip, pickText, openKakao

// 우리가족 기록장 — 스크랩 (scrap.js)
// 유튜브·인스타그램·페이스북·블로그 주소를 붙여넣으면 서버가 내용을 읽어 짧게 요약해서 모아 둬요.
// 카톡 '대화 내보내기' 파일(.txt 또는 .zip)에서 주소만 골라 한꺼번에 넣을 수도 있어요.
import {
  $,
  $$,
  esc,
  api,
  send,
  injectStyle,
  openSheet,
  closeSheet,
  confirmSheet,
  busy,
  toast,
  can,
  storageGet,
  storageSet,
} from "./core.js";

const CSS = `
.scp{max-width:900px;margin:0 auto;padding:6px 6px 120px;display:grid;gap:12px}
.scp-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.scp-head h1{margin:0;font-size:26px;letter-spacing:-.01em}
.scp .md-sec{border:1px solid var(--rule);border-radius:18px;background:var(--sheet);padding:12px 12px 10px;display:grid;gap:10px;min-width:0}
.scp .md-sec > header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.scp .md-sec > header h2{margin:0;font-size:18px}
.scp .md-sec > header h2 small{font-size:13px;color:var(--ink-3);font-weight:600;margin-left:4px}
.md-chip{appearance:none;flex:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 11px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.md-chip[aria-pressed="true"]{background:var(--jade);border-color:var(--jade);color:var(--jade-ink)}
.md-empty{margin:0;padding:14px 4px;color:var(--ink-3);font-size:14px;text-align:center}
.sc-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:2px 0 8px}
.sc-tools .md-chip{min-height:32px;font-size:12.5px}
.sc-find input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 11px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
.sc-pend{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;padding:8px 10px;border-radius:10px;background:var(--gold-tint,#fff3bf);font-size:13px}
.sc-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.sc-card{display:grid;grid-template-columns:84px minmax(0,1fr);gap:10px;border:1px solid var(--rule);border-radius:14px;background:var(--paper);padding:9px;position:relative}
.sc-card .th{width:84px;height:84px;border-radius:10px;overflow:hidden;background:var(--sheet);display:flex;align-items:center;justify-content:center;font-size:30px;text-decoration:none;color:var(--ink-3);position:relative}
.sc-card .th img{position:absolute;inset:0}
.sc-card .th img{width:100%;height:100%;object-fit:cover}
.sc-card .bd{min-width:0;display:grid;gap:3px;align-content:start}
.sc-card .top{display:flex;gap:6px;align-items:center;font-size:11.5px;color:var(--ink-3);min-width:0}
.sc-card .top .site{font-weight:800;border-radius:6px;padding:1px 6px;color:#fff;flex:none}
.sc-card .top .who{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-card .tt{font-size:14.5px;font-weight:800;line-height:1.35;word-break:break-all;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.sc-card .sm{margin:0;padding:0 0 0 14px;font-size:12.8px;line-height:1.45;color:var(--ink-2)}
.sc-card .sm li{margin:1px 0}
.sc-card .tg{display:flex;gap:4px;flex-wrap:wrap}
.sc-card .tg button{appearance:none;border:0;background:color-mix(in srgb,var(--jade) 12%,transparent);color:var(--jade);font:inherit;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;cursor:pointer}
.sc-card .nt{font-size:12px;color:var(--ink-3);white-space:pre-line}
.sc-card .ac{display:flex;gap:6px;flex-wrap:wrap;margin-top:3px}
.sc-card .ac a,.sc-card .ac button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);font:inherit;font-size:12px;border-radius:8px;padding:3px 9px;text-decoration:none;cursor:pointer}
.sc-card .st{font-size:11.5px;color:var(--warn,#b35c00)}
.sc-more{width:100%;margin-top:8px}
.site-youtube{background:#e62117}.site-instagram{background:#c13584}.site-facebook{background:#1877f2}.site-naver{background:#03c75a}.site-tiktok{background:#111}.site-threads{background:#111}.site-web{background:#6b7280}
.sc-imp-sum{font-size:13px;color:var(--ink-2);margin:4px 0 8px}
.sc-imp-list{list-style:none;margin:6px 0 10px;padding:0;display:grid;gap:5px;max-height:52vh;overflow:auto}
.sc-imp-list label{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:start;border:1px solid var(--rule);border-radius:10px;background:var(--paper);padding:6px 8px;cursor:pointer}
.sc-imp-list input{width:19px;height:19px;margin-top:2px;accent-color:var(--jade)}
.sc-imp-list .u{font-size:12.5px;word-break:break-all;color:var(--ink)}
.sc-imp-list small{display:block;font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-imp-list li.had label{opacity:.55}
.sc-paste textarea{width:100%;box-sizing:border-box;min-height:110px;font:inherit;font-size:15px;padding:10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
`;

const SITES = {
  youtube: ["▶", "YouTube"],
  instagram: ["◎", "Instagram"],
  facebook: ["f", "Facebook"],
  naver: ["N", "네이버"],
  tiktok: ["♪", "TikTok"],
  threads: ["@", "Threads"],
};
const siteOf = (u) => {
  let h = "";
  try {
    h = new URL(u).hostname.replace(/^www\.|^m\./, "");
  } catch {}
  if (/youtube\.com|youtu\.be/.test(h)) return "youtube";
  if (/instagram\.com/.test(h)) return "instagram";
  if (/facebook\.com|fb\.watch|fb\.me/.test(h)) return "facebook";
  if (/naver\.(com|me)/.test(h)) return "naver";
  if (/tiktok\.com/.test(h)) return "tiktok";
  if (/threads\.(net|com)/.test(h)) return "threads";
  return h || "web";
};
const siteLabel = (s) => (SITES[s] ? SITES[s][1] : s);
const siteCls = (s) => (SITES[s] ? `site-${s}` : "site-web");
const URL_RE = /https?:\/\/[^\s<>"'`)\]}]+/gi;
const trimUrl = (u) => u.replace(/[.,!?;:…~]+$/, "");
const normUrl = (u) => {
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()])
      if (/^(utm_|fbclid|igsh|igshid|si$|feature$|ref$|mibextid)/.test(k)) x.searchParams.delete(k);
    x.hash = "";
    return x.toString();
  } catch {
    return u;
  }
};
// 카톡 안 쓸모없는 주소 (지도·카톡 자체·짧은 이미지 주소 등)는 기본으로 체크를 빼요
const lowValue = (u) =>
  /(kakao\.com\/(talk|link)|talk\.kakao|kko\.to|map\.(naver|kakao)|naver\.me\/[A-Za-z0-9]{6,8}$|\.(jpg|jpeg|png|gif|webp)(\?|$)|play\.google|apps\.apple|toss\.im|kakaopay)/i.test(
    u,
  );

let box = null;
let list = [];
let query = "";
let siteFilter = storageGet("scSite", "") || "";
let filling = false;
let showN = 20;

// 스크랩 탭
export async function mount(panel) {
  injectStyle("scrap-css", CSS);
  panel.innerHTML =
    '<div class="scp"><header class="scp-head"><h1>스크랩</h1></header><section class="md-sec sc-sec" aria-label="스크랩"></section></div>';
  await mountScrap($(".sc-sec", panel));
}

export async function mountScrap(section) {
  box = section;
  injectStyle("scrap-css", CSS);
  box.innerHTML = `
    <header><h2>📌 모아 둔 링크<small class="sc-n"></small></h2>${can("edit") ? '<span style="display:flex;gap:6px"><button type="button" class="btn sm" data-sc="kakao">💬 카톡에서</button><button type="button" class="btn sm primary" data-sc="paste">+ 붙여넣기</button></span>' : ""}</header>
    <div class="sc-find"><input type="search" placeholder="제목·요약·태그·메모로 찾기" aria-label="스크랩 찾기" enterkeyhint="search"></div>
    <div class="sc-tools" role="group" aria-label="사이트"></div>
    <div class="sc-pend" hidden></div>
    <ul class="sc-list"></ul>`;
  box.addEventListener("click", onClick);
  $(".sc-find input", box).addEventListener("input", (e) => {
    query = e.target.value;
    showN = 20;
    draw();
  });
  await load();
}

async function load() {
  try {
    list = await api("/scraps");
  } catch (err) {
    list = [];
    toast(err.message);
  }
  draw();
}

function matches(x) {
  if (siteFilter && (siteFilter === "etc" ? SITES[x.site] : x.site !== siteFilter)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [x.title, x.summary, x.tags, x.note, x.context, x.author, x.url, x.sender].some((v) =>
    String(v || "")
      .toLowerCase()
      .includes(q.replace(/^#/, "")),
  );
}

function draw() {
  if (!box) return;
  $(".sc-n", box).textContent = list.length ? ` ${list.length}` : "";
  const counts = {};
  for (const x of list) {
    const k = SITES[x.site] ? x.site : "etc";
    counts[k] = (counts[k] || 0) + 1;
  }
  const chips = [
    ["", `전체 ${list.length}`],
    ...Object.keys(SITES)
      .filter((k) => counts[k])
      .map((k) => [k, `${siteLabel(k)} ${counts[k]}`]),
    ...(counts.etc ? [["etc", `기타 ${counts.etc}`]] : []),
  ];
  $(".sc-tools", box).innerHTML = list.length
    ? chips
        .map(
          ([k, t]) =>
            `<button type="button" class="md-chip" data-site="${k}" aria-pressed="${siteFilter === k}">${esc(t)}</button>`,
        )
        .join("")
    : "";
  const pend = list.filter((x) => x.status === "pending" || x.status === "quota");
  const pb = $(".sc-pend", box);
  pb.hidden = !pend.length || !can("edit");
  pb.innerHTML = pend.length
    ? `<span>요약 기다리는 스크랩 <b>${pend.length}</b>개${filling ? " · 요약하는 중…" : ""}</span>${filling ? "" : '<button type="button" class="btn sm primary" data-sc="fill">이어서 요약</button>'}`
    : "";
  const shown = list.filter(matches);
  const ul = $(".sc-list", box);
  if (!list.length) {
    ul.innerHTML =
      '<li class="md-empty">아직 스크랩이 없어요. 유튜브·인스타그램 주소를 붙여넣거나, 카톡 대화 내보내기 파일에서 한꺼번에 가져와 보세요.</li>';
    return;
  }
  if (!shown.length) {
    ul.innerHTML = '<li class="md-empty">찾는 스크랩이 없어요.</li>';
    return;
  }
  ul.innerHTML =
    shown.slice(0, showN).map(card).join("") +
    (shown.length > showN
      ? `<li><button type="button" class="btn sc-more" data-sc="more">더 보기 (${shown.length - showN}개 더)</button></li>`
      : "");
}

function card(x) {
  const ic = SITES[x.site] ? SITES[x.site][0] : "🔗";
  const sum = String(x.summary || "")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
  const tags = String(x.tags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const day = x.shared_at || String(x.created_at || "").slice(0, 10);
  const stTxt =
    {
      pending: "요약 기다리는 중",
      quota: "오늘 요약 한도를 다 써서 내일 이어서 요약해요",
      noai: "AI 연결이 아직 없어서 요약 없이 저장했어요",
      nometa: "로그인이 필요하거나 막힌 페이지라 내용을 못 읽었어요. 📷 캡처로 채우기로 화면을 올려 주세요",
      nosum: "요약을 못 만들었어요. ↻로 다시 해 보세요",
    }[x.status] || "";
  return `<li class="sc-card" data-id="${esc(x.id)}">
    <a class="th" href="${esc(x.url)}" target="_blank" rel="noopener">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<span aria-hidden="true">${ic}</span></a>
    <div class="bd">
      <div class="top"><span class="site ${siteCls(x.site)}">${esc(siteLabel(x.site))}</span><span class="who">${esc([x.author, x.sender ? `${x.sender} 보냄` : "", day ? day.slice(2).replace(/-/g, ".") : ""].filter(Boolean).join(" · "))}</span></div>
      <div class="tt">${esc(x.title || x.url)}</div>
      ${sum.length ? `<ul class="sm">${sum.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      ${tags.length ? `<div class="tg">${tags.map((t) => `<button type="button" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}</div>` : ""}
      ${x.note ? `<div class="nt">📝 ${esc(x.note)}</div>` : ""}
      ${stTxt ? `<div class="st">${esc(stTxt)}</div>` : ""}
      <div class="ac"><a href="${esc(x.url)}" target="_blank" rel="noopener">🔗 열기</a>${can("edit") ? '<button type="button" data-sc="shot" title="게시물 화면을 캡처해서 올리면 글자를 읽어 요약해요">📷 캡처로 채우기</button><button type="button" data-sc="edit">✏️ 고치기</button><button type="button" data-sc="refill">↻ 다시 요약</button><button type="button" data-sc="del">🗑</button>' : ""}</div>
    </div>
  </li>`;
}

async function onClick(e) {
  const t = e.target;
  const sb = t.closest("[data-site]");
  if (sb) {
    siteFilter = siteFilter === sb.dataset.site ? "" : sb.dataset.site;
    storageSet("scSite", siteFilter);
    showN = 20;
    return draw();
  }
  const tg = t.closest("[data-tag]");
  if (tg) {
    query = `#${tg.dataset.tag}`;
    $(".sc-find input", box).value = query;
    return draw();
  }
  const b = t.closest("[data-sc]");
  if (!b) return;
  const act = b.dataset.sc;
  const id = b.closest("[data-id]") && b.closest("[data-id]").dataset.id;
  const x = id && list.find((y) => y.id === id);
  if (act === "more") {
    showN += 30;
    return draw();
  }
  if (act === "paste") return openPaste();
  if (act === "kakao") return openKakao();
  if (act === "fill") return fillPending();
  if (act === "refill" && x) {
    return busy(b, async () => {
      try {
        const saved = await api(`/scraps/${encodeURIComponent(x.id)}/fill`, send("POST", {}));
        list = list.map((y) => (y.id === saved.id ? saved : y));
        draw();
      } catch (err) {
        toast(err.message);
      }
    });
  }
  if (act === "del" && x) {
    if (!(await confirmSheet("이 스크랩을 지울까요?", { ok: "삭제", danger: true }))) return;
    await api(`/scraps/${encodeURIComponent(x.id)}`, { method: "DELETE" });
    list = list.filter((y) => y.id !== x.id);
    draw();
    return toast("지웠어요.");
  }
  if (act === "edit" && x) return openEdit(x);
  if (act === "shot" && x) return fromShots(x, b);
}

// 캡처로 채우기: 게시물 화면 캡처(1~4장)의 글자를 읽어서 요약에 써요. 첫 장은 카드 사진으로
async function fromShots(x, b) {
  let med;
  try {
    med = await import("./med.js");
  } catch {
    return toast("사진 읽기 기능을 불러오지 못했어요.");
  }
  const files = (await med.pickFiles({ multiple: true })).slice(0, 4);
  if (!files.length) return;
  await busy(b, async () => {
    const texts = [];
    for (let i = 0; i < files.length; i++) {
      b.textContent = `글자 읽는 중 ${i + 1}/${files.length}`;
      try {
        const r = await med.readText(files[i], () => {});
        if (r.text) texts.push(r.text.trim());
      } catch (err) {
        toast(err.message);
      }
    }
    let image = "";
    try {
      b.textContent = "사진 올리는 중…";
      const up = await med.uploadPhoto(x.id, files[0], 1400);
      image = `/api/media/${up.thumb || up.id}`;
    } catch {}
    if (!texts.length && !image) return toast("캡처에서 글자를 읽지 못했어요.", { sticky: true });
    b.textContent = "요약하는 중…";
    try {
      const saved = await api(
        `/scraps/${encodeURIComponent(x.id)}/fill`,
        send("POST", { text: texts.join("\n\n"), image }),
      );
      list = list.map((y) => (y.id === saved.id ? saved : y));
      draw();
      toast(texts.length ? "캡처로 요약했어요." : "사진만 붙였어요 (글자는 못 읽었어요).");
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
}

// 붙여넣기: 주소가 하나면 같이 붙인 글을 '함께 보낸 글'로 요약에 써요. 주소가 여러 개면 모두 넣어요
function openPaste() {
  const sheet = openSheet({
    title: "스크랩 붙여넣기",
    body: `<div class="sc-paste">
      <p class="hint">유튜브·인스타그램·페이스북·블로그 주소를 붙여넣으세요. 로그인해야 보이는 글은 본문이나 설명을 같이 붙여넣으면 그 글로 요약해요.</p>
      <textarea placeholder="https://www.youtube.com/watch?v=…&#10;(본문·설명을 같이 붙여도 돼요)"></textarea>
      <label class="hint" style="display:block;margin-top:8px">📝 메모 (선택)<input type="text" class="sc-note" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid var(--rule);border-radius:10px;margin-top:4px"></label>
      <div class="row-act"><button type="button" class="btn primary" data-go>저장하고 요약</button></div>
    </div>`,
  });
  const ta = $("textarea", sheet.body);
  setTimeout(() => ta.focus(), 250);
  if (navigator.clipboard && navigator.clipboard.readText)
    navigator.clipboard
      .readText()
      .then((t) => {
        if (!ta.value && /https?:\/\//.test(t || "")) ta.value = t;
      })
      .catch(() => {});
  $("[data-go]", sheet.body).addEventListener("click", (e) =>
    busy(e.currentTarget, async () => {
      const text = ta.value.trim();
      const urls = [...new Set((text.match(URL_RE) || []).map(trimUrl).map(normUrl))];
      if (!urls.length) return toast("주소(https://…)가 없어요.");
      const rest = text.replace(URL_RE, " ").replace(/\s+/g, " ").trim();
      const note = $(".sc-note", sheet.body).value.trim();
      const items = urls.map((u) => ({ url: u, context: urls.length === 1 ? rest : "", note, source: "paste" }));
      const r = await api("/scraps", send("POST", { items }));
      closeSheet(sheet);
      if (!r.added.length) return toast(r.skipped ? "이미 스크랩해 둔 주소예요." : "저장할 주소가 없어요.");
      toast(
        `${r.added.length}개 저장했어요. 요약하는 중이에요…${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ""}`,
        { ms: 3000 },
      );
      await load();
      fillPending(r.added);
    }),
  );
}

function openEdit(x) {
  const sheet = openSheet({
    title: "스크랩 고치기",
    body: `<div class="sc-paste">
      <label class="hint">제목<input type="text" name="title" value="${esc(x.title || "")}" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid var(--rule);border-radius:10px;margin:4px 0 8px"></label>
      <label class="hint">요약 (한 줄에 하나)<textarea name="summary">${esc(x.summary || "")}</textarea></label>
      <label class="hint">태그 (쉼표로 나눠요)<input type="text" name="tags" value="${esc(x.tags || "")}" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid var(--rule);border-radius:10px;margin:4px 0 8px"></label>
      <label class="hint">📝 메모<textarea name="note" style="min-height:60px">${esc(x.note || "")}</textarea></label>
      <p class="hint" style="word-break:break-all">🔗 ${esc(x.url)}</p>
      <div class="row-act"><button type="button" class="btn primary" data-go>저장</button></div>
    </div>`,
  });
  $("[data-go]", sheet.body).addEventListener("click", (e) =>
    busy(e.currentTarget, async () => {
      const v = (n) => $(`[name="${n}"]`, sheet.body).value;
      const saved = await api(
        `/scraps/${encodeURIComponent(x.id)}`,
        send("PUT", { title: v("title"), summary: v("summary"), tags: v("tags"), note: v("note") }),
      );
      list = list.map((y) => (y.id === saved.id ? saved : y));
      closeSheet(sheet);
      draw();
    }),
  );
}

// 요약 기다리는 것을 하나씩 (서버 한 번에 하나라 무료 한도 안에서 안전해요)
async function fillPending(ids = null) {
  if (filling) return;
  filling = true;
  draw();
  let done = 0;
  let stop = "";
  try {
    const todo = ids || list.filter((x) => x.status === "pending" || x.status === "quota").map((x) => x.id);
    for (const id of todo) {
      try {
        const saved = await api(`/scraps/${encodeURIComponent(id)}/fill`, send("POST", {}));
        list = list.map((y) => (y.id === saved.id ? saved : y));
        done++;
        if (saved.status === "quota") {
          stop = "오늘 요약 한도를 다 써서 나머지는 내일 이어서 해요.";
          break;
        }
        if (saved.status === "noai") {
          stop = "Cloudflare에 AI 연결이 아직 없어서 요약 없이 제목·사진만 저장했어요.";
        }
        if (done % 3 === 0) draw();
      } catch (err) {
        stop = err.message;
        break;
      }
    }
  } finally {
    filling = false;
    draw();
  }
  if (stop) toast(stop, { sticky: true });
  else if (done > 1) toast(`${done}개 요약을 마쳤어요.`);
}

/* ================= 카톡 대화 내보내기에서 주소 가져오기 ================= */
// 지원하는 모양 (폰·PC 버전마다 달라요)
//  · 2026년 12월 5일 오전 8:47, 홍길동 : 메시지        (안드로이드)
//  · 2026. 12. 5. 오전 8:47, 홍길동 : 메시지           (안드로이드 새 버전)
//  · --------------- 2026년 12월 5일 토요일 ---------------  /  [홍길동] [오전 8:47] 메시지   (PC·아이폰)
export function parseKakao(text) {
  const lines = String(text || "")
    .replace(/\r/g, "")
    .split("\n");
  const out = [];
  let day = "";
  let sender = "";
  let msg = "";
  const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const flush = () => {
    if (!msg) return;
    const urls = msg.match(URL_RE) || [];
    for (const raw of urls) {
      const url = normUrl(trimUrl(raw));
      const ctx = msg.replace(URL_RE, " ").replace(/\s+/g, " ").trim().slice(0, 300);
      out.push({ url, shared_at: day, sender, context: ctx });
    }
    msg = "";
  };
  for (const line of lines) {
    let m;
    // 날짜 줄 (PC·아이폰)
    if ((m = line.match(/^-+\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*-+\s*$/))) {
      flush();
      day = ymd(m[1], m[2], m[3]);
      continue;
    }
    // 안드로이드: 날짜·시간, 이름 : 메시지
    if (
      (m = line.match(
        /^(\d{4})(?:년\s*|\.\s*)(\d{1,2})(?:월\s*|\.\s*)(\d{1,2})(?:일|\.)\s*(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}\s*,\s*([^:]+?)\s*:\s?(.*)$/,
      ))
    ) {
      flush();
      day = ymd(m[1], m[2], m[3]);
      sender = m[4].trim();
      msg = m[5];
      continue;
    }
    // 안드로이드: 날짜·시간만 있는 줄 (입장·사진 등) → 끝
    if (
      (m = line.match(
        /^(\d{4})(?:년\s*|\.\s*)(\d{1,2})(?:월\s*|\.\s*)(\d{1,2})(?:일|\.)\s*(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}/,
      ))
    ) {
      flush();
      day = ymd(m[1], m[2], m[3]);
      continue;
    }
    // PC·아이폰: [이름] [오전 8:47] 메시지
    if ((m = line.match(/^\[([^\]]+)\]\s*\[(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}\]\s?(.*)$/))) {
      flush();
      sender = m[1].trim();
      msg = m[2];
      continue;
    }
    // 이어지는 줄 (여러 줄 메시지)
    if (msg) msg += `\n${line}`;
    else if (URL_RE.test(line)) {
      URL_RE.lastIndex = 0;
      msg = line;
    }
    URL_RE.lastIndex = 0;
  }
  flush();
  // 같은 주소는 처음 보낸 것 하나만
  const seen = new Set();
  return out.filter((x) => {
    if (seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  });
}

// .zip 안의 .txt 꺼내기 (카톡 '대화 내보내기'에서 사진까지 고르면 zip이 와요). 외부 라이브러리 없이 브라우저 기능으로 풀어요
async function textsFromZip(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("zip 파일을 읽지 못했어요.");
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const texts = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (!/\.txt$/i.test(name)) continue;
    const lnl = dv.getUint16(off + 26, true);
    const lel = dv.getUint16(off + 28, true);
    const data = buf.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
    let raw;
    if (method === 0) raw = data;
    else if (method === 8)
      raw = new Uint8Array(
        await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
      );
    else continue;
    texts.push(new TextDecoder().decode(raw));
  }
  if (!texts.length) throw new Error("zip 안에 대화 글(.txt)이 없어요.");
  return texts.join("\n");
}

function pickText() {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".txt,.zip,text/plain,application/zip";
    inp.onchange = () => resolve((inp.files || [])[0] || null);
    inp.click();
  });
}

async function openKakao() {
  const f = await pickText();
  if (!f) return;
  let text = "";
  try {
    text = /\.zip$/i.test(f.name) || f.type === "application/zip" ? await textsFromZip(f) : await f.text();
  } catch (err) {
    return toast(err.message, { sticky: true });
  }
  const found = parseKakao(text);
  if (!found.length) return toast("대화에서 주소(https://…)를 찾지 못했어요.", { sticky: true });
  const have = new Set(list.map((x) => normUrl(x.url)));
  const rows = found.map((x) => ({ ...x, site: siteOf(x.url), had: have.has(x.url) }));
  const senders = [...new Set(rows.map((x) => x.sender).filter(Boolean))];
  const siteKeys = [...new Set(rows.map((x) => (SITES[x.site] ? x.site : "etc")))];
  const days = rows
    .map((x) => x.shared_at)
    .filter(Boolean)
    .sort();
  const firstDay = days[0] || "";
  const lastDay = days[days.length - 1] || "";
  let from = firstDay;
  let to = lastDay;
  const sheet = openSheet({
    title: "카톡에서 스크랩 가져오기",
    body: `<div>
      <p class="sc-imp-sum"></p>
      <p class="hint" style="margin:2px 0 4px">채널별로 한 번에 체크하거나 뺄 수 있어요</p>
      <div class="sc-tools sc-cats" data-f="site"></div>
      <div class="sc-range hint" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:2px 0 6px">기간 <input type="date" class="sc-from" value="${esc(firstDay)}" min="${esc(firstDay)}" max="${esc(lastDay)}" style="font:inherit;padding:5px;border:1px solid var(--rule);border-radius:8px"> ~ <input type="date" class="sc-to" value="${esc(lastDay)}" min="${esc(firstDay)}" max="${esc(lastDay)}" style="font:inherit;padding:5px;border:1px solid var(--rule);border-radius:8px"></div>
      <div class="sc-tools" data-f="quick">${[
        ["all", "전체"],
        ["7", "최근 1주"],
        ["30", "최근 1달"],
        ["90", "최근 3달"],
        ["365", "최근 1년"],
      ]
        .map(([k, t]) => `<button type="button" class="md-chip" data-q="${k}">${t}</button>`)
        .join("")}</div>
      <div class="sc-tools"><button type="button" class="md-chip" data-all="1">모두 체크</button><button type="button" class="md-chip" data-all="0">모두 빼기</button></div>
      <ul class="sc-imp-list"></ul>
      <p class="hint">요약은 하루에 150개까지 해요(무료 한도). 넘는 건 저장해 두고 다음 날 '이어서 요약'으로 이어 가요.</p>
      <div class="row-act"><button type="button" class="btn primary" data-go>가져오기</button></div>
    </div>`,
  });
  const B = sheet.body;
  const checked = new Map(rows.map((x, i) => [i, !x.had && !lowValue(x.url)]));
  const catOf = (x) => (SITES[x.site] ? x.site : "etc");
  const visible = () =>
    rows
      .map((x, i) => i)
      .filter((i) => !rows[i].shared_at || ((!from || rows[i].shared_at >= from) && (!to || rows[i].shared_at <= to)));
  const drawImp = () => {
    const vis = visible();
    $(".sc-imp-list", B).innerHTML =
      vis
        .slice(0, 400)
        .map((i) => {
          const x = rows[i];
          return `<li class="${x.had ? "had" : ""}"><label><input type="checkbox" data-i="${i}" ${checked.get(i) ? "checked" : ""} ${x.had ? "disabled" : ""}>
          <span><span class="site ${siteCls(x.site)}" style="color:#fff;border-radius:5px;padding:0 5px;font-size:11px;font-weight:800">${esc(siteLabel(x.site))}</span> <span class="u">${esc(x.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 90))}</span>
          <small>${esc([x.shared_at ? x.shared_at.slice(2).replace(/-/g, ".") : "", x.sender, x.had ? "이미 있어요" : x.context].filter(Boolean).join(" · "))}</small></span></label></li>`;
        })
        .join("") +
      (vis.length > 400 ? `<li class="hint">… ${vis.length - 400}개 더 (위 필터로 좁혀 보세요)</li>` : "");
    count();
  };
  // 채널 칩: ☑ 모두 체크 / ◩ 일부 / ☐ 모두 뺌 (고른 기간 안, 이미 있는 건 빼고)
  const drawCats = () => {
    const vis = visible().filter((i) => !rows[i].had);
    $(".sc-cats", B).innerHTML = siteKeys
      .map((k) => {
        const mine = vis.filter((i) => catOf(rows[i]) === k);
        if (!mine.length) return "";
        const on = mine.filter((i) => checked.get(i)).length;
        const mark = on === mine.length ? "☑" : on ? "◩" : "☐";
        return `<button type="button" class="md-chip" data-cat="${k}" aria-pressed="${on === mine.length}">${mark} ${esc(k === "etc" ? "기타" : siteLabel(k))} ${on}/${mine.length}</button>`;
      })
      .join("");
  };
  const count = () => {
    drawCats();
    const vis = visible();
    const n = vis.filter((i) => checked.get(i) && !rows[i].had).length;
    const span = firstDay
      ? ` · 대화 기간 ${firstDay.slice(2).replace(/-/g, ".")} ~ ${lastDay.slice(2).replace(/-/g, ".")}`
      : "";
    $(".sc-imp-sum", B).textContent =
      `대화에서 주소 ${rows.length}개를 찾았어요${senders.length ? ` (${senders.join(", ")})` : ""}${span}. 고른 기간 안에 ${vis.length}개, 이미 있는 ${rows.filter((x) => x.had).length}개는 빼 두었어요.`;
    const go = $("[data-go]", B);
    go.textContent = n ? `${n}개 가져와서 요약하기` : "체크한 주소가 없어요";
    go.disabled = !n;
  };
  B.addEventListener("change", (e) => {
    if (e.target.matches("[data-i]")) checked.set(Number(e.target.dataset.i), e.target.checked);
    if (e.target.matches(".sc-from, .sc-to")) {
      from = $(".sc-from", B).value;
      to = $(".sc-to", B).value;
      if (from && to && from > to) [from, to] = [to, from];
      return drawImp();
    }
    count();
  });
  B.addEventListener("click", async (e) => {
    const cb = e.target.closest("[data-cat]");
    if (cb) {
      const mine = visible().filter((i) => !rows[i].had && catOf(rows[i]) === cb.dataset.cat);
      const allOn = mine.every((i) => checked.get(i));
      for (const i of mine) checked.set(i, !allOn);
      return drawImp();
    }
    const qk = e.target.closest("[data-q]");
    if (qk) {
      to = lastDay;
      if (qk.dataset.q === "all") from = firstDay;
      else {
        const d = new Date(`${lastDay}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - Number(qk.dataset.q) + 1);
        from = d.toISOString().slice(0, 10) < firstDay ? firstDay : d.toISOString().slice(0, 10);
      }
      $(".sc-from", B).value = from;
      $(".sc-to", B).value = to;
      return drawImp();
    }
    const a = e.target.closest("[data-all]");
    if (a) {
      for (const i of visible()) if (!rows[i].had) checked.set(i, a.dataset.all === "1");
      return drawImp();
    }
    const go = e.target.closest("[data-go]");
    if (!go) return;
    const pick = visible().filter((i) => checked.get(i) && !rows[i].had);
    await busy(go, async () => {
      let added = [];
      let skipped = 0;
      for (let k = 0; k < pick.length; k += 100) {
        go.textContent = `저장 중… ${Math.min(k + 100, pick.length)}/${pick.length}`;
        const items = pick
          .slice(k, k + 100)
          .map((i) => ({
            url: rows[i].url,
            shared_at: rows[i].shared_at,
            sender: rows[i].sender,
            context: rows[i].context,
            source: "kakao",
          }));
        const r = await api("/scraps", send("POST", { items }));
        added = added.concat(r.added);
        skipped += r.skipped;
      }
      closeSheet(sheet);
      toast(
        `${added.length}개를 스크랩했어요. 하나씩 요약하는 중이에요 (화면을 닫아도 앱이 열려 있으면 계속해요).${skipped ? ` 이미 있는 ${skipped}개는 건너뜀` : ""}`,
        { ms: 5000 },
      );
      await load();
      fillPending(added);
    });
  });
  drawImp();
}
