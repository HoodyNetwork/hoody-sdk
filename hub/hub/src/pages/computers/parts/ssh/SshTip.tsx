// One quiet line wherever an SSH key is added (the SSH window of a computer, Keys, New computer): SSH is one way in, the terminal
// and the agent stand in the Hub as well. Its two ways open that computer; one that can't work now is not there. The terminal Hub
// has neither, so it draws nothing.
import { chooseComputer, computerHandle, hostEnv, useCurrentComputer, type ComputerRow } from '@core';
import { Icon, Link, TextButton, usePageLink, useStrings } from '@kit';
import { askOn, focusAskDock, openAskDock } from '@kit/ask';
import { afterDockDrawn } from '@kit/ask.web';
import { bucket } from '../../logic';
import type { Computer } from '../../types';
import { useIsElsewhere } from '../elsewhere';
import s from './ssh.module.css';
import strings from './SshTip.strings.en.json';

/** What it reads of a computer: a row of the list. */
export type SshTipComputer = ComputerRow & Partial<Pick<Computer, 'realm_ids'>> & { name: string; hoody_kit?: unknown; server_expired?: unknown };

/** `c`: the computer; none while it is not known or not made yet. `hold`: a key stands in the box, which leaving would drop: the
 *  ways are away, their place stays. `onLeave`: closes the window around it. */
export function SshTip({ c, hold = false, onLeave }: { c?: SshTipComputer | null | undefined; hold?: boolean; onLeave?: () => void }) {
  const t = useStrings(strings);
  const board = usePageLink('board');
  const isElsewhere = useIsElsewhere();
  const current = useCurrentComputer()?.container.id;
  // Made without the Hoody Kit a computer has no terminal and no agent: SSH is its way in. The words name both, so both must be served.
  if (hostEnv().browserPage !== true || c?.hoody_kit === false || !board || !askOn()) return null;
  // Outside the realm chosen at the top it can't become the current computer, which both ways need.
  const up = c && c.server_expired !== true && bucket(c.status) === 'running' && (c.id === current || !isElsewhere(c)) ? c : null;
  // The top bar goes to this computer with the page or the panel that opens.
  const leave = () => {
    if (up) chooseComputer(up);
    onLeave?.();
  };
  const ask = () => {
    leave();
    openAskDock();
    afterDockDrawn(focusAskDock);
  };
  return (
    <div className={s.tip}>
      <Icon name="info" size="sm" />
      <div className={s.tipWords}>
        <p>{t('tip')}</p>
        {up ? (
          <div className={s.tipWays} data-hold={hold ? '' : undefined}>
            <Link variant="nav" underlined href={`${board.href}/open/${encodeURIComponent(computerHandle(up))}/terminal-1`} onPress={leave}>{t('terminal')}</Link>
            <TextButton onPress={ask}>{t('ask')}</TextButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
