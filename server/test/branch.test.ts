import assert from 'node:assert/strict';
import { test } from 'node:test';
import { branchText, hallName } from '../../prototype/src/lib/branch.ts';

// Where a sale takes place, in the reader's words, however its house writes it: what tells two halls apart when it sells in both at once.

const WORDS = {
  'h.sajaa': 'Al Sajaa (Sharjah)',
  'h.ind2': 'Industrial Area 2 (Sharjah)',
  'h.haraj': 'Souq Al Haraj (Sharjah)',
  'h.dic': 'Dubai Industrial City',
  'h.courts': 'Banks and courts',
};
const t = (key: keyof typeof WORDS | 'hb.saleAt', vars?: { time: string }) => (key === 'hb.saleAt' ? `Sale of ${vars!.time}` : WORDS[key]);

test('the places the halls are known by, and an address without its street', () => {
  const said = (branch: string | null) => branchText(branch, t);
  for (const sajaa of ['Sharjah Al Sajaa Branch', 'ACA - Al Sajaa', 'Al Sajaa, Sharjah']) assert.equal(said(sajaa), 'Al Sajaa (Sharjah)', sajaa);
  for (const ind2 of ['ACA - Ind 2', 'Industrial Area 2', '12 Some Road, Industrial Area-2, Sharjah, UAE', 'Main Branch, Ind. Area 2, Sharjah'])
    assert.equal(said(ind2), 'Industrial Area 2 (Sharjah)', ind2);
  for (const haraj of ['Souq Al Haraj, Sharjah', '-12/34,Souq Al Haraj, Some Village, Sharjah, UAE']) assert.equal(said(haraj), 'Souq Al Haraj (Sharjah)', haraj);
  assert.equal(said('DUBAI INDUSTRIAL CITY - Dubai'), 'Dubai Industrial City');
  assert.equal(said('Bank Repo Court Vehicles'), 'Banks and courts');
  assert.equal(said('KIZAD - Abu Dhabi'), 'KIZAD - Abu Dhabi');
  assert.equal(said('12 Some Road, Some Area, Dubai, UAE'), 'Some Area, Dubai');
  assert.equal(said('Example Branch'), 'Example');
  assert.deepEqual([said(null), said('')], [null, null]);
});

test('the name of a hall among those open at the same time: its place in short, else the hour of its sale', () => {
  const name = (branch: string | null) => hallName({ at: 0, branch }, t, () => '18:45');
  assert.deepEqual([name('Sharjah Al Sajaa Branch'), name('12 Some Road, Industrial Area-2, Sharjah, UAE'), name(null)], ['Al Sajaa', 'Industrial Area 2', 'Sale of 18:45']);
});
