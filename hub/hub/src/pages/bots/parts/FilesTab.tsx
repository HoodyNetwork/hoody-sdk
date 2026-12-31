// Files: "where is what my Bot made?". What the Bot and its agents shared leads, newest first; then the folders they work in, then
// what the person sent.
//
// Contract, in plain words:
//   - A file's name opens it: a picture large on this page, another file is saved to the device. Where the agent says a file's place,
//     the name opens it in Files and "Show in folder" opens its folder there with the file marked; a website or an app opens at its
//     own address. A way that needs a field the agent does not say is not drawn (made.logic.ts openWay, placeWay).
//   - A row that cannot be opened says why in place of its state: expired, deleted or gone, its computer is stopped, starting or needs
//     attention, or this account cannot open that computer (which is then never named). While the Bot's own computer does not run one
//     band says it for all, in its state's own words, and stands over an empty list too.
//   - The list holds what was shared, and says that it does. A read that fails keeps the last list and says so; an agent that keeps no
//     files for a Bot is said to be too old, never "no files".
//   - A folder's path opens it in Files; beside it the same folder in Hoody Files, the computer's own files address.
//   - Without a file the first part says what will stand here and puts one example into the message box. It sends nothing.
//   - What was sent and the folders are drawn only when there are some.
//   - More than GLANCE_MAX files get a search, a filter by task and "Show more". On a phone a row's other ways are in its menu.
//   - "By task" shows the same files as tiles under their tasks. The choice is remembered on this device, for every Bot.
import {
  AnatomySection, Band, Button, DataTable, Drawing, EmptyState, ItemList, LinkButton, MarkCell, Row, RowNote, Switch, TextButton, When, formatBinaryBytes, artFolder, createColumnHelper, openOutside,
  useContainerNarrow, useDataView, useGo, usePageLink, usePresentation, useSearchParam, useStrings, type ItemProps, type RowActionEntry, type SectionActions, type SectionState,
} from '@kit';
import { computerHref, computerSel } from '@core';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { BotView, Computer } from '../data';
import { hostOf, type FilesHere } from '../made.data';
import { canSave, folderWay, hoodyFilesWay, isOff, placeWay, reachOf, type BotFile, type BotFiles } from '../made.logic';
import { useJoinDraft } from '../sayDrafts';
import { AgentTooOld } from './AgentTooOld';
import { FileFailure, FileName, FileRow, OpenedPicture, taskHref, taskName, useFileWindow, wayOf } from './FileRow';
import { FilesByTask } from './FilesByTask';
import { FACTS_IN_CELL } from './RowFacts';
import strings from './Files.strings.en.json';
import botStrings from '../strings.en.json';
import s from './files.module.css';
import l from './link.module.css';

const col = createColumnHelper<BotFile>();
const LISTED = FACTS_IN_CELL ? { list: false as const } : {};
/** Up to this many files are seen at a glance, as a Bot's tasks are (WorkTab). */
const GLANCE_MAX = 8;
const PAGE = 20;
/** The width of the "when" column, in CSS pixels. */
const WHEN_WIDTH = 130;
/** Below this width a row's actions are all in its menu, as on the Tasks tab. */
const FOLD_BELOW = 600;
const READY: SectionState = { kind: 'ready' };

interface Props {
  bot: BotView;
  botKey: string;
  here: FilesHere;
  computers: readonly Computer[];
  /** The Bot's own computer. */
  computer: Computer | undefined;
  /** To the Messages tab, where the example stands in the box. */
  onWrite: () => void;
  onSettings?: () => void;
}

