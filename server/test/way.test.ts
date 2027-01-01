import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aqCarOf, aqPhotoIn, aqRoomsOf } from '../../collector/src/alqaryah.ts';
import { cameWith, countOf, hourOf, isOver, photosIn, roomsIn, saleOfCards, type AqCount, type AqListed } from '../../prototype/src/extension/aq-days.ts';
import { AQ_AUCTIONS, aqPageOf, aqRoom, aqRoomOf, isAqRoom } from '../../prototype/src/extension/aq.ts';
import { CP_JOIN, isCpJoin } from '../../prototype/src/extension/cp.ts';
import { endTeller } from '../../prototype/src/extension/hall.ts';
import { isMhRoom, MH_ROOM, mhRoomOf } from '../../prototype/src/extension/mh.ts';
import { isStraight, wayTo } from '../../prototype/src/extension/way.ts';
import { allRooms, everyOf, isShut, onHalls, takeHalls } from '../../prototype/src/lib/hall-now.ts';

// The way to the live rooms of the sales in the hall: their addresses, the numbers of Al Qaryah's in the pages of its cars, and what a page
// of Marhaba says of the end of a sale. What else those pages of Al Qaryah give: the sale of the cars listed, its hour, their photos. The
// numbers are made up.

const ROOM = 'a1b2'.repeat(6);
const OTHER = 'c3d4'.repeat(6);
const THIRD = 'e5f6'.repeat(6);
const NOW = Date.parse('2027-01-14T10:00:00.000Z');
const HOUR = 3_600_000;
const MIN = 60_000;

test('the button leads into the room itself, on the lane asked for; to the sales of Al Qaryah while its number is not known', () => {
  assert.equal(wayTo('mh', null, null), MH_ROOM);
  assert.equal(wayTo('mh', ROOM, null), `https://marhabaauctions.com/auctions/live/join/${ROOM}`, 'of the sales it holds at the same time, that one');
  assert.equal(wayTo('aq', null, 'b'), AQ_AUCTIONS);
  assert.equal(wayTo('aq', ROOM, 'b'), `https://alqaryahauction.com/auction-join?id=${ROOM}&lane=lane-b`);
  assert.equal(wayTo('aq', ROOM, null), `https://alqaryahauction.com/auction-join?id=${ROOM}&lane=lane-a`, 'the first lane: the only one of most sales');
  assert.deepEqual([isStraight('mh', null), isStraight('aq', null), isStraight('aq', ROOM)], [true, false, true]);
  // What the button opens is what the extension knows as a room.
  assert.deepEqual([isMhRoom(wayTo('mh', null, null)), isAqRoom(aqRoom(ROOM, 'a')), aqRoomOf(aqRoom(ROOM, 'a'))], [true, true, ROOM]);
  assert.equal(mhRoomOf(wayTo('mh', ROOM, null)), ROOM);
});

test('Copart sells online: the button leads to the page of its site where a sale is joined; what opens by itself, to one lane of it', () => {
  for (const lane of [null, 'a']) assert.equal(wayTo('cp', null, lane), CP_JOIN);
  assert.deepEqual([isStraight('cp', null), isStraight('cp', '470'), new URL(CP_JOIN).host], [false, false, 'www.copartmea.com']);
  // As that page writes it once a sale is joined: its yard, then the letter of the lane.
  const lanes = [wayTo('cp', '470', 'b'), wayTo('cp', '472', null)];
  assert.deepEqual(lanes, [`${CP_JOIN}?auctionDetails=470-B`, `${CP_JOIN}?auctionDetails=472-A`]);
  assert.ok(lanes.every(isCpJoin));
});

