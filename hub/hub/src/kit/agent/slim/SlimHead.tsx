// SlimHead: the one head line of a chat where it is narrow (the AI panel beside a page, a phone, a Board tile, a Bot's chat), and
// the card behind its title. One line: all chats, the title with where it runs, the computer's doors, the changes, the menu.
// A press on the title opens the card: the computer with Terminal, Desktop and Files, the model with its thinking level, the
// changes, what is at work, usage and approvals. Nothing is guessed: a row is drawn only from what the host read.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx, IconButton } from '../../controls/Button';
import { ComputerLink } from '../../controls/ComputerLink';
import { computerSelOf } from '../../controls/computerSelOf';
import { Link } from '../../controls/Link';
import { latinDir } from '../../data/latinDir';
import { Icon, type IconName } from '../../icons';
import { PixelSign, type PixelSignName } from '../../PixelSign';
import { useRowFit, type RowNeed } from '../../media';
import { useWindow } from '../../overlays/useWindow';
import { useStrings } from '../../strings';
import kitStrings from '../../strings.en.json';
import { SpeedBars } from '../../widgets/SpeedBars';
import { clean, scrubSecrets } from '../code';
import { headName } from '../headName';
import type { ConvCapability, ConvModel } from '../ConvHeader';
import type { DetailsTab } from '../DetailsPanel';
import type { ConvMeta, ConvSnapshot } from '../source';
import { Lamp } from '../../chat/Lamp';
import { changesOf } from './changes';
import { plainName } from './plainName';
import strings from './slim.strings.en.json';
import s from './slim.module.css';

/** One way into the chat's computer. */
export interface SlimDoor { id: string; sign: PixelSignName; label: string; href: string;
  /** Opens it beside or instead of the talk; absent: the door is a link to its page. */
  onPress?: (() => void) | undefined }

/** What the host of a narrow chat gives its head. */
export interface SlimParts {
  /** Whose chat it is: the face of the Bot or the agent, before the title. */
  mark?: ReactNode;
  /** The chat's computer, one press each: Terminal, Desktop, Files (and the folder's page). */
  doors?: readonly SlimDoor[];
  /** The list of chats, and how many of them wait for the person. */
  onChats?: (() => void) | undefined;
  waiting?: number;
  /** At the end of the line: Open in full, Close (the panel). With it there is no button for the side panel. */
  end?: ReactNode;
  /** The host's own part of the card, after its rows (what is used of the plan's limit). */
  card?: ReactNode;
  /** Its title is still being read: without one a quiet bar stands there, not "New chat". */
  naming?: boolean | undefined;
}

export interface SlimHeadProps extends SlimParts {
  title: string | null;
  meta?: ConvMeta | undefined;
  owner?: ReactNode;
  model?: ConvModel | null | undefined;
  onModel?: (() => void) | undefined;
  snapshot?: ConvSnapshot;
  /** Opens Details on a tab. */
  onDetails?: ((tab: DetailsTab) => void) | undefined;
  /** The host's menu (rename, fork, export, close, delete ...). */
  actions?: ReactNode;
  /** What this chat can do, said only when it is less than usual. */
  capability?: ConvCapability | null | undefined;
  /** A state the meta line has no word for: its last run failed, its computer is off. It wins over the meta's. */
  state?: 'failed' | 'off' | undefined;
  /** Why it stands so, in one sentence: beside the state in the line, whole in the card. */
  stateWhy?: string | undefined;
  /** The state's own word in place of the general one ("At its limit"). */
  stateWord?: string | undefined;
  /** The computer's page: its name in the card is the link to it. */
  computerHref?: string | undefined;
  /** The model by name, where the host has no spec of it (a Bot). */
  modelName?: string | undefined;
  /** The chat is a Bot's: the lamp's tip says "Bot is working", not "Agent is working". */
  bot?: boolean | undefined;
}

