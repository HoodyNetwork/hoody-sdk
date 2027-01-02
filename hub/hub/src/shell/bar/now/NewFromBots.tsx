// In the bell's window, after what needs the person: the Bots that have written something nobody has seen, each with its first words. A press opens the chat,
// and that is what takes the row away, on every device; the window itself marks nothing as seen.
import { useState } from 'react';
import { Button, Link } from 'react-aria-components';
import { newestUnseen } from '@core';
import { UnreadMark } from '@kit';
import { Face } from '@kit/chat/Face';
import { cx } from '@kit/controls/Button';
import { formatRelative } from '@kit/format';
import mark from '@kit/overlays/rowMark.module.css';
import { useStrings } from '@kit/strings';
import { useShellData } from '../../context';
import { botHref } from '../../menuWork';
import { newsLine } from '../../news';
import { usePageLink } from '../../pageLinks';
import { ReadGroup } from './Since';
import strings from './strings.en.json';
import s from './now.module.css';

/** As many as the group shows on the Notifications page. */
const MOST = 3;

export function NewFromBots({ close }: { close: () => void }) {
  const t = useStrings(strings);
  const { realmId, reports } = useShellData();
  const page = usePageLink('bots');
  // All that the bell counts, also a Bot that is open and not read yet. By time alone: a failed run has its red mark and its word, not
  // a place of its own.
  const rows = newestUnseen(reports);
  const [all, setAll] = useState(false);
  if (!page || !rows.length) return null;
  return <ReadGroup title={t('new.bots')} count={rows.length}>
    <ul>{rows.slice(0, all ? undefined : MOST).map((r) => <li key={r.key}>
      <Link className={cx(s.who, mark.ofList)} href={botHref('/bots', r.key, r.key.split('~')[1] ?? '', realmId)} onPress={close}>
        <UnreadMark unread label="" />
        <span className={s.face}><Face kind="bot" size={32} name={r.name} state={r.report.failed ? 'failed' : 'rest'} /></span>
        <span className={s.words}><bdi>{r.name}</bdi><small data-bad={r.report.failed ? '' : undefined}>{[r.report.failed && !r.report.message ? t('new.failed') : '', newsLine(r)].filter(Boolean).join(' · ')}</small></span>
        <time className={s.when}>{formatRelative(r.report.at)}</time>
      </Link>
    </li>)}</ul>
    {rows.length > MOST && !all && <Button className={s.rest} onPress={() => setAll(true)}>{t('new.more', { n: rows.length - MOST })}</Button>}
  </ReadGroup>;
}
