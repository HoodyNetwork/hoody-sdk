// Made: the finished things. Opening one shows it here; only there, after it was opened, can it be put in the folder.
import { Band, Button, Disclosure, Drawer, EmptyState, ErrorState, Facts, Heading, ItemList, Link, MarkdownViewer, Prose, Row, RowNote, ScrollRegion, Skeleton, Stack, StaticTable, StatusPill, TextButton, formatDateTime, scrubSecrets, useShellData, useStrings, type ItemProps, type Translate } from '@kit';
import { Drawing, artDrafts } from '@kit';
import { useEffect, useRef } from 'react';
import { links as fileLinks } from '../../files/links';
import { csvOf } from '../csv';
import { changes, refreshFeeds, refreshMade, useChange, useContent, useMade, useMap } from '../data';
import { refusedOf } from '../parse';
import { belowTitle } from '../stage';
import { MADE, botWorks, canOpen, oneStop, saidShort, waitsKey } from '../words';
import type { Feed, Made, Ready } from '../types';
import { decidedAfter, hasNewer, hasText, lyingFor, newestFor, pathIn } from '../versions';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { ChangeOutcome } from './ChangeOutcome';
import { DraftFrame } from './DraftFrame';
import { Panel } from './Panel';
import { Said } from './Said';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import { PutInTip } from './Tips';

export interface MadeSheetProps {
  feed: Feed;
  /** The id of the computer the Feed's folder is on, for the way to it in Files. */
  computer?: string | undefined;
  /** The made thing that is open; '' shows the list. */
  open: string;
  /** In the right frame of a wide page, not over it. */
  inline?: boolean | undefined;
  onOpen: (made: string) => void;
  /** What the Bot has finished, the newest first, as the agent keeps it: it stands there again after a reload. */
  ready?: readonly Ready[];
  onReady?: (ready: Ready) => void;
  /** To Settings, where the folder is chosen. */
  onSettings: () => void;
  onClose: () => void;
}

const TONE = { writing: 'info', draft: 'neutral', not_finished: 'warn', rejected: 'neutral', put_in: 'ok' } as const;

type T = Translate<typeof strings>;
const staleText = (m: Made, t: T): string => (m.madeFor ? oneStop(t('made.stale', { value: m.madeFor })) : t('made.stalePlain'));
/** "draft", "put in", or "draft, not looked at yet". */
function stateText(m: Made, t: T): string {
  const waits = waitsKey(m);
  return waits ? `${t(MADE[m.state])}, ${t(waits)}` : t(MADE[m.state]);
}
/** The one or two facts beside a title. */
function metaOf(a: string, b: string): Pick<ItemProps, 'meta'> {
  if (a && b) return { meta: [a, b] };
  return a || b ? { meta: [a || b] } : {};
}