const text = (x: string, max: number): string => clean(scrubSecrets(x), max).text;
/** The room the line under the title needs: its own, and what it cuts from the computer's name. */
const lineNeed: RowNeed = (el) => {
  const name = el.querySelector<HTMLElement>('[data-slim-where]');
  return el.scrollWidth + (name ? Math.max(0, name.scrollWidth - name.clientWidth) : 0);
};
const STATES = ['running', 'needs', 'paused', 'closed', 'unreachable'] as const;
const LAMPS = { running: 'working', needs: 'needs', failed: 'failed', unreachable: 'failed', paused: null, closed: null, off: null } as const;

export function SlimHead(p: SlimHeadProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useWindow('chat-card');
  const root = useRef<HTMLElement>(null);
  const id = useId();
  const { meta, doors = [] } = p;
  const k = useStrings(kitStrings);
  const naming = p.naming === true && !p.title?.trim();
  const title = p.title?.trim() ? text(p.title, 140) : naming ? k('state.loading') : t('head.untitled');
  const state = p.state ?? (meta && STATES.find((x) => x === meta.status));
  const lamp = state ? LAMPS[state] : null;
  const word = state ? p.stateWord ?? t(`state.${state}`) : '';
  const where = !meta ? '' : state && p.stateWhy ? text(p.stateWhy, 160) : text(meta.computer, 80);
  // The lamp stands beside the computer's name, so its tip says whose state it is.
  const tip = !state || !lamp ? '' : p.stateWord ?? (state === 'unreachable' ? t('tip.unreachable') : t(`${p.bot ? 'tip.bot' : 'tip.agent'}.${state as 'running' | 'needs' | 'failed'}`));
  // Without the room for both, the computer's name stays whole and the state is its lamp alone, with that tip.
  const line = useRef<HTMLSpanElement>(null);
  const lampOnly = useRowFit(line, 1, `${word}\u0001${where}`, !!lamp && where !== '' && !p.stateWhy, lineNeed) === 1 && !!lamp && !p.stateWhy;
  const model = p.model ? plainName(headName(p.model, 'Hoody AI')) : p.modelName ?? '';
  const changes = p.snapshot ? changesOf(p.snapshot) : null;
  const facts = p.snapshot?.facts;
  const close = () => { setOpen(false); root.current?.querySelector<HTMLElement>('[data-slim-title]')?.focus({ preventScroll: true }); };
  const closing = useRef(close);
  closing.current = close;
  useEffect(() => {
    const el = root.current;
    if (!open || !el) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); closing.current(); } };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [open]);
  const details = p.onDetails;
  const pick = (tab: DetailsTab) => () => { setOpen(false); details?.(tab); };
  return (
    <header ref={root} className={s.head} data-slim-head="">
      {p.onChats && (
        <span className={s.chats}>
          <IconButton icon="arrow-left" size="sm" label={p.waiting ? t('head.chatsWait', { count: p.waiting }) : t('head.chats')} onPress={p.onChats} />
          {!!p.waiting && <Lamp state="needs" className={s.mark} />}
        </span>
      )}
      <h2 className={s.titleWrap}><button type="button" className={s.title} data-slim-title="" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={t('head.card', { title })} disabled={!meta} onClick={() => setOpen(!open)}>
        {p.mark && <span className={s.face}>{p.mark}</span>}
        {naming ? <span className={s.name}><span className={s.noName} aria-hidden="true" /></span> : <span className={s.name} dir={latinDir(title)} translate="no" title={title}>{title}</span>}
        {meta && (
          <span ref={line} className={s.sub}>
            {state ? <span className={s.state} data-state={state} title={lampOnly ? tip : undefined}>{lamp && <Lamp state={lamp} />}{!lampOnly && word}</span> : <span className={s.dot} data-state={meta.computerState} aria-hidden="true" />}
            <span className={s.where} data-slim-where="" translate={state && p.stateWhy ? undefined : 'no'} title={state && p.stateWhy ? undefined : where}>{where && !(state && p.stateWhy) ? <ComputerLink plain name={where} {...computerSelOf(p.computerHref)} /> : where}</span>
            <Icon name="chevron-down" size="sm" className={s.turn} />
          </span>
        )}
      </button></h2>
      <span className={s.end}>
        {/* One way to the side panel, without a number: what waits stands in the talk itself. */}
        {!p.end && details && <IconButton icon="panel-right" label={t('head.panel')} onPress={pick(changes && changes.files > 0 ? 'edits' : 'activity')} />}
        {p.end && changes && changes.files > 0 && details && (
          <button type="button" className={s.delta} aria-label={t('head.changesOf', { n: changes.files })} onClick={pick('edits')}><Delta c={changes} /></button>
        )}
        {p.actions}
        {p.end}
      </span>
      {open && meta && (
        <>
          <button type="button" tabIndex={-1} aria-hidden="true" className={s.away} onClick={close} />
          <section id={id} className={s.card} data-slim-card="" aria-label={t('card.label')}>
            {p.stateWhy && <p className={s.why}>{text(p.stateWhy, 400)}</p>}
            <div className={s.comp}>
              <span className={s.compName}>
                <b translate="no"><ComputerLink name={text(meta.computer, 80)} {...computerSelOf(p.computerHref)} /></b>
                <span>{meta.computerState ? t(`comp.${meta.computerState}`) : text(meta.realm, 80)}</span>
              </span>
              <span className={s.stays}>{t('comp.stays')}</span>
            </div>
            {doors.length > 0 && (
              <div className={s.tiles}>
                {doors.map(({ id: at, sign, label, href, onPress }) => (onPress
                  ? <button key={at} type="button" className={s.tile} onClick={() => { setOpen(false); onPress(); }}><PixelSign name={sign} size={22} /><span>{label}</span></button>
                  : <Link key={at} href={href} variant="plain" className={s.tile}><PixelSign name={sign} size={22} /><span>{label}</span></Link>))}
              </div>
            )}
            {meta.folder && <p className={s.folder} translate="no"><Icon name="files" size="sm" /><bdi dir="ltr">{text(meta.folder, 160)}</bdi></p>}
            <ul className={s.rows}>
              {p.owner && <li className={s.ownerRow}>{p.owner}</li>}
              {model && p.onModel && (
                <Row icon="hoody-ai" label={t('card.model')} onPress={() => { setOpen(false); p.onModel?.(); }}>
                  <span translate="no">{text(model, 60)}</span>{p.model && <SpeedBars spec={p.model.spec} within />}
                </Row>
              )}
              {details && <Row icon="file-code" label={t('card.changes')} onPress={pick('edits')}>{changes && changes.files > 0 ? <><span>{t('card.files', { count: changes.files })}</span><Delta c={changes} /></> : t('card.none')}</Row>}
              {details && <Row icon="clock" label={t('card.now')} onPress={pick('activity')}>{t(facts?.children ? 'card.agents' : facts?.turn ? 'card.nowOn' : 'card.nowNone')}</Row>}
              {details && <Row icon="lock" label={t('card.rules')} onPress={pick('session')}>{t('card.rulesWhy')}</Row>}
              {details && <Row icon="database" label={t('card.use')} onPress={pick('usage')}>{t('card.useWhy')}</Row>}
            </ul>
            {p.capability && <p className={s.cap} data-capability>{p.capability.text}</p>}
            {p.card}
          </section>
        </>
      )}
    </header>
  );
}

function Row({ icon, label, onPress, children }: { icon: IconName; label: string; onPress: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className={s.row} onClick={onPress}>
        <Icon name={icon} size="sm" />
        <span className={s.rowLabel}>{label}</span>
        <span className={s.rowValue}>{children}</span>
        <Icon name="chevron-right" size="sm" className={s.rowGo} />
      </button>
    </li>
  );
}

/** Lines added and removed, in their two colours. */
export function Delta({ c, className }: { c: { added: number; removed: number }; className?: string }) {
  if (!c.added && !c.removed) return null;
  return <span className={cx(s.lines, className)}><span className={s.plus}>+{c.added}</span><span className={s.minus}>−{c.removed}</span></span>;
}
