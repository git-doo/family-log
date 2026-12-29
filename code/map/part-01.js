// map.js — 조각 1 (읽기용으로 편 사본. 원본: server/map.js)
// 이 조각의 이름들: STAY_STEPS, stayColor, LEAFLET_CSS, LEAFLET_JS, KOREA, leafletJob, loadLeaflet, tileLng, tileLat, inKorea, vworldDown, tileStat, useOsm, cartoUrl, osmUrl, tileSeen, vworldUrl, tileLayerClass, dayNow, addDay, hm, dur, CSS, tmapUrl, routeButtons, FUELS, whoSelect

// 나의 기록장 — 지도 (map.js)
// 달력 탭 맨 아래: 하루치 동선(머문 곳은 진하게) · 방문 장소 열지도 · 날짜 고르기
// 하루는 새벽 4시에 시작해요. 예: 10/22 02:30 의 이동은 10/21 동선에 들어갑니다.
import { $, $$, esc, api, injectStyle, can, fmtMDW, store, storageGet, storageSet, won, toast } from "./core.js";

// 머문 시간 단계별 색 (한 가지 파랑을 옅게→진하게)
const STAY_STEPS = [
  [30, "#8cc8f2", "~30분"],
  [60, "#4a90e2", "~1시간"],
  [180, "#2456b8", "~3시간"],
  [Infinity, "#14286e", "3시간+"],
];
const stayColor = (min) => STAY_STEPS.find(([m]) => min <= m)[1];

const LEAFLET_CSS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
const LEAFLET_JS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
// 대략적인 한국 범위: 이 안이면 브이월드, 밖이면 MapTiler
const KOREA = { south: 33, north: 39.6, west: 124, east: 132 };

let leafletJob = null;
export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletJob) {
    leafletJob = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = LEAFLET_CSS;
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = LEAFLET_JS;
      s.onload = () => resolve(window.L);
      s.onerror = () => {
        leafletJob = null;
        reject(new Error("지도 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
      };
      document.head.appendChild(s);
    });
  }
  return leafletJob;
}

// 타일 번호 → 그 타일 가운데의 위도·경도
const tileLng = (x, z) => (x / 2 ** z) * 360 - 180;
const tileLat = (y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};
const inKorea = (lat, lng) => lat >= KOREA.south && lat <= KOREA.north && lng >= KOREA.west && lng <= KOREA.east;

// 국내 바탕지도: 브이월드를 휴대폰 브라우저가 직접 받아요(키는 등록한 앱 주소에서만 동작).
//   서버가 키를 아직 안 주면 예전처럼 Worker를 거쳐 받아요.
// 브이월드 타일이 실패하면 같은 칸을 MapTiler로 다시 받아요. 한 번 실패하면 그 뒤로는 바로 MapTiler를 써요.
let vworldDown = false;
// 지금 실제로 어느 바탕지도가 보이는지 (설정 문구에 표시)
export const tileStat = { vworld: 0, maptiler: 0, osm: 0, fail: 0, onChange: null };
// 지도 키(브이월드·MapTiler)를 아직 안 넣은 서버는 오픈스트리트맵 무료 지도를 바로 받아요
const useOsm = () => !!(store.features && store.features.osmTiles && !store.features.vworldKey);
// 무료 지도: CARTO(오픈스트리트맵 자료, 앱 화면에서도 막히지 않아요) → 안 되면 오픈스트리트맵 원본
const cartoUrl = (c) =>
  `https://${"abcd"[(c.x + c.y) % 4]}.basemaps.cartocdn.com/rastertiles/voyager/${c.z}/${c.x}/${c.y}${devicePixelRatio > 1.5 ? "@2x" : ""}.png`;
