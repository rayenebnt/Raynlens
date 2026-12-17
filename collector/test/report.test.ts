import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCells } from '../src/report.ts';
import type { Cell } from '../src/report.ts';
import { openStore } from '../src/store.ts';

// A certificate as its cells: two pages of condition table, then a registration test that must not be kept.
const CERTIFICATE: Cell[] = [
  [1, 200, 800, 'Vehicle Test Certificate'],
  [1, 30, 760, 'Transaction Date'],
  [1, 130, 760, '11-Dec-2026 10:22'],
  [1, 30, 720, 'Items'],
  [1, 300, 720, 'Remarks'],
  [1, 20, 700, '0 1 Body'],
  [1, 20, 680, '01.A Paint'],
  [1, 290, 680, 'PORTION FADED'],
  [1, 20, 660, '04.A Gear Box Visual'],
  [1, 280, 660, 'PARTS REFITTED GETTING'],
  // The rest of the item's name ("Condition") and of the remark, on the next line.
  [1, 20, 650, 'Condition'],
  [1, 300, 650, 'RUSTY'],
  [1, 280, 30, '1 of 2'],
  // Page 2 repeats the table's header.
  [2, 30, 800, 'Condition'],
  [2, 300, 800, 'Remarks'],
  [2, 20, 780, '05 Tires and Rims Condition'],
  [2, 20, 760, '05.A Front Tyre'],
  [2, 300, 760, 'BOTH SIDE 2019'],
  [2, 20, 740, '05.B Rear Tyre'],
  [2, 100, 100, 'You can verify this certificate online'],
  [3, 200, 800, 'Registration Test'],
  [3, 30, 760, 'Chassis No'],
  [3, 130, 760, 'TESTCHASSIS000001'],
  [3, 30, 740, 'Inspector'],
  [3, 130, 740, 'Somebody'],
];

test('the condition table of a certificate, item by item', () => {
  const read = readCells(CERTIFICATE);
  assert.ok(read);
  assert.deepEqual(read.report, {
    inspectedAt: '2026-12-11',
    items: [
      { code: '01.A', section: 'Body', item: 'Paint', remark: 'PORTION FADED' },
      { code: '04.A', section: 'Body', item: 'Gear Box Visual Condition', remark: 'PARTS REFITTED GETTING RUSTY' },
      { code: '05.A', section: 'Tires and Rims Condition', item: 'Front Tyre', remark: 'BOTH SIDE 2019' },
      { code: '05.B', section: 'Tires and Rims Condition', item: 'Rear Tyre', remark: '' },
    ],
  });
});

test('a remark on several lines goes with its item: each line with the item it is closest to', () => {
  const cells: Cell[] = [
    [1, 200, 800, 'Vehicle Test Certificate'],
    [1, 16, 400, '01 Body'],
    [1, 20, 376, '01.A Fenders'],
    [1, 267, 376, 'FRONT REFITTED'],
    // The Paint remark runs on two lines, one above and one below the item's line.
    [1, 136, 358, 'BODY PORTION REPAINTED, DENTS, PORTION FADED,'],
    [1, 20, 352, '01.B Paint'],
    [1, 268, 346, 'PORTION RUSTY'],
    [1, 20, 328, '01.C Rusty'],
    [1, 203, 328, 'UNDER BODY PARTS GETTING RUSTY'],
  ];
  assert.deepEqual(
    readCells(cells)?.report.items.map((i) => [i.item, i.remark]),
    [
      ['Fenders', 'FRONT REFITTED'],
      ['Paint', 'BODY PORTION REPAINTED, DENTS, PORTION FADED, PORTION RUSTY'],
      ['Rusty', 'UNDER BODY PARTS GETTING RUSTY'],
    ],
  );
});

test('only the table is kept, and reading it again gives the same report', () => {
  const read = readCells(CERTIFICATE);
  assert.ok(read);
  const kept = read.table.map((c) => c[3]);
  // Nothing after the table: no registration test, no chassis number, no name; no page numbers either.
  for (const gone of ['Registration Test', 'Chassis No', 'TESTCHASSIS000001', 'Somebody', '1 of 2', 'You can verify this certificate online']) {
    assert.ok(!kept.includes(gone), gone);
  }
  assert.deepEqual(readCells(read.table)?.report, read.report);
});

test('not a certificate the reader knows, or one without a table', () => {
  assert.equal(readCells([[1, 200, 800, 'Inspection report'], [1, 20, 680, '01.A Paint']]), null);
  assert.equal(readCells([[1, 200, 800, 'Vehicle Test Certificate'], [1, 30, 760, 'Transaction Date']]), null);
});

test('reports: due for open lots with a link, kept, read again by a newer reader', () => {
  const s = openStore(':memory:');
  const T = '2026-12-17T08:00:00.000Z';
  const lot = (id: number, status: string, report: string | null) =>
    s.db
      .prepare(
        `INSERT INTO lots (id, status, title, url, ends_at, first_seen_at, last_seen_at, changed_at, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, status, `Car ${id}`, `https://example/lot/${id}`, `2026-12-2${id}T15:00:00.000Z`, T, T, T, JSON.stringify({ inspectionReport: report }));
  lot(1, 'open', 'https://cdn.example/1.pdf');
  lot(2, 'open', null);
  lot(3, 'closed', 'https://cdn.example/3.pdf');
  lot(4, 'open', 'https://cdn.example/4.pdf');
  assert.deepEqual(
    s.reportsDue(10).map((d) => ({ ...d })),
    [
      { id: 1, url: 'https://cdn.example/1.pdf' },
      { id: 4, url: 'https://cdn.example/4.pdf' },
    ],
  );

  const read = readCells(CERTIFICATE);
  s.saveReport(1, 'https://cdn.example/1.pdf', read, 'read', 1, '2026-12-17T09:00:00.000Z');
  s.saveReport(4, 'https://cdn.example/4.pdf', null, 'missing', 1, '2026-12-17T09:00:00.000Z');
  assert.deepEqual(s.reportsDue(10), []);
  assert.deepEqual(s.reports().get(1), read?.report);
  assert.equal(s.reports().has(4), false);

  // A new link on the lot's page: the report is read again.
  s.db.prepare('UPDATE lots SET detail = ? WHERE id = 1').run(JSON.stringify({ inspectionReport: 'https://cdn.example/1-b.pdf' }));
  assert.deepEqual(s.reportsDue(10).map((d) => d.id), [1]);

  // A newer reader reads the kept table again, without the PDF.
  assert.equal(s.rereadReports(readCells, 2), 1);
  assert.deepEqual(s.reports().get(1), read?.report);
  s.close();
});
