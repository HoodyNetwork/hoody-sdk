// The AI panel's own parts on the web: its one head line, the start of a new chat, the line that says which page the agent sees, and
// the two faces that come from the AI page (the list of chats, one chat). The terminal draws none of them (PanelParts.term.tsx).
import { lazy, Suspense, useCallback, useMemo, type ReactNode } from 'react';
import { computerSel } from '@core';
import { ActionMenu, Button, IconButton, PixelSign, Skeleton, useGo, usePageLink, usePathname, useShellData, useStrings, type ConvMeta } from '@kit';
import { ApprovalChip } from '@kit/agent/ApprovalChip';
import modeStrings from '@kit/agent/ApprovalMode.strings.en.json';
import { SlimHead, type SlimDoor } from '@kit/agent/slim/SlimHead';
import { askAbout } from '@kit/askAbout';
import { Illustration } from '@kit/illus/Illustration';
import { botHref, useMenuBots } from '@shell/menuWork';
import { programViewPath } from '../pages/board/links.pure';
import { links as computersLinks } from '../pages/computers/links';
import { links as filesLinks } from '../pages/files/hrefs';
import { useLeftOut, usePageContext, type PageContext } from './pageContext';
import { usePageSees, type PageSees } from './pageSees';
import { setPanelView, type PanelChatRef, type PanelView } from './panelView';
import strings from './panel.strings.en.json';
import s from './PanelParts.module.css';

const load = () => import('../pages/ai/parts/PanelChat');
const faces = () => ({
  PanelList: lazy(() => load().then((m) => ({ default: m.PanelList }))),
  PanelChat: lazy(() => load().then((m) => ({ default: m.PanelChat }))),
  PanelBot: lazy(() => import('../pages/ai/parts/PanelBot').then((m) => ({ default: m.PanelBot }))),
});
let now = faces();
/** A lazy part that failed to load stays failed for good: Try again (PanelGuard) asks for new ones. */
export function freshFaces(): void { now = faces(); }

const toList = () => setPanelView({ k: 'list' });
const toNew = () => setPanelView({ k: 'new', fresh: Date.now() });
const toChat = (chat: PanelChatRef) => setPanelView({ k: 'chat', chat });
const toBot = (href: string) => setPanelView({ k: 'bot', href });

/** While a chat or the list is fetched the head line stands already: back and Close work from the first moment. */
function Opening({ onClose }: { onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <>
      <SlimHead title={t('head.opening')} onChats={toList} end={<IconButton icon="x" size="sm" label={t('head.close')} onPress={onClose} />} />
      <div className={s.opening}><Skeleton variant="text" rows={5} /></div>
    </>
  );
}

/** The list of chats, or one chat, in the panel. */
export function PanelFace({ view, onClose }: { view: Exclude<PanelView, { k: 'new' }>; onClose: () => void }) {
  const go = useGo();
  const full = useCallback((href: string) => { go(href); onClose(); }, [go, onClose]);
  const { computers, realmId } = useShellData();
  const rows = useMenuBots();
  const onBots = /^\/bots(\/|$)/u.test(usePathname());
  const bots = usePageLink('bots') ? rows.map((b) => ({ ...b, href: botHref('/bots', b.key, b.realm, realmId), computerName: computers.find((c) => c.id === b.computer)?.name ?? '' })) : undefined;
  const sees = usePageSees('');
  const page = usePageContext(view.k === 'chat' ? `chat|${view.chat.sid}` : 'list', sees);
  const at = { onList: toList, onNew: toNew, onOpen: toChat, onBot: onBots ? undefined : toBot, onFull: full, onClose, ...(view.k === 'chat' && view.from ? { from: view.from } : {}), line: (fill: (text: string) => void) => <PageLine page={page} onPick={fill} />, page };
  const { PanelList, PanelChat, PanelBot } = now;
  return (
    <Suspense fallback={<Opening onClose={onClose} />}>
      {/* On the page Bots a Bot stands on the page, never a second time beside it. */}
      {view.k === 'list' || (view.k === 'bot' && onBots) ? <PanelList {...at} {...(bots ? { bots } : {})} /> : view.k === 'bot' ? <PanelBot key={view.href} {...at} href={view.href} /> : <PanelChat {...at} chat={view.chat} />}
    </Suspense>
  );
}

