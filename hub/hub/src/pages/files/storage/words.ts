// The words of a storage: its kind's name, its fields' labels and help, and the values a form starts with. Storage's list, the Add
// storage window and the Files page read them here.
import { useStrings } from '@kit';
import { SECRET_KEYS, choiceOf, providerOf, type Choice, type Field, type ProviderId } from './providers';
import strings from './strings.en.json';

export type T = ReturnType<typeof useStrings<typeof strings>>;
export type Key = keyof typeof strings;
const PROV_LABEL = {
  s3: 'prov.s3', sftp: 'prov.sftp', webdav: 'prov.webdav', mega: 'prov.mega', smb: 'prov.smb', ftp: 'prov.ftp',
  drive: 'prov.drive', dropbox: 'prov.dropbox', onedrive: 'prov.onedrive', pcloud: 'prov.pcloud', box: 'prov.box',
} as const satisfies Record<string, Key>;
type HandId = keyof typeof PROV_LABEL;
/** A generated field (f.label) speaks the openapi's words: the page's strings name only the hand-made fields. */
export const fieldLabel = (t: T, f: Field): string => f.label ?? t(`f.${f.key}` as Key);
export function fieldHelp(t: T, f: Field): string | undefined {
  if (f.label === undefined) return `f.${f.key}.help` in strings ? t(`f.${f.key}.help` as Key) : undefined;
  // A description that only says the label again ("Password." under Password) is none.
  const plain = (x: string) => x.trim().replace(/\.$/, '').toLowerCase();
  const parts = [f.hint && plain(f.hint) !== plain(f.label) ? f.hint : ''];
  if (f.default !== undefined && f.kind !== 'boolean') parts.push(t('f.default', { value: String(f.default) }));
  if (f.suggest?.length) parts.push(t('f.examples', { list: f.suggest.slice(0, 6).join(', ') }));
  return parts.filter(Boolean).join(' ') || undefined;
}
/** A provider's name: the page's words, a generated type's own name, or (connected elsewhere, unknown here) as it is. */
export const provName = (t: T, type: string): string => (type in PROV_LABEL ? t(PROV_LABEL[type as HandId]) : providerOf(type)?.label ?? type);
export const choiceLabel = (t: T, c: Choice): string => c.label ?? provName(t, c.type);
export const backendName =(t: T, type: string, user: string): string => (user ? t('row.name', { provider: provName(t, type), user }) : provName(t, type));
/** A choice's starting values: the fields' own (never a secret's), and an S3-compatible service's provider. */
export function initialValues(value: string): Record<string, string> {
  const c = choiceOf(value);
  const v: Record<string, string> = Object.fromEntries((providerOf(c?.type ?? value)?.fields ?? []).filter((f) => f.initial !== undefined && !SECRET_KEYS.includes(f.key)).map((f) => [f.key, f.initial as string]));
  if (c?.provider) v.provider = c.provider;
  return v;
}
/** What to read before dismissing a lost connect. Sign-in storage names no account, so the program tells it apart by its refresh
 *  token: adding it again with a new token makes a second entry. Other storage, sent again with the same details, keeps one. */
export const dismissBodyFor = (t: T, type: string): string =>
  providerOf(type)?.token ? t('held.dismissBodyToken', { name: provName(t, type) }) : t('held.dismissBodyConnect');
export const withoutSecrets = (v: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET_KEYS.includes(k)));
/** The storage a held connect was for. */
export const heldName = (t: T, held: Readonly<Record<string, unknown>>): string => backendName(t, String(held.type ?? ''), String(held.user ?? ''));
