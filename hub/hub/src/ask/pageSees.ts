// pageSees: what the page beside the AI panel shows, read from its own address (never from its contents, so nothing private
// travels unseen): the page, the computer, the folder and file, the tab, the words searched for. It names itself in one line over the
// message box, offers three requests that fit, and goes with a message as its Context block (kit/ask.pure agentStartText), which
// the chat shows under the message.
// A page that has one thing open and says so itself (kit/askAbout: a note, an email, a file) is named by that thing instead: its title,
// its own requests, and its id, so the agent can read and change it.
import { useMemo } from 'react';
import { chooseComputer, computerHandle, hostEnv } from '@core';
import { usePathname, useSearch, useShellData, useStrings, type PixelSignName } from '@kit';
import { tellAbout, askAbout, useOpenAbout } from '@kit/askAbout';
import { aboutContext, aboutLabel, aboutLine, type AskAbout, type KeptAbout } from '@kit/askAbout.pure';
import { FIRST_PAGE } from '@kit/firstPage';
import strings from './panel.strings.en.json';

/** `run`: the page's own function, in place of words for the message box. */
export interface PageAsk { id: string; label: string; prompt: string; run?: () => void }
export interface PageSees {
  sign: PixelSignName;
  /** "Files · atlas · /home/ada/site" */
  line: string;
  context: string;
  asks: readonly PageAsk[];
  /** The one thing open on the page, where the page told one. */
  about?: KeptAbout;
  /** With `about`: something is selected in it. */
  part?: true;
  /** With `about`: the page without it, for a thing the person left out. */
  page?: PageSees;
}

// Fixture builds only: a picture or a trial hands the panel a thing without a page that has one.
if (__HUB_FIXTURES__ && hostEnv().browserPage === true) {
  let off = () => {};
  Object.assign(window, { __hubAskAbout: { set: (a: AskAbout | null) => { off(); off = a ? tellAbout(a) : () => {}; }, ask: askAbout, choose: chooseComputer } });
}

type Asks = 'files' | 'computers' | 'notes' | 'apps' | 'scripts' | 'logs' | 'schedules' | 'board' | 'bots' | 'domains' | 'other';
type Page = 'home' | 'files' | 'computers' | 'notes' | 'apps' | 'programs' | 'scripts' | 'logs' | 'schedules' | 'board' | 'bots' | 'mail' | 'domains' | 'vault' | 'billing' | 'tunnels' | 'browsers' | 'dashboards' | 'ai' | 'other';
const PAGES: Readonly<Record<Page, { sign: PixelSignName; asks: Asks }>> = {
  home: { sign: 'bot', asks: 'other' },
  files: { sign: 'folder', asks: 'files' },
  computers: { sign: 'computer', asks: 'computers' },
  notes: { sign: 'book', asks: 'notes' },
  apps: { sign: 'apps', asks: 'apps' },
  programs: { sign: 'program', asks: 'apps' },
  scripts: { sign: 'scripts', asks: 'scripts' },
  logs: { sign: 'logs', asks: 'logs' },
  schedules: { sign: 'schedule', asks: 'schedules' },
  board: { sign: 'board', asks: 'board' },
  bots: { sign: 'bot', asks: 'bots' },
  mail: { sign: 'mail', asks: 'other' },
  domains: { sign: 'web', asks: 'domains' },
  vault: { sign: 'lock', asks: 'other' },
  billing: { sign: 'wallet', asks: 'other' },
  tunnels: { sign: 'tunnel', asks: 'other' },
  browsers: { sign: 'browser', asks: 'other' },
  dashboards: { sign: 'pulse', asks: 'logs' },
  ai: { sign: 'chat', asks: 'other' },
  other: { sign: 'sign', asks: 'other' },
};

const word = (v: unknown, max = 200): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** `home`: the computer the panel's chat runs on, named where the page names none. */
export function usePageSees(home: string): PageSees {
  const t = useStrings(strings);
  const path = usePathname();
  const search = useSearch() as Readonly<Record<string, unknown>>;
  const { computers } = useShellData();
  const open = useOpenAbout();
  return useMemo(() => {
    const first = path.split('/').filter(Boolean)[0] ?? 'overview';
    // The first page's id is not its address (kit/firstPage.ts).
    const seg = first === 'overview' ? FIRST_PAGE : first;
    const page: Page = Object.hasOwn(PAGES, seg) ? (seg as Page) : 'other';
    const { sign, asks } = PAGES[page];
    // A handle is the computer's name and the end of its id: only the name is said.
    const handle = word(search.computer) || (page === 'computers' ? word(search.sel) : '');
    const named = handle ? computers.find((c) => handle === c.id || handle === computerHandle(c))?.name ?? handle.replace(/\.[0-9a-f]{4}$/, '') : '';
    const name = t(`page.${page}`);
    const folder = page === 'files' ? word(search.path) : '';
    const file = page === 'files' ? word(search.select) : '';
    const find = word(search.q, 80);
    const tab = page === 'computers' ? word(search.tab, 40) : '';
    const shows: PageSees = {
      sign,
      line: [name, named, file || folder].filter(Boolean).join(' · '),
      context: [
        t('ctx.page', { page: name }),
        named || home ? t('ctx.computer', { name: named || home }) : '',
        folder ? t('ctx.folder', { path: folder }) : '',
        file ? t('ctx.file', { name: file }) : '',
        tab ? t('ctx.tab', { name: tab }) : '',
        find ? t('ctx.find', { words: find }) : '',
      ].filter(Boolean).join('\n'),
      asks: ([1, 2, 3] as const).map((n) => ({ id: `${asks}.${n}`, label: t(`${asks}.${n}.l`), prompt: t(`${asks}.${n}.p`) })),
    };
    if (!open) return shows;
    const title = aboutLine(open.title) || aboutLine(open.kind);
    return {
      sign: open.sign,
      line: aboutLabel(title, open.part),
      ...(open.part ? { part: true as const } : {}),
      context: aboutContext(open.id, [
        t('ctx.about', { kind: aboutLine(open.kind), title }),
        t('ctx.aboutComputer', { name: open.computer.name, id: open.computer.id }),
        open.context ?? '',
      ], open.part),
      asks: open.asks?.length ? open.asks.map((a) => ({ id: a.id, label: a.label, prompt: a.words ?? '', ...(a.onPress ? { run: a.onPress } : {}) })) : shows.asks,
      about: { id: open.id, title },
      page: shows,
    };
  }, [t, path, search, computers, home, open]);
}
