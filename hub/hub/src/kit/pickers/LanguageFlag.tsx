// The small mark that stands for a language on the language button and in its menu (kit/lang.ts LANGUAGE_FLAGS says
// which). The same marks as hoody.com's language menu, shape for shape and colour for colour (the --flag-* tokens):
// a flag, and for Arabic a mark of its script (a language of many places). Drawn here, 16 by 11: a flag emoji does
// not draw on every system. A thin edge in the text colour keeps a white flag readable on a light ground.
// Decoration only: the language's name is said by the control that shows it. Nothing for a mark without artwork.
import type { ReactElement, ReactNode } from 'react';
import { LANGUAGE_FLAGS, languageCode } from '../lang';
import s from './LanguageFlag.module.css';

const field = (fill: string | undefined) => <rect width="16" height="11" className={fill} />;
const pale = (a: string | undefined, c: string | undefined) => (
  <>
    {field(s.fWhite)}
    <rect width="5.3" height="11" className={a} />
    <rect x="10.7" width="5.3" height="11" className={c} />
  </>
);

const ART: Readonly<Record<string, ReactElement>> = {
  gb: (
    <>
      {field(s.fNavy)}
      <path d="M0 0L16 11M16 0L0 11" className={s.sWhite} strokeWidth="2.4" />
      <path d="M0 0L16 11M16 0L0 11" className={s.sRed} strokeWidth=".9" />
      <path d="M8 0V11M0 5.5H16" className={s.sWhite} strokeWidth="3.4" />
      <path d="M8 0V11M0 5.5H16" className={s.sRed} strokeWidth="1.9" />
    </>
  ),
  'ar-script': (
    <>
      {field(s.fScript)}
      <path d="M10.3 2.7C8.8 1.9 7.1 2.6 7.3 3.9C7.5 5 9 5.4 10.5 5.1M8.7 5.3C6.6 5.7 5.6 7.4 6.5 8.5C7.4 9.5 9.5 9.4 10.9 8.7" className={s.sPale} strokeWidth="1.1" strokeLinecap="round" />
    </>
  ),
  de: (
    <>
      <rect width="16" height="3.7" className={s.fInk} />
      <rect y="3.7" width="16" height="3.6" className={s.fRed} />
      <rect y="7.3" width="16" height="3.7" className={s.fGold} />
    </>
  ),
  es: (
    <>
      {field(s.fSpainRed)}
      <rect y="2.75" width="16" height="5.5" className={s.fGold} />
    </>
  ),
  fr: pale(s.fBlue, s.fRed),
  it: pale(s.fGreen, s.fRed),
  id: (
    <>
      {field(s.fWhite)}
      <rect width="16" height="5.5" className={s.fRed} />
    </>
  ),
  jp: (
    <>
      {field(s.fWhite)}
      <circle cx="8" cy="5.5" r="3.1" className={s.fRed} />
    </>
  ),
  kr: (
    <>
      {field(s.fWhite)}
      <path d="M5.2 5.5a2.8 2.8 0 0 1 5.6 0Z" className={s.fRed} />
      <path d="M5.2 5.5a2.8 2.8 0 0 0 5.6 0Z" className={s.fBlue} />
      <path d="M2 2.4L3.6 1.3M12.4 1.3L14 2.4M2 8.6L3.6 9.7M12.4 9.7L14 8.6" className={s.sInk} strokeWidth="1" />
    </>
  ),
  br: (
    <>
      {field(s.fGreen)}
      <path d="M2 5.5L8 1.2L14 5.5L8 9.8Z" className={s.fGold} />
      <circle cx="8" cy="5.5" r="2.4" className={s.fNavy} />
    </>
  ),
  tr: (
    <>
      {field(s.fRed)}
      <circle cx="6.2" cy="5.5" r="3" className={s.fWhite} />
      <circle cx="7" cy="5.5" r="2.4" className={s.fRed} />
      <path d="M10.6 4.4L10.9 5.2L11.8 5.2L11.1 5.7L11.4 6.6L10.6 6.1L9.9 6.6L10.1 5.7L9.4 5.2L10.3 5.2Z" className={s.fWhite} />
    </>
  ),
  cn: (
    <>
      {field(s.fRed)}
      <path d="M3.5 1.6L4.3 3.9L2.2 2.5H4.8L2.7 3.9Z" className={s.fGold} />
    </>
  ),
};

/** The marks that have artwork. */
export const LANGUAGE_FLAG_ART: readonly string[] = Object.keys(ART);

export function LanguageFlag({ mark }: { mark: string | undefined }) {
  const art = mark && Object.hasOwn(ART, mark) ? ART[mark] : undefined;
  if (!art) return null;
  return (
    <svg className={s.flag} viewBox="0 0 16 11" width="16" height="11" aria-hidden="true" focusable="false" data-language-flag={mark}>
      {art}
      <rect className={s.edge} x=".25" y=".25" width="15.5" height="10.5" fill="none" strokeWidth=".5" />
    </svg>
  );
}

/** A language as its flag and short code ("FR"): what the compact language button shows. */
export function LanguageMark({ tag }: { tag: string }): ReactNode {
  return (
    <span className={s.pair}>
      <LanguageFlag mark={LANGUAGE_FLAGS[tag]} />
      <span className={s.code}>{languageCode(tag)}</span>
    </span>
  );
}
