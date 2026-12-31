// The choices of the export window (ChatExport.tsx): how much there is, said first, then one quiet row for each thing that can be
// changed. A row shows what holds now and opens in place. ExportRows.term.tsx draws the same choices in the terminal.
import { SegmentedControl } from '../controls/SegmentedControl';
import { Checkbox, Switch } from '../forms/fields';
import { RowNote } from '../data/Display';
import { formatDate } from '../format';
import { Stack } from '../layouts/Stack';
import { DatePick } from '../pick/WhenPick';
import { partsOf } from '../forms/DateTimeField.pure';
import { Lead, Say, SetRow, SetRows } from '../calm';
import type { Translate } from '../strings';
import type { AgentRow, Choice } from './exportOutput';
import type strings from './ChatExport.strings.en.json';
import s from './ExportRows.module.css';

export interface ExportRowsProps {
  t: Translate<typeof strings>;
  agents: readonly AgentRow[];
  choice: Choice;
  change: (patch: Partial<Choice>) => void;
  working: boolean;
  /** Messages in the file as it is chosen now, the agents' with them. */
  count: number;
  /** Places hidden; undefined while they are counted. */
  hidden: number | undefined;
  /** Something was attached somewhere. */
  files: boolean;
  masked: boolean;
  /** 'YYYY-MM-DD', or '' for all. */
  day: string;
  onDay: (day: string) => void;
  /** Messages without a saved time that stay in although a first day is chosen. */
  untimed: number;
}

/** An agent is out when it, or the one that started it, is. */
export const isOut = (a: AgentRow, skip: readonly string[]) => skip.includes(a.id) || a.parents.some(id => skip.includes(id));

/** An agent was pressed. Out: it goes, and what it started with it. In: it comes back with what it started, and with the ones above it,
 *  because its work stands below theirs in the file. */
export function pressed(a: AgentRow, agents: readonly AgentRow[], skip: readonly string[]): string[] {
  const below = (x: AgentRow) => x.id === a.id || x.parents.includes(a.id);
  const goes = !isOut(a, skip);
  return agents.filter(x => (goes ? below(x) || isOut(x, skip) : isOut(x, skip) && !below(x) && !a.parents.includes(x.id))).map(x => x.id);
}

export function agentsLine({ t, agents, choice }: Pick<ExportRowsProps, 't' | 'agents' | 'choice'>): string {
  const count = agents.length, n = agents.filter(a => !isOut(a, choice.skip ?? [])).length;
  return n === 0 ? t('agents.none') : n === count ? t('agents.all', { count }) : t('agents.some', { n, count });
}

export function ExportRows({ t, agents, choice, change, working, count, hidden, files, masked, day, onDay, untimed }: ExportRowsProps) {
  const { format, hideKeys, skip = [] } = choice, steps = choice.steps !== false;
  const from = choice.from;
  const left = agents.filter(a => isOut(a, skip));
  return (
    <div>
      <Lead><Say>{t('count', { count })}</Say></Lead>
      <SetRows label={t('choices')}>
        {agents.length > 0 && (
          <SetRow id="agents" label={t('agents')} value={agentsLine({ t, agents, choice })}>
            <ul className={s.agents} aria-label={t('agents.which')}>
              {agents.length > 1 && (
                <li>
                  <Checkbox named label={t('agents.every')} isSelected={left.length === 0} isIndeterminate={left.length > 0 && left.length < agents.length}
                    isDisabled={working} onChange={() => change({ helpers: true, skip: left.length === 0 ? agents.map(a => a.id) : [] })} />
                </li>
              )}
              {agents.map(a => (
                <li key={a.id} data-depth={Math.min(a.depth + (agents.length > 1 ? 1 : 0), 3)}>
                  <Checkbox named label={a.title || t('helper')} isSelected={!isOut(a, skip)} isDisabled={working}
                    onChange={() => change({ helpers: true, skip: pressed(a, agents, skip) })} />
                  <span className={s.count}>{t('count', { count: a.count })}</span>
                </li>
              ))}
            </ul>
          </SetRow>
        )}
        <SetRow id="format" label={t('format')} value={t(format === 'md' ? 'md.for' : 'json.for')}>
          <SegmentedControl<Choice['format']> fullWidth label={t('format')} value={format} onChange={next => change({ format: next })}
            items={[{ id: 'md', label: t('md'), isDisabled: working }, { id: 'json', label: t('json'), isDisabled: working }]} />
        </SetRow>
        <SetRow id="range" label={t('range')} value={from ? t('range.from', { date: formatDate(from) }) : t('range.all')}>
          <Stack gap={2}>
            <DatePick label={t('range.label')} value={day} onChange={onDay} canClear placeholder={t('range.first')} maxValue={partsOf(Date.now())[0]} isDisabled={working} />
            {from && untimed > 0 && <RowNote>{t('range.untimed', { count: untimed })}</RowNote>}
          </Stack>
        </SetRow>
        <SetRow id="steps" label={t('steps')} value={t(steps ? 'steps.with' : 'steps.without')}>
          <Switch label={t('steps.include')} isSelected={steps} isDisabled={working} onChange={on => change({ steps: on })} />
        </SetRow>
        {files && <SetRow id="files" label={t('files')} value={t('files.names')}><RowNote>{t('files.why')}</RowNote></SetRow>}
        <SetRow id="keys" label={t('keys')} value={!hideKeys ? t('keys.shown') : hidden === undefined ? t('keys.scan') : hidden === 0 ? t('keys.none') : t('keys.hidden', { count: hidden })}>
          <Stack gap={2}>
            <Switch label={t('keys.hide')} isSelected={hideKeys} isDisabled={working} onChange={on => change({ hideKeys: on })} description={t(hideKeys ? 'keys.why' : 'unsafe')} />
            {masked && <RowNote>{t('masked')}</RowNote>}
          </Stack>
        </SetRow>
      </SetRows>
    </div>
  );
}
