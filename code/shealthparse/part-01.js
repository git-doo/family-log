// shealthparse.js — 조각 1 (읽기용으로 편 사본. 원본: server/shealthparse.js)
// 이 조각의 이름들: kindOfFile, splitLine, readTable, utcSec, dayOf, stepCount, num, parseSamsungHealth

// 나의 기록장 — 삼성헬스 '개인 데이터 다운로드' CSV 읽기 (shealthparse.js)
// 지난 기록을 한 번에 가져올 때 써요. 화면 없이 글자만 다뤄서 따로 시험할 수 있어요.
//   수면: com.samsung.shealth.sleep.<시각>.csv  (start_time, end_time — UTC)
//   걸음: com.samsung.shealth.step_daily_trend.<시각>.csv (day_time = 그날 0시 UTC 밀리초, count, source_type -2 = 모든 기기 합)
//   체중: com.samsung.health.weight.<시각>.csv (start_time, weight, body_fat, basal_metabolic_rate)
// 파일 첫 줄은 설명 줄(com.samsung…,숫자,숫자)이라 건너뛰고, 열 이름은 마지막 '.' 뒤 이름으로 찾아요.

export function kindOfFile(name) {
  const n = String(name).toLowerCase().split("/").pop();
  if (!n.endsWith(".csv")) return "";
  if (/sleep_stage|sleep_combined|sleep_snoring|sleep_goal|sleep_data/.test(n)) return "";
  if (/\.shealth\.sleep\.\d|\.health\.sleep\.\d/.test(n)) return "sleep";
  if (/step_daily_trend/.test(n)) return "steps";
  if (/pedometer_day_summary/.test(n)) return "steps2";
  if (/\.health\.weight\.\d|\.shealth\.weight\.\d/.test(n)) return "weight";
  return "";
}

// 따옴표를 아는 CSV 한 줄 나누기
function splitLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

// 표 읽기 → [{열이름: 값}] (열이름 = 마지막 '.' 뒤)
export function readTable(text) {
  const lines = String(text).replace(/^﻿/, "").split(/\r?\n/);
  // 머리줄 = 설명 줄 다음 줄. 설명 줄이 없을 수도 있어서 'time'이나 'count'가 든 첫 줄을 찾아요
  let h = lines.findIndex((l, i) => i < 5 && /(start_time|day_time|create_time)/.test(l));
  if (h < 0) h = 1;
  const cols = splitLine(lines[h]).map((c) => c.trim().split(".").pop());
  const rows = [];
  for (let i = h + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const v = splitLine(lines[i]);
    const r = {};
    cols.forEach((c, k) => {
      if (c && r[c] === undefined) r[c] = v[k] === undefined ? "" : v[k].trim();
    });
    rows.push(r);
  }
  return rows;
}

// '2025-11-03 15:20:00.000'(UTC) 또는 밀리초 → 유닉스 초
export function utcSec(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^\d{12,14}$/.test(s)) return Math.floor(Number(s) / 1000);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000);
}

// 걸음 하루 날짜: day_time이 밀리초(그날 0시 UTC)든 '2025-11-03 00:00:00.000' 글자든 날짜만 뽑아요
function dayOf(r) {
  const v = String(r.day_time || r.start_time || r.create_time || "").trim();
  if (/^\d{12,14}$/.test(v)) return new Date(Number(v)).toISOString().slice(0, 10);
  const m = v.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}
const stepCount = (r) => Math.round(Number(String(r.count || r.step_count || r.total_step || "").trim()) || 0);

const num = (v) => {
  const n = Number(String(v || "").trim());
  return Number.isFinite(n) ? n : null;
};

// files: [{ name, text }] → { sleep: [{start,end}], steps: [{date, count}], body: [{t, kind, value}], files: [{name, kind, rows}] }
export function parseSamsungHealth(files) {
  const sleep = new Map();
  const stepAll = new Map(); // 날짜 → 모든 기기 합(-2)
  const stepMax = new Map(); // 날짜 → 기기별 중 가장 큰 값 (합이 없을 때)
  const stepSum = new Map(); // pedometer_day_summary (예전 형식)
  const body = new Map();
  const info = [];
  for (const f of files) {
    const kind = kindOfFile(f.name);
    if (!kind) continue;
    const rows = readTable(f.text);
    // 열 이름과 첫 줄(문제 찾기용)
    info.push({
      name: f.name.split("/").pop(),
      kind,
      rows: rows.length,
      cols: Object.keys(rows[0] || {}).slice(0, 30),
      first: rows[0] || null,
    });
    if (kind === "sleep") {
      for (const r of rows) {
        const s = utcSec(r.start_time);
        const e = utcSec(r.end_time);
        if (s === null || e === null || e <= s || e - s > 20 * 3600) continue;
        sleep.set(`${s}-${e}`, { start: s, end: e });
      }
    } else if (kind === "steps") {
      for (const r of rows) {
        const date = dayOf(r);
        const c = stepCount(r);
        if (!date || c <= 0 || c > 200000) continue;
        if (String(r.source_type).trim() === "-2") stepAll.set(date, Math.max(stepAll.get(date) || 0, c));
        else stepMax.set(date, Math.max(stepMax.get(date) || 0, c));
      }
    } else if (kind === "steps2") {
      for (const r of rows) {
        const date = dayOf(r);
        const c = stepCount(r);
        if (!date || c <= 0 || c > 200000) continue;
        stepSum.set(date, Math.max(stepSum.get(date) || 0, c));
      }
    } else if (kind === "weight") {
      for (const r of rows) {
        const t = utcSec(r.start_time || r.create_time);
        if (t === null) continue;
        const w = num(r.weight);
        const fat = num(r.body_fat);
        const bmr = num(r.basal_metabolic_rate);
        if (w && w > 0) body.set(`${t}w`, { t, kind: "weight", value: Math.round(w * 100) / 100 });
        if (fat && fat > 0) body.set(`${t}f`, { t, kind: "body_fat", value: Math.round(fat * 100) / 100 });
        if (bmr && bmr > 0) body.set(`${t}b`, { t, kind: "bmr", value: Math.round(bmr) });
      }
    }
  }
  const steps = new Map(stepSum);
  for (const [d, c] of stepMax) steps.set(d, c);
  for (const [d, c] of stepAll) steps.set(d, c); // 모든 기기 합이 가장 정확해요
  return {
    sleep: [...sleep.values()].sort((a, b) => a.start - b.start),
    steps: [...steps.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => (a.date < b.date ? -1 : 1)),
    body: [...body.values()].sort((a, b) => a.t - b.t),
    files: info,
  };
}
