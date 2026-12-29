// map.js — 조각 2 (읽기용으로 편 사본. 원본: server/map.js)
// 이 조각의 이름들: mountMap



// 달력 탭의 지도 카드 칸(box)에 지도를 붙입니다.
export async function mountMap(box) {
  injectStyle("map-css", CSS);
  box.classList.add("map-card");
  box.innerHTML = `
    <div class="mc-head">
      <h2 class="side-title">지도</h2>
      <div class="mc-nav">
        <button type="button" data-d="-1" aria-label="전날">‹</button>
        <button type="button" class="mc-date" data-d="pick"></button>
        <button type="button" data-d="1" aria-label="다음날">›</button>
        <button type="button" data-d="today">오늘</button>
        <input type="date" class="mc-picker" tabindex="-1" aria-hidden="true">
      </div>
      ${whoSelect()}
    </div>
    <p class="mc-info"></p>
    <div class="mc-watch" hidden></div>
    <div class="mc-view"><button type="button" data-view="here">📍 내 위치로</button><button type="button" data-view="route">🧭 그날 동선 전체</button><button type="button" data-view="party">🍻 회식 장소</button></div>
    <div class="mc-play" aria-label="동선 다시 보기">
      <div class="r1"><button type="button" class="pb" data-play aria-label="재생">▶</button><input type="range" class="ps" min="0" max="1000" value="0" aria-label="시각 고르기"><span class="pt">--:--</span></div>
      <div class="r2"><label>시작 <input type="time" class="p-from"></label><label>끝 <input type="time" class="p-to"></label>
        <select class="p-speed" aria-label="재생 속도"><option value="15">빠르게</option><option value="30" selected>보통</option><option value="60">천천히</option></select>
        <button type="button" class="sm" data-pat>📍 시작 시각 위치</button><button type="button" class="sm" data-preset>지우기</button>
        <span class="pn"></span></div>
    </div>
    <div class="mc-fuel" role="group" aria-label="주유소 가격"><span class="lb">⛽ 주유소</span>${FUELS.map(([k, t]) => `<button type="button" data-fuel="${k}" aria-pressed="false">${t}</button>`).join("")}</div>
    <div class="mc-mapwrap"><div class="mc-map" aria-label="지도"></div>
    <ul class="mc-gas" hidden></ul></div>
    <div class="mc-legend"><span class="lg-me">내 위치</span><span class="lg-fam">가족 마지막 위치</span><span class="lg-line">동선</span><span class="lg-stay-t">머문 시간</span>${STAY_STEPS.map(([, c, t]) => `<span class="lg-dot" style="--c:${c}">${t}</span>`).join("")}<span class="lg-heat">방문</span>${store.me.admin ? '<span class="lg-area">근무지 영역</span>' : ""}</div>
    <details class="mc-stays-d"><summary>머문 시간 보기</summary><label class="mc-order"><input type="checkbox" class="mc-order-cb"> 머문 장소 순서대로 보기 <small>(지도에 1→2→3 이동 순서를 그려요)</small></label><div class="mc-stays"></div></details>
    <p class="hint mc-src">지도: 국내 브이월드, 해외 MapTiler</p>
    <section class="mc-food">
      <h3>주변 식당 <span class="sp"></span>
        <label class="mc-r">반경 <input name="food-r" type="number" inputmode="numeric" min="50" max="5000" step="50" list="mc-rlist" aria-label="반경(m)">m</label>
        <datalist id="mc-rlist"><option value="300"><option value="500"><option value="1000"><option value="2000"></datalist>
        <button type="button" data-food="reload">다시 찾기</button></h3>
      <div class="mc-sort" role="group" aria-label="정렬"><button type="button" data-fsort="rating">평점순</button><button type="button" data-fsort="reviews">리뷰순</button><button type="button" data-fsort="blogs">블로그</button><button type="button" data-fsort="rank">추천순</button><button type="button" data-fsort="dist">거리순</button></div>
      <p class="hint">카카오맵 장소 정보 기준으로 고른 순서대로 5곳을 보여 줘요. ★평점·리뷰 수는 카카오맵, '블로그'는 이름+동네로 찾은 블로그 글 수예요. 오른쪽 아이콘(네이버·카카오·TMAP·구글)을 누르면 그 지도 앱에서 식당 정보와 길찾기를 볼 수 있어요.</p>
      <div class="mc-fcols">
        <div class="mc-fcol" data-src="kakao" style="--c:#e8590c"><h4><i></i>추천 5곳 <small class="n"></small></h4><ul class="mc-flist"><li class="hint">위치 확인 중…</li></ul></div>
      </div>
    </section>`;

  const info = $(".mc-info", box);
  const label = $(".mc-date", box);
  // 실제로 받은 바탕지도 표시: 브이월드가 안 되면 알려 줘요
  const srcEl = $(".mc-src", box);
  tileStat.onChange = () => {
    const { vworld, maptiler, osm, fail } = tileStat;
    srcEl.textContent = osm
      ? "지도: 무료 기본 지도(오픈스트리트맵) · 브이월드 키를 넣으면 더 자세한 국내 지도"
      : vworld
        ? `지도: 브이월드 ✓${maptiler ? " (해외·일부 칸 MapTiler)" : ""}`
        : maptiler
          ? `지도: MapTiler (브이월드를 못 받아서 대신 보여 줘요${store.features && store.features.vworldKey ? " — 브이월드 키·등록 주소 확인 필요" : " — 브이월드 키 없음"})`
          : fail
            ? "지도를 받지 못했어요"
            : srcEl.textContent;
  };
  const stays = $(".mc-stays", box);
  const picker = $(".mc-picker", box);
  let day = dayNow();
  let who = ""; // 관리자가 가족 동선을 볼 때
  const whoSel = $(".mc-who", box);
  // 키즈워치가 있는 아이를 고르면 '지금 위치 받기' 줄을 보여 줘요
  const watchEl = $(".mc-watch", box);
  const watchSync = () => {
    watchEl.hidden = true; // 키즈워치 연결 기능은 없앴어요
  };
  if (whoSel)
    whoSel.addEventListener("change", () => {
      who = whoSel.value;
      follow = true; // 사람을 바꾸면 그 사람 지금 위치로 지도를 옮겨요
      watchSync();
      load();
    });

  let L;
  try {
    L = await loadLeaflet();
  } catch (err) {
    $(".mc-map", box).innerHTML = `<p class="mc-err">${esc(err.message)}</p>`;
    return;
  }
  const map = L.map($(".mc-map", box), { attributionControl: true }).setView([37.5665, 126.978], 11);
  const Tiles = tileLayerClass(L);
  new Tiles({ maxZoom: 18, attribution: "브이월드 · MapTiler" }).addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const orderLayer = L.layerGroup().addTo(map); // 머문 장소 순서 (1→2→3)
  let stayList = [];
  const stayMarks = [];
  const hereLayer = L.layerGroup().addTo(map);
  let here = null; // 지금 위치
  let foodAt = null; // 다른 가족을 볼 때: 그 사람 마지막 위치 기준으로 식당을 찾아요 (null이면 내 위치)
  // 근무지 영역(관리자만): 출퇴근을 잡는 영역의 테두리. 테두리 밖 40m까지도 영역 안으로 봐요.
  if (store.me.admin) {
    const areaLayer = L.layerGroup().addTo(map);
    const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    api(`/records?from=${t}&to=${t}`)
      .then((r) => {
        const style = {
          color: "#6a4fd1",
          weight: 2,
          dashArray: "6 5",
          fillColor: "#6a4fd1",
          fillOpacity: 0.06,
          interactive: false,
        };
        for (const a of (r && r.cfg && r.cfg.areas) || []) {
          const tip = `근무지${a.name ? ` · ${a.name}` : ""}`;
          if (a.circle)
            L.circle([a.circle.lat, a.circle.lng], { ...style, radius: a.circle.radius })
              .bindTooltip(tip)
              .addTo(areaLayer);
          else if (Array.isArray(a.pts) && a.pts.length >= 3) L.polygon(a.pts, style).bindTooltip(tip).addTo(areaLayer);
        }
      })
      .catch(() => {});
  }
  let hasRoute = false;
  let follow = false;
  let followMe = false; // 📍 내 위치로를 누르면 내가 움직이는 대로 지도가 따라가요
  // 지도 오른쪽 아래 '내 위치' 버튼: 누르면 지금 위치로 바로 가고, 초록이면 따라가는 중
  let locBtn = null;
  const LocCtl = L.Control.extend({
    options: { position: "bottomright" },
    onAdd() {
      const b = L.DomUtil.create("button", "mc-loc");
      b.type = "button";
      b.title = "내 위치로 바로 가기";
      b.setAttribute("aria-label", "내 위치로 바로 가기");
      b.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.on(b, "click", (e) => {
        L.DomEvent.preventDefault(e);
        const hb = box.querySelector('[data-view="here"]');
        if (hb) hb.click();
      });
      locBtn = b;
      return b;
    },
  });
  new LocCtl().addTo(map);
  const markLoc = (busy) => {
    if (!locBtn) return;
    locBtn.classList.toggle("on", followMe);
    locBtn.classList.toggle("busy", !!busy);
  };
  // 지도는 날짜를 바꿔도 지금 보고 있는 자리·배율을 그대로 둬요. 동선 전체는 버튼으로만.
  let positioned = false;
  let routePts = [];
  const lookAt = (ll, z = 15) => {
    map.setView(ll, z);
    positioned = true;
  };

  // 열지도: 방문 장소 (가족 공용, 권한과 상관없음)
  try {
    const cells = await api("/heat");
    // 크기는 같게, 많이 갈수록 진하게. 개인 = 분홍, 회사 = 초록. 누르면 길찾기(K·T)
    for (const c of cells) {
      const col = "#d6457a";
      const name = c.names[0] || "방문 장소";
      L.circleMarker([c.lat, c.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 1.5,
        fillColor: col,
        fillOpacity: Math.min(0.95, 0.25 + c.count * 0.14),
      })
        .bindTooltip(`${esc(c.names.join(", "))} · ${c.count}번`)
        .bindPopup(
          `<div class="mc-pop"><b>${esc(c.names.join(", ") || name)}</b><span>${c.count}번 방문</span>${routeButtons(name, c.lat, c.lng)}</div>`,
        )
        .addTo(map);
    }
  } catch (err) {
    info.innerHTML = `<span class="mc-err">${esc(err.message)}</span>`;
  }

  // ⛽ 주유소: 지도 가운데 기준 반경(최대 5km) 안에서 값싼 순 1~5번. 지도를 움직이면 다시 찾아요.
  const gasLayer = L.layerGroup().addTo(map);
  const gasList = $(".mc-gas", box);
  let fuel = storageGet("fuel", "");
  const gasPins = [];
  const markFuel = () =>
    $$("[data-fuel]", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fuel === fuel)));
  markFuel();
  let gasTimer = null;
  let gasLast = null; // 마지막으로 받은 반경 5km 결과
  let gasSeq = 0;
  const gasIcon = (n) =>
    L.divIcon({
      className: "",
      html: `<span class="mc-pin" style="background:#0b7285">${n}</span>`,
      iconSize: [24, 20],
      iconAnchor: [12, 10],
    });
  const loadGas = async () => {
    const seq = ++gasSeq;
    gasLayer.clearLayers();
    gasPins.length = 0;
    if (!fuel) {
      gasList.hidden = true;
      gasList.innerHTML = "";
      return;
    }
    const c = map.getCenter();
    const b = map.getBounds();
    gasList.hidden = false;
    // 오피넷은 하루 300번이라 아껴 써요: 한 번에 반경 5km를 받아 두고, 화면이 그 안에 있으면 다시 묻지 않아요
    const inside = (q) =>
      q &&
      q.fuel === fuel &&
      b.getNorthEast &&
      [b.getNorthEast(), b.getSouthWest(), b.getNorthWest(), b.getSouthEast()].every(
        (p) => map.distance([q.lat, q.lng], p) <= q.radius,
      );
    try {
      let r = inside(gasLast) ? gasLast.r : null;
      if (!r) {
        gasList.innerHTML = '<li class="hint">주유소 찾는 중…</li>';
        const lat = Number(c.lat.toFixed(4));
        const lng = Number(c.lng.toFixed(4));
        r = await api(`/places/gas?fuel=${fuel}&lat=${lat}&lng=${lng}&radius=5000`);
        if (seq !== gasSeq) return;
        if (!r.error) gasLast = { fuel, lat, lng, radius: r.radius || 5000, r };
      }
      if (seq !== gasSeq) return;
      if (r.error) {
        gasList.innerHTML = `<li class="hint">${esc(r.error)}</li>`;
        return;
      }
      const label = (FUELS.find((x) => x[0] === fuel) || [])[1];
      const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`);
      // 지금 화면 안에 있는 주유소만: 값싼 순 1~5번은 번호, 나머지는 작은 점. 아래 목록은 10곳까지
      const view = map.getBounds();
      const items = r.items.filter((g) => !view.contains || view.contains([g.lat, g.lng]));
      const popOf = (g, i) =>
        `<div class="mc-pop"><b>${i < 5 ? `${i + 1}. ` : ""}${esc(g.name)}</b>${g.brand ? `<span>${esc(g.brand)}</span>` : ""}${g.price ? `<span class="pr">${label} ${won(g.price)}원</span>` : g.addr ? `<span>${esc(g.addr)}</span>` : ""}${g.dist ? `<span>지도 가운데에서 ${km(g.dist)}</span>` : ""}${routeButtons(g.name, g.lat, g.lng)}</div>`;
      items.forEach((g, i) => {
        // autoPan 끔: 정보를 띄워도 지도 가운데·배율은 그대로
        const mk =
          i < 5
            ? L.marker([g.lat, g.lng], { icon: gasIcon(i + 1), zIndexOffset: 300 - i })
            : L.circleMarker([g.lat, g.lng], {
                radius: 4,
                color: "#ffffff",
                weight: 1,
                fillColor: "#0b7285",
                fillOpacity: 0.85,
              });
        mk.bindPopup(popOf(g, i), { autoPan: false }).addTo(gasLayer);
        gasPins.push(mk);
      });
      const shown = items.slice(0, 10);
      gasList.innerHTML = shown.length
        ? shown
            .map(
              (g, i) =>
                `<li data-gas="${i}"><span class="rk${i < 5 ? "" : " sm"}">${i + 1}</span><span class="n">${esc(g.name)}${g.brand ? ` <small>${esc(g.brand)}</small>` : ""}</span>${g.price ? `<b class="p">${won(g.price)}원</b>` : `<small>${g.dist ? km(g.dist) : ""}</small>`}</li>`,
            )
            .join("") +
          `<li class="hint" style="border:0;background:none;cursor:default;padding:0 2px">${fuel === "hydrogen" ? "수소는 가격 정보가 없어서 가까운 순이에요(카카오맵)." : `${label} 값싼 순 · 지금 화면 안 ${items.length}곳${items.length > 10 ? " 중 10곳" : ""} · 오피넷`}</li>`
        : `<li class="hint">지금 화면 안에 ${label} 주유소가 없어요. 지도를 옮기거나 줄여 보세요.</li>`;
    } catch (err) {
      if (seq === gasSeq) gasList.innerHTML = `<li class="hint">${esc(err.message)}</li>`;
    }
  };
  const gasSoon = () => {
    clearTimeout(gasTimer);
    if (fuel) gasTimer = setTimeout(loadGas, 700);
  };
  map.on("moveend", gasSoon);
  box.addEventListener("click", (e) => {
    const fb = e.target.closest("[data-fuel]");
    if (fb) {
      fuel = fb.dataset.fuel;
      storageSet("fuel", fuel);
      markFuel();
      clearTimeout(gasTimer);
      loadGas();
      return;
    }
    const gi = e.target.closest("[data-gas]");
    if (gi && gasPins[Number(gi.dataset.gas)]) gasPins[Number(gi.dataset.gas)].openPopup(); // 지도는 움직이지 않아요
  });
  if (fuel) setTimeout(loadGas, 1200);

  const nowLayer = L.layerGroup().addTo(map);
  const nameOf = (id) => {
    const m = (store.members || []).find((x) => x.id === id);
    return m ? `${m.emoji || ""} ${m.name}`.trim() : "";
  };
  const agoTxt = (t) => {
    const s = Math.floor(Date.now() / 1000) - t;
    return s < 90
      ? "방금"
      : s < 3600
        ? `${Math.floor(s / 60)}분 전`
        : s < 86400
          ? `${Math.floor(s / 3600)}시간 전`
          : `${Math.floor(s / 86400)}일 전`;
  };
  // ---------- 동선 다시 보기 ----------
  // 그날(또는 시작~끝 시각) 동선을 처음부터 끝까지 움직이며 보여 줘요. 막대를 끌면 그 시각 위치로 가요.
  const playLayer = L.layerGroup().addTo(map);
  const pEl = $(".mc-play", box);
  const pBtn = $("[data-play]", pEl);
  const pSlider = $(".ps", pEl);
  const pTime = $(".pt", pEl);
  const pFrom = $(".p-from", pEl);
  const pTo = $(".p-to", pEl);
  const pNote = $(".pn", pEl);
  let raw = []; // [{ t, lat, lng }] 그날 위치 (시간순)
  let playing = false;
  let raf = 0;
  let curT = 0;
  let trail = null;
  let cur = null;
  const dayStart = () =>
    Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 1000) - 9 * 3600; // 그날 0시(한국)
  const tOf = (v) =>
    /^\d{2}:\d{2}/.test(v || "") ? dayStart() + Number(v.slice(0, 2)) * 3600 + Number(v.slice(3, 5)) * 60 : null;
  // 시작~끝 범위: 칸이 비면 그날 첫 기록 ~ 마지막 기록
  const range = () => {
    if (!raw.length) return null;
    let a = tOf(pFrom.value) ?? raw[0].t;
    let b = tOf(pTo.value) ?? raw[raw.length - 1].t;
    if (b < a) [a, b] = [b, a];
    return { a, b };
  };
  // 그 시각 위치: 앞뒤 기록 사이를 시간 비율로 이어요. 앞뒤 기록이 10분 넘게 떨어져 있으면 '기록 없음' 표시
  const posAt = (t) => {
    if (!raw.length) return null;
    if (t <= raw[0].t) return { lat: raw[0].lat, lng: raw[0].lng, i: 0, gap: raw[0].t - t > 600 ? "before" : "" };
    const n = raw.length;
    if (t >= raw[n - 1].t)
      return { lat: raw[n - 1].lat, lng: raw[n - 1].lng, i: n - 1, gap: t - raw[n - 1].t > 600 ? "after" : "" };
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (raw[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const p = raw[lo];
    const q = raw[hi];
    const f = q.t > p.t ? (t - p.t) / (q.t - p.t) : 0;
    return {
      lat: p.lat + (q.lat - p.lat) * f,
      lng: p.lng + (q.lng - p.lng) * f,
      i: lo,
      gap: q.t - p.t > 600 ? `${hm(p.t)}~${hm(q.t)} 기록 없음` : "",
    };
  };
  const curIcon = (t) =>
    L.divIcon({
      className: "",
      html: `<div class="mc-cur"></div><span class="mc-cur-t">${hm(t)}</span>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
  // t 시각까지 지나온 길(주황)과 지금 위치 점을 그려요
  const drawAt = (t, { pan = false } = {}) => {
    const r = range();
    if (!r) return;
    curT = Math.max(r.a, Math.min(r.b, t));
    const pos = posAt(curT);
    if (!pos) return;
    const path = raw.filter((x) => x.t >= r.a && x.t <= curT).map((x) => [x.lat, x.lng]);
    path.push([pos.lat, pos.lng]);
    if (!trail)
      trail = L.polyline(path, {
        color: "#e8590c",
        weight: 5,
        opacity: 0.85,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(playLayer);
    else trail.setLatLngs(path);
    if (!cur)
      cur = L.marker([pos.lat, pos.lng], { icon: curIcon(curT), zIndexOffset: 1000, interactive: false }).addTo(
        playLayer,
      );
    else {
      cur.setLatLng([pos.lat, pos.lng]);
      cur.setIcon(curIcon(curT));
    }
    pTime.textContent = hm(curT);
    pSlider.value = String(Math.round(((curT - r.a) / Math.max(1, r.b - r.a)) * 1000));
    pNote.textContent =
      pos.gap === "before"
        ? `이 시각엔 아직 기록이 없어요 (첫 기록 ${hm(raw[0].t)})`
        : pos.gap === "after"
          ? `이 시각 뒤로는 기록이 없어요 (마지막 기록 ${hm(raw[raw.length - 1].t)})`
          : pos.gap
            ? `${pos.gap} · 사이는 직선으로 이어서 보여 줘요`
            : "";
    // 점이 화면 밖으로 나가면 따라가요
    if (pan) {
      const b = map.getBounds && map.getBounds();
      if (b && !b.pad(-0.15).contains([pos.lat, pos.lng]))
        map.panTo([pos.lat, pos.lng], { animate: true, duration: 0.4 });
    }
  };
  const stopPlay = () => {
    playing = false;
    cancelAnimationFrame(raf);
    pBtn.textContent = "▶";
    pBtn.setAttribute("aria-label", "재생");
  };
  const clearPlay = () => {
    stopPlay();
    playLayer.clearLayers();
    trail = null;
    cur = null;
    pSlider.value = "0";
    pTime.textContent = "--:--";
    pNote.textContent = "";
  };
  const startPlay = () => {
    const r = range();
    if (!r) return toast("이 날은 동선이 없어요");
    if (r.b - r.a < 60) return toast("시작과 끝 사이에 기록이 거의 없어요");
    // 끝까지 갔으면 처음부터, 아니면 멈춘 곳부터
    if (!cur || curT >= r.b || curT < r.a) {
      playLayer.clearLayers();
      trail = null;
      cur = null;
      curT = r.a;
      const box2 = raw.filter((x) => x.t >= r.a && x.t <= r.b).map((x) => [x.lat, x.lng]);
      if (box2.length) map.fitBounds(L.latLngBounds(box2), { padding: [30, 30], maxZoom: 16 });
    }
    playing = true;
    pBtn.textContent = "⏸";
    pBtn.setAttribute("aria-label", "멈춤");
    const total = Number($(".p-speed", pEl).value) || 30; // 전체를 몇 초 동안 보여 줄지
    const perMs = (r.b - r.a) / (total * 1000); // 1ms에 흐르는 실제 초
    let last = performance.now();
    const step = (now) => {
      if (!playing) return;
      const dt = Math.min(100, now - last);
      last = now;
      drawAt(curT + dt * perMs, { pan: true });
      if (curT >= r.b) return stopPlay();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  pBtn.addEventListener("click", () => (playing ? stopPlay() : startPlay()));
  pSlider.addEventListener("input", () => {
    const r = range();
    if (!r) return;
    stopPlay();
    drawAt(r.a + ((r.b - r.a) * Number(pSlider.value)) / 1000, { pan: true });
  });
  const onRange = () => {
    clearPlay();
    const r = range();
    if (r) pNote.textContent = `${hm(r.a)} ~ ${hm(r.b)} 동선을 ▶로 보여 줘요`;
  };
  pFrom.addEventListener("change", onRange);
  pTo.addEventListener("change", onRange);
  pEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-preset]")) {
      pFrom.value = "";
      pTo.value = "";
      return onRange();
    }
    if (e.target.closest("[data-pat]")) {
      const t = tOf(pFrom.value);
      if (t == null) return toast("시작 칸에 시각을 넣어 주세요 (예: 14:35)");
      if (!raw.length) return toast("이 날은 동선이 없어요");
      stopPlay();
      playLayer.clearLayers();
      trail = null;
      cur = null;
      const pos = posAt(t);
      cur = L.marker([pos.lat, pos.lng], { icon: curIcon(t), zIndexOffset: 1000, interactive: false }).addTo(playLayer);
      map.setView([pos.lat, pos.lng], Math.max(map.getZoom() || 15, 15));
      pTime.textContent = hm(t);
      curT = t;
      const r = range();
      if (r) pSlider.value = String(Math.round(Math.max(0, Math.min(1, (t - r.a) / Math.max(1, r.b - r.a))) * 1000));
      pNote.textContent =
        pos.gap === "before"
          ? `이 시각엔 아직 기록이 없어요 (첫 기록 ${hm(raw[0].t)})`
          : pos.gap === "after"
            ? `마지막 기록 ${hm(raw[raw.length - 1].t)} 위치예요`
            : pos.gap
              ? `${pos.gap} · 앞뒤 기록 사이를 어림한 위치예요`
              : `${hm(t)} 위치예요`;
    }
  });

  // 머문 곳 점: 접어 두면 작은 점(오래 머물수록 진한 파랑), 펼치면 번호가 붙은 점 + 순서 선
  const stayLayer = L.layerGroup().addTo(map);
  const staysD = $(".mc-stays-d", box);
  const drawStays = () => {
    stayLayer.clearLayers();
    stayMarks.length = 0;
    const open = staysD.open;
    stayList.forEach((s, i) => {
      const tip = `${open ? `${i + 1}. ` : ""}${hm(s.start)}~${hm(s.end)} · ${dur(s.minutes)} 머묾`;
      const mk = open
        ? L.marker([s.lat, s.lng], {
            icon: L.divIcon({
              className: "",
              html: `<span class="mc-sn" style="background:${stayColor(s.minutes)}">${i + 1}</span>`,
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
            zIndexOffset: 500 + i,
          })
        : L.circleMarker([s.lat, s.lng], {
            radius: 7,
            color: "#ffffff",
            weight: 2,
            fillColor: stayColor(s.minutes),
            fillOpacity: 0.85,
          });
      mk.bindTooltip(tip).addTo(stayLayer);
      if (can("edit")) mk.on("click", () => stayToPlace(s, i));
      stayMarks.push(mk);
    });
    drawOrder();
  };
  staysD.addEventListener("toggle", drawStays);
  // 머문 곳 점을 누르면: 그 위치·시각으로 장소 기록 (사진을 골라 같이 올릴 수 있어요)
  const pickMedia = () =>
    new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*,video/*";
      inp.multiple = true;
      inp.onchange = () => resolve(Array.from(inp.files || []));
      inp.click();
    });
  const stayToPlace = async (s, i) => {
    const { chooseSheet } = await import("./core.js");
    const ymd = new Date(s.start * 1000 + 9 * 3600e3).toISOString().slice(0, 10);
    const k = await chooseSheet(
      `${staysD.open ? `${i + 1}. ` : ""}${hm(s.start)}~${hm(s.end)} · ${dur(s.minutes)} 머문 곳을 장소 기록으로 남길까요?`,
      [
        { key: "photo", label: "🖼 사진 고르고 장소 등록", primary: true },
        { key: "plain", label: "📍 사진 없이 장소 등록" },
      ],
      { title: "여기 장소 등록" },
    );
    if (!k) return;
    const files = k === "photo" ? await pickMedia() : [];
    if (k === "photo" && !files.length) return;
    const { openPlaceForm } = await import("./places.js");
    openPlaceForm({ files, at: { lat: s.lat, lng: s.lng, date: ymd, time: hm(s.start) } });
  };
  // 머문 장소 순서 선: 1→2→3을 주황 점선으로 잇고 가운데에 화살표 (펼쳤을 때만)
  const orderCb = $(".mc-order-cb", box);
  orderCb.checked = storageGet("stayOrder", "") === "1";
  const drawOrder = () => {
    orderLayer.clearLayers();
    if (!staysD.open || !orderCb.checked || stayList.length < 2) return;
    const ll = stayList.map((s) => [s.lat, s.lng]);
    L.polyline(ll, { color: "#e8590c", weight: 3, opacity: 0.9, dashArray: "6 6", interactive: false }).addTo(
      orderLayer,
    );
    for (let i = 1; i < ll.length; i++) {
      const [a, b] = [ll[i - 1], ll[i]];
      const dy = b[0] - a[0];
      const dx = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
      if (Math.abs(dx) + Math.abs(dy) < 1e-6) continue;
      const deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
      L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], {
        icon: L.divIcon({
          className: "",
          html: `<span class="mc-arw" style="transform:rotate(${deg}deg)">➤</span>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        interactive: false,
        zIndexOffset: 400,
      }).addTo(orderLayer);
    }
  };
  orderCb.addEventListener("change", () => {
    storageSet("stayOrder", orderCb.checked ? "1" : "");
    drawOrder();
    if (orderCb.checked && stayList.length > 1)
      map.fitBounds(L.latLngBounds(stayList.map((s) => [s.lat, s.lng])), { padding: [30, 30], maxZoom: 16 });
  });
  // 머문 시간 한 줄을 누르면 그곳으로 지도를 옮겨 크게
  stays.addEventListener("click", (e) => {
    const b = e.target.closest("[data-stay]");
    if (!b) return;
    const i = Number(b.dataset.stay);
    const s = stayList[i];
    if (!s) return;
    $$("[data-stay]", stays).forEach((x) => x.classList.toggle("on", x === b));
    map.setView([s.lat, s.lng], Math.max(map.getZoom() || 0, 17));
    if (stayMarks[i]) stayMarks[i].openTooltip();
    const mEl = map.getContainer();
    const r = mEl.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) mEl.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  const load = async () => {
    routeLayer.clearLayers();
    orderLayer.clearLayers();
    stayLayer.clearLayers();
    stayList = [];
    nowLayer.clearLayers();
    clearPlay();
    raw = [];
    label.textContent = fmtMDW(day);
    stays.innerHTML = "";
    if (!can("route")) {
      info.textContent = "내 휴대폰을 연결하면 내 동선이 보여요. (⚙ 설정 → 내 휴대폰 연결)";
      return;
    }
    try {
      const d = await api(
        `/track?day=${day}${who ? `&who=${encodeURIComponent(who)}&last=1` : follow ? "&last=1" : ""}`,
      );
      const pts = d.points.map((p) => [p.lat, p.lng]);
      if (pts.length > 1) {
        // 동선: 연한 실선
        L.polyline(pts, { color: "#2f6fd6", weight: 4, opacity: 0.6, lineCap: "round", lineJoin: "round" }).addTo(
          routeLayer,
        );
      }
      // 머문 곳: 시간 순서대로. '머문 시간 보기'를 펼쳤을 때만 번호를 보여요
      stayList = [...d.stays].sort((a, b) => a.start - b.start);
      drawStays();
      hasRoute = pts.length > 0;
      routePts = pts;
      raw = d.points.filter((p) => Number.isFinite(p.t)).sort((a, b) => a.t - b.t);
      pBtn.disabled = raw.length < 2;
      // 다른 가족을 볼 때: 그 사람 마지막 위치에 이름 표시
      const lastPt = d.last
        ? d.last
        : d.points.length
          ? {
              t: d.points[d.points.length - 1].t,
              lat: d.points[d.points.length - 1].lat,
              lng: d.points[d.points.length - 1].lng,
            }
          : null;
      if (who && lastPt) {
        L.marker([lastPt.lat, lastPt.lng], {
          icon: L.divIcon({
            className: "",
            html: `<span class="mc-now">${esc(nameOf(who))}</span>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
          zIndexOffset: 900,
        })
          .bindTooltip(
            `${esc(nameOf(who))} · ${hm(lastPt.t)} (${agoTxt(lastPt.t)})${d.last && d.last.trigger === "watch" ? " · ⌚" : ""}`,
          )
          .addTo(nowLayer);
        L.circleMarker([lastPt.lat, lastPt.lng], {
          radius: 8,
          color: "#ffffff",
          weight: 3,
          fillColor: "#d6336c",
          fillOpacity: 1,
        }).addTo(nowLayer);
      }
      // 사람을 바꿨으면 그 사람 지금 위치로 (나 = 내 휴대폰 현재 위치)
      if (follow) {
        follow = false;
        const cz = map.getZoom();
        const z = typeof cz === "number" ? Math.max(cz, 15) : 15;
        if (!who && here) lookAt([here.lat, here.lng], z);
        else if (lastPt) lookAt([lastPt.lat, lastPt.lng], z);
        else if (who) toast(`${nameOf(who)}: 최근 7일 위치 기록이 없어요.`);
        // 주변 식당도 그 사람 위치 기준으로 (주유소는 지도 가운데 기준이라 저절로 바뀌어요)
        foodAt = who && lastPt ? { lat: lastPt.lat, lng: lastPt.lng, name: nameOf(who) } : null;
        loadFood();
      }
      // 처음 한 번만 자리를 잡아요: 지금 위치 → 없으면 그날 마지막 위치 (배율 15, 동네가 보이는 정도)
      if (!positioned) {
        if (here) lookAt([here.lat, here.lng]);
        else if (pts.length) lookAt(pts[pts.length - 1]);
      }
      info.textContent = `${who ? `${nameOf(who)} · ` : ""}${pts.length ? `${pts.length}개 위치 기록 · 머문 곳 ${d.stays.length}곳` : "이 날은 기록된 위치가 없어요."}${who && lastPt ? ` · 마지막 위치 ${agoTxt(lastPt.t)}` : ""}`;
      $(".mc-stays-d summary", box).textContent = d.stays.length
        ? `머문 시간 보기 (${d.stays.length}곳)`
        : "머문 곳 없음";
      stays.innerHTML = stayList
        .map(
          (s, i) =>
            `<button type="button" data-stay="${i}"><i class="mc-sn" style="background:${stayColor(s.minutes)}">${i + 1}</i><span>${hm(s.start)} ~ ${hm(s.end)}</span><b>${esc(dur(s.minutes))}</b></button>`,
        )
        .join("");
    } catch (err) {
      info.innerHTML = `<span class="mc-err">${esc(err.message)}</span>`;
    }
  };

  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-d]");
    if (!b) return;
    const k = b.dataset.d;
    if (k === "pick") {
      picker.value = day;
      picker.focus();
      picker.click();
      return;
    }
    day = k === "today" ? dayNow() : addDay(day, Number(k));
    load();
  });
  picker.addEventListener("change", () => {
    if (picker.value) {
      day = picker.value;
      load();
    }
  });

  // 지금 위치: 지도 가운데(그날 동선이 없을 때)와 주변 식당 기준
  const foodList = $(".mc-flist", box);
  const findHere = (fresh) =>
    new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: fresh ? 0 : 60000 },
      );
    });
  const showHere = () => {
    hereLayer.clearLayers();
    if (!here) return;
    // 내 지금 위치: 동선(파랑)·가족(분홍)과 헷갈리지 않게 초록 + 연한 테두리
    if (here.acc > 25 && here.acc < 3000)
      L.circle([here.lat, here.lng], {
        radius: here.acc,
        stroke: false,
        fillColor: "#12b886",
        fillOpacity: 0.1,
        interactive: false,
      }).addTo(hereLayer);
    L.circleMarker([here.lat, here.lng], {
      radius: 14,
      stroke: false,
      fillColor: "#12b886",
      fillOpacity: 0.18,
      interactive: false,
    }).addTo(hereLayer);
    L.circleMarker([here.lat, here.lng], {
      radius: 7,
      color: "#ffffff",
      weight: 2.5,
      fillColor: "#12b886",
      fillOpacity: 1,
    })
      .bindTooltip(
        `내 지금 위치${here.at ? ` · ${new Date(here.at).toTimeString().slice(0, 5)}` : ""}${here.acc ? ` · 오차 약 ${Math.round(here.acc)}m` : ""}`,
      )
      .addTo(hereLayer);
    if (!positioned) lookAt([here.lat, here.lng]);
  };
  box.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]");
    if (!v) return;
    // 회식 장소 찾기: 지금 지도 가운데(또는 내 위치)에 핀을 꽂고 열어요
    if (v.dataset.view === "party") {
      const c = map.getCenter ? map.getCenter() : null;
      const at = c ? { lat: c.lat, lng: c.lng } : here;
      return import("./party.js").then((m) => m.openParty({ at })).catch((err) => toast(err.message));
    }
    if (v.dataset.view === "route") {
      if (routePts.length) map.fitBounds(L.latLngBounds(routePts), { padding: [24, 24], maxZoom: 16 });
      else toast("이 날은 동선이 없어요");
      return;
    }
    // 📍 내 위치로: 저장된 값 말고 지금 GPS를 새로 받아요. 누른 뒤로는 움직이면 지도가 따라가요(손으로 지도를 밀면 멈춰요)
    followMe = true;
    markLoc(true);
    if (here) map.setView([here.lat, here.lng], Math.max(map.getZoom(), 16));
    findHere(true).then((h) => {
      markLoc(false);
      here = h || here;
      if (!here) {
        followMe = false;
        markLoc(false);
      }
      if (!here) return toast("위치를 쓸 수 없어요. 앱의 위치 권한을 확인해 주세요.");
      showHere();
      map.setView([here.lat, here.lng], Math.max(map.getZoom(), 16));
    });
  });
  // 주변 식당: 왼쪽 카카오, 오른쪽 TMAP. 반경 원과 번호 점을 지도에 같이 그려요.
  const FOOD_SRC = { kakao: { color: "#e8590c", label: "카카오맵" }, tmap: { color: "#2f6fd6", label: "TMAP" } };
  const foodLayer = L.layerGroup().addTo(map);
  const foodPins = new Map();
  const rSel = $('[name="food-r"]', box);
  let radius = Number(storageGet("foodRadius", 500)) || 500;
  rSel.value = String(radius);
  let sortBy = storageGet("foodSort", "rating");
  const lists = { kakao: [], tmap: [] };
  const markSort = () =>
    $$("[data-fsort]", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fsort === sortBy)));
  markSort();

  // 네이버지도: 안드로이드는 앱으로 바로(없으면 웹), 그 외는 웹
  const naverLink = (p) => {
    const area = String(p.road || p.address || "")
      .split(" ")
      .slice(1, 3)
      .join(" ");
    const q = `${p.name} ${area}`.trim();
    const web = `https://m.map.naver.com/search2/search.naver?query=${encodeURIComponent(q)}`;
    if (!/Android/i.test(navigator.userAgent)) return web;
    return `intent://search?query=${encodeURIComponent(q)}&appname=${encodeURIComponent(location.hostname)}#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  };
  // 식당 오른쪽 작은 아이콘: 네이버·카카오·TMAP·구글 (안드로이드는 앱으로 바로, 없으면 웹/스토어)
  const android = /Android/i.test(navigator.userAgent);
  const tmapLink = (path, q) => {
    const qs = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return android
      ? `intent://${path}?${qs}#Intent;scheme=tmap;package=com.skt.tmap.ku;S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=com.skt.tmap.ku")};end`
      : `tmap://${path}?${qs}`;
  };
  const mapIcons = (f, kid) => {
    const area = String(f.road || f.address || "")
      .split(" ")
      .slice(1, 3)
      .join(" ");
    const q = `${f.name} ${area}`.trim();
    const nt = android ? "" : ' target="_blank" rel="noopener"';
    // 아이콘은 각 서비스 사이트의 아이콘(파비콘)을 불러와 써요. 못 불러오면 글자(N·K·T·G)로 보여요.
    const links = [
      ["nv", "N", "네이버지도", naverLink(f), nt, "map.naver.com"],
      [
        "kk",
        "K",
        "카카오맵",
        kid
          ? `https://place.map.kakao.com/${encodeURIComponent(kid)}`
          : `https://map.kakao.com/link/search/${encodeURIComponent(q)}`,
        ' target="_blank" rel="noopener"',
        "map.kakao.com",
      ],
      ["tm", "T", "TMAP", tmapLink("search", { name: f.name }), "", "www.tmap.co.kr"],
      [
        "gg",
        "G",
        "구글 지도",
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
        ' target="_blank" rel="noopener"',
        "maps.google.com",
      ],
    ];
    return links
      .map(
        ([c, t, label, href, tg, dom]) =>
          `<a class="mi ${c}" href="${esc(href)}"${tg} aria-label="${label}에서 보기" title="${label}"><img src="https://www.google.com/s2/favicons?domain=${dom}&sz=64" alt="" loading="lazy" onerror="this.remove()"><span>${t}</span></a>`,
      )
      .join("");
  };
  const blogTxt = (n) =>
    n == null ? "" : n >= 10000 ? `${(n / 10000).toFixed(1)}만` : n >= 1000 ? `${(n / 1000).toFixed(1)}천` : String(n);
  const kmTxt = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`);
  const loadFood = async () => {
    foodLayer.clearLayers();
    foodPins.clear();
    const cols = $$(".mc-fcol", box);
    const at = foodAt || here;
    const who0 = $(".mc-food h3 .sp", box);
    if (who0) who0.textContent = foodAt ? `· ${foodAt.name} 근처` : "";
    if (!at) {
      for (const c of cols)
        $(".mc-flist", c).innerHTML =
          '<li class="hint">위치를 쓸 수 없어요. 브라우저의 위치 권한을 확인해 주세요.</li>';
      return;
    }
    L.circle([at.lat, at.lng], {
      radius,
      color: "#2f6fd6",
      weight: 1.5,
      opacity: 0.35,
      fillColor: "#2f6fd6",
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(foodLayer);
    if (!positioned) lookAt([at.lat, at.lng]);
    await Promise.all(
      cols.map(async (col) => {
        const src = col.dataset.src;
        const list = $(".mc-flist", col);
        list.innerHTML = '<li class="hint">찾는 중…</li>';
        $("h4 .n", col).textContent = "";
        try {
          lists[src] = (await api(`/places/food?lat=${at.lat}&lng=${at.lng}&radius=${radius}&src=${src}`)).map(
            (f, i) => ({ ...f, rank: i }),
          );
          drawCol(col);
        } catch (err) {
          list.innerHTML = `<li class="mc-err">${esc(err.message)}</li>`;
        }
      }),
    );
  };
  // 고른 식당: 목록 칸과 지도 번호를 같은 색(자홍)으로 강조해요. 다시 누르면 해제.
  const PICK = "#c2255c";
  let picked = "";
  const pinIcon = (n, on) =>
    L.divIcon({
      className: "",
      html: `<span class="mc-pin${on ? " on" : ""}" style="background:${on ? PICK : FOOD_SRC.kakao.color}">${n}</span>`,
      iconSize: on ? [32, 28] : [24, 20],
      iconAnchor: on ? [16, 14] : [12, 10],
    });
  const pickFood = (key, { pan = false, scrollList = false } = {}) => {
    const next = picked === key ? "" : key;
    for (const [k, mk] of foodPins) {
      const on = k === next;
      const num = Number(k.split("-")[1]) + 1;
      mk.setIcon(pinIcon(num, on));
      mk.setZIndexOffset(on ? 1000 : 200 - num);
    }
    $$(".mc-fi", box).forEach((x) => x.classList.toggle("on", x.dataset.pin === next));
    picked = next;
    if (!next) return;
    const mk = foodPins.get(next);
    if (pan && mk) map.setView(mk.getLatLng(), Math.max(map.getZoom(), 17));
    if (mk) mk.openTooltip();
    const li = $(`.mc-fi[data-pin="${next}"]`, box);
    if (scrollList && li) li.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  // 한 칸(카카오 또는 TMAP)을 지금 정렬로 다시 그려요. 번호와 지도 점도 그 순서로.
  const drawCol = (col) => {
    const src = col.dataset.src;
    const list = $(".mc-flist", col);
    const items = lists[src].slice();
    // 평점순: 리뷰가 3개 미만이면 뒤로(별점 하나로 5.0이 되는 것 막기)
    const rs = (f) => (f.rating == null ? -1 : (f.reviews || 0) < 3 ? f.rating - 5 : f.rating);
    if (sortBy === "rating")
      items.sort((a, b) => rs(b) - rs(a) || (b.reviews || 0) - (a.reviews || 0) || a.rank - b.rank);
    else if (sortBy === "reviews") items.sort((a, b) => (b.reviews ?? -1) - (a.reviews ?? -1) || a.rank - b.rank);
    else if (sortBy === "blogs") items.sort((a, b) => (b.blogs ?? -1) - (a.blogs ?? -1) || a.rank - b.rank);
    else if (sortBy === "dist") items.sort((a, b) => a.distance - b.distance);
    else items.sort((a, b) => a.rank - b.rank);
    $("h4 .n", col).textContent = items.length ? `(반경 안 ${items.length}곳 중)` : "";
    items.splice(5);
    const bad = items.find((f) => f.rating_err);
    const noteEl =
      $(".mc-rerr", col) ||
      col.insertBefore(Object.assign(document.createElement("p"), { className: "hint mc-rerr" }), $(".mc-flist", col));
    noteEl.hidden = !(bad && !items.some((f) => f.rating != null));
    noteEl.textContent = bad ? `카카오 평점을 받지 못했어요 (${bad.rating_err})` : "";
    for (const [k, mk] of foodPins)
      if (k.startsWith(`${src}-`)) {
        foodLayer.removeLayer(mk);
        foodPins.delete(k);
      }
    list.innerHTML = items.length
      ? items
          .map((f, i) => {
            const cat =
              String(f.category || "")
                .split(">")
                .map((x) => x.trim())
                .filter(Boolean)
                .slice(-1)[0] || "음식점";
            const star =
              f.rating != null
                ? `<span class="st">★${f.rating.toFixed(1)}</span><span class="rv">(${won(f.reviews || 0)})</span>`
                : "";
            return `<li class="mc-fi" data-pin="${src}-${i}"><span class="rk">${i + 1}</span><span class="n"><b>${esc(f.name)}</b><small>${star}${star ? " · " : ""}${kmTxt(f.distance)}${f.blogs != null ? ` · <span class="bl">블로그 ${blogTxt(f.blogs)}</span>` : ""}</small><small>${esc(cat)}</small></span>
              <span class="acts">${mapIcons(f, src === "kakao" ? f.id : f.kakao_id)}</span></li>`;
          })
          .join("")
      : `<li class="hint">반경 ${kmTxt(radius)} 안에서 찾지 못했어요.</li>`;
    items.forEach((f, i) => {
      const key = `${src}-${i}`;
      const mk = L.marker([f.lat, f.lng], { icon: pinIcon(i + 1, false), zIndexOffset: 200 - i })
        .bindTooltip(
          `${i + 1}. ${esc(f.name)}${f.rating != null ? ` · ★${f.rating.toFixed(1)} (${f.reviews || 0})` : ""} · ${kmTxt(f.distance)}`,
        )
        .on("click", () => pickFood(key, { scrollList: true }))
        .addTo(foodLayer);
      foodPins.set(key, mk);
    });
    picked = "";
  };
  rSel.addEventListener("change", () => {
    const v = Math.round(Number(rSel.value));
    if (!(v >= 50 && v <= 5000)) {
      rSel.value = String(radius);
      return;
    }
    radius = v;
    storageSet("foodRadius", radius);
    loadFood();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fsort]");
    if (!b) return;
    sortBy = b.dataset.fsort;
    storageSet("foodSort", sortBy);
    markSort();
    $$(".mc-fcol", box).forEach(drawCol);
  });
  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-food="reload"]')) {
      if (!foodAt) {
        here = (await findHere()) || here;
        showHere();
      }
      loadFood();
      return;
    }
    // 목록을 누르면 지도에서 그 집을 보여 줘요(버튼은 그대로 동작)
    const li = e.target.closest(".mc-fi");
    if (!li || e.target.closest("a")) return;
    pickFood(li.dataset.pin, { pan: true });
  });

  here = await findHere();
  if (here) lookAt([here.lat, here.lng]);
  await load();
  showHere();
  // 실시간: 지도를 보고 있는 동안 내 초록 점은 GPS가 바뀔 때마다 바로 옮기고,
  // 오늘 동선·가족 마지막 위치는 1분마다 서버에서 새로 받아요. 지도를 닫거나 화면이 꺼지면 멈춰요.
  let watchId = null;
  const alive = () => document.body.contains(map.getContainer());
  const startWatch = () => {
    if (watchId != null || !navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(
      (p) => {
        if (!alive()) return stopWatch();
        here = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
        showHere();
        if (followMe) map.panTo([here.lat, here.lng], { animate: true });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
  };
  const stopWatch = () => {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  };
  map.on("dragstart", () => {
    followMe = false;
    markLoc(false);
  });
  const onVis = () => {
    if (!alive()) {
      stopWatch();
      document.removeEventListener("visibilitychange", onVis);
      return;
    }
    if (document.hidden) stopWatch();
    else {
      startWatch();
      if (day === dayNow() && !playing) load();
    }
  };
  document.addEventListener("visibilitychange", onVis);
  startWatch();
  const tick = setInterval(() => {
    if (!alive()) {
      clearInterval(tick);
      stopWatch();
      return;
    }
    if (document.hidden || playing || day !== dayNow()) return;
    if (box.querySelector("[data-stay].on") || box.querySelector(".mc-stays-d[open]")) return; // 머문 곳을 보고 있을 땐 그대로
    load();
  }, 60000);
  loadFood();
  setTimeout(() => map.invalidateSize(), 300);
  // 폴드를 접고 펼치면 정사각형 크기가 바뀌어서 지도를 다시 맞춰요
  try {
    new ResizeObserver(() => {
      map.invalidateSize();
      const w = map.getContainer().parentElement;
      if (w) w.style.setProperty("--mapH", `${map.getContainer().offsetHeight}px`);
    }).observe(map.getContainer());
  } catch {}
}
