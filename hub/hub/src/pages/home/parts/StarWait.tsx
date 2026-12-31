// One line and the star button in the Free card of Plans, for who waits for a free server (pages/billing/free/FreeCard.tsx decides
// when). It promises nothing for a star. Like the button in the first page's head (StarOffer.tsx) it goes for good once it was
// followed, there or here: one preference for both.
import { useCallback } from 'react';
import { usePrefUpdate } from '@core';
import { formatNumber, StarButton, useStrings } from '@kit';
import { parsePrefs } from '../logic';
import { SDK_REPO, useSdkStars } from '../stars';
import { pageTitle } from './focus';
import strings from './star.strings.en.json';

/** Nothing once it was followed; an empty place, as high as the line, while that is not known yet. It is the page's one highlighted
 *  button. `bare`: the button alone, in a row with other buttons (pages/onboarding/StarBeside.tsx). */
export function StarWait({ bare = false }: { bare?: boolean }) {
  // With the first page's own parser, never a shorter one: core keeps the parser of whoever asks first for a key, and after Plans
  // the first page would read its cards with it.
  const { value, update, status } = usePrefUpdate('hub_home_v1', parsePrefs);
  const followed = useCallback(() => {
    update((p) => (p.starHidden ? p : { ...p, starHidden: true }));
    // The button goes with its press: the keyboard's place moves to the page's title.
    pageTitle()?.focus({ preventScroll: true });
  }, [update]);
  if (status === 'loading') return <span aria-hidden="true" />;
  if (status === 'locked' || value.starHidden === true) return null;
  return <Line bare={bare} onFollowed={followed} />;
}

function Line({ bare, onFollowed }: { bare: boolean; onFollowed: () => void }) {
  const t = useStrings(strings);
  const stars = useSdkStars();
  const shown = stars === null ? undefined : formatNumber(stars);
  return (
    <>
      {!bare && <span>{t('wait')}</span>}
      <StarButton primary href={SDK_REPO} label={t('go')} count={shown} name={stars === null || shown === undefined ? t('name') : t('named', { count: stars, n: shown })} onPress={onFollowed} />
    </>
  );
}
