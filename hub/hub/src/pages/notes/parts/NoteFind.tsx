// What the one field over the notes finds, two ways: the notes that hold the words, each with the line around them and its place, and above
// them "Ask AI", which hands the same words as a question to an agent or a Bot of the person's choice, with the notes that fit. Nothing
// goes to AI before that press. Computers that were not searched are named under the finds.
import { useEffect, useRef, useState } from 'react';
import { capture, fixtureModeActive, useCore, useCurrentComputer } from '@core';
import { AreaFind, AreaFindAsk, AreaFindNotes, AreaFinds, ASK_MAX_TEXT, askOn, formatNumber, formatRelative, showToast, startAgentConversation, useGo, usePageLink, useStrings } from '@kit';
import { leaveForBot, links as botLinks } from '../../bots/links';
import type { Api } from '../api';
import { askContext, askWords, canFind, marked, withTitles, type Hit } from '../find';
import { fixturePageOf } from '../fixtureApiSeam';
import strings from '../strings.en.json';
import type { Computer, Row } from '../types';
import { findForQuestion, useFind, useNear } from '../useFind';
import { useAnswerBots } from './answerBots';
import { notesUrl } from './NewNote.pure';

/** Kept free in the message for the marks around the context. */
const MARKS = 200;

/** The second way: who answers is chosen here, and the press sends the question once. */
function AskRow({ api, computers, whole, q }: { api: Api; computers: readonly Computer[]; whole: boolean; q: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const { account } = useCore();
  const here = useCurrentComputer()?.container.id;
  const toBots = usePageLink('bots');
  const bots = useAnswerBots();
  const running = computers.filter((c) => c.state === 'running');
  const colours = __HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf()?.colours : undefined;
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // Read at the press itself: a second press before the page has drawn again sends nothing.
  const asking = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const asked = toBots ? bots : [];
  const free = (id: string | undefined) => running.some((c) => c.id === id) || asked.some((b) => b.key === id && !b.asks);
  const value = [chosen, here, running[0]?.id, asked.find((b) => !b.asks)?.key].find(free);
  if (!askOn() || !value) return null;
  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    const { gen } = capture();
    // Another account or realm is shown meanwhile, or the words were taken away: nothing goes.
    const over = () => capture().gen !== gen || !mounted.current;
    const failed = () => showToast({ title: t('find.notSent'), body: t('find.notSentBody'), tone: 'error' });
    try {
      const { hits, missed } = await findForQuestion(api, computers, q);
      if (over()) return;
      const base = (id: string) => { const c = computers.find((x) => x.id === id); return c ? notesUrl(c) : null; };
      const context = askContext(hits, base, missed, ASK_MAX_TEXT - MARKS - Array.from(q).length, whole ? undefined : computers.length);
      const bot = bots.find((b) => b.key === value), c = running.find((x) => x.id === value);
      if (c) {
        startAgentConversation({
          text: q, context: context.text, contextLabel: t('find.context', { count: context.count }), source: t('title'),
          computer: { id: c.id, project_id: c.projectId, ...(c.serverName ? { server_name: c.serverName } : {}) },
          onStart: (o) => { if (o === 'notSent') failed(); },
        });
      } else if (bot) {
        const left = await leaveForBot({ account, botKey: bot.key, uid: bot.uid, asks: bot.asks, words: `${q}\n\n${context.text}` }, () => !over());
        if (left === null || over()) return;
        if (left === 'before') showToast({ title: t('find.notSent'), body: t('find.botBefore', { bot: bot.name }), tone: 'error' });
        else if (toBots?.kind === 'hub') go(botLinks.item(bot.key));
      }
    } catch { failed(); } finally { asking.current = false; setBusy(false); }
  };
  return (
    <AreaFindAsk
      title={t('find.ask')} question={q} busy={busy} onAsk={() => void ask()}
      who={{
        label: t('find.who'), title: t('find.whoTitle'), value, onChange: setChosen,
        agents: { heading: t('find.agents'), name: (computer) => t('find.agentOn', { computer }), computers: colours ? running.map((c) => ({ ...c, color: c.color ?? colours[c.name] })) : running },
        bots: { heading: t('find.bots'), list: asked.map((b) => ({ id: b.key, name: b.name, computer: computers.find((c) => c.id === b.computer)?.name, off: b.asks ? t('find.botWaits') : undefined })) },
      }}
    />
  );
}

