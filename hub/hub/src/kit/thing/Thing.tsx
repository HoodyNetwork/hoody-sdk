// A named thing of the Hub (a computer, a Bot, a file ...) as a link to itself, with one small card on hover. README.md has
// the kinds and an example for each.
//   - The name is the link. A finger opens the thing, never the card.
//   - The card says what the page knows already: it never reads anything by itself. What is not known is left out.
//   - No `href` (gone, or not the person's to see): plain words, no card.
import { useId, useRef, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { BarePress } from '../controls/BarePress';
import { CountryFlag } from '../controls/CountryFlag';
import { Link } from '../controls/Link';
import { Face } from '../chat/Face';
import { Lamp, type LampState } from '../chat/Lamp';
import { ComputerLetter } from '../data/ComputerRow';
import { Icon, type IconName } from '../icons';
import { endHoverCard, HoverCard, HoverFacts, type HoverSign } from '../overlays/HoverCard';
import { PixelSign, type PixelSignName } from '../PixelSign';
import type { RealmColor } from '../data/Display';
import { RealmSign } from '../RealmSign';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import s from './Thing.module.css';

type ChatProvider = Extract<ComponentProps<typeof Face>, { kind: 'agent' }>['provider'];

export type ThingKind = 'computer' | 'bot' | 'agent' | 'file' | 'folder' | 'note' | 'email' | 'mailbox' | 'address' | 'program' | 'schedule' | 'script' | 'server' | 'realm' | 'key'
  /** A page of the Hub, or a part of one, in the menu: its `line` says what it is for. */
  | 'page';

const SIGNS: Readonly<Record<Exclude<ThingKind, 'computer' | 'bot' | 'agent' | 'realm'>, PixelSignName>> = {
  page: 'hub',
  file: 'list', folder: 'folder', note: 'book', email: 'mail', mailbox: 'mail', address: 'web', program: 'program', schedule: 'schedule', script: 'scripts', server: 'server', key: 'key',
};

/** Its state: one word, and what the lamp says. `on`, `rest` and `unsure` (no answer) have no lamp of their own: a plain dot. */
export interface ThingState { tone: LampState | 'on' | 'rest' | 'unsure'; label: string }

export interface ThingAction {
  label: string;
  /** The Hub's own sign for where it leads, as in the menu. */
  sign?: PixelSignName;
  /** Only where the menu has no sign for it. */
  icon?: IconName;
  href?: string;
  onPress?: () => void;
}

/** `say`: the value in words, where it is drawn with a sign. `sign`: before its name, as on every card (HoverCard.tsx). `href`: the page
 *  of what the value names (kit/pick usePagesOf). */
export interface ThingFact { label: string; value: ReactNode; hint?: string; say?: string; sign?: HoverSign; href?: string | undefined }

export interface ThingCardProps {
  kind: ThingKind;
  name: string;
  /** The sign its row already shows, in place of the kind's own: a page's, a script's logo. */
  face?: ReactNode;
  /** What kind it is in closer words, in place of the kit's word for the kind: "Bare metal" for a server. */
  word?: string | undefined;
  /** What it is for or where it lies, one line: a folder's path, a Bot's job. */
  line?: string | undefined;
  state?: ThingState | undefined;
  /** A computer's colour, or a realm's. */
  colour?: string | null | undefined;
  /** Whose AI an agent is. */
  provider?: ChatProvider | undefined;
  /** The two that help most. More are not drawn; null: not known. `hint`: the exact form of the value, under the pointer only. */
  facts?: readonly (ThingFact | null | false | undefined)[] | undefined;
  /** Two more under them, where a thing is not told without: until when a domain is paid, and whether it renews. */
  also?: readonly (ThingFact | null | false | undefined)[] | undefined;
  /** At most two, the first is what one most often wants there. */
  actions?: readonly ThingAction[] | undefined;
  /** Its places in the Hub, at most four, each one press away: a sign with its name below. They stand in place of `actions`. */
  places?: readonly ThingAction[] | undefined;
  /** Before `line`: the flag of the country it is in. */
  flag?: string | undefined;
  /** What two facts can't say, between them and the places: how full a server is, the one button for its trouble. Two lines at most.
   *  The same must stand on the thing's own page. */
  extra?: ReactNode;
  /** What `extra` says, in words: the card is for the eyes, this is read with the link. */
  says?: string | undefined;
  /** Opens its menu of actions at this element (kit/quick). The menu names its thing by id, never "the current one". */
  onMenu?: ((at: Element) => void) | undefined;
}

const PLACES = 4;

const faceState = (state: ThingState | undefined) => (state && state.tone !== 'on' && state.tone !== 'rest' && state.tone !== 'unsure' ? state.tone : 'rest');

/** The sign or the face of a thing, 20 px beside its name, 32 on its card. */
export function ThingSign({ kind, name, state, colour, provider, size = 20 }: Pick<ThingCardProps, 'kind' | 'name' | 'state' | 'colour' | 'provider'> & { size?: 20 | 32 }) {
  if (kind === 'bot') return <Face kind="bot" name={name} size={size} state={faceState(state)} off={state?.tone === 'rest'} />;
  if (kind === 'agent') return <Face kind="agent" provider={provider ?? 'other'} size={size} state={faceState(state)} />;
  if (kind === 'computer') return <ComputerLetter name={name} color={colour} {...(size === 32 ? { size: 'lg' as const } : {})} />;
  if (kind === 'realm') return <RealmSign color={(colour ?? undefined) as RealmColor | undefined} size={size} />;
  return <PixelSign name={SIGNS[kind]} size={size === 32 ? 32 : 16} />;
}

/** Facts as every hover card lists them. */
export function ThingFacts({ facts }: { facts: readonly ThingFact[] }) {
  return facts.length ? <div className={s.facts}><HoverFacts facts={facts} /></div> : null;
}

/** The card itself: sign, name, kind and state; two facts; its places, or two actions. */
export function ThingCard({ kind, name, face, word, line, flag, state, colour, provider, facts = [], also = [], actions = [], places = [], extra, onMenu, onDone }: Omit<ThingCardProps, 'onMenu'> & { onMenu?: (() => void) | undefined; onDone?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const known = [facts, also].flatMap((some) => some.filter((f): f is ThingFact => !!f).slice(0, 2));
  return (
    <div className={s.card}>
      <div className={s.head}>
        <span className={s.sign}>{face ?? <ThingSign kind={kind} name={name} colour={colour} provider={provider} size={32} />}</span>
        <div className={s.who}>
          <p className={s.name}><bdi>{name}</bdi></p>
          {/* A page is no kind of thing: its name and what it is for say all. */}
          {(kind !== 'page' || word || state) && <p className={s.kind}>
            {word ?? (kind === 'page' ? null : t(kind))}
            {state && (
              <span className={s.state}>
                {state.tone === 'on' || state.tone === 'rest' || state.tone === 'unsure' ?<span className={s.dot} data-tone={state.tone} /> : <Lamp state={state.tone} />}
                {state.label}
              </span>
            )}
          </p>}
        </div>
        {/* The card is for the pointer (HoverCard): by key the menu opens from the name itself. */}
        {onMenu && <BarePress excludeFromTabOrder className={s.menu} aria-label={t('menu', { name })} onPress={onMenu}><Icon name="dots" size="sm" /></BarePress>}
      </div>
      {line && <p className={s.line} dir="auto">{flag ? <CountryFlag code={flag}>{line}</CountryFlag> : line}</p>}
      <ThingFacts facts={known} />
      {extra}
      {places.length > 0 && (
        <div className={s.places}>
          {places.slice(0, PLACES).map((p) => {
            const inside = <>{p.sign ? <PixelSign name={p.sign} size={20} /> : p.icon ? <Icon name={p.icon} /> : null}<span>{p.label}</span></>;
            return p.href
              ? <Link key={p.label} variant="plain" href={p.href} className={s.place!} excludeFromTabOrder onPress={() => onDone?.()}>{inside}</Link>
              : <AriaButton key={p.label} excludeFromTabOrder className={s.place} onPress={() => { onDone?.(); p.onPress?.(); }}>{inside}</AriaButton>;
          })}
        </div>
      )}
      {actions.length > 0 && !places.length && (
        <div className={s.acts}>
          {/* The card is for the pointer (HoverCard): the same actions stand on the thing's own page for the keyboard. */}
          {actions.slice(0, 2).map((a) => (a.href
            ? <Link key={a.label} variant="plain" href={a.href} className={s.act!} excludeFromTabOrder onPress={() => onDone?.()}>{a.sign ? <PixelSign name={a.sign} size={16} /> : a.icon ? <Icon name={a.icon} size="sm" /> : null}{a.label}</Link>
            : <AriaButton key={a.label} excludeFromTabOrder className={s.act} onPress={() => { onDone?.(); a.onPress?.(); }}>{a.sign ? <PixelSign name={a.sign} size={16} /> : a.icon ? <Icon name={a.icon} size="sm" /> : null}{a.label}</AriaButton>))}
        </div>
      )}
    </div>
  );
}

export interface ThingLinkProps extends ThingCardProps {
  /** Where the thing is. Left out: it is gone or not the person's to see, and the name is plain words. */
  href?: string | undefined;
  /** Other words than the name ("its log"). */
  children?: string | undefined;
  /** Its sign before the name. Off where the row shows it already. */
  sign?: boolean;
  /** In a sentence: a line under the name at rest. */
  inText?: boolean;
  /** Three dots after the name that open its menu (`onMenu`), seen on hover and focus. */
  dots?: boolean;
}

/** The three dots of a thing. They keep their room and are seen while the pointer or the focus is on the name before them, or in the
 *  row, list item or `data-thing-row` they stand in; without a pointer that hovers, always. */
export function ThingDots({ name, onMenu }: { name: string; onMenu: (at: Element) => void }) {
  const t = useStrings(strings);
  return <BarePress className={s.dots} aria-label={t('menu', { name })} aria-haspopup="menu" data-thing-dots="" onPress={(e) => onMenu(e.target)}><Icon name="dots" size="sm" /></BarePress>;
}

export interface ThingHoverProps {
  thing: ThingCardProps;
  /** The three dots after the name. Off in a sentence and in a row that has its own "...": the card has them too. */
  dots?: boolean | undefined;
  /** The name is a part of a link or a button that opens something else (the mailbox in the row of an email): the card comes with
   *  that one's keyboard focus, and it is described by the whole name too. */
  within?: boolean | undefined;
  /** The card stands under the name first: what belongs to the thing stands beside it. */
  under?: boolean | undefined;
  /** One link: the thing's name. With `within`, the name alone. */
  children: ReactNode;
}

/** What stands around every link that names a thing. The name at rest shows its card; the dots and "." on the name open its
 *  menu, and then the card goes. A right click opens it beside the name only: on the link the browser's own menu stays. The dots keep their room, so nothing moves when they come. */
export function ThingHover({ thing, dots = false, within = false, under = false, children }: ThingHoverProps) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const { onMenu, ...facts } = thing;
  // The card is for the eyes; its state, its line (a computer's place) and its plain facts are read with the link.
  const spoken = [within && thing.name, thing.state?.label, thing.word, thing.line, ...[...(thing.facts ?? []), ...(thing.also ?? [])].map((f) => { const said = f && (f.say ?? f.value); return f && typeof said === 'string' ? `${f.label}: ${said}` : ''; }), thing.says].filter(Boolean).join('. ');
  // A card that would only repeat the name does not open.
  const more = !!(thing.state || thing.line || thing.facts?.some(Boolean) || thing.also?.some(Boolean) || thing.actions?.length || thing.places?.length || thing.extra);
  const name = () => box.current?.querySelector('a');
  const open = () => { const at = name(); if (at) { endHoverCard(); onMenu?.(at); } };
  const onContextMenu = (e: MouseEvent) => {
    // On a link the browser's own menu stays: a new tab, copy the address. In the card (a portal: its presses come by here too) as well.
    if (!onMenu || !box.current?.contains(e.target as Node) || (e.target as Element).closest('a[href]')) return;
    e.preventDefault();
    e.stopPropagation();
    open();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!onMenu || e.key !== '.' || e.ctrlKey || e.metaKey || e.altKey || e.target !== name()) return;
    e.preventDefault();
    e.stopPropagation();
    open();
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the link inside has the focus; this only hears its keys
    <span ref={box} data-thing-hold="" className={dots && onMenu ? s.withDots : s.hold} onContextMenu={onContextMenu} onKeyDown={onKeyDown}>
      <HoverCard over within={within} under={under} card={more ? (end) => <ThingCard {...facts} {...(onMenu ? { onMenu: () => { end(); open(); } } : {})} onDone={end} /> : null} {...(spoken ? { describedBy: id } : {})}>
        {children}
      </HoverCard>
      {dots && onMenu && <ThingDots name={thing.name} onMenu={onMenu} />}
      {spoken && <span id={id} hidden>{spoken}</span>}
    </span>
  );
}

/** The link of ThingLink.tsx, with the facts it is given. */
export function NameLink({ href, children, sign = true, inText = false, dots = false, ...thing }: ThingLinkProps) {
  const words = (
    <>
      {sign && <span className={s.mark}><ThingSign kind={thing.kind} name={thing.name} state={thing.state} colour={thing.colour} provider={thing.provider} /></span>}
      <bdi className={s.word}>{children ?? thing.name}</bdi>
    </>
  );
  if (!href) return <span className={s.thing}>{words}</span>;
  return (
    <ThingHover thing={thing} dots={dots && !inText}>
      <Link variant="plain" href={href} className={inText ? `${s.thing} ${s.inText}` : s.thing!}>{words}</Link>
    </ThingHover>
  );
}
