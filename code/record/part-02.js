// record.js — 조각 2 (읽기용으로 편 사본. 원본: server/record.js)
// 이 조각의 이름들: openFutureLeave, openDay, reloadAll, noteHtml, edgeInfo, openSettings, xlDate, xlMin, parseWorkBook, importWorkBook, openAreaEditor, openShImport, zipJob, loadZip, whoPickHtml, setWho



// ---------- 하루: 근태 · 제외시간 · 시각 고치기 ----------
// kind: 'sleep'(헬스) 또는 'work'(근무) — 고르는 창도 따로 떠요. 저장할 때 다른 쪽 값은 그대로 둬요.
// 앞날(내일부터): 근태만 미리 넣어요. 출퇴근·제외시간은 그날이 되어야 넣을 수 있어요.
function openFutureLeave(date) {
  const r = R.days.get(date) || { date };
  const leave0 = Number(r.leave_h) || 0;
  const form = document.createElement("form");
  form.className = "rec-form";
  form.innerHTML = `
    <div class="row-leave">
      <label>근태<select name="leave_h"><option value="0">없음</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === leave0 ? "selected" : ""}>${h === 8 ? "1일" : `${h}시간`}</option>`).join("")}</select></label>
      <label>내용<input name="leave_note" maxlength="60" value="${esc(r.leave_note || "")}" placeholder="예: 연차, 반차, 병가"></label>
    </div>
    <p class="auto">앞날은 근태만 미리 넣을 수 있어요. 출퇴근·제외시간은 그날이 되면 넣어요. '1일'은 그달 근무일수에서 하루, 필수근무시간에서 8시간이 빠져요.</p>
    <p class="err" hidden></p>
    <div class="acts">${leave0 ? '<button type="button" class="rec-btn" data-act="clear">근태 지우기</button>' : ""}<button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({
    title: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 근태 (미리)`,
    body: form,
  });
  const err = form.querySelector(".err");
  const save = async (btn, h, note) => {
    try {
      await busy(btn, () =>
        api(
          `/records/day/${date}`,
          send("PUT", {
            sleep_start: null,
            sleep_end: null,
            work_in: null,
            work_out: null,
            leave_h: h,
            leave_note: h ? note : "",
            extra_min: 0,
            work_min: null,
            to_min: 0,
            edge_skip: 0,
          }),
        ),
      );
      if (h) R.days.set(date, { date, leave_h: h, leave_note: note, future: 1 });
      else R.days.delete(date);
      closeSheet(sheet);
      toast(h ? "근태를 미리 넣었어요" : "근태를 지웠어요");
      render("work");
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const h = Number(form.querySelector('[name="leave_h"]').value) || 0;
    save(form.querySelector('button[type="submit"]'), h, form.querySelector('[name="leave_note"]').value.trim());
  });
  const clr = form.querySelector('[data-act="clear"]');
  if (clr) clr.addEventListener("click", (e) => save(e.currentTarget, 0, ""));
}

function openDay(date, kind = "work") {
  if (kind === "work" && date > (R.today || todayStr())) return openFutureLeave(date);
  const W = kind === "work";
  const r = R.days.get(date) || { date };
  const a = r.auto || {};
  const hol = isHoliday(date);
  const leave0 = Number(r.leave_h) || 0;
  const extra0 = Number(r.extra_min) || 0;
  const form = document.createElement("form");
  form.className = "rec-form";
  const autoText = (s, e) =>
    s == null && e == null ? "자동 계산 없음" : `자동: ${s == null ? "?" : clock(s)} → ${e == null ? "?" : clock(e)}`;
  // 다른 쪽(헬스/근무)에서 손으로 고친 값은 그대로 다시 보내요
  const autoOf = (n) => {
    const v = (r.auto || {})[n] ?? null;
    return n === "work_out" && v != null && r.to_on ? v - (Number(r.to_min) || 0) * 60 : v; // T/O 반영한 날은 T/O 퇴근 보정으로 계산한 값이 자동값
  };
  const keep = (n) => (r[n] == null || r[n] === autoOf(n) ? null : r[n]);
  form.innerHTML = `${
    W
      ? `
    <div class="rec-tabs">
      <button type="button" data-tab="leave" aria-pressed="${leave0 > 0}">근태</button>
      <button type="button" data-tab="extra" aria-pressed="${extra0 > 0}">제외시간</button>
    </div>
    <div class="rec-panel" data-panel="leave" ${leave0 ? "" : "hidden"}>
      <div class="row-leave">
        <label>시간<select name="leave_h"><option value="0">없음</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((h) => `<option value="${h}" ${h === leave0 ? "selected" : ""}>${h === 8 ? "1일" : `${h}시간`}</option>`).join("")}</select></label>
        <label>내용<input name="leave_note" maxlength="60" value="${esc(r.leave_note || "")}" placeholder="예: 연차, 반차, 병가"></label>
      </div>
      <p class="auto">'1일'은 하루를 쉬는 거예요: 그달 근무일수에서 하루 빠지고 필수근무시간에서 8시간 빠져요. 1~7시간은 필수근무시간에서만 그만큼 빠져요.</p>
    </div>
    <div class="rec-panel" data-panel="extra" ${extra0 ? "" : "hidden"}>
      <div class="row2">
        <label>제외 시간<input name="extra_h" type="number" inputmode="numeric" min="0" max="24" value="${extra0 ? Math.floor(extra0 / 60) : ""}" placeholder="0"></label>
        <label>제외 분<input name="extra_m" type="number" inputmode="numeric" min="0" max="1440" value="${extra0 ? extra0 % 60 : ""}" placeholder="0"></label>
      </div>
      <p class="auto extra-sum"></p>
      <p class="auto">그날 근무시간에서만 더 빼요(기본 휴게시간에 더해져요: 체류 4:29까지 0분, 4:30~8:59 30분, 9시간부터 1시간). 평일일수·필수근무시간에는 영향이 없어요.</p>
    </div>
    <h3>근무 <small class="rec-lbl">${hol ? "주말·공휴일" : "평일"}</small></h3>
    <div class="row2" style="align-items:start">
      <div class="to-wrap"><div class="to-head"><span>출근${r.in_src === "punch" ? " <small>🔊 볼륨키</small>" : r.in_src === "gps" ? " <small>📍 회사 영역</small>" : ""}</span></div><input type="datetime-local" name="work_in" value="${toLocal(r.work_in)}"><small class="ref" data-ref="work_in"></small>
</div>
      <div class="to-wrap"><div class="to-head"><span>퇴근${r.out_src === "punch" ? " <small>🔊 볼륨키</small>" : r.out_src === "gps" ? " <small>📍 회사 영역</small>" : ""}</span></div><input type="datetime-local" name="work_out" value="${toLocal(r.work_out)}"><small class="ref" data-ref="work_out"></small>
</div>
    </div>
    <label>최종 근무시간 (시:분) <input name="work_min" inputmode="numeric" placeholder="비우면 출퇴근으로 계산" value="${r.work_min != null ? hhmm(r.work_min) : ""}"></label>
    <p class="auto">${autoText(a.work_in, a.work_out)}${r.work_src === "cleared" ? " · <b>지금은 근무 기록을 지운 상태예요</b>" : ""}${r.work_min != null ? " · 최종 근무시간이 있으면 그 값을 근무시간으로 써요" : ""}</p>
    <button type="button" class="rec-btn" data-act="work-clear" style="margin-bottom:6px">${r.work_src === "cleared" ? "근무 기록 되살리기" : "이 날 근무 기록 지우기"}</button>`
      : `
    <h3>수면 <small class="rec-lbl">${esc(date)}에 일어난 잠</small></h3>
    <div class="row2">
      <label>취침<input type="datetime-local" name="sleep_start" value="${toLocal(r.sleep_start)}"></label>
      <label>기상<input type="datetime-local" name="sleep_end" value="${toLocal(r.sleep_end)}"></label>
    </div>
    <p class="auto">${autoText(a.sleep_start, a.sleep_end)}${r.sleep_src === "signal" ? " (휴대폰 신호)" : r.sleep_src === "watch" ? " (갤럭시 워치)" : ""}</p>
    ${r.stages ? `<p class="auto">수면 단계: 깊은잠 <b>${hhmm(r.stages.deep)}</b> · 렘 <b>${hhmm(r.stages.rem)}</b> · 얕은잠 <b>${hhmm(r.stages.light)}</b> · 깸 ${hhmm(r.stages.awake)}</p>` : ""}
    ${r.hr ? `<p class="auto">심박: 하루 평균 <b>${r.hr.avg}</b> · 가장 낮을 때 <b>${r.hr.min}</b> bpm</p>` : ""}
    <label>걸음 수 <small class="rec-lbl">${r.steps_fixed ? "손으로 고친 값 · 비우면 원래 값으로" : "틀리면 삼성헬스 숫자로 고쳐요"}</small><input name="steps_fix" inputmode="numeric" value="${r.steps != null ? r.steps : ""}" placeholder="예: 15742"></label>`
  }
    <div class="calc"></div>
    <p class="err" hidden></p>
    <div class="acts"><button type="button" class="rec-btn" data-act="reset">${W ? "근무를 자동값으로" : "수면을 자동값으로"}</button><button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({
    title: `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 ${W ? "근무" : "헬스"}`,
    body: form,
  });
  const el = (n) => form.querySelector(`[name="${n}"]`);
  const err = form.querySelector(".err");

  form.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]");
    if (!tab) return;
    const panel = form.querySelector(`[data-panel="${tab.dataset.tab}"]`);
    panel.hidden = !panel.hidden;
    tab.setAttribute("aria-pressed", String(!panel.hidden));
    // 제외시간을 처음 열면 10분을 기본으로 넣어 둬요
    if (!panel.hidden && tab.dataset.tab === "extra" && !extraMin()) {
      el("extra_h").value = "0";
      el("extra_m").value = "10";
      showExtra();
      showCalc();
    }
    if (!panel.hidden) panel.querySelector("select, input").focus();
  });
  // 분을 60 넘게 적으면 시간·분으로 나눠 보여 줘요 (예: 90분 → 1시간 30분)
  const extraMin = () =>
    Math.max(0, Math.floor(Number(el("extra_h").value) || 0)) * 60 +
    Math.max(0, Math.floor(Number(el("extra_m").value) || 0));
  const showExtra = () => {
    const t = extraMin();
    form.querySelector(".extra-sum").textContent = t ? `= ${Math.floor(t / 60)}시간 ${t % 60}분 빼요` : "";
  };
  // 빈 출퇴근 칸을 누르면 그 날짜로 먼저 채워요 (안 그러면 달력이 오늘 날짜로 열려요)
  if (W)
    for (const [n, hm] of [
      ["work_in", "09:00"],
      ["work_out", "18:00"],
    ])
      el(n).addEventListener("focus", () => {
        if (!el(n).value) el(n).value = `${date}T${hm}`;
      });
  if (W) {
    el("extra_m").addEventListener("change", () => {
      const t = extraMin();
      if (Number(el("extra_m").value) >= 60) {
        el("extra_h").value = Math.floor(t / 60);
        el("extra_m").value = t % 60;
      }
      showExtra();
    });
    form.addEventListener("input", showExtra);
    showExtra();
  }

  // T/O 시간 반영: 켜면 자동 퇴근을 'T/O 퇴근 보정'으로 계산해요(보통 날 보정과 따로 평균). 차이만큼 퇴근 칸을 옮겨요.
  const cfgShift = (Number(R.cfg.out_to_min ?? (Number(R.cfg.out_min) || 0) + 3) || 0) - (Number(R.cfg.out_min) || 0);
  const SHIFT = r.to_on ? Number(r.to_min) || 0 : cfgShift; // 분
  const toOn = () => !!r.to_on;
  if (W && el("to_adj"))
    el("to_adj").addEventListener("change", () => {
      // 앱이 인식한 값이면 T/O만큼 옮기고, 직접 넣은 시각은 그대로 둬요
      const on = el("to_adj").checked;
      const v = fromLocal(el("work_out").value);
      const before = a.work_out != null ? a.work_out - (on ? 0 : SHIFT * 60) : null; // 체크를 바꾸기 전의 자동값
      if (a.work_out != null && (v == null || v === before))
        el("work_out").value = toLocal(a.work_out - (on ? SHIFT * 60 : 0));
      showCalc();
    });
  const values = () => {
    if (!W)
      return { leave_h: Number(r.leave_h) || 0, leave_note: r.leave_note || "", extra_min: Number(r.extra_min) || 0 };
    const leavePanel = !form.querySelector('[data-panel="leave"]').hidden;
    const extraPanel = !form.querySelector('[data-panel="extra"]').hidden;
    return {
      leave_h: leavePanel ? Number(el("leave_h").value) : 0,
      leave_note: leavePanel ? el("leave_note").value.trim() : "",
      extra_min: extraPanel ? extraMin() : 0,
    };
  };
  const showCalc = () => {
    if (!W) {
      const sl = sleepMin({
        sleep_start: fromLocal(el("sleep_start").value),
        sleep_end: fromLocal(el("sleep_end").value),
      });
      form.querySelector(".calc").innerHTML = `수면 ${sl == null ? "–" : hhmm(sl)}`;
      return;
    }
    const v = values();
    const wm = parseHM(el("work_min").value);
    const rec = {
      date,
      work_in: fromLocal(el("work_in").value),
      work_out: fromLocal(el("work_out").value),
      extra_min: Number.isNaN(v.extra_min) ? 0 : v.extra_min,
      work_min: el("work_min").value.trim() && !Number.isNaN(wm) ? wm : null,
    };
    const w = workDay(rec, hol);
    const parts = [];
    if (v.leave_h) parts.push(`근태 ${v.leave_h}시간${v.leave_note ? ` (${esc(v.leave_note)})` : ""}`);
    if (w) {
      parts.push(
        `출근 ${clock(rec.work_in)} · 퇴근 ${clock(rec.work_out)} · 제외 ${hhmm(w.excl)} · 근무 <b>${hhmm(w.work)}</b>`,
      );
      parts.push(
        hol
          ? `특근 ${hhmm(w.special)} · 추가특근 ${hhmm(w.specialExtra)} · 심야 ${hhmm(w.night)}`
          : `초과 ${hhmm(w.ot)} · 심야 ${hhmm(w.night)}`,
      );
    } else parts.push("근무 –");
    form.querySelector(".calc").innerHTML = parts.join("<br>");
  };
  // 고친 칸 아래에 앱이 인식한 값(수정 전)을 적어 둬요
  const showRef = () => {
    if (!W) return;
    for (const n of ["work_in", "work_out"]) {
      const box = form.querySelector(`[data-ref="${n}"]`);
      if (!box) continue;
      const auto = n === "work_out" && a.work_out != null && toOn() ? a.work_out - SHIFT * 60 : (a[n] ?? null);
      const x = fromLocal(el(n).value);
      box.textContent =
        x === auto
          ? ""
          : auto == null
            ? "앱 인식 없음"
            : `수정 전 ${clock(auto)}${n === "work_out" && toOn() ? " · T/O" : ""}`;
      box.title = "앱이 위치 기록으로 인식한 시각";
    }
  };
  const showAll = () => {
    showCalc();
    showRef();
  };
  form.addEventListener("input", showAll);
  form.addEventListener("change", showAll);
  form.addEventListener("click", () => setTimeout(showAll, 0));
  showAll();

  const put = async (payload) => {
    const res = await api(`/records/day/${date}`, send("PUT", payload));
    R.days.delete(date);
    closeSheet(sheet);
    const e = res && res.edge;
    if (e && e.changed) {
      R.cfg = { ...R.cfg, in_min: e.in_min, out_min: e.out_min, out_to_min: e.out_to_min, edge_auto: e };
      toast(
        `저장했어요 · 출퇴근 보정이 출근 +${e.in_min}분, 퇴근 −${e.out_min}분, T/O 퇴근 −${e.out_to_min}분으로 바뀌었어요(오늘부터)`,
        { ms: 4500 },
      );
    } else toast("저장했어요");
    await reloadAll();
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = values();
    if (Number.isNaN(v.extra_min) || v.extra_min > 1440) {
      err.hidden = false;
      err.textContent = "제외시간은 00:00 모양으로 넣어 주세요.";
      return;
    }
    // 자동값과 같은 시각은 비워 둬서 계속 자동 계산을 따르게 해요.
    const tv = (n) => {
      const x = fromLocal(el(n).value);
      const auto = n === "work_out" && a.work_out != null && toOn() ? a.work_out - SHIFT * 60 : (a[n] ?? null);
      return x === auto ? null : x;
    };
    const btn = form.querySelector('button[type="submit"]');
    if (!W) {
      // 헬스 창: 수면(+걸음 고치기)만 바꾸고 근무 쪽은 그대로
      try {
        const stText = el("steps_fix").value.replace(/[^0-9]/g, "");
        const stNow = stText === "" ? null : Number(stText);
        if (stNow !== (r.steps ?? null) || (r.steps_fixed && stText === ""))
          await api("/health/fix", send("PUT", { date, steps: stNow }));
        await busy(btn, () =>
          put({
            sleep_start: tv("sleep_start"),
            sleep_end: tv("sleep_end"),
            work_in: keep("work_in"),
            work_out: keep("work_out"),
            work_clear: r.work_src === "cleared" ? 1 : 0,
            to_min: r.to_on ? 1 : 0,
            edge_skip: Number(r.edge_skip) || 0,
            ...v,
          }),
        );
      } catch (ex) {
        err.hidden = false;
        err.textContent = ex.message;
      }
      return;
    }
    try {
      const wi = tv("work_in");
      const wo = tv("work_out");
      // 지운 날은 시각을 새로 넣지 않는 한 계속 지운 상태로 둬요
      const keepClear = r.work_src === "cleared" && !el("work_in").value && !el("work_out").value ? 1 : 0;
      const wmText = el("work_min").value.trim();
      const wm = wmText ? parseHM(wmText) : null;
      if (wmText && (Number.isNaN(wm) || wm > 1440)) {
        err.hidden = false;
        err.textContent = "최종 근무시간은 10:45 모양으로 넣어 주세요.";
        return;
      }
      await busy(btn, () =>
        put({
          sleep_start: keep("sleep_start"),
          sleep_end: keep("sleep_end"),
          work_in: wi,
          work_out: wo,
          work_clear: keepClear,
          work_min: wm,
          to_min: toOn() ? 1 : 0,
          edge_skip: Number(r.edge_skip) || 0,
          ...v,
        }),
      );
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
  if (W)
    form.querySelector('[data-act="work-clear"]').addEventListener("click", async (e) => {
      try {
        await busy(e.currentTarget, () =>
          api("/records/clear", send("POST", { dates: [date], restore: r.work_src === "cleared" })),
        );
        R.days.delete(date);
        closeSheet(sheet);
        toast(r.work_src === "cleared" ? "근무 기록을 되살렸어요" : "이 날 근무 기록을 지웠어요");
        await reloadAll();
      } catch (ex) {
        err.hidden = false;
        err.textContent = ex.message;
      }
    });
  form.querySelector('[data-act="reset"]').addEventListener("click", async (e) => {
    try {
      await busy(e.currentTarget, () =>
        put(
          W
            ? {
                sleep_start: keep("sleep_start"),
                sleep_end: keep("sleep_end"),
                work_in: null,
                work_out: null,
                leave_h: 0,
                leave_note: "",
                extra_min: 0,
                work_min: null,
              }
            : {
                sleep_start: null,
                sleep_end: null,
                work_in: keep("work_in"),
                work_out: keep("work_out"),
                work_clear: r.work_src === "cleared" ? 1 : 0,
                to_min: r.to_on ? 1 : 0,
                edge_skip: Number(r.edge_skip) || 0,
                ...values(),
              },
        ),
      );
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
}

async function reloadAll() {
  await Promise.all([loadMonth("sleep"), R.work && loadMonth("work")]);
  loadYear();
}

// ---------- 근무 설정 ----------
function noteHtml(wage, thr) {
  const { y: Y, m: M } = R.cal.work;
  const lim = monthLimits(Y, M, isHoliday, 0, 0);
  const w = `${won(wage)}원`;
  return `<b>① 평일초과근로수당</b> = (평일초과근로시간 - 초과기준시간) x 시급 x 1.5<br>
    &nbsp;&nbsp;※ 평일초과근로시간 = 한 달 평일 근무시간 합계 − 필수근무시간 (진행 중인 달은 어제까지 기준)<br>
    <b>② 휴일근로수당</b> = (휴일근로시간 x 시급 x 1.5) + (휴일초과근로시간 x 시급 x 0.5)<br>    &nbsp;&nbsp;※ 시간(초과기준시간 뺀 평일초과·휴일·휴일초과·심야)은 소수점 둘째 자리에서 올림, 수당은 일의 자리에서 올림 (예: 14.678시간 → 14.7시간)<br>
    &nbsp;&nbsp;※ 휴일초과근로시간은 휴일근로시간이 8시간 이상일 때, 8시간을 뺀 초과근로 시간<br>
    <b>③ 필수근무시간</b> = (평일일수 × 8시간 or 40시간 ÷ 7일 × 월일수) 中 적은 값 - 비근무일수 × 8시간<br>
    &nbsp;&nbsp;※ (근로일수 - 비근무근태(휴가)일수) × 8시간 : 사내 필수근무시간 기준<br>
    &nbsp;&nbsp;※ 40시간 ÷ 7일 × 월일수 : 고용노동부 법정근로시간 변경 기준<br>
    <b>④ 최대근무시간</b> = 52시간 ÷ 7일 x 월일수<br>
    <hr style="border:0;border-top:1px solid var(--rule);margin:8px 0">
    지금 값: 시급 ${w} · 초과기준시간 ${thr}시간<br>
    ${M}월: 평일 ${lim.weekdays}일 × 8 = ${hhmm(lim.byDays * 60)}, 40 ÷ 7 × ${lim.days} = ${hhmm(lim.byLaw * 60)} → 적은 값 ${hhmm(Math.min(lim.byDays, lim.byLaw) * 60)} − 근태시간 · 최대 ${hhmm(lim.max * 60)}<br>
    심야(22시 이후): 8시간을 넘긴 시간이면 초과 1.5배(①, 초과기준시간 적용) + 심야 0.5배 = 시급의 2배예요. 8시간 안이면 심야 0.5배만 더해져요.<br>
    근태: 8시간 = 하루 휴가(근무일수와 필수근무시간에서 빠짐), 8시간 미만 = 필수근무시간에서만 그 시간만큼 빠짐.<br>
    제외시간: 그날 근무시간에서만 빠져요(기본 휴게시간에 더해짐 — 체류 4:29까지 0분, 4:30~8:59 30분, 9시간부터 1시간).`;
}

// 마지막 자동 보정 결과 한 줄
function edgeInfo(cfg) {
  const a = cfg.edge_auto;
  if (cfg.auto_edge === false) return "자동 보정 꺼짐 · 위 값을 그대로 써요.";
  if (!a) return "아직 자동 보정 기록이 없어요. 10/28 퇴근부터 근무한 날이 쌓이면 반영돼요.";
  const one = (n, ed, avg, v, sign) =>
    n ? `${n}일(고친 날 ${ed}일) 평균 ${sign}${avg}분 → ${sign}${v}분` : "기록 없음";
  return `${Number(a.at.slice(5, 7))}/${Number(a.at.slice(8))} 자동 보정 · 출근 ${one(a.n_in, a.edited_in, a.avg_in, a.in_min, "+")} · 퇴근 ${one(a.n_out, a.edited_out, a.avg_out, a.out_min, "−")}${a.out_to_min != null ? ` · T/O 퇴근 ${one(a.n_to, a.edited_to, a.avg_to, a.out_to_min, "−")}` : ""}`;
}

function openSettings() {
  const cfg = R.cfg;
  let areas = (cfg.areas || []).map((x) => JSON.parse(JSON.stringify(x)));
  const form = document.createElement("form");
  form.className = "rec-form";
  form.innerHTML = `
    <div class="row2">
      <label>시급 (원)<input name="wage" inputmode="numeric" value="${won(cfg.wage)}"></label>
      <label>초과기준시간 (시간)<input name="threshold" type="number" min="0" max="300" step="0.5" value="${cfg.threshold}"></label>
    </div>
    <p class="hint" style="margin:-4px 0 10px">💰 급여 명세서에 연봉계약서를 넣으면 계약기간 달은 계약서 시급을 써요(회사 엑셀 시급이 있으면 그 값). 이 시급은 그 밖의 달에 써요.</p>
    <h3>출근·퇴근 시각 보정</h3>
    <div class="row3">
      <label>출근 + (분)<input name="in_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.in_min ?? 3}"></label>
      <label>퇴근 − (분)<input name="out_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.out_min ?? 3}"></label>
      <label>T/O 퇴근 − (분)<input name="out_to_min" type="number" inputmode="numeric" min="0" max="60" value="${cfg.out_to_min ?? Number(cfg.out_min ?? 3) + 3}"></label>
    </div>
    <p class="auto">출근 = 영역에 들어온 시각 + 분 · 퇴근 = 영역을 벗어난 시각 − 분. T/O 시간을 넣은 날은 'T/O 퇴근' 값을 쓰고, 자동 보정도 T/O 날끼리만 따로 평균내요.</p>
    <label class="auto-row" style="display:flex;align-items:center;gap:8px;flex-direction:row"><input type="checkbox" name="auto_edge" ${cfg.auto_edge !== false ? "checked" : ""} style="width:20px;height:20px;flex:none"> <span>직접 고친 출퇴근 시각으로 <b>자동 보정</b> (10/28부터 누적, 30일 넘으면 최근 30일 평균)</span></label>
    <p class="auto edge-info">${edgeInfo(cfg)}</p>
    <p class="auto">주차장에서 사무실까지 걷는 시간처럼, 영역 경계와 실제 태깅 사이의 시간이에요(0~60분). 바뀌면 <b>그날부터</b> 적용되고, 지난 날짜의 기록(자동·직접 고친 값 모두)은 그대로예요. 자동 보정은 출퇴근 시각을 고칠 때마다, 그리고 매일 새벽에 다시 계산해요. 10/28 퇴근부터 근무한 모든 날을 평균내요. 고친 날은 고친 만큼의 차이로, 고치지 않은 날은 자동값이 맞은 날(그날 보정값 그대로)로 넣어요. 30일이 넘으면 오늘 기준 최근 30일만 써요.</p>
    <h3>과거 근무시간 가져오기</h3>
    <p class="auto">엑셀의 <b>'일일 근무시간'</b>(날짜·근무시간) 시트는 그날 <b>최종 근무시간</b>으로, <b>'월별 근무시간'</b>(시급·필수·최대·오티비) 시트는 그달 회사 기준 값으로 한꺼번에 넣어요. 다시 넣으면 같은 날짜는 새 값으로 바뀌어요.</p>
    <button type="button" class="rec-btn" data-act="work-import">📥 근무시간 엑셀 고르기</button><input type="file" name="work-file" accept=".xlsx" hidden>
    <p class="auto work-import-st"></p>
    <h3>근무지 영역</h3>
    <p class="auto">지도에서 사업장 테두리를 따라 점을 찍어 그려요. 여러 곳을 넣으면 어느 곳이든 들어오면 출근, 마지막으로 나간 시각이 퇴근이에요.</p>
    <div class="rec-areas"></div>
    <button type="button" class="rec-btn" data-act="area-add">+ 근무지 그리기</button>
    <h3>참고사항</h3>
    <div class="rec-formula"></div>
    <p class="err" hidden></p>
    <div class="acts"><span></span><button type="submit" class="rec-btn primary">저장</button></div>`;
  const sheet = openSheet({ title: "근무 설정", body: form });
  const el = (n) => form.querySelector(`[name="${n}"]`);
  const err = form.querySelector(".err");
  const wageNum = () => Number(el("wage").value.replace(/\D/g, "")) || 0;
  const showAreas = () => {
    form.querySelector(".rec-areas").innerHTML = areas.length
      ? areas
          .map(
            (x, i) => `<div class="rec-area"><span><b>${esc(x.name)}</b> <small>${esc(areaText(x))}</small></span>
            <button type="button" data-area-edit="${i}">고치기</button><button type="button" data-area-del="${i}">삭제</button></div>`,
          )
          .join("")
      : '<p class="auto">아직 근무지가 없어요.</p>';
  };
  const showNote = () => {
    form.querySelector(".rec-formula").innerHTML = noteHtml(wageNum(), Number(el("threshold").value) || 0);
  };
  showAreas();
  showNote();
  el("wage").addEventListener("input", () => {
    const d = el("wage").value.replace(/\D/g, "").slice(0, 8);
    el("wage").value = d ? Number(d).toLocaleString("ko-KR") : "";
    showNote();
  });
  el("threshold").addEventListener("input", showNote);

  form.querySelector('[name="work-file"]').addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (f) importWorkBook(f, form.querySelector(".work-import-st"));
  });
  form.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="work-import"]')) return form.querySelector('[name="work-file"]').click();
    if (e.target.closest('[data-act="area-add"]')) {
      if (areas.length >= 10) return toast("근무지는 10곳까지 넣을 수 있어요.");
      return openAreaEditor(null, (x) => {
        areas.push(x);
        showAreas();
      });
    }
    const ed = e.target.closest("[data-area-edit]");
    if (ed) {
      const i = Number(ed.dataset.areaEdit);
      return openAreaEditor(areas[i], (x) => {
        areas[i] = x;
        showAreas();
      });
    }
    const del = e.target.closest("[data-area-del]");
    if (del) {
      areas.splice(Number(del.dataset.areaDel), 1);
      showAreas();
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inMin = Number(el("in_min").value);
    const outMin = Number(el("out_min").value);
    const outToMin = Number(el("out_to_min").value);
    if (![inMin, outMin, outToMin].every((v) => Number.isInteger(v) && v >= 0 && v <= 60)) {
      err.hidden = false;
      err.textContent = "출근·퇴근 보정은 0~60분으로 넣어 주세요.";
      return;
    }
    const payload = {
      wage: wageNum(),
      threshold: Number(el("threshold").value),
      areas,
      in_min: inMin,
      out_min: outMin,
      out_to_min: outToMin,
      auto_edge: el("auto_edge").checked,
    };
    const btn = form.querySelector('button[type="submit"]');
    try {
      await busy(btn, async () => {
        R.cfg = await api("/records/config", send("PUT", payload));
        // 근무지가 바뀌면 출퇴근을 다시 계산해요. 보정값만 바뀌면 오늘·어제만 새로 계산돼요.
        R.days.clear();
        closeSheet(sheet);
        toast("저장했어요");
        await reloadAll();
      });
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    }
  });
}

