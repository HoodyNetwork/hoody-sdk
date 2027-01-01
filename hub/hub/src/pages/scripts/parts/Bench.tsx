// The bench: one script with everything it needs in one place. The code with the assistant at its foot, and beside it the
// answer; over both the request, as in a browser's address bar, and how the script runs. The other scripts are the menu's to list. The parts are the page's
// own (CodeTab, TestTab, OverviewTab, SettingsTab, AiDrawer): this file only places them.
import { Button, ComputerMark, InfoTip, PixelSign, Tabs, cx, joinedTabs, openOutside, useGo, useShellData, useStrings } from '@kit';
import { Area } from '@kit/look';
import { cronNextRuns as nextRuns } from '@kit/pure';
import { computerSel } from '@core';
import { useState, type ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import { useScriptsTarget } from '../data';
import { scriptTerminal } from '../links';
import { aliasesFor } from '../logic';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import { cronOf, schedText } from './schedWords';
import { utcText } from './SchedulePicker';
import b from './Bench.module.css';

export type BenchView = 'code' | 'results' | 'settings';

/** The computer's colour square: the script list's own reading of it, else the shell's. */
function ComputerSquare({ comp }: { comp: Pick<CompScripts, 'id' | 'color'> | undefined }) {
  const { computers } = useShellData();
  return <ComputerMark color={comp?.color ?? computers.find((c) => c.id === comp?.id)?.color} />;
}

/** Terminal and Desktop of the script's computer, and the computer itself. */
function ComputerDoors({ comp }: { comp: CompScripts }) {
  const t = useStrings(strings);
  const go = useGo();
  const target = useScriptsTarget();
  const terminal = comp.state === 'on' ? scriptTerminal(target, comp.id) : '';
  const handle = computerSel(comp);
  return (
    <div className={b.doors}>
      {terminal ? <Button size="sm" icon="terminal" chip={false} onPress={() => openOutside(terminal)}>{t('bench.terminal')}</Button> : null}
      {comp.state === 'on' ? <Button size="sm" icon="computer" chip={false} onPress={() => go(computerLinks.desktop(handle))}>{t('computer.desktop')}</Button> : null}
    </div>
  );
}

/** One fact with what changes it: the whole row is the way there. */
function FactRow({ label, tip, value, note, onPress }: { label: string; tip?: string; value: ReactNode; note?: ReactNode; onPress?: () => void }) {
  const words = (
    <span className={b.factValue}>
      <span>{value}</span>
      {note ? <small>{note}</small> : null}
    </span>
  );
  const name = tip ? <InfoTip text={tip} subject={label}>{label}</InfoTip> : label;
  return (
    <div className={b.fact}>
      <span className={b.factLabel}>{name}</span>
      {onPress ? <button type="button" className={b.factGo} aria-label={label} onClick={onPress}>{words}<span className={b.chev} aria-hidden="true" /></button> : words}
    </div>
  );
}

/** How the script runs, in short: each fact leads to the place that changes it. */
export function HowItRuns({ item, comp, onSchedule, onSettings, onLinks, now = Date.now() }: { item: ScriptItem; comp: CompScripts; onSchedule: () => void; onSettings: () => void; onLinks: () => void; now?: number }) {
  const t = useStrings(strings);
  const go = useGo();
  const cron = cronOf(item.schedule);
  const next = cron && item.status !== 'off' ? nextRuns(cron, now, 0, 1) : null;
  const at = next && next.ok && !next.never && next.runs[0] !== undefined ? utcText(next.runs[0]).slice(next.runs[0] - now < 86_400_000 ? 11 : 5) : null;
  const links = aliasesFor(comp.aliases, item.path);
  const on = links.filter((a) => a.enabled !== false).length;
  return (
    <div className={b.strip}>
      {item.status === 'off' ? <FactRow label={t('col.status')} tip={t('change.turned_off')} value={t('status.off')} onPress={onSettings} /> : null}
      <FactRow label={t('fact.schedule')} value={cron ? (schedText(t, cron) ?? cron) : t('bench.whenCalled')} note={at ? t('bench.nextAt', { at }) : undefined} onPress={onSchedule} />
      <FactRow label={t('col.access')} tip={t('key.body')} value={t(item.keyed ? 'access.key' : 'bench.openAccess')} onPress={onSettings} />
      <FactRow label={t('share.title')} tip={t('bench.linksTip')} value={links.length === 0 ? t('fact.none') : t('bench.linksOn', { on, count: links.length })} onPress={onLinks} />
      <FactRow label={t('secrets.title')} tip={t('secrets.body')} value={t('bench.manage')} onPress={onSettings} />
      <div className={b.fact}>
        <span className={b.factLabel}>{t('fact.computer')}</span>
        <button type="button" className={b.factGo} aria-label={t('computer.open', { name: comp.name })} onClick={() => go(computerLinks.item(computerSel(comp)))}><span className={b.factValue}><span className={b.computer}><ComputerSquare comp={comp} /><bdi data-tip={comp.name}>{comp.name}</bdi></span></span></button>
        <ComputerDoors comp={comp} />
      </div>
    </div>
  );
}

export interface BenchProps {
  head: ReactNode;
  notice?: ReactNode;
  view: BenchView;
  onView: (view: BenchView) => void;
  failed: number;
  /** At the end of the middle's head: what is not saved yet, and its Save. */
  save?: ReactNode;
  children: ReactNode;
  /** The assistant's place, at the foot of the code. */
  assistant?: ReactNode;
  /** The assistant is open: it needs more height than the code alone. */
  asking?: boolean;
  /** The request; its answer goes to the given place. */
  run: (answerAt: HTMLElement | null) => ReactNode;
  facts: ReactNode;
}

/** Places the parts of one script. */
export function Bench({ head, notice, view, onView, failed, save, children, assistant, asking, run, facts }: BenchProps) {
  const t = useStrings(strings);
  const [answerAt, setAnswerAt] = useState<HTMLElement | null>(null);
  return (
    <div className={b.bench}>
      <div className={b.head}>{head}</div>
      {notice ? <div className={b.notice}>{notice}</div> : null}
      <section className={cx(b.surface, b.top)} aria-label={t('bench.run')}>
        <div className={b.inner}>
          <div className={b.call}>{run(answerAt)}</div>
          {facts}
        </div>
      </section>
      <div className={b.grid} data-asking={asking || undefined}>
        <section className={cx(b.surface, b.middle)} aria-label={t('bench.script')}>
          <div className={b.inner}>
            <Tabs<BenchView>
              className={cx(joinedTabs.inCard, b.views)}
              label={t('bench.view')}
              value={view}
              onChange={onView}
              items={[
                { id: 'code', label: t('tab.code') },
                { id: 'results', label: t('bench.results'), badgeUnit: () => t('overview.failed'), ...(failed > 0 ? { badge: failed } : {}) },
                { id: 'settings', label: t('tab.settings') },
              ]}
              end={save ? <span className={b.save}>{save}</span> : undefined}
              panelClassName={view === 'code' ? b.codeBody : b.scrollBody}
            >
              {children}
            </Tabs>
            {assistant}
          </div>
        </section>
        <Area className={b.answer} sign="pulse" title={t('bench.answer')} action={<InfoTip text={t('test.body')} subject={t('bench.run')}>{t('bench.savedOnly')}</InfoTip>}>
          <div ref={setAnswerAt} className={b.answerBody} />
        </Area>
      </div>
    </div>
  );
}

/** The assistant while it is folded: one line at the foot of the code that opens it. */
export function AssistantLine({ failing, waiting, onOpen }: { failing: boolean; waiting: boolean; onOpen: () => void }) {
  const t = useStrings(strings);
  return (
    <button type="button" className={b.askLine} onClick={onOpen}>
      <PixelSign name="bot" />
      <span className={b.askWords}>{t(waiting ? 'bench.askWaiting' : failing ? 'ai.fixPrimary' : 'ai.ask')}</span>
      <kbd className={b.askKey} aria-hidden="true">F</kbd>
    </button>
  );
}
