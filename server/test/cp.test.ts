// The words of Copart's pages, as the extension reads them (prototype/src/extension/cp.ts): its addresses, those of its live sales
// among them, its categories, its amounts, and when a sale starts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  categoryOf, countedOf, CP_CARS, CP_FRAME, CP_JOIN, CP_PAGES, cpKey, cpListOf, cpListsOf, cpLotOf, cpYardOf, isCpArabic, isCpJoin, isCpKey, isCpLive, isCpPhoto, isCpUrl, isUaeYard, keysOf, liveCategoryOf,
  whenOf, wholeIn, withCpList, type CpLists,
} from '../../prototype/src/extension/cp.ts';

const SITE = 'https://www.copartmea.com';

test('its addresses, and the car one of them opens', () => {
  for (const url of [SITE, `${SITE}/`, 'https://copartmea.com/lot/12345678', CP_CARS, CP_JOIN]) assert.equal(isCpUrl(url), true, url);
  for (const url of [null, undefined, '', 'http://www.copartmea.com/', 'https://www.copart.com/lot/12345678', 'https://www.copartmea.com.example.com/', 'https://example.com/?u=https://www.copartmea.com/'])
    assert.equal(isCpUrl(url), false, String(url));
  assert.deepEqual(CP_PAGES, ['https://www.copartmea.com/*', 'https://copartmea.com/*']);
  for (const path of ['/lot/12345678', '/lot/12345678/', '/lot/12345678/2020-toyota-corolla-dubai', '/en/lot/12345678/2020-toyota-corolla-dubai', '/ar/lot/12345678?from=list', '/lot/12345678#photos'])
    assert.equal(cpLotOf(SITE + path), 12345678, path);
  for (const path of ['/', '/salesListResult', '/lot/', '/lot/abc', '/lots/12345678', '/lot/12345678x', '/saleListResult/470/2027-01-18?lot=12345678', '/search/lot/12345678', '/lot/123'])
    assert.equal(cpLotOf(SITE + path), null, path);
  assert.equal(cpLotOf('https://example.com/lot/12345678'), null);
  assert.deepEqual(['/ar', '/ar/lot/12345678', '/AR/lot/12345678', '/en/lot/12345678', '/lot/12345678', '/arrivals'].map((p) => isCpArabic(SITE + p)), [true, true, true, false, false, false]);
  assert.deepEqual([cpKey(12345678), isCpKey('cp-12345678'), isCpKey('pl-12345678'), isCpKey('cp-'), isCpKey('12345678')], ['cp-12345678', true, false, false, false]);
});

test('the list of a sale: the day and the yard its address gives', () => {
  for (const path of ['/saleListResult/470/2027-01-18', '/saleListResult/470/2027-01-18?location=Some%20Yard&saleDate=1', '/en/saleListResult/470/2027-01-18/', '/ar/saleListResult/470/2027-01-18#x'])
    assert.equal(cpListOf(SITE + path), '2027-01-18/470', path);
  assert.equal(cpListOf(`${SITE}/saleListResult/472/2027-01-18`), '2027-01-18/472', 'two yards may sell the same day');
  for (const path of ['/', '/salesListResult', '/saleListResult/470', '/saleListResult/470/today', '/lot/12345678?day=2027-01-18', '/vehicle-search/470/2027-01-18']) assert.equal(cpListOf(SITE + path), null, path);
  assert.equal(cpListOf('https://example.com/saleListResult/470/2027-01-18'), null);
  assert.equal(cpListOf(null), null);
});

test('what was read of the lists of its sales: page after page, for the last of them only', () => {
  const MON = '2027-01-18/470';
  const one = withCpList({}, MON, [70000001, 70000002]);
  assert.deepEqual(one, { [MON]: [70000001, 70000002] });
  assert.equal(withCpList(one, MON, [70000002, 70000001]), one, 'the same page again: nothing to write');
  const two = withCpList(one, MON, [70000002, 70000003]);
  assert.deepEqual(two, { [MON]: [70000001, 70000002, 70000003] });
  assert.deepEqual(one, { [MON]: [70000001, 70000002] }, 'what was given stays as it was');
  const later = ['18/472', '19/472', '20/470', '21/470', '22/470', '23/470'].map((d) => `2027-01-${d}`);
  const all = later.reduce<CpLists>((lists, list) => withCpList(lists, list, [70000009]), two);
  assert.deepEqual(Object.keys(all), later, 'the oldest goes');
  assert.deepEqual(cpListsOf(JSON.parse(JSON.stringify(two))), two);
  for (const odd of [undefined, null, 'x', 3, [], { today: [70000001] }, { '2027-01-18': [70000001] }, { [MON]: 'x' }]) assert.deepEqual(cpListsOf(odd), {}, JSON.stringify(odd));
  assert.deepEqual(cpListsOf({ [MON]: [70000001, 'x', null, 1.5] }), { [MON]: [70000001] });
});

