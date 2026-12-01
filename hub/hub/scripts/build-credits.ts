// The credit the served Hub's country flag font must carry (hub:build, scripts/build.ts). The font file holds no
// licence of its own, so the CSS that names it carries the legal comment that sits right before the face in
// kit/base.css: the MIT notice of its build (TalkJS) and the CC BY 4.0 credit of its art (Twemoji). The minifier
// (lightningcss) keeps a `/*!` comment only at the top of a file, and the boot CSS starts with tokens.css, so the build
// puts the comment first in that file (vite.config.mts flagCredit, withFlagCredit below); build.ts refuses a build
// without it. Test: kit/flagFont.test.ts.

/** Words each stylesheet naming the flag font must hold. */
export const FLAG_CREDIT = ['CC BY 4.0', 'TalkJS'] as const;
const FLAG_FONT = /^TwemojiCountryFlags-[\w-]+\.woff2$/;

/** What is missing, one line per problem ([] when every stylesheet that names the flag font carries the credit).
 *  `assets`: the built file names; `css`: each built stylesheet as [name, text]. */
export function flagCreditProblems(assets: readonly string[], css: ReadonlyArray<readonly [string, string]>): string[] {
  const fonts = assets.filter((n) => FLAG_FONT.test(n));
  if (fonts.length === 0) return [];
  const naming = css.filter(([, text]) => fonts.some((f) => text.includes(f)));
  if (naming.length === 0) return [`no stylesheet names ${fonts.join(', ')}`];
  return naming.flatMap(([name, text]) => FLAG_CREDIT.filter((w) => !text.includes(w)).map((w) => `${name} names the flag font without "${w}"`));
}

const FLAG_FONT_URL = /TwemojiCountryFlags-[\w-]+\.woff2/;

/** The legal comment (`/*! ... *\/`) right before the flag face's @font-face in kit/base.css; throws without one. */
export function flagCreditComment(baseCss: string): string {
  const at = baseCss.search(/@font-face\s*\{[^}]*font-family:\s*"Twemoji Country Flags"/);
  const before = at < 0 ? '' : baseCss.slice(0, at).trimEnd();
  const start = before.lastIndexOf('/*!');
  if (start < 0 || !before.endsWith('*/') || before.slice(start).indexOf('*/') !== before.length - start - 2) {
    throw new Error('kit/base.css: no /*! credit right before the flag @font-face');
  }
  return before.slice(start);
}

/** A built stylesheet that names the flag font, with the credit as its first line (unchanged when it does not name the
 *  font or already holds the credit). */
export function withFlagCredit(css: string, credit: string): string {
  return FLAG_FONT_URL.test(css) && !css.includes(credit) ? `${credit}\n${css}` : css;
}

/** The built stylesheets ([name, text]) that change: each one naming the flag font, with the credit first. Reads the
 *  credit (`readBaseCss`, then flagCreditComment) only when one names the font, so a build with no flag face is left
 *  as it is; a face that is there without its comment still throws. */
export function creditedStylesheets(css: ReadonlyArray<readonly [string, string]>, readBaseCss: () => string): Array<[string, string]> {
  const naming = css.filter(([, text]) => FLAG_FONT_URL.test(text));
  if (naming.length === 0) return [];
  const credit = flagCreditComment(readBaseCss());
  return naming.flatMap(([name, text]): Array<[string, string]> => {
    const next = withFlagCredit(text, credit);
    return next === text ? [] : [[name, next]];
  });
}
