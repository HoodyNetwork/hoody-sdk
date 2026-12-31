// "Keep a program running" (?win=keep), the one window of the Hub that keeps a command of one's own on a computer. The owner
// chose it on 29 December (drawing window-styles/keep-2, "Everything on one page"). Mounted once by the Programs page and kept
// while the page stands, so a send that is still out ends where it began. What is checked, sent, held and checked again is
// ../sandbox/useAdd; the form is KeepForm.tsx.
//   - Only the command has to be given. Everything else has an answer already, and says it.
//   - Its Computer field is the top bar's computer: choosing another one here chooses it there too, as Run a program does.
//   - The address from before this window (?new=1) opens it too.
import { Button, Drawer, Outcome, useGo, usePageLink, useRestartComputer, useSearchParam, useStrings } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RUN_WAY, RUN_WIN, links as appLinks } from '../../apps/links';
import { links as computersLinks } from '../../computers/links';
import { useComputer, useOpScope, useOverview } from '../data';
import { pageFaq } from '../faq';
import { KEEP_WIN, NEW_PARAM, links } from '../links';
import { cameFromRun, takeCommand, toKeep, toRun } from '../runwin/given';
import { nameFor } from '../runwin/name.pure';
import { NoteLine } from '../sandbox/AddFields';
import { EMPTY_ADD, type AddForm } from '../sandbox/addform';
import type { Advanced } from '../sandbox/advanced';
import { useAdd } from '../sandbox/useAdd';
import pageStrings from '../strings.en.json';
import { KeepForm } from './KeepForm';
import { freeName, partsOf, type KeepPart } from './keep.pure';
import strings from './strings.en.json';

/** It starts now, and again after every restart of the computer. */
const START: AddForm = { ...EMPTY_ADD, boot: true };

