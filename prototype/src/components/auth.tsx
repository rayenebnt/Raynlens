import { useEffect, useRef, useState, type FormEvent } from 'react';
import { accountErrKey, messageHref, useApp, waitVars, type Auth, type Offer, type Then } from '../lib/app';
import { ACCOUNTS_ON, startCode, verifyCode } from '../lib/account';
import type { Key, Vars } from '../lib/i18n';
import { useNow } from '../lib/time';
import { Icon } from './bits';
import { Sheet } from './chrome';
import { useSend } from './motion';

// Sign up and log in, in one window. No password: an e-mail gets a 6-digit code, or Apple or Google says who you are.
// A code typed in works the same on the site and in the app, where a link sent by e-mail often opens in the wrong browser.
// With real accounts (lib/account.ts), the server sends the code and checks it; Apple and Google come later. Otherwise
// simulated: nothing is sent; any 6 digits work, except 000000, which shows the error.

type Mode = 'signup' | 'login';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Seconds before a new code can be asked for. */
const WAIT = 30;

/** Digits only, Arabic-Indic ones included (٤٨٢٩١٣ → 482913), at most 6. */
const digitsOf = (s: string) =>
  s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\D/g, '')
    .slice(0, 6);

/** A message under a field: its words, and their figures. */
type FieldErr = { key: Key; vars?: Vars } | null;

