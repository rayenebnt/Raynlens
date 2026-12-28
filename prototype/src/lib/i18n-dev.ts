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
  'dv.d': 'The pages you open feed the site, for everyone: the cars of Al Qaryah, PLC Auction and Copart, and what follows.',
  'dv.hall': 'Send the live sales I open',
  'dv.hallD': 'Al Qaryah and Copart: each lane is followed as long as its page stays open. Marhaba: the site follows by itself, every 10 seconds; with the page open, second by second.',
  'dv.rooms': 'Sales followed: {rooms}',
  'dv.noRoom': 'No sale followed right now.',
  'dv.auto': 'Automatic opening',
  'dv.autoD': 'As each sale starts, its live room opens by itself in a background tab, which closes at the end.',
  'dv.autoAq': 'With the list of its cars, before the sale and during it.',
  'dv.autoOn': 'Keep the computer on, the browser open and your account signed in on their site. Do not close that tab during the sale.',
  'dv.autoWait': 'Room open, waiting for the sale: {rooms}',
  'dv.cal': "Al Qaryah's sales",
  'dv.calD': 'Open their calendar: the sales it announces are added to the site by themselves.',
  'dv.onSite': 'On the Raynlens site: {n} of {all}.',
  'dv.leave': 'Close the developer access',
} as const;

export type DvKey = keyof typeof EN_DV;
