// wizard.js — 조각 1 (읽기용으로 편 사본. 원본: server/wizard.js)
// 이 조각의 이름들: STEPS, OPT, openWizard

// 🧭 처음 설정 도우미 (관리자): ① 구글 Vision 키 ② 카카오 키 ③ 카드·은행 문자 ④ 탭 ⑤ 선택 기능 ⑥ 가족
import {
  $,
  $$,
  esc,
  api,
  send,
  store,
  toast,
  openSheet,
  closeSheet,
  busy,
  injectStyle,
  TAB_NAMES,
  feat,
  hiddenTabs,
  loadBootstrap,
} from "./core.js";

const STEPS = ["구글 Vision 키", "카카오 키", "카드·은행 문자", "탭 고르기", "선택 기능", "가족 등록"];
const OPT = [
  ["remind", "🔔 일정 알림", "일정마다 알림을 고르면 그때 카톡으로 알려 줘요."],
  ["budget", "💰 가계부 예산", "한 달 예산과 남은 돈을 보여 줘요."],
  ["ics", "📆 휴대폰 달력 연동", "가족 일정을 휴대폰 기본 달력에서도 봐요(보기 전용)."],
  ["kidsnote", "🏫 키즈노트", "어린이집·유치원 알림장과 사진을 모아 봐요."],
  ["samsung", "🏢 삼성전자 기능", "삼성전자 직원만: 근무시간·출퇴근·급여 명세서·의료비 회사 청구."],
  ["stats", "📈 익명 사용 통계 보내기", "설치 수·구성원 수·켠 기능 이름만 보내요. 이름·기록·위치·금액은 안 보내요."],
];