export function FilesTab({ bot, botKey, here, computers, computer, onSettings, onWrite }: Props) {
  const t = useStrings(strings);
  const b = useStrings(botStrings);
  const filesPage = usePageLink('files');
  // Tiles by task or rows: one choice for every Bot, kept on this device as every list's form is.
  const [form, setForm] = usePresentation('bot-files', 'list');
  const { files, error, retry } = here;
  const off = computer !== undefined && computer.state !== 'running' ? computer.state : null;
  const listed = files !== undefined && files.made.length + files.sent.length > 0;
  const offBand = computer && off ? (
    <Band
      size="table"
      tone={off === 'starting' ? 'neutral' : 'warn'} /* noDetails: nothing failed; the computer does not run, and its page has Start or says why */
      actions={<LinkButton size="sm" href={computerHref(computerSel(computer))} iconEnd="arrow-right" literal>{t('stop.go', { computer: computer.name })}</LinkButton>}
    >
      {t(off !== 'stopped' ? `${off}.band` : listed ? 'stop.band' : 'stop.unread', { computer: computer.name })}
    </Band>
  ) : null;
  if (here.tooOld && !off) {
    return (
      <div className={s.tab}>
        {computer ? <AgentTooOld computer={computer} words={t('old', { computer: computer.name })} needs="bot_files" onReady={retry} /> : <Band size="table">{t('oldAny')}</Band>}
      </div>
    );
  }
  if (files === undefined) {
    if (offBand) return <div className={s.tab}>{offBand}</div>;
    const state: SectionState = error ? { kind: 'failed', title: t('loadFailed'), error, onRetry: retry } : { kind: 'loading', rows: 6 };
    return <div className={s.tab}><AnatomySection id="bot-files" title={t('made.shared', { bot: bot.name })} state={state} /></div>;
  }
  const { made, sent, folders } = files;
  // While the computer does not run its band says so, over an empty list too; else a failed read keeps the list and says so.
  const state: SectionState = error && !off ? { kind: 'stale', shown: made.length, error, onRetry: retry } : READY;
  const unread = here.unread > 0 ? <Band size="table" tone="warn" /* noDetails: the read answered; some of its rows could not be understood */>{t('unread', { count: here.unread })}</Band> : null;
  const notices = offBand || unread ? <>{offBand}{unread}</> : null;
  const rest = folders.length + sent.length > 0;
  const say = here.whole ? undefined : t('made.sharedOnly', { bot: bot.name });
  const older = here.more ? t('older') : undefined;
  // A computer that does not run cannot be asked again.
  const again = off ? undefined : retry;
  const usage = bot.fileUsage && b('files.usageDiskValue', { used: formatBinaryBytes(bot.fileUsage.diskBytes), total: formatBinaryBytes(bot.fileUsage.diskMaxBytes) });
  // Without the switch there is no bar over the card: what the bar would say (the space used, who may send files) stands in the card's head.
  const headed = FACTS_IN_CELL && bot.files && onSettings && (made.length === 0 || (made.length === 1 && form !== 'cards'));
  const head = headed ? {
    actions: { secondary: [{ id: 'files-accept', label: b(bot.files!.accept_owner ? 'files.rail.on' : 'files.rail.off'), icon: 'sliders' as const, onPress: onSettings! }] as const },
    // Without a file the card's own words say what will stand here.
    description: [made.length > 0 && say, usage && `${b('files.usageDisk')}: ${usage}`].filter(Boolean).join(' · ') || undefined,
  } : undefined;
  return (
    <div className={s.tab}>
      <div className={rest && made.length > 0 ? s.parts : s.one}>
        <div className={s.lead}>
          {!head && (made.length > 1 || (bot.files && onSettings)) && (
            <Row wrap align="center" justify="between">
              {made.length > 1 && <Switch label={t('byTask')} isSelected={form === 'cards'} onChange={(on) => setForm(on ? 'cards' : 'list')} />}
              {bot.files && onSettings && (
                <Row wrap align="center" gap={2}>
                  {usage && <RowNote sign={{ pixel: 'disk' }}>{usage}</RowNote>}
                  <TextButton icon="sliders" onPress={onSettings}>
                    {b(bot.files.accept_owner ? 'files.rail.on' : 'files.rail.off')}
                  </TextButton>
                </Row>
              )}
            </Row>
          )}
          {made.length === 0 ? <FirstVisit bot={bot} botKey={botKey} whole={here.whole} state={state} notices={notices} onWrite={onWrite} head={head} />
            : form === 'cards' ? <FilesByTask bot={bot} botKey={botKey} whole={here.whole} made={made} computers={computers} own={computer} state={state} notices={notices} description={say} note={older} />
            : <Made list={here.whole ? 'made' : 'shared'} bot={bot} files={made} botKey={botKey} computers={computers} state={state} notices={notices} description={say} note={older} own={computer} onRefresh={again} {...head} />}
        </div>
        {rest && (
          <div className={s.rest}>
            {/* A box each: sections right after each other bring a larger gap of their own. */}
            {folders.length > 0 && filesPage && <div><Folders bot={bot} files={files} computers={computers} /></div>}
            {sent.length > 0 && <div><Made list="sent" bot={bot} files={sent} botKey={botKey} computers={computers} state={READY} own={computer} onRefresh={again} /></div>}
          </div>
        )}
      </div>
    </div>
  );
}

/** What a card's head says in the place of the bar over it. */
interface CardHead { actions: SectionActions; description: string | undefined }
const headOf = (head: CardHead | undefined) => (head ? { actions: head.actions, ...(head.description ? { description: head.description } : {}) } : {});

