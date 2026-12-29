// paste.js — 조각 1 (읽기용으로 편 사본. 원본: server/paste.js)
// 이 조각의 이름들: CSS, FIELDS, fileKind, openPaste, tesseractJob, loadTesseract, prepareImage, cleanOcr

// 나의 기록장 — 붙여넣기 (paste.js)
// 문자·메모 등 여러 건을 붙여넣으면 일정/지출/수입으로 나눠 표로 보여 줘요.
// 가져오는 방법 3가지: 사진(갤러리 사진의 글자를 읽기), 클립보드(내용을 나눠 고르기), 텍스트(직접 붙여넣기·쓰기)
// 칸을 고치면 글자색이 바뀌어 표시되고, '일괄 입력'을 누르면 건너뜀이 아닌 건을 모두 저장해요. (분석은 pasteparse.js)
import {
  $,
  $$,
  esc,
  api,
  send,
  injectStyle,
  can,
  toast,
  openSheet,
  store,
  uid,
  todayStr,
  dataChanged,
} from "./core.js";
import { parsePaste, splitEntries, parseIcs, icsId } from "./pasteparse.js";
import { suggestEmoji } from "./emoji.js";
import { catList } from "./ledger.js";

const CSS = `
.sheet.sheet-wide{max-width:min(1040px,100%)}
.ps-box textarea{width:100%;box-sizing:border-box;min-height:140px;font:inherit;font-size:14px;padding:10px;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);resize:vertical}
.ps-bar{display:flex;gap:8px;justify-content:space-between;align-items:center;margin:8px 0 4px;flex-wrap:wrap}
.ps-btn{appearance:none;border:1px solid var(--rule);background:var(--paper);color:var(--ink);border-radius:12px;min-height:40px;padding:0 14px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ps-btn.primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.ps-btn:disabled{opacity:.5;cursor:default}
.ps-sum{font-size:13px;color:var(--ink-2);margin:10px 0 6px}
.ps-hint{font-size:12px;color:var(--ink-3);margin:0 0 6px;line-height:1.5}
.ps-hint .ed{color:var(--edit);font-weight:700}
.ps-scroll{overflow-x:auto;border:1px solid var(--rule);border-radius:12px;max-width:100%;contain:inline-size}
.ps-table{border-collapse:collapse;min-width:1120px;width:100%;font-size:13px}
.ps-table th{font-size:12px;color:var(--ink-3);font-weight:600;text-align:left;padding:7px 6px;border-bottom:1px solid var(--rule);background:var(--sheet);white-space:nowrap}
.ps-table td{padding:6px;border-bottom:1px solid var(--rule);vertical-align:top}
.ps-table input,.ps-table select{font:inherit;font-size:13px;padding:6px 7px;border:1px solid var(--rule);border-radius:8px;background:var(--paper);color:var(--ink);width:100%;box-sizing:border-box;min-width:0}
.ps-table input:disabled,.ps-table select:disabled{opacity:.35}
.ps-table .edited{color:var(--edit);font-weight:700;border-color:var(--edit);box-shadow:0 0 0 1px var(--edit)}
.ps-table .w-kind{min-width:84px}.ps-table .w-date{min-width:140px}.ps-table .w-time{min-width:200px}.ps-table .w-title{min-width:220px}.ps-table .w-amt{min-width:104px}
.ps-table .w-meth{min-width:84px}.ps-table .w-acc{min-width:124px}.ps-table .w-cat{min-width:104px}.ps-table .w-st{min-width:64px}
.ps-times{display:flex;gap:4px}
.ps-raw{display:block;margin-top:4px;font-size:11px;color:var(--ink-3);white-space:pre-wrap;word-break:break-all;max-height:3.6em;overflow:hidden}
.ps-row.done{background:color-mix(in srgb,#2f8f6a 10%,transparent)}
.ps-row.skip{opacity:.5}
.ps-row.bad{background:color-mix(in srgb,#e03131 7%,transparent)}
.ps-st{font-size:12px;font-weight:700;white-space:nowrap;padding-top:8px;display:block}
.ps-st.ok{color:var(--jade)}
.ps-row .ps-err{display:block;color:var(--warn);font-size:11.5px;margin-top:3px}
.ps-warn input[name="date"]:not(.edited){border-color:var(--gold)}
.ps-foot{display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap}
.ps-foot span{font-size:12.5px;color:var(--ink-2)}
.ps-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px}
@media (max-width:420px){.ps-mode{padding:10px 2px}.ps-mode b{font-size:12.5px}.ps-mode small{font-size:10px}.ps-mode .ic{font-size:21px}}
.ps-steps{margin:8px 0 0;padding-left:20px;font-size:13px;color:var(--ink-2);line-height:1.55}
.ps-steps li{margin:2px 0}
.ps-ics-opt{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:13.5px}
.ps-ics-opt label{white-space:nowrap}
.ps-ics-opt select{font:inherit;min-height:36px;border:1px solid var(--rule);border-radius:10px;background:var(--paper);color:var(--ink);padding:0 8px}
.ps-mode{appearance:none;display:grid;justify-items:center;gap:4px;padding:12px 6px;border:1px solid var(--rule);border-radius:14px;background:var(--paper);color:var(--ink);font:inherit;cursor:pointer}
.ps-mode b{font-size:14px;white-space:nowrap}
.ps-mode small{font-size:11px;color:var(--ink-3);text-align:center;line-height:1.35}
.ps-mode .ic{font-size:24px;line-height:1}
.ps-mode[aria-pressed="true"]{border-color:var(--jade);background:var(--jade-tint);box-shadow:0 0 0 1px var(--jade)}
.ps-pane{margin-bottom:6px}
.ps-ocr{font-size:13px;color:var(--ink-2);margin:8px 0}
.ps-ocr progress{width:100%;height:8px;accent-color:var(--jade)}
.ps-thumbs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.ps-thumbs img{width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid var(--rule)}
.ps-clip-list{display:grid;gap:6px;margin:8px 0;max-height:46vh;overflow:auto}
.ps-clip{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border:1px solid var(--rule);border-radius:12px;background:var(--paper);cursor:pointer}
.ps-clip input{margin-top:2px;flex:none}
.ps-clip span{font-size:13.5px;white-space:pre-wrap;word-break:break-all;line-height:1.45}
`;

