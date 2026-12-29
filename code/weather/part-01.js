// weather.js — 조각 1 (읽기용으로 편 사본. 원본: server/weather.js)
// 이 조각의 이름들: SEOUL, WEEK, PLACE_KEY, WX, wx, gradePm10, gradePm25, pad, rnd, nowHourKey, weekday, dayLabel, CSS, mountWeather, cityDetail, cityLabel, PERM_HELP, readSaved, writeSaved, getGps

// 나의 기록장 — 날씨 (weather.js)
// 기본은 휴대폰 위치, 위치 변경으로 도시 이름을 찾아 그 도시의 날씨를 볼 수 있어요.
// 날씨 자료는 Open-Meteo에서 직접 받아요. 좌표는 우리 서버에 저장하지 않아요.
import { esc, injectStyle, api } from "./core.js";

const SEOUL = { lat: 37.5665, lng: 126.978 };
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const PLACE_KEY = "weatherPlace"; // 이 기기에서만 기억하는 '위치 변경' 도시

// WMO 날씨 코드 → [글자, 아이콘]
const WX = {
  0: ["맑음", "☀️"],
  1: ["대체로 맑음", "🌤️"],
  2: ["구름 조금", "⛅"],
  3: ["흐림", "☁️"],
  45: ["안개", "🌫️"],
  48: ["안개", "🌫️"],
  51: ["이슬비", "🌦️"],
  53: ["이슬비", "🌦️"],
  55: ["이슬비", "🌦️"],
  56: ["진눈깨비", "🌨️"],
  57: ["진눈깨비", "🌨️"],
  61: ["비", "🌧️"],
  63: ["비", "🌧️"],
  65: ["폭우", "🌧️"],
  66: ["비·눈", "🌨️"],
  67: ["비·눈", "🌨️"],
  71: ["눈", "❄️"],
  73: ["눈", "❄️"],
  75: ["폭설", "❄️"],
  77: ["싸락눈", "🌨️"],
  80: ["소나기", "🌦️"],
  81: ["소나기", "🌦️"],
  82: ["소나기", "🌦️"],
  85: ["눈보라", "🌨️"],
  86: ["눈보라", "🌨️"],
  95: ["뇌우", "⛈️"],
  96: ["뇌우·우박", "⛈️"],
  99: ["뇌우·우박", "⛈️"],
};
const wx = (c) => WX[c] || ["-", "❔"];

// 한국 환경부 기준 등급
const gradePm10 = (v) =>
  v == null
    ? null
    : v <= 30
      ? ["좋음", "good"]
      : v <= 80
        ? ["보통", "mid"]
        : v <= 150
          ? ["나쁨", "bad"]
          : ["매우나쁨", "worse"];
const gradePm25 = (v) =>
  v == null
    ? null
    : v <= 15
      ? ["좋음", "good"]
      : v <= 35
        ? ["보통", "mid"]
        : v <= 75
          ? ["나쁨", "bad"]
          : ["매우나쁨", "worse"];

const pad = (n) => String(n).padStart(2, "0");
const rnd = (v) => (v == null || Number.isNaN(v) ? "-" : Math.round(v));
// 한국 시간을 UTC 필드로 옮긴 값 (날짜·시각 계산용)
const nowHourKey = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 13) + ":00";
const weekday = (date) => WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()];
const dayLabel = (date, i) =>
  i === 0 ? "오늘" : i === 1 ? "내일" : `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${weekday(date)})`;

