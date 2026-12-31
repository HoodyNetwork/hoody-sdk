// The panel beside a talk, for a Bot and for an agent: one place with tabs for what is worked on. Changes, Terminal, Browser, Files, Desktop,
// the preview of a public address, and the chat's details. A tab stands only where this chat can have it (`can`, and what the page's host
// gives). A program starts at the first look at its tab and stays as it is.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hostEnv, proxyDomain, readLink } from '@core';
import { scrubSecrets as hideKeys } from '../../agent/code';
import { useLinkHost, worksAtHome, type BesideNote, type SideThing } from '../../agent/linkHost';
import { showStep } from '../../agent/showStep';
import { Button, cx, IconButton, LinkButton } from '../../controls/Button';
import { joinedTabs } from '../../controls/joined';
import { Icon } from '../../icons';
import { PaneSeparator } from '../../layouts/PaneSeparator';
import { ActionMenu } from '../../overlays/Overlays';
import { PixelSign } from '../../PixelSign';
import { useStrings } from '../../strings';
import stepStrings from '../../agent/SessionView.strings.en.json';
import { PathText } from '../run/LineRow';
import { RunList } from '../run/RunList';
import { has } from '../shape';
import { Changes } from './Changes';
import { FileLook } from './FileLook';
import { addressesOf, commandsOf, countOf, linesOf, readPagesOf, runsOf, VIEWS, type SideChat, type SideView } from './read.pure';
import { TerminalRow, useOwnTerminals, type RunningTerminal } from './more/Terminals';
import { RemarksContext, type Remark, type Remarks } from './remarks';
import type { Side } from './useSidePanel';
import { ViewTabs } from './ViewTabs';
import strings from './side.strings.en.json';
import s from './side.module.css';

export type ProgramView = 'terminal' | 'browser' | 'desktop';
/** What only a page can give: its own programs, files and doors. The panel itself imports no page. */
export interface SideHost {
  /** A program of the chat's computer in its frame. It stays drawn, hidden, once it was opened. `n`: which of its terminals. */
  program: (v: ProgramView, hidden: boolean, n?: number) => ReactNode;
  /** More than one terminal: a free number for a new one, those that run now, and the end of one with all that runs in it (rejects while it may
   *  still run). Absent: the one terminal stays the only one. */
  terminals?: {
    fresh: (taken: readonly number[]) => Promise<number | null>;
    running: (signal: AbortSignal) => Promise<readonly RunningTerminal[]>;
    end: (n: number) => Promise<void>;
  };
  /** A public address in a frame without any right. */
  page: (url: string, hidden: boolean) => ReactNode;
  /** A note the talk names, as Notes itself shows it. */
  note?: (note: BesideNote, hidden: boolean) => ReactNode;
  files: (p: { at: string; line?: number | undefined; onAt: (path: string) => void; onRemark: ((text: string) => void) | undefined; changed: ReadonlyMap<string, { added: number; removed: number }>; onChange: () => void }) => ReactNode;
  /** The way to the same thing at full size: a new tab, or the Hub's own page. `at`: the path in Files. `n`: which terminal. */
  outside: (v: ProgramView | 'files', at: string, n?: number) => ReactNode;
  /** Puts a text at the prompt of terminal `n`, as a paste: it never runs by itself. That terminal may only be starting: the page keeps the text
   *  until it can take it. Absent: it can't. */
  paste?: ((text: string, n: number) => void) | undefined;
}

export interface SidePanelProps {
  chat: SideChat;
  side: Side;
  /** Null: its computer does not answer here, and nothing of it is shown. */
  host: SideHost | null;
  /** The chat's own details, as the page draws them. */
  about?: ReactNode;
  /** The names of the person's computers, for an address of one of them. */
  computers?: readonly { readonly id: string; readonly name: string }[];
  /** Puts a remark into the message box; nothing is sent. Absent: there is no box. */
  onRemark?: ((text: string) => void) | undefined;
}

