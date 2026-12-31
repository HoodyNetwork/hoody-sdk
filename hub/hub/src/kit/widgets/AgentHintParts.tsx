// Task prompts and controls shared by the web drawer and the terminal drawer.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { capture, isFramed, maskAddress, onBump, useCan } from '@core';
import { askOn, openAskDock } from '../ask';
import { Button, type ButtonLook } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { CodeBlock, CopyStatus, useCopy } from '../data/Ids';
import { ChoiceCards } from '../forms/ChoiceCards';
import { ItemList } from '../layouts/anatomy/ItemList';
import type { ItemListProps } from '../layouts/anatomy/types';
import { InfoTip } from '../overlays/InfoTip';
import { useInShell, useShellData } from '../../shell/context';
import { useStrings, type Translate } from '../strings';
import kitStrings from '../strings.en.json';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_CAN_EVERYWHERE,
  AGENT_HINT_REACH,
  AGENT_HINT_STARTERS,
  agentHintScope,
  agentHintTarget,
  mainPrompt,
  starterPrompt,
  tipKeys,
  wordsKey,
  type AgentCanGroup,
  type AgentHintComputer,
  type AgentHintFacts,
  type AgentHintPage,
  type AgentHintRealm,
  type AgentHintScope,
  type PromptFor,
} from './agentHints';

type T = Translate<typeof strings>;
const key = (name: string) => name as keyof typeof strings;

/** What the last finished read of this visit said: the account has no computer in any realm. */
let saidNone = false;
onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') saidNone = false; });

/** Whether the control stands on this page. Always, but where a finished read of this visit said that the account has no
 *  computer at all: a page about a computer then has nothing an agent could work on. One empty realm, and a session that sees a
 *  part of the account, do not say that. A computer the Hub or the page knows always wins. It never goes while the page
 *  stands (the drawer may be open): the next page leaves it out, also while the list is read again. */
export function useHintOffered(page: AgentHintPage, facts: AgentHintFacts): boolean {
  const shell = useShellData();
  const whole = useInShell() && shell.realmId === 'all' && !shell.computersRead;
  const own = useCan('account');
  const known = shell.computers.length > 0 || shell.computerId !== undefined || facts.computer !== null;
  const none = !known && own && (whole || saidNone);
  useEffect(() => { saidNone = none; }, [none]);
  const [offered, setOffered] = useState(AGENT_HINT_REACH[page] !== 'computer' || !none);
  if (known && !offered) setOffered(true);
  return offered;
}

/** The drawer's own switch to All realms draws its page anew, which closes the drawer: the page it was pressed on, so it
 *  opens again there. A switch that takes longer than this, or never comes, opens nothing. */
let switched: { page: AgentHintPage; at: number } | null = null;
const SWITCH_MS = 15_000;

/** Opens the drawer again after its own switch to All realms. */
export function useReopen(page: AgentHintPage, facts: AgentHintFacts, open: () => void) {
  const opener = useRef(open);
  opener.current = open;
  const all = facts.realm === null;
  useEffect(() => {
    if (!all || switched?.page !== page) return;
    const late = Date.now() - switched.at > SWITCH_MS;
    switched = null;
    if (!late) opener.current();
  }, [all, page]);
}

/** Whether the Hoody Agent would run on the very computer a prompt is about: the shell shows that one now, and its chat
 *  starts there. */
const runsHere = (scope: AgentHintScope): boolean => scope.kind === 'computer' && scope.computer.id === capture().target?.container.id;

/** Keep the preview choice across tabs. A disabled agent can never be the preferred action. Hoody Agent's sign-in in one
 *  realm has no right to domains or email, so on those pages it is offered only while All realms is selected. */
