// pasteparse.js — 조각 1 (읽기용으로 편 사본. 원본: server/pasteparse.js)
// 이 조각의 이름들: pad, TAG, TAG_ONLY, MONEY_WORD, hasAmount, hasDateIn, splitEntries, stripBalance, findAmount, validMD, ymdOf, shiftDay, findDate, resolveDate, findTimes, CAT_RULES, guessCategory, guessAccount, cleanTitle, parseEntry, parsePaste, parseIcs, icsId

// 나의 기록장 — 붙여넣기 분석 (pasteparse.js)
// 붙여넣은 글을 여러 건으로 나누고, 건마다 일정인지 입출금인지 판단해 칸을 채워요. (화면은 paste.js)
//   금액(원, 출금/입금/승인 뒤 숫자)이 있으면 → 지출 또는 수입
//   없으면 → 일정 (날짜·시간을 찾아 넣고 나머지 글은 제목)
// 나누는 기준: 빈 줄이 있으면 빈 줄마다 한 건. 없으면 한 줄에 한 건.
//   [Web발신], [신한카드승인], <새마을금고>처럼 꺾쇠로 시작하는 문자는 다음 꺾쇠 문자 전까지 한 건이에요.
import { suggestEmoji } from "./emoji.js";

const pad = (n) => String(n).padStart(2, "0");
const TAG = /^\s*(\[[^\]\n]{1,24}\]|<[^>\n]{1,24}>|【[^】\n]{1,24}】)/;
const TAG_ONLY = /^\s*(\[[^\]\n]{1,24}\]|<[^>\n]{1,24}>|【[^】\n]{1,24}】)\s*$/;
const MONEY_WORD = "(?:출금|입금|승인|결제|이체|송금|취소|환불|지급|사용|결제금액|이용금액|금액)";

// ---------- 나누기 ----------
const hasAmount = (s) => findAmount(s) != null;
const hasDateIn = (s) => !!findDate(s, "2000-01-01");

export function splitEntries(text) {
  const t = String(text || "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!t) return [];
  const blankSplit = /\n[ \t]*\n/.test(t);
  const chunks = blankSplit ? t.split(/\n[ \t]*\n+/) : [t];
  const out = [];
  for (const chunk of chunks) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    let cur = null;
    for (const line of lines) {
      const tag = TAG.test(line);
      if (!cur) {
        cur = { lines: [line], tag, body: !TAG_ONLY.test(line) };
        out.push(cur);
        continue;
      }
      if (tag) {
        // [Web발신] 다음 줄의 <새마을금고>처럼 아직 내용이 없으면 같은 건으로 이어 붙여요.
        if (!cur.body) {
          cur.lines.push(line);
          cur.body = !TAG_ONLY.test(line);
        } else {
          cur = { lines: [line], tag: true, body: !TAG_ONLY.test(line) };
          out.push(cur);
        }
        continue;
      }
      if (cur.tag || blankSplit) {
        const curText = cur.lines.join(" ");
        // 이미 날짜와 금액을 다 가진 문자 뒤에 또 금액이 나오면 새 건
        if (cur.tag && hasAmount(curText) && hasDateIn(curText) && hasAmount(line)) {
          cur = { lines: [line], tag: false, body: true };
          out.push(cur);
        } else {
          cur.lines.push(line);
          cur.body = true;
        }
        continue;
      }
      cur = { lines: [line], tag: false, body: true }; // 한 줄에 한 건
      out.push(cur);
    }
  }
  return out.map((c) => c.lines.join("\n")).filter((s) => s.replace(TAG, "").trim());
}

// ---------- 금액 ----------
function stripBalance(s) {
  return s.replace(/(잔액|누적|누계|한도|잔여|사용가능|가용)\s*(금액)?\s*:?\s*[\d,]+\s*원?/g, " ");
}