/** The agent keeps no more of them than this in its list. */
const READY_MOST = 12;
const NOTHING: readonly Ready[] = [];
export function MadeSheet({ feed, computer, open, inline, onOpen, ready = NOTHING, onReady, onSettings, onClose }: MadeSheetProps) {
  const t = useStrings(strings);
  const list = useMade(feed.id);
  const row = (m: Made, _: number, all: readonly Made[]): ItemProps => {
    const old = hasNewer(m, all);
    return {
      id: m.id,
      title: m.title,
      // Under the title: beside it, it stood higher than the arrow in a row of two lines.
      statusBelow: true,
      status: { tone: old ? 'neutral' : TONE[m.state], label: old ? `${t(MADE[m.state])}, ${t('made.older')}` : stateText(m, t) },
      ...(old ? {} : metaOf(m.state === 'not_finished' ? m.why : m.stale ? staleText(m, t) : '', m.open.length > 0 ? t('made.stillOpen', { questions: m.open.join(', ') }) : '')),
      // The row opens it. Two versions have one title: the row's name tells them apart.
      ...(canOpen(m) ? { name: t('made.openWhat', { title: old ? `${m.title}, ${t('made.older')}` : m.title }), onOpen: () => onOpen(m.id) } : {}),
      ...(canOpen(m) && m.state === 'not_finished' && !old ? { actions: { inline: [makes(m)] as const } } : {}),
    };
  };
  const makes = (m: Made) => ({ id: `again-${m.id}`, label: t('made.again'), name: t('made.againWhat', { title: m.title }), busy: again.running, ...(feed.state === 'running' ? {} : { disabledReason: t('made.paused') }), onPress: () => void again.run({ feed: feed.id, made: m.id }) });
  const again = useChange(changes.again);
  const outcome = again.outcome ? <ChangeOutcome change={again} /> : undefined;
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  // Its own for each made thing: a refusal, a text or a list of one never stands at the next.
  if (open) return <Opened key={open} feed={feed} computer={computer} id={open} inline={inline} onBack={() => onOpen('')} onOpen={onOpen} onSettings={onSettings} onClose={onClose} />;
  const finished = ready.map((r): ItemProps => {
    const path = r.outcome.files[r.file]?.path ?? '';
    // Several files of one result have one name: then the file tells them apart, and stands first.
    const byFile = path !== '' && ready.some((x) => x !== r && x.name === r.name);
    const title = byFile ? path : r.name;
    return {
      id: `ready-${r.card}-${r.outcome.point}-${r.file}`,
      title,
      ...metaOf(byFile ? r.name : path, ''),
      ...(onReady ? { name: t('made.openWhat', { title }), onOpen: () => onReady(r) } : {}),
    };
  });
  const drafts = [...(list.data ?? [])].sort((a, b) => b.at - a.at).map(row);
  const all = finished.length + drafts.length > 0 ? <ItemList label={t('made.title')} items={[...finished, ...drafts]} /> : null;
  // What the Bot finished came with the Feed itself: it stands there, whatever becomes of the list of drafts.
  const body = list.isError && !list.data ? <>{all}<ErrorState size="sm" title={t('made.failed')} error={list.error} onRetry={() => void list.refetch()} /></>
    : all ?? (!list.data ? <Skeleton variant="list" rows={4} />
    : <EmptyState size="sm" icon="file" picture={<Drawing art={artDrafts} />} title={t(botWorks(feed) ? 'made.emptyWorks' : 'made.empty')} />);
  if (inline) return <Panel title={t('made.title')} outcome={outcome}>{body}</Panel>;
  return <Drawer sign="feed" isOpen onOpenChange={(o) => { if (!o) onClose(); }} closeFocus={focus} actions={needs} overlayId="feed-made" resizeKey="feed-made" size="md" title={t('made.title')} subtitle={finished.length > 0 ? t('made.subReady', { count: READY_MOST }) : t(botWorks(feed) ? 'made.subWorks' : 'made.sub')} outcome={outcome}>{body}</Drawer>;
}