export function useAgentChoice(page: AgentHintPage, facts: AgentHintFacts) {
  const t = useStrings(strings);
  const [choice, setChoice] = useState<PromptFor>('hoody');
  const { setRealm } = useShellData();
  const accountOnly = (page === 'domains' || page === 'mail') && facts.realm !== null;
  const toAllRealms = () => {
    setChoice('hoody');
    switched = { page, at: Date.now() };
    setRealm?.('all');
  };
  /** Why Hoody Agent cannot do it now, in a few words, and the switch to All realms where that is what is missing. */
  const block: { line: string; switchRealm?: () => void } | undefined = !askOn()
    ? { line: t('hint.who.off') }
    : isFramed()
      ? { line: t('hint.who.framed') }
      : accountOnly
        ? { line: t('hint.who.needAll'), ...(setRealm ? { switchRealm: toAllRealms } : {}) }
        : undefined;
  const to: PromptFor = block ? 'remote' : choice;
  /** What the Hoody Agent's card says: why it cannot now, or where it works and, for anything but its own computer, that it
   *  has to be signed in to Hoody. Said before the press: an agent without a sign-in can only answer that it sees nothing. */
  const hoodyLine = block?.line ?? t(runsHere(agentHintScope(page, facts)) ? 'hint.who.hoody' : 'hint.who.hoodySignIn');
  return { to, setChoice, block, reason: block?.line, hoodyLine };
}

export type Choice = ReturnType<typeof useAgentChoice>;

/** The "i" beside the control: what an agent can do here, and what that needs. Only on pages that have such a tip. */
export function HintTip({ page, buying }: { page: AgentHintPage; buying?: boolean }) {
  const t = useStrings(strings);
  const tip = tipKeys(page, buying);
  if (!tip) return null;
  return <InfoTip subject={t(tip.subject)} title={t('hint.tip.title')} text={tip.points.map((p) => ({ icon: p.icon, value: t(p.value), note: t(p.note) }))} />;
}

/** The terminal's choice: which prompt to preview and which action to highlight, with the way out of a block under it. */
export function AgentChoice({ choice }: { choice: Choice }) {
  const t = useStrings(strings);
  const switchRealm = choice.block?.switchRealm;
  return (
    <>
      <ChoiceCards<PromptFor>
        label={t('hint.prompts.ways')}
        value={choice.to}
        onChange={choice.setChoice}
        options={[
          { value: 'hoody', icon: 'agent', name: t('hint.prompts.hoodyLabel'), line: choice.hoodyLine, isDisabled: !!choice.reason },
          { value: 'remote', icon: 'copy', name: t('hint.prompts.remoteLabel'), line: t('hint.who.remote') },
        ]}
      />
      {switchRealm && <Button size="sm" onPress={switchRealm}>{t('hint.who.switch')}</Button>}
    </>
  );
}

export interface PromptProps {
  page: AgentHintPage;
  facts: AgentHintFacts;
  choice: Choice;
  /** Domains: this account can buy domains now. */
  buying?: boolean;
  close: () => void;
}

/** Build the chosen wording only when a task is opened, copied or handed to the composer. `first` is the task that is
 *  open when the drawer opens: the web has one open with its button, the terminal lists every task's buttons. */
export function useTasks({ page, facts, choice, buying = false, close }: PromptProps, { first = 'main', onTaken }: { first?: 'main' | null; onTaken?: () => void } = {}) {
  const t = useStrings(strings);
  const [expanded, setExpanded] = useState<string | null>(first);
  const scope = agentHintScope(page, facts);
  // Asked again at each press: `hand` below binds the draft to the computer shown then, so its words must fit that one.
  const targetFor = (to: PromptFor) => agentHintTarget(t, scope, to === 'hoody' && runsHere(scope));
  const target = targetFor(choice.to);
  const tasks = ['main', ...AGENT_HINT_STARTERS[page]].map((id) => ({
    id,
    title: t(key(`hint.${page}.title.${id}`)),
    summary: id === 'main' ? t('hint.main.sub') : t(key(`hint.${page}.summary.${id}`)),
    /** The part of the prompt that says what is asked for, without its target and its rules. */
    gist: (to: PromptFor) => t(wordsKey(id === 'main' ? `hint.${page}.ask` : `hint.${page}.task.${id}`, { to, buying })),
    prompt: (to: PromptFor) => id === 'main' ? mainPrompt(t, page, targetFor(to), to, buying) : starterPrompt(t, page, id, targetFor(to), to, buying),
    expanded: expanded === id,
    toggle: (open: boolean) => setExpanded(open ? id : null),
  }));
  const hand = (text: string) => {
    const shown = capture().target?.container.id;
    const about = scope.kind === 'computer' ? scope.computer.id : null;
    close();
    // The composer takes an unsent draft. Bind it only if the shell shows the named computer.
    const took = openAskDock({ text, source: t(key(`hint.${page}.source`)), ...(about && about === shown ? { computer: about } : {}) });
    if (took) onTaken?.();
  };
  return { scope, target, tasks, hand };
}

