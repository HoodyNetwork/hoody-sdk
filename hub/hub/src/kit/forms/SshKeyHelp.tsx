// SshKeyHelp: the one way the Hub explains getting an SSH key, wherever a key is added (Keys > SSH
// key, the SSH key drawer, the Get a computer form). Two ways, one shown at a time; a button swaps them:
// - Make one here: WebCrypto Ed25519 (sshKey.ts), then two steps, one open at a time: download the file (which also puts
//   the public line into the form's field), then save and connect. The private file is downloaded once, then wiped from
//   memory; it is never stored, logged, shown or sent. The public line shows only after that download, so nobody sets a
//   key whose private half they never got. Nothing is sent here: the form's own Save sends the public line.
//   Wiped too on a route change, a context end (realm switch, sign-out) and unmount.
// - Or a terminal, in its place: ssh-keygen with the computer's own file name, per system (Windows, macOS, Linux). Its
//   button goes while a key made here is on its way (Discard brings it back), and it shows by itself where the browser
//   cannot make keys.
// Each key gets its own file, named for the computer plus a random tag (sshKeyFileName): the API refuses a key another
// computer already uses, so reusing id_ed25519 would fail, and a new key must never overwrite an older one. Every
// command, the move, the connect line and the SSH config, uses that one name. The config takes ~/ (OpenSSH expands it
// on every system; it does not read PowerShell's $env:).
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { save } from '@core';
import { Button, cx } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { TextButton } from '../controls/Link';
import { SegmentedControl } from '../controls/SegmentedControl';
import { CodeBlock } from '../data/Ids';
import { Track, TrackStep } from '../data/Track';
import { Icon, type IconName, type IconTone } from '../icons';
import { Row, Stack } from '../layouts/Stack';
import { InfoTip } from '../overlays/InfoTip';
import { useStrings } from '../strings';
import f from './fields.module.css';
import { useFieldLock } from './lock';
import { makeSshKey, sshKeyFileName, sshKeyTag } from './sshKey';
import { useWipeOn } from './wipe';
import s from './SshKeyHelp.module.css';
import strings from './SshKeyHelp.strings.en.json';
import { OSES, guessKeyOs, sshKeyCommands, type KeyOs } from './SshKeyHelp.pure';

export { guessKeyOs, sshKeyCommands, type KeyOs } from './SshKeyHelp.pure';

/** The private file is a few hundred bytes; anything bigger is not this key. */
const MAX_KEY_BYTES = 8192;

type Made = { state: 'idle' } | { state: 'making' } | { state: 'unsupported' } | { state: 'notSaved' } | { state: 'made'; file: string } | { state: 'saved'; file: string; publicLine: string };

/** The steps of a key made here, by their Track id. */
type StepId = 'file' | 'save';

export interface SshKeyHelpProps {
  /** The computer's SSH address, when it has one: the steps end with the connect command. */
  host?: string;
  /** The computer's name: the key file is named for it (hoody-<name>). */
  computer?: string;
  /** The system shown first (defaults to the browser's). */
  os?: KeyOs;
  /** Start expanded when uncontrolled. */
  defaultExpanded?: boolean;
  /** The help stands inside another fold ("More options"): it shows open under its own line, with no second fold. */
  inFold?: boolean;
  /** Puts a key made here into the form's field, with the file it was downloaded as: called once its private file is
   *  downloaded. It must send nothing (the form's own Save does). An empty line takes the key out again: the person makes
   *  another one instead. False: the field did not take it, and "Use this key" offers it again. Without it, the public
   *  line is shown to copy. */
  onKey?: (publicLine: string, file: string) => void | boolean;
  /** The field's text now. When this key is no longer in it (cleared, or another one typed), "Use this key" offers it
   *  again, and making a new key leaves the other text alone. */
  value?: string;
  /** The words on the form's own save button: the last step says to press it. */
  saveLabel?: string;
  /** The form shows the last steps itself once the key is saved (SshKeyFinish). Without it they stand here, since a form
   *  that closes on save would take them with it. */
  finishesAfterSave?: boolean;
  /** The field is not filled, and "Use this key" waits (shown off, not hidden), while the field is locked outside a Form
   *  (a send in flight). */
  isDisabled?: boolean;
  /** Every key line the host has started sending for this computer. Once this key is among them, the lines about saving it
   *  go for good: the host's own outcome says what happened, and a send whose outcome was never proved never reads as
   *  "nothing was sent" again. */
  sentKeys?: readonly string[];
}