const osmUrl = (c) => `https://tile.openstreetmap.org/${c.z}/${c.x}/${c.y}.png`;
const tileSeen = (src, ok) => {
  if (!ok) tileStat.fail++;
  else if (/openstreetmap|cartocdn/.test(src)) tileStat.osm++;
  else if (/vworld/.test(src)) tileStat.vworld++;
  else tileStat.maptiler++;
  if (tileStat.onChange) tileStat.onChange();
};
const vworldUrl = (c) => {
  const key = store.features && store.features.vworldKey;
  return key
    ? `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(key)}/Base/${c.z}/${c.y}/${c.x}.png`
    : `/api/tiles/vworld/${c.z}/${c.x}/${c.y}`;
};
export function tileLayerClass(L) {
  return L.TileLayer.extend({
    getAttribution() {
      return useOsm()
        ? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자 · © <a href="https://carto.com/attributions">CARTO</a>'
        : this.options.attribution;
    },
    getTileUrl(c) {
      if (useOsm()) return cartoUrl(c);
      const lat = tileLat(c.y + 0.5, c.z);
      const lng = tileLng(c.x + 0.5, c.z);
      return inKorea(lat, lng) && !vworldDown ? vworldUrl(c) : `/api/tiles/maptiler/${c.z}/${c.x}/${c.y}`;
    },
    createTile(coords, done) {
      let swapped = false;
      const tile = L.TileLayer.prototype.createTile.call(this, coords, (err, el) => {
        if (err && !swapped && /cartocdn/.test(el.src)) {
          swapped = true;
          el.src = osmUrl(coords);
          return;
        }
        if (err && !swapped && /vworld/.test(el.src)) {
          swapped = true;
          vworldDown = true;
          el.src = `/api/tiles/maptiler/${coords.z}/${coords.x}/${coords.y}`; // 다시 받으면 done이 한 번 더 불려요
          return;
        }
        tileSeen(el.src, !err);
        done(err, el);
      });
      return tile;
    },
  });
}

