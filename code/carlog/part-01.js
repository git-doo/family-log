// carlog.js — 조각 1 (읽기용으로 편 사본. 원본: server/carlog.js)
// 이 조각의 이름들: CARS, FUELS, CSS, n, f1, f2, carOf, parseFuelReceipt, readReceipt, pickPhoto, mountFuelFields, fuelIntervals, sumBy, ecoOf, maintKind, openCarLog

// 우리가족 기록장 — 차계부 (carlog.js)
// 가계부 '주유' 항목에 주유 정보(차량·유종·리터·단가·주행거리)를 붙이고,
// 주유 기록으로 연비(직전 주유~이번, 누적, 월간, 연간)를, '차량관리' 항목으로 정비·세금·보험 합계를 보여 줘요.
import {
  $,
  $$,
  esc,
  won,
  injectStyle,
  api,
  send,
  toast,
  openSheet,
  closeSheet,
  compressImage,
  todayStr,
  busy,
} from "./core.js";

import { PERSONAL } from "./config.js";
export const CARS = (PERSONAL.cars || []).slice();
export const FUELS = ["휘발유", "고급휘발유", "경유", "LPG", "전기"];

const CSS = `
.fuel-box{border:1px solid var(--rule);border-radius:14px;padding:12px;margin:4px 0 10px;background:var(--paper)}
.fuel-box h4{margin:0 0 8px;font-size:14px;display:flex;align-items:center;gap:6px;justify-content:space-between}
.fuel-box .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.fuel-box .field{margin:0 0 8px}
.fuel-box .field>span{font-size:12.5px}
.fuel-box input.num{text-align:right}
.fuel-box .hint{margin:2px 0 0}
.fuel-box .chips{display:flex;flex-wrap:wrap;gap:6px}
.cl-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px;align-items:center}
.cl-tabs button[aria-pressed="true"]{background:var(--jade);border-color:var(--jade);color:#fff}
.cl-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}
.cl-kpi div{border:1px solid var(--rule);border-radius:12px;padding:8px 10px;background:var(--paper)}
.cl-kpi span{display:block;font-size:11.5px;color:var(--ink-3)}
.cl-kpi b{font-size:17px;font-variant-numeric:tabular-nums}
.cl-kpi small{font-size:11px;color:var(--ink-3)}
.cl-sec{margin:14px 0 6px;font-size:14.5px}
.cl-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.cl-tbl th,.cl-tbl td{padding:6px 4px;border-bottom:1px solid var(--rule);text-align:right;white-space:nowrap}
.cl-tbl th:first-child,.cl-tbl td:first-child{text-align:left}
.cl-tbl th{font-size:11.5px;color:var(--ink-3);font-weight:600}
.cl-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.cl-list li{border:1px solid var(--rule);border-radius:12px;padding:8px 10px;background:var(--paper);cursor:pointer}
.cl-list .r1{display:flex;justify-content:space-between;gap:8px;font-size:13.5px}
.cl-list .r2{font-size:12px;color:var(--ink-3);margin-top:2px}
.cl-list .eco{color:var(--jade);font-weight:700}
.cl-list .miss{color:#d9822b}
.cl-wrap{overflow-x:auto}
`;

