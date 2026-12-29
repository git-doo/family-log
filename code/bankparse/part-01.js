// bankparse.js — 조각 1 (읽기용으로 편 사본. 원본: server/bankparse.js)
// 이 조각의 이름들: COLS, HEAD, num, parseBankItems, rowsFromSheet, bankId, normKey, SCOPE_MIN, suggestScope, suggestCategory

// 나의 기록장 — 통장 거래내역 읽기 (bankparse.js)
// 새마을금고 '거래내역조회' PDF에서 뽑은 글자(위치 포함)를 표로 바꾸고, 가계부 분류를 추천해요.
// 화면 없이 계산만 해요. (bankimport.js가 써요)

const COLS = ["date", "time", "kind", "memo", "out", "in", "bal"];
const HEAD = {
  거래일자: "date",
  거래시간: "time",
  거래구분: "kind",
  "거래내용/메모": "memo",
  출금액: "out",
  입금액: "in",
  잔액: "bal",
};
const num = (s) => {
  const d = String(s || "").replace(/[^\d-]/g, "");
  return d ? Number(d) : 0;
};

// pages: [[{ s, x, y, w }]] (y는 아래에서 위로 커져요)
export function parseBankItems(pages) {
  const meta = {};
  const rows = [];
  let centers = null;
  pages.forEach((items, pi) => {
    // 머리 정보(첫 장): '예금주명 홍길동' 처럼 같은 줄 오른쪽 값
    const sameLine = (it) => items.filter((o) => Math.abs(o.y - it.y) < 3 && o.x > it.x).sort((a, b) => a.x - b.x);
    for (const it of items) {
      const t = it.s.trim();
      const next = sameLine(it)[0];
      if (t === "예금주명" && next) meta.holder = next.s.trim();
      else if (t === "계좌번호" && next) meta.account = next.s.trim();
      else if (t === "통장(상품)명" && next) meta.product = next.s.trim();
      else if (t === "현재잔액" && next) meta.balance = num(next.s);
      else if (t === "총 입금액" && next) meta.totalIn = num(next.s);
      else if (t === "총 출금액" && next) meta.totalOut = num(next.s);
      const m = t.match(/조회기간\s*:?\s*(\d{4})\.(\d{2})\.(\d{2})\s*~\s*(\d{4})\.(\d{2})\.(\d{2})/);
      if (m) {
        meta.from = `${m[1]}-${m[2]}-${m[3]}`;
        meta.to = `${m[4]}-${m[5]}-${m[6]}`;
      }
    }
    // 열 위치: 머리줄(거래일자 … 잔액)의 가운데
    const heads = items.filter((it) => HEAD[it.s.trim()]);
    if (heads.length >= 6) {
      centers = {};
      for (const h of heads) centers[HEAD[h.s.trim()]] = h.x + h.w / 2;
    }
    if (!centers) return;
    const headY = heads.length ? Math.min(...heads.map((h) => h.y)) : Infinity;
    const colOf = (it) => {
      const c = it.x + it.w / 2;
      let best = null;
      let d = Infinity;
      for (const k of COLS) {
        const dd = Math.abs(centers[k] - c);
        if (dd < d) {
          d = dd;
          best = k;
        }
      }
      return best;
    };
    const anchors = items
      .filter((it) => /^\d{4}\.\d{2}\.\d{2}$/.test(it.s.trim()) && it.y < headY && colOf(it) === "date")
      .sort((a, b) => b.y - a.y)
      .map((it) => ({ y: it.y, cells: { date: [], time: [], kind: [], memo: [], out: [], in: [], bal: [] } }));
    if (!anchors.length) return;
    for (const it of items) {
      if (it.y >= headY - 2) continue;
      let a = null;
      let d = Infinity;
      for (const an of anchors) {
        const dd = Math.abs(an.y - it.y);
        if (dd < d) {
          d = dd;
          a = an;
        }
      }
      if (!a || d > 14) continue; // 쪽 번호·상담전화 같은 줄은 버려요
      a.cells[colOf(it)].push(it);
    }
    for (const a of anchors) {
      const txt = (k) =>
        a.cells[k]
          .sort((p, q) => q.y - p.y || p.x - q.x)
          .map((o) => o.s.trim())
          .join("");
      const date = txt("date").replace(/\./g, "-").slice(0, 10);
      rows.push({
        page: pi + 1,
        date,
        time: (txt("time").match(/\d{2}:\d{2}:\d{2}/) || [""])[0],
        kind: txt("kind"),
        memo: txt("memo"),
        out: num(txt("out")),
        in: num(txt("in")),
        bal: num(txt("bal")),
      });
    }
  });
  // 확인: 잔액이 앞뒤로 맞는지 (위가 최신)
  let mismatch = 0;
  for (let i = 0; i + 1 < rows.length; i++) {
    const exp = rows[i + 1].bal + rows[i].in - rows[i].out;
    if (exp !== rows[i].bal) mismatch += 1;
  }
  const sumIn = rows.reduce((n, r) => n + r.in, 0);
  const sumOut = rows.reduce((n, r) => n + r.out, 0);
  return {
    meta,
    rows,
    check: {
      count: rows.length,
      sumIn,
      sumOut,
      balanceOk: mismatch === 0,
      mismatch,
      totalsOk: (meta.totalIn == null || meta.totalIn === sumIn) && (meta.totalOut == null || meta.totalOut === sumOut),
    },
  };
}

