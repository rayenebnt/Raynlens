import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminFee, cityOf, dubaiTime, fromBid, fromDetail, fromListItem, htmlText, isCar, NOT_A_CAR, parseAmount, parseFees, specsOf } from '../src/normalize.ts';
import type { RawDetail } from '../src/types.ts';

test('amounts as the site writes them', () => {
  assert.equal(parseAmount('42,400'), 42400);
  assert.equal(parseAmount('300'), 300);
  assert.equal(parseAmount(' N/A'), null);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount(undefined), null);
  assert.equal(parseAmount(1500), 1500);
});

test('Dubai times become UTC', () => {
  assert.equal(dubaiTime('2026-12-22T18:00:00'), '2026-12-22T14:00:00.000Z');
  assert.equal(dubaiTime('2026-12-22T18:00'), '2026-12-22T14:00:00.000Z');
  assert.equal(dubaiTime('2026-12-17T01:19:36+04:00'), '2026-12-16T21:19:36.000Z');
  assert.equal(dubaiTime('2026-12-22T14:00:00Z'), '2026-12-22T14:00:00.000Z');
  assert.equal(dubaiTime('22 Dec, 06:00 PM'), null);
  assert.equal(dubaiTime(null), null);
});

test('a list item', () => {
  const lot = fromListItem({
    Id: 1001,
    Title: ' 2018  Example Wagon ',
    Year: 2018,
    Odometer: 125884,
    Tags: [{ TagName: 'Odometer', Title: '125,884 Km' }, { TagName: 'Imported' }, { TagName: 'Salvage' }, { TagName: 'Wrong Odometer Reading' }],
    CurrentPriceStr: '15,000',
    Bids: 3,
    EndDate: '2026-12-22T18:00:00',
    MinIncrement: 100,
    MainImage: 'https://cdn.example.com/media/x/t_,w_[w],h_[h]/images.jpg',
  });
  assert.equal(lot.title, '2018 Example Wagon');
  assert.equal(lot.specs, 'imported');
  assert.deepEqual(lot.flags, ['salvage', 'wrong_odometer']);
  assert.equal(lot.price, 15000);
  assert.equal(lot.endsAt, '2026-12-22T14:00:00.000Z');
  assert.equal(lot.url, 'https://www.emiratesauction.com/auctions/vehicles/1001/4');
});

test('a list item without odometer, year or tags', () => {
  const lot = fromListItem({ Id: 7, Title: 'Trailer', Year: 0, Odometer: 0, OdometerStr: ' N/A', Tags: [{ TagName: 'GCC specs' }] });
  assert.equal(lot.year, null);
  assert.equal(lot.odometerKm, null);
  assert.equal(lot.specs, 'gcc');
  assert.equal(lot.price, null);
  assert.equal(lot.bids, 0);
});

test('a live bid keeps the lot fields and nothing about the bidder', () => {
  const b = fromBid({
    itemId: 680728,
    auctionType: 4,
    currentPrice: '4600',
    bids: 39,
    endDate: '2026-12-18T18:00:00',
    endDateTimeStamp: 1797602400,
    approved: 0,
    messageId: null,
  });
  assert.deepEqual(b, { id: 680728, price: 4600, bids: 39, endsAt: '2026-12-18T14:00:00.000Z', approved: 0 });
  assert.equal(fromBid({ auctionType: 4 }), null);
});

const TERMS = `Administrative fee plus VAT applies to each item as follows: 200 AED for sale price up to 500 AED,
350 AED for sale price between 501 AED and 1,000 AED, 700 AED for sale price between1 ,001 AED and 5,000 AED,
1,500 AED for sale price between 100,001 AED and 150,000 AED, 1% of sale price for 150,001 AED or above.
Fees of 100 AED for each delay may apply. AED 100 loading/unloading fees will be applied for each car.
The buyer bears 200 dirhams of possession issuance fees.`;

test('fees read from the terms', () => {
  const fees = parseFees(TERMS);
  assert.deepEqual(fees.admin, [
    { min: 0, max: 500, fee: 200, percent: null },
    { min: 501, max: 1000, fee: 350, percent: null },
    { min: 1001, max: 5000, fee: 700, percent: null },
    { min: 100001, max: 150000, fee: 1500, percent: null },
    { min: 150001, max: null, fee: null, percent: 1 },
  ]);
  assert.equal(fees.loading, 100);
  assert.equal(fees.possession, 200);
  assert.equal(fees.latePerDay, 100);
  assert.equal(adminFee(400, fees.admin), 200);
  assert.equal(adminFee(4000, fees.admin), 700);
  assert.equal(adminFee(200000, fees.admin), 2000);
  assert.equal(adminFee(50000, fees.admin), null, 'a price no tier covers');
  assert.deepEqual(parseFees('No fee written here.').admin, []);
});

