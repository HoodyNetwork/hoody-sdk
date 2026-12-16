// The page's agent drawer groups each task with its preview, draft and copy actions.
import { useMemo, useState, type ReactNode } from 'react';
import { maskAddress, useRealms } from '@core';
import { focusAskDock } from '../ask';
import { Button, IconButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { usePageLink } from '../../shell/pageLinks';
import { Tabs } from '../controls/Tabs';
import { Facts } from '../data/Display';
import { IdChip } from '../data/Ids';
import { SystemSteps } from '../data/Steps';
import { ItemList } from '../layouts/anatomy/ItemList';
import { Heading } from '../layouts/anatomy/Heading';
import { SubSection } from '../layouts/anatomy/Section';
import { Drawer } from '../overlays/Drawer';
import { Notice } from '../states/Band';
import { useStrings } from '../strings';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_HINT_CAN,
  AGENT_HINT_REACH,
  AGENT_KINDS,
  COMPUTERS_HREF,
  CONNECT_GUIDE_HREF,
  KEYS_GUIDE_HREF,
  NEW_KEY_HREF,
  SKILLS_GUIDE_HREF,
  currentPlatformHosts,
  hideHint,
  readAgentKind,
  readHiddenHints,
  saveAgentKind,
  setupLines,
  type AgentHintFacts,
  type AgentHintPage,
  type AgentHintRealm,
  type AgentKind,
} from './agentHints';
import { AgentChoice, CapabilityGroups, PromptDetails, PromptFold, TaskActions, actsOn, useAgentChoice, useTasks, type PromptProps } from './AgentHintParts';
import s from './AgentHint.module.css';

/** A key built from a page and an id (prompt, title, can-do row): agentHints lists them, AgentHint.test.tsx pins each. */
type Key = keyof typeof strings;
const k = (key: string) => key as Key;

export interface AgentHintProps {
  /** Page this hint describes. */
  page: AgentHintPage;
  /** What the page shows now (core's useAgentScopeFacts): the realm and the computer its prompts name. */
  facts: AgentHintFacts;
  /** Match a neighbouring action in a header. */
  size?: 'sm' | 'md';
}

/** The "Use with your agent" control for one page; a person can hide it per page (remembered in this browser when
 *  storage allows; the page draws the same either way). Keyed by page, so the hidden state and an open drawer never
 *  carry over when the same slot shows another page. */
export function AgentHint(props: AgentHintProps) {
  return <PageHint key={props.page} {...props} />;
}

type TabId = 'prompts' | 'setup' | 'access' | 'can';

function PageHint({ page, facts, size = 'sm' }: AgentHintProps) {
  const t = useStrings(strings);
  const [hidden, setHidden] = useState(() => readHiddenHints().has(page));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>('prompts');
  const choice = useAgentChoice();
  if (hidden) return null;
  const close = () => setOpen(false);
  const hide = () => {
    hideHint(page);
    setOpen(false);
    setHidden(true);
  };
  return (
    <>
      <Button variant="ghost" size={size} icon="agent" className={s.trigger} onPress={() => setOpen(true)}>
        {t('hint.label')}
      </Button>
      <Drawer
        isOpen={open}
        onOpenChange={setOpen}
        title={t('hint.title')}
        subtitle={choice.reason ? t('hint.subCopy') : t('hint.subShort')}
        size="md"
        resizeKey="agent-hint"
        overlayId="agent-hint"
        topNote={tab}
        actions={<IconButton icon="eye-off" label={t('hint.hide')} onPress={hide} />}
        cancel={false}
        outcome={
          <Link href={SKILLS_GUIDE_HREF} variant="nav" onPress={close}>
            {t('hint.guide')}
          </Link>
        }
      >
        <Tabs<TabId>
          label={t('hint.tabs')}
          sticky
          className={s.tabs}
          value={tab}
          onChange={setTab}
          panelClassName={s.panel}
          items={[
            { id: 'prompts', label: t('hint.tab.prompts'), content: <PromptsTab choice={choice} page={page} facts={facts} close={close} /> },
            { id: 'setup', label: t('hint.tab.setup'), content: <SetupTab close={close} /> },
            { id: 'access', label: t('hint.tab.access'), content: <AccessTab page={page} realm={facts.realm} close={close} /> },
            { id: 'can', label: t('hint.tab.can'), content: <CanTab page={page} /> },
          ]}
        />
      </Drawer>
    </>
  );
}

