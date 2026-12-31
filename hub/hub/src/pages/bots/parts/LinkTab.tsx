// One Bot address, the steps to share it, and the two working lists. A fresh key stays with its
// existing reveal-once owner. The path only reads the link and the saved keys' states.
import {
  AnatomySection,
  Band,
  Button,
  CardScope,
  CodeBlock,
  ConfirmDialog,
  createColumnHelper,
  DataTable,
  Drawer,
  Drawing,
  EmptyState,
  Facts,
  formatRelative,
  openOutside,
  OutcomeBanner,
  RowNote,
  SecretField,
  SegmentedControl,
  Stack,
  StateRow,
  useContainerNarrow,
  useFresh,
  useDrawerParam,
  useNow,
  useStrings,
  When,
  artKey,
  type ActionSpec,
  type IconName,
  type MenuList,
  type PixelSignName,
  type RowActionEntry,
  type Tone,
} from '@kit';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { heldAttempt, useBotAction, type BotLink, type BotView, type Change, type KeyAccessCap, type LinkKey, type LinkOffer, type MintResult } from '../data';
import { useLinkCarriesPairs } from '../peers.store';
import { DOOR_EXAMPLES, KEYS_MAX, SNIPPET_LANG, botOrigin, keyStateOf, linkAddresses, linkBand, lockNote, parseBotKey, snippets, undecidedKeys, type AddressKind } from '../logic';
import strings from '../strings.en.json';
import { TooOldLine } from './AgentTooOld';
import { HeldDangerConfirm, dialogOutcome } from './Bits';
import { KeyShare, issueKey } from './KeyShare';
import { DoorDrawer, type Door } from './LinkDoor';
import { useLinkReadyState } from './LinkReady';
import { FACTS_IN_CELL, rowFactFields } from './RowFacts';
import { cancelJob, focusAfterDialogs, type KeysCue } from './keysCue';
import { launcherSaveOrigin, saveLauncher } from './launcher';
import { AsModel } from './link/AsModel';
import { OldKeys, type KeyChange } from './link/KeyAccess';
import { LinkSetup } from './link/LinkSetup';
import { OpenApps } from './link/OpenApps';
import type { ChatAppsRead } from './link/openApps';
import { visitorsOf } from './link/visitors';
import rowWords from './TabRow.strings.en.json';
import accessWords from './link/Access.strings.en.json';
import modelWords from './link/asModel.strings.en.json';
import words from './link/Link.strings.en.json';
import l from './link.module.css';
import s from './pane.module.css';

/** What reads each address: a browser, a program's code, a tool server's client, an agent that reads a file. */
const DOOR_ICON: Readonly<Record<AddressKind, IconName>> = { chat: 'browser', openai: 'file-code', anthropic: 'file-code', mcp: 'server', skill: 'agent' };
const DOOR_SIGN: Readonly<Record<AddressKind, PixelSignName>> = { chat: 'window', openai: 'plug', anthropic: 'plug', mcp: 'server', skill: 'book' };

export interface FreshKey {
  secret: string;
  name: string;
}

interface Props {
  bot: BotView;
  /** The Bot's page key: turning its link off names the permissions it answers (read by its Other Bots section). */
  botKey?: string;
  link: BotLink | null;
  loading: boolean;
  offer: LinkOffer | undefined;
  fresh: FreshKey | null;
  onDropSecret: () => void;
  patch: Change<BotLink, { enabled?: boolean; visitors_enabled?: boolean; cors?: boolean }>;
  panic: Change<BotLink, void>;
  revokeAll: Change<{ revoked: number }, void>;
  /** The delete of the link this Bot had: held ("may have gone through") after that link is no longer read, its
   *  Check again and Dismiss stay here (the Link settings drawer that sent it closes with the link). */
  /** The links of this Bot whose delete may have gone through (data.ts useHeldLinkDeletes: the ids the held deletes
   *  recorded): each is shown with its own Check again and Stop tracking, with or without a link in place. */
  heldDeletes?: { botKey: string; uid: string; ids: readonly string[] };
  /** A change to the link sent from elsewhere on the page (its move, its delete) is on its way or may have gone through: the
   *  address line says nothing while so (LinkReady `held`; this tab's own switches and Panic count too). */
  linkHeld?: boolean;
  rotate: Change<MintResult, { keyId: string }>;
  keyChange: KeyChange;
  /** Whether this Bot's computer takes a key that can only chat (the notice about older keys waits for a yes). */
  accessCap?: KeyAccessCap;
  onOpenLinkDrawer: () => void;
  onOpenLimits: () => void;
  onOpenRepoint: () => void;
  onNewKey: () => void;
  onEditKey: (id: string) => void;
  onRotated: (secret: string, name: string) => void;
  /** A first link was just made in this view: once the keys are read and there are none, mark the keys part "here"
   *  (data-hub-here, the kit's short tint; still under reduced motion) and give New key the keyboard, then call
   *  onKeysCueSeen. Keys already there: only onKeysCueSeen. */
  keysCue?: KeysCue | null;
  onKeysCueSeen?: () => void;
  /** What is read of the Bot's chat apps, and the way to one's settings: with visitors off, the tab names each app that is still
   *  open to everyone (OpenApps). */
  chatApps?: ChatAppsRead;
  onAppSettings?: (id: string) => void;
  /** The Other Bots section (Bot-to-Bot permissions), last in the tab with or without a link: a Bot that answers other
   *  Bots gets its link when the first permission is made, so the section keeps one key across both layouts (an open drawer
   *  survives the link appearing). */
  peers?: ReactNode;
}

