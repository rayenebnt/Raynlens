import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencyOf, dayOfTitle, readJoin, readRunList, rowsOfLines, runsOf, type RunCar } from '../src/mhrun.ts';
import { pdfOf, runListPdf, runListPdfMakeFirst } from './pdfs.ts';

test('the join page gives each sale its run list, from Marhaba’s sale files only', () => {
  const html = `<html><body>
    <a href="/auctions/live/join">Join</a>
    <a href="/auctions/view-run-list?file=uploads%2Fauction%2FBEFORE.pdf">Run List</a>
    <div><a href="/auctions/live/1874">View Vehicles</a>
      <a href="/auctions/view-auction-list?file=uploads%2Fauction%2FAAA.pdf&amp;title=Latest%20Auction%20List">Auction List</a>
      <a href="/auctions/view-run-list?file=uploads%2Fauction%2FRun1874_a.pdf&amp;title=Latest%20Run%20List">Run List</a></div>
    <div><a href="https://marhabaauctions.com/auctions/live/1877">View Vehicles</a>
      <a href="/auctions/view-run-list?file=..%2F..%2Fetc%2Fpasswd">Run List</a></div>
    <div><a href="/auctions/live/1878">View Vehicles</a>
      <a href="/auctions/view-run-list?file=https%3A%2F%2Felsewhere.example%2Fx.pdf">Run List</a></div>
    <script>self.__next_f.push([1,"<a href=\\"/auctions/live/1879\\"><a href=\\"/auctions/view-run-list?file=uploads%2Fauction%2FSCRIPT.pdf\\">"])</script>
  </body></html>`;
  assert.deepEqual([...readJoin(html)], [[1874, 'uploads/auction/Run1874_a.pdf']]);
  assert.deepEqual([...readJoin('<html>No live auction is running</html>')], []);
});

test('a run list gives each row’s run number, year, car and starting price, never its VIN', () => {
  const rows = rowsOfLines([
    ['Auction List', 'Friday', 'December', '18th', '-', '7:00 PM'],
    ['LOT', 'YEAR', 'MAKE', 'MODEL', 'COLOUR', 'VIN', 'STARTING BID'],
    ['1', '2018', 'KIA', 'RIO', 'WHITE', '111111', 'AED 8500'],
    ['44', '2024', 'FORD', 'BRONCO', 'GREEN', 'B22222', 'AED 30,500'],
    ['151', '2016', 'HYUNDAI', 'SONATA', 'RED', '333333', 'AED 0'],
    // Without its VIN; the amount in two cells.
    ['152', '2015', 'NISSAN', 'ROGUE', 'BLUE', 'AED', '10500'],
    // A whole VIN where the model would be: left out.
    ['153', '2020', 'DODGE', 'ABCDEFGH123456789', 'SILVER', '444444', 'AED 0'],
  ]);
  assert.deepEqual(rows, [
    { run: 1, year: 2018, car: 'KIA RIO WHITE', start: 8500 },
    { run: 44, year: 2024, car: 'FORD BRONCO GREEN', start: 30500 },
    { run: 151, year: 2016, car: 'HYUNDAI SONATA RED', start: null },
    { run: 152, year: 2015, car: 'NISSAN ROGUE BLUE', start: 10500 },
    { run: 153, year: 2020, car: 'DODGE SILVER', start: null },
  ]);
  assert.doesNotMatch(JSON.stringify(rows), /111111|B22222|333333|444444|ABCDEFGH123456789/);
});

