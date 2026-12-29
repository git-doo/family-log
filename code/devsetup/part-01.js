// devsetup.js — 조각 1 (읽기용으로 편 사본. 원본: server/devsetup.js)
// 이 조각의 이름들: CSS, openDeviceSetup

// 나의 기록장 — 휴대폰 연결 안내 (devsetup.js)
// 가족마다 자기 휴대폰의 OwnTracks(동선)·HC Webhook(헬스)을 이 앱에 연결하는 방법과 값을 보여줘요.
import { esc, api, send, injectStyle, toast, openSheet, store, busy } from "./core.js";
import { trackBase } from "./config.js";

const CSS = `
.dv{display:grid;gap:14px}
.dv h3{margin:0;font-size:16px}
.dv ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px;line-height:1.5}
.dv .kv{display:grid;gap:6px;margin:6px 0 0}
.dv .kv div{display:flex;align-items:center;gap:8px;border:1px solid var(--rule);border-radius:10px;padding:8px 10px;background:var(--paper)}
.dv .kv small{flex:none;width:76px;color:var(--ink-3);font-size:12px}
.dv .kv code{flex:1;min-width:0;overflow-wrap:anywhere;font-size:13px;font-family:ui-monospace,monospace;color:var(--ink)}
.dv .kv button{flex:none;appearance:none;border:1px solid var(--rule-strong);background:var(--sheet);color:var(--ink);border-radius:8px;min-height:32px;padding:0 10px;font:inherit;font-size:12px;cursor:pointer}
.dv .card{border:1px solid var(--rule);border-radius:12px;padding:12px;background:var(--sheet)}
.dv details.card > summary{list-style:none;cursor:pointer}
.dv details.card > summary::-webkit-details-marker{display:none}
.dv details.card > summary h3::after{content:' ▾';color:var(--ink-3);font-size:13px}
.dv details.card[open] > summary h3::after{content:' ▴'}
.dv details.card[open] > summary{margin-bottom:8px}
.dv small{color:var(--ink-3)}
.dv .vt{width:100%;border-collapse:collapse;margin:6px 0;font-size:13px}
.dv .vt th,.dv .vt td{border:1px solid var(--rule);padding:5px 7px;text-align:left;vertical-align:top}
.dv .vt th{background:var(--paper);font-weight:600;color:var(--ink-2)}
.dv code{font-family:ui-monospace,monospace;font-size:12px}
.dv .warn{font-size:13px;color:var(--ink-2);background:var(--paper);border-radius:10px;padding:10px}
`;

