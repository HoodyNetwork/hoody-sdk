// The shared look of a Hoody page in the terminal: the same words, states and presses as parts.tsx, without its drawings.
//   LookPage   its parts under each other, a blank row between them where the terminal has the rows (the shell scrolls it)
//   Areas      always under each other: a card keeps the whole width, so nothing in it is cut
//   PageLead   the kit's terminal page head, a page's own way back over it; the views stand right under it
//   Area       the kit's card frame, the title in its border; Surface the same frame without a title
//   ThingRow   mark, name, state, place and number on one line that wraps, its buttons after them, its second line below
// A `hint` is hover only and is left out, as is a scene. The places and the way back of a phone's head belong to the shell.
import { Children, Fragment, isValidElement, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Box, registerList, Text } from '@term/prim';
import { CardFrame, focusInk, isPressKey, Measure, mergeRefs, TableHome, useFocusable, useFocusControl, useKeys, useSem, type BoxRenderable, type Colour } from '@term/kit';
import { useTermAnchorId } from '../../term/jsx/dom';
import type { NodeLike } from '../../term/jsx/element';
import { CountryFlag } from '../controls/CountryFlag';
import { Link, TextButton } from '../controls/Link';
import { ComputerMark } from '../data/ComputerMark';
import { HeadingLevel, useHeadingLevel } from '../layouts/anatomy/Heading';
import { PageHeader } from '../layouts/PageHeader';
import { SHORT_ROWS } from '../layouts/termBreaks';
import { Inline, useTermSize } from '../layouts/termParts';
import { InfoTip, plainText } from '../overlays/InfoTip';
import overlayWords from '../overlays/strings.en.json';
import { PixelSign } from '../PixelSign';
import { EmptyState } from '../states/States';
import { useStrings } from '../strings';
import type * as Web from './parts';
import { WayBackContext, type WayBack } from './places';

export type { PageLeadProps, AreaProps, ReadingProps, ThingMark, ThingOpens, ThingState, ThingRowProps, ThingTile } from './parts';

const none = (x: ReactNode): boolean => x === undefined || x === null || x === false || x === '';
/** Rows between stacked parts: none on a short terminal. */
const useGapRows = (): number => (useTermSize().height >= SHORT_ROWS ? 1 : 0);

/** Terminal LookPage — stack the parts of a page. */
export const LookPage: typeof Web.LookPage = ({ children }) => <Box dir="column" gap={useGapRows()} shrink={0} padX={1}>{children}</Box>;

/** Terminal Areas — stack the areas a wide web page sets side by side. */
export const Areas: typeof Web.Areas = ({ children }) => <Box dir="column" gap={useGapRows()} shrink={0}>{children}</Box>;

/** A terminal has the one head, at every width. */
export const usePhoneHead: typeof Web.usePhoneHead = () => false;

/** Terminal PageLead — name the page, say what it is for and offer its actions. */
export const PageLead: typeof Web.PageLead = ({ title, why, action, more, tabs, mark, children }) => {
  const field = !none(children);
  const way = useContext(WayBackContext);
  return (
    <Box dir="column" shrink={0}>
      {way && <WayLine way={way} />}
      <PageHeader title={title} leading={mark} subtitle={why} tabsFollow={field || !none(tabs)}
        actions={none(more) && (field || none(action)) ? undefined : <>{more}{!field && action}</>} />
      {field && <Box dir="row" wrap gapX={2} shrink={0}><Box dir="column" grow={1} minWidth={0}>{children}</Box>{action}</Box>}
      {tabs}
    </Box>
  );
};

/** A page's own way back over its head (an opened entry has the screen to itself): "‹ Entries  Esc", as a list's page draws it
 *  (ListDetailPage.term BackLine): it takes the focus when the entry opens. In a text field the first Esc only leaves the field. */
