// StarButton in the terminal: the words and the number in one link button.
import type * as Web from './StarButton';
import { LinkButton } from '../controls/Button';

export type { StarButtonProps } from './StarButton';

/** Terminal StarButton — ask for a star on a public repository, with its number of stars. */
export const StarButton: typeof Web.StarButton = ({ href, label, count, name, onPress }) => (
  <LinkButton variant="secondary" chip={false} icon="star" href={href} aria-label={name} onPress={onPress}>
    {count === undefined ? label : `${label} ${count}`}
  </LinkButton>
);