export function AuthSheet({ start, car, why, offer, then }: { start: Mode; car?: string; why?: 'criteria' | 'buy'; offer?: Offer; then?: Then }) {
  const { t, lang, open, signUp, logIn, signedIn, lastEmail, say } = useApp();
  const [mode, setMode] = useState<Mode>(start);
  const [step, setStep] = useState<'start' | 'code'>('start');
  const [email, setEmail] = useState(start === 'login' ? lastEmail : '');
  const [emailErr, setEmailErr] = useState<FieldErr>(null);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<FieldErr>(null);
  /** Real accounts: the server is asked (the code sent, or checked). */
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  const now = useNow();
  const left = Math.min(WAIT, Math.max(0, Math.ceil((until - now) / 1000)));
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const signup = mode === 'signup';
  const send = useSend();

  // A new step moves the focus to its field (the window itself has it on opening).
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      return;
    }
    (step === 'code' ? codeRef : emailRef).current?.focus();
  }, [step]);

  // A car won is not the free analysis: the account, new or back, goes on to note its price and result.
  const finish = (auth: Auth, address: string) =>
    signup ? (why === 'buy' ? signUp(undefined, address, auth, car) : signUp(car, address, auth)) : logIn(address, auth, why === 'buy' ? car : undefined);

  /** A refusal of the server, under its field. */
  const errOf = (err: unknown): FieldErr => {
    const key = accountErrKey(err);
    return { key, vars: key === 'rx.wait' ? waitVars(err, t) : undefined };
  };

  const toCode = () => {
    setCode('');
    setCodeErr(null);
    setUntil(Date.now() + WAIT * 1000);
    setStep('code');
  };

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    const err = !v ? 'au.emailEmpty' : EMAIL.test(v) ? '' : 'au.emailBad';
    setEmailErr(err ? { key: err } : null);
    if (err) return emailRef.current?.focus();
    setEmail(v);
    // The button becomes a bar while the code goes out, then the code's step comes.
    if (!ACCOUNTS_ON) return send.go(toCode, 'gone');
    if (busy) return;
    setBusy(true);
    try {
      await startCode(v, lang);
      toCode();
    } catch (x) {
      setEmailErr(errOf(x));
      emailRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const check = async (value: string) => {
    if (!ACCOUNTS_ON) {
      const err = value.length < 6 ? 'au.codeShort' : value === '000000' ? 'au.codeWrong' : '';
      setCodeErr(err ? { key: err } : null);
      if (err) return codeRef.current?.focus();
      return finish('email', email);
    }
    if (value.length < 6) {
      setCodeErr({ key: 'au.codeShort' });
      return codeRef.current?.focus();
    }
    if (busy) return;
    setBusy(true);
    setCodeErr(null);
    try {
      const r = await verifyCode(email, value, lang);
      // A car won is not the free analysis: the account, new or back, goes on to note its price and result.
      signedIn(r, why === 'buy' ? { won: car } : { car, offer, then });
    } catch (x) {
      setBusy(false);
      setCodeErr(errOf(x));
      codeRef.current?.focus();
    }
  };

  /** A new code: the server sends it (real accounts), or the prototype says so. */
  const again = async () => {
    setCode('');
    setCodeErr(null);
    if (ACCOUNTS_ON) {
      if (busy) return;
      setBusy(true);
      try {
        await startCode(email, lang);
      } catch (x) {
        setCodeErr(errOf(x));
        return codeRef.current?.focus();
      } finally {
        setBusy(false);
      }
    }
    setUntil(Date.now() + WAIT * 1000);
    say(t('au.resent', { email }));
    codeRef.current?.focus();
  };

  const title =
    step === 'code'
      ? t('au.codeT')
      : signup
        ? t(why === 'buy' ? 'by.signupT' : car ? 'acc.titleCar' : why === 'criteria' ? 'mine.signupT' : offer ? 'rx.payFirstT' : 'acc.title')
        : t('au.loginT');

  return (
    <Sheet id="auth" kind="modal" title={title} onClose={() => open(null)}>
      {step === 'start' ? (
        <form key="start" className="dlg auth" noValidate onSubmit={(e) => void sendCode(e)}>
          {signup ? (
            <ul className="ticks">
              {(['acc.b1', 'acc.b2', 'acc.b3', 'au.b4'] as const).map((k) => (
                <li key={k}>
                  <Icon name="check" size={18} />
                  {t(k)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="dlg__lead">{t('au.loginD')}</p>
          )}
          <div className="field">
            <label className="field__l" htmlFor="au-email">
              {t('acc.email')}
            </label>
            <input
              id="au-email"
              ref={emailRef}
              type="email"
              inputMode="email"
              autoComplete="email"
              dir="ltr"
              spellCheck={false}
              placeholder={t('acc.emailPh')}
              value={email}
              aria-invalid={emailErr ? true : undefined}
              aria-describedby={emailErr ? 'au-email-err' : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailErr) setEmailErr(null);
              }}
            />
            {emailErr && (
              <p className="fielderr" id="au-email-err" role="alert">
                {t(emailErr.key, emailErr.vars)}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="btn btn--pri btn--block"
            data-send={busy ? 'busy' : send.phase}
            aria-busy={busy || send.phase === 'busy' || undefined}
          >
            {t('au.withEmail')}
          </button>
          {/* Apple and Google come with a later step of the real accounts. */}
          {!ACCOUNTS_ON && (
            <>
              <p className="auth__or">
                <span>{t('au.or')}</span>
              </p>
              <div className="auth__ids">
                <button type="button" className="btn btn--line btn--block" onClick={() => finish('apple', '')}>
                  {t('au.apple')}
                </button>
                <button type="button" className="btn btn--line btn--block" onClick={() => finish('google', '')}>
                  {t('au.google')}
                </button>
              </div>
            </>
          )}
          {signup && <p className="dlg__note">{t('au.terms')}</p>}
          <p className="dlg__alt">
            {t(signup ? 'acc.have' : 'au.noAcc')}{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode(signup ? 'login' : 'signup');
                setEmailErr(null);
                if (signup && !email) setEmail(lastEmail);
              }}
            >
              {t(signup ? 'nav.login' : 'nav.signup')}
            </button>
          </p>
          {!ACCOUNTS_ON && (
            <p className="dlg__proto">
              {t('acc.proto')} {t('au.protoIds')}
            </p>
          )}
        </form>
      ) : (
        <form
          key="code"
          className="dlg auth"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void check(code);
          }}
        >
          <div className="auth__sent">
            <p>{t('au.sentTo')}</p>
            <p className="auth__mail">
              <b dir="ltr">{email}</b>
              <button
                type="button"
                className="link"
                aria-label={t('au.changeAria')}
                onClick={() => {
                  setStep('start');
                  setCodeErr(null);
                }}
              >
                {t('au.change')}
              </button>
            </p>
          </div>
          <div className="field">
            <label className="field__l" htmlFor="au-code">
              {t('au.code')}
            </label>
            <input
              id="au-code"
              ref={codeRef}
              className="auth__code num"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              enterKeyHint="done"
              dir="ltr"
              placeholder="······"
              value={code}
              aria-invalid={codeErr ? true : undefined}
              aria-describedby={codeErr ? 'au-code-err' : 'au-code-h'}
              onChange={(e) => {
                const v = digitsOf(e.target.value);
                setCode(v);
                if (codeErr) setCodeErr(null);
                // The 6th digit sends the code, as the phone's suggestion does.
                if (v.length === 6 && v !== code) void check(v);
              }}
            />
            {codeErr ? (
              <p className="fielderr" id="au-code-err" role="alert">
                {t(codeErr.key, codeErr.vars)}
              </p>
            ) : (
              <p className="field__h" id="au-code-h">
                {t('au.codeH')}
              </p>
            )}
          </div>
          <button type="submit" className="btn btn--pri btn--block" data-send={busy ? 'busy' : undefined} aria-busy={busy || undefined}>
            {signup ? t(car ? 'acc.createCar' : 'acc.create') : t('nav.login')}
          </button>
          <button type="button" className="btn btn--text btn--block auth__again num" disabled={left > 0} onClick={() => void again()}>
            {left > 0 ? t('au.resendIn', { s: left }) : t('au.resend')}
          </button>
          <p className="dlg__note">{t('au.spam')}</p>
          {!ACCOUNTS_ON && (
            <p className="dlg__proto">
              {t('au.protoCode')}{' '}
              <a className="dlg__protoa" href={messageHref('code')} onClick={() => open(null)}>
                {t('ms.seeMail')}
              </a>
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}