const CSS = `
.wx-card{margin-top:24px;padding:14px 14px 12px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet);min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden}
.wx-scroll{max-width:100%;min-width:0;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:thin;contain:inline-size}
@media (max-width:1179px){.sch{grid-template-columns:minmax(0,1fr)}.sch-side{min-width:0}}
.wx-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
.wx-head .side-title{margin:0}
.wx-btns{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.wx-btn{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;min-height:32px;padding:0 10px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.wx-btn.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.wx-search{display:flex;gap:6px;margin:8px 0 4px}
.wx-search input{flex:1;min-width:0;font:inherit;font-size:15px;padding:8px 10px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
.wx-results{list-style:none;margin:6px 0 2px;padding:0;display:grid;gap:4px}
.wx-results button{appearance:none;width:100%;text-align:left;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;cursor:pointer}
.wx-results small{color:var(--ink-3)}
.wx-place{margin:4px 0 8px;font-size:12.5px;color:var(--ink-3);line-height:1.5}
.wx-now{display:flex;align-items:center;gap:12px;padding:6px 2px 4px}
.wx-ico{font-size:42px;line-height:1}
.wx-t{font-size:30px;font-weight:700;line-height:1.1}
.wx-now small{display:block;font-size:13px;color:var(--ink-2)}
.wx-mm{margin-left:auto;font-size:13px;color:var(--ink-2);text-align:right}
.wx-air{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 2px;font-size:12.5px;color:var(--ink-2)}
.wx-g{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;background:var(--paper);border:1px solid var(--rule)}
.wx-g.good{color:var(--jade)}.wx-g.mid{color:var(--sat)}.wx-g.bad{color:var(--gold)}.wx-g.worse{color:var(--sun)}
.wx-sub{margin:12px 0 6px;font-size:14px}
.wx-hours{display:flex;gap:5px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.wx-hours::-webkit-scrollbar{display:none}
.wx-hr{flex:none;width:50px;text-align:center;padding:6px 0;border-radius:10px;border:1px solid var(--rule);background:var(--paper);font-size:11.5px;color:var(--ink-2)}
.wx-hr i{display:block;font-style:normal;font-size:18px;margin:2px 0}
.wx-hr b{display:block;color:var(--ink);font-size:13.5px}
.wx-hr small{color:var(--ink-3)}
.wx-hr.now{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.wx-days{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}
.wx-more{margin-top:10px;border-top:1px solid var(--rule);padding-top:8px}
.wx-more summary{cursor:pointer;font-weight:700;font-size:14px;color:var(--ink);list-style-position:inside;min-height:32px;display:list-item}
.wx-more summary small{font-weight:400;color:var(--ink-3)}
.wx-day{appearance:none;width:100%;display:grid;grid-template-columns:76px repeat(4,1fr);gap:4px;align-items:center;border:1px solid transparent;background:none;border-radius:10px;padding:7px 6px;font:inherit;font-size:13px;color:var(--ink);cursor:pointer;text-align:center}
.wx-day.on{border-color:var(--rule);background:var(--paper)}
.wx-day .wx-dl{text-align:left;font-weight:600;font-size:13px}
.wx-q{display:grid;justify-items:center;line-height:1.25}
.wx-q small{font-size:11px;color:var(--ink-3)}
.wx-q i{font-style:normal;font-size:17px}
.wx-q b{font-weight:600}
.wx-msg{color:var(--ink-3);font-size:13.5px}
.wx-err{color:var(--warn);font-size:13.5px;line-height:1.5}
.wx-perm{margin:6px 0 0;padding:10px 12px;border-radius:10px;background:var(--paper);font-size:12.5px;color:var(--ink-2);line-height:1.6}
.wx-perm b{color:var(--ink)}
`;

