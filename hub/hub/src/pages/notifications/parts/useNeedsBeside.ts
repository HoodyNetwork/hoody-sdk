// What needs the person and is no notice of this page: a computer that failed, and what Billing says is due. The shell reads
// both once for the whole Hub (shell/needNotices.tsx); this page takes its answer, so every place counts the same.
import { computerSel } from '@core';
import { usePageLink, useShellData, useStrings, type PixelSignName } from '@kit';
import { links as computerLinks } from '../../computers/links';
import strings from '../strings.en.json';

interface Pay { text: string; href: string }
/** The shell's fields, also while this page stands in a Hub whose shell does not have them yet. */
type Told = ReturnType<typeof useShellData> & { needNotices?: readonly { id: string }[]; due?: Pay & { also?: Pay }; dueUnknown?: boolean };

export interface Beside { key: string; sign: PixelSignName; name: string; line: string; href: string; go: string }

/** `rows`: what gets a row of its own. `unknown`: Billing could not be
 *  read, so nobody can say that nothing is due. `own`: the notices that have one too; undefined while the shell does not say. A notice
 *  that needs the person and is not in it tells of one of the rows, so it stands in the list. */
export function useNeedsBeside(): { rows: readonly Beside[]; own: readonly string[] | undefined; unknown: boolean } {
  const t = useStrings(strings);
  const { computers, needNotices, due, dueUnknown } = useShellData() as Told;
  const page = usePageLink('computers');
  const failed = needNotices && page ? computers.filter((c) => c.state === 'failed' || c.state === 'expired') : [];
  const pays = due ? [due, ...(due.also ? [due.also] : [])] : [];
  return {
    rows: [
      ...failed.map((c): Beside => ({ key: `pc:${c.id}`, sign: 'computer', name: c.name, line: t(c.state === 'expired' ? 'needs.pcExpired' : 'needs.pcFailed'), href: computerLinks.item(computerSel(c)), go: t('action.openNamed', { name: c.name }) })),
      ...pays.map((p, i): Beside => ({ key: `pay:${i}`, sign: 'wallet', name: t('needs.pay'), line: p.text, href: p.href, go: t('action.subscriptions') })),
    ],
    own: needNotices?.map((n) => n.id),
    unknown: dueUnknown === true,
  };
}
