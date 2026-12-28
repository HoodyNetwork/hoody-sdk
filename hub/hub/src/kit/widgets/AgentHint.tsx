// The page's agent drawer groups each task with its preview, draft and copy actions.
import { useMemo, useState, type ReactNode } from 'react';
import { maskAddress } from '@core';
import { Button, IconButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { usePageLink } from '../../shell/pageLinks';
import { Tabs } from '../controls/Tabs';
import { SystemSteps } from '../data/Steps';
import { ItemList } from '../layouts/anatomy/ItemList';
import { SubSection } from '../layouts/anatomy/Section';
import { Drawer } from '../overlays/Drawer';
import { Notice } from '../states/Band';
import { useStrings } from '../strings';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_HINT_REACH,
  AGENT_KINDS,
  CONNECT_GUIDE_HREF,
  KEYS_GUIDE_HREF,
  NEW_KEY_HREF,
  SKILLS_GUIDE_HREF,
  canKeys,
  currentPlatformHosts,
  hideHint,
  limitsKey,
  readAgentKind,
  readHiddenHints,
  saveAgentKind,
  setupLines,
  wordsKey,
  type AgentHintFacts,
  type AgentHintPage,
  type AgentKind,
} from './agentHints';
import { CapabilityGroups, HintTip, useAgentChoice, useHintOffered, useReopen } from './AgentHintParts';
import { PromptsTab } from './AgentHintPrompts';
import { AgentRenew } from './AgentRenew';
import s from './AgentHint.module.css';

/** A key built from a page and an id (prompt, title, can-do row): agentHints lists them, AgentHint.test.tsx pins each. */
type Key = keyof typeof strings;
const k = (key: string) => key as Key;

export interface AgentHintProps {
  /** Page this hint describes. */
  page: AgentHintPage;
  /** What the page shows now (core's useAgentScopeFacts): the realm and the computer its prompts name. */
  facts: AgentHintFacts;
  /** Domains: the server says this account can buy domains now. Left out or false, no word here names a purchase. */
  buying?: boolean;
  /** Match a neighbouring action in a header. */
  size?: 'sm' | 'md';
  /** Given: the page opens the drawer itself, from an entry of its ⋯ menu. There is no button then, so no tip on it and
   *  nothing to hide, and a hint hidden earlier opens all the same. */
  isOpen?: boolean;
  /** With `isOpen`: the drawer closes, or opens again after a trip it sent the person on. */
  onOpenChange?: (open: boolean) => void;
}

/** The "Use with your agent" control for one page; a person can hide it per page (remembered in this browser when
 *  storage allows; the page draws the same either way). Keyed by page, so the hidden state and an open drawer never
 *  carry over when the same slot shows another page. */
export function AgentHint(props: AgentHintProps) {
  return <PageHint key={props.page} {...props} />;
}

type TabId = 'prompts' | 'setup' | 'access' | 'can';

function PageHint({ page, facts, buying = false, size = 'sm', isOpen, onOpenChange }: AgentHintProps) {
  const t = useStrings(strings);
  const [hidden, setHidden] = useState(() => readHiddenHints().has(page));
  const [own, setOwn] = useState(false);
  const [tab, setTab] = useState<TabId>('prompts');
  const choice = useAgentChoice(page, facts);
  const byPage = isOpen !== undefined;
  const open = byPage ? isOpen : own;
  const setOpen = (o: boolean) => { if (byPage) onOpenChange?.(o); else setOwn(o); };
  useReopen(page, facts, () => setOpen(true));
  const offered = useHintOffered(page, facts);
  if (!offered || (hidden && !byPage)) return null;
  const close = () => setOpen(false);
  const hide = () => {
    hideHint(page);
    setOpen(false);
    setHidden(true);
  };
  return (
    <>
      {byPage ? null : (
        <>
          <HintTip page={page} buying={buying} />
          <Button variant="ghost" size={size} icon="agent" className={s.trigger} onPress={() => setOpen(true)}>
            {t('hint.label')}
          </Button>
        </>
      )}
      <Drawer
        isOpen={open}
        onOpenChange={setOpen}
        title={t('hint.title')}
        subtitle={t('hint.sub')}
        size="md"
        resizeKey="agent-hint"
        overlayId="agent-hint"
        topNote={tab}
        {...(byPage ? {} : { actions: <IconButton icon="eye-off" label={t('hint.hide')} onPress={hide} /> })}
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
            { id: 'prompts', label: t('hint.tab.prompts'), content: <PromptsTab choice={choice} page={page} facts={facts} buying={buying} close={close} /> },
            { id: 'setup', label: t('hint.tab.setup'), content: <SetupTab close={close} /> },
            { id: 'access', label: t('hint.tab.access'), content: <AccessTab page={page} facts={facts} close={close} /> },
            { id: 'can', label: t('hint.tab.can'), content: <CanTab page={page} buying={buying} /> },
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

/** Keep the opened content with its trigger, even for the last group on a phone. */
function revealRow(row: Element | null) {
  row?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function revealGroup(trigger: HTMLButtonElement) {
  revealRow(trigger.closest('[data-expanded]'));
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

function AccessTab({ page, facts, close }: { page: AgentHintPage; facts: AgentHintFacts; close: () => void }) {
  const t = useStrings(strings);
  const limits = limitsKey(page);
  // A key limited to a realm cannot use domains, so that page never offers one.
  const realm = page === 'domains' ? null : facts.realm;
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
      <AgentRenew computer={facts.computer?.computer ?? null} />
      <SubSection
        title={t('hint.access.limit')}
        description={page === 'domains' ? undefined : realm ? (name ? t('hint.access.realm', { realm: name }) : t('hint.access.realmUnnamed')) : t('hint.access.allRealms')}
      >
        {limits && <p className={s.why}>{t(limits)}</p>}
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

function CanTab({ page, buying }: { page: AgentHintPage; buying: boolean }) {
  const t = useStrings(strings);
  const rows = canKeys(page, buying).map((row) => ({ id: row, leading: 'check' as const, title: t(row) }));
  const here = t('hint.can.here');
  const everywhere = t('hint.can.everywhere');
  return (
    <div className={s.stack}>
      <div role="group" aria-label={here}>
        <SubSection title={here} description={t(wordsKey(`hint.${page}.what`, { buying }))}>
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
