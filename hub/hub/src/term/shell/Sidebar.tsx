// The terminal sidebar: the areas of the web's left menu, each with its pages below it (areas.ts), and the web's badges. The
// areas scroll; the foot (Plans, Rent servers) and the web Hub's address are pinned under them at the bottom of the column.
// The current page is marked with
// ▌ and bold on the accent plate in its ink (the web's current item); the focused row is drawn on the blue fill with
// a › mark, so neither reads by colour alone; a plain row under the pointer stands on the `hover` ground (truecolor only). Either plate fills the whole row, up to the rule. The rule beside the list is drawn by a plain box (never the scroll
// box's focus border). The column stands on the sidebar ground (`side`), a step from the page's, where the Hub paints
// grounds (tokens.ts ground).
import type { PageManifest } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { servedHubUrl } from '@core';
import { useAskWaiting } from '../../ask/dockState';
import { bellCount, countText, useShellData } from '../../shell/context';
import areasStrings from '../../shell/areas.strings.en.json';
import { unreadCounted, useNavTotals } from '../../shell/navCount';
import { useNewBots, useNewChats } from '../../shell/news';
import { usePageLink } from '../../shell/pageLinks';
import shellStrings from '../../shell/strings.en.json';
import { lineNow, menuLines, type MenuLine } from './areas';
import { Box, ground, Pressable, Scroll, Text } from '../prim';
import { focusMark } from '../prim/FocusInk';

/** Wide enough for the longest label and a badge. */
export const SIDEBAR_COLS = 24;
/** Cells inside the column: the sidebar less its rule. */
const INNER_COLS = SIDEBAR_COLS - 1;

/**
 * The web Hub's address as the sidebar's last row shows it: the URL without its scheme when that fits the column, else
 * its host alone (never wrapped: one line, so the words stay one piece to copy). The link target is always the whole
 * URL. `null` when there is nothing to show (no web origin given, or not an http(s) address).
 */
export function webHubShown(url: string, cols = INNER_COLS): { text: string; href: string } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const bare = url.replace(/^https?:\/\//, '');
  if (bare.length <= cols) return { text: bare, href: url };
  return { text: u.host, href: url };
}

/** Resolves the display label of a navigation destination, with the short word that belongs to it ("BETA", nav.tag). */
export const navLabel = (p: PageManifest): string => {
  const t = makeT(p.strings);
  return t(p.nav?.label ?? p.title) + (p.nav?.tag ? ` ${t(p.nav.tag)}` : '');
};

/** What a line of the menu is called: an area by the web's word for it, any other page by its own. */
export function useLineName(): (l: MenuLine) => string {
  const t = useStrings(shellStrings);
  const area = useStrings(areasStrings);
  return (l) => (l.head ? area(l.area) : l.page ? navLabel(l.page) : t('nav.servers'));
}

/** The menu's foot: Plans, as at the foot of the web's menu, and Rent servers (Market). Only pages this load serves. */
export function useFootLines(): readonly { id: string; name: string; /** Drawn before the name, not part of it. */ mark: string; to: string }[] {
  const t = useStrings(shellStrings);
  const area = useStrings(areasStrings);
  const plans = usePageLink('plans');
  const rent = usePageLink('market');
  return [
    ...(plans ? [{ id: 'plans', name: area('plans'), mark: '', to: plans.href }] : []),
    ...(rent ? [{ id: 'market', name: t('nav.rent'), mark: '+ ', to: rent.href }] : []),
  ];
}

/** Something new: what the web draws as the dot of an unread message. */
const NEW_MARK = '•';

/** The sidebar badge of a page, as text with its meaning in words (never a dot alone). The narrow page list
 *  (Menus.tsx NavMenu) shows the same badge: below SIDEBAR_MIN_COLS it is the only place the count is. `totals`: the
 *  pages' own unread counts (their manifest navCount marked `unread`, read by useTermNavTotals: Email's unread mail,
 *  Support's replies). AI's says that an agent waits for the person (the web's dot on the same row). A message nobody has seen is the
 *  web's dot with its number, where nothing waits. */
export function useBadge(totals: Readonly<Record<string, number>> = {}): (p: PageManifest) => string | undefined {
  const t = useStrings(shellStrings);
  const data = useShellData();
  const askWaiting = useAskWaiting();
  const bots = useNewBots().length, chats = useNewChats().size;
  return (p) => {
    if (p.id === 'ai' && askWaiting) return t('nav.waiting');
    if (p.id === 'bots' && (data.botsWaiting ?? 0) > 0) return countText(data.botsWaiting ?? 0, !!data.botsWaitingAtLeast);
    if (p.id === 'notifications' && (bellCount(data) ?? 0) > 0) return countText(bellCount(data) ?? 0, data.unreadCapped);
    const fresh = p.id === 'bots' ? bots : p.id === 'ai' ? chats : 0;
    if (fresh) return `${NEW_MARK} ${countText(fresh)}`;
    const n = totals[p.id];
    return n ? countText(n) : undefined;
  };
}

