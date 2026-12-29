// places.js — 조각 1 (읽기용으로 편 사본. 원본: server/places.js)
// 이 조각의 이름들: openPlaceForm, LOC_DEFAULT, MAX_ZOOM, regionOf, initPlaceMap, setPoint, renderList, refreshNearby, searchPlaces, pickFound, LOC_CSS, locate, showError, deleteVisit, openPlaceList, placeRowHtml, openPlaceDetail, CSS

// 나의 기록장 — 장소 (places.js)
// 장소 기록 입력·수정 · 사진/영상(앨범에서 고르기, 바로 찍기, 여러 장 삭제) · 한 달 목록 · 상세 보기
import {
  $,
  $$,
  esc,
  uid,
  injectStyle,
  storageGet,
  storageSet,
  api,
  send,
  todayStr,
  nowHM,
  fmtDay,
  fmtMDW,
  fmtShort,
  whoPicker,
  whoBadges,
  ICON,
  toast,
  openSheet,
  closeSheet,
  confirmSheet,
  busy,
  uploadInBackground,
  openViewer,
  saveToDevice,
  onDataChanged,
  dataChanged,
  can,
} from "./core.js";
import { loadLeaflet, tileLayerClass } from "./map.js";

/* ================= 입력·수정 화면 ================= */
// files: 미리 찍은 사진(달력의 📷 버튼) — 폼을 열면서 바로 넣어요
// camera: 앱에서 바로 찍어서 넘긴 파일일 때만 true (앨범에서 고른 건 휴대폰에 또 저장하지 않아요)
export function openPlaceForm({ date, visit = null, files = [], at = null, camera = false } = {}) {
  // at: 지도에서 머문 곳을 눌러 열 때 { lat, lng, date, time } — 그 위치·시각으로 채워요
  injectStyle("places-css", CSS);
  const editing = !!visit;
  const day = visit ? visit.dt.slice(0, 10) : (at && at.date) || date || todayStr();
  const st = {
    lat: visit ? visit.lat : at && Number.isFinite(at.lat) ? at.lat : null,
    lng: visit ? visit.lng : at && Number.isFinite(at.lng) ? at.lng : null,
    existing: visit ? [...visit.media] : [],
    pending: [], // { key, file, url }
    selecting: false,
    selected: new Set(),
    address: visit ? visit.address || "" : "", // 카카오에서 고른 주소
    placeRef: visit ? visit.place_ref || "" : "", // 카카오 장소 번호 (kakao:...)
    items: [], // 목록에 보이는 장소들
    map: null, // 지도 (Leaflet) — 열린 뒤에 채워져요
    onPoint: null,
    regionAuto: !(visit && visit.region), // 지역을 손으로 고치면 자동 채우기를 멈춰요
    rev: null, // 핀 위치의 주소 정보
  };
  injectStyle("places-loc-css", LOC_CSS);

  const f = document.createElement("form");
  f.className = "form place-form";
  f.noValidate = true;
  f.innerHTML = `
    <div class="dt-row">
      <label class="field"><span>날짜</span><input type="date" name="date" value="${esc(day)}"></label>
      <label class="field"><span>시간</span><input type="time" name="time" value="${esc(visit ? visit.dt.slice(11, 16) : at && at.time ? at.time : day === todayStr() ? nowHM() : "12:00")}"></label>
    </div>
    <div class="field"><span>위치</span>
      <div class="pl-map" aria-label="지도에서 위치 고르기"></div>
      <p class="hint loc-hint">${st.lat != null ? `핀 위치 (${Number(st.lat).toFixed(4)}, ${Number(st.lng).toFixed(4)})` : "지금 있는 곳을 찾는 중이에요…"}</p>
      <div class="pl-tools">
        <button type="button" class="btn" data-act="locate">${ICON.locate}지금 있는 곳</button>
        <div class="pl-search"><input name="pq" maxlength="60" placeholder="장소 이름으로 찾기 (예: 삼성대반점)" autocomplete="off" aria-label="장소 이름"><button type="button" class="btn" data-act="psearch">찾기</button></div>
      </div>
      <p class="hint">지도를 누르면 그 자리에 핀이 꽂혀요. 아래 목록에서 고르거나, 핀만 두고 이름을 직접 써도 돼요.</p>
      <div class="pl-list"></div>
    </div>
    <label class="field"><span>장소 이름</span><input name="name" maxlength="200" placeholder="목록에서 고르거나 직접 쓰기" autocomplete="off" value="${esc(visit ? visit.name : "")}"></label>
    <label class="field"><span>지역 <small class="opt">(핀 위치로 자동)</small></span><input name="region" maxlength="60" placeholder="핀을 찍으면 채워져요" autocomplete="off" value="${esc(visit ? visit.region || "" : "")}"></label>
    <label class="check"><input type="checkbox" name="company"${visit && visit.scope === "company" ? " checked" : ""}> 🏢 회사 일로 간 곳 <small class="opt">(지도에 다른 색으로 보여요)</small></label>

    <label class="field"><span>내용</span><textarea name="memo" rows="3" maxlength="5000" placeholder="먹은 것, 한 일, 기억하고 싶은 것">${esc(visit ? visit.memo : "")}</textarea></label>
    <div class="field"><span>사진·영상</span>
      <div class="media-tools">
        <button type="button" class="btn" data-act="pick">${ICON.image}<span>앨범</span></button>
        <button type="button" class="btn" data-act="shoot">${ICON.camera}<span>사진 찍기</span></button>
        <button type="button" class="btn" data-act="shoot-video">${ICON.video}<span>영상 찍기</span></button>
      </div>
      <input type="file" name="pick" accept="image/*,video/*" multiple hidden>
      <input type="file" name="pickfile" accept="*/*" multiple hidden>
      <input type="file" name="shoot" accept="image/*" capture="environment" hidden>
      <input type="file" name="shootv" accept="video/*" capture="environment" hidden>
      <label class="check save-copy"><input type="checkbox" name="savecopy"${storageGet("saveCopy", true) ? " checked" : ""}> 바로 찍은 사진·영상은 휴대폰에도 저장</label>
      <p class="hint save-path">휴대폰 저장 위치: 내장 저장공간 › <b>Download</b> 폴더 (갤러리 앱의 'Download' 앨범)</p>
      <button type="button" class="btn sm" data-act="pickfile">📁 다운로드 폴더(파일)에서 고르기</button>
      <div class="media-head" hidden><span class="media-count"></span><button type="button" class="btn sm" data-act="select">선택</button></div>
      <div class="media-grid"></div>
      <div class="media-bar" hidden><span class="media-bar-n"></span><button type="button" class="btn sm danger-fill" data-act="del-selected">선택 삭제</button></div>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">
      ${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ""}
      <button type="submit" class="btn primary">저장</button>
    </div>`;
  const who = whoPicker(visit ? visit.who : "");
  // '누구랑' 칸은 쓰지 않아요(예전 값은 그대로 둬요)
  const el = (n) => f.elements[n];
  const sheet = openSheet({
    title: editing ? "장소 수정" : `${fmtDay(day)} 장소 기록`,
    body: f,
    className: "place-sheet",
    onClose: () => st.pending.forEach((p) => p.url && URL.revokeObjectURL(p.url)),
  });

  const renderMedia = () => {
    const tiles = [
      ...st.existing.map((m) => ({
        key: `e:${m.id}`,
        kind: m.kind,
        src: m.thumb ? `/api/media/${m.thumb}` : "",
        label: m.name,
      })),
      ...st.pending.map((p) => ({
        key: `p:${p.key}`,
        kind: p.file.type.startsWith("video/") ? "video" : "image",
        src: p.url,
        label: p.file.name,
        isNew: true,
      })),
    ];
    const nImg = tiles.filter((t) => t.kind === "image").length;
    const nVid = tiles.length - nImg;
    $(".media-head", f).hidden = !tiles.length;
    $(".media-count", f).textContent = [nImg ? `사진 ${nImg}` : "", nVid ? `영상 ${nVid}` : ""]
      .filter(Boolean)
      .join(" · ");
    $('[data-act="select"]', f).textContent = st.selecting ? "취소" : "선택";
    $(".media-grid", f).innerHTML = tiles
      .map(
        (
          t,
        ) => `<button type="button" class="mtile ${t.kind}${st.selecting ? " selecting" : ""}${st.selected.has(t.key) ? " on" : ""}" data-tile="${esc(t.key)}" aria-label="${esc(t.label || (t.kind === "video" ? "영상" : "사진"))}">
          ${t.src && t.kind === "image" ? `<img src="${esc(t.src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
          ${t.src && t.kind === "video" && !t.isNew ? `<img src="${esc(t.src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
          ${t.kind === "video" ? `<span class="mtile-play" aria-hidden="true">▶</span>` : ""}
          ${t.isNew ? '<span class="mtile-new">새로</span>' : ""}
          ${st.selecting ? `<span class="mtile-check" aria-hidden="true">${ICON.check}</span>` : ""}
        </button>`,
      )
      .join("");
    $(".media-bar", f).hidden = !st.selecting;
    $(".media-bar-n", f).textContent = `${st.selected.size}개 선택`;
    $('[data-act="del-selected"]', f).disabled = !st.selected.size;
  };

  const addFiles = (files, fromCamera) => {
    for (const file of files) {
      const isImg = file.type.startsWith("image/");
      st.pending.push({ key: uid(), file, url: isImg ? URL.createObjectURL(file) : "" });
      if (fromCamera && el("savecopy").checked) saveToDevice(file);
    }
    renderMedia();
  };
  el("pick").addEventListener(
    "change",
    () => (addFiles(Array.from(el("pick").files || []), false), (el("pick").value = "")),
  );
  // 파일 앱(다운로드 폴더 등)에서 고르기: 사진·영상만 받아요
  el("pickfile").addEventListener("change", () => {
    const all = Array.from(el("pickfile").files || []);
    const ok = all.filter(
      (x) => /^(image|video)\//.test(x.type) || /\.(jpe?g|png|heic|heif|webp|gif|mp4|mov|3gp|webm)$/i.test(x.name),
    );
    if (ok.length < all.length) toast(`사진·영상이 아닌 ${all.length - ok.length}개는 뺐어요.`);
    addFiles(ok, false);
    el("pickfile").value = "";
  });
  el("shoot").addEventListener(
    "change",
    () => (addFiles(Array.from(el("shoot").files || []), true), (el("shoot").value = "")),
  );
  el("shootv").addEventListener(
    "change",
    () => (addFiles(Array.from(el("shootv").files || []), true), (el("shootv").value = "")),
  );
  el("savecopy").addEventListener("change", () => storageSet("saveCopy", el("savecopy").checked));
  if (files && files.length) addFiles(files, !!camera);

  f.addEventListener("click", async (e) => {
    const t = e.target;
    const act = t.closest("[data-act]");
    const a = act && act.dataset.act;
    if (a === "pick") return el("pick").click();
    if (a === "pickfile") return el("pickfile").click();
    if (a === "shoot") return el("shoot").click();
    if (a === "shoot-video") return el("shootv").click();
    if (a === "locate") return locate(f, st);
    if (a === "psearch") return searchPlaces(f, st);
    const pick = t.closest("[data-pick]");
    if (pick) return pickFound(f, st, Number(pick.dataset.pick));
    if (a === "select") {
      st.selecting = !st.selecting;
      st.selected.clear();
      return renderMedia();
    }
    if (a === "del-selected") return deleteSelected();
    if (a === "delete") {
      if (await deleteVisit(visit)) closeSheet(sheet);
      return;
    }
    const tile = t.closest("[data-tile]");
    if (tile) {
      const key = tile.dataset.tile;
      if (st.selecting) {
        if (st.selected.has(key)) st.selected.delete(key);
        else st.selected.add(key);
        return renderMedia();
      }
      if (key.startsWith("e:")) {
        const idx = st.existing.findIndex((m) => `e:${m.id}` === key);
        openViewer(st.existing, idx);
      }
    }
  });

  const deleteSelected = async () => {
    const keys = [...st.selected];
    const olds = keys.filter((k) => k.startsWith("e:")).map((k) => k.slice(2));
    if (olds.length) {
      const ok = await confirmSheet(`올려 둔 사진·영상 ${olds.length}개를 지울까요? 되돌릴 수 없어요.`, {
        ok: "삭제",
        danger: true,
      });
      if (!ok) return;
      const failed = [];
      for (const id of olds) {
        try {
          await api(`/media/${encodeURIComponent(id)}`, { method: "DELETE" });
          st.existing = st.existing.filter((m) => m.id !== id);
        } catch {
          failed.push(id);
        }
      }
      if (failed.length) toast(`${failed.length}개는 지우지 못했어요`);
      dataChanged("visits");
    }
    for (const k of keys.filter((x) => x.startsWith("p:"))) {
      const i = st.pending.findIndex((p) => `p:${p.key}` === k);
      if (i >= 0) {
        if (st.pending[i].url) URL.revokeObjectURL(st.pending[i].url);
        st.pending.splice(i, 1);
      }
    }
    st.selected.clear();
    st.selecting = false;
    renderMedia();
    toast("삭제했어요");
  };

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el("name").value.trim();
    const theDate = el("date").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(theDate)) return showError(f, "날짜를 골라 주세요.");
    if (!name) return showError(f, "장소 이름을 입력해 주세요.");
    const payload = {
      id: visit ? visit.id : uid(),
      dt: `${theDate}T${el("time").value || "12:00"}`,
      name,
      region: el("region").value.trim(),
      memo: el("memo").value.trim(),
      who: who.value,
      lat: st.lat,
      lng: st.lng,
      address: st.address,
      place_ref: st.placeRef,
      links: visit ? visit.links || [] : [],
      scope: el("company").checked ? "company" : "",
    };
    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      try {
        btn.textContent = "저장 중...";
        if (editing) await api(`/visits/${encodeURIComponent(visit.id)}`, send("PUT", payload));
        else await api("/visits", send("POST", payload));
        // 사진·영상은 뒤에서 올려요: 창을 바로 닫고 다른 화면을 써도 계속 올라가요 (아래 진행 막대)
        const files = st.pending.map((p) => p.file);
        st.pending = [];
        closeSheet(sheet);
        dataChanged("visits");
        if (files.length) {
          uploadInBackground(payload.id, files, payload.name);
          toast(`저장했어요. 사진·영상 ${files.length}개는 뒤에서 올리는 중이에요. 다른 화면을 써도 돼요.`, {
            ms: 3500,
          });
        } else toast("저장했어요");
      } catch (err) {
        showError(f, err.message);
      }
    });
  });

  f.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.name === "pq") {
      e.preventDefault();
      searchPlaces(f, st);
    }
  });

  el("region").addEventListener("input", () => (st.regionAuto = !el("region").value.trim()));
  renderMedia();
  initPlaceMap(f, st).then(() => {
    if (st.lat != null) refreshNearby(f, st);
    else locate(f, st); // 새 기록은 지금 있는 곳에서 시작해요
  });
  return sheet;
}