// 엑셀('거래내역' 시트)에서 읽은 줄 → 같은 모양. '분류' 열이 있으면 그 값도 읽어요(빈칸이면 '').
export function rowsFromSheet(aoa) {
  const rows = [];
  const head = aoa.findIndex((r) => r && String(r[0] || "").includes("거래일자"));
  const H = (aoa[head] || []).map((x) => String(x || "").replace(/\s/g, ""));
  const col = (re, dflt) => {
    const i = H.findIndex((h) => re.test(h));
    return i >= 0 ? i : dflt;
  };
  const c = {
    date: col(/거래일자/, 0),
    time: col(/거래시간/, 1),
    kind: col(/거래구분/, 2),
    memo: col(/거래내용|메모/, 3),
    cat: col(/^분류/, -1),
    out: col(/출금/, 4),
    in: col(/입금/, 5),
    bal: col(/잔액/, 6),
  };
  const pad = (n) => String(n).padStart(2, "0");
  for (const r of aoa.slice(head + 1)) {
    if (!r || !r[c.date]) continue;
    const v = r[c.date];
    let date = "";
    if (typeof v === "number")
      date = new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10); // 엑셀 일련번호
    else if (v instanceof Date) date = `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    else {
      const m = String(v).match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
      if (m) date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    let time = r[c.time];
    if (time instanceof Date) time = `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;
    else if (typeof time === "number") {
      const sec = Math.round((time % 1) * 86400);
      time = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    }
    const row = {
      date,
      time: String(time || ""),
      kind: String(r[c.kind] || ""),
      memo: String(r[c.memo] || ""),
      out: num(r[c.out]),
      in: num(r[c.in]),
      bal: num(r[c.bal]),
    };
    if (c.cat >= 0) row.cat = String(r[c.cat] || "").trim();
    rows.push(row);
  }
  return { rows, hasCat: c.cat >= 0 };
}

// 같은 거래는 늘 같은 번호(다시 넣어도 겹치지 않게)
export function bankId(r) {
  const s = `${r.date}|${r.time}|${r.out}|${r.in}|${r.bal}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `mg-${h1.toString(36)}${h2.toString(36)}`;
}

// ---------- 분류 추천 ----------
// 1) 엑셀에 적힌 분류가 있으면 그대로(빈칸 = 미분류)
// 2) 없으면 지난 가계부에서 이름이 같거나 비슷한(숫자·빈칸 뺀) 거래의 분류
// 3) 그래도 없으면 미분류
export const normKey = (t) =>
  String(t || "")
    .replace(/[\s\d()（）\[\]_\-.,·/]+/g, "")
    .replace(/[０-９]/g, "")
    .toLowerCase();
// 회사 사용분 추천: 같은(비슷한) 이름을 지난번에 2번 이상 넣었고 그중 절반 넘게 회사였으면 회사
export const SCOPE_MIN = 2;
export function suggestScope(title, map) {
  const s = map && map.scope;
  if (!s) return null;
  const t = String(title || "").trim();
  const k = normKey(t);
  let hit =
    s.exact && s.exact[t]
      ? { c: s.exact[t], how: "같은 이름" }
      : k && s.key && s.key[k]
        ? { c: s.key[k], how: "비슷한 이름" }
        : null;
  if (!hit && k.length >= 3 && s.key) {
    // 앞부분이 같은 이름끼리 합쳐요 (예: '스타벅스강남' ↔ '스타벅스')
    let co = 0;
    let n = 0;
    for (const [name, c] of Object.entries(s.key))
      if (name.length >= 3 && (name.startsWith(k) || k.startsWith(name))) {
        co += c[0];
        n += c[1];
      }
    if (n) hit = { c: [co, n], how: "비슷한 이름" };
  }
  if (!hit) return null;
  const [co, n] = hit.c;
  if (n < SCOPE_MIN) return null;
  return { company: co * 2 > n, co, n, why: `${hit.how} 지난 ${n}번 중 ${co}번 회사` };
}
export function suggestCategory(r, map, fromSheet) {
  const type = r.out > 0 ? "expense" : "income";
  if (fromSheet) return { type, category: r.cat || "미분류", why: r.cat ? "엑셀 분류" : "" };
  const ex = map && map.exact && map.exact[`${type}|${r.memo}`];
  if (ex) return { type, category: ex, why: "지난 가계부와 같은 이름" };
  const k = normKey(r.memo);
  const km = k && map && map.key && map.key[`${type}|${k}`];
  if (km) return { type, category: km, why: "지난 가계부와 비슷한 이름" };
  // 앞부분이 같은 이름(예: '현대해09058' ↔ '현대해01077'은 위에서, 'HIPASS3076' ↔ 'HIPASS8591'도 위에서)
  if (k.length >= 3 && map && map.key) {
    for (const [kk, cat] of Object.entries(map.key)) {
      const [t, name] = kk.split("|");
      if (t === type && name.length >= 3 && (name.startsWith(k) || k.startsWith(name)))
        return { type, category: cat, why: `'${name}'와 비슷한 이름` };
    }
  }
  return { type, category: "미분류", why: "" };
}
