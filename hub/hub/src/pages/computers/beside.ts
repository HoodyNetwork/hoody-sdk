// A new computer or a new project from any place that picks one (kit useAdding): the page's own Get a computer and New project
// forms, over the form the person is filling in. Loaded when first opened. Other pages take both from links.ts.
import { useCan } from '@core';
import { lazyPanel, useAdding, useStrings, type Adding } from '@kit';
import { createElement, useEffect, useState } from 'react';
import strings from './beside.strings.en.json';

const load = () => import('./parts/Beside');
const NewComputer = lazyPanel(load, 'NewComputer');
const NewProjectBeside = lazyPanel(load, 'NewProjectBeside');

export interface AddingComputer extends Adding {
  /** With `ready`: said beside the picker while the new computer is made and cannot be picked yet. */
  waits: string | undefined;
  /** The person picked something else meanwhile: the new computer is not picked over it. */
  drop: () => void;
}

/** `onMade` gets the new computer's id. It is not called when the answer names none (a create that got lost and was proved
 *  later): the computer is in the list then, to be picked. `ready` is for a list that takes only some computers (running ones):
 *  `onMade` then waits until it says yes to that id. */
export function useNewComputer(onMade: (id: string) => void, can = true, ready?: (id: string) => boolean): AddingComputer {
  const t = useStrings(strings);
  const account = useCan('account');
  const [made, setMade] = useState<string | null>(null);
  const now = made !== null && ready?.(made) === true;
  useEffect(() => {
    if (!now || made === null) return;
    setMade(null);
    onMade(made);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list takes it; onMade is another function each render
  }, [now, made]);
  const adding = useAdding({
    label: t('computer'),
    can: can && account,
    form: (close) => createElement(NewComputer, { onClose: close, onMade: ready ? setMade : onMade }),
  });
  return { ...adding, waits: made === null ? undefined : t('starting'), drop: () => setMade(null) };
}

/** `onMade` gets the new project's id. */
export function useNewProject(onMade: (id: string) => void, can = true): Adding {
  const t = useStrings(strings);
  const account = useCan('account');
  return useAdding({ label: t('project'), can: can && account, form: (close) => createElement(NewProjectBeside, { onClose: close, onMade }) });
}
