// In the terminal: the same one line, and under it a short line per reason with the first names. A computer that is off is only counted.
import type * as Web from './UnreadComputers';
import { AreaRest, AreaRestRow } from '../layouts/AreaGroup';
import { useStrings } from '../strings';
import { useShutUnread } from './UnreadComputers.shut';
import { groupUnread, unreadSaid } from './UnreadComputers.pure';
import strings from './UnreadComputers.strings.en.json';

export type { UnreadComputer, UnreadComputersProps } from './UnreadComputers';

const NAMED = 5;

export const UnreadComputers: typeof Web.UnreadComputers = ({ computers }) => {
  const t = useStrings(strings);
  const { shut, others, reason, only } = useShutUnread(computers);
  if (!computers.length) return null;
  const said = unreadSaid(computers);
  const words = only ? reason : t(`row.${said.kind}`, { count: said.rows.length, name: said.rows[0]!.name });
  const few = (rows: readonly { name: string }[], named = NAMED): string => {
    const names = rows.slice(0, named).map((c) => c.name), more = rows.length - names.length;
    return [...names, ...(more ? [`${names.length ? '+' : ''}${more}`] : [])].join(', ');
  };
  return (
    <AreaRest id="unread" title={words}>
      {computers.length > 1 && shut.length > 0 && <AreaRestRow name={only ? t('title') : reason.replace(/[.。]$/, '')} state={few(shut)} />}
      {computers.length > 1 && groupUnread(others).map((g) => <AreaRestRow key={g.reason} name={t(`group.${g.reason}`)} state={few(g.rows, g.reason === 'off' ? 0 : NAMED)} />)}
    </AreaRest>
  );
};