/** How long the keys part stays marked: the kit's "here" tint (HERE_MS, --dur-4). */
const KEYS_HERE_MS = 1200;

// Keep long identifiers readable on a phone. Optional breaks leave the copied name intact.
function keyName(name: string) {
  return name.split(/([a-z0-9]{12})(?=[a-z0-9]{3})/i).map((part, i) =>
    i % 2 ? <Fragment key={i}>{part}<wbr /></Fragment> : part,
  );
}
export { focusAfterDialogs, keysCueFor, type KeysCue } from './keysCue';

/** A link-level confirm (Panic, Revoke all, Turn off) carries the id of the link it was opened over. */
type LinkConfirm = { kind: 'panic' | 'revokeAll' | 'off'; linkId: string };
type Confirm = null | LinkConfirm | { kind: 'revoke'; key: LinkKey } | { kind: 'rotate'; key: LinkKey };

const KEY_TONE: Record<ReturnType<typeof keyStateOf>, Tone> = { active: 'ok', paused: 'neutral', expired: 'danger' };
/** Below this width a door's Copy is an icon on its name's line, and the address's Copy has no words. */
const COPY_ICON_BELOW = 600;
const col = createColumnHelper<LinkKey>();
/** A terminal's list also has the use as a model, second as in the web's choice: two addresses, so they stand in its own window. */
type Use = Door | { id: 'model'; value: '' };
const usesOf = (doors: readonly Door[]): Use[] => doors.flatMap((d): Use[] => (d.id === 'chat' ? [d, { id: 'model', value: '' }] : [d]));
const doorCol = createColumnHelper<Use>();
const NOW = () => Date.now();
/** How long a copied address row says "Copied". */
const COPIED_MS = 1200;

/**
 * A link delete whose answer never came: "may have gone through", Check again (reads; a delete is proved by no read here,
 * so it stays until the person looks) and the warned Stop tracking, for exactly that link's held delete (data.ts
 * useBotAction with its link id: never the Bot's other actions, never another link's delete).
 */
function HeldLinkDelete({ botKey, uid, linkId }: { botKey: string; uid: string; linkId: string }) {
  const del = useBotAction({ botKey, uid, linkId });
  if (del.outcome !== 'pending') return null;
  return <OutcomeBanner kind="pending" /* noDetails: shown only while the link delete's outcome is unknown (pending); no refusal or failed read reaches it, so it holds no error object */ attempt={heldAttempt(del)} onCheck={() => del.readBack()} onDismiss={del.dismiss} />;
}

/** One banner per link delete that may have gone through, each bound to the link id its hold recorded: shown with or
 *  without a link in place (a replacement link never hides the deleted link's recovery). */
export function HeldLinkDeletes({ botKey, uid, ids }: { botKey: string; uid: string; ids: readonly string[] }) {
  return (
    <>
      {ids.map((id) => (
        <HeldLinkDelete key={id} botKey={botKey} uid={uid} linkId={id} />
      ))}
    </>
  );
}

