// core.js — 조각 2 (읽기용으로 편 사본. 원본: server/core.js)
// 이 조각의 이름들: toast, sheetStack, RESUME_KEY, RESUME_MS, resumeParts, resumeSnap, clearResume, onResume, takeResumed, isResumed, keepDraft, saveResume, openSheet, removeSheet, closeSheet, confirmSheet, chooseSheet, busy, SINGLE_LIMIT, PART_SIZE, compressImage, videoThumb, uploadSingle, uploadMultipart, uploadVisitMedia, BG, BG_CSS, drawBg, keepAwake, isUploading, uploadInBackground, runBg, saveToDevice, viewerClose, openViewer



/* ================= 알림 ================= */
export function toast(msg, { sticky = false, action = null, ms = 2600 } = {}) {
  const root = document.getElementById("toast-root");
  if (!root) return null;
  // 같은 문구는 하나만, 최대 두 개까지
  for (const old of Array.from(root.children)) if (old.firstChild && old.firstChild.textContent === msg) old.remove();
  while (root.children.length >= 2) root.firstChild.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = action.label;
    b.addEventListener("click", () => {
      action.onClick();
      el.remove();
    });
    el.appendChild(b);
  }
  root.appendChild(el);
  if (!sticky) setTimeout(() => el.remove(), ms);
  return el;
}

/* ================= 아래에서 올라오는 시트 ================= */
// 안드로이드 뒤로가기 버튼을 누르면 맨 위 시트가 닫히도록 브라우저 기록과 맞춥니다.
const sheetStack = [];

/* ================= 잠깐 다른 앱 갔다 와도 그대로 =================
   폰이 메모리가 모자라면 뒤에 있던 크롬 탭을 지웠다가 돌아올 때 새로 불러요.
   화면을 떠날 때 보던 달·날짜·스크롤·쓰던 가계부를 적어 두고, 15분 안에 다시 열리면 그대로 되살려요. */
const RESUME_KEY = "resume";
const RESUME_MS = 15 * 60 * 1000;
const resumeParts = {};
let resumeSnap = null;
try {
  const raw = sessionStorage.getItem(RESUME_KEY) || localStorage.getItem(RESUME_KEY);
  const r = raw ? JSON.parse(raw) : null;
  if (r && Date.now() - r.at < RESUME_MS) resumeSnap = r;
} catch {
  /* 없으면 처음부터 */
}
const clearResume = () => {
  try {
    sessionStorage.removeItem(RESUME_KEY);
    localStorage.removeItem(RESUME_KEY);
  } catch {}
};
clearResume(); // 한 번 읽었으면 지워요 (다음 새로고침 때 또 되살아나지 않게)
// 다른 화면이 '떠날 때 적어 둘 것'을 알려 줘요: onResume('sch', () => ({ y, m }))
export function onResume(key, getter) {
  resumeParts[key] = getter;
}
// 되살릴 값을 한 번만 꺼내요
export function takeResumed(key) {
  if (!resumeSnap || !(key in resumeSnap)) return undefined;
  const v = resumeSnap[key];
  delete resumeSnap[key];
  return v;
}
export const isResumed = () => !!resumeSnap;
// 열린 창이 '쓰던 내용'을 남길 수 있게: keepDraft(sheet, () => ({ kind: 'money', ... }))
export function keepDraft(sheet, fn) {
  sheet.draft = fn;
}
function saveResume() {
  const o = { at: Date.now() };
  for (const [k, g] of Object.entries(resumeParts)) {
    try {
      const v = g();
      if (v !== undefined && v !== null) o[k] = v;
    } catch {}
  }
  const panel = document.querySelector(".tab-panel:not([hidden])");
  o.scroll = { win: Math.round(window.scrollY || 0), panel: panel ? Math.round(panel.scrollTop || 0) : 0 };
  for (let i = sheetStack.length - 1; i >= 0; i--) {
    const s = sheetStack[i];
    if (s.draft) {
      try {
        o.draft = s.draft();
      } catch {}
      break;
    }
  }
  try {
    const txt = JSON.stringify(o);
    sessionStorage.setItem(RESUME_KEY, txt);
    localStorage.setItem(RESUME_KEY, txt);
  } catch {}
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveResume();
    else clearResume(); // 지워지지 않고 그대로 돌아왔으면 필요 없어요
  });
  window.addEventListener("pagehide", saveResume);
}
window.addEventListener("popstate", (e) => {
  const depth = (e.state && e.state.sheet) || 0;
  while (sheetStack.length > depth) removeSheet(sheetStack[sheetStack.length - 1]);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sheetStack.length) closeSheet(sheetStack[sheetStack.length - 1]);
});

