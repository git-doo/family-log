// tripplan.js — 조각 1 (읽기용으로 편 사본. 원본: server/tripplan.js)
// 이 조각의 이름들: pad, hm, DAYS, dLabel, dayList, toMin, up30, up10, KINDS, STAY_RE, km, travel, travelText, posOf, planOpts, familyCount, staysOf, stayFor, POOL, pool, limitAll, score, variantDefs, buildDay, titleOf, memoOf, placeOf, naverHref, mapButtons, stars, CSS, openPlanner, makeVariants, variantStats, showVariants, openAlts, openManual, dtSplit, addDay, openRecord

// 여행일정 — 계획 추천 (tripplan.js)
// 출발·도착 시각과 숙소만 넣으면: 근처 실제 장소(국내 카카오, 해외 오픈스트리트맵)로
// 테마가 다른 계획 3~5개를 만들어 보여 주고, 고른 계획을 일정표에 넣어요.
// 넣은 뒤에는 장소마다 '변경'으로 다른 후보를 고르거나 지울 수 있고, 직접 시간대별로 장소를 넣을 수도 있어요.
import { $, $$, esc, api, send, toast, openSheet, closeSheet, busy, store } from "./core.js";

const pad = (n) => String(n).padStart(2, "0");
const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const dLabel = (s) =>
  `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}(${DAYS[new Date(`${s}T00:00:00Z`).getUTCDay()]})`;