const n = (v) => {
  const x = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const f1 = (x) => (x ? x.toFixed(1) : "-");
const f2 = (x) => (x ? (Math.round(x * 100) / 100).toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "-");

// 제목·메모로 어느 차인지 (주유 정보에 차량을 고르면 그게 먼저)
export function carOf(row) {
  if (row.car) return row.car;
  const t = `${row.title || ""} ${row.memo || ""}`;
  for (const c of CARS) if (t.includes(c)) return c;
  return "미지정";
}

/* ================= 주유 영수증 읽기 ================= */
export function parseFuelReceipt(text) {
  const t = String(text || "").replace(/\r/g, "");
  const flat = t.replace(/[ \t]+/g, " ");
  const num = (s) => Number(String(s).replace(/,/g, ""));
  const out = {};
  const fm = flat.match(/고급\s*휘발유|프리미엄\s*휘발유|휘발유|무연|가솔린|경유|디젤|LPG|부탄|등유|전기|충전/i);
  if (fm) {
    const k = fm[0].replace(/\s/g, "");
    out.fuel = /고급|프리미엄/.test(k)
      ? "고급휘발유"
      : /휘발유|무연|가솔린/i.test(k)
        ? "휘발유"
        : /경유|디젤/.test(k)
          ? "경유"
          : /LPG|부탄/i.test(k)
            ? "LPG"
            : /전기|충전/.test(k)
              ? "전기"
              : "";
  }
  // 리터: '35.123L', '수량 35.12', '주유량 35.12ℓ'
  const lm =
    flat.match(/(?:수량|주유량|충전량|리터|LTR|Liter)\s*[:：(]?\s*(?:ℓ|L)?\)?\s*[:：]?\s*(\d{1,3}(?:[.,]\d{1,3})?)/i) ||
    flat.match(/(\d{1,3}[.,]\d{1,3})\s*(?:ℓ|L\b|리터|ltr|kWh)/i);
  if (lm) out.liters = Number(lm[1].replace(",", "."));
  // 단가: '단가 1,689', '리터당 1689원'
  const pm = flat.match(/(?:단가|리터당|L당|ℓ당)\s*(?:\(원\/?[Lℓ]\))?\s*[:：]?\s*(\d{1,2},?\d{3})/i);
  if (pm) out.price = num(pm[1]);
  // 금액: 결제·승인·합계 금액 중 가장 큰 값
  const am = [
    ...flat.matchAll(
      /(?:결제\s*금액|승인\s*금액|합\s*계|총\s*액|판매\s*금액|주유\s*금액|금\s*액)\s*[:：]?\s*(\d{1,3}(?:,\d{3})+|\d{4,7})\s*원?/g,
    ),
  ]
    .map((m) => num(m[1]))
    .filter((v) => v >= 1000 && v < 2e6);
  if (am.length) out.amount = Math.max(...am);
  const km = flat.match(
    /(?:주행\s*거리|누적\s*거리|적산\s*거리|ODO)\s*[:：]?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:km)?/i,
  );
  if (km) out.km = num(km[1]);
  const st = flat.match(/[가-힣A-Za-z0-9()&]{2,20}(?:주유소|충전소)/);
  if (st) out.station = st[0];
  const dm = flat.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
  if (dm) out.date = `${dm[1]}-${String(dm[2]).padStart(2, "0")}-${String(dm[3]).padStart(2, "0")}`;
  // 표 모양 영수증 ('상품명 단가 수량 금액' 아래 '1,779 36 64,044'): 이름표 바로 뒤에 숫자가 없어서,
  // 영수증의 숫자 중 '단가 × 수량 ≈ 금액'이 맞는 짝을 찾아요 (단가 200~3,500원, 수량 0.5~200).
  // 사진 글자 읽기가 숫자 순서를 뒤섞어도 되게, 순서와 상관없이 모든 짝을 봐요.
  if (!out.liters || !out.price) {
    // 영수증 글꼴 때문에 '64 ,044', '1, 779'처럼 쉼표 앞뒤에 빈칸이 끼어 읽혀요 → 붙여요
    const flat2 = flat.replace(/(\d)\s*,\s*(\d{3})(?!\d)/g, "$1,$2");
    const toks0 = [
      ...flat2
        .replace(/#\d+/g, " ")
        .replace(/\d{2,4}-\d{2,4}-\d{3,5}/g, " ")
        .replace(/\d{1,2}:\d{2}(:\d{2})?/g, " ")
        .replace(/20\d{2}[.\-/]\d{1,2}[.\-/]\d{1,2}/g, " ")
        .matchAll(/\d+(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g),
    ].map((m) => m[0]);
    // '1.779'처럼 쉼표가 점으로 읽힌 것은 1779로도 봐요
    const toks = [
      ...toks0.map((t) => Number(t.replace(/,/g, ""))),
      ...toks0.filter((t) => /^\d{1,3}\.\d{3}$/.test(t)).map((t) => Number(t.replace(".", ""))),
    ];
    // '3664,044'처럼 수량(36)과 금액(64,044)이 붙어 읽힌 것은 앞 1~3자리를 수량으로 떼어 봐요
    for (const t of toks0) {
      const m = t.match(/^(\d+?)(\d{1,3}(?:,\d{3})+)$/);
      if (!m) continue;
      for (let k = 1; k <= Math.min(3, t.indexOf(",") - 1); k++) {
        const q = t.slice(0, k),
          c = t.slice(k);
        if (/^[1-9]\d{0,2}(,\d{3})+$/.test(c)) toks.push(Number(q), Number(c.replace(/,/g, "")));
      }
    }
    const nums = [...new Set(toks)];
    const amts = out.amount
      ? [out.amount, ...nums.filter((v) => v >= 1000 && v !== out.amount)]
      : nums.filter((v) => v >= 1000);
    let hit = null;
    for (const c of amts) {
      for (const p of nums) {
        if (p < 200 || p > 3500 || p === c) continue;
        for (const q of toks) {
          if (q < 0.5 || q > 200 || q === p) continue;
          const err = Math.abs(p * q - c);
          if (err <= Math.max(50, c * 0.015) && (!hit || err < hit.err)) hit = { p, q, c, err };
        }
      }
      if (hit) break;
    }
    if (hit) {
      if (!out.price) out.price = hit.p;
      if (!out.liters) out.liters = hit.err <= 2 ? hit.q : Math.round((hit.c / hit.p) * 1000) / 1000;
      if (!out.amount) out.amount = hit.c;
    }
  }
  // 서로 맞춰 보기: 리터 × 단가 ≈ 금액
  if (!out.liters && out.price && out.amount) out.liters = Math.round((out.amount / out.price) * 1000) / 1000;
  if (!out.price && out.liters && out.amount) out.price = Math.round(out.amount / out.liters);
  return out;
}

async function readReceipt(file) {
  const blob = await compressImage(file, 2000, 0.85);
  const r = await api("/vision", { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
  if (!r || !r.ok) throw new Error((r && r.error) || "글자를 읽지 못했어요.");
  return { ...parseFuelReceipt(r.text), _text: r.text || "" };
}
function pickPhoto() {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.onchange = async () => {
      const f0 = inp.files && inp.files[0];
      if (!f0) return resolve(null);
      try {
        resolve(new File([await f0.arrayBuffer()], f0.name || "receipt.jpg", { type: f0.type || "image/jpeg" }));
      } catch {
        resolve(f0);
      }
    };
    inp.click();
  });
}

/* ================= 가계부 입력 화면 안 '주유 정보' 칸 ================= */
// slot: 칸을 넣을 자리. ctx: { entryId, title(), amount(), setAmount(v), setDate(v) }
export function mountFuelFields(slot, ctx) {
  injectStyle("carlog-css", CSS);
  const st = {
    car: "",
    fuel: "",
    liters: "",
    price: "",
    km: "",
    full: true,
    station: "",
    touched: false,
    loaded: false,
  };
  const guessCar = () => {
    const t = ctx.title();
    return CARS.find((c) => t.includes(c)) || "";
  };
  slot.innerHTML = `<div class="fuel-box">
    <h4>⛽ 주유 정보 <button type="button" class="btn sm" data-fx="ocr">📷 주유 영수증 읽기</button></h4>
    <div class="field"><span>차량 <small class="hint">제목에 차 이름을 쓰면 알아서 골라요</small></span><div class="chips">${CARS.map((c) => `<button type="button" class="chip" data-car="${c}">🚗 ${c}</button>`).join("")}</div></div>
    <div class="field"><span>유종</span><div class="chips">${FUELS.map((x) => `<button type="button" class="chip" data-fuel="${x}">${x}</button>`).join("")}</div></div>
    <div class="g2">
      <label class="field"><span>주유량 (L)</span><input name="fx_liters" class="num" inputmode="decimal" placeholder="0.00"></label>
      <label class="field"><span>단가 (원/L)</span><input name="fx_price" class="num" inputmode="numeric" placeholder="0"></label>
    </div>
    <label class="field"><span>주행거리 (계기판 누적 km)</span><input name="fx_km" class="num" inputmode="numeric" placeholder="예: 45,210"></label>
    <p class="hint fx-note"></p>
  </div>`;
  const inp = (k) => slot.querySelector(`[name="fx_${k}"]`);
  const draw = () => {
    if (!st.car && !st.touchedCar) st.car = guessCar();
    $$("[data-car]", slot).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.car === st.car)));
    $$("[data-fuel]", slot).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fuel === st.fuel)));
    inp("liters").value = st.liters ? String(st.liters) : "";
    inp("price").value = st.price ? won(st.price) : "";
    inp("km").value = st.km ? won(st.km) : "";
    const amt = ctx.amount();
    $(".fx-note", slot).textContent =
      st.liters && st.price && amt
        ? `리터 × 단가 = ${won(Math.round(st.liters * st.price))}원 (가계부 금액 ${won(amt)}원)`
        : st.station
          ? `주유소: ${st.station}`
          : "";
  };
  // 두 값으로 나머지 하나 채우기
  const fill = () => {
    const amt = ctx.amount();
    if (amt && st.price && !st.liters) st.liters = Math.round((amt / st.price) * 1000) / 1000;
    if (amt && st.liters && !st.price) st.price = Math.round(amt / st.liters);
  };
  slot.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-car]");
    if (c) {
      st.car = st.car === c.dataset.car ? "" : c.dataset.car;
      st.touchedCar = true;
      st.touched = true;
      return draw();
    }
    const fb = e.target.closest("[data-fuel]");
    if (fb) {
      st.fuel = st.fuel === fb.dataset.fuel ? "" : fb.dataset.fuel;
      st.touched = true;
      return draw();
    }
    const o = e.target.closest('[data-fx="ocr"]');
    if (o) {
      const file = await pickPhoto();
      if (!file) return;
      const note = $(".fx-note", slot);
      note.textContent = "영수증 읽는 중…";
      try {
        const r = await readReceipt(file);
        if (r.fuel) st.fuel = r.fuel;
        if (r.liters) st.liters = r.liters;
        if (r.price) st.price = r.price;
        if (r.km) st.km = r.km;
        if (r.station) st.station = r.station;
        if (r.amount && !ctx.amount()) ctx.setAmount(r.amount);
        if (r.date && ctx.setDate) ctx.setDate(r.date);
        st.touched = true;
        fill();
        draw();
        const got = [
          r.fuel && "유종",
          r.liters && "주유량",
          r.price && "단가",
          r.amount && "금액",
          r.km && "주행거리",
        ].filter(Boolean);
        toast(
          got.length
            ? `영수증에서 ${got.join("·")}을 읽었어요. 확인해 주세요.`
            : "영수증에서 주유 정보를 찾지 못했어요. 직접 넣어 주세요.",
          { ms: 3500 },
        );
        if (!r.km) note.textContent = "주행거리는 계기판 숫자를 직접 넣어 주세요.";
        // 주유량·단가를 못 읽었으면: 읽은 글자를 복사해서 보내 주실 수 있게
        if (!r.liters || !r.price) {
          const b2 = document.createElement("button");
          b2.type = "button";
          b2.className = "btn";
          b2.style.cssText = "margin-top:6px;font-size:13px";
          b2.textContent = "🔍 읽은 글자 복사 (못 읽을 때 보내 주세요)";
          b2.onclick = async () => {
            try {
              await navigator.clipboard.writeText(r._text);
              toast("읽은 글자를 복사했어요. 대화창에 붙여넣어 보내 주세요.");
            } catch {
              const ta = document.createElement("textarea");
              ta.value = r._text;
              ta.style.cssText = "width:100%;height:240px";
              openSheet({ title: "읽은 글자", body: ta });
            }
          };
          note.append(document.createElement("br"), b2);
        }
      } catch (err) {
        note.textContent = err.message;
      }
    }
  });
  slot.addEventListener("input", (e) => {
    const k = (e.target.name || "").replace("fx_", "");
    if (!["liters", "price", "km"].includes(k)) return;
    st.touched = true;
    if (k === "liters") st.liters = Number(String(e.target.value).replace(/[^\d.]/g, "")) || "";
    else {
      st[k] = n(e.target.value) || "";
      e.target.value = st[k] ? won(st[k]) : "";
    }
  });
  slot.addEventListener("change", (e) => {
    if (e.target.name === "fx_full") {
      st.full = e.target.checked;
      st.touched = true;
    }
    if (e.target.name === "fx_liters" || e.target.name === "fx_price") {
      fill();
      draw();
    }
  });
  draw();
  if (ctx.entryId)
    api(`/car/${encodeURIComponent(ctx.entryId)}`)
      .then((r) => {
        if (!r || !r.ledger_id || st.touched) return;
        Object.assign(st, {
          car: r.car || "",
          fuel: r.fuel || "",
          liters: r.liters || "",
          price: r.price || "",
          km: r.km || "",
          full: r.full !== 0,
          station: r.station || "",
          touchedCar: !!r.car,
        });
        draw();
      })
      .catch(() => {});
  return {
    refresh: draw,
    // 가계부를 저장한 뒤 불러요
    async save(id) {
      fill();
      const car = st.car || guessCar();
      if (!st.touched && !car && !ctx.entryId) return;
      await api(
        `/car/${encodeURIComponent(id)}`,
        send("PUT", {
          car,
          fuel: st.fuel,
          liters: st.liters,
          price: st.price,
          km: st.km,
          full: true,
          station: st.station,
        }),
      );
    },
  };
}

