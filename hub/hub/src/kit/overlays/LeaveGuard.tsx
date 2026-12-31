// LeaveGuard: a leave guard for a page that holds something a way out would lose: typed text not saved yet, or something
// running (a live broadcast). While `active`, every navigation that changes the path (a link, Back or Forward to another
// page) is held. A page with its own dialog gives `onBlock(proceed, reset)`: it asks, ends what runs, then calls
// proceed() (or reset() to stay). Without `onBlock` the kit asks "Discard changes?" itself, the side panel's question: the
// guard for a form that stands in the page (a Drawer and a Dialog have their own, `dirty`). A reload gets the browser's
// own prompt, except once the core leaves the page (its lifecycle 'leaving'
// event: another tab's sign-out or account switch, a 401, a finished logout), as the Drawer's guard does: a leave-site
// question there would hold a tab whose account is already torn down. A navigation that keeps the path (a search change, a Drawer's
// own close stepping Back over its entry) passes, except a change of one of `params`: the search values that take the form
// away on the same page (its tab, the list's open item), as the Drawer's `guardParams`. Unlike the Drawer's guard it never
// reads the deliberate-close token (allowNextNavigation): that token is single use and belongs to the Drawer's guard.
// A realm switch, a sign-out and the terminal's `q` are no navigation. They ask by themselves, and the kit names the unsaved
// changes to them (unsavedLoss.ts): always without `onBlock`, with it when the page says `unsaved`.
// Without a router (unit tests of a part) it renders nothing.
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useBlocker, useRouter } from '@tanstack/react-router';
import { onLifecycle } from '@core/shell';
import { useDiscardedWhenLeft } from '../navhold';
import { useStrings } from '../strings';
import { ConfirmDialog } from './Dialog';
import { paramsMoved, useStillDrawn } from './Drawer.shared';
import strings from './strings.en.json';
import { UnsavedIn, useUnsavedLoss } from './unsavedLoss';

export interface LeaveGuardProps {
  /** Intercept navigation while edits are at risk. Two guards that leave the question to the kit ask it once; a guard with
   *  its own `onBlock` always asks its own question, so at most one of those per page. */
  active: boolean;
  /** The page's own handling of a held way out. Without it the kit asks "Discard changes?". */
  onBlock?: (proceed: () => void, reset: () => void) => void;
  /** With `onBlock`: what would be lost is typed text, so a realm switch, a sign-out and the terminal's `q` ask about it as
   *  well. Not for something that runs, nor on a page that names its loss itself (registerSwitchGuard): that would say it
   *  twice. */
  unsaved?: boolean;
  /** Without `onBlock`: the changes are being saved. A way out waits for the answer: saved (`active` ends), it goes on;
   *  refused, the question comes. */
  saving?: boolean;
  /** Without `onBlock`: a realm switch and a sign-out hear of the loss from something else already. */
  named?: boolean;
  /** The search values whose change takes the form away without leaving the path: its tab, the list's open item. */
  params?: readonly string[];
  /** The part of the address that keeps what is at risk ("/scripts" keeps its typed code on "/scripts/new" too): only a
   *  path outside it is held. Without it every change of the path is. */
  within?: string;
}

/** What takes the form away: a path that leaves it, or one of its search values. */
interface Edges {
  params: readonly string[] | undefined;
  within: string | undefined;
}

/** Confirm navigation when the current draft has unsaved changes. */
export function LeaveGuard({ active, onBlock, unsaved = false, saving = false, named = false, params, within }: LeaveGuardProps) {
  const hasRouter = Boolean(useRouter({ warn: false }));
  if (!hasRouter) return null;
  if (!onBlock) return <AskDiscard active={active} saving={saving} names={!named} params={params} within={within} />;
  return active ? <>{unsaved && <NamesLoss />}<TellsAround /><Blocker onBlock={onBlock} params={params} within={within} /></> : null;
}

function NamesLoss() {
  useUnsavedLoss(true);
  return null;
}

/** In a tile, what takes the tile away is no way out of the page, so its own question never comes: the page around it asks. */
function TellsAround() {
  const tell = useContext(UnsavedIn);
  useEffect(() => tell?.(), [tell]);
  return null;
}

// "Discard" answers for everything on the page: another guard with the kit's question that the same step meets lets it
// pass. For that step only: the router asks its guards one after the other with no pause between them.
let agreed = false;
const agree = () => {
  agreed = true;
  setTimeout(() => { agreed = false; }, 0);
};

/** The kit's own question over a held way out. */
function AskDiscard({ active, saving, names, params, within }: { active: boolean; saving: boolean; names: boolean } & Edges) {
  const t = useStrings(strings);
  // Not while they are being saved: a sent change goes on without the page, so "not kept" could be wrong.
  // `within` "": no path takes the words, only a reload does; nor does a tile that goes.
  useUnsavedLoss(active && !saving, { names, tells: within !== '' });
  const [held, setHeld] = useState<{ go: () => void; stay: () => void } | null>(null);
  const answer = (go: boolean) => {
    if (go) {
      agree();
      held?.go();
    } else held?.stay();
    setHeld(null);
  };
  // Saved, or taken back elsewhere, while a way out was held: nothing is left to lose, so it goes on.
  useEffect(() => {
    if (!held || active) return;
    held.go();
    setHeld(null);
  }, [held, active]);
  // A page that goes with the question unanswered lets go of the step it held: left untold, that step never settles and
  // the app stops following the browser's address (as Dialog.shared.ts does).
  const heldRef = useRef(held);
  heldRef.current = held;
  useEffect(() => () => heldRef.current?.stay(), []);
  return (
    <>
      {active && <Blocker onBlock={(go, stay) => setHeld({ go, stay })} params={params} within={within} kitAsks />}
      <ConfirmDialog
        overlayId="leave-unsaved"
        isOpen={held !== null && active && !saving}
        onOpenChange={(open) => { if (!open) answer(false); }}
        tone="danger"
        title={t('discardAsk')}
        confirmLabel={t('discard')}
        cancelLabel={t('keepEditing')}
        onConfirm={() => answer(true)}
      />
    </>
  );
}

/** The path goes elsewhere: outside `within` when the guard names it, else any other path. */
const leaves = (from: string, to: string, within: string | undefined): boolean =>
  within === undefined ? from !== to : to !== within && !to.startsWith(`${within}/`);

function Blocker({ onBlock, params, within, kitAsks = false }: { onBlock: (proceed: () => void, reset: () => void) => void; kitAsks?: boolean } & Edges) {
  const leaving = useRef(false);
  useEffect(() => onLifecycle((e) => { if (e.kind === 'leaving') leaving.current = true; }), []);
  const edges = useRef<Edges>({ params, within });
  edges.current = { params, within };
  const stillDrawn = useStillDrawn();
  useDiscardedWhenLeft();
  // The same functions from draw to draw, as in the Drawer's NavGuard: the guard keeps its registration.
  const blocker = useBlocker({
    shouldBlockFn: useCallback(({ action, current, next }) => !(kitAsks && agreed)
      && (leaves(current.pathname, next.pathname, edges.current.within) || paramsMoved(edges.current.params, current.search, next.search))
      && stillDrawn(action), [kitAsks, stillDrawn]),
    enableBeforeUnload: useCallback(() => !leaving.current, []),
    withResolver: true,
  });
  const onBlockRef = useRef(onBlock);
  onBlockRef.current = onBlock;
  useEffect(() => {
    if (blocker.status === 'blocked') onBlockRef.current(blocker.proceed, blocker.reset);
  }, [blocker.status, blocker.proceed, blocker.reset]);
  return null;
}
