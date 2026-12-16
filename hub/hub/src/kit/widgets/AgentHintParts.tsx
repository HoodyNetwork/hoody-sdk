// Task prompts and controls shared by the web drawer and the terminal drawer.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { capture, isFramed, maskAddress } from '@core';
import { askOn, useAskDock } from '../ask';
import { Button, type ButtonLook } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import type { Fact } from '../data/Display';
import { CodeBlock, CopyStatus, useCopy } from '../data/Ids';
import { ChoiceCards } from '../forms/ChoiceCards';
import { ItemList } from '../layouts/anatomy/ItemList';
import type { ItemListProps } from '../layouts/anatomy/types';
import { useStrings, type Translate } from '../strings';
import kitStrings from '../strings.en.json';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_CAN_EVERYWHERE,
  AGENT_HINT_STARTERS,
  agentHintScope,
  agentHintTarget,
  mainPrompt,
  starterPrompt,
  type AgentHintComputer,
  type AgentHintFacts,
  type AgentHintPage,
  type AgentHintRealm,
  type AgentHintScope,
  type PromptFor,
} from './agentHints';

type T = Translate<typeof strings>;
const key = (name: string) => name as keyof typeof strings;

/** Keep the preview choice across tabs. A disabled agent can never be the preferred action. */
export function useAgentChoice() {
  const t = useStrings(strings);
  const [choice, setChoice] = useState<PromptFor>('hoody');
  const reason = !askOn() ? t('hint.ask.off') : isFramed() ? t('hint.ask.framed') : undefined;
  const to: PromptFor = reason ? 'remote' : choice;
  return { to, setChoice, reason };
}

type Choice = ReturnType<typeof useAgentChoice>;

/** Choose which prompt to preview and which action to highlight. Both actions stay in reach. */
export function AgentChoice({ choice }: { choice: Choice }) {
  const t = useStrings(strings);
  return (
    <ChoiceCards<PromptFor>
      label={t('hint.prompts.ways')}
      value={choice.to}
      onChange={choice.setChoice}
      options={[
        { value: 'hoody', icon: 'agent', name: t('hint.prompts.hoodyLabel'), line: choice.reason ?? t('hint.prompts.hoody'), isDisabled: !!choice.reason },
        { value: 'remote', icon: 'copy', name: t('hint.prompts.remoteLabel'), line: t('hint.prompts.remote') },
      ]}
    />
  );
}

export interface PromptProps {
  page: AgentHintPage;
  facts: AgentHintFacts;
  choice: Choice;
  close: () => void;
}

/** Build the chosen wording only when a task is opened, copied or handed to the composer. */
export function useTasks({ page, facts, close }: PromptProps, onTaken?: () => void) {
  const t = useStrings(strings);
  const dock = useAskDock();
  const [expanded, setExpanded] = useState<string | null>(null);
  const scope = agentHintScope(page, facts);
  const target = agentHintTarget(t, scope);
  const tasks = ['main', ...AGENT_HINT_STARTERS[page]].map((id) => ({
    id,
    title: t(key(`hint.${page}.title.${id}`)),
    summary: id === 'main' ? t('hint.main.sub') : t(key(`hint.${page}.summary.${id}`)),
    prompt: (to: PromptFor) => id === 'main' ? mainPrompt(t, page, target, to) : starterPrompt(t, page, id, target, to),
    expanded: expanded === id,
    toggle: (open: boolean) => setExpanded(open ? id : null),
  }));
  const hand = (text: string) => {
    const shown = capture().target?.container.id;
    const named = scope.kind === 'computer' ? scope.computer.id : null;
    close();
    // The composer takes an unsent draft. Bind it only if the shell shows the named computer.
    const took = dock.open({ text, source: t(key(`hint.${page}.source`)), ...(named && named === shown ? { computer: named } : {}) });
    if (took) onTaken?.();
  };
  return { scope, target, tasks, hand };
}

type Task = ReturnType<typeof useTasks>['tasks'][number];

/** The selected agent gets the leading action. Each button always uses its own prompt format. */
export function TaskActions({ task, choice, hand }: { task: Task; choice: Choice; hand: (text: string) => void }) {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const [state, copy] = useCopy();
  const look = (to: PromptFor): ButtonLook =>
    choice.to === to ? { variant: task.id === 'main' ? 'primary' : 'secondary', chip: false } : { variant: 'ghost' };
  return (
    <>
      <Button
        {...look('hoody')}
        size="sm"
        icon="sparkle"
        aria-label={t('hint.askNamed', { title: task.title })}
        {...(choice.reason ? { isDisabled: true, disabledReason: choice.reason } : { onPress: () => hand(task.prompt('hoody')) })}
      >
        {t('hint.ask')}
      </Button>
      <Button
        {...look('remote')}
        size="sm"
        icon={state === 'copied' ? 'check' : 'copy'}
        aria-label={t('hint.copyPrompt', { title: task.title })}
        onPress={() => copy(task.prompt('remote'))}
      >
        {kt('action.copy')}
      </Button>
      <CopyStatus state={state} />
    </>
  );
}

