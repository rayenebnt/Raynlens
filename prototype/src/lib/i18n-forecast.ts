// Text of a forecast (lib/lot.ts ForecastUsed): a car without two identical cars for sale, or without a mileage to trust,
// valued from the closest cars of its model. {src} is the publisher of the average prices, linked to its study: its licence
// asks for the credit. The English, which i18n-en.ts gathers.

export const EN_FORECAST = {
  // the first figure, in place of « Max bid »
  'fc.max': 'Forecast max bid',
  // under the figures, and in the extension's box: {what} is one of the next six, {cars} one of the next three
  'fc.from': 'Forecast from {what}, less {pct} to be safe.',
  'fc.cars': '{n|one:the only car of this model for sale|other:the # cars of this model for sale closest in age and mileage}',
  'fc.carsOld': '{n|one:the only listing of this model|other:the # closest listings of this model} (a few months old)',
  'fc.carsMix': 'the {n} closest listings of this model ({old|one:one|other:#} of them a few months old)',
  'fc.both': '{cars} and its average price in the UAE ({src})',
  'fc.avg': 'the average price of this model in the UAE ({src})',
  'fc.series': '{n|one:the only car|other:the # closest cars} of the same series for sale, with another engine',
  // why it is counted at the usual mileage for its age
  'fc.km.keys': 'Sold without a key, odometer not read: counted at {km}, usual at that age.',
  'fc.km.wrong': '{house} says its odometer is wrong: counted at {km}, usual at that age.',
  'fc.km.odd': 'The mileage given cannot be right: counted at {km}, usual at that age.',
  'fc.km.none': 'Mileage not given: counted at {km}, usual at that age.',
  // under the resale value, in the small boxes and the sum
  'fc.hint': 'forecast, {n|one:# listing|other:# close listings}',
  'fc.hintBoth': 'forecast, {n|one:# listing|other:# listings} and average price',
  'fc.hintAvg': 'forecast, average price of the model',
  'fc.hintKm.keys': 'sold without a key',
  'fc.hintKm.wrong': 'wrong odometer',
  'fc.hintKm.odd': 'mileage unknown',
  'fc.hintKm.none': 'mileage unknown',
  // in the detail of the calculation: {what} is one of the next five
  'fc.how': '{what}, less {pct} to be safe. Range: {low} to {high}.',
  'fc.howCars': 'The middle of the prices of the {n} listings below, each brought to {year} and {km}',
  'fc.howOne': 'The price of the listing below, brought to {year} and {km}',
  'fc.howBoth':
    '{n|one:Halfway between that average price and the listing below,|other:The middle of that average price and the # listings below, each} brought to {year} and {km}',
  'fc.howAvg': 'That average price',
  'fc.howLower': 'The lower of two prices, too far apart to tell which is right, brought to {year} and {km}',
  'fc.howOld':
    '{n|one:One listing is|other:# listings are} a few months old: {n|one:its price is|other:their prices are} first lowered to the level of today.',
  'fc.compsCap': 'The closest listings',
  'fc.lockComps': '{n|one:The listing is|other:The # closest listings are} in the full analysis.',
  'vn.closest': 'No two identical cars are for sale: this is a forecast, with low confidence.',
  // on the method page
  'fc.me': 'Here, a forecast: {aed}.',
};

export type FcKey = keyof typeof EN_FORECAST;
