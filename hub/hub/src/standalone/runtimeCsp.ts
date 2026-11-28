// runtimeCsp.ts: the one-file Hub's second Content-Security-Policy, which narrows where the Hub may connect and what it
// may frame to the Hoody it is signed in to.
//
// Contract:
//   - The file's own policy (hub:build-single, scripts/build-single-assemble.ts buildCsp) has to allow any https and wss
//     destination: the Hoody's hosts are known only at run time. This adds a second `<meta http-equiv=
//     "Content-Security-Policy">` to <head>. A browser enforces every policy a page carries, so a second one can only
//     narrow the first, never widen it.
//   - It holds connect-src and frame-src only. No default-src, script-src or style-src: those would block the hashed
//     inline scripts and the blob: worklets. Pictures need nothing here: the file's policy already allows data: and blob:
//     only.
//   - Its sources come from the stored record {origin, realmApiDomain, proxyDomain}, the same values the Hub builds its
//     addresses from (core/session.ts realmDomain, core/hosts.ts proxyDomain):
//       connect-src: the API origin; `https://*.<realm API domain>`; `https://*.<family>` and `wss://*.<family>` for
//       each family of the proxy domain (core/hosts.ts familyDomains: `computers.x` and `containers.x`).
//       frame-src: `https://*.<family>` for each family.
//     A value that is not a plain origin or host name is left out, never written into the policy. A directive with no
//     source left reads 'none'.
//   - Added only where the Hub itself loads (entry.tsx, the 'app' path, right before app/main is imported), never on the
//     sign-in screen: a policy can never be widened afterwards, and a page opened as a file signs in and then opens the
//     Hub in place. Added once per page; a second call changes nothing.
import { familyDomains } from '@core/hosts';
import type { StandaloneApi } from '@core/origin';

/** A host name: lower-case labels of letters, digits and inner hyphens, at least two labels, 253 characters at most. */
const HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
/** An API origin this file may name (shared.js checkApiOrigin's shapes): https on a host name, or this machine over http. */
const ORIGIN_RE = /^(?:https:\/\/[a-z0-9.-]+|http:\/\/(?:localhost|127\.0\.0\.1))(?::[1-9][0-9]{0,4})?$/;
/** Marks the policy this module added. */
const MARK = 'data-hx-csp';

const hostOk = (v: string): boolean => v.length <= 253 && HOST_RE.test(v);

function originOk(v: string): boolean {
  if (!ORIGIN_RE.test(v)) return false;
  const host = v.replace(/^https?:\/\//, '').replace(/:[0-9]+$/, '');
  return v.startsWith('http://') || hostOk(host);
}

/** The proxy domain's families, each a checked host name; [] for none or a malformed value. */
function families(proxyDomain: string): string[] {
  return hostOk(proxyDomain) ? familyDomains(proxyDomain).filter(hostOk) : [];
}

const directive = (name: string, sources: readonly string[]): string => `${name} ${sources.length > 0 ? sources.join(' ') : "'none'"}`;

/** The policy text for a stored record. */
export function runtimePolicy(api: StandaloneApi): string {
  const fam = families(api.proxyDomain);
  const connect = [
    ...(originOk(api.origin) ? [api.origin] : []),
    ...(hostOk(api.realmApiDomain) ? [`https://*.${api.realmApiDomain}`] : []),
    ...fam.flatMap((d) => [`https://*.${d}`, `wss://*.${d}`]),
  ];
  return [directive('connect-src', connect), directive('frame-src', fam.map((d) => `https://*.${d}`))].join('; ');
}

/**
 * Adds the policy to the page's <head>, once: 'added', or 'present' when this page already carries it (the first one
 * stays, whatever record is passed later). The content is set before the element is inserted: a browser reads a policy
 * meta when it is inserted, never after.
 */
export function applyRuntimeCsp(api: StandaloneApi, doc: Document = document): 'added' | 'present' {
  if (doc.head.querySelector(`meta[${MARK}]`)) return 'present';
  const meta = doc.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = runtimePolicy(api);
  meta.setAttribute(MARK, '');
  doc.head.appendChild(meta);
  return 'added';
}

/** `load` with the policy added first: the Hub's import never starts before the policy is in the page. */
export function withRuntimeCsp<T>(api: StandaloneApi, load: () => Promise<T>, doc?: Document): () => Promise<T> {
  return () => {
    applyRuntimeCsp(api, doc);
    return load();
  };
}