export async function mountWeather(box) {
  injectStyle("weather-css", CSS);
  box.classList.add("wx-card");
  box.innerHTML = `
    <div class="wx-head">
      <h2 class="side-title">날씨</h2>
      <div class="wx-btns">
        <button type="button" class="wx-btn" data-act="here">현재위치</button>
        <button type="button" class="wx-btn" data-act="change">위치 변경</button>
        <button type="button" class="wx-btn" data-act="refresh">다시 불러오기</button>
      </div>
    </div>
    <div class="wx-search-box" hidden>
      <form class="wx-search"><input name="q" maxlength="40" placeholder="도시 이름 (예: 부산, 도쿄, Paris)" aria-label="도시 이름"><button type="submit" class="wx-btn">찾기</button></form>
      <ul class="wx-results"></ul>
    </div>
    <p class="wx-place">위치를 확인하는 중이에요…</p>
    <div class="wx-body"><p class="wx-msg">날씨를 불러오는 중이에요.</p></div>
    <p class="hint">날씨 자료: Open-Meteo</p>`;

  const st = { w: null, air: null, place: null, sel: 0, cities: [], moreOpen: false };
  const $$q = (s) => box.querySelector(s);

  const fetchAll = async () => {
    const { lat, lng } = st.place;
    const q = `latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}`;
    $$q(".wx-body").innerHTML = '<p class="wx-msg">날씨를 불러오는 중이에요.</p>';
    try {
      const [w, air] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?${q}&hourly=temperature_2m,precipitation_probability,weather_code` +
            `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=14`,
        ).then((r) => {
          if (!r.ok) throw new Error("날씨 서버 응답이 올바르지 않아요.");
          return r.json();
        }),
        fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=pm10,pm2_5&timezone=Asia%2FSeoul&forecast_days=5`,
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      st.w = w;
      st.air = air;
      st.sel = 0;
      render();
    } catch (err) {
      $$q(".wx-body").innerHTML =
        `<p class="wx-err">날씨를 불러오지 못했어요. 인터넷 연결을 확인하고 '다시 불러오기'를 눌러 주세요.</p>`;
      console.error(err);
    }
  };

  // 위치 정하기: 기억한 도시가 있으면 그 도시, 없으면 휴대폰 위치, 안 되면 서울
  const choosePlace = async ({ useGps = false } = {}) => {
    if (!useGps) {
      const saved = readSaved();
      if (saved) return saved;
    }
    try {
      return await getGps();
    } catch (err) {
      return { ...SEOUL, label: "서울", mode: "fallback", note: err.message };
    }
  };

  const refreshPlace = async (opts) => {
    $$q(".wx-place").textContent = "위치를 확인하는 중이에요…";
    st.place = await choosePlace(opts);
    await fetchAll();
  };

  const render = () => {
    const { w, air, place, sel } = st;
    const placeText =
      place.mode === "city"
        ? `${place.label} 기준이에요. (위치 변경으로 고른 도시)`
        : place.mode === "gps"
          ? `내 위치(${place.name || "지역 확인 중"}) 기준이에요.`
          : `위치를 쓸 수 없어 서울 기준으로 보여요. (${place.note || "위치 권한 꺼짐"}) 위치 허용 방법은 아래를 보세요.`;
    $$q(".wx-place").textContent = placeText;
    // 내 위치의 지역 이름(예: 성남시 정자동)은 한 번만 찾아 둬요.
    if (place.mode === "gps" && !place.name && !place.naming) {
      place.naming = true;
      api(`/places/reverse?lat=${place.lat}&lng=${place.lng}`)
        .then((r) => {
          place.name = [r.region, r.dong].filter(Boolean).join(" ") || "지역 이름 모름";
        })
        .catch(() => (place.name = "지역 이름 모름"))
        .finally(() => st.place === place && st.w && render());
    }
    $$q(".wx-perm") && $$q(".wx-perm").remove();
    if (place.mode === "fallback") {
      $$q(".wx-place").insertAdjacentHTML("afterend", PERM_HELP);
    }

    const dates = w.daily.time;
    const nowKey = nowHourKey();
    const nowIdx = w.hourly.time.indexOf(nowKey);
    const nowTemp = nowIdx >= 0 ? w.hourly.temperature_2m[nowIdx] : null;
    const nowCode = nowIdx >= 0 ? w.hourly.weather_code[nowIdx] : w.daily.weather_code[0];
    const nowPop = nowIdx >= 0 ? w.hourly.precipitation_probability[nowIdx] : null;
    const [nowLabel, nowIco] = wx(nowCode);

    // 지금 시각의 미세먼지
    const airIdx = air && air.hourly ? air.hourly.time.indexOf(nowKey) : -1;
    const pm10 = airIdx >= 0 ? air.hourly.pm10[airIdx] : null;
    const pm25 = airIdx >= 0 ? air.hourly.pm2_5[airIdx] : null;
    const g10 = gradePm10(pm10);
    const g25 = gradePm25(pm25);
    const airHtml =
      g10 || g25
        ? `<div class="wx-air">${g10 ? `<span class="wx-g ${g10[1]}">미세먼지 ${g10[0]} · ${rnd(pm10)}㎍</span>` : ""}${
            g25 ? `<span class="wx-g ${g25[1]}">초미세먼지 ${g25[0]} · ${rnd(pm25)}㎍</span>` : ""
          }</div>`
        : "";

    // 선택한 날의 1시간 단위 칸 (0시~23시)
    const date = dates[sel];
    const start = w.hourly.time.indexOf(`${date}T00:00`);
    const hoursHtml = Array.from({ length: 24 }, (_, h) => {
      const idx = start + h;
      if (start < 0 || idx >= w.hourly.time.length) return "";
      const [, ico] = wx(w.hourly.weather_code[idx]);
      return `<div class="wx-hr${idx === nowIdx ? " now" : ""}"><span>${pad(h)}시</span><i>${ico}</i>
        <b>${rnd(w.hourly.temperature_2m[idx])}°</b><small>☔${rnd(w.hourly.precipitation_probability[idx])}%</small></div>`;
    }).join("");

    // 그날 미세먼지 최대치 (예보 범위 안일 때만)
    let dayAir = "";
    if (air && air.hourly) {
      const s2 = air.hourly.time.indexOf(`${date}T00:00`);
      if (s2 >= 0) {
        const p10 = Math.max(...air.hourly.pm10.slice(s2, s2 + 24));
        const p25 = Math.max(...air.hourly.pm2_5.slice(s2, s2 + 24));
        const a10 = gradePm10(p10);
        const a25 = gradePm25(p25);
        dayAir = `<div class="wx-air"><span class="wx-g ${a10[1]}">미세먼지 최대 ${a10[0]} · ${rnd(p10)}㎍</span><span class="wx-g ${a25[1]}">초미세먼지 최대 ${a25[0]} · ${rnd(p25)}㎍</span></div>`;
      }
    }

    // 2주 예보: 날짜마다 0시·6시·12시·18시 네 칸
    const daysHtml = dates
      .map((d, i) => {
        const base = w.hourly.time.indexOf(`${d}T00:00`);
        const cells = [0, 6, 12, 18]
          .map((h) => {
            const idx = base + h;
            if (base < 0) return '<span class="wx-q"><small>-</small></span>';
            const [, ico] = wx(w.hourly.weather_code[idx]);
            return `<span class="wx-q"><small>${h}시</small><i>${ico}</i><b>${rnd(w.hourly.temperature_2m[idx])}°</b></span>`;
          })
          .join("");
        return `<li><button type="button" class="wx-day${i === sel ? " on" : ""}" data-i="${i}" aria-pressed="${i === sel}">
          <span class="wx-dl">${esc(dayLabel(d, i))}</span>${cells}</button></li>`;
      })
      .join("");

    $$q(".wx-body").innerHTML = `
      <div class="wx-now">
        <span class="wx-ico">${nowIco}</span>
        <div><b class="wx-t">${rnd(nowTemp)}°</b><small>${esc(nowLabel)} · 강수 ${rnd(nowPop)}%</small></div>
        <div class="wx-mm">최고 ${rnd(w.daily.temperature_2m_max[0])}°<br>최저 ${rnd(w.daily.temperature_2m_min[0])}°</div>
      </div>
      ${airHtml}
      <h3 class="wx-sub">${esc(dayLabel(date, sel))} · 1시간마다</h3>
      <div class="wx-scroll"><div class="wx-hours">${hoursHtml}</div></div>
      ${dayAir}
      <details class="wx-more"${st.moreOpen ? " open" : ""}><summary>2주 예보 펼치기 <small>(0시·6시·12시·18시)</small></summary>
        <ul class="wx-days">${daysHtml}</ul></details>`;
    $$q(".wx-more").addEventListener("toggle", (e) => (st.moreOpen = e.target.open));
  };

  // ---------- 버튼 ----------
  box.addEventListener("click", async (e) => {
    const act = e.target.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "here") {
        writeSaved(null);
        box.querySelector(".wx-search-box").hidden = true;
        await refreshPlace({ useGps: true });
      } else if (a === "refresh") {
        await refreshPlace({});
      } else if (a === "change") {
        const sb = box.querySelector(".wx-search-box");
        sb.hidden = !sb.hidden;
        if (!sb.hidden) sb.querySelector("input").focus();
      }
      return;
    }
    const pick = e.target.closest("[data-city]");
    if (pick) {
      const r = st.cities[Number(pick.dataset.city)];
      const place = { lat: r.latitude, lng: r.longitude, label: cityLabel(r), mode: "city" };
      writeSaved(place);
      box.querySelector(".wx-search-box").hidden = true;
      st.place = place;
      await fetchAll();
      return;
    }
    const day = e.target.closest("[data-i]");
    if (day && st.w) {
      st.sel = Number(day.dataset.i);
      render();
    }
  });

  box.querySelector(".wx-search").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = String(new FormData(e.target).get("q") || "").trim();
    const list = box.querySelector(".wx-results");
    if (!q) return;
    list.innerHTML = '<li class="wx-msg">찾는 중이에요…</li>';
    try {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ko&format=json`,
      );
      if (!r.ok) throw new Error("도시 검색 서버 응답이 올바르지 않아요.");
      const data = await r.json();
      st.cities = data.results || [];
      list.innerHTML = st.cities.length
        ? st.cities
            .map(
              (c, i) =>
                `<li><button type="button" data-city="${i}">${esc(c.name)} <small>${esc(cityDetail(c))}</small></button></li>`,
            )
            .join("")
        : '<li class="wx-msg">검색 결과가 없어요. 다른 이름으로 다시 찾아 보세요.</li>';
    } catch (err) {
      list.innerHTML = `<li class="wx-err">${esc(err.message)}</li>`;
    }
  });

  await refreshPlace({});
}

const cityDetail = (c) => [c.admin1, c.country].filter(Boolean).join(", ");
const cityLabel = (c) => (c.admin1 ? `${c.name}(${c.admin1})` : c.name);

const PERM_HELP = `<div class="wx-perm"><b>위치 허용 방법</b><br>
  1. 처음에 '현재위치'를 누르면 "위치 허용" 창이 떠요. <b>허용</b>을 누르세요.<br>
  2. 창이 안 뜨거나 '차단'했다면: 주소창 왼쪽의 <b>자물쇠(또는 ⓘ)</b> 아이콘 → <b>권한/사이트 설정</b> → <b>위치</b> → <b>허용</b>으로 바꾸고 새로고침하세요.<br>
  3. 휴대폰 설정에서도 <b>위치(GPS)</b>가 켜져 있어야 해요.<br>
  4. 그래도 안 되면 '위치 변경'으로 도시 이름을 넣어도 날씨를 볼 수 있어요.</div>`;

// 기기 저장 (실패해도 화면은 그대로 동작)
function readSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(PLACE_KEY) || "null");
    return v && Number.isFinite(v.lat) && Number.isFinite(v.lng) ? v : null;
  } catch {
    return null;
  }
}
function writeSaved(place) {
  try {
    if (place) localStorage.setItem(PLACE_KEY, JSON.stringify(place));
    else localStorage.removeItem(PLACE_KEY);
  } catch {
    /* 저장이 안 되는 브라우저(비공개 창 등)는 그냥 넘어갑니다 */
  }
}

// 휴대폰 위치. 허용하지 않으면 실패로 알려 줍니다.
function getGps() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("이 브라우저는 위치를 지원하지 않아요"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, label: "내 위치", mode: "gps" }),
      (e) => reject(new Error(e && e.code === 1 ? "위치 권한이 꺼져 있어요" : "위치를 가져오지 못했어요")),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60e3 },
    );
  });
}
