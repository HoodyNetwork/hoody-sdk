// "Run a program" (?win=run): the ONE window of the Hub that starts something on a computer. Four ways in: an app, a GitHub
// project, a Docker image, a command.
//   - Opens through useApps, installs through GitHubRun, and a command or an image that is kept running through Programs' own
//     send (the `command` and `image` the Programs page hands in: ../../../programs/runwin). Nothing is sent here in a way of
//     its own.
//   - The window is mounted by Programs and stays mounted when it is closed: an Open that is still going out ends with the
//     place that made it (core run-open-hook).
//   - Its Computer field is the top bar's computer: choosing another one here chooses it there too, as Logs does.
//   - What a computer cannot do today is not offered.
import type { Target } from '@core';
import { Button, Drawer, ReasonButton, listedChoice, useGo, usePageLink, useShellData, useStrings } from '@kit';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ComputerPick, PickField } from '../../../../kit/pick';
import { GitHubPane } from '../../github/GitHubPane';
import { AppHint } from '../AppHint';
import { AppsDialogs } from '../Dialogs';
import { useApps } from '../useApps';
import { AppWay, type Chosen } from './AppWay';
import { ImageFound, ImageTerminal } from './ImageWay';
import { RUN_PARTS, RunForm, WayCards, type RunParts } from './parts';
import type { RunFoot, RunWay } from './run.pure';
import strings from './strings.en.json';

/** A way in Programs draws and sends itself: its foot, its press, and what the last press or the form's own check said. */
interface OwnWay {
  foot: RunFoot;
  go: () => void;
  outcome?: ReactNode;
}
export interface CommandWay extends OwnWay {
  draw: (o: { parts: RunParts; computerField: ReactNode; /** "Firefox is an app", when the command starts one. */ hint: (command: string) => ReactNode }) => ReactNode;
}
export interface ImageWay extends OwnWay {
  /** It opens in a terminal: the launcher's own open, with the launcher's foot. */
  terminal: boolean;
  draw: (o: {
    parts: RunParts; computerField: ReactNode; computer: string;
    found: (image: string, onPick: (image: string) => void) => ReactNode;
    terminal: (image: string) => ReactNode;
  }) => ReactNode;
}

export interface RunWindowProps {
  isOpen: boolean;
  onClose: () => void;
  way: RunWay;
  onWay: (w: RunWay) => void;
  /** From GitHub's project in the address (`gh=`). */
  gh: string | undefined;
  onGh: (key: string | undefined, o?: { replace?: boolean }) => void;
  /** The words the app field opens with (a link's, taken out of the address by the host). */
  words: string;
  onWords: (q: string) => void;
  target: Target | null;
  /** An app was opened, or an earlier one holds it back: its row in the list of opened apps. */
  onApp: (key: string) => void;
  command: CommandWay;
  image: ImageWay;
}

