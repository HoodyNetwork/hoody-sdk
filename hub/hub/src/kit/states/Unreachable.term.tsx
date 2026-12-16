// UnreachableState in the terminal: the kit's state block in the warning tone ("!"). `compact` is its one-line form:
// the mark and the title, then "·", Try again and Details as a group that moves to the next row whole when the row is
// short. `sm` and `md` are the kit EmptyState with Try again, the page's other way out and Details in its one action
// row. The words and the "last answered" rule are the web's.
import type * as Web from './Unreachable';
import { Box } from '@term/prim';
import { StateBlock } from '@term/kit';
import { Button } from '../controls/Button';
import { formatRelative } from '../format';
import { useStrings } from '../strings';
import { ErrorDetails } from './ErrorDetails';
import { useErrorInfo } from './errorDetails.pure';
import { EmptyState } from './States';
import stateStrings from './strings.en.json';

export type { UnreachableStateProps } from './Unreachable';

/** Terminal UnreachableState — explain an unreachable computer and offer the available next action. */
export const UnreachableState: typeof Web.UnreachableState = ({ computer, lastSeen, onRetry, retrying, secondary, error, size = 'md', now }) => {
  const t = useStrings(stateStrings);
  const info = useErrorInfo(error);
  const at = now ?? Date.now();
  const title = computer ? t('unreach.titleNamed', { computer }) : t('unreach.title');
  const seen = typeof lastSeen === 'number' && Number.isFinite(lastSeen) && lastSeen > 0 && lastSeen <= at;
  const body = seen ? `${t('unreach.lastSeen', { when: formatRelative(lastSeen, at) })} ${t('unreach.why')}` : t('unreach.why');
  const details = info ? <ErrorDetails error={info} mode="button" /> : null;
  if (size === 'compact') {
    return (
      <StateBlock size="line" tone="warn" sem={{ role: 'status' }} title={title}
        actions={<><Button size="sm" variant="ghost" onPress={onRetry} isDisabled={retrying}>{t('state.retry')}</Button>{details}</>} />
    );
  }
  return (
    <Box dir="column" shrink={0} sem={{ role: 'status' }}>
      <EmptyState
        icon="warn"
        size={size}
        title={title}
        body={body}
        action={<Button icon="reload" onPress={onRetry} busy={retrying}>{t('state.retry')}</Button>}
        secondary={<>{secondary}{details}</>}
      />
    </Box>
  );
};