function FirstVisit({ bot, botKey, whole, state, notices, onWrite, head }: { bot: BotView; botKey: string; whole: boolean; state: SectionState; notices: ReactNode; onWrite: () => void; head: CardHead | undefined }) {
  const t = useStrings(strings);
  const join = useJoinDraft(botKey, bot.uid);
  const title = t(whole ? 'made.title' : 'made.shared', { bot: bot.name });
  // A list that could not be read whole, or not again, is no proof that there is none.
  if (notices || state.kind !== 'ready') return <AnatomySection id="bot-files" title={title} state={state} notices={notices || undefined} {...headOf(head)} />;
  return (
    <AnatomySection id="bot-files" title={title} state={state} {...(head ? headOf(head) : { headless: true })}>
      <EmptyState
        size="sm"
        icon="files"
        picture={<Drawing art={artFolder} grain={3} />}
        title={t('first.title', { bot: bot.name })}
        body={t('first.body')}
        action={<Button variant="primary" onPress={() => { join(t('first.words')); onWrite(); }}>{t('first.go')}</Button>}
        hint={t('first.hint')}
      />
    </AnatomySection>
  );
}

/** Files as a list, newest first. `list`: what the Bot made, what it shared, or what the person sent (no task and no filter). */
function Made({ list, bot, files, botKey, computers, own, state, notices, description, note, onRefresh, actions }: {
  actions?: SectionActions;
  list: 'made' | 'shared' | 'sent'; bot: BotView; files: readonly BotFile[]; botKey: string; computers: readonly Computer[]; own: Computer | undefined;
  state: SectionState; notices?: ReactNode; description?: string | undefined; note?: string | undefined; onRefresh?: (() => void) | undefined;
}) {
  const t = useStrings(strings);
  const plain = list === 'sent';
  const title = plain ? t('sent.title') : t(list === 'made' ? 'made.title' : 'made.shared', { bot: bot.name });
  const go = useGo();
  const { acts, error, dismiss, open: picture, close } = useFileWindow(botKey, plain ? 'sent' : 'made', files, computers, own);
  const nameOf = useMemo(() => new Map(computers.map((c) => [c.id, c.name])), [computers]);
  const columns = useMemo(() => [
    ...(FACTS_IN_CELL ? [col.display({
      id: 'row', header: '', meta: { table: false, list: 'primary' as const, listWraps: true },
      cell: (c) => <FileRow file={c.row.original} botKey={botKey} computers={computers} own={own} acts={acts} />,
    })] : []),
    col.accessor('name', {
      header: t('col.name'), meta: { pinned: true, size: 'fill' as const, grow: 2, ...LISTED },
      cell: (c) => <MarkCell gutter={false}><FileName file={c.row.original} computers={computers} own={own} acts={acts} marked /></MarkCell>,
    }),
    ...(plain ? [] : [col.accessor((f) => taskName(f), { id: 'task', header: t('col.task'), meta: { size: 'fill' as const, priority: 2 as const, ...LISTED } })]),
    ...(plain ? [] : [col.accessor((f) => nameOf.get(f.computerId ?? '') ?? '', { id: 'where', header: t('col.computer'), meta: { size: 'fit' as const, priority: 3 as const, ...LISTED } })]),
    col.accessor('at', { header: t('col.when'), meta: { width: `${WHEN_WIDTH}px`, priority: 2 as const, ...LISTED }, cell: (c) => <When at={c.getValue()} /> }),
  ], [t, botKey, computers, own, nameOf, plain, acts]);
  // A task of the address that no file here came from (another Bot's, an old link) filters nothing: it leaves the address, and the
  // filter is not drawn with it, as it would show the bare id.
  const [asked, ask] = useSearchParam('ftask');
  const strange = !plain && asked !== undefined && !files.some((f) => f.task?.id === asked);
  useEffect(() => { if (strange) ask(undefined, { replace: true, keepScroll: true }); }, [strange, ask]);
  const filters = useMemo(() => {
    if (plain || strange) return [];
    const tasks = new Map(files.flatMap((f) => (f.task ? [[f.task.id, taskName(f) || t('tasks.unnamed')] as const] : [])));
    return [{ id: 'task', label: t('made.byTask'), value: (f: BotFile) => f.task?.id ?? '', options: [...tasks].map(([value, label]) => ({ value, label })) }];
  }, [files, plain, strange, t]);
  const search = useMemo(() => (f: BotFile) => [f.name, taskName(f), nameOf.get(f.computerId ?? '') ?? ''], [nameOf]);
  const view = useDataView<BotFile>({ rows: files, columns, getRowId: (f) => f.id, search, filters, sort: '-at', pageSize: PAGE, more: true, param: plain ? 's' : 'f' });
  // As the Tasks tab: the bar stays once it came, so it never goes from under a hand.
  const [barHere, setBarHere] = useState(false);
  if (!barHere && (files.length > GLANCE_MAX || view.isFiltered)) setBarHere(true);
  const narrow = useContainerNarrow(FOLD_BELOW) && FACTS_IN_CELL;
  const entries = (f: BotFile): RowActionEntry[] => {
    const open = wayOf(f, computers, own);
    const place = reachOf(f.computerId, computers) === 'here' ? placeWay(hostOf(f.computerId, computers), f) : null;
    // The terminal saves no file (wayOf).
    const saves = canSave(f, own?.state === 'running') && FACTS_IN_CELL;
    const run = () => { if (open?.k === 'files') go(open.href); else if (open?.k === 'web') openOutside(open.url); else if (open?.k === 'view') acts.view(f); else acts.save(f); };
    // One button stands in the row (on a phone all are in its menu): the folder where it is known, else the download.
    const toFolder: RowActionEntry | null = place ? (narrow
      ? { id: 'place', label: t('folderShort'), icon: 'files', onAction: () => go(place) }
      : { id: 'place', label: t('folderOne', { name: f.name }), short: t('folderShort'), inline: true, onAction: () => go(place) }) : null;
    const toDevice: RowActionEntry | null = saves ? (narrow || place
      ? { id: 'save', label: t('saveShort'), icon: 'download', onAction: () => acts.save(f) }
      : { id: 'save', label: t('saveOne', { name: f.name }), short: t('saveShort'), inline: true, onAction: () => acts.save(f) }) : null;
    return [
      ...(open ? [{ id: 'open', label: t(open.k === 'copy' ? 'saveOne' : 'openOne', { name: f.name }), rowOpen: true as const, onAction: run }] : []),
      ...(toFolder ? [toFolder] : []),
      ...(!place && toDevice ? [toDevice] : []),
      ...(f.task ? [{ id: 'task', label: t('task'), icon: 'programs' as const, onAction: () => go(taskHref(botKey, f.task!.id)) }] : []),
      ...(place && toDevice ? [toDevice] : []),
    ];
  };
  return (
    <AnatomySection id={plain ? 'bot-files-sent' : 'bot-files'} title={title} state={state} flush notices={notices || error ? <>{notices}<FileFailure error={error} dismiss={dismiss} /></> : undefined} {...(description ? { description } : {})} {...(note ? { note } : {})} {...(actions ? { actions } : {})}>
      <div className={barHere ? undefined : l.rows}>
        <DataTable
          bare={!barHere}
          fill={false}
          label={title}
          // Rows at every count: a table's cells have no room for the small picture a file is known by.
          {...(FACTS_IN_CELL ? { presentation: 'list' as const } : {})}
          view={view}
          columns={columns}
          search={barHere ? t('made.search') : undefined}
          noViewMenu
          onRefresh={onRefresh}
          countLabel={(n) => t('made.count', { count: n })}
          noMatch={t('made.noMatch')}
          actions={entries}
        />
      </div>
      <OpenedPicture open={picture} close={close} />
    </AnatomySection>
  );
}

