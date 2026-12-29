// worker.js — 조각 7 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: holidays, fetchHolidays, searchAll, listVisits, getVisit, withMedia, safeJson, saveVisit, deleteVisit, listLedger, ledgerInput, LEDGER_COLS, RULE_COLS, newRuleStmt, ledgerSrcSchema, cardExtraSchema, cardExtraStmt, cardSet, cardApply, bulkLedger, ledgerCatMap, createLedger, updateLedger, deleteLedger, materializeRepeats, saveMedia, uploadSingle, mpCreate, mpPart, mpComplete, getMedia, deleteMedia, K_D2R, K_BESSEL, K_WGS, K_SH, K_SEC, kToXYZ, kFromXYZ, K_M, Rx, Ry, Rz, kBesselToWgs, kWgsToBessel, K_TM, kMlen, kTmFwd, kTmInv, wgs84ToKatec, katecToWgs84, FUEL, BRAND, gasNear, cacheGet, cachePut, objJson, toWon, optDate, deleteOwned …


async function holidays(env, year) {
  if (!Number.isInteger(year) || year < 2e3 || year > 2100) return fail3("bad year");
  if (!env.HOLIDAY_API_KEY) return json3({ source: "none", items: [] });
  let row = await env.DB.prepare("SELECT items, fetched_at FROM holiday_cache WHERE year = ?").bind(year).first(),
    age = row ? Date.now() - Date.parse(row.fetched_at) : 1 / 0;
  if (row && age < HOLIDAY_TTL_MS)
    return json3({ source: "api", items: JSON.parse(row.items), fetched_at: row.fetched_at });
  try {
    let items = await fetchHolidays(env.HOLIDAY_API_KEY, year),
      fetchedAt = new Date().toISOString();
    return (
      await env.DB.prepare("INSERT OR REPLACE INTO holiday_cache (year, items, fetched_at) VALUES (?, ?, ?)")
        .bind(year, JSON.stringify(items), fetchedAt)
        .run(),
      json3({ source: "api", items, fetched_at: fetchedAt })
    );
  } catch (err) {
    let message = err && err.message ? err.message : String(err);
    return json3(
      row
        ? { source: "api", items: JSON.parse(row.items), fetched_at: row.fetched_at, stale: !0, error: message }
        : { source: "error", items: [], error: message },
    );
  }
}
async function fetchHolidays(rawKey, year) {
  let key = String(rawKey).trim();
  if (/%[0-9A-Fa-f]{2}/.test(key))
    try {
      key = decodeURIComponent(key);
    } catch {}
  let u = new URL("https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo");
  (u.searchParams.set("serviceKey", key),
    u.searchParams.set("solYear", String(year)),
    u.searchParams.set("numOfRows", "100"),
    u.searchParams.set("pageNo", "1"),
    u.searchParams.set("_type", "json"));
  let res = await fetch(u.toString(), { headers: { accept: "application/json" } }),
    text = await res.text(),
    data;
  try {
    data = JSON.parse(text);
  } catch {
    let m = text.match(/<returnAuthMsg>([^<]+)<\/returnAuthMsg>/) || text.match(/<errMsg>([^<]+)<\/errMsg>/);
    throw new Error(
      m ? "공휴일 API 오류: ".concat(m[1]) : "공휴일 API 응답을 읽을 수 없습니다 (HTTP ".concat(res.status, ")"),
    );
  }
  let header = data && data.response && data.response.header;
  if (header && header.resultCode !== "00")
    throw new Error("공휴일 API 오류: ".concat(header.resultMsg || header.resultCode));
  let body = data && data.response && data.response.body,
    items = body && body.items && body.items.item ? body.items.item : [];
  return (
    Array.isArray(items) || (items = [items]),
    items
      .filter((it) => it && it.isHoliday === "Y")
      .map((it) => {
        let s = String(it.locdate);
        return {
          date: "".concat(s.slice(0, 4), "-").concat(s.slice(4, 6), "-").concat(s.slice(6, 8)),
          name: String(it.dateName || "").trim(),
        };
      })
      .filter((it) => isDate(it.date))
  );
}
async function searchAll(env, q, user) {
  let word = String(q.get("q") || "")
    .trim()
    .slice(0, 50);
  if (!word) return json3({ q: "", visits: [], events: [], ledger: [] });
  let like = "%".concat(
      word.replace(/[\\%_]/g, (c) => "\\".concat(c)),
      "%",
    ),
    L = (cols) => cols.map((c) => "".concat(c, " LIKE ? ESCAPE '\\'")).join(" OR "),
    vCols = ["name", "memo", "region", "address"],
    eCols = ["title", "memo"],
    lCols = ["title", "memo", "category", "account"],
    [visits, events, ledger] = await Promise.all([
      env.DB.prepare(
        "SELECT id, dt, name, memo, region, address, scope FROM trips WHERE ".concat(
          L(vCols),
          " ORDER BY dt DESC LIMIT 200",
        ),
      )
        .bind(...vCols.map(() => like))
        .all(),
      env.DB.prepare("SELECT * FROM events WHERE ".concat(L(eCols), " ORDER BY date DESC LIMIT 200"))
        .bind(...eCols.map(() => like))
        .all(),
      user.perms.ledger
        ? env.DB.prepare(
            "SELECT * FROM ledger WHERE ".concat(L(lCols), " ORDER BY date DESC, created_at DESC LIMIT 200"),
          )
            .bind(...lCols.map(() => like))
            .all()
        : Promise.resolve({ results: [] }),
    ]);
  return json3({ q: word, visits: visits.results, events: events.results, ledger: ledger.results });
}
async function listVisits(env, from, to) {
  if (!isDate(from) || !isDate(to)) return fail3("from, to 날짜가 필요합니다.");
  let visits = (
    await env.DB.prepare("SELECT * FROM trips WHERE dt >= ? AND dt < ? ORDER BY dt").bind(from, dayAdd(to, 1)).all()
  ).results;
  if (!visits.length) return json3([]);
  let media = (
    await env.DB.prepare(
      "SELECT m.id, m.trip_id, m.kind, m.parent_id, m.name, m.size, m.taken_at FROM trips t\n       JOIN media m ON m.trip_id = t.id\n       WHERE t.dt >= ? AND t.dt < ? ORDER BY m.taken_at, m.created_at",
    )
      .bind(from, dayAdd(to, 1))
      .all()
  ).results;
  return json3(withMedia(visits, media));
}
async function getVisit(env, id) {
  let t = await env.DB.prepare("SELECT * FROM trips WHERE id = ?").bind(id).first();
  if (!t) return fail3("장소 기록을 찾을 수 없습니다.", 404);
  let media = (
    await env.DB.prepare(
      "SELECT id, trip_id, kind, parent_id, name, size, taken_at FROM media WHERE trip_id = ? ORDER BY taken_at, created_at",
    )
      .bind(id)
      .all()
  ).results;
  return json3(withMedia([t], media)[0]);
}
function withMedia(visits, media) {
  let thumbOf = {};
  for (let x of media) x.kind === "thumb" && (thumbOf[x.parent_id] = x.id);
  let byVisit = {};
  for (let x of media)
    x.kind !== "thumb" &&
      (byVisit[x.trip_id] ||= []).push({
        id: x.id,
        kind: x.kind,
        name: x.name,
        size: x.size,
        taken_at: x.taken_at,
        thumb: thumbOf[x.id] || (x.kind === "image" ? x.id : null),
      });
  return visits.map((t) => ({
    id: t.id,
    dt: t.dt,
    name: t.name,
    lat: t.lat,
    lng: t.lng,
    memo: t.memo,
    who: t.who || "",
    region: t.region || "",
    address: t.address || "",
    place_ref: t.place_ref || "",
    links: safeJson(t.links, []),
    media: byVisit[t.id] || [],
  }));
}
function safeJson(s, fallback) {
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}
async function saveVisit(req, env, id) {
  let b = await req.json();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.dt || "")) return fail3("날짜와 시간이 필요합니다.");
  let name = clip(b.name, 200).trim();
  if (!name) return fail3("장소 이름을 입력해 주세요.");
  let links = (Array.isArray(b.links) ? b.links : []).filter((l) => /^https?:\/\//i.test(l)).slice(0, 50),
    row = {
      dt: b.dt,
      name,
      lat: numOrNull(b.lat),
      lng: numOrNull(b.lng),
      memo: clip(b.memo, 5e3),
      who: whoValue(b.who),
      region: clip(b.region, 60).trim(),
      address: clip(b.address, 200).trim(),
      place_ref: clip(b.place_ref, 200),
      links: JSON.stringify(links),
      scope: b.scope === "company" ? "company" : "",
    },
    cols = Object.keys(row);
  if (id) {
    let res = await env.DB.prepare(
      "UPDATE trips SET ".concat(
        cols.map((c) => "".concat(c, " = ?")).join(", "),
        ", updated_at = datetime('now') WHERE id = ?",
      ),
    )
      .bind(...cols.map((c) => row[c]), id)
      .run();
    return !res.meta || !res.meta.changes ? fail3("장소 기록을 찾을 수 없습니다.", 404) : json3({ id });
  }
  let newId = validId(b.id) ? b.id : crypto.randomUUID();
  return (
    await env.DB.prepare(
      "INSERT INTO trips (id, ".concat(cols.join(", "), ") VALUES (?, ").concat(cols.map(() => "?").join(", "), ")"),
    )
      .bind(newId, ...cols.map((c) => row[c]))
      .run(),
    json3({ id: newId }, 201)
  );
}
async function deleteVisit(env, id) {
  let rows = (await env.DB.prepare("SELECT r2_key FROM media WHERE trip_id = ?").bind(id).all()).results;
  return (
    rows.length && (await env.MEDIA.delete(rows.map((r) => r.r2_key))),
    await env.DB.batch([
      env.DB.prepare("DELETE FROM media WHERE trip_id = ?").bind(id),
      env.DB.prepare("DELETE FROM trips WHERE id = ?").bind(id),
    ]),
    json3({ ok: !0 })
  );
}
async function listLedger(env, q) {
  let from = q.get("from"),
    to = q.get("to"),
    month = q.get("month") || "",
    select =
      "SELECT l.*, r.day AS repeat_day,\n      CASE WHEN r.id IS NOT NULL AND (r.end_month = '' OR r.end_month > substr(l.date, 1, 7)) THEN 1 ELSE 0 END AS repeat_on\n    FROM ledger l LEFT JOIN ledger_repeat r ON r.id = l.repeat_id",
    stmt;
  if (isDate(from) && isDate(to))
    (await materializeRepeats(env, to.slice(0, 7)),
      (stmt = env.DB.prepare(
        "".concat(select, " WHERE l.date BETWEEN ? AND ? ORDER BY l.date DESC, l.created_at DESC"),
      ).bind(from, to)));
  else if (isMonth(month))
    (await materializeRepeats(env, month),
      (stmt = env.DB.prepare("".concat(select, " WHERE l.date LIKE ? ORDER BY l.date DESC, l.created_at DESC")).bind(
        "".concat(month, "%"),
      )));
  else return fail3("from, to 날짜나 month가 필요합니다.");
  return json3((await stmt.all()).results);
}
function ledgerInput(b) {
  let amount = Math.round(Number(String(b.amount ?? "").replace(/,/g, ""))),
    method = b.method === "계좌이체" ? "카드" : b.method,
    row = {
      date: b.date,
      type: b.type,
      method,
      title: clip(b.title, 100).trim(),
      amount,
      account: clip(b.account, 40).trim(),
      category: clip(b.category, 30).trim() || "미분류",
      who: whoValue(b.who),
      scope: ["company", "personal"].includes(b.scope) ? b.scope : "",
    };
  return isDate(row.date)
    ? ["income", "expense"].includes(row.type)
      ? PAYMENT_METHODS.includes(row.method)
        ? !Number.isFinite(amount) || amount <= 0 || amount > 1e12
          ? { error: "금액을 입력해 주세요." }
          : row.account
            ? { row }
            : { error: "카드·계좌 이름을 골라 주세요." }
        : { error: "결제수단(카드/현금)을 선택해 주세요." }
      : { error: "지출/수입을 선택해 주세요." }
    : { error: "날짜가 올바르지 않습니다." };
}
var LEDGER_COLS = ["date", "type", "method", "title", "amount", "account", "category", "who", "scope"],
  RULE_COLS = ["type", "title", "amount", "method", "account", "category", "who", "scope"];
