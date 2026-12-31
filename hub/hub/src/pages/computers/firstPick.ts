// firstPick.ts: a new computer in a realm that had none becomes the current computer once its create is proved
// (otherwise Make current is offered), and the person is told that it is being made, then that it is ready.
//
// Contract, in plain words:
//   - markPress(project, name) at the press of Get a computer captures, for that create (its account, project and
//     name): the account and realm shown, core's computerChoiceRev, whether the person had chosen All computers
//     (noComputerChosen), and whether the realm was known empty. Known empty: the cached top bar list (computersPage)
//     is a whole answer, no read of it has failed since, and it holds no computer of the realm.
//   - afterProof(made, t) once the create is proved (a done answer, or Check again that proved it): one fresh read of
//     computersPage, and the new row found there by (name, project) in the realm, never in the shell's rendered list.
//     It selects that row (chooseComputer with auto: not the person's choice) only when every condition holds: the
//     row is listed; the account and realm are the press's; computerChoiceRev is unchanged (no pick by the person
//     since, even one ending where it started); the person had not chosen All computers; the realm was known empty;
//     the shown computer is none or already that row (the shell may have picked it first). A row not listed (or a read
//     that fails) shows nothing: an unknown create selects nothing. A proof with no press mark selects nothing.
//   - What is said goes by the row's state alone, selected or not. A create is proved long before the computer runs, so
//     "is ready" is said only of a row the list shows running. While it is being made the toast says that, and "is ready"
//     follows once it runs (core when-runs.ts, said by the shell on whatever page the person is by then). It offers Make
//     current unless the computer is the current one already; one that runs at the proof and that the person has made the
//     current computer since is said to be that. A computer in any other state gets no toast: its card says how it stands.
//   - A mark is used once (taken by afterProof) and is kept only in memory, per account, project and name.
import { capture, chooseComputer, computerChoiceRev, computersPage, computersPageOf, computerStanding, noComputerChosen, pickComputer, queryClient, whenRuns, type ComputerRow, type Ctx } from '@core';
import { showToast } from '@kit';

export interface PressMark {
  readonly account: string | null;
  readonly realm: string;
  readonly rev: number;
  /** The person had chosen All computers (remembered as no computer). */
  readonly none: boolean;
  /** The realm was known to hold no computer at the press. */
  readonly empty: boolean;
}

export interface Made { readonly project: string; readonly name: string }

type T = (k: 'said.current' | 'first.making' | 'first.ready' | 'menu.makeCurrent.short' | 'computer.thisStart', v?: Record<string, string>) => string;

const marks = new Map<string, PressMark>();
const keyOf = (account: string | null, m: Made) => `${account ?? ''}\u0000${m.project}\u0000${m.name}`;

/** Whether the realm shown is known to hold no computer (see the contract). */
export function knownEmpty(): boolean {
  const c = capture();
  const st = queryClient.getQueryState(computersPage.key(undefined));
  if (!st || st.status !== 'success' || st.data === undefined) return false;
  try {
    const p = computersPageOf(st.data);
    return p.complete && !p.rows.some((r) => inRealm(r, c.realm));
  } catch {
    return false;
  }
}

function inRealm(r: unknown, realm: string): boolean {
  const row = r as ComputerRow;
  if (!row || typeof row.id !== 'string' || !row.id) return false;
  return pickComputer([row], { realm, remembered: row.id }) === row;
}

/** Captures the press of this create (see the contract). */
export function markPress(made: Made): PressMark {
  const c = capture();
  const m: PressMark = { account: c.account, realm: c.realm, rev: computerChoiceRev(), none: noComputerChosen(), empty: knownEmpty() };
  marks.set(keyOf(c.account, made), m);
  return m;
}

/** What afterProof did with the row: chose it, found it current already, left the choice to the person (ready), or nothing (no
 *  listed row). */
export type ProofResult = 'chosen' | 'current' | 'ready' | 'none';

/** The create is proved: select the new computer, and say how it stands (see the contract). */
export async function afterProof(made: Made, t: T): Promise<ProofResult> {
  const at = capture();
  const key = keyOf(at.account, made);
  const mark = marks.get(key);
  marks.delete(key);
  const fresh = await computersPage.readFresh(undefined);
  const now = capture();
  if (!fresh || now.account !== at.account) return 'none';
  // Only usable rows are judged (the list keeps whatever the answer held; a malformed entry is skipped, as the shell does).
  const usable = (r: unknown): r is ComputerRow & { name: string } =>
    !!r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string' && typeof (r as { name?: unknown }).name === 'string';
  const row = (fresh.data.rows as readonly unknown[]).find((r) => usable(r) && r.name === made.name && r.project_id === made.project && inRealm(r, now.realm)) as (ComputerRow & { name: string }) | undefined;
  if (!row) return 'none';
  const shown = now.target?.container.id;
  const ok = !!mark && mark.account === now.account && mark.realm === now.realm && mark.rev === computerChoiceRev() && !mark.none && mark.empty && (!shown || shown === row.id);
  if (ok) chooseComputer(row, { auto: true });
  const result = ok ? 'chosen' : shown === row.id ? 'current' : 'ready';
  const standing = computerStanding(row);
  if (standing === 'starting') {
    showToast({ title: t('first.making', { name: row.name }), tone: 'info' });
    whenRuns<ComputerRow & { name?: unknown }>(now.account, row.id, (r, from) => sayReady({ ...r, name: typeof r.name === 'string' && r.name ? r.name : row.name }, t, from));
  } else if (standing === 'running') {
    if (result === 'current') showToast({ title: t('said.current', { name: row.name }), tone: 'ok' });
    else sayReady(row, t, now);
  }
  return result;
}

/** A copy is proved: the same words as for a new computer, and only in the account it was sent from (`from`, noted before
 *  the wait). The list may not show the copy yet, or its read failed: it was taken on, so it is still said to be being
 *  made, and "is ready" follows by the id its answer named. */
export async function afterCopy(made: Made, t: T, from: { readonly account: string | null; readonly id?: string | null }): Promise<void> {
  const here = () => capture().account === from.account;
  if (!here()) return;
  const result = await afterProof(made, t).catch(() => 'none' as const);
  if (result !== 'none' || !here()) return;
  showToast({ title: t('first.making', { name: made.name }), tone: 'info' });
  if (from.id) whenRuns<ComputerRow>(from.account, from.id, (r, shown) => sayReady({ ...r, name: made.name }, t, shown));
}

/** "Is ready", for a computer the list shows running, with Make current unless it is the current one already. Make current is
 *  the person's choice, but only in the account and realm whose list showed it running (`from`): after a switch away from there
 *  nothing is said and a press does nothing (the row belongs to the earlier context). */
function sayReady(row: ComputerRow & { name: string }, t: T, from: Ctx): void {
  const title = t('first.ready', { name: row.name || t('computer.thisStart') });
  if (capture().target?.container.id === row.id) { showToast({ title, tone: 'ok' }); return; }
  showToast({ title, tone: 'ok', action: { from, label: t('menu.makeCurrent.short'), onAction: () => {
    const c = capture();
    if (c.account === from.account && c.realm === from.realm) chooseComputer(row);
  } } });
}

/** Marks dropped (tests). */
export function resetFirstPick(): void { marks.clear(); }
