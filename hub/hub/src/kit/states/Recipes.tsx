// Empty-state recipes: the four empties every page meets, with the words and actions fixed so
// pages stop inventing their own. Each is an EmptyState (or its compact line) underneath.
import { useEffect, type ReactNode } from 'react';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { ShellPicture } from '../drawings/ShellPicture';
import type { IconName } from '../icons';
import { useStrings } from '../strings';
import { useShellData } from '../../shell/context';
import { EmptyState } from './States';
import stateStrings from './strings.en.json';

type Size = 'sm' | 'md' | 'compact';

export interface FirstUseStateProps {
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** What the place is for ("Your computers live here"). */
  title: string;
  /** What you get, in one sentence: this is the only teaching the person sees. */
  body: ReactNode;
  /** The one primary action (an accent Button: "New computer"). Required: a first use always leads somewhere. */
  action: ReactNode;
  /** The Guide topic ("How computers work"), as a kit Link. */
  learn?: ReactNode;
  /** A keyboard hint (<Shortcut keys="n" /> plus words). */
  hint?: ReactNode;
  /** Choose the component size for the available space. */
  size?: Size;
  /** A kit `Drawing` in place of the icon tile (EmptyState `picture`). */
  picture?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** Nothing here yet, and the person has never made one: teach in a sentence, offer the first step. */
export function FirstUseState({ icon, title, body, action, learn, hint, size = 'md', picture, className }: FirstUseStateProps) {
  return <EmptyState icon={icon} title={title} body={body} action={action} secondary={learn} hint={hint} size={size} picture={picture} className={className} />;
}

export interface NoMatchStateProps {
  /** Clears search and filters: nothing is wrong, the filters are too narrow. The only action without `further`. */
  onClear: () => void;
  /** The way on where the same words can find more (deeper folders): the main action, with Clear filters as text beside it. */
  further?: { readonly label: string; readonly onPress: () => void };
  /** Override the title ("No bots match "atlas""). */
  title?: string;
  /** Choose the component size for the available space. */
  size?: Size;
  /** Extra class for the component root. */
  className?: string;
}

/** Data exists but the search or filters hide all of it. Shown in place of the table body. */
export function NoMatchState({ onClear, further, title, size = 'sm', className }: NoMatchStateProps) {
  const t = useStrings(stateStrings);
  const clear = <TextButton onPress={onClear}>{t('recipe.noMatch.clear')}</TextButton>;
  const action = further ? (
    // The label holds the words searched for, of any length: it stays inside the state and wraps.
    <Button literal shrink wrap icon="search" onPress={further.onPress}>{further.label}</Button>
  ) : size === 'compact' ? clear : (
    <Button icon="x" onPress={onClear}>
      {t('recipe.noMatch.clear')}
    </Button>
  );
  return <EmptyState icon="filter" title={title ?? t('recipe.noMatch.title')} body={t('recipe.noMatch.body')} action={action} secondary={further ? clear : undefined} size={size} className={className} />;
}

export interface NoAccessStateProps {
  /** What to do instead, when the page knows (a link to switch realm, or who owns it). */
  body?: ReactNode;
  /** One way out (a kit Link back to the list, or "Switch realm"). */
  action?: ReactNode;
  /** The way out of a session that cannot use this page (an access key, a realm sign-in): the shell's own Sign out as
   * the state's action (Leave the Hub in the terminal, which never takes the focus by itself: Tab reaches it).
   * Nothing when the shell has no sign-out. `action` wins when both are given. */
  signOut?: boolean;
  /** Title shown above the content. */
  title?: string;
  /** The picture: a lock unless the reason is not about access (a part that is not released yet names its own). */
  icon?: IconName;
  /** Choose the component size for the available space. */
  size?: Size;
  /** Extra class for the component root. */
  className?: string;
}

/** The thing exists but this login can't see it. Never says whether it exists when that would leak. */
export function NoAccessState({ body, action, signOut, title, icon = 'lock', size = 'md', className }: NoAccessStateProps) {
  const t = useStrings(stateStrings);
  const shell = useShellData();
  const way =
    action ??
    (signOut && shell.signOut ? (
      <Button icon="logout" onPress={shell.signOut}>
        {t('recipe.noAccess.signOut')}
      </Button>
    ) : undefined);
  return <EmptyState icon={icon} title={title ?? t('recipe.noAccess.title')} body={body ?? t('recipe.noAccess.body')} action={way} size={size} className={className} />;
}

export interface OfflineStateProps {
  /** Read again. Also runs on its own when the browser says the connection is back. */
  onRetry?: () => void;
  /** A retry is already in progress. */
  retrying?: boolean;
  /** Choose the component size for the available space. */
  size?: Size;
  /** Extra class for the component root. */
  className?: string;
}

/** No connection and nothing read yet. With older data on screen, use a warning Band instead. */
export function OfflineState({ onRetry, retrying, size = 'md', className }: OfflineStateProps) {
  const t = useStrings(stateStrings);
  useEffect(() => {
    if (!onRetry) return;
    const back = () => onRetry();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [onRetry]);
  const action = !onRetry ? undefined : size === 'compact' ? (
    <TextButton onPress={onRetry} isDisabled={retrying}>
      {t('state.retry')}
    </TextButton>
  ) : (
    <Button icon="reload" onPress={onRetry} busy={retrying}>
      {t('state.retry')}
    </Button>
  );
  return <EmptyState icon="globe" picture={size === 'md' ? <ShellPicture kind="offline" /> : undefined} title={t('recipe.offline.title')} body={t('recipe.offline.body')} action={action} size={size} className={className} />;
}
