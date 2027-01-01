import { fileURLToPath } from 'node:url';

/** A positive number from the environment, or the default. */
function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** A whole number, 0 or more, from the environment, or the default. */
function count(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  return raw && /^\d+$/.test(raw) ? Number(raw) : fallback;
}

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Settings of the server, each from the environment variable named beside it. The collection itself takes the collector's
 * settings (../collector/src/config.ts): its database, its pace, the name it gives the sites.
 */
export const config = {
  /** PORT: the port the server listens on. */
  port: num('PORT', 8787),
  /** HOST: the address it listens on. 127.0.0.1 keeps it to this machine; behind a reverse proxy or alone online, 0.0.0.0. */
  host: process.env.HOST ?? '127.0.0.1',
  /** SITE_DIR: the built site (npm run build in ../prototype). */
  siteDir: process.env.SITE_DIR ?? here('../../prototype/dist'),
  /** PHOTO_DIR: the lots' photos, each kept once at the site's shape. */
  photoDir: process.env.PHOTO_DIR ?? here('../../collector/data/photos/live'),
  /** COLLECT=0: serve what the database holds without reading the sites (for a demonstration, or a second server). */
  collect: process.env.COLLECT !== '0',
  /**
   * RAYNLENS_KEY: the access code the data ask for (the cars, their analysis, the live changes). Empty, they are open:
   * keep that to this machine. Online, the site asks the code once; the extension carries it from its build.
   */
  key: (process.env.RAYNLENS_KEY ?? '').trim(),
  /**
   * RAYNLENS_DEV_KEY: the team's code, typed once in the extension's panel (« Développeur »). What the extension says of the
   * halls, of dubizzle and YallaMotor, of Al Qaryah's calendar and cars and of PLC Auction's photos feeds the site, for everyone:
   * it is taken from those who have this code only. Empty, the access code is enough.
   */
  devKey: (process.env.RAYNLENS_DEV_KEY ?? '').trim(),
  /** RAYNLENS_DEV_FROM: until this hour (2027-01-31T00:00+04:00), the access code is still enough: an extension from before that
   *  code goes on feeding the site while it is replaced. */
  devFrom: Date.parse((process.env.RAYNLENS_DEV_FROM ?? '').trim()) || 0,
  /**
   * ADMIN_KEY: opens the move to a new server (src/admin.ts): the database and the photos sent from the old one. Empty
   * (or shorter than 24 characters), those addresses do not exist. Remove it once the move is done.
   */
  adminKey: (process.env.ADMIN_KEY ?? '').trim(),
  /**
   * ANTHROPIC_API_KEY: the key of Claude's API (platform.claude.com), which looks at the photos of the cars and says what they show of their
   * damage (src/looker.ts). Empty, nobody looks at them: the repairs are worked out without.
   */
  aiKey: (process.env.ANTHROPIC_API_KEY ?? '').trim(),
  /** RAYNLENS_AI_USD: the most that may cost in a month, in US dollars (20): past it, no photo is looked at until the next month. */
  aiUsd: num('RAYNLENS_AI_USD', 20),
  /** ANTHROPIC_BASE_URL: another address for that API, for tests. */
  aiBase: (process.env.ANTHROPIC_BASE_URL ?? '').trim(),
  /** BACKUP_DIR: where the daily copies of the database go (by default, a backups folder beside the database). */
  backupDir: process.env.BACKUP_DIR ?? '',
  /** BACKUP_KEEP: how many daily copies to keep (2); 0, none is made. */
  backupKeep: count('BACKUP_KEEP', 2),

  // The accounts and payments (src/accounts.ts, src/stripe.ts): on once Stripe's key, the site's address and the way
  // to send e-mails are all set. Until then the site stays as it was: every analysis open, the demonstration's plans.
  /** ACCOUNTS_DB: the accounts' database (by default accounts.db beside the collection's). */
  accountsDb: (process.env.ACCOUNTS_DB ?? '').trim(),
  /** PUBLIC_URL: the site's address as people open it (https://…): Stripe sends the buyers back there. */
  publicUrl: (process.env.PUBLIC_URL ?? '').trim().replace(/\/+$/, ''),
  /** STRIPE_SECRET_KEY: Stripe's secret key, sk_test_… for its test payments, sk_live_… for real ones. */
  stripeKey: (process.env.STRIPE_SECRET_KEY ?? '').trim(),
  /** STRIPE_WEBHOOK_SECRET: only for an address of Stripe's notices made by hand; without it the server makes its own. */
  stripeWebhookSecret: (process.env.STRIPE_WEBHOOK_SECRET ?? '').trim(),
  /** STRIPE_API_BASE: another address for Stripe's API, for tests. */
  stripeApiBase: (process.env.STRIPE_API_BASE ?? '').trim(),
  /** RESEND_API_KEY and MAIL_FROM: Resend's key, and the address the codes come from (on a domain verified at Resend). */
  resendKey: (process.env.RESEND_API_KEY ?? '').trim(),
  mailFrom: (process.env.MAIL_FROM ?? '').trim(),
  /** RESEND_API_BASE: another address for Resend's API, for tests. */
  resendApiBase: (process.env.RESEND_API_BASE ?? '').trim(),
  /** MAIL_TO_LOG=1: the codes go to the server's log instead of an e-mail. For tests with Stripe's test keys only. */
  mailToLog: process.env.MAIL_TO_LOG === '1',
};

/** The accounts' settings that are missing or wrong: none, the accounts are on. */
export function accountsMissing(c: typeof config = config): string[] {
  const missing: string[] = [];
  if (!c.stripeKey) missing.push('STRIPE_SECRET_KEY');
  else if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(c.stripeKey)) missing.push('STRIPE_SECRET_KEY (sk_test_… or sk_live_…)');
  let url: URL | null = null;
  try {
    url = c.publicUrl ? new URL(c.publicUrl) : null;
  } catch {
    url = null;
  }
  const live = /^(sk|rk)_live_/.test(c.stripeKey);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || url.pathname !== '/' || url.search || url.hash) missing.push('PUBLIC_URL (https://…)');
  else if (live && url.protocol !== 'https:') missing.push('PUBLIC_URL in https, for real payments');
  if (c.mailToLog) {
    // The codes in the log would open any account: never with real payments.
    if (live) missing.push('RESEND_API_KEY and MAIL_FROM instead of MAIL_TO_LOG, for real payments');
  } else {
    if (!c.resendKey) missing.push('RESEND_API_KEY');
    if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$|^[^<>]*<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/.test(c.mailFrom)) missing.push('MAIL_FROM (Raynlens <codes@your-domain>)');
  }
  return missing;
}

/** Whether any of the accounts' settings is given: then what is missing is worth telling. */
export const accountsAsked = (c: typeof config = config) => !!(c.stripeKey || c.publicUrl || c.resendKey || c.mailFrom || c.mailToLog);
