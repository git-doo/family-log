// family.js — 조각 1 (읽기용으로 편 사본. 원본: server/family.js)
// 이 조각의 이름들: isLocalMail, loginLabel, qrSvg, when, kindText, ME, authMe, showInviteQr, mountFamilyLogin, showRecovery, deviceName

// 가족 로그인·기기 관리 (범용판): 초대 QR, 다른 기기에서 보기, 기기 연결 끊기, 부관리자, 관리자 복구 코드
import { $, esc, api, send, store, toast, openSheet, closeSheet, confirmSheet, busy, injectStyle } from "./core.js";
import qrcode from "./qrlib.js";

const isLocalMail = (e) => /@member\.local$/i.test(String(e || ""));
export const loginLabel = (m) => (m && m.email && !isLocalMail(m.email) ? m.email : "");

const qrSvg = (text) => {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
};
const when = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const kindText = (k) => (k === "view" ? "보기용 기기" : "기본 기기");

let ME = null;
export async function authMe(force) {
  if (ME && !force) return ME;
  try {
    ME = await api("/auth/me");
  } catch {
    ME = null;
  }
  return ME;
}

// 초대 QR 보여 주기 (kind: 'main' 가족 초대 / 'view' 내 다른 기기)
export async function showInviteQr(member, kind = "main") {
  let r;
  try {
    r = await api("/auth/invite", send("POST", { member_id: member ? member.id : "", kind }));
  } catch (err) {
    return toast(err.message, { sticky: true });
  }
  const box = document.createElement("div");
  box.className = "fam-qr";
  const who = member ? esc(member.name) : "나";
  box.innerHTML =
    kind === "view"
      ? `<p><b>다른 기기에서 보기</b> — 태블릿·컴퓨터 카메라(또는 그 기기의 QR 스캐너)로 찍으면 <b>${who}</b>(으)로 들어가요. 이 휴대폰은 그대로 연결돼 있어요.</p>`
      : `<p><b>${who}</b>의 휴대폰 카메라로 이 QR을 찍게 해 주세요. 찍고 나온 화면에서 <b>'이 기기로 들어가기'</b>를 누르면 끝나요.</p>`;
  box.innerHTML += `<div class="fam-qr-img">${qrSvg(r.url)}</div>
    <p class="hint">${kind === "view" ? "15분 안에, 한 번만 쓸 수 있어요." : "24시간 안에, 한 번만 쓸 수 있어요. 이미 연결된 휴대폰이 있으면 새 휴대폰으로 바뀌어요(1명당 1대)."}</p>
    <div class="btn-row"><button type="button" class="btn" data-act="copy">링크 복사 (카톡으로 보내기)</button><button type="button" class="btn primary" data-act="close">닫기</button></div>
    <p class="hint">링크는 비밀번호와 같아요. 가족에게만 보내 주세요.</p>`;
  const sheet = openSheet({ title: kind === "view" ? "다른 기기에서 보기" : "가족 초대 QR", body: box });
  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="close"]')) return closeSheet(sheet);
    if (e.target.closest('[data-act="copy"]')) {
      try {
        await navigator.clipboard.writeText(r.url);
        toast("링크를 복사했어요");
      } catch {
        prompt("아래 링크를 길게 눌러 복사하세요", r.url);
      }
    }
  });
}

