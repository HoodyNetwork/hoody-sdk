// The terminal sidebar: the web Sidebar's entries, groups, labels and badges (shell/Sidebar.tsx, shell/nav.ts). Groups
// in NAV_PLACE order; Build is titled by the computer shown ("On ada-box ▾", a press opens the computer switcher, as
// the web's), Account by its name; the foot holds Rent servers and the Help pages. Main and Build scroll; Account, the
// foot and the web Hub's address are pinned under them at the bottom of the column, where the web's sidebar shows
// Account (the web pushes it down to the foot's line: shell/Sidebar.module.css `.group.account`). The order is the web's
// DOM order either way, so Tab still walks main, build, account, foot. The current page is marked with
// ▌ and bold on the accent plate in its ink (the web's current item); the focused row is drawn on the blue fill with
// a › mark, so neither reads by colour alone; a plain row under the pointer stands on the `hover` ground (truecolor only). Either plate fills the whole row, up to the rule. The rule beside the list is drawn by a plain box (never the scroll
// box's focus border). The column stands on the sidebar ground (`side`), a step from the page's, where the Hub paints
// grounds (tokens.ts ground).
import type { NavGroup, PageManifest } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { servedHubUrl } from '@core';
import { useAskWaiting } from '../../ask/dockState';
import { countText, useShellData } from '../../shell/context';
import { termNavEntries } from '../../shell/nav';
import { unreadCounted, useNavTotals } from '../../shell/navCount';
import { usePageLink } from '../../shell/pageLinks';
import { openComputerSwitcher, useComputerSwitcherReady } from '../../shell/Switchers';
import shellStrings from '../../shell/strings.en.json';
import { Box, ground, Pressable, Scroll, Text } from '../prim';
import { focusMark } from '../prim/FocusInk';

/** Wide enough for the longest label and a badge. */
export const SIDEBAR_COLS = 24;
/** The groups that scroll; Account is pinned under them (with the foot). */
const SCROLLED: readonly NavGroup[] = ['main', 'build'];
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

/** A group's title as the web's sidebar gives it (none for main). */
export function useGroupLabel(): (g: NavGroup) => string | undefined {
  const t = useStrings(shellStrings);
  const data = useShellData();
  const computer = data.computers.find((c) => c.id === data.computerId);
  return (g) => (g === 'main' || g === 'help' ? undefined : g === 'build' ? (computer ? t('nav.group.buildOn', { name: computer.name }) : t('nav.group.buildNone')) : t('nav.group.account'));
}

/** The sidebar badge of a page, as text with its meaning in words (never a dot alone). The narrow page list
 *  (Menus.tsx NavMenu) shows the same badge: below SIDEBAR_MIN_COLS it is the only place the count is. `totals`: the
 *  pages' own unread counts (their manifest navCount marked `unread`, read by useTermNavTotals: Email's unread mail,
 *  Support's replies). AI's says that an agent waits for the person (the web's dot on the same row). */
export function useBadge(totals: Readonly<Record<string, number>> = {}): (p: PageManifest) => string | undefined {
  const t = useStrings(shellStrings);
  const data = useShellData();
  const askWaiting = useAskWaiting();
  return (p) => {
    if (p.id === 'ai' && askWaiting) return t('nav.waiting');
    if (p.id === 'bots' && (data.botsWaiting ?? 0) > 0) return countText(data.botsWaiting ?? 0, !!data.botsWaitingAtLeast);
    if (p.id === 'notifications' && (data.unread ?? 0) > 0) return countText(data.unread ?? 0, data.unreadCapped);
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
function Item({ label, name = label, current, badge, urgent = false, onPress }: { label: string; /** The accessible name, when the label carries a mark ("+ "). */ name?: string; current: boolean; badge?: string; urgent?: boolean; onPress: () => void }) {
  return (
    // Named by the page alone (the current mark and the count are drawn, not part of the name); the current page says so
    // as a state, the count as its description.
    <Pressable dir="row" height={1} onPress={onPress} sem={{ name, ...(current ? { current: 'page' } : {}), ...(badge ? { description: badge } : {}) }}>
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
              {(current ? '▌' : ' ') + label}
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
  const t = useStrings(shellStrings);
  const entries = termNavEntries(pages);
  const label = useGroupLabel();
  const { totals, probes } = useTermNavTotals(pages);
  const badge = useBadge(totals);
  const data = useShellData();
  const canSwitch = useComputerSwitcherReady() && data.computers.length > 0;
  const rent = usePageLink('market');
  const help = entries.filter((e) => e.group === 'help').map((e) => e.page);
  const group = (g: NavGroup) => {
    const list = entries.filter((e) => e.group === g).map((e) => e.page);
    if (list.length === 0) return null;
    const title = label(g);
    return (
      <Box key={g} dir="column" pad={{ bottom: 1 }}>
        {title && g === 'build' && canSwitch ? (
          <Pressable dir="row" height={1} onPress={openComputerSwitcher}>
            {({ focused }) => <Text colour={focused ? 'blueInk' : 'faint'} bg={focused ? 'blue' : undefined} truncate {...focusMark(focused)}>{title + ' ▾'}</Text>}
          </Pressable>
        ) : (
          title && <Text colour="faint" truncate>{title}</Text>
        )}
        {list.map((p) => <Item key={p.id} label={navLabel(p)} current={p.id === current} badge={badge(p)} urgent={p.id === 'bots' || p.id === 'ai'} onPress={() => go(p.path)} />)}
      </Box>
    );
  };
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
          {SCROLLED.map(group)}
        </Scroll>
        {/* Pinned: Account, the foot and the address keep the bottom rows; only the groups above them scroll. */}
        <Box dir="column" shrink={0}>
          {group('account')}
          {(rent || help.length > 0) && (
            <Box dir="column">
              {rent && <Item label={'+ ' + t('nav.rent')} name={t('nav.rent')} current={current === 'market'} onPress={() => go(rent.href)} />}
              {help.map((p) => <Item key={p.id} label={navLabel(p)} current={p.id === current} badge={badge(p)} onPress={() => go(p.path)} />)}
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