// ---------- 과거 근무시간 엑셀 ----------
// '일일 근무시간': [_, 날짜, 근무시간(시:분)] · '월별 근무시간': [_, '23년 1월', 시급, 필수, 최대, 오티비시간, 평일오티비(원)]
const xlDate = (v) => {
  if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = String(v || "").match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
  return m ? `${m[1]}-${pad2(m[2])}-${pad2(m[3])}` : "";
};
const xlMin = (v) => {
  if (typeof v === "number") return Math.round((v % 1 === 0 && v > 1 ? v / 24 : v % 1) * 1440); // 시간 값(하루의 몇 분의 1)
  const m = String(v || "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
export function parseWorkBook(sheets) {
  const days = [];
  const months = [];
  for (const [name, aoa] of Object.entries(sheets)) {
    const head = aoa.findIndex((r) => r && r.some((c) => /날짜|세부내역/.test(String(c || ""))));
    if (head < 0) continue;
    const H = aoa[head].map((c) => String(c || "").replace(/\s/g, ""));
    if (H.some((h) => h === "날짜")) {
      const cd = H.indexOf("날짜");
      const cw = H.findIndex((h) => /근무시간/.test(h));
      for (const r of aoa.slice(head + 1)) {
        if (!r || r[cd] == null || r[cd] === "") continue;
        const date = xlDate(r[cd]);
        const min = xlMin(r[cw]);
        if (date && Number.isFinite(min) && min >= 0 && min <= 1440) days.push({ date, min });
      }
    } else if (H.some((h) => h === "세부내역")) {
      const ci = (re) => H.findIndex((h) => re.test(h));
      const c = {
        k: ci(/세부내역/),
        wage: ci(/시급/),
        req: ci(/필수/),
        max: ci(/최대/),
        ot: ci(/오티비발생|오티비\(시|발생근무/),
        pay: ci(/평일오티비|오티비\(원/),
      };
      for (const r of aoa.slice(head + 1)) {
        const m = String((r && r[c.k]) || "").match(/(\d{2,4})\s*년\s*(\d{1,2})\s*월/);
        if (!m) continue;
        const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
        const n = (i) => (i >= 0 && r[i] !== "" && r[i] != null && Number.isFinite(Number(r[i])) ? Number(r[i]) : null);
        months.push({
          ym: `${y}-${pad2(m[2])}`,
          wage: n(c.wage),
          required: n(c.req),
          max: n(c.max),
          ot: n(c.ot),
          pay: n(c.pay),
        });
      }
    }
    void name;
  }
  return { days, months };
}
async function importWorkBook(file, st) {
  st.textContent = "읽는 중이에요…";
  try {
    const { loadXlsx } = await import("./bankimport.js");
    const X = await loadXlsx();
    const wb = X.read(await file.arrayBuffer(), { cellDates: false });
    const sheets = {};
    for (const n of wb.SheetNames) sheets[n] = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
    const { days, months } = parseWorkBook(sheets);
    if (!days.length && !months.length) {
      st.textContent = "'일일 근무시간'(날짜·근무시간)이나 '월별 근무시간'(세부내역·시급…) 표를 찾지 못했어요.";
      return;
    }
    const range = days.length ? `${days[0].date} ~ ${days[days.length - 1].date}` : "";
    st.textContent = `일일 ${days.length}일(${range}) · 월별 ${months.length}달 넣는 중…`;
    for (let i = 0; i < days.length; i += 1000)
      await api("/records/import", send("POST", { days: days.slice(i, i + 1000), months: i === 0 ? months : [] }));
    if (!days.length) await api("/records/import", send("POST", { days: [], months }));
    st.textContent = `넣었어요: 일일 ${days.length}일 · 월별 ${months.length}달. 달력에 바로 반영돼요.`;
    toast("과거 근무시간을 넣었어요");
    R.days.clear();
    await reloadAll();
  } catch (err) {
    st.textContent = `넣지 못했어요: ${err.message || err}`;
  }
}

// 지도에 근무지 테두리 그리기. 점을 차례로 찍으면 다각형이 돼요.
async function openAreaEditor(area, onDone) {
  const box = document.createElement("div");
  box.className = "rec-form";
  box.innerHTML = `
    <label>이름<input name="aname" maxlength="40" value="${esc(area ? area.name : "")}" placeholder="예: 기흥사업장"></label>
    <div class="co-row"><input name="aq" placeholder="지도 옮기기: 장소 이름 (예: 삼성전자 기흥)" autocomplete="off"><button type="button" class="rec-btn" data-act="a-find">찾기</button></div>
    <div class="co-list"></div>
    <div class="rec-amap" aria-label="근무지 그리기 지도"></div>
    <p class="auto">지도를 눌러 사업장 테두리를 따라 점을 차례로 찍어 주세요(3개 이상). 마지막 점은 첫 점과 자동으로 이어져요. GPS 흔들림을 감안해 그려 주세요. 선 안쪽만 영역으로 보고, 연달아 2개 이상 찍혀야 영역에 있었던 것으로 봐요.</p>
    <p class="err" hidden></p>
    <div class="acts"><div style="display:flex;gap:6px"><button type="button" class="rec-btn" data-act="a-undo">되돌리기</button><button type="button" class="rec-btn" data-act="a-clear">모두 지우기</button></div>
      <button type="button" class="rec-btn primary" data-act="a-done">완료</button></div>`;
  const sheet = openSheet({ title: area ? "근무지 고치기" : "근무지 그리기", body: box });
  const err = box.querySelector(".err");
  let pts = area && area.pts ? area.pts.map((p) => [p[0], p[1]]) : [];
  let found = [];
  let L;
  try {
    L = await loadLeaflet();
  } catch (ex) {
    err.hidden = false;
    err.textContent = ex.message;
    return;
  }
  const map = L.map(box.querySelector(".rec-amap"), { zoomSnap: 0.5 });
  // 국내 지도(브이월드)가 막혀도 그릴 수 있게 MapTiler 지도를 써요.
  L.tileLayer("/api/tiles/maptiler/{z}/{x}/{y}", { maxZoom: 18, attribution: "MapTiler" }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  const draw = () => {
    layer.clearLayers();
    if (pts.length >= 2)
      L.polygon(pts, {
        color: "#1d4fa8",
        weight: 2,
        fillColor: "#1d4fa8",
        fillOpacity: 0.15,
        interactive: false,
      }).addTo(layer);
    pts.forEach((p) =>
      L.circleMarker(p, {
        radius: 5,
        color: "#1d4fa8",
        weight: 2,
        fillColor: "#fff",
        fillOpacity: 1,
        interactive: false,
      }).addTo(layer),
    );
  };
  if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24] });
  else if (area && area.circle) map.setView([area.circle.lat, area.circle.lng], 15);
  else map.setView([37.22, 127.07], 12);
  map.on("click", (e) => {
    pts.push([Math.round(e.latlng.lat * 1e6) / 1e6, Math.round(e.latlng.lng * 1e6) / 1e6]);
    draw();
  });
  draw();
  setTimeout(() => map.invalidateSize(), 300);

  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="a-undo"]')) {
      pts.pop();
      return draw();
    }
    if (e.target.closest('[data-act="a-clear"]')) {
      pts = [];
      return draw();
    }
    if (e.target.closest('[data-act="a-find"]')) {
      const q = box.querySelector('[name="aq"]').value.trim();
      if (!q) return toast("장소 이름을 적어 주세요.");
      const list = box.querySelector(".co-list");
      list.innerHTML = '<p class="auto">찾는 중…</p>';
      try {
        found = await api(`/places/search?q=${encodeURIComponent(q)}`);
        list.innerHTML = found.length
          ? found
              .slice(0, 6)
              .map(
                (f, i) =>
                  `<button type="button" class="co-pick" data-pick="${i}"><b>${esc(f.name)}</b> · ${esc(f.road || f.address)}</button>`,
              )
              .join("")
          : '<p class="auto">찾지 못했어요.</p>';
      } catch (ex) {
        list.innerHTML = `<p class="err">${esc(ex.message)}</p>`;
      }
      return;
    }
    const pick = e.target.closest("[data-pick]");
    if (pick && found[Number(pick.dataset.pick)]) {
      const f = found[Number(pick.dataset.pick)];
      map.setView([f.lat, f.lng], 16);
      box.querySelector(".co-list").innerHTML = "";
      if (!box.querySelector('[name="aname"]').value.trim()) box.querySelector('[name="aname"]').value = f.name;
      return;
    }
    if (e.target.closest('[data-act="a-done"]')) {
      const name = box.querySelector('[name="aname"]').value.trim();
      if (!name) {
        err.hidden = false;
        err.textContent = "이름을 적어 주세요.";
        return;
      }
      if (pts.length < 3) {
        err.hidden = false;
        err.textContent = "테두리 점을 3개 이상 찍어 주세요.";
        return;
      }
      onDone({ name, pts });
      closeSheet(sheet);
      toast("근무지를 넣었어요. 설정에서 저장을 눌러 주세요.");
    }
  });
}

