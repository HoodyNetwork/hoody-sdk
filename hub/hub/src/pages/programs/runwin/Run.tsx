// The host of "Run a program" (?win=run), mounted once by the Programs page and kept while the page stands. It reads the
// window's address, keeps what is typed for a command (../sandbox/useAdd: the same checks, send, hold and Check as Keep a
// program running) and for a Docker image (./docker), and shows what was started: a program in the list, an app under Apps. The
// window itself, with its two other ways in, is the launcher's (../../apps/launch/run), loaded the first time it is asked for.
import { Outcome, lazyPanel, useGo, useSearchParam, useStrings } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GH_PARAM, LAUNCH_PARAM, LAUNCH_Q, RUN_WAY, RUN_WIN, links as appLinks, loadLauncher } from '../../apps/links';
import { useLinkWho } from '../../computers/links';
import { useOpScope, useOverview } from '../data';
import { freeName } from '../keep/keep.pure';
import { KEEP_WIN, links } from '../links';
import { NoteLine } from '../sandbox/AddFields';
import { EMPTY_ADD, type AddForm } from '../sandbox/addform';
import type { Advanced } from '../sandbox/advanced';
import { useAdd } from '../sandbox/useAdd';
import { CommandForm } from './CommandForm';
import { useDockerWay } from './docker/useDockerWay';
import { leaveRun, takeCommand, toKeep, toRun } from './given';
import { nameFor } from './name.pure';
import strings from './strings.en.json';

const RunWindow = lazyPanel(() => loadLauncher(), 'RunWindow', { fallback: null });

/** Kept running means here: now, and again after every restart of the computer. */
const START: AddForm = { ...EMPTY_ADD, boot: true };

const WAYS = ['app', 'github', 'image', 'command'] as const;

