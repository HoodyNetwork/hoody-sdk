// One way on after a refused turn (LineWay), on the web and in the terminal: a link; for another model the host's own switch where it
// has one; and for a page that sets something up on the computer the Hub shows, a button that shows the chat's own computer first.
import { chooseComputer, useCurrentComputer } from '@core';
import { Button, LinkButton } from '../controls/Button';
import { useGo } from '../nav';
import type { LineWay } from './source';

export function WayButton({ way, onSwitchModel }: { way: LineWay; onSwitchModel?: (() => void) | undefined }) {
  if (way.on) return <ThereButton way={way} on={way.on} />;
  return way.model && onSwitchModel
    ? <Button variant="secondary" size="sm" onPress={onSwitchModel} literal>{way.label}</Button>
    : <WayLink way={way} />;
}

const WayLink = ({ way }: { way: LineWay }) => <LinkButton href={way.href} variant="secondary" size="sm" literal>{way.label}</LinkButton>;

/** Only this one asks which computer the Hub shows. */
function ThereButton({ way, on }: { way: LineWay; on: NonNullable<LineWay['on']> }) {
  const go = useGo();
  const shown = useCurrentComputer()?.container.id;
  return on.id === shown ? <WayLink way={way} />
    : <Button variant="secondary" size="sm" onPress={() => { chooseComputer(on); go(way.href); }} literal>{way.label}</Button>;
}
