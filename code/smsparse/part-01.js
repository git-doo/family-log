// smsparse.js — 조각 1 (읽기용으로 편 사본. 원본: server/smsparse.js)
// 이 조각의 이름들: SMS_PRESETS, smsNorm, smsP2, parseByFormats, smsReadOne, smsTeachChunks

// 카드·은행 문자 읽기 (범용): 등록한 카드사·은행의 문자에서 금액·가게·날짜를 뽑아요.
// 이 파일의 @@begin ~ @@end 부분은 빌드할 때 track-worker.js에도 똑같이 들어가요(서버도 같은 규칙으로 읽게).
// @@begin
// 고를 수 있는 카드사·은행 (match: 문자에 들어 있는 글자)
const SMS_PRESETS = [
  { id: "samsungcard", name: "삼성카드", kind: "card", match: "삼성" },
  { id: "shinhancard", name: "신한카드", kind: "card", match: "신한카드" },
  { id: "kbcard", name: "KB국민카드", kind: "card", match: "KB국민카드|국민카드" },
  { id: "hyundaicard", name: "현대카드", kind: "card", match: "현대카드" },
  { id: "lottecard", name: "롯데카드", kind: "card", match: "롯데카드" },
  { id: "hanacard", name: "하나카드", kind: "card", match: "하나카드" },
  { id: "wooricard", name: "우리카드", kind: "card", match: "우리카드" },
  { id: "bccard", name: "BC카드", kind: "card", match: "BC카드|비씨카드" },
  { id: "nhcard", name: "NH농협카드", kind: "card", match: "NH카드|농협카드|NH농협카드" },
  { id: "citicard", name: "씨티카드", kind: "card", match: "씨티카드" },
  { id: "kakaobankcard", name: "카카오뱅크카드", kind: "card", match: "카카오뱅크.*(승인|취소)" },
  { id: "mgbank", name: "새마을금고", kind: "bank", match: "새마을금고" },
  { id: "kbbank", name: "KB국민은행", kind: "bank", match: "\\[KB\\]|KB국민은행|국민은행" },
  { id: "shinhanbank", name: "신한은행", kind: "bank", match: "^신한[ \\d]|신한은행" },
  { id: "wooribank", name: "우리은행", kind: "bank", match: "우리은행" },
  { id: "hanabank", name: "하나은행", kind: "bank", match: "^하나[,\\s]|하나은행" },
  { id: "nhbank", name: "NH농협은행", kind: "bank", match: "^농협|NH농협은행|농협은행" },
  { id: "ibkbank", name: "IBK기업은행", kind: "bank", match: "\\[IBK\\]|기업은행" },
  { id: "postbank", name: "우체국", kind: "bank", match: "우체국" },
  { id: "suhyup", name: "수협", kind: "bank", match: "수협" },
  { id: "shinhyup", name: "신협", kind: "bank", match: "신협" },
];
const smsNorm = (text) =>
  String(text || "")
    .replace(/\[(Web발신|국외발신|국제발신)\]/g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean);