function Opened({ feed, computer, id, inline, onBack, onOpen, onSettings, onClose }: { feed: Feed; computer: string | undefined; id: string; inline: boolean | undefined; onBack: () => void; onOpen: (made: string) => void; onSettings: () => void; onClose: () => void }) {
  const t = useStrings(strings);
  const list = useMade(feed.id);
  const places = useMap(feed.id);
  // How it stands is what the list says: that is read again with every news, its text only once.
  const row = list.data?.find((m) => m.id === id);
  const bare = row !== undefined && !hasText(row);
  const read = useContent(feed.id, id, row ? !bare : list.data !== undefined || list.isError);
  const putIn = useChange(changes.putIn);
  const takeOut = useChange(changes.takeOut);
  const again = useChange(changes.again);
  const it = bare ? undefined : read.data;
  // Opened is seen: the agent counts it down, so the list and "2 new" are read again.
  const seen = it !== undefined;
  useEffect(() => {
    if (!seen) return;
    refreshMade();
    refreshFeeds();
  }, [seen]);

  const made = bare || it ? row ?? it?.made : undefined;
  const all = list.data ?? [];
  const newer = newestFor(id, all);
  // An older version lies in the folder under the same name: it has to go out before this one can go in. A newer one stays there.
  const there = made?.state === 'draft' ? lyingFor(made, all, feed.folder) : undefined;
  const lying = there?.is === 'older' ? there.made : undefined;
  const is = { feed: feed.id, made: id };
  const reason = !made ? undefined
    : made.state === 'rejected' ? t('made.isRejected')
    : !feed.folder ? t('made.noFolder')
    : lying ? t('made.olderIn')
    : there ? t('made.newer')
    : undefined;
  const homeless = made?.state === 'draft' && !feed.folder;
  const change = [putIn, takeOut, again].find((c) => c.outcome !== null);
  // The file in the folder is not the one that was put in: it stays as it is, and both texts are shown.
  const other = change && change !== again && change.outcome === 'failed' ? refusedOf(change.error) : null;
  const clash = other?.code === 'file_exists' ? other : null;
  // The agent knows of a changed answer that this page has not read yet (it was changed on another device). It refuses Put in in the
  // same way when the draft's own text is another one now.
  const overtaken = other?.code === 'made_not_ready' && (other.stale || (change === putIn && other.state === 'draft'));
  // The same for a matter that was decided for the first time meanwhile.
  const news = other?.code === 'decided_since' ? other.since : null;
  // The folder went away, or nothing may be written there. Only for Put in: Take out goes to where the file was put, whatever Settings says.
  const folderGone = change === putIn && other?.code === 'no_folder';
  const words = clash ? t(change === takeOut ? 'made.fileChanged' : 'made.fileThere') : overtaken ? t('made.refusedStale') : news ? t('made.refusedSince') : folderGone ? t('made.folderGone') : undefined;
  const { refetch } = read;
  const behind = other?.code === 'made_not_ready' || news !== null;
  useEffect(() => {
    if (!behind) return;
    refreshMade();
    void refetch();
  }, [behind, refetch]);
  // Another thing opened meanwhile stays open.
  const here = useRef('');
  useEffect(() => {
    here.current = id;
    return () => { here.current = ''; };
  }, [id]);
  const makeAgain = () => void again.run(is).then((r) => { if (r !== null && here.current === is.made) onBack(); });
  // An answer it rests on was changed since: it is made again, never put in as it is.
  const old = made?.state === 'draft' && (made.stale || overtaken);
  // The agent names what may touch the draft. Only what is counted and listed here is agreed to by Put in.
  const since = made?.state === 'draft' && !old ? news ?? made.since : [];
  // The rest is counted here, so that nobody takes the agent's silence for "nothing new".
  const later = made && !newer ? decidedAfter(made, places.data ?? [], since) : [];
  // One calm line for all of it, what may touch the draft first. Most of it touches no draft, so it warns of nothing: a warning
  // on nearly every draft is one that nobody reads. An answer that was changed (`stale`) keeps its warning.
  const decided = [...since.map((x) => ({ label: x.question, value: x.value })), ...later.map((p) => ({ label: p.question, value: saidShort(p) }))];
  const decidedText = t('made.later', { count: decided.length });
  const put = () => void putIn.run(since.length === 0 ? is : { ...is, seen: since.flatMap((x) => x.id || []) });
  // One that is still being written cannot be opened yet.
  const next = newer && canOpen(newer) ? newer : undefined;
  const off = { isDisabled: reason !== undefined, ...(reason ? { disabledReason: reason } : {}) };
  // A paused Feed makes nothing.
  const rests = feed.state === 'running' ? {} : { isDisabled: true, disabledReason: t('made.paused') };
  const primary = !made ? undefined
    : made.state === 'put_in' ? <Button chip={false} busy={takeOut.running} onPress={() => void takeOut.run(is)}>{t('made.take')}</Button>
    : next ? <Button variant="primary" onPress={() => onOpen(next.id)}>{t('made.openNewer')}</Button>
    // Tried again by itself while it stands open: the agent refuses a second try beside that one.
    : made.state === 'writing' ? undefined
    : !newer && (old || bare) ? <Button variant="primary" busy={again.running} {...rests} onPress={makeAgain}>{t('made.again')}</Button>
    : old || bare ? undefined
    // With something decided since, making it again is what to do now; Put in stays beside it. A paused Feed makes nothing,
    // so there neither is the main one.
    : decided.length > 0 ? <Button {...(feed.state === 'running' ? { variant: 'primary' as const } : { chip: false })} busy={again.running} {...rests} onPress={makeAgain}>{t('made.again')}</Button>
    : <Button variant="primary" busy={putIn.running} {...off} onPress={put}>{t('made.put')}</Button>;
  const secondary = made?.state === 'draft' && !old && next ? <Button chip={false} busy={putIn.running} {...off} onPress={put}>{t('made.put')}</Button>
    : decided.length > 0 && !newer && !old && !bare ? <Button chip={false} busy={putIn.running} {...off} onPress={put}>{t('made.put')}</Button>
    : undefined;
  // It says why the thing cannot be put in, so it stands only beside that button.
  const why = homeless ? undefined : made?.state === 'draft' && !old ? reason : newer || bare ? undefined : reason;
  // The words ask for another name for that file, so the way to it stands beside them. Without the computer's name there is no address.
  const { computers } = useShellData();
  const name = computers.find((c) => c.id === computer)?.name ?? '';
  const lies = !clash || !made ? '' : change === takeOut ? made.putInPath : pathIn(feed.folder, made);
  const inFiles = computer && name && lies.startsWith('/') ? fileLinks.file(`${name}.${computer.slice(-4)}`, lies, computer) : '';
  const action = folderGone ? <TextButton onPress={onSettings}>{t('top.settings')}</TextButton> : inFiles ? <Link href={inFiles} underlined>{t('made.toFiles')}</Link> : undefined;
  const outcome = change ? <ChangeOutcome change={change} words={words} action={action} /> : undefined;
  const body = !made && read.isError ? <ErrorState size="sm" title={t('made.contentFailed')} error={read.error} onRetry={() => void read.refetch()} />
    : !made ? <Skeleton variant="detail" rows={6} />
    : (
      <Stack gap={3}>
        <Row gap={3} wrap align="center">
          <StatusPill>{t(MADE[made.state])}</StatusPill>
          {made.state === 'put_in' ? <span data-literal="">{t('made.isIn', { path: made.putInPath })}</span> : made.state === 'draft' && feed.folder && !reason && !old ? <Row gap={1} align="center"><span data-literal="">{t('made.goesTo', { path: pathIn(feed.folder, made) })}</span><PutInTip /></Row> : null}
        </Row>
        {made.state === 'put_in' && !old && <RowNote>{t('made.takeWhat')}</RowNote>}
        {homeless && !old && <Band size="table" actions={<TextButton onPress={onSettings}>{t('top.settings')}</TextButton>}>{t('made.noFolder')}</Band>}
        {newer && <Band size="table">{t(newer.state === 'writing' ? 'made.newerWriting' : 'made.newer')}</Band>}
        {lying && !old && <Band size="table" actions={<TextButton busy={takeOut.running} onPress={() => void takeOut.run({ feed: feed.id, made: lying.id })}>{t('made.takeOlder')}</TextButton>}>{t('made.olderIn')}</Band>}
        {made.stale && !newer && <Band size="table" tone="warn" /* noDetails: how the draft stands, no rejection */ {...(old || bare ? {} : { actions: <TextButton busy={again.running} {...rests} onPress={makeAgain}>{t('made.again')}</TextButton> })}>{staleText(made, t)}</Band>}
        {/* Put in was refused because something was decided meanwhile: the list opens by itself, once. */}
        {decided.length > 0 && (
          <Disclosure key={news ? 'news' : 'known'} title={decidedText} defaultExpanded={news !== null}>
            <Facts columns={1} label={decidedText} items={decided} />
          </Disclosure>
        )}
        {(made.open.length > 0 || made.why) && (
          <RowNote>
            {made.why && <span data-literal=""><Said>{made.why}</Said></span>}
            {made.why && made.open.length > 0 ? ' ' : null}
            {made.open.length > 0 && <span data-literal="">{t('made.stillOpen', { questions: made.open.join(', ') })}</span>}
          </RowNote>
        )}
        {clash && (
          <Stack gap={2}>
            <Heading>{t('made.inFolder')}</Heading>
            {clash.now === null ? <span>{t('made.inFolderUnread')}</span> : <Shown made={{ ...made, kind: made.kind === 'table' ? 'table' : 'text' }} content={clash.now} />}
            <Heading>{t('made.thisDraft')}</Heading>
          </Stack>
        )}
        {/* An unfinished one has no text here, only its reason. It can be made again at any time, also while the agent tries
            once more by itself: only its sentence says so, and nothing here is decided by a sentence. */}
        {it && <Shown made={made} content={it.content} />}
      </Stack>
    );
  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  if (inline) return <Panel title={made?.title ?? t('made.title')} onBack={onBack} backLabel={t('made.back')} primary={primary} secondary={secondary} reason={why} outcome={outcome}>{body}</Panel>;
  return (
    <Drawer
      sign="feed"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      closeFocus={focus}
      actions={needs}
      overlayId="feed-made-open"
      resizeKey="feed-made-open"
      size="lg"
      title={made?.title ?? t('made.title')}
      subtitle={made && made.at > 0 ? formatDateTime(made.at) : undefined}
      onBack={onBack}
      backLabel={t('made.back')}
      busy={putIn.running || takeOut.running || again.running}
      {...(primary ? { primary, ...(secondary ? { secondary } : {}), ...(why ? { reason: why } : {}) } : {})}
      cancel={t('made.close') /* It is only looked at: there is nothing to cancel. */}
      outcome={outcome}
    >
      {body}
    </Drawer>
  );
}

/** What a made thing says. `fill`: beside its question, below its own title, as high as the place it stands in. There only the
 *  words stand: its file's name, Raw, Copy and Download belong to the opened thing. */
export function Shown({ made, content, fill }: { made: Made; content: string; fill?: boolean }) {
  const t = useStrings(strings);
  if (made.kind === 'page') return <DraftFrame title={made.title} html={content} />;
  if (made.kind === 'table') {
    const { head, rows, more } = csvOf(content);
    return (
      <div className={fill ? s.fill : undefined}>
        <Stack gap={2}>
          {!fill && <Heading>{made.file}</Heading>}
          <StaticTable label={t('made.table', { title: made.title })} columns={head.map((label, i) => ({ id: String(i), label }))} rows={rows.map((cells, i) => ({ id: String(i), cells }))} />
          {more > 0 && <span>{t('made.moreRows', { count: more })}</span>}
        </Stack>
      </div>
    );
  }
  if (!fill) return <MarkdownViewer label={made.file} source={content} height="lg" />;
  return <ScrollRegion label={made.title} className={s.fill}><div dir="auto"><Prose text={scrubSecrets(belowTitle(content, made.title))} /></div></ScrollRegion>;
}
