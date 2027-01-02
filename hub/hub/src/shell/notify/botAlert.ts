// The Bot waiting alert: once in the shell (live.tsx mounts BotAlertRunner), off core's Bot lists (useBotWaits), so it
// works on every page, and while the tab is hidden (botWatch.ts: one hidden tab reads on, only while alerts are on).
//
// Contract, in plain words:
//   - What waits is compared computer by computer, thing by thing (an approval by its gate, a Bot's tasks by how many wait, a
//     chat app by how many groups ask): a new thing, or one more task or group, since that computer's last answer alerts. A
//     failed list says nothing.
//   - Never an alert for what a shown tab finds at its first look at a computer (the Hub opened, another account or realm),
//     nor for what its first look after being shown again finds while the person is at it: the page itself shows it. A hidden tab's first look is no
//     such thing: what it finds is said, unless a tab said or showed it before. While alerts are off nothing is
//     written down; once they are on, what was seen until then is.
//   - One alert per thing that waits, whichever tab finds it: every tab writes down what it found (said or seen), and what
//     is written down is never said again. An approval keeps its line; a line with a number (tasks, a chat app) follows it down
//     when fewer ask, so the next one alerts. At most SAID_RING lines per account, ids only, removed at sign-out.
//   - A message of a Bot that nobody has seen is such a thing too, by its place in the Bot's log: only a later one alerts again.
//   - Things found together make one alert, with fixed words (never a Bot's name, question or message): that a Bot waits, where
//     one does. notifyAlert does nothing unless alerts are on and the tab is away; a hidden tab also says nothing while another Hub tab is shown, and finds
//     the thing again at its next look, in case that tab closed before it saw it.
import { useEffect, useRef, useState } from 'react';
import { useCore } from '@core';
import { hostEnv } from '@core/host-env';
import { type BotWaits, currentStatus, isAway, readList, setChoice, SHOWN_RING as SAID_RING, useBotWaits } from '@core/shell';
import { useStrings } from '@kit/strings';
import strings from '../strings.en.json';
import { notifyAlert } from './alert';
import { otherHubShown, startBotWatch, watchName, type Watching } from './botWatch';
import { useShownUid } from './uid';

const SAID_LOCK = 'hub-bot-said';
/** How long after the page is shown again its window may still be without the focus of a person who is coming back to it. */
export const FOCUS_GRACE_MS = 400;

/** What waits now and did not in the same computer's last answer, each as `<identity>=<how many>`. */
export function newWaits(was: BotWaits | undefined, now: BotWaits): string[] {
  const out: string[] = [];
  for (const [id, n] of now.states) if (n > (was?.states.get(id) ?? 0)) out.push(`${id}=${n}`);
  return out;
}

/** `<identity>=<how many>`, read back. */
function partsOf(thing: string): { id: string; n: number } {
  const eq = thing.lastIndexOf('=');
  return { id: thing.slice(0, eq), n: Number(thing.slice(eq + 1)) };
}

/** The written-down list after one answer. A line is the time of the answer that found it, a space, then `<identity>=<how
 *  many>`, one per identity. A line that counts (a Bot's tasks, a chat app) takes a newer answer's lower number, and goes at
 *  none, when that answer lists its Bot; `found` is added; `unsaid` = what of `found` was not written down with this number or a higher one. */
export function writeDown(said: readonly string[], now: BotWaits, found: readonly string[]): { said: string[]; unsaid: string[] } {
  const lines = new Map<string, { at: number; n: number }>();
  for (const line of said) {
    const gap = line.indexOf(' ');
    const { id, n } = partsOf(line.slice(gap + 1));
    const when = Number(line.slice(0, gap));
    const part = id.split('~');
    const counts = /^(?:chat|tasks):/.test(part[3] ?? '') && now.bots.has(part.slice(0, 3).join('~'));
    const left = counts && when < now.at ? Math.min(n, now.states.get(id) ?? 0) : n;
    if (left > 0) lines.set(id, { at: left < n ? now.at : when, n: left });
  }
  const unsaid = found.filter((f) => { const { id, n } = partsOf(f); return n > (lines.get(id)?.n ?? 0); });
  for (const f of unsaid) {
    const { id, n } = partsOf(f);
    lines.delete(id); // the newest lines are the last ones
    lines.set(id, { at: now.at, n });
  }
  return { said: [...lines].map(([id, l]) => `${l.at} ${id}=${l.n}`).slice(-SAID_RING), unsaid };
}

const isNews = (thing: string): boolean => (thing.split('~')[3] ?? '').startsWith('new:');

/** One for whatever the Bots have written: that of another computer takes the place of the one that stands. */
const NEWS_TAG = 'new';

/** Short and stable, so two tabs that say the same thing at the same moment replace each other's alert. */
function tagOf(thing: string): string {
  let h = 5381;
  for (let i = 0; i < thing.length; i++) h = ((h * 33) ^ thing.charCodeAt(i)) >>> 0;
  return `waiting:${h.toString(36)}`;
}

