// The page's agent drawer groups each task with its preview, draft and copy actions.
import { useContext, useId, useState } from 'react';
import { maskAddress } from '@core';
import { Button, IconButton, LinkButton } from '../controls/Button';
import { Link } from '../controls/Link';
import { usePageLink } from '../../shell/pageLinks';
import { Tabs } from '../controls/Tabs';
import { HeadCompact, useHeadAction } from '../layouts/headCompact';
import { SubSection } from '../layouts/anatomy/Section';
import { Drawer } from '../overlays/Drawer';
import { MenuSign } from '../overlays/MenuSign';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { Notice } from '../states/Band';
import { useStrings } from '../strings';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_HINT_REACH,
  KEYS_GUIDE_HREF,
  NEW_KEY_HREF,
  SKILLS_GUIDE_HREF,
  canKeys,
  hideHint,
  limitsKey,
  readHiddenHints,
  wordsKey,
  type AgentCanGroup,
  type AgentHintFacts,
  type AgentHintPage,
} from './agentHints';
import { CapabilityGroups, HintTip, useAgentChoice, useHintOffered, useReopen } from './AgentHintParts';
import { PromptsTab } from './AgentHintPrompts';
import { SetupTab, SignRows } from './AgentHintSetup';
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
  /** One sentence of the page's own on what an agent does for it: the first line of the drawer. */
  note?: string;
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

function PageHint({ page, facts, buying = false, note, size = 'sm', isOpen, onOpenChange }: AgentHintProps) {
  const t = useStrings(strings);
  const compact = useContext(HeadCompact);
  const [hidden, setHidden] = useState(() => readHiddenHints().has(page));
  const [own, setOwn] = useState(false);
  const [tab, setTab] = useState<TabId>('prompts');
  const noteId = useId();
  const choice = useAgentChoice(page, facts);
  const byPage = isOpen !== undefined;
  const open = byPage ? isOpen : own;
  const setOpen = (o: boolean) => { if (byPage) onOpenChange?.(o); else setOwn(o); };
  useReopen(page, facts, () => setOpen(true));
  const offered = useHintOffered(page, facts);
  useHeadAction(offered && !hidden && !byPage ? { label: t('hint.label'), icon: 'agent', onAction: () => setOpen(true) } : undefined);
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
          {compact ? (
            <IconButton icon="agent" size={size} label={t('hint.label')} className={s.trigger} onPress={() => setOpen(true)} aria-describedby={note ? noteId : undefined} />
          ) : (
            <Button variant="ghost" size={size} icon="agent" className={s.trigger} onPress={() => setOpen(true)} aria-describedby={note ? noteId : undefined}>
              {t('hint.label')}
            </Button>
          )}
          {note && <span id={noteId} hidden>{note}</span>}
        </>
      )}
      <Drawer
        isOpen={open}
        onOpenChange={setOpen}
        title={t('hint.title')}
        subtitle={note ? `${note} ${t('hint.sub')}` : t('hint.sub')}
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
            { id: 'prompts', sign: 'chat', label: t('hint.tab.prompts'), content: <PromptsTab choice={choice} page={page} facts={facts} buying={buying} close={close} /> },
            { id: 'setup', sign: 'plug', label: t('hint.tab.setup'), content: <SetupTab choice={choice} toPrompts={(to) => { choice.setChoice(to); setTab('prompts'); }} close={close} /> },
            { id: 'access', sign: 'key', label: t('hint.tab.access'), content: <AccessTab page={page} facts={facts} close={close} /> },
            { id: 'can', sign: 'bolt', label: t('hint.tab.can'), content: <CanTab page={page} buying={buying} /> },
          ]}
        />
      </Drawer>
    </>
  );
}

/** Keep the opened content with its trigger, even for the last group on a phone. */
function revealRow(row: Element | null) {
  row?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function revealGroup(trigger: HTMLButtonElement) {
  revealRow(trigger.closest('[data-expanded]'));
}

// ── Access ─────────────────────────────────────────────────────────────────────────────────────────────────

function AccessTab({ page, facts, close }: { page: AgentHintPage; facts: AgentHintFacts; close: () => void }) {
  const t = useStrings(strings);
  const limits = limitsKey(page);
  // No button where this load does not serve the Keys page.
  const keys = usePageLink('keys');
  // A key limited to a realm cannot use domains, so that page never offers one.
  const realm = page === 'domains' ? null : facts.realm;
  const name = realm?.name?.trim() ? maskAddress(realm.name) : null;
  return (
    <div className={s.stack}>
      <SubSection title={t('hint.access.ways')} description={t(k(`hint.access.lead.${AGENT_HINT_REACH[page]}`))}>
        <SignRows
          label={t('hint.access.ways')}
          items={[
            { id: 'browser', sign: <PixelSign name="web" size={24} />, title: t('hint.access.browser'), line: t('hint.access.browser.meta') },
            { id: 'key', sign: <PixelSign name="key" size={24} />, title: t('hint.access.key'), line: t('hint.access.key.meta'), action: keys && (
              <LinkButton href={NEW_KEY_HREF} size="sm" variant="secondary" shrink wrap onPress={close}>
                {realm ? (name ? t('hint.access.newKeyRealm', { realm: name }) : t('hint.access.newKeyRealmId')) : t('hint.access.newKey')}
              </LinkButton>
            ) },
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
          <Link href={KEYS_GUIDE_HREF} variant="nav" onPress={close}>
            {t('hint.access.guide')}
          </Link>
        </div>
      </SubSection>
    </div>
  );
}

// ── What it can do ─────────────────────────────────────────────────────────────────────────────────────────

const GROUP_SIGNS: Readonly<Record<AgentCanGroup, PixelSignName>> = { servers: 'computer', inside: 'terminal', programs: 'window', data: 'folder', ai: 'bot' };

function CanTab({ page, buying }: { page: AgentHintPage; buying: boolean }) {
  const t = useStrings(strings);
  const rows = canKeys(page, buying).map((row) => ({ id: row, sign: <MenuSign icon="check" />, title: t(row) }));
  const here = t('hint.can.here');
  const everywhere = t('hint.can.everywhere');
  return (
    <div className={s.stack}>
      <div role="group" aria-label={here}>
        <SubSection title={here} description={t(wordsKey(`hint.${page}.what`, { buying }))}>
          <p className={s.why}>{t('hint.can.lead')}</p>
          <SignRows label={t('hint.can.list')} items={rows} />
        </SubSection>
      </div>
      <div role="group" aria-label={everywhere}>
        <SubSection title={everywhere} description={t('hint.can.everywhere.lead')}>
          <div className={s.groups}><CapabilityGroups reveal={revealGroup} around={(id, group) => <div className={s.group}><span className={s.sign} aria-hidden="true"><PixelSign name={GROUP_SIGNS[id]} size={20} /></span>{group}</div>} /></div>
          <p className={s.why}>{t('hint.can.access')}</p>
          <p className={s.why}>{t('hint.can.kit')}</p>
        </SubSection>
      </div>
    </div>
  );
}
