// A page file the terminal can load reads no browser global outside a `hostEnv().browserPage` guard on the same line.
// Strict globals catch such a read when a page mounts; this pins the ones a mount never reaches: a press handler, an
// effect after an open, a timer (Home's chips and welcome, Files' Open with, Scripts' Try
// it, Schedules' See output and a billing confirm each threw TERM_GLOBAL only after a key, some taking the page down).
//
// Counted per file: lines (comments aside) that name one of the READS below and do not say `browserPage`.
// Not scanned: tests, `.term` files, a web file that has a `.term` sibling, `.web.` files and fixtures (the terminal
// loads none of them), and a `.testkit.` file: helpers of the web tests (they import the test runner or the testing
// library and search the test document), which only a test file may import (pinned below).
// KNOWN holds today's counts: reads behind an earlier `browserPage` return, in code no terminal key reaches (see
// the rows below), pages/board's web parts (the terminal draws BoardView.term), or not swept (pages/ai). It only shrinks:
//   - a count above KNOWN: guard the new read (`hostEnv().browserPage === true && …`), use a hostEnv() seam
//     (onLifecycle, visible, openExternal, files), a ref instead of a document search, or kit openOutside;
//   - a count below KNOWN: lower the number here in the same change.
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = import.meta.dir;

const READS = new RegExp([
  String.raw`\b(?:requestAnimationFrame|cancelAnimationFrame|requestIdleCallback|getComputedStyle|matchMedia)\s*\(`,
  // Not a property of that name (`v.window.around`), and no file of it (`./window.module.css`).
  String.raw`(?<![.\w/])(?:document|navigator|window)\s*[.\[]`,
  String.raw`\bnew\s+(?:ResizeObserver|IntersectionObserver|MutationObserver)\b`,
  String.raw`\binstanceof\s+(?:HTML\w*Element|Element)\b`,
  String.raw`\btypeof\s+(?:window|document|navigator|ResizeObserver|IntersectionObserver|MutationObserver|matchMedia)\b`,
  String.raw`\bCSS\s*\.`,
].join('|'));