export interface NoteFindProps {
  api: Api;
  /** Every computer of the realm, also those whose notes the list does not show. */
  computers: readonly Computer[];
  /** `computers` is the whole list. */
  whole: boolean;
  /** The notes the page lists: their titles answer at once, and stand in where a computer cannot search. */
  rows: readonly Row[];
  q: string;
  onQ: (q: string) => void;
  sel: string | undefined;
  onOpen: (h: Hit) => void;
  /** Over the list on the page, not in the menu's panel. */
  onPage?: boolean;
}

function Finds({ api, computers, whole, rows, q, sel, onOpen }: Omit<NoteFindProps, 'onQ' | 'onPage'>) {
  const t = useStrings(strings);
  const find = useFind(api, computers, q);
  const only = computers.length === 1;
  const all = withTitles(find.hits, rows, find.on, q);
  const near = useNear(api, computers, q, !find.busy && !all.length);
  const hits = all.length ? all : near?.hits ?? [];
  const busy = find.busy || near === null;
  const which = (state: 'away' | 'titles') => computers.filter((c) => find.on[c.id]?.state === state);
  const silent = which('away'), old = which('titles'), off = computers.filter((c) => c.state !== 'running');
  const part = computers.filter((c) => { const x = find.on[c.id]; return x?.state === 'ok' && (x.partial || near?.missed.has(c.id)); });
  const more = part.length > 0 || Object.values(find.on).some((x) => x.state === 'ok' && x.more);
  // Where only some of the words were found, the words looked for are the telling ones.
  const lit = all.length ? q : askWords(q).join(' ');
  const names = (list: readonly Computer[]) => list.map((c) => c.name).join(', ');
  const again = (list: readonly Computer[]) => ({ label: t('action.tryAgain'), onPress: () => list.forEach(find.again) });
  return (
    <>
      <AskRow api={api} computers={computers} whole={whole} q={q} />
      <AreaFinds
        said={all.length ? t('find.count', { count: more ? 2 : all.length, n: `${formatNumber(all.length)}${more ? '+' : ''}` }) : t(hits.length ? 'find.near' : busy ? 'find.searching' : 'list.none')}
        busy={busy} current={sel}
        rows={hits.map((h) => ({
          id: h.id, title: marked(h.title || t('note.title'), lit, 40), line: h.line ? marked(h.line, lit) : undefined, kind: h.comment ? t('find.comment') : undefined,
          place: [only ? '' : h.computer, h.notebook, h.place].filter(Boolean).join(' / '), when: h.at === null ? undefined : formatRelative(h.at),
        }))}
        onOpen={(id) => { const h = hits.find((x) => x.id === id); if (h) onOpen(h); }}
      />
      <AreaFindNotes notes={[
        ...(silent.length ? [{ id: 'silent', text: t('find.silent', { names: names(silent) }), retry: again(silent) }] : []),
        ...(part.length ? [{ id: 'part', text: t('find.part', { names: names(part) }), retry: again(part) }] : []),
        ...(old.length ? [{ id: 'old', text: t('find.old', { names: names(old) }) }] : []),
        ...(off.length ? [{ id: 'off', text: t('find.off', { names: names(off) }) }] : []),
        ...(whole ? [] : [{ id: 'first', text: t('find.first', { count: computers.length }) }]),
      ]} />
    </>
  );
}

/** The field and, while words stand in it, what it finds. */
export function NoteFind({ onPage, ...p }: NoteFindProps) {
  const t = useStrings(strings);
  const words = p.q.trim().slice(0, 200);
  return (
    <AreaFind label={t('find.field')} value={p.q} onChange={p.onQ} onPage={onPage === true}>
      {canFind(words) ? <Finds {...p} q={words} /> : words ? <AreaFindNotes notes={[{ id: 'short', text: t('find.goOn') }]} /> : null}
    </AreaFind>
  );
}
