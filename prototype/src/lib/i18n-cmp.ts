// Text of « Comparer des voitures »: two or three cars side by side (screens/Compare.tsx), the button on a car's page and
// in the extension's side panel, and the line in Suivis. The English, which i18n-en.ts gathers.

export const EN_CMP = {
  'cmp.title': 'Compare cars',
  'cmp.lead': 'Up to 3 cars side by side: verdict, max bid, total cost and profit.',
  'cmp.add': 'Compare',
  'cmp.see': 'See the comparison ({n})',
  'cmp.added': 'Added to the comparison.',
  'cmp.full': '3 cars at most: {name} left the comparison.',
  'cmp.drop': 'Remove {name} from the comparison',
  'cmp.price': 'Price now',
  'cmp.when': 'Sale',
  'cmp.atMax': 'at your max bid',
  'cmp.heavy': 'Heavy damage',
  'cmp.unknown': 'Not known',
  'cmp.best': 'Best estimated profit: {name}, {aed}.',
  'cmp.bestTag': 'Best',
  'cmp.noneGood': 'None of these cars leaves a profit at its price now.',
  'cmp.locked': '{n|one:# car has its figures hidden|other:# cars have their figures hidden}: open the analysis to see the best one.',
  'cmp.lockedX': '{n|one:# car has its figures hidden|other:# cars have their figures hidden}: they come with a Pro or Merchant subscription.',
  'cmp.one': 'Add a second car to compare.',
  'cmp.foot': "Total cost and profit at the price shown, fees and repairs included, as on each car's page.",
  'cmp.emptyT': 'No car to compare yet',
  'cmp.emptyD': "On a car's page, tap “Compare”: up to 3 cars side by side.",
  'cmp.pickT': 'Add a car you follow',
  'cmp.pickAdd': 'Add',
  'cmp.pickAddL': 'Add {name} to the comparison',
  'cmp.pickNone': 'Follow cars with the star: they show here, ready to compare.',
  'cmp.pickFull': '3 cars at most: remove one to add another.',
  'cmp.wlNote': 'Torn between cars? Compare them side by side.',
};

export type CmpKey = keyof typeof EN_CMP;
