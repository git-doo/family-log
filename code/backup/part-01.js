// backup.js — 조각 1 (읽기용으로 편 사본. 원본: server/backup.js)
// 이 조각의 이름들: MAGIC, PART_BYTES, ITER, keyOf, seal, open_, gzip, gunzip, mb, deliver, openBackup

// 💾 전체 내려받기·복원 (관리자): 기록(표)과 사진을 비밀번호를 건 파일(.flbak)로 휴대폰에 받아 두고, 나중에 그 파일로 되살려요.
// 파일 모양: 'FLBK1' + 종류(D 기록 / P 사진) + salt(16) + iv(12) + 암호문(AES-GCM, 비밀번호로 만든 열쇠)
import {
  $,
  esc,
  api,
  send,
  store,
  toast,
  openSheet,
  closeSheet,
  confirmSheet,
  chooseSheet,
  busy,
  won,
  injectStyle,
  todayStr,
} from "./core.js";

const MAGIC = new TextEncoder().encode("FLBK1");
const PART_BYTES = 40 * 1024 * 1024; // 사진 파일 하나에 40MB씩
const ITER = 210000;

async function keyOf(pw, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function seal(kind, pw, bytes) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(pw, salt), bytes));
  return new Blob([MAGIC, new TextEncoder().encode(kind), salt, iv, ct], { type: "application/octet-stream" });
}
async function open_(file, pw) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(buf.slice(0, 5)) !== "FLBK1")
    throw new Error(`${file.name}: 이 앱의 백업 파일이 아니에요.`);
  const kind = String.fromCharCode(buf[5]);
  const salt = buf.slice(6, 22);
  const iv = buf.slice(22, 34);
  try {
    const plain = new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await keyOf(pw, salt), buf.slice(34)),
    );
    return { kind, plain };
  } catch {
    throw new Error("비밀번호가 맞지 않거나 파일이 망가졌어요.");
  }
}
const gzip = async (bytes) =>
  new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(),
  );
const gunzip = async (bytes) =>
  new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
  );