test('a run list in the other order, the year after the VIN, reads the same, never its VIN', () => {
  const rows = rowsOfLines([
    ['Saturday Auction List, December 19th 6:00 pm'],
    ['LOT', 'MAKE', 'MODEL', 'VIN', 'YEAR', 'COLOUR', 'STARTING', 'BID'],
    ['1', 'HYUNDAI', 'SONATA', '000011', '2011', 'BLACK', 'AED 5500'],
    ['8', 'MERCEDES BENZ', 'C300', 'B00012', '2011', 'WHITE', 'AED 6500'],
    ['9', 'PEUGEOT', '2008', '000013', '2021', 'WHITE', 'AED', '19,500'],
    // Without its VIN.
    ['10', 'LEXUS', 'IS 250', '2007', 'SILVER', 'AED 7500'],
    // The VIN's end alone before the year: no car to keep but the colour.
    ['11', '000014', '2016', 'RED', 'AED 0'],
  ]);
  assert.deepEqual(rows, [
    { run: 1, year: 2011, car: 'HYUNDAI SONATA BLACK', start: 5500 },
    { run: 8, year: 2011, car: 'MERCEDES BENZ C300 WHITE', start: 6500 },
    { run: 9, year: 2021, car: 'PEUGEOT 2008 WHITE', start: 19500 },
    { run: 10, year: 2007, car: 'LEXUS IS 250 SILVER', start: 7500 },
    { run: 11, year: 2016, car: 'RED', start: null },
  ]);
  assert.doesNotMatch(JSON.stringify(rows), /000011|B00012|000013|000014/);
});

test('the day a run list’s title gives', () => {
  assert.deepEqual(dayOfTitle('Auction List Friday December 18th - 7:00 PM'), { month: 12, day: 18 });
  assert.deepEqual(dayOfTitle('Run List Sunday, january 3rd'), { month: 1, day: 3 });
  assert.equal(dayOfTitle('Latest Run List'), null);
});

test('a run list PDF reads as its day and its rows', async () => {
  const pdf = runListPdf('Auction List Friday December 18th - 7:00 PM', [
    [1, 2018, 'KIA', 'RIO', 'WHITE', '000001', 'AED 8500'],
    [2, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 'A00002', 'AED 7500'],
    [3, 2019, 'LAND ROVER', 'RANGE ROVER DYNAMIC SE', 'WHITE', '000003', 'AED 58500'],
  ]);
  const list = await readRunList(pdf);
  assert.deepEqual(list.day, { month: 12, day: 18 });
  assert.deepEqual(list.rows, [
    { run: 1, year: 2018, car: 'KIA RIO WHITE', start: 8500 },
    { run: 2, year: 2017, car: 'NISSAN ALTIMA WHITE', start: 7500 },
    { run: 3, year: 2019, car: 'LAND ROVER RANGE ROVER DYNAMIC SE WHITE', start: 58500 },
  ]);
  assert.doesNotMatch(JSON.stringify(list), /000001|A00002|000003/);
});

test('a run list priced in rials, of a sale held in Oman: its currency, and none of its rows', async () => {
  const pdf = runListPdf('Auction List Wednesday December 16th - 6:00 PM', [
    [1, 2018, 'KIA', 'RIO', 'WHITE', '000001', 'OMR 850'],
    [2, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 'A00002', 'OMR 1,250'],
    [3, 2019, 'LAND ROVER', 'RANGE ROVER DYNAMIC SE', 'WHITE', '000003', 'OMR 5,800'],
  ]);
  assert.deepEqual(await readRunList(pdf), { day: { month: 12, day: 16 }, currency: 'OMR', rows: [], shape: [] });
  const row = (price: string[]) => ['1', '2018', 'KIA', 'RIO', 'WHITE', '000001', ...price];
  assert.equal(currencyOf([['LOT', 'YEAR', 'MAKE', 'MODEL', 'COLOUR', 'VIN', 'STARTING BID'], row(['OMR', '1,250'])]), 'OMR', 'the code and the amount in two cells');
  assert.equal(currencyOf([row(['AED 8500']), row(['AED 0']), row(['OMR 850'])]), 'AED', 'by most of its rows');
  assert.equal(currencyOf([row([]), ['Auction List', 'Friday']]), null);
});