// 날짜 도우미 (한국 시간 기준, 새벽 4시 경계)
const dayNow = () => new Date(Date.now() + 9 * 3600e3 - 4 * 3600e3).toISOString().slice(0, 10);
const addDay = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const hm = (unix) => new Date(unix * 1000 + 9 * 3600e3).toISOString().slice(11, 16);
const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ""}` : `${min}분`);

const CSS = `
.map-card{margin-top:24px;padding:14px 14px 12px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet)}
.mc-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap}
.mc-head .side-title{margin:0}
.mc-nav{display:flex;align-items:center;gap:4px}
.mc-nav button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;min-height:32px;padding:0 9px;font:inherit;font-size:14px;cursor:pointer}
.mc-date{font-weight:700;font-size:15px}
.mc-picker{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.mc-info{margin:4px 0 6px;font-size:13px;color:var(--ink-2)}
.mc-loc{width:44px;height:44px;border:0;border-radius:12px;background:#fff;color:#495057;box-shadow:0 1px 5px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.mc-loc svg{width:24px;height:24px}
.mc-loc.on{color:#12b886}
.mc-loc.busy svg{animation:mcLocSpin 1s linear infinite}
@keyframes mcLocSpin{to{transform:rotate(360deg)}}
.mc-view{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.mc-play{display:grid;gap:6px;margin:0 0 8px;padding:8px 10px;border:1px solid var(--rule);border-radius:12px;background:var(--sheet)}
.mc-play .r1{display:flex;align-items:center;gap:8px}
.mc-play .r2{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;font-size:13px;color:var(--ink-2)}
.mc-play .pb{appearance:none;flex:none;width:40px;height:40px;border-radius:50%;border:0;background:#e8590c;color:#fff;font-size:16px;cursor:pointer;display:grid;place-items:center}
.mc-play .pb:disabled{opacity:.4;cursor:default}
.mc-play input[type=range]{flex:1;min-width:0;accent-color:#e8590c}
.mc-play .pt{flex:none;min-width:46px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.mc-play input[type=time]{width:auto;min-height:34px;padding:2px 6px;border-radius:8px;font-size:13px}
.mc-play select{width:auto;min-height:34px;padding:2px 6px;border-radius:8px;font-size:13px}
.mc-play button.sm{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:8px;min-height:34px;padding:0 8px;font:inherit;font-size:13px;cursor:pointer}
.mc-play .pn{flex-basis:100%;font-size:12px;color:var(--ink-3)}
.mc-cur{width:16px;height:16px;border-radius:50%;background:#e8590c;border:3px solid #fff;box-shadow:0 0 0 2px rgba(232,89,12,.35),0 1px 4px rgba(0,0,0,.35)}
.mc-cur-t{position:absolute;left:12px;top:-10px;white-space:nowrap;background:#e8590c;color:#fff;font-size:11.5px;font-weight:700;padding:1px 6px;border-radius:8px;font-variant-numeric:tabular-nums}
.mc-now{position:absolute;transform:translate(-50%,-150%);white-space:nowrap;background:#d6336c;color:#fff;font-size:12px;font-weight:700;padding:2px 7px;border-radius:999px;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.mc-view button{appearance:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink);border-radius:10px;min-height:34px;padding:0 10px;font:inherit;font-size:13px;cursor:pointer}
.mc-map{width:100%;aspect-ratio:1/1;height:auto;border-radius:12px;overflow:hidden;background:var(--paper)}
.mc-map .leaflet-tile-container img.leaflet-tile{mix-blend-mode:plus-lighter} /* 타일 사이 가는 선(틈) 없애기 */
.mc-legend{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 4px;font-size:12px;color:var(--ink-3)}
.mc-legend span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.mc-legend .lg-line::before{background:#2f6fd6;opacity:.6}
.mc-legend .lg-me::before{background:#12b886;border-radius:50%;box-shadow:0 0 0 3px rgba(18,184,134,.2)}
.mc-legend .lg-fam::before{background:#d6336c;border-radius:50%}
.mc-legend .lg-area::before{background:transparent;border:2px dashed #6a4fd1;box-sizing:border-box}
.mc-legend .lg-dot::before{background:var(--c);border-radius:50%;width:10px;height:10px;box-shadow:0 0 0 1.5px #fff}
.mc-legend .lg-stay-t{color:var(--ink-2)}
.mc-legend .lg-stay-t::before{display:none}
.mc-legend .lg-heat::before{background:#d6457a;opacity:.7;border-radius:50%}
.mc-legend .lg-heat.co::before{background:#2b8a3e}
.mc-fuel{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin:0 0 6px;align-items:center}
.mc-fuel::-webkit-scrollbar{display:none}
.mc-fuel .lb{flex:none;font-size:12px;font-weight:700;color:var(--ink-2);margin-right:2px}
.mc-fuel button{appearance:none;flex:none;border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:999px;min-height:30px;padding:0 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.mc-fuel button[aria-pressed="true"]{background:#0b7285;border-color:#0b7285;color:#fff}
.mc-gas{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}
/* 넓은 화면(폴드 펼침 등): 왼쪽 2/3 지도(정사각형), 오른쪽 1/3 주유소 목록 */
@media (min-width:600px){
  .mc-mapwrap{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px;align-items:start}
  .mc-mapwrap .mc-gas{margin:0;align-content:start;overflow-y:auto;max-height:var(--mapH,600px)}
  .mc-mapwrap .mc-gas[hidden]{display:grid}
  .mc-mapwrap .mc-gas:empty::before{content:'⛽ 위에서 기름 종류를 고르면 값싼 주유소가 여기 나와요';font-size:13px;color:var(--ink-3);border:1px dashed var(--rule);border-radius:10px;padding:14px 10px;line-height:1.5}
}
@media (min-width:1180px){.mc-mapwrap{display:block}.mc-mapwrap .mc-gas{max-height:none;margin:6px 0 0}.mc-mapwrap .mc-gas[hidden]{display:none}}
.mc-gas li{display:flex;align-items:center;gap:8px;font-size:13px;border:1px solid var(--rule);border-radius:10px;padding:5px 8px;background:var(--paper);cursor:pointer}
.mc-gas li .rk{flex:none;width:20px;height:20px;border-radius:50%;background:#0b7285;color:#fff;font-weight:800;font-size:11px;display:grid;place-items:center}
.mc-gas li .rk.sm{background:transparent;color:#0b7285;box-shadow:inset 0 0 0 1.5px #0b7285}
.mc-gas li .n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-gas li b.p{font-variant-numeric:tabular-nums}
.mc-pop{display:grid;gap:4px;min-width:150px;font:13px/1.4 var(--font-ui,system-ui)}
.mc-pop b{font-size:14px}
.mc-pop .pr{font-size:16px;font-weight:800;color:#0b7285}
.mc-pop .go{display:flex;gap:6px;margin-top:4px}
.mc-pop .go a{flex:1;text-align:center;text-decoration:none;font-weight:800;color:#fff;border-radius:8px;padding:6px 0;font-size:14px}
.mc-pop .go a.k{background:#e8590c}
.mc-pop .go a.t{background:#2f6fd6}
.mc-stays{margin-top:8px;display:grid;gap:4px;font-size:13.5px}
.mc-stays button{appearance:none;background:none;border:0;border-top:1px solid var(--rule);font:inherit;color:inherit;text-align:left;cursor:pointer;display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;gap:8px;padding:7px 4px;border-radius:6px}
.mc-stays button.on{background:color-mix(in srgb,#e8590c 10%,transparent)}
.mc-stays b{font-weight:600}
.mc-sn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);color:#fff;font:800 11.5px/1 system-ui,sans-serif;font-style:normal;text-shadow:0 0 2px rgba(0,0,0,.5);box-sizing:border-box}
.mc-arw{display:inline-block;color:#e8590c;font-size:15px;line-height:18px;width:18px;text-align:center;text-shadow:0 0 2px #fff,0 0 2px #fff}
.mc-order{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:4px 0 2px;font-size:13.5px;font-weight:600;cursor:pointer}
.mc-order input{width:18px;height:18px;accent-color:#e8590c}
.mc-order small{font-weight:400;color:var(--ink-3);font-size:11.5px}
.mc-err{color:var(--warn);font-size:13.5px}
.mc-map{position:relative;z-index:0;isolation:isolate}
.mc-food{margin-top:12px;border-top:1px solid var(--rule);padding-top:10px}
.mc-food h3{margin:0 0 4px;font-size:15px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.mc-food h3 .sp{flex:1}
.mc-r{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:400;color:var(--ink-2)}
.mc-r input{width:74px;min-height:32px;padding:0 8px;border-radius:999px;font-size:13px;text-align:right}
.mc-sort{display:flex;gap:4px;margin:0 0 6px}
.mc-sort button{appearance:none;flex:1;white-space:nowrap;padding:0 4px;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:30px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.mc-sort button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.mc-fi .n small .bl{color:var(--ink-2);font-weight:600}
.mc-fi .n small .st{color:#e8590c;font-weight:800}
.mc-rerr{font-size:11px;margin:0 0 4px;word-break:break-all}
.mc-fi .n small .rv{color:var(--ink-3);margin-left:2px}
.mc-food h3 button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);border-radius:999px;min-height:32px;padding:0 10px;font:inherit;font-size:12.5px;cursor:pointer}
.mc-food .hint{margin:0 0 6px}
.mc-fcols{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.mc-fcol h4{margin:0 0 4px;font-size:13px;display:flex;align-items:center;gap:6px}
.mc-fcol h4 i{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--c)}
.mc-fcol h4 small{font-weight:400;color:var(--ink-3)}
.mc-flist{list-style:none;margin:0;padding:0;display:grid;gap:6px;align-content:start}
.mc-fi{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 6px;border:1px solid var(--rule);border-radius:12px;padding:7px 8px;background:var(--paper);min-height:68px;cursor:pointer}
.mc-fi .rk{grid-row:1/3;align-self:start;min-width:20px;height:20px;border-radius:10px;background:var(--c);color:#fff;font-size:11.5px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;padding:0 5px}
.mc-fi .n{min-width:0;display:grid}
.mc-fi .n b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-fi .n small{font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-fi{grid-template-columns:auto minmax(0,1fr) auto}
.mc-fi .acts{grid-column:3;grid-row:1/3;align-self:center;display:flex;gap:5px}
.mc-fi a.mi{position:relative;width:30px;height:30px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;font-size:13px;font-weight:900;font-family:Arial,sans-serif;line-height:1;overflow:hidden;background:#fff;border:1px solid var(--rule)}
.mc-fi a.mi img{position:absolute;inset:3px;width:calc(100% - 6px);height:calc(100% - 6px);object-fit:contain;background:#fff;border-radius:5px}
.mc-fi a.mi.nv span{color:#03c75a}.mc-fi a.mi.kk span{color:#c9a800}.mc-fi a.mi.tm span{color:#3d5afe}.mc-fi a.mi.gg span{color:#4285f4}
@media (max-width:380px){.mc-fi .acts{gap:3px}.mc-fi a.mi{width:27px;height:27px}}
.mc-fi.on{border-color:#c2255c;box-shadow:0 0 0 2px #c2255c;background:color-mix(in srgb,#c2255c 8%,var(--paper))}
.mc-fi.on .rk{background:#c2255c}
.mc-pin.on{min-width:28px;height:28px;border-radius:14px;font-size:13px;border-width:3px}
.mc-pin{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;border-radius:10px;padding:0 4px;color:#fff;font:800 11px/1 system-ui,sans-serif;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35)}
.mc-stays-d{margin-top:6px;font-size:13.5px}
.mc-stays-d summary{cursor:pointer;color:var(--ink-2);font-weight:600;padding:4px 0}
@media (max-width:420px){.mc-fcols{gap:6px}.mc-fi{padding:6px}}
`;

// 길찾기 링크: K = 카카오맵, T = TMAP 앱 (안드로이드는 앱이 없으면 플레이스토어)
function tmapUrl(path, q) {
  const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
  return /Android/i.test(navigator.userAgent)
    ? `intent://${path}?${qs}#Intent;scheme=tmap;package=com.skt.tmap.ku;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.skt.tmap.ku")};end`
    : `tmap://${path}?${qs}`;
}
function routeButtons(name, lat, lng) {
  return `<div class="go"><a class="k" href="https://map.kakao.com/link/to/${encodeURIComponent(name)},${lat},${lng}" target="_blank" rel="noopener" aria-label="카카오맵 길찾기">K</a><a class="t" href="${esc(tmapUrl("route", { goalname: name, goalx: lng, goaly: lat }))}" aria-label="TMAP 길찾기">T</a></div>`;
}
const FUELS = [
  ["", "끔"],
  ["gasoline", "휘발유"],
  ["diesel", "경유"],
  ["premium", "고급휘발유"],
  ["kerosene", "등유"],
  ["lpg", "LPG"],
  ["hydrogen", "수소"],
];

// 관리자·부모 권한: 휴대폰을 연결한 가족(아이들) 중 누구의 동선을 볼지
function whoSelect() {
  const others = (store.members || []).filter((m) => m.viewable); // 관리자: 가족 모두, 부모 권한: 아이들
  if (!others.length) return "";
  return `<select class="mc-who" aria-label="누구 동선" style="min-height:34px;padding:4px 8px;border-radius:10px;font-size:13px;width:auto">
    <option value="">${esc(store.me.name || "나")} (나)</option>
    ${others.map((m) => `<option value="${esc(m.id)}">${esc(m.emoji || "")} ${esc(m.name)}</option>`).join("")}
  </select>`;
}