// schedule.js — 조각 2 (읽기용으로 편 사본. 원본: server/schedule.js)
// 이 조각의 이름들: renderDday, rangeText, openDay, renderDay, onDayClick, deleteEvent, openEventView, mediaUrl, evPhotos, photoStrip, pickImages, uploadEventPhoto, REMIND_OPTS, openEventForm, showFormError



/* ================= D-DAY ================= */
async function renderDday() {
  const ul = $(".dd-list", S.panel);
  const from = todayStr();
  const to = addDays(from, DDAY_DAYS);
  const years = [...new Set([from, to].map((d) => Number(d.slice(0, 4))))];
  const hols = await Promise.all(years.map(holidaysForYear));

  // 연휴(설날 연휴·설날·설날 연휴)는 한 줄로 묶습니다.
  const holDays = [];
  for (const h of hols) h.map.forEach((names, d) => d >= from && d <= to && holDays.push({ date: d, names }));
  holDays.sort((a, b) => a.date.localeCompare(b.date));
  const items = [];
  for (const h of holDays) {
    const base = h.names.map((n) => n.replace(" 연휴", ""));
    const prev = items[items.length - 1];
    if (
      prev &&
      prev.hol &&
      addDays(prev.end, 1) === h.date &&
      base.some((b) => prev.base.includes(b) || b === "대체공휴일")
    ) {
      prev.end = h.date;
      continue;
    }
    items.push({ date: h.date, end: h.date, hol: true, base, title: [...new Set(base)].join(", ") });
  }
  // 반복 일정은 가장 가까운 한 번만 보여 줍니다.
  for (const ev of S.events || []) {
    const occ = expandEvent(ev, from, to);
    if (!occ.length) continue;
    const o = occ[0];
    const end = o.multi ? occ[occ.length - 1].date : o.date;
    items.push({ date: o.date, end, ev, nth: o.nth });
  }
  items.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.hol ? -1 : 1) || (a.ev.time || "").localeCompare(b.ev.time || ""),
  );

  const rows = items.map((it) => {
    const when = rangeText(it.date, it.end);
    const dd = ddayText(it.date, from);
    if (it.hol) {
      return `<li class="dd-row hol"><button type="button" class="dd-open" data-date="${it.date}">
        <span class="dd-emoji" aria-hidden="true">🎌</span>
        <span class="dd-main"><b>${esc(it.title)}</b><small>${esc(when)}</small></span>
        <span class="dd-d num${dd === "D-DAY" ? " now" : ""}">${dd}</span></button>${can("edit") ? '<span class="dd-btns ph" aria-hidden="true"></span>' : ""}</li>`;
    }
    const extra = [nthLabel(it.ev, it.nth), it.ev.time ? it.ev.time : ""].filter(Boolean).join(" · ");
    return `<li class="dd-row"><button type="button" class="dd-open" data-date="${it.date}">
      <span class="dd-emoji" aria-hidden="true">${esc(it.ev.emoji)}</span>
      <span class="dd-main"><b>${esc(it.ev.title)}</b><small>${esc(when)}${extra ? ` · ${esc(extra)}` : ""}</small></span>
      <span class="dd-d num${dd === "D-DAY" ? " now" : ""}">${dd}</span></button>
      ${can("edit") ? `<span class="dd-btns"><button type="button" class="btn sm" data-ev-edit="${esc(it.ev.id)}" data-date="${it.date}">수정</button><button type="button" class="btn sm danger" data-ev-del="${esc(it.ev.id)}">삭제</button></span>` : ""}</li>`;
  });
  // 처음 5개만 보이고, 나머지는 펼쳐서 봐요
  const SHOW = 5;
  const more = rows.length - SHOW;
  ul.innerHTML =
    rows.slice(0, SHOW).join("") ||
    `<li class="empty">앞으로 ${DDAY_DAYS}일 동안 공휴일이나 등록된 일정이 없어요.</li>`;
  let wrap = $(".dd-more", S.panel);
  if (!wrap) {
    wrap = document.createElement("details");
    wrap.className = "dd-more";
    ul.after(wrap);
    wrap.addEventListener("toggle", () => {
      S.ddOpen = wrap.open;
      $("summary", wrap).textContent = wrap.open ? "접기" : `${wrap.dataset.n}개 더 보기`;
    });
  }
  wrap.hidden = more <= 0;
  wrap.dataset.n = String(Math.max(0, more));
  wrap.open = !!S.ddOpen && more > 0;
  wrap.innerHTML = `<summary>${wrap.open ? "접기" : `${more}개 더 보기`}</summary><ul class="list dd-list-more">${rows.slice(SHOW).join("")}</ul>`;
}