test('a run list PDF in the other order reads as its day and its rows', async () => {
  const pdf = runListPdfMakeFirst('Saturday Auction List, December 19th 6:00 pm', [
    [1, 'HYUNDAI', 'SONATA', '000021', 2011, 'BLACK', 'AED 5500'],
    [2, 'FORD', 'EXPLORER', 'A00022', 2016, 'WHITE', 'AED 11500'],
    [3, 'LEXUS', 'IS 250', '000023', 2007, 'SILVER', 'AED 7500'],
  ]);
  const list = await readRunList(pdf);
  assert.deepEqual(list.day, { month: 12, day: 19 });
  assert.deepEqual(list.rows, [
    { run: 1, year: 2011, car: 'HYUNDAI SONATA BLACK', start: 5500 },
    { run: 2, year: 2016, car: 'FORD EXPLORER WHITE', start: 11500 },
    { run: 3, year: 2007, car: 'LEXUS IS 250 SILVER', start: 7500 },
  ]);
  assert.doesNotMatch(JSON.stringify(list), /000021|A00022|000023/);
});

const car = (id: number, year: number, make: string, model: string, color: string, startBid: number | null = null): RunCar => ({ id, year, make, model, color, startBid });

test('a row finds its car by the car’s facts, cars alike by their starting price; a doubt gives no number', () => {
  const rows = [
    { run: 1, year: 2018, car: 'KIA RIO WHITE', start: 8500 },
    { run: 2, year: 2017, car: 'NISSAN ALTIMA WHITE', start: 7500 },
    { run: 3, year: 2017, car: 'NISSAN ALTIMA WHITE', start: 9500 },
    { run: 4, year: 2020, car: 'MERCEDES BENZ C300 WHITE', start: 28500 },
    { run: 5, year: 2016, car: 'NISSAN ROGUE GRAY', start: 10500 },
    { run: 6, year: 2016, car: 'NISSAN ROGUE GRAY', start: 10500 },
    { run: 7, year: 2021, car: 'NISSAN KICKS BLACK', start: 18500 },
    { run: 8, year: 2015, car: 'LEXUS GS 350 WHITE', start: 21500 },
  ];
  const cars = [
    car(101, 2018, 'KIA', 'RIO', 'WHITE', 8500),
    car(102, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 7500),
    car(103, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 9500),
    car(104, 2020, 'MERCEDES-BENZ', 'C300', 'WHITE', 28500),
    // Two rows alike find the same car: neither is kept.
    car(105, 2016, 'NISSAN', 'ROGUE', 'GRAY', 10500),
    // Another year, another colour: no row is theirs.
    car(106, 2020, 'NISSAN', 'KICKS', 'BLACK', 18500),
    car(107, 2021, 'NISSAN', 'KICKS', 'WHITE', 18500),
    // A model that is a part of another's name is not it.
    car(108, 2015, 'LEXUS', 'GS 35', 'WHITE', 21500),
  ];
  assert.deepEqual(
    [...runsOf(rows, cars)].sort((a, b) => a[1] - b[1]),
    [
      [101, 1],
      [102, 2],
      [103, 3],
      [104, 4],
    ],
  );
  // Two cars alike at the same price: the row cannot tell them apart.
  assert.deepEqual([...runsOf([rows[1]!], [car(102, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 7500), car(109, 2017, 'NISSAN', 'ALTIMA', 'WHITE', 7500)])], []);
  // A car without its colour is never guessed.
  assert.deepEqual([...runsOf([rows[0]!], [{ ...car(101, 2018, 'KIA', 'RIO', 'WHITE', 8500), color: null }])], []);
});

test('a list written in another way gives no rows, and only how it is written, never what it says', async () => {
  const pdf = pdfOf([
    { x: 60, y: 800, text: 'Auction List Friday December 18th - 7:00 PM' },
    { x: 60, y: 780, text: 'Run' },
    { x: 100, y: 780, text: 'VIN' },
    { x: 200, y: 780, text: 'Price' },
    { x: 60, y: 760, text: '#1' },
    { x: 100, y: 760, text: 'JTDBE000000000001' },
    { x: 200, y: 760, text: 'Toyota Camry' },
  ]);
  const list = await readRunList(pdf);
  assert.deepEqual(list.rows, []);
  assert.deepEqual(list.day, { month: 12, day: 18 });
  assert.deepEqual(list.shape, ['Auction List Aaaaaa Aaaaaaaa 99aa - 9:99', 'Run | VIN | Price', '#9 | AAAAA999999999999 | Aaaaaa Aaaaa']);
  assert.deepEqual((await readRunList(pdfOf([]))).shape, ['no text']);
});
