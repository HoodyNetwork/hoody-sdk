// HeaderReadout in the terminal: one line, the label and the value ("Balance $44.00"), the label muted and the value
// bold; with a note, the note after it on the same line, muted (a terminal has few rows: the note takes a line of its
// own, under the figure, only where the line cannot hold both). A tone reads without colour: `warn` leads with the warning
// mark (!), `pending` with the pending mark (◷), each in its tone's colour. Reading: the label and a short dotted
// placeholder, the group busy and `loadingLabel` in the tree. A failed read: the error mark, the message and, with
// `onRetry`, a focusable text button (disabled while `retrying`). Every word comes from the caller (the retry falls back
// to the kit's own "Try again"), as on the web.
import type * as Web from './HeaderReadout';
import { TextButton } from '../controls/Link';
import { SrOnly } from '../data/Display';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { Inline } from './termParts';
import { Box, Text } from '@term/prim';

export type { HeaderReadoutProps } from './HeaderReadout';

/** What stands in for the value while it is read: a short dotted run, the width of a small amount. */
const PLACEHOLDER = '····';

const empty = (n: unknown): boolean => n === undefined || n === null || n === false || n === '';

/** Terminal HeaderReadout — show a short reading and optional note in the page header. */
export const HeaderReadout: typeof Web.HeaderReadout = ({ label, value, tone = 'neutral', note, loading = false, loadingLabel, error, onRetry, retryLabel, retrying = false, 'aria-label': ariaLabel }) => {
  const t = useStrings(kitStrings);
  const failed = error !== undefined && error !== '';
  const reading = !failed && loading;
  const line = failed ? (
    <Box dir="row" gapX={1} shrink={1} minWidth={0}>
      <Text colour="danger" bold shrink={0}><Icon name="error" /></Text>
      {/* noDetails: the message is the caller's fixed sentence for a failed read, never the API's words */}
      <Box dir="row" shrink={1} minWidth={0} sem={{ role: 'alert' }}><Text colour="ink" truncate shrink={1}>{error}</Text></Box>
      {onRetry && <TextButton onPress={onRetry} isDisabled={retrying}>{retryLabel ?? t('action.retry')}</TextButton>}
    </Box>
  ) : (
    <Box dir="row" gapX={1} shrink={1} minWidth={0}>
      {tone === 'warn' && <Text colour="warn" bold shrink={0}><Icon name="warn" /></Text>}
      {tone === 'pending' && <Text colour="muted" bold shrink={0}><Icon name="clock" /></Text>}
      <Text colour="muted" truncate shrink={1}>{label}</Text>
      {reading ? (
        <>
          <Text colour="faint" shrink={0}>{PLACEHOLDER}</Text>
          {loadingLabel && <SrOnly>{loadingLabel}</SrOnly>}
        </>
      ) : (
        typeof value === 'string' || typeof value === 'number'
          ? <Text colour="ink" bold shrink={0}>{String(value)}</Text>
          : !empty(value) && <Box dir="row" shrink={0}>{value}</Box>
      )}
    </Box>
  );
  return (
    <Box dir="row" wrap gapX={2} shrink={1} minWidth={0} maxWidth="100%" sem={{ role: 'group', ...(ariaLabel ? { name: ariaLabel } : {}), ...(reading ? { busy: true } : {}) }}>
      {line}
      {!empty(note) && <Inline truncate>{note}</Inline>}
    </Box>
  );
};
