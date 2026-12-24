// What a page has to say under its places: one line about the choice, and the list that could not be read with its Retry
// and Details. The same on the web and in the terminal (every part here has its terminal form).
import { TextButton } from '../controls/Link';
import { RowNote } from '../data/Display';
import { Row, Stack } from '../layouts/Stack';
import { ErrorDetails } from '../states/ErrorDetails';

/** The list of places could not be read: said under the rows, never in the way of the choice. */
export interface PlacesUnread {
  /** What could not be read, and what that means here. */
  text: string;
  /** The rejection, for Details. */
  error: unknown;
  /** The words on Retry. */
  retryLabel: string;
  /** Reads the list again; leave it out when trying again can't help. */
  onRetry?: () => void;
}

export function PlaceNote({ note, unread }: { note?: string; unread?: PlacesUnread }) {
  if (!note && !unread) return null;
  return (
    <Stack gap={2}>
      {note && <RowNote>{note}</RowNote>}
      {unread && (
        <div data-places-unread="">
          <Stack gap={2}>
            <RowNote>{unread.text}</RowNote>
            <Row gap={2} align="center" wrap>
              {unread.onRetry && <TextButton literal onPress={unread.onRetry}>{unread.retryLabel}</TextButton>}
              <ErrorDetails error={unread.error} mode="button" />
            </Row>
          </Stack>
        </div>
      )}
    </Stack>
  );
}