export function SidePanel({ chat, side, host, about, computers = [], onRemark }: SidePanelProps) {
  const t = useStrings(strings);
  const computer = chat.place.computer, folder = chat.place.folder ?? '';
  // Files stands with the chat's folder, or with a file opened from the talk where the folder is not known (yet).
  const views = VIEWS.filter((v) => (v === 'about' ? about !== undefined : v === 'changes' ? has(chat.can, 'changes') || chat.edits.length > 0 : v === 'preview' ? true
    : v === 'files' && side.thing ? true : host !== null && (v !== 'files' || ((folder !== '' || side.file !== '') && has(chat.can, 'files')))));
  // The kept tab may be one this chat does not have.
  const view = views.includes(side.view) ? side.view : views.includes('about') ? 'about' : views[0] ?? 'preview';
  const onView = side.pick;
  // What is written at lines, for every chat this panel stands beside.
  const [kept] = useState(() => new Map<string, Remark>());
  const stay = useRef(() => undefined as void);
  stay.current = () => onView(view);
  const remarks = useMemo<Remarks>(() => ({ chat: chat.key, kept, onOpen: () => stay.current() }), [chat.key, kept]);
  // Programs opened once stay as they are while another tab is in front.
  const [opened, setOpened] = useState<ReadonlySet<SideView>>(new Set());
  useEffect(() => { setOpened((o) => (o.has(view) ? o : new Set([...o, view]))); }, [view]);
  const named = useMemo(() => addressesOf(chat), [chat]);
  // An address opened from the talk comes first, also when the talk writes it in another form.
  const addresses = useMemo(() => (side.url && !named.includes(side.url) ? [side.url, ...named] : named), [named, side.url]);
  // A note opened from the talk stands there alone: no address is opened behind it.
  const talkHost = useLinkHost();
  const note = host?.note ? side.note : undefined;
  const url = note ? '' : side.url || addresses[0] || '';
  const pages = useMemo(() => readPagesOf(chat), [chat]);
  const ts = useStrings(stepStrings);
  const [surf, setSurf] = useState(false);
  const readBy = pages.length > 0 && !surf;
  const commands = useMemo(() => commandsOf(chat), [chat]);
  const runs = useMemo(() => runsOf(chat), [chat]);
  const own = useOwnTerminals(chat.key, commands.length > 0, view === 'terminal', host?.terminals, computer);
  const ran = commands.length > 0 && own.front === undefined;
  const [surfOpened, setSurfOpened] = useState(false);
  useEffect(() => { if (view === 'browser' && !readBy) setSurfOpened(true); }, [view, readBy]);
  const [say, setSay] = useState('');
  const nameOf = (u: string) => { const r = readable(u); return r.port ? t('preview.port', { port: r.port, computer: computers.find((c) => c.id === r.computer)?.name ?? computer }) : r.host; };
  const freshName = (v: SideView) => `${t(`tab.${v}`)}, ${t('tabs.fresh')}`;
  const edits = chat.edits;
  const sum = useMemo(() => countOf(edits), [edits]);
  // Files stands on the chat's own computer: what was changed on the one it works on, where that is another, is no change there.
  const home = worksAtHome(talkHost);
  const changed = useMemo(() => new Map(edits.filter((e) => home && !e.computer).map((e) => { const x = linesOf(e); return [e.path, { added: x.added, removed: x.removed }] as const; })), [edits, home]);
  const at = side.file || `${folder.replace(/\/+$/u, '')}/`;
  const tools = (
    <>
      {view === 'changes' && edits.length > 0 && <span className={s.sum}>{edits.length === 1 ? t('changes.sumOne') : t('changes.sum', { n: edits.length })}<span className={s.plusMinus}><b data-t="+">+{sum.added}</b><b data-t="-">−{sum.removed}</b></span></span>}
      {view === 'terminal' && (host || commands.length > 0) && (
        <TerminalRow own={own} has={host !== null} label={t('tab.terminal')} first={commands.length > 0 ? { label: <>{t('term.ran')} <i>{commands.length}</i></>, on: ran, onPick: () => own.pick(0) } : undefined} />
      )}
      {view === 'browser' && pages.length > 0 && (
        <span className={s.two} role="group" aria-label={t('tab.browser')}>
          <button type="button" aria-pressed={readBy} onClick={() => setSurf(false)}>{t('web.read')} <i>{pages.length}</i></button>
          <button type="button" aria-pressed={!readBy} onClick={() => setSurf(true)}>{t('web.yours')}</button>
        </span>
      )}
      {view === 'preview' && note && <span className={s.address} translate="no"><PixelSign name="book" size={18} /><bdi>{note.name}</bdi></span>}
      {view === 'preview' && url && (addresses.length > 1
        ? <span className={s.two} role="group" aria-label={t('preview.pick')}>{addresses.slice(0, 3).map((a) => <button key={a} type="button" aria-pressed={a === url} onClick={() => side.setUrl(a)}><bdi>{nameOf(a)}</bdi></button>)}</span>
        : <span className={s.address} translate="no"><Icon name="globe" size="sm" /><bdi>{nameOf(url)}</bdi></span>)}
      {view !== 'terminal' && <span className={s.gap} />}
      {view === 'preview' && note && addresses[0] !== undefined && <Button size="sm" variant="ghost" icon="globe" onPress={() => side.setUrl(addresses[0] as string)}>{t('tab.preview')}</Button>}
      {view === 'preview' && note && talkHost && <Button size="sm" variant="ghost" icon="external" onPress={() => talkHost.openHub(note.page)}>{t('bench.page')}</Button>}
      {view === 'preview' && url && <LinkButton href={url} size="sm" variant="ghost" iconEnd="external">{t('bench.newTab')}</LinkButton>}
      {host && view === 'terminal' && own.front !== undefined && <span className={s.out}>{host.outside(view, '', own.front)}</span>}
      {host && ((view === 'browser' && !readBy) || view === 'desktop') && host.outside(view, '')}
    </>
  );
  const bar = view === 'desktop' || view === 'browser' || view === 'terminal' || (view === 'changes' && edits.length > 0) || (view === 'preview' && (url !== '' || note !== undefined));
  return (
    <RemarksContext.Provider value={remarks}><div className={cx(joinedTabs.host, s.bench)} data-side-panel={view} data-frame={side.narrow ? undefined : chat.kind === 'agent' ? 'card' : 'surface'}>
      <div className={cx(joinedTabs.row, s.benchHead)}>
        {/* Beside the talk the head's own button with the panel's sign folds it: once is enough. */}
        {side.narrow && <IconButton size="sm" icon="arrow-left" label={t('bench.back')} onPress={side.close} />}
        <ViewTabs views={views} view={view} fresh={side.fresh} label={t('tabs.label')} word={(v) => t(`tab.${v}`)} freshName={freshName} onPick={onView} end={(rest) => {
          const news = rest.some((v) => side.fresh.has(v));
          return (
            <span className={s.benchEnd}>
              <ActionMenu size="sm" label={news ? `${t('bench.more')}, ${t('tabs.fresh')}` : t('bench.more')} items={[
                ...rest.map((v) => ({ id: v, label: side.fresh.has(v) ? freshName(v) : t(`tab.${v}`), onAction: () => onView(v) })),
                ...(rest.length > 0 ? ['-' as const] : []),
                { id: 'follow', label: t(chat.kind === 'bot' ? 'bench.followBot' : 'bench.follow'), description: t(chat.kind === 'bot' ? 'bench.followBotTip' : 'bench.followTip'), checked: side.follow, onAction: () => side.setFollow(!side.follow) },
                ...(side.narrow ? [] : [{ id: 'full', label: t('bench.full'), checked: side.full, onAction: () => side.setFull(!side.full) }]),
              ]} />
              {news && <span className={s.news} aria-hidden="true" />}
            </span>
          );
        }} />
      </div>
      {bar && <div className={s.benchBar}>{tools}</div>}
      <div className={s.benchBody} role="tabpanel" aria-label={t(`tab.${view}`)}>
        {view === 'changes' && <Changes edits={edits} more={chat.more ?? 0} folder={folder} onRemark={onRemark} onFile={(path) => { side.setFile(path); onView('files'); }} />}
        {view === 'terminal' && ran && (
          <RunList key={chat.key} groups={runs} onAgain={host?.paste && ((command) => { const n = own.tabs.at(-1)?.n ?? 1; own.open(n); host.paste?.(command, n); })} onShow={(id) => { if (side.fills) side.close(); showStep(id); }} />
        )}
        {view === 'browser' && readBy && (
          <ul className={s.entries}>
            {pages.map((p) => (
              <li key={p.url}>
                <a className={s.entry} href={p.url} target="_blank" rel="noopener noreferrer">
                  <Icon name="globe" size="sm" />
                  <span className={s.readPage}>
                    <b dir="auto">{p.why ?? p.site}</b>
                    {/* Whose site it is stands whole; the way on it gives way. */}
                    <span className={s.pageAt} dir="ltr"><i translate="no">{p.site}</i><PathText text={hideKeys(p.url).replace(/^https?:\/\/[^/?#]*/u, '')} /></span>
                  </span>
                  {p.failed && <em className={s.pageFailed}>{ts('sv.step.failed')}</em>}
                  <Icon name="external" size="sm" />
                </a>
              </li>
            ))}
          </ul>
        )}
        {host && own.drawn.map((n) => <Fragment key={n}>{host.program('terminal', view !== 'terminal' || own.front !== n, n)}</Fragment>)}
        {host && surfOpened && host.program('browser', view !== 'browser' || readBy)}
        {host && opened.has('desktop') && host.program('desktop', view !== 'desktop')}
        {view === 'files' && side.thing && <ThingLook key={side.thing.key} thing={side.thing} onRemark={onRemark} onFolder={host && folder ? () => side.setFile(`${folder.replace(/\/+$/u, '')}/`) : undefined} />}
        {view === 'files' && !side.thing && host?.files({ at, line: side.line, onAt: side.setFile, onRemark, changed, onChange: () => onView('changes') })}
        {opened.has('preview') && note && <Fragment key={`${note.computer.id}~${note.id}`}>{host?.note?.(note, view !== 'preview')}</Fragment>}
        {opened.has('preview') && url && <Fragment key={url}>{host ? host.page(url, view !== 'preview') : view === 'preview' && <div className={s.none}><p>{t('program.nowhere', { computer })}</p></div>}</Fragment>}
        {view === 'preview' && !url && !note && <div className={s.none}><Icon name="globe" size="lg" /><p>{t('preview.none')}</p><p className={s.quiet}>{t(chat.kind === 'bot' ? 'preview.noneWhyBot' : 'preview.noneWhy')}</p></div>}
        {view === 'about' && about}
      </div>
      {view === 'preview' && url && onRemark && (
        <form className={s.pageSay} onSubmit={(e) => { e.preventDefault(); if (!say.trim()) return; onRemark(`${t('preview.at', { url })}\n${say.trim()}`); setSay(''); }}>
          <input type="text" aria-label={t('preview.remark')} placeholder={t('preview.remark')} value={say} onChange={(e) => setSay(e.target.value)} />
          <Button type="submit" size="sm" variant="secondary" isDisabled={!say.trim()}>{t('remark.add')}</Button>
        </form>
      )}
    </div></RemarksContext.Provider>
  );
}
/** A file the Bot keeps in its own store: its name, its ways out, and its content. The arrow leads to the chat's folder. */
function ThingLook({ thing, onRemark, onFolder }: { thing: SideThing; onRemark: ((text: string) => void) | undefined; onFolder: (() => void) | undefined }) {
  const t = useStrings(strings);
  return (
    <>
      <div className={s.crumbs}>
        {onFolder && <IconButton size="sm" icon="arrow-up" label={t('look.folder')} onPress={onFolder} />}
        <bdi title={thing.name}>{thing.name}</bdi>
        <span className={s.gap} />
        {thing.tab && <Button size="sm" variant="ghost" iconEnd="external" onPress={thing.tab}>{t('bench.newTab')}</Button>}
        <IconButton size="sm" icon="download" label={t('look.download')} onPress={thing.download} />
      </div>
      <FileLook name={thing.name} path={thing.name} of={thing.key} read={thing.read} onRemark={onRemark} ways={(
        <>
          {thing.tab && <Button size="sm" iconEnd="external" onPress={thing.tab}>{t('bench.newTab')}</Button>}
          <Button size="sm" variant="secondary" icon="download" onPress={thing.download}>{t('look.download')}</Button>
        </>
      )} />
    </>
  );
}

/** An address in words a person knows: the port of a computer, else its own name. A computer's address holds its ids, so it is never written out. */
const readable = (u: string) => {
  const r = readLink(u, { proxy: proxyDomain(), origin: hostEnv().pageAddress?.origin ?? '' });
  return r?.family === 'port' ? { port: r.n ?? '', host: '', computer: r.computer ?? '' } : { port: '', host: r?.host ?? u, computer: '' };
};

/** The line between the talk and the panel: a drag, or the arrow keys, set the panel's width; Enter or two presses give the first width back. */
export function SideEdge({ side }: { side: Side }) {
  const t = useStrings(strings);
  return side.fills ? null : <PaneSeparator className={s.edge ?? ''} value={side.width} range={side.range} onChange={side.setWidth} dir={-1} label={t('bench.width')} />;
}