test('HTML terms to text', () => {
  assert.equal(htmlText('<div><p>One &amp; two</p><p>Three&#39;s</p></div>'), "One & two\nThree's");
});

test('a lot page', () => {
  const raw: RawDetail = {
    Data: {
      Id: 1001,
      Country: 'United States',
      CarType: 'Station Wagons',
      ApplyVat: true,
      Yard: { ParkingName: 'Yard A', Latitude: '25.169024', Longitude: '55.364689' },
      Sections: [
        {
          ViewTypeId: 1,
          OptionGroups: [
            { Title: 'Important Notes', Options: [{ Title: 'USA Imported' }] },
            { Title: 'Options', Options: [{ Title: 'Automatic Gear' }] },
            { Title: 'Additional Features & Details', Options: [{ Title: 'Brand New' }] },
            { Title: 'Defects', Options: [{ Title: 'not working' }] },
            { Title: 'Service History', Options: [{ Title: 'Full dealer history' }] },
            { Title: 'Others', Options: [{ Title: 'To be Sold As Is Where Is' }] },
          ],
        },
        {
          ViewTypeId: 2,
          OptionGroups: [
            { Title: 'Make', Value: 'Example' },
            { Title: 'Model', Value: 'Wagon' },
            { Title: 'Trim', Value: '' },
            { Title: 'Vin#', Value: '1C4PJMCB0JD000000' },
            { Title: 'Exterior', Value: 'White' },
            { Title: 'Exterior', Value: ' ' },
            { Title: 'Fuel Type', Value: ' ' },
            { Title: 'Odometer', Value: '22,499 Km' },
            { Title: 'Cylinders', Value: '6' },
          ],
        },
        { ViewTypeId: 3, OptionGroups: [{ Title: 'Inspection Report', Link: 'https://cdn.example.com/report.pdf' }] },
        { ViewTypeId: 5, OptionGroups: [{ Title: 'Full Front View', Images: [{ ImageLink: 'https://cdn.example.com/1.jpg' }] }, { Title: 'Keys', Images: [] }] },
        { ViewTypeId: 7, TermsRefined: `<p>${TERMS}</p>` },
      ],
    },
    DepositConfig: { Percentage: 20, Online_Percentage: 20, Online_MinDeposit: 3000, Online_MaxDeposit: 200000 },
  };
  const d = fromDetail(raw);
  assert.equal(d.make, 'Example');
  assert.equal(d.model, 'Wagon');
  assert.equal(d.trim, null);
  assert.equal(d.vin, '1C4PJMCB0JD000000');
  assert.equal(d.exteriorColor, 'White');
  assert.equal(d.origin, 'United States');
  assert.equal(d.bodyType, 'Station Wagons');
  assert.equal(d.fuel, null, 'a blank value is no value');
  assert.deepEqual(d.notes, ['USA Imported']);
  assert.deepEqual(d.options, ['Automatic Gear', 'Brand New']);
  assert.deepEqual(d.defects, ['not working']);
  assert.deepEqual(d.conditions, ['To be Sold As Is Where Is']);
  assert.deepEqual(d.otherHighlights, { 'Service History': ['Full dealer history'] }, 'a group the reader does not know is kept');
  assert.deepEqual(d.otherSpecs, { Cylinders: '6' }, 'a specification the reader does not know is kept; the odometer comes from the list');
  assert.equal(d.vat, true);
  assert.equal(d.depositPercent, 20);
  assert.equal(d.depositMin, 3000);
  assert.equal(d.depositMax, 200000);
  assert.deepEqual(d.yard, { name: 'Yard A', lat: 25.169024, lon: 55.364689 });
  assert.deepEqual(d.photos, [{ title: 'Full Front View', url: 'https://cdn.example.com/1.jpg' }]);
  assert.equal(d.inspectionReport, 'https://cdn.example.com/report.pdf');
  assert.equal(d.fees.admin.length, 5);
});

