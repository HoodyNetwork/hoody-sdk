// The start page of Scripts: first what the next script should do, then every script with its address and its last run, under
// one line of what happened and what comes. All of it from the list's own read: nothing more is asked of a computer.
import { ActionMenu, Button, ComputerLink, LinkButton, cx, followPageLink, hubLocale, useGo, useKeptWords, useMedia, usePageLink, useStringParts, useStrings, type MenuEntry } from '@kit';
import { PlainBox } from '@kit/chat';
import { ActBoxes, PageLead, type ActBox } from '@kit/look';
import { cronNextRuns as nextRuns } from '@kit/pure';
import { useMemo, useRef, type ReactNode } from 'react';
import { logsLinkFor } from '../../logs/links';
import { TEMPLATES } from '../logic';
import { EXAMPLES, type ExampleId } from '../new/examples';
import { ASKED_WORDS, begin } from '../new/Flow.pure';
import strings from '../strings.en.json';
import type { ScriptItem } from '../types';
import { cronOf, saysHour, schedText } from './schedWords';
import { utcText } from './SchedulePicker';
import b from './Bench.module.css';

/** `folder`: which folder the page shows, when it is not folder 1. A phone folds the head's quiet buttons behind its "...": there it
 *  stands on a line of its own, so it is always seen. */
export function StartLead({ onNew, folder, more }: { onNew?: () => void; folder?: ReactNode; more?: ReactNode }) {
  const t = useStrings(strings);
  const phone = useMedia('(width < 768px)');
  const lead = <PageLead title={t('title')} why={t('subtitle')} must sign="scripts" more={phone ? more : <>{folder}{more}</>} action={onNew ? <Button variant="primary" icon="plus" onPress={onNew}>{t('action.new')}</Button> : undefined} />;
  return phone && folder ? <>{lead}<div>{folder}</div></> : lead;
}

const DAY_MS = 86_400_000;

/** A run time in UTC: the hour alone within the next 24 hours, where it can mean only one moment. */
const isSoon = (at: number): boolean => at - Date.now() < DAY_MS;
const soon = (at: number): string => utcText(at).slice(isSoon(at) ? 11 : 5);

/** The page's first thing: say what the next script should do, or take an example's words. New script opens with them. */
export function StartAsk({ onNew, ideas }: { onNew: () => void; ideas: (name: string) => string }) {
  const t = useStrings(strings);
  const go = useGo();
  const [words, setWords] = useKeptWords(ASKED_WORDS);
  const field = useRef<HTMLTextAreaElement>(null);
  const make = () => { begin.words = words.trim(); begin.way = 'ai'; onNew(); };
  const more: MenuEntry[] = [
    ...EXAMPLES.slice(ASKED.length).map((id) => ({ id, label: t(`new.ex.${id}` as never), icon: 'sparkle' as const, onAction: () => take(id) })),
    '-',
    ...TEMPLATES.map((x) => ({ id: x.name, label: t(`idea.${x.name}` as never), icon: 'file' as const, description: t(`idea.${x.name}.body` as never), onAction: () => go(ideas(x.name)) })),
  ];
  const take = (id: ExampleId) => { setWords(t(`new.ex.${id}.fill` as never)); field.current?.focus(); };
  return (
    <section className={b.surface} aria-label={t('ask.title')}>
      <div className={cx(b.inner, b.ask)}>
        <h2 data-card-title="">{t('ask.title')}</h2>
        <PlainBox
          flush draft={words} setDraft={setWords} inputRef={field} placeholder={t('ask.hint')} label={t('ask.field')} max={Infinity /* a script has no longest description */}
          canSend={words.trim() !== ''} onSend={make} sendWhy={words.trim() === '' ? t('flow.what.missing') : ''} sendLabel={t('ask.make')} sendWord={t('ask.make')}
        />
        <div className={b.askMore}>
          {ASKED.map((id) => <button key={id} type="button" className={b.chip} onClick={() => take(id)}>{t(`new.ex.${id}` as never)}</button>)}
          <ActionMenu items={more} label={t('new.ideas')} trigger={<Button size="sm" variant="ghost" iconEnd="chevron-down">{t('bench.allIdeas')}</Button>} />
          <span className={b.free} />
          <Button size="sm" variant="ghost" icon="scripts" onPress={() => { begin.words = ''; begin.way = 'write'; onNew(); }}>{t('ask.write')}</Button>
        </div>
      </div>
    </section>
  );
}