test('the number of a room is read in its address alone, in English and in Arabic', () => {
  assert.equal(aqRoomOf(`https://www.alqaryahauction.com/ar/auction-join?lane=lane-a&id=${OTHER}`), OTHER);
  for (const url of [
    'https://alqaryahauction.com/auction-join',
    'https://alqaryahauction.com/auction-join?id=12',
    `https://alqaryahauction.com/auction-join?id=${ROOM}00`,
    `https://alqaryahauction.com/auctions?id=${ROOM}`,
    `https://example.com/auction-join?id=${ROOM}`,
    null,
  ])
    assert.equal(aqRoomOf(url), null, String(url));
  assert.equal(mhRoomOf(`https://marhabaauctions.com/auctions/live/join/${ROOM}`), ROOM);
  assert.equal(mhRoomOf(`https://www.marhabaauctions.com/ar/auctions/live/join/${OTHER}/`), OTHER);
  assert.equal(isMhRoom('https://marhabaauctions.com/ar/auctions/live/join'), true);
  for (const url of [MH_ROOM, `${MH_ROOM}/a1b2c3d4e5`, `https://marhabaauctions.com/vehicles/${ROOM}`, `https://example.com/auctions/live/join/${ROOM}`, null]) assert.equal(mhRoomOf(url), null, String(url));
});

test('a page already open learns the number of a room with where the halls stand; an older server says none', () => {
  let heard = 0;
  const stop = onHalls(() => void heard++);
  takeHalls([], { 'aq-20270114': ROOM });
  assert.deepEqual([allRooms(), heard], [{ 'aq-20270114': ROOM }, 1]);
  takeHalls([]);
  assert.deepEqual([allRooms(), heard], [{}, 2]);
  // So it does of the sales whose room is not open, though their hour has come.
  takeHalls([], {}, ['mh-1875']);
  assert.deepEqual([isShut('mh', 1875), isShut('mh', 1874), isShut('aq', 1875)], [true, false, false]);
  takeHalls([]);
  assert.equal(isShut('mh', 1875), false);
  stop();
});

test('how often the bid of a hall is read, when nobody is in its room', () => {
  assert.deepEqual([everyOf({ lost: false, every: 10 }), everyOf({ lost: false }), everyOf({ lost: true, every: 10 }), everyOf(null)], [10, null, null, null]);
});

/** The data a list of Al Qaryah's cars carries for its own script. */
const listed = (sales: object[], cars: object[] = []) => JSON.stringify({ 'vehicles-list': { auctionsList: sales, selectedAuctionId: OTHER, inventoryList: cars, totalCount: cars.length }, 7: { b: [] } });
const sale = (room: string, day: string, over: object = {}) => ({ _id: room, title: 'Onsite & Online Auction (Friday)', auctionDate: `${day}T17:15:00.000Z`, isActive: true, lanes: [{ lane: 'lane-a', start: true }, { lane: 'lane-b', start: false }], ...over });

test('a list of cars of Al Qaryah names the live room of each of its sales: as the server takes them, and nothing of the cars', () => {
  const car = { _id: 'e5f6'.repeat(6), title: 'Another Auction', auctionDate: '2027-01-16T17:15:00.000Z', make: 'KIA' };
  const rooms = roomsIn(listed([sale(ROOM, '2027-01-14'), sale(OTHER, '2027-01-15')], [car]));
  assert.deepEqual(rooms, [{ day: '2027-01-14', room: ROOM }, { day: '2027-01-15', room: OTHER }]);
  assert.deepEqual(aqRoomsOf({ rooms }, NOW), rooms);
  // Other pages of the site, or data written another way: none, never a wrong one.
  for (const data of ['', '{}', JSON.stringify({ auctionsList: [sale(ROOM, '2027-01-14')] }), listed([]), listed([sale(ROOM, '14/01/2027')]), listed([sale('12', '2027-01-14')]), listed([sale(ROOM, '2027-01-14')]).replace('"lane-b"', '"lane-b')])
    assert.deepEqual(roomsIn(data), [], data.slice(0, 80));
  // Two sales are never mixed: a number goes with the day of its own sale.
  assert.deepEqual(roomsIn(listed([sale(ROOM, '2027-01-14', { auctionDate: null }), sale(OTHER, '2027-01-15')])), [{ day: '2027-01-15', room: OTHER }]);
});