const smsP2 = (v) => String(v).padStart(2, "0");
// 문자 한 통을 등록한 형식들로 읽어요. 못 읽으면 null.
function parseByFormats(text, formats) {
  const lines = smsNorm(text);
  const flat = lines.join(" ");
  for (const f of formats || []) {
    let re;
    try {
      re = new RegExp(f.match);
    } catch {
      continue;
    }
    if (!re.test(flat) && !lines.some((l) => re.test(l))) continue;
    const r = smsReadOne(lines, f);
    if (r) return r;
  }
  return null;
}
function smsReadOne(lines, f) {
  const flat = lines.join(" ");
  const isCard = f.kind === "card";
  // 종류
  let kind;
  if (isCard) kind = /취소/.test(flat) ? "취소" : /승인|사용|결제|일시불|할부/.test(flat) ? "승인" : "";
  else kind = /입금/.test(flat) ? "입금" : /출금|이체|지급|결제|인출/.test(flat) ? "출금" : "";
  if (!kind) return null;
  // 날짜·시각: 12/23 14:05 · 12/23,14:05 · 12.23 14:05 · 12월23일 14:05
  const dm = flat.match(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/);
  const now = new Date(Date.now() + 9 * 3600e3);
  let year = now.getUTCFullYear();
  let mo = now.getUTCMonth() + 1,
    dd = now.getUTCDate(),
    hh = now.getUTCHours(),
    mi = now.getUTCMinutes();
  if (dm) {
    [mo, dd, hh, mi] = [+dm[1], +dm[2], +dm[3], +dm[4]];
    if (mo === 12 && now.getUTCMonth() === 0) year -= 1; // 1월에 받은 12월 문자
  }
  // 금액: 누적·잔액·한도 바로 뒤 숫자는 빼고, '원'이 붙거나 승인/출금 근처의 첫 숫자
  const nums = [];
  const numRe = /(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?/g;
  let m;
  while ((m = numRe.exec(flat))) {
    const before = flat.slice(Math.max(0, m.index - 6), m.index);
    const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 3);
    const v = Number(m[1].replace(/,/g, ""));
    if (/\d[:/.]$|[\-*]$/.test(before) || /^[:\-*]|^[/.]\d/.test(after) || /^\d/.test(after)) continue; // 시각·날짜·계좌번호 조각
    if (dm && m.index >= flat.indexOf(dm[0]) && m.index < flat.indexOf(dm[0]) + dm[0].length) continue;
    const ctx = /누적|잔액|한도|잔고|포인트/.test(before);
    nums.push({ v, won: !!m[2] || /,/.test(m[1]), ctx, i: m.index, raw: m[0] });
  }
  const cand = nums.filter((n) => !n.ctx && n.won && n.v > 0);
  const pick = cand[0];
  if (!pick) return null;
  const bal = nums.find((n) => n.ctx);
  // 카드 끝번호: (1234) · 1234승인 · 1*2* · 삼성1337
  let account = "";
  const am =
    flat.match(/\((\d[\d*]{2,5})\)/) ||
    flat.match(/(?:카드|삼성|NH|BC)\s?(\d[\d*]{2,5})(?=\s?(?:승인|취소|\s|$))/) ||
    flat.match(/(\d\*\d\*)/);
  if (am) account = am[1];
  if (!isCard) {
    const acc = flat.match(/(\d{2,6}[-*][\d*-]{3,}\d)/);
    if (acc) account = acc[1];
  }
  // 가게 이름: 알려진 조각을 지우고 남은 말
  const strip = (s) =>
    s
      .replace(new RegExp(f.match, "g"), " ")
      .replace(/\(?\d[\d*]{2,5}\)?(?=\s?(승인|취소))/g, " ")
      .replace(/(누적|총누적|잔액|한도|잔고)\s*:?\s*[\d,]+\s*원?/g, " ")
      .replace(/\d{1,3}(?:,\d{3})+\s*원?|\d+\s*원/g, " ")
      .replace(/\(?(일시불|\d+\s*개월|할부\s*\d*\s*개월?)\)?/g, " ")
      .replace(/(\d{1,2})[/.월]\s?(\d{1,2})일?[\s,]*(\d{1,2}):(\d{2})/g, " ")
      .replace(/\d{2,6}[-*][\d*-]{3,}\d/g, " ")
      .replace(/\S*\*\S*님?/g, " ")
      .replace(/(승인취소|승인|취소|출금|입금|이체|체크|사용|결제|해외|국내|일시불|님|카드|\[|\]|<|>|\/|,)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const chunks = lines.map(strip).filter((x) => x && !/^\d+$/.test(x));
  let merchant = "";
  const rule = f.rule || {};
  if (rule.type === "line" && lines[rule.n] != null) merchant = strip(lines[rule.n]);
  else if (rule.type === "text") merchant = chunks.find((c) => c.includes(rule.text)) ? rule.text : "";
  if (!merchant) {
    // 한 줄짜리 문자는 시각 뒤에 오는 말, 여러 줄이면 시각 다음 줄
    if (dm) {
      const after = strip(flat.slice(flat.indexOf(dm[0]) + dm[0].length));
      if (after) merchant = after.split(" ").slice(0, 4).join(" ");
    }
    if (!merchant) merchant = chunks.sort((a, b) => b.length - a.length)[0] || "";
  }
  return {
    bank: f.name,
    kind,
    account,
    amount: pick.v,
    balance: bal ? bal.v : null,
    merchant: merchant.slice(0, 60),
    tx_at: `${year}-${smsP2(mo)}-${smsP2(dd)} ${smsP2(hh)}:${smsP2(mi)}`,
    fmt: f.id || "",
  };
}
// 가르치기: 문자에서 가게 이름 후보(조각)를 보여 주고, 고른 조각이 몇 번째 줄인지 기억해요
function smsTeachChunks(text, f) {
  const lines = smsNorm(text);
  const r = smsReadOne(lines, f) || {};
  const out = [];
  lines.forEach((l, n) => {
    for (const w of l.split(/\s+/))
      if (w && !/^[\d,:/.원*()-]+$/.test(w) && !new RegExp(f.match).test(w)) out.push({ n, w });
  });
  return { result: r, words: out, lines };
}
// @@end
export { SMS_PRESETS, parseByFormats, smsReadOne, smsTeachChunks, smsNorm };
