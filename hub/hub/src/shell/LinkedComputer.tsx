// A link that names its computer (`?computer=`, core computerSel; an older one its computerHandle) on a page that shows the top
// bar's computer: Logs, Schedules, Scripts, Programs, Tunnels, Virtual machines and the SSH key tab. The page asks useLinkedComputer first and draws nothing of its own until it is null, so
// nothing is read from, or done to, another computer than the link's.
//   - The link names one listed computer: it becomes the top bar's computer, as pressing it there would, and the parameter goes (the
//     top bar's pick counts again afterwards).
//   - Two match an older link, or one does while part of the list cannot be read: both are shown and the person picks.
//   - None: said, with a way on to the computer in the top bar. Never that computer without a word.
import { useEffect, useState } from 'react';
import { chooseComputer, computerChoiceRev, computerPresentation, computerSel, computersByHandle, computerShownState, namesOneComputer, noteComputerRows, pickComputer, serverDisplay, useComputersAll, useCore, useCurrentComputer } from '@core';
import { ComputerRows, type ComputerRowItem } from '@kit/data/ComputerRow';
import { AnatomySection } from '@kit/layouts/anatomy/Section';
import { StateBody } from '@kit/layouts/anatomy/StateBody';
import { PageFrame } from '@kit/layouts/Layouts';
import { FrameHead } from '@kit/layouts/FrameHead';
import type { PageHeaderProps } from '@kit/layouts/PageHeader';
import { usePathname, useSearch, useSearchParam } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { useShellData } from './context';
import strings from './strings.en.json';

type Row = { id: string; name: string; project_id?: string; server_name?: string; status?: unknown; color?: string };
const rowsOf = (rows: readonly unknown[] | null): Row[] =>
  (rows ?? []).filter((r): r is Row => !!r && typeof (r as Row).id === 'string' && typeof (r as Row).name === 'string');

/** The computers a link's text fits. A whole id (an old address) is that computer and no other. A text that is a name alone (Logs wrote that once) fits every computer of that name. */
function matching(rows: readonly Row[], asked: string): Row[] {
  const own = rows.filter((c) => c.id === asked);
  const hits = own.length > 0 ? own : computersByHandle(rows, asked);
  return hits.length > 0 ? hits : rows.filter((c) => c.name === asked);
}

export type LinkedComputer =
  | { k: 'reading' }
  | { k: 'failed'; error: unknown; retry: () => void }
  | { k: 'pick'; rows: readonly Row[]; partial: boolean }
  | { k: 'none'; stay: () => void };

/** What stands between a link's computer and the page; null once the page shows the right one (or the link names none).
 *  `handleFilters`: the page's own Computer filter keeps its pick in the same parameter, as a computerHandle (Scripts). A handle there is that
 *  filter and stays in the address; no link to such a page was ever written with one. */