function WayLine({ way }: { way: WayBack }) {
  const t = useStrings(overlayWords);
  const fields = useFocusControl();
  const f = useFocusable({ auto: 'explicit', onKey: (k) => { if (!isPressKey(k)) return false; way.back(); return true; } });
  useKeys((k) => {
    if (k.name !== 'escape') return false;
    if (!fields.leaveField()) way.back();
    return true;
  });
  const sem = useSem({ role: 'button', name: t('back', { title: way.name }) }, { role: 'button', focus: f });
  const root = useRef<unknown>(null);
  const ref = useMemo(() => mergeRefs(f.ref, sem, root), [f.ref, sem]);
  // So the `?` sheet lists Esc while this stands there.
  useEffect(() => registerList({ node: () => root.current, keys: () => ({ close: true }) }), []);
  return (
    <Box dir="row" boxRef={ref} shrink={0} onPress={() => { f.focus(); way.back(); }}>
      <Text colour="muted" {...focusInk(f.focused)}>‹ {way.name}</Text>
      <Text colour="faint">  Esc</Text>
    </Box>
  );
}

/** The way back is the shell's in a terminal (its bar, and Esc); a page's own stands over its head (PageLead). */
export const BackArrow: typeof Web.BackArrow = () => null;

/** A card that a #hash and the page's own jumps can find by its id. */
function Card({ id, name, title, end, flush, children }: { id?: string; name?: string; title?: ReactNode; end?: ReactNode; flush?: boolean; children?: ReactNode }) {
  const box = useRef<BoxRenderable | null>(null);
  useTermAnchorId(id, () => box.current as unknown as NodeLike | null);
  return (
    <CardFrame title={title} end={end} padX={flush ? 0 : 1} boxRef={box} raw={id ? { id } : undefined} sem={{ role: 'region', ...(name ? { name } : {}) }}>
      {children}
    </CardFrame>
  );
}

/** Terminal Surface — a card for a thing that brings its own head. */
export const Surface: typeof Web.Surface = ({ label, id, children }) => <Card id={id} name={label}>{children}</Card>;

/** Whether a foot is only controls side by side: they are told apart by a space, which words with a link in them have already. */
const controlsOnly = (foot: ReactNode): boolean => {
  const parts = Children.toArray(isValidElement<{ children?: ReactNode }>(foot) && foot.type === Fragment ? foot.props.children : foot);
  return parts.length > 1 && parts.every((x) => isValidElement(x));
};

/** Terminal Area — group content under a title, with its count and actions. */
export const Area: typeof Web.Area = ({ title, name, sign, count, note, action, tools, foot, flush, mainList, id, children }) => {
  const said = name ?? (typeof title === 'string' ? title : undefined);
  const level = Math.min(6, useHeadingLevel() + 1);
  const pad = flush ? 1 : 0;
  return (
    <Card id={id} {...(said ? { name: said } : {})} flush={flush}
      title={(
        <>
          {sign && <PixelSign name={sign} />}
          {typeof title === 'string' ? <Text bold colour="ink" truncate sem={{ role: 'heading', level, name: title }}>{title}</Text>
            : <Box dir="row" shrink={1} sem={{ role: 'heading', level, ...(said ? { name: said } : {}) }}><Inline colour="ink">{title}</Inline></Box>}
          {!none(count) && <Inline>{count}</Inline>}
        </>
      )}
      end={none(tools) && none(action) ? undefined : <Box dir="row" gap={2} shrink={0}>{tools}{action}</Box>}>
      {!none(note) && <Box dir="column" padX={pad}><Measure><Inline>{note}</Inline></Measure></Box>}
      <HeadingLevel>{mainList ? <TableHome>{children}</TableHome> : children}</HeadingLevel>
      {!none(foot) && <Box dir="column" padX={pad}><Inline {...(controlsOnly(foot) ? { gap: 2 } : {})}>{foot}</Inline></Box>}
    </Card>
  );
};

/** Terminal Readings — set short figures beside each other. */
export const Readings: typeof Web.Readings = ({ children }) => <Box dir="row" wrap gapX={4} shrink={0}>{children}</Box>;

const TONE: Record<NonNullable<Web.ReadingProps['tone']>, Colour> = { good: 'ok', warn: 'warn', bad: 'danger' };