function newRuleStmt(env, ruleId, row) {
  let month = row.date.slice(0, 7);
  return env.DB.prepare(
    "INSERT INTO ledger_repeat (id, "
      .concat(RULE_COLS.join(", "), ", day, start_month, end_month, generated_until)\n     VALUES (?, ")
      .concat(RULE_COLS.map(() => "?").join(", "), ", ?, ?, '', ?)"),
  ).bind(ruleId, ...RULE_COLS.map((c) => row[c]), Number(row.date.slice(8)), month, month);
}
async function ledgerSrcSchema(env) {
  for (let sql of [
    "ALTER TABLE ledger ADD COLUMN src TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE ledger ADD COLUMN appr TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE ledger ADD COLUMN orig_amount INTEGER",
    "ALTER TABLE ledger ADD COLUMN canceled INTEGER NOT NULL DEFAULT 0",
  ])
    await env.DB.prepare(sql)
      .run()
      .catch(() => {});
  await env.DB.batch([
    env.DB.prepare("UPDATE ledger SET src = 'sms' WHERE src = '' AND id LIKE 'sms-%'"),
    env.DB.prepare("UPDATE ledger SET src = 'bank' WHERE src = '' AND id LIKE 'mg-%'"),
    env.DB.prepare("UPDATE ledger SET src = 'repeat' WHERE src = '' AND repeat_id IS NOT NULL"),
    env.DB.prepare(
      "UPDATE ledger SET src = 'sms' WHERE src = '' AND EXISTS (SELECT 1 FROM sms_inbox s WHERE s.status = 'saved' AND substr(s.tx_at, 1, 10) = ledger.date AND s.amount = ledger.amount)",
    ),
    env.DB.prepare("UPDATE ledger SET src = 'manual' WHERE src = ''"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ledger_appr ON ledger (appr)"),
  ]).catch((err) => console.error("ledgerSrc:", err && err.message));
} // 카드 내역 엑셀의 승인시각·일시불/할부·할부개월·사용포인트·결제일
async function cardExtraSchema(env) {
  for (let c of ["appr_time TEXT", "inst TEXT", "inst_months INTEGER", "points INTEGER", "pay_date TEXT"])
    await env.DB.prepare("ALTER TABLE ledger ADD COLUMN " + c)
      .run()
      .catch(() => {});
}
function cardExtraStmt(env, x) {
  let t = /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(x.appr_time || "")) ? String(x.appr_time) : null,
    inst = x.inst ? String(x.inst).slice(0, 10) : null,
    mo =
      Number.isFinite(Number(x.inst_months)) && x.inst_months !== "" && x.inst_months != null
        ? Math.max(0, Math.min(60, Math.round(Number(x.inst_months))))
        : null,
    pt =
      Number.isFinite(Number(x.points)) && x.points !== "" && x.points != null
        ? Math.max(0, Math.round(Number(x.points)))
        : null,
    pd = /^\d{4}-\d{2}-\d{2}$/.test(String(x.pay_date || "")) ? String(x.pay_date) : null;
  if (t == null && inst == null && mo == null && pt == null && pd == null) return null;
  return env.DB.prepare(
    "UPDATE ledger SET appr_time = COALESCE(?, appr_time), inst = COALESCE(?, inst), inst_months = COALESCE(?, inst_months), points = COALESCE(?, points), pay_date = COALESCE(?, pay_date) WHERE id = ?",
  ).bind(t, inst, mo, pt, pd, x.id);
}
// 가계부 입력 화면에서 고친 카드 승인 정보 (빈칸은 지워요)
async function cardSet(env, id, c) {
  let t = /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(c.appr_time || "")) ? String(c.appr_time) : null,
    ap = /^\d{4,12}$/.test(String(c.appr || "")) ? String(c.appr) : null,
    inst = c.inst === "할부" ? "할부" : c.inst === "일시불" ? "일시불" : null,
    mo = Number(c.inst_months) > 0 ? Math.min(60, Math.round(Number(c.inst_months))) : inst ? 0 : null,
    pt = Number(c.points) > 0 ? Math.round(Number(c.points)) : null,
    pd = /^\d{4}-\d{2}-\d{2}$/.test(String(c.pay_date || "")) ? String(c.pay_date) : null;
  await env.DB.prepare(
    "UPDATE ledger SET appr = ?, appr_time = ?, inst = ?, inst_months = ?, points = ?, pay_date = ? WHERE id = ?",
  )
    .bind(ap, t, inst, mo, pt, pd, id)
    .run();
}
async function cardApply(req, env) {
  let b = await req.json().catch(() => ({})),
    ups = Array.isArray(b.updates) ? b.updates : [],
    ins = Array.isArray(b.inserts) ? b.inserts : [];
  if (ups.length + ins.length === 0) return fail3("넣을 내역이 없어요.");
  if (ups.length + ins.length > 2e3) return fail3("한 번에 2000건까지예요.");
  let apprOk = (v) => /^\d{4,12}$/.test(String(v || "")),
    amt = (v) => (v == null || v === "" ? null : Math.round(Number(v))),
    stmts = [];
  for (let u of ups) {
    if (!validId(u.id) || !apprOk(u.appr)) return fail3("고칠 내역의 번호를 확인해 주세요.");
    let cancel = u.canceled ? 1 : 0,
      a = amt(u.amount),
      o = amt(u.orig_amount);
    if (a != null && (!Number.isFinite(a) || a < 0)) return fail3("금액을 확인해 주세요.");
    stmts.push(
      a == null
        ? env.DB.prepare("UPDATE ledger SET appr = ?, updated_at = datetime('now') WHERE id = ?").bind(u.appr, u.id)
        : env.DB.prepare(
            "UPDATE ledger SET appr = ?, amount = ?, orig_amount = ?, canceled = ?, updated_at = datetime('now') WHERE id = ?",
          ).bind(u.appr, a, o, cancel, u.id),
    );
  }
  let inserted = 0;
  for (let x of ins) {
    let cancel = x.canceled ? 1 : 0,
      { row, error } = ledgerInput({ ...x, amount: cancel ? x.orig_amount : x.amount });
    if (error)
      return fail3(
        ""
          .concat(x.date || "", " ")
          .concat(x.title || "", ": ")
          .concat(error),
      );
    if (!validId(x.id) || !apprOk(x.appr)) return fail3("새 내역의 번호를 확인해 주세요.");
    cancel && (row.amount = 0);
    let o = amt(x.orig_amount);
    (stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO ledger (id, "
          .concat(
            LEDGER_COLS.join(", "),
            ", memo, repeat_id, src, appr, orig_amount, canceled, updated_at)\n         VALUES (?, ",
          )
          .concat(LEDGER_COLS.map(() => "?").join(", "), ", ?, NULL, 'card', ?, ?, ?, datetime('now'))"),
      ).bind(x.id, ...LEDGER_COLS.map((c) => row[c]), clip(x.memo, 200), x.appr, o, cancel),
    ),
      inserted++);
  }
  let nMain = stmts.length;
  await cardExtraSchema(env);
  for (let x of [...ups, ...ins]) {
    let st = cardExtraStmt(env, x);
    st && stmts.push(st);
  }
  let added = 0;
  for (let i = 0; i < stmts.length; i += 50)
    (await env.DB.batch(stmts.slice(i, i + 50))).forEach((x, j) => {
      i + j >= ups.length && i + j < nMain && (added += (x && x.meta && x.meta.changes) || 0);
    });
  return json3({ updated: ups.length, inserted: added, skipped: inserted - added });
}
async function bulkLedger(req, env) {
  let b = await req.json().catch(() => ({})),
    list = Array.isArray(b.rows) ? b.rows : [];
  if (!list.length || list.length > 1e3) return fail3("1~1000건까지 넣을 수 있어요.");
  let rows = [];
  for (let x of list) {
    let { row, error } = ledgerInput(x);
    if (error)
      return fail3(
        ""
          .concat(x.date || "", " ")
          .concat(x.title || "", ": ")
          .concat(error),
      );
    if (!validId(x.id)) return fail3("번호가 올바르지 않아요.");
    rows.push({ id: x.id, row, memo: clip(x.memo, 200) });
  }
  let have = new Set();
  for (let i = 0; i < rows.length; i += 90) {
    let ids = rows.slice(i, i + 90).map((r) => r.id),
      found = (
        await env.DB.prepare("SELECT id FROM ledger WHERE id IN (".concat(ids.map(() => "?").join(","), ")"))
          .bind(...ids)
          .all()
      ).results;
    for (let f of found) have.add(f.id);
  }
  let fresh = rows.filter((r) => !have.has(r.id)),
    updated = 0;
  if (b.overwrite) {
    let ups = rows
      .filter((r) => have.has(r.id))
      .map((r) =>
        env.DB.prepare(
          "UPDATE ledger SET category = ?, updated_at = datetime('now') WHERE id = ? AND category <> ?",
        ).bind(r.row.category, r.id, r.row.category),
      );
    for (let i = 0; i < ups.length; i += 50) {
      let res = await env.DB.batch(ups.slice(i, i + 50));
      for (let x of res || []) updated += (x && x.meta && x.meta.changes) || 0;
    }
  }
  try {
    let known = new Set(
        (await env.DB.prepare("SELECT type, name FROM categories").all()).results.map((c) =>
          "".concat(c.type, "|").concat(c.name),
        ),
      ),
      add = [...new Set(rows.map((r) => "".concat(r.row.type, "|").concat(r.row.category)))].filter(
        (k) => !known.has(k) && !k.endsWith("|미분류"),
      );
    if (add.length) {
      let top = (await env.DB.prepare("SELECT COALESCE(MAX(sort), 0) AS m FROM categories").first("m")) || 0;
      await env.DB.batch(
        add.map((k, i) => {
          let [type, name] = k.split("|");
          return env.DB.prepare("INSERT OR IGNORE INTO categories (id, type, name, sort) VALUES (?, ?, ?, ?)").bind(
            "cat-".concat(crypto.randomUUID().slice(0, 12)),
            type,
            name,
            top + i + 1,
          );
        }),
      );
    }
  } catch (err) {
    console.error("categories:", err && err.message);
  }
  let stmts = fresh.map((r) =>
    env.DB.prepare(
      "INSERT OR IGNORE INTO ledger (id, "
        .concat(LEDGER_COLS.join(", "), ", memo, repeat_id, src, updated_at)\n       VALUES (?, ")
        .concat(LEDGER_COLS.map(() => "?").join(", "), ", ?, NULL, ?, datetime('now'))"),
    ).bind(
      r.id,
      ...LEDGER_COLS.map((c) => r.row[c]),
      r.memo,
      r.id.startsWith("sms-") ? "sms" : r.id.startsWith("mg-") ? "bank" : "manual",
    ),
  );
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return json3({ inserted: fresh.length, duplicate: have.size, updated, ids: fresh.map((r) => r.id) });
}
async function ledgerCatMap(env) {
  let rows = (
      await env.DB.prepare(
        "SELECT type, title, category, COUNT(*) AS n FROM ledger WHERE category <> '' AND category <> '미분류' GROUP BY type, title, category",
      ).all()
    ).results,
    norm = (t) =>
      String(t || "")
        .replace(/[\s\d()（）\[\]_\-.,·/]+/g, "")
        .replace(/[０-９]/g, "")
        .toLowerCase(),
    pick = (m) => {
      let out = {};
      for (let [k, cats] of m) out[k] = [...cats].sort((a, b) => b[1] - a[1])[0][0];
      return out;
    },
    exact = new Map(),
    key = new Map();
  for (let r of rows)
    for (let [m, k] of [
      [exact, "".concat(r.type, "|").concat(r.title)],
      [key, "".concat(r.type, "|").concat(norm(r.title))],
    ])
      if (!k.endsWith("|")) {
        let cur = m.get(k) || new Map();
        (cur.set(r.category, (cur.get(r.category) || 0) + r.n), m.set(k, cur));
      }
  let sc = (
      await env.DB.prepare(
        "SELECT title, SUM(CASE WHEN scope = 'company' THEN 1 ELSE 0 END) AS co, COUNT(*) AS n FROM ledger WHERE type = 'expense' AND scope IN ('company', 'personal') AND title <> '' GROUP BY title",
      ).all()
    ).results,
    sExact = {},
    sKey = {};
  for (let r of sc) {
    sExact[r.title] = [r.co, r.n];
    let k = norm(r.title);
    if (k) {
      let cur = sKey[k] || [0, 0];
      sKey[k] = [cur[0] + r.co, cur[1] + r.n];
    }
  }
  return json3({ exact: pick(exact), key: pick(key), scope: { exact: sExact, key: sKey } });
}
async function createLedger(req, env) {
  let b = await req.json(),
    { row, error } = ledgerInput(b);
  if (error) return fail3(error);
  let id = validId(b.id) ? b.id : crypto.randomUUID(),
    ruleId = b.repeat ? crypto.randomUUID() : null,
    src = b.src === "sms" ? "sms" : ruleId ? "repeat" : "manual",
    stmts = [];
  return (
    ruleId && stmts.push(newRuleStmt(env, ruleId, row)),
    stmts.push(
      env.DB.prepare(
        "INSERT INTO ledger (id, "
          .concat(LEDGER_COLS.join(", "), ", memo, repeat_id, src, updated_at)\n       VALUES (?, ")
          .concat(LEDGER_COLS.map(() => "?").join(", "), ", '', ?, ?, datetime('now'))"),
      ).bind(id, ...LEDGER_COLS.map((c) => row[c]), ruleId, src),
    ),
    await env.DB.batch(stmts),
    b.card && (await cardSet(env, id, b.card)),
    ruleId && (await materializeRepeats(env, thisMonthKST())),
    json3({ id, repeat_id: ruleId }, 201)
  );
}
async function updateLedger(req, env, id) {
  let b = await req.json(),
    old = await env.DB.prepare("SELECT * FROM ledger WHERE id = ?").bind(id).first();
  if (!old) return fail3("가계부 항목을 찾을 수 없습니다.", 404);
  let { row, error } = ledgerInput(b);
  if (error) return fail3(error);
  Number(old.canceled) > 0 && (row.amount = 0);
  let scope = (b.scope_repeat || b.scope) === "future" ? "future" : "one",
    month = old.date.slice(0, 7),
    repeatId = old.repeat_id || null,
    stmts = [];
  if (old.repeat_id && scope === "future") {
    let rule = await env.DB.prepare("SELECT * FROM ledger_repeat WHERE id = ?").bind(old.repeat_id).first();
    (stmts.push(
      env.DB.prepare("DELETE FROM ledger WHERE repeat_id = ? AND substr(date, 1, 7) > ?").bind(old.repeat_id, month),
    ),
      rule && b.repeat !== !1
        ? stmts.push(
            env.DB.prepare(
              "UPDATE ledger_repeat SET ".concat(
                RULE_COLS.map((c) => "".concat(c, " = ?")).join(", "),
                ", day = ?, generated_until = ?, end_month = '' WHERE id = ?",
              ),
            ).bind(...RULE_COLS.map((c) => row[c]), Number(row.date.slice(8)), month, old.repeat_id),
          )
        : rule &&
          stmts.push(env.DB.prepare("UPDATE ledger_repeat SET end_month = ? WHERE id = ?").bind(month, old.repeat_id)));
  } else !old.repeat_id && b.repeat && ((repeatId = crypto.randomUUID()), stmts.push(newRuleStmt(env, repeatId, row)));
  return (
    stmts.push(
      env.DB.prepare(
        "UPDATE ledger SET ".concat(
          LEDGER_COLS.map((c) => "".concat(c, " = ?")).join(", "),
          ", repeat_id = ?, updated_at = datetime('now') WHERE id = ?",
        ),
      ).bind(...LEDGER_COLS.map((c) => row[c]), repeatId, id),
    ),
    await env.DB.batch(stmts),
    b.card && (await cardSet(env, id, b.card)),
    repeatId && (await materializeRepeats(env, thisMonthKST())),
    json3({ id, repeat_id: repeatId })
  );
}
async function deleteLedger(env, id, scope) {
  let old = await env.DB.prepare("SELECT id, date, repeat_id FROM ledger WHERE id = ?").bind(id).first();
  if (!old) return json3({ ok: !0 });
  if (old.repeat_id && scope === "future") {
    let month = old.date.slice(0, 7),
      rule = await env.DB.prepare("SELECT start_month FROM ledger_repeat WHERE id = ?").bind(old.repeat_id).first(),
      stmts = [
        env.DB.prepare("DELETE FROM ledger WHERE repeat_id = ? AND substr(date, 1, 7) >= ?").bind(old.repeat_id, month),
      ];
    return (
      rule && rule.start_month < month
        ? stmts.push(
            env.DB.prepare("UPDATE ledger_repeat SET end_month = ? WHERE id = ?").bind(
              addMonths(month, -1),
              old.repeat_id,
            ),
          )
        : stmts.push(env.DB.prepare("DELETE FROM ledger_repeat WHERE id = ?").bind(old.repeat_id)),
      await env.DB.batch(stmts),
      json3({ ok: !0 })
    );
  }
  return (await env.DB.prepare("DELETE FROM ledger WHERE id = ?").bind(id).run(), json3({ ok: !0 }));
}
async function materializeRepeats(env, upto) {
  if (!isMonth(upto)) return;
  let cap = addMonths(thisMonthKST(), REPEAT_AHEAD_MONTHS),
    target = upto > cap ? cap : upto,
    rules = (
      await env.DB.prepare(
        "SELECT * FROM ledger_repeat WHERE generated_until < ? AND (end_month = '' OR generated_until < end_month)",
      )
        .bind(target)
        .all()
    ).results;
  if (!rules.length) return;
  let stmts = [];
  for (let rule of rules) {
    let until = rule.end_month && rule.end_month < target ? rule.end_month : target,
      month = addMonths(rule.generated_until, 1),
      guard = 0;
    for (; month <= until && guard++ < 240;) {
      let day = Math.min(Number(rule.day) || 1, lastDay(month)),
        date = "".concat(month, "-").concat(pad23(day));
      (stmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO ledger (id, date, type, method, title, amount, account, category, who, scope, memo, repeat_id, updated_at)\n           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, datetime('now'))",
        ).bind(
          "".concat(rule.id, "-").concat(month),
          date,
          rule.type,
          rule.method,
          rule.title,
          rule.amount,
          rule.account,
          rule.category,
          rule.who,
          rule.scope || "",
          rule.id,
        ),
      ),
        (month = addMonths(month, 1)));
    }
    stmts.push(
      env.DB.prepare("UPDATE ledger_repeat SET generated_until = ? WHERE id = ? AND generated_until < ?").bind(
        until,
        rule.id,
        until,
      ),
    );
  }
  await env.DB.batch(stmts);
}
function saveMedia(env, m) {
  return env.DB.prepare(
    "INSERT INTO media (id, trip_id, kind, parent_id, r2_key, name, mime, size, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      m.id,
      m.tripId,
      m.kind,
      m.parentId || null,
      mediaKey(m.id),
      clip(m.name, 200),
      String(m.mime || "application/octet-stream"),
      Number(m.size) || 0,
      String(m.takenAt || ""),
    )
    .run();
}
async function uploadSingle(req, env, url) {
  let q = url.searchParams,
    id = q.get("id"),
    kind = q.get("kind"),
    tripId = q.get("trip_id");
  if (!validId(id) || !MEDIA_KINDS.includes(kind) || !validId(tripId)) return fail3("bad params");
  let size = Number(req.headers.get("content-length") || 0);
  if (!size) return fail3("empty body");
  if (size > MAX_SINGLE) return fail3("use multipart for large files", 413);
  let mime = req.headers.get("content-type") || "application/octet-stream";
  return (
    await env.MEDIA.put(mediaKey(id), req.body, { httpMetadata: { contentType: mime } }),
    await saveMedia(env, {
      id,
      tripId,
      kind,
      parentId: q.get("parent_id"),
      name: q.get("name"),
      mime,
      size,
      takenAt: q.get("taken_at"),
    }),
    json3({ id }, 201)
  );
}
async function mpCreate(req, env) {
  let b = await req.json();
  if (!validId(b.id) || !validId(b.trip_id) || !MEDIA_KINDS.includes(b.kind)) return fail3("bad params");
  let up = await env.MEDIA.createMultipartUpload(mediaKey(b.id), {
    httpMetadata: { contentType: b.mime || "application/octet-stream" },
  });
  return json3({ uploadId: up.uploadId });
}
async function mpPart(req, env, url) {
  let id = url.searchParams.get("id"),
    uploadId = url.searchParams.get("uploadId"),
    partNumber = Number(url.searchParams.get("partNumber"));
  if (!validId(id) || !uploadId || !(partNumber >= 1)) return fail3("bad params");
  let part = await env.MEDIA.resumeMultipartUpload(mediaKey(id), uploadId).uploadPart(
    partNumber,
    await req.arrayBuffer(),
  );
  return json3({ partNumber, etag: part.etag });
}
async function mpComplete(req, env) {
  let b = await req.json();
  return !validId(b.id) || !validId(b.trip_id) || !b.uploadId || !Array.isArray(b.parts)
    ? fail3("bad params")
    : MEDIA_KINDS.includes(b.kind)
      ? (await env.MEDIA.resumeMultipartUpload(mediaKey(b.id), b.uploadId).complete(b.parts),
        await saveMedia(env, {
          id: b.id,
          tripId: b.trip_id,
          kind: b.kind,
          parentId: b.parent_id,
          name: b.name,
          mime: b.mime,
          size: b.size,
          takenAt: b.taken_at,
        }),
        json3({ id: b.id }, 201))
      : fail3("bad kind");
}
async function getMedia(req, env, id) {
  let row = await env.DB.prepare("SELECT r2_key FROM media WHERE id = ?").bind(id).first();
  if (!row) return fail3("not found", 404);
  let obj = await env.MEDIA.get(row.r2_key, { range: req.headers });
  if (!obj) return fail3("not found", 404);
  let headers = new Headers();
  (obj.writeHttpMetadata(headers),
    headers.set("etag", obj.httpEtag),
    headers.set("accept-ranges", "bytes"),
    headers.set("cache-control", "private, max-age=86400"));
  let status = 200;
  if (obj.range && req.headers.get("range")) {
    status = 206;
    let start = obj.range.offset ?? 0,
      len = obj.range.length ?? obj.size - start;
    (headers.set(
      "content-range",
      "bytes "
        .concat(start, "-")
        .concat(start + len - 1, "/")
        .concat(obj.size),
    ),
      headers.set("content-length", String(len)));
  }
  return new Response(obj.body, { status, headers });
}
async function deleteMedia(env, id) {
  let rows = (await env.DB.prepare("SELECT r2_key FROM media WHERE id = ? OR parent_id = ?").bind(id, id).all())
    .results;
  return rows.length
    ? (await env.MEDIA.delete(rows.map((r) => r.r2_key)),
      await env.DB.prepare("DELETE FROM media WHERE id = ? OR parent_id = ?").bind(id, id).run(),
      json3({ ok: !0 }))
    : fail3("not found", 404);
}
var K_D2R = Math.PI / 180,
  K_BESSEL = { a: 6377397155e-3, f: 1 / 299.1528128 },
  K_WGS = { a: 6378137, f: 1 / 298.257223563 },
  K_SH = { dx: -115.8, dy: 474.99, dz: 674.11, rx: 1.16, ry: -2.31, rz: -1.63, s: 6.43 },
  K_SEC = K_D2R / 3600;
