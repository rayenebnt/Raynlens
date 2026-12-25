// Text of the one button that gathers the ads of dubizzle and YallaMotor (extension/panel/Gather.tsx). The English, which
// i18n-en.ts gathers.

export const EN_GA = {
  // before: what it does, and about how long it takes ({s}: the sites it opens)
  'ga.t': 'The ads in one click',
  'ga.d':
    'Raynlens opens the pages of dubizzle and YallaMotor for you, never one already seen. First for the cars with no price, then for those sold today or tomorrow.',
  'ga.go': 'Get the ads',
  'ga.time': 'About {n|one:# minute|other:# minutes}, in {s|one:a tab|other:two tabs} aside. You can go on browsing.',
  // once these are done: the other cars
  'ga.upto': 'The cars that matter first are done.',
  'ga.more': 'Go on with the other cars',
  'ga.nothing': 'Every useful page was opened in the last three days.',
  // while it goes on
  'ga.onT': 'Getting the ads',
  'ga.on': '{p|zero:Opening the first page|one:# page opened|other:# pages opened} · {n|zero:no new ad yet|one:# ad added|other:# ads added}',
  // beside a page that gives nothing
  'ga.next': 'Raynlens goes on to the next one by itself.',
  'ga.left': 'About {n|one:# minute|other:# minutes} left. Leave {s|one:the tab|other:the two tabs} open.',
  'ga.stop': 'Stop',
  'ga.line': 'Getting the ads: {n|one:# page|other:# pages} opened',
  // after ({a}, {b}: the auction cars that wait for ads, as it began and now)
  'ga.doneT': 'All done',
  'ga.overT': 'Stopped',
  'ga.added': '{n|zero:No new ad this time|one:# ad added|other:# ads added}.',
  'ga.cars': 'Auction cars short of ads: {a} before, {b} now.',
  'ga.again': 'Go on',
  // a site that gives no more pages
  'ga.check': '{site} asks for a check. Open the site yourself, then start again.',
  'ga.rest': '{site} refuses more pages for now. Nothing is lost: you can go on at {time}.',
  'ga.dry': '{site} gave no more ads: Raynlens stopped there.',
  'ga.down': 'Raynlens is not answering. Try again in a moment.',
  // the short list under it
  'ga.own': 'Pick a model myself',
} as const;

export type GaKey = keyof typeof EN_GA;
