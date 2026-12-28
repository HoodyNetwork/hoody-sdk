// linkPage.ts: the page of a port's link that a window beside a chat, an Add link and a stored Board may keep: path, query and
// fragment as the browser spells them. Pure, as linkRead.ts, and by its rules: an address with a sign-in, another address inside it, or
// a name that makes a program act has no page to keep. One more rule here, since this page is written into a Hub address and a stored
// Board: an address that holds a key or a personal value has none either. Whole, never cut: an address without a part of it is
// another page, so what can't be kept whole opens in a new tab.
//
// A key or a personal value is told by its name (a query value, or one in a fragment that holds name=value pairs), by the word before
// it in the path (/invite/...), or by its shape (a signed token, an e-mail address, a long run of letters and digits nobody types).
// Spelling can't name every one: a value that looks like an ordinary word or number passes. In doubt it does not.
import { linkPairs, readLink } from './linkRead';

/** The longest page kept (a stored Board's own limits are far wider). */
export const PAGE_MAX = 1024;

/** Names of keys, tokens, sign-in and personal values, lower case with `_`. */
const KEY_NAME = /(?:^|_)(?:token|secret|password|passwd|passphrase|passcode|pwd|pass|auth|authorization|jwt|sig|signature|credential|credentials|apikey|key|otp|sid|session|sess|session_id|sessionid|ticket|invite|invitation|nonce|csrf|xsrf|assertion|email|e_mail|mail|phone)$/;
/** The same written in one word (`accessToken`). */
const KEY_WORD = /(?:token|secret|password|apikey|accesskey|privatekey|secretkey|sessionid|signature|invitecode)$/;
/** The word before a value that is one person's: what follows it in a path opens something for whoever has the address. */
const KEY_PLACE = /^(?:invites?|invitations?|join|reset|(?:password|email)[-_]?(?:reset|confirm)|reset[-_]?password|verify|verification|confirm|activate|activation|magic(?:[-_]?link)?|unsubscribe|shared?|tokens?|auth|sso|callback)$/;
const SIGNED = /eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}/;
const MAIL = /[^\s@/?#&=]+@[^\s@/?#&=]+\.[a-z]{2,}/i;
/** The ids databases give rows: ordinary in an address. */
const ROW_ID = /^(?:[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const plain = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };

/** A value nobody types: a run of 16 or more letters and digits, both in it, that is no row's id. */
const looksDrawn = (v: string): boolean =>
  !ROW_ID.test(v) && v.split(/[^A-Za-z0-9]+/).some((run) => run.length >= 16 && !ROW_ID.test(run) && /[0-9]/.test(run) && /[A-Za-z]/.test(run));

/** The path's segments, and those of a fragment that is a path (`#/orders/12`). */
function places(u: URL): string[][] {
  const hash = u.hash.slice(1).split('?', 1)[0] ?? '';
  return [u.pathname, hash.includes('=') ? '' : hash].map((p) => p.split('/').filter(Boolean).map(plain));
}

/** Whether an address holds a key or a personal value (see above). */
function personal(u: URL): boolean {
  const pairs = linkPairs(u);
  const names = pairs.map(([k]) => k.trim().toLowerCase().replace(/-/g, '_').replace(/(?:\[\])+$/, ''));
  if (names.some((n) => KEY_NAME.test(n) || KEY_WORD.test(n))) return true;
  // A one-time sign-in value comes back beside its state; a `code` alone is an ordinary word.
  if (names.includes('code') && names.includes('state')) return true;
  const all = plain(u.pathname + u.search + u.hash);
  if (SIGNED.test(all) || MAIL.test(all)) return true;
  if (pairs.some(([, v]) => looksDrawn(v))) return true;
  return places(u).some((parts) => parts.some((p, i) => looksDrawn(p) || (i > 0 && KEY_PLACE.test((parts[i - 1] ?? '').toLowerCase()))));
}

/** A page a port's window may keep: from `/` on, in the browser's own spelling, on whatever origin it is joined to. */
export function portPageOk(page: unknown, port: number): page is string {
  if (typeof page !== 'string' || page.length > PAGE_MAX || !page.startsWith('/')) return false;
  // Read on a local address of that port: linkRead knows the names one port alone acts on.
  const origin = `http://localhost:${port === 80 ? '' : port}`.replace(/:$/, '');
  let u: URL;
  try { u = new URL(origin + page); } catch { return false; }
  if (u.origin !== origin || u.pathname + u.search + u.hash !== page || page.startsWith('//')) return false;
  const read = readLink(u.href, { proxy: '', origin: '' });
  return !!read && !read.bare && !personal(u);
}

/** The page of a link to a port, or null when it may not be kept (a key or a personal value in it, a sign-in, another address, an
 *  acting name, too long). */
export function pageOfLink(href: string, port: number): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username !== '' || u.password !== '') return null;
  const page = u.pathname + u.search + u.hash;
  return portPageOk(page, port) ? page : null;
}