/* ================= 연비 계산 ================= */
// 한 차의 주유 기록(날짜순) → 주유할 때마다 구간 연비 + 그때까지 누적 연비
// 구간 연비 = (이번 주행거리 − 직전 주유 주행거리) ÷ 이번에 넣은 양 (달린 만큼 다시 채운다고 보고 계산)
//  · 가득 주유끼리면 정확하고, 부분 주유가 끼면 어림값(approx)이에요.
// 누적 연비 = 첫 주유 이후 달린 거리 ÷ 그 뒤로 넣은 기름 합계
export function fuelIntervals(rows) {
  const fills = rows
    .filter((r) => r.category === "주유" && !Number(r.canceled))
    .sort((a, b) => (a.date === b.date ? (n(a.km) || 0) - (n(b.km) || 0) : a.date < b.date ? -1 : 1));
  const out = [];
  let prev = null; // 직전 주유 (주행거리 있는 것)
  let litersSince = 0;
  let costSince = 0;
  let base = null; // 누적 기준 (첫 주유)
  let cumDist = 0;
  let cumLiters = 0;
  const isFull = (r) => (r.full === null || r.full === undefined ? true : !!Number(r.full));
  for (const r of fills) {
    if (prev) {
      litersSince += n(r.liters);
      costSince += Number(r.amount) || 0;
    }
    if (!n(r.km)) continue; // 주행거리 없는 주유는 기름만 다음 구간에 더해요
    if (prev && n(r.km) > n(prev.km) && litersSince > 0) {
      const dist = n(r.km) - n(prev.km);
      cumDist = n(r.km) - n(base.km);
      cumLiters += litersSince;
      out.push({
        id: r.id,
        from: prev.date,
        to: r.date,
        dist,
        liters: litersSince,
        cost: costSince,
        eco: dist / litersSince,
        approx: !isFull(r) || !isFull(prev),
        cum: cumLiters ? cumDist / cumLiters : 0,
        cumDist,
      });
    }
    if (!base) base = r;
    prev = r;
    litersSince = 0;
    costSince = 0;
  }
  return out;
}
const sumBy = (list, k) => list.reduce((a, x) => a + (Number(x[k]) || 0), 0);
function ecoOf(ivs) {
  const d = sumBy(ivs, "dist");
  const l = sumBy(ivs, "liters");
  return l ? d / l : 0;
}

