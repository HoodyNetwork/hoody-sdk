// A link to a skill, read: what it asks the agent for. Nothing here fetches anything. The agent gets skills from one place, the
// Skill Hub (skills.sh), by a source ("owner/repo" on GitHub, or a domain) and the skill's id there. It takes no branch and no
// folder: a link's folder gives the id to try, and the branch is only kept to say that it was not asked for. Everything else a link
// carries (a query, a key, a name before the @) is dropped here and never sent or shown.
import type { HubHit, HubRef } from './logic';

/** The one hub the agent knows. */
export const HUB_PROVIDER = 'skills.sh';

export type SkillLink =
  /** No link at all. */
  | { k: 'none' }
  /** One skill. `path`: its folder in the repository, as the link says; `branch`: one that is not the usual one. */
  | { k: 'skill'; ref: HubRef; path?: string; branch?: string }
  /** A place with one or more skills. */
  | { k: 'source'; source: string; branch?: string }
  /** A link nothing can be got from: `host` where nothing is fetched from, `file` a file that is no SKILL.md, `page` no repository. */
  | { k: 'bad'; why: 'host' | 'file' | 'page'; host: string };

const NONE: SkillLink = { k: 'none' };
const GITHUB = 'github.com', RAW = 'raw.githubusercontent.com', HUB = 'skills.sh';
/** Hosts understood without "https://" too. */
const SHORT = new RegExp(`^(?:www\\.)?(?:github\\.com|raw\\.githubusercontent\\.com|skills\\.sh)(?:/|$)`, 'i');
/** Where code is kept, but the Skill Hub does not fetch from. */
const OTHER_CODE = new Set(['gitlab.com', 'bitbucket.org', 'codeberg.org', 'gist.github.com', 'dev.azure.com', 'gist.githubusercontent.com']);
const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^(?!\.{1,2}$)[A-Za-z0-9_.-]{1,100}$/;
/** A skill's id: one folder name. */
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
/** A repository's usual branches: nothing to say about them. */
const USUAL = new Set(['main', 'master', 'HEAD']);
const MAX = 2048;

const isSkillFile = (name: string | undefined): boolean => name?.toLowerCase() === 'skill.md';
const branchOf = (name: string | undefined): { branch?: string } => (name && !USUAL.has(name) ? { branch: name } : {});

function parts(url: URL): string[] | null {
  try {
    return url.pathname.split('/').filter((x) => x !== '').map((x) => decodeURIComponent(x));
  } catch {
    return null;
  }
}

/** The skill in a folder of a repository; the repository itself for its top folder. */
function inFolder(source: string, branch: string | undefined, folder: readonly string[], host: string): SkillLink {
  const id = folder[folder.length - 1];
  if (id === undefined) return { k: 'source', source, ...branchOf(branch) };
  if (!ID.test(id)) return { k: 'bad', why: 'file', host };
  return { k: 'skill', ref: { provider: HUB_PROVIDER, source, skillId: id }, path: folder.join('/'), ...branchOf(branch) };
}

function onGitHub(p: readonly string[], host: string): SkillLink {
  const [owner = '', name = '', kind, branch, ...rest] = p;
  const repo = name.replace(/\.git$/i, '');
  if (!OWNER.test(owner) || !REPO.test(repo)) return { k: 'bad', why: 'page', host };
  const source = `${owner}/${repo}`;
  if (kind === 'tree') return inFolder(source, branch, isSkillFile(rest[rest.length - 1]) ? rest.slice(0, -1) : rest, host);
  if (kind === 'blob') return isSkillFile(rest[rest.length - 1]) ? inFolder(source, branch, rest.slice(0, -1), host) : { k: 'bad', why: 'file', host };
  return { k: 'source', source };
}

function onHub(p: readonly string[], host: string): SkillLink {
  // skills.sh/site/<domain>/<skill>: a website's skill.
  if (p[0] === 'site' && p[1] !== undefined && DOMAIN.test(p[1].toLowerCase())) return fromSource(p[1].toLowerCase(), p[2]);
  const [owner = '', repo = '', id] = p;
  if (!OWNER.test(owner) || !REPO.test(repo)) return { k: 'bad', why: 'page', host };
  return fromSource(`${owner}/${repo}`, id);
}

const fromSource = (source: string, id: string | undefined): SkillLink =>
  id !== undefined && ID.test(id) ? { k: 'skill', ref: { provider: HUB_PROVIDER, source, skillId: id } } : { k: 'source', source };

/** What a typed or pasted text asks for. */
export function skillLink(text: string): SkillLink {
  const said = text.trim();
  if (said === '' || said.length > MAX || /\s/u.test(said)) return NONE;
  const whole = /^https?:\/\//i.test(said) ? said : SHORT.test(said) ? `https://${said}` : '';
  if (whole === '') return NONE;
  let url: URL;
  try { url = new URL(whole); } catch { return NONE; }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === '') return NONE;
  // An address on this machine or this network, a port, a sign-in in the link: the Skill Hub reaches none of them.
  if (url.port !== '' || url.username !== '' || url.password !== '' || !DOMAIN.test(host) || OTHER_CODE.has(host)) return { k: 'bad', why: 'host', host };
  const p = parts(url);
  if (!p) return { k: 'bad', why: 'page', host };
  if (host === GITHUB) return onGitHub(p, host);
  if (host === RAW) {
    // raw.githubusercontent.com/<owner>/<repo>/<branch>/<path>, the branch also as refs/heads/<branch>.
    const [owner = '', repo = '', ...rest] = p;
    return onGitHub([owner, repo, 'blob', ...(rest[0] === 'refs' ? rest.slice(2) : rest)], host);
  }
  if (host === HUB) return onHub(p, host);
  if (p[0] === '.well-known' && (p[1] === 'agent-skills' || p[1] === 'skills') && p[2] !== undefined && p[2] !== 'index.json') return fromSource(host, p[2]);
  return { k: 'source', source: host };
}

/** Whether a text is a link, also one nothing can be got from (that is then said). */
export const isSkillLink = (text: string): boolean => skillLink(text).k !== 'none';

/** The found skills of one source (GitHub tells no capitals apart): the agent cannot list a source, its search is asked for the name. */
export const hitsOf = (hits: readonly HubHit[], source: string): HubHit[] => hits.filter((h) => h.ref.source.toLowerCase() === source.toLowerCase());

/** The folder the package was read from, when the link named another one; '' where it is the same or not known. A branch with "/" in
 *  its name leaves its rest before the folder: the end decides. */
export function folderNote(path: string | undefined, origin: string): string {
  const read = /^https:\/\/github\.com\/[^/]+\/[^/]+\/tree\/[^/]+\/(.+?)\/?$/.exec(origin)?.[1];
  if (path === undefined || read === undefined) return '';
  return `/${path}`.endsWith(`/${read}`) ? '' : read;
}