const KNOWN: Readonly<Record<string, number>> = {
  'account/parts/LockSheet.tsx': 2,
  'account/view.tsx': 1,
  'ai/auto/workflows/NewAsk.tsx': 2,
  // Imported by the AI pages' own tests only.
  'ai/faq.testing.ts': 1,
  'ai/parts/Default.tsx': 1,
  'ai/parts/Pane.tsx': 2,
  // Its effect returns in a terminal before openRowIn, the one place that reads them.
  'ai/parts/openRowKept.ts': 2,
  'apps/launch/FindPane.tsx': 7,
  // Behind its own terminal return (the terminal draws the table alone, with no row handlers).
  'apps/launch/LaunchList.tsx': 1,
  // Not a global: a billing document in a field named `document`.
  'billing/documents/logic.ts': 1,
  'billing/parts/Funds.tsx': 1,
  // Its focus effect returns in a terminal first; the other two return on OVERVIEW_FIRST (overviewOrder.term: false).
  'billing/servers/View.tsx': 8,
  // The wallet landing's effect returns in a terminal first.
  'billing/frame.tsx': 6,
  'billing/widget.tsx': 1,
  'board/broadcast/Broadcast.tsx': 17,
  'board/broadcast/useBroadcast.ts': 1,
  'board/options/Panel.tsx': 2,
  'board/options/Rows.tsx': 1,
  'board/parts/Chips.tsx': 4,
  'board/parts/ConvTile.tsx': 1,
  'board/parts/Frame.tsx': 1,
  // useMoreBelow: its effect returns on `hostEnv().browserPage !== true` before the observers and the frame calls.
  'board/parts/FrameBody.tsx': 4,
  'board/parts/NotesNew.tsx': 2,
  'board/parts/Picker.tsx': 7,
  'board/parts/Strip.tsx': 18,
  // Web board only (imported by BoardView.tsx and Chips.tsx; the terminal draws BoardView.term).
  'board/parts/layoutWatch.ts': 9,
  'board/parts/outOfView.ts': 17,
  // revealControl returns in a terminal first, and so does the effect that gives the chat box the keyboard back (`web`).
  'bots/parts/ActivityTab.tsx': 8,
  'bots/parts/BotPane.tsx': 3,
  // Its focus effect returns in a terminal first.
  'bots/parts/SettingsDrawer.tsx': 2,
  // Its effect returns in a terminal first (`reads`).
  'bots/parts/filePicture.ts': 2,
  'bots/tileState.ts': 3,
  'bots/voice/session.ts': 1,
  'computers/parts/ConnectProxy.tsx': 1,
  // Web Feed only: a terminal is handed to the browser and loads view.term.tsx, and beside a Bot beside.term.tsx, which
  // import none of these (nor does the Home widget).
  'feed/parts/DraftFrame.tsx': 2,
  'feed/parts/FeedCard.tsx': 4,
  'feed/parts/OneCard.tsx': 1,
  'feed/parts/Run.tsx': 8,
  'feed/room.ts': 8,
  'feed/still.ts': 1,
  // Imported by the Feed's own tests only.
  'feed/testRig.ts': 4,
  'feed/useGestures.ts': 2,
  'feed/useHeld.ts': 4,
  'feed/useStops.ts': 8,
  'feed/useTheme.ts': 1,
  // keepLooking's press listeners: its only caller, useFolderShown, returns in a terminal first.
  'files/data.ts': 2,
  // Web Files only: places/work.ts alone imports it, for PlacesPage.tsx, and a terminal loads PlacesPage.term.tsx.
  'files/places/removal.ts': 3,
  'files/rowdrag.ts': 5,
  // The app-install events: the whole block runs on a browser page only.
  'home/page.ts': 2,
  'home/parts/focus.ts': 2,
  // Web Home only: home/view.tsx draws and loads it behind `web` (`staged`), which is false in a terminal.
  'home/stage/Stage.tsx': 3,
  'keys/parts/KeyFields.tsx': 1,
  'keys/parts/MintPanels.tsx': 1,
  'keys/parts/words.ts': 1,
  // Two sit behind a terminal check just above; the reveal of a sent reply follows an inline reply, and replyInline
  // (Compose.tsx) allows those in a browser page only.
  'mail/parts/Reader.tsx': 7,
  // The framed Hub's own-tab link: a terminal is never framed.
  'mail/widget.tsx': 1,
  'scripts/parts/TestTab.tsx': 2,
  // Tests' own helpers and cases.
  'ai/auto/loops/Edit.cases.tsx': 5,
  'ai/settings/connections/mcp.cases.tsx': 23,
  'billing/order/order.testing.ts': 1,
  'billing/yourServers.testing.ts': 2,
  'bots/chatApp.testing.ts': 1,
  'computers/permissions.testing.tsx': 2,
  'computers/projects.testing.ts': 1,
  'computers/ssh.testing.ts': 1,
  'keys/testNarrow.ts': 2,
  // The terminal does not load these: it has a sibling of its own for what draws them.
  'ai/parts/PanelChat.tsx': 1,
  'billing/documents/DocumentDrawer.tsx': 1,
  'billing/documents/DocumentPaper.tsx': 2,
  'billing/lineup/RentHead.tsx': 1,
  'billing/lineup/RentList.tsx': 2,
  'billing/lineup/useAtPlan.ts': 4,
  'billing/parts/included/Included.tsx': 1,
  'board/parts/HubPageTile.tsx': 1,
  'board/parts/PickerRail.tsx': 1,
  'board/parts/SshForm.tsx': 1,
  'board/parts/turns.ts': 1,
  'bots/parts/fileWays.ts': 2,
  'bots/parts/taskReport.shape.ts': 4,
  'browsers/Small.tsx': 1,
  'browsers/stills.ts': 6,
  'feed/underPointer.ts': 2,
  'feed/useCardRoom.ts': 4,
  'feed/useQuestionRoom.ts': 3,
  'files/menu.tsx': 1,
  'home/now/ComputersRow.tsx': 2,
  'home/now/Waits.tsx': 4,
  'onboarding/door/Door.tsx': 1,
  // The terminal loads these. Each read stands behind a terminal check, in what only the web draws, or behind an element the
  // terminal never hands over (its refs stay empty).
  'account/parts/AccountTabs.tsx': 5,
  'ai/parts/ConvMenu.tsx': 1,
  'ai/parts/keptPlace.ts': 3,
  'ai/place/Place.tsx': 4,
  'billing/lineup/Cards.tsx': 1,
  'billing/parts/CheckoutDrawer.tsx': 2,
  'board/parts/BrowserLiveView.tsx': 1,
  'bots/one/AgentTalk.tsx': 1,
  'bots/parts/place/Places.tsx': 2,
  'bots/ready/Everyone.tsx': 2,
  'computers/parts/AccessDrawer.tsx': 1,
  'computers/parts/CreateDrawer.tsx': 3,
  'computers/parts/inside/all/Group.tsx': 1,
  'computers/parts/inside/all/cells.tsx': 3,
  'computers/parts/wall/Opened.tsx': 1,
  'files/places/Columns.tsx': 5,
  'files/uploadFolders.ts': 2,
  'files/view.tsx': 2,
  'home/parts/AskBox.tsx': 1,
  'home/parts/VersionEnd.tsx': 1,
  'home/view.tsx': 4,
  'mail/parts/Forwarding.tsx': 1,
  'mail/parts/Inbox.tsx': 7,
  'mail/parts/MailList.tsx': 1,
  'mail/parts/WayOn.tsx': 3,
  'noserver/ServerPitch.tsx': 2,
  'notes/parts/noteHead.ts': 1,
  'notes/parts/scheme.ts': 3,
  'notifications/parts/useOpenTop.ts': 2,
  'support/parts/Thread.tsx': 1,
};

