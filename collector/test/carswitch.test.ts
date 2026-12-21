import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARSWITCH_KSA, carsOfPage, fromCarSwitch, SAR_TO_AED } from '../src/carswitch.ts';

/** A search page as the site streams it to the browser: its data in `self.__next_f.push` chunks, each car twice. */
const page = (cars: object[], total: number) => {
  const data = `0:["$","div",null,{"total":${total},"cars":${JSON.stringify(cars)}}]\n1:{"related":${JSON.stringify(cars)}}`;
  const half = Math.floor(data.length / 2);
  const chunk = (s: string) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  return `<!DOCTYPE html><html><body><div>Used cars</div>${chunk(data.slice(0, half))}${chunk(data.slice(half))}</body></html>`;
};

const car = {
  id: '900091', make: 'nissan', model: 'patrol', price: 125_000, monthlyPrice: 1_960, cover_image: 'https://example.com/p.jpg',
  gallery_images: '$43', year: 2022, mileage: 41_600, country: 'uae', color: 'white', city: 'abudhabi', regionalSpecs: 'gcc',
  listingType: 'safe_switch', crossedPrice: 130_000, cylinders: 'i6', engineSize: '4.8', variant: 'Super Safari ', status: 'published',
  carType: 'used', sellerPhone: '000',
};

test('the cars of a CarSwitch search page, each once, with their fields only', () => {
  const other = { ...car, id: '929171', make: 'mitsubishi', model: 'montero-sport', regionalSpecs: 'american', city: 'dubai' };
  const { cars, total } = carsOfPage(page([car, other], 2_637));
  assert.equal(total, 2_637);
  assert.deepEqual(cars.map((c) => c.id), ['900091', '929171'], 'each car once');
  assert.deepEqual(Object.keys(cars[0] ?? {}).sort(), [
    'carType', 'city', 'country', 'crossedPrice', 'cylinders', 'engineSize', 'id', 'listingType', 'make', 'mileage', 'model', 'price',
    'regionalSpecs', 'status', 'variant', 'year',
  ], 'no photo, no seller, no finance offer');
  assert.deepEqual(carsOfPage('<html><body>Down for maintenance</body></html>'), { cars: [], total: null });
});

test('a CarSwitch car as the collector keeps it', () => {
  assert.deepEqual(fromCarSwitch(car), {
    source: 'carswitch',
    id: '900091',
    make: 'NISSAN',
    model: 'PATROL',
    year: 2022,
    variant: 'Super Safari • 4.8 L',
    fuel: null,
    km: 41_600,
    price: 125_000,
    priceBefore: 130_000,
    specs: 'gcc',
    city: 'Abu Dhabi',
    siteStatus: 'published',
    url: 'https://carswitch.com/abudhabi/used-car/nissan/patrol/2022/900091',
    image: null,
  });
  assert.equal(fromCarSwitch({ ...car, regionalSpecs: 'american' })?.specs, 'imported');
  assert.equal(fromCarSwitch({ ...car, make: 'land-rover', model: 'range-rover-sport' })?.model, 'RANGE ROVER SPORT');
  assert.equal(fromCarSwitch({ ...car, crossedPrice: 0 })?.priceBefore, null);
  assert.equal(fromCarSwitch({ ...car, carType: 'new' }), null, 'a new car');
  assert.equal(fromCarSwitch({ ...car, country: 'ksa' }), null, 'a car of another country');
  assert.equal(fromCarSwitch({ ...car, model: '' }), null);
});

test('a CarSwitch car in Saudi Arabia: its price in AED, Saudi specs as GCC, its page on the Saudi site', () => {
  const saudi = { ...car, id: '900123', make: 'geely', model: 'coolray', price: 34_000, crossedPrice: 36_000, year: 2021, mileage: 88_000,
    country: 'ksa', city: 'al-khobar', regionalSpecs: 'saudi', variant: 'Turbocharged', engineSize: '1.5' };
  assert.deepEqual(fromCarSwitch(saudi, CARSWITCH_KSA), {
    source: 'carswitch_ksa',
    id: '900123',
    make: 'GEELY',
    model: 'COOLRAY',
    year: 2021,
    variant: 'Turbocharged • 1.5 L',
    fuel: null,
    km: 88_000,
    price: Math.round(34_000 * SAR_TO_AED),
    priceBefore: Math.round(36_000 * SAR_TO_AED),
    specs: 'gcc',
    city: 'Al Khobar',
    siteStatus: 'published',
    url: 'https://ksa.carswitch.com/en/al-khobar/used-car/geely/coolray/2021/900123',
    image: null,
  });
  assert.equal(Math.round(37_500 * SAR_TO_AED), 36_725, 'riyals to dirhams, both pegged to the dollar');
  assert.equal(fromCarSwitch({ ...saudi, regionalSpecs: 'gcc' }, CARSWITCH_KSA)?.specs, 'gcc');
  assert.equal(fromCarSwitch({ ...saudi, regionalSpecs: 'american' }, CARSWITCH_KSA)?.specs, 'imported');
  assert.equal(fromCarSwitch({ ...saudi, city: 'riyadh' }, CARSWITCH_KSA)?.city, 'Riyadh');
  assert.equal(fromCarSwitch(saudi), null, 'a Saudi car is no car of the UAE site');
  assert.equal(fromCarSwitch(car, CARSWITCH_KSA), null, 'nor a UAE car one of the Saudi site');
});
