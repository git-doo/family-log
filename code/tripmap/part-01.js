// tripmap.js — 조각 1 (읽기용으로 편 사본. 원본: server/tripmap.js)
// 이 조각의 이름들: KOREA, LIGHT, DEEP, KO_REGION, CSS, inKorea, bboxOf, ringHas, geomHas, boxHas, PALETTE, cssVar, hull, shade, mountRecordMap, $$mode

// 나의 기록장 — 여행 지도 (tripmap.js)
// 오른쪽 지도: '국내'는 시·군·구, '해외'는 나라 단위로 나눠 보여요.
// 여행 계획이 있는 곳을 색으로 칠하고, 두 번 이상 다녀온 곳은 더 진하게 칠해요.
// 확대·축소: +/− 버튼, 마우스 휠, 손가락 두 개로 할 수 있어요.
import { $, esc, api, injectStyle } from "./core.js";
import { loadLeaflet } from "./map.js";

const KOREA = { south: 33, north: 39.6, west: 124, east: 132 };
const LIGHT = [191, 230, 210]; // 한 번 다녀온 곳
const DEEP = [13, 90, 60]; // 다섯 번 이상
const KO_REGION =
  typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["ko"], { type: "region" }) : null;

const CSS = `
.tm-showc{display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-left:6px}
.tm-showc input{width:18px;height:18px;margin:0}
.tm{display:grid;gap:8px;min-width:0}
.tm-mode{display:flex;gap:6px}
.tm-mode button{flex:1;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:12px;min-height:40px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tm-mode button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tm-map{height:560px;border-radius:14px;overflow:hidden;border:1px solid var(--rule);background:var(--paper);position:relative;z-index:0;isolation:isolate}
.tm-legend .tm-course{display:inline-block;width:22px;height:10px;border-radius:3px;border:2px solid #e8590c;background:color-mix(in srgb,#e8590c 22%,transparent);margin-left:10px}
.tm-legend{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-3)}
.tm-bar{flex:none;width:140px;height:10px;border-radius:5px;background:linear-gradient(90deg,rgb(191,230,210),rgb(13,90,60))}
.tm-msg{margin:0;font-size:12.5px;color:var(--ink-3);line-height:1.5}
.tm-list{display:flex;flex-wrap:wrap;gap:6px}
.tm-list span{font-size:12.5px;border:1px solid var(--rule);border-radius:999px;padding:3px 9px;background:var(--sheet)}
.tm-err{color:var(--warn);font-size:13.5px;margin:0}
.tm-label{white-space:nowrap;font-size:11px;color:var(--ink-2);text-shadow:0 0 3px var(--paper),0 0 3px var(--paper),0 0 2px var(--paper);pointer-events:none;transform:translate(-50%,-50%)}
.tm-label.on{font-weight:700;color:var(--ink);font-size:12px}
@media (max-width:919px){.tm-map{height:380px}}
`;

// ---------- 좌표·도형 도우미 ----------
const inKorea = (lat, lng) => lat >= KOREA.south && lat <= KOREA.north && lng >= KOREA.west && lng <= KOREA.east;

function bboxOf(geom) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < b[0]) b[0] = c[0];
      if (c[1] < b[1]) b[1] = c[1];
      if (c[0] > b[2]) b[2] = c[0];
      if (c[1] > b[3]) b[3] = c[1];
    } else c.forEach(walk);
  };
  walk(geom.coordinates);
  return b;
}

// 점이 다각형 안에 있는지 (바깥 테두리 기준, 구멍은 무시)
function ringHas(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function geomHas(geom, lng, lat) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
  return polys.some((rings) => rings.length && ringHas(rings[0], lng, lat));
}
const boxHas = (b, lat, lng) => lng >= b[0] && lat >= b[1] && lng <= b[2] && lat <= b[3];

const PALETTE = ["#e8590c", "#7048e8", "#1c7ed6", "#d6336c", "#0b7285", "#f08c00", "#5c940d", "#ae3ec9"];
const cssVar = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