// member: 구성원 id (없으면 나), name: 보여줄 이름
export async function openDeviceSetup({ member = "", name = "" } = {}) {
  injectStyle("devsetup-css", CSS);
  let info;
  try {
    info = await api("/devkey", send("POST", member ? { member } : {}));
  } catch (err) {
    return toast(err.message);
  }
  const box = document.createElement("div");
  box.className = "dv";
  const draw = () => {
    const base = trackBase();
    const row = (label, val) =>
      `<div><small>${label}</small><code>${esc(val)}</code><button type="button" data-copy="${esc(val)}">복사</button></div>`;
    const tbl = (rows) =>
      `<table class="vt"><thead><tr><th>항목</th><th>넣을 값</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</tbody></table>`;
    box.innerHTML = `
      <p class="warn">${esc(name || store.me.name || "")}님 휴대폰에서 아래 순서대로 하면, 그 휴대폰의 <b>동선</b>과 <b>헬스(수면·걸음·심박·체중)</b>가 우리 앱에 자동으로 들어와요. 각 단계를 눌러 펼쳐 보세요. 아래 값(특히 Password·키)은 비밀번호와 같으니 다른 사람에게 보내지 마세요.</p>

      <details class="card" open><summary><h3>① 동선 — OwnTracks 설치·연결</h3></summary>
        <ol>
          <li><b>Play 스토어</b>에서 <b>OwnTracks</b>를 검색해 설치해요 (무료).</li>
          <li>처음 열면 권한을 물어요. <b>위치 → '항상 허용'</b>, <b>알림 → 허용</b>을 골라요.<br><small>잘못 골랐으면: 휴대폰 설정 → 애플리케이션 → OwnTracks → 권한 → 위치 → <b>항상 허용</b></small></li>
          <li>앱 <b>왼쪽 위 ☰(줄 세 개)</b> → <b>Preferences</b>(환경설정/설정) → <b>Connection</b>(연결)을 눌러요.</li>
          <li><b>Mode</b>(모드)를 눌러 <b>HTTP</b>를 골라요.</li>
          <li>같은 화면에서 아래 값을 넣어요 (오른쪽 <b>복사</b> 버튼 → 칸을 길게 눌러 붙여넣기).
            ${tbl([
              ["<b>Host</b> (호스트, URL)", "아래 URL"],
              ["<b>Identification → Username</b> (사용자 이름)", "아래 Username"],
              ["<b>Identification → Password</b> (비밀번호)", "아래 Password"],
              ["Identification → Device ID (기기 ID)", "아무 이름 (예: phone)"],
              ["Identification → Tracker ID", "이니셜 2글자 (예: jr)"],
            ])}
          </li>
        </ol>
        <div class="kv">${row("URL", `${base}/pub`)}${row("Username", info.member)}${row("Password", info.key)}</div>
      </details>

      <details class="card"><summary><h3>② 동선 — 정확하게 찍히게 설정</h3></summary>
        <ol>
          <li>☰ → <b>Preferences</b> → <b>Advanced</b>(고급)로 가요.</li>
          <li>아래 항목을 찾아 바꿔요 (이름이 조금 다를 수 있어요).
            ${tbl([
              ["Ignore inaccurate locations (부정확한 위치 무시)", "<b>100</b>"],
              ["Locator displacement (이동 거리)", "<b>50</b>"],
              ["Locator interval (위치 간격, 초)", "<b>30</b>"],
              ["Move mode locator interval (이동 모드 간격)", "<b>30</b> (있으면)"],
              ["Locator priority (위치 정확도)", "<b>High accuracy</b> (있으면)"],
            ])}
            <small>Advanced에 없으면: Preferences → <b>Configuration management</b>(구성 관리) → ⋮ → <b>Edit</b>에서 <code>ignoreInaccurateLocations</code>=100, <code>locatorDisplacement</code>=50, <code>locatorInterval</code>=30 을 직접 넣어요.</small></li>
          <li>지도 화면 <b>오른쪽 위 모드 아이콘</b>을 눌러 <b>Move</b>(자세히, 배터리 조금 더)로 해요. 누를 때마다 Quiet → Manual → Significant → Move 로 바뀌어요. 배터리가 걱정되면 <b>Significant</b>.</li>
          <li>휴대폰 <b>설정 → 애플리케이션 → OwnTracks → 배터리 → '제한 없음'</b>. 이걸 안 하면 폰이 앱을 재워서 동선이 끊겨요.</li>
          <li><b>확인</b>: 몇 분 걸은 뒤 우리 앱 달력 아래 <b>지도</b>에 내 동선이 보이면 돼요.</li>
        </ol>
      </details>

      <details class="card"><summary><h3>③ 헬스 — 삼성헬스가 Health Connect로 보내게 하기</h3></summary>
        <ol>
          <li><b>삼성헬스</b> → 오른쪽 위 <b>⋮</b> → <b>설정</b>으로 가요.</li>
          <li>아래 <b>개인정보</b>에서 이 네 개를 <b>모두 켜요</b> (하나라도 꺼져 있으면 자료가 안 넘어가요).
            ${tbl([
              ["건강 및 웰니스 관련 민감정보 처리에 대한 동의", "<b>켜기</b>"],
              ["생리주기 관련 민감정보 처리에 대한 동의", "<b>켜기</b>"],
              ["건강 기록 관련 민감정보 처리에 대한 동의", "<b>켜기</b>"],
              ["복약 관련 민감정보 처리에 대한 동의", "<b>켜기</b>"],
            ])}
            <small>헬스 AI·특별한 제안·마케팅은 꺼 둬도 돼요.</small></li>
          <li>같은 설정 맨 위 <b>삼성 클라우드 동기화</b>를 켜고, 그 줄을 눌러 <b>지금 동기화</b>를 눌러요.</li>
          <li>설정의 <b>연결된 앱 및 서비스 → 헬스 커넥트</b>를 눌러 <b>모두 허용</b>(읽기·쓰기 모두)을 켜요.</li>
          <li><b>휴대폰을 재시작</b>해요.</li>
          <li><b>확인</b>: 휴대폰 설정에서 <b>헬스 커넥트</b> → <b>앱 권한</b> → <b>삼성 헬스</b> → 맨 아래 <b>앱 데이터 보기</b>에 걸음 수·수면이 보이면 돼요. 수면은 연결 뒤 <b>다음 잠</b>부터 넘어와요.</li>
        </ol>
      </details>

      <details class="card"><summary><h3>④ 헬스 — HC Webhook 무료로 설치</h3></summary>
        <ol>
          <li>HC Webhook은 Play 스토어판이 유료(₩7,500)라 <b>같은 앱의 무료판</b>을 깔아요.</li>
          <li>휴대폰 <b>크롬</b>에서 <b>github.com/ImranR98/Obtainium/releases</b> 를 열어요.</li>
          <li>맨 위 최신 버전의 <b>Assets</b>를 펼쳐 <b>app-arm64-v8a-release.apk</b>를 눌러 받아요.</li>
          <li>받은 파일을 열면 '출처를 알 수 없는 앱' 창이 떠요 → <b>설정 → 이 출처 허용</b> 켜고 돌아와서 <b>설치</b>.</li>
          <li><b>Obtainium</b>을 열고 아래쪽 <b>Add App</b>(앱 추가)을 눌러요.</li>
          <li><b>App Source URL</b> 칸에 아래 주소를 붙여넣고 <b>Add</b>.<br><small>'릴리스를 찾지 못했다'고 나오면 같은 화면의 <b>Include prereleases</b>(사전 릴리스 포함)를 켜고 다시 Add.</small></li>
          <li><b>Install</b>(설치)을 누르고, 이번에도 Obtainium에 대해 <b>이 출처 허용</b>을 켜요.</li>
        </ol>
        <div class="kv">${row("주소", "https://github.com/mcnaveen/health-connect-webhook")}</div>
      </details>

      <details class="card"><summary><h3>⑤ 헬스 — HC Webhook 설정</h3></summary>
        <ol>
          <li>HC Webhook을 열고 아래쪽 <b>집</b> 탭에서 권한 허용(Grant Permissions)을 눌러 <b>모두 허용</b>해요.</li>
          <li><b>집</b> 탭 아래 <b>동기화할 항목</b>에서 <b>수면·걸음·심박·체중·체지방·운동</b>을 켜요 (나머지는 켜도 괜찮아요).</li>
          <li><b>동기화 시점</b> → <b>Interval(간격) 60분</b>.</li>
          <li>아래쪽 <b>웹훅</b> 탭 → 오른쪽 아래 <b>+ 웹훅 추가</b> → 아래 URL을 <b>통째로</b> 붙여넣고 저장. 형식은 <b>JSON</b> 그대로. 스위치가 ✓ 켜져 있으면 돼요.</li>
          <li><b>집</b> 탭으로 돌아가 <b>지금 동기화</b>를 한 번 눌러요.</li>
          <li><b>로그</b> 탭에 <b>200</b>이 보이면 연결 성공이에요. 그 뒤로 '자동' 기록이 1시간마다 생겨야 해요.</li>
          <li>휴대폰 <b>설정 → 애플리케이션 → HC Webhook → 배터리 → '제한 없음'</b>.</li>
        </ol>
        <div class="kv">${row("URL", `${base}/health?key=${info.key}`)}</div>
      </details>

      <details class="card"><summary><h3>⑥ (한 번만) 지난 헬스 기록 넣기</h3></summary>
        <ol>
          <li><b>삼성헬스</b> → ⋮ → <b>설정</b> → 아래 <b>개인 데이터 다운로드</b> → 다운로드.</li>
          <li><b>내 파일</b> 앱 → <b>다운로드</b> → <b>Samsung Health</b> → <b>samsunghealth_…</b> 폴더를 <b>길게 눌러 → 압축</b>.</li>
          <li>우리 앱 <b>헬스</b> 칸 → <b>📥 지난 기록</b> → <b>파일 고르기</b>에서 그 zip을 골라요.</li>
          <li>요약(수면 며칠·걸음 며칠)이 삼성헬스와 맞는지 보고 <b>내 기록으로 넣기</b>. 이미 있는 날은 건드리지 않아요.</li>
        </ol>
      </details>

      ${
        store.me.perms && store.me.perms.ledger
          ? `<details class="card"><summary><h3>⑦ 가계부 — 카드·은행 문자 자동으로 받기 (문자판 앱이 아닐 때 · SMS to URL Forwarder, 무료)</h3></summary>
        <ol>
          <li>문자가 오면 우리 앱으로 바로 보내 주는 <b>무료·광고 없는</b> 앱이에요. Play 스토어에는 없어서 <b>Obtainium</b>(④에서 설치)으로 받아요.</li>
          <li><b>Obtainium</b> → 아래쪽 <b>Add App</b> → <b>App Source URL</b>에 아래 <b>앱 주소</b>를 붙여넣고 <b>Add</b> → <b>Install</b>. ('이 출처 허용' 창이 뜨면 켜요)</li>
          <li><b>SMS to URL Forwarder</b>를 열면 권한을 물어요 → <b>문자(SMS) 허용</b>, <b>알림 허용</b>을 눌러요.</li>
          <li>오른쪽 아래 <b>＋</b>(추가)를 눌러 규칙을 만들어요.
            ${tbl([
              [
                "Sender (보낸 사람)",
                "<b>*</b> (별표 하나 = 모든 문자. 우리 서버가 ⚙ 카드·은행 문자에서 고른 것만 골라 저장하고 나머지는 버려요. 다른 문자도 서버까지는 가니, 싫으면 카드사 번호만 넣어도 돼요)",
              ],
              ["Webhook URL", "아래 <b>URL</b> (복사 버튼)"],
              [
                "Payload template (보내는 내용)",
                '처음 들어 있는 그대로 둬요 (<code>"text":"%text%"</code>가 들어 있으면 돼요)',
              ],
              ["Headers · 나머지", "그대로 둬요"],
            ])}</li>
          <li><b>Save</b>(저장)를 누르고, 규칙 스위치가 켜져 있는지 봐요.</li>
          <li>휴대폰 <b>설정 → 애플리케이션 → SMS to URL Forwarder → 배터리 → '제한 없음'</b>. (자동 실행이 있으면 켜기)</li>
          <li><b>확인</b>: 다음 카드·은행 문자가 오면, 우리 앱 가계부 <b>＋ 기록</b> 창 위 <b>📩 문자로 받은 내역</b>에 숫자가 생겨요. 서버가 잠깐 막혀도 앱이 최대 10번까지 다시 보내요.</li>
          <li>예전에 쓰던 <b>MacroDroid</b> 매크로는 꺼 두거나 지워도 돼요. (둘 다 켜져 있어도 같은 문자는 한 번만 들어가요)</li>
        </ol>
        <div class="kv">${row("앱 주소", "https://github.com/bogkonstantin/android_income_sms_gateway_webhook")}${row("URL", `${base}/sms?key=${info.key}`)}</div>
      </details>`
          : ""
      }

      <p class="hint">수면은 갤럭시 워치를 차고 잤을 때 들어와요. 워치가 없는 사람은 동선(밤에 오래 머문 시간)으로 어림해요. 걸음은 휴대폰만 있어도 들어와요. 다 되면 우리 앱을 새로고침하세요 — 달력 아래 <b>헬스</b> 칸과 <b>지도</b>에 내 기록이 보여요.</p>
      <button type="button" class="btn" data-act="renew">🔄 키 새로 만들기 (예전 키는 더 이상 안 돼요)</button>`;
  };
  draw();
  box.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-copy]");
    if (c) {
      try {
        await navigator.clipboard.writeText(c.dataset.copy);
        toast("복사했어요");
      } catch {
        toast("복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
      }
      return;
    }
    const r = e.target.closest('[data-act="renew"]');
    if (r) {
      if (!confirm("새 키를 만들까요? 휴대폰의 OwnTracks 비밀번호와 HC Webhook 주소도 새 값으로 바꿔야 해요.")) return;
      try {
        await busy(r, async () => {
          info = await api("/devkey", send("POST", { member: info.member, renew: true }));
        });
        draw();
        toast("새 키를 만들었어요");
      } catch (err) {
        toast(err.message);
      }
    }
  });
  openSheet({ title: `📱 ${name || "내"} 휴대폰 연결`, body: box });
}