// 차량관리 항목 종류 (제목으로)
export function maintKind(t) {
  const s = String(t || "");
  if (/자동차세|자동차 세|차세|세금/.test(s)) return "자동차세";
  if (/보험/.test(s)) return "자동차보험";
  if (/오일|엔진/.test(s)) return "엔진오일";
  if (/타이어|휠|얼라인/.test(s)) return "타이어";
  if (/검사/.test(s)) return "자동차검사";
  if (/세차|광택|코팅/.test(s)) return "세차";
  if (/주차|통행|하이패스|톨게이트/.test(s)) return "주차·통행료";
  if (/수리|정비|부품|필터|와이퍼|배터리|브레이크|패드|점검/.test(s)) return "정비·부품";
  return "기타";
}

/* ================= 차계부 화면 ================= */
export async function openCarLog() {
  injectStyle("carlog-css", CSS);
  const body = document.createElement("div");
  body.innerHTML = '<p class="hint">불러오는 중…</p>';
  const sheet = openSheet({ title: "🚗 차계부", body, className: "sheet-wide" });
  let rows = [];
  try {
    rows = (await api("/car")).rows || [];
  } catch (err) {
    body.innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    return;
  }
  const years = [...new Set(rows.map((r) => r.date.slice(0, 4)))].sort().reverse();
  const thisY = todayStr().slice(0, 4);
  if (!years.includes(thisY)) years.unshift(thisY);
  const cars = [...new Set([...CARS, ...rows.map(carOf)])].filter(
    (c) => c !== "미지정" || rows.some((r) => carOf(r) === "미지정"),
  );
  let car = cars.find((c) => rows.some((r) => carOf(r) === c && r.category === "주유")) || CARS[0] || "미지정";
  let year = thisY;

  const draw = () => {
    const mine = rows.filter((r) => carOf(r) === car);
    const fuelRows = mine.filter((r) => r.category === "주유" && !Number(r.canceled));
    const ivs = fuelIntervals(mine);
    const ym = todayStr().slice(0, 7);
    const ivY = ivs.filter((x) => x.to.startsWith(year));
    const fuelY = fuelRows.filter((r) => r.date.startsWith(year));
    const maintY = mine.filter((r) => r.category === "차량관리" && !Number(r.canceled) && r.date.startsWith(year));
    const lastIv = ivs[ivs.length - 1];
    // 월별
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
    const mRows = months
      .map((m) => {
        const fr = fuelY.filter((r) => r.date.startsWith(m));
        const iv = ivY.filter((x) => x.to.startsWith(m));
        const mt = maintY.filter((r) => r.date.startsWith(m));
        return {
          m,
          cost: sumBy(fr, "amount"),
          liters: fr.reduce((a, r) => a + n(r.liters), 0),
          dist: sumBy(iv, "dist"),
          eco: ecoOf(iv),
          maint: sumBy(mt, "amount"),
          n: fr.length,
        };
      })
      .filter((x) => x.n || x.maint || x.dist);
    // 유종별
    const byFuel = {};
    for (const r of fuelY) {
      const k = r.fuel || "유종 미입력";
      byFuel[k] = byFuel[k] || { cost: 0, liters: 0, n: 0 };
      byFuel[k].cost += Number(r.amount) || 0;
      byFuel[k].liters += n(r.liters);
      byFuel[k].n++;
    }
    // 차량관리 종류별
    const byKind = {};
    for (const r of maintY) {
      const k = maintKind(r.title || r.memo);
      byKind[k] = (byKind[k] || 0) + (Number(r.amount) || 0);
    }
    const ivMap = new Map(ivs.map((x) => [x.id, x]));
    const missing = fuelRows.filter((r) => !n(r.km) || !n(r.liters)).length;
    body.innerHTML = `
      <div class="cl-tabs">${cars.map((c) => `<button type="button" class="chip" data-ccar="${esc(c)}" aria-pressed="${c === car}">🚗 ${esc(c)}</button>`).join("")}
        <select class="cl-year" style="margin-left:auto;width:auto;min-height:34px">${years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}년</option>`).join("")}</select></div>
      <div class="cl-kpi">
        <div><span>누적 연비</span><b>${lastIv ? f1(lastIv.cum) : "-"}</b> <small>km/L${lastIv ? ` · ${won(lastIv.cumDist)}km` : ""}</small></div>
        <div><span>${year}년 연비</span><b>${f1(ecoOf(ivY))}</b> <small>km/L</small></div>
        <div><span>이번 달 연비</span><b>${f1(ecoOf(ivs.filter((x) => x.to.startsWith(ym))))}</b> <small>km/L</small></div>
        <div><span>직전 주유~이번</span><b>${lastIv ? f1(lastIv.eco) : "-"}</b> <small>${lastIv ? `km/L · ${won(lastIv.dist)}km` : "km/L"}</small></div>
        <div><span>${year}년 주유비</span><b>${won(sumBy(fuelY, "amount"))}</b> <small>원 · ${fuelY.length}번</small></div>
        <div><span>${year}년 차량관리</span><b>${won(sumBy(maintY, "amount"))}</b> <small>원</small></div>
      </div>
      ${missing ? `<p class="hint">⚠️ 주유 ${missing}건에 주행거리·주유량이 없어요. 아래 목록에서 눌러 넣으면 연비가 계산돼요.</p>` : ""}
      <h3 class="cl-sec">월별</h3>
      <div class="cl-wrap"><table class="cl-tbl"><thead><tr><th>월</th><th>주유비</th><th>주유량</th><th>달린 거리</th><th>연비</th><th>차량관리</th></tr></thead><tbody>
        ${mRows.length ? mRows.map((x) => `<tr><td>${Number(x.m.slice(5))}월</td><td>${won(x.cost)}</td><td>${x.liters ? `${f2(x.liters)}L` : "-"}</td><td>${x.dist ? `${won(x.dist)}km` : "-"}</td><td>${x.eco ? f1(x.eco) : "-"}</td><td>${x.maint ? won(x.maint) : "-"}</td></tr>`).join("") : '<tr><td colspan="6" style="text-align:center;color:var(--ink-3)">기록이 없어요</td></tr>'}
        ${mRows.length ? `<tr style="font-weight:700"><td>합계</td><td>${won(sumBy(mRows, "cost"))}</td><td>${f2(mRows.reduce((a, x) => a + x.liters, 0))}L</td><td>${won(sumBy(mRows, "dist"))}km</td><td>${f1(ecoOf(ivY))}</td><td>${won(sumBy(mRows, "maint"))}</td></tr>` : ""}
      </tbody></table></div>
      ${
        Object.keys(byFuel).length
          ? `<h3 class="cl-sec">유종별 (${year}년)</h3><div class="cl-wrap"><table class="cl-tbl"><thead><tr><th>유종</th><th>횟수</th><th>주유량</th><th>금액</th><th>평균 단가</th></tr></thead><tbody>${Object.entries(
              byFuel,
            )
              .map(
                ([k, v]) =>
                  `<tr><td>${esc(k)}</td><td>${v.n}</td><td>${f2(v.liters)}L</td><td>${won(v.cost)}</td><td>${v.liters ? won(Math.round(v.cost / v.liters)) : "-"}</td></tr>`,
              )
              .join("")}</tbody></table></div>`
          : ""
      }
      <h3 class="cl-sec">차량관리 (${year}년)</h3>
      ${
        Object.keys(byKind).length
          ? `<div class="cl-wrap"><table class="cl-tbl"><tbody>${Object.entries(byKind)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${won(v)}원</td></tr>`)
              .join("")}</tbody></table></div>
        <ul class="cl-list" style="margin-top:8px">${maintY
          .slice()
          .reverse()
          .map(
            (r) =>
              `<li data-lid="${esc(r.id)}"><div class="r1"><span>${esc(r.date.slice(5).replace("-", "."))} ${esc(r.title || r.memo || "차량관리")}</span><b>${won(r.amount)}원</b></div><div class="r2">${esc(maintKind(r.title || r.memo))}${r.account ? ` · ${esc(r.account)}` : ""}</div></li>`,
          )
          .join("")}</ul>`
          : "<p class=\"hint\">가계부에 '차량관리' 분류로 넣으면 여기 모여요. 제목에 차 이름을 쓰면 차별로 나눠요.</p>"
      }
      <h3 class="cl-sec">주유 기록 (${year}년)</h3>
      ${
        fuelY.length
          ? `<ul class="cl-list">${fuelY
              .slice()
              .reverse()
              .map((r) => {
                const iv = ivMap.get(r.id);
                const miss = !n(r.km) || !n(r.liters);
                return `<li data-fid="${esc(r.id)}"><div class="r1"><span>${esc(r.date.slice(5).replace("-", "."))} ${esc(r.station || r.title || "주유")}</span><b>${won(r.amount)}원</b></div>
          <div class="r2">${[r.fuel, n(r.liters) ? `${f2(n(r.liters))}L` : "", n(r.price) ? `${won(r.price)}원/L` : "", n(r.km) ? `${won(r.km)}km` : ""].filter(Boolean).map(esc).join(" · ")}
          ${iv ? `<br>구간 <span class="eco">${f1(iv.eco)}km/L</span> (${won(iv.dist)}km) · 누적 <b>${f1(iv.cum)}km/L</b>` : ""}${miss ? ' <span class="miss">· 눌러서 주행거리·주유량 넣기</span>' : ""}</div></li>`;
              })
              .join("")}</ul>`
          : "<p class=\"hint\">가계부에 '주유' 분류로 넣으면 여기 모여요.</p>"
      }
      <p class="hint" style="margin-top:12px">주유할 때마다 <b>구간 연비</b>(직전 주유 뒤 달린 거리 ÷ 이번에 넣은 양)와 <b>누적 연비</b>(첫 주유 뒤 달린 거리 ÷ 그 뒤 넣은 기름 합계)를 보여 줘요. 가득 채우지 않은 날은 구간 연비가 조금 튈 수 있지만, 누적 연비는 주유가 쌓일수록 정확해져요. 첫 주유는 기준이라 연비가 없어요.</p>`;
  };
  body.addEventListener("click", (e) => {
    const c = e.target.closest("[data-ccar]");
    if (c) {
      car = c.dataset.ccar;
      return draw();
    }
    const fr = e.target.closest("[data-fid]");
    if (fr) return editFuel(rows.find((r) => r.id === fr.dataset.fid));
    const lr = e.target.closest("[data-lid]");
    if (lr) {
      closeSheet(sheet);
      import("./ledger.js")
        .then((m) => m.openMoneyForm({ entry: { ...rows.find((r) => r.id === lr.dataset.lid), type: "expense" } }))
        .catch(() => {});
    }
  });
  body.addEventListener("change", (e) => {
    if (e.target.matches(".cl-year")) {
      year = e.target.value;
      draw();
    }
  });
  // 주유 정보만 고치기
  const editFuel = (r) => {
    if (!r) return;
    const f = document.createElement("form");
    f.className = "form";
    f.innerHTML = `<p class="hint">${esc(r.date)} · ${esc(r.title || "주유")} · ${won(r.amount)}원</p><div class="slot"></div><div class="btn-row"><button type="submit" class="btn primary">저장</button></div>`;
    const sh = openSheet({ title: "⛽ 주유 정보", body: f });
    const fx = mountFuelFields($(".slot", f), {
      entryId: r.id,
      title: () => r.title || r.memo || "",
      amount: () => Number(r.amount) || 0,
      setAmount: () => {},
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      await busy(f.querySelector("[type=submit]"), async () => {
        try {
          await fx.save(r.id);
          rows = (await api("/car")).rows || rows;
          closeSheet(sh);
          draw();
          toast("저장했어요");
        } catch (err) {
          toast(err.message);
        }
      });
    });
  };
  draw();
}