function walk(dir: string, out: string[], kits?: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'node_modules' && name !== 'term-golden') walk(p, out, kits); continue; }
    if (/\.testkit\.tsx?$/.test(name)) { kits?.push(p); continue; }
    if (!/\.tsx?$/.test(name) || /\.(test|spec|term|web|scenario)\.|\.d\.ts$|^fixtures?\b|^shots\b/.test(name)) continue;
    // A web file with a terminal sibling is never loaded in a terminal.
    if (existsSync(p.replace(/\.(tsx?)$/, '.term.tsx')) || existsSync(p.replace(/\.(tsx?)$/, '.term.ts'))) continue;
    out.push(p);
  }
  return out;
}

export function unguardedReads(text: string): number {
  let n = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('//') || line.startsWith('*') || line.startsWith('/*')) continue;
    // A trailing comment is not code.
    const code = line.replace(/\s\/\/ .*$/, '');
    if (READS.test(code) && !code.includes('browserPage')) n++;
  }
  return n;
}

test('the counter sees the reads and honours the guard', () => {
  expect(unguardedReads('requestAnimationFrame(() => el.focus());')).toBe(1);
  expect(unguardedReads('if (hostEnv().browserPage === true) requestAnimationFrame(run);')).toBe(0);
  expect(unguardedReads('const el = e.target instanceof HTMLElement ? e.target : null;')).toBe(1);
  expect(unguardedReads('// document.querySelector is gone\nconst a = 1; // window.open was here')).toBe(0);
  expect(unguardedReads('at: v.window.around')).toBe(0);
  expect(unguardedReads("import w from './window.module.css';")).toBe(0);
  expect(unguardedReads("href: window.location.href,\nconst d = document.activeElement;\nnew ResizeObserver(cb);\ntypeof navigator === 'undefined'")).toBe(4);
});

