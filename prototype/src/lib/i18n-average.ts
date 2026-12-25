// Text of a value that rests on the average price of the car's model in the UAE (lib/lot.ts AverageUsed): fewer than two
// identical cars are for sale. {src} is the publisher's name, linked to its study: its licence asks for the credit. The
// English, which i18n-en.ts gathers.

export const EN_AVERAGE = {
  // under the verdict's figures, and in the extension's box
  'av.from': 'From the average price of this model in the UAE ({src}).',
  'av.from1': 'From 1 identical car for sale and the average price of this model in the UAE ({src}).',
  'av.note': 'Treat this value with care.',
  // under the resale value, in the small boxes and the sum
  'av.hint': 'average price of the model',
  'av.hint1': '1 identical car, average price',
  // in the detail of the calculation
  'av.how': 'Average price in the UAE, {name} {year}: {price}, for about {km}. Brought to the {to} of this car: {aed}.',
  'av.howNear': 'Average price in the UAE, {name} {years}, brought to {year}: {price}, for about {km}. Brought to the {to} of this car: {aed}.',
  'av.count':
    '{n|zero:No identical car is for sale.|other:Only one identical car is for sale: the value is halfway between its price and this average price.} Range: {low} to {high}.',
  'av.src': 'Average price: {src} ({lic}), at least {n} listings, {date}.',
  'av.and': '{a} and {b}',
  'vn.average': 'An average price takes no account of the version or the condition: low confidence.',
  // on the method page, and at the foot of every page
  'av.me': 'Here, from the average price of the model: {aed}.',
  'av.srcT': 'Average prices',
  'av.srcD': 'The average price of each model and year in the UAE, published by {src} ({lic}). Used when fewer than two identical cars are for sale.',
  'av.foot': 'Average prices by model: {src} ({lic}).',
};

export type AvKey = keyof typeof EN_AVERAGE;