export function Keep() {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(pageStrings));
  const go = useGo();
  const { target } = useOpScope();
  const computer = useComputer().data;
  const computersLink = usePageLink('computers');
  const [win, setWin] = useSearchParam('win');
  const [old, setOld] = useSearchParam(NEW_PARAM);
  useEffect(() => {
    if (old === undefined) return;
    setOld(undefined, { replace: true });
    if (String(old) === '1') setWin(KEEP_WIN, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per old address
  }, [old]);
  const isOpen = win === KEEP_WIN;
  const setOpen = useCallback((o: boolean) => { if (!o) setWin(undefined, { replace: true, gone: true }); }, [setWin]);
  const openState = useMemo(() => [isOpen, setOpen] as const, [isOpen, setOpen]);

  // Its row opens after the list was read again, only while the page is still here on the computer it was added on.
  const overview = useOverview(isOpen && computer?.running !== false);
  const cid = target?.container.id;
  const now = useRef(cid);
  useEffect(() => {
    now.current = cid;
    return () => void (now.current = undefined);
  }, [cid]);
  // Another program opened while the list is read stays: the toast names the new one.
  const [shownRow] = useSearchParam('sel');
  const row = useRef(shownRow);
  row.current = shownRow;
  const onAdded = async (key: string) => {
    const at = now.current;
    const was = row.current;
    await overview.refetch();
    if (key && at !== undefined && now.current === at && row.current === was) go(links.row(key));
  };

  const list = overview.data;
  const taken = useMemo(() => new Set((list?.programs ?? []).map((p) => p.name)), [list]);
  // A name of its own, made from the folder or the command, that this computer does not have yet.
  const complete = (f: AddForm, adv: Advanced): AddForm => (f.mode === 'keep' && !f.name.trim() ? { ...f, name: freeName(nameFor(f.command, adv.directory), taken) } : f);
  // Put aside while an app opens, or handed over by Run a program (More settings in Keep). It ends with the page.
  useEffect(() => () => void (toKeep.current = null), []);
  // The page opens the app once this window has left the address: two moves at the same moment would lose the second one.
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    if (next === null || isOpen) return;
    setNext(null);
    go(next);
  }, [next, isOpen, go]);
  const [open, setParts] = useState<Partial<Record<KeepPart, boolean>>>({});
  const show = (part: KeepPart, o: boolean) => setParts((was) => ({ ...was, [part]: o }));
  // A field with a problem has to be in sight, in every fold it stands in.
  const onMarked = (fields: readonly string[]) => setParts((was) => ({ ...was, ...Object.fromEntries(fields.flatMap(partsOf).map((p) => [p, true])) }));
  const add = useAdd({ target, onAdded, openState, empty: START, keepTyped: true, complete, aside: toKeep, onMarked, onAppOpened: (key) => setNext(appLinks.app(key)) });

  // A command typed on the page before the window opened (handed over in memory, never in the address).
  useEffect(() => {
    if (!isOpen) return;
    const given = takeCommand();
    if (given) add.set('command')(given);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [isOpen]);

  // The name was taken between the list's read and the send: the field that settles it comes into sight.
  const nameTaken = add.shown?.kind === 'notSent' && add.shown.why === 'taken';
  useEffect(() => {
    if (nameTaken) setParts((was) => ({ ...was, more: true }));
  }, [nameTaken]);

  // Opened out of Run a program: the way back takes everything along.
  const [, setWay] = useSearchParam(RUN_WAY);
  const [fromRun, setFromRun] = useState(false);
  useEffect(() => setFromRun(isOpen && cameFromRun()), [isOpen]);
  const back = () => add.handOver(toRun, () => {
    setWay('command', { replace: true });
    setWin(RUN_WIN, { replace: true, gone: true });
  });

  const { keep, form } = add;
  const empty = add.typed.command.trim() === '';
  const later = keep && !form.boot;
  const said = add.shown
    ? <NoteLine t={add.t} out={add.shown} mode={form.mode} name={form.name.trim()} />
    : add.showErrors && add.problems.length > 0 && !empty
      ? <Outcome outcome="not_sent" title={add.t('np.fixFirst')} wrap /* noDetails: the Hub's own field checks; nothing was sent */ />
      : undefined;
  // A computer that is off is started from here, with the left menu's own call; the form stays as it is.
  const off = target !== null && computer?.running === false;
  const starting = useRestartComputer({ ...(computer && cid ? { computer: { id: cid, name: computer.name } } : {}), target, look: 'text' });
  const block = !target ? t('needComputer') : off ? t('off', { computer: computer.name || t('thisComputer') }) : empty ? t('needCommand') : undefined;

  return (
    <Drawer
      sign="terminal"
      scene="terminal"
      overlayId="programs-new-program"
      resizeKey="programs-new-program"
      size="md"
      isOpen={isOpen}
      onOpenChange={(o) => {
        if (o) return;
        setOpen(false);
        setParts({});
        add.reset();
      }}
      title={add.t('np.title')}
      subtitle={t('sub')}
      dirty={add.dirty}
      busy={add.busy}
      {...(add.busy ? {} : { guardParams: ['win'] })}
      outcome={said}
      {...(block ? { reason: off ? <>{starting.line ?? (starting.action === null ? block : t('off.short', { computer: computer?.name || t('thisComputer') }))} {starting.action}</> : block, reasonIcon: 'info' as const } : later ? { reason: t('later'), reasonIcon: 'info' as const } : said ? {} : { safe: t(keep ? 'stop' : 'result') })}
      primary={
        <Button variant="primary" icon={later ? 'plus' : 'play'} busy={add.busy} isDisabled={!!block || add.busy} disabledReason={block} onPress={() => void add.send()}>
          {t(add.busy ? 'starting' : later ? 'save' : keep ? 'start' : 'once')}
        </Button>
      }
    >
      {isOpen ? (
        <KeepForm
          add={add} target={target} computer={computer?.name ?? ''} open={open} onOpen={show}
          freeName={freeName(form.name.trim() || nameFor(form.command, add.adv.directory), taken)} nameTaken={nameTaken} startDone={byId.startDone}
          onBack={fromRun ? back : undefined}
          onAccess={computersLink?.kind === 'hub' && computer?.handle ? () => go(computersLinks.permissions(computer.handle)) : undefined}
        />
      ) : null}
    </Drawer>
  );
}