function Folders({ bot, files, computers }: { bot: BotView; files: BotFiles; computers: readonly Computer[] }) {
  const t = useStrings(strings);
  const items: ItemProps[] = files.folders.map((f) => {
    const reach = reachOf(f.computerId, computers);
    const host = hostOf(f.computerId, computers);
    const name = computers.find((c) => c.id === f.computerId)?.name;
    const inFiles = reach === 'here' ? folderWay(host, f.path) : null;
    const hoody = reach === 'here' ? hoodyFilesWay(host, f.path) : null;
    const who = f.tasks.length === 0 ? t('folders.bot', { bot: bot.name }) : f.tasks.length === 1 ? taskName({ task: f.tasks[0]! }) || t('tasks.unnamed') : t('folders.tasks', { count: f.tasks.length });
    return {
      id: `${f.computerId ?? ''}:${f.path}`,
      title: f.path,
      name: t('folders.openOne', { path: f.path }),
      mono: true,
      meta: name !== undefined ? [who, name] as const : [who] as const,
      ...(inFiles ? { href: inFiles } : {}),
      ...(isOff(reach) ? { status: { tone: 'neutral' as const, label: t(reach, { computer: name ?? '' }) } } : reach === 'away' ? { status: { tone: 'neutral' as const, label: t('away') } } : {}),
      ...(hoody ? { actions: { inline: [{ id: 'hoody', label: t('folders.hoody'), name: t('folders.hoodyOne', { path: f.path }), href: hoody, icon: 'external' as const }] as const } } : {}),
    };
  });
  return (
    <AnatomySection id="bot-files-folders" title={t('folders.title')} state={{ kind: 'ready' }}>
      <ItemList label={t('folders.title')} items={items} />
    </AnatomySection>
  );
}