test('the live room of a sale is found however its title is typed and its data are laid out', () => {
  const [first, next] = [{ day: '2027-01-14', room: ROOM }, { day: '2027-01-15', room: OTHER }];
  for (const title of ['Onsite & Online Auciton (Friday)', 'Onsite \\ "Online" [Friday}', '', null]) {
    assert.deepEqual(roomsIn(listed([sale(ROOM, first.day), sale(OTHER, next.day, { title })])), [first, next], String(title));
    assert.deepEqual(roomsIn(listed([sale(ROOM, first.day, { title }), sale(OTHER, next.day)])), [first, next], String(title));
  }
  // Its fields in another order, a list among them, or the sale listed not said.
  const turned = Object.fromEntries(Object.entries(sale(OTHER, next.day, { cities: [{ name: 'Sharjah' }] })).reverse());
  assert.deepEqual(roomsIn(listed([sale(ROOM, first.day), turned])), [first, next]);
  assert.deepEqual(roomsIn(listed([sale(ROOM, first.day), sale(OTHER, next.day)]).replace(`"selectedAuctionId":"${OTHER}",`, '')), [first, next]);
  // Two for one day: the one whose cars are listed, else the one called an auction, else both, of which the server keeps none.
  assert.deepEqual(roomsIn(listed([sale(ROOM, next.day), sale(OTHER, next.day, { title: 'Friday' })])), [next]);
  assert.deepEqual(roomsIn(listed([sale(ROOM, first.day, { title: 'Spare parts' }), sale(THIRD, first.day), sale(OTHER, next.day)])), [{ day: first.day, room: THIRD }, next]);
  const both = roomsIn(listed([sale(ROOM, first.day), sale(THIRD, first.day)]));
  assert.deepEqual([both.length, aqRoomsOf({ rooms: both }, NOW)], [2, []]);
});

test('the cars a list of Al Qaryah came with go to the sale its data name: its day, its hour in the Emirates and its yard', () => {
  const one = (over: object = {}) => sale(OTHER, '2027-01-14', { auctionTime: '2027-01-14 17:15', branchName: 'ACA - Ind 2 ', ...over });
  const first = sale(ROOM, '2027-01-13', { auctionTime: '2027-01-13 17:15', branchName: 'ACA - Al Sajaa ' });
  const car = { _id: THIRD, lotNo: 900001, title: 'Another Auction', auctionDate: '2027-01-16T17:15:00.000Z', branchName: 'ACA - Al Sajaa' };
  const said = { at: '2027-01-14T13:15:00.000Z', place: 'ACA - Ind 2' };
  const saleIn = (data: string) => saleOfCards(cameWith(data), [900001], null, NOW);
  const its = (...sales: object[]) => saleIn(listed(sales, [car]));
  assert.deepEqual(its(first, one()), { sale: said, list: null });
  assert.deepEqual(its(one({ auctionTime: null }), first).sale, said, 'its day gives the hour too');
  assert.deepEqual(its(one({ auctionDate: '2027-01-14T09:00:00.000Z' })).sale, said, 'its own hour comes first');
  assert.deepEqual(its(one({ branchName: 'Somewhere else' })).sale, { ...said, place: null });
  // Its hour is not filled yet, its day is written another way, it is not among the sales, or these are not the data of a list: not said.
  for (const data of [
    ...[{ auctionTime: '2027-01-14 00:00', auctionDate: '2027-01-14T00:00:00.000Z' }, { auctionDate: '14/01/2027' }, { auctionDate: null, auctionTime: null }].map((over) => listed([one(over)], [car])),
    listed([first], [car]), listed([], [car]), '', '{}', JSON.stringify({ auctionsList: [one()], selectedAuctionId: OTHER }), listed([one()], [car]).replace('"lane-b"', '"lane-b'),
  ])
    assert.deepEqual(saleIn(data), { sale: null, list: null }, data.slice(0, 200));
});

