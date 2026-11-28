// passwordStrength.ts: the sign-up card's strength meter and its Generate button (Signup.tsx), the same rules as the
// sign-up page a Hoody serves (its signup.js calcStrength and generatePassword). Change both together.
//
// Contract:
//   - scorePassword is advice, never a gate: the API's rule is core/signin.ts passwordFitsRule. 0 is an empty field (the
//     meter at rest); any typed password is at least 1 (Weak), so the first key already says how far it is.
//       1 Weak         anything shorter than 12, or 12+ with one kind of character
//       2 Fair         12+ characters, two kinds
//       3 Strong       12+ characters, three kinds (what the API asks for)
//       4 Very strong  14+ characters, all four kinds
//     The four kinds are the API rule's classes: small letters, capitals, digits and the rule's punctuation set (a
//     space, or any other character, counts for none), as the hosted calcStrength counts them too.
//     Length is the rule's own count (core/signin passwordLength: code points, so an emoji is one character), so level 3
//     is never shown for a password the rule refuses as too short.
//   - generatePassword draws 20 characters from the Web Crypto source it is given (never Math.random): one of each kind
//     first, the rest from all four sets, then a Fisher-Yates shuffle, every draw by rejection sampling so no character
//     is likelier than another. No look-alikes (I l 1 O 0); every symbol is in the API's accepted punctuation set. The
//     result passes passwordFitsRule and scores 4.
import { PASSWORD_CLASSES, passwordLength } from '@core/signin';

export type StrengthScore = 0 | 1 | 2 | 3 | 4;

/** The four kinds of character a password may use. */
/** The API rule's classes (core/signin PASSWORD_CLASSES), so a level never promises a kind the rule does not count. */
function kinds(pw: string): number {
  return PASSWORD_CLASSES.filter((re) => re.test(pw)).length;
}

export function scorePassword(pw: string): StrengthScore {
  if (!pw) return 0;
  const n = kinds(pw);
  const len = passwordLength(pw);
  if (len >= 14 && n >= 4) return 4;
  if (len >= 12 && n >= 3) return 3;
  if (len >= 12 && n >= 2) return 2;
  return 1;
}

export const GENERATE_SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*_+-=?'] as const;
export const GENERATE_LENGTH = 20;

/** The one source a generated password may come from. */
export type RandomSource = Pick<Crypto, 'getRandomValues'>;

/** Uniform in [0, max): a byte at or above the largest multiple of max is drawn again. */
function randomIndex(max: number, source: RandomSource): number {
  const limit = 256 - (256 % max);
  const buf = new Uint8Array(1);
  let v: number;
  do {
    source.getRandomValues(buf);
    v = buf[0] ?? 0;
  } while (v >= limit);
  return v % max;
}

export function generatePassword(source: RandomSource): string {
  const all = GENERATE_SETS.join('');
  const chars = GENERATE_SETS.map((set) => set.charAt(randomIndex(set.length, source)));
  while (chars.length < GENERATE_LENGTH) chars.push(all.charAt(randomIndex(all.length, source)));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, source);
    const tmp = chars[i] as string;
    chars[i] = chars[j] as string;
    chars[j] = tmp;
  }
  return chars.join('');
}

/** The page's Web Crypto source, or null where there is none (then no Generate button: a guessable password under a
 *  "strong" label is worse than no shortcut). */
export function randomSource(): RandomSource | null {
  const c = (globalThis as { crypto?: Partial<Crypto> }).crypto;
  return c && typeof c.getRandomValues === 'function' ? (c as RandomSource) : null;
}
