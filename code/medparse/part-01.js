// medparse.js — 조각 1 (읽기용으로 편 사본. 원본: server/medparse.js)
// 이 조각의 이름들: nospace, toNum0, toNum, isMoneyWord, toLines, linesOf, findSpan, valueAfter, colBelow, inpatientFee, DATE_RE, datesIn, DOC_TYPES, docType, isReceipt, DEPTS, HOSP_RE, parseMed, receiptMoney, MONEY_KEYS, mergeMed, medTotals, FAMILY_FLOOR, CO_TAX, companySupport, parseCoupon, hospKey, bigrams, isPharmacy, same, sameHosp, sameName, groupMedDocs

// 나의 기록장 — 병원 서류·쿠폰 사진에서 읽은 글자 정리 (medparse.js)
// 화면 없이 글자만 다뤄서 따로 시험할 수 있어요.
//   words: [[글자, x, y, 너비, 높이], ...]  (Google Vision 또는 휴대폰 안 글자 읽기 결과)
//   text : 사진 전체 글자 (줄바꿈 포함)
// 진료비 계산서·영수증은 표라서, 머리줄(본인부담금·공단부담금·전액본인부담·비급여)의 가로 위치로 숫자를 칸에 나눠요.

const nospace = (s) => String(s || "").replace(/\s+/g, "");
export const toNum0 = (s) => {
  let t = String(s ?? "").replace(/[원₩\s]/g, "");
  if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ","); // '11.160' 처럼 쉼표를 점으로 읽은 금액
  const m = t.match(/-?[\d,]+/);
  if (!m) return 0;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const toNum = toNum0;
const isMoneyWord = (t) => {
  const s = String(t).replace(/원$/, "");
  return /^-?\d{1,3}(,\d{3})+$/.test(s) || /^-?\d{1,3}(\.\d{3})+$/.test(s) || /^-?\d{1,7}$/.test(s);
};

// ---------- 글자 → 줄 ----------
export function toLines(words) {
  const ws = (words || [])
    .map((w) => ({ t: String(w[0] || ""), x: +w[1] || 0, y: +w[2] || 0, w: +w[3] || 0, h: +w[4] || 0 }))
    .filter((w) => w.t.trim())
    // '①29,400'처럼 동그라미 번호가 붙어 읽힌 금액은 번호와 금액으로 나눠요 (안 나누면 금액으로 안 보여요)
    .flatMap((w) => {
      const m = w.t.match(/^([\u2460-\u2473\u24EA\u2776-\u277F]+|\(\d{1,2}\))\s*(-?[\d,.]+원?)$/);
      if (!m || !isMoneyWord(m[2])) return [w];
      const cw = Math.round((w.w * m[1].length) / w.t.length);
      return [
        { ...w, t: m[1], w: cw },
        { ...w, t: m[2], x: w.x + cw, w: w.w - cw },
      ];
    });
  if (!ws.length) return [];
  const hs = ws
    .map((w) => w.h)
    .filter((h) => h > 0)
    .sort((a, b) => a - b);
  const mh = hs[Math.floor(hs.length / 2)] || 10;
  // 왼쪽부터 낱말을 이어 붙여 줄을 만들어요: 바로 왼쪽 낱말과 높이가 비슷하면 같은 줄 (사진이 기울어도 줄을 따라가요)
  ws.sort((a, b) => a.x - b.x);
  const lines = [];
  for (const w of ws) {
    const yc = w.y + w.h / 2;
    let best = null;
    for (const l of lines) {
      const last = l.words[l.words.length - 1];
      if (last.x + last.w > w.x + mh * 0.6) continue; // 겹치면 다른 줄
      const dy = Math.abs(last.y + last.h / 2 - yc);
      if (dy >= mh * 0.6) continue;
      const gap = w.x - (last.x + last.w);
      const sc = dy + Math.max(0, gap) * 0.01;
      if (!best || sc < best.sc) best = { l, sc };
    }
    if (best) best.l.words.push(w);
    else lines.push({ words: [w] });
  }
  for (const l of lines) l.yc = l.words.reduce((a, w) => a + w.y + w.h / 2, 0) / l.words.length;
  for (const l of lines) {
    l.words.sort((a, b) => a.x - b.x);
    // '12' ',' '300' 처럼 쪼개진 숫자 붙이기
    const out = [];
    for (const w of l.words) {
      const p = out[out.length - 1];
      if (
        p &&
        /^[\d,]+$/.test(p.t) &&
        /^[,\d]+원?$/.test(w.t) &&
        (p.t.endsWith(",") || w.t.startsWith(",")) &&
        w.x - (p.x + p.w) < mh * 0.8
      ) {
        p.t += w.t;
        p.w = w.x + w.w - p.x;
      } else out.push({ ...w });
    }
    l.words = out;
    l.text = out.map((w) => w.t).join(" ");
    l.flat = nospace(l.text);
  }
  lines.sort((a, b) => a.yc - b.yc);
  return lines;
}

// 위치 정보 없이 글자만 있을 때: 줄마다 가짜 위치를 붙여요
function linesOf(text, words) {
  if (words && words.length) return toLines(words);
  const ws = [];
  String(text || "")
    .split(/\n/)
    .forEach((row, li) => {
      let x = 0;
      for (const t of row.split(/\s+/)) {
        if (t) ws.push([t, x * 12, li * 30, t.length * 12, 20]);
        x += t.length + 1;
      }
    });
  return toLines(ws);
}

// 줄 안에서 낱말(띄어 써도 됨)이 차지하는 가로 범위
function findSpan(line, kw) {
  const k = nospace(kw);
  let acc = "";
  const idx = [];
  line.words.forEach((w, i) => {
    for (let c = 0; c < nospace(w.t).length; c++) idx.push(i);
    acc += nospace(w.t);
  });
  const at = acc.indexOf(k);
  if (at < 0) return null;
  const a = line.words[idx[at]];
  const b = line.words[idx[at + k.length - 1]];
  return { x0: a.x, x1: b.x + b.w, i0: idx[at], i1: idx[at + k.length - 1] };
}

// 이름표 오른쪽의 첫 값 (같은 줄에 없으면 바로 아랫줄 같은 자리)
function valueAfter(lines, labels, { money = false, maxWords = 3 } = {}) {
  for (const lab of labels) {
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      const sp = findSpan(l, lab);
      if (!sp) continue;
      const rest = l.words.slice(sp.i1 + 1).filter((w) => !/^[:：①-⑳()\[\]|]+$/.test(w.t));
      if (money) {
        // ①·③ 같은 동그라미 번호나 '5mg'의 5처럼 한 자리 숫자는 금액이 아니에요
        const n = rest.find((w) => isMoneyWord(w.t) && (toNum(w.t) === 0 || Math.abs(toNum(w.t)) >= 10));
        if (n) return toNum(n.t);
        const below = lines[li + 1];
        if (below) {
          const nb = below.words.find(
            (w) =>
              isMoneyWord(w.t) &&
              (toNum(w.t) === 0 || Math.abs(toNum(w.t)) >= 10) &&
              w.x + w.w > sp.x0 - 20 &&
              w.x < sp.x1 + 200,
          );
          if (nb) return toNum(nb.t);
        }
        continue;
      }
      const vs = rest.map((w) => w.t.replace(/^[:：]/, "")).filter(Boolean);
      if (vs.length) return vs.slice(0, maxWords).join(" ");
      const below = lines[li + 1];
      if (below) {
        const wb = below.words.filter((w) => w.x + w.w > sp.x0 - 10 && w.x < sp.x1 + 60);
        if (wb.length)
          return wb
            .map((w) => w.t)
            .slice(0, maxWords)
            .join(" ");
      }
    }
  }
  return null;
}

