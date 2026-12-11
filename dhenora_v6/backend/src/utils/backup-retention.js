// Decide which nightly backup files are older than `keepDays` (names look like 2026-12-11.json).
function expiredBackups(names, now = new Date(), keepDays = 30) {
  const cutoff = new Date(now.getTime() - keepDays * 86400000).toISOString().slice(0, 10);
  return (names || []).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) && n.slice(0, 10) < cutoff);
}
module.exports = { expiredBackups };
