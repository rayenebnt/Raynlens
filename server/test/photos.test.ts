import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { aqPhotoName, COMING_SOON, GRID_H, GRID_W, mhPhotoName } from '../../collector/src/sheets.ts';
import { Refused } from '../../collector/src/http.ts';
import type { AqKept, LotRow } from '../../collector/src/store.ts';
import { carLike, painted, paintedPng } from '../../collector/test/pictures.ts';
import { createPhotos, eaImagesOf } from '../src/photos.ts';

test('Marhaba\'s "Coming Soon" card is not served as a photo of the car, nor downloaded again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const card = 'https://api.marhabaauctions.com/soon.jpeg';
    const real = 'https://api.marhabaauctions.com/car.jpeg';
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: url === card ? painted(COMING_SOON) : painted(carLike(GRID_W * GRID_H)) };
    };
    const cars = new Map([
      [1, card],
      [2, real],
    ]);
    const open = () => createPhotos(dir, () => [], () => {}, download, (id) => cars.get(id) ?? null);
    const name = (s: { sheet: string }) => s.sheet.slice('photos/lot/'.length);

    const photos = open();
    const soon = photos.spotOfMh({ id: 1, photos: [card] });
    const car = photos.spotOfMh({ id: 2, photos: [real] });
    assert.ok(soon && car, 'before it is downloaded, nothing tells the card from a photo');
    assert.equal(await photos.get(name(soon)), null);
    assert.ok(await photos.get(name(car)));
    assert.equal(photos.spotOfMh({ id: 1, photos: [card] }), null, 'no photo for the car once the card is known');
    assert.equal(photos.stats().soon, 1);
    assert.ok(existsSync(join(dir, `${name(soon)}.soon`)));

    // After a restart the card is still known: it is not asked again.
    const again = open();
    assert.equal(again.spotOfMh({ id: 1, photos: [card] }), null);
    assert.equal(await again.get(name(soon)), null);
    assert.deepEqual(asked, [card, real]);

    // When Marhaba puts the car's photos in place of the card, the address changes: the new photo is served.
    const first = 'https://api.marhabaauctions.com/car-1.jpeg';
    cars.set(1, first);
    const now = again.spotOfMh({ id: 1, photos: [first] });
    assert.ok(now);
    assert.ok(await again.get(name(now)));
    assert.deepEqual(asked, [card, real, first]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an Emirates Auction lot shows its first front view, never its VIN plate, even when the list shows the plate', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const plate = 'https://cdn.emiratesauction.com/media/plate1/[w]/[h]/a.jpg';
    const front = 'https://cdn.emiratesauction.com/media/front1/[w]/[h]/b.jpg';
    const row = { id: 7, image: plate, detail: null } as unknown as LotRow;
    const read = {
      ...row,
      detail: JSON.stringify({ photos: [{ title: 'VIN on Frame', url: plate }, { title: 'Full Front View', url: front }] }),
    } as LotRow;
    // Before its page is read, the list's photo is all there is; once read, the page says it shows the VIN.
    assert.deepEqual(eaImagesOf(row), [plate]);
    assert.deepEqual(eaImagesOf(read), [front]);
    assert.deepEqual(eaImagesOf({ ...read, image: null }), [front]);
    assert.deepEqual(eaImagesOf({ ...row, image: null }), []);

    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const photos = createPhotos(dir, (id) => (id === 7 ? eaImagesOf(read) : []), () => {}, download);
    const spot = photos.spotOf(read);
    assert.ok(spot);
    assert.ok(await photos.get(spot.sheet.slice('photos/lot/'.length)));
    assert.deepEqual(asked, ['https://cdn.emiratesauction.com/media/front1/320/240/b.jpg']);
    // The name the list's photo would have is not served: it names no photo of the lot now.
    const old = createPhotos(dir, () => [plate], () => {}, download).spotOf(row)!;
    assert.equal(await photos.get(old.sheet.slice('photos/lot/'.length)), null);
    assert.equal(asked.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a photo Emirates Auction no longer has gives way to the next one of its lot; one that only fails is asked for again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const at = (name: string) => `https://cdn.emiratesauction.com/media/${name}/[w]/[h]/a.jpg`;
    const row = {
      id: 7,
      image: at('front1'),
      detail: JSON.stringify({ photos: [{ title: 'Front Right Angle', url: at('right1') }, { title: 'Full Front View', url: at('front1') }, { title: 'Front Left Angle', url: at('left1') }] }),
    } as unknown as LotRow;
    // Nothing at the first address; at the second, a page in place of a photo; the third is one.
    const asked: string[] = [];
    let down = true;
    const download = async (url: string) => {
      const name = /media\/(\w+)\//.exec(url)![1]!;
      asked.push(name);
      if (name === 'front1') return { status: 404, data: null };
      if (name === 'left1') return { status: 200, data: new TextEncoder().encode('<html>gone</html>') };
      if (down) throw new Error('no answer');
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const says: string[] = [];
    const photos = createPhotos(dir, (id) => (id === 7 ? eaImagesOf(row) : []), (msg) => says.push(msg), download);
    const nameNow = () => photos.spotOf(row)?.sheet.slice('photos/lot/'.length) ?? null;
    const first = nameNow()!;
    assert.equal(await photos.get(first), null);
    const second = nameNow()!;
    assert.notEqual(second, first);
    assert.equal(await photos.get(second), null);
    const third = nameNow()!;
    assert.ok(third !== second && third !== first);
    // That one only failed: it stays the lot's, for a later try.
    assert.equal(await photos.get(third), null);
    assert.equal(nameNow(), third);
    assert.deepEqual(asked, ['front1', 'left1', 'right1']);
    assert.equal(says.length, 2);
    assert.ok(says.every((x) => /lot 7 cannot be had/.test(x)), says.join());
    // Those lost are not asked for again.
    assert.equal(await photos.get(first), null);
    assert.equal(await photos.get(second), null);
    assert.equal(asked.length, 3);
    // After a restart the lot begins again with its first; the one that failed comes once it can be had.
    down = false;
    const again = createPhotos(dir, (id) => (id === 7 ? eaImagesOf(row) : []), () => {}, download);
    assert.ok(await again.get(third));
    assert.equal(again.spotOf(row)?.sheet, `photos/lot/${first}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Al Qaryah's photos, at the size its pages show; a refusal by its photo server stops its own only", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const at = (size: string, n: number) => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/${size}/assets/2026/12/19/${n}.jpeg`;
    const cars = new Map([
      [1, at('1200x675', 1)],
      [2, at('1200x675', 2)],
      [3, at('1200x675', 3)],
    ]);
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      if (url === cars.get(2)) return { status: 200, data: new TextEncoder().encode('no photo') };
      if (url === cars.get(3)) throw new Refused('403');
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const says: string[] = [];
    const open = () => createPhotos(dir, () => ['https://cdn.example/7/[w]x[h].jpg'], (msg) => says.push(msg), download, undefined, undefined, (lot) => cars.get(lot) ?? null);
    const photos = open();
    const nameOf = (lot: number, photo: string | null = cars.get(lot)!) => photos.spotOfAq({ lot, photo } as AqKept)?.sheet.slice('photos/lot/'.length) ?? null;
    const one = nameOf(1)!;
    assert.match(one, /^aq-1-[0-9a-f]{10}\.jpg$/);
    assert.ok(await photos.get(one));
    assert.deepEqual(asked, [cars.get(1)]);
    assert.equal(nameOf(1, null), null);
    // Seen at another size: the photo kept already.
    cars.set(1, at('400x300', 1));
    assert.equal(nameOf(1), one);
    assert.ok(await photos.get(one));
    assert.equal(asked.length, 1);

    const two = nameOf(2)!;
    assert.equal(await photos.get(two), null);
    assert.equal(nameOf(2), null, 'no photo to show');
    assert.deepEqual(says, ['photos: a file that is no JPEG or PNG photo is not shown (aq: another kind of file)']);
    assert.equal(open().spotOfAq({ lot: 2, photo: cars.get(2)! } as AqKept), null, 'known after a restart too');

    assert.equal(await photos.get(nameOf(3)!), null);
    assert.ok(photos.stats().pausedUntil);
    cars.set(4, at('1200x675', 4));
    assert.equal(await photos.get(nameOf(4)!), null, 'nothing more is asked of it for a while');
    assert.equal(asked.includes(cars.get(4)!), false);
    const ea = photos.spotOf({ id: 7, image: 'https://cdn.example/7/[w]x[h].jpg', detail: null } as unknown as LotRow)!;
    assert.ok(await photos.get(ea.sheet.slice('photos/lot/'.length)), 'the other houses go on');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the photo a hall’s room shows is kept and served under no car’s number; the end of its name is that of the photo itself', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const asked: string[] = [];
    const soon = 'https://api.marhabaauctions.com/made-up-soon.jpg';
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: painted(url === soon ? COMING_SOON : carLike(GRID_W * GRID_H)) };
    };
    const open = () => createPhotos(dir, () => [], () => {}, download);
    const photos = open();
    const name = (s: { sheet: string } | null) => s!.sheet.slice('photos/lot/'.length);
    const aq = (n: number, size = '1200x675') => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/${size}/assets/2026/12/19/${n}-myFile-${n}.jpeg`;
    const mh = 'https://cdn.marhabaauctions.com/uploads/vehicle/made-up-1.jpg';

    const first = name(photos.spotOfHall('aq', aq(1)));
    assert.deepEqual([first, name(photos.spotOfHall('aq', aq(1, '400x300')))], [aqPhotoName(0, aq(1)), first]);
    assert.equal(first.slice('aq-0'.length), aqPhotoName(5, aq(1)).slice('aq-5'.length));
    assert.ok(await photos.get(first));
    assert.ok(existsSync(join(dir, first)));
    // Marhaba's: the same file as in its lists, whichever server the room takes it from.
    const second = name(photos.spotOfHall('mh', mh));
    assert.equal(second, mhPhotoName(0, 'https://api.marhabaauctions.com/made-up-1.jpg'));
    assert.ok(await photos.get(second));
    assert.deepEqual(asked, [aq(1, '400x300'), 'https://api.marhabaauctions.com/made-up-1.jpg']);

    // One nobody showed is asked of nobody; nor is an address that is no photo of that house's cars.
    assert.equal(await photos.get(aqPhotoName(0, aq(2))), null);
    for (const [house, url] of [['mh', aq(1)], ['aq', mh], ['aq', 'https://example.com/a.jpg'], ['mh', 'https://cdn.marhabaauctions.com/uploads/public/default.jpg']] as const)
      assert.equal(photos.spotOfHall(house, url), null, url);
    // The card shown before the photos come is none.
    const card = name(photos.spotOfHall('mh', soon));
    assert.equal(await photos.get(card), null);
    assert.equal(photos.spotOfHall('mh', soon), null);
    assert.equal(asked.length, 3);

    // The server starts again: those kept are still served.
    assert.ok(await open().get(first));
    assert.equal(asked.length, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a PNG photo is served; those set aside before PNG was read are asked for once more; a document never shows', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const at = (n: number) => `https://d38ysq0a2r9nxs.cloudfront.net/fit-in/400x300/assets/2026/12/19/${n}.png`;
    const cars = new Map([1, 2, 3, 4].map((n) => [n, at(n)]));
    const grid = carLike(GRID_W * GRID_H);
    const files = new Map<string, Uint8Array>([
      [at(1), paintedPng(grid)],
      [at(2), paintedPng(grid)],
      [at(3), new TextEncoder().encode('%PDF-1.7 a document, and no photo of a car')],
      [at(4), paintedPng(grid).subarray(0, 900)],
    ]);
    const asked: string[] = [];
    const says: string[] = [];
    const download = async (url: string) => (asked.push(url), { status: 200, data: files.get(url)! });
    const open = () => createPhotos(dir, () => [], (msg) => says.push(msg), download, undefined, undefined, (lot) => cars.get(lot) ?? null);
    const sheetOf = (p: ReturnType<typeof open>, lot: number) => p.spotOfAq({ lot, photo: cars.get(lot)! } as AqKept)?.sheet ?? null;
    const first = open();
    const names = new Map([1, 2, 3, 4].map((n) => [n, sheetOf(first, n)!.slice('photos/lot/'.length)]));
    const name = (n: number) => names.get(n)!;

    assert.deepEqual([...(await first.get(name(1)))!.subarray(0, 2)], [0xff, 0xd8], 'as a JPEG file');
    assert.ok(sheetOf(first, 1));
    // The notes left before PNG was read say nothing: that photo is asked for once more, and shows.
    writeFileSync(join(dir, `${name(2)}.none`), '');
    const photos = open();
    assert.ok(sheetOf(photos, 2));
    assert.equal(existsSync(join(dir, `${name(2)}.none`)), false);
    photos.prefetch([1, 2, 3, 4].map((n) => sheetOf(photos, n)!));
    while (photos.stats().waiting || photos.stats().downloaded + photos.stats().none < 3) await new Promise((ok) => setTimeout(ok, 5));
    assert.ok(existsSync(join(dir, name(2))));
    // A document, and a file cut short: noted with what they are, and never asked for again.
    assert.deepEqual([3, 4].map((n) => sheetOf(photos, n)), [null, null]);
    assert.deepEqual([3, 4].map((n) => readFileSync(join(dir, `${name(n)}.none`), 'utf8')), ['another kind of file', 'a PNG that does not decode']);
    assert.deepEqual(photos.stats().unread, { aw: 0, aq: 2, gc: 0 });
    const again = open();
    assert.deepEqual([1, 2, 3, 4].map((n) => !!sheetOf(again, n)), [true, true, false, false], 'known after a restart');
    assert.deepEqual([again.stats().unread.aq, asked.length, says.length], [2, 4, 2]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the photos of PLC Auction's cars come from the extension: the first one stays, and that house is never asked for one", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const asked: string[] = [];
    const download = async (url: string) => {
      asked.push(url);
      return { status: 200, data: painted(carLike(GRID_W * GRID_H)) };
    };
    const open = () => createPhotos(dir, () => ['https://cdn.example/7/[w]x[h].jpg'], () => {}, download);
    const id = 41_000_700_001;
    const photos = open();
    assert.equal(photos.spotOfPl(id), null);
    assert.equal(photos.keepSent('pl', id, paintedPng(carLike(GRID_W * GRID_H))), false, 'a picture that is no JPEG is not kept');
    assert.equal(photos.spotOfPl(id), null);
    assert.equal(photos.keepSent('pl', id, painted(carLike(GRID_W * GRID_H))), true);
    const { sheet } = photos.spotOfPl(id)!;
    const name = sheet.slice('photos/lot/'.length);
    assert.match(name, /^pl-41000700001-[0-9a-f]{10}\.jpg$/);
    assert.ok(await photos.get(name));
    assert.equal(photos.keepSent('pl', id, painted(COMING_SOON)), true);
    assert.equal(photos.spotOfPl(id)!.sheet, sheet);
    // After a restart it is still there; another name is no photo, and nothing is asked for.
    const again = open();
    assert.equal(again.spotOfPl(id)!.sheet, sheet);
    assert.equal(await again.get('pl-41000700001-0123456789.jpg'), null);
    again.prefetch([sheet, 'photos/lot/pl-41000700002-0123456789.jpg']);
    await new Promise((ok) => setTimeout(ok, 20));
    assert.deepEqual([asked, again.stats().sent, photos.stats().sent], [[], 0, 1]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the small photo a list of Copart shows of a car stands until the larger one of its own page comes", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-photos-'));
  try {
    const open = () => createPhotos(dir, () => [], () => {}, async () => ({ status: 404, data: new Uint8Array() }));
    const grid = carLike(GRID_W * GRID_H);
    const [little, large] = [painted(grid, 0, 96), painted(grid, 10)];
    const lot = 70_000_001;
    const photos = open();
    const name = (p = photos) => p.spotOfCp(lot)?.sheet.slice('photos/lot/'.length);
    assert.deepEqual([name(), photos.small('cp', lot)], [undefined, false]);
    assert.equal(photos.keepSent('cp', lot, little), true);
    const first = name()!;
    assert.match(first, /^cp-70000001-s[0-9a-f]{10}\.jpg$/);
    assert.deepEqual([photos.small('cp', lot), photos.spotOfPl(lot)], [true, null], 'the same number at another house is another car');
    assert.ok(await photos.get(first), 'at the shape the site shows them');
    // Another small one changes nothing; after a restart it is known for what it is.
    assert.equal(photos.keepSent('cp', lot, painted(grid, 20, 96)), true);
    assert.deepEqual([name(), open().small('cp', lot)], [first, true]);
    assert.equal(photos.keepSent('cp', lot, large), true);
    assert.match(name()!, /^cp-70000001-[0-9a-f]{10}\.jpg$/);
    assert.deepEqual([photos.small('cp', lot), readdirSync(dir)], [false, [name()]], 'the small one is gone');
    assert.equal(await photos.get(first), null);
    // The larger one stays, whatever comes.
    const kept = name();
    for (const other of [little, painted(grid, 30)]) assert.equal(photos.keepSent('cp', lot, other), true);
    assert.equal(name(), kept);
    // Both there, as after a stop between the two: the larger one.
    writeFileSync(join(dir, first), little);
    const again = open();
    assert.deepEqual([name(again), again.small('cp', lot)], [kept, false]);
    // The small one goes with the time, and the other keeps its address.
    const now = Date.now() + 90 * 86_400_000;
    await again.sweep([`photos/lot/${kept}`], false, now);
    assert.deepEqual([readdirSync(dir), name(again)], [[kept], kept]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the photos of the cars the site no longer shows go after a few days; at once when the disk is short of room', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raynlens-sweep-'));
  try {
    const jpeg = painted(carLike(GRID_W * GRID_H));
    const now = Date.parse('2027-01-20T08:00:00Z');
    const put = (name: string, daysAgo: number) => {
      writeFileSync(join(dir, name), name.endsWith('.jpg') ? jpeg : name.endsWith('.none') ? 'a document' : '');
      const at = now / 1000 - daysAgo * 86_400;
      utimesSync(join(dir, name), at, at);
    };
    const n = (id: number, house = '') => `${house}${id}-0123456789.jpg`;
    put(n(1), 20); // shown
    put(n(2), 20); // gone for long
    put(n(3), 1); // gone since yesterday
    put(n(4, 'mh-'), 20); // gone for long
    put(n(5, 'pl-'), 20); // gone, but it cannot be downloaded again
    put(n(6, 'pl-'), 90);
    put(n(10, 'cp-'), 20); // the same
    put(n(11, 'cp-').replace('-0', '-s0'), 90);
    put(`${n(7, 'mh-')}.soon`, 20); // a note takes no room
    put(`${n(8, 'aw-')}.none`, 90);
    put(`${n(9)}.part`, 1); // half made by a stop
    put('something-else.txt', 90);
    const asked: string[] = [];
    const url = 'https://cdn.example/media/two/[w]/[h]/a.jpg';
    const photos = createPhotos(dir, () => [url], () => {}, async (u) => (asked.push(u), { status: 200, data: jpeg }));
    assert.ok(photos.spotOfPl(6));

    let r = await photos.sweep([`photos/lot/${n(1)}`], false, now);
    assert.deepEqual(readdirSync(dir).sort(), [n(1), n(3), `${n(7, 'mh-')}.soon`, n(5, 'pl-'), n(10, 'cp-'), 'something-else.txt'].sort());
    assert.deepEqual([r.removed, r.kept, r.size], [6, 5, 4 * jpeg.length]);
    assert.ok(photos.spotOfCp(10) && !photos.spotOfCp(11));
    assert.equal(photos.spotOfPl(6), null, 'no address for a photo that is gone');
    assert.ok(photos.spotOfPl(5));
    // One shown is noted as seen today: it stays a few days once its car is gone.
    assert.equal(Math.round(statSync(join(dir, n(1))).mtimeMs), now);
    r = await photos.sweep([], false, now + 2.5 * 86_400_000);
    assert.ok(existsSync(join(dir, n(1))));
    assert.equal(existsSync(join(dir, n(3))), false);
    r = await photos.sweep([], true, now + 2.5 * 86_400_000 + 1000);
    assert.equal(existsSync(join(dir, n(1))), false, 'at once, when room is short');
    assert.ok(existsSync(join(dir, n(5, 'pl-'))), 'but not one that cannot be had again');

    // A photo that went is downloaded again when someone looks at it (a purchase keeps its car's photo).
    const spot = photos.spotOf({ id: 2, image: url, detail: null } as LotRow)!;
    assert.ok(await photos.get(spot.sheet.slice('photos/lot/'.length)));
    assert.equal(asked.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