export function openSheet({ title = "", body = "", className = "", onClose } = {}) {
  const root = document.getElementById("sheet-root");
  const wrap = document.createElement("div");
  wrap.className = "sheet-wrap";
  wrap.innerHTML = `<div class="sheet-backdrop"></div>
    <section class="sheet ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
      <div class="sheet-grip" aria-hidden="true"></div>
      <header class="sheet-head"><h2>${esc(title)}</h2>
        <button type="button" class="icon-btn sheet-close" aria-label="닫기">${ICON.close}</button></header>
      <div class="sheet-body"></div>
    </section>`;
  const sheet = {
    wrap,
    el: wrap.querySelector(".sheet"),
    body: wrap.querySelector(".sheet-body"),
    onClose,
    setTitle(t) {
      wrap.querySelector(".sheet-head h2").textContent = t;
    },
  };
  if (typeof body === "string") sheet.body.innerHTML = body;
  else if (body) sheet.body.appendChild(body);
  wrap.querySelector(".sheet-backdrop").addEventListener("click", () => closeSheet(sheet));
  wrap.querySelector(".sheet-close").addEventListener("click", () => closeSheet(sheet));
  root.appendChild(wrap);
  document.body.classList.add("sheet-open");
  sheetStack.push(sheet);
  history.pushState({ sheet: sheetStack.length }, "");
  requestAnimationFrame(() => wrap.classList.add("open"));
  setTimeout(() => sheet.el.focus({ preventScroll: true }), 30);
  return sheet;
}

function removeSheet(sheet) {
  const i = sheetStack.indexOf(sheet);
  if (i < 0) return;
  sheetStack.splice(i, 1);
  sheet.wrap.classList.remove("open");
  sheet.wrap.classList.add("closing");
  setTimeout(() => sheet.wrap.remove(), 200);
  if (!sheetStack.length) document.body.classList.remove("sheet-open");
  try {
    if (sheet.onClose) sheet.onClose();
  } catch (err) {
    console.error(err);
  }
}

export function closeSheet(sheet) {
  const i = sheetStack.indexOf(sheet);
  if (i < 0) return;
  const closing = sheetStack.slice(i).reverse(); // 이 시트와 그 위에 열린 시트들
  if (history.state && history.state.sheet === sheetStack.length) {
    history.go(-closing.length);
    // 뒤로가기 이벤트가 오지 않는 경우를 대비. 그사이 새로 연 시트는 건드리지 않습니다.
    setTimeout(() => closing.forEach(removeSheet), 400);
  } else {
    closing.forEach(removeSheet);
  }
}

export function confirmSheet(message, { ok = "확인", cancel = "취소", danger = false, title = "확인" } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const sheet = openSheet({
      title,
      className: "sheet-small",
      body: `<p class="confirm-msg">${esc(message)}</p>
        <div class="btn-row"><button type="button" class="btn" data-act="cancel">${esc(cancel)}</button>
        <button type="button" class="btn ${danger ? "danger-fill" : "primary"}" data-act="ok">${esc(ok)}</button></div>`,
      onClose: () => {
        if (!done) {
          done = true;
          resolve(false);
        }
      },
    });
    sheet.body.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]");
      if (!act) return;
      done = true;
      resolve(act.dataset.act === "ok");
      closeSheet(sheet);
    });
  });
}

