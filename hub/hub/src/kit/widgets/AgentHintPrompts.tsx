// The Prompts tab of the agent drawer on the web: who does it (two cards), what it should do (where it works in one line,
// then the tasks, the picked one open with its prompt and one button). The terminal draws the same parts in its own way
// (AgentHint.term.tsx).
import { useId, useState } from 'react';
import { maskAddress } from '@core';
import { focusAskDock } from '../ask';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { CopyStatus, useCopy } from '../data/Ids';
import { Icon, type IconName } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { InfoTip } from '../overlays/InfoTip';
import { MenuSign } from '../overlays/MenuSign';
import { PixelSign } from '../PixelSign';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import strings from './AgentHint.strings.en.json';
import { taskIcon, type PromptFor } from './agentHints';
import { useTasks, worksOn, type Choice, type PromptProps, type Task } from './AgentHintParts';
import s from './AgentHintPrompts.module.css';

/** One of the two agents. The whole card is the radio; the way out of a block is a button of its own beside the mark. */
function AgentCard({ to, choice, group }: { to: PromptFor; choice: Choice; group: string }) {
  const t = useStrings(strings);
  const id = useId();
  const block = to === 'hoody' ? choice.block : undefined;
  const name = t(to === 'hoody' ? 'hint.prompts.hoodyLabel' : 'hint.prompts.remoteLabel');
  return (
    <div className={s.card} data-selected={choice.to === to ? '' : undefined} data-blocked={block ? '' : undefined}>
      <label className={s.cardPick}>
        <input type="radio" className={s.radio} name={group} value={to} aria-label={name} aria-describedby={id} checked={choice.to === to} disabled={!!block} onChange={() => choice.setChoice(to)} />
        {to === 'hoody' ? (
          <span className={s.own} aria-hidden="true"><PixelSign name="bot" size={32} /></span>
        ) : (
          <span className={s.own} aria-hidden="true"><Icon name="claude" /><Icon name="openai" /></span>
        )}
        <span className={s.words}>
          <span className={s.name}>{name}</span>
          <span id={id} className={s.quiet}>{to === 'hoody' ? choice.hoodyLine : t('hint.who.remote')}</span>
        </span>
        {!block && <span className={s.tick} aria-hidden="true">{choice.to === to && <Icon name="check" size="sm" />}</span>}
      </label>
      {block?.switchRealm && <div className={s.fix}><Button size="sm" chip={false} onPress={block.switchRealm}>{t('hint.who.switch')}</Button></div>}
    </div>
  );
}

/** Two equal cards, one under the other where the drawer is narrow. */
function AgentCards({ choice }: { choice: Choice }) {
  const t = useStrings(strings);
  const group = useId();
  return (
    <div role="radiogroup" aria-label={t('hint.prompts.ways')} className={s.cards}>
      <AgentCard to="hoody" choice={choice} group={group} />
      <AgentCard to="remote" choice={choice} group={group} />
    </div>
  );
}

/** Where the prompts work, in one plain sentence; the ids it stands for are behind the "i". */
function WorksOn({ scope }: { scope: ReturnType<typeof useTasks>['scope'] }) {
  const t = useStrings(strings);
  const { line, things } = worksOn(t, scope);
  return (
    <p className={s.works}>
      <span className={s.worksWords}>{line}</span>
      {things.length > 0 && (
        <InfoTip
          subject={t('hint.works.subject')}
          title={t('hint.works.title')}
          text={things.map((x) => ({ label: x.label, value: x.id, mono: true, copy: t('hint.works.copy', { what: x.label }) }))}
        />
      )}
    </p>
  );
}

