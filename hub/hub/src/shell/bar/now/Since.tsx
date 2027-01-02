// "Finished since your last visit": Home's lines (pages/home/away/Since.tsx) in the rows of this window. Read only while it is open.
import { useState, type ReactNode } from 'react';
import { Button, Link } from 'react-aria-components';
import { computerSel } from '@core';
import { PixelSign, Skeleton, type PixelSignName } from '@kit';
import { Face } from '@kit/chat/Face';
import { lazyPanel } from '@kit/lazyPanel';
import { useStrings } from '@kit/strings';
import { shownStateOf, useShellData } from '../../context';
import type { SinceProps, SinceRow } from './parts';
import strings from './strings.en.json';
import { cx } from '@kit/controls/Button';
import mark from '@kit/overlays/rowMark.module.css';
import s from './now.module.css';

const load = Object.values(import.meta.glob<{ Since: (p: SinceProps) => ReactNode }>('../../../pages/home/away/Since.tsx'))[0];
// The window is whole without this group: it is left out when its file does not arrive, and asked for again as the window opens.
const Read = load && lazyPanel(load, 'Since', { fallback: <Skeleton rows={2} />, failed: 'nothing' });
const SIGN: Readonly<Record<Exclude<SinceRow['kind'], 'bot'>, PixelSignName>> = { computer: 'computer', mail: 'mail', link: 'web', schedule: 'schedule', program: 'program' };
const MOST = 5;

/** One group of things to read in this window, under its name. */
export function ReadGroup({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return <section className={s.group}><h3>{title}{count !== undefined && <span>{count}</span>}</h3>{children}</section>;
}

export function SinceLastVisit({ close }: { close: () => void }) {
  const t = useStrings(strings);
  const data = useShellData();
  // Opening this window counts as a visit (Home's mark of it), so every line can be reached here: one cut off would not come back there.
  const [all, setAll] = useState(false);
  if (!Read) return null;
  const computers = data.computersRead === undefined ? data.computers.map((c) => ({ id: c.id, name: c.name, running: shownStateOf(c) === 'running', handle: computerSel(c) })) : undefined;
  return <Read computers={computers} whole={computers !== undefined}>{({ rows, since, reading, missing }) => {
    if (!rows.length && !reading && !missing.length) return null;
    return <ReadGroup title={since ? t('since', { time: since }) : t('since.recent')}>
      {reading ? <Skeleton rows={2} /> : <ul>{rows.slice(0, all ? undefined : MOST).map((r) => <li key={r.key}>
        <Link className={cx(s.who, mark.ofList)}href={r.href} onPress={close}>
          <span className={s.face}>{r.kind === 'bot' ? <Face kind="bot" size={32} name={r.name} /> : <PixelSign name={SIGN[r.kind]} size={24} />}</span>
          <span className={s.words}><bdi>{r.name}</bdi><small data-bad={r.bad ? '' : undefined}>{r.note}</small></span>
          <time className={s.when}>{r.when}</time>
        </Link>
      </li>)}</ul>}
      {rows.length > MOST && !all && <Button className={s.rest} onPress={() => setAll(true)}>{t('all', { count: rows.length })}</Button>}
      {missing.length > 0 && <p className={s.said}>{t('since.missing', { names: missing.slice(0, 3).join(', ') })}</p>}
    </ReadGroup>;
  }}</Read>;
}