export async function openWizard({ start = 0 } = {}) {
  let st;
  try {
    st = await api("/setup/status");
  } catch (err) {
    return toast(err.message);
  }
  let step = start;
  const box = document.createElement("div");
  box.className = "wz";
  const sheet = openSheet({ title: "🧭 처음 설정", body: box });
  const keyStep = (name, title, why, how, required) => `
    <p>${why}</p>
    <details class="wz-how"${st.keys[name] ? "" : " open"}><summary>키 받는 방법</summary>${how}</details>
    <p class="wz-state" data-state="${name}">${st.keys[name] ? "✅ 이미 넣어 둔 키가 있어요" : required ? "⚠️ 아직 없어요 (꼭 필요해요)" : "아직 없어요"}</p>
    ${
      st.canSetSecrets
        ? `<label class="field"><span>${title} 키 붙여넣기</span><input name="k_${name}" autocomplete="off" spellcheck="false" placeholder="${st.keys[name] ? "바꿀 때만 넣어요" : "여기에 붙여넣기"}"></label>
    <div class="btn-row"><button type="button" class="btn primary" data-save="${name}">저장</button>${st.keys[name] ? `<button type="button" class="btn" data-check="${name}">잘 되는지 확인</button>` : ""}</div>`
        : '<p class="hint">이 서버는 앱에서 키를 넣을 수 없게 설치됐어요. Cloudflare 대시보드 → Workers → 이 앱 → 설정 → 변수 및 비밀에서 넣어 주세요.</p>'
    }`;
  const body = () => {
    if (step === 0)
      return keyStep(
        "GOOGLE_VISION_KEY",
        "구글 Vision",
        "영수증·병원 서류·주유 영수증 <b>사진의 글자를 읽을 때</b> 써요. 한 달 1,000장까지 무료예요. 없으면 휴대폰 안에서 읽는데 정확도가 낮을 수 있어요.",
        `<ol><li>컴퓨터나 휴대폰 크롬에서 <b>console.cloud.google.com</b> 열기 → 구글 계정으로 로그인</li>
          <li>위쪽 프로젝트 고르기 → <b>새 프로젝트</b> (이름은 아무거나)</li>
          <li>검색창에 <b>Cloud Vision API</b> → <b>사용</b> (결제 계정 등록을 물으면 카드 등록 — 무료 한도 안에서는 돈이 나가지 않아요)</li>
          <li>왼쪽 메뉴 <b>API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키</b></li>
          <li>나온 키(AIza로 시작)를 복사해서 아래에 붙여넣기</li></ol>
          <p class="hint">안전하게: 만든 키 → <b>API 제한사항 → Cloud Vision API만</b> 골라 두세요.</p>`,
        true,
      );
    if (step === 1)
      return keyStep(
        "KAKAO_REST_KEY",
        "카카오 REST API",
        "<b>장소 찾기, 카톡 알림(일정 알림·월간 요약·쿠폰 만료)</b>에 써요. 무료예요. 없으면 장소 검색과 카톡 알림이 안 돼요.",
        `<ol><li><b>developers.kakao.com</b> → 카카오 계정으로 로그인 → <b>내 애플리케이션 → 애플리케이션 추가하기</b> (앱 이름: 우리가족 기록장)</li>
          <li>만든 앱 → <b>앱 키</b>에서 <b>REST API 키</b> 복사 → 아래에 붙여넣기</li>
          <li>카톡 알림까지 쓰려면: <b>카카오 로그인 → 활성화 ON</b>, <b>Redirect URI</b>에 <code>${esc(location.origin)}/api/kakao/callback</code> 등록, <b>동의항목 → 카카오톡 메시지 전송</b> 켜기</li>
          <li><b>플랫폼 → Web</b>에 <code>${esc(location.origin)}</code> 등록</li></ol>`,
        false,
      );
    if (step === 2)
      return '<p>휴대폰 앱이 받은 카드·은행 문자를 가계부에 자동으로 넣어요. 쓰는 카드사·은행을 고르고, 문자 하나를 붙여 넣어 잘 읽는지 확인해 보세요.</p><div class="wz-sms"></div>';
    if (step === 3)
      return `<p>가족 모두에게 보일 탭을 골라요. 나중에 ⚙ 🧩 기능·탭 보이기에서 바꿀 수 있고, 각자 '내 탭'으로 따로 정할 수도 있어요. 일정/가계부 탭은 항상 보여요.</p>
        <div class="feat-list tabs">${Object.entries(TAB_NAMES)
          .map(
            ([k, t]) =>
              `<label class="check"><input type="checkbox" data-wtab="${k}"${hiddenTabs().has(k) ? "" : " checked"}> ${t}</label>`,
          )
          .join("")}</div>
        <ul class="wz-tabhelp"><li><b>스케쥴</b>: 아이들 학원·수업 같은 요일별 시간표</li><li><b>여행</b>: 여행 계획표와 지도, 다녀온 기록</li><li><b>길찾기</b>: 집·회사로 가는 대중교통·차 시간</li><li><b>의료비/쿠폰</b>: 병원비 실비 청구, 기프티콘 만료 관리 (가계부 권한이 있는 사람만)</li><li><b>스크랩</b>: 나중에 볼 글·가게 링크 모아 두기</li></ul>`;
    if (step === 4)
      return `<p>필요한 것만 켜요. 언제든 ⚙에서 바꿀 수 있어요.</p>
        <div class="feat-list">${OPT.map(([k, t, d]) => `<label class="check feat-row"><input type="checkbox" data-wfeat="${k}"${feat(k) ? " checked" : ""}> <span><b>${t}</b><small>${d}</small></span></label>`).join("")}</div>`;
    return `<p>가족을 등록하고, 휴대폰이 있는 사람에게는 <b>초대 QR</b>을 찍게 해요. 휴대폰이 없는 아이는 이름만 넣어 두면 일정·스케쥴에 고를 수 있어요.</p>
      <ul class="wz-mem">${(store.members || []).map((m) => `<li><span>${esc(m.emoji || "🙂")} ${esc(m.name)}</span>${m.id === store.me.member_id ? "<small>나 (관리자)</small>" : `<button type="button" class="btn small" data-inv="${esc(m.id)}">초대 QR</button>`}</li>`).join("")}</ul>
      <div class="wz-add"><input name="mname" maxlength="20" placeholder="이름 (예: 엄마, 지우)"><select name="mrole"><option value="adult">어른 (기록·가계부)</option><option value="teen">기록만</option><option value="kid">아이 (보기만)</option></select><button type="button" class="btn" data-act="madd">추가</button></div>
      <p class="hint">권한은 나중에 ⚙ → 가족 구성원에서 사람마다 바꿀 수 있어요.</p>`;
  };
  const draw = () => {
    box.innerHTML = `<div class="wz-steps">${STEPS.map((t, i) => `<span class="${i === step ? "on" : i < step ? "done" : ""}">${i + 1}</span>`).join("")}</div>
      <h3 class="wz-title">${step + 1}. ${STEPS[step]}</h3>
      <div class="wz-body">${body()}</div>
      <div class="btn-row wz-nav">${step > 0 ? '<button type="button" class="btn" data-nav="-1">이전</button>' : ""}<button type="button" class="btn primary" data-nav="1">${step === STEPS.length - 1 ? "다 됐어요" : "다음"}</button></div>`;
    if (step === 2) import("./smsformats.js").then((m) => m.mountSmsFormats($(".wz-sms", box)));
  };
  box.addEventListener("click", async (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const d = Number(nav.dataset.nav);
      if (d > 0 && step === 0 && !st.keys.GOOGLE_VISION_KEY && !box.dataset.warned) {
        box.dataset.warned = "1";
        const el = box.querySelector('[data-state="GOOGLE_VISION_KEY"]');
        if (el)
          el.textContent =
            "⚠️ 키가 없으면 사진 글자 읽기가 부정확해요. 나중에 넣으려면 [다음]을 한 번 더 누르세요 (⚙ 🧭 도우미에서 다시 할 수 있어요).";
        return;
      }
      if (d > 0 && step === STEPS.length - 1) {
        await api("/setup/done", send("POST", {})).catch(() => {});
        closeSheet(sheet);
        toast("설정을 마쳤어요. ⚙에서 언제든 바꿀 수 있어요.");
        return;
      }
      step = Math.max(0, Math.min(STEPS.length - 1, step + d));
      return draw();
    }
    const sv = e.target.closest("[data-save]");
    if (sv) {
      const name = sv.dataset.save;
      const v = box.querySelector(`[name="k_${name}"]`).value.trim();
      if (!v) return toast("키를 붙여 넣어 주세요");
      await busy(sv, async () => {
        try {
          await api("/setup/secret", send("PUT", { name, value: v }));
          st.keys[name] = true;
          const el = box.querySelector(`[data-state="${name}"]`);
          el.textContent = "저장했어요. 확인하는 중…";
          await new Promise((r) => setTimeout(r, 4000)); // 비밀값이 새 버전에 붙을 때까지 잠깐
          const c = await api("/setup/check", send("POST", { name }));
          el.textContent = c.ok
            ? "✅ 잘 돼요"
            : `❌ 키는 저장했지만 확인이 안 돼요: ${c.why} (몇 분 뒤 다시 확인해 보세요)`;
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
      return;
    }
    const ck = e.target.closest("[data-check]");
    if (ck) {
      await busy(ck, async () => {
        const c = await api("/setup/check", send("POST", { name: ck.dataset.check })).catch((err) => ({
          ok: false,
          why: err.message,
        }));
        box.querySelector(`[data-state="${ck.dataset.check}"]`).textContent = c.ok ? "✅ 잘 돼요" : `❌ ${c.why}`;
      });
      return;
    }
    const inv = e.target.closest("[data-inv]");
    if (inv)
      return import("./family.js").then((m) =>
        m.showInviteQr(
          (store.members || []).find((x) => x.id === inv.dataset.inv),
          "main",
        ),
      );
    const add = e.target.closest('[data-act="madd"]');
    if (add) {
      const name = box.querySelector('[name="mname"]').value.trim();
      if (!name) return toast("이름을 넣어 주세요");
      const role = box.querySelector('[name="mrole"]').value;
      const emo =
        role === "kid"
          ? ["🐻", "🐰", "🐥", "🦊", "🐼"][(store.members || []).length % 5]
          : role === "teen"
            ? "😎"
            : "🙂";
      await busy(add, async () => {
        try {
          await api(
            "/members",
            send("POST", {
              name,
              emoji: emo,
              perm_edit: role !== "kid",
              perm_ledger: role === "adult",
              perm_family: role === "adult",
            }),
          );
          await loadBootstrap();
          draw();
        } catch (err) {
          toast(err.message);
        }
      });
    }
  });
  box.addEventListener("change", async (e) => {
    const wt = e.target.closest("[data-wtab]");
    if (wt) {
      const hidden = $$("[data-wtab]", box)
        .filter((x) => !x.checked)
        .map((x) => x.dataset.wtab);
      store.settings = await api("/features", send("PUT", { tabs_hidden: hidden })).catch(
        (err) => (toast(err.message), store.settings),
      );
      if (window.__applyTabs) window.__applyTabs();
      return;
    }
    const wf = e.target.closest("[data-wfeat]");
    if (wf)
      store.settings = await api("/features", send("PUT", { [wf.dataset.wfeat]: wf.checked })).catch(
        (err) => (toast(err.message), store.settings),
      );
  });
  draw();
}

injectStyle(
  "wz-css",
  `
.wz-steps{display:flex;gap:6px;justify-content:center;margin:0 0 8px}
.wz-steps span{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:var(--rule);color:var(--ink-3)}
.wz-steps span.on{background:var(--accent,#3b6fd8);color:#fff}.wz-steps span.done{background:color-mix(in srgb,var(--jade,#2f9e6e) 30%,transparent);color:var(--ink)}
.wz-title{margin:6px 0 10px;font-size:18px}
.wz-body p,.wz-body li{line-height:1.6;font-size:14.5px}.wz-body ol{padding-left:20px}.wz-body code{font-size:12px;word-break:break-all;background:var(--rule);padding:1px 4px;border-radius:4px}
.wz-how{margin:8px 0;border:1px solid var(--rule);border-radius:10px;padding:8px 12px}.wz-how summary{font-weight:700;cursor:pointer}
.wz-state{font-weight:600}
.wz-mem{list-style:none;padding:0;display:grid;gap:6px}.wz-mem li{display:flex;justify-content:space-between;align-items:center}.wz-mem small{color:var(--ink-3)}
.wz-add{display:flex;gap:6px;flex-wrap:wrap}.wz-add input{flex:1;min-width:120px}
.wz-tabhelp{font-size:13px;color:var(--ink-2);padding-left:18px}
.wz-nav{margin-top:16px}
`,
);