test('no page file gains an unguarded browser-global read', () => {
  const now: Record<string, number> = {};
  for (const p of walk(ROOT, [])) {
    const n = unguardedReads(readFileSync(p, 'utf8'));
    if (n > 0) now[relative(ROOT, p)] = n;
  }
  const grew = Object.entries(now).filter(([f, n]) => n > (KNOWN[f] ?? 0)).map(([f, n]) => `${f}: ${n} (known ${KNOWN[f] ?? 0})`).sort();
  const shrank = Object.entries(KNOWN).filter(([f, n]) => (now[f] ?? 0) < n).map(([f, n]) => `${f}: ${now[f] ?? 0} (known ${n}): lower KNOWN`).sort();
  expect(grew).toEqual([]);
  expect(shrank).toEqual([]);
});

/** What marks a file as a web-test helper, and what would let one reach a terminal. */
export const isTestHelper = (text: string): boolean => /\bfrom\s+['"](?:vitest|@testing-library\/[\w-]+|@app\/testing(?:\.offline)?)['"]/.test(text);
export const importsTestkit = (text: string): boolean => /\b(?:from|import)\s*\(?\s*['"][^'"]*\.testkit(?:\.tsx?)?['"]/.test(text);

test('a .testkit file is a web-test helper, and no file a terminal can load imports one', () => {
  expect(isTestHelper("import { expect } from 'vitest';")).toBe(true);
  expect(isTestHelper("import { screen } from '@testing-library/react';")).toBe(true);
  expect(isTestHelper("import { userEvent } from '@app/testing';")).toBe(true);
  expect(isTestHelper("import { hostEnv } from '@core/host';")).toBe(false);
  expect(importsTestkit("import { inboxTestkit } from './inbox.testkit';")).toBe(true);
  expect(importsTestkit("const k = await import('../parts/browse.testkit.ts');")).toBe(true);
  expect(importsTestkit("import { rows } from './inbox';")).toBe(false);
  const kits: string[] = [];
  const scanned = walk(ROOT, [], kits);
  expect(kits.length).toBeGreaterThan(0);
  // A product file named `.testkit.` to leave the count would import neither the test runner nor the testing library.
  expect(kits.filter((p) => !isTestHelper(readFileSync(p, 'utf8'))).map((p) => relative(ROOT, p))).toEqual([]);
  expect(scanned.filter((p) => importsTestkit(readFileSync(p, 'utf8'))).map((p) => relative(ROOT, p))).toEqual([]);
});

// The pictures are what mounts every sample state of a page under the strict globals. A page without them is mounted by nothing:
// Dashboards came without, and one of its samples ended the page in a terminal.
test('every page has its stored terminal pictures', () => {
  const pages = readdirSync(ROOT).filter((d) => existsSync(join(ROOT, d, 'page.ts')));
  expect(pages.length).toBeGreaterThan(25);
  // To add them: record the page (`scripts/term/check.ts --page <id> --update`) and look at every one.
  // Plans is drawn by the folder of Billing, with Billing's samples: its pictures would be Billing's 400 once more.
  const drawnBy: Readonly<Record<string, string>> = { plans: 'billing' };
  expect(Object.entries(drawnBy).filter(([d, by]) => !readFileSync(join(ROOT, d, 'view.tsx'), 'utf8').includes(`from '../${by}/`))).toEqual([]);
  // Owed until the stored pictures of all pages are drawn anew: then these two get theirs, and this list goes.
  const owed = ['browsers', 'tools'];
  const drawn = (d: string) => existsSync(join(ROOT, d, 'term-golden')) && readdirSync(join(ROOT, d, 'term-golden')).some((f) => f.endsWith('.txt'));
  expect(pages.filter((d) => !drawn(drawnBy[d] ?? d)).sort()).toEqual(owed);
});
