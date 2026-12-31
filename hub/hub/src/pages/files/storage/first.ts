// Which fields a kind of storage shows at once in the Add storage window, and in what order; the rest stand under More. The program's
// own list is by the alphabet (Azure would start with "Client ID").
// Compared with each service's page and code in rclone v1.76.0, the version our program ships: all 26 ask for what rclone needs.
// A line that starts with `page:` says what that service's page asks for and so why its fields stand as they do. Read only, not
// tried against the services themselves.
import { choiceOf, providerOf, type Field, type Provider, type ProviderId } from './providers';

const FIRST: Readonly<Record<ProviderId, readonly string[]>> = {
  // Exactly what the page asks for first.
  protondrive: ['username', 'password', '2fa'], gofile: ['access_token'], fichier: ['api_key'], internetarchive: ['access_key_id', 'secret_access_key'],
  ulozto: ['app_token', 'username', 'password'], pikpak: ['user', 'pass'], pixeldrain: ['api_key'], mailru: ['user', 'pass'], b2: ['account', 'key'],
  linkbox: ['email', 'password', 'token'], http: ['url'], opendrive: ['username', 'password'], quatrix: ['host', 'api_key'], netstorage: ['host', 'account', 'secret'],
  cloudinary: ['cloud_name', 'api_key', 'api_secret'], imagekit: ['endpoint', 'public_key', 'private_key'], filescom: ['site', 'username', 'password'],
  // page: account and key are one of several ways in; the others (SAS address, client ID) stand under More.
  azureblob: ['account', 'key'],
  // page: "This is required and is the name of the share to access."
  azurefiles: ['account', 'key', 'share_name'],
  // page: the zone has a default (pek3a), so it stands under More.
  qingstor: ['access_key_id', 'secret_access_key'],
  // page: the root folder is optional.
  filefabric: ['url', 'permanent_token'],
  // page: the tenant is needed by every sign-in address newer than v1.
  swift: ['auth', 'user', 'key', 'tenant'],
  // page: an account with a second factor also needs the token rclone config makes (auth_token, under More).
  seafile: ['url', 'user', 'pass'],
  // page: Koofr's own address is fixed (START); another one only for a service like it.
  koofr: ['endpoint', 'user', 'password'],
  // page: Apple asks for a second factor, which only `rclone config` can answer; it leaves the trust token (30 days) and the cookies.
  iclouddrive: ['apple_id', 'password', 'trust_token', 'cookies'],
  // page: `rclone config` makes the refresh token; without it nothing opens. The three keys are optional (rclone's own are used).
  sugarsync: ['refresh_token'],
};
/** Kinds whose first fields only `rclone config` can fill (it asks the service, with its second factor): the window says so above them. */
export const FROM_CONFIG: readonly ProviderId[] = ['iclouddrive', 'sugarsync'];
/** What stands in a field from the start, because there is one right answer for nearly everybody. */
export const START: Readonly<Record<ProviderId, Readonly<Record<string, string>>>> = { koofr: { endpoint: 'https://app.koofr.net' } };
/** The hand-made kinds: what is typed first there. */
const HAND: Readonly<Record<ProviderId, readonly string[]>> = {
  sftp: ['host', 'user', 'pass', 'key_pem', 'key_file_pass'], webdav: ['url', 'user', 'pass'], mega: ['user', 'pass', '2fa'], smb: ['host', 'user', 'pass'], ftp: ['host', 'user', 'pass'],
};
export const FIRST_KINDS: readonly ProviderId[] = Object.keys(FIRST);

/** Whether the token is the way in. Where the program requires other fields (Mail.ru: name and password), those are, and the token
 *  stands under More. OneDrive's required drive comes with its paste. */
export const byToken = (p: Provider | undefined): boolean => !!p?.token && (p.id === 'onedrive' || !p.fields.some((f) => f.required && f.key !== 'token'));

/** The fields of a choice: `main` at once, `more` folded. A required field is never folded, whatever the tables
 *  say; except OneDrive's drive, which comes with its one paste (oneDrivePaste) and stands under More for who has it apart. */
export function fieldsOf(choice: string): { main: Field[]; more: Field[] } {
  const c = choiceOf(choice);
  const p: Provider | undefined = c && providerOf(c.type);
  if (!c || !p) return { main: [], more: [] };
  const amazon = c.provider === 'AWS';
  const order = p.id === 's3'
    ? [...(c.provider ? [] : ['provider']), ...(amazon ? [] : ['endpoint']), 'access_key_id', 'secret_access_key', ...(amazon ? ['region'] : [])]
    : byToken(p) ? ['token'] : FIRST[p.id] ?? HAND[p.id];
  // The service was picked in step 1: it is sent, not asked again.
  const asked = p.fields.filter((f) => !(p.id === 's3' && f.key === 'provider' && c.provider));
  const at = (f: Field) => (order ? order.indexOf(f.key) : f.more ? -1 : 0);
  const shown = (f: Field) => (!!f.required && p.id !== 'onedrive') || at(f) >= 0;
  const rank = (f: Field) => (at(f) < 0 ? 99 : at(f));
  return { main: asked.filter(shown).sort((a, b) => rank(a) - rank(b)), more: asked.filter((f) => !shown(f)) };
}

/** OneDrive's three values out of one paste: what `rclone config show` prints for it. null: not all three are in it, or they stand
 *  there for more than one storage, and it is not guessed which one is meant. */
export function oneDrivePaste(text: string): { token: string; drive_id: string; drive_type: string } | null {
  const all = (key: string) => [...text.matchAll(new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(\\S.*?)[ \\t]*$`, 'gm'))].map((m) => m[1]!);
  const [token, id, type] = [all('token'), all('drive_id'), all('drive_type')];
  return token.length === 1 && id.length === 1 && type.length === 1 ? { token: token[0]!, drive_id: id[0]!, drive_type: type[0]! } : null;
}

/** The values as the connect body takes them: OneDrive's one paste taken apart. Any other text stays as it was typed, for
 *  connectBody to judge. */
export function sentValues(type: ProviderId, values: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  const parts = type === 'onedrive' ? oneDrivePaste(values.token ?? '') : null;
  return parts ? { ...values, ...parts } : values;
}
