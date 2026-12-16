// BrandMark: the Hoody Hub logo as one treatment, drawn the same wherever the Hub names itself: `sm` beside the
// navigation and on the lock screen, `lg` at the top of a sign-in card. The art is the brand's own horizontal logo
// (the square mark, "Hoody" bold and "Hub" light, the words drawn as paths), its shapes unchanged, in one inline SVG
// filled with currentColor: the square and the words take the text colour of the place, and the pixel "h" is cut out
// of the square, so it is the ground the logo sits on (the brand's on-light and on-dark variants in one drawing,
// following the theme and forced colours). The SVG is decoration; the name is one line of visually hidden text with a
// real space, so a reader and a copy get "Hoody Hub".
// One exception: the Hoody logo at the auth-card size (lg without "Hub", above the one-file Hub's first-run card) is the
// brand's stock 112 x 32 lockup with the uppercase pixel H (media-kit logo/hoody-logo-horizontal-32-on-{light,dark}),
// drawn the same way: square and "Hoody" in the text colour, the H cut out to the ground. data-brand-art names the art.
// A caller whose heading already names the place hides the whole brand on its own wrapper (aria-hidden).
import { cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { useStrings } from '../strings';
import strings from './BrandMark.strings.en.json';
import s from './BrandMark.module.css';

/** The square with the "h" cut out (evenodd), on the logo's 64-unit height: the art's rect and h, one path. */
export const BRAND_MARK_PATH = 'M0 0h64v64H0zM10 10h8v24h-8zM10 42h8v12h-8zM18 34h36v20h-8V42H18z';
/** The words sit 20 units after the square, drawn at 1.2 times their own size about (84, 34), as in the art. */
const WORDS_TRANSFORM = 'translate(84 34) scale(1.2) translate(-84 -34)';
/** The Hoody Hub lockup: the words 8 px after the 24 px square, the header's own gap, which is
 *  21 1/3 units on the 64-unit height (the art's 20 units are 7.5 px): 1 1/3 units more than the Hoody-only logo. */
const HUB_WORDS_TRANSFORM = `translate(1.33333333 0) ${WORDS_TRANSFORM}`;
/** "Hoody", bold: H, o, o, d, y (the art's paths, verbatim). */
const HOODY = [
  'M84 44V17H89V28H104V17H109V44H104V33H89V44H84Z',
  'M112 28.36V38.65C112 41.61 114.4 44.01 117.36 44.01H127.65C130.61 44.01 133.01 41.61 133.01 38.65V28.36C133.01 25.4 130.61 23 127.65 23H117.36C114.4 23 112 25.4 112 28.36ZM128 39H117V28H128V39Z',
  'M136 28.36V38.65C136 41.61 138.4 44.01 141.36 44.01H151.65C154.61 44.01 157.01 41.61 157.01 38.65V28.36C157.01 25.4 154.61 23 151.65 23H141.36C138.4 23 136 25.4 136 28.36ZM152 39H141V28H152V39Z',
  'M160 28.36V38.65C160 41.61 162.4 44.01 165.36 44.01H175.65C178.61 44.01 181.01 41.61 181.01 38.65V15H176.01C176.01 15 176.01 17.62 176.01 23H165.37C162.41 23 160.01 25.4 160.01 28.36H160ZM176 39H165V28H176V39Z',
  'M200 23V39H189V23H184V38.64C184 42 186 44 189.36 44H200C200 44.32 200 48 200 48H188V53H199.64C203 53 205 51 205 47.64V23H200Z',
] as const;
/** "Hub", light: H, u, b (the art's paths, verbatim). */
const HUB = [
  'M217 44V17H220V29H239V17H242V44H239V32H220V44Z',
  'M248 23V41H263V23H266V44H250.36C247 44 245 42 245 38.64V23Z',
  'M269 15H272V23H284.65C287.61 23 290.01 25.4 290.01 28.36V38.65C290.01 41.61 287.61 44 284.65 44H274.36C271.4 44 269 41.61 269 38.65V15ZM272 26V41H287.01V26Z',
] as const;
/** The drawing's width for each extent, on the 64-unit height: the square; up to the y of "Hoody" (205 scaled); the
 *  whole Hub lockup (the art's own viewBox width, 331.21, plus the 1 1/3 units of HUB_WORDS_TRANSFORM). */
export const BRAND_WIDTH = { mark: 64, hoody: 229.2, hub: 332.54333333 } as const;

/** The stock Hoody 32 lockup's square with the uppercase H cut out (evenodd): the stock rects at (5,5,4,12), (5,21,4,6),
 *  (23,5,4,12), (9,17,14,4) (the file's (23,17,4,14) turned 90 degrees about (23,17)) and (23,21,4,6). */
export const HOODY_32_MARK_PATH = 'M0 0h32v32H0zM5 5h4v12H5zM5 21h4v6H5zM23 5h4v12h-4zM9 17h14v4H9zM23 21h4v6h-4z';
/** The stock Hoody 32 lockup's "Hoody": H, o, o, d, y (the file's paths, verbatim). */
const HOODY_32_WORD = [
  'M42 23V8H45V14H53V8H56V23H53V17H45V23H42Z',
  'M58 14V20C58 21.66 59.34 23 61 23H67C68.66 23 70 21.66 70 20V14C70 12.34 68.66 11 67 11H61C59.34 11 58 12.34 58 14ZM67 20H61V14H67V20Z',
  'M72 14V20C72 21.66 73.34 23 75 23H81C82.66 23 84 21.66 84 20V14C84 12.34 82.66 11 81 11H75C73.34 11 72 12.34 72 14ZM81 20H75V14H81V20Z',
  'M86 14V20C86 21.66 87.34 23 89 23H95C96.66 23 98 21.66 98 20V7H95C95 7 95 8.31 95 11H89C87.34 11 86 12.34 86 14ZM95 20H89V14H95V20Z',
  'M109 11V20H103V11H100V20C100 21.66 101.34 23 103 23H109C109 23.18 109 24 109 24H102V27H109C110.66 27 112 25.66 112 24V11H109Z',
] as const;
/** What data-brand-art says each drawing is. */
export type BrandArt = 'hub' | 'hoody' | 'mark' | 'hoody-32';

export interface BrandMarkProps {
  /** sm: the logo 24 px tall (--brand-h; the sidebar, the lock screen). lg: 32 px tall (--icon-xl; an auth card). */
  size?: 'sm' | 'lg';
  /** The second word, "Hub". Off: the mark and "Hoody" (at lg, the stock Hoody 32 lockup with the uppercase H). */
  hub?: boolean;
  /** Off: the mark alone (a collapsed rail), no text. */
  words?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** The Hoody Hub logo. Inline: it sits in a row or a line of its caller. */
export function BrandMark({ size = 'sm', hub = true, words = true, className }: BrandMarkProps) {
  const t = useStrings(strings);
  const art: BrandArt = !words ? 'mark' : hub ? 'hub' : size === 'lg' ? 'hoody-32' : 'hoody';
  const width = art === 'mark' ? BRAND_WIDTH.mark : art === 'hub' ? BRAND_WIDTH.hub : BRAND_WIDTH.hoody;
  return (
    <span className={cx(s.brand, size === 'lg' && s.lg, className)} data-brand-mark={size} data-brand-art={art}>
      {art === 'hoody-32' ? (
        <svg className={s.art} viewBox="0 0 112 32" width={112} height={32} aria-hidden="true" focusable="false">
          <path fillRule="evenodd" d={HOODY_32_MARK_PATH} />
          {HOODY_32_WORD.map((d) => (
            <path key={d} fillRule="evenodd" d={d} />
          ))}
        </svg>
      ) : (
        <svg className={s.art} viewBox={`0 0 ${width} 64`} width={width} height={64} aria-hidden="true" focusable="false">
          <path fillRule="evenodd" d={BRAND_MARK_PATH} />
          {words && (
            <g transform={hub ? HUB_WORDS_TRANSFORM : WORDS_TRANSFORM}>
              {HOODY.map((d) => (
                <path key={d} fillRule="evenodd" d={d} />
              ))}
              {hub && HUB.map((d) => <path key={d} fillRule="evenodd" d={d} />)}
            </g>
          )}
        </svg>
      )}
      {words && (
        // One line of text with a real space between the words, so a reader and a copy both get "Hoody Hub".
        <span className={SR_ONLY}>
          {t('name')}
          {hub && (
            <>
              {' '}
              {t('hub')}
            </>
          )}
        </span>
      )}
    </span>
  );
}