/** Reads and rewrites the list as one step across tabs; what was not written down before. */
async function claim(uid: string, now: BotWaits, found: readonly string[]): Promise<string[]> {
  const step = (): string[] => {
    const before = readList(uid, 'bots');
    const after = writeDown(before, now, found);
    const text = JSON.stringify(after.said);
    if (text !== JSON.stringify(before)) setChoice(uid, 'bots', text);
    return after.unsaid;
  };
  const locks = hostEnv().locks;
  return locks ? await locks.request(SAID_LOCK, { mode: 'exclusive' }, step) : step();
}

/** One computer's answer: writes down what it found and, unless `quiet`, says what no tab has said. False when it left that
 *  to another Hub tab, or `still` (alerts on, the same account and realm) ended meanwhile. */
async function tell(uid: string, watch: string, now: BotWaits, found: readonly string[], quiet: boolean, still: () => boolean, words: Record<'waits' | 'wrote', { title: string; body: string }>): Promise<boolean> {
  // Another Hub tab is shown: it reads by itself and says it, or shows it, there. Not written down here, so it still can.
  if (!quiet && found.length > 0 && !hostEnv().visible() && (await otherHubShown(watch))) return false;
  if (!still()) return false;
  const unsaid = await claim(uid, now, found);
  const waits = unsaid.find((x) => !isNews(x)), first = waits ?? unsaid[0];
  if (!quiet && first !== undefined && still()) await notifyAlert('bot', { ...(waits === undefined ? words.wrote : words.waits), tag: waits === undefined ? NEWS_TAG : tagOf(first), to: '/bots' });
  return true;
}

/** Offers a browser alert when something new waits on a Bot. `scope`: the account and realm the answers are of. */
export function useBotWaitingAlert(waits: readonly BotWaits[] | undefined, scope: string, uid: string | null, watch: string): void {
  const t = useStrings(strings);
  // `by`: each computer's last answer that was dealt with. What is left to another tab is not, so the next answer finds it again.
  // `off`: the computers whose last answer came while alerts were off.
  const seen = useRef<{ scope: string; by: Map<string, BotWaits>; off: Set<string> }>({ scope: '', by: new Map(), off: new Set() });
  const shownAt = useRef(0);
  // One answer after another: the next is compared only when the one before it is dealt with.
  const line = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => hostEnv().onVisibilityChange(() => { if (hostEnv().visible()) shownAt.current = Date.now(); }), []);
  useEffect(() => {
    if (seen.current.scope !== scope) seen.current = { scope, by: new Map(), off: new Set() };
    const mine = seen.current;
    if (!uid || !waits?.length) return;
    // Every draw brings all answers, also of hundreds of computers. One that was dealt with, with alerts on or off as they are now, is
    // left out here: asking whether they are on makes the browser look at the page's styles again, so it is asked once for all.
    const on = currentStatus(uid).state === 'on';
    const settled = (now: BotWaits): boolean => {
      const was = mine.by.get(now.computer);
      return !!was && (on ? was.at >= now.at && !mine.off.has(now.computer) : was.at === now.at && mine.off.has(now.computer));
    };
    const visible = hostEnv().visible();
    const front = !isAway();
    const still = (): boolean => seen.current === mine && currentStatus(uid).state === 'on';
    const step = async (now: BotWaits): Promise<void> => {
      if (settled(now)) return;
      if (!still()) { mine.by.set(now.computer, now); mine.off.add(now.computer); return; }
      const was = mine.by.get(now.computer);
      // Seen while alerts were off: written down now, as seen (and a chat app's old higher number goes).
      if (was && mine.off.delete(now.computer)) await claim(uid, was, newWaits(undefined, was));
      if (was && was.at >= now.at) return;
      // Just come back: a window gets its focus a moment after its page is shown (a switch of desktops).
      const grace = was && was.at < shownAt.current && !front && isAway() && hostEnv().visible() ? shownAt.current + FOCUS_GRACE_MS - Date.now() : 0;
      if (grace > 0) await new Promise((r) => setTimeout(r, grace));
      // In front when the answer came, or by now: the page shows it. After a first look, only to a person who is at it: come
      // back for a moment and gone on to another window, they have not seen what this first answer since then finds.
      const quiet = was ? was.at < shownAt.current && (front || !isAway()) : visible || hostEnv().visible();
      if (await tell(uid, watch, now, newWaits(was, now), quiet, still,
        { waits: { title: t('alert.botTitle'), body: t('alert.botBody') }, wrote: { title: t('alert.newTitle'), body: t('alert.newBody') } })) mine.by.set(now.computer, now);
    };
    for (const now of waits) if (!settled(now)) line.current = line.current.then(() => step(now)).catch(() => undefined);
  }, [waits, scope, uid, watch, t]);
}

/** Draws nothing: the shell's one watcher of waiting Bots. Only where the Hub is a web page (browser alerts). */
export function BotAlertRunner(): null {
  const core = useCore();
  const uid = useShownUid();
  const watch = watchName(core.account ?? '', core.realm);
  const [away, setAway] = useState<Watching>(false);
  useEffect(() => {
    if (!uid) return undefined;
    return startBotWatch(watch, { alertsOn: () => currentStatus(uid).state === 'on', onChange: setAway });
  }, [uid, watch]);
  useBotWaitingAlert(useBotWaits(away), `${core.account ?? ''}\u0000${core.realm}`, uid, watch);
  return null;
}
