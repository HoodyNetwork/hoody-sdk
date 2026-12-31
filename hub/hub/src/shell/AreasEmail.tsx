// The menu's area "Email": write one, every inbox, each mailbox opening to its folders in place, then the page's other views.
import { useMailSummary, useRealms } from '@core';
import { PixelSign, noServerYet, useGo, useServerStep, type PixelSignName } from '@kit';
import { useStrings } from '@kit/strings';
import { useMailboxThing } from '@kit/thing/mailboxThing';
import { Few, PanelHead } from './AreasNew';
import { Group, Part, Quiet, Row, Says, useMenu, useOpenHere } from './AreasRow';
import own from './areasThings.strings.en.json';

const MAIL = '/mail';
/** A mailbox's folders beside the inbox, as the Email page names them (`box=`). Held stands here only while it holds something. */
const FOLDERS = ['held', 'sent', 'archive', 'spam', 'trash'] as const;
/** The Email page's other views. */
const VIEWS = { addresses: 'mail', domains: 'web', forwarding: 'plug', hooks: 'bolt', senders: 'shield', usage: 'pulse' } as const satisfies Record<string, PixelSignName>;
type View = keyof typeof VIEWS;

export interface Box { id: string; address: string; inbox: number; held: number; /** It is being deleted. */ going?: boolean }
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** The mailboxes of core's one summary poller (the count at Email reads the same). null: not known. */
export function useBoxes(): Box[] | null {
  const { data } = useMailSummary();
  if (!isObj(data) || !Array.isArray(data.mailboxes)) return null;
  return data.mailboxes.flatMap((m: unknown) => {
    if (!isObj(m) || typeof m.id !== 'string' || typeof m.address !== 'string' || !m.address) return [];
    const unread = isObj(m.unread) ? m.unread : {};
    return [{ id: m.id, address: m.address, inbox: count(unread.inbox), held: count(unread.held), ...(m.state === 'deleting' ? { going: true } : {}) }];
  });
}

/** One mailbox: its name, and its domain in the second line, so that neither is cut. */
export function BoxRow({ box }: { box: Box }) {
  const a = useStrings(own);
  const { path, search } = useMenu();
  const go = useGo();
  const thing = useMailboxThing();
  const href = MAIL + '?mb=' + encodeURIComponent(box.id);
  const here = path === MAIL && search.mb === box.id;
  const held = box.held ? a('mail.held', { count: box.held }) : undefined;
  const cut = box.address.lastIndexOf('@');
  return (
    <Row id={'mail/' + box.address} name={cut > 0 ? box.address.slice(0, cut) : box.address} sub={cut > 0 ? box.address.slice(cut) : undefined} href={href}
      face={<PixelSign name="mail" size={20} />} pin state={held ? 'waits' : undefined} word={held} count={box.inbox || undefined}
      card={thing({ id: box.id, address: box.address, unread: box.inbox, held: box.held })} current={here}
      menu={[
        { id: 'copy', label: a('mail.copy'), icon: 'copy', copy: box.address, onAction: () => undefined },
        { id: 'settings', label: a('mail.settings'), icon: 'settings', onAction: () => go(MAIL + '/addresses/' + encodeURIComponent(box.id)) },
      ]}>
      {/* The page opens the email itself when it is the only one held (`open=only`), its folder when there are several. */}
      {held && <Says tone="waits" action={{ label: a('mail.look'), href: href + '&box=held&open=only' }}>{held}</Says>}
      <Part sign="mail" name={a('mail.inbox')} tip={a('mail.inbox.for')} href={href} count={box.inbox} current={here && !FOLDERS.some((f) => f === search.box)} />
      {FOLDERS.map((f) => (f !== 'held' || box.held > 0 || (here && search.box === f)) &&
        <Part key={f} sign={f === 'held' ? 'lock' : f} name={a(`mail.${f}`)} tip={a(`mail.${f}.for`)} href={href +'&box=' + f} current={here && search.box === f} count={f === 'held' ? box.held : undefined} />)}
    </Row>
  );
}

export function EmailArea() {
  const a = useStrings(own);
  const { path, search } = useMenu();
  // One that is being deleted stands here only while it is open, as in the page's own list.
  const boxes = useBoxes()?.filter((b) => !b.going || (path === MAIL && search.mb === b.id)) ?? null;
  // A key limited to one realm has no forwarding and no webhooks, as on the page.
  const { pinned } = useRealms();
  const limited = pinned !== null && pinned !== 'all';
  const box = path === MAIL ? boxes?.find((b) => search.mb === b.id) : undefined;
  const held = boxes?.find((b) => b.held > 0);
  // Every inbox together has the same folders as one mailbox.
  const all = path === MAIL && !box;
  const heldAll = boxes?.reduce((n, b) => n + b.held, 0) ?? 0;
  useOpenHere(box ? 'mail/' + box.address : all ? 'mail' : undefined, held && 'mail/' + held.address);
  const write = MAIL + '?new=1';
  const inbox = boxes?.reduce((n, b) => n + b.inbox, 0);
  const views = (Object.keys(VIEWS) as View[]).filter((v) => !limited || (v !== 'forwarding' && v !== 'hooks'));
  const on = (v: View) => path === MAIL + '/' + v || path.startsWith(MAIL + '/' + v + '/');
  // Without a server a mailbox only receives, and the page says so: Compose is then a quiet button.
  const receives = noServerYet(useServerStep()?.mode);
  return <>
    {/* Yellow beside the inboxes; the pages under Manage have a yellow button of their own. */}
    {boxes && <PanelHead items={[
      boxes.length ? { id: 'write', label: a('mail.compose'), short: a('mail.compose'), href: write, main: !receives && !path.startsWith(MAIL + '/') } : { id: 'box', label: a('mail.new'), short: a('mail.new'), href: MAIL + '/addresses?new=mailbox' },
    ]} />}
    {/* Not read yet, or not offered to this account: the title alone, rather than a claim that there is no mailbox. */}
    <Group none={boxes && !boxes.length ? a('mail.none') : undefined}>
      <Row id="mail" name={a('mail.all')} tip={a('mail.all.for')} href={MAIL} face={<PixelSign name="mail" size={20} />} count={inbox || undefined} countTone="new" current={all} pin>
        {!!boxes?.length && <>
          <Part sign="mail" name={a('mail.inbox')} tip={a('mail.inbox.for')} href={MAIL} count={inbox} current={all && !FOLDERS.some((f) => f === search.box)} />
          {FOLDERS.map((f) => (f !== 'held' || heldAll > 0 || (all && search.box === f)) &&
            <Part key={f} sign={f === 'held' ? 'lock' : f} name={a(`mail.${f}`)} tip={a(`mail.${f}.for`)} href={MAIL +'?box=' + f} current={all && search.box === f} count={f === 'held' ? heldAll : undefined} />)}
        </>}
      </Row>
      {boxes && <Few rows={boxes} open={(b) => b === box}>{(b) => <BoxRow key={b.id} box={b} />}</Few>}
      {!!boxes?.length && <Quiet name={a('mail.new')} href={MAIL + '/addresses?new=mailbox'} />}
    </Group>
    <Group title={a('mail.manage')}>{views.map((v) =>
      <Row key={v} id={'mail-view/' + v} name={a(`mail.view.${v}`)} tip={a(`mail.view.${v}.for`)} href={MAIL + '/' + v} face={<PixelSign name={VIEWS[v]} size={20} />} current={on(v)} />)}</Group>
  </>;
}
