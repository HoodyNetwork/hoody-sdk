// What the one field accepts, judged by its shape alone: a GitHub address, a command (it has a space or starts as a path),
// or a name to look for. Every way that fits is offered; the first is what Enter takes. Nothing is sent from here: each way
// opens the form or the search that has always done it.
import { githubKey } from '../../apps/links';
import { parseRun } from '../runwin/docker/docker.pure';

export type Way = { kind: 'github'; key: string } | { kind: 'command'; command: string } | { kind: 'image'; q: string; /** The whole `docker run` line it was read from. */ line?: string } | { kind: 'find'; q: string };

const ADDRESS = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:www\.)?github\.com(?:[/:?#]|$))/i;
const SHORT_REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const PATH = /^(?:\.{0,2}|~)\//;

/** A name with a version behind a colon ("redis:7"): only an image is written so. */
const TAGGED = /^([a-z0-9][a-z0-9._/-]*):[A-Za-z0-9_][A-Za-z0-9._-]*$/;
/** An image as the search knows it: without Docker's own host and without the tag. */
const imageName = (q: string): string => q.replace(/^docker\.io\//i, '').replace(TAGGED, '$1');

export function waysOf(text: string): { ways: Way[]; bad: boolean } {
  const q = text.trim();
  if (!q) return { ways: [], bad: false };
  const repo = githubKey(q);
  if (repo) return { ways: [{ kind: 'github', key: repo }], bad: false };
  if (ADDRESS.test(q)) return { ways: [], bad: true };
  const find: Way = { kind: 'find', q: imageName(q) };
  const command: Way = { kind: 'command', command: q };
  const docker = parseRun(q);
  if (docker) return { ways: [{ kind: 'image', q: docker.form.image, line: q }, command], bad: false };
  if (PATH.test(q)) return { ways: [command], bad: false };
  if (/\s/.test(q)) return { ways: [command, find], bad: false };
  if (TAGGED.test(q)) return { ways: [{ kind: 'image', q }, find], bad: false };
  const short = SHORT_REPO.test(q) ? githubKey(`github.com/${q}`) : null;
  return { ways: short ? [{ kind: 'github', key: short }, find] : [find, command], bad: false };
}