// ---------- 삼성헬스 '개인 데이터 다운로드' 파일로 지난 기록 한 번에 넣기 (내 것만) ----------
function openShImport() {
  const box = document.createElement("div");
  box.className = "form";
  box.innerHTML = `
    <p class="hint" style="margin:0">HC Webhook은 최근 기록만 보내서, 그 전 기록은 삼성헬스에서 꺼낸 파일로 한 번만 넣어요. <b>내 기록으로만</b> 저장되고, 이미 들어온 날은 그대로 둬요.</p>
    <ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.6">
      <li>삼성헬스 → 설정 → <b>개인 데이터 다운로드</b> → 다운로드</li>
      <li>아래 버튼을 눌러 <b>다운로드 → Samsung Health → samsunghealth_…</b> 폴더에서 이 3개를 골라요. 폴더를 <b>zip으로 압축한 파일 하나</b>를 골라도 돼요 (필요한 것만 읽어요)
        <br><small>com.samsung.shealth.<b>sleep</b>.…csv · com.samsung.shealth.<b>step_daily_trend</b>.…csv · com.samsung.health.<b>weight</b>.…csv</small></li>
    </ol>
    <input type="file" name="shf" accept=".zip,.csv,application/zip,text/csv,text/comma-separated-values,*/*" multiple hidden>
    <button type="button" class="btn wide" data-act="pick">📁 파일 고르기</button>
    <div class="sh-sum"></div>`;
  const sh = openSheet({ title: "📥 삼성헬스 지난 기록 가져오기", body: box });
  const inp = $('[name="shf"]', box);
  let parsed = null;
  inp.onchange = async () => {
    const sum = $(".sh-sum", box);
    sum.innerHTML = '<p class="hint">읽는 중…</p>';
    try {
      const { parseSamsungHealth, kindOfFile } = await import("./shealthparse.js");
      const files = [];
      for (const f of inp.files) {
        if (/\.zip$/i.test(f.name)) {
          // 압축 파일이면 안에서 수면·걸음·체중 CSV만 꺼내요
          sum.innerHTML = '<p class="hint">압축 푸는 중…</p>';
          const JSZip = await loadZip();
          const zip = await JSZip.loadAsync(f);
          for (const e of Object.values(zip.files))
            if (!e.dir && kindOfFile(e.name)) files.push({ name: e.name, text: await e.async("string") });
        } else if (kindOfFile(f.name)) files.push({ name: f.name, text: await f.text() });
      }
      parsed = parseSamsungHealth(files);
      const { sleep, steps, body } = parsed;
      const kd = (t) => new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10);
      const range = (a, b) => (a ? `${a} ~ ${b}` : "-");
      const nights = new Set(sleep.map((x) => kd(x.end))).size;
      const lastSteps = steps
        .slice(-3)
        .map((x) => `${x.date.slice(5)} 👣${x.count.toLocaleString()}`)
        .join(" · ");
      const lastSleep = sleep
        .slice(-2)
        .map((x) => `${kd(x.start).slice(5)} ${clock(x.start)}~${clock(x.end)}`)
        .join(" · ");
      sum.innerHTML = parsed.files.length
        ? `<div style="border:1px solid var(--rule);border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.7">
            <div>😴 수면 <b>${nights}일</b> (${sleep.length}건) <small class="hint">${range(sleep[0] && kd(sleep[0].start), sleep.length && kd(sleep[sleep.length - 1].end))}</small></div>
            <div>👣 걸음 <b>${steps.length}일</b> <small class="hint">${range(steps[0] && steps[0].date, steps.length && steps[steps.length - 1].date)}</small></div>
            <div>⚖️ 체중·체지방 <b>${body.length}건</b></div>
            <small class="hint">최근 확인: ${esc(lastSleep || "수면 없음")}<br>${esc(lastSteps || "걸음 없음")}</small>
            <small class="hint" style="display:block">읽은 파일: ${parsed.files.map((f) => esc(f.name)).join(", ")}</small>
            ${
              !steps.length
                ? parsed.files
                    .filter((f) => /steps/.test(f.kind))
                    .map(
                      (f) =>
                        `<details style="margin-top:6px"><summary class="hint">걸음 파일 내용 보기 (캡처해서 보내 주세요)</summary><small style="display:block;overflow-wrap:anywhere;font-size:11px">${esc(f.name)} · ${f.rows}줄<br>열: ${esc(f.cols.join(", "))}<br>첫 줄: ${esc(JSON.stringify(f.first).slice(0, 600))}</small></details>`,
                    )
                    .join("")
                : ""
            }
          </div>
          <p class="hint">위 최근 값이 삼성헬스 화면과 맞는지 한 번 보고 넣어 주세요.</p>
          <button type="button" class="btn primary wide" data-act="go" ${sleep.length + steps.length + body.length ? "" : "disabled"}>내 기록으로 넣기</button>`
        : '<p class="gh-err">수면·걸음·체중 파일을 찾지 못했어요. 파일 이름에 sleep, step_daily_trend, weight가 들어간 CSV를 골라 주세요.</p>';
    } catch (err) {
      sum.innerHTML = `<p class="gh-err">${esc(err.message)}</p>`;
    }
  };
  box.addEventListener("click", async (e) => {
    if (e.target.closest('[data-act="pick"]')) return inp.click();
    const go = e.target.closest('[data-act="go"]');
    if (!go || !parsed) return;
    try {
      const tot = { sleep: 0, steps: 0, body: 0 };
      await busy(go, async () => {
        const N = 1000;
        const n = Math.max(parsed.sleep.length, parsed.steps.length, parsed.body.length);
        for (let i = 0; i < n; i += N) {
          go.textContent = `넣는 중… ${Math.min(100, Math.round((i / n) * 100))}%`;
          const r = await api(
            "/health/import",
            send("POST", {
              sleep: parsed.sleep.slice(i, i + N),
              steps: parsed.steps.slice(i, i + N),
              body: parsed.body.slice(i, i + N),
            }),
          );
          for (const k of Object.keys(tot)) tot[k] += r.saved[k] || 0;
        }
      });
      toast(`넣었어요: 수면 ${tot.sleep}건 · 걸음 ${tot.steps}일 · 체중 ${tot.body}건 (이미 있던 날은 그대로)`, {
        sticky: true,
      });
      closeSheet(sh);
      R.days.clear();
      R.yearReady = false;
      await loadMonth("sleep");
      loadYear();
    } catch (err) {
      toast(err.message, { sticky: true });
    }
  });
}