const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}GB` : `${Math.max(0.1, n / 1e6).toFixed(1)}MB`);

async function deliver(blob, name) {
  const file = new File([blob], name, { type: "application/octet-stream" });
  // 공유 창이 되면(안드로이드 크롬·앱) 구글 드라이브 등으로 바로 보낼 수 있어요
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 8000);
  return file;
}

export function openBackup() {
  const box = document.createElement("div");
  box.className = "bk";
  const files = [];
  box.innerHTML = `
    <section><h4>📥 내려받기</h4>
      <p class="hint">구글 시트 매일 저장과 따로, 지금 모든 기록을 파일로 받아 둬요. 앱을 새로 설치하거나 Cloudflare 계정을 옮길 때 이 파일로 되살릴 수 있어요.</p>
      <div class="chips"><label class="check"><input type="radio" name="bk_what" value="data" checked> 기록만 (작아요)</label><label class="check"><input type="radio" name="bk_what" value="all"> 사진까지</label></div>
      <p class="hint bk-size">사진 용량 확인 중…</p>
      <label class="field"><span>비밀번호 (복원할 때 필요해요, 잊으면 못 열어요)</span><input name="pw1" type="password" autocomplete="new-password"></label>
      <label class="field"><span>비밀번호 한 번 더</span><input name="pw2" type="password" autocomplete="new-password"></label>
      <button type="button" class="btn wide primary" data-act="export">내려받기 시작</button>
      <div class="bk-prog hint"></div>
      <div class="bk-files"></div>
    </section>
    <section><h4>📤 파일로 되살리기</h4>
      <p class="hint">받아 둔 .flbak 파일을 고르세요(사진 파일이 여러 개면 한꺼번에). 같은 기록은 덮어쓰고, 지금 있는 다른 기록은 그대로 둬요.</p>
      <input type="file" name="rf" multiple accept=".flbak,application/octet-stream">
      <label class="field"><span>비밀번호</span><input name="rpw" type="password" autocomplete="current-password"></label>
      <button type="button" class="btn wide" data-act="restore">되살리기</button>
      <div class="bk-rprog hint"></div>
    </section>`;
  const sheet = openSheet({ title: "💾 전체 내려받기·복원", body: box });
  let mediaInfo = null;
  api("/backup/media-list")
    .then((r) => {
      mediaInfo = r;
      $(".bk-size", box).textContent =
        `사진·영상 ${r.items.length}개 · ${mb(r.total)}${r.total > PART_BYTES ? ` → 사진 파일 약 ${Math.ceil(r.total / PART_BYTES)}개로 나눠 받아요` : ""}. 휴대폰 남은 공간을 확인해 주세요.`;
    })
    .catch((err) => ($(".bk-size", box).textContent = err.message));

  const prog = (sel, t) => ($(sel, box).textContent = t);
  const addFile = (f) => {
    files.push(f);
    const can = navigator.canShare && navigator.canShare({ files: [f] });
    $(".bk-files", box).insertAdjacentHTML(
      "beforeend",
      `<div class="bk-file"><span>📄 ${esc(f.name)} <small>${mb(f.size)}</small></span>${can ? `<button type="button" class="btn small" data-share="${files.length - 1}">공유 (구글 드라이브 등)</button>` : ""}</div>`,
    );
  };

  box.addEventListener("click", async (e) => {
    const sh = e.target.closest("[data-share]");
    if (sh) {
      try {
        await navigator.share({ files: [files[Number(sh.dataset.share)]], title: "우리가족 기록장 백업" });
      } catch {}
      return;
    }
    const ex = e.target.closest('[data-act="export"]');
    if (ex) {
      const pw = box.querySelector('[name="pw1"]').value;
      if (pw.length < 6) return toast("비밀번호는 6글자 이상으로 해 주세요");
      if (pw !== box.querySelector('[name="pw2"]').value) return toast("두 비밀번호가 달라요");
      const withMedia = box.querySelector('[name="bk_what"]:checked').value === "all";
      await busy(ex, async () => {
        try {
          const stamp = todayStr().replace(/-/g, "");
          // 1) 기록
          const { tables, version } = await api("/backup/tables");
          const data = { app: "family-log", version, created: new Date().toISOString(), tables: {} };
          for (const [i, t] of tables.entries()) {
            prog(".bk-prog", `기록 모으는 중 ${i + 1}/${tables.length} (${t.name})`);
            const rows = [];
            for (let off = 0; ; off += 1000) {
              const r = await api(`/backup/table?name=${encodeURIComponent(t.name)}&offset=${off}`);
              rows.push(...r.rows);
              if (r.rows.length < 1000) break;
            }
            data.tables[t.name] = rows;
          }
          prog(".bk-prog", "암호 거는 중…");
          const blob = await seal("D", pw, await gzip(new TextEncoder().encode(JSON.stringify(data))));
          addFile(await deliver(blob, `가족기록장_${stamp}_기록.flbak`));
          // 2) 사진 (나눠서)
          if (withMedia) {
            const list = mediaInfo || (await api("/backup/media-list"));
            let part = 1;
            let head = [];
            let chunks = [];
            let size = 0;
            const flush = async () => {
              if (!head.length) return;
              prog(".bk-prog", `사진 파일 ${part} 암호 거는 중…`);
              const h = new TextEncoder().encode(JSON.stringify({ part, items: head }));
              const len = new Uint8Array(4);
              new DataView(len.buffer).setUint32(0, h.length);
              const plain = new Uint8Array(await new Blob([len, h, ...chunks]).arrayBuffer());
              addFile(await deliver(await seal("P", pw, plain), `가족기록장_${stamp}_사진${part}.flbak`));
              part++;
              head = [];
              chunks = [];
              size = 0;
            };
            for (const [i, it] of list.items.entries()) {
              prog(".bk-prog", `사진 받는 중 ${i + 1}/${list.items.length}`);
              const res = await fetch(`/api/backup/media?key=${encodeURIComponent(it.key)}`, {
                credentials: "same-origin",
              });
              if (!res.ok) continue;
              const b = new Uint8Array(await res.arrayBuffer());
              if (size + b.length > PART_BYTES) await flush();
              head.push({ key: it.key, ct: res.headers.get("content-type") || "", size: b.length });
              chunks.push(b);
              size += b.length;
            }
            await flush();
          }
          prog(
            ".bk-prog",
            `✅ 다 받았어요 (파일 ${files.length}개). 휴대폰 '다운로드' 폴더에 있어요. 다른 곳(구글 드라이브 등)에도 한 부 넣어 두면 더 안전해요.`,
          );
        } catch (err) {
          prog(".bk-prog", `❌ ${err.message}`);
        }
      });
      return;
    }
    const rs = e.target.closest('[data-act="restore"]');
    if (rs) {
      const fl = [...box.querySelector('[name="rf"]').files];
      const pw = box.querySelector('[name="rpw"]').value;
      if (!fl.length) return toast("백업 파일을 골라 주세요");
      if (!pw) return toast("비밀번호를 넣어 주세요");
      if (
        !(await confirmSheet(`파일 ${fl.length}개로 되살릴까요? 같은 기록은 백업 내용으로 덮어써요.`, {
          ok: "되살리기",
        }))
      )
        return;
      await busy(rs, async () => {
        try {
          let backupMembers = null;
          // 기록 파일을 먼저
          fl.sort((a, b) => (/_기록/.test(a.name) ? -1 : /_기록/.test(b.name) ? 1 : a.name.localeCompare(b.name)));
          for (const f of fl) {
            prog(".bk-rprog", `${f.name} 여는 중…`);
            const { kind, plain } = await open_(f, pw);
            if (kind === "D") {
              const data = JSON.parse(new TextDecoder().decode(await gunzip(plain)));
              if (data.app !== "family-log") throw new Error("이 앱의 백업이 아니에요.");
              const names = Object.keys(data.tables);
              for (const [i, name] of names.entries()) {
                const rows = data.tables[name];
                for (let k = 0; k < rows.length; k += 500) {
                  prog(
                    ".bk-rprog",
                    `기록 되살리는 중 ${i + 1}/${names.length} (${name} ${Math.min(k + 500, rows.length)}/${rows.length})`,
                  );
                  await api("/restore/table", send("POST", { name, rows: rows.slice(k, k + 500) }));
                }
              }
              backupMembers = data.tables.members || null;
            } else if (kind === "P") {
              const dv = new DataView(plain.buffer, plain.byteOffset, plain.byteLength);
              const hl = dv.getUint32(0);
              const head = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + hl)));
              let off = 4 + hl;
              for (const [i, it] of head.items.entries()) {
                prog(".bk-rprog", `사진 되살리는 중 (파일 ${head.part}) ${i + 1}/${head.items.length}`);
                const body = plain.slice(off, off + it.size);
                off += it.size;
                await fetch(`/api/restore/media?skip=1&key=${encodeURIComponent(it.key)}`, {
                  method: "PUT",
                  credentials: "same-origin",
                  headers: { "content-type": it.ct || "application/octet-stream" },
                  body,
                });
              }
            }
          }
          // 백업 속 구성원 중 '나'가 다르면 관리자 자리를 옮겨요
          if (backupMembers && backupMembers.length && !backupMembers.some((m) => m.id === store.me.member_id)) {
            const k = await chooseSheet(
              "백업 속 가족 중 관리자(나)는 누구인가요? 고르면 지금 이 기기가 그 사람으로 바뀌어요.",
              backupMembers.map((m) => ({ key: m.id, label: `${m.emoji || ""} ${m.name}` })),
              { title: "나는 누구?" },
            );
            if (k) await api("/restore/become", send("POST", { member_id: k, remove_old: true }));
          }
          prog(".bk-rprog", "✅ 다 되살렸어요. 잠시 뒤 새로고침할게요.");
          setTimeout(() => location.reload(), 1800);
        } catch (err) {
          prog(".bk-rprog", `❌ ${err.message}`);
        }
      });
    }
  });
}

injectStyle(
  "bk-css",
  `
.bk section{margin:0 0 18px}.bk h4{margin:6px 0;font-size:15px}
.bk-file{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0;font-size:14px}.bk-file small{color:var(--ink-3)}
.bk-prog,.bk-rprog{margin-top:8px;line-height:1.5}
`,
);