export function findAmount(s) {
  const t = stripBalance(s);
  let m = t.match(
    new RegExp(`${MONEY_WORD}\\s*:?\\s*(?:KRW|₩)?\\s*([\\d]{1,3}(?:,\\d{3})+|\\d{1,12})(?!\\s*[/:.]\\d)\\s*원?`),
  );
  if (!m) m = t.match(/(?:₩|KRW)\s*([\d]{1,3}(?:,\d{3})+|\d{1,12})/);
  if (!m) m = t.match(/([\d]{1,3}(?:,\d{3})+|\d{1,12})\s*원/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return n > 0 ? { amount: n, text: m[0] } : null;
}

// ---------- 날짜·시간 ----------
const validMD = (mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31;
const ymdOf = (y, mo, d) => `${y}-${pad(mo)}-${pad(d)}`;
const shiftDay = (date, n) => {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

// { y?, mo, d } 또는 { rel } 과 찾은 글자
export function findDate(s, today) {
  let m = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/);
  if (m && validMD(+m[2], +m[3])) return { y: +m[1], mo: +m[2], d: +m[3], text: m[0] };
  m = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (m && validMD(+m[1], +m[2])) return { mo: +m[1], d: +m[2], text: m[0] };
  m = s.match(/(?<![\d,.])(\d{1,2})\s*[/.]\s*(\d{1,2})(?![\d,])(?:\s*\([월화수목금토일]\))?/);
  if (m && validMD(+m[1], +m[2])) return { mo: +m[1], d: +m[2], text: m[0] };
  m = s.match(/(오늘|내일|모레|어제)/);
  if (m) return { rel: { 오늘: 0, 내일: 1, 모레: 2, 어제: -1 }[m[1]], text: m[0] };
  return null;
}

function resolveDate(f, today, money) {
  if (!f) return "";
  if (f.rel !== undefined) return shiftDay(today, f.rel);
  if (f.y) return ymdOf(f.y, f.mo, f.d);
  const y = Number(today.slice(0, 4));
  let date = ymdOf(y, f.mo, f.d);
  // 연도가 없으면: 입출금은 지난 날짜, 일정은 앞으로의 날짜일 가능성이 커요.
  if (money && date > shiftDay(today, 7)) date = ymdOf(y - 1, f.mo, f.d);
  if (!money && date < shiftDay(today, -60)) date = ymdOf(y + 1, f.mo, f.d);
  return date;
}

// 시간들: [{ h, mi, text, index }]
export function findTimes(s) {
  const re = /(오전|오후|아침|낮|저녁|밤|새벽)?\s*(\d{1,2})\s*(?::\s*(\d{2})|시(?!간)\s*(?:(\d{1,2})\s*분|반)?)/g;
  const out = [];
  let m;
  while ((m = re.exec(s))) {
    // '10/20 18:02'의 18:02는 시간, '1,000'은 아님
    const before = s.slice(Math.max(0, m.index - 1), m.index);
    if (/[\d,]/.test(before) && !m[1]) continue;
    let h = +m[2];
    const mi = m[3] ? +m[3] : m[4] ? +m[4] : /반$/.test(m[0]) ? 30 : 0;
    if (h > 24 || mi > 59) continue;
    const ap = m[1];
    if (ap && /오후|저녁|밤/.test(ap) && h < 12) h += 12;
    if (ap && /오전|아침|새벽/.test(ap) && h === 12) h = 0;
    if (!ap && !m[3] && h >= 1 && h <= 7) h += 12; // '3시' 처럼 오전·오후가 없으면 낮 시간으로 봐요
    if (h === 24) h = 0;
    const txt = m[0].trimStart();
    out.push({ h, mi, text: txt, index: m.index + (m[0].length - txt.length) });
  }
  return out;
}

// ---------- 분류 추측 ----------
const CAT_RULES = [
  [/스타벅스|커피|카페|이디야|투썸|메가|컴포즈|빽다방|폴바셋|블루보틀/i, "카페"],
  [/주유|에너지|칼텍스|S-?OIL|오일뱅크|충전소/i, "주유"],
  [
    /식당|김밥|치킨|피자|버거|맥도날드|롯데리아|배달|배민|요기요|쿠팡이츠|국밥|분식|고기|횟집|베이커리|빵|파리바게|뚜레쥬르|한식|중식|일식|레스토랑|푸드|밥/i,
    "식비",
  ],
  [/쿠팡|마트|이마트|홈플러스|롯데마트|다이소|올리브영|무신사|11번가|G마켓|옥션|네이버페이|SSG|컬리/i, "쇼핑"],
  [/SKT|SK텔레콤|KT|LG\s*U\+|유플러스|알뜰폰|통신/i, "통신"],
  [/병원|의원|약국|치과|한의원|검진|정형외과|소아과|안과/i, "건강"],
  [/학원|교육|교재|수강|학습지/i, "교육"],
  [/관리비|전기|가스|수도|도시가스|한전/i, "공과금"],
  [/영화|CGV|메가박스|롯데시네마|공연|티켓|넷플릭스|유튜브|멜론|도서|서점|교보|예스24/i, "문화"],
  [/미용|헤어|네일|피부/i, "미용"],
  [/보험/i, "보험"],
  [/호텔|숙박|항공|여행|에어비앤비|야놀자|여기어때|대한항공|아시아나|제주항공/i, "여행"],
  [/급여|월급|상여/i, "월급"],
  [/이자/i, "이자"],
];
export function guessCategory(text, type) {
  for (const [re, cat] of CAT_RULES)
    if (re.test(text)) return type === "income" && !["월급", "이자", "보험"].includes(cat) ? "" : cat;
  return "";
}

// ---------- 카드·계좌 ----------
function guessAccount(text, accounts) {
  const names = (accounts || [])
    .map((a) => a.name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const low = text.toLowerCase();
  for (const n of names) if (low.includes(n.toLowerCase())) return n;
  // 꺾쇠 안 이름(예: <새마을금고>, [신한카드승인])의 앞부분이 계좌 이름에 들어 있으면 그것
  const tags = [...text.matchAll(/[[<【]([^\]>】]{2,20})[\]>】]/g)]
    .map((m) => m[1].replace(/승인|취소|알림|체크|Web발신/g, "").trim())
    .filter(Boolean);
  for (const t of tags) {
    const hit = names.find((n) => n.includes(t) || t.includes(n));
    if (hit) return hit;
  }
  return "";
}

// ---------- 제목 ----------
function cleanTitle(s, removeList) {
  let t = s;
  for (const r of removeList) if (r) t = t.split(r).join(" ");
  t = t
    .replace(/\[Web발신\]/g, " ")
    .replace(/[[<【][^\]>】]{1,24}[\]>】]/g, " ")
    .replace(/\d{2,6}\*{1,}[\d*-]*/g, " ") // 카드·계좌 번호 가림
    .replace(/[가-힣]\*[가-힣*]{0,2}님?/g, " ") // 이름 가림 (홍*동님)
    .replace(/(잔액|누적|누계|한도|잔여|사용가능)\s*:?\s*[\d,]+\s*원?/g, " ")
    .replace(/일시불|할부\s*\d*\s*개?월?|체크카드|신용카드|승인|출금|입금|결제|이체|송금|사용|일시|금액/g, " ")
    .replace(/[\d,]+\s*원/g, " ")
    .replace(/(오전|오후|부터|까지)/g, " ")
    .replace(/^[\s~\-:·,./|()]+|[\s~\-:·,./|()]+$/g, "")
    .replace(/\s*[~\-]\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t.slice(0, 60);
}

// ---------- 한 건 분석 ----------
export function parseEntry(raw, { today, accounts = [] } = {}) {
  const text = raw.replace(/\s+/g, " ").trim();
  const amt = findAmount(text);
  const dateHit = findDate(text, today);
  const times = findTimes(dateHit ? text.replace(dateHit.text, " ".repeat(dateHit.text.length)) : text);
  const t0 = times[0];
  let endT = null;
  if (times[1]) {
    const between = text.slice(t0.index + t0.text.length, times[1].index);
    if (
      /[~\-–]|부터/.test(between) ||
      /까지/.test(text.slice(times[1].index, times[1].index + times[1].text.length + 3))
    )
      endT = times[1];
  }
  const time = t0 ? `${pad(t0.h)}:${pad(t0.mi)}` : "";
  let end_time = endT ? `${pad(endT.h)}:${pad(endT.mi)}` : "";
  if (end_time && end_time <= time) end_time = "";

  if (amt) {
    const before = stripBalance(text);
    const inc = before.match(/입금|환불|환급|급여|월급|이자|캐시백|취소|지급|받/);
    const out = before.match(/출금|승인|결제|이체|송금|사용|지출/);
    const type = inc && (!out || inc.index < out.index) ? "income" : "expense";
    // 새마을금고 문자: <새마을금고>계좌 상호 출금금액
    const mg = text.match(/<새마을금고>\s*(\S+)\s+(.*?)\s*(출금|입금)/);
    let title = mg ? (/^[\d*-]+$/.test(mg[2]) ? "" : mg[2].trim()) : "";
    const account = guessAccount(text, accounts);
    if (!title) title = cleanTitle(text, [amt.text, dateHit && dateHit.text, ...times.map((x) => x.text), account]);
    return {
      raw,
      kind: type,
      date: resolveDate(dateHit, today, true) || today,
      time,
      end_time: "",
      title,
      amount: amt.amount,
      method: /출금|입금|이체|송금/.test(text) ? "현금" : "카드",
      account,
      category: guessCategory(text, type),
      emoji: "",
      sure: !!dateHit,
    };
  }
  const title = cleanTitle(text, [dateHit && dateHit.text, ...times.map((x) => x.text)]) || "일정";
  return {
    raw,
    kind: "event",
    date: resolveDate(dateHit, today, false) || today,
    time,
    end_time,
    title,
    amount: 0,
    method: "카드",
    account: "",
    category: "",
    emoji: suggestEmoji(title),
    sure: !!(dateHit || time),
  };
}

export function parsePaste(text, opts = {}) {
  return splitEntries(text).map((raw) => parseEntry(raw, opts));
}

// ---------- 달력 파일(.ics) 읽기 ----------
// 구글 캘린더 '내보내기'나 휴대폰 달력 앱이 만든 .ics 파일에서 일정을 꺼내요.
// 시간은 한국 시간으로 바꾸고, 하루 종일 일정은 시간 없이, 여러 날 일정은 끝 날짜를 넣어요.
export function parseIcs(text, { from = "" } = {}) {
  const lines = String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \t]/g, "") // 접힌 줄 펴기
    .split("\n");
  const events = [];
  let cur = null;
  let depth = 0; // VEVENT 안의 VALARM 같은 곳은 건너뛰기
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      cur = {};
      depth = 0;
      continue;
    }
    if (!cur) continue;
    if (line.startsWith("BEGIN:")) {
      depth += 1;
      continue;
    }
    if (line.startsWith("END:") && line !== "END:VEVENT") {
      depth -= 1;
      continue;
    }
    if (line === "END:VEVENT") {
      events.push(cur);
      cur = null;
      continue;
    }
    if (depth > 0) continue;
    const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/);
    if (!m) continue;
    const [, name, params, value] = m;
    if (!(name in cur)) cur[name] = { params, value };
  }

  const unesc = (s) =>
    String(s || "")
      .replace(/\\n/gi, " ")
      .replace(/\\([,;\\])/g, "$1")
      .trim();
  const pad = (n) => String(n).padStart(2, "0");
  const when = (p) => {
    if (!p) return null;
    const v = p.value.trim();
    const d = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
    if (!d) return null;
    if (!d[4]) return { date: `${d[1]}-${d[2]}-${d[3]}`, time: "", allDay: true };
    let dt = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5]));
    if (d[7]) dt = new Date(dt.getTime() + 9 * 3600 * 1000); // UTC → 한국 시간
    // TZID가 있으면 그 지역 시간으로 적힌 것. 해외 지역이면 한국 시간으로 바꿔요.
    const tz = (p.params.match(/TZID=([^;:]+)/) || [])[1];
    if (!d[7] && tz && !/Seoul|Korea|Asia\/Tokyo/i.test(tz)) {
      try {
        const asUtc = dt.getTime();
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz.replace(/"/g, ""),
          hourCycle: "h23",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
          .formatToParts(new Date(asUtc))
          .reduce((o, x) => ((o[x.type] = x.value), o), {});
        const offset = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - asUtc;
        dt = new Date(asUtc - offset + 9 * 3600 * 1000);
      } catch {
        /* 모르는 지역 이름이면 그대로 */
      }
    }
    return {
      date: `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`,
      time: `${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`,
      allDay: false,
    };
  };
  const dayBefore = (s) => {
    const t = new Date(`${s}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  const REPEAT = { WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" };

  const rows = [];
  for (const e of events) {
    if (e.STATUS && /CANCELLED/i.test(e.STATUS.value)) continue;
    if (e["RECURRENCE-ID"]) continue; // 반복 일정에서 하루만 바꾼 것은 원래 일정으로 충분해요
    const s = when(e.DTSTART);
    if (!s) continue;
    const en = when(e.DTEND);
    let endDate = "";
    let endTime = "";
    if (en) {
      if (s.allDay) {
        const last = dayBefore(en.date); // 하루 종일 일정의 끝 날짜는 '다음 날'로 적혀 있어요
        if (last > s.date) endDate = last;
      } else if (en.date > s.date) {
        endDate = en.date;
        endTime = en.time;
      } else if (en.time > s.time) {
        endTime = en.time;
      }
    }
    let repeat = "none";
    const rr = e.RRULE ? e.RRULE.value : "";
    if (rr) {
      const f = (rr.match(/FREQ=(\w+)/) || [])[1];
      const iv = Number((rr.match(/INTERVAL=(\d+)/) || [])[1] || 1);
      if (REPEAT[f] && iv === 1 && !/BYDAY=.*,|BYSETPOS|COUNT=|UNTIL=/.test(rr)) repeat = REPEAT[f];
    }
    if (from && s.date < from && repeat === "none" && (endDate || s.date) < from) continue;
    const title = unesc(e.SUMMARY && e.SUMMARY.value) || "(제목 없음)";
    const place = unesc(e.LOCATION && e.LOCATION.value);
    const uid = (e.UID && e.UID.value) || `${title}-${s.date}-${s.time}`;
    rows.push({
      kind: "event",
      sure: true,
      date: s.date,
      time: s.time,
      end_time: repeat === "none" && endDate ? "" : endTime,
      end_date: repeat === "none" ? endDate : "",
      repeat_rule: repeat,
      title: title.slice(0, 100),
      memo: place ? `장소: ${place}`.slice(0, 500) : "",
      uid: `${uid}|${s.date}`,
      raw: [
        s.allDay ? "하루 종일" : "",
        endDate ? `~${endDate}${endTime ? ` ${endTime}` : ""}` : "",
        repeat !== "none" ? { weekly: "매주", monthly: "매달", yearly: "매년" }[repeat] : rr ? "반복(첫 날만)" : "",
        place,
      ]
        .filter(Boolean)
        .join(" · "),
      amount: 0,
      method: "카드",
      account: "",
      category: "",
    });
  }
  rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return rows;
}

// 같은 파일을 두 번 넣어도 겹치지 않게, 일정마다 고정된 번호를 만들어요
export function icsId(uid) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < uid.length; i++) {
    const c = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `ics-${h1.toString(36)}${h2.toString(36)}`;
}
