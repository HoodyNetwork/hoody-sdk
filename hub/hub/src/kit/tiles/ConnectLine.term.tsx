// The line in the terminal: the sentence on as many rows as it needs, the button under it.
import type * as Web from './ConnectLine';
import { Button } from '../controls/Button';
import { EmptyState } from '../states/States';
import { useTileStrings } from './tile.words';

export type { ConnectLineProps } from './ConnectLine';

export const ConnectLine: typeof Web.ConnectLine = ({ text, onConnect }) => {
  const t = useTileStrings();
  return <EmptyState size="sm" icon="link" title={text} action={onConnect && <Button size="sm" variant="primary" onPress={onConnect}>{t('connect')}</Button>} />;
};
