// Text of the reminder of the sales in the hall (extension/remind.ts) and of the alert of the cars followed about to come up there
// (extension/passing.ts): the notifications the browser shows, and their block in the side panel; with it the names of those houses
// and halls, said everywhere else too. The extension's worker loads this file alone, without the rest of the texts. The English,
// which i18n-en.ts gathers.

export const EN_RM = {
  // the houses that sell in the hall, and their halls
  'h.mhShort': 'Marhaba',
  'h.aqShort': 'Al Qaryah',
  'h.gcShort': 'Gulf Cars',
  'h.cpShort': 'Copart',
  'h.sajaa': 'Al Sajaa (Sharjah)',
  'h.ind2': 'Industrial Area 2 (Sharjah)',
  'h.haraj': 'Souq Al Haraj (Sharjah)',
  'h.dic': 'Dubai Industrial City',
  'h.courts': 'Banks and courts',
  // the notification: its title as the sale starts, or once it is under way (short: a browser cuts it at about 40 letters)
  'rm.starts': '{house}: the sale is starting',
  'rm.on': '{house}: sale under way',
  // its first line
  'rm.cars': '{n|one:# car|other:# cars}',
  'rm.since': 'Since {time}, UAE time',
  // then what a click opens: the live room, or Al Qaryah's sales while the number of the room is not known (extension/way.ts); the
  // page is left open by the team, whose browsers feed the site (extension/dev.ts)
  'rm.room': 'Click to open the live room.',
  'rm.site': 'Click to open the site, then its green “Join Auction” button.',
  'rm.goRoom': 'Click to open the live room, then leave the page open.',
  'rm.goSite': 'Click to open the site, then its green “Join Auction” button. Leave the room open.',
  'rm.openRoom': 'Open the live room',
  'rm.openSite': 'Open the site',
  'rm.sampleT': 'Example · {title}',
  // the live rooms that open by themselves, for the team (extension/opening.ts): something is wrong with one
  'op.t': '{house}: the live room does not show',
  'op.away': 'The site may ask you to sign in. Look at the tab already open: the rest happens by itself.',
  'op.empty': 'Look at the tab already open: the site may ask something of you.',
  'op.refused': 'The site turns the page down. Open the room yourself.',
  'op.unknown': 'Its address is not known yet. Open the room yourself.',
  'op.see': 'See the tab',
  'op.cpT': '{house}: the sale does not show',
  'op.refusedCp': 'The site turns the page down. Open the sale yourself.',
  'op.lanesT': '{house}: lanes to add',
  'op.lanes': 'In the tab already open, click “+ Add Auction” and add the other lanes of the sale.',
  'op.closedT': '{house}: live room closed',
  'op.closed': 'Its tab was closed: Raynlens no longer follows this sale.',
  'op.closedGc': 'Its tab was closed: Raynlens still follows this sale, but without the bids.',
  'op.reopen': 'Open it again',
  'op.closedCpT': '{house}: lane closed',
  'op.closedCp': 'Its tab was closed: Raynlens no longer follows that lane.',
  'op.reopenCp': 'Open the lane again',
  'op.carsT': '{house}: cars missing',
  'op.cars': 'Raynlens has none of the cars of this sale. Open their list on the site.',
  // the side panel
  'rm.t': 'Hall sale reminder',
  'rm.d': 'A notification as each Marhaba, Al Qaryah or Gulf Cars hall sale starts.',
  'rm.next': 'Next: {house}, {when} (UAE time)',
  'rm.none': 'No hall sale announced for now.',
  'rm.sample': 'See an example',
  'rm.hint': "Nothing shows? Allow your browser's notifications in your computer's settings.",
  // a car followed is about to come up: its title, short too, then its max bid, the hall, and its pause
  'ps.in': '{n|one:Next up|other:In # cars}: {name}',
  'ps.now': 'Selling now: {name}',
  'ps.max': 'Max bid: {aed}',
  'ps.noMax': 'No forecast',
  'ps.noProfit': 'No profit possible',
  'ps.lane': 'Lane {lane}',
  'ps.run': 'No.\u00a0{n}',
  'ps.paused': 'The sale is paused.',
  'ps.pausedAt': 'The sale is paused, it resumes around {time}.',
  'ps.car': 'See the analysis',
  // nobody of the team has the live room of its sale open; what a click opens (rm.room, rm.site) follows
  'ps.alone': '{house}: follow the sale yourself',
  'ps.aloneLane': '{house}: follow lane {lane} yourself',
  'ps.aloneD': 'No alert for now: {n|one:one car you follow is|other:# cars you follow are} still to come.',
  // the same, to the team (rm.goRoom, rm.goSite)
  'ps.room': '{house}: open the live room',
  'ps.roomLane': '{house}: open lane {lane}',
  'ps.roomD': 'No alert without it: {n|one:one car you follow is|other:# cars you follow are} still to come.',
  // the side panel
  'ps.t': 'Alert before your cars',
  'ps.d': 'A notification 5 cars before one you follow comes up in the hall.',
  'ps.count': '{n|one:# car followed|other:# cars followed} in hall sales',
  'ps.none': 'To get it, follow a car of a hall sale with its star.',
  'ps.plan': 'It comes with a Pro or Merchant subscription.',
} as const;

export type RmKey = keyof typeof EN_RM;