// 여러 선택지 중 하나 고르기. 고른 key를, 닫으면 null을 돌려줍니다.
// options: [{ key, label, danger, primary }]
export function chooseSheet(message, options, { title = "선택" } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const sheet = openSheet({
      title,
      className: "sheet-small",
      body: `<p class="confirm-msg">${esc(message)}</p>
        <div class="choose-list">${options
          .map(
            (o) =>
              `<button type="button" class="btn ${o.danger ? "danger-fill" : o.primary ? "primary" : ""}" data-key="${esc(o.key)}">${esc(o.label)}</button>`,
          )
          .join("")}<button type="button" class="btn ghost" data-key="">취소</button></div>`,
      onClose: () => {
        if (!done) {
          done = true;
          resolve(null);
        }
      },
    });
    sheet.body.addEventListener("click", (e) => {
      const b = e.target.closest("[data-key]");
      if (!b) return;
      done = true;
      resolve(b.dataset.key || null);
      closeSheet(sheet);
    });
  });
}

// 버튼을 누른 동안 중복 클릭 막기
export async function busy(button, fn) {
  if (!button || button.disabled) return;
  const label = button.innerHTML;
  button.disabled = true;
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.innerHTML = label;
  }
}

/* ================= 사진·영상 업로드 ================= */
const SINGLE_LIMIT = 90 * 1024 * 1024;
const PART_SIZE = 10 * 1024 * 1024;

export function compressImage(file, max = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("압축 실패"))), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("이 브라우저에서 열 수 없는 사진 형식이에요"));
    };
    img.src = url;
  });
}

// 영상 앞부분 한 장면을 썸네일로 캡처 (실패하면 null)
export function videoThumb(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    let finished = false;
    const done = (blob) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(url);
      v.removeAttribute("src");
      resolve(blob);
    };
    setTimeout(() => done(null), 8000);
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => {
      v.currentTime = Math.min(1, (v.duration || 1) / 2);
    };
    v.onseeked = () => {
      if (!v.videoWidth) return done(null);
      const s = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * s);
      c.height = Math.round(v.videoHeight * s);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/jpeg", 0.8);
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

async function uploadSingle({ id, kind, tripId, parentId, name, blob, mime, takenAt }) {
  const qs = new URLSearchParams({ id, kind, trip_id: tripId, name: name || "", taken_at: takenAt || "" });
  if (parentId) qs.set("parent_id", parentId);
  return api("/media?" + qs.toString(), { method: "POST", headers: { "content-type": mime }, body: blob });
}

// 큰 영상: 10MB 조각을 동시에 4개씩 올려요(한 줄씩보다 빨라요). 조각이 실패하면 2번까지 다시 해요.
async function uploadMultipart({ id, kind, tripId, name, file, mime, takenAt, onProgress }) {
  const { uploadId } = await api(
    "/media/mp/create",
    send("POST", { id, kind, trip_id: tripId, name, mime, taken_at: takenAt }),
  );
  const n = Math.ceil(file.size / PART_SIZE);
  const parts = new Array(n);
  let next = 1;
  let done = 0;
  const one = async (i) => {
    const chunk = file.slice((i - 1) * PART_SIZE, i * PART_SIZE);
    for (let t = 0; ; t++) {
      try {
        return await api(
          `/media/mp/part?id=${encodeURIComponent(id)}&uploadId=${encodeURIComponent(uploadId)}&partNumber=${i}`,
          { method: "PUT", body: chunk },
        );
      } catch (err) {
        if (t >= 2) throw err;
        await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
      }
    }
  };
  const worker = async () => {
    while (next <= n) {
      const i = next++;
      parts[i - 1] = await one(i);
      done++;
      onProgress(`영상 ${Math.round((done / n) * 100)}% (${done}/${n})`);
    }
  };
  onProgress(`영상 0% (0/${n})`);
  await Promise.all(Array.from({ length: Math.min(4, n) }, worker));
  await api(
    "/media/mp/complete",
    send("POST", { id, uploadId, parts, kind, trip_id: tripId, name, mime, size: file.size, taken_at: takenAt }),
  );
}