// 10월 3일 (토) / 10월 3일 (토) ~ 5일 (월) / 9월 30일 (수) ~ 10월 2일 (금)
function rangeText(a, b) {
  if (!b || b === a) return fmtMDW(a);
  const end = a.slice(0, 7) === b.slice(0, 7) ? fmtMDW(b).replace(/^\d+월 /, "") : fmtMDW(b);
  return `${fmtMDW(a)} ~ ${end}`;
}

/* ================= 날짜를 눌렀을 때 ================= */
function openDay(date) {
  S.sel = date;
  markSel();
  const sheet = openSheet({
    title: `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`,
    className: "day-sheet",
    onClose: () => {
      if (S.day && S.day.sheet === sheet) S.day = null;
      S.sel = null;
      markSel();
    },
  });
  S.day = { sheet, date };
  sheet.body.addEventListener("click", onDayClick);
  renderDay();
}

function renderDay() {
  const { sheet, date } = S.day;
  const w = weekday(date);
  const hol = S.hol.get(date) || [];
  const occ = S.occ.get(date) || [];
  const visits = S.visitsBy.get(date) || [];
  const money = S.moneyBy.get(date) || { in: 0, out: 0, items: [] };
  const tone = w === 0 || hol.length ? "red" : w === 6 ? "blue" : "";

  const evRows = occ
    .map((o) => {
      const ev = o.ev;
      const time = ev.time ? `${ev.time}${ev.end_time ? `~${ev.end_time}` : ""}` : "";
      const tags = [
        time,
        ev.cal === "lunar" ? `음력 ${Number(ev.date.slice(5, 7))}월 ${Number(ev.date.slice(8))}일` : "",
        ev.repeat_rule !== "none" ? REPEAT_LABEL[ev.repeat_rule] : "",
        nthLabel(ev, o.nth),
      ].filter(Boolean);
      return `<li><button type="button" class="row ev-row" data-ev="${esc(ev.id)}">
        <span class="row-emoji" aria-hidden="true">${esc(ev.emoji)}</span>
        <span class="row-main"><b>${esc(ev.title)}</b>${tags.length ? `<small>${esc(tags.join(", "))}</small>` : ""}${ev.memo ? `<small class="memo">${esc(ev.memo)}</small>` : ""}${evPhotos(ev).length ? `<small>📷 사진 ${evPhotos(ev).length}장</small>` : ""}</span>
        <span class="row-side">${whoBadges(ev.memberIds)}</span>
      </button></li>`;
    })
    .join("");

  const canEdit = can("edit");
  const empty = !occ.length && !visits.length && !money.items.length;
  sheet.body.innerHTML = `
    <div class="day-hero ${tone}">
      <span class="num day-hero-num">${Number(date.slice(8))}</span>
      <span class="day-hero-text">
        <span class="day-hero-w">${WEEK[w]}요일</span>
        <span class="day-hero-l">음력 ${esc(lunarLabel(date))}</span>
        ${hol.length ? `<span class="day-hero-h">${esc(hol.join(", "))}</span>` : ""}
      </span>
    </div>
    ${
      canEdit
        ? `<div class="choice${can("ledger") ? " three" : ""}">
      <button type="button" class="choice-btn c-place" data-act="place">${ICON.pin}<b>장소</b><small>다녀온 곳·사진</small></button>
      ${can("ledger") ? `<button type="button" class="choice-btn c-money" data-act="money">${ICON.wallet}<b>가계부</b><small>지출·수입</small></button>` : ""}
      <button type="button" class="choice-btn c-event" data-act="event">${CAL_ICON}<b>일정·기념일</b><small>약속·생일</small></button>
    </div>
    <button type="button" class="btn sm" data-act="range" style="margin:6px 0 2px">📅 여기부터 여러 날 고르기 (일정 한꺼번에 넣기·지우기)</button>`
        : ""
    }
    ${empty ? (canEdit ? `<p class="day-empty">아직 기록이 없어요. 위에서 ${can("ledger") ? "장소나 가계부를" : "장소를"} 골라 기록해 보세요.</p>` : '<p class="day-empty">이 날에는 기록이 없어요.</p>') : ""}
    ${occ.length ? `<section class="day-sec"><h3>일정·기념일</h3><ul class="list">${evRows}</ul></section>` : ""}
    ${visits.length ? `<section class="day-sec"><h3>장소 <span class="sec-sum">${visits.length}곳</span></h3><ul class="list">${visits.map(placeRowHtml).join("")}</ul></section>` : ""}
    ${
      money.items.length
        ? `<section class="day-sec"><h3>가계부 <span class="sec-sum num">${money.out ? `<span class="amt-out">지출 ${won(money.out)}</span>` : ""}${money.out && money.in ? " · " : ""}${money.in ? `<span class="amt-in">수입 ${won(money.in)}</span>` : ""}</span></h3><ul class="list">${money.items.map(rowHtml).join("")}</ul></section>`
        : ""
    }`;
}