const ASKED = EXAMPLES.slice(0, 3);

/** Over the list, a box each: what the scripts did in 24 hours (opens their logs), what fails (with its repair) and what runs next. */
export function StartNow({ items, onOpen, onFix }: { items: readonly ScriptItem[]; onOpen: (i: ScriptItem) => void; onFix: (i: ScriptItem) => ((() => void) | undefined) }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const go = useGo();
  const schedules = usePageLink('schedules');
  const logs = usePageLink('logs');
  const num = new Intl.NumberFormat(hubLocale());
  const sum = (k: 'calls' | 'failed') => items.reduce((n, i) => n + (i[k] ?? 0), 0);
  const failing = items.filter((i) => i.status === 'failing').sort((x, y) => (y.failed ?? 0) - (x.failed ?? 0));
  const next = useMemo(() => {
    const now = Date.now();
    return items.flatMap((i) => {
      const cron = i.status === 'off' ? '' : cronOf(i.schedule);
      const p = cron ? nextRuns(cron, now, 0, 1) : null;
      return p && p.ok && !p.never && p.runs[0] !== undefined ? [{ i, cron, at: p.runs[0] }] : [];
    }).sort((x, y) => x.at - y.at)[0];
  }, [items]);
  const counted = items.some((i) => i.calls !== null);
  const worst = failing[0];
  const fix = worst && onFix(worst);
  if (!counted && !worst && !next) return null;
  const calls = logs?.kind === 'hub' ? logsLinkFor({ source: 'scripts', window: '24h' }) : undefined;
  const boxes: ActBox[] = [];
  if (counted) {
    boxes.push({
      id: 'calls',
      label: t('col.last24'),
      name: `${num.format(sum('calls') - sum('failed'))} ${t('bench.calls')}`,
      line: sum('failed') > 0 ? t('bench.ofFailed', { failed: num.format(sum('failed')), calls: num.format(sum('calls')) }) : t('now.fine'),
      href: calls,
      action: calls && <LinkButton size="sm" chip={false} href={calls}>{t('now.openLogs')}</LinkButton>,
    });
  }
  if (worst) {
    boxes.push({
      id: 'fails',
      label: t('now.fail', { count: failing.length }),
      bad: true,
      name: worst.name,
      // Failing with no failed call: its last run by schedule did.
      line: worst.failed ? t('bench.ofFailed', { failed: num.format(worst.failed), calls: num.format(worst.calls ?? 0) }) : t('lastRun.failed'),
      onPress: () => onOpen(worst),
      action: fix && <Button size="sm" chip={false} onPress={fix}>{t('bench.fix')}</Button>,
    });
  }
  if (next) {
    boxes.push({
      id: 'next',
      label: t('bench.next'),
      name: next.i.name,
      line: saysHour(next.cron) && isSoon(next.at)
        ? tp('bench.onComputerUtc', { when: schedText(t, next.cron) ?? next.cron, computer: <ComputerLink plain name={next.i.compName} id={next.i.compId} /> })
        : tp('bench.onComputer', { when: schedText(t, next.cron) ?? next.cron, computer: <ComputerLink plain name={next.i.compName} id={next.i.compId} />, at: soon(next.at) }),
      onPress: () => onOpen(next.i),
      action: schedules && <Button size="sm" chip={false} onPress={() => followPageLink(schedules, go)}>{t('overview.openSchedules')}</Button>,
    });
  }
  return <ActBoxes items={boxes} label={t('now.title')} />;
}