// 장소 기록 하나에 사진/영상 여러 개 올리기. 실패한 파일 이름 목록을 돌려줍니다.
// onFile: 한 파일이 올라갈 때마다 불러요(화면에 바로 보이게)
export async function uploadVisitMedia(tripId, files, onProgress = () => {}, onFile = () => {}) {
  const failed = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const takenAt = new Date(f.lastModified || Date.now()).toISOString();
    const head = files.length > 1 ? `${i + 1}/${files.length} · ` : "";
    onProgress(`${head}올리는 중`);
    try {
      if (f.type.startsWith("image/")) {
        const blob = await compressImage(f);
        const imageId = uid();
        await uploadSingle({ id: imageId, kind: "image", tripId, name: f.name, blob, mime: "image/jpeg", takenAt });
        // 목록·달력용 작은 썸네일(긴 변 320px)도 같이 올려요. 실패해도 사진은 그대로예요.
        try {
          const small = await compressImage(f, 320, 0.72);
          await uploadSingle({
            id: uid(),
            kind: "thumb",
            tripId,
            parentId: imageId,
            name: f.name,
            blob: small,
            mime: "image/jpeg",
          });
        } catch {
          /* 썸네일 없이도 괜찮아요 */
        }
      } else if (f.type.startsWith("video/")) {
        const videoId = uid();
        const thumb = await videoThumb(f);
        if (thumb)
          await uploadSingle({
            id: uid(),
            kind: "thumb",
            tripId,
            parentId: videoId,
            name: f.name,
            blob: thumb,
            mime: "image/jpeg",
          });
        const mime = f.type || "video/mp4";
        const meta = { id: videoId, kind: "video", tripId, name: f.name, mime, takenAt };
        // 20MB 넘는 영상은 조각으로 나눠 동시에 올려요
        if (f.size <= 20 * 1024 * 1024) await uploadSingle({ ...meta, blob: f });
        else await uploadMultipart({ ...meta, file: f, onProgress: (m) => onProgress(`${head}${m}`) });
      } else {
        failed.push(`${f.name} (지원하지 않는 형식)`);
        continue;
      }
      onFile(f);
    } catch (err) {
      failed.push(`${f.name} (${err.message})`);
    }
  }
  return failed;
}

// ---------- 뒤에서 올리기: 저장하고 바로 다른 화면으로 가도 계속 올려요 ----------
// 앱(이 탭)을 닫거나 새로고침하면 멈춰요. 그래서 올리는 동안 아래에 진행 막대를 보여 주고, 닫으려 하면 물어봐요.
const BG = { jobs: [], busy: false, bar: null, wake: null };
const BG_CSS = `.bg-up{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:30;max-width:min(92vw,520px);
  display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:var(--ink);color:var(--paper);font-size:13px;font-weight:600;box-shadow:var(--shadow)}
.bg-up .sp{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:bgspin 1s linear infinite;flex:none}
.bg-up .tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes bgspin{to{transform:rotate(360deg)}}`;
function drawBg() {
  if (!BG.busy) {
    if (BG.bar) BG.bar.remove();
    BG.bar = null;
    return;
  }
  injectStyle("bg-up-css", BG_CSS);
  if (!BG.bar) {
    BG.bar = document.createElement("div");
    BG.bar.className = "bg-up";
    BG.bar.setAttribute("role", "status");
    document.body.appendChild(BG.bar);
  }
  const j = BG.jobs[0];
  const more = BG.jobs.length - 1;
  BG.bar.innerHTML = `<span class="sp" aria-hidden="true"></span><span class="tx">📤 ${esc(j ? j.label : "")} · ${esc(j && j.msg ? j.msg : "준비 중")}${more > 0 ? ` · 대기 ${more}곳` : ""} · 앱을 닫지 마세요</span>`;
}
async function keepAwake(on) {
  try {
    if (on && !BG.wake && navigator.wakeLock && document.visibilityState === "visible")
      BG.wake = await navigator.wakeLock.request("screen");
    if (!on && BG.wake) {
      await BG.wake.release();
      BG.wake = null;
    }
  } catch {
    BG.wake = null;
  }
}
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (BG.busy && document.visibilityState === "visible") {
      BG.wake = null;
      keepAwake(true);
    }
  });