// 표 머리 이름 바로 아래(같은 칸) 낱말: '환자성명' 아래 '홍길동'처럼
function colBelow(lines, labels, n = 2) {
  for (const lab of labels) {
    for (let li = 0; li < lines.length; li++) {
      const sp = findSpan(lines[li], lab);
      if (!sp) continue;
      for (const l of lines.slice(li + 1, li + 1 + n)) {
        const ws = l.words.filter((w) => w.x + w.w > sp.x0 - 30 && w.x < sp.x1 + 30);
        if (ws.length) return ws.map((w) => w.t);
      }
    }
  }
  return null;
}

// 입원료(○인실) 줄 오른쪽 표 칸에 금액이 있는지 (숫자가 반 줄 위아래로 찍혀도)
function inpatientFee(lines) {
  const hs = lines
    .flatMap((l) => l.words.map((w) => w.h))
    .filter((h) => h > 0)
    .sort((a, b) => a - b);
  const mh = hs[Math.floor(hs.length / 2)] || 20;
  const boxL = Math.min(
    ...lines.map((l) => (findSpan(l, "진료비총액") || findSpan(l, "납부할금액") || { x0: Infinity }).x0),
  );
  for (const l of lines) {
    const sp = findSpan(l, "인실") || findSpan(l, "입원료");
    if (!sp) continue;
    const ly = l.words[sp.i0].y + l.words[sp.i0].h / 2;
    for (const l2 of lines)
      for (const w of l2.words)
        if (
          isMoneyWord(w.t) &&
          Math.abs(toNum(w.t)) >= 100 &&
          w.x > sp.x1 &&
          w.x < boxL - 20 &&
          Math.abs(w.y + w.h / 2 - ly) <= mh * 0.9
        )
          return true;
  }
  return false;
}

