// All addresses for the left menu, own domains and free ones from Hoody, each once: what needs a look first, with its reason, then
// the own domains, then the free ones, in the page's order and words. Loaded, and read, only while the page is open, from the
// lists the page itself reads. Null: the list did not come (yet).
import { useGo, useSearchParam, useShellData, useStrings, useSubPath, type Translate } from '@kit';
import { computerHref } from '@core';
import { useAddresses } from './addresses/data';
import { useAddressesShown } from './addresses/limits';
import { shownOf } from './addresses/logic';
import addressStrings from './addresses/strings.en.json';
import { noteOf, type ComputerRow } from './addresses/words';
import { links as supportLinks } from '../support/links';
import { useDomains } from './data';
import { links } from './links';
import { attentionRank } from './logic';
import { ofDomain, ofFree, ofShort, orderOf, type Held } from './parts/answers';
import { formatDay } from './parts/common';
import { useAddressEntries } from './parts/entries';
import { useShortNames } from './shortNames';
import strings from './strings.en.json';

/** The page's lamps: only what needs the person is 'waiting'; one still on its way (registering, getting ready) is 'soon'. */
const stateOf = (r: Held) => r.answer === 'on' ? 'running' : r.answer === 'none' ? 'stopped' : r.tone === 'danger' ? 'failed' : r.tone === 'warn' ? 'waiting' : r.tone === 'info' ? 'soon' : undefined;

/** The worst first: stopped, then paused, then expired, then what waits. */
const urgent = (r: Held): number => r.tone === 'danger' ? 0
  : r.d ? (r.d.holds.length || r.d.verification?.status === 'suspended' ? 1 : r.d.expiresAt && Date.parse(r.d.expiresAt) <= Date.now() ? 2 : 3) : r.a && shownOf(r.a) === 'suspended' ? 1 : 3;

/** Why it needs a look: `row` in few words that stand alone, `card` what its state there does not say yet. */
function reasonOf(t: Translate<typeof strings>, r: Held, date: string, note: string): { row: string; card: string } {
  const { d } = r;
  if (!d) return { row: r.word, card: note };
  if (r.word === t('portfolio.dns')) return { row: r.word, card: t('menu.dnsWhy') };
  const held = d.holds.map((h) => h.kind);
  if (d.verification?.status === 'suspended' || held.includes('verification')) return { row: t('menu.pausedMail'), card: t('holdName.verification') };
  if (held.includes('abuse')) return { row: t('menu.pausedReport'), card: t('holdName.abuse') };
  if (held.includes('registry')) return { row: t('menu.pausedRegistry'), card: t('holdName.registry') };
  if (r.word === t('portfolio.email') && d.verification?.deadlineAt) return { row: t('menu.confirmBy', { date: formatDay(d.verification.deadlineAt) }), card: date };
  return { row: date && (r.word === t('status.expired') || r.word === t('portfolio.due')) ? date : r.word, card: '' };
}

/** Until when an own domain is paid, and whether it renews; each only where it is known. */
function paidOf(t: Translate<typeof strings>, r: Held): { label: string; value: string }[] {
  const { d } = r;
  if (!d?.expiresAt) return [];
  if (d.status !== 'active' || Date.parse(d.expiresAt) <= Date.now()) return [{ label: t('menu.paid'), value: formatDay(d.expiresAt) }];
  const n = d.renewal;
  const renews = !n || n.movedAway ? '' : n.autoRenew === false ? t('no') : n.willRenew && n.renewsAt ? t('menu.renewsItself', { date: formatDay(n.renewsAt) }) : '';
  return [{ label: t('menu.paid'), value: formatDay(d.expiresAt) }, ...(renews ? [{ label: t('menu.renews'), value: renews }] : [])];
}