const FIELDS = ["kind", "date", "time", "end_time", "title", "amount", "method", "account", "category"];

async function fileKind(f) {
  const name = (f.name || "").toLowerCase();
  if (/\.pdf$/.test(name) || f.type === "application/pdf") return "bank";
  let aoa = [];
  if (/\.csv$/.test(name))
    aoa = (await f.text())
      .split(/\r?\n/)
      .slice(0, 40)
      .map((l) => l.split(","));
  else if (/\.xlsx?$/.test(name)) {
    const { loadXlsx } = await import("./bankimport.js");
    const X = await loadXlsx();
    const wb = X.read(await f.arrayBuffer(), { sheetRows: 40 });
    for (const n of wb.SheetNames) aoa.push(...X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true }));
  } else return "";
  const flat = aoa.map((r) => (r || []).map((c) => String(c ?? "").replace(/\s/g, "")).join("|")).join("\n");
  if (/승인번호/.test(flat) && /가맹점/.test(flat)) return "card";
  if (/거래일자|거래내용|입금|출금|잔액/.test(flat)) return "bank";
  return "";
}

export function openPaste() {
  if (!can("edit")) return toast("기록하기 권한이 있는 사람만 넣을 수 있어요.");
  injectStyle("paste-css", CSS);
  const box = document.createElement("div");
  box.className = "ps-box";
  box.innerHTML = `
    <div class="ps-modes" role="group" aria-label="가져오는 방법">
      <button type="button" class="ps-mode" data-mode="text" aria-pressed="false"><span class="ic">✏️</span><b>텍스트</b><small>붙여넣거나<br>직접 쓰기</small></button>
      <button type="button" class="ps-mode" data-mode="sms" aria-pressed="false"><span class="ic">📩</span><b>문자</b><small>받은 은행·카드<br>문자 골라 넣기</small></button>
      <button type="button" class="ps-mode" data-mode="file" aria-pressed="false"><span class="ic">📂</span><b>파일</b><small>통장·카드 내역<br>엑셀·PDF 넣기</small></button>
      <input type="file" name="ps-file" accept=".pdf,.xlsx,.xls,.csv,application/pdf" hidden>
    </div>
    <div class="ps-pane" data-pane="ics" hidden>
      <div class="ps-ics-opt"><label for="ps-ics-from">가져올 일정</label>
        <select id="ps-ics-from" name="ps-ics-from"><option value="year">올해 1월부터</option><option value="today">오늘부터 앞으로</option><option value="all">전부</option></select></div>
      <button type="button" class="ps-btn primary" data-act="ics-pick">달력 파일(.ics) 고르기</button>
      <input type="file" name="ps-ics" accept=".ics,.ical,.ifb,.zip,text/calendar" hidden>
      <p class="ps-hint ps-ics-st"></p>
      <ol class="ps-steps">
        <li><b>삼성 캘린더 일정</b>이면 먼저 구글로 옮겨요: 삼성 캘린더 → ☰ → 설정(⚙) → 캘린더 관리에서 일정이 <b>구글 계정</b>에 저장되어 있는지 확인해요. '내 휴대폰'에 저장된 일정은 일정 화면에서 길게 눌러 여러 개 고른 뒤 '이동'으로 구글 계정 캘린더로 옮길 수 있어요.</li>
        <li>컴퓨터(또는 휴대폰 크롬 '데스크톱 사이트')에서 <b>calendar.google.com</b> → ⚙ 설정 → <b>가져오기/내보내기</b> → <b>내보내기</b>를 눌러요. zip 파일이 내려받아져요.</li>
        <li>zip을 풀면 캘린더마다 .ics 파일이 있어요(갤럭시 '내 파일'에서 zip을 누르면 풀 수 있어요). 그 파일을 여기서 골라요.</li>
        <li>표에서 확인하고 <b>일괄 입력</b>을 눌러요. 같은 파일을 다시 넣어도 이미 들어간 일정은 겹치지 않아요.</li>
      </ol>
    </div>
    <div class="ps-pane" data-pane="photo" hidden>
      <button type="button" class="ps-btn primary" data-act="photo-pick">갤러리에서 사진 고르기</button>
      <input type="file" name="ps-photo" accept="image/*" multiple hidden>
      <div class="ps-thumbs"></div>
      <div class="ps-ocr" hidden></div>
      <p class="ps-hint">문자·영수증·일정표 캡처 사진의 글자를 휴대폰 안에서 읽어요(처음 한 번은 글자 사전을 받느라 1분 정도 걸려요). 읽은 글은 아래 텍스트 칸에 넣어 드려요.</p>
      <p class="ps-hint"><b>더 정확하게:</b> 갤럭시 갤러리에서 사진을 열고 오른쪽 아래 <b>T(텍스트 추출)</b> 버튼 → 모두 선택 → 복사한 뒤, 여기서 <b>클립보드</b>를 누르면 휴대폰의 글자 인식으로 가져와요. 캡처는 글자 부분만 잘라 올리면 더 잘 읽어요.</p>
    </div>
    <div class="ps-pane" data-pane="clip" hidden>
      <button type="button" class="ps-btn primary" data-act="clip-read">클립보드 읽기</button>
      <p class="ps-hint">휴대폰이 '붙여넣기 허용'을 물으면 허용해 주세요. 웹에서는 키보드의 클립보드 기록 전체가 아니라 <b>마지막으로 복사한 내용</b>만 읽을 수 있어요. 그 안의 여러 건을 나눠 보여 드려요.</p>
      <div class="ps-clip-list"></div>
      <div class="ps-bar ps-clip-bar" hidden><span class="ps-hint ps-clip-n"></span><button type="button" class="ps-btn primary" data-act="clip-use">고른 것 분석하기</button></div>
    </div>
    <div class="ps-pane" data-pane="text" hidden>
      <textarea placeholder="여러 건을 한꺼번에 붙여넣거나 써 주세요.&#10;예) 문자 여러 개, '10/25 14:00 지우 치과', '점심 김밥 8,500원'&#10;빈 줄로 나누면 한 건씩, 아니면 한 줄에 한 건으로 봐요."></textarea>
      <div class="ps-bar"><span class="ps-hint ps-src"></span><button type="button" class="ps-btn primary" data-act="parse">분석하기</button></div>
    </div>
    <div class="ps-out"></div>`;
  openSheet({ title: "붙여넣기", body: box, className: "sheet-wide" });
  const ta = $("textarea", box);
  const out = $(".ps-out", box);
  let rows = [];
  let saving = false;
  let clipItems = [];

  const setMode = (mode) => {
    $$(".ps-mode", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $$(".ps-pane", box).forEach(
      (p) => (p.hidden = p.dataset.pane !== mode && !(mode !== "text" && p.dataset.pane === "text" && ta.value.trim())),
    );
    if (mode === "text") setTimeout(() => ta.focus(), 50);
  };
  // 읽은 글을 텍스트 칸에 넣고 바로 분석해요.
  const useText = (text, src) => {
    ta.value = text;
    $(".ps-src", box).textContent = src;
    $('[data-pane="text"]', box).hidden = false;
    parse();
  };

  // ---- 달력 파일(.ics): 구글 캘린더 내보내기 파일에서 일정을 한꺼번에 ----
  $('[name="ps-ics"]', box).addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const st = $(".ps-ics-st", box);
    if (files.some((f) => /\.zip$/i.test(f.name))) {
      st.textContent = "zip 파일은 먼저 풀어 주세요. 안에 있는 .ics 파일을 골라야 해요.";
      return;
    }
    const pick = $('[name="ps-ics-from"]', box).value;
    const t = todayStr();
    const from = pick === "all" ? "" : pick === "today" ? t : `${t.slice(0, 4)}-01-01`;
    try {
      const texts = await Promise.all(files.map((f) => f.text()));
      rows = texts.flatMap((x) => parseIcs(x, { from }));
      st.textContent = rows.length
        ? `일정 ${rows.length}건을 찾았어요. 아래 표에서 확인해 주세요.`
        : "이 기간에 가져올 일정이 없어요. 기간을 '전부'로 바꿔 보세요.";
      if (rows.length > 600) st.textContent += " 건수가 많아 저장에 몇 분 걸릴 수 있어요.";
      render();
    } catch (err) {
      st.textContent = `파일을 읽지 못했어요: ${err.message || err}`;
    }
  });

  // ---- 사진: Tesseract.js로 글자 읽기 (한국어+영어) ----
  $('[name="ps-photo"]', box).addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length) await ocrFiles(files);
  });
  async function ocrFiles(files) {
    const status = $(".ps-ocr", box);
    $(".ps-thumbs", box).innerHTML = files.map((f) => `<img src="${URL.createObjectURL(f)}" alt="">`).join("");
    status.hidden = false;
    status.innerHTML = "글자 읽기 도구를 준비하는 중이에요… <progress></progress>";
    try {
      const T = await loadTesseract();
      const worker = await T.createWorker("kor+eng", 1, {
        logger: (m) => {
          if (m && typeof m.progress === "number")
            status.innerHTML = `${m.status === "recognizing text" ? "글자를 읽는 중" : "준비 중"}… <progress value="${m.progress}" max="1"></progress>`;
        },
      });
      // 줄 단위로 읽고, 단어 사이 띄어쓰기는 원래대로 둬요
      await worker.setParameters({
        tessedit_pageseg_mode: "4",
        preserve_interword_spaces: "1",
        user_defined_dpi: "300",
      });
      const texts = [];
      for (let i = 0; i < files.length; i++) {
        status.innerHTML = `사진 ${i + 1}/${files.length} 다듬는 중… <progress></progress>`;
        const img = await prepareImage(files[i]).catch(() => files[i]);
        const r = await worker.recognize(img);
        texts.push(cleanOcr(r.data.text));
      }
      await worker.terminate();
      status.textContent = `사진 ${files.length}장에서 글자를 읽었어요. 틀린 글자는 아래 칸에서 고쳐 주세요.`;
      useText(texts.filter(Boolean).join("\n\n"), "사진에서 읽은 글이에요");
    } catch (err) {
      status.textContent = `글자를 읽지 못했어요: ${err.message || err}. 인터넷 연결을 확인하거나 '텍스트'로 넣어 주세요.`;
    }
  }

  // ---- 클립보드: 마지막으로 복사한 글(또는 사진)을 여러 건으로 나눠 고르기 ----
  async function readClipboard() {
    const list = $(".ps-clip-list", box);
    list.innerHTML = '<p class="ps-hint">읽는 중…</p>';
    let text = "";
    const images = [];
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        for (const item of await navigator.clipboard.read()) {
          const imgType = item.types.find((t) => t.startsWith("image/"));
          if (imgType) images.push(await item.getType(imgType));
          if (item.types.includes("text/plain")) text += `${await (await item.getType("text/plain")).text()}\n`;
        }
      } else {
        text = await navigator.clipboard.readText();
      }
    } catch {
      try {
        text = await navigator.clipboard.readText();
      } catch {
        list.innerHTML =
          "<p class=\"ps-hint\">클립보드를 읽지 못했어요. 브라우저가 허락하지 않았을 수 있어요. '텍스트'에서 칸을 길게 눌러 붙여넣어 주세요.</p>";
        return;
      }
    }
    if (images.length && !text.trim()) {
      list.innerHTML = '<p class="ps-hint">복사한 사진이 있어서 글자를 읽을게요.</p>';
      return ocrFiles(images.map((b, i) => new File([b], `clip-${i}.png`, { type: b.type })));
    }
    clipItems = splitEntries(text);
    if (!clipItems.length) {
      list.innerHTML = '<p class="ps-hint">클립보드가 비어 있어요. 먼저 문자나 메모를 복사해 주세요.</p>';
      $(".ps-clip-bar", box).hidden = true;
      return;
    }
    list.innerHTML = clipItems
      .map(
        (t, i) => `<label class="ps-clip"><input type="checkbox" data-ci="${i}" checked><span>${esc(t)}</span></label>`,
      )
      .join("");
    $(".ps-clip-bar", box).hidden = false;
    updateClipCount();
  }
  const updateClipCount = () => {
    const n = $$("[data-ci]:checked", box).length;
    $(".ps-clip-n", box).textContent = `${clipItems.length}건 중 ${n}건 선택`;
    $('[data-act="clip-use"]', box).disabled = !n;
  };

  box.addEventListener("click", async (e) => {
    const mode = e.target.closest("[data-mode]");
    if (mode && mode.dataset.mode === "file") return $('[name="ps-file"]', box).click();
    if (mode && mode.dataset.mode === "sms")
      return import("./ledger.js").then((m) => m.openSmsInbox()).catch((err) => toast(err.message));
    if (mode) {
      setMode(mode.dataset.mode);
      if (mode.dataset.mode === "clip" && !clipItems.length) readClipboard();
      return;
    }
    if (e.target.closest('[data-act="photo-pick"]')) return $('[name="ps-photo"]', box).click();
    if (e.target.closest('[data-act="clip-read"]')) return readClipboard();
    if (e.target.closest('[data-act="clip-use"]')) {
      const picked = $$("[data-ci]:checked", box).map((x) => clipItems[Number(x.dataset.ci)]);
      return useText(picked.join("\n\n"), `클립보드에서 고른 ${picked.length}건이에요`);
    }
    if (e.target.closest('[data-act="parse"]')) return parse();
    if (e.target.closest('[data-act="ics-pick"]')) return $('[name="ps-ics"]', box).click();
    if (e.target.closest('[data-act="bulk"]')) return submitAll(e.target.closest('[data-act="bulk"]'));
  });
  const onEdit = (e) => {
    if (e.target.matches && e.target.matches("[data-ci]")) return updateClipCount();
    const f = e.target.closest(".ps-row [name]");
    if (!f) return;
    const tr = f.closest(".ps-row");
    if (f.name === "amount" && e.type === "input") {
      const d = f.value.replace(/\D/g, "").slice(0, 12);
      f.value = d ? Number(d).toLocaleString("ko-KR") : "";
    }
    if (f.name === "kind") syncRow(tr);
    markEdited(tr);
    updateFoot();
  };
  box.addEventListener("input", onEdit);
  box.addEventListener("change", onEdit);
  // 📂 파일: 고른 파일을 보고 알아서 넣는 화면을 열어요
  //   PDF → 새마을금고 통장 내역 · 엑셀/CSV에 '승인번호'·'가맹점' 열 → 카드 내역 · 그 밖의 엑셀 → 통장 내역(거래내역 시트)
  box.addEventListener("change", async (e) => {
    if (e.target.name !== "ps-file") return;
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!can("ledger")) return toast("가계부 권한이 있어야 넣을 수 있어요.");
    try {
      const kind = await fileKind(f);
      if (kind === "card") return (await import("./cardimport.js")).openCardImport(f);
      if (kind === "bank") return (await import("./bankimport.js")).openBankImport(f);
      toast("어떤 내역인지 알아보지 못했어요. 새마을금고 거래내역(PDF·엑셀)이나 카드 이용내역 엑셀을 골라 주세요.", {
        ms: 5000,
      });
    } catch (err) {
      toast(err.message);
    }
  });

  async function parse() {
    const text = ta.value;
    if (!text.trim()) return toast("붙여넣은 내용이 없어요.");
    if (can("ledger") && !(store.accounts || []).length) {
      try {
        store.accounts = await api("/accounts");
      } catch {
        /* 계좌 목록 없이도 계속 */
      }
    }
    rows = parsePaste(text, { today: todayStr(), accounts: store.accounts || [] });
    if (!can("ledger")) rows.forEach((r) => r.kind !== "event" && (r.kind = "skip"));
    render();
  }

  function render() {
    if (!rows.length) {
      out.innerHTML = '<p class="ps-sum">찾은 내용이 없어요.</p>';
      return;
    }
    const cnt = (k) => rows.filter((r) => r.kind === k).length;
    const accOpts = (sel) =>
      `<option value="">선택</option>${(store.accounts || []).map((a) => `<option ${a.name === sel ? "selected" : ""}>${esc(a.name)}</option>`).join("")}`;
    const catOpts = (type, sel) => {
      const list = catList(type === "income" ? "income" : "expense").map((c) => c.name);
      if (sel && !list.includes(sel)) list.unshift(sel);
      return `<option value="">미분류</option>${list.map((c) => `<option ${c === sel ? "selected" : ""}>${esc(c)}</option>`).join("")}`;
    };
    const kinds = can("ledger")
      ? [
          ["event", "일정"],
          ["expense", "지출"],
          ["income", "수입"],
          ["skip", "건너뜀"],
        ]
      : [
          ["event", "일정"],
          ["skip", "건너뜀"],
        ];
    out.innerHTML = `
      <p class="ps-sum">${rows.length}건 · 일정 ${cnt("event")} · 지출 ${cnt("expense")} · 수입 ${cnt("income")}${cnt("skip") ? ` · 건너뜀 ${cnt("skip")}` : ""}</p>
      <p class="ps-hint">분석한 값이 들어가 있어요. 고친 칸은 <span class="ed">주황 글자</span>로 보여요. 확인한 뒤 아래 <b>일괄 입력</b>을 눌러 주세요. 넣지 않을 건은 종류를 '건너뜀'으로 바꿔 주세요.${can("ledger") ? "" : " 가계부 권한이 없어 입출금은 건너뛰어요."}</p>
      <div class="ps-scroll"><table class="ps-table"><thead><tr>
        <th class="w-kind">종류</th><th class="w-date">날짜</th><th class="w-time">시간</th><th class="w-title">내용</th><th class="w-amt">금액</th>
        <th class="w-meth">결제</th><th class="w-acc">카드·계좌</th><th class="w-cat">분류</th><th class="w-st">상태</th></tr></thead><tbody>
      ${rows
        .map(
          (r, i) => `<tr class="ps-row${r.sure ? "" : " ps-warn"}" data-i="${i}">
          <td><select name="kind">${kinds.map(([k, l]) => `<option value="${k}" ${k === r.kind ? "selected" : ""}>${l}</option>`).join("")}</select></td>
          <td><input type="date" name="date" value="${esc(r.date)}"></td>
          <td><div class="ps-times"><input type="time" name="time" value="${esc(r.time)}"><input type="time" name="end_time" value="${esc(r.end_time)}" title="끝 시간"></div></td>
          <td><input name="title" maxlength="100" value="${esc(r.title)}"><span class="ps-raw">${esc(r.raw)}</span><span class="ps-err" hidden></span></td>
          <td><input name="amount" inputmode="numeric" value="${r.amount ? r.amount.toLocaleString("ko-KR") : ""}"></td>
          <td><select name="method"><option ${r.method === "카드" ? "selected" : ""}>카드</option><option ${r.method === "현금" ? "selected" : ""}>현금</option></select></td>
          <td><select name="account">${accOpts(r.account)}</select></td>
          <td><select name="category">${catOpts(r.kind, r.category)}</select></td>
          <td><span class="ps-st"></span></td>
        </tr>`,
        )
        .join("")}
      </tbody></table></div>
      <div class="ps-foot"><span class="ps-count"></span><button type="button" class="ps-btn primary" data-act="bulk">일괄 입력</button></div>`;
    // 분석한 처음 값을 기억해 두고, 달라지면 글자색을 바꿔요.
    $$(".ps-row", out).forEach((tr) => {
      for (const n of FIELDS) {
        const f = $(`[name="${n}"]`, tr);
        if (f) f.dataset.orig = f.value;
      }
      syncRow(tr);
    });
    updateFoot();
  }

  function markEdited(tr) {
    for (const n of FIELDS) {
      const f = $(`[name="${n}"]`, tr);
      if (f) f.classList.toggle("edited", f.dataset.orig !== undefined && f.value !== f.dataset.orig);
    }
  }

  // 종류에 맞는 칸만 쓰게 해요.
  function syncRow(tr) {
    if (!tr || tr.classList.contains("done")) return;
    const kind = $('select[name="kind"]', tr).value;
    const money = kind === "expense" || kind === "income";
    tr.classList.toggle("skip", kind === "skip");
    for (const n of ["amount", "method", "account", "category"]) $(`[name="${n}"]`, tr).disabled = !money;
    for (const n of ["time", "end_time"]) $(`[name="${n}"]`, tr).disabled = kind !== "event";
    $('[name="date"]', tr).disabled = kind === "skip";
    $('[name="title"]', tr).disabled = kind === "skip";
    if (money) {
      const cat = $('[name="category"]', tr);
      const keep = cat.value;
      const list = catList(kind).map((c) => c.name);
      cat.innerHTML = `<option value="">미분류</option>${(keep && !list.includes(keep) ? [keep, ...list] : list)
        .map((c) => `<option ${c === keep ? "selected" : ""}>${esc(c)}</option>`)
        .join("")}`;
    }
  }

  const pendingRows = () =>
    $$(".ps-row", out).filter((tr) => !tr.classList.contains("done") && $('select[name="kind"]', tr).value !== "skip");

  function updateFoot() {
    const n = pendingRows().length;
    const done = $$(".ps-row.done", out).length;
    const foot = $(".ps-count", out);
    if (foot) foot.textContent = `${done ? `입력 완료 ${done}건 · ` : ""}입력할 건 ${n}건`;
    const btn = $('[data-act="bulk"]', out);
    if (btn) {
      btn.disabled = !n || saving;
      btn.textContent = n ? `일괄 입력 (${n}건)` : "모두 입력했어요";
    }
  }

  // 한 건의 저장 내용. 문제가 있으면 { error }
  function buildRow(tr) {
    const v = (n) => $(`[name="${n}"]`, tr).value.trim();
    const kind = v("kind");
    const date = v("date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "날짜를 골라 주세요." };
    if (kind === "event") {
      const title = v("title");
      if (!title) return { error: "내용을 적어 주세요." };
      const time = v("time");
      const end = v("end_time");
      const src = rows[Number(tr.dataset.i)] || {};
      const endDate = src.end_date && src.end_date > date ? src.end_date : "";
      if (end && !time) return { error: "시작 시간을 넣어 주세요." };
      if (end && !endDate && end <= time) return { error: "끝 시간이 시작보다 빨라요." };
      return {
        kind,
        path: "/events",
        payload: {
          id: src.uid ? icsId(src.uid) : uid(),
          title,
          emoji: suggestEmoji(title),
          cal: "solar",
          date,
          leap: 0,
          end_date: endDate,
          time,
          end_time: end,
          repeat_rule: src.repeat_rule || "none",
          members: "",
          memo: src.memo || "",
        },
      };
    }
    const amount = Number(v("amount").replace(/\D/g, ""));
    if (!amount) return { error: "금액을 넣어 주세요." };
    if (!v("account")) return { error: "카드·계좌를 골라 주세요." };
    return {
      kind,
      path: "/ledger",
      payload: {
        id: uid(),
        date,
        type: kind,
        title: v("title"),
        amount,
        method: v("method"),
        account: v("account"),
        category: v("category"),
        who: "",
        repeat: false,
      },
    };
  }

  async function submitAll(btn) {
    const list = pendingRows();
    if (!list.length || saving) return;
    saving = true;
    btn.disabled = true;
    let ok = 0;
    let bad = 0;
    const changed = new Set();
    for (const tr of list) {
      const st = $(".ps-st", tr);
      const errEl = $(".ps-err", tr);
      errEl.hidden = true;
      tr.classList.remove("bad");
      const job = buildRow(tr);
      const fail = (msg) => {
        bad += 1;
        tr.classList.add("bad");
        st.className = "ps-st";
        st.textContent = "확인";
        errEl.hidden = false;
        errEl.textContent = msg;
      };
      if (job.error) {
        fail(job.error);
        continue;
      }
      st.textContent = "저장 중";
      try {
        const res = await api(job.path, send("POST", job.payload));
        ok += 1;
        const dup = res && res.duplicate;
        changed.add(job.kind === "event" ? "events" : "ledger");
        tr.classList.add("done");
        $$("input, select", tr).forEach((x) => (x.disabled = true));
        st.className = "ps-st ok";
        st.textContent = dup ? "이미 있어요" : "입력됨 ✓";
      } catch (err) {
        fail(err.message);
      }
    }
    saving = false;
    changed.forEach((w) => dataChanged(w));
    updateFoot();
    toast(bad ? `${ok}건 입력했어요. ${bad}건은 빨간 줄을 확인해 주세요.` : `${ok}건 모두 입력했어요.`);
  }
}

