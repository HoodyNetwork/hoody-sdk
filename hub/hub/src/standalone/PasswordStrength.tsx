// PasswordStrength.tsx: the strength meter under the new password on "Create your account" (Signup.tsx), as approved
// in the sign-up design and drawn like the sign-up page a Hoody serves.
//
// Contract:
//   - Four segments under the field, borderless; as many fill in the level's colour as the score (passwordStrength.ts).
//     Under them one wrapping line: a small square in the level's colour, the level word in ink, then the detail in muted
//     text. At rest (an empty field) the track alone and "Minimum 12 characters".
//   - Colour is never the only signal: the word names the level and the number of filled segments repeats it. The
//     segments and the square are decoration (aria-hidden); the line is the field's description, so it is read with the
//     field, and a polite status so a change of level is announced.
//   - Advice only: Create account is never held back by the meter (the API rule is core/signin.ts passwordFitsRule).
import { useStrings } from '@kit/strings';
import type { StrengthScore } from './passwordStrength';
import s from './PasswordStrength.module.css';
import strings from './strings.en.json';

type Key = keyof typeof strings;

const LEVEL: Record<Exclude<StrengthScore, 0>, { word: Key; detail: Key }> = {
  1: { word: 'up.strength.weak', detail: 'up.strength.weakDetail' },
  2: { word: 'up.strength.fair', detail: 'up.strength.fairDetail' },
  3: { word: 'up.strength.strong', detail: 'up.strength.strongDetail' },
  4: { word: 'up.strength.veryStrong', detail: 'up.strength.veryStrongDetail' },
};

/** Spans only: it is drawn inside the field's description (a span). */
export function PasswordStrength({ score }: { score: StrengthScore }) {
  const t = useStrings(strings);
  const level = score === 0 ? null : LEVEL[score];
  return (
    <span className={s.meter} data-strength={score} data-password-strength="">
      <span className={s.bar} aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={n <= score ? s.filled : undefined} />
        ))}
      </span>
      <span className={s.row} role="status">
        {level ? (
          <>
            <strong className={s.level}>{t(level.word)}</strong>
            <span className={s.detail}>{t(level.detail)}</span>
          </>
        ) : (
          <span className={s.detail}>{t('up.strength.rest')}</span>
        )}
      </span>
    </span>
  );
}
