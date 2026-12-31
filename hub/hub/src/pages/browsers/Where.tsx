// On which computer a browser runs: the computer's colour, its country's flag and its name. The browser's number stands behind
// it only from the second on; pointing at it says it in full ("browser-1 on atlas").
import { ComputerLink, ComputerMark, useStrings } from '@kit';
import { PickFlag } from '../../kit/pick';
import type { Item } from './logic';
import strings from './strings.en.json';
import s from './browser.module.css';

/** `link`: the name leads to the computer and has its card and menu. Not in a window's list, where a press would leave the window. */
export function Where({ at, link = false }: { at: Pick<Item, 'host' | 'country' | 'index'>; link?: boolean }) {
  const t = useStrings(strings);
  const names = { computer: at.host.name, n: at.index };
  const signs = <><ComputerMark color={at.host.color} /><PickFlag code={at.country ?? undefined} computer={at.host.id} /></>;
  if (!link) return <span className={s.where}>{signs}<span title={t('address', names)}>{at.index > 1 ? t('menuName', names) : at.host.name}</span></span>;
  return (
    <span className={s.where}>{signs}
      <span className={s.whereName}>
        <ComputerLink name={at.host.name} id={at.host.id} variant="quiet" cut sign={false} />
        {at.index > 1 && <span title={t('address', names)}>· {at.index}</span>}
      </span>
    </span>
  );
}