// 압축 풀기 도구 (처음 한 번만 받아요)
let zipJob = null;
const loadZip = () =>
  (zipJob ||= new Promise((resolve, reject) => {
    if (window.JSZip) return resolve(window.JSZip);
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    sc.onload = () => resolve(window.JSZip);
    sc.onerror = () => {
      zipJob = null;
      reject(new Error("압축 풀기 도구를 받지 못했어요. 인터넷 연결을 확인하거나 CSV 파일을 직접 골라 주세요."));
    };
    document.head.appendChild(sc);
  }));

// ---------- 관리자: Health 달력에서 볼 사람 고르기 ----------
function whoPickHtml() {
  if (!R.admin) return "";
  const others = (store.members || []).filter((m) => m.dev_key && m.id !== store.me.member_id);
  if (!others.length) return "";
  return `<select class="rec-who" aria-label="볼 사람">
    <option value="">${esc(store.me.name || "나")} (나)</option>
    ${others.map((m) => `<option value="${esc(m.id)}">${esc(m.emoji || "")} ${esc(m.name)}</option>`).join("")}
  </select>`;
}
async function setWho(id) {
  R.who = id;
  R.other = new Map();
  R.otherReady = false;
  const box = $('[data-kind="sleep"]', R.box);
  box.classList.toggle("other", !!id);
  await loadMonth("sleep");
  if (!id) return renderAverages();
  try {
    const today = R.today || todayStr();
    await fetchRange(addDays(today, -364), today, id);
    if (R.who === id) R.otherReady = true;
  } catch (err) {
    console.error(err);
  }
  if (R.who === id) renderAverages();
}