// ---------- 사진 글자 읽기 도구 (처음 쓸 때만 받아요) ----------
let tesseractJob = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractJob) {
    tesseractJob = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        tesseractJob = null;
        reject(new Error("글자 읽기 도구를 받지 못했어요"));
      };
      document.head.appendChild(s);
    });
  }
  return tesseractJob;
}

// 사진을 글자 읽기 좋게 다듬기: 작은 글자는 키우고, 흑백으로, 어두운 화면(다크 모드 캡처)은 뒤집고, 대비를 높여요
async function prepareImage(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.max(bmp.width, bmp.height);
  // 긴 변이 2400px 안팎이 되게(작은 캡처는 2~3배로 키우고 아주 큰 사진은 줄여요)
  const scale = Math.max(0.5, Math.min(3, 2400 / side));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close && bmp.close();
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const gray = new Uint8ClampedArray(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    gray[j] = g;
    hist[gray[j]]++;
  }
  // 바탕이 어두우면(중간값이 어두우면) 뒤집어서 '흰 바탕·검은 글자'로
  const n = w * h;
  const pct = (q) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= n * q) return v;
    return 255;
  };
  const invert = pct(0.5) < 110;
  let lo = pct(0.02);
  let hi = pct(0.98);
  if (invert) [lo, hi] = [255 - hi, 255 - lo];
  const span = Math.max(30, hi - lo);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    let g = invert ? 255 - gray[j] : gray[j];
    g = ((g - lo) * 255) / span; // 대비 늘리기
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    g = 255 * Math.pow(g / 255, 1.4); // 글자를 조금 더 진하게
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}

