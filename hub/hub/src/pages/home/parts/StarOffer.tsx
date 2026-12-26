// The small star button beside the greeting of a person who waits for a free server: "Give a star" and the number of
// stars, a plain link to the SDK's public repository. It promises nothing for a star. HomePage decides when it stands
// (calm setup states of an account that pays for nothing, until its link or the Welcome panel's was followed: once per
// sign-in in this browser). The number comes from the Hoody API, never from GitHub; without one the button shows its
// words alone.
import { useLayoutEffect } from 'react';
import { formatNumber, StarButton, useStrings } from '@kit';
import { useSdkStars } from '../data';
import strings from '../strings.en.json';
import { SDK_REPO } from './Welcome';

/** `onGoing` (one function for the page's life) is called as the button goes, while it is still in the page. */
export function StarOffer({ onFollowed, onGoing }: { onFollowed: () => void; onGoing: () => void }) {
  const t = useStrings(strings);
  useLayoutEffect(() => onGoing, [onGoing]);
  const stars = useSdkStars();
  const shown = stars === null ? undefined : formatNumber(stars);
  return (
    <StarButton
      href={SDK_REPO}
      label={t('star.go')}
      count={shown}
      name={stars === null || shown === undefined ? t('star.name') : t('star.named', { count: stars, n: shown })}
      onPress={onFollowed}
    />
  );
}
