// How Settings saves: every control sends its own change at once and says beside itself how it ended. There is no Save and no
// Cancel. The kit's row draws it: "Saved" for a moment, a refusal with its reason, or a lost answer with Check again.
import { showToast, useGo, useStrings, type SettingRowProps } from '@kit';
import { capture } from '@core';
import { useEffect, useRef, useState } from 'react';
import { changes, useChange, type Edit } from './data';
import { links } from './links';
import type { Feed, Models } from './types';
import strings from './strings.en.json';

/** The changes of one Feed go out one after the other, in the order pressed, so the last one counts, also when Settings is
 *  closed by then. `stop`: the Feed is deleted, and a new one can get its id, so nothing goes out any more. */
export interface Line {
  turn: <R>(run: () => Promise<R>) => Promise<R | null>;
  stop: () => void;
}
export function useLine(): Line {
  const [line] = useState<Line>(() => {
    let last: Promise<unknown> = Promise.resolve();
    let stopped = false;
    return {
      turn: (run) => {
        const mine = last.then(() => (stopped ? null : run()));
        last = mine.catch(() => null);
        return mine;
      },
      stop: () => { stopped = true; },
    };
  });
  return line;
}

export interface ModelsNow {
  /** The models as they were pressed last. */
  now: Models | null;
  send: (save: Save, m: Models) => void;
}
/** Three rows change parts of the same list of models, and the agent takes only the whole list. So each starts from what was
 *  pressed last, not from what the agent has answered so far: a second press never takes the first one back. And each sends what was
 *  pressed last when its turn comes: a row pressed twice keeps its first place in the line, and what goes out behind it would else
 *  bring back the model from in between, which may be one that is paid. */
export function useModelsNow(feed: Feed): ModelsNow {
  const [sent, setSent] = useState<Models | null>(null);
  const newest = useRef<Models | null>(null);
  /** The last press of all, also once it was answered. */
  const last = useRef<Models | null>(null);
  useEffect(() => { if (newest.current === null) setSent(null); }, [feed]);
  const send = async (save: Save, m: Models): Promise<void> => {
    newest.current = m;
    last.current = m;
    setSent(m);
    const took = await save.set({ models: m }, () => ({ models: last.current ?? m }));
    if (newest.current !== m) return;
    newest.current = null;
    if (!took) setSent(null);
  };
  return { now: sent ?? feed.settings.models, send: (save, m) => void send(save, m) };
}

type Ended = Pick<SettingRowProps, 'outcome' | 'error' | 'detail' | 'onCheck' | 'onStop'>;

export interface Save {
  /** Sends it. true: the agent took it. `newest`: asked when its turn comes, for what other controls change as well. */
  set: (e: Edit, newest?: () => Edit) => Promise<boolean>;
  /** What was pressed and is not answered yet: the control shows it at once, and a refusal puts the old value back. */
  sent: Edit;
  /** The agent's refusal of the last change; null when there is none. */
  refused: unknown;
  /** For the row of this control. */
  ended: Ended;
}

/** `words`: a refusal this page can say better than the general sentence. `name`: what the control is called, for whoever has
 *  left Settings by the time it is refused. */
export function useSave(feed: Feed, line: Line, name: string, words?: (error: unknown) => string | undefined): Save {
  const t = useStrings(strings);
  const go = useGo();
  const change = useChange(changes.update);
  const [sent, setSent] = useState<Edit>({});
  const [done, setDone] = useState<{ kind: 'done' } | null>(null);
  /** Pressed again before its turn came: one change with the newest values. */
  const waits = useRef<{ edit: Edit; result: Promise<boolean> } | null>(null);
  const out = useRef(0);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  // The Feed as it was read again after the answer: from here on that is what counts.
  useEffect(() => { if (out.current === 0) setSent((s) => (Object.keys(s).length > 0 ? {} : s)); }, [feed]);

  const set = (e: Edit, newest?: () => Edit): Promise<boolean> => {
    setSent((s) => ({ ...s, ...e }));
    const before = waits.current;
    if (before) {
      before.edit = { ...before.edit, ...e };
      return before.result;
    }
    const mine = { edit: e, result: Promise.resolve(false) };
    waits.current = mine;
    out.current++;
    // A switch of realm closes Settings too: the way back below belongs to where the change was pressed.
    const from = capture();
    mine.result = line.turn(async () => {
      waits.current = null;
      setDone(null);
      const took = (await change.run({ feed: feed.id, edit: { ...mine.edit, ...newest?.() } })) !== null;
      out.current--;
      if (took) setDone({ kind: 'done' });
      else if (waits.current === null) setSent({});
      // Nobody sees the control any more, so it is said where it can be seen, with the way back to it.
      if (!took && !here.current) showToast({ title: t('set.notSaved', { what: name }), tone: 'error', action: { from, label: t('top.settings'), onAction: () => go(links.sheet(feed.id, 'settings')) } } /* noDetails: the row that held the rejection is gone; Settings shows what counts */);
      return took;
    }).then((r) => r === true);
    return mine.result;
  };
  const refused = change.outcome === 'failed' ? change.error : null;
  return {
    set,
    sent,
    refused,
    // The row shows the last two only under an answer that got lost.
    ended: { outcome: change.outcome ?? done, error: change.error, detail: refused === null ? undefined : words?.(refused), onCheck: change.check, onStop: change.dismiss },
  };
}
