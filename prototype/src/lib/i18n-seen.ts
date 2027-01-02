// Text of what the photos of a car show (collector/src/sight.ts): AI looks at them and says where the car was hit, how hard, and which
// parts are damaged. Under its repairs, in the live card, among the points to watch and on the method page. The English, which i18n-en.ts
// gathers.

export const EN_SEEN = {
  // under the repairs; {what}: the hits below, or that there is none
  'ph.line': '{n|one:# photo|other:# photos} checked by AI: {what}.',
  'ph.none': 'no hit to be seen',
  'ph.marks': 'no hit, a few marks',
  'ph.airbags': 'airbags that went off',
  'ph.front.light': 'light hit at the front',
  'ph.front.hard': 'hard hit at the front',
  'ph.rear.light': 'light hit at the rear',
  'ph.rear.hard': 'hard hit at the rear',
  'ph.side.light': 'light hit on one side',
  'ph.side.hard': 'hard hit on one side',
  'ph.sides.light': 'light hits on both sides',
  'ph.sides.hard': 'hard hit on the sides',
  'ph.roof.light': 'light hit on the roof',
  'ph.roof.hard': 'hard hit on the roof',
  // where a hit is
  'ph.at.front': 'at the front',
  'ph.at.rear': 'at the rear',
  'ph.at.side': 'on the side',
  'ph.at.roof': 'on the roof',
  // the end or the side itself
  'ph.the.front': 'the front',
  'ph.the.rear': 'the rear',
  'ph.the.side': 'both sides',
  'ph.the.roof': 'the roof',
  'ph.the.under': 'the underside',
  // why a repair is counted: its part is seen damaged, or such a hit usually takes it
  'ph.part': 'Seen in the photos',
  'ph.goes': 'Goes with: {hit}',
  'ph.bags': 'Airbags that went off, seen in the photos',
  // the force of a hit declared where the photos do not show the car, or from one corner only
  'ph.hit.d':
    'Its photos are not enough to judge {places}, where {house} declares a hit: Raynlens counts a light one. If it is a hard one, count {aed} of repairs instead, and a max bid of {max}.',
  'ph.hit.none':
    'Its photos are not enough to judge {places}, where {house} declares a hit: Raynlens counts a light one. If it is a hard one, count {aed} of repairs instead.',
  'ph.hit.no':
    'Its photos are not enough to judge {places}, where {house} declares a hit: Raynlens counts a light one. If it is a hard one, count {aed} of repairs instead: the car then leaves no profit.',
  // the points to watch, and the one in the car's favour
  'w.heavy.t': 'Heavy damage',
  'w.heavy.d': '{house} declares: {words}. Have a garage see the car before bidding.',
  'w.heavy.seen': '{words}. Have a garage see the car before bidding.',
  'w.seenHard.t': 'Hard hit in the photos',
  'w.seenHard.d': 'In its photos, AI sees: {what}. The repairs take it into account, but taking the car apart may show more: have a body shop see it before bidding.',
  'w.seenNone.t': 'Declared hit, not to be seen in the photos',
  'w.seenNone.d': '{house} declares a hit {where}, and its photos show none: a light one, or repaired since. Raynlens does not count it: check it before bidding.',
  'ok.sound': 'No hit to be seen in its photos',
  // where the repairs of a car without a report come from, once its photos were looked at
  'tc.repSeen': 'No inspection report: the damage declared or seen in the photos, and what cars of its age usually need for the vehicle test, between {low} and {high}.',
  'rp.seen':
    'To repair everything: the damage {house} declares or the photos show, at the usual price of such damage, and what cars of its age usually need. Between {low} and {high}. No inspection report: see the car before bidding.',
  'run.rep.seen': 'For the vehicle test: its damage, declared or seen in the photos, and the usual at its age',
  'w.noReport.seen':
    '{house} gives no inspection report: the repairs come from the damage it declares, from the photos and from what cars of its age usually need, not from an inspection. See the car before bidding.',
  // damage that the photos alone show, and no price covers: {words} is such as "Burnt, in its photos"
  'tc.repSeenHeavy': 'Heavy damage that no repair price covers: {words}.',
  'rp.seenHeavy': 'Heavy damage that no repair price covers: {words}. See the car before bidding.',
  'nv.seenHeavy': 'Heavy damage: {words}. The prices of cars that run do not apply.',
  // the method page
  'me.rep.seen':
    'AI has looked at the photos of {n} cars: where each was hit, whether the hit is light or hard, and which parts are damaged. Without an inspection report, the photos come before what the house declares, wherever they are enough to judge the car. With a report, only a hard hit is added to it. AI can be wrong, and photos do not show everything: see the car before bidding.',
};

export type SeenKey = keyof typeof EN_SEEN;
