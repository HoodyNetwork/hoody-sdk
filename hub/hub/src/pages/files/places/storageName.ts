// What a connected storage is called in a list: its service (or the name the person gave it), and what tells it apart from the
// others. The Files page and a computer's own page both ask here, so the same storage has the same name on both.
import type { useStrings } from '@kit';
import { namedByPerson, type Backend, type Mount } from '../storage/logic';
import type storageStrings from '../storage/strings.en.json';
import { provName } from '../storage/words';
import type strings from './strings.en.json';

const SHORT = { s3: 'service.s3', webdav: 'service.webdav', smb: 'service.smb' } as const;

/** `name`: the title. `which`: the account, the connection or the folder, in words; '' when the name says it all.
 *  `t`: the places' strings, `ts`: the storage's. */
export function storageName(t: ReturnType<typeof useStrings<typeof strings>>, ts: ReturnType<typeof useStrings<typeof storageStrings>>, b: Backend | undefined, m: Mount | undefined, bs: readonly Backend[], ms: readonly Mount[]): { readonly name: string; readonly which: string } {
  const service = (x: Backend): string => (x.type in SHORT ? t(SHORT[x.type as keyof typeof SHORT]) : provName(ts, x.type));
  const named = b && m && namedByPerson(m.label, b, provName(ts, b.type)) ? m.label : '';
  const base = b ? b.user || service(b) : '';
  // What tells it apart, in words: which connection of the same account, and which folder of the same connection.
  const twins = b ? bs.filter((x) => x.type === b.type && x.user === b.user) : [];
  // No account is known to tell two of one service apart: the names they were opened with do ("Google Drive", "Google Drive 2").
  if (b && m?.label && !b.user && twins.length > 1 && ms.filter((x) => x.label === m.label).length === 1) return { name: m.label, which: '' };
  const same = b && m ? ms.filter((x) => x.backend === b.id) : [];
  const conn = b && twins.length > 1 ? ts('row.nameId', { name: base, id: b.id.slice(-6) }) : named ? base : b?.user ?? '';
  const label = m && same.length > 1 && !named ? (m.label && same.filter((x) => x.label === m.label).length === 1 ? m.label : ts('row.nameId', { name: base, id: m.id.slice(-6) })) : '';
  return { name: named || (b ? service(b) : ts('pu.noStorage')), which: label && twins.length > 1 ? [conn, label].join(' · ') : label || conn };
}
