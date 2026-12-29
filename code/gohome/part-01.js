// gohome.js — 조각 1 (읽기용으로 편 사본. 원본: server/gohome.js)
// 이 조각의 이름들: HOME_DEFAULT, ODSAY, CSS, won, mins, km, cssVar, colors, TRAFFIC, here, odsayError, odsay, transitOption, savedPlaces, saveSaved, mount

// 나의 기록장 — Go Home 탭 (gohome.js)
// 출발(기본: 지금 위치) → 도착(기본: 집): 대중교통(ODsay) · 승용차·택시(카카오모빌리티 3가지) · 도보(TMAP)
// 출발·도착은 이름/주소로 찾거나, 지도를 길게 눌러 정해요. 자주 가는 도착지는 저장해 두고 바로 골라요.
import { $, $$, esc, api, send, injectStyle, store, toast, openSheet, closeSheet, busy, can } from "./core.js";
import { PERSONAL } from "./config.js";
import { loadLeaflet, tileLayerClass } from "./map.js";

const HOME_DEFAULT = PERSONAL.home || "";
const ODSAY = "https://api.odsay.com/v1/api";

const CSS = `
.gh{max-width:1100px;margin:0 auto;padding:14px 16px 150px;display:grid;gap:10px}
.gh-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.gh-head h1{margin:0;font-size:26px;letter-spacing:-.01em}
.gh-btn{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:999px;min-height:36px;padding:0 12px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.gh-route{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px;align-items:center;border:1px solid var(--rule);border-radius:16px;background:var(--sheet);padding:8px 10px}
.gh-pt{display:flex;align-items:center;gap:8px;min-width:0}
.gh-pt .lb{flex:none;font-size:12px;font-weight:700;color:var(--ink-3);width:28px}
.gh-pv{appearance:none;flex:1;min-width:0;text-align:left;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;min-height:40px;padding:0 10px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gh-swap{grid-column:2;grid-row:1/3;appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;width:40px;height:40px;font-size:18px;cursor:pointer}
.gh-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}
.gh-chips::-webkit-scrollbar{display:none}
.gh-chip{appearance:none;flex:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:999px;min-height:34px;padding:0 12px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.gh-chip[aria-pressed="true"]{background:var(--jade);border-color:var(--jade);color:var(--jade-ink)}
.gh-chip.add{color:var(--ink-2);font-weight:500}
.gh-mapwrap{position:sticky;top:0;z-index:6;background:var(--paper);padding:4px 0 6px;margin:0 -2px}
.gh-map{height:32vh;min-height:220px;border-radius:16px;overflow:hidden;border:1px solid var(--rule);position:relative;z-index:0;isolation:isolate;background:var(--paper)}
.gh-maphint{margin:4px 2px 0;font-size:11.5px;color:var(--ink-3)}
.gh-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.gh-card{appearance:none;text-align:left;border:1px solid var(--rule);border-radius:14px;background:var(--sheet);color:var(--ink);padding:10px 10px 9px;font:inherit;cursor:pointer;display:grid;gap:2px;min-height:76px;position:relative}
.gh-card::before{content:"";position:absolute;left:10px;right:10px;top:0;height:3px;border-radius:0 0 3px 3px;background:var(--c)}
.gh-card .t{font-size:12.5px;color:var(--ink-2);font-weight:600}
.gh-card .v{font-size:17px;white-space:nowrap;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.gh-card .s{font-size:11.5px;color:var(--ink-3);line-height:1.35}
.gh-card[aria-pressed="true"]{border-color:var(--c);box-shadow:0 0 0 1px var(--c)}
.gh-detail{border:1px solid var(--rule);border-radius:16px;background:var(--sheet);padding:12px}
.gh-detail h2{margin:0 0 8px;font-size:16px}
.gh-detail .hint{margin:6px 0 0}
.gh-opts{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.gh-opt{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);padding:10px;font:inherit;cursor:pointer;display:grid;gap:6px}
.gh-opt[aria-pressed="true"]{border-color:var(--violet);box-shadow:0 0 0 1px var(--violet)}
.gh-opt .top{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.gh-opt .top b{font-size:17px;font-variant-numeric:tabular-nums}
.gh-opt .top span{font-size:12.5px;color:var(--ink-2)}
.gh-legs{display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:12.5px}
.gh-leg{display:inline-flex;align-items:center;gap:3px;border-radius:8px;padding:2px 7px;background:var(--paper);border:1px solid var(--rule);color:var(--ink)}
.gh-leg.bus{border-color:#2f8f4e}
.gh-leg.sub{border-color:var(--violet)}
.gh-leg.train{border-color:#c2255c}
.gh-leg.xbus{border-color:#a8701a}
.gh-tf{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 8px}
.gh-tf button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:30px;padding:0 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.gh-tf button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.gh-leg i{font-style:normal;color:var(--ink-3)}
.gh-sub{font-size:12px;color:var(--ink-3)}
.gh-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px;margin:0}
.gh-kv dt{color:var(--ink-2)}
.gh-kv dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}
.gh-go{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 14px;border-radius:12px;background:var(--jade);color:var(--jade-ink);text-decoration:none;font-weight:700;font-size:14px}
.gh-go.top{width:100%;margin:0 0 10px}
.gh-go.bottom{margin-top:10px}
.gh-carset{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:0 0 10px}
.gh-carset button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;padding:8px 6px;font:inherit;cursor:pointer;display:grid;gap:2px;text-align:center}
.gh-carset button b{font-size:12.5px}
.gh-carset button span{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
.gh-carset button small{font-size:11px;color:var(--ink-3)}
.gh-carset button[aria-pressed="true"]{border-color:var(--c);box-shadow:0 0 0 1px var(--c)}
.gh-bar{position:fixed;left:0;right:0;bottom:62px;z-index:15;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px 12px;background:color-mix(in srgb,var(--paper) 92%,transparent);backdrop-filter:blur(8px);border-top:1px solid var(--rule)}
.gh-bar button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:12px;min-height:44px;font:inherit;font-weight:700;font-size:14px;cursor:pointer}
.gh-bar button[aria-pressed="true"]{background:var(--c);border-color:var(--c);color:#fff}
.gh-err{color:var(--warn);font-size:13.5px}
.gh-quota{margin:0;font-size:11.5px}
.gh-legend{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 0;font-size:12.5px;color:var(--ink-2)}
.gh-legend span{display:inline-flex;align-items:center;gap:5px}
.gh-legend i{display:inline-block;width:18px;height:5px;border-radius:3px}
.gh-pin{font-size:22px;line-height:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}
.gh-pop{display:grid;gap:6px;min-width:150px}
.gh-pop b{font-size:13px}
.gh-pop .row{display:flex;gap:6px}
.gh-pop button{flex:1;appearance:none;border:0;border-radius:8px;min-height:34px;font:inherit;font-weight:700;font-size:13px;cursor:pointer;color:#fff}
.gh-pop .f{background:#2f6fd6}.gh-pop .t{background:#d6457a}.gh-pop .s{background:#b07800}
.gh-pop{min-width:200px}
.gh-pick{display:grid;gap:10px}
.gh-pick form{display:flex;gap:6px}
.gh-pick input{flex:1;min-width:0}
.gh-plist{list-style:none;margin:0;padding:0;display:grid;gap:6px;max-height:52vh;overflow:auto}
.gh-pitem{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);padding:9px 10px;font:inherit;cursor:pointer;display:grid;gap:2px}
.gh-pitem b{font-size:14.5px}
.gh-pitem small{font-size:12px;color:var(--ink-3)}
.gh-saved{display:flex;align-items:center;gap:8px;border:1px solid var(--rule);border-radius:12px;padding:8px 10px;background:var(--paper)}
.gh-saved div{flex:1;min-width:0;display:grid}
.gh-saved small{color:var(--ink-3);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gh-saved.on{border-color:var(--jade);box-shadow:0 0 0 1px var(--jade)}
.gh-saved button.ed{color:var(--ink)}
.gh-saved button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--danger-ink,var(--warn));border-radius:10px;min-height:32px;padding:0 10px;font:inherit;font-size:12.5px;cursor:pointer}
@media (min-width:600px) and (max-width:1179px){.gh-map{height:44vh;min-height:300px}}
@media (min-width:1180px){
  .gh{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);align-items:start}
  .gh-head{grid-column:1/-1}
  .gh-mapwrap{grid-column:1;grid-row:2/8;top:12px}
  .gh-map{height:72vh}
  .gh-route,.gh-chips,.gh-sum,.gh-detail{grid-column:2}
  .gh-bar{left:auto;right:16px;bottom:74px;width:360px;border:1px solid var(--rule);border-radius:16px}
}
`;