test('a list of Al Qaryah may come with the cars of a sale long over: those shown are of that sale when they are its own, else of the one it shows', () => {
  const [OLD, NOW_ON] = [OTHER, ROOM];
  const car = (lotNo: number) => ({ _id: THIRD, lotNo, vin: 'SECRET-VIN', carDescription: '"lotNo":900009' });
  const shown = (room: string): AqListed => ({ room, title: 'Onsite & Online Auction (Thursday)' });
  const old = cameWith(listed([sale(OLD, '2027-01-12')], [car(900001), car(900002)]));
  const was = { at: '2027-01-12T13:15:00.000Z', place: null };
  assert.deepEqual([[...old.sales], old.listed, [...old.lots]], [[[OLD, was]], OLD, [900001, 900002]]);
  const of = (cards: number[], list: AqListed | null, came = old) => saleOfCards(came, cards, list, NOW);
  // The page first draws what it came with.
  assert.deepEqual(of([900001, 900002], null), { sale: was, list: null });
  assert.deepEqual(of([900002], shown(OLD)), { sale: was, list: null });
  // Then the site puts the sale of now in its choice, and its cars: these data know nothing of them.
  assert.deepEqual(of([900001, 900002], shown(NOW_ON)), { sale: null, list: null }, 'the page is changing');
  assert.deepEqual(of([900003, 900004], shown(NOW_ON)), { sale: null, list: shown(NOW_ON) });
  assert.deepEqual(of([900001, 900003], shown(NOW_ON)), { sale: null, list: shown(NOW_ON) }, 'one of them was there before');
  assert.deepEqual(of([900003], null), { sale: null, list: null }, 'nothing tells');
  assert.deepEqual(of([900003, 900004], shown(OLD)), { sale: null, list: null }, 'its cars first, its choice of sales later: they are not of that one');
  // Data of these days name the sale picked. One whose day they do not give is left to the server.
  const on = { at: '2027-01-14T13:15:00.000Z', place: null };
  const fresh = (day: string | null) => cameWith(listed([sale(ROOM, '2027-01-14', day === null ? { auctionDate: null } : { auctionDate: day }), sale(OTHER, '2027-01-15')], [car(900001)]));
  assert.deepEqual(of([900003], shown(ROOM), fresh('2027-01-14T17:15:00.000Z')), { sale: on, list: null });
  assert.deepEqual(of([900003], shown(ROOM), fresh(null)), { sale: null, list: shown(ROOM) });
  assert.deepEqual(of([900003], shown(ROOM), fresh('2027-01-13T17:15:00.000Z')), { sale: null, list: null }, 'it is over');
  assert.deepEqual([isOver(on, NOW), isOver(on, Date.parse(on.at) + 12 * HOUR - 1), isOver(on, Date.parse(on.at) + 12 * HOUR)], [false, false, true]);
});

test('the data of a list of Al Qaryah name the photo of each of its cars, as the server takes them, and nothing else of them is read', () => {
  const store = 'https://made-up.s3.us-east-2.amazonaws.com/assets/2027/1/9/';
  const shown = 'https://d38ysq0a2r9nxs.cloudfront.net/fit-in/1200x675/assets/2027/1/9/';
  const car = (lotNo: number, singleImages: unknown, over: object = {}) => ({ _id: ROOM, lotNo, vin: 'SECRET-VIN', status: { name: 'A } "B" ] {' }, singleImages, carDescription: '\\"lotNo\\":7, "singleImages":"x"', ...over });
  const data = (...cars: object[]) => listed([sale(OTHER, '2027-01-14')], cars);
  const two = data(car(900001, `${store}100-myFile-200`), car(900002, `${store}300-myFile-400.jpg`));
  const photos = photosIn(two);
  assert.deepEqual([...photos], [[900001, `${shown}100-myFile-200`], [900002, `${shown}300-myFile-400.jpg`]]);
  for (const url of photos.values()) assert.equal(aqPhotoIn(url!), url);
  // The site writes the slashes of its data as codes.
  const coded = two.replaceAll('/', '\\u002F');
  assert.ok(!coded.includes('/assets/'));
  assert.deepEqual(photosIn(coded), photos);
  assert.deepEqual(photosIn(two.replaceAll('/', '\\/')), photos);
  // A car without one is said to have none: the site names a picture of its own. Written another way, nothing is said of it. Neither gets the
  // photo of its neighbour.
  const beside = (photo: unknown) => [...photosIn(data(car(900003, photo), car(900002, `${store}300-myFile-400.jpg`), car(900004, photo)))];
  const [its] = [[900002, `${shown}300-myFile-400.jpg`]];
  for (const none of ['/api/public/temp/default-car.jpg', 'https://alqaryahauction.com/assets/images/default-car.jpg', 'https://alqaryahauction.com/assets/images/car.jpg', 'https://example.com/assets/default-car.jpg', ''])
    assert.deepEqual(beside(none), [[900003, null], its, [900004, null]], none);
  for (const other of [null, undefined, 5, [`${store}500-myFile-600`], `${store}a b`, `${store}"x`, 'https://example.com/other/500-myFile-600'])
    assert.deepEqual(beside(other), [its], String(other));
  assert.deepEqual([...photosIn(data(car(NaN, `${store}100-myFile-200`), car(900002, `${store}300-myFile-400.jpg`)))].map(([lot]) => lot), [900002]);
  // Another page of the site, a list without a car, or cut short: what stands whole.
  for (const none of ['', '{}', data(), JSON.stringify([car(900001, `${store}100-myFile-200`)])]) assert.equal(photosIn(none).size, 0, none.slice(0, 80));
  assert.deepEqual([...photosIn(two.slice(0, two.indexOf('900002') + 9)).keys()], [900001]);
});

