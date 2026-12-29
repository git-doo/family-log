// schedule.js — 조각 3 (읽기용으로 편 사본. 원본: server/schedule.js)
// 이 조각의 이름들: openSettings, openBudget, openIcs, FEATURES, famTabs, cycleEndText, holidayStatus, openMemberForm, afterMemberChange



/* ================= 설정 ================= */
async function openSettings() {
  const sheet = openSheet({ title: "설정", className: "settings-sheet" });
  // 여는 그림 목록 (사진 번호들)
  const splashIds = () => {
    try {
      const a = JSON.parse((store.settings && store.settings.splash_imgs) || "[]");
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  };
  const drawSplash = () => {
    const box = $(".splash-list", sheet.body);
    if (!box) return;
    const ids = splashIds();
    box.innerHTML = ids.length
      ? ids
          .map(
            (id) =>
              `<span style="position:relative;display:inline-block"><img src="/api/media/${esc(id)}" alt="" loading="lazy" style="width:72px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--rule)"><button type="button" data-act="splash-del" data-id="${esc(id)}" aria-label="이 그림 빼기" style="position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:0;background:#222;color:#fff;font-size:13px;line-height:24px;padding:0;cursor:pointer">✕</button></span>`,
          )
          .join("")
      : '<span class="hint">아직 없어요 (기본 그림이 나와요)</span>';
  };
  const render = async () => {
    const h = await holidaysForYear(S.y);
    const d = Number(store.settings.card_cycle_start) || 14;
    const endSet = store.settings.card_cycle_end ? Number(store.settings.card_cycle_end) : 0;
    const admin = !!store.me.admin;
    const boss = admin || !!store.me.sub; // 관리자·부관리자: 구성원·권한·초대
    const showMoney = can("ledger");
    const canEdit = can("edit");
    const permTags = (m) => [m.perm_ledger ? "가계부" : "", m.dev_key ? "📱폰 연결" : ""].filter(Boolean);
    const editTag = (m) =>
      m.email && m.email === store.me.email && admin
        ? "관리자"
        : m.perm_sub
          ? "부관리자"
          : m.perm_edit
            ? "기록 가능"
            : "보기만";
    const memberRow = (m) => {
      const sub = boss
        ? [
            m.birth ? `${m.birth} 출생` : "",
            loginLabel(m),
            editTag(m),
            permTags(m).length ? `${permTags(m).join("·")}` : "가계부 숨김",
          ]
            .filter(Boolean)
            .join(" · ")
        : [m.birth ? `${m.birth} 출생` : "", m.mine ? "나" : ""].filter(Boolean).join(" · ");
      const inner = `<span class="mem-badge" style="--c:${esc(m.color)}">${esc(m.emoji)}</span>
              <span class="row-main"><b>${esc(m.name)}</b><small>${esc(sub)}</small></span>`;
      return boss
        ? `<li><button type="button" class="row" data-member="${esc(m.id)}">${inner}<span class="row-chev">${ICON.right}</span></button></li>`
        : `<li><div class="row static">${inner}</div></li>`;
    };
    const myRole = store.me.admin
      ? "관리자 · 가계부·근무를 포함해 모두 볼 수 있어요 (동선·헬스는 각자 자기 것만)"
      : `${store.me.name || "가족"} · ${can("edit") ? "기록(등록·수정·삭제)과 " : "보기만 가능 · "}볼 수 있는 것: ${["일정", "장소", can("ledger") ? "가계부" : "", can("route") ? "내 동선·헬스" : ""].filter(Boolean).join(", ")}`;
    sheet.body.innerHTML = `
      ${window.LifeLogApp ? `<div class="set-quick">${window.LifeLogApp.openChecklist ? '<button type="button" class="btn" data-act="app-check">✅ 준비 점검</button>' : ""}<button type="button" class="btn" data-act="app-settings">📱 휴대폰 앱 설정</button></div>` : ""}
      ${admin ? '<section class="set-sec alert-sec"><h3>⚠️ 문제 알림</h3><div class="alert-box"><p class="hint">확인 중…</p></div></section>' : ""}
      ${admin ? '<section class="set-sec usage-sec"><h3>📊 무료 사용량</h3><div class="usage-box"><p class="hint">확인 중…</p></div></section>' : ""}
      ${admin && feat("kidsnote") ? '<section class="set-sec kn-sec"><h3>🏫 키즈노트 연결</h3><div class="kn-box"><p class="hint">확인 중…</p></div></section>' : ""}
      ${admin || can("ledger") || can("health") ? '<section class="set-sec kakao-sec"><h3>💬 카톡 월간 요약</h3><div class="kakao-box"><p class="hint">확인 중…</p></div></section>' : ""}
      <section class="set-sec">
        <h3>가족 구성원</h3>
        <ul class="list">${store.members.map(memberRow).join("")}</ul>
        ${
          boss
            ? `<button type="button" class="btn wide" data-act="add-member">${ICON.plus}구성원 추가</button>
        <p class="hint">구성원을 만든 뒤 아래 '로그인·기기'에서 <b>초대 QR</b>을 그 사람 휴대폰으로 찍게 하면 들어와요. 휴대폰이 없는 어린 아이는 구성원만 만들어 두면 돼요. 근무 달력은 관리자만 봐요.</p>`
            : '<p class="hint">구성원과 권한은 관리자만 바꿀 수 있어요.</p>'
        }
      </section>
      <section class="set-sec fam-sec"><h3>🔐 로그인·기기</h3><div class="fam-box"><p class="hint">확인 중…</p></div></section>
      ${
        showMoney && canEdit
          ? `<section class="set-sec">
        <h3>카드·계좌</h3>
        <div class="acct-sec"></div>
      </section>
      <section class="set-sec sf-sec">
        <h3>📩 카드·은행 문자</h3>
        <div class="sf-box"><p class="hint">불러오는 중…</p></div>
      </section>
      <section class="set-sec">
        <h3>카드 정산 기간</h3>
        <label class="cycle-row">전월 <select name="cycle">${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${i + 1 === d ? " selected" : ""}>${i + 1}일</option>`).join("")}</select>
          ~ 이번 달 <select name="cycle_end"><option value="">자동 (${esc(cycleEndText(d).replace("~ ", ""))})</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${i + 1 === endSet ? " selected" : ""}>${i + 1}일</option>`).join("")}</select></label>
        <p class="hint">시작일은 전월, 끝나는 날은 이번 달에서 골라요. 바꿔도 이미 기록된 내용은 그대로이고, 합계를 묶는 기간만 바뀌어요.</p>
        <p class="hint">개인/회사를 나누는 카드가 있으면, 달력 아래 '정산' 칸에 이 기간에 그 카드로 쓴 금액이 보여요.</p>
      </section>`
          : showMoney
            ? `<section class="set-sec"><h3>카드 정산 기간</h3><p>전월 ${d}일 ${endSet ? `~ 이번 달 ${endSet}일` : cycleEndText(d)}</p></section>`
            : ""
      }
      ${
        admin
          ? `<section class="set-sec">
        <h3>공휴일 표시</h3>
        <p>${esc(holidayStatus(h))}</p>
      </section>`
          : ""
      }
      ${
        showMoney
          ? `<section class="set-sec">
        <h3>구글 시트 저장</h3>
        <p>매일 새벽 4시에 앱의 기록을 구글 시트에 자동으로 저장해요. 가계부·장소·일정·스케쥴·차계부·의료비·쿠폰·여행·출퇴근${admin ? "·급여" : ""}·사진 목록·키즈노트·건강·문자까지 탭별로 들어가요.</p>
        <p class="hint">마지막 저장: ${esc(store.settings.sheet_synced_at || "아직 없음")}</p>
        <button type="button" class="btn wide" data-act="sheet-sync">지금 구글 시트에 저장</button>
      </section>`
          : ""
      }
      ${
        admin
          ? `<section class="set-sec">
        <h3>🧭 처음 설정 도우미</h3>
        <p>구글 Vision·카카오 키 넣기, 카드·은행 문자, 탭, 선택 기능, 가족 등록을 차례로 다시 해요.</p>
        <button type="button" class="btn wide" data-act="wizard">🧭 도우미 열기</button>
      </section>`
          : ""
      }
      ${
        admin
          ? `<section class="set-sec">
        <h3>💾 전체 내려받기·복원</h3>
        <p>모든 기록(원하면 사진까지)을 비밀번호를 건 파일로 휴대폰에 받아 두고, 나중에 그 파일로 되살려요. 새 휴대폰·새 계정으로 옮길 때 써요.</p>
        <button type="button" class="btn wide" data-act="backup">💾 내려받기 / 되살리기</button>
      </section>`
          : ""
      }
      ${
        admin
          ? `<section class="set-sec deploy-sec">
        <h3>서버 업데이트</h3>
        <p>R2에 올린 <b>worker.js</b>, <b>track-worker.js</b>를 버튼으로 배포해요. 편집기에 붙여넣지 않아도 돼요.</p>
        <div class="deploy-status hint">확인 중…</div>
        <div class="gh-update" style="margin:0 0 10px"><button type="button" class="btn wide primary" data-act="gh-update">⬆️ 최신 버전 확인·업데이트</button><div class="hint gh-note"></div>
          <label class="check upd-auto-row" hidden><input type="checkbox" data-act="upd-auto"> 자동 업데이트 <small class="opt">(새 버전이 나오고 사흘 동안 문제없으면, 관리자가 앱을 열 때 저절로 올려요)</small></label></div>
        <button type="button" class="btn wide" data-act="zip-update" style="margin:0 0 10px">📦 업데이트 zip 직접 올리기</button>
        <div class="btn-row"><button type="button" class="btn" data-deploy="api">서버(api) 배포</button><button type="button" class="btn" data-deploy="track">수신(track) 배포</button></div>
        <p class="hint">잘못되면 Cloudflare → 해당 Worker → Deployments에서 이전 버전으로 되돌릴 수 있어요.</p>
      </section>`
          : ""
      }
      ${
        feat("ics")
          ? `<section class="set-sec"><h3>📆 휴대폰 달력 연동</h3>
        <p class="hint">가족 일정을 휴대폰 기본 달력에서도 보게 해요(보기 전용, 몇 시간마다 저절로 새로 받아요). 고치는 건 이 앱에서 해요.</p>
        <button type="button" class="btn wide" data-act="ics">구독 주소와 연결 방법 보기</button></section>`
          : ""
      }
      <section class="set-sec feat-sec">
        <h3>🧩 기능·탭 보이기</h3>
        ${
          admin
            ? `<p class="hint">켜고 끄는 기능이에요. 꺼 두면 화면에서 사라지고, 켜면 바로 나타나요. 기록은 지워지지 않아요.</p>
        <div class="feat-list">${FEATURES.filter((f) => !f.hide || feat(f.k))
          .map(
            (f) =>
              `<label class="check feat-row"><input type="checkbox" data-feat="${f.k}"${feat(f.k) ? " checked" : ""}> <span><b>${f.t}</b><small>${f.d}${f.more ? ` <a href="#" data-feat-more="${f.k}">${f.more}</a>` : ""}</small></span></label>`,
          )
          .join("")}</div>
        <h4 class="feat-h">가족 기본 탭</h4>
        <p class="hint">가족 모두에게 보이는 탭이에요. 일정/가계부 탭은 항상 보여요.</p>
        <div class="feat-list tabs">${Object.entries(TAB_NAMES)
          .map(
            ([k, t]) =>
              `<label class="check"><input type="checkbox" data-famtab="${k}"${famTabs().has(k) ? "" : " checked"}> ${t}</label>`,
          )
          .join("")}</div>`
            : ""
        }
        <h4 class="feat-h">내 탭 (이 휴대폰만)</h4>
        <p class="hint">나만 다르게 보고 싶을 때 써요. ${storageGet("my_tabs_hidden", "") ? '<button type="button" class="btn small" data-act="mytabs-reset">가족 기본으로 되돌리기</button>' : "지금은 가족 기본을 따라요."}</p>
        <div class="feat-list tabs">${Object.entries(TAB_NAMES)
          .map(
            ([k, t]) =>
              `<label class="check"><input type="checkbox" data-mytab="${k}"${hiddenTabs().has(k) ? "" : " checked"}> ${t}</label>`,
          )
          .join("")}</div>
      </section>
      <section class="set-sec">
        <h3>화면 모드</h3>
        <div class="theme-seg" role="group" aria-label="화면 모드">${[
          ["auto", "휴대폰 설정 따라"],
          ["light", "☀️ 라이트"],
          ["dark", "🌙 다크"],
        ]
          .map(
            ([k, t]) =>
              `<button type="button" data-theme-set="${k}" aria-pressed="${(storageGet("theme", "") || "auto") === k}">${t}</button>`,
          )
          .join("")}</div>
        <p class="hint">이 휴대폰(브라우저)에만 적용돼요.</p>
      </section>
      ${
        store.me.member_id
          ? `<section class="set-sec">
        <h3>내 휴대폰 연결 (동선·헬스)</h3>
        <button type="button" class="btn wide" data-act="device">📱 연결 방법과 내 키 보기</button>
        <p class="hint">OwnTracks(동선)와 HC Webhook(수면·걸음)을 내 휴대폰에 설정하는 방법이에요. 연결하면 내 기록은 나만 봐요.</p>
      </section>`
          : ""
      }
      <section class="set-sec">
        <h3>로그인한 계정</h3>
        <p>${esc(loginLabel(store.me) || store.me.name || "-")}</p>
        <p class="hint">${esc(myRole)}</p>
      </section>
      ${
        admin
          ? `<section class="set-sec">
        <h3>여는 그림</h3>
        <p class="hint">앱을 열 때 잠깐 보이는 그림이에요. 여러 장 넣어 두면 열 때마다 한 장씩 골라서 보여 줘요. 비워 두면 기본 그림이 나와요.</p>
        <div class="splash-list" style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 10px"></div>
        <button type="button" class="btn wide" data-act="splash-add">+ 사진 넣기 (여러 장)</button>
      </section>`
          : ""
      }
      <section class="set-sec">
        <h3>앱 버전</h3>
        ${window.LifeLogApp ? `<button type="button" class="btn wide" data-act="app-settings" style="margin-bottom:8px">📱 휴대폰 앱 설정 (글자 크기·위치 기록·볼륨키 출퇴근·위젯)</button>` : /Android/i.test(navigator.userAgent) ? `<a class="btn wide primary" href="/api/app/apk" download="LifeLog.apk" style="margin-bottom:6px;display:block;text-align:center;text-decoration:none">📱 안드로이드 앱 받기 (위젯·볼륨키 출퇴근)</a><p class="muted" style="margin:0 0 10px;font-size:12px">받은 파일을 눌러 설치하세요. 'Play 프로텍트' 경고가 뜨면 '세부정보 → 무시하고 설치'를 누르면 돼요.</p>` : ""}
        <div class="ver-list" style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px">
          <span>화면</span><b>${esc(APP_VERSION)}</b>
          <span>서버 (api)</span><b>${esc(store.version || "-")}</b>
          <span>위치·헬스 수신 (track)</span><b class="ver-track">확인 중…</b>
          ${window.LifeLogApp ? `<span>휴대폰 앱</span><b class="ver-apk">${esc(String(window.LifeLogApp.version()))}</b>` : ""}
          ${admin ? '<span>Cloudflare 계정 ID</span><b class="ver-acct" style="word-break:break-all;font-weight:600">확인 중…</b>' : ""}
          ${store.session && store.session.exp ? `<span>로그인 유지 (API)</span><b>${loginSpan(store.session)}${store.session.app ? ` <small>앱 ${esc(store.session.app)}</small>` : ""}</b><span>로그인 유지 (첫 화면)</span><b class="ver-page">확인 중…</b>` : ""}
        </div>
        <p class="hint ver-note">${store.version && store.version !== APP_VERSION ? "⚠️ 화면과 서버 버전이 달라요. R2에 올린 뒤 배포를 눌렀는지, 앱을 새로고침했는지 확인해 주세요." : "화면과 서버가 같으면 잘 올라간 거예요. 수신 Worker는 바뀐 때만 배포해서 날짜가 더 예전일 수 있어요."}</p>
      </section>
      ${admin ? '<section class="set-sec bug-sec" hidden><h3>📮 받은 버그 신고</h3><div class="bug-box"></div></section>' : ""}
      ${admin ? '<section class="set-sec cu-sec"><h3>🎨 내 맞춤</h3><div class="cu-box"><p class="hint">확인 중…</p></div></section>' : ""}
      <section class="set-sec rep-sec"><button type="button" class="btn wide" data-act="report">💬 문제·제안 보내기</button></section>`;
    foldSettings(sheet.body);
    import("./mine.js")
      .then((m) => {
        const cb = $(".cu-box", sheet.body);
        if (cb) m.mountCustomBox(cb);
        const bs = $(".bug-sec", sheet.body);
        if (bs) m.mountBugsSec(bs);
        const more = $(".set-more-body", sheet.body) || sheet.body;
        m.renderCustomSettings(more);
      })
      .catch(() => {});
    simplifySettings(sheet.body);
    drawSplash();
    // 휴대폰 앱 최신 버전·계정 ID (자동 업데이트 설정에 써요)
    api(
      window.LifeLogApp && typeof window.LifeLogApp.healthSync === "function"
        ? "/app/version?app=family"
        : "/app/version",
    )
      .then((v) => {
        const ap = $(".ver-apk", sheet.body);
        if (ap && v.version) {
          const cur = String(window.LifeLogApp.version());
          const code = (s) =>
            Number(
              String(s || "")
                .split(".")
                .pop(),
            ) || 0;
          if (code(v.version) > code(cur)) {
            ap.innerHTML = `${esc(cur)} <button type="button" class="btn small primary" data-act="apk-install" style="margin-left:6px">최신 ${esc(v.version)} 설치</button>`;
          } else ap.textContent = `${cur} (최신이에요)`;
        }
        const ac = $(".ver-acct", sheet.body);
        if (ac) ac.textContent = v.acct || "서버 설정에 CF_ACCOUNT_ID가 없어요";
      })
      .catch(() => {});
    // 위치·헬스 수신 Worker 버전 (다른 주소라 직접 물어봐요)
    {
      const tb = trackBase();
      const el = $(".ver-track", sheet.body);
      fetch(`${tb}/version`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j) => {
          el.textContent = j.version || "-";
          // 수신 Worker는 바뀔 때만 배포해서 버전이 앞 둘보다 예전일 수 있어요 (정상)
        })
        .catch(() => {
          el.textContent = "예전 버전 (배포 필요)";
        });
    }
    if (showMoney && canEdit) renderAccountsSection($(".acct-sec", sheet.body), () => refresh());
    if (admin) loadDeployStatus($(".deploy-status", sheet.body));
    if (admin) loadAlerts($(".alert-box", sheet.body));
    // 첫 화면(index.html) 쪽 로그인도 확인: API와 다른 Access 앱이 지키면 시간이 다를 수 있어요
    const vp = $(".ver-page", sheet.body);
    if (vp)
      fetch("/", { method: "HEAD", cache: "no-store", credentials: "same-origin" })
        .then((res) => {
          const se = JSON.parse(res.headers.get("x-access-session") || "{}");
          vp.innerHTML = se.exp ? `${loginSpan(se)}${se.app ? ` <small>앱 ${esc(se.app)}</small>` : ""}` : "알 수 없음";
        })
        .catch(() => (vp.textContent = "알 수 없음"));
    if (admin) loadUsage($(".usage-box", sheet.body));
    if ($(".kn-box", sheet.body))
      import("./kidsnote.js")
        .then((m) => m.mountKidsnoteSettings($(".kn-box", sheet.body)))
        .catch((err) => ($(".kn-box", sheet.body).textContent = err.message));
    if ($(".sf-box", sheet.body))
      import("./smsformats.js")
        .then((m) => m.mountSmsFormats($(".sf-box", sheet.body)))
        .catch((err) => ($(".sf-box", sheet.body).textContent = err.message));
    if ($(".fam-box", sheet.body))
      import("./family.js")
        .then((m) => m.mountFamilyLogin($(".fam-box", sheet.body), { onChange: render }))
        .catch((err) => ($(".fam-box", sheet.body).textContent = err.message));
    if ($(".kakao-box", sheet.body))
      import("./popups.js")
        .then((m) => m.mountKakao($(".kakao-box", sheet.body)))
        .catch((err) => ($(".kakao-box", sheet.body).textContent = err.message));
  };
  sheet.body.addEventListener("click", async (e) => {
    const th = e.target.closest("[data-theme-set]");
    if (th) {
      const k = th.dataset.themeSet;
      storageSet("theme", k === "auto" ? "" : k);
      if (k === "auto") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = k;
      $$("[data-theme-set]", sheet.body).forEach((b) => b.setAttribute("aria-pressed", String(b === th)));
      return;
    }
    if (e.target.closest('[data-act="ics"]')) return openIcs();
    if (e.target.closest('[data-act="wizard"]'))
      return import("./wizard.js").then((m) => m.openWizard()).catch((err) => toast(err.message));
    if (e.target.closest('[data-act="backup"]'))
      return import("./backup.js").then((m) => m.openBackup()).catch((err) => toast(err.message));
    if (e.target.closest('[data-feat-more="stats"]')) {
      e.preventDefault();
      try {
        const r = await api("/stats/preview");
        const box = document.createElement("div");
        box.innerHTML = `<p class="hint">켜 두면 하루 한 번 아래 내용만 보내요.${r.url ? "" : " (이 설치에는 받는 곳이 정해져 있지 않아서 실제로는 보내지 않아요.)"}</p><pre class="stats-pre">${esc(JSON.stringify(r.payload, null, 2))}</pre>
          <p class="hint">id는 설치할 때 만든 무작위 번호라 누구인지 알 수 없어요. members=구성원 수, linked=기기 연결한 사람 수, active=어제·오늘 쓴 사람 수.</p>`;
        openSheet({ title: "보내는 내용", body: box });
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (e.target.closest('[data-act="mytabs-reset"]')) {
      storageSet("my_tabs_hidden", "");
      if (window.__applyTabs) window.__applyTabs();
      return render();
    }
    if (e.target.closest('[data-act="app-check"]')) {
      try {
        window.LifeLogApp.openChecklist();
      } catch {}
      return;
    }
    if (e.target.closest('[data-act="report"]')) {
      import("./mine.js").then((m) => m.openReport());
      return;
    }
    if (e.target.closest('[data-act="app-settings"]')) {
      try {
        window.LifeLogApp.openSettings();
      } catch {}
      return;
    }
    const sdel = e.target.closest('[data-act="splash-del"]');
    if (sdel) {
      const list = splashIds().filter((x) => x !== sdel.dataset.id);
      store.settings = await api("/settings", send("PUT", { splash_imgs: JSON.stringify(list) }));
      drawSplash();
      return;
    }
    const sadd = e.target.closest('[data-act="splash-add"]');
    if (sadd) {
      const med = await import("./med.js");
      const files = await med.pickFiles({ multiple: true });
      if (!files.length) return;
      uploadPlan(files.length * 2, "여는 그림 올리는 중");
      await busy(sadd, async () => {
        const list = splashIds();
        for (let i = 0; i < files.length && list.length < 30; i++) {
          sadd.textContent = `올리는 중 ${i + 1}/${files.length}`;
          try {
            const up = await med.uploadPhoto("splash-img", files[i], 1600);
            list.push(up.id);
          } catch (err) {
            toast(err.message);
          }
        }
        store.settings = await api("/settings", send("PUT", { splash_imgs: JSON.stringify(list) }));
        drawSplash();
        toast(`여는 그림 ${list.length}장이에요. 다음에 앱을 열 때부터 한 장씩 골라 보여 줘요.`);
      });
      return;
    }
    const sync = e.target.closest('[data-act="sheet-sync"]');
    if (sync) {
      try {
        await busy(sync, async () => {
          let r = null;
          let n = 0;
          for (let part = 1; part <= (r ? r.parts : 3); part++) {
            sync.textContent = `저장 중... (${part}/${r ? r.parts : 3})`;
            r = await api(`/sheets/sync?part=${part}`, send("POST", {}));
            n += Object.keys(r.counts || {}).length;
          }
          store.settings = { ...store.settings, sheet_synced_at: r.syncedAt };
          toast(`구글 시트에 저장했어요 (탭 ${n}개)`);
        });
        render();
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    if (e.target.closest('[data-act="apk-install"]')) {
      closeSheet(sheet);
      if (window.__checkAppUpdate) window.__checkAppUpdate(true, true);
      return;
    }
    if (e.target.closest('[data-act="device"]')) return import("./devsetup.js").then((x) => x.openDeviceSetup({}));
    if (store.me.admin || store.me.sub) {
      if (e.target.closest('[data-act="add-member"]')) return openMemberForm(null, render);
      const bm = e.target.closest("[data-member]");
      if (bm) return openMemberForm(memberById(bm.dataset.member), render);
    }
    if (!store.me.admin) return;
    const zu = e.target.closest('[data-act="zip-update"]');
    if (zu) return zipUpdate(zu, $(".deploy-status", sheet.body));
    const gu = e.target.closest('[data-act="gh-update"]');
    if (gu) {
      const note = $(".gh-note", sheet.body);
      try {
        const v = await busy(gu, () => api("/update/check"));
        const rb = '<button type="button" class="btn small" data-act="gh-rollback">바로 전 버전으로 되돌리기</button>';
        if (v.personal)
          return (note.innerHTML = `🏠 우리 집 전용 서버예요 (지금 ${esc(v.current)}). 받은 update zip을 아래 <b>📦 업데이트 zip 직접 올리기</b>로 올려 주세요. ${rb}`);
        const autoRow = $(".upd-auto-row", sheet.body);
        if (autoRow) {
          autoRow.hidden = false;
          $("input", autoRow).checked = !!v.auto;
        }
        const waitTxt =
          v.pending && v.pending.length
            ? `<div class="upd-wait">🕒 더 새 버전 <b>${esc(v.pending[0].v)}</b>은 사흘 동안 지켜보는 중이에요${v.waitUntil ? ` (${esc(updDay(v.waitUntil))}부터 권해요)` : ""}. <button type="button" class="btn small" data-act="gh-now">기다리지 않고 지금 올리기</button><details><summary>바뀐 점 미리 보기</summary>${changesHtml(v.pending)}</details></div>`
            : "";
        if (!v.latest)
          return (note.innerHTML =
            v.newest || waitTxt
              ? `✅ 지금 버전 ${esc(v.current)}. ${waitTxt} ${rb}`
              : `✅ 지금이 최신이에요 (${esc(v.current)}). ${rb}`);
        note.innerHTML = `🆕 새 서버 <b>${esc(v.latest)}</b> (지금 ${esc(v.current)})${changesHtml(v.changes)}${waitTxt}`;
        return runServerUpdate(v, gu, $(".deploy-status", sheet.body), note);
      } catch (err) {
        note.textContent = `❌ ${err.message}`;
      }
      return;
    }
    const gn = e.target.closest('[data-act="gh-now"]');
    if (gn) {
      const note = $(".gh-note", sheet.body);
      try {
        const v = await busy(gn, () => api("/update/check?now=1"));
        if (!v.latest) return toast("올릴 새 버전이 없어요.");
        return runServerUpdate(v, gn, $(".deploy-status", sheet.body), note);
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    if (e.target.closest('[data-act="gh-rollback"]')) {
      if (
        !(await confirmSheet(
          "마지막 업데이트 전으로 되돌릴까요?\n그때 바뀐 화면 파일과 서버를 함께 돌려놓아요. 기록(데이터)은 그대로예요.",
          { ok: "되돌리기", danger: true },
        ))
      )
        return;
      try {
        const r = await api("/update/rollback", send("POST", { target: "all" }));
        if (r && r.errs && r.errs.length) toast(`일부만 되돌렸어요: ${r.errs.join(", ")}`, { sticky: true });
        else toast("되돌렸어요. 잠시 뒤 새로고침할게요.");
        setTimeout(() => location.reload(), 2500);
      } catch (err) {
        toast(err.message, { sticky: true });
      }
      return;
    }
    const dep = e.target.closest("[data-deploy]");
    if (dep) return runDeploy(dep, $(".deploy-status", sheet.body));
  });
  sheet.body.addEventListener("change", async (e) => {
    const ua = e.target.closest('[data-act="upd-auto"]');
    if (ua) {
      try {
        await api("/update/auto", send("PUT", { on: ua.checked }));
        toast(
          ua.checked
            ? "자동 업데이트를 켰어요. 새 버전이 사흘 동안 문제없으면 저절로 올려요."
            : "자동 업데이트를 껐어요.",
        );
      } catch (err) {
        ua.checked = !ua.checked;
        toast(err.message, { sticky: true });
      }
      return;
    }
    const fe = e.target.closest("[data-feat], [data-famtab]");
    if (fe) {
      const body = {};
      if (fe.dataset.feat) body[fe.dataset.feat] = fe.checked;
      else
        body.tabs_hidden = $$("[data-famtab]", sheet.body)
          .filter((x) => !x.checked)
          .map((x) => x.dataset.famtab);
      try {
        store.settings = await api("/features", send("PUT", body));
        toast(fe.checked ? "켰어요" : "껐어요");
        if (window.__applyTabs) window.__applyTabs();
        // 내 탭을 따로 정하지 않았으면 '내 탭' 체크도 가족 기본에 맞춰요
        if (!storageGet("my_tabs_hidden", ""))
          $$("[data-mytab]", sheet.body).forEach((x) => (x.checked = !hiddenTabs().has(x.dataset.mytab)));
        refresh();
      } catch (err) {
        fe.checked = !fe.checked;
        toast(err.message);
      }
      return;
    }
    const mt = e.target.closest("[data-mytab]");
    if (mt) {
      storageSet(
        "my_tabs_hidden",
        JSON.stringify(
          $$("[data-mytab]", sheet.body)
            .filter((x) => !x.checked)
            .map((x) => x.dataset.mytab),
        ),
      );
      if (window.__applyTabs) window.__applyTabs();
      return;
    }
    if (e.target.name !== "cycle" && e.target.name !== "cycle_end") return;
    const v = Number($('[name="cycle"]', sheet.body).value);
    const end = $('[name="cycle_end"]', sheet.body).value;
    try {
      store.settings = await api("/settings", send("PUT", { card_cycle_start: v, card_cycle_end: end }));
      render();
      toast("카드 정산 기간을 바꿨어요");
      refresh();
    } catch (err) {
      toast(err.message);
    }
  });
  await render();
}

// 💰 한 달 예산 정하기 (가계부 권한이 있는 사람)
function openBudget() {
  const cur = Number(store.settings && store.settings.budget_month) || 0;
  const f = document.createElement("form");
  f.className = "form";
  f.innerHTML = `<label class="field"><span>한 달 예산 (원)</span><input name="b" class="money" inputmode="numeric" value="${cur ? won(cur) : ""}" placeholder="예: 2,500,000"></label>
    <p class="hint">카드로 쓴 돈과 계좌에서 쓴 돈을 더해서 셈해요. 카드값이 통장에서 빠져나가는 건 두 번 세지 않아요. 0이나 빈칸으로 저장하면 예산을 지워요.</p>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row"><button type="submit" class="btn primary">저장</button></div>`;
  const sheet = openSheet({ title: "💰 한 달 예산", body: f });
  f.elements.b.addEventListener("input", (e) => {
    const n = Number(String(e.target.value).replace(/[^\d]/g, "")) || 0;
    e.target.value = n ? won(n) : "";
  });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = Number(String(f.elements.b.value).replace(/[^\d]/g, "")) || 0;
    try {
      store.settings = await api("/settings", send("PUT", { budget_month: n ? String(n) : "" }));
      closeSheet(sheet);
      toast(n ? `예산을 ${won(n)}원으로 정했어요` : "예산을 지웠어요");
      renderSums();
    } catch (err) {
      showFormError(f, err.message);
    }
  });
}

// 휴대폰 달력 구독 주소 (ICS)
async function openIcs() {
  let r;
  try {
    r = await api("/ics");
  } catch (err) {
    return toast(err.message);
  }
  const box = document.createElement("div");
  box.className = "ics-box";
  const draw = () => {
    box.innerHTML = `<p class="hint">이 주소를 아는 사람은 가족 일정을 볼 수 있어요. 가족에게만 알려 주세요.</p>
      <div class="ics-url">${esc(r.url)}</div>
      <div class="btn-row"><button type="button" class="btn" data-act="copy">주소 복사</button><a class="btn primary" href="${esc(r.webcal)}">달력 앱으로 열기</a></div>
      <h4>📱 아이폰</h4><p>위의 <b>달력 앱으로 열기</b> → <b>구독</b>을 누르면 끝이에요. (또는 설정 → 캘린더 → 계정 → 계정 추가 → 기타 → 구독 캘린더 추가에 주소 붙여넣기)</p>
      <h4>🤖 삼성 캘린더·구글 캘린더</h4><p>휴대폰 앱에서는 주소로 추가하는 메뉴가 없어서, <b>컴퓨터(또는 휴대폰 크롬의 '데스크톱 사이트')</b>에서 한 번만 해 주세요.</p>
      <ol><li>calendar.google.com 열기 → 왼쪽 <b>다른 캘린더 ＋</b> → <b>URL로 추가</b></li><li>복사한 주소 붙여넣기 → <b>캘린더 추가</b></li><li>휴대폰 구글 캘린더(또는 삼성 캘린더의 구글 계정)에 몇 분 뒤 나타나요. 안 보이면 구글 캘린더 앱 → 설정에서 그 캘린더의 <b>동기화</b>를 켜 주세요.</li></ol>
      <p class="hint">구글은 몇 시간에 한 번씩만 새로 받아서, 방금 바꾼 일정은 늦게 보일 수 있어요. 음력 일정은 올해 앞뒤 몇 해만 양력 날짜로 들어가요.</p>
      ${store.me.admin ? '<button type="button" class="btn wide danger" data-act="reset">주소 바꾸기 (예전 주소는 끊겨요)</button>' : ""}`;
  };
  draw();
  openSheet({ title: "휴대폰 달력 연동", body: box });
  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="copy"]')) {
      try {
        await navigator.clipboard.writeText(r.url);
        toast("주소를 복사했어요");
      } catch {
        prompt("길게 눌러 복사하세요", r.url);
      }
    }
    if (e.target.closest('[data-act="reset"]')) {
      if (
        !(await confirmSheet("구독 주소를 바꿀까요? 예전 주소로 구독한 달력은 더 이상 새로 받지 못해요.", {
          ok: "바꾸기",
          danger: true,
        }))
      )
        return;
      try {
        r = await api("/ics", send("POST", {}));
        draw();
        toast("새 주소를 만들었어요. 달력에 다시 추가해 주세요.");
      } catch (err) {
        toast(err.message);
      }
    }
  });
}