// 점들을 감싸는 가장 작은 볼록 다각형 (여행 코스 면적)
function hull(points) {
  const p = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cross = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const shade = (n) => {
  const t = Math.min(1, (n - 1) / 4); // 1번: 가장 연하게, 5번 이상: 가장 진하게
  return `rgb(${LIGHT.map((v, i) => Math.round(v + (DEEP[i] - v) * t)).join(",")})`;
};

// ---------- 지도 ----------
export async function mountRecordMap(box) {
  injectStyle("tm-css", CSS);
  let showCourse = true;
  try {
    showCourse = localStorage.getItem("tm_show_course") !== "0";
  } catch {}
  box.innerHTML = `<div class="tm">
    <div class="tm-mode">
      <button type="button" data-mode="kr" aria-pressed="true">국내 (시·군·구)</button>
      <button type="button" data-mode="world" aria-pressed="false">해외 (나라)</button>
    </div>
    <div class="tm-map" aria-label="여행 지도"></div>
    <div class="tm-legend"><span>1번</span><span class="tm-bar"></span><span>5번 이상</span><label class="tm-showc"><input type="checkbox" data-showc ${showCourse ? "checked" : ""}><span class="tm-course"></span><span>여행 동선 보기</span></label></div>
    <p class="tm-msg"></p>
    <div class="tm-list"></div>
  </div>`;
  const mapEl = $(".tm-map", box);
  const msg = $(".tm-msg", box);
  const listEl = $(".tm-list", box);

  let L;
  try {
    L = await loadLeaflet();
  } catch (err) {
    mapEl.innerHTML = `<p class="tm-err">${esc(err.message)}</p>`;
    return null;
  }
  const map = L.map(mapEl, { minZoom: 2, zoomSnap: 0.25 }).setView([36, 127.5], 6);

  const geo = {}; // kr / world: [{ f, bbox, label, korea }]
  const pointCache = new Map(); // 계획 id → 좌표 (좌표가 없는 옛 계획은 도시 이름으로 한 번 찾아요)
  let plans = [];
  let mode = "kr";
  let layer = null;
  let focusLayer = null;
  let placeLayer = null;
  let token = 0;
  let courses = null; // 여행 코스 (세부일정 장소를 이은 선과 그 면적)
  let labels = null; // 지명 글자 (다녀온 곳은 항상, 나머지는 충분히 확대했을 때)
  let current = null; // 지금 그린 지역 { feats, hits }

  function updateLabels() {
    if (labels) labels.remove();
    labels = null;
    if (!current) return;
    const all = map.getZoom() >= (mode === "kr" ? 9 : 4);
    labels = L.layerGroup();
    current.feats.forEach((x, i) => {
      const h = current.hits.get(i);
      if (!h && !all) return;
      const b = x.bbox;
      const lat = (b[1] + b[3]) / 2;
      const lng = (b[0] + b[2]) / 2;
      L.marker([lat, lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ className: h ? "tm-label on" : "tm-label", html: esc(x.label), iconSize: null }),
      }).addTo(labels);
    });
    labels.addTo(map);
  }
  map.on("zoomend", updateLabels);

  const labelOf = (kind, p) =>
    kind === "kr" ? p.name || p.code : (KO_REGION && p.ISO_A2 && KO_REGION.of(p.ISO_A2)) || p.name || p.ADMIN || "";

  async function loadGeo(kind) {
    if (!geo[kind]) {
      const fc = await api(`/geo/${kind}`);
      geo[kind] = (fc.features || [])
        .filter((f) => f.geometry && f.geometry.coordinates)
        .map((f) => ({
          f,
          bbox: bboxOf(f.geometry),
          label: labelOf(kind, f.properties || {}),
          korea: kind === "world" && ((f.properties || {}).ISO_A3 === "KOR" || (f.properties || {}).ISO_A2 === "KR"),
        }));
    }
    return geo[kind];
  }

  async function locateCity(p) {
    for (const q of [p.city, p.country].filter(Boolean)) {
      try {
        const r = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=ko&format=json`,
        );
        if (!r.ok) continue;
        const hit = ((await r.json()).results || [])[0];
        if (hit) return { lat: hit.latitude, lng: hit.longitude };
      } catch {
        /* 다음 이름으로 */
      }
    }
    return null;
  }

  async function pointOf(p) {
    if (p.lat != null && p.lng != null) return { lat: p.lat, lng: p.lng };
    if (!pointCache.has(p.id)) pointCache.set(p.id, locateCity(p));
    return pointCache.get(p.id);
  }

  // 다녀온 곳별 횟수 (계획 한 건 = 한 번)
  async function visitsOf(kind) {
    const feats = await loadGeo(kind);
    const hits = new Map(); // 지역 번호 → { count, trips }
    let unknown = 0;
    for (const p of plans) {
      const pt = await pointOf(p);
      if (!pt) {
        unknown += 1;
        continue;
      }
      const idx = feats.findIndex((x) => boxHas(x.bbox, pt.lat, pt.lng) && geomHas(x.f.geometry, pt.lng, pt.lat));
      if (idx < 0) continue;
      if (kind === "world" && feats[idx].korea) continue; // 국내 여행은 국내 지도에서 봐요
      const h = hits.get(idx) || { count: 0, trips: [] };
      h.count += 1;
      h.trips.push(p.title);
      hits.set(idx, h);
    }
    return { feats, hits, unknown };
  }

  function clearFocus() {
    if (focusLayer) focusLayer.remove();
    focusLayer = null;
    clearPlace();
  }
  function clearPlace() {
    if (placeLayer) placeLayer.remove();
    placeLayer = null;
  }

  async function render(fit = true) {
    const my = ++token;
    msg.textContent = "지도를 그리는 중…";
    try {
      const { feats, hits, unknown } = await visitsOf(mode);
      if (my !== token) return;
      if (layer) layer.remove();
      const idxOf = new Map(feats.map((x, i) => [x.f, i]));
      layer = L.geoJSON(
        { type: "FeatureCollection", features: feats.map((x) => x.f) },
        {
          style: (f) => {
            const h = hits.get(idxOf.get(f));
            return h
              ? { color: "#2b4a3c", weight: 0.8, fillColor: shade(h.count), fillOpacity: 0.85 }
              : {
                  color: cssVar("--rule-strong", "#b9c4bd"),
                  weight: 0.5,
                  fillColor: cssVar("--sheet", "#f7f9f8"),
                  fillOpacity: 0.85,
                };
          },
          onEachFeature: (f, lyr) => {
            const i = idxOf.get(f);
            const h = hits.get(i);
            const text = `${esc(feats[i].label)}${h ? ` · ${h.count}번 다녀왔어요` : ""}`;
            lyr.bindTooltip(text, { sticky: true });
          },
        },
      ).addTo(map);
      if (fit && layer.getBounds().isValid()) map.fitBounds(layer.getBounds(), { padding: [12, 12] });
      drawCourses();
      if (focusLayer) focusLayer.addTo(map);
      current = { feats, hits };
      updateLabels();

      const rows = [...hits.entries()]
        .map(([i, h]) => ({ label: feats[i].label, count: h.count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ko"));
      listEl.innerHTML = rows.length
        ? rows.map((r) => `<span>${esc(r.label)} ${r.count}번</span>`).join("")
        : "<span>아직 기록된 곳이 없어요</span>";
      msg.textContent =
        (mode === "kr"
          ? "국내는 시·군·구 단위로 칠해요."
          : "해외는 나라 단위로 칠해요. 대한민국은 국내 지도에서 봐요.") +
        (unknown ? ` 위치를 찾지 못한 계획 ${unknown}개는 빠졌어요.` : "");
    } catch (err) {
      if (my === token)
        msg.innerHTML = `<span class="tm-err">${esc(err.message || "지도를 불러오지 못했어요.")}</span>`;
    }
  }

  // 여행마다 다른 색으로: 세부일정 장소를 시간 순으로 이은 선 + 그 장소들을 감싼 면적
  function drawCourses() {
    if (courses) courses.remove();
    courses = L.layerGroup();
    if (!showCourse) return;
    plans.forEach((p, i) => {
      const pts = (p.course || []).map((c) => [c[0], c[1]]);
      if (!pts.length) return;
      const color = PALETTE[i % PALETTE.length];
      const label = esc(p.title);
      const area = pts.length >= 3 ? hull(pts) : [];
      if (area.length >= 3) {
        L.polygon(area, { color, weight: 1.5, dashArray: "5 4", fillColor: color, fillOpacity: 0.25 })
          .bindTooltip(label, { sticky: true })
          .addTo(courses);
      } else if (pts.length >= 2) {
        L.polyline(pts, { color, weight: 18, opacity: 0.22, lineCap: "round", lineJoin: "round" }).addTo(courses);
      } else {
        L.circle(pts[0], { radius: 400, color, weight: 1.5, fillColor: color, fillOpacity: 0.25 })
          .bindTooltip(label)
          .addTo(courses);
      }
      if (pts.length >= 2)
        L.polyline(pts, { color, weight: 3, opacity: 0.95 }).bindTooltip(label, { sticky: true }).addTo(courses);
      pts.forEach((q, k) =>
        L.circleMarker(q, { radius: 4.5, color: "#ffffff", weight: 1.5, fillColor: color, fillOpacity: 1 })
          .bindTooltip(`${label} · ${k + 1}. ${esc(p.course[k][2] || "")}`)
          .addTo(courses),
      );
    });
    courses.addTo(map);
  }

  async function setMode(kind, fit = true) {
    mode = kind;
    $$mode(box, kind);
    await render(fit);
  }

  box.addEventListener("change", (e) => {
    if (!e.target.matches("[data-showc]")) return;
    showCourse = e.target.checked;
    try {
      localStorage.setItem("tm_show_course", showCourse ? "1" : "0");
    } catch {}
    drawCourses();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (b && b.dataset.mode !== mode) setMode(b.dataset.mode, true);
  });

  return {
    // 여행 계획 목록이 바뀌면 호출
    async setPlans(list) {
      plans = list || [];
      await render(false);
    },
    // 계획 하나를 골랐을 때: 그 곳이 있는 지도로 바꾸고 도시를 강조해요
    async focusPlan(p) {
      const pt = await pointOf(p);
      const listed = plans.find((x) => x.id === p.id);
      const its = p.items || [];
      const useLog = its.some((it) => it.kind === "log");
      const course = (
        (listed && listed.course) ||
        p.course ||
        its
          .filter(
            (it) =>
              (useLog ? it.kind === "log" : it.kind !== "log") &&
              it.place_info &&
              !it.place_info.home &&
              !/^🏠/.test(it.title || "") &&
              Number.isFinite(it.place_info.lat),
          )
          .map((it) => [it.place_info.lat, it.place_info.lng])
      ).map((c) => [c[0], c[1]]);
      const kind = p.country === "대한민국" || (pt && inKorea(pt.lat, pt.lng)) ? "kr" : "world";
      clearFocus();
      if (kind !== mode) await setMode(kind, false);
      if (!pt) return null;
      focusLayer = L.layerGroup().addTo(map);
      L.circle([pt.lat, pt.lng], {
        radius: 8000,
        color: "#1d4fa8",
        weight: 2,
        fillColor: "#1d4fa8",
        fillOpacity: 0.12,
      }).addTo(focusLayer);
      if (course.length) map.fitBounds(L.latLngBounds(course).pad(0.3), { padding: [24, 24], maxZoom: 15 });
      else map.fitBounds(L.circle([pt.lat, pt.lng], { radius: 8000 }).getBounds(), { padding: [20, 20], maxZoom: 13 });
      return true;
    },
    // 도시 전체 보기로 돌아가기
    cityView(p) {
      clearPlace();
      if (focusLayer) {
        const c = focusLayer.getLayers()[0];
        if (c) map.fitBounds(c.getBounds(), { padding: [20, 20], maxZoom: 13 });
      }
    },
    // 장소 찾기 결과 한 곳으로 확대
    showPlace(r) {
      clearPlace();
      placeLayer = L.layerGroup().addTo(map);
      L.circleMarker([r.lat, r.lng], { radius: 9, color: "#1d4fa8", weight: 3, fillColor: "#ffffff", fillOpacity: 1 })
        .bindTooltip(esc(r.name))
        .addTo(placeLayer);
      map.setView([r.lat, r.lng], 17);
    },
    clearPlace,
    clearFocus,
    invalidate() {
      setTimeout(() => map.invalidateSize(), 250);
    },
  };
}

// 국내/해외 버튼 표시 맞추기
function $$mode(box, kind) {
  box.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === kind)));
}
