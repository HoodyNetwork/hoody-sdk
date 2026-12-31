// ExportRows in the terminal: the same choices, each control in its place, nothing folded. It has no calendar to open, so the day is typed.
import type * as Web from './ExportRows';
import { SegmentedControl } from '../controls/SegmentedControl';
import { DateField } from '../forms/DateField';
import { Checkbox, Switch } from '../forms/fields';
import { RowNote } from '../data/Display';
import { Stack } from '../layouts/Stack';
import { canSave } from './exportHost';
import type { AgentRow, Choice } from './exportOutput';

export const isOut: typeof Web.isOut = (a: AgentRow, skip) => skip.includes(a.id) || a.parents.some(id => skip.includes(id));

export const pressed: typeof Web.pressed = (a, agents, skip) => {
  const below = (x: AgentRow) => x.id === a.id || x.parents.includes(a.id);
  const goes = !isOut(a, skip);
  return agents.filter(x => (goes ? below(x) || isOut(x, skip) : isOut(x, skip) && !below(x) && !a.parents.includes(x.id))).map(x => x.id);
};

export const agentsLine: typeof Web.agentsLine = ({ t, agents, choice }) => {
  const count = agents.length, n = agents.filter(a => !isOut(a, choice.skip ?? [])).length;
  return n === 0 ? t('agents.none') : n === count ? t('agents.all', { count }) : t('agents.some', { n, count });
};

export const ExportRows: typeof Web.ExportRows = ({ t, agents, choice, change, working, count, hidden, files, masked, day, onDay, untimed }) => {
  const { format, hideKeys, skip = [] } = choice;
  const left = agents.filter(a => isOut(a, skip));
  return (
    <Stack gap={1}>
      <RowNote>{t('count', { count })}</RowNote>
      {/* What is copied is always Markdown: the format is a choice only where a file can be saved. */}
      {canSave && <SegmentedControl<Choice['format']> label={t('format')} value={format} onChange={next => change({ format: next })}
        items={[{ id: 'md', label: t('md'), isDisabled: working }, { id: 'json', label: t('json'), isDisabled: working }]} />}
      {agents.length > 0 && <RowNote>{[t('agents'), agentsLine({ t, agents, choice })].join(': ')}</RowNote>}
      {agents.length > 1 && <Checkbox label={t('agents.every')} isSelected={left.length === 0} isDisabled={working}
        onChange={() => change({ helpers: true, skip: left.length === 0 ? agents.map(a => a.id) : [] })} />}
      {agents.map(a => (
        <Checkbox key={a.id} label={[a.title || t('helper'), t('count', { count: a.count })].join(' · ')} isSelected={!isOut(a, skip)}
          isDisabled={working} onChange={() => change({ helpers: true, skip: pressed(a, agents, skip) })} />
      ))}
      <DateField label={t('range.label')} value={day} onChange={onDay} isDisabled={working} />
      {choice.from && untimed > 0 && <RowNote>{t('range.untimed', { count: untimed })}</RowNote>}
      <Switch label={t('steps.include')} isSelected={choice.steps !== false} isDisabled={working} onChange={on => change({ steps: on })} />
      <Switch label={t('keys.hide')} isSelected={hideKeys} isDisabled={working} onChange={on => change({ hideKeys: on })}
        description={!hideKeys ? t('unsafe') : `${hidden === undefined ? t('keys.scan') : hidden === 0 ? t('keys.none') : t('keys.hidden', { count: hidden })}. ${t('keys.why')}`} />
      {masked && <RowNote>{t('masked')}</RowNote>}
      {files && <RowNote>{t('files.why')}</RowNote>}
    </Stack>
  );
};