export function LinkTab(p: Props) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const m = useStrings(modelWords);
  const a = useStrings(accessWords);
  const tt = useStrings(rowWords);
  const narrow = useContainerNarrow(COPY_ICON_BELOW);
  const { link, offer, bot } = p;
  // Turning the link off also pauses the questions of the owner's other Bots it answers (the permissions that are on).
  const offPausesPeers = useLinkCarriesPairs(p.botKey, link?.id ?? null);
  const fresh = useFresh(link?.createdAt);
  const linkHeld =
    p.linkHeld === true ||
    p.patch.running ||
    p.patch.outcome === 'pending' ||
    p.panic.running ||
    p.panic.outcome === 'pending' ||
    (link !== null && (p.heldDeletes?.ids.includes(link.id) ?? false));
  const readyState = useLinkReadyState(link, p.botKey, bot.uid, linkHeld, fresh);
  const [usage, openUsage, closeUsage] = useDrawerParam('win');
  // How the person wants to use the link; a window's own address (?win=bot-address-mcp) says it too.
  const [picked, setPicked] = useState<AddressKind | 'model'>(() => (usage?.startsWith('bot-address-') ? usage.slice('bot-address-'.length) as AddressKind : 'chat'));
  // Only ids travel with the address. Keep the first matching row for the whole question,
  // including while a refresh removes it and its own change is still running.
  const [captured, capture] = useState<{ address: string; value: NonNullable<Confirm> } | null>(null);
  const confirm = captured && captured.address === usage ? captured.value : null;
  if (captured && captured.address !== usage) capture(null);
  if (!captured && link && usage?.startsWith('bot-link-')) {
    for (const kind of ['panic', 'off', 'revokeAll'] as const) {
      if (usage !== `bot-link-${kind}:${link.id}`) continue;
      if (kind === 'off' && (!link.ownerEnabled || link.status === 'frozen' || p.patch.running)) continue;
      if (kind === 'revokeAll' && (!link.keysKnown || !link.keys.length || p.revokeAll.running || p.revokeAll.outcome === 'pending')) continue;
      capture({ address: usage, value: { kind, linkId: link.id } });
    }
    if (link.keysKnown) {
      for (const kind of ['rotate', 'revoke'] as const) {
        const key = link.keys.find((k) => usage === `bot-link-${kind}:${link.id}:${k.id}`);
        if (key) capture({ address: usage, value: { kind, key } });
      }
    }
  }
  // A confirm opens on its own: an earlier answer of the change it sends (a refused pause of another key, a rotate that
  // failed) is not this one's. Only a finished answer is let go (reset never drops a running or pending one).
  const setConfirm = (c: Confirm): void => {
    if (c) {
      const hook = c.kind === 'revoke' ? p.keyChange : c.kind === 'rotate' ? p.rotate : c.kind === 'off' ? p.patch : c.kind === 'panic' ? p.panic : c.kind === 'revokeAll' ? p.revokeAll : null;
      hook?.reset();
    }
    if (c && link) openUsage(`bot-link-${c.kind}:${link.id}${'key' in c ? `:${c.key.id}` : ''}`);
    else if (!c) closeUsage();
  };
  const [copied, setCopied] = useState<AddressKind | null>(null);
  // A change sent straight from a menu (Turn link on, a key's Pause or Resume) has no dialog to say it was refused or
  // not sent: said in that part's notices, until the next such press or its close. A press held behind an unknown
  // outcome (READ_BACK_FIRST) is already said by that outcome's own banner.
  const [refused, setRefused] = useState<{ what: 'link' | 'key'; kind: 'failed' | 'not_sent'; code: string | undefined } | null>(null);
  const direct = (what: 'link' | 'key', sent: Promise<{ outcome: string; code?: string; cancelled?: boolean }> | undefined) => {
    setRefused(null);
    void Promise.resolve(sent).then((r) => {
      // A cancelled 2FA prompt is the person's own choice: nothing is said.
      const kind = r?.outcome === 'failed' ? 'failed' : r?.outcome === 'not_sent' && r.code !== 'READ_BACK_FIRST' && !r.cancelled ? 'not_sent' : null;
      if (kind) setRefused({ what, kind, code: r?.code });
    });
  };
  const keyRows = useMemo(() => link?.keys ?? [], [link]);
  // Expiry can change the steps and the list while this tab is open, without a new link read.
  const now = useNow(keyRows.some((k) => k.expiresAt && Date.parse(k.expiresAt) > NOW()));
  const keysRef = useRef<HTMLDivElement>(null);
  const [keysHere, setKeysHere] = useState(false);
  // The cue this tab took (held for the tab's life, so the mark ending never cancels the focus job).
  const [cue, setCue] = useState<KeysCue | null>(null);
  const owed = p.keysCue ?? null;
  const cueReady = owed !== null && link !== null && link.keysKnown;
  const keyCount = keyRows.length;
  // A key's Revoke or Rotate is bound to that key: once no send is running, a refresh that takes the key away (revoked
  // elsewhere, the link replaced, the keys no longer known) closes the dialog, so Confirm never sends for a key that is gone.
  const confirmKeyGone = (confirm?.kind === 'revoke' || confirm?.kind === 'rotate') &&
    (!link || usage !== `bot-link-${confirm.kind}:${link.id}:${confirm.key.id}` || !keyRows.some((k) => k.id === confirm.key.id));
  const keySending = p.keyChange.running || p.rotate.running;
  useEffect(() => {
    if (confirmKeyGone && !keySending) closeUsage();
  }, [confirmKeyGone, keySending, closeUsage]);
  // Panic, Revoke all and Turn off are bound to the link they were opened over: a link deleted and made again elsewhere
  // has another id (and the change would go to that new link), so the dialog closes once no send of its own is running
  // and Confirm sends nothing meanwhile (sameLink).
  const linkId = link?.id;
  const linkConfirm = confirm?.kind === 'panic' || confirm?.kind === 'revokeAll' || confirm?.kind === 'off' ? confirm : null;
  const sameLink = (kind: LinkConfirm['kind']) => linkConfirm?.kind === kind && linkConfirm.linkId === linkId;
  const confirmLinkGone = linkConfirm !== null && linkConfirm.linkId !== linkId;
  const linkSending = linkConfirm === null ? false : linkConfirm.kind === 'panic' ? p.panic.running : linkConfirm.kind === 'revokeAll' ? p.revokeAll.running : p.patch.running;
  useEffect(() => {
    if (confirmLinkGone && !linkSending) closeUsage();
  }, [confirmLinkGone, linkSending, closeUsage]);
  // The page passes a new callback each render: read through a ref, so a re-render never re-runs or cancels the cue.
  const cueSeen = useRef(p.onKeysCueSeen);
  useEffect(() => {
    cueSeen.current = p.onKeysCueSeen;
  });
  // The cue is spent the first time the keys are read: taken (marked, focus) only when there are none.
  useEffect(() => {
    if (!cueReady || owed === null) return;
    cueSeen.current?.();
    if (keyCount === 0) setCue(owed);
    else owed.end();
  }, [cueReady, owed, keyCount]);
  useEffect(() => {
    if (cue === null) return;
    const job = { on: true, raf: 0 };
    setKeysHere(true);
    focusAfterDialogs(() => keysRef.current?.querySelector<HTMLElement>('[data-action-id="keys-new"]'), cue, job);
    const id = setTimeout(() => setKeysHere(false), KEYS_HERE_MS);
    return () => {
      job.on = false;
      cancelJob(job);
      clearTimeout(id);
      cue.end();
    };
  }, [cue]);
  // While the link has no key, New key says why one is needed to assistive tech too (the Keys section says
  // it on screen): an ActionSpec takes no description, so it is set on the drawn button, after
  // every commit, since the head may draw it afresh.
  const needKey = link !== null && link.keysKnown && keyRows.length === 0;
  const needKeyText = t('keys.emptyBody');
  useEffect(() => {
    const el = keysRef.current?.querySelector<HTMLElement>('[data-action-id="keys-new"]');
    if (!el) return;
    if (needKey) el.setAttribute('aria-description', needKeyText);
    else el.removeAttribute('aria-description');
  });
  useEffect(() => {
    if (copied === null) return;
    const id = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(id);
  }, [copied]);

  const entries = (k: LinkKey): RowActionEntry[] => {
    const state = keyStateOf(k, NOW());
    return [
      {
        id: 'edit', label: t('key.edit'), icon: 'pen', opens: true,
        description: w('key.prefix', { prefix: k.prefix }),
        onAction: () => p.onEditKey(k.id),
      },
      state === 'paused'
        ? { id: 'resume', label: t('key.resume'), icon: 'play', onAction: () => direct('key', p.keyChange.run({ keyId: k.id, action: 'resume' })) }
        : { id: 'pause', label: t('key.pause'), icon: 'pause', isDisabled: state === 'expired', ...(state === 'expired' ? { disabledReason: t('key.expiredWhy') } : {}), onAction: () => direct('key', p.keyChange.run({ keyId: k.id, action: 'pause' })) },
      { id: 'rotate', label: t('key.rotate'), icon: 'reload', opens: true, onAction: () => setConfirm({ kind: 'rotate', key: k }) },
      '-',
      { id: 'revoke', label: t('key.revoke'), icon: 'trash', tone: 'danger', opens: true, onAction: () => setConfirm({ kind: 'revoke', key: k }) },
    ];
  };

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('keys.col.name'), meta: { pinned: true, list: 'primary', listWraps: true },
        cell: ({ row: { original: k } }) => {
          const state = keyStateOf(k, now);
          const expiry = k.expiresAt ? (
            // One run of text: as loose pieces the terminal cuts the time off.
            <When at={k.expiresAt} text={`${w(state === 'expired' ? 'key.expired' : 'key.expires')} ${formatRelative(k.expiresAt)}`} />
          ) : (
            w('key.never')
          );
          return (
            <span data-key-state={state} data-key-access={k.access} data-key-files={k.files === true ? '' : undefined}>
              <StateRow
                icon="key"
                pixel="key"
                name={keyName(k.name)}
                state={t(`keys.state.${state}`)}
                tone={KEY_TONE[state]}
                still={state !== 'active'}
                facts={[
                  k.access ? a(`can.${k.access}`) : null,
                  k.files === true ? a('files') : null,
                  k.allowlist.length ? w('key.ipCount', { count: k.allowlist.length }) : w('key.ip'),
                  expiry,
                  k.notes,
                ]}
              />
            </span>
          );
        },
      }),
    ],
    [t, w, a, now],
  );

  const doorColumns = useMemo(
    () => [
      doorCol.display({
        id: 'kind', header: t('addr.col.kind'),
        meta: { pinned: true, list: 'primary', listWraps: true },
        cell: ({ row: { original: d } }) => (
          d.id === 'model' ? <span className={l.name}>{m('name')}</span> : FACTS_IN_CELL ? (
            // The same row as a key's or a task's: icon, name, then what it is under the name.
            <StateRow
              icon={DOOR_ICON[d.id]}
              pixel={DOOR_SIGN[d.id]}
              name={<span className={l.doorHead}><span className={l.name}>{t(`addr.kind.${d.id}`)}</span><RowNote>{t(`addr.works.${d.id}`)}</RowNote></span>}
            >
              <span dir="ltr" className={l.endpoint}>{d.value}</span>
              <RowNote><bdi>{w(`use.${d.id}`)}</bdi></RowNote>
            </StateRow>
          ) : (
            <div className={l.doorRow}>
              <div className={l.doorHead}>
                <span className={l.name}>{t(`addr.kind.${d.id}`)}</span>
              </div>
            </div>
          )
        ),
      }),
      ...rowFactFields<Use>([
        { id: 'address', cell: (d) => (d.id === 'model' ? <RowNote>{m('lead')}</RowNote> : <span dir="ltr" className={l.endpoint}>{d.value}</span>) },
        // One fact, so it starts a line of its own under a long address and never stands beside half of one.
        { id: 'use', cell: (d) => d.id === 'model' ? null : <RowNote>{t(`addr.works.${d.id}`)} · <bdi>{w(`use.${d.id}`)}</bdi></RowNote> },
      ]),
    ],
    [t, w, m],
  );

  const heldDeletes = p.heldDeletes ? <HeldLinkDeletes botKey={p.heldDeletes.botKey} uid={p.heldDeletes.uid} ids={p.heldDeletes.ids} /> : null;
  if (!link) {
    const door = offer?.door;
    return (
      <Stack gap={4}>
        {heldDeletes}
        <div className={l.addrBlock}>
          <AnatomySection
            id="bot-link-glance"
            title={t('linkGlance.title')}
            flush
            notices={door && door !== 'ready' ? <Band size="table" /* noDetails: the offer names a capability of this computer */>{door === 'unsupported' ? <TooOldLine computerId={parseBotKey(p.botKey)?.computerId ?? ''}>{t('link.door.unsupported')}</TooOldLine> : t(`link.door.${door}`)}</Band> : null}
          >
            <LinkSetup
              link={null}
              offer={offer}
              loading={p.loading}
              action={
                <Button variant="primary" icon="plus" isDisabled={door !== 'ready' || p.loading} onPress={p.onOpenLinkDrawer}>
                  {t('link.give')}
                </Button>
              }
            />
          </AnatomySection>
        </div>
        <Fragment key="bot-peers">{p.peers}</Fragment>
      </Stack>
    );
  }

  const full = keyRows.length >= KEYS_MAX;
  const off = !link.ownerEnabled && link.status === 'disabled';
  const addresses = linkAddresses(link.url);
  const instructions = addresses.find((d) => usage === `bot-address-${d.id}`);
  const bandWords = linkBand(link);
  const band = bandWords ? { text: t(bandWords) } : null;
  const nameOf = (d: Door) => t(`addr.kind.${d.id}`);
  const use = {
    active: keyRows.filter((k) => keyStateOf(k, now) === 'active').length,
    fresh,
    checking: p.patch.outcome === 'pending' || p.panic.outcome === 'pending',
    checkingKeys: p.keyChange.outcome === 'pending' || p.rotate.outcome === 'pending' || p.revokeAll.outcome === 'pending',
  };
  // "Anyone with a key" holds only for a key that works from any IP, over an address that answers.
  const anyone =
    visitorsOf(link, use) === 'open' &&
    keyRows.some((k) => keyStateOf(k, now) === 'active' && k.allowlist.length === 0) &&
    readyState.kind !== 'failed' &&
    readyState.kind !== 'stalled';

  // ── Keys ──
  const newKey: ActionSpec = { id: 'keys-new', label: t('keys.new'), icon: 'plus', compact: true, opens: 'dialog', onPress: p.onNewKey, ...(full ? { disabledReason: t('keys.full', { max: KEYS_MAX }) } : {}) };
  const keysMenu: MenuList =
    link.keysKnown && keyRows.length > 0
      ? [{ id: 'revoke-all', label: t('keys.revokeAll'), icon: 'key', tone: 'danger', opens: true, isDisabled: p.revokeAll.running || p.revokeAll.outcome === 'pending', ...(p.revokeAll.running ? { disabledReason: t('model.wait') } : p.revokeAll.outcome === 'pending' ? { disabledReason: t('keys.revokeAllMaybeBody') } : {}), onAction: () => setConfirm({ kind: 'revokeAll', linkId: link.id }) }]
      : [];
  const keysNotices = (
    <>
      {!link.keysKnown && <Band size="table" /* noDetails: the agent's answer held no key list, not a rejection */>{t('keys.unknown')}</Band>}
      {!link.visitors && <Band size="table" /* noDetails: the link's own visitors setting, said in words; the keys stay saved */>{t('keys.visitorsOff')}</Band>}
      {p.accessCap === false && keyRows.some((k) => k.access === 'chat') ? <Band tone="warn" live="off" size="table" /* noDetails: the computer's agent is older; the page sent nothing that was refused */><TooOldLine computerId={parseBotKey(p.botKey)?.computerId ?? ''} needs="bot_key_access">{a('chat.agentOld')}</TooOldLine></Band> : null}
      {link.keysKnown && link.keyAccess === true ? <OldKeys
        key={link.id}
        keys={undecidedKeys(keyRows, now)}
        cap={p.accessCap}
        change={p.keyChange}
        question={usage === `bot-old-all:${link.id}` ? 'all' : usage === `bot-old-choose:${link.id}` ? 'choose' : null}
        onQuestion={(how) => openUsage(`bot-old-${how}:${link.id}`)}
        onClose={closeUsage}
      /> : null}
      {p.rotate.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('secret.unknown')} body={t('secret.unknownBody')} attempt={heldAttempt(p.rotate)} onCheck={() => p.rotate.readBack()} onDismiss={() => p.rotate.dismiss()} />}
      {refused?.what === 'key' && p.keyChange.outcome !== 'pending' && <OutcomeBanner kind={refused.kind} error={{ outcome: refused.kind, code: refused.code }} attempt={refused} onDismiss={() => setRefused(null)} />}
      {p.keyChange.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('keys.notConfirmed')} attempt={heldAttempt(p.keyChange)} onCheck={() => p.keyChange.readBack()} onDismiss={() => p.keyChange.dismiss()} />}
      {p.revokeAll.outcome === 'pending' && confirm?.kind !== 'revokeAll' && <OutcomeBanner kind="pending" title={t('keys.revokeAllMaybe')} body={t('keys.revokeAllMaybeBody')} attempt={heldAttempt(p.revokeAll)} onCheck={() => p.revokeAll.readBack()} onDismiss={() => p.revokeAll.dismiss()} />}
    </>
  );

  // ── Addresses: the link's own controls in the head ──
  const toggleOff = p.patch.running || link.status === 'frozen';
  // A frozen link's switch is off for a reason the person can act on (write to Support); else while a change runs.
  const frozenWhy = link.status === 'frozen' ? { disabledReason: t('linkGlance.frozenNext') } : p.patch.running ? { disabledReason: t('model.wait') } : {};
  const turnOn = () => direct('link', p.patch.run({ enabled: true }));
  const addrMenu: MenuList = [
    { id: 'repoint', label: t('link.repoint'), icon: 'arrow-right', opens: true, onAction: p.onOpenRepoint },
    link.ownerEnabled
      ? { id: 'turn-off', label: t('addr.turnOff'), icon: 'pause', opens: true, isDisabled: toggleOff, ...frozenWhy, onAction: () => setConfirm({ kind: 'off', linkId: link.id }) }
      : { id: 'turn-on', label: t('addr.turnOn'), icon: 'play', isDisabled: toggleOff, ...frozenWhy, onAction: turnOn },
    // Visitors only narrows or widens who may use the link besides the owner's Bots: no confirm, like Turn link on.
    // Visitors off only narrows: the API takes it on a frozen link too, so it waits only for a change already running.
    // Visitors on widens: frozen gating like Turn link on; with the link off, it says visitor keys need the link on too.
    link.visitors
      ? { id: 'visitors-off', label: t('addr.visitorsOff'), description: t('addr.visitorsOffDesc'), icon: 'eye-off', isDisabled: p.patch.running, ...(p.patch.running ? { disabledReason: t('model.wait') } : {}), onAction: () => direct('link', p.patch.run({ visitors_enabled: false })) }
      : { id: 'visitors-on', label: t('addr.visitorsOn'), description: link.ownerEnabled ? t('addr.visitorsOnDesc') : t('addr.visitorsOnDescLinkOff'), icon: 'eye', isDisabled: toggleOff, ...frozenWhy, onAction: () => direct('link', p.patch.run({ visitors_enabled: true })) },
    '-',
    { id: 'panic', label: t('panic.button'), description: t('panic.hint'), icon: 'stop', tone: 'danger', opens: true, onAction: () => setConfirm({ kind: 'panic', linkId: link.id }) },
  ];
  const limitsAction: ActionSpec = { id: 'link-limits', label: t('addr.limits'), icon: 'settings', opens: 'dialog', onPress: p.onOpenLimits };
  const linkNotices = (
    <>
      {link.propagation?.state === 'failed' && <OutcomeBanner kind="stale" title={t('link.propFailed')} />}
      {band && <Band size="table">{band.text}</Band>}
      {!link.visitors && p.chatApps && p.onAppSettings && <OpenApps apps={p.chatApps} onChange={p.onAppSettings} />}
      {refused?.what === 'link' && p.patch.outcome !== 'pending' && <OutcomeBanner kind={refused.kind} error={{ outcome: refused.kind, code: refused.code }} attempt={refused} onDismiss={() => setRefused(null)} />}
      {p.patch.outcome === 'pending' && <OutcomeBanner kind="pending" attempt={heldAttempt(p.patch)} onCheck={() => p.patch.readBack()} onDismiss={() => p.patch.dismiss()} />}
      {p.panic.outcome === 'pending' && <OutcomeBanner kind="pending" attempt={heldAttempt(p.panic)} onCheck={() => p.panic.readBack()} onDismiss={() => p.panic.dismiss()} />}
    </>
  );
  // Save as HTML sits beside Open on the chat page's row: the chat page's own file, without a key (launcher.ts; none in
  // a terminal, which cannot save a file).
  const saveFromOf = (d: Door) => (d.id === 'chat' && d.open ? launcherSaveOrigin(d.open, null) : null);
  const doorActions = (d: Use): RowActionEntry[] => {
    if (d.id === 'model') return [{ id: 'how', label: tt('howTo'), icon: 'file-code', inline: true, opens: true, onAction: () => openUsage('bot-address-model') }];
    const name = nameOf(d);
    const done = copied === d.id;
    const saveFrom = saveFromOf(d);
    return [
      { id: 'copy', label: done ? t('addr.copied') : t('addr.copyName', { kind: name }), ...(done ? {} : { short: t('addr.copy') }), icon: done ? 'check' as const : 'copy' as const, inline: true, copy: d.value, onAction: () => setCopied(d.id) },
      // Visitors off hides the pages: Open and Save as HTML say they work once visitors are on.
      ...(d.open ? [{ id: 'open', label: t(d.id === 'chat' ? 'link.any.open.chat' : 'link.any.open.skill'), ...(link.visitors ? {} : { description: t('addr.worksOnceVisitors') }), icon: 'external' as const, onAction: () => void openOutside(d.open!) }] : []),
      ...(saveFrom ? [{ id: 'save-html', label: t('link.any.save.chat'), description: link.visitors ? t('link.any.save.chatDesc') : t('addr.worksOnceVisitors'), icon: 'download' as const, onAction: () => void saveLauncher(saveFrom, null) }] : []),
      { id: 'how', label: t('addr.howName', { kind: name }), icon: 'file-code', opens: true, onAction: () => openUsage(`bot-address-${d.id}`) },
    ];
  };

  // On the web the link has one address in sight: the one for the use that is chosen, with its one step and what to paste.
  // As a model it has two, each with its own copy: then the card's own address is only shown.
  const modelUse = <AsModel url={link.url} model={link.label} botName={bot.name} onNewKey={p.onNewKey} newKeyOff={full ? t('keys.full', { max: KEYS_MAX }) : undefined} />;
  const asModel = FACTS_IN_CELL && picked === 'model' && addresses.length > 0;
  const door = FACTS_IN_CELL && !asModel ? addresses.find((d) => d.id === picked) ?? addresses[0] : undefined;
  const doorUse = (d: Door) => {
    const saveFrom = saveFromOf(d);
    // The one to paste for this use; How to use has the others too.
    const example = DOOR_EXAMPLES[d.id].at(-1);
    return (
      <div className={l.use} data-door={d.id}>
        <div className={l.useRow}>
          <div className={l.useSays}>
            <p><bdi>{w(d.id === 'chat' ? 'use.chat.web' : `use.${d.id}`)}</bdi></p>
            {/* Visitors off hides the pages: what opens or saves one works once visitors are on. */}
            {d.open && !link.visitors && <RowNote>{t('addr.worksOnceVisitors')}</RowNote>}
          </div>
          <div className={l.useDo}>
            {saveFrom && <Button size="sm" chip={false} icon="download" onPress={() => void saveLauncher(saveFrom, null)}>{t('link.any.save.chat')}</Button>}
            <Button size="sm" chip={false} icon="book" aria-label={t('addr.howName', { kind: nameOf(d) })} onPress={() => openUsage(`bot-address-${d.id}`)}>{tt('howTo')}</Button>
          </div>
        </div>
        {example && <CodeBlock label={t(`connect.kind.${example}`)} copyLabel={t('connect.copy')} code={snippets(link.url, link.label)[example]} lang={SNIPPET_LANG[example]} />}
      </div>
    );
  };
  const linkActions = narrow ? { menu: [{ id: 'link-limits', label: t('addr.limits'), icon: 'settings' as const, opens: true, onAction: p.onOpenLimits }, ...addrMenu] } : { secondary: [limitsAction] as const, menu: addrMenu };

  return (
    <Stack gap={4}>
      {heldDeletes}
      <div className={l.addrBlock}>
      <AnatomySection id="bot-link-glance" title={t('linkGlance.title')} description={anyone ? tt('anyoneWithKey') : undefined}
        {...(FACTS_IN_CELL ? { actions: linkActions } : {})}
        flush state={{ kind: 'ready' }} notices={linkNotices}>
        <LinkSetup
          link={link}
          address={door ? door.value : botOrigin(link.url)?.slice(0, -1)}
          {...(asModel ? { noCopy: true, use: modelUse } : door ? {
            use: doorUse(door),
            // Nothing answers at the address of a link that is off: Open comes with the link.
            open: door.open && link.status === 'active' ? <Button iconEnd="external" aria-label={t(door.id === 'chat' ? 'link.any.open.chat' : 'link.any.open.skill')} onPress={() => void openOutside(door.open!)}>{t('action.open')}</Button> : undefined,
          } : {})}
          {...(asModel || door ? {
            choice: <SegmentedControl<AddressKind | 'model'> fit="content" showLabel label={w('how')} info={w('hint')} items={addresses.flatMap((d) => [{ id: d.id, label: t(`addr.works.${d.id}`) }, ...(d.id === 'chat' ? [{ id: 'model' as const, label: m('name') }] : [])])} value={asModel ? 'model' : door!.id} onChange={setPicked} />,
          } : {})}
          {...use}
          wide={!narrow}
          readyState={readyState}
          action={off ? (
            <Button variant="primary" icon="play" isDisabled={toggleOff} {...frozenWhy} onPress={turnOn}>
              {t('addr.turnOn')}
            </Button>
          ) : FACTS_IN_CELL && link.ownerEnabled && link.status === 'active' && !link.visitors ? (
            // The link is on and only visitors are off: that is the step, so its button stands here too.
            <Button variant="primary" icon="eye" isDisabled={toggleOff} {...frozenWhy} onPress={() => direct('link', p.patch.run({ visitors_enabled: true }))}>
              {t('addr.visitorsOn')}
            </Button>
          ) : undefined}
        />
      </AnatomySection>
      </div>

      <div ref={keysRef} className={l.keyBlock} data-keys-block="" data-hub-here={keysHere ? '' : undefined}>
        <AnatomySection
          id="bot-link-keys"
          title={t('keys.heading')}
          description={needKey || !link.keysKnown ? undefined : full ? w('keysFullNote', { count: keyRows.length, max: KEYS_MAX }) : t('linkGlance.keysMeter', { count: keyRows.length, max: KEYS_MAX })}
          actions={{ ...(!needKey ? (off || (FACTS_IN_CELL && !link.visitors) ? { secondary: [newKey] as const } : { primary: newKey }) : {}), ...(keysMenu.length > 0 ? { menu: keysMenu } : {}) }}
          notices={FACTS_IN_CELL ? <div className={l.bands}>{keysNotices}</div> : keysNotices}
          state={{ kind: 'ready' }}
          flush
        >
          {/* The Keys body is flush (its table runs to the card's edges): the new key's block keeps an inset (kit Stack). */}
          {p.fresh && (
            <Stack padding="md">
              <div className={s.freshKey}>
                <SecretField label={t('keyForm.keyLabel')} value={p.fresh.secret} description={t('secret.note')} onWipe={p.onDropSecret} />
                <KeyShare key={issueKey(p.fresh)} secret={p.fresh.secret} url={link.url || undefined} />
                <Button size="sm" onPress={p.onDropSecret}>
                  {t('secret.done')}
                </Button>
              </div>
            </Stack>
          )}
          {link.keysKnown && (needKey ? (
            <Stack padding="md">
              <CardScope>
                <EmptyState
                  size="sm"
                  icon="key"
                  picture={<Drawing art={artKey} />}
                  title={t('keys.empty')}
                  body={t('keys.emptyBody')}
                  action={
                    <Button data-action-id="keys-new" variant="primary" icon="plus" onPress={p.onNewKey}>
                      {t('keys.new')}
                    </Button>
                  }
                />
              </CardScope>
            </Stack>
          ) : (
            <div className={l.rows}>
              <DataTable
                bare
                fill={false}
                label={t('keys.title', { count: keyRows.length })}
                presentation="list"
                data={keyRows}
                columns={columns}
                getRowId={(k) => k.id}
                noViewMenu
                sortParam={false}
                onRowAction={(k) => p.onEditKey(k.id)}
                actions={entries}
              />
            </div>
          ))}
        </AnatomySection>
      </div>

      {/* A terminal lists every address with its use; the web's first card shows the one that is chosen. */}
      {!FACTS_IN_CELL && <div className={l.addrBlock}>
        <AnatomySection
          id="bot-link-addresses"
          title={t('addr.title')}
          description={w('hint')}
          actions={{ secondary: [limitsAction], menu: addrMenu }}
          state={{ kind: 'ready' }}
          flush
        >
          <div className={l.addrMeta}>
            {/* Keep the scope of the limits beside the control that changes them. */}
            <Facts
              layout="line"
              items={[
                { label: t('linkGlance.limits'), value: t('linkGlance.limitsValue', { key: link.limits.key_rpm ?? 60, bot: link.limits.bot_rpm ?? 120 }) },
                { label: t('linkGlance.cors'), value: link.cors ? t('link.cors.on') : t('link.cors.off') },
              ]}
            />
            <RowNote>{w('limits')} {w('websites')}</RowNote>
          </div>
          {addresses.length > 0 && (
            <div className={l.rows}>
              <DataTable
                bare
                fill={false}
                label={t('addr.title')}
                presentation="list"
                data={usesOf(addresses)}
                columns={doorColumns}
                getRowId={(d) => d.id}
                noViewMenu
                sortParam={false}
                onRowAction={false}
                actions={doorActions}
              />
            </div>
          )}
        </AnatomySection>
      </div>}

      <Fragment key="bot-peers">{p.peers}</Fragment>

      <DoorDrawer open={!!instructions} door={instructions ?? null} base={link.url} botName={bot.name} label={link.label} visitorsOff={!link.visitors} onClose={closeUsage} />
      {!FACTS_IN_CELL && <Drawer sign="web" overlayId="bots-link-model-drawer" resizeKey="bots-link-model" isOpen={usage === 'bot-address-model'} onOpenChange={(o) => !o && closeUsage()} size="sm" title={m('name')}>{modelUse}</Drawer>}

      <ConfirmDialog sign="shield"
        overlayId="bots-link-panic"
        isOpen={confirm?.kind === 'panic'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('panic.confirmTitle')}
        body={t('panic.confirmBody', { name: bot.name })}
        consequences={[t('keys.revokeAllPairs')]}
        confirmLabel={t('panic.confirm')}
        tone="danger"
        busy={p.panic.running}
        outcome={dialogOutcome(p.panic)}
        onCheck={() => p.panic.readBack()}
        onConfirm={() => { if (sameLink('panic')) void p.panic.run().then((r) => r.outcome === 'done' && setConfirm(null)); }}
      />
      <HeldDangerConfirm sign="key"
        overlayId="bots-link-revoke-all"
        held={p.revokeAll.outcome === 'pending'}
        isOpen={confirm?.kind === 'revokeAll'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('keys.revokeAllTitle', { name: bot.name })}
        body={t('keys.revokeAllBody')}
        confirmText={bot.name}
        consequences={[t('keys.revokeAllUndo'), t('keys.revokeAllPairs'), t('keys.revokeAllLinkStays')]}
        confirmLabel={t('keys.revokeAllGo')}
        busy={p.revokeAll.running}
        outcome={dialogOutcome(p.revokeAll)}
        onCheck={() => p.revokeAll.readBack()}
        onConfirm={() => { if (sameLink('revokeAll')) void p.revokeAll.run().then((r) => r.outcome === 'done' && setConfirm(null)); }}
      />
      <ConfirmDialog sign="key"
        overlayId="bots-link-off"
        isOpen={confirm?.kind === 'off'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('link.offTitle')}
        body={t('link.offBody')}
        // The page itself does not know the link is off: only a chat started from it says so, and only while visitors
        // are on (with visitors off the page is hidden already).
        consequences={link.visitors ? (offPausesPeers ? [t('link.offPage'), t('link.offPeers')] : [t('link.offPage')]) : offPausesPeers ? [t('link.offPeers')] : undefined}
        confirmLabel={t('link.turnOff')}
        busy={p.patch.running}
        outcome={dialogOutcome(p.patch)}
        onCheck={() => p.patch.readBack()}
        onConfirm={() => { if (sameLink('off')) void p.patch.run({ enabled: false }).then((r) => r.outcome === 'done' && setConfirm(null)); }}
      />
      <ConfirmDialog sign="key"
        overlayId="bots-link-key-revoke"
        isOpen={confirm?.kind === 'revoke'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('key.revokeTitle')}
        body={t('key.revokeBody')}
        confirmLabel={t('key.revoke')}
        tone="danger"
        busy={p.keyChange.running}
        outcome={dialogOutcome(p.keyChange)}
        onCheck={() => p.keyChange.readBack()}
        onConfirm={() => {
          if (confirm?.kind === 'revoke' && !confirmKeyGone) void p.keyChange.run({ keyId: confirm.key.id, action: 'revoke' }).then((r) => r.outcome === 'done' && setConfirm(null));
        }}
      />
      <ConfirmDialog sign="key"
        overlayId="bots-link-key-rotate"
        isOpen={confirm?.kind === 'rotate'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t('key.rotateTitle')}
        body={t('key.rotateBody')}
        confirmLabel={t('key.rotate')}
        busy={p.rotate.running}
        outcome={lockNote(dialogOutcome(p.rotate), t('keyForm.locked'))}
        onCheck={() => p.rotate.readBack()}
        onConfirm={() => {
          if (confirm?.kind === 'rotate' && !confirmKeyGone) {
            const k = confirm.key;
            void p.rotate.run({ keyId: k.id }).then((r) => {
              if (r.outcome === 'done') {
                setConfirm(null);
                if (r.data) p.onRotated(r.data.secret, k.name);
              }
            });
          }
        }}
      />
    </Stack>
  );
}