export type Task = ReturnType<typeof useTasks>['tasks'][number];

/** Where the prompts work, as one plain sentence, and the things it names with their full ids. A thing without a name is
 *  called by its shortened id. */
export function worksOn(t: T, scope: AgentHintScope): { line: string; things: readonly { label: string; id: string }[] } {
  const called = (x: AgentHintRealm | AgentHintComputer) => (x.name?.trim() ? maskAddress(x.name) : maskAddress(x.id));
  const realmOf = (r: AgentHintRealm | null) => (r ? [{ label: t('hint.works.realmId'), id: r.id }] : []);
  switch (scope.kind) {
    case 'keys':
      return scope.realm ? { line: t('hint.works.keysRealm', { realm: called(scope.realm) }), things: realmOf(scope.realm) } : { line: t('hint.works.keysAll'), things: [] };
    case 'domains':
      return { line: t('hint.works.domains'), things: [] };
    case 'mail':
      return scope.realm ? { line: t('hint.works.mailRealm', { realm: called(scope.realm) }), things: realmOf(scope.realm) } : { line: t('hint.works.mailAll'), things: [] };
    case 'realm':
    case 'realmComputers':
      return { line: t('hint.works.realm', { realm: called(scope.realm) }), things: realmOf(scope.realm) };
    case 'allRealms':
      return { line: t('hint.works.allRealms'), things: [] };
    case 'vault':
      return { line: t('hint.works.vault', { realm: called(scope.realm) }), things: realmOf(scope.realm) };
    case 'globalVault':
      return { line: t('hint.works.globalVault'), things: [] };
    case 'computer':
      return {
        line: scope.realm ? t('hint.works.computer', { computer: called(scope.computer), realm: called(scope.realm) }) : t('hint.works.computerOnly', { computer: called(scope.computer) }),
        things: [{ label: t('hint.works.computerId'), id: scope.computer.id }, ...realmOf(scope.realm)],
      };
    case 'pick':
      return { line: t('hint.works.pick'), things: [] };
  }
}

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
        { id: 'plan', title: t('hint.includes.plan') },
        { id: 'secrets', title: t('hint.rule.secrets') },
        { id: 'scope', title: t('hint.rule.scope') },
        { id: 'ask', title: t('hint.rule.ask') },
      ]}
    >
      {children}
    </DetailList>
  );
}

/** Each capability group opens independently of the page's own list. `around` draws something beside a group (its sign). */
export function CapabilityGroups({ reveal, around = (_, group) => group }: DetailProps & { around?: (id: AgentCanGroup, group: ReactNode) => ReactNode }) {
  const t = useStrings(strings);
  return AGENT_CAN_EVERYWHERE.map(({ id, rows }) => (
    <Fragment key={id}>
      {around(id, (
        <DetailList
          reveal={reveal}
          title={t(key(`all.${id}.title`))}
          rows={() => Array.from({ length: rows }, (_, i) => ({
            id: `${id}-${i + 1}`,
            leading: 'check' as const,
            title: t(key(`all.${id}.${i + 1}`)),
          }))}
        />
      ))}
    </Fragment>
  ));
}