test('the yard gives the emirate, the notes give the specs, and only cars are kept', () => {
  assert.equal(cityOf('DOF Al Ain'), 'alain');
  assert.equal(cityOf('ITC Al Ain Yard - Mawaqif'), 'alain');
  assert.equal(cityOf('ITC Khalifa Yard- Mawaqif'), 'abudhabi');
  assert.equal(cityOf('DOF Baniyas West AUH'), 'abudhabi');
  assert.equal(cityOf('Emirates Parkings - Awir'), 'dubai');
  assert.equal(cityOf('Emirates Auction - Ras Al Khor'), 'dubai');
  assert.equal(cityOf('Municipality of Ajman'), 'ajman');
  assert.equal(cityOf('UAQ Police - Falaj Al Mualla'), 'uaq');
  assert.equal(cityOf('Somewhere else'), null);
  assert.equal(cityOf(null), null);

  assert.equal(specsOf(null, ['USA Imported'], []), 'us');
  assert.equal(specsOf('gcc', ['Canada Imported'], []), 'imported');
  assert.equal(specsOf('imported', [], []), 'imported');
  assert.equal(specsOf(null, [], ['GCC Specifications']), 'gcc');
  assert.equal(specsOf(null, ['Without Documents'], []), null);

  for (const body of ['Saloon', 'Station Wagons', 'PICK-UP', 'Hatchback', 'VAN', 'Coupe', 'SUV', '']) assert.equal(NOT_A_CAR.test(body), false, body);
  for (const body of ['Motorbike', 'Heavy Bus', 'Light bus', 'Heavy Truck', 'Flat bed Trailer', 'Generators', 'Boat', 'Jet Ski', 'Skid Steer Loader', 'Concrete Mixer', 'Concrete Pump', 'ROAD ROLLER', 'Walk Behind Roller', 'Sweeper', 'Tanker'])
    assert.equal(NOT_A_CAR.test(body), true, body);
  // before the lot page is read, the title and the make tell
  const lot = (title: string, make: string | null = null, model: string | null = null) => ({ body: null, title, make, model });
  for (const l of [
    lot('2008 Toyota Land Cruiser', 'Toyota', 'Land Cruiser'),
    lot('2015 Dodge Grand Caravan'),
    lot('2012 Rolls Royce Ghost', 'Rolls Royce'),
    lot('2009 Toyota Camry - Scrap no document'),
    lot('2019 Mitsubishi Pajero', 'Mitsubishi', 'Pajero'),
    lot('2016 Daihatsu Sirion', 'Daihatsu', 'Sirion'),
    lot('2015 Isuzu D-Max', 'Isuzu', 'D-Max'),
    lot('2015 Isuzu MUX', 'Isuzu', 'MUX'),
    lot('2018 Toyota Hiace', 'Toyota', 'Hiace'),
    lot('2014 Nissan Urvan', 'Nissan', 'Urvan'),
    lot('2019 Chevrolet Silverado 2500HD', 'Chevrolet', 'Silverado'),
    lot('2021 Peugeot 3008', 'Peugeot', '3008'),
    lot('2016 Ford Transit Cargo', 'Ford', 'Transit Cargo'),
    lot('2015 Mercedes C 250', 'Mercedes', 'C 250'),
    lot('Kia Rio - Scrap no document', 'Kia', 'Rio'),
    lot('PickUp - Scrap no document', 'Pick-Up'),
    lot('2012 Morgan', 'Morgan'),
    lot('2020 Subaru Baja', 'Subaru', 'Baja'),
    lot('2020 Nissan Pulsar', 'Nissan', 'Pulsar'),
    // Pick-ups that their house calls trucks.
    { ...lot('2020 Ford F-150', 'Ford', 'F-150'), body: 'Truck' },
    { ...lot('2020 Ford F150 - Raptor', 'Ford', 'F150 - Raptor'), body: 'TRUCK' },
    { ...lot('2020 Ram 1500', 'Ram', '1500'), body: 'Light Truck' },
    { ...lot('2020 Toyota Tundra', 'Toyota', 'Tundra'), body: 'Crew Cab Truck' },
    { ...lot('2020 Mitsubishi', 'Mitsubishi'), body: 'Pickup Truck' },
    lot('2024 Tesla Cybertruck', 'Tesla', 'Cybertruck'),
    // One with two rows of seats has six at most.
    { ...lot('2020 Mitsubishi', 'Mitsubishi'), body: 'PICK-UP', seats: '5' },
    { ...lot('2020 Example Pickup', 'Example', 'Pickup'), body: 'PICK-UP', seats: '6' },
    { ...lot('2020 Mitsubishi', 'Mitsubishi'), body: 'PICK-UP', seats: null },
    { ...lot('2020 Toyota', 'Toyota'), body: 'Station Wagons', seats: '7' },
  ])
    assert.equal(isCar(l), true, l.title);
  for (const l of [
    lot('Jet Ski + Trolley - Scrap no document'),
    lot('2009 Honda Motorbike', 'Honda', 'Motorbike'),
    lot('2007 ATV', 'ATV'),
    lot('2016 Scania P 380', 'Scania'),
    lot('Sea Scooter', 'Sea Scooter'),
    lot('2015 Howo 371', 'Howo', '371'),
    lot('2005 Mitsubishi Canter', 'Mitsubishi', 'Canter'),
    lot('2010 Isuzu NPR', 'Isuzu', 'NPR'),
    lot('2010 Isuzu NHR', 'Isuzu', 'NHR'),
    lot('2010 Isuzu FVR 34', 'Isuzu', 'FVR 34'),
    lot('2010 Isuzu Elf', 'Isuzu', 'Elf'),
    lot('2012 Hyundai HD 65', 'Hyundai', 'HD 65'),
    lot('2002 Daihatsu Delta', 'Daihatsu', 'Delta'),
    lot('1998 Nissan Diesel MK210', 'Nissan Diesel', 'MK210'),
    lot('2014 Iveco Daily', 'Iveco', 'Daily'),
    lot('Caravan - Scrap no document', 'Caravan'),
    lot('2018 Harley Davidson', 'Harley Davidson'),
    lot('2015 Honda CBR 600', 'Honda', 'CBR 600'),
    lot('2008 Suzuki GSX-R', 'Suzuki', 'GSX-R'),
    lot('2010 Mercedes 1844', 'Mercedes', '1844'),
    lot('2012 Ford Cargo 1826', 'Ford', 'Cargo 1826'),
    lot('Electric Stacker', 'Electric Stacker'),
    lot('2012 Road Cleaning Machine', 'Road Cleaning Machine'),
    lot('Grass Cutting Machine - Scrap no document', 'Grass Cutting Machine'),
    { ...lot('2012 Hyster', 'Hyster'), body: 'Fork lift' },
    { ...lot('2012 Toyota', 'Toyota'), body: 'Fork lift' },
    lot('2012 Ausa', 'Ausa'),
    lot('Yamaha', 'Yamaha'),
    lot('2020 Baja Pulsar', 'Baja', 'Pulsar'),
    lot('2020 Bajaj', 'Bajaj'),
    { ...lot('2020 Moto Guzzi GT', 'Moto Guzzi', 'GT'), body: 'Van' },
    { ...lot('2020 Example Bike', 'Example Bike'), body: 'Saloon' },
    // Trucks, whatever else is said of them.
    { ...lot('2020 Hyundai Porter 2', 'Hyundai', 'Porter 2'), body: 'Truck' },
    { ...lot('2020 Ram 5500', 'Ram', '5500'), body: 'Truck' },
    { ...lot('2020 Ford F-650', 'Ford', 'F-650'), body: 'Truck' },
    { ...lot('2020 Ford F-350', 'Ford', 'F-350'), body: 'Heavy Truck' },
    { ...lot('2020 Isuzu', 'Isuzu'), body: 'Tow Truck' },
    { ...lot('2020 Mitsubishi', 'Mitsubishi'), body: 'PICK-UP', seats: '7' },
    // Several things in one lot, or scrap no name tells.
    lot('12 Bicycles - Scrap no document', null, '12 Bicycles'),
    lot('7 Scrap Vehicles - Scrap no document', null, '7 Scrap Vehicles'),
    lot('3 Engines - Scrap no document', null, '3 Engines'),
    lot('Scrap Vehicles - Scrap no document', null, 'Scrap Vehicles'),
    { ...lot('Scrap - Scrap no document', 'Scrap'), body: 'Saloon' },
    { ...lot('- Scrap no document'), body: 'Saloon' },
  ])
    assert.equal(isCar(l), false, l.title);
});