function kToXYZ(lat, lng, e) {
  let es = 2 * e.f - e.f * e.f,
    p = lat * K_D2R,
    l = lng * K_D2R,
    N = e.a / Math.sqrt(1 - es * Math.sin(p) ** 2);
  return [N * Math.cos(p) * Math.cos(l), N * Math.cos(p) * Math.sin(l), N * (1 - es) * Math.sin(p)];
}
function kFromXYZ([x, y, z], e) {
  let es = 2 * e.f - e.f * e.f,
    lng = Math.atan2(y, x),
    p = Math.hypot(x, y),
    lat = Math.atan2(z, p * (1 - es));
  for (let i = 0; i < 8; i++) {
    let N = e.a / Math.sqrt(1 - es * Math.sin(lat) ** 2);
    lat = Math.atan2(z + es * N * Math.sin(lat), p);
  }
  return [lat / K_D2R, lng / K_D2R];
}
var K_M = 1 + K_SH.s * 1e-6,
  Rx = K_SH.rx * K_SEC,
  Ry = K_SH.ry * K_SEC,
  Rz = K_SH.rz * K_SEC;
function kBesselToWgs([x, y, z]) {
  return [
    K_SH.dx + K_M * (x - Rz * y + Ry * z),
    K_SH.dy + K_M * (Rz * x + y - Rx * z),
    K_SH.dz + K_M * (-Ry * x + Rx * y + z),
  ];
}
function kWgsToBessel([x, y, z]) {
  let xt = (x - K_SH.dx) / K_M,
    yt = (y - K_SH.dy) / K_M,
    zt = (z - K_SH.dz) / K_M;
  return [xt + Rz * yt - Ry * zt, -Rz * xt + yt + Rx * zt, Ry * xt - Rx * yt + zt];
}
var K_TM = { lat0: 38, lon0: 128, k0: 0.9999, x0: 4e5, y0: 6e5 };
function kMlen(phi, e) {
  let es = 2 * e.f - e.f * e.f,
    e4 = es * es,
    e6 = e4 * es;
  return (
    e.a *
    ((1 - es / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
      ((3 * es) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
      ((35 * e6) / 3072) * Math.sin(6 * phi))
  );
}
function kTmFwd(lat, lng, e = K_BESSEL) {
  let es = 2 * e.f - e.f * e.f,
    eps = es / (1 - es),
    p = lat * K_D2R,
    l = (lng - K_TM.lon0) * K_D2R,
    N = e.a / Math.sqrt(1 - es * Math.sin(p) ** 2),
    T = Math.tan(p) ** 2,
    C = eps * Math.cos(p) ** 2,
    A = l * Math.cos(p),
    Mp = kMlen(p, e),
    M0 = kMlen(K_TM.lat0 * K_D2R, e),
    x = K_TM.k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * eps) * A ** 5) / 120),
    y =
      K_TM.k0 *
      (Mp -
        M0 +
        N *
          Math.tan(p) *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * eps) * A ** 6) / 720));
  return [x + K_TM.x0, y + K_TM.y0];
}
function kTmInv(X, Y, e = K_BESSEL) {
  let es = 2 * e.f - e.f * e.f,
    eps = es / (1 - es),
    mu =
      (kMlen(K_TM.lat0 * K_D2R, e) + (Y - K_TM.y0) / K_TM.k0) /
      (e.a * (1 - es / 4 - (3 * es * es) / 64 - (5 * es ** 3) / 256)),
    e1 = (1 - Math.sqrt(1 - es)) / (1 + Math.sqrt(1 - es)),
    p1 =
      mu +
      ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
      ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
      ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
      ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu),
    N1 = e.a / Math.sqrt(1 - es * Math.sin(p1) ** 2),
    T1 = Math.tan(p1) ** 2,
    C1 = eps * Math.cos(p1) ** 2,
    R1 = (e.a * (1 - es)) / (1 - es * Math.sin(p1) ** 2) ** 1.5,
    Dd = (X - K_TM.x0) / (N1 * K_TM.k0),
    lat =
      p1 -
      ((N1 * Math.tan(p1)) / R1) *
        ((Dd * Dd) / 2 -
          ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * eps) * Dd ** 4) / 24 +
          ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * eps - 3 * C1 * C1) * Dd ** 6) / 720),
    lng =
      (Dd -
        ((1 + 2 * T1 + C1) * Dd ** 3) / 6 +
        ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * eps + 24 * T1 * T1) * Dd ** 5) / 120) /
      Math.cos(p1);
  return [lat / K_D2R, K_TM.lon0 + lng / K_D2R];
}
function wgs84ToKatec(lat, lng) {
  let [bl, bg] = kFromXYZ(kWgsToBessel(kToXYZ(lat, lng, K_WGS)), K_BESSEL);
  return kTmFwd(bl, bg);
}
function katecToWgs84(x, y) {
  let [bl, bg] = kTmInv(x, y);
  return kFromXYZ(kBesselToWgs(kToXYZ(bl, bg, K_BESSEL)), K_WGS);
}
var FUEL = { gasoline: "B027", diesel: "D047", premium: "B034", kerosene: "C004", lpg: "K015" },
  BRAND = {
    SKE: "SK에너지",
    GSC: "GS칼텍스",
    HDO: "HD현대오일뱅크",
    SOL: "S-OIL",
    RTE: "자영알뜰",
    RTX: "고속도로알뜰",
    NHO: "농협알뜰",
    ETC: "자가상표",
    E1G: "E1",
    SKG: "SK가스",
  };
