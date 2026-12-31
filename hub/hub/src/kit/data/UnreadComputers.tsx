// UnreadComputers: the computers a list could not read, as ONE quiet row at its end. A press opens a panel that has them by reason, each
// with its name and the one thing that helps. Never one sentence per computer: an account can have hundreds. With a single computer the
// row names it. Nothing to say: it draws nothing. Computers whose access rules keep this Hub out stand first in the panel, with the way
// to the rules in place of "Refresh"; the row says that reason where it is the only fault.
import { useState, type ReactNode } from 'react';
import { Button as Press } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Link, TextButton } from '../controls/Link';
import { Icon } from '../icons';
import { Heading, HeadingBelow } from '../layouts/anatomy/Heading';
import { Popover, Tooltip } from '../overlays/Popover';
import { useStrings } from '../strings';
import { ComputerMark } from './ComputerMark';
import { ShutOutNote } from './ShutOut';
import { useShutUnread } from './UnreadComputers.shut';
import { groupUnread, nameParts, unreadSaid, type UnreadReason } from './UnreadComputers.pure';
import strings from './UnreadComputers.strings.en.json';
import s from './UnreadComputers.module.css';

export interface UnreadComputer {
  id: string;
  name: string;
  reason: UnreadReason;
  /** Its own page. */
  href: string;
  color?: string | undefined;
  /** Reads it again. */
  refresh?: (() => void) | undefined;
  /** Signs its agent in; drawn under its row once the person asks for it. */
  signIn?: (() => ReactNode) | undefined;
}

export interface UnreadComputersProps {
  computers: readonly UnreadComputer[];
  /** `menu`: a row in the columns of a left menu; `list` (default): a line at the end of a page's list. */
  place?: 'menu' | 'list';
}

/** So many of one reason stand open; the others are one press away. */
const FEW = 5;

export function UnreadComputers({ computers, place = 'list' }: UnreadComputersProps) {
  const t = useStrings(strings);
  const press = useDisabledPressRef<HTMLButtonElement>();
  const { shut, others, reason, only } = useShutUnread(computers);
  if (!computers.length) return null;
  const said = unreadSaid(computers);
  const words = only ? reason : t(`row.${said.kind}`, { count: said.rows.length, name: said.rows[0]!.name });
  return (
    <Popover label={t('title')} title={t('title')} width="lg" phone="sheet" placement="end"
      trigger={<Press ref={press} className={cx(s.row, place === 'menu' && s.menu)} data-row="">
        <span className={s.sign}><Icon name={only ? 'lock' : said.kind === 'fault' ? 'warn' : 'info'} size="sm" /></span>
        <span className={cx(s.words, only && s.whole)}>{words}</span>
        <Icon name="chevron-right" size="sm" />
      </Press>}>
      {(close) => <>
        <p className={s.lede}>{t('lede')}</p>
        {shut.length > 0 && <div className={s.shut}><ShutOutNote computers={shut} full onFollow={close} /></div>}
        {groupUnread(others).map((g) => <Group key={g.reason} title={t(`group.${g.reason}`)} rows={g.rows} close={close} />)}
      </>}
    </Popover>
  );
}

function Group({ title, rows, close }: { title: string; rows: readonly UnreadComputer[]; close: () => void }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  // One more than that stands too: a line that says so takes the same room.
  const long = rows.length > FEW + 1;
  return (
    <div className={s.group} role="group" aria-label={title}>
      <div className={s.head}><HeadingBelow level={2}><Heading>{title}</Heading></HeadingBelow><span className={s.count}>{rows.length}</span></div>
      <ul className={s.list}>{(long && !all ? rows.slice(0, FEW) : rows).map((c) => <Row key={c.id} computer={c} close={close} />)}</ul>
      {long && <div className={s.all}><TextButton onPress={() => setAll(!all)}>{all ? t('less') : t('all', { count: rows.length })}</TextButton></div>}
    </div>
  );
}

function Row({ computer: c, close }: { computer: UnreadComputer; close: () => void }) {
  const t = useStrings(strings);
  const [asks, setAsks] = useState(false);
  const [start, end] = nameParts(c.name);
  const on = (action: string) => t('on', { action, name: c.name });
  return (
    <li className={s.computer}>
      <div className={s.line}>
        <ComputerMark color={c.color} />
        <Tooltip content={c.name} placement="top">
          <Link className={s.name} href={c.href} onPress={close} aria-label={c.name}><bdi className={s.start}>{start}</bdi>{end && <bdi className={s.end}>{end}</bdi>}</Link>
        </Tooltip>
        {c.signIn ? <TextButton aria-label={on(t('signIn'))} aria-expanded={asks} onPress={() => setAsks(!asks)}>{t('signIn')}</TextButton>
          : c.refresh ? <TextButton aria-label={on(t('refresh'))} onPress={c.refresh}>{t('refresh')}</TextButton>
            : <Link className={s.open} underlined href={c.href} onPress={close} aria-label={on(t('open'))}>{t('open')}</Link>}
      </div>
      {asks && c.signIn && <div className={s.under}>{c.signIn()}{c.refresh && <TextButton aria-label={on(t('refresh'))} onPress={c.refresh}>{t('refresh')}</TextButton>}</div>}
    </li>
  );
}
