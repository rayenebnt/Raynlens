import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { shrink } from '../src/shrink.ts';

/** A made-up photo: red on its left half, blue on its right one. */
const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#0000ff' } }).composite([
    { input: { create: { width: Math.floor(width / 2), height, channels: 3, background: '#ff0000' } }, left: 0, top: 0 },
  ]);
/** The colour of a point, by the strongest of the three. */
const colourAt = async (data: Buffer, x: number, y: number) => {
  const [r = 0, g = 0, b = 0] = await sharp(data).extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  return r > g && r > b ? 'red' : b > g ? 'blue' : 'other';
};

test('a large photo is brought down to what Claude needs, whole; a small one stays as it is', async () => {
  const large = (await shrink(await photo(2_400, 1_600).jpeg().toBuffer()))!;
  assert.deepEqual([large.width, large.height, large.from], [800, 533, 2_400]);
  assert.equal((await sharp(large.data).metadata()).format, 'jpeg');
  const small = (await shrink(await photo(320, 180).jpeg().toBuffer()))!;
  assert.deepEqual([small.width, small.height, small.from], [320, 180, 320], 'never made larger');
  const png = (await shrink(await photo(1_000, 1_000).png().toBuffer()))!;
  assert.deepEqual([png.width, png.height], [600, 600]);
  assert.equal((await sharp(png.data).metadata()).format, 'jpeg', 'whatever it came as');
});

test('a photo taken with the phone on its side stands upright, and what the phone wrote beside it is left out', async () => {
  // Turned a quarter to the right when shown: what is on the left of the file is at the top.
  const turned = await photo(1_600, 1_200).withExif({ IFD0: { Copyright: 'made up' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const seen = (await shrink(turned))!;
  assert.deepEqual([seen.width, seen.height], [450, 600]);
  assert.equal(await colourAt(seen.data, 225, 20), 'red');
  assert.equal(await colourAt(seen.data, 225, 580), 'blue');
  const { exif, orientation } = await sharp(seen.data).metadata();
  assert.deepEqual([exif, orientation], [undefined, undefined]);
});

test('a file that is no photo is never looked at', async () => {
  assert.equal(await shrink(Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n')), null, 'a document');
  assert.equal(await shrink(Buffer.from('<html><body>not here</body></html>')), null, 'a page');
  assert.equal(await shrink(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')), null, 'a drawing');
  const cut = await photo(1_600, 1_200).jpeg().toBuffer();
  assert.equal(await shrink(cut.subarray(0, 200)), null, 'a photo cut at its start');
  assert.equal(await shrink(new Uint8Array()), null);
});