export function RunWindow({ isOpen, onClose, way, onWay, gh, onGh, words, onWords, target, onApp, command, image }: RunWindowProps) {
  const t = useStrings(strings);
  const go = useGo();
  const shell = useShellData();
  const filesLink = usePageLink('files');
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [foot, setFoot] = useState<RunFoot>({});
  const press = useRef<(() => void) | null>(null);
  const led = useRef(false);

  const cid = target?.container.id;
  // What was found on one computer is not on another: an app of the catalogue is on all of them.
  const [on, setOn] = useState(cid);
  if (on !== cid) {
    setOn(cid);
    if (chosen?.item && chosen.item.type !== 'starter') setChosen(null);
  }
  const close = () => {
    setChosen(null);
    onWords('');
    onClose();
  };
  const done = (key: string) => {
    close();
    onApp(key);
  };
  const a = useApps({
    target,
    // The code of an app that asks for one is shown beside its row, after this window: it is not wiped here.
    keepCodes: true,
    nav: {
      select: (key) => { if (key) done(key); },
      onListed: done,
      onHeld: done,
      showFind: (q) => { onWay('app'); onWords(q ?? ''); },
      openFiles: () => { if (filesLink) go(filesLink.href); },
    },
  });

  const realm = shell.realmId === 'all' ? null : shell.realms.find((r) => r.id === shell.realmId) ?? null;
  const rows = useMemo(() => shell.computers.map((c) => ({
    ...listedChoice(c, realm && (realm.color ? { name: realm.name, color: realm.color } : { name: realm.name })),
    ...(c.server?.name ? { server: c.server.name } : {}),
  })), [shell.computers, realm]);
  const here = shell.computers.find((c) => c.id === cid);
  const computer = here?.name || t('run.thisComputer');
  const block = !target ? t('run.needComputer') : here?.running === false ? t('run.off', { computer }) : undefined;
  const unread = shell.computers.length === 0 && shell.computersRead !== undefined;
  const computerField = (
    <PickField label={t('run.computer')}>
      {(field) => (
        <ComputerPick
          {...field}
          computers={unread && shell.computersRead !== 'unknown' ? undefined : rows}
          value={cid}
          onChange={(id) => shell.setComputer?.(id)}
          placeholder={t('run.pickComputer')}
          isDisabled={!shell.setComputer}
          status={shell.computersRead === 'unknown' && unread ? { error: true, onRetry: shell.retryComputers } : undefined}
        />
      )}
    </PickField>
  );
  const common = { a, target, computerField, computer, block, onFoot: setFoot, press };
  // Programs sends a command and an image that is kept running; the launcher opens everything else.
  const own = way === 'command' ? command : way === 'image' && !image.terminal ? image : undefined;
  const f = own?.foot ?? foot;
  const held = own ? block : undefined;
  // "Choose an app." is said once the grey button is pressed, until there is something to press for.
  const quiet = !!f.missing && !held;
  const [told, setTold] = useState(false);
  if (told && !quiet) setTold(false);
  const act = () => (own ? own.go() : press.current?.());
  const word = (w: RunWay) => ({ name: t(`run.way.${w}`), line: t(`run.way.${w}.d`) });
  const off = !f.ready || !!f.busy || !!held;
  const line = held ?? f.line;

  return (
    <>
      <Drawer
        sign="program"
        overlayId="run-program"
        resizeKey="run-program"
        size="md"
        isOpen={isOpen}
        onOpenChange={(o) => { if (!o) close(); }}
        title={t('run.title')}
        subtitle={t('run.sub')}
        dirty={!!f.dirty}
        busy={!!own && !!f.busy}
        {...(f.busy ? {} : { guardParams: ['win'] })}
        outcome={own?.outcome}
        {...(quiet && !told ? {} : off || f.mark !== 'lock' ? { reason: line, reasonIcon: held ? 'info' as const : f.mark ?? 'info' as const } : { safe: line })}
        cancel={f.label ? true : t('run.close')}
        primary={f.label && quiet ? (
          <ReasonButton variant="primary" reason={line ?? ''} onPress={() => setTold(true)}>{f.label}</ReasonButton>
        ) : f.label ? (
          <Button variant="primary" {...(f.icon ? { icon: f.icon } : {})} busy={!!f.busy} isDisabled={off} disabledReason={off ? line : undefined} onPress={act}>{f.label}</Button>
        ) : undefined}
      >
        {isOpen ? (
          <RunForm broad>
            <WayCards
              label={t('run.ways')}
              words={{ app: word('app'), github: word('github'), image: word('image'), command: word('command') }}
              value={way}
              onChange={(w) => { led.current = false; press.current = null; setTold(false); onWay(w); }}
              isDisabled={!!f.busy}
            />
            {way === 'app' ? (
              <AppWay {...common} q={words} onQ={onWords} chosen={chosen} onChosen={setChosen} toGitHub={(key) => { led.current = true; onWords(''); if (key) onGh(key); else onWay('github'); }} />
            ) : way === 'github' ? (
              <GitHubPane a={a} target={target} ready={gh} onReady={onGh} form={{ ...common, led, modelLabel: t('run.git.ai') }} />
            ) : way === 'image' ? image.draw({
              parts: RUN_PARTS, computerField, computer,
              found: (name, onPick) => <ImageFound image={name} target={target} onPick={onPick} />,
              terminal: (name) => <ImageTerminal {...common} image={name} />,
            }) : command.draw({ parts: RUN_PARTS, computerField, hint: (c) => <AppHint target={target} name="" command={c} onOpen={(item) => a.open(item)} /> })}
          </RunForm>
        ) : null}
      </Drawer>
      <AppsDialogs a={a} options="inline" />
    </>
  );
}
