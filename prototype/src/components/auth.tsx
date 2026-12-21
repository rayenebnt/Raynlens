import { useEffect, useRef, useState, type FormEvent } from 'react';
import { messageHref, useApp, type Auth } from '../lib/app';
import { useNow } from '../lib/time';
import { Icon } from './bits';
import { Sheet } from './chrome';
import { useSend } from './motion';

// Sign up and log in, in one window. No password: an e-mail gets a 6-digit code, or Apple or Google says who you are.
// A code typed in works the same on the site and in the app, where a link sent by e-mail often opens in the wrong browser.
// Simulated: nothing is sent; any 6 digits work, except 000000, which shows the error.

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

export function AuthSheet({ start, car, why }: { start: Mode; car?: string; why?: 'criteria' | 'buy' }) {
  const { t, open, signUp, logIn, lastEmail, say } = useApp();
  const [mode, setMode] = useState<Mode>(start);
  const [step, setStep] = useState<'start' | 'code'>('start');
  const [email, setEmail] = useState(start === 'login' ? lastEmail : '');
  const [emailErr, setEmailErr] = useState<'' | 'au.emailEmpty' | 'au.emailBad'>('');
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<'' | 'au.codeShort' | 'au.codeWrong'>('');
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

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    const err = !v ? 'au.emailEmpty' : EMAIL.test(v) ? '' : 'au.emailBad';
    setEmailErr(err);
    if (err) return emailRef.current?.focus();
    setEmail(v);
    // The button becomes a bar while the code goes out, then the code's step comes.
    send.go(() => {
      setCode('');
      setCodeErr('');
      setUntil(Date.now() + WAIT * 1000);
      setStep('code');
    }, 'gone');
  };

  const check = (value: string) => {
    const err = value.length < 6 ? 'au.codeShort' : value === '000000' ? 'au.codeWrong' : '';
    setCodeErr(err);
    if (err) return codeRef.current?.focus();
    finish('email', email);
  };

  const title =
    step === 'code'
      ? t('au.codeT')
      : signup
        ? t(why === 'buy' ? 'by.signupT' : car ? 'acc.titleCar' : why === 'criteria' ? 'mine.signupT' : 'acc.title')
        : t('au.loginT');

  return (
    <Sheet id="auth" kind="modal" title={title} onClose={() => open(null)}>
      {step === 'start' ? (
        <form key="start" className="dlg auth" noValidate onSubmit={sendCode}>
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
                if (emailErr) setEmailErr('');
              }}
            />
            {emailErr && (
              <p className="fielderr" id="au-email-err" role="alert">
                {t(emailErr)}
              </p>
            )}
          </div>
          <button type="submit" className="btn btn--pri btn--block" data-send={send.phase} aria-busy={send.phase === 'busy' || undefined}>
            {t('au.withEmail')}
          </button>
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
          {signup && <p className="dlg__note">{t('au.terms')}</p>}
          <p className="dlg__alt">
            {t(signup ? 'acc.have' : 'au.noAcc')}{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode(signup ? 'login' : 'signup');
                setEmailErr('');
                if (signup && !email) setEmail(lastEmail);
              }}
            >
              {t(signup ? 'nav.login' : 'nav.signup')}
            </button>
          </p>
          <p className="dlg__proto">
            {t('acc.proto')} {t('au.protoIds')}
          </p>
        </form>
      ) : (
        <form
          key="code"
          className="dlg auth"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            check(code);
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
                  setCodeErr('');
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
                if (codeErr) setCodeErr('');
                // The 6th digit sends the code, as the phone's suggestion does.
                if (v.length === 6 && v !== code) check(v);
              }}
            />
            {codeErr ? (
              <p className="fielderr" id="au-code-err" role="alert">
                {t(codeErr)}
              </p>
            ) : (
              <p className="field__h" id="au-code-h">
                {t('au.codeH')}
              </p>
            )}
          </div>
          <button type="submit" className="btn btn--pri btn--block">
            {signup ? t(car ? 'acc.createCar' : 'acc.create') : t('nav.login')}
          </button>
          <button
            type="button"
            className="btn btn--text btn--block auth__again num"
            disabled={left > 0}
            onClick={() => {
              setUntil(Date.now() + WAIT * 1000);
              setCode('');
              setCodeErr('');
              say(t('au.resent', { email }));
              codeRef.current?.focus();
            }}
          >
            {left > 0 ? t('au.resendIn', { s: left }) : t('au.resend')}
          </button>
          <p className="dlg__note">{t('au.spam')}</p>
          <p className="dlg__proto">
            {t('au.protoCode')}{' '}
            <a className="dlg__protoa" href={messageHref('code')} onClick={() => open(null)}>
              {t('ms.seeMail')}
            </a>
          </p>
        </form>
      )}
    </Sheet>
  );
}
