// Text of the gain effects: the prototype's switch, the tape and the podium of the good deals up for grabs, the verdict's
// stop and the watchlist as a portfolio. The English, which i18n-en.ts gathers.

export const EN_X = {
  'fx.label': 'Effects',
  'fx.off': 'None',
  'fx.on': 'Subtle',
  'fx.sent': 'Sent',
  'fx.ready': 'File ready',
  'fx.hold': 'Hold to delete',
  'fx.now': 'Effects: {level}.',

  'gain.k': 'Estimated profit up for grabs',
  'gain.sale': 'Sale of {day}',
  'gain.all': 'Every open sale',
  'gain.n': '{n|one:# good deal|other:# good deals} still open, each at its max bid',
  'gain.list': 'The best deals, with their profit at the max bid',
  'gain.atMax': 'at the max bid',
  'gain.atMaxOf': 'at a max bid of {aed}',
  'gain.podium': 'The podium of {day}',
  'gain.podiumD': 'The three good deals with the most profit at the max bid. Estimates: paying less leaves more.',
  'gain.unlock': 'Sign up to see the figures',
  'gain.cta': 'See the {n|one:good deal|other:# good deals}',
  'gain.rank': 'Rank {n}',
  'gain.day': 'up for grabs',
  'gain.lockSr': 'hidden: your plan does not show these figures',

  'pf.t': 'Your portfolio',
  'pf.play': 'Profit in play',
  'pf.playD': '{n|one:# good deal you follow|other:# good deals you follow}, each at its max bid.',
  'pf.hidden': '{n} more to unlock.',
  'pf.won': 'Your wins',
  'pf.wonD': '{n|one:# car won|other:# cars won}: estimated profit once resold.',
  'pf.kept': 'Overpaying avoided',
  'pf.keptD': '{n|one:# car went|other:# cars went} above your max: money you kept.',
  'pf.note': 'Estimates from the resale values of Raynlens: a profit is real once the car is resold.',
  'pf.over': 'Stop: {aed} above your max bid',
  'pf.overNone': 'Stop: even at a very low bid, this car leaves no profit',
  'pf.closedAt': 'Closed at {aed} (last bid seen)',
  'pf.keptRow': 'Went at {aed}, {over} above your max: you kept that money.',
  'pf.est': 'estimated',
  'pf.wonUnder': 'Won under your max: about {aed} of profit, estimated. Well played.',
  'pf.wonOver': 'Won above your max: an estimated margin of {pct}.',
};

export type XKey = keyof typeof EN_X;
