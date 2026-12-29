// party.js — 조각 1 (읽기용으로 편 사본. 원본: server/party.js)
// 이 조각의 이름들: MENUS, ROOMS, RADII, CSS, openParty

// 나의 기록장 — 회식 장소 찾기 (party.js)
// 인원 · 메뉴(한식·중식… 또는 삼겹살 같은 세부 메뉴) · 룸 · 지도에 꽂은 핀 → 반경 안 식당을 추천해요.
// 룸·좌석 수는 공개된 자료가 없어 '추정'이에요: 카카오 '룸' 검색 결과와 블로그 후기 언급으로 짐작해요.
import { api, send, esc, won, toast, openSheet, injectStyle, storageGet, storageSet } from "./core.js";
import { loadLeaflet, tileLayerClass } from "./map.js";

const MENUS = ["한식", "중식", "일식", "양식", "고기", "해산물", "술집"];
const ROOMS = [
  ["no", "상관없음"],
  ["want", "있으면 좋음"],
  ["must", "꼭 필요"],
];
const RADII = [500, 1000, 1500, 2000, 3000];
const CSS = `
.pt-item small.bus{display:block}
.pt-item small.bus.good{color:#1f7a4f}
.pt-item small.bus.bad{color:#b3412f}
.pt-item small.bus.hard,.pt-item small.bus.wait{color:var(--ink-3,#888)}
.pt-item small.bus .q{display:block;font-style:italic;opacity:.8}
.pt{display:grid;gap:12px}
.pt-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
.pt-row > span{font-size:13px;font-weight:700;color:var(--ink-2);min-width:34px}
.pt .chip{min-height:36px}
.pt input.pt-n{width:72px;min-height:36px;text-align:center}
.pt input.pt-menu{flex:1;min-width:120px;min-height:36px}
.pt select{width:auto;min-height:36px}
.pt-map{height:260px;border-radius:14px;overflow:hidden;border:1px solid var(--rule);background:var(--paper)}
.pt-pin{font-size:12.5px;color:var(--ink-3)}
.pt-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.pt-item{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;padding:10px 12px;border:1px solid var(--rule);border-radius:14px;background:var(--sheet)}
.pt-item .rk{width:26px;height:26px;border-radius:50%;background:#e8590c;color:#fff;font-weight:700;font-size:13px;display:grid;place-items:center}
.pt-item b{font-size:15px}
.pt-item small{display:block;color:var(--ink-3);font-size:12.5px;line-height:1.5}
.pt-item .why{color:var(--ink-2)}
.pt-item .room{display:inline-block;font-size:11.5px;font-weight:700;padding:1px 7px;border-radius:8px;margin-left:4px;vertical-align:1px}
.pt-item .room.high{background:var(--jade-tint);color:var(--jade)}
.pt-item .room.maybe{background:var(--paper);color:var(--ink-2)}
.pt-acts{grid-column:2;display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.pt-acts a{font-size:13px;min-height:32px;padding:0 10px;border:1px solid var(--rule);border-radius:999px;display:inline-flex;align-items:center;color:var(--ink);text-decoration:none;background:var(--paper)}
.pt-mk{width:24px;height:24px;border-radius:50%;background:#e8590c;color:#fff;font:700 12px/24px sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35)}
`;