export function Run() {
  const t = useStrings(strings);
  const go = useGo();
  const { target } = useOpScope();
  const [win, setWin] = useSearchParam('win');
  const [wayParam, setWay] = useSearchParam(RUN_WAY);
  const [gh, setGh] = useSearchParam(GH_PARAM);
  const [launch, setLaunch] = useSearchParam(LAUNCH_PARAM);
  const [asked, setAsked] = useSearchParam(LAUNCH_Q);
  // An address from before this window (`launch=1`, with or without a window of the old launcher) opens it too.
  const old = launch === '1';
  useEffect(() => {
    if (!old) return;
    if (win === 'github') setWay('github', { replace: true });
    setLaunch(undefined, { replace: true });
    setWin(RUN_WIN, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per old address
  }, [old]);
  const isOpen = win === RUN_WIN;
  const [was, setWas] = useState(false);
  if (isOpen && !was) setWas(true);

  // The words stay out of the address (they can hold a secret): a link's are taken out of it at once.
  const [words, setWords] = useState('');
  useEffect(() => {
    if (asked === undefined || (!isOpen && !old)) return;
    setWords(String(asked));
    setAsked(undefined, { replace: true });
  }, [asked, isOpen, old, setAsked]);

  const project = gh === undefined || gh === '' ? undefined : String(gh);
  const way = project ? 'github' : WAYS.find((w) => w === wayParam) ?? 'app';
  const close = useCallback(() => {
    // The window has asked by then, or what it was for is done.
    setWin(undefined, { replace: true, gone: true });
    setWay(undefined, { replace: true });
    setGh(undefined, { replace: true });
  }, [setWin, setWay, setGh]);

  // Its row opens after the list was read again, only while the page is still here on the computer it was added on.
  const overview = useOverview(isOpen && (way === 'command' || way === 'image'));
  const cid = target?.container.id;
  const who = useLinkWho(cid, null, isOpen && way === 'command');
  const now = useRef(cid);
  useEffect(() => {
    now.current = cid;
    return () => void (now.current = undefined);
  }, [cid]);
  const onAdded = async (key: string) => {
    const at = now.current;
    await overview.refetch();
    if (key && at !== undefined && now.current === at) go(links.row(key));
  };
  const openState = useMemo(() => [isOpen, (o: boolean) => { if (!o) close(); }] as const, [isOpen, close]);
  const showApp = (key: string) => go(appLinks.app(key));
  // A name of its own, made from the folder or the command, that this computer does not have yet.
  const programs = overview.data?.programs;
  const taken = useMemo(() => new Set((programs ?? []).map((p) => p.name)), [programs]);
  const complete = (f: AddForm, adv: Advanced): AddForm => (f.mode === 'keep' && !f.name.trim() ? { ...f, name: freeName(nameFor(f.command, adv.directory), taken) } : f);
  // What Keep hands back stands here again. It ends with the page.
  useEffect(() => () => void (toRun.current = null), []);
  const add = useAdd({ target, onAdded, openState, empty: START, keepTyped: true, complete, aside: toRun });
  // The page's own field hands its command over as the window opens.
  const { setForm } = add;
  useEffect(() => {
    if (!isOpen || way !== 'command') return;
    const command = takeCommand();
    if (command !== undefined) setForm((f) => ({ ...f, command }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening; the setter is React's own
  }, [isOpen, way]);

  // An image has a form and a send of its own. A link's words name the image; the page's own field may hand over a whole
  // `docker run` line, in memory only, for it can hold a password.
  const { way: image, docker } = useDockerWay({ target, on: isOpen && way === 'image', openState, onAdded, taken });
  useEffect(() => {
    if (!isOpen || way !== 'image') return;
    const line = takeCommand();
    if (line !== undefined) {
      if (!docker.paste(line)) docker.change({ image: line });
    } else if (words) docker.change({ image: words });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening and per link
  }, [isOpen, way, words]);

  const keep = add.keep;
  const empty = add.typed.command.trim() === '';
  const send = () => {
    void add.send();
  };
  /** Every other setting stands in Keep a program running, once in the Hub: all that is typed goes along, and comes back. */
  const more = () => add.handOver(toKeep, () => {
    leaveRun();
    setWay(undefined, { replace: true });
    setWin(KEEP_WIN, { replace: true, gone: true });
  });
  // A field of Keep's with a problem is not in sight here: the line says where it is.
  const elsewhere = add.problems.some((p) => p.field !== 'command' && p.field !== 'directory');
  const said = add.shown
    ? <NoteLine t={add.t} out={add.shown} mode={add.form.mode} name={add.form.name.trim()} />
    : add.showErrors && add.problems.length > 0 && !empty
      ? <Outcome outcome="not_sent" title={elsewhere ? t('cmd.fix', { window: add.t('np.title') }) : add.t('np.fixFirst')} wrap /* noDetails: the Hub's own field checks; nothing was sent */ />
      : undefined;
  const later = keep && !add.form.boot;

  if (!was) return null;
  return (
    <RunWindow
      isOpen={isOpen}
      onClose={() => { add.reset(); docker.add.reset(); docker.clear(); close(); }}
      way={way}
      onWay={(w) => { setGh(undefined, { replace: true }); setWay(w === 'app' ? undefined : w, { replace: true }); }}
      gh={project}
      onGh={(key) => { if (!key) setWay('github', { replace: true }); setGh(key, { replace: true }); }}
      words={words}
      onWords={setWords}
      target={target}
      onApp={showApp}
      command={{
        draw: (o) => <CommandForm add={add} target={target} onMore={more} {...o} />,
        foot: {
          label: t(add.busy ? 'cmd.starting' : later ? 'cmd.save' : keep ? 'cmd.keep' : 'cmd.once'), icon: later ? 'plus' : 'play', ready: !empty, busy: add.busy, dirty: add.dirty,
          line: empty ? t('cmd.none') : later ? t('cmd.saved') : who, mark: empty || later ? 'info' : 'globe', missing: empty,
        },
        go: send,
        ...(said ? { outcome: said } : {}),
      }}
      image={image}
    />
  );
}
