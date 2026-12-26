// "Workflow, loop or TODO?": the one small fold the three Automations pages share, under their lists. One line for each,
// with the way to its page, and the fourth case: a set time of day, or going on when everything is closed, is Schedules
// (or a Bot, asked in its chat). What it says of a loop is the agent's own rule: it ends with its chat or a restart
// (loops/List.strings d.memory), 50 runs unless changed (loops/edit.ts EMPTY_DRAFT), LOOP_CAP at once on a computer.
import { ItemList, Why, usePageLink, useStrings, type ItemProps } from '@kit';
import { pageFaq } from '../faq';
import { links } from '../links';
import aiStrings from '../strings.en.json';
import { LOOP_CAP } from './loops/logic';
import strings from './Which.strings.en.json';

/** The page the fold stands on: its own line is not a link. */
export type AutoKind = 'workflow' | 'loop' | 'todo';

export function WhichOne({ here }: { here: AutoKind }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(aiStrings));
  const schedules = usePageLink('schedules');
  const items: ItemProps[] = [
    { id: 'workflow', leading: 'workflow', title: t('workflow'), meta: [t('workflow.what')], ...(here === 'workflow' ? {} : { href: links.workflows }) },
    { id: 'loop', leading: 'reload', title: t('loop'), meta: [t('loop.what', { max: LOOP_CAP })], ...(here === 'loop' ? {} : { href: links.loops }) },
    { id: 'todo', leading: 'check-circle', title: t('todo'), meta: [t('todo.what')], ...(here === 'todo' ? {} : { href: links.todos }) },
    { id: 'schedule', leading: 'schedules', title: t('schedule'), meta: [t('schedule.what')], ...(schedules ? { href: schedules.href } : {}) },
  ];
  return (
    <Why question={t('q')} faq={{ item: byId.autoKinds, label: t('more') }}>
      <ItemList label={t('q')} items={items} />
    </Why>
  );
}