/** The same key: its type and key data (the comment may differ). */
const sameKey = (a: string, b: string): boolean => a.trim().split(/\s+/).slice(0, 2).join(' ') === b.trim().split(/\s+/).slice(0, 2).join(' ');

/** A sentence and its info sign: the sign follows the last word and never stands on a line of its own. */
function Said({ children, tip }: { children: string; tip: ReactNode }) {
  return (
    <>
      <span className={s.said}>{children}</span>
      <span className={s.tip}>{tip}</span>
    </>
  );
}

/** One quiet line with its icon: why the key is safe, or a warning. A div: its tip may hold a control with its own box. */
function Quiet({ icon, tone, children, tip }: { icon: IconName; tone?: IconTone; children: string; tip?: ReactNode }) {
  return (
    <div className={s.quiet}>
      <Icon name={icon} size="sm" tone={tone} />
      <span>{tip ? <Said tip={tip}>{children}</Said> : children}</span>
    </div>
  );
}

/** What only some people need, under its own small line. The help is a fold already, so this stands open: no fold in a fold. */
function Small({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <Stack gap={1}>
        <p className={cx(s.say, s.small)}>{title}</p>
        {children}
      </Stack>
    </div>
  );
}

function OsSwitch({ value, onChange }: { value: KeyOs; onChange: (os: KeyOs) => void }) {
  const t = useStrings(strings);
  return <SegmentedControl label={t('sshhelp.os')} items={OSES.map((id) => ({ id, label: t(`sshhelp.os.${id}`) }))} value={value} onChange={onChange} />;
}

/** One box to paste into a terminal: long lines wrap (Copy gives each whole), its Copy button names what it copies. */
function Command({ name, code }: { name: string; code: string }) {
  const t = useStrings(strings);
  return <CodeBlock label={name} code={code} copyLabel={t('sshhelp.copyStep', { caption: name })} lang="shell" wrap />;
}

/** The lines for the person's SSH config, so that `ssh <address>` is enough. */
function ConfigLines({ path, code }: { path: string; code: string }) {
  const t = useStrings(strings);
  return (
    <Stack gap={2}>
      <p className={f.description}>{t('sshhelp.config', { path })}</p>
      <Command name={t('sshhelp.configName')} code={code} />
    </Stack>
  );
}

/** The end of a downloaded key: move the file into .ssh, then connect with it (when a host is known). The made key keeps
 *  the name it was made with, even if the computer's name is edited after. */
function FinishSteps({ os, onOs, file, host }: { os: KeyOs; onOs: (os: KeyOs) => void; file: string; host?: string }) {
  const t = useStrings(strings);
  const k = sshKeyCommands(os, file, host);
  return (
    <Stack gap={4}>
      <OsSwitch value={os} onChange={onOs} />
      <Stack gap={2}>
        <p className={s.say}>{t(`sshhelp.open.${os}`)}</p>
        <Command name={t(`sshhelp.move.${os}`)} code={`${k.folder}\n${k.move}`} />
        <p className={f.description}>{t(`sshhelp.moves.${os}`)}</p>
        <Small title={t('sshhelp.elsewhere')}>
          <p className={f.description}>{t('sshhelp.moveElsewhere')}</p>
        </Small>
      </Stack>
      {k.connect && k.config ? (
        <Stack gap={2}>
          <p className={s.say}>{t('sshhelp.connect.now')}</p>
          <Command name={t('sshhelp.connect')} code={k.connect} />
          <Small title={t('sshhelp.shorter')}>
            <ConfigLines path={k.configPath} code={k.config} />
          </Small>
        </Stack>
      ) : (
        <p className={f.description}>{t('sshhelp.connectLater')}</p>
      )}
    </Stack>
  );
}

export interface SshKeyFinishProps {
  /** The key file's name as it was downloaded (sshKeyFileName). */
  file: string;
  /** Host to use in the example connection command. */
  host?: string;
  /** Operating system to show instructions for. */
  os?: KeyOs;
  /** The computer that now has the key, by name: the steps start with a line that says so, and it takes the focus (they
   *  stand where the form was, and the button that was pressed is gone). Without it the page says so itself. */
  savedOn?: string;
}