export interface PanelHeadProps {
  title: string;
  computer: { id: string; name: string } | null;
  realm: string;
  state: ConvMeta['computerState'];
  status: ConvMeta['status'];
  /** All chats; absent where the AI page is not served (the head then keeps the panel's own Recent, `recent`). */
  onChats?: (() => void) | undefined;
  recent?: ReactNode;
  /** The chat's own menu (fork, rename, export, close…): absent while there is no chat yet, or its files are not sent. */
  onMenu?: (() => void) | undefined;
  onNew?: (() => void) | undefined;
  newWait?: string | undefined;
  /** Open in full: null while there is nothing to open yet, absent where the AI page is not served. */
  onFull?: (() => void) | null | undefined;
  fullWhy: string;
  onClose: () => void;
  /** What the panel says of its agent, model and realm, in the card behind the title. */
  card: ReactNode;
}

/** The panel's head line before the AI page's own parts take over (a new chat, or the one just started). */
export function PanelHead(p: PanelHeadProps) {
  const t = useStrings(strings);
  const board = usePageLink('board');
  const computers = usePageLink('computers');
  const files = usePageLink('files');
  const c = p.computer;
  const sel = c ? computerSel(c) : '';
  const doors = useMemo<SlimDoor[]>(() => (!sel ? [] : [
    ...(board ? [{ id: 'terminal', sign: 'terminal' as const, label: t('door.terminal'), href: programViewPath({ handle: sel, program: 'terminal', session: 1 }) }] : []),
    ...(computers ? [{ id: 'desktop', sign: 'screen' as const, label: t('door.desktop'), href: computersLinks.desktop(sel) }] : []),
    ...(files ? [{ id: 'files', sign: 'folder' as const, label: t('door.files'), href: filesLinks.at(sel) }] : []),
  ]), [sel, board, computers, files, t]);
  return (
    <SlimHead
      title={p.title || t('head.new')}
      {...(c ? { meta: { computer: c.name, realm: p.realm, status: p.status, ...(p.state ? { computerState: p.state } : {}) } } : {})}
      doors={doors}
      onChats={p.onChats}
      card={p.card}
      end={(
        <>
          {p.recent}
          {p.onNew && <IconButton icon="pen" size="sm" label={t('head.newChat')} isDisabled={p.newWait !== undefined} description={p.newWait} onPress={p.onNew} />}
          {p.onMenu && <IconButton icon="dots" size="sm" label={t('head.menu')} onPress={p.onMenu} />}
          {p.onFull !== undefined && <IconButton icon="maximize" size="sm" label={t('head.full')} isDisabled={p.onFull === null} description={p.onFull === null ? p.fullWhy : undefined} onPress={() => p.onFull?.()} />}
          <IconButton icon="x" size="sm" label={t('head.close')} onPress={p.onClose} />
        </>
      )}
    />
  );
}

/** Before the first message: what the agent is here for, and three requests that fit the page, or the one thing open on it. */
export function PanelEmpty({ computer, sees, allowsAll, prepared = false, onPick }: { computer: string; sees: PageSees; allowsAll: boolean | null; /** The page put words into the message box: no other requests beside them. */ prepared?: boolean; onPick: (text: string) => void }) {
  const t = useStrings(strings);
  const leftOut = useLeftOut(sees);
  const about = leftOut ? undefined : sees.about;
  const { asks } = leftOut ? sees.page ?? sees : sees;
  const line = about ? t('empty.about', { computer, title: about.title }) : t(leftOut ? 'empty.plain' : 'empty.line', { computer });
  return (
    <div className={s.empty}>
      <Illustration name="agent" px={104} className={s.picture} />
      <h3 className={s.ask}>{t('empty.title')}</h3>
      <p className={s.line}>{line}{allowsAll ? ` ${t('empty.auto')}` : ''}</p>
      {!prepared && <ul className={s.asks} aria-label={t('empty.asks')}>
        {asks.map((a) => <li key={a.id}><button type="button" className={s.askRow} onClick={() => (a.run ? a.run() : onPick(a.prompt))}>{a.label}</button></li>)}
      </ul>}
    </div>
  );
}