const won = (n) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
const mins = (sec) => {
  const m = Math.max(1, Math.round(sec / 60));
  return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`;
};
const km = (m) =>
  m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 1 : 2).replace(/\.?0+$/, "")}km` : `${Math.round(m)}m`;
const cssVar = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
const colors = () => ({
  transit: cssVar("--violet", "#6a4fd1"),
  car:
    matchMedia("(prefers-color-scheme: dark)").matches || document.documentElement.dataset.theme === "dark"
      ? "#5b93f0"
      : "#2f6fd6",
  walk: cssVar("--jade", "#1f7a69"),
});
const TRAFFIC = { 1: "#d93636", 2: "#f08a24", 3: "#f2c230", 6: "#7a1f1f" }; // 4 원활·0 모름은 기본 파랑

function here() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  });
}

// ODsay 오류 모양이 두 가지라 둘 다 읽어요
function odsayError(j) {
  const e = j && j.error;
  if (!e) return "";
  const one = Array.isArray(e) ? e[0] || {} : e;
  const code = String(one.code ?? "");
  const msg = one.message || one.msg || "대중교통 경로를 찾지 못했어요.";
  if (code === "-98") return "출발지와 도착지가 700m 안이라 대중교통 경로가 없어요. 걸어가는 게 빨라요.";
  if (/apikey|ApiKeyAuthFailed|500/i.test(code + msg))
    return `ODsay 키를 확인해 주세요 (${msg}). ODsay에 등록한 주소가 ${location.host} 인지도 봐 주세요.`;
  return msg;
}

async function odsay(path, params) {
  const key = store.features && store.features.odsayKey;
  if (!key) throw new Error("ODSAY_KEY를 Cloudflare에 넣으면 대중교통 경로가 보여요.");
  // 하루 무료 사용량을 넘지 않게 서버에서 횟수를 먼저 받아요(넘으면 부르지 않아요)
  const q = await api("/quota/odsay", send("POST", { n: 1 }));
  if (!q.ok) throw new Error(q.error || "오늘 대중교통 무료 사용량을 다 썼어요.");
  const qs = new URLSearchParams({ ...params, apiKey: key }).toString();
  const r = await fetch(`${ODSAY}/${path}?${qs}`);
  const j = await r.json().catch(() => ({}));
  const err = odsayError(j);
  if (err) throw new Error(err);
  return j.result || {};
}

// ODsay 경로 하나를 화면용으로 정리
function transitOption(p, from, to) {
  const info = p.info || {};
  const legs = [];
  const coords = [[from.lat, from.lng]];
  for (const s of p.subPath || []) {
    if (s.trafficType === 3) {
      if (s.sectionTime > 0) legs.push({ kind: "walk", min: s.sectionTime, dist: s.distance });
      continue;
    }
    // 교통수단: 1 지하철·전철, 2 버스, 4 기차(KTX·SRT·무궁화 등), 5 고속버스, 6 시외버스, 7 항공
    const lane = (s.lane || [])[0] || {};
    const t = s.trafficType;
    const kind = t === 1 ? "sub" : t === 2 ? "bus" : t === 4 ? "train" : t === 7 ? "air" : "xbus";
    const name =
      t === 1
        ? lane.name || "지하철"
        : t === 2
          ? lane.busNo || "버스"
          : t === 4
            ? lane.name || s.trainType || "기차"
            : t === 5
              ? "고속버스"
              : t === 6
                ? "시외버스"
                : t === 7
                  ? "항공"
                  : lane.name || "교통";
    legs.push({ kind, name, min: s.sectionTime, from: s.startName, to: s.endName, stops: s.stationCount });
    const st = (s.passStopList && s.passStopList.stations) || [];
    if (st.length) for (const x of st) coords.push([Number(x.y), Number(x.x)]);
    else coords.push([Number(s.startY), Number(s.startX)], [Number(s.endY), Number(s.endX)]);
  }
  coords.push([to.lat, to.lng]);
  const rides = legs.filter((g) => g.kind !== "walk");
  return {
    total: info.totalTime || 0,
    fare: info.payment || info.totalPayment || 0,
    transfers: Math.max(0, rides.length - 1),
    kinds: [...new Set(rides.map((g) => g.kind))],
    sig: rides.map((g) => `${g.kind}:${g.name}:${g.from}`).join(">"),
    walk: info.totalWalk || 0,
    mapObj: info.mapObj || "",
    legs,
    coords,
  };
}

