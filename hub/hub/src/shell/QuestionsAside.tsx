// The part a page offers for the end of every open "Questions" row (PageManifest.questionsAside: Support's "Ask the team").
// The shell never imports a page: it draws what a served page's manifest loads, with the name of the page it stands on and
// of the computer it is about. The code comes when a person first opens the questions of a page; if it does not come, the row is
// whole without it. The form it opens is drawn here, beside the page: a page may draw its questions anew at any moment (a
// phone turned, a computer that goes offline), and what the person has written stays. The web and the terminal share this file.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { computerByHandle } from '@core';
import { QuestionsAsideContext } from '@kit/layouts/questionsAside';
import { englishTable } from '@kit/lang';
import { lazyPanel } from '@kit/lazyPanel';
import { usePathname, useSearch } from '@kit/nav';
import type { PageManifest, PageQuestionsAside, QuestionsAsideProps } from '@kit/page';
import { makeT } from '@kit/strings';
import { useShellData } from './context';
import { PagesProvider, segment, useServedPages } from './pageLinks';
import { framedRefused } from './preload';

type Load = PageQuestionsAside['load'];
const partOf = (load: Load) => ({ Row: lazyPanel(load, 'default', { failed: 'nothing' }), Form: lazyPanel(load, 'Form', { failed: 'nothing' }) });
// One pair per loader: a new one on every render would mount the part again.
const parts = new Map<Load, ReturnType<typeof partOf>>();
function partFor(load: Load): ReturnType<typeof partOf> {
  const known = parts.get(load);
  if (known) return known;
  const part = partOf(load);
  parts.set(load, part);
  return part;
}

const pageAt = (pages: readonly PageManifest[], path: string): PageManifest | undefined =>
  pages.find((p) => segment(p.path) === segment(path));

interface Asked { readonly load: Load; readonly path: string; readonly from: Omit<QuestionsAsideProps, 'onOpen'> }
const AskContext = createContext<(asked: Asked) => void>(() => undefined);

type Named = { readonly id: string; readonly name: string };
/** The computer a page is about: the one its address names, when it names just one that is listed, else the chosen one. */
function computerOf(page: PageManifest, search: Readonly<Record<string, string>>, computers: readonly Named[], chosen: string | undefined): Named | undefined {
  const named = (page.computerParams ?? []).flatMap((k) => {
    const p = typeof k === 'string' ? { handle: k, id: '' } : k;
    const id = search[p.id];
    return search[p.handle] ? [id ? computers.find((c) => c.id === id) : computerByHandle(computers, search[p.handle])] : [];
  });
  if (named.length === 0) return computers.find((c) => c.id === chosen);
  return named.every((c) => c?.id === named[0]?.id) ? named[0] : undefined;
}

function QuestionsAside(): ReactNode {
  const pages = useServedPages();
  const path = usePathname();
  const search = useSearch();
  const ask = useContext(AskContext);
  const { computers, computerId } = useShellData();
  // A framed Hub refuses a sensitive page, and so what it offers here.
  const load = pages?.find((p) => p.questionsAside && !framedRefused(p))?.questionsAside?.load;
  const page = pages && pageAt(pages, path);
  if (!load || !page) return null;
  const { Row } = partFor(load);
  const computer = computerOf(page, search, computers, computerId)?.name;
  const from = { pageId: page.id, page: makeT(page.strings)(page.title), pageEnglish: String(englishTable(page.strings)[page.title]), ...(computer ? { computer } : {}) };
  return <Row {...from} onOpen={() => ask({ load, path, from })} />;
}

/** The opened form, until it is closed or the person is on another page. */
function AskedForm({ asked, onClose }: { asked: Asked; onClose: () => void }): ReactNode {
  const here = usePathname() === asked.path;
  useEffect(() => { if (!here) onClose(); }, [here, onClose]);
  if (!here) return null;
  const { Form } = partFor(asked.load);
  return <Form {...asked.from} onClose={onClose} />;
}

const aside = <QuestionsAside />;

/** Gives every page's open "Questions" row the part a served page offers for it. */
export function QuestionsAsideProvider({ pages, children }: { pages: readonly PageManifest[]; children: ReactNode }) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const close = useCallback(() => setAsked(null), []);
  return (
    <AskContext.Provider value={setAsked}>
      <QuestionsAsideContext.Provider value={aside}>{children}</QuestionsAsideContext.Provider>
      {asked && <PagesProvider pages={pages}><AskedForm asked={asked} onClose={close} /></PagesProvider>}
    </AskContext.Provider>
  );
}
