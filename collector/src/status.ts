// npm run status: what the database holds now.
import { config } from './config.ts';
import { openStore } from './store.ts';

const store = openStore(config.dbPath);
const now = new Date().toISOString();
const s = store.summary(now);
const rows = (sql: string) => store.db.prepare(sql).all() as Record<string, unknown>[];

console.log(`Database: ${config.dbPath}`);
console.log(`Open lots: ${s.open} (details read for ${s.withDetails})`);
console.log(`Closed: ${s.closed} · withdrawn: ${s.withdrawn}`);
console.log(`Bids seen: ${s.bidsTotal} (${s.bidsLastHour} in the last hour) · changes written down: ${s.changesTotal}`);
if (s.lastPull) console.log(`Last reading of the list: ${String(s.lastPull.at)} (${String(s.lastPull.total)} lots)`);

console.log('\nOpen lots by day of closing (Dubai):');
for (const r of rows(`SELECT substr(datetime(ends_at, '+4 hours'), 1, 10) AS day, count(*) AS n FROM lots WHERE status = 'open' GROUP BY day ORDER BY day`)) {
  console.log(`  ${String(r.day)}  ${String(r.n)}`);
}

console.log('\nMost common makes (lots with details):');
for (const r of rows(`SELECT make, count(*) AS n FROM lots WHERE status = 'open' AND make IS NOT NULL GROUP BY make ORDER BY n DESC LIMIT 12`)) {
  console.log(`  ${String(r.make).padEnd(16)} ${String(r.n)}`);
}

console.log('\nSpecs and flags (open lots):');
for (const r of rows(`SELECT coalesce(specs, 'not said') AS specs, count(*) AS n FROM lots WHERE status = 'open' GROUP BY specs ORDER BY n DESC`)) {
  console.log(`  ${String(r.specs).padEnd(16)} ${String(r.n)}`);
}
for (const r of rows(`SELECT value AS flag, count(*) AS n FROM lots, json_each(lots.flags) WHERE status = 'open' GROUP BY value ORDER BY n DESC`)) {
  console.log(`  ${String(r.flag).padEnd(16)} ${String(r.n)}`);
}
store.close();