async function gasNear(env, url) {
  let q = url.searchParams,
    lat = Number(q.get("lat")),
    lng = Number(q.get("lng")),
    radius = Math.max(500, Math.min(5e3, Math.round(Number(q.get("radius")) || 3e3))),
    fuel = String(q.get("fuel") || "gasoline");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail3("위치를 확인해 주세요.");
  let ck = "gas/"
      .concat(fuel, "/")
      .concat(lat.toFixed(3), "/")
      .concat(lng.toFixed(3), "/")
      .concat(Math.round(radius / 500) * 500),
    hit = await cacheGet(ck);
  if (hit) return json3(hit);
  let out;
  if (fuel === "hydrogen") {
    if (!env.KAKAO_REST_KEY)
      return fail3("카카오 키가 아직 없어요. ⚙ → 🧭 처음 설정 도우미에서 카카오 REST API 키를 넣어 주세요.", 409);
    let docs = await kakaoDocs(env, "keyword.json", {
      query: "수소충전소",
      x: lng,
      y: lat,
      radius: Math.min(2e4, radius * 2),
      sort: "distance",
      size: 15,
    });
    out = {
      fuel,
      radius: Math.min(2e4, radius * 2),
      items: docs
        .slice(0, 15)
        .map((d) => ({
          id: d.id,
          name: d.place_name,
          brand: "",
          price: null,
          dist: Number(d.distance) || null,
          lat: Number(d.y),
          lng: Number(d.x),
          addr: d.road_address_name || d.address_name,
        })),
    };
  } else {
    let prod = FUEL[fuel];
    if (!prod) return fail3("유종을 확인해 주세요.");
    let key = String(env.OPINET_KEY || "").trim();
    if (!key)
      return json3({ fuel, items: [], error: "오피넷 키(OPINET_KEY)가 아직 없어요. 설정 방법을 확인해 주세요." });
    if (!(await quotaTake(env, "opinet", 1))) return json3({ fuel, items: [], error: quotaMsg("opinet") });
    let [x, y] = wgs84ToKatec(lat, lng),
      qs = new URLSearchParams({
        certkey: key,
        code: key,
        out: "json",
        x: x.toFixed(1),
        y: y.toFixed(1),
        radius: String(radius),
        prodcd: prod,
        sort: "1",
      }),
      r = await fetch("https://www.opinet.co.kr/api/aroundAll.do?".concat(qs)),
      text = await r.text(),
      j = null;
    try {
      j = JSON.parse(text);
    } catch {
      return json3({
        fuel,
        items: [],
        error: "오피넷 응답을 읽지 못했어요 (HTTP ".concat(r.status, "): ").concat(text.slice(0, 120)),
      });
    }
    let list = (j && j.RESULT && j.RESULT.OIL) || [];
    out = {
      fuel,
      radius,
      items: list
        .filter((o) => Number(o.PRICE) > 0)
        .sort((a, b) => Number(a.PRICE) - Number(b.PRICE) || Number(a.DISTANCE) - Number(b.DISTANCE))
        .slice(0, 150)
        .map((o) => {
          let [la, ln] = katecToWgs84(Number(o.GIS_X_COOR), Number(o.GIS_Y_COOR)),
            b = o.POLL_DIV_CD || o.POLL_DIV_CO || "",
            check = Math.round(Math.abs(distanceM({ lat, lng }, { lat: la, lng: ln }) - (Number(o.DISTANCE) || 0)));
          return {
            id: o.UNI_ID,
            name: o.OS_NM,
            brand: BRAND[b] || b,
            price: Number(o.PRICE),
            dist: Math.round(Number(o.DISTANCE) || 0),
            lat: Math.round(la * 1e6) / 1e6,
            lng: Math.round(ln * 1e6) / 1e6,
            check,
          };
        }),
    };
  }
  return (await cachePut(ck, out, 600), json3(out));
}
async function cacheGet(key) {
  try {
    let c = typeof caches < "u" ? caches.default : null;
    if (!c) return null;
    let r = await c.match(new Request("https://cache.life-log/".concat(key)));
    return r ? await r.json() : null;
  } catch {
    return null;
  }
}
async function cachePut(key, data, sec) {
  try {
    let c = typeof caches < "u" ? caches.default : null;
    c &&
      (await c.put(
        new Request("https://cache.life-log/".concat(key)),
        new Response(JSON.stringify(data), {
          headers: { "content-type": "application/json", "cache-control": "max-age=".concat(sec) },
        }),
      ));
  } catch {}
}
var objJson = (s) => {
    let o = safeJson(s || "{}", {});
    return o && typeof o == "object" ? o : {};
  },
  toWon = (v) => {
    let n = Math.round(Number(String(v ?? "").replace(/[^\d.-]/g, "")) || 0);
    return Math.max(-1e10, Math.min(1e10, n));
  },
  optDate = (v) => (isDate(v) ? v : "");