test("the yard of a sale: that of the longest of its lists opened here, in the Emirates; else its usual one", () => {
  const lots = (n: number) => Array.from({ length: n }, (_, i) => 70000001 + i);
  const lists: CpLists = { '2027-01-18/472': lots(2), '2027-01-18/470': lots(3), '2027-01-18/475': lots(9), '2027-01-21/472': lots(1) };
  assert.deepEqual(['cp-202701180', 'cp-202701210'].map((sale) => cpYardOf(sale, lists)), ['470', '472']);
  // None of its lists was: the cars of the banks and of the courts are sold on Tuesdays, the others on Mondays and Thursdays.
  assert.deepEqual(['cp-202701180', 'cp-202701190', 'cp-202701210'].map((sale) => cpYardOf(sale, {})), ['470', '472', '470']);
});

test('its live sales: the page to pick one, the frame that shows it, and the yards of the Emirates', () => {
  const LIVE = 'https://g2auction.copartmea.com';
  for (const url of [CP_JOIN, `${CP_JOIN}?auctionDetails=470-A`, `${SITE}/en/auctionDashboard`, `${SITE}/ar/auctionDashboard/`]) assert.equal(isCpJoin(url), true, url);
  for (const url of [SITE, CP_CARS, `${CP_JOIN}s`, `${SITE}/lot/12345678?from=auctionDashboard`, 'https://example.com/auctionDashboard', null]) assert.equal(isCpJoin(url), false, String(url));
  for (const url of [LIVE, `${LIVE}/`, `${LIVE}/g2/auctions.html?siteLanguage=en&appId=g2#470-A`, `${LIVE}/g2/#/`]) assert.equal(isCpLive(url), true, url);
  for (const url of [SITE, CP_JOIN, `${LIVE}.example.com/`, `http://g2auction.copartmea.com/`, '', null, undefined]) assert.equal(isCpLive(url), false, String(url));
  // It stands in the page of the other: neither is taken for the other one.
  assert.equal(isCpUrl(`${LIVE}/g2/#/`), false);
  assert.equal(CP_FRAME, `iframe[src^="${LIVE}/"]`);
  assert.deepEqual(['470', '471', '472', '475', '480', '473', '47', ''].map(isUaeYard), [true, true, true, false, false, null, null, null]);
});

test('a photo of its cars comes from its own photo server alone', () => {
  const PHOTOS = 'https://cs.copart.com';
  for (const path of ['/v1/some/folder/made-up_thb.jpg', '/v1/some/folder/made-up_ful.jpg', '/v1/some/folder/made-up_ful.JPG?w=640', '/a-shape-not-known']) assert.equal(isCpPhoto(PHOTOS + path), true, path);
  // An icon, an empty picture, one kept elsewhere, and what is no address.
  for (const url of [`${PHOTOS}/icons/flag.svg`, `${PHOTOS}/blank.gif?v=2`, `${PHOTOS}/made up.jpg`, `${PHOTOS}/${'a'.repeat(500)}.jpg`, 'http://cs.copart.com/a.jpg', 'https://cs.copart.com.example.com/a.jpg',
    'https://www.copartmea.com/a.jpg', 'https://example.com/?u=https://cs.copart.com/a.jpg', 'data:image/jpeg;base64,AAAA', '', null, undefined, 12])
    assert.equal(isCpPhoto(url), false, String(url).slice(0, 60));
});