/** What the agent may do without asking, as the AI page's own chip shows it: the switch behind it stays the panel's (Allow everything is
 *  asked first by the host, `onAll`). `shown` null: not known. */
export function PanelMode({ shown, busy, onAll, onAsk }: { shown: boolean | null; busy: boolean; onAll: () => void; onAsk: () => void }) {
  const m = useStrings(modeStrings);
  const words = m(shown === null ? 'am.state.unknown' : shown ? 'am.state.everything' : 'am.state.default');
  const wait = busy ? { isDisabled: true, disabledReason: m('am.why.wait') } : {};
  return (
    <ApprovalChip
      label={m('am.menu')}
      words={words}
      name={m('am.chip', { mode: words })}
      warn={shown === true}
      busy={busy}
      state={shown === null ? 'unknown' : shown ? 'everything' : 'default'}
      items={[{
        id: 'mode', select: 'one', current: shown === null ? null : shown ? 'everything' : 'default', label: m('am.menu'),
        items: [
          { id: 'default', label: m('am.opt.default'), description: m('am.opt.defaultDesc'), ...wait, onAction: () => { if (shown !== false) onAsk(); } },
          { id: 'everything', label: m('am.opt.everything'), description: m('am.opt.everythingDesc'), opens: shown !== true, ...wait, onAction: () => { if (shown !== true) onAll(); } },
        ],
      }]}
    />
  );
}

/** Over the message box: which page, or which one thing open on it, goes with the message, and the one press that leaves it out. A chat
 *  that is about one thing says so from its first message on; with another one open beside it, a new chat takes that one. */
export function PageLine({ page, onPick }: { page: PageContext; /** Fills one of the page's three requests into the message box (an open chat; a new one shows them itself). */ onPick?: (text: string) => void }) {
  const t = useStrings(strings);
  const { about, next, on, sees } = page;
  if (!page.shown && !about) return null;
  const ideas = onPick && !next && (page.shown ? on : sees.about) ? (
    <span className={s.ideas}><ActionMenu label={t('chip.asks')} placement="top end" items={sees.asks.map((a) => ({ id: a.id, icon: 'message' as const, label: a.label, onAction: () => (a.run ? a.run() : onPick(a.prompt)) }))} trigger={<Button variant="ghost" size="sm" icon="chevron-up">{t('chip.asksShort')}</Button>} /></span>
  ) : null;
  if (!page.shown && about) {
    return (
      <div className={s.page} data-kept="">
        <PixelSign name={sees.about ? sees.sign : 'chat'} size={16} />
        <span className={s.pageName} title={about.title}>{t('chip.kept', { title: about.title })}</span>
        {next ? <span className={s.ideas}><Button variant="ghost" size="sm" icon="pen" aria-label={t('chip.nextAbout', { title: next.title })} onPress={askAbout}>{t('chip.next')}</Button></span> : ideas}
      </div>
    );
  }
  const title = sees.about?.title;
  return (
    <div className={s.page} data-on={on ? '' : undefined}>
      <PixelSign name={sees.sign} size={16} />
      <span className={s.pageName} title={sees.context}>{on ? sees.line : title ? t('chip.offAboutWords', { title }) : t('chip.offWords')}</span>
      <IconButton icon={on ? 'x' : 'plus'} size="sm" label={title ? t(on ? 'chip.offAbout' : 'chip.backAbout', { title }) : t(on ? 'chip.off' : 'chip.back')} onPress={page.toggle} />
      {ideas}
    </div>
  );
}
