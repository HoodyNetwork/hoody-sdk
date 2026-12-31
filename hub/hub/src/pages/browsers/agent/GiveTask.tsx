// "Ask an agent" from the wall and from New browsers: the task first, for one browser, for several, or for browsers the agent opens itself.
import { Dialog, Notice, TextButton, byLocale, showToast, useGo, useKeptWords, useStrings } from '@kit';
import { ComputerPick, PickField, PickTiles } from '@kit/pick';
import { useMemo, useState } from 'react';
import { chatLink } from '../../ai/links';
import { useTitle } from '../farm';
import { browserLink } from '../links';
import type { Item, Machine } from '../logic';
import { Where } from '../Where';
import { AskAgent } from './AskAgent';
import { useChatRealm, useOutside } from './realm';
import { useWorkers, type Worker } from './workers';
import strings from './strings.en.json';
import s from './agent.module.css';

const NAMED = 4;
type How = 'one' | 'each';

/** The way "Let an agent do something" among the ways to start browsers. */
export function useAgentWay() {
  const t = useStrings(strings);
  return { label: t('way'), description: t('wayWhy'), className: s.ways };
}

const listFmt = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));

export function GiveTask({ rows: asked, machines, initial, close, given, back }: {
  /** The browsers it is about; none: the agent opens its own, on a computer of `machines`. */
  rows: readonly Item[];
  machines?: readonly Machine[];
  initial?: string | undefined;
  close: () => void;
  given?: () => void;
  /** To the other ways to start browsers. */
  back?: () => void;
}) {
  const t = useStrings(strings);
  const go = useGo();
  const title = useTitle();
  const workers = useWorkers();
  const [sending, setSending] = useState(false);
  // The browsers it was opened for: the same words never stand under others.
  const [about] = useState(() => `task:${asked.map((row) => row.id).sort().join(',')}`);
  // Browsers the agent can't reach, taken out here. They stay chosen on the wall.
  const [left, setLeft] = useState<readonly string[]>([]);
  const rows = useMemo(() => asked.filter((row) => !left.includes(row.id)), [asked, left]);
  const [words, setWords] = useKeptWords(`browser:${about}`, { form: true, mentions: `browser|${about}`, sending });
  const [how, setHow] = useState<How>('one');
  const [picked, setPicked] = useState(initial);
  const own = rows.length === 0;
  // Where the agent can run: beside one of its browsers (the others it reaches by their web addresses), or on any computer when it opens its own.
  const places: readonly Machine[] = own ? machines ?? [] : [...new Map(rows.map((row) => [row.computer.id, row.computer])).values()];
  const computer = places.find((m) => m.id === picked) ?? places[0];
  const realm = useChatRealm(computer?.id ?? '');
  const outside = useOutside(rows, realm.realm);
  if (!computer) return null;
  const single = rows.length === 1 ? rows[0] : undefined;
  // Said, not refused: the person may want exactly that.
  const taken = rows.filter((row) => workers.of(row) || (row.entry?.session?.use?.agents ?? 0) > 0).length;
  const started = (last: Worker) => {
    given?.();
    if (own) {
      // This window stands in the address: the chat takes its place there (closing first would win over the way to the chat).
      go(chatLink(last) || '/ai', { gone: true, replace: true });
      return;
    }
    close();
    // One agent: the person goes where it can be watched. Several: the wall shows them all.
    // The task is sent: `gone` lets the window's question about unsent words pass.
    if (single) go(browserLink(single.id), { gone: true });
    else if (how === 'one') go(chatLink(last) || '/ai', { gone: true });
    else showToast({ tone: 'ok', title: t('startedEach', { count: rows.length }) });
  };
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) close(); }} overlayId="browsers-task" size="lg" sign="terminal" dirty={words.trim() !== ''} guardParams={['sel', 'win']}
      title={own ? t('taskOwn') : t('taskIn', { count: rows.length })} {...(own ? { why: t('taskOwnWhy') } : {})} {...(back ? { footer: <TextButton onPress={back}>{t('otherWays')}</TextButton> } : {})}>
      {!own && <ul className={s.about}>
        {rows.slice(0, NAMED).map((row) => <li key={row.id}><strong>{title(row)}</strong><Where at={row} /></li>)}
        {rows.length > NAMED && <li>{t('andMore', { count: rows.length - NAMED })}</li>}
      </ul>}
      {taken > 0 && <p className={s.quiet}>{single ? t('besideBusy') : t('taken', { count: taken })}</p>}
      {rows.length > 1 && <PickTiles label={t('how')} value={how} onChange={setHow} options={[
        { value: 'one', label: t('how.one'), description: t('how.oneWhy') },
        { value: 'each', label: t('how.each'), description: t('how.eachWhy', { count: rows.length }) },
      ]} />}
      {places.length > 1 && <PickField label={t(own ? 'onComputer' : how === 'each' ? 'runOn' : 'runsOn')}>{(field) => <ComputerPick {...field} value={computer.id} onChange={setPicked} computers={places} />}</PickField>}
      {outside.length > 0 && <Notice level="warn">
        {t('outside', { count: outside.length, computer: computer.name, computers: listFmt().format([...new Set(outside.map((row) => row.computer.name))]) })}{' '}
        {!sending && <TextButton onPress={() => setLeft([...left, ...outside.map((row) => row.id)])}>{t('leaveOut', { count: outside.length })}</TextButton>}
      </Notice>}
      <AskAgent rows={rows} each={how === 'each'} at={{ id: computer.id, name: computer.name, project: computer.project_id, server: computer.server_name }} realm={realm}
        draft={about} words={words} setWords={setWords} onSending={setSending} focus onStarted={started} />    </Dialog>
  );
}