/** The counts the terminal's page lists show: unread items only (a manifest navCount marked `unread`). A count of things
 *  (the Board's programs) is left out: a bare number beside its name would read as unread, and the terminal has no
 *  tip to say what it counts. Its reader is not mounted either. */
export function useTermNavTotals(pages: readonly PageManifest[]): ReturnType<typeof useNavTotals> {
  return useNavTotals(unreadCounted(pages));
}

/** One page row. A count is muted like the web's neutral count; only what waits on the person (`urgent`: Bots or an
 *  agent waiting, the web's accent) is drawn in the warn colour, so Email's or Support's count never reads as a waiting Bot. */
function Item({ label, name = label, under = false, current, badge, said = badge, urgent = false, onPress }: { label: string; /** The accessible name, when the label carries a mark ("+ "). */ name?: string; /** A page of the area above it. */ under?: boolean; current: boolean; badge?: string; /** The badge in words, where it is a sign. */ said?: string; urgent?: boolean; onPress: () => void }) {
  return (
    // Named by the page alone (the current mark and the count are drawn, not part of the name); the current page says so
    // as a state, the count as its description.
    <Pressable dir="row" height={1} onPress={onPress} sem={{ name, ...(current ? { current: 'page' } : {}), ...(said ? { description: said } : {}) }}>
      {({ focused, hovered }) => {
        // The plate is the row's, not the words': the whole row is filled to the rule (a plate under the label alone
        // left a ragged right edge, a different width on every page).
        // Under the pointer a plain row stands on the `hover` ground: its words, mark and badge stay as they are, and the
        // focused and the current row keep their own plates.
        const plate = focused ? 'blue' : current ? 'acc' : hovered ? 'hover' : undefined;
        return (
          <Box dir="row" height={1} grow={1} bg={plate}>
            <Text colour={focused ? 'blueInk' : current ? 'accInk' : 'ink'} bg={plate} bold={current} truncate grow={1} {...focusMark(focused)}>
              {/* The current page carries the current mark; the focused row is its plate alone (no second mark). With
                  colour off no plate is drawn: the focused row's words are bold and underlined (focusMark), so the focus
                  shows on any row, the current one too. */}
              {(current ? '▌' : ' ') + (under ? '  ' : '') + label}
            </Text>
            {/* Never narrower than its words ("Waiting for you" is long in some languages): the page's name is cut instead. */}
            {badge && <Text colour={focused ? 'blueInk' : current ? 'accInk' : urgent ? 'warn' : 'muted'} bg={plate} shrink={0}>{` ${badge} `}</Text>}
          </Box>
        );
      }}
    </Pressable>
  );
}

/** Renders the terminal navigation list and current selection. */
export function Sidebar({ pages, current, go }: { pages: readonly PageManifest[]; current: string | undefined; go: (to: string) => void }) {
  const lines = menuLines(pages);
  const now = lineNow(lines, pages, current);
  const name = useLineName();
  const foot = useFootLines();
  const { totals, probes } = useTermNavTotals(pages);
  const badge = useBadge(totals);
  const area = useStrings(areasStrings);
  // The web Hub's address (the host's web origin, servedHubUrl): none when the host gave no origin. It shows only with
  // the sidebar, from SIDEBAR_MIN_COLS columns: below that the status line is the only row left, and its key hint
  // already fills 80 columns.
  const web = webHubShown(servedHubUrl());
  return (
    <Box dir="row" width={SIDEBAR_COLS} shrink={0} bg={ground('side')}>
      {/* Draw nothing: they read the pages' own counts. */}
      {probes}
      <Box dir="column" grow={1}>
        <Scroll dir="column" grow={1} followFocus>
          {lines.map((l) => {
            const mark = l.page && badge(l.page), fresh = !!mark?.startsWith(NEW_MARK);
            return <Item key={l.id} label={name(l)} under={!l.head} current={l.id === now} badge={mark} {...(fresh ? { said: area('fresh') } : {})} urgent={!fresh && (l.id === 'bots' || l.id === 'ai')} onPress={() => go(l.to)} />;
          })}
        </Scroll>
        {/* Pinned: the foot and the address keep the bottom rows; only the areas above them scroll. */}
        <Box dir="column" shrink={0}>
          {foot.length > 0 && (
            <Box dir="column" pad={{ top: 1 }}>
              {foot.map((f) => <Item key={f.id} label={f.mark + f.name} name={f.name} current={f.id === current} onPress={() => go(f.to)} />)}
            </Box>
          )}
          {web && (
            <Box dir="column" pad={{ top: 1 }}>
              <Text colour="blueText" underline truncate href={web.href} sem={{ role: 'link', name: web.href }}>{web.text}</Text>
            </Box>
          )}
        </Box>
      </Box>
      {/* The rule: its own box, so a click in the list never paints it in the focus colour. */}
      <Box width={1} border={['left']} borderColour="line" />
    </Box>
  );
}
