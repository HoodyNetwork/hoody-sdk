// What is open and selected in the note's frame, live, while the AI panel is open beside it (aware.ts, NoteAsk). A Notes that tells it is
// followed by the name the frame's tab carries (`label`). A break in the connection drops the selection until Notes is back. When no tab
// is left (sharing turned off, the page deleted, or the frame loads again) a message with one of the pages seen in it waits until a tab
// shows that page again, and is held back for good when none does soon, or at once when Notes refuses or the page is gone (kit
// askAboutEnded). Nothing of the frame is told until a tab is there again: what was taken back never leaves with a message. An older
// Notes tells nothing.
import { useCore } from '@core';
import { aboutAway, aboutBack, aboutEnded } from '@kit/askAboutEnded';
import { useEffect, useRef, useState } from 'react';
import type { Api, RemoveApi, Settled } from '../api';
import { lastUsed, nextViews, nodeOf, type NoteView } from '../aware';
import { notesCode } from '../logic';
import type { Computer } from '../types';

/** The thing's id for the panel: a note's row id. */
export const aboutId = (computer: string, note: string): string => `${computer}~${note}`;

/** Notes itself says that the page is not there, or not for this person any more. */
const noMore = (r: Settled): boolean => !r.ok && (r.err.status === 403 || r.err.status === 404) && notesCode(r.err) !== null;

const NO_TAB ={ node: null, tab: null };

/** `note`: what the panel is told of now. `ended`: it was taken away since. `node`: what the frame shows by its tab, also while the
 *  connection is broken; null: not told. `tab`: the tab that said so. */
export function useNoteView(api: Pick<Api, 'views'> & Partial<Pick<RemoveApi, 'present'>>, computer: Computer, nb: string | undefined, note: string, label: string | null, on: boolean): { view: NoteView | null; node: string | null; tab: string | null; ended: boolean } {
  const { gen } = useCore();
  const { id, projectId, serverName } = computer;
  const [view, setView] = useState<NoteView | null>(null);
  const [last, setLast] = useState<{ node: string | null; tab: string | null }>(NO_TAB);
  const [ended, setEnded] = useState(false);
  const at = useRef(computer);
  at.current = computer;
  const told = useRef(note);
  told.current = note;
  useEffect(() => {
    if (!on || !label || nb === undefined || !api.views) return;
    let open = true;
    let tabs: readonly NoteView[] = [];
    const seen = new Set<string>();
    /** No tab is there, and Notes was asked about the pages seen: once for each time they go. */
    let away = false;
    const close = api.views(at.current, nb, label, (e) => {
      if (!open) return;
      if (e.k === 'lost') return setView(null);
      tabs = nextViews(tabs, e);
      // Refused before any tab was seen: the panel has been told of the note all the same.
      if (e.k === 'refused') seen.add(told.current);
      if (tabs.length) { away = false; setEnded(false); }
      else if (seen.size) {
        setEnded(true);
        if (e.k === 'refused') {
          for (const x of seen) aboutEnded(aboutId(id, x));
          seen.clear();
        } else if (!away) for (const x of seen) {
          aboutAway(aboutId(id, x));
          // A deleted page is known sooner than the wait ends.
          void api.present?.(at.current, nb, x).then((r) => { if (noMore(r)) { seen.delete(x); aboutEnded(aboutId(id, x)); } });
        }
        away = true;
      }
      for (const tab of tabs) if (tab.nodeId) { seen.add(tab.nodeId); aboutBack(aboutId(id, tab.nodeId)); }
      const now = lastUsed(tabs);
      setView(now);
      setLast(now ? { node: now.nodeId, tab: now.viewId } : NO_TAB);
    });
    return () => { open = false; close(); setView(null); setLast(NO_TAB); setEnded(false); };
  }, [api, on, label, nb, id, projectId, serverName, gen]);
  return { view, ...last, ended };
}

/** The name and type of something Notes shows that the page's list does not hold (a database, a folder), read once when it opens, and
 *  again when Notes is back (`live`) while it is not known; empty until then. */
export function useNode(api: Partial<Pick<RemoveApi, 'present'>>, computer: Computer, nb: string | undefined, id: string | null, live: boolean): { title: string; type: string | null } {
  const [name, setName] = useState<{ id: string; title: string; type: string | null }>({ id: '', title: '', type: null });
  const at = useRef(computer);
  at.current = computer;
  const known = useRef('');
  known.current = name.id;
  useEffect(() => {
    if (id === null || nb === undefined || !api.present || known.current === id) return;
    let on = true;
    void api.present(at.current, nb, id).then((r) => { const node = r.ok ? nodeOf(r.body) : null; if (on && node) setName({ id, title: node.title, type: node.type }); });
    return () => { on = false; };
  }, [api, nb, id, live]);
  return name.id === id ? name : { title: '', type: null };
}
