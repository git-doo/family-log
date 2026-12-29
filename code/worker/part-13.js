// worker.js — 조각 13 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: SCHEMA_DUMP, BOOT_CHUNK, bootState, bootStep



// ───────── 새 서버 데이터베이스 한 번에 준비하기 ─────────
// 예전 방식(차례로 44단계 고치기)은 처음 한 번에 쿼리가 190번 넘게 필요해서, 무료 플랜 한도(요청 1번에 50번)에 걸려요.
// 그래서 완성된 표 모양(SCHEMA_DUMP)을 30개씩 나눠, 관리자 등록 화면이 몇 번에 걸쳐 만들게 해요.
var SCHEMA_DUMP = [
  "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,\n      kind TEXT NOT NULL DEFAULT 'credit', sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')), split INTEGER NOT NULL DEFAULT 0, owner TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL DEFAULT (datetime('now')),\n      email TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS app_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, email TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', msg TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', page TEXT NOT NULL DEFAULT '',\n      ua TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS auth_invites (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', created_by TEXT NOT NULL DEFAULT '', expires_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, member_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'main', label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, last_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL,\n    sort INTEGER NOT NULL DEFAULT 0, UNIQUE (type, name))",
  "CREATE TABLE IF NOT EXISTS coupons (id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL DEFAULT 0,\n      memo TEXT NOT NULL DEFAULT '', expires TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', thumb TEXT NOT NULL DEFAULT '',\n      used INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS dev_seen (who TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (who, kind))",
  "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      cal TEXT NOT NULL DEFAULT 'solar', date TEXT NOT NULL, leap INTEGER NOT NULL DEFAULT 0, end_date TEXT NOT NULL DEFAULT '',\n      time TEXT NOT NULL DEFAULT '', end_time TEXT NOT NULL DEFAULT '', repeat_rule TEXT NOT NULL DEFAULT 'none',\n      members TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), photos TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS \"health_body\" (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (who, tst, kind))",
  "CREATE TABLE IF NOT EXISTS health_day (who TEXT NOT NULL, date TEXT NOT NULL, steps INTEGER, hr_avg INTEGER, hr_min INTEGER, hr_n INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS health_fix (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, steps INTEGER, PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS health_hr (who TEXT NOT NULL DEFAULT '', tst INTEGER NOT NULL, bpm REAL NOT NULL, PRIMARY KEY (who, tst))",
  "CREATE TABLE IF NOT EXISTS \"health_sleep\" (who TEXT NOT NULL DEFAULT '', end_tst INTEGER NOT NULL, start_tst INTEGER NOT NULL,\n    asleep_min INTEGER NOT NULL DEFAULT 0, stages TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (who, end_tst))",
  "CREATE TABLE IF NOT EXISTS \"health_steps\" (who TEXT NOT NULL DEFAULT '', start_tst INTEGER NOT NULL, end_tst INTEGER NOT NULL, count INTEGER NOT NULL,\n    PRIMARY KEY (who, start_tst, end_tst))",
  "CREATE TABLE IF NOT EXISTS holiday_cache (year INTEGER PRIMARY KEY, items TEXT NOT NULL, fetched_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS kakao_tokens (email TEXT PRIMARY KEY, access_token TEXT, access_exp INTEGER, refresh_token TEXT, refresh_exp INTEGER,\n  origin TEXT, sent_ym TEXT NOT NULL DEFAULT '', last_error TEXT NOT NULL DEFAULT '', updated_at INTEGER, kinds TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS kn_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, child_id TEXT NOT NULL DEFAULT '', child_name TEXT NOT NULL DEFAULT '',\n    member TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '',\n    class_name TEXT NOT NULL DEFAULT '', images TEXT NOT NULL DEFAULT '[]', video INTEGER NOT NULL DEFAULT 0, n_img INTEGER NOT NULL DEFAULT 0,\n    done INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), comments TEXT NOT NULL DEFAULT '', comments_at INTEGER NOT NULL DEFAULT 0, cm_new_at INTEGER NOT NULL DEFAULT 0, seen_at INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, date TEXT NOT NULL,\n      type TEXT NOT NULL CHECK (type IN ('income', 'expense')), method TEXT NOT NULL CHECK (method IN ('카드', '계좌이체', '현금')),\n      category TEXT NOT NULL DEFAULT '기타', account TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL CHECK (amount >= 0), created_at TEXT NOT NULL DEFAULT (datetime('now')), title TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', repeat_id TEXT, updated_at TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', appr_time TEXT, inst TEXT, inst_months INTEGER, points INTEGER, pay_date TEXT, src TEXT NOT NULL DEFAULT '', appr TEXT NOT NULL DEFAULT '', orig_amount INTEGER, canceled INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS ledger_repeat (id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',\n      amount INTEGER NOT NULL, method TEXT NOT NULL, account TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',\n      who TEXT NOT NULL DEFAULT '', day INTEGER NOT NULL, start_month TEXT NOT NULL, end_month TEXT NOT NULL DEFAULT '',\n      generated_until TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), scope TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS med_claims (id TEXT PRIMARY KEY, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL,\n      kind TEXT NOT NULL CHECK (kind IN ('image', 'video', 'thumb')), parent_id TEXT, r2_key TEXT NOT NULL UNIQUE,\n      name TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT 'application/octet-stream', size INTEGER NOT NULL DEFAULT 0,\n      taken_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '🙂',\n      color TEXT NOT NULL DEFAULT '#6b7280', email TEXT NOT NULL DEFAULT '', birth TEXT NOT NULL DEFAULT '',\n      sort INTEGER NOT NULL DEFAULT 50, created_at TEXT NOT NULL DEFAULT (datetime('now')), perm_ledger INTEGER NOT NULL DEFAULT 0, perm_route INTEGER NOT NULL DEFAULT 0, perm_edit INTEGER NOT NULL DEFAULT 0, perm_health INTEGER NOT NULL DEFAULT 0, dev_key TEXT NOT NULL DEFAULT '', perm_family INTEGER NOT NULL DEFAULT 0, perm_sub INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS pay_docs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',\n    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS plan_items (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, date TEXT NOT NULL,\n      start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, title TEXT NOT NULL, place TEXT NOT NULL DEFAULT '',\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')),\n      updated_at TEXT NOT NULL DEFAULT (datetime('now')), place_info TEXT NOT NULL DEFAULT '{}')",
  "CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, title TEXT NOT NULL, country TEXT NOT NULL DEFAULT '',\n      city TEXT NOT NULL DEFAULT '', start_date TEXT NOT NULL, end_date TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '',\n      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), start_hour INTEGER NOT NULL DEFAULT 9, end_hour INTEGER NOT NULL DEFAULT 18, lat REAL, lng REAL)",
  "CREATE TABLE IF NOT EXISTS rec_cache (who TEXT NOT NULL DEFAULT '', date TEXT NOT NULL, ver TEXT NOT NULL, sleep_start INTEGER, sleep_end INTEGER,\n      sleep_src TEXT NOT NULL DEFAULT '', work_in INTEGER, work_out INTEGER, PRIMARY KEY (who, date))",
  "CREATE TABLE IF NOT EXISTS rec_cfg (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS rec_days (date TEXT PRIMARY KEY, sleep_start INTEGER, sleep_end INTEGER,\n      work_in INTEGER, work_out INTEGER, off INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), leave_h INTEGER NOT NULL DEFAULT 0, leave_note TEXT NOT NULL DEFAULT '', extra_min INTEGER NOT NULL DEFAULT 0, work_clear INTEGER NOT NULL DEFAULT 0, work_min INTEGER, edge_skip INTEGER NOT NULL DEFAULT 0, to_min INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS rec_months (ym TEXT PRIMARY KEY, wage INTEGER, required_h REAL, max_h REAL, ot_h REAL, ot_pay INTEGER,\n    updated_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE TABLE IF NOT EXISTS rec_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, kind TEXT NOT NULL, who TEXT NOT NULL DEFAULT '',\n      UNIQUE (tst, kind))",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sms_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, bank TEXT NOT NULL,\n      kind TEXT NOT NULL, amount INTEGER NOT NULL, merchant TEXT NOT NULL DEFAULT '', account TEXT NOT NULL DEFAULT '',\n      balance INTEGER, tx_at TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (bank, account, tx_at, amount, kind))",
  "CREATE TABLE IF NOT EXISTS tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, tst INTEGER NOT NULL, day TEXT NOT NULL,\n      lat REAL NOT NULL, lng REAL NOT NULL, acc INTEGER, vel INTEGER, batt INTEGER, tid TEXT NOT NULL DEFAULT '',\n      trigger TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', UNIQUE (tst, tid))",
  "CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, dt TEXT NOT NULL, name TEXT NOT NULL, lat REAL, lng REAL,\n      memo TEXT NOT NULL DEFAULT '', links TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (datetime('now')), who TEXT NOT NULL DEFAULT '', region TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', place_ref TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS weekly (id TEXT PRIMARY KEY, member TEXT NOT NULL,\n      dow INTEGER NOT NULL CHECK (dow BETWEEN 0 AND 6), start_h INTEGER NOT NULL CHECK (start_h BETWEEN 0 AND 23),\n      end_h INTEGER NOT NULL CHECK (end_h BETWEEN 1 AND 24), title TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '📌',\n      memo TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',\n      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), start_min INTEGER NOT NULL DEFAULT -1, end_min INTEGER NOT NULL DEFAULT -1)",
  "CREATE INDEX IF NOT EXISTS auth_sessions_member ON auth_sessions(member_id)",
  "CREATE INDEX IF NOT EXISTS idx_activity_email ON activity (email, at)",
  "CREATE INDEX IF NOT EXISTS idx_app_errors_at ON app_errors (at)",
  "CREATE INDEX IF NOT EXISTS idx_events_date ON events(date)",
  "CREATE INDEX IF NOT EXISTS idx_health_sleep_who ON health_sleep (who, start_tst)",
  "CREATE INDEX IF NOT EXISTS idx_kn_date ON kn_items (date)",
  "CREATE INDEX IF NOT EXISTS idx_kn_pending ON kn_items (date) WHERE done < n_img",
  "CREATE INDEX IF NOT EXISTS idx_ledger_appr ON ledger (appr)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger(date)",
  "CREATE INDEX IF NOT EXISTS idx_ledger_repeat ON ledger(repeat_id)",
  "CREATE INDEX IF NOT EXISTS idx_media_parent ON media(parent_id)",
  "CREATE INDEX IF NOT EXISTS idx_media_trip ON media(trip_id)",
  "CREATE INDEX IF NOT EXISTS idx_pay_kind ON pay_docs (kind, key)",
  "CREATE INDEX IF NOT EXISTS idx_plan_items_plan ON plan_items (plan_id, date, start_min)",
  "CREATE INDEX IF NOT EXISTS idx_rec_signals ON rec_signals (tst)",
  "CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_inbox (status, tx_at)",
  "CREATE INDEX IF NOT EXISTS idx_tracks_day ON tracks (day, tst)",
  "CREATE INDEX IF NOT EXISTS idx_tracks_who ON tracks (who, tst)",
  "CREATE INDEX IF NOT EXISTS idx_trips_dt ON trips(dt)",
  "CREATE INDEX IF NOT EXISTS idx_weekly_member ON weekly (member, dow, start_h)",
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-0\', \'expense\', \'식비\', 1)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-1\', \'expense\', \'카페\', 2)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-2\', \'expense\', \'이자\', 3)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-3\', \'expense\', \'생활비\', 4)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-4\', \'expense\', \'보험\', 5)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-5\', \'expense\', \'교육\', 6)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-6\', \'expense\', \'공과금\', 7)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-7\', \'expense\', \'회비\', 8)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-8\', \'expense\', \'통신\', 9)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-9\', \'expense\', \'경조사\', 10)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-10\', \'expense\', \'주유\', 11)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-11\', \'expense\', \'문화\', 12)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-12\', \'expense\', \'여행\', 13)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-13\', \'expense\', \'쇼핑\', 14)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-14\', \'expense\', \'미용\', 15)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-15\', \'expense\', \'건강\', 16)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-16\', \'expense\', \'용돈\', 17)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-expense-17\', \'expense\', \'선물\', 18)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-0\', \'income\', \'월급\', 1)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-1\', \'income\', \'지원금\', 2)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-2\', \'income\', \'정산\', 3)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-3\', \'income\', \'용돈\', 4)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-4\', \'income\', \'보험\', 5)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-5\', \'income\', \'보너스\', 6)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-6\', \'income\', \'적금\', 7)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-7\', \'income\', \'학자금\', 8)',
  'INSERT OR IGNORE INTO "categories" ("id", "type", "name", "sort") VALUES (\'cat-income-8\', \'income\', \'강사료\', 9)',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'card_cycle_start\', \'14\')',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'_owner_member\', \'\')',
  'INSERT OR IGNORE INTO "settings" ("key", "value") VALUES (\'_pay_rates\', \'{"2026":{"hi_amt":611510,"hi2_amt":171210}}\')',
  "INSERT OR REPLACE INTO settings (key, value) VALUES ('_schema', '44')",
];
var BOOT_CHUNK = 30;
async function bootState(env) {
  if (!SCHEMA_DUMP.length) return { done: true };
  let v = await env.DB.prepare("SELECT value FROM settings WHERE key = '_schema'")
    .first("value")
    .catch(() => null);
  if (v) return { done: true };
  let b = await env.DB.prepare("SELECT value FROM settings WHERE key = '_boot'")
    .first("value")
    .catch(() => null);
  return { done: false, next: b == null ? -1 : Number(b), total: SCHEMA_DUMP.length };
}
async function bootStep(env) {
  let s = await bootState(env);
  if (s.done) return { done: true };
  if (s.next < 0) {
    // 예전 방식으로 만들다 멈춘 빈 데이터베이스: 기록이 하나도 없을 때만 표를 지우고 새로 만들어요
    let n = await env.DB.prepare("SELECT COUNT(*) AS n FROM members")
      .first("n")
      .catch(() => 0);
    if (n > 0) return { done: true, note: "기록이 있어서 그대로 둬요" };
    let tables = (
      await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
      ).all()
    ).results.map((r) => r.name);
    if (tables.length) {
      let part = tables.slice(0, 40);
      await env.DB.batch(part.map((t) => env.DB.prepare(`DROP TABLE IF EXISTS "${t.replace(/"/g, "")}"`)));
      return { done: false, next: 0, total: SCHEMA_DUMP.length, step: "clean", left: tables.length - part.length };
    }
    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"),
      env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_boot', '0')"),
    ]);
    return { done: false, next: 0, total: SCHEMA_DUMP.length };
  }
  let part = SCHEMA_DUMP.slice(s.next, s.next + BOOT_CHUNK),
    nx = s.next + part.length;
  await env.DB.batch([
    ...part.map((q) => env.DB.prepare(q)),
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('_boot', ?)").bind(String(nx)),
  ]);
  if (nx >= SCHEMA_DUMP.length) {
    await env.DB.prepare("DELETE FROM settings WHERE key = '_boot'").run();
    return { done: true };
  }
  return { done: false, next: nx, total: SCHEMA_DUMP.length };
}