async function deleteOwned(env, table, id) {
  let media = (await env.DB.prepare("SELECT r2_key FROM media WHERE trip_id = ?").bind(id).all()).results;
  return (
    media.length && (await env.MEDIA.delete(media.map((x) => x.r2_key))),
    await env.DB.batch([
      env.DB.prepare("DELETE FROM media WHERE trip_id = ?").bind(id),
      env.DB.prepare("DELETE FROM ".concat(table, " WHERE id = ?")).bind(id),
    ]),
    json3({ ok: !0 })
  );
}
async function pruneMedia(env, ownerId, keep) {
  let gone = (
    await env.DB.prepare("SELECT id, parent_id, r2_key FROM media WHERE trip_id = ?").bind(ownerId).all()
  ).results.filter((x) => !keep.has(x.id) && !keep.has(x.parent_id || ""));
  gone.length &&
    (await env.MEDIA.delete(gone.map((x) => x.r2_key)),
    await env.DB.batch(gone.map((x) => env.DB.prepare("DELETE FROM media WHERE id = ?").bind(x.id))));
}
var scrapReady = !1;
async function scrapTable(env) {
  if (scrapReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS scraps (id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, site TEXT, title TEXT, author TEXT, image TEXT, summary TEXT, tags TEXT, note TEXT, context TEXT, sender TEXT, shared_at TEXT, source TEXT, status TEXT, created_by TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))",
  ).run();
  scrapReady = !0;
}
var scrapSite = (u) => {
  let h = "";
  try {
    h = new URL(u).hostname.replace(/^www\.|^m\./, "");
  } catch {}
  return /youtube\.com|youtu\.be/.test(h)
    ? "youtube"
    : /instagram\.com/.test(h)
      ? "instagram"
      : /facebook\.com|fb\.watch|fb\.me/.test(h)
        ? "facebook"
        : /naver\.(com|me)/.test(h)
          ? "naver"
          : /tiktok\.com/.test(h)
            ? "tiktok"
            : /threads\.(net|com)/.test(h)
              ? "threads"
              : h || "web";
};
var scrapCleanUrl = (u) => {
  try {
    let x = new URL(String(u).trim());
    if (!/^https?:$/.test(x.protocol)) return "";
    for (let k of [...x.searchParams.keys()])
      /^(utm_|fbclid|igsh|igshid|si$|feature$|ref$|mibextid)/.test(k) && x.searchParams.delete(k);
    x.hash = "";
    return x.toString().slice(0, 1e3);
  } catch {
    return "";
  }
};
var htmlDecode = (s) =>
  String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
