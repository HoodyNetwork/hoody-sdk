// The empty-state recipes in the terminal: the web's four, each the kit EmptyState underneath with the same words and
// actions. The only difference is OfflineState's "connection is back" signal: the web file listens on `window`, which
// the terminal refuses (TERM_GLOBAL: an OfflineState with onRetry stopped the page), so here it comes from the host
// (hostEnv().onLifecycle('online')), the one owner of that event on every platform.
import { useEffect } from 'react';
import type * as Web from './Recipes';
import { hostEnv } from '../../core/host-env';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { useStrings } from '../strings';
import { useShellData } from '../../shell/context';
import { EmptyState } from './States';
import stateStrings from './strings.en.json';

export type { FirstUseStateProps, NoMatchStateProps, NoAccessStateProps, OfflineStateProps } from './Recipes';

/** Terminal FirstUseState — introduce a feature and its first action. */
export const FirstUseState: typeof Web.FirstUseState = ({ icon, title, body, action, learn, hint, size = 'md' }) => (
  <EmptyState icon={icon} title={title} body={body} action={action} secondary={learn} hint={hint} size={size} />
);

/** Terminal NoMatchState — explain an empty search result and offer a way to reset it. */
export const NoMatchState: typeof Web.NoMatchState = ({ onClear, further, title, size = 'sm' }) => {
  const t = useStrings(stateStrings);
  const clear = <TextButton onPress={onClear}>{t('recipe.noMatch.clear')}</TextButton>;
  const action = further
    ? <Button literal icon="search" onPress={further.onPress}>{further.label}</Button>
    : size === 'compact' ? clear : <Button icon="x" onPress={onClear}>{t('recipe.noMatch.clear')}</Button>;
  return <EmptyState icon="filter" title={title ?? t('recipe.noMatch.title')} body={t('recipe.noMatch.body')} action={action} secondary={further ? clear : undefined} size={size} />;
};

/** Terminal NoAccessState — explain why the current account cannot open the requested content. */
export const NoAccessState: typeof Web.NoAccessState = ({ body, action, signOut, title, icon = 'lock', size = 'md' }) => {
  const t = useStrings(stateStrings);
  const shell = useShellData();
  // The shell's signOut is the terminal's Leave (TermShell pageData): it leaves the Hub and never signs the CLI out. It
  // never takes the focus by itself: the arrival guard holds back only the first Enter or Space on a control the Hub
  // focused, so a second Enter, or a space typed into a search the person thought was open ("/my domain"), would leave
  // the Hub. Tab reaches it, and Enter there leaves.
  const way =
    action ??
    (signOut && shell.signOut ? (
      <Button icon="logout" onPress={shell.signOut}>
        {t('recipe.noAccess.leave')}
      </Button>
    ) : undefined);
  return <EmptyState icon={icon} title={title ?? t('recipe.noAccess.title')} body={body ?? t('recipe.noAccess.body')} action={way} size={size} />;
};

/** Terminal OfflineState — describe an unavailable connection and its retry action. */
export const OfflineState: typeof Web.OfflineState = ({ onRetry, retrying, size = 'md' }) => {
  const t = useStrings(stateStrings);
  useEffect(() => {
    if (!onRetry) return;
    return hostEnv().onLifecycle('online', () => onRetry());
  }, [onRetry]);
  const action = !onRetry ? undefined : size === 'compact'
    ? <TextButton onPress={onRetry} isDisabled={retrying}>{t('state.retry')}</TextButton>
    : <Button icon="reload" onPress={onRetry} busy={retrying}>{t('state.retry')}</Button>;
  return <EmptyState icon="globe" title={t('recipe.offline.title')} body={t('recipe.offline.body')} action={action} size={size} />;
};