// 사진에서 읽은 글 다듬기: 한글 사이에 잘못 들어간 띄어쓰기(예: '새 마 을 금 고')를 붙이고 빈 줄 정리
function cleanOcr(text) {
  return String(text || "")
    .split("\n")
    .map((line) =>
      line
        .replace(/(?<=[가-힣]) (?=[가-힣](?![가-힣]))/g, "")
        .replace(/[ \t]+/g, " ")
        // 숫자 사이에 끼어든 비슷한 글자 바로잡기: 1O,000 → 10,000 / l2:30 → 12:30
        .replace(/(?<![A-Za-z])[\dOo○Il|][\dOo○Il|,.:/]*(?![A-Za-z])/g, (m) =>
          /\d/.test(m) ? m.replace(/[Oo○]/g, "0").replace(/[Il|]/g, "1") : m,
        )
        // 숫자 사이 띄어쓰기·쉼표 오인식: 12, 500원 → 12,500원 / 12.500원 → 12,500원
        .replace(/(\d{1,3}) ?[,.] ?(\d{3})(?=\s*원)/g, "$1,$2")
        .replace(/(\d) (?=\d{3}\s*원)/g, "$1,")
        .replace(/(\d{1,2}) ?: ?(\d{2})/g, "$1:$2")
        .replace(/(\d) ?\/ ?(\d)/g, "$1/$2")
        .replace(/(?<=\d) (?=원)/g, "")
        .trim(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