test("its categories: the two of the Emirates, those of the other countries, and no category", () => {
  assert.deepEqual(['Category M', 'CATEGORY Q', 'Category: M', 'SALVAGE VEHICLE', 'Used Vehicles'].map(categoryOf), ['M', 'Q', 'M', 'M', 'Q']);
  assert.deepEqual(['Category N', 'Category R', 'Category T'].map(categoryOf), ['other', 'other', 'other']);
  assert.deepEqual(['Category', 'Category MQ', 'M', 'Front End Damage', 'Not a salvage vehicle', ''].map(categoryOf), [null, null, null, null, null, null]);
  // In its live sales, the letter comes first.
  assert.deepEqual(['M-SALVAGE VEHICLE', 'Q-USED VEHICLE', 'm - Salvage Vehicles', 'Q-VEHICLE', 'N-SALVAGE VEHICLE', 'R-USED VEHICLE'].map(liveCategoryOf), ['M', 'Q', 'M', 'Q', 'other', 'other']);
  assert.deepEqual(['SALVAGE VEHICLE', 'M', 'MQ-USED VEHICLE', 'M-FRONT END', 'N/A', ''].map(liveCategoryOf), [null, null, null, null, null, null]);
});

test('its amounts and its meters, whatever stands before them', () => {
  assert.deepEqual(['12,000', 'AED 12,000', '\u062f.\u0625 9,000.00', '1,234,567', '80000', '0', ' 7,500 '].map(wholeIn), [12_000, 12_000, 9_000, 1_234_567, 80_000, 0, 7_500]);
  assert.deepEqual(['', 'AED', '12,000 km', 'Not yet', '12,00', '1.2.3', '-'].map(wholeIn), [null, null, null, null, null, null, null]);
});

test('whether it comes with its key', () => {
  assert.deepEqual(['Yes', 'Keys available', 'There are keys available for this lot.'].map(keysOf), [true, true, true]);
  assert.deepEqual(['No', 'Keys not available', 'Key missing', 'There are no keys available for this lot.', 'Keys are not available'].map(keysOf), [false, false, false, false, false]);
  assert.deepEqual(['Maybe', 'Monkeys available', 'None', ''].map(keysOf), [null, null, null, null]);
});

test("when a sale starts, written in the time of the reader's own computer", () => {
  // The same Monday, 17:00 in the Emirates, read there, in Paris, in London, in New York and in Kolkata.
  for (const text of [
    'Mon. Jan 18, 2027 05:00 PM GMT+4', 'Mon. Jan 18, 2027 02:00 PM GMT+1', 'Mon. Jan 18, 2027 01:00 PM GMT', 'Mon. Jan 18, 2027 08:00 AM GMT-5', 'Mon. Jan 18, 2027 06:30 PM GMT+5:30',
    'Monday January 18, 2027 5:00 pm GMT+4',
  ]) assert.equal(whenOf(text), '2027-01-18T13:00:00.000Z', text);
  assert.deepEqual([whenOf('Jan 18, 2027 12:00 AM GMT+4'), whenOf('Jan 18, 2027 12:30 PM GMT+4')], ['2027-01-17T20:00:00.000Z', '2027-01-18T08:30:00.000Z']);
  // Without its offset, no hour can be told; nor from what is no date.
  for (const text of ['Mon. Jan 18, 2027 05:00 PM', 'Mon. Jan 18, 2027 05:00 PM EST', 'Future', '', 'Mon. Abc 18, 2027 05:00 PM GMT+4']) assert.equal(whenOf(text), null, text);
});

test('or from the time left before it, when that leads to an hour a sale starts at', () => {
  const at = Date.parse('2027-01-17T09:40:20.000Z');
  // 1 day, 3 hours and 20 minutes later: 13:00, but for the seconds the page does not give.
  assert.equal(countedOf('1D 3H 20min', at), '2027-01-18T13:00:00.000Z');
  assert.equal(countedOf('Auction in 1D 3H 19min', at), '2027-01-18T13:00:00.000Z');
  assert.equal(countedOf('0D 0H 20min', Date.parse('2027-01-18T12:40:00.000Z')), '2027-01-18T13:00:00.000Z');
  // The page had stopped counting a while ago; or gives no time.
  assert.equal(countedOf('1D 3H 32min', at), null);
  for (const text of ['', 'Live now', '3H 20min', '20min']) assert.equal(countedOf(text, at), null, text);
});