/** After a key made here was set: the steps to put its private half in place and connect, per system. */
export function SshKeyFinish({ file, host, os, savedOn }: SshKeyFinishProps) {
  const t = useStrings(strings);
  const [shown, setShown] = useState<KeyOs>(() => os ?? guessKeyOs());
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => line.current?.focus(), []);
  const steps = <FinishSteps os={shown} onOs={setShown} file={file} {...(host ? { host } : {})} />;
  if (!savedOn) return steps;
  return (
    <Stack gap={4}>
      <p ref={line} tabIndex={-1} className={s.done}>
        <Icon name="check" size="sm" tone="ok" />
        <span>{t('sshhelp.done', { computer: savedOn })}</span>
      </p>
      {steps}
    </Stack>
  );
}

/** The other way: the system first (the commands follow it), then make, copy and paste, each with its one command and the
 *  warnings that belong to it. Connecting comes after the key is saved, so it is last. */
function TerminalSteps({ os, onOs, file, host }: { os: KeyOs; onOs: (os: KeyOs) => void; file: string; host?: string }) {
  const t = useStrings(strings);
  const k = sshKeyCommands(os, file, host);
  return (
    <Stack gap={3}>
      <OsSwitch value={os} onChange={onOs} />
      {/* No state of its own (the Hub cannot see a terminal): three numbered steps, all shown. */}
      <Track flat level={5} label={t('sshhelp.steps')} className={s.track}>
        <TrackStep id="term-make" state="later" name={t('sshhelp.makeCmd')}>
          <Stack gap={2}>
            <p className={s.say}>{t(`sshhelp.open.${os}`)}</p>
            <Command name={t('sshhelp.makeCmd')} code={`${k.folder}\n${k.make}`} />
            <p className={f.description}>{t('sshhelp.note.folder')}</p>
            <p className={f.description}>{t('sshhelp.note.passphrase')}</p>
            <p className={f.description}>{t('sshhelp.note.exists')}</p>
            {os === 'windows' && <p className={f.description}>{t('sshhelp.note.openssh')}</p>}
          </Stack>
        </TrackStep>
        <TrackStep id="term-copy" state="later" name={t(`sshhelp.copy.${os}`)}>
          <Stack gap={2}>
            <Command name={t(`sshhelp.copy.${os}`)} code={k.copy} />
            <Quiet icon="warn" tone="warn">
              {t('sshhelp.note.pub', { file })}
            </Quiet>
          </Stack>
        </TrackStep>
        <TrackStep id="term-paste" state="later" name={t('sshhelp.paste')}>
          <p className={f.description}>{t('sshhelp.one', { file })}</p>
        </TrackStep>
      </Track>
      {k.connect && k.config ? (
        <Small title={t('sshhelp.connect.after')}>
          <Command name={t('sshhelp.connect')} code={k.connect} />
          <ConfigLines path={k.configPath} code={k.config} />
        </Small>
      ) : (
        <p className={f.description}>{t('sshhelp.connectLater')}</p>
      )}
    </Stack>
  );
}

