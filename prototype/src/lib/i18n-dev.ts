// Text of « Développeur », the category of the extension's panel that feeds the Raynlens site, for its team alone
// (extension/panel/Developer.tsx). The English, which i18n-en.ts gathers.

export const EN_DV = {
  'dv.t': 'Developer',
  // without the team's code: the field to type it, and what the server says of it
  'dv.only': 'For the Raynlens team only.',
  'dv.code': 'Developer code',
  'dv.open': 'Open',
  'dv.wrong': 'This code is not the right one.',
  'dv.wait': 'Too many tries. Try again in an hour.',
  'dv.down': 'Raynlens is not answering. Try again in a moment.',
  'dv.gone': 'This code no longer works. Type the new one.',
  // with it: what this browser gives the site
  'dv.d': 'The site reads Emirates Auction, Marhaba, Al Wataneya and Gulf Cars by itself. The pages you open feed it too, for everyone: the cars of Al Qaryah, PLC Auction and Copart, and what follows.',
  'dv.hall': 'Send the live sales I open',
  'dv.hallD': "Al Qaryah and Copart: each lane is followed as long as its page stays open. Marhaba and Gulf Cars: the site follows by itself; with the page open, second by second, and with Gulf Cars' bids.",
  'dv.rooms': 'Sales followed: {rooms}',
  'dv.noRoom': 'No sale followed right now.',
  'dv.auto': 'Automatic opening',
  'dv.autoD': 'As each sale starts, its live page opens by itself in a background tab, which closes at the end.',
  'dv.autoAq': 'With the list of its cars, before the sale and during it.',
  'dv.autoGc': 'Its live room shows the bids only with your account there.',
  'dv.autoCp': 'One tab for each lane, opened one after the other. And its calendar, once or twice a day.',
  'dv.autoOn': 'Keep the computer on, the browser open and your account signed in on their site. Do not close these tabs during the sale.',
  'dv.autoWait': 'Page open, waiting for the sale: {rooms}',
  'dv.autoNone': 'No sale announced for now.',
  'dv.cal': 'Sale calendars',
  'dv.calD': 'Open them: the sales they announce are added to the site by themselves.',
  'dv.onSite': 'On the Raynlens site: {n} of {all}.',
  'dv.mhSales': '{n|one:The sale announced here is|other:The # sales announced here are} on the Raynlens site.',
  'dv.mhSale': '{day}, {time}: {n|one:# car|other:# cars}',
  'dv.mhSaleOf': '{day}, {time}: {n} of {all} cars',
  'dv.mhRest': '{n|one:The other one has no sale to come in the UAE, or is not a car.|other:The # others have no sale to come in the UAE, or are not cars.}',
  'dv.mhNew': '{n|one:# new car: the site reads it now.|other:# new cars: the site reads them now.}',
  'dv.mhNewSoon': '{n|one:# new car: the site reads it within 10 minutes.|other:# new cars: the site reads them within 10 minutes.}',
  'dv.mhNewSale': '{n|one:New sale: the site reads it now.|other:# new sales: the site reads them now.}',
  'dv.mhNewSaleSoon': '{n|one:New sale: the site reads it within 10 minutes.|other:# new sales: the site reads them within 10 minutes.}',
  'dv.mhAuto': 'The site reads Marhaba by itself, day and night. Last read: {n|zero:just now|one:# minute ago|other:# minutes ago}.',
  'dv.mhDown': 'The site has not been able to read Marhaba since {time}. It keeps trying by itself.',
  'dv.leave': 'Close the developer access',
} as const;

export type DvKey = keyof typeof EN_DV;
