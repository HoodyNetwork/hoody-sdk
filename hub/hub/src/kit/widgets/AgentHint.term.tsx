// Terminal agent drawer. The tab content scrolls above the persistent Guide and Hide controls.
import { useMemo, useState, type ReactNode } from 'react';
import { maskAddress } from '@core';
import type * as Web from './AgentHint';
import { Box, Pressable, Text } from '../../term/prim';
import { Link, TextButton } from '../controls/Link';
import { Tabs } from '../controls/Tabs';
import { IdChip } from '../data/Ids';
import { SystemSteps } from '../data/Steps';
import { ItemList } from '../layouts/anatomy/ItemList';
import { Drawer } from '../overlays/Drawer';
import { usePageLink } from '../../shell/pageLinks';
import { Notice } from '../states/Band';
import { useStrings } from '../strings';
import strings from './AgentHint.strings.en.json';
import {
  AGENT_HINT_REACH,
  AGENT_KINDS,
  COMPUTERS_HREF,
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
  type AgentHintPage,
  type AgentHintFacts,
  type AgentKind,
} from './agentHints';
import { AgentChoice, CapabilityGroups, HintTip, PromptDetails, PromptFold, TaskActions, useAgentChoice, useHintOffered, useReopen, useTasks, worksOn, type PromptProps } from './AgentHintParts';
import { AgentRenew } from './AgentRenew';
import { PressFace } from '@term/kit';

export type { AgentHintProps } from './AgentHint';

type Key = keyof typeof strings;
const k = (key: string) => key as Key;

type TabId = 'prompts' | 'setup' | 'access' | 'can';
const TAB_IDS: readonly TabId[] = ['prompts', 'setup', 'access', 'can'];

/** Terminal AgentHint — explain what an agent can do here and offer scoped prompts. */
export const AgentHint: typeof Web.AgentHint = ({ page, facts, buying = false, note }) => <PageHint key={page} page={page} facts={facts} buying={buying} note={note} />;