test("the address of a car's own page, as the cards of a list link to it, is kept as it is, whatever its name holds", () => {
  const at = 'https://alqaryahauction.com/vehicle-details';
  for (const [href, url] of [
    [`${at}/example/car/2020-${ROOM}`, `${at}/example/car/2020-${ROOM}`],
    [`${at}/made-up/f-150%2B---x%2Fy/2018-${ROOM}?from=list#top`, `${at}/made-up/f-150%2B---x%2Fy/2018-${ROOM}`],
    [`${at}/citroën/cee'd/2020-${ROOM}`, `${at}/citro%C3%ABn/cee%27d/2020-${ROOM}`],
  ]) {
    const page = aqPageOf(new URL(href!).href);
    assert.deepEqual([page?.url, page?.id], [url, ROOM]);
    const kept = aqCarOf({ lot: 900002, name: '2018 EXAMPLE Car', url }, NOW)?.url;
    assert.deepEqual([kept, aqPageOf(kept)?.url], [url, url]);
  }
});

/** When the sale of a car starts, as its page counts down to it. */
const AT = '2027-01-14T13:15:00.000Z';
/** What the page of a car says at `looked`, its count being `late` by so much. */
const looked = (at: number, late = 0, over: Partial<AqCount> = {}): Omit<AqCount, 'read'> => {
  const left = Date.parse(AT) - at + late;
  return { lot: 900001, at: new Date(Math.round((at + left) / (5 * MIN)) * 5 * MIN).toISOString(), left, looked: at, ...over };
};

test("the count of a car's page of Al Qaryah keeps the hour it began with, however late it runs", () => {
  const start = countOf(null, looked(NOW), true);
  assert.deepEqual([start.at, start.read], [AT, NOW], 'just opened: it is sure of its hour');
  // It goes down a second at a time, whenever it is looked at; and the site may set it right by a few.
  for (const [gone, late] of [[300, -700], [900, 900], [5_000, 20_000], [5_000, -20_000]] as const)
    assert.deepEqual([countOf(start, looked(NOW + gone, late), true)].map((c) => [c.at, c.read, c.looked]), [[AT, NOW, NOW + gone]], `${gone} ${late}`);
  // In a tab left behind another, it loses fifty seconds a minute: two hours later it says a sale at another hour.
  let count = start;
  for (let m = 1; m <= 120; m++) count = countOf(count, looked(NOW + m * MIN, m * 50_000), true);
  assert.equal(looked(NOW + 2 * HOUR, 100 * MIN).at, '2027-01-14T14:55:00.000Z');
  assert.deepEqual([count.at, count.read, count.looked], [AT, NOW, NOW + 2 * HOUR]);
  // The computer slept an hour: the count stood still, then goes on.
  count = countOf(count, looked(NOW + 3 * HOUR, 160 * MIN), false);
  assert.deepEqual([count.at, count.read], [AT, NOW]);
  // The site sets it by the clock again: the hour is the same, and sure anew.
  count = countOf(count, looked(NOW + 3 * HOUR + 1_000), true);
  assert.deepEqual([count.at, count.read], [AT, NOW + 3 * HOUR + 1_000]);
});

