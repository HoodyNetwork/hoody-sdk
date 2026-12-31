// The AI tab's Agents destination. The top says what an agent is, with "How is that different from a Bot?" beside it. The
// agents table (full width until one is chosen) stands beside the chosen agent: what it is good for and "New chat with this
// agent" in its header (New chat's `?agent=`; for every agent New chat may start, never a product-owned one), then its Bots,
// model and thinking (AgentOverview) and its tools (AgentTools: ticks and one Save). Everything rare is in one fold, More
// settings: the file's facts, its file-only settings (AgentFileSettings) and the agent's file (AgentSource: edit, Reset to
// shipped, Delete). The fold is open while either of those two holds something, whatever the person pressed.
// The parent may own the chosen agent (URL state); without it the view keeps its own. `?new=1` (links.newAgent) opens New
// agent once, where the page offers it; the agent it makes opens beside the list.
import { useEffect, useRef, useState } from 'react';
import { Band, Disclosure, InfoTip, LeaveGuard, LinkButton, PixelSign, RowNote, Skeleton, Stack, Tag, TextButton, useGo, usePageLink, useSearchParam, useShellData, useStrings, useDrawerParam } from '@kit';
import { NoComputer, Opened as DetailPage, Part as SubSection, Place as ListDetailPage } from '../place/Place';
import { capture, isRealmOrGlobal, registerSwitchGuard, useCurrentComputer } from '@core';
import { useAiRealm } from '../aiRealm';
import { usePickRealm } from '@app/PickRealm';
import { agentsSource, useAgents } from './data';
import type { AgentRow } from './logic';
import { pageFaq } from '../faq';
import aiStrings from '../strings.en.json';
import { links } from '../links';
import { links as bots } from '../../bots/links';
import { AgentList, useAgentListView } from './List';
import { AgentFileSettings, fileSettingHeld } from './FileSettings';
import { AgentFacts, AgentOverview } from './Overview';
import { NewAgent } from './NewAgent';
import { provenanceWord } from './words';
import { AgentSource } from './Source';
import { AgentTools } from './Tools';
import s from './agents.module.css';
import strings from './strings.en.json';

export interface AgentsViewProps {
  selected?: string | null;
  onSelect?: (name: string) => void;
  /** The computer's agents are paused (the host's per-computer pause store). Unknown = false: Reset and Delete are then
   *  offered, and a paused agent still refuses them with daemon_paused, which the editor says. */
  paused?: boolean;
  /** The chosen agent was deleted (a host that owns the choice goes back to the list). Without it the view goes back to
   *  its own empty choice; a choice the host owns shows the list's pick note until the host's choice changes. */
  onDeleted?: () => void;
}

export function AgentsView(p: AgentsViewProps) {
  const t = useStrings(strings);
  const computer = useCurrentComputer();
  // The realm the agents are read and changed in (aiRealm.ts): the one at the top, or under All realms the computer's own
  // (Global for a computer in no realm). Agents belong to one realm: with no one realm to tell (a computer in several realms
  // under All realms) the list read would be refused before it is sent (AGENT_REALM_REQUIRED), so the page asks for a realm
  // and reads nothing, as Skills does. While the computer's realms are read, the page is loading (no question yet).
  const { realm, deciding } = useAiRealm();
  const pick = usePickRealm();
  const header = { leading: <PixelSign name="ai" size={32} />, title: t('title'), subtitle: t('subtitle') };
  // No computer: nothing is read, and the page says how to get or pick one.
  if (!computer) return <NoComputer header={header} />;
  if (deciding) return <ListDetailPage header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
  if (!isRealmOrGlobal(realm)) {
    return <ListDetailPage header={header} state={{ kind: 'notHere', icon: 'realm', title: t('allRealms.title'), body: t('allRealms.body'), ...pick }} list={null} detail={null} />;
  }
  return <AgentsIn p={p} realm={realm} />;
}