async function onDayClick(e) {
  if (!S.day) return;
  const date = S.day.date;
  const t = e.target;
  const act = t.closest("[data-act]");
  if (act) {
    if (act.dataset.act === "place") return openPlaceForm({ date });
    if (act.dataset.act === "money") return openMoneyForm({ date });
    if (act.dataset.act === "event") return openEventForm(date);
    if (act.dataset.act === "range") {
      closeSheet(S.day.sheet);
      setTimeout(() => {
        rangeStart(date);
        toast("끝 날짜를 누르세요. 달을 넘겨서 골라도 돼요. (날짜를 길게 눌러도 시작돼요)", { ms: 3500 });
      }, 250);
      return;
    }
  }
  const evBtn = t.closest("[data-ev]");
  if (evBtn) {
    const ev = (S.events || []).find((x) => x.id === evBtn.dataset.ev);
    if (ev) can("edit") ? openEventForm(date, ev) : openEventView(date, ev);
    return;
  }
  const findVisit = (id) => S.visits.find((x) => x.id === id);
  const findMoney = (id) => S.ledger.find((x) => x.id === id);
  const pe = t.closest("[data-pedit]");
  if (pe) return findVisit(pe.dataset.pedit) && openPlaceForm({ visit: findVisit(pe.dataset.pedit) });
  const pd = t.closest("[data-pdel]");
  if (pd) return findVisit(pd.dataset.pdel) && deleteVisit(findVisit(pd.dataset.pdel));
  const po = t.closest("[data-popen]");
  if (po) return findVisit(po.dataset.popen) && openPlaceDetail(findVisit(po.dataset.popen));
  const mco = t.closest("[data-co]");
  if (mco) return import("./ledger.js").then((m) => m.toggleCompany(findMoney(mco.dataset.co), mco));
  const me = t.closest("[data-edit]");
  if (me) return findMoney(me.dataset.edit) && openMoneyForm({ date, entry: findMoney(me.dataset.edit) });
  const md = t.closest("[data-del]");
  if (md) return findMoney(md.dataset.del) && deleteEntry(findMoney(md.dataset.del));
}

