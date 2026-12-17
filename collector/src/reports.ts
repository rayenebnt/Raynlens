// npm run reports: reads the inspection reports of the open lots that have one not read yet (report.ts), and nothing
// else: the list and the lot pages stay as the store holds them. `npm start` reads them too, when no lot page is due.
//
//   npm run reports              every report not read yet
//   npm run reports -- --max=50  at most 50
import { parseArgs } from 'node:util';
import { config } from './config.ts';
import { createEngine, log } from './engine.ts';
import { openStore } from './store.ts';

const { values: args } = parseArgs({ options: { max: { type: 'string' } } });
const max = args.max ? Number(args.max) : Number.POSITIVE_INFINITY;

const store = openStore(config.dbPath);
try {
  const engine = createEngine(store);
  log(`reports: reading ${Number.isFinite(max) ? `at most ${max}` : 'every'} reports not read yet`);
  const n = await engine.readReports(max);
  const counts = store.db.prepare('SELECT status, count(*) AS n FROM reports GROUP BY status').all() as { status: string; n: number }[];
  log(`reports: ${n} read now · kept: ${counts.map((c) => `${c.n} ${c.status}`).join(', ') || 'none'}`);
} finally {
  store.close();
}