/** Show the available instructions for providing a public key. */
export function SshKeyHelp({ host, computer, os, defaultExpanded, inFold, onKey, value, saveLabel, finishesAfterSave, sentKeys, isDisabled }: SshKeyHelpProps) {
  const t = useStrings(strings);
  const [shown, setShown] = useState<KeyOs>(() => os ?? guessKeyOs());
  const [made, setMade] = useState<Made>({ state: 'idle' });
  /** The form's field took this key. */
  const [filled, setFilled] = useState(false);
  // A locked Form's field is not filled: "Use this key" waits, shown off. Make, Download and Discard stay live.
  const locked = useFieldLock(isDisabled);
  const [expanded, setExpanded] = useState(defaultExpanded ?? false);
  const [termOpen, setTermOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const makeButton = useRef<HTMLButtonElement>(null);
  const termSteps = useRef<HTMLElement>(null);
  // The terminal steps' name: one tag per mount, so every command shown names the same new file.
  const [tag] = useState(sshKeyTag);
  const file = sshKeyFileName(computer, tag);

  // The button that was pressed goes with its step, so the focus goes to what comes next: the new step's name, or the
  // control that is left. Only when it was inside the help; a person who moved on while the key was being made keeps
  // their place.
  const next = useRef<StepId | 'make' | 'term' | null>(null);
  const goOn = (to: StepId | 'make' | 'term') => {
    next.current = box.current?.contains(document.activeElement) ? to : null;
  };
  useEffect(() => {
    const to = next.current;
    if (to === null) return;
    next.current = null;
    const el = to === 'make' ? makeButton.current : to === 'term' ? termSteps.current : box.current?.querySelector<HTMLElement>(`[data-step="${to}"] [tabindex="-1"]`);
    el?.focus();
  });

  // The private file lives here only, never in state: wiped after its one download or on any end below.
  const priv = useRef<{ bytes: Uint8Array; publicLine: string } | null>(null);
  // Bumped by every wipe: a key still being made when the place ended is wiped as it arrives, never shown.
  const gen = useRef(0);
  const wipe = () => {
    gen.current++;
    priv.current?.bytes.fill(0);
    priv.current = null;
    setMade((m) => (m.state === 'idle' || m.state === 'unsupported' || m.state === 'notSaved' ? m : { state: 'idle' }));
    setFilled(false);
  };
  useWipeOn(wipe);
  useEffect(
    () => () => {
      gen.current++;
      priv.current?.bytes.fill(0);
      priv.current = null;
    },
    [],
  );

  const make = async () => {
    goOn('make');
    wipe();
    const mine = gen.current;
    setMade({ state: 'making' });
    // A key made here gets its own tag: a second key never shares the first one's file name.
    const keyFile = sshKeyFileName(computer, sshKeyTag());
    const pair = await makeSshKey(keyFile);
    if (gen.current !== mine) {
      pair?.privateFile.fill(0);
      return;
    }
    if (!pair) {
      goOn('term');
      setTermOpen(true);
      setMade({ state: 'unsupported' });
      return;
    }
    priv.current = { bytes: pair.privateFile, publicLine: pair.publicLine };
    goOn('file');
    setMade({ state: 'made', file: keyFile });
  };

  const download = () => {
    const held = priv.current;
    if (!held || made.state !== 'made') return;
    // Once only: the bytes are wiped whether or not the browser kept the file ("Didn't get the file?" makes another),
    // and when the download itself fails (then nothing public is offered: that key can never be used).
    let ok = false;
    try {
      // The type keeps the name: without one, Chrome reads the file as text and adds .txt, and the move command misses it.
      ok = 'ok' in save(made.file, [held.bytes], { maxBytes: MAX_KEY_BYTES, type: 'application/octet-stream' });
    } catch {
      ok = false;
    } finally {
      held.bytes.fill(0);
      priv.current = null;
    }
    goOn(ok ? 'save' : 'make');
    setMade(ok ? { state: 'saved', file: made.file, publicLine: held.publicLine } : { state: 'notSaved' });
    // The public half goes into the form's field at once, so there is nothing to copy. Only the form's own Save sends it.
    if (ok && !locked) fill(held.publicLine, made.file);
  };

  const fill = (publicLine: string, keyFile: string) => {
    if (onKey) setFilled(onKey(publicLine, keyFile) !== false);
  };

  const saved = made.state === 'saved' ? made : null;
  const inField = saved !== null && filled && (value === undefined || sameKey(value, saved.publicLine));
  const sent = saved !== null && (sentKeys?.some((k) => sameKey(k, saved.publicLine)) ?? false);
  const again = () => {
    // The key given up leaves the field too: its file never came, so it must not be saved. Other text there is left alone.
    if (inField && !locked) onKey?.('', '');
    void make();
  };
  // The whole answer to "is that safe?" (what is sent, never kept, no passphrase), until the file is downloaded.
  const about = <InfoTip text={t('sshhelp.safe.more')} subject={t('sshhelp.track')} />;

  const swap = (terminal: boolean) => {
    goOn(terminal ? 'term' : 'make');
    setTermOpen(terminal);
  };
  const body = (
      <>
        <section aria-label={t('sshhelp.make.title')}>
          <Stack gap={3}>
            {/* Always there, empty or not, so that what it comes to say is announced. */}
            <div role="status" className={s.now}>
              {made.state === 'unsupported' && <Quiet icon="warn" tone="warn">{t('sshhelp.make.unsupported')}</Quiet>}
              {made.state === 'notSaved' && <Quiet icon="warn" tone="warn">{t('sshhelp.made.notSaved')}</Quiet>}
            </div>
            {!termOpen && (made.state === 'idle' || made.state === 'making' || made.state === 'notSaved') && (
              <>
                {/* The main button only where the form is about the key (its Save waits for one). In a larger form, as Get a
                    computer, the footer has the one main button. */}
                <Row>
                  <Button ref={makeButton} variant={finishesAfterSave ? 'primary' : 'secondary'} icon="key" chip={false} busy={made.state === 'making'} onPress={() => void make()}>
                    {made.state === 'making' ? t('sshhelp.make.busy') : t('sshhelp.make.go')}
                  </Button>
                </Row>
                <Quiet icon="lock" tip={about}>
                  {t('sshhelp.safe')}
                </Quiet>
              </>
            )}
            {(made.state === 'made' || saved) && (
              <Track label={t('sshhelp.track')} level={4} className={s.track} open={saved ? 'save' : 'file'}>
                <TrackStep id="file" state={saved ? 'done' : 'now'} name={t('sshhelp.step.file')} why={saved ? undefined : <Said tip={about}>{t('sshhelp.step.file.why')}</Said>}>
                  {saved ? null : (
                    <Row wrap>
                      <Button variant="primary" icon="download" chip={false} onPress={download}>
                        {t('sshhelp.made.download')}
                      </Button>
                      <Button
                        variant="ghost"
                        onPress={() => {
                          goOn('make');
                          wipe();
                        }}
                      >
                        {t('sshhelp.made.discard')}
                      </Button>
                    </Row>
                  )}
                </TrackStep>
                <TrackStep
                  id="save"
                  state={saved ? 'now' : 'later'}
                  name={t(finishesAfterSave ? 'sshhelp.step.save' : 'sshhelp.step.finish')}
                  why={inField ? t('sshhelp.saved.used') : undefined}
                >
                  {saved ? (
                    <Stack gap={4}>
                      {/* What to do now. Always there while the step is open, so that a change of it is announced. */}
                      <div role="status" className={s.now}>
                        {inField && !sent && saveLabel && <p className={s.say}>{t(finishesAfterSave ? 'sshhelp.save.press' : 'sshhelp.save.closes', { button: saveLabel })}</p>}
                        {onKey && !inField && !sent && <p className={f.description}>{computer ? t('sshhelp.saved.notYetOn', { computer }) : t('sshhelp.saved.notYet')}</p>}
                      </div>
                      {onKey && !inField && (
                        <Row>
                          <Button
                            variant="primary"
                            icon="check"
                            chip={false}
                            isDisabled={locked}
                            onPress={() => {
                              goOn('save');
                              fill(saved.publicLine, saved.file);
                            }}
                          >
                            {t('sshhelp.saved.use')}
                          </Button>
                        </Row>
                      )}
                      {!inField && <PublicKey line={saved.publicLine} folded={!!onKey} />}
                      <Stack gap={1}>
                        <p className={f.description}>{t('sshhelp.saved.body', { file: saved.file })}</p>
                        <Row>
                          <TextButton onPress={again}>{t('sshhelp.saved.again')}</TextButton>
                        </Row>
                      </Stack>
                      {!finishesAfterSave && (inField || !onKey) && <FinishSteps os={shown} onOs={setShown} file={saved.file} {...(host ? { host } : {})} />}
                    </Stack>
                  ) : null}
                </TrackStep>
              </Track>
            )}
          </Stack>
        </section>

        {made.state !== 'made' && !saved && (termOpen ? (
          <section ref={termSteps} tabIndex={-1} aria-label={t('sshhelp.term.title')} className={s.other}>
            <Stack gap={3}>
              <TerminalSteps os={shown} onOs={setShown} file={file} {...(host ? { host } : {})} />
              {made.state !== 'unsupported' && <Row><TextButton onPress={() => swap(false)}>{t('sshhelp.make.title')}</TextButton></Row>}
            </Stack>
          </section>
        ) : (
          <div className={s.other}>
            <TextButton onPress={() => swap(true)}>{t('sshhelp.term.fold')}</TextButton>
          </div>
        ))}
      </>
  );

  return (
    <div ref={box}>
      {inFold ? (
        <div role="group" aria-label={t('sshhelp.title')}>
          <Stack gap={2}>
            <p className={cx(s.say, s.small)}>{t('sshhelp.title')}</p>
            <div>{body}</div>
          </Stack>
        </div>
      ) : <Disclosure title={t('sshhelp.title')} isExpanded={expanded} onExpandedChange={setExpanded}>{body}</Disclosure>}
    </div>
  );
}

/** The public line of a key made here: under its own line beside "Use this key", which carries it; alone where it is to be copied. */
function PublicKey({ line, folded }: { line: string; folded: boolean }) {
  const t = useStrings(strings);
  const block = (
    <CodeBlock
      label={t('sshhelp.saved.public')}
      code={line}
      copyLabel={t('sshhelp.copy.mac')}
      lang="plain" // reason: a key is data, not code
      wrap
    />
  );
  return folded ? (
    <Small title={t('sshhelp.saved.public')}>{block}</Small>
  ) : (
    block
  );
}
