// Text of the real accounts (lib/account.ts): the code by e-mail, Stripe's payment page and customer portal, and what the
// site says while the server answers. The English, which i18n-en.ts gathers.

const NB = '\u00a0';

export const EN_PAY = {
  // ---------------------------------------------------------------- the code by e-mail
  'rx.wait': 'Too many requests. Try again in {left}.',
  'rx.secs': `{n}${NB}s`,
  'rx.mail': 'The email could not be sent. Try again in a moment.',
  'rx.net': 'Raynlens is not answering. Check your connection and try again.',
  'rx.codeExpired': 'This code has expired. Ask for a new one below.',
  'rx.codeTries': 'Too many wrong codes. Ask for a new one below.',
  'rx.payFirstT': 'Your account, then the payment',
  // ---------------------------------------------------------------- the payment
  'rx.pay': 'Pay {aed}',
  'rx.payNote': "Card, Apple Pay or Google Pay, on Stripe's secure page. Raynlens never sees your card.",
  'rx.change': 'Change plan',
  'rx.changeNote': "On Stripe's secure page, which shows the difference to pay.",
  'rx.mine': 'This is already your plan.',
  'rx.subscribed': 'Your subscription already opens every analysis: a pass would add nothing.',
  'rx.payDown': 'Payment is not available right now. Try again in a moment.',
  'rx.signedOut': 'You are logged out. Log in again.',
  'rx.paid': 'Payment received. {plan} is active.',
  'rx.paidMine': 'Payment received. {plan} is active, and so is the alert on your criteria.',
  'rx.payWait': 'Payment received. Your plan turns on in a moment…',
  'rx.payLate': 'Stripe is taking longer than usual: your plan will turn on by itself.',
  // ---------------------------------------------------------------- the free analysis
  'rx.spent': 'Your free analysis is already used.',
  'rx.carGone': 'This car is no longer on sale: choose another one.',
  // ---------------------------------------------------------------- the account page
  'rx.manage': 'Manage my subscription',
  'rx.manageD': "Invoices, card, change of plan or cancellation: on Stripe's secure page.",
  'rx.viaCard': 'Paid by card, through Stripe',
  'rx.invoices': 'Invoices and card',
  'rx.invD': "Your invoices and receipts are on Stripe's secure page.",
  'rx.invSee': 'See my invoices',
  'rx.late': 'Payment failed',
  'rx.lateD': 'The last payment did not go through. Stripe tries again: update your card to keep {plan}.',
  'rx.lateBtn': 'Update my card',
  'rx.noCustomer': 'Nothing paid yet: no invoice to show.',
  'rx.deleteSub': 'First stop your subscription with "Manage my subscription". You can delete the account once the paid period is over.',
  'rx.deletePass': 'Your pass stops too, without a refund.',
  'rx.deleted': 'Account deleted.',
  'rx.foot': 'Real data from Emirates Auction (followed live), Marhaba, Al Wataneya, Al Qaryah, PLC Auction, Copart, Gulf Cars, Cars24, CarSwitch, dubizzle, YallaMotor and ok.com. Payments by Stripe.',
  'rx.who': 'Logged in: {email}',
  'xs.real.d': 'Then log in to the extension with {email}: you get a code by e-mail.',
  'xs.real.s2': 'Then log in to it with your account e-mail: you get a code.',
  'xs.real.soon': 'Coming soon to the Chrome Web Store.',
};

export type PayKey = keyof typeof EN_PAY;