const savedPlaces = () => {
  try {
    const a = JSON.parse((store.settings && store.settings.gohome_places) || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};
const saveSaved = async (list) => {
  store.settings = await api("/settings", send("PUT", { gohome_places: list }));
};

export async function mount(panel) {
  injectStyle("gohome-css", CSS);
  panel.innerHTML = `
    <div class="gh">
      <header class="gh-head"><h1>길찾기 🧭</h1><button type="button" class="gh-btn" data-act="reload">다시 찾기</button></header>
      <section class="gh-route" aria-label="출발과 도착">
        <div class="gh-pt"><span class="lb">출발</span><button type="button" class="gh-pv" data-pick="from">📍 지금 위치</button></div>
        <div class="gh-pt"><span class="lb">도착</span><button type="button" class="gh-pv" data-pick="to">🏠 집</button></div>
        <button type="button" class="gh-swap" data-act="swap" aria-label="출발·도착 바꾸기">⇅</button>
      </section>
      <div class="gh-chips" role="group" aria-label="도착지 바로 고르기"></div>
      <div class="gh-mapwrap"><div class="gh-map" aria-label="경로 지도"></div><p class="gh-maphint">지도를 길게 누르면 그곳을 출발·도착으로 정하거나 자주 가는 곳으로 저장할 수 있어요.</p></div>
      <div class="gh-sum">
        <button type="button" class="gh-card" data-mode="transit" aria-pressed="false"><span class="t">🚌 대중교통</span><span class="v">…</span><span class="s">찾는 중</span></button>
        <button type="button" class="gh-card" data-mode="car" aria-pressed="false"><span class="t">🚕 승용·택시</span><span class="v">…</span><span class="s">찾는 중</span></button>
        <button type="button" class="gh-card" data-mode="walk" aria-pressed="false"><span class="t">🚶 도보</span><span class="v">…</span><span class="s">찾는 중</span></button>
      </div>
      <section class="gh-detail" aria-live="polite"><p class="hint">지금 위치를 확인하는 중이에요…</p></section>
      <p class="hint gh-quota"></p>
    </div>
    <nav class="gh-bar" aria-label="이동 방법">
      <button type="button" data-mode="transit" aria-pressed="false">대중교통</button>
      <button type="button" data-mode="car" aria-pressed="false">승용·택시</button>
      <button type="button" data-mode="walk" aria-pressed="false">도보</button>
    </nav>`;

  const C = colors();
  for (const el of $$("[data-mode]", panel)) el.style.setProperty("--c", C[el.dataset.mode]);
  const detail = $(".gh-detail", panel);

  // 출발·도착: { lat, lng, name, here(지금 위치), home(집) }
  const st = {
    mode: "",
    from: { here: true, name: "지금 위치" },
    to: { home: true, name: "집" },
    home: null,
    cars: null,
    carPick: 0,
    walk: null,
    transit: null,
    transitErr: "",
    pick: 0,
    straight: 0,
  };
  const car = () => (st.cars ? st.cars[st.carPick] || st.cars[0] : null);

  // 지도
  let L = null;
  let map = null;
  const layers = {};
  try {
    L = await loadLeaflet();
    const Tiles = tileLayerClass(L);
    map = L.map($(".gh-map", panel), { maxZoom: 18, zoomControl: true }).setView([37.2, 127.1], 13);
    new Tiles({ maxZoom: 18, attribution: "브이월드 · MapTiler" }).addTo(map);
    for (const k of ["walk", "car", "transit", "marks"]) layers[k] = L.layerGroup().addTo(map);
    // 길게 누르기(휴대폰) · 오른쪽 클릭(PC) → 출발/도착 고르기
    map.on("contextmenu", (e) => {
      const { lat, lng } = e.latlng;
      const box = document.createElement("div");
      box.className = "gh-pop";
      box.innerHTML = `<b>이 위치를</b><div class="row"><button type="button" class="f">출발</button><button type="button" class="t">도착</button><button type="button" class="s">⭐ 자주</button></div>`;
      const pop = L.popup({ closeButton: false, offset: [0, -4] })
        .setLatLng(e.latlng)
        .setContent(box)
        .openOn(map);
      const where = async () => {
        const pt = { lat, lng, name: "지도에서 고른 곳", addr: "" };
        try {
          const r = await api(`/places/reverse?lat=${lat}&lng=${lng}`);
          const c = (r.candidates || [])[0];
          if (c) pt.name = c.name;
          pt.addr = r.road || r.address || pt.name;
        } catch {
          /* 이름 없이도 괜찮아요 */
        }
        return pt;
      };
      const pick = async (which) => {
        map.closePopup(pop);
        setPoint(which, await where());
      };
      // 자주 가는 곳으로 저장: 이름을 정해서 저장하면 위 버튼으로 바로 길을 찾아요
      const save = async () => {
        map.closePopup(pop);
        const pt = await where();
        const f = document.createElement("form");
        f.className = "gh-pick";
        f.innerHTML = `<p class="hint">${esc(pt.addr || pt.name)}</p>
          <input class="input" name="name" maxlength="30" placeholder="이름 (예: 회사, 처가, 학원)" value="">
          <button type="submit" class="btn primary">자주 가는 곳에 저장</button>`;
        const sh = openSheet({ title: "자주 가는 곳 저장", body: f });
        setTimeout(() => $('[name="name"]', f).focus(), 120);
        f.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const name = $('[name="name"]', f).value.trim() || pt.name;
          const list = savedPlaces();
          if (list.length >= 20) return toast("20곳까지 저장할 수 있어요.");
          list.push({
            name: name.slice(0, 30),
            addr: pt.addr || pt.name,
            lat: Math.round(lat * 1e6) / 1e6,
            lng: Math.round(lng * 1e6) / 1e6,
          });
          try {
            await busy(f.querySelector("button"), () => saveSaved(list));
            closeSheet(sh);
            toast(`'${name}'을(를) 자주 가는 곳에 저장했어요`);
            renderRoute();
          } catch (err) {
            toast(err.message);
          }
        });
      };
      $(".f", box).addEventListener("click", () => pick("from"));
      $(".t", box).addEventListener("click", () => pick("to"));
      $(".s", box).addEventListener("click", save);
    });
  } catch (err) {
    $(".gh-map", panel).innerHTML = `<p class="gh-err" style="padding:12px">${esc(err.message)}</p>`;
  }

  const line = (k, pts, opt = {}) => {
    if (!map || !layers[k]) return;
    layers[k].clearLayers();
    if (!pts || pts.length < 2) return;
    const on = st.mode === k;
    if (on) L.polyline(pts, { color: "#ffffff", weight: 9, opacity: 0.85 }).addTo(layers[k]);
    L.polyline(pts, {
      color: C[k],
      weight: on ? 6 : 3.5,
      opacity: on ? 1 : 0.45,
      dashArray: opt.dash || null,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(layers[k]);
  };
  // 승용차 길: 고르면 도로마다 지금 교통 상황 색으로(정체 빨강, 지체 주황, 서행 노랑, 원활 파랑)
  const drawCar = () => {
    const c = car();
    if (!c || c.error) return line("car", null);
    if (st.mode !== "car" || !c.segs || !c.segs.length) return line("car", c.path);
    layers.car.clearLayers();
    L.polyline(c.path, { color: "#ffffff", weight: 10, opacity: 0.9 }).addTo(layers.car);
    for (const g of c.segs)
      L.polyline(g.p, {
        color: TRAFFIC[g.s] || C.car,
        weight: 6.5,
        opacity: 1,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(layers.car);
  };
  const drawAll = () => {
    if (!map) return;
    line("walk", st.walk && st.walk.path, st.walk && st.walk.estimate ? { dash: "2 9" } : { dash: "1 8" });
    drawCar();
    const t = st.transit && st.transit[st.pick];
    line("transit", t && (t.lane || t.coords));
    if (st.mode && layers[st.mode]) layers[st.mode].eachLayer((l) => l.bringToFront());
  };
  const pin = (ch) =>
    L.divIcon({ className: "", html: `<span class="gh-pin">${ch}</span>`, iconSize: [24, 24], iconAnchor: [12, 20] });
  const drawMarks = () => {
    if (!map) return;
    layers.marks.clearLayers();
    const f = st.from;
    const t = st.to;
    if (f.lat != null) {
      if (f.here)
        L.circleMarker([f.lat, f.lng], {
          radius: 8,
          color: "#ffffff",
          weight: 2.5,
          fillColor: "#2f6fd6",
          fillOpacity: 1,
        })
          .bindTooltip("지금 위치")
          .addTo(layers.marks);
      else
        L.marker([f.lat, f.lng], { icon: pin("🔵") })
          .bindTooltip(`출발: ${f.name}`)
          .addTo(layers.marks);
    }
    if (t.lat != null)
      L.marker([t.lat, t.lng], { icon: pin(t.home ? "🏠" : "📍") })
        .bindTooltip(`도착: ${t.name}`)
        .addTo(layers.marks);
  };
  const fit = () => {
    if (!map) return;
    const f = st.from;
    const t = st.to;
    if (f.lat != null && t.lat != null)
      map.fitBounds(
        L.latLngBounds([
          [f.lat, f.lng],
          [t.lat, t.lng],
        ]),
        { padding: [36, 36], maxZoom: 16 },
      );
    else if (f.lat != null) map.setView([f.lat, f.lng], 15);
  };

  const label = (p, which) =>
    p.here
      ? "📍 지금 위치"
      : p.home
        ? `🏠 집${p.addr ? ` · ${p.addr}` : ""}`
        : `${which === "from" ? "🔵" : "📍"} ${p.name}`;
  const renderRoute = () => {
    $('[data-pick="from"]', panel).textContent = label(st.from, "from");
    $('[data-pick="to"]', panel).textContent = label(st.to, "to");
    const saved = savedPlaces();
    const isTo = (p) => st.to.lat != null && Math.abs(st.to.lat - p.lat) < 1e-5 && Math.abs(st.to.lng - p.lng) < 1e-5;
    $(".gh-chips", panel).innerHTML =
      `<button type="button" class="gh-chip" data-dest="home" aria-pressed="${!!st.to.home}">🏠 집</button>` +
      saved
        .map(
          (p, i) =>
            `<button type="button" class="gh-chip" data-dest="${i}" aria-pressed="${!st.to.home && isTo(p)}">⭐ ${esc(p.name)}</button>`,
        )
        .join("") +
      `<button type="button" class="gh-chip add" data-act="manage">✏️ 자주 가는 곳 관리</button>`;
  };

  const setCard = (k, v, s) => {
    const c = $(`.gh-card[data-mode="${k}"]`, panel);
    $(".v", c).textContent = v;
    $(".s", c).textContent = s;
  };
  const renderCards = () => {
    if (st.transit && st.transit.length) {
      const t = st.transit[0];
      setCard(
        "transit",
        mins(t.total * 60),
        `${won(t.fare)} · ${t.transfers > 0 ? `환승 ${t.transfers}` : "환승 없음"}`,
      );
    } else setCard("transit", "–", st.transitErr ? "경로 없음" : "찾는 중");
    const c = car();
    if (c && !c.error)
      setCard("car", mins(c.duration), `택시 ${won(c.taxi)}${c.toll ? ` · 통행료 ${won(c.toll)}` : ""}`);
    else setCard("car", "–", st.cars ? "경로 없음" : "찾는 중");
    if (st.walk) setCard("walk", mins(st.walk.duration), `${km(st.walk.distance)}${st.walk.estimate ? " (어림)" : ""}`);
    else setCard("walk", "…", "찾는 중");
  };

  const kakaoLink = (by) => {
    const f = st.from;
    const t = st.to;
    if (f.lat == null || t.lat == null) return "#";
    return `https://map.kakao.com/link/by/${by}/${encodeURIComponent(f.here ? "지금 위치" : f.name)},${f.lat},${f.lng}/${encodeURIComponent(t.name)},${t.lat},${t.lng}`;
  };

  const legHtml = (g) =>
    g.kind === "walk"
      ? `<span class="gh-leg">🚶 <i>${g.min}분</i></span>`
      : `<span class="gh-leg ${g.kind}">${{ sub: "🚇", bus: "🚌", train: "🚆", xbus: "🚍", air: "✈️" }[g.kind] || "🚌"} <b>${esc(g.name)}</b> <i>${g.min}분</i></span>`;

  const renderDetail = () => {
    const m = st.mode;
    if (!m) return;
    if (m === "transit") {
      const live = `<a class="gh-go top" href="${kakaoLink("traffic")}" target="_blank" rel="noopener">카카오맵에서 실시간 도착 보기</a>`;
      if (st.transitErr && !(st.transit && st.transit.length)) {
        detail.innerHTML = `<h2>🚌 대중교통</h2>${live}<p class="gh-err">${esc(st.transitErr)}</p>`;
        return;
      }
      if (!st.transit) {
        detail.innerHTML = `<h2>🚌 대중교통</h2>${live}<p class="hint">찾는 중이에요…</p>`;
        return;
      }
      const TF = [
        ["all", "전체", () => true],
        ["sub", "🚇 지하철·전철", (t) => t.kinds.includes("sub")],
        ["bus", "🚌 버스", (t) => t.kinds.includes("bus") && !t.kinds.includes("sub")],
        [
          "train",
          "🚆 기차·고속",
          (t) => t.kinds.includes("train") || t.kinds.includes("xbus") || t.kinds.includes("air"),
        ],
      ];
      const tf = TF.find((x) => x[0] === st.tf) || TF[0];
      const chips = TF.map(([k, label, f]) => {
        const n = st.transit.filter(f).length;
        return n || k === "all"
          ? `<button type="button" data-tf="${k}" aria-pressed="${tf[0] === k}">${label} ${n}</button>`
          : "";
      }).join("");
      detail.innerHTML = `<h2>🚌 대중교통 <small class="hint">${st.transit.length}가지 · 누르면 지도에 보여요</small></h2>${live}
        <div class="gh-tf" role="group" aria-label="교통수단">${chips}</div>
        <ul class="gh-opts">${st.transit
          .map((t, i) => [t, i])
          .filter(([t]) => tf[2](t))
          .map(
            ([t, i]) => `<li><button type="button" class="gh-opt" data-opt="${i}" aria-pressed="${i === st.pick}">
            <span class="top"><b>${mins(t.total * 60)}</b><span>${won(t.fare)} · ${t.transfers > 0 ? `환승 ${t.transfers}번` : "환승 없음"} · 걷기 ${km(t.walk)}</span></span>
            <span class="gh-legs">${t.legs.map(legHtml).join('<i aria-hidden="true">›</i>')}</span>
            ${(() => {
              const f = t.legs.find((g) => g.kind !== "walk");
              return f
                ? `<span class="gh-sub">${esc(f.from)}에서 타요${f.stops ? ` · ${f.stops}정거장` : ""}</span>`
                : "";
            })()}
          </button></li>`,
          )
          .join("")}</ul>`;
      return;
    }
    if (m === "car") {
      const c = car();
      if (!st.cars) {
        detail.innerHTML = '<h2>🚕 승용·택시</h2><p class="hint">찾는 중이에요…</p>';
        return;
      }
      const set =
        st.cars.length > 1
          ? `<div class="gh-carset" role="group" aria-label="경로 고르기">${st.cars
              .map(
                (o, i) =>
                  `<button type="button" data-car="${i}" aria-pressed="${i === st.carPick}" style="--c:${C.car}"><b>${esc(o.label || "")}</b>${
                    o.error
                      ? "<small>경로 없음</small>"
                      : `<span>${mins(o.duration)}</span><small>${km(o.distance)} · ${o.toll ? `통행료 ${won(o.toll)}` : "무료"}</small>`
                  }</button>`,
              )
              .join("")}</div>`
          : "";
      if (!c || c.error) {
        detail.innerHTML = `<h2>🚕 승용·택시</h2>${set}<p class="gh-err">${esc((c && c.error) || "경로를 찾지 못했어요.")}</p><a class="gh-go bottom" href="${kakaoLink("car")}" target="_blank" rel="noopener">카카오맵에서 자동차 길찾기</a>`;
        return;
      }
      detail.innerHTML = `<h2>🚕 승용·택시</h2>${set}
          <dl class="gh-kv"><dt>걸리는 시간</dt><dd>${mins(c.duration)} <small class="hint">지금 교통 상황 기준</small></dd>
          <dt>거리</dt><dd>${km(c.distance)}</dd>
          <dt>통행료</dt><dd>${c.toll ? `${won(c.toll)} <small class="hint">고속도로·유료도로</small>` : '없음 <small class="hint">유료도로를 지나지 않아요</small>'}</dd>
          <dt>택시 요금</dt><dd>약 ${won(c.taxi)}${c.toll ? ` <small class="hint">+ 통행료 = ${won(c.taxi + c.toll)}</small>` : ""}</dd>
          ${c.jam && (c.jam.heavy || c.jam.slow) ? `<dt>막히는 길</dt><dd>${c.jam.heavy ? `정체 ${km(c.jam.heavy)}` : ""}${c.jam.heavy && c.jam.slow ? " · " : ""}${c.jam.slow ? `서행 ${km(c.jam.slow)}` : ""}</dd>` : "<dt>교통</dt><dd>대체로 원활해요</dd>"}</dl>
          <p class="gh-legend">${[
            [1, "정체"],
            [2, "지체"],
            [3, "서행"],
            [4, "원활"],
          ]
            .map(([k, t]) => `<span><i style="background:${TRAFFIC[k] || C.car}"></i>${t}</span>`)
            .join("")}</p>
          <p class="hint">택시 요금은 카카오 기준 예상 금액이에요(심야 할증·호출비 제외, 유료도로를 지나면 통행료는 따로 내요).</p>
          <a class="gh-go bottom" href="${kakaoLink("car")}" target="_blank" rel="noopener">카카오맵 길안내</a>`;
      return;
    }
    const w = st.walk;
    detail.innerHTML = `<h2>🚶 도보</h2>
      ${
        !w
          ? '<p class="hint">찾는 중이에요…</p>'
          : w.estimate
            ? `<dl class="gh-kv"><dt>걸리는 시간</dt><dd>약 ${mins(w.duration)}</dd><dt>거리</dt><dd>약 ${km(w.distance)}</dd></dl>
      <p class="hint">${esc(w.why || "")} 직선거리 ${km(st.straight || 0)}에 실제 길을 감안해 어림한 값이고, 지도의 점선은 방향만 보여 줘요.</p>`
            : `<dl class="gh-kv"><dt>걸리는 시간</dt><dd>${mins(w.duration)}</dd><dt>거리</dt><dd>${km(w.distance)}</dd></dl>
      <p class="hint">인도·횡단보도를 따라가는 실제 걷는 길이에요(TMAP 보행자 경로).</p>`
      }
      <a class="gh-go bottom" href="${kakaoLink("walk")}" target="_blank" rel="noopener">카카오맵 도보 길찾기</a>`;
  };

  const setMode = (m) => {
    st.mode = m;
    for (const el of $$("[data-mode]", panel)) el.setAttribute("aria-pressed", String(el.dataset.mode === m));
    renderDetail();
    drawAll();
  };

  // 고른 대중교통 경로의 실제 노선 모양(정류장 사이 도로)을 받아 와요
  const loadLane = async (i) => {
    const t = st.transit && st.transit[i];
    if (!t || t.lane !== undefined || !t.mapObj) return;
    t.lane = null;
    try {
      const r = await odsay("loadLane", { mapObject: `0:0@${t.mapObj}` });
      const pts = [[st.from.lat, st.from.lng]];
      for (const ln of r.lane || [])
        for (const sec of ln.section || []) for (const g of sec.graphPos || []) pts.push([Number(g.y), Number(g.x)]);
      pts.push([st.to.lat, st.to.lng]);
      if (pts.length > 4) t.lane = pts;
    } catch {
      t.lane = null;
    }
    if (st.pick === i) drawAll();
  };

  const loadTransit = async () => {
    st.transit = null;
    st.transitErr = "";
    try {
      // 버스·지하철 섞은 것, 지하철·전철만, 도시간(기차·고속버스)까지 따로 물어서 합쳐요(한쪽만 나오는 걸 막기)
      const base = { SX: st.from.lng, SY: st.from.lat, EX: st.to.lng, EY: st.to.lat, OPT: 0 };
      const asks = [
        odsay("searchPubTransPathT", base),
        odsay("searchPubTransPathT", { ...base, SearchPathType: 1 }),
        odsay("searchPubTransPathT", { ...base, SearchType: 1 }),
      ];
      const got = await Promise.allSettled(asks);
      const seen = new Set();
      const all = [];
      for (const g of got) {
        if (g.status !== "fulfilled") continue;
        for (const p of g.value.path || []) {
          const o = transitOption(p, st.from, st.to);
          if (!o.sig || seen.has(o.sig)) continue;
          seen.add(o.sig);
          all.push(o);
        }
      }
      if (!all.length) {
        const bad = got.find((g) => g.status === "rejected");
        if (bad) throw bad.reason;
      }
      all.sort((a, b) => a.total - b.total);
      // 종류마다 빠른 것을 먼저 남기고(버스만 가득 차지 않게), 나머지는 시간순
      const pickBy = (k) => all.filter((o) => o.kinds.includes(k)).slice(0, 2);
      const head = [...new Set([...pickBy("train"), ...pickBy("sub"), ...pickBy("xbus"), ...all.slice(0, 3)])];
      st.transit = [...head, ...all.filter((o) => !head.includes(o))].slice(0, 10).sort((a, b) => a.total - b.total);
      if (!st.transit.length) st.transitErr = "대중교통 경로가 없어요.";
      st.pick = 0;
      loadLane(0);
    } catch (err) {
      st.transit = [];
      st.transitErr = err.message;
    }
  };

  let runId = 0;
  const run = async () => {
    const id = ++runId;
    renderRoute();
    if (st.from.here) {
      detail.innerHTML = '<p class="hint">지금 위치를 확인하는 중이에요…</p>';
      const p = await here();
      if (id !== runId) return;
      if (!p) {
        detail.innerHTML =
          '<p class="gh-err">지금 위치를 알 수 없어요. 휴대폰의 위치 권한(브라우저 위치 허용)을 켜 주세요. 또는 출발을 눌러 직접 정해 주세요.</p>';
        return;
      }
      Object.assign(st.from, p);
    }
    if (st.to.here) {
      const p = await here();
      if (id !== runId) return;
      if (!p) return (detail.innerHTML = '<p class="gh-err">지금 위치를 알 수 없어요.</p>');
      Object.assign(st.to, p);
    }
    st.cars = null;
    st.carPick = 0;
    st.walk = null;
    st.transit = null;
    drawMarks();
    fit();
    renderCards();
    if (!st.mode) setMode(store.features && store.features.odsayKey ? "transit" : "car");
    else renderDetail();
    drawAll();
    try {
      const to = st.to.home ? "" : `&to_lat=${st.to.lat}&to_lng=${st.to.lng}`;
      const r = await api(`/gohome?lat=${st.from.lat}&lng=${st.from.lng}${to}`);
      if (id !== runId) return;
      st.home = { ...r.home, home: true, name: "집", addr: r.home.name || r.home.addr };
      if (st.to.home) st.to = { ...st.home };
      if (st.from.home) st.from = { ...st.home };
      st.cars = r.cars && r.cars.length ? r.cars : [r.car];
      st.carPick = Math.max(
        0,
        st.cars.findIndex((c) => !c.error),
      );
      st.walk = r.walk;
      st.straight = r.straight;
      renderRoute();
      drawMarks();
      fit();
      renderCards();
      renderDetail();
      drawAll();
      await loadTransit();
      if (id !== runId) return;
      renderCards();
      renderDetail();
      drawAll();
      showQuota();
    } catch (err) {
      detail.innerHTML = `<p class="gh-err">${esc(err.message)}</p>`;
    }
  };

  // 오늘 무료 사용량(넘으면 그 기능만 멈추고 유료로 넘어가지 않아요)
  const showQuota = async () => {
    try {
      const q = await api("/quota");
      const pick = ["odsay", "navi", "tmap"].map((k) => q.apis[k]).filter(Boolean);
      $(".gh-quota", panel).textContent =
        `오늘 사용: ${pick.map((a) => `${a.name.replace(/\(.*\)/, "")} ${a.used}/${a.limit}`).join(" · ")} — 다 쓰면 그 기능만 내일까지 멈춰요(유료로 넘어가지 않아요).`;
    } catch {
      /* 없어도 괜찮아요 */
    }
  };

  const setPoint = (which, pt) => {
    st[which] = pt;
    run();
  };

  // 장소 찾기 창: 이름·도로명·주소로 찾아요
  const openPicker = (which) => {
    const box = document.createElement("div");
    box.className = "gh-pick";
    const saved = savedPlaces();
    const quick = [
      which === "from"
        ? '<li><button type="button" class="gh-pitem" data-q="here"><b>📍 지금 위치</b><small>휴대폰 위치</small></button></li>'
        : "",
      `<li><button type="button" class="gh-pitem" data-q="home"><b>🏠 집</b><small>${esc((st.home && st.home.addr) || (store.settings && store.settings.home_address) || HOME_DEFAULT)}</small></button></li>`,
      ...saved.map(
        (p, i) =>
          `<li><button type="button" class="gh-pitem" data-q="s${i}"><b>⭐ ${esc(p.name)}</b><small>${esc(p.addr)}</small></button></li>`,
      ),
    ].join("");
    box.innerHTML = `<form><input class="input" name="q" placeholder="건물·장소 이름, 도로명, 주소" autocomplete="off" enterkeyhint="search"><button type="submit" class="btn primary">찾기</button></form>
      <ul class="gh-plist">${quick}</ul>`;
    const sh = openSheet({ title: which === "from" ? "출발 정하기" : "도착 정하기", body: box });
    let results = [];
    const list = $(".gh-plist", box);
    const done = (pt) => {
      closeSheet(sh);
      setPoint(which, pt);
    };
    $("form", box).addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = $('[name="q"]', box).value.trim();
      if (!q) return;
      list.innerHTML = '<li class="hint">찾는 중…</li>';
      try {
        const near = st.from.lat != null ? `&lat=${st.from.lat}&lng=${st.from.lng}` : "";
        results = await api(`/places/search?q=${encodeURIComponent(q)}${near}`);
        list.innerHTML = results.length
          ? results
              .map(
                (p, i) =>
                  `<li><button type="button" class="gh-pitem" data-r="${i}"><b>${esc(p.name)}</b><small>${esc(p.road || p.address)}${p.distance ? ` · ${km(p.distance)}` : ""}${p.category ? ` · ${esc(String(p.category).split(">").pop().trim())}` : ""}</small></button></li>`,
              )
              .join("")
          : '<li class="hint">찾은 곳이 없어요. 다른 이름이나 주소로 찾아 주세요.</li>';
      } catch (err) {
        list.innerHTML = `<li class="gh-err">${esc(err.message)}</li>`;
      }
    });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-q],[data-r]");
      if (!b) return;
      if (b.dataset.r != null) {
        const p = results[Number(b.dataset.r)];
        return done({ lat: p.lat, lng: p.lng, name: p.name, addr: p.road || p.address });
      }
      const q = b.dataset.q;
      if (q === "here") return done({ here: true, name: "지금 위치" });
      if (q === "home") return done(st.home ? { ...st.home } : { home: true, name: "집" });
      const p = saved[Number(q.slice(1))];
      if (p) done({ lat: p.lat, lng: p.lng, name: p.name, addr: p.addr });
    });
    setTimeout(() => $('[name="q"]', box).focus(), 120);
  };

  // 자주 가는 도착지 관리: 이름 + 찾은 장소
  // 자주 가는 곳(즐겨찾기): 더하기·이름 바꾸기·위치 바꾸기·삭제
  const openManage = () => {
    const box = document.createElement("div");
    box.className = "gh-pick";
    let editing = -1; // 고치는 중인 번호(-1이면 새로 더하기, -2면 집)
    const canHome = can("ledger") && can("edit"); // 집 주소는 서버 설정이라 가계부·기록 권한이 있어야 바꿔요
    const homeAddr = () => (st.home && st.home.addr) || (store.settings && store.settings.home_address) || HOME_DEFAULT;
    const draw = () => {
      const saved = savedPlaces();
      const ed = editing >= 0 ? saved[editing] : editing === -2 ? { name: "집" } : null;
      box.innerHTML = `
        <p class="hint">저장한 곳은 위의 ⭐ 버튼으로 바로 길을 찾아요. 지도를 길게 눌러 '⭐ 자주'로도 더할 수 있어요.</p>
        <ul class="gh-plist" style="max-height:none;margin-bottom:6px"><li class="gh-saved${editing === -2 ? " on" : ""}"><div><b>🏠 집</b><small>${esc(homeAddr())}</small></div>${
          canHome ? '<button type="button" class="ed" data-edit="home">주소 바꾸기</button>' : ""
        }</li></ul>
        <ul class="gh-plist" style="max-height:none">${
          saved.length
            ? saved
                .map(
                  (
                    p,
                    i,
                  ) => `<li class="gh-saved${i === editing ? " on" : ""}"><div><b>⭐ ${esc(p.name)}</b><small>${esc(p.addr)}</small></div>
                  <button type="button" class="ed" data-edit="${i}">수정</button><button type="button" data-del="${i}">삭제</button></li>`,
                )
                .join("")
            : '<li class="hint">아직 저장한 곳이 없어요.</li>'
        }</ul>
        <form class="gh-add" style="display:grid;gap:6px">
          <b style="font-size:14px">${editing === -2 ? "🏠 집 주소 바꾸기" : ed ? `'${esc(ed.name)}' 고치기` : "새로 더하기"}</b>
          ${editing === -2 ? '<p class="hint" style="margin:0">새 주소나 아파트 이름으로 찾아서 고르면 집 주소가 바뀌어요. 가족 모두에게 같이 바뀌어요.</p>' : `<input class="input" name="name" maxlength="30" placeholder="이름 (예: 회사, 처가, 학원)" value="${ed ? esc(ed.name) : ""}">`}
          <div style="display:flex;gap:6px"><input class="input" name="q" style="flex:1;min-width:0" placeholder="${editing === -2 ? "도로명 주소, 아파트 이름" : ed ? "위치를 바꾸려면 새 장소·주소로 찾기" : "건물·장소 이름, 도로명, 주소"}"><button type="submit" class="btn primary">찾기</button></div>
          ${ed ? `<div style="display:flex;gap:6px">${editing === -2 ? "" : '<button type="button" class="btn" data-act="rename" style="flex:1">이름만 저장</button>'}<button type="button" class="btn" data-act="cancel-edit" style="flex:1">취소</button></div>` : ""}
        </form>
        <ul class="gh-plist gh-found"></ul>`;
    };
    draw();
    const sh = openSheet({ title: "자주 가는 곳", body: box });
    let results = [];
    const save = async (list, msg) => {
      try {
        await saveSaved(list);
        toast(msg);
        editing = -1;
        draw();
        renderRoute();
      } catch (err) {
        toast(err.message);
      }
    };
    box.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = $('[name="q"]', box).value.trim();
      if (!q) return toast("찾을 장소나 주소를 넣어 주세요.");
      const found = $(".gh-found", box);
      found.innerHTML = '<li class="hint">찾는 중…</li>';
      try {
        results = await api(`/places/search?q=${encodeURIComponent(q)}`);
        found.innerHTML = results.length
          ? results
              .map(
                (p, i) =>
                  `<li><button type="button" class="gh-pitem" data-r="${i}"><b>${esc(p.name)}</b><small>${esc(p.road || p.address)} · 눌러서 ${editing === -2 ? "집으로 정하기" : editing >= 0 ? "이 위치로 바꾸기" : "저장"}</small></button></li>`,
              )
              .join("")
          : '<li class="hint">찾은 곳이 없어요.</li>';
      } catch (err) {
        found.innerHTML = `<li class="gh-err">${esc(err.message)}</li>`;
      }
    });
    box.addEventListener("click", async (e) => {
      const list = savedPlaces();
      const edb = e.target.closest("[data-edit]");
      if (edb) {
        editing = edb.dataset.edit === "home" ? -2 : Number(edb.dataset.edit);
        draw();
        setTimeout(() => ($('[name="name"]', box) || $('[name="q"]', box)).focus(), 50);
        return;
      }
      if (e.target.closest('[data-act="cancel-edit"]')) {
        editing = -1;
        return draw();
      }
      if (e.target.closest('[data-act="rename"]')) {
        const name = $('[name="name"]', box).value.trim();
        if (!name) return toast("이름을 넣어 주세요.");
        list[editing] = { ...list[editing], name: name.slice(0, 30) };
        return save(list, "이름을 바꿨어요");
      }
      const del = e.target.closest("[data-del]");
      if (del) {
        list.splice(Number(del.dataset.del), 1);
        return save(list, "지웠어요");
      }
      const r = e.target.closest("[data-r]");
      if (!r) return;
      const p = results[Number(r.dataset.r)];
      if (editing === -2) {
        // 집 주소: 도로명 주소로 저장 → 서버가 그 주소로 위치를 다시 찾아요
        const addr = (p.road || p.address || p.name).slice(0, 100);
        try {
          await busy(r, async () => {
            store.settings = await api("/settings", send("PUT", { home_address: addr }));
          });
        } catch (err) {
          return toast(err.message);
        }
        st.home = null;
        if (st.to.home) st.to = { home: true, name: "집" };
        if (st.from.home) st.from = { home: true, name: "집" };
        editing = -1;
        draw();
        toast("집 주소를 바꿨어요");
        closeSheet(sh);
        return run();
      }
      const name = ($('[name="name"]', box).value.trim() || p.name).slice(0, 30);
      const item = { name, addr: p.road || p.address || p.name, lat: p.lat, lng: p.lng };
      if (editing >= 0) {
        list[editing] = item;
        return save(list, "고쳤어요");
      }
      if (list.length >= 20) return toast("20곳까지 저장할 수 있어요.");
      list.push(item);
      return save(list, "저장했어요");
    });
    return sh;
  };

  panel.addEventListener("click", (e) => {
    const m = e.target.closest("[data-mode]");
    if (m) return setMode(m.dataset.mode);
    const o = e.target.closest("[data-opt]");
    if (o) {
      st.pick = Number(o.dataset.opt);
      $$("[data-opt]", panel).forEach((b) => b.setAttribute("aria-pressed", String(b === o)));
      loadLane(st.pick);
      drawAll();
      const t = st.transit[st.pick];
      if (map && t) map.fitBounds(L.latLngBounds(t.coords), { padding: [30, 30], maxZoom: 16 });
      return;
    }
    const tfb = e.target.closest("[data-tf]");
    if (tfb) {
      st.tf = tfb.dataset.tf;
      return renderDetail();
    }
    const cb = e.target.closest("[data-car]");
    if (cb) {
      st.carPick = Number(cb.dataset.car);
      renderCards();
      renderDetail();
      drawAll();
      return;
    }
    const pk = e.target.closest("[data-pick]");
    if (pk) return openPicker(pk.dataset.pick);
    const d = e.target.closest("[data-dest]");
    if (d) {
      if (d.dataset.dest === "home") return setPoint("to", st.home ? { ...st.home } : { home: true, name: "집" });
      const p = savedPlaces()[Number(d.dataset.dest)];
      if (p) return setPoint("to", { lat: p.lat, lng: p.lng, name: p.name, addr: p.addr });
      return;
    }
    if (e.target.closest('[data-act="manage"]')) return openManage();
    if (e.target.closest('[data-act="swap"]')) {
      [st.from, st.to] = [st.to, st.from];
      return run();
    }
    if (e.target.closest('[data-act="reload"]')) return run();
  });

  // 탭을 다시 열면 지도 크기를 맞춰요
  new MutationObserver(() => {
    if (!panel.hidden && map) setTimeout(() => map.invalidateSize(), 60);
  }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });

  setTimeout(() => map && map.invalidateSize(), 300);
  run();
}
