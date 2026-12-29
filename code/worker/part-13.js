// worker.js — 조각 13 (읽기용으로 편 사본. 원본: server/worker.js)
// 이 조각의 이름들: bootState, bootStep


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