// ⚙ 설정 안의 '로그인·기기' 칸
export async function mountFamilyLogin(box, { onChange } = {}) {
  const me = await authMe(true);
  if (!me || (me.session && me.session.kind === "access")) {
    // Cloudflare Access로 들어온 예전 방식: QR 로그인으로 옮기는 버튼
    box.innerHTML = `<p class="hint">지금은 예전 방식(Cloudflare Access 이메일)으로 로그인돼 있어요.</p>
      <button type="button" class="btn wide" data-act="adopt">🔐 이 기기를 QR 로그인으로 등록</button>
      <p class="hint">등록해 두면 Access 없이도 들어올 수 있고, 가족을 QR로 초대할 수 있어요.${store.me.admin ? " 관리자는 이때 <b>복구 코드</b>를 받아요." : ""}</p>`;
    box.querySelector('[data-act="adopt"]').onclick = (e) =>
      busy(e.target, async () => {
        try {
          const r = await api("/auth/adopt", send("POST", { label: deviceName() }));
          if (r.recovery) showRecovery(r.recovery);
          else toast("등록했어요");
          mountFamilyLogin(box, { onChange });
        } catch (err) {
          toast(err.message, { sticky: true });
        }
      });
    return;
  }
  const boss = me.admin || me.sub;
  let devices = [];
  try {
    devices = await api("/auth/devices");
  } catch (err) {
    box.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
    return;
  }
  const members = store.members || [];
  const byMember = (id) => devices.filter((d) => d.member_id === id);
  const devRow = (
    d,
  ) => `<li class="fam-dev"><span>${d.kind === "view" ? "🖥️" : "📱"} ${esc(d.label || kindText(d.kind))}${d.mine ? " <b>(이 기기)</b>" : ""}<small>${kindText(d.kind)} · 연결 ${when(d.created_at)} · 마지막 ${when(d.last_at)}</small></span>
      <button type="button" class="btn small" data-cut="${esc(d.id)}" data-mine="${d.mine ? 1 : 0}">끊기</button></li>`;
  const memberBlock = (m) => {
    const list = byMember(m.id);
    const isAdmin = m.id === me.admin_member;
    const canInvite = boss && (me.admin || !isAdmin);
    return `<div class="fam-mem"><div class="fam-mem-h"><b>${esc(m.emoji || "🙂")} ${esc(m.name)}</b>${m.perm_sub ? ' <span class="fam-tag">부관리자</span>' : ""}${isAdmin ? ' <span class="fam-tag">관리자</span>' : ""}
        ${canInvite ? `<button type="button" class="btn small" data-invite="${esc(m.id)}">초대 QR</button>` : ""}</div>
      ${list.length ? `<ul class="fam-devs">${list.map(devRow).join("")}</ul>` : '<p class="hint">연결된 기기 없음</p>'}
      ${me.admin && !isAdmin ? `<label class="check"><input type="checkbox" data-sub="${esc(m.id)}"${m.perm_sub ? " checked" : ""}> 부관리자 (초대·권한·기기 끊기 가능)</label>` : ""}</div>`;
  };
  box.innerHTML = `
    <p class="hint">${me.admin ? "관리자" : me.sub ? "부관리자" : esc(me.name)} · 한 사람당 휴대폰 1대가 연결돼요. 휴대폰을 바꾸면 새 초대 QR로 들어오면 예전 폰은 자동으로 끊겨요.</p>
    <button type="button" class="btn wide" data-act="view">🖥️ 다른 기기에서 보기 (태블릿·컴퓨터)</button>
    ${boss ? members.map(memberBlock).join("") : `<ul class="fam-devs">${devices.map(devRow).join("")}</ul>`}
    ${
      me.admin
        ? `<div class="fam-rec"><b>🔑 관리자 복구 코드</b><p class="hint">관리자 폰을 잃어버리거나 바꿨을 때, 첫 화면의 '복구 코드로 들어가기'에 넣으면 관리자로 돌아와요. 잃어버렸다면 지금 새로 만들어 적어 두세요(예전 코드는 못 쓰게 돼요).</p>
      <button type="button" class="btn" data-act="recovery">복구 코드 새로 만들기</button></div>`
        : ""
    }
    <p class="hint">${me.sub ? "부관리자는 서버 키·업데이트·복구 코드는 바꿀 수 없어요." : ""}</p>`;
  box.onclick = async (e) => {
    if (e.target.closest('[data-act="view"]')) return showInviteQr(null, "view");
    const inv = e.target.closest("[data-invite]");
    if (inv)
      return showInviteQr(
        members.find((m) => m.id === inv.dataset.invite),
        "main",
      );
    const cut = e.target.closest("[data-cut]");
    if (cut) {
      const mine = cut.dataset.mine === "1";
      const ok = await confirmSheet(
        mine
          ? "이 기기의 연결을 끊을까요? 다시 들어오려면 새 초대 QR이 필요해요."
          : "이 기기의 연결을 끊을까요? 그 기기에서는 바로 로그아웃돼요.",
        { ok: "끊기", danger: true },
      );
      if (!ok) return;
      try {
        await api(`/auth/devices/${encodeURIComponent(cut.dataset.cut)}`, { method: "DELETE" });
        if (mine) return location.replace("/");
        toast("연결을 끊었어요");
        mountFamilyLogin(box, { onChange });
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (e.target.closest('[data-act="recovery"]')) {
      const ok = await confirmSheet("복구 코드를 새로 만들까요? 예전 코드는 더 이상 쓸 수 없어요.", {
        ok: "새로 만들기",
      });
      if (!ok) return;
      try {
        const r = await api("/auth/recovery", send("POST", {}));
        showRecovery(r.recovery);
      } catch (err) {
        toast(err.message);
      }
    }
  };
  box.onchange = async (e) => {
    const sub = e.target.closest("[data-sub]");
    if (!sub) return;
    try {
      await api(`/auth/sub/${encodeURIComponent(sub.dataset.sub)}`, send("PUT", { on: sub.checked }));
      const m = members.find((x) => x.id === sub.dataset.sub);
      if (m) m.perm_sub = sub.checked ? 1 : 0;
      toast(sub.checked ? "부관리자로 정했어요" : "부관리자에서 뺐어요");
      mountFamilyLogin(box, { onChange });
      if (onChange) onChange();
    } catch (err) {
      sub.checked = !sub.checked;
      toast(err.message);
    }
  };
}

function showRecovery(code) {
  const box = document.createElement("div");
  box.innerHTML = `<p><b>관리자 복구 코드</b> — 사진을 찍거나 종이에 적어 두세요. 다시 보여 주지 않아요.</p>
    <div class="fam-code">${esc(code)}</div>
    <button type="button" class="btn wide primary" data-act="ok">적어 뒀어요</button>`;
  const sheet = openSheet({ title: "복구 코드", body: box });
  box.querySelector('[data-act="ok"]').onclick = () => closeSheet(sheet);
}

export function deviceName() {
  const u = navigator.userAgent;
  if (window.LifeLogApp) return "안드로이드 앱";
  return /Android/.test(u) ? "안드로이드 브라우저" : /iPhone|iPad/.test(u) ? "아이폰/아이패드" : "컴퓨터 브라우저";
}

injectStyle(
  "fam-css",
  `
.fam-qr p{line-height:1.6}
.fam-qr-img{background:#fff;border-radius:14px;padding:10px;margin:10px auto;max-width:280px}
.fam-qr-img svg{width:100%;height:auto;display:block}
.fam-mem{border:1px solid var(--rule);border-radius:12px;padding:10px 12px;margin:10px 0}
.fam-mem-h{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.fam-mem-h .btn{margin-left:auto}
.fam-tag{font-size:11px;padding:1px 6px;border-radius:999px;background:var(--rule);color:var(--ink-2)}
.fam-devs{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:6px}
.fam-dev{display:flex;align-items:center;gap:8px;justify-content:space-between;font-size:14px}
.fam-dev small{display:block;color:var(--ink-3);font-size:12px}
.fam-rec{margin-top:14px;padding-top:10px;border-top:1px dashed var(--rule)}
.fam-code{font:700 22px ui-monospace,monospace;letter-spacing:2px;text-align:center;padding:14px;background:#fff7d6;color:#222;border-radius:10px;margin:10px 0;user-select:all}
`,
);