// ⚙ 기능 켜기·끄기 목록 (hide: 이 설치에서 기본으로 켜진 경우에만 보여요)
const FEATURES = [
  { k: "kidsnote", t: "🏫 키즈노트", d: "어린이집·유치원 알림장과 사진을 달력에 모아 봐요. 키즈노트 계정이 필요해요." },
  {
    k: "ics",
    t: "📆 휴대폰 달력 연동",
    d: "가족 일정을 휴대폰 기본 달력(삼성·구글·아이폰)에서도 보게 구독 주소를 만들어요. 보기 전용이에요.",
  },
  { k: "budget", t: "💰 가계부 예산", d: "한 달 예산을 정하면 얼마 남았는지 가계부에 보여 줘요." },
  {
    k: "samsung",
    t: "🏢 삼성전자 기능",
    d: "삼성전자 직원용: 근무시간 달력·출퇴근 자동 기록·급여 명세서·의료비 회사 청구. 다른 회사는 맞지 않아요.",
  },
  {
    k: "remind",
    t: "🔔 일정 알림",
    d: "일정마다 알림 시간을 고르면 그때 카톡으로 알려 줘요. 받을 사람은 ⚙ → 카톡 월간 요약에서 카카오 연결을 해 두면 돼요.",
  },
  {
    k: "stats",
    t: "📈 익명 사용 통계 보내기",
    d: "앱을 더 좋게 만들 수 있게 설치 수·구성원 수·켠 기능 이름만 하루 한 번 만든 사람에게 보내요. 이름·기록·위치·금액은 절대 보내지 않아요.",
    more: "보내는 내용 보기",
  },
];
const famTabs = () => {
  try {
    return new Set(JSON.parse((store.settings && store.settings.tabs_hidden) || "[]"));
  } catch {
    return new Set();
  }
};