/* ================= 일정·기념일 추가/수정 ================= */
async function deleteEvent(ev) {
  const ok = await confirmSheet(
    `'${ev.title}' 일정을 삭제할까요?${ev.repeat_rule !== "none" ? " 반복되는 날짜가 모두 지워져요." : ""}`,
    { ok: "삭제", danger: true },
  );
  if (!ok) return false;
  try {
    await api(`/events/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
    toast("삭제했어요");
    dataChanged("events");
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
}

// 보기만 가능한 사람이 일정을 눌렀을 때: 수정 화면 대신 내용만 보여 줍니다.
function openEventView(date, ev) {
  const tags = [
    ev.time ? `${ev.time}${ev.end_time ? `~${ev.end_time}` : ""}` : "",
    ev.cal === "lunar"
      ? `음력 ${Number(ev.date.slice(5, 7))}월 ${Number(ev.date.slice(8))}일${ev.leap ? " (윤달)" : ""}`
      : "",
    ev.repeat_rule !== "none" ? REPEAT_LABEL[ev.repeat_rule] : "",
  ].filter(Boolean);
  const when =
    ev.repeat_rule === "none" && ev.end_date && ev.end_date !== ev.date
      ? rangeText(ev.date, ev.end_date)
      : fmtMDW(date);
  openSheet({
    title: "일정",
    className: "ev-view-sheet",
    body: Object.assign(document.createElement("div"), {
      className: "ev-view",
      innerHTML: `<div class="ev-view-head"><span class="row-emoji" aria-hidden="true">${esc(ev.emoji)}</span><h3 class="ev-view-title">${esc(ev.title)}</h3></div>
        <p class="ev-view-when">${esc(when)}${tags.length ? ` · ${esc(tags.join(", "))}` : ""}</p>
        ${ev.memberIds && ev.memberIds.length ? `<div class="who-row">${whoBadges(ev.memberIds)}</div>` : '<div class="who-row">가족 모두</div>'}
        ${ev.memo ? `<p class="ev-view-memo">${esc(ev.memo)}</p>` : ""}
        ${photoStrip(
          evPhotos(ev).map((x) => ({ src: mediaUrl(x.thumb || x.id), key: x.id })),
          false,
        )}
        <p class="hint">일정은 기록하기 권한이 있는 사람만 고칠 수 있어요.</p>`,
    }),
  });
  const v = $$(".ev-view-sheet").pop();
  if (v)
    v.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pv]");
      if (!b) return;
      const list = evPhotos(ev);
      openViewer(
        list.map((x) => ({ id: x.id, kind: "image" })),
        Math.max(
          0,
          list.findIndex((x) => x.id === b.dataset.pv),
        ),
      );
    });
}

// ---------- 일정 사진 ----------
const mediaUrl = (id) => `/api/media/${encodeURIComponent(id)}`;
function evPhotos(ev) {
  if (!ev || !ev.photos) return [];
  if (Array.isArray(ev.photos)) return ev.photos;
  try {
    const a = JSON.parse(ev.photos);
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function photoStrip(items, edit) {
  if (!items.length && !edit) return "";
  return `<div class="ev-photos">${items
    .map(
      (x) =>
        `<button type="button" class="ev-ph" data-pv="${esc(x.key)}"><img src="${esc(x.src)}" alt="" loading="lazy">${x.busy ? '<span class="busy">올리는 중</span>' : ""}${edit ? `<span class="x" data-prm="${esc(x.key)}" aria-label="사진 빼기">✕</span>` : ""}</button>`,
    )
    .join("")}</div>`;
}
function pickImages({ multiple = true } = {}) {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.multiple = multiple;
    inp.onchange = () => resolve(Array.from(inp.files || []));
    inp.click();
  });
}
// 원본(긴 변 2000px)과 작은 사진(320px)을 올려요
async function uploadEventPhoto(eventId, file) {
  const id = uid();
  const thumb = uid();
  const q = (o) => new URLSearchParams(o).toString();
  const big = await compressImage(file, 2000, 0.85);
  await api(
    "/media?" +
      q({
        id,
        kind: "image",
        trip_id: eventId,
        name: file.name || "photo.jpg",
        taken_at: new Date(file.lastModified || Date.now()).toISOString(),
      }),
    { method: "POST", headers: { "content-type": "image/jpeg" }, body: big },
  );
  try {
    const small = await compressImage(file, 320, 0.72);
    await api(
      "/media?" + q({ id: thumb, kind: "thumb", trip_id: eventId, parent_id: id, name: file.name || "photo.jpg" }),
      { method: "POST", headers: { "content-type": "image/jpeg" }, body: small },
    );
    return { id, thumb };
  } catch {
    return { id, thumb: "" };
  }
}

// 일정 알림: 시간이 있는 일정은 'N분 전', 하루 종일 일정은 당일 오전 9시 / 전날 저녁 8시
const REMIND_OPTS = [
  ["", "알림 없음"],
  ["at", "시작할 때 (하루 종일이면 당일 아침 9시)"],
  ["10", "10분 전"],
  ["30", "30분 전"],
  ["60", "1시간 전"],
  ["120", "2시간 전"],
  ["prev", "하루 전 (하루 종일이면 전날 저녁 8시)"],
];

function openEventForm(date, ev = null, opts = {}) {
  const editing = !!ev;
  const lunarNow = toLunar(date) || { year: Number(date.slice(0, 4)), month: 1, day: 1, leap: false };
  const st = ev
    ? {
        cal: ev.cal,
        repeat: ev.repeat_rule,
        solar: ev.cal === "solar" ? ev.date : toSolar(...ev.date.split("-").map(Number), !!ev.leap) || date,
        lunar:
          ev.cal === "lunar"
            ? {
                year: Number(ev.date.slice(0, 4)),
                month: Number(ev.date.slice(5, 7)),
                day: Number(ev.date.slice(8)),
                leap: !!ev.leap,
              }
            : toLunar(ev.date) || lunarNow,
      }
    : { cal: "solar", repeat: "none", solar: date, lunar: lunarNow };

  const f = document.createElement("form");
  f.className = "form ev-form";
  f.noValidate = true;
  const years = [];
  for (let y = 2050; y >= 1930; y--) years.push(y);
  f.innerHTML = `
    <label class="field"><span>제목</span><input name="title" maxlength="100" placeholder="예: 지우 생일, 치과 예약" value="${esc(ev ? ev.title : "")}" autocomplete="off"></label>
    <div class="field who-field"><span>누구 일정인가요</span></div>
    <div class="field emoji-field"><span>추천 이모지</span>
      <button type="button" class="emoji-pick" data-act="emoji-open" aria-expanded="false"><span class="emoji-now"></span><small class="emoji-note">제목을 보고 골랐어요 · 눌러서 바꾸기</small></button>
      <input type="hidden" name="emoji" value="${esc(ev ? ev.emoji : suggestEmoji(""))}">
      <div class="emoji-panel" hidden>
        <p class="emoji-gh">✨ 제목에 어울리는 것</p>
        <div class="emoji-grid emoji-rec">${emojiRecHtml(ev ? ev.title : "")}</div>
        ${EMOJI_GROUPS.map(([g, list]) => `<p class="emoji-gh">${esc(g)}</p><div class="emoji-grid">${list.map((x) => `<button type="button" class="emoji-btn" data-emoji="${x}" aria-label="${x}">${x}</button>`).join("")}</div>`).join("")}
        <label class="emoji-custom"><span>직접 입력</span><input name="emoji_custom" maxlength="8" placeholder="키보드 이모지" autocomplete="off"></label>
      </div>
    </div>
    <div class="field"><span>날짜 기준</span>
      <div class="seg cal-seg"><button type="button" data-cal="solar">양력</button><button type="button" data-cal="lunar">음력</button></div>
    </div>
    <div class="solar-box">
      <label class="field"><span>날짜</span><input type="date" name="date" value="${st.solar}"></label>
    </div>
    <div class="lunar-box">
      <div class="lunar-row">
        <label class="field"><span>음력 연도</span><select name="ly">${years.map((y) => `<option value="${y}">${y}</option>`).join("")}</select></label>
        <label class="field"><span>월</span><select name="lm">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join("")}</select></label>
        <label class="field"><span>일</span><select name="ld">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${i + 1}일</option>`).join("")}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="leap"> 윤달</label>
      <p class="lunar-preview"></p>
    </div>
    <div class="field"><span>반복</span>
      <div class="seg rep-seg">${Object.entries(REPEAT_LABEL)
        .map(([k, v]) => `<button type="button" data-rep="${k}">${k === "none" ? "안 함" : v}</button>`)
        .join("")}</div>
    </div>
    <div class="field"><span>시간</span>
      <label class="check"><input type="checkbox" name="allday"> 하루 종일</label>
      <div class="time-row"><input type="time" name="time" aria-label="시작 시간"><span aria-hidden="true">~</span><input type="time" name="end_time" aria-label="끝나는 시간"></div>
    </div>
    ${feat("remind") ? `<label class="field"><span>🔔 알림 <small class="hint">카톡으로 와요 (⚙ 카톡 연결한 사람만)</small></span><select name="remind">${REMIND_OPTS.map(([v, t]) => `<option value="${v}"${(ev ? ev.remind || "" : "") === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}
    ${opts.daily ? `<p class="hint" style="margin:0">📅 <b>${opts.daily.length}일</b>(${fmtMD(opts.daily[0])} ~ ${fmtMD(opts.daily[opts.daily.length - 1])})에 같은 일정을 하루씩 따로 넣어요.</p>` : ""}
    <label class="field end-field"${opts.daily ? " hidden" : ""}><span>끝나는 날 (여러 날 이어지는 일정일 때)</span><input type="date" name="end_date" value="${esc(ev ? ev.end_date : opts.endDate || "")}"></label>
    <label class="field"><span>메모</span><textarea name="memo" rows="3" maxlength="2000">${esc(ev ? ev.memo : "")}</textarea></label>
    <div class="field"><span>사진 <small class="hint">최대 20장</small></span>
      <div class="ev-pics"></div>
      <div class="btn-row"><button type="button" class="btn" data-act="ph-cam">📷 사진 찍기</button><button type="button" class="btn" data-act="ph-pick">🖼 갤러리에서 고르기</button></div>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="btn-row">
      ${editing ? '<button type="button" class="btn danger" data-act="delete">삭제</button>' : ""}
      <button type="submit" class="btn primary">저장</button>
    </div>
    ${editing && ev.created_by ? `<p class="hint">등록한 사람: ${esc(whoLabel(ev.created_by))}</p>` : ""}`;

  const who = whoPicker(ev ? ev.memberIds : "");
  $(".who-field", f).appendChild(who.el);
  // 사진: 이미 올린 것(kept) + 새로 고른 것(fresh, 저장할 때 올려요)
  const evId = ev ? ev.id : uid();
  let kept = evPhotos(ev).slice();
  const fresh = []; // { key, file, url }
  const drawPics = () => {
    $(".ev-pics", f).innerHTML = photoStrip(
      [
        ...kept.map((x) => ({ src: mediaUrl(x.thumb || x.id), key: x.id })),
        ...fresh.map((x) => ({ src: x.url, key: x.key, busy: x.busy })),
      ],
      true,
    );
    const full = kept.length + fresh.length >= 20;
    $$('[data-act="ph-cam"],[data-act="ph-pick"]', f).forEach((b) => (b.disabled = full));
  };
  const addFiles = (files) => {
    const room = 20 - kept.length - fresh.length;
    for (const file of files.slice(0, room)) fresh.push({ key: uid(), file, url: URL.createObjectURL(file) });
    if (files.length > room) toast(`사진은 20장까지예요. ${files.length - room}장은 빼고 넣었어요.`);
    drawPics();
  };
  const sheet = openSheet({
    title: editing ? "일정·기념일 수정" : "일정·기념일 추가",
    body: f,
    onClose: () => fresh.forEach((x) => URL.revokeObjectURL(x.url)),
  });
  drawPics();
  const el = (n) => f.elements[n];

  el("ly").value = String(st.lunar.year);
  el("lm").value = String(st.lunar.month);
  el("ld").value = String(st.lunar.day);
  el("leap").checked = !!st.lunar.leap;
  el("allday").checked = !(ev && ev.time);
  el("time").value = ev && ev.time ? ev.time : "09:00";
  el("end_time").value = ev && ev.end_time ? ev.end_time : "";

  const syncEmoji = () => {
    const v = el("emoji").value.trim();
    $$(".emoji-btn", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.emoji === v)));
    $(".emoji-now", f).textContent = v || "없음";
    $(".emoji-now", f).classList.toggle("none", !v);
    $(".emoji-note", f).textContent = emojiTouched
      ? "직접 고른 이모지 · 눌러서 바꾸기"
      : "제목을 보고 골랐어요 · 눌러서 바꾸기";
  };
  // 새 일정은 제목에 맞춰 이모지를 추천하고, 사용자가 직접 고르면 추천을 멈춥니다.
  let emojiTouched = !!ev;
  const lunarPreview = () => {
    const s = toSolar(el("ly").value, el("lm").value, el("ld").value, el("leap").checked);
    const p = $(".lunar-preview", f);
    if (s) {
      p.textContent = `양력으로 ${Number(s.slice(0, 4))}년 ${fmtDay(s)}`;
      p.classList.remove("warn");
    } else {
      p.textContent = el("leap").checked
        ? "그해에는 이 달의 윤달이 없어요."
        : "그해 그 달에는 이 날짜가 없어요. (매년 반복이면 29일로 표시돼요)";
      p.classList.add("warn");
    }
    return s;
  };
  const sync = () => {
    $$(".cal-seg button", f).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cal === st.cal)));
    $$(".rep-seg button", f).forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.rep === st.repeat));
      b.hidden = st.cal === "lunar" && (b.dataset.rep === "weekly" || b.dataset.rep === "monthly");
    });
    $(".solar-box", f).hidden = st.cal !== "solar";
    $(".lunar-box", f).hidden = st.cal !== "lunar";
    $(".end-field", f).hidden = !(st.cal === "solar" && st.repeat === "none");
    $(".time-row", f).hidden = el("allday").checked;
    if (st.cal === "lunar") lunarPreview();
  };

  f.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest('[data-act="emoji-open"]')) {
      const panel = $(".emoji-panel", f);
      panel.hidden = !panel.hidden;
      $(".emoji-pick", f).setAttribute("aria-expanded", String(!panel.hidden));
      return;
    }
    const em = t.closest(".emoji-btn");
    if (em) {
      emojiTouched = true;
      el("emoji").value = em.dataset.emoji;
      el("emoji_custom").value = "";
      syncEmoji();
      $(".emoji-panel", f).hidden = true;
      $(".emoji-pick", f).setAttribute("aria-expanded", "false");
      return;
    }
    const cal = t.closest("[data-cal]");
    if (cal && cal.dataset.cal !== st.cal) {
      if (cal.dataset.cal === "lunar") {
        const l = toLunar(el("date").value || date);
        if (l) {
          el("ly").value = String(l.year);
          el("lm").value = String(l.month);
          el("ld").value = String(l.day);
          el("leap").checked = l.leap;
        }
        if (st.repeat === "weekly" || st.repeat === "monthly") st.repeat = "none";
      } else {
        const s = toSolar(el("ly").value, el("lm").value, el("ld").value, el("leap").checked);
        if (s) el("date").value = s;
      }
      st.cal = cal.dataset.cal;
      sync();
      return;
    }
    const rep = t.closest("[data-rep]");
    if (rep) {
      st.repeat = rep.dataset.rep;
      sync();
      return;
    }
    if (t.closest('[data-act="delete"]')) {
      if (await deleteEvent(ev)) closeSheet(sheet);
      return;
    }
    if (t.closest('[data-act="ph-cam"]')) {
      const { openMultiCamera } = await import("./camera.js");
      const files = await openMultiCamera({ okText: (n) => `${n}장 넣기` });
      if (files && files.length) addFiles(files);
      return;
    }
    if (t.closest('[data-act="ph-pick"]')) {
      const files = await pickImages();
      if (files.length) addFiles(files);
      return;
    }
    const rm = t.closest("[data-prm]");
    if (rm) {
      e.preventDefault();
      const k = rm.dataset.prm;
      const i = fresh.findIndex((x) => x.key === k);
      if (i >= 0) {
        URL.revokeObjectURL(fresh[i].url);
        fresh.splice(i, 1);
      } else kept = kept.filter((x) => x.id !== k);
      return drawPics();
    }
    const pv = t.closest("[data-pv]");
    if (pv) {
      const items = [
        ...kept.map((x) => ({ id: x.id, kind: "image" })),
        ...fresh.map((x) => ({ src: x.url, kind: "image" })),
      ];
      const keys = [...kept.map((x) => x.id), ...fresh.map((x) => x.key)];
      return openViewer(items, Math.max(0, keys.indexOf(pv.dataset.pv)));
    }
  });
  f.addEventListener("input", (e) => {
    if (e.target.name === "emoji_custom") {
      emojiTouched = true;
      el("emoji").value = e.target.value.trim();
      syncEmoji();
    } else if (e.target.name === "title") {
      const rec = f.querySelector(".emoji-rec");
      if (rec) rec.innerHTML = emojiRecHtml(e.target.value);
      if (!emojiTouched) el("emoji").value = suggestEmoji(e.target.value);
      syncEmoji();
    }
  });
  f.addEventListener("change", (e) => {
    if (["ly", "lm", "ld", "leap"].includes(e.target.name)) lunarPreview();
    if (e.target.name === "allday") sync();
  });

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = el("title").value.trim();
    if (!title) return showFormError(f, "제목을 입력해 주세요.");
    const emoji = el("emoji").value.trim(); // 빈 값 = 이모지 없음
    const allDay = el("allday").checked;
    let dateValue;
    let leap = 0;
    if (st.cal === "solar") {
      dateValue = el("date").value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return showFormError(f, "날짜를 골라 주세요.");
    } else {
      const ly = Number(el("ly").value);
      const lm = Number(el("lm").value);
      const ld = Number(el("ld").value);
      leap = el("leap").checked ? 1 : 0;
      if (!toSolar(ly, lm, ld, !!leap) && !(st.repeat === "yearly" && toSolarLoose(ly, lm, ld, !!leap)))
        return showFormError(f, "그해에는 없는 음력 날짜예요. 날짜를 다시 확인해 주세요.");
      dateValue = `${ly}-${pad2(lm)}-${pad2(ld)}`;
    }
    const endDate = st.cal === "solar" && st.repeat === "none" ? el("end_date").value : "";
    if (endDate && endDate < dateValue) return showFormError(f, "끝나는 날이 시작일보다 빨라요.");
    const payload = {
      id: evId,
      title,
      emoji,
      cal: st.cal,
      date: dateValue,
      leap,
      end_date: endDate && endDate > dateValue ? endDate : "",
      time: allDay ? "" : el("time").value || "",
      end_time: allDay ? "" : el("end_time").value || "",
      repeat_rule: st.repeat,
      members: who.value,
      memo: el("memo").value.trim(),
    };
    if (el("remind")) payload.remind = el("remind").value;
    const btn = f.querySelector('button[type="submit"]');
    await busy(btn, async () => {
      btn.textContent = "저장 중...";
      try {
        // 새 사진을 먼저 하나씩 올리고, 일정에 붙여요
        while (fresh.length) {
          const x = fresh[0];
          btn.textContent = `사진 올리는 중 (${fresh.length}장 남음)`;
          x.busy = true;
          drawPics();
          kept.push(await uploadEventPhoto(evId, x.file));
          URL.revokeObjectURL(x.url);
          fresh.shift();
          drawPics();
        }
        btn.textContent = "저장 중...";
        payload.photos = kept;
        if (editing) await api(`/events/${encodeURIComponent(ev.id)}`, send("PUT", payload));
        else if (opts.daily && opts.daily.length > 1) {
          // 여러 날에 하루씩: 첫날은 이 일정, 나머지는 같은 내용으로 새로
          let i = 0;
          for (const d of opts.daily) {
            btn.textContent = `저장 중… ${++i}/${opts.daily.length}`;
            await api("/events", send("POST", { ...payload, id: i === 1 ? payload.id : uid(), date: d, end_date: "" }));
          }
        } else await api("/events", send("POST", payload));
        closeSheet(sheet);
        toast(opts.daily && opts.daily.length > 1 ? `${opts.daily.length}일에 넣었어요` : "저장했어요");
        dataChanged("events");
      } catch (err) {
        showFormError(f, err.message);
      }
    });
  });

  syncEmoji();
  sync();
  if (!editing) setTimeout(() => el("title").focus(), 250);
}

function showFormError(form, msg) {
  const p = $(".form-error", form);
  if (!p) return toast(msg);
  p.textContent = msg;
  p.hidden = false;
  p.scrollIntoView({ block: "nearest", behavior: "smooth" });
}