/** One preview at a time. Only the displayed text masks the target IDs. */
export function PromptFold({ task, to, className }: { task: Task; to: PromptFor; className?: string }) {
  const t = useStrings(strings);
  const text = task.expanded ? task.prompt(to) : '';
  const shown = maskAddress(text);
  const agent = to === 'hoody' ? t('hint.prompts.hoodyLabel') : t('hint.prompts.remoteLabel');
  return (
    <Disclosure
      heading={false}
      className={className}
      title={task.expanded ? t('hint.hidePrompt') : t('hint.showPrompt')}
      isExpanded={task.expanded}
      onExpandedChange={task.toggle}
    >
      {task.expanded && (
        <CodeBlock
          label={task.title}
          code={shown}
          lang="plain" // reason: agent prompts are plain-language instructions with line breaks
          wrap
          noCopy
          footer={shown === text ? agent : t('hint.preview.ids', { agent })}
        />
      )}
    </Disclosure>
  );
}

type DetailProps = { reveal?: (trigger: HTMLButtonElement) => void };

/** Only build the instruction or capability rows while the disclosure is open. */
function DetailList({ title, rows, children, reveal }: DetailProps & { title: string; rows: () => ItemListProps['items']; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open && trigger.current) reveal?.(trigger.current);
  }, [open, reveal]);
  return (
    <Disclosure title={title} isExpanded={open} onExpandedChange={setOpen} triggerRef={trigger}>
      {open && <ItemList label={title} items={rows()} />}
      {open && children}
    </Disclosure>
  );
}

/** Explain the target and the instructions shared by all tasks once. */
export function PromptDetails({ why, children, reveal }: DetailProps & { why?: string; children?: ReactNode }) {
  const t = useStrings(strings);
  return (
    <DetailList
      title={t('hint.includes')}
      reveal={reveal}
      rows={() => [
        ...(why ? [{ id: 'target', title: why }] : []),
        { id: 'skill', title: t('hint.includes.skill') },
        { id: 'plan', title: t('hint.p.plan') },
        { id: 'secrets', title: t('hint.rule.secrets') },
        { id: 'scope', title: t('hint.rule.scope') },
        { id: 'ask', title: t('hint.rule.ask') },
      ]}
    >
      {children}
    </DetailList>
  );
}

/** Each capability group opens independently of the page's own list. */
export function CapabilityGroups({ reveal }: DetailProps) {
  const t = useStrings(strings);
  return AGENT_CAN_EVERYWHERE.map(({ id, rows }) => (
    <DetailList
      key={id}
      reveal={reveal}
      title={t(key(`all.${id}.title`))}
      rows={() => Array.from({ length: rows }, (_, i) => ({
        id: `${id}-${i + 1}`,
        leading: 'check' as const,
        title: t(key(`all.${id}.${i + 1}`)),
      }))}
    />
  ));
}

/** Keep the same pair of labelled facts on each surface, including unnamed and account-wide targets. */
export function actsOn(t: T, scope: AgentHintScope, named: (thing: AgentHintRealm | AgentHintComputer, realm: boolean) => ReactNode): Fact[] {
  const realm = (r: AgentHintRealm): Fact => ({ label: t('hint.fact.realm'), value: named(r, true) });
  const allRealms: Fact = { label: t('hint.fact.realm'), value: t('hint.fact.allRealms') };
  switch (scope.kind) {
    case 'keys':
      return [scope.realm ? realm(scope.realm) : allRealms, { label: t('hint.fact.keys'), value: scope.realm ? t('hint.fact.keysRealm') : t('hint.fact.keysAll') }];
    case 'realm':
    case 'realmComputers':
      return [realm(scope.realm), { label: t('hint.fact.computer'), value: t('hint.fact.realmComputers') }];
    case 'allRealms':
      return [allRealms, { label: t('hint.fact.computer'), value: t('hint.fact.allComputers') }];
    case 'vault':
      return [realm(scope.realm), { label: t('hint.fact.vault'), value: t('hint.tgt.vault') }];
    case 'globalVault':
      return [allRealms, { label: t('hint.fact.vault'), value: t('hint.fact.globalVault') }];
    case 'computer':
      return [{ label: t('hint.fact.computer'), value: named(scope.computer, false) }, scope.realm ? realm(scope.realm) : { label: t('hint.fact.realm'), value: t('hint.fact.anyRealm') }];
    case 'pick':
      return [{ label: t('hint.fact.computer'), value: t('hint.fact.noComputer') }, scope.realm ? realm(scope.realm) : allRealms];
  }
}