/** Terminal Reading — show a figure with what it counts. */
export const Reading: typeof Web.Reading = ({ value, label, of, means, tone }) => (
  <Box dir="column" shrink={0} maxWidth="100%">
    <Box dir="row" wrap gapX={1}>
      {typeof value === 'string' || typeof value === 'number' ? <Text bold colour={tone ? TONE[tone] : 'ink'}>{String(value)}</Text> : value}
      {!none(of) && <Inline>{of}</Inline>}
      <Inline>{label}</Inline>
    </Box>
    {!none(means) && <Inline>{means}</Inline>}
  </Box>
);

/** One cell before a name: the computer's colour, or the sign's glyph. */
function Before({ colour, bot, sign, mark }: Web.ThingMark) {
  if (mark != null) return <>{mark}</>;
  if (bot !== undefined) return <PixelSign name="bot" />;
  if (sign) return <PixelSign name={sign} />;
  return colour === undefined ? null : <ComputerMark color={colour} />;
}

function Name({ name, href, onPress, selected }: { name: string } & Web.ThingOpens) {
  const words = href !== undefined ? <Link href={href} variant="plain">{name}</Link> : onPress ? <TextButton onPress={onPress}>{name}</TextButton> : <Text bold colour="ink">{name}</Text>;
  return selected ? <Box dir="row" gap={1} shrink={1} minWidth={0} sem={{ current: true }}><Text colour="acc" shrink={0}>▌</Text>{words}</Box> : words;
}

// Six shapes, so a state reads without its colour: the terminal's own marks for the same meanings as the web's signs.
const STATE: Record<Web.ThingState['tone'], readonly [string, Colour]> = {
  on: ['●', 'ok'], wait: ['!', 'acc'], bad: ['✗', 'danger'], off: ['○', 'muted'], soon: ['◷', 'muted'], unsure: ['?', 'warn'],
};

/** Terminal StateWord — say a state with its mark and its word. */
export const StateWord: typeof Web.StateWord = ({ tone, label }) => {
  const [sign, colour] = STATE[tone];
  return <Box dir="row" gap={1} shrink={0}><Text colour={colour} shrink={0}>{sign}</Text><Inline colour={colour}>{label}</Inline></Box>;
};

/** Terminal Rows — list things one under the other. */
export const Rows: typeof Web.Rows = ({ children, label }) => <Box dir="column" shrink={0} sem={{ role: 'list', name: label }}>{children}</Box>;

/** Terminal ThingRow — a thing's name, state and actions. */
export const ThingRow: typeof Web.ThingRow = ({ name, line, state, place, end, actions, href, onPress, selected, ...mark }) => (
  <Box dir="column" shrink={0} sem={{ role: 'listitem' }}>
    <Box dir="row" wrap gapX={2} shrink={0}>
      <Box dir="row" gap={1} shrink={1} minWidth={0} maxWidth="100%"><Before {...mark} /><Name name={name} href={href} onPress={onPress} selected={selected} /></Box>
      {state && <StateWord {...state} />}
      {place && <CountryFlag code={place.country}>{place.name}</CountryFlag>}
      {!none(end) && <Inline>{end}</Inline>}
      {!none(actions) && <Box dir="row" wrap gapX={2} shrink={0} maxWidth="100%">{actions}</Box>}
    </Box>
    {!none(line) && <Box dir="column" pad={{ left: 2 }}><Inline>{line}</Inline></Box>}
  </Box>
);

/** Terminal ThingTiles — offer a few things to open, each with its few words. */
export const ThingTiles: typeof Web.ThingTiles = ({ items, label }) => (
  <Rows label={label}>{items.map(({ id, words, ...item }) => <ThingRow key={id} {...item} line={words} />)}</Rows>
);

/** Terminal Term — explain a word where it stands. */
export const Term: typeof Web.Term = ({ children, tip }) => <InfoTip text={tip} subject={plainText(children)}>{children}</InfoTip>;

/** Terminal EmptyScene — say that nothing is here yet and offer the first step. */
export const EmptyScene: typeof Web.EmptyScene = ({ title, why, action }) => <EmptyState title={title} body={why} action={action} />;