export function useLinkedComputer(o: { handleFilters?: boolean } = {}): LinkedComputer | null {
  const [param, setAsked] = useSearchParam('computer');
  const asked = param !== undefined && o.handleFilters && param.lastIndexOf('.') > 0 && !namesOneComputer(param) ? undefined : param;
  const current = useCurrentComputer()?.container.id ?? '';
  const sure = asked !== undefined && namesOneComputer(asked);
  const here = sure && current !== '' && computersByHandle([{ id: current, name: '' }], asked).length === 1;
  const { account, realm } = useCore();
  // The person chose a computer in the top bar after this link was opened: that is the later word, and the link's no longer counts.
  const rev = computerChoiceRev();
  const [since, setSince] = useState({ asked, rev });
  if (since.asked !== asked) setSince({ asked, rev });
  const picked = asked !== undefined && since.asked === asked && since.rev !== rev;
  // One link after another on the page still open: the list stops being asked for between the two, so an old one is read again for the
  // second link as well (a query that stays enabled is not).
  const [walk, setWalk] = useState(asked);
  useEffect(() => { setWalk(asked); }, [asked]);
  const turning = walk !== asked;
  const all = useComputersAll({ enabled: asked !== undefined && !picked && !turning });
  // The link's computer is the one shown already: the list still has to have it (it may be deleted since, or of another realm than the one
  // switched to, and the shell would then show a third one with nothing said). A list that failed or stops before its end says neither.
  const again = turning || all.refreshing;
  const unread = all.loading || all.more || again;
  const settled = picked || (here && (all.failed || all.capped) && !unread);
  // Only the shown realm's computers (core pickComputer, the top bar's own rule): the shell takes any other one back at once and
  // chooses for itself, and the page would then show a computer the link never named.
  const inRealm = (rows: readonly unknown[] | null): Row[] => rowsOf(rows).filter((c) => pickComputer([c], { realm, remembered: c.id }) === c);
  const hits = asked === undefined || settled ? [] : matching(inRealm(all.rows), asked);
  // A list being read again counts as still reading (it may lack a computer made since). Offline that read waits for the connection
  // (`held`): the list remembered from before proves nothing, so the page says that it did not load.
  const reading = !all.paused && unread;
  const held = all.paused && unread;
  // An older link's one match counts only once every page was read, and while no computer on an unreadable page matches too.
  const alone = !unread && (all.complete || all.unproven) && !all.failed && asked !== undefined && matching(inRealm(all.doubtful), asked).length === 0;
  // A link with the end of the id waits for no further page, but a page whose answer stands has to list its computer (`listed`). One only
  // remembered from before may be deleted since, and the shell would then show a third one in its place, with nothing said.
  const byId = sure && !turning && hits.length === 1 && all.listed.has(hits[0]!.id);
  const one = hits.length === 1 && (byId || alone) ? hits[0] : undefined;
  const oneId = one?.id;
  useEffect(() => {
    if (!settled && !one) return;
    // Its row is routing evidence first (core noteComputerRows), as every list the shell reads is.
    if (one && one.id !== current) { noteComputerRows(account, [one]); chooseComputer(one); }
    setAsked(undefined, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per computer the link names
  }, [settled, oneId]);
  if (asked === undefined || settled) return null;
  if (one) return { k: 'reading' };
  if (hits.length > 1 && !again) return { k: 'pick', rows: hits, partial: false };
  if (reading) return { k: 'reading' };
  // Never for a link with the end of the id: picking its one computer would be this same link again.
  if (hits.length > 0 && !held && !sure) return { k: 'pick', rows: hits, partial: true };
  if (all.failed || held) return { k: 'failed', error: all.error, retry: all.retry };
  return { k: 'none', stay: () => setAsked(undefined, { replace: true }) };
}

/** A computer as a row to pick: its server and the end of its id tell two with one name apart. `state`: the state the caller has
 *  worked out already, in place of the row's status word. */
export function usePickRow(): (c: { id: string; name: string; status?: unknown; color?: string }, o: { href: string; server: string; state?: ComputerRowItem['state'] }) => ComputerRowItem {
  const t = useStrings(strings);
  return (c, o) => ({ id: c.id, name: c.name, color: c.color, state: o.state ?? computerShownState(c), href: o.href, place: t('lc.where', { server: o.server, end: c.id.slice(-12) }) });
}

/** Ask which of the computers a link means. */
export function PickLinked({ rows, partial }: { rows: readonly ComputerRowItem[]; partial: boolean }) {
  const t = useStrings(strings);
  return (
    <AnatomySection id="linked-computer" title={t('lc.pick.title')} description={t(partial ? 'lc.pick.partial' : 'lc.pick.body')}>
      <ComputerRows label={t('lc.pick.title')} computers={[...rows]} />
    </AnatomySection>
  );
}

/** The page in place of its own content while useLinkedComputer has something to say. */
export function LinkedComputerPage({ link, header }: { link: LinkedComputer; header: PageHeaderProps }) {
  const t = useStrings(strings);
  const path = usePathname();
  const search = useSearch();
  const shell = useShellData();
  const pickRow = usePickRow();
  const name = shell.computers.find((c) => c.id === shell.computerId)?.name;
  return (
    <PageFrame>
      <FrameHead {...header} />
      {link.k === 'reading' ? <StateBody state={{ kind: 'loading', rows: 4 }} /> : null}
      {link.k === 'failed' ? <StateBody state={{ kind: 'failed', title: t('top.computerNotLoaded'), body: t('cr.list.failedBody'), error: link.error, onRetry: link.retry }} /> : null}
      {link.k === 'pick' ? (
        <PickLinked
          partial={link.partial}
          rows={link.rows.map((c) => pickRow(c, { href: `${path}?${new URLSearchParams({ ...search, computer: computerSel(c) }).toString()}`, server: serverDisplay(computerPresentation(c)).label }))}
        />
      ) : null}
      {link.k === 'none' ? (
        <StateBody
          state={{
            kind: 'notHere',
            icon: 'computer',
            title: t('lc.none.title'),
            body: t('lc.none.body'),
            quiet: true,
            action: { id: 'linked-computer-stay', label: name ? t('lc.none.stay', { name }) : t('lc.none.go'), literal: !!name, onPress: link.stay },
          }}
        />
      ) : null}
    </PageFrame>
  );
}