const cycleEndText = (d) => (d === 1 ? "~ 전월 말일" : `~ 이번 달 ${d - 1}일`);

function holidayStatus(h) {
  if (h.source === "api")
    return `공공데이터포털 특일 정보로 표시하고 있어요. 새로 지정되는 임시공휴일도 자동으로 반영돼요.${h.error ? ` (최근 갱신 실패: ${h.error})` : ""}`;
  if (store.features && store.features.holidayApi)
    return `공공데이터포털 연결에 실패해서 기본 계산으로 표시하고 있어요. 인증키를 막 발급받았다면 1~2시간 뒤 다시 확인해 주세요. (${h.error || "응답 없음"})`;
  return "기본 계산(설·추석·대체공휴일, 알려진 선거일 포함)으로 표시하고 있어요. 새로 지정되는 임시공휴일까지 자동으로 받으려면 공공데이터포털 인증키를 HOLIDAY_API_KEY로 등록하세요.";
}

function openMemberForm(m, onSaved) {
  const editing = !!m;
  const isAdminMember = !!(m && m.email && m.email === store.me.email && store.me.admin); // 관리자 본인
  const st = {
    emoji: m ? m.emoji : "🙂",
    color: m ? m.color : MEMBER_COLORS[store.members.length % MEMBER_COLORS.length],
  };
  const f = document.createElement("form");
  f.className = "form";
  f.noValidate = true;
  f.innerHTML = `
    <label class="field"><span>이름</span><input name="name" maxlength="20" value="${esc(m ? m.name : "")}" placeholder="예: 할머니, 할아버지" autocomplete="off"></label>
    <div class="field"><span>이모티콘</span><div class="emoji-grid small">${MEMBER_EMOJIS.map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}">${x}</button>`).join("")}</div>
      <label class="emoji-custom"><span>직접 입력</span><input name="emoji" maxlength="8" value="${esc(st.emoji)}"></label></div>
    <div class="field"><span>색깔</span><div class="swatches">${MEMBER_COLORS.map((c) => `<button type="button" class="swatch" data-color="${c}" style="--c:${c}" aria-label="색 ${c}"></button>`).join("")}</div></div>
    ${
      m && loginLabel(m)
        ? `<label class="field"><span>로그인 이메일 (예전 Access 방식)</span><input name="email" type="email" maxlength="120" value="${esc(loginLabel(m))}" autocomplete="off">
      <small class="hint">Cloudflare Access로 들어올 때만 써요. QR 로그인만 쓰면 비워 둬도 돼요.</small></label>`
        : '<input type="hidden" name="email" value="">'
    }
    ${
      editing && (store.me.admin || store.me.sub)
        ? `<div class="field"><span>로그인</span><button type="button" class="btn" data-act="invite">📷 이 사람 초대 QR 보여 주기</button>
      <small class="hint">그 사람 휴대폰 카메라로 찍으면 바로 들어와요. 휴대폰이 없는 어린 아이는 안 해도 돼요.</small></div>`
        : ""
    }
    <div class="field"><span>할 수 있는 것</span>
      <label class="check"><input type="checkbox" name="perm_edit"${isAdminMember || (m && m.perm_edit) ? " checked" : ""}${isAdminMember ? " disabled" : ""}> 기록하기 (일정·장소·가계부를 등록·수정·삭제)</label>
      <label class="check"><input type="checkbox" name="perm_ledger"${isAdminMember || (m && m.perm_ledger) ? " checked" : ""}${isAdminMember ? " disabled" : ""}> 가계부 (금액·합계·카드정산)</label>
      <label class="check"><input type="checkbox" name="perm_family"${isAdminMember || (m && m.perm_family) ? " checked" : ""}${isAdminMember ? " disabled" : ""}> 부모 — 아이들 동선 보기 (이 칸이 꺼진 구성원 = 아이)</label>
      <small class="hint">${isAdminMember ? "관리자는 항상 모두 할 수 있어요." : "기록하기를 끄면 이 사람은 보기만 할 수 있어요. 가계부를 끄면 그 정보는 화면에도, 서버에서도 이 사람에게 내려가지 않아요. 근무 달력은 관리자만 봐요."}</small></div>
    ${
      editing
        ? `<div class="field"><span>동선·헬스</span><button type="button" class="btn" data-act="device">📱 이 사람 휴대폰 연결 정보${m.dev_key ? " (연결 키 있음)" : ""}</button>
      <small class="hint">이 사람 휴대폰에 OwnTracks·HC Webhook을 설정할 때 쓰는 값이에요. 연결하면 그 사람 동선·헬스는 그 사람만 봐요.</small></div>`
        : ""
    }
    <label class="field"><span>생일 (선택, 양력)</span><input name="birth" type="date" value="${esc(m ? m.birth : "")}"></label>
    <label class="field"><span>보이는 순서</span><input name="sort" type="number" inputmode="numeric" min="0" max="99" value="${esc(m ? m.sort : store.members.length + 1)}"></label>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ""}<button type="submit" class="btn primary">저장</button></div>
    ${editing && store.me.admin ? `<section class="act-sec"><h3>최근 활동 <small class="hint">관리자만 보여요</small></h3><div class="act-list">${m.email ? '<p class="hint">불러오는 중…</p>' : '<p class="hint">아직 로그인한 적이 없어서 기록이 없어요.</p>'}</div></section>` : ""}`;
  const sheet = openSheet({ title: editing ? "구성원 수정" : "구성원 추가", body: f });
  if (editing && store.me.admin && m.email) loadActivity($(".act-list", f), m.email);
  const sync = () => {
    $$(".emoji-btn", f).forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.emoji === f.elements.emoji.value.trim())),
    );
    $$(".swatch", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === st.color)));
  };
  f.addEventListener("click", async (e) => {
    if (m && e.target.closest('[data-act="invite"]'))
      return import("./family.js").then((x) => x.showInviteQr(m, "main"));
    if (m && e.target.closest('[data-act="device"]'))
      return import("./devsetup.js").then((x) => x.openDeviceSetup({ member: m.id, name: m.name }));
    const em = e.target.closest(".emoji-btn");
    if (em) {
      f.elements.emoji.value = em.dataset.emoji;
      return sync();
    }
    const sw = e.target.closest(".swatch");
    if (sw) {
      st.color = sw.dataset.color;
      return sync();
    }
    if (e.target.closest('[data-act="delete"]')) {
      const ok = await confirmSheet(
        `'${m.name}'을(를) 구성원에서 삭제할까요?\n· 일정·가계부·사진 같은 가족 기록은 남아요 (일정은 '가족'으로 보여요).\n· 이 사람의 동선·헬스 기록과 연결된 기기는 지워지고, 되돌릴 수 없어요.`,
        { ok: "삭제", danger: true },
      );
      if (!ok) return;
      try {
        await api(`/members/${encodeURIComponent(m.id)}`, { method: "DELETE" });
        await afterMemberChange(sheet, onSaved);
      } catch (err) {
        showFormError(f, err.message);
      }
    }
  });
  f.elements.emoji.addEventListener("input", sync);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = f.elements.name.value.trim();
    if (!name) return showFormError(f, "이름을 입력해 주세요.");
    const payload = {
      name,
      emoji: f.elements.emoji.value.trim() || "🙂",
      color: st.color,
      email: f.elements.email.value.trim(),
      birth: f.elements.birth.value,
      sort: Number(f.elements.sort.value) || 50,
      perm_edit: isAdminMember || f.elements.perm_edit.checked,
      perm_ledger: isAdminMember || f.elements.perm_ledger.checked,
      perm_family: isAdminMember || f.elements.perm_family.checked,
    };
    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      try {
        if (editing) await api(`/members/${encodeURIComponent(m.id)}`, send("PUT", payload));
        else await api("/members", send("POST", payload));
        await afterMemberChange(sheet, onSaved);
      } catch (err) {
        showFormError(f, err.message);
      }
    });
  });
  sync();
}

async function afterMemberChange(sheet, onSaved) {
  await loadBootstrap();
  closeSheet(sheet);
  toast("저장했어요");
  if (onSaved) await onSaved();
  dataChanged("all");
}