if (typeof window !== "undefined")
  window.addEventListener("beforeunload", (e) => {
    if (BG.busy) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
export const isUploading = () => BG.busy;
export function uploadInBackground(tripId, files, label = "장소") {
  if (!files || !files.length) return;
  BG.jobs.push({ tripId, files, label, msg: "" });
  if (!BG.busy) runBg();
  else drawBg();
}
async function runBg() {
  BG.busy = true;
  keepAwake(true);
  drawBg();
  while (BG.jobs.length) {
    const j = BG.jobs[0];
    const failed = await uploadVisitMedia(
      j.tripId,
      j.files,
      (m) => {
        j.msg = m;
        drawBg();
      },
      () => dataChanged("visits"),
    );
    BG.jobs.shift();
    toast(
      failed.length
        ? `'${j.label}' 올리지 못한 파일: ${failed.join(", ")}`
        : `'${j.label}' 사진·영상 ${j.files.length}개를 다 올렸어요`,
      { ms: failed.length ? 7000 : 3000 },
    );
    dataChanged("visits");
  }
  BG.busy = false;
  keepAwake(false);
  drawBg();
}

// 휴대폰에서 바로 찍은 사진·영상은 갤러리에 저장되지 않아서,
// 원본을 내려받기(다운로드 폴더)로 한 장 더 저장합니다. 갤러리 앱의 'Download' 앨범에 보여요.
export function saveToDevice(file) {
  try {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    const ext =
      (file.name && file.name.includes(".") ? file.name.split(".").pop() : "") ||
      (file.type.startsWith("video/") ? "mp4" : "jpg");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = `${file.type.startsWith("video/") ? "VID" : "IMG"}_${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 4000);
    return true;
  } catch {
    return false;
  }
}

// 사진·영상 크게 보기: 좌우로 밀어서 넘기기, 화살표 키, 뒤로가기로 닫기
let viewerClose = null;
window.addEventListener("popstate", (e) => {
  if (viewerClose && !(e.state && e.state.viewer)) viewerClose(true);
});

export function openViewer(items, startIndex = 0) {
  if (!items || !items.length) return;
  let i = Math.max(0, Math.min(startIndex, items.length - 1));
  const wrap = document.createElement("div");
  wrap.className = "viewer";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-label", "사진 보기");
  wrap.innerHTML = `<button type="button" class="viewer-close icon-btn" aria-label="닫기">${ICON.close}</button>
    <button type="button" class="viewer-prev icon-btn" aria-label="이전">${ICON.left}</button>
    <div class="viewer-stage"><div class="viewer-item"></div></div>
    <button type="button" class="viewer-next icon-btn" aria-label="다음">${ICON.right}</button>
    <div class="viewer-count num"></div>`;
  const stage = wrap.querySelector(".viewer-stage");
  let item = wrap.querySelector(".viewer-item");
  const html = (it) =>
    it.kind === "video"
      ? `<video src="/api/media/${esc(it.id)}" controls playsinline preload="metadata"${it.thumb ? ` poster="/api/media/${esc(it.thumb)}"` : ""}></video>`
      : `<img src="${esc(it.src || `/api/media/${it.id}`)}" alt="${esc(it.name || "")}" draggable="false">`;
  const show = (dir = 0) => {
    const next = document.createElement("div");
    next.className = "viewer-item";
    next.innerHTML = html(items[i]);
    if (dir) {
      next.style.transform = `translateX(${dir * 100}%)`;
      stage.appendChild(next);
      const old = item;
      requestAnimationFrame(() => {
        old.style.transition = next.style.transition = "transform .22s ease";
        old.style.transform = `translateX(${-dir * 100}%)`;
        next.style.transform = "translateX(0)";
        old.querySelector("video")?.pause();
        setTimeout(() => old.remove(), 260);
      });
    } else {
      stage.replaceChildren(next);
    }
    item = next;
    Z = { s: 1, tx: 0, ty: 0 };
    wrap.querySelector(".viewer-count").textContent = `${i + 1} / ${items.length}`;
    wrap.querySelector(".viewer-prev").hidden = i === 0;
    wrap.querySelector(".viewer-next").hidden = i === items.length - 1;
  };
  const go = (d) => {
    const n = i + d;
    if (n < 0 || n >= items.length) return false;
    i = n;
    show(d);
    return true;
  };
  const close = (fromPop = false) => {
    wrap.remove();
    document.removeEventListener("keydown", onKey, true);
    viewerClose = null;
    if (!fromPop) history.back();
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  };

  // ---- 확대·축소: 두 손가락 벌리기/오므리기, 두 번 톡 치기, (PC) 마우스 휠 ----
  // 사진 좌표: 화면 위치 = 원래 자리(L,T) + 이동(tx,ty) + 배율(s) × 사진 안 위치
  let Z = { s: 1, tx: 0, ty: 0 };
  const img = () => item && item.querySelector("img");
  const applyZ = (anim = false) => {
    const im = img();
    if (!im) return;
    im.style.transformOrigin = "0 0";
    im.style.transition = anim ? "transform .2s ease" : "none";
    im.style.transform = Z.s === 1 && !Z.tx && !Z.ty ? "" : `translate(${Z.tx}px, ${Z.ty}px) scale(${Z.s})`;
  };
  const base = () => {
    const im = img();
    const r = im.getBoundingClientRect();
    return { L: r.left - Z.tx, T: r.top - Z.ty, w: im.offsetWidth, h: im.offsetHeight };
  };
  // 확대한 사진이 화면 밖으로 날아가지 않게 (작으면 가운데로)
  const clampZ = () => {
    const im = img();
    if (!im) return;
    if (Z.s <= 1.02) {
      Z = { s: 1, tx: 0, ty: 0 };
      return;
    }
    const { L, T, w, h } = base();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const fit = (len, start, view, t) =>
      len <= view ? (view - len) / 2 - start : Math.min(-start, Math.max(view - start - len, t));
    Z.tx = fit(Z.s * w, L, vw, Z.tx);
    Z.ty = fit(Z.s * h, T, vh, Z.ty);
  };
  const zoomAt = (x, y, s1) => {
    const im = img();
    if (!im) return;
    const { L, T } = base();
    const px = (x - L - Z.tx) / Z.s;
    const py = (y - T - Z.ty) / Z.s;
    Z.s = Math.min(5, Math.max(1, s1));
    Z.tx = x - L - Z.s * px;
    Z.ty = y - T - Z.s * py;
  };

  // 손가락으로 밀기(넘기기) · 확대 중에는 끌어서 보기
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dragging = false;
  let pinch = null;
  let pan = null;
  let lastTap = { t: 0, x: 0, y: 0 };
  let touchAt = 0; // 손가락으로 만진 직후의 마우스 더블클릭(휴대폰이 따라 보내는 것)은 무시해요
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  stage.addEventListener(
    "touchstart",
    (e) => {
      touchAt = Date.now();
      if (e.touches.length === 2 && img()) {
        dragging = false;
        pan = null;
        item.style.transform = "translateX(0)";
        const m = mid(e.touches);
        const { L, T } = base();
        pinch = { d0: dist(e.touches) || 1, s0: Z.s, px: (m.x - L - Z.tx) / Z.s, py: (m.y - T - Z.ty) / Z.s, L, T };
        return;
      }
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      // 두 번 톡: 확대 ↔ 원래대로
      const now = Date.now();
      if (img() && now - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
        lastTap.t = 0;
        if (Z.s > 1.02) Z = { s: 1, tx: 0, ty: 0 };
        else {
          zoomAt(t.clientX, t.clientY, 2.5);
          clampZ();
        }
        applyZ(true);
        dragging = false;
        return;
      }
      lastTap = { t: now, x: t.clientX, y: t.clientY };
      if (Z.s > 1.02) {
        pan = { x: t.clientX, y: t.clientY, tx: Z.tx, ty: Z.ty };
        return;
      }
      sx = t.clientX;
      sy = t.clientY;
      dx = 0;
      dragging = true;
      item.style.transition = "none";
    },
    { passive: true },
  );
  stage.addEventListener(
    "touchmove",
    (e) => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const m = mid(e.touches);
        Z.s = Math.min(5, Math.max(1, pinch.s0 * (dist(e.touches) / pinch.d0)));
        Z.tx = m.x - pinch.L - Z.s * pinch.px;
        Z.ty = m.y - pinch.T - Z.s * pinch.py;
        applyZ();
        return;
      }
      if (pan && e.touches.length === 1) {
        e.preventDefault();
        Z.tx = pan.tx + e.touches[0].clientX - pan.x;
        Z.ty = pan.ty + e.touches[0].clientY - pan.y;
        applyZ();
        return;
      }
      if (!dragging) return;
      dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > Math.abs(dx) * 1.2 && Math.abs(dx) < 20) return;
      const edge = (dx > 0 && i === 0) || (dx < 0 && i === items.length - 1);
      item.style.transform = `translateX(${edge ? dx / 3 : dx}px)`;
    },
    { passive: false },
  );
  stage.addEventListener("touchend", (e) => {
    if (pinch || pan) {
      if (e.touches.length === 0 || (pinch && e.touches.length < 2)) {
        pinch = null;
        pan = null;
        clampZ();
        applyZ(true);
        // 손가락 하나가 남아 있으면 이어서 끌기
        if (e.touches.length === 1 && Z.s > 1.02)
          pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: Z.tx, ty: Z.ty };
      }
      return;
    }
    if (!dragging) return;
    dragging = false;
    const w = stage.clientWidth || 360;
    if (Math.abs(dx) > Math.min(80, w * 0.18) && go(dx < 0 ? 1 : -1)) return;
    item.style.transition = "transform .18s ease";
    item.style.transform = "translateX(0)";
  });
  // PC: 휠로 확대·축소, 확대한 상태에서 끌기
  stage.addEventListener(
    "wheel",
    (e) => {
      if (!img()) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Z.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
      clampZ();
      applyZ();
    },
    { passive: false },
  );
  stage.addEventListener("dblclick", (e) => {
    if (!img() || Date.now() - touchAt < 1000) return;
    if (Z.s > 1.02) Z = { s: 1, tx: 0, ty: 0 };
    else {
      zoomAt(e.clientX, e.clientY, 2.5);
      clampZ();
    }
    applyZ(true);
  });
  let mpan = null;
  stage.addEventListener("mousedown", (e) => {
    if (Date.now() - touchAt < 1000) return;
    if (Z.s > 1.02) mpan = { x: e.clientX, y: e.clientY, tx: Z.tx, ty: Z.ty };
  });
  window.addEventListener("mousemove", (e) => {
    if (!mpan) return;
    Z.tx = mpan.tx + e.clientX - mpan.x;
    Z.ty = mpan.ty + e.clientY - mpan.y;
    applyZ();
  });
  window.addEventListener("mouseup", () => {
    if (!mpan) return;
    mpan = null;
    clampZ();
    applyZ(true);
  });

  wrap.querySelector(".viewer-close").onclick = () => close();
  wrap.querySelector(".viewer-prev").onclick = () => go(-1);
  wrap.querySelector(".viewer-next").onclick = () => go(1);
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(wrap);
  history.pushState({ sheet: sheetStack.length, viewer: true }, "");
  viewerClose = close;
  show();
}