// ---------- 날짜 ----------
const DATE_RE = /(20\d{2}|\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/g;
export function datesIn(s) {
  const out = [];
  for (const m of String(s || "").matchAll(DATE_RE)) {
    let y = Number(m[1]);
    if (y < 100) y += 2000;
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2010 || y > 2099) continue;
    out.push(`${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

// ---------- 서류 종류 ----------
export const DOC_TYPES = [
  "진료비 영수증",
  "약제비 영수증",
  "진료비 세부내역서",
  "처방전",
  "진단서",
  "소견서",
  "진료확인서",
  "통원확인서",
  "입퇴원확인서",
  "카드 영수증",
  "기타",
];
export function docType(text) {
  const t = nospace(text);
  if (/세부산정내역|세부내역서|진료비세부/.test(t)) return "진료비 세부내역서";
  if (/약제비/.test(t) && /영수증|계산서/.test(t)) return "약제비 영수증";
  if (/진료비/.test(t) && /계산서|영수증/.test(t)) return "진료비 영수증";
  if (/처방전/.test(t)) return "처방전";
  if (/입퇴원|입·퇴원|입원확인서|퇴원확인서|입원사실/.test(t)) return "입퇴원확인서";
  if (/통원확인서|통원사실/.test(t)) return "통원확인서";
  if (/진료확인서|진료사실/.test(t)) return "진료확인서";
  if (/소견서/.test(t)) return "소견서";
  if (/진단서/.test(t)) return "진단서";
  if (/승인/.test(t) && /카드|일시불|할부/.test(t)) return "카드 영수증";
  if (/영수증/.test(t)) return "진료비 영수증";
  return "기타";
}
export const isReceipt = (type) => type === "진료비 영수증" || type === "약제비 영수증";

const DEPTS = [
  "정신건강의학과",
  "소아청소년과",
  "재활의학과",
  "가정의학과",
  "영상의학과",
  "응급의학과",
  "이비인후과",
  "신경외과",
  "흉부외과",
  "성형외과",
  "정형외과",
  "산부인과",
  "비뇨의학과",
  "비뇨기과",
  "마취통증의학과",
  "신경과",
  "피부과",
  "내과",
  "안과",
  "치과",
  "외과",
  "한방내과",
  "한의원",
  "소아과",
];
const HOSP_RE =
  /[가-힣A-Za-z0-9]{1,20}(?:대학교병원|대학병원|종합병원|요양병원|한방병원|치과병원|병원|의원|약국|치과|한의원|클리닉|의료원|의료센터)/;

// ---------- 병원 서류 한 장 ----------
// 돌려주는 값: { type, patient, date_from, date_to, dept, hospital, biz_no, visit, pay_self, pay_nhis, pay_full, nonpay, ct, mri, us, meal, receipt_total, receipt_patient }
export function parseMed(text, words) {
  const allLines = linesOf(text, words);
  // 아래쪽 안내문·절취선 밑(예약접수증 등)은 빼고 읽어요: 안내문에도 '전액 본인부담', '성명', '500만원' 같은 글자가 있어요
  const footI = allLines.findIndex(
    (l, i) => i > 5 && (/항목별설명|일반사항안내|\(절취선\)|절취선/.test(l.flat) || /^※/.test(l.flat)),
  );
  const lines = footI > 0 ? allLines.slice(0, footI) : allLines;
  const all = String(text || lines.map((l) => l.text).join("\n"));
  const flat = nospace(all);
  const type = docType(all);
  const out = { type };

  // 수진자 이름
  // 이름은 서류 윗부분에서만 (아래 안내문 '…성명 대신…'을 이름으로 읽지 않게)
  const topLines = lines.slice(0, Math.max(6, Math.ceil(lines.length * 0.4)));
  const nm0 = valueAfter(topLines, ["수진자명", "환자성명", "수진자", "환자명", "성명", "환자"], { maxWords: 3 });
  // 이름표 오른쪽 낱말 중 앞쪽 한글만 이어 붙여요 ('홍' '길동' → 홍길동)
  const nm = (() => {
    const ws = String(nm0 || "")
      .split(/\s+/)
      .filter(Boolean);
    const k = ws.findIndex((t) => !/^[가-힣]{1,4}$/.test(t));
    const lead = (k < 0 ? ws : ws.slice(0, k)).slice(0, 3);
    return lead.join("") || ws[0] || "";
  })();
  const nameOk = (s) =>
    s &&
    /^[가-힣*○]{2,5}$/.test(s.replace(/[\s:]/g, "")) &&
    !/진료|기간|번호|등록|구분|과목|성명|일자|조제|약제|영수|합계|금액|병실|의사|환자|대신|서명|본인|부담|가명/.test(s);
  const nb = nameOk(nm) ? null : colBelow(topLines, ["수진자명", "환자성명", "환자명", "성명"]);
  // '홍' '길동'처럼 나뉘어 읽힌 이름은 붙여요
  // 앞쪽 한글 낱말만 이어 붙여요: '홍' '길동' '(900101)' → 홍길동
  const lead = nb
    ? nb.slice(
        0,
        nb.findIndex((t) => !/^[가-힣]{1,4}$/.test(t)) < 0 ? nb.length : nb.findIndex((t) => !/^[가-힣]{1,4}$/.test(t)),
      )
    : [];
  const nbJoin = lead.length > 1 && lead.length <= 3 ? lead.join("") : null;
  const nbName = (nbJoin && nameOk(nbJoin) && nbJoin) || (nb && nb.find((t) => nameOk(t)));
  if (nameOk(nm)) out.patient = nm.replace(/[\s:]/g, "");
  else if (nbName) out.patient = nbName.replace(/[\s:]/g, "");
  else {
    // 글자에서 찾기: 서류 윗부분에서만 ('성명 대신 같은 항에…' 같은 아래 안내문은 빼요)
    const head = all.slice(0, Math.max(300, Math.floor(all.length * 0.4)));
    for (const m of head.matchAll(/(?:수진자|환자|성명)\s*(?:명|성명)?\s*[:：]?\s*([가-힣*○]{2,5})/g)) {
      if (nameOk(m[1]) && !/대신|서명|본인|부담|등록|번호|주민/.test(m[1])) {
        out.patient = m[1];
        break;
      }
    }
  }

  // 날짜: 진료일(진료기간)과 영수일(수납일)을 영수증의 그 칸에서 따로 읽어요
  const datesAt = (labs) => {
    for (const lab of labs) {
      const li = lines.findIndex((l) => findSpan(l, lab));
      if (li >= 0) {
        let d = datesIn(lines[li].text);
        if (!d.length && lines[li + 1]) d = datesIn(lines[li + 1].text);
        if (!d.length) {
          // 표 머리 아래 2~3줄 안, 이름표 근처 칸의 날짜
          const sp = findSpan(lines[li], lab);
          for (const l of lines.slice(li + 1, li + 4)) {
            d = datesIn(
              l.words
                .filter((w) => w.x + w.w > sp.x0 - 160 && w.x < sp.x1 + 160)
                .map((w) => w.t)
                .join(" "),
            );
            if (d.length) break;
          }
        }
        if (d.length) return { d, lab };
      }
      if (!lines.length) {
        const m = all.match(new RegExp(lab + "[^\\n]*"));
        if (m && datesIn(m[0]).length) return { d: datesIn(m[0]), lab };
      }
    }
    return { d: [], lab: "" };
  };
  const care = datesAt([
    "진료기간",
    "입원기간",
    "진료일자",
    "진료일",
    "내원일자",
    "내원일",
    "입원일",
    "조제일자",
    "조제일",
  ]);
  const paid = datesAt([
    "영수일자",
    "영수일",
    "수납일자",
    "수납일시",
    "수납일",
    "납부일",
    "발행일자",
    "발행일",
    "교부연월일",
    "교부일",
  ]);
  if (paid.d.length) out.paid_date = [...paid.d].sort().pop();
  else {
    // '위 금액을 정히 영수함 / 2026년 11월 21일' 처럼 이름표 없이 찍힌 영수일
    const li = lines.findIndex((l) => /영수함|정히|수납자|영수합니다/.test(l.flat));
    if (li >= 0) {
      const near = lines.slice(Math.max(0, li - 2), li + 3).flatMap((l) => datesIn(l.text));
      if (near.length) out.paid_date = near.sort().pop();
    } else if (!lines.length) {
      const m = all.match(/(?:영수함|정히|수납자)[\s\S]{0,60}/);
      const d = m && datesIn(m[0]);
      if (d && d.length) out.paid_date = d.sort().pop();
    }
    if (!out.paid_date) {
      // 아래쪽에 찍힌 발행 시각 '2026-11-21 10:25:27' 이나 '2026년 11월 21일'
      const timed = [...all.matchAll(/(20\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s+\d{1,2}:\d{2}/g)].flatMap(
        (m) => datesIn(m[0]),
      );
      const ymd = [...all.matchAll(/20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/g)].flatMap((m) => datesIn(m[0]));
      const c = (timed.length ? timed : ymd).sort();
      if (c.length) out.paid_date = c.pop();
    }
  }
  let ds = care.d;
  if (/기간/.test(care.lab) && lines.length) {
    // 진료기간 이름표 아래 2~3줄에서 이름표 근처 글자만 모아 '시작 ~ 끝' 읽기
    const li = lines.findIndex((l) => findSpan(l, care.lab));
    const sp = li >= 0 && findSpan(lines[li], care.lab);
    if (sp) {
      for (const l of lines.slice(li, li + 4)) {
        const d3 = datesIn(
          l.words
            .filter((w) => w.x + w.w > sp.x0 - 160 && w.x < sp.x1 + 160)
            .map((w) => w.t)
            .join(" "),
        );
        if (d3.length >= 2 || (d3.length && !ds.length)) {
          ds = d3.slice(0, 2);
          break;
        }
      }
    }
  }
  if (/기간/.test(care.lab) && ds.length < 2) {
    // 진료기간 칸 바로 아래에 '시작~끝'이 찍힌 표
    const cb = colBelow(lines, [care.lab], 2);
    const d2 = cb ? datesIn(cb.join(" ")) : [];
    if (d2.length > ds.length) ds = d2;
  }
  if (!ds.length && out.paid_date) ds = [out.paid_date]; // 진료일 칸을 못 읽으면 영수일로
  if (!ds.length) ds = datesIn(all.replace(/생년월일[^\n]*/g, ""));
  if (ds.length) {
    const sorted = [...ds].sort();
    const range = /기간/.test(care.lab) && ds.length >= 2;
    out.date_from = range ? [ds[0], ds[1]].sort()[0] : sorted[0];
    out.date_to = range ? [ds[0], ds[1]].sort()[1] : out.date_from;
  }

  // 진료과목
  const dl = valueAfter(lines, ["진료과목", "진료과"], { maxWords: 1 });
  const dept =
    (dl && DEPTS.find((d) => nospace(dl).includes(d))) ||
    DEPTS.find((d) => flat.includes(d) && !/^(내과|외과)$/.test(d)) ||
    DEPTS.find((d) => new RegExp(`(^|[^가-힣])${d}`).test(all));
  if (dept) out.dept = dept;

  // 의료기관과 사업자등록번호
  const hl = valueAfter(lines, ["요양기관명칭", "요양기관명", "의료기관명", "병원명", "기관명", "약국명", "상호"], {
    maxWords: 3,
  });
  const GENERIC = /^(종합병원|병원|의원|요양병원|치과병원|한방병원|상급종합병원|약국|치과|한의원)$/;
  const hm =
    (hl && hl.match(HOSP_RE) && !GENERIC.test(hl.match(HOSP_RE)[0]) && hl.match(HOSP_RE)) ||
    [...all.matchAll(new RegExp(HOSP_RE.source, "g"))].find(
      (m) => !GENERIC.test(m[0]) && !/기관종류/.test(all.slice(Math.max(0, m.index - 12), m.index)),
    );
  if (hl && !hm) out.hospital = hl.trim();
  else if (hm) out.hospital = hm[0];
  const bz = all.match(/\d{3}\s?-\s?\d{2}\s?-\s?\d{5}/);
  if (bz) out.biz_no = bz[0].replace(/\s/g, "");

  // 외래/입원
  const mark = all.match(/[■☑✔✓√▣●\[(][VvXx✔✓√]?[\])]?\s*(외래|입원|퇴원)/);
  if (mark && /[■☑✔✓√▣●]|[\[(][VvXx✔✓√]/.test(mark[0])) out.visit = mark[1] === "외래" ? "외래" : "입원";
  else if (type === "입퇴원확인서" || /입원기간|퇴원일|입원일/.test(flat)) out.visit = "입원";
  else if (isReceipt(type) && inpatientFee(lines))
    out.visit = "입원"; // 입원료 칸에 금액이 있으면 입원
  else if (/외래/.test(flat) || isReceipt(type)) out.visit = "외래";

  // 퇴원 정산 영수증: 끝난 날을 못 읽었으면 영수일(퇴원일)로
  if (
    out.visit === "입원" &&
    out.date_from &&
    out.paid_date &&
    (!out.date_to || out.date_to === out.date_from) &&
    out.paid_date > out.date_from &&
    (Date.parse(out.paid_date) - Date.parse(out.date_from)) / 864e5 <= 90
  )
    out.date_to = out.paid_date;
  if (isReceipt(type)) Object.assign(out, receiptMoney(lines, all));
  for (const k of Object.keys(out)) if (out[k] === undefined || out[k] === null || out[k] === "") delete out[k];
  return out;
}

// 표 머리줄로 칸 위치 찾기 → 합계·CT·MRI·초음파·식대 줄의 숫자를 칸에 나눔
function receiptMoney(lines, all) {
  const res = {};
  // 표 선 때문에 '-2,692,800' 처럼 앞에 '-'가 붙어 읽히기도 해요. 영수증 칸의 금액은 음수가 아니에요
  const toNum = (t) => Math.abs(toNum0(t));
  const COLS = [
    ["pay_full", ["전액본인부담"]],
    ["pay_self", ["본인부담금"]],
    ["pay_nhis", ["공단부담금", "보험자부담금"]],
    ["nonpay", ["선택진료료이외", "선택진료료", "비급여"]],
  ];
  const cols = [];
  let headY = null;
  // 오른쪽 '금액 산정 내용' 상자가 시작되는 가로 위치 (그 줄의 상자 숫자는 표와 상관없어요)
  const BOX = ["진료비총액", "공단부담총액", "환자부담총액", "①+②", "납부할금액", "금액산정"];
  const boxX = (l) =>
    Math.min(
      ...BOX.map((k) => findSpan(l, k))
        .filter(Boolean)
        .map((sp) => sp.x0),
      Infinity,
    );
  for (const l of lines) {
    const bx = boxX(l);
    // 머리 이름이 두 개 이상 있으면 표 머리줄 (비뚤게 찍혀 숫자가 섞여 들어와도)
    const heads = COLS.filter(([, kws]) => kws.some((kw) => findSpan(l, kw))).length;
    if (heads < 2 && l.words.some((w) => isMoneyWord(w.t) && w.x < bx)) continue;
    for (const [key, kws] of COLS) {
      for (const kw of kws) {
        let sp = findSpan(l, kw);
        // '전액본인부담' 안의 '본인부담'은 본인부담금이 아니에요
        if (
          sp &&
          key === "pay_self" &&
          /전액/.test(l.flat.slice(Math.max(0, l.flat.indexOf("본인부담금") - 2), l.flat.indexOf("본인부담금")))
        )
          sp = null;
        if (!sp) continue;
        const xc = (sp.x0 + sp.x1) / 2;
        if (!cols.some((c) => Math.abs(c.xc - xc) < 8)) cols.push({ key, xc, y: l.yc });
        if (headY === null) headY = l.yc;
      }
    }
  }
  // 이름표가 붙은 값 (약제비 영수증·간단한 영수증)
  const lab = (labels) => valueAfter(lines, labels, { money: true });
  const mh = (() => {
    const hs = lines
      .flatMap((l) => l.words.map((w) => w.h))
      .filter((h) => h > 0)
      .sort((a, b) => a - b);
    return hs[Math.floor(hs.length / 2)] || 20;
  })();
  const allWords = lines.flatMap((l) => l.words.map((w) => ({ ...w, yc: w.y + w.h / 2 })));
  // 상자 안 값: 이름표 오른쪽에서 높이가 가장 가까운 숫자 (인쇄가 반 줄쯤 밀려도 괜찮게)
  const boxVal = (labels) => {
    for (const lab0 of labels) {
      for (const l of lines) {
        const sp = findSpan(l, lab0);
        if (!sp) continue;
        const c = allWords
          .filter((w) => isMoneyWord(w.t) && w.x > sp.x1 && toNum(w.t) >= 100 && Math.abs(w.yc - l.yc) <= mh * 1.3)
          .sort((a, b) => Math.abs(a.yc - l.yc) - Math.abs(b.yc - l.yc))[0];
        if (c) return toNum(c.t);
      }
    }
    return undefined;
  };
  // 상자 세 값은 '진료비 총액 = 공단부담 총액 + 환자부담 총액'이 맞는 짝으로 골라요
  const boxCands = (labels) => {
    for (const lab0 of labels)
      for (const l of lines) {
        const sp = findSpan(l, lab0);
        if (!sp) continue;
        // 이름표 글자 자체의 높이 (줄이 섞여도 정확하게)
        const lw = l.words.slice(sp.i0, sp.i1 + 1);
        const ly = lw.reduce((a, w) => a + w.y + w.h / 2, 0) / lw.length;
        const c = allWords
          .filter((w) => isMoneyWord(w.t) && w.x > sp.x1 && toNum(w.t) >= 100 && Math.abs(w.yc - ly) <= mh * 1.8)
          .map((w) => ({ v: toNum(w.t), d: Math.abs(w.yc - ly), s: w.yc - ly }))
          .sort((a, b) => a.d - b.d);
        if (c.length) return c;
      }
    return [];
  };
  let boxNhis = boxVal(["공단부담총액"]);
  let boxT = boxVal(["진료비총액"]);
  let boxP = boxVal(["환자부담총액"]);
  {
    const cT = boxCands(["진료비총액"]);
    const cN = boxCands(["공단부담총액"]);
    const cP = boxCands(["환자부담총액"]);
    let best = null;
    for (const t of cT)
      for (const n of cN)
        for (const p of cP) {
          if (Math.abs(t.v - n.v - p.v) > 10 || n.v === p.v) continue;
          // 상자 숫자는 이름표보다 똑같이 조금 위(또는 아래)에 찍혀요: 진료비 총액과 같은 쪽으로 밀린 숫자가 맞는 짝
          const sc = Math.abs(n.s - t.s) + Math.abs(p.s - t.s) + t.d * 0.5;
          if (!best || sc < best.sc) best = { t, n, p, sc };
        }
    if (best) {
      boxT = best.t.v;
      boxNhis = best.n.v;
      boxP = best.p.v;
    }
  }
  if (boxT) res.receipt_total = boxT;
  if (boxP) res.receipt_patient = boxP;
  res.receipt_total = lab(["진료비총액", "약제비총액", "총진료비", "진료비합계"]) || undefined;
  res.receipt_patient = lab(["환자부담총액", "총수납금액", "수납금액", "본인부담총액", "환자부담액"]) || undefined;
  // 감면·할인 (예: ⑬ 기타감액, 감면액, 할인액) — 환자부담에서 빠진 돈
  res.discount =
    Math.abs(
      lab(["기타감액", "감면액", "감면금액", "할인액", "할인금액", "감액"]) ||
        lab(["납부하지않은금액", "납부하지않은액"]) ||
        0,
    ) || undefined;
  if (res.discount && res.receipt_patient && res.discount >= res.receipt_patient) res.discount = undefined;

  if (cols.length >= 2) {
    cols.sort((a, b) => a.xc - b.xc);
    const gaps = cols
      .slice(1)
      .map((c, i) => c.xc - cols[i].xc)
      .sort((a, b) => a - b);
    const tol = Math.max(40, (gaps[Math.floor(gaps.length / 2)] || 120) * 0.75);
    const rowVals = (l) => {
      const v = {};
      // 같은 줄 오른쪽 '금액 산정 내용' 상자의 숫자는 빼요
      const cut = ["진료비총액", "환자부담총액", "이미납부한", "납부할금액", "납부한금액"]
        .map((k) => findSpan(l, k))
        .filter(Boolean)
        .map((s) => s.x0);
      const limit = cut.length ? Math.min(...cut) : Infinity;
      for (const w of l.words) {
        if (!isMoneyWord(w.t) || w.x >= limit) continue;
        const xc = w.x + w.w / 2;
        let best = null;
        for (const c of cols) if (!best || Math.abs(c.xc - xc) < Math.abs(best.xc - xc)) best = c;
        if (best && Math.abs(best.xc - xc) <= tol) v[best.key] = (v[best.key] || 0) + toNum(w.t);
      }
      return v;
    };
    const rowOf = (re) =>
      lines.find(
        (l) =>
          (headY === null || l.yc > headY) &&
          re.test(
            l.words
              .slice(0, 3)
              .map((w) => w.t)
              .join(""),
          ) &&
          l.words.some((w) => isMoneyWord(w.t)),
      );
    let total = rowOf(/^합계|^계$|^총계/);
    // 합계 줄 숫자가 위아래로 밀려 찍혀서 못 찾으면: 공단부담금 칸에 '공단부담 총액'과 같은 숫자가 있는 줄이 합계 줄이에요
    const nc = cols.find((c) => c.key === "pay_nhis");
    if (boxNhis && nc && !(total && rowVals(total).pay_nhis === boxNhis)) {
      const hit = allWords.find(
        (w) =>
          isMoneyWord(w.t) &&
          toNum(w.t) === boxNhis &&
          Math.abs(w.x + w.w / 2 - nc.xc) <= tol &&
          (headY === null || w.yc > headY + mh),
      );
      if (hit) {
        const near = allWords.filter((w) => Math.abs(w.yc - hit.yc) <= mh * 0.8);
        total = { words: near.sort((a, b) => a.x - b.x), yc: hit.yc };
        const v = rowVals(total);
        // 비급여 합계는 반 줄쯤 위아래에 찍히기도 해요
        if (!v.nonpay) {
          const nn = cols.find((c) => c.key === "nonpay");
          const w2 =
            nn &&
            allWords
              .filter(
                (w) =>
                  isMoneyWord(w.t) && Math.abs(w.yc - hit.yc) <= mh * 1.6 && Math.abs(w.x + w.w / 2 - nn.xc) <= tol,
              )
              .sort((a, b) => toNum(b.t) - toNum(a.t))[0];
          if (w2) total.words.push(w2);
        }
      }
    }
    if (total) {
      Object.assign(res, rowVals(total));
      res._row = true;
    }
    // 비급여 칸 숫자 → 어느 줄(항목)인지. 숫자가 이름표보다 반~한 줄 위로 밀려 찍히는 영수증이 있어서,
    // 합계 줄에서 밀린 정도를 재고(위쪽은 덜, 아래쪽은 더 밀려요) 그만큼 내려서 가장 가까운 항목 이름표에 붙여요
    const npc = cols.find((c) => c.key === "nonpay");
    const left = Math.min(...cols.map((c) => c.xc)) - tol * 0.6;
    const rowLabels = lines
      .filter((l) => headY === null || l.yc > headY + mh * 0.5)
      .map((l) => {
        const lw = l.words.filter((w) => w.x + w.w < left && !isMoneyWord(w.t));
        if (!lw.length) return null;
        const t = nospace(lw.map((w) => w.t).join(""));
        return { t, y: lw.reduce((a, w) => a + w.y + w.h / 2, 0) / lw.length };
      })
      .filter((r) => r && r.t.length >= 2);
    const sumRow = rowLabels.find((r) => /^합계|^계$|^총계/.test(r.t));
    const npTot = npc && total && total.words.find((w) => isMoneyWord(w.t) && Math.abs(w.x + w.w / 2 - npc.xc) <= tol);
    const offAt = (y) => {
      if (!sumRow || !npTot || headY === null) return 0;
      const off = npTot.y + npTot.h / 2 - sumRow.y; // 합계 줄에서 밀린 만큼 (위로 밀리면 음수)
      const frac = Math.max(0, Math.min(1.2, (y - headY) / Math.max(1, sumRow.y - headY)));
      return off * frac;
    };
    const items = {};
    if (npc) {
      const rowH = (() => {
        const gs = rowLabels
          .slice(1)
          .map((r, i) => r.y - rowLabels[i].y)
          .filter((g) => g > 4)
          .sort((a, b) => a - b);
        return gs[Math.floor(gs.length / 2)] || mh * 1.2;
      })();
      for (const w of allWords) {
        if (!isMoneyWord(w.t) || toNum(w.t) < 100 || Math.abs(w.x + w.w / 2 - npc.xc) > tol || w === npTot) continue;
        if (headY !== null && w.yc <= headY) continue;
        // 밀림을 고려한 거리로 가장 가까운 줄을 고르되, 두 줄이 거의 비슷하면(애매하면) 밀림 없이 가장 가까운 줄로
        const ds = rowLabels
          .map((r) => ({ r, d: Math.abs(w.yc - (r.y + offAt(r.y))), raw: Math.abs(w.yc - r.y) }))
          .sort((a, b) => a.d - b.d);
        let best = ds[0] || null;
        if (best && ds[1] && ds[1].d - best.d < rowH * 0.25) {
          const rawBest = [...ds].sort((a, b) => a.raw - b.raw)[0];
          if (rawBest.raw < rowH * 0.5) best = { r: rawBest.r, d: rawBest.raw };
        }
        if (!best || best.d > rowH * 0.7) continue;
        const k = /^CT|^씨티|^전산화단층/i.test(best.r.t)
          ? "ct"
          : /^MRI|^자기공명/i.test(best.r.t)
            ? "mri"
            : /초음파/.test(best.r.t)
              ? "us"
              : /^식대/.test(best.r.t)
                ? "meal"
                : null;
        if (k) items[k] = (items[k] || 0) + toNum(w.t);
      }
    }
    res.ct = items.ct || undefined;
    res.mri = items.mri || undefined;
    res.us = items.us || undefined;
    res.meal = items.meal || undefined;
  }
  // 표를 못 읽었으면 이름표 옆 숫자로
  const hasRow = res._row;
  delete res._row;
  if (hasRow) {
    // 합계 줄을 찾았으면 빈 칸은 0 (머리 이름 아래 다른 줄 숫자를 끌어오지 않아요)
  } else if (res.pay_self === undefined) res.pay_self = lab(["본인부담금", "본인부담액"]) || undefined;
  if (!hasRow && res.pay_nhis === undefined)
    res.pay_nhis = lab(["공단부담금", "보험자부담금", "공단부담액"]) || undefined;
  if (!hasRow && res.pay_full === undefined) res.pay_full = lab(["전액본인부담"]) || undefined;
  if (!hasRow && res.nonpay === undefined) res.nonpay = lab(["비급여"]) || undefined;
  // 맞춰 보기: 본인부담금 + 전액본인부담 + 비급여 = 환자부담 총액 이어야 해요
  for (const k of ["pay_self", "pay_nhis", "pay_full", "nonpay"])
    if (res[k] && Math.abs(res[k]) < 10) res[k] = undefined; // 한 자리 숫자는 번호를 잘못 읽은 것
  // 칸들을 더한 값이 진료비(약제비) 총액보다 크면, 다른 칸 숫자를 잘못 가져온 거예요: 빼서 맞으면 빼요
  if (res.receipt_total) {
    const T0 = res.receipt_total;
    const tot = () => ["pay_self", "pay_nhis", "pay_full", "nonpay"].reduce((a, k) => a + (res[k] || 0), 0);
    for (const k of ["pay_full", "pay_nhis", "pay_self"]) {
      if (tot() - T0 <= 10) break;
      if (res[k] && Math.abs(tot() - res[k] - T0) <= 10) res[k] = undefined;
    }
  }
  // 숫자끼리 맞춰 보기 (표가 비뚤게 찍혀 칸을 못 맞췄을 때):
  //   진료비 총액 = 공단부담 총액 + 환자부담 총액,  환자부담 총액 = 본인부담금 + 비급여 (+ 전액본인부담)
  {
    let T = res.receipt_total;
    let P = res.receipt_patient;
    let N0 = boxNhis;
    if (!T && isReceipt(docType(all)) && !/약제비/.test(nospace(all))) {
      // 진료비 총액 이름표도 못 읽었으면: 다른 두 숫자의 합이 되는 가장 큰 숫자
      const cnt = new Map();
      for (const w of allWords)
        if (isMoneyWord(w.t) && toNum(w.t) >= 1000) cnt.set(toNum(w.t), (cnt.get(toNum(w.t)) || 0) + 1);
      const vs = [...cnt.keys()].sort((a, b) => b - a);
      for (const t of vs.slice(0, 8)) {
        const hit = vs.some(
          (n) => n < t && vs.some((p) => p !== n && p < t && Math.abs(n + p - t) <= 10 && cnt.get(n) + cnt.get(p) >= 3),
        );
        if (hit) {
          T = t;
          res.receipt_total = t;
          break;
        }
      }
    }
    if (T && (!P || !N0)) {
      // 이름표 옆 숫자를 못 찾았으면: 사진의 모든 숫자 중 더해서 진료비 총액이 되는 두 숫자 (자주 찍힌 숫자일수록 믿을 만해요)
      const cnt = new Map();
      for (const w of allWords)
        if (isMoneyWord(w.t) && toNum(w.t) >= 100) cnt.set(toNum(w.t), (cnt.get(toNum(w.t)) || 0) + 1);
      if (!allWords.length)
        for (const m of all.matchAll(/\d{1,3}(?:,\d{3})+/g)) cnt.set(toNum(m[0]), (cnt.get(toNum(m[0])) || 0) + 1);
      const vs = [...cnt.keys()].filter((v) => v !== T && v < T);
      let best = null;
      for (const n of vs)
        for (const p of vs) {
          if (n === p || Math.abs(n + p - T) > 10) continue;
          if (P && p !== P) continue;
          if (N0 && n !== N0) continue;
          const sc = cnt.get(n) + cnt.get(p);
          if (!best || sc > best.sc) best = { n, p, sc };
        }
      if (best && best.sc >= 3) {
        P = P || best.p;
        N0 = N0 || best.n;
      }
    }
    const N = N0 || (T && P ? T - P : undefined);
    if (!P && T && N) P = T - N;
    const ok = () =>
      P &&
      Math.abs((res.pay_self || 0) + (res.pay_full || 0) + (res.nonpay || 0) - P) <= 10 &&
      (!N || res.pay_nhis === N);
    if (P && !ok()) {
      const cut = Math.min(...lines.map(boxX));
      const vals = allWords
        .filter((w) => isMoneyWord(w.t) && w.x < cut)
        .map((w) => ({ v: toNum(w.t), x: w.x + w.w / 2, y: w.yc }));
      const uniq = vals.filter((a) => a.v >= 0 && a.v !== P && a.v !== T && a.v !== N);
      let best = null;
      for (let i = 0; i < uniq.length; i++)
        for (let j = 0; j < uniq.length; j++) {
          if (i === j) continue;
          const a = uniq[i];
          const b = uniq[j];
          if (a.x >= b.x || Math.abs(a.v + b.v - P) > 10) continue; // 본인부담금 칸이 비급여 칸보다 왼쪽
          // 합계 줄끼리 가까울수록 (같은 줄 근처) 좋은 짝
          const score = Math.abs(a.y - b.y);
          if (!best || score < best.score) best = { a, b, score };
        }
      if (best && best.score <= mh * 3) {
        res.pay_self = best.a.v;
        res.nonpay = best.b.v;
        res.pay_full = undefined;
        if (N) res.pay_nhis = N;
      } else if (N && res.pay_nhis !== N) res.pay_nhis = N;
    }
    if (P) res.receipt_patient = P;
  }
  const P = res.receipt_patient;
  if (P) {
    // 외래는 본인부담을 100원 미만 버리고 받아요(그 몫은 공단부담 총액에 들어가요): 본인부담금을 낸 돈에 맞춰요
    {
      const over = (res.pay_self || 0) + (res.pay_full || 0) + (res.nonpay || 0) - P;
      if (over > 10 && over < 100 && res.pay_self > over) res.pay_self -= over;
    }
    const sf = (res.pay_self || 0) + (res.pay_full || 0);
    const sum = sf + (res.nonpay || 0);
    if (Math.abs(sum - P) > 10 && sf <= P) res.nonpay = P - sf || undefined;
  }
  if (boxNhis && !res.pay_nhis) res.pay_nhis = boxNhis;
  if (!lines.length) {
    // 위치 정보가 없을 때(휴대폰 안 읽기 실패 등): 글자에서 바로
    const g = (re) => {
      const m = all.match(re);
      return m ? toNum(m[1]) : undefined;
    };
    res.pay_self = res.pay_self || g(/본인부담금\s*[:：]?\s*([\d,]+)/);
    res.pay_nhis = res.pay_nhis || g(/(?:공단|보험자)부담금\s*[:：]?\s*([\d,]+)/);
    res.nonpay = res.nonpay || g(/비급여\s*[:：]?\s*([\d,]+)/);
    res.receipt_total = res.receipt_total || g(/(?:진료비|약제비)\s*총액\s*[:：]?\s*([\d,]+)/);
  }
  return res;
}

// 여러 장을 한 건으로: 영수증 금액은 더하고(같은 영수증을 두 번 찍은 건 한 번만), 나머지는 먼저 찾은 값
export const MONEY_KEYS = [
  "pay_self",
  "pay_nhis",
  "pay_full",
  "nonpay",
  "ct",
  "mri",
  "us",
  "meal",
  "receipt_total",
  "receipt_patient",
  "discount",
];
export function mergeMed(list) {
  const out = {};
  const rank = (t) =>
    [
      "진료비 영수증",
      "진료비 세부내역서",
      "입퇴원확인서",
      "진료확인서",
      "통원확인서",
      "진단서",
      "소견서",
      "처방전",
      "약제비 영수증",
    ].indexOf(t) + 1 || 99;
  const order = [...list].sort((a, b) => rank(a.type) - rank(b.type));
  for (const r of order)
    for (const k of ["patient", "date_from", "date_to", "dept", "hospital", "biz_no", "visit"])
      if (r[k] && !out[k]) out[k] = r[k];
  const seen = new Set();
  for (const r of list) {
    if (!isReceipt(r.type)) continue;
    const sig = [r.hospital, r.pay_self, r.pay_nhis, r.nonpay, r.receipt_total].join("|");
    if (seen.has(sig)) continue;
    seen.add(sig);
    for (const k of MONEY_KEYS) if (r[k]) out[k] = (out[k] || 0) + r[k];
  }
  // 날짜는 영수증(진료비·약제비)에 적힌 진료일·영수일이 기준. 영수증이 없을 때만 다른 서류 날짜로
  const rc = list.filter((r) => isReceipt(r.type) && r.date_from);
  const src = rc.length ? rc : list;
  if (rc.length) out.date_from = out.date_to = "";
  const ds = src
    .flatMap((r) => [r.date_from, r.date_to])
    .filter(Boolean)
    .sort();
  const pd = list
    .filter((r) => isReceipt(r.type) && r.paid_date)
    .map((r) => r.paid_date)
    .sort();
  if (pd.length) out.paid_date = pd[pd.length - 1];
  if (ds.length) {
    out.date_from = out.date_from && out.date_from >= ds[0] ? ds[0] : out.date_from || ds[0];
    out.date_to = ds[ds.length - 1] > (out.date_to || "") ? ds[ds.length - 1] : out.date_to;
  }
  if (list.some((r) => r.visit === "입원")) out.visit = "입원";
  return out;
}

// ---------- 합계와 회사 지원 ----------
export function medTotals(c) {
  const n = (k) => Number(c[k]) || 0;
  return {
    total: n("pay_self") + n("pay_nhis") + n("pay_full") + n("nonpay"), // 진료비 총액
    patient: n("pay_self") + n("pay_full") + n("nonpay"), // 환자부담금
    discount: n("discount"), // 감면·할인 받은 돈 (기타감액 등)
    paid: Math.max(0, n("pay_self") + n("pay_full") + n("nonpay") - n("discount")), // 실제 낸 돈 = 환자부담 − 감면
    special: n("ct") + n("mri") + n("us") + n("meal"), // 비급여 중 CT·MRI·초음파·식대
  };
}
// kind: 'self'(직원 본인: 전액) | 'family'(가족: 1건 1만원 넘는 부분만) | 'none'
export const FAMILY_FLOOR = 10000;
export const CO_TAX = 0.06; // 회사 지원금에서 떼는 소득세율 6%
export function companySupport(c, kind) {
  const n = (k) => Number(c[k]) || 0;
  // 감면·할인 받은 돈은 내가 낸 돈이 아니라서 대상 금액에서 빼요
  const base = Math.max(0, n("pay_self") + n("ct") + n("mri") + n("us") + n("meal") - n("discount"));
  // 회사 지원금은 소득세(CO_TAX)를 떼고 받아요: support = 실제 받을 돈(세후), gross = 세전, tax = 떼는 세금
  const net = (gross) => {
    const tax = Math.round(gross * CO_TAX);
    return { gross, tax, support: gross - tax };
  };
  if (kind === "self")
    return { base, ...net(base), ok: base > 0, why: base > 0 ? "본인: 대상 금액 전부" : "대상 금액이 없어요" };
  if (kind === "family") {
    const g = Math.max(0, base - FAMILY_FLOOR);
    return {
      base,
      ...net(g),
      ok: g > 0,
      why: g > 0 ? "가족: 1만원 넘는 부분" : base > 0 ? "가족은 1만원을 넘어야 해요" : "대상 금액이 없어요",
    };
  }
  return { base, gross: 0, tax: 0, support: 0, ok: false, why: "가족이 아니면 회사 지원이 없어요" };
}

// ---------- 쿠폰 ----------
// 돌려주는 값: { title, amount, expires, code, place }
export function parseCoupon(text, words, barcode = "") {
  const lines = linesOf(text, words);
  const all = String(text || lines.map((l) => l.text).join("\n"));
  const rows = lines.length ? lines.map((l) => l.text) : all.split(/\n/);
  const out = {};
  // 유효기간
  let ex = [];
  const ri = rows.findIndex((r) => /유효\s*기간|사용\s*기한|만료|유효기한|사용\s*기간|까지/.test(r));
  if (ri >= 0) ex = datesIn(rows[ri] + " " + (datesIn(rows[ri]).length ? "" : rows[ri + 1] || ""));
  if (!ex.length) ex = datesIn(all);
  if (ex.length) out.expires = [...ex].sort().pop();
  // 쿠폰 번호
  if (barcode) out.code = barcode;
  else {
    const lab = valueAfter(lines, ["쿠폰번호", "바코드번호", "인증번호", "교환번호", "PIN", "핀번호", "상품권번호"], {
      maxWords: 5,
    });
    const cand =
      (lab && lab.match(/[A-Za-z0-9][A-Za-z0-9\s-]{5,40}/)) ||
      all.match(/(?<![\d.])(?:\d{4}[\s-]){2,4}\d{2,6}(?![\d.])/) ||
      all.match(/(?<![\d.,])\d{12,20}(?![\d.,])/);
    if (cand) out.code = cand[0].trim();
  }
  // 금액
  const amtLab = valueAfter(lines, ["금액권", "충전금액", "잔액", "금액", "권면금액"], { money: true });
  if (amtLab) out.amount = amtLab;
  else {
    const ms = [...all.matchAll(/(\d{1,3}(?:,\d{3})+|\d{3,7})\s*원/g)]
      .map((m) => toNum(m[1]))
      .filter((n) => n >= 500 && n <= 5000000);
    if (ms.length) out.amount = Math.max(...ms);
  }
  // 교환처·상품명
  const place = valueAfter(lines, ["교환처", "사용처", "브랜드"], { maxWords: 3 });
  if (place) out.place = place.replace(/^[:：]/, "").trim();
  const prod = valueAfter(lines, ["상품명", "쿠폰명", "상품"], { maxWords: 6 });
  const junk =
    /유효|기간|교환처|사용처|주문|번호|바코드|선물|kakao|카카오톡|gifticon|기프티콘|쿠폰함|발행|만료|까지|^\d|원$|금액|잔액|상품명|사용\s*방법|유의|안내|매장|https?:|www\./i;
  let title = prod && !junk.test(prod) ? prod : "";
  if (!title) {
    const cands = rows
      .map((r) => r.trim())
      .filter((r) => r.length >= 2 && /[가-힣A-Za-z]{2}/.test(r) && !junk.test(r) && !datesIn(r).length);
    title = cands[0] || "";
    // 첫 줄이 가게 이름뿐이면 다음 줄(상품)을 붙여요
    if (cands[1] && (!/\s/.test(title) || (out.place && nospace(title) === nospace(out.place))) && title.length <= 10)
      title = `${title} ${cands[1]}`;
  }
  if (out.place && title && !nospace(title).includes(nospace(out.place))) title = `${out.place} ${title}`;
  if (!title && out.place) title = out.place;
  if (title) out.title = title.slice(0, 60);
  return out;
}

// ---------- 여러 장을 건별로 나누기 ----------
// 같은 날 + 같은 병원 + 같은 과목이면 한 건. 약국 영수증은 같은 날(같은 사람) 병원 건에 붙여요.
// 날짜·병원을 못 읽은 사진은 바로 앞 사진과 같은 건으로 봐요(보통 이어서 찍으니까).
// list: [{ type, date_from, hospital, dept, patient }] (사진 순서) → [[번호, ...], ...]
const hospKey = (s) =>
  nospace(s)
    .replace(/\(주\)|주식회사|의료법인|재단법인|사단법인|학교법인/g, "")
    .replace(/대학교|대학/g, "대");
const bigrams = (s) => new Set([...s].slice(1).map((c, i) => s[i] + c));
const isPharmacy = (r) => r.type === "약제비 영수증" || /약국$/.test(nospace(r.hospital));
const same = (a, b) => !a || !b || a === b;
const sameHosp = (a, b) => {
  const x = hospKey(a);
  const y = hospKey(b);
  if (!x || !y || x.includes(y) || y.includes(x)) return true;
  const ba = bigrams(x);
  const bb = bigrams(y);
  let n = 0;
  for (const g of ba) if (bb.has(g)) n++;
  return (2 * n) / (ba.size + bb.size || 1) >= 0.7; // 글자를 조금 잘못 읽어도 같은 병원으로
};
const sameName = (a, b) => {
  const x = nospace(a).replace(/[*○]/g, "");
  const y = nospace(b).replace(/[*○]/g, "");
  return (
    !x ||
    !y ||
    x === y ||
    x.endsWith(y) ||
    y.endsWith(x) ||
    (x.length >= 2 && y.length >= 2 && x.slice(-1) === y.slice(-1) && x[0] === y[0])
  );
};
export function groupMedDocs(list) {
  const groups = []; // { idx: [], date, hosp, dept, patient }
  const groupOf = new Map();
  const fits = (g, r) =>
    same(g.date, r.date_from) && sameHosp(g.hosp, r.hospital) && same(g.dept, r.dept) && sameName(g.patient, r.patient);
  const add = (g, i, r) => {
    g.idx.push(i);
    g.date = g.date || r.date_from || "";
    if (!isPharmacy(r)) {
      g.hosp = g.hosp || r.hospital || "";
      g.dept = g.dept || r.dept || "";
    }
    g.patient = g.patient || r.patient || "";
    groupOf.set(i, g);
  };
  const later = [];
  list.forEach((r, i) => {
    if (isPharmacy(r)) return later.push(i);
    if (!r.date_from && !r.hospital && i > 0 && groupOf.has(i - 1)) return add(groupOf.get(i - 1), i, r);
    if (!r.date_from && !r.hospital && !r.dept) return later.push(i);
    const g = groups.find((x) => !!x.date && !!r.date_from && fits(x, r));
    if (g) return add(g, i, r);
    const ng = { idx: [], date: "", hosp: "", dept: "", patient: "" };
    groups.push(ng);
    add(ng, i, r);
  });
  for (const i of later) {
    const r = list[i];
    let g = null;
    if (isPharmacy(r))
      g = groups.find((x) => x.date && x.date === r.date_from && sameName(x.patient, r.patient) && !x.pharmacy) || null;
    else if (i > 0 && groupOf.has(i - 1)) g = groupOf.get(i - 1);
    if (!g && i > 0 && groupOf.has(i - 1) && !r.date_from) g = groupOf.get(i - 1);
    if (!g) {
      g = { idx: [], date: "", hosp: "", dept: "", patient: "" };
      groups.push(g);
    }
    if (isPharmacy(r)) g.pharmacy = true;
    add(g, i, r);
  }
  return groups.map((g) => g.idx.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
}