async function scrapFetchText(url, ua, max = 7e5) {
  let res = await fetch(url, {
    headers: {
      "user-agent": ua,
      "accept-language": "ko-KR,ko;q=0.9,en;q=0.6",
      accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
    cf: { cacheTtl: 3600 },
  });
  if (!res.ok || !res.body) return { status: res.status, text: "", url: res.url };
  let reader = res.body.getReader(),
    dec = new TextDecoder(),
    out = "";
  for (; out.length < max;) {
    let { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: !0 });
  }
  try {
    reader.cancel();
  } catch {}
  return { status: res.status, text: out, url: res.url };
}
function scrapMeta(html) {
  let head = html.slice(0, 25e4),
    meta = (k) => {
      let re = new RegExp("<meta[^>]+(?:property|name)=[\"']" + k.replace(/[.:]/g, "\\$&") + "[\"'][^>]*>", "i"),
        m = head.match(re);
      if (!m) return "";
      let c = m[0].match(/content=["']([^"']*)["']/i);
      return c ? htmlDecode(c[1]).trim() : "";
    },
    t = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    title: meta("og:title") || meta("twitter:title") || (t ? htmlDecode(t[1]).trim() : ""),
    desc: meta("og:description") || meta("twitter:description") || meta("description"),
    image: meta("og:image") || meta("twitter:image"),
    site: meta("og:site_name"),
    author: meta("author") || meta("article:author"),
  };
}
function scrapBody(html) {
  let b = html.replace(
    /<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>|<header[\s\S]*?<\/header>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi,
    " ",
  );
  let art =
    b.match(/<article[\s\S]*?<\/article>/i) ||
    b.match(
      /<div[^>]+(?:se-main-container|post-view|entry-content|article-body|newsct_article|tt_article_useless_p_margin)[\s\S]{0,60000}/i,
    );
  return htmlDecode((art ? art[0] : b).replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, 5e3);
}