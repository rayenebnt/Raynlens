// The e-mails the server sends: only the code that proves an address is the person's, in their language. Through
// Resend (RESEND_API_KEY, from the address MAIL_FROM on a domain verified there). For tests on this machine only,
// MAIL_TO_LOG=1 writes the code in the server's log instead: never online.
import type { Lang } from './accounts.ts';

export interface Mailer {
  /** Sends the code; throws when the e-mail could not go. */
  sendCode(to: string, code: string, lang: Lang): Promise<void>;
}

const WORDS: Record<Lang, { subject: string; lead: string; valid: string; ignore: string; dir: 'ltr' | 'rtl' }> = {
  en: {
    subject: 'Your Raynlens code: {code}',
    lead: 'Here is your code to log in to Raynlens:',
    valid: 'It works for 10 minutes.',
    ignore: 'If you did not ask for it, you can ignore this e-mail: nothing happens without the code.',
    dir: 'ltr',
  },
  fr: {
    subject: 'Votre code Raynlens : {code}',
    lead: 'Voici votre code pour vous connecter à Raynlens :',
    valid: 'Il est valable 10 minutes.',
    ignore: "Si vous ne l'avez pas demandé, ignorez cet e-mail : rien ne se passe sans le code.",
    dir: 'ltr',
  },
  ar: {
    subject: 'رمز Raynlens الخاص بك: {code}',
    lead: 'هذا رمز الدخول إلى Raynlens:',
    valid: 'صالح لمدة 10 دقائق.',
    ignore: 'إذا لم تطلبه، تجاهل هذه الرسالة: لا يحدث شيء بدون الرمز.',
    dir: 'rtl',
  },
};

/** The e-mail of a code: its subject, its text and its page. */
export function codeMail(code: string, lang: Lang): { subject: string; text: string; html: string } {
  const w = WORDS[lang];
  const subject = w.subject.replace('{code}', code);
  const text = `${w.lead}\n\n${code}\n\n${w.valid}\n\n${w.ignore}\n\nRaynlens\n`;
  const html =
    `<!doctype html><html lang="${lang}" dir="${w.dir}"><body style="margin:0;padding:24px;background:#f6f6f4;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">` +
    `<div style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">` +
    `<p style="margin:0 0 6px;font-size:15px;font-weight:bold">Raynlens</p>` +
    `<p style="margin:0 0 18px;font-size:15px">${w.lead}</p>` +
    `<p style="margin:0 0 18px;font-size:32px;letter-spacing:6px;font-weight:bold;direction:ltr;text-align:center">${code}</p>` +
    `<p style="margin:0 0 10px;font-size:14px">${w.valid}</p>` +
    `<p style="margin:0;font-size:13px;color:#6b6b66">${w.ignore}</p>` +
    `</div></body></html>`;
  return { subject, text, html };
}

/** Sends through Resend's API. `base` changes its address, for the tests. */
export function resendMailer(o: { key: string; from: string; base?: string }): Mailer {
  const base = (o.base ?? 'https://api.resend.com').replace(/\/$/, '');
  return {
    async sendCode(to, code, lang) {
      const m = codeMail(code, lang);
      const res = await fetch(`${base}/emails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${o.key}`, 'Content-Type': 'application/json', 'User-Agent': 'raynlens-server' },
        body: JSON.stringify({ from: o.from, to: [to], subject: m.subject, text: m.text, html: m.html }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        // Resend says why in its answer; the address is not repeated in the log.
        const why = (await res.text().catch(() => '')).slice(0, 300);
        throw new Error(`mail: Resend answered ${res.status}: ${why}`);
      }
    },
  };
}

/** For tests on this machine: the code goes to the log, the address shortened. */
export function logMailer(log: (msg: string) => void): Mailer {
  return {
    async sendCode(to, code, lang) {
      const [name = '', domain = ''] = to.split('@');
      log(`mail (test): code ${code} for ${name.slice(0, 2)}…@${domain} (${lang})`);
    },
  };
}