test('a count set anew is that of another hour: the sale moved, or the page shows another car', () => {
  const start = countOf(null, looked(NOW), true);
  const next = NOW + 5_000;
  for (const [moved, at] of [[30 * MIN, '2027-01-14T13:45:00.000Z'], [-HOUR, '2027-01-14T12:15:00.000Z']] as const) {
    assert.deepEqual((({ at, read }) => [at, read])(countOf(start, looked(next, moved), true)), [at, next]);
    // Not looked at for long, when it was set is not known.
    const later = next + 2 * MIN;
    assert.deepEqual((({ at, read }) => [at, read])(countOf(start, looked(later, moved), false)), [at, undefined]);
  }
  const other = countOf(start, looked(next, 0, { lot: 900002 }), true);
  assert.deepEqual([other.lot, other.at, other.read], [900002, AT, next]);
  // A page already open for hours when it is first looked at: its count may be late, for as long as it goes on.
  const old = countOf(null, looked(NOW, 90 * MIN), false);
  assert.deepEqual([old.at, old.read], ['2027-01-14T14:45:00.000Z', undefined]);
  assert.deepEqual((({ at, read }) => [at, read])(countOf(old, looked(next, 90 * MIN), true)), ['2027-01-14T14:45:00.000Z', undefined]);
});

test('of two hours said of a sale of Al Qaryah, the last one a page was sure of is kept', () => {
  const later = '2027-01-14T13:45:00.000Z';
  const sure = { at: AT, read: NOW };
  // A page not sure of its hour, or opened before, changes nothing; one opened since does.
  assert.equal(hourOf(sure, { at: later }), sure);
  assert.equal(hourOf(sure, { at: later, read: NOW - 1 }), sure);
  assert.deepEqual(hourOf(sure, { at: later, read: NOW + 1 }), { at: later, read: NOW + 1 });
  // The same hour again: as it was first told, for ten minutes.
  assert.equal(hourOf(sure, { at: AT, read: NOW + 10 * MIN }), sure);
  assert.deepEqual(hourOf(sure, { at: AT, read: NOW + 10 * MIN + 1 }), { at: AT, read: NOW + 10 * MIN + 1 });
  // Nobody was sure yet, or the car goes to the sale of another day in the Emirates.
  assert.deepEqual(hourOf({ at: later }, { at: AT }), { at: AT });
  assert.deepEqual(hourOf(sure, { at: '2027-01-16T13:15:00.000Z' }), { at: '2027-01-16T13:15:00.000Z' });
  assert.deepEqual(hourOf(sure, { at: '2027-01-14T20:30:00.000Z' }), { at: '2027-01-14T20:30:00.000Z' }, 'half past midnight there');
});

test('a page of Marhaba that says a sale is over is told once that has stayed, then until the server takes it', () => {
  const ender = endTeller();
  assert.deepEqual(ender.look(null, ROOM, 0), { tell: false, again: null });
  assert.deepEqual(ender.look('room', ROOM, 1_000), { tell: false, again: 75_000 });
  assert.deepEqual(ender.look('room', ROOM, 61_000), { tell: false, again: 15_000 });
  // A car on its block again: it starts anew.
  assert.deepEqual(ender.look(null, ROOM, 62_000), { tell: false, again: null });
  assert.deepEqual(ender.look('room', ROOM, 70_000), { tell: false, again: 75_000 });
  assert.deepEqual(ender.look('room', ROOM, 145_000), { tell: true, again: 60_000 });
  assert.deepEqual(ender.look('room', ROOM, 146_000), { tell: false, again: 59_000 }, 'not twice for one look');
  assert.deepEqual(ender.look('room', ROOM, 205_000), { tell: true, again: 60_000 }, 'the server did not take it');
  ender.heard();
  assert.deepEqual(ender.look('room', ROOM, 400_000), { tell: false, again: null });
  // Another room, or another page of the site: something else to tell.
  assert.deepEqual(ender.look('room', OTHER, 401_000), { tell: false, again: 75_000 });
  assert.deepEqual(ender.look('all', null, 402_000), { tell: false, again: 10_000 });
  assert.deepEqual(ender.look('all', null, 412_000).tell, true);
});

test('a server that never takes it is not told for ever', () => {
  const ender = endTeller();
  let told = 0;
  for (let t = 0; t < 3_600_000; t += 1_000) told += Number(ender.look('all', null, t).tell);
  assert.equal(told, 10);
});
