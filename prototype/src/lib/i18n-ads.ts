// Text of what the extension does on dubizzle and YallaMotor (extension/ads-page.ts, extension/panel/AdsView.tsx): the note
// it leaves for a moment on a page whose ads it read, and the side panel beside it. The script of those pages loads this
// file alone, without the rest of the texts. The English, which i18n-en.ts gathers.

export const EN_AD = {
  // the note on the page
  'ad.note': '{n|one:# ad added|other:# ads added} to Raynlens',
  // the side panel: what the page beside it gave
  'ad.t': 'Cars for sale on {site}',
  'ad.read': '{n|one:# ad on this page helps|other:# ads on this page help} price the auction cars.',
  'ad.new': '{n|one:# new|other:# new}',
  'ad.none': 'Open a list of used cars: Raynlens reads their prices on its own.',
  'ad.zero': 'No ad on this page can be used.',
  'ad.missing': 'This page does not exist on {site}: there is nothing to add here.',
  'ad.refused': '{site} did not show its page: it asks for a check, or is out of order.',
  'ad.down': 'Raynlens is not answering. It will try again shortly.',
  'ad.off': 'Reading is off: nothing is sent.',
  // the models whose ads help the most cars
  'ad.firstD': 'Their ads give the auction cars a price.',
  'ad.cars': '{n|one:# auction car|other:# auction cars} to price',
  'ad.seen': 'Opened',
  'ad.enough': 'Every model has enough ads for now.',
  'ad.all': 'All used cars on {site}',
  // its switch
  'ad.sw': 'Read the ads of the pages I open',
  'ad.swD': 'Price, year and mileage only. Nothing about you or the seller.',
  'ad.legal': 'Independent service, not affiliated with dubizzle or YallaMotor.',
  // the way there, from any other site, and from an auction car that waits for ads ({car}: its make and model)
  'ad.goT': 'Add cars to compare with',
  'ad.goD': 'Open the {car} for sale: Raynlens adds their prices to the comparison.',
} as const;

export type AdKey = keyof typeof EN_AD;