/** A link into a Hub page that closes the drawer as it goes (the page may be this one); nothing when the page is not
 *  served in this load (kit PageLinkTo, with the press). */
function HubLink({ page, href, variant, onPress, children }: { page: string; href: string; variant: 'inline' | 'nav'; onPress: () => void; children: ReactNode }) {
  const link = usePageLink(page);
  if (!link) return null;
  return (
    <Link href={href} variant={variant} onPress={onPress}>
      {children}
    </Link>
  );
}

// ── Prompts ────────────────────────────────────────────────────────────────────────────────────────────────

/** Keep the opened content with its trigger, even for the last task on a phone. */
function revealRow(row: Element | null) {
  row?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function revealGroup(trigger: HTMLButtonElement) {
  revealRow(trigger.closest('[data-expanded]'));
}

function PromptsTab(props: PromptProps) {
  const t = useStrings(strings);
  const realms = useRealms();
  const { choice, close } = props;
  const { scope, target, tasks, hand } = useTasks(props, () => {
    // Let the drawer restore focus before the composer takes it.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => focusAskDock()));
  });
  const facts = actsOn(t, scope, (thing, realm) => {
    const tint = realm && realms.rows?.find((r) => r.id === thing.id)?.tint;
    return (
      <span className={s.named}>
        {realm && <span className={s.realmMark} style={tint ? { background: `var(--hx-r-${tint})` } : undefined} aria-hidden="true" />}
        <bdi className={s.name}>{thing.name?.trim() ? maskAddress(thing.name) : t('hint.fact.unnamed')}</bdi>
        <IdChip id={thing.id} />
      </span>
    );
  });
  return (
    <div className={s.stack}>
      <AgentChoice choice={choice} />
      <div role="group" aria-label={t('hint.actsOn')} className={s.actsOn}>
        <span className={s.actsOnLabel} aria-hidden="true">{t('hint.actsOn')}</span>
        <Facts layout="line" items={facts} />
      </div>
      {scope.kind === 'pick' && (
        <Notice>
          {t('hint.pick.note')}{' '}
          <HubLink page="computers" href={COMPUTERS_HREF} variant="inline" onPress={close}>
            {t('hint.pick.link')}
          </HubLink>
        </Notice>
      )}
      <div className={s.tasks}>
        <Heading>{t('hint.prompts.list')}</Heading>
        <ul className={s.prompts} aria-label={t('hint.prompts.list')}>
          {tasks.map((task) => (
            <li key={task.id} className={s.task} aria-label={task.title} ref={task.expanded ? revealRow : undefined}>
              <div className={s.taskText}>
                <span className={s.taskTitle}>{task.title}</span>
                <p className={s.why}>{task.summary}</p>
              </div>
              <div className={s.actions}>
                <TaskActions task={task} choice={choice} hand={hand} />
              </div>
              <PromptFold task={task} to={choice.to} className={s.fold} />
            </li>
          ))}
        </ul>
        <PromptDetails why={scope.kind === 'pick' ? undefined : target.why} reveal={revealGroup}>
          <Notice className={s.accessNote} icon="lock">{t('hint.access.keep')}</Notice>
        </PromptDetails>
      </div>
    </div>
  );
}

// ── Set up ─────────────────────────────────────────────────────────────────────────────────────────────────

function SetupTab({ close }: { close: () => void }) {
  const t = useStrings(strings);
  const hosts = useMemo(() => currentPlatformHosts(), []);
  const [kind, setKind] = useState<AgentKind>(() => readAgentKind());
  const footer = (
    <Link href={CONNECT_GUIDE_HREF} variant="nav" onPress={close}>
      {t('hint.setup.more')}
    </Link>
  );
  return (
    <SubSection title={t('hint.setup.title')} description={t('hint.setup.lead')}>
      <SystemSteps<AgentKind>
        label={t('hint.setup.picker')}
        value={kind}
        onChange={(next) => {
          setKind(next);
          saveAgentKind(next);
        }}
        systems={AGENT_KINDS.map((id) => {
          const lines = setupLines(id, hosts).map((l) => ({ caption: t(k(`hint.setup.cap.${l.cap}`)), code: l.text }));
          const block = { label: t(k(`hint.setup.block.${id}`)), lines, footer };
          return {
            id,
            label: t(k(`hint.setup.kind.${id}`)),
            step: t(k(`hint.setup.step.${id}`)),
            code: id === 'chat' ? { ...block, lang: 'shell' as const, plain: t('hint.setup.plain') } : { ...block, lang: 'shell' as const },
          };
        })}
      />
    </SubSection>
  );
}

// ── Access ─────────────────────────────────────────────────────────────────────────────────────────────────

function AccessTab({ page, realm, close }: { page: AgentHintPage; realm: AgentHintRealm | null; close: () => void }) {
  const t = useStrings(strings);
  const name = realm?.name?.trim() ? maskAddress(realm.name) : null;
  return (
    <div className={s.stack}>
      <SubSection title={t('hint.access.ways')} description={t(k(`hint.access.lead.${AGENT_HINT_REACH[page]}`))}>
        <ItemList
          label={t('hint.access.ways')}
          items={[
            { id: 'browser', leading: 'account', title: t('hint.access.browser'), meta: [t('hint.access.browser.meta')] },
            { id: 'key', leading: 'key', title: t('hint.access.key'), meta: [t('hint.access.key.meta')] },
          ]}
        />
      </SubSection>
      <SubSection
        title={t('hint.access.limit')}
        description={realm ? (name ? t('hint.access.realm', { realm: name }) : t('hint.access.realmUnnamed')) : t('hint.access.allRealms')}
      >
        <Notice icon="lock">{t('hint.access.keep')}</Notice>
        <div className={s.links}>
          <HubLink page="keys" href={NEW_KEY_HREF} variant="nav" onPress={close}>
            {realm ? (name ? t('hint.access.newKeyRealm', { realm: name }) : t('hint.access.newKeyRealmId')) : t('hint.access.newKey')}
          </HubLink>
          <Link href={KEYS_GUIDE_HREF} variant="nav" onPress={close}>
            {t('hint.access.guide')}
          </Link>
        </div>
      </SubSection>
    </div>
  );
}

// ── What it can do ─────────────────────────────────────────────────────────────────────────────────────────

function CanTab({ page }: { page: AgentHintPage }) {
  const t = useStrings(strings);
  const rows = Array.from({ length: AGENT_HINT_CAN[page] }, (_, i) => ({ id: String(i + 1), leading: 'check' as const, title: t(k(`can.${page}.${i + 1}`)) }));
  const here = t('hint.can.here');
  const everywhere = t('hint.can.everywhere');
  return (
    <div className={s.stack}>
      <div role="group" aria-label={here}>
        <SubSection title={here} description={t(k(`hint.${page}.what`))}>
          <p className={s.why}>{t('hint.can.lead')}</p>
          <ItemList label={t('hint.can.list')} items={rows} />
        </SubSection>
      </div>
      <div role="group" aria-label={everywhere}>
        <SubSection title={everywhere} description={t('hint.can.everywhere.lead')}>
          <div className={s.groups}><CapabilityGroups reveal={revealGroup} /></div>
          <p className={s.why}>{t('hint.can.access')}</p>
          <p className={s.why}>{t('hint.can.kit')}</p>
        </SubSection>
      </div>
    </div>
  );
}