function PageHint({ page, facts, buying = false, note }: Web.AgentHintProps) {
  const t = useStrings(strings);
  const [hidden, setHidden] = useState(() => readHiddenHints().has(page));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>('prompts');
  const choice = useAgentChoice(page, facts);
  useReopen(page, facts, () => setOpen(true));
  const offered = useHintOffered(page, facts);
  if (hidden || !offered) return null;
  const close = () => setOpen(false);
  const hide = () => {
    hideHint(page);
    setOpen(false);
    setHidden(true);
  };
  return (
    <>
      <HintTip page={page} buying={buying} />
      {/* Never wider than its parent (a page header that sizes its children to their content). */}
      <Box dir="column" shrink={0} maxWidth="100%">
        <Pressable dir="row" shrink={0} onPress={() => setOpen(true)} sem={{ name: t('hint.label') }}>
          {/* It opens a drawer, so it is a button ([Label]); "▸" is the mark of a fold and nothing else. */}
          {({ focused }) => <PressFace label={t('hint.label')} focused={focused} />}
        </Pressable>
      </Box>
      <Drawer
        isOpen={open}
        onOpenChange={setOpen}
        title={t('hint.title')}
        subtitle={note ? `${note} ${t(wordsKey(`hint.${page}.what`, { buying }))}` : t(wordsKey(`hint.${page}.what`, { buying }))}
        size="md"
        resizeKey="agent-hint"
        overlayId="agent-hint"
        topNote={tab}
        footer={
          <>
            <Link href={SKILLS_GUIDE_HREF} variant="nav" onPress={close}>
              {t('hint.guide')}
            </Link>
            <Box grow={1} shrink={1} />
            <TextButton icon="eye-off" onPress={hide}>
              {t('hint.hide')}
            </TextButton>
          </>
        }
      >
        <Tabs
          label={t('hint.tabs')}
          value={tab}
          onChange={(id) => { if ((TAB_IDS as readonly string[]).includes(id)) setTab(id as TabId); }}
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

/** A tab's content: one column, a blank row between its parts, a blank row under the tab strip. */
function Stack({ children }: { children: ReactNode }) {
  return <Box dir="column" shrink={0} gap={1} pad={{ top: 1 }}>{children}</Box>;
}

/** A link into a Hub page that closes the drawer as it goes (the page may be this one); nothing when the page is not
 *  served in this load. */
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

function PromptsTab(props: PromptProps) {
  const t = useStrings(strings);
  const { choice, close } = props;
  const { scope, target, tasks, hand } = useTasks(props, { first: null });
  const { line, things } = worksOn(t, scope);
  return (
    <Stack>
      <AgentChoice choice={choice} />
      <Box dir="column" shrink={0} sem={{ role: 'group', name: t('hint.works.title') }}>
        <Text colour="ink">{line}</Text>
        {things.length > 0 && (
          <Box dir="row" gapX={3} wrap shrink={0}>
            {things.map((x) => (
              <Box key={x.id} dir="row" gapX={1} shrink={0}>
                <Text colour="muted">{x.label}</Text>
                <IdChip id={x.id} />
              </Box>
            ))}
          </Box>
        )}
        {scope.kind === 'pick' && (
          <HubLink page="computers" href={COMPUTERS_HREF} variant="inline" onPress={close}>
            {t('hint.pick.link')}
          </HubLink>
        )}
      </Box>
      <Text colour="muted" bold>{t('hint.prompts.list')}</Text>
      <Box dir="column" gap={1} shrink={0} sem={{ role: 'list', name: t('hint.prompts.list') }}>
        {tasks.map((task) => (
          <Box key={task.id} dir="column" shrink={0} sem={{ role: 'listitem', name: task.title }}>
            <Text colour="ink" bold>{task.title}</Text>
            <Text colour="muted">{task.summary}</Text>
            <Box dir="row" gapX={2} wrap shrink={0}>
              <TaskActions task={task} choice={choice} hand={hand} />
            </Box>
            <PromptFold task={task} to={choice.to} />
          </Box>
        ))}
      </Box>
      <PromptDetails why={scope.kind === 'pick' ? undefined : target.why} />
    </Stack>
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
    <Stack>
      <Text colour="ink" bold>{t('hint.setup.title')}</Text>
      <Text colour="ink">{t('hint.setup.lead')}</Text>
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
    </Stack>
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
    <Stack>
      <Text colour="ink" bold>{t('hint.access.ways')}</Text>
      <Text colour="ink">{t(k(`hint.access.lead.${AGENT_HINT_REACH[page]}`))}</Text>
      <ItemList
        label={t('hint.access.ways')}
        items={[
          { id: 'browser', leading: 'account', title: t('hint.access.browser'), meta: [t('hint.access.browser.meta')] },
          { id: 'key', leading: 'key', title: t('hint.access.key'), meta: [t('hint.access.key.meta')] },
        ]}
      />
      <AgentRenew computer={facts.computer?.computer ?? null} />
      <Text colour="ink" bold>{t('hint.access.limit')}</Text>
      {page !== 'domains' && <Text colour="ink">{realm ? (name ? t('hint.access.realm', { realm: name }) : t('hint.access.realmUnnamed')) : t('hint.access.allRealms')}</Text>}
      {limits && <Text colour="ink">{t(limits)}</Text>}
      <Notice icon="lock">{t('hint.access.keep')}</Notice>
      <Box dir="row" gapX={3} wrap shrink={0}>
        <HubLink page="keys" href={NEW_KEY_HREF} variant="nav" onPress={close}>
          {realm ? (name ? t('hint.access.newKeyRealm', { realm: name }) : t('hint.access.newKeyRealmId')) : t('hint.access.newKey')}
        </HubLink>
        <Link href={KEYS_GUIDE_HREF} variant="nav" onPress={close}>
          {t('hint.access.guide')}
        </Link>
      </Box>
    </Stack>
  );
}

// ── What it can do ─────────────────────────────────────────────────────────────────────────────────────────

function CanTab({ page, buying }: { page: AgentHintPage; buying: boolean }) {
  const t = useStrings(strings);
  const rows = canKeys(page, buying).map((row) => ({ id: row, leading: 'check' as const, title: t(row) }));
  const here = t('hint.can.here');
  const everywhere = t('hint.can.everywhere');
  // The page's own rows, then what the same agent can do everywhere in Hoody (the same groups on every page) and
  // what its sign-in limits: the web's order.
  return (
    <Stack>
      <Text colour="ink">{t('hint.can.lead')}</Text>
      <Box dir="column" shrink={0} sem={{ role: 'group', name: here }}>
        <Text colour="muted" bold>{here}</Text>
        <ItemList label={t('hint.can.list')} items={rows} />
      </Box>
      <Box dir="column" shrink={0} gap={1} sem={{ role: 'group', name: everywhere }}>
        <Box dir="column" shrink={0}>
          <Text colour="muted" bold>{everywhere}</Text>
          <Text colour="ink">{t('hint.can.everywhere.lead')}</Text>
        </Box>
        <CapabilityGroups />
        <Text colour="muted">{t('hint.can.access')}</Text>
        <Text colour="muted">{t('hint.can.kit')}</Text>
      </Box>
    </Stack>
  );
}
