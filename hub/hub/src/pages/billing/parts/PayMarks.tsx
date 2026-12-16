// Monochrome shapes use the button ink, including when a plate is pressed.
// The control supplies the complete name. Short word marks are plain type.
import strings from './Funds.strings.en.json';
import s from './Funds.module.css';

export function Visa() {
  return (
    <svg viewBox="0 0 60 20" className={s.visa} fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M0 1h8.6c1.1 0 1.9.6 2.1 1.7l1.8 9.6L17 1h5.1l-7.7 18H9.3L5.6 4.6q-.3-1.2-1.5-1.7Q2.3 2.1 0 1.6Zm23.8 0h4.9l-3.9 18h-4.9Zm18.8 4.4Q40.1 4.3 38 4.4c-1.9.1-2.7.7-2.7 1.5 0 2.1 7 2.2 7 7 0 4-3.6 6.5-8.6 6.5q-3 0-5.6-1l.9-4q2.5 1.3 5.2 1.2c1.6 0 3-.5 3-1.7 0-2.2-7.1-2.5-7.1-7 0-3.6 3.3-6.2 8.2-6.2q2.7 0 5.1.9Zm.2 13.6 7-16.5Q50.4 1 52 1h4.1L60 19h-4.5l-.6-2.7h-6l-1.1 2.7Zm7.5-6.4h3.9l-1.3-6.7Z" />
    </svg>
  );
}

export function Mastercard() {
  return (
    <svg viewBox="0 0 36 22" className={s.mc} fill="currentColor" aria-hidden="true">
      <circle cx="11.5" cy="11" r="10.5" />
      <circle cx="24.5" cy="11" r="10.5" opacity=".6" />
      <path d="M18 2.75a10.5 10.5 0 0 0 0 16.5 10.5 10.5 0 0 0 0-16.5Z" fill="var(--hx-on-ink)" opacity=".65" />
    </svg>
  );
}

export function Amex() {
  return <bdi className={s.amex}>{strings.amexShort}</bdi>;
}

export function ApplePay() {
  return (
    <bdi className={s.wallet} dir="ltr">
      <svg viewBox="0 0 20 24" fill="currentColor" aria-hidden="true">
        <path d="M14.9.6a5.2 5.2 0 0 1-4.8 5.5A5.4 5.4 0 0 1 14.9.6ZM17.1 13a5 5 0 0 0 3 4.6c-.35 1.12-.97 2.2-1.8 3.45C17.4 22.3 16.42 23.4 15 23.4s-2.02-.9-4.1-.9-2.9.9-4.2.9c-1.37 0-2.48-1.24-3.45-2.62C1.07 17.68-.73 12.12 1.56 8.8c1.05-1.55 2.84-2.64 4.8-2.64 1.55 0 3.1 1.02 4.08 1.02 1 0 2.9-1.25 4.84-1.1 1.43.1 3.1.62 4.3 2.33A5.28 5.28 0 0 0 17.1 13Z" />
      </svg>
      {strings.pay}
    </bdi>
  );
}

export function GooglePay() {
  return (
    <bdi className={s.wallet} dir="ltr">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23 12.3q0-1.25-.22-2.35H12v4.4h6.17c-.8 3.31-3.17 4.86-6.17 4.86a7.21 7.21 0 1 1 0-14.42 6.61 6.61 0 0 1 4.64 1.82l3.31-3.3A11.6 11.6 0 1 0 12 23.6c6.77 0 11-4.66 11-11.3Z" />
      </svg>
      {strings.pay}
    </bdi>
  );
}

export function LinkWord() {
  return <bdi className={s.link}>{strings.linkWallet}</bdi>;
}

/** The two ways to add funds, in the same order as the payment choices. */
export function FundingMarks() {
  return (
    <>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="1.5" y="4" width="21" height="16" rx="2.5" />
        <path d="M2 9h20M5 15h5" />
      </svg>
      <Bitcoin />
    </>
  );
}

/** The Bitcoin mark for crypto payments. */
export function Bitcoin() {
  return (
    <svg className={s.coin} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" transform="rotate(14 12 12)" d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24ZM6.3 5.8h3.2V3.4h1.6v2.4h1.4V3.4h1.6v2.5c2.4.3 3.8 1.2 3.8 3.2 0 1.3-.6 2-1.7 2.6 1.6.35 2.5 1.5 2.2 3.2-.3 2.3-1.9 3-4.3 3.25v2.45h-1.6v-2.4h-1.4v2.4H9.5v-2.4H6l.35-1.9h1q.8 0 .8-.8v-7q0-.9-1-.9H6.3Zm4.6 1.9v3.2c1.8 0 4-.1 4-1.6s-2.2-1.6-4-1.6Zm0 5v3.6c2.15 0 4.6-.1 4.6-1.8s-2.45-1.8-4.6-1.8Z" />
    </svg>
  );
}

export function Ethereum() {
  return (
    <svg className={s.coin} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0v16L4.8 12Z" opacity=".65" />
      <path d="M12 0v16l7.2-4Z" />
      <path d="M4.8 12 12 8.8l7.2 3.2L12 16Z" opacity=".48" />
      <path d="M4.8 13.5 12 17.7V24Z" opacity=".65" />
      <path d="M19.2 13.5 12 17.7V24Z" />
    </svg>
  );
}

export function Tether() {
  return (
    <svg className={s.coin} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24ZM5 5h14v3h-5.3v2c3.8.16 6.8 1 6.8 2.1s-3 1.95-6.8 2.1v5.1h-3.4v-5.1c-3.8-.15-6.8-1-6.8-2.1S6.5 10.16 10.3 10V8H5Zm5.3 5.45v2.2h3.4v-2.2c3.5.15 6 .8 6 1.4 0 .83-3.4 1.48-7.7 1.48s-7.7-.65-7.7-1.48c0-.6 2.5-1.25 6-1.4Z" />
    </svg>
  );
}

export function Usdc() {
  return (
    <svg className={s.coin} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="12" />
      <path d="M9 4.1a8.45 8.45 0 0 0 0 15.8m6 0a8.45 8.45 0 0 0 0-15.8M14.8 9.5c-.6-3-5.6-2.4-5.6.25 0 3.2 5.8 1.25 5.8 4.5 0 2.7-5.36 3.16-6 .1M12 6v1.6m0 8.8V18" fill="none" stroke="var(--hx-on-ink)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Litecoin() {
  return (
    <svg className={s.coin} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24ZM10 4.6h3.6l-1.5 5.7 3.1-1.2-.5 2.2-3.2 1.2-1 3.8h7.2L17 19H6.3l1.4-5.1-2.1.8.6-2.2 2.1-.8Z" />
    </svg>
  );
}