/* ---------- 위치: 지도 + 주변 장소 (2단: 지도, 아래 목록) ---------- */
const LOC_DEFAULT = { lat: 37.5665, lng: 126.978 }; // 서울
const MAX_ZOOM = 18; // 지도를 가장 크게 확대한 단계
const regionOf = (addr) =>
  String(addr || "")
    .split(" ")
    .slice(0, 2)
    .join(" ");

async function initPlaceMap(f, st) {
  const box = $(".pl-map", f);
  if (!box) return;
  let L;
  try {
    L = await loadLeaflet();
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const Tiles = tileLayerClass(L);
  const center = st.lat != null ? [st.lat, st.lng] : [LOC_DEFAULT.lat, LOC_DEFAULT.lng];
  const map = L.map(box, { maxZoom: MAX_ZOOM }).setView(center, st.lat != null ? MAX_ZOOM : 15);
  new Tiles({ maxZoom: MAX_ZOOM, attribution: "브이월드 · MapTiler" }).addTo(map);
  const marker = L.circleMarker(center, {
    radius: 9,
    color: "#d6457a",
    weight: 2,
    fillColor: "#d6457a",
    fillOpacity: 0.85,
  }).addTo(map);
  st.map = { map, marker };
  map.on("click", (e) => setPoint(f, st, e.latlng.lat, e.latlng.lng));
  st.onPoint = () => {
    st.map.marker.setLatLng([st.lat, st.lng]);
    st.map.map.setView([st.lat, st.lng], MAX_ZOOM);
    refreshNearby(f, st);
  };
  setTimeout(() => map.invalidateSize(), 300);
}

function setPoint(f, st, lat, lng) {
  st.lat = Number(lat.toFixed(6));
  st.lng = Number(lng.toFixed(6));
  if (st.map) st.map.marker.setLatLng([st.lat, st.lng]);
  $(".loc-hint", f).textContent = `핀 위치 (${st.lat.toFixed(4)}, ${st.lng.toFixed(4)})`;
  st.address = "";
  st.placeRef = "";
  refreshNearby(f, st);
}

function renderList(f, st, head, items, emptyMsg) {
  st.items = items;
  $(".pl-list", f).innerHTML =
    `<p class="pl-head">${esc(head)}</p>` +
    (items.length
      ? items
          .map(
            (p, i) => `<button type="button" class="pl-item" data-pick="${i}">
              <b>${esc(p.name)}</b><span>${esc(p.category)}${p.distance ? ` · ${p.distance}m` : ""}</span><small>${esc(p.road || p.address)}</small></button>`,
          )
          .join("")
      : `<p class="pl-empty">${esc(emptyMsg)}</p>`);
}

// 핀 위치 100m 안의 장소. 없으면 핀 자리의 건물 이름·주소를 후보로 보여 줘요. 지역은 핀 위치로 채워요.
async function refreshNearby(f, st) {
  const list = $(".pl-list", f);
  if (!list || st.lat == null) return;
  const at = `${st.lat},${st.lng}`;
  list.innerHTML = '<p class="pl-empty">주변 장소를 찾는 중이에요…</p>';
  const [near, rev] = await Promise.all([
    api(`/places/nearby?lat=${st.lat}&lng=${st.lng}`).catch((err) => ({ error: err.message })),
    api(`/places/reverse?lat=${st.lat}&lng=${st.lng}`).catch(() => null),
  ]);
  if (at !== `${st.lat},${st.lng}`) return; // 그사이 핀을 옮겼어요
  st.rev = rev;
  if (rev && rev.region && st.regionAuto) f.elements.region.value = rev.region;
  if (rev && !st.address) st.address = rev.road || rev.address || "";
  if (near && near.error) {
    list.innerHTML = `<p class="pl-empty">${esc(near.error)}</p>`;
    return;
  }
  if (near.length) return renderList(f, st, "100m 안 장소", near, "");
  const cands = (rev && rev.candidates) || [];
  renderList(
    f,
    st,
    "100m 안에 등록된 장소가 없어서, 핀 자리의 건물·주소를 보여 드려요",
    cands,
    "이 자리의 주소를 찾지 못했어요. 이름을 직접 써 주세요.",
  );
}

// 이름으로 찾기 (위치를 알고 있으면 가까운 순)
async function searchPlaces(f, st) {
  const q = $('input[name="pq"]', f).value.trim();
  if (!q) return toast("검색할 이름을 입력해 주세요.");
  const list = $(".pl-list", f);
  list.innerHTML = '<p class="pl-empty">찾는 중이에요…</p>';
  const near = st.lat != null ? `&lat=${st.lat}&lng=${st.lng}` : "";
  try {
    const items = await api(`/places/search?q=${encodeURIComponent(q)}${near}`);
    renderList(f, st, "이름 검색 결과", items, "검색 결과가 없어요. 다른 이름으로 다시 찾아 보세요.");
  } catch (err) {
    list.innerHTML = `<p class="pl-empty">${esc(err.message)}</p>`;
  }
}

// 목록에서 고르면 이름·지역·주소·위치를 채웁니다.
function pickFound(f, st, i) {
  const p = (st.items || [])[i];
  if (!p || !Number.isFinite(p.lat)) return;
  f.elements.name.value = p.name;
  const reg = st.rev && st.rev.region ? st.rev.region : regionOf(p.address);
  if (p.id) f.elements.region.value = regionOf(p.address) || reg;
  else if (reg) f.elements.region.value = reg;
  st.regionAuto = true;
  st.address = p.road || p.address;
  st.placeRef = p.id ? `kakao:${p.id}` : "";
  st.lat = Number(p.lat.toFixed(6));
  st.lng = Number(p.lng.toFixed(6));
  if (st.map) {
    st.map.marker.setLatLng([st.lat, st.lng]);
    st.map.map.setView([st.lat, st.lng], MAX_ZOOM);
  }
  $(".loc-hint", f).textContent = `${p.name} 위치로 넣었어요 (${st.lat.toFixed(4)}, ${st.lng.toFixed(4)})`;
  refreshNearby(f, st);
  toast("장소를 넣었어요");
}

const LOC_CSS = `
.pl-tools{display:grid;gap:6px}
.pl-search{display:flex;gap:6px}
.pl-search input{flex:1;min-width:0;font:inherit;font-size:15px;padding:8px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
.pl-map{height:260px;margin:2px 0 4px;border-radius:12px;overflow:hidden;background:var(--paper)}
.save-path{margin:4px 0 0;line-height:1.6}
.save-open{margin-left:6px;color:var(--jade);font-weight:600;white-space:nowrap}
.pl-head{margin:10px 0 4px;font-size:13px;color:var(--ink-2)}
.pl-list{display:grid;gap:4px;max-height:260px;overflow:auto}
.pl-item{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;padding:8px 10px;font:inherit;cursor:pointer;display:grid;gap:2px}
.pl-item span{font-size:12px;color:var(--ink-3)}
.pl-item small{font-size:12px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-empty{font-size:13px;color:var(--ink-3);margin:4px 0}
`;

function locate(f, st) {
  const hint = $(".loc-hint", f);
  if (!navigator.geolocation) {
    hint.textContent = "이 기기에서는 위치를 가져올 수 없어요.";
    return;
  }
  hint.textContent = "위치 확인 중...";
  navigator.geolocation.getCurrentPosition(
    (p) => {
      st.lat = Number(p.coords.latitude.toFixed(6));
      st.lng = Number(p.coords.longitude.toFixed(6));
      hint.textContent = `위치를 넣었어요 (${st.lat.toFixed(4)}, ${st.lng.toFixed(4)})`;
      if (st.onPoint) st.onPoint();
      else refreshNearby(f, st);
    },
    () => {
      hint.textContent = "위치 권한이 없거나 가져오지 못했어요. 휴대폰 설정에서 브라우저 위치 권한을 확인해 주세요.";
    },
    { enableHighAccuracy: true, timeout: 15000 },
  );
}

function showError(form, msg) {
  const p = $(".form-error", form);
  p.textContent = msg;
  p.hidden = false;
  p.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

export async function deleteVisit(v) {
  const n = v.media ? v.media.length : 0;
  const ok = await confirmSheet(`'${v.name}' 기록${n ? `과 사진·영상 ${n}개` : ""}를 모두 삭제할까요?`, {
    ok: "삭제",
    danger: true,
  });
  if (!ok) return false;
  try {
    await api(`/visits/${encodeURIComponent(v.id)}`, { method: "DELETE" });
    toast("삭제했어요");
    dataChanged("visits");
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
}

/* ================= 한 달 장소 목록 ================= */
export function openPlaceList({ title, from, to }) {
  injectStyle("places-css", CSS);
  const st = { rows: [], loaded: false, error: "" };
  const sheet = openSheet({ title, className: "place-list-sheet", onClose: () => off() });
  const load = async () => {
    try {
      st.rows = (await api(`/visits?from=${from}&to=${to}`)).sort((a, b) => b.dt.localeCompare(a.dt));
      st.error = "";
    } catch (err) {
      st.error = err.message;
    }
    st.loaded = true;
    render();
  };
  const off = onDataChanged((w) => (w === "visits" || w === "all") && load());
  const render = () => {
    const photos = st.rows.reduce((n, v) => n + v.media.filter((m) => m.kind === "image").length, 0);
    const videos = st.rows.reduce((n, v) => n + v.media.filter((m) => m.kind === "video").length, 0);
    sheet.body.innerHTML = `
      <p class="pl-sum">${fmtMDW(from)} ~ ${fmtMDW(to)} · <b>${st.rows.length}곳</b>${photos ? ` · 사진 ${photos}` : ""}${videos ? ` · 영상 ${videos}` : ""}</p>
      ${st.error ? `<p class="form-error">${esc(st.error)}</p>` : ""}
      ${!st.loaded ? '<p class="hint">불러오는 중...</p>' : ""}
      ${st.loaded && !st.rows.length && !st.error ? '<p class="ll-empty">이 달에 기록한 장소가 없어요.</p>' : ""}
      <ul class="list">${st.rows.map(placeRowHtml).join("")}</ul>`;
  };
  sheet.body.addEventListener("click", (e) => {
    const ed = e.target.closest("[data-pedit]");
    if (ed) {
      const v = st.rows.find((x) => x.id === ed.dataset.pedit);
      if (v) openPlaceForm({ visit: v });
      return;
    }
    const del = e.target.closest("[data-pdel]");
    if (del) {
      const v = st.rows.find((x) => x.id === del.dataset.pdel);
      if (v) deleteVisit(v);
      return;
    }
    const open = e.target.closest("[data-popen]");
    if (open) {
      const v = st.rows.find((x) => x.id === open.dataset.popen);
      if (v) openPlaceDetail(v);
    }
  });
  render();
  load();
  return sheet;
}

// 장소 이름 · 지역 · 사진 (+ 수정/삭제)
export function placeRowHtml(v) {
  injectStyle("places-css", CSS); // 날짜 화면에서 처음 그릴 때도 썸네일 크기가 맞게
  const first = v.media.find((m) => m.thumb);
  const more = v.media.length > 1 ? `<span class="pthumb-n num">+${v.media.length - 1}</span>` : "";
  return `<li class="prow">
    <button type="button" class="prow-open" data-popen="${esc(v.id)}">
      <span class="pthumb${first ? "" : " empty"}">${first ? `<img src="/api/media/${esc(first.thumb)}" alt="" loading="lazy">` : ICON.pin}${first && first.kind === "video" ? '<span class="mtile-play" aria-hidden="true">▶</span>' : ""}${more}</span>
      <span class="prow-main"><b>${esc(v.name)}</b><small class="prow-region">${esc(v.region || "지역 미입력")}</small><small>${esc(fmtShort(v.dt.slice(0, 10)))} ${esc(v.dt.slice(11, 16))}</small></span>
    </button>
    ${can("edit") ? `<span class="lrow-btns"><button type="button" class="btn sm" data-pedit="${esc(v.id)}">수정</button><button type="button" class="btn sm danger" data-pdel="${esc(v.id)}">삭제</button></span>` : ""}
  </li>`;
}

/* ================= 상세 보기 ================= */
export function openPlaceDetail(visit) {
  injectStyle("places-css", CSS);
  let v = visit;
  const sheet = openSheet({ title: "장소 기록", className: "place-detail-sheet", onClose: () => off() });
  const reload = async () => {
    try {
      v = await api(`/visits/${encodeURIComponent(v.id)}`);
      render();
    } catch (err) {
      if (/찾을 수 없/.test(err.message)) closeSheet(sheet); // 삭제됨
    }
  };
  const off = onDataChanged((w) => (w === "visits" || w === "all") && reload());
  const render = () => {
    const nImg = v.media.filter((m) => m.kind === "image").length;
    const nVid = v.media.length - nImg;
    sheet.body.innerHTML = `
      <div class="pd-head">
        <h3 class="pd-name">${esc(v.name)}</h3>
        <p class="pd-meta">${esc(fmtMDW(v.dt.slice(0, 10)))} ${esc(v.dt.slice(11, 16))}</p>
        ${v.region || v.address ? `<p class="pd-meta">${ICON.pin}<span>${esc([v.region, v.address].filter(Boolean).join(" · "))}</span></p>` : ""}

      </div>
      ${v.memo ? `<p class="pd-memo">${esc(v.memo)}</p>` : ""}
      ${
        v.media.length
          ? `<h4 class="pd-sub">사진 ${nImg}${nVid ? ` · 영상 ${nVid}` : ""}</h4>
        <div class="media-grid pd-grid">${v.media
          .map(
            (
              m,
              i,
            ) => `<button type="button" class="mtile ${m.kind}" data-view="${i}" aria-label="${m.kind === "video" ? "영상" : "사진"} ${i + 1} 크게 보기">
              ${m.thumb ? `<img src="/api/media/${esc(m.thumb)}" alt="" loading="lazy">` : ""}${m.kind === "video" ? '<span class="mtile-play" aria-hidden="true">▶</span>' : ""}</button>`,
          )
          .join("")}</div>`
          : `<p class="hint">사진·영상이 없어요.${can("edit") ? " 수정을 눌러 추가할 수 있어요." : ""}</p>`
      }
      ${v.lat != null ? `<p class="hint pd-loc">위치 ${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)} · 지도는 4단계에서 보여요.</p>` : ""}
      ${can("edit") ? `<div class="btn-row pd-btns"><button type="button" class="btn danger" data-act="delete">삭제</button><button type="button" class="btn primary" data-act="edit">${ICON.edit}수정</button></div>` : ""}`;
  };
  sheet.body.addEventListener("click", async (e) => {
    const vw = e.target.closest("[data-view]");
    if (vw) return openViewer(v.media, Number(vw.dataset.view));
    const a = e.target.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "edit") openPlaceForm({ visit: v });
    if (a.dataset.act === "delete" && (await deleteVisit(v))) closeSheet(sheet);
  });
  render();
  return sheet;
}

/* ================= 스타일 ================= */
const CSS = `
.dt-row{display:grid;grid-template-columns:1.3fr 1fr;gap:10px}
.field .opt{font-weight:400;color:var(--ink-3)}
.media-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.media-tools .btn{padding:0 6px;font-size:14px;gap:5px}
.save-copy{font-size:13.5px;color:var(--ink-2);min-height:30px}
.save-copy input{width:18px;height:18px}
.media-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px}
.media-count{font-size:13.5px;color:var(--ink-2);font-weight:600}
.media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,88px));gap:5px}
.mtile{appearance:none;position:relative;aspect-ratio:1;border:0;border-radius:8px;padding:0;overflow:hidden;background:var(--rule);cursor:pointer;display:grid;place-items:center;color:var(--ink-3)}
.mtile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mtile.video:not(:has(img))::before{content:"🎬";font-size:24px}
.mtile.image:not(:has(img))::before{content:"🖼️";font-size:22px}
.mtile-play{position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-size:18px;text-shadow:0 1px 6px rgba(0,0,0,.6);pointer-events:none}
.mtile-new{position:absolute;left:4px;top:4px;font-size:10.5px;font-weight:700;padding:0 5px;border-radius:5px;background:var(--jade);color:var(--jade-ink)}
.mtile-check{position:absolute;right:4px;top:4px;width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.25);display:grid;place-items:center;color:transparent}
.mtile-check svg{width:15px;height:15px;stroke-width:3}
.mtile.selecting img{transition:transform .12s ease}
.mtile.on img{transform:scale(.88);border-radius:6px}
.mtile.on{background:var(--jade-tint)}
.mtile.on .mtile-check{background:var(--jade);border-color:var(--jade);color:#fff}
.media-bar{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:12px;background:var(--ink);color:var(--paper);font-weight:600;font-size:14px}

.pl-sum{margin:0 0 6px;font-size:14px;color:var(--ink-2)}
.ll-empty{color:var(--ink-3);margin:20px 0}
.lrow-btns{display:flex;gap:4px;flex:0 0 auto}
.lrow-btns .btn{padding:0 9px;min-height:34px;font-size:13.5px}
.pl-sum b{color:var(--ink)}
.prow{display:flex;align-items:center;gap:6px;padding:9px 0;border-bottom:1px solid var(--rule)}
.prow-open{appearance:none;flex:1;min-width:0;display:flex;align-items:center;gap:11px;border:0;background:none;padding:0;text-align:left;cursor:pointer;color:var(--ink);font:inherit}
.pthumb{position:relative;flex:0 0 64px;width:64px;height:64px;border-radius:10px;overflow:hidden;background:var(--rule);display:grid;place-items:center;color:var(--ink-3)}
.pthumb img{width:100%;height:100%;object-fit:cover}
.pthumb.empty svg{width:24px;height:24px}
.pthumb-n{position:absolute;right:3px;bottom:3px;font-size:12px;font-weight:600;padding:0 5px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff}
.prow-main{flex:1;min-width:0;display:grid;gap:0}
.prow-main b{font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.prow-main small{font-size:12.5px;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.prow-main .prow-region{color:var(--ink);font-size:13.5px}

.pd-head{display:grid;gap:4px;margin-bottom:12px}
.pd-name{margin:0;font-size:22px;font-weight:700}
.pd-meta{display:flex;align-items:center;gap:4px;margin:0;font-size:14px;color:var(--ink-2)}
.pd-meta svg{width:16px;height:16px}
.pd-memo{white-space:pre-line;margin:0 0 14px;padding:12px 14px;border-radius:12px;background:var(--paper);font-size:15.5px;line-height:1.6}
.pd-sub{font-size:14px;margin:0 0 6px}
.pd-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.pd-loc{margin-top:10px}
.pd-btns{margin-top:18px}
`;