/** The one button of the picked task: it copies the prompt, or puts it into the chat as a draft. */
function TaskButton({ task, to, hand }: { task: Task; to: PromptFor; hand: (text: string) => void }) {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const [state, copy] = useCopy();
  if (to === 'hoody')
    return <Button variant="primary" aria-label={t('hint.askNamed', { title: task.title })} onPress={() => hand(task.prompt('hoody'))}>{t('hint.ask')}</Button>;
  return (
    <>
      <Button variant="primary" chip={false} icon={state === 'copied' ? 'check' : 'copy'} aria-label={t('hint.copyPrompt', { title: task.title })} onPress={() => copy(task.prompt('remote'))}>
        {state === 'copied' ? kt('action.copied') : t('hint.copyShort')}
      </Button>
      <CopyStatus state={state} />
    </>
  );
}

/** What the prompt asks for, and the whole prompt on request. Only the text shown here shortens ids. */
function PromptText({ task, to }: { task: Task; to: PromptFor }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const id = useId();
  const text = all ? task.prompt(to) : task.gist(to);
  const shown = maskAddress(text);
  return (
    <div className={s.prompt}>
      <p id={id} className={s.promptText}>{shown}</p>
      <div className={s.promptFoot}>
        <TextButton aria-expanded={all} aria-controls={id} onPress={() => setAll(!all)}>{t(all ? 'hint.promptLess' : 'hint.promptAll')}</TextButton>
        {all && shown !== text && <span className={s.quiet}>{t('hint.preview.ids', { agent: t(to === 'hoody' ? 'hint.prompts.hoodyLabel' : 'hint.prompts.remoteLabel') })}</span>}
      </div>
    </div>
  );
}

/** An icon the menu's signs do not know, as the one of the same thing that they do. */
const SAME: Partial<Record<IconName, IconName>> = { scripts: 'terminal', 'kit-files': 'files', bell: 'warn' };
const signed = (icon: IconName): IconName => SAME[icon] ?? icon;

/** The tasks as one list. The picked one is open: its prompt, and the button. */
function TaskList({ tasks, to, hand, page }: { tasks: readonly Task[]; to: PromptFor; hand: (text: string) => void; page: PromptProps['page'] }) {
  const t = useStrings(strings);
  const id = useId();
  // Another task closes as this one opens, so its row moves: bring it into view with its button once it is drawn.
  const press = (task: Task, row: Element | null) => {
    task.toggle(!task.expanded);
    if (!task.expanded) window.requestAnimationFrame(() => row?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
  };
  return (
    <ul className={s.tasks} aria-label={t('hint.prompts.list')}>
      {tasks.map((task) => (
        <li key={task.id} className={s.task} data-open={task.expanded ? '' : undefined} aria-label={task.title}>
          <button type="button" id={`${id}${task.id}`} className={s.taskPick} aria-expanded={task.expanded} onClick={(e) => press(task, e.currentTarget.closest('li'))}>
            <span className={s.taskMark} aria-hidden="true"><MenuSign icon={signed(taskIcon(page, task.id))} /></span>
            <span className={s.words}>
              <span className={s.name}>{task.title}</span>
              <span className={s.quiet}>{task.summary}</span>
            </span>
            <span className={s.taskTurn} aria-hidden="true"><Icon name="chevron-down" size="sm" /></span>
          </button>
          {task.expanded && (
            <div className={s.taskBody} role="group" aria-labelledby={`${id}${task.id}`}>
              <PromptText task={task} to={to} />
              <div className={s.taskAct}><TaskButton task={task} to={to} hand={hand} /></div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The Prompts tab. */
export function PromptsTab(props: PromptProps) {
  const t = useStrings(strings);
  const { choice, page } = props;
  const { scope, tasks, hand } = useTasks(props, {
    // Let the drawer restore focus before the composer takes it.
    onTaken: () => void window.requestAnimationFrame(() => window.requestAnimationFrame(() => focusAskDock())),
  });
  return (
    <div className={s.tab}>
      <div className={s.part}>
        <Heading>{t('hint.who')}</Heading>
        <AgentCards choice={choice} />
      </div>
      <div className={s.part}>
        <div className={s.partHead}>
          <Heading>{t('hint.what')}</Heading>
          <WorksOn scope={scope} />
        </div>
        <TaskList tasks={tasks} to={choice.to} hand={hand} page={page} />
      </div>
    </div>
  );
}