export function useMenuRows() {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const go = useGo();
  const entries = useAddressEntries();
  const { shown, pending } = useAddressesShown();
  const free = useAddresses(null, shown);
  const own = useDomains();
  const short = useShortNames();
  const { computers: known } = useShellData();
  const [sub] = useSubPath(links.list);
  const [address] = useSearchParam('address');
  // An address that is open stands in the free ones: until they are read nobody can say which row it is.
  if (!own.data || (address && (pending || (shown && !free.data && free.isPending)))) return null;
  // The menu's own computers: their state is said only where it is known.
  const computers = known.map((c) => ({ id: c.id, name: c.name, status: c.state ?? (c.running === undefined ? undefined : c.running ? 'running' : 'stopped') }));
  const here = sub === 'addresses' ? (address ? `${links.addresses}?address=${encodeURIComponent(address)}` : undefined) : sub && links.domain(sub);
  const all = [...(shown ? free.data ?? [] : []).map((x) => ofFree(t, a, x, computers)), ...(short.data ?? []).map((x) => ofShort(t, x, computers)), ...own.data.map((d) => ofDomain(t, d, computers))]
    // Those that ended stay on the page, behind its filter.
    .filter((r) => r.answer !== 'ended');
  const domains = new Set(all.flatMap((r) => r.a?.domain ?? []));
  const domain = domains.size === 1 ? [...domains][0] ?? '' : '';
  const byId = new Map<string, ComputerRow>(computers.map((c) => [c.id, { id: c.id, name: c.name, running: c.status === 'running', off: c.status !== undefined && c.status !== 'running', project: '', server: undefined, color: null }]));
  return all.sort((x, y) => (x.answer === 'look' && y.answer === 'look' ? urgent(x) - urgent(y) : 0) || orderOf(x, attentionRank) - orderOf(y, attentionRank))
    .map((r) => {
      const state = stateOf(r);
      const { behind, issue } = r;
      const kind = r.d ? t('adr.kind.own') : r.kind;
      const date = r.d && r.kind !== kind ? r.kind : '';
      // The page counts by the same answer, so both say the same number.
      const look = r.answer === 'look';
      const reason = look ? reasonOf(t, r, date, (r.a && noteOf(a, r.a, byId)) ?? '') : { row: r.word, card: '' };
      const stopped = !!r.a && shownOf(r.a) === 'frozen';
      const sel = behind?.sel;
      // The free addresses share one domain: their group's title says it, and each row only its own word.
      const first = domain && r.a && r.a.host === `${r.a.label}.${domain}` ? r.a.label : undefined;
      // Online says its lamp; the line says where.
      const where = behind ? (r.answer === 'on' || r.answer === 'unsure' ? behind.name : `${behind.name} · ${r.word}`) : r.answer === 'none' ? r.instead : r.word;
      return {
        key: r.id, name: first ?? r.name, domain: first === undefined ? '' : domain, whole: r.name, href: r.href, current: r.href === here, ...(state ? { state } : {}),
        group: look ? 'look' as const : r.d ? 'own' as const : 'free' as const,
        says: look ? reason.row : where,
        word: r.word, kind, paid: paidOf(t, r), reason: reason.card,
        computer: r.a?.computerId ?? r.short?.computer ?? r.d?.point?.computerId ?? null, computerName: behind?.name ?? '', opens: behind?.what ?? '',
        url: r.url && (r.answer === 'on' || r.answer === 'unsure') ? r.url : null, visit: t('adr.visitShort'),
        // Its computer does not run: the button starts it.
        asleep: look && !!behind?.off && !issue,
        ...(issue ? { fix: { label: issue.action, href: r.href + (issue.route ?? '') } } : stopped ? { fix: { label: t('menu.support'), href: supportLinks.newTicket } }
          : r.word === t('portfolio.dns') ? { fix: { label: t('home.dns'), href: `${r.href}?tab=dns` } } : {}),
        // The row opens it already. The way to its computer stands here, so no row needs an arrow for it.
        menu: [...entries(r).filter((x) => x === '-' || !x.rowOpen), ...(sel ? [{ id: 'computer', label: t('row.open', { name: behind.name }), icon: 'computer' as const, onAction: () => go(computerHref(sel)) }] : [])],
      };
    });
}

/** The menu's older group of free addresses alone: they stand in the one list above now, so it is empty. */
export const useAddressRows = (): null => null;
