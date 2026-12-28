import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyOf, PHOTO_HOUSES, refuses } from '../../prototype/src/extension/copy.ts';

// The copies of the cars' photos the team's browsers send: the extension's (photos.ts) and the iPhone's script's (phone/pictures.ts).

/** What of the photo shows in its copy, in its own pixels: from the left, from the top, how wide, how high. */
const shown = (house: 'pl' | 'cp', width: number, height: number) => {
  const { width: w, height: h, at } = copyOf(house, width, height)!;
  const scale = at[2] / width;
  assert.ok(Math.abs(at[3] / height - scale) < 1e-9, 'not stretched');
  return [0 - at[0] / scale, 0 - at[1] / scale, w / scale, h / scale].map(Math.round);
};

test("a photo is copied at the shape of the site's, its middle kept", () => {
  assert.deepEqual(copyOf('pl', 1280, 720), { width: 640, height: 360, at: [0, 0, 640, 360], quality: 0.75 });
  // Higher than that shape: as much goes at the top and at the foot; wider: at both sides.
  assert.deepEqual(shown('pl', 1280, 960), [0, 120, 1280, 720]);
  assert.deepEqual(shown('cp', 2000, 720), [360, 0, 1280, 720]);
  // Smaller than the copy: PLC Auction's is enlarged to it.
  assert.deepEqual([copyOf('pl', 320, 240)!.width, shown('pl', 320, 240)], [640, [0, 30, 320, 180]]);
});

test("the small photo of a list of Copart goes at its own size, for the site to know it small; an icon is no photo", () => {
  const small = copyOf('cp', 96, 72)!;
  assert.deepEqual([small.width, small.height, small.quality], [96, 54, 0.9]);
  assert.deepEqual(shown('cp', 96, 72), [0, 9, 96, 54]);
  assert.equal(copyOf('cp', 1280, 960)!.width, 640, 'a large one is made smaller');
  assert.equal(copyOf('cp', 48, 48), null);
  assert.equal(copyOf('pl', 120, 90), null);
});

test("only the photos of the house's own server are asked for, and a refusal is one", () => {
  assert.equal(PHOTO_HOUSES.cp.is('https://cs.copart.com/v1/some/folder/made-up_thb.jpg'), true);
  assert.equal(PHOTO_HOUSES.pl.is('https://img.plc.auction/made-up/1.jpg'), true);
  for (const url of ['https://example.com/made-up/1.jpg', 'https://cs.copart.com.example.com/1.jpg', 'http://cs.copart.com/1.jpg', null]) assert.equal(PHOTO_HOUSES.cp.is(url), false, String(url));
  assert.deepEqual([200, 401, 403, 404, 429, 500].filter(refuses), [401, 403, 429]);
});
