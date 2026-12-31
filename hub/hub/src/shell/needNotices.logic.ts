// Each matter once: a notice that says what already has a row of its own under "Needs you" gets none beside it.

/** What a row of Billing is about: money that is missing, or a server that stops because its auto-renew is off. */
export type DueAbout = 'payment' | 'renew';
/** What Billing says must be done, the first matter first; `also`: money is missing too. Without `about` it is money. */
export interface Due { text: string; href: string; about?: DueAbout; also?: { text: string; href: string; about: DueAbout } }
export interface Told { id: string; title: string; line: string; about?: 'failed' | DueAbout }

/** Billing's rows, each with its matter. */
export function dueRows(due: Due | null | undefined): { text: string; href: string; about: DueAbout }[] {
  return due ? [{ text: due.text, href: due.href, about: due.about ?? 'payment' }, ...(due.also ? [due.also] : [])] : [];
}

/** Whether a row stands for this notice already: the failed computer its sentence begins with, or Billing's row on the same matter. */
export function isTold(n: Told, failed: readonly string[], due: Due | null | undefined): boolean {
  if (n.about === 'failed') return failed.some((name) => name !== '' && (n.line === name || n.line.startsWith(`${name} `)));
  return n.about !== undefined && dueRows(due).some((d) => d.about === n.about);
}

/** What needs the person and is no unread notice: failed computers and Billing's rows, less the notices that tell of them. With
 *  the unread ones it makes the bell's number, which is then what stands in its window. */
export function besideUnread(notices: readonly Told[], failed: readonly string[], due: Due | null | undefined): number {
  return failed.length + dueRows(due).length - notices.filter((n) => isTold(n, failed, due)).length;
}
