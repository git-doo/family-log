// trip.js — 조각 2 (읽기용으로 편 사본. 원본: server/trip.js)
// 이 조각의 이름들: openSuggest, sugAll, planCtx


function openSuggest(left) {
  const p = S.plan;
  const days = dayList(p.start_date, p.end_date);
  const fam = familyCount();
  let o = {};
  try {
    o = typeof p.opts === "string" ? JSON.parse(p.opts || "{}") : p.opts || {};
  } catch {}
  const st = {
    who: o.adults != null && (o.adults !== fam.adults || o.kids !== fam.kids) ? "custom" : "family",
    adults: o.adults ?? fam.adults,
    kids: o.kids ?? fam.kids,
    themes: new Set(o.themes && o.themes.length ? o.themes : ["sight", "food", "cafe", fam.kids ? "play" : "history"]),
    pace: o.pace || "normal",
    scope: "day",
  };
  const body = document.createElement("div");
  body.className = "tp-opt";
  const draw = () => {
    body.innerHTML = `<p class="tp-sub" style="margin:0">정해 둔 일정(숙소·예약)은 그대로 두고, 빈 시간만 근처 장소로 채워요. 추천은 <b>✨ 노란 점선</b>으로 들어가고, 눌러서 확정하거나 바꿀 수 있어요.</p>
      <h4>누구와 가요?</h4>
      <div class="tp-chips"><button type="button" data-who="family" aria-pressed="${st.who === "family"}">👨‍👩‍👧‍👦 우리가족 (어른 ${fam.adults}, 아이 ${fam.kids})</button><button type="button" data-who="custom" aria-pressed="${st.who === "custom"}">✏️ 직접 정하기</button></div>
      ${
        st.who === "custom"
          ? `<div style="display:flex;gap:18px;flex-wrap:wrap">
        <div class="tp-num">어른 <button type="button" data-n="adults:-1">−</button><b>${st.adults}</b><button type="button" data-n="adults:1">+</button></div>
        <div class="tp-num">아이 <button type="button" data-n="kids:-1">−</button><b>${st.kids}</b><button type="button" data-n="kids:1">+</button></div></div>`
          : ""
      }
      <h4>어떤 곳을 넣을까요? (여러 개)</h4>
      <div class="tp-chips">${SUG_THEMES.map(([k, l]) => `<button type="button" data-th="${k}" aria-pressed="${st.themes.has(k)}">${l}</button>`).join("")}</div>
      <h4>하루 일정은</h4>
      <div class="tp-chips">${[
        ["easy", "🐢 여유롭게"],
        ["normal", "🚶 보통"],
        ["full", "🏃 알차게"],
      ]
        .map(([k, l]) => `<button type="button" data-pace="${k}" aria-pressed="${st.pace === k}">${l}</button>`)
        .join("")}</div>
      <h4>어느 날을 채울까요?</h4>
      <div class="tp-chips"><button type="button" data-scope="day" aria-pressed="${st.scope === "day"}">${esc(dayLabel(days[S.day]))}만</button><button type="button" data-scope="all" aria-pressed="${st.scope === "all"}">여행 전체 (${days.length}일)</button></div>
      <p class="tp-sub" style="margin:0">국내는 카카오 지도(평점 포함), 해외는 오픈스트리트맵 장소로 찾아요. 그 날의 예전 추천은 새 추천으로 바뀌어요.</p>
      <button type="button" class="tp-btn primary" data-go style="min-height:48px">✨ 추천 받기</button>`;
  };
  draw();
  const sheet = openSheet({ title: "✨ 빈 시간 추천", body });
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
    const th = t.closest("[data-th]");
    if (th) {
      st.themes.has(th.dataset.th) ? st.themes.delete(th.dataset.th) : st.themes.add(th.dataset.th);
      return draw();
    }
    const pc = t.closest("[data-pace]");
    if (pc) {
      st.pace = pc.dataset.pace;
      return draw();
    }
    const sc = t.closest("[data-scope]");
    if (sc) {
      st.scope = sc.dataset.scope;
      return draw();
    }
    const go = t.closest("[data-go]");
    if (go) {
      if (!st.themes.size) return toast("넣을 곳을 하나 이상 골라 주세요.");
      try {
        go.textContent = "근처 장소를 찾는 중… (10~30초)";
        const r = await busy(go, () =>
          api(
            `/plans/${encodeURIComponent(p.id)}/suggest`,
            send("POST", {
              adults: st.adults,
              kids: st.kids,
              themes: [...st.themes],
              pace: st.pace,
              date: st.scope === "day" ? days[S.day] : null,
            }),
          ),
        );
        closeSheet(sheet);
        toast(
          r.added
            ? `✨ ${r.added}개를 추천했어요. 눌러서 확정하거나 바꿀 수 있어요.`
            : "근처에서 추천할 장소를 찾지 못했어요. 숙소 일정에 장소를 넣어 보세요.",
          { ms: 4000 },
        );
        openPlan(left, p.id, "detail");
      } catch (err) {
        go.textContent = "✨ 추천 받기";
        toast(err.message, { sticky: true });
      }
    }
  });
}

async function sugAll(left, mode) {
  const p = S.plan;
  const date = dayList(p.start_date, p.end_date)[S.day];
  const list = p.items.filter((x) => x.date === date && x.suggest);
  if (!list.length) return;
  if (
    mode === "delete" &&
    !(await confirmSheet(`${list.length}개의 추천을 지울까요? 정해 둔 일정은 그대로예요.`, {
      title: "이 날 추천 지우기",
      ok: "지우기",
      danger: true,
    }))
  )
    return;
  try {
    for (const it of list) {
      if (mode === "confirm") await api(`/plan-items/${encodeURIComponent(it.id)}/confirm`, send("POST", {}));
      else await api(`/plan-items/${encodeURIComponent(it.id)}`, { method: "DELETE" });
    }
    toast(mode === "confirm" ? `${list.length}개를 확정했어요.` : "추천을 지웠어요.");
    dataChanged("plans");
    openPlan(left, p.id, "detail");
  } catch (err) {
    toast(err.message);
  }
}

// 계획 추천 모듈에 넘기는 연결 고리
function planCtx(left) {
  return {
    plan: S.plan,
    reload: (mode) => {
      if (mode) S.mode = mode;
      dataChanged("plans");
      openPlan(left, S.plan.id, "detail");
    },
    manual: (date, startMin, dur = 60) =>
      openItemForm(left, null, {
        date,
        start: Math.floor(startMin / 60),
        end: Math.min(24, Math.ceil((startMin + dur) / 60)),
      }),
  };
}