export function openParty({ at = null } = {}) {
  injectStyle("pt-css", CSS);
  const saved = storageGet("party", {}) || {};
  const st = {
    n: saved.n || 10,
    menu: saved.menu || "한식",
    room: saved.room || "want",
    bus: !!saved.bus,
    radius: saved.radius || 1000,
    lat: at ? at.lat : (saved.lat ?? 37.2),
    lng: at ? at.lng : (saved.lng ?? 127.07),
    marks: [],
  };
  const box = document.createElement("div");
  box.className = "pt";
  box.innerHTML = `
    <div class="pt-row"><span>인원</span><input class="pt-n" type="number" inputmode="numeric" min="1" max="200" value="${st.n}"> 명</div>
    <div class="pt-row"><span>메뉴</span>${MENUS.map((m) => `<button type="button" class="chip" data-menu="${m}">${m}</button>`).join("")}
      <input class="pt-menu" maxlength="20" placeholder="세부 메뉴 (예: 삼겹살, 양꼬치)"></div>
    <div class="pt-row"><span>룸</span>${ROOMS.map(([k, l]) => `<button type="button" class="chip" data-room="${k}">${l}</button>`).join("")}</div>
    <div class="pt-row"><span>배차</span><button type="button" class="chip" data-bus="0">상관없음</button><button type="button" class="chip" data-bus="1">🚐 식당 픽업 차량 필요</button></div>
    <div class="pt-row"><span>반경</span><select class="pt-r">${RADII.map((r) => `<option value="${r}">${r >= 1000 ? `${r / 1000}km` : `${r}m`}</option>`).join("")}</select>
      <span class="pt-pin"></span></div>
    <div class="pt-map"></div>
    <p class="hint" style="margin:-6px 0 0">지도를 누르면 그 자리에 핀이 꽂혀요. 핀 둘레 반경 안에서 찾아요.</p>
    <button type="button" class="btn primary" data-go>🍻 회식 장소 찾기</button>
    <div class="pt-out"></div>`;
  openSheet({ title: "🍻 회식 장소 찾기", body: box, className: "sheet-wide" });
  const $ = (s) => box.querySelector(s);
  const menuIn = $(".pt-menu");
  if (!MENUS.includes(st.menu)) menuIn.value = st.menu;
  $(".pt-r").value = String(st.radius);
  const paint = () => {
    box
      .querySelectorAll("[data-menu]")
      .forEach((b) => b.setAttribute("aria-pressed", String(!menuIn.value.trim() && b.dataset.menu === st.menu)));
    box
      .querySelectorAll("[data-room]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.room === st.room)));
    box
      .querySelectorAll("[data-bus]")
      .forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.bus === "1") === st.bus)));
    $(".pt-pin").textContent = `핀 ${st.lat.toFixed(4)}, ${st.lng.toFixed(4)}`;
  };
  paint();

  // 지도와 핀
  let L = null;
  let map = null;
  let pin = null;
  let ring = null;
  let marks = null;
  const placePin = () => {
    if (!map) return;
    pin.setLatLng([st.lat, st.lng]);
    ring.setLatLng([st.lat, st.lng]).setRadius(st.radius);
    paint();
  };
  (async () => {
    try {
      L = await loadLeaflet();
      const Tiles = tileLayerClass(L);
      map = L.map($(".pt-map"), { maxZoom: 18 }).setView([st.lat, st.lng], st.radius >= 2000 ? 13 : 14);
      new Tiles({ maxZoom: 18, attribution: "브이월드 · MapTiler" }).addTo(map);
      ring = L.circle([st.lat, st.lng], {
        radius: st.radius,
        color: "#e8590c",
        weight: 1.5,
        fillOpacity: 0.06,
        interactive: false,
      }).addTo(map);
      pin = L.circleMarker([st.lat, st.lng], {
        radius: 9,
        color: "#d6457a",
        weight: 2,
        fillColor: "#d6457a",
        fillOpacity: 0.9,
      }).addTo(map);
      marks = L.layerGroup().addTo(map);
      map.on("click", (e) => {
        st.lat = Number(e.latlng.lat.toFixed(6));
        st.lng = Number(e.latlng.lng.toFixed(6));
        placePin();
      });
      setTimeout(() => map.invalidateSize(), 300);
    } catch (err) {
      $(".pt-map").innerHTML = `<p class="hint" style="padding:10px">${esc(err.message)}</p>`;
    }
  })();

  box.addEventListener("click", async (e) => {
    const m = e.target.closest("[data-menu]");
    if (m) {
      st.menu = m.dataset.menu;
      menuIn.value = "";
      return paint();
    }
    const r = e.target.closest("[data-room]");
    if (r) {
      st.room = r.dataset.room;
      return paint();
    }
    const bz = e.target.closest("[data-bus]");
    if (bz) {
      st.bus = bz.dataset.bus === "1";
      return paint();
    }
    if (e.target.closest("[data-go]")) return search(e.target.closest("[data-go]"));
    const li = e.target.closest("[data-i]");
    if (li && map && !e.target.closest("a")) {
      const p = st.results[Number(li.dataset.i)];
      if (p) map.setView([p.lat, p.lng], 17);
    }
  });
  menuIn.addEventListener("input", paint);
  $(".pt-r").addEventListener("change", () => {
    st.radius = Number($(".pt-r").value);
    placePin();
  });

  const search = async (btn) => {
    st.n = Math.max(1, Math.round(Number($(".pt-n").value) || 10));
    const menu = menuIn.value.trim() || st.menu;
    storageSet("party", { n: st.n, menu, room: st.room, bus: st.bus, radius: st.radius, lat: st.lat, lng: st.lng });
    const out = $(".pt-out");
    out.innerHTML = '<p class="hint">찾는 중… (평점·후기를 모으느라 몇 초 걸려요)</p>';
    btn.disabled = true;
    try {
      const qs = new URLSearchParams({
        lat: st.lat,
        lng: st.lng,
        radius: st.radius,
        menu,
        n: st.n,
        room: st.room,
        bus: st.bus ? "1" : "0",
      });
      const r = await api(`/places/party?${qs}`);
      st.results = r.list || [];
      draw(r);
      loadPickup(r);
    } catch (err) {
      out.innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    } finally {
      btn.disabled = false;
    }
  };
  // 식당 자체 픽업 차량(배차): 블로그 후기에서 따로 찾아 채워요
  const pickupText = (p) =>
    p.pickup == null
      ? p.pickup_err
        ? "🚐 픽업 차량: 확인 못 함"
        : "🚐 픽업 차량 후기 찾는 중…"
      : p.pickup >= 2
        ? `🚐 <b>픽업 차량 있음</b> (후기 ${p.pickup}건)${p.pickup_q ? `<span class="q">“…${esc(p.pickup_q)}…”</span>` : ""}`
        : p.pickup === 1
          ? `🚐 픽업 차량 있을 수도 (후기 1건)${p.pickup_q ? `<span class="q">“…${esc(p.pickup_q)}…”</span>` : ""}`
          : "🚐 픽업 차량 후기 없음";
  const parkText = (p) => {
    if (!p.park) return p.pickup == null && !p.pickup_err ? "🅿️ 주차 후기 찾는 중…" : "🅿️ 주차: 확인 못 함";
    const { ok, ng, q } = p.park;
    const quote = q ? `<span class="q">“…${esc(q)}…”</span>` : "";
    if (ok >= 2 && ok >= ng * 2) return `🅿️ <b>주차 가능</b> (후기 ${ok}건)${quote}`;
    if (ng >= 2 && ng >= ok) return `🅿️ <b>주차 어려움</b> (후기 ${ng}건)${quote}`;
    if (ok || ng) return `🅿️ 주차 ${ok >= ng ? "될 수도" : "어려울 수도"} (가능 ${ok} · 어려움 ${ng})${quote}`;
    return "🅿️ 주차 후기 없음";
  };
  const parkCls = (p) =>
    !p.park
      ? "wait"
      : p.park.ok >= 2 && p.park.ok >= p.park.ng * 2
        ? "good"
        : p.park.ng >= 2 && p.park.ng >= p.park.ok
          ? "bad"
          : "ok";
  const loadPickup = async (r) => {
    const list = st.results;
    if (!list.length) return;
    try {
      const res = await api(
        "/places/pickup",
        send("POST", { list: list.map((p) => ({ id: p.id, name: p.name, address: p.address || p.road })) }),
      );
      const by = new Map((res.list || []).map((x) => [x.id, x]));
      list.forEach((p) => {
        const x = by.get(p.id);
        if (x && x.hits != null) {
          p.pickup = x.hits;
          p.pickup_q = x.sample || "";
          if (x.park_ok != null) p.park = { ok: x.park_ok, ng: x.park_ng || 0, q: x.park_q || "" };
        } else p.pickup_err = true;
      });
    } catch {
      list.forEach((p) => (p.pickup_err = true));
    }
    if (st.results !== list) return;
    if (st.bus) list.sort((a, b) => ((b.pickup || 0) >= 1) - ((a.pickup || 0) >= 1));
    draw(r);
  };
  const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`);
  // 네이버지도: 안드로이드는 앱으로 바로(없으면 웹), 그 외는 웹(아이폰은 앱이 있으면 앱으로 열려요)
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
  const draw = (r) => {
    const out = $(".pt-out");
    if (marks) marks.clearLayers();
    if (!st.results.length) {
      out.innerHTML = `<p class="hint">반경 ${km(r.radius)} 안에서 '${esc(r.menu)}' 식당을 찾지 못했어요. 반경을 넓히거나 메뉴를 바꿔 보세요.</p>`;
      return;
    }
    out.innerHTML = `<p class="hint">${esc(r.menu)} · ${r.people}명 · 룸 ${ROOMS.find((x) => x[0] === r.room)[1]} — ${r.found}곳 중 ${st.results.length}곳을 자세히 봤어요. <b>룸·좌석·픽업 차량·주차는 후기로 짐작한 거라 예약 전 전화로 꼭 확인</b>하세요.</p>
      <ol class="pt-list">${st.results
        .map((p, i) => {
          const cat = String(p.category || "")
            .split(" > ")
            .slice(-1)[0];
          const room =
            p.room_guess === "high"
              ? '<span class="room high">🚪 룸 가능성 높음</span>'
              : p.room_guess === "maybe"
                ? '<span class="room maybe">🚪 룸 있을 수도</span>'
                : "";
          return `<li class="pt-item" data-i="${i}"><span class="rk">${i + 1}</span><div><b>${esc(p.name)}</b>${room}
            <small>${esc(cat)} · ${km(p.distance)}${p.rating != null ? ` · ★${p.rating.toFixed(1)} (${won(p.reviews || 0)})` : ""}</small>
            ${p.blog_party || p.blog_room ? `<small class="why">${[p.blog_party ? `${r.people >= 12 ? "단체" : "회식"} 언급 후기 ${won(p.blog_party)}` : "", p.blog_room ? `'룸' 언급 후기 ${won(p.blog_room)}` : ""].filter(Boolean).join(" · ")}</small>` : ""}
            <small>${esc(p.road || p.address)}</small>
            <small class="bus ${p.pickup == null ? "wait" : p.pickup >= 2 ? "good" : p.pickup === 1 ? "ok" : "hard"}">${pickupText(p)}</small>
            <small class="bus ${parkCls(p)}">${parkText(p)}</small></div>
            <div class="pt-acts">${p.phone ? `<a href="tel:${esc(p.phone.replace(/[^\d+]/g, ""))}">📞 ${esc(p.phone)}</a>` : ""}<a href="${esc(p.url)}" target="_blank" rel="noopener">🗺 카카오맵</a><a href="${esc(naverLink(p))}"${/Android/i.test(navigator.userAgent) ? "" : ' target="_blank" rel="noopener"'}>🟢 네이버지도</a></div></li>`;
        })
        .join("")}</ol>`;
    if (map && L) {
      const pts = [[st.lat, st.lng]];
      st.results.forEach((p, i) => {
        L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: "",
            html: `<div class="pt-mk">${i + 1}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
        })
          .bindTooltip(`${i + 1}. ${esc(p.name)}`)
          .addTo(marks);
        pts.push([p.lat, p.lng]);
      });
      map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 16 });
    }
  };
  if (!at) toast("지도에 핀을 꽂아 위치를 정해 주세요");
}