/** `realm`: the one realm every read and change here names. */
function AgentsIn({ p, realm }: { p: AgentsViewProps; realm: string }) {
  const t = useStrings(strings);
  const { items } = pageFaq(useStrings(aiStrings));
  const computer = useCurrentComputer();
  const shell = useShellData();
  const read = useAgents(!!computer, realm);
  // The list read's whole identity (account, realm, generation, computer, the realm it names): what is kept from a read, and
  // the editors, belong to it alone.
  const readKey = agentsSource.useQueryHash('list', realm);
  const [win, openDrawer, closeDrawer] = useDrawerParam('win');
  const [newAt, setNewAt] = useState<string | null>(null);
  // The agent New agent just made: `open` once its page is asked for, which waits until the drawer is gone (a form still
  // on screen asks about itself on a way out).
  const [made, setMade] = useState<{ name: string; open: boolean } | null>(null);
  // The list read asked for after a create: until it has answered, a made agent that is not listed yet is on its way, not gone.
  const madeRead = useRef<'asked' | 'reading' | null>(null);
  const [ownSel, setOwnSel] = useState<string | null>(null);
  // The host's choice that was just deleted, while the host has not moved off it (it gave no onDeleted).
  const [deleted, setDeleted] = useState<string | null>(null);
  // Bumped by each delete: a shipped agent that takes the deleted one's place under the same name gets a fresh editor.
  const [gen, setGen] = useState(0);
  // The editors' leave checks. The view owns the one route guard for both (a path change asks once) and asks them itself,
  // also for a choice it keeps itself, which changes no path.
  const sourceLeave = useRef<((go: () => void, stay?: () => void) => void) | null>(null);
  const toolsLeave = useRef<((go: () => void, stay?: () => void) => void) | null>(null);
  const fileRef = useRef<HTMLDivElement>(null);
  // The last list read as a list, of this read only (another computer, realm, account or generation never shows it; a new
  // read with nothing yet clears it). An answer that is not a list fails the read with no rows; the rows it replaced stay
  // on screen under the warning, as for any failed re-read.
  const lastRows = useRef<{ key: string; rows: AgentRow[] } | null>(null);
  // Whether either editor holds what its leave check asks about (each says so; false when it closes), and the last row of the
  // chosen agent in this read: an agent that leaves the list while an editor holds something stays open on that row.
  const [toolsHeld, setToolsHeld] = useState(false);
  // The tools editor's save bar sits in the page's sticky footer, which shows only while the editor has a bar.
  const [toolsBar, setToolsBar] = useState(false);
  const [footerEl, setFooterEl] = useState<HTMLDivElement | null>(null);
  const [sourceHeld, setSourceHeld] = useState(false);
  // The agent's file has two editors here: the settings rows (FileSettings) and the file editor (Source). `fileHeld`: a
  // row holds a typed value, or its save is out or unconfirmed. `fileGen` remounts the editor after a row saved, `rowsGen` the rows after the editor
  // let go of what it held (it may have saved), so each shows the file the other wrote.
  const [fileHeld, setFileHeld] = useState(false);
  const [fileGen, setFileGen] = useState(0);
  const [rowsGen, setRowsGen] = useState(0);
  const sourceWasHeld = useRef(false);
  const onSourceHeld = (h: boolean) => {
    if (sourceWasHeld.current && !h) setRowsGen((g) => g + 1);
    sourceWasHeld.current = h;
    setSourceHeld(h);
  };
  const lastAgent = useRef<{ key: string; row: AgentRow } | null>(null);
  /** The agents (each with its list) that a good read did not have. */
  const saidGone = useRef(new Set<string>());
  // While either editor holds something, a realm switch or sign-out names it (core's leave question): the editors belong to
  // one realm, so the switch closes them and what they hold is lost.
  const heldName = useRef('');
  const words = useRef(t);
  words.current = t;
  const held = toolsHeld || sourceHeld;
  useEffect(() => {
    if (!held) return undefined;
    return registerSwitchGuard(() => (heldName.current ? words.current('held.loss', { name: heldName.current }) : null));
  }, [held]);
  const controlled = p.selected !== undefined;
  // Once the host's choice moves off the deleted name, that name is an ordinary choice again (a link back to it later).
  if (deleted !== null && p.selected !== deleted) setDeleted(null);
  const selected = controlled ? (p.selected === deleted ? null : p.selected) : ownSel;
  const select = (name: string) => {
    setDeleted(null);
    if (p.onSelect) p.onSelect(name);
    else if (name !== ownSel) askLeave(() => setOwnSel(name));
  };
  // One question at most: the file editor is asked first. When it holds something, its dialog is the only one (it names the
  // unsaved ticks too, alsoLost) and Leave drops both; when it holds nothing it runs `go` at once, and only then are the tools
  // asked. Stay keeps both and calls `stay` (the route guard's reset: the held navigation is let go).
  const askLeave = (go: () => void, stay?: () => void) => {
    const tools = toolsLeave.current;
    let atOnce = true;
    const afterFile = () => (atOnce && tools ? tools(go, stay) : go());
    if (sourceLeave.current) sourceLeave.current(afterFile, stay);
    else afterFile();
    atOnce = false;
  };
  // More settings, open for this one agent of this one read (another agent starts folded).
  const [moreAt, setMoreAt] = useState<string | null>(null);
  // The changed-chat note's Reset to shipped: the agent's file, where Reset is. Its fold opens first, and the focus moves once
  // it has (nothing in a closed fold takes it).
  const [fileAsked, setFileAsked] = useState(0);
  useEffect(() => {
    if (fileAsked === 0) return;
    fileRef.current?.scrollIntoView?.({ block: 'start' });
    fileRef.current?.focus();
  }, [fileAsked]);
  // The made agent's page, once its drawer has gone.
  useEffect(() => {
    if (!made || made.open || newAt !== null || win === 'new-agent') return;
    setMade({ ...made, open: true });
    select(made.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per made agent; `select` is this render's own
  }, [made, newAt, win]);

  if (read.rows !== undefined) lastRows.current = { key: readKey, rows: read.rows };
  else if (!read.failed || lastRows.current?.key !== readKey) lastRows.current = null;
  const rows = read.rows ?? (read.failed ? lastRows.current?.rows : undefined);
  // A failed read with no rows, or over an earlier empty answer, is an error: an old empty list never reads as "no agents".
  // A failed re-read over rows (an error, or an answer that is not a list) keeps them under a warning that says they
  // are the last list read, so the editors beside them stay mounted and unsaved ticks or a file draft are never dropped
  // by a refresh.
  const stale = read.failed && rows !== undefined && rows.length > 0;
  const failed = read.failed && !stale;
  const listView = useAgentListView({
    rows: failed ? undefined : rows,
    loading: !failed && rows === undefined,
  });
  const go = useGo();
  const listed = selected && rows ? rows.find((r) => r.name === selected) : undefined;
  if (listed) lastAgent.current = { key: readKey, row: listed };
  const last = lastAgent.current;
  // Gone from a list read after the editors took something in: they stay open on its last row until the person leaves
  // (their leave checks ask then). Holding nothing, the view says it is gone, as before.
  const kept = !listed && selected && held && last && last.key === readKey && last.row.name === selected ? last.row : undefined;
  const agent = listed ?? kept;
  heldName.current = agent?.name ?? '';
  // One editor per list read identity (account, realm, generation, computer), agent and delete: ticks, a draft, a held save
  // or an unknown delete never carry to another (an old draft is never offered for saving in another account or realm).
  const editorKey = `${readKey}\u0000${agent?.name ?? ''}\u0000${gen}`;
  const moreKey = `${readKey}\u0000${agent?.name ?? ''}`;
  const showFile = () => {
    setMoreAt(moreKey);
    setFileAsked((n) => n + 1);
  };
  // Something in More settings is not saved, or its save or run is not confirmed: the fold opens for it and stays open until
  // the person closes it (what a save answered is then still in sight).
  // A kept save of the file's settings (the person left this agent and came back) is asked of its store: in the terminal the
  // closed fold builds no rows that could say it.
  const rareHeld = fileHeld || sourceHeld || (agent !== undefined && fileSettingHeld(capture(computer), realm, agent.name));
  useEffect(() => {
    if (rareHeld) setMoreAt(moreKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when something starts to be held, never when another agent is chosen while the last one's editors close
  }, [rareHeld]);
  // The read asked for after a create, seen to run and then to end.
  if (madeRead.current === 'asked' && read.retrying) madeRead.current = 'reading';
  else if (madeRead.current === 'reading' && !read.retrying) madeRead.current = null;
  const coming = made !== null && made.name === selected && madeRead.current !== null;
  // Only a list that was read says that an agent is not in it. Once one said so, a read that fails after it takes nothing back,
  // nor does another agent opened in between.
  const goneOf = `${readKey}\u0000${selected ?? ''}`;
  if (listed || coming) saidGone.current.delete(goneOf);
  else if (selected && rows !== undefined && !read.failed) saidGone.current.add(goneOf);
  const gone = rows !== undefined && saidGone.current.has(goneOf);
  const computerName = shell.computers.find((c) => c.id === computer?.container.id)?.name ?? '';
  const canCreate = computer && realm && !p.paused;
  const openCreate = canCreate ? () => openDrawer('new-agent') : undefined;
  const newRequested = win === 'new-agent';
  const reviewMember = win === 'agent-reviewer' ? 'reviewer_model' : win === 'agent-checker' ? 'verifier_model' : null;
  const dangerKind = win === 'agent-reset' ? 'reset' : win === 'agent-delete' ? 'delete' : null;
  const closeCreate = () => {
    if (newRequested && !closeDrawer()) return false;
    setNewAt(null);
    return true;
  };
  // New agent from a link (?new=1: a chat's agent picker, links.newAgent), taken once and cleared. Where the page offers no
  // create (no computer or realm, the computer's agents paused) nothing opens and the page shows as it is.
  const [newParam, setNewParam] = useSearchParam('new');
  useEffect(() => {
    // The router reads `?new=1` as the number 1: compared as text.
    if (newParam === undefined || String(newParam) !== '1') return;
    if (canCreate) setNewAt(readKey);
    setNewParam(undefined, { replace: true });
  }, [newParam, canCreate, readKey, setNewParam]);
  // One main button at a time: beside an agent a chat can start with, that chat is the main one.
  const startable = agent !== undefined && !agent.productOwned;
  const createAction = openCreate ? { label: t('create.open'), icon: 'plus' as const, onPress: openCreate } : undefined;
  const botsPage = usePageLink('bots');
  // Closing the detail (its ×, Back on a phone, Escape). A host that owns the choice moves its route, and that change
  // alone is the leave: the route guard asks once, so asking here as well would ask twice (a confirmed leave does not
  // clear what the editors hold until they unmount). Without a host the view clears its own choice behind its check.
  const close = () => (p.onSelect ? go(links.agents) : askLeave(() => setOwnSel(null)));
  return (
    <>
      <LeaveGuard active={held} onBlock={(proceed, reset) => askLeave(proceed, reset)} />
      <ListDetailPage
        mode="fill"
        faq={{ items, on: 'agents' }}
        storageKey="ai-agents"
        banner={
          stale || kept ? (
            <>
              {stale && (
                <Band tone="warn" size="table" error={read.error} actions={<TextButton onPress={read.retry} isDisabled={read.retrying}>{t('state.retry')}</TextButton>}>
                  {t('state.stale')}
                </Band>
              )}
              {kept && (
                <Band tone="warn" size="table" /* noDetails: nothing failed; a list read left the agent out */>
                  {t('state.goneKept')}
                </Band>
              )}
            </>
          ) : undefined
        }
        header={{
          leading: <PixelSign name="ai" size={32} />,
          title: t('title'),
          subtitle: t('subtitle'),
          // Beside a chosen agent the header is one line: the answer stands with the list alone.
          context: selected ? undefined : (
            <InfoTip text={t('notABot.a')} subject={t('notABot.q')} {...(botsPage ? { link: { href: bots.list, label: t('notABot.link') } } : {})}>{t('notABot.q')}</InfoTip>
          ),
          primary: rows?.length === 0 && !failed ? undefined : createAction,
          primaryQuiet: startable,
        }}
        selected={selected ?? undefined}
        onClose={close}
        // Nothing to show and the read failed: the list pane's read-failure state (its words and details), never "no agents".
        state={failed ? { kind: 'readFailed', failures: [{ id: computer?.container.id ?? 'agents', name: computerName, context: t('state.failed'), error: read.error, retry: read.retry, busy: read.retrying }] } : undefined}
        list={
          <AgentList
            computer={computerName}
            view={listView.view}
            columns={listView.columns}
            rows={rows ?? []}
            selected={listed ? listed.name : null}
            onSelect={select}
            onRetry={read.retry}
            onRefresh={read.retry}
            onCreate={openCreate}
          />
        }
        detail={
          agent ? (
            <DetailPage
              header={{
                title: agent.name,
                meta: <>{agent.isDefault && <Tag tip={t('ov.default')}>{t('list.default')}</Tag>}<RowNote>{provenanceWord(t, agent)}</RowNote></>,
                // What it is good for. An agent Hoody owns without words of its own: the line under it says who starts it.
                subtitle: agent.description ? <bdi>{agent.description}</bdi> : agent.productOwned ? undefined : t('ov.noDescription'),
                // Product-owned agents (bot, script-writer) are Hoody's to start: New chat never offers them.
                main: agent.productOwned ? undefined : <LinkButton variant="primary" icon="plus" href={links.newChatWith(agent.name)}>{t('detail.newChat')}</LinkButton>,
              }}
              footer={toolsBar ? <div ref={setFooterEl} className={s.footer} /> : undefined}
            >
              {/* Keyed like the editors in it: a model change's chooser, busy send or pending outcome never carries to another agent. */}
              <AgentOverview key={`ov\u0000${editorKey}`} agent={agent} target={computer ?? undefined} realm={realm} onModelSaved={read.retry} tools={(
                <AgentTools
                  key={`tools\u0000${editorKey}`}
                  name={agent.name}
                  computer={computerName}
                  folded
                  onShowSource={showFile}
                  leaveRef={toolsLeave}
                  hostGuard
                  staleShown={stale}
                  onHeldChange={setToolsHeld}
                  footerEl={toolsBar ? footerEl : null}
                  onBarChange={setToolsBar}
                />
              )}>
                <SubSection title={t('more.title')} description={t(agent.productOwned ? 'more.descOwned' : 'more.desc')} state={{ kind: 'ready' }}>
                  <Disclosure title={t('more.open')} isExpanded={moreAt === moreKey || rareHeld || !!reviewMember || !!dangerKind || (typeof win === 'string' && win.startsWith('source-')) || win === 'settings-stop'} onExpandedChange={(open) => { if (open || !rareHeld) setMoreAt(open ? moreKey : null); }}>
                    <Stack gap={6}>
                      <AgentFacts agent={agent} />
                      {/* One writer of the agent's file at a time: the rows wait while the editor below holds a draft or an
                          unconfirmed save, and the editor waits while a row holds a typed value or a save out or unconfirmed. */}
                      <AgentFileSettings
                        modelWindow={{
                          member: reviewMember,
                          pick: (member) => member ? openDrawer(member === 'reviewer_model' ? 'agent-reviewer' : 'agent-checker') : closeDrawer(),
                        }}
                        key={`file\u0000${editorKey}\u0000${rowsGen}`}
                        name={agent.name}
                        realm={realm}
                        productOwned={agent.productOwned}
                        blocked={sourceHeld}
                        onHeldChange={setFileHeld}
                        onSaved={() => { setFileGen((g) => g + 1); read.retry(); }}
                      />
                      <div ref={fileRef} tabIndex={-1} className={s.file}>
                        <AgentSource
                          dangerWindow={{
                            kind: dangerKind,
                            choose: (kind) => kind ? openDrawer(`agent-${kind}`) : closeDrawer(),
                          }}
                          key={`${editorKey}\u0000${fileGen}`}
                          target={computer}
                          peerBusy={fileHeld}
                          folded
                          name={agent.name}
                          realm={realm}
                          productOwned={agent.productOwned}
                          computer={computerName}
                          paused={p.paused === true}
                          leaveRef={sourceLeave}
                          hostGuard
                          alsoLost={toolsHeld ? t('leave.alsoTicks', { name: agent.name }) : undefined}
                          onHeldChange={onSourceHeld}
                          onDeleted={() => {
                            setGen((g) => g + 1);
                            if (p.onDeleted) p.onDeleted();
                            else if (controlled) setDeleted(agent.name);
                            else setOwnSel(null);
                            read.retry();
                          }}
                          onReset={read.retry}
                        />
                      </div>
                    </Stack>
                  </Disclosure>
                </SubSection>
              </AgentOverview>
            </DetailPage>
          ) : selected && gone && !failed ? (
            <p className={s.note}>{t('state.gone', { name: selected })}</p>
          ) : selected && !failed ? (
            <Skeleton variant="detail" />
          ) : null
        }
      />
      {computer && realm && canCreate && (newRequested || newAt === readKey) && (
        <NewAgent key={readKey} target={computer} realm={realm} taken={rows?.map((row) => row.name) ?? []}
          onClose={closeCreate} onRefresh={read.retry}
          onCreated={(name) => {
            if (!closeCreate()) return;
            // It exists now, whatever an earlier read said of that name.
            saidGone.current.delete(`${readKey}\u0000${name}`);
            madeRead.current = 'asked';
            setMade({ name, open: false });
            read.retry();
          }} />
      )}
    </>
  );
}