const dayList = (a, b) => {
  const out = [];
  for (let d = new Date(`${a}T00:00:00Z`); d <= new Date(`${b}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1))
    out.push(d.toISOString().slice(0, 10));
  return out;
};
const toMin = (t, def) => (/^\d\d:\d\d$/.test(t || "") ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : def);
const up30 = (m) => Math.ceil(m / 30) * 30;
const up10 = (m) => Math.ceil(m / 10) * 10;

export const KINDS = {
  sight: { label: "명소", icon: "🏞️" },
  history: { label: "유적지", icon: "🏯" },
  culture: { label: "박물관·미술관", icon: "🖼️" },
  play: { label: "놀이·체험", icon: "🎢" },
  nature: { label: "자연·공원", icon: "🌳" },
  shop: { label: "쇼핑·시장", icon: "🛍️" },
  food: { label: "식당", icon: "🍽️" },
  cafe: { label: "카페", icon: "☕" },
};
const STAY_RE = /숙소|호텔|리조트|펜션|민박|게스트|에어비앤비|airbnb|hotel|resort|체크인|콘도|스테이/i;

// ---------- 거리·이동시간 ----------
export function km(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371,
    dLat = ((b.lat - a.lat) * Math.PI) / 180,
    dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// 대략적인 이동시간: 1.2km 안은 걸어서, 그보다 멀면 차로 (도로는 직선의 1.3배, 평균 28km/h + 주차 5분)
export function travel(a, b) {
  const d = km(a, b);
  if (d == null) return null;
  const road = d * 1.3;
  if (road < 1.2) return { min: Math.max(3, Math.round((road / 4.5) * 60)), mode: "walk", km: road };
  return { min: Math.round((road / 28) * 60 + 5), mode: "car", km: road };
}
export const travelText = (t) => (t ? `${t.mode === "walk" ? "🚶" : "🚗"} ${t.min}분` : "");

const posOf = (it) =>
  it && it.place_info && it.place_info.lat != null ? { lat: it.place_info.lat, lng: it.place_info.lng } : null;

// ---------- 계획 기본값 ----------
export function planOpts(p) {
  let o = {};
  try {
    o = typeof p.opts === "string" ? JSON.parse(p.opts || "{}") : p.opts || {};
  } catch {}
  return o;
}
function familyCount() {
  const now = new Date();
  let adults = 0,
    kids = 0;
  for (const m of store.members || []) {
    const b = m.birth ? new Date(m.birth) : null;
    const age = b && !isNaN(b) ? (now - b) / 31557600000 : 30;
    if (age < 19) kids++;
    else adults++;
  }
  return { adults: adults || 2, kids };
}
// 숙소: 직접 넣은 숙소(opts.stays) + 일정에 '호텔·숙소·체크인'으로 넣고 장소를 고른 것
export function staysOf(p) {
  const o = planOpts(p);
  const list = (o.stays || []).map((s) => ({ ...s, src: "opts" }));
  for (const it of p.items || []) {
    const pos = posOf(it);
    if (pos && STAY_RE.test(`${it.title} ${it.place} ${(it.place_info && it.place_info.category) || ""}`) && !it.kind)
      list.push({
        name: (it.place_info && it.place_info.name) || it.place,
        lat: pos.lat,
        lng: pos.lng,
        from: it.date,
        to: it.date,
        src: "item",
      });
  }
  return list;
}
// 그 날 머무는 숙소 (마지막 날은 전날 숙소)
export function stayFor(p, date) {
  const st = staysOf(p);
  if (!st.length) return null;
  const hit = st.find((s) => s.from <= date && date <= s.to);
  if (hit) return hit;
  const before = st.filter((s) => s.from <= date).sort((a, b) => (a.to < b.to ? 1 : -1))[0];
  return before || st.sort((a, b) => (a.from < b.from ? -1 : 1))[0];
}

// ---------- 장소 후보 ----------
const POOL = new Map();
async function pool(kind, at, kids, r) {
  const key = `${kind}|${at.lat.toFixed(3)},${at.lng.toFixed(3)}|${kids ? 1 : 0}|${r || ""}`;
  if (!POOL.has(key))
    POOL.set(
      key,
      api(`/trip/pool?kind=${kind}&lat=${at.lat}&lng=${at.lng}&kids=${kids}${r ? `&r=${r}` : ""}`)
        .then((x) => x.list || [])
        .catch((e) => {
          POOL.delete(key);
          throw e;
        }),
    );
  return POOL.get(key);
}
async function limitAll(tasks, n = 4) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < tasks.length) {
        const k = i++;
        out[k] = await tasks[k]().catch(() => []);
      }
    }),
  );
  return out;
}
const score = (c, from, used, others) => {
  const t = travel(from, c);
  let s = Number(c.score) || 0;
  if (t) s -= t.min / 12; // 가까울수록
  if (others && others.has(c.id)) s -= 0.9; // 다른 계획과 겹치지 않게
  if (used.has(c.id) || used.has(c.name)) s -= 99;
  return s;
};

// ---------- 계획 종류 ----------
function variantDefs(kids) {
  const list = [
    {
      key: "best",
      title: "⚖️ 골고루 베스트",
      tags: ["명소", "박물관", "자연", "맛집"],
      acts: ["sight", "culture", "nature", "history"],
      cafe: 1,
    },
    kids
      ? {
          key: "kids",
          title: "🎢 아이랑 신나게",
          tags: ["놀이·체험", "공원", "키즈 맛집"],
          acts: ["play", "nature", "play", "sight"],
          cafe: 1,
        }
      : {
          key: "shop",
          title: "🛍️ 쇼핑·시장 나들이",
          tags: ["시장", "쇼핑", "명소"],
          acts: ["shop", "sight", "shop", "culture"],
          cafe: 1,
        },
    {
      key: "history",
      title: "🏯 역사·문화 탐방",
      tags: ["유적지", "박물관", "명소"],
      acts: ["history", "culture", "sight"],
      cafe: 1,
    },
    {
      key: "nature",
      title: "🌿 자연·힐링 여유",
      tags: ["자연", "공원", "카페"],
      acts: ["nature", "sight", "nature"],
      cafe: 1,
      pace: "easy",
    },
    {
      key: "food",
      title: "🍜 맛집·카페 투어",
      tags: ["평점 높은 맛집", "카페 2곳", "시장"],
      acts: ["shop", "sight"],
      cafe: 2,
      foodTop: true,
    },
  ];
  return list;
}

// 하루 일정 짜기 (30분 단위, 이동시간 넣어서)
function buildDay(ctx, v, date, used, others) {
  const { p, o, pools, days } = ctx;
  const stay = stayFor(p, date);
  const isFirst = date === days[0],
    isLast = date === days[days.length - 1];
  let start = p.start_hour * 60,
    end = p.end_hour * 60;
  if (isFirst) start = Math.max(start, up30(toMin(o.arrive, start) + 60)); // 도착하고 숙소·짐 정리 1시간
  if (isLast) end = Math.min(end, toMin(o.leave, end) - 90); // 출발 1시간 30분 전까지
  const fixed = (p.items || []).filter((it) => it.date === date && !it.kind).sort((a, b) => a.start_min - b.start_min);
  const pace = v.pace || o.pace || "normal";
  const actLen = pace === "full" ? 90 : 120,
    rest = pace === "easy" ? 30 : 0;
  const kids = o.kids || 0;
  const out = [];
  let t = start,
    pos = stay ? { lat: stay.lat, lng: stay.lng } : p.lat != null ? { lat: p.lat, lng: p.lng } : null;
  let lunch = false,
    dinner = false,
    cafes = 0,
    ai = 0,
    guard = 0;
  const busyUntil = (m) => {
    const f = fixed.find((it) => it.start_min < m + 30 && it.end_min > m);
    return f || null;
  };
  while (t < end - 30 && guard++ < 40) {
    const f = busyUntil(t);
    if (f) {
      t = f.end_min;
      pos = posOf(f) || pos;
      continue;
    }
    let kind, dur;
    if (!lunch && t >= 11 * 60 && t <= 14 * 60) kind = "food";
    else if (!dinner && t >= 17 * 60 && t <= 20 * 60) kind = "food";
    else if (kids && (dinner || t >= 19 * 60 + 30))
      break; // 아이와 함께면 저녁 먹고 숙소로
    else if (t >= 21 * 60) break;
    else if (cafes < v.cafe && t >= 14 * 60 + 30 && t <= 16 * 60 + 30 && (cafes === 0 || t >= 16 * 60)) kind = "cafe";
    else kind = v.acts[ai++ % v.acts.length];
    dur = kind === "food" || kind === "cafe" ? 60 : actLen;
    // 볼거리가 점심(12시)·저녁(18시) 시간을 넘기지 않게 줄여요
    if (kind !== "food" && kind !== "cafe") {
      if (!lunch && t < 11 * 60 && t + dur > 12 * 60 + 20) dur = Math.max(60, 12 * 60 - t - 10);
      if (!dinner && t < 17 * 60 && t + dur > 18 * 60 + 20) dur = Math.max(60, 18 * 60 - t - 10);
    }
    const list = (pools.get(kind) || {})[stay ? `${stay.lat},${stay.lng}` : "c"] || [];
    const cand = list
      .map((c) => ({
        c,
        s: score(
          v.foodTop && kind === "food" ? { ...c, score: (Number(c.score) || 0) + (c.rating || 0) } : c,
          pos,
          used,
          others,
        ),
      }))
      .filter((x) => x.s > -50)
      .sort((a, b) => b.s - a.s)[0];
    if (!cand) {
      t += 30;
      continue;
    }
    const c = cand.c;
    const tr = pos ? travel(pos, c) : null;
    let s0 = up10(t + (tr ? tr.min : 0));
    let e0 = s0 + dur;
    // 다음 정해진 일정·하루 끝과 겹치면 줄이거나 건너뛰기
    const nf = fixed.find((it) => it.start_min >= t && it.start_min < e0);
    const lim = Math.min(end, nf ? nf.start_min : end);
    if (e0 > lim) e0 = lim;
    if (e0 - s0 < 45) {
      t = nf ? nf.start_min : end;
      continue;
    }
    if (kind === "food") s0 >= 16 * 60 ? (dinner = true) : (lunch = true);
    if (kind === "cafe") cafes++;
    used.add(c.id);
    used.add(c.name);
    out.push({ date, start_min: s0, end_min: e0, kind, c, tr });
    pos = { lat: c.lat, lng: c.lng };
    t = e0 + (kind === "food" || kind === "cafe" ? 0 : rest);
  }
  return out;
}

const titleOf = (x) => {
  const k = KINDS[x.kind];
  const meal =
    x.kind === "food" ? (x.start_min >= 16 * 60 ? "저녁 · " : x.start_min < 11 * 60 ? "아침 · " : "점심 · ") : "";
  return `${k ? k.icon : "📍"} ${meal}${x.c.name}`;
};
const memoOf = (x) =>
  [
    x.c.rating != null ? `★${Number(x.c.rating).toFixed(1)}${x.c.reviews ? `(${x.c.reviews})` : ""}` : "",
    String(x.c.category || "")
      .split(">")
      .pop()
      .trim(),
    x.tr ? `앞 일정에서 ${travelText(x.tr)}` : "",
    x.c.local && x.c.local !== x.c.name ? `현지 이름: ${x.c.local}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
const placeOf = (c) => ({
  name: c.name,
  address: c.address,
  road: c.road,
  phone: c.phone,
  category: String(c.category || "")
    .split(">")
    .pop()
    .trim(),
  url: c.url,
  lat: c.lat,
  lng: c.lng,
  rating: c.rating,
  reviews: c.reviews,
});

// ---------- 지도 바로가기 ----------
function naverHref(q) {
  const web = `https://m.map.naver.com/search2/search.naver?query=${encodeURIComponent(q)}`;
  if (!/Android/i.test(navigator.userAgent)) return web;
  return `intent://search?query=${encodeURIComponent(q)}&appname=${encodeURIComponent(location.hostname)}#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`;
}
export function mapButtons(c, city = "") {
  const overseas = c.lat != null && !(c.lat > 33 && c.lat < 38.7 && c.lng > 124.5 && c.lng < 131.9);
  const q = overseas
    ? `${c.name} ${city}`.trim()
    : `${c.name} ${String(c.road || c.address || "")
        .split(" ")
        .slice(0, 2)
        .join(" ")}`.trim();
  const kakao = /kakao/.test(c.url || "")
    ? c.url
    : !overseas
      ? `https://map.kakao.com/link/search/${encodeURIComponent(q)}`
      : "";
  return `<span class="tq-maps"><a href="${esc(naverHref(q))}" target="_blank" rel="noopener">네이버</a>${kakao ? `<a href="${esc(kakao)}" target="_blank" rel="noopener">카카오</a>` : ""}${
    overseas
      ? `<a href="${esc(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`)}" target="_blank" rel="noopener">구글</a>`
      : ""
  }</span>`;
}
const stars = (c) =>
  c.rating != null
    ? `<span class="tq-star">★ ${Number(c.rating).toFixed(1)}</span>${c.reviews ? `<small>(${c.reviews})</small>` : ""}`
    : '<small class="tq-mute">평점 없음</small>';

export const CSS = `
.tq{display:grid;gap:12px}
.tq h4{margin:4px 0 0;font-size:14px}
.tq-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tq-row label{display:grid;gap:3px;font-size:12px;color:var(--ink-2)}
.tq-row input[type=time],.tq-row input[type=date],.tq-row select{font:inherit;font-size:15px;padding:8px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink)}
.tq-chips{display:flex;flex-wrap:wrap;gap:6px}
.tq-chips button{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:999px;padding:7px 12px;font:inherit;font-size:13.5px;cursor:pointer}
.tq-chips button[aria-pressed="true"]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.tq-num{display:inline-flex;align-items:center;gap:8px}
.tq-num button{width:32px;height:32px;border-radius:50%;border:1px solid var(--rule);background:var(--paper);font-size:18px;cursor:pointer}
.tq-stay{display:flex;gap:8px;align-items:center;border:1px solid var(--rule);border-radius:12px;padding:8px 10px}
.tq-stay b{flex:1}
.tq-card{border:1px solid var(--rule);border-radius:16px;padding:12px;display:grid;gap:8px;background:var(--paper)}
.tq-card h3{margin:0;font-size:17px}
.tq-card .tq-intro{margin:0;font-size:13.5px;color:var(--ink-2);min-height:1em}
.tq-card .tq-stat{font-size:12.5px;color:var(--ink-3)}
.tq-day{font-size:13px;line-height:1.55}
.tq-day b{display:inline-block;min-width:58px}
.tq-day .tq-tr{color:var(--ink-3);font-size:11.5px}
.tq-go{min-height:44px}
.tq-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.tq-alt{border:1px solid var(--rule);border-radius:12px;padding:10px;display:grid;gap:4px}
.tq-alt .tq-top{display:flex;gap:8px;align-items:baseline}
.tq-alt .tq-top b{flex:1}
.tq-alt.cur{border-color:var(--jade);background:color-mix(in srgb,var(--jade) 8%,var(--paper))}
.tq-alt small{color:var(--ink-3)}
.tq-alt .tq-acts{display:flex;gap:6px;align-items:center;justify-content:space-between}
.tq-star{color:#e8a200;font-weight:800}
.tq-mute{color:var(--ink-3)}
.tq-maps{display:inline-flex;gap:6px}
.tq-maps a{border:1px solid var(--rule);border-radius:8px;padding:4px 8px;font-size:12px;font-weight:700;text-decoration:none;color:var(--ink)}
.tq-tag{display:inline-block;font-size:11.5px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--jade) 12%,var(--paper));margin-right:4px}
.tq-err{color:var(--danger,#c0392b);font-size:13px}
`;

// ================= 1) 계획 추천 =================
// ctx: { plan, reload(), manual(date, startMin) }
export async function openPlanner(ctx) {
  const p = ctx.plan;
  const o0 = planOpts(p);
  const fam = familyCount();
  const days = dayList(p.start_date, p.end_date);
  const st = {
    arrive: o0.arrive || `${pad(p.start_hour)}:00`,
    leave: o0.leave || `${pad(Math.min(23, p.end_hour))}:00`,
    who: o0.adults != null && (o0.adults !== fam.adults || o0.kids !== fam.kids) ? "custom" : "family",
    adults: o0.adults ?? fam.adults,
    kids: o0.kids ?? fam.kids,
    pace: o0.pace || "normal",
    stays: (o0.stays || []).slice(),
  };
  const body = document.createElement("div");
  body.className = "tq";
  const itemStays = staysOf(p).filter((s) => s.src === "item");
  const draw = () => {
    const nights = days.length > 1 ? days.slice(0, -1) : days;
    body.innerHTML = `
      <p class="tq-mute" style="margin:0">도착·출발 시각과 숙소만 넣으면, 근처 장소로 테마가 다른 계획을 3~5개 만들어 보여 드려요. 직접 넣어 둔 일정은 그대로 두고 그 사이를 채워요.</p>
      <h4>✈️ 도착·출발</h4>
      <div class="tq-row"><label>${esc(dLabel(days[0]))} 도착<input type="time" name="arrive" value="${esc(st.arrive)}"></label>
        <label>${esc(dLabel(days[days.length - 1]))} 출발<input type="time" name="leave" value="${esc(st.leave)}"></label></div>
      <h4>🏨 숙소</h4>
      ${st.stays.map((s, i) => `<div class="tq-stay"><b>${esc(s.name)}</b><small>${esc(dLabel(s.from))}~${esc(dLabel(s.to))} 밤</small><button type="button" class="tp-btn" data-rmstay="${i}">빼기</button></div>`).join("")}
      ${itemStays.map((s) => `<div class="tq-stay"><b>${esc(s.name)}</b><small>일정에 넣은 숙소</small></div>`).join("")}
      <div class="tq-row"><input type="search" name="sq" placeholder="숙소 이름 검색 (예: 신라호텔 제주)" style="flex:1;min-width:0;font:inherit;padding:9px;border:1px solid var(--rule);border-radius:10px">
        <button type="button" class="tp-btn" data-sfind>찾기</button></div>
      <div class="tq-row"><label>묵는 첫날<select name="sfrom">${nights.map((d) => `<option value="${d}">${esc(dLabel(d))}</option>`).join("")}</select></label>
        <label>마지막 밤<select name="sto">${nights.map((d, i) => `<option value="${d}" ${i === nights.length - 1 ? "selected" : ""}>${esc(dLabel(d))}</option>`).join("")}</select></label></div>
      <ul class="tq-list" data-sres></ul>
      <h4>👨‍👩‍👧‍👦 누구와</h4>
      <div class="tq-chips"><button type="button" data-who="family" aria-pressed="${st.who === "family"}">우리가족 (어른 ${fam.adults}, 아이 ${fam.kids})</button><button type="button" data-who="custom" aria-pressed="${st.who === "custom"}">직접 정하기</button></div>
      ${
        st.who === "custom"
          ? `<div class="tq-row"><span class="tq-num">어른 <button type="button" data-n="adults:-1">−</button><b>${st.adults}</b><button type="button" data-n="adults:1">+</button></span>
        <span class="tq-num">아이 <button type="button" data-n="kids:-1">−</button><b>${st.kids}</b><button type="button" data-n="kids:1">+</button></span></div>`
          : ""
      }
      <h4>🚶 하루 일정</h4>
      <div class="tq-chips">${[
        ["easy", "🐢 여유롭게"],
        ["normal", "🚶 보통"],
        ["full", "🏃 알차게"],
      ]
        .map(([k, l]) => `<button type="button" data-pace="${k}" aria-pressed="${st.pace === k}">${l}</button>`)
        .join("")}</div>
      <p class="tq-err" data-err hidden></p>
      <button type="button" class="tp-btn primary tq-go" data-make>🧭 계획 추천받기</button>
      <button type="button" class="tp-btn" data-manual>✍️ 추천 없이 직접 짤게요</button>`;
  };
  draw();
  const sheet = openSheet({ title: "🧭 여행 계획 추천", body });
  let sres = [];
  const save = () =>
    api(
      `/plans/${encodeURIComponent(p.id)}/opts`,
      send("POST", {
        arrive: st.arrive,
        leave: st.leave,
        adults: st.adults,
        kids: st.kids,
        pace: st.pace,
        stays: st.stays,
      }),
    );
  body.addEventListener("input", (e) => {
    if (e.target.name === "arrive") st.arrive = e.target.value;
    if (e.target.name === "leave") st.leave = e.target.value;
  });
  body.addEventListener("keydown", (e) => {
    if (e.target.name === "sq" && e.key === "Enter") {
      e.preventDefault();
      $("[data-sfind]", body).click();
    }
  });
  body.addEventListener("click", async (e) => {
    const t = e.target;
    const w = t.closest("[data-who]");
    if (w) {
      st.who = w.dataset.who;
      if (st.who === "family") Object.assign(st, fam);
      return draw();
    }
    const n = t.closest("[data-n]");
    if (n) {
      const [k, d] = n.dataset.n.split(":");
      st[k] = Math.max(k === "adults" ? 1 : 0, Math.min(30, st[k] + Number(d)));
      return draw();
    }
    const pc = t.closest("[data-pace]");
    if (pc) {
      st.pace = pc.dataset.pace;
      return draw();
    }
    const rm = t.closest("[data-rmstay]");
    if (rm) {
      st.stays.splice(Number(rm.dataset.rmstay), 1);
      return draw();
    }
    if (t.closest("[data-sfind]")) {
      const q = $("[name=sq]", body).value.trim();
      const ul = $("[data-sres]", body);
      if (!q) return;
      ul.innerHTML = '<li class="tq-mute">찾는 중…</li>';
      try {
        const near = p.lat != null ? `&lat=${p.lat}&lng=${p.lng}` : "";
        sres = await api(`/places/search?q=${encodeURIComponent(q)}${near}`);
        ul.innerHTML = sres.length
          ? sres
              .slice(0, 6)
              .map(
                (r, i) =>
                  `<li><button type="button" class="tp-btn" style="width:100%;text-align:left" data-spick="${i}"><b>${esc(r.name)}</b> <small class="tq-mute">${esc(r.road || r.address || "")}</small></button></li>`,
              )
              .join("")
          : '<li class="tq-mute">찾지 못했어요</li>';
      } catch (err) {
        ul.innerHTML = `<li class="tq-err">${esc(err.message)}</li>`;
      }
      return;
    }
    const sp = t.closest("[data-spick]");
    if (sp) {
      const r = sres[Number(sp.dataset.spick)];
      const from = $("[name=sfrom]", body).value,
        to = $("[name=sto]", body).value;
      st.stays.push({
        name: r.name,
        address: r.road || r.address || "",
        url: r.url || "",
        lat: r.lat,
        lng: r.lng,
        from: from <= to ? from : to,
        to: from <= to ? to : from,
      });
      return draw();
    }
    if (t.closest("[data-manual]")) {
      await save().catch(() => {});
      closeSheet(sheet);
      ctx.reload();
      return toast("시간표의 빈 칸을 누르거나 ➕ 장소 넣기로 직접 짜 보세요.", { ms: 3500 });
    }
    const mk = t.closest("[data-make]");
    if (mk) {
      const err = $("[data-err]", body);
      if (!st.stays.length && !itemStays.length) {
        err.hidden = false;
        err.textContent = "숙소를 하나 이상 넣어 주세요. 숙소 근처로 동선을 짜요.";
        return;
      }
      err.hidden = true;
      try {
        await busy(mk, async () => {
          mk.textContent = "저장 중…";
          const r = await save();
          p.opts = r.opts;
          mk.textContent = "근처 장소를 모으는 중… (10~30초)";
          const res = await makeVariants(p, (msg) => (mk.textContent = msg));
          closeSheet(sheet);
          setTimeout(() => showVariants(ctx, res), 250);
        });
      } catch (ex) {
        err.hidden = false;
        err.textContent = ex.message;
      }
    }
  });
}

async function makeVariants(p, say) {
  const o = planOpts(p);
  const days = dayList(p.start_date, p.end_date);
  const kids = o.kids || 0;
  const defs = variantDefs(kids);
  const kinds = new Set(["food", "cafe"]);
  defs.forEach((v) => v.acts.forEach((k) => kinds.add(k)));
  // 숙소마다 후보 모으기
  const anchors = new Map();
  for (const d of days) {
    const s = stayFor(p, d);
    if (s) anchors.set(`${s.lat},${s.lng}`, s);
  }
  if (!anchors.size && p.lat != null) anchors.set("c", { lat: p.lat, lng: p.lng });
  const pools = new Map();
  const tasks = [];
  let done = 0;
  for (const k of kinds)
    for (const [ak, a] of anchors)
      tasks.push(async () => {
        const list = await pool(k, a, kids);
        if (!pools.has(k)) pools.set(k, {});
        pools.get(k)[ak] = list;
        say && say(`근처 장소를 모으는 중… ${++done}/${tasks.length}`);
        return list;
      });
  await limitAll(tasks, 4);
  const ctx = { p, o, pools, days };
  const others = new Set();
  const variants = defs.map((v) => {
    const used = new Set(
      (p.items || [])
        .filter((it) => !it.kind)
        .flatMap((it) => [it.place, it.place_info && it.place_info.name].filter(Boolean)),
    );
    const items = days.flatMap((d) => buildDay(ctx, v, d, used, others));
    items.forEach((x) => others.add(x.c.id));
    return { ...v, items };
  });
  // 장소가 너무 적은 계획은 빼요 (3~5개)
  const good = variants.filter((v) => v.items.length >= Math.max(2, days.length));
  if (!good.length) throw new Error("숙소 근처에서 추천할 장소를 찾지 못했어요. 숙소 위치를 확인해 주세요.");
  return { variants: good.slice(0, 5), o, days };
}

function variantStats(v) {
  const tr = v.items.reduce((s, x) => s + (x.tr ? x.tr.min : 0), 0);
  const rated = v.items.filter((x) => x.c.rating != null);
  const avg = rated.length ? rated.reduce((s, x) => s + Number(x.c.rating), 0) / rated.length : null;
  return `장소 ${v.items.length}곳 · 이동 합계 약 ${tr}분${avg ? ` · 평균 ★${avg.toFixed(1)}` : ""}`;
}

function showVariants(ctx, res) {
  const p = ctx.plan;
  const { variants, days, o } = res;
  const body = document.createElement("div");
  body.className = "tq";
  body.innerHTML = `<p class="tq-mute" style="margin:0">마음에 드는 계획을 고르세요. 고른 뒤에도 장소마다 <b>🔄 변경</b>으로 바꾸거나 지울 수 있어요.</p>
    ${variants
      .map(
        (v, i) => `<section class="tq-card">
      <h3>${esc(v.title)}</h3>
      <div>${v.tags.map((t) => `<span class="tq-tag">${esc(t)}</span>`).join("")}</div>
      <p class="tq-intro" data-intro="${i}">✨ 소개를 쓰는 중…</p>
      <div class="tq-stat">${esc(variantStats(v))}</div>
      ${days
        .map((d) => {
          const xs = v.items.filter((x) => x.date === d);
          if (!xs.length) return "";
          return `<div class="tq-day"><b>${esc(dLabel(d))}</b> ${xs
            .map(
              (x, j) =>
                `${j ? ` <span class="tq-tr">${esc(travelText(x.tr))} →</span> ` : ""}${esc(hm(x.start_min))} ${esc(KINDS[x.kind].icon)} ${esc(x.c.name)}`,
            )
            .join("")}</div>`;
        })
        .join("")}
      <button type="button" class="tp-btn primary tq-go" data-pick="${i}">이 계획으로 짜기</button>
    </section>`,
      )
      .join("")}
    <section class="tq-card"><h3>✍️ 추천 계획 안 쓰기</h3><p class="tq-intro">추천은 넣지 않고, 시간대마다 직접 장소 종류를 골라 넣을게요.</p>
      <button type="button" class="tp-btn tq-go" data-none>직접 짤게요</button></section>`;
  const sheet = openSheet({ title: `🧭 추천 계획 ${variants.length}가지`, body });
  // AI 소개 (실패하면 기본 문구)
  api(
    "/trip/describe",
    send("POST", {
      where: [p.country, p.city].filter(Boolean).join(" "),
      adults: o.adults,
      kids: o.kids,
      plans: variants.map((v) => ({ title: v.title, places: v.items.map((x) => x.c.name) })),
    }),
  )
    .then((r) => {
      variants.forEach((v, i) => {
        const el = $(`[data-intro="${i}"]`, body);
        if (el)
          el.textContent =
            (r.intros && r.intros[i]) || `${v.tags.join(" · ")} 위주로, 숙소 근처에서 동선이 짧게 짰어요.`;
      });
    })
    .catch(() =>
      $$("[data-intro]", body).forEach(
        (el, i) => (el.textContent = `${variants[i].tags.join(" · ")} 위주로, 숙소 근처에서 동선이 짧게 짰어요.`),
      ),
    );
  body.addEventListener("click", async (e) => {
    if (e.target.closest("[data-none]")) {
      closeSheet(sheet);
      return toast("시간표의 빈 칸을 누르거나 ➕ 장소 넣기로 직접 짜 보세요.", { ms: 3500 });
    }
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    const v = variants[Number(b.dataset.pick)];
    try {
      await busy(b, () =>
        api(
          `/plans/${encodeURIComponent(p.id)}/items/bulk`,
          send("POST", {
            replace: true,
            items: v.items.map((x) => ({
              date: x.date,
              start_min: x.start_min,
              end_min: x.end_min,
              title: titleOf(x),
              place: x.c.name,
              memo: memoOf(x),
              place_info: placeOf(x.c),
              kind: x.kind,
            })),
          }),
        ),
      );
      closeSheet(sheet);
      toast(`'${v.title}' 계획을 넣었어요. 장소를 눌러 🔄 변경할 수 있어요.`, { ms: 3500 });
      ctx.reload();
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
}

// ================= 2) 장소 바꾸기 =================
// it: 바꿀 일정. 같은 시간대에 넣을 다른 후보를 보여 주고, 고르면 바꿔요. 종류도 바꿀 수 있어요.
export async function openAlts(ctx, it) {
  const p = ctx.plan;
  const o = planOpts(p);
  const kids = o.kids || 0;
  const isLog = it.kind === "log";
  let kind = KINDS[it.kind]
    ? it.kind
    : isLog
      ? /🍽️/.test(it.title)
        ? "food"
        : /☕/.test(it.title)
          ? "cafe"
          : "sight"
      : "sight";
  const before = isLog
    ? null
    : (p.items || [])
        .filter((x) => x.date === it.date && x.id !== it.id && x.end_min <= it.start_min + 1 && posOf(x))
        .sort((a, b) => b.end_min - a.end_min)[0];
  const stay = isLog ? null : stayFor(p, it.date);
  const from =
    isLog && posOf(it)
      ? posOf(it)
      : posOf(before) ||
        (stay ? { lat: stay.lat, lng: stay.lng } : posOf(it) || (p.lat != null ? { lat: p.lat, lng: p.lng } : null));
  const fromName = isLog ? "머문 위치" : before ? before.place || before.title : stay ? stay.name : "";
  const usedNames = new Set((p.items || []).filter((x) => x.id !== it.id).map((x) => x.place));
  const body = document.createElement("div");
  body.className = "tq";
  const cur = it.place_info || {};
  const draw = (list, msg) => {
    body.innerHTML = `
      <div class="tq-alt cur"><div class="tq-top"><b>지금: ${esc(cur.name || it.place || it.title)}</b>${stars(cur)}</div>
        <small>${esc(hm(it.start_min))}~${esc(hm(it.end_min))} · ${esc(cur.category || "")}${cur.road || cur.address ? ` · ${esc(cur.road || cur.address)}` : ""}</small>
        <div class="tq-acts">${mapButtons(cur, p.city || p.country)}<button type="button" class="tp-btn danger" data-rm>🗑 제거</button></div></div>
      <h4>다른 종류로</h4>
      <div class="tq-chips">${Object.entries(KINDS)
        .map(
          ([k, v]) =>
            `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${v.icon} ${esc(v.label)}</button>`,
        )
        .join("")}</div>
      <h4>${esc(KINDS[kind].icon)} ${esc(KINDS[kind].label)} 후보 ${fromName ? `<small class="tq-mute">(${esc(fromName)}에서 가까운 순)</small>` : ""}</h4>
      ${msg ? `<p class="tq-mute">${esc(msg)}</p>` : ""}
      <ul class="tq-list">${(list || [])
        .map(
          (c, i) => `<li class="tq-alt"><div class="tq-top"><b>${esc(c.name)}</b>${stars(c)}</div>
        <small>${esc(
          String(c.category || "")
            .split(">")
            .pop()
            .trim(),
        )}${c.road || c.address ? ` · ${esc(c.road || c.address)}` : ""}${from ? ` · ${esc(travelText(travel(from, c)))}` : ""}</small>
        <div class="tq-acts">${mapButtons(c, p.city || p.country)}<button type="button" class="tp-btn primary" data-sel="${i}">이걸로</button></div></li>`,
        )
        .join("")}</ul>`;
  };
  let list = [];
  const load = async () => {
    draw([], "후보를 찾는 중…");
    if (!from) return draw([], "기준 위치가 없어요. 숙소를 먼저 넣어 주세요.");
    try {
      const all = await pool(
        kind,
        from,
        kids,
        isLog ? (kind === "food" || kind === "cafe" ? 300 : 1500) : kind === "food" || kind === "cafe" ? 2500 : 8000,
      );
      list = all
        .filter((c) => c.name !== cur.name && !usedNames.has(c.name))
        .map((c) => ({
          c,
          s: isLog ? -(km(from, c) || 0) : (Number(c.score) || 0) - (travel(from, c) || { min: 0 }).min / 12,
        }))
        .sort((a, b) => b.s - a.s)
        .slice(0, 12)
        .map((x) => x.c);
      draw(list, list.length ? "" : "근처에 다른 후보가 없어요.");
    } catch (err) {
      draw([], err.message);
    }
  };
  const sheet = openSheet({
    title: isLog ? `🔄 ${hm(it.start_min)} 어디였나요? (근처 장소)` : `🔄 ${hm(it.start_min)} 장소 바꾸기`,
    body,
  });
  load();
  body.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-kind]");
    if (k) {
      kind = k.dataset.kind;
      return load();
    }
    if (e.target.closest("[data-rm]")) {
      try {
        await api(`/plan-items/${encodeURIComponent(it.id)}`, { method: "DELETE" });
        closeSheet(sheet);
        toast("일정에서 뺐어요");
        ctx.reload();
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    const s = e.target.closest("[data-sel]");
    if (!s) return;
    const c = list[Number(s.dataset.sel)];
    const x = { kind, start_min: it.start_min, c, tr: from && !isLog ? travel(from, c) : null };
    const old = it.place_info || {};
    const pi = isLog ? { ...placeOf(c), visit: old.visit || "", photos: old.photos || [] } : placeOf(c);
    const memo = isLog
      ? [
          old.photos && old.photos.length ? `📷 사진 ${old.photos.length}장` : "",
          String(c.category || "")
            .split(">")
            .pop()
            .trim(),
        ]
          .filter(Boolean)
          .join(" · ")
      : memoOf(x);
    try {
      await busy(s, async () => {
        await api(
          `/plan-items/${encodeURIComponent(it.id)}/swap`,
          send("POST", { title: titleOf(x), memo, place_info: pi, kind: isLog ? "log" : kind }),
        );
      });
      closeSheet(sheet);
      toast(`${c.name}(으)로 바꿨어요`);
      ctx.reload();
    } catch (err) {
      toast(err.message);
    }
  });
}

// ================= 3) 직접 짜기: 시간대 + 장소 종류 → 추천 장소 =================
export function openManual(ctx, date, startMin) {
  const p = ctx.plan;
  const o = planOpts(p);
  const kids = o.kids || 0;
  const days = dayList(p.start_date, p.end_date);
  const st = { date: date || days[0], start: startMin ?? p.start_hour * 60, dur: 60, kind: "food" };
  const body = document.createElement("div");
  body.className = "tq";
  let list = [];
  const times = [];
  for (let m = p.start_hour * 60; m < p.end_hour * 60; m += 30) times.push(m);
  const fromOf = () => {
    const before = (p.items || [])
      .filter((x) => x.date === st.date && x.end_min <= st.start + 1 && posOf(x))
      .sort((a, b) => b.end_min - a.end_min)[0];
    const stay = stayFor(p, st.date);
    return {
      pos:
        posOf(before) || (stay ? { lat: stay.lat, lng: stay.lng } : p.lat != null ? { lat: p.lat, lng: p.lng } : null),
      name: before ? before.place || before.title : stay ? stay.name : p.city || "",
    };
  };
  const draw = (msg) => {
    const f = fromOf();
    body.innerHTML = `
      <div class="tq-row"><label>날짜<select name="d">${days.map((d) => `<option value="${d}" ${d === st.date ? "selected" : ""}>${esc(dLabel(d))}</option>`).join("")}</select></label>
        <label>시작<select name="s">${times.map((m) => `<option value="${m}" ${m === st.start ? "selected" : ""}>${hm(m)}</option>`).join("")}</select></label>
        <label>머무는 시간<select name="u">${[30, 60, 90, 120, 180, 240].map((m) => `<option value="${m}" ${m === st.dur ? "selected" : ""}>${m < 60 ? `${m}분` : `${m / 60}시간`}</option>`).join("")}</select></label></div>
      <div class="tq-chips">${Object.entries(KINDS)
        .map(
          ([k, v]) =>
            `<button type="button" data-kind="${k}" aria-pressed="${k === st.kind}">${v.icon} ${esc(v.label)}</button>`,
        )
        .join("")}<button type="button" data-free>✏️ 직접 입력</button></div>
      <h4>추천 ${esc(KINDS[st.kind].label)} ${f.name ? `<small class="tq-mute">(${esc(f.name)}에서 가까운 순)</small>` : ""}</h4>
      ${msg ? `<p class="tq-mute">${esc(msg)}</p>` : ""}
      <ul class="tq-list">${list
        .map(
          (c, i) => `<li class="tq-alt"><div class="tq-top"><b>${esc(c.name)}</b>${stars(c)}</div>
        <small>${esc(
          String(c.category || "")
            .split(">")
            .pop()
            .trim(),
        )}${f.pos ? ` · ${esc(travelText(travel(f.pos, c)))}` : ""}</small>
        <div class="tq-acts">${mapButtons(c, p.city || p.country)}<button type="button" class="tp-btn primary" data-add="${i}">넣기</button></div></li>`,
        )
        .join("")}</ul>`;
  };
  const load = async () => {
    list = [];
    draw("추천 장소를 찾는 중…");
    const f = fromOf();
    if (!f.pos) return draw("기준 위치가 없어요. 🧭 계획 추천에서 숙소를 먼저 넣어 주세요.");
    try {
      const used = new Set((p.items || []).map((x) => x.place));
      const all = await pool(st.kind, f.pos, kids, st.kind === "food" || st.kind === "cafe" ? 2500 : 8000);
      list = all
        .filter((c) => !used.has(c.name))
        .map((c) => ({ c, s: (Number(c.score) || 0) - (travel(f.pos, c) || { min: 0 }).min / 12 }))
        .sort((a, b) => b.s - a.s)
        .slice(0, 12)
        .map((x) => x.c);
      draw(list.length ? "" : "근처에서 찾지 못했어요. 다른 종류를 골라 보세요.");
    } catch (err) {
      draw(err.message);
    }
  };
  const sheet = openSheet({ title: "➕ 장소 넣기", body });
  load();
  body.addEventListener("change", (e) => {
    if (e.target.name === "d") st.date = e.target.value;
    if (e.target.name === "s") st.start = Number(e.target.value);
    if (e.target.name === "u") return void (st.dur = Number(e.target.value));
    load();
  });
  body.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-kind]");
    if (k) {
      st.kind = k.dataset.kind;
      return load();
    }
    if (e.target.closest("[data-free]")) {
      closeSheet(sheet);
      return setTimeout(() => ctx.manual(st.date, st.start, st.dur), 250);
    }
    const a = e.target.closest("[data-add]");
    if (!a) return;
    const c = list[Number(a.dataset.add)];
    const f = fromOf();
    const x = {
      kind: st.kind,
      date: st.date,
      start_min: st.start,
      end_min: Math.min(24 * 60, st.start + st.dur),
      c,
      tr: f.pos ? travel(f.pos, c) : null,
    };
    try {
      await busy(a, () =>
        api(
          `/plans/${encodeURIComponent(p.id)}/items/bulk`,
          send("POST", {
            items: [
              {
                date: x.date,
                start_min: x.start_min,
                end_min: x.end_min,
                title: titleOf(x),
                place: c.name,
                memo: memoOf(x),
                place_info: placeOf(c),
                kind: x.kind,
              },
            ],
          }),
        ),
      );
      closeSheet(sheet);
      toast(`${c.name}을(를) 넣었어요`);
      ctx.reload();
    } catch (err) {
      toast(err.message);
    }
  });
}

// ================= 4) 실제 여행 기록: 집 출발 ~ 집 도착 동선 + 장소 기록(사진) =================
const dtSplit = (s) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s || "") ? [s.slice(0, 10), s.slice(11, 16)] : null);
const addDay = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
export function openRecord(ctx) {
  const p = ctx.plan;
  const o = planOpts(p);
  const rec = o.record || {};
  const f0 = dtSplit(rec.from) || [p.start_date, "08:00"];
  const t0 = dtSplit(rec.to) || [p.end_date, "21:00"];
  const whoList = [
    { id: "", name: "내 동선" },
    ...(store.members || []).filter((m) => m.viewable).map((m) => ({ id: m.id, name: `${m.name} 동선` })),
  ];
  const st = { fd: f0[0], ft: f0[1], td: t0[0], tt: t0[1], who: rec.who || "", entries: null };
  const body = document.createElement("div");
  body.className = "tq";
  const draw = (msg) => {
    const days = st.entries ? [...new Set(st.entries.map((x) => x.date))].sort() : [];
    body.innerHTML = `
      <p class="tq-mute" style="margin:0">집에서 나간 때와 집에 돌아온 때를 넣으면, 그 사이 <b>동선(머문 곳·이동)</b>과 <b>장소 기록(사진)</b>으로 실제 여행 일정표를 채워요. 계획은 그대로 두고 <b>📒 실제 기록</b> 탭에 따로 넣어요.</p>
      <h4>🏠 집 출발</h4>
      <div class="tq-row"><label>날짜<input type="date" name="fd" value="${esc(st.fd)}"></label><label>시각<input type="time" name="ft" value="${esc(st.ft)}"></label></div>
      <h4>🏠 집 도착</h4>
      <div class="tq-row"><label>날짜<input type="date" name="td" value="${esc(st.td)}"></label><label>시각<input type="time" name="tt" value="${esc(st.tt)}"></label></div>
      ${whoList.length > 1 ? `<h4>누구 동선으로</h4><div class="tq-chips">${whoList.map((w) => `<button type="button" data-who="${esc(w.id)}" aria-pressed="${w.id === st.who}">${esc(w.name)}</button>`).join("")}</div>` : ""}
      <button type="button" class="tp-btn primary tq-go" data-load>🛰️ 동선·장소 기록 불러오기</button>
      ${msg ? `<p class="${/못|없|오류|확인/.test(msg) ? "tq-err" : "tq-mute"}">${esc(msg)}</p>` : ""}
      ${
        st.entries
          ? st.entries.length
            ? `
        <p class="tq-mute" style="margin:0">넣지 않을 것은 체크를 빼세요. 넣은 뒤에도 눌러서 이름을 고치거나 🔄 변경으로 근처 장소를 고를 수 있어요.</p>
        ${days
          .map(
            (d) =>
              `<h4>${esc(dLabel(d))}</h4><ul class="tq-list">${st.entries
                .map((x, i) =>
                  x.date !== d
                    ? ""
                    : `<li class="tq-alt" style="${x.kind === "move" ? "padding:6px 10px;opacity:.85" : ""}">
          <label class="tq-top" style="gap:10px"><input type="checkbox" data-on="${i}" ${x.on ? "checked" : ""}><b>${esc(hm(x.start_min))}~${esc(hm(Math.min(x.end_min, 1439)))} ${esc(x.title)}</b></label>
          ${
            x.kind === "log"
              ? `<small>${esc([x.guess ? "동선으로 찾은 곳 (근처 장소 추정)" : "", x.place_info.address || "", x.memo || ""].filter(Boolean).join(" · "))}</small>
            ${
              x.place_info.photos && x.place_info.photos.length
                ? `<div style="display:flex;gap:4px;overflow:auto">${x.place_info.photos
                    .slice(0, 5)
                    .map(
                      (id) =>
                        `<img src="/api/media/${esc(id)}" alt="" loading="lazy" style="width:56px;height:56px;object-fit:cover;border-radius:8px">`,
                    )
                    .join("")}</div>`
                : ""
            }`
              : `<small>${esc(x.memo)}</small>`
          }
        </li>`,
                )
                .join("")}</ul>`,
          )
          .join("")}
        ${(p.items || []).some((x) => x.kind === "log" || x.kind === "move") ? '<p class="tq-mute" style="margin:0">전에 넣은 실제 기록은 이걸로 바뀌어요. (계획 일정은 그대로)</p>' : ""}
        <button type="button" class="tp-btn primary tq-go" data-save>📒 실제 기록으로 넣기 (${st.entries.filter((x) => x.on).length}개)</button>`
            : '<p class="tq-err">그 시간에 동선·장소 기록이 없어요. 날짜·시각과 누구 동선인지 확인해 주세요.</p>'
          : ""
      }`;
  };
  draw();
  const sheet = openSheet({ title: "📒 실제 여행 기록 만들기", body });
  body.addEventListener("input", (e) => {
    if (["fd", "ft", "td", "tt"].includes(e.target.name)) st[e.target.name] = e.target.value;
  });
  body.addEventListener("click", async (e) => {
    const w = e.target.closest("[data-who]");
    if (w) {
      st.who = w.dataset.who;
      st.entries = null;
      return draw();
    }
    const on = e.target.closest("[data-on]");
    if (on) {
      st.entries[Number(on.dataset.on)].on = on.checked;
      const sv = $("[data-save]", body);
      if (sv) sv.textContent = `📒 실제 기록으로 넣기 (${st.entries.filter((x) => x.on).length}개)`;
      return;
    }
    const ld = e.target.closest("[data-load]");
    if (ld) {
      const from = `${st.fd}T${st.ft}`,
        to = `${st.td}T${st.tt}`;
      if (!st.fd || !st.td || to <= from) return draw("집 도착이 집 출발보다 뒤여야 해요. 확인해 주세요.");
      const nDays = Math.round((Date.parse(st.td) - Date.parse(st.fd)) / 864e5) + 1;
      if (nDays > 31) return draw("한 번에 31일까지만 불러올 수 있어요. 확인해 주세요.");
      const all = [];
      try {
        await busy(ld, async () => {
          for (let k = 0; k < nDays; k++) {
            const d = addDay(st.fd, k);
            const a = k === 0 ? from : `${d}T00:00`;
            const b = k === nDays - 1 ? to : `${addDay(d, 1)}T00:00`;
            ld.textContent = `불러오는 중… ${k + 1}/${nDays}일`;
            const r = await api(
              `/trip/record?from=${encodeURIComponent(a)}&to=${encodeURIComponent(b)}${st.who ? `&who=${encodeURIComponent(st.who)}` : ""}`,
            );
            all.push(...r.entries);
          }
        });
      } catch (err) {
        return draw(err.message);
      }
      // 날 경계에서 같은 곳이 나뉜 것은 이어 붙이기
      const merged = [];
      for (const x of all) {
        const last = merged[merged.length - 1];
        if (
          last &&
          last.date === x.date &&
          last.kind === x.kind &&
          last.title === x.title &&
          x.start_min - last.end_min <= 1
        )
          last.end_min = x.end_min;
        else merged.push({ ...x, on: true });
      }
      st.entries = merged;
      api(`/plans/${encodeURIComponent(p.id)}/opts`, send("POST", { record: { from, to, who: st.who } })).catch(
        () => {},
      );
      return draw(
        merged.length
          ? `머문 곳 ${merged.filter((x) => x.kind === "log").length}곳, 이동 ${merged.filter((x) => x.kind === "move").length}번을 찾았어요.`
          : "",
      );
    }
    const sv = e.target.closest("[data-save]");
    if (sv) {
      const items = st.entries.filter((x) => x.on).map(({ on, guess, night, ...x }) => x);
      try {
        await busy(sv, () =>
          api(`/plans/${encodeURIComponent(p.id)}/items/bulk`, send("POST", { replaceLog: true, extend: true, items })),
        );
        closeSheet(sheet);
        toast(`실제 기록 ${items.length}개를 넣었어요`);
        ctx.reload("log");
      } catch (err) {
        toast(err.message, { sticky: true });
      }
    }
  });
}
