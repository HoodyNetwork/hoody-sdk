// The form of a ready-made Bot, kept while it is filled in: during a sign-in the person is on another page, and a phone may
// drop this one. A reload finds the form again on its computer: the answers, the name, the computer and the model. It goes
// once Add is pressed or the drawer closes. It lives in core's store for such trips (this tab, half an hour, gone at sign-out);
// no code, link, key or consent is in it.
import { capture, handoff } from '@core';
import { usePathname, useSearch, type ThinkingLevel } from '@kit';
import { useEffect, useRef } from 'react';
import { hrefOf } from '../model-adapters';
import { OTHER, freshSaid, helpFor, type AllSaid, type Said } from './asks';
import type { ReadyBot } from './catalogue';

export interface KeptForm {
  readonly computer: { readonly id: string; readonly name: string };
  readonly name: string | null;
  readonly model: string | null;
  /** How hard it thinks; '': nothing was chosen. */
  readonly level: ThinkingLevel;
  readonly said: AllSaid;
}

/** What was kept, fitted to this Bot's questions: an answer to a question it does not ask, or one it does not offer, is left out. */
function saidOf(bot: ReadyBot, kept: Readonly<Record<string, { text: string; pick?: string; computer?: string }>>): AllSaid {
  const fresh = freshSaid(bot);
  return Object.fromEntries(bot.ask.map((q): [string, Said] => {
    const was = kept[q.id];
    const pick = [...(helpFor(bot.slug, q.id)?.choices ?? []), OTHER].find((x) => x === was?.pick) as Said['pick'];
    const usual = fresh[q.id] ?? { text: '' };
    if (!was || (usual.pick !== undefined && pick === undefined)) return [q.id, usual];
    return [q.id, { text: was.text, ...(pick !== undefined ? { pick } : {}), ...(was.computer !== undefined ? { computer: was.computer } : {}) }];
  }));
}

/** `computers`: where the Bot can live, once they are read. `form`: what is worth keeping now, null while there is nothing.
 *  `take`: called once, when an earlier form of this Bot is found. */
export function useKeptForm(bot: ReadyBot, computers: readonly { readonly id: string }[], form: KeptForm | null, label: string, take: (was: KeptForm) => void): void {
  // The model picker and its form share one draft, including after a reload.
  const search = useSearch();
  const href = hrefOf(usePathname(), search.win === 'ready-model' ? { ...search, win: undefined } : search);
  const looked = useRef(false);
  useEffect(() => {
    if (looked.current || computers.length === 0) return;
    looked.current = true;
    // It may stand on another computer than the one the form starts on: the newest of them all is the last one left.
    const [last] = computers
      .map((c) => handoff.handoffAtOrigin(c.id, href))
      .filter((h) => h !== null)
      .sort((a, b) => b.at - a.at);
    const d = last?.draft;
    if (!last || d?.kind !== 'readyBot' || d.bot !== bot.id) return;
    take({ computer: { id: last.target.computer, name: last.target.name }, name: d.name, model: d.model, level: d.level ?? '', said: saidOf(bot, d.said) });
  }, [computers]); // eslint-disable-line react-hooks/exhaustive-deps -- one look, when the computers are there

  const key = form && JSON.stringify(form);
  useEffect(() => {
    if (!form) return;
    const { account, realm, gen } = capture();
    const id = handoff.newHandoffId();
    const { computer, ...rest } = form;
    handoff.writeHandoff({
      v: 1, id, at: Date.now(), scope: { account: account ?? '', realm, computer: computer.id, gen, boot: '' },
      origin: { page: 'bots', href, label, focus: '' }, target: { computer: computer.id, name: computer.name }, dest: 'claude',
      draft: { kind: 'readyBot', bot: bot.id, name: rest.name, model: rest.model, ...(rest.level !== '' ? { level: rest.level } : {}), said: rest.said },
    });
    return () => {
      // Only its own: another trip may have been written for this computer since.
      if (handoff.readHandoff(computer.id, id)) handoff.removeHandoff(computer.id);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- once per state of the form
